import { createAvatar } from './avatar.js';

// Everything stays on this computer: the page only talks to the local Ollama server.
const OLLAMA = 'http://127.0.0.1:11434';
const MODEL = 'gemma4:e2b';
const HISTORY_LIMIT = 20;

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

let history = [];
let ready = false;
let controller = null;
let moodTimer = 0;

// ------------------------------------------------------------- connection

function setStatus(kind, text, hint = '') {
  statusEl.dataset.kind = kind;
  statusEl.textContent = text;
  hintEl.textContent = hint;
  hintEl.hidden = !hint;
}

async function checkConnection() {
  if (controller) return;
  try {
    const response = await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(3000) });
    if (!response.ok) throw new Error(response.statusText);
    const { models = [] } = await response.json();
    ready = models.some((model) => model.name === MODEL);
    if (ready) setStatus('ok', 'Gemma 4 E2B · läuft lokal');
    else setStatus('warn', 'Modell fehlt', `ollama pull ${MODEL}`);
  } catch {
    ready = false;
    setStatus('off', 'Ollama ist nicht erreichbar', 'ollama serve');
  }
  if (!controller) avatar.setState(ready ? restingState() : 'offline');
  updateControls();
}

const restingState = () => (input.value.trim() ? 'listening' : 'idle');

function updateControls() {
  const busy = controller !== null;
  sendButton.textContent = busy ? 'Stopp' : 'Senden';
  sendButton.disabled = !busy && (!ready || !input.value.trim());
  resetButton.hidden = messagesEl.childElementCount === 0;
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

async function* stream(messages, signal) {
  const response = await fetch(`${OLLAMA}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: MODEL, messages, think: false, stream: true, keep_alive: '10m' }),
    signal,
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(detail.error || `HTTP ${response.status}`);
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      const chunk = JSON.parse(line);
      if (chunk.error) throw new Error(chunk.error);
      if (chunk.message?.content) yield chunk.message.content;
      if (chunk.done) return;
    }
  }
  throw new Error('Die Verbindung wurde unterbrochen.');
}

async function send(text) {
  clearTimeout(moodTimer);
  const turn = new AbortController();
  controller = turn;
  const question = { role: 'user', content: text };
  addMessage('user', text);
  const bubble = addMessage('assistant pending');
  avatar.setMood('neutral');
  avatar.setState('thinking');
  updateControls();

  let raw = '';
  try {
    const messages = [{ role: 'system', content: SYSTEM_PROMPT }, ...history.slice(-HISTORY_LIMIT), question];
    for await (const piece of stream(messages, turn.signal)) {
      raw += piece;
      const reply = readReply(raw);
      if (reply.mood) avatar.setMood(reply.mood);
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
      avatar.setMood('sad');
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
  moodTimer = setTimeout(() => avatar.setMood('neutral'), 8000);
  updateControls();
  checkConnection();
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

resetButton.addEventListener('click', () => {
  controller?.abort();
  controller = null;
  clearTimeout(moodTimer);
  history = [];
  messagesEl.textContent = '';
  avatar.setMood('neutral');
  avatar.setState(ready ? restingState() : 'offline');
  updateControls();
  input.focus();
});

checkConnection();
setInterval(checkConnection, 5000);
