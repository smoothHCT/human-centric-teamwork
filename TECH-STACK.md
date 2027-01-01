# Tech-Stack der Chat-App

Stand: Version **29.0** (versionCode 75). Überblick über Stand und Regeln: [`Gedächtnis.md`](Gedächtnis.md).

## Auf einen Blick

Eine native Android-Hülle in **Kotlin** mit einer Oberfläche in **HTML, CSS und JavaScript**
(WebView). Das Sprachmodell läuft **auf dem Handy**. Es gibt keinen eigenen Server, kein
Benutzerkonto und keine Datenbank; alles Gespeicherte bleibt auf dem Gerät. Online-Dienste
sind freiwillig und laufen mit dem eigenen Schlüssel.

```
┌─ APK (arm64, etwa 53 MB) ──────────────────────────────────┐
│  WebView: chatbot/  (HTML, CSS, ES-Module, WebGL-Licht)    │
│        ▲  Nachrichten als JSON (backend.js)                │
│        ▼                                                   │
│  Kotlin: ChatController                                    │
│    LiteRT-LM (Gemma) · ONNX Runtime (Stimme) · ML Kit      │
│    Spracherkennung · Kamera · PDF · Wecker · Erinnerungen  │
└────────────────────────────────────────────────────────────┘
        │ nur auf Wunsch, ab 18
        ▼
  Wikipedia · ElevenLabs · DeepSeek · OpenRouter
```

## Sprachen und Umfang

| Teil | Sprache | Umfang etwa |
|---|---|---|
| Oberfläche (`chatbot/`) | JavaScript ohne Framework, HTML, CSS | 19 600 Zeilen (ohne Lernstoff) |
| Android (`android/`) | Kotlin | 4 600 Zeilen |
| Lernstoff (`chatbot/school/`) | JavaScript-Daten | 7 Fächer, Klasse 5–10 |

Die Oberfläche hat **keine npm-Abhängigkeiten** und keinen Build-Schritt. Eine
Content-Security-Policy erlaubt nur eigene Dateien.

## Android

| | |
|---|---|
| Paket | `com.hctresearch.chatbot` |
| Android | ab 8.0 (minSdk 26), Ziel und Compile-SDK 36 |
| Prozessor | nur `arm64-v8a` |
| Gradle / Android-Plugin / Kotlin | 8.14.3 / 8.13.2 / 2.4.0 |
| Java-Ziel | 17 |
| Signatur | Debug-Schlüssel (für Stores wird ein eigener gebraucht) |

### Bibliotheken

| Bibliothek | Version | Wofür |
|---|---|---|
| `com.google.ai.edge.litertlm:litertlm-android` | 0.21.0 | Sprachmodell auf dem Handy (GPU, sonst CPU) |
| `com.microsoft.onnxruntime:onnxruntime-android` | 1.32.0 | Stimme auf dem Handy |
| `com.google.mlkit:translate` | 17.0.3 | Übersetzen |
| `com.google.mlkit:text-recognition` | 16.0.1 | Texterkennung (lateinische Schrift) |
| `com.google.mlkit:language-id` | 17.0.6 | Sprache eines Textes erkennen |
| `androidx.core:core-ktx` | 1.17.0 | Android-Grundlagen |
| `androidx.webkit:webkit` | 1.14.0 | Oberfläche aus den App-Dateien laden |

### Vom Android-System genutzt

`SpeechRecognizer` (Zuhören), `TextToSpeech` (Vorlesen beim Übersetzen), `AudioTrack`
(Wiedergabe), `PdfRenderer` (PDF-Seiten), `AlarmManager` (Erinnerungen), Wecker-App
(Wecker und Timer), Schnelleinstellungs-Kachel, Teilen aus anderen Apps.

Berechtigungen: Internet, Netzstatus, Mikrofon, Kamera, Wecker stellen, Benachrichtigungen,
Start nach Neustart.

### Kotlin-Dateien

| Datei | Aufgabe |
|---|---|
| `MainActivity` | WebView, Dateiauswahl, Zurück-Taste |
| `ChatController` | Verteilt die Nachrichten der Oberfläche |
| `ChatSession`, `ModelStore` | Modell benutzen, laden und prüfen |
| `Voice`, `VoiceStore`, `PocketTts`, `SentencePiece`, `Pacer` | Stimme und ihr Pegel fürs Licht |
| `Ears` | Spracherkennung |
| `Online` | Wikipedia, ElevenLabs, DeepSeek, OpenRouter |
| `Guard`, `Minor` | Krisen-Hilfe und Altersregeln |
| `CheckIn`, `PhoneClock`, `Incoming`, `ShareActivity` | Erinnerungen, Wecker, Teilen |
| `translate/` | Übersetzer, Texterkennung, Kamera-Layout, PDF-Text, Kachel |

