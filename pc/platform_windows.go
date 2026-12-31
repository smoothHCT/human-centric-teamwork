package main

// Everything that needs Windows itself. Nothing here asks for admin rights; the
// one thing written outside the data folder is the autostart entry of this
// user, and only when switched on.

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"syscall"
	"unsafe"
)

const isWindows = true

var (
	shell32  = syscall.NewLazyDLL("shell32.dll")
	ole32    = syscall.NewLazyDLL("ole32.dll")
	user32   = syscall.NewLazyDLL("user32.dll")
	kernel32 = syscall.NewLazyDLL("kernel32.dll")
	advapi32 = syscall.NewLazyDLL("advapi32.dll")

	getKnownFolderPath  = shell32.NewProc("SHGetKnownFolderPath")
	browseForFolder     = shell32.NewProc("SHBrowseForFolderW")
	pathFromIDList      = shell32.NewProc("SHGetPathFromIDListW")
	shellExecute        = shell32.NewProc("ShellExecuteW")
	coTaskMemFree       = ole32.NewProc("CoTaskMemFree")
	oleInitialize       = ole32.NewProc("OleInitialize")
	oleUninitialize     = ole32.NewProc("OleUninitialize")
	enumWindows         = user32.NewProc("EnumWindows")
	getWindowText       = user32.NewProc("GetWindowTextW")
	getClassName        = user32.NewProc("GetClassNameW")
	isWindowVisible     = user32.NewProc("IsWindowVisible")
	isIconic            = user32.NewProc("IsIconic")
	showWindow          = user32.NewProc("ShowWindow")
	setForegroundWindow = user32.NewProc("SetForegroundWindow")
	getForegroundWindow = user32.NewProc("GetForegroundWindow")
	messageBox          = user32.NewProc("MessageBoxW")
	createMutex         = kernel32.NewProc("CreateMutexW")
	regSetValueEx       = advapi32.NewProc("RegSetValueExW")
	regDeleteValue      = advapi32.NewProc("RegDeleteValueW")
)

var (
	folderScreenshots = syscall.GUID{Data1: 0xb7bede81, Data2: 0xdf94, Data3: 0x4682, Data4: [8]byte{0xa7, 0xd8, 0x57, 0xa5, 0x26, 0x20, 0xb8, 0x6f}}
	folderPictures    = syscall.GUID{Data1: 0x33e28130, Data2: 0x4e1e, Data3: 0x4676, Data4: [8]byte{0x83, 0x5a, 0x98, 0x39, 0x5c, 0x3b, 0xc3, 0xbb}}
)

func wide(s string) *uint16 {
	p, _ := syscall.UTF16PtrFromString(strings.ReplaceAll(s, "\x00", ""))
	return p
}

func textAt(p *uint16) string {
	if p == nil {
		return ""
	}
	var out []uint16
	for ; *p != 0; p = (*uint16)(unsafe.Add(unsafe.Pointer(p), 2)) {
		out = append(out, *p)
	}
	return syscall.UTF16ToString(out)
}

// knownFolder → where Windows says a folder is, also when OneDrive moved it.
func knownFolder(id *syscall.GUID) string {
	var p *uint16
	const dontVerify = 0x4000 // also if it does not exist yet
	result, _, _ := getKnownFolderPath.Call(uintptr(unsafe.Pointer(id)), dontVerify, 0, uintptr(unsafe.Pointer(&p)))
	defer coTaskMemFree.Call(uintptr(unsafe.Pointer(p)))
	if result != 0 {
		return ""
	}
	return textAt(p)
}

// screenshotFolders → the one Windows names, and every other place screenshots
// land: OneDrive keeps its own, in German with German names.
func screenshotFolders() []string {
	known := knownFolder(&folderScreenshots)
	if known == "" {
		known = filepath.Join(os.Getenv("USERPROFILE"), "Pictures", "Screenshots")
	}
	bases := []string{knownFolder(&folderPictures), filepath.Join(os.Getenv("USERPROFILE"), "Pictures")}
	for _, name := range []string{"OneDrive", "OneDriveConsumer", "OneDriveCommercial"} {
		if root := os.Getenv(name); root != "" {
			bases = append(bases, filepath.Join(root, "Pictures"), filepath.Join(root, "Bilder"))
		}
	}
	out := []string{filepath.Clean(known)}
	seen := []string{strings.ToLower(out[0])}
	for _, base := range bases {
		if base == "" {
			continue
		}
		for _, name := range []string{"Screenshots", "Bildschirmfotos"} {
			dir := filepath.Join(base, name)
			key := strings.ToLower(dir)
			if info, err := os.Stat(dir); err != nil || !info.IsDir() || slices.Contains(seen, key) {
				continue
			}
			seen = append(seen, key)
			out = append(out, dir)
		}
	}
	return out
}

