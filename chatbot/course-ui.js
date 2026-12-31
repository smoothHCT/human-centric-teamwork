// The screens of the learning path: the path itself, one exercise round, and
// what stands at the end of a unit. The logic is in course.js. lesson.js owns
// the mode: every screen starts with its open().

import { addCards } from './learn.js';
import {
  STEPS, currentStep, doneSentence, enoughToday, exercises, finishUnit, goalOf, levelsFor, mark, nextStation,
  ring, rightOrder, roundCards, scenesFor, standing, station, stationLabel, words,
} from './course.js';
import { createStore } from './pocket.js';

export const make = (tag, properties = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
};
export const button = (textContent, onClick, className = '') => {
  const element = make('button', { type: 'button', textContent, className });
  element.addEventListener('click', onClick);
  return element;
};

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// The words of an English sentence as bubbles. Those that were said, in their
// order, fill up one after the other; missing: the ones that were not.
export function bubbles(sentence, said = '') {
  const tokens = sentence.split(/\s+/);
  const wanted = tokens.map((token) => words(token).join(' ').toLowerCase());
  const got = words(said).map((word) => word.toLowerCase());
  // The longest run of words that both have in the same order.
  const length = Array.from({ length: wanted.length + 1 }, () => new Array(got.length + 1).fill(0));
  for (let i = wanted.length - 1; i >= 0; i--) {
    for (let j = got.length - 1; j >= 0; j--) {
      length[i][j] = wanted[i] === got[j] ? length[i + 1][j + 1] + 1 : Math.max(length[i + 1][j], length[i][j + 1]);
    }
  }
  const element = make('b', { className: 'bubbles', lang: 'en' });
  const missing = [];
  let j = 0;
  let filled = 0;
  tokens.forEach((token, i) => {
    while (j < got.length && wanted[i] !== got[j] && length[i][j + 1] >= length[i + 1][j]) j += 1;
    const heard = wanted[i] !== '' && wanted[i] === got[j];
    if (heard) j += 1;
    else if (wanted[i]) missing.push(words(token).join(' '));
    // (A gap „…“ is no word to say.)
    const bubble = make('span', { textContent: token, className: wanted[i] ? (heard ? 'bubble full' : 'bubble') : 'gap' });
    if (heard) bubble.style.setProperty('--n', filled++);
    element.append(...(i ? [' '] : []), bubble);
  });
  return { element, missing };
}