## Modelle

| Modell | Größe | Läuft | Quelle |
|---|---|---|---|
| Gemma 4 E2B (`litert-lm`) – Text und Bild | 2,5 GB | Handy | huggingface.co/litert-community |
| Pocket TTS, deutsch (ONNX) – Stimmen „Anna“, „Mary“ | 140 MB | Handy | KevinAHM, Kyutai (CC BY 4.0) |
| Pocket TTS, englisch (optional) | 140 MB | Handy | wie oben |
| ML-Kit-Sprachpakete | etwa 30 MB je Sprache | Handy | Google |

Die Modelle stecken nicht in der APK. Sie werden einmal geladen und per Prüfsumme kontrolliert.
Kontextgrenze des Modells in der App: 4 096 Token.

## Online-Dienste (freiwillig)

| Dienst | Wofür | Modell / Endpunkt |
|---|---|---|
| Wikipedia (ohne Schlüssel) | Nachschlagen, Deep Research | `de.wikipedia.org/w/api.php` |
| ElevenLabs | natürlichere Stimme | `eleven_v4_turbo`, sonst `eleven_multilingual_v2` |
| DeepSeek | Online-Modell | `deepseek-flash` |
| OpenRouter | Online-Modell nach Wahl | `openrouter.ai/api/v1` |

## Oberfläche

- **Werkzeuge (seit 29.0):** `chatbot/tools/` (Kamera, Einkreisen, Scannen mit PDF, Aufnehmen,
  Prüfsumme) mit `Sight.kt`, `Dictation.kt`, `Checksum.kt`, `ShaShareActivity.kt`. Keine neuen Bibliotheken.
- **Partikel (Handy):** eigene WebGL-Grafik ohne Bibliotheken (`stream.js`, `scenes.js`,
  rund 4.000 Partikel, Bewegung auf dem Grafikchip; ruht beim Berühren, verdeckt und im
  Leerlauf; CSS-Verlauf als Ersatz). Das PC-Programm nutzt weiter `light.js`. Wellenform: `wave.js`.
- **Module:** `now.js` („Was jetzt?“), `pocket.js` (Tasche), `scan.js` (Foto-Scan), `peek.js`
    (Live-Vorschau), `research/research.js` (Deep Research), `gathering.js` (Wörter beim Denken). `logbook/` (TryHackMe-Logbuch: Befehle erkennen und aus eigenem Wörterbuch erklären), `swipe.js` (Blätter wegwischen).

**Logbuch am PC** (`pc/`): Go-Programm (`Logbuch.exe`, nur Standardbibliothek), Oberfläche in HTML/JS,
Texterkennung mit tesseract.js, gebaut mit esbuild über `node build.mjs`. Abgleich mit dem Handy im
Heimnetz: TCP/UDP, PBKDF2 und AES-256-GCM (Kotlin: `PcLink.kt`, `PcSync.kt`, `WifiNet.kt`).
- **Gestaltung:** gemeinsame Variablen und Bausteine in `theme.css`.
- **Schrift:** Inter und Bricolage Grotesque, mitgeliefert (Lizenzen in `chatbot/fonts/`).
- **Speicher:** `localStorage` (Chats, Gemerktes, Notizbücher, Lernstand). Schlüssel liegen
  getrennt in den privaten Einstellungen der App.
- **Notizbücher:** eigene Textsuche (BM25-ähnlich) und eigenes Wissensnetz, ohne Datenbank.
- **Bilder:** Nachweise in `docs/bildquellen*.md`.

## Desktop-Variante

Dieselbe Oberfläche läuft im Browser mit [Ollama](https://ollama.com) (`gemma4:e2b`) auf
`127.0.0.1:11434`, siehe [`chatbot/README.md`](chatbot/README.md). Die Handy-Funktionen
(Kamera-Übersetzen, PDF, Deep Research …) gibt es dort nicht.

## Tests und Werkzeuge

| | |
|---|---|
| Web-Tests | Node 22, Playwright mit Chromium, python3, ffmpeg; `tests/run.sh` |
| Android-Tests | JUnit 4.13.2, Robolectric 4.16, kotlinx-coroutines-test 1.10.2 |
| Versionsverwaltung | Git, GitHub |
| Auslieferung | APK direkt zum Installieren; kein Store, keine CI |
