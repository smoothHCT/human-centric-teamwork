// The live preview of looking something up: what is searched for in Wikipedia,
// which articles came, and the text the model is reading right now. All of it
// is text from strangers and is only ever set as text.
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text ?? '' });

export function createPeek() {
  const label = el('span', 'peek-label');
  const count = el('span', 'peek-count');
  const head = el('div', 'peek-head');
  const orb = el('i', 'peek-orb');
  orb.setAttribute('aria-hidden', 'true');
  head.append(orb, label, count);
  const title = el('p', 'peek-title');
  const text = el('p', 'peek-text');
  const window_ = el('div', 'peek-window');
  window_.setAttribute('aria-hidden', 'true'); // (a preview; the answer says it all)
  window_.append(text, el('i', 'peek-light'));
  const chips = el('ul', 'peek-chips');
  chips.setAttribute('aria-label', 'Artikel');
  const card = el('div', 'peek');
  card.setAttribute('role', 'status');
  card.append(head, title, window_, chips);
  chips.hidden = true;

  const known = new Map(); // title → chip
  let scroll = null;

  function show(state, words, heading = '') {
    card.dataset.state = state;
    label.textContent = words;
    if (heading) title.textContent = heading;
    title.hidden = !title.textContent;
    scroll?.cancel();
    scroll = null;
  }

  function body(value, waiting = false) {
    window_.classList.toggle('waiting', waiting);
    text.textContent = value;
    text.getAnimations?.().forEach((each) => each.cancel());
    if (!calm.matches && value) text.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
  }

  // A long text drifts upwards, at about the pace one could read along.
  function drift() {
    const over = text.scrollHeight - window_.clientHeight;
    if (calm.matches || over <= 4) return;
    scroll = text.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-over}px)` }],
      { duration: over * 90, delay: 900, easing: 'linear', fill: 'forwards' });
  }

  function chip(name) {
    if (!known.has(name)) {
      const item = el('li', '', name);
      known.set(name, item);
      chips.append(item);
      chips.hidden = false;
    }
    return known.get(name);
  }

  return {
    el: card,
    searching(query, place = '') {
      show('search', 'Sucht in Wikipedia', `„${query}“`);
      count.textContent = place;
      body('', true);
    },
    found(titles) {
      show('found', titles.length ? 'Gefunden' : 'Nichts gefunden');
      titles.forEach(chip);
      body('', titles.length > 0);
    },
    reading(names, words, place = '') {
      const read = [].concat(names);
      known.forEach((item) => item.classList.remove('now'));
      read.forEach((name) => chip(name).classList.add('now'));
      show('read', 'Liest', read.length > 1 ? 'Die Einleitungen' : read[0]);
      count.textContent = place;
      body(words);
      requestAnimationFrame(drift);
      // The article being read stays in sight among the others.
      const now = chips.querySelector('.now');
      if (now) chips.scrollTo({ left: now.offsetLeft - chips.offsetLeft - 8, top: now.offsetTop - chips.offsetTop - 8 });
    },
    note(name, words) {
      const item = chip(name);
      item.classList.remove('now');
      item.classList.add(words ? 'done' : 'none');
      show('note', words ? 'Notiert' : 'Passt nicht zum Thema', name);
      body(words);
    },
    writing(words, heading) {
      show('write', 'Schreibt den Bericht', heading);
      count.textContent = '';
      body(words, !words);
      // The newest lines stay in view.
      text.style.transform = `translateY(${-Math.max(0, text.scrollHeight - window_.clientHeight)}px)`;
    },
    remove() {
      scroll?.cancel();
      if (calm.matches || !card.isConnected) return card.remove();
      card.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.98)' }],
        { duration: 220, easing: 'ease-in', fill: 'forwards' }).finished.then(() => card.remove(), () => card.remove());
      return undefined;
    },
  };
}
