import assert from 'node:assert/strict';
import { SCENES, addCards, scenePrompt, usedPhrases, englishReplies } from '../../chatbot/learn.js';
import {
  POINTS, STEPS, ageGroup, cardsFor, currentStep, goalOf, ring, daysThisWeek, doneSentence, enoughToday, exercises, finishUnit, levelFor,
  levelsFor, mark, nextStation, rightOrder, roundCards, scenesFor, shuffled, standing, station, stationLabel, streak, words,
} from '../../chatbot/course.js';

const scene = (id) => SCENES.find((each) => each.id === id);
// January 2027: the 4th is a Monday.
const day = (d, h = 12, m = 0) => new Date(2027, 0, d, h, m);
const learned = (...days) => days.reduce((log, d) => finishUnit(log, { kind: 'review' }, day(d)).log, undefined);

// ------------------------------------------------------------- age groups

assert.equal(ageGroup(undefined), 'adult');
assert.equal(ageGroup(null), 'adult');
assert.equal(ageGroup('kid'), 'kid');
assert.deepEqual(levelsFor('kid'), ['A1']);
assert.deepEqual(levelsFor('teen'), ['A1', 'A2', 'B1']);
assert.equal(levelFor('kid', 'B1'), 'A1');
assert.ok(scenesFor('kid').every((each) => each.level === 'A1') && scenesFor('kid').length === 5);
assert.equal(scenesFor('adult').length, SCENES.length);
assert.equal(nextStation({ done: [], level: 'B1' }, 'kid').level, 'A1');
assert.equal(nextStation({ done: [], level: 'B1' }, 'adult').level, 'B1');
assert.deepEqual(cardsFor([{ en: 'How much is the rent?' }, { en: 'Do you have cake?' }, { en: 'I agree with you.' }], 'kid').map((c) => c.en),
  ['Do you have cake?', 'I agree with you.']);
assert.equal(cardsFor([{ en: 'How much is the rent?' }], 'teen').length, 1);
for (const each of SCENES) assert.ok(scenePrompt(each, 'kid').length <= 600 && scenePrompt(each, 'kid').includes('child'));

// ---------------------------------------------------------- what one can say

for (const each of SCENES) {
  assert.match(goalOf(each.id), /^Ziel: (?!.*Ich kann).+[^.]$/);
  for (const phrase of each.phrases) {
    assert.match(doneSentence('scene', each, { used: [phrase] }), /^Du hast (?!undefined).+\.$/, `${each.id} ${phrase.en}`);
  }
}
assert.equal(doneSentence('scene', scene('cafe'), { used: usedPhrases(scene('cafe'), ['how much is it']) }), 'Du hast nach dem Preis gefragt.');
assert.equal(doneSentence('scene', scene('cafe')), 'Du hast in „Im Café“ auf Englisch geantwortet.');
assert.equal(doneSentence('review', null, { count: 1 }), 'Du hast einen Satz wiederholt.');
assert.equal(doneSentence('review', null, { count: 3 }), 'Du hast 3 Sätze wiederholt.');
assert.equal(englishReplies(['yes please', 'ich weiß nicht', 'thank you']), 2);

// ------------------------------------------------------------------ stations

assert.equal(stationLabel(station({}, 'cafe')), 'neu');
let lessons = { done: [], stations: {} };
const rings = () => STEPS.map((step) => ring(station(lessons, 'cafe'), step)).join();
assert.equal(rings(), 'empty,empty,empty');
assert.equal(currentStep(station(lessons, 'cafe')), 'look');
// Viewing fills nothing.
lessons.stations = mark(lessons, 'cafe', { seen: true });
assert.equal(rings(), 'empty,empty,empty');
assert.equal(stationLabel(station(lessons, 'cafe')), 'neu');
assert.equal(currentStep(station(lessons, 'cafe')), 'practise');
lessons.stations = mark(lessons, 'cafe', { practised: true });
assert.equal(rings(), 'half,half,empty');
assert.equal(stationLabel(station(lessons, 'cafe')), 'geübt');
assert.equal(currentStep(station(lessons, 'cafe')), 'scene');
lessons.stations = mark(lessons, 'cafe', { tried: true, used: ['How much is it?'], aided: [] });
assert.equal(rings(), 'half,half,full');
assert.equal(stationLabel(station(lessons, 'cafe')), 'ausprobiert');
lessons.stations = mark(lessons, 'cafe', { practised: false, tried: false }); // nothing is taken back
assert.deepEqual(station(lessons, 'cafe'), { seen: true, practised: true, tried: true, used: ['How much is it?'], aided: [] });
// Only what was measured counts: an old „done“ says nothing about three answers.
assert.equal(stationLabel(station({ done: ['bus'] }, 'bus')), 'neu');

