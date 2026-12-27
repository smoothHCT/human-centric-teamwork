// Learn mode on screen: one scene after another, help that is one tap away, a
// short look back, and the sentences to repeat. What the app teaches comes from
// learn.js; the model only plays the other person. Nothing said in a scene goes
// into the chats, the memory or friend mode's plans.

import { LEVELS, TURNS, SCENES, addCards, correct, dueCards, nextScene, review, scenePrompt, summary } from './learn.js';
import { inCrisis, readReply } from './reply.js';

const make = (tag, properties = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
};
const button = (textContent, onClick, className = '') => {
  const element = make('button', { type: 'button', textContent, className });
  element.addEventListener('click', onClick);
  return element;
};

const TRANSLATE = 'Translate the English sentence into German. Answer with the German translation only.';

export function createLesson(app) {
  const { backend, memory, messages, bar } = app;
  let scene = null; // the one being played
  let history = []; // for the model
  let turns = []; // what the learner said in it
  let lastLine = null; // { en, de? } of the figure
  let helped = 0;
  let running = false;
  let english = { state: backend.english ? 'missing' : 'unavailable' };
  let voiceRow = null;
  let round = 0; // raised with every screen, so that late answers are dropped
  let reveal = null; // shows the solution while a sentence is being repeated

  const lessons = () => memory.lessons();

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
    if (!running || bar.hidden) return;
    drawBar(true); // „Nochmal“ comes with the voice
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

  function drawBar(on) {
    bar.hidden = !on;
    if (!on) return bar.replaceChildren();
    bar.replaceChildren(
      button('Hilf mir', help),
      button('Was heißt das?', translate),
      ...(english.state === 'ready' ? [button('Nochmal', () => { app.hush(); say(lastLine.en, 0.85); })] : []),
      button('Beenden', finish),
    );
  }

  // ----------------------------------------------------------------- scenes

  function start(level = lessons().level) {
    app.clear();
    app.closeMic();
    round += 1;
    reveal = null;
    running = true;
    memory.setLessons({ level });
    scene = nextScene(lessons().done, level);
    history = [{ role: 'user', content: 'Hello.' }, { role: 'assistant', content: scene.opening }];
    turns = [];
    helped = 0;
    lastLine = { en: scene.opening, de: scene.openingDe };

    const chips = make('div', { className: 'levels' }, ...LEVELS.map((each) => {
      const chip = button(each, () => { app.hush(); start(each); });
      chip.setAttribute('aria-pressed', String(each === level));
      return chip;
    }));
    const due = dueCards(lessons().cards, new Date());
    voiceRow = make('p', { className: 'voice-row' });
    card(
      make('h3', { textContent: scene.title }),
      make('p', { textContent: scene.goal }),
      chips,
      voiceRow,
      ...(due.length ? [button(due.length === 1 ? 'Erst 1 Satz wiederholen' : `Erst ${due.length} Sätze wiederholen`, () => repeat(due), 'link')] : []),
    );
    backend.english?.ask();
    drawVoiceRow();
    line('assistant', scene.opening);
    drawBar(true);
    app.update();
    say(scene.opening);
  }

  async function answer(text) {
    // Someone in danger is not practising English.
    if (inCrisis(text)) {
      leave();
      return app.send(text);
    }
    app.hush();
    const bubble = line('user', text);
    turns.push(text);
    const mistake = correct(text);
    if (mistake) {
      bubble.after(make('div', { className: 'correction' },
        make('b', { textContent: mistake.right }), make('span', { textContent: mistake.why })));
    }

    const turn = app.begin();
    const reply = line('assistant pending', '');
    const mine = round;
    let said = '';
    try {
      const raw = await app.generate(
        [{ role: 'system', content: scenePrompt(scene) }, ...history, { role: 'user', content: text }], reply, turn);
      said = readReply(raw).text;
    } catch (error) {
      // Stopped: what she had said so far stays, as in the chat.
      if (error.name === 'AbortError') said = readReply(turn.raw ?? '').text;
      else line('error', `Fehler: ${error.message}`);
    }
    // Left, or started anew, while she was still answering.
    if (!running || round !== mine) return;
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
    if (turns.length >= TURNS && said) finish(); // (which silences her, so first)
    if (said && !stopped) say(said);
  }

  // The next phrase of the scene, with what it means.
  function help() {
    const phrase = scene.phrases[helped % scene.phrases.length];
    helped += 1;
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
    if (running && german && !stopped) note(make('span', { textContent: german }));
  }

  // ------------------------------------------------------------- afterwards

  function finish() {
    if (!turns.length) return leave();
    app.stop();
    const { good, tip, cards } = summary(scene, turns);
    const before = lessons();
    memory.setLessons({ done: [...before.done, scene.id].slice(-SCENES.length * 3), cards: addCards(before.cards, cards, new Date()) });
    turns = [];
    drawBar(false);
    card(
      make('h3', { textContent: 'Geschafft' }),
      make('p', { textContent: good }),
      ...(tip ? [make('p', {}, 'Zum Ausprobieren: ', make('b', { textContent: tip.right }), ` – ${tip.why}`)] : []),
      ...(cards.length ? [make('p', { className: 'small', textContent: `Morgen zum Wiederholen: ${cards.map((each) => each.en).join(' · ')}` })] : []),
      make('div', { className: 'row' }, button('Nächste Szene', () => start(), 'primary'), button('Fertig', leave, 'link')),
    );
  }

  // The sentences from earlier, one at a time.
  function repeat(due) {
    app.stop(); // no open microphone, no hands-free talk
    app.clear();
    round += 1;
    reveal = null;
    voiceRow = null;
    drawBar(false);
    const [current, ...rest] = due;
    if (!current) {
      card(make('p', { textContent: 'Alle wiederholt.' }),
        make('div', { className: 'row' }, button('Zur Szene', () => start(), 'primary'), button('Fertig', leave, 'link')));
      return app.update();
    }
    const rate = (knew) => {
      memory.setLessons({ cards: review(lessons().cards, current, knew, new Date()) });
      repeat(rest);
    };
    const answerRow = make('div', { className: 'row' });
    const shown = card(
      make('p', { textContent: 'Wie sagst du das auf Englisch?' }),
      make('h3', { textContent: current.de }),
      answerRow,
    );
    reveal = (attempt = '') => {
      reveal = () => {};
      shown.insertBefore(make('p', {}, ...(attempt ? [make('span', { textContent: `Du: ${attempt} → ` })] : []),
        make('b', { textContent: current.en })), answerRow);
      answerRow.replaceChildren(button('Wusste ich', () => rate(true), 'primary'), button('Noch nicht', () => rate(false), 'link'));
      say(current.en, 0.85);
    };
    answerRow.append(button('Zeigen', () => reveal(), 'primary'));
    app.update();
  }

  // Ends the lesson and brings the chat back.
  function leave() {
    if (!running) return;
    running = false;
    voiceRow = null;
    reveal = null;
    drawBar(false);
    app.stop();
    app.restore();
  }

  return {
    active: () => running,
    playing: () => running && !bar.hidden, // a scene, not the look back
    reviewing: () => running && reveal !== null,
    // What was typed or said for the sentence being repeated.
    attempt: (text) => reveal?.(text),
    start,
    answer,
    leave,
  };
}
