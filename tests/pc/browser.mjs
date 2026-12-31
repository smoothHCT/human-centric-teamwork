// The PC program end to end: its Linux build watches a temporary folder, the
// page runs in Chromium, the screenshots are rendered here. Build first:
//   (cd pc && npm install && node build.mjs) && node tests/pc/browser.mjs [folder for pictures of the page]

import { spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlaywright } from '../../pc/tools/playwright.mjs';
import { NEXT_ROOM, NOTHING, PATH_MAP, ROOM_PAGE, SCENES, TASK, render } from '../../pc/tools/shots.mjs';

const program = fileURLToPath(new URL('../../pc/dist/logbuch-linux', import.meta.url));
const root = mkdtempSync(join(tmpdir(), 'logbuch-test-'));
const data = join(root, 'data');
const folder = join(root, 'Screenshots');
mkdirSync(folder);
const shotsOut = process.argv[2];

// Screens with a line of text and nothing else, each another picture.
const plain = (i) => ({ name: `plain-${i}`, html: `<body style="background:#151c2b;color:#e6e9f0;font:28px sans-serif;width:1920px;height:1080px"><p style="margin:300px 200px">Notizen vom Lernen, Seite ${i}: heute etwas Neues gesehen.</p></body>` });
const pictures = await render(join(root, 'pictures'), [...SCENES, NOTHING, TASK, ROOM_PAGE, NEXT_ROOM, PATH_MAP, ...[1, 2, 3, 4, 5].map(plain)]);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`);
  if (!ok) failed += 1;
};

const running = new Set();
function start(store = data, screens = folder) {
  const child = spawn(program, ['-data', store, '-folder', screens, '-no-browser', '-print-url', '-grace', '2s', '-every', '200ms'], { stdio: ['ignore', 'pipe', 'inherit'] });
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
const tab_ = async (page, name) => {
  await page.locator(`nav [data-tab="${name}"]`).click();
  // (In a room, the tab leads back to the list.)
  if (await page.locator('.lb-view').count()) await page.locator('.lb-view .back').click();
};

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
  check((await page.locator('nav button').allInnerTexts()).map((each) => each.trim()).join() === 'Paths,Befehle,Wissen', 'drei Ansichten: Paths, Befehle, Wissen');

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
  check((await page.locator('.lb-sec > summary > span').allTextContents()).join() === 'Inhalt,Wissen,Befehle' && (await page.locator('.lb-sec[open]').count()) === 3, 'ein Room: Inhalt, Wissen, Befehle, am breiten Schirm offen');
  check((await page.locator('.lb-view h1').innerText()) === 'Linux Fundamentals Part 1', 'mit lesbarer Überschrift');
  check(/Noch keine Zusammenfassung/.test(await sec('content').innerText()) && (await sec('content').locator('[data-do="finish"]').count()) === 1, 'ohne Zusammenfassung: ein ehrlicher Satz und „Raum abgeschlossen“');
  const once = await page.locator('.lb-cmd-head code').allTextContents();
  check(once.length >= 5 && new Set(once).size === once.length, `jeder Befehl einmal (${once.join(', ')})`);
  check((await page.locator('.lb-view > header button').count()) === 3 && await page.locator('.lb-view [data-do="continue"]').isVisible(), 'oben Zurück, „⋯“ und „Weiter aufnehmen“, keine Knopfreihe');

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

  // ---- „Neuer Eintrag“, on a logbook of its own
  {
    const store = join(root, 'data2');
    const screens = join(root, 'Screenshots2');
    mkdirSync(screens);
    const saved = () => {
      try {
        return JSON.parse(readFileSync(join(store, 'logbuch.json'), 'utf8'));
      } catch {
        return { shots: [], sessions: [], places: {}, rooms: {} };
      }
    };
    const file = (name) => saved().shots.find((each) => each.file === name);
    const snap = async (scene, name) => {
      copyFileSync(pictures[scene], join(screens, name));
      await until(() => Boolean(file(name)));
      return file(name);
    };
    const launch = async () => {
      const app = start(store, screens);
      const page = await window_(await app.url);
      return { app, page };
    };
    let { app, page } = await launch();
    const panel = () => page.locator('.offen');
    const panelText = () => panel().innerText();
    const toast = () => page.locator('#toast').innerText();
    const click = (what) => page.locator(`[data-do="${what}"]`).first().click();
    const picture = async (name) => {
      if (!shotsOut) return;
      await page.mouse.move(1, 1);
      await sleep(900);
      await page.screenshot({ path: join(shotsOut, name) });
    };

    const empty = await page.locator('#content').innerText();
    check(await page.locator('.empty [data-do="new"]').isVisible() && /Klick auf „Neuer Eintrag“/.test(empty) && /Tippen musst du nichts/.test(empty), 'leeres Logbuch: der Knopf und zwei Zeilen, was passiert');
    check(await page.locator('#content input, #content textarea').count() === 0 && await page.locator('#room').isHidden(), 'ohne ein Feld, in das man tippen müsste');
    await settle();
    await picture('eintrag-leer.png');

    await click('new');
    check(await panel().isVisible() && /Eintrag offen: Ohne Room[\s\S]*Drück Windows \+ Druck[\s\S]*Noch kein Bild[\s\S]*nach 3 Stunden ohne neues Bild/.test(await panelText()), 'ein Klick: der Eintrag ist offen, und es steht da, was zu tun ist');

    // ---- as behind the browser: hidden, and no timer and no frame comes
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      window.kept = [window.setTimeout, window.setInterval, window.requestAnimationFrame];
      window.setTimeout = window.setInterval = window.requestAnimationFrame = () => 0;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const first = await snap('room-crumbs', 'a.png');
    check(first?.status === 'filed' && first.room === 'searchskills', `versteckt wird gelesen und eingetragen, der Room erkannt (${first?.room})`);
    const task = await snap('task-page', 'b.png');
    const nothing = await snap('plain-1', 'c.png');
    check(task.room === 'searchskills' && nothing.status === 'filed' && nothing.room === 'searchskills', 'Aufgabentext und ein Bild ohne alles gehen in denselben Eintrag');
    await until(async () => /3 Bilder/.test(await panelText()), 10_000);
    check(/Eintrag offen: Search Skills/.test(await panelText()) && /3 Bilder/.test(await panelText()) && await panel().locator('.arrived li').count() === 3 && await panel().locator('.arrived img').count() === 3, 'er zählt und zeigt, was kam');
    check(/Eingetragen in „Search Skills“/.test(await toast()), 'der Hinweis nennt den Eintrag');
    await snap('next-crumbs', 'd.png');
    check(file('d.png').room === 'linuxshells' && file('a.png').room === 'searchskills', 'der nächste Room wird erkannt, die Bilder davor bleiben');
    await snap('kali-dejavu-15', 'e.png');
    check(file('e.png').room === 'linuxshells', 'ein Terminal ohne Adresse bleibt beim Room davor');
    const map = await snap('path-map', 'f.png');
    check(map.status === 'map' && saved().sessions.at(-1).ids.length === 5, `die Übersicht vom Path wird gelernt, nicht eingetragen (${map.status})`);
    await page.evaluate(() => {
      [window.setTimeout, window.setInterval, window.requestAnimationFrame] = window.kept;
      delete document.hidden;
      delete document.visibilityState;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const places = Object.values(saved().places);
    check(places.some((each) => each.room === 'Search Skills' && each.path === 'Cyber Security 101' && each.module === 'Start Your Cyber Security Journey') && places.some((each) => !each.room && each.module === 'Linux Fundamentals' && each.no === 2) && places.some((each) => each.room === 'Offensive Security Intro'),
      `Path, Module und Room sind notiert (${places.map((each) => each.room || `${each.no}:${each.module}`).join(', ')})`);
    await until(async () => (await page.locator('.lb-module').count()) === 2, 5000);
    check((await page.locator('.lb-path > summary b').allInnerTexts()).join() === 'Cyber Security 101' && /Module 1\s+Start Your Cyber Security Journey[\s\S]*Search Skills[\s\S]*Module 2\s+Linux Fundamentals[\s\S]*Linux Shells/.test(await page.locator('.lb-path').innerText()), 'geordnet: Path, darunter die Module, darin die Rooms');
    // (The word about the map came while no timer ran: taken away for the picture.)
    await page.evaluate(() => { document.querySelector('#toast').hidden = true; });
    await picture('eintrag-offen.png');
    await page.locator('.lb-module > summary').first().click();
    check(!(await page.locator('.lb-room[data-room="searchskills"]').isVisible()), 'ein Module lässt sich zuklappen');
    await page.locator('.lb-module > summary').first().click();

    // ---- one taken out
    const count = saved().shots.length;
    await panel().locator('.arrived li button').first().click();
    check(await until(() => saved().shots.length === count - 1 && !file('e.png'), 5000), '„Herausnehmen“ nimmt ein Bild heraus');

    // ---- closed and opened again, the same day
    await page.close();
    await app.ended;
    copyFileSync(pictures['plain-2'], join(screens, 'g.png'));
    ({ app, page } = await launch());
    check(await panel().isVisible(), 'nach einem Neustart am selben Tag ist der Eintrag noch offen');
    check(await until(() => file('g.png')?.room === 'linuxshells'), 'ein Bild aus der Zeit dazwischen kommt hinein');

    // ---- „Fertig“
    await click('end');
    check(await until(() => Boolean(saved().sessions.at(-1).until), 5000) && await panel().count() === 0, '„Fertig“ schließt den Eintrag');
    await snap('plain-3', 'h.png');
    check(file('h.png').status === 'nothing', 'danach wird wieder eingeordnet wie immer');

    // ---- on with a room
    await tab_(page, 'rooms');
    await page.locator('.lb-room[data-room="searchskills"]').click();
    await click('continue');
    check(/Eintrag offen: Search Skills/.test(await panelText()), '„Weiter aufnehmen“ öffnet ihn für diesen Room');
    await snap('plain-4', 'i.png');
    check(file('i.png').room === 'searchskills', 'und das nächste Bild kommt hinein');

    // ---- three hours without a picture
    await page.close();
    await app.ended;
    const later = saved();
    later.sessions.at(-1).since -= 4 * 3_600_000;
    later.sessions.at(-1).last -= 4 * 3_600_000;
    writeFileSync(join(store, 'logbuch.json'), JSON.stringify(later));
    ({ app, page } = await launch());
    check(await panel().count() === 0, 'drei Stunden ohne Bild: der Eintrag ist von selbst zu');
    await snap('plain-5', 'j.png');
    check(file('j.png').status === 'nothing', 'und nichts Späteres rutscht hinein');

    // ---- a typed name stays; „Room abgeschlossen“ ends and closes
    await tab_(page, 'rooms');
    await page.locator('form.start input').fill('Mein Abend');
    await click('new');
    await snap('powershell-liberation-16', 'k.png');
    await snap('attackbox-jetbrains-14', 'l.png');
    check(file('k.png').room === 'Mein Abend' && file('l.png').room === 'Mein Abend', 'mit eigenem Namen: alles unter diesem');
    await click('finish-entry');
    check(await until(() => Object.values(saved().rooms).some((each) => each.room === 'Mein Abend' && each.done), 5000) && await panel().count() === 0, '„Room abgeschlossen“: fertig und zu');
    await page.close();
    await app.ended;
  }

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
