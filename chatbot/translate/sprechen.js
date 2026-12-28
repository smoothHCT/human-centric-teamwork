// "Sprechen": two people, two languages, one phone. Google's translator does the
// translating (ctx.words.translate, ctx.bridge); the model only says a sentence
// more simply when asked (ctx.ask).
import { after, EASE, enter, still, h, icon, iconButton, head, sky, badge, sheet } from './ui.js';
import { own, german } from './languages.js';
import { numbers, dates } from './checks.js';

const SAVED = 'Das Gespräch wird auf diesem Handy gespeichert.';
const NOT_SAVED = 'Das Gespräch wird nicht gespeichert.';
const NO_SAVING = 'Nicht speichern';
const INTERPRETER = 'Bei Diagnose oder Unterschrift: Dolmetscher verlangen, nicht Kinder übersetzen lassen.';
// What an interpreter should be there for: health, signatures, offices, courts.
const SERIOUS = /(?<!\p{L})(?:diagnos|befund|unterschr(?:ei|ie)b|unterschrift|unterzeichn|einwillig|vollmacht|operation|operier|therapie|medikament|krankheit|krankenhaus|klinik|(?:haus|zahn|kinder|fach|frauen|augen|not)?(?:arzt|ärzt)|amt(?!\p{L})|ämter|(?:jugend|sozial|finanz|arbeits|bürger|standes|ausländer|ordnungs|gesundheits|wohnungs|einwohnermelde)amt|jobcenter|behörde|asyl|abschieb|polizei|anwalt|anwält|richter|amtsgericht|vor gericht|gerichtstermin|\p{L}*vertrag(?!en)|kündigung)/iu;

const SIMPLER = (language) => `Du formulierst einen Satz einfacher, damit man ihn leicht versteht und gut übersetzen kann. Antworte nur mit dem einfacheren Satz auf ${language}, ohne Anführungszeichen und ohne Erklärung. Behalte alle Zahlen, Uhrzeiten, Daten, Preise und Namen genau bei. Füge nichts hinzu und lass nichts Wichtiges weg.`;

