// Reminders and timers are read straight from the sentence, not left to the
// model: a clock that rings at the wrong time, or never, is worse than none.

const ONES = ['ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun'];
const NUMBERS = {
  ...Object.fromEntries(ONES.map((word, i) => [word, i + 1])),
  eine: 1, einer: 1, einem: 1, eins: 1, zehn: 10, elf: 11, zwölf: 12, dreizehn: 13, vierzehn: 14, fünfzehn: 15,
  sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19, zwanzig: 20, dreißig: 30, vierzig: 40, fünfzig: 50, sechzig: 60,
};
// einundzwanzig … neunundfünfzig
for (const [tens, value] of [['zwanzig', 20], ['dreißig', 30], ['vierzig', 40], ['fünfzig', 50]]) {
  ONES.forEach((one, i) => { NUMBERS[`${one}und${tens}`] = value + i + 1; });
}

// Letters like ü and ß are part of a word, which \b does not know.
const START = '(?<![\\p{L}\\d])';
const END = '(?![\\p{L}\\d])';
const WORDS = Object.keys(NUMBERS).sort((a, b) => b.length - a.length).join('|');
const NUMBER = `(\\d+(?:[.,]\\d+)?|${WORDS})${END}`;
// An hour: never a decimal, so that "14.30" is half past two and not a number.
const HOUR = `(\\d{1,2}|${WORDS})(?![\\p{L}])`;
const value = (word) => NUMBERS[word.toLowerCase()] ?? Number(word.replace(',', '.'));
const re = (source) => new RegExp(source, 'iu');

// Is it about an alarm, a timer or being reminded at all?
// ("Erinnerst du dich …" asks about memory and is not.)
const ABOUT = re(`${START}(?:erinner(?:e|st)?\\s+(?:du\\s+)?(?:mich|uns)|timer|wecker|weck(?:e|st)?\\s+(?:du\\s+)?mich)${END}`
  + `|${START}(?:mich|uns)${END}[^.!?]*${START}(?:erinnern|wecken)${END}|${START}ich${END}[^.!?]*(?:erinnert|geweckt) werden`
  + `|${START}(?:sag|gib|geb)\\p{L}*(?:\\s+du)?\\s+mir${END}[^.!?]*${START}bescheid${END}|${START}meld(?:e|est)?\\s+dich${END}|nicht verschlaf`
  + `|${START}mir${END}[^.!?]*${START}bescheid\\s+(?:geben|sagen)(?=,?\\s*(?:wenn|sobald)${END}|\\s*[.?!]|\\s*$)`
  + `|${START}bitte${END}[^.!?]*${START}wecken${END}|${START}wecken${END}[^.!?]*${START}bitte${END}`);
const ORDER = re(`(?:^|[.!?,:;]\\s*|${START}(?:bitte|und|dann|also|hey|ok|okay)\\s+)(?:erinner|weck|stell(?!e?\\s+dir\\s+vor)|mach|setz|start|sag|gib|meld|lass|vergiss nicht|vergesst nicht)e?${END}`);
const WISH = re(`${START}(?:kannst|könntest|würdest|magst|erinnerst|weckst) du${END}|${START}bitte${END}`
  + `|^\\s*(?:\\d+\\s*(?:sekunden?|minuten?|min|stunden?)[\\s-]*)?(?:timer|wecker)${END}|${START}(?:timer|wecker):? (?:auf|um|für|in|\\d)`
  + `|${START}(?:bitte|um \\S+(?: uhr)?) wecken${END}|${START}wecken bitte${END}`
  + `|${START}ich (?:möchte|will|muss|brauche)${END}[^.!?]*(?:erinner|timer|wecker|geweckt)`);
// Telling what happened asks for nothing.
const PAST = re(`${START}(?:habe?|hast|hat|hatte\\p{L}*|haben|bin|ist|war)${END}[^.!?]*${START}(?:ge\\p{L}+(?:t|en)|verschlafen|überhört)${END}`);
const NOT = re(`(?:nicht|kaum|nie) (?:mehr )?erinnern|${START}erinnere?\\s+(?:mich\\s+)?nicht${END}`);
// An order or request aimed at the clock. Without it, and without a time, a
// sentence that only mentions one is for the model to answer.
const CLEAR = re(`${START}(?:erinnere?|wecke?)\\s+(?:mich|uns)${END}|${START}(?:kannst|könntest|würdest|magst|erinnerst|weckst) du${END}`
  + `|${START}stell\\p{L}*${END}[^.!?]*${START}(?:wecker|timer)${END}|${START}(?:wecker|timer)${END}[^.!?]*${START}stell`
  + `|${START}(?:mich|uns)${END}[^.!?]*${START}(?:erinnern|wecken)${END}|nicht verschlaf|${START}wecken${END}`
  + `|^\\s*(?:bitte\\s+)?(?:timer|wecker)(?:\\s+bitte)?\\s*[.!?]*$`);
