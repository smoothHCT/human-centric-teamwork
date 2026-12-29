// Things to try out in a few school stations, before their tasks: first a
// guess, then at most two sliders with a picture, then „set it so that …“.
// Everything is worked out here; nothing asks the model. Which stations have
// one is written at each picture.

import { button, make } from './course-ui.js';

// ------------------------------------------------------------- the reckoning

// German numbers, with a real minus sign.
export const number = (value, digits = 2) => value.toLocaleString('de-DE', { maximumFractionDigits: digits }).replace('-', '−');
export const euro = (value) => (Number.isInteger(value) ? `${number(value)} €`
  : `${value.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`);

export function discount(price, percent) {
  const saved = (price * percent) / 100;
  return { saved, pays: (price * (100 - percent)) / 100 };
}

// The rules of thumb of a driving school, speed in km/h, ways in metres. They
// are not exact physics, and the screen says so.
export function stopping(speed) {
  const react = (speed / 10) * 3;
  const brake = (speed / 10) * (speed / 10);
  return { react, brake, total: react + brake };
}

// A gets the same on top every week, B doubles.
export const growth = (weeks, step) => ({ add: 100 + step * weeks, double: 2 ** weeks });

export const lineAt = (m, t, x) => m * x + t;
export const current = (volts, ohms) => volts / ohms;
export const parabolaAt = (d, e, x) => (x - d) * (x - d) + e;

const near = (a, b) => Math.abs(a - b) < 1e-9;
// „+ 2“, „− 4“, or nothing.
const plus = (value) => (value ? ` ${value < 0 ? '−' : '+'} ${number(Math.abs(value))}` : '');

export function lineText(m, t) {
  if (!m) return `y = ${number(t)}`;
  const factor = m === 1 ? '' : m === -1 ? '−' : number(m);
  return `y = ${factor}x${plus(t)}`;
}
export const parabolaText = (d, e) => `y = ${d ? `(x ${d < 0 ? '+' : '−'} ${number(Math.abs(d))})²` : 'x²'}${plus(e)}`;

const weeks = (value) => `Woche ${value}`;
const metres = (value) => `${number(value)} m`;
const amps = (value) => `${number(value, 3)} A`;
// „=“ where the shown figure is exact, „≈“ where it is rounded.
const equals = (value, digits) => (near(Number(value.toFixed(digits)), value) ? '=' : '≈');

// ------------------------------------------------------------- the pictures