// ----------------------------------------------------------------- exercises

let seed = 1;
const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
for (let run = 0; run < 40; run++) {
  for (const each of SCENES) {
    for (const group of ['kid', 'teen', 'adult']) {
      const tasks = exercises(each, group, random);
      assert.equal(tasks[0].type, 'look');
      assert.equal(tasks[0].phrases.length, each.phrases.length);
      assert.equal(tasks[1].type, 'match');
      assert.ok(tasks[1].pairs.length <= 4);
      assert.equal(tasks[1].english.length, tasks[1].german.length);
      const shown = new Set(each.phrases.flatMap(({ en }) => words(en)).map((w) => w.toLowerCase()));
      for (const task of tasks.slice(2)) {
        assert.equal(task.type, 'build');
        assert.ok(!task.en.includes('…'));
        const right = words(task.en);
        const extra = task.tiles.length - right.length;
        if (group === 'kid') assert.equal(extra, 0, task.en);
        else assert.ok(extra >= 1 && extra <= 2, `${task.en}: ${task.tiles}`);
        assert.ok(task.tiles.every((w) => shown.has(w.toLowerCase())), 'only words that were shown');
        assert.ok(!rightOrder(task.en, task.tiles.slice(0, right.length)), 'not handed over in order');
        // The right words are all there.
        const left = task.tiles.map((w) => w.toLowerCase());
        for (const word of right) {
          const at = left.indexOf(word.toLowerCase());
          assert.ok(at >= 0, word);
          left.splice(at, 1);
        }
      }
    }
  }
}
assert.ok(rightOrder('Can I have a coffee, please?', ['can', 'I', 'have', 'a', 'coffee', 'please']));
assert.ok(rightOrder('Here you are. Thank you.', ['here', 'you', 'are', 'thank', 'you']));
assert.ok(rightOrder("I'm looking for a jumper.", ['i’m', 'looking', 'for', 'a', 'jumper']));
assert.ok(!rightOrder('Is it far?', ['it', 'is', 'far']));
assert.ok(!rightOrder('Is it far?', ['is', 'it']));
assert.deepEqual(shuffled([1, 2, 3], () => 0), [2, 3, 1]);

const cafe = scene('cafe');
assert.deepEqual(roundCards(cafe, new Set(), []).map((c) => c.en), ['Can I have a coffee, please?', 'Do you have cake?']);
assert.deepEqual(roundCards(cafe, new Set(['How much is it?']), []).map((c) => c.en), ['How much is it?', 'Can I have a coffee, please?']);
const known = addCards([], roundCards(cafe, new Set(), []), day(4));
assert.deepEqual(roundCards(cafe, new Set(), known).map((c) => c.en), ['How much is it?', 'Here you are. Thank you.']);
assert.ok(roundCards(scene('neighbour'), new Set(['My name is …']), []).every((c) => !c.en.includes('…')));

// --------------------------------------------------------------- the streak

// Monday and Wednesday: the free day is bridged and does not count.
assert.equal(streak(learned(4, 6), day(6)), 2);
// Monday and Thursday: two days missed.
assert.equal(streak(learned(4, 7), day(7)), 1);
// Monday, Wednesday, Friday: the second free day comes too soon.
assert.equal(streak(learned(4, 6, 8), day(8)), 1);
assert.equal(learned(4, 6, 8).total, 3);
assert.equal(streak(learned(4, 5, 6), day(6)), 3);
// A week after the first free day there is one again: missed 5th, then missed 12th.
assert.equal(streak(learned(4, 6, 7, 8, 9, 10, 11, 13), day(13)), 8);
// Six days after it there is not.
assert.equal(streak(learned(4, 6, 7, 8, 9, 10, 12), day(12)), 1);
// Several units on a day are one learn day.
assert.equal(learned(4, 4, 4).total, 1);
assert.equal(streak(learned(4, 4, 5), day(5)), 2);