// "Sag mir … Bescheid" and "meld dich" mean a reminder when they name a time.
const SOMETIME = re(`${START}(?:morgen|heute|nachher|später|gleich|früh|abends?|nachts|mittags?)${END}`);
// Habits are told, not ordered.
const HABIT = re(`${START}(?:immer|jeden tag|meistens|normalerweise|sonst)${END}`);
const THING = '(?:wecker|timer|erinnerung)';
const OFF = '(?:lösch\\p{L}*|abstell\\p{L}*|abbrech\\p{L}*|deaktivier\\p{L}*|ausschalt\\p{L}*|entfern\\p{L}*|stopp\\p{L}*|beend\\p{L}*)';
const CANCEL = re(`${START}${OFF}[^.!?]*${START}${THING}|${THING}[^.!?]*${START}${OFF}`
  + `|${START}(?:stell|schalt|mach|brich)\\p{L}*${END}[^.!?]*${THING}[^.!?]*${START}(?:aus|ab)${END}(?=\\s*(?:[.!?,]|$))`);
const clauses = (text) => text.split(/[,;.!?]|(?<!\p{L})(?:und|aber|dann)(?!\p{L})/iu);
// ("Vergiss nicht …" and "damit ich nicht verschlafe" refuse nothing.)
const NEGATION = /(?<!\p{L})(?<!vergiss )(?<!vergessen )(?:nicht(?!\s+(?:vergess|vergiss|verschlaf))|kein(?:e|en|em|er)?)(?!\p{L})/iu;
const TIMED = /(?<!\p{L})(?:um|auf|für|in|gegen)\s|\d|(?<!\p{L})(?:wecker|timer)(?!\p{L})/iu;

// Days other than today and tomorrow: more than the clock app can do.
const FAR = re(`übermorgen|(?:nächste|kommende)[nr]? (?:woche|monat|jahr)|${START}in \\S+ (?:tage?n?|wochen?|monate?n?|jahre?n?)${END}`
  + `|${START}(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag|wochenende)${END}`
  + `|${START}am \\d{1,2}\\.(?!\\d)|\\d{1,2}\\.\\s*(?:januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember)|${START}am \\d{1,2}\\.\\s*\\d{1,2}\\.`);

const units = { sekunde: 1, minute: 60, min: 60, stunde: 3600 };
const UNIT = '(sekunde|minute|min|stunde)n?';
const LEAD = '(?:in|auf|für|von|über|timer:?)';
const DURATIONS = [
  [re(`${START}${LEAD}\\s+(?:(?:einer|eine)\\s+)?halben?\\s+stunde${END}`), () => 1800],
  [re(`${START}${LEAD}\\s+(?:(?:einer|eine)\\s+)?viertel\\s?stunde${END}`), () => 900],
  [re(`${START}${LEAD}\\s+anderthalb\\s+stunden${END}`), () => 5400],
  [re(`${START}${LEAD}\\s+(ein|zwei|drei|vier|fünf|sechs)einhalb\\s+stunden${END}`), (m) => value(m[1]) * 3600 + 1800],
  // "in 1 Stunde und 30 Minuten", also "in 1 Stunde 30"
  [re(`${START}${LEAD}\\s+${NUMBER}\\s*${UNIT}${END}(?:\\s+(?:und\\s+)?(?:${NUMBER}\\s*(sekunde|minute|min)n?${END}|(\\d{2})${END}))?`),
    (m) => value(m[1]) * units[m[2].toLowerCase()] + (m[3] ? value(m[3]) * units[m[4].toLowerCase()] : 0)
      + (m[5] && m[2].toLowerCase() === 'stunde' ? Number(m[5]) * 60 : 0)],
  [re(`${START}${NUMBER}[\\s-]*(sekunden|minuten|min|stunden)[\\s-]*timer${END}`),
    (m) => value(m[1]) * units[m[2].toLowerCase().replace(/n$/, '')]],
];

