package main

// The phone's side of the program: a listener of its own for the home network,
// off until "Handy verbinden" is chosen. It speaks nothing but this, and says
// nothing to anyone without the key.
//
// Pairing: the PC shows a code; both derive a key from it (PBKDF2). Over a
// session made with that key the phone gets a random key for good.
//
// A TCP session:
//   phone: "LBS1" | nonceC(16) | HMAC(key, "hello"|nonceC)
//   PC:    nonceS(16) | HMAC(key, "welcome"|nonceC|nonceS)   (silent if wrong)
//   then frames: length(4) | nonce(12) | AES-256-GCM, with keys of this
//   session alone (one per direction) and the frame's number as extra data,
//   so that nothing can be replayed, reordered or turned around.
//
// Finding it (UDP, broadcast by the phone):
//   "LBF?" | nonce | HMAC(key,"find"|nonce) → "LBF!" | port | HMAC(key,"here"|nonce|port)
//   only while the code is shown: "LBP?" | nonce → "LBP!" | nonce | salt | port
//   (and over TCP, for a typed address: "LBS?" → "LBS!" | salt)

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"math/big"
	"net"
	"net/netip"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"
)

const (
	syncPort   = 47615
	codeLetter = "ABCDEFGHJKMNPQRSTUVWXYZ23456789" // nothing that looks like another
	codeLength = 12
	kdfRounds  = 600_000
	codeValid  = 10 * time.Minute
	maxMessage = 8 << 20
	maxConns   = 4
	maxPerMin  = 60 // connections of one address
	maxAtOnce  = 2  // of them open at the same time
	maxWrong   = 10 // wrong keys of one address in a minute
	askTimeout = 20 * time.Second
	ioTimeout  = 30 * time.Second
)

// What is kept of the pairing (handy.json).
type pairing struct {
	Salt string `json:"salt"`
	Key  string `json:"key"`
	Name string `json:"name"`
	Last int64  `json:"last"` // ms, the last sync
}

// The code on the screen.
type offer struct {
	code  string
	salt  []byte
	key   []byte // from the code
	until time.Time
	next  []byte // the key for good, once handed out
}

type question struct {
	ID   int             `json:"id"`
	Body json.RawMessage `json:"body"`
	done chan []byte
}

type tries struct {
	from  time.Time
	conns int
	wrong int
}

type Phone struct {
	file    string
	port    int // wished for; 0 = any (tests)
	changed func()
	ready   func() bool // is there a window to ask?

	mu      sync.Mutex
	paired  *pairing
	offer   *offer
	tcp     net.Listener
	udp     *net.UDPConn
	actual  int
	slots   chan struct{}
	seen    map[netip.Addr]*tries
	open    map[netip.Addr]int // connections just now
	replies int                // UDP answers in this second
	second  int64
	trouble string
	asked   *question
	asks    int
	saved   int64 // the Last on disk

	asking sync.Mutex // one question to the window at a time
}

func NewPhone(data string, port int, changed func(), ready func() bool) *Phone {
	p := &Phone{file: filepath.Join(data, "handy.json"), port: port, changed: changed, ready: ready,
		slots: make(chan struct{}, maxConns), seen: map[netip.Addr]*tries{}, open: map[netip.Addr]int{}}
	if raw, err := os.ReadFile(p.file); err == nil {
		var kept pairing
		if json.Unmarshal(raw, &kept) == nil && len(unhex(kept.Key)) == 32 && len(unhex(kept.Salt)) == 16 {
			p.paired, p.saved = &kept, kept.Last
		} else {
			logf("pairing unreadable")
		}
	}
	return p
}

func unhex(s string) []byte {
	b, err := hex.DecodeString(s)
	if err != nil {
		return nil
	}
	return b
}

func random(n int) []byte {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return b
}

func newCode() string {
	var out strings.Builder
	for range codeLength {
		n, err := rand.Int(rand.Reader, big.NewInt(int64(len(codeLetter))))
		if err != nil {
			panic(err)
		}
		out.WriteByte(codeLetter[n.Int64()])
	}
	return out.String()
}

func deriveKey(code string, salt []byte) []byte {
	key, err := pbkdf2.Key(sha256.New, code, salt, kdfRounds, 32)
	if err != nil {
		panic(err)
	}
	return key
}

