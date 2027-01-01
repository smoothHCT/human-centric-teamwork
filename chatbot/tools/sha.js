// „Prüfsumme“: the SHA-256 of a file, worked out on the device, compared with
// the value someone published. VirusTotal is opened with the sum alone.
import { h, icon, head } from '../translate/ui.js';
import { chooser, privacy } from './common.js';
import { expectedHash, grouped, sized, virusTotal } from './hash.js';

const MOST = 1024 ** 3; // in a browser the file is read into memory at once

export function createSha(kit, app) {
  let view = 'pick';
  let file = null; // {name, size}
  let hash = '';
  let run = 0;
  let closed = false;

  const input = chooser('', (chosen) => read(chosen));
  const choose = () => (app.sha ? app.sha.pick() : input.click());

  const problem = h('p', { class: 'kit-line kit-warn', hidden: true });
  const pick = h('button', { type: 'button', class: 'kit-drop', onclick: choose }, icon('file', 44), h('b', {}, 'Datei wählen'), h('span', {}, 'Ich rechne ihre SHA-256-Prüfsumme aus'));
  const pickView = h('div', { class: 'kit-view kit-middle', 'data-for': 'pick' },
    h('h1', { class: 'kit-title' }, 'Echt oder nicht?'),
    h('p', { class: 'kit-lead' }, 'Vergleiche eine Datei mit der Prüfsumme, die ihr Anbieter nennt.'),
    pick, problem,
    app.sha && h('p', { class: 'kit-small' }, 'Oder in einer anderen App „Teilen“ → „SHA prüfen“.'));

  const name = h('p', { class: 'kit-name' });
  const bar = h('i');
  const done = h('p', { class: 'kit-small' });
  const orb = h('div', { class: 'kit-orb' });
  const busyView = h('div', { class: 'kit-view kit-middle', 'data-for': 'busy' },
    orb, h('p', { class: 'kit-lead' }, 'Ich rechne …'), name, h('div', { class: 'kit-progress' }, bar), done,
    h('button', { type: 'button', class: 'kit-quiet', onclick: () => reset() }, 'Abbrechen'));

  const title = h('p', { class: 'kit-name' });
  const sum = h('p', { class: 'kit-hash' });
  const copy = h('button', { type: 'button', class: 'kit-link', onclick: () => { app.copy(hash); copy.textContent = 'Kopiert'; } }, 'Kopieren');
  const expected = h('textarea', { class: 'kit-expected', rows: '2', placeholder: 'Erwartete Prüfsumme hier einfügen', 'aria-label': 'Erwartete Prüfsumme', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off' });
  const mark = h('div', { class: 'kit-mark', 'aria-hidden': 'true' });
  const word = h('b', {});
  const meaning = h('span', {});
  const verdict = h('div', { class: 'kit-verdict', role: 'status', hidden: true }, mark, word, meaning);
  expected.addEventListener('input', () => compare());
  const doneView = h('div', { class: 'kit-view kit-scroll', 'data-for': 'done' },
    title,
    h('div', { class: 'kit-card' }, h('small', {}, 'SHA-256 dieser Datei'), sum, copy),
    expected, verdict,
    h('button', { type: 'button', class: 'kit-quiet', hidden: !app.open, onclick: () => app.open(virusTotal(hash)) }, icon('search', 20), 'Bei VirusTotal nachsehen'),
    app.open && h('p', { class: 'kit-small' }, 'Öffnet den Browser. Dorthin geht nur die Prüfsumme, nicht die Datei. Kennt VirusTotal sie nicht, heißt das nicht, dass die Datei sicher ist.'),
    h('button', { type: 'button', class: 'kit-link', onclick: () => { reset(); choose(); } }, 'Andere Datei'));

  const el = h('section', { class: 'kit-screen kit-sha' },
    head({ left: 'back', onleft: () => app.close(), title: 'Prüfsumme', right: [h('span', { class: 'kit-gap' })] }),
    privacy(`Die Datei bleibt auf ${app.sha ? 'dem Handy' : 'diesem Gerät'}`), pickView, busyView, doneView, input);

  function show(next) {
    if (closed) return;
    view = next;
    for (const each of [pickView, busyView, doneView]) each.hidden = each.dataset.for !== view;
    el.dataset.view = view;
    kit.scene.stage = view === 'pick' ? pick : view === 'busy' ? orb : !verdict.hidden ? mark : null;
    kit.set('sha', view);
  }

  function reset() {
    run += 1;
    app.sha?.stop();
    hash = '';
    file = null;
    expected.value = '';
    verdict.hidden = true;
    delete el.dataset.verdict;
    problem.hidden = true;
    app.state('idle');
    show('pick');
  }

  function begin(chosen) {
    file = chosen;
    problem.hidden = true;
    name.textContent = [file.name, sized(file.size)].filter(Boolean).join(' · ');
    bar.style.transform = 'scaleX(0)';
    done.textContent = '';
    app.state('thinking');
    show('busy');
  }

  function progress(bytes) {
    const share = file?.size > 0 ? Math.min(1, bytes / file.size) : 0;
    bar.style.transform = `scaleX(${share || 0.15})`;
    done.textContent = file?.size > 0 ? `${Math.floor(share * 100)} %` : sized(bytes);
  }

  function finished(value, size) {
    hash = value;
    if (size >= 0) file.size = size;
    title.textContent = [file.name, sized(file.size)].filter(Boolean).join(' · ');
    sum.textContent = grouped(hash);
    copy.textContent = 'Kopieren';
    app.state('idle');
    show('done');
    app.haptic('answer');
    compare();
  }

  function failed(words) {
    app.state('idle');
    show('pick');
    problem.textContent = words;
    problem.hidden = false;
  }

  function compare() {
    const { hash: wanted, problem: wrong } = expectedHash(expected.value);
    const result = wrong ? 'unknown' : !wanted ? '' : wanted === hash ? 'same' : 'other';
    const changed = el.dataset.verdict !== result;
    el.dataset.verdict = result;
    verdict.hidden = !result;
    word.textContent = { same: 'Stimmt überein', other: 'Stimmt nicht überein', unknown: 'Nicht vergleichbar' }[result] ?? '';
    meaning.textContent = {
      same: 'Die Datei ist genau die, zu der diese Prüfsumme gehört. Ob sie harmlos ist, sagt das nicht.',
      other: 'Die Datei ist eine andere oder unvollständig. Öffne sie nicht, lade sie neu von der richtigen Quelle.',
      unknown: wrong,
    }[result] ?? '';
    if (!changed) return;
    mark.textContent = { same: '✓', other: '✕', unknown: '?' }[result] ?? '';
    if (result === 'same') app.haptic('answer');
    if (result === 'other') app.haptic('card');
    if (result) expected.blur();
    show('done');
    if (result) requestAnimationFrame(() => verdict.scrollIntoView({ block: 'nearest' }));
  }

  // In a browser: here in the page.
  async function read(chosen) {
    const mine = ++run;
    begin({ name: chosen.name, size: chosen.size });
    if (chosen.size > MOST) return failed('Über 1 GB geht im Browser nicht. In der App auf dem Handy schon.');
    try {
      progress(0);
      const digest = await crypto.subtle.digest('SHA-256', await chosen.arrayBuffer());
      if (mine !== run || closed) return;
      finished([...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join(''), chosen.size);
    } catch {
      if (mine === run) failed('Diese Datei ließ sich nicht lesen.');
    }
  }

  return {
    el,
    back() {
      if (view === 'pick') return false;
      reset();
      return true;
    },
    shown() { show('pick'); },
    // From the phone.
    event(message) {
      if (message.type === 'sha.file') {
        expected.value = '';
        verdict.hidden = true;
        delete el.dataset.verdict;
        begin({ name: message.name, size: message.size });
      } else if (view !== 'busy') return;
      else if (message.type === 'sha.progress') progress(message.done);
      else if (message.type === 'sha.done') finished(message.hash, message.size);
      else if (message.type === 'sha.error') failed(message.message);
    },
    close() {
      closed = true;
      run += 1;
      app.sha?.stop();
    },
  };
}