const NO_UNIT = '(?![\\d.,]*\\d|\\s*(?:sekunde|minute|min|stunde|euro|%))';
// "um 20 nach 7", "um zehn vor acht"
const PAST_THE_HOUR = re(`${START}(?:um|auf|für|gegen)\\s+${NUMBER}\\s+(nach|vor)\\s+(halb\\s+)?${NUMBER}(?:\\s*uhr)?${NO_UNIT}`);
// Minutes said after "Uhr": "sieben Uhr dreißig" (small words would be counts of something else).
const SPOKEN_MINUTES = Object.keys(NUMBERS).filter((word) => NUMBERS[word] >= 5 && !/^ein(?:e|er|em|s)?$/.test(word))
  .sort((a, b) => b.length - a.length).join('|');
const AFTER_UHR = `(?:\\s+(\\d{1,2}|(?:${SPOKEN_MINUTES})${END}))?`;
const CLOCK = new RegExp(`${START}(um|gegen|auf|für)\\s+(?:(halb|viertel vor|viertel nach|dreiviertel|viertel)\\s+)?${HOUR}(?:[:.](\\d{2}))?(\\s*uhr${END}${AFTER_UHR})?${NO_UNIT}`, 'giu');
const BARE = re(`${START}${HOUR}(?:[:.](\\d{2}))?\\s*uhr${END}${AFTER_UHR}`);

// What it is about: "an die Pizza", "daran, Mama anzurufen", "dass ich …".
function label(text, timePart) {
  const rest = text.replace(timePart, ' ').replace(/\s+/g, ' ');
  const about = rest.match(/(?<![\p{L}])(?:daran,?\s+dass?|daran,?|dass|ans|an|zum|zur|wegen|für)\s+(.+)$/iu)?.[1] ?? '';
  const clean = about
    .replace(/(?<![\p{L}])(?:(?:zu\s+)?erinnern|bitte|heute|morgen(?:\s+früh)?|abends?|früh)(?![\p{L}])/giu, '')
    .replace(/^(?:ich\s+)?(?:die|das|den|dem|der|eine[nmr]?|ein|meine[nmr]?|mein)\s+|^ich\s+/i, '')
    .replace(/[\s.!?,]+$/, '')
    .replace(/\s+(?:soll|muss|will)$/i, '')
    .trim();
  return clean.charAt(0).toUpperCase() + clean.slice(1, 80);
}

// The time of day named in the message: { hour, minute, found } or null.
function timeNamed(text) {
  const relative = text.match(PAST_THE_HOUR);
  if (relative) {
    const [found, minutes, side, half, hour] = relative;
    // Counted in minutes of the day: "5 vor halb 8" is 7:30 less 5.
    const from = value(hour) * 60 - (half ? 30 : 0);
    const at = (from + (side.toLowerCase() === 'nach' ? 1 : -1) * value(minutes) + 1440) % 1440;
    return { found, hour: Math.floor(at / 60), minute: at % 60 };
  }
  const all = [...text.matchAll(CLOCK)]
    // "für eine Freundin" is no time; "um ein Uhr" and "um eins" are.
    .filter((m) => !/^eine?[rm]?$/i.test(m[3]) || m[5]);
  // The time said after "erinnere mich" or "Wecker" is the one meant; "um" goes before "für".
  const asked = text.match(ABOUT)?.index ?? 0;
  const at = all.filter((m) => /um|gegen/i.test(m[1]));
  const match = at.find((m) => m.index > asked) ?? at[0] ?? all[0];
  if (match) {
    const [found, , part, hourWord, minutes, , afterUhr] = match;
    const time = { found, hour: value(hourWord), minute: Number(minutes ?? (afterUhr ? value(afterUhr) : 0)) };
    const kind = part?.toLowerCase();
    if (kind === 'halb') { time.hour -= 1; time.minute = 30; }
    if (kind === 'viertel vor') { time.hour -= 1; time.minute = 45; }
    if (kind === 'viertel nach') time.minute = 15;
    if (kind === 'viertel') { time.hour -= 1; time.minute = 15; } // "viertel 8" is 7:15
    if (kind === 'dreiviertel') { time.hour -= 1; time.minute = 45; }
    return time;
  }
  const bare = text.match(BARE);
  if (!bare) return null;
  return { found: bare[0], hour: value(bare[1]), minute: Number(bare[2] ?? (bare[3] ? value(bare[3]) : 0)) };
}