// The card falls away, down into the pocket. (A picture of it: it stays itself.)
function drop(card) {
  if (calm() || !document.body.animate) return;
  const from = card.getBoundingClientRect();
  const flyer = card.cloneNode(true);
  flyer.classList.add('flying');
  flyer.setAttribute('aria-hidden', 'true');
  flyer.inert = true;
  Object.assign(flyer.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px` });
  document.body.append(flyer);
  // Into the pocket, where one is in sight; else out at the lower edge.
  const tray = document.querySelector('#pocket:not([hidden])')?.getBoundingClientRect();
  const down = (tray?.height ? tray.top + tray.height / 2 : innerHeight) - from.top - from.height / 2;
  const flight = flyer.animate([
    { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1 },
    { transform: 'translate(0, -18px) scale(1.03) rotate(-3deg)', opacity: 1, offset: 0.25 },
    { transform: `translate(${innerWidth / 2 - from.left - from.width / 2}px, ${down}px) scale(0.3) rotate(8deg)`, opacity: 0 },
  ], { duration: 620, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'forwards' });
  flight.finished.finally(() => flyer.remove());
}

// A sentence as a card. keepable: it can be put into the pocket (pocket.js).
export function phraseCard({ en, de }, keepable) {
  const card = make('div', { className: 'word-card' },
    make('small', { textContent: 'Satz' }),
    make('b', { textContent: en, lang: 'en' }),
    make('span', { textContent: de }));
  if (!keepable) return card;
  const text = `${en}\n${de}`;
  const keep = button('Behalten', () => {
    document.dispatchEvent(new CustomEvent('pocket:keep', { detail: { text, from: 'learn', lands: 560 } }));
    if (!createStore().has(text)) return; // no room: the app has said so
    drop(card);
    kept();
  }, 'keep-card');
  const kept = () => {
    keep.textContent = 'In der Tasche';
    keep.disabled = true;
  };
  if (createStore().has(text)) kept();
  card.append(keep);
  return card;
}

// The sentences that wait for tomorrow, each a card. (A child has no pocket.)
export const waitingCards = (cards, group) => (cards.length ? [
  make('p', { className: 'small', textContent: 'Morgen zum Wiederholen:' }),
  make('div', { className: 'word-cards' }, ...cards.map((each) => phraseCard(each, group !== 'kid'))),
] : []);

/**
 * host: { group(), open(mode), say(text, speed), canSpeak(), play(scene),
 * repeat(), dueCards(), leave(), path(), subject(), choose(subject) }
 */
export function createCourse(app, host) {
  const { memory, messages, bar } = app;
  const lessons = () => memory.lessons();
  bar.addEventListener('click', (event) => {
    if (event.detail > 1) event.stopImmediatePropagation();
  }, true);

  // The big buttons under a screen. „Fertig“ is always among them, and never
  // smaller than the one that goes on.
  function steps(...buttons) {
    bar.classList.add('steps');
    bar.replaceChildren(...buttons);
    bar.hidden = false;
    app.update(); // what may be typed depends on the screen
  }
  const step = (label, onClick, primary = false) => button(label, onClick, primary ? 'step primary' : 'step');
  const done = (primary = false) => step('Fertig', host.leave, primary);
  // After a unit: back to the path, or done. After a round of tapping, speaking
  // in the scene comes first. With the hint to stop, „Fertig“ comes first and
  // large.
  function ending(rest, scene = null) {
    const speak = scene ? [step('Jetzt in der Szene sprechen', () => host.play(scene), !rest)] : [];
    if (!rest) return steps(...speak, step('Zum Lernpfad', host.path, !scene), done());
    const large = done(true);
    large.classList.add('large');
    steps(large, ...speak, step('Zum Lernpfad', host.path));
  }

  // A screen that is read from its top.
  function sheet(...children) {
    const element = make('div', { className: 'lesson-card' }, ...children);
    messages.append(element);
    return element;
  }
  function top() {
    const up = () => {
      messages.dispatchEvent(new Event('pointerdown')); // ends a scroll on its way
      messages.scrollTop = 0;
    };
    up();
    app.update();
    // Once more when the buttons below have their height: a screen that was
    // short enough until then would else be kept at its end.
    requestAnimationFrame(() => requestAnimationFrame(up));
  }

  // ------------------------------------------------------- the end of a unit

  // Notes the finished unit; { points, rest, sentence }.
  function reward(unit, sentence) {
    const now = new Date();
    const { log, points } = finishUnit(lessons().log, unit, now);
    memory.setLessons({ log });
    return { points, sentence, rest: enoughToday(log, host.group(), now) };
  }

  const praise = ({ points, sentence, rest }) => [
    make('p', { className: 'done-line' }, make('i', { ariaHidden: 'true' }), make('b', { textContent: sentence })),
    ...(points ? [make('p', { className: 'small points', textContent: `+${points} Punkte` })] : []),
    ...(rest ? [make('p', { className: 'rest', textContent: 'Genug für heute.' })] : []),
  ];

  // --------------------------------------------------------------- the path

  // A way that winds downwards: three round stops for every scene.
  const WAVE = [0, 44, 66, 44, 0, -44, -66, -44];
  const ROW = 88;
  const STOPS = {
    look: { name: 'Ansehen', icon: 'M12 6.500c-2-1.500-5-1.800-8-1v13c3-.800 6-.500 8 1 2-1.500 5-1.800 8-1v-13c-3-.800-6-.500-8 1zM12 6.500v13' },
    practise: { name: 'Üben', icon: 'M9.500 5.500a2 2 0 0 1 4 0V7H18v4.500h-1.500a2 2 0 0 0 0 4H18V20h-4.500v-1.500a2 2 0 0 0-4 0V20H5v-4.500h1.500a2 2 0 0 0 0-4H5V7h4.500z' },
    scene: { name: 'Szene', icon: 'M4 7a2.500 2.500 0 0 1 2.500-2.500h11A2.500 2.500 0 0 1 20 7v7a2.500 2.500 0 0 1-2.500 2.500H11L6 20v-3.700A2.500 2.500 0 0 1 4 14z' },
    review: { name: 'Wiederholen', icon: 'M5 12a7 7 0 0 1 12-4.900L19 9M19 4v5h-5M19 12a7 7 0 0 1-12 4.900L5 15M5 20v-5h5' },
  };
  const FILL = { empty: 'neu', half: 'geübt', full: 'ausprobiert' };
  // Every scene has its own warm colours: from and to, deep enough for white
  // writing, and a bright one for its way and its sparks.
  const TINTS = {
    warm: ['#b0480a', '#c02758', '#ff9a3d'], cheerful: ['#8c5000', '#a93c18', '#ffc24d'],
    calm: ['#bd2d60', '#8a2f9a', '#ff6fa3'], witty: ['#9c2f9e', '#6434c9', '#cf85ff'], brave: ['#b02a30', '#7c2262', '#ff7361'],
  };
  // Three scenes to a colour, one of them on every level.
  const SCENE_TINT = {
    cafe: 'warm', hotel: 'warm', interview: 'warm',
    neighbour: 'cheerful', plans: 'cheerful', noise: 'cheerful',
    bus: 'calm', doctor: 'calm', train: 'calm',
    clothes: 'witty', weekend: 'witty', films: 'witty',
    way: 'brave', return: 'brave', flat: 'brave',
  };
  const tintOf = (scene) => SCENE_TINT[scene] ?? 'warm';
  const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
  // What the path looked like last time: only a real change is shown to happen.
  const drawnFills = new Map();
  let drawnCurrent = null;

  const drawing = (className, box, inner) => {
    const element = make('span', { className, ariaHidden: 'true' });
    element.innerHTML = `<svg viewBox="${box}">${inner}</svg>`;
    return element;
  };

  // The piece of the way through one row: from the row above to the one below.
  function trail(before, here, after) {
    const half = ROW / 2;
    const slope = ((after ?? here) - (before ?? here)) / 2;
    const parts = [];
    if (before !== null) {
      const start = (before + here) / 2;
      parts.push(['up', `M${start} 0C${start + (here - before) / 6} ${half / 3} ${here - slope / 6} ${half * 2 / 3} ${here} ${half}`]);
    }
    if (after !== null) {
      const end = (here + after) / 2;
      parts.push(['down', `M${here} ${half}C${here + slope / 6} ${half * 4 / 3} ${end - (after - here) / 6} ${half * 5 / 3} ${end} ${ROW}`]);
    }
    return drawing('trail', `0 0 1 ${ROW}`, parts.map(([which, d]) => `<path class="${which}" d="${d}"/>`).join(''));
  }

  // Keeps what was tapped or jumped to in view, below the head of the path.
  function scrollBy(distance) {
    if (distance) messages.scrollBy({ top: distance, behavior: calm() ? 'auto' : 'smooth' });
  }
  const room = () => {
    const view = messages.getBoundingClientRect();
    return { top: view.top + 14, bottom: view.bottom - 10 }; // (inside the faded edges)
  };

  // The head of the path stands above the list, so that nothing passes under it.
  let head = null;
  function dropHead() {
    head?.remove();
    head = null;
  }
  function setHead(element) {
    dropHead();
    head = element;
    messages.before(head);
    // Rows that are wider than the phone are wiped; what is chosen is in sight.
    for (const row of head.querySelectorAll('.subjects, .years')) {
      const on = row.querySelector('[aria-pressed="true"]');
      if (on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
    }
  }
  // What is learned: the two subjects, and beside them what belongs to one.
  function titleRow(...beside) {
    const subjects = host.subjects().map(([id, name]) => {
      const each = button(name, () => { if (host.subject() !== id) host.choose(id); });
      each.setAttribute('aria-pressed', String(host.subject() === id));
      return each;
    });
    return make('div', { className: 'way-title' },
      make('h3', { className: 'unseen', textContent: 'Dein Lernpfad' }),
      make('div', { className: 'subjects', ariaLabel: 'Fach', role: 'group' }, ...subjects),
      ...beside);
  }

  // Shows on the buttons which level is at the top of the list.
  function markLevel() {
    const buttons = head?.querySelectorAll('.jump button');
    if (!buttons?.length) return;
    const legs = [...messages.querySelectorAll('.leg')];
    const from = room().top + 40;
    const at = legs.filter((leg) => leg.getBoundingClientRect().top <= from).at(-1) ?? legs[0];
    for (const each of buttons) each.setAttribute('aria-pressed', String(each.textContent === at?.dataset.level));
  }
  messages.addEventListener('scroll', markLevel, { passive: true });

  // Opens what a stop offers, right below it; a second tap closes it.
  function offer(row, node, { title, text, buttons }) {
    const open = node.getAttribute('aria-expanded') === 'true';
    messages.querySelector('.offer')?.remove();
    for (const each of messages.querySelectorAll('.node[aria-expanded="true"]')) each.setAttribute('aria-expanded', 'false');
    if (open) return;
    node.setAttribute('aria-expanded', 'true');
    const panel = make('li', { className: 'offer' }, make('div', { className: 'lesson-card' },
      make('h4', { textContent: title }), make('p', { textContent: text }), make('div', { className: 'pair' }, ...buttons)));
    row.after(panel);
    // All of it, even if the stop it belongs to then slips under the head.
    const { top, bottom } = room();
    const box = panel.getBoundingClientRect();
    if (box.bottom > bottom) scrollBy(Math.min(box.bottom - bottom, box.top - top));
  }

  function stop(kind, { fill = 'empty', current = false, note, label, scene = '' }, content) {
    const { name, icon } = STOPS[kind];
    const circle = drawing('circle', '0 0 24 24', `<path d="${icon}"/>`);
    circle.append(drawing('ring', '0 0 72 72',
      '<circle class="track" cx="36" cy="36" r="33"/><circle class="arc" cx="36" cy="36" r="33" pathLength="100" transform="rotate(-90 36 36)"/>'));
    const caption = make('span', { className: 'caption' },
      ...(current ? [make('em', { textContent: 'Als Nächstes' })] : []),
      make('b', { textContent: name }),
      ...(note ? [make('small', { textContent: note })] : []));
    const node = button('', () => offer(row, node, content()), 'node');
    node.append(circle, caption);
    node.dataset.fill = fill;
    node.setAttribute('aria-label', label);
    node.setAttribute('aria-expanded', 'false');
    const row = make('li', { className: current ? 'stop current' : 'stop' }, node);
    row.dataset.step = kind;
    if (scene) row.dataset.scene = scene;
    return row;
  }

  // The three stops of a scene.
  function sceneStop(scene, step, current) {
    const own = station(lessons(), scene.id);
    const fill = ring(own, step);
    const state = FILL[fill];
    const choice = (label, run, primary) => button(label, run, primary ? 'choice primary' : 'choice');
    const texts = {
      look: `Die ${scene.phrases.length} Sätze auf Englisch und Deutsch, dann gleich üben.`,
      practise: 'Ordne die Sätze zu und bau sie durch Antippen.',
      scene: scene.goal,
    };
    return stop(step, {
      fill,
      current,
      scene: scene.id,
      note: fill === 'empty' ? '' : state,
      label: `${STOPS[step].name}: ${scene.title}, ${state}${current ? ', als Nächstes' : ''}`,
    }, () => ({
      title: `${scene.title} · ${STOPS[step].name}`,
      text: texts[step],
      buttons: [
        choice('Üben', () => round(scene, step === 'practise'), step !== 'scene'),
        choice('Szene spielen', () => host.play(scene), step === 'scene'),
      ],
    }));
  }

  // Waiting sentences have a stop of their own, before the current one.
  function reviewStop(count) {
    const many = count === 1 ? '1 Satz' : `${count} Sätze`;
    return stop('review', { note: many, label: `Wiederholen: ${many}` }, () => ({
      title: `${many} wiederholen`,
      text: 'Sag sie aus dem Kopf auf Englisch.',
      buttons: [button('Wiederholen', () => host.repeat(), 'choice primary')],
    }));
  }

  // The goal of a scene and how far it is.
  function sign(scene) {
    const own = station(lessons(), scene.id);
    const used = scene.phrases.filter(({ en }) => own.used.includes(en));
    // How it came about is said too: tapping is not yet speaking.
    const state = [own.practised && 'geübt (angetippt)', own.tried && 'in der Szene ausprobiert'].filter(Boolean).join(', ') || 'neu';
    const aided = scene.phrases.filter(({ en }) => own.aided.includes(en) && !own.used.includes(en));
    const quoted = (list) => list.map(({ en }) => `„${en}“`).join(' ');
    return make('div', { className: 'goal' },
      make('p', { textContent: `${scene.level} · ${scene.title} · ${state}` }),
      make('h4', { textContent: goalOf(scene.id) }),
      ...(used.length ? [make('p', { textContent: `Selbst benutzt: ${quoted(used)}` })] : []),
      ...(aided.length ? [make('p', { textContent: `Mit Hilfe: ${quoted(aided)}` })] : []));
  }

  function path() {
    host.open('path');
    const group = host.group();
    const next = nextStation(lessons(), group);
    const now = currentStep(station(lessons(), next.id));
    const rest = enoughToday(lessons().log, group, new Date());
    const due = host.dueCards().length;
    const lines = standing(lessons().log, group, new Date());
    const levels = levelsFor(group);

    const jump = (level) => button(level, () => {
      const first = messages.querySelector(`.leg[data-level="${level}"]`);
      scrollBy(first.getBoundingClientRect().top - room().top);
    });
    setHead(make('div', { className: 'way-head' },
      titleRow(...(levels.length > 1 ? [make('div', { className: 'jump', ariaLabel: 'Zu einem Niveau springen', role: 'group' }, ...levels.map(jump))] : [])),
      ...(host.picker?.() ?? []),
      ...(rest ? [make('p', { className: 'rest', textContent: 'Genug für heute.' })] : [])));
    // The standing scrolls with the way, so that the head stays small.
    if (lines.length) {
      messages.append(make('div', { className: 'way-more' },
        make('p', { className: 'standing' }, ...lines.map((textContent) => make('span', { textContent })))));
    }

    let place = 0; // along the winding, over the whole way
    let current = null;
    for (const scene of scenesFor(group)) {
      const stops = STEPS.map((step) => {
        const here = scene === next && step === now;
        const element = sceneStop(scene, step, here);
        if (here) current = element;
        return element;
      });
      if (due && scene === next) stops.splice(STEPS.indexOf(now), 0, reviewStop(due));
      const at = stops.map(() => WAVE[place++ % WAVE.length]);
      stops.forEach((element, i) => {
        element.style.setProperty('--x', `${at[i]}px`);
        element.classList.toggle('left', at[i] > 0); // the words go where there is room
        element.prepend(trail(at[i - 1] ?? null, at[i], at[i + 1] ?? null));
      });
      // Drawn whole is only what was really practised or tried; the rest of the
      // way, wherever one goes on, stays dots of light.
      const walked = stops.map((element, i) => {
        const fill = (element.dataset.step === 'review' ? stops[i - 1] : element)?.querySelector('.node').dataset.fill;
        return Boolean(fill) && fill !== 'empty';
      });
      const reached = (i) => walked[i] || stops[i] === current;
      stops.forEach((element, i) => {
        element.querySelector('.trail .up')?.classList.toggle('walked', walked[i - 1] && reached(i));
        element.querySelector('.trail .down')?.classList.toggle('walked', walked[i] && reached(i + 1));
      });
      const leg = make('section', { className: 'leg', ariaLabel: scene.title }, sign(scene), make('ol', {}, ...stops));
      const [from, to, glow] = TINTS[tintOf(scene.id)];
      for (const [name, value] of [['--a', from], ['--b', to], ['--glow', glow]]) leg.style.setProperty(name, value);
      Object.assign(leg.dataset, { scene: scene.id, level: scene.level, state: stationLabel(station(lessons(), scene.id)) });
      messages.append(leg);
    }
    messages.append(make('p', { className: 'way-end', textContent: 'Hier endet der Weg.' }));
    steps(done(rest));
    top();
    markLevel();
    showChange(current, rest);

    // Down to where one goes on, if that is not in view anyway. (Once the
    // height of the buttons is known to the list.)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!current.isConnected) return;
      const { top: from, bottom } = room();
      const first = due ? current.previousElementSibling : current;
      if (current.getBoundingClientRect().bottom <= bottom) return;
      const leg = current.closest('.leg').getBoundingClientRect().top;
      const fits = current.getBoundingClientRect().bottom - leg <= bottom - from;
      scrollBy(fits ? leg - from : first.getBoundingClientRect().top - from);
    }));
  }

  // What is new since the path was last shown happens once: a ring fills, and a
  // line of light runs on to where one goes on (not after enough for today).
  function showChange(current, rest) {
    const still = calm();
    let filling = false;
    for (const node of messages.querySelectorAll('.stop[data-scene] .node')) {
      const row = node.parentElement;
      const key = `${row.dataset.scene}:${row.dataset.step}`;
      const before = drawnFills.get(key);
      drawnFills.set(key, node.dataset.fill);
      if (still || !before || before === node.dataset.fill) continue;
      filling = true;
      const timing = { duration: 550, delay: 200, easing: EASE, fill: 'backwards' };
      if (node.dataset.fill === 'half') node.querySelector('.arc').animate([{ strokeDasharray: '0 100' }, { strokeDasharray: '50 50' }], timing);
      else node.querySelector('.circle').animate([{ transform: 'scale(0.7)' }, { transform: 'scale(1)' }], timing);
    }
    const at = `${current.dataset.scene}:${current.dataset.step}`;
    const moved = drawnCurrent !== null && drawnCurrent !== at;
    drawnCurrent = at;
    if (still || rest || !moved) return;
    // A child sees one thing move at a time: first the ring, then the line.
    const wait = filling && host.group() === 'kid' ? 750 : 0;
    const pieces = [current.previousElementSibling?.querySelector('.trail .down'), current.querySelector('.trail .up')].filter(Boolean);
    pieces.forEach((piece, i) => {
      const light = piece.cloneNode();
      light.setAttribute('class', 'run');
      piece.parentElement.append(light);
      const length = light.getTotalLength();
      light.style.strokeDasharray = length;
      light.animate([{ strokeDashoffset: length }, { strokeDashoffset: 0 }], { duration: 170, delay: wait + i * 170, fill: 'both' })
        .finished.then(() => setTimeout(() => light.remove(), 200), () => light.remove());
    });
    current.querySelector('.circle').animate([{ transform: 'scale(0.82)' }, { transform: 'scale(1)' }], { duration: 220, delay: wait + pieces.length * 170, easing: EASE, fill: 'backwards' });
  }

  // A word flies from where it was to where it is now.
  function fly(element, from) {
    if (calm() || !element) return;
    const to = element.getBoundingClientRect();
    element.animate([{ translate: `${from.left - to.left}px ${from.top - to.top}px` }, { translate: '0 0' }], { duration: 190, easing: EASE });
  }

  // A few points of light in the scene's colours when a round is done. Always
  // the same ones: there is nothing rare to wait for.
  // Not for a child, who sees one thing move at a time, and not once it is
  // enough for today.
  function sparks(card, tint, rest) {
    if (calm() || rest || host.group() === 'kid') return;
    const colours = [TINTS[tint][2], TINTS[tint][1]];
    const burst = make('div', { className: 'sparks', ariaHidden: 'true' });
    card.append(burst);
    const flights = Array.from({ length: 12 }, (_, i) => {
      const spark = make('i');
      spark.style.background = colours[i % 2];
      spark.style.boxShadow = `0 0 10px 3px ${colours[i % 2]}99`;
      burst.append(spark);
      const turn = (i / 12) * Math.PI * 2;
      const far = i % 2 ? 76 : 116;
      const to = `${Math.round(Math.cos(turn) * far)}px ${Math.round(Math.sin(turn) * far * 0.7)}px`;
      return spark.animate([
        { translate: '0 0', scale: 0.4, opacity: 0 },
        { opacity: 1, offset: 0.15 },
        { opacity: 1, offset: 0.6 },
        { translate: to, scale: 1, opacity: 0 },
      ], { duration: 850, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'both' }).finished;
    });
    Promise.all(flights).then(() => burst.remove(), () => burst.remove());
  }

  // --------------------------------------------------- one exercise round

  // short: the sentences were seen before, so it starts with the tasks
  function round(scene, short = false) {
    host.open('round');
    const skip = short && station(lessons(), scene.id).seen;
    const queue = exercises(scene, host.group()).filter((task) => !(skip && task.type === 'look'));
    const wrong = new Set(); // sentences that did not come out right
    let at = 0;
    // The bar is as long as the round was planned: what comes back waits at the
    // end, on the dot, and never makes it longer.
    const planned = queue.length;
    const progress = () => make('div', { className: 'progress', ariaHidden: 'true' },
      ...Array.from({ length: planned }, (_, i) => make('i', { className: i < at ? (i === at - 1 ? 'on fresh' : 'on') : i === at ? 'now' : '' })),
      make('b', { className: at >= planned ? 'now' : '' }));

    const onward = () => {
      at += 1;
      if (at < queue.length) show();
      else finished(scene, wrong);
    };
    // The buttons under a task: „Weiter“ (or „Prüfen“) and „Fertig“.
    const under = (label, run, ready = true) => {
      const main = step(label, run, true);
      main.disabled = !ready;
      steps(main, done());
      return main;
    };
    // A task that went wrong comes back once, at the end.
    const again = (task) => {
      if (!task.retry && !queue.some((each) => each.of === task)) queue.push({ ...task, retry: true, of: task });
    };
    const feedback = () => make('p', { className: 'feedback', role: 'status' });
    const missed = (said) => `Noch nicht ganz. So heißt es: ${said}`;

    const TASKS = {
      look({ phrases }) {
        memory.setLessons({ stations: mark(lessons(), scene.id, { seen: true }) });
        // With the English voice a tap reads the sentence; without, it stands there.
        const rows = phrases.map(({ en, de }) => {
          const row = host.canSpeak() ? button('', () => host.say(en, 0.85), 'phrase') : make('div', { className: 'phrase' });
          row.append(make('b', { textContent: en, lang: 'en' }), make('span', { textContent: de }));
          return row;
        });
        under('Weiter', onward);
        return [make('h3', { textContent: 'Sieh dir die Sätze an' }), ...rows];
      },

      match(task) {
        const result = feedback();
        const next = under('Weiter', onward, false);
        let picked = null;
        let open = task.pairs.length;
        const tiles = new Map(); // pair → its two tiles
        let hinted = null; // the partner that would have been right
        const column = (list, side, lang) => make('div', { className: `column ${side}` }, ...list.map((pair) => {
          const element = button(pair[side], () => {
            hinted?.classList.remove('hint');
            hinted = null;
            if (picked?.element === element) { // once more: let go
              element.setAttribute('aria-pressed', 'false');
              picked = null;
              return;
            }
            if (!picked || picked.side === side) {
              picked?.element.setAttribute('aria-pressed', 'false');
              picked = { pair, side, element };
              element.setAttribute('aria-pressed', 'true');
              result.textContent = '';
              return;
            }
            const first = picked;
            picked = null;
            first.element.setAttribute('aria-pressed', 'false');
            if (first.pair !== pair) {
              wrong.add(first.pair.en);
              again(task);
              result.textContent = missed(`„${first.pair.en}“ – „${first.pair.de}“`);
              hinted = tiles.get(first.pair)[first.side === 'en' ? 'de' : 'en'];
              hinted.classList.add('hint');
              app.answered?.(false);
              app.glide();
              return;
            }
            for (const each of [first.element, element]) {
              each.disabled = true;
              each.classList.add('matched');
            }
            result.textContent = '';
            open -= 1;
            if (!open) {
              next.disabled = false;
              app.answered?.(true);
            }
          }, 'tile');
          tiles.set(pair, { ...tiles.get(pair), [side]: element });
          element.lang = lang;
          element.setAttribute('aria-pressed', 'false');
          return element;
        }));
        return [
          make('h3', { textContent: 'Was passt zusammen?' }),
          make('div', { className: 'columns' }, column(task.english, 'en', 'en'), column(task.german, 'de', 'de')),
          result,
        ];
      },

      build(task) {
        const chosen = []; // buttons of the bank, in the order tapped
        const answer = make('div', { className: 'answer', ariaLabel: 'Dein Satz' });
        const result = feedback();
        let checked = false;
        const check = under('Prüfen', () => {
          checked = true;
          const right = rightOrder(task.en, chosen.map((each) => each.textContent));
          for (const each of [...answer.children, ...bank.children]) each.disabled = true;
          if (right) {
            // The words fill up one after the other.
            answer.classList.add('right');
            [...answer.children].forEach((each, i) => each.style.setProperty('--n', i));
            result.textContent = 'Richtig.';
          } else {
            wrong.add(task.en);
            again(task);
            result.textContent = missed(`„${task.en}“`);
          }
          under('Weiter', onward);
          app.answered?.(right);
          app.glide();
          if (right) host.say(task.en, 0.85);
        }, false);
        const draw = () => {
          answer.replaceChildren(...chosen.map((source) => button(source.textContent, (event) => {
            if (checked) return;
            const from = event.currentTarget.getBoundingClientRect();
            chosen.splice(chosen.indexOf(source), 1);
            source.disabled = false;
            source.classList.remove('used');
            draw();
            fly(source, from);
          }, 'tile')));
          check.disabled = !chosen.length;
        };
        const bank = make('div', { className: 'bank', lang: 'en' }, ...task.tiles.map((word) => {
          const element = button(word, () => {
            const from = element.getBoundingClientRect();
            element.disabled = true;
            element.classList.add('used');
            chosen.push(element);
            draw();
            fly(answer.lastElementChild, from);
          }, 'tile');
          return element;
        }));
        answer.lang = 'en';
        return [
          make('p', { textContent: 'Sag es auf Englisch:' }),
          make('h3', { textContent: task.de }),
          answer, bank, result,
        ];
      },
    };

    function show() {
      const task = queue[at];
      app.clear();
      const content = TASKS[task.type](task);
      sheet(progress(), make('p', { className: 'small', textContent: task.retry ? `${scene.title} · noch einmal` : `${scene.title} · Aufgabe ${at + 1} von ${planned}` }), ...content)
        .classList.add('task', `task-${task.type}`);
      top();
    }
    show();
  }

  function finished(scene, wrong) {
    const now = new Date();
    const cards = roundCards(scene, wrong, lessons().cards);
    memory.setLessons({ cards: addCards(lessons().cards, cards, now), stations: mark(lessons(), scene.id, { practised: true }) });
    const result = reward({ kind: 'round', scene: scene.id }, doneSentence('round', scene));
    host.open('after');
    const card = sheet(
      make('h3', { textContent: 'Geschafft' }),
      ...praise(result),
      ...waitingCards(cards, host.group()),
    );
    ending(result.rest, scene);
    top();
    sparks(card, tintOf(scene.id), result.rest);
    app.celebrate?.(result.sentence);
  }

  return { path, round, reward, praise, steps, step, done, ending, dropHead, setHead, titleRow, sheet, top, sparks };
}