// The model's answer without a mood tag or quotes around it.
const tidy = (text) => text.replace(/\[[a-z_]+\]/gi, '').trim().replace(/^["„“»«]+|["„“”»«]+$/g, '').trim();
const germanOf = (item) => (item.from === 'de' ? item.source : item.to === 'de' ? item.target ?? '' : '');
const size = (text) => (text.length <= 40 ? 'tr-big' : text.length <= 100 ? 'tr-mid-size' : 'tr-small');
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
  let talk = newTalk();
  let hearing = null; // {who, text} while the microphone is open
  let voice = null; // {key} while something is read aloud
  let shown = false;
  let watched = false;
  let toastText = '';
  let toastTimer = 0;
  let toEnd = false; // the conversation scrolls to the newest after the next drawing
  let drawnView = '';
  let nextKey = 0;
  const dialogs = new Set(); // our own sheets and signs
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
    toastTimer = setTimeout(() => { toastText = ''; el.querySelector('.tr-toast')?.remove(); }, 6000);
    el.querySelector('.tr-toast')?.remove();
    const said = h('p', { class: 'tr-toast', role: 'status' }, text);
    el.append(said);
    enter(said, { y: 10 });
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
      mic: ({ state, level = 0, error = '' }) => {
        if (hearing !== session) return;
        if (state !== 'off') return el.querySelector('.tr-mic.tr-on')?.style.setProperty('--level', level);
        hearing = null;
        if (error) toast(error);
        else if (session.text) return submit(session.who, session.text);
        else toast('Ich habe nichts gehört. Tippe nochmal aufs Mikrofon.');
        settle();
      },
      heard: (text, final) => {
        if (hearing !== session) return;
        session.text = text;
        if (!final) {
          const live = el.querySelector('.tr-live-text');
          if (live) {
            live.textContent = text;
            live.classList.remove('tr-faint');
          }
          scrollToEnd();
          return;
        }
        hearing = null;
        if (text) return submit(session.who, text);
        toast('Ich habe nichts verstanden. Tippe nochmal aufs Mikrofon.');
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
      ctx.ears.finish();
      setTimeout(() => { if (hearing === session) finishHearing(); }, 2500);
      return;
    }
    dropHearing();
    if (session?.text) return submit(session.who, session.text);
    settle();
  }

  function dropHearing() {
    if (!hearing) return;
    hearing = null;
    ctx.ears?.stop();
  }

  // Nothing said yet: back to the two big names.
  function settle() {
    if (view === 'talk' && !talk.items.length && !hearing) view = 'start';
    draw();
  }

  // ---------------------------------------------------------------- translating

  function submit(who, source, extra = {}) {
    const first = !talk.items.length && !talk.saved;
    if (first) Object.assign(talk, { me: prefs().me, other: prefs().other });
    const item = { key: ++nextKey, who, from: langOf(who), to: langOf(opposite(who)), source, ...extra };
    talk.items.push(item);
    if (first) showSaving(talk);
    if (view === 'start') view = 'talk';
    toEnd = true;
    translate(item, talk);
  }

  async function translate(item, mine) {
    const abort = new AbortController();
    Object.assign(item, { state: 'busy', error: '', download: null, abort });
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
        const live = el.querySelector('.tr-simpler-text');
        if (live) live.textContent = tidy(item.simpler.text);
        scrollToEnd();
      }
      if (abort.signal.aborted || mine !== talk) return;
      const text = tidy(item.simpler.text);
      if (!text) throw new Error('Es kam keine Antwort.');
      item.simpler = null;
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

  function micButton(who, cls = '') {
    const active = hearing?.who === who;
    const lang = langOf(who);
    const label = active ? 'Fertig, mit Google übersetzen' : `${german(lang)} sprechen, mit Google übersetzen`;
    return h('button', {
      type: 'button', class: `tr-mic ${cls}${active ? ' tr-on' : ''}`, 'data-who': who,
      'aria-label': label, title: label, onclick: () => listen(who),
    }, icon(active ? 'stop' : 'mic', 30));
  }

  const languageButton = (who) => {
    const code = langOf(who);
    return h('button', {
      type: 'button', class: 'tr-lang', 'data-who': who,
      'aria-label': `${who === 'me' ? 'Deine Sprache' : 'Sprache des Gegenübers'}: ${german(code)}. Ändern`,
      onclick: () => choose(who),
    }, h('span', { dir: 'auto', lang: code }, own(code)), icon('down', 18));
  };

  async function choose(who) {
    dropHearing();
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
    // The two names change places: each comes from where the other was.
    el.querySelectorAll('.tr-lang').forEach((name, i) => enter(name, { y: i ? -34 : 34, time: 420 }));
    el.querySelector('[aria-label="Sprachen tauschen"] svg')?.animate?.(
      still(el) ? [] : [{ rotate: '-180deg' }, { rotate: '0deg' }], { duration: 420, easing: EASE });
  }

  function face(open) {
    dropHearing();
    view = open ? 'face' : talk.items.length ? 'talk' : 'start';
    toEnd = true;
    draw();
  }

  const speakSwitch = () => {
    const on = prefs().speak;
    const label = on ? 'Vorlesen ist an' : 'Vorlesen ist aus';
    return h('button', {
      type: 'button', class: `tr-side tr-speak-switch${on ? '' : ' tr-off'}`, 'aria-label': label, title: label, 'aria-pressed': String(on),
      onclick: () => {
        if (on) hush();
        ctx.prefs.set({ speak: !on });
        toast(on ? 'Vorlesen ist aus.' : 'Vorlesen ist an.');
      },
    }, icon('sound', 23));
  };

  const keysButton = () => iconButton('keys', 'Tippen', type, 'tr-side tr-keys');

  const panelButtons = () => [
    iconButton('clock', 'Verlauf', () => { dropHearing(); settle(); ctx.panel('history'); }),
    iconButton('dots', 'Mehr', () => { dropHearing(); settle(); ctx.panel('settings'); }),
  ];

  const background = (colour, height) => {
    const layer = sky(colour, 0);
    layer.style.setProperty('--h', height);
    return layer;
  };

  // ---------------------------------------------------------------- the start

  function startView() {
    let on = 0;
    try { on = (ctx.words.packs?.() ?? []).filter((pack) => pack.on).length; } catch { /* none */ }
    return [
      background('blue', 'calc(var(--top, 0px) + min(402px, 52%))'),
      head({ onleft: ctx.close, right: panelButtons() }),
      h('div', { class: 'tr-half' }, languageButton('other'), micButton('other', 'tr-white')),
      h('div', { class: 'tr-mid' },
        iconButton('swap', 'Sprachen tauschen', swap, 'tr-pill'),
        h('button', { type: 'button', class: 'tr-pill tr-packs', onclick: () => ctx.panel('packs') },
          icon('cube', 17), on === 1 ? '1 Paket' : on ? `${on} Pakete` : 'Pakete'),
        iconButton('flip', 'Gegenüber-Ansicht', () => face(true), 'tr-pill')),
      h('div', { class: 'tr-low' },
        !ctx.bridge.available && h('p', { class: 'tr-note' }, 'Übersetzen geht nur in der App.'),
        languageButton('me'),
        h('div', { class: 'tr-tools' }, speakSwitch(), micButton('me'), keysButton())),
    ];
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

  function actions(item, latest) {
    const playing = voice?.key === item.key;
    const again = () => readOrStop(item.target, item.to, item.key);
    const copy = () => { ctx.copy(item.target); toast('Kopiert.'); };
    if (!latest && !item.open) {
      return h('div', { class: 'tr-tags' },
        iconButton(playing ? 'stop' : 'sound', playing ? 'Vorlesen anhalten' : 'Nochmal vorlesen', again, 'tr-chip tr-only-icon'),
        iconButton('copy', 'Kopieren', copy, 'tr-chip tr-only-icon'),
        iconButton('dots', 'Mehr zu diesem Satz', () => { item.open = true; draw(); }, 'tr-chip tr-only-icon'));
    }
    const mine = item.who === 'me';
    return h('div', { class: 'tr-tags' },
      chip(playing ? 'Stopp' : 'Nochmal', again, playing ? 'stop' : 'sound'),
      chip('Kopieren', copy, 'copy'),
      mine && chip('Einfacher sagen', () => simplify(item), null, { disabled: busyModel() }),
      mine && chip('Selbst sagen', () => sign(item, true)));
  }

  function bubble(item, latest) {
    const cls = `tr-turn${item.who === 'other' ? ' tr-theirs' : ''}`;
    const simpleNote = item.simple && h('p', { class: 'tr-figure' },
      'Von der Figur einfacher gesagt, kann falsch sein.',
      SERIOUS.test(germanOf(item)) && ' Bei Gesundheit und Gericht: bitte nachfragen.');
    const source = h('small', { dir: 'auto', lang: item.from }, item.source);
    if (item.state === 'busy') {
      return h('article', { class: cls, 'data-state': 'busy', 'aria-busy': 'true' }, simpleNote, source,
        h('p', { class: 'tr-wait' }, item.download
          ? `Sprache wird geladen: ${item.download.map(german).join(', ')}. Nur beim ersten Mal, etwa 30 MB.`
          : 'Übersetze mit Google …'),
        h('div', { class: 'tr-loading', 'aria-hidden': 'true' }),
        h('div', { class: 'tr-tags' }, chip('Abbrechen', () => discard(item))));
    }
    if (item.state === 'error') {
      return h('article', { class: cls, 'data-state': 'error' }, simpleNote, source,
        h('p', { class: 'tr-error', role: 'alert' }, `Die Übersetzung hat nicht geklappt. ${item.error}`),
        h('div', { class: 'tr-tags' },
          chip('Nochmal versuchen', () => translate(item, talk)),
          chip('Verwerfen', () => discard(item))));
    }
    return h('article', { class: cls, 'data-state': 'done' }, simpleNote, source,
      h('button', { type: 'button', class: 'tr-out', dir: 'auto', lang: item.to, title: 'Groß zeigen', onclick: () => sign(item) }, item.target),
      mark(),
      checks(item),
      reminders(item),
      item.simpler
        ? h('div', { class: 'tr-simpler' },
          h('small', {}, 'Die Figur formuliert einfacher …'),
          h('p', { class: 'tr-simpler-text', dir: 'auto' }, tidy(item.simpler.text)),
          h('div', { class: 'tr-tags' }, chip('Abbrechen', () => stopSimpler(item))))
        : actions(item, latest));
  }

  const interpreter = () => h('p', { class: 'tr-hint', role: 'note' }, INTERPRETER);

  function talkView() {
    const latest = newest();
    const serious = talk.items.find((item) => SERIOUS.test(germanOf(item)));
    const live = hearing && h('article', { class: `tr-turn tr-live${hearing.who === 'other' ? ' tr-theirs' : ''}`, 'aria-live': 'polite' },
      h('small', {}, `Ich höre zu · ${own(langOf(hearing.who))}`),
      h('p', { class: `tr-live-text${hearing.text ? '' : ' tr-faint'}`, dir: 'auto' }, hearing.text || '…'));
    const turns = talk.items.flatMap((item) => [bubble(item, item === latest), item === serious && interpreter()]);
    return [
      background('blue', 'calc(var(--top, 0px) + 132px)'),
      head({ leftLabel: 'Gespräch beenden', onleft: end, title: `${own(prefs().me)} · ${own(prefs().other)}`, right: panelButtons() }),
      h('div', { class: 'tr-flow' }, h('div', {}, savingCard(), turns, live)),
      h('div', { class: 'tr-bar' },
        iconButton('flip', 'Gegenüber-Ansicht', () => face(true), 'tr-side'),
        h('div', {}, micButton('other', 'tr-white tr-second'), h('small', { dir: 'auto' }, own(prefs().other))),
        h('div', {}, micButton('me'), h('small', { dir: 'auto' }, own(prefs().me))),
        keysButton()),
    ];
  }

  // ---------------------------------------------------------------- face to face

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
    } else if (!top) {
      content.push(h('p', { class: 'tr-mid-size tr-faint' }, 'Tippe aufs Mikrofon und sprich.'));
    }
    // A number that differs in what the other one is shown, told to me.
    const shownToThem = !top && [...talk.items].reverse().find((item) => item.to === prefs().other && item.state === 'done');
    const differs = shownToThem ? difference(compare(shownToThem)) : '';
    if (differs) content.push(warning(`Dein Satz: ${differs}`));
    return h('section', { class: `tr-face ${top ? 'tr-face-top' : 'tr-face-bottom'}`, 'data-who': who },
      h('div', { class: 'tr-face-in' },
        h('div', { class: 'tr-face-text' },
          h('div', {},
            h('small', { dir: 'auto' }, top ? own(lang) : 'Für dich'),
            content,
            !top && talk.items.some((item) => SERIOUS.test(germanOf(item))) && interpreter())),
        note, // outside the part that scrolls, so its button is always there
        micButton(who)));
  }

  function faceView() {
    return [
      background('violet', '60%'),
      half('other'),
      h('div', { class: 'tr-mid' },
        iconButton('x', 'Gegenüber-Ansicht schließen', () => face(false), 'tr-pill'),
        h('span', { class: 'tr-pill tr-packs' }, 'Gegenüber-Ansicht'),
        iconButton('swap', 'Sprachen tauschen', swap, 'tr-pill')),
      half('me'),
    ];
  }

  // ---------------------------------------------------------------- the sign and typing

  function track(dialog) {
    dialogs.add(dialog);
    dialog.addEventListener('close', () => dialogs.delete(dialog));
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
    dialog.showModal();
    fit(dialog.querySelector('h1'));
  }

  function type() {
    dropHearing();
    settle();
    let who = 'me';
    const { el: dialog, body, close } = sheet({ label: 'Tippen' });
    dialog.classList.add('tr-type');
    track(dialog);
    const field = h('textarea', { class: 'tr-field', rows: '3', maxlength: '2000', 'aria-label': 'Text zum Übersetzen', placeholder: 'Text eingeben', dir: 'auto' });
    const go = h('button', { type: 'submit', class: 'tr-primary' }, 'Mit Google übersetzen');
    go.disabled = true;
    field.addEventListener('input', () => { go.disabled = !field.value.trim(); });
    const ways = ['me', 'other'].map((side) => h('button', {
      type: 'button', 'data-who': side, 'aria-pressed': String(side === who),
      onclick: () => {
        who = side;
        ways.forEach((way) => way.setAttribute('aria-pressed', String(way.dataset.who === side)));
        field.focus();
      },
    }, `${own(langOf(side))} → ${own(langOf(opposite(side)))}`));
    const form = h('form', {
      onsubmit: (event) => {
        event.preventDefault();
        const text = field.value.trim();
        if (!text) return;
        close();
        hush();
        submit(who, text);
      },
    }, h('div', { class: 'tr-ways', role: 'group', 'aria-label': 'Richtung' }, ways), field, go);
    field.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); }
    });
    body.append(form);
    field.focus();
  }

  // ---------------------------------------------------------------- the screen

  // The newest at the bottom; at the first sentence the note about saving stays in sight.
  function scrollToEnd() {
    const flow = el.querySelector('.tr-flow');
    if (flow) flow.scrollTop = talk.card && talk.items.length === 1 && !hearing ? 0 : flow.scrollHeight;
  }

  // What is new comes in softly; a redraw of the same things stays quiet.
  const seen = new WeakSet(); // turns that have been on the screen
  const answered = new WeakSet(); // and translations

  function moveIn() {
    const changed = Boolean(drawnView) && drawnView !== view;
    if (changed) enter(el, view === 'face' ? { y: 0, scale: 0.94, time: 420 } : { y: view === 'start' ? -14 : 22 });
    const turns = view === 'talk' ? el.querySelectorAll('.tr-turn:not(.tr-live)') : [];
    talk.items.forEach((item, i) => {
      const turn = turns[i];
      if (!turn) return;
      if (!seen.has(item) && !changed) enter(turn, { y: 26 });
      else if (item.state === 'done' && !answered.has(item)) enter(turn.querySelector('.tr-out'), { y: 8 });
      seen.add(item);
      if (item.state === 'done') answered.add(item);
    });
  }

  function draw() {
    if (!shown) return;
    const scrolled = el.querySelector('.tr-flow')?.scrollTop ?? 0;
    const focused = el.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null;
    el.dataset.view = view;
    const parts = view === 'start' ? startView() : view === 'face' ? faceView() : talkView();
    el.replaceChildren(...parts);
    if (toastText) el.append(h('p', { class: 'tr-toast', role: 'status' }, toastText));
    moveIn();
    if (toEnd || drawnView !== view) scrollToEnd();
    else if (view === 'talk') el.querySelector('.tr-flow').scrollTop = scrolled;
    toEnd = false;
    drawnView = view;
    el.querySelectorAll('.tr-face .tr-out').forEach(fit);
    if (focused) el.querySelector(`[aria-label="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
    ctx.tabs(view === 'start');
  }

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
    draw();
  }

  // A panel was closed: packs may have changed, or this conversation been deleted.
  function watch() {
    const root = el.closest('.tr');
    if (watched || !root) return;
    watched = true;
    new MutationObserver((records) => {
      const closed = records.some((record) => (record.type === 'childList'
        ? record.target === root && record.removedNodes.length > 0
        : record.target.parentElement === root && record.target !== el && record.target.hidden && !record.target.matches('.tr-tabs')));
      if (!closed || !shown) return;
      if (talk.saved && !ctx.history.get(talk.id)) end();
      else draw();
    }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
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
      shown = false;
      ctx.tabs(true);
    },
    back() {
      if (dialogs.size) closeDialogs();
      else if (hearing) { dropHearing(); settle(); }
      else if (view === 'face') face(false);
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
