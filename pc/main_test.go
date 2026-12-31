package main

import (
	"bufio"
	"bytes"
	"image"
	"image/png"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
	"time"
)

func picture(t *testing.T, side int) []byte {
	t.Helper()
	var out bytes.Buffer
	if err := png.Encode(&out, image.NewGray(image.Rect(0, 0, side, side))); err != nil {
		t.Fatal(err)
	}
	return out.Bytes()
}

func put(t *testing.T, path string, data []byte) {
	t.Helper()
	if err := os.WriteFile(path, data, 0o600); err != nil {
		t.Fatal(err)
	}
}

// scan looks twice, as the program does: a file must have stopped growing.
func scan(t *Tracker) []Shot {
	t.Scan()
	t.Scan()
	return t.Pending()
}

func TestOldFilesAreNotNewAndNewOnesComeOnce(t *testing.T) {
	data, dir := t.TempDir(), t.TempDir()
	put(t, filepath.Join(dir, "vorher.png"), picture(t, 3))
	tracker := NewTracker(filepath.Join(data, "bilder.json"))
	tracker.Watch([]string{dir}, false)
	if got := scan(tracker); len(got) != 0 {
		t.Fatalf("what was there before counts as new: %v", got)
	}
	put(t, filepath.Join(dir, "Screenshot (1).png"), picture(t, 4))
	put(t, filepath.Join(dir, "notiz.txt"), []byte("x"))
	got := scan(tracker)
	if len(got) != 1 || got[0].Name != "Screenshot (1).png" {
		t.Fatalf("new file: %v", got)
	}
	if again := scan(tracker); len(again) != 1 {
		t.Fatalf("waiting twice: %v", again)
	}
	tracker.Done(got[0].ID)
	if left := scan(tracker); len(left) != 0 {
		t.Fatalf("handed out again: %v", left)
	}
	// A copy of it, and the same after a restart.
	put(t, filepath.Join(dir, "Screenshot (1) - Kopie.png"), picture(t, 4))
	restarted := NewTracker(filepath.Join(data, "bilder.json"))
	restarted.Watch([]string{dir}, false)
	if left := scan(restarted); len(left) != 0 {
		t.Fatalf("filed twice: %v", left)
	}
}

func TestHalfWrittenWaits(t *testing.T) {
	dir := t.TempDir()
	tracker := NewTracker(filepath.Join(t.TempDir(), "bilder.json"))
	tracker.Watch([]string{dir}, false)
	whole := picture(t, 64)
	path := filepath.Join(dir, "a.png")
	put(t, path, whole[:len(whole)/2])
	if got := scan(tracker); len(got) != 0 {
		t.Fatalf("half a picture handed out: %v", got)
	}
	put(t, path, nil)
	if got := scan(tracker); len(got) != 0 {
		t.Fatalf("an empty file handed out: %v", got)
	}
	put(t, path, whole)
	tracker.Scan()
	if got := tracker.Pending(); len(got) != 0 {
		t.Fatal("handed out at first sight")
	}
	tracker.Scan()
	if got := tracker.Pending(); len(got) != 1 {
		t.Fatalf("whole picture: %v", got)
	}
	// One that never looks whole is handed out in the end, for the page to say so.
	put(t, filepath.Join(dir, "kaputt.png"), []byte("\x89PNG not really a picture at all"))
	scan(tracker)
	tracker.now = func() time.Time { return time.Now().Add(2 * patience) }
	if got := scan(tracker); len(got) != 2 {
		t.Fatalf("broken file: %v", got)
	}
}

func TestMadeWhileClosed(t *testing.T) {
	data, dir := t.TempDir(), t.TempDir()
	later := filepath.Join(t.TempDir(), "Screenshots") // Windows makes it with the first picture
	first := NewTracker(filepath.Join(data, "bilder.json"))
	first.Watch([]string{dir}, false)
	put(t, filepath.Join(dir, "zu.png"), picture(t, 5))
	second := NewTracker(filepath.Join(data, "bilder.json"))
	if err := os.Mkdir(later, 0o700); err != nil {
		t.Fatal(err)
	}
	put(t, filepath.Join(later, "erstes.png"), picture(t, 6))
	second.Watch([]string{dir, later}, false)
	if got := scan(second); len(got) != 2 {
		t.Fatalf("made while closed: %v", got)
	}
}

func TestChosenFolderStartsNow(t *testing.T) {
	data, dir, other := t.TempDir(), t.TempDir(), t.TempDir()
	tracker := NewTracker(filepath.Join(data, "bilder.json"))
	tracker.Watch([]string{dir}, false)
	put(t, filepath.Join(other, "alt.png"), picture(t, 7))
	tracker.Watch([]string{other}, true)
	if got := scan(tracker); len(got) != 0 {
		t.Fatalf("old pictures of a chosen folder: %v", got)
	}
}