// openWindow shows the page as a window of its own: Edge, else Chrome, else
// whatever browser is set.
func openWindow(url string) {
	roots := []string{os.Getenv("ProgramFiles(x86)"), os.Getenv("ProgramFiles"), os.Getenv("LocalAppData")}
	for _, program := range []string{`Microsoft\Edge\Application\msedge.exe`, `Google\Chrome\Application\chrome.exe`} {
		for _, root := range roots {
			if root == "" {
				continue
			}
			path := filepath.Join(root, program)
			if _, err := os.Stat(path); err != nil {
				continue
			}
			command := exec.Command(path, "--app="+url, "--window-size=1120,860")
			if err := command.Start(); err == nil {
				command.Process.Release()
				return
			}
		}
	}
	result, _, _ := shellExecute.Call(0, uintptr(unsafe.Pointer(wide("open"))), uintptr(unsafe.Pointer(wide(url))), 0, 0, 1)
	if result <= 32 {
		showError("Kein Browser gefunden. Das Logbuch braucht Microsoft Edge oder Google Chrome.")
	}
}

// focusWindow brings the Logbuch's window to the front, if there is one.
func focusWindow() bool {
	var found uintptr
	enumWindows.Call(syscall.NewCallback(func(window, _ uintptr) uintptr {
		var title, class [64]uint16
		if visible, _, _ := isWindowVisible.Call(window); visible == 0 {
			return 1
		}
		getWindowText.Call(window, uintptr(unsafe.Pointer(&title[0])), uintptr(len(title)))
		getClassName.Call(window, uintptr(unsafe.Pointer(&class[0])), uintptr(len(class)))
		if syscall.UTF16ToString(title[:]) == "Logbuch" && strings.HasPrefix(syscall.UTF16ToString(class[:]), "Chrome_WidgetWin") {
			found = window
			return 0
		}
		return 1
	}), 0)
	if found == 0 {
		return false
	}
	if small, _, _ := isIconic.Call(found); small != 0 {
		showWindow.Call(found, 9) // SW_RESTORE
	}
	setForegroundWindow.Call(found)
	return true
}

// lockInstance: one Logbuch per user and data folder. Windows lets the name go
// when the program ends.
func lockInstance(data string) (release func(), first bool, err error) {
	sum := sha256.Sum256([]byte(strings.ToLower(data)))
	handle, _, callErr := createMutex.Call(0, 0, uintptr(unsafe.Pointer(wide(`Local\Logbuch-`+hex.EncodeToString(sum[:8])))))
	if handle == 0 {
		return nil, false, callErr
	}
	if errors.Is(callErr, syscall.ERROR_ALREADY_EXISTS) {
		syscall.CloseHandle(syscall.Handle(handle))
		return nil, false, nil
	}
	return func() { syscall.CloseHandle(syscall.Handle(handle)) }, true, nil
}

type browseInfo struct {
	owner   uintptr
	root    uintptr
	display *uint16
	title   *uint16
	flags   uint32
	fn      uintptr
	param   uintptr
	image   int32
}

// chooseFolder shows Windows' own dialog. "" without error: the user closed it.
func chooseFolder() (string, error) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	oleInitialize.Call(0)
	defer oleUninitialize.Call()
	var display, path [32768]uint16
	owner, _, _ := getForegroundWindow.Call()
	info := browseInfo{
		owner: owner, display: &display[0],
		title: wide("In welchem Ordner liegen deine Bildschirmfotos?"),
		flags: 0x1 | 0x40, // only real folders, new style
	}
	list, _, _ := browseForFolder.Call(uintptr(unsafe.Pointer(&info)))
	if list == 0 {
		return "", nil
	}
	defer coTaskMemFree.Call(list)
	if ok, _, _ := pathFromIDList.Call(list, uintptr(unsafe.Pointer(&path[0]))); ok == 0 {
		return "", errors.New("Das ist kein Ordner auf diesem PC.")
	}
	return syscall.UTF16ToString(path[:]), nil
}

const runKey = `Software\Microsoft\Windows\CurrentVersion\Run`
const runName = "Logbuch"

func openRun(access uint32) (syscall.Handle, error) {
	var key syscall.Handle
	err := syscall.RegOpenKeyEx(syscall.HKEY_CURRENT_USER, wide(runKey), 0, access, &key)
	return key, err
}

func autostartOn() bool {
	key, err := openRun(syscall.KEY_QUERY_VALUE)
	if err != nil {
		return false
	}
	defer syscall.RegCloseKey(key)
	var size uint32
	return syscall.RegQueryValueEx(key, wide(runName), nil, nil, nil, &size) == nil
}

func setAutostart(on bool) error {
	key, err := openRun(syscall.KEY_SET_VALUE)
	if err != nil {
		return err
	}
	defer syscall.RegCloseKey(key)
	if !on {
		result, _, _ := regDeleteValue.Call(uintptr(key), uintptr(unsafe.Pointer(wide(runName))))
		if result != 0 && syscall.Errno(result) != syscall.ERROR_FILE_NOT_FOUND {
			return syscall.Errno(result)
		}
		return nil
	}
	program, err := os.Executable()
	if err != nil {
		return err
	}
	value, err := syscall.UTF16FromString(`"` + program + `"`)
	if err != nil {
		return err
	}
	result, _, _ := regSetValueEx.Call(uintptr(key), uintptr(unsafe.Pointer(wide(runName))), 0, syscall.REG_SZ,
		uintptr(unsafe.Pointer(&value[0])), uintptr(len(value)*2))
	if result != 0 {
		return syscall.Errno(result)
	}
	return nil
}

func showError(message string) {
	messageBox.Call(0, uintptr(unsafe.Pointer(wide(message))), uintptr(unsafe.Pointer(wide("Logbuch"))), 0x10)
}
