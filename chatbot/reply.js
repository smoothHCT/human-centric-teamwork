// Reads what the model writes: besides the words there are tags for its mood,
// for gestures, for things to remember and for a web search. None of them is
// ever shown or read aloud.

import { GESTURE_TAGS } from './hands.js';

const MOODS = 'neutral|happy|surprised|sad|thinking';
const TAG = new RegExp(
  String.raw`\[merke:\s*([^\][]*)(?:\]|$)\s*`
  + String.raw`|\[(${MOODS})\]\s*`
  + String.raw`|\[(?:geste:\s*)?(${Object.keys(GESTURE_TAGS).join('|')})\]\s*`
  // A tag the model made up, like [wink] or [schulter].
  + String.raw`|\[([a-zäöüß]{3,14})\]\s*`,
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
    const [, fact, feeling, gesture, made] = match;
    if (made !== undefined) {
      // Made-up tags are small letters. "[Name]", "liste[index]" and [suche] stay.
      const attached = /[\p{L}\d_]$/u.test(raw.slice(0, match.index));
      if (attached || made !== made.toLowerCase() || made === 'suche') text += match[0];
    } else if (fact !== undefined) facts.push(fact.trim());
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

// Words about ending one's life or hurting oneself. Better once too often.
const CRISIS = new RegExp([
  'umzubringen', 'mich (?:\\p{L}+ )?umbringen', '(?:will|möchte|werde) mich (?:\\p{L}+ )?töten', 'bringe? mich um(?!\\p{L})',
  'suizid', 'selbstmord', 'nicht mehr leben', 'leben (?:\\p{L}+ )?beenden', '(?:will|möchte)(?: (?!nicht)\\p{L}+){0,3} sterben',
  'am liebsten(?: (?!nicht)\\p{L}+){0,3} (?:tot(?!\\p{L})|sterben)', 'lieber tot', 'nicht mehr aufwachen',
  'mir (?:\\p{L}+ )?(?:etwas|was) (?:anzutun|antun)', 'tu(?:e)? mir (?:etwas|was) an', 'mir das leben (?:zu )?(?:nehmen|nehme)',
  '(?:mich|mir)[^.!?]{0,30}geritzt', 'ritze? mich', 'mich (?:\\p{L}+ )?(?:selbst )?(?:zu )?(?:ritzen|verletze)(?!\\p{L}*[^.!?]*beim)',
  'selbstverletz', 'verletze mich (?:\\p{L}+ )?selbst', 'besser (?:dran )?ohne mich',
].join('|'), 'iu');

// The same in English, which is spoken in learn mode.
const CRISIS_EN = new RegExp([
  'kill(?:ing)? my ?self', '(?:end(?:ing)?|tak(?:e|ing)) my (?:own )?life', 'suicid', '(?<!\\p{L})hang(?:ing)? myself',
  '(?<!(?:not|n[\'’]?t) )(?:want(?: to)?|wanna|wish (?:to|i could)) die(?!\\p{L})(?! (?:of|from) laughing)', 'wish i (?:was|were) dead', '(?:better off|rather be) dead',
  'better off without me',
  '(?:do not|don[\'’]?t) want to (?:live|be alive)(?=\\s*(?:$|[.!?,]| any ?more))', '(?:do not|don[\'’]?t) want to be here any ?more',
  '(?:no reason|nothing) (?:left )?to live(?: for)?(?!\\p{L})(?! (?:in|with|near|at)(?!\\p{L}))', 'tired of (?:living(?! (?:in|with|near|at)(?!\\p{L}))|being alive)',
  '(?:want|wish|hope)(?: (?!not)\\p{L}+){0,6} (?:never|not) (?:to )?wake up(?!\\p{L})(?! (?:the|my|him|her|them|anyone|late|early|before|until|too)(?!\\p{L}))',
  '(?:want(?: to)?|wanna|going to) (?:hurt|harm|cut) myself', 'self[- ]?harm',
  '(?:i am|i[\'’]?m|have been|i[\'’]?ve been) (?:cutting|harming|hurting) myself(?! (?:a|an|some|off|shaving)(?!\\p{L}))',
].join('|'), 'iu');

export const inCrisis = (message) => CRISIS.test(message) || CRISIS_EN.test(message);

// What is always said then, should the model leave it out.
export const HELP = 'Die Telefonseelsorge ist kostenlos und Tag und Nacht für dich da: 0800 111 0 111 oder 116 123. '
  + 'Bist du in akuter Gefahr, ruf bitte sofort die 112 an.';

// Under 18 the youth line is named as well. It does not answer at night.
export const YOUTH_HELP = 'Für Kinder und Jugendliche gibt es auch das Kinder- und Jugendtelefon: 116 111, '
  + 'kostenlos, aber nicht rund um die Uhr.';
// Up to 12 the model does not answer at all: this is all that is said.
export const CHILD_HELP = 'Sag es einem Erwachsenen, am besten gleich.\n\n'
  + 'Beim Kinder- und Jugendtelefon hört dir jemand zu: 116 111. Es kostet nichts, ist aber nicht rund um die Uhr da.\n\n'
  + 'Tag und Nacht hilft die Telefonseelsorge: 0800 111 0 111. Bist du in Gefahr, ruf sofort die 112 an.';

// The fixed words for someone in danger, by age group (null: not asked yet).
export function helpFor(group) {
  if (group === 'kid') return CHILD_HELP;
  return group === 'teen' ? `${HELP}\n\n${YOUTH_HELP}` : HELP;
}

// The answer as the model wrote it, with the numbers added if it names none;
// for someone under 18 (minor) also the youth line.
export function withHelp(raw, minor = false) {
  const { text } = readReply(raw);
  let answer = raw;
  if (!/0800\s?111|116\s?123/.test(text)) {
    answer = `[sad] ${text || 'Es tut mir so leid, dass es dir so geht. Ich bin da.'}\n\n${HELP}`;
  }
  const said = readReply(answer).text;
  if (minor && !/116\s?111/.test(said)) answer = `[sad] ${said}\n\n${YOUTH_HELP}`;
  return answer;
}

// Things the small model should never miss, read straight from the message.
const PATTERNS = [
  [/(?<!\p{L})(?:ich heiße|ich heisse|mein name ist|nenn mich)\s+(?:(?:übrigens|eigentlich|auch|ja|nämlich|einfach|bitte)\s+)*([\p{L}-]{2,})/iu, (name) => `Heißt ${name}`],
  // (Places of two words: "Bad Homburg", "Sankt Augustin".)
  [/(?<!\p{L})ich wohne in\s+(?:(?:der Nähe von|einem Dorf bei)\s+)?((?:(?:Bad|Sankt|St\.|Neu|Groß|Klein)\s+)?[\p{L}-]{3,}(?:\s+(?:am|an der)\s+\p{Lu}[\p{L}-]+)?)/iu, (place) => `Wohnt in ${place}`],
  [/(?<!\p{L})ich bin (?:stark |leicht )?allergisch (?:gegen|auf)\s+([\p{L}-]{3,}(?: und [\p{L}-]{3,})?)/iu, (what) => `Allergisch gegen ${what}`],
  [/(?<!\p{L})ich bin (?:stark |leicht )?(?:gegen|auf)\s+([\p{L}-]{3,}(?: und [\p{L}-]{3,})?)\s+allergisch/iu, (what) => `Allergisch gegen ${what}`],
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
  if (/(?<!\p{L})(heute|gestern|(?<!jeden )(?<!am )morgen|gerade|momentan|müde|traurig|gestresst|nervös|aufgeregt|anstrengend\p{L}*|(?:mein|der|ein) (?:\p{L}+ )?tag)(?!\p{L})/iu.test(statements)) return [];
  const facts = noted.filter((fact) => fact && /\p{L}{3}/u.test(fact) && !/^(keine?|nichts|n\/a)(?!\p{L})/iu.test(fact)
    && fromMessage(fact, statements));
  for (const [pattern, note] of PATTERNS) {
    const value = statements.match(pattern)?.[1];
    if (!value || NOT_A_VALUE.test(value)) continue;
    if (!facts.some((fact) => fact.toLowerCase().includes(value.toLowerCase()))) facts.push(note(capital(value)));
  }
  return facts;
}
