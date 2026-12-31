// The Logbuch inside the app, with a stand-in for the phone (text recognition
// and model): several photos of a PC screen, their reading mistakes, preview,
// saving, the three tabs, a room with its three parts (what stays open, days,
// readable names, nothing twice), export, a model that fails, typing, the age rule.
// Brings its own server on port 8797 (LB_PORT). SHOTS=dir keeps phone pictures.
const { chromium } = require('playwright');
const { sheet } = require('../nav');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.LB_PORT || 8797);
const APP = process.env.APP || path.join(__dirname, '../../chatbot');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png' };
const serve = () => new Promise((resolve, reject) => {
  const server = http.createServer((request, response) => {
    let name = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    if (name.endsWith('/')) name += 'index.html';
    const file = path.join(APP, path.posix.normalize(name));
    fs.readFile(file, (error, data) => {
      response.writeHead(error ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
      response.end(error ? '' : data);
    });
  });
  server.on('error', reject);
  server.listen(PORT, '127.0.0.1', () => resolve(server));
});
const out = process.env.SHOTS || __dirname + '/../out';
fs.mkdirSync(out, { recursive: true });
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(detail)); };

// What the phone reads from two photos of the monitor, mistakes and all.
const PHOTOS = [
  ['root@ip-10-10-84-12:~# nmap -sv -sc 10. 10.84.99', 'PORT   STATE SERVICE VERSION', '22/tcp open  ssh     OpenSSH 8.2p1', '80/tcp open  http    Apache 2.4.41', 'root@ip-10-10-84-12:~# g0buster dir -u http://10.10.84.99 -w /usr/share/wordlists /dirb/common.txt', '/uploads (Status: 301) <img src=x onerror="window.__hacked=1">'],
  ['user@target:~$ 1s -1a', 'user@target:~$ find / -perm -4000 -type f 2>/dev/null', 'user@target:~$ rustscan -a 10.10.84.99', 'user@target:~$ sudo -l'],
];
const ANSWER = `[neutral] GELERNT:
- Mit nmap findet man offene Ports.
- Gobuster hat den Ordner /uploads gefunden.
- Dateien mit SUID-Bit laufen mit den Rechten ihres Besitzers.

WISSEN:
Port: Eine nummerierte Tür eines Rechners, hinter der ein Dienst wartet.
SUID: Ein Recht, mit dem ein Programm mit den Rechten seines Besitzers läuft.

ERKLÄRT:
rustscan = Sucht sehr schnell nach offenen Ports.\nrustscan -a = Die Adresse des Ziels.
nmap = Etwas Erfundenes, das nie erscheinen darf.`;

function phone(photos, answer) {
  window.__sent = [];
  window.__photo = 0;
  const emit = (message) => window.GemmaNative.onmessage({ data: JSON.stringify(message) });
  const later = (message, ms = 20) => setTimeout(() => emit(message), ms);
  window.GemmaNative = { postMessage(raw) {
    const m = JSON.parse(raw);
    window.__sent.push(m);
    if (m.type === 'status') {
      later({ type: 'status', state: 'ready', engine: 'gemma' });
      later({ type: 'keys', wikipedia: false, elevenlabs: false, deepseek: false, openrouter: false, provider: 'gemma', openrouterModel: '' });
    }
    if (m.type === 'tr.scan') {
      const lines = photos[window.__photo++ % photos.length];
      // A little tilted, and the first line in two pieces, as the phone finds it.
      const box = (text, x, y, w) => ({ text, quad: [[x, y], [x + w, y + w * 0.01], [x + w, y + 28 + w * 0.01], [x, y + 28]] });
      const found = lines.flatMap((text, i) => {
        const y = 100 + i * 44;
        const cut = i === 0 ? text.indexOf(' ') : -1;
        return cut > 0 ? [box(text.slice(cut + 1), 40 + cut * 14, y + cut * 0.14, 500), box(text.slice(0, cut), 40, y, cut * 14)] : [box(text, 40, y, 700)];
      });
      later({ type: 'tr.scanned', id: m.id, width: 1200, height: 800, lines: window.__blank ? [] : found }, window.__slowScan ? 1500 : 80);
    }
    if (m.type === 'copy') window.__copied = m.text;
    if (m.type === 'share') window.__shared = m.text;
    if (m.type === 'generate') {
      if (window.__modelFails) return later({ type: 'error', id: m.id, message: 'belegt' }, 60);
      if (window.__modelSilent) return undefined;
      // (The summary of a finished room is asked for in another form.)
      const room = 'WORUM:\nEs ging darum, offene Ports zu finden.\nGELERNT:\n- Mit nmap findet man offene Ports.\n- Mit metasploit greift man an.';
      later({ type: 'token', id: m.id, text: m.system.includes('WORUM:') ? room : answer }, window.__slow ? 1500 : 60);
      later({ type: 'done', id: m.id }, window.__slow ? 1600 : 90);
    }
    return undefined;
  } };
}