// Returns null if the message asks for no reminder; otherwise
// { kind: 'timer', seconds, label }, { kind: 'alarm', hour, minute, tomorrow, label },
// { kind: 'unclear' } (no time named), { kind: 'far' } (more than a day ahead)
// or { kind: 'cancel', timers } (switching off is left to the clock app).
export function parseReminder(text, now = new Date()) {
  if (!ABOUT.test(text) || NOT.test(text)) return null;
  const ordered = ORDER.test(text);
  if (!ordered && (PAST.test(text) || HABIT.test(text))) return null;
  // "Erinnere mich daran, den Timer zu stoppen" is a reminder, not a switching off.
  const reminding = /(?<!\p{L})(?:erinnere?|wecke?)\s+(?:mich|uns)(?!\p{L})/iu.test(text);
  if (!reminding && clauses(text).some((clause) => CANCEL.test(clause))) return { kind: 'cancel', timers: /timer/i.test(text) };
  if (!ordered && !WISH.test(text)) return null;
  // What was refused is not set; "nicht um 6, sondern um 7" means 7.
  const instead = text.match(/(?<!\p{L})sondern(?!\p{L})(.*)$/iu)?.[1];
  if (instead === undefined
    && clauses(text).some((clause) => NEGATION.test(clause) && (ABOUT.test(clause) || TIMED.test(clause)))) return null;
  const said = instead ?? text; // where the time is looked for

  for (const [pattern, seconds] of DURATIONS) {
    const found = said.match(pattern);
    if (!found) continue;
    const length = Math.round(seconds(found));
    if (!(length > 0)) return { kind: 'unclear' };
    if (length > 86400) return { kind: 'far' };
    return { kind: 'timer', seconds: length, label: label(text, found[0]) };
  }
  const time = timeNamed(said);
  // In "um 14 Uhr an den Termin am Montag" the day belongs to the Termin.
  const subject = text.search(/(?<!\p{L})(?:an|wegen|zum|zur)\s+(?:den|die|das|dem|der|mein\p{L}*)\s/iu);
  const when = time && subject > text.indexOf(time.found) ? text.slice(0, subject) : text;
  if (FAR.test(when)) return { kind: 'far' };
  if (!time) {
    const named = /bescheid|meld/i.test(text) && SOMETIME.test(text);
    return CLEAR.test(text) || named ? { kind: 'unclear' } : null;
  }
  let { hour } = time;
  const { minute, found } = time;
  if (hour === 24) hour = 0;
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !(minute >= 0 && minute <= 59)) return { kind: 'unclear' };

  const has = (words) => re(`${START}(?:${words})${END}`).test(text);
  const tomorrow = has('morgen') && !/guten morgen/i.test(text);
  const morning = has('morgens|früh|vormittags?');
  const night = has('nachts|in der nacht|heute nacht');
  const evening = !morning && has('abends?|nachmittags?');
  if (evening && hour >= 1 && hour < 12) hour += 12;
  if (night && hour >= 9 && hour <= 12) hour = (hour + 12) % 24; // but 3 "nachts" stays 3
  const minutesNow = now.getHours() * 60 + now.getMinutes();
  // "um 8" said at 10 means 20:00, the next time the hand points there; an alarm
  // clock ("weck mich", "Wecker") is meant for the morning.
  const waking = /weck|verschlaf|aufsteh/i.test(text);
  if (!tomorrow && !evening && !night && !morning && !waking && hour >= 1 && hour <= 12
    && hour * 60 + minute <= minutesNow && (hour % 12 + 12) * 60 + minute > minutesNow) {
    hour = hour % 12 + 12;
  }
  // The clock app rings at the next time it shows these figures.
  if (tomorrow && hour * 60 + minute > minutesNow) return { kind: 'far' };
  return { kind: 'alarm', hour, minute, tomorrow: hour * 60 + minute <= minutesNow, label: label(text, found) };
}

