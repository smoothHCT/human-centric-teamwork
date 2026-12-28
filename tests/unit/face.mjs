import { faceFor, createFace } from '../../chatbot/face.js';
let failed = 0, passed = 0;
const check = (name, ok, extra) => { ok ? passed++ : (failed++, console.log('FAIL', name, extra ?? '')); };
for (const [text, want] of [
  ['Haha, das ist gut!', 'laugh'], ['Das tut mir leid.', 'tender'], ['Wow, wirklich.', 'surprise'],
  ['Worum geht es denn?', 'question'], ['Gern, ich helfe dir.', 'smile'], ['Das ist super!', 'smile'],
  ['Der Zug fährt um acht.', null], ['Leider nein. ', 'tender'], ['Ein Schwert liegt da.', null],
]) check(text, faceFor(text) === want, faceFor(text));
const dt = 1 / 60;
let seed = 3; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const face = createFace(random);
let t = 0; const run = (seconds, voice) => { const seen = []; for (let i = 0; i < seconds * 60; i++) { t += dt; seen.push(face.step(t, dt, { state: 'speaking', loud: 0, open: 0, ...voice(i) })); } return seen; };
face.express('question', 2);
let seen = run(1, () => ({ loud: 0.2, open: 0.5 }));
check('a question lifts the eyes and tilts the head', seen.at(-1).eyeScale > 0.08 && Math.abs(seen.at(-1).roll) > 0.06, seen.at(-1));
seen = run(2.5, () => ({ loud: 0.2, open: 0.5 }));
check('and it passes', Math.abs(seen.at(-1).eyeScale) < 0.02, seen.at(-1));
seen = run(1, (i) => ({ loud: i === 5 ? 0.9 : 0.2, open: 0.5 }));
check('a stressed word dips the head', Math.max(...seen.map((s) => s.pitch)) > 0.06);
seen = run(0.6, () => ({ loud: 0, open: 0 }));
check('one blink in a pause', seen.filter((s) => s.blink).length === 1, seen.filter((s) => s.blink).length);
seen = run(20, () => ({ loud: 0.2, open: 0.5 }));
const moved = seen.filter((s) => Math.hypot(s.gazeX, s.gazeY) > 2).length / seen.length;
check('the look wanders but mostly rests on you', moved > 0.03 && moved < 0.5 && seen.every((s) => Math.abs(s.gazeX) <= 7), moved);
face.express('laugh', 3); face.quiet(); seen = run(1, () => ({}));
check('quiet forgets what was to come', seen.at(-1).smile < 0.02);
console.log(failed ? `${failed} FAILED` : `all ${passed} passed`);