// guess: the question before; answer is what is right. controls: at most two.
// show(values, guess): what is drawn and said for these values. goal.done: is
// it set as asked. values at the start are those of the guess, never the goal.
export const GRAPHICS = [
  {
    id: 'percent',
    title: 'Prozentbalken',
    stations: ['m7-8-1'],
    guess: { ask: 'Ein Rad kostet nach 25 % Rabatt noch 150 €. Was hat es vorher gekostet?', min: 100, max: 300, step: 2.5, start: 150, answer: 200, format: euro },
    controls: [
      { key: 'price', label: 'Alter Preis', min: 20, max: 300, step: 5, start: 200, format: euro },
      { key: 'percent', label: 'Rabatt', min: 0, max: 90, step: 5, start: 25, format: (v) => `${v} %` },
    ],
    show({ price, percent }, guess) {
      const { saved, pays } = discount(price, percent);
      return {
        whole: `Alter Preis: ${euro(price)} = 100 %`,
        parts: [
          { share: (100 - percent) / 100, label: `Du zahlst ${100 - percent} %`, text: euro(pays) },
          { share: percent / 100, label: `Rabatt ${percent} %`, text: euro(saved), soft: true },
        ],
        said: guess === null ? '' : `Geschätzt hattest du ${euro(guess)}. Vorher waren es 200 €.`,
      };
    },
    take: 'Die Prozente zählen immer vom alten Preis: Der ist das Ganze, also 100 %.',
    goal: { text: 'Stell ein, dass ein Rad mit 25 % Rabatt genau 60 € kostet.', done: ({ price, percent }) => percent === 25 && near(discount(price, percent).pays, 60) },
  },
  {
    id: 'stopping',
    title: 'Anhalteweg',
    stations: ['p10-1-2', 'p7-1-1'],
    guess: {
      ask: 'Bei 50 km/h braucht ein Auto etwa 25 m zum Bremsen. Und bei 100 km/h?', min: 0, max: 180, step: 5, start: 25, answer: 100, format: metres,
      beside: { label: '50 km/h', value: 25, max: 180 },
    },
    controls: [{ key: 'speed', label: 'Tempo', min: 30, max: 130, step: 10, start: 100, format: (v) => `${v} km/h` }],
    show({ speed }, guess) {
      const { react, brake, total } = stopping(speed);
      return {
        bars: [
          { label: 'Reaktionsweg', value: react, max: 180, text: metres(react), soft: true },
          { label: 'Bremsweg', value: brake, max: 180, text: metres(brake), mark: guess },
        ],
        axis: ['0', '45', '90', '135', '180 m'],
        sum: { label: 'Anhalteweg, beides zusammen', text: metres(total) },
        said: guess === null ? '' : `Gestrichelt: dein geschätzter Bremsweg bei 100 km/h, ${metres(guess)}.`,
      };
    },
    take: 'Doppelt so schnell heißt: viermal so langer Bremsweg.',
    goal: { text: 'Stell ein, dass der ganze Anhalteweg 40 m lang ist.', done: ({ speed }) => near(stopping(speed).total, 40) },
    note: 'Faustformeln aus der Fahrschule, keine genaue Physik: Reaktionsweg = Tempo : 10 · 3, Bremsweg = Tempo : 10 · Tempo : 10. Trockene Straße; bei Nässe ist der Weg länger.',
  },
  {
    id: 'growth',
    title: 'Dazu oder verdoppeln',
    stations: ['m10-6-1'],
    guess: { ask: 'A: 100 € und jede Woche 100 € dazu. B: 1 € und jede Woche verdoppelt. In welcher Woche hat B zum ersten Mal mehr?', min: 1, max: 30, step: 1, start: 5, answer: 11, format: weeks },
    controls: [
      { key: 'week', label: 'Wochen', min: 0, max: 14, step: 1, start: 5, format: String },
      { key: 'step', label: 'A bekommt je Woche dazu', min: 10, max: 200, step: 10, start: 100, format: euro },
    ],
    show({ week, step }, guess) {
      const { add, double } = growth(week, step);
      const max = Math.max(add, double);
      return {
        bars: [
          { label: 'A: immer dazu', value: add, max, text: euro(add), soft: true },
          { label: 'B: verdoppeln', value: double, max, text: euro(double) },
        ],
        said: guess === null ? '' : `Geschätzt hattest du ${weeks(guess)}. Schieb die Wochen und sieh nach.`,
      };
    },
    take: 'Dazulegen wächst jede Woche um gleich viel. Verdoppeln wächst jede Woche um mehr.',
    goal: {
      text: 'Lass A bei 100 € je Woche. Stell die Woche ein, in der B zum ersten Mal mehr hat.',
      done: ({ week, step }) => step === 100 && week > 0 && growth(week, step).double > growth(week, step).add && growth(week - 1, step).double <= growth(week - 1, step).add,
    },
  },
  {
    id: 'line',
    title: 'y = m · x + t',
    stations: ['m8-9-2', 'm9-8-1'],
    guess: { ask: 'Die Gerade y = 2x − 4: Bei welchem x schneidet sie die x-Achse?', min: -6, max: 6, step: 0.5, start: 0, answer: 2, format: (v) => `x = ${number(v)}` },
    controls: [
      { key: 'm', label: 'Steigung m', min: -3, max: 3, step: 0.5, start: 2, format: number },
      { key: 't', label: 'y-Achsenabschnitt t', min: -5, max: 5, step: 1, start: -4, format: number },
    ],
    show({ m, t }, guess) {
      const way = m ? `1 nach rechts, ${number(Math.abs(m))} nach ${m > 0 ? 'oben' : 'unten'}` : 'die Gerade ist waagrecht';
      return {
        plot: {
          curve: (x) => lineAt(m, t, x),
          dots: [[0, t]],
          goals: [[0, -1], [2, 3]],
          mark: guess,
          alt: `Gerade ${lineText(m, t)} im Koordinatensystem. Sie schneidet die y-Achse bei ${number(t)}.`,
        },
        head: lineText(m, t),
        lines: [`m: ${way}. t: Schnitt mit der y-Achse bei (0 | ${number(t)}).`],
        said: guess === null ? '' : `Geschätzt hattest du x = ${number(guess)}. y = 2x − 4 schneidet bei x = 2.`,
      };
    },
    take: 'm sagt, wie steil die Gerade ist, t schiebt sie nach oben oder unten.',
    goal: { text: 'Stell ein, dass die Gerade durch P(0 | −1) und Q(2 | 3) geht.', done: ({ m, t }) => near(lineAt(m, t, 0), -1) && near(lineAt(m, t, 2), 3) },
  },
  {
    id: 'ohm',
    title: 'Ohm’sches Gesetz',
    stations: ['p9-5-2'],
    guess: { ask: 'Durch einen Widerstand fließen bei 6 V genau 0,2 A. Wie viel sind es bei 12 V?', min: 0, max: 1, step: 0.05, start: 0.2, answer: 0.4, format: amps },
    controls: [
      { key: 'volts', label: 'Spannung U', min: 0, max: 24, step: 1, start: 12, format: (v) => `${v} V` },
      { key: 'ohms', label: 'Widerstand R', min: 10, max: 200, step: 10, start: 30, format: (v) => `${v} Ω` },
    ],
    show({ volts, ohms }, guess) {
      const amount = current(volts, ohms);
      return {
        bars: [{ label: 'Stromstärke I', value: amount, max: 2.4, text: `${equals(amount, 3) === '≈' ? '≈ ' : ''}${amps(amount)}`, mark: guess }],
        axis: ['0', '0,6', '1,2', '1,8', '2,4 A'],
        lines: [`I = U : R = ${volts} V : ${ohms} Ω ${equals(amount, 3)} ${amps(amount)}`],
        said: guess === null ? '' : `Gestrichelt: deine Schätzung bei 12 V und 30 Ω, ${amps(guess)}.`,
      };
    },
    take: 'Bei gleichem Widerstand: doppelte Spannung, doppelter Strom.',
    goal: { text: 'Stell ein, dass bei 12 V genau 0,3 A fließen.', done: ({ volts, ohms }) => volts === 12 && near(current(volts, ohms), 0.3) },
    note: 'Gilt, solange der Widerstand gleich warm bleibt. Nur hier rechnen, nichts an der Steckdose ausprobieren.',
  },
  {
    id: 'parabola',
    title: 'Parabel',
    stations: ['m9-10-1', 'm10-8-1'],
    guess: { ask: 'y = (x − 2)² − 4: Bei welchem x liegt der tiefste Punkt?', min: -5, max: 5, step: 1, start: 0, answer: 2, format: (v) => `x = ${number(v)}` },
    controls: [
      { key: 'd', label: 'Scheitel nach rechts: d', min: -4, max: 4, step: 1, start: 2, format: number },
      { key: 'e', label: 'Scheitel nach oben: e', min: -5, max: 4, step: 1, start: -4, format: number },
    ],
    show({ d, e }, guess) {
      return {
        plot: {
          curve: (x) => parabolaAt(d, e, x),
          dots: [[d, e]],
          goals: [[-1, 0], [3, 0]],
          mark: guess,
          alt: `Parabel ${parabolaText(d, e)} mit dem Scheitel bei x = ${number(d)}, y = ${number(e)}.`,
        },
        head: parabolaText(d, e),
        lines: [`Scheitel S(${number(d)} | ${number(e)})`],
        said: guess === null ? '' : `Geschätzt hattest du x = ${number(guess)}. Bei y = (x − 2)² − 4 ist es x = 2.`,
      };
    },
    take: 'In der Klammer steht das Vorzeichen andersherum: (x − 2)² hat den Scheitel bei x = 2.',
    goal: {
      text: 'Stell ein, dass die Parabel die x\u2011Achse bei −1 und bei 3 schneidet.',
      done: ({ d, e }) => near(parabolaAt(d, e, -1), 0) && near(parabolaAt(d, e, 3), 0),
    },
  },
];

