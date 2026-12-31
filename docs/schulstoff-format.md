# Schulstoff: Format für die Jahrgangsdateien

Eine Datei je Fach und Jahr: `chatbot/school/m5.js` … `m10.js` (Mathe), `p7.js` … (Physik), `e5.js` … `e10.js` (Englisch),
`b5.js` … (Biologie), `g5.js` … (Geographie), `h6.js` … (Geschichte), `c8.js` … (Chemie).
Nur Daten, kein Code außer `export default`.

```js
export default {
  year: 7,
  chapters: [ // ein Kapitel je Lernbereich des Lehrplans, in dessen Reihenfolge
    {
      id: 'm7-1',                 // <datei>-<nr>
      title: 'Terme',             // Titel des Lernbereichs
      branch: '',                 // '' = alle, 'I' = nur Zweig I, 'II/III'
      stations: [                 // 2 je Lernbereich (1–3 erlaubt)
        {
          id: 'm7-1-1',           // <kapitel>-<nr>, nie wiederverwendet
          title: 'Was ist ein Term?',
          friend: 'warm',         // Farbton: warm | cheerful | calm | witty | brave
          intro: 'Ein Satz aus dem Alltag, warum man das braucht.',
          explain: ['Kurze Absätze, höchstens 3, je höchstens 300 Zeichen.'],
          example: { q: 'Beispielaufgabe', steps: ['Schritt 1', 'Schritt 2'] },
          tasks: [                // 4 oder 5
            { q: 'Frage?', options: ['richtig', 'falsch', 'falsch'], how: 'Rechenweg' },
            { q: 'Frage?', number: -3.5, calc: '(1 - 8) / 2', unit: 'cm', how: 'Rechenweg' },
          ],
          say: 'Ein Merksatz.',
          recall: { q: 'Kurze Frage für morgen?', a: 'Kurze Antwort.' },
        },
      ],
    },
  ],
};
```

Zweige: Ein Lernbereich, der in I und II/III gleich ist, steht **einmal** mit `branch: ''`. Unterscheidet er sich,
gibt es je ein Kapitel mit `branch: 'I'` und `branch: 'II/III'` (mit eigenen Nummern), oder ein gemeinsames plus ein
zusätzliches nur für I. Die App zeigt je Zweig die Kapitel in der Reihenfolge der Datei – diese soll zur Reihenfolge im
Lehrplan passen. Große Lernbereiche (über 25 Stunden) bekommen 3 Stationen, sonst 2; kleine Unterschiede brauchen
kein eigenes Kapitel.

Bilder (Biologie, Geographie, Geschichte, Chemie): Jedes Kapitel bekommt ein Feld
`wish: 'was zu sehen sein soll; 2–3 englische Suchwörter'`. Die Bild-Agenten setzen danach
`picture: { src: 'img/school/<kapitel-id>.jpg', alt: '…', caption: 'Urheber, „Titel“, Jahr. Quelle, Lizenz.' }`.

Regeln für Aufgaben:
- `options`: genau 3 verschiedene, die richtige zuerst (die App mischt). Genau eine ist richtig; keine zweite Schreibweise desselben Werts.
- `number`: getippte Zahl, höchstens 2 Nachkommastellen, Betrag unter 10.000.000, Ergebnis exakt (sonst in der Frage das Runden verlangen). `calc` ist ein JavaScript-Ausdruck (Zahlen, + − * / **, Klammern, `Math.…`), der den Wert unabhängig ergibt. Mindestens 2 je Station in Mathe.
- Brüche, Terme, Gleichungen und Text als Antwort: `options`.
- Die Frage muss für sich allein verständlich sein (sie kommt nach einem Fehler noch einmal), ohne Bild und ohne „oben“.
- Kein Zeichnen, kein Messen am Bildschirm, keine Versuche zu Hause (ungetestet).

Tipps und „Warum“ (Mathe und Physik):
- `tips: ['Ansatz', 'Erster Schritt']` an Zahlenaufgaben: genau 2, je höchstens 160 Zeichen. Der erste lenkt den Blick
  (meist eine Frage), der zweite nennt den ersten Rechenschritt. Keiner nennt das Ergebnis (der Test prüft es).
- `why: [{ text, note }, { text, note }, { text, note }]` an höchstens einer Aufgabe je Station: drei Gründe, der
  richtige zuerst (die App mischt), die anderen zwei sind typische Denkfehler. `text` höchstens 120 Zeichen, etwa gleich
  lang. `note` (höchstens 200) sagt beim richtigen, warum er stimmt, bei den anderen, wo der Haken ist.
- `TIPS=1 WHY=1 node tests/unit/school.mjs m7` verlangt beides für die Datei.

Englisch: nur `options`-Aufgaben (kein Ziffernfeld). Erklärt wird auf Deutsch, geübt an englischen Sätzen.

Sprache: Deutsch, Du, für das Alter des Jahrgangs, keine Wörter wie „leicht“ oder „einfach“. Dezimalkomma, Tausenderpunkt, „·“ und „:“ wie in der bayerischen Schule. Physik: Einheiten immer dazu; g = 9,81 N/kg (oder wie in der Frage gesagt).

Prüfen: `node tests/unit/school.mjs m7` (nur die eigene Datei) oder ohne Angabe alle.
