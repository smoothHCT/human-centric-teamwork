// Logbuch for Windows: a small program that serves its own page to itself, opens
// it as a window, and tells it about new screenshots. The page reads them (text
// recognition, on this computer) and keeps the logbook. A paired phone on the
// same network can bring its logbook and the PC's together (phone.go).
package main

import (
	"context"
	"embed"
	"encoding/json"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

//go:embed all:web
var web embed.FS

type instance struct {
	URL string `json:"url"`
}

func main() {
	data := flag.String("data", "", "folder for the logbook (default: %APPDATA%\\Logbuch)")
	folder := flag.String("folder", "", "watch this folder instead of finding the screenshot folder")
	noBrowser := flag.Bool("no-browser", false, "do not open a window")
	printURL := flag.Bool("print-url", false, "print the page's address")
	grace := flag.Duration("grace", 8*time.Second, "end this long after the window is closed")
	every := flag.Duration("every", time.Second, "how often the folders are looked at")
	port := flag.Int("sync-port", syncPort, "port for the phone (0 = any)")
	flag.Parse()
	if err := run(*data, *folder, *noBrowser, *printURL, *grace, *every, *port); err != nil {
		log.Print(err)
		showError("Das Logbuch konnte nicht starten:\n\n" + err.Error())
		os.Exit(1)
	}
}

func run(data, folder string, noBrowser, printURL bool, grace, every time.Duration, port int) error {
	if data == "" {
		base, err := os.UserConfigDir() // %APPDATA% on Windows
		if err != nil {
			return err
		}
		data = filepath.Join(base, "Logbuch")
	}
	if err := os.MkdirAll(data, 0o700); err != nil {
		return err
	}
	running := filepath.Join(data, "laeuft.json")
	release, first, err := lockInstance(data)
	if err != nil {
		return err
	}
	if !first {
		return callFirst(running, noBrowser)
	}
	defer release()
	if file, err := os.OpenFile(filepath.Join(data, "logbuch.log"), os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600); err == nil {
		log.SetOutput(file)
		defer file.Close()
	}

	pages, err := fs.Sub(web, "web")
	if err != nil {
		return err
	}
	if _, err := fs.Stat(pages, "index.html"); err != nil {
		return fmt.Errorf("built without its page: run node build.mjs")
	}
	app := NewApp(data, pages, screenshotFolders)
	if folder != "" {
		abs, err := filepath.Abs(folder)
		if err != nil {
			return err
		}
		if err := app.setFolder(abs); err != nil {
			return err
		}
	}
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return err
	}
	app.host = listener.Addr().String()
	app.open = func() {
		if !noBrowser {
			openWindow(app.URL())
		}
	}
	info, _ := json.Marshal(instance{app.URL()})
	if err := writeFile(running, info); err != nil {
		return err
	}
	defer os.Remove(running)

	app.phone.port = port
	app.phone.Start() // only if a phone is paired
	defer app.phone.Stop()
	app.Scan() // before the window: what was made while closed
	server := &http.Server{Handler: app, ReadHeaderTimeout: 10 * time.Second}
	failed := make(chan error, 1)
	go func() { failed <- server.Serve(listener) }()
	if printURL {
		fmt.Println(app.URL())
	}
	app.open()

	tick := time.NewTicker(every)
	defer tick.Stop()
	for {
		select {
		case err := <-failed:
			return err
		case <-tick.C:
			app.Scan()
			app.phone.Tick()
			idle, ever := app.Idle()
			// The first window may take long to come up.
			limit := grace
			if !ever {
				limit = max(grace, 2*time.Minute)
			}
			if idle > limit {
				stop, cancel := context.WithTimeout(context.Background(), 3*time.Second)
				defer cancel()
				server.Shutdown(stop) // lets a save in progress finish
				return nil
			}
		}
	}
}

// callFirst: the Logbuch runs already. Bring its window up, or have it open one.
func callFirst(running string, noBrowser bool) error {
	if !noBrowser && focusWindow() {
		return nil
	}
	var other instance
	for range 20 { // it may be starting this very moment
		raw, err := os.ReadFile(running)
		if err == nil && json.Unmarshal(raw, &other) == nil && strings.HasPrefix(other.URL, "http://127.0.0.1:") {
			request, err := http.NewRequest(http.MethodPost, other.URL+"api/open", strings.NewReader("{}"))
			if err != nil {
				return err
			}
			request.Header.Set("Origin", "http://"+request.URL.Host)
			response, err := (&http.Client{Timeout: 3 * time.Second}).Do(request)
			if err == nil {
				response.Body.Close()
				return nil
			}
		}
		time.Sleep(200 * time.Millisecond)
	}
	return fmt.Errorf("Das Logbuch läuft schon, antwortet aber nicht. Starte den PC neu oder beende „Logbuch.exe“ im Task-Manager.")
}
