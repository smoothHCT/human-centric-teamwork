// /Übersetzen, "Sprechen", on a simulated phone (390x844). Serve chatbot/ first:
//   python3 -m http.server 8765 -d chatbot
//   NODE_PATH=$(npm root -g) node tests/web/tr-sprechen.js
// words.js, history.js, checks.js, panels.js and lesen.js are stood in for, so
// that only "Sprechen" is tested; with REAL=1 the app's own are used and the
// checks that look into the stand-ins are left out. OUT=dir saves screenshots.
const { chromium } = require('playwright');

const PORT = process.env.PORT || 8765;
const REAL = Boolean(process.env.REAL);
const OUT = process.env.OUT;

const STANDINS = {
  'words.js': `
    export const PACKS = [];
    export const createWords = () => ({
      packs: () => [1, 2, 3, 4].map((id) => ({ id, name: 'P' + id, on: window.__packs === undefined || id <= window.__packs })),
      async translate(texts, from, to, translate) {
        const result = await translate(texts, from, to);
        return { ...result, used: texts.map((text, i) => (text.includes('Hausmeister')
          ? [{ term: 'Hausmeister', target: 'conserje', kept: result.texts[i].includes('conserje') }] : [])) };
      },
    });`,
  'history.js': `
    export function createHistory() {
      const all = new Map();
      let n = 0;
      const unsaved = new Map();
      window.__history = all;
      return {
        list: () => [...all.values()],
        get: (id) => all.get(id) ?? null,
        start({ me, other }) { const id = 'c' + ++n; unsaved.set(id, { id, title: 'Gespräch', me, other, turns: [] }); return { id }; },
        add(id, turn) { const c = all.get(id) ?? unsaved.get(id); if (!c) return; all.set(id, c); c.turns.push(turn); },
        rename() {}, remove(id) { all.delete(id); unsaved.delete(id); }, clear() { all.clear(); }, setSummary() {}, text: () => '', html: () => '',
      };
    }`,
  'checks.js': `
    const list = (text) => text.match(/\\d+/g) ?? [];
    export function numbers(source, target) {
      const a = list(source), b = list(target);
      const missing = a.filter((x) => !b.includes(x)), extra = b.filter((x) => !a.includes(x));
      return { has: a.length + b.length > 0, ok: !missing.length && !extra.length, missing, extra };
    }
    export const dates = (text) => (/14\\. Mai/.test(text) ? [{ label: '14. Mai', iso: '2027-05-14', time: '10:30' }] : []);`,
  'panels.js': `
    export function createPanels(ctx) {
      const el = document.createElement('div');
      el.className = 'tr-panels';
      el.hidden = true;
      window.__ctx = ctx;
      window.__panels = [];
      window.__closePanel = () => { el.hidden = true; };
      return { el, open(name, arg) { window.__panels.push(name); el.hidden = false; }, back() { if (el.hidden) return false; el.hidden = true; return true; }, close() {} };
    }`,
  'lesen.js': `
    export function createReading() {
      const el = document.createElement('div');
      el.textContent = 'Lesen';
      return { el, show() {}, hide() {}, back: () => false };
    }`,
};

