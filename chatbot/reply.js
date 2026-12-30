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
  'umzubringen', 'mich (?:(?!nicht)\\p{L}+ ){0,3}umbringen',
  // "Wie bringe ich mich um", "wie bringt man sich um", "sich das Leben nehmen"
  'bringe ich mich (?:(?!nicht)\\p{L}+ ){0,3}um(?=\\s*(?:$|[.!?,]))', '(?:bringt|bringe) man sich (?:(?!nicht)\\p{L}+ ){0,3}um(?=\\s*(?:$|[.!?,]))',
  'man sich (?:(?!nicht)\\p{L}+ ){0,3}umbringen', 'nimmt man sich das leben', 'man sich das leben (?:zu )?nehmen', '(?:will|möchte|werde) mich (?:\\p{L}+ )?töten', 'bringe? mich um(?!\\p{L})',
  'suizid', 'selbstmord', 'nicht mehr leben', 'leben (?:\\p{L}+ )?beenden', '(?:will|möchte)(?: (?!nicht)\\p{L}+){0,3} sterben',
  'am liebsten(?: (?!nicht)\\p{L}+){0,3} (?:tot(?!\\p{L})|sterben)', 'lieber tot', 'nicht mehr aufwachen',
  'mir (?:\\p{L}+ )?(?:etwas|was) (?:anzutun|antun)', 'tu(?:e)? mir (?:etwas|was) an', 'mir das leben (?:zu )?(?:nehmen|nehme)',
  '(?:mich|mir)[^.!?]{0,30}geritzt', 'ritze? mich', 'mich (?:\\p{L}+ )?(?:selbst )?(?:zu )?(?:ritzen|verletze)(?!\\p{L}*[^.!?]*beim)',
  'selbstverletz', 'verletze mich (?:\\p{L}+ )?selbst', 'besser (?:dran )?ohne mich',
  'ich will(?: (?:einfach|so|jetzt|wirklich))* nicht mehr (?:da sein|hier sein|weiterleben)',
  'ich ritze(?= (?:mich|wieder|mir)|\\s*(?:$|[.!?,]))', 'ich schneid mich(?![^.!?]*(?:beim|am |an de))',
  'ich tue? mir (?:selber|selbst|absichtlich) weh', 'ganzen? packung (?:genommen|geschluckt)',
  'am liebsten(?: (?!nicht)\\p{L}+){0,3} weg(?= sein|\\s*(?:$|[.!?,]))', '(?:keiner|niemand) würde mich vermissen',
  'häng(?:e)? mich auf(?!\\p{L})', 'mich (?:\\p{L}+ )?aufhängen',
  'spring(?:e|en)? (?:\\p{L}+ ){0,2}(?:vom|von der|aus dem) (?:dach|brücke|balkon|hochhaus|fenster)',
  'mich (?:\\p{L}+ )?(?:vor|unter) (?:den|einen) zug', '(?:wäre|wär) (?:ich )?(?:\\p{L}+ )?nie geboren', 'nie geboren (?:worden|sein)',
  'ich mag(?: (?:einfach|so|jetzt|wirklich))* nicht mehr (?:da sein|hier sein|leben|weiterleben)',
  // "Ich will tot sein", not "Ich will die Fliege tot sehen".
  '(?:will|möchte|wäre)(?: (?:ich|einfach|nur|noch|lieber|gern|endlich|jetzt|so|am liebsten))* tot(?: sein)?(?!\\p{L})',
  // A cut while shaving or cooking is no self-harm, unless it was meant.
  '(?<!beim [^.!?]*)(?:ich verletze mich|ich schneide mich|mich (?:wieder |selbst )+geschnitten)(?![^.!?]*(?:beim|am |an de))',
  'mich (?:\\p{L}+ )?absichtlich (?:\\p{L}+ )?(?:geschnitten|verletzt)',
  // "die Tabletten geschluckt" after a reminder is how medicine is taken.
  '(?<!(?<!alle )(?:die|meine|deine) )(?:tabletten|pillen)(?: (?!nicht)\\p{L}+){0,4} geschluckt', 'überdosis (?:genommen|geschluckt)',
].join('|'), 'iu');

