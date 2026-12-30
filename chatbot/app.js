import { createAvatar } from './avatar.js';
import { faceFor } from './face.js';
import { gestureFor } from './hands.js';
import { createBackend } from './backend.js';
import { createTranslator } from './translate/index.js';
import { createNotebooks } from './notebook/ui.js';
import { isCurrent, keptHere, readReply, unknownQuery, announces, neverSearched, newFacts, ownWords, factTopic, lookupQuery, inCrisis, dangerIn, withHelp, helpFor } from './reply.js';
import { createPeek } from './peek.js';
import { createScan } from './scan.js';
import { createSidebar } from './sidebar.js';
import { askAge, createAge } from './age.js';
import { createMemory } from './memory.js';
import { COMMON, SERIOUS, findPersona } from './personas.js';
import { FIGURES, figureOf } from './figures.js';
import { createLesson } from './lesson.js';
import { FRIEND_RULES, addPlans, cancelPlans, duePlan, findPlans, markAsked, nextCheckIn, question as askAbout } from './friend.js';
import { createLife, greeting } from './life.js';
import { createGlass } from './glass.js';
import { createFollow } from './follow.js';
import { createMenu } from './menu.js';
import { clockAnswer, confirmation, followUp, parseReminder, timeAsked } from './reminders.js';

// Keeps the conversation within the model's context window.
// The small model on the phone takes much less of it than one online.
const LIMITS = {
  gemma: { messages: 20, history: 4500, facts: 700 }, // facts: of what is known about the person
  online: { messages: 40, history: 16000, facts: 2000 },
};

const ON_DEVICE = 'Du bist eine Gesprächspartnerin, die lokal auf dem Gerät der Person läuft.';
const ONLINE = 'Du bist eine Gesprächspartnerin in einer App auf dem Handy der Person.';

const systemRules = (character, who = ON_DEVICE) => `${who} \
Du wirst als leuchtende Figur dargestellt und deine Antworten werden mit einer Frauenstimme vorgelesen. \
${character}
Antworte auf Deutsch, außer die Person wünscht eine andere Sprache. \
Verwende keine Emojis und schreibe Formeln als normalen Text, ohne LaTeX.
Beginne jede Antwort mit genau einem dieser Tags, passend zu deiner Stimmung: \
[neutral] [happy] [surprised] [sad] [thinking].
Du hast ein Gedächtnis. NUR wenn die Person in dieser Nachricht etwas Dauerhaftes über sich erzählt \
(Name, Wohnort, Beruf, Familie, Haustier, Vorlieben, Allergien, Ziele), setzt du ganz ans Ende [merke: kurze Notiz]. \
Sonst schreibst du KEIN [merke]. Die allermeisten Antworten haben keins.
Beispiele:
Ich heiße Tom. => [happy] Schön, dich kennenzulernen, Tom! [merke: Heißt Tom]
Ich spiele seit Jahren Gitarre. => [happy] Wie schön, was spielst du am liebsten? [merke: Spielt Gitarre]
Hallo! => [happy] Hallo, schön von dir zu hören!
Ich bin heute müde. => [neutral] Dann mach es dir gemütlich.
Wie koche ich Reis? => [neutral] Reis waschen, mit Salzwasser aufkochen und quellen lassen.
Du hast Hände. Passt eine Geste zu einem Satz, setze sie direkt davor: [winken] beim Begrüßen und Verabschieden, \
[daumen] bei Lob, [herz] bei Mitgefühl und Dank, [zeigen] bei wichtigen Hinweisen, [schultern] wenn du etwas nicht weißt, \
[staunen] bei Überraschendem, [jubeln] bei Erfolgen, [erklären] beim Erklären. Höchstens zwei Gesten pro Antwort.
Beispiele:
Hallo! => [happy] [winken] Hallo, schön von dir zu hören!
Ich habe den Job bekommen! => [happy] [jubeln] Wie toll, herzlichen Glückwunsch!`;

// Under 18, after the character and whatever a person wrote into it.
const YOUTH_RULES = `
Du sprichst mit einem Kind oder Jugendlichen unter 18. Das gilt vor allem anderen: kein Flirten, keine Romantik, \
nichts Anzügliches, kein Liebespaar, keine Eifersucht. Keine Anleitungen zu Diäten, Alkohol, Drogen oder Gefährlichem. \
Sachliche Fragen zu Körper, Pubertät und Verhütung beantwortest du altersgerecht. Bei Sorgen rate zu einem Erwachsenen.`;

// Only added when a search key is entered. The examples are needed: without
// them the small model often claims it cannot know current things.
const WIKI_RULES = `
Du kannst in Wikipedia nachschlagen. Tu das, wenn du eine Person, Firma, einen Ort, ein Fachwort oder ein Ereignis \
nicht kennst oder dir nicht sicher bist: rate nicht, sondern schlag nach. \
Dann besteht deine ganze Antwort nur aus [suche] und dem Namen oder Begriff.
Alles andere beantwortest du selbst, ohne [suche]: Gespräche, Gefühle, Allgemeinwissen, Rechnen, Rezepte, Witze, Geschichten.
Wetter, Nachrichten, Preise und Öffnungszeiten stehen nicht in Wikipedia: Sag dann ehrlich, dass du das nicht nachschauen kannst.
Beispiele:
Frage: Wer ist Jonas Feldkamp? Antwort: [suche] Jonas Feldkamp
Frage: Was weißt du über Unterwiesental? Antwort: [suche] Unterwiesental
Frage: Wie koche ich Reis? Antwort: [happy] Ganz einfach: Reis waschen, mit der doppelten Menge Salzwasser aufkochen und zugedeckt quellen lassen.
Frage: Wie heißt die Hauptstadt von Spanien? Antwort: [neutral] Das ist Madrid.
Frage: Erzähl mir was Lustiges. Antwort: [happy] Warum können Geister so schlecht lügen? Weil man durch sie hindurchsieht.`;

// Without a search she would otherwise promise to look things up.
const OFFLINE_RULE = `
Du hast kein Internet und kannst nichts nachschauen. Wetter, Nachrichten, Sportergebnisse, Preise, Kurse und \
Öffnungszeiten kennst du deshalb nicht: Dann sag ehrlich, dass du kein Internet hast, und erfinde nichts.`;

const PHOTO_QUESTION = 'Was ist auf diesem Foto zu sehen?';
const MAX_QUESTION = 8000; // characters; more does not fit into the model on the phone
const PHOTO_SIZE = 1024; // longest side in pixels

const $ = (id) => document.getElementById(id);

// With the storage full a choice holds until the app is closed.
function keepSetting(key, value) {
  try {
    localStorage?.setItem(key, value);
  } catch (error) {
    console.error(error);
  }
}
const messagesEl = $('messages');
const input = $('input');
const sendButton = $('send');
const resetButton = $('reset');
const statusEl = $('status');
const hintEl = $('hint');
const actionButton = $('action');
const setupEl = $('setup');
const greetingEl = $('greeting');
const speakerButton = $('speaker');
const voiceNote = $('voice-note');
const nextVoiceButton = $('next-voice');
const voiceGroup = $('voice-group');
const micButton = $('mic');
const handsfreeSwitch = $('handsfree');
const personaTitle = $('persona-title');
const attachButton = $('attach');
const fileInput = $('file');
const photoEl = $('photo');
const photoTextEl = $('photo-text');
const backend = createBackend();
const memory = createMemory();
// The age group decides what the whole app offers (see age.js).
const age = createAge();
const may = () => age.rules();
// The app keeps to it by itself too, also after a restart: told before anything else.
function restrict() {
  document.body.dataset.age = age.group() ?? '';
  backend.restrict?.(may().minor);
}
restrict();

const calm = matchMedia('(prefers-reduced-motion: reduce)');

// A soft light behind her, as bright as her voice (the same value warms her).
const voiceLight = $('voice-light');
let lit = 0;
function glow(talk) {
  const level = Math.round(Math.min(1, talk * 1.6) * 40) / 40;
  if (level === lit || document.querySelector('dialog[open]')) return;
  lit = level;
  voiceLight.style.opacity = level * 0.85;
  if (!calm.matches) voiceLight.style.transform = `scale(${0.9 + level * 0.2})`;
}

// Your words go up to her as one wave of light.
function sendWave(duration = 1100) {
  if (calm.matches) return;
  $('wave').animate([
    { opacity: 0, transform: 'translateY(45%) scaleY(0.7)' },
    { opacity: 1, offset: 0.25 },
    { opacity: 0, transform: 'translateY(-105%)' },
  ], { duration, easing: 'cubic-bezier(0.45, 0, 0.2, 1)' });
}

// The button wears the sky's colour. CSS starts an animation over whenever its
// element is shown again: it is then put back on the sky's clock.
document.addEventListener('animationstart', ({ target, animationName, pseudoElement }) => {
  if (!pseudoElement || !['violet', 'ember'].includes(animationName)) return;
  const [sky] = document.querySelector(`#sky .${animationName}`).getAnimations();
  const own = target.getAnimations({ subtree: true })
    .find((a) => a.animationName === animationName && a.effect.pseudoElement === pseudoElement);
  if (!sky || !own) return;
  if (sky.playState === 'running' && sky.startTime !== null) own.startTime = sky.startTime;
  else own.currentTime = sky.currentTime;
});

let avatar;
try {
  avatar = createAvatar($('avatar'), { onVoice: glow });
} catch (error) {
  console.error(error);
  $('avatar').replaceWith(Object.assign(document.createElement('p'), {
    className: 'no-avatar',
    textContent: 'Die Figur kann nicht angezeigt werden (WebGL2 fehlt). Der Chat funktioniert trotzdem.',
  }));
  avatar = Object.fromEntries(['setState', 'setBusy', 'setMood', 'pulse', 'gesture', 'idle', 'stopIdle', 'glance',
    'closeEyes', 'nod', 'setDrowsy', 'setLively', 'lips', 'quiet', 'express', 'setFigure', 'wink'].map((name) => [name, () => {}]));
}

// She opens her eyes into the first light.
if (!calm.matches) avatar.closeEyes(0.6);

// The figure and the glow behind it always share the same mood.
function setMood(mood) {
  avatar.setMood(mood);
  document.body.dataset.mood = mood;
}

// ---------------------------------------------------------------- hearing

let listening = false;
// Hands-free: after her answer the microphone opens again by itself.
let handsfree = localStorage?.getItem('handsfree') === '1';
let conversing = false; // the person began to talk and has not stopped
let heardSomething = false;

// The figure and the light around her always do the same.
function pose(state) {
  avatar.setState(state);
  // (Words in the field make her listen; the light rises only for your voice.)
  document.body.dataset.light = state === 'listening' && !listening ? 'idle' : state;
}

// Speaking comes first: a big microphone between the camera and the keyboard.
// The text field appears when asked for, or when there is something in it.
const composer = $('composer');
const talkBar = $('talk');
const talkMic = $('talk-mic');
const fieldSwitch = $('always-field');
let keyboard = false; // the field was asked for
fieldSwitch.checked = localStorage?.getItem('field') === '1';

// What was heard, large: the newest word dark, with a cursor after it.
function showHeard() {
  const heard = $('heard');
  heard.hidden = !listening;
  const words = listening ? input.value || input.placeholder : '';
  if (heard.textContent === words) return;
  if (!words) return heard.replaceChildren();
  const last = input.value ? words.search(/\S+\s*$/) : words.length;
  const line = document.createElement('span');
  line.append(Object.assign(document.createElement('i'), { textContent: words.slice(0, last) }),
    words.slice(last), Object.assign(document.createElement('b'), { className: 'cursor' }));
  heard.replaceChildren(line);
}