func proof(key []byte, label string, parts ...[]byte) []byte {
	mac := hmac.New(sha256.New, key)
	io.WriteString(mac, label)
	for _, part := range parts {
		mac.Write(part)
	}
	return mac.Sum(nil)
}

// Start listens if a phone is paired.
func (p *Phone) Start() {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.paired != nil {
		p.listen()
	}
}

// listen opens the network side (p.mu held).
func (p *Phone) listen() {
	if p.tcp != nil {
		return
	}
	var err error
	ports := []int{p.port}
	if p.port != 0 {
		for i := 1; i < 5; i++ {
			ports = append(ports, p.port+i)
		}
	}
	for _, port := range ports {
		var l net.Listener
		if l, err = net.ListenTCP("tcp4", &net.TCPAddr{Port: port}); err == nil {
			p.tcp = l
			break
		}
	}
	if p.tcp == nil {
		logf("no listener for the phone: %v", err)
		p.trouble = "Der PC lässt das Logbuch nicht ins Netzwerk (Anschluss belegt)."
		return
	}
	p.trouble = ""
	p.actual = p.tcp.Addr().(*net.TCPAddr).Port
	// The phone broadcasts to the usual port; with port 0 (tests) to ours.
	finding := p.port
	if finding == 0 {
		finding = p.actual
	}
	if p.udp, err = net.ListenUDP("udp4", &net.UDPAddr{Port: finding}); err != nil {
		logf("not findable: %v", err) // the address can still be typed
		p.udp = nil
	} else {
		go p.answerCalls(p.udp)
	}
	go p.accept(p.tcp)
}

func (p *Phone) close() {
	if p.tcp != nil {
		p.tcp.Close()
		p.tcp = nil
	}
	if p.udp != nil {
		p.udp.Close()
		p.udp = nil
	}
}

// Stop ends the listening; what is paired stays paired.
func (p *Phone) Stop() {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.close()
}

// Pair shows a new code. A phone paired before stays until the new one is there.
func (p *Phone) Pair() {
	code, salt := newCode(), random(16)
	key := deriveKey(code, salt)
	p.mu.Lock()
	p.offer = &offer{code: code, salt: salt, key: key, until: time.Now().Add(codeValid)}
	p.listen()
	p.mu.Unlock()
	p.changed()
}

// Cancel takes the code away again.
func (p *Phone) Cancel() {
	p.mu.Lock()
	p.offer = nil
	if p.paired == nil {
		p.close()
		p.trouble = ""
	}
	p.mu.Unlock()
	p.changed()
}

// Forget removes the pairing.
func (p *Phone) Forget() {
	p.mu.Lock()
	p.paired, p.offer, p.trouble = nil, nil, ""
	p.close()
	if err := os.Remove(p.file); err != nil && !os.IsNotExist(err) {
		logf("pairing not removed: %v", err)
	}
	p.mu.Unlock()
	p.changed()
}

// Tick ends a code that was shown too long.
func (p *Phone) Tick() {
	p.mu.Lock()
	old := p.offer != nil && time.Now().After(p.offer.until)
	p.mu.Unlock()
	if old {
		p.Cancel()
	}
}

// Status is what the page shows.
func (p *Phone) Status() map[string]any {
	p.mu.Lock()
	defer p.mu.Unlock()
	out := map[string]any{"paired": p.paired != nil, "trouble": p.trouble}
	if p.paired != nil {
		out["name"], out["last"] = p.paired.Name, p.paired.Last
	}
	if p.offer != nil {
		out["code"] = p.offer.code
		out["left"] = int(time.Until(p.offer.until).Seconds())
	}
	if p.tcp != nil {
		out["addresses"] = addresses(p.actual)
	}
	if p.asked != nil {
		out["ask"] = p.asked.ID
	}
	return out
}

// Home networks only; this computer too (the tests).
func homely(a netip.Addr) bool {
	a = a.Unmap()
	return a.IsPrivate() || a.IsLinkLocalUnicast() || a.IsLoopback()
}

