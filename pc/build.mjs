// Builds the program: the page into web/ (which the program carries inside it),
// then dist/Logbuch.exe for Windows, a Linux build for the tests, and a zip to
// hand on. Needs: npm install, and Go.
//   node build.mjs

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const at = (...parts) => join(here, ...parts);
const modules = (...parts) => at('node_modules', ...parts);
const read = (path) => readFileSync(path, 'utf8').trim();
const go = [process.env.GO, '/usr/local/go/bin/go', 'go'].find((each) => each && (each === 'go' || existsSync(each)));

// ------------------------------------------------------------------ the page

for (const name of readdirSync(at('web'))) if (name !== '.keep') rmSync(at('web', name), { recursive: true, force: true });
mkdirSync(at('web', 'ocr'), { recursive: true });
mkdirSync(at('dist'), { recursive: true });

for (const name of ['app.js', 'licht.js']) {
  await require('esbuild').build({ entryPoints: [at('src', name)], outfile: at('web', name), bundle: true, format: 'iife', target: 'chrome109', charset: 'utf8', logLevel: 'warning' });
}
for (const name of ['index.html', 'icon.svg']) copyFileSync(at('src', name), at('web', name));

// The style sheet: the phone app's own (colours, type, the still light, the
// Logbuch), then what a wide screen needs. Where the phone's look of a block is
// wanted on an element of this page, its rule is given that selector as well;
// a rule that is gone or renamed stops the build.
const app = (...parts) => readFileSync(at('..', 'chatbot', ...parts), 'utf8');
const also = (css, selector, more) => {
  if (!css.includes(`\n${selector} {`)) throw new Error(`style rule not found: ${selector}`);
  return css.replace(`\n${selector} {`, `\n${selector}, ${more} {`);
};
const section = (css, from, to) => {
  const start = css.indexOf(from);
  const end = css.indexOf(to, start);
  if (start < 0 || end < 0) throw new Error(`style section not found: ${from}`);
  return css.slice(start, end);
};
let theme = app('theme.css').replaceAll('url("fonts/', 'url("');
theme = also(theme, '.ui-card', '.card');
theme = also(theme, '.ui-rim::before', '.card.empty::before');
let logbook = app('logbook', 'logbook.css');
logbook = also(logbook, '.lb.tr .tr-card', '.lb.tr .card');
logbook = also(logbook, '.lb.tr .tr-primary', '.lb.tr button.primary');
logbook = also(logbook, '.lb.tr .tr-primary.lb-destroy', '.lb.tr button.primary.destroy');
logbook = also(logbook, '.lb.tr .tr-field', '.lb.tr input:not([type="checkbox"]):not([type="file"]), .lb.tr textarea');
logbook = also(logbook, '.lb.tr .lb-example', '.lb.tr .example');
logbook = also(logbook, '.lb-command code', '.lb .commands summary code');
const light = section(app('style.css'), '#light {', '\nmain {');
writeFileSync(at('web', 'app.css'), [theme, light, logbook, readFileSync(at('src', 'app.css'), 'utf8')].join('\n'));
for (const name of ['inter.woff2', 'bricolage.woff2']) copyFileSync(at('..', 'chatbot', 'fonts', name), at('web', name));
for (const [from, to] of [
  [['tesseract.js', 'dist', 'tesseract.min.js'], 'tesseract.min.js'],
  [['tesseract.js', 'dist', 'worker.min.js'], 'worker.min.js'],
  // (The variant every PC of the last ten years can run.)
  [['tesseract.js-core', 'tesseract-core-simd-lstm.wasm.js'], 'tesseract-core-simd-lstm.wasm.js'],
  [['@tesseract.js-data', 'eng', '4.0.0_best_int', 'eng.traineddata.gz'], 'eng.traineddata.gz'],
]) copyFileSync(modules(...from), at('web', 'ocr', to));

// ------------------------------------------------------------------ licences

const BSD_LEPTONICA = `Copyright (C) 2001-2020 Leptonica. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:
1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL ANY CONTRIBUTORS BE LIABLE FOR ANY DIRECT,
INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, ARISING IN ANY WAY OUT OF THE USE OF
THIS SOFTWARE.`;

