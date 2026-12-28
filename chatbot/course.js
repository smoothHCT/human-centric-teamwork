// The learning path without the screen: which scenes an age group gets, the tap
// exercises, learn days and the gentle streak, points and the hint to stop.
// The rules come from docs/lernen-paedagogik.md. Nothing here touches the page
// or the storage.

import { LEVELS, SCENES, nextScene } from './learn.js';

// ----------------------------------------------------------------- age groups

export const ageGroup = (group) => (group === 'kid' || group === 'teen' ? group : 'adult');

export const levelsFor = (group) => (group === 'kid' ? ['A1'] : LEVELS);
export const levelFor = (group, level) => (levelsFor(group).includes(level) ? level : 'A1');
export const scenesFor = (group) => SCENES.filter((each) => levelsFor(group).includes(each.level));

export const nextStation = (lessons, group) => nextScene(lessons.done, levelFor(group, lessons.level));

// Sentences from a scene the group does not get are not asked for either.
export function cardsFor(cards, group) {
  const own = new Set(scenesFor(group).flatMap((each) => each.phrases.map(({ en }) => en)));
  const other = new Set(SCENES.flatMap((each) => each.phrases.map(({ en }) => en)).filter((en) => !own.has(en)));
  return cards.filter(({ en }) => !other.has(en));
}

// ------------------------------------------------------------ goals and praise

// Per scene its goal, and per sentence what was done by saying it.
const STATIONS = {
  cafe: ['Im Café bestellen',
    'um einen Kaffee gebeten', 'nach Kuchen gefragt', 'nach dem Preis gefragt', 'etwas überreicht und dich bedankt'],
  neighbour: ['Dich vorstellen',
    'deinen Namen gesagt', 'jemanden freundlich begrüßt', 'erzählt, wo du wohnst', 'erzählt, was du magst'],
  clothes: ['Kleidung anprobieren',
    'gesagt, was du suchst', 'nach der Größe gefragt', 'gefragt, ob du etwas anprobieren kannst', 'gesagt, dass du es nimmst'],
  way: ['Nach dem Weg fragen',
    'nach dem Bahnhof gefragt', 'gefragt, ob es weit ist', 'nach der Richtung gefragt', 'dich bedankt'],
  bus: ['Eine Fahrkarte kaufen',
    'gesagt, wohin du willst', 'nach dem Fahrpreis gefragt', 'nach der Ankunft gefragt', 'dich verabschiedet'],
  hotel: ['Im Hotel einchecken',
    'deine Buchung genannt', 'deinen Namen genannt', 'nach dem Frühstück gefragt', 'nach dem WLAN gefragt'],
  doctor: ['Sagen, was dir wehtut',
    'gesagt, was dir wehtut', 'gesagt, seit wann', 'gesagt, dass du müde bist', 'gefragt, was du tun sollst'],
  weekend: ['Vom Wochenende erzählen',
    'gesagt, wie dein Wochenende war', 'von einem Besuch erzählt', 'von einem Spaziergang erzählt', 'zurückgefragt'],
  return: ['Etwas zurückgeben',
    'gesagt, dass du etwas zurückgeben möchtest', 'gesagt, dass etwas nicht funktioniert', 'den Kassenbon gezeigt', 'nach deinem Geld gefragt'],
  plans: ['Dich verabreden',
    'gesagt, wann du Zeit hast', 'etwas vorgeschlagen', 'nach der Uhrzeit gefragt', 'dich verabschiedet'],
  interview: ['Ein Vorstellungsgespräch führen',
    'von deiner Erfahrung erzählt', 'gesagt, was du gern tust', 'gesagt, was du lernen möchtest', 'selbst eine Frage gestellt'],
  flat: ['Eine Wohnung ansehen',
    'gesagt, wie du die Wohnung findest', 'nach der Miete gefragt', 'nach den Nebenkosten gefragt', 'nach dem Einzug gefragt'],
  train: ['Nach dem verpassten Zug weiterkommen',
    'gesagt, dass du den Anschluss verpasst hast', 'nach dem nächsten Zug gefragt', 'nach der Fahrkarte gefragt', 'nach dem Gleis gefragt'],
  films: ['Über Filme reden',
    'gesagt, was du gern siehst', 'nach dem Inhalt gefragt', 'höflich widersprochen', 'etwas empfohlen'],
  noise: ['Dich freundlich beschweren',
    'dich für die Störung entschuldigt', 'das Problem genannt', 'eine Lösung vorgeschlagen', 'dich bedankt'],
};

export const goalOf = (id) => `Ziel: ${STATIONS[id][0]}`;

