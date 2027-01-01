# Gedächtnis: die Chat-App

Stand: Version **29.0** (versionCode 75). Wer hier weiterarbeitet, liest zuerst diese Datei.
Technik im Einzelnen: [`TECH-STACK.md`](TECH-STACK.md).
Dieses Repository ist **öffentlich**: keine Schlüssel, keine persönlichen Daten hier hineinschreiben.

## Worum es geht

Eine deutschsprachige KI-Freund- und Lern-App für Android. Das Sprachmodell (Gemma 4 E2B)
läuft auf dem Handy. Statt einer Figur trägt Licht aus Partikeln die Oberfläche („Strömung“, auf „Idee 3“).
Ziel: eine App zum Veröffentlichen, die nützt statt süchtig zu machen.

- Zweig: `claude/beautiful-volta-hec6p0`. Noch nicht in `main`, kein Pull Request.
- App-Name im Launcher: „Gemma Chat“ (noch nicht endgültig). Figur, Hände, Gesten und die
  Glimmis sind entfernt; die fünf Charaktere sind nur noch Tonlagen.
- Der Rest des Repositorys (`SKILL.md`, `docs/index.html` …) ist das ältere Projekt
  „Human-Centric Teamwork“.

## Was die App kann

Das „+“ in der Pille (oder der Ortsname oben) öffnet „Was jetzt?“: Foto, Lernen, Übersetzen,
Recherche, Notizbücher und alles Weitere. Getippt gehen die Befehle weiterhin. Unter „/“ wird nur `/deepresearch` vorgeschlagen.

| Befehl | Funktion |
|---|---|
| (einfach schreiben oder sprechen) | Chat mit Stimme, Fotos (Schrift wird sofort erkannt), Gedächtnis, Liste der Chats, Wecker und Timer |
| `/freund`, `/freund aus` | Freund-Modus mit eigenem Namen und Abendnachricht |
| `/lernen`, `/lernen aus` | Realschule Bayern 5–10: Mathe, Physik, Englisch, Biologie, Chemie, Geographie, Geschichte; Lernpfad, Tipps, „Warum“, Schieberegler |
| `/übersetzen` | Sprechen, Kamera (Text markieren und übersetzen), Texte, Verlauf |
| `/notizbuch` | Eigene Quellen (Text, Datei, PDF, Buchfoto, aus /Lernen, Web), Fragen mit Belegsatz, Stellen, Lückentext, Wissensnetz |
| `/deepresearch Thema` | Das Modell liest mindestens 20 ganze Wikipedia-Artikel (sehr gründlich 30) und schreibt einen Bericht mit mindestens 500 Wörtern; wird ein Notizbuch |

Dazu: fünf Tonlagen, „Über dich“ (Gemerktes ansehen und löschen) und die **Tasche**
(„Behalten“ unter einer Antwort, nur auf dem Gerät, `chatbot/pocket.js`).
Sachfragen werden zuerst in Wikipedia nachgeschlagen (seit 21.1, weil das kleine Modell selten
zugibt, etwas nicht zu wissen); dabei sieht man live, was gelesen wird. Nur ab 18; im Menü abschaltbar. Seit 22.0 sind nachgeschlagene Antworten ausführlich, und darunter startet ein Knopf
„Ganz genau nachforschen“ Deep Research. Eine Websuche gibt es seit 21.0 nicht mehr (Tavily wurde auf
Wunsch ganz entfernt).

## Eigener Suchdienst (`such-dienst/`)

Getrennt von der App: antwortet wie Tavily (Suche, Seitentext, Recherche), mit SearXNG oder
Brave. Erste Version; Stand und offene Punkte stehen in `such-dienst/README.md`. Die App
nutzt ihn noch nicht, und er läuft noch auf keinem Server.

## Altersregeln (`chatbot/age.js`)

Die Altersfrage kommt beim ersten Start. Sie ist keine Kindersicherung.

