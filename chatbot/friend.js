// Friend mode: she remembers what is coming up and asks about it afterwards.
// Read straight from the sentence, and only from a few plain ways of saying it:
// asking about something that never was is worse than not asking.

import { inCrisis } from './reply.js';

const MAX_PLANS = 20;
const KEEP_DAYS = 7;
const ASK_FROM = 18; // on the day itself
const MORNING_AFTER = 10; // after an evening or a night

// ------------------------------------------------------------------ the events

// [word, gender, how it is asked about, over only late at night]
const EVENTS = Object.fromEntries([
  ['Prüfung', 'f', 'went'], ['Klausur', 'f', 'went'], ['Klassenarbeit', 'f', 'went'], ['Mathearbeit', 'f', 'went'],
  ['Schularbeit', 'f', 'went'], ['Test', 'm', 'went'], ['Examen', 'n', 'went'],
  ['Referat', 'n', 'went'], ['Vortrag', 'm', 'went'], ['Präsentation', 'f', 'went'], ['Rede', 'f', 'went'],
  ['Vorstellungsgespräch', 'n', 'was'], ['Bewerbungsgespräch', 'n', 'was'], ['Mitarbeitergespräch', 'n', 'was'],
  ['Interview', 'n', 'was'], ['Probetag', 'm', 'was'],
  ['Termin', 'm', 'was'], ['Arzttermin', 'm', 'was'], ['Zahnarzttermin', 'm', 'was'], ['Friseurtermin', 'm', 'was'],
  ['Date', 'n', 'was', true], ['Geburtstag', 'm', 'was', true], ['Auftritt', 'm', 'was', true],
  ['Spiel', 'n', 'went'], ['Match', 'n', 'went'], ['Turnier', 'n', 'went'], ['Wettkampf', 'm', 'went'],
  ['Marathon', 'm', 'went'], ['Halbmarathon', 'm', 'went'], ['Umzug', 'm', 'went'],
  ['Party', 'f', 'the', true], ['Geburtstagsparty', 'f', 'the', true], ['Geburtstagsfeier', 'f', 'the', true],
  ['Feier', 'f', 'the', true], ['Weihnachtsfeier', 'f', 'the', true], ['Hochzeit', 'f', 'the', true],
  ['Konzert', 'n', 'the', true], ['Elternabend', 'm', 'the', true], ['Beerdigung', 'f', 'funeral'],
  ['OP', 'f', 'health'], ['Operation', 'f', 'health'], ['Untersuchung', 'f', 'was'],
  ['Urlaub', 'm', 'holiday'], ['Reise', 'f', 'trip'], ['Klassenfahrt', 'f', 'trip'], ['Flug', 'm', 'was'],
  ['Abgabe', 'f', 'done'],
  ['erster Arbeitstag', 'm', 'was'], ['erster Schultag', 'm', 'was'],
  ['Prüfungen', 'pl', 'went'], ['Klausuren', 'pl', 'went'], ['Tests', 'pl', 'went'], ['Termine', 'pl', 'was'],
  ['Arzt', 'm', 'doctor'], ['Zahnarzt', 'm', 'doctor'], ['Hausarzt', 'm', 'doctor'], ['Frauenarzt', 'm', 'doctor'],
  ['Augenarzt', 'm', 'doctor'], ['Hautarzt', 'm', 'doctor'], ['Tierarzt', 'm', 'doctor'],
  ['Ärztin', 'f', 'doctor'], ['Zahnärztin', 'f', 'doctor'], ['Hausärztin', 'f', 'doctor'], ['Frauenärztin', 'f', 'doctor'],
].map(([what, gender, ask, late]) => [what.toLowerCase(), { what, gender, ask, late: !!late }]));

const capital = (word) => word.replace(/(^|-)(\p{Ll})/gu, (all, dash, letter) => dash + letter.toUpperCase());

// Also "Matheprüfung", "Mathe-Klausur" and the like.
function eventOf(word) {
  const known = EVENTS[word.toLowerCase()];
  if (known) return known;
  const compound = word.toLowerCase().match(/^\p{L}{2,}-?(?:prüfung|klausur)(en)?$/u);
  return compound ? { what: capital(compound[0]), gender: compound[1] ? 'pl' : 'f', ask: 'went', late: false } : null;
}

