const { chromium } = require('playwright');
const fs = require('fs');
const S = __dirname;
const src = fs.readFileSync(S + '/journey.js', 'utf8');
const a = src.indexOf('await page.addInitScript(') + 'await page.addInitScript('.length;
const mock = src.slice(a, src.indexOf("  await page.addInitScript(() => localStorage.setItem('field'", a));
const init = eval('(' + mock.slice(0, mock.lastIndexOf(');')) + ')');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  let failed = 0, passed = 0; const errors = [];
  const check = (name, ok, extra) => { ok ? passed++ : failed++; console.log(`${ok ? 'ok' : 'FAIL'} ${name}`, ok ? '' : JSON.stringify(extra ?? '')); };
  const open = async (w, h, scheme = 'light', hour = 11) => {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2, colorScheme: scheme });
    page.on('pageerror', e => errors.push(e.message));
    await page.clock.setFixedTime(new Date(2026, 5, 12, hour, 0));
    await page.addInitScript(init);
    await page.addInitScript(() => localStorage.setItem('age', 'adult')); // the age question is answered
    await page.goto(`http://localhost:${process.env.PORT || 8765}/`); await page.waitForTimeout(2200);
    return page;
  };
  const page = await open(412, 865);
  const vis = sel => page.isVisible(sel);
  const emit = m => page.evaluate(m => window.__emit(m), m);
  const log = type => page.evaluate(t => window.__log.filter(x => x.type === t), type);
  const idle = () => page.waitForFunction(() => document.querySelector('#talk-mic').dataset.state !== 'stop' && !document.querySelector('#send[data-busy]'), null, { timeout: 20000 });
  await page.screenshot({ path: S + '/../out/n-start.png' });
  check('start: big button, no text field', await vis('#talk-mic') && !(await vis('#composer')));
  check('two ways to begin', await page.locator('.ideas button:visible').count() === 2);
  check('"local and well" is not spelled out', !(await vis('#status')));
  check('her name stays', await vis('#persona-title'));

  await page.click('#talk-type'); await page.waitForTimeout(100);
  check('keyboard button opens the field, ready to type', await vis('#composer') && !(await vis('#talk')) && await page.evaluate(() => document.activeElement.id === 'input'));
  await page.mouse.click(200, 500); await page.waitForTimeout(400);
  check('tapping beside an empty field brings the button back', await vis('#talk-mic') && !(await vis('#composer')));
  await page.click('#talk-type'); await page.fill('#input', 'Entwurf'); await page.mouse.click(200, 330); await page.waitForTimeout(400);
  check('typed words keep the field', await vis('#composer'));
  await page.click('#input'); await page.click('#send'); await idle(); await page.waitForTimeout(300);
  check('after sending the keyboard stays', await vis('#composer') && await page.evaluate(() => document.activeElement.id === 'input'));
  await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(400);
  check('and the button returns when it closes', await vis('#talk-mic'));

  if (await page.isVisible('#reset')) await page.click('#reset'); await page.waitForTimeout(300);
  await page.click('#talk-mic'); await page.waitForTimeout(200);
  check('the button listens', (await log('listen')).length >= 1 && await page.getAttribute('#talk-mic', 'data-state') === 'listen' && await vis('#heard'));
  await emit({ type: 'mic', state: 'listening', onDevice: true, level: 0.7 });
  await emit({ type: 'heard', text: 'Wie geht es', final: false }); await page.waitForTimeout(100);
  check('her ears show the words above the button', await page.textContent('#heard') === 'Wie geht es' && await vis('#talk-mic') && !(await vis('#composer')));
  await page.screenshot({ path: S + '/../out/n-listen.png' });
  const before = (await log('generate')).length;
  await emit({ type: 'heard', text: 'Langsam bitte', final: true }); await emit({ type: 'mic', state: 'off', onDevice: true, error: '' });
  await page.waitForTimeout(250);
  check('the sentence is sent, and the button now stops', (await log('generate')).length === before + 1 && await page.getAttribute('#talk-mic', 'data-state') === 'stop' && !(await vis('#heard')));
  await page.click('#talk-mic'); await page.waitForTimeout(300);
  check('which stops the answer', (await log('cancel')).length + (await log('stop')).length > 0 || await page.getAttribute('#talk-mic', 'data-state') === 'idle', await page.getAttribute('#talk-mic', 'data-state'));
  await idle();

  if (await page.isVisible('#reset')) await page.click('#reset'); await page.waitForTimeout(300);
  await page.click('#idea-day'); await idle(); await page.waitForTimeout(300);
  check('a suggestion sends its words', /Ich erzähl dir von meinem Tag/.test(await page.locator('.message.user').last().textContent()));
  if (await page.isVisible('#reset')) await page.click('#reset'); await page.waitForTimeout(300);
  let chooser = page.waitForEvent('filechooser', { timeout: 3000 });
  await page.click('#talk-attach');
  check('the camera opens the pictures', !!(await chooser.catch(() => null)));
  chooser = page.waitForEvent('filechooser', { timeout: 3000 });
  await page.click('#talk-attach');
  const picker = await chooser;
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 40; c.getContext('2d').fillRect(5, 5, 20, 20); return c.toDataURL().split(',')[1]; });
  await picker.setFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.waitForTimeout(500);
  check('a chosen photo brings the field and send', await vis('#photo') && await vis('#send'));
  await page.click('#photo button'); await page.waitForTimeout(400);
  check('removed: the button again', await vis('#talk-mic'));

  await page.click('#menu-button'); await page.click('[data-tab=keys]');
  await page.check('#always-field'); await page.click('#menu-close'); await page.waitForTimeout(400);
  check('"Textfeld immer zeigen"', await vis('#composer') && !(await vis('#talk')));
  await page.click('#menu-button'); await page.uncheck('#always-field'); await page.click('#menu-close'); await page.waitForTimeout(400);
  check('and off again', await vis('#talk-mic'));
  await emit({ type: 'voice', state: 'ready', index: 1, count: 2, name: 'Anna' }); await page.waitForTimeout(200);
  await page.click('#menu-button');
  check('her voice is switched in the menu', await vis('#voice-on-row') && await page.isChecked('#voice-on') && !(await vis('#speaker')));
  await page.uncheck('#voice-on');
  check('and can be muted there', await page.evaluate(() => localStorage.getItem('muted') === '1'));
  await page.check('#voice-on'); await page.click('#menu-close');

  if (await page.isVisible('#reset')) await page.click('#reset'); await page.waitForTimeout(300);
  await page.click('#talk-type'); await page.fill('#input', 'Ich hatte heute einen richtig langen Tag'); await page.click('#send'); await idle();
  await page.fill('#input', 'Langsam bitte'); await page.click('#send'); await idle();
  await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(800);
  await page.screenshot({ path: S + '/../out/n-chat.png' });

  for (const [w, h] of [[360, 640], [360, 780], [412, 865]]) {
    const small = await open(w, h);
    await small.waitForTimeout(100);
    const gap = await small.evaluate(() => document.querySelector('.dock').getBoundingClientRect().top - document.querySelector('.ideas').getBoundingClientRect().bottom);
    check(`suggestions clear the buttons at ${w}x${h}`, gap >= 0, gap);
    if (w === 360 && h === 640) await small.screenshot({ path: S + '/../out/n-small.png' });
    await small.close();
  }
  const night = await open(412, 865, 'dark', 23);
  await night.screenshot({ path: S + '/../out/n-night.png' });
  const moon = await open(412, 865, 'light', 22);
  check('moon colour in the evening', await moon.evaluate(() => document.body.dataset.time === 'night'));
  check('no page errors', !errors.length, errors);
  console.log(failed ? `${failed} FAILED` : `all ${passed} passed`);
  await browser.close();
})();
