// Sources put together from the school years of /Lernen (school/*.js): a word
// search finds candidate stations for a topic, the model picks among their
// numbers, the learner confirms. A source gets what a station explains, never
// its tasks or their answers.
import { rank } from './search.js';

export const SUBJECTS = [
  ['math', 'Mathe'], ['english', 'Englisch'], ['physics', 'Physik'], ['chemistry', 'Chemie'],
  ['biology', 'Biologie'], ['geography', 'Geographie'], ['history', 'Geschichte'],
];
export const CANDIDATES = 8;

// "Photosynthese" and "Fotosynthese" are one topic.
const spelled = (text) => String(text).toLowerCase().replace(/ph/g, 'f');
const stems = (text) => spelled(text).match(/[\p{L}\p{N}]+/gu)?.filter((word) => word.length > 3 && !COMMON.has(word))
  .map((word) => (word.length > 5 ? word.slice(0, -2) : word)) ?? [];
const COMMON = new Set('rechnung rechnen aufgabe aufgaben thema lernen üben etwas alles über einer eine einen oder klasse kapitel'.split(' '));

/** The files a choice of subject and year means: [{ subject, name, year, data }]. */
export function files(school, { subject = '', year = 0 } = {}) {
  return SUBJECTS.filter(([id]) => school[id] && (!subject || id === subject))
    .flatMap(([id, name]) => school[id].filter((data) => !year || data.year === year)
      .map((data) => ({ subject: id, name, year: data.year, data })));
}

/** What a source says: the explanation and the worked example, no tasks. */
export function sourceText(station) {
  return [
    station.title,
    station.intro,
    ...(station.explain ?? []),
    station.example && `Beispiel: ${station.example.q}`,
    ...(station.example?.steps ?? []),
    station.say && `Merke: ${station.say}`,
  ].filter(Boolean).join('\n');
}

export function stationsOf(file) {
  return (file.data.chapters ?? []).flatMap((chapter) => (chapter.stations ?? []).map((station) => ({
    key: station.id,
    title: `${file.name} ${file.year} · ${station.title}`,
    chapter: chapter.title,
    say: station.say ?? '',
    text: sourceText(station),
  })));
}

/**
 * The stations that fit the topic best, by words alone, best first. A station
 * must name a word of the topic (or its beginning) in a title, or use it at
 * least twice; a title counts more.
 */
export function candidates(topic, stations, count = CANDIDATES) {
  const wanted = stems(topic);
  if (!wanted.length) return [];
  const heads = (station) => spelled(`${station.title} ${station.chapter}`);
  // (Stems are only letters and digits, so they are safe in a pattern.)
  const begins = wanted.map((word) => new RegExp(`(?<![\\p{L}\\p{N}])${word}`, 'gu'));
  const fitting = stations.filter((station) => wanted.some((word) => heads(station).includes(word))
    || begins.some((pattern) => (spelled(station.text).match(pattern)?.length ?? 0) >= 2));
  const scores = rank(spelled(topic), stations.map((station) => ({ title: heads(station), text: spelled(station.text) })));
  const score = new Map(scores.map((each) => [stations[each.i], each.score]));
  const titled = (station) => wanted.filter((word) => heads(station).includes(word)).length;
  return fitting.map((station) => ({ station, score: score.get(station) * (1 + 2 * titled(station)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, count);
}

/** Without the model: the best ones, as far as they come close to the best. */
export const byWords = (found) => found.filter((each) => each.score >= found[0].score * 0.5).slice(0, 4).map((each) => each.station);

export const CHOOSE = `Du stellst Lernstoff zusammen. Du bekommst ein Thema und eine nummerierte Liste von Lernstationen.
Wähle die Stationen, die wirklich zum Thema gehören, höchstens vier.
Antworte nur mit ihren Nummern, durch Komma getrennt, zum Beispiel: 1, 3`;

export function choosePrompt(topic, found) {
  const lines = found.map(({ station }, i) => `[${i + 1}] ${station.title} (${station.chapter}): ${station.say.slice(0, 100)}`);
  return `THEMA: ${topic.replace(/\s+/g, ' ').trim().slice(0, 100)}\n\nSTATIONEN:\n${lines.join('\n')}`;
}

/** The numbers the model chose; empty if it wrote anything else. */
export function readChoice(raw, count) {
  const text = String(raw).replace(/\[(?:neutral|happy|surprised|sad|thinking|suche)\]/gi, ' ').replace(/\*\*/g, '').trim();
  // "1, 3" | "[1] und [3]" | "Nummern: 1, 3." and nothing else.
  const list = text.replace(/^(?:die\s+)?(?:nummern?|stationen|antwort)\s*[:=]?/i, '');
  if (!/^(?:\s|\[|\]|\d{1,2}|,|;|\.|und|&)+$/i.test(list)) return [];
  return [...new Set((list.match(/\d+/g) ?? []).map(Number))].filter((n) => n >= 1 && n <= count).slice(0, 4);
}