// ------------------------------------------------------------------ the day

const pad = (number) => String(number).padStart(2, '0');
const isoOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const dateOf = (day, plus = 0, hour = 0) => {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date + plus, hour);
};
// Whole days from day to the day of now (negative: still to come).
const daysSince = (day, now) => Math.round((Date.parse(isoOf(now)) - Date.parse(day)) / 86400000);

const START = '(?<![\\p{L}\\d])';
const END = '(?![\\p{L}\\d])';
const WEEKDAYS = ['montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag', 'sonntag'];
const WEEKDAY = `(${WEEKDAYS.join('|')}|sonnabend)`;
const MONTHS = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const PART = '(?:\\s*(früh|morgen|vormittag|mittag|nachmittag|abend|nacht))?';
const COUNTS = { zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7 };

// 0 is Monday.
const weekdayOf = (date) => (date.getDay() + 6) % 7;
const indexOf = (word) => (word === 'sonnabend' ? 5 : WEEKDAYS.indexOf(word));
// The next such weekday, never today: that would be "heute".
const coming = (index, today) => (index - weekdayOf(today) + 6) % 7 + 1;
const inNextWeek = (index, today) => 7 - weekdayOf(today) + index;

function calendar(date, month, year, today) {
  let found = new Date(year ?? today.getFullYear(), month, date);
  if (!year && found < today) found = new Date(today.getFullYear() + 1, month, date);
  // "am 31.2." is no day.
  return found.getDate() === date && found.getMonth() === month && found >= today ? found : null;
}

// Each way of naming a day: the pattern, and the days from today (or a date).
const DAYS = [
  [`(übermorgen|morgen|heute)${PART}`, (m) => ({ heute: 0, morgen: 1, übermorgen: 2 })[m[1]], 2],
  [`(?:nächste|kommende) woche (?:am )?${WEEKDAY}${PART}`, (m, today) => inNextWeek(indexOf(m[1]), today), 2],
  [`am ${WEEKDAY}${PART} (?:nächster|kommender) woche`, (m, today) => inNextWeek(indexOf(m[1]), today), 2],
  // "nächsten Freitag" may mean the one of next week: better asked late than early.
  [`(?:am )?nächsten ${WEEKDAY}${PART}`, (m, today) => inNextWeek(indexOf(m[1]), today), 2],
  [`(?:am(?: kommenden)?|kommenden|diesen) ${WEEKDAY}${PART}`, (m, today) => coming(indexOf(m[1]), today), 2],
  // Which day of the week is not said: asked when it is over.
  ['(?:in der )?(?:nächste|kommende)[nr]? woche', (m, today) => inNextWeek(6, today)],
  ['(?:am )?(?:nächstes|nächsten) wochenende', (m, today) => inNextWeek(6, today)],
  ['(?:am(?: kommenden)?|kommendes|dieses) wochenende', (m, today) => 6 - weekdayOf(today) || 7],
  [`am (\\d{1,2})\\.\\s*(${MONTHS.join('|')})(?: (\\d{4}))?`,
    (m, today) => calendar(Number(m[1]), MONTHS.indexOf(m[2]), m[3] && Number(m[3]), today)],
  ['am (\\d{1,2})\\.\\s*(\\d{1,2})\\.(?:\\s*(\\d{4}))?',
    (m, today) => calendar(Number(m[1]), Number(m[2]) - 1, m[3] && Number(m[3]), today)],
  ['in (\\d{1,2}|zwei|drei|vier|fünf|sechs|sieben) tagen', (m) => COUNTS[m[1]] ?? Number(m[1])],
].map(([source, days, part]) => [new RegExp(`${START}(?:${source})${END}`, 'gu'), days, part]);

const HOURS = 'eins|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf';
const CLOCK = new RegExp(`${START}(?:(?:um|gegen|ab)\\s+(?:halb\\s+|viertel (?:vor|nach)\\s+)?(\\d{1,2}|${HOURS})(?:[:.]\\d{2})?(?:\\s*uhr)?`
  + `|(\\d{1,2})(?:[:.]\\d{2})?\\s*uhr)${END}`, 'gu');

