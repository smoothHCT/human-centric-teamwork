// Learn mode on screen: the learning path, a scene with help that is one tap
// away, a short look back, and the sentences to repeat. What the app teaches
// comes from learn.js and course.js, the path and the exercises are drawn by
// course-ui.js; the model only plays the other person. Nothing said in a scene
// goes into the chats, the memory or friend mode's plans.

import { LEVELS, TURNS, SCENES, addCards, correct, dueCards, englishReplies, nextScene, review, scenePrompt, summary, usedPhrases, spokenEnglish } from './learn.js';
import { ENOUGH_ENGLISH, ageGroup, cardsFor, doneSentence, levelsFor, mark } from './course.js';
import { bubbles, button, createCourse, make, phraseCard, waitingCards } from './course-ui.js';
import { createStations } from './station-ui.js';
import { PHYSICS } from './physics.js';
import { MATHS } from './math.js';
import { SCHOOL } from './school/index.js';

// English by school year, beside the talks of the learning path.
const ENGLISH = { id: 'english', free: 'Gespräche', stations: [], years: SCHOOL.english };
// Every subject of the switch, in its order. One without texts is left out.
const SUBJECTS = [['english', 'Englisch'], ['math', 'Mathe'], ['physics', 'Physik'], ['chemistry', 'Chemie'],
  ['biology', 'Biologie'], ['geography', 'Geographie'], ['history', 'Geschichte']].filter(([id]) => SCHOOL[id]);
import { dangerIn, helpFor, readReply } from './reply.js';

const TRANSLATE = 'Translate the English sentence into German. Answer with the German translation only.';