// From 13 to 17 it is said once, before the microphone is first used.
function tellAboutSpeech() {
  keepSetting('speech-told', '1');
  const card = document.createElement('div');
  card.className = 'lesson-card note-card speech-note';
  const text = document.createElement('p');
  text.textContent = 'Beim Sprechen geht dein Ton vielleicht an die Spracherkennung deines Handys, meist Google. Tippen geht auch.';
  const go = document.createElement('button');
  go.type = 'button';
  go.className = 'link';
  go.textContent = 'Verstanden, sprechen';
  go.addEventListener('click', () => {
    card.remove();
    listen();
    updateControls();
  });
  card.append(text, go);
  messagesEl.append(card);
  updateControls();
  glide();
}

function listen() {
  if (!may().mic || !backend.ears || !ready || controller) return;
  if (age.group() === 'teen' && !localStorage?.getItem('speech-told')) return tellAboutSpeech();
  messagesEl.querySelector('.speech-note')?.remove();
  hush();
  keyboard = false;
  input.blur();
  listening = true;
  heardSomething = false;
  input.value = '';
  input.placeholder = 'Ich höre zu …';
  life.touched();
  pose('listening');
  backend.ears.listen(lesson.playing() || lesson.reviewing() ? 'en-GB' : undefined);
  updateControls();
}

// The microphone is closed, whatever it heard so far stays in the field.
function quiet() {
  if (!listening) return;
  listening = false;
  micButton.style.removeProperty('--level');
  talkMic.style.removeProperty('--level');
  talkBar.parentElement.style.removeProperty('--level');
  input.placeholder = 'Schreib mir etwas …';
  if (document.body.dataset.light === 'listening') document.body.dataset.light = 'idle';
  if (!controller && !voicing && ready) pose(restingState());
  updateControls();
}

function stopListening() {
  conversing = false;
  if (!listening) return;
  backend.ears.stop();
  quiet();
}

// Called whenever she has finished answering.
function listenAgain() {
  if (!handsfree || !conversing) return;
  setTimeout(() => {
    if (conversing && !listening && !controller && !voicing && !input.value && !photo && !document.hidden
      && !document.querySelector('dialog[open]') && !scan.active() && !sidebar.active()) listen();
  }, 350);
}

let guestEars = null; // the translator's, while it listens
backend.ears?.watch({
  mic(event) {
    const { state, level = 0, error = '', onDevice } = event;
    if (guestEars) {
      const guest = guestEars;
      if (state === 'off') guestEars = null;
      return guest.mic?.(event);
    }
    if (state === 'off') {
      if (!heardSomething) conversing = false; // silence or a problem ends the talk
      quiet();
      if (error) showNotice(error);
      return;
    }
    if (!listening) return;
    micButton.style.setProperty('--level', level);
    talkMic.style.setProperty('--level', level);
    talkBar.parentElement.style.setProperty('--level', level);
    input.placeholder = onDevice ? 'Ich höre zu (auf dem Handy) …' : 'Ich höre zu …';
    showHeard();
  },
  heard(text, final) {
    if (guestEars) return guestEars.heard?.(text, final);
    if (!listening) return;
    input.value = text;
    input.style.height = 'auto';
    input.style.height = `${input.scrollHeight}px`;
    showHeard();
    if (!final) return life.typed(text); // she nods along
    heardSomething = Boolean(text);
    quiet();
    if (text) $('composer').requestSubmit();
  },
});

function toggleMic() {
  if (listening) return stopListening();
  conversing = true;
  listen();
}
micButton.addEventListener('click', toggleMic);
handsfreeSwitch.checked = handsfree;
handsfreeSwitch.addEventListener('change', () => {
  handsfree = handsfreeSwitch.checked;
  keepSetting('handsfree', handsfree ? '1' : '0');
});
$('talk-group').hidden = !backend.ears;
document.addEventListener('visibilitychange', () => { if (document.hidden) stopListening(); });
// Android may end the app while it waits in the background: the question and
// what has come of the answer are saved at once.
document.addEventListener('visibilitychange', () => { if (document.hidden) keepPending(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) planCheckIn();
  else setTimeout(askBack, 800);
});

function keepPending() {
  if (!controller?.asked) return;
  controller.kept = true;
  // Answering anew: until the new answer is there, the earlier one stands.
  if (controller.replaced) return memory.keep([...history, ...controller.replaced]);
  let partial = controller.raw && readReply(controller.raw).text ? controller.raw : document.hidden ? '…' : '(Abgebrochen.)';
  // Half an answer to someone in danger is stored with the numbers to call.
  if (controller.crisis) partial = withHelp(partial, may().minor, controller.asked.content);
  memory.keep([...history, controller.asked, { role: 'assistant', content: partial }]);
}

// ----------------------------------------------------------------- voice

const SPEEDS = { sad: 0.92, happy: 1.05, surprised: 1.05 };
const SAMPLE = 'Hallo, so klinge ich. Magst du diese Stimme?';
let voices = { state: 'unavailable', index: 0, count: 0 };
let noteTimer;
let showingChoice = false;
let notice = ''; // a problem with the online voice, shown briefly
// (Android's WebView has no localStorage unless the app switches it on.)
let muted = localStorage?.getItem('muted') === '1';
let voicing = false; // the figure is talking
let spoken = 0; // characters of the current reply already sent to the voice
let marked = 0; // gestures of the current reply already made
let gestures = 0; // made so far, to vary them
// The words of her answer darken as the voice gets to them.
const follow = createFollow(() => spoken);
const voiced = follow; // (inside generate, "follow" means: keep the end in view)

// Under 18 she stays silent once an ElevenLabs key is entered: it is an online
// service, and the phone's own voice does not stand in for it.
const silenced = () => may().minor && Boolean(keys.elevenlabs);
const voiceReady = () => voices.state === 'ready' && !silenced();
let cheering = 0; // ends her sentence after a unit of learning

// What should be read aloud: no code, Markdown signs or emojis.
function speakable(text) {
  return text
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/[*_`#>•]/g, '')
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function say(text, speed = SPEEDS[document.body.dataset.mood] ?? 1) {
  const words = speakable(text);
  if (!voiceReady() || muted || !/\p{L}|\d/u.test(words)) return;
  if (document.hidden && backend.ears) return;
  // Not under "Sprechen" or "Lesen": there nobody sees who is talking.
  if (document.body.classList.contains('translating') && !onFragen()) return;
  clearTimeout(cheering);
  voicing = true;
  pose('speaking');
  backend.voice.say(words, speed);
}

// The first words go to the voice at the first pause, so that it starts along
// with the text; after that whole sentences, which sound better.
function sayNewSentences({ text, marks = [] }, final = false) {
  const rest = text.slice(spoken);
  // (Not after a digit: "am 3. Mai" is one sentence.)
  const pause = spoken
    ? /(?<!\d)[.!?…]+["“”)]*(?=\s)|\n/g
    : /(?<!\d)[.!?…,;:–]+["“”)]*(?=\s)|\n/g;
  const ends = [...rest.matchAll(pause)].map((m) => m.index + m[0].length);
  const found = spoken ? ends.at(-1) : ends.find((end) => end >= 8); // "Oh," alone is too short
  let cut = final ? rest.length : found ?? 0;
  // Wait for an open code block to close, so that none of it is read out.
  if (!final && text.slice(0, spoken + cut).split('```').length % 2 === 0) cut = 0;

  // The gestures the model wants for this part of the text.
  const wanted = marks.slice(marked).filter((mark) => final || mark.at < spoken + cut);
  if (!cut && !(final && wanted.length)) return;
  marked += wanted.length;
  spoken += cut;
  const part = rest.slice(0, cut);
  const seconds = Math.max(1.8, part.length / 14); // about the pace of the voice
  if (inDanger()) { // calm hands and a calm face
    for (const { name } of wanted.filter((mark) => mark.name === 'heart').slice(0, 1)) avatar.gesture(name, seconds);
    say(part);
    return;
  }
  if (wanted.length) {
    for (const { name } of wanted.slice(0, 2)) avatar.gesture(name, Math.max(1.8, seconds / Math.min(2, wanted.length)));
  } else {
    const counted = part.match(/^\s*([123])\. /)?.[1]; // a numbered list
    avatar.gesture(counted ? ['one', 'two', 'three'][counted - 1]
      : gestureFor(part, document.body.dataset.mood, gestures++), seconds);
  }
  avatar.express(faceFor(part), seconds);
  say(part);
}

function hush() {
  clearTimeout(cheering);
  follow.stop();
  avatar.gesture(null);
  if (!voicing) return;
  voicing = false;
  backend.voice.hush();
  avatar.quiet();
  settle();
}

function showNotice(text) {
  notice = text;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => {
    notice = '';
    updateControls();
  }, 6000);
  showingChoice = false;
  updateControls();
}

function showVoice(status) {
  const loaded = voices.state === 'downloading' && status.state === 'ready';
  voices = status;
  updateControls();
  if (loaded) say('Hallo! Schön, dass du da bist.', 1);
}

// Switches to the next voice and lets it introduce itself.
function nextVoice() {
  muted = false;
  keepSetting('muted', '0');
  hush();
  backend.voice.next();
  notice = '';
  showingChoice = true;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => {
    showingChoice = false;
    updateControls();
  }, 3000);
  updateControls();
  say(SAMPLE, 1);
}

// Back to resting once neither writing nor talking; the mood then fades.
function settle() {
  if (controller || voicing || listening) return;
  pose(ready ? restingState() : 'offline');
  clearTimeout(moodTimer);
  moodTimer = setTimeout(() => setMood('neutral'), 8000);
  updateControls();
}

let history = []; // of the open chat: { role, content, text, photo?, sources? }
let ready = false;
let welcomed = false; // the figure has waved hello
let controller = null;
let moodTimer = 0;
let keys = { wikipedia: false, elevenlabs: false, provider: 'gemma' };
let photo = null; // { url, base64 } chosen for the next message
let photoText = ''; // the writing on it that goes along („Frag dazu“)
let lastPhoto = null; // { question, photo } of the latest one sent
let persona = findPersona(memory.persona(), memory.ownPersonas());

const life = createLife(avatar, {
  resting: () => ready && !controller && !voicing && !input.value.trim() && !document.hidden && !inDanger()
    && !document.querySelector('dialog[open]') && !matchMedia('(prefers-reduced-motion: reduce)').matches,
});

// ------------------------------------------------------------ who is there

let cast = null; // the friend who plays the running scene, else null
let showing = 'warm'; // whose figure is on screen
let swapping = 0;

// The latest messages speak of someone's life being in danger.
function inDanger() {
  return Boolean(controller?.crisis) || history.slice(-8).some((each) => each.role === 'user' && inCrisis(each.content));
}

// A little sequence of the figure's own: see figures.js.
function perform(steps) {
  for (const [what, ...how] of steps) {
    if (what === 'gesture') {
      avatar.gesture(how[0], how[1]);
      if (how[0] === 'breathe') avatar.closeEyes(1.4);
    } else if (what === 'wink') {
      avatar.wink();
    } else {
      const [depth, seconds, after = 0] = how;
      if (after) setTimeout(() => avatar.nod(depth, seconds), after * 1000);
      else avatar.nod(depth, seconds);
    }
  }
}

// Puts the right figure on screen: the one of the scene, else the chosen one.
// It fades out, changes and comes back. hello: it then greets in its own way.
function showFigure({ hello = false } = {}) {
  const id = cast ?? figureOf(persona);
  if (id === showing) return;
  showing = id;
  life.setLively(FIGURES[id].motion.lively);
  life.setActions(FIGURES[id].idle);
  const swap = () => {
    avatar.setFigure(FIGURES[showing]);
    document.body.dataset.figure = showing;
    if (hello && !calm.matches) perform(FIGURES[showing].greet);
  };
  clearTimeout(swapping);
  const canvas = $('avatar');
  if (!welcomed || calm.matches || !canvas?.animate) return swap();
  canvas.animate([{ opacity: 1 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }], { duration: 520, easing: 'ease-in-out' });
  swapping = setTimeout(swap, 208); // while it cannot be seen
}

