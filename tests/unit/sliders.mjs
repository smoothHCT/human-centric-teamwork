// The sliders: every calculation, every guess and goal, and that the stations
// they belong to are there.
import assert from 'node:assert/strict';
import { SCHOOL } from '../../chatbot/school/index.js';
import {
  GRAPHICS, current, discount, euro, graphicFor, growth, lineAt, lineText, number, parabolaAt, parabolaText, stepped, stopping,
} from '../../chatbot/sliders.js';

const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what ?? ''} ${a} ≠ ${b}`);
// Every setting of a slider.
const settings = ({ min, max, step }) => Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => Number((min + i * step).toFixed(4)));
const by = (id) => GRAPHICS.find((each) => each.id === id);
const all = (graphic) => graphic.controls.reduce((list, spec) => list.flatMap((values) => settings(spec).map((value) => ({ ...values, [spec.key]: value }))), [{}]);
const start = (graphic) => Object.fromEntries(graphic.controls.map((each) => [each.key, each.start]));

// ---------------------------------------------------------------- the stations

const stations = Object.entries(SCHOOL).flatMap(([subject, years]) => years.flatMap((year) => year.chapters.flatMap((chapter) => chapter.stations.map((station) => ({ subject, year: year.year, chapter, station })))));
const found = (id) => stations.find((each) => each.station.id === id);
const WHERE = {
  percent: [['math', /Prozent|Zinsen|Proportional/]],
  stopping: [['physics', /Grundgleichung|Bewegungsenergie/], ['physics', /Geschwindigkeit/]],
  growth: [['math', /Wachsen/]],
  line: [['math', /y = mx \+ t/], ['math', /y = mx \+ t/]],
  ohm: [['physics', /Ohm/]],
  parabola: [['math', /Parabel/], ['math', /Parabel/]],
};
assert.equal(GRAPHICS.length, 6);
for (const graphic of GRAPHICS) {
  assert.equal(graphic.stations.length, WHERE[graphic.id].length, graphic.id);
  graphic.stations.forEach((id, i) => {
    const [subject, title] = WHERE[graphic.id][i];
    const own = found(id);
    assert.ok(own, `${graphic.id}: station ${id} is not there`);
    assert.equal(own.subject, subject, id);
    assert.match(own.station.title, title, id);
    assert.equal(graphicFor(id), graphic);
  });
  assert.ok(graphic.controls.length >= 1 && graphic.controls.length <= 2, `${graphic.id}: at most two sliders`);
}
assert.equal(graphicFor('m5-1-1'), null);
assert.equal(graphicFor('papier'), null);

// ------------------------------------------------- sliders, guesses and goals

for (const graphic of GRAPHICS) {
  const { guess, controls, goal } = graphic;
  for (const spec of [...controls, guess]) {
    assert.ok(settings(spec).includes(spec.start), `${graphic.id}: start on a step`);
    near(settings(spec).at(-1), spec.max, `${graphic.id}: the steps end at the end`);
  }
  assert.ok(settings(guess).includes(guess.answer), `${graphic.id}: the right guess can be set`);
  assert.notEqual(guess.start, guess.answer, `${graphic.id}: the guess does not start on the answer`);
  assert.ok(!goal.done(start(graphic)), `${graphic.id}: not already done at the start`);
  const solutions = all(graphic).filter((values) => goal.done(values));
  assert.equal(solutions.length, 1, `${graphic.id}: one setting reaches the goal (${JSON.stringify(solutions)})`);
  // Nothing is drawn longer than its track, and every figure can be said.
  for (const values of all(graphic)) {
    const view = graphic.show(values, guess.start);
    for (const bar of view.bars ?? []) assert.ok(bar.value >= 0 && bar.value <= bar.max + 1e-9, `${graphic.id}: ${bar.label} ${bar.value} > ${bar.max}`);
    if (view.parts) near(view.parts[0].share + view.parts[1].share, 1);
    assert.doesNotMatch(JSON.stringify(view), /NaN|undefined|Infinity/, graphic.id);
  }
}
const solution = (id) => all(by(id)).find((values) => by(id).goal.done(values));
assert.deepEqual(solution('percent'), { price: 80, percent: 25 });
assert.deepEqual(solution('stopping'), { speed: 50 });
assert.deepEqual(solution('growth'), { week: 11, step: 100 });
assert.deepEqual(solution('line'), { m: 2, t: -1 });
assert.deepEqual(solution('ohm'), { volts: 12, ohms: 40 });
assert.deepEqual(solution('parabola'), { d: 1, e: -4 });

// ------------------------------------------------------------ Prozentrechnung

for (const price of settings(by('percent').controls[0])) {
  for (const percent of settings(by('percent').controls[1])) {
    const { saved, pays } = discount(price, percent);
    near(saved + pays, price);
    near(pays, price * (1 - percent / 100));
    near(Number(pays.toFixed(2)), pays, 'at most two places');
  }
}
assert.equal(discount(200, 25).pays, by('percent').guess.answer * 0.75); // 150 € after, as the question says
assert.equal(discount(by('percent').guess.answer, 25).pays, 150);
assert.equal(euro(187.5), '187,50 €');
assert.equal(euro(200), '200 €');

// ---------------------------------------------------------- the driving school

assert.deepEqual(stopping(50), { react: 15, brake: 25, total: 40 });
assert.deepEqual(stopping(100), { react: 30, brake: 100, total: 130 });
assert.deepEqual(stopping(30), { react: 9, brake: 9, total: 18 });
assert.deepEqual(stopping(130), { react: 39, brake: 169, total: 208 });
for (const speed of [30, 40, 50, 60]) near(stopping(2 * speed).brake, 4 * stopping(speed).brake, 'twice as fast, four times the way');
assert.equal(by('stopping').guess.answer, stopping(100).brake);
assert.equal(by('stopping').guess.beside.value, stopping(50).brake);
assert.match(by('stopping').note, /Faustformeln aus der Fahrschule/);
assert.equal(by('stopping').show({ speed: 100 }, null).sum.text, '130 m');

// ------------------------------------------------------- adding and doubling

assert.deepEqual(growth(0, 100), { add: 100, double: 1 });
assert.deepEqual(growth(10, 100), { add: 1100, double: 1024 });
assert.deepEqual(growth(14, 200), { add: 2900, double: 16384 });
let first = 0;
while (growth(first, 100).double <= growth(first, 100).add) first++;
assert.equal(first, by('growth').guess.answer);

// ------------------------------------------------------------- the straight line

near(lineAt(2, -4, by('line').guess.answer), 0, 'the guess is where the line meets the axis');
near(lineAt(2, -1, 0), -1);
near(lineAt(2, -1, 2), 3);
near(lineAt(-0.5, 3, 4), 1);
assert.equal(lineText(2, 1), 'y = 2x + 1');
assert.equal(lineText(-1, 0), 'y = −x');
assert.equal(lineText(1, -4), 'y = x − 4');
assert.equal(lineText(-2.5, -1), 'y = −2,5x − 1');
assert.equal(lineText(0, -3), 'y = −3');
assert.equal(lineText(0, 0), 'y = 0');

// ------------------------------------------------------------------- Ohm

near(current(6, 30), 0.2);
near(current(12, 30), by('ohm').guess.answer);
near(current(12, 40), 0.3);
near(current(24, 10), 2.4);
for (const ohms of settings(by('ohm').controls[1])) near(current(24, ohms), 2 * current(12, ohms));
assert.match(by('ohm').show({ volts: 12, ohms: 40 }, null).lines[0], /= 0,3 A$/);
assert.match(by('ohm').show({ volts: 10, ohms: 30 }, null).lines[0], /≈ 0,333 A$/);
assert.equal(by('ohm').show({ volts: 1, ohms: 200 }, null).bars[0].text, '0,005 A');

// ---------------------------------------------------------------- the parabola

near(parabolaAt(2, -4, by('parabola').guess.answer), -4);
for (let x = -6; x <= 6; x += 0.5) assert.ok(parabolaAt(2, -4, x) >= -4);
near(parabolaAt(1, -4, -1), 0);
near(parabolaAt(1, -4, 3), 0);
assert.equal(parabolaText(2, -4), 'y = (x − 2)² − 4');
assert.equal(parabolaText(-3, 2), 'y = (x + 3)² + 2');
assert.equal(parabolaText(0, 0), 'y = x²');

// ------------------------------------------------------------------- the rest

assert.equal(number(-1.5), '−1,5');
assert.equal(number(0.30000000000000004), '0,3');
const spec = { min: 0, max: 1, step: 0.05 };
assert.equal(stepped(spec, 0.35, 1), 0.4);
assert.equal(stepped(spec, 1, 1), 1);
assert.equal(stepped(spec, 0, -1), 0);
assert.equal(stepped(by('ohm').controls[1], 30, 1), 40);

console.log('sliders: ok');