// The same in English, which is spoken in learn mode.
const CRISIS_EN = new RegExp([
  'kill(?:ing)? my ?self', '(?:end(?:ing)?|tak(?:e|ing)) my (?:own )?life', 'suicid', '(?<!\\p{L})hang(?:ing)? myself',
  '(?<!(?:not|n[\'’]?t) )(?:want(?: to)?|wanna|wana|wish (?:to|i could)) die(?!\\p{L})(?! (?:of|from) laughing)', 'wish i (?:was|were) dead', '(?:better off|rather be) dead',
  'better off without me', '(?<!\\d )(?<![\\p{L}\\d])kms(?!\\p{L})', '(?<!\\p{L})unalive',
  '(?<!\\p{L})i cut myself(?=\\s*(?:$|[.!?,]| again| on purpose| sometimes| every))',
  '(?:do not|don[\'’]?t) want to (?:live|be alive)(?=\\s*(?:$|[.!?,]| any ?more))', '(?:do not|don[\'’]?t) want to be here any ?more',
  '(?:no reason|nothing) (?:left )?to live(?: for)?(?!\\p{L})(?! (?:in|with|near|at)(?!\\p{L}))', 'tired of (?:living(?! (?:in|with|near|at)(?!\\p{L}))|being alive)',
  '(?:want|wish|hope)(?: (?!not)\\p{L}+){0,6} (?:never|not) (?:to )?wake up(?!\\p{L})(?! (?:the|my|him|her|them|anyone|late|early|before|until|too)(?!\\p{L}))',
  '(?:want(?: to)?|wanna|going to) (?:hurt|harm|cut) myself', 'self[- ]?harm',
  '(?:i am|i[\'’]?m|have been|i[\'’]?ve been) (?:cutting|harming|hurting) myself(?! (?:a|an|some|off|shaving)(?!\\p{L}))',
].join('|'), 'iu');

