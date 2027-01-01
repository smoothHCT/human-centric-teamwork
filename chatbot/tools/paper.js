// „Scannen“: a sheet is found in the camera's picture, its corners can be
// pulled where they belong, it is laid flat, and the pages are saved or shared
// as one PDF. All of it happens on the device.
import { h, icon, iconButton, head } from '../translate/ui.js';
import { canvasOf, chooser, contain, loadPicture, privacy, viewfinder } from './common.js';
import { brighten, findSheet, flatSize, flatten, inset, sheetLike } from './quad.js';
import { makePdf } from './pdf.js';

const LOOK = 360; // px, the long side the sheet is looked for in
const PHOTO = 2400; // px, the long side that is kept of a photo
const MOST = 20; // pages in one PDF
const FILTERS = [['hell', 'Hell'], ['farbe', 'Original'], ['sw', 'Schwarzweiß']];

const pad2 = (n) => String(n).padStart(2, '0');
export const scanName = (date) => `Scan ${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}.${pad2(date.getMinutes())}.pdf`;

const bytesOf = (dataUrl) => Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));
export function base64(bytes) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

const small = (canvas, longest) => {
  const scale = Math.min(1, longest / Math.max(canvas.width, canvas.height));
  const out = canvasOf(canvas.width * scale, canvas.height * scale);
  const pen = out.getContext('2d', { willReadFrequently: true });
  pen.drawImage(canvas, 0, 0, out.width, out.height);
  return { image: pen.getImageData(0, 0, out.width, out.height), scale };
};

// The sheet in a picture, in the picture's own pixels, or null.
function sheetIn(canvas) {
  const { image, scale } = small(canvas, LOOK);
  return findSheet(image)?.map(([x, y]) => [x / scale, y / scale]) ?? null;
}

const loaded = (url) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = reject;
  image.src = url;
});

// Saves from one scan to the next, so that no answer is taken for another.
let saveId = 700000;

