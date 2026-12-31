package main

// Finds new screenshots. A file counts once it was not there at the first
// start, has stopped growing and is whole; and it is handed out once, also
// across restarts. Looking is done by listing the folders: screenshots are few,
// and it works the same with OneDrive and on every system.

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"slices"
	"sort"
	"strings"
	"sync"
	"time"
)

const (
	maxFile   = 40 << 20         // bytes; larger is no screenshot
	maxHashes = 20000            // contents remembered, so that a copy is not filed again
	patience  = 60 * time.Second // then a file that never looks whole is handed out anyway
	slack     = 5 * time.Second  // file times are coarser than the clock
)

type mark struct {
	Size  int64 `json:"size"`
	Mtime int64 `json:"mtime"`
}

type folderMemory struct {
	Since int64           `json:"since"` // ms; older files are not new
	Done  map[string]mark `json:"done"`  // by file name
}

type memory struct {
	Since   int64                    `json:"since"` // the first start, ms
	Folders map[string]*folderMemory `json:"folders"`
	Hashes  []string                 `json:"hashes"`
}

// Shot is a new screenshot waiting to be read by the page.
type Shot struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Size  int64  `json:"size"`
	Mtime int64  `json:"mtime"` // ms
	Hash  string `json:"hash"`
	path  string
	dir   string
}

type sighting struct {
	mark  mark
	since time.Time // unchanged since
}

type Tracker struct {
	mu      sync.Mutex
	file    string // where the memory is kept
	mem     memory
	pending map[string]Shot
	seen    map[string]sighting // files not yet handed out, by path
	now     func() time.Time
}

func NewTracker(file string) *Tracker {
	t := &Tracker{file: file, pending: map[string]Shot{}, seen: map[string]sighting{}, now: time.Now}
	if data, err := os.ReadFile(file); err == nil {
		if json.Unmarshal(data, &t.mem) != nil {
			// Unreadable: start over. Everything now in the folders counts as old.
			t.mem = memory{}
		}
	}
	if t.mem.Folders == nil {
		t.mem.Folders = map[string]*folderMemory{}
	}
	return t
}

func isPicture(name string) bool {
	switch strings.ToLower(filepath.Ext(name)) {
	case ".png", ".jpg", ".jpeg":
		return !strings.HasPrefix(name, "~") && !strings.HasPrefix(name, ".")
	}
	return false
}

// list → the pictures of a folder. ok is false if it cannot be read just now.
func list(dir string) (map[string]mark, bool) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, false
	}
	out := map[string]mark{}
	for _, entry := range entries {
		if entry.IsDir() || !isPicture(entry.Name()) {
			continue
		}
		info, err := entry.Info()
		if err != nil {
			continue
		}
		out[entry.Name()] = mark{info.Size(), info.ModTime().UnixMilli()}
	}
	return out, true
}

// whole reads the file if it is complete: a PNG ends with its IEND chunk, a
// JPEG with its end marker.
func whole(path string) (data []byte, complete bool) {
	f, err := os.Open(path)
	if err != nil {
		return nil, false // still locked by whoever writes it
	}
	defer f.Close()
	data, err = io.ReadAll(io.LimitReader(f, maxFile+1))
	if err != nil || len(data) > maxFile {
		return nil, false
	}
	switch {
	case bytes.HasPrefix(data, []byte("\x89PNG")):
		return data, len(data) > 20 && string(data[len(data)-8:len(data)-4]) == "IEND"
	case bytes.HasPrefix(data, []byte{0xff, 0xd8}):
		return data, bytes.HasSuffix(bytes.TrimRight(data, "\x00"), []byte{0xff, 0xd9})
	}
	return data, false
}

func idOf(path string, m mark) string {
	sum := sha256.Sum256([]byte(path + "|" + time.UnixMilli(m.Mtime).UTC().String()))
	return hex.EncodeToString(sum[:8])
}