// The fixed sentence after a unit: only what was really done.
export function doneSentence(kind, scene, { used = [], count = 0 } = {}) {
  if (kind === 'review') return count === 1 ? 'Du hast einen Satz wiederholt.' : `Du hast ${count} Sätze wiederholt.`;
  if (kind === 'round') return `Du hast die Sätze für „${scene.title}“ geübt.`;
  const phrase = scene.phrases.findIndex(({ en }) => used.some((each) => each.en === en));
  return phrase < 0 ? `Du hast in „${scene.title}“ auf Englisch geantwortet.` : `Du hast ${STATIONS[scene.id][phrase + 1]}.`;
}

// --------------------------------------------------------------- the stations

// { seen, practised, tried, used } of one scene: the sentences were shown, a
// round was finished, the scene had enough English answers, and which of its
// sentences came in an own answer.
export function station(lessons, id) {
  const own = lessons.stations?.[id] ?? {};
  return {
    seen: own.seen === true || own.practised === true,
    practised: own.practised === true,
    tried: own.tried === true,
    used: Array.isArray(own.used) ? own.used : [],
    aided: Array.isArray(own.aided) ? own.aided : [], // said after „Hilf mir“
  };
}

export const stationLabel = ({ practised, tried }) => (tried ? 'ausprobiert' : practised ? 'geübt' : 'neu');

// The three stops of a scene on the way.
export const STEPS = ['look', 'practise', 'scene'];

// The ring around a stop: viewing fills nothing, a finished round half of it,
// the scene all of it.
export function ring({ practised, tried }, step) {
  if (step === 'scene') return tried ? 'full' : 'empty';
  return practised ? 'half' : 'empty';
}

// Where one goes on within a scene.
export const currentStep = ({ seen, practised }) => (practised ? 'scene' : seen ? 'practise' : 'look');

// Nothing is ever taken back.
export function mark(lessons, id, { seen = false, practised = false, tried = false, used = [], aided = [] } = {}) {
  const before = station(lessons, id);
  return {
    ...lessons.stations,
    [id]: {
      seen: before.seen || seen || practised,
      practised: before.practised || practised,
      tried: before.tried || tried,
      used: [...new Set([...before.used, ...used])],
      aided: [...new Set([...before.aided, ...aided])],
    },
  };
}

// ------------------------------------------------------------------ exercises

const MAX_PAIRS = 4;
// Too easy to put into a sentence and still be right.
const NOT_A_TRAP = new Set(('a an the some any i you he she it we they me my your to of in on at for and is am are was'
  + ' do does can could would will shall have has please thank thanks').split(' '));
const ALWAYS_CAPITAL = /^(I|I'm|I've|I'd|I'll|Wi-Fi|Saturday|London)$/;