export function createLesson(app) {
  const { backend, memory, messages, bar } = app;
  let scene = null; // the one being played
  let history = []; // for the model
  let turns = []; // what the learner said in it
  let lastLine = null; // { en, de? } of the app
  let helped = 0;
  const given = new Set(); // the sentences „Hilf mir“ has shown in this scene
  const own = new Set(); // those said before they were shown
  let mode = null; // 'path', 'picture', 'round', 'scene', 'after' or 'review'; null: closed
  let english = { state: backend.english ? 'missing' : 'unavailable' };
  let voiceRow = null;
  let screen = 0; // raised with every screen, so that late answers are dropped
  let reveal = null; // shows the solution while a sentence is being repeated

  const lessons = () => memory.lessons();
  const subject = () => (SUBJECTS.some(([id]) => id === lessons().subject) ? lessons().subject : 'english');
  // 'kid' (up to 12), 'teen' or 'adult'
  const group = () => ageGroup(app.group?.());
  const due = () => dueCards(cardsFor(lessons().cards, group()), new Date());

  // ------------------------------------------------------------- the voice

  const say = (text, speed = 0.95) => {
    if (english.state === 'ready') app.say(text, speed);
  };

  function drawVoiceRow() {
    if (!voiceRow) return;
    const { state, received = 0, total = 0, text = '' } = english;
    voiceRow.hidden = state === 'ready';
    const percent = total ? ` ${Math.round((received / total) * 100)} %` : '';
    if (state === 'missing' || state === 'error') {
      voiceRow.replaceChildren(
        ...(state === 'error' && text ? [make('span', { textContent: text })] : []),
        button('Englische Stimme laden (140 MB)', () => backend.english.download()),
      );
    } else if (state === 'downloading') {
      voiceRow.replaceChildren(make('span', { textContent: `Englische Stimme wird geladen …${percent}` }));
    } else if (state === 'unavailable') {
      voiceRow.replaceChildren(make('span', { textContent: 'Ohne englische Stimme: Du liest, was sie sagt.' }));
    }
  }

  backend.english?.watch((status) => {
    const before = english.state;
    english = status;
    drawVoiceRow();
    if (mode !== 'scene') return;
    drawBar(); // „Nochmal“ comes with the voice
    // It has just arrived: her first line can be heard now.
    if (before !== 'ready' && status.state === 'ready' && !turns.length && lastLine) say(lastLine.en);
  });

  // ---------------------------------------------------------------- pieces

  function line(role, text) {
    const bubble = app.add(role, text);
    bubble.classList.add('lesson');
    return bubble;
  }

  // Something the app says itself, set apart from the two who talk.
  function card(...children) {
    const element = make('div', { className: 'lesson-card' }, ...children);
    messages.append(element);
    app.glide();
    return element;
  }

  const note = (...children) => card(...children).classList.add('note-card');

  function hideBar() {
    bar.hidden = true;
    bar.classList.remove('steps');
    bar.replaceChildren();
  }

  // The helps of a scene.
  function drawBar() {
    bar.classList.remove('steps');
    bar.hidden = false;
    bar.replaceChildren(
      button('Hilf mir', help),
      button('Was heißt das?', translate),
      ...(english.state === 'ready' ? [button('Nochmal', () => { app.hush(); say(lastLine.en, 0.85); })] : []),
      button('Beenden', end),
    );
  }

  // The path and the exercises get more room; in a round there is nothing to type.
  function dockFor(screenMode) {
    bar.parentElement.classList.toggle('in-path', screenMode === 'path');
    bar.parentElement.classList.toggle('in-round', screenMode === 'round' || screenMode === 'picture');
    bar.parentElement.classList.toggle('in-picture', screenMode === 'picture'); // the painting has the room
    bar.parentElement.classList.toggle('in-after', screenMode === 'after');
  }

  // Every screen begins here: what ran before is over.
  function open(next) {
    app.stop(); // no open microphone, no hands-free talk
    app.clear();
    screen += 1;
    reveal = null;
    voiceRow = null;
    mode = next;
    course.dropHead();
    hideBar();
    dockFor(next);
  }

  const course = createCourse(app, {
    group,
    open,
    say,
    canSpeak: () => english.state === 'ready',
    play: (which) => play(which),
    repeat: () => repeat(due()),
    dueCards: due,
    leave: () => leave(),
    path: () => path(),
    picker: () => bySubject.english.picker(),
    subjects: () => SUBJECTS,
    subject,
    choose(id) {
      memory.setLessons({ subject: id });
      path();
    },
  });
  const stationHost = { group, open, path: () => path(), leave: () => leave(), danger: (text) => {
    // „Sent nowhere“ holds here too: the fixed words of this device alone.
    leave();
    app.help(text);
  } };
  const bySubject = {
    physics: createStations(app, stationHost, course, { ...PHYSICS, years: SCHOOL.physics }),
    math: createStations(app, stationHost, course, { ...MATHS, years: SCHOOL.math }),
    english: createStations(app, stationHost, course, ENGLISH),
  };
  // The others are learned by school year alone.
  for (const [id] of SUBJECTS) bySubject[id] ??= createStations(app, stationHost, course, { id, stations: [], years: SCHOOL[id] });

  // ----------------------------------------------------------------- scenes

  // The way through the subject that was chosen last.
  function path() {
    if (subject() !== 'english') return bySubject[subject()].path();
    if (bySubject.english.atYear()) return bySubject.english.path();
    course.path();
    backend.english?.ask();
  }

  function play(which) {
    open('scene');
    scene = which;
    memory.setLessons({ level: scene.level });
    history = [{ role: 'user', content: 'Hello.' }, { role: 'assistant', content: scene.opening }];
    turns = [];
    helped = 0;
    given.clear();
    own.clear();
    lastLine = { en: scene.opening, de: scene.openingDe };

    const levels = levelsFor(group());
    const chips = make('div', { className: 'levels' }, ...LEVELS.filter((each) => levels.includes(each)).map((each) => {
      const chip = button(each, () => { app.hush(); play(nextScene(lessons().done, each)); });
      chip.setAttribute('aria-pressed', String(each === scene.level));
      return chip;
    }));
    const waiting = due();
    voiceRow = make('p', { className: 'voice-row' });
    card(
      make('h3', { textContent: scene.title }),
      make('p', { textContent: scene.goal }),
      ...(levels.length > 1 ? [chips] : []),
      voiceRow,
      ...(waiting.length ? [button(waiting.length === 1 ? 'Erst 1 Satz wiederholen' : `Erst ${waiting.length} Sätze wiederholen`, () => repeat(waiting), 'link')] : []),
    );
    backend.english?.ask();
    drawVoiceRow();
    line('assistant', scene.opening);
    drawBar();
    app.update();
    say(scene.opening);
  }

  // Someone in danger is not practising English.
  function danger(text) {
    leave();
    return app.crisis ? app.crisis(text) : app.send(text);
  }

  // "Ich will nicht mehr" may mean the task: asked about, and the lesson stays.
  function askGently(text) {
    app.hush();
    line('user', text);
    line('assistant', helpFor(app.group?.() ?? null, text)).classList.add('help');
    return app.update();
  }

  async function answer(text) {
    const serious = dangerIn(text);
    if (serious && serious !== 'unsure') return danger(text);
    if (serious) return askGently(text);
    app.hush();
    const bubble = line('user', text);
    // Up to 12 the scene is no free chat: German gets fixed words, not the model.
    if (group() === 'kid' && !spokenEnglish(text, scene)) {
      line('assistant', 'Hier üben wir Englisch. Tippe „Hilf mir“. Geht es dir nicht gut oder hast du Angst? Sag es einem Erwachsenen oder ruf 116 111 an (Montag bis Samstag, 14 bis 20 Uhr).');
      return app.update();
    }
    turns.push(text);
    for (const { en } of usedPhrases(scene, [text])) if (!given.has(en)) own.add(en);
    const mistake = correct(text);
    if (mistake) {
      bubble.after(make('div', { className: 'correction' },
        make('b', { textContent: mistake.right }), make('span', { textContent: mistake.why })));
    }
    // A sentence of the scene that was in it: its words fill up.
    const inIt = usedPhrases(scene, [text]);
    if (inIt.length) {
      (mistake ? bubble.nextElementSibling : bubble).after(make('div', { className: 'said', ariaHidden: 'true' },
        ...inIt.map(({ en }) => bubbles(en, text).element)));
    }

    const turn = app.begin();
    const reply = line('assistant pending', '');
    const mine = screen;
    let said = '';
    try {
      const raw = await app.generate(
        [{ role: 'system', content: scenePrompt(scene, group()) }, ...history, { role: 'user', content: text }], reply, turn);
      said = readReply(raw).text;
    } catch (error) {
      // Stopped: what she had said so far stays, as in the chat.
      if (error.name === 'AbortError') said = readReply(turn.raw ?? '').text;
      else line('error', `Fehler: ${error.message}`);
    }
    // Left, or started anew, while she was still answering.
    if (screen !== mine || !mode) return;
    reply.classList.remove('pending');
    if (said) {
      app.render(reply, said);
      reply.said = said;
      history.push({ role: 'user', content: text }, { role: 'assistant', content: said });
      lastLine = { en: said };
    } else {
      reply.remove();
    }
    const stopped = turn.signal.aborted;
    app.end(turn);
    const sentence = turns.length >= TURNS && said ? finish() : null; // (which silences her, so first)
    // Before her last line: that way both are heard, neither cuts the other off.
    if (sentence) app.celebrate?.(sentence);
    if (said && !stopped) say(said);
  }

  // The next phrase of the scene, with what it means.
  function help() {
    const phrase = scene.phrases[helped % scene.phrases.length];
    helped += 1;
    given.add(phrase.en);
    note(make('b', { textContent: phrase.en }), make('span', { textContent: phrase.de }));
    app.hush();
    say(phrase.en, 0.85);
  }

  async function translate() {
    const { en, de } = lastLine;
    if (de) return note(make('span', { textContent: de }));
    app.closeMic(); // what is said meanwhile would only stop the translation
    const turn = app.begin();
    if (!turn) return; // she is still answering
    let raw = '';
    try {
      for await (const piece of backend.stream([{ role: 'system', content: TRANSLATE }, { role: 'user', content: en }], turn.signal)) {
        raw += piece;
      }
    } catch (error) {
      if (error.name !== 'AbortError') app.notice(`Fehler: ${error.message}`);
    }
    const german = readReply(raw).text;
    const stopped = turn.signal.aborted;
    app.end(turn);
    if (mode && german && !stopped) note(make('span', { textContent: german }));
  }

  // ------------------------------------------------------------- afterwards

  // The look back. Returns the sentence to celebrate, if this was a full unit.
  function finish() {
    if (!turns.length) return leave();
    app.stop();
    const { good, tip, cards } = summary(scene, turns, own);
    const said = usedPhrases(scene, turns);
    const used = said.filter(({ en }) => own.has(en));
    const replies = englishReplies(turns, scene);
    const before = lessons();
    memory.setLessons({
      done: [...before.done, scene.id].slice(-SCENES.length * 3),
      cards: addCards(before.cards, cards, new Date()),
      stations: mark(before, scene.id, {
        tried: replies >= ENOUGH_ENGLISH,
        used: used.map(({ en }) => en),
        aided: said.filter(({ en }) => !own.has(en)).map(({ en }) => en),
      }),
    });
    turns = [];
    mode = 'after';
    const result = replies >= ENOUGH_ENGLISH
      ? course.reward({ kind: 'scene', scene: scene.id }, doneSentence('scene', scene, { used }))
      : null;
    const look = card(
      make('h3', { textContent: result ? 'Geschafft' : 'Rückblick' }),
      make('p', { textContent: good }),
      ...(tip ? [make('p', {}, 'Zum Ausprobieren: ', make('b', { textContent: tip.right }), ` – ${tip.why}`)] : []),
      ...waitingCards(cards, group()),
      make('p', { textContent: 'Sag heute einen Satz laut, ohne nachzuschauen.' }),
      ...(result ? course.praise(result) : []),
    );
    course.ending(result?.rest);
    readFromTop(look);
    return result?.sentence ?? null;
  }

  // A look back that is taller than the screen is read from its top. (Once the
  // height of the buttons below is known.)
  function readFromTop(element) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!element.isConnected || element.offsetHeight <= messages.clientHeight - 24) return;
      messages.dispatchEvent(new Event('pointerdown')); // ends a scroll on its way
      messages.scrollTop += element.getBoundingClientRect().top - messages.getBoundingClientRect().top - 12;
    }));
  }

  function end() {
    const sentence = finish();
    if (sentence) app.celebrate?.(sentence);
  }

  // The sentences from earlier, one at a time.
  function repeat(waiting, rated = 0) {
    open('review');
    const [current, ...rest] = waiting;
    if (!current) {
      const result = rated ? course.reward({ kind: 'review' }, doneSentence('review', null, { count: rated })) : null;
      card(
        make('p', { textContent: due().length ? 'Diese Runde ist geschafft.' : 'Alle wiederholt.' }),
        ...(result ? course.praise(result) : []),
      );
      course.ending(result?.rest);
      app.update();
      if (result) app.celebrate?.(result.sentence);
      return;
    }
    // Knowing and not knowing yet both count.
    const rate = (knew) => {
      memory.setLessons({ cards: review(lessons().cards, current, knew, new Date()) });
      repeat(rest, rated + 1);
    };
    const shown = card(
      make('p', { textContent: 'Wie sagst du das auf Englisch?' }),
      make('h3', { textContent: current.de }),
    );
    shown.classList.add('ask');
    reveal = (attempt = '') => {
      reveal = () => {};
      const { element, missing } = bubbles(current.en, attempt);
      const all = attempt && !missing.length;
      shown.append(
        make('p', { className: 'answered' }, ...(attempt ? [make('span', { textContent: `Du: ${attempt} → ` })] : []), element),
        ...(all ? [make('p', { className: 'heard-all', role: 'status', textContent: 'Alle Wörter verstanden.' }), phraseCard(current, group() !== 'kid')] : []),
        ...(attempt && !all ? [make('p', { className: 'small', textContent: `Noch nicht dabei: ${missing.join(', ')}` })] : []),
      );
      course.steps(course.step('Wusste ich', () => rate(true), true), course.step('Noch nicht', () => rate(false)), course.done());
      app.glide();
      say(current.en, 0.85);
    };
    course.steps(course.step('Zeigen', () => reveal(), true), course.done());
    app.update();
  }

  // Ends the lesson and brings the chat back.
  function leave() {
    if (!mode) return;
    mode = null;
    voiceRow = null;
    reveal = null;
    course.dropHead();
    hideBar();
    dockFor(null);
    app.stop();
    app.restore(); // (last: it may open the path again)
  }

  return {
    active: () => mode !== null,
    playing: () => mode === 'scene', // a scene, where typing answers
    reviewing: () => mode === 'review' && reveal !== null,
    // What was typed or said for the sentence being repeated.
    attempt: (text) => {
      const serious = dangerIn(text);
      if (!serious) return reveal?.(text);
      return serious === 'unsure' ? askGently(text) : danger(text);
    },
    start: path,
    answer,
    leave,
    // Android's back: from a unit to the path, from the path to the chat.
    back() {
      if (mode === null) return false;
      if (mode === 'path') leave();
      else path();
      return true;
    },
  };
}
