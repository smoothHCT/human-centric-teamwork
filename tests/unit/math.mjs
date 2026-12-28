// The maths chapter: every solution worked out again, independently, and what
// each age group gets.
import assert from 'node:assert/strict';
import { MATHS } from '../../chatbot/math.js';
import { stationsFor } from '../../chatbot/subject.js';

const [fold, wheat, guess, ponds] = MATHS.stations;
const number = (station, part) => station.tasks.find((task) => task.q.includes(part)).number;
const halvings = (n) => Math.ceil(Math.log2(n));

assert.equal(number(fold, 'Fünfmal'), 2 ** 5);
assert.equal(number(fold, '1.000 Lagen'), halvings(1001));
assert.equal(number(wheat, '1, 2 und 4'), 1 + 2 + 4);
assert.equal(number(wheat, 'ersten 8'), 2 ** 8 - 1);
assert.equal(number(guess, '1 bis 8'), halvings(8));
assert.equal(number(guess, '1 bis 32'), halvings(32));
assert.equal(number(guess, '1.000'), halvings(1000));
assert.equal(number(ponds, 'hat A'), 10 + 2);
assert.equal(number(ponds, 'Tag 30'), 29);
assert.equal(guess.answer, `${halvings(16)} Fragen.`);
assert.equal(wheat.answer, `${2 ** 7} Körner.`);

// what the longer texts claim
assert.ok(Math.abs(2 ** 42 * 0.1e-6 - 440_000) < 1_000); // km, folded 42 times
const tonnes = 2 ** 64 * 40e-9;
assert.ok(Math.abs(tonnes - 740e9) < 5e9 && tonnes / 800e6 > 850 && tonnes / 800e6 < 950);
assert.equal((100 * 1.1 ** 7).toFixed(2), '194.87');
assert.equal((100 * 1.1 ** 8).toFixed(2), '214.36');
assert.ok(Math.log(2) / Math.log(1.12) > 6 && Math.log(2) / Math.log(1.12) < 6.5);
const a = [1, 2, 3, 4, 5, 6].map((day) => 2 * day);
const b = [1, 2, 3, 4, 5, 6].map((day) => 2 ** (day - 1));
assert.deepEqual([a, b], [[2, 4, 6, 8, 10, 12], [1, 2, 4, 8, 16, 32]]);

// every task can be answered, and says how it is worked out
for (const task of MATHS.stations.flatMap((station) => station.tasks)) {
  assert.ok(task.how, task.q);
  if (task.number !== undefined) assert.ok(Number.isInteger(task.number) && task.number < 10 ** 7, task.q);
  else assert.equal(new Set(task.options).size, 3, task.q);
}

// ages: a child gets fewer words, an adult the most; the right guess is offered
const words = (group) => stationsFor(MATHS, group).map((station) => station.explain.length + station.tasks.length);
assert.ok(words('kid').every((n, i) => n < words('teen')[i] && words('teen')[i] < words('adult')[i]));
assert.equal(stationsFor(MATHS, 'kid')[3].aside, null);
for (const station of MATHS.stations) assert.ok(station.guesses.some((each) => station.answer.startsWith(each)), station.id);

console.log('all passed');
