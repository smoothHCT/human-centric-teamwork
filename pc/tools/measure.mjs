// How well commands come out of screenshots: renders the scenes, reads them
// with the app's own preparation, recognition and search, and counts.
//   node tools/measure.mjs [folder for the pictures]

import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlaywright } from './playwright.mjs';
import { SCENES, render } from './shots.mjs';

const repo = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const shots = resolve(process.argv[2] ?? join(tmpdir(), 'logbuch-shots'));
const files = await render(shots);

const server = createServer((request, response) => {
  const path = decodeURIComponent(request.url.split('?')[0]);
  if (path === '/') {
    response.setHeader('content-type', 'text/html');
    return response.end('<!doctype html>');
  }
  const file = path.startsWith('/shot/') ? files[path.slice(6)] : resolve(repo, `.${path}`);
  try {
    if (!file?.startsWith(repo) && !path.startsWith('/shot/')) throw new Error('outside');
    const data = readFileSync(file);
    response.setHeader('content-type', ['.js', '.mjs'].includes(extname(file)) ? 'text/javascript' : 'application/octet-stream');
    return response.end(data);
  } catch {
    response.statusCode = 404;
    return response.end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;

const { chromium } = loadPlaywright();
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(base);
const results = await page.evaluate(async ({ names, base, scale, data, psm }) => {
  const modules = `${base}/pc/node_modules`;
  const T = (await import(`${modules}/tesseract.js/dist/tesseract.esm.min.js`)).default;
  const { prepare } = await import(`${base}/pc/src/prep.js`);
  // (read.js imports the phone's modules by relative path, which works here.)
  const { read } = await import(`${base}/pc/src/read.js`);
  const { readText } = await import(`${base}/chatbot/logbook/commands.js`);
  const worker = await T.createWorker('eng', 1, {
    workerPath: `${modules}/tesseract.js/dist/worker.min.js`,
    corePath: `${modules}/tesseract.js-core/tesseract-core-simd-lstm.wasm.js`,
    langPath: `${modules}/@tesseract.js-data/eng/${data}`,
    cacheMethod: 'none', workerBlobURL: false,
  });
  await worker.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '192', tessedit_pageseg_mode: psm });
  const out = [];
  for (const name of names) {
    const blob = await (await fetch(`${base}/shot/${name}`)).blob();
    const started = performance.now();
    const { data: result } = await worker.recognize(await prepare(blob, scale));
    const found = read(result.text);
    out.push({
      name,
      ms: Math.round(performance.now() - started),
      room: found.room,
      names: found.commands.map((each) => each.name),
      lines: found.text.split('\n').flatMap((line) => readText(line).commands.map((each) => each.example)),
      text: found.text,
    });
  }
  return out;
}, { names: SCENES.map((scene) => scene.name), base, scale: Number(process.env.SCALE ?? 2), data: process.env.DATA ?? '4.0.0_best_int', psm: process.env.PSM ?? '3' });
await browser.close();
server.close();

let lines = 0;
let exact = 0;
let names = 0;
let named = 0;
let rooms = 0;
let roomed = 0;
for (const result of results) {
  const scene = SCENES.find((each) => each.name === result.name);
  const missing = scene.commands.filter((command) => !result.lines.includes(command));
  lines += scene.commands.length;
  exact += scene.commands.length - missing.length;
  const wanted = scene.names ?? [...new Set(scene.commands.map((command) => command.split(' ')[0]))];
  const lost = wanted.filter((name) => !result.names.includes(name));
  names += wanted.length;
  named += wanted.length - lost.length;
  if (scene.room) {
    rooms += 1;
    if (result.room === scene.room) roomed += 1;
  }
  console.log(`${result.name}: ${scene.commands.length - missing.length}/${scene.commands.length} Zeilen exakt, ${wanted.length - lost.length}/${wanted.length} Befehle, ${result.ms} ms${scene.room ? `, Raum „${result.room}“` : ''}`);
  for (const command of missing) console.log(`   fehlt:  ${command}`);
  if (lost.length) console.log(`   nicht erkannt: ${lost.join(', ')}`);
  if (process.env.SHOW) console.log(result.text);
}
console.log(`\nGesamt: ${exact}/${lines} Befehlszeilen zeichengenau (${Math.round((100 * exact) / lines)} %), ${named}/${names} Befehlsnamen (${Math.round((100 * named) / names)} %), ${roomed}/${rooms} Räume.`);
