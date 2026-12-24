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

Danach funktioniert der Chat ohne Internet. Die App nutzt die Grafikeinheit und
weicht auf den Prozessor aus, falls das nicht klappt.

## Stimme

[Pocket TTS](https://huggingface.co/kyutai/pocket-tts) von Kyutai, deutsches
Modell in der ONNX-Fassung von
[KevinAHM](https://huggingface.co/KevinAHM/pocket-tts-onnx) (beides CC BY 4.0),
ausgeführt mit ONNX Runtime; die Stimmen „Anna“ und „Mary“ stammen aus
[Kyutais Stimmsammlung](https://huggingface.co/kyutai/tts-voices). In der App
einmal auf **Stimme laden** tippen (140 MB). Der Knopf mit den zwei Pfeilen
wechselt zwischen Anna und Mary, der Lautsprecher schaltet stumm.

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
