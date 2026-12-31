# Android-App

Dieselbe Oberfläche wie in [`../chatbot`](../chatbot), aber das Modell
läuft direkt in der App (Googles [LiteRT-LM](https://developers.google.com/edge/litert-lm/android)).
Ollama wird nicht gebraucht.

## Voraussetzungen am Handy

- Android 8 oder neuer, 64-Bit (arm64)
- etwa 3 GB freier Speicher für das Modell
- empfohlen: mindestens 6 GB RAM

## Installieren

1. `app-release.apk` auf dem Handy öffnen und die Installation aus dieser
   Quelle erlauben.
2. In der App auf **Modell laden** tippen (einmalig 2,5 GB, am besten im WLAN).
   Die Datei kommt von
   [huggingface.co/litert-community](https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm)
   und wird nach dem Download anhand ihrer Prüfsumme kontrolliert.

Danach funktionieren Chat und Fotos ohne Internet. Die App nutzt die Grafikeinheit und
weicht auf den Prozessor aus, falls das nicht klappt.

## Stimme

[Pocket TTS](https://huggingface.co/kyutai/pocket-tts) von Kyutai, deutsches
Modell in der ONNX-Fassung von
[KevinAHM](https://huggingface.co/KevinAHM/pocket-tts-onnx) (beides CC BY 4.0),
ausgeführt mit ONNX Runtime; die Stimmen „Anna“ und „Mary“ stammen aus
[Kyutais Stimmsammlung](https://huggingface.co/kyutai/tts-voices). In der App
einmal auf **Stimme laden** tippen (140 MB). Der Knopf mit den zwei Pfeilen
wechselt zwischen Anna und Mary, der Lautsprecher schaltet stumm.

Zum Englischlernen gibt es dieselben zwei Stimmen mit dem englischen Modell, als
eigenen Download (140 MB), der erst auf Wunsch geladen wird. Englisch wird nie mit
dem deutschen Modell vorgelesen. Mit einem ElevenLabs-Schlüssel ist der Download
nicht nötig. Zum Verstehen wird die Spracherkennung auf britisches Englisch
gestellt.

## Fotos

Der Kamera-Knopf im Eingabefeld öffnet Galerie oder Kamera. Gemma sieht sich
das Foto auf dem Handy an; es wird nirgendwohin geschickt.

Jedes gewählte Foto wird sofort nach Schrift durchsucht (ML Kit, auf dem Handy,
nur lateinische Schrift). Gefundene Zeilen leuchten auf; darunter gibt es „Frag
dazu“, „Kopieren“ und „Übersetzen“. „Frag dazu“ legt den Text als Etikett neben das
Foto; das Feld bleibt für die eigene Frage frei. Was auf einem Foto steht, gilt
nicht als Aussage der Person: Es wird nicht gemerkt und nicht von selbst
nachgeschlagen.

## Was jetzt?

Ein Tipp auf den Namen oben links oder auf „+“: Freund-Modus, Lernen, Übersetzen,
Notizbücher, Einstellungen und mehr, je nach Alter. Getippt (`/lernen` usw.) gehen die Befehle weiterhin; beim Tippen von „/“ wird
nur noch `/DeepResearch` vorgeschlagen.

## Übersetzen

`/Übersetzen` nutzt Googles [ML Kit](https://developers.google.com/ml-kit) auf dem
Handy: Übersetzer, Texterkennung (nur lateinische Schrift) und Spracherkennung
eines Textes. Jede Sprache wird einmal geladen (etwa 30 MB), auch über mobile
Daten. Texte und Fotos gehen dafür nicht an Google, ML Kit meldet Google aber
Nutzungsdaten. Vorgelesen wird mit den Stimmen des Handys. Öffnen lässt es sich
auch über die Kachel „Übersetzen“ in den Schnelleinstellungen und durch langes
Drücken auf das App-Symbol.

## Wikipedia (ab 18)

Bei einer Sachfrage schlägt sie zuerst in der deutschen Wikipedia nach und antwortet dann mit den
Einleitungen von bis zu vier Artikeln (vom passendsten mehr), ausführlich, kostenlos und ohne
Schlüssel. Ein Knopf darunter startet Deep Research zur selben Frage. Gespräch, Persönliches,
Rechnen, Witze und Rezepte beantwortet sie selbst (`factTopic` in `reply.js`). Dabei gehen die Suchwörter an Wikipedia; Persönliches, Gefährliches und Krisen bleiben
auf dem Handy. Die Antwort nennt Artikel und Lizenz (CC BY-SA 4.0). Wetter, Nachrichten, Preise
und Öffnungszeiten stehen dort nicht. Im Menü unter „Stimme und Nachschlagen“ lässt es
sich ausschalten. Wikimedia begrenzt, wie oft in kurzer Zeit gefragt werden darf.
Während des Nachschlagens zeigt eine Vorschau, wonach gesucht und was gelesen
wird.

- **Unbekanntes:** Antwortet das Modell auf eine Sachfrage nur mit „weiß ich
  nicht“, wird nachgeschlagen (auch in den Notizbüchern).
- **`/deepresearch Thema`:** Das gewählte Modell plant Suchbegriffe und liest
  mindestens 20 (sehr gründlich 30) Artikel **ganz**, in Teilen, die in sein
  Gedächtnis passen. Aus den Notizen schreibt es den Bericht Abschnitt für
  Abschnitt, oben „Das Wichtigste in Kürze“, mindestens 500 Wörter (reicht das Geschriebene nicht, folgen die
  notierten Fakten mit Quellennummer). Bericht und die Anfänge der Artikel
  werden ein Notizbuch. Kostenlos; mit dem Modell auf dem Handy kann das eine
  Stunde oder länger dauern. Der Bildschirm bleibt an, „Jetzt Bericht
  schreiben“ kürzt ab. Abbrechen und „Zurück“ fragen erst nach. Der Bericht
  kann Fehler enthalten.

## Online-Dienste (freiwillig)

Über das Regler-Symbol oben trägst du eigene Schlüssel ein. Sie werden nur in
den privaten Daten der App gespeichert. Ohne Schlüssel bleibt alles wie oben.

- **[ElevenLabs](https://elevenlabs.io/app/developers/api-keys):** menschlichere
  Stimme. Jede Antwort geht zum Vorlesen an ElevenLabs. Genutzt werden die
  Frauenstimmen deines Kontos, der Pfeil-Knopf wechselt zwischen ihnen. Ist
  der Dienst nicht erreichbar oder das Guthaben leer, spricht die Stimme auf
  dem Handy weiter, falls sie geladen ist. Beschränkst du die Rechte des
  Schlüssels, braucht er „Text to Speech“ und „Voices“ (lesen).

## Selbst bauen

Mit installiertem Android SDK (Plattform 36) und JDK 21:

```sh
./gradlew :app:assembleRelease
```

Die APK liegt dann in `app/build/outputs/apk/release/`. Sie ist mit dem
lokalen Debug-Schlüssel signiert: Zum Weitergeben per Sideload reicht das, für
den Play Store braucht es einen eigenen Schlüssel. Eine APK, die auf einem
anderen Rechner gebaut wurde, lässt sich nicht als Update darüber installieren
(erst deinstallieren, das Modell wird dann erneut geladen).
