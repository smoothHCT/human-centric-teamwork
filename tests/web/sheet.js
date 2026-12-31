const { chromium } = require('playwright');
const { sheet, menu } = require('../nav');
let failed = 0;
const check = (name, ok, extra) => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(extra)); };
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  // tall phone, small phone, keyboard open, sideways, wide screen
  for (const [w, h] of [[412, 865], [360, 640], [412, 480], [844, 390], [1280, 800]]) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.addInitScript(() => {
      const emit = (m) => window.GemmaNative.onmessage({ data: JSON.stringify(m) });
      window.GemmaNative = { postMessage(raw) {
        const m = JSON.parse(raw);
        if (m.type === 'status') setTimeout(() => { emit({ type: 'status', state: 'ready' }); emit({ type: 'voice', state: 'ready', index: 1, count: 2, name: 'Anna' }); }, 20);
      } };
    });
    await page.addInitScript(() => localStorage.setItem('age', 'adult')); // the age question is answered
    await page.goto(`http://localhost:${process.env.PORT || 8765}/`); await page.waitForTimeout(1200);
    await menu(page); await page.waitForTimeout(700);
    const seen = [];
    for (const tab of ['chats', 'persona', 'facts', 'keys', 'chats']) {
      await page.click(`.tabs [data-tab="${tab}"]`); await page.waitForTimeout(450);
      seen.push(await page.evaluate(() => { const b = document.querySelector('#menu').getBoundingClientRect(), t = document.querySelector('.tabs').getBoundingClientRect(); return [Math.round(b.top), Math.round(b.height), Math.round(t.top)]; }));
    }
    check(`${w}x${h}: sheet and tabs stay where they are`, new Set(seen.map(String)).size === 1 && seen[0][0] >= 0 && seen[0][0] + seen[0][1] <= h, seen);
    // the longest tab still scrolls to its last button
    await page.click('.tabs [data-tab="keys"]'); await page.waitForTimeout(450);
    const save = page.locator('#keys-form button[type=submit]'); await save.scrollIntoViewIfNeeded();
    const b = await save.boundingBox();
    check(`${w}x${h}: the last button can be reached`, b.y >= 0 && b.y + b.height <= h + 1, b);
    await page.close();
  }
  console.log(failed ? `${failed} FAILED` : 'all passed');
  await browser.close();
})();