// As it stands on a later day.
const two = learned(4, 5);
assert.equal(streak(two, day(5, 23, 59)), 2);
assert.equal(streak(two, day(6)), 2); // today is still open
assert.equal(streak(two, day(7)), 2); // yesterday would be bridged
assert.equal(streak(two, day(8)), 0);
assert.equal(streak(undefined, day(8)), 0);
assert.equal(two.total, 2);
// Midnight and the turn of month and year are ordinary days.
let log = finishUnit(undefined, { kind: 'review' }, new Date(2026, 11, 31, 23, 59)).log;
log = finishUnit(log, { kind: 'review' }, new Date(2027, 0, 1, 0, 1)).log;
assert.equal(streak(log, new Date(2027, 0, 1)), 2);
// Nor is the night the clocks change.
log = finishUnit(undefined, { kind: 'review' }, new Date(2027, 2, 27, 23, 30)).log;
log = finishUnit(log, { kind: 'review' }, new Date(2027, 2, 28, 23, 30)).log;
log = finishUnit(log, { kind: 'review' }, new Date(2027, 2, 29, 0, 30)).log;
assert.equal(streak(log, new Date(2027, 2, 29)), 3);
// The clock set back: nothing is lost, the total never sinks.
log = finishUnit(learned(10, 11), { kind: 'review' }, day(5)).log;
assert.equal(log.total, 3);
assert.equal(streak(log, day(11)), 2);
// The total outlives the days that are kept.
const month = learned(...Array.from({ length: 25 }, (_, i) => i + 1));
assert.equal(month.total, 25);
assert.equal(streak(month, day(25)), 25);
assert.equal(month.days.length, 14);

// This week, from Monday.
assert.equal(daysThisWeek(learned(2, 3, 4, 6), day(6)), 2);
assert.equal(daysThisWeek(learned(4, 10), day(10)), 2);
assert.equal(daysThisWeek(learned(4, 10), day(11)), 0);

assert.deepEqual(standing(undefined, 'adult', day(4)), []);
assert.deepEqual(standing(two, 'adult', day(5)), ['Serie: 2 Tage', 'Lerntage gesamt: 2', 'Punkte: 20']);
assert.deepEqual(standing(two, 'teen', day(12)), ['Schön, dass du da bist.', 'Lerntage gesamt: 2', 'Punkte: 20']);
assert.deepEqual(standing(two, 'kid', day(5)), ['Lerntage diese Woche: 2', 'Punkte: 20']);
assert.deepEqual(standing(undefined, 'kid', day(4)), ['Lerntage diese Woche: 0']);

// --------------------------------------------------------------- points, rest

assert.deepEqual(POINTS, { round: 10, scene: 20, review: 10, physics: 10, math: 10, english: 10, chemistry: 10, biology: 10, geography: 10, history: 10, recall: 10 });
let result = finishUnit(undefined, { kind: 'round', scene: 'cafe' }, day(4));
assert.equal(result.points, 10);
result = finishUnit(result.log, { kind: 'round', scene: 'cafe' }, day(4, 20));
assert.equal(result.points, 0); // once a day
result = finishUnit(result.log, { kind: 'scene', scene: 'cafe' }, day(4));
assert.equal(result.points, 20);
result = finishUnit(result.log, { kind: 'scene', scene: 'cafe' }, day(4));
assert.equal(result.points, 0);
result = finishUnit(result.log, { kind: 'round', scene: 'bus' }, day(4));
assert.equal(result.points, 10);
result = finishUnit(result.log, { kind: 'review' }, day(4));
assert.equal(result.points, 10);
result = finishUnit(result.log, { kind: 'review' }, day(4));
assert.equal(result.points, 0);
assert.equal(result.log.points, 50);
assert.equal(finishUnit(result.log, { kind: 'review' }, day(5)).points, 10);

log = undefined;
for (const [units, kid, teen, adult] of [[1, false, false, false], [2, true, false, false], [3, true, true, false], [4, true, true, true]]) {
  log = finishUnit(log, { kind: 'review' }, day(4)).log;
  assert.deepEqual([enoughToday(log, 'kid', day(4)), enoughToday(log, 'teen', day(4)), enoughToday(log, 'adult', day(4))],
    [kid, teen, adult], `after ${units}`);
}
assert.equal(enoughToday(log, 'kid', day(5)), false);
assert.equal(finishUnit(log, { kind: 'review' }, day(4)).log.today.units, 5); // never a lock

console.log('course: age groups, stations, exercises, streak and points – ok');
