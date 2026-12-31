// The pocket: what one wants to keep. „Behalten“ on an answer drops a card into
// it; the cards stick out of the lower edge, the newest one readable in front.
// A tap opens it, or pulling it up; every card can be read, copied and deleted. Cards stay on this device
// (localStorage) and go nowhere.
//
// Other screens may keep something too:
//   document.dispatchEvent(new CustomEvent('pocket:keep',
//     { detail: { text, from: 'translate' | 'learn' | 'research' | 'talk', source: element } }))

import { swipeClose } from './swipe.js';

const KEY = 'pocket';
export const MAX_CARDS = 200;
const MAX_TEXT = 6000;
const PLACES = { talk: 'Antwort', learn: 'Lernen', translate: 'Übersetzung', research: 'Recherche' };

// The first words of a card, without the marks of the writing.
export function titleOf(text) {
  const plain = String(text)
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/[*_`#>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const first = plain.match(/^.{12,90}?[.!?…](?=\s|$)/)?.[0] ?? plain;
  if (first.length <= 90) return first || 'Karte';
  return `${first.slice(0, 90).replace(/\s+\S*$/, '')} …`;
}

export function createStore(storage = globalThis.localStorage) {
  let cards = [];
  try {
    const stored = JSON.parse(storage?.getItem(KEY) ?? '[]');
    if (Array.isArray(stored)) cards = stored.filter((each) => each?.id && typeof each.text === 'string');
  } catch (error) {
    console.error(error);
  }
  const save = (next) => {
    try {
      storage?.setItem(KEY, JSON.stringify(next));
    } catch (error) {
      console.error(error);
      return false;
    }
    cards = next;
    return true;
  };
  return {
    // Newest first.
    cards: () => cards.slice(),
    has: (text) => cards.some((each) => each.text === String(text).trim().slice(0, MAX_TEXT)),
    // The card; null if it is in already, false if there is no room for it.
    keep(text, from = 'talk', now = Date.now()) {
      const words = String(text).trim().slice(0, MAX_TEXT);
      if (!words || this.has(words)) return null;
      if (cards.length >= MAX_CARDS) return false;
      const card = { id: `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: now, from, text: words };
      return save([card, ...cards]) ? card : false;
    },
    remove(id) {
      return save(cards.filter((each) => each.id !== id));
    },
  };
}

const make = (tag, className = '', text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
};

