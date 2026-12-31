// Phone and PC from end to end, on this computer: the app's page, whose "pc."
// messages go to the app's real Kotlin side (run by Java), which talks over the
// network to the Linux build of the program, whose own page holds the PC's
// logbook. Build both first:
//   (cd pc && npm install && node build.mjs)
//   (cd android && ./gradlew :app:testReleaseUnitTest)
//   node tests/pc/sync.mjs [folder for pictures of both pages]
// (Java finds the compiled Kotlin and two jars in the Gradle and Maven caches,
// or takes the class path from KOTLIN_CP.)

import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFile, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect, createServer as createTcp } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { extname, join, posix } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { loadPlaywright } from '../../pc/tools/playwright.mjs';
import { PATH_MAP, ROOM_PAGE, SCENES, TASK, render } from '../../pc/tools/shots.mjs';

const here = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const program = here('pc/dist/logbuch-linux');
const APP = here('chatbot');
const shotsOut = process.argv[2];
const root = mkdtempSync(join(tmpdir(), 'logbuch-sync-'));
const data = join(root, 'data');
const folder = join(root, 'Screenshots');
mkdirSync(folder);
if (shotsOut) mkdirSync(shotsOut, { recursive: true });

// ------------------------------------------------------------------ the parts

function jar(directory, pattern) {
  const found = readdirSync(directory, { recursive: true }).find((path) => pattern.test(path));
  if (!found) throw new Error(`nicht gefunden: ${pattern} in ${directory}`);
  return join(directory, found);
}
const classpath = process.env.KOTLIN_CP || [
  here('android/app/build/tmp/kotlin-classes/releaseUnitTest'),
  here('android/app/build/tmp/kotlin-classes/release'),
  jar(join(homedir(), '.gradle/caches/modules-2/files-2.1/org.jetbrains.kotlin/kotlin-stdlib'), /kotlin-stdlib-2\.4[\d.]*\.jar$/),
  jar(join(homedir(), '.m2/repository/org/robolectric'), /android-all-instrumented-14.*\.jar$/), // for org.json
].join(':');
if (!existsSync(program)) throw new Error('erst bauen: cd pc && node build.mjs');

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
let failed = 0;
const check = (ok, what, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}${ok || !detail ? '' : `  ${JSON.stringify(detail)}`}`);
  if (!ok) failed += 1;
};
async function until(test, ms = 30_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await test()) return true;
    await sleep(150);
  }
  return false;
}
const freePort = () => new Promise((done) => {
  const server = createTcp().listen(0, () => {
    const { port } = server.address();
    server.close(() => done(port));
  });
});
const listening = (port) => new Promise((done) => {
  const socket = connect(port, '127.0.0.1', () => { socket.end(); done(true); });
  socket.on('error', () => done(false));
});

const port = await freePort();
const running = new Set();
function start() {
  const child = spawn(program, ['-data', data, '-folder', folder, '-no-browser', '-print-url', '-grace', '3s', '-every', '200ms', '-sync-port', String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
  running.add(child);
  child.ended = new Promise((done) => child.on('exit', (code) => { running.delete(child); done(code); }));
  child.url = new Promise((done) => {
    createInterface({ input: child.stdout }).once('line', done);
    child.ended.then(() => done(''));
  });
  return child;
}

const phoneSide = spawn('java', ['-cp', classpath, 'com.hctresearch.chatbot.PcBridge', String(port)], { stdio: ['pipe', 'pipe', 'inherit'] });
running.add(phoneSide);
phoneSide.on('exit', () => running.delete(phoneSide));

const server = createServer((request, response) => {
  let name = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  if (name.endsWith('/')) name += 'index.html';
  readFile(join(APP, posix.normalize(name)), (error, body) => {
    const types = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml' };
    response.writeHead(error ? 404 : 200, { 'Content-Type': types[extname(name)] || 'application/octet-stream' });
    response.end(error ? '' : body);
  });
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));

const { chromium } = loadPlaywright();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const problems = [];
const watch = (page, who) => {
  page.on('pageerror', (error) => problems.push(`${who}: ${error}`));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(`${who}: ${message.text()}`); });
};

// ------------------------------------------------------------------ the phone

const phoneContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const phone = await phoneContext.newPage();
watch(phone, 'Handy');
const sent = [];
const prompts = []; // what the phone's model was asked
await phone.exposeFunction('toKotlin', (line) => {
  sent.push(JSON.parse(line));
  phoneSide.stdin.write(`${line}\n`);
});
createInterface({ input: phoneSide.stdout }).on('line', (line) => {
  phone.evaluate((message) => window.GemmaNative.onmessage({ data: message }), line).catch(() => {});
});
await phone.exposeFunction('modelAsked', (message) => prompts.push(message));
await phone.addInitScript(() => {
  if (!localStorage.getItem('age')) localStorage.setItem('age', 'adult');
  const later = (message) => setTimeout(() => window.GemmaNative.onmessage({ data: JSON.stringify(message) }), 20);
  window.GemmaNative = { postMessage(raw) {
    const m = JSON.parse(raw);
    if (m.type.startsWith('pc.')) window.toKotlin(raw);
    if (m.type === 'status') {
      later({ type: 'status', state: 'ready', engine: 'gemma' });
      later({ type: 'keys', wikipedia: false, elevenlabs: false, deepseek: false, openrouter: false, provider: 'gemma', openrouterModel: '' });
    }
    if (m.type === 'generate') {
      window.modelAsked(m);
      const room = 'WORUM:\nEs ging um die Grundlagen von Linux.\nGELERNT:\n- Man sieht sich mit ls in Ordnern um.';
      later({ type: 'token', id: m.id, text: m.system.includes('WORUM:') ? room : '[neutral] GELERNT:\n- Mit nmap findet man offene Ports.\n\nWISSEN:\nPort: Eine Tür eines Rechners.' });
      later({ type: 'done', id: m.id });
    }
  } };
});
await phone.goto(`http://127.0.0.1:${server.address().port}/`);
const lb = phone.locator('.lb');
const tap = async (selector) => { await lb.locator(selector).first().click(); await sleep(350); };
const openLogbook = async () => {
  await phone.click('#title');
  await phone.click('.now-root [data-id="logbook"]');
  await lb.waitFor({ state: 'visible' });
  await sleep(400);
};
const menu = async (label) => {
  await tap('.tr-head [aria-label="Mehr"]');
  await lb.locator('dialog[open] button', { hasText: label }).click();
  await sleep(500);
};
const phoneStore = () => phone.evaluate(() => JSON.parse(localStorage.getItem('logbook') || '{"entries":[],"cards":[]}'));
const phoneRooms = async () => (await phoneStore()).entries.map((entry) => entry.room).sort();
const phoneEntry = async (room) => (await phoneStore()).entries.find((entry) => entry.room === room);
async function newEntry(room, notes) {
  await tap('[data-do="new"]');
  if (await lb.locator('[data-do="type"]').count()) await tap('[data-do="type"]');
  await lb.locator('.lb-roomname').fill(room);
  await lb.locator('.lb-notes').fill(notes);
  await tap('[data-do="next"]');
  await lb.locator('[data-do="save"]').click();
  await sleep(500);
}
const syncNow = async () => {
  await menu('PC-Verbindung');
  await tap('dialog[open] [data-do="sync"]');
  await phone.keyboard.press('Escape');
  await sleep(300);
};
const shut = async () => {
  await phone.evaluate(() => document.querySelector('.lb dialog[open]')?.close());
  await sleep(400);
};

