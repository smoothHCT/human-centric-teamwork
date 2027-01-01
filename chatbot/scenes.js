// What the particles form, screen by screen („Strömung“). The app says what it
// does (set, ring, burst …) as it did to the light before; where one is and what
// lies on the screen is read from the page itself, and only when the page has
// changed: each time a short list says which layers should be there, and only
// what differs from before is sent to the engine (stream.js).

import { createStream, rgb } from './stream.js';

export const PLACES = {
  talk: ['#2340ff', '#2fc6ff', '#8a45ff'],
  learn: ['#e8336d', '#ff9a3d', '#8b3bff'],
  translate: ['#0b8f86', '#3ff0c0', '#2560ff'],
  research: ['#4b22e8', '#c052ff', '#1f7bff'],
  notebook: ['#d6246e', '#ff6ab0', '#8a2be2'],
  logbook: ['#2f8f2f', '#b8f264', '#0e7c6b'],
};
const TONES = { learn: '#ff7a59', translate: '#32dcbe', research: '#aa64ff', notebook: '#ff5aaa', logbook: '#78e678' };
const SOURCES = ['#5aaaff', '#ff8c64', '#3cd7a5'];

const $ = (id) => document.getElementById(id);
const one = (selector, root = document) => root.querySelector(selector);
const all = (selector, root = document) => [...root.querySelectorAll(selector)];

// Where an element lies, if it is on the screen at all.
function box(element) {
  if (!element || !element.getClientRects().length) return null;
  const b = element.getBoundingClientRect();
  return b.width && b.height ? [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)] : null;
}
// Where it will stand once everything has moved into place.
function laid(element, root) {
  let x = 0;
  let y = 0;
  for (let node = element; node && node !== root; node = node.offsetParent) {
    x += node.offsetLeft;
    y += node.offsetTop;
  }
  for (let node = element.parentElement; node && node !== root; node = node.parentElement) {
    x -= node.scrollLeft;
    y -= node.scrollTop;
  }
  return [x, y, element.offsetWidth, element.offsetHeight];
}
const onScreen = (b) => b && b[1] < innerHeight - 4 && b[1] + b[3] > 4 && b[0] < innerWidth - 4 && b[0] + b[2] > 4;
const middle = (b) => [b[0] + b[2] / 2, b[1] + b[3] / 2];
const pad = ([x, y, w, h], by) => [x - by, y - by, w + by * 2, h + by * 2];
const shown = (element) => Boolean(element && !element.hidden && element.getClientRects().length);

// ---------------------------------------------------------------- points

let seed = 11;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const blank = (count) => {
  const data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) data[i * 4 + 2] = -1;
  return data;
};

// Points on a list of places, dealt out over all particles.
function dealt(count, points, jitter = 0.7) {
  if (!points.length) return blank(count);
  for (let i = points.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [points[i], points[j]] = [points[j], points[i]];
  }
  const data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const [x, y] = points[i % points.length];
    data.set([x + (random() - 0.5) * jitter, y + (random() - 0.5) * jitter, 0, 0], i * 4);
  }
  return data;
}

// What a drawing on a hidden canvas covers, as points on the screen.
function inked(count, area, paint) {
  const [x, y, w, h] = area;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w));
  canvas.height = Math.max(1, Math.ceil(h));
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.fillStyle = pen.strokeStyle = '#fff';
  pen.translate(-x, -y);
  paint(pen);
  const pixels = pen.getImageData(0, 0, canvas.width, canvas.height).data;
  const points = [];
  for (let row = 0; row < canvas.height; row++) {
    for (let col = 0; col < canvas.width; col++) if (pixels[(row * canvas.width + col) * 4 + 3] > 130) points.push([x + col, y + row]);
  }
  const data = dealt(count, points, 0.6);
  data.ink = points.length; // (how much there is to cover)
  return data;
}

// The letters of one or several elements, word by word where each word stands.
function letters(count, element, [top_ = 0, bottom_ = innerHeight] = []) {
  const words = [];
  const range = document.createRange();
  for (const root of [element].flat()) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const style = getComputedStyle(node.parentElement);
      const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      for (const match of node.data.matchAll(/\S+/g)) {
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const at = range.getClientRects()[0];
        if (at?.width && at.bottom > top_ && at.top < bottom_) words.push({ text: match[0], at, font, space: style.letterSpacing });
      }
    }
  }
  if (!words.length) return null;
  const left = Math.min(...words.map((w) => w.at.left));
  const top = Math.min(...words.map((w) => w.at.top));
  const right = Math.max(...words.map((w) => w.at.right));
  const bottom = Math.max(...words.map((w) => w.at.bottom));
  return inked(count, [left, top, right - left + 2, bottom - top + 2], (pen) => {
    pen.textBaseline = 'middle';
    for (const word of words) {
      pen.font = word.font;
      if ('letterSpacing' in pen) pen.letterSpacing = word.space === 'normal' ? '0px' : word.space;
      pen.fillText(word.text, word.at.left, word.at.top + word.at.height / 2, word.at.width + 1);
    }
  });
}

// Points spread over a rectangle.
const scatter = (count, [x, y, w, h]) => {
  const data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) data.set([x + random() * w, y + random() * h, 0, 0], i * 4);
  return data;
};

// Short ways: one per particle, dealt out over the segments by their length.
function ways(count, segments) {
  const data = new Float32Array(count * 4);
  const lengths = segments.map(([ax, ay, bx, by]) => Math.hypot(bx - ax, by - ay));
  const whole = lengths.reduce((a, b) => a + b, 0);
  if (!whole) return data;
  let i = 0;
  let sum = 0;
  segments.forEach((segment, n) => {
    sum += lengths[n];
    const end = n === segments.length - 1 ? count : Math.round((sum / whole) * count);
    for (; i < end; i++) data.set(segment, i * 4);
  });
  return data;
}

// A smooth line through points, in short straight pieces.
function smooth(points, step = 34) {
  const pieces = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    let last = p1;
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const at = [0, 1].map((j) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - 3 * p2[j] + p3[j] - p0[j]) * t * t * t));
      pieces.push([...last, ...at]);
      last = at;
    }
  }
  return pieces;
}

// ---------------------------------------------------------- the photo’s ink

const within = (quad, x, y) => {
  let hit = false;
  for (let i = 0, k = quad.length - 1; i < quad.length; k = i++) {
    const [ax, ay] = quad[i];
    const [bx, by] = quad[k];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
};

// What is written on the picture: inside each line, the points that stand out
// from their surroundings. So the particles sit on the very letters of the
// photo, whatever their script. Places are those of the card on the screen.
function inkOf(picture, [left, top, width, height], quads) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return quads.map((quad) => {
    const x0 = Math.max(0, Math.floor(Math.min(...quad.map((p) => p[0]))));
    const y0 = Math.max(0, Math.floor(Math.min(...quad.map((p) => p[1]))));
    const w = Math.max(1, Math.min(canvas.width, Math.ceil(Math.max(...quad.map((p) => p[0])))) - x0);
    const h = Math.max(1, Math.min(canvas.height, Math.ceil(Math.max(...quad.map((p) => p[1])))) - y0);
    const pixels = pen.getImageData(x0, y0, w, h).data;
    const light = new Uint8Array(w * h);
    const tally = new Uint32Array(256);
    for (let i = 0; i < w * h; i++) tally[light[i] = (pixels[i * 4] * 54 + pixels[i * 4 + 1] * 183 + pixels[i * 4 + 2] * 19) >> 8]++;
    const at = (share, counts) => {
      let sum = 0;
      for (let value = 0; value < 256; value++) if ((sum += counts[value]) >= w * h * share) return value;
      return 255;
    };
    const ground_ = at(0.5, tally);
    const apart = new Uint32Array(256);
    for (const value of light) apart[Math.abs(value - ground_)]++;
    const limit = Math.max(36, at(0.97, apart) * 0.5);
    const found = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) if (Math.abs(light[y * w + x] - ground_) > limit && within(quad, x0 + x + 0.5, y0 + y + 0.5)) found.push([left + x0 + x, top + y0 + y]);
    }
    // (Hardly anything stands out: then the line as a whole is lit.)
    while (found.length < 60) found.push([left + x0 + random() * w, top + y0 + random() * h]);
    return found;
  });
}