// ---------------------------------------------------------------- the server

func testApp(t *testing.T) (*App, *httptest.Server) {
	t.Helper()
	dir := t.TempDir()
	app := NewApp(t.TempDir(), fstest.MapFS{"index.html": {Data: []byte("<title>Logbuch</title>")}}, func() []string { return []string{dir} })
	server := httptest.NewServer(app)
	t.Cleanup(server.Close)
	app.host = strings.TrimPrefix(server.URL, "http://")
	return app, server
}

func do(t *testing.T, method, url string, header map[string]string, body string) (int, string) {
	t.Helper()
	request, err := http.NewRequest(method, url, strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	for key, value := range header {
		if key == "Host" {
			request.Host = value
		} else {
			request.Header.Set(key, value)
		}
	}
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	text, _ := io.ReadAll(response.Body)
	return response.StatusCode, string(text)
}

func TestOnlyItsOwnPage(t *testing.T) {
	app, server := testApp(t)
	own := map[string]string{"Origin": server.URL}
	check := func(name string, want int, method, url string, header map[string]string) {
		t.Helper()
		if got, _ := do(t, method, url, header, "{}"); got != want {
			t.Errorf("%s: %d, want %d", name, got, want)
		}
	}
	check("the page", 200, "GET", app.URL(), nil)
	check("no token", 404, "GET", server.URL+"/", nil)
	check("wrong token", 404, "GET", server.URL+"/"+strings.Repeat("0", len(app.token))+"/api/state", nil)
	check("another host name", 403, "GET", app.URL(), map[string]string{"Host": "evil.example:80"})
	check("localhost", 403, "GET", app.URL(), map[string]string{"Host": "localhost"})
	check("another origin", 403, "GET", app.URL()+"api/state", map[string]string{"Origin": "http://evil.example"})
	check("write without origin", 403, "POST", app.URL()+"api/done", nil)
	check("write from here", 200, "POST", app.URL()+"api/done", own)
	check("out of the pages", 404, "GET", app.URL()+"../main.go", nil)
	check("a write without being the window", 409, "PUT", app.URL()+"api/state?client=0", own)
}

// open starts an event stream and returns its client number and what follows.
func open(t *testing.T, app *App) (string, *bufio.Reader, io.Closer) {
	t.Helper()
	response, err := http.Get(app.URL() + "api/events")
	if err != nil {
		t.Fatal(err)
	}
	reader := bufio.NewReader(response.Body)
	reader.ReadString('\n') // event: hello
	line, err := reader.ReadString('\n')
	if err != nil {
		t.Fatal(err)
	}
	reader.ReadString('\n')
	return strings.TrimSpace(strings.TrimPrefix(line, "data:")), reader, response.Body
}

func TestNewestWindowWritesAndStateIsKept(t *testing.T) {
	app, server := testApp(t)
	own := map[string]string{"Origin": server.URL}
	if _, ever := app.Idle(); ever {
		t.Fatal("a window before any")
	}
	one, stream, first := open(t, app)
	if code, _ := do(t, "PUT", app.URL()+"api/state?client="+one, own, `{"v":1,"room":"a"}`); code != 200 {
		t.Fatal("first window cannot write", code)
	}
	two, _, second := open(t, app)
	if line, _ := stream.ReadString('\n'); !strings.Contains(line, "gone") {
		t.Fatalf("the first window is not told: %q", line)
	}
	if code, _ := do(t, "PUT", app.URL()+"api/state?client="+one, own, `{"v":1,"room":"old"}`); code != 409 {
		t.Fatal("the old window still writes", code)
	}
	if code, _ := do(t, "PUT", app.URL()+"api/state?client="+two, own, `{"v":1,"room":"b"}`); code != 200 {
		t.Fatal(code)
	}
	if code, _ := do(t, "PUT", app.URL()+"api/state?client="+two, own, `not json`); code != 400 {
		t.Fatal("broken state taken", code)
	}
	if _, text := do(t, "GET", app.URL()+"api/state", nil, ""); text != `{"v":1,"room":"b"}` {
		t.Fatal("state:", text)
	}
	if before, _ := os.ReadFile(app.stateFile() + ".bak"); string(before) != `{"v":1,"room":"a"}` {
		t.Fatalf("no copy of the one before: %s", before)
	}
	first.Close()
	second.Close()
	for range 100 {
		if idle, ever := app.Idle(); idle > 0 && ever {
			return
		}
		time.Sleep(20 * time.Millisecond)
	}
	t.Fatal("closed windows are not noticed")
}
