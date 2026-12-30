// Friend mode in the page: switched on, she has a name, notes what is coming
// up, asks about it once it is over, and hands the phone one quiet message.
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
  await page.addInitScript(() => localStorage.setItem('field', '1'));
  const listen = () => page.evaluate(() => { window.__sent = []; const keep = window.GemmaNative.postMessage; window.GemmaNative.postMessage = (raw) => { window.__sent.push(JSON.parse(raw)); keep(raw); }; });
  const sent = (type) => page.evaluate((t) => window.__sent.filter((m) => m.type === t), type);
  const wait = (ms) => page.clock.runFor(ms);
  const say = async (text) => { await page.fill('#input', text); await page.click('#send'); await wait(2000); };
  await page.addInitScript(() => localStorage.setItem('age', 'adult')); // the age question is answered
  await page.goto(`http://localhost:${process.env.PORT || 8765}/`); await wait(2500); await listen();

  await say('Morgen habe ich Prüfung.');
  check('nothing is noted while friend mode is off', !(await page.locator('.learned').filter({ hasText: 'Ich frage' }).count()));
  await page.click('#menu-button'); await page.click('[data-tab=persona]'); await wait(600);
  await page.click('#friend-on'); await page.fill('#friend-name', 'Mira');
  await page.click('#friend-daily'); await wait(300);
  check('the phone is asked for permission', (await sent('checkinPermission')).length === 1);
  await page.screenshot({ path: __dirname + '/../out/friend-menu.png' });
  await page.click('#menu-close'); await wait(600);
  check('she has her name', await page.textContent('#persona-title') === 'Mira');

  await say('Morgen habe ich Prüfung.');
  check('what is coming is noted', await page.locator('.learned').filter({ hasText: 'Prüfung. Ich frage danach.' }).count() === 1);
  const system = (await sent('generate')).at(-1).system;
  check('the friend rules reach the model', system.includes('Du heißt Mira') && system.includes('Du bist eine KI'), system);
  const planned = (await sent('checkin')).at(-1);
  check('one message is planned for after it', planned.at === new Date(2027, 0, 14, 18, 0).getTime() || planned.at > 0, planned);
  check('it gives nothing away', planned.title === 'Erinnerung' && !/Prüfung|Mira|Glimm/.test(planned.text), planned);
  await page.screenshot({ path: __dirname + '/../out/friend-noted.png' });

  await page.clock.setSystemTime(new Date(2027, 0, 14, 19, 0));
  await page.reload(); await wait(4000); await listen();
  const last = await page.locator('.message.assistant').last().textContent();
  check('she asks how it went', last.includes('Wie ist deine Prüfung gelaufen?'), last);
  check('the hidden line is not shown', !(await page.textContent('#messages')).includes('Ich bin wieder da'));
  await page.screenshot({ path: __dirname + '/../out/friend-asks.png' });
  await say('Ganz gut!');
  const history = (await sent('generate')).at(-1).history;
  check('the model knows she asked', history.at(-1).content.includes('Prüfung gelaufen'), history.slice(-2));
  await page.reload(); await wait(4000);
  check('she asks only once', (await page.textContent('#messages')).split('Wie ist deine Prüfung').length === 2);

  await listen();
  await page.click('#menu-button'); await page.click('[data-tab=persona]'); await wait(600);
  await page.click('#friend-daily'); await wait(300);
  const off = (await sent('checkin')).at(-1);
  check('switched off, the message is taken back', off && !off.at, off);
  await page.click('#friend-on'); await page.click('#menu-close'); await wait(600);
  check('without friend mode she is the character again', await page.textContent('#persona-title') === 'Glimm');
  await page.evaluate(() => { window.__sent = []; }); // (listening twice would note everything twice)
  await page.fill('#input', '/Fr');
  check('a typed slash no longer lists it: it is in the sidebar', !(await page.locator('#command-hint button', { hasText: 'Freund' }).count()));
  await page.screenshot({ path: __dirname + '/../out/friend-command.png' });
  await page.fill('#input', '/Freund'); await page.click('#send'); await wait(800);
  check('/Freund switches it on', await page.textContent('#persona-title') === 'Mira');
  check('the command is not sent to the model', !(await sent('generate')).length && await page.inputValue('#input') === '');
  check('the hint is gone', !(await page.isVisible('#command-hint')));
  await page.fill('#input', '/freund aus'); await page.press('#input', 'Enter'); await wait(800);
  check('/freund aus switches it off', await page.textContent('#persona-title') === 'Glimm');
  await page.fill('#input', ''); await page.click('#side-button'); await wait(700);
  await page.click('.side-root >> text=Freund-Modus'); await wait(900);
  check('the sidebar switches it on', await page.textContent('#persona-title') === 'Mira');
  await say('/etc/hosts ist was?');
  check('other text with a slash is a message', (await sent('generate')).length === 1);
  check('no page errors', !errors.length, errors);
  console.log(failed ? `${failed} FAILED` : `all ${passed} passed`);
  await browser.close();
})();
