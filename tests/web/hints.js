// Tips in steps, „Warum ist das so?“ and the sliders before the tasks. The
// tips and reasons come from a sample year served in place of school/m7.js; the
// sliders are tried at the real stations.
const { chromium } = require('playwright');
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/journey.js', 'utf8');
const a = src.indexOf('await page.addInitScript(') + 'await page.addInitScript('.length;
const mock = src.slice(a, src.indexOf("  await page.addInitScript(() => localStorage.setItem('field'", a));
const init = eval('(' + mock.slice(0, mock.lastIndexOf(');')) + ')');

const TIPS = ['Was ist hier das Ganze, also 100 %?', 'Rechne zuerst 1 % aus.'];
const WHY = [
  { text: 'Die 68 € sind 80 % vom alten Preis.', note: 'Die 20 % gehen vom alten Preis ab.' },
  { text: 'Man rechnet 20 % von 68 € wieder dazu.', note: 'Die 20 % waren vom alten Preis gerechnet, nicht vom neuen.' },
  { text: '20 % Rabatt sind bei jeder Jacke 17 €.', note: '20 % sind je nach Preis verschieden viel.' },
];
const typed = (q, number) => ({ q, number, calc: String(number), unit: '€', how: `Ergebnis ${number}`, tips: TIPS });
const station = (id, title, tasks) => ({
  id, title, friend: 'warm', intro: 'Ein Satz aus dem Alltag.', explain: ['Ein kurzer Absatz.'],
  example: { q: 'Beispiel?', steps: ['Schritt 1'] }, tasks, say: 'Ein Merksatz.', recall: { q: 'Frage?', a: 'Antwort.' },
});
const YEAR = {
  year: 7,
  chapters: [
    { id: 'm7-1', title: 'Tipps', branch: '', stations: [station('m7-1-1', 'Tipps in Stufen', [
      typed('Aufgabe eins: Was kostet es?', 85),
      typed('Aufgabe zwei: Was kostet es?', 40),
      typed('Aufgabe drei: Was kostet es?', 12),
      { q: 'Aufgabe vier: Welche passt?', options: ['richtig', 'falsch', 'daneben'], how: 'So ist es', tips: TIPS },
      { q: 'Aufgabe fünf: Welche passt?', options: ['ja', 'nein', 'vielleicht'], how: 'Ohne Tipp' },
    ])] },
    { id: 'm7-8', title: 'Warum', branch: '', stations: [station('m7-8-1', 'Warum ist das so?', [
      { q: 'Eine Jacke kostet nach 20 % Rabatt 68 €. Was hat sie vorher gekostet?', options: ['85 €', '81,60 €', '88 €'], how: '68 : 0,8 = 85', why: WHY },
      // (A second one, though a file may have only one: it is not asked.)
      { q: 'Noch eine mit Gründen?', options: ['ja', 'nein', 'vielleicht'], how: 'Darum', why: WHY },
      { ...typed('Und eine Zahl dazu?', 7), why: WHY },
      { q: 'Die letzte?', options: ['ja', 'nein', 'vielleicht'], how: 'Ende' },
    ])] },
  ],
};

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let failed = 0, passed = 0; const errors = [];
  const check = (name, ok, extra) => { ok ? passed++ : failed++; console.log(`${ok ? 'ok' : 'FAIL'} ${name}`, ok ? '' : JSON.stringify(extra ?? '')); };

  const open = async (size = { width: 390, height: 844 }, options = {}) => {
    const context = await browser.newContext({ viewport: size, deviceScaleFactor: 2, ...options });
    await context.route('**/school/m7.js', (route) => route.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify(YEAR)};` }));
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (/Content Security Policy/.test(m.text())) errors.push(m.text()); });
    await page.clock.install({ time: new Date(2027, 0, 13, 10, 0) });
    await page.addInitScript(init);
    await page.addInitScript(() => { localStorage.setItem('field', '1'); localStorage.setItem('age', 'teen'); });
    const wait = (ms) => page.clock.runFor(ms);
    await page.goto(`http://localhost:${process.env.PORT || 8765}/`); await wait(2500);
    await page.evaluate(() => { window.__sent = []; const keep = window.GemmaNative.postMessage; window.GemmaNative.postMessage = (raw) => { window.__sent.push(JSON.parse(raw)); keep(raw); }; });
    const t = {
      page, context, wait,
      tap: async (selector) => { await page.click(selector); await wait(700); },
      bar: async (label) => { await page.click(`#lesson-bar >> text=${label}`); await wait(700); },
      buttons: () => page.locator('#lesson-bar button').allTextContents(),
      text: () => page.textContent('#messages'),
      card: () => page.textContent('.task'),
      question: () => page.textContent('.physics-ask h3'),
      feedback: () => page.textContent('.physics-ask .feedback'),
      seen: (selector) => page.isVisible(selector),
      shot: (name) => page.screenshot({ path: `${__dirname}/../out/${name}.png` }),
    };
    await t.tap('#menu-button'); await t.tap('[data-tab=chats]'); await t.tap('#learn-start'); await t.wait(500);
    return t;
  };
  // Nothing under the screen or beside it, and every button large enough.
  const fits = (t) => t.page.evaluate(() => {
    const bad = [];
    for (const each of document.querySelectorAll('#lesson-bar button')) {
      const r = each.getBoundingClientRect();
      if (r.bottom > innerHeight + 1 || r.height < 44 || r.left < 0 || r.right > innerWidth + 1) bad.push(`bar ${each.textContent}`);
    }
    for (const each of document.querySelectorAll('.task button, .task input, .task output, .task svg, .task .lane, .task .split, .task .legend')) {
      const r = each.getBoundingClientRect();
      if (!r.width) continue;
      const card = each.closest('.task').getBoundingClientRect();
      if (r.left < card.left - 1 || r.right > card.right + 1) bad.push(`cut ${each.className || each.tagName} ${each.textContent}`);
      if (each.matches('button, input') && (r.height < 43.5 || r.width < 43.5)) bad.push(`small ${each.textContent || each.ariaLabel} ${r.width}×${r.height}`);
      if (each.matches('button') && each.scrollWidth > each.clientWidth + 1) bad.push(`text cut ${each.textContent}`);
    }
    if (document.documentElement.scrollWidth > innerWidth) bad.push('page too wide');
    return bad.slice(0, 5);
  });
  const fit = async (t, name) => { const bad = await fits(t); check(name, !bad.length, bad); };

  const pick = async (t, subject, year, zweig) => {
    await t.tap(`.subjects >> text=${subject}`);
    await t.tap(`.years >> button:text-is("${year}")`);
    if (zweig) await t.tap(`.years >> button:text-is("Zweig ${zweig}")`);
  };
  const toPractice = async (t, id) => {
    await t.tap(`.station[data-station="${id}"]`);
    await t.bar('Weiter'); await t.bar('Lösung zeigen'); await t.bar('Jetzt du');
  };
  const key = async (t, number) => {
    for (const digit of String(number)) await t.page.click(`.keys button:text-is("${digit}")`);
    await t.page.click('.keys .ok'); await t.wait(400);
  };
  const tile = async (t, text) => { await t.page.click(`.options .tile >> text="${text}"`); await t.wait(400); };

  // ------------------------------------------------------------------- tips
  for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) {
    const at = `${size.width}×${size.height}`;
    const t = await open(size);
    await pick(t, 'Mathe', 7);
    await toPractice(t, 'm7-1-1');
    check(`${at}: the task can be skipped, and no tip shows by itself`, (await t.buttons()).join() === 'Überspringen,Fertig' && await t.seen('.tip') && !(await t.seen('.hints')) && !(await t.card()).includes(TIPS[0]), await t.buttons());
    await fit(t, `${at}: the question with its keys fits`);
    await t.shot(`hints-${size.height}-zahl`);
    await t.tap('.tip');
    check(`${at}: first the way to look at it`, (await t.card()).includes(TIPS[0]) && !(await t.card()).includes(TIPS[1]) && !(await t.card()).includes('Lösung'));
    await t.tap('button[aria-label="Erster Schritt zeigen"]');
    check(`${at}: then the first step, and only now the solution`, (await t.card()).includes(TIPS[1]) && await t.seen('button[aria-label="Lösung zeigen"]'));
    await fit(t, `${at}: both tips fit`);
    await t.shot(`hints-${size.height}-beide`);
    await t.tap('text=Tipp ausblenden');
    check(`${at}: the tips can be put away again`, !(await t.seen('.hints')) && await t.seen('.tip'));
    await t.tap('.tip');
    check(`${at}: and come back as far as they were`, (await t.card()).includes(TIPS[1]));
    await key(t, 3);
    check(`${at}: with every tip seen, a miss is followed by the solution`, (await t.feedback()).includes('Richtig ist: 85 €') && !(await t.seen('.keys')) && !(await t.seen('.hints')) && !(await t.seen('.tip')) && (await t.text()).includes('So rechnet man: Ergebnis 85'), await t.feedback());
    check(`${at}: and „Weiter“ goes on`, (await t.buttons()).join() === 'Weiter,Fertig');
    await t.bar('Weiter');

    // Task two: a miss without a tip.
    await key(t, 3);
    check(`${at}: a first miss offers a tip and a second try, without the answer`, (await t.feedback()).includes('Versuch es noch einmal') && !(await t.card()).includes('40') && await t.seen('.keys') && await t.seen('.tip.offer') && !(await t.seen('.hints')) && (await t.page.textContent('.number')) === '' && !(await t.text()).includes('So rechnet man'), await t.card());
    check(`${at}: it can still be skipped`, (await t.buttons()).join() === 'Überspringen,Fertig');
    await t.shot(`hints-${size.height}-zweiter`);
    await key(t, 4);
    check(`${at}: there is one second try, not a third`, (await t.feedback()).includes('Richtig ist: 40 €') && !(await t.seen('.keys')), await t.feedback());
    await t.bar('Weiter');

    // Task three: the second try comes out right.
    await t.tap('.tip');
    await key(t, 99);
    check(`${at}: with one tip seen there is still a second try`, (await t.feedback()).includes('noch einmal') && (await t.card()).includes(TIPS[0]));
    await key(t, 12);
    check(`${at}: and it counts as right`, (await t.feedback()) === 'Richtig.' && (await t.text()).includes('So rechnet man: Ergebnis 12'));
    await t.bar('Weiter');

    // Task four: three options, no second try.
    check(`${at}: options have tips too`, await t.seen('.tip'));
    await t.tap('.tip');
    await fit(t, `${at}: options and a tip fit`);
    await tile(t, 'falsch');
    check(`${at}: with three options there is no second try`, (await t.feedback()).includes('Richtig ist: richtig') && await t.page.locator('.options .tile:disabled').count() === 3);
    await t.bar('Weiter');

    check(`${at}: without tips there is no button for them`, (await t.question()).includes('fünf') && !(await t.page.locator('.tip').count()));
    await t.bar('Überspringen');
    check(`${at}: a skipped task is left, the missed ones wait`, (await t.question()).includes('eins') && (await t.card()).includes('Noch einmal'), await t.card());
    // Once again each: one, two, three (missed at first) and four.
    await t.tap('.tip'); await t.tap('button[aria-label="Erster Schritt zeigen"]'); await t.tap('button[aria-label="Lösung zeigen"]');
    check(`${at}: the solution can be asked for`, (await t.feedback()) === 'Die Lösung ist: 85 €' && (await t.text()).includes('Ergebnis 85'), await t.feedback());
    await t.bar('Weiter');
    const again = [];
    while (await t.page.locator('.physics-ask').count()) {
      again.push((await t.question()).split(':')[0]);
      await t.bar('Überspringen');
    }
    check(`${at}: every missed task comes back once, the skipped one does not`, again.join() === 'Aufgabe zwei,Aufgabe drei,Aufgabe vier', again);
    await t.bar('Vergleichen'); await t.bar('Weiter');
    check(`${at}: the station is finished, without a count`, (await t.text()).includes('Geschafft') && !/Tipps?: \d|Versuch \d/.test(await t.text()));
    await t.context.close();
  }

  // ------------------------------------------------------------------- why
  for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) {
    const at = `${size.width}×${size.height}`;
    const t = await open(size);
    await pick(t, 'Mathe', 7);
    await t.tap('.station[data-station="m7-8-1"]');
    await t.bar('Weiter'); await t.bar('Lösung zeigen'); await t.bar('Jetzt du');
    await t.tap('text=Gleich zu den Aufgaben');
    await tile(t, '81,60 €');
    check(`${at}: no why after a miss`, !(await t.card()).includes('Warum') && (await t.text()).includes('So rechnet man'));
    await t.bar('Weiter');
    // The second one has reasons too, and is the first answered right.
    await tile(t, 'ja');
    check(`${at}: after a right answer comes the why, before the working`, (await t.card()).includes('Warum ist das so?') && (await t.feedback()) === 'Richtig: ja' && !(await t.seen('.how')), await t.card());
    check(`${at}: three reasons, no note yet, and „Weiter“ is open`, await t.page.locator('.tile.why').count() === 3 && (await t.page.locator('.because').allTextContents()).join('') === '' && await t.page.isEnabled('#lesson-bar button.primary'));
    await fit(t, `${at}: the reasons fit`);
    await tile(t, WHY[1].text);
    check(`${at}: a tapped reason says where it goes wrong`, (await t.card()).includes(WHY[1].note) && !(await t.card()).includes(WHY[0].note) && !(await t.page.locator('.tile.why.matched').count()));
    await tile(t, WHY[0].text);
    check(`${at}: the others can be tapped too, the right one is marked`, (await t.card()).includes(WHY[1].note) && (await t.card()).includes(WHY[0].note) && (await t.page.textContent('.tile.why.matched')) === WHY[0].text);
    await tile(t, WHY[2].text);
    check(`${at}: all three`, (await t.card()).includes(WHY[2].note));
    await fit(t, `${at}: the notes fit`);
    await t.shot(`hints-${size.height}-warum`);
    await t.bar('Weiter');
    check(`${at}: then the working`, (await t.page.textContent('.how')) === 'So rechnet man: Darum' && await t.seen('.how'));
    await t.bar('Weiter');
    await key(t, 7);
    check(`${at}: asked once a station only`, (await t.feedback()) === 'Richtig.' && !(await t.card()).includes('Warum'));
    await t.bar('Weiter');
    await tile(t, 'ja');
    await t.bar('Weiter');
    // The missed one, right this time: the why was asked already.
    await tile(t, '85 €');
    check(`${at}: not again for a repeated task`, !(await t.card()).includes('Warum'));
    await t.context.close();
  }
  {
    // The missed task itself, right the second time, with a typed number.
    const t = await open();
    await pick(t, 'Mathe', 7);
    await toPractice(t, 'm7-8-1');
    await t.tap('text=Gleich zu den Aufgaben');
    await t.bar('Überspringen'); await t.bar('Überspringen');
    await key(t, 1);
    await key(t, 7);
    check('why also after the second try of a number', (await t.card()).includes('Warum ist das so?') && !(await t.seen('.keys')) && (await t.feedback()) === 'Richtig: 7 €', await t.card());
    await t.bar('Weiter'); await t.bar('Weiter');
    check('and „Weiter“ goes on without a tap on a reason', (await t.question()) === 'Die letzte?');
    await t.context.close();
  }

  {
    // Skipping everything is allowed, but nothing is claimed to be learned.
    const t = await open();
    await pick(t, 'Mathe', 7);
    await toPractice(t, 'm7-8-1');
    await t.tap('text=Gleich zu den Aufgaben');
    while (await t.page.locator('.physics-ask').count()) await t.bar('Überspringen');
    await t.bar('Vergleichen'); await t.bar('Weiter');
    const end = await t.text();
    check('all skipped: seen, not done, and no points', end.includes('Angesehen') && !end.includes('Geschafft') && !end.includes('Punkte'), end.slice(-300));
    await t.context.close();
  }

  // --------------------------------------------------------------- sliders
  const range = (t, label) => t.page.locator(`input[aria-label="${label}"]`);
  const set = async (t, label, value) => { await range(t, label).fill(String(value)); await t.wait(100); };
  const status = (t) => t.page.textContent('.goal-box [role=status]');
  // name, where, guess to set, what is said at the start, how the goal is set
  const RUNS = [
    ['percent', ['Mathe', 7], 'm7-8-1', 187.5, ['Alter Preis: 200 € = 100 %', 'Du zahlst 75 %150 €', 'Rabatt 25 %50 €', 'Geschätzt hattest du 187,50 €'], { 'Alter Preis': 80 }],
    ['stopping', ['Physik', 10], 'p10-1-2', 50, ['Reaktionsweg30 m', 'Bremsweg100 m', 'Anhalteweg, beides zusammen130 m', 'Faustformeln aus der Fahrschule'], { Tempo: 50 }],
    ['stopping-7', ['Physik', 7], 'p7-1-1', 50, ['Bremsweg100 m'], { Tempo: 50 }],
    ['growth', ['Mathe', 10, 'I'], 'm10-6-1', 8, ['A: immer dazu600 €', 'B: verdoppeln32 €'], { Wochen: 11 }],
    ['line', ['Mathe', 8, 'I'], 'm8-9-2', 1, ['y = 2x − 4', 'x = 2'], { 'y-Achsenabschnitt t': -1 }],
    ['line-9', ['Mathe', 9, 'II/III'], 'm9-8-1', 1, ['y = 2x − 4'], { 'y-Achsenabschnitt t': -1 }],
    ['ohm', ['Physik', 9, 'I'], 'p9-5-2', 0.3, ['I = U : R = 12 V : 30 Ω = 0,4 A'], { 'Widerstand R': 40 }],
    ['parabola', ['Mathe', 9, 'I'], 'm9-10-1', -2, ['y = (x − 2)² − 4', 'Scheitel S(2 | −4)'], { 'Scheitel nach rechts: d': 1 }],
    ['parabola-10', ['Mathe', 10, 'II/III'], 'm10-8-1', -2, ['y = (x − 2)² − 4'], { 'Scheitel nach rechts: d': 1 }],
  ];
  for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) {
    const at = `${size.width}×${size.height}`;
    const t = await open(size);
    for (const [name, where, id, guess, said, goal] of RUNS) {
      await pick(t, ...where);
      await toPractice(t, id);
      check(`${at} ${name}: first a guess, which can be left out`, await t.seen('.physics-slide') && (await t.buttons()).join() === 'Ausprobieren,Fertig' && await t.seen('text=Ohne Schätzen ansehen') && await t.seen('text=Gleich zu den Aufgaben') && await t.page.locator('.physics-slide input').count() === 1);
      await fit(t, `${at} ${name}: the guess fits`);
      await set(t, 'Deine Schätzung', guess);
      await t.shot(`slider-${size.height}-${name}-schaetzen`);
      await t.bar('Ausprobieren');
      const card = (await t.card()).replace(/\u00a0/g, ' '); // (a number and its unit stay together)
      check(`${at} ${name}: then it can be tried, with the figures in words`, said.every((each) => card.includes(each)) && (await status(t)) === '' && await t.page.locator('.physics-slide input').count() <= 2 && (await t.buttons()).join() === 'Weiter,Fertig', card);
      await fit(t, `${at} ${name}: the sliders fit`);
      await t.shot(`slider-${size.height}-${name}`);
      for (const [label, value] of Object.entries(goal)) await set(t, label, value);
      check(`${at} ${name}: the goal is noticed`, (await status(t)).includes('Geschafft'), await t.card());
      const [label] = Object.keys(goal);
      await t.tap(`button[aria-label="${label} größer"]`);
      check(`${at} ${name}: and a step further it is not met any more`, (await status(t)) === '');
      await t.tap(`button[aria-label="${label} kleiner"]`);
      check(`${at} ${name}: back with the other button`, (await status(t)).includes('Geschafft') && await range(t, label).inputValue() === String(goal[label]));
      // Down to what stands at the end of the card.
      await t.page.evaluate(() => { document.querySelector('#messages').scrollTop = 1e6; });
      await t.wait(300);
      await t.shot(`slider-${size.height}-${name}-unten`);
      await t.bar('Weiter');
      check(`${at} ${name}: then the tasks`, await t.seen('.physics-ask'));
      await t.tap('#lesson-bar >> text=Fertig');
      await t.tap('#menu-button'); await t.tap('[data-tab=chats]'); await t.tap('#learn-start'); await t.wait(500);
    }
    // Without a guess, and without the whole picture.
    await pick(t, 'Physik', 10);
    await toPractice(t, 'p10-1-2');
    await t.tap('text=Ohne Schätzen ansehen');
    check(`${at}: without a guess nothing is said about one`, !(await t.card()).includes('geschätzt') && !(await t.page.locator('.lane u:visible').count()) && await t.seen('input[aria-label="Tempo"]'));
    await t.bar('Weiter');
    check(`${at}: nothing has to be set`, await t.seen('.physics-ask'));
    check(`${at}: the model was never asked`, !(await t.page.evaluate(() => window.__sent.filter((m) => m.type === 'generate').length)));
    await t.context.close();
  }

  // Less motion: nothing slides.
  const still = await open({ width: 390, height: 844 }, { reducedMotion: 'reduce' });
  await pick(still, 'Physik', 10);
  await toPractice(still, 'p10-1-2');
  await still.tap('text=Ohne Schätzen ansehen');
  check('less motion: the bars do not slide', await still.page.evaluate(() => [...document.querySelectorAll('.lane i, .task.lesson-card')].every((each) => getComputedStyle(each).transitionDuration === '0s' && getComputedStyle(each).animationName === 'none')));
  await still.context.close();

  console.log('errors:', errors);
  console.log(failed ? `${failed} FAILED, ${passed} passed` : `all ${passed} passed`);
  await browser.close();
})();
