//go:build !windows

package main

// Linux and others: enough to build and test the program; the product is the
// Windows one.

import (
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
)

const isWindows = false

func screenshotFolders() []string {
	home, _ := os.UserHomeDir()
	return []string{filepath.Join(home, "Pictures", "Screenshots")}
}

func openWindow(url string) {
	if err := exec.Command("xdg-open", url).Start(); err != nil {
		fmt.Println(url)
	}
}

func focusWindow() bool { return false }

func lockInstance(data string) (release func(), first bool, err error) {
	f, err := os.OpenFile(filepath.Join(data, "sperre"), os.O_CREATE|os.O_RDWR, 0o600)
	if err != nil {
		return nil, false, err
	}
	if syscall.Flock(int(f.Fd()), syscall.LOCK_EX|syscall.LOCK_NB) != nil {
		f.Close()
		return nil, false, nil
	}
	return func() { f.Close() }, true, nil
}

func chooseFolder() (string, error) {
	return "", errors.New("Den Ordner-Dialog gibt es nur unter Windows. Gib den Pfad ein.")
}

func autostartOn() bool { return false }

func setAutostart(bool) error { return errors.New("Das geht nur unter Windows.") }

func showError(message string) { fmt.Fprintln(os.Stderr, message) }