// Takes the day and the time out of a clause, leaving "@" where the day was.
// null unless it names exactly one day.
function takeDay(clause, now) {
  const today = dateOf(isoOf(now));
  let late = false;
  let day = null;
  let count = 0;
  let text = clause.replace(CLOCK, (all, spoken, digits) => {
    const said = spoken ?? digits;
    let hour = Number(said) || HOURS.split('|').indexOf(said) + 1;
    if (hour <= 6) hour += 12; // "um 4" is an afternoon
    late ||= hour >= 16;
    return ' ';
  });
  for (const [pattern, days, part] of DAYS) {
    text = text.replace(pattern, (...m) => {
      count++;
      const found = days(m, today);
      day = typeof found === 'number' ? new Date(today.getFullYear(), today.getMonth(), today.getDate() + found) : found;
      const when = part ? m[part] : '';
      // "heute Morgen" and "heute früh" may well be over already.
      if (m[1] === 'heute' && (when === 'morgen' || when === 'früh')) day = null;
      late ||= when === 'abend' || when === 'nacht';
      return ' @ ';
    });
  }
  if (count !== 1 || !day) return null;
  // Said in the afternoon about today: by six it may not have happened yet.
  late ||= isoOf(day) === isoOf(now) && now.getHours() >= 15;
  return { text: text.replace(/\s+/g, ' ').trim(), day: isoOf(day), late };
}

// ------------------------------------------------------------------ who does what

const word = '[\\p{L}-]+';
const DET = '(?:(?:ein|eine|einen|mein|meine|meinen|unser|unsere|unseren|die|den|das|der|ne|nen) )?';
const ADJ = '(?:(?:erste[ns]?|letzte[ns]?|wichtige[ns]?|große[ns]?|neue[ns]?|mündliche|schriftliche|praktische) )*';
// ("mit" only before a name: "ein Date mit der Couch" is none.)
const PLACE = `(?: (?:bei|beim|in|im|an|am) (?:(?:der|dem|einer|einem|meiner|meinem) )?${word}| mit (?!meine|eine|dem|der)${word})?`;
const DOCTOR = '((?:zahn|haus|frauen|augen|haut|tier)?(?:arzt|ärztin))';
const re = (source) => new RegExp(`^(?:${source})$`, 'u');

const EVENT = re(`${DET}(${ADJ})(${word})${PLACE}`);
// "morgen Zahnarzt", "einen Termin beim Zahnarzt", "zur Ärztin"
const AT_DOCTOR = re(`(?:(?:${DET}termin )?(?:beim |bei der |bei meine[mr] |zum |zur )?)${DOCTOR}`);
const TO = '(?:zum|zur|ins|aufs|auf die|auf eine|auf ein|in die|zu einem|zu einer|zu meinem|zu meiner)';

function named(phrase, allowed) {
  const found = phrase.match(EVENT);
  if (!found) return null;
  const [, adjectives, noun] = found;
  if (/^(?:arbeits|schul)tag$/.test(noun)) {
    return /(?:^| )erste/.test(adjectives) ? EVENTS[`erster ${noun}`] : null;
  }
  const event = eventOf(noun);
  return event && (!allowed || allowed.test(noun)) ? event : null;
}
const doctor = (phrase) => EVENTS[phrase.match(AT_DOCTOR)?.[1]] ?? null;
const travel = (phrase, byAir) => {
  if (/^in den urlaub$/.test(phrase)) return EVENTS.urlaub;
  const away = re(`nach (?!hause|daheim|feierabend|oben|unten|draußen|drinnen|vorne|hinten|links|rechts|plan)${word}`
    + '|in die (?:türkei|schweiz|usa|niederlande)');
  return away.test(phrase) ? EVENTS[byAir ? 'flug' : 'reise'] : null;
};