// ------------------------------------------------------------------ the PC

let app = start();
let pcContext;
let pc;
const outside = [];
async function pcWindow() {
  const url = await app.url;
  pcContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  pcContext.on('request', (request) => {
    const to = request.url();
    if (!to.startsWith(new URL(url).origin) && !to.startsWith('blob:') && !to.startsWith('data:')) outside.push(to);
  });
  pc = await pcContext.newPage();
  watch(pc, 'PC');
  await pc.goto(url);
  await pc.waitForSelector('#content > *');
}
const book = () => {
  try {
    return JSON.parse(readFileSync(join(data, 'logbuch.json'), 'utf8'));
  } catch {
    return { shots: [], notes: {}, cards: [], extra: {} };
  }
};
const pcRoom = (room) => pc.locator(`article[data-room="${room}"]`); // opened
const pcCard = (room) => pc.locator(`.lb-room[data-room="${room}"]`); // in the list
const pcTab = (name) => pc.locator(`nav [data-tab="${name}"]`);
const toRoom = async (room) => {
  if (await pcRoom(room).count()) return;
  await pcTab('rooms').click();
  await pcCard(room).click();
  await pcRoom(room).waitFor();
};
const pcSec = (id) => pc.locator(`.lb-sec[data-sec="${id}"]`);
const pcNote = (room) => pc.locator(`textarea[aria-label="Was ich gelernt habe: ${room}"]`);
const pcText = () => pc.locator('#content').innerText();
// (A phone's room opens its menu, then the editor.)
const editRoom = async (room) => {
  await lb.locator('.lb-room', { hasText: room }).click();
  await sleep(400);
  await menu('Bearbeiten');
};
// On an empty logbook nothing is typed beforehand: an entry is opened, named, ended.
const setRoom = async (room) => {
  await pc.locator('[data-do="new"]').click();
  await pc.locator('[data-do="name"]').click();
  await pc.locator('dialog input').fill(room);
  await pc.locator('dialog button', { hasText: 'Speichern' }).click();
  await pc.locator('[data-do="end"]').click();
  await pcRoom(room).waitFor();
};

