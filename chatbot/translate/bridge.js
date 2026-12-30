// The page's side of translating; the phone's side is in Translate*.kt.
// Without the app (`native` null) nothing can be translated.
import { speechTag } from './languages.js';

export function createBridge(native) {
  const listeners = new Map(); // type → set
  const waiting = new Map(); // id → handler
  let nextId = 0;

  native?.listen((message) => {
    waiting.get(message.id)?.(message);
    listeners.get(message.type)?.forEach((listener) => listener(message));
  });

  const post = (message) => native?.post(message);
  const on = (type, listener) => {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type).add(listener);
    return () => listeners.get(type).delete(listener);
  };

  // One question with its id; `step` says when an answer ends it.
  function ask(message, step, signal) {
    if (!native) return Promise.reject(new Error('Übersetzen geht nur in der App.'));
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const end = () => { waiting.delete(id); signal?.removeEventListener('abort', abort); };
      const abort = () => { end(); reject(new DOMException('Abgebrochen', 'AbortError')); };
      if (signal?.aborted) return abort();
      signal?.addEventListener('abort', abort, { once: true });
      waiting.set(id, (answer) => {
        if (answer.type === 'tr.error') { end(); return reject(new Error(answer.message)); }
        let result;
        try {
          result = step(answer);
        } catch (error) { // e.g. no voice for that language
          end();
          return reject(error);
        }
        if (result !== undefined) { end(); resolve(result); }
      });
      post({ ...message, id });
    });
  }

  return {
    available: Boolean(native),
    post,
    on,
    /** from '' = the phone finds out. → {from, texts} */
    translate(texts, from, to, { signal, onDownload } = {}) {
      return ask({ type: 'tr.translate', texts, from, to }, (answer) => {
        if (answer.type === 'tr.downloading') onDownload?.(answer.langs);
        if (answer.type === 'tr.translated') return { from: answer.from, texts: answer.texts };
      }, signal);
    },
    /** Only the writing on a photo (data URL). → {width, height, lines: [{text, quad}]} */
    scan(image, { signal } = {}) {
      return ask({ type: 'tr.scan', image }, (answer) => {
        if (answer.type === 'tr.scanned') return { width: answer.width, height: answer.height, lines: answer.lines };
      }, signal);
    },
    /** A photo (data URL). → {from, width, height, units, texts} */
    read(image, from, to, { signal, onFound, onDownload } = {}) {
      let found = null;
      return ask({ type: 'tr.read', image, from, to }, (answer) => {
        if (answer.type === 'tr.found') { found = answer; onFound?.(answer); }
        if (answer.type === 'tr.downloading') onDownload?.(answer.langs);
        if (answer.type === 'tr.translated') {
          return { from: answer.from, width: found?.width ?? 0, height: found?.height ?? 0, units: found?.units ?? [], texts: answer.texts };
        }
      }, signal);
    },
    /** A PDF (data URL), page by page as photos. → {text, read, total, cut} */
    pdf(data, { signal, onPage } = {}) {
      const stop = () => post({ type: 'tr.pdfstop' });
      signal?.addEventListener('abort', stop, { once: true });
      return ask({ type: 'tr.pdf', data }, (answer) => {
        if (answer.type === 'tr.page') onPage?.(answer);
        if (answer.type === 'tr.pdftext') return { text: answer.text, read: answer.read, total: answer.total, cut: answer.cut };
      }, signal).finally(() => signal?.removeEventListener('abort', stop));
    },
    /** Reads aloud with the phone's voice for that language. Resolves at the end. */
    say(text, lang) {
      return ask({ type: 'tr.say', text, lang: speechTag(lang) }, (answer) => {
        if (answer.type !== 'tr.said') return undefined;
        if (answer.error) throw new Error(answer.error);
        return true;
      });
    },
    hush: () => post({ type: 'tr.hush' }),
    /** Android's question about the camera. → true if allowed */
    camera: () => (native
      ? ask({ type: 'tr.camera' }, (answer) => (answer.type === 'tr.camera' ? answer.granted : undefined))
      : Promise.resolve(true)),
  };
}
