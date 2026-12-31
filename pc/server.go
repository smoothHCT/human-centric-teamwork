package main

// The page's side: everything lies behind a random token on 127.0.0.1, and only
// requests from this page itself are answered. (What a phone may reach is
// another listener altogether, in phone.go.)

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

const maxState = 64 << 20

type settings struct {
	Folder string `json:"folder"` // "" = find it
}

type App struct {
	data       string // where logbook and settings are kept
	token      string
	host       string // 127.0.0.1:port
	pages      fs.FS
	tracker    *Tracker
	candidates func() []string // the screenshot folders of this computer
	phone      *Phone
	open       func() // a window

	mu       sync.Mutex
	settings settings
	client   int           // the page that may write; 0 = none yet
	current  chan struct{} // closed when another page takes over
	kept     bool          // the logbook as it was at this start is set aside
	news     chan struct{} // closed and renewed when there is something new
	live     int           // open event streams
	lastLive time.Time
	ever     bool
}

func newToken() string {
	b := make([]byte, 24)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return hex.EncodeToString(b)
}

func NewApp(data string, pages fs.FS, candidates func() []string) *App {
	a := &App{data: data, token: newToken(), pages: pages, candidates: candidates, open: func() {}, news: make(chan struct{}), lastLive: time.Now()}
	a.tracker = NewTracker(filepath.Join(data, "bilder.json"))
	a.phone = NewPhone(data, syncPort, a.announce, a.windowThere)
	if raw, err := os.ReadFile(filepath.Join(data, "einstellungen.json")); err == nil {
		if err := json.Unmarshal(raw, &a.settings); err != nil {
			logf("settings unreadable: %v", err)
		}
	}
	return a
}

func (a *App) windowThere() bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.live > 0
}

// inCharge: the request comes from the window that holds the logbook.
func (a *App) inCharge(r *http.Request) bool {
	client, _ := strconv.Atoi(r.URL.Query().Get("client"))
	a.mu.Lock()
	defer a.mu.Unlock()
	return client != 0 && client == a.client
}

// Folders looked at: the one chosen, else every screenshot folder found.
func (a *App) Folders() []string {
	a.mu.Lock()
	chosen := a.settings.Folder
	a.mu.Unlock()
	if chosen != "" {
		return []string{chosen}
	}
	return a.candidates()
}

func (a *App) Scan() {
	a.mu.Lock()
	chosen := a.settings.Folder != ""
	a.mu.Unlock()
	a.tracker.Watch(a.Folders(), chosen)
	if a.tracker.Scan() {
		a.announce()
	}
}

func (a *App) announce() {
	a.mu.Lock()
	defer a.mu.Unlock()
	close(a.news)
	a.news = make(chan struct{})
}

func (a *App) setFolder(folder string) error {
	if folder != "" {
		folder = filepath.Clean(folder)
		info, err := os.Stat(folder)
		if err != nil || !info.IsDir() || !filepath.IsAbs(folder) {
			return fmt.Errorf("Diesen Ordner gibt es nicht.")
		}
	}
	a.mu.Lock()
	a.settings.Folder = folder
	raw, _ := json.Marshal(a.settings)
	a.mu.Unlock()
	if err := writeFile(filepath.Join(a.data, "einstellungen.json"), raw); err != nil {
		return err
	}
	a.Scan()
	a.announce()
	return nil
}

// Idle: how long no page has been there, and whether one ever was.
func (a *App) Idle() (time.Duration, bool) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.live > 0 {
		return 0, a.ever
	}
	return time.Since(a.lastLive), a.ever
}

func (a *App) URL() string { return "http://" + a.host + "/" + a.token + "/" }

const policy = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; " +
	"connect-src 'self' blob: data:; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; font-src 'self'; " +
	"base-uri 'none'; form-action 'none'; frame-ancestors 'none'"

