import { createAvatar } from './avatar.js';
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
  avatar = { setState() {}, setMood() {}, pulse() {} };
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
// (Android's WebView has no localStorage unless the app switches it on.)
let muted = localStorage?.getItem('muted') === '1';
let voicing = false; // the figure is talking
let spoken = 0; // characters of the current reply already sent to the voice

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
  say(rest.slice(0, cut));
}

function hush() {
  if (!voicing) return;
  voicing = false;
  backend.voice.hush();
  settle();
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
let controller = null;
let moodTimer = 0;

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
  ready = state === 'ready';
  if (!controller && !voicing) avatar.setState(ready ? restingState() : 'offline');
  updateControls();
}

const restingState = () => (input.value.trim() ? 'listening' : 'idle');

function updateControls() {
  const busy = controller !== null || (voicing && !input.value.trim());
  sendButton.toggleAttribute('data-busy', busy);
  sendButton.setAttribute('aria-label', busy ? 'Stopp' : 'Senden');
  sendButton.disabled = !busy && (!ready || !input.value.trim());
  resetButton.hidden = messagesEl.childElementCount === 0;
  greetingEl.hidden = !ready || messagesEl.childElementCount > 0;
  speakerButton.hidden = voices.state !== 'ready';
  speakerButton.toggleAttribute('data-muted', muted);
  speakerButton.setAttribute('aria-label', muted ? 'Stimme einschalten' : 'Stimme ausschalten');
  nextVoiceButton.hidden = voices.state !== 'ready' || voices.count < 2;
  const choosing = showingChoice && voices.state === 'ready';
  voiceNote.hidden = !ready || !(choosing || ['missing', 'downloading', 'error'].includes(voices.state));
  voiceNote.disabled = choosing || voices.state === 'downloading';
  voiceNote.textContent = choosing
    ? voices.name ?? `Stimme ${voices.index} von ${voices.count}`
    : {
      downloading: `Stimme wird geladen … ${Math.floor((voices.progress ?? 0) * 100)} %`,
      error: `${voices.detail || 'Stimme fehlt.'} Erneut versuchen`,
    }[voices.state] ?? 'Stimme laden (140 MB)';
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

function addMessage(role, text = '') {
  const element = document.createElement('div');
  element.className = `message ${role}`;
  render(element, text);
  messagesEl.append(element);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return element;
}

// Strips mood tags (also a half-streamed one) and reports the latest mood.
function readReply(raw) {
  const tags = [...raw.matchAll(MOOD_TAG)];
  const text = raw.replace(MOOD_TAG, '').replace(/\[[a-z]{0,9}$/i, '').trimStart();
  return { text, mood: tags.at(-1)?.[1].toLowerCase() };
}

// The most recent messages that still fit, always starting with a question.
function recentHistory() {
  let recent = history.slice(-HISTORY_LIMIT);
  const size = () => recent.reduce((total, message) => total + message.content.length, 0);
  while (recent.length && size() > HISTORY_CHARS) recent = recent.slice(2);
  return recent;
}

async function send(text) {
  hush();
  spoken = 0;
  clearTimeout(moodTimer);
  const turn = new AbortController();
  controller = turn;
  const question = { role: 'user', content: text };
  addMessage('user', text);
  const bubble = addMessage('assistant pending');
  setMood('neutral');
  avatar.setState('thinking');
  updateControls();

  let raw = '';
  try {
    const messages = [{ role: 'system', content: SYSTEM_PROMPT }, ...recentHistory(), question];
    for await (const piece of backend.stream(messages, turn.signal)) {
      raw += piece;
      const reply = readReply(raw);
      if (reply.mood) setMood(reply.mood);
      if (!reply.text) continue;
      const atBottom = messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 60;
      bubble.classList.remove('pending');
      render(bubble, reply.text);
      avatar.setState('speaking');
      if (!voicing) avatar.pulse(); // with voice, the figure follows the sound
      sayNewSentences(reply.text);
      if (atBottom) messagesEl.scrollTop = messagesEl.scrollHeight;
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
  if (reply.text) history.push(question, { role: 'assistant', content: raw });
  else bubble.remove();

  if (!turn.signal.aborted) sayNewSentences(reply.text, true);
  updateControls();
  settle();
  backend.refresh();
}

// ----------------------------------------------------------------- events

$('composer').addEventListener('submit', (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (controller) {
    controller.abort();
    return hush();
  }
  if (!text) return hush();
  if (!ready) return;
  input.value = '';
  input.style.height = '';
  send(text);
});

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

actionButton.addEventListener('click', () => backend.action());
voiceNote.addEventListener('click', () => backend.voice.load());
nextVoiceButton.addEventListener('click', nextVoice);
speakerButton.addEventListener('click', () => {
  muted = !muted;
  localStorage?.setItem('muted', muted ? '1' : '0');
  if (muted) hush();
  updateControls();
});

backend.voice.watch({
  state: showVoice,
  level: (level) => avatar.pulse(level),
  done() {
    voicing = false;
    updateControls();
    settle();
  },
});
backend.watch(showStatus);