const goRoot = execFileSync(go, ['env', 'GOROOT'], { encoding: 'utf8' }).trim();
const parts = [
  ['tesseract.js (Apache-2.0)', read(modules('tesseract.js', 'LICENSE.md'))],
  ['tesseract.js-core: Tesseract OCR (Apache-2.0)', read(modules('tesseract.js-core', 'LICENSE'))],
  ['Leptonica, im Kern enthalten; dazu die Bildbibliotheken, die es mitbringt (zlib, libpng, libjpeg der Independent JPEG Group u. a.)', BSD_LEPTONICA],
  ['Englische Sprachdaten eng.traineddata (tessdata, Apache-2.0)', 'Copyright Google Inc. und die Tesseract-Autoren. Lizenz: Apache License 2.0, Wortlaut wie oben.'],
  ['Im Texterkennungs-Skript enthalten', [read(modules('tesseract.js', 'dist', 'worker.min.js.LICENSE.txt')), read(modules('tesseract.js', 'dist', 'tesseract.min.js.LICENSE.txt')), 'idb-keyval: Apache-2.0, Copyright Jake Archibald.'].join('\n\n')],
  ...[['bmp-js', 'LICENSE'], ['is-url', 'LICENSE-MIT'], ['regenerator-runtime', 'LICENSE'], ['wasm-feature-detect', 'LICENSE'], ['zlibjs', 'LICENSE']]
    .map(([name, licence]) => [name, read(modules(name, licence))]),
  ['Schrift Inter (SIL Open Font License)', read(at('..', 'chatbot', 'fonts', 'LICENSE-Inter.txt'))],
  ['Schrift Bricolage Grotesque (SIL Open Font License)', read(at('..', 'chatbot', 'fonts', 'LICENSE-Bricolage.txt'))],
  ['Go (BSD), mit dem das Programm gebaut ist', read(join(goRoot, 'LICENSE'))],
];
const licences = `Lizenzen der Bausteine in Logbuch.exe\n\n${parts.map(([name, body]) => `${'='.repeat(72)}\n${name}\n${'='.repeat(72)}\n\n${body}\n`).join('\n')}`;
writeFileSync(at('LIZENZEN.txt'), licences);
writeFileSync(at('web', 'LIZENZEN.txt'), licences);

// ------------------------------------------------------------------ programs

const compile = (out, env, flags) => execFileSync(go, ['build', '-trimpath', `-ldflags=${flags}`, '-o', at('dist', out), '.'], {
  cwd: here, stdio: 'inherit', env: { ...process.env, CGO_ENABLED: '0', ...env },
});
compile('Logbuch.exe', { GOOS: 'windows', GOARCH: 'amd64' }, '-H windowsgui -s -w');
compile('logbuch-linux', {}, '-s -w');

// ------------------------------------------------------------------ the zip

function zip(files) {
  const out = [];
  const index = [];
  let offset = 0;
  for (const [name, data] of files) {
    const packed = deflateRawSync(data, { level: 9 });
    const fields = Buffer.alloc(26);
    fields.writeUInt16LE(20, 0);
    fields.writeUInt16LE(0x800, 2); // names are UTF-8
    fields.writeUInt16LE(8, 4);
    fields.writeUInt32LE(0x21 << 16, 6); // 1 January 1980
    fields.writeUInt32LE(crc32(data), 10);
    fields.writeUInt32LE(packed.length, 14);
    fields.writeUInt32LE(data.length, 18);
    fields.writeUInt16LE(Buffer.byteLength(name), 22);
    const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), fields, Buffer.from(name), packed]);
    const entry = Buffer.alloc(16);
    entry.writeUInt32LE(offset, 12);
    index.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00', 'latin1'), fields, entry.subarray(2), Buffer.from(name)]));
    out.push(local);
    offset += local.length;
  }
  const directory = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...out, directory, end]);
}

// (With a byte order mark and CRLF, any Windows editor shows the umlauts.)
const forWindows = (path) => Buffer.from(`\uFEFF${read(path).replace(/\r?\n/g, '\r\n')}\r\n`);
writeFileSync(at('dist', 'LIESMICH.txt'), forWindows(at('LIESMICH.txt')));
writeFileSync(at('dist', 'Logbuch.zip'), zip([
  ['Logbuch.exe', readFileSync(at('dist', 'Logbuch.exe'))],
  ['LIESMICH.txt', forWindows(at('LIESMICH.txt'))],
  ['LIZENZEN.txt', forWindows(at('LIZENZEN.txt'))],
]));
for (const name of ['Logbuch.exe', 'Logbuch.zip', 'logbuch-linux']) {
  console.log(`dist/${name}: ${(statSync(at('dist', name)).size / 1e6).toFixed(1)} MB`);
}
