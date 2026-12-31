package main

import (
	"bytes"
	"crypto/hmac"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"io"
	"net"
	"net/netip"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// The same numbers are checked in the phone's tests (PcLinkTest.kt), and were
// computed once with Python's hashlib.
func TestSameKeyAsThePhone(t *testing.T) {
	salt, nonce := make([]byte, 16), make([]byte, 16)
	for i := range 16 {
		salt[i], nonce[i] = byte(i), byte(16+i)
	}
	key := deriveKey("ABCDEFGHJKMN", salt)
	if got := hex.EncodeToString(key); got != "aa5e8f8e835604c34470767a7b548d6a9fcd0c517b92f431ff793931e2132729" {
		t.Fatal("key", got)
	}
	if got := hex.EncodeToString(proof(key, "hello", nonce)); got != "7df51dfbf92293f1991be8e824cadb9ed64e28bdb659ca71a38ed35ccbfb0c6f" {
		t.Fatal("proof", got)
	}
}

func TestCodeIsShortAndWithoutLookAlikes(t *testing.T) {
	seen := map[string]bool{}
	for range 500 {
		code := newCode()
		if len(code) != 12 || strings.ContainsAny(code, "0O1IL") || strings.Trim(code, codeLetter) != "" || seen[code] {
			t.Fatal("code", code)
		}
		seen[code] = true
	}
}

func TestOnlyHomeAddresses(t *testing.T) {
	for address, want := range map[string]bool{
		"192.168.1.20": true, "10.0.0.5": true, "172.16.3.4": true, "169.254.1.1": true, "127.0.0.1": true,
		"::ffff:192.168.0.2": true, "8.8.8.8": false, "172.32.0.1": false, "100.64.0.1": false, "::ffff:1.2.3.4": false,
		"0.0.0.0": false, "255.255.255.255": false,
	} {
		if homely(netip.MustParseAddr(address)) != want {
			t.Errorf("%s: %v", address, !want)
		}
	}
}

// newPhoneApp: a program with a window that answers every question.
func newPhoneApp(t *testing.T, window func(q *question) []byte) (*Phone, string) {
	t.Helper()
	data := t.TempDir()
	var p *Phone
	p = NewPhone(data, 0, func() {
		if p == nil || window == nil {
			return
		}
		if q := p.Question(); q != nil {
			go func() {
				if reply := window(q); reply != nil {
					p.Answer(q.ID, reply)
				}
			}()
		}
	}, func() bool { return true })
	t.Cleanup(p.Stop)
	return p, data
}

func (p *Phone) where() string {
	p.mu.Lock()
	defer p.mu.Unlock()
	return net.JoinHostPort("127.0.0.1", itoaTest(p.actual))
}

func itoaTest(n int) string { a := net.TCPAddr{Port: n}; return strings.TrimPrefix(a.String(), ":") }

// hello is the phone's side of starting a session; nil if the PC stays silent.
func hello(t *testing.T, address string, key []byte) *session {
	t.Helper()
	conn, err := net.Dial("tcp", address)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { conn.Close() })
	conn.SetDeadline(time.Now().Add(5 * time.Second))
	nonceC := random(16)
	conn.Write(bytes.Join([][]byte{[]byte("LBS1"), nonceC, proof(key, "hello", nonceC)}, nil))
	answer := make([]byte, 48)
	if _, err := io.ReadFull(conn, answer); err != nil {
		return nil
	}
	if !hmac.Equal(answer[16:], proof(key, "welcome", nonceC, answer[:16])) {
		t.Fatal("the PC does not prove itself")
	}
	s, err := newSession(conn, key, nonceC, answer[:16], true)
	if err != nil {
		t.Fatal(err)
	}
	return s
}

func talk(t *testing.T, s *session, message string) map[string]any {
	t.Helper()
	if s == nil {
		t.Fatal("no session")
	}
	if err := s.write([]byte(message)); err != nil {
		t.Fatal(err)
	}
	raw, err := s.read()
	if err != nil {
		return map[string]any{"closed": true}
	}
	var out map[string]any
	if err := json.Unmarshal(raw, &out); err != nil {
		t.Fatal(err)
	}
	return out
}

func ask(t *testing.T, address, request string) []byte {
	t.Helper()
	conn, err := net.Dial("tcp", address)
	if err != nil {
		return nil
	}
	defer conn.Close()
	conn.SetDeadline(time.Now().Add(7 * time.Second))
	conn.Write([]byte(request))
	out, _ := io.ReadAll(conn)
	return out
}

func call(t *testing.T, address string, datagram []byte) []byte {
	t.Helper()
	conn, err := net.Dial("udp", address)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	conn.Write(datagram)
	conn.SetDeadline(time.Now().Add(300 * time.Millisecond))
	buffer := make([]byte, 128)
	n, err := conn.Read(buffer)
	if err != nil {
		return nil
	}
	return buffer[:n]
}