// What the user may have to type on the phone.
func addresses(port int) []string {
	out := []string{}
	nets, err := net.Interfaces()
	if err != nil {
		return out
	}
	for _, each := range nets {
		if each.Flags&net.FlagUp == 0 || each.Flags&net.FlagLoopback != 0 {
			continue
		}
		list, _ := each.Addrs()
		for _, a := range list {
			ip, ok := a.(*net.IPNet)
			if !ok || ip.IP.To4() == nil || !ip.IP.IsPrivate() {
				continue
			}
			text := ip.IP.String()
			if port != syncPort {
				text = net.JoinHostPort(text, strconv.Itoa(port))
			}
			if !slices.Contains(out, text) {
				out = append(out, text)
			}
		}
	}
	return out
}

// allow counts a connection; false for an address that tries too much.
func (p *Phone) allow(a netip.Addr) bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	now := time.Now()
	if len(p.seen) > 1000 {
		clear(p.seen)
	}
	t := p.seen[a]
	if t == nil || now.Sub(t.from) > time.Minute {
		t = &tries{from: now}
		p.seen[a] = t
	}
	t.conns++
	if t.conns > maxPerMin || t.wrong >= maxWrong || p.open[a] >= maxAtOnce {
		return false
	}
	p.open[a]++
	return true
}

func (p *Phone) left(a netip.Addr) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.open[a]--; p.open[a] <= 0 {
		delete(p.open, a)
	}
}

func (p *Phone) wrong(a netip.Addr) {
	p.mu.Lock()
	if t := p.seen[a]; t != nil {
		t.wrong++
	}
	note := p.offer != nil
	if note {
		p.trouble = "Ein Gerät hat einen falschen Code probiert. Tippe den Code am Handy noch einmal."
	}
	p.mu.Unlock()
	if note {
		p.changed()
	}
}

func (p *Phone) accept(l net.Listener) {
	for {
		conn, err := l.Accept()
		if err != nil {
			if errors.Is(err, net.ErrClosed) {
				return
			}
			time.Sleep(200 * time.Millisecond)
			continue
		}
		from, err := netip.ParseAddrPort(conn.RemoteAddr().String())
		if err != nil || !homely(from.Addr()) || !p.allow(from.Addr()) {
			conn.Close()
			continue
		}
		select {
		case p.slots <- struct{}{}:
		default:
			p.left(from.Addr())
			conn.Close()
			continue
		}
		go func() {
			defer func() {
				p.left(from.Addr())
				conn.Close()
				<-p.slots
			}()
			p.serve(conn, from.Addr())
		}()
	}
}

// keys → those a hello may be made with: the pairing's, the code's, the one
// just handed out.
func (p *Phone) keys() (paired, code, next []byte) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.paired != nil {
		paired = unhex(p.paired.Key)
	}
	if p.offer != nil && time.Now().Before(p.offer.until) {
		code, next = p.offer.key, p.offer.next
	}
	return
}

func (p *Phone) serve(conn net.Conn, from netip.Addr) {
	conn.SetDeadline(time.Now().Add(5 * time.Second))
	head := make([]byte, 4)
	if _, err := io.ReadFull(conn, head); err != nil {
		return
	}
	if string(head) == "LBS?" { // the salt, while the code is shown
		p.mu.Lock()
		var salt []byte
		if p.offer != nil {
			salt = p.offer.salt
		}
		p.mu.Unlock()
		if salt != nil {
			conn.Write(append([]byte("LBS!"), salt...))
		}
		return
	}
	hello := make([]byte, 16+32)
	if string(head) != "LBS1" {
		return
	}
	if _, err := io.ReadFull(conn, hello); err != nil {
		return
	}
	nonceC, mac := hello[:16], hello[16:]
	paired, code, next := p.keys()
	var key []byte
	mode := ""
	for _, each := range []struct {
		key  []byte
		mode string
	}{{paired, "paired"}, {next, "new"}, {code, "code"}} {
		if each.key != nil && hmac.Equal(mac, proof(each.key, "hello", nonceC)) {
			key, mode = each.key, each.mode
			break
		}
	}
	if key == nil {
		p.wrong(from)
		return // silently
	}
	nonceS := random(16)
	if _, err := conn.Write(append(slices.Clone(nonceS), proof(key, "welcome", nonceC, nonceS)...)); err != nil {
		return
	}
	s, err := newSession(conn, key, nonceC, nonceS, false)
	if err != nil {
		return
	}
	for range 4 { // a sync is two questions at most
		conn.SetDeadline(time.Now().Add(ioTimeout))
		message, err := s.read()
		if err != nil {
			return
		}
		answer, last := p.handle(mode, key, message)
		conn.SetDeadline(time.Now().Add(ioTimeout))
		if s.write(answer) != nil || last {
			return
		}
	}
}

