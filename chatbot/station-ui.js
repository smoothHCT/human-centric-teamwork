// The screens of a subject made of stations (physics, maths): a little gallery,
// and for each station picture, guess, experiment at home, explanation, a few
// tasks and „in your own words“. The texts are in the subject; nothing here
// asks the model.

import { addCards, dueCards, review } from './learn.js';
import { faceOf } from './faces.js';
import { FIGURES } from './figures.js';
import { enoughToday, shuffled, standing } from './course.js';
import { button, make } from './course-ui.js';
import { inCrisis } from './reply.js';
import { cardsOf, markStation, nextStationOf, progress, recallCard, ringOf, stateOf, stationsFor } from './subject.js';

/** host: { group(), open(mode), leave(), danger(text) } */
export function createStations(app, host, course, subject) {
  const { memory, messages } = app;
  const lessons = () => memory.lessons();
  const keep = (change) => memory.setLessons({ [subject.id]: { ...lessons()[subject.id], ...change } });
  const cards = () => cardsOf(lessons(), subject);
  const mark = (station, what) => keep(markStation(lessons(), subject, station.id, what));

  const painting = (station, className = '') => {
    const image = make('img', { src: station.image, alt: station.alt, className, decoding: 'async' });
    image.dataset.station = station.id;
    return image;
  };
  // One of several: tapped is chosen, and only one at a time.
  function choices(options, chosen, lang = '') {
    const tiles = options.map((text, at) => {
      const tile = button(text, () => {
        for (const each of tiles) each.setAttribute('aria-pressed', String(each === tile));
        chosen(at);
      }, 'tile');
      tile.setAttribute('aria-pressed', 'false');
      if (lang) tile.lang = lang;
      return tile;
    });
    return make('div', { className: 'options' }, ...tiles);
  }

  // ------------------------------------------------------------ the stations

  function path() {
    host.open('path');
    const group = host.group();
    const now = new Date();
    const stations = stationsFor(subject, group);
    const next = nextStationOf(lessons(), subject, group);
    const rest = enoughToday(lessons().log, group, now);
    const due = dueCards(cards(), now);
    const lines = standing(lessons().log, group, now);
    course.setHead(make('div', { className: 'way-head' },
      course.titleRow(),
      ...(lines.length ? [make('p', { className: 'standing' }, ...lines.map((textContent) => make('span', { textContent })))] : []),
      ...(rest ? [make('p', { className: 'rest', textContent: 'Genug für heute.' })] : [])));

    messages.append(make('p', { className: 'chapter', textContent: `Kapitel 1: ${subject.chapter}` }));
    if (due.length) {
      const many = due.length === 1 ? '1 Frage' : `${due.length} Fragen`;
      messages.append(button(`${many} von früher wiederholen`, () => recall(due), 'recall'));
    }
    stations.forEach((station, at) => {
      const own = progress(lessons(), subject, station.id);
      const current = station.id === next.id && !own.done;
      const card = button('', () => open(station), current ? 'station current' : 'station');
      card.dataset.station = station.id;
      card.dataset.fill = ringOf(own);
      card.append(
        painting(station),
        ...(current ? [make('em', { textContent: 'Als Nächstes' })] : []),
        make('span', { className: 'words' },
          make('b', { textContent: station.title }),
          make('span', {}, faceOf(station.friend), make('span', { textContent: `Station ${at + 1} mit ${FIGURES[station.friend].name}, ${stateOf(own)}` }))),
        make('i', { ariaHidden: 'true' }));
      messages.append(card);
    });
    messages.append(make('p', { className: 'way-end', textContent: 'Hier endet der Weg.' }));
    course.steps(course.done(rest));
    course.top();
    // Down to where one goes on, if that is not in view. (Once the height of
    // the buttons is known to the list.)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const current = messages.querySelector('.station.current');
      if (!current) return;
      const below = current.getBoundingClientRect().bottom - (messages.getBoundingClientRect().bottom - 14);
      if (below > 0) messages.scrollTop += below;
    }));
  }

  // ------------------------------------------------------------- one station

  function open(station) {
    const queue = [
      { show: look }, { show: guess }, { show: tryIt }, { show: observe }, { show: explain },
      ...station.tasks.map((task) => ({ show: ask, task })),
      { show: inOwnWords },
    ];
    // What happened so far: the guess, whether it was tried, what was seen.
    const run = { station, queue, planned: queue.length, at: 0, guess: null, tried: false, seen: [] };
    show(run);
  }

  function show(run) {
    const screen = run.queue[run.at];
    host.open(screen.show === look ? 'picture' : 'round');
    app.figure?.(run.station.friend); // who explores with you
    screen.show(run, screen);
    course.top();
  }

  function onward(run, skip = 0) {
    run.at += 1 + skip;
    if (run.at < run.queue.length) show(run);
    else finish(run);
  }

  // The card of one screen, with how far the station is.
  function sheet(run, kind, ...content) {
    const progressBar = make('div', { className: 'progress', ariaHidden: 'true' },
      ...Array.from({ length: run.planned }, (_, i) => make('i', { className: i < run.at ? 'on' : i === run.at ? 'now' : '' })),
      make('b', { className: run.at >= run.planned ? 'now' : '' }));
    const card = course.sheet(progressBar, ...content);
    card.classList.add('task', 'physics', `physics-${kind}`);
    return card;
  }

  // The buttons under a screen: on, and „Fertig“.
  function under(label, go, ready = true) {
    const main = course.step(label, go, true);
    main.disabled = !ready;
    course.steps(main, course.done());
    return main;
  }

  function look(run) {
    const { station } = run;
    sheet(run, 'look',
      painting(station, 'painting'),
      make('p', { className: 'small', textContent: station.caption }),
      make('p', { textContent: 'Schau einen Moment. Was passiert hier?' }));
    under('Weiter', () => onward(run));
  }

  function guess(run) {
    const { station } = run;
    const next = under('Weiter', () => onward(run), false);
    sheet(run, 'guess',
      painting(station, 'strip'),
      make('h3', { textContent: station.question }),
      make('p', { className: 'small', textContent: subject.guess }),
      choices(station.guesses, (at) => {
        run.guess = station.guesses[at];
        next.disabled = false;
      }));
  }

  function tryIt(run) {
    const { station } = run;
    sheet(run, 'try',
      make('h3', { textContent: 'Probier es aus' }),
      ...station.experiment.map(({ text }) => make('p', { textContent: text })),
      make('p', { className: 'safety', textContent: `Achtung: ${station.safety}` }),
      // Without trying, the result is told instead, and nothing is asked about it.
      button('Geht gerade nicht', () => { run.tried = false; onward(run, 1); }, 'link'));
    under('Ausprobiert', () => { run.tried = true; onward(run); });
  }

  function observe(run) {
    const { station } = run;
    run.seen = [];
    const next = under('Weiter', () => {
      mark(station, { tried: true });
      onward(run);
    }, false);
    const groups = station.observe.map((group, at) => choices(group.options, (chosen) => {
      run.seen[at] = chosen;
      next.disabled = station.observe.some((_, i) => run.seen[i] === undefined);
    }));
    sheet(run, 'observe', make('h3', { textContent: 'Was hast du gesehen?' }), ...groups);
  }

  function explain(run) {
    const { station } = run;
    // Seen something else? That happens; the usual result is said, kindly.
    const other = run.tried ? station.observe.filter((group, i) => group.usual !== undefined && run.seen[i] === 1) : [];
    sheet(run, 'explain',
      make('p', { className: 'small', textContent: `Du hattest ${subject.guessed}: „${run.guess}“` }),
      make('p', {}, 'Am besten passt: ', make('b', { textContent: station.answer })),
      ...(run.tried ? [] : [make('p', { textContent: station.skipped })]),
      ...other.map((group) => make('p', { textContent: subject.other(group.options[group.usual]) })),
      ...station.explain.map(({ text }) => make('p', { textContent: text })),
      ...(station.aside ? [make('div', { className: 'aside' }, make('h4', { textContent: station.aside.title }), make('p', { textContent: station.aside.text }))] : []));
    under('Weiter', () => onward(run));
  }

  // A number is typed on keys of its own: no free text, no system keyboard.
  function keypad(check) {
    let value = '';
    const shown = make('output', { className: 'number', ariaLabel: 'Deine Zahl' });
    const draw = () => {
      shown.textContent = value;
      ok.disabled = !value;
    };
    const key = (label, run, className = 'tile') => button(label, () => { run(); draw(); }, className);
    const digit = (n) => key(String(n), () => { if (value.length < 7) value = String(Number(value + n)); });
    const ok = button('OK', () => {
      for (const each of pad.children) each.disabled = true;
      check(Number(value));
    }, 'tile ok');
    const pad = make('div', { className: 'keys' }, ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(digit),
      key('Löschen', () => { value = value.slice(0, -1); }, 'tile small'), digit(0), ok);
    draw();
    return [shown, pad];
  }

  function ask(run, { task, retry }) {
    const typed = task.number !== undefined;
    const right = typed ? task.number : task.options[0]; // written first, shown in any order
    const options = typed ? [] : shuffled(task.options);
    const result = make('p', { className: 'feedback', role: 'status' });
    const how = make('p', { className: 'how' });
    how.hidden = true;
    const next = under('Weiter', () => onward(run), false);
    const answered = (good) => {
      result.textContent = good ? 'Richtig.' : `Noch nicht ganz. Richtig ist: ${right.toLocaleString('de-DE')}`;
      if (task.how) {
        how.textContent = `So rechnet man: ${task.how}`;
        how.hidden = false;
      }
      // A task that went wrong comes back once, at the end of the tasks.
      if (!good && !retry) run.queue.splice(run.queue.length - 1, 0, { show: ask, task, retry: true });
      next.disabled = false;
      app.answered?.(good);
      app.glide();
    };
    const list = typed ? null : choices(options, (at) => {
      const good = options[at] === right;
      for (const [i, each] of [...list.children].entries()) {
        each.disabled = true;
        if (options[i] === right) each.classList.add(good ? 'matched' : 'hint');
      }
      answered(good);
    });
    sheet(run, 'ask',
      ...(retry ? [make('p', { className: 'small', textContent: 'Noch einmal' })] : []),
      make('h3', { textContent: task.q }),
      ...(typed ? keypad((value) => answered(value === right)) : [list]),
      result, how);
  }

  function inOwnWords(run) {
    const { station } = run;
    const child = host.group() === 'kid';
    const field = child ? null : make('textarea', { rows: 3, maxLength: 400, placeholder: 'Wenn du magst, schreib hier …', ariaLabel: 'In deinen Worten' });
    // Whoever writes that they are in danger gets help, not physics.
    const worried = () => Boolean(field) && inCrisis(field.value);
    field?.addEventListener('change', () => { if (worried()) host.danger(field.value); });
    const card = sheet(run, 'say',
      make('h3', { textContent: child ? 'Erzähl es jemandem in deinen Worten' : 'Erklär es in deinen Worten' }),
      make('p', { textContent: child ? 'Sag es laut, zum Beispiel jemandem zu Hause.' : 'Sag es laut oder schreib es auf.' }),
      ...(field ? [field, make('p', { className: 'small', textContent: 'Das wird nicht bewertet, nicht gespeichert und nirgendwohin geschickt.' })] : []));
    under(child ? 'So würde ich es sagen' : 'Vergleichen', () => {
      if (worried()) return host.danger(field.value);
      card.append(make('p', { className: 'model' }, make('span', { textContent: 'So würde ich es sagen:' }), make('b', { textContent: `„${station.say}“` })));
      under('Weiter', () => onward(run));
      app.glide();
    });
  }

  function finish(run) {
    const { station } = run;
    mark(station, { done: true });
    keep({ cards: addCards(cards(), [recallCard(station)], new Date()) });
    const result = course.reward({ kind: subject.id, scene: station.id }, `Du hast die Station „${station.name}“ geschafft.`);
    host.open('after');
    app.figure?.(station.friend);
    const card = course.sheet(
      make('h3', { textContent: 'Geschafft' }),
      ...course.praise(result),
      make('p', { className: 'small', textContent: 'Morgen frage ich dich kurz danach.' }));
    course.ending(result.rest);
    course.top();
    course.sparks(card, station.friend, result.rest);
    app.celebrate?.(result.sentence);
  }

  // ------------------------------------------------------- from earlier days

  function recall(waiting, rated = 0) {
    host.open('round');
    const [current, ...rest] = waiting;
    if (!current) {
      const result = course.reward({ kind: 'recall', scene: subject.id }, rated === 1 ? 'Du hast eine Frage wiederholt.' : `Du hast ${rated} Fragen wiederholt.`);
      host.open('after');
      course.sheet(...course.praise(result));
      course.ending(result.rest);
      course.top();
      app.celebrate?.(result.sentence);
      return;
    }
    // Knowing and not knowing yet both count.
    const rate = (knew) => {
      keep({ cards: review(cards(), current, knew, new Date()) });
      recall(rest, rated + 1);
    };
    const card = course.sheet(
      make('p', { textContent: 'Weißt du es noch?' }),
      make('h3', { textContent: current.de }));
    course.steps(course.step('Zeigen', () => {
      card.append(make('p', {}, make('b', { textContent: current.en })));
      course.steps(course.step('Wusste ich', () => rate(true), true), course.step('Noch nicht', () => rate(false)), course.done());
      app.glide();
    }, true), course.done());
    course.top();
  }

  return { path };
}
