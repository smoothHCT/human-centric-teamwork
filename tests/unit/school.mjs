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
let stations = 0, tasks = 0;
const text = (value, max = 400) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;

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
    if (picture && !(/^img\/school\/[\w-]+\.jpg$/.test(picture.src) && existsSync(new URL(`../../${picture.src}`, dir)) && text(picture.alt, 200) && text(picture.caption, 220))) say(chapter.id, 'picture');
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
      for (const task of station.tasks ?? []) {
        tasks++;
        if (!text(task.q, 300) || !text(task.how, 220)) say(station.id, `question or working: ${task.q}`);
        if (task.number === undefined) {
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
    }
  }
}
for (const line of problems) console.log('FAIL', line);
assert.equal(problems.length, 0, `${problems.length} problems`);
console.log(`all passed: ${files.length} years, ${stations} stations, ${tasks} tasks`);
