// Reading the text on a photo, so that one can watch it happen: the picture comes
// out of a bloom of light, a band of light with a fringe of colours sweeps over
// it while it is read, then every line lights up in reading order and a sheet of
// glass rises with the words. The looks are in scan.css.
//
// Only opacity and transform are animated; the sweep is drawn on a canvas. All
// loops and timers belong to one "run" and end with it.
//
// Where the particles are drawn (html.stream), they take the place of the sweep
// and of the bloom: each step is said aloud as a "scan-step" event, and
// scenes.js lets them work on the words of the photo.

// The colours of the sky over it, in the order they drift.
const COLOURS = [[47, 214, 108], [255, 204, 36], [255, 138, 46], [255, 79, 151], [160, 92, 246], [40, 128, 255]];
const SPRING = 'cubic-bezier(0.32, 0.72, 0, 1)';
const MIN_READING = 1500; // ms: a flash of light would be no animation at all
const STAY = 2600; // ms: how long a failure is said before it all goes again
const STAY_EMPTY = 900; // ms: a photo without writing is usual, not a failure
const FADE = 240;

const colour = (t, alpha = 1) => {
  const at = Math.min(0.999, Math.max(0, t)) * (COLOURS.length - 1);
  const i = Math.floor(at);
  const [r, g, b] = COLOURS[i].map((v, k) => Math.round(v + (COLOURS[i + 1][k] - v) * (at - i)));
  return `rgb(${r} ${g} ${b} / ${alpha})`;
};

const make = (tag, name, parent, text) => {
  const element = document.createElement(tag);
  if (name) element.className = name;
  if (text !== undefined) element.textContent = text;
  parent?.append(element);
  return element;
};

const button = (name, parent, text) => {
  const element = make('button', name, parent, text);
  element.type = 'button';
  return element;
};

const icon = (parent, d) => {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  svg.append(path);
  parent.prepend(svg);
};

// A canvas of width × height CSS pixels, sharp on the phone.
function canvasFor(element, width, height, ratio = Math.min(2, window.devicePixelRatio || 1)) {
  element.width = Math.max(1, Math.round(width * ratio));
  element.height = Math.max(1, Math.round(height * ratio));
  element.style.width = `${width}px`;
  element.style.height = `${height}px`;
  const context = element.getContext('2d');
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  return context;
}

// The quad, a little larger along its own edges. (Corners: from the top left,
// clockwise.)
function padded(quad, x, y) {
  const unit = (a, b) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  };
  const [tl, tr, br, bl] = quad;
  const along = unit(tl, tr);
  const down = unit(tl, bl);
  return [[tl, -1, -1], [tr, 1, -1], [br, 1, 1], [bl, -1, 1]]
    .map(([p, i, k]) => [p[0] + along[0] * x * i + down[0] * y * k, p[1] + along[1] * x * i + down[1] * y * k]);
}

function rounded(context, points, radius) {
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  context.beginPath();
  context.moveTo(...mid(points[3], points[0]));
  for (let i = 0; i < 4; i++) context.arcTo(...points[i], ...mid(points[i], points[(i + 1) % 4]), radius);
  context.closePath();
}

