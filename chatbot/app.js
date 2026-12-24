import { createAvatar } from './avatar.js';
import { gestureFor } from './hands.js';
import { createBackend } from './backend.js';

// Keeps the conversation within the model's context window.
const HISTORY_LIMIT = 20;
const HISTORY_CHARS = 6000;

const SYSTEM_PROMPT = `Du bist eine warmherzige Gesprächspartnerin, die lokal auf dem Gerät der Person läuft. \
Du wirst als leuchtende Figur dargestellt und deine Antworten werden mit einer Frauenstimme vorgelesen. \
Antworte auf Deutsch, außer die Person wünscht eine andere Sprache. Sprich natürlich, herzlich und eher kurz. \
Verwende keine Emojis und schreibe Formeln als normalen Text, ohne LaTeX.
Beginne jede Antwort mit genau einem dieser Tags, passend zu deiner Stimmung: \
[neutral] [happy] [surprised] [sad] [thinking]. Verwende die Tags sonst nirgends.`;

// Only added when a search key is entered. The examples are needed: without
// them the small model often claims it cannot know current things.
const SEARCH_RULES = `
Du hast eine Internetsuche. Du benutzt sie NUR für Dinge, die sich ändern: Wetter, Nachrichten, Sportergebnisse, \
Preise und Kurse, Öffnungszeiten, Termine, Orte in der Nähe, oder wenn die Person dich ausdrücklich bittet zu suchen. \
Dann besteht deine ganze Antwort nur aus [suche] und Suchwörtern.
Alles andere beantwortest du selbst, ohne [suche]: Gespräche, Gefühle, Allgemeinwissen, Rechnen, Rezepte, Witze, Geschichten.
Beispiele:
Frage: Was kostet Gold gerade? Antwort: [suche] Goldpreis aktuell
Frage: Such mir ein Kino in Köln. Antwort: [suche] Kino Köln
Frage: Wann hat Lidl am Sonntag offen? Antwort: [suche] Lidl Öffnungszeiten Sonntag
Frage: Wie koche ich Reis? Antwort: [happy] Ganz einfach: Reis waschen, mit der doppelten Menge Salzwasser aufkochen und zugedeckt quellen lassen.
Frage: Wie heißt die Hauptstadt von Spanien? Antwort: [neutral] Das ist Madrid.
Frage: Erzähl mir was Lustiges. Antwort: [happy] Warum können Geister so schlecht lügen? Weil man durch sie hindurchsieht.`;

const PHOTO_QUESTION = 'Was ist auf diesem Foto zu sehen?';
const PHOTO_SIZE = 1024; // longest side in pixels

const MOOD_TAG = /\[(neutral|happy|surprised|sad|thinking)\]\s*/gi;

const $ = (id) => document.getElementById(id);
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
const attachButton = $('attach');
const fileInput = $('file');
const photoEl = $('photo');
const settingsButton = $('settings-button');
const settingsEl = $('settings');
const backend = createBackend();

let avatar;
try {
  avatar = createAvatar($('avatar'));
} catch (error) {
  console.error(error);
  $('avatar').replaceWith(Object.assign(document.createElement('p'), {
    className: 'no-avatar',
    textContent: 'Die Figur kann nicht angezeigt werden (WebGL2 fehlt). Der Chat funktioniert trotzdem.',
  }));
  avatar = { setState() {}, setBusy() {}, setMood() {}, pulse() {}, gesture() {} };
}

// The figure and the glow behind it always share the same mood.
function setMood(mood) {
  avatar.setMood(mood);
  document.body.dataset.mood = mood;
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
let gestures = 0; // made so far, to vary them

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
  if (voices.state !== 'ready' || muted || !/\p{L}|\d/u.test(words)) return;
  voicing = true;
  avatar.setState('speaking');
  backend.voice.say(words, speed);
}

