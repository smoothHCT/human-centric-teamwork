// Starts the page the way Android's WebView does without DOM storage: localStorage is null.
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 412, height: 865 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { value: null });
    const emit = m => window.GemmaNative.onmessage({ data: JSON.stringify(m) });
    window.GemmaNative = { postMessage(raw) {
      const m = JSON.parse(raw);
      if (m.type === 'status') setTimeout(() => { emit({ type: 'status', state: 'ready' }); emit({ type: 'voice', state: 'ready' }); }, 20);
      if (m.type === 'generate') setTimeout(() => { emit({ type: 'token', id: m.id, text: '[happy] Hallo, schön dich zu sehen.' }); emit({ type: 'done', id: m.id }); }, 50);
    } };
  });
  await page.goto(`http://localhost:${process.env.PORT || 8765}/`); await page.waitForTimeout(1500);
  // Nothing can be remembered here: the age is asked, and holds until closed.
  await page.click('#age [data-age=adult]'); await page.waitForTimeout(700);
  console.log('status:', await page.textContent('#status'), '| greeting:', await page.isVisible('#greeting'));
  if (await page.isVisible('#greeting')) {
    await page.click('#talk-type'); await page.fill('#input', 'Hi'); await page.click('#send'); await page.waitForTimeout(600);
    if (await page.isVisible('#speaker')) await page.click('#speaker');
    console.log('replies:', await page.locator('.message.assistant').count(), '| speaker:', await page.getAttribute('#speaker', 'aria-label'));
  }
  console.log('errors:', errors);
  await browser.close();
})();
