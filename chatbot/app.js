import { createAvatar } from './avatar.js';
import { createBackend } from './backend.js';

// Keeps the conversation within the model's context window.
const HISTORY_LIMIT = 20;
const HISTORY_CHARS = 6000;

const SYSTEM_PROMPT = `Du bist ein freundlicher Chatbot, der lokal auf dem Computer der Person läuft. \
Du wirst als leuchtende Figur dargestellt. Antworte in der Sprache der Person, natürlich und eher kurz. \
Schreibe Formeln als normalen Text, ohne LaTeX.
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
  if (!controller) avatar.setState(ready ? restingState() : 'offline');
  updateControls();
}

const restingState = () => (input.value.trim() ? 'listening' : 'idle');

function updateControls() {
  const busy = controller !== null;
  sendButton.toggleAttribute('data-busy', busy);
  sendButton.setAttribute('aria-label', busy ? 'Stopp' : 'Senden');
  sendButton.disabled = !busy && (!ready || !input.value.trim());
  resetButton.hidden = messagesEl.childElementCount === 0;
  greetingEl.hidden = !ready || messagesEl.childElementCount > 0;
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
      avatar.pulse();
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

  avatar.setState(restingState());
  moodTimer = setTimeout(() => setMood('neutral'), 8000);
  updateControls();
  backend.refresh();
}

// ----------------------------------------------------------------- events

$('composer').addEventListener('submit', (event) => {
  event.preventDefault();
  if (controller) return controller.abort();
  const text = input.value.trim();
  if (!text || !ready) return;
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
  if (!controller && ready) avatar.setState(restingState());
  updateControls();
});

// The keyboard shrinks the window: keep the latest message in view.
window.addEventListener('resize', () => { messagesEl.scrollTop = messagesEl.scrollHeight; });

resetButton.addEventListener('click', () => {
  controller?.abort();
  controller = null;
  clearTimeout(moodTimer);
  history = [];
  messagesEl.textContent = '';
  setMood('neutral');
  avatar.setState(ready ? restingState() : 'offline');
  updateControls();
  input.focus();
});

actionButton.addEventListener('click', () => backend.action());

backend.watch(showStatus);
