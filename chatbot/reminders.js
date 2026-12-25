// Reminders and timers are read straight from the sentence, not left to the
// model: a clock that rings at the wrong time, or never, is worse than none.

const NUMBERS = {
  ein: 1, eine: 1, einer: 1, einem: 1, eins: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7,
  acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, fünfzehn: 15, zwanzig: 20, dreißig: 30,
  fünfundvierzig: 45, sechzig: 60,
};
const NUMBER = `(\\d+(?:[.,]\\d+)?|${Object.keys(NUMBERS).join('|')})`;
const value = (word) => NUMBERS[word.toLowerCase()] ?? Number(word.replace(',', '.'));

// "Erinnere mich …", "Kannst du mich … erinnern?", "Stell einen Timer …", "Weck mich …".
// Not "Erinnerst du dich …", which asks about memory.
const ASKS = /\berinner(?:e|)\s+(?:mich|uns)\b|\b(?:mich|uns)\b[^.!?]*\berinnern\b|\b(?:timer|wecker)\b|\bweck(?:e|)\s+mich\b/i;
const WANTS = /\b(?:erinner|stell|mach|setz|start|kannst du|bitte\b|weck(?:e)?\b|(?:timer|wecker) (?:auf|um|für|in)\b)/i;
const NOT = /\b(?:nicht|kaum|nie) (?:mehr )?erinnern\b/i;

const units = { sekunde: 1, minute: 60, min: 60, stunde: 3600 };
const DURATIONS = [
  [/\bin\s+(?:einer\s+)?(?:halben?\s+stunde)\b/i, () => 1800],
  [/\bin\s+(?:einer\s+)?viertelstunde\b/i, () => 900],
  [/\bin\s+anderthalb\s+stunden\b/i, () => 5400],
  [new RegExp(`\\b(?:in|auf|für|von|über)\\s+${NUMBER}\\s*(sekunde|minute|min|stunde)n?\\b(?:\\s+(?:und\\s+)?${NUMBER}\\s*(sekunde|minute|min)n?\\b)?`, 'i'),
    (m) => value(m[1]) * units[m[2].toLowerCase()] + (m[3] ? value(m[3]) * units[m[4].toLowerCase()] : 0)],
  [new RegExp(`\\b${NUMBER}[\\s-]*(sekunden|minuten|min|stunden)[\\s-]*timer\\b`, 'i'),
    (m) => value(m[1]) * units[m[2].toLowerCase().replace(/n$/, '')]],
];

const CLOCK = new RegExp(`\\b(?:um|auf|für)\\s+(?:(halb|viertel vor|viertel nach)\\s+)?(\\d{1,2}|${Object.keys(NUMBERS).join('|')})(?:[:.](\\d{2}))?(?:\\s*uhr(?:\\s+(\\d{1,2}))?)?(?![\\d.,]|\\s*(?:sekunde|minute|min|stunde|euro|%))`, 'i');

// What it is about: "an die Pizza", "daran, Mama anzurufen", "dass ich …".
function label(text, timePart) {
  const rest = text.replace(timePart, ' ').replace(/\s+/g, ' ');
  const about = rest.match(/\b(?:daran,?\s+dass?|daran,?|dass|ans|an|zum|zur|wegen|für)\s+(.+)$/i)?.[1] ?? '';
  const clean = about
    .replace(/\b(?:zu\s+)?erinnern\b|\bbitte\b|\bheute\b|\bmorgen\b(?:\s+früh)?|\babends?\b|\bfrüh\b/gi, '')
    .replace(/^(?:die|das|den|dem|der|meine[nmr]?|mein)\s+/i, '')
    .replace(/[\s.!?,]+$/, '')
    .trim();
  return clean.charAt(0).toUpperCase() + clean.slice(1, 80);
}

// Returns null if the message asks for no reminder; otherwise
// { kind: 'timer', seconds, label }, { kind: 'alarm', hour, minute, tomorrow, label },
// { kind: 'unclear' } (no time named) or { kind: 'far' } (more than a day ahead).
export function parseReminder(text, now = new Date()) {
  if (!ASKS.test(text) || !WANTS.test(text) || NOT.test(text)) return null;
  if (/\b(?:übermorgen|nächste[nr]? woche|am (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|in \S+ (?:tag|woche|monat))/i.test(text)) {
    return { kind: 'far' };
  }

  for (const [pattern, seconds] of DURATIONS) {
    const found = text.match(pattern);
    if (!found) continue;
    const length = Math.round(seconds(found));
    if (!(length > 0)) return { kind: 'unclear' };
    if (length > 86400) return { kind: 'far' };
    return { kind: 'timer', seconds: length, label: label(text, found[0]) };
  }

  const found = text.match(CLOCK);
  if (!found) return { kind: 'unclear' };
  const [, part, hourWord, minutes, afterUhr] = found;
  let hour = value(hourWord);
  let minute = Number(minutes ?? afterUhr ?? 0);
  if (part) {
    const kind = part.toLowerCase();
    if (kind === 'halb') { hour -= 1; minute = 30; }
    if (kind === 'viertel vor') { hour -= 1; minute = 45; }
    if (kind === 'viertel nach') minute = 15;
  }
  if (hour === 24) hour = 0;
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || minute > 59) return { kind: 'unclear' };

  const tomorrow = /\bmorgen\b/i.test(text.replace(/\bguten morgen\b/i, ''));
  const evening = /\b(?:abends?|nachmittags?|heute abend|nachts)\b/i.test(text) && !/\bmorgens?\b|\bfrüh\b/i.test(text);
  if (evening && hour >= 1 && hour < 12) hour += 12;
  const minutesNow = now.getHours() * 60 + now.getMinutes();
  // "um 8" said at 10 means 20:00, the next time the hand points there.
  if (!tomorrow && !evening && hour >= 1 && hour <= 12 && hour * 60 + minute <= minutesNow
    && (hour % 12 + 12) * 60 + minute > minutesNow && !/\bmorgens?\b|\bfrüh\b/i.test(text)) {
    hour = hour % 12 + 12;
  }
  // The clock app rings at the next time it shows these figures.
  if (tomorrow && hour * 60 + minute > minutesNow) return { kind: 'far' };
  return { kind: 'alarm', hour, minute, tomorrow: hour * 60 + minute <= minutesNow, label: label(text, found[0]) };
}

const spoken = (seconds) => {
  const parts = [[Math.floor(seconds / 3600), 'Stunde', 'Stunden'], [Math.floor(seconds / 60) % 60, 'Minute', 'Minuten'], [seconds % 60, 'Sekunde', 'Sekunden']]
    .filter(([count]) => count)
    .map(([count, one, many]) => `${count} ${count === 1 ? one : many}`);
  return parts.join(' und ');
};

// What she says about it.
export function confirmation(reminder) {
  const about = reminder.label ? `: ${reminder.label}` : '';
  if (reminder.kind === 'timer') return `[happy] Läuft! Der Timer klingelt in ${spoken(reminder.seconds)}${about}.`;
  if (reminder.kind === 'alarm') {
    const time = `${reminder.hour}:${String(reminder.minute).padStart(2, '0')} Uhr`;
    return `[happy] Alles klar, ${reminder.tomorrow ? 'morgen' : 'heute'} um ${time} klingelt der Wecker${about}.`;
  }
  if (reminder.kind === 'far') return '[neutral] Ich kann nur Wecker für die nächsten 24 Stunden stellen. Trag das lieber in deinen Kalender ein.';
  return '[neutral] Wann soll ich mich melden? Sag zum Beispiel: „Erinnere mich in 10 Minuten an die Pizza.“';
}
