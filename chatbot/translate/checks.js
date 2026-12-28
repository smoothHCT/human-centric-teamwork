// Checks on a translation that need no model: did the numbers, times and amounts
// arrive, and which dates are in a German text. They warn, they never change a
// text; "Zahlen gleich" means only that the figures match.
import { LANGUAGES } from './languages.js';

// ---------------------------------------------------------------------- digits

const DIGIT = /\p{Nd}/u;
const zeros = new Map();
/** Every script's digits as 0–9, and the Arabic separators as , and . */
function latin(text) {
  return String(text ?? '')
    .replace(/(?![0-9])\p{Nd}/gu, (char) => {
      const code = char.codePointAt(0);
      // The ten digits of a script sit in a row; runs of rows come in tens.
      let zero = zeros.get(code);
      if (zero === undefined) {
        zero = code;
        while (DIGIT.test(String.fromCodePoint(zero - 1))) zero -= 1;
        zeros.set(code, zero);
      }
      return String((code - zero) % 10);
    })
    .replace(/(\d)\u066B(?=\d)/g, '$1.') // Arabic decimal sign
    .replace(/(\d)\u066C(?=\d)/g, '$1,') // Arabic thousands sign
    .replace(/(\d)\uFF1A(?=\d)/g, '$1:')
    .replace(/(\d)\uFF0C(?=\d)/g, '$1,')
    .replace(/(\d)\uFF0E(?=\d)/g, '$1.');
}

// ----------------------------------------------------------------- month names

