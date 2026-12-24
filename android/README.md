# Android-App

Dieselbe Figur und Oberfläche wie in [`../chatbot`](../chatbot), aber das Modell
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

3. Für die Stimme auf **Stimme laden** tippen (einmalig 145 MB). Danach liest
   die Figur jede Antwort mit einer deutschen Frauenstimme vor; über den
   Lautsprecher-Knopf lässt sie sich stumm schalten.

Danach funktioniert der Chat ohne Internet. Die App nutzt die Grafikeinheit und
weicht auf den Prozessor aus, falls das nicht klappt.

## Stimme

[Supertonic 3](https://huggingface.co/Supertone/supertonic-3) von Supertone
(Stimme „F5“, Modelllizenz OpenRAIL-M mit Nutzungsbeschränkungen), ausgeführt
mit [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx). Eine andere Stimme:
`SPEAKER` in `Voice.kt` ändern (0–4 sind die Frauenstimmen F1–F5).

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
