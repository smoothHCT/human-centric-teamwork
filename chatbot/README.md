# Lokaler Chatbot mit Gemma 4 E2B

Ein Chatbot mit animierter Figur, der komplett auf dem eigenen Rechner läuft.
Das Sprachmodell kommt von [Ollama](https://ollama.com), die Oberfläche ist
reines HTML, CSS und JavaScript (WebGL2) ohne Abhängigkeiten.

Für Android gibt es dieselbe Oberfläche als App, siehe [`../android`](../android/README.md).

## Starten

1. Ollama installieren: <https://ollama.com/download> (aktuelle Version).
2. Modell einmalig herunterladen (ca. 4,6 GB):

   ```sh
   ollama pull gemma4:e2b
   ```

3. Falls Ollama nicht schon im Hintergrund läuft: `ollama serve`
4. In diesem Ordner einen kleinen Webserver starten:

   ```sh
   python3 -m http.server 8000 --bind 127.0.0.1
   ```

5. <http://localhost:8000> öffnen.

Nach dem Download wird keine Internetverbindung mehr gebraucht. Die Seite
spricht nur mit Ollama auf `127.0.0.1:11434`; der Verlauf liegt nur im
geöffneten Tab und ist nach dem Neuladen weg.

## Was die Figur macht

| Situation | Verhalten |
| --- | --- |
| Ruhe | atmet, blinzelt, folgt dem Mauszeiger |
| Du tippst | neigt den Kopf und hört zu |
| Modell rechnet | schaut nachdenklich zur Seite |
| Antwort erscheint | nickt im Takt des Textes |
| Stimmung der Antwort | lachende, große oder traurige Augen |
| Ollama nicht erreichbar | Augen fast geschlossen |

Antworten werden vorgelesen, wenn auf dem Rechner eine deutsche Systemstimme
installiert ist (es werden nur lokale Stimmen benutzt). Der Klang hängt vom
Betriebssystem ab. Gibt es mehrere deutsche Stimmen, wechselt der Knopf mit
den zwei Pfeilen zwischen ihnen.

Die Stimmung wählt das Modell selbst: Es beginnt jede Antwort mit einem Tag wie
`[happy]`, das die Oberfläche auswertet und ausblendet.

Die Hände (`hands.js`) sind ein bewegliches 3D-Modell einer menschlichen Hand
(`hand.glb`, MIT-Lizenz, siehe `hand.LICENSE.md`), bemalt wie die Figur. Sie
kommen von unten ins Bild und zeigen Gesten, die zum Satz passen: Winken beim
Gruß, offene Hände beim Erklären, Daumen hoch beim Lob, Hand aufs Herz,
Zeigefinger bei Wichtigem, Zählen ab dem Daumen, Hand am Kinn beim Nachdenken.
Tippst du die Figur an, winkt sie.
Keine Geste fällt zweimal gleich aus, und Kopf und Schultern gehen mit.

**Berühren:** Sie folgt deinem Finger mit dem Blick. Streichelst du über ihren Kopf, schließt sie lächelnd die Augen; ein Tipper auf den Kopf gibt ein Nicken, einer auf den Körper ein Winken.

## Gedächtnis, Persönlichkeiten, Eigenleben

Über den Menü-Knopf:

- **Chats** (`memory.js`): Jeder Chat wird gespeichert, beim Öffnen ist der
  letzte wieder da. Fotos selbst werden nicht gespeichert.
- **Charakter:** Glimm (warmherzig) und die Glimmis Pling (fröhlich), Moos
  (hört zu), Pfiff (frech) und Hopp (macht Mut), dazu eigene. Jede Figur hat
  eigene Farben, Kopfform und Bewegungen (`figures.js`) und einen eigenen Ton
  (`personas.js`). Alle sind von Anfang an da. Im Lernpfad spielt jede drei
  Szenen; danach ist wieder die selbst gewählte da. Geht es um ein Leben in
  Gefahr, fallen Rolle, Witze und lebhafte Gesten weg. Eine eigene Stimme je
  Figur gibt es noch nicht.
- **Über dich:** was sie sich gemerkt hat, zum Löschen und Ergänzen. Das Modell
  markiert Dauerhaftes mit `[merke: …]` (`reply.js`); für Name, Wohnort und
  Allergien gibt es zusätzlich feste Satzmuster. Das kleine Modell kann etwas
  übersehen oder falsch verstehen.

Alles liegt im Speicher der App auf dem Gerät (`localStorage`) und geht beim
Deinstallieren verloren. Passiert eine Weile nichts, schaut sie sich um, lockert
die Schultern oder streckt sich, spätabends ist sie müde und gähnt; beim Tippen
nickt sie (`life.js`).

## Nachrichten und Teilen

- **Nachricht antippen:** Kopieren, Teilen, bei ihren Antworten auch Vorlesen und bei der letzten „Nochmal“ (neu antworten). Schlägt eine Antwort fehl, steht „Nochmal senden“ beim Fehler.
- **Teilen aus anderen Apps** (nur in der App): In Galerie oder Browser auf „Teilen“ und diese App wählen. Foto oder Text liegen dann im Eingabefeld; abgeschickt wird erst, wenn du auf Senden tippst.

## DeepSeek oder OpenRouter statt Gemma (nur in der App)

Im Menü unter **KI** kann statt des Modells auf dem Handy ein Online-Dienst
antworten, jeweils mit eigenem Schlüssel: DeepSeek (`deepseek-flash`, laut
Anbieter in China gespeichert) oder OpenRouter mit wählbarem Modell
(Voreinstellung `google/gemma-4-31b-it:free`, weitere in `menu.js`, eigene
Kennung möglich). Dann gehen Nachrichten, Fotos und das Gemerkte dorthin. Bei
kostenpflichtigen OpenRouter-Modellen werden nur Anbieter zugelassen, die nichts
behalten (`data_collection: deny`); für kostenlose gilt das nicht. Die Schlüssel
bleiben im nativen Teil der App; Gemma wird währenddessen nicht in den Speicher
geladen und muss nicht heruntergeladen sein.

## Sprechen (nur in der App)

Das Mikrofon im Eingabefeld nutzt die Spracherkennung von Android (`Ears.kt`):
die auf dem Gerät, wenn es eine für Deutsch gibt (dann steht „auf dem Handy“
im Feld), sonst den Dienst des Handys, der den Ton meist an Google schickt.
Unter Optionen → Sprechen lässt sich „Gespräch ohne Hände“ einschalten: nach
ihrer Antwort hört sie wieder zu, bis man schweigt oder auf Stopp tippt.

## Wecker und Timer (nur in der App)

„Erinnere mich in 10 Minuten an die Pizza“ oder „Weck mich um halb 7“ liest die
App selbst (`reminders.js`), nicht das Modell, und stellt Wecker oder Timer in
der Uhr-App des Handys (`PhoneClock.kt`). Höchstens 24 Stunden im Voraus; für
spätere Termine verweist sie auf den Kalender.

## Gestaltung

Nach Apples Grundsätzen: Die Figur ist der Inhalt, alles andere tritt zurück.
Gruppierte Listen, ein Blatt von unten (wegwischbar), ein helles Design auch dann,
wenn das Handy dunkel eingestellt ist. Schrift ist Inter (`fonts/`, SIL Open
Font License), weil Apples eigene nicht mitgeliefert werden darf.

**Bewegung:** Text fließt gleichmäßig ein, auch wenn das Modell ihn stoßweise liefert, und die Liste gleitet mit. Menü, Textfeld und Meldungen gleiten statt zu springen. Bei „Bewegung reduzieren“ entfällt das.

**Mimik:** Beim Reden lächelt sie mit den Augen, neigt bei Fragen den Kopf, betont laute Wörter mit einem kleinen Nicken, blinzelt in Pausen, und ihr Blick wandert ab und zu (`face.js`). Welcher Ausdruck passt, liest sie grob aus den Wörtern des Satzes.

**Mund:** Spricht sie mit ihrer Stimme, liest die App aus dem Ton alle 20 ms, wie weit der Mund offen ist, ob die Lippen breit oder rund sind und wann er zu ist (`Mouth.kt`), und spielt das passend zum Gehörten ab (`lips.js`). Das ist eine Schätzung aus dem Klang, kein Lippenlesen: m, b und p schließen nur meistens. Unter „Optionen“ lässt sich der Mund früher oder später stellen (z. B. für Bluetooth). Ohne Ton (Stimme aus, Browser-Version) bewegt er sich im Sprechrhythmus.

**Aussehen:** ein Himmel und ein Licht. Hinter der Figur wechselt sehr langsam die Farbe von Blau über Violett zu Orange-Rot und zurück (40 Sekunden; bei „Bewegung reduzieren“ bleibt sie blau), jede Farbe mit einem ruhigen Streifen der Gegenfarbe. Über ihr steht nichts als ihr Name und das Menü. Alles zum Lesen beginnt unter ihr, auf einem hellen, nach oben auslaufenden Schleier: Begrüßung und Vorschläge, deine gesprochenen Wörter, ihre Antwort (liest sie vor, werden die Wörter ungefähr im Takt ihrer Stimme dunkel; `follow.js` schätzt das aus der Tonlänge). Deine Nachricht steht als kleine Blase rechts.

**Licht, das antwortet:** beim Zuhören steigt ein Schimmer von unten und wächst mit deiner Stimme; beim Senden läuft eine Welle zu ihr hinauf; beim Überlegen kommt und geht hinter ihrem Kopf ein violettes Licht; beim Sprechen leuchtet es so hell wie ihre Stimme. Beim Start öffnet sie die Augen in ein erstes Licht. Bewegt werden dabei nur Deckkraft und Lage; hinter dem Menü steht alles still, bei „Bewegung reduzieren“ auch sonst.

**Sprechen steht vorn:** unten der eine große Knopf in der Farbe des Himmels (beim Zuhören und Stoppen dunkel), daneben Kamera und Tastatur. Wer lieber schreibt, stellt unter „Optionen“ → „Textfeld immer zeigen“ ein. Die Figur wird in der vollen Auflösung des Bildschirms gezeichnet (höchstens dreifach) und nur dann etwas gröber, wenn das Handy sonst nicht mitkommt.

**Liquid Glass:** Eingabefeld und Menü sind nach Apples Regeln aus Glas, der Inhalt (die Nachrichten) bleibt fest und läuft darunter durch. Den Rand, der das Bild wie eine Linse bricht, zeichnet `glass.js`. Unter „Optionen“ lässt sich der Effekt abschalten; bei reduzierter Transparenz ist er aus.

## Fotos und Online-Dienste

Über den Kamera-Knopf kannst du ein Foto mitschicken, das Modell beschreibt es.
Websuche und die ElevenLabs-Stimme gibt es nur in der
[Android-App](../android/README.md).

## Anpassen

- Modell, Adresse und Persönlichkeit: Konstanten oben in `app.js`
  (bei anderer Adresse auch `connect-src` in `index.html` ändern).
- Form, Farben und Bewegungen der Figur: `avatar.js`.

**Wenn es ernst wird:** Schreibt oder sagt jemand, dass er sich etwas antun will, stehen in der Antwort in jedem Fall die Nummern der Telefonseelsorge (0800 111 0 111, 116 123) und die 112, und nichts davon wird gemerkt. Das erkennt eine Wortliste: Sie kann Sätze übersehen und auch einmal zu früh anschlagen. Die App ist keine Krisenhilfe.

**Freund-Modus** (ins Textfeld `/freund` schreiben, aus mit `/freund aus`, oder Einstellungen → Charakter): Sie bekommt einen eigenen Namen, merkt sich Vorhaben („Morgen habe ich Prüfung“) und fragt danach, wenn sie vorbei sind. Die Liste der Vorhaben ist sichtbar und löschbar. Das Erkennen läuft über feste Wörter und Satzmuster: Manches wird übersehen, und eine Absage muss das Vorhaben nennen („Die Prüfung fällt aus“), sonst fragt sie trotzdem. In der App kann zusätzlich höchstens eine Nachricht am Tag kommen (um 18 Uhr, anfangs aus). Sie nennt nichts Persönliches, und wer die App nicht mehr öffnet, bekommt keine weiteren. Die Uhrzeit ist ungefähr, weil Android den Wecker verschieben darf.

**Englisch üben** (`/lernen` ins Textfeld oder Einstellungen → Chats): Es öffnet sich der Lernpfad, ein gewundener Weg mit drei runden Stationen je Alltagsszene: Sätze ansehen, durch Antippen üben (zuordnen, Satz bauen) und die Szene mit der Figur spielen (A1 bis B1, `learn.js`; Weg, Übungen, Serie und Punkte in `course.js`, die Bildschirme in `course-ui.js`). Jede Szene trägt die Farbe ihrer Figur; durchgezogen ist der Weg nur dort, wo geübt wurde, sonst besteht er aus Lichtpunkten. Auf dem Pfad gibt es kein Textfeld. Die kurzen Animationen laufen je einmal und entfallen bei „Bewegung reduzieren“. Nichts ist gesperrt. Ein halber Ring heißt geübt, ein voller: die Szene mit mindestens drei englischen Antworten gespielt. Fällige Sätze stehen als eigene Station davor. Ein Lerntag braucht eine abgeschlossene Einheit (Übungsrunde, Szene oder Wiederholrunde); ein ausgelassener Tag in sieben wird überbrückt. Punkte gibt es je Szene und Art einmal am Tag, ohne Abzüge, Erinnerungen oder Kaufen. Nach 2 (bis 12), 3 (13 bis 17) oder 4 Einheiten steht „Genug für heute“, ohne zu sperren. Bis 12 gibt es nur A1, keine Serie und keine falschen Wörter beim Satzbau. Typische Fehler deutschsprachiger Lernender erkennt eine feste Regelliste, nicht das Modell, und sie übersieht vieles. „Hilf mir“ zeigt einen passenden Satz, „Was heißt das?“ übersetzt (die erste Zeile fest, spätere übersetzt das Modell und kann sich irren). Aus den Szenen landet nichts in Chats, Gedächtnis oder Vorhaben. Auf dem Handy braucht sie zum Vorlesen eine eigene englische Stimme (Download auf Knopfdruck), sonst bleibt sie still; im Browser gibt es nur Text. Alles geht durch Tippen, ohne Ton und Mikrofon. Anforderungen: `docs/lernen-paedagogik.md`, Plan: `docs/lernmodus-plan.md`.

**Physik** (Umschalter „Englisch | Physik | Mathe“ oben im Lernpfad): Kapitel „Schwerkraft“ mit vier Stationen. Jede geht vom Gemälde über Vermutung, Versuch zu Hause, Beobachtung, Erklärung und Antipp-Aufgaben zu „in deinen Worten“; am nächsten Tag kommt eine kurze Frage dazu. Alle Texte sind fest (`physics.js`, Bildschirme in `station-ui.js`, Gemeinsames in `subject.js`), das Modell wird nichts gefragt, und was man eintippt, wird nicht gespeichert. Der Umfang richtet sich nach der Altersgruppe. Punkte, Serie und „Genug für heute“ zählen über alle Fächer. Die Texte sind **noch nicht von einer Lehrkraft geprüft**, der Münzversuch aus dem Plan fehlt noch, weil er nicht ausprobiert ist. `img/physik/apfel.jpg` ist ein mit KI erzeugtes Bild (Nutzungsrechte vor einer Veröffentlichung klären), die drei anderen sind gemeinfreie Gemälde (Quellen in `docs/bildquellen.md`). Plan: `docs/physik-plan.md`.

**Mathe:** Kapitel „Verdoppeln und Halbieren“ mit vier Stationen nach demselben Muster (`math.js`), Bilder von Mondrian, Van Gogh, Seurat und Monet (alle gemeinfrei). Neu: Zahlen werden auf einem eigenen Ziffernfeld getippt, und nach jeder Aufgabe steht der Rechenweg da. Keine Uhr, kein Rot. Alle Lösungen stehen fest im Code, `tests/unit/math.mjs` rechnet sie nach. Die vier Versuche hat noch niemand echt gemacht, keine Lehrkraft hat die Texte gelesen. Plan: `docs/mathe-plan.md`.

**Klassen 5 bis 10 (Realschule Bayern):** Wie A1, A2 und B1 lässt sich in Englisch, Mathe und Physik das Schuljahr wählen; ab dort, wo sich die Wahlpflichtfächergruppen unterscheiden, auch der Zweig. Zusammen 259 Stationen mit 1248 Aufgaben (`school/`, Format in `docs/schulstoff-format.md`, Lehrplanübersicht in `docs/lehrplan-realschule.md`). Jede Station: Erklärung, Beispiel, 4–5 Aufgaben mit Rechenweg bzw. Begründung. Physik beginnt in Klasse 7 (Zweig II/III in 8). `tests/unit/school.mjs` prüft Form und Rechnungen, `tests/web/school.js` klickt durch (`ALL=1` durch alle Stationen). Die Texte haben Agenten geschrieben und Agenten geprüft, **keine Lehrkraft**. Zeichnen, Konstruieren, Hören und Sprechen lassen sich so nicht üben.

**Chemie, Biologie, Geographie, Geschichte:** nach Klassen, so wie es die Fächer an der Realschule gibt (`docs/lehrplan-weitere.md`); zusammen mit Mathe, Physik und Englisch 480 Stationen mit 2226 Aufgaben. Kapitelbilder liegen in `img/school/` (gemeinfrei bzw. CC0, Nachweise in `docs/bildquellen-*.md` und unter jedem Bild); noch hat nicht jedes Kapitel eines. Auch hier gilt: von Agenten geschrieben und geprüft, keine Lehrkraft.

**Altersgruppe:** Beim ersten Start fragt die App einmal nach „Bis 12“, „13 bis 17“ oder „18 und älter“ (`age.js`, änderbar unter Einstellungen → Chats mit Rückfrage). Bis 12 gibt es nur das Lernen und keinen freien Chat; von 13 bis 17 keine Online-Dienste und keine Abendnachricht. Das ist keine Kindersicherung: Niemand prüft die Antwort.