// pair does what the phone does with a typed code → the key for good.
func pairNow(t *testing.T, p *Phone) []byte {
	t.Helper()
	p.Pair()
	code := p.Status()["code"].(string)
	address := p.where()
	salt := ask(t, address, "LBS?")
	if len(salt) != 20 || string(salt[:4]) != "LBS!" {
		t.Fatalf("salt %q", salt)
	}
	codeKey := deriveKey(code, salt[4:])
	first := talk(t, hello(t, address, codeKey), `{"t":"pair","name":"Pixel"}`)
	key := unhex(first["key"].(string))
	if len(key) != 32 {
		t.Fatal("no key", first)
	}
	if p.Status()["paired"] != false {
		t.Fatal("paired before the phone has confirmed")
	}
	if got := talk(t, hello(t, address, key), `{"t":"hello","name":"Pix\u0007el 8"}`); got["ok"] != true {
		t.Fatal("confirm", got)
	}
	return key
}

func TestOffUntilChosenAndGoneAfterForget(t *testing.T) {
	p, data := newPhoneApp(t, nil)
	p.Start()
	if p.tcp != nil || p.udp != nil {
		t.Fatal("listens without a pairing")
	}
	p.Pair()
	if p.tcp == nil {
		t.Fatal("not listening while the code shows")
	}
	p.Cancel()
	if p.tcp != nil {
		t.Fatal("still listening after cancel")
	}
	pairNow(t, p)
	status := p.Status()
	if status["paired"] != true || status["name"] != "Pixel 8" || status["code"] != nil {
		t.Fatal(status)
	}
	kept, err := os.ReadFile(filepath.Join(data, "handy.json"))
	if err != nil || bytes.Contains(kept, []byte("code")) {
		t.Fatal(string(kept), err)
	}
	// Another start of the program: paired still, listening at once.
	p.Stop()
	again := NewPhone(data, 0, func() {}, func() bool { return true })
	again.Start()
	if again.tcp == nil {
		t.Fatal("not listening after a restart")
	}
	address := again.where()
	again.Forget()
	if again.tcp != nil || again.Status()["paired"] != false {
		t.Fatal("still there")
	}
	if _, err := os.Stat(filepath.Join(data, "handy.json")); !os.IsNotExist(err) {
		t.Fatal("key still on disk")
	}
	if got := ask(t, address, "LBS?"); got != nil {
		t.Fatalf("still answers: %q", got)
	}
}

func TestNothingWithoutTheKey(t *testing.T) {
	p, _ := newPhoneApp(t, func(q *question) []byte { t.Error("a stranger reached the window"); return []byte("{}") })
	key := pairNow(t, p)
	address := p.where()
	// No salt, no greeting, no word to anything else.
	for _, request := range []string{"LBS?", "GET / HTTP/1.1\r\n\r\n", "LBS1" + strings.Repeat("x", 48), "x"} {
		conn, _ := net.Dial("tcp", address)
		conn.SetDeadline(time.Now().Add(7 * time.Second))
		conn.Write([]byte(request))
		conn.(*net.TCPConn).CloseWrite()
		if out, _ := io.ReadAll(conn); len(out) != 0 {
			t.Errorf("%.10q answered %q", request, out)
		}
		conn.Close()
	}
	wrong := bytes.Clone(key)
	wrong[0] ^= 1
	if hello(t, address, wrong) != nil {
		t.Fatal("a wrong key gets in")
	}
	nonce := random(16)
	udp := address // the same number
	if got := call(t, udp, append([]byte("LBP?"), nonce...)); got != nil {
		t.Fatalf("offers a salt unasked: %q", got)
	}
	if got := call(t, udp, bytes.Join([][]byte{[]byte("LBF?"), nonce, proof(wrong, "find", nonce)}, nil)); got != nil {
		t.Fatalf("answers a wrong key: %q", got)
	}
	got := call(t, udp, bytes.Join([][]byte{[]byte("LBF?"), nonce, proof(key, "find", nonce)}, nil))
	if len(got) != 4+2+32 || string(got[:4]) != "LBF!" || !hmac.Equal(got[6:], proof(key, "here", nonce, got[4:6])) || int(binary.BigEndian.Uint16(got[4:6])) != p.actual {
		t.Fatalf("not found with the key: %q", got)
	}
}

func TestFindingWhileTheCodeShows(t *testing.T) {
	p, _ := newPhoneApp(t, nil)
	p.Pair()
	nonce := random(16)
	got := call(t, p.where(), append([]byte("LBP?"), nonce...))
	if len(got) != 4+16+16+2 || string(got[:4]) != "LBP!" || !bytes.Equal(got[4:20], nonce) || !bytes.Equal(got[20:36], p.offer.salt) {
		t.Fatalf("%q", got)
	}
}

