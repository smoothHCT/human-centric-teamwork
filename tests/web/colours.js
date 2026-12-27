const { chromium } = require('playwright');
const out = __dirname + '/../out';
let failed = 0;
const check = (name, ok, extra) => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(extra) ?? ''); };
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const errors = [];
  const page = await browser.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2, colorScheme: 'dark' });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const emit = (m) => window.GemmaNative.onmessage({ data: JSON.stringify(m) });
    window.__emit = emit;
    window.GemmaNative = { postMessage(raw) {
      const m = JSON.parse(raw);
      if (m.type === 'status') setTimeout(() => { emit({ type: 'status', state: 'ready' }); emit({ type: 'voice', state: 'ready', index: 1, count: 2, name: 'Anna' }); }, 20);
      if (m.type === 'generate') { setTimeout(() => emit({ type: 'token', id: m.id, text: '[happy] Gern! Wie wäre es mit einer cremigen Tomatensuppe? Dazu passt frisches Brot. ' }), 50); setTimeout(() => emit({ type: 'done', id: m.id }), 200); }
    } };
  });
  await page.addInitScript(() => localStorage.setItem('age', 'adult')); // the age question is answered
  await page.goto(`http://localhost:${process.env.PORT || 8765}/`); await page.waitForTimeout(2500);
  // as the app does it: the height of the phone's status bar
  await page.evaluate(() => document.documentElement.style.setProperty('--top', '36px'));
  await page.waitForTimeout(500);
  const at = (seconds) => page.evaluate((t) => { for (const a of document.getAnimations()) if (['violet', 'ember'].includes(a.animationName)) { a.pause(); a.currentTime = t * 1000; } }, seconds);
  const opacity = () => page.evaluate(() => ['violet', 'ember'].map((c) => +getComputedStyle(document.querySelector('#sky .' + c)).opacity));
  const shot = async (seconds, name) => { await at(seconds); await page.waitForTimeout(250); await page.screenshot({ path: `${out}/${name}.png` }); return opacity(); };
  const blue = await shot(0, '1'), violet = await shot(10, '2'), ember = await shot(20, '3');
  check('blue, then violet, then ember', blue[0] === 0 && blue[1] === 0 && violet[0] === 1 && violet[1] === 0 && ember[1] === 1, [blue, violet, ember]);
  const sky = await page.locator('#sky').boundingBox(), head = await page.locator('header').boundingBox();
  check('colour reaches the very top, the buttons stay below the clock', sky.y === 0 && sky.height === 900 && head.y >= 36, [sky, head]);
  const last = await page.locator('.ideas button:nth-child(2)').boundingBox(), bar = await page.locator('.talk-row').boundingBox();
  check('suggestions end above the bar', last.y + last.height <= bar.y, [last, bar]);
  await at(20); await page.click('#talk-mic');
  await page.evaluate(() => { window.__emit({ type: 'mic', state: 'on', level: 0.6, onDevice: true }); window.__emit({ type: 'heard', text: 'Kannst du mir ein Rezept', final: false }); });
  await page.waitForTimeout(800); await page.screenshot({ path: `${out}/4.png` });
  await page.evaluate(() => window.__emit({ type: 'heard', text: 'Kannst du mir ein Rezept nennen?', final: true }));
  await page.waitForTimeout(900);
  await page.evaluate(() => window.__emit({ type: 'mouth', in: 0, step: 20, open: Array(150).fill(0.4), wide: Array(150).fill(0.3), loud: Array(150).fill(0.2) }));
  await page.waitForTimeout(1600); await shot(0, '5');
  check('no page errors', !errors.length, errors);
  console.log(failed ? `${failed} FAILED` : 'all passed');
  await browser.close();
})();