// What each verb may be followed by.
const VERBS = {
  habe: (rest) => doctor(rest) ?? named(rest),
  muss: (rest) => {
    if (/^umziehen$/.test(rest)) return EVENTS.umzug;
    const held = rest.match(/^(.+) (halten|schreiben)$/);
    if (held) return VERBS[held[2] === 'halten' ? 'halte' : 'schreibe'](held[1]);
    return VERBS.gehe(rest);
  },
  gehe: (rest) => {
    const to = rest.match(re(`${TO} (.+)`))?.[1];
    return doctor(rest) ?? (to ? named(to) : null);
  },
  bin: (rest) => {
    const at = rest.match(/^auf (?:einer|einem|der|dem|meiner|meinem) (.+)$/)?.[1];
    return /^(?:beim|bei)/.test(rest) ? doctor(rest) : at ? named(at) : null;
  },
  schreibe: (rest) => {
    if (/^(?:eine|die) arbeit in \p{L}+$/u.test(rest)) return EVENTS.klassenarbeit;
    return named(rest, /(?:prüfung|prüfungen|klausur|klausuren|klassenarbeit|mathearbeit|schularbeit|test|tests|examen)$/);
  },
  halte: (rest) => named(rest, /^(?:referat|vortrag|präsentation|rede)$/),
  spiele: (rest) => named(rest, /^(?:turnier|match)$/),
  laufe: (rest) => named(rest, /^(?:halb)?marathon$/),
  fahre: (rest) => (rest === 'auf klassenfahrt' ? EVENTS.klassenfahrt : travel(rest) ?? (/^zu/.test(rest) ? VERBS.gehe(rest) : null)),
  fliege: (rest) => (rest === '' ? EVENTS.flug : travel(rest, true)),
  verreise: (rest) => (rest === '' ? EVENTS.reise : null),
  ziehe: (rest) => (re(`(?:nach ${word} |in eine neue wohnung )?um|in eine neue wohnung`).test(rest) ? EVENTS.umzug : null),
  umziehe: (rest) => (rest === '' ? EVENTS.umzug : null),
  werde: (rest) => (rest === 'operiert' ? EVENTS.op : null),
};
const PLURALS = {
  habe: 'haben', muss: 'müssen', gehe: 'gehen', bin: 'sind', schreibe: 'schreiben', halte: 'halten', spiele: 'spielen',
  laufe: 'laufen', fahre: 'fahren', fliege: 'fliegen', verreise: 'verreisen', ziehe: 'ziehen', umziehe: 'umziehen',
};

// The statement a clause makes, with "@" for the day: the event, or null.
function statement(clause) {
  // "Morgen ist meine Prüfung", "Mein Umzug ist am Freitag"
  const mine = `(?:mein|meine|unser|unsere) ${ADJ}(${word})`;
  const own = clause.match(re(`${mine} ist @|@ ist ${mine}|${mine} steht @ an|@ steht ${mine} an`));
  if (own) return eventOf(own[1] ?? own[2] ?? own[3] ?? own[4]);

  for (const [verb, read] of Object.entries(VERBS)) {
    for (const [subject, form] of [['ich', verb], ['wir', PLURALS[verb]]]) {
      if (!form) continue;
      const frames = [
        `${subject} ${form}(?: (.*))?`, // ich habe …
        `@ ${form} ${subject}(?: (.*))?`, // morgen habe ich … (without the day in front it asks)
        `(?:weil|da) ${subject}(?: (.*))? ${form}`,
      ];
      // "Hab morgen Prüfung." Other verbs without "ich" would be orders.
      if (subject === 'ich' && (verb === 'habe' || verb === 'muss')) frames.push(`${form} (@(?: .*)?)`);
      for (const frame of frames) {
        const found = clause.match(re(frame));
        if (!found) continue;
        const event = read((found[1] ?? '').replace('@', ' ').replace(/\s+/g, ' ').trim());
        if (event) return event;
      }
    }
  }
  return null;
}

// ------------------------------------------------------------------ messages