func TestSyncGoesThroughTheWindow(t *testing.T) {
	var asked []string
	p, _ := newPhoneApp(t, func(q *question) []byte {
		asked = append(asked, string(q.Body))
		if bytes.Contains(q.Body, []byte(`"sum"`)) {
			return []byte(`{"same":false}`)
		}
		return []byte(`{"records":[]}`)
	})
	key := pairNow(t, p)
	s := hello(t, p.where(), key)
	if got := talk(t, s, `{"t":"sum","sum":"abc"}`); got["same"] != false {
		t.Fatal(got)
	}
	if got := talk(t, s, `{"t":"sync","records":[{"k":"c|1"}]}`); got["records"] == nil {
		t.Fatal(got)
	}
	if len(asked) != 2 || !strings.Contains(asked[1], `"c|1"`) || p.Status()["last"].(int64) == 0 {
		t.Fatal(asked, p.Status())
	}
	if got := talk(t, hello(t, p.where(), key), `{"t":"rm -rf"}`); got["error"] == nil {
		t.Fatal(got)
	}
	// The phone's "Trennen".
	if got := talk(t, hello(t, p.where(), key), `{"t":"bye"}`); got["ok"] != true || p.Status()["paired"] != false || p.tcp != nil {
		t.Fatal(got, p.Status())
	}
}

func TestNoReplayNoOversize(t *testing.T) {
	answered := 0
	p, _ := newPhoneApp(t, func(q *question) []byte { answered++; return []byte(`{"same":true}`) })
	key := pairNow(t, p)
	address := p.where()

	// Record a whole session and play it again.
	conn, _ := net.Dial("tcp", address)
	defer conn.Close()
	conn.SetDeadline(time.Now().Add(5 * time.Second))
	var record bytes.Buffer
	tee := teeConn{conn, &record}
	nonceC := random(16)
	tee.Write(bytes.Join([][]byte{[]byte("LBS1"), nonceC, proof(key, "hello", nonceC)}, nil))
	answer := make([]byte, 48)
	io.ReadFull(conn, answer)
	s, _ := newSession(tee, key, nonceC, answer[:16], true)
	if got := talk(t, s, `{"t":"sum","sum":"1"}`); got["same"] != true {
		t.Fatal(got)
	}
	// The same frame once more in this session: its number is wrong now.
	frame := record.Bytes()[52:]
	conn.Write(frame)
	if _, err := s.read(); err == nil {
		t.Fatal("a repeated frame was answered")
	}
	// And all of it in a new one: the PC's nonce is another, so are the keys.
	replay, _ := net.Dial("tcp", address)
	defer replay.Close()
	replay.SetDeadline(time.Now().Add(5 * time.Second))
	replay.Write(record.Bytes())
	out, _ := io.ReadAll(replay)
	if len(out) > 48 || answered != 1 {
		t.Fatal("replay answered", len(out), answered)
	}
	// An announced giant is not waited for.
	big := hello(t, address, key)
	var head [4]byte
	binary.BigEndian.PutUint32(head[:], maxMessage+1000)
	big.conn.Write(head[:])
	began := time.Now()
	if _, err := big.read(); err == nil || time.Since(began) > 3*time.Second {
		t.Fatal("waits for a giant", err)
	}
}

type teeConn struct {
	net.Conn
	out *bytes.Buffer
}

func (c teeConn) Write(b []byte) (int, error) { c.out.Write(b); return c.Conn.Write(b) }

func TestTooManyWrongTries(t *testing.T) {
	p, _ := newPhoneApp(t, nil)
	key := pairNow(t, p)
	wrong := random(32)
	for range maxWrong {
		if hello(t, p.where(), wrong) != nil {
			t.Fatal("in")
		}
		time.Sleep(10 * time.Millisecond)
	}
	if hello(t, p.where(), key) != nil {
		t.Fatal("no pause after many wrong tries")
	}
}

func TestExpiredCode(t *testing.T) {
	p, _ := newPhoneApp(t, nil)
	p.Pair()
	p.mu.Lock()
	p.offer.until = time.Now().Add(-time.Second)
	p.mu.Unlock()
	p.Tick()
	if p.Status()["code"] != nil || p.tcp != nil {
		t.Fatal("the code stays")
	}
}

func TestOneAddressCannotTakeAllPlaces(t *testing.T) {
	p, _ := newPhoneApp(t, nil)
	key := pairNow(t, p)
	address := p.where()
	time.Sleep(50 * time.Millisecond) // the pairing's connections are gone
	var held []net.Conn
	for range maxAtOnce {
		conn, err := net.Dial("tcp", address)
		if err != nil {
			t.Fatal(err)
		}
		held = append(held, conn)
	}
	time.Sleep(50 * time.Millisecond)
	if hello(t, address, key) != nil {
		t.Fatal("more places than allowed")
	}
	for _, conn := range held {
		conn.Close()
	}
	time.Sleep(100 * time.Millisecond)
	if hello(t, address, key) == nil {
		t.Fatal("places are not given back")
	}
}