type session struct {
	conn    net.Conn
	in, out cipher.AEAD
	got     uint64
	sent    uint64
}

func gcm(key []byte) (cipher.AEAD, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	return cipher.NewGCM(block)
}

func newSession(conn net.Conn, key, nonceC, nonceS []byte, phone bool) (*session, error) {
	toPC, err := gcm(proof(key, "c2s", nonceC, nonceS))
	if err != nil {
		return nil, err
	}
	toPhone, err := gcm(proof(key, "s2c", nonceC, nonceS))
	if err != nil {
		return nil, err
	}
	if phone { // the other end, for the tests
		return &session{conn: conn, in: toPhone, out: toPC}, nil
	}
	return &session{conn: conn, in: toPC, out: toPhone}, nil
}

func number(n uint64) []byte { return binary.BigEndian.AppendUint64(nil, n) }

func (s *session) write(plain []byte) error {
	nonce := random(12)
	sealed := s.out.Seal(nonce, nonce, plain, number(s.sent))
	s.sent++
	_, err := s.conn.Write(append(binary.BigEndian.AppendUint32(nil, uint32(len(sealed))), sealed...))
	return err
}

func (s *session) read() ([]byte, error) {
	var head [4]byte
	if _, err := io.ReadFull(s.conn, head[:]); err != nil {
		return nil, err
	}
	n := binary.BigEndian.Uint32(head[:])
	if n < 12+16 || n > maxMessage+12+16 {
		return nil, errors.New("size")
	}
	// Grows with what really arrives, not with what is announced.
	var buffer bytes.Buffer
	if _, err := io.CopyN(&buffer, s.conn, int64(n)); err != nil {
		return nil, err
	}
	sealed := buffer.Bytes()
	plain, err := s.in.Open(nil, sealed[:12], sealed[12:], number(s.got))
	s.got++
	return plain, err
}

func say(value any) []byte {
	raw, err := json.Marshal(value)
	if err != nil {
		return []byte(`{"error":"Das ging nicht."}`)
	}
	return raw
}

// A device's name as it may be shown.
func cleanName(name string) string {
	name = strings.Map(func(r rune) rune {
		if unicode.IsPrint(r) {
			return r
		}
		return -1
	}, name)
	if r := []rune(strings.TrimSpace(name)); len(r) > 40 {
		return string(r[:40])
	} else if len(r) > 0 {
		return string(r)
	}
	return "Handy"
}

// handle answers one message of a phone that has the key. last: then hang up.
func (p *Phone) handle(mode string, key, message []byte) (answer []byte, last bool) {
	var m struct {
		T    string `json:"t"`
		Name string `json:"name"`
	}
	if json.Unmarshal(message, &m) != nil {
		return say(map[string]string{"error": "Das verstehe ich nicht."}), true
	}
	host, _ := os.Hostname()
	switch {
	case mode == "code" && m.T == "pair":
		p.mu.Lock()
		defer p.mu.Unlock()
		if p.offer == nil {
			return say(map[string]string{"error": "Der Code ist abgelaufen."}), true
		}
		if p.offer.next == nil {
			p.offer.next = random(32)
		}
		return say(map[string]string{"key": hex.EncodeToString(p.offer.next)}), true

	case mode == "new" && m.T == "hello": // the phone has its key: paired
		p.mu.Lock()
		if p.offer == nil || !hmac.Equal(p.offer.next, key) {
			p.mu.Unlock()
			return say(map[string]string{"error": "Der Code ist abgelaufen."}), true
		}
		kept := &pairing{Salt: hex.EncodeToString(p.offer.salt), Key: hex.EncodeToString(key), Name: cleanName(m.Name)}
		if err := writeFile(p.file, say(kept)); err != nil {
			p.mu.Unlock()
			logf("pairing not saved: %v", err)
			return say(map[string]string{"error": "Der PC konnte die Verbindung nicht speichern."}), true
		}
		p.paired, p.offer, p.trouble, p.saved = kept, nil, "", 0
		p.mu.Unlock()
		p.changed()
		return say(map[string]any{"ok": true, "name": cleanName(host)}), true

	case mode == "paired" && m.T == "hello":
		return say(map[string]any{"ok": true, "name": cleanName(host)}), false

	case mode == "paired" && m.T == "bye":
		p.Forget()
		return say(map[string]bool{"ok": true}), true

	case mode == "paired" && (m.T == "sum" || m.T == "sync"):
		reply, err := p.ask(message)
		if err != nil {
			return say(map[string]string{"error": err.Error()}), true
		}
		p.synced(reply)
		return reply, false
	}
	return say(map[string]string{"error": "Das verstehe ich nicht."}), true
}