export function createPocket({ tray, dialog, haptic = () => {}, notice = () => {}, copy = () => {}, calm = () => false, changed = () => {} }) {
  const store = createStore();
  const count = tray.querySelector('.pocket-count');
  const front = tray.querySelector('.pocket-front');
  const list = dialog.querySelector('.pocket-list');
  const empty = dialog.querySelector('.pocket-empty');
  const open = () => {
    drawList();
    dialog.showModal();
  };
  swipeClose(dialog, () => dialog.close());

  // The newest card lies in front, whole and readable.
  function drawTray() {
    const cards = store.cards();
    count.textContent = cards.length;
    count.hidden = !cards.length;
    tray.dataset.cards = Math.min(3, cards.length);
    // The colours of the two cards behind the front one.
    tray.dataset.second = cards[1]?.from ?? '';
    tray.dataset.third = cards[2]?.from ?? '';
    tray.setAttribute('aria-label', cards.length
      ? `Tasche, ${cards.length === 1 ? '1 Karte' : `${cards.length} Karten`}. Oben: ${titleOf(cards[0].text)}`
      : 'Tasche, noch leer');
    front.textContent = cards.length ? titleOf(cards[0].text) : 'Noch leer. „Behalten“ legt eine Antwort hinein.';
    front.dataset.from = cards[0]?.from ?? '';
  }

  function drawList() {
    const cards = store.cards();
    list.replaceChildren(...cards.map((card) => {
      const item = make('li', 'pocket-item');
      item.dataset.from = card.from;
      const day = new Date(card.at).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
      const head = make('small', '', `${PLACES[card.from] ?? 'Karte'} · ${day}`);
      const words = make('p', '', card.text);
      const row = make('div', 'pocket-actions');
      const copying = make('button', 'ui-chip', 'Kopieren');
      copying.type = 'button';
      copying.addEventListener('click', () => {
        copy(card.text);
        copying.textContent = 'Kopiert';
      });
      const remove = make('button', 'ui-chip pocket-remove', 'Löschen');
      remove.type = 'button';
      // Deleting takes a second tap.
      remove.addEventListener('click', (event) => {
        if (event.detail > 1) return; // a double tap is not a second decision
        if (!remove.dataset.sure) {
          remove.dataset.sure = 'yes';
          remove.textContent = 'Wirklich löschen?';
          setTimeout(() => {
            delete remove.dataset.sure;
            remove.textContent = 'Löschen';
          }, 3000);
          return;
        }
        store.remove(card.id);
        drawList();
        drawTray();
        changed();
      });
      row.append(copying, remove);
      item.append(head, words, row);
      return item;
    }));
    empty.hidden = cards.length > 0;
  }

  // The card leaves the answer and lands in the pocket.
  function fly(card, source) {
    const from = source?.getBoundingClientRect();
    const to = front.getBoundingClientRect();
    const land = () => {
      drawTray();
      haptic('card');
      if (!calm()) tray.animate([{ translate: '0 0' }, { translate: '0 5px', offset: 0.35 }, { translate: '0 -2px', offset: 0.7 }, { translate: '0 0' }], { duration: 260, easing: 'ease-out' });
    };
    if (calm() || !from?.width || !to.width || !document.body.animate) return land();
    const flyer = make('div', 'pocket-flyer', titleOf(card.text));
    flyer.dataset.from = card.from;
    flyer.setAttribute('aria-hidden', 'true');
    const width = Math.min(240, innerWidth - 48);
    flyer.style.width = `${width}px`;
    document.body.append(flyer);
    const height = flyer.offsetHeight;
    const start = { x: from.left + Math.min(from.width, width) / 2 - width / 2, y: Math.max(60, Math.min(from.bottom - height, innerHeight - 200)) };
    const end = { x: to.left + to.width / 2 - width / 2, y: to.top + to.height / 2 - height / 2 };
    const at = (x, y, rest) => `translate(${x}px, ${y}px) ${rest}`;
    const flight = flyer.animate([
      { transform: at(start.x, start.y + 16, 'scale(0.7) rotate(-6deg)'), opacity: 0 },
      { transform: at(start.x, start.y - 24, 'scale(1.04) rotate(2deg)'), opacity: 1, offset: 0.28, easing: 'cubic-bezier(0.5, 0, 0.9, 0.4)' },
      { transform: at(end.x, end.y, 'scale(0.86) rotate(0deg)'), opacity: 1 },
    ], { duration: 620, fill: 'forwards', easing: 'cubic-bezier(0.2, 0, 0, 1)' });
    flight.finished.finally(() => {
      flyer.remove();
      land();
    });
  }

  // lands: after how many ms a card arrives that is shown flying elsewhere.
  function keep(text, { from = 'talk', source = null, lands = 0 } = {}) {
    const card = store.keep(text, from);
    if (card === false) {
      notice(store.cards().length >= MAX_CARDS
        ? 'Die Tasche ist voll. Lösche zuerst ein paar Karten.'
        : 'Die Karte ließ sich nicht speichern, der Speicher ist voll.');
      return null;
    }
    if (card) {
      if (lands && !calm()) setTimeout(() => fly(card, null), lands);
      else fly(card, source);
      changed();
    }
    return card;
  }

  // Pulled up, it opens: the cards follow the finger a little way.
  let grabbed = null;
  let pulled = false; // the tap that ends a pull is not a second wish
  tray.addEventListener('pointerdown', (event) => {
    grabbed = event.clientY;
    pulled = false;
    tray.setPointerCapture?.(event.pointerId);
  });
  tray.addEventListener('pointermove', (event) => {
    if (grabbed === null) return;
    const up = Math.min(0, event.clientY - grabbed);
    if (up < -8) pulled = true;
    if (!calm()) tray.style.translate = `0 ${Math.max(-18, up * 0.5)}px`;
  });
  const release = (event) => {
    if (grabbed === null) return;
    const far = event.type === 'pointerup' && grabbed - event.clientY > 24;
    grabbed = null;
    tray.style.translate = '';
    if (far && !dialog.open) open();
  };
  tray.addEventListener('pointerup', release);
  tray.addEventListener('pointercancel', release);
  tray.addEventListener('click', (event) => {
    if (dialog.open || (pulled && event.detail)) return;
    open();
  });
  dialog.querySelector('.pocket-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog && event.clientY < dialog.getBoundingClientRect().top) dialog.close();
  });
  document.addEventListener('pocket:keep', ({ detail }) => keep(detail?.text ?? '', detail ?? {}));
  drawTray();

  return { keep, open, has: (text) => store.has(text), cards: () => store.cards() };
}