export const graphicFor = (station) => GRAPHICS.find((each) => each.stations.includes(station)) ?? null;

// The next value of a slider, on its steps and inside its ends.
export function stepped({ min, max, step }, value, by = 0) {
  const at = Math.round((value - min) / step) + by;
  return Math.min(max, Math.max(min, Number((min + at * step).toFixed(4))));
}

// --------------------------------------------------------------- the screens

const together = (text) => text.replace(/(\d) (?=(?:km\/h|m|€|%|V|A|Ω)(?![\p{L}]))/gu, '$1\u00a0').replaceAll(' | ', '\u00a0|\u00a0');

// A slider with − and + beside it; its value stands above it in words.
function control(spec, label, onChange) {
  let value = spec.start;
  const shown = make('output', { textContent: spec.format(value) });
  const range = make('input', { type: 'range', min: String(spec.min), max: String(spec.max), step: String(spec.step), ariaLabel: label });
  range.value = String(value);
  range.setAttribute('aria-valuetext', spec.format(value));
  const set = (next) => {
    value = stepped(spec, next);
    range.value = String(value);
    range.setAttribute('aria-valuetext', spec.format(value));
    shown.textContent = spec.format(value);
    onChange(value);
  };
  range.addEventListener('input', () => set(Number(range.value)));
  const nudge = (sign, by) => {
    const each = button(sign, () => set(stepped(spec, value, by)), 'nudge');
    each.setAttribute('aria-label', `${label} ${by < 0 ? 'kleiner' : 'größer'}`);
    return each;
  };
  return make('div', { className: 'slide-control' },
    make('div', { className: 'slide-name' }, make('span', { textContent: label }), shown),
    make('div', { className: 'slide-row' }, nudge('−', -1), range, nudge('+', 1)));
}

