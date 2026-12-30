# Idee 2: FALTUNG

**Die App ist ein Blatt mattes, farbiges Papier, das sich zu dem faltet, was du brauchst.**
Bild: `idee2.png` · Film (20 s): `idee2.mp4` · Nur entworfen, nichts an der App gebaut.

## Die vier Zustände
- **Ruhe:** ein flaches Blatt mit einem Satz an dich.
- **Zuhören:** die untere Kante hebt sich dir entgegen, so hoch wie du laut bist.
- **Denken:** das Blatt faltet sich Knick für Knick zum Päckchen; eine Klappe hebt und senkt sich.
- **Sprechen:** Feld für Feld klappt auf, ein Gedanke je Feld; das gesprochene liegt im Licht.

## Bedienung
Untere Kante halten = sprechen, antippen = schreiben. Ecke oben rechts ziehen (oder „Alles“ antippen) = das Blatt faltet sich weg, darunter liegen Lernen, Übersetzen, Notizbücher, Recherche. Fertiges liegt als Päckchen unten, endlich.
Lernen: die Lösung liegt unter einem Falz. Übersetzen: Foto umdrehen, hinten steht es deutsch. Recherche: das Aufklappen folgt dem Finger 1:1 (erst Fazit, dann Kapitel, dann Quellen).

## Regeln gegen die Spielerei
1. Nur gerade, waagerechte Knicke. Text läuft nie über einen Falz.
2. Gefaltet wird nur, wenn sich etwas ändert. Offenes wird **glattgestrichen**: keine Falze, lange Texte und Code scrollen normal.
3. Farbe heißt Tätigkeit: Aprikose Reden, Ocker Lernen, Grün Übersetzen, Blau Recherche, Flieder Notizen.
4. Höchstens acht Felder gleichzeitig. „Weniger Bewegung“: überblenden statt falten.

## Unterschied zu Idee 1
Ding statt Schrift · helles Farbpapier statt Schwarz · ruhige Lesegröße statt Riesentext · Antworten in Feldern statt Wort für Wort · Kante hebt sich statt Farbflut · Ablage aus Päckchen statt Wortliste.

## Läuft das flüssig?
Gebaut wäre die Bewegung nur aus `transform` (Verschieben, Drehen in 3D, Strecken) und `opacity`; kein Canvas, keine Layout-Animation. Das ist der sichere Weg, aber **auf keinem Handy gemessen**. Die 3D-Falten im WebView muss ein Probebau zeigen. Mikrofonpegel für die Kante liefert die App schon.

## Zusammenführung
Alle vier schlugen die Faltung vor. Verschieden waren: Wölbung (D1) oder Mulde (D3) beim Zuhören gegen hebende Kante (D2, D4): Kante, weil ohne Verformung machbar. Zusammenschieben (D1), Kneifen (D4) oder Ecke ziehen (D2, D3): Ecke, weil sichtbar. Bilder und Skizzen in Feldern (D1): weggelassen, das kleine Modell liefert das nicht verlässlich. Zoombare Übersichtskarte: weggelassen (zu kleine Schrift). Aus den Kommentaren übernommen: Aufklappen 1:1 mit dem Finger (D4), glatte Leselage (D1, D2, D4), Weg zum Tippen (D3). D2 warnt zu Recht: fünfmal „Faltung“ ist kein Beweis, dass sie gut ist; ob die Vorschläge wirklich unabhängig entstanden, ist offen.

## Ehrliche Schwächen
- Kann wie ein Effekt wirken; nach dem hundertsten Mal stört Falten eher.
- Das Modell muss Antworten verlässlich in Gedanken gliedern (nachhelfen: nach Sätzen trennen).
- Code, Tabellen, Mathe passen schlecht in Felder.
- Deutsch ist oft länger als das Original: auf der Rückseite muss der Text neu umbrochen werden.
- Beim Aufklappen ist Text kurz verzerrt und unlesbar; das kostet Zeit.
- Das Kartenfächer-Menü kennt man von Wallet-Apps.
- Die Ecke ist eine kleine Trefferfläche; „Alles“ daneben muss groß genug sein (48 dp).
- Nicht gezeigt: Tastatur, Fotos im Chat, Mathe, Notizbücher, Einstellungen, Lösung aufklappen im Film.