// synced notes the time, if the two now agree.
func (p *Phone) synced(reply []byte) {
	var r struct {
		Same    bool            `json:"same"`
		Records json.RawMessage `json:"records"`
	}
	if json.Unmarshal(reply, &r) != nil || (!r.Same && r.Records == nil) {
		return
	}
	p.mu.Lock()
	if p.paired == nil {
		p.mu.Unlock()
		return
	}
	p.paired.Last, p.trouble = time.Now().UnixMilli(), ""
	// Not on disk for every quiet round.
	if !r.Same || p.paired.Last-p.saved > (5*time.Minute).Milliseconds() {
		if err := writeFile(p.file, say(p.paired)); err != nil {
			logf("pairing not saved: %v", err)
		}
		p.saved = p.paired.Last
	}
	p.mu.Unlock()
	p.changed()
}

// ask hands a question to the window, which holds the logbook, and waits.
func (p *Phone) ask(body []byte) ([]byte, error) {
	p.asking.Lock()
	defer p.asking.Unlock()
	busy := errors.New("Das Logbuch-Fenster am PC antwortet nicht. Ist es offen?")
	if !json.Valid(body) || !p.ready() {
		return nil, busy
	}
	p.mu.Lock()
	p.asks++
	q := &question{ID: p.asks, Body: body, done: make(chan []byte, 1)}
	p.asked = q
	p.mu.Unlock()
	p.changed()
	defer func() {
		p.mu.Lock()
		p.asked = nil
		p.mu.Unlock()
	}()
	select {
	case reply := <-q.done:
		return reply, nil
	case <-time.After(askTimeout):
		p.mu.Lock()
		p.trouble = "Der letzte Abgleich ging nicht: Das Fenster hat nicht geantwortet."
		p.mu.Unlock()
		p.changed()
		return nil, busy
	}
}

// Question → what waits for the window, or nil.
func (p *Phone) Question() *question {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.asked
}

// Answer: the window's reply.
func (p *Phone) Answer(id int, reply []byte) bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.asked == nil || p.asked.ID != id {
		return false
	}
	select {
	case p.asked.done <- reply:
		return true
	default:
		return false
	}
}

// answerCalls replies to a phone looking for this PC.
func (p *Phone) answerCalls(udp *net.UDPConn) {
	buffer := make([]byte, 128)
	for {
		n, from, err := udp.ReadFromUDPAddrPort(buffer)
		if err != nil {
			if errors.Is(err, net.ErrClosed) {
				return
			}
			time.Sleep(100 * time.Millisecond)
			continue
		}
		if !homely(from.Addr()) {
			continue
		}
		if reply := p.answerCall(buffer[:n]); reply != nil {
			udp.WriteToUDPAddrPort(reply, from)
		}
	}
}

func (p *Phone) answerCall(call []byte) []byte {
	if len(call) < 20 {
		return nil
	}
	nonce := call[4:20]
	p.mu.Lock()
	defer p.mu.Unlock()
	if now := time.Now().Unix(); now != p.second {
		p.second, p.replies = now, 0
	}
	if p.replies >= 20 {
		return nil
	}
	port := binary.BigEndian.AppendUint16(nil, uint16(p.actual))
	var reply []byte
	switch {
	case string(call[:4]) == "LBP?" && len(call) == 20 && p.offer != nil && time.Now().Before(p.offer.until):
		reply = slices.Concat([]byte("LBP!"), nonce, p.offer.salt, port)
	case string(call[:4]) == "LBF?" && len(call) == 52 && p.paired != nil:
		key := unhex(p.paired.Key)
		if !hmac.Equal(call[20:], proof(key, "find", nonce)) {
			return nil
		}
		reply = slices.Concat([]byte("LBF!"), port, proof(key, "here", nonce, port))
	default:
		return nil
	}
	p.replies++
	return reply
}