// A bar grows by scaling, so nothing else moves.
function lane({ label, soft }) {
  const fill = make('i', { className: soft ? 'soft' : '' });
  const mark = make('u', { hidden: true, ariaHidden: 'true' });
  const text = make('b');
  const track = make('div', { className: 'lane', ariaHidden: 'true' }, fill, make('span', {}, mark));
  const element = make('div', {}, make('div', { className: 'lane-name' }, make('span', { textContent: label }), text), track);
  const set = (bar) => {
    text.textContent = bar.text ?? '';
    fill.style.transform = `scaleX(${Math.min(1, bar.value / bar.max)})`;
    mark.hidden = bar.mark === undefined || bar.mark === null;
    // (The holder of the mark is as wide as the track.)
    if (!mark.hidden) mark.parentElement.style.transform = `translateX(${Math.min(1, bar.mark / bar.max) * 100}%)`;
  };
  return { element, set };
}

const SVG = 'http://www.w3.org/2000/svg';
const shape = (tag, attributes) => {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
};

// A coordinate system from −6 to 6, one unit 20 wide.
function plane() {
  const at = (x, y) => [x * 20, -y * 20];
  const svg = shape('svg', { viewBox: '-126 -126 252 252', class: 'plane', role: 'img' });
  for (let i = -6; i <= 6; i++) {
    svg.append(shape('path', { d: `M${i * 20} -120V120M-120 ${i * 20}H120`, class: i ? 'grid' : 'axis' }));
  }
  for (const i of [-4, -2, 2, 4]) {
    const along = shape('text', { x: i * 20, y: 12, class: 'along' });
    const up = shape('text', { x: -5, y: -i * 20 + 3.5, class: 'up' });
    along.textContent = up.textContent = number(i);
    svg.append(along, up);
  }
  for (const [name, x, y] of [['x', 118, -6], ['y', 8, -114]]) {
    const each = shape('text', { x, y, class: 'name' });
    each.textContent = name;
    svg.append(each);
  }
  const guess = shape('path', { class: 'guess' });
  const curve = shape('path', { class: 'curve' });
  const marks = shape('g', {});
  svg.append(guess, curve, marks);
  const set = (plot) => {
    svg.setAttribute('aria-label', plot.alt);
    // Far outside the frame is cut off by the frame itself.
    const points = Array.from({ length: 97 }, (_, i) => -6 + i / 8).map((x) => at(x, Math.max(-12, Math.min(12, plot.curve(x)))));
    curve.setAttribute('d', `M${points.map((each) => each.join(' ')).join('L')}`);
    guess.setAttribute('d', plot.mark === null || plot.mark === undefined ? '' : `M${plot.mark * 20} -120V120`);
    const dot = ([x, y], className) => {
      const [cx, cy] = at(x, y);
      return shape('circle', { cx, cy, r: className === 'goal-dot' ? 6 : 4.5, class: className });
    };
    marks.replaceChildren(...plot.goals.map((each) => dot(each, 'goal-dot')), ...plot.dots.map((each) => dot(each, 'dot')));
  };
  return { element: svg, set };
}

