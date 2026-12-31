// The learning path in the page: stations, an exercise round done by tapping
// only, the celebration, points, the streak, the hint to stop and what children
// get.
const { chromium } = require('playwright');
const { sheet, menu } = require('../nav');
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/journey.js', 'utf8');
const a = src.indexOf('await page.addInitScript(') + 'await page.addInitScript('.length;
const mock = src.slice(a, src.indexOf("  await page.addInitScript(() => localStorage.setItem('field'", a));
const init = eval('(' + mock.slice(0, mock.lastIndexOf(');')) + ')');
const port = process.env.PORT || 8765;
const out = __dirname + '/../out';
(async () => {
  const { SCENES } = await import('../../chatbot/learn.js');
  const { words } = await import('../../chatbot/course.js');
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let failed = 0, passed = 0; const errors = [];
  const check = (name, ok, extra) => { ok ? passed++ : failed++; console.log(`${ok ? 'ok' : 'FAIL'} ${name}`, ok ? '' : JSON.stringify(extra ?? '')); };

  // A new page with its own storage, on Monday, 4 January 2027.
  async function visit(group, { field = true, height = 844, width = 390, voice = false } = {}) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install({ time: new Date(2027, 0, 4, 10, 0) });
    await page.addInitScript(init);
    await page.addInitScript(([g, f]) => {
      localStorage.setItem('age', g);
      if (f) localStorage.setItem('field', '1');
    }, [group, field]);
    const wait = (ms) => page.clock.runFor(ms);
    await page.goto(`http://localhost:${port}/`); await wait(3000);
    await page.evaluate(() => { window.__sent = []; const keep = window.GemmaNative.postMessage; window.GemmaNative.postMessage = (raw) => { window.__sent.push(JSON.parse(raw)); keep(raw); }; });
    const sent = (type) => page.evaluate((t) => window.__sent.filter((m) => m.type === t), type);
    const emit = async (message) => { await page.evaluate((m) => window.__emit(m), message); await wait(300); };
    const open = async () => {
      if (await page.isVisible('#input')) { await page.fill('#input', '/lernen'); await page.click('#send'); }
      else if (await page.isVisible('#to-learn')) await page.click('#to-learn');
      else {
        await sheet(page, 'learn');
        // Already on the path, the tile ends learning: a second tap starts it anew.
        if (!(await page.isVisible('.way-head'))) { await wait(900); await sheet(page, 'learn'); }
      }
      await wait(900);
      if (voice) await emit({ type: 'english', state: 'ready' });
    };
    const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('memory') || '{}').lessons);
    const text = () => page.textContent('#messages');
    const tap = async (selector) => { await page.click(selector); await wait(900); };
    const bar = () => page.locator('#lesson-bar button').evaluateAll((all) => all.map((b) => {
      const box = b.getBoundingClientRect();
      return { label: b.textContent, width: Math.round(box.width), height: Math.round(box.height), seen: box.bottom <= innerHeight && box.top >= 0, disabled: b.disabled };
    }));
    // „Fertig“ is there, in view, and as large as whatever goes on.
    const fertig = async (where) => {
      const all = await bar();
      const done = all.find((b) => b.label === 'Fertig');
      check(`„Fertig“ is in view and not smaller (${where})`, done?.seen && done.height >= 44 && all.every((b) => done.width >= b.width && done.height >= b.height), all);
    };
    // Nothing on the path lies over anything else, and the big buttons lie over
    // nothing: the list ends above them.
    const clear = async (where) => {
      const found = await page.evaluate(() => {
        const box = (e) => { const r = e.getBoundingClientRect(); return { what: e.getAttribute('aria-label') || e.textContent.slice(0, 40), left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
        const apart = (a, b) => a.bottom <= b.top + 1 || a.top >= b.bottom - 1 || a.right <= b.left + 1 || a.left >= b.right - 1;
        const list = box(document.querySelector('#messages'));
        const parts = [...document.querySelectorAll('.node, .goal, .offer .lesson-card, .way-end')].map(box);
        const overlaps = [];
        parts.forEach((a, i) => parts.slice(i + 1).forEach((b) => { if (!apart(a, b)) overlaps.push([a.what, b.what]); }));
        return {
          overlaps,
          under: [...document.querySelectorAll('#lesson-bar button')].map(box).filter((b) => b.top < list.bottom - 1),
          wide: parts.filter((p) => p.left < list.left || p.right > list.right + 1),
        };
      });
      check(`nothing overlaps (${where})`, !found.overlaps.length && !found.under.length && !found.wide.length, found);
    };
    // Whole and in view, under the head of the path and above the buttons.
    const inView = (selector) => page.evaluate((s) => {
      const list = document.querySelector('#messages').getBoundingClientRect();
      const head = document.querySelector('.way-head').getBoundingClientRect();
      const box = document.querySelector(s).getBoundingClientRect();
      return box.top >= head.bottom - 1 && box.bottom <= list.bottom + 1;
    }, selector);
    // Taps a stop (the current one unless said) and then what it offers.
    const go = async (choice, stop = '.stop.current') => {
      await page.click(`${stop} .node`); await wait(600);
      await page.waitForTimeout(500); // the scroll is the browser's own
      await page.click(`.offer button >> text=${choice}`); await wait(900);
    };
    const toPath = async () => { await tap('#lesson-bar >> text=Zum Lernpfad'); };
    const fills = (scene) => page.locator(`.stop[data-scene=${scene}] .node`).evaluateAll((all) => all.map((n) => n.dataset.fill).join());
    const current = () => page.evaluate(() => { const c = document.querySelectorAll('.stop.current'); return c.length === 1 ? `${c[0].dataset.scene}:${c[0].dataset.step}` : c.length; });
    return { page, context, wait, sent, emit, open, stored, text, tap, bar, fertig, clear, inView, go, toPath, fills, current };
  }

  // Works through the round on screen; `miss` answers one task wrongly first.
  async function play(view, scene, { miss = null, shots = false, seen = [] } = {}) {
    const { page, wait, tap } = view;
    for (let task = 0; task < 20 && await page.locator('.task').count(); task++) {
      const kind = await page.getAttribute('.task', 'class');
      const head = await page.textContent('.task .small');
      if (kind.includes('task-look')) {
        const shown = await page.textContent('.task');
        check('every sentence is shown in English and German first', scene.phrases.every((p) => shown.includes(p.en) && shown.includes(p.de)), shown);
        seen.push('look');
        if (shots) await page.screenshot({ path: `${out}/course-look.png` });
        await tap('#lesson-bar >> text=Weiter');
      } else if (kind.includes('task-match')) {
        const pairs = await page.locator('.column.en .tile').count();
        check('at most four pairs', pairs <= 4 && pairs === await page.locator('.column.de .tile').count(), pairs);
        const english = await page.locator('.column.en .tile').allTextContents();
        if (miss === 'match' && !head.includes('noch einmal')) {
          const first = scene.phrases.find((p) => p.en === english[0]);
          const wrong = scene.phrases.find((p) => p !== first);
          await page.locator('.column.en .tile', { hasText: first.en }).click();
          await page.locator('.column.de .tile', { hasText: wrong.de }).click();
          await wait(300);
          check('a wrong pair says how it goes', (await page.textContent('.feedback')).includes(`Noch nicht ganz. So heißt es: „${first.en}“ – „${first.de}“`), await page.textContent('.feedback'));
          if (shots) await page.screenshot({ path: `${out}/course-match.png` });
        }
        check('„Weiter“ waits for the pairs', (await view.bar()).find((b) => b.label === 'Weiter').disabled);
        for (const en of english) {
          await page.locator('.column.en .tile', { hasText: en }).click();
          await page.locator('.column.de .tile', { hasText: scene.phrases.find((p) => p.en === en).de }).click();
        }
        seen.push(head.includes('noch einmal') ? 'match again' : 'match');
        await wait(600);
        await tap('#lesson-bar >> text=Weiter');
      } else {
        const german = await page.textContent('.task h3');
        const phrase = scene.phrases.find((p) => p.de === german);
        const again = head.includes('noch einmal');
        const wrong = miss === 'build' && !again && !seen.includes('missed');
        if (wrong) {
          await page.locator('.bank .tile').first().click();
          seen.push('missed', `missed:${phrase.en}`);
        } else {
          for (const word of words(phrase.en)) {
            const at = await page.locator('.bank .tile').evaluateAll((all, w) => all.findIndex((b) => !b.disabled && b.textContent.toLowerCase() === w), word.toLowerCase());
            await page.locator('.bank .tile').nth(at).click();
          }
        }
        if (shots && !seen.includes('build shot')) { seen.push('build shot'); await page.screenshot({ path: `${out}/course-build.png` }); }
        await tap('#lesson-bar >> text=Prüfen');
        const said = await page.textContent('.feedback');
        if (wrong) {
          check('a wrong sentence says how it goes', said === `Noch nicht ganz. So heißt es: „${phrase.en}“`, said);
          if (shots) await page.screenshot({ path: `${out}/course-wrong.png` });
        } else check(`right: ${phrase.en}`, said === 'Richtig.', said);
        const before = await page.textContent('.task');
        await wait(5000);
        check('nothing goes on by itself', await page.textContent('.task') === before);
        seen.push(again ? `again:${phrase.en}` : `build:${phrase.en}`);
        await tap('#lesson-bar >> text=Weiter');
      }
    }
    return seen;
  }

  const cafe = SCENES.find((s) => s.id === 'cafe');

  // ---------------------------------------------------------------- the path
  let view = await visit('adult');
  let { page, wait, tap } = view;
  await view.open();
  check('three round stops for every scene', await page.locator('.leg').count() === 15 && await page.locator('.stop').count() === 45);
  check('each section is headed by its goal', (await page.locator('.goal h4').first().textContent()) === 'Ziel: Im Café bestellen'
    && (await page.locator('.goal h4').allTextContents()).every((t) => t.startsWith('Ziel: ')) && !(await view.text()).includes('Ich kann'));
  check('the next one stands out', await view.current() === 'cafe:look', await view.current());
  check('all new, none locked or greyed', (await page.locator('.node').evaluateAll((all) => all.every((n) => n.dataset.fill === 'empty' && !n.disabled && getComputedStyle(n).opacity === '1'))));
  const nodes = await page.locator('.node').evaluateAll((all) => all.map((n) => ({ label: n.getAttribute('aria-label'), name: n.querySelector('b').textContent, size: Math.min(n.getBoundingClientRect().width, n.getBoundingClientRect().height) })));
  check('every stop has a word, a label to read out and room for a finger', nodes.every((n) => n.label.includes(n.name) && n.label.includes('neu') && n.size >= 48), nodes.slice(0, 3));
  check('the way ends', (await page.textContent('.way-end')) === 'Hier endet der Weg.');
  check('no station counters or percentages', !/%|\d+ von \d+|\d+\/\d+/.test(await view.text()), await view.text());
  check('a new learner sees no numbers yet', !(await page.locator('.standing').count()));
  await view.fertig('path');
  await view.clear('390×844');
  check('A1 is marked at the start', (await page.locator('.jump button[aria-pressed=true]').allTextContents()).join() === 'A1');
  const above = async () => (await page.locator('.way-head').boundingBox()).y + (await page.locator('.way-head').boundingBox()).height <= (await page.locator('#messages').boundingBox()).y + 1;
  check('the list begins below the head, so nothing passes under it', await above());
  await page.screenshot({ path: `${out}/course-path.png` });
  await page.click('.stop.current .node'); await wait(600); await page.waitForTimeout(800);
  check('a stop offers exercise and scene, in view', (await page.locator('.offer button').allTextContents()).join() === 'Üben,Szene spielen' && await view.inView('.offer'));
  await view.clear('390×844, a stop open');
  await page.screenshot({ path: `${out}/course-station.png` });
  await page.click('.stop.current .node'); await wait(300);
  check('a second tap closes it', !(await page.locator('.offer').count()));
  await page.click('.jump >> text=B1'); await wait(600); await page.waitForTimeout(1200);
  check('a jump leads to B1', await view.inView('.leg[data-level=B1] .goal'));
  check('and the level in view is marked', (await page.locator('.jump button[aria-pressed=true]').allTextContents()).join() === 'B1');
  const chips = await page.locator('.jump button').evaluateAll((all) => all.map((b) => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height)));
  check('the jump buttons can still be hit', chips.every((size) => size >= 44), chips);
  await page.screenshot({ path: `${out}/course-b1.png` });

  // ------------------------------------------------------ one exercise round
  await view.open();
  await view.go('Üben');
  check('the field is away while tapping', !(await page.isVisible('#composer')));
  await view.fertig('exercise');
  let seen = await play(view, cafe, { miss: 'build', shots: true });
  const missed = seen.find((s) => s.startsWith('missed:')).slice(7);
  const built = seen.filter((s) => s.startsWith('build:')).length;
  check('one look, one match, every sentence built', seen.includes('look') && seen.includes('match') && built === 4, seen);
  check('the missed one comes back once, at the end', seen.filter((s) => s.startsWith('again:')).join() === `again:${missed}` && seen.at(-1) === `again:${missed}`, seen);
  let done = await view.text();
  check('the round is celebrated with what was done', done.includes('Geschafft') && done.includes('Du hast die Sätze für „Im Café“ geübt.') && done.includes('+10 Punkte'), done);
  check('nothing was said aloud without a voice for English, but the German sentence', (await view.sent('say')).every((m) => m.lang !== 'en' && m.text.includes('geübt')), await view.sent('say'));
  let kept = await view.stored();
  check('two sentences for tomorrow, the missed one first', kept.cards.length === 2 && kept.cards[0].en === missed, kept.cards);
  check('the scene is practised', kept.stations.cafe.practised && !kept.stations.cafe.tried, kept.stations);
  check('the heading of the finished round is on the screen', await page.evaluate(() => {
    const list = document.querySelector('#messages').getBoundingClientRect();
    const head = document.querySelector('#messages h3').getBoundingClientRect();
    return head.top >= list.top && head.bottom <= list.bottom;
  }));
  await page.waitForFunction(() => !document.querySelector('.sparks'), null, { timeout: 3000 });
  check('the sparks of a finished round are gone again', !(await page.locator('.sparks').count()));
  check('after a unit the way on is the path', (await view.bar()).map((b) => b.label).join() === 'Jetzt in der Szene sprechen,Zum Lernpfad,Fertig', await view.bar());
  await view.fertig('after the round');
  await page.screenshot({ path: `${out}/course-done.png` });
  await wait(4000);
  check('the celebration holds nothing back and nothing goes on', await page.isEnabled('#lesson-bar >> text=Fertig') && (await view.text()) === done);

  await view.toPath();
  check('the path shows the learn day', (await page.textContent('.standing')) === 'Serie: 1 TagLerntage gesamt: 1Punkte: 10', await page.textContent('.standing'));
  check('half a ring for the round, none for the scene', await view.fills('cafe') === 'half,half,empty', await view.fills('cafe'));
  check('said in words too, and how', (await page.textContent('.leg[data-scene=cafe] .goal p')) === 'A1 · Im Café · geübt (angetippt)', await page.textContent('.leg[data-scene=cafe] .goal p'));
  check('and one goes on with the scene', await view.current() === 'cafe:scene', await view.current());
  await page.screenshot({ path: `${out}/course-path-practised.png` });
  await view.go('Üben', '.stop[data-scene=cafe][data-step=practise]');
  check('from the puzzle it starts with the tasks', (await page.getAttribute('.task', 'class')).includes('task-match'));
  await play(view, cafe);
  kept = await view.stored();
  check('the same round again brings no points', kept.log.points === 10 && !(await view.text()).includes('Punkte'), [kept.log, await view.text()]);

  // Monday was learned; Wednesday: the free day in between is bridged.
  await page.clock.setSystemTime(new Date(2027, 0, 6, 10, 0));
  await view.toPath();
  check('waiting sentences have a stop before the current one', await page.locator('.stop[data-step=review] + .stop.current').count() === 1
    && (await page.textContent('.stop[data-step=review]')).includes('4 Sätze'), await view.text());
  await view.clear('with a review stop');
  await page.screenshot({ path: `${out}/course-path-review.png` });
  await view.go('Üben', '.stop[data-scene=cafe][data-step=practise]');
  await play(view, cafe);
  await view.toPath();
  check('Monday and Wednesday are two days in a row', (await page.textContent('.standing')).includes('Serie: 2 Tage'), await page.textContent('.standing'));
  // Saturday: two days missed.
  await page.clock.setSystemTime(new Date(2027, 0, 9, 10, 0));
  await page.click('#lesson-bar >> text=Fertig'); await wait(600);
  await view.open();
  const after = await page.textContent('.standing');
  check('after a break one is welcome, and the total stays', after.includes('Schön, dass du da bist.') && after.includes('Lerntage gesamt: 2') && !after.includes('Serie'), after);
  await page.screenshot({ path: `${out}/course-back.png` });
  await view.context.close();

  // ---------------------------------------------------- in talk mode, scenes
  view = await visit('adult', { field: false, voice: true });
  ({ page, wait, tap } = view);
  await view.open();
  await page.screenshot({ path: `${out}/course-path-talk.png` });
  await view.clear('talk mode');
  await view.go('Üben');
  check('the pill is away while tapping', !(await page.isVisible('#composer')));
  await page.locator('.phrase').first().click(); await wait(300);
  check('with a voice a tap reads the sentence', (await view.sent('say')).at(-1)?.lang === 'en', await view.sent('say'));
  await page.click('#lesson-bar >> text=Fertig'); await wait(900);
  check('„Fertig“ brings back the chat as it was', await page.isVisible('#composer') && !(await page.locator('.task').count()));
  await view.open();
  await page.click('#lesson-bar >> text=Fertig'); await wait(900);
  check('and nothing of the path stays behind', !(await page.locator('.way-head, .leg').count()));
  await view.open();
  check('looking alone fills nothing', await view.fills('cafe') === 'empty,empty,empty' && await view.current() === 'cafe:practise', [await view.fills('cafe'), await view.current()]);
  const talk = async (replies) => {
    for (const reply of replies) {
      await view.emit({ type: 'spoken' });
      if (!(await page.isVisible('#input'))) await tap('#input');
      await page.fill('#input', reply); await page.click('#send'); await wait(2000);
    }
    await view.emit({ type: 'spoken' });
    await page.click('#lesson-bar >> text=Beenden'); await wait(900);
  };
  await view.go('Szene spielen', '.stop[data-scene=cafe][data-step=scene]');
  await talk(['Can I have a coffee please', 'Do you have cake']);
  kept = await view.stored();
  check('two answers are a look back, not yet a unit', (await view.text()).includes('Rückblick') && !kept.log && !kept.stations.cafe.tried, kept);
  await view.toPath();
  await view.go('Szene spielen', '.stop[data-scene=cafe][data-step=scene]');
  await talk(['Can I have a coffee please', 'Do you have cake', 'How much is it']);
  await view.toPath();
  check('three answers fill the whole ring of the scene', await view.fills('cafe') === 'empty,empty,full', await view.fills('cafe'));
  check('and what was said oneself stands there', (await page.textContent('.leg[data-scene=cafe] .goal')).includes('Selbst benutzt: „Can I have a coffee, please?“'), await page.textContent('.leg[data-scene=cafe] .goal'));
  await view.context.close();

  // ------------------------------------------------------------- small phones
  for (const field of [true, false]) {
    view = await visit('adult', { width: 360, height: 640, field });
    ({ page, wait, tap } = view);
    await view.open();
    const how = field ? 'with the text field' : 'as an older install had it';
    const name = field ? 'field' : 'talk';
    await view.fertig(`360×640 path ${how}`);
    await view.clear(`360×640 ${how}`);
    check(`the current stop is in view (360×640 ${how})`, await view.inView('.stop.current .node'));
    await page.screenshot({ path: `${out}/course-small-path-${name}.png` });
    await page.click('.stop.current .node'); await wait(600); await page.waitForTimeout(900);
    check(`what it offers is whole and in view (360×640 ${how})`, await view.inView('.offer'));
    await view.clear(`360×640 ${how}, a stop open`);
    await page.screenshot({ path: `${out}/course-small-station-${name}.png` });
    await tap('.offer button >> text=Üben');
    await tap('#lesson-bar >> text=Weiter');
    const hidden = await page.evaluate(() => {
      const list = document.querySelector('#messages').getBoundingClientRect();
      return [...document.querySelectorAll('.column .tile')].map((t) => t.getBoundingClientRect())
        .filter((b) => b.top < list.top || b.bottom > list.bottom - 8 || b.height < 44).length;
    });
    check(`four pairs on one screen, each large enough (360×640 ${how})`, hidden === 0, hidden);
    await view.fertig(`360×640 exercise ${how}`);
    await page.screenshot({ path: `${out}/course-small-match.png` });
    await view.context.close();
  }
  // Far down the way: the list goes to where one is.
  view = await visit('adult', { width: 360, height: 640 });
  ({ page, wait, tap } = view);
  await page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem('memory') || '{}');
    const log = { days: ['2027-01-03'], total: 3, streak: 2, last: '2027-01-03', points: 40 };
    localStorage.setItem('memory', JSON.stringify({ ...stored, lessons: { level: 'B1', log } }));
  });
  await page.reload(); await wait(3000);
  await view.open(); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/course-small-b1.png` });
  check('the path goes down to the current stop', await view.current() === 'interview:look' && await view.inView('.stop.current .node'), await view.current());
  await page.click('.stop.current .node'); await wait(600); await page.waitForTimeout(900);
  check('with learn days in the head the offer still fits', await view.inView('.offer'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  check('with reduced motion nothing breathes', await page.evaluate(() => getComputedStyle(document.querySelector('.stop.current .circle'), '::after').animationName) === 'none');
  await view.context.close();

  // ----------------------------------------------------------------- children
  view = await visit('kid', { height: 740, width: 360 });
  ({ page, wait, tap } = view);
  await view.open();
  check('up to 12: only the A1 scenes, and no streak', await page.locator('.leg').count() === 5 && !(await page.locator('.jump').count())
    && (await page.textContent('.standing')) === 'Lerntage diese Woche: 0', await view.text());
  await view.clear('children, 360×740');
  await page.screenshot({ path: `${out}/course-kid.png` });
  await view.go('Üben');
  const extra = [];
  await page.screenshot({ path: `${out}/course-kid-look.png` });
  await tap('#lesson-bar >> text=Weiter');
  await page.screenshot({ path: `${out}/course-kid-match.png` });
  await view.fertig('small phone, exercise');
  for (const en of await page.locator('.column.en .tile').allTextContents()) {
    await page.locator('.column.en .tile', { hasText: en }).click();
    await page.locator('.column.de .tile', { hasText: cafe.phrases.find((p) => p.en === en).de }).click();
  }
  await tap('#lesson-bar >> text=Weiter');
  for (let i = 0; i < 4; i++) {
    const phrase = cafe.phrases.find((p) => p.de === null) ?? cafe.phrases[i];
    const tiles = await page.locator('.bank .tile').count();
    extra.push(tiles - words(phrase.en).length);
    await page.locator('.bank .tile').first().click();
    await tap('#lesson-bar >> text=Prüfen');
    await tap('#lesson-bar >> text=Weiter');
  }
  check('no wrong words for children', extra.every((n) => n === 0), extra);
  // All wrong, twice: the round still ends.
  for (let i = 0; i < 4; i++) {
    await page.locator('.bank .tile').first().click();
    await tap('#lesson-bar >> text=Prüfen');
    await tap('#lesson-bar >> text=Weiter');
  }
  check('wrong answers come once more and the round still ends', (await view.text()).includes('Geschafft') && !(await page.locator('.task').count()), await view.text());
  check('one unit: no hint to stop yet', !(await view.text()).includes('Genug für heute'));
  await view.toPath();
  await view.go('Üben', '.stop[data-scene=cafe][data-step=practise]');
  await play(view, cafe);
  check('after two units: enough for today', (await view.text()).includes('Genug für heute.'), await view.text());
  const ends = await view.bar();
  check('„Fertig“ comes first and large', ends[0].label === 'Fertig' && (ends[0].width > ends[1].width || ends[0].height > ends[1].height), ends);
  await page.screenshot({ path: `${out}/course-enough.png` });
  await view.toPath();
  check('the hint stands on the path too', (await page.textContent('.way-head')).includes('Genug für heute.'));
  await view.go('Szene spielen');
  check('it locks nothing', await page.isVisible('#lesson-bar >> text=Hilf mir') && !(await page.locator('.levels').count()));
  await view.context.close();

  check('no page errors', !errors.length, errors);
  console.log(failed ? `${failed} FAILED` : `all ${passed} passed`);
  await browser.close();
})();
