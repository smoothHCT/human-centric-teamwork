// The knowledge net of a notebook. Contract with the notebook screens:
//
//   createNet(root, { sources, state, onState, openSource })
//     sources     [{ id, title, text }] of this notebook
//     state       { lines: [{ a, b, label, source, sentence }],  // drawn by the learner
//                   removed: [term], names: { term: shown name }, pinned: [term] }
//     onState     called with the whole new state after every change
//     openSource  (sourceId, sentence) shows that sentence in its source
//   returns { update({ sources, state }), back(), destroy() }
//     back()      closes an open sheet and returns true; false if there is none
//
// A line without a sentence („meine Vermutung“) has source null and sentence ''.
// What the net is made of is in graph.js; its look in net.css.
import {
  read, tidy, view, edgesAmong, near, radius, arrange, placeNames, pairKey,
  withLine, withoutLine, withRemoved, withPinned, withName,
} from './graph.js';

export const COLOURS = ['#3f8fe8', '#d9694a', '#1f9e78', '#c4942f', '#a86bd1', '#d1568c', '#3aa9bd', '#86953c'];
const GREY = '#8d87a0';
const VIOLET = '#cdbfff';
const SUGGESTIONS = ['ist Teil von', 'führt zu', 'weil'];
const SVG = 'http://www.w3.org/2000/svg';
const FONT = '"Inter", system-ui, sans-serif';
let instances = 0;

const ICONS = {
  search: 'M11 4.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13zM16 16l4 4',
  filter: 'M4 7h16M7 12h10M10 17h4',
  list: 'M9 7h11M9 12h11M9 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01',
  net: 'M6 16a2 2 0 1 0 0 4a2 2 0 0 0 0-4zM12 4a2 2 0 1 0 0 4a2 2 0 0 0 0-4zM18 13a2 2 0 1 0 0 4a2 2 0 0 0 0-4zM7 16.200l4-8.400M13.100 7.700l3.800 5.600M8 17.600l8-2.200',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7',
  line: 'M5 16a2 2 0 1 0 0 4a2 2 0 0 0 0-4zM19 4a2 2 0 1 0 0 4a2 2 0 0 0 0-4zM6.5 16.5l11-9',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  pen: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  bin: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  close: 'M7 7l10 10M17 7L7 17',
  swap: 'M7 8h12l-3-3M17 16H5l3 3',
};

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'on') for (const [type, run] of Object.entries(value)) node.addEventListener(type, run);
    else if (key === 'text') node.textContent = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

