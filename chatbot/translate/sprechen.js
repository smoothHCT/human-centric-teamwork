// "Sprechen": two people, two languages, one phone. Google's translator does the
// translating (ctx.words.translate, ctx.bridge); the model only says a sentence
// more simply when asked (ctx.ask).
//
// The screen stays put: head, the two languages, what was said, and one big
// button. Its parts are made once and only changed, so nothing flickers and
// what moves can move on. Face to face lies over it.
import { after, EASE, enter, still, h, icon, iconButton, topBar, sky, badge, keeping } from './ui.js';
import { own, german } from './languages.js';
import { createWave } from './band.js';
import { numbers, dates } from './checks.js';
import { swipeClose } from '../swipe.js';

const SAVED = 'Das Gespräch wird auf diesem Handy gespeichert.';
const NOT_SAVED = 'Das Gespräch wird nicht gespeichert.';
const NO_SAVING = 'Nicht speichern';
const INTERPRETER = 'Bei Diagnose oder Unterschrift: Dolmetscher verlangen, nicht Kinder übersetzen lassen.';
const HOLD_MS = 450; // held this long, letting go ends the sentence
// What an interpreter should be there for: health, signatures, offices, courts.
const SERIOUS = /(?<!\p{L})(?:diagnos|befund|unterschr(?:ei|ie)b|unterschrift|unterzeichn|einwillig|vollmacht|operation|operier|therapie|medikament|krankheit|krankenhaus|klinik|(?:haus|zahn|kinder|fach|frauen|augen|not)?(?:arzt|ärzt)|amt(?!\p{L})|ämter|(?:jugend|sozial|finanz|arbeits|bürger|standes|ausländer|ordnungs|gesundheits|wohnungs|einwohnermelde)amt|jobcenter|behörde|asyl|abschieb|polizei|anwalt|anwält|richter|amtsgericht|vor gericht|gerichtstermin|\p{L}*vertrag(?!en)|kündigung)/iu;

const SIMPLER = (language) => `Du formulierst einen Satz einfacher, damit man ihn leicht versteht und gut übersetzen kann. Antworte nur mit dem einfacheren Satz auf ${language}, ohne Anführungszeichen und ohne Erklärung. Behalte alle Zahlen, Uhrzeiten, Daten, Preise und Namen genau bei. Füge nichts hinzu und lass nichts Wichtiges weg.`;

