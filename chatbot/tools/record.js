// „Aufnehmen“: what is said is written down by the phone's speech recognition,
// for up to an hour, and then summed up. No sound is stored; the words are kept
// on the device until the next recording. Recording happens only while this is
// on the screen.
import { h, icon, head } from '../translate/ui.js';
import { privacy } from './common.js';
import { MINUTES, PART, summarise } from './summary.js';
import { readReply } from '../reply.js';

const KEY = 'kit.record';

export const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

function read() {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY));
    return typeof kept?.text === 'string' ? kept : null;
  } catch {
    return null;
  }
}

export function createRecord(kit, app) {
  let phase = 'idle'; // 'idle' | 'starting' | 'consent' | 'recording' | 'done'
  let kept = read(); // {text, summary, at, seconds}
  let text = '';
  let partial = '';
  let onDevice = true;
  let began = 0;
  let ticker = 0;
  let writing = null; // AbortController of the summary
  let closed = false;

  const store = () => {
    try {
      if (kept?.text) localStorage.setItem(KEY, JSON.stringify(kept));
      else localStorage.removeItem(KEY);
    } catch (error) {
      console.error(error);
      app.notice('Der Speicher ist voll: Der Text bleibt nur, bis du die App schließt.');
    }
  };

  // ------------------------------------------------------------------- idle

  const problem = h('p', { class: 'kit-line kit-warn', hidden: true });
  const record = h('button', { type: 'button', class: 'kit-record', 'aria-label': 'Aufnahme starten', onclick: () => start(false) }, h('i'));
  const last = h('button', { type: 'button', class: 'kit-link', onclick: () => show('done') }, 'Letzte Aufnahme ansehen');
  const idleView = h('div', { class: 'kit-view kit-middle', 'data-for': 'idle' },
    h('h1', { class: 'kit-title' }, 'Ich schreibe mit'),
    h('p', { class: 'kit-lead' }, 'Danach fasse ich alles zusammen.'),
    record,
    problem,
    h('p', { class: 'kit-consent' }, 'Nimm andere nur auf, wenn sie einverstanden sind.'),
    h('p', { class: 'kit-small' }, `Bis zu ${MINUTES} Minuten. Der Bildschirm bleibt an; verlässt du die App, endet die Aufnahme. Der Ton wird nicht gespeichert.`),
    last);

  // ---------------------------------------------------------------- consent

  const young = app.may().minor; // under 18 no sound leaves the phone for this
  const consentView = h('div', { class: 'kit-view kit-middle', 'data-for': 'consent' },
    h('div', { class: 'kit-card' },
      h('h2', {}, young ? 'Das geht hier nicht' : 'Ton verlässt das Handy'),
      h('p', {}, young
        ? 'Dein Handy kann Deutsch gerade nicht selbst erkennen (Sprachpaket fehlt oder Android ist älter). Lange Aufnahmen gibt es unter 18 nur, wenn alles auf dem Handy bleibt.'
        : 'Dein Handy kann Deutsch gerade nicht selbst erkennen (Sprachpaket fehlt oder Android ist älter). Nimmst du trotzdem auf, geht der Ton an die Spracherkennung deines Handys, meist Google.'),
      !young && h('button', { type: 'button', class: 'kit-primary', onclick: () => start(true) }, 'Trotzdem aufnehmen'),
      h('button', { type: 'button', class: 'kit-quiet', onclick: () => show('idle') }, young ? 'Zurück' : 'Abbrechen')));

  // -------------------------------------------------------------- recording

  const time = h('p', { class: 'kit-time', role: 'timer' }, '0:00');
  const where = h('p', { class: 'kit-where' });
  const words = h('p', { class: 'kit-words' });
  const tail = h('span', { class: 'kit-tail' });
  const flow = h('div', { class: 'kit-flow', 'aria-live': 'off' }, words);
  const finish = h('button', { type: 'button', class: 'kit-record kit-stop', 'aria-label': 'Aufnahme beenden', onclick: () => stop() }, h('i'));
  const recordingView = h('div', { class: 'kit-view kit-middle', 'data-for': 'recording' },
    h('p', { class: 'kit-live', role: 'status' }, h('i'), 'Aufnahme läuft'),
    time, where, flow, finish);

  // ------------------------------------------------------------------- done

  const facts = h('p', { class: 'kit-small' });
  const summary = h('div', { class: 'kit-summary' });
  const sum = h('button', { type: 'button', class: 'kit-primary', onclick: () => sumUp() }, 'Zusammenfassen');
  const progress = h('p', { class: 'kit-line', 'aria-live': 'polite' });
  const cancel = h('button', { type: 'button', class: 'kit-link', onclick: () => writing?.abort() }, 'Abbrechen');
  const goes = h('p', { class: 'kit-small' });
  const transcript = h('textarea', { class: 'kit-transcript', rows: '6', 'aria-label': 'Mitgeschriebener Text, du kannst ihn verbessern' });
  transcript.addEventListener('input', () => {
    if (!kept) return;
    kept.text = transcript.value;
    store();
  });
  const whole = () => [kept?.summary && `Zusammenfassung\n${kept.summary}`, kept?.text].filter(Boolean).join('\n\nMitgeschrieben\n');
  const copy = h('button', { type: 'button', class: 'kit-quiet', onclick: () => { app.copy(whole()); copy.lastChild.textContent = 'Kopiert'; } }, icon('copy', 20), h('span', {}, 'Kopieren'));
  const share = h('button', { type: 'button', class: 'kit-quiet', hidden: !app.share, onclick: () => app.share(whole()) }, icon('share', 20), h('span', {}, 'Teilen'));
  const fresh = h('button', { type: 'button', class: 'kit-quiet', onclick: () => show('idle') }, icon('mic', 20), h('span', {}, 'Neu'));
  const doneView = h('div', { class: 'kit-view kit-scroll', 'data-for': 'done' },
    facts,
    h('h3', {}, 'Zusammenfassung'),
    h('div', { class: 'kit-card' }, summary, progress, sum, cancel, goes),
    h('h3', {}, 'Mitgeschrieben'),
    h('div', { class: 'kit-card' }, transcript),
    h('p', { class: 'kit-small' }, 'Die Spracherkennung kann sich verhören. Zwischen zwei Sätzen kann etwas fehlen.'),
    h('div', { class: 'kit-row' }, copy, share, fresh),
    h('button', { type: 'button', class: 'kit-link kit-warn', onclick: () => remove() }, 'Text löschen'));

  const badge = privacy('Der Ton bleibt auf dem Handy');
  const el = h('section', { class: 'kit-screen kit-rec' },
    head({ left: 'back', onleft: () => back() || app.close(), title: 'Aufnehmen', right: [h('span', { class: 'kit-gap' })] }),
    badge, idleView, consentView, recordingView, doneView);

  const grow = () => {
    transcript.style.height = 'auto';
    transcript.style.height = `${Math.min(transcript.scrollHeight, window.innerHeight * 0.5)}px`;
  };

  function show(view) {
    if (closed) return;
    phase = view;
    for (const each of [idleView, consentView, recordingView, doneView]) each.hidden = each.dataset.for !== (view === 'starting' ? 'idle' : view);
    record.disabled = view === 'starting';
    last.hidden = !kept?.text;
    el.dataset.view = view;
    kit.scene.stage = view === 'recording' ? finish : view === 'idle' || view === 'starting' ? record : null;
    kit.set('record', view);
    if (view === 'done') details();
    sound(view);
  }

  // Where the sound goes, or went. Nothing is promised that did not hold.
  function sound(view) {
    const away = view === 'recording' ? !onDevice : view === 'done' && Boolean(kept?.away);
    badge.hidden = view === 'consent'; // the card there says it
    badge.textContent = view === 'recording' ? (away ? 'Der Ton geht an die Spracherkennung' : 'Der Ton bleibt auf dem Handy')
      : view === 'done' ? (away ? 'Der Ton ging an die Spracherkennung' : 'Der Ton blieb auf dem Handy')
        : 'Ohne dein Ja verlässt der Ton das Handy nicht';
    badge.classList.toggle('kit-away', away);
  }

  function details() {
    const count = (kept.text.match(/\S+/g) ?? []).length;
    facts.textContent = [kept.at && new Date(kept.at).toLocaleString('de-DE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }), kept.seconds && `${clock(kept.seconds)} Minuten`, `${count} Wörter`].filter(Boolean).join(' · ');
    transcript.value = kept.text;
    requestAnimationFrame(grow);
    summary.hidden = !kept.summary;
    if (kept.summary) app.render(summary, kept.summary);
    sum.hidden = Boolean(writing);
    sum.textContent = kept.summary ? 'Neu zusammenfassen' : 'Zusammenfassen';
    sum.className = kept.summary ? 'kit-link' : 'kit-primary';
    cancel.hidden = !writing;
    progress.hidden = !writing && !progress.dataset.problem;
    const provider = app.online();
    goes.textContent = provider ? `Dafür geht der Text (nicht der Ton) an ${provider}.` : '';
    goes.hidden = !provider;
  }

  function lines() {
    words.replaceChildren(text ? `${text} ` : '', tail);
    tail.textContent = partial;
    if (!text && !partial) tail.textContent = 'Sprich einfach los …';
    flow.scrollTop = flow.scrollHeight;
  }

  function remove() {
    writing?.abort();
    kept = null;
    store();
    app.notice('Gelöscht.');
    show('idle');
  }

  function start(online) {
    writing?.abort();
    app.quiet(); // she must not talk into it
    problem.hidden = true;
    text = '';
    partial = '';
    show('starting');
    app.rec.start(online);
  }

  function stop() {
    app.haptic('mic');
    finish.disabled = true;
    app.rec.stop();
  }

  function tick() {
    const seconds = (Date.now() - began) / 1000;
    time.textContent = clock(seconds);
    if (seconds >= MINUTES * 60) stop();
    else if (seconds >= (MINUTES - 5) * 60) where.textContent = `Noch ${Math.ceil(MINUTES - seconds / 60)} Minuten`;
  }

  function ended(error) {
    clearInterval(ticker);
    app.awake(false);
    app.state('idle');
    finish.disabled = false;
    const seconds = began ? (Date.now() - began) / 1000 : 0;
    began = 0;
    if (!text) {
      problem.textContent = error || 'Ich habe nichts verstanden. Sprich näher am Handy.';
      problem.hidden = false;
      return show('idle');
    }
    kept = { ...kept, text, seconds, summary: '' };
    store();
    if (error) app.notice(error);
    progress.dataset.problem = '';
    show('done');
    app.burst(window.innerWidth / 2, window.innerHeight * 0.3, 200);
    // On the phone it costs nothing and goes nowhere: at once. Online, on a tap.
    // (Not while the app is in the background: the button is there on return.)
    if (!app.online() && !document.hidden) sumUp();
  }

  async function sumUp() {
    if (writing || !kept?.text.trim()) return;
    if (!app.ready()) {
      progress.textContent = 'Sobald das Modell bereit ist, kannst du zusammenfassen.';
      progress.dataset.problem = '1';
      return details();
    }
    const mine = new AbortController();
    writing = mine;
    progress.dataset.problem = '';
    progress.textContent = 'Ich fasse zusammen …';
    summary.hidden = true;
    app.state('thinking');
    app.awake(true);
    details();
    summary.hidden = true;
    const size = app.online() ? PART.online : PART.gemma;
    try {
      const out = await summarise(kept.text, async (system, part) => {
        let raw = '';
        for await (const piece of app.ask(system, [], part, undefined, mine.signal)) raw += piece;
        return readReply(raw).text.trim();
      }, {
        size,
        progress: (done, of) => { progress.textContent = of > 1 ? `Lange Aufnahme: Teil ${done + 1} von ${of} …` : 'Ich fasse zusammen …'; },
      });
      if (!out) throw new Error('Es kam keine Antwort.');
      kept.summary = out;
      store();
      app.haptic('answer');
    } catch (error) {
      if (error.name !== 'AbortError') {
        console.error(error);
        progress.textContent = `Das Zusammenfassen hat nicht geklappt. ${error.message}`;
        progress.dataset.problem = '1';
      }
    }
    if (writing !== mine) return;
    writing = null;
    if (closed) return;
    app.awake(false);
    app.state('idle');
    if (phase === 'done') details();
  }

  function back() {
    if (phase === 'recording') {
      stop();
      return true;
    }
    return false;
  }

  return {
    el,
    back,
    shown() {
      // A recording just made is what one comes back for.
      show(kept?.text && Date.now() - (kept.at ?? 0) < 15 * 60000 ? 'done' : 'idle');
    },
    // From the phone.
    event(message) {
      if (message.type === 'rec.state') {
        onDevice = message.onDevice ?? onDevice;
        if (message.state === 'listening') {
          if (phase !== 'recording') {
            began = Date.now();
            kept = { text: '', summary: '', at: began, seconds: 0, away: false };
            where.textContent = onDevice ? 'Erkennung auf dem Handy' : 'Erkennung meist bei Google';
            time.textContent = '0:00';
            lines();
            ticker = setInterval(tick, 500);
            app.awake(true);
            app.state('listening');
            app.haptic('mic');
          }
          // (It may change over to the other recognizer in the middle.)
          if (!onDevice) kept.away = true;
          show('recording');
        } else if (message.state === 'needsOnline') {
          // (What was kept before stays until something new is heard.)
          kept = read();
          show('consent');
        } else if (message.state === 'error') {
          kept = read();
          problem.textContent = message.error;
          problem.hidden = false;
          clearInterval(ticker);
          app.awake(false);
          app.state('idle');
          show('idle');
        } else if (message.state === 'done' && began) ended(message.error);
      } else if (message.type === 'rec.part' && began) {
        text = [text, message.text].filter(Boolean).join(' ');
        partial = '';
        kept = { ...kept, text, seconds: (Date.now() - began) / 1000 };
        store(); // at once: nothing is lost, whatever happens
        lines();
      } else if (message.type === 'rec.partial' && began) {
        partial = message.text;
        lines();
      } else if (message.type === 'rec.level') app.level(message.level);
    },
    close() {
      writing?.abort();
      writing = null;
      if (began || phase === 'starting') app.rec.stop();
      clearInterval(ticker);
      began = 0;
      closed = true;
      app.awake(false);
    },
  };
}