// The phone: translates from a small table, reads aloud, hears what the test says.
function phone() {
  const SENTENCES = {
    'Mein Termin ist am 14. Mai um 10:30 Uhr.': 'Mi cita es el 14 de mayo a las 10:30.',
    'Son 45 euros, por favor.': 'Das macht 54 Euro, bitte.',
    'Wo muss ich unterschreiben?': '¿Dónde tengo que firmar?',
    'Abajo a la derecha, por favor.': 'Unten rechts, bitte.',
    'Wo ist der Hausmeister?': '¿Dónde está el administrador?',
    'Wo unterschreibe ich?': '¿Dónde firmo?',
    'Das Gespräch wird auf diesem Handy gespeichert.': 'La conversación se guarda en este teléfono.',
    'Nicht speichern': 'No guardar',
    'Das Gespräch wird nicht gespeichert.': 'La conversación no se guarda.',
  };
  window.__log = [];
  window.__phone = { hold: false, fail: false, download: false, sayTime: 250, answer: '[happy] „Wo unterschreibe ich?“', think: 30 };
  const emit = (m) => window.GemmaNative.onmessage({ data: JSON.stringify(m) });
  window.__emit = emit;
  window.GemmaNative = {
    postMessage(raw) {
      const m = JSON.parse(raw);
      window.__log.push(m);
      const later = (ms, fn) => setTimeout(fn, ms);
      if (m.type === 'status') later(20, () => emit({ type: 'status', state: 'ready' }));
      if (m.type === 'tr.translate') {
        const card = m.texts.length === 3;
        if (!card && window.__phone.download) later(20, () => emit({ type: 'tr.downloading', id: m.id, langs: ['es'] }));
        if (!card && window.__phone.fail) later(40, () => emit({ type: 'tr.error', id: m.id, message: 'Die Sprache konnte nicht geladen werden.' }));
        else if (card || !window.__phone.hold) later(60, () => emit({ type: 'tr.translated', id: m.id, from: m.from, texts: m.texts.map((t) => SENTENCES[t] ?? `${m.to}: ${t}`) }));
      }
      if (m.type === 'tr.say') later(window.__phone.sayTime, () => emit({ type: 'tr.said', id: m.id }));
      if (m.type === 'generate') {
        const words = window.__phone.answer.split(' ');
        words.forEach((word, i) => later(window.__phone.think * (i + 1), () => emit({ type: 'token', id: m.id, text: (i ? ' ' : '') + word })));
        later(window.__phone.think * (words.length + 1), () => emit({ type: 'done', id: m.id }));
      }
    },
  };
}