// --------------------------------------------------------------- shapes

const river = (curve, width, speed = 0.045, fade = 0, twist = 5.6) => ({ kind: 'river', p: [...curve, width, speed, twist, fade] });
const wave = (y, amp, x, width, thick = 1, voice = 0) => ({ kind: 'wave', p: [y, amp, x, width, thick, voice] });
const swirl = (x, y, radius, squash = 0.66, tilt = -0.32, speed = 1) => ({ kind: 'swirl', p: [x, y, radius, squash, tilt, speed] });
const rim = (n, speed, spread, tail, radius) => ({ kind: 'rim', p: [n, speed, spread, tail, radius] });
const points = (targets, { dissolve = -1, over = 0.8, jitter = 0.35, written = 1, bright = 0.95 } = {}) => ({ kind: 'points', targets, p: [dissolve, jitter, written, bright, over] });
const threads = (targets, speed = 0.4, wobble = 3, bright = 1) => ({ kind: 'threads', targets, p: [speed, wobble, bright] });
const burstShape = (x, y, radius, from, over = 0.7, fall = 24) => ({ kind: 'burst', p: [x, y, radius, from, over, fall] });

/**
 * The same face as the light had: level(), calm(), anchor() (where an answer is
 * waited for) and what app.js calls on it.
 */
