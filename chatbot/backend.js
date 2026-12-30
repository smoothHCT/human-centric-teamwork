// Where the answers come from. In the Android app the model runs inside the app
// (window.GemmaNative); in a desktop browser it is served by Ollama.
//
// Both backends offer:
//   watch(onStatus)          reports { state, text, hint?, action? }
//   stream(messages, signal) yields the reply piece by piece
//   action()                 runs the offered action (download the model)
//   refresh()                checks the state again
//   restrict(minor)          only in the app (else null): under 18 nothing
//                            online and no notifications, kept by the app
//   keys, search, open       online services, only in the app (else null):
//     keys.watch({ tavily, wikipedia, elevenlabs, deepseek, openrouter, provider, openrouterModel }),
//     keys.save(any of these; a key as text, provider: 'gemma' | 'deepseek' | 'openrouter')
//     ears.watch({ mic, heard }), ears.listen(), ears.stop(): speech recognition
//     clock.set(reminder) (see reminders.js), clock.show(timers): the phone's clock app
//     search(query, signal, { full }) resolves to [{ title, url, content }];
//       with full also `text`, the page's own words (for the notebooks)
//   A question may carry a photo: { role: 'user', content, image: base64 JPEG }
//   voice                    reads replies aloud:
//     watch({ state, level, done }), load(), next(), say(text, speed), hush()
//     state gets { state, index, count, name?, progress?, detail? }, with state
//     'unavailable' | 'missing' | 'downloading' | 'ready' | 'error'

// With the storage full a choice holds until the app is closed.
function keepSetting(key, value) {
  try {
    localStorage?.setItem(key, value);
  } catch (error) {
    console.error(error);
  }
}

const OLLAMA = 'http://127.0.0.1:11434';
const MODEL = 'gemma4:e2b';

// On the desktop the system's own German voices are used, only ones that run
// on this computer (some browser voices would send the text to a server).
function browserVoice() {
  const synth = window.speechSynthesis;
  const female = /anna|petra|katja|hedda|helena|marlene|vicki|seraphina|amala|female|weiblich/i;
  const male = /thorsten|markus|stefan|conrad|yannick|martin|viktor|\bmale\b|männlich/i;
  let listener = null;
  let voices = [];
  let chosen = 0;
  let pending = 0;
  let generation = 0; // raised by each stop
  let ticker = 0;

  const report = () => listener?.state({
    state: voices.length ? 'ready' : 'unavailable',
    index: chosen + 1,
    count: voices.length,
  });

  // Female voices first, obviously male ones left out.
  const pick = () => {
    voices = synth.getVoices()
      .filter((v) => v.lang.startsWith('de') && v.localService && !male.test(v.name))
      .sort((a, b) => female.test(b.name) - female.test(a.name));
    chosen = Math.max(0, voices.findIndex((v) => v.name === localStorage?.getItem('voice')));
    report();
  };

  const settle = () => {
    if (pending > 0) return;
    clearInterval(ticker);
    ticker = 0;
    listener?.done();
  };

  return {
    watch(callbacks) {
      listener = callbacks;
      if (!synth) return listener.state({ state: 'unavailable' });
      synth.addEventListener('voiceschanged', pick);
      pick();
    },
    load() {},
    next() {
      if (!voices.length) return;
      chosen = (chosen + 1) % voices.length;
      keepSetting('voice', voices[chosen].name);
      report();
    },
    say(text, speed) {
      const voice = voices[chosen];
      if (!voice) return;
      const utterance = Object.assign(new SpeechSynthesisUtterance(text), { voice, lang: voice.lang, rate: speed });
      // Browsers give no loudness, so the figure nods in a speech-like rhythm.
      ticker ||= setInterval(() => listener?.level(0.3 + Math.random() * 0.6), 130);
      pending += 1;
      const mine = generation;
      utterance.onend = utterance.onerror = () => {
        if (mine !== generation) return;
        pending = Math.max(0, pending - 1);
        settle();
      };
      synth.speak(utterance);
    },
    hush() {
      if (!synth || !pending) return;
      pending = 0;
      generation += 1;
      synth.cancel();
      settle();
    },
  };
}

