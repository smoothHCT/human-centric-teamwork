// The living light: it follows what the app is really doing (rest, listening,
// thinking, speaking), has a colour for each place, rests when it cannot be
// seen, stands still with „less movement“ and has a gradient in its stead
// where there is no WebGL.
const { chromium } = require('playwright');
const out = __dirname + '/../out';
let failed = 0;
const check = (name, ok, extra) => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(extra) ?? ''); };
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const errors = [];
  const open = async ({ before, ...options } = {}) => {
    const context = await browser.newContext({ viewport: { width: 412, height: 900 }, ...options });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (/Content Security Policy|shader|WebGL: INVALID/i.test(m.text())) errors.push(m.text()); });
    await page.addInitScript(() => {
      const emit = (m) => window.GemmaNative.onmessage({ data: JSON.stringify(m) });
      window.__emit = emit;
      window.__log = [];
      window.__wait = 1500; // how long the model needs
      window.GemmaNative = { postMessage(raw) {
        const m = JSON.parse(raw);
        window.__log.push(m);
        if (m.type === 'status') setTimeout(() => { emit({ type: 'status', state: 'ready' }); emit({ type: 'voice', state: 'ready', index: 1, count: 2, name: 'Anna' }); }, 20);
        if (m.type === 'generate') {
          setTimeout(() => emit({ type: 'token', id: m.id, text: '[happy] Gern! Wie wäre es mit einer cremigen Tomatensuppe? Dazu passt frisches Brot. ' }), window.__wait);
          setTimeout(() => emit({ type: 'done', id: m.id }), window.__wait + 150);
        }
      } };
    });
    await page.addInitScript(() => localStorage.setItem('age', 'adult')); // the age question is answered
    if (before) await page.addInitScript(before);
    await page.goto(`http://localhost:${process.env.PORT || 8765}/`);
    await page.waitForTimeout(1800);
    // as the app does it: the height of the phone's status bar
    await page.evaluate(() => document.documentElement.style.setProperty('--top', '36px'));
    await page.waitForTimeout(300);
    return { page, context };
  };
  const light = (page) => page.evaluate(() => ({ ...document.querySelector('#light').dataset, gl: document.documentElement.dataset.light, body: document.body.dataset.light, place: document.body.dataset.place }));
  const until = (page, state) => page.waitForFunction((s) => document.querySelector('#light').dataset.state === s, state, { timeout: 8000 }).then(() => true, () => false);
  // The mean colour of the upper part of the screen, without what is written there.
  const colour = async (page) => {
    const shot = (await page.screenshot({ clip: { x: 0, y: 0, width: 412, height: 330 } })).toString('base64');
    return page.evaluate(async (data) => {
      const picture = new Image();
      picture.src = `data:image/png;base64,${data}`;
      await picture.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
      const two = canvas.getContext('2d');
      two.drawImage(picture, 0, 0, 1, 1);
      return [...two.getImageData(0, 0, 1, 1).data].slice(0, 3);
    }, shot);
  };
  // Two pictures a moment apart: does anything move?
  const moving = async (page) => {
    const clip = { x: 0, y: 40, width: 412, height: 560 };
    const one = await page.screenshot({ clip, animations: 'allow' });
    await page.waitForTimeout(900);
    return !one.equals(await page.screenshot({ clip, animations: 'allow' }));
  };

  {
    const { page, context } = await open();
    const rest = await light(page);
    check('drawn with WebGL, at rest, in the colour of talking', rest.gl === 'gl' && rest.state === 'idle' && rest.place === 'talk', rest);
    const size = await page.evaluate(() => { const c = document.querySelector('#light'), b = c.getBoundingClientRect(); return [b.x, b.y, b.width, b.height, c.width * c.height]; });
    // (Strokes of light have to be sharp: a point for each of the screen's here.)
    check('it fills the screen, with no more points than it has', size[0] === 0 && size[1] === 0 && size[2] === 412 && size[3] === 900 && size[4] <= 412 * 900, size);
    check('it breathes', await moving(page));
    const head = await page.locator('header').boundingBox();
    check('the head stays below the clock', head.y >= 0 && (await page.locator('#title').boundingBox()).y >= 36, head);
    const last = await page.locator('.ideas button:nth-child(2)').boundingBox(), bar = await page.locator('#composer').boundingBox();
    check('suggestions end above the pill', last.y + last.height <= bar.y, [last, bar]);
    const talk = await colour(page);
    check('talking is blue', talk[2] > talk[0] + 15, talk);

    await page.click('#mic');
    await page.evaluate(() => window.__emit({ type: 'mic', state: 'listening', level: 0.7, onDevice: true }));
    check('listening', await until(page, 'listening') && (await light(page)).body === 'listening', await light(page));
    await page.evaluate(() => window.__emit({ type: 'heard', text: 'Kannst du mir ein Rezept', final: false }));
    await page.waitForTimeout(500);
    const newest = await page.locator('#heard .word.new').allTextContents();
    check('the newest words stand out', newest.join(' ') === 'mir ein Rezept', newest);
    await page.screenshot({ path: `${out}/light-listening.png` });
    await page.evaluate(() => {
      window.__emit({ type: 'heard', text: 'Kannst du mir ein Rezept nennen?', final: true });
      window.__emit({ type: 'mic', state: 'off', onDevice: true, error: '' });
    });
    const flying = () => page.locator('.gathering span').count();
    check('the words of the question draw together', await flying() > 0 && await page.evaluate(() => window.__log.some((m) => m.type === 'generate')), await flying());
    check('thinking for as long as it is waited', await until(page, 'thinking'), await light(page));
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/light-thinking.png` });
    check('and are gone, the drop has them', await page.waitForFunction(() => !document.querySelector('.gathering'), null, { timeout: 2000 }).then(() => true, () => false), await flying());
    check('what is drawn over the page takes no tap and is not read aloud', await page.evaluate(() => {
      const over = document.querySelector('.stream-over');
      return over !== null && over.getAttribute('aria-hidden') === 'true' && getComputedStyle(over).pointerEvents === 'none' && !over.contains(document.elementFromPoint(206, 450));
    }));
    check('speaking once the answer is there', await until(page, 'speaking'), await light(page));
    await page.evaluate(() => window.__emit({ type: 'sound', in: 0, step: 20, loud: Array(150).fill(0.6) }));
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/light-speaking.png` });
    await page.evaluate(() => window.__emit({ type: 'spoken' }));
    check('and at rest again', await until(page, 'idle'), await light(page));
    await page.waitForTimeout(300);
    // (What stands below the answer, „Behalten“, does not undo it.)
    check('with something to read the light steps back', await page.locator('.keep').isVisible() && Number((await light(page)).soft) < 1, await light(page));

    // Each place its colour.
    await page.click('#title'); await page.waitForTimeout(700);
    // (The sheet itself moves: it is taken out of the picture for this look.)
    const sheet = (shown) => page.evaluate((v) => { document.querySelector('.now-root').style.visibility = v; }, shown ? '' : 'hidden');
    await sheet(false);
    check('under the sheet it rests', !(await moving(page)));
    await sheet(true);
    await page.click('.now-root [data-id=learn]'); await page.waitForTimeout(1800);
    const learn = await colour(page);
    check('learning is warm', (await light(page)).place === 'learn' && learn[0] > learn[2], [await light(page), learn]);
    await page.click('#title'); await page.click('.now-root [data-id=translate]'); await page.waitForTimeout(900);
    await page.getByRole('button', { name: 'Verstanden' }).click(); await page.waitForTimeout(1800);
    const translate = await colour(page);
    check('translating is green', (await light(page)).place === 'translate' && translate[1] > translate[0] + 15, [await light(page), translate]);
    await context.close();
  }

  { // ------------------------------------------------------ on a sharp screen
    const { page, context } = await open({ deviceScaleFactor: 3 });
    const points = await page.evaluate(() => document.querySelector('#light').width * document.querySelector('#light').height);
    check('a sharp screen does not make it costly', points <= 1150000, points);
    await context.close();
  }

  { // ------------------------------------------- covered, lost, calm, without
    const { page, context } = await open();
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(300);
    check('a hidden page: it stands', !(await moving(page)));
    await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
    check('and goes on when it is seen again', await moving(page));
    await page.evaluate(() => {
      window.__lose = document.querySelector('#light').getContext('webgl').getExtension('WEBGL_lose_context');
      window.__lose.loseContext();
    });
    await page.waitForTimeout(400);
    const lost = await page.evaluate(() => [document.documentElement.classList.contains('no-gl'), getComputedStyle(document.body, '::before').backgroundImage]);
    check('a lost context: a gradient takes its place', lost[0] && /gradient/.test(lost[1]), lost);
    await page.evaluate(() => window.__lose.restoreContext());
    await page.waitForTimeout(800);
    check('and the light comes back', await page.evaluate(() => !document.documentElement.classList.contains('no-gl')) && await moving(page));
    await context.close();
  }
  {
    const { page, context } = await open({ reducedMotion: 'reduce' });
    check('„less movement“: a still picture', (await light(page)).gl === 'gl' && !(await moving(page)));
    await page.click('#mic');
    await page.evaluate(() => window.__emit({ type: 'mic', state: 'listening', level: 0.7, onDevice: true }));
    check('which still says what goes on', await until(page, 'listening'), await light(page));
    await page.evaluate(() => {
      window.__emit({ type: 'heard', text: 'Hallo du', final: true });
      window.__emit({ type: 'mic', state: 'off', onDevice: true, error: '' });
    });
    check('and no words fly', await page.locator('.gathering').count() === 0);
    await context.close();
  }
  {
    const { page, context } = await open({ before: () => {
      const make = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : make.call(this, kind, ...rest); };
    } });
    const without = await page.evaluate(() => [document.documentElement.dataset.light, document.documentElement.classList.contains('no-gl'), getComputedStyle(document.body, '::before').backgroundImage]);
    check('without WebGL: a gradient, and the app works', without[0] === 'css' && without[1] && /gradient/.test(without[2]), without);
    await page.fill('#input', 'Hallo'); await page.click('#send'); await page.waitForTimeout(2200);
    check('an answer arrives there too', (await page.textContent('#messages')).includes('Tomatensuppe'));
    await context.close();
  }

  check('no page errors', !errors.length, errors);
  console.log(failed ? `${failed} FAILED` : 'all passed');
  await browser.close();
})();