function s(tag, attrs = {}) {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function icon(name) {
  const svg = s('svg', { viewBox: '0 0 24 24', class: `net-icon net-i-${name}`, 'aria-hidden': 'true' });
  svg.append(s('path', { d: ICONS[name] }));
  return svg;
}

const button = (cls, label, run, ...children) => h('button', { type: 'button', class: cls, 'aria-label': label, on: { click: run } }, ...children);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const ease = (t) => 1 - (1 - t) ** 3;

export function createNet(root, { sources = [], state, onState = () => {}, openSource = () => {} } = {}) {
  const uid = `net${++instances}`;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const pen = document.createElement('canvas').getContext('2d');

  let list = sources;
  let model = read(list);
  let st = tidy(state, model.formOf);
  let signature = sign(list);

  const off = new Set();        // switched-off sources
  let onlyMine = false;
  let depth = 1;
  let listMode = false;
  let listCount = 60;
  let query = '';
  let focus = null;             // the term in the middle
  let sheet = null;             // 'term' | 'pair' | 'line' | 'rename' | 'filter'
  let subject = null;           // of the pair or rename sheet
  let draft = null;             // the line being written
  let drafts = 0;
  let linkFrom = null;          // „Linie ziehen“: waiting for the second term
  let menu = null;
  let allSentences = false;

  const places = new Map();     // term → [x, y] where it rests
  let cam = { k: 1, x: 0, y: 0 };
  let lens = { k: 1, x: 0, y: 0 }; // moving about while one term is in the middle
  let current = null;           // view() of the moment
  let scene = { nodes: new Map(), edges: [], signature: '' };
  let ring = new Map();         // term → [x, y] on screen, around the focus
  let steps = new Map();
  let ringMix = 0;
  let trail = null;
  let trailAt = 1;
  let running = { settle: 0, ring: 0, paint: 0 };
  let size = { w: 0, h: 0 };
  let layoutWidth = 0;
  let layoutSeed = 7;
  let returnTo = null;          // focus goes back here when a sheet closes

  // ------------------------------------------------------------ the frame

  const svg = s('svg', { class: 'net-svg', role: 'img' });
  const defs = s('defs');
  const halo = s('radialGradient', { id: `${uid}-halo` });
  halo.append(s('stop', { offset: '0.25', 'stop-color': '#b3a3ff', 'stop-opacity': '0.75' }), s('stop', { offset: '1', 'stop-color': '#8d6cf5', 'stop-opacity': '0' }));
  defs.append(halo);
  const layer = { edges: s('g'), nodes: s('g'), names: s('g') };
  const rubber = s('line', { class: 'net-rubber', stroke: VIOLET, 'stroke-width': '2.4', 'stroke-dasharray': '2 7', 'stroke-linecap': 'round', visibility: 'hidden' });
  svg.append(defs, layer.edges, layer.nodes, rubber, layer.names);

  const search = h('input', { type: 'search', class: 'net-search', placeholder: 'Begriff suchen', 'aria-label': 'Begriff suchen', autocomplete: 'off', enterkeyhint: 'search' });
  const filterButton = button('net-round net-to-filter', 'Filter', () => toggleFilter(), icon('filter'));
  const listButton = button('net-round net-to-list', 'Als Liste zeigen', () => setList(!listMode), icon('list'));
  const top = h('div', { class: 'net-top' }, h('label', { class: 'net-find' }, icon('search'), search), filterButton, listButton);
  const results = h('div', { class: 'net-results', hidden: true });
  const banner = h('div', { class: 'net-banner', hidden: true });
  const listView = h('div', { class: 'net-list', hidden: true });
  // One line: the names scroll sideways, the word on the pale lines stays.
  const keys = h('div', { class: 'net-keys' });
  const faint = h('span', { class: 'net-faint', text: 'Blasse Linie: steht im selben Satz' });
  const legend = h('div', { class: 'net-legend' }, keys, faint);
  const fitButton = button('net-round net-fit', 'Alles zeigen', () => fit(), icon('fit'));
  const foot = h('div', { class: 'net-foot' }, legend, fitButton);
  const empty = h('div', { class: 'net-empty', hidden: true });
  const panel = h('div', { class: 'net-sheet', role: 'dialog', hidden: true });
  const veil = h('div', { class: 'net-veil', hidden: true });
  const toast = h('div', { class: 'net-toast', role: 'status', hidden: true });
  const live = h('p', { class: 'net-live', 'aria-live': 'polite' });
  const net = h('div', { class: 'net' }, svg, empty, listView, foot, top, banner, results, panel, veil, toast, live);
  root.replaceChildren(net);

  // ------------------------------------------------------------ helpers

  function sign(all) { return JSON.stringify(all.map((each) => [each.id, each.title, each.text])); }
  const nameOf = (key) => st.names[key] ?? key;
  const sourceAt = (id) => list.findIndex((each) => each.id === id);
  const sourceName = (id) => list[sourceAt(id)]?.title ?? 'Quelle entfernt';
  const colourOf = (id) => COLOURS[sourceAt(id) % COLOURS.length] ?? GREY;
  const dot = (id) => h('i', { class: `net-dot ${sourceAt(id) < 0 ? '' : `net-c${sourceAt(id) % COLOURS.length}`}` });
  const termOf = (key) => model.terms.get(key) ?? { key, forms: new Set([key]), sources: new Set(), mentions: [] };
  const lineBetween = (a, b) => st.lines.find((each) => pairKey(each.a, each.b) === pairKey(a, b));
  const say = (text) => { live.textContent = text; };

  function width(text, font) {
    pen.font = `${font} ${FONT}`;
    return pen.measureText(text).width;
  }

  // The sentence with the terms marked.
  function marked(sentence, keys) {
    const forms = keys.flatMap((key) => [...termOf(key).forms]).sort((a, b) => b.length - a.length).map(escape);
    const out = [];
    if (!forms.length) return [sentence];
    let at = 0;
    for (const match of sentence.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])(${forms.join('|')})(?![\\p{L}\\p{N}])`, 'gu'))) {
      out.push(sentence.slice(at, match.index), h('mark', { text: match[0] }));
      at = match.index + match[0].length;
    }
    out.push(sentence.slice(at));
    return out;
  }

  // A sentence as a button that shows it where it stands.
  function quote({ source, sentence }, keys) {
    return button('net-quote', undefined, () => openSource(source, sentence),
      h('small', {}, dot(source), sourceName(source)), h('span', {}, ...marked(sentence, keys)));
  }

  function save(next) {
    st = next;
    onState(st);
    refresh();
  }

  // ------------------------------------------------------------ what is shown

  function refresh() {
    current = view(model, st, { off, onlyMine });
    const exists = (key) => key && !st.removed.includes(key) && (model.terms.has(key) || st.lines.some((line) => line.a === key || line.b === key));
    if (focus && !exists(focus)) { focus = null; if (sheet === 'term') sheet = null; }
    if (linkFrom && !exists(linkFrom)) linkFrom = null;
    if (sheet === 'pair' && !(exists(subject[0]) && exists(subject[1]))) sheet = focus ? 'term' : null;
    if (sheet === 'line' && !(exists(draft.a) && exists(draft.b))) sheet = focus ? 'term' : null;
    if (sheet === 'rename' && !exists(subject)) sheet = focus ? 'term' : null;
    const sized = size.w > 0 && size.h > 0 && net.clientWidth > 0;
    if (sized) settle();
    build();
    renderLegend();
    renderEmpty();
    renderList();
    renderBanner();
    renderResults();
    renderSheet();
    aim();
    paint();
  }

  // The space the points may use, between the search field and the legend.
  function area() {
    const above = top.offsetTop + top.offsetHeight + 8;
    const below = size.h - (foot.offsetHeight || 40) - 4;
    return { left: 8, right: size.w - 8, top: above, bottom: Math.max(above + 160, below) };
  }

  // Gives every shown term a resting place. Only runs when there is a new one.
  function settle(again = false) {
    const shown = current.shown;
    if (!shown.length || (!again && shown.every((key) => places.has(key)))) return;
    const keys = new Set(shown);
    const edges = edgesAmong(model, st, keys, { off, onlyMine });
    const degree = new Map();
    for (const edge of edges) for (const key of [edge.a, edge.b]) degree.set(key, (degree.get(key) ?? 0) + 1);
    const index = new Map(shown.map((key, i) => [key, i]));
    const before = shown.map((key) => places.get(key));
    const nodes = shown.map((key, i) => {
      const r = radius(degree.get(key) ?? 0);
      const at = before[i];
      return { r, w: Math.max(width(nameOf(key), '500 12px'), r * 2) + 4, x: at?.[0], y: at?.[1], fixed: Boolean(at) && st.pinned.includes(key) };
    });
    const bounds = area();
    const result = arrange(nodes, edges.map((edge) => [index.get(edge.a), index.get(edge.b), Boolean(edge.own)]), bounds, { seed: layoutSeed });
    shown.forEach((key, i) => places.set(key, result.places[i]));
    layoutWidth = size.w;
    cancelAnimationFrame(running.settle);
    trail = null;
    trailAt = 1;
    if (still.matches) return;
    // Swing into place once, then stand still.
    const centre = [(bounds.left + bounds.right) / 2, (bounds.top + bounds.bottom) / 2];
    const frames = result.trail;
    if (before.every((each) => !each)) {
      frames.unshift(result.places.map(([x, y]) => [centre[0] + (x - centre[0]) * 0.3, centre[1] + (y - centre[1]) * 0.3]));
      frames.splice(1, Math.floor(frames.length * 0.45));
    } else {
      frames[0] = shown.map((key, i) => before[i] ?? result.places[i]);
      frames.splice(1, frames.length - 2); // straight to the new place
    }
    trail = { keys: index, frames };
    trailAt = 0;
    const length = before.every((each) => !each) ? 1500 : 600;
    const start = performance.now();
    const step = (now) => {
      trailAt = clamp((now - start) / length, 0, 1);
      if (trailAt >= 1) trail = null;
      paint();
      if (trail) running.settle = requestAnimationFrame(step);
    };
    running.settle = requestAnimationFrame(step);
  }

  function restingAt(key) {
    const at = places.get(key) ?? [size.w / 2, size.h / 2];
    const i = trail?.keys.get(key);
    if (i === undefined) return at;
    const along = ease(trailAt) * (trail.frames.length - 1);
    const a = Math.min(trail.frames.length - 1, Math.floor(along));
    const b = Math.min(trail.frames.length - 1, a + 1);
    const t = along - a;
    const from = trail.frames[a][i];
    const to = trail.frames[b][i];
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  }

  // The elements: one group per point, one or two lines per connection.
  function build() {
    const keys = new Set(current.shown);
    steps = new Map();
    if (focus && !listMode) {
      // Around the focus also terms that are not among the most important ones.
      const all = edgesAmong(model, st, new Set(current.all.map((term) => term.key)), { off, onlyMine });
      const found = near(all, focus, depth);
      const weight = (key) => all.filter((edge) => pairKey(edge.a, edge.b) === pairKey(focus, key)).reduce((sum, edge) => sum + (edge.own ? 100 : edge.evidence.length), 0) + (model.terms.get(key)?.score ?? 0) / 100;
      for (const [step, limit] of [[0, 1], [1, 14], [2, 16]]) {
        const at = [...found].filter(([, each]) => each === step).map(([key]) => key);
        for (const key of at.sort((a, b) => weight(b) - weight(a)).slice(0, limit)) { steps.set(key, step); keys.add(key); }
      }
      if (!steps.has(focus)) { steps.set(focus, 0); keys.add(focus); }
    }
    const edges = edgesAmong(model, st, keys, { off, onlyMine });
    const degree = new Map();
    for (const edge of edges) for (const key of [edge.a, edge.b]) degree.set(key, (degree.get(key) ?? 0) + 1);
    const signatureNow = JSON.stringify([[...keys].map((key) => [key, nameOf(key), [...termOf(key).sources].filter((id) => !off.has(id)), st.pinned.includes(key), degree.get(key)]), edges.map((edge) => [edge.a, edge.b, edge.own?.label, edge.own && edge.own.a])]);
    svg.setAttribute('aria-label', `Netz mit ${plural(keys.size, 'Begriff', 'Begriffen')} und ${plural(edges.length, 'Linie', 'Linien')}. Die Liste zeigt dasselbe als Text.`);
    if (signatureNow === scene.signature) { raise(); return; }

    layer.edges.replaceChildren();
    layer.nodes.replaceChildren();
    layer.names.replaceChildren();
    const nodes = new Map();
    for (const key of keys) {
      const r = radius(degree.get(key) ?? 0);
      const group = s('g', { class: 'net-node', 'data-term': key });
      const glow = s('circle', { r: r + 26, fill: `url(#${uid}-halo)`, visibility: 'hidden' });
      group.append(glow);
      const parts = [...termOf(key).sources].filter((id) => !off.has(id)).sort((a, b) => sourceAt(a) - sourceAt(b));
      if (parts.length < 2) group.append(s('circle', { r, fill: parts.length ? colourOf(parts[0]) : GREY }));
      else parts.forEach((id, i) => {
        // A term from several sources wears all their colours.
        const angle = (n) => (n / parts.length) * 2 * Math.PI - Math.PI / 2;
        const point = (n) => `${(r * Math.cos(angle(n))).toFixed(2)} ${(r * Math.sin(angle(n))).toFixed(2)}`;
        group.append(s('path', { d: `M0 0L${point(i)}A${r} ${r} 0 0 1 ${point(i + 1)}Z`, fill: colourOf(id), stroke: '#141021', 'stroke-width': '1.2' }));
      });
      if (st.pinned.includes(key)) group.append(s('circle', { class: 'net-pinned', r: r + 3.5, fill: 'none', stroke: '#fff', 'stroke-width': '1.4' }));
      const chosen = s('circle', { r: r + 3, fill: 'none', stroke: '#fff', 'stroke-width': '2', visibility: 'hidden' });
      group.append(chosen);
      const text = s('text', { class: 'net-name' });
      text.textContent = nameOf(key);
      layer.nodes.append(group);
      layer.names.append(text);
      nodes.set(key, { key, r, group, glow, chosen, text, w: width(nameOf(key), '500 12px'), degree: degree.get(key) ?? 0, score: model.terms.get(key)?.score ?? 0 });
    }
    const drawn = edges.sort((a, b) => Boolean(a.own) - Boolean(b.own)).map((edge) => {
      if (!edge.own) {
        const line = s('line', { class: 'net-auto' });
        layer.edges.append(line);
        return { ...edge, line };
      }
      const glow = s('line', { class: 'net-glow' });
      const line = s('line', { class: 'net-own' });
      const head = s('path', { class: 'net-head', d: 'M-4 -5L4 0L-4 5' }); // which way it reads
      const text = s('text', { class: 'net-name net-label' });
      text.textContent = edge.own.label;
      layer.edges.append(glow, line, head);
      layer.names.append(text);
      return { ...edge, glow, line, head, text };
    });
    layer.edges.classList.toggle('net-crowded', edges.length > 110);
    scene = { nodes, edges: drawn, signature: signatureNow };
    raise();
  }

  // Around the focus lies on top of what fades.
  function raise() {
    for (const [key] of [...steps].sort((a, b) => b[1] - a[1])) {
      const node = scene.nodes.get(key);
      if (node) layer.nodes.append(node.group);
    }
  }

  // Where the neighbours of the focus go: in a ring around it, each in the
  // direction it had before.
  function aim() {
    if (!focus || listMode || !size.w) { ring = new Map(); ringMix = 0; return; }
    const above = top.offsetTop + top.offsetHeight + 6;
    const below = panel.hidden ? area().bottom : size.h - panel.offsetHeight - 6;
    const hub = [size.w / 2, above + Math.max(60, below - above) / 2];
    const rx = Math.min(size.w / 2 - 46, 190);
    const ry = clamp((below - above) / 2 - 26, 44, 210);
    const [fx, fy] = places.get(focus) ?? hub;
    const angle = (key) => { const at = places.get(key); return at ? Math.atan2(at[1] - fy, at[0] - fx) : 0; };
    const next = new Map([[focus, hub]]);
    for (const step of [1, 2]) {
      const around = [...steps].filter(([, each]) => each === step).map(([key]) => key).sort((a, b) => angle(a) - angle(b));
      around.forEach((key, i) => {
        const a = -Math.PI + ((i + (step === 1 ? 0.5 : 0)) / around.length) * 2 * Math.PI;
        const many = around.length > 8 && i % 2;
        const far = depth === 1 ? (many ? 0.62 : 1) : step === 1 ? (many ? 0.4 : 0.56) : 1;
        next.set(key, [hub[0] + Math.cos(a) * rx * far, hub[1] + Math.sin(a) * ry * far]);
      });
    }
    ring = next;
  }

  function moveRing(from = 0) {
    cancelAnimationFrame(running.ring);
    lens = { k: 1, x: 0, y: 0 };
    ringMix = from;
    if (!focus || still.matches) { ringMix = 1; paint(); return; }
    const start = performance.now();
    const step = (now) => {
      ringMix = clamp(from + (now - start) / 380, 0, 1);
      paint();
      if (ringMix < 1) running.ring = requestAnimationFrame(step);
    };
    running.ring = requestAnimationFrame(step);
  }

  function screen(key) {
    const rest = restingAt(key);
    let x = rest[0] * cam.k + cam.x;
    let y = rest[1] * cam.k + cam.y;
    if (focus) {
      const to = ring.get(key);
      if (to) {
        const t = ease(ringMix);
        x += (to[0] - x) * t;
        y += (to[1] - y) * t;
      }
      x = x * lens.k + lens.x;
      y = y * lens.k + lens.y;
    }
    return [x, y];
  }

  function paint() {
    if (!size.w || listMode) return;
    const zoom = clamp(Math.sqrt(focus ? lens.k : cam.k), 0.75, 1.6);
    const at = new Map();
    for (const node of scene.nodes.values()) {
      const [x, y] = screen(node.key);
      const step = focus ? steps.get(node.key) : 0;
      const middle = node.key === focus || node.key === linkFrom;
      const scale = zoom * (node.key === focus ? 1 + 0.4 * ringMix : 1);
      const faded = focus && step === undefined;
      node.group.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale.toFixed(3)})`);
      node.group.setAttribute('opacity', faded ? (1 - 0.89 * ringMix).toFixed(2) : step === 2 ? '0.8' : '1');
      node.glow.setAttribute('visibility', middle ? 'visible' : 'hidden');
      node.chosen.setAttribute('visibility', middle ? 'visible' : 'hidden');
      at.set(node.key, { x, y, r: node.r * scale, faded, step });
    }
    for (const edge of scene.edges) {
      const a = at.get(edge.a);
      const b = at.get(edge.b);
      const direct = focus && (edge.a === focus || edge.b === focus);
      const both = focus && !a.faded && !b.faded;
      const dim = !focus ? '' : direct ? 'direct' : both ? 'both' : 'far';
      for (const line of [edge.glow, edge.line]) {
        if (!line) continue;
        line.setAttribute('x1', a.x.toFixed(1));
        line.setAttribute('y1', a.y.toFixed(1));
        line.setAttribute('x2', b.x.toFixed(1));
        line.setAttribute('y2', b.y.toFixed(1));
        line.setAttribute('data-dim', dim);
      }
      if (edge.own) {
        // The arrow runs as the sentence reads, from a to b.
        const from = at.get(edge.own.a);
        const to = at.get(edge.own.b);
        const angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
        const length = Math.hypot(to.x - from.x, to.y - from.y);
        edge.head.setAttribute('transform', `translate(${(from.x + (to.x - from.x) * 0.64).toFixed(1)} ${(from.y + (to.y - from.y) * 0.64).toFixed(1)}) rotate(${angle.toFixed(1)})`);
        edge.head.setAttribute('visibility', length > 34 ? 'visible' : 'hidden');
        edge.head.setAttribute('data-dim', dim);
      }
    }
    paintNames(at, zoom);
  }

  // Names: the most important first, and only where nothing else is.
  function paintNames(at, zoom) {
    const waiting = Boolean(trail) && trailAt < 0.55;
    const rank = (node) => (node.key === focus ? 1e6 : 0) + (node.key === linkFrom ? 5e5 : 0)
      + (focus && at.get(node.key).step === 1 ? 1e4 : 0) + (focus && at.get(node.key).step === 2 ? 5e3 : 0)
      + (st.pinned.includes(node.key) ? 500 : 0) + node.degree * 2 + node.score;
    const order = [...scene.nodes.values()].sort((a, b) => rank(b) - rank(a));
    const items = order.map((node) => {
      const spot = at.get(node.key);
      const strong = node.key === focus;
      return {
        x: spot.x,
        y: spot.y,
        r: spot.faded ? 0 : spot.r + (strong || st.pinned.includes(node.key) ? 3 : 0),
        w: spot.faded || waiting ? 0 : strong ? width(nameOf(node.key), '700 13px') : node.w,
        size: strong ? 13 : 12,
      };
    });
    const bounds = {
      left: 3,
      right: size.w - 3,
      top: top.offsetTop + top.offsetHeight - 2,
      bottom: focus && !panel.hidden ? size.h - panel.offsetHeight : size.h - (foot.offsetHeight || 0),
    };
    // The words on your own lines only in focus: in the overview they are too much.
    const spots = placeNames(items, bounds);
    order.forEach((node, i) => {
      const spot = spots[i];
      node.text.setAttribute('visibility', spot ? 'visible' : 'hidden');
      node.text.classList.toggle('net-strong', node.key === focus);
      if (!spot) return;
      node.text.setAttribute('x', spot.x.toFixed(1));
      node.text.setAttribute('y', spot.y.toFixed(1));
      node.text.setAttribute('text-anchor', spot.anchor);
    });
    const taken = [
      ...items.map((item) => [item.x - item.r, item.y - item.r, item.x + item.r, item.y + item.r]),
      ...spots.map((spot, i) => {
        if (!spot) return null;
        const w = items[i].w;
        const x = spot.anchor === 'middle' ? spot.x - w / 2 : spot.anchor === 'start' ? spot.x : spot.x - w;
        return [x, spot.y - 11, x + w, spot.y + 3];
      }).filter(Boolean),
    ];
    for (const edge of scene.edges) {
      if (!edge.text) continue;
      let placed = false;
      if (focus && ringMix > 0.6 && (edge.a === focus || edge.b === focus)) {
        const a = at.get(edge.a);
        const b = at.get(edge.b);
        const w = width(edge.own.label, '600 11px');
        // Nearer to the neighbour than to the middle: there the lines have
        // parted, and it is clear which one the words belong to.
        const [here, there] = edge.a === focus ? [a, b] : [b, a];
        for (const [t, dx, dy] of [[0.6, 0, -6], [0.6, 0, 16], [0.72, 0, -6], [0.72, 0, 16], [0.5, 0, -6], [0.5, 0, 16], [0.6, w / 2 + 6, 4], [0.6, -w / 2 - 6, 4]]) {
          const x = clamp(here.x + (there.x - here.x) * t + dx, w / 2 + 4, size.w - w / 2 - 4);
          const y = here.y + (there.y - here.y) * t + dy;
          const box = [x - w / 2 - 2, y - 10, x + w / 2 + 2, y + 3];
          if (box[1] < bounds.top || box[3] > bounds.bottom || taken.some((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1])) continue;
          taken.push(box);
          edge.text.setAttribute('x', x.toFixed(1));
          edge.text.setAttribute('y', y.toFixed(1));
          edge.text.setAttribute('text-anchor', 'middle');
          placed = true;
          break;
        }
      }
      edge.text.setAttribute('visibility', placed ? 'visible' : 'hidden');
    }
  }

  // „Alles zeigen“: every point and name back on the screen.
  function fit() {
    if (focus) { lens = { k: 1, x: 0, y: 0 }; paint(); return; }
    if (!current.shown.length) return;
    const bounds = area();
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    let widest = 30;
    let lowest = 0;
    for (const key of current.shown) {
      const [x, y] = places.get(key) ?? [0, 0];
      const node = scene.nodes.get(key);
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
      widest = Math.max(widest, (node?.w ?? 0) / 2);
      lowest = Math.max(lowest, node?.r ?? 0);
    }
    const k = clamp(Math.min((bounds.right - bounds.left - widest * 2) / Math.max(40, box[2] - box[0]), (bounds.bottom - bounds.top - lowest * 2 - 24) / Math.max(40, box[3] - box[1])), 0.4, 1.6);
    const to = {
      k,
      x: (bounds.left + bounds.right) / 2 - ((box[0] + box[2]) / 2) * k,
      y: (bounds.top + bounds.bottom - 14) / 2 - ((box[1] + box[3]) / 2) * k,
    };
    glide(to);
  }

  function glide(to) {
    cancelAnimationFrame(running.paint);
    if (still.matches) { cam = to; paint(); return; }
    const from = cam;
    const start = performance.now();
    const step = (now) => {
      const t = ease(clamp((now - start) / 320, 0, 1));
      cam = { k: from.k + (to.k - from.k) * t, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
      paint();
      if (t < 1) running.paint = requestAnimationFrame(step);
    };
    running.paint = requestAnimationFrame(step);
  }

  // ------------------------------------------------------------ actions

  function setFocus(key, from) {
    if (!sheet) returnTo = from ?? document.activeElement;
    const fresh = focus !== key;
    focus = key;
    sheet = 'term';
    allSentences = false;
    closeSearch();
    refresh();
    if (fresh) moveRing();
    panel.querySelector('h2')?.focus({ preventScroll: true });
  }

  function clearFocus() {
    focus = null;
    sheet = null;
    ringMix = 0;
    cancelAnimationFrame(running.ring);
    refresh();
    restoreFocus();
  }

  function restoreFocus() {
    if (returnTo?.isConnected && net.contains(returnTo)) returnTo.focus({ preventScroll: true });
    returnTo = null;
  }

  // Back to the sheet underneath.
  function closeSheet() {
    const was = sheet;
    draft = null;
    if (was === 'term') { clearFocus(); return; }
    sheet = focus && was !== 'filter' ? 'term' : null;
    refresh();
    if (sheet) panel.querySelector('h2')?.focus({ preventScroll: true });
    else restoreFocus();
  }

  function toggleFilter() {
    if (sheet === 'filter') { closeSheet(); return; }
    returnTo = filterButton;
    focus = null;
    linkFrom = null;
    sheet = 'filter';
    closeSearch();
    refresh();
    panel.querySelector('h2')?.focus({ preventScroll: true });
  }

  function setList(on) {
    listMode = on;
    listCount = 60;
    if (sheet === 'filter') sheet = null;
    refresh();
    if (!on && focus) moveRing();
  }

  function startLink(key) {
    linkFrom = key;
    focus = null;
    sheet = null;
    ringMix = 0;
    refresh();
    say(`Linie ab ${nameOf(key)}: wähle den zweiten Begriff.`);
  }

  // A term was picked: in the net, the list or the search.
  function pick(key, from) {
    if (linkFrom && key !== linkFrom) { editLine(linkFrom, key); return; }
    if (!linkFrom) setFocus(key, from);
  }

  function editLine(a, b) {
    const line = lineBetween(a, b);
    const first = model.links.get(pairKey(a, b))?.evidence[0];
    draft = line ? { ...line, existing: true } : { a, b, label: '', source: first?.source ?? null, sentence: first?.sentence ?? '', existing: false };
    Object.assign(draft, { more: false, n: ++drafts });
    linkFrom = null;
    sheet = 'line';
    closeSearch();
    refresh();
    panel.querySelector('h2')?.focus({ preventScroll: true });
  }

  function showPair(a, b) {
    subject = [a, b];
    sheet = 'pair';
    refresh();
    panel.querySelector('h2')?.focus({ preventScroll: true });
  }

  function rename(key) {
    subject = key;
    sheet = 'rename';
    closeMenu();
    refresh();
    panel.querySelector('input')?.focus({ preventScroll: true });
  }

  function takeOut(key) {
    closeMenu();
    const name = nameOf(key);
    if (focus === key) { focus = null; sheet = null; }
    save(withRemoved(st, key, true));
    notice(`„${name}“ ist nicht mehr im Netz.`, 'Zurückholen', () => save(withRemoved(st, key, false)));
  }

  let noticeTimer = 0;
  function notice(text, action, run) {
    clearTimeout(noticeTimer);
    toast.replaceChildren(h('span', { text }), action ? button('net-link', undefined, () => { toast.hidden = true; run(); }, action) : '');
    toast.hidden = false;
    noticeTimer = setTimeout(() => { toast.hidden = true; }, 7000);
  }

  function openMenu(key) {
    menu = key;
    const pinned = st.pinned.includes(key);
    const row = (label, name, run, cls = '') => button(`net-menu-row ${cls}`, undefined, run, h('span', { text: label }), icon(name));
    const box = h('div', { class: 'net-menu', role: 'menu', 'aria-label': nameOf(key) },
      row('Umbenennen', 'pen', () => rename(key)),
      row(pinned ? 'Angeheftet lösen' : 'Anheften', 'pin', () => { closeMenu(); save(withPinned(st, key, !pinned)); }),
      row('Aus dem Netz nehmen', 'bin', () => takeOut(key), 'net-danger'));
    for (const each of box.children) each.setAttribute('role', 'menuitem');
    veil.replaceChildren(h('div', { class: 'net-press' },
      h('div', { class: 'net-lifted' }, ...[...termOf(key).sources].map(dot), h('span', { text: nameOf(key) })), box));
    veil.hidden = false;
    box.firstChild.focus({ preventScroll: true });
  }

  function closeMenu() {
    menu = null;
    veil.hidden = true;
    veil.replaceChildren();
  }

  // ------------------------------------------------------------ the sheets

  let shownSheet = '';
  let leaving = 0;

  // A closed sheet slides away. It counts as gone at once (`hidden`); only what
  // is seen of it stays until it is down.
  function dropSheet() {
    shownSheet = '';
    if (panel.hidden) return;
    panel.hidden = true;
    if (still.matches) { panel.replaceChildren(); return; }
    panel.classList.remove('net-up');
    panel.classList.add('net-down');
    panel.inert = true;
    leaving = setTimeout(() => { keepSheet(); panel.replaceChildren(); }, 230);
  }

  function keepSheet() {
    clearTimeout(leaving);
    panel.classList.remove('net-down');
    panel.inert = false;
  }

  function renderSheet(again = false) {
    const kind = sheet && `${sheet} ${focus ?? ''} ${sheet === 'line' ? draft.n : sheet === 'filter' ? '' : subject ?? ''}`;
    if (!sheet) { dropSheet(); return; }
    // A field being typed into stays as it is (and the keyboard with it).
    if (!again && kind === shownSheet && (sheet === 'line' || sheet === 'rename')) return;
    const scroll = panel.querySelector('.net-sheet-body')?.scrollTop ?? 0;
    // Drawn again, the button that was pressed stays the one in hand.
    const held = [...panel.querySelectorAll('button')].indexOf(document.activeElement);
    const parts = { term: termSheet, pair: pairSheet, line: lineSheet, rename: renameSheet, filter: filterSheet }[sheet]();
    const [title, under, actions, ...body] = parts;
    keepSheet();
    const heading = h('h2', { tabindex: '-1' }, title);
    const inner = h('div', { class: 'net-sheet-body' }, ...body);
    panel.replaceChildren(
      h('div', { class: 'net-sheet-head' }, h('div', {}, heading, under ? h('p', { text: under }) : ''), ...actions,
        button('net-close', 'Schließen', () => closeSheet(), icon('close'))),
      inner,
    );
    panel.setAttribute('aria-label', heading.textContent);
    panel.dataset.kind = sheet;
    panel.hidden = false;
    if (shownSheet !== kind) toast.hidden = true; // the notice would cover its head
    panel.classList.toggle('net-up', shownSheet === '');
    if (shownSheet === kind) {
      inner.scrollTop = scroll;
      panel.querySelectorAll('button')[held]?.focus({ preventScroll: true });
    }
    shownSheet = kind;
  }

  const stepper = () => h('div', { class: 'net-steps', role: 'group', 'aria-label': 'Wie weit zeigen' },
    h('span', { text: 'Antippen zeigt' }),
    ...[1, 2].map((n) => h('button', { type: 'button', 'aria-pressed': String(depth === n), on: { click: () => { depth = n; refresh(); moveRing(0.5); } } }, plural(n, 'Schritt', 'Schritte'))));

  const neighbours = (key) => {
    const all = edgesAmong(model, st, new Set(current.all.map((term) => term.key)), { off, onlyMine });
    return all.filter((edge) => edge.a === key || edge.b === key)
      .map((edge) => ({ other: edge.a === key ? edge.b : edge.a, edge }))
      .sort((a, b) => Boolean(b.edge.own) - Boolean(a.edge.own) || b.edge.evidence.length - a.edge.evidence.length);
  };

  function ownCard(line) {
    const sentence = line.sentence
      ? [quote(line, [line.a, line.b]), list.some((each) => each.id === line.source && each.text.includes(line.sentence)) ? '' : h('p', { class: 'net-note', text: 'Dieser Satz steht so nicht mehr in der Quelle.' })]
      : [h('p', { class: 'net-note', text: 'Meine Vermutung, noch ohne Satz.' })];
    return h('div', { class: 'net-card net-mine' },
      h('div', { class: 'net-card-head' }, h('p', { class: 'net-said', text: `${nameOf(line.a)} ${line.label} ${nameOf(line.b)}` }),
        button('net-link', `Linie ${nameOf(line.a)} ${line.label} ${nameOf(line.b)} ändern`, () => editLine(line.a, line.b), 'Ändern')),
      ...sentence);
  }

  function termSheet() {
    const key = focus;
    const term = termOf(key);
    const around = neighbours(key);
    const own = st.lines.filter((line) => line.a === key || line.b === key);
    const inSources = term.mentions.filter((each) => !off.has(each.source));
    // A sentence already shown under one of your lines is not listed twice.
    const mentions = inSources.filter((each) => !own.some((line) => line.source === each.source && line.sentence === each.sentence));
    const pinned = st.pinned.includes(key);
    const few = 2;
    return [
      nameOf(key),
      `${plural(around.length, 'Verbindung', 'Verbindungen')} · ${plural(inSources.length, 'Satz', 'Sätze')}`,
      [button('net-round net-more', `Mehr zu ${nameOf(key)}`, () => openMenu(key), icon('more'))],
      h('div', { class: 'net-two' },
        h('button', { type: 'button', class: 'net-chip', 'aria-pressed': String(pinned), on: { click: () => save(withPinned(st, key, !pinned)) } }, icon('pin'), pinned ? 'Angeheftet' : 'Anheften'),
        button('net-chip', undefined, () => startLink(key), icon('line'), 'Linie ziehen')),
      ...own.map(ownCard),
      mentions.length ? h('div', { class: 'net-card' }, ...(allSentences ? mentions : mentions.slice(0, few)).map((each) => quote(each, [key]))) : inSources.length ? '' : h('p', { class: 'net-note', text: 'Kein Satz in den gewählten Quellen.' }),
      mentions.length > few && !allSentences ? button('net-link net-all', undefined, () => { allSentences = true; renderSheet(); aim(); paint(); }, `Alle ${mentions.length} Sätze lesen`) : '',
      around.length ? h('h3', { text: 'Verbunden mit' }) : '',
      around.length ? h('div', { class: 'net-chips' }, ...around.map(({ other, edge }) => button(`net-chip ${edge.own ? 'net-mine' : ''}`, undefined, () => showPair(key, other), nameOf(other)))) : '',
    ];
  }

  function pairSheet() {
    const [a, b] = subject;
    const line = lineBetween(a, b);
    const evidence = (model.links.get(pairKey(a, b))?.evidence ?? []).filter((each) => !off.has(each.source));
    return [
      `${nameOf(a)} und ${nameOf(b)}`,
      evidence.length ? 'stehen im selben Satz' : 'stehen in keinem Satz zusammen',
      [],
      line ? ownCard(line) : button('net-main', undefined, () => editLine(a, b), 'Selbst benennen'),
      evidence.length ? h('div', { class: 'net-card' }, ...evidence.map((each) => quote(each, [a, b]))) : '',
      h('div', { class: 'net-two' }, button('net-chip', undefined, () => setFocus(a), nameOf(a)), button('net-chip', undefined, () => setFocus(b), nameOf(b))),
    ];
  }

  function lineSheet() {
    const { a, b } = draft;
    const both = model.links.get(pairKey(a, b))?.evidence ?? [];
    const one = [...termOf(a).mentions, ...termOf(b).mentions].filter((each) => !both.some((other) => other.source === each.source && other.sentence === each.sentence));
    const options = [...both, ...(draft.more || !both.length ? one : [])];
    const same = (each) => each.source === draft.source && each.sentence === draft.sentence;
    if (draft.sentence && !options.some(same)) options.push({ source: draft.source, sentence: draft.sentence });

    const input = h('input', { type: 'text', class: 'net-input', maxlength: '60', value: draft.label, placeholder: 'z. B. führt zu', 'aria-label': `Wie hängen ${nameOf(a)} und ${nameOf(b)} zusammen?`, autocomplete: 'off', enterkeyhint: 'done' });
    const said = h('p', { class: 'net-said', 'aria-live': 'polite' });
    const done = h('button', { type: 'submit', class: 'net-main' }, draft.existing ? 'Speichern' : 'Verbinden');
    const update = () => {
      draft.label = input.value;
      said.textContent = `${nameOf(draft.a)} ${input.value.trim() || '…'} ${nameOf(draft.b)}`;
      done.disabled = !input.value.trim();
    };
    input.addEventListener('input', update);
    update();

    const choice = (value, content, checked) => h('label', { class: 'net-choice' },
      h('input', { type: 'radio', name: `${uid}-proof`, checked, on: { change: () => { draft.source = value?.source ?? null; draft.sentence = value?.sentence ?? ''; } } }),
      h('span', {}, ...content));
    const form = h('form', {
      class: 'net-form',
      on: {
        submit: (event) => {
          event.preventDefault();
          const label = input.value.trim().replace(/\s+/g, ' ');
          if (!label) return;
          const line = { a: draft.a, b: draft.b, label, source: draft.source, sentence: draft.sentence };
          draft = null;
          sheet = focus ? 'term' : null;
          save(withLine(st, line));
          say(`Verbunden: ${nameOf(line.a)} ${label} ${nameOf(line.b)}.`);
          if (!focus) restoreFocus();
        },
      },
    },
    input,
    h('div', { class: 'net-chips' }, ...SUGGESTIONS.map((word) => button('net-chip', undefined, () => { input.value = word; update(); }, word))),
    h('fieldset', { class: 'net-card' }, h('legend', { text: 'Woran sieht man das?' }),
      ...options.map((each) => choice(each, [h('small', {}, dot(each.source), sourceName(each.source)), h('span', {}, ...marked(each.sentence, [a, b]))], same(each))),
      choice(null, [h('span', { text: 'Meine Vermutung, noch ohne Satz' })], !draft.sentence)),
    both.length && one.length && !draft.more ? button('net-link net-all', undefined, () => { draft.more = true; renderSheet(true); }, 'Andere Sätze zeigen') : '',
    h('div', { class: 'net-two net-end' },
      draft.existing
        ? button('net-chip net-danger', undefined, () => {
          const [x, y, old] = [draft.a, draft.b, lineBetween(draft.a, draft.b)];
          draft = null;
          sheet = focus ? 'term' : null;
          save(withoutLine(st, x, y));
          notice('Linie gelöscht.', 'Zurückholen', () => save(withLine(st, old)));
        }, 'Löschen')
        : button('net-chip', undefined, () => closeSheet(), 'Verwerfen'),
      done));

    return [
      `${nameOf(a)} – ${nameOf(b)}`,
      draft.existing ? 'Deine Linie ändern' : 'Deine Linie',
      [button('net-round net-swap', 'Richtung tauschen', () => { [draft.a, draft.b] = [draft.b, draft.a]; renderSheet(true); }, icon('swap'))],
      said,
      form,
    ];
  }

  function renameSheet() {
    const key = subject;
    const input = h('input', { type: 'text', class: 'net-input', maxlength: '40', value: nameOf(key), 'aria-label': `Neuer Name für ${key}`, autocomplete: 'off', enterkeyhint: 'done' });
    const finish = (name) => { sheet = focus ? 'term' : null; save(withName(st, key, name)); };
    return [
      'Umbenennen',
      `In den Quellen steht: ${key}`,
      [],
      h('form', { class: 'net-form', on: { submit: (event) => { event.preventDefault(); finish(input.value); } } },
        input,
        h('div', { class: 'net-two' },
          st.names[key] ? button('net-chip', undefined, () => finish(''), 'Alten Namen nehmen') : button('net-chip', undefined, () => closeSheet(), 'Abbrechen'),
          h('button', { type: 'submit', class: 'net-main' }, 'Speichern'))),
    ];
  }

  function toggle(label, on, run, ...before) {
    return h('button', { type: 'button', class: 'net-row', role: 'switch', 'aria-checked': String(on), on: { click: run } }, ...before, h('span', { text: label.name }), label.count === undefined ? '' : h('small', { text: String(label.count) }), h('em'));
  }

  function filterSheet() {
    const all = view(model, st);
    const count = (id) => all.all.filter((term) => term.sources.has(id)).length;
    const chips = (keys, label, run) => h('div', { class: 'net-chips' }, ...keys.map((key) => button('net-chip', label(key), () => run(key), nameOf(key), icon('close'))));
    return [
      'Filter',
      `${current.all.length} von ${plural(all.all.length, 'Begriff', 'Begriffen')}`,
      [],
      list.length ? h('div', { class: 'net-card' }, ...list.map((source) => toggle({ name: source.title, count: count(source.id) }, !off.has(source.id), () => { if (!off.delete(source.id)) off.add(source.id); refresh(); }, dot(source.id)))) : '',
      h('div', { class: 'net-card' }, toggle({ name: 'Nur meine Linien', count: st.lines.length }, onlyMine, () => { onlyMine = !onlyMine; refresh(); })),
      stepper(),
      st.pinned.length ? h('h3', { text: 'Angeheftet' }) : '',
      st.pinned.length ? chips(st.pinned, (key) => `${nameOf(key)} lösen`, (key) => save(withPinned(st, key, false))) : '',
      st.removed.length ? h('h3', { text: 'Aus dem Netz genommen' }) : '',
      st.removed.length ? h('div', { class: 'net-chips' }, ...st.removed.map((key) => button('net-chip', `${nameOf(key)} zurückholen`, () => save(withRemoved(st, key, false)), nameOf(key), h('b', { text: 'zurück' })))) : '',
      h('div', { class: 'net-two net-end' },
        button('net-chip', undefined, () => { layoutSeed += 1; for (const key of [...places.keys()]) if (!st.pinned.includes(key)) places.delete(key); cam = { k: 1, x: 0, y: 0 }; refresh(); }, 'Neu ordnen'),
        button('net-main', undefined, () => closeSheet(), 'Fertig')),
    ];
  }

  // ------------------------------------------------------------ around it

  function renderLegend() {
    const shown = list.filter((each) => !off.has(each.id));
    faint.hidden = current.shown.length < 2;
    keys.replaceChildren(
      ...shown.slice(0, 3).map((each) => h('span', {}, dot(each.id), h('b', { text: each.title }))),
      shown.length > 3 ? h('span', { text: `+${shown.length - 3}` }) : '',
      st.lines.length
        ? h('span', {}, h('u'), h('b', { text: 'Meine Linie' }))
        : current.shown.length > 1 ? h('span', { class: 'net-hint', text: 'Punkt halten und ziehen: eigene Linie' }) : '',
    );
  }

  function renderEmpty() {
    let content = null;
    if (!list.length && !st.lines.length) content = ['Noch kein Netz', 'Leg eine Quelle an. Dann erscheinen hier ihre Begriffe.'];
    else if (!model.terms.size && !st.lines.length) content = ['Noch keine Begriffe', 'In deinen Quellen finde ich noch keine Begriffe. Ganze Sätze helfen dabei.'];
    else if (!current.all.length) {
      content = onlyMine && !st.lines.length
        ? ['Noch keine eigene Linie', 'Tippe einen Begriff an und dann „Linie ziehen“.']
        : ['Hier ist gerade nichts', 'Mit diesem Filter bleibt kein Begriff übrig.'];
    }
    empty.hidden = !content;
    foot.classList.toggle('net-gone', Boolean(content) || listMode);
    if (!content) { empty.replaceChildren(); return; }
    const filtered = onlyMine || off.size || (!current.all.length && st.removed.length);
    empty.replaceChildren(h('h2', { text: content[0] }), h('p', { text: content[1] }),
      filtered ? button('net-main', undefined, () => { off.clear(); onlyMine = false; if (!view(model, st).all.length) save({ ...st, removed: [] }); else refresh(); }, 'Alles wieder zeigen') : '');
  }

  function renderList() {
    listView.hidden = !listMode;
    svg.classList.toggle('net-gone', listMode);
    listButton.replaceChildren(icon(listMode ? 'net' : 'list'));
    listButton.setAttribute('aria-label', listMode ? 'Als Netz zeigen' : 'Als Liste zeigen');
    if (!listMode) { listView.replaceChildren(); return; }
    const lines = st.lines.filter((line) => !st.removed.includes(line.a) && !st.removed.includes(line.b));
    const terms = current.all;
    const scroll = listView.scrollTop;
    listView.replaceChildren(
      h('h3', { text: 'Meine Linien' }),
      ...(lines.length ? lines.map(ownCard) : [h('p', { class: 'net-note', text: 'Noch keine. Wähle unten einen Begriff und dann „Linie ziehen“.' })]),
      h('h3', { text: `Begriffe (${terms.length})` }),
      h('div', { class: 'net-card' }, ...terms.slice(0, listCount).map((term) => button('net-row net-term', undefined, (event) => pick(term.key, event.currentTarget),
        h('span', { class: 'net-dots' }, ...[...term.sources].map(dot)),
        h('span', {}, h('b', { text: nameOf(term.key) }), h('small', { text: term.sources.size ? `${plural(term.mentions.length, 'Satz', 'Sätze')} · ${[...term.sources].map(sourceName).join(', ')}` : 'nur in deiner Linie' })),
        st.pinned.includes(term.key) ? icon('pin') : ''))),
      terms.length > listCount ? button('net-link net-all', undefined, () => { listCount += 100; renderList(); }, `${terms.length - listCount} weitere zeigen`) : '',
    );
    listView.scrollTop = scroll;
  }

  function renderBanner() {
    banner.hidden = !linkFrom;
    if (linkFrom) banner.replaceChildren(h('span', {}, 'Linie ab ', h('b', { text: nameOf(linkFrom) }), ': zweiten Begriff antippen'), button('net-link', undefined, () => { linkFrom = null; refresh(); }, 'Abbrechen'));
  }

  function renderResults() {
    const wanted = query.trim().toLocaleLowerCase('de');
    results.hidden = !wanted;
    if (!wanted) { results.replaceChildren(); return; }
    const has = (text) => text.toLocaleLowerCase('de').includes(wanted);
    const starts = (key) => (nameOf(key).toLocaleLowerCase('de').startsWith(wanted) ? 1 : 0);
    const found = view(model, st).all
      .filter((term) => has(nameOf(term.key)) || [...term.forms].some(has))
      .sort((a, b) => starts(b.key) - starts(a.key));
    const gone = st.removed.filter((key) => has(nameOf(key)));
    results.replaceChildren(
      ...found.slice(0, 7).map((term) => button('net-row', undefined, () => {
        // A search result is shown even if a filter would hide it.
        if (!current.all.some((each) => each.key === term.key)) { off.clear(); onlyMine = false; }
        closeSearch();
        pick(term.key, search);
      }, h('span', { class: 'net-dots' }, ...[...term.sources].map(dot)), h('span', { text: nameOf(term.key) }), h('small', { text: plural(term.mentions.length, 'Satz', 'Sätze') }))),
      ...gone.slice(0, 3).map((key) => button('net-row', undefined, () => { closeSearch(); save(withRemoved(st, key, false)); setFocus(key, search); },
        h('span', { text: nameOf(key) }), h('small', { text: 'zurückholen' }))),
      found.length || gone.length ? '' : h('p', { class: 'net-note', text: 'Kein Begriff mit diesem Namen.' }),
    );
  }

  function closeSearch() {
    query = '';
    search.value = '';
    search.blur();
    results.hidden = true;
    results.replaceChildren();
  }

  search.addEventListener('input', () => { query = search.value; renderResults(); });
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') results.querySelector('button')?.click();
  });
  net.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && back()) { event.preventDefault(); event.stopPropagation(); }
  });
  veil.addEventListener('click', (event) => { if (event.target === veil || event.target.classList.contains('net-press')) closeMenu(); });
  // A finger that went down on the net never presses what only appeared under it
  // when it was lifted (a sheet, the menu after holding).
  let downOnNet = false;
  net.addEventListener('pointerdown', (event) => { downOnNet = svg.contains(event.target); }, true);
  net.addEventListener('click', (event) => {
    if (!downOnNet || !event.detail || svg.contains(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);

  // ------------------------------------------------------------ fingers

  const fingers = new Map();
  let gesture = null;

  const where = (event) => {
    const box = net.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };

  // The nearest point within 22 px.
  function hit([x, y], reach = 22) {
    let best = null;
    let far = reach;
    for (const node of scene.nodes.values()) {
      if (focus && !steps.has(node.key)) continue;
      const [nx, ny] = screen(node.key);
      const d = Math.hypot(nx - x, ny - y);
      if (d <= far) { far = d; best = node.key; }
    }
    return best;
  }

  function lineNear([x, y]) {
    let best = null;
    let far = 10;
    for (const edge of scene.edges) {
      if (edge.a !== focus && edge.b !== focus) continue;
      const [ax, ay] = screen(edge.a);
      const [bx, by] = screen(edge.b);
      const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1), 0, 1);
      const d = Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t);
      if (d < far) { far = d; best = edge; }
    }
    return best;
  }

  const moving = () => (focus ? lens : cam);
  const moveTo = (next) => { if (focus) lens = next; else cam = next; };

  let painting = 0;
  const later = () => { painting ||= requestAnimationFrame(() => { painting = 0; paint(); }); };

  function zoomAt([x, y], factor, from = moving()) {
    const k = clamp(from.k * factor, 0.4, 4);
    moveTo({ k, x: x - ((x - from.x) / from.k) * k, y: y - ((y - from.y) / from.k) * k });
    later();
  }

  function drawRubber(from, to) {
    const [x, y] = screen(from);
    const target = hit(to, 28);
    const [tx, ty] = target && target !== from ? screen(target) : to;
    rubber.setAttribute('x1', x); rubber.setAttribute('y1', y);
    rubber.setAttribute('x2', tx); rubber.setAttribute('y2', ty);
    rubber.setAttribute('visibility', 'visible');
    for (const node of scene.nodes.values()) node.glow.setAttribute('visibility', node.key === from || node.key === target ? 'visible' : 'hidden');
  }

  function endRubber() {
    rubber.setAttribute('visibility', 'hidden');
    paint();
  }

  svg.addEventListener('pointerdown', (event) => {
    if (event.button > 0) return;
    const at = where(event);
    fingers.set(event.pointerId, at);
    try { svg.setPointerCapture(event.pointerId); } catch { /* a made-up event has no pointer to hold */ }
    cancelAnimationFrame(running.paint);
    search.blur();
    if (gesture) clearTimeout(gesture.timer);
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()];
      endRubber();
      gesture = { type: 'pinch', d: Math.hypot(a[0] - b[0], a[1] - b[1]), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], from: moving() };
      return;
    }
    if (fingers.size > 2) return;
    const node = hit(at);
    gesture = { type: 'wait', node, at, from: moving() };
    if (node && !linkFrom) {
      const mine = gesture;
      mine.timer = setTimeout(() => {
        if (gesture !== mine || mine.type !== 'wait') return;
        mine.type = 'held';
        navigator.vibrate?.(12);
        scene.nodes.get(node)?.glow.setAttribute('visibility', 'visible');
      }, 450);
    }
  });

  svg.addEventListener('pointermove', (event) => {
    if (!fingers.has(event.pointerId) || !gesture) return;
    const at = where(event);
    fingers.set(event.pointerId, at);
    if (gesture.type === 'pinch') {
      const [a, b] = [...fingers.values()];
      if (!b) return;
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const { from } = gesture;
      const k = clamp(from.k * (Math.hypot(a[0] - b[0], a[1] - b[1]) / (gesture.d || 1)), 0.4, 4);
      // What was under the two fingers stays under them.
      moveTo({ k, x: mid[0] - ((gesture.mid[0] - from.x) / from.k) * k, y: mid[1] - ((gesture.mid[1] - from.y) / from.k) * k });
      later();
      return;
    }
    const moved = gesture.at && Math.hypot(at[0] - gesture.at[0], at[1] - gesture.at[1]) > 8;
    if (gesture.type === 'wait' && moved) {
      clearTimeout(gesture.timer);
      gesture.type = linkFrom && gesture.node === linkFrom ? 'rubber' : 'pan';
    } else if (gesture.type === 'held' && moved) gesture.type = 'rubber';
    if (gesture.type === 'rubber') drawRubber(gesture.node, at);
    if (gesture.type === 'pan') {
      moveTo({ k: gesture.from.k, x: gesture.from.x + at[0] - gesture.at[0], y: gesture.from.y + at[1] - gesture.at[1] });
      later();
    }
  });

  function release(event, cancelled) {
    if (!fingers.delete(event.pointerId) || !gesture) return;
    const at = where(event);
    const done = gesture;
    clearTimeout(done.timer);
    if (done.type === 'pinch') {
      const [rest] = [...fingers.values()];
      gesture = rest ? { type: 'pan', at: rest, from: moving() } : null;
      return;
    }
    gesture = null;
    if (cancelled) { endRubber(); return; }
    if (done.type === 'held') openMenu(done.node);
    if (done.type === 'rubber') {
      endRubber();
      const target = hit(at, 28);
      if (target && target !== done.node) editLine(done.node, target);
    }
    if (done.type !== 'wait') return;
    if (done.node) { pick(done.node, listButton); return; }
    if (linkFrom) return;
    const line = focus && lineNear(at);
    if (line) showPair(focus, line.a === focus ? line.b : line.a);
    else if (focus) clearFocus();
    else if (sheet) closeSheet();
  }

  svg.addEventListener('pointerup', (event) => release(event, false));
  svg.addEventListener('pointercancel', (event) => release(event, true));
  svg.addEventListener('contextmenu', (event) => event.preventDefault());
  svg.addEventListener('wheel', (event) => { event.preventDefault(); zoomAt(where(event), Math.exp(-event.deltaY / 400)); }, { passive: false });

  // ------------------------------------------------------------ size and life

  let away = false; // hidden, e.g. behind another tab
  const watcher = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: hh } = net;
    if (!w || !hh) { away = true; return; }
    if (!away && w === size.w && hh === size.h) return;
    away = false;
    size = { w, h: hh };
    svg.setAttribute('viewBox', `0 0 ${w} ${hh}`);
    // A new width needs a new order; the keyboard only takes height.
    if (layoutWidth && Math.abs(w - layoutWidth) > 24) { places.clear(); cam = { k: 1, x: 0, y: 0 }; }
    refresh();
    ringMix = focus ? 1 : 0;
    paint();
  });
  watcher.observe(net);
  // Widths are measured with the app's font; once it is there, measure again.
  let gone = false;
  Promise.all(['500 12px Inter', '600 11px Inter', '700 13px Inter'].map((font) => document.fonts.load(font))).then(() => {
    if (gone) return;
    for (const node of scene.nodes.values()) node.w = width(nameOf(node.key), '500 12px');
    paint();
  }, () => {});

  function back() {
    if (menu) { closeMenu(); return true; }
    if (linkFrom) { linkFrom = null; refresh(); return true; }
    if (sheet) { closeSheet(); return true; }
    if (query) { closeSearch(); return true; }
    return false;
  }

  refresh();

  return {
    update({ sources: nextSources, state: nextState } = {}) {
      if (nextSources) {
        list = nextSources;
        const next = sign(list);
        if (next !== signature) {
          signature = next;
          model = read(list);
          draft = null;
          if (sheet === 'line' || sheet === 'pair') sheet = focus ? 'term' : null;
          for (const id of off) if (!list.some((each) => each.id === id)) off.delete(id);
        }
      }
      st = tidy(nextState ?? st, model.formOf);
      refresh();
    },
    back,
    destroy() {
      gone = true;
      watcher.disconnect();
      clearTimeout(noticeTimer);
      clearTimeout(leaving);
      clearTimeout(gesture?.timer);
      for (const each of [...Object.values(running), painting]) cancelAnimationFrame(each);
      root.replaceChildren();
    },
  };
}
