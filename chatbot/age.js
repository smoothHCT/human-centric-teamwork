// The age group, asked at the first start of the app, and what it allows in the
// whole app (docs/lernen-paedagogik.md, section 1). Only the group is kept, on
// this device; it is sent to no service. This is not a child lock: whoever
// opens the settings can change it. Which scenes are offered and when the rest
// hint comes is learn mode's business.

const KEY = 'age';

export const GROUPS = { kid: 'Bis 12', teen: '13 bis 17', adult: '18 oder älter' };

const ALL = {
  minor: false,
  chat: true, // free chat, and with it the earlier chats and the notes
  friend: true, // friend mode
  daily: true, // its message in the evening
  online: true, // online models, ElevenLabs, web search
  share: true, // what other apps hand over
  photo: true,
  mic: true,
};
const UNDER_18 = { ...ALL, minor: true, daily: false, online: false };

export const RULES = {
  kid: { ...UNDER_18, chat: false, friend: false, share: false, photo: false, mic: false },
  teen: UNDER_18,
  adult: ALL,
};

// Until the question is answered nothing is allowed, as for the youngest.
export const rulesFor = (group) => RULES[Object.hasOwn(RULES, group ?? '') ? group : 'kid'];

export function createAge(storage = globalThis.localStorage) {
  const stored = storage?.getItem(KEY);
  let group = Object.hasOwn(GROUPS, stored ?? '') ? stored : null;
  return {
    group: () => group, // null until answered
    rules: () => rulesFor(group),
    set(value) {
      if (!Object.hasOwn(GROUPS, value)) return;
      group = value;
      try {
        storage?.setItem(KEY, value);
      } catch (error) {
        console.error(error); // full: it holds until the app is closed
      }
    },
  };
}

/**
 * Shows the question and resolves to the group tapped, or null if it was closed
 * without an answer. confirm: first says that a grown-up should set this.
 * required: there is no way past it but an answer.
 */
export function askAge(dialog, { confirm = false, required = false } = {}) {
  const part = (name) => dialog.querySelector(name);
  const step = (asking) => {
    part('.age-confirm').hidden = asking;
    part('.age-question').hidden = !asking;
    // Nothing is preselected: the focus rests on the sheet, not on an answer.
    part('.age-sheet').focus();
  };
  const show = (asking) => {
    dialog.showModal();
    step(asking);
  };
  part('.age-back').hidden = required;
  dialog.toggleAttribute('data-required', required); // (the back button leaves it alone)
  dialog.setAttribute('closedby', required ? 'none' : 'closerequest'); // Escape
  return new Promise((resolve) => {
    const listening = new AbortController();
    let chosen = null;
    const { signal } = listening;
    dialog.addEventListener('click', ({ target }) => {
      const button = target.closest('button');
      if (!button) return;
      if (button.dataset.age) chosen = button.dataset.age;
      if (button.matches('.age-next')) return step(true);
      dialog.close();
    }, { signal });
    // (Where "closedby" is unknown, and for anything else that closes it.)
    dialog.addEventListener('cancel', (event) => { if (required) event.preventDefault(); }, { signal });
    dialog.addEventListener('close', () => {
      if (required && !chosen) return show(true);
      listening.abort();
      resolve(chosen);
    }, { signal });
    show(!confirm);
  });
}