try {
  await pcWindow();

  // ---- something on each side before they know each other
  await setRoom('Linux Grundlagen');
  await pcNote('Linux Grundlagen').fill('ls zeigt Dateien.\nsudo -l zeigt meine Rechte.');
  const pictures = await render(join(root, 'pictures'), SCENES.filter((scene) => scene.name === 'attackbox-jetbrains-14'));
  copyFileSync(pictures['attackbox-jetbrains-14'], join(folder, 'Screenshot (1).png'));
  check(await until(() => book().shots.length === 1, 60_000), 'PC: ein Screenshot ist eingetragen');
  await pcTab('knowledge').click();
  await pc.locator('#new-card').click();
  await pc.locator('.card-title').fill('SSH');
  await pc.locator('textarea[aria-label="So funktioniert es"]').fill('Fernzugriff auf einen Rechner.');
  await pcTab('rooms').click();
  await openLogbook();
  await newEntry('Nmap Basics', '$ nmap -sV 10.10.10.10');
  check((await phoneRooms()).join() === 'Nmap Basics', 'Handy: ein Eintrag ist gespeichert', await phoneRooms());

  // ---- off until chosen
  check(!(await listening(port)), 'ohne „Handy verbinden“ lauscht nichts im Netz');
  check((await pc.locator('#phone').innerText()) === 'Handy verbinden', 'PC: Knopf „Handy verbinden“');
  await pc.locator('#phone').click();
  await pc.locator('#pair').click();
  await pc.locator('.code').waitFor();
  const code = await pc.locator('.code').innerText();
  check(/^[A-HJKMNP-Z2-9]{4}(-[A-HJKMNP-Z2-9]{4}){2}$/.test(code), 'PC zeigt einen Code aus 12 Zeichen', code);
  if (shotsOut) await pc.screenshot({ path: join(shotsOut, 'pc-code.png') });
  check(await listening(port), 'jetzt lauscht der PC');

  // ---- wrong code, then the right one, found by itself
  await menu('Mit dem PC verbinden');
  await lb.locator('.lb-code').fill(code === 'ABCD-EFGH-JKMN' ? 'ABCD-EFGH-JKMM' : 'ABCD-EFGH-JKMN');
  await tap('[data-do="connect"]');
  check(await until(async () => /Der Code passt nicht/.test(await lb.innerText())), 'falscher Code: das Handy sagt es');
  await lb.locator('.lb-code').fill(code.toLowerCase());
  if (shotsOut) await phone.screenshot({ path: join(shotsOut, 'handy-code.png') });
  await tap('[data-do="connect"]');
  check(await until(async () => /Verbunden mit/.test(await lb.locator('dialog[open]').innerText())), 'gekoppelt, der PC wurde von selbst gefunden', await lb.innerText());
  check(await until(async () => (await phoneRooms()).length === 2), 'Handy hat den Raum vom PC', await phoneRooms());
  check(await until(async () => (await pcCard('Nmap Basics').count()) === 1), 'PC hat den Raum vom Handy', await pcText());
  check(await until(async () => /Verbunden mit Testhandy/.test(await pc.locator('dialog').innerText()) && /Zuletzt abgeglichen/.test(await pc.locator('dialog').innerText())), 'PC sagt, mit wem und wann');
  if (shotsOut) {
    await pc.screenshot({ path: join(shotsOut, 'pc-verbunden.png') });
    await phone.screenshot({ path: join(shotsOut, 'handy-verbunden.png') });
  }
  await pc.locator('dialog button', { hasText: 'Fertig' }).click();
  await shut();
  const fromPc = await phoneEntry('Linux Grundlagen');
  check(fromPc.learned.map((each) => each.text).join('|') === 'ls zeigt Dateien.|sudo -l zeigt meine Rechte.' && fromPc.commands.some((each) => each.name === 'hydra'), 'mit Gelerntem und den Befehlen vom Screenshot', fromPc);
  check((await phoneStore()).cards[0]?.title === 'SSH', 'die Wissenskarte vom PC ist am Handy');
  await toRoom('Nmap Basics');
  const nmap = pcRoom('Nmap Basics');
  check((await pcNote('Nmap Basics').inputValue()) === 'Mit nmap findet man offene Ports.' && /von der KI, bitte prüfen/.test(await nmap.innerText()), 'PC zeigt, was die KI am Handy schrieb, als solches');
  check(/Ports offen|Netzwerk|Rechner/i.test(await nmap.locator('.lb-cmds').innerText()), 'PC erklärt den Befehl aus dem Wörterbuch', await nmap.locator('.lb-cmds').innerText());
  check(/Mit dem PC abgeglichen/.test(await lb.locator('.lb-sync').innerText()), 'Handy: eine Zeile sagt, wann');
  if (shotsOut) {
    await phone.screenshot({ path: join(shotsOut, 'handy-raeume.png') });
    await pcTab('rooms').click();
    await sleep(500);
    await pc.screenshot({ path: join(shotsOut, 'pc-raeume.png') });
  }

  // ---- the phone's model summarises what was made on the PC
  await toRoom('Linux Grundlagen');
  const linuxNote = await pcNote('Linux Grundlagen').inputValue();
  const linuxCard = pcRoom('Linux Grundlagen');
  check(await until(async () => /Mit nmap findet man offene Ports\./.test(await pcSec('know').innerText()), 20_000), 'der PC-Eintrag hat eine Zusammenfassung vom Handy', await linuxCard.innerText());
  check((await pcSec('know').locator('.lb-ai').count()) === 1, 'markiert, einmal für den ganzen Teil', await pcSec('know').innerText());
  check((await pcNote('Linux Grundlagen').inputValue()) === linuxNote, '„Was ich gelernt habe“ bleibt unberührt');
  const about = prompts.find((each) => each.text.includes('hydra'));
  check(about && !about.image && /NOTIZEN:/.test(about.text), 'an das Modell ging der gelesene Text, kein Bild', about?.text.slice(0, 200));

  // ---- a finished room
  await linuxCard.getByRole('button', { name: 'Room abgeschlossen' }).click();
  check(await until(async () => /Die Zusammenfassung schreibt dein Handy/.test(await linuxCard.innerText())), 'PC: die Zusammenfassung schreibt das Handy', await linuxCard.innerText());
  await syncNow();
  check(await until(async () => /Es ging um die Grundlagen von Linux\./.test(await linuxCard.innerText()), 20_000), 'nach dem Treffen steht sie am PC', await linuxCard.innerText());
  const finished = [await pcSec('content').innerText(), await pcSec('know').innerText(), await pcSec('commands').innerText()];
  check(/Es ging um die Grundlagen/.test(finished[0]) && /Man sieht sich mit ls in Ordnern um\./.test(finished[1]) && /hydra\s+Probiert/.test(finished[2]) && /von der KI am Handy/.test(finished[0]), 'mit Worum, Gelerntem und Befehlen aus dem Wörterbuch', finished);
  check(!/Mit nmap findet man/.test(finished[1]), 'mit Zusammenfassung des Raums steht die des Eintrags nicht daneben', finished[1]);
  check(book().rooms && Object.values(book().rooms)[0]?.done === true, 'gespeichert am PC');
  await lb.locator('.lb-room', { hasText: 'Linux Grundlagen' }).click();
  await sleep(400);
  const onPhone = await lb.innerText();
  await tap('.tr-head [aria-label="Mehr"]');
  const offered = await lb.locator('dialog[open]').innerText();
  await shut();
  check(/Es ging um die Grundlagen von Linux\./.test(onPhone) && /Abgeschlossen/.test(onPhone) && /Room wieder öffnen/.test(offered), 'und am Handy', [onPhone, offered]);
  if (shotsOut) {
    await phone.screenshot({ path: join(shotsOut, 'handy-raum.png') });
    await pc.setViewportSize({ width: 1440, height: 900 });
    await sleep(900);
    await pc.screenshot({ path: join(shotsOut, 'pc-raum.png') });
    await pc.setViewportSize({ width: 1280, height: 900 });
  }

  // ---- with an online model it is said, on both
  await phone.evaluate(() => window.GemmaNative.onmessage({ data: JSON.stringify({ type: 'keys', wikipedia: false, elevenlabs: false, deepseek: false, openrouter: true, provider: 'openrouter', openrouterModel: 'x' }) }));
  await tap('[data-do="rewrite"]');
  check(await until(async () => /von einer Online-KI/.test(await lb.locator('.lb-sum').innerText()), 20_000), 'neu geschrieben, jetzt von der Online-KI', await lb.locator('.lb-sum').innerText());
  check(/gelesene Text \(nie die Bilder\) an dein Online-Modell/.test(await lb.innerText()), 'das Handy sagt, dass Text an das Online-Modell geht');
  await phone.evaluate(() => window.appBack());
  await sleep(400);
  await syncNow();
  check(await until(async () => /von einer Online-KI/.test(await pcSec('content').innerText()), 20_000), 'der PC sagt, dass eine Online-KI schrieb');
  await phone.evaluate(() => window.GemmaNative.onmessage({ data: JSON.stringify({ type: 'keys', wikipedia: false, elevenlabs: false, deepseek: false, openrouter: false, provider: 'gemma', openrouterModel: '' }) }));

  // ---- a change on the phone arrives by itself
  await editRoom('Nmap Basics');
  await lb.locator('.lb-learned-field').fill('Mit nmap findet man offene Ports.\nAm Handy ergänzt.');
  await tap('[data-do="save"]');
  await toRoom('Nmap Basics');
  check(await until(async () => (await pcNote('Nmap Basics').inputValue()).includes('Am Handy ergänzt.'), 10_000), 'Änderung am Handy kommt von selbst am PC an');

  // ---- a change on the PC arrives when the Logbuch opens
  await pcNote('Nmap Basics').fill('Mit nmap findet man offene Ports.\nAm Handy ergänzt.\nAm PC ergänzt.');
  await phone.evaluate(() => window.appBack());
  await phone.evaluate(() => window.appBack());
  await sleep(500);
  await openLogbook();
  check(await until(async () => (await phoneEntry('Nmap Basics')).learned.length === 3, 10_000), 'Änderung am PC kommt beim Öffnen am Handy an');
  // ---- both change the same
  await toRoom('Linux Grundlagen');
  await pcNote('Linux Grundlagen').fill('ls zeigt Dateien.\nVom PC.');
  const linux = await phoneEntry('Linux Grundlagen');
  await editRoom('Linux Grundlagen');
  await lb.locator('.lb-learned-field').fill(`${linux.learned.map((each) => each.text).join('\n')}\nVom Handy.`);
  await tap('[data-do="save"]');
  check(await until(async () => {
    const mine = (await phoneEntry('Linux Grundlagen')).learned.map((each) => each.text);
    const theirs = await pcNote('Linux Grundlagen').inputValue();
    return ['Vom PC.', 'Vom Handy.'].every((each) => mine.includes(each) && theirs.includes(each));
  }, 40_000), 'beide geändert: beide Texte bleiben, auf beiden Seiten', [await phoneEntry('Linux Grundlagen'), await pcNote('Linux Grundlagen').inputValue()]);
  await phone.evaluate(() => window.appBack());
  await sleep(400);

  // ---- the PC changes an entry that is open for editing on the phone
  await editRoom('Nmap Basics');
  await toRoom('Nmap Basics');
  const open = await lb.locator('.lb-learned-field').inputValue();
  await lb.locator('.lb-learned-field').fill(`${open}\nBeim Bearbeiten getippt.`);
  await pcNote('Nmap Basics').fill(`${await pcNote('Nmap Basics').inputValue()}\nZwischendurch am PC.`);
  await sleep(500);
  await phone.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await until(async () => (await phoneEntry('Nmap Basics')).learned.some((each) => each.text === 'Zwischendurch am PC.'), 10_000);
  check((await lb.locator('.lb-learned-field').inputValue()).includes('Beim Bearbeiten getippt.'), 'was man gerade tippt, bleibt stehen');
  await tap('[data-do="save"]');
  check(await until(async () => {
    const theirs = await pcNote('Nmap Basics').inputValue();
    return ['Beim Bearbeiten getippt.', 'Zwischendurch am PC.'].every((each) => theirs.includes(each));
  }, 10_000), 'nach dem Speichern steht beides da', await pcNote('Nmap Basics').inputValue());
  await phone.evaluate(() => window.appBack());
  await sleep(400);

  // ---- deleted stays deleted
  await toRoom('Linux Grundlagen');
  await pcRoom('Linux Grundlagen').locator('[aria-label="Mehr"]').click();
  await pc.getByRole('button', { name: 'Linux Grundlagen löschen' }).click();
  await pc.locator('dialog button', { hasText: 'Löschen' }).click();
  await syncNow();
  check(await until(async () => (await phoneRooms()).join() === 'Nmap Basics'), 'am PC gelöscht: auch am Handy weg', await phoneRooms());
  await newEntry('Wegwerfraum', '$ ls -la');
  check(await until(async () => (await pcCard('Wegwerfraum').count()) === 1), 'neuer Eintrag kommt an');
  await lb.locator('.lb-room', { hasText: 'Wegwerfraum' }).click();
  await menu('Eintrag löschen');
  await lb.locator('dialog[open] button', { hasText: /^Löschen$/ }).click();
  check(await until(async () => (await pcCard('Wegwerfraum').count()) === 0), 'am Handy gelöscht: auch am PC weg');
  await syncNow();
  await syncNow();
  check((await phoneRooms()).join() === 'Nmap Basics' && !(await pcText()).includes('Wegwerfraum') && !(await pcText()).includes('Linux Grundlagen ls'), 'nichts kommt wieder');

  // ---- nothing to do: only one word goes over
  const before = JSON.stringify(book());
  await syncNow();
  await sleep(500);
  check(JSON.stringify(book()) === before, 'ohne Änderung wird nichts angefasst');

  // ---- PC closed, then open again: caught up
  await pc.close();
  await pcContext.close();
  check(await Promise.race([app.ended, sleep(15_000).then(() => 'läuft')]) === 0, 'PC-Fenster zu: das Programm endet');
  await newEntry('Unterwegs', '$ whoami');
  await menu('PC-Verbindung');
  check(await until(async () => /PC nicht gefunden/.test(await lb.locator('dialog[open]').innerText())), 'ohne PC: ein klarer Grund', await lb.innerText());
  if (shotsOut) await phone.screenshot({ path: join(shotsOut, 'handy-nicht-gefunden.png') });
  await shut();
  check(/Kein Abgleich mit dem PC seit/.test(await lb.locator('.lb-sync').innerText()), 'und seit wann', await lb.locator('.lb-sync').innerText());
  app = start();
  await pcWindow();
  await syncNow();
  check(await until(async () => (await pcCard('Unterwegs').count()) === 1), 'später nachgeholt, ohne neuen Code');
  check(await until(async () => /Mit dem PC abgeglichen/.test(await lb.locator('.lb-sync').innerText())), 'und der Grund ist wieder weg');

  // ---- at the start of the app, and when it comes back, without the Logbuch
  await toRoom('Unterwegs');
  await pcNote('Unterwegs').fill('Beim App-Start abgeholt.');
  await sleep(500);
  await phone.reload();
  check(await until(async () => (await phoneEntry('Unterwegs'))?.learned.some((each) => each.text === 'Beim App-Start abgeholt.'), 10_000) && !(await lb.isVisible().catch(() => false)), 'beim Start der App abgeglichen, ohne das Logbuch zu öffnen');
  await pcNote('Unterwegs').fill('Beim Zurückkommen abgeholt.');
  await sleep(500);
  await phone.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  check(await until(async () => (await phoneEntry('Unterwegs'))?.learned.some((each) => each.text === 'Beim Zurückkommen abgeholt.'), 10_000), 'und beim Zurückkommen');
  await openLogbook();

  // ---- „Trennen“ on the phone
  await menu('PC-Verbindung');
  await tap('dialog[open] [data-do="forget"]');
  await lb.locator('dialog[open] button', { hasText: 'Trennen' }).click();
  check(await until(() => !existsSync(join(data, 'handy.json'))) && await until(async () => !(await listening(port))), 'Trennen am Handy: der PC vergisst das Handy und lauscht nicht mehr');
  check((await phoneRooms()).length === 2, 'die Einträge bleiben');

  // ---- again, with the address typed; then „Trennen“ on the PC
  await pc.locator('#phone').click();
  await pc.locator('#pair').click();
  const second = await pc.locator('.code').innerText();
  await shut();
  await menu('Mit dem PC verbinden');
  await lb.locator('.lb-code').fill(second);
  await tap('[data-do="address"]');
  await lb.locator('input[aria-label="Adresse vom PC"]').fill(`127.0.0.1:${port}`);
  await tap('[data-do="connect"]');
  check(await until(async () => /Verbunden mit/.test(await lb.locator('dialog[open]').innerText())), 'neu gekoppelt mit eingetippter Adresse', await lb.innerText());
  await shut();
  await pc.locator('dialog button', { hasText: 'Trennen' }).click();
  await pc.locator('dialog button', { hasText: 'Trennen' }).last().click();
  check(await until(async () => !(await listening(port))) && !existsSync(join(data, 'handy.json')), 'Trennen am PC: Schlüssel weg, nichts lauscht');
  await menu('PC-Verbindung');
  await tap('dialog[open] [data-do="sync"]');
  check(await until(async () => /PC nicht gefunden/.test(await lb.locator('dialog[open]').innerText())), 'das Handy sagt, dass es den PC nicht findet');
  await pcTab('rooms').click();
  check((await phoneRooms()).length === 2 && (await pcCard('Nmap Basics').count()) === 1, 'auch danach nichts verloren');

  // ---- „Neuer Eintrag“ with a task's text alone, and Path, Module, Room
  await shut();
  await menu('PC-Verbindung');
  await tap('dialog[open] [data-do="forget"]');
  await lb.locator('dialog[open] button', { hasText: 'Trennen' }).click();
  await shut();
  await pc.locator('#phone').click();
  await pc.locator('#pair').click();
  const third = await pc.locator('.code').innerText();
  await pc.locator('dialog button', { hasText: 'Fertig' }).click().catch(() => {});
  await menu('Mit dem PC verbinden');
  await lb.locator('.lb-code').fill(third);
  await tap('[data-do="address"]');
  await lb.locator('input[aria-label="Adresse vom PC"]').fill(`127.0.0.1:${port}`);
  await tap('[data-do="connect"]');
  await until(async () => /Verbunden mit/.test(await lb.locator('dialog[open]').innerText()));
  await shut();
  await pc.evaluate(() => document.querySelector('dialog[open]')?.close());

  const scenes = await render(join(root, 'more'), [TASK, ROOM_PAGE, PATH_MAP]);
  const taken = (name) => until(() => book().shots.some((each) => each.file === name), 60_000);
  await pcTab('rooms').click();
  if (await pc.locator('.lb-view').count()) await pc.locator('.lb-view .back').click();
  await pc.locator('[data-do="new"]').click();
  copyFileSync(scenes['task-page'], join(folder, 'Screenshot (8).png'));
  await taken('Screenshot (8).png');
  const task = book().shots.find((each) => each.file === 'Screenshot (8).png');
  check(task.status === 'filed' && task.room === 'Offensive Security Intro' && task.commands.length === 0, 'PC: ein Eintrag nur aus einer Aufgabe, ohne Befehle', task);
  await syncNow();
  check(await until(async () => Boolean(await phoneEntry('Offensive Security Intro'))), 'er kommt am Handy an', await phoneRooms());
  const asked = prompts.length;
  await pc.locator('[data-do="finish-entry"]').click();
  await syncNow();
  const own = pcRoom('Offensive Security Intro');
  check(await until(async () => /Es ging um die Grundlagen von Linux\./.test(await own.innerText()), 30_000), 'und bekommt dort seine Zusammenfassung', await own.innerText().catch(() => ''));
  check(prompts.slice(asked).some((each) => /outsmart an attacker/i.test(each.text)), 'aus dem Text der Aufgabe', prompts.slice(asked).map((each) => each.text.slice(0, 80)));

  await pcTab('rooms').click();
  if (await pc.locator('.lb-view').count()) await pc.locator('.lb-view .back').click();
  await pc.locator('[data-do="new"]').click();
  copyFileSync(scenes['room-crumbs'], join(folder, 'Screenshot (9).png'));
  await taken('Screenshot (9).png');
  copyFileSync(scenes['path-map'], join(folder, 'Screenshot (10).png'));
  await taken('Screenshot (10).png');
  await pc.locator('[data-do="end"]').click();
  await syncNow();
  const places = async () => Object.values((await phoneStore()).places ?? {});
  check(await until(async () => (await places()).some((each) => each.room === 'Search Skills' && each.path === 'Cyber Security 101') && (await places()).some((each) => each.no === 2)), 'Path, Module und Room kommen am Handy an', await places());
  await lb.locator('[data-tab="rooms"]').click();
  await sleep(600);
  const grouped = await lb.innerText();
  check(/Path\s+Cyber Security 101[\s\S]*Module 1\s+Start Your Cyber Security Journey[\s\S]*Offensive Security Intro[\s\S]*Search Skills[\s\S]*Ohne Path[\s\S]*Nmap Basics/.test(grouped), 'Handy: nach Path und Module geordnet, der Rest ruhig darunter', grouped);
  if (shotsOut) await phone.screenshot({ path: join(shotsOut, 'handy-paths.png') });
  await pcTab('rooms').click();
  if (await pc.locator('.lb-view').count()) await pc.locator('.lb-view .back').click();
  await pc.setViewportSize({ width: 1440, height: 900 });
  await sleep(6000); // (the word about what was filed goes)
  if (shotsOut) await pc.screenshot({ path: join(shotsOut, 'pc-paths.png') });
  const settled = JSON.stringify([book(), await phoneStore()]);
  await syncNow();
  await syncNow();
  await sleep(500);
  check(JSON.stringify([book(), await phoneStore()]) === settled, 'danach ändert sich nichts mehr, nichts doppelt');

  check(outside.length === 0, 'PC-Seite: keine Anfrage nach draußen', outside.slice(0, 3));
  check(problems.length === 0, 'keine Fehler in den Seiten', problems.slice(0, 4));
} catch (error) {
  console.log(`FAIL  ${error.stack}`);
  failed += 1;
  if (shotsOut) await phone.screenshot({ path: join(shotsOut, 'fehler.png') }).catch(() => {});
  console.log((await lb.innerText().catch(() => '')).slice(0, 600), JSON.stringify(sent.slice(-4).map((m) => m.type)));
} finally {
  await browser.close();
  for (const child of running) child.kill();
  server.close();
  rmSync(root, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
