# Die gemeinsame Idee: STIMMSCHRIFT

**Die App hat keinen Körper. Sie ist die Schrift, und das Schriftgewicht ist ihre Stimme.**
Bild: `idee.png` · Film (20 s): `idee.mp4`

## Die vier Zustände (das ist „die App selbst“)
- **Ruhe:** ein leichter Satz an dich, unten ein blinkender Strich (Cursor).
- **Zuhören:** Blau flutet vom Finger aus. Deine Worte erscheinen, deine Lautstärke wird ihr Gewicht. Der Strich wird zum Pegel.
- **Denken:** eine Welle aus Gewicht läuft durch deinen eigenen Satz. Kein Kreisel, keine Kugel.
- **Sprechen:** die Antwort steht dünn da und wird Wort für Wort schwer.

## Fünf Regeln
1. Ein Satz auf dem Schirm, eine Taste unten. Keine Blasen, keine Tabs, keine Symbole außer dem Strich.
2. Gewicht heißt Stimme oder Aufmerksamkeit, nie Schmuck.
3. Farbe heißt Mikrofon offen, sonst Schwarz und Weiß (Kamerabild ausgenommen).
4. Verwandlung statt Seitenwechsel: das Gewählte fliegt an seinen neuen Platz.
5. Endlich: kein Feed, keine Serien, keine roten Punkte.

## Bedienung
Halten = sprechen · Tippen = schreiben · Hochschieben = Reden, Lernen, Übersetzen, Notizbücher, Recherche (Wort unter dem Daumen wird schwer; „Alles“ oben ist der Tipp-Weg). Nach unten ziehen = Früheres. Freund-Modus: der Ruhesatz ist seine Nachfrage.
Lange Antworten (über ~25 Wörter) und Berichte: ruhige Lesegröße, nur beim Vorlesen wird der Satz hell.

## Bewegungswerte
Antippen: scale .97 in 80 ms. Flut: 650 ms (.2,0,0,1), zurück 500 ms. Wort erscheint: 280 ms. Gewicht: Feder ~340 ms. Satz nach oben: 550 ms. Wort wird Titel: 550 ms. Schild: 340 ms je Zeile. Bericht steigt: 650 ms. „Weniger Bewegung“: überblenden statt fluten, keine Welle.

## Machbarkeit (im Code nachgesehen, nichts gebaut, nichts auf einem Handy gemessen)
- Mikrofonpegel kommt schon alle 100 ms (`Ears.kt`, `onRmsChanged`), Zwischenergebnisse auch.
- Lautstärke der eigenen Stimme kommt schon (`level` in `app.js`). Wortzeiten: nicht vorhanden gesehen; Wortfolge wäre je Satz geschätzt. `onRangeStart` (Systemstimme, Übersetzen) ist noch ungenutzt.
- Inter mit Gewicht 100–900 liegt schon in der App.
- Übersetzungs-Zeilen haben schon Rahmen (`translate/Reader.kt`, `box`).
- Gegen Ruckeln: jedes Wort bekommt eine feste Breite (bei Gewicht ~660).
- Haptik braucht die Brücke: `VIBRATE` fehlt im Manifest.

## Wo das Team uneinig war
- Ständiges Zeichen (D5 zuerst, D1 „Pille“, D2 „ein Objekt“) gegen „die Schrift ist das Zeichen“ (D4; D3: nur Cursor). Entschieden: Schrift plus Strich.
- Tab-Leiste: D2 fand 3–5 Ziele bei den Großen, alle Reaktionen lehnten sie ab.
- Laufendes als Mini-Leiste (D4) gegen keine Leisten (D3): höchstens eine Textzeile über dem Strich.
- Grund schwarz oder weiß: entschieden schwarz.
- Freund-Modus in Serife/wärmer (D4): nicht übernommen.
- D3s „zwei Stücke zusammenziehen = Notiz“: später, nicht Teil des Kerns.

## Ehrliche Schwächen
- Gewicht animieren kostet Neuzeichnen (nicht nur transform/opacity); auf dem Handy ungeprüft.
- Dünne, blasse Wörter sind schwer lesbar; im Bau mindestens Gewicht 300 und 45 % Deckkraft.
- Leise Sprecher sähen dünn aus: Pegel muss sich anpassen.
- Halten und Hochschieben muss man einmal lernen.
- Schwerer Text bei „Lernen“ heißt nur: Wort erkannt, nicht: gut ausgesprochen.
- Schwarz und groß ist näher an der verworfenen dunklen Richtung, als uns lieb ist; der Unterschied sind Blau, Schrift als Körper und keine Figur.
- Nicht gezeigt: Schreiben mit Tastatur, Fotos im Chat, Mathe, Einstellungen, Notizbücher.