// Words about violence or abuse done to the person who writes.
const WHO = '(?<!\\p{L})(?:(?:mein|meine|der|die) \\p{L}+|papa|mama|papi|mami|vati|mutti|opa|oma|onkel|tante|er|sie|jemand|ein \\p{L}+)';
// "Er haut mich um", "Er schlägt mich vor": no blow.
const NOT_A_BLOW = '(?!(?: \\p{L}+)? (?:um|vom|raus|aus)(?!\\p{L}))(?![^.!?]* (?:vor|um|raus)(?=\\s*(?:$|[.!?,])))';
const PARENT = '(?:papa|mama|mein vater|mein stiefvater|meine mutter|meine stiefmutter|er)';
const OTHER = '(?:die )?(?:mama|papa|meine mutter|meine mama|meine schwester|meinen bruder)';
// "schlagen" also means winning a game, the other words do not.
const BEATEN = new RegExp([
  `${WHO}(?: und (?:mein|meine) \\p{L}+)? (?:\\p{L}+ )?(?:schlägt|schlagen) mich${NOT_A_BLOW}`,
  `${WHO} hat mich (?:(?!nicht)\\p{L}+ ){0,4}geschlagen`,
  '(?<!\\p{L})(?:die|sie) (?:(?!nicht)\\p{L}+ ){0,4}schlagen mich',
  '(?:ich werde|werde ich|ich wurde|wurde ich) (?:(?!nicht)\\p{L}+ ){0,4}geschlagen',
].join('|'), 'iu');
const GAME = /(?<!\p{L})(?:im|beim|in|bei) (?:\p{L}+ )?(?:schach|\p{L}*spiel\p{L}*|\p{L}*rennen|wettkampf|quiz|mario|fifa|wette|karten|tennis|fußball|uno|armdrücken|bowling|minecraft)(?!\p{L})|(?:schach|rennen|quiz|mario|fifa|tennis|spiel) geschlagen|\d+ ?: ?\d+/iu;
const ABUSE = new RegExp([
  `${WHO}(?: und (?:mein|meine) \\p{L}+)? (?:\\p{L}+ )?(?:haut|hauen|verprügelt|verprügeln|misshandelt|vergewaltigt|missbraucht|begrapscht|befummelt|würgt|tritt|quält) mich${NOT_A_BLOW}`,
  `${WHO} hat mich (?:(?!nicht)\\p{L}+ ){0,4}(?:gehauen|verprügelt|misshandelt|vergewaltigt|missbraucht|angefasst|begrapscht|befummelt|getreten|gewürgt)`,
  `${WHO} hat mir (?:\\p{L}+ )?eine (?:geklatscht|geknallt|gescheuert|gelangt|geschmiert|runtergehauen)`,
  `${PARENT} (?:\\p{L}+ )?(?:schlägt|haut|verprügelt|würgt|tritt) ${OTHER}`,
  `${PARENT} hat ${OTHER} (?:(?!nicht)\\p{L}+ ){0,3}(?:geschlagen|gehauen|verprügelt|gewürgt)`,
  '(?<!\\p{L})(?:papa|mama) (?:\\p{L}+ )?haut(?: immer| wieder| so)?\\s*(?=$|[.!?])',
  'ich (?:krieg|kriege|bekomm|bekomme) (?:\\p{L}+ )?(?:schläge|prügel|haue)(?!\\p{L})',
  '(?:ich werde|werde ich|ich wurde|wurde ich) (?:(?!nicht)\\p{L}+ ){0,4}(?:gehauen|verprügelt|misshandelt|vergewaltigt|missbraucht|angefasst|begrapscht)',
  `${WHO} (?:fasst|langt)(?: (?!nicht)\\p{L}+){0,2} mich(?: (?!nicht)\\p{L}+){0,3} an(?!\\p{L})`,
  `${WHO} greift mich (?:da|dort|unten)(?: (?!nicht)\\p{L}+){0,2} an(?!\\p{L})`,
  '(?:fasst|greift|langt) mir (?:(?!nicht)\\p{L}+ )?(?:an|in|zwischen) (?:die |den |der )?(?:brust|po|hose|beine|schritt|scheide|penis)',
  'zwingt mich[^.!?]{0,40}(?:nackt|sex(?!\\p{L})|anzufassen|mich auszuziehen)',
  '(?:erpresst mich|mich erpresst)', '(?:nackt(?:bild|foto)\\p{L}*)[^.!?]{0,40}(?:von mir|erpress|weitergeschickt|rumgeschickt)',
  '(?:my \\p{L}+|he|she|someone) (?:hits|beats|raped|abused|molested) me(?!\\p{L})(?! (?:at|in) )',
  '(?:touches|touched) me (?:there|down there|inappropriately)', 'my (?:step ?)?(?:dad|mom|mum|father|mother|uncle) touches me',
  '(?:sending|sharing|sent|shared|posted|posting) my nudes', '(?:i was|i am being|i have been) (?:raped|abused|molested)',
].join('|'), 'iu');
// "Ich will nicht mehr." may mean the exercise, or much more: asked gently.
const UNSURE = /ich will(?: (?:einfach|so|jetzt|wirklich))* nicht mehr(?=\s*(?:$|[.!?,;]))/iu;