// Before trying: one guess. value() is null as long as nothing was moved.
export function guessView(graphic) {
  const { guess } = graphic;
  let value = null;
  const beside = guess.beside ? lane(guess.beside) : null;
  beside?.set({ ...guess.beside, text: guess.format(guess.beside.value) });
  const slider = control(guess, 'Deine Schätzung', (next) => { value = next; });
  return {
    nodes: [
      make('h3', { textContent: together(guess.ask) }),
      make('p', { className: 'small', textContent: 'Schätz zuerst. Du darfst danebenliegen.' }),
      ...(beside ? [beside.element] : []),
      slider,
    ],
    value: () => value,
  };
}

export function trialView(graphic, guess = null) {
  const values = Object.fromEntries(graphic.controls.map((each) => [each.key, each.start]));
  const first = graphic.show(values, guess);
  const bars = (first.bars ?? []).map(lane);
  const board = first.plot ? plane() : null;
  const split = first.parts ? make('div', { className: 'split', ariaHidden: 'true' }, ...first.parts.map((each) => make('i', { className: each.soft ? 'soft' : '' }))) : null;
  const whole = first.whole ? make('p', { className: 'whole' }) : null;
  const legend = first.parts ? make('div', { className: 'legend' }) : null;
  const head = first.head ? make('p', { className: 'formula' }) : null;
  const lines = first.lines ? make('p', { className: 'small' }) : null;
  const sum = first.sum ? make('b') : null;
  const status = make('span', { role: 'status' });

  const draw = () => {
    const now = graphic.show(values, guess);
    bars.forEach((each, i) => each.set(now.bars[i]));
    board?.set(now.plot);
    if (head) head.textContent = now.head;
    if (lines) lines.textContent = now.lines.join(' ');
    if (sum) sum.textContent = now.sum.text;
    if (split) {
      whole.textContent = now.whole;
      // The first part from the left, the rest of the whole behind it.
      split.firstChild.style.transform = `scaleX(${now.parts[0].share})`;
      split.lastChild.style.transform = `scaleX(${now.parts[1].share})`;
      legend.replaceChildren(...now.parts.map((each) => make('div', { className: each.soft ? 'soft' : '' },
        make('span', { textContent: each.label }), make('b', { textContent: each.text }))));
    }
    const done = graphic.goal.done(values);
    status.textContent = done ? '✓ Geschafft, so passt es.' : '';
  };

  const controls = graphic.controls.map((spec) => control(spec, spec.label, (value) => { values[spec.key] = value; draw(); }));
  draw();
  return [
    make('h3', { textContent: graphic.title }),
    make('div', { className: 'goal-box' }, make('p', { textContent: together(graphic.goal.text) }), status),
    // A graph stands over its sliders: on a small phone both stay in sight.
    ...(head ? [head] : []),
    ...(board ? [board.element] : []),
    ...controls,
    ...(split ? [whole, split, legend] : []),
    ...bars.map((each) => each.element),
    ...(first.axis ? [make('div', { className: 'scale', ariaHidden: 'true' }, ...first.axis.map((textContent) => make('span', { textContent })))] : []),
    ...(sum ? [make('div', { className: 'lane-name sum' }, make('span', { textContent: first.sum.label }), sum)] : []),
    ...(lines ? [lines] : []),
    ...(first.said ? [make('p', { className: 'small said', textContent: together(first.said) })] : []),
    make('p', { className: 'take', textContent: graphic.take }),
    ...(graphic.note ? [make('p', { className: 'fine', textContent: graphic.note })] : []),
  ];
}
