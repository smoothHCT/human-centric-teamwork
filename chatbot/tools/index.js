// The tools: Kamera, Einkreisen, Scannen, Aufnehmen, Prüfsumme. Each is a screen
// over the chat; one at a time. The particles behind and over them are set by
// scenes.js from what stands here: data-kind, data-view and `scene`.
import { createSee } from './see.js';
import { createPaper } from './paper.js';
import { createRecord } from './record.js';
import { createSha } from './sha.js';

const SCREENS = {
  see: createSee,
  circle: (kit, app, options) => createSee(kit, app, { ...options, circle: true }),
  scan: createPaper,
  record: createRecord,
  sha: createSha,
};

export function createTools(app) {
  let root = null;
  let screen = null;
  let turn = 0;

  function build() {
    root = document.createElement('div');
    root.className = 'tr night kit';
    root.hidden = true;
    // What scenes.js is told beside the page itself: elements and points.
    root.scene = {};
    document.body.append(root);
  }

  const handle = {
    get scene() { return root.scene; },
    set(kind, view) {
      root.dataset.kind = kind;
      root.dataset.view = view;
      handle.mark();
    },
    // Something moved that the page itself does not show.
    mark() { root.dataset.kit = String(turn += 1); },
  };

  function open(kind, options) {
    if (!SCREENS[kind]) return;
    if (!app.allowed()) return app.notice('Das gibt es ab 13.');
    if (!root) build();
    screen?.close();
    screen = null;
    app.onOpen();
    root.scene = {};
    screen = SCREENS[kind](handle, app, options);
    screen.kind = kind;
    root.replaceChildren(screen.el);
    root.hidden = false;
    document.body.classList.add('kit-shown');
    screen.shown();
  }

  function close() {
    if (!screen) return;
    const was = screen;
    screen = null;
    was.close();
    root.hidden = true;
    root.scene = {};
    handle.mark();
    document.body.classList.remove('kit-shown');
    app.onClose();
  }

  // Events of the phone go to the screen they belong to.
  app.rec?.watch((message) => {
    if (screen?.kind === 'record') screen.event(message);
    // (Nothing records unseen.)
    else if (message.type === 'rec.state' && message.state === 'listening') app.rec.stop();
  });
  app.sha?.watch((message) => {
    // A file shared from another app opens the screen.
    if (message.type === 'sha.file' && screen?.kind !== 'sha') {
      if (!app.allowed()) {
        app.sha.stop();
        return app.notice('Das gibt es ab 13.');
      }
      open('sha');
    }
    if (screen?.kind === 'sha') screen.event(message);
  });

  return {
    open,
    close,
    active: () => Boolean(screen),
    spoken: () => screen?.spoken?.(),
    /** Android's back button: true if something in here went back. */
    back() {
      if (!screen) return false;
      if (!screen.back?.()) close();
      return true;
    },
  };
}