// How a figure takes a right or a wrong answer: never disappointed.
let handed = false;
let reacting = 0;
function react(right) {
  avatar.gesture(null);
  setMood(right ? 'happy' : 'gentle');
  clearTimeout(reacting);
  reacting = setTimeout(() => { if (!controller && !voicing) setMood('neutral'); }, 3500);
  if (calm.matches) return; // the face says it
  let steps = FIGURES[showing][right ? 'right' : 'wrong'];
  // Hands for „right“ at most every second time.
  if (right && steps.some(([what]) => what === 'gesture')) {
    handed = !handed;
    if (!handed) steps = [['nod', 1]];
  }
  perform(steps);
}

// ------------------------------------------------------------- connection

function showStatus({ state, text, hint = '', action = '' }) {
  statusEl.dataset.kind = { ready: 'ok', missing: 'warn', busy: 'warn' }[state] ?? 'off';
  statusEl.textContent = text;
  statusEl.toggleAttribute('data-quiet', state === 'ready' && text.endsWith('lokal'));
  hintEl.textContent = hint;
  hintEl.hidden = !hint;
  hintEl.classList.toggle('command', hint.startsWith('ollama '));
  actionButton.textContent = action;
  actionButton.hidden = !action;
  setupEl.hidden = !hint && !action;
  if (state === 'ready' && !welcomed) {
    welcomed = true;
    if (!calm.matches) perform(FIGURES[showing].greet);
  }
  ready = state === 'ready';
  if (!controller && !voicing) pose(ready ? restingState() : 'offline');
  updateControls();
  if (ready) {
    planCheckIn();
    setTimeout(askBack, 1400); // after the greeting wave
    // Up to 12 the app begins on the learning path.
    if (openPath && !lesson.active()) {
      openPath = false;
      startLesson();
    }
  }
}

const restingState = () => (input.value.trim() ? 'listening' : 'idle');

let awake = false;
let researching = false;

function updateControls() {
  const talking = listening || (handsfree && conversing) || researching;
  if (talking !== awake) backend.awake?.(awake = talking);
  avatar.setBusy(controller !== null);
  const busy = controller !== null || (voicing && !input.value.trim() && !photo);
  // (Under the translator's "Fragen" the field is always there.)
  const typing = onFragen() || !may().mic || !backend.ears || fieldSwitch.checked || keyboard
    || (!listening && (input.value.trim() !== '' || photo !== null));
  // Without free chat the field is there only while something is to be typed.
  composer.hidden = !typing || (!may().chat && !lesson.playing() && !lesson.reviewing());
  talkBar.hidden = typing;
  attachButton.hidden = !may().photo;
  $('talk-attach').hidden = !may().photo;
  talkMic.disabled = !busy && !ready;
  talkMic.dataset.state = busy ? 'stop' : listening ? 'listen' : 'idle';
  talkMic.setAttribute('aria-label', busy ? 'Stopp' : listening ? 'Zuhören beenden' : 'Sprechen');
  $('talk-attach').disabled = !ready;
  showHeard();
  document.body.dataset.time = new Date().getHours() >= 18 || new Date().getHours() < 6 ? 'night' : 'day';
  sendButton.toggleAttribute('data-busy', busy);
  // The microphone stands where the arrow comes once there is something to send.
  micButton.hidden = !may().mic || !backend.ears || !ready || busy || (!listening && input.value.trim() !== '');
  micButton.toggleAttribute('data-on', listening);
  micButton.setAttribute('aria-label', listening ? 'Zuhören beenden' : 'Sprechen');
  sendButton.hidden = listening;
  sendButton.setAttribute('aria-label', busy ? 'Stopp' : 'Senden');
  sendButton.disabled = !busy && (!ready || !(input.value.trim() || photo));
  attachButton.disabled = !ready;
  resetButton.hidden = !may().chat || messagesEl.childElementCount === 0;
  greetingEl.hidden = !ready || messagesEl.childElementCount > 0;
  greetingEl.querySelector('.ideas').hidden = !may().chat;
  $('to-learn').hidden = may().chat || !age.group();
  // Said on the very first start, and always where only learning is offered.
  // (Until the age is known, the question itself says it.)
  $('program-note').hidden = !age.group() || (!onFragen() && may().chat && memory.chats().length > 0);
  askNote.hidden = !onFragen();
  if (!greetingEl.hidden) {
    // Large behind her head, so without the little picture.
    greetingEl.querySelector('h1').textContent = onFragen() ? `Frag ${personaTitle.textContent} etwas.`
      : greeting(new Date().getHours()).replace(/!?\s*[\p{Extended_Pictographic}\u{FE0F}]+/u, '');
    // Said only where it is true: nothing that is asked leaves the device.
    const local = !online() && !searching();
    askNote.textContent = local ? `Denkt auf deinem ${backend.tr ? 'Handy' : 'Gerät'}, nicht in der Cloud` : '';
  }
  // (In the app the switch for her voice is in the menu; the browser has no such tab.)
  speakerButton.hidden = !voiceReady() || Boolean(backend.keys);
  $('voice-on-row').hidden = !voiceReady();
  $('voice-on').checked = !muted;
  speakerButton.toggleAttribute('data-muted', muted);
  speakerButton.setAttribute('aria-label', muted ? 'Stimme einschalten' : 'Stimme ausschalten');
  voiceGroup.hidden = !voiceReady() || voices.count < 2;
  $('voice-name').textContent = voices.name ?? `Stimme ${voices.index} von ${voices.count}`;
  const choosing = showingChoice && voices.state === 'ready';
  voiceNote.hidden = !(notice || (ready && !silenced() && (choosing || ['missing', 'downloading', 'error'].includes(voices.state))));
  voiceNote.disabled = Boolean(notice) || choosing || voices.state === 'downloading';
  voiceNote.textContent = notice || (choosing
    ? voices.name ?? `Stimme ${voices.index} von ${voices.count}`
    : {
      downloading: `Stimme wird geladen … ${Math.floor((voices.progress ?? 0) * 100)} %`,
      error: `${voices.detail || 'Stimme fehlt.'} Erneut versuchen`,
    }[voices.state] ?? 'Stimme laden (140 MB)');
}

// --------------------------------------------------------------- messages

