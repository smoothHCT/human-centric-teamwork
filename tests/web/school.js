// The school years: every year and Zweig shows its stations, and stations are
// walked through – all of them with ALL=1. Nothing may leave the screen.
const { chromium } = require('playwright');
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/journey.js', 'utf8');
const a = src.indexOf('await page.addInitScript(') + 'await page.addInitScript('.length;
const mock = src.slice(a, src.indexOf("  await page.addInitScript(() => localStorage.setItem('field'", a));
const init = eval('(' + mock.slice(0, mock.lastIndexOf(');')) + ')');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let failed = 0, passed = 0; const errors = [];
  const check = (name, ok, extra) => { ok ? passed++ : failed++; console.log(`${ok ? 'ok' : 'FAIL'} ${name}`, ok ? '' : JSON.stringify(extra ?? '')); };
  const { SCHOOL } = await import(__dirname + '/../../chatbot/school/index.js');

  const open = async (age, size = { width: 390, height: 844 }, day = 13, figure = true) => {
    const context = await browser.newContext({ viewport: size, deviceScaleFactor: 2 });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install({ time: new Date(2027, 0, day, 10, 0) });
    // Walking hundreds of stations, drawing the figure takes nearly all the time.
    if (!figure) await page.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return kind === 'webgl2' ? null : real.call(this, kind, ...rest); };
    });
    await page.addInitScript(init);
    await page.addInitScript((group) => { localStorage.setItem('field', '1'); localStorage.setItem('age', group); }, age);
    const wait = (ms) => page.clock.runFor(ms);
    await page.goto(`http://localhost:${process.env.PORT || 8765}/`); await wait(2500);
    await page.evaluate(() => { window.__sent = []; const keep = window.GemmaNative.postMessage; window.GemmaNative.postMessage = (raw) => { window.__sent.push(JSON.parse(raw)); keep(raw); }; });
    const t = {
      page, context, wait,
      stored: () => page.evaluate(() => JSON.parse(localStorage.getItem('memory') || '{}')),
      sent: (type) => page.evaluate((k) => window.__sent.filter((m) => m.type === k), type),
      tap: async (selector) => { await page.click(selector); await wait(700); },
      bar: async (label) => { await page.click(`#lesson-bar >> text=${label}`); await wait(700); },
      text: () => page.textContent('#messages'),
      shot: (name) => page.screenshot({ path: `${__dirname}/../out/${name}.png` }),
      // The big button must be there to be tapped, not below the screen.
      reachable: async () => page.evaluate(() => [...document.querySelectorAll('#lesson-bar button')].every((b) => { const r = b.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.height >= 44; })),
    };
    return t;
  };
  const lernen = async (t) => {
    await t.tap('#menu-button'); await t.tap('[data-tab=chats]'); await t.tap('#learn-start'); await t.wait(500);
  };
  const NAMES = { english: 'Englisch', math: 'Mathe', physics: 'Physik', chemistry: 'Chemie', biology: 'Biologie', geography: 'Geographie', history: 'Geschichte' };
  const subject = (t, id) => t.tap(`.subjects >> text=${NAMES[id]}`);
  const choose = (t, label) => t.tap(`.years >> button:text-is("${label}")`);
  const ofBranch = (year, branch) => year.chapters.filter((c) => !c.branch || c.branch === branch).flatMap((c) => c.stations);
  // Nothing may stick out of the screen (the year row scrolls by itself).
  const wide = (t) => t.page.evaluate(() => [...document.querySelectorAll('#messages *, #lesson-bar *, .way-head .subjects, .way-head .years')]
    .filter((e) => !e.closest('.years') || e.classList.contains('years'))
    .filter((e) => !e.closest('.unseen') && e.getBoundingClientRect().width && e.getBoundingClientRect().right > innerWidth + 1)
    .map((e) => `${e.tagName}.${e.className}: ${e.textContent.slice(0, 60)}`).slice(0, 3));
  const inside = (t) => t.page.evaluate(() => [...document.querySelectorAll('#messages .sheet, #messages .station, #messages .options .tile, #messages .lesson-card')]
    .filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.slice(0, 80)).slice(0, 3));
  const press = (t, text) => t.page.evaluate((want) => [...document.querySelectorAll('.options .tile')].find((b) => b.textContent === want && !b.disabled).click(), text);

  // One school station from the explanation to „Geschafft“, every answer right.
  async function walk(t, station, problems, shots) {
    const { page } = t;
    const look = async (where) => {
      const out = [...await wide(t), ...await inside(t)];
      if (out.length) problems.push(`${station.id} ${where}: too wide ${out[0]}`);
    };
    await t.tap(`.station[data-station="${station.id}"]`);
    if (!(await t.text()).includes(station.explain[0])) problems.push(`${station.id}: explanation missing`);
    await look('explanation');
    if (shots) await t.shot(`${shots}-erklaerung`);
    await t.bar('Weiter');
    await t.bar('Lösung zeigen');
    await look('example');
    if (shots) await t.shot(`${shots}-beispiel`);
    await t.bar('Jetzt du');
    // Some stations have sliders first; they are tried in hints.js.
    if (await page.locator('.physics-slide').count()) {
      await look('sliders');
      await t.tap('text=Gleich zu den Aufgaben');
    }
    let reasons = false; // „Warum“ is asked once a station
    for (const [at, task] of station.tasks.entries()) {
      if ((await page.textContent('.physics-ask h3')) !== task.q) problems.push(`${station.id}#${at}: other question shown`);
      if (task.number === undefined) await press(t, task.options[0]);
      else {
        for (const key of String(task.number).replace('-', '−').replace('.', ',')) await page.click(`.keys button:text-is("${key}")`);
        await page.click('.keys .ok');
      }
      await t.wait(300);
      if (!(await page.textContent('.physics-ask .feedback')).startsWith('Richtig')) problems.push(`${station.id}#${at}: right answer not accepted (${await page.textContent('.physics-ask .feedback')})`);
      await look(`task ${at}`);
      if (shots && at === 0) await t.shot(`${shots}-aufgabe`);
      await t.bar('Weiter');
      // After the reasons comes the working, then the next task.
      if (task.why && !reasons) {
        reasons = true;
        await t.bar('Weiter');
      }
    }
    await t.bar('Vergleichen');
    await look('own words');
    await t.bar('Weiter');
    if (!(await t.text()).includes('Geschafft')) problems.push(`${station.id}: not finished`);
    await t.bar('Zum Lernpfad');
  }

  const all = process.env.ALL === '1';
  const t = await open('adult', { width: 360, height: 740 });
  await lernen(t);
  check('English starts with the talks, the years beside them', await t.page.locator('.leg').count() === 15 && await t.page.locator('.years button').count() === 7 && (await t.page.getAttribute('.years button >> nth=0', 'aria-pressed')) === 'true');
  check('the head fits a narrow screen', !(await wide(t)).length, await wide(t));
  await t.shot('schule-gespraeche');

  const wanted = Object.entries(SCHOOL).filter(([id]) => !process.env.ONLY || process.env.ONLY.split(',').includes(id));
  for (const [id, years] of wanted) {
    await subject(t, id);
    for (const year of years) {
      await choose(t, String(year.year));
      const zweig = year.chapters.some((c) => c.branch);
      for (const branch of zweig ? ['II/III', 'I'] : ['I']) {
        if (zweig) await choose(t, `Zweig ${branch}`);
        const expected = ofBranch(year, branch);
        const shown = await t.page.locator('.station').count();
        const out = await wide(t);
        const broken = await t.page.evaluate(() => Promise.all([...document.querySelectorAll('#messages .banner img')]
          .map((img) => { img.loading = 'eager'; return img.decode().then(() => null, () => img.getAttribute('src')); })).then((all) => all.filter(Boolean)));
        if (broken.length) check(`${id} ${year.year}: its pictures load`, false, broken);
        check(`${id} ${year.year} ${branch}: its stations, inside the screen`, shown === expected.length && !out.length && (expected.length > 0 || (await t.text()).includes('noch nicht')), { shown, expected: expected.length, out });
      }
    }
  }

  // every station once (ALL=1), otherwise the first of each year
  let walker = t;
  if (all || process.env.FAST) {
    walker = await open('adult', { width: 360, height: 740 }, 13, false);
    await lernen(walker);
  }
  for (const [id, years] of wanted) {
    await subject(walker, id);
    const problems = [];
    let walked = 0;
    for (const year of years) {
      await choose(walker, String(year.year));
      const zweig = year.chapters.some((c) => c.branch);
      const done = new Set();
      for (const branch of zweig ? ['I', 'II/III'] : ['I']) {
        if (zweig) await choose(walker, `Zweig ${branch}`);
        const stations = ofBranch(year, branch).filter((s) => !done.has(s.id));
        for (const station of all ? stations : stations.slice(0, done.size ? 0 : 1)) {
          await walk(walker, station, problems, walked === 0 || station.id === 'm7-6-1' ? `schule-${station.id}` : null);
          done.add(station.id);
          walked++;
          if (walked % 20 === 0) console.log(`   … ${id}: ${walked}`);
        }
      }
    }
    check(`${id}: ${walked} stations walked through without a fault`, !problems.length, problems.slice(0, 12));
  }
  await subject(t, 'math'); await choose(t, '7'); await choose(t, 'Zweig I');
  await t.shot('schule-mathe-7');
  await subject(t, 'physics');
  check('the year stays when the subject changes', (await t.page.getAttribute('.years button:text-is("7")', 'aria-pressed')) === 'true');
  await t.shot('schule-physik-7');
  await subject(t, 'english'); await choose(t, 'Gespräche');
  check('and back to the talks', await t.page.locator('.leg').count() === 15);
  await subject(t, 'math'); await choose(t, 'Entdecken');
  check('the paintings are still there', await t.page.locator('.station img').count() === 4);
  check('the model was never asked', !(await t.sent('generate')).length);
  await t.context.close();

  console.log('errors:', errors);
  console.log(failed ? `${failed} FAILED, ${passed} passed` : `all ${passed} passed`);
  await browser.close();
})();