export function createScenes(canvas, { level = () => 0, calm = () => false, anchor = () => null } = {}) {
  const root = document.documentElement;
  let state = 'idle';
  let place = 'talk';
  let soft = 1;
  let friend = false;
  let glad = false; // particles are drawn
  let due = 0;
  let dueAt = 0;
  let last = new Map(); // layer → what it was set to
  let scroller = null; // what the picture over the page is fixed to
  let based = 0;
  let resting = 0;
  let bumped = 0;
  let waited = -1e9; // when a translation was last seen being waited for
  let visited = false; // the Logbuch’s name has been written on this visit
  let fields = null; // the fields of „Was jetzt?“ the stream lay in
  const once = new WeakSet(); // what has had its one moment
  let thought = -1e9; // when an answer was last waited for
  let bursts = 0;

  let heard = 0; // how loud the translator hears it just now
  document.addEventListener('wave-level', (event) => { heard = Math.min(1, Number(event.detail) || 0); });
  const stream = createStream(canvas, {
    level: () => Math.max(level(), heard *= 0.96, bumped *= 0.9),
    calm,
    onGl(ok) {
      glad = ok;
      root.classList.toggle('stream', ok);
      if (ok) later(0);
    },
  });
  glad = stream.gl;
  root.dataset.light = glad ? 'gl' : 'css';

  const W = () => innerWidth;
  const H = () => innerHeight;
  const sx = () => W() / 390;
  const sy = () => H() / 844;
  // A point of the design (390 × 844) on this screen.
  const at = (x, y) => [Math.round(x * sx()), Math.round(y * sy())];
  const curve = (list) => list.flatMap((value, i) => Math.round(value * (i % 2 ? sy() : sx())));

  // ------------------------------------------------------- one moment only

  function burst(x, y, radius = 110, { front = true, colours = PLACES[place], over = 0.75, count = 300 } = {}) {
    if (!glad || calm()) return;
    const id = `burst:${bursts = (bursts + 1) % 5}`;
    stream.remove(id);
    stream.set(id, burstShape(Math.round(x), Math.round(y), radius, stream.clock, over), { front, from: 400 * (bursts % 5), count, colours, dur: over, spread: 0, now: true, life: over + 0.1, white: 0.16, dt: 0.022 });
  }

  // Particles that fly from one place to another and are gone.
  function flight(id, from, to, colours, { count = 420, over = 0.75, front = true } = {}) {
    if (!glad || calm()) return;
    stream.remove(id);
    const start = points(scatter(count, from), { written: 0, jitter: 1.5, bright: 0.85 });
    stream.set(id, points(scatter(count, to), { written: 0, jitter: 1.5, bright: 0.9, dissolve: stream.clock + over, over: 0.4 }), {
      front, count, colours, from0: start, dur: over * 0.75, spread: over * 0.35, amp: 46, life: over + 0.55, white: 0.14, dt: 0.028,
    });
  }

  // Letters formed out of particles, which then rise and are gone.
  function write(element, from, { id = 'write', count = 2200, colours = PLACES[place], hold = 0.85, dur = 0.55 } = {}) {
    if (!glad || calm()) return false;
    const targets = letters(count, element);
    if (!targets) return false;
    // (Small writing takes fewer: else it would be one white patch.)
    const taken = Math.min(count, Math.max(300, Math.round(targets.ink / 3.2)));
    stream.remove(id);
    stream.set(id, points(targets, { dissolve: stream.clock + hold + 0.1, over: 0.6, jitter: 0.3, bright: 0.62 }), {
      front: true, count: taken, colours, from0: from, dur, spread: 0.22, amp: 34, life: hold + 1, white: 0.16, dt: 0.018, width: 0.78,
    });
    return true;
  }

  // ------------------------------------------------------- where one is

  const ground = (colours, strength = 1) => stream.ground([
    { x: W() * 0.5, y: H() * 0.19, r: W() * 0.95, alpha: 0.22 * strength, colour: colours[0] },
    { x: W() * 0.86, y: H() * 0.78, r: W() * 0.85, alpha: 0.09 * strength, colour: colours[2] },
    { x: W() * 0.06, y: H() * 0.52, r: W() * 0.7, alpha: 0.055 * strength, colour: colours[1] },
  ]);

  // The calm current at the top, while there is something to read below.
  const calmTop = (alpha = 0.5) => [river(curve([-60, 30, 110, 110, 260, -40, 450, 70]), 26 * sx(), 0.035), { alpha }];

  // The wave while it listens, and the small one in the pill or the button.
  function listening(want, waveBox, colours) {
    const heard = box($('heard'));
    const y = heard ? Math.min(H() * 0.41, (heard[1] + 70) / 2) : H() * 0.39;
    want.main = [wave(Math.round(y), 22, -40, W() + 80, 2.3, 92 * sy()), { alpha: 0.55, dur: 0.6, amp: 60, colours }];
    if (waveBox) {
      const [x, top, w, h] = waveBox;
      want.mini = [wave(top + h / 2, 4, x - 8, w + 16, Math.min(0.5, h / 70), h * 0.55), { front: true, count: 620, alpha: 1, width: 1, colours, dur: 0.4 }];
    }
  }

  function chat(want, colours) {
    const messages = $('messages');
    const waveBox = box($('waves'));
    const mode = $('composer')?.dataset.mode;
    const small = (y = waveBox) => {
      if (!y || (mode !== 'think' && mode !== 'speak')) return;
      const [x, top, w, h] = y;
      want.mini = [wave(top + h / 2, mode === 'think' ? 6 : 3, x, w, 0.32, h * 0.5), { front: true, count: 360, alpha: 1, width: 0.9, colours }];
    };
    if (state === 'listening') return listening(want, waveBox, colours);
    if (state === 'thinking' || state === 'working') {
      const spot = anchor() ?? { x: W() / 2, y: H() * 0.3 };
      want.main = [swirl(Math.round(spot.x), Math.round(spot.y - 8), Math.min(128 * sx(), 150), 0.66, -0.32, 1.15), { alpha: 1, dur: 0.7, amp: 46, width: 1.05 }];
      return small();
    }
    small();
    const greeting = $('greeting');
    if (shown(greeting) && !messages.querySelector('.message, .lesson-card')) {
      const head = box(greeting.querySelector('h1'));
      want.main = [river(curve([-60, 125, 150, 5, 190, 465, 450, 245]), 82 * sx(), 0.045, Math.round((head?.[1] ?? H() * 0.5) - 20)), { alpha: 1.25, dur: 1, amp: 40 }];
      return;
    }
    // Friend mode: two strands, hers warm and yours blue.
    if (friend) {
      want.main = [{ kind: 'braid', p: [Math.round(58 * sy()), 20, -40, W() + 80, 0.021, 1.1, 1] }, { alpha: 0.6, tints: ['#ff7ab0', '#4aa0ff'], dur: 1 }];
    } else want.main = calmTop(state === 'speaking' ? 0.8 : 0.48);
    if (state === 'speaking') want.voice = [wave(Math.round(H() - 130), 3, -40, W() + 80, 0.7, 46), { count: 700, alpha: 0.42, colours }];
  }

  // The first sentence of her answer is formed out of the swirl.
  function answer() {
    if (state !== 'speaking' && state !== 'idle') return;
    const fresh = performance.now() - thought < 2500;
    const lead = all('#messages .message:not(.user):not(.error) .lead').at(-1);
    if (!lead || once.has(lead) || !lead.textContent.trim()) return;
    once.add(lead);
    // (An answer that was there already, as in a chat opened again, stays as it is.)
    if (!fresh) return;
    const spot = anchor() ?? { x: W() / 2, y: H() * 0.3 };
    const from = swirl(Math.round(spot.x), Math.round(spot.y - 8), Math.min(128 * sx(), 150), 0.66, -0.32, 1.15);
    if (calm()) return;
    lead.classList.add('stream-born');
    // (A moment later: by then the list has come to its place.)
    setTimeout(() => lead.isConnected && write(lead, from), 220);
  }

  // „Gemerkt: …“: a few of them carry it up to her name.
  function noted() {
    const line = all('#messages .learned').at(-1);
    if (!line || once.has(line)) return;
    once.add(line);
    const from = box(line);
    const to = box($('persona-title')) ?? box($('place-name'));
    if (from && to && Date.now() - born > 1500) flight('seed', [from[0], from[1], Math.min(from[2], 180), from[3]], pad(to, -3), ['#ff7ab0', '#ffb36a', '#b06cff'], { count: 260, over: 1 });
  }
  const born = Date.now();

  function now(want) {
    const panel = one('.now-root:not([hidden]) .now-panel');
    const body = one('.now-body', panel);
    const window_ = box(body);
    const rects = [];
    const tints = [];
    for (const tile of all('.now-tile', panel)) {
      const tone = [...tile.classList].map((c) => c.slice(4)).find((c) => TONES[c]);
      // (Where the sheet stands once it has grown, not where it is on the way.)
      const [x, y, w, h] = laid(tile, one('.now-root'));
      if (y + h < laid(body, one('.now-root'))[1] || y > H() || rects.length >= 8) continue;
      // Above or beside what is written on the field.
      if (w > 240 && h < 108) rects.push([x + w * 0.5, y + 6, w * 0.47, h - 12]);
      else rects.push([x + 10, y + 4, w - 20, Math.min(h * 0.4, h - 62)]);
      tints.push(TONES[tone] ?? TONES.research);
    }
    if (rects.length) {
      want.tiles = [{ kind: 'tiles', p: [rects.length, 0.085, 0.42] }, {
        front: true, count: 1900, rects, tints, alpha: 1, dur: 0.85, spread: 0.35, amp: 60, width: 0.95,
        from0: river(curve([-60, 125, 150, 5, 190, 465, 450, 245]), 82 * sx(), 0.045),
      }];
    }
    return { host: one('.now-root'), scroll: body, clip: window_ };
  }

  function menu(want, dialog) {
    const b = box(dialog);
    if (b && b[1] > 110) want.main = [river(curve([-60, 30, 110, 110, 260, -40, 450, 70]), 30 * sx(), 0.035), { alpha: 0.75 }];
    return { host: dialog, scroll: one('.sheet-body, .menu-body', dialog) };
  }

  // A lesson: the current runs to the station that is next.
  function lesson(want, colours) {
    const messages = $('messages');
    const clip = box(messages);
    const task = one('.lesson-card.task', messages);
    const node = one('.stop.current .node', messages);
    if (state === 'listening') listening(want, box($('waves')), colours);
    else if (state === 'thinking') chat(want, colours);
    else if (task) {
      want.main = [river(curve([-60, 800, 110, 880, 260, 740, 450, 800]), 40 * sx(), 0.04), { alpha: 0.28 }];
      // The way done so far glows.
      const done = box(one('.progress .now', task));
      const first = box(one('.progress i', task));
      if (done && first) {
        const y = done[1] + done[3] / 2;
        want.way = [threads(ways(500, smooth([[first[0], y], [done[0] + done[2], y]], 24)), 0.5, 3.4), { front: true, count: 500, alpha: 1, colours, dur: 0.6, key: `${done}` }];
      }
      const right = all('.answer .tile.right, .answer.right .tile, .bank ~ .good, .tile.good', task).map(box).filter(onScreen);
      const built = all('.answer .tile', task).map(box).filter(onScreen);
      const verdict = one('.verdict.good, .feedback.right, .right', task);
      if ((right.length || verdict) && built.length) {
        const rects = (right.length ? right : built).slice(0, 10).map((r) => pad(r, 2));
        const [mx, my] = middle(built.at(-1));
        want.rims = [rim(rects.length, 130, 3, 0.6, 24), { front: true, count: Math.min(1100, 180 * rects.length), rects, colours, alpha: 0.75, width: 0.85, dur: 0.7, amp: 26, from0: swirl(mx, my + 60, 110, 0.5, 0, 2) }];
      }
    } else if (node) {
      const circle = box(one('.circle', node)) ?? box(node);
      const [cx, cy] = middle(circle);
      const R = circle[2] / 2 + 5;
      want.main = [river([W() + 50, cy - 190 * sy(), W() * 0.55, cy - 120 * sy(), W() * 1.08, cy - 44, cx + R * 0.8, cy - R * 0.6].map(Math.round), 15, 0.06, 0, 4), { alpha: 0.7, dur: 1, colours }];
      if (onScreen(circle) && circle[1] > clip[1] - 10) want.ring = [rim(1, 55, 7, 1, R), { front: true, count: 460, rects: [[cx - R, cy - R, R * 2, R * 2]], colours, alpha: 0.9, dur: 0.9, amp: 16, from0: swirl(cx, cy, 64, 1, 0) }];
    } else want.main = calmTop(0.45);
    return { scroll: messages, clip };
  }

  function translator(want, screen) {
    const colours = PLACES.translate;
    const tab = one('.tr-tabs', screen)?.dataset.on ?? 'speak';
    const cam = one('.tr-cam', screen);
    const low = [river(curve([-60, 700, 120, 640, 250, 780, 450, 690]), 44 * sx(), 0.035), { alpha: 0.4, colours }];
    if (shown(cam)) {
      const stage = box(one('.tr-stage', cam));
      const shutter = box(one('.tr-shutter', cam));
      const lines = all('.tr-line span', cam).filter((span) => box(span));
      if (cam.dataset.view === 'result' && lines.length) {
        if (!once.has(lines[0])) {
          lines.forEach((line) => once.add(line));
          setTimeout(() => write(one('.tr-lines', cam), stage ? wave(Math.round(stage[1] + stage[3] * 0.75), 30, -40, W() + 80, 2) : low[0], { count: 2400, colours, hold: 1.1, dur: 0.8 }), 200);
        }
        want.main = [low[0], { alpha: 0.22, colours }];
      } else if (shutter && one('.tr-shutter:not([disabled])', cam) && cam.dataset.view === 'live') {
        const [cx, cy] = middle(shutter);
        const R = shutter[2] / 2 + 3;
        want.ring = [rim(1, 70, 9, 1, R), { front: true, count: 700, rects: [[cx - R, cy - R, R * 2, R * 2]], colours, dur: 0.8, amp: 40, from0: swirl(cx, cy - 160, 160, 0.8, 0) }];
        want.main = [low[0], { alpha: 0.18, colours }];
      } else if (stage) {
        // It is being read: a curtain of light goes down the picture.
        const down = Math.floor(stream.clock / 1.5) % 2;
        want.sweep = [wave(Math.round(stage[1] + (down ? stage[3] - 8 : 8)), 7, stage[0], stage[2], 0.9), { front: true, count: 800, colours, alpha: 0.75, dur: 1.5, spread: 0.12, amp: 0, key: `sweep${down}` }];
        want.main = [low[0], { alpha: 0.18, colours }];
        later(1500);
      }
      return {};
    }
    if (tab === 'ask') {
      chat(want, colours);
      return { scroll: $('messages'), clip: box($('messages')) };
    }
    const pane = all('.tr-screen', screen).filter(shown).at(-1) ?? screen;
    const scroll = one('.tr-scroll', pane);
    if (tab === 'read') {
      want.main = low;
      return { scroll, clip: box(scroll) };
    }
    const input = one('.tr-field', screen);
    const field = input?.checkVisibility?.({ opacityProperty: true, visibilityProperty: true, checkOpacity: true, checkVisibilityCSS: true }) ? box(input) : null;
    // (Its own wave, where it can be seen: sprechen.js says so.)
    const talk = box(one('.tr-dock .tr-talk.tr-seen', screen));
    const result = all('.tr-turn:not(.tr-live)', screen).at(-1);
    const pending = result && one('.tr-pending, .tr-wait', result);
    if (state === 'listening' || one('.tr-talk.tr-on', screen)) {
      listening(want, talk && pad(talk, -14), colours);
    } else if (pending || state === 'thinking' || state === 'working') {
      want.main = [swirl(Math.round(W() / 2), Math.round(H() * 0.36), Math.round(150 * sx()), 0.66, -0.32, 1.3), { alpha: 1, colours, dur: 0.6 }];
    } else {
      if (result) want.main = calmTop(0.4);
      else if (field) {
        // Up into the field.
        want.main = [river([W() * 0.06, H() * 0.42, W() * 0.95, H() * 0.48, W() * 0.2, H() * 0.68, field[0] + field[2] / 2, field[1] + 6].map(Math.round), 38 * sx(), 0.085), { alpha: 0.7, colours, dur: 0.9 }];
      } else want.main = [river(curve([-60, 560, 120, 380, 270, 620, 450, 430]), 52 * sx(), 0.04), { alpha: 0.75, colours, dur: 1 }];
      want.main[1].colours = colours;
      if (talk) {
        const [x, y, w, h] = pad(talk, -16);
        want.mini = [wave(y + h / 2, 5, x, w, 0.4, 16), { front: true, count: 420, alpha: 0.85, width: 0.85, colours }];
      }
    }
    if (field) want.field = [rim(1, 120, 5, 0.75, field[3] / 2), { front: true, count: 750, rects: [pad(field, 1)], colours, alpha: document.activeElement?.classList.contains('tr-field') ? 1 : 0.5, dur: 0.8, amp: 40, from0: wave(H() * 0.85, 10, -40, W() + 80, 2) }];
    // The translation is written for the other one.
    const said = result && one('.tr-out', result);
    // (The card is drawn anew when the words arrive: what counts is that they
    // were being waited for just now.)
    if (pending) waited = performance.now();
    if (said && !pending && performance.now() - waited < 2500 && !once.has(said) && onScreen(box(said))) {
      once.add(said);
      waited = -1e9;
      said.classList.add('stream-born');
      // (A moment later: by then the list has come to its place.)
      setTimeout(() => said.isConnected && write(said, swirl(Math.round(W() / 2), Math.round(H() * 0.4), Math.round(150 * sx())), { colours }), 220);
    }
    return { scroll, clip: box(scroll) };
  }

  function notebooks(want, screen) {
    const view = screen.dataset.view;
    const violet = screen.matches('[data-view="source"]:has(.rs-report)');
    const colours = violet ? PLACES.research : PLACES.notebook;
    const live = one('dialog.rs-live[open]', screen);
    const sheet = one('dialog[open]', screen);
    if (live) return research(want, live);
    // Motes drifting about.
    want.main = [wave(H() * 0.5, 22, -40, W() + 80, 24), { count: 420, alpha: 0.5, colours, width: 1.1 }];
    if (sheet) return { host: sheet };
    const scroll = one('.nb-screen .tr-scroll', screen);
    const clip = box(scroll);
    if (view === 'netz') return { net: screen };
    if (view === 'quellen' || view === 'books' || view === 'list' || one('.nb-book, .nb-source', screen)) {
      const cards = all('.nb-source, .nb-book, .nb-open', scroll ?? screen).filter((e) => e.matches('.tr-card')).slice(0, 10);
      const rects = cards.map(box).filter((b) => b && clip && b[1] >= clip[1] - 2 && b[1] + b[3] <= clip[1] + clip[3] + 2);
      if (rects.length) {
        const sources = view === 'quellen';
        const [fx, fy] = [rects[0][0], rects[0][1]];
        want.rims = [rim(rects.length, 90, 3.5, 0.55, 24), { front: true, count: Math.min(1800, 420 * rects.length), rects, tints: sources ? rects.map((_, i) => SOURCES[i % 3]) : null, colours, alpha: 0.95, dur: 0.75, spread: 0.3, amp: 44, from0: river([W() + 30, fy - 90, W() * 0.6, fy - 30, W() * 0.4, fy - 70, fx, fy].map(Math.round), 22, 0.18) }];
        const end = Math.max(...rects.map((r) => r[1] + r[3]));
        if (end < H() - 220) want.main = [river([-60, end + 70, W() * 0.35, end + 20, W() * 0.6, end + 180, W() + 60, end + 90].map(Math.round), 46 * sx(), 0.035), { count: 1100, alpha: 0.5, colours, dur: 1.2 }];
      }
    }
    if (view === 'source') want.main = calmTop(0.4);
    const report = violet && one('.rs-report h2, .rs-short h2, .rs-report h3', screen);
    if (report && !once.has(report)) {
      once.add(report);
      if (write(report, river(curve([-60, -40, 120, 120, 260, -20, 450, 90]), 60, 0.1), { colours, hold: 1.1, dur: 0.9 })) report.classList.add('stream-born');
    }
    return { scroll, clip };
  }

  // She reads: a wheel of light below the card, and what is read flows into the count.
  function research(want, dialog) {
    const colours = PLACES.research;
    const b = box(dialog);
    const card = box(one('.peek', dialog));
    const count = box(one('.rs-count b, .rs-count, .rs-read b', dialog));
    const y = card ? Math.min(H() - 190, card[1] + card[3] + 70 * sy()) : H() * 0.7;
    // (Over the sheet: it covers the whole screen.)
    want.sweep = [swirl(Math.round(W() / 2), Math.round(y), Math.round(168 * sx()), 0.31, -0.07, 1.25), { front: true, count: 3000, alpha: 1, colours, dur: 1.1, amp: 60, from0: swirl(Math.round(W() / 2), Math.round(H() * 0.84), 70, 1, 0, 2) }];
    const reading = box(one('[aria-current="true"], .rs-chip.now, .now', dialog));
    if (count && reading) {
      const [cx, cy] = middle(reading);
      const [tx, ty] = middle(count);
      want.way = [threads(ways(420, smooth([[cx, cy], [cx - 30, (cy + ty) / 2], [tx, ty]], 30)), 0.45, 4), { front: true, count: 420, alpha: 0.75, colours, dur: 0.7, key: `${cx},${cy}` }];
    }
    return { host: dialog, quiet: b };
  }

  function logbook(want, screen) {
    const colours = PLACES.logbook;
    const view = screen.dataset.view;
    const sheet = one('dialog[open]', screen);
    want.main = [wave(H() * 0.55, 22, -40, W() + 80, 22), { count: 380, alpha: 0.42, colours, width: 1.1 }];
    want.low = [river(curve([-60, 690, 140, 600, 220, 880, 450, 720]), 58 * sx(), 0.03), { from: 380, count: 1200, alpha: 0.3, colours }];
    if (sheet) return { host: sheet };
    const scroll = one('.tr-scroll', screen);
    const clip = box(scroll);
    const title = one('.tr-title h1', screen);
    if (title && !visited && view === 'rooms') {
      visited = true;
      if (write(title, river(curve([450, -60, 260, 120, 120, -80, -60, 60]), 40, 0.12), { colours, count: 1400, hold: 0.9, dur: 0.75 })) title.classList.add('stream-born');
    }
    const inside = (r) => r && clip && r[1] + r[3] > clip[1] && r[1] < clip[1] + clip[3];
    if (view === 'rooms') {
      const rooms = all('.lb-room', scroll ?? screen).filter((room) => inside(box(room)));
      const open = rooms.find((room) => !room.querySelector('.lb-done, .lb-finished')) ?? rooms.at(-1);
      if (open) {
        const marks = rooms.slice(0, rooms.indexOf(open) + 1).map((room) => {
          const mark = box(one('.lb-shape', room));
          const r = box(room);
          return mark ? middle(mark) : [r[0] - 20, r[1] + r[3] / 2];
        }).filter((p) => p[1] > clip[1] && p[1] < clip[1] + clip[3]);
        if (marks.length) {
          const x = marks[0][0];
          const end = marks.at(-1);
          const path = smooth([[W() + 30, clip[1] - 78], [W() * 0.62, clip[1] - 40], [x + 40, clip[1] - 14], [x, Math.max(clip[1] + 14, marks[0][1] - 60)], ...marks], 30);
          want.way = [threads(ways(1500, path), 0.42, 4.2), { front: true, count: 1500, alpha: 0.95, colours, dur: 1.1, spread: 0.5, amp: 60, from0: wave(H() * 0.12, 30, -40, W() + 80, 3), key: path.length + ':' + Math.round(end[1]) }];
          want.eddy = [swirl(Math.round(end[0]), Math.round(end[1]), 22, 1, 0, 1.6), { front: true, from: 1500, count: 260, alpha: 0.95, colours, dur: 1.2, width: 0.9 }];
        }
      }
    }
    const cards = all(view === 'rooms' ? '.lb-room' : '.tr-card', scroll ?? screen).map(box).filter((r) => r && clip && r[1] >= clip[1] && r[1] + r[3] <= clip[1] + clip[3]).slice(0, 10);
    if (cards.length) want.rims = [rim(cards.length, 70, 2.5, 0.42, view === 'rooms' ? 26 : 24), { front: true, count: Math.min(1500, 300 * cards.length), rects: cards, colours, alpha: 0.85, width: 0.9, dur: 0.9, spread: 0.4, amp: 50, from0: river(curve([450, 20, 250, 260, 120, -20, -60, 240]), 40 * sx(), 0.1) }];
    return { scroll, clip };
  }

  // A room is done: a great check mark, which then flies to the word.
  function finished(button) {
    const screen = button.closest('.tr');
    const [cx, cy] = [W() / 2, H() * 0.42];
    const size = Math.min(W() * 0.34, 136);
    const count = 2300;
    const mark = inked(count, [cx - size, cy - size, size * 2, size * 2], (pen) => {
      pen.lineCap = pen.lineJoin = 'round';
      pen.lineWidth = size * 0.17;
      pen.beginPath();
      pen.moveTo(cx - size * 0.46, cy + size * 0.02);
      pen.lineTo(cx - size * 0.12, cy + size * 0.35);
      pen.lineTo(cx + size * 0.5, cy - size * 0.32);
      pen.stroke();
      pen.lineWidth = size * 0.05;
      pen.beginPath();
      pen.arc(cx, cy, size * 0.86, 0, Math.PI * 2);
      pen.stroke();
    });
    const from = box(button) ?? [cx - 100, cy, 200, 40];
    stream.remove('done');
    stream.set('done', points(mark, { jitter: 1, bright: 0.85, written: 0 }), { front: true, count, colours: ['#5cff78', '#b8f264', '#3ff0c0'], from0: points(scatter(count, from), { written: 0 }), dur: 0.55, spread: 0.18, amp: 50, white: 0.1, dt: 0.02, width: 1.1 });
    burst(cx, cy, size * 1.9, { colours: PLACES.logbook, over: 1, count: 500 });
    setTimeout(() => {
      const badge = box(one('.lb-done', screen));
      const to = badge ? pad(badge, -4) : [cx - 40, 120, 80, 14];
      stream.set('done', points(scatter(count, to), { written: 0, jitter: 2, dissolve: stream.clock + 0.7, over: 0.3, bright: 0.35 }), { front: true, count: 420, alpha: 0.7, dur: 0.6, spread: 0.25, amp: 70 });
      stream.remove('done', 1.25);
      setTimeout(() => badge && burst(...middle(badge), 40, { over: 0.6, count: 120 }), 700);
    }, 1250);
  }

  // ------------------------------------------------------- the tools (tools/)

  const TOOL_COLOURS = { see: PLACES.talk, circle: PLACES.notebook, scan: PLACES.translate, record: PLACES.learn, sha: PLACES.logbook };

  // Threads along a closed line on the screen.
  const along = (line, count, colours) => [
    threads(ways(count, line.map((point, i) => [...point, ...line[(i + 1) % line.length]])), 0.5, 2.6),
    { front: true, count, colours, alpha: 1, width: 1, dur: 0.45, key: line.flat().map((v) => Math.round(v / 3)).join() },
  ];
  const frameOf = (b, colours, radius, count = 520) => [rim(1, 100, 3, 0.55, radius), { front: true, count, rects: [b], colours, alpha: 0.75, width: 0.85, dur: 0.8, amp: 22 }];
  const turning = (x, y, radius, count = 1500, front = true) => [swirl(Math.round(x), Math.round(y), radius, 0.66, -0.32, 1.15), { front, count, alpha: 0.95, dur: 0.7, amp: 46, width: 1.05 }];

  // The check, the cross or the question mark of a compared checksum.
  function sign(kind, [x, y, w, h]) {
    const [cx, cy] = [x + w / 2, y + h / 2];
    const size = Math.min(w, h) / 2;
    return inked(1500, [x - 4, y - 4, w + 8, h + 8], (pen) => {
      pen.lineCap = pen.lineJoin = 'round';
      pen.lineWidth = size * 0.07;
      pen.beginPath();
      pen.arc(cx, cy, size * 0.94, 0, Math.PI * 2);
      pen.stroke();
      pen.lineWidth = size * 0.2;
      pen.beginPath();
      if (kind === 'same') {
        pen.moveTo(cx - size * 0.48, cy + size * 0.02);
        pen.lineTo(cx - size * 0.13, cy + size * 0.36);
        pen.lineTo(cx + size * 0.5, cy - size * 0.32);
        pen.stroke();
      } else if (kind === 'other') {
        for (const side of [1, -1]) {
          pen.moveTo(cx - size * 0.36, cy - size * 0.36 * side);
          pen.lineTo(cx + size * 0.36, cy + size * 0.36 * side);
        }
        pen.stroke();
      } else {
        pen.font = `700 ${Math.round(size * 1.3)}px sans-serif`;
        pen.textAlign = 'center';
        pen.textBaseline = 'middle';
        pen.fillText('?', cx, cy + size * 0.06);
      }
    });
  }

  function tools(want, screen) {
    const { kind, view } = screen.dataset;
    const { stage, lasso, quad } = screen.scene;
    const colours = TOOL_COLOURS[kind] ?? PLACES.talk;
    const b = box(stage);
    const scroll = all('.kit-view', screen).find(shown);
    if (kind === 'see' || kind === 'circle') {
      if (!b) return { host: screen };
      const [x, y, w, h] = b;
      if (lasso) want.way = along(lasso, 620, colours);
      if (view === 'thinking') want.main = turning(x + w / 2, y + h / 2, Math.min(w, h) * 0.3);
      else if (view === 'listening') want.mini = [wave(Math.round(y + h - 66), 7, x + 24, w - 48, 1, 44), { front: true, count: 900, alpha: 1, width: 1, colours, dur: 0.4 }];
      else {
        want.rims = frameOf(b, colours, 30);
        if (view === 'speaking') want.mini = [wave(Math.round(y + h - 40), 4, x + 40, w - 80, 0.5, 22), { front: true, count: 420, alpha: 0.9, width: 0.9, colours, dur: 0.4 }];
      }
    } else if (kind === 'scan') {
      if (view === 'working') want.main = turning(W() / 2, H() * 0.42, 110);
      else if (quad) want.way = along(quad, 720, colours);
      else if (view === 'live' && b) want.rims = frameOf(b, colours, 30, 420);
    } else if (kind === 'record') {
      if (view === 'recording' && b) {
        const [cx, cy] = middle(b);
        want.main = [wave(Math.round(cy), 24, -40, W() + 80, 2.2, 96 * sy()), { alpha: 0.6, dur: 0.6, amp: 60, colours }];
        want.ring = [rim(1, 70, 6, 1, b[2] / 2 + 8), { front: true, count: 420, rects: [[cx - b[2] / 2 - 8, cy - b[3] / 2 - 8, b[2] + 16, b[3] + 16]], colours, alpha: 0.95, dur: 0.6, amp: 20 }];
      } else if (b && (view === 'idle' || view === 'starting')) {
        const [cx, cy] = middle(b);
        const R = b[2] / 2 + 10;
        want.ring = [rim(1, 55, 7, 1, R), { front: true, count: 520, rects: [[cx - R, cy - R, R * 2, R * 2]], colours, alpha: 0.9, dur: 0.9, amp: 18, from0: swirl(cx, cy, R, 1, 0) }];
        want.main = calmTop(0.6);
      } else if (state === 'thinking') want.main = turning(W() / 2, H() * 0.3, 120, 1100, false);
      else want.main = calmTop(0.45);
    } else if (kind === 'sha') {
      const verdict = one('.kit-screen', screen)?.dataset.verdict;
      if (view === 'busy') want.main = b ? turning(...middle(b), Math.min(140, b[3] * 0.48), 2600, false) : calmTop(0.4);
      else if (view === 'pick' && b) {
        want.rims = frameOf(b, colours, 34);
        want.main = calmTop(0.6);
      } else if (verdict && b && onScreen(b)) {
        const tone = { same: ['#5cff78', '#b8f264', '#3ff0c0'], other: ['#ff5f52', '#ff8a80', '#ff3d6e'], unknown: ['#ffc46b', '#ff9a3d', '#ffe08a'] }[verdict];
        const [cx, cy] = middle(b);
        want.field = [points(sign(verdict, b), { jitter: 0.9, bright: 0.85, written: 0 }), { front: true, count: 1500, colours: tone, alpha: 1, width: 1.05, dur: 0.6, spread: 0.2, amp: 46, from0: swirl(Math.round(cx), Math.round(cy), 100, 0.8, 0, 2), key: `${verdict}|${Math.round(cx / 3)}|${Math.round(cy / 3)}` }];
      } else want.main = calmTop(0.4);
    }
    return { host: screen, scroll: scroll?.matches('.kit-scroll') ? scroll : null, clip: scroll?.matches('.kit-scroll') ? box(scroll) : null };
  }

  // The net of a notebook, laid over with threads along its lines.
  let net = null;
  function netLayers(want, screen) {
    const canvas_ = one('.net-canvas', screen);
    const b = box(canvas_);
    if (!net || !b) return;
    const sheet = box(one('.net-sheet:not([hidden])', screen));
    const limit = Math.min(b[1] + b[3] - 56, sheet?.[1] ?? Infinity);
    const visible = (p) => p[0] > 2 && p[0] < W() - 2 && p[1] > b[1] + 48 && p[1] < limit;
    const place_ = new Map(net.nodes.map((n) => [n.key, [b[0] + n.x, b[1] + n.y]]));
    const segments = [];
    for (const edge of net.edges) {
      const from = place_.get(edge.a);
      const to = place_.get(edge.b);
      if (from && to && visible(from) && visible(to) && edge.dim !== 'dim') segments.push([...from, ...to]);
    }
    const key = `${segments.length}:${segments.reduce((s, g) => s + g[0] + g[3], 0) | 0}`;
    if (segments.length) {
      want.way = [threads(ways(1700, segments), 0.42, 2.2, 0.8), { front: true, count: 1700, colours: ['#ff8c64', '#ff6ab0', '#5aaaff'], alpha: 0.72, width: 0.9, dt: 0.06, white: 0.02, spread: last.has('way') ? 0.15 : 0.55, dur: last.has('way') ? 0.45 : 1.1, amp: last.has('way') ? 8 : 40, from0: points(scatter(1700, [20, b[1] + 60, W() - 40, Math.max(80, limit - b[1] - 80)]), { written: 0 }), key }];
    }
    const focus = net.nodes.find((n) => n.strong);
    if (focus && sheet) {
      const [cx, cy] = place_.get(focus.key);
      const rects = [44, 70].map((r) => [cx - r, cy - r, r * 2, r * 2]).filter((r) => r[1] > b[1]);
      if (rects.length) want.ring = [rim(rects.length, 90, 2, 0.5, 80), { front: true, count: 500, rects, colours: PLACES.notebook, alpha: 0.8, width: 0.85, dur: 0.8, from0: swirl(cx, cy, 90, 1, 0) }];
      const quotes = all('.net-sheet .net-card, .net-sheet .net-quote', screen).map(box).filter((r) => r && r[1] + r[3] < b[1] + b[3]).slice(0, 4);
      if (quotes.length) want.rims = [rim(quotes.length, 120, 2, 0.4, 18), { front: true, from: 1700, count: 600, rects: quotes, colours: PLACES.notebook, alpha: 0.85, dur: 0.9, amp: 30, from0: swirl(cx, cy, 60, 1, 0) }];
    }
  }
  document.addEventListener('net-drawn', (event) => {
    net = event.detail;
    later(40);
  });

  // ------------------------------------------------------- reading a photo
  // scan.js says how far it is; the particles do the rest on its picture.

  const SCAN = ['#2f8cff', '#8a5cff', '#ff4fa8'];
  const photo = { ids: new Set(), timers: [], groups: [], lines: [], on: false };
  const soon = (ms, task) => photo.timers.push(setTimeout(task, ms));
  const put = (id, shape, options) => {
    photo.ids.add(id);
    stream.set(id, shape, { front: true, colours: SCAN, ...options });
  };
  const take = (id) => {
    photo.ids.delete(id);
    stream.remove(id, 0.01);
  };
  const hushed = () => {
    photo.timers.forEach(clearTimeout);
    photo.timers = [];
    [...photo.ids].forEach(take);
  };
  const round = (id, rect, radius, options, speed = 90, spread = 3, tail = 0.7) => put(id, rim(1, speed, spread, tail, radius), { rects: [rect], ...options });

  // The card where it lies now, and where it is going to (scan.js moves it).
  function cards(ui) {
    const stage = ui.stage.getBoundingClientRect();
    const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = ui.card;
    const here = [stage.left + x, stage.top + y, w, h];
    const move = /translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([\d.]+)\)/.exec(ui.card.style.transform);
    if (!move) return [here, here];
    const [dx, dy, k] = move.slice(1).map(Number);
    return [here, [here[0] + dx + (w * (1 - k)) / 2, here[1] + dy + (h * (1 - k)) / 2, w * k, h * k]];
  }

  function reading({ ui }) {
    const [card] = cards(ui);
    const [mx, my] = middle(card);
    round('scanRim', card, 26, { count: 900, alpha: 0.9, dur: 1, amp: 60, from0: swirl(Math.round(mx), Math.round(my), Math.round(card[2] * 0.75), 0.9, 0) }, 70, 5, 0.8);
    // A current goes down over the picture and up again while it is read.
    let down = false;
    const sweep = () => {
      down = !down;
      put('scanSweep', wave(Math.round(card[1] + (down ? card[3] - 26 : 26)), 12, card[0] + 6, card[2] - 12, 1.5), { from: 900, count: 1700, alpha: 0.95, width: 0.9, dur: 1.35, spread: 0.18, amp: 0, white: 0.12, key: `${down}`, ...(photo.ids.has('scanSweep') ? {} : { from0: wave(Math.round(card[1] + 10), 40, -40, W() + 80, 3) }) });
      soon(1350, sweep);
    };
    sweep();
  }

  function wordsFound({ ui, found }) {
    hushedSweep();
    const [card] = cards(ui);
    const quads = found.lines.map((line) => line.quad.map(([x, y]) => [(x * card[2]) / found.width, (y * card[3]) / found.height]));
    photo.lines = inkOf(ui.picture, card, quads);
    const count = photo.lines.length;
    const n = Math.min(6, count);
    const whole = photo.lines.reduce((sum, list) => sum + list.length, 0);
    const step = Math.min(130, 1100 / count) / 1000;
    let from = 0;
    photo.groups = Array.from({ length: n }, (_, g) => {
      const first = Math.ceil((g * count) / n);
      const members = Array.from({ length: Math.ceil(((g + 1) * count) / n) - first }, (_, i) => first + i);
      const all_ = members.flatMap((i) => photo.lines[i]);
      const size_ = Math.max(120, Math.min(Math.round(all_.length / 2.5), Math.round((2600 * all_.length) / whole)));
      const group = { id: `ink${g}`, from, count: size_, members, points: dealt(size_, [...all_], 0.5) };
      from = Math.min(4000 - size_, from + size_);
      put(group.id, points(group.points, { written: 0, bright: 0.95 }), { from: group.from, count: group.count, from0: wave(Math.round(card[1] + card[3] * 0.5), 60, card[0], card[2], 4), delay: 0.12 + first * step, dur: 0.55, spread: 0.2, amp: 34, width: 0.9, dt: 0.016, white: 0.22 });
      return group;
    });
  }
  const hushedSweep = () => {
    photo.timers.forEach(clearTimeout);
    photo.timers = [];
    take('scanSweep');
  };

  // The words leave the photo and set themselves as text below it.
  function sheetUp({ ui }) {
    const [here, there] = cards(ui);
    const moved = ([x, y]) => [there[0] + ((x - here[0]) * there[2]) / here[2], there[1] + ((y - here[1]) * there[3]) / here[3]];
    photo.lines = photo.lines.map((list) => list.map(moved));
    photo.groups.forEach((group) => take(group.id));
    round('scanRim', there, 26 * (there[2] / here[2]), { alpha: 0.4, dur: 0.3, spread: 0.05, amp: 0 }, 70, 4, 0.7);
    const rows = all('.scan-row', ui.text);
    rows.forEach((row) => row.classList.add('scan-born'));
    soon(320, () => {
      const view = ui.text.getBoundingClientRect();
      photo.groups.forEach((group, g) => {
        const words = group.members.map((i) => rows[i]).filter(Boolean);
        const count = Math.round(group.count * 0.6);
        const target = words.length ? letters(count, words, [view.top, view.bottom]) : null;
        if (!target) return;
        const id = `pour${g}`;
        put(id, points(target, { written: 0, bright: 0.5, dissolve: stream.clock + 0.8 + g * 0.04, over: 0.45 }), { from: group.from, count, from0: points(dealt(count, group.members.flatMap((i) => photo.lines[i]), 0.5), { written: 0, bright: 0.7 }), dur: 0.62, delay: g * 0.05, spread: 0.22, amp: 36, width: 0.72, dt: 0.012 });
        stream.remove(id, 1.75);
      });
      const ask = box(ui.askButton);
      if (ask) round('scanAsk', pad(ask, 1), ask[3] / 2, { from: 3000, count: 850, alpha: 0.95, width: 0.9, dur: 0.9, amp: 40, from0: swirl(W() / 2, Math.round(ask[1] - 220), 150, 0.5, 0) }, 110, 3, 0.85);
    });
  }

  // A line chosen on the photo: light round it, and it is set down below.
  function linePicked({ ui, index, mark }) {
    take('scanPick');
    take('pick');
    const row = one('.scan-row', ui.text);
    if (index === null || index === undefined) return;
    const b = box(mark);
    if (b) round('scanPick', pad(b, 5), 10, { from: 200, count: 520, alpha: 1, width: 0.85, dur: 0.5, amp: 24, from0: swirl(...middle(b).map(Math.round), Math.round(b[2] * 0.6), 0.4, 0) }, 130, 2.5, 0.6);
    const list = photo.lines[index];
    if (!row || !list) return;
    const target = letters(500, row);
    if (!target) return;
    row.classList.add('scan-born');
    put('pick', points(target, { written: 0, bright: 0.5, dissolve: stream.clock + 0.75, over: 0.45 }), { from: 900, count: 500, from0: points(dealt(500, [...list], 0.5), { written: 0, bright: 0.7 }), dur: 0.55, spread: 0.2, amp: 40, width: 0.72, dt: 0.012 });
    stream.remove('pick', 1.5);
  }

  document.addEventListener('scan-step', (event) => {
    const { phase } = event.detail;
    if (phase === 'closed') {
      if (!photo.on) return;
      photo.on = false;
      hushed();
      stream.over(document.body);
      last.clear();
      later(0);
      return;
    }
    if (!glad || calm()) return;
    if (phase === 'reading') {
      photo.on = true;
      hushed();
      for (const id of last.keys()) stream.remove(id, 0.01);
      last.clear();
      stream.over(event.target);
      stream.follow(0, null);
      reading(event.detail);
    } else if (!photo.on) return;
    else if (phase === 'found') wordsFound(event.detail);
    else if (phase === 'sheet') sheetUp(event.detail);
    else if (phase === 'picked') linePicked(event.detail);
    else hushed(); // nothing to read
  });
  // (Turned: the scan lays itself out anew, and what lay on it goes.)
  addEventListener('resize', () => photo.on && hushed());

  // ------------------------------------------------------------ the choosing

  function update() {
    due = 0;
    if (!glad) return;
    const want = {};
    let colours = PLACES[place];
    let frame = {};
    const scan = one('.scan-root');
    const dialog = one('body > dialog[open], main dialog[open]');
    const nowOpen = shown(one('.now-root'));
    const nb = one('body > .tr.nb:not([hidden])');
    const lb = one('body > .tr.lb:not([hidden])');
    const tr = one('body > .tr:not(.nb):not(.lb):not(.kit):not([hidden])');
    const kit = one('body > .kit:not([hidden])');
    const messages = $('messages');
    if (!lb) visited = false;
    // A panel over the translator: what lies behind it rests, nothing is on top.
    const covered = Boolean(tr) && [...tr.children].some((child) => !child.hidden && child.matches('.tr-panels, .tr-note-first'));
    stream.pause('panel', covered);
    if (scan) return; // the photo being read has its own (above)
    if (dialog) {
      frame = menu(want, dialog);
    } else if (nowOpen) {
      frame = now(want);
    } else if (kit) {
      colours = TOOL_COLOURS[kit.dataset.kind] ?? colours;
      frame = tools(want, kit);
    } else if (lb) {
      colours = PLACES.logbook;
      frame = logbook(want, lb);
    } else if (nb) {
      colours = nb.dataset.view === 'source' && one('.rs-report', nb) ? PLACES.research : one('dialog.rs-live[open]', nb) ? PLACES.research : PLACES.notebook;
      frame = notebooks(want, nb);
      if (frame.net) netLayers(want, frame.net);
    } else if (tr) {
      colours = PLACES.translate;
      if (!covered) frame = translator(want, tr);
    } else if (messages.querySelector('.leg, .lesson-card')) {
      frame = lesson(want, colours);
    } else {
      chat(want, colours);
      answer();
      noted();
      frame = { scroll: messages, clip: box(messages) };
    }
    if (want.tiles) fields = want.tiles;
    else if (fields && want.main) {
      // Out of the fields it flows back to where it belongs.
      stream.set('main', fields[0], { ...fields[1], from: 0, count: 4000, now: true, colours });
      last.delete('main');
      fields = null;
    }
    for (const id of ['main', 'low', 'voice', 'mini', 'tiles', 'way', 'eddy', 'rims', 'ring', 'field', 'sweep']) {
      const wanted = want[id];
      if (!wanted) {
        // The stream itself takes over from the fields.
        if (id === 'tiles' && last.has(id)) stream.remove(id, 0.01);
        // (Under a sheet the stream rests where it is.)
        if (id === 'main' && (nowOpen || dialog || covered)) continue;
        // (The wave in the translator's button goes with the button.)
        if (last.has(id)) stream.remove(id, covered || (tr && id === 'mini') ? 0.01 : 0);
        last.delete(id);
        continue;
      }
      const [shape, options] = wanted;
      options.colours ??= colours;
      if (options.colours === null) options.colours = colours;
      if (id === 'main') {
        options.count ??= 4000;
        options.from ??= 0;
        options.width ??= 1;
        options.alpha ??= 1;
      }
      const round = (list) => list?.flat().map((v) => (typeof v === 'number' ? Math.round(v) : v)).join();
      const key = `${shape.kind}|${shape.p.map((v) => Math.round(v * 20) / 20).join()}|${options.alpha}|${options.count}|${options.colours}|${round(options.rects)}|${round(options.tints)}|${options.key ?? ''}`;
      if (last.get(id) === key) continue;
      last.set(id, key);
      stream.set(id, shape, options);
    }
    // The picture over the page lies where it belongs.
    stream.over(frame.host ?? document.body);
    scroller = frame.scroll ?? null;
    based = scroller?.scrollTop ?? 0;
    stream.follow(0, frame.clip ?? null);
    ground(colours, place === 'talk' || place === 'translate' || place === 'logbook' ? 1 : 0.9);
    stream.soft(soft >= 1 ? 1 : soft >= 0.8 ? 0.9 : 0.72);
    // (Where much is to be read, the ground layer steps back behind it.)
    const big = !dialog && !nowOpen && !tr && !nb && !lb && one('#messages .message:not(.user)');
    const read = big ? box(messages) : null;
    stream.hush(read && state !== 'thinking' && state !== 'listening' ? [[read[0], Math.max(110, read[1]), read[2], read[3] - 50]] : []);
  }

  function later(ms = 90) {
    const time = performance.now() + ms;
    if (due && dueAt <= time) return;
    clearTimeout(due);
    dueAt = time;
    due = setTimeout(update, ms);
  }

  // The page changed: look again, a moment later.
  new MutationObserver((records) => {
    if (records.every((r) => r.target.closest?.('.stream-over, .gathering') || r.target === document.documentElement)) return;
    later();
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'open', 'data-view', 'data-on', 'data-mode', 'class', 'data-light', 'data-place', 'aria-current', 'aria-pressed', 'disabled', 'data-kit'] });
  // (And once more when what moved in has arrived.)
  for (const type of ['transitionend', 'animationend']) {
    document.addEventListener(type, (event) => {
      if (event.animationName === 'stream-born') event.target.classList.remove('stream-born');
      later(40);
    }, true);
  }
  addEventListener('resize', () => { last.clear(); later(120); });
  document.addEventListener('focusin', () => later(), true);
  document.addEventListener('focusout', () => later(), true);

  // While a list is scrolled the picture on it moves with it, and stands.
  document.addEventListener('scroll', (event) => {
    if (!glad) return;
    stream.scrolled();
    const element = event.target;
    if (element === scroller) stream.follow(based - element.scrollTop, box(element));
    clearTimeout(resting);
    resting = setTimeout(() => later(0), 190);
  }, { capture: true, passive: true });

  // Taps that have their own little moment.
  document.addEventListener('click', (event) => {
    if (!glad) return;
    const target = event.target.closest?.('input[type="checkbox"], [role="switch"], .bank .tile, #persona-list button, .lb button, dialog button[type="submit"]');
    if (!target) return;
    const b = box(target);
    if (!b) return;
    if (target.matches('input[type="checkbox"], [role="switch"]')) {
      setTimeout(() => {
        if (target.closest('dialog')) stream.over(target.closest('dialog'));
        burst(...middle(b), 52, { count: 300 });
      }, 30);
    } else if (target.matches('#persona-list button')) {
      const old = box(one('#persona-list [aria-pressed="true"]'));
      if (old && old[1] !== b[1]) {
        stream.over($('menu'));
        flight('pick', [old[0] + old[2] - 44, old[1] + 12, 26, old[3] - 24], [b[0] + b[2] - 44, b[1] + 12, 26, b[3] - 24], PLACES.talk, { count: 300, over: 0.7 });
      }
    } else if (target.matches('.bank .tile')) {
      const answer_ = box(one('.answer', target.closest('.task')));
      if (answer_) {
        const filled = all('.answer .tile', target.closest('.task')).map(box).filter(Boolean);
        const lastTile = filled.at(-1);
        const to = lastTile ? [Math.min(answer_[0] + answer_[2] - b[2], lastTile[0] + lastTile[2] + 8), lastTile[1], b[2], b[3]] : [answer_[0], answer_[1], b[2], b[3]];
        flight('carry', pad(b, -6), pad(to, -8), PLACES.learn, { count: 260, over: 0.45 });
      }
    } else if (target.matches('.lb button') && /Room abgeschlossen/.test(target.textContent)) {
      finished(target);
    } else if (target.matches('dialog button[type="submit"]') && target.closest('.nb')) {
      const [x, y] = middle(b);
      burst(x, y, 150, { colours: PLACES.research, count: 500 });
    }
  }, true);

  later(0);

  return {
    set(next = {}) {
      const before = `${state} ${place} ${soft}`;
      if (state === 'thinking' || state === 'working') thought = performance.now();
      state = next.state ?? state;
      if (state === 'thinking' || state === 'working') thought = performance.now();
      place = next.place ?? place;
      soft = next.soft ?? soft;
      // (Written only when new: an attribute set again is a change to the page.)
      for (const [name, value] of [['state', state], ['place', place], ['soft', String(soft)]]) {
        if (canvas.dataset[name] !== value) canvas.dataset[name] = value;
      }
      if (`${state} ${place} ${soft}` === before) return;
      stream.mood({ busy: ['listening', 'thinking', 'speaking', 'working'].includes(state), speed: state === 'working' ? 2.2 : 1 });
      later(state === before.split(' ')[0] ? 90 : 20);
    },
    // Friend mode has its own calm current.
    friend(on) {
      if (friend === Boolean(on)) return;
      friend = Boolean(on);
      later();
    },
    // A ring from the point of a tap.
    ring(x, y) { burst(x, y, 96, { count: 240, over: 0.6 }); },
    // Something was done.
    burst(x = W() / 2, y = H() * 0.38, size = 130) { burst(x, y, size); later(40); },
    // A short brightening, for words that arrive without a voice.
    pulse(strength = 0.5) { bumped = Math.min(0.6, Math.max(bumped, strength * 0.5)); },
    // Something is being typed: it holds its picture for a moment.
    hold(ms = 400) { stream.hold(ms); },
    pause(reason, on) {
      // The sheets leave the stream above them to be seen; „Was jetzt?“ covers it.
      if (reason === 'menu' || reason === 'pocket-sheet') return later();
      stream.pause(reason, on);
      later();
    },
    get running() { return stream.running; },
  };
}
