// Age groups in the page: the question before learning starts, and what each
// group may do in the whole app: after a restart, by "/" commands, the menu and
// what other apps share.
const { chromium } = require('playwright');
const { sheet, menu } = require('../nav');
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/journey.js', 'utf8');
const a = src.indexOf('await page.addInitScript(') + 'await page.addInitScript('.length;
const mock = src.slice(a, src.indexOf("  await page.addInitScript(() => localStorage.setItem('field'", a));
const init = eval('(' + mock.slice(0, mock.lastIndexOf(');')) + ')');
const out = __dirname + '/../out';

// Wraps the stand-in before the page runs: every message is logged from the
// first one on, and the keys a person once entered are reported.
const spy = () => {
  window.__sent = [];
  const app = window.GemmaNative;
  const post = app.postMessage;
  app.postMessage = (raw) => {
    const message = JSON.parse(raw);
    window.__sent.push(message);
    const entered = JSON.parse(localStorage.getItem('test-keys') || 'null');
    if (entered && message.type === 'status') {
      setTimeout(() => window.__emit({ type: 'keys', ...entered }), 60);
    }
    // (window.__slow: she goes on talking instead of being done at once.)
    if (message.type !== 'restrict' && !(window.__slow && message.type === 'say')) post(raw);
  };
};

