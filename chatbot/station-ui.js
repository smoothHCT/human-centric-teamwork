// The screens of a subject made of stations (physics, maths): a little gallery,
// and for each station picture, guess, experiment at home, explanation, a few
// tasks and „in your own words“. The texts are in the subject; nothing here
// asks the model.

import { addCards, dueCards, review } from './learn.js';
import { faceOf } from './faces.js';
import { FIGURES } from './figures.js';
import { enoughToday, shuffled, standing } from './course.js';
import { button, make } from './course-ui.js';
import { graphicFor, guessView, trialView } from './sliders.js';
import { helpFor, reasons } from './help.js';
import { inCrisis } from './reply.js';
import { cardsOf, markStation, nextStationOf, progress, recallCard, ringOf, stateOf, stationsFor } from './subject.js';

/** host: { group(), open(mode), path(), leave(), danger(text) } */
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

  // ----------------------------------------------------------- school years

  // Year and Zweig are the pupil's, the same in every subject.
  // Some subjects are learned by year only: then one is always chosen.
  const byYear = () => !subject.stations.length && !subject.free;
  const schoolYear = () => {
    const years = subject.years ?? [];
    const mine = years.find((each) => each.year === lessons().year);
    if (mine || !byYear()) return mine ?? null;
    return years.find((each) => each.year > (lessons().year ?? 0)) ?? years.at(-1) ?? null;
  };
  const chapterOf = (station) => (subject.years ?? []).flatMap((year) => year.chapters).find((chapter) => chapter.stations.includes(station));

  // A chapter's picture, with where it comes from.
  function picture(chapter) {
    if (!chapter?.picture) return [];
    const { src, alt, caption } = chapter.picture;
    return [make('figure', { className: 'banner' },
      make('img', { src, alt, loading: 'lazy', decoding: 'async' }),
      make('figcaption', { textContent: caption }))];
  }
  const branchOf = () => (lessons().branch === 'II/III' ? 'II/III' : 'I');

  // Like A1, A2, B1: the school years, beside them what is not by year, and
  // from the year on where the Zweige learn different things, the Zweig.
  function picker() {
    const years = subject.years ?? [];
    if (!years.length) return [];
    const year = schoolYear();
    const row = (label, ...buttons) => make('div', { className: 'years', role: 'group', ariaLabel: label }, ...buttons);
    const pick = (label, pressed, change) => {
      const each = button(label, () => { memory.setLessons(change); host.path(); });
      each.setAttribute('aria-pressed', String(pressed));
      return each;
    };
    return [row('Klasse wählen', ...(byYear() ? [] : [pick(subject.free ?? 'Entdecken', !year, { year: 0 })]),
      ...years.map((each) => pick(String(each.year), each === year, { year: each.year })))];
  }

  // From the year on where the Zweige learn different things, the Zweig.
  function branches(year) {
    if (!year.chapters.some((each) => each.branch)) return [];
    return [make('div', { className: 'years', role: 'group', ariaLabel: 'Zweig wählen' }, ...['I', 'II/III'].map((each) => {
      const choice = button(`Zweig ${each}`, () => { memory.setLessons({ branch: each }); path(); });
      choice.setAttribute('aria-pressed', String(each === branchOf()));
      return choice;
    }))];
  }

  // ------------------------------------------------------------ the stations

  function path() {
    host.open('path');
    const group = host.group();
    const now = new Date();
    const years = subject.years ?? [];
    // Year and Zweig are the pupil's, the same in every subject.
    const year = schoolYear();
    const branch = branchOf();
    const chapters = year?.chapters.filter((each) => !each.branch || each.branch === branch) ?? [];
    const stations = year ? chapters.flatMap((chapter) => chapter.stations) : stationsFor(subject, group);
    const next = stations.find((each) => !progress(lessons(), subject, each.id).done) ?? stations.at(-1);
    const rest = enoughToday(lessons().log, group, now);
    const due = dueCards(cards(), now);
    const lines = standing(lessons().log, group, now);
    const state = [
      ...(lines.length ? [make('p', { className: 'standing' }, ...lines.map((textContent) => make('span', { textContent })))] : []),
      ...(rest ? [make('p', { className: 'rest', textContent: 'Genug für heute.' })] : [])];
    course.setHead(make('div', { className: 'way-head' }, course.titleRow(), ...picker(), ...(year ? [] : state)));
    // A school year has more buttons; Zweig and standing scroll with its list.
    if (year) messages.append(make('div', { className: 'way-more' }, ...branches(year), ...state));

    messages.append(make('p', { className: 'chapter', textContent: year ? `${year.year}. Klasse Realschule` : `Kapitel 1: ${subject.chapter}` }));
    if (due.length) {
      const many = due.length === 1 ? '1 Frage' : `${due.length} Fragen`;
      messages.append(button(`${many} von früher wiederholen`, () => recall(due), 'recall'));
    }
    const stationCard = (station, place) => {
      const own = progress(lessons(), subject, station.id);
      const current = station.id === next?.id && !own.done;
      const card = button('', () => open(station), current ? 'station current' : 'station');
      card.dataset.station = station.id;
      card.dataset.fill = station.image ? ringOf(own) : own.done ? 'full' : 'empty';
      if (!station.image) card.classList.add('plain');
      card.append(
        ...(station.image ? [painting(station)] : []),
        ...(current ? [make('em', { textContent: 'Als Nächstes' })] : []),
        make('span', { className: 'words' },
          make('b', { textContent: station.title }),
          make('span', {}, faceOf(station.friend), make('span', { textContent: `${place}${FIGURES[station.friend].name}, ${stateOf(own)}` }))),
        make('i', { ariaHidden: 'true' }));
      messages.append(card);
    };
    if (year) {
      for (const chapter of chapters) {
        messages.append(make('h4', { className: 'topic', textContent: chapter.title }), ...picture(chapter));
        for (const station of chapter.stations) stationCard(station, '');
      }
      if (!chapters.length) messages.append(make('p', { className: 'topic', textContent: `In Zweig ${branch} gibt es das Fach in der ${year.year}. Klasse noch nicht.` }));
    } else {
      stations.forEach((station, at) => stationCard(station, `Station ${at + 1} mit `));
    }
    messages.append(make('p', { className: 'way-end', textContent: year ? `Ende der ${year.year}. Klasse.` : 'Hier endet der Weg.' }));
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
    // A picture station explores; a school station explains, then practises.
    const before = station.image ? [look, guess, tryIt, observe, explain] : [learn, example];
    // A few school stations have something to try out before the tasks.
    const graphic = station.image ? null : graphicFor(station.id);
    const queue = [
      ...before.map((screen) => ({ show: screen })),
      ...(graphic ? [{ show: slide, graphic }] : []),
      ...station.tasks.map((task) => ({ show: ask, task })),
      { show: inOwnWords },
    ];
    // What happened so far: the guess, whether it was tried, what was seen.
    const run = { station, queue, planned: queue.length, at: 0, guess: null, tried: false, seen: [], answered: new Set() };
    show(run);
  }

  function show(run) {
    const screen = run.queue[run.at];
    // A school task with its own keys needs the room she takes otherwise.
    const tall = screen.show === look || (!run.station.image && screen.task?.number !== undefined)
      // Sliders and a picture need the room of the figure.
      || (screen.show === slide && screen.trying);
    host.open(tall ? 'picture' : 'round');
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

  function learn(run) {
    const { station } = run;
    sheet(run, 'explain',
      ...picture(chapterOf(station)),
      make('h3', { textContent: station.title }),
      make('p', { className: 'small', textContent: station.intro }),
      ...station.explain.map((textContent) => make('p', { textContent })));
    under('Weiter', () => onward(run));
  }

  // First the question alone, to think about; then the way to its answer.
  function example(run) {
    const { q, steps } = run.station.example;
    const card = sheet(run, 'example',
      make('h3', { textContent: 'Ein Beispiel' }),
      make('p', { textContent: q }));
    under('Lösung zeigen', () => {
      card.append(make('ol', { className: 'steps' }, ...steps.map((textContent) => make('li', { textContent }))));
      under('Jetzt du', () => onward(run));
      app.glide();
    });
  }

  // A number is typed on keys of its own: no free text, no system keyboard.
  // At school it may be below zero or have a comma.
  function keypad(check, { school, unit }) {
    let value = '';
    const shown = make('output', { className: 'number', ariaLabel: 'Deine Zahl' });
    const draw = () => {
      shown.textContent = value && unit ? `${value} ${unit}` : value;
      ok.disabled = !/\d$/.test(value);
    };
    const key = (label, run, className = 'tile') => button(label, () => { run(); draw(); }, className);
    const digit = (n) => key(String(n), () => {
      if (value.replace(/\D/g, '').length < 9) value = /^−?0$/.test(value) ? value.slice(0, -1) + n : value + n;
    });
    const erase = key('Löschen', () => { value = value.slice(0, -1); }, 'tile small');
    const ok = button('OK', () => {
      pad.hidden = true; // so that the question stays in view beside the answer
      check(Number(value.replace('−', '-').replace(',', '.')));
    }, school ? 'tile ok wide' : 'tile ok');
    const last = school
      ? [key('−', () => { value = value.startsWith('−') ? value.slice(1) : `−${value}`; }), digit(0),
        key(',', () => { if (!value.includes(',')) value = /\d$/.test(value) ? `${value},` : `${value}0,`; }), erase, ok]
      : [erase, digit(0), ok];
    const pad = make('div', { className: 'keys' }, ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(digit), ...last);
    draw();
    const again = () => { value = ''; pad.hidden = false; draw(); };
    return { shown, pad, again };
  }

  // First a guess, then the sliders; both can be left out.
  function slide(run, screen) {
    const { graphic } = screen;
    if (!screen.trying) {
      const view = guessView(graphic);
      const trying = (guess) => {
        Object.assign(screen, { trying: true, guess });
        show(run);
      };
      sheet(run, 'slide', ...view.nodes,
        make('div', { className: 'slide-links' },
          button('Ohne Schätzen ansehen', () => trying(null), 'link'),
          button('Gleich zu den Aufgaben', () => onward(run), 'link')));
      under('Ausprobieren', () => trying(view.value()));
      return;
    }
    sheet(run, 'slide', ...trialView(graphic, screen.guess));
    under('Weiter', () => onward(run));
  }

  // Scrolls just far enough that something new is in view, not to the end.
  function reveal(element) {
    const box = element.getBoundingClientRect();
    const view = messages.getBoundingClientRect();
    const below = box.bottom - (view.bottom - 14);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (below > 0) messages.scrollBy({ top: Math.min(below, box.top - view.top - 22), behavior: calm ? 'auto' : 'smooth' });
  }

  // One task. Tips only when asked for; a typed number that missed may be tried
  // once more as long as not every tip was seen; then comes the way to it.
  function ask(run, { task, retry }) {
    const typed = task.number !== undefined;
    const right = typed ? task.number : task.options[0]; // written first, shown in any order
    const options = typed ? [] : shuffled(task.options);
    const said = typed ? `${right.toLocaleString('de-DE')}${task.unit ? ` ${task.unit}` : ''}` : right;
    const result = make('p', { className: 'feedback', role: 'status' });
    const how = make('p', { className: 'how' });
    how.hidden = true;
    let missed = false; // once already, on this screen
    let queued = false;
    let go = () => onward(run);
    // One button under the task: first to skip it, then to go on.
    const main = course.step('Überspringen', () => go());
    course.steps(main, course.done());
    const onwardButton = (then) => {
      main.textContent = 'Weiter';
      main.classList.add('primary');
      go = then;
    };
    // A task that went wrong comes back once, at the end of the tasks.
    const comeBack = () => {
      if (retry || queued) return;
      queued = true;
      run.queue.splice(run.queue.length - 1, 0, { show: ask, task, retry: true });
    };
    const solve = () => {
      if (!task.how) return false;
      how.textContent = `So rechnet man: ${task.how}`;
      how.hidden = false;
      return true;
    };

    const keys = typed ? keypad((value) => answered(Math.abs(value - right) < 1e-9), { school: !run.station.image, unit: task.unit }) : null;
    const list = typed ? null : choices(options, (at) => answered(options[at] === right));
    const solution = () => {
      settle(false, `Die Lösung ist: ${said}`);
      app.glide();
    };
    const help = task.tips?.length ? helpFor(task.tips, solution, reveal) : null;

    // Why is asked at most once a station, after a right answer, and before
    // the way to it is shown.
    function why() {
      run.askedWhy = true;
      // The question stays: the reasons are about it.
      for (const each of [repeated, list, keys?.shown.parentElement, keys?.pad]) each?.remove();
      result.textContent = `Richtig: ${said}`;
      result.classList.add('solved');
      result.after(...reasons(task.why, reveal));
      onwardButton(() => {
        if (!solve()) return onward(run);
        go = () => onward(run);
        reveal(how);
      });
      course.top(); // a new screen, read from its top
    }

    function settle(good, words) {
      for (const [i, each] of [...(list?.children ?? [])].entries()) {
        each.disabled = true;
        if (options[i] === right) each.classList.add(good ? 'matched' : 'hint');
      }
      if (keys) keys.pad.hidden = true; // so that the question stays in view beside the answer
      help?.close();
      result.textContent = words;
      if (!good) comeBack();
      if (good && task.why && !run.askedWhy) {
        why();
        return true; // it stands at its top; nothing scrolls on
      }
      solve();
      onwardButton(() => onward(run));
      return false;
    }

    function answered(good) {
      let atTop = false;
      run.answered.add(task);
      // A typed number can be tried once more while there is still a tip.
      if (!good && typed && help && !missed && help.more()) {
        missed = true;
        comeBack();
        keys.again();
        result.textContent = 'Noch nicht ganz. Versuch es noch einmal, gern mit einem Tipp.';
        help.offer();
      } else {
        atTop = settle(good, good ? 'Richtig.' : `Noch nicht ganz. Richtig ist: ${said}`);
      }
      app.answered?.(good);
      if (!atTop) app.glide();
    }

    const title = make('h3', { textContent: task.q });
    const repeated = retry ? make('p', { className: 'small', textContent: 'Noch einmal' }) : null;
    // With keys, the tips stand above the number, so that both stay in sight.
    const inputs = typed
      ? [...(help ? [help.thread] : []), make('div', { className: 'number-row' }, keys.shown, ...(help ? [help.button] : [])), keys.pad]
      : [list, ...(help ? [help.button, help.thread] : [])];
    sheet(run, 'ask', ...(repeated ? [repeated] : []), title, ...inputs, result, how);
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
    // Skipping is always allowed, but then nothing claims it was learned:
    // at least half of the tasks have to be answered, right or wrong.
    if (run.answered.size * 2 < station.tasks.length) {
      host.open('after');
      app.figure?.(station.friend);
      course.sheet(
        make('h3', { textContent: 'Angesehen' }),
        make('p', { textContent: 'Beantworte mindestens die Hälfte der Aufgaben, dann zählt die Station als geschafft.' }));
      course.ending(false);
      course.top();
      return;
    }
    mark(station, { done: true });
    keep({ cards: addCards(cards(), [recallCard(station)], new Date()) });
    const result = course.reward({ kind: subject.id, scene: station.id }, `Du hast die Station „${station.name ?? station.title}“ geschafft.`);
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

  return { path, picker, atYear: () => Boolean(schoolYear()) };
}