const inside = (quad, x, y) => {
  let hit = false;
  for (let i = 0, k = quad.length - 1; i < quad.length; k = i++) {
    const [ax, ay] = quad[i];
    const [bx, by] = quad[k];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
};

// The light while reading: two diagonal bands with a fringe of colours, a fine
// grid of dots that only shows where the light is, and a rim of colours.
function drawSweep(context, width, height, t) {
  context.clearRect(0, 0, width, height);
  const angle = 0.72 + 0.3 * Math.sin(t * 0.9);
  const nx = Math.cos(angle);
  const ny = Math.sin(angle);
  const length = width * nx + height * ny;
  const half = Math.hypot(width, height) * 0.27;

  const band = (phase, strength) => {
    const centre = -half * 0.35 + phase * (length + half * 0.7);
    const gradient = context.createLinearGradient(nx * (centre - half), ny * (centre - half), nx * (centre + half), ny * (centre + half));
    for (const [stop, rgb, alpha] of [
      [0, '70 90 255', 0], [0.16, '120 96 255', 0.34], [0.3, '70 200 255', 0.34], [0.4, '140 255 214', 0.34],
      [0.47, '222 244 255', 0.5], [0.52, '255 252 244', 0.9], [0.57, '255 244 224', 0.56], [0.66, '255 222 176', 0.4], [0.78, '255 140 120', 0.3], [0.88, '255 90 190', 0.22], [1, '255 90 190', 0],
    ]) gradient.addColorStop(stop, `rgb(${rgb} / ${alpha * strength})`);
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
    return centre;
  };
  // To and fro, slowing at the turns: the light never leaves the picture.
  const swing = (seconds) => 0.5 - 0.5 * Math.cos((t * Math.PI) / seconds);
  const first = band(swing(1.45), 0.86);
  const second = band(1 - swing(2.3), 0.3);

  // Dots of one brightness and hue are drawn together.
  const STEPS = 14;
  const paths = Array.from({ length: STEPS }, () => new Path2D());
  const gap = 8;
  for (let row = 0, y = gap / 2; y < height; y += gap * 0.87, row++) {
    for (let x = (row % 2 ? gap : gap / 2); x < width; x += gap) {
      const p = x * nx + y * ny;
      // The dots lie in the fold of the light, with a ripple running through.
      const d = (p - first) / (half * 1.05);
      const e = (p - second) / (half * 0.8);
      const near = Math.max(Math.abs(d) < 1 ? 1 - d * d : 0, Math.abs(e) < 1 ? (1 - e * e) * 0.5 : 0);
      if (near < 0.08) continue;
      const ripple = 0.75 + 0.25 * Math.sin((x - y) * 0.035 + t * 5);
      const step = Math.min(STEPS - 1, Math.floor(near * ripple * STEPS));
      const r = 0.45 + near * ripple * 1.5;
      paths[step].moveTo(x + r, y);
      paths[step].arc(x, y, r, 0, Math.PI * 2);
    }
  }
  paths.forEach((path, step) => {
    const k = (step + 1) / STEPS;
    context.fillStyle = `hsl(${(250 - k * 230 + t * 60 + 360) % 360} 100% ${62 + k * 26}% / ${0.25 + k * 0.7})`;
    context.fill(path);
  });

  if (context.createConicGradient) {
    const ring = context.createConicGradient(t * 2.2, width / 2, height / 2);
    COLOURS.forEach((c, i) => ring.addColorStop(i / COLOURS.length, `rgb(${c.join(' ')})`));
    ring.addColorStop(1, `rgb(${COLOURS[0].join(' ')})`);
    context.strokeStyle = ring;
    for (const [line, alpha] of [[18, 0.12], [10, 0.22], [4, 0.7]]) {
      context.globalAlpha = alpha;
      context.lineWidth = line;
      context.beginPath();
      context.roundRect(0, 0, width, height, 26);
      context.stroke();
    }
    context.globalAlpha = 1;
  }
}

const particles = () => document.documentElement.classList.contains('stream');

// A price at the end of a line stands on its own, at the right.
const PRICE = /^(.*\S)(\s+)((?:€\s*)?\d{1,4}[.,]\d{2}(?:\s*€)?)$/;
const tallness = (line) => Math.hypot(line.quad[3][0] - line.quad[0][0], line.quad[3][1] - line.quad[0][1]);

export function createScan({ host = document.body, find, ask, copy, translate }) {
  let run = null; // what belongs to the photo being shown

  const later = (current, ms, task) => {
    const timer = setTimeout(() => {
      current.timers.delete(timer);
      if (run === current) task();
    }, ms);
    current.timers.add(timer);
  };

  const tell = (current, phase, more) => current.ui.root.dispatchEvent(new CustomEvent('scan-step', { bubbles: true, detail: { phase, ui: current.ui, found: current.found, ...more } }));

  // ---------------------------------------------------------------- building

  function build(photoUrl, still) {
    const root = make('div', `scan-root${still ? ' scan-still' : ''}`);
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Text auf dem Foto');
    root.tabIndex = -1;

    const ambient = make('canvas', 'scan-ambient', root);
    ambient.setAttribute('aria-hidden', 'true');
    const aura = make('div', 'scan-aura', root);
    aura.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < COLOURS.length; i++) make('i', '', aura);
    make('div', 'scan-floor', root).setAttribute('aria-hidden', 'true');

    const stage = make('div', 'scan-stage', root);
    const card = make('div', 'scan-card', stage);
    const photo = make('div', 'scan-photo', card);
    const picture = make('img', 'scan-picture', photo);
    picture.alt = 'Dein Foto';
    picture.draggable = false;
    picture.src = photoUrl;
    make('div', 'scan-dim', photo);
    const veil = make('canvas', 'scan-veil', photo);
    const sweep = make('canvas', 'scan-sweep', photo);
    veil.setAttribute('aria-hidden', 'true');
    sweep.setAttribute('aria-hidden', 'true');
    const bloom = make('div', 'scan-bloom', photo);
    const marks = make('div', 'scan-marks', card);

    const status = make('p', 'scan-status', root);
    status.setAttribute('role', 'status');
    make('i', 'scan-orb', status).setAttribute('aria-hidden', 'true');
    const word = make('span', '', status, 'Text wird gelesen …');

    const closeButton = button('scan-close', root);
    closeButton.setAttribute('aria-label', 'Schließen');
    icon(closeButton, 'M7 7l10 10M17 7L7 17');

    const note = make('p', 'scan-note', root);
    note.setAttribute('role', 'alert');

    const sheet = make('section', 'scan-sheet', root);
    sheet.setAttribute('aria-label', 'Erkannter Text');
    sheet.hidden = true;
    const title = make('h2', 'scan-title', sheet, 'Erkannter Text');
    title.tabIndex = -1;
    const hint = make('p', 'scan-hint', sheet);
    hint.setAttribute('aria-live', 'polite');
    const text = make('div', 'scan-text', sheet);
    text.tabIndex = 0;
    text.setAttribute('role', 'region');
    text.setAttribute('aria-label', 'Text vom Foto');
    const actions = make('div', 'scan-actions', sheet);
    const askButton = button('scan-ask', actions, 'Frag dazu');
    icon(askButton, 'M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9zM18.5 16l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z');
    const copyButton = button('scan-copy', actions, '');
    const copyWord = make('span', '', copyButton, 'Kopieren');
    copyWord.setAttribute('aria-live', 'polite');
    icon(copyButton, 'M9 9h10v11H9zM15 9V4H5v11h4');
    let translateButton = null;
    if (translate) {
      translateButton = button('scan-translate', actions, 'Übersetzen');
      icon(translateButton, 'M3 6h11M8.5 3.5V6M12 6c-1 4.5-4.5 8-8 9.5M5.5 9.5c1.5 2.8 3.5 4.5 6.5 6M12.5 20.5L17 10l4.5 10.5M14 17h6');
    }
    const doneButton = button('scan-done', actions, 'Fertig');
    icon(doneButton, 'M5 12.5l4.5 4.5L19 7.5');

    return { root, ambient, stage, card, photo, picture, veil, sweep, bloom, marks, status, word, note, sheet, title, hint, text, closeButton, askButton, copyButton, copyWord, translateButton, doneButton };
  }

  // The photo itself, blurred until only its colours are left, fills the room.
  function paintAmbient(ui) {
    ui.ambient.width = 40;
    ui.ambient.height = 80;
    const context = ui.ambient.getContext('2d');
    const { naturalWidth: w, naturalHeight: h } = ui.picture;
    const scale = Math.max(56 / w, 96 / h);
    context.filter = 'blur(5px) saturate(1.7)';
    context.drawImage(ui.picture, 20 - (w * scale) / 2, 40 - (h * scale) / 2, w * scale, h * scale);
  }

  // ------------------------------------------------------------------ layout

  // The card as large as the room allows, with the photo's own shape.
  function layout(current) {
    const { ui } = current;
    const roomWidth = ui.stage.clientWidth;
    const roomHeight = ui.stage.clientHeight;
    const { naturalWidth, naturalHeight } = ui.picture;
    const aspect = current.found ? current.found.width / current.found.height : naturalWidth / naturalHeight;
    if (!roomWidth || !roomHeight || !aspect) return;
    const width = Math.round(Math.min(roomWidth, roomHeight * aspect));
    const height = Math.round(width / aspect);
    current.width = width;
    current.height = height;
    ui.card.style.width = `${width}px`;
    ui.card.style.height = `${height}px`;
    ui.card.style.left = `${Math.round((roomWidth - width) / 2)}px`;
    ui.card.style.top = `${Math.round((roomHeight - height) / 2)}px`;
    if (current.sweeping) current.sweepContext = canvasFor(ui.sweep, width, height, 1);
    if (current.found) {
      placeLines(current);
      paintVeil(current);
    }
  }

  // With the sheet up, the whole photo stays in sight beside or above it.
  function makeRoom(current) {
    const { ui } = current;
    if (ui.sheet.hidden) return;
    const { offsetLeft: left, offsetTop: top, clientWidth, clientHeight } = ui.stage;
    const beside = ui.sheet.offsetWidth < ui.root.clientWidth * 0.7;
    const room = {
      width: beside ? ui.sheet.offsetLeft - left - 14 : clientWidth,
      height: beside ? clientHeight : ui.sheet.offsetTop - top - 16,
    };
    const scale = Math.min(room.width / current.width, room.height / current.height, 1);
    const x = beside ? room.width / 2 - clientWidth / 2 : 0;
    const y = beside ? 0 : room.height / 2 - clientHeight / 2;
    ui.card.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  }

  // ------------------------------------------------------------------- lines

  const scaled = (current, quad) => quad.map(([x, y]) => [x * current.width / current.found.width, y * current.height / current.found.height]);

  // How much room a line gets around its letters, on the screen. In small, close
  // print the light holds back (strength 0), or the lines would run together.
  const around = (quad) => {
    const tall = Math.hypot(quad[3][0] - quad[0][0], quad[3][1] - quad[0][1]);
    const y = Math.min(6, Math.max(1, tall * 0.16));
    const strength = Math.min(1, Math.max(0, (tall - 7) / 13));
    return { quad: padded(quad, y * 1.7, y), radius: Math.min(9, (tall + 2 * y) * 0.36), strength };
  };

  function placeLines(current) {
    current.found.lines.forEach((line, i) => {
      const element = current.marks[i];
      const quad = scaled(current, line.quad);
      const xs = quad.map((p) => p[0]);
      const ys = quad.map((p) => p[1]);
      const left = Math.min(...xs);
      const top = Math.min(...ys);
      const width = Math.max(...xs) - left;
      const height = Math.max(...ys) - top;
      Object.assign(element.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });

      const local = quad.map(([x, y]) => [x - left, y - top]);
      const shape = around(local);
      const margin = 34;
      const [glow, shine] = element.children;
      const context = canvasFor(glow, width + 2 * margin, height + 2 * margin);
      glow.style.left = glow.style.top = `${-margin}px`;
      context.translate(margin, margin);
      const at = (top + height / 2) / current.height;
      const hue = at * 0.82;
      const gradient = context.createLinearGradient(0, 0, width, 0);
      [0, 0.5, 1].forEach((stop) => gradient.addColorStop(stop, colour(hue + stop * 0.18)));
      // The halo first: it belongs outside the line only.
      context.save();
      context.shadowColor = colour(hue + 0.08, 0.3 + 0.65 * shape.strength);
      context.shadowBlur = 4 + 22 * shape.strength;
      context.fillStyle = '#000';
      rounded(context, shape.quad, shape.radius);
      context.fill();
      if (shape.strength > 0.5) context.fill();
      context.restore();
      context.save();
      context.globalCompositeOperation = 'destination-out';
      context.fillStyle = '#000';
      context.fill();
      context.restore();
      // A breath of colour on the words, then the rim: colour, and light in it.
      context.fillStyle = gradient;
      context.globalAlpha = 0.09 * shape.strength;
      context.fill();
      context.globalAlpha = 1;
      context.strokeStyle = gradient;
      context.lineWidth = 0.9 + 1.7 * shape.strength;
      context.stroke();
      context.strokeStyle = `rgb(255 255 255 / ${0.85 * shape.strength})`;
      context.lineWidth = 0.9;
      context.stroke();

      shine.style.clipPath = `polygon(${shape.quad.map(([x, y]) => `${x}px ${y}px`).join(', ')})`;
    });
  }

  // Everything but the lines steps back a little (or all but the chosen one).
  function paintVeil(current) {
    const context = canvasFor(current.ui.veil, current.width, current.height);
    context.fillStyle = `rgb(14 10 32 / ${current.picked === null ? 0.14 : 0.52})`;
    context.fillRect(0, 0, current.width, current.height);
    context.globalCompositeOperation = 'destination-out';
    context.fillStyle = '#000';
    context.shadowColor = '#000';
    context.shadowBlur = 8;
    current.found.lines.forEach((line, i) => {
      if (current.picked !== null && current.picked !== i) return;
      const shape = around(scaled(current, line.quad));
      rounded(context, shape.quad, shape.radius);
      context.fill();
    });
  }

  // The line under the finger, or close to it: print is small.
  function lineAt(current, event) {
    const box = current.ui.card.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width * current.found.width;
    const y = (event.clientY - box.top) / box.height * current.found.height;
    const hit = current.found.lines.findIndex((line) => inside(line.quad, x, y));
    if (hit >= 0) return hit;
    const reach = 18 * current.found.width / box.width;
    let best = null;
    let least = reach;
    current.found.lines.forEach((line, i) => {
      const xs = line.quad.map((p) => p[0]);
      const ys = line.quad.map((p) => p[1]);
      const away = Math.hypot(
        Math.max(Math.min(...xs) - x, 0, x - Math.max(...xs)),
        Math.max(Math.min(...ys) - y, 0, y - Math.max(...ys)),
      );
      if (away < least) [best, least] = [i, away];
    });
    return best;
  }

  const chosen = (current) => (current.picked === null
    ? current.found.lines.map((line) => line.text).join('\n')
    : current.found.lines[current.picked].text);

  function showText(current) {
    const { ui, found, picked } = current;
    // One piece per line, so that the largest can stand as a heading and a price
    // at the right; the text itself stays exactly what was read.
    const heights = found.lines.map(tallness).sort((a, b) => a - b);
    const usual = heights[Math.floor((heights.length - 1) / 2)];
    ui.text.textContent = '';
    (picked === null ? found.lines : [found.lines[picked]]).forEach((line, i) => {
      if (i) ui.text.append('\n');
      const row = make('span', tallness(line) >= usual * 1.22 ? 'scan-row scan-head' : 'scan-row', ui.text);
      const price = PRICE.exec(line.text);
      if (!price) return row.append(line.text);
      make('span', 'scan-name', row, price[1]);
      row.append(price[2]);
      make('span', 'scan-price', row, price[3]);
    });
    ui.text.scrollTop = 0;
    ui.hint.textContent = picked !== null
      ? 'Eine Zeile ausgewählt · nochmal tippen für alles'
      : found.lines.length === 1 ? 'Eine Zeile' : `${found.lines.length} Zeilen · tippe eine an`;
    ui.copyWord.textContent = 'Kopieren';
  }

  function pick(current, index) {
    current.picked = current.picked === index ? null : index;
    current.marks.forEach((mark, i) => mark.setAttribute('aria-pressed', String(current.picked === i)));
    current.ui.root.classList.toggle('scan-picking', current.picked !== null);
    paintVeil(current);
    showText(current);
    tell(current, 'picked', { index: current.picked, mark: current.marks[index] });
  }

  // ------------------------------------------------------------------ phases

  function flash(current, strength = 1) {
    if (current.still || particles()) return;
    current.ui.bloom.animate([
      { opacity: 0, transform: 'scale(0.15)' },
      { opacity: strength, transform: 'scale(0.7)', offset: 0.24 },
      { opacity: 0, transform: 'scale(1.9)' },
    ], { duration: 600, easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)' });
  }

  function startSweep(current) {
    if (current.still || particles()) return;
    current.sweeping = true;
    const start = performance.now();
    let drawn = 0;
    const step = (now) => {
      if (run !== current || !current.sweeping) return;
      // (Thirty pictures a second: the phone is reading the photo meanwhile.)
      if (current.sweepContext && now - drawn > 28) {
        drawn = now;
        drawSweep(current.sweepContext, current.width, current.height, (now - start) / 1000 + 0.45);
      }
      current.frame = requestAnimationFrame(step);
    };
    current.frame = requestAnimationFrame(step);
  }

  function stopSweep(current) {
    current.sweeping = false;
    cancelAnimationFrame(current.frame);
  }

  function light(current) {
    const { ui, found, still } = current;
    const count = found.lines.length;
    current.marks = found.lines.map((line, i) => {
      const mark = button('scan-line', ui.marks);
      mark.setAttribute('aria-label', line.text);
      mark.setAttribute('aria-pressed', 'false');
      make('canvas', 'scan-glow', mark).setAttribute('aria-hidden', 'true');
      make('i', '', make('span', 'scan-shine', mark));
      mark.addEventListener('click', (event) => {
        // A finger may mean the neighbour; keys mean the one in focus.
        const at = event.detail ? lineAt(current, event) : i;
        if (at !== null) pick(current, at);
      });
      return mark;
    });
    layout(current);
    ui.root.dataset.state = 'lighting';
    ui.word.textContent = count === 1 ? 'Eine Zeile erkannt' : `${count} Zeilen erkannt`;
    tell(current, 'found');
    flash(current, 0.72);
    later(current, still ? 0 : 420, () => stopSweep(current)); // (it has faded by then)

    const step = Math.min(130, 1100 / count);
    const first = still ? 0 : 220;
    current.marks.forEach((mark, i) => {
      if (still) return mark.classList.add('scan-lit');
      later(current, first + i * step, () => {
        mark.classList.add('scan-lit');
        const [glow, shine] = mark.children;
        glow.animate([
          { opacity: 0, transform: 'scale(1.14, 1.5)' },
          { opacity: 1, transform: 'scale(1.015, 1.06)', offset: 0.45 },
          { opacity: 1, transform: 'none' },
        ], { duration: 360, easing: SPRING });
        shine.firstChild.animate([
          { opacity: 1, transform: 'translateX(-100%)' },
          { opacity: 1, transform: 'translateX(250%)' },
        ], { duration: 450, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' });
      });
    });
    later(current, still ? 0 : first + (count - 1) * step + 480, () => rise(current));
  }

  function rise(current) {
    const { ui } = current;
    showText(current);
    ui.sheet.hidden = false;
    ui.sheet.style.height = `${ui.sheet.offsetHeight}px`; // choosing a line must not make it jump
    ui.root.dataset.state = 'found';
    makeRoom(current);
    if (!current.still) {
      ui.sheet.animate([{ transform: 'translateY(105%)' }, { transform: 'none' }], { duration: 280, easing: SPRING });
    }
    ui.title.focus({ preventScroll: true });
    tell(current, 'sheet');
  }

  // Nothing to show: the light settles, says why, and goes.
  function giveUp(current, state, message) {
    const { ui } = current;
    ui.root.dataset.state = state;
    ui.status.hidden = true;
    ui.note.textContent = message;
    ui.note.classList.add('scan-said');
    tell(current, 'failed');
    later(current, 500, () => stopSweep(current));
    later(current, state === 'empty' ? STAY_EMPTY : STAY, close);
  }

  // ------------------------------------------------------------ open, closed

  function show(photoUrl) {
    close();
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ui = build(photoUrl, still);
    const current = run = {
      ui, still, photoUrl, controller: new AbortController(), timers: new Set(),
      found: null, marks: [], picked: null, width: 0, height: 0,
      before: document.activeElement,
      hidden: [...host.children].filter((element) => !element.inert),
    };
    current.hidden.forEach((element) => { element.inert = true; });
    ui.root.dataset.state = 'scanning';
    host.append(ui.root);
    ui.root.focus({ preventScroll: true });

    ui.closeButton.addEventListener('click', close);
    ui.doneButton.addEventListener('click', close);
    ui.askButton.addEventListener('click', () => {
      const words = chosen(current);
      close();
      ask(words);
    });
    ui.copyButton.addEventListener('click', async () => {
      let done = 'Kopiert';
      try {
        await copy(chosen(current));
      } catch (error) {
        console.error(error);
        done = 'Ging nicht';
      }
      if (run !== current) return;
      ui.copyWord.textContent = done;
      later(current, 1800, () => { ui.copyWord.textContent = 'Kopieren'; });
    });
    ui.translateButton?.addEventListener('click', () => {
      close();
      translate(photoUrl);
    });
    // Taps beside a line's own box still find it.
    ui.photo.addEventListener('click', (event) => {
      if (!current.marks.length) return;
      const at = lineAt(current, event);
      if (at !== null) pick(current, at);
    });
    ui.root.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      close();
    });
    current.resize = () => {
      ui.sheet.style.height = '';
      layout(current);
      if (!ui.sheet.hidden) {
        ui.sheet.style.height = `${ui.sheet.offsetHeight}px`;
        makeRoom(current);
      }
    };
    addEventListener('resize', current.resize);

    read(current);
  }

  async function read(current) {
    const { ui, photoUrl, still } = current;
    const started = performance.now();
    // Asked at once, while the picture is still coming out of the light.
    const answer = Promise.resolve()
      .then(() => find(photoUrl, current.controller.signal))
      .then((value) => ({ value }), (error) => ({ error }));
    try {
      await ui.picture.decode();
    } catch {
      if (run === current) giveUp(current, 'error', 'Dieses Bild kann ich nicht öffnen.');
      current.controller.abort();
      return;
    }
    if (run !== current) return;
    paintAmbient(ui);
    layout(current);
    ui.root.classList.add('scan-shown');
    startSweep(current);
    if (current.sweeping) current.sweepContext = canvasFor(ui.sweep, current.width, current.height, 1);
    tell(current, 'reading');
    if (!still) {
      ui.photo.animate([{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: SPRING });
      ui.picture.animate([{ transform: 'scale(1.16)' }, { transform: 'none' }], { duration: 500, easing: SPRING });
      flash(current);
    }

    const { value, error } = await answer;
    if (run !== current) return;
    later(current, still ? 0 : Math.max(0, MIN_READING - (performance.now() - started)), () => {
      if (error) {
        console.error(error);
        return giveUp(current, 'error', error.message || 'Der Text konnte nicht gelesen werden.');
      }
      const lines = (value?.lines ?? []).filter((line) => line?.text?.trim() && line.quad?.length === 4);
      if (!lines.length || !(value.width > 0) || !(value.height > 0)) return giveUp(current, 'empty', 'Auf dem Foto ist kein Text.');
      current.found = { width: value.width, height: value.height, lines };
      light(current);
    });
  }

  function close() {
    const current = run;
    if (!current) return;
    run = null;
    current.controller.abort();
    current.timers.forEach(clearTimeout);
    current.timers.clear();
    stopSweep(current);
    removeEventListener('resize', current.resize);
    current.hidden.forEach((element) => { element.inert = false; });
    const { root } = current.ui;
    tell(current, 'closed');
    // It fades away without being in anyone's way.
    root.inert = true;
    root.removeAttribute('role');
    root.classList.add('scan-leaving');
    if (current.still) root.remove();
    else setTimeout(() => root.remove(), FADE);
    if (current.before?.isConnected) current.before.focus?.({ preventScroll: true });
  }

  return {
    show,
    close,
    back() {
      if (!run) return false;
      close();
      return true;
    },
    active: () => run !== null,
  };
}