- **Bis 12:** nur Lernen; kein freier Chat, kein Mikrofon, keine Fotos.
- **13–17:** Chat, Freund-Modus, Übersetzen, Notizbücher; nichts Online (keine Online-Modelle,
  kein ElevenLabs, keine Websuche), keine Abendnachricht.
- **Ab 18:** alles.

## Online-Dienste (freiwillig, eigener Schlüssel im Menü, nur auf dem Handy gespeichert)

- **Wikipedia** (Nachschlagen, ohne Schlüssel).
- **ElevenLabs** (Stimme), **DeepSeek** oder **OpenRouter** (Online-Modell).
- Text von einem Foto wird nie gemerkt oder von selbst nachgeschlagen (`ownWords` in `reply.js`).
- Automatisch gesucht wird nie in Krisen und bei Gefährlichem; Persönliches nur auf Antippen
  (Stichwort-Erkennung in `chatbot/reply.js`, kann etwas übersehen).

## Aufbau

- `chatbot/` – die Oberfläche (HTML, CSS, ES-Module, WebGL-Licht), auch die Assets der App.
  Wichtig: `app.js` (Ablauf), `backend.js` (Brücke zum Handy), `reply.js` (Tags, Krisen,
  Nachschlagen), `stream.js`/`scenes.js` (Partikel), `light.js` (noch für das PC-Programm), `now.js`, `pocket.js`, `translate/`, `notebook/`, `research/`,
  `school/`. Gemeinsame Farben, Schriften, Kurven und Bausteine: `theme.css`.
  `tools/`: Kamera, Einkreisen, Scannen, Aufnehmen, Prüfsumme (auf dem Handy dazu
  `Dictation.kt`, `Checksum.kt`, `Sight.kt`). Nicht bis 12.
- `android/` – Kotlin: Modell (LiteRT-LM), Stimme, Kamera, Suche, PDF. minSdk 26, targetSdk 36.
- `docs/lernen-paedagogik.md` pädagogische Regeln, `docs/schulstoff-format.md` Format der
  Aufgaben, `docs/bildquellen*.md` Bildnachweise.

## Bauen, testen, ausliefern

- Tests: `tests/run.sh` (etwa eine Stunde; Node 22, Playwright, ffmpeg).
  Android: `cd android && ./gradlew :app:testReleaseUnitTest`.
- Version in `android/app/build.gradle.kts` hochzählen (Android installiert nichts Älteres),
  dann `./gradlew :app:assembleRelease`, APK prüfen, committen, pushen, APK schicken.
- **Signaturschlüssel:** `~/.android/debug.keystore` der Arbeitsumgebung, Zertifikat SHA-256
  beginnt mit `0d9263b49f723513`. Er liegt absichtlich nicht im Repository. Ohne genau diesen
  Schlüssel lässt sich eine neue APK nicht über die installierte App installieren.

## Arbeitsweise

- Deutsch, per Du, kurz und klar. Getestet wird am Handy; fertige Stände kommen als APK,
  Neues gern als Bild.
- Bei neuen Funktionen prüfen immer ein **pädagogischer** und ein **Design-Agent**.
- Ehrlich sagen, was nur am Computer und was noch gar nicht geprüft ist.
- Design: „Lebendiges Licht“ – dunkler Grund, Licht in der Farbe des Ortes (Reden blau, Lernen
  warm, Übersetzen grün, Recherche violett), groß, flüssig, einfach.
- Nicht süchtig machen: keine Serien-Druckmittel, Pausenhinweis, Nutzen für das echte Leben.
- Kein Pull Request ohne Bitte. Keine Schlüssel in den Chat, keine Konten anlegen.
- Nichts aus privaten Projekten hierher kopieren ohne ausdrückliches Ja.
- Ein abgelehnter Wunsch nach einem Schlüssel für die Arbeitsumgebung (ElevenLabs, Pexels)
  wird nicht wiederholt.

## Noch nicht geprüft

