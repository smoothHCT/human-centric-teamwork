// What one sees while the research runs: how many sources are read, counted as
// they really are, and each of them flying into that number.
import { h, still } from '../translate/ui.js';

const DOTS = ['#2fc6ff', '#c052ff', '#ff5fa2', '#ffb347', '#3ff0c0'];

/**
 * The counter. add(title, from) when an article has been read: a slip with its
 * title flies from `from` into the number, which then goes up by one.
 * `host` is the box the slip flies in; `landed(x, y)` lights the spot.
 */
export function createCounter({ host, landed = () => {} }) {
  const digits = h('b', { class: 'rs-num' }, h('span', {}, '0'));
  const words = h('span', { class: 'rs-unit' }, 'Quellen gelesen');
  const el = h('p', { class: 'rs-count', role: 'status', 'aria-live': 'off' }, digits, words);
  let read = 0; // as the research counts
  let shown = 0; // as the number says

  // The old figure leaves upwards, the new one comes from below.
  function show(n) {
    if (n <= shown) return;
    shown = n;
    words.textContent = n === 1 ? 'Quelle gelesen' : 'Quellen gelesen';
    const old = digits.lastElementChild;
    const next = h('span', {}, String(n));
    if (still(el) || !old.animate) return digits.replaceChildren(next);
    digits.replaceChildren(old, next);
    old.setAttribute('aria-hidden', 'true');
    old.animate([{ translate: '0 0', opacity: 1 }, { translate: '0 -100%', opacity: 0 }], { duration: 380, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'forwards' }).finished.finally(() => old.remove());
    next.animate([{ translate: '0 100%', opacity: 0, filter: 'blur(3px)' }, { translate: '0 0', opacity: 1, filter: 'blur(0)' }], { duration: 380, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
    return undefined;
  }

  function arrive(n) {
    show(n);
    const box = digits.getBoundingClientRect();
    if (box.width) landed(box.left + box.width / 2, box.top + box.height / 2);
  }

  function add(title, from) {
    read += 1;
    const n = read;
    if (still(el) || !from?.isConnected || !host.animate) return arrive(n);
    const slip = h('span', { class: 'rs-flyer', 'aria-hidden': 'true' }, h('i'), title);
    slip.style.setProperty('--dot', DOTS[n % DOTS.length]);
    host.append(slip);
    const frame = host.getBoundingClientRect();
    const start = from.getBoundingClientRect();
    const end = digits.getBoundingClientRect();
    const side = n % 2 ? 1 : -1;
    const at = (x, y) => [x - frame.left - slip.offsetWidth / 2, y - frame.top + host.scrollTop - slip.offsetHeight / 2];
    const a = at(start.left + start.width / 2, start.top + start.height / 2);
    const b = at(end.left + end.width / 2, end.top + end.height / 2);
    const middle = [(a[0] + b[0]) / 2 + side * 90, (a[1] + b[1]) / 2 - 20];
    const to = ([x, y], rest) => `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) ${rest}`;
    slip.animate([
      { transform: to(a, 'scale(0.8)'), opacity: 0 },
      { transform: to(a, `scale(1.08) rotate(${side * 3}deg)`), opacity: 1, offset: 0.16 },
      { transform: to(middle, `scale(1) rotate(${side * 9}deg)`), opacity: 1, offset: 0.55 },
      { transform: to(b, 'scale(0.25) rotate(0deg)'), opacity: 0.15 },
    ], { duration: 760, easing: 'cubic-bezier(0.45, 0, 0.35, 1)', fill: 'forwards' }).finished.finally(() => {
      slip.remove();
      arrive(n);
    });
    return undefined;
  }

  return { el, add, get read() { return read; } };
}