// The model's answer without a mood tag or quotes around it.
const tidy = (text) => text.replace(/\[[a-z_]+\]/gi, '').trim().replace(/^["„“”»«]+|["„“”»«]+$/g, '').trim();
const germanOf = (item) => (item.from === 'de' ? item.source : item.to === 'de' ? item.target ?? '' : '');
const size = (text) => (text.length <= 40 ? 'tr-big' : text.length <= 100 ? 'tr-mid-size' : 'tr-small');
const clock = (at) => new Date(at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
// Large type gets smaller until no word has to be torn apart.
function fit(node) {
  node.style.fontSize = '';
  node.style.overflowWrap = 'normal';
  for (let px = parseFloat(getComputedStyle(node).fontSize); node.scrollWidth > node.clientWidth && px > 22; px -= 2) node.style.fontSize = `${px - 2}px`;
  node.style.overflowWrap = '';
}

export function createSpeaking(ctx) {
  const el = h('div', { class: 'tr-screen tr-speak' });
  let view = 'start'; // 'start' | 'talk' | 'face'
  let typing = false; // the text field instead of the big button
  let talk = newTalk();
  let hearing = null; // {who, text} while the microphone is open
  let voice = null; // {key} while something is read aloud
  let shown = false;
  let covered = false; // a panel lies over this screen
  let watched = false;
  let toastText = '';
  let toastTimer = 0;
  let toEnd = false; // the conversation scrolls to the newest after the next drawing
  let reveal = null; // the sentence whose buttons have just opened
  let nextKey = 0;
  const dialogs = new Set(); // our own signs
  const cards = new Map(); // language → the saving sentences in it

  function newTalk() {
    return { id: null, me: '', other: '', items: [], saved: false, noSave: false, card: null };
  }

  const prefs = () => ctx.prefs.get();
  const langOf = (who) => (who === 'me' ? prefs().me : prefs().other);
  const opposite = (who) => (who === 'me' ? 'other' : 'me');
  const busyModel = () => talk.items.some((item) => item.simpler);
  const newest = () => [...talk.items].reverse().find((item) => item.state === 'done');

  function toast(text) {
    toastText = text;
    clearTimeout(toastTimer);
    let said = el.querySelector('.tr-toast:not(.tr-gone)');
    if (!said) {
      said = h('p', { class: 'tr-toast', role: 'status' });
      el.append(said);
      enter(said, { y: -10 });
    }
    said.textContent = text;
    toastTimer = setTimeout(() => {
      toastText = '';
      said.classList.add('tr-gone');
      after(el, () => said.remove(), 260);
    }, 6000);
  }

  // ---------------------------------------------------------------- reading aloud

  function hush() {
    voice = null;
    ctx.bridge.hush();
  }

  // Never while the microphone is open.
  async function read(text, lang, key) {
    if (hearing || !shown || document.hidden) return;
    hush();
    const mine = { key };
    voice = mine;
    draw();
    try {
      await ctx.bridge.say(text, lang);
    } catch (error) {
      if (voice === mine) toast(error.message || `Vorlesen geht für ${german(lang)} nicht.`);
    }
    if (voice === mine) {
      voice = null;
      draw();
    }
  }

  const readOrStop = (text, lang, key) => {
    if (voice?.key === key) { hush(); draw(); } else read(text, lang, key);
  };

  // ---------------------------------------------------------------- listening

  function listen(who) {
    if (!ctx.ears) return toast('Zuhören geht nur in der App. Du kannst tippen.');
    if (hearing) {
      if (hearing.who === who) return finishHearing();
      dropHearing();
    }
    hush();
    const session = { who, text: '' };
    hearing = session;
    if (view === 'start') view = 'talk';
    toEnd = true;
    draw();
    ctx.ears.listen(langOf(who), {
      mic: ({ state, level = 0, error = '', refused = false }) => {
        if (hearing !== session) return;
        if (state !== 'off') {
          document.dispatchEvent(new CustomEvent('wave-level', { detail: level }));
          return pills.forEach((pill) => pill.wave.level(level));
        }
        hearing = null;
        if (error) toast(error);
        else if (session.text) return submit(session.who, session.text, {}, true);
        else if (!refused) toast('Ich habe nichts gehört. Tippe nochmal.');
        settle();
      },
      heard: (text, final) => {
        if (hearing !== session) return;
        session.text = text;
        if (!final) {
          flip(() => {
            for (const live of el.querySelectorAll('.tr-speak .tr-live-text:not(.tr-ghost *)')) {
              live.textContent = text;
              live.classList.remove('tr-faint');
            }
            scrollToEnd();
          });
          return;
        }
        hearing = null;
        if (text) return submit(session.who, text, {}, true);
        toast('Ich habe nichts verstanden. Tippe nochmal.');
        settle();
      },
    });
  }

  // The stop button: what was heard so far gets translated.
  function finishHearing() {
    const session = hearing;
    // The phone still has the last words: they come with the final result.
    // Should none come, what was heard so far is taken after all.
    if (session && !session.ending && ctx.ears?.finish) {
      session.ending = true;
      draw();
      ctx.ears.finish();
      setTimeout(() => { if (hearing === session) finishHearing(); }, 2500);
      return;
    }
    dropHearing();
    if (session?.text) return submit(session.who, session.text, {}, true);
    settle();
  }

  function dropHearing() {
    if (!hearing) return;
    hearing = null;
    ctx.ears?.stop();
  }

  // Nothing said yet: back to the start.
  function settle() {
    if (view === 'talk' && !talk.items.length && !hearing) view = 'start';
    draw();
  }

  // ---------------------------------------------------------------- translating

  // `spoken`: the card that showed the words while they were said becomes the
  // card of this sentence, so nothing leaves and comes again.
  function submit(who, source, extra = {}, spoken = false) {
    const first = !talk.items.length && !talk.saved;
    if (first) Object.assign(talk, { me: prefs().me, other: prefs().other });
    const item = { key: ++nextKey, who, from: langOf(who), to: langOf(opposite(who)), source, ...extra };
    if (spoken && live?.isConnected) {
      turnCache.set(item, { node: live, mark: mark() });
      live = null;
    }
    talk.items.push(item);
    if (first) showSaving(talk);
    if (view === 'start') view = 'talk';
    toEnd = true;
    translate(item, talk);
  }

  async function translate(item, mine) {
    const abort = new AbortController();
    item.check?.abort.abort();
    Object.assign(item, { state: 'busy', error: '', download: null, abort, check: null });
    draw();
    try {
      const result = await ctx.words.translate([item.source], item.from, item.to,
        (texts, from, to) => ctx.bridge.translate(texts, from, to, {
          signal: abort.signal,
          onDownload: (langs) => { item.download = langs; draw(); },
        }));
      if (abort.signal.aborted) return;
      Object.assign(item, { state: 'done', target: result.texts[0] ?? '', used: result.used?.[0] ?? [], at: Date.now() });
      if (!item.target) throw new Error('Es kam kein Text zurück.');
    } catch (error) {
      if (abort.signal.aborted) return;
      Object.assign(item, { state: 'error', error: error.message });
      toEnd = true;
      return draw();
    }
    save(item, mine);
    toEnd = true;
    draw();
    if (mine === talk && prefs().speak) read(item.target, item.to, item.key);
  }

  function save(item, mine) {
    if (mine.noSave) return;
    const { who, from, to, source, target, at, used, simple, original } = item;
    try {
      mine.id ??= ctx.history.start({ me: mine.me, other: mine.other }).id;
      const kept = ctx.history.add(mine.id, {
        who, from, to, source, target, at,
        ...(used?.length ? { used } : {}),
        ...(simple ? { simple, original } : {}),
      });
      if (kept === false) throw new Error('full');
      mine.saved = true;
    } catch {
      toast('Das Gespräch konnte nicht gespeichert werden.');
    }
  }

  function discard(item) {
    item.abort?.abort();
    talk.items = talk.items.filter((other) => other !== item);
    if (!talk.items.length && !talk.saved && !talk.noSave) talk = newTalk();
    settle();
  }

  // ---------------------------------------------------------------- saving, said to the other

  async function inTheirs(lang) {
    if (lang === 'de') return [SAVED, NO_SAVING, NOT_SAVED];
    if (!cards.has(lang)) cards.set(lang, (await ctx.bridge.translate([SAVED, NO_SAVING, NOT_SAVED], 'de', lang)).texts);
    return cards.get(lang);
  }

  async function showSaving(mine) {
    mine.card = { lang: mine.other, texts: null };
    try {
      mine.card.texts = await inTheirs(mine.other);
    } catch {
      mine.card.failed = true; // German only then
    }
    if (mine !== talk) return;
    toEnd = view === 'talk';
    draw();
  }

  function stopSaving() {
    talk.noSave = true;
    if (talk.id) {
      try { ctx.history.remove(talk.id); } catch { toast('Löschen hat nicht geklappt. Du findest das Gespräch im Verlauf.'); }
    }
    Object.assign(talk, { id: null, saved: false });
    draw();
  }

  // What a note about saving depends on.
  const savingState = () => talk.card && [talk.card.lang, Boolean(talk.card.texts), Boolean(talk.card.failed), talk.noSave].join();

  function savingCard() {
    const card = talk.card;
    if (!card) return null;
    const [saved, button, notSaved] = card.texts ?? [];
    const theirs = card.texts && card.lang !== 'de';
    const main = talk.noSave ? notSaved : saved;
    const germanText = talk.noSave ? NOT_SAVED : SAVED;
    return h('div', { class: 'tr-consent', role: 'note' },
      h('p', { dir: 'auto', lang: theirs ? card.lang : 'de' }, main ?? germanText),
      theirs && h('small', {}, germanText),
      !card.texts && !card.failed && card.lang !== 'de' && h('small', {}, 'Übersetze mit Google …'),
      !talk.noSave && h('button', { type: 'button', class: 'tr-chip tr-nosave', onclick: stopSaving },
        theirs && h('span', { dir: 'auto', lang: card.lang }, button), h('span', {}, NO_SAVING)),
      theirs && mark());
  }

  // ---------------------------------------------------------------- does it arrive?

  // The translation goes back into the speaker's language: what comes out
  // differently there may have gone wrong on the way.
  async function backCheck(item) {
    const abort = new AbortController();
    item.check = { abort, text: '', error: '' };
    item.open = false;
    reveal = item;
    draw();
    try {
      const result = await ctx.bridge.translate([item.target], item.to, item.from, { signal: abort.signal });
      if (abort.signal.aborted) return;
      item.check.text = result.texts[0] ?? '';
      if (!item.check.text) throw new Error('Es kam kein Text zurück.');
    } catch (error) {
      if (abort.signal.aborted) return;
      item.check.error = `Die Probe hat nicht geklappt. ${error.message}`;
    }
    draw();
  }

  function closeCheck(item) {
    item.check?.abort.abort();
    item.check = null;
    draw();
  }

  function checkBlock(item) {
    const { text, error } = item.check;
    return h('div', { class: 'tr-simpler tr-check' },
      h('small', {}, 'Zur Probe zurückübersetzt'),
      h('p', { class: 'tr-simpler-text', dir: 'auto', lang: item.from }, error || text || 'Google übersetzt zurück …'),
      text && h('small', {}, 'Nur eine Probe, kein Beweis. Klingt es anders, sag es einfacher.'),
      h('div', { class: 'tr-tags' },
        text && chip('Einfacher sagen', () => { closeCheck(item); simplify(item); }, null, { disabled: busyModel() }),
        chip('Schließen', () => closeCheck(item))));
  }

  // ---------------------------------------------------------------- saying it more simply

  async function simplify(item) {
    if (busyModel()) return;
    const abort = new AbortController();
    const mine = talk;
    item.simpler = { abort, text: '' };
    draw();
    try {
      for await (const part of ctx.ask(SIMPLER(german(item.from)), item.source, abort.signal)) {
        if (abort.signal.aborted) break;
        item.simpler.text += part;
        flip(() => {
          const writing = inner.querySelector('.tr-simpler-text');
          if (writing) writing.textContent = tidy(item.simpler.text);
          scrollToEnd();
        });
      }
      if (abort.signal.aborted || mine !== talk) return;
      const text = tidy(item.simpler.text);
      if (!text) throw new Error('Es kam keine Antwort.');
      item.simpler = null;
      item.open = false;
      submit(item.who, text, { simple: true, original: item.original ?? item.source, from: item.from, to: item.to });
    } catch (error) {
      if (!abort.signal.aborted) {
        item.simpler = null;
        toast(`Einfacher sagen hat nicht geklappt. ${error.message}`);
        draw();
      }
    }
  }

  function stopSimpler(item) {
    item.simpler?.abort.abort();
    item.simpler = null;
    draw();
  }

  // ---------------------------------------------------------------- pieces

  // Google's mark, in the colour that fits light and dark.
  const mark = () => h('span', { class: 'tr-mark' },
    h('span', { class: 'tr-on-day' }, badge(false, ctx.open)),
    h('span', { class: 'tr-on-night' }, badge(true, ctx.open)));

  const chip = (label, onclick, iconName, extra = {}) =>
    h('button', { type: 'button', class: 'tr-chip', onclick, ...extra }, iconName && icon(iconName, 15), label);

  // The big button: a tap starts and the next one ends; held, it listens as long
  // as it is held. The other one's words end here too.
  function createPill() {
    const canvas = h('canvas', { class: 'tr-wave', 'aria-hidden': 'true' });
    const halo = h('span', { class: 'tr-halo', 'aria-hidden': 'true' });
    let press = null;
    const button = h('button', {
      type: 'button', class: 'tr-mic tr-talk', 'data-who': 'me',
      onpointerdown: (event) => {
        if (event.button) return;
        press = null;
        if (hearing) return;
        press = { at: performance.now() };
        listen('me');
      },
      onpointerup: () => {
        if (press && hearing && performance.now() - press.at >= HOLD_MS) finishHearing();
      },
      onpointercancel: () => { press = null; },
      onclick: (event) => {
        // This click belongs to the press that started the listening.
        const started = press && event.detail;
        press = null;
        if (started) return;
        if (hearing) finishHearing(); else listen('me');
      },
      oncontextmenu: (event) => event.preventDefault(),
    }, halo, h('span', { class: 'tr-shell' }), h('span', { class: 'tr-lit' }), canvas);
    return { el: button, wave: createWave(canvas, halo) };
  }

  function paintPill(pill) {
    const who = hearing?.who ?? 'me';
    const label = hearing ? 'Fertig, mit Google übersetzen' : `${german(langOf(who))} sprechen, mit Google übersetzen`;
    pill.el.dataset.who = who;
    pill.el.classList.toggle('tr-on', Boolean(hearing));
    pill.el.setAttribute('aria-label', label);
    pill.el.title = label;
    pill.wave.listen(Boolean(hearing) && !hearing.ending);
  }

  // The waves move only where somebody sees them.
  function runWaves() {
    for (const pill of pills) {
      const onScreen = shown && !document.hidden && !covered && !dialogs.size && pill.el.isConnected
        && (pill === facePill ? view === 'face' : view !== 'face' && !typing);
      const quiet = still(el);
      // Where the particles are drawn (scenes.js), they are the wave in the big
      // button at the bottom; it is told here when that one can be seen.
      const theirs = pill !== facePill && document.documentElement.classList.contains('stream');
      pill.el.classList.toggle('tr-seen', onScreen);
      pill.wave.run(onScreen && !quiet && !theirs);
      if (onScreen && quiet && !theirs) pill.wave.still();
    }
  }

  // The other one's own, small, with their language in their own words.
  function otherMic() {
    const lang = langOf('other');
    const on = hearing?.who === 'other';
    const label = on ? 'Fertig, mit Google übersetzen' : `${german(lang)} sprechen, mit Google übersetzen`;
    return h('button', {
      type: 'button', class: `tr-mic tr-theirs-mic${on ? ' tr-on' : ''}`, 'data-who': 'other',
      'aria-label': label, title: label, onclick: () => listen('other'),
    }, icon(on ? 'stop' : 'mic', 17), h('span', { dir: 'auto', lang }, own(lang)));
  }

  async function choose(who) {
    dropHearing();
    settle();
    const code = await ctx.pickLanguage({ current: langOf(who), title: who === 'me' ? 'Deine Sprache' : 'Gegenüber' });
    if (!code) return settle();
    const theirs = langOf(opposite(who));
    ctx.prefs.set(code === theirs ? { [who]: code, [opposite(who)]: langOf(who) } : { [who]: code });
  }

  function swap() {
    dropHearing();
    hush();
    settle();
    ctx.prefs.set({ me: prefs().other, other: prefs().me });
    if (still(el) || view === 'face') return;
    // The two names pass each other on the way to their new places.
    const [left, right] = [names.me, names.other];
    const way = (right.parentElement.offsetLeft - left.parentElement.offsetLeft) * 0.45;
    // Never quite gone, so that there is no blink on the way.
    for (const [name, from] of [[left, way], [right, -way]]) {
      name.animate([{ translate: `${from}px 0px`, opacity: 0.35 }, { translate: '0px 0px', opacity: 1 }], { duration: 260, easing: EASE });
    }
    swapButton.querySelector('svg').animate([{ rotate: '-180deg' }, { rotate: '0deg' }], { duration: 260, easing: EASE });
    dock.querySelector('.tr-theirs-mic')?.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 260, easing: EASE });
  }

  function face(open) {
    dropHearing();
    view = open ? 'face' : talk.items.length ? 'talk' : 'start';
    toEnd = true;
    draw();
  }

  // ---------------------------------------------------------------- the parts of the screen

  const backdrop = (colour, cls) => {
    const layer = sky(colour, 0);
    layer.classList.add(cls);
    return layer;
  };

  const endButton = h('button', { type: 'button', class: 'tr-newtalk', 'aria-label': 'Gespräch beenden', onclick: () => end() }, icon('plus', 15), 'Neues Gespräch');
  const bar = topBar(ctx, { center: endButton });
  // Menu, packs and history: the microphone does not stay open behind them.
  bar.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button && button !== endButton) { dropHearing(); settle(); }
  }, true);

  const names = {};
  const column = (who) => {
    names[who] = h('span', { dir: 'auto' });
    return h('button', { type: 'button', class: 'tr-lang', 'data-who': who, onclick: () => choose(who) },
      h('small', {}, who === 'me' ? 'Du' : 'Gegenüber'), names[who]);
  };
  const swapButton = iconButton('swap', 'Sprachen tauschen', swap, 'tr-swap');
  swapButton.querySelector('svg').style.transformOrigin = '50% 50%';
  const languages = h('div', { class: 'tr-langs' }, column('me'), swapButton, column('other'));

  const word = h('h1', {});
  const under = h('p', { class: 'tr-hello-sub' });
  const packs = h('button', { type: 'button', class: 'tr-packs', onclick: () => ctx.panel('packs') });
  const empty = h('div', { class: 'tr-hello' }, word, under, packs,
    !ctx.bridge.available && h('p', { class: 'tr-note' }, 'Übersetzen geht nur in der App.'));

  const inner = h('div', { class: 'tr-flow-in' });
  const flow = h('div', { class: 'tr-flow' }, inner);
  const body = h('div', { class: 'tr-body' }, empty, flow);

  const dockPill = createPill();
  const facePill = createPill();
  const pills = [dockPill, facePill];
  const theirSlot = h('div', { class: 'tr-slot' });
  const hint = h('p', { class: 'tr-say-hint', 'aria-hidden': 'true' });
  const speakRow = h('div', { class: 'tr-speakrow' },
    h('div', { class: 'tr-trio' },
      iconButton('flip', 'Gegenüber-Ansicht', () => face(true), 'tr-side'),
      dockPill.el,
      iconButton('keys', 'Tippen', () => setTyping(true), 'tr-side tr-keys')),
    h('div', { class: 'tr-under-pill' }, theirSlot, hint));

  // Typing: who writes, the field, and the way back to speaking.
  let writer = 'me';
  const field = h('textarea', { class: 'tr-field', rows: '1', maxlength: '2000', 'aria-label': 'Text zum Übersetzen', placeholder: 'Text eingeben', dir: 'auto' });
  const send = h('button', { type: 'submit', class: 'tr-send', 'aria-label': 'Mit Google übersetzen', title: 'Mit Google übersetzen' }, icon('send', 22));
  send.disabled = true;
  const fitField = () => {
    // Measuring shrinks the field for a moment: a list that stood at its end stays there.
    const atEnd = flow.scrollHeight - flow.scrollTop - flow.clientHeight < 48;
    field.style.height = 'auto';
    field.style.height = `${Math.min(130, field.scrollHeight)}px`;
    if (atEnd) flow.scrollTop = flow.scrollHeight;
  };
  field.addEventListener('input', () => { send.disabled = !field.value.trim(); flip(fitField); });
  const ways = ['me', 'other'].map((side) => h('button', {
    type: 'button', 'data-who': side,
    onclick: () => { writer = side; paintWays(); field.focus(); },
  }));
  const paintWays = () => ways.forEach((way) => {
    const side = way.dataset.who;
    way.setAttribute('aria-pressed', String(side === writer));
    way.textContent = `${own(langOf(side))} → ${own(langOf(opposite(side)))}`;
  });
  const form = h('form', {
    onsubmit: (event) => {
      event.preventDefault();
      const text = field.value.trim();
      if (!text) return;
      field.value = '';
      send.disabled = true;
      flip(fitField);
      field.blur(); // the keyboard goes, the answer is to be seen
      hush();
      submit(writer, text);
    },
  }, iconButton('mic', 'Zurück zum Sprechen', () => setTyping(false), 'tr-side tr-back'), field, send);
  field.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); }
  });
  const typeBox = h('div', { class: 'tr-write' }, h('div', { class: 'tr-ways', role: 'group', 'aria-label': 'Richtung' }, ways), form);
  const dock = h('div', { class: 'tr-dock' }, speakRow, typeBox);

  el.append(backdrop('blue', 'tr-sky-start'), backdrop('blue', 'tr-sky-talk'), bar, languages, body, dock);

  function setTyping(on) {
    dropHearing();
    typing = on;
    toEnd = true;
    if (!on) field.blur();
    settle();
    if (on) field.focus();
    keyboard();
  }

  // ---------------------------------------------------------------- the conversation

  // '' if the numbers of a translation are those of the original, else what differs.
  function difference(result) {
    if (result.ok) return '';
    const missing = result.missing.join(', ');
    const extra = result.extra.join(', ');
    if (missing && extra) return `Zahl weicht ab: ${missing} / ${extra}`;
    return missing ? `Zahl fehlt: ${missing}` : `Zahl zusätzlich: ${extra}`;
  }

  const compare = (item) => numbers(item.original ?? item.source, item.target);
  const warning = (text) => h('span', { class: 'tr-tag tr-bad' }, icon('warn', 15), text);

  // Numbers and the dictionary: what to look at in this translation.
  function checks(item) {
    const found = [];
    const result = compare(item);
    if (result.has && result.ok) found.push(h('span', { class: 'tr-tag tr-ok' }, icon('check', 15), 'Zahlen gleich'));
    else if (result.has) found.push(warning(difference(result)));
    for (const { term, target, kept } of item.used ?? []) {
      found.push(h('span', { class: `tr-tag ${kept ? '' : 'tr-bad'}` }, !kept && icon('warn', 15),
        h('span', { dir: 'auto' }, `${kept ? 'Wörterbuch' : 'Wörterbuch nicht angekommen'}: ${term} → ${target}`)));
    }
    return found.length > 0 && h('div', { class: 'tr-tags' }, found);
  }

  function reminders(item) {
    const text = germanOf(item);
    if (!text || !ctx.bridge.available) return null;
    return dates(text, new Date()).slice(0, 3).map(({ label, iso, time }) => h('div', { class: 'tr-remind' },
      chip(`Erinnern: ${label}${time ? `, ${time}` : ''}`, () => ctx.bridge.post({
        type: 'tr.calendar', title: text.length > 100 ? `${text.slice(0, 99)}…` : text, date: iso, time,
      }), 'bell'),
      h('small', {}, 'Datum im Original prüfen: ', h('q', { dir: 'auto' }, item.original ?? item.source))));
  }

  // What is not needed all the time waits behind the three dots.
  function actions(item) {
    const mine = item.who === 'me';
    return h('div', { class: 'tr-tags tr-actions' },
      chip('Kopieren', () => { ctx.copy(item.target); toast('Kopiert.'); }, 'copy'),
      // (Both sides: in the pocket one wants to know what was meant.)
      keeping(ctx, () => `${item.target}\n${item.source}`, 'tr-chip'),
      mine && chip('Kommt das an?', () => backCheck(item)),
      mine && chip('Einfacher sagen', () => simplify(item), null, { disabled: busyModel() }),
      mine && chip('Selbst sagen', () => sign(item, true)));
  }

  function tools(item) {
    const playing = voice?.key === item.key;
    const more = iconButton('dots', 'Mehr zu diesem Satz', () => {
      const open = !item.open;
      for (const other of talk.items) other.open = false;
      item.open = open;
      if (open) reveal = item;
      draw();
    }, 'tr-tool tr-more');
    more.setAttribute('aria-expanded', String(Boolean(item.open)));
    return h('span', { class: 'tr-tools' },
      iconButton(playing ? 'stop' : 'sound', playing ? 'Vorlesen anhalten' : 'Nochmal vorlesen',
        () => readOrStop(item.target, item.to, item.key), `tr-tool${playing ? ' tr-playing' : ''}`),
      more);
  }

  const meta = (item, end = item.state === 'done' && !item.simpler && tools(item)) => h('p', { class: 'tr-meta' },
    h('span', {}, `${item.who === 'me' ? 'Für dein Gegenüber' : 'Für dich'}${item.at ? ` · ${clock(item.at)}` : ''}`),
    end);

  // The words of a new translation arrive one after the other.
  function write(node, text) {
    const parts = text.split(/(\s+)/);
    if (still(el) || parts.length > 160) { node.textContent = text; return; }
    const step = Math.min(34, 420 / parts.length);
    node.replaceChildren(...parts.map((part, i) => {
      if (!part.trim()) return document.createTextNode(part);
      const piece = h('span', {}, part);
      piece.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: i * step, easing: 'ease-out', fill: 'backwards' });
      return piece;
    }));
  }

  // One sentence: the translation large, what was said small below.
  function turnParts(item, entry) {
    const simpleNote = item.simple && h('p', { class: 'tr-figure' },
      'Von der KI einfacher gesagt, kann falsch sein.',
      SERIOUS.test(germanOf(item)) && ' Bei Gesundheit und Gericht: bitte nachfragen.');
    const source = h('small', { dir: 'auto', lang: item.from }, item.source);
    if (item.state === 'busy') {
      // The words stay where they were said until the translation takes their place.
      return [meta(item, chip('Abbrechen', () => discard(item))), simpleNote,
        h('p', { class: 'tr-pending', dir: 'auto', lang: item.from }, item.source),
        h('p', { class: 'tr-wait' }, item.download
          ? `Sprache wird geladen: ${item.download.map(german).join(', ')}. Nur beim ersten Mal, etwa 30 MB.`
          : 'Übersetze mit Google …')];
    }
    if (item.state === 'error') {
      return [meta(item), simpleNote, source,
        h('p', { class: 'tr-error', role: 'alert' }, `Die Übersetzung hat nicht geklappt. ${item.error}`),
        h('div', { class: 'tr-tags' },
          chip('Nochmal versuchen', () => translate(item, talk)),
          chip('Verwerfen', () => discard(item)))];
    }
    const out = h('button', {
      type: 'button', class: `tr-out${item.target.length > 100 ? ' tr-long' : ''}`, dir: 'auto', lang: item.to,
      title: 'Groß zeigen', onclick: () => sign(item, item.who === 'me'),
    }, item.target);
    if (entry.was === 'busy') write(out, item.target);
    return [meta(item), simpleNote, out, source, entry.mark, checks(item), reminders(item),
      item.simpler
        ? h('div', { class: 'tr-simpler' },
          h('small', {}, 'Die KI formuliert einfacher …'),
          h('p', { class: 'tr-simpler-text', dir: 'auto' }, tidy(item.simpler.text)),
          h('div', { class: 'tr-tags' }, chip('Abbrechen', () => stopSimpler(item))))
        : item.check && !item.open ? checkBlock(item) : item.open && actions(item)];
  }

  const turnCache = new WeakMap(); // item → {node, mark, sig, was}
  let live = null; // the card for the words being said
  let liveFor = null;
  let consent = null; // the note about saving, and what it showed
  let interpreterNote = null;

  let leftover = []; // [card, its buttons as they were], laid over it once the list has scrolled

  // A card is only filled anew when what it shows has changed.
  function turnOf(item) {
    let entry = turnCache.get(item);
    if (!entry) {
      entry = { node: h('article'), mark: mark() };
      turnCache.set(item, entry);
    }
    const sig = JSON.stringify([item.state, item.error, item.download, item.target, Boolean(item.open),
      voice?.key === item.key, Boolean(item.simpler), item.open && busyModel(),
      item.check && [item.check.text, item.check.error, busyModel()]]);
    if (entry.sig !== sig) {
      const opened = item.open && !entry.node.querySelector('.tr-actions');
      const arrived = entry.was === 'busy' && item.state !== 'busy';
      // The buttons that close again fade where they were.
      const closing = !item.open && !still(el) && entry.node.querySelector('.tr-actions');
      const closed = closing && { row: closing.cloneNode(true), top: closing.offsetTop, left: closing.offsetLeft, width: closing.offsetWidth };
      entry.node.className = `tr-turn${item.who === 'other' ? ' tr-theirs' : ''}`;
      entry.node.dataset.state = item.state;
      entry.node.toggleAttribute('aria-busy', item.state === 'busy');
      entry.node.removeAttribute('aria-live');
      const focused = entry.node.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null;
      entry.node.replaceChildren(...turnParts(item, entry).flat().filter(Boolean));
      if (focused) entry.node.querySelector(`[aria-label="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
      // What is new in a card comes once the card has made room for it.
      if (opened) enter(entry.node.querySelector('.tr-actions'), { y: -6, delay: 90, time: 260 });
      if (arrived) entry.node.querySelectorAll(':scope > :not(.tr-meta, .tr-out)').forEach((part) => enter(part, { y: 0, delay: 100, time: 240 }));
      if (closed) {
        closed.row.className = 'tr-tags tr-closed';
        closed.row.inert = true;
        closed.row.setAttribute('aria-hidden', 'true');
        // (Only their likeness: nothing that could be taken for a button.)
        for (const button of closed.row.querySelectorAll('button')) button.replaceWith(h('span', {}, ...button.childNodes));
        closed.row.style.cssText = `top:${closed.top}px;left:${closed.left}px;width:${closed.width}px`;
        leftover.push([entry.node, closed.row]);
      }
      entry.sig = sig;
      entry.was = item.state;
    }
    return entry.node;
  }

  function liveCard() {
    if (!live?.isConnected || liveFor !== hearing) {
      liveFor = hearing;
      live = h('article', { class: `tr-turn tr-live${hearing.who === 'other' ? ' tr-theirs' : ''}`, 'aria-live': 'polite' },
        h('p', { class: 'tr-meta' }, h('span', {}, `Ich höre zu · ${own(langOf(hearing.who))}`)),
        h('p', { class: `tr-live-text${hearing.text ? '' : ' tr-faint'}`, dir: 'auto', lang: langOf(hearing.who) }, hearing.text || '…'));
    }
    return live;
  }

  function flowNodes() {
    if (view === 'start') return [];
    const nodes = [];
    const state = savingState();
    if (state) {
      if (consent?.talk !== talk) consent = { talk, state, node: savingCard() };
      else if (consent.state !== state) {
        // It stays where it is; only its words are new.
        consent.node.replaceChildren(...savingCard().childNodes);
        for (const child of consent.node.children) enter(child, { y: 0, delay: 90 });
        consent.state = state;
      }
      nodes.push(consent.node);
    }
    const serious = talk.items.find((item) => SERIOUS.test(germanOf(item)));
    for (const item of talk.items) {
      if (item === serious) nodes.push(interpreterNote ??= interpreter());
      nodes.push(turnOf(item));
    }
    if (hearing) nodes.push(liveCard());
    return nodes;
  }

  // A card that goes fades where it was.
  function leave(node, box, base) {
    const ghost = node.cloneNode(true);
    ghost.removeAttribute('data-state');
    ghost.removeAttribute('data-growing');
    ghost.removeAttribute('aria-live');
    for (const labelled of ghost.querySelectorAll('[aria-label]')) labelled.removeAttribute('aria-label');
    if (ghost.classList.replace('tr-live', 'tr-was-live')) ghost.querySelector('.tr-live-text').className = 'tr-pending';
    ghost.classList.add('tr-ghost');
    ghost.inert = true;
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.cssText = `top:${box.top - base.top}px;left:${box.left - base.left}px;width:${box.width}px`;
    body.prepend(ghost);
    ghost.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 12px' }], { duration: 170, easing: 'ease-out', fill: 'forwards' });
    setTimeout(() => ghost.remove(), 170);
  }

  // A card that gets taller or lower does so from the height it had: its paper
  // is drawn by a layer of its own meanwhile (sprechen.css, [data-growing]), so
  // only that moves, and the corners and the shadow stay as they are.
  const growing = new WeakMap(); // card → {paper: its animation, to: the height}

  const heightNow = (node) => (growing.has(node) ? parseFloat(getComputedStyle(node, '::before').height) : node.offsetHeight);

  function grow(node, from) {
    const to = node.offsetHeight;
    const running = growing.get(node);
    if (running ? running.to === to : Math.abs(to - from) <= 1) return; // on its way there already
    running?.paper.cancel();
    node.dataset.growing = '';
    const rest = node.matches('.tr-consent') ? -1 : 0; // over its border
    const paper = node.animate([{ bottom: `${rest + to - from}px` }, { bottom: `${rest}px` }], { duration: 240, easing: EASE, pseudoElement: '::before' });
    growing.set(node, { paper, to });
    paper.onfinish = () => {
      growing.delete(node);
      delete node.dataset.growing;
    };
  }

  // Whatever `change` moves in the list glides to its new place.
  function flip(change) {
    if (still(el) || !shown || view === 'face') return change();
    const was = new Map([...inner.children].map((node) => [node, { top: node.getBoundingClientRect().top, height: heightNow(node) }]));
    change();
    for (const [node, { top, height }] of was) {
      if (node.parentNode !== inner) continue;
      const moved = top - node.getBoundingClientRect().top;
      if (Math.abs(moved) > 1) node.animate([{ translate: `0px ${moved}px` }, { translate: '0px 0px' }], { duration: 240, easing: EASE, composite: 'add' });
      if (node.matches('.tr-turn, .tr-consent')) grow(node, height);
    }
  }

  // The newest at the bottom. At the first sentence the note about saving, which is for the other
  // person, is shown whole from the top; a hint about interpreters is not scrolled past either.
  function scrollToEnd() {
    let top = flow.scrollHeight;
    const where = (node) => node.getBoundingClientRect().top - flow.getBoundingClientRect().top + flow.scrollTop;
    const hint = inner.querySelector('.tr-hint');
    if (talk.card && talk.items.length === 1 && !hearing) top = 0;
    else if (hint && !hearing && hint.nextElementSibling === inner.lastElementChild) {
      top = Math.min(top - flow.clientHeight, where(hint) - 8);
    }
    flow.scrollTop = Math.max(0, top);
  }

  function paintFlow() {
    const atEnd = flow.scrollHeight - flow.scrollTop - flow.clientHeight < 48;
    // (The cards are filled inside: their old heights are measured first.)
    flip(() => {
      const nodes = flowNodes();
      const kept = new Set(nodes);
      const gone = [...inner.children].filter((node) => !kept.has(node));
      const fresh = nodes.filter((node) => node.parentNode !== inner);
      if (gone.length && !still(el)) {
        const base = body.getBoundingClientRect();
        const boxes = gone.map((node) => node.getBoundingClientRect());
        gone.forEach((node, i) => { if (boxes[i].bottom > base.top && boxes[i].width) leave(node, boxes[i], base); });
      }
      gone.forEach((node) => node.remove());
      nodes.forEach((node, i) => { if (inner.children[i] !== node) inner.insertBefore(node, inner.children[i] ?? null); });
      if (toEnd || atEnd) scrollToEnd();
      const row = reveal && turnCache.get(reveal)?.node.querySelector('.tr-actions');
      if (row) flow.scrollTop += Math.max(0, row.getBoundingClientRect().bottom + 10 - flow.getBoundingClientRect().bottom);
      reveal = null;
      // (Only now: before, they would have counted into how far the list scrolls.)
      for (const [card, row] of leftover) {
        card.append(row);
        row.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }).finished.finally(() => row.remove());
      }
      leftover = [];
      // One new sentence comes from its speaker's side; a whole conversation at once.
      const sentences = fresh.filter((node) => node.matches('.tr-turn'));
      if (sentences.length > 1) enter(inner, { y: 14 });
      else if (sentences.length) enter(sentences[0], { x: sentences[0].matches('.tr-theirs') ? -26 : 26, y: 12, time: 420 });
      fresh.filter((node) => !node.matches('.tr-turn')).forEach((node) => enter(node, { y: 10 }));
    });
    toEnd = false;
  }

  const interpreter = () => h('p', { class: 'tr-hint', role: 'note' }, INTERPRETER);

  // ---------------------------------------------------------------- face to face

  // Lies over everything; the other one reads the upper half from across.
  let facing = null; // {el, top, bottom} while it is open or fading
  let facingGone = 0;

  // One person's half: the newest translation into their language.
  function half(who) {
    const lang = langOf(who);
    const top = who === 'other';
    const done = [...talk.items].reverse().find((item) => item.to === lang && item.state === 'done');
    const pending = [...talk.items].reverse().find((item) => item.to === lang);
    const waiting = pending && pending.state !== 'done' ? pending : null;
    const note = top && talk.items.length <= 2 && savingCard();
    const content = [];
    if (hearing?.who === who) {
      content.push(h('p', { class: `tr-live-text tr-mid-size${hearing.text ? '' : ' tr-faint'}`, dir: 'auto', lang }, hearing.text || '…'));
    } else if (waiting?.state === 'busy') {
      content.push(
        h('p', { class: 'tr-note' }, waiting.download ? `Sprache wird geladen: ${waiting.download.map(german).join(', ')}` : 'Übersetze mit Google …'),
        h('div', { class: 'tr-loading', 'aria-hidden': 'true' }),
        chip('Abbrechen', () => discard(waiting)));
    } else if (waiting?.state === 'error') {
      content.push(
        h('p', { class: 'tr-error', role: 'alert' }, `Die Übersetzung hat nicht geklappt. ${waiting.error}`),
        h('div', { class: 'tr-tags' }, chip('Nochmal versuchen', () => translate(waiting, talk)), chip('Verwerfen', () => discard(waiting))));
    } else if (done) {
      // The other one reads no German: what was checked is said on my side.
      content.push(
        h('button', { type: 'button', class: `tr-out ${note && size(done.target) === 'tr-big' ? 'tr-mid-size' : size(done.target)}`, dir: 'auto', lang, title: 'Groß zeigen', onclick: () => sign(done) }, done.target),
        top ? badge(true, ctx.open) : mark(),
        !top && checks(done),
        !top && reminders(done));
    } else {
      content.push(h('p', { class: 'tr-idle', dir: 'auto', lang }, own(lang)));
    }
    // A number that differs in what the other one is shown, told to me.
    const shownToThem = !top && [...talk.items].reverse().find((item) => item.to === prefs().other && item.state === 'done');
    const differs = shownToThem ? difference(compare(shownToThem)) : '';
    if (differs) content.push(warning(`Dein Satz: ${differs}`));
    return h('section', { class: `tr-face ${top ? 'tr-face-top' : 'tr-face-bottom'}`, 'data-who': who },
      h('div', { class: 'tr-face-in' },
        h('small', { dir: 'auto' }, top ? own(lang) : 'Für dich'),
        h('div', { class: 'tr-face-text' },
          h('div', {},
            content.filter(Boolean),
            !top && talk.items.some((item) => SERIOUS.test(germanOf(item))) && interpreter())),
        note, // outside the part that scrolls, so its button is always there
        top && otherMic()));
  }

  const halfState = (who) => {
    const item = [...talk.items].reverse().find((one) => one.to === langOf(who));
    const done = [...talk.items].reverse().find((one) => one.to === langOf(who) && one.state === 'done');
    const theirs = [...talk.items].reverse().find((one) => one.to === prefs().other && one.state === 'done');
    return JSON.stringify([langOf(who), who === 'other' && savingState(), who === 'other' && talk.items.length <= 2,
      hearing?.who === who, hearing?.who === 'other', item?.key, item?.state, item?.error, item?.download, done?.key,
      who === 'me' && theirs?.key, talk.items.some((one) => SERIOUS.test(germanOf(one)))]);
  };

  function paintFace() {
    if (view === 'face' && !facing?.el.isConnected) {
      const overlay = h('div', { class: 'tr-facing' },
        h('div', {}),
        h('div', { class: 'tr-face-mid' },
          iconButton('x', 'Gegenüber-Ansicht schließen', () => face(false), 'tr-side'),
          facePill.el,
          iconButton('swap', 'Sprachen tauschen', swap, 'tr-side')),
        h('div', {}));
      facing = { el: overlay, seen: {} };
      el.style.zIndex = '2'; // over the tabs below as well
      el.append(overlay);
    }
    if (!facing) return;
    clearTimeout(facingGone);
    const open = view === 'face';
    if (open || facing.el.classList.contains('tr-open')) {
      [['other', 0], ['me', 2]].forEach(([who, place]) => {
        const state = halfState(who);
        if (facing.seen[who]?.state === state) return;
        const old = facing.el.children[place];
        const scrolled = old.querySelector('.tr-face-text');
        const part = half(who);
        facing.el.replaceChild(part, old);
        if (scrolled) part.querySelector('.tr-face-text').scrollTop = scrolled.scrollTop;
        const out = part.querySelector('.tr-out');
        if (out) fit(out);
        // Only a new sentence comes in; the rest is simply there.
        const before = facing.seen[who];
        const said = out?.textContent ?? '';
        if (before && said && before.said !== said) enter(out, { y: 14 });
        facing.seen[who] = { state, said: said || before?.said || '' };
      });
    }
    facing.el.classList.toggle('tr-open', open);
    facing.el.inert = !open;
    if (!open) {
      const leaving = facing;
      const gone = () => {
        leaving.el.remove();
        if (facing === leaving) { facing = null; el.style.zIndex = ''; }
      };
      if (still(el) || !shown) gone();
      else facingGone = setTimeout(gone, 340);
    }
  }

  // ---------------------------------------------------------------- the sign

  function track(dialog) {
    dialogs.add(dialog);
    dialog.addEventListener('close', () => { dialogs.delete(dialog); runWaves(); });
  }

  const closeDialogs = () => [...dialogs].forEach((dialog) => dialog.close());

  // The translation as large as it goes, to be shown, or said oneself.
  function sign(item, practice = false) {
    dropHearing();
    settle();
    const dialog = h('dialog', { class: 'tr-sign', 'aria-label': practice ? 'Selbst sagen' : 'Zum Zeigen' },
      h('div', { class: 'tr-sign-bar' },
        iconButton('x', 'Schließen', () => dialog.close()),
        h('b', {}, practice ? 'Selbst sagen' : ''),
        iconButton('sound', 'Anhören', () => read(item.target, item.to, item.key))),
      h('div', { class: 'tr-poster' }, h('h1', { class: size(item.target), dir: 'auto', lang: item.to }, item.target)),
      practice && h('button', { type: 'button', class: 'tr-listen', onclick: () => read(item.target, item.to, item.key) }, icon('sound', 20), 'Anhören'),
      h('div', { class: 'tr-under' }, h('p', { dir: 'auto', lang: item.from }, item.source), mark()));
    dialog.addEventListener('close', () => {
      after(dialog, () => dialog.remove());
      if (voice?.key === item.key) { hush(); draw(); }
    });
    track(dialog);
    (el.closest('.tr') ?? document.body).append(dialog);
    swipeClose(dialog, () => dialog.close());
    dialog.showModal();
    fit(dialog.querySelector('h1'));
    runWaves();
  }

  // ---------------------------------------------------------------- the screen

  function paintLanguages() {
    for (const who of ['me', 'other']) {
      const code = langOf(who);
      const span = names[who];
      span.parentElement.setAttribute('aria-label', `${who === 'me' ? 'Deine Sprache' : 'Sprache des Gegenübers'}: ${german(code)}. Ändern`);
      if (span.lang === code) continue;
      if (span.lang) enter(span, { y: 8 });
      span.lang = code;
      span.textContent = own(code);
    }
  }

  function paintEmpty() {
    const text = typing ? 'Schreib' : 'Sprich';
    if (word.dataset.text !== text) {
      if (word.dataset.text) enter(word, { y: 8 });
      word.dataset.text = text;
      word.replaceChildren(text, h('span', {}, '.'));
      under.textContent = typing ? 'Unten eingeben, Google übersetzt.' : 'Tippe unten und sprich.';
    }
    let on = 0;
    try { on = (ctx.words.packs?.() ?? []).filter((pack) => pack.on).length; } catch { /* none */ }
    packs.classList.toggle('tr-none', !on);
    const label = on === 1 ? '1 Paket aktiv' : `${on} Pakete aktiv`;
    if (packs.textContent !== label) packs.replaceChildren(icon('cube', 16), label);
    empty.classList.toggle('tr-gone', view !== 'start');
    empty.inert = view !== 'start';
  }

  function paintDock() {
    paintPill(dockPill);
    paintPill(facePill);
    const sig = `${langOf('other')} ${Boolean(hearing)}`;
    if (theirSlot.dataset.sig !== sig) {
      theirSlot.dataset.sig = sig;
      theirSlot.replaceChildren(...(view === 'face' ? [] : [otherMic()]));
    }
    hint.textContent = !hearing ? '' : hearing.ending ? 'Einen Moment …' : 'Tippe zum Beenden';
    speakRow.classList.toggle('tr-busy', Boolean(hearing));
    paintWays();
    speakRow.inert = typing;
    typeBox.inert = !typing;
  }

  function draw() {
    if (!shown) return;
    el.dataset.view = view;
    el.toggleAttribute('data-typing', typing);
    endButton.inert = view !== 'talk';
    // What lies under "face to face" cannot be reached.
    for (const part of [bar, languages, body, dock]) part.inert = view === 'face';
    paintLanguages();
    paintEmpty();
    paintDock();
    paintFlow();
    paintFace();
    if (toastText && !el.querySelector('.tr-toast')) el.append(h('p', { class: 'tr-toast', role: 'status' }, toastText));
    runWaves();
    keyboard();
  }

  // An open keyboard takes the room of the tabs.
  let tallest = 0;
  let height = innerHeight;
  function keyboard() {
    tallest = Math.max(tallest, innerHeight);
    if (shown) ctx.tabs(!(typing && innerHeight < tallest - 160));
  }
  addEventListener('resize', () => {
    const rose = height - innerHeight;
    height = innerHeight;
    if (!shown) return;
    keyboard();
    // The phone moves the field at once: let it travel instead.
    if (typing && Math.abs(rose) > 120 && !still(el)) dock.animate([{ translate: `0px ${rose}px` }, { translate: '0px 0px' }], { duration: 240, easing: EASE });
  });
  document.addEventListener('visibilitychange', runWaves);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', runWaves);

  function stopWork() {
    for (const item of talk.items) {
      item.abort?.abort();
      item.simpler?.abort.abort();
    }
  }

  function end() {
    dropHearing();
    hush();
    stopWork();
    talk = newTalk();
    view = 'start';
    typing = false;
    field.blur();
    draw();
  }

  // A panel was closed: packs may have changed, or this conversation been deleted.
  function watch() {
    const root = el.closest('.tr');
    if (watched || !root) return;
    watched = true;
    new MutationObserver((records) => {
      const mine = records.filter((record) => record.target === root || record.target.parentElement === root);
      if (!mine.length) return;
      const wasCovered = covered;
      covered = [...root.children].some((child) => !child.hidden && child.matches('.tr-panels, .tr-note-first'));
      const closed = mine.some((record) => (record.type === 'childList'
        ? record.target === root && record.removedNodes.length > 0
        : record.target !== root && record.target !== el && record.target.hidden && !record.target.matches('.tr-tabs')));
      if (!shown) return;
      if (closed) {
        if (talk.saved && !ctx.history.get(talk.id)) end();
        else draw();
      } else if (covered !== wasCovered) runWaves();
    }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
  }

  ctx.prefs.watch(() => draw());

  return {
    el,
    show() {
      shown = true;
      watch();
      if (talk.saved && !ctx.history.get(talk.id)) return end();
      draw();
    },
    hide() {
      dropHearing();
      hush();
      closeDialogs();
      // The model is let go of; a translation on its way still arrives.
      for (const item of talk.items) {
        item.simpler?.abort.abort();
        item.simpler = null;
      }
      if (view === 'talk' && !talk.items.length) view = 'start';
      draw();
      shown = false;
      field.blur();
      runWaves();
      ctx.tabs(true);
    },
    back() {
      if (dialogs.size) closeDialogs();
      else if (hearing) { dropHearing(); settle(); }
      else if (view === 'face') face(false);
      else if (typing) setTyping(false);
      else if (view === 'talk') end();
      else return false;
      return true;
    },
    /** A saved conversation again; an unknown id starts a new one. */
    load(id) {
      dropHearing();
      hush();
      stopWork();
      talk = newTalk();
      view = 'start';
      typing = false;
      const saved = id === undefined || id === null ? null : ctx.history.get(id);
      if (saved?.turns?.length) {
        const { me, other } = saved;
        talk = { ...talk, id: saved.id, me, other, saved: true, items: saved.turns.map((turn) => ({ ...turn, key: ++nextKey, state: 'done' })) };
        view = 'talk';
        toEnd = true;
        if (me && other) ctx.prefs.set({ me, other });
      }
      draw();
    },
  };
}
