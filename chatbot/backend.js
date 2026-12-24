// Where the answers come from. In the Android app the model runs inside the app
// (window.GemmaNative); in a desktop browser it is served by Ollama.
//
// Both backends offer:
//   watch(onStatus)          reports { state, text, hint?, action? }
//   stream(messages, signal) yields the reply piece by piece
//   action()                 runs the offered action (download the model)
//   refresh()                checks the state again

const OLLAMA = 'http://127.0.0.1:11434';
const MODEL = 'gemma4:e2b';

function ollamaBackend() {
  let report = () => {};

  async function refresh() {
    try {
      const response = await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(3000) });
      if (!response.ok) throw new Error(response.statusText);
      const { models = [] } = await response.json();
      report(models.some((model) => model.name === MODEL)
        ? { state: 'ready', text: 'Gemma 4 E2B · läuft lokal' }
        : { state: 'missing', text: 'Modell fehlt', hint: `ollama pull ${MODEL}` });
    } catch {
      report({ state: 'off', text: 'Ollama ist nicht erreichbar', hint: 'ollama serve' });
    }
  }

  return {
    refresh,
    action() {},
    watch(onStatus) {
      report = onStatus;
      refresh();
      setInterval(refresh, 5000);
    },
    async *stream(messages, signal) {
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
    },
  };
}

function nativeStatus({ state, progress = 0, detail = '' }) {
  const percent = `${Math.floor(progress * 100)} %`;
  switch (state) {
    case 'ready':
      return { state, text: 'Gemma 4 E2B · läuft auf diesem Gerät' };
    case 'missing':
      return { state, text: 'Modell noch nicht geladen', hint: detail, action: 'Modell laden (2,5 GB)' };
    case 'downloading':
      return { state: 'busy', text: `Modell wird geladen … ${percent}`, hint: detail };
    case 'verifying':
      return { state: 'busy', text: 'Download wird geprüft …' };
    case 'loading':
      return { state: 'busy', text: 'Modell wird gestartet …' };
    default:
      return { state: 'off', text: 'Das hat nicht geklappt', hint: detail, action: 'Erneut versuchen' };
  }
}

function nativeBackend(bridge) {
  let report = () => {};
  let nextId = 0;
  let current = null; // the reply being generated

  const post = (message) => bridge.postMessage(JSON.stringify(message));

  bridge.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.type === 'status') return report(nativeStatus(message));
    if (current?.id !== message.id) return;
    if (message.type === 'token') current.queue.push(message.text);
    if (message.type === 'done') current.done = true;
    if (message.type === 'error') current.error = new Error(message.message);
    current.wake();
  };

  return {
    refresh: () => post({ type: 'status' }),
    action: () => post({ type: 'setup' }),
    watch(onStatus) {
      report = onStatus;
      post({ type: 'status' });
    },
    async *stream(messages, signal) {
      const request = { id: ++nextId, queue: [], done: false, error: null, wake() {} };
      current = request;
      const abort = () => {
        post({ type: 'stop', id: request.id });
        request.error = new DOMException('Abgebrochen', 'AbortError');
        request.wake();
      };
      signal.addEventListener('abort', abort, { once: true });
      const [system, ...history] = messages;
      const question = history.pop();
      post({ type: 'generate', id: request.id, system: system.content, history, text: question.content });
      try {
        for (;;) {
          while (request.queue.length) yield request.queue.shift();
          if (request.error) throw request.error;
          if (request.done) return;
          await new Promise((resolve) => { request.wake = resolve; });
        }
      } finally {
        signal.removeEventListener('abort', abort);
      }
    },
  };
}

export const createBackend = () =>
  window.GemmaNative ? nativeBackend(window.GemmaNative) : ollamaBackend();