func (a *App) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	origin := "http://" + a.host
	// Another name for 127.0.0.1 (DNS rebinding) or another site's page: no.
	if r.Host != a.host {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	if from := r.Header.Get("Origin"); (from != "" && from != origin) || (from == "" && r.Method != http.MethodGet && r.Method != http.MethodHead) {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	token, path, found := strings.Cut(strings.TrimPrefix(r.URL.Path, "/"), "/")
	if !found || subtle.ConstantTimeCompare([]byte(token), []byte(a.token)) != 1 {
		http.NotFound(w, r)
		return
	}
	h := w.Header()
	h.Set("Content-Security-Policy", policy)
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("Cross-Origin-Resource-Policy", "same-origin")
	h.Set("Cache-Control", "no-store")
	if api, ok := strings.CutPrefix(path, "api/"); ok {
		a.api(w, r, api)
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		http.Error(w, "method", http.StatusMethodNotAllowed)
		return
	}
	a.file(w, r, path)
}

var types = map[string]string{
	".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
	".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".gz": "application/octet-stream",
}

func (a *App) file(w http.ResponseWriter, r *http.Request, path string) {
	if path == "" {
		path = "index.html"
	}
	f, err := a.pages.Open(path)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || info.IsDir() {
		http.NotFound(w, r)
		return
	}
	if kind := types[filepath.Ext(path)]; kind != "" {
		w.Header().Set("Content-Type", kind)
	}
	w.Header().Set("Content-Length", strconv.FormatInt(info.Size(), 10))
	io.Copy(w, f)
}

func reply(w http.ResponseWriter, value any) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(value)
}

func fail(w http.ResponseWriter, status int, message string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(map[string]string{"error": message})
}

type folderInfo struct {
	Path   string `json:"path"`
	Exists bool   `json:"exists"`
}

func (a *App) status() map[string]any {
	folders := []folderInfo{}
	for _, dir := range a.Folders() {
		info, err := os.Stat(dir)
		folders = append(folders, folderInfo{dir, err == nil && info.IsDir()})
	}
	a.mu.Lock()
	auto := a.settings.Folder == ""
	a.mu.Unlock()
	return map[string]any{
		"folders": folders, "auto": auto, "pending": a.tracker.Pending(),
		"autostart": autostartOn(), "windows": isWindows, "phone": a.phone.Status(),
	}
}