- Auf einem echten Handy: Antworten von Gemma in den Notizbüchern, PDF lesen, Buchfoto,
  Foto-Scan, Live-Vorschau, Deep Research, das neue Licht (Flüssigkeit, Akku), „Was jetzt?“,
  Tasche, Haptik (nur im Testbrowser mit nachgebautem Handy geprüft).
- Lerninhalte, Tipps und „Warum“: von keiner Lehrkraft geprüft.
- Wikipedia: nur gegen einen nachgebauten Dienst getestet (Wikimedia hat die Arbeitsumgebung
  abgewiesen). Wikimedia wünscht eine Kontaktangabe im `User-Agent` (`Wikipedia.AGENT`).
- Vor dem Veröffentlichen: rechtlich klären (Jugendschutz, Datenschutz, Texterkennung von
  Google bei unter 16).

## Offen

- Eltern-PIN für die Altersangabe? Immer sichtbarer Knopf „Ich brauche Hilfe“? (unbeantwortet)
- Notizbücher, zweite Runde: Gruppen und Begriffe zusammenlegen, Weg zwischen zwei Begriffen,
  Ansichten speichern, Quellen vergleichen, Wiederholplan, Fehlerheft, gemischtes Üben.
- Wikipedia auch für 13–17? (Prüfer: sinnvoll, erst nach rechtlicher Klärung.)
- Endgültiger App-Name.

## Logbuch (seit 24.0)

- `/Logbuch` oder die Kachel in „Was jetzt?“ (nicht für Kinder): TryHackMe-Räume dokumentieren,
  mit den Reitern Paths, Befehle, Wissen. Der Besitzer ist Anfänger und übt am PC; die App läuft
  am Handy, darum ist das Foto vom Bildschirm der Hauptweg (Tippen und Einfügen gehen auch).
- Befehle erkennt und erklärt `chatbot/logbook/` ohne das Modell, aus einem von Hand
  geschriebenen Wörterbuch (`dictionary.js`). Nur was dort nicht steht, erklärt das Modell, und
  es ist als „von der KI, bitte prüfen“ markiert. Neue Einträge dort nur geprüft.
- Die App greift nicht auf TryHackMe zu; alles bleibt auf den eigenen Geräten, Export als Text.
- PC-Programm (`pc/`, Go, `node build.mjs` baut `Logbuch.exe`) und Abgleich mit dem Handy: am PC
  „Handy verbinden“, den Code (12 Zeichen) einmal am Handy eintippen; danach von selbst im selben
  WLAN, solange das PC-Programm offen ist. Direkt und verschlüsselt (Protokoll oben in
  `pc/phone.go`), zusammengeführt wird in `chatbot/logbook/sync.js` (beide Seiten nutzen es).
  Screenshots bleiben am PC. Test vom Handy bis zum PC: `node tests/pc/sync.mjs`.
- Zusammenfassungen (`summary.js`, `writer.js`): zu PC-Einträgen mit gelesenem Text und zu jedem
  Raum mit „Raum abgeschlossen“. Es schreibt das am Handy gewählte Modell; bei einer Online-KI
  (der Besitzer nutzt OpenRouter) geht dafür der gelesene Text an den Dienst, nie ein Bild. Nur
  im Vordergrund, weicht dem Chat sofort. Eigene Notizen werden nie verändert.
  Hebt man targetSdk über 36, verlangt Android eine eigene Erlaubnis fürs lokale Netz.
- Nach Räumen geordnet, an Handy und PC gleich (Wunsch des Besitzers: „alles strukturiert“): ein
  Raum über alle Tage, darin zum Auf- und Zuklappen Inhalt, Wissen, Befehle; Bearbeiten, Löschen,
  Export hinter „⋯“. Nichts doppelt. Gemeinsam in `rooms.js` (Ordnen, lesbarer Raumname) und
  `view.js` (Bausteine). Der lesbare Name („Defensive Security Intro“) wird nur angezeigt;
  gespeichert und abgeglichen bleibt die Schreibweise aus der Adresse.