let months = null; // lower-case name → 1…12, for every language that has them
function monthNames() {
  if (months) return months;
  months = new Map();
  const add = (name, month) => {
    const word = name?.toLowerCase().replace(/\.$/, '');
    if (word && word.length > 2 && !/\d/.test(word) && !months.has(word)) months.set(word, month);
  };
  for (const code of Object.keys(LANGUAGES)) {
    if (!Intl.DateTimeFormat.supportedLocalesOf(code).length) continue;
    for (const width of ['long', 'short']) {
      const alone = new Intl.DateTimeFormat(code, { month: width, timeZone: 'UTC', calendar: 'gregory' });
      const inDate = new Intl.DateTimeFormat(code, { day: 'numeric', month: width, timeZone: 'UTC', calendar: 'gregory' });
      for (let m = 0; m < 12; m += 1) {
        const date = new Date(Date.UTC(2027, m, 15));
        add(alone.format(date), m + 1);
        add(inDate.formatToParts(date).find((part) => part.type === 'month')?.value, m + 1);
      }
    }
  }
  [['jänner', 1], ['feber', 2], ['mär', 3], ['mrz', 3], ['sept', 9], ['setiembre', 9]].forEach(([name, m]) => add(name, m));
  return months;
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let datePatterns = null;
function monthDates() {
  if (datePatterns) return datePatterns;
  const names = [...monthNames().keys()].sort((a, b) => b.length - a.length).map(escape).join('|');
  const day = '(?<![\\d.,:])(\\d{1,2})(?:\\.|º|°|st|nd|rd|th|er|-го|-е)?';
  const link = '[\\s\\u00A0]*(?:de |of |di |d\')?';
  const year = '(?:\\.?,?[\\s\\u00A0]*(?:de |del )?((?:19|20)\\d\\d)(?!\\d))?';
  datePatterns = {
    dayFirst: new RegExp(`${day}${link}(?<!\\p{L})(${names})(?!\\p{L})${year}`, 'giu'),
    monthFirst: new RegExp(`(?<!\\p{L})(${names})\\.?[\\s\\u00A0]+(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?![\\d\\p{L}]|[.,:]\\d)(?:,?[\\s\\u00A0]+((?:19|20)\\d\\d)(?!\\d))?`, 'giu'),
  };
  return datePatterns;
}

// ---------------------------------------------------------------- number words

let words = null; // lower-case word → value
function numberWords() {
  if (words) return words;
  words = new Map();
  const add = (value, list) => list.split('|').forEach((word) => {
    if (!words.has(word)) words.set(word, new Set());
    words.get(word).add(value);
  });
  const row = (from, step, line) => line.split(' ').forEach((list, i) => add(from + i * step, list));
  // German, with "einundzwanzig" and friends put together.
  const units = 'ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun'.split('|');
  row(0, 1, 'null eins|ein|eine|einen|einem|einer zwei|zwo drei vier fünf sechs sieben acht neun zehn elf zwölf|zwoelf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn');
  const tens = 'zwanzig dreißig vierzig fünfzig sechzig siebzig achtzig neunzig';
  row(20, 10, tens);
  tens.split(' ').forEach((ten, t) => units.forEach((unit, u) => add((t + 2) * 10 + u + 1, `${unit}und${ten}`)));
  add(100, 'hundert|einhundert'); add(1000, 'tausend|eintausend');
  // English; "twenty-one" is read as one word.
  row(0, 1, 'zero one|a|an two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen');
  const tensEn = 'twenty thirty forty fifty sixty seventy eighty ninety';
  row(20, 10, tensEn);
  tensEn.split(' ').forEach((ten, t) => 'one two three four five six seven eight nine'.split(' ')
    .forEach((unit, u) => add((t + 2) * 10 + u + 1, `${ten}-${unit}`)));
  add(100, 'hundred'); add(1000, 'thousand');
  // Spanish; "treinta y uno" is one word here too (see countWords).
  row(0, 1, 'cero uno|un|una dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno|veintiún|veintiuna veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve');
  const tensEs = 'treinta cuarenta cincuenta sesenta setenta ochenta noventa';
  row(30, 10, tensEs);
  tensEs.split(' ').forEach((ten, t) => 'uno dos tres cuatro cinco seis siete ocho nueve'.split(' ')
    .forEach((unit, u) => add((t + 3) * 10 + u + 1, `${ten} y ${unit}`)));
  add(100, 'cien|ciento'); add(1000, 'mil');
  // French, Italian, Portuguese, Dutch up to twelve.
  row(1, 1, 'un|une deux trois quatre cinq six sept huit neuf dix onze douze');
  row(1, 1, 'uno|una due tre quattro cinque sei sette otto nove dieci undici dodici');
  row(1, 1, 'um|uma dois|duas três quatro cinco seis sete oito nove dez onze doze');
  row(1, 1, 'een twee drie vier vijf zes zeven acht negen tien elf twaalf');
  // "die 2. Mahnung" → "the second reminder": ordinals up to ten.
  const ordinals = [
    'first second third fourth fifth sixth seventh eighth ninth tenth',
    'primer|primero|primera segundo|segunda tercer|tercero|tercera cuarto|cuarta quinto|quinta sexto|sexta séptimo|séptima octavo|octava noveno|novena décimo|décima',
    'erste|ersten|erster|erstes zweite|zweiten|zweiter|zweites dritte|dritten|dritter|drittes vierte|vierten|vierter|viertes fünfte|fünften|fünfter|fünftes sechste|sechsten|sechster|sechstes siebte|siebten|siebter|siebtes achte|achten|achter|achtes neunte|neunten|neunter|neuntes zehnte|zehnten|zehnter|zehntes',
    'premier|première deuxième|second|seconde troisième quatrième cinquième sixième septième huitième neuvième dixième',
  ];
  ordinals.forEach((line) => row(1, 1, line));
  // Chinese and Japanese, up to 99.
  const han = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  for (let n = 1; n < 100; n += 1) {
    const ten = Math.floor(n / 10);
    add(n, `${ten > 1 ? han[ten] : ''}${ten ? '十' : ''}${han[n % 10]}`);
  }
  add(2, '两'); add(0, '零');
  return words;
}

/** How often each value is written out in `text`: value → count. */
function countWords(text) {
  const found = new Map();
  const add = (value) => found.set(value, (found.get(value) ?? 0) + 1);
  const table = numberWords();
  let rest = text.toLowerCase();
  rest = rest.replace(/(?<!\p{L})(treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa) y (\p{L}+)/gu, (all) => {
    if (!table.has(all)) return all;
    table.get(all).forEach(add);
    return ' ';
  });
  for (const word of rest.match(/[\p{Script=Han}]+|\p{L}+(?:-\p{L}+)*/gu) ?? []) {
    const values = table.get(word) ?? (/\p{Script=Han}/u.test(word) ? null : undefined);
    if (values) values.forEach(add);
    else if (values === null) {
      for (const run of word.match(/[零一二两三四五六七八九十]+/gu) ?? []) table.get(run)?.forEach(add);
    } else word.split('-').forEach((part) => table.get(part)?.forEach(add));
  }
  return found;
}

// Times said in words: "halb drei" is 2:30. → Set of "h:mm" on a 12-hour clock.
function wordTimes(text) {
  const times = new Set();
  const table = numberWords();
  const lower = text.toLowerCase();
  const rules = [
    [/(?<!\p{L})halb (\p{L}+)/gu, -1, 30], [/viertel nach (\p{L}+)/gu, 0, 15], [/viertel vor (\p{L}+)/gu, -1, 45],
    [/half past (\p{L}+)/gu, 0, 30], [/quarter past (\p{L}+)/gu, 0, 15], [/quarter to (\p{L}+)/gu, -1, 45],
    [/(\p{L}+) y media(?!\p{L})/gu, 0, 30], [/(\p{L}+) y cuarto(?!\p{L})/gu, 0, 15], [/(\p{L}+) menos cuarto/gu, -1, 45],
  ];
  for (const [pattern, shift, minute] of rules) {
    for (const match of lower.matchAll(pattern)) {
      for (const hour of table.get(match[1]) ?? []) times.add(`${(hour + shift + 12) % 12}:${minute}`);
    }
  }
  if (/(?<!\p{L})(noon|midday|mittag|mittags|mediodía|midi|mezzogiorno)(?!\p{L})/u.test(lower)) times.add('0:0');
  if (/(?<!\p{L})(midnight|mitternacht|medianoche|minuit)(?!\p{L})/u.test(lower)) times.add('0:0');
  return times;
}

// ---------------------------------------------------------------------- tokens

const PM = /^\s*(p\.\s?m\.|pm(?!\p{L})|de la tarde|de la noche|in the afternoon|in the evening|at night|nachmittags|abends)/iu;
const AM = /^\s*(a\.\s?m\.|am(?= *(?:[.,;:!?)]|$))|de la mañana|de la madrugada|in the morning|morgens|vormittags|früh(?!\p{L}))/iu;
// "am" is also German for "on the"; English "8 am on Monday" is told apart by what follows.
const AM_EN = /^\s?am(?=\s+(?:on|to|and|until|till|or|in|the|tomorrow|today)(?!\p{L}))/iu;
const SCALES = [
  [/^\s?(tausend|thousand|mil(?![\p{L}])|tsd\.?)(?!\p{L})/iu, 1e3],
  [/^\s?(millionen|million|millones|millón|millions|milioni|mio\.?)(?!\p{L})/iu, 1e6],
  [/^\s?(milliarden|milliarde|billion|billions|mrd\.?|mil millones|milliards?)(?!\p{L})/iu, 1e9],
];