// Orders to the app, texts to work on and make-believe.
const NOT_ABOUT_THEM = new RegExp([
  `${START}(?:erinnere?|wecke?)\\s+(?:du\\s+)?(?:mich|uns)${END}`, `${START}(?:mich|uns)${END}[^.!?]*${START}(?:erinnern|wecken)${END}`,
  'übersetz', 'formulier', 'korrigier', 'rollenspiel', `${START}tu(?:n wir)? (?:mal )?so`, 'stell dir (?:mal )?vor',
  `${START}schreib (?:mir|mal|bitte)`, 'wie sagt man', 'was heißt', 'rede und antwort', 'spiel und spaß',
].join('|'), 'u');
const CALLED_OFF = /abgesagt|verschoben|ausgefallen|gestrichen|storniert|gecancel|(?<!\p{L})(?:fällt|fallen)(?!\p{L})[^.!?]{0,30}(?<!\p{L})(?:aus|flach)(?!\p{L})|doch nicht|(?:nur|war) (?:ein )?(?:spaß|scherz|witz)|nicht hin(?!\p{L})|schwänz|(?<=[,.!…]\s*)(?:nicht|nein|quatsch|spaß|scherz)(?=\s*(?:[,.!…]|$))/u;
// Said before the statement, they make it something else than a fact.
const HEDGE = new RegExp(`${START}(?:wenn|falls|ob|dass|vielleicht|eventuell|angeblich|angenommen|glaub\\p{L}*|denk\\p{L}*|dacht\\p{L}*`
  + `|\\p{L}*träum\\p{L}*|traum|sagt\\p{L}*|meint\\p{L}*|behauptet\\p{L}*|schreibt|heißt|beispiel|satz)${END}`, 'u');
// Words that change nothing.
const FILLER = new RegExp(`${START}(?:also|dann|ja|nämlich|übrigens|leider|endlich|auch|noch|wieder|sogar|erst|schon|gleich|tatsächlich`
  + `|außerdem|denn|oh|ach|na|so|echt|wirklich|mal|erstmal|puh|oje|omg|hey|hi|hallo|du|mann?)${END}`, 'gu');