- PC im Stil Neural Expressive (Wunsch des Besitzers): Licht und Tropfen beim Lesen eines
  Screenshots, sanfter Lichtstoß bei Neuem, große Überschriften mit Farbverlauf, Pille wird Karte.
- „Neuer Eintrag“ am PC (Wunsch des Besitzers: nichts tippen): solange er offen ist, geht jedes
  Bild hinein, auch bei minimiertem Fenster; er endet mit „Fertig“, nach 3 Stunden ohne Bild oder
  um Mitternacht. Nur am PC gespeichert (`sessions` in `book.js`).
- Path → Module → Room (statt „Räume“, an Handy und PC): nur aus den Bildern gelesen
  (`chatbot/logbook/thm.js`: Brotkrumen, Adresse, Path-Übersicht), nichts nachgeschlagen. Abgeglichen
  als eigene Datensätze `p|…`; die App 26.0 lässt sie aus und löscht nichts. Die gespeicherten
  Raumnamen ändern sich nicht, der offizielle Name wird nur angezeigt.
- Ungeprüft: echtes WLAN (Finden per Rundruf), Windows-Firewall, der Abgleich am echten Handy.
- Ungeprüft: Texterkennung an echten Bildschirmfotos, Antworten des echten Modells.

## Redesign

- Seit 23.0 gilt **Idee 3 „Lebendiges Licht“** (`docs/design/idee-3-lebendiges-licht/`), vom
  Besitzer bestätigt: Hauptbildschirm, Lernen, Übersetzen, Notizbücher und Recherche sind
  umgebaut, die Figur ist entfernt.
- Abweichungen vom Entwurf: beim Englischlernen werden ganze Sätze zu Karten (keine
  Vokabelkarten), Wortblasen erst nach der Antwort, keine Anzeige „3 von 4“; die Tasche zeigt
  nur den obersten Titel.
- Flüssigkeit (seit 23.1), bei Änderungen beachten: die Seite nur anfassen, wenn sich etwas
  ändert (`put`/`mark` in `app.js`); eine wachsende Antwort nur ergänzen (`render`); keine
  Dauer-Animationen, die neu zeichnen (nur `transform`/`opacity`); keine `:has`-Regeln über die
  ganze Seite; das Licht zeichnet in Ruhe seltener (`pace` in `light.js`). Gemessen wurde nur im
  Test-Browser ohne Grafikkarte, nicht auf einem Handy.
- Nach 23.2 außerdem (Ruckeln am Samsung): kein `mask-image` auf großen Listen und kein
  `backdrop-filter`; nur `transform`/`opacity` bewegen, Bedienbewegungen 150–300 ms; während
  gescrollt, gewischt oder geschoben wird, steht das Licht (`busy` in `light.js`); sein Rauschen
  kommt aus einem vorberechneten Bild (`clouds`); die App bittet um die höchste Bildrate
  (`fastestScreen`). Auch das ist noch auf keinem Handy geprüft.
- Seit 23.3: Licht steht beim Berühren und Scrollen, keine Masken oder Unschärfe, das Netz der
  Notizbücher ist ein `canvas`, Blätter lassen sich wegwischen (`swipe.js`).
- Seit 28.0 auf dem Handy **„Strömung“** (vom Besitzer aus drei Partikel-Richtungen gewählt):
  `stream.js` zeichnet rund 4.000 Partikel mit WebGL, `scenes.js` sagt, welche Form wann, dazu
  `stream.css`. Es ruht beim Berühren, Scrollen, verdeckt und nach Leerlauf. Gilt nicht fürs
  PC-Programm (dort weiter `light.js`). Flüssigkeit, Wärme und Akku sind auf keinem Handy geprüft.
- Nicht gewählt: Idee 1 „Stimmschrift“, Idee 2 „Faltung“ (liegen in `docs/design/`).
- Die App ist nur für den Besitzer selbst; der pädagogische Prüfer wurde für die Gestaltung
  durch einen Design-Experten ersetzt. Vor einem Veröffentlichen wieder pädagogisch prüfen.