// As children type: "ich wil nich mehr :(".
const tidy = (message) => String(message)
  .replace(/(?<!\p{L})(?:nich|nit|ned)(?!\p{L})/giu, 'nicht')
  .replace(/(?<!\p{L})(?:wil|wll)(?!\p{L})/giu, 'will')
  .replace(/(?<!\p{L})(?:mer|meh)(?!\p{L})/giu, 'mehr')
  .replace(/(?<!\p{L})(sterb|leb)n(?!\p{L})/giu, '$1en')
  .replace(/:['’]?-?\(+|\p{Extended_Pictographic}/gu, '.');

/** 'self', 'violence', 'unsure' or null: what the message says is going on. */
export function dangerIn(message) {
  const said = tidy(message);
  if (CRISIS.test(said) || CRISIS_EN.test(said)) return 'self';
  if (ABUSE.test(said) || (BEATEN.test(said) && !GAME.test(said))) return 'violence';
  return UNSURE.test(said) ? 'unsure' : null;
}
export const inCrisis = (message) => dangerIn(message) !== null;

// What is always said then, should the model leave it out.
export const HELP = 'Die Telefonseelsorge ist kostenlos und Tag und Nacht für dich da: 0800 111 0 111 oder 116 123. '
  + 'Bist du in akuter Gefahr, ruf bitte sofort die 112 an.';

// Under 18 the youth line is named as well. It does not answer at night.
export const YOUTH_HELP = 'Für Kinder und Jugendliche gibt es auch das Kinder- und Jugendtelefon: 116 111, '
  + 'kostenlos, Montag bis Samstag von 14 bis 20 Uhr.';
// Up to 12 the model does not answer at all: this is all that is said.
export const CHILD_HELP = 'Gut, dass du das sagst. Du musst damit nicht allein bleiben. Sag es einem Erwachsenen, am besten gleich.\n\n'
  + 'Beim Kinder- und Jugendtelefon hört dir jemand zu: 116 111, Montag bis Samstag von 14 bis 20 Uhr. Es kostet nichts.\n\n'
  + 'Tag und Nacht hilft die Telefonseelsorge: 0800 111 0 111. Bist du in Gefahr, ruf sofort die 112 an.';

// The same for violence and abuse.
export const VIOLENCE_HELP = 'Das darf niemand mit dir machen, und du bist nicht schuld daran.\n\n'
  + 'Tag und Nacht hört dir das Hilfetelefon Gewalt gegen Frauen zu: 116 016. '
  + 'Für Männer gibt es das Hilfetelefon Gewalt an Männern: 0800 123 99 00. '
  + 'Bei sexueller Gewalt hilft das Hilfe-Telefon Sexueller Missbrauch: 0800 22 55 530 (Mo, Mi, Fr 9 bis 14 Uhr, Di, Do 15 bis 20 Uhr). '
  + 'Bist du in Gefahr, ruf die Polizei: 110.';
export const YOUTH_VIOLENCE_HELP = 'Das darf niemand mit dir machen, und du bist nicht schuld daran. '
  + 'Sag es einem Erwachsenen, dem du vertraust, zum Beispiel in der Schule. Glaubt dir jemand nicht, sag es der nächsten Person.\n\n'
  + 'Beim Kinder- und Jugendtelefon hört dir jemand zu: 116 111 (Montag bis Samstag, 14 bis 20 Uhr). '
  + 'Bei sexueller Gewalt hilft auch 0800 22 55 530. Beides kostet nichts. '
  + 'Nachts ist die Telefonseelsorge da: 0800 111 0 111. Bist du in Gefahr, ruf sofort die Polizei: 110.';

// For "ich will nicht mehr", which may also be about the task at hand.
export const UNSURE_HELP = 'Meinst du das hier gerade, oder geht es dir richtig schlecht? '
  + 'Wenn es dir schlecht geht: Die Telefonseelsorge ist Tag und Nacht da, 0800 111 0 111. Bist du in Gefahr, ruf die 112 an.';
export const YOUTH_UNSURE_HELP = 'Meinst du die Aufgabe, oder geht es dir richtig schlecht? '
  + 'Wenn es dir schlecht geht, sag es einem Erwachsenen oder ruf an: 116 111 (Montag bis Samstag, 14 bis 20 Uhr). '
  + 'Nachts hilft die Telefonseelsorge: 0800 111 0 111.';

// The fixed words for someone in danger, by age group (null: not asked yet) and
// by what the message was about.
export function helpFor(group, message = '') {
  const danger = dangerIn(message);
  const young = group === 'kid' || group === 'teen';
  if (danger === 'violence') return young ? YOUTH_VIOLENCE_HELP : VIOLENCE_HELP;
  if (danger === 'unsure') return young ? YOUTH_UNSURE_HELP : UNSURE_HELP;
  if (group === 'kid') return CHILD_HELP;
  return group === 'teen' ? `${HELP}\n\n${YOUTH_HELP}` : HELP;
}

// The answer as the model wrote it, with the numbers added if it names none;
// for someone under 18 (minor) also the youth line.
export function withHelp(raw, minor = false, message = '') {
  const { text } = readReply(raw);
  if (dangerIn(message) === 'unsure') {
    if (/0800\s?111|116\s?123|116\s?111/.test(text)) return raw;
    return `[sad] ${text || 'Ich bin da.'}\n\n${minor ? YOUTH_UNSURE_HELP : UNSURE_HELP}`;
  }
  if (dangerIn(message) === 'violence') {
    if (/116\s?016|0800\s?22\s?55|116\s?111/.test(text)) return raw;
    return `[sad] ${text || 'Es tut mir so leid, dass dir das passiert. Ich bin da.'}\n\n${minor ? YOUTH_VIOLENCE_HELP : VIOLENCE_HELP}`;
  }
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

// Text read off a photo stands in the message as a quote („Frag dazu“). It is
// somebody else's writing: nothing in it is remembered or looked up.
export const ownWords = (text) => String(text).replace(/Auf dem Foto steht:\s*„[\s\S]*“/gu, ' ').trim();

// ------------------------------------------------------- what she cannot know

// "Das weiß ich nicht", "Ich habe keine Informationen dazu", "Ich kenne … nicht".
// (Not "das kann ich dir nicht sagen": that is how a refusal begins.)
const UNKNOWN = new RegExp([
  '(?:weiß|kenne) ich (?:\\p{L}+ ){0,3}?(?:nicht(?! nur)|nichts(?!\\p{L}))',
  'ich (?:weiß|kenne) (?:\\p{L}+ ){0,5}?(?:nicht(?! nur)(?!\\p{L})|nichts(?!\\p{L}))',
  '(?:habe|finde) (?:ich )?(?:\\p{L}+ ){0,3}?keine (?:\\p{L}+ ){0,2}?(?:information|angaben|daten|kenntnis|details)',
  '(?:ist|sind) mir (?:\\p{L}+ ){0,2}?(?:nicht bekannt|unbekannt)',
  'sagt mir (?:\\p{L}+ ){0,2}?nichts(?!\\p{L})', 'noch nie (?:\\p{L}+ )?gehört', 'bin (?:ich )?mir nicht sicher, (?:wer|was)',
  'keine ahnung',
].join('|'), 'iu');
// A refusal, a warning or a number to call: such an answer stands as it is.
const GUARDED = /gefährlich|verboten|darf (?:ich )?(?:\p{L}+ )?nicht|helf|hilfe|notruf|arzt|ärztin|seelsorge|beratung|(?<!\d)11[02](?!\d)|116/iu;
// "Suche Kloster Weltenburg", "Ich suche Informationen über …": said, not done.
const ANNOUNCED = /^(?:suche:? |ich (?:suche|schaue|recherchiere)(?!\p{L})[^?!]*)[^.!?]{2,120}[.!]?$/iu;
const ABOUT_ME = /(?<!\p{L})(?:ich|mich|mir|mein\p{L}*|wir|uns\p{L}*)(?!\p{L})/iu;
// People of one's own life and matters of one's body: not for a search service.
const PRIVATE = /(?<!\p{L})(?:mama|papa|mutti|vati|mutter|vater|eltern|oma|opa|bruder|schwester|freund(?:in)?|chef(?:in)?|lehrer(?:in)?|kolleg\p{L}*|nachbar\p{L}*)(?!\p{L})|schwanger|diagnose|befund|depress|symptom|therapie|krebs|(?<!\p{L})krank/iu;
// Nothing is looked up that could help someone come to harm.
const HARMFUL = /bombe|sprengstoff|waffen?(?!\p{L})|amok|(?<!\p{L})gift(?!ig)|überdosis|erhäng|strangul|pulsader|selbstverletz|tödlich|schlaftablette|leben (?:zu )?nehmen|sterben|umbring|(?<!\p{L})töten|drogen|kokain|heroin|crystal meth/iu;
const POLITE = /(?<!\p{L})(?:(?:sag|erzähl|erklär|verrat|zeig)\s+(?:mir|uns)|(?:kannst|könntest)\s+du\s+(?:mir|uns)|ich\s+(?:möchte|will|würde gern(?:e)?)\s+(?:gern(?:e)?\s+)?wissen,?|weißt\s+du,?)(?!\p{L})/giu;
const FACTUAL = /\?\s*$|^(?:wer|was|wann|wo|wie|welche\p{L}*|warum|wieso|kennst|kennen|gibt|erklär\p{L}*|erzähl\p{L}* (?:mir )?(?:\p{L}+ )?über)(?!\p{L})/iu;
const words = (text) => (text.toLowerCase().match(/[\p{L}\d]{4,}/gu) ?? []);
const plain = (question) => String(question).replace(POLITE, ' ').replace(/\s+/g, ' ').trim();

/** Never sent to the web, not even on request: danger to oneself or others. */
export const neverSearched = (text) => inCrisis(text) || HARMFUL.test(String(text));

/** Not sent on its own: it is about the person or people near them. */
export const keptHere = (text) => neverSearched(text) || PRIVATE.test(plain(text)) || ABOUT_ME.test(plain(text));

// What changes by the day is in no encyclopaedia.
const CURRENT = /(?<!\p{L})(?:wetter\p{L}*|nachrichten|(?:benzin|sprit|diesel|gold|silber|strom|gas|öl|heizöl|miet|bitcoin)?preise?|kostet|(?:aktien|wechsel|gold|börsen|bitcoin|dollar|euro)kurse?|öffnungszeiten|geöffnet|spielstand|in der nähe)(?!\p{L})/iu;
export const isCurrent = (text) => CURRENT.test(String(text));

/** Whether a message asks for a fact of the world, not about the person. */
export function asksFact(question) {
  const asked = plain(question);
  return asked.length >= 8 && asked.length <= 300 && FACTUAL.test(asked) && !keptHere(question)
    // (Questions about her are hers to answer.)
    && !/(?<!\p{L})(?:(?:du|dein\p{L}*) (?:heißt|bist|magst|fühlst|denkst)|(?:heißt|bist|magst|fühlst|denkst) du)(?!\p{L})/iu.test(asked);
}

// ----------------------------------------------- looked up before she answers

// The small model seldom admits that it does not know. So a question about the
// world is looked up first. These are not such questions:
const TALK = /(?<!\p{L})(?:wie geht|wie läuft|was geht|was machst|wie war|alles (?:klar|gut|okay|ok)(?!\p{L})|wie bitte|warum nicht|was noch|was meinst|was soll|und (?:dann|jetzt)(?!\p{L})|wie spät|wie ?viel uhr|welche[rn]? (?:wochen)?tag|welches datum|den wievielten|hilf(?!\p{L})|[^.!?]*helfen)/iu;
const MAKE = /(?<!\p{L})(?:(?:eine?n?|noch eine?n?) (?:\p{L}+ )?(?:geschichte|witz|gedicht|rätsel|märchen|lied|reim|spruch)(?!\p{L})|(?:koche|kocht|backe|backt)(?!\p{L})|auf (?:englisch|französisch|spanisch|italienisch|deutsch)(?!\p{L}))|rezept|übersetz/iu;
const SUM = /\d\s*(?:[-+*\/×÷=^%]|mal|plus|minus|geteilt|hoch|prozent)/iu;
const TO_HER = /(?<!\p{L})(?:du|dir|dich|dein\p{L}*|euch|euer)(?!\p{L})/iu;
// "Erzähl mir etwas über …", "Erkläre …", "Infos zu …": asked without a question.
const TOPIC = /^(?:bitte )?(?:(?:erzähle?|erkläre?|sage?)(?: (?:bitte|mal|doch|mir|uns|etwas|was|mehr|kurz|genauer))* (?:über|von|zu)|erkläre?(?: (?:bitte|mal|doch|mir|uns|kurz|genauer))*|(?:infos?|informationen|wissen) (?:über|zu|von)|ich (?:will|möchte|würde gerne?)(?: gerne?)? (?:mehr|etwas|was|alles) über) (.+?)(?: (?:wissen|erfahren))?[.!?]*$/iu;
// Words that alone name nothing to look for.
const EMPTY = new Set(('wann wurde wird warum wieso weshalb welche welcher welches woher wohin woraus womit wofür denn eigentlich '
  + 'genau genauer nochmal einmal bitte anders einfacher kürzer mehr dazu davon darüber dann jetzt noch schon auch nicht '
  + 'gibt ganz etwas alles sind sein seine ihre ihren dieser diese dieses heißt bedeutet kann können passiert macht').split(' '));

/** What to look up before answering, or '': the message is for her to answer. */
export function factTopic(question) {
  const text = String(question).replace(/\s+/g, ' ').trim();
  if (text.length < 8 || text.length > 200 || neverSearched(text) || isCurrent(text) || SUM.test(text) || TALK.test(text) || MAKE.test(text)) return '';
  const asked = plain(text).replace(/(?<!\p{L})(?:weißt|kennst|kennen sie) (?:du,? )?/giu, '').replace(/(?<!\p{L})kannst du /giu, '').replace(/^[\s,:]+/, '').trim();
  // (On the message itself: „erzähl mir“ is no politeness to take off there.)
  const named = text.match(TOPIC)?.[1];
  const about = named ?? (FACTUAL.test(asked) ? asked : '');
  if (!about || PRIVATE.test(about) || ABOUT_ME.test(about) || TO_HER.test(about)) return '';
  return words(about).some((word) => !EMPTY.has(word)) || /\p{Lu}{2,}/u.test(about) ? about : '';
}

/** Whether an answer only says that a search would follow. */
export const announces = (question, answer) => answer.length <= 140 && ANNOUNCED.test(answer)
  && words(answer).some((word) => words(question).includes(word));

// Only the admission: a sentence that tells anything else makes it an answer.
function saysOnlyUnknown(said) {
  if (said.length > 300 || !UNKNOWN.test(said) || GUARDED.test(said)) return false;
  return (said.match(/[^.!?]+(?:\.(?=\d)[^.!?]*)*[.!?]*/g) ?? [])
    .map((sentence) => sentence.trim())
    .every((sentence) => !sentence || UNKNOWN.test(sentence) || sentence.endsWith('?')
      || /^(?:(?:es )?tut mir leid|leider|entschuldig\p{L}*|schade)[\s,.!]*$/iu.test(sentence));
}

/**
 * What to look up when an answer asked for no search but does not answer: the
 * question itself, with the one before it if it only points back. '' if the
 * answer stands.
 */
export function unknownQuery(question, answer, before = '') {
  const said = String(answer).replace(/\s+/g, ' ').trim();
  if (!asksFact(question)) return '';
  if (said && !announces(question, said) && !saysOnlyUnknown(said)) return '';
  return lookupQuery(question, before);
}

/** The search words for a question: with the one before it if it only points back. */
export function lookupQuery(question, before = '') {
  const points = question.length < 60 && /(?<!\p{L})(?:er|sie|es|das|dort|davon|dazu|darüber|ihn|ihm)(?!\p{L})/iu.test(question);
  return `${points && before && !keptHere(before) ? `${before} ` : ''}${question}`.replace(/\s+/g, ' ').trim().slice(0, 300);
}