function ollamaBackend() {
  let report = () => {};

  async function refresh() {
    try {
      const response = await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(3000) });
      if (!response.ok) throw new Error(response.statusText);
      const { models = [] } = await response.json();
      report(models.some((model) => model.name === MODEL)
        ? { state: 'ready', text: 'Gemma 4 · lokal' }
        : { state: 'missing', text: 'Modell fehlt', hint: `ollama pull ${MODEL}` });
    } catch {
      report({ state: 'off', text: 'Ollama ist nicht erreichbar', hint: 'ollama serve' });
    }
  }

  return {
    voice: browserVoice(),
    ears: null, // the browser's recognition would send the sound to its maker
    clock: null,
    checkin: null,
    english: null,
    keys: null,
    search: null,
    research: null,
    restrict: null, // nothing here talks to another computer
    open: (url) => window.open(url, '_blank', 'noopener'),
    copy: (text) => navigator.clipboard?.writeText(text),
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
        body: JSON.stringify({
          model: MODEL,
          messages: messages.map(({ role, content, image }) =>
            (image ? { role, content, images: [image] } : { role, content })),
          think: false,
          stream: true,
          keep_alive: '10m',
        }),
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

const ONLINE_NAMES = { deepseek: 'DeepSeek · online', openrouter: 'OpenRouter · online' };

function nativeStatus({ state, progress = 0, detail = '', engine }) {
  const percent = `${Math.floor(progress * 100)} %`;
  switch (state) {
    case 'ready':
      return { state, text: ONLINE_NAMES[engine] ?? 'Gemma 4 · lokal' };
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
  let voice = null; // listener for the voice
  let keyListener = () => {};
  let ears = null; // listener for the speech recognition
  let onCheckin = null;
  let onEnglish = null;
  const searches = new Map(); // id → resolve/reject
  const alarms = new Map(); // id → resolve/reject

  const post = (message) => bridge.postMessage(JSON.stringify(message));

  let onShared = null; // for what other apps hand over
  let onTranslate = null; // /Übersetzen (translate/bridge.js)

  bridge.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.type.startsWith('tr.')) return onTranslate?.(message);
    if (message.type === 'status') return report(nativeStatus(message));
    if (message.type === 'voice') return voice?.state(message);
    if (message.type === 'mouth') return voice?.mouth(message);
    if (message.type === 'spoken') return voice?.done();
    if (message.type === 'notice') return voice?.notice(message.text);
    if (message.type === 'keys') return keyListener(message);
    if (message.type === 'checkin') return onCheckin?.(message.allowed);
    if (message.type === 'english') return onEnglish?.(message);
    if (message.type === 'mic') return ears?.mic(message);
    if (message.type === 'shared') return onShared?.(message);
    if (message.type === 'heard') return ears?.heard(message.text, message.final);
    if (message.type === 'alarmed') {
      const alarm = alarms.get(message.id);
      alarms.delete(message.id);
      return message.error ? alarm?.reject(new Error(message.error)) : alarm?.resolve();
    }
    if (message.type === 'results') {
      const search = searches.get(message.id);
      searches.delete(message.id);
      if (message.error) return search?.reject(new Error(message.error));
      return search?.resolve(message.results);
    }
    if (current?.id !== message.id) return;
    if (message.type === 'token') current.queue.push(message.text);
    if (message.type === 'done') current.done = true;
    if (message.type === 'error') current.error = new Error(message.message);
    current.wake();
  };

  return {
    voice: {
      watch(callbacks) { voice = callbacks; },
      load: () => post({ type: 'voice' }),
      next: () => post({ type: 'nextVoice' }),
      say: (text, speed, lang) => post({ type: 'say', text, speed, lang }),
      hush: () => post({ type: 'hush' }),
    },
    tr: {
      post,
      listen(listener) { onTranslate = listener; },
    },
    ears: {
      watch(callbacks) { ears = callbacks; },
      listen: (lang) => post({ type: 'listen', lang }),
      stop: () => post({ type: 'unlisten' }),
      finish: () => post({ type: 'unlisten', finish: true }),
    },
    clock: {
      set: (reminder) => new Promise((resolve, reject) => {
        const id = ++nextId;
        alarms.set(id, { resolve, reject });
        post({ ...reminder, type: 'alarm', id });
      }),
      show: (timers) => post({ type: 'clock', timers }),
    },
    // The voice for learn mode, a download of its own.
    english: {
      watch(callback) { onEnglish = callback; },
      ask: () => post({ type: 'english' }),
      download: () => post({ type: 'english', download: true }),
    },
    // Friend mode's one message of the day, shown by the phone.
    checkin: {
      watch(callback) { onCheckin = callback; },
      permission: () => post({ type: 'checkinPermission' }),
      set: (next) => post({ type: 'checkin', ...next }),
    },
    keys: {
      watch(callback) { keyListener = callback; },
      save: (values) => post({ type: 'keys', ...values }),
    },
    search: (query, signal, { full = false } = {}) => new Promise((resolve, reject) => {
      const id = ++nextId;
      searches.set(id, { resolve, reject });
      signal.addEventListener('abort', () => {
        searches.delete(id);
        reject(new DOMException('Abgebrochen', 'AbortError'));
      }, { once: true });
      post({ type: 'search', id, query, ...(full && { full }) });
    }),
    // Deep research: start(input, deep) → {job}, status(job) → {status, report,
    // sources}, pages(urls) → [{url, text}].
    research: (() => {
      const ask = (message, signal) => new Promise((resolve, reject) => {
        const id = ++nextId;
        searches.set(id, { resolve, reject });
        signal.addEventListener('abort', () => {
          searches.delete(id);
          reject(new DOMException('Abgebrochen', 'AbortError'));
        }, { once: true });
        post({ type: 'research', id, ...message });
      });
      return {
        start: (input, deep, signal) => ask({ step: 'start', input, deep }, signal),
        status: (job, signal) => ask({ step: 'status', job }, signal),
        pages: (urls, signal) => ask({ step: 'pages', urls }, signal),
      };
    })(),
    open: (url) => post({ type: 'open', url }),
    restrict: (minor) => post({ type: 'restrict', minor }),
    awake: (on) => post({ type: 'awake', on }),
    copy: (text) => post({ type: 'copy', text }),
    share: (text) => post({ type: 'share', text }),
    shared(listener) { onShared = listener; },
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
      post({
        type: 'generate',
        id: request.id,
        system: system.content,
        history: history.map(({ role, content }) => ({ role, content })),
        text: question.content,
        image: question.image,
      });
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