func (a *App) api(w http.ResponseWriter, r *http.Request, name string) {
	var body struct {
		ID     string `json:"id"`
		Folder string `json:"folder"`
		On     bool   `json:"on"`
		Do     string `json:"do"`
	}
	// The window's answer to the phone is the one large message.
	if r.Method == http.MethodPost && name != "phone/answer" {
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil && err != io.EOF {
			fail(w, http.StatusBadRequest, "bad request")
			return
		}
	}
	switch r.Method + " " + name {
	case "GET events":
		a.events(w, r)
	case "GET status":
		reply(w, a.status())
	case "GET shot":
		path := a.tracker.Path(r.URL.Query().Get("id"))
		data, err := os.ReadFile(path)
		if path == "" || err != nil {
			fail(w, http.StatusNotFound, "Das Bild ist nicht mehr da.")
			return
		}
		w.Header().Set("Content-Type", http.DetectContentType(data))
		w.Write(data)
	case "POST done":
		a.tracker.Done(body.ID)
		reply(w, map[string]bool{"ok": true})
	case "GET state":
		data, err := os.ReadFile(a.stateFile())
		if os.IsNotExist(err) {
			data = []byte("null")
		} else if err != nil {
			fail(w, http.StatusInternalServerError, err.Error())
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Write(data)
	case "PUT state":
		a.putState(w, r)
	case "POST folder":
		if err := a.setFolder(body.Folder); err != nil {
			fail(w, http.StatusBadRequest, err.Error())
			return
		}
		reply(w, a.status())
	case "POST choose":
		folder, err := chooseFolder()
		if err != nil {
			fail(w, http.StatusNotImplemented, err.Error())
			return
		}
		if folder != "" {
			if err := a.setFolder(folder); err != nil {
				fail(w, http.StatusBadRequest, err.Error())
				return
			}
		}
		reply(w, a.status())
	case "POST autostart":
		if err := setAutostart(body.On); err != nil {
			fail(w, http.StatusInternalServerError, err.Error())
			return
		}
		reply(w, a.status())
	case "POST phone":
		switch body.Do {
		case "pair":
			a.phone.Pair()
		case "cancel":
			a.phone.Cancel()
		case "forget":
			a.phone.Forget()
		}
		reply(w, a.phone.Status())
	case "GET phone/ask":
		if !a.inCharge(r) {
			fail(w, http.StatusConflict, "Das Logbuch ist in einem anderen Fenster offen.")
			return
		}
		reply(w, a.phone.Question())
	case "POST phone/answer":
		data, err := io.ReadAll(io.LimitReader(r.Body, maxMessage+1))
		id, _ := strconv.Atoi(r.URL.Query().Get("id"))
		if !a.inCharge(r) || err != nil || len(data) > maxMessage || !json.Valid(data) {
			fail(w, http.StatusBadRequest, "Das war zu viel für das Handy.")
			return
		}
		reply(w, map[string]bool{"ok": a.phone.Answer(id, data)})
	case "POST open":
		a.open()
		reply(w, map[string]bool{"ok": true})
	default:
		http.NotFound(w, r)
	}
}

func (a *App) stateFile() string { return filepath.Join(a.data, "logbuch.json") }

// putState takes the whole logbook from the page that is in charge. The one
// found at this start stays beside it (logbuch.json.bak).
func (a *App) putState(w http.ResponseWriter, r *http.Request) {
	data, err := io.ReadAll(io.LimitReader(r.Body, maxState+1))
	if err != nil || len(data) > maxState || !json.Valid(data) || len(data) == 0 || data[0] != '{' {
		fail(w, http.StatusBadRequest, "Das lässt sich nicht speichern.")
		return
	}
	client, _ := strconv.Atoi(r.URL.Query().Get("client"))
	a.mu.Lock()
	defer a.mu.Unlock() // one write at a time
	if client == 0 || client != a.client {
		fail(w, http.StatusConflict, "Das Logbuch ist in einem anderen Fenster offen.")
		return
	}
	if old, err := os.ReadFile(a.stateFile()); err == nil && !a.kept {
		if err := writeFile(a.stateFile()+".bak", old); err != nil {
			logf("no backup: %v", err)
		} else {
			a.kept = true
		}
	}
	if err := writeFile(a.stateFile(), data); err != nil {
		fail(w, http.StatusInternalServerError, "Speichern ging nicht: "+err.Error())
		return
	}
	reply(w, map[string]bool{"ok": true})
}

// events keeps a line open to the page: it learns of new pictures, and the
// program knows the window is still there.
func (a *App) events(w http.ResponseWriter, r *http.Request) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		fail(w, http.StatusInternalServerError, "no stream")
		return
	}
	a.mu.Lock()
	// The newest window is the one in charge.
	if a.current != nil {
		close(a.current)
	}
	mine := make(chan struct{})
	a.current = mine
	a.client++
	client := a.client
	a.live++
	a.ever = true
	a.mu.Unlock()
	defer func() {
		a.mu.Lock()
		a.live--
		a.lastLive = time.Now()
		a.mu.Unlock()
	}()

	w.Header().Set("Content-Type", "text/event-stream")
	send := func(event string, data int) bool {
		_, err := fmt.Fprintf(w, "event: %s\ndata: %d\n\n", event, data)
		flusher.Flush()
		return err == nil
	}
	alive := time.NewTicker(15 * time.Second)
	defer alive.Stop()
	for first := true; ; first = false {
		a.mu.Lock()
		news := a.news
		a.mu.Unlock()
		name := "news"
		if first {
			name = "hello"
		}
		if !send(name, client) {
			return
		}
	wait:
		for {
			select {
			case <-r.Context().Done():
				return
			case <-mine:
				send("gone", client)
				return
			case <-news:
				break wait
			case <-alive.C:
				if _, err := io.WriteString(w, ": da\n\n"); err != nil {
					return
				}
				flusher.Flush()
			}
		}
	}
}
