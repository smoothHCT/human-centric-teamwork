// The school years: every station complete, every id once, and every typed
// answer worked out again from its own calculation.
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';

const dir = new URL('../../chatbot/school/', import.meta.url);
const only = process.argv.slice(2);
const files = readdirSync(dir).filter((name) => /^[mpebghc]\d+\.js$/.test(name)).map((name) => name.slice(0, -3))
  .filter((name) => !only.length || only.includes(name));
const problems = [];
const ids = new Set();
// the right answer must not be guessable from its length, per subject
const guess = {};
let stations = 0, tasks = 0;
const text = (value, max = 400) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const numbersIn = (value) => (value.match(/\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?/g) ?? [])
  .map((each) => Number(each.replace(/\./g, '').replace(',', '.')));
// A tip may repeat a number of the question, but never gives the result away.
const gives = (tip, task) => numbersIn(tip).some((each) => Math.abs(each - Math.abs(task.number)) < 1e-9
  && !numbersIn(task.q).includes(each));

for (const file of files) {
  const { default: year } = await import(new URL(`${file}.js`, dir));
  const say = (where, what) => problems.push(`${where}: ${what}`);
  const once = (id, pattern) => {
    if (!pattern.test(id ?? '')) say(id, 'unexpected id');
    if (ids.has(id)) say(id, 'id used twice');
    ids.add(id);
  };
  if (year.year !== Number(file.slice(1))) say(file, 'year does not match the file name');
  if (!year.chapters?.length) say(file, 'no chapters');
  for (const chapter of year.chapters ?? []) {
    once(chapter.id, new RegExp(`^${file}-\\d+$`));
    if (!text(chapter.title, 90)) say(chapter.id, 'title');
    if (!['', 'I', 'II/III'].includes(chapter.branch)) say(chapter.id, 'branch');
    const picture = chapter.picture;
    if (picture && !(/^img\/school\/[\w-]+\.jpg$/.test(picture.src) && existsSync(new URL(`../${picture.src}`, dir)) && text(picture.alt, 200) && text(picture.caption, 220))) say(chapter.id, 'picture');
    // at the end every chapter of these subjects has one
    if (process.env.PICTURES === '1' && /^[bghc]/.test(file) && !picture) say(chapter.id, 'picture missing');
    if (!(chapter.stations?.length >= 1 && chapter.stations.length <= 3)) say(chapter.id, '1 to 3 stations');
    for (const station of chapter.stations ?? []) {
      stations++;
      once(station.id, new RegExp(`^${chapter.id}-\\d+$`));
      if (!['warm', 'cheerful', 'calm', 'witty', 'brave'].includes(station.friend)) say(station.id, 'friend');
      for (const key of ['title', 'intro', 'say']) if (!text(station[key], 220)) say(station.id, key);
      if (!(station.explain?.length >= 1 && station.explain.length <= 3 && station.explain.every((each) => text(each, 300)))) say(station.id, 'explain');
      if (!(text(station.example?.q) && station.example.steps?.length && station.example.steps.every((each) => text(each)))) say(station.id, 'example');
      if (!(text(station.recall?.q, 200) && text(station.recall?.a, 120))) say(station.id, 'recall');
      if (!(station.tasks?.length >= 4 && station.tasks.length <= 5)) say(station.id, '4 or 5 tasks');
      let typed = 0;
      let whys = 0;
      for (const task of station.tasks ?? []) {
        tasks++;
        if (!text(task.q, 300) || !text(task.how, 220)) say(station.id, `question or working: ${task.q}`);
        if (task.tips !== undefined) {
          if (!(Array.isArray(task.tips) && task.tips.length === 2 && task.tips.every((each) => text(each, 160)))) say(station.id, `2 tips: ${task.q}`);
          else if (task.number !== undefined && task.tips.some((each) => gives(each, task))) say(station.id, `a tip names the result: ${task.q}`);
        } else if (process.env.TIPS === '1' && /^[mp]/.test(file) && task.number !== undefined) say(station.id, `tips missing: ${task.q}`);
        if (task.why !== undefined) {
          whys++;
          if (!(Array.isArray(task.why) && task.why.length === 3 && task.why.every((each) => text(each?.text, 120) && text(each?.note, 200))
            && new Set(task.why.map((each) => each.text)).size === 3)) say(station.id, `3 reasons with a note each: ${task.q}`);
          else {
            const [right, a, b] = task.why.map((each) => each.text.length);
            const subject = guess[`${file[0]} why`] ??= { all: 0, longest: 0, shortest: 0 };
            subject.all++;
            if (right > a && right > b) subject.longest++;
            if (right < a && right < b) subject.shortest++;
          }
        }
        if (task.number === undefined) {
          if (task.options?.length === 3) {
            const [right, a, b] = task.options.map((each) => each.length);
            const subject = guess[file[0]] ??= { all: 0, longest: 0, shortest: 0 };
            subject.all++;
            if (right > a && right > b) subject.longest++;
            if (right < a && right < b) subject.shortest++;
          }
          if (!(task.options?.length === 3 && new Set(task.options.map((each) => each.replace(/\s/g, ''))).size === 3 && task.options.every((each) => text(each, 120)))) say(station.id, `3 different options: ${task.q}`);
          continue;
        }
        typed++;
        const value = task.number;
        if (!(Number.isFinite(value) && Math.abs(value) < 1e7 && Math.abs(value * 100 - Math.round(value * 100)) < 1e-6)) say(station.id, `number out of range: ${task.q}`);
        if (!/^(Math\.\w+|[\d\s.+\-*/(),])+$/.test(task.calc ?? '')) say(station.id, `calc missing or unexpected: ${task.q}`);
        else {
          const worked = Function(`return (${task.calc})`)();
          if (!(Math.abs(worked - value) < 1e-6)) say(station.id, `${task.calc} = ${worked}, not ${value}: ${task.q}`);
        }
      }
      if (file.startsWith('m') && typed < 2) say(station.id, 'maths needs two typed tasks');
      if (whys > 1) say(station.id, 'one „why“ per station');
      if (process.env.WHY === '1' && /^[mp]/.test(file) && !whys) say(station.id, 'why missing');
    }
  }
}
// only over all years: a single file is too small a sample
if (!only.length) {
  for (const [subject, { all, longest, shortest }] of Object.entries(guess)) {
    const percent = (count) => `${(100 * count / all).toFixed(1)} %`;
    if (longest > 0.38 * all) problems.push(`${subject}: the right option is the longest in ${percent(longest)} (at most 38 %)`);
    if (shortest > 0.45 * all) problems.push(`${subject}: the right option is the shortest in ${percent(shortest)} (at most 45 %)`);
  }
}
for (const line of problems) console.log('FAIL', line);
assert.equal(problems.length, 0, `${problems.length} problems`);
console.log(`all passed: ${files.length} years, ${stations} stations, ${tasks} tasks`);