const tidy = (message) => String(message).normalize('NFC').toLowerCase()
  .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, ' ')
  .replace(/(?<!\S)(?:[:;]-?[()dp]+|\^\^|<3)(?!\S)/g, ' ')
  .replace(/guten morgen/g, ' ')
  .replace(/(?<!\p{L})(?:hab['’]|hab(?!\p{L}))/gu, 'habe')
  .replace(/(?<!\p{L})(ich|wir) muß/gu, '$1 muss')
  .replace(/(?<!\p{L})ich (geh|fahr|flieg|zieh|schreib|halt|spiel|lauf|werd)(?!\p{L})/gu, 'ich $1e');

/**
 * What the person says is still to come: [{ what, day, late? }]. late marks
 * what is only over in the evening or at night, to be asked about the next day.
 */
export function findPlans(message, now = new Date()) {
  if (inCrisis(message)) return [];
  const text = tidy(message);
  if (NOT_ABOUT_THEM.test(text) || CALLED_OFF.test(text)) return [];
  const plans = [];
  // "am 3. Mai" is one sentence.
  for (const sentence of text.split(/(?<=[.!?…])(?<!\d\.)\s+|\n/)) {
    // Questions, quotes and "er sagte: …" state nothing.
    if (/\?|["„“”«»]|:(?!\d)/.test(sentence)) continue;
    const clauses = sentence.split(/[,;!…()]|(?<!\d)\.|\s[-–—]\s|(?<!\p{L})(?:und|aber)(?!\p{L})/u);
    for (const [at, clause] of clauses.entries()) {
      if (HEDGE.test(clauses.slice(0, at).join(' ')) || /^\s*(?:wenn|falls)(?!\p{L})/u.test(clauses[at + 1] ?? '')) continue;
      const when = takeDay(clause.replace(FILLER, ' ').replace(/\s+/g, ' '), now);
      const event = when && statement(when.text);
      if (!event || plans.some((plan) => plan.what === event.what && plan.day === when.day)) continue;
      plans.push({ what: event.what, day: when.day, ...(when.late || event.late ? { late: true } : {}) });
    }
  }
  return plans;
}

// ------------------------------------------------------------------ keeping

const samePlan = (a, b) => a.what === b.what && a.day === b.day;

export function addPlans(plans, found, now = new Date()) {
  let list = plans.slice();
  for (const plan of found) {
    if (list.some((known) => samePlan(known, plan))) continue;
    // The same thing named again for another day before it happened: it moved.
    list = list.filter((known) => known.what !== plan.what || known.asked || daysSince(known.day, now) >= 0);
    list.push({ ...plan });
  }
  return list.filter((plan) => daysSince(plan.day, now) <= KEEP_DAYS).slice(-MAX_PLANS);
}

// "Die Prüfung wurde verschoben": nothing to ask about any more.
export function cancelPlans(plans, message) {
  const text = tidy(message);
  if (!CALLED_OFF.test(text)) return plans.slice();
  return plans.filter((plan) => plan.asked || !new RegExp(`${START}\\p{L}*${plan.what.toLowerCase()}`, 'u').test(text));
}

function isDue(plan, now) {
  const age = daysSince(plan.day, now);
  if (plan.asked || age < 0 || age > KEEP_DAYS) return false;
  if (plan.late) return age > 1 || (age === 1 && now.getHours() >= MORNING_AFTER);
  return age > 0 || now.getHours() >= ASK_FROM;
}

// The latest thing that happened and was not asked about yet.
export function duePlan(plans, now = new Date()) {
  return plans.filter((plan) => isDue(plan, now)).sort((a, b) => b.day.localeCompare(a.day))[0] ?? null;
}

export const markAsked = (plans, plan) => plans.map((each) => (samePlan(each, plan) ? { ...each, asked: true } : each));

// ------------------------------------------------------------------ what she says

export function question(plan, now = new Date()) {
  const event = eventOf(plan.what);
  if (!event) return 'Na, wie ist es gelaufen?';
  const { what, gender, ask } = event;
  const female = gender === 'f';
  const your = `${female || gender === 'pl' ? 'deine' : 'dein'} ${what}`;
  const the = `${female ? 'die' : gender === 'n' ? 'das' : 'der'} ${what}`;
  if (ask === 'went') return `Wie ${gender === 'pl' ? 'sind' : 'ist'} ${your} gelaufen?`;
  if (ask === 'the') return `Wie war ${the}?`;
  if (ask === 'doctor') return `Wie war’s ${female ? 'bei der' : 'beim'} ${what}?`;
  if (ask === 'health') return `Wie geht es dir nach deiner ${what}?`;
  if (ask === 'funeral') return `Wie geht es dir nach der ${what}?`;
  if (ask === 'done') return `Hat mit deiner ${what} alles geklappt?`;
  // A journey may still be going on.
  if (ask === 'holiday') return `Und dein ${what} – wie war’s, oder bist du noch mittendrin?`;
  if (ask === 'trip') return `Und deine ${what} – wie war’s, oder bist du noch unterwegs?`;
  return `Wie ${gender === 'pl' ? 'waren' : 'war'} ${your}?`;
}

// Seen on the lock screen: nothing personal, nothing that pulls at anyone.
const CHECK_IN = 'Wenn du magst: Zeit für eine kurze Notiz, wie der Tag war.';

// When the daily message is due next, or null if there is nothing to ask about.
export function nextCheckIn(plans, now = new Date(), { hour = 18 } = {}) {
  const times = plans.flatMap((plan) => {
    // From today or the day of the plan, whichever is later.
    const first = Math.max(0, daysSince(plan.day, now));
    for (let after = first; after <= KEEP_DAYS; after++) {
      const at = dateOf(plan.day, after, hour);
      if (at > now && isDue(plan, at)) return [at.getTime()];
    }
    return [];
  });
  return times.length ? { at: Math.min(...times), text: CHECK_IN } : null;
}

export const FRIEND_RULES = (name) => [
  `${name ? `Du heißt ${name} und bist` : 'Du bist'} mit der Person befreundet: warm, ehrlich, neugierig auf ihr Leben.`,
  'Freu dich, wenn sie Zeit mit anderen Menschen verbringt.',
  'Du bist eine KI. Gib dich nie als Mensch aus.',
  'Mach nie ein schlechtes Gewissen und bitte nie zu bleiben. Ein Abschied ist völlig okay.',
  'Ihr seid befreundet, kein Liebespaar.',
].join('\n');