(async () => {
  const server = await serve();
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (/Content Security Policy/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(() => { if (!localStorage.getItem('age')) localStorage.setItem('age', 'adult'); });
  await page.addInitScript(`(${phone})(${JSON.stringify(PHOTOS)}, ${JSON.stringify(ANSWER)})`);
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.waitForTimeout(1500);

  const lb = page.locator('.lb');
  const wait = (ms = 500) => page.waitForTimeout(ms);
  const shot = async (name) => { await wait(600); await page.screenshot({ path: `${out}/${name}.png` }); };
  const tap = async (selector) => { await lb.locator(selector).first().click(); await wait(350); };
  // Android's back button, as MainActivity does it: the page first, then a sheet.
  const back = () => page.evaluate(() => {
    if (window.appBack?.()) return true;
    const open = [...document.querySelectorAll('dialog[open]:not([data-required])')].pop();
    open?.close();
    return Boolean(open);
  });
  const part = (id) => lb.locator(`.lb-sec[data-sec="${id}"]`);
  const openPart = async (id) => {
    if (!(await part(id).evaluate((el) => el.open))) await part(id).locator(':scope > summary').click();
    await wait(300);
  };
  const openRoom = async (name) => { await lb.locator('.lb-room', { hasText: name }).click(); await wait(450); };
  const menu = async (label) => {
    await lb.locator('[aria-label="Mehr"]').click();
    await wait(400);
    if (label) {
      await lb.locator('dialog[open] button', { hasText: label }).first().click();
      await wait(400);
    }
  };
  const picture = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1200; c.height = 800; c.getContext('2d').fillRect(0, 0, 1200, 800); return c.toDataURL('image/png').split(',')[1]; });
  const photo = async () => {
    await page.setInputFiles('.lb input[data-pick="logbook"]', { name: 'screen.png', mimeType: 'image/png', buffer: Buffer.from(picture, 'base64') });
    await wait(900);
  };

  await sheet(page, 'logbook');
  await wait(600);
  check('the field in „Was jetzt?“ opens the Logbuch', await lb.isVisible());
  check('the place is green', await page.evaluate(() => document.body.dataset.place) === 'logbook');
  check('three tabs', (await lb.locator('.lb-tabs button').allTextContents()).join() === 'Räume,Befehle,Wissen');
  check('one thing to do: a new entry', (await lb.locator('.lb-foot button').allTextContents()).join() === 'Neuer Eintrag');

  await tap('[data-do="new"]');
  check('a new entry begins with the camera', (await lb.locator('.lb-foot button').allTextContents()).join() === 'Foto vom Bildschirm' && !(await lb.locator('.lb-notes').count()));
  await photo();
  const first = await lb.locator('.lb-notes').inputValue();
  check('the lines stand as on the screen', first.split('\n')[0] === 'root@ip-10-10-84-12:~# nmap -sV -sC 10.10.84.99', first);
  check('case, zero and spaces in paths are repaired', first.includes('gobuster dir') && first.includes('/usr/share/wordlists/dirb/common.txt'), first);
  check('and every repair is listed', /-sv → -sV/.test(await lb.locator('.lb-fixed').innerText()) && /g0buster → gobuster/.test(await lb.locator('.lb-fixed').innerText()), await lb.locator('.lb-fixed').innerText());
  check('now one can add a photo or go on', (await lb.locator('.lb-foot button').allTextContents()).join() === 'Noch ein Foto,Weiter');
  const sent = await page.evaluate(() => window.__sent.filter((m) => m.type === 'tr.scan').length);
  check('the phone read the photo, no model', sent === 1 && !(await page.evaluate(() => window.__sent.some((m) => m.type === 'generate'))));
  await photo();
  const both = await lb.locator('.lb-notes').inputValue();
  check('a second photo is added below', both.startsWith(first) && both.includes('rustscan') && /2 Fotos gelesen/.test(await lb.innerText()), both);
  check('„1s“ becomes „ls“, the doubtful „-1a“ stays', both.includes('$ ls -1a'), both);

  await tap('[data-do="next"]');
  check('without a room nothing goes on', await lb.locator('[data-do="next"]').count() === 1 && /Wie heißt der Raum/.test(await lb.innerText()));
  await lb.locator('.lb-roomname').fill('Basic Pentesting');
  // A reload, as after the phone closed the app for the camera.
  await page.reload();
  await wait(1500);
  await page.fill('#input', '/logbuch').catch(async () => { await page.click('#to-keys'); await page.fill('#input', '/logbuch'); });
  await page.press('#input', 'Enter');
  await wait(600);
  check('/Logbuch opens it too', await lb.isVisible());
  await tap('[data-do="new"]');
  check('the entry begun is still there', await lb.locator('.lb-roomname').inputValue() === 'Basic Pentesting' && (await lb.locator('.lb-notes').inputValue()).includes('rustscan'));
  await shot('logbuch-1-neuer-eintrag');

  await page.evaluate(() => { window.__slow = true; });
  await tap('[data-do="next"]');
  check('while the model sorts, one can go on without it', /Ich sortiere/.test(await lb.innerText()) && await lb.locator('[data-do="skip"]').count() === 1);
  await wait(1800);
  const asked = await page.evaluate(() => window.__sent.filter((m) => m.type === 'generate').at(-1));
  check('the model gets the room, the text and only the unknown commands', /RAUM: Basic Pentesting/.test(asked.text) && asked.text.endsWith('\nERKLÄRE: rustscan'), asked.text.slice(-200));
  const preview = await lb.innerText();
  check('the preview shows what was learned', (await lb.locator('.lb-learned-field').inputValue()).startsWith('Mit nmap findet man offene Ports.'));
  check('known commands are explained by the dictionary', /welche Ports offen sind/.test(preview) && !/Erfundenes/.test(preview), preview);
  check('the model’s words are marked', preview.includes('von der KI, bitte prüfen'));
  const guess = lb.locator('.lb-item[data-command="rustscan"]');
  check('a command the dictionary lacks is explained by the model, marked and editable', await guess.locator('textarea').inputValue() === 'Sucht sehr schnell nach offenen Ports.' && /von der KI/.test(await guess.innerText()), await guess.innerText());
  check('the doubtful spot is asked about', /-1 \(Eins\) oder -l/.test(preview), preview);
  await shot('logbuch-2-pruefen');

  // Correcting the text finds the commands anew and settles the doubt.
  await lb.locator('.lb-raw summary').click();
  const text = lb.locator('.lb-raw textarea');
  await text.fill((await text.inputValue()).replace('ls -1a', 'ls -la'));
  await text.blur();
  await wait(300);
  check('a corrected line is no longer asked about', !/-1 \(Eins\) oder -l/.test(await lb.innerText()) && /auch versteckte Dateien/.test(await lb.innerText()));
  await lb.locator('.lb-item[data-command="sudo"] .lb-remove').click();
  await wait(200);
  check('a command can be taken out', !(await lb.locator('.lb-item[data-command="sudo"]').count()));
  await lb.locator('.lb-learned-field').fill('Mit nmap findet man offene Ports.\nIch kann jetzt selbst scannen.');
  await tap('[data-do="save"]');
  check('saved under today', /Heute/.test(await lb.innerText()) && /Basic Pentesting/.test(await lb.innerText()));
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('logbook')).entries);
  check('only the unchanged point stays the model’s', stored.length === 1 && stored[0].learned[0].ai && !stored[0].learned[1].ai, stored[0]?.learned);
  check('the draft is gone', !(await page.evaluate(() => localStorage.getItem('logbook.draft'))));
  check('foreign text stays text', !(await page.evaluate(() => window.__hacked)) && !(await page.locator('.lb img').count()));
  await shot('logbuch-3-raeume');
  check('the list has the room with its date, not finished, and a chevron', (await lb.locator('.lb-room').count()) === 1 && /Basic Pentesting[\s\S]*Heute[\s\S]*Offen/.test(await lb.locator('.lb-room').innerText()) && (await lb.locator('.lb-room > .tr-icon').count()) === 1, await lb.locator('.lb-room').innerText());

  await tap('.lb-tabs [data-tab="commands"]');
  const names = await lb.locator('.lb-command code').allTextContents();
  check('every command once, grouped', new Set(names).size === names.length && names.includes('nmap') && names.includes('rustscan') && !names.includes('sudo'), names);
  check('grouped by purpose', (await lb.locator('.tr-scroll h4').allTextContents()).includes('Erkunden und Prüfen'));
  await shot('logbuch-4-befehle');
  await lb.locator('.lb-search').fill('beginnen');
  await wait(200);
  check('search finds by what an option means', (await lb.locator('.lb-command code').allTextContents()).join() === 'ls', await lb.locator('.lb-command code').allTextContents());
  await lb.locator('.lb-search').fill('');
  await lb.locator('.lb-command', { hasText: 'nmap' }).click();
  await wait(500);
  const card = await lb.locator('dialog[open]').innerText();
  check('a command shows its options and where it came up', /-sV/.test(card) && /Version/.test(card) && /Basic Pentesting/.test(card), card);
  await shot('logbuch-5-befehl');
  check('back closes the sheet first', await back() && (await wait(500), !(await lb.locator('dialog[open]').count())));
  await tap('.lb-tabs [data-tab="knowledge"]');
  check('cards on how things work, marked', /SUID/.test(await lb.innerText()) && /von der KI/.test(await lb.innerText()));
  check('knowledge is grouped by room, the mark said once', (await lb.locator('.lb-sec > summary').first().innerText()).includes('Basic Pentesting') && (await lb.locator('.lb-sec .lb-ai').count()) === 1, await lb.innerText());

  await tap('.lb-tabs [data-tab="rooms"]');
  await lb.locator('[aria-label="Mehr"]').click();
  await wait(400);
  await lb.getByRole('button', { name: 'Alles als Text kopieren' }).click();
  await wait(300);
  const copied = await page.evaluate(() => window.__copied);
  check('the export is Markdown with everything', /^# Logbuch/.test(copied) && copied.includes('### Basic Pentesting') && copied.includes('- `nmap`') && copied.includes('von der KI, bitte prüfen'), copied);

  // A finished room gets a summary, written from the text that was kept.
  await openRoom('Basic Pentesting');
  check('a room has three parts, in this order', (await lb.locator('.lb-sec > summary > span').allTextContents()).join() === 'Inhalt,Wissen,Befehle', await lb.locator('.lb-sec > summary > span').allTextContents());
  check('only „Inhalt“ is open at first', (await lb.locator('.lb-sec').evaluateAll((els) => els.map((el) => el.open).join())) === 'true,false,false');
  check('before there is a summary: it says so, with the action', /Noch keine Zusammenfassung/.test(await part('content').innerText()) && (await part('content').locator('[data-do="finish"]').count()) === 1, await part('content').innerText());
  check('no row of buttons around the room', !(await lb.locator('.lb-foot').count()) && !(await lb.locator('[data-do="edit"]').count()));
  await openPart('commands');
  const inRoom = await lb.locator('.lb-cmd code').evaluateAll((els) => els.filter((el) => el.closest('.lb-cmd-head')).map((el) => el.textContent));
  check('every command once in the room', inRoom.length > 3 && new Set(inRoom).size === inRoom.length, inRoom);
  await lb.locator('.lb-cmd[data-key$="|nmap"] > summary').click();
  await wait(300);
  check('a command opens to its options and where it stood', /-sV/.test(await lb.locator('.lb-cmd[data-key$="|nmap"]').innerText()) && (await lb.locator('.lb-cmd[data-key$="|nmap"] .lb-example').count()) === 1, await lb.locator('.lb-cmd[data-key$="|nmap"]').innerText());
  const before = await page.evaluate(() => window.__sent.filter((m) => m.type === 'generate').length);
  await tap('[data-do="finish"]');
  await wait(2500);
  check('what was open stays open when the room is drawn anew', (await lb.locator('.lb-sec').evaluateAll((els) => els.map((el) => el.open).join())) === 'true,false,true' && await lb.locator('.lb-cmd[data-key$="|nmap"]').evaluate((el) => el.open));
  const sum = await lb.locator('.lb-sum').innerText();
  check('„Raum abgeschlossen“ brings a summary, marked', sum.includes('Es ging darum, offene Ports zu finden.') && sum.includes('von der KI, bitte prüfen') && sum.includes('von der KI am Handy'), sum);
  await openPart('know');
  const know = await part('know').innerText();
  check('what was learned stands under „Wissen“, nothing twice', know.split('Mit nmap findet man offene Ports.').length === 2 && know.includes('Ich kann jetzt selbst scannen.') && know.includes('SUID'), know);
  check('the model’s part is marked once, after the person’s own', (await part('know').locator('.lb-ai').count()) === 1 && know.indexOf('Ich kann jetzt selbst scannen.') < know.indexOf('von der KI'), know);
  check('what the notes do not name is left out', !(await lb.innerText()).includes('metasploit'), await lb.innerText());
  check('with the commands from the dictionary', /nmap\s+Scannt/.test(await part('commands').innerText()), await part('commands').innerText());
  const request = await page.evaluate(() => window.__sent.filter((m) => m.type === 'generate').at(-1));
  check('only text goes to the model, not the room’s name', !request.image && !request.text.includes('Basic Pentesting') && request.text.includes('rustscan') && await page.evaluate((n) => window.__sent.filter((m) => m.type === 'generate').length === n + 1, before), request.text.slice(0, 200));
  await shot('logbuch-6-abgeschlossen');
  await back();
  await wait(400);
  check('the room list says so', /Abgeschlossen/.test(await lb.locator('.lb-room', { hasText: 'Basic Pentesting' }).innerText()));

  // The model fails: the entry is saved all the same.
  await page.evaluate(() => { window.__modelFails = true; window.__slow = false; });
  await tap('[data-do="new"]');
  await tap('[data-do="type"]');
  await lb.locator('.lb-roomname').fill('Linux Fundamentals');
  await lb.locator('.lb-notes').fill('cd Documents\nls -la\nchmod 600 id_rsa\nwhoami');
  await tap('[data-do="next"]');
  await wait(600);
  check('a failing model is said', /hat gerade nicht geantwortet/.test(await lb.innerText()), await lb.innerText());
  await tap('[data-do="save"]');
  const second = await page.evaluate(() => JSON.parse(localStorage.getItem('logbook')).entries.find((e) => e.room === 'Linux Fundamentals'));
  check('raw text and commands are saved without it', second?.raw.includes('chmod 600') && second.commands.map((c) => c.name).join() === 'cd,ls,chmod,whoami', second);
  // „Ohne KI weiter“ while it takes long.
  await page.evaluate(() => { window.__modelFails = false; window.__modelSilent = true; });
  await tap('[data-do="new"]');
  await tap('[data-do="type"]');
  await lb.locator('.lb-roomname').fill('Linux Fundamentals');
  await lb.locator('.lb-notes').fill('pwd');
  await tap('[data-do="next"]');
  await tap('[data-do="skip"]');
  await tap('[data-do="save"]');
  const merged = await page.evaluate(() => JSON.parse(localStorage.getItem('logbook')).entries.filter((e) => e.room === 'Linux Fundamentals'));
  check('the same room on the same day is one entry', merged.length === 1 && merged[0].commands.some((c) => c.name === 'pwd') && merged[0].commands.some((c) => c.name === 'ls'), merged);
  await openRoom('Linux Fundamentals');
  await openPart('commands');
  check('a room opens with its commands', /chmod/.test(await part('commands').innerText()));
  await menu();
  check('editing and deleting are one tap away, quietly', await lb.locator('dialog[open] [data-do="edit"]').count() === 1 && /Eintrag löschen/.test(await lb.locator('dialog[open]').innerText()) && /Raum als Text kopieren/.test(await lb.locator('dialog[open]').innerText()), await lb.locator('dialog[open]').innerText());
  await back();
  await wait(400);
  await back();
  await wait(300);

  // A room known by its address, over two days, with a summary of the PC's.
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('logbook'));
    const entry = (id, days, more) => ({ id, room: 'defensivesecurityintro', date: Date.now() - days * 86_400_000, learned: [], commands: [], concepts: [], raw: '', ...more });
    data.entries.push(
      entry('d1', 2, { raw: 'TryHackMe | Defensive Security Intro\ntryhackme.com/room/defensivesecurityintro', learned: [{ text: 'Eine Firewall filtert Verkehr.', ai: true }], commands: [{ name: 'ping', flags: [], examples: [] }] }),
      entry('d2', 0, { learned: [{ text: 'Meine Notiz dazu.', ai: false }], commands: [{ name: 'ping', flags: [], examples: [] }] }),
    );
    data.rooms.push({ room: 'defensivesecurityintro', done: true, mark: 2, asked: 1, sum: { about: 'Es ging ums Verteidigen.', learned: ['Ein SOC überwacht Netze.'], of: 'x', asked: 1, by: 'online', left: 0, time: 1 } });
    localStorage.setItem('logbook', JSON.stringify(data));
    window.__modelSilent = true;
  });
  await page.reload();
  await wait(1500);
  await page.evaluate(() => { window.__modelSilent = true; });
  await sheet(page, 'logbook');
  await wait(700);
  check('the address name is shown as the page wrote it', (await lb.locator('.lb-room b').allTextContents()).includes('Defensive Security Intro'), await lb.locator('.lb-room b').allTextContents());
  check('one room for both days, the newest first', (await lb.locator('.lb-room[data-room="defensivesecurityintro"]').count()) === 1 && (await lb.locator('.lb-room').first().getAttribute('data-room')) === 'defensivesecurityintro' && /–/.test(await lb.locator('.lb-room').first().innerText()), await lb.locator('.lb-room').first().innerText());
  await openRoom('Defensive Security Intro');
  await openPart('know');
  await openPart('commands');
  const own = await part('know').innerText();
  check('with a summary, the model’s points on single days are not repeated', own.includes('Ein SOC überwacht Netze.') && own.includes('Meine Notiz dazu.') && !own.includes('Eine Firewall filtert') && !/Zum PC-Text/.test(await lb.innerText()), own);
  check('a command of two days stands once', (await lb.locator('.lb-cmd-head code').allTextContents()).join() === 'ping', await lb.locator('.lb-cmd-head code').allTextContents());
  await shot('logbuch-7-raum');
  await menu('Einträge nach Tagen');
  check('each day can be edited or deleted', (await lb.locator('dialog[open] .lb-day').count()) === 2 && (await lb.locator('dialog[open] [data-do="edit"]').count()) === 2);
  await lb.locator('dialog[open] [data-do="edit"]').first().click();
  await wait(400);
  check('editing shows the readable name', await lb.locator('.lb-roomname').inputValue() === 'Defensive Security Intro');
  await lb.locator('.lb-learned-field').fill('Meine Notiz dazu.\nUnd noch eine.');
  await tap('[data-do="save"]');
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('logbook')).entries.filter((e) => e.id === 'd2' || e.id === 'd1').map((e) => e.room));
  check('saving leaves the stored name as it was', kept.join() === 'defensivesecurityintro,defensivesecurityintro' && (await lb.locator('.tr-title h1').innerText()) === 'Defensive Security Intro', kept);
  check('and leads back to the room, as it was left', (await lb.locator('.lb-sec').evaluateAll((els) => els.map((el) => el.open).join())) === 'true,true,true');
  await menu('Einträge nach Tagen');
  await lb.locator('dialog[open] [data-do="drop"]').last().click();
  await wait(400);
  await lb.locator('dialog[open] button', { hasText: /^Löschen$/ }).click();
  await wait(500);
  check('one day goes, the room stays', (await page.evaluate(() => JSON.parse(localStorage.getItem('logbook')).entries.filter((e) => e.room === 'defensivesecurityintro').map((e) => e.id).join())) === 'd2' && /Defensive|defensive/.test(await lb.locator('.tr-title h1').innerText()));
  await back();
  await wait(300);
  await back();
  await wait(500);
  check('back leads out to the chat', !(await lb.isVisible()) && await page.evaluate(() => document.body.dataset.place) === 'talk' && !(await page.evaluate(() => document.querySelector('main').inert)));

  // A child is not offered it.
  await page.evaluate(() => { localStorage.setItem('age', 'kid'); });
  await page.reload();
  await wait(1500);
  await page.click('#title');
  await wait(600);
  check('up to 12 there is no Logbuch', !(await page.locator('.now-root [data-id="logbook"]').count()));

  check('no errors', !errors.length, errors);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