// Watch sets the folders looked at. At the first start, and when a folder is
// chosen by hand, what is in it already is not new. A screenshot folder that
// turns up later (Windows makes it with the first screenshot, OneDrive moves
// it) counts from the first start, so that nothing gets lost.
func (t *Tracker) Watch(dirs []string, chosen bool) {
	t.mu.Lock()
	defer t.mu.Unlock()
	changed := false
	first := t.mem.Since == 0
	if first {
		t.mem.Since = t.now().UnixMilli()
		changed = true
	}
	for _, dir := range dirs {
		if t.mem.Folders[dir] != nil {
			continue
		}
		folder := &folderMemory{Since: t.mem.Since, Done: map[string]mark{}}
		if first || chosen {
			folder.Since = t.now().UnixMilli()
			if files, ok := list(dir); ok {
				folder.Done = files
			}
		}
		t.mem.Folders[dir] = folder
		changed = true
	}
	for dir := range t.mem.Folders {
		if !slices.Contains(dirs, dir) {
			delete(t.mem.Folders, dir)
			changed = true
		}
	}
	for id, shot := range t.pending {
		if !slices.Contains(dirs, shot.dir) {
			delete(t.pending, id)
		}
	}
	if changed {
		t.save()
	}
}

// Scan looks once and says whether there is something new to read.
func (t *Tracker) Scan() bool {
	t.mu.Lock()
	defer t.mu.Unlock()
	now := t.now()
	added, dirty := false, false
	present := map[string]bool{}
	waiting := map[string]bool{}
	for _, shot := range t.pending {
		waiting[shot.path] = true
	}
	for dir, folder := range t.mem.Folders {
		files, ok := list(dir)
		if !ok {
			continue
		}
		// A name that is gone may be used again by another picture.
		for name := range folder.Done {
			if _, there := files[name]; !there {
				delete(folder.Done, name)
				dirty = true
			}
		}
		for name, m := range files {
			path := filepath.Join(dir, name)
			present[path] = true
			if _, done := folder.Done[name]; done || waiting[path] || m.Mtime < folder.Since-slack.Milliseconds() {
				continue
			}
			last, known := t.seen[path]
			if !known || last.mark != m {
				t.seen[path] = sighting{m, now}
				continue // wait until it stops growing
			}
			if m.Size == 0 {
				continue
			}
			data, complete := whole(path)
			if data == nil || (!complete && now.Sub(last.since) < patience) {
				continue
			}
			sum := sha256.Sum256(data)
			hash := hex.EncodeToString(sum[:])
			delete(t.seen, path)
			if slices.Contains(t.mem.Hashes, hash) || t.waitingHash(hash) {
				folder.Done[name] = m // a copy of one already had
				dirty = true
				continue
			}
			id := idOf(path, m)
			t.pending[id] = Shot{ID: id, Name: name, Size: m.Size, Mtime: m.Mtime, Hash: hash, path: path, dir: dir}
			added = true
		}
	}
	for id, shot := range t.pending {
		if !present[shot.path] {
			if _, err := os.Stat(shot.path); os.IsNotExist(err) {
				delete(t.pending, id) // deleted before it was read
			}
		}
	}
	if dirty {
		t.save()
	}
	return added
}

func (t *Tracker) waitingHash(hash string) bool {
	for _, shot := range t.pending {
		if shot.Hash == hash {
			return true
		}
	}
	return false
}

// Pending → what waits to be read, oldest first.
func (t *Tracker) Pending() []Shot {
	t.mu.Lock()
	defer t.mu.Unlock()
	out := make([]Shot, 0, len(t.pending))
	for _, shot := range t.pending {
		out = append(out, shot)
	}
	sort.Slice(out, func(i, j int) bool {
		return out[i].Mtime < out[j].Mtime || (out[i].Mtime == out[j].Mtime && out[i].Name < out[j].Name)
	})
	return out
}

// Path of a waiting picture, or "".
func (t *Tracker) Path(id string) string {
	t.mu.Lock()
	defer t.mu.Unlock()
	return t.pending[id].path
}

// Done: the page has filed it. It will not be handed out again.
func (t *Tracker) Done(id string) {
	t.mu.Lock()
	defer t.mu.Unlock()
	shot, ok := t.pending[id]
	if !ok {
		return
	}
	delete(t.pending, id)
	if folder := t.mem.Folders[shot.dir]; folder != nil {
		folder.Done[shot.Name] = mark{shot.Size, shot.Mtime}
	}
	t.mem.Hashes = append(t.mem.Hashes, shot.Hash)
	if len(t.mem.Hashes) > maxHashes {
		t.mem.Hashes = t.mem.Hashes[len(t.mem.Hashes)-maxHashes:]
	}
	t.save()
}

func (t *Tracker) save() {
	data, err := json.Marshal(t.mem)
	if err == nil {
		err = writeFile(t.file, data)
	}
	if err != nil {
		logf("memory of screenshots not saved: %v", err)
	}
}
