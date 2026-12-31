// The PC program end to end: its Linux build watches a temporary folder, the
// page runs in Chromium, the screenshots are rendered here. Build first:
//   (cd pc && npm install && node build.mjs) && node tests/pc/browser.mjs [folder for pictures of the page]

import { spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlaywright } from '../../pc/tools/playwright.mjs';
import { NOTHING, SCENES, render } from '../../pc/tools/shots.mjs';

const program = fileURLToPath(new URL('../../pc/dist/logbuch-linux', import.meta.url));
const root = mkdtempSync(join(tmpdir(), 'logbuch-test-'));
const data = join(root, 'data');
const folder = join(root, 'Screenshots');
mkdirSync(folder);
const shotsOut = process.argv[2];

const pictures = await render(join(root, 'pictures'), [...SCENES, NOTHING]);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`);
  if (!ok) failed += 1;
};

const running = new Set();
function start() {
  const child = spawn(program, ['-data', data, '-folder', folder, '-no-browser', '-print-url', '-grace', '2s', '-every', '200ms'], { stdio: ['ignore', 'pipe', 'inherit'] });
  running.add(child);
  child.ended = new Promise((done) => child.on('exit', (code) => { running.delete(child); done(code); }));
  child.url = new Promise((done) => {
    let out = '';
    child.stdout.on('data', (piece) => {
      out += piece;
      if (out.includes('\n')) done(out.split('\n')[0]);
    });
    child.ended.then(() => done(''));
  });
  return child;
}

const { chromium } = loadPlaywright();
// (WebGL in software, so that the living light runs here as it does on a PC.)
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const outside = [];
const problems = [];
let own = '';
context.on('request', (request) => {
  const url = request.url();
  if (!url.startsWith(own) && !url.startsWith('blob:') && !url.startsWith('data:')) outside.push(url);
});

async function window_(url) {
  own = new URL(url).origin;
  const page = await context.newPage();
  page.on('pageerror', (error) => problems.push(String(error)));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
  await page.goto(url);
  await page.waitForSelector('#content > *');
  return page;
}

const state = () => {
  try {
    return JSON.parse(readFileSync(join(data, 'logbuch.json'), 'utf8'));
  } catch {
    return { shots: [], notes: {}, cards: [] };
  }
};
async function until(test, ms = 60_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await test()) return true;
    await sleep(150);
  }
  return false;
}
const shot = (name) => state().shots.filter((each) => each.file === name);
const add = (scene, name) => copyFileSync(pictures[scene], join(folder, name));
const settle = () => sleep(2500);

try {
  // ---- first run
  add('kali-dejavu-15', 'vorher.png');
  let app = start();
  let url = await app.url;
  let page = await window_(url);
  check(await page.locator('.empty').isVisible(), 'erster Start: die Anleitung steht da');
  const card = (room) => page.locator(`.lb-room[data-room="${room}"]`);
  const tab = (name) => page.locator(`nav [data-tab="${name}"]`);
  const sec = (id) => page.locator(`.lb-sec[data-sec="${id}"]`);
  const openRoom = async (room) => {
    await tab('rooms').click();
    await card(room).click();
    await page.locator(`article[data-room="${room}"]`).waitFor();
  };
  const tidy = async (name) => {
    await page.mouse.move(1, 1);
    await sleep(900);
    await page.screenshot({ path: join(shotsOut, name) });
  };
  check((await page.locator('nav button').allInnerTexts()).map((each) => each.trim()).join() === 'Räume,Befehle,Wissen', 'drei Ansichten: Räume, Befehle, Wissen');

  // ---- the app's look: its two typefaces, its green, the living light
  const look = await page.evaluate(async () => {
    await document.fonts.ready;
    return {
      fonts: [...document.fonts].filter((each) => each.status === 'loaded').map((each) => each.family.replaceAll('"', '')).sort().join(),
      tint: getComputedStyle(document.body).getPropertyValue('--tint').trim(),
      light: document.documentElement.dataset.light,
    };
  });
  check(look.fonts === 'Bricolage,Inter' && look.tint === '#b8f28a', `Schriften und Grün der App (${look.fonts}; ${look.tint})`);
  const pictures_ = () => page.evaluate(async () => {
    const draw = WebGLRenderingContext.prototype.drawArrays;
    let drawn = 0;
    WebGLRenderingContext.prototype.drawArrays = function (...args) { drawn += 1; return draw.apply(this, args); };
    await new Promise((done) => setTimeout(done, 800));
    WebGLRenderingContext.prototype.drawArrays = draw;
    return drawn;
  });
  const hidden = (value) => page.evaluate((on) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => on });
    document.dispatchEvent(new Event('visibilitychange'));
  }, value);
  const shown = await pictures_();
  await hidden(true);
  await sleep(300);
  const resting = await pictures_();
  await hidden(false);
  check(look.light === 'gl' && shown > 0 && resting === 0 && await pictures_() > 0, `das Licht lebt und ruht bei verstecktem Fenster (${shown} Bilder gezeichnet, versteckt ${resting})`);
  await settle();
  check(state().shots.length === 0, 'was vorher im Ordner lag, bleibt liegen');

  // ---- a new screenshot
  const began = Date.now();
  add('browser-room', 'Screenshot (1).png');
  check(await until(() => shot('Screenshot (1).png').length === 1), `neues Bild wird eingetragen (${((Date.now() - began) / 1000).toFixed(1)} s samt Start der Texterkennung)`);
  check(shot('Screenshot (1).png')[0]?.room === 'linuxfundamentalspart1', 'Raum aus der Adresse');
  await page.waitForSelector('#toast:not([hidden])');
  check(/Eingetragen: Linux Fundamentals Part 1/.test(await page.locator('#toast').innerText()), 'Hinweis sagt, was dazukam');
  check(await page.locator('#room').inputValue() === 'Linux Fundamentals Part 1', 'der Raum oben folgt der Adresse, lesbar geschrieben wie auf der Seite');
  check((await card('linuxfundamentalspart1').locator('b').innerText()) === 'Linux Fundamentals Part 1' && (await card('linuxfundamentalspart1').locator('.tr-icon').count()) === 2, 'die Liste zeigt den Raum, gespeichert bleibt die Schreibweise der Adresse');
  check(/Heute[\s\S]*Offen/.test(await card('linuxfundamentalspart1').innerText()), 'mit Datum und ob er fertig ist');

  // ---- half written
  const whole = readFileSync(pictures['attackbox-jetbrains-14']);
  writeFileSync(join(folder, 'Screenshot (2).png'), whole.subarray(0, whole.length / 2));
  await settle();
  check(shot('Screenshot (2).png').length === 0, 'halb geschriebene Datei wartet');
  writeFileSync(join(folder, 'Screenshot (2).png'), whole);
  const second = Date.now();
  await page.locator('#stage:not([hidden])').waitFor();
  check(/Lese deinen Screenshot/.test(await page.locator('#stage').innerText()) && (await page.locator('#room-halo.lb-working').count()) === 1, 'während gelesen wird, sagt und zeigt es das');
  if (shotsOut) {
    mkdirSync(shotsOut, { recursive: true });
    await sleep(700);
    await page.screenshot({ path: join(shotsOut, 'logbuch-lesen.png') });
  }
  check(await until(() => shot('Screenshot (2).png').length === 1), `dann wird sie eingetragen (${((Date.now() - second) / 1000).toFixed(1)} s)`);
  const names = shot('Screenshot (2).png')[0]?.commands.map((each) => each.name) ?? [];
  check(['ls', 'sudo', 'find', 'hydra', 'nc'].every((name) => names.includes(name)) && !names.includes('passwd'), `Befehle: ${names.join(', ')}`);

  // ---- not twice
  add('attackbox-jetbrains-14', 'Screenshot (2) - Kopie.png');
  writeFileSync(join(folder, 'Screenshot (2).png'), whole);
  await settle();
  check(state().shots.length === 2, 'dieselbe Datei und eine Kopie kommen nicht doppelt');

  // ---- undo
  add('split-browser-terminal', 'Screenshot (3).png');
  await until(() => shot('Screenshot (3).png').length === 1);
  await page.waitForFunction(() => document.querySelector('#toast')?.innerText.includes('nmap01'));
  await page.locator('#toast button').click();
  check(await until(() => shot('Screenshot (3).png').length === 0), '„Rückgängig“ nimmt es zurück');
  await page.waitForFunction(() => document.querySelector('#toast').innerText.includes('Zurückgenommen'));
  check(await card('nmap01').count() === 0 && await page.locator('#room').inputValue() === 'Linux Fundamentals Part 1', 'Karte weg, Raum wie vorher');
  check(await page.locator('#stage').isHidden(), 'danach ist die Anzeige fürs Lesen wieder weg');

  // ---- nothing usable
  add('nothing', 'Screenshot (4).png');
  check(await until(() => shot('Screenshot (4).png')[0]?.status === 'nothing'), 'Bild ohne Fund wird nur gemerkt');
  await page.waitForSelector('[data-key="unused"]');

  // ---- a room opened
  await openRoom('linuxfundamentalspart1');
  check((await page.locator('.lb-sec > summary > span').allTextContents()).join() === 'Inhalt,Wissen,Befehle' && (await page.locator('.lb-sec[open]').count()) === 3, 'ein Raum: Inhalt, Wissen, Befehle, am breiten Schirm offen');
  check((await page.locator('.lb-view h1').innerText()) === 'Linux Fundamentals Part 1', 'mit lesbarer Überschrift');
  check(/Noch keine Zusammenfassung/.test(await sec('content').innerText()) && (await sec('content').locator('[data-do="finish"]').count()) === 1, 'ohne Zusammenfassung: ein ehrlicher Satz und „Raum abgeschlossen“');
  const once = await page.locator('.lb-cmd-head code').allTextContents();
  check(once.length >= 5 && new Set(once).size === once.length, `jeder Befehl einmal (${once.join(', ')})`);
  check((await page.locator('.lb-view > header button').count()) === 2, 'oben nur Zurück und „⋯“, keine Knopfreihe');

  // ---- what the user writes
  const note = page.locator('textarea[aria-label="Was ich gelernt habe: Linux Fundamentals Part 1"]');
  await note.fill('ls zeigt Dateien.\nMit sudo -l sehe ich meine Rechte.');
  await until(() => Object.values(state().notes).some((each) => each.text.includes('meine Rechte')), 5000);
  await page.reload();
  await page.waitForSelector('.lb-room');
  await openRoom('linuxfundamentalspart1');
  check((await note.inputValue()).includes('meine Rechte'), 'nach dem Neuladen noch da');
  await sec('content').locator(':scope > summary').click();
  await settle();
  check(state().shots.length === 3, 'nach dem Neuladen nichts doppelt, Zurückgenommenes bleibt weg');

  // ---- paste or drop by hand
  await page.evaluate(async (bytes) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(bytes)], 'gezogen.png', { type: 'image/png' }));
    document.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
  }, [...readFileSync(pictures['powershell-liberation-16'])]);
  check(await until(() => shot('gezogen.png').length === 1), 'ein hineingezogenes Bild geht auch');
  await page.waitForFunction(() => document.querySelector('#content').innerText.includes('netstat'));
  check(!(await sec('content').evaluate((el) => el.open)) && await sec('commands').evaluate((el) => el.open), 'was zu oder offen war, bleibt so, wenn Neues kommt');
  await sec('content').locator(':scope > summary').click();

  // ---- another name for a room: later pictures of it follow
  await page.locator('.lb-view [aria-label="Mehr"]').click();
  await page.getByRole('button', { name: 'Umbenennen', exact: true }).click();
  await page.locator('dialog input').fill('Linux Grundlagen 1');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await until(() => shot('Screenshot (1).png')[0]?.room === 'Linux Grundlagen 1', 5000);
  const address = join(root, 'pictures', 'again.png');
  writeFileSync(address, Buffer.concat([readFileSync(pictures['browser-room']), Buffer.from([0])]));
  await page.evaluate(async (bytes) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(bytes)], 'nochmal.png', { type: 'image/png' }));
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }));
  }, [...readFileSync(address)]);
  check(await until(() => shot('nochmal.png')[0]?.room === 'Linux Grundlagen 1'), 'umbenannter Raum: auch Eingefügtes landet dort');
  check((await page.locator('.lb-view h1').innerText()) === 'Linux Grundlagen 1', 'der Raum bleibt unter neuem Namen offen');
  if (shotsOut) {
    await page.locator('.lb-cmd[data-key$="|sudo"] > summary').click();
    await tidy('logbuch-raum.png');
  }
  await page.keyboard.press('Escape');
  check(await card('Linux Grundlagen 1').count() === 1 && await page.locator('.lb-view').count() === 0, 'Esc führt zurück zur Liste');
  if (shotsOut) await tidy('logbuch-raeume.png');

  // ---- commands, knowledge, search
  await tab('commands').click();
  check((await page.locator('#content').innerText()).includes('Netzwerk'), 'Befehle nach Gruppen');
  if (shotsOut) {
    await page.locator('[data-key="all|find"] > summary').click();
    await page.screenshot({ path: join(shotsOut, 'logbuch-befehle.png') });
  }
  await page.locator('#search').fill('hydra');
  check(await page.locator('#content .commands > details').count() === 1, 'Suche findet genau hydra');
  await page.locator('#search').fill('');
  await tab('knowledge').click();
  await page.locator('#new-card').click();
  await page.locator('.card-title').fill('Port');
  await page.locator('textarea[aria-label="So funktioniert es"]').pressSequentially('Eine Tür in einen Rechner.');
  await until(() => state().cards[0]?.text.includes('Rechner'), 5000);
  check(state().cards[0]?.title === 'Port', 'eigene Wissenskarte gespeichert');
  check(/Linux Grundlagen 1/.test(await page.locator('.lb-sec > summary').first().innerText()), 'Wissen ist nach Räumen gruppiert');
  if (shotsOut) await tidy('logbuch-wissen.png');

  // ---- export and backup
  const fetch_ = async (button) => {
    await page.locator('#settings').click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator(button).click()]);
    const text = readFileSync(await download.path(), 'utf8');
    await page.getByRole('button', { name: 'Fertig' }).click();
    return text;
  };
  const md = await fetch_('#export');
  check(md.startsWith('# Logbuch') && md.includes('### Linux Grundlagen 1') && md.includes('meine Rechte') && md.includes('`hydra`') && md.includes('### Port'), 'Export als Markdown');
  const backup = await fetch_('#backup');
  await page.locator('#settings').click();
  await page.getByRole('button', { name: 'Alles löschen …' }).click();
  await page.getByRole('button', { name: 'Alles löschen', exact: true }).click();
  await until(() => state().shots.length === 0, 5000);
  await page.locator('#settings').click();
  await page.locator('#load').setInputFiles({ name: 's.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
  check(await until(() => state().shots.length === 5 && state().cards.length === 1, 5000), 'Sicherung speichern und wieder laden');

  // ---- a second window takes over; a second start ends at once
  const other = await window_(url);
  await page.waitForSelector('.cover');
  check(true, 'nur ein Fenster schreibt');
  const again = start();
  check(await Promise.race([again.ended, sleep(8000).then(() => 'läuft')]) === 0, 'zweiter Start beendet sich sofort');

  // ---- closed: the program ends; what was made meanwhile is read at the next start
  await other.close();
  await page.close();
  check(await Promise.race([app.ended, sleep(10_000).then(() => 'läuft')]) === 0, 'Fenster zu: das Programm endet');
  add('light-terminal-dejavu-13', 'Screenshot (5).png');
  app = start();
  url = await app.url;
  page = await window_(url);
  check(await until(() => shot('Screenshot (5).png').length === 1), 'was bei geschlossenem Fenster entstand, kommt nach');
  await settle();
  check(state().shots.length === 6, `sonst nichts Neues (${state().shots.length} Bilder)`);
  check(readdirSync(data).includes('logbuch.json.bak'), 'die Fassung davor liegt daneben');
  await page.close();
  await app.ended;

  // ---- one room over two days
  const stored = state();
  const one = stored.shots.find((each) => each.file === 'Screenshot (1).png');
  stored.shots.push({ ...one, id: 'frueher', hash: 'frueher', file: 'frueher.png', date: one.date - 2 * 86_400_000 });
  writeFileSync(join(data, 'logbuch.json'), JSON.stringify(stored));
  app = start();
  url = await app.url;
  page = await window_(url);
  const room = 'Linux Grundlagen 1';
  check(await card(room).count() === 1 && /– Heute/.test(await card(room).innerText()), 'zwei Tage, ein Raum');
  await openRoom(room);
  const commands = await page.locator('.lb-cmd-head code').allTextContents();
  check(new Set(commands).size === commands.length, 'auch über zwei Tage jeder Befehl einmal');
  if (shotsOut) await tidy('logbuch-raum-tage.png');
  await page.locator('.lb-view [aria-label="Mehr"]').click();
  check(await page.locator('dialog .day').count() === 2, 'jeder Tag lässt sich einzeln umbenennen oder löschen');
  if (shotsOut) await tidy('logbuch-menue.png');
  await page.locator('dialog').getByRole('button', { name: 'Umbenennen', exact: true }).click();
  await page.locator('dialog input').fill('Linux Anfang');
  await page.getByRole('button', { name: 'Speichern' }).click();
  check(await until(() => ['frueher.png', 'Screenshot (1).png'].every((name) => shot(name)[0]?.room === 'Linux Anfang'), 5000) && await page.locator('article[data-room="Linux Anfang"]').waitFor({ timeout: 5000 }).then(() => true, () => false), 'Umbenennen gilt für alle Tage, der Raum bleibt offen');
  await page.locator('.lb-view [aria-label="Mehr"]').click();
  await page.getByRole('button', { name: /vom .* löschen$/ }).last().click();
  await page.locator('dialog').getByRole('button', { name: 'Löschen', exact: true }).click();
  check(await until(() => shot('frueher.png').length === 0, 5000) && shot('Screenshot (1).png').length === 1, 'ein Tag geht, der Rest bleibt');
  await page.close();
  await app.ended;

  check(outside.length === 0, `keine Anfrage nach draußen${outside.length ? `: ${outside.slice(0, 3)}` : ''}`);
  check(problems.length === 0, `keine Fehler in der Seite${problems.length ? `: ${problems.slice(0, 3).join(' | ')}` : ''}`);
} catch (error) {
  console.log(`FAIL  ${error.stack}`);
  failed += 1;
} finally {
  await browser.close();
  for (const child of running) child.kill();
  rmSync(root, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
