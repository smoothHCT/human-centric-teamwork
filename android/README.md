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

Die Figur liest Antworten mit der Sprachausgabe des Handys vor und beginnt
schon beim ersten Satzteil. Benutzt werden nur deutsche Stimmen, die ohne
Internet funktionieren. Der Knopf mit den zwei Pfeilen wechselt die Stimme
(Android verrät nicht, welche weiblich ist, also nach Gehör wählen), der
Lautsprecher schaltet stumm. Fehlt eine deutsche Stimme, bietet die App an, sie
zu installieren. Mehr Auswahl gibt es mit
[Speech Services by Google](https://play.google.com/store/apps/details?id=com.google.android.tts).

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