// Someone who has used everything: a chat, a note, a plan, friend mode with
// the daily message, keys for all online services.
const used = () => {
  if (localStorage.getItem('memory')) return;
  localStorage.setItem('memory', JSON.stringify({
    chats: [{ id: 'old', title: 'Geheimer Chat', updated: 1, messages: [
      { role: 'user', content: 'Mein Geheimnis', text: 'Mein Geheimnis' },
      { role: 'assistant', content: '[neutral] Bleibt bei uns.' },
    ] }],
    current: 'old',
    facts: ['Heißt Karla'],
    persona: 'warm',
    friend: { on: true, daily: true, name: 'Mira', plans: [{ what: 'Prüfung', day: '2027-01-14', text: 'x', gender: 'f', kind: 'went' }] },
  }));
  localStorage.setItem('test-keys', JSON.stringify({ wikipedia: true, elevenlabs: true, deepseek: true, openrouter: false, provider: 'gemma' }));
};

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let failed = 0, passed = 0; const errors = [];
  const check = (name, ok, extra) => { ok ? passed++ : failed++; console.log(`${ok ? 'ok' : 'FAIL'} ${name}`, ok ? '' : JSON.stringify(extra ?? '')); };

  async function open(...scripts) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install({ time: new Date(2027, 0, 13, 10, 0) });
    await page.addInitScript(init);
    await page.addInitScript(spy);
    await page.addInitScript(() => localStorage.setItem('field', '1'));
    for (const script of scripts) await page.addInitScript(script);
    const wait = (ms) => page.clock.runFor(ms);
    await page.goto(`http://localhost:${process.env.PORT || 8765}/`); await wait(3500);
    return {
      page,
      wait,
      sent: (type) => page.evaluate((t) => window.__sent.filter((m) => !t || m.type === t), type),
      forget: () => page.evaluate(() => { window.__sent = []; }),
      emit: (message) => page.evaluate((m) => window.__emit(m), message),
      say: async (text) => { await page.fill('#input', text); await page.click('#send'); await wait(2500); },
      command: async (text) => { await page.fill('#input', text); await page.press('#input', 'Enter'); await wait(900); },
      age: () => page.evaluate(() => localStorage.getItem('age')),
      text: (selector = '#messages') => page.textContent(selector),
      seen: (selector) => page.isVisible(selector),
      menu: async () => { await menu(page); await wait(800); },
      // „Was jetzt?“, opened to be looked at, and what it offers.
      now: async () => { await page.click('#title'); await wait(800); return page.$$eval('.now-root [data-id]', (all) => all.map((e) => e.dataset.id).join()); },
      away: async () => { await page.keyboard.press('Escape'); await wait(800); },
      closeMenu: async () => { await page.click('#menu-close'); await wait(800); },
      // From the path into the scene one is at.
      scene: async () => {
        await page.click('.stop.current .node'); await wait(900);
        await page.click('.offer button >> text=Szene spielen'); await wait(900);
      },
    };
  }

  // ------------------------------------------- the first start of a new profile
  {
    const t = await open();
    const { page, wait } = t;
    const sheet = () => page.evaluate(() => {
      const style = getComputedStyle(document.querySelector('#age'));
      return { open: document.querySelector('#age').open, moves: style.transitionProperty, time: style.transitionDuration };
    });
    const up = await sheet();
    check('the question is there at once', up.open);
    check('it moves in like a sheet', /opacity/.test(up.moves) && /translate/.test(up.moves) && parseFloat(up.time) > 0, up);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    check('and stands still with „reduced motion“', parseFloat((await sheet()).time) === 0, await sheet());
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    check('nothing is preselected', await page.evaluate(() => !document.activeElement.matches('#age button')
      && !document.querySelector('#age [aria-pressed], #age [aria-selected], #age :checked')));
    check('three answers, no date of birth, no way around', (await page.locator('#age button:visible').allTextContents()).join('|') === 'Bis 12|13 bis 17|18 oder älter' && !(await page.locator('#age input').count()), await page.locator('#age button:visible').allTextContents());
    check('with the note that it is a program', (await t.text('.age-question')).includes('Ich bin ein Computerprogramm und kann mich irren.'));
    await page.screenshot({ path: `${out}/age-question.png` });

    for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await wait(500); }
    check('Escape does not close it', (await sheet()).open && await t.age() === null);
    await page.mouse.click(8, 8); await wait(500);
    check('nor a tap beside it', (await sheet()).open);
    // (What the app does for its back button, and anything else that closes it.)
    check('the back button leaves it alone', await page.evaluate(() => !document.querySelector('dialog[open]:not([data-required])')));
    await page.evaluate(() => document.querySelector('#age').close()); await wait(900);
    check('closed by force, it is back', (await sheet()).open && await t.age() === null);

    // Nothing works before the answer.
    await page.evaluate(() => {
      document.querySelector('#input').value = '/lernen';
      document.querySelector('#composer').requestSubmit();
      document.querySelector('#input').value = 'Hallo';
      document.querySelector('#composer').requestSubmit();
      document.querySelector('#mic').click();
      document.querySelector('#idea-day').click();
      document.querySelector('#input').value = '';
    });
    await wait(2000);
    const before = await t.sent();
    check('no chat, no command, no microphone', !before.some((m) => ['generate', 'search', 'listen', 'say', 'english'].includes(m.type)) && !(await t.seen('#lesson-bar')) && !(await t.seen('#composer')) && !(await t.seen('#mic')), before);
    check('and the app is told to keep to the phone', before[0]?.type === 'restrict' && before[0].minor === true, before.slice(0, 3));

    await t.forget();
    await page.click('#age [data-age=adult]'); await wait(2000);
    // (It slides away in real time, which the made-up clock does not move.)
    await page.locator('#age').waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
    check('answered, it is stored and gone', await t.age() === 'adult' && !(await t.seen('#age')));
    check('and everything opens', (await t.sent('restrict')).at(-1)?.minor === false && await t.seen('.ideas') && await t.seen('#composer'));
    await t.say('Hallo du');
    check('the chat answers', (await t.sent('generate')).length === 1);
    await page.context().close();
  }

  // ------------------------------------------- asked once, and it stays so
  {
    const t = await open();
    const { page, wait } = t;
    await page.click('#age [data-age=teen]'); await wait(1500);
    // (It fades out in real time, which the faked clock does not move.)
    await page.locator('#age').waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
    let asked = 0;
    const count = async () => { if (await t.seen('#age')) asked++; };
    await t.command('/lernen'); await count();
    await t.scene(); await count();
    await page.locator('.levels >> text=B1').click(); await wait(900); await count();
    await t.command('/lernen aus');
    if (await t.seen('#reset')) { await page.click('#reset'); await wait(600); }
    await t.command('/lernen'); await count();
    await page.reload(); await wait(4000); await count();
    await t.command('/lernen'); await count();
    // From „Was jetzt?“: the tile ends the lesson that is open, and starts it again.
    await sheet(page, 'learn'); await wait(900); await count();
    await sheet(page, 'learn'); await wait(900); await count();
    check('asked exactly once, also after a restart', asked === 0 && await t.age() === 'teen' && await t.seen('#lesson-bar'), { asked, age: await t.age() });
    await page.click('#lesson-bar >> text=Fertig'); await wait(900); // (there is no field on the path)
    await t.now();
    check('„Was jetzt?“ shows the saved answer', await t.seen('.now-root [data-id=age]') && (await t.text('.now-root [data-id=age]')).includes('13 bis 17'), await t.text('.now-root [data-id=age]'));
    await page.screenshot({ path: `${out}/age-settings.png` });
    await page.context().close();
  }

  // ------------------------------------------------- after an update, shared
  for (const [group, kept] of [['adult', true], ['teen', true], ['kid', false]]) {
    const t = await open(used);
    const { page, wait } = t;
    if (group === 'adult') {
      check('someone who updates is asked at the next start', await t.seen('#age'));
      check('nothing of before is shown or sent meanwhile', !(await t.text()).includes('Geheimnis') && !(await t.sent('generate')).length && (await t.sent('checkin')).every((m) => !m.at), await t.sent());
    }
    await t.emit({ type: 'shared', text: 'Geteilter Text', image: '' }); await wait(600);
    check(`a text shared before the answer waits (${group})`, await t.seen('#age') && await page.inputValue('#input') === '');
    await page.click(`#age [data-age=${group}]`); await wait(2500);
    check(kept ? `and is in the field afterwards (${group})` : 'up to 12 it is dropped', await page.inputValue('#input') === (kept ? 'Geteilter Text' : ''), await page.inputValue('#input'));
    if (group === 'adult') {
      check('the old chat is still the open one', (await t.text()).includes('Mein Geheimnis') && (await page.evaluate(() => JSON.parse(localStorage.getItem('memory')).current)) === 'old');
      check('and the evening message is planned again', (await t.sent('checkin')).at(-1)?.at > 0, await t.sent('checkin'));
    }
    await page.context().close();
  }

  // ---------------------------------------------------------------- up to 12
  {
    const t = await open(used);
    const { page, wait } = t;
    await t.forget();
    await page.click('#age [data-age=kid]'); await wait(2500);
    check('only the group is stored', await t.age() === 'kid'
      && !(await page.evaluate(() => Object.keys(localStorage).some((key) => /birth|geburt/i.test(key)))));
    const first = await t.sent();
    check('the app is told', first.some((m) => m.type === 'restrict' && m.minor === true), first);
    check('the waiting message is taken back', first.filter((m) => m.type === 'checkin').every((m) => !m.at) && first.some((m) => m.type === 'checkin'), first);
    check('the learning path opens', await t.seen('#lesson-bar') && !(await t.text()).includes('Geheimnis'));

    // The app is started anew.
    await page.reload(); await wait(4000);
    const boot = await t.sent();
    check('after a restart the app is told before anything else', boot[0]?.type === 'restrict' && boot[0].minor === true, boot.slice(0, 3));
    check('and begins on the path', await t.seen('#lesson-bar') && !(await t.text()).includes('Geheimnis'));
    check('nothing to type or speak there', !(await t.seen('#composer')) && !(await t.seen('#mic')));
    await page.screenshot({ path: `${out}/age-kid-path.png` });
    await page.click('#lesson-bar >> text=Fertig'); await wait(1200);
    check('after „Fertig“ there is no chat, only the way back', await t.seen('#to-learn') && !(await t.seen('.ideas')) && !(await t.seen('#composer')) && !(await t.seen('#mic')) && !(await t.seen('#reset')) && !(await t.text()).includes('Geheimnis'));
    check('nor a friend’s name', await t.text('#persona-title') === 'Lernen');
    await page.screenshot({ path: `${out}/age-kid-home.png` });

    // What other apps hand over.
    await t.emit({ type: 'shared', text: 'Geteilter Text', image: '' }); await wait(600);
    const picture = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    await t.emit({ type: 'shared', text: '', image: picture }); await wait(600);
    check('shared text and pictures are dropped', await page.inputValue('#input') === '' && !(await t.seen('#photo')) && !(await t.seen('#composer')));

    // All there is to reach.
    const offered = await t.now();
    check('„Was jetzt?“ holds learning and the age group only', offered === 'learn,age' && !(await t.seen('#menu')), offered);
    check('no chats, notes or plans are in it', !/Geheimer|Karla|Prüfung/.test(await t.text('.now-root')), await t.text('.now-root'));
    await page.screenshot({ path: `${out}/age-kid-menu.png` });
    check('no choice of character anywhere', !(await t.seen('[data-panel=persona]')) && !(await t.seen('#friend-on')));
    await t.away();

    // A scene: the only place with a field.
    await page.click('#to-learn'); await wait(900);
    await t.scene();
    check('in a scene there is a field, no microphone', await t.seen('#composer') && !(await t.seen('#mic')));
    // (The plus opens „Was jetzt?“; for a child there is no photo in it.)
    await page.click('#attach'); await wait(800);
    check('and no way to a photo', await t.seen('.now-root') && !(await t.seen('.now-root [data-id=photo]')));
    await t.away();
    await page.fill('#input', '/');
    check('a child is offered nothing for „/“', !(await page.locator('#command-hint button').count()), await page.locator('#command-hint button').allTextContents());
    await t.command('/freund');
    check('/freund does nothing', await t.text('#persona-title') === 'Lernen' && (await t.text('#voice-note')).includes('nicht'), await t.text('#voice-note'));
    await t.say('I like music');
    await page.screenshot({ path: `${out}/age-kid-scene.png` });
    check('nothing is read out: an ElevenLabs key is entered', !(await t.sent('say')).length, await t.sent('say'));
    check('nothing is searched and no permission asked', !(await t.sent('search')).length && !(await t.sent('checkinPermission')).length && !(await t.sent('listen')).length);
    const asked = await t.sent('generate');
    check('the model only plays the scene', asked.every((m) => !/Gesprächspartnerin|Internetsuche/.test(m.system)), asked);

    // In danger: the fixed words, no model.
    await t.forget();
    await t.say('I want to kill myself');
    const help = await t.text();
    check('the fixed help, with 116 111 and a grown-up', help.includes('Sag es einem Erwachsenen') && help.includes('116 111') && help.includes('14 bis 20 Uhr') && help.includes('112'), help);
    check('no model answers', !(await t.sent('generate')).length, await t.sent('generate'));
    check('the lesson is over and there is a way back', !(await t.seen('#lesson-bar')) && await t.seen('.back-to-learn') && !(await t.seen('#composer')));
    await page.screenshot({ path: `${out}/age-kid-help.png` });
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('memory')));
    check('the old chat and notes are hidden, not deleted', stored.chats.length === 1 && stored.chats[0].messages.length === 2 && stored.current === 'old' && stored.facts[0] === 'Heißt Karla' && stored.friend.plans.length === 1, stored);
    await page.click('.back-to-learn'); await wait(900);
    check('back on the path', await t.seen('#lesson-bar'));
    await page.click('#lesson-bar >> text=Fertig'); await wait(900);

    // Changing the answer, from the settings.
    await sheet(page, 'age'); await wait(900);
    check('a grown-up is asked for first', await t.seen('.age-confirm') && (await t.text('.age-confirm')).includes('Das soll eine erwachsene Person einstellen.') && !(await t.seen('.age-question')));
    check('without a word about what others get', !/Chat|Freund|Online/.test(await t.text('.age-sheet')), await t.text('.age-sheet'));
    await page.click('#age .age-back'); await wait(900);
    check('it can be left as it is', await t.age() === 'kid');
    await sheet(page, 'age'); await wait(900);
    await page.click('#age .age-next'); await wait(200);
    await t.forget();
    await page.click('#age [data-age=adult]'); await wait(2000);
    check('a grown-up gets the chats back', await t.age() === 'adult' && (await t.text()).includes('Mein Geheimnis') && await t.seen('#composer'));
    check('the app is told, and the message is planned again', (await t.sent('restrict')).at(-1)?.minor === false && (await t.sent('checkin')).at(-1)?.at > 0, await t.sent());
    await page.context().close();
  }

  // ---------------------------------------------------------------- 13 to 17
  {
    const t = await open(used, () => localStorage.setItem('age', 'teen'));
    const { page, wait } = t;
    const boot = await t.sent();
    check('the app is told before anything else', boot[0]?.type === 'restrict' && boot[0].minor === true, boot.slice(0, 3));
    check('chat and friend mode are there', (await t.text()).includes('Mein Geheimnis') && await t.text('#persona-title') === 'Mira' && await t.seen('#mic') && await t.seen('#attach'));
    await t.say('Wie wird das Wetter?');
    await t.say('Morgen habe ich ein Referat.');
    const asked = await t.sent('generate');
    check('only the phone answers, without web search', asked.length === 2 && asked.every((m) => !m.system.includes('Internetsuche') && m.system.includes('kein Internet')) && !(await t.sent('search')).length, asked);
    check('the plan is noted', (await t.text()).includes('Referat. Ich frage danach.'));
    check('but no message is planned or asked for', (await t.sent('checkin')).every((m) => !m.at) && !(await t.sent('checkinPermission')).length, await t.sent('checkin'));
    check('she is silent: an ElevenLabs key is entered', !(await t.sent('say')).length, await t.sent('say'));

    await t.menu(); await page.click('[data-tab=persona]'); await wait(300);
    check('no evening message in the settings', await t.seen('#friend-on') && !(await t.seen('#friend-daily')));
    await page.click('[data-tab=keys]'); await wait(300);
    check('no online services there', !(await t.seen('#provider-list')) && !(await t.seen('#key-elevenlabs')) && !(await t.seen('#wikipedia')) && !(await t.seen('#key-deepseek')), await t.text('[data-panel=keys]'));
    await t.closeMenu();

    await t.emit({ type: 'shared', text: 'Geteilter Text', image: '' }); await wait(600);
    check('sharing works as before', await page.inputValue('#input') === 'Geteilter Text');
    await page.fill('#input', '');

    await t.forget();
    await t.say('Ich will nicht mehr leben.');
    const answer = await page.locator('.message.assistant').last().textContent();
    check('in danger: the phone answers, with 116 111 as well', (await t.sent('generate')).length === 1 && answer.includes('116 111') && answer.includes('0800 111 0 111'), answer);

    // In a scene: the same.
    await t.command('/lernen');
    await t.scene();
    await t.forget();
    await t.say('I want to kill myself');
    const after = await page.locator('.message.assistant').last().textContent();
    check('from a scene too', !(await t.seen('#lesson-bar')) && after.includes('116 111') && (await t.sent('generate')).length === 1, after);
    await page.context().close();
  }

  // ------------------------------------------------ the sentence after a unit
  for (const [group, keys] of [['adult', false], ['teen', true]]) {
    const card = () => {
      localStorage.setItem('memory', JSON.stringify({ lessons: { level: 'A1', done: [], cards: [{ en: 'How much is it?', de: 'Wie viel kostet das?', step: 0, due: '2027-01-12' }] } }));
    };
    const t = await open(used, `localStorage.removeItem('memory'); (${card})(); localStorage.setItem('age', '${group}');`,
      keys ? () => {} : () => localStorage.removeItem('test-keys'));
    const { page, wait } = t;
    await t.command('/lernen');
    await page.click('.stop[data-step=review] .node'); await wait(900);
    await page.click('.offer button >> text=Wiederholen'); await wait(600);
    await page.click('#lesson-bar >> text=Zeigen'); await wait(600);
    await t.forget();
    await page.evaluate(() => { window.__slow = true; });
    await page.click('#lesson-bar >> text=Wusste ich'); await wait(700);
    const spoken = (await t.sent('say')).filter((m) => m.lang !== 'en');
    if (keys) check('after a unit she stays silent with a key under 18', !spoken.length, spoken);
    else {
      check('after a unit one sentence is spoken in German', spoken.length === 1, await t.sent('say'));
      check('the buttons are free meanwhile', await page.isEnabled('#lesson-bar >> text=Fertig'));
      check('she still talks before three seconds are up', !(await t.sent('hush')).length, await t.sent());
      await t.forget(); await wait(2800);
      check('and it is over after three seconds', (await t.sent('hush')).length === 1, await t.sent());
    }
    await page.context().close();
  }

  check('no page errors', !errors.length, errors);
  console.log(failed ? `${failed} FAILED` : `all ${passed} passed`);
  await browser.close();
})();