export const words = (text) => String(text).replace(/[‘’´`]/g, "'")
  .replace(/[^\p{L}\p{N}'-]+/gu, ' ').trim().split(' ').filter(Boolean);
const key = (text) => words(text).join(' ').toLowerCase();
// As on a tile: small, so that the first word does not give itself away.
const tile = (word) => (ALWAYS_CAPITAL.test(word) ? word : word.toLowerCase());

// Capitals and punctuation do not count, and equal words are the same word.
export const rightOrder = (en, chosen) => key(chosen.join(' ')) === key(en);

export function shuffled(list, random = Math.random) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// One or two words from the scene's other sentences; none for children.
function traps(scene, phrase, group, random) {
  if (group === 'kid') return [];
  const own = new Set(words(phrase.en).map((word) => word.toLowerCase()));
  const others = new Map(scene.phrases.filter((each) => each !== phrase).flatMap((each) => words(each.en))
    .filter((word) => !own.has(word.toLowerCase()) && !NOT_A_TRAP.has(word.toLowerCase()))
    .map((word) => [word.toLowerCase(), tile(word)]));
  return shuffled([...others.values()], random).slice(0, words(phrase.en).length > 3 ? 2 : 1);
}

function building(scene, phrase, group, random) {
  const right = words(phrase.en).map(tile);
  let tiles = shuffled([...right, ...traps(scene, phrase, group, random)], random);
  // Never handed over already in order.
  if (rightOrder(phrase.en, tiles.slice(0, right.length))) tiles = [...tiles.slice(1), tiles[0]];
  return { type: 'build', en: phrase.en, de: phrase.de, tiles };
}

/**
 * One exercise round of a scene: look at every sentence, match up to four
 * pairs, then build the sentences. Nothing is asked that was not shown first.
 */
export function exercises(scene, group = 'adult', random = Math.random) {
  const pairs = scene.phrases.slice(0, MAX_PAIRS);
  return [
    { type: 'look', phrases: scene.phrases },
    { type: 'match', pairs, english: shuffled(pairs, random), german: shuffled(pairs, random) },
    // A sentence with a gap has no one right order.
    ...scene.phrases.filter(({ en }) => !en.includes('…')).map((phrase) => building(scene, phrase, group, random)),
  ];
}

// Up to two sentences of the round to repeat from tomorrow on: the ones that
// went wrong first, and none that is waiting already.
export function roundCards(scene, wrong, cards) {
  const known = new Set(cards.map(({ en }) => key(en)));
  return scene.phrases.filter(({ en }) => !en.includes('…') && !known.has(key(en)))
    .sort((a, b) => wrong.has(b.en) - wrong.has(a.en))
    .slice(0, 2)
    .map(({ de, en }) => ({ de, en }));
}

// ------------------------------------------------- learn days and the streak

const pad = (number) => String(number).padStart(2, '0');
// The date where the learner is.
export const localDay = (now) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const number = (day) => Date.parse(`${day}T00:00:00Z`) / 864e5;
const dayOf = (count) => new Date(count * 864e5).toISOString().slice(0, 10);

const KEPT_DAYS = 14; // enough for „this week“
const EMPTY = { days: [], total: 0, streak: 0, last: null, bridged: null, points: 0, today: null };
const logOf = (log) => ({ ...EMPTY, ...log, days: Array.isArray(log?.days) ? log.days : [] });

// One missed day is bridged by itself, at most one in seven days.
const bridge = (log, today) => {
  if (number(today) - number(log.last) !== 2) return null;
  const missed = number(today) - 1;
  return !log.bridged || missed - number(log.bridged) >= 7 ? dayOf(missed) : null;
};

function learnedOn(log, today) {
  if (log.days.includes(today)) return log;
  const next = { ...log, total: log.total + 1, days: [...log.days, today].sort().slice(-KEPT_DAYS) };
  // (The clock was set back: the streak waits for the date to catch up.)
  if (log.last && today < log.last) return next;
  const bridged = log.last ? bridge(log, today) : null;
  const goesOn = log.last && (number(today) - number(log.last) === 1 || bridged);
  return { ...next, streak: goesOn ? log.streak + 1 : 1, last: today, bridged: bridged ?? log.bridged };
}

// The streak as it stands now; the bridged day does not count.
export function streak(log, now) {
  const own = logOf(log);
  if (!own.last) return 0;
  const today = localDay(now);
  return number(today) - number(own.last) <= 1 || bridge(own, today) ? own.streak : 0;
}

// Learn days since Monday.
export function daysThisWeek(log, now) {
  const today = localDay(now);
  const monday = dayOf(number(today) - ((now.getDay() + 6) % 7));
  return logOf(log).days.filter((day) => day >= monday && day <= today).length;
}

// ------------------------------------------------------------ points and rest

export const POINTS = { round: 10, scene: 20, review: 10, physics: 10, math: 10, english: 10, chemistry: 10, biology: 10, geography: 10, history: 10, recall: 10 };
const REST_AFTER = { kid: 2, teen: 3, adult: 4 };
export const ENOUGH_ENGLISH = 3; // answers that make a scene a finished unit

const todayOf = (log, now) => (log.today?.day === localDay(now) ? log.today : { day: localDay(now), units: 0, paid: [] });

/**
 * A unit (exercise round, scene or review) is finished: it makes the day a
 * learn day and brings points, once a day per scene and kind.
 * Returns { log, points }.
 */
export function finishUnit(log, { kind, scene = '' }, now) {
  const own = logOf(log);
  const today = todayOf(own, now);
  const what = kind === 'review' ? kind : `${kind}:${scene}`;
  const points = today.paid.includes(what) ? 0 : POINTS[kind];
  return {
    points,
    log: {
      ...learnedOn(own, today.day),
      points: own.points + points,
      today: { day: today.day, units: today.units + 1, paid: points ? [...today.paid, what] : today.paid },
    },
  };
}

// „Genug für heute“: a hint, never a lock.
export const enoughToday = (log, group, now) => todayOf(logOf(log), now).units >= REST_AFTER[ageGroup(group)];

const days = (count) => (count === 1 ? '1 Tag' : `${count} Tage`);

// What the path says about learn days and points. Children get no streak.
export function standing(log, group, now) {
  const own = logOf(log);
  const lines = [];
  if (group === 'kid') {
    lines.push(`Lerntage diese Woche: ${daysThisWeek(own, now)}`);
  } else if (own.total) {
    const running = streak(own, now);
    lines.push(running ? `Serie: ${days(running)}` : 'Schön, dass du da bist.', `Lerntage gesamt: ${own.total}`);
  }
  if (own.points) lines.push(`Punkte: ${own.points}`);
  return lines;
}
