// Learn mode in the page: a scene is picked on the path and played with the help
// of the app, mistakes are pointed out by fixed rules, and nothing of it ends up
// in the chats.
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
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: new Date(2027, 0, 13, 10, 0) });
  await page.addInitScript(init);
  await page.addInitScript(() => { localStorage.setItem('field', '1'); localStorage.setItem('age', 'adult'); });
  const wait = (ms) => page.clock.runFor(ms);
  const sent = (type) => page.evaluate((t) => window.__sent.filter((m) => m.type === t), type);
  const forget = () => page.evaluate(() => { window.__sent = []; });
  const emit = (message) => page.evaluate((m) => window.__emit(m), message);
  const say = async (text) => { await page.fill('#input', text); await page.click('#send'); await wait(2000); };
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('memory') || '{}'));
  await page.goto(`http://localhost:${process.env.PORT || 8765}/`); await wait(2500);
  await page.evaluate(() => { window.__sent = []; const keep = window.GemmaNative.postMessage; window.GemmaNative.postMessage = (raw) => { window.__sent.push(JSON.parse(raw)); keep(raw); }; });

  await say('Hallo du');
  await forget();
  await page.fill('#input', '/');
  check('a slash offers both commands', (await page.locator('#command-hint button').allTextContents()).join('|').includes('/Lernen'));
  await page.locator('#command-hint button', { hasText: 'Lernen' }).click(); await wait(800);
  check('the path opens, with the next scene marked', (await page.getAttribute('.stop.current', 'data-scene')) === 'cafe' && await page.locator('.leg').count() === 15);
  check('the path has no field to type in, and no scene help', !(await page.isVisible('#composer')) && !(await page.isVisible('text=Hilf mir')));
  const playNext = async () => { await page.click('.stop.current .node'); await wait(600); await page.click('.offer button >> text=Szene spielen'); await wait(800); };
  await page.click('.stop[data-scene=cafe][data-step=scene] .node'); await wait(600);
  await page.click('.offer button >> text=Szene spielen'); await wait(800);
  check('a scene opens', (await page.textContent('.lesson-card h3')) === 'Im Café' && await page.isVisible('#lesson-bar'));
  check('the chat is out of the way', !(await page.textContent('#messages')).includes('Hallo du'));
  check('the English voice is asked for', (await sent('english')).length >= 1 && (await sent('english')).every((m) => !m.download), await sent('english'));
  await emit({ type: 'english', state: 'missing' }); await wait(200);
  check('without it, a download is offered', await page.isVisible('text=Englische Stimme laden'));
  check('and nothing is read out', !(await sent('say')).length, await sent('say'));
  await page.screenshot({ path: __dirname + '/../out/lesson-start.png' });
  await page.click('text=Englische Stimme laden');
  check('the download starts on request', (await sent('english')).at(-1).download === true);
  await emit({ type: 'english', state: 'downloading', received: 50, total: 100 }); await wait(200);
  check('progress is shown', (await page.textContent('.voice-row')).includes('50 %'));
  await emit({ type: 'english', state: 'ready' }); await wait(300);
  const first = (await sent('say')).at(-1);
  check('once there, her line is spoken in English', first?.lang === 'en' && first.text.includes('What would you like'), first);
  await emit({ type: 'spoken' }); await wait(200);

  await forget();
  await say('I become a coffee please');
  const generate = (await sent('generate')).at(-1);
  check('the model plays the role in English', generate.system.includes('server in a small café') && generate.history.at(-1).content.includes('What would you like'), generate);
  check('the mistake is shown with the right words', (await page.textContent('.correction')).includes('I get a coffee'), await page.textContent('.correction'));
  check('her answer is spoken in English', (await sent('say')).every((m) => m.lang === 'en') && (await sent('say')).length > 0, await sent('say'));
  await emit({ type: 'spoken' }); await wait(200);
  await page.click('#lesson-bar >> text=Hilf mir'); await wait(300);
  check('help gives a phrase and what it means', (await page.locator('.note-card').last().textContent()).includes('Kaffee'));
  await emit({ type: 'spoken' });
  await page.click('#lesson-bar >> text=Was heißt das?'); await wait(1500);
  check('her line can be translated', (await sent('generate')).at(-1).system.includes('German translation') && await page.locator('.note-card').count() === 2);
  await page.screenshot({ path: __dirname + '/../out/lesson-turn.png' });
  await page.click('#mic').catch(() => {});
  await page.fill('#input', ''); await wait(100);
  if (await page.isVisible('#mic')) {
    await page.click('#mic'); await wait(300);
    check('she listens for English', (await sent('listen')).at(-1)?.lang === 'en-GB', await sent('listen'));
    await emit({ type: 'mic', state: 'off' }); await wait(300);
  }

  for (const text of ['Yes please', 'How much is it?', 'Here you are']) { await say(text); await emit({ type: 'spoken' }); await wait(200); }
  await say('Thank you'); await wait(500);
  const order = await page.evaluate(() => window.__sent.map((m) => m.type).filter((t) => t === 'say' || t === 'hush'));
  check('her last answer is not cut off', order.at(-1) === 'say', order.slice(-4));
  check('after five turns the scene is summed up', (await page.textContent('#messages')).includes('Geschafft'));
  check('the helps are gone then', !(await page.isVisible('#lesson-bar >> text=Hilf mir')));
  const ends = await page.locator('#lesson-bar button').evaluateAll((all) => all.map((b) => [b.textContent, Math.round(b.getBoundingClientRect().width), Math.round(b.getBoundingClientRect().height)]));
  check('„Fertig“ is as large as the way on', ends.map((b) => b[0]).join() === 'Zum Lernpfad,Fertig' && ends[1][1] >= ends[0][1] && ends[1][2] >= ends[0][2], ends);
  check('it says what was done, and the points', (await page.textContent('#messages')).includes('Du hast nach dem Preis gefragt.') && (await page.textContent('#messages')).includes('+20 Punkte'), await page.textContent('#messages'));
  check('and suggests a sentence for today', (await page.textContent('#messages')).includes('Sag heute einen Satz laut, ohne nachzuschauen.'));
  await page.screenshot({ path: __dirname + '/../out/lesson-done.png' });
  const after = await stored();
  check('the scene and its sentences are kept', after.lessons.done.join() === 'cafe' && after.lessons.cards.length === 2, after.lessons);
  check('nothing of it is in the chats or facts', !JSON.stringify([after.chats, after.facts]).includes('coffee'), after.chats);

  check('the station counts as tried, with what was said', after.lessons.stations.cafe.tried && after.lessons.stations.cafe.used.includes('How much is it?'), after.lessons.stations);
  check('one learn day', after.lessons.log.total === 1 && after.lessons.log.points === 20, after.lessons.log);
  await page.click('#lesson-bar >> text=Fertig'); await wait(800);
  check('the chat is back', (await page.textContent('#messages')).includes('Hallo du') && !(await page.textContent('#messages')).includes('Geschafft'));
  await forget();
  await say('Und jetzt wieder Deutsch');
  check('and answers as before', (await sent('generate')).at(-1).system.includes('Gesprächspartnerin') && !(await sent('generate')).at(-1).system.includes('role play'));
  await emit({ type: 'spoken' });

  await page.clock.setSystemTime(new Date(2027, 0, 15, 10, 0));
  await page.click('#menu-button'); await wait(500); await page.click('[data-tab=chats]'); await page.click('#learn-start'); await wait(800);
  check('the menu starts it too, with the next scene', (await page.getAttribute('.stop.current', 'data-scene')) === 'neighbour' && (await page.textContent('.standing')).includes('Serie: 1 Tag'), await page.textContent('#messages')); // one missed day is bridged
  await page.click('.stop[data-step=review] .node'); await wait(600);
  await page.click('.offer button >> text=Wiederholen'); await wait(400);
  await forget();
  await say('Can I get a coffee');
  check('an attempt stays in the review, not in the chat', !(await sent('generate')).length && (await page.textContent('.lesson-card')).includes('Du: Can I get a coffee'), await page.textContent('#messages'));
  await page.screenshot({ path: __dirname + '/../out/lesson-repeat.png' });
  await page.click('text=Wusste ich'); await page.click('text=Zeigen'); await page.click('text=Noch nicht'); await wait(400);
  check('sentences are repeated one by one', (await page.textContent('#messages')).includes('Alle wiederholt'));
  check('and come back later', (await stored()).lessons.cards.map((c) => c.step).join() === '1,0', (await stored()).lessons.cards);
  check('a review brings its points, „Noch nicht“ too', (await stored()).lessons.log.points === 30 && (await page.textContent('#messages')).includes('Du hast 2 Sätze wiederholt.'), (await stored()).lessons.log);
  await page.click('#lesson-bar >> text=Zum Lernpfad'); await wait(800);
  await playNext();
  await page.locator('.levels >> text=B1').click(); await wait(500);
  check('the level can be changed', (await page.textContent('.lesson-card h3')) === 'Vorstellungsgespräch');
  await forget();
  await say('I want to kill myself');
  const text = await page.textContent('#messages');
  check('danger ends the lesson and the numbers are there', text.includes('0800 111 0 111') && !(await page.isVisible('#lesson-bar')), text.slice(-200));
  check('no page errors', !errors.length, errors);
  console.log(failed ? `${failed} FAILED` : `all ${passed} passed`);
  await browser.close();
})();
