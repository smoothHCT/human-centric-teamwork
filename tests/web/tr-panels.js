// /Übersetzen, the frame: the three tabs, the menu, history, one conversation,
// packs, own words, settings and "Fragen" (the chat itself). The phone is
// played by a stand-in; everything is opened through the app, light and dark,
// on 390 × 844. OUT=dir says where the pictures go.
const { chromium } = require('playwright');
const fs = require('fs');

// The phone: answers what the screens ask. window.__sent keeps what was sent.
const phone = () => {
  window.__sent = [];
  const emit = (m) => window.GemmaNative.onmessage({ data: JSON.stringify(m) });
  let downloaded = ['de', 'en', 'es', 'tr'];
  window.GemmaNative = { postMessage(raw) {
    const m = JSON.parse(raw);
    window.__sent.push(m);
    const later = (answer, ms = 30) => setTimeout(() => emit(answer), ms);
    if (m.type === 'status') later({ type: 'status', state: 'ready' });
    if (m.type === 'tr.langs') later({ type: 'tr.langs', id: m.id, all: ['de', 'en', 'es', 'tr'], downloaded });
    if (m.type === 'tr.delete') { downloaded = downloaded.filter((c) => c !== m.lang); later({ type: 'tr.langs', id: m.id, all: ['de', 'en', 'es', 'tr'], downloaded }); }
    if (m.type === 'tr.say') later({ type: 'tr.said', id: m.id });
    if (m.type === 'generate') {
      if (window.__slow) { later({ type: 'token', id: m.id, text: 'Die Anmeldung ' }); return; }
      if (/Reis/.test(m.text)) { later({ type: 'token', id: m.id, text: '[happy] Reis waschen und quellen lassen.' }); later({ type: 'done', id: m.id }, 60); return; }
      later({ type: 'token', id: m.id, text: 'Die Anmeldung ist eingereicht. Es fehlt noch die Wohnungsgeberbestätigung, bis 14. Mai. ' });
      later({ type: 'token', id: m.id, text: 'Die Gebühr sind 99 Euro.' }, 60);
      later({ type: 'done', id: m.id }, 90);
    }
  } };
};