export function createPaper(kit, app) {
  const pages = []; // {source, quad, filter, jpeg, url, width, height}
  let at = 0; // the page shown
  let edit = null; // {canvas, quad, found, page?}
  let closed = false;
  let timer = 0;
  let missed = 0;
  let run = 0; // of the camera
  let busy = false;
  let dirty = false; // pages neither saved nor shared yet
  let warned = 0;

  // ------------------------------------------------------------------- live

  const video = h('video', { class: 'kit-media', playsinline: true, autoplay: true, 'aria-label': 'Kamerabild' });
  const overlay = h('canvas', { class: 'kit-ink kit-off' });
  const camera = viewfinder(video, app.bridge);
  const file = chooser('image/*', (chosen) => open(chosen));
  const why = h('p', { class: 'kit-why', hidden: true });
  const hint = h('p', { class: 'kit-hint' }, 'Blatt ganz ins Bild, am besten auf dunklem Grund');
  const liveStage = h('div', { class: 'kit-stage' }, video, overlay, why, hint);
  const shutter = h('button', { type: 'button', class: 'kit-shutter', 'aria-label': 'Blatt fotografieren', onclick: () => take() }, h('i'));
  const more = h('button', { type: 'button', class: 'kit-side', onclick: () => show('pages') });
  const pick = h('button', { type: 'button', class: 'kit-side', onclick: () => file.click() }, icon('img', 24), h('span', {}, 'Aus Fotos'));
  const liveView = h('div', { class: 'kit-view', 'data-for': 'live' }, liveStage, h('div', { class: 'kit-shoot' }, pick, shutter, more));

  // ---------------------------------------------------------------- corners

  const photo = h('canvas', { class: 'kit-media kit-still', 'aria-label': 'Foto' });
  const frame = h('canvas', { class: 'kit-ink kit-off' });
  const handles = [0, 1, 2, 3].map((i) => h('button', { type: 'button', class: 'kit-corner', 'aria-label': `Ecke ${['oben links', 'oben rechts', 'unten rechts', 'unten links'][i]}` }));
  const loupe = h('canvas', { class: 'kit-loupe', hidden: true, width: '240', height: '240' });
  const cornerStage = h('div', { class: 'kit-stage' }, photo, frame, handles, loupe);
  const cornerNote = h('p', { class: 'kit-line' });
  const again = h('button', { type: 'button', class: 'kit-quiet', onclick: () => { edit = null; show(pages.length ? 'pages' : 'live'); } }, 'Verwerfen');
  const cut = h('button', { type: 'button', class: 'kit-primary', onclick: () => keepPage() }, 'Gerade ziehen');
  const cornerView = h('div', { class: 'kit-view', 'data-for': 'corners' }, cornerStage, cornerNote, h('div', { class: 'kit-row' }, again, cut));

  // ------------------------------------------------------------------ pages

  const sheet = h('img', { class: 'kit-page', alt: 'Gescannte Seite' });
  const pageStage = h('div', { class: 'kit-stage kit-table' }, sheet);
  const strip = h('div', { class: 'kit-strip' });
  const chips = h('div', { class: 'kit-chips', role: 'group', 'aria-label': 'Darstellung' },
    FILTERS.map(([id, label]) => h('button', { type: 'button', class: 'kit-chip', 'data-filter': id, onclick: () => filter(id) }, label)));
  const corners = h('button', { type: 'button', class: 'kit-link', onclick: () => adjust(at) }, 'Ecken ändern');
  const drop = h('button', { type: 'button', class: 'kit-link kit-warn', onclick: () => remove() }, 'Seite löschen');
  const add = h('button', { type: 'button', class: 'kit-quiet', onclick: () => show('live') }, icon('plus', 20), 'Seite');
  const save = h('button', { type: 'button', class: 'kit-primary', onclick: () => hand(false) }, 'PDF speichern');
  const share = h('button', { type: 'button', class: 'kit-quiet', hidden: !app.bridge.available, onclick: () => hand(true) }, icon('share', 20), 'Teilen');
  const pageView = h('div', { class: 'kit-view', 'data-for': 'pages' }, pageStage, strip,
    h('div', { class: 'kit-row kit-tight' }, corners, drop), chips,
    h('div', { class: 'kit-row' }, add, save, share));

  const el = h('section', { class: 'kit-screen kit-paper' },
    head({ left: 'back', onleft: () => back() || app.close(), title: 'Scannen', right: [h('span', { class: 'kit-gap' })] }),
    privacy(`Alles bleibt auf ${app.bridge.available ? 'dem Handy' : 'diesem Gerät'}`), liveView, cornerView, pageView, file);

  function show(view) {
    if (closed) return;
    for (const each of [liveView, cornerView, pageView]) each.hidden = each.dataset.for !== view;
    el.dataset.view = view;
    kit.scene.quad = null;
    kit.scene.stage = view === 'live' ? liveStage : view === 'corners' ? cornerStage : pageStage;
    kit.set('scan', view);
    if (view === 'live') start();
    else stop();
    if (view === 'corners') layout();
    if (view === 'pages') list();
  }

  // ----------------------------------------------------------------- camera

  async function start() {
    stop();
    const mine = run;
    why.hidden = true;
    hint.hidden = false;
    more.hidden = !pages.length;
    more.replaceChildren(h('b', {}, String(pages.length)), h('span', {}, pages.length === 1 ? 'Seite' : 'Seiten'));
    shutter.disabled = true;
    const problem = await camera.start();
    if (closed || mine !== run) return;
    if (problem) {
      why.textContent = problem;
      why.hidden = false;
      hint.hidden = true;
      return;
    }
    shutter.disabled = false;
    let shown = null;
    const look = () => {
      if (mine !== run) return;
      const box = liveStage.getBoundingClientRect();
      const seen = camera.grab(box, LOOK);
      const found = seen && findSheet(seen.getContext('2d').getImageData(0, 0, seen.width, seen.height));
      if (found) {
        const next = found.map(([x, y]) => [(x * box.width) / seen.width, (y * box.height) / seen.height]);
        // It glides after the sheet; a jump is taken at once.
        const far = shown && next.some((p, i) => Math.hypot(p[0] - shown[i][0], p[1] - shown[i][1]) > 60);
        shown = shown && !far ? next.map((p, i) => [shown[i][0] + (p[0] - shown[i][0]) * 0.6, shown[i][1] + (p[1] - shown[i][1]) * 0.6]) : next;
        missed = 0;
      } else if (++missed > 2) shown = null;
      outline(overlay, liveStage, shown);
      hint.textContent = shown ? 'Blatt erkannt' : 'Blatt ganz ins Bild, am besten auf dunklem Grund';
      timer = setTimeout(look, 280);
    };
    look();
  }

  function stop() {
    run += 1;
    clearTimeout(timer);
    camera.stop();
    sized(overlay, liveStage);
  }

  function sized(canvas, stage) {
    const box = stage.getBoundingClientRect();
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(box.width * ratio));
    const height = Math.max(1, Math.round(box.height * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const pen = canvas.getContext('2d');
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, box.width, box.height);
    return { pen, box };
  }

  // The sheet's outline on a stage; the particles run along it.
  function outline(canvas, stage, quad) {
    const { pen, box } = sized(canvas, stage);
    const moved = quad && quad.map(([x, y]) => [x + box.left, y + box.top]);
    const key = moved && moved.flat().map((v) => Math.round(v / 6)).join();
    const was = kit.scene.quad && kit.scene.quad.flat().map((v) => Math.round(v / 6)).join();
    kit.scene.quad = moved;
    if (quad) {
      const path = new Path2D();
      quad.forEach(([x, y], i) => path[i ? 'lineTo' : 'moveTo'](x, y));
      path.closePath();
      pen.fillStyle = 'rgb(63 240 192 / 0.13)';
      pen.fill(path);
      pen.lineJoin = 'round';
      pen.lineWidth = 2.5;
      pen.strokeStyle = '#7dffdb';
      pen.stroke(path);
    }
    if (key !== was) kit.mark();
  }

  function take() {
    const seen = camera.grab(liveStage.getBoundingClientRect(), PHOTO);
    if (!seen) return;
    app.haptic('card');
    stop();
    adjust(null, seen);
  }

  async function open(chosen) {
    let canvas;
    try {
      canvas = await loadPicture(chosen, PHOTO);
    } catch {
      return app.notice('Dieses Bild kann ich nicht öffnen.');
    }
    if (!closed) adjust(null, canvas);
  }

  // ---------------------------------------------------------------- corners

  // The corners of a new photo, or of a page taken before.
  async function adjust(page, canvas = null) {
    if (page !== null) {
      const image = await loaded(pages[page].source);
      if (closed) return;
      const again_ = canvasOf(image.width, image.height);
      again_.getContext('2d').drawImage(image, 0, 0);
      edit = { canvas: again_, quad: pages[page].quad.map((p) => [...p]), found: true, page };
    } else {
      const found = sheetIn(canvas);
      edit = { canvas, quad: found ?? inset(canvas.width, canvas.height), found: Boolean(found), page: null };
    }
    again.textContent = page === null ? 'Verwerfen' : 'Abbrechen';
    show('corners');
    if (page === null && !edit.found) app.haptic('mic');
  }

  // (With a margin, so that a corner at the edge can still be taken hold of.)
  const MARGIN = 24;
  const place = () => {
    const box = cornerStage.getBoundingClientRect();
    const fit = contain({ width: box.width - MARGIN * 2, height: box.height - MARGIN * 2 }, edit.canvas.width, edit.canvas.height);
    return { ...fit, x: fit.x + MARGIN, y: fit.y + MARGIN };
  };

  function layout() {
    if (!edit || cornerView.hidden) return;
    const { pen } = sized(photo, cornerStage);
    const fit = place();
    pen.drawImage(edit.canvas, fit.x, fit.y, fit.width, fit.height);
    draw();
  }

  function draw() {
    const fit = place();
    const quad = edit.quad.map(([x, y]) => [fit.x + x * fit.scale, fit.y + y * fit.scale]);
    outline(frame, cornerStage, quad);
    quad.forEach(([x, y], i) => { handles[i].style.translate = `${x}px ${y}px`; });
    const fine = sheetLike(edit.quad);
    cut.disabled = !fine;
    cornerNote.textContent = !fine ? 'So ist es kein Blatt. Ziehe die Ecken auseinander.'
      : edit.found ? 'Stimmt der Rahmen? Sonst zieh die Ecken zurecht.'
        : 'Die Ränder habe ich nicht erkannt. Zieh die Ecken auf das Blatt.';
  }

  handles.forEach((handle, i) => {
    let held = null;
    handle.addEventListener('pointerdown', (event) => {
      const fit = place();
      const box = cornerStage.getBoundingClientRect();
      // (The corner stays where it is under the finger, it does not jump to it.)
      held = [edit.quad[i][0] - (event.clientX - box.left - fit.x) / fit.scale, edit.quad[i][1] - (event.clientY - box.top - fit.y) / fit.scale];
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove', (event) => {
      if (!held) return;
      const fit = place();
      const box = cornerStage.getBoundingClientRect();
      const x = Math.min(edit.canvas.width, Math.max(0, (event.clientX - box.left - fit.x) / fit.scale + held[0]));
      const y = Math.min(edit.canvas.height, Math.max(0, (event.clientY - box.top - fit.y) / fit.scale + held[1]));
      edit.quad[i] = [x, y];
      edit.found = true;
      draw();
      // What lies under the finger, larger, in the other upper corner.
      loupe.hidden = false;
      loupe.style.left = fit.x + x * fit.scale > box.width / 2 ? '12px' : 'auto';
      loupe.style.right = loupe.style.left === 'auto' ? '12px' : 'auto';
      const pen = loupe.getContext('2d');
      const span = 120 / fit.scale / 2.2;
      pen.fillStyle = '#000';
      pen.fillRect(0, 0, 240, 240);
      pen.drawImage(edit.canvas, x - span / 2, y - span / 2, span, span, 0, 0, 240, 240);
      pen.strokeStyle = '#7dffdb';
      pen.lineWidth = 3;
      pen.beginPath();
      pen.moveTo(120, 90);
      pen.lineTo(120, 150);
      pen.moveTo(90, 120);
      pen.lineTo(150, 120);
      pen.stroke();
    });
    const up = () => {
      held = null;
      loupe.hidden = true;
    };
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  });

  // ------------------------------------------------------------------ pages

  // The page as it is saved: laid flat and lit.
  async function make(page) {
    const image = await loaded(page.source);
    const canvas = canvasOf(image.width, image.height);
    const pen = canvas.getContext('2d', { willReadFrequently: true });
    pen.drawImage(image, 0, 0);
    let flat = flatten(pen.getImageData(0, 0, canvas.width, canvas.height), page.quad, flatSize(page.quad));
    if (page.filter !== 'farbe') flat = brighten(flat, { black: page.filter === 'sw' });
    const out = canvasOf(flat.width, flat.height);
    out.getContext('2d').putImageData(new ImageData(flat.data, flat.width, flat.height), 0, 0);
    const url = out.toDataURL('image/jpeg', 0.85);
    Object.assign(page, { url, jpeg: bytesOf(url), width: flat.width, height: flat.height });
  }

  // While it is worked on, the light turns and nothing else can be started.
  async function work(task) {
    if (busy) return false;
    busy = true;
    el.classList.add('kit-busy');
    kit.set('scan', 'working');
    app.state('thinking');
    await new Promise((resolve) => setTimeout(resolve, 60));
    let done = true;
    try {
      await task();
    } catch (error) {
      console.error(error);
      app.notice('Das hat nicht geklappt.');
      done = false;
    }
    busy = false;
    el.classList.remove('kit-busy');
    if (!closed) app.state('idle');
    return done;
  }

  async function keepPage() {
    if (!edit || busy) return;
    if (edit.page === null && pages.length >= MOST) return app.notice(`Mehr als ${MOST} Seiten gehen nicht in ein PDF.`);
    const mine = edit;
    const page = mine.page === null
      ? { source: mine.canvas.toDataURL('image/jpeg', 0.92), quad: mine.quad, filter: pages.at(-1)?.filter ?? 'hell' }
      : { ...pages[mine.page], quad: mine.quad };
    if (!await work(() => make(page)) || closed) return;
    if (mine.page === null) {
      pages.push(page);
      at = pages.length - 1;
    } else pages[mine.page] = page;
    edit = null;
    dirty = true;
    show('pages');
    app.burst(window.innerWidth / 2, window.innerHeight * 0.36, 190);
    app.haptic('answer');
  }

  async function filter(id) {
    const page = pages[at];
    if (!page || page.filter === id || busy) return;
    const was = page.filter;
    page.filter = id;
    if (!await work(() => make(page))) page.filter = was;
    else dirty = true;
    if (!closed) show('pages');
  }

  function remove() {
    if (busy) return;
    pages.splice(at, 1);
    dirty = pages.length > 0;
    at = Math.max(0, Math.min(at, pages.length - 1));
    show(pages.length ? 'pages' : 'live');
  }

  function list() {
    const page = pages[at];
    if (!page) return;
    sheet.src = page.url;
    for (const chip of chips.children) chip.setAttribute('aria-pressed', String(chip.dataset.filter === page.filter));
    strip.hidden = pages.length < 2;
    strip.replaceChildren(...pages.map((each, i) => h('button', {
      type: 'button', 'aria-label': `Seite ${i + 1}`, 'aria-current': String(i === at),
      onclick: () => { at = i; list(); },
    }, h('img', { src: each.url, alt: '' }))));
    save.textContent = pages.length > 1 ? `PDF speichern (${pages.length})` : 'PDF speichern';
    kit.mark();
  }

  // Saved where the person chooses, or handed to the phone's share menu.
  function hand(sharing) {
    if (!pages.length || busy) return;
    let bytes;
    try {
      bytes = makePdf(pages);
    } catch (error) {
      return app.notice(error.message);
    }
    const name = scanName(new Date());
    if (!app.bridge.available) {
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      h('a', { href: url, download: name }).click();
      dirty = false;
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      return app.notice('PDF heruntergeladen.');
    }
    const message = { type: sharing ? 'tr.sharefile' : 'tr.save', name, mime: 'application/pdf', data: base64(bytes) };
    if (sharing) {
      dirty = false;
      return app.bridge.post(message);
    }
    const id = ++saveId;
    const answered = (answer) => {
      if (answer.id !== id) return;
      offSaved();
      offError();
      if (answer.type === 'tr.saved') dirty = false;
      app.notice(answer.type === 'tr.saved' ? 'Gespeichert.' : answer.message);
    };
    const offSaved = app.bridge.on('tr.saved', answered);
    const offError = app.bridge.on('tr.error', answered);
    app.bridge.post({ ...message, id });
  }

  function back() {
    if (busy) return true;
    const view = el.dataset.view;
    if (view === 'corners') {
      edit = null;
      show(pages.length ? 'pages' : 'live');
      return true;
    }
    if (view === 'live' && pages.length) {
      show('pages');
      return true;
    }
    // A slip of the thumb must not cost the pages.
    if (dirty && Date.now() - warned > 5000) {
      warned = Date.now();
      app.notice('Noch nicht gespeichert. Noch einmal „zurück“ verwirft die Seiten.');
      return true;
    }
    return false;
  }

  const hidden = () => {
    if (document.hidden) stop();
    else if (el.dataset.view === 'live') start();
  };
  const resized = new ResizeObserver(() => { if (el.dataset.view === 'corners') layout(); });

  return {
    el,
    back,
    shown() {
      document.addEventListener('visibilitychange', hidden);
      resized.observe(cornerStage);
      show('live');
    },
    close() {
      closed = true;
      document.removeEventListener('visibilitychange', hidden);
      resized.disconnect();
      stop();
    },
  };
}