(async () => {
  const browser = await chromium.launch();
  let failed = 0;
  let passed = 0;
  const errors = [];
  const check = (name, ok, extra) => { ok ? passed++ : failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`, ok ? '' : JSON.stringify(extra ?? '')); };
  const standinCheck = (name, ok, extra) => { if (!REAL) check(name, ok, extra); };

  async function open({ width = 390, height = 844, scheme = 'light', prefs = null } = {}) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: scheme });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    if (!REAL) {
      for (const [name, body] of Object.entries(STANDINS)) {
        await page.route(`**/translate/${name}`, (route) => route.fulfill({ contentType: 'text/javascript', body }));
      }
    }
    await page.addInitScript(phone);
    await page.addInitScript((kept) => {
      localStorage.setItem('age', 'adult');
      if (kept) localStorage.setItem('translate.prefs', JSON.stringify(kept));
    }, prefs);
    await page.goto(`http://localhost:${PORT}/`);
    await page.waitForTimeout(1200);
    await page.evaluate(() => document.documentElement.style.setProperty('--top', '34px'));
    await page.click('#input');
    await page.fill('#input', '/übersetzen');
    await page.click('#send');
    await page.waitForSelector('.tr-speak .tr-lang');
    const ok = page.locator('.tr-note-first button');
    if (await ok.count()) await ok.click();
    return page;
  }

  const page = await open();
  const shot = async (name, p = page) => { if (OUT) { await p.waitForTimeout(450); await p.screenshot({ path: `${OUT}/${name}.png` }); } };
  const log = (type) => page.evaluate((t) => window.__log.filter((m) => m.type === t), type);
  const clear = () => page.evaluate(() => { window.__log.length = 0; });
  const set = (values) => page.evaluate((v) => Object.assign(window.__phone, v), values);
  const emit = (m) => page.evaluate((v) => window.__emit(v), m);
  const text = (selector) => page.locator(selector).first().textContent();
  const count = (selector) => page.locator(selector).count();
  const view = () => page.getAttribute('.tr-speak', 'data-view');
  const turns = () => page.evaluate(() => [...(window.__history?.values() ?? [])].flatMap((c) => c.turns));
  const wait = (ms = 200) => page.waitForTimeout(ms);
  // Face to face lies over the screen and has its own buttons.
  const mic = async (who) => page.click(`.tr-speak ${(await count('.tr-facing.tr-open')) ? '.tr-facing ' : ''}.tr-mic[data-who="${who}"]`);
  const say = async (who, words, { final = true } = {}) => {
    await mic(who);
    await emit({ type: 'mic', state: 'listening', level: 0.6, onDevice: true });
    await emit({ type: 'heard', text: words.slice(0, 8), final: false });
    if (!final) return;
    await emit({ type: 'heard', text: words, final: true });
    await emit({ type: 'mic', state: 'off', error: '' });
    await wait(250);
  };
  const last = '.tr-turn:not(.tr-live) >> nth=-1';
  const chip = (label) => page.locator(last).locator('.tr-chip', { hasText: label });
  // What is not needed all the time waits behind the three dots.
  const act = async (label) => {
    if (!(await chip(label).count())) await page.locator(last).locator('[aria-label="Mehr zu diesem Satz"]').click();
    await chip(label).click();
  };
  const language = (who) => text(`.tr-lang[data-who="${who}"] span`);
  const tabsShown = () => page.isVisible('.tr-tabs');
  // Where the big button is, and whether its wave moves.
  const place = () => page.evaluate(() => { const r = document.querySelector('.tr-talk').getBoundingClientRect(); return `${Math.round(r.x + r.width / 2)},${Math.round(r.y + r.height / 2)}`; });
  const moves = async (ms = 250) => {
    // (The wave is particles drawn over the button: what is seen there counts.)
    // (On the other tabs there must be no wave at all: the button is not marked.)
    if (await page.evaluate(() => document.querySelector('.tr-tabs').dataset.on !== 'speak')) return page.evaluate(() => Boolean(document.querySelector('.tr-dock .tr-talk.tr-seen')));
    const button = page.locator('.tr-dock .tr-talk');
    const picture = async () => (await page.screenshot({ clip: await button.boundingBox(), animations: 'allow' })).toString('base64');
    const first = await picture();
    await wait(ms);
    return first !== await picture();
  };

  // ---- the start
  check('start: my language on the left, the other one on the right', (await language('me')) === 'Deutsch' && (await language('other')) === 'Español');
  check('both microphones say that Google translates', await count('.tr-mic[aria-label$="mit Google übersetzen"]') === 2);
  check('the two tabs are there', await tabsShown());
  standinCheck('packs are counted', (await text('button.tr-packs')).includes('4 Pakete'));
  check('the wave moves at rest', await moves());
  await shot('start-light');

  await page.click('.tr-lang[data-who="other"]');
  await page.locator('.tr-sheet .tr-row', { hasText: 'Französisch' }).click();
  await wait();
  check('tapping a language changes it', (await language('other')) === 'Français');
  await page.click('.tr-lang[data-who="other"]');
  await page.locator('.tr-sheet .tr-row', { hasText: 'Deutsch' }).click();
  await wait();
  check('choosing my language for the other swaps them', (await language('other')) === 'Deutsch' && (await language('me')) === 'Français');
  await page.click('.tr-langs [aria-label="Sprachen tauschen"]');
  check('swap', (await language('other')) === 'Français');
  await page.click('.tr-lang[data-who="other"]');
  await page.locator('.tr-sheet .tr-row', { hasText: 'Spanisch' }).click();
  await wait();

  if (!REAL) {
    await page.click('button.tr-packs');
    await page.evaluate(() => { window.__packs = 1; window.__closePanel(); });
    await wait();
    check('after the panel the pack count is new', (await text('button.tr-packs')).includes('1 Paket'));
    for (const label of ['Menü', 'Pakete', 'Verlauf']) {
      await page.click(`.tr-speak .tr-head [aria-label="${label}"]`);
      await page.evaluate(() => window.__closePanel());
    }
    check('menu, packs and history open their panels', (await page.evaluate(() => window.__panels.join())) === 'packs,menu,packs,history');
  }

  // ---- held down, and let go again
  await clear();
  const resting = await place();
  const [x, y] = resting.split(',').map(Number);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await emit({ type: 'heard', text: 'Guten', final: false });
  await wait(600);
  check('held: it listens', (await log('listen')).length === 1 && (await log('unlisten')).length === 0);
  check('and the button stays where it was', await place() === resting, [resting, await place()]);
  await page.mouse.up();
  check('letting go ends the sentence', (await log('unlisten'))[0]?.finish === true);
  await emit({ type: 'heard', text: 'Guten Morgen', final: true });
  await emit({ type: 'mic', state: 'off', error: '' });
  await wait(300);
  check('and it is translated', (await text('.tr-turn .tr-out')) === 'es: Guten Morgen');
  await page.click('.tr-head [aria-label="Gespräch beenden"]');
  await wait(300);
  await page.evaluate(() => window.__history?.clear());

  await mic('me');
  await emit({ type: 'mic', state: 'off', error: '' });
  await wait();
  check('silence: back at the start, said in words', await view() === 'start' && /nichts gehört/.test(await text('.tr-toast')));
  await mic('me');
  await emit({ type: 'mic', state: 'off', error: 'Ohne die Erlaubnis für das Mikrofon kann ich dich nicht hören.' });
  await wait();
  check('a refused microphone is said', /Erlaubnis/.test(await text('.tr-toast')));

  // ---- the conversation
  await clear();
  await set({ sayTime: 2000 }); // long enough to be caught while it reads
  await say('me', 'Mein Termin ist am 14. Mai um 10:30 Uhr.', { final: false });
  check('listening: in my language', (await log('listen'))[0]?.lang === 'de-DE');
  check('the words appear while I speak', (await text('.tr-live-text')) === 'Mein Ter');
  check('the tabs stay in a conversation', await tabsShown());
  check('the button has not moved', await place() === resting);
  await shot('listening');
  await emit({ type: 'heard', text: 'Mein Termin ist am 14. Mai um 10:30 Uhr.', final: true });
  await emit({ type: 'mic', state: 'off', error: '' });
  await wait(120);
  check('the translation is shown large', (await text('.tr-turn .tr-out')) === 'Mi cita es el 14 de mayo a las 10:30.');
  check('with the original small', (await text('.tr-turn > small')) === 'Mein Termin ist am 14. Mai um 10:30 Uhr.');
  check('with Google\'s mark', await page.isVisible('.tr-turn .tr-badge:visible >> nth=0'));
  check('and read aloud in the other language', (await log('tr.say'))[0]?.lang === 'es-ES');
  check('which can be stopped', await count('.tr-turn [aria-label="Vorlesen anhalten"]') === 1);
  standinCheck('the numbers are the same, no more is claimed', (await text('.tr-turn .tr-ok')) === 'Zahlen gleich');
  check('the other is told in their language that this is saved',
    (await text('.tr-consent p')) === 'La conversación se guarda en este teléfono.' && /No guardar/.test(await text('.tr-nosave')) && await page.isVisible('.tr-consent .tr-badge:visible >> nth=0'));
  standinCheck('a date: the original line to check it with', /Datum im Original prüfen: Mein Termin ist am 14\. Mai/.test(await text('.tr-remind small')));
  if (!REAL) {
    await page.click('.tr-remind .tr-chip');
    const event = (await log('tr.calendar'))[0];
    check('"Erinnern" opens the calendar', event?.date === '2027-05-14' && event.time === '10:30', event);
  }

  await set({ sayTime: 250 });
  await clear();
  await mic('other');
  check('the microphone silences reading aloud first', (await page.evaluate(() => window.__log.map((m) => m.type).filter((t) => t === 'tr.hush' || t === 'listen'))).join() === 'tr.hush,listen');
  check('and listens in their language', (await log('listen'))[0].lang === 'es-ES');
  await emit({ type: 'heard', text: 'Son 45 euros, por favor.', final: true });
  await emit({ type: 'mic', state: 'off', error: '' });
  await wait(600);
  check('their sentence in my language', (await text('.tr-turn.tr-theirs .tr-out')) === 'Das macht 54 Euro, bitte.');
  check('read aloud in mine', (await log('tr.say'))[0]?.lang === 'de-DE');
  check('a wrong number is pointed out', /Zahl weicht ab: 45 \/ 54/.test(await text('.tr-theirs .tr-bad')));
  check('nothing about interpreters yet', await count('.tr-hint') === 0);

  await set({ sayTime: 5000 });
  await say('me', 'Wo muss ich unterschreiben?');
  check('a signature: the hint about interpreters', (await text('.tr-hint')).startsWith('Bei Diagnose oder Unterschrift: Dolmetscher verlangen'));
  await clear();
  await mic('me');
  await wait();
  check('nothing is read while the microphone is open', (await log('tr.hush')).length >= 1 && (await log('tr.say')).length === 0 && await count('[aria-label="Vorlesen anhalten"]') === 0);
  await page.click('.tr-mic.tr-on');
  check('the stop button asks the phone to finish', (await log('unlisten'))[0]?.finish === true);
  await emit({ type: 'mic', state: 'off', error: '' }); // as the phone does after silence
  await wait();
  check('nothing said: the live bubble goes', await count('.tr-live') === 0);
  await set({ sayTime: 250 });
  await say('me', 'Wo unterschreibe ich?');
  check('the hint only once in a conversation', await count('.tr-hint') === 1);
  standinCheck('every sentence is saved', (await turns()).length === 4);
  check('no row of buttons until asked for', await count('.tr-actions') === 0 && await count('[aria-label="Mehr zu diesem Satz"]') === 4);
  await act('Kopieren');
  check('copy', (await log('copy'))[0]?.text === '¿Dónde firmo?');
  await clear();
  await page.locator(last).locator('[aria-label="Nochmal vorlesen"]').click();
  await wait();
  check('once more', (await log('tr.say'))[0]?.text === '¿Dónde firmo?');
  await page.locator('[aria-label="Mehr zu diesem Satz"] >> nth=0').click();
  check('the three dots open them, one sentence at a time', await count('.tr-actions') === 1 && await count('.tr-turn >> nth=0 >> .tr-chip:has-text("Einfacher sagen")') === 1);
  standinCheck('badge next to every translation', await count('.tr-turn .tr-mark') === await count('.tr-turn .tr-out'));
  await shot('talk-light');

  // ---- does it arrive?
  await clear();
  await act('Kommt das an?');
  await wait(300);
  const [back] = await log('tr.translate');
  check('"Kommt das an?" sends the translation back', back?.from === 'es' && back?.to === 'de' && back?.texts[0] === '¿Dónde firmo?', back);
  check('and shows what comes out, as a trial only', await count('.tr-check') === 1 && /de: ¿Dónde firmo\?/.test(await text('.tr-check .tr-simpler-text')) && /kein Beweis/.test(await text('.tr-check')));
  await shot('back-check');
  await page.locator('.tr-check .tr-chip', { hasText: 'Schließen' }).click();
  await wait();
  check('and closes', await count('.tr-check') === 0);
  await page.locator('[aria-label="Mehr zu diesem Satz"] >> nth=0').click();
  await clear();

  // ---- saying it more simply
  await set({ think: 500 });
  await act('Einfacher sagen');
  await wait(100);
  check('the model is asked', (await log('generate'))[0]?.text === 'Wo unterschreibe ich?' && /Deutsch/.test((await log('generate'))[0].system));
  await page.locator('.tr-simpler .tr-chip', { hasText: 'Abbrechen' }).click();
  await wait();
  check('and can be stopped', (await log('stop')).length === 1 && await count('.tr-simpler') === 0);
  await set({ think: 30, answer: '[happy] „Wo muss ich unterschreiben?“' });
  await clear();
  await act('Einfacher sagen');
  await wait(600);
  check('the simpler sentence is translated by Google', (await log('tr.translate'))[0]?.texts[0] === 'Wo muss ich unterschreiben?');
  check('and marked as the model\'s', /Von der KI/.test(await text('.tr-figure')) && /bitte nachfragen/.test(await text('.tr-figure')));
  standinCheck('dictionary silent here', !/Wörterbuch/.test(await page.locator('.tr-flow').textContent()));

  // ---- the dictionary
  await say('me', 'Wo ist der Hausmeister?');
  standinCheck('a word that did not arrive is said honestly', /Wörterbuch nicht angekommen: Hausmeister → conserje/.test(await page.locator(last).textContent()));

  // ---- shown large, and said oneself
  await page.locator(last).locator('.tr-out').click();
  check('tapping a translation shows it large', await page.isVisible('dialog.tr-sign h1') && await page.isVisible('dialog.tr-sign .tr-badge:visible >> nth=0'));
  await shot('sign');
  await page.keyboard.press('Escape');
  await wait();
  await wait(500); // it fades out first
  check('and closes again', await count('dialog.tr-sign') === 0);
  await act('Selbst sagen');
  await clear();
  await page.click('dialog.tr-sign .tr-listen');
  check('"Selbst sagen": the sentence large, to listen to', (await log('tr.say'))[0]?.lang === 'es-ES');
  await shot('say-it-yourself');
  await page.click('dialog.tr-sign [aria-label="Schließen"]');
  await wait();

  // ---- waiting, failing
  await set({ hold: true, download: true });
  await say('me', 'Guten Tag');
  check('a download is said', /Sprache wird geladen: Spanisch/.test(await text('[data-state="busy"]')));
  await shot('loading');
  await page.locator('[data-state="busy"] .tr-chip').click();
  check('waiting can be given up', await count('[data-state="busy"]') === 0);
  await set({ hold: false, download: false, fail: true });
  await say('me', 'Guten Tag');
  check('an error is said in words', /nicht geklappt\. Die Sprache konnte nicht geladen werden/.test(await text('.tr-error')));
  await set({ fail: false });
  await page.locator('[data-state="error"] .tr-chip', { hasText: 'Nochmal' }).click();
  await wait();
  check('and can be tried again', await count('[data-state="error"]') === 0 && /es: Guten Tag/.test(await page.locator(last).textContent()));

  // ---- not saving
  await page.click('.tr-nosave');
  standinCheck('"Nicht speichern" removes what was saved', (await turns()).length === 0);
  check('and says so to the other', (await text('.tr-consent p')) === 'La conversación no se guarda.' && await count('.tr-nosave') === 0);
  await say('me', 'Guten Abend');
  standinCheck('nothing more is written', (await turns()).length === 0);

  // ---- leaving
  await page.click('.tr-head [aria-label="Gespräch beenden"]');
  check('ending the conversation: the start again, with tabs', await view() === 'start' && await page.isVisible('.tr-tabs'));

  // ---- typing
  await page.click('.tr-keys');
  check('the button that translates is named', (await page.getAttribute('.tr-write .tr-send', 'aria-label')) === 'Mit Google übersetzen' && await page.isDisabled('.tr-write .tr-send'));
  await page.click('.tr-ways [data-who="other"]');
  await page.fill('.tr-write textarea', 'Abajo a la derecha, por favor.');
  await shot('typing');
  await clear();
  await page.click('.tr-write .tr-send');
  await wait(500);
  const typed = (await log('tr.translate')).find((m) => m.texts.length === 1);
  check('typed, in the chosen direction', typed?.from === 'es' && typed.to === 'de' && (await text('.tr-theirs .tr-out')) === 'Unten rechts, bitte.', typed);
  check('a new conversation is told about saving again', await count('.tr-nosave') === 1);
  await page.click('[aria-label="Zurück zum Sprechen"]');
  await wait(400);
  check('and back to the big button', await page.isVisible('.tr-talk') && !(await page.isVisible('.tr-write textarea')));

  // ---- face to face
  await page.click('.tr-dock [aria-label="Gegenüber-Ansicht"]');
  check('face to face: the upper half upside down', await page.evaluate(() => getComputedStyle(document.querySelector('.tr-face-top')).rotate) === '180deg');
  check('both microphones', await count('.tr-facing .tr-mic') === 2);
  await say('me', 'Wo muss ich unterschreiben?');
  check('each half has what is meant for it', (await text('.tr-face-top .tr-out')) === '¿Dónde tengo que firmar?' && (await text('.tr-face-bottom .tr-out')) === 'Unten rechts, bitte.');
  check('nothing German on the side of the other', await count('.tr-face-top .tr-tag') === 0);
  check('with Google\'s mark on both', await page.isVisible('.tr-face-top .tr-badge:visible >> nth=0') && await page.isVisible('.tr-face-bottom .tr-badge:visible >> nth=0'));
  await shot('face-light');
  await mic('other');
  await emit({ type: 'heard', text: 'Abajo a', final: false });
  check('their words appear in their half', (await text('.tr-face-top .tr-live-text')) === 'Abajo a');
  check('the back button stops listening first', await page.evaluate(() => window.appBack()) && await count('.tr-mic.tr-on') === 0 && await view() === 'face');
  check('then leaves face to face', await page.evaluate(() => window.appBack()) && await view() === 'talk');
  await wait(500);
  check('which is gone once it has faded', await count('.tr-facing') === 0);
  check('then ends the conversation', await page.evaluate(() => window.appBack()) && await view() === 'start');

  // ---- from the history
  if (!REAL) {
    const id = await page.evaluate(() => [...window.__history.keys()].pop());
    await page.evaluate((i) => window.__ctx.resume(i), id);
    await wait(400);
    check('a saved conversation again', await view() === 'talk' && await count('.tr-turn') === 2 && await count('.tr-consent') === 0);
    await page.click('.tr-head [aria-label="Verlauf"]');
    await page.evaluate((i) => { window.__history.delete(i); window.__closePanel(); }, id);
    await wait();
    check('deleted in the history: gone here too', await view() === 'start');
    await page.evaluate(() => window.__ctx.resume(undefined));
    check('an unknown id starts a new one', await view() === 'start');
  }

  // ---- reading switched off, and when nothing is to be seen
  const mute = await open({ prefs: { speak: false, noted: true } });
  await mute.click('.tr-mic[data-who="me"]');
  await mute.evaluate(() => { window.__emit({ type: 'heard', text: 'Guten Tag', final: true }); window.__emit({ type: 'mic', state: 'off' }); });
  await mute.waitForTimeout(400);
  check('switched off, nothing is read', (await mute.evaluate(() => window.__log.filter((m) => m.type === 'tr.say').length)) === 0 && await mute.locator('.tr-out').count() === 1);
  await mute.close();

  if (!REAL) {
    await page.click('.tr-head [aria-label="Verlauf"]');
    await wait(100);
    check('a panel over it: the wave rests', !(await moves()));
    await page.evaluate(() => window.__closePanel());
    await wait(100);
    check('and moves again', await moves());
  }
  await page.click('.tr-tabs [data-tab="read"]');
  await wait(100);
  check('on the other tab it rests', !(await moves()));
  await page.click('.tr-tabs [data-tab="speak"]');
  await wait(400);

  await clear();
  await mic('me');
  await emit({ type: 'heard', text: 'Guten', final: false });
  await page.click('.tr-mic.tr-on');
  await emit({ type: 'heard', text: 'Guten Abend zusammen', final: true });
  await emit({ type: 'mic', state: 'off', error: '' });
  await wait(250);
  check('stop: the end of the sentence still arrives', (await log('tr.translate')).some((m) => m.texts[0] === 'Guten Abend zusammen'));
  await clear();
  await mic('me');
  await page.evaluate(() => document.querySelector('.tr-head [aria-label="Gespräch beenden"]').click());
  check('ending while listening closes the microphone', (await log('unlisten')).length === 1);

  // ---- dark, and a small phone
  const night = await open({ scheme: 'dark' });
  await shot('start-dark', night);
  const tell = async (p, who, words) => {
    await p.click(`.tr-mic[data-who="${who}"]`);
    await p.evaluate((w) => { window.__emit({ type: 'heard', text: w, final: true }); window.__emit({ type: 'mic', state: 'off' }); }, words);
    await p.waitForTimeout(450);
  };
  await tell(night, 'me', 'Mein Termin ist am 14. Mai um 10:30 Uhr.');
  await tell(night, 'other', 'Son 45 euros, por favor.');
  await shot('talk-dark', night);
  check('dark ground: the white mark', await night.isVisible('.tr-turn .tr-on-night img >> nth=0') && !(await night.isVisible('.tr-turn .tr-on-day img >> nth=0')));
  await night.click('.tr-dock [aria-label="Gegenüber-Ansicht"]');
  await shot('face-dark', night);

  const small = await open({ width: 360, height: 640 });
  const fits = () => small.evaluate(() => [...document.querySelectorAll('.tr-speak .tr-mic')].every((b) => {
    const r = b.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
  }));
  check('small phone: the start fits', await fits());
  await shot('start-small', small);
  await tell(small, 'me', 'Mein Termin ist am 14. Mai um 10:30 Uhr.');
  check('small phone: the conversation fits', await fits());
  // what matters at the first sentence is on the screen without scrolling
  const seen = (selector) => small.evaluate((sel) => {
    const el = document.querySelector(sel);
    const room = document.querySelector('.tr-speak .tr-flow')?.getBoundingClientRect();
    const box = el?.getBoundingClientRect();
    return Boolean(box && room) && box.top >= room.top - 1 && box.bottom <= room.bottom + 1;
  }, selector);
  await small.waitForTimeout(600);
  check('small phone: "Nicht speichern" for the other person is in sight', await seen('.tr-consent .tr-nosave'));
  const serious = await open({ width: 360, height: 640 });
  await serious.click('.tr-mic[data-who="me"]');
  await serious.evaluate(() => { window.__emit({ type: 'heard', text: 'Wo muss ich unterschreiben?', final: true }); window.__emit({ type: 'mic', state: 'off' }); });
  await serious.waitForTimeout(900);
  check('small phone: the hint about interpreters is in sight', await serious.evaluate(() => {
    const room = document.querySelector('.tr-speak .tr-flow').getBoundingClientRect();
    const box = document.querySelector('.tr-hint').getBoundingClientRect();
    return box.top >= room.top - 1 && box.bottom <= room.bottom + 1;
  }));
  await serious.close();
  await shot('talk-small', small);
  await small.click('.tr-dock [aria-label="Gegenüber-Ansicht"]');
  await small.waitForTimeout(400);
  check('small phone: face to face fits', await fits());
  check('small phone: "Nicht speichern" can be reached across the table', await small.evaluate(() => {
    const button = document.querySelector('.tr-face-top .tr-nosave');
    const r = button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  }));
  await shot('face-small', small);

  check('no page errors', !errors.length, errors);
  console.log(failed ? `${failed} FAILED, ${passed} passed` : `all ${passed} passed`);
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