const toValue = (raw) => {
  let text = raw.replace(/[\s\u00A0\u202F\u2009'’]/g, '');
  const dots = text.split('.').length - 1;
  const commas = text.split(',').length - 1;
  if (dots && commas) {
    const decimal = text.lastIndexOf('.') > text.lastIndexOf(',') ? '.' : ',';
    text = text.split(decimal === '.' ? ',' : '.').join('').replace(decimal, '.');
  } else if (dots || commas) {
    const sep = dots ? '.' : ',';
    const parts = text.split(sep);
    // One separator with three digits behind it groups thousands: 1.000 = 1,000.
    const grouping = parts.length > 2 || (parts[1].length === 3 && parts[0] !== '0');
    text = parts.join(grouping ? '' : '.');
  }
  return String(Number(text));
};

const hourOf = (hour, after) => {
  if (hour <= 12 && PM.test(after)) return (hour % 12) + 12;
  if (hour <= 12 && (AM.test(after) || AM_EN.test(after))) return hour % 12;
  return hour;
};

/**
 * The figures of one text: times, dates and numbers, each {show, at, …}.
 */
function figures(original) {
  let text = latin(original)
    .replace(/(\p{L}*m)[23](?![\p{L}\p{N}])/gu, '$1 ') // m2, km3
    .replace(/(\d)(?:,-|,–|\.-)(?!\d)/g, '$1');
  const found = [];
  // Takes a match out of the text, so that nothing is read twice.
  const blank = (start, length) => {
    text = text.slice(0, start) + '\u0001'.repeat(length) + text.slice(start + length);
  };
  const take = (pattern, read) => {
    for (const match of [...text.matchAll(pattern)]) {
      const items = read(match, text.slice(match.index + match[0].length));
      if (!items) continue;
      found.push(...items.map((item) => ({ ...item, at: match.index })));
      blank(match.index, match[0].length);
    }
  };
  const date = (day, month, year, show, { numeric = false, slash = false } = {}) => {
    const items = [{ kind: 'day', value: String(day), month, show, slash }];
    items.push({ kind: 'month', value: String(month), show: numeric ? show : null, virtual: !numeric, day, slash });
    if (year) {
      const full = year.length === 2 ? `20${year}` : year;
      items.push({ kind: 'year', value: String(Number(full)), short: year.length === 2 ? String(Number(year)) : null, show });
    }
    return items;
  };

  const { dayFirst, monthFirst } = monthDates();
  take(dayFirst, (m) => (Number(m[1]) <= 31 ? date(Number(m[1]), monthNames().get(m[2].toLowerCase()), m[3], m[0].trim()) : null));
  take(monthFirst, (m) => (Number(m[2]) <= 31 ? date(Number(m[2]), monthNames().get(m[1].toLowerCase()), m[3], m[0].trim()) : null));
  // Chinese, Japanese, Korean: 5月14日
  take(/(?:(\d{4})\s?[年년]\s?)?(\d{1,2})\s?[月월]\s?(\d{1,2})\s?[日号일]/g, (m) => date(Number(m[3]), Number(m[2]), m[1], m[0]));
  take(/(?<![\d.])(\d{4})-(\d\d)-(\d\d)(?![\d])/g, (m) => date(Number(m[3]), Number(m[2]), m[1], m[0], { numeric: true }));
  take(/(?<![\d.,/])(\d{1,2})([./])(\d{1,2})\2(\d{4}|\d\d)(?![\d/]|\.\d)/g, (m) => {
    let [day, month] = [Number(m[1]), Number(m[3])];
    if (month > 12 && m[2] === '/') [day, month] = [month, day];
    return day >= 1 && day <= 31 && month >= 1 && month <= 12 ? date(day, month, m[4], m[0], { numeric: true, slash: m[2] === '/' }) : null;
  });
  // "14.05." but not "um 14.05 Uhr" and not a price.
  take(/(?<![\d.,])(\d{1,2})\.(\d{1,2})\.(?![\d]|\s?(?:Uhr|€))/g, (m) => {
    const [day, month] = [Number(m[1]), Number(m[2])];
    return day >= 1 && day <= 31 && month >= 1 && month <= 12 ? date(day, month, null, m[0], { numeric: true }) : null;
  });

  // Times with minutes: 10:30, 10h30, 10 h 30, and 10.30 Uhr.
  const time = (hour, minute, after, show) => [{ kind: 'time', hour: hourOf(hour, after), minute, show, marked: PM.test(after) || AM.test(after) || AM_EN.test(after) }];
  take(/(?<![\d:.,])([01]?\d|2[0-4])(?::|\s?h\s?|\s?시\s?|\s?[时点時]\s?)([0-5]\d)(?![\d:])/g, (m, after) => time(Number(m[1]), Number(m[2]), after, m[0]));
  take(/(?<![\d:.,])([01]?\d|2[0-4])\.([0-5]\d)(?=\s?(?:Uhr|h(?!\p{L})|a\.\s?m|p\.\s?m|am(?!\p{L})|pm(?!\p{L})))/giu, (m, after) => time(Number(m[1]), Number(m[2]), after, m[0]));
  // Whole hours: 14 Uhr, 2 p.m., 14 h, 8点
  take(/(?<![\d:.,])([01]?\d|2[0-4])(?=\s?(?:Uhr(?!\p{L})|o'clock|h(?![\p{L}\d])|[时点時시]|a\.\s?m\.|p\.\s?m\.|[ap]m(?!\p{L})|de la (?:tarde|noche|mañana)))/giu, (m, after) => {
    // "8 am Montag" is German, not eight in the morning.
    if (/^\s?am(?!\p{L})/iu.test(after) && !AM.test(after) && !AM_EN.test(after)) return null;
    return time(Number(m[1]), 0, after, m[0]);
  });

  take(/\d{1,3}(?:[\u00A0\u202F\u2009 '’]\d{3})+(?![\d])(?:[.,]\d+)?|\d+(?:[.,'’]\d+)*/g, (m, after) => {
    const value = toValue(m[0]);
    const scale = SCALES.find(([pattern]) => pattern.test(after));
    const asTime = m[0].match(/^([01]?\d|2[0-3])[.,]([0-5]\d)$/);
    return [{ kind: 'number', value, show: m[0], scaled: scale ? String(Math.round(Number(value) * scale[1] * 100) / 100) : null, asTime: asTime && `${Number(asTime[1])}:${Number(asTime[2])}` }];
  });
  return found.sort((a, b) => a.at - b.at);
}

// ------------------------------------------------------------------ comparison

/** Is figure `a` of one text the same as `b` of the other? */
function same(a, b) {
  if (a.kind === 'time' || b.kind === 'time') {
    const [time, other] = a.kind === 'time' ? [a, b] : [b, a];
    if (other.kind === 'time') {
      if (time.minute !== other.minute) return false;
      if (time.hour % 24 === other.hour % 24) return true;
      return false;
    }
    if (other.kind === 'number') {
      if (other.asTime === `${time.hour}:${time.minute}`) return true;
      return time.minute === 0 && other.value === String(time.hour);
    }
    return false;
  }
  if (a.kind === 'month' || b.kind === 'month') {
    const [month, other] = a.kind === 'month' ? [a, b] : [b, a];
    return (other.kind === 'month' || other.kind === 'number') && other.value === month.value;
  }
  if (a.scaled && b.scaled) return a.scaled === b.scaled;
  return a.value === b.value || a.scaled === b.value || b.scaled === a.value
    || a.short === b.value || b.short === a.value;
}

// Dates where the same day has another month: 14. Mai → 14 de junio. A date
// written with a slash may be month/day, so both orders count.
function otherMonth(source, target) {
  const dates = (list) => list.filter((f) => f.kind === 'month').map((f) => ({ day: f.day, month: Number(f.value), slash: f.slash }));
  const theirs = dates(target);
  const wrong = [];
  for (const mine of dates(source)) {
    const sameDay = theirs.filter((other) => other.day === mine.day || ((other.slash || mine.slash) && other.month === mine.day && other.day === mine.month));
    if (sameDay.length && !sameDay.some((other) => other.month === mine.month || other.slash || mine.slash)) {
      wrong.push({ mine, theirs: sameDay[0] });
    }
  }
  return wrong;
}

// Leaves out what the other text says in words.
function unexplained(rest, otherText) {
  if (!rest.length) return rest;
  const written = countWords(otherText);
  const times = wordTimes(otherText);
  // The words of the text, to find a month named without a day.
  const named = rest.some((figure) => figure.kind === 'month')
    && new Set((otherText.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []).map((word) => monthNames().get(word)));
  const use = (value) => {
    const count = written.get(Number(value)) ?? 0;
    if (count) written.set(Number(value), count - 1);
    return count > 0;
  };
  return rest.filter((figure) => {
    if (figure.kind === 'time') {
      if (times.has(`${figure.hour % 12}:${figure.minute}`)) return false;
      return !(figure.minute === 0 && (use(figure.hour) || use(figure.hour % 12 || 12)));
    }
    if (figure.kind === 'month') return !named.has(Number(figure.value));
    return !(use(figure.value) || (figure.scaled && use(figure.scaled)));
  });
}

/**
 * Compares the figures of a text and its translation.
 * → {has, ok, missing, extra}: the figures as written.
 */
export function numbers(source, target) {
  const mine = figures(source);
  const theirs = figures(target);
  const left = [...theirs];
  const unmatched = [];
  // Exact kinds first, so that a time does not take a plain number's partner.
  const later = [];
  for (const figure of mine) {
    const at = left.findIndex((other) => other.kind === figure.kind && same(figure, other));
    if (at >= 0) left.splice(at, 1);
    else later.push(figure);
  }
  for (const figure of later) {
    const at = left.findIndex((other) => same(figure, other));
    if (at >= 0) left.splice(at, 1);
    else unmatched.push(figure);
  }
  const real = (list) => list.filter((figure) => !figure.virtual);
  const missing = unexplained(real(unmatched), String(target ?? '')).map((figure) => figure.show);
  const extra = unexplained(real(left), String(source ?? '')).map((figure) => figure.show);
  for (const { mine: a, theirs: b } of otherMonth(mine, theirs)) {
    const show = (list, date) => list.find((f) => f.kind === 'day' && f.value === String(date.day))?.show;
    missing.push(show(mine, a));
    extra.push(show(theirs, b));
  }
  return {
    has: real(mine).length + real(theirs).length > 0,
    ok: !missing.length && !extra.length,
    missing: [...new Set(missing)],
    extra: [...new Set(extra)],
  };
}

// ----------------------------------------------------------------------- dates

const GERMAN = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const SHORT = { jan: 1, jän: 1, jänner: 1, feb: 2, feber: 2, febr: 2, mär: 3, mrz: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, okt: 10, nov: 11, dez: 12 };
const monthOf = (name) => GERMAN.indexOf(name.toLowerCase()) + 1 || SHORT[name.toLowerCase()] || 0;
// The dot belongs to a short form only; after "Juni" it ends the sentence.
const MONTH = `(?:(?:${GERMAN.join('|')})(?!\\p{L})|(?:${Object.keys(SHORT).join('|')})(?!\\p{L})\\.?)`;

const ORDINALS = new Map();
['erst', 'zweit', 'dritt', 'viert', 'fünft', 'sechst', 'siebt', 'acht', 'neunt', 'zehnt', 'elft', 'zwölft', 'dreizehnt', 'vierzehnt', 'fünfzehnt', 'sechzehnt', 'siebzehnt', 'achtzehnt', 'neunzehnt', 'zwanzigst']
  .forEach((stem, i) => ORDINALS.set(stem, i + 1));
['ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun'].forEach((unit, i) => ORDINALS.set(`${unit}undzwanzigst`, 21 + i));
ORDINALS.set('dreißigst', 30).set('einunddreißigst', 31).set('siebent', 7);

const DAY = `(?:(?<![\\d.,:])\\d{1,2}(?:\\.|(?=\\s))|(?<!\\p{L})(?:${[...ORDINALS.keys()].sort((a, b) => b.length - a.length).join('|')})e[rnms]?(?!\\p{L}))`;
const dayOf = (text) => (/\d/.test(text) ? parseInt(text, 10) : ORDINALS.get(text.toLowerCase().replace(/e[rnms]?$/, '')));

function findDates(text) {
  const found = [];
  const add = (match, day, month, year) => found.push({ start: match.index, end: match.index + match[0].length, day, month, year });
  // "vom 1. bis 5. Juni": both days.
  for (const m of text.matchAll(new RegExp(`(${DAY})\\s*(?:bis(?: zum)?|–|-|und)\\s*(?=${DAY}\\s*(${MONTH})(?:\\s*((?:19|20)\\d\\d))?)`, 'giu'))) {
    add(m, dayOf(m[1]), monthOf(m[2].replace(/\.$/, '')), m[3]);
  }
  for (const m of text.matchAll(new RegExp(`(${DAY})\\s*(${MONTH})(?:\\s*((?:19|20)\\d\\d)(?!\\d))?`, 'giu'))) {
    add(m, dayOf(m[1]), monthOf(m[2].replace(/\.$/, '')), m[3]);
  }
  for (const m of text.matchAll(/(?<![\d.,])(\d{4})-(\d\d)-(\d\d)(?!\d)/g)) add(m, Number(m[3]), Number(m[2]), m[1]);
  for (const m of text.matchAll(/(?<![\d.,/])(\d{1,2})[./]\s?(\d{1,2})[./](\d{4}|\d\d)(?![\d/]|\.\d)/g)) add(m, Number(m[1]), Number(m[2]), m[3]);
  for (const m of text.matchAll(/(?<![\d.,])(\d{1,2})\.(\s?)(\d{1,2})\.(?!\d|\s?(?:Uhr|€))/g)) {
    const before = text.slice(0, m.index);
    // Not a section number; with a space only where a date is announced.
    if (/(§|Nr\.|Punkt|Ziffer|Kapitel|Abschnitt|Absatz|Version)\s*$/i.test(before)) continue;
    if (m[2] && !/(?<!\p{L})(am|bis|zum|den|ab|vom|seit|der)\s*$/iu.test(before)) continue;
    add(m, Number(m[1]), Number(m[3]));
  }
  return found.sort((a, b) => a.start - b.start);
}

const HOUR = '([01]?\\d|2[0-3])';
const TIME = new RegExp([
  `(?<![\\d.,:])${HOUR}(?:[:.]([0-5]\\d))?\\s*(?:Uhr)?\\s*(?:bis|–|-)\\s*(?:[01]?\\d|2[0-4])(?:[:.][0-5]\\d)?\\s*Uhr`, // a span: its start
  `(?<![\\d.,:])${HOUR}(?:[:.]([0-5]\\d))?\\s*Uhr(?:\\s*([0-5]\\d)(?![\\d.]))?`,
  `(?<![\\d.,:])${HOUR}:([0-5]\\d)(?![\\d:])`,
].join('|'), 'i');

function timeIn(text) {
  const m = text.match(TIME);
  if (!m) return null;
  const hour = m[1] ?? m[3] ?? m[6];
  const minute = m[2] ?? m[4] ?? m[5] ?? m[7] ?? '00';
  return { time: `${hour.padStart(2, '0')}:${minute}`, index: m.index };
}

// Where the sentence ends; the dot of "14. Mai" or "Nr. 3" does not count.
const BREAK = /[\n!?;]|(?<=\p{L}{3})\.(?=\s+\p{Lu})|(?<=Uhr)\./gu;

const pad = (n) => String(n).padStart(2, '0');
const exists = (y, m, d) => { const date = new Date(y, m - 1, d); return date.getMonth() === m - 1 && date.getDate() === d; };

/**
 * The dates and deadlines of a German text that are today or later.
 * → [{label: '14. Mai', iso: '2027-05-14', time: '10:30' | null}]
 */
export function dates(germanText, now = new Date()) {
  const text = latin(germanText);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const found = findDates(text);
  const result = [];
  const breaks = [...text.matchAll(BREAK)].map((m) => m.index);
  found.forEach((date, i) => {
    const { day, month } = date;
    if (!(month >= 1 && month <= 12 && day >= 1 && day <= 31)) return;
    let year = date.year ? Number(date.year.length === 2 ? `20${date.year}` : date.year) : null;
    if (year) {
      if (!exists(year, month, day) || new Date(year, month - 1, day) < today) return;
    } else {
      // The next time this day comes; 29. Februar may take some years.
      year = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => today.getFullYear() + n)
        .find((y) => exists(y, month, day) && new Date(y, month - 1, day) >= today);
      if (!year) return;
    }
    // Its time: behind it in the same sentence, else just before it.
    const next = found.find((other) => other.start >= date.end);
    const stop = breaks.find((at) => at >= date.end) ?? text.length;
    const after = text.slice(date.end, Math.min(stop, next?.start ?? text.length, date.end + 60));
    const start = breaks.filter((at) => at < date.start).pop() ?? -1;
    const before = text.slice(Math.max(start + 1, found[i - 1]?.end ?? 0, date.start - 30), date.start);
    const time = timeIn(after)?.time
      ?? (/(Uhr|:\d\d)[^\d]{0,15}$/.test(before) ? timeIn(before)?.time : null)
      ?? null;
    const label = `${day}. ${GERMAN[month - 1][0].toUpperCase()}${GERMAN[month - 1].slice(1)}${date.year ? ` ${year}` : ''}`;
    const iso = `${year}-${pad(month)}-${pad(day)}`;
    const known = result.find((other) => other.iso === iso);
    if (!known) result.push({ label, iso, time });
    else if (!known.time) known.time = time;
  });
  return result;
}