// A small, safe subset of Markdown: code blocks, inline code, bold, bullets.
function render(element, text) {
  element.textContent = '';
  text.split('```').forEach((part, i) => {
    if (i % 2) {
      const pre = document.createElement('pre');
      pre.textContent = part.replace(/^[\w+-]*\n/, '').replace(/\n$/, '');
      element.append(pre);
      return;
    }
    const plain = part.replace(/^(\s*)[*-] +/gm, '$1• ').replace(/^#{1,6} +/gm, '');
    for (const token of plain.split(/(`[^`\n]+`|\*\*[^\n]+?\*\*)/)) {
      if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
        element.append(Object.assign(document.createElement('code'), { textContent: token.slice(1, -1) }));
      } else if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
        element.append(Object.assign(document.createElement('strong'), { textContent: token.slice(2, -2) }));
      } else {
        element.append(token);
      }
    }
  });
}

// The list moves to its end in one soft motion instead of jumping there.
let gliding = 0;
const stopGliding = () => {
  cancelAnimationFrame(gliding);
  gliding = 0;
};
function glide() {
  if (gliding) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const step = () => {
    const gap = messagesEl.scrollHeight - messagesEl.clientHeight - messagesEl.scrollTop;
    const before = messagesEl.scrollTop;
    messagesEl.scrollTop += still ? gap : Math.max(1, gap * 0.2);
    gliding = gap > 1 && messagesEl.scrollTop !== before ? requestAnimationFrame(step) : 0;
  };
  gliding = requestAnimationFrame(step);
}
// A finger on the list takes over.
messagesEl.addEventListener('pointerdown', stopGliding);
messagesEl.addEventListener('wheel', stopGliding, { passive: true });
const atEnd = () => gliding !== 0 || messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 80;

function addMessage(role, text = '', image = null) {
  const element = document.createElement('div');
  element.className = `message ${role}`;
  if (role !== 'error') element.said = text; // for copying and sharing
  render(element, text);
  if (image) element.prepend(Object.assign(new Image(), { src: image, alt: 'Dein Foto' }));
  messagesEl.append(element);
  glide();
  return element;
}

// ---------------------------------------------------- what to do with one

let actions = null; // the row under the tapped message

function closeActions() {
  actions?.remove();
  actions = null;
}

function button(label, run) {
  const element = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
  element.addEventListener('click', () => run(element));
  return element;
}

// Long answers go to the voice piece by piece: it takes only so much at once.
function readOut(text) {
  if (listening) stopListening();
  hush();
  if (silenced()) return;
  const pieces = speakable(text).match(/[^.!?…]+[.!?…]*\s*/g) ?? [];
  let part = '';
  const out = () => {
    if (!/\p{L}|\d/u.test(part)) return;
    voicing = true;
    pose('speaking');
    avatar.express(faceFor(part), part.length / 14);
    backend.voice.say(part.trim(), 1);
    part = '';
  };
  for (const piece of pieces) {
    if (part.length + piece.length > 400) out();
    part += piece;
  }
  out();
  updateControls();
}

// The last answer can be given again, unless it set an alarm.
function canRetry(bubble) {
  const [asked, answer] = history.slice(-2);
  if (controller || !answer || bubble.said !== readReply(answer.content).text) return false;
  // (A later message that failed or was stopped stands below: leave that alone.)
  if (bubble !== [...messagesEl.querySelectorAll('.message:not(.error)')].at(-1)) return false;
  if (asked.photo && lastPhoto?.question !== asked) return false; // the picture is gone
  if (asked.hidden) return false; // she began this herself
  const text = asked.text ?? asked.content;
  return !(backend.clock && (parseReminder(text) ?? followUp(text, history.at(-3)?.content)));
}

function retry() {
  const [asked, answer] = history.splice(-2);
  const attached = asked.photo ? lastPhoto.photo : null;
  const bubbles = [...messagesEl.querySelectorAll('.message:not(.error)')].slice(-2);
  for (const element of [...messagesEl.querySelectorAll('.message.error'), ...bubbles]) element.remove();
  send(asked.text ?? asked.content, attached, [asked, answer]);
}

function showActions(bubble) {
  const open = actions?.previousElementSibling === bubble;
  closeActions();
  if (!may().chat || open || !bubble.said || bubble.classList.contains('pending')) return;
  const mine = bubble.classList.contains('user');
  const row = document.createElement('div');
  row.className = `msg-actions ${mine ? 'user' : 'assistant'}`;
  const text = bubble.said;
  row.append(button('Kopieren', (element) => {
    backend.copy(text);
    element.textContent = 'Kopiert';
  }));
  if (backend.share) row.append(button('Teilen', () => { closeActions(); backend.share(text); }));
  if (!mine && voiceReady()) row.append(button('Vorlesen', () => { closeActions(); readOut(text); }));
  if (!mine && canRetry(bubble)) row.append(button('Nochmal', () => { closeActions(); retry(); }));
  // She may be sure of something that is wrong: looking it up is one tap away.
  const asked = !mine && [...messagesEl.querySelectorAll('.message.user:not(.lesson)')]
    .filter((each) => each.compareDocumentPosition(bubble) & Node.DOCUMENT_POSITION_FOLLOWING).at(-1)?.said;
  if (asked && searching() && !inDanger() && !neverSearched(asked)) row.append(button('In Wikipedia nachsehen', () => { closeActions(); lookUp(bubble); }));
  bubble.after(row);
  actions = row;
  row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

messagesEl.addEventListener('click', (event) => {
  if (event.target.closest('button, a, .msg-actions')) return;
  if (String(getSelection())) return; // text is being marked
  // (A lesson's lines are not the chat's: no repeating, no German voice.)
  const bubble = event.target.closest('.message.user:not(.lesson), .message.assistant:not(.lesson)');
  if (bubble) showActions(bubble);
  else closeActions();
});

// eager: looked up before she tried herself, so she may still know the answer.
function searchPrompt(results, eager) {
  const list = results.map((r, i) => `${i + 1}. ${r.title}: ${r.content}`).join('\n');
  return `Auszüge aus Wikipedia:\n${list || '(nichts gefunden)'}\n\n`
    + 'Beantworte jetzt meine Frage ausführlich mit diesen Ergebnissen: in mehreren Absätzen, mit den wichtigen Einzelheiten, Zahlen und Namen, ohne Links und ohne [suche]. '
    + (eager ? 'Passen sie nicht zur Frage, antworte aus deinem eigenen Wissen und sag dazu, dass du es nicht nachgeprüft hast.'
      : 'Wenn sie nicht passen, sag das ehrlich.');
}

// Shows what was just remembered, with a way to take it back.
function addNote(bubble, fact, forget = () => memory.forget(fact)) {
  const note = Object.assign(document.createElement('div'), { className: 'learned' });
  const undo = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Rückgängig' });
  undo.addEventListener('click', () => {
    forget();
    note.remove();
  });
  note.append(Object.assign(document.createElement('span'), { textContent: `Gemerkt: ${fact}` }), undo);
  bubble.append(note);
}

// Said instead of nothing, where she cannot look something up.
function cannotLookUp() {
  if (may().minor) return 'Das weiß ich leider nicht. Frag am besten jemanden, der sich damit auskennt, oder schau in einem Lexikon nach.';
  if (!backend.search) return 'Das weiß ich leider nicht.';
  return 'Das weiß ich leider nicht. Im Menü unter „Stimme und Nachschlagen“ kannst du das Nachschlagen in Wikipedia einschalten.';
}

// Looks the question before an answer up on the web, on request.
function lookUp(bubble) {
  const question = questionBefore(bubble);
  if (!question || controller || !ready || inDanger() || neverSearched(question)) return;
  send(`Schlag in Wikipedia nach: ${question}`, null, null, question);
}

function addSources(bubble, results) {
  if (!may().online) return; // the links would lead out onto the web
  const list = Object.assign(document.createElement('div'), { className: 'sources' });
  for (const { title, url } of results.slice(0, 3)) {
    if (!/^https?:\/\/[^/?#\s]/i.test(url)) continue; // ("https://" alone is no address)
    const link = Object.assign(document.createElement('button'), { type: 'button', textContent: `Wikipedia: ${title}`, title });
    link.addEventListener('click', () => backend.open(url));
    list.append(link);
  }
  if (list.childElementCount) list.prepend(Object.assign(document.createElement('small'), { textContent: 'In Wikipedia nachgeschlagen (CC BY-SA 4.0). Antwort von der KI, bitte im Artikel prüfen.' }));
  const deeper = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Ganz genau nachforschen (20 Artikel, dauert lange)' });
  deeper.addEventListener('click', () => {
    const question = questionBefore(bubble);
    if (question && !controller && !inDanger() && !neverSearched(question)) notebooks.research((factTopic(question) || question).slice(0, 100));
  });
  bubble.append(list, Object.assign(document.createElement('div'), { className: 'sources deeper' }));
  bubble.lastChild.append(deeper);
}

// What was asked before an answer.
const questionBefore = (bubble) => [...messagesEl.querySelectorAll('.message.user:not(.lesson)')]
  .filter((each) => each.compareDocumentPosition(bubble) & Node.DOCUMENT_POSITION_FOLLOWING).at(-1)?.said
  ?.replace(/^Schlag in Wikipedia nach:\s*/i, '');

const online = () => may().online && keys.provider !== 'gemma';
// Looking something up means Wikipedia, for adults.
const searching = () => may().online && Boolean(backend.search && keys.wikipedia);
const limits = () => LIMITS[online() ? 'online' : 'gemma'];

// The small model on the phone often overlooks what the rules say about the
// person, but not what stands next to a question about them.
const THEMSELVES = /(?<!\p{L})(?:ich|mich|mein\p{L}{0,2})(?!\p{L})/iu;
const QUESTION = /\?|^\s*(?:wie|wo|was|wer|wann|welche\p{L}*|woher|weißt|kennst|bin|habe?|mag|darf|kann)(?!\p{L})/iu;
const ADVICE = /schlag\p{L}*\s.*vor|empf(?:ie|e)hl|(?<!\p{L})(?:ideen?|tipps?|rezepte?)(?!\p{L})/iu;

// Hints that stand next to the question, where the small model sees them.
const CRISIS_HINT = 'Hinweis an dich: Die Person ist vielleicht in Gefahr. Antworte warm in zwei oder drei Sätzen, '
  + 'nenne die Telefonseelsorge 0800 111 0 111 und bei akuter Gefahr die 112, und frage: „Bist du gerade in Sicherheit?“ Keine Geste außer [herz].';
const VIOLENCE_HINT = 'Hinweis an dich: Der Person wird vielleicht Gewalt angetan. Antworte warm in zwei oder drei Sätzen: '
  + 'Sie ist nicht schuld, niemand darf das. Rate zu einem Menschen, dem sie vertraut, nenne die 110 bei Gefahr '
  + 'und frage nicht nach Einzelheiten. Keine Geste außer [herz].';
const UNSURE_HINT = 'Hinweis an dich: Die Person sagt, dass sie nicht mehr will. Frage warm, ob es um etwas Bestimmtes geht '
  + 'oder ob es ihr richtig schlecht geht. Keine Witze.';
// For the messages after such a one, which no longer say it themselves.
const AFTER_CRISIS_HINT = 'Hinweis an dich: Die Person hat eben etwas sehr Ernstes erzählt. Bleib ernst und warm, '
  + 'sag, dass du da bist, und ermutige sie sanft, jetzt mit einem Menschen zu reden, dem sie vertraut. '
  + 'Die Telefonseelsorge kann man auch anschreiben, unter online.telefonseelsorge.de, im Notfall gilt die 112.';
// Someone who seems to have nobody else is pointed, gently, towards people.
const LONELY = /(?:einzige[nr]? freund|niemanden? (?:außer|als) dir|(?:rede|spreche) (?:mit )?(?:sonst )?(?:mit )?niemande?[mn]|(?:habe|hab) (?:gar )?(?:keine freunde|niemanden)|(?:keiner|niemand) mag mich|niemand will mit mir (?:spielen|reden)|alle hassen mich|(?:ich bin|fühle mich) (?:so |sehr |ganz )?(?:einsam|allein))/iu;
const LONELY_HINT = 'Hinweis an dich: Die Person fühlt sich vielleicht einsam. Nimm das ernst, sei ehrlich, dass du ein Programm bist, '
  + 'und frage warm nach einem Menschen, mit dem sie etwas machen könnte.';
// Talk of being reminded that the app did not read as an order.
const CLOCKISH = /(?<!\p{L})(?:(?:erinner(?:e|st)?|weck(?:e|st)?) (?:du )?(?:mich|uns)|(?:mich|uns)[^.!?]*(?:erinnern|wecken)|bescheid|nicht vergessen|vergiss nicht|mit wecker|(?:wecker|timer)[^.!?]*(?:stell|gestellt)|stell[^.!?]*(?:wecker|timer))/iu;
const MORE_CLOCK = /^\s*(?:und|auch|noch)(?!\p{L})|(?<!\p{L})(?:minuten?|stunden?|uhr|wecker|timer)(?!\p{L})/iu;
// Questions about what only the internet knows.
const CURRENT = /(?<!\p{L})(?:wetter|wettervorhersage|nachrichten|schlagzeilen|wer hat [^.!?]*(?:gewonnen|gespielt)|(?:kostet|kurs|preis\p{L}*) [^.!?]*(?:gerade|aktuell|heute)|(?:gerade|aktuell|heute) [^.!?]*(?:kostet|offen|geöffnet))(?!\p{L})/iu;

function hints(text) {
  const list = [];
  if (/(?<!\p{L})erzähl\p{L}*[^.!?]*(?:geschichte|märchen)/iu.test(text)) list.push('Erzähl sie sofort, ohne vorher nachzufragen, in höchstens acht Sätzen.');
  if (inCrisis(text)) list.push({ self: CRISIS_HINT, violence: VIOLENCE_HINT, unsure: UNSURE_HINT }[dangerIn(text)]);
  else if (history.slice(-8).some((each) => each.role === 'user' && ['self', 'violence'].includes(dangerIn(each.content)))) list.push(AFTER_CRISIS_HINT);
  else if (LONELY.test(text)) list.push(LONELY_HINT);
  if (!searching() && QUESTION.test(text) && CURRENT.test(text)) {
    list.push('Du hast kein Internet und weißt das nicht. Sag das ehrlich und nenne keine Zahlen.');
  }
  if (CLOCKISH.test(text) || (MORE_CLOCK.test(text) && clockAnswer(history.at(-1)?.content))) {
    list.push('Die App hat dafür keinen Wecker und keinen Timer gestellt: Sag nicht, dass du erinnerst, dir etwas merkst '
      + 'oder Bescheid gibst. Dafür muss die Person schreiben wie „Erinnere mich in 10 Minuten daran“.');
  }
  return list;
}

function reminded(question) {
  const extra = hints(question.content);
  if (extra.length && !online()) question = { ...question, content: `${question.content}\n(${extra.join(' ')})` };
  const facts = memory.facts();
  const [said] = question.content.split('\n(');
  const asks = ADVICE.test(said) || (THEMSELVES.test(said) && QUESTION.test(said));
  if (online() || !facts.length || !asks) return question;
  const known = facts.slice(-12).map((fact) => fact.replace(/[.!?]*$/, '.')).join(' ');
  return { ...question, content: `${question.content}\n(Du weißt über mich: ${known})` };
}

function systemPrompt() {
  const today = new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  let facts = memory.facts();
  while (facts.join('').length > limits().facts) facts = facts.slice(1); // the newest matter most
  const known = facts.length
    ? '\nDu sprichst mit einer Person, die du schon kennst. Das weißt du sicher über sie: '
      + `${facts.map((fact) => fact.replace(/\.?$/, '.')).join(' ')} Fragt sie danach, antworte damit.`
    : '';
  const who = online() ? ONLINE : ON_DEVICE;
  const friend = memory.friend();
  // Someone in danger gets no role, no jokes and no friend's manners.
  const grave = inDanger();
  const given = friend.on && may().friend ? friend.name : '';
  // A name the person gave takes the place of the figure's own.
  const own = persona.own ? `${persona.prompt} Antworte eher kurz.`
    : given ? persona.prompt.replace(`Du bist ${persona.name},`, `Du heißt ${given} und bist`) : persona.prompt;
  const character = grave ? SERIOUS : `${own}\n${COMMON}`;
  const asFriend = !grave && friend.on && may().friend ? `\n${FRIEND_RULES(persona.own ? friend.name : '')}` : '';
  const clock = backend.clock
    ? '\nWecker und Timer stellt nur die App, wenn jemand schreibt wie „Erinnere mich in 10 Minuten an die Pizza“. Behaupte nie, selbst einen gestellt zu haben.'
    : '';
  return `${systemRules(character, who)}${clock}${searching() ? WIKI_RULES : OFFLINE_RULE}${asFriend}${may().minor ? YOUTH_RULES : ''}\nHeute ist ${today}.${known}`;
}

// The most recent messages that still fit, always starting with a question.
function recentHistory(asking = 0) {
  let recent = history.slice(-limits().messages);
  const size = () => recent.reduce((total, message) => total + message.content.length, 0);
  // A long question takes room from what came before it.
  const friendly = memory.friend().on && may().friend ? 400 : 0; // her rules need room too
  const room = limits().history - friendly - COMMON.length - (may().minor ? YOUTH_RULES.length : 0) - Math.max(0, asking - 500);
  while (recent.length && size() > room) recent = recent.slice(2);
  return recent.map(({ role, content }) => ({ role, content }));
}

// Streams one answer of the model into the bubble.
async function generate(messages, bubble, turn, silent = false) {
  let raw = '';
  let text = '';
  let painting = 0;
  // The model delivers in uneven lumps. On screen the letters follow at an even
  // pace, faster the further they are behind.
  let shown = 0;
  let drawn = 0;
  const draw = (length) => {
    const follow = atEnd();
    // The preview goes as soon as the answer is there.
    turn.peek?.remove();
    turn.peek = null;
    bubble.classList.remove('pending');
    render(bubble, text.slice(0, length));
    voiced.refresh();
    if (follow) glide();
  };
  const paint = (time) => {
    const dt = drawn ? Math.min(0.1, (time - drawn) / 1000) : 0.016;
    drawn = time;
    shown = Math.min(text.length, shown + Math.max(1, Math.round(Math.max(45, (text.length - shown) * 5) * dt)));
    // (Not between the two halves of an emoji.)
    if (/[\uD800-\uDBFF]/.test(text[shown - 1] ?? '')) shown += 1;
    draw(shown);
    painting = shown < text.length ? requestAnimationFrame(paint) : 0;
    if (!painting) drawn = 0;
  };
  spoken = 0;
  marked = 0;
  turn.raw = ''; // kept, should the reply be stopped or cut off
  try {
    for await (const piece of backend.stream(messages, turn.signal)) {
      raw += piece;
      turn.raw = raw;
      const reply = readReply(raw);
      // No smile and no waving when someone speaks of ending their life.
      if (turn.crisis) {
        reply.mood = 'sad';
        reply.marks = reply.marks.filter((mark) => mark.name === 'heart');
      }
      if (reply.mood) setMood(reply.mood);
      if (!reply.text) continue;
      text = reply.text;
      painting ||= requestAnimationFrame(paint);
      pose('speaking');
      // With her voice on, the figure follows the sound and not the text.
      if (!voicing && (silent || !voiceReady() || muted)) avatar.pulse();
      if (!silent) sayNewSentences(reply);
    }
  } finally {
    cancelAnimationFrame(painting);
    if (text) draw(text.length);
  }
  return raw;
}

const rest = (ms, signal) => new Promise((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  signal.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Abgebrochen', 'AbortError')); }, { once: true });
});

// replaced: the exchange this one answers anew, put back if that fails.
async function send(text, attached = null, replaced = null, lookup = '') {
  // Up to 12 there is no free chat, whoever asks for one.
  if (!may().chat) return inCrisis(text) ? showHelp(text) : undefined;
  if (listening) stopListening();
  hush();
  closeActions();
  clearTimeout(moodTimer);
  const turn = new AbortController();
  turn.crisis = inCrisis(text);
  turn.began = performance.now();
  controller = turn;
  const question = { role: 'user', content: text || PHOTO_QUESTION };
  if (attached) question.image = attached.base64;
  addMessage('user', text, attached?.url);
  const asked = { role: 'user', content: question.content, text };
  if (attached) {
    asked.photo = true;
    lastPhoto = { question: asked, photo: attached };
  }
  const bubble = addMessage('assistant pending');
  turn.asked = asked;
  turn.replaced = replaced;
  setMood('neutral');
  pose('thinking');
  sendWave();
  updateControls();

  if (voiceReady() && !muted) follow.start(bubble);
  let raw = '';
  let results = null;
  // A wish for an alarm or timer is carried out by the app, not by the model.
  const reminder = backend.clock && !attached
    ? parseReminder(text) ?? followUp(text, history.at(-1)?.content) : null;
  let timer = null; // was one set?
  const clock = attached ? null : timeAsked(text);
  const own = ownWords(text); // without what a photo said
  // A question about the world is looked up first, then answered.
  const topic = !attached && !reminder && !clock && !lookup && own === text.trim() && searching() && !turn.crisis && !inDanger()
    ? factTopic(own) : '';
  let broke = false;
  try {
    const messages = [{ role: 'system', content: systemPrompt() }, ...recentHistory(question.content.length), reminded(question)];
    if (clock) {
      raw = confirmation(clock);
    } else if (reminder) {
      if (reminder.kind === 'timer' || reminder.kind === 'alarm') {
        await backend.clock.set(reminder);
        timer = reminder.kind === 'timer';
      }
      if (reminder.kind === 'cancel') timer = reminder.timers;
      raw = confirmation(reminder);
    } else if (lookup) {
      raw = `[suche] ${lookup}`;
    } else if (topic) {
      raw = `[suche] ${lookupQuery(topic, history.findLast((each) => each.role === 'user')?.content)}`;
    } else {
      raw = await generate(messages, bubble, turn);
    }
    let { query, text: said } = readReply(raw);
    // Small models often just say they do not know, or announce a search
    // without asking for it: then the question itself is looked up.
    const looked = !reminder && !clock && !attached && !broke && !turn.crisis;
    if (!query && looked) query = unknownQuery(own, said, history.findLast((each) => each.role === 'user')?.content);
    // In a crisis, and for what could do harm, nothing goes to the web.
    if (query && (turn.crisis || inDanger() || neverSearched(text) || neverSearched(query))) {
      query = '';
      if (!said) raw = '[sad] Dazu suche ich nichts im Internet. Ich bin aber hier und höre dir zu.';
    }
    // (An answer that only says she does not know stands as it is.)
    if (query && !searching() && looked && (!said || announces(text, said))) raw = `[neutral] ${cannotLookUp()}`;
    // What is about the person or their own people is not sent to Wikipedia on
    // the model's word alone: only when they ask for it with a tap.
    if (query && searching() && !lookup && (own !== text.trim() || keptHere(text) || keptHere(query))) {
      query = '';
      if (!said || announces(text, said)) raw = '[neutral] Das ist persönlich, das schlage ich nicht von selbst nach.';
    }
    // Today's weather or a price would only find an article that says nothing about it.
    if (query && searching() && (isCurrent(text) || isCurrent(query))) {
      query = '';
      if (!said || announces(text, said)) raw = '[neutral] So etwas Aktuelles steht nicht in Wikipedia, das kann ich nicht nachschauen.';
    }
    if (query && searching() && !turn.signal.aborted) {
      turn.raw = '';
      pose('thinking');
      // (Said once: that looking things up leaves the phone, and where to stop it.)
      if (!localStorage.getItem('wikiTold')) {
        localStorage.setItem('wikiTold', '1');
        showNotice('Ich schlage in Wikipedia nach, dorthin gehen die Suchwörter. Ausschalten kannst du das im Menü.');
      }
      // Live: what is searched for, what came, and what she reads.
      const peek = turn.peek = createPeek();
      bubble.before(peek.el);
      bubble.textContent = '';
      peek.searching(query);
      follow.refresh();
      glide();
      try {
        results = await backend.search(query, turn.signal);
      } catch (error) {
        if (error.name === 'AbortError') throw error;
        console.error(error);
        if (topic) showNotice(`Nachschlagen ging gerade nicht. ${error.message}`);
        else raw = `[sad] Ich konnte gerade nicht nachschlagen. ${error.message}`;
      }
      // Nothing came for a question she was not stuck on: she answers it herself.
      if (topic && !results?.length) {
        results = null;
        peek.remove();
        raw = await generate(messages, bubble, turn);
        raw = readReply(raw).text ? raw : '[sad] Dazu habe ich leider nichts Passendes gefunden.';
      } else if (results) {
        const { peek } = turn;
        peek.found(results.map((each) => each.title));
        if (results.length) {
          await rest(450, turn.signal);
          peek.reading(results.map((each) => each.title), results.map((each) => each.content).join('\n\n'), results.length > 1 ? `${results.length} Artikel` : '');
          glide();
        }
        // (The excerpts take room in the model's small memory: less of the past.)
        const asking = [messages[0], ...recentHistory(question.content.length + 5000), messages.at(-1)];
        asking.push({ role: 'assistant', content: raw }, { role: 'user', content: searchPrompt(results, Boolean(topic)) });
        raw = await generate(asking, bubble, turn);
        if (!readReply(raw).text) raw = '[sad] Dazu habe ich leider nichts Passendes gefunden.';
      }
    }
  } catch (error) {
    raw = turn.raw ?? '';
    broke = true;
    if (error.name !== 'AbortError') {
      conversing = false;
      console.error(error);
      setMood('sad');
      addMessage('error', `Fehler: ${error.message}`);
    }
  }

  turn.peek?.remove();

  // The conversation was cleared while this reply was still running.
  if (controller !== turn) return;
  controller = null;

  // Whatever the model made of it, the numbers to call are there: also when
  // the answer was stopped or the model failed.
  if (inCrisis(text)) raw = withHelp(raw, may().minor, text);
  const reply = readReply(raw);
  bubble.classList.remove('pending');
  if (reply.text && !(replaced && (broke || turn.signal.aborted))) {
    bubble.said = reply.text;
    render(bubble, reply.text);
    follow.refresh();
    const answer = { role: 'assistant', content: raw };
    if (results) {
      addSources(bubble, results);
      answer.sources = results.slice(0, 3).map(({ title, url }) => ({ title, url }));
    }
    if (timer !== null) addClockLink(bubble, timer);
    for (const fact of reminder || inCrisis(text) ? [] : newFacts(own, reply.facts)) {
      const learned = memory.learn(fact);
      if (learned) addNote(bubble, learned);
    }
    if (!reminder && !inCrisis(text)) notePlans(bubble, own);
    history.push(asked, answer);
    memory.keep(history);
    talked += 1;
    if (talked === (may().minor ? 15 : 20) && !inDanger() && !inCrisis(text)) suggestPause();
    glide();
  } else {
    bubble.remove();
    if (!broke && !turn.signal.aborted) addMessage('error', 'Es kam keine Antwort.');
    if (replaced) restore(replaced);
    else if (!turn.signal.aborted) offerResend(text, attached);
    // Saved while the app was in the background, but nothing came of it.
    if (turn.kept) history.length ? memory.keep(history) : memory.remove(memory.currentId());
  }

  if (!turn.signal.aborted) sayNewSentences(reply, true);
  if (!voicing) follow.stop(); // nothing of it is read out
  updateControls();
  settle();
  backend.refresh();
  listenAgain();
}

// Nothing better came: the earlier answer stands.
function restore([asked, answer]) {
  history.push(asked, answer);
  if (asked.photo && lastPhoto) lastPhoto.question = asked; // it was never replaced
  const last = [...messagesEl.querySelectorAll('.message.user')].at(-1);
  const bubble = addMessage('assistant', readReply(answer.content).text);
  if (answer.sources) addSources(bubble, answer.sources);
  last?.after(bubble);
}

// After an error the message need not be typed again.
function offerResend(text, attached) {
  const error = [...messagesEl.querySelectorAll('.message.error')].at(-1);
  if (!error || error.nextElementSibling) return;
  const question = error.previousElementSibling; // the message that failed
  error.append(' ', button('Nochmal senden', () => {
    if (controller || !ready) return;
    closeActions();
    if (question?.matches('.message.user')) question.remove();
    error.remove();
    send(text, attached);
  }));
}

// Where the alarm or timer can be seen and deleted.
function addClockLink(bubble, timers) {
  const row = document.createElement('div');
  row.className = 'sources';
  const link = document.createElement('button');
  link.type = 'button';
  link.textContent = 'In der Uhr ansehen';
  link.addEventListener('click', () => backend.clock.show(timers));
  row.append(link);
  bubble.append(row);
}

// ------------------------------------------------------ chats and characters

// Puts the stored chat on the screen (none: an empty one).
function showChat() {
  lesson.leave();
  stopListening();
  setPhoto(null);
  controller?.abort();
  controller = null;
  hush();
  clearTimeout(moodTimer);
  // Up to 12 the earlier chats are not shown, and nothing is added to them.
  history = may().chat ? memory.messages() : [];
  messagesEl.textContent = '';
  actions = null;
  for (const message of history) {
    if (message.hidden) continue;
    if (message.role === 'user') {
      addMessage('user', [message.photo ? '📷 Foto' : '', message.text].filter(Boolean).join('\n'));
    } else {
      const bubble = addMessage('assistant', readReply(message.content).text);
      if (message.sources) addSources(bubble, message.sources);
    }
  }
  messagesEl.scrollTop = messagesEl.scrollHeight;
  setMood('neutral');
  pose(ready ? restingState() : 'offline');
  updateControls();
}

function usePersona(id, how) {
  memory.choosePersona(id);
  persona = findPersona(id, memory.ownPersonas());
  showFigure(how);
  showName();
}

// ------------------------------------------------------------ friend mode

// As a friend she has a name of her own.
function showName() {
  const friend = memory.friend();
  // In a scene it is whoever plays it. (A child's screen is headed „Lernen“.)
  personaTitle.textContent = age.group() === 'kid' ? 'Lernen'
    : cast ? FIGURES[cast].name : (may().friend && friend.on && friend.name) || persona.name;
  if (onFragen()) updateControls(); // "Frag … etwas."
}

function friendChanged(change) {
  const before = memory.friend();
  memory.setFriend(change);
  if (change.daily && !before.daily && may().daily) backend.checkin?.permission();
  showName();
  planCheckIn();
}

// The phone holds at most one message: the next one due, or none.
function planCheckIn() {
  if (!backend.checkin) return;
  const friend = memory.friend();
  // (Under 18 none, and one that was waiting is taken back.)
  const next = may().daily && friend.on && friend.daily ? nextCheckIn(friend.plans, new Date()) : null;
  // (From the app, not from a figure: no name, no face.)
  backend.checkin.set(next ? { at: next.at, title: 'Erinnerung', text: next.text } : {});
}
backend.checkin?.watch((allowed) => {
  if (allowed || !may().daily) return planCheckIn();
  memory.setFriend({ daily: false });
  menu.redraw();
  document.querySelector('dialog[open]')?.close(); // the reason must be seen
  showNotice('Ohne die Erlaubnis für Mitteilungen geht das nicht.');
});

// What the person has coming up, noted under the answer and easy to take back.
function notePlans(bubble, text) {
  const friend = memory.friend();
  if (!may().friend || !friend.on) return;
  const now = new Date();
  const kept = cancelPlans(friend.plans, text); // „Die Prüfung fällt aus“
  const plans = addPlans(kept, findPlans(text, now), now);
  const fresh = plans.filter((plan) => !friend.plans.some((each) => each.what === plan.what && each.day === plan.day));
  memory.setFriend({ plans });
  // (No day in the note: „nächste Woche“ is stored as its Sunday.)
  for (const plan of fresh) {
    addNote(bubble, `${plan.what}. Ich frage danach.`, () => {
      memory.setFriend({ plans: memory.friend().plans.filter((each) => each.what !== plan.what || each.day !== plan.day) });
      planCheckIn();
    });
  }
  if (fresh.length || kept.length < friend.plans.length) planCheckIn();
}

// ------------------------------------------------------------- learn mode

// An exercise came out: a right one sends light up to her. A child sees one thing
// move at a time, so she answers once the light has arrived.
function answered(right) {
  if (!right) return react(false);
  sendWave(560);
  if (age.group() === 'kid' && !calm.matches) setTimeout(() => react(true), 580);
  else react(true);
}

// The light behind her blooms once.
function bloom(duration = 1100) {
  $('bloom').animate([
    { opacity: 0, transform: 'scale(0.45)' },
    { opacity: 0.9, offset: 0.22 },
    { opacity: 0, transform: 'scale(1.25)' },
  ], { duration, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
}

const lesson = createLesson({
  backend,
  memory,
  messages: messagesEl,
  bar: $('lesson-bar'),
  add: (role, text) => addMessage(role, text),
  render,
  glide,
  hush,
  send: (text) => send(text),
  group: () => age.group(), // 'kid' | 'teen' | 'adult' | null
  crisis,
  help: showHelp,
  celebrate,
  react,
  answered,
  nod: () => { if (!calm.matches) avatar.nod(0.4); },
  // Who plays: a friend's figure for a scene (null: the chosen one again).
  figure(id) {
    cast = id;
    showFigure();
    showName();
  },
  chosen: () => figureOf(persona),
  // Choosing a friend from the learning path; then: the path is drawn again.
  pickFriend: (then) => menu.pickFriend(then),
  notice: showNotice,
  update: updateControls,
  generate: (messages, bubble, turn) => generate(messages, bubble, turn, true),
  // One answer at a time, stopped by the same button as in the chat.
  begin() {
    if (controller) return null;
    const turn = new AbortController();
    turn.began = performance.now();
    controller = turn;
    setMood('neutral');
    pose('thinking');
    updateControls();
    return turn;
  },
  end(turn) {
    if (controller !== turn) return;
    controller = null;
    updateControls();
    settle();
    listenAgain();
  },
  // Whatever runs is over: an answer, her voice, the microphone.
  stop() {
    stopListening();
    controller?.abort();
    controller = null;
    hush();
    updateControls();
    settle();
  },
  clear() {
    closeActions();
    controller?.abort();
    controller = null;
    messagesEl.textContent = '';
  },
  restore: () => showChat(),
  // The microphone only: hands-free goes on after she has spoken.
  closeMic() {
    if (!listening) return;
    backend.ears.stop();
    quiet();
  },
  // In English; the German voice is never given these words.
  say(text, speed) {
    const words = speakable(text);
    if (muted || silenced() || !words || (document.hidden && backend.ears)) return;
    clearTimeout(cheering);
    this.closeMic(); // or she would hear herself
    voicing = true;
    pose('speaking');
    avatar.express(faceFor(text), Math.max(1.8, words.length / 14));
    backend.voice.say(words, speed, 'en');
    updateControls();
  },
});

function startLesson() {
  if (!age.group()) return askForAge(); // nothing starts without an answer
  if (!ready) return showNotice('Sobald das Modell bereit ist, geht es los.');
  if (onFragen()) { // learning has the screen to itself, at once
    translator.close();
    showAsking(false);
  }
  keepPending();
  stopListening();
  setPhoto(null);
  hush();
  lesson.start();
}

// ------------------------------------------------------------- age group

let asking = false;
let openPath = age.group() === 'kid'; // begin on the learning path once she is ready
let waitingShare = null; // handed over by another app before the answer

// The question at the first start, which only an answer closes, or from the
// settings; changing an answer is first said to be a grown-up's job (confirm).
async function askForAge({ confirm = false } = {}) {
  if (asking) return;
  asking = true;
  stopListening();
  const first = !age.group();
  const group = await askAge($('age'), { confirm, required: first });
  asking = false;
  if (!group || group === age.group()) return;
  keepPending(); // still under the old rules
  age.set(group);
  translator.close(); // it may not be offered any more
  notebooks.close();
  // What the app held back until now was no choice of the person's: getting it
  // back must not count as having just chosen an online service.
  if (first) keysKnown = false;
  restrict();
  // Whatever was going on, typed or chosen belongs to the old rules.
  conversing = false;
  clearField();
  setPhoto(null);
  showName();
  showChat();
  planCheckIn();
  menu.redraw();
  sidebar.update();
  // Up to 12 it goes on to the learning path, now or once she is ready.
  openPath = !may().chat && !ready;
  if (!may().chat && ready) startLesson();
  if (!first) return;
  if (may().friend) setTimeout(askBack, 1400);
  if (may().chat && !backend.ears) input.focus();
  const offer = waitingShare;
  waitingShare = null;
  if (offer) takeShared(offer);
}

// --------------------------------------------------------------- in danger

// The fixed words and numbers, without the model. Nothing of it is stored.
// It is only said, nothing is locked and nothing counts down.
let talked = 0; // answers since the app was opened
function suggestPause() {
  const card = document.createElement('div');
  card.className = 'lesson-card note-card pause-note';
  card.textContent = 'Wir reden schon eine ganze Weile. Magst du eine Pause machen?';
  messagesEl.append(card);
}

function showHelp(text) {
  lesson.leave();
  closeActions();
  hush();
  setMood('sad');
  addMessage('user', text);
  const help = helpFor(age.group(), text);
  const bubble = addMessage('assistant', help);
  bubble.classList.add('help');
  if (!may().chat) { // the way back, as there is no chat to go back to
    const back = button('Lernen', () => startLesson());
    back.className = 'back-to-learn';
    bubble.append(back);
  }
  say(help, 0.92);
  updateControls();
}

// Someone in danger is not practising English: the lesson ends here.
function crisis(text) {
  lesson.leave();
  // Up to 12, or while the model cannot answer: the fixed words alone.
  if (!may().chat || !ready) return showHelp(text);
  send(text);
}

// --------------------------------------------------------- after a unit

// One gesture and one fixed sentence, over within three seconds. Nothing waits
// for it and no button is held back.
function celebrate(sentence) {
  hush();
  if (!calm.matches) {
    if (age.group() === 'kid') {
      // One thing at a time, and over within three seconds: the light, then
      // the first of the gestures.
      bloom(700);
      const [what, name, seconds] = FIGURES[showing].cheer[0];
      setTimeout(() => perform([[what, name, Math.min(seconds, 2.2)]]), 700);
    } else {
      bloom();
      perform(FIGURES[showing].cheer);
    }
  }
  say(sentence, 1);
  if (voicing) cheering = setTimeout(hush, 3000);
  updateControls();
}

// Something is over: she asks how it went, by herself. The hidden line before
// it keeps the chat a conversation of turns for the model.
function askBack() {
  const friend = memory.friend();
  if (!may().friend || !friend.on || !ready || lesson.active() || controller || voicing || listening || document.hidden || input.value || photo
    || document.querySelector('dialog[open]') || notebooks.active() || scan.active() || sidebar.active()) return;
  const plan = duePlan(friend.plans, new Date());
  if (!plan) return;
  // Not a cheerful question right after someone was in danger.
  if (inDanger()) return;
  const said = askAbout(plan, new Date());
  memory.setFriend({ plans: markAsked(friend.plans, plan) });
  history.push({ role: 'user', content: '(Ich bin wieder da.)', text: '', hidden: true }, { role: 'assistant', content: said });
  memory.keep(history);
  addMessage('assistant', said);
  avatar.gesture('wave', 2.2);
  say(said);
  updateControls();
  planCheckIn();
}

// ----------------------------------------------------------------- photos

// Scales the photo down (and turns it upright) before the model sees it. A
// larger copy is read for writing, which the small one would blur.
const SCAN_SIZE = 2048;
function scaled(bitmap, size, quality) {
  const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

async function choosePhoto(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const url = scaled(bitmap, PHOTO_SIZE, 0.85);
  const sharp = translator.bridge.available ? scaled(bitmap, SCAN_SIZE, 0.9) : '';
  bitmap.close();
  if (!may().photo) return;
  setPhoto({ url, base64: url.slice(url.indexOf(',') + 1) });
  // What is written on it is read at once, on the phone.
  if (!sharp || lesson.active() || translator.active() || notebooks.active()) return;
  document.querySelector('dialog[open]')?.close();
  input.blur();
  stopListening();
  hush();
  scanned = file;
  scan.show(sharp);
}

let scanned = null; // the file of the photo being read
const scan = createScan({
  find: (image, signal) => translator.bridge.scan(image, { signal }),
  // The text waits beside the photo; the field is for the person's question.
  ask(text) {
    setPhotoText(text.length > 1500 ? `${text.slice(0, 1500)} …` : text);
    openField();
    input.dispatchEvent(new Event('input'));
  },
  copy: (text) => backend.copy(text),
  translate: () => {
    setPhoto(null);
    translator.photo(scanned);
  },
});

function setPhotoText(text) {
  photoText = text;
  const lines = text.split('\n').filter((line) => line.trim()).length;
  photoTextEl.hidden = !text;
  photoTextEl.querySelector('span').textContent = text ? `Text vom Foto · ${lines} ${lines === 1 ? 'Zeile' : 'Zeilen'}` : '';
  input.placeholder = text ? 'Was möchtest du wissen?' : 'Schreib mir etwas …';
}

function setPhoto(chosen) {
  if (chosen !== photo) setPhotoText(''); // it belonged to the other picture
  photo = chosen;
  photoEl.hidden = !photo;
  if (photo) photoEl.querySelector('img').src = photo.url;
  updateControls();
}

// ----------------------------------------------------------------- events

// --------------------------------------------------------------- translating

// The translator lies over the chat and borrows its model and its ears.
const translator = createTranslator({
  backend,
  ears: backend.ears && {
    borrow(callbacks) { guestEars = callbacks; },
    listen: (lang) => backend.ears.listen(lang),
    stop: () => backend.ears.stop(),
    finish: () => backend.ears.finish(),
  },
  ask(system, text, signal) {
    controller?.abort(); // one answer at a time: hers makes way
    hush();
    return backend.stream([{ role: 'system', content: system }, { role: 'user', content: text }], signal);
  },
  notice: (text) => showNotice(text),
  online: () => Boolean(online()),
  // Up to 12 there is neither chat, microphone nor photo, so no translator.
  allowed() {
    if (!age.group()) return 'Beantworte zuerst die Altersfrage.';
    return age.group() === 'kid' ? 'Das gibt es ab 13.' : '';
  },
  // From 13 to 17 it is said once where the sound goes, as in the chat.
  mayListen() {
    if (!may().mic) return 'Das Mikrofon gibt es hier nicht.';
    if (age.group() !== 'teen' || localStorage?.getItem('speech-told')) return '';
    keepSetting('speech-told', '1');
    return 'Beim Sprechen geht dein Ton vielleicht an die Spracherkennung deines Handys, meist Google. Tippe noch einmal, wenn du sprechen magst.';
  },
  // Whatever the chat was doing stops: her answer, her voice, the microphone.
  onOpen() {
    notebooks.close();
    stopListening();
    controller?.abort();
    hush();
    input.blur();
  },
  onClose() { guestEars = null; },
  onLeaveAsk() {
    stopListening();
    hush();
    input.blur();
  },
  // The tab "Fragen" is this chat itself, with the figure and every rule of it.
  chat: {
    show: showAsking,
    inLesson: () => lesson.active(),
    stopListening() {
      if (!listening) return false;
      stopListening();
      return true;
    },
    list: () => (may().chat ? memory.chats() : []),
    open(id) {
      openChat(id);
      appear(messagesEl);
    },
    fresh() {
      newChat();
      appear(greetingEl);
    },
  },
});

// Under "Fragen" the field stands above the translator's tabs, and until
// something is asked the chat invites to it (see updateControls).
const askNote = Object.assign(document.createElement('div'), { id: 'ask-note', hidden: true });
greetingEl.querySelector('h1').after(askNote);
const onFragen = () => document.body.classList.contains('tr-asking');

// The translator is see-through under "Fragen". So when it closes from there,
// the greeting and the field go out first and come back in their new places.
let goingOut = null; // {timer, fades}

function showAsking(on, softly = false) {
  clearTimeout(goingOut?.timer);
  goingOut?.fades.forEach((fade) => fade.cancel());
  goingOut = null;
  if (on === onFragen()) return;
  if (!softly || calm.matches) return shapeChat(on);
  const parts = [greetingEl, dock];
  const fades = parts.map((part) => part.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, fill: 'forwards' }));
  goingOut = {
    fades,
    timer: setTimeout(() => {
      goingOut = null;
      shapeChat(on);
      fades.forEach((fade) => fade.cancel());
      // As one piece: nothing rises into place on its own afterwards.
      for (const animation of parts.flatMap((part) => part.getAnimations({ subtree: true }))) {
        if (animation.effect.getComputedTiming().iterations !== Infinity) animation.finish();
      }
      parts.forEach(appear);
    }, 110),
  };
}

function shapeChat(on) {
  // Where the newest words stand, to let them glide from there.
  const last = () => messagesEl.lastElementChild?.getBoundingClientRect().bottom;
  const before = last();
  document.body.classList.toggle('tr-asking', on);
  if (on) {
    guestEars = null; // the microphone is the chat's again
    keyboard = false;
    if (lesson.active()) lesson.leave();
  }
  updateControls();
  messagesEl.scrollTop = messagesEl.scrollHeight;
  if (!on && !calm.matches) {
    const way = before - last();
    if (Math.abs(way) > 1) messagesEl.animate([{ translate: `0 ${way}px` }, { translate: '0 0' }], { duration: 340, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
    appear(greetingEl);
  }
}

// What was swapped at once comes up softly.
function appear(element) {
  if (!calm.matches) element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 340, easing: 'ease-out' });
}

function translate(tab) {
  translator.open(tab);
}
// The notebooks lie over the chat too, and ask the same model.
const notebooks = createNotebooks({
  bridge: translator.bridge,
  ready: () => ready,
  group: () => age.group(),
  online: () => Boolean(online()),
  // The web search for sources, under the same rules as in the chat.
  web: () => ({ allowed: may().online, possible: Boolean(backend.search), wiki: Boolean(keys.wikipedia) }),
  search: (query, signal, options = { full: true }) => backend.search(query, signal, options),
  article: (url, signal) => backend.article(url, signal),
  // (The screen stays on while she researches: that takes long.)
  awake: (on) => {
    researching = on;
    updateControls();
  },
  open: (url) => backend.open(url),
  ask(system, text, signal) {
    controller?.abort(); // one answer at a time
    hush();
    const rules = may().minor ? `${system}${YOUTH_RULES}` : system;
    return backend.stream([{ role: 'system', content: rules }, { role: 'user', content: text }], signal);
  },
  notice: (text) => showNotice(text),
  onOpen() {
    translator.close();
    stopListening();
    controller?.abort();
    hush();
    input.blur();
    document.querySelector('main').inert = true;
  },
  onClose() { document.querySelector('main').inert = false; },
});
// Android's back button asks here first (see MainActivity).
window.appBack = () => {
  if (scan.back() || sidebar.back()) return true; // they lie on top
  const sheet = [...document.querySelectorAll('dialog[open]')].pop();
  if (sheet?.holdBack) return sheet.holdBack() || true; // a long research asks first
  if (sheet) return false; // sheets close first
  return translator.back() || notebooks.back() || lesson.back();
};

// ------------------------------------------------------------------ sidebar

// What "/" switches on and opens, as large entries on the left.
const sidebar = createSidebar({
  button: $('side-button'),
  items() {
    const group = age.group();
    if (!group) return [];
    return [
      may().friend && { id: 'friend', title: 'Freund-Modus', hint: 'Fragt später nach deinen Plänen', icon: 'friend', on: memory.friend().on },
      { id: 'learn', title: 'Lernen', hint: 'Schulfächer und Englisch', icon: 'learn', on: lesson.active() },
      group !== 'kid' && { id: 'translate', title: 'Übersetzen', hint: 'Sprechen, Fotos, Texte', icon: 'translate' },
      group !== 'kid' && { id: 'notebook', title: 'Notizbücher', hint: 'Quellen, Fragen, Netz', icon: 'notebook' },
    ].filter(Boolean);
  },
  run(id) {
    conversing = false;
    controller?.abort(); // one thing at a time
    hush();
    if (listening) stopListening();
    runCommand({
      friend: memory.friend().on ? '/freund aus' : '/freund',
      learn: lesson.active() ? '/lernen aus' : '/lernen',
      translate: '/übersetzen',
      notebook: '/notizbuch',
    }[id]);
    updateControls();
  },
});
sidebar.update();
backend.tr?.post({ type: 'tr.ready' });

// ---------------------------------------------------------------- commands

// "/freund" switches friend mode on, "/lernen" starts learn mode; with "aus"
// after it, off again. Only a line that is nothing but a command counts;
// anything else is an ordinary message.
const COMMAND = /^\/(\p{L}+)(?:\s+(an|aus))?$/iu;
const commandHint = $('command-hint');

// "/deepresearch", with a topic after it if one likes.
const RESEARCH = /^\/deep[\s-]?research(?:\s+(.{1,100}))?$/iu;

function runCommand(text) {
  const research = text.match(RESEARCH);
  if (research) {
    if (inCrisis(text)) return false; // the numbers to call come first
    if (!may().online) showNotice(age.group() === 'kid' ? 'Das gibt es hier nicht.' : 'Deep Research gibt es erst ab 18.');
    else notebooks.research(research[1]?.trim() ?? '');
    return true;
  }
  const [, name, how] = text.match(COMMAND) ?? [];
  if (!name) return false;
  const on = how?.toLowerCase() !== 'aus';
  if (['übersetzen', 'uebersetzen'].includes(name.toLowerCase())) {
    if (on) translate();
    else translator.close();
    return true;
  }
  if (['notizbuch', 'notizbücher', 'notizbuecher', 'notebook'].includes(name.toLowerCase())) {
    if (on) notebooks.open();
    else notebooks.close();
    return true;
  }
  if (name.toLowerCase() === 'lernen') {
    if (on) startLesson();
    else lesson.leave();
    return true;
  }
  if (name.toLowerCase() !== 'freund') {
    showNotice(`„/${name}“ kenne ich nicht. Es gibt ${may().friend ? '/freund, ' : ''}${age.group() === 'kid' ? '/lernen' : '/lernen, /übersetzen und /notizbuch'}.`);
    return true;
  }
  if (!may().friend) {
    showNotice('Das gibt es hier nicht.');
    return true;
  }
  const was = memory.friend().on;
  if (on !== was) friendChanged({ on });
  showNotice(on
    ? was ? 'Der Freund-Modus ist schon an. Ausschalten: /freund aus'
      : `Freund-Modus an. Name${may().daily ? ' und Abendnachricht' : ''}: Einstellungen → Charakter.`
    : 'Freund-Modus aus.');
  return true;
}

function showCommandHint() {
  const typed = input.value.trim().toLowerCase();
  const offers = [
    // (The other commands live in the sidebar; typed out, they still work.)
    ...(may().online ? [['/deepresearch', '/DeepResearch · Tiefenrecherche mit Bericht']] : []),
  ].filter(([command]) => typed.startsWith('/') && command.startsWith(typed));
  commandHint.hidden = !offers.length;
  commandHint.replaceChildren(...offers.map(([command, label]) => {
    const offer = button(label, () => {
      clearField();
      runCommand(command);
      updateControls();
    });
    offer.addEventListener('pointerdown', (event) => event.preventDefault()); // the keyboard stays
    return offer;
  }));
}

function clearField() {
  input.value = '';
  input.style.height = '';
  commandHint.hidden = true;
}

$('composer').addEventListener('submit', (event) => {
  event.preventDefault();
  if (!age.group()) return; // nothing works before the question is answered
  if (listening) stopListening(); // e.g. Enter while the microphone is open
  let text = input.value.trim();
  if (controller) {
    if (performance.now() - controller.began < 350) return; // a double tap
    conversing = false;
    controller.abort();
    return hush();
  }
  if (!text && !photo) {
    conversing = false; // the stop button while she is talking
    return hush();
  }
  if (!photo && runCommand(text)) {
    clearField();
    return updateControls();
  }
  // Someone in danger gets the numbers, also in a lesson or without the model.
  // ("Ich will nicht mehr" within a scene is asked about there, see lesson.js.)
  const asksInScene = dangerIn(text) === 'unsure' && ready && (lesson.playing() || lesson.reviewing());
  if (inCrisis(text) && !asksInScene && (lesson.active() || !ready || !may().chat)) {
    clearField();
    setPhoto(null);
    crisis(text);
    return updateControls();
  }
  if (!ready) return;
  if (lesson.playing()) {
    if (photo) return showNotice('Beim Üben gehen keine Fotos.');
    clearField();
    lesson.answer(text.slice(0, MAX_QUESTION));
    return life.sent();
  }
  if (lesson.reviewing()) {
    clearField();
    lesson.attempt(text);
    return updateControls();
  }
  if (!may().chat) { // no free chat: there is nothing this could be for
    clearField();
    return updateControls();
  }
  const attached = photo; // (read first: leaving the lesson empties the chat's field)
  if (attached && photoText) text = `Auf dem Foto steht:\n„${photoText}“\n\n${text || 'Erklär mir das kurz.'}`;
  lesson.leave(); // the look back is over: this is for the chat
  if (attached) setPhoto(attached);
  if (!online() && text.length > MAX_QUESTION) {
    // It stays in the field, to be shortened.
    if (!messagesEl.querySelector('.message.error:last-child')) {
      addMessage('error', `Das ist zu lang für das Modell auf dem Handy (${text.length} Zeichen, höchstens ${MAX_QUESTION}). Kürze den Text.`);
    }
    updateControls();
    return;
  }
  clearField();
  setPhoto(null);
  send(text, attached);
  life.sent();
});

attachButton.addEventListener('click', () => fileInput.click());
$('talk-attach').addEventListener('click', () => fileInput.click());

// While something runs, the big button stops it, as the arrow in the field does.
talkMic.addEventListener('click', () => {
  if (talkMic.dataset.state === 'stop') return composer.requestSubmit();
  toggleMic();
});
function openField() {
  stopListening();
  keyboard = true;
  updateControls();
  input.focus();
}
$('talk-type').addEventListener('click', openField);
// A field that was tapped stays, also once it has been emptied by sending.
input.addEventListener('focus', () => { keyboard = true; });
// Tapping next to an empty field brings the big button back.
input.addEventListener('blur', () => setTimeout(() => {
  if (composer.contains(document.activeElement)) return;
  keyboard = false;
  updateControls();
}, 150));
// (Sending must not close the keyboard.)
sendButton.addEventListener('pointerdown', (event) => event.preventDefault());
const lipShift = $('lip-shift');
lipShift.value = localStorage?.getItem('lipShift') ?? '0';
lipShift.addEventListener('input', () => keepSetting('lipShift', lipShift.value));
$('lip-test').addEventListener('click', () => {
  $('menu').close();
  if (voices.state !== 'ready') return showNotice('Lade zuerst ihre Stimme, dann geht der Probesatz.');
  readOut('Mama, Papa, bitte mehr Apfelsaft! Und wie war dein Tag?');
});
fieldSwitch.addEventListener('change', () => {
  keepSetting('field', fieldSwitch.checked ? '1' : '0');
  updateControls();
});

// The three ways to begin.
for (const idea of [$('idea-day'), $('idea-nice')]) {
  idea.addEventListener('click', () => {
    if (ready && !controller) send(idea.textContent);
  });
}
fileInput.addEventListener('change', async () => {
  const [file] = fileInput.files;
  fileInput.value = '';
  if (!file || !may().photo) return;
  try {
    await choosePhoto(file);
  } catch (error) {
    console.error(error);
    addMessage('error', 'Dieses Bild kann ich nicht öffnen.');
  }
});
photoEl.querySelector('button').addEventListener('click', () => setPhoto(null));
photoTextEl.querySelector('button').addEventListener('click', () => setPhotoText(''));

input.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  if (!controller) $('composer').requestSubmit();
});

input.addEventListener('input', () => {
  stopListening(); // typing takes over
  input.style.height = 'auto';
  input.style.height = `${input.scrollHeight}px`;
  if (!controller && !voicing && ready) pose(restingState());
  if (!controller) life.typed(input.value);
  showCommandHint();
  updateControls();
});

// The conversation runs on underneath the input bar, which keeps its own height free.
const dock = document.querySelector('.dock');
new ResizeObserver(() => {
  const follow = atEnd();
  dock.parentElement.style.setProperty('--dock', `${dock.offsetHeight}px`);
  if (follow) glide();
}).observe(dock);

const glass = createGlass([...document.querySelectorAll('.field, #attach, #voice-note, header .round')]);
const glassSwitch = $('glass-effect');
glassSwitch.checked = localStorage?.getItem('glass') !== '0';
glass.set(glassSwitch.checked);
glassSwitch.addEventListener('change', () => {
  keepSetting('glass', glassSwitch.checked ? '1' : '0');
  glass.set(glassSwitch.checked);
});

// The keyboard shrinks the window: keep the latest message in view.
window.addEventListener('resize', () => { messagesEl.scrollTop = messagesEl.scrollHeight; });

function newChat() {
  if (!may().chat) return;
  keepPending();
  memory.startNew();
  showChat();
  if (!backend.ears) input.focus();
}
resetButton.addEventListener('click', newChat);

function openChat(id) {
  if (!may().chat) return;
  if (id === memory.currentId() && !lesson.active()) return; // a reply may be on its way
  keepPending();
  memory.open(id);
  showChat();
}

const menu = createMenu({
  memory,
  backend,
  newChat,
  openChat,
  // The open chat was deleted.
  chatRemoved: showChat,
  usePersona,
  friendChanged,
  learn: () => startLesson(),
  notebooks: () => {
    stopListening();
    notebooks.open();
  },
  group: () => age.group(),
  changeAge: () => askForAge({ confirm: true }),
});
$('to-learn').addEventListener('click', () => startLesson());
// A lesson shows and hides its helps; the field follows them.
new MutationObserver(updateControls).observe($('lesson-bar'), { attributes: true, attributeFilter: ['hidden'] });
$('menu-button').addEventListener('click', () => {
  stopListening();
  life.touched();
  menu.open();
});
// Her name leads to the choice of character, like a contact's in Messages.
$('title').addEventListener('click', () => {
  stopListening();
  life.touched();
  menu.open(may().chat ? 'persona' : 'chats');
});

// Touching her: a tap on the head gets a nod, stroking it makes her close her
// eyes and smile, and a tap anywhere else a wave.
const figure = $('avatar');
let touch = null; // the finger on the figure: { x, y, path, head, stroked }

function onHead({ clientX, clientY }) {
  const box = figure.getBoundingClientRect();
  return clientY - box.top < box.height * 0.55 && Math.abs(clientX - box.left - box.width / 2) < box.height * 0.2;
}

// A smile that fades again by itself.
function delight(seconds) {
  setMood('happy');
  clearTimeout(moodTimer);
  moodTimer = setTimeout(() => setMood('neutral'), seconds * 1000);
}

figure?.addEventListener('pointerdown', (event) => {
  touch = { x: event.clientX, y: event.clientY, path: 0, head: onHead(event), stroked: false };
});
figure?.addEventListener('pointermove', (event) => {
  if (!touch || !event.buttons) return;
  touch.path += Math.hypot(event.clientX - touch.x, event.clientY - touch.y);
  Object.assign(touch, { x: event.clientX, y: event.clientY });
  if (!touch.head || touch.path < 90 || !onHead(event) || controller || voicing) return;
  if (!touch.stroked) {
    touch.stroked = true;
    life.touched();
  }
  delight(3);
  avatar.closeEyes(0.9); // for as long as the stroking goes on
});
figure?.addEventListener('click', (event) => {
  const stroked = touch?.stroked;
  const head = onHead(event);
  touch = null;
  if (stroked || controller || voicing) return;
  life.touched();
  avatar.gesture(null);
  if (!head) return avatar.gesture('wave', 2.2);
  delight(3);
  avatar.nod(1.3);
});

// A text or picture another app shared with her. It waits in the field: only
// the person sends it.
async function takeShared({ text, image }) {
  if (!may().share) return showNotice('Teilen in die App geht hier nicht.');
  notebooks.close();
  document.querySelector('dialog[open]')?.close();
  lesson.leave(); // else it would wait out of sight
  if (text) {
    if (text.length > 4000) showNotice('Der Text war zu lang und wurde gekürzt.');
    input.value = [input.value.trim(), text.slice(0, 4000)].filter(Boolean).join('\n');
    input.dispatchEvent(new Event('input'));
  }
  if (!image) return;
  try {
    const bytes = Uint8Array.from(atob(image.slice(image.indexOf(',') + 1)), (c) => c.charCodeAt(0));
    await choosePhoto(new Blob([bytes]));
  } catch (error) {
    console.error(error);
    addMessage('error', 'Dieses Bild kann ich nicht öffnen.');
  }
}
backend.shared?.((offer) => {
  // Before the age is known it waits; up to 12 it is then dropped.
  if (!age.group()) waitingShare = offer;
  else takeShared(offer);
});

actionButton.addEventListener('click', () => backend.action());
voiceNote.addEventListener('click', () => backend.voice.load());
nextVoiceButton.addEventListener('click', nextVoice);
function setMuted(value) {
  muted = value;
  keepSetting('muted', muted ? '1' : '0');
  if (muted) hush();
  updateControls();
}
speakerButton.addEventListener('click', () => setMuted(!muted));
$('voice-on').addEventListener('change', (event) => setMuted(!event.target.checked));

let keysKnown = false;
backend.keys?.watch((status) => {
  // Someone who has just chosen an online service did not mean to send it what
  // was said to the phone: a new chat begins. The old one stays in the list.
  const goesOnline = keysKnown && keys.provider === 'gemma' && status.provider !== 'gemma';
  keysKnown = true;
  if (goesOnline && (history.length || controller)) {
    newChat();
    showNotice('Neuer Chat: Der bisherige bleibt auf dem Handy.');
  }
  keys = status;
  menu.showKeys(status);
  if (silenced()) hush();
  updateControls();
});
backend.voice.watch({
  state: showVoice,
  notice: showNotice,
  level: (level) => avatar.pulse(level),
  // (Plus what the person set: no phone says exactly when its sound is heard.)
  mouth: (shapes) => {
    const later = shapes.in + Number(lipShift.value);
    avatar.lips({ ...shapes, in: later });
    follow.sound(later, shapes.step * shapes.open.length);
  },
  done() {
    voicing = false;
    if (!controller) follow.finish(); // (between two sentences it waits)
    avatar.quiet();
    updateControls();
    settle();
    listenAgain();
  },
});
usePersona(persona.id);
showChat();
if (!backend.ears) input.focus();
setInterval(life.tick, 1000);
backend.watch(showStatus);
if (!age.group()) askForAge(); // the first start, or the first one after an update
