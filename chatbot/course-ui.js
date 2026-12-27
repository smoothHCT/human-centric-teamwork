// The screens of the learning path: the path itself, one exercise round, and
// what stands at the end of a unit. The logic is in course.js. lesson.js owns
// the mode: every screen starts with its open().

import { addCards } from './learn.js';
import { faceOf } from './faces.js';
import { FIGURES, castOf } from './figures.js';
import {
  STEPS, currentStep, doneSentence, enoughToday, exercises, finishUnit, goalOf, levelsFor, mark, nextStation,
  ring, rightOrder, roundCards, scenesFor, standing, station, stationLabel,
} from './course.js';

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

/**
 * host: { group(), open(mode), say(text, speed), canSpeak(), play(scene),
 * repeat(), dueCards(), leave() }
 */
export function createCourse(app, host) {
  const { memory, messages, bar } = app;
  const lessons = () => memory.lessons();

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
    if (!rest) return steps(...speak, step('Zum Lernpfad', path, !scene), done());
    const large = done(true);
    large.classList.add('large');
    steps(large, ...speak, step('Zum Lernpfad', path));
  }

  // A screen that is read from its top.
  function sheet(...children) {
    const element = make('div', { className: 'lesson-card' }, ...children);
    messages.append(element);
    return element;
  }
  function top() {
    messages.dispatchEvent(new Event('pointerdown')); // ends a scroll on its way
    messages.scrollTop = 0;
    app.update();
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
    ...(points ? [make('p', { className: 'small', textContent: `+${points} Punkte` })] : []),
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

  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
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
      parts.push(`M${start} 0C${start + (here - before) / 6} ${half / 3} ${here - slope / 6} ${half * 2 / 3} ${here} ${half}`);
    }
    if (after !== null) {
      const end = (here + after) / 2;
      parts.push(`M${here} ${half}C${here + slope / 6} ${half * 4 / 3} ${end - (after - here) / 6} ${half * 5 / 3} ${end} ${ROW}`);
    }
    return drawing('trail', `0 0 1 ${ROW}`, `<path d="${parts.join('')}"/>`);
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
    const friend = castOf(scene.id); // who plays it
    return make('div', { className: 'goal' },
      make('p', { textContent: `${scene.level} · ${scene.title} · ${state}` }),
      make('h4', { textContent: goalOf(scene.id) }),
      make('p', { className: 'with' }, faceOf(friend), make('span', { textContent: `mit ${FIGURES[friend].name}` })),
      ...(used.length ? [make('p', { textContent: `Selbst benutzt: ${quoted(used)}` })] : []),
      ...(aided.length ? [make('p', { textContent: `Mit Hilfe: ${quoted(aided)}` })] : []));
  }

  // Who is with the learner, and the way to choose another friend.
  function friendRow() {
    const id = app.chosen?.() ?? 'warm';
    const row = button('', () => app.pickFriend?.(path), 'my-friend');
    row.append(faceOf(id), make('span', { textContent: `Mit dabei: ${FIGURES[id].name}` }), make('em', { textContent: 'Ändern' }));
    return row;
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
    head = make('div', { className: 'way-head' },
      make('div', { className: 'way-title' }, make('h3', { textContent: 'Dein Lernpfad' }),
        ...(levels.length > 1 ? [make('div', { className: 'jump', ariaLabel: 'Zu einem Niveau springen', role: 'group' }, ...levels.map(jump))] : [])),
      friendRow(),
      ...(lines.length ? [make('p', { className: 'standing' }, ...lines.map((textContent) => make('span', { textContent })))] : []),
      ...(rest ? [make('p', { className: 'rest', textContent: 'Genug für heute.' })] : []));
    messages.before(head);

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
      const leg = make('section', { className: 'leg', ariaLabel: scene.title }, sign(scene), make('ol', {}, ...stops));
      Object.assign(leg.dataset, { scene: scene.id, level: scene.level, state: stationLabel(station(lessons(), scene.id)) });
      messages.append(leg);
    }
    messages.append(make('p', { className: 'way-end', textContent: 'Hier endet der Weg.' }));
    steps(done(rest));
    top();
    markLevel();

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

  // --------------------------------------------------- one exercise round

  // short: the sentences were seen before, so it starts with the tasks
  function round(scene, short = false) {
    host.open('round');
    const skip = short && station(lessons(), scene.id).seen;
    const queue = exercises(scene, host.group()).filter((task) => !(skip && task.type === 'look'));
    const wrong = new Set(); // sentences that did not come out right
    let at = 0;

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
        const column = (list, side, lang) => make('div', { className: `column ${side}` }, ...list.map((pair) => {
          const element = button(pair[side], () => {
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
              app.react?.(false);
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
              app.react?.(true);
            }
          }, 'tile');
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
            result.textContent = 'Richtig.';
          } else {
            wrong.add(task.en);
            again(task);
            result.textContent = missed(`„${task.en}“`);
          }
          under('Weiter', onward);
          app.react?.(right);
          app.glide();
          if (right) host.say(task.en, 0.85);
        }, false);
        const draw = () => {
          answer.replaceChildren(...chosen.map((source) => button(source.textContent, () => {
            if (checked) return;
            chosen.splice(chosen.indexOf(source), 1);
            source.disabled = false;
            source.classList.remove('used');
            draw();
          }, 'tile')));
          check.disabled = !chosen.length;
        };
        const bank = make('div', { className: 'bank', lang: 'en' }, ...task.tiles.map((word) => {
          const element = button(word, () => {
            element.disabled = true;
            element.classList.add('used');
            chosen.push(element);
            draw();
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
      sheet(make('p', { className: 'small', textContent: `${scene.title} · Aufgabe ${at + 1} von ${queue.length}${task.retry ? ' · noch einmal' : ''}` }), ...content)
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
    sheet(
      make('h3', { textContent: 'Geschafft' }),
      ...praise(result),
      ...(cards.length ? [make('p', { className: 'small', textContent: `Morgen zum Wiederholen: ${cards.map((each) => each.en).join(' · ')}` })] : []),
    );
    ending(result.rest, scene);
    top();
    app.celebrate?.(result.sentence);
  }

  return { path, round, reward, praise, steps, step, done, ending, dropHead };
}