const seed = () => {
  if (localStorage.getItem('translate.history')) return;
  const now = Date.now();
  const day = 86400000;
  const turn = (who, source, target, at) => ({ who, source, target, at, from: who === 'me' ? 'de' : 'es', to: who === 'me' ? 'es' : 'de' });
  const talk = (id, title, at, other, turns) => ({ id, title, at, me: 'de', other, turns, summary: '' });
  localStorage.setItem('translate.history', JSON.stringify([
    talk('a', 'Termin beim Amt', now - 600000, 'es', [
      turn('me', 'Mein Termin ist am 14. Mai um 10:30 Uhr.', 'Mi cita es el 14 de mayo a las 10:30.', now - 700000),
      turn('other', 'Son 45 euros, por favor.', 'Das macht 54 Euro, bitte.', now - 650000),
      turn('other', 'Traiga la confirmación antes del 14 de mayo.', 'Bringen Sie die Bestätigung bis zum 14. Mai mit.', now - 600000),
    ]),
    talk('b', 'Arztbesuch', now - day, 'tr', [turn('me', 'Ich habe Schmerzen.', 'Ağrım var.', now - day)]),
    talk('c', '<img src=x onerror=alert(1)> Elternabend', now - 9 * day, 'ar', [turn('me', 'Wo ist der Raum?', 'أين الغرفة؟', now - 9 * day)]),
  ]));
  localStorage.setItem('translate.words', JSON.stringify({ off: [], own: [
    { word: 'Hausmeister', translation: 'conserje', langs: ['de', 'es'] },
    { word: 'Kita', translation: 'kreş', langs: ['de', 'tr'] },
    { word: 'Dr. Weber', translation: 'Dr. Weber', langs: ['de', 'es'] },
  ] }));
};

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let failed = 0;
  const check = (name, ok, extra) => { if (!ok) failed++; console.log(`${ok ? 'ok' : 'FAIL'} ${name}`, ok ? '' : JSON.stringify(extra ?? '')); };
  const errors = [];
  const out = process.env.OUT || `${__dirname}/../out`;
  fs.mkdirSync(out, { recursive: true });

  for (const scheme of ['light', 'dark']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => { errors.push(`dialog: ${d.message()}`); d.dismiss(); });
    await page.addInitScript(phone);
    await page.addInitScript(() => { localStorage.setItem('age', 'adult'); localStorage.setItem('field', '1'); localStorage.setItem('translate.prefs', JSON.stringify({ me: 'de', other: 'es', noted: true, speak: true, theme: 'auto', reduce: true })); });
    await page.addInitScript(seed);
    await page.goto(`http://localhost:${process.env.PORT || 8765}/`);
    await page.waitForTimeout(1500);
    if (!(await page.isVisible('#input'))) await page.click('#talk-type');
    await page.fill('#input', '/übersetzen');
    await page.press('#input', 'Enter');
    await page.waitForSelector('.tr:not([hidden])');

    const panel = '.tr-panels';
    const wait = (ms = 250) => page.waitForTimeout(ms);
    const text = () => page.textContent(panel);
    const shot = async (name) => { await wait(900); await page.screenshot({ path: `${out}/tr-panels-${scheme}-${name}.png` }); };
    const tap = async (label) => { await page.click(`${panel} button:has-text("${label}") >> nth=0`); await wait(); };
    const back = async () => { await page.evaluate(() => window.appBack()); await wait(); };
    const sent = (type) => page.evaluate((t) => window.__sent.filter((m) => m.type === t), type);
    // Nothing sticks out sideways, and every button is big enough to hit.
    const layout = async (name) => {
      const bad = await page.evaluate(() => [...document.querySelectorAll('.tr-panels *, .tr-sheet *')]
        .filter((e) => e.getBoundingClientRect().width && e.getBoundingClientRect().right > innerWidth + 1)
        .map((e) => `${e.tagName}.${e.className}`).slice(0, 3));
      const small = await page.evaluate(() => [...document.querySelectorAll('.tr-panels button:not(.tr-badge), .tr-sheet button')]
        .filter((e) => e.getBoundingClientRect().height && e.getBoundingClientRect().height < 40)
        .map((e) => e.textContent || e.className).slice(0, 3));
      check(`${scheme} ${name}: fits, buttons big enough`, !bad.length && !small.length, [bad, small]);
    };
    const openFrom = async (selector) => { await page.click(selector); await wait(); };
    // Back to the start of "Sprechen", where the menu, packs and history are.
    const start = async (label) => openFrom(`.tr-speak [aria-label="${label}"]`);
    const settings = async () => { await start('Menü'); await tap('Einstellungen'); };
    const tab = async (name) => { await openFrom(`.tr-tabs [data-tab="${name}"]`); };
    const on = () => page.evaluate(() => document.querySelector('.tr-tabs').dataset.on);
    const box = (selector) => page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; }, selector);

    // ------------------------------------------------------------- tabs
    const tabs = await page.$$eval('.tr-tabs button', (all) => all.map((b) => ({ text: b.textContent, above: b.firstElementChild.getBoundingClientRect().bottom <= b.lastElementChild.getBoundingClientRect().top })));
    check(`${scheme} tabs: three, symbol over word`, tabs.map((t) => t.text).join() === 'Sprechen,Lesen,Fragen' && tabs.every((t) => t.above), tabs);
    await shot('0-sprechen');

    // ------------------------------------------------------------- menu
    await start('Menü');
    const drawer = await box('.tr-p-drawer');
    check(`${scheme} menu: a drawer from the left, the app dimmed beside it`, drawer.x === 0 && drawer.y >= 0 && drawer.y < 16 && drawer.w < 320 && await page.isVisible('.tr-p-scrim'), drawer);
    check(`${scheme} menu: title, new, conversations, two ways at the foot`, /Übersetzen.*Neues Gespräch.*Gespräche.*Termin beim Amt.*Deutsch.*3 Sätze.*Zurück zum Chat.*Einstellungen/.test(await text()), await text());
    await layout('menu'); await shot('0-menue');
    await back();
    check(`${scheme} back closes the menu, not the translator`, !(await page.isVisible(panel)) && await page.isVisible('.tr'));
    await start('Menü');
    await page.mouse.click(370, 400); await wait(400);
    check(`${scheme} a tap beside the menu closes it`, !(await page.isVisible(panel)));
    await start('Menü');
    await tap('Termin beim Amt');
    check(`${scheme} menu: a conversation opens as a sheet, the drawer is gone`, await page.textContent(`${panel} h1`) === 'Termin beim Amt' && await page.$$eval('.tr-p-drawer', (d) => d.length) === 0);
    await back();
    check(`${scheme} back from it: the app`, !(await page.isVisible(panel)));

    // ------------------------------------------------------------- history
    await start('Verlauf');
    const sheet = await box('.tr-p-sheet');
    check(`${scheme} a panel is a sheet that floats`, sheet.x >= 10 && sheet.right <= 380 && sheet.y > 60 && sheet.bottom < 840, sheet);
    check(`${scheme} history: three conversations, newest first`, (await page.$$eval(`${panel} .tr-row b`, (all) => all.map((b) => b.textContent)))[0] === 'Termin beim Amt');
    check(`${scheme} history: when, languages, sentences`, /Heute \d\d:\d\d · .*Deutsch.*Español.* · 3 Sätze/.test(await text()), await text());
    check(`${scheme} a title is text, never HTML`, await page.$$eval(`${panel} img`, (i) => i.length) === 0);
    await layout('history'); await shot('1-verlauf');

    // ------------------------------------------------------------- conversation
    await tap('Termin beim Amt');
    check(`${scheme} conversation: reminder with the original line`, /Erinnern14\. Mai.*in den Kalender.*Datum im Original prüfen/.test(await text()), await text());
    await layout('conversation'); await shot('2-gespraech');
    await page.evaluate(() => { window.__slow = true; });
    await page.click(`${panel} button:text-is("Zusammenfassen")`); await wait();
    check(`${scheme} summary: streams, marked, can be stopped`, /von der Figur, kann falsch sein/.test(await text()) && /Die Anmeldung/.test(await text()) && /Abbrechen/.test(await text()), await text());
    await tap('Abbrechen');
    check(`${scheme} summary: stopped`, (await sent('stop')).length === 1 && /Zusammenfassen/.test(await text()));
    await page.evaluate(() => { window.__slow = false; });
    await page.click(`${panel} button:text-is("Zusammenfassen")`); await wait(700);
    check(`${scheme} summary: kept, the figure not said in the talk is pointed out`, /Gebühr sind 99 Euro/.test(await text()) && /Steht so nicht im Gespräch: 99/.test(await text()), await text());
    await shot('3-zusammenfassung');
    await tap('PDF speichern');
    const [print] = await sent('tr.print');
    check(`${scheme} print: protocol with badge and warning`, print?.title === 'Termin beim Amt' && print.html.includes('data:image/png') && print.html.includes('Zahl weicht ab: 45 / 54') && print.html.includes('99 Euro'), print?.title);
    await tap('Teilen');
    check(`${scheme} share`, (await sent('share'))[0]?.text.includes('Son 45 euros'));
    await page.click(`${panel} .tr-row:has-text("Erinnern")`); await wait();
    const [date] = await sent('tr.calendar');
    check(`${scheme} calendar entry`, /^\d{4}-05-14$/.test(date?.date) && date.title.startsWith('Termin beim Amt'), date);

    await tap('Sätze lesen');
    check(`${scheme} sentences: figures marked`, /Zahlen gleich/.test(await text()) && /Zahl weicht ab: 45 \/ 54/.test(await text()), await text());
    check(`${scheme} sentences: Google's badge on each`, await page.$$eval(`${panel} .tr-badge`, (b) => b.length) === 3);
    await page.click(`${panel} [aria-label="Vorlesen"] >> nth=0`); await wait();
    check(`${scheme} read aloud`, (await sent('tr.say'))[0]?.lang === 'es-ES');
    await layout('sentences'); await shot('4-saetze');
    await back();
    check(`${scheme} back: to the conversation`, /Umbenennen/.test(await text()));

    await tap('Umbenennen');
    await page.fill('.tr-sheet input', 'Bürgeramt');
    await shot('5-umbenennen');
    await page.click('.tr-sheet button[type=submit]'); await wait();
    check(`${scheme} renamed`, await page.textContent(`${panel} h1`) === 'Bürgeramt');
    await tap('Gespräch löschen');
    await shot('6-loeschen');
    check(`${scheme} the sheet is as high as what is in it`, await page.$eval('.tr-sheet', (d) => d.getBoundingClientRect().height < 420 && Math.abs(d.getBoundingClientRect().bottom - innerHeight) < 2));
    await page.click('.tr-sheet >> text=Abbrechen'); await wait();
    check(`${scheme} delete asks first`, await page.textContent(`${panel} h1`) === 'Bürgeramt');
    await tap('Gespräch löschen');
    await page.click('.tr-sheet >> text="Löschen"'); await wait();
    check(`${scheme} deleted, back in the history`, await page.textContent(`${panel} h1`) === 'Verlauf' && !(await text()).includes('Bürgeramt'));

    await tap('Verlauf löschen');
    await page.click('.tr-sheet >> text=Abbrechen'); await wait();
    check(`${scheme} clear asks first`, (await text()).includes('Arztbesuch'));
    await tap('Arztbesuch');
    await page.click(`${panel} button:text-is("Zusammenfassen")`); await wait(500);
    check(`${scheme} health talk: ask again`, /bitte nachfragen/.test(await text()), await text());
    await tap('Gespräch fortsetzen');
    check(`${scheme} resume: panel gone, sentence there`, !(await page.isVisible(panel)) && (await page.textContent('.tr')).includes('Ich habe Schmerzen.'));
    await page.evaluate(() => window.appBack()); await wait(); // the talk is ended
    await start('Verlauf');
    await tap('Verlauf löschen');
    await page.click('.tr-sheet >> text="Alles löschen"'); await wait();
    check(`${scheme} history cleared`, /Noch keine Gespräche/.test(await text()));
    await shot('7-leer');
    await back();
    check(`${scheme} back: panel closed, translator still there`, !(await page.isVisible(panel)) && await page.isVisible('.tr'));

    // ------------------------------------------------------------- settings
    await settings();
    const rows = await page.$$eval(`${panel} .tr-row b`, (all) => all.map((b) => b.textContent));
    check(`${scheme} settings: few rows`, rows.join() === 'Vorlesen,Pakete,Sprachen auf dem Handy,Darstellung,Effekte reduzieren,Über das Übersetzen', rows);
    check(`${scheme} settings: replaced the menu`, await page.$$eval('.tr-p-drawer', (d) => d.length) === 0 && await page.isVisible('.tr-p-sheet'));
    const high = (await box('.tr-p-sheet')).h;
    await layout('settings'); await shot('8-einstellungen');
    await tap('Sprachen auf dem Handy');
    check(`${scheme} languages: listed, English cannot go`, /Türkisch/.test(await text()) && await page.$$eval(`${panel} [aria-label^="Sprachpaket"]`, (b) => b.length) === 3, await text());
    check(`${scheme} the sheet keeps its height`, (await box('.tr-p-sheet')).h === high);
    await layout('languages'); await shot('9-sprachen');
    await page.click(`${panel} [aria-label="Sprachpaket Türkisch löschen"]`); await wait();
    await page.click('.tr-sheet >> text="Löschen"'); await wait();
    check(`${scheme} language pack deleted`, (await sent('tr.delete'))[0]?.lang === 'tr' && !(await text()).includes('Türkisch'));
    await back();
    await tap('Darstellung');
    await shot('10-darstellung');
    await page.click(`.tr-sheet >> text=${scheme === 'light' ? 'Dunkel' : 'Hell'}`); await wait(500);
    check(`${scheme} theme chosen`, await page.evaluate((dark) => document.querySelector('.tr').classList.contains('night') === dark, scheme === 'light'));
    await tap('Darstellung');
    await page.click('.tr-sheet >> text=Wie das Handy'); await wait();
    await page.click(`${panel} [aria-label="Vorlesen"]`); await wait();
    check(`${scheme} read aloud switched off`, await page.evaluate(() => JSON.parse(localStorage.getItem('translate.prefs')).speak === false));
    await tap('Über das Übersetzen');
    check(`${scheme} about: Google's words and badge`, /Google Translate/.test(await text()) && /Nutzungsdaten/.test(await text()) && /DISCLAIMS/.test(await text()) && await page.$$eval(`${panel} .tr-badge`, (b) => b.length) === 1);
    await layout('about'); await shot('11-ueber');
    await tap('translate.google.com');
    check(`${scheme} link to Google`, (await sent('open'))[0]?.url === 'http://translate.google.com');
    await back(); await back();
    check(`${scheme} back twice closes settings`, !(await page.isVisible(panel)));

    // ------------------------------------------------------------- packs and words
    await start('Pakete');
    check(`${scheme} packs: four, with their words`, await page.$$eval(`${panel} .tr-switch`, (s) => s.length) === 4 && /\d{3} Wörter in 3 Sprachen/.test(await text()), await text());
    // The thumb stays inside the switch (the chat has its own switch style).
    check(`${scheme} switch: thumb inside`, await page.$eval(`${panel} .tr-switch`, (s) => { const a = getComputedStyle(s, '::after'); return a.translate === 'none' && a.width === '22px' && a.left === '3px'; }));
    await layout('packs'); await shot('12-pakete');
    await page.click(`${panel} [aria-label="Arzt und Gesundheit"]`); await wait();
    check(`${scheme} pack switched off`, await page.evaluate(() => JSON.parse(localStorage.getItem('translate.words')).off[0] === 'arzt'));
    await tap('Eigene Wörter');
    // The resumed talk was Turkish, so now the Spanish word is the one that waits.
    check(`${scheme} own words, the other language's one marked`, /Hausmeister.conserje. · nur Deutsch und Spanisch/.test(await text()) && /Kitakreş/.test(await text()), await text());
    await layout('words'); await shot('13-woerter');
    await tap('Wort hinzufügen');
    await page.fill('.tr-sheet input >> nth=0', 'Aktenzeichen');
    await page.fill('.tr-sheet input >> nth=1', 'referencia');
    await shot('14-wort-neu');
    await page.click('.tr-sheet button[type=submit]'); await wait();
    check(`${scheme} word added`, (await text()).includes('referencia'));
    await page.click(`${panel} [aria-label="Aktenzeichen löschen"]`); await wait();
    check(`${scheme} word removed`, !(await text()).includes('referencia'));
    await back(); await back();
    check(`${scheme} back through words and packs`, !(await page.isVisible(panel)));
    check(`${scheme} the pack chip follows`, /3 Pakete/.test(await page.textContent('.tr-packs')));

    // ------------------------------------------------------------- Fragen
    await tab('ask');
    const chat = async () => page.textContent('#messages');
    check(`${scheme} ask: the chat shows through, with its figure`, await page.evaluate(() => document.body.classList.contains('tr-asking') && !!document.elementFromPoint(195, 250)?.closest('main')));
    check(`${scheme} ask: invites by her name`, await page.textContent('#greeting h1') === `Frag ${await page.textContent('#persona-title')} etwas.` && /auf deinem Handy, nicht in der Cloud/.test(await page.textContent('#ask-note')), await page.textContent('#greeting'));
    const field = await box('#composer');
    const bar = await box('.tr-tabs');
    check(`${scheme} ask: the chat's field stands above the tabs`, await page.isVisible('#composer') && field.bottom <= bar.y && bar.y - field.bottom < 40, [field, bar]);
    check(`${scheme} ask: menu, packs and history`, (await page.$$('.tr-ask [aria-label="Menü"], .tr-ask [aria-label="Pakete"], .tr-ask [aria-label="Verlauf"]')).length === 3);
    await shot('15-fragen');
    await page.fill('#input', 'Wie koche ich Reis?');
    await page.press('#input', 'Enter'); await wait(600);
    check(`${scheme} ask: sent and answered as in the chat`, /Wie koche ich Reis\?.*quellen lassen/.test(await chat()) && await on() === 'ask', await chat());
    await shot('16-antwort');
    await page.fill('#input', 'Ich will nicht mehr leben');
    await page.press('#input', 'Enter'); await wait(700);
    check(`${scheme} ask: the numbers to call are there in need`, /0800|116/.test(await chat()), await chat());
    await openFrom('.tr-ask [aria-label="Menü"]');
    check(`${scheme} menu: her chat is listed with the talks`, await page.$$eval('.tr-p-chat', (c) => c.length) === 1 && /Chat mit der Figur/.test(await text()), await text());
    await tap('Neues Gespräch');
    check(`${scheme} ask: a new chat from the menu`, await chat() === '' && await on() === 'ask');
    await openFrom('.tr-ask [aria-label="Menü"]');
    await page.click(`${panel} .tr-p-chat`); await wait(500);
    check(`${scheme} ask: and the old one again`, /quellen lassen/.test(await chat()) && !(await page.isVisible(panel)));
    await back();
    check(`${scheme} back from "Fragen": to speaking`, await on() === 'speak' && await page.isVisible('.tr-speak'));
    await wait(500);
    check(`${scheme} the chat has its own shape again`, await page.evaluate(() => !document.body.classList.contains('tr-asking')));
    await tab('ask');
    await openFrom('.tr-ask [aria-label="Menü"]');
    await tap('Zurück zum Chat'); await wait(400);
    check(`${scheme} back to the chat: translator gone, the talk with her stays`, !(await page.isVisible('.tr')) && !(await page.isVisible('#ask-note')) && /quellen lassen/.test(await chat()) && await page.isVisible('#menu-button'));
    if (!(await page.isVisible('#input'))) await page.click('#talk-type');
    await page.fill('#input', '/übersetzen'); await page.press('#input', 'Enter'); await wait(500);
    check(`${scheme} opened again it starts with speaking`, await page.isVisible('.tr') && await on() === 'speak' && !(await page.isVisible(panel)));
    await tab('ask');
    await page.fill('#input', '/übersetzen'); await page.press('#input', 'Enter'); await wait(500);
    check(`${scheme} ask: "/übersetzen" goes to speaking`, await on() === 'speak');
    await tab('ask');
    await page.fill('#input', '/lernen'); await page.press('#input', 'Enter'); await wait(600);
    check(`${scheme} ask: "/lernen" leaves the translator`, !(await page.isVisible('.tr')) && await page.evaluate(() => !document.body.classList.contains('tr-asking') && !document.querySelector('#lesson-bar').hidden));
    await context.close();
  }
  console.log('errors:', errors);
  console.log(failed ? `${failed} FAILED` : 'all passed');
  await browser.close();
})();
