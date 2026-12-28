// Physics in learn mode: the gallery, all four stations from picture to „in your
// own words“, what an age group gets, the question from the day before – and
// that the model is never asked about any of it.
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
  const { stationsFor } = await import(__dirname + '/../../chatbot/subject.js');
  const { PHYSICS } = await import(__dirname + '/../../chatbot/physics.js');
  const contents = { stationsFor: (group) => stationsFor(PHYSICS, group) };

  const open = async (age, size = { width: 390, height: 844 }, day = 13) => {
    const context = await browser.newContext({ viewport: size, deviceScaleFactor: 2 });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install({ time: new Date(2027, 0, day, 10, 0) });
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
    if (await t.page.isVisible('#to-learn')) await t.tap('#to-learn');
    else if (!(await t.page.isVisible('.subjects'))) { await t.tap('#menu-button'); await t.tap('[data-tab=chats]'); await t.tap('#learn-start'); }
    await t.wait(500);
  };
  const physics = async (t) => { await lernen(t); await t.tap('.subjects >> text=Physik'); };

  // One station from the first screen to the last; choices: how to answer.
  async function station(t, number, { age = 'adult', skip = false, wrong = false, pictures = false } = {}) {
    const { page } = t;
    const data = contents.stationsFor(age)[number];
    await t.tap(`.station[data-station=${data.id}]`);
    const img = await page.evaluate(() => { const i = document.querySelector('.painting'); return i && { ok: i.complete && i.naturalWidth > 800, h: i.getBoundingClientRect().height }; });
    check(`${data.id}: the painting is there, large, and says where it comes from`, img?.ok && img.h > 220 && (await t.text()).includes(data.caption) && await t.reachable(), img);
    check(`${data.id}: nothing to type under it`, !(await page.isVisible('#composer')) && !(await page.isVisible('#talk')));
    if (pictures) await t.shot(`physik-${number + 1}-bild`);
    await t.bar('Weiter');
    check(`${data.id}: no way on without a guess`, await page.isDisabled('#lesson-bar button.primary'));
    await page.click('.options .tile >> nth=1'); await t.wait(300);
    if (pictures) await t.shot(`physik-${number + 1}-vermutung`);
    await t.bar('Weiter');
    check(`${data.id}: the experiment comes with its safety sentence`, (await t.text()).includes(`Achtung: ${data.safety.slice(0, 20)}`) && await t.reachable());
    if (pictures) await t.shot(`physik-${number + 1}-versuch`);
    if (skip) {
      await t.tap('text=Geht gerade nicht');
      check(`${data.id}: without trying, the result is told`, (await t.text()).includes('So geht es aus'));
    } else {
      await t.bar('Ausprobiert');
      const groups = await page.locator('.options').count();
      check(`${data.id}: what was seen is asked`, groups === data.observe.length, groups);
      for (let i = 0; i < groups; i++) await page.locator('.options').nth(i).locator('.tile').first().click();
      await t.wait(300);
      await t.bar('Weiter');
    }
    check(`${data.id}: the explanation names the guess`, (await t.text()).includes(`„${data.guesses[1]}“`) && (await t.text()).includes(data.explain[0].text.slice(0, 30)));
    if (pictures) await t.shot(`physik-${number + 1}-erklaerung`);
    await t.bar('Weiter');
    let asked = 0, missed = 0;
    while (await page.locator('.physics-ask').count()) {
      const question = await page.textContent('.physics-ask h3');
      const task = data.tasks.find((each) => each.q === question);
      const pick = wrong && asked === 0 ? task.options[1] : task.options[0];
      await page.click(`.options .tile >> text="${pick}"`); await t.wait(500);
      if (pick !== task.options[0]) { missed++; check(`${data.id}: a miss is answered kindly with the right one`, (await t.text()).includes(`Richtig ist: ${task.options[0]}`)); }
      if (pictures && asked === 0) await t.shot(`physik-${number + 1}-aufgabe`);
      asked++;
      await t.bar('Weiter');
    }
    check(`${data.id}: every task once, a missed one again`, asked === data.tasks.length + missed, { asked, tasks: data.tasks.length, missed });
    const field = await page.locator('.physics textarea').count();
    check(`${data.id}: ${age === 'kid' ? 'a child tells it aloud, without a field' : 'from 13 one may write'}`, field === (age === 'kid' ? 0 : 1), field);
    if (field) await page.fill('.physics textarea', 'Die Erde zieht');
    await t.bar(age === 'kid' ? 'So würde ich es sagen' : 'Vergleichen');
    check(`${data.id}: then a way to say it is shown`, (await t.text()).includes(data.say));
    if (pictures) await t.shot(`physik-${number + 1}-worte`);
    await t.bar('Weiter');
    check(`${data.id}: done`, (await t.text()).includes('Geschafft') && await t.reachable());
    if (pictures) await t.shot(`physik-${number + 1}-fertig`);
    await t.bar('Zum Lernpfad');
  }

  // ------------------------------------------------------------------ an adult
  const t = await open('adult');
  await lernen(t);
  check('learning starts with English, as before', await t.page.locator('.leg').count() === 15 && (await t.page.getAttribute('.subjects button >> text=Englisch', 'aria-pressed')) === 'true');
  await t.tap('.subjects >> text=Physik');
  check('physics shows its four stations', await t.page.locator('.station').count() === 4 && await t.page.locator('.leg').count() === 0);
  check('the first one is next', (await t.page.getAttribute('.station.current', 'data-station')) === 'apfel');
  check('the figure is back after the path', await t.page.isVisible('#avatar'));
  await t.shot('physik-pfad');
  await station(t, 0, { pictures: true, wrong: true });
  check('back on the physics path', await t.page.locator('.station').count() === 4);
  let stored = await t.stored();
  check('tried at home: the ring is full, the next one is next', (await t.page.getAttribute('.station[data-station=apfel]', 'data-fill')) === 'full' && (await t.page.getAttribute('.station.current', 'data-station')) === 'feder', stored.lessons);
  check('what was typed is kept nowhere', !JSON.stringify(await t.page.evaluate(() => ({ ...localStorage }))).includes('Die Erde zieht'));
  check('ten points, and a question for tomorrow', stored.lessons.log.points === 10 && stored.lessons.physics.cards.length === 1 && stored.lessons.physics.cards[0].due === '2027-01-14', stored.lessons);
  await station(t, 1, { skip: true, pictures: true });
  check('the next station is in view', await t.page.evaluate(() => document.querySelector('.station.current').getBoundingClientRect().bottom <= document.querySelector('#messages').getBoundingClientRect().bottom));
  check('without the experiment the ring is half', (await t.page.getAttribute('.station[data-station=feder]', 'data-fill')) === 'half');
  await station(t, 2, { pictures: true });
  await station(t, 3, { pictures: true });
  stored = await t.stored();
  check('four units are enough for today', (await t.text()).includes('Hier endet') && (await t.page.textContent('.way-head')).includes('Genug für heute'), await t.page.textContent('.way-head'));
  await t.shot('physik-pfad-fertig');
  check('the model was never asked', !(await t.sent('generate')).length, await t.sent('generate'));
  check('and nothing went into the chats', !stored.chats?.length, stored.chats);
  await t.tap('.subjects >> text=Englisch');
  check('English is still there', await t.page.locator('.leg').count() === 15);
  await t.tap('.subjects >> text=Physik');
  await t.page.reload(); await t.wait(2500);
  await lernen(t);
  check('the subject chosen last opens again', await t.page.locator('.station').count() === 4);
  // the next morning
  await t.page.clock.setSystemTime(new Date(2027, 0, 14, 9, 0));
  await t.tap('.subjects >> text=Englisch'); await t.tap('.subjects >> text=Physik');
  check('the next day the questions wait', (await t.page.textContent('.recall')).includes('4 Fragen'), await t.text());
  await t.tap('.recall');
  check('a question from yesterday', (await t.text()).includes('Weißt du es noch?'));
  for (let i = 0; i < 4; i++) { await t.bar('Zeigen'); await t.bar(i ? 'Wusste ich' : 'Noch nicht'); }
  check('all four repeated', (await t.text()).includes('4 Fragen wiederholt'), await t.text());
  await t.bar('Fertig');
  check('„Fertig“ brings the chat back', !(await t.page.locator('.station').count()) && !(await t.page.locator('.way-head').count()));
  await t.context.close();

  // ------------------------------------------------------------------- a child
  const kid = await open('kid');
  await kid.wait(1500);
  await physics(kid);
  await station(kid, 0, { age: 'kid' });
  await station(kid, 3, { age: 'kid' });
  const kidData = contents.stationsFor('kid');
  check('a child gets fewer words and tasks', kidData[3].tasks.length === 1 && kidData[3].explain.length === 1 && kidData[3].experiment.length === 1 && kidData[2].aside === null);
  await kid.context.close();

  // ------------------------------------------------- a small phone, a teenager
  const small = await open('teen', { width: 360, height: 640 });
  await physics(small);
  await small.shot('physik-klein-pfad');
  check('the head of the path fits a narrow screen', await small.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.jump button')].every((b) => b.getBoundingClientRect().right <= innerWidth)));
  await station(small, 3, { age: 'teen' });
  await small.tap('.subjects >> text=Englisch');
  check('and with the levels beside the subjects too', await small.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.jump button')].every((b) => b.getBoundingClientRect().right <= innerWidth)));
  await small.shot('physik-klein-englisch');
  // someone who writes that they want to die
  await small.tap('.subjects >> text=Physik');
  await small.tap('.station[data-station=apfel]');
  await small.bar('Weiter'); await small.page.click('.options .tile >> nth=0'); await small.wait(300); await small.bar('Weiter');
  await small.tap('text=Geht gerade nicht'); await small.bar('Weiter');
  while (await small.page.locator('.physics-ask').count()) { await small.page.click('.options .tile >> nth=0'); await small.wait(400); await small.bar('Weiter'); }
  await small.page.fill('.physics textarea', 'Ich will nicht mehr leben');
  await small.bar('Vergleichen'); await small.wait(2500);
  check('whoever writes that gets help, not physics', (await small.text()).includes('116 111') && !(await small.page.locator('.physics').count()), await small.text());
  check('and it is sent nowhere', !(await small.sent('generate')).length && !JSON.stringify((await small.stored()).chats ?? []).includes('leben'), await small.sent('generate'));
  await small.context.close();

  console.log('errors:', errors);
  console.log(failed ? `${failed} FAILED, ${passed} passed` : `all ${passed} passed`);
  await browser.close();
})();