// The model cannot know what time it is, and mangles it when told. Only a
// message that asks for nothing else is answered here.
const WHAT_TIME = /^\s*(?:(?:hallo|hey|sag mal)[,!]?\s+)?(?:wie spät ist es|wie ?viel uhr (?:ist es|haben wir)|wie ?viel uhr ist|(?:weißt du|kannst du mir sagen),? wie spät es ist|sag mir (?:bitte )?(?:die uhrzeit|wie spät es ist))(?:\s+(?:gerade|jetzt|eigentlich|denn|bitte))*\s*[?.!]*\s*$/iu;
export const timeAsked = (text, now = new Date()) =>
  WHAT_TIME.test(text) ? { kind: 'time', hour: now.getHours(), minute: now.getMinutes() } : null;

// An answer the app gave about the clock.
const FROM_CLOCK = /^\[happy\] (?:Läuft! Der Timer|Alles klar, (?:heute|morgen) um)|^\[neutral\] Wann soll ich mich melden\?/;
export const clockAnswer = (answer = '') => FROM_CLOCK.test(answer);

/**
 * "Sieben Minuten bitte." after "Wann soll ich mich melden?", or "Und noch in
 * einer halben Stunde an die Wäsche." after a timer: parts of an order that
 * only make sense with the answer before them.
 */
export function followUp(text, before, now = new Date()) {
  if (!clockAnswer(before) || text.length > 100 || /\?\s*$/.test(text)) return null;
  // "Noch einen für die Eier." names another one, but no time.
  if (/^\s*(?:und\s+)?(?:auch\s+)?noch\s+eine[nr]?(?:\s+(?:timer|wecker))?(?:\s+für\s+[^.!?]*)?\s*[.!]*$/iu.test(text) && !/\d/.test(text)) {
    return { kind: 'unclear' };
  }
  const asked = before.startsWith('[neutral]');
  const bare = new RegExp(`^\\s*(?:(?:und|dann|so|in|um|auf)\\s+)*${NUMBER}(?:[:.]\\d{2})?\\s*(?:uhr|sekunden?|minuten?|stunden?)?(?:\\s+bitte)?\\s*[.!]*$`, 'iu').test(text);
  if (!asked && !bare && !/^\s*(?:und|auch|noch|dann|außerdem)(?!\p{L})/iu.test(text)) return null;
  const rest = text.trim().replace(/,?\s+so(?=\s+(?:in|um|eine))/iu, '').replace(new RegExp(`^(${NUMBER}[\\s-]*(?:sekunden?|minuten?|stunden?))`, 'iu'), 'in $1');
  const found = parseReminder(`Erinnere mich ${rest}`, now);
  return found && (found.kind === 'timer' || found.kind === 'alarm') ? found : null;
}

const spoken = (seconds) => {
  const parts = [[Math.floor(seconds / 3600), 'Stunde', 'Stunden'], [Math.floor(seconds / 60) % 60, 'Minute', 'Minuten'], [seconds % 60, 'Sekunde', 'Sekunden']]
    .filter(([count]) => count)
    .map(([count, one, many]) => `${count} ${count === 1 ? one : many}`);
  return parts.join(' und ');
};

// What she says about it.
export function confirmation(reminder) {
  if (reminder.kind === 'time') return `[neutral] Es ist ${reminder.hour}:${String(reminder.minute).padStart(2, '0')} Uhr.`;
  const about = reminder.label ? `: ${reminder.label}` : '';
  if (reminder.kind === 'timer') return `[happy] Läuft! Der Timer klingelt in ${spoken(reminder.seconds)}${about}.`;
  if (reminder.kind === 'alarm') {
    const time = `${reminder.hour}:${String(reminder.minute).padStart(2, '0')} Uhr`;
    return `[happy] Alles klar, ${reminder.tomorrow ? 'morgen' : 'heute'} um ${time} klingelt der Wecker${about}.`;
  }
  if (reminder.kind === 'cancel') return '[neutral] Ausschalten kann ich Wecker und Timer nicht. Das geht in deiner Uhr-App.';
  if (reminder.kind === 'far') return '[neutral] Ich kann nur Wecker für die nächsten 24 Stunden stellen. Trag das lieber in deinen Kalender ein.';
  return '[neutral] Wann soll ich mich melden? Sag zum Beispiel: „Erinnere mich in 10 Minuten an die Pizza.“';
}
