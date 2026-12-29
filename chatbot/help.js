// What helps with one task: tips in steps, only when asked for, and the three
// reasons behind a right answer. All of it is written in the school files.

import { shuffled } from './course.js';
import { button, make } from './course-ui.js';

const NAMES = ['Ansatz', 'Erster Schritt'];

/**
 * The tips of a task, one after the other, then the solution.
 * { button, thread, more(), offer(), close() }
 */
export function helpFor(tips, solve, moved) {
  let seen = 0;
  const thread = make('div', { className: 'hints', hidden: true });
  const open = button('Tipp', () => {
    seen ||= 1;
    draw(true);
  }, 'link tip');

  // A step not opened yet, with the button that opens it.
  const closed = (name, label, run) => {
    const show = button('Zeigen', run);
    show.setAttribute('aria-label', label);
    return make('div', { className: 'hint-step closed' }, make('b', { textContent: name }), show);
  };
  function draw(shown) {
    thread.hidden = !shown;
    open.hidden = shown;
    if (!shown) return;
    thread.replaceChildren(
      ...tips.slice(0, seen).map((text, i) => make('div', { className: 'hint-step' },
        make('b', { textContent: NAMES[i] }), make('p', { textContent: text }))),
      seen < tips.length
        ? closed(NAMES[seen], `${NAMES[seen]} zeigen`, () => { seen += 1; draw(true); })
        : closed('Lösung', 'Lösung zeigen', solve),
      button('Tipp ausblenden', () => draw(false), 'link'));
    moved(thread);
  }

  return {
    button: open,
    thread,
    more: () => seen < tips.length, // not every tip was looked at
    offer: () => open.classList.add('offer'),
    close() {
      thread.hidden = true;
      open.hidden = true;
    },
  };
}

// „Warum ist das so?“: three reasons in any order, the right one written first.
// Every one can be tapped, and says what is true about it or where it goes wrong.
export function reasons(why, moved) {
  const list = shuffled(why).flatMap((each) => {
    const note = make('p', { className: 'because', role: 'status' });
    const tile = button(each.text, () => {
      // The app says which it is, in the same words every time.
      const words = each.note.replace(/^(?:stimmt|richtig|genau|(?:der )?haken)\s*[:.!]\s*/i, '');
      note.textContent = `${each === why[0] ? 'Stimmt' : 'Haken'}: ${words}`;
      tile.setAttribute('aria-expanded', 'true');
      if (each === why[0]) tile.classList.add('matched');
      moved(note);
    }, 'tile why');
    tile.setAttribute('aria-expanded', 'false');
    return [tile, note];
  });
  return [
    make('h3', { textContent: 'Warum ist das so?' }),
    make('div', { className: 'options reasons' }, ...list),
    make('p', { className: 'fine', textContent: 'Tipp einen Grund an. Du siehst dann, ob er stimmt oder wo der Haken ist.' }),
  ];
}