// The first words go to the voice at the first pause, so that it starts along
// with the text; after that whole sentences, which sound better.
function sayNewSentences(text, final = false) {
  const rest = text.slice(spoken);
  // (Not after a digit: "am 3. Mai" is one sentence.)
  const pause = spoken
    ? /(?<!\d)[.!?…]+["“”)]*(?=\s)|\n/g
    : /(?<!\d)[.!?…,;:–]+["“”)]*(?=\s)|\n/g;
  const ends = [...rest.matchAll(pause)].map((m) => m.index + m[0].length);
  const found = spoken ? ends.at(-1) : ends.find((end) => end >= 8); // "Oh," alone is too short
  const cut = final ? rest.length : found ?? 0;
  if (!cut) return;
  // Wait for an open code block to close, so that none of it is read out.
  if (!final && text.slice(0, spoken + cut).split('```').length % 2 === 0) return;
  spoken += cut;
  const part = rest.slice(0, cut);
  const counted = part.match(/^\s*([123])\. /)?.[1]; // a numbered list
  // The hands keep roughly the pace of the voice (about 14 letters a second).
  const gesture = counted ? ['one', 'two', 'three'][counted - 1]
    : gestureFor(part, document.body.dataset.mood, gestures++);
  avatar.gesture(gesture, Math.max(1.8, part.length / 14));
  say(part);
}

function hush() {
  avatar.gesture(null);
  if (!voicing) return;
  voicing = false;
  backend.voice.hush();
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
  localStorage?.setItem('muted', '0');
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
  if (controller || voicing) return;
  avatar.setState(ready ? restingState() : 'offline');
  clearTimeout(moodTimer);
  moodTimer = setTimeout(() => setMood('neutral'), 8000);
  updateControls();
}

let history = [];
let ready = false;
let welcomed = false; // the figure has waved hello
let controller = null;
let moodTimer = 0;
let keys = { tavily: false, elevenlabs: false };
let photo = null; // { url, base64 } chosen for the next message

// ------------------------------------------------------------- connection

function showStatus({ state, text, hint = '', action = '' }) {
  statusEl.dataset.kind = { ready: 'ok', missing: 'warn', busy: 'warn' }[state] ?? 'off';
  statusEl.textContent = text;
  hintEl.textContent = hint;
  hintEl.hidden = !hint;
  hintEl.classList.toggle('command', hint.startsWith('ollama '));
  actionButton.textContent = action;
  actionButton.hidden = !action;
  setupEl.hidden = !hint && !action;
  if (state === 'ready' && !welcomed) {
    welcomed = true;
    avatar.gesture('wave', 2.6);
  }
  ready = state === 'ready';
  if (!controller && !voicing) avatar.setState(ready ? restingState() : 'offline');
  updateControls();
}

const restingState = () => (input.value.trim() ? 'listening' : 'idle');

function updateControls() {
  avatar.setBusy(controller !== null);
  const busy = controller !== null || (voicing && !input.value.trim());
  sendButton.toggleAttribute('data-busy', busy);
  sendButton.setAttribute('aria-label', busy ? 'Stopp' : 'Senden');
  sendButton.disabled = !busy && (!ready || !(input.value.trim() || photo));
  attachButton.disabled = !ready;
  settingsButton.hidden = !backend.keys;
  resetButton.hidden = messagesEl.childElementCount === 0;
  greetingEl.hidden = !ready || messagesEl.childElementCount > 0;
  speakerButton.hidden = voices.state !== 'ready';
  speakerButton.toggleAttribute('data-muted', muted);
  speakerButton.setAttribute('aria-label', muted ? 'Stimme einschalten' : 'Stimme ausschalten');
  nextVoiceButton.hidden = voices.state !== 'ready' || voices.count < 2;
  const choosing = showingChoice && voices.state === 'ready';
  voiceNote.hidden = !ready || !(notice || choosing || ['missing', 'downloading', 'error'].includes(voices.state));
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

function addMessage(role, text = '', image = null) {
  const element = document.createElement('div');
  element.className = `message ${role}`;
  render(element, text);
  if (image) element.prepend(Object.assign(new Image(), { src: image, alt: 'Dein Foto' }));
  messagesEl.append(element);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return element;
}

// Strips mood tags (also a half-streamed one) and reports the latest mood.
// A reply that begins with [suche] asks for a web search instead.
function readReply(raw) {
  const tags = [...raw.matchAll(MOOD_TAG)];
  const mood = tags.at(-1)?.[1].toLowerCase();
  const text = raw.replace(MOOD_TAG, '').replace(/\[[a-z]{0,9}$/i, '').trimStart();
  const [before, ...after] = text.split(/\[suche\]/i);
  if (!after.length) return { text, mood, query: '' };
  // A tag later in an answer is a slip of the model: drop it and what follows.
  if (before.trim()) return { text: before.trimEnd(), mood, query: '' };
  return { text: '', mood, query: after[0].trim().split('\n')[0].slice(0, 200) };
}

function searchPrompt(results) {
  const list = results.map((r, i) => `${i + 1}. ${r.title}: ${r.content}`).join('\n');
  return `Suchergebnisse aus dem Internet:\n${list || '(nichts gefunden)'}\n\n`
    + 'Beantworte jetzt meine Frage mit diesen Ergebnissen, kurz, ohne Links und ohne [suche]. '
    + 'Wenn sie nicht passen, sag das ehrlich.';
}

function addSources(bubble, results) {
  const list = Object.assign(document.createElement('div'), { className: 'sources' });
  for (const { title, url } of results.slice(0, 3)) {
    if (!/^https?:\/\//i.test(url)) continue;
    const link = Object.assign(document.createElement('button'), {
      type: 'button',
      textContent: new URL(url).hostname.replace(/^www\./, ''),
      title,
    });
    link.addEventListener('click', () => backend.open(url));
    list.append(link);
  }
  bubble.append(list);
}

function systemPrompt() {
  const today = new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return `${SYSTEM_PROMPT}${backend.search && keys.tavily ? SEARCH_RULES : ''}\nHeute ist ${today}.`;
}

// The most recent messages that still fit, always starting with a question.
function recentHistory() {
  let recent = history.slice(-HISTORY_LIMIT);
  const size = () => recent.reduce((total, message) => total + message.content.length, 0);
  while (recent.length && size() > HISTORY_CHARS) recent = recent.slice(2);
  return recent;
}

// Streams one answer of the model into the bubble.
async function generate(messages, bubble, turn) {
  let raw = '';
  let text = '';
  let painting = 0;
  // The text is drawn at most once per screen refresh, however fast it arrives.
  const paint = () => {
    painting = 0;
    const atBottom = messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 60;
    bubble.classList.remove('pending');
    render(bubble, text);
    if (atBottom) messagesEl.scrollTop = messagesEl.scrollHeight;
  };
  spoken = 0;
  try {
    for await (const piece of backend.stream(messages, turn.signal)) {
      raw += piece;
      const reply = readReply(raw);
      if (reply.mood) setMood(reply.mood);
      if (!reply.text) continue;
      text = reply.text;
      painting ||= requestAnimationFrame(paint);
      avatar.setState('speaking');
      if (!voicing) avatar.pulse(); // with voice, the figure follows the sound
      sayNewSentences(text);
    }
  } finally {
    if (painting) {
      cancelAnimationFrame(painting);
      paint();
    }
  }
  return raw;
}

async function send(text, attached = null) {
  hush();
  clearTimeout(moodTimer);
  const turn = new AbortController();
  controller = turn;
  const question = { role: 'user', content: text || PHOTO_QUESTION };
  if (attached) question.image = attached.base64;
  addMessage('user', text, attached?.url);
  const bubble = addMessage('assistant pending');
  setMood('neutral');
  avatar.setState('thinking');
  updateControls();

  let raw = '';
  let results = null;
  try {
    const messages = [{ role: 'system', content: systemPrompt() }, ...recentHistory(), question];
    raw = await generate(messages, bubble, turn);
    const { query } = readReply(raw);
    if (query && backend.search && keys.tavily && !turn.signal.aborted) {
      bubble.textContent = `Ich suche im Internet: ${query}`;
      avatar.setState('thinking');
      results = await backend.search(query, turn.signal);
      messages.push({ role: 'assistant', content: raw }, { role: 'user', content: searchPrompt(results) });
      raw = await generate(messages, bubble, turn);
      if (!readReply(raw).text) raw = '[sad] Dazu habe ich leider nichts Passendes gefunden.';
    }
  } catch (error) {
    if (error.name !== 'AbortError') {
      console.error(error);
      setMood('sad');
      addMessage('error', `Fehler: ${error.message}`);
    }
  }

  // The conversation was cleared while this reply was still running.
  if (controller !== turn) return;
  controller = null;

  const reply = readReply(raw);
  bubble.classList.remove('pending');
  if (reply.text) {
    render(bubble, reply.text);
    if (results) addSources(bubble, results);
    history.push(question, { role: 'assistant', content: raw });
  } else {
    bubble.remove();
  }

  if (!turn.signal.aborted) sayNewSentences(reply.text, true);
  updateControls();
  settle();
  backend.refresh();
}

// ----------------------------------------------------------------- photos

// Scales the photo down (and turns it upright) before the model sees it.
async function choosePhoto(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, PHOTO_SIZE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const url = canvas.toDataURL('image/jpeg', 0.85);
  setPhoto({ url, base64: url.slice(url.indexOf(',') + 1) });
}

function setPhoto(chosen) {
  photo = chosen;
  photoEl.hidden = !photo;
  if (photo) photoEl.querySelector('img').src = photo.url;
  updateControls();
}

// ----------------------------------------------------------------- events

$('composer').addEventListener('submit', (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (controller) {
    controller.abort();
    return hush();
  }
  if (!text && !photo) return hush();
  if (!ready) return;
  input.value = '';
  input.style.height = '';
  const attached = photo;
  setPhoto(null);
  send(text, attached);
});

attachButton.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', async () => {
  const [file] = fileInput.files;
  fileInput.value = '';
  if (!file) return;
  try {
    await choosePhoto(file);
  } catch (error) {
    console.error(error);
    addMessage('error', 'Dieses Bild kann ich nicht öffnen.');
  }
});
photoEl.querySelector('button').addEventListener('click', () => setPhoto(null));

settingsButton.addEventListener('click', () => settingsEl.showModal());
// Only filled fields change something.
settingsEl.addEventListener('submit', () => {
  const values = {};
  for (const name of ['elevenlabs', 'tavily']) {
    const value = $(`key-${name}`).value.trim();
    if (value) values[name] = value;
    $(`key-${name}`).value = '';
  }
  if (Object.keys(values).length) backend.keys.save(values);
});
for (const name of ['elevenlabs', 'tavily']) {
  $(`set-${name}`).addEventListener('click', () => backend.keys.save({ [name]: '' }));
}
$('settings-close').addEventListener('click', () => settingsEl.close());
for (const link of settingsEl.querySelectorAll('[data-url]')) {
  link.addEventListener('click', () => backend.open(link.dataset.url));
}

input.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  if (!controller) $('composer').requestSubmit();
});

input.addEventListener('input', () => {
  input.style.height = 'auto';
  input.style.height = `${input.scrollHeight}px`;
  if (!controller && !voicing && ready) avatar.setState(restingState());
  updateControls();
});

// The keyboard shrinks the window: keep the latest message in view.
window.addEventListener('resize', () => { messagesEl.scrollTop = messagesEl.scrollHeight; });

resetButton.addEventListener('click', () => {
  setPhoto(null);
  controller?.abort();
  controller = null;
  hush();
  clearTimeout(moodTimer);
  history = [];
  messagesEl.textContent = '';
  setMood('neutral');
  avatar.setState(ready ? restingState() : 'offline');
  updateControls();
  input.focus();
});

// A tap on the figure makes it wave.
$('avatar')?.addEventListener('click', () => {
  if (controller || voicing) return;
  avatar.gesture(null);
  avatar.gesture('wave', 2.2);
});

actionButton.addEventListener('click', () => backend.action());
voiceNote.addEventListener('click', () => backend.voice.load());
nextVoiceButton.addEventListener('click', nextVoice);
speakerButton.addEventListener('click', () => {
  muted = !muted;
  localStorage?.setItem('muted', muted ? '1' : '0');
  if (muted) hush();
  updateControls();
});

backend.keys?.watch((status) => {
  keys = status;
  for (const name of ['elevenlabs', 'tavily']) {
    $(`set-${name}`).hidden = !keys[name];
    $(`key-${name}`).placeholder = keys[name] ? 'gespeichert (neu eingeben zum Ändern)' : 'Schlüssel einfügen';
  }
});
backend.voice.watch({
  state: showVoice,
  notice: showNotice,
  level: (level) => avatar.pulse(level),
  done() {
    voicing = false;
    updateControls();
    settle();
  },
});
backend.watch(showStatus);
