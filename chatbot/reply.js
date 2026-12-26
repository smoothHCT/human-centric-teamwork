// Reads what the model writes: besides the words there are tags for its mood,
// for gestures, for things to remember and for a web search. None of them is
// ever shown or read aloud.

import { GESTURE_TAGS } from './hands.js';

const MOODS = 'neutral|happy|surprised|sad|thinking';
const TAG = new RegExp(
  String.raw`\[merke:\s*([^\][]*)(?:\]|$)\s*`
  + String.raw`|\[(${MOODS})\]\s*`
  + String.raw`|\[(?:geste:\s*)?(${Object.keys(GESTURE_TAGS).join('|')})\]\s*`,
  'gi',
);
// A tag that is still being written.
const HALF_TAG = /\[[a-zäöü]{0,11}(:\s*[a-zäöü]{0,11})?$/i;

/**
 * Returns { text, mood, query, facts, marks }. marks are the gestures with
 * their place in the text: [{ at, name }]. A reply that begins with [suche]
 * asks for a web search instead of answering.
 */
export function readReply(raw) {
  let text = '';
  let mood;
  const facts = [];
  let marks = [];
  let end = 0;
  for (const match of raw.matchAll(TAG)) {
    text += raw.slice(end, match.index);
    end = match.index + match[0].length;
    const [, fact, feeling, gesture] = match;
    if (fact !== undefined) facts.push(fact.trim());
    else if (feeling) mood = feeling.toLowerCase();
    else marks.push({ at: text.trimStart().length, name: GESTURE_TAGS[gesture.toLowerCase()] });
  }
  text = (text + raw.slice(end)).replace(HALF_TAG, '').trim();

  const [before, ...after] = text.split(/\[suche\]/i);
  if (!after.length) {
    marks = marks.map(({ at, name }) => ({ at: Math.min(at, text.length), name }));
    return { text, mood, query: '', facts, marks };
  }
  // A tag later in an answer is a slip of the model: drop it and what follows.
  if (before.trim()) return { text: before.trimEnd(), mood, query: '', facts, marks: [] };
  return { text: '', mood, query: after[0].trim().split('\n')[0].slice(0, 200), facts: [], marks: [] };
}

// Things the small model should never miss, read straight from the message.
const PATTERNS = [
  [/(?<!\p{L})(?:ich heiße|ich heisse|mein name ist|nenn mich)\s+(?:(?:übrigens|eigentlich|auch|ja|nämlich|einfach|bitte)\s+)*([\p{L}-]{2,})/iu, (name) => `Heißt ${name}`],
  // (Places of two words: "Bad Homburg", "Sankt Augustin".)
  [/(?<!\p{L})ich wohne in\s+(?:(?:der Nähe von|einem Dorf bei)\s+)?((?:(?:Bad|Sankt|St\.|Neu|Groß|Klein)\s+)?[\p{L}-]{3,}(?:\s+(?:am|an der)\s+\p{Lu}[\p{L}-]+)?)/iu, (place) => `Wohnt in ${place}`],
  [/(?<!\p{L})ich bin (?:stark |leicht )?allergisch (?:gegen|auf)\s+([\p{L}-]{3,}(?: und [\p{L}-]{3,})?)/iu, (what) => `Allergisch gegen ${what}`],
];
const NOT_A_VALUE = /^(dich|euch|sie|ihn|es|so|nicht|ja|der|die|das|den|dem|ein\w*|mein\w*|wie|auch|jetzt)$/i;

// The words of a note that only say what kind of thing follows.
const LABELS = /^(heißt|heisst|name\p{L}*|vorname|wohnt|wohnort|wohnen|lebt|allergisch|allergie\p{L}*|gegen|arbeitet|beruf|ist|hat|mag|liebt|spielt|möchte|will|ziel|der|die|das|den|dem|ein\p{L}*|und|als|von|mit|bei|seit|für|in|im|am|an|zu|er|sie|es|gern\p{L}*)$/iu;

// Is anything the note says to be found in the message? The model likes to
// write down again what it was told about the person.
function fromMessage(note, message) {
  const words = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const said = words(message);
  // Beginnings are compared, so that "Gitarren" still counts for "Gitarre".
  return words(note).some((word) => !LABELS.test(word) && said.some((other) => other.startsWith(word.slice(0, 4))));
}

const capital = (word) => word[0].toUpperCase() + word.slice(1);

/**
 * What the person told about themselves in this message, to be remembered.
 * noted are the model's own notes. It sometimes notes things nobody said, so
 * they only count if the message says something about the person, not in a
 * question and not about just today.
 */
export function newFacts(message, noted = []) {
  const statements = message
    .split(/(?<=[.!?…])\s+|\n/)
    .filter((sentence) => !/\?\s*$/.test(sentence))
    .join(' ');
  if (!/(?<!\p{L})(ich|mein\p{L}*|wir|unser\p{L}*|i|my|i'm)(?!\p{L})/iu.test(statements)) return [];
  // Moods and how a day went are not for keeping.
  if (/(?<!\p{L})(heute|gerade|momentan|müde|traurig|gestresst|anstrengend\p{L}*|(?:mein|der|ein) (?:\p{L}+ )?tag)(?!\p{L})/iu.test(statements)) return [];
  const facts = noted.filter((fact) => fact && !/^(keine?|nichts)(?!\p{L})/iu.test(fact)
    && fromMessage(fact, statements));
  for (const [pattern, note] of PATTERNS) {
    const value = statements.match(pattern)?.[1];
    if (!value || NOT_A_VALUE.test(value)) continue;
    if (!facts.some((fact) => fact.toLowerCase().includes(value.toLowerCase()))) facts.push(note(capital(value)));
  }
  return facts;
}
