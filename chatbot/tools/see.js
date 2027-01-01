// „Kamera“ and „Einkreisen“: a question about what is in front of the camera or
// on a photo. The picture is looked at once, at the moment of the question;
// no video goes anywhere. A finger drawn round a spot stops the picture, and
// the question is then about that spot only.
import { h, icon, iconButton, head } from '../translate/ui.js';
import { canvasOf, chooser, contain, loadPicture, privacy, viewfinder } from './common.js';
import { cutOut } from './lasso.js';
import { readReply } from '../reply.js';

const RULES = 'Du schaust dir für die Person ein Foto an, das sie gerade mit dem Handy gemacht hat. '
  + 'Antworte auf Deutsch, per du, in höchstens drei kurzen Sätzen, ohne Emojis und ohne Listen. '
  + 'Sag nur, was du wirklich erkennst; bist du unsicher, sag das. Nenne niemals den Namen eines Menschen auf Grund seines Aussehens.';
const SPOT = ' Die Person hat eine Stelle eingekreist: Das Bild ist der Ausschnitt davon, ausserhalb der Linie ist es abgedunkelt. '
  + 'Ihre Frage gilt nur dem, was innerhalb der Linie hell zu sehen ist.';
const SEEN = 1024; // px, the long side of what is sent

export function createSee(kit, app, { circle = false, picture = null } = {}) {
  let still = null; // the canvas that is looked at while the picture stands
  let fromCamera = false; // the still picture was cut from the camera
  let line = []; // what was drawn, in the still picture's pixels
  let drawing = false;
  let turn = null; // AbortController of the answer
  let listening = false;
  let sees = null; // {can, provider, model} once asked
  let past = []; // the last exchanges, as text
  let closed = false;

  const video = h('video', { class: 'kit-media', playsinline: true, autoplay: true, 'aria-label': 'Kamerabild' });
  const photo = h('canvas', { class: 'kit-media kit-still', hidden: true, 'aria-label': 'Foto' });
  const ink = h('canvas', { class: 'kit-ink', 'aria-label': 'Mit dem Finger eine Stelle umkreisen' });
  const camera = viewfinder(video, app.bridge);
  // The screen stays on while the camera looks, and only then.
  const lensOff = () => {
    camera.stop();
    app.awake(false);
  };
  const file = chooser('image/*', (chosen) => open(chosen));
  const pickTitle = h('b', {}, circle ? 'Foto wählen' : 'Foto statt Kamera');
  const pickHint = h('span', {}, circle ? 'Dann eine Stelle umkreisen' : '');
  const pick = h('button', { type: 'button', class: 'kit-pick', hidden: true, onclick: () => file.click() },
    icon('img', 40), pickTitle, pickHint);
  const why = h('p', { class: 'kit-why', hidden: true });
  const hint = h('p', { class: 'kit-hint' }, 'Zeichne um eine Stelle, um nur danach zu fragen');
  const reset = h('button', { type: 'button', class: 'kit-float', hidden: true, onclick: () => live() });
  const stage = h('div', { class: 'kit-stage' }, video, photo, ink, why, pick, hint, reset);

  const note = h('div', { class: 'kit-note' });
  const asked = h('div', { class: 'kit-asked', hidden: true }, h('img', { alt: 'Das wurde angeschaut' }), h('p', {}));
  const answer = h('p', { class: 'kit-answer', 'aria-live': 'polite' });
  const keep = h('button', { type: 'button', class: 'kit-chip', hidden: true, onclick: () => { app.keep(answer.textContent); keep.disabled = true; keep.textContent = 'In der Tasche'; } }, 'Behalten');
  const talk = h('div', { class: 'kit-talk' }, asked, answer, keep);

  const field = h('input', { type: 'text', class: 'kit-field', placeholder: 'Was ist das?', 'aria-label': 'Frage zum Bild', maxlength: '500', autocomplete: 'off', enterkeyhint: 'send' });
  const mic = h('button', { type: 'button', class: 'kit-mic', 'aria-label': 'Frage sprechen', hidden: !app.ears || !app.may().mic, onclick: () => (listening ? unlisten() : listen()) }, icon('mic', 24));
  const send = h('button', { type: 'submit', class: 'kit-send', 'aria-label': 'Fragen' }, icon('send', 22));
  const bar = h('form', { class: 'kit-bar' }, field, mic, send);
  bar.addEventListener('submit', (event) => {
    event.preventDefault();
    if (turn) return stop();
    unlisten();
    field.blur();
    ask(field.value.trim() || field.placeholder);
  });

  const gallery = iconButton('img', 'Foto wählen', () => file.click());
  const el = h('section', { class: 'kit-screen kit-see' },
    head({ left: 'back', onleft: () => app.close(), title: circle ? 'Einkreisen' : 'Kamera', right: [gallery] }),
    note, stage, talk, bar, file);

  const state = (name) => {
    if (closed) return;
    app.state(name);
    kit.set(circle ? 'circle' : 'see', name);
    const busy = name === 'thinking' || name === 'speaking';
    send.replaceChildren(icon(busy ? 'stop' : 'send', 22));
    send.setAttribute('aria-label', busy ? 'Stopp' : 'Fragen');
    mic.toggleAttribute('data-on', name === 'listening');
  };

  // Where the picture goes, said before it does.
  function tell() {
    const provider = app.online();
    note.replaceChildren(provider
      ? privacy(`Beim Fragen geht das Bild an ${provider}`, true)
      : privacy(`Das Bild bleibt auf ${app.bridge.available ? 'dem Handy' : 'diesem Gerät'}`));
  }

  // A model that cannot see is said plainly, before anything is asked.
  async function check() {
    tell();
    sees = await app.sees();
    if (closed) return;
    if (sees.can === false) {
      answer.textContent = `Das gewählte Modell${sees.model ? ` (${sees.model})` : ''} kann keine Bilder sehen. Wähle unter Einstellungen ein anderes, zum Beispiel Gemma 4.`;
      answer.dataset.problem = '';
    }
  }

  // ------------------------------------------------------------- the picture

  function layout() {
    const box = stage.getBoundingClientRect();
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    for (const canvas of [ink, photo]) {
      canvas.width = Math.max(1, Math.round(box.width * ratio));
      canvas.height = Math.max(1, Math.round(box.height * ratio));
      canvas.getContext('2d').setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    if (still) {
      const at = contain(box, still.width, still.height);
      photo.getContext('2d').drawImage(still, at.x, at.y, at.width, at.height);
    }
    paint();
  }

  function paint() {
    const box = stage.getBoundingClientRect();
    const pen = ink.getContext('2d');
    pen.clearRect(0, 0, box.width, box.height);
    kit.scene.lasso = null;
    if (still && line.length > 1) {
      const at = contain(box, still.width, still.height);
      const points = line.map(([x, y]) => [at.x + x * at.scale, at.y + y * at.scale]);
      const path = new Path2D();
      points.forEach(([x, y], i) => path[i ? 'lineTo' : 'moveTo'](x, y));
      if (!drawing) {
        path.closePath();
        const outside = new Path2D();
        outside.rect(0, 0, box.width, box.height);
        outside.addPath(path);
        pen.fillStyle = 'rgb(4 4 10 / 0.5)';
        pen.fill(outside, 'evenodd');
        kit.scene.lasso = points.map(([x, y]) => [x + box.left, y + box.top]);
      }
      pen.lineCap = pen.lineJoin = 'round';
      for (const [width, colour] of [[14, 'rgb(122 92 255 / 0.28)'], [7, 'rgb(255 111 181 / 0.55)'], [2.5, '#fff']]) {
        pen.lineWidth = width;
        pen.strokeStyle = colour;
        pen.stroke(path);
      }
    }
    kit.mark();
  }

  function controls() {
    const standing = Boolean(still);
    const circled = line.length > 1;
    video.hidden = standing || circle;
    photo.hidden = !standing;
    pick.hidden = standing || (!circle && why.hidden);
    // (Said until the first answer stands there.)
    hint.hidden = circled || past.length > 0 || (!standing && (circle || !why.hidden));
    field.placeholder = circled ? 'Was ist das hier?' : 'Was ist das?';
    // The way back: to the running camera, or only away with the line.
    reset.textContent = !standing ? '' : !circle && (fromCamera || !circled) ? 'Wieder live' : circled ? 'Kreis löschen' : '';
    reset.hidden = !reset.textContent;
  }

  async function run() {
    why.hidden = true;
    controls();
    const problem = await camera.start();
    if (closed || still) return lensOff();
    if (!problem && !document.hidden) app.awake(true);
    why.textContent = problem;
    why.hidden = !problem;
    controls();
    kit.mark();
  }

  // Back from a line or a stopped picture.
  function live() {
    const onlyLine = circle || (!fromCamera && line.length > 1);
    line = [];
    if (!onlyLine) {
      still = null;
      fromCamera = false;
      run();
    }
    controls();
    layout();
  }

  async function open(chosen) {
    let next;
    try {
      next = await loadPicture(chosen);
    } catch {
      return app.notice('Dieses Bild kann ich nicht öffnen.');
    }
    if (closed) return;
    use(next);
  }

  function use(canvas) {
    lensOff();
    why.hidden = true;
    still = canvas;
    fromCamera = false;
    line = [];
    controls();
    layout();
  }

  // --------------------------------------------------------------- the finger

  // From the screen into the still picture.
  function spot(event) {
    const box = stage.getBoundingClientRect();
    const at = contain(box, still.width, still.height);
    return [
      Math.min(still.width, Math.max(0, (event.clientX - box.left - at.x) / at.scale)),
      Math.min(still.height, Math.max(0, (event.clientY - box.top - at.y) / at.scale)),
    ];
  }

  ink.addEventListener('pointerdown', (event) => {
    if (turn) return;
    if (!still) {
      // The picture stands still while one draws on it.
      const frame = camera.grab(stage.getBoundingClientRect(), 1600);
      if (!frame) return;
      still = frame;
      fromCamera = true;
      lensOff();
      controls();
      layout();
    }
    ink.setPointerCapture(event.pointerId);
    drawing = true;
    line = [spot(event)];
  });
  ink.addEventListener('pointermove', (event) => {
    if (!drawing) return;
    line.push(spot(event));
    paint();
  });
  const lift = (event) => {
    if (!drawing) return;
    drawing = false;
    const at = contain(stage.getBoundingClientRect(), still.width, still.height);
    const xs = line.map((p) => p[0]);
    const ys = line.map((p) => p[1]);
    // A tap or a scratch is no circle.
    const wide = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * at.scale;
    if (event.type !== 'pointerup' || line.length < 4 || wide < 24) {
      line = [];
      if (fromCamera && !circle) {
        still = null;
        fromCamera = false;
        run();
        controls();
        return layout();
      }
    } else app.haptic('card');
    controls();
    paint();
  };
  ink.addEventListener('pointerup', lift);
  ink.addEventListener('pointercancel', lift);

  // ------------------------------------------------------------- the question

  // What is to be looked at now: {image (base64), url}.
  function seen() {
    let canvas;
    if (line.length > 1) canvas = cutOut(still, line);
    else {
      const whole = still ?? camera.grab(stage.getBoundingClientRect(), SEEN);
      if (!whole) return null;
      const scale = Math.min(1, SEEN / Math.max(whole.width, whole.height));
      canvas = canvasOf(whole.width * scale, whole.height * scale);
      canvas.getContext('2d').drawImage(whole, 0, 0, canvas.width, canvas.height);
    }
    const url = canvas.toDataURL('image/jpeg', 0.85);
    return { url, image: url.slice(url.indexOf(',') + 1) };
  }

  async function ask(question) {
    if (turn) return;
    tell();
    delete answer.dataset.problem;
    keep.hidden = true;
    const help = app.crisis(question);
    if (help) {
      asked.hidden = true;
      answer.textContent = help;
      app.speak(help, true);
      return;
    }
    if (!app.ready()) return app.notice('Sobald das Modell bereit ist, geht es los.');
    if (sees?.can === false) return check();
    const picture_ = seen();
    if (!picture_) return app.notice('Noch kein Bild. Richte die Kamera auf etwas oder wähle ein Foto.');
    const mine = new AbortController();
    turn = mine;
    state('thinking');
    asked.hidden = false;
    asked.querySelector('img').src = picture_.url;
    asked.querySelector('p').textContent = question;
    field.value = '';
    answer.textContent = '';
    let text = '';
    try {
      sees ??= await app.sees();
      if (sees.can === false) {
        turn = null;
        state('idle');
        return check();
      }
      mine.signal.throwIfAborted();
      app.sent(asked.querySelector('img'));
      const system = `${RULES}${line.length > 1 ? SPOT : ''}`;
      let raw = '';
      for await (const piece of app.ask(system, past, question, picture_.image, mine.signal)) {
        raw += piece;
        const next = readReply(raw).text;
        if (!next) continue;
        if (!text) {
          app.haptic('answer');
          state('speaking');
        }
        text = next;
        answer.textContent = text;
        talk.scrollTop = talk.scrollHeight;
        app.speak(text, false);
      }
      if (!text) throw new Error('Es kam keine Antwort.');
      app.speak(text, true);
      past = [...past, { role: 'user', content: question }, { role: 'assistant', content: text }].slice(-4);
      controls();
      keep.hidden = app.group() === 'kid';
      keep.disabled = false;
      keep.textContent = 'Behalten';
    } catch (error) {
      if (error.name !== 'AbortError') {
        console.error(error);
        answer.textContent = error.message;
        answer.dataset.problem = '';
      }
    }
    if (turn !== mine) return;
    turn = null;
    if (closed) return;
    // (With the voice still speaking, it stays in that pose until it is done.)
    if (!app.speaking()) state('idle');
    else kit.set(circle ? 'circle' : 'see', 'speaking');
    send.replaceChildren(icon('send', 22));
    send.setAttribute('aria-label', 'Fragen');
  }

  function stop() {
    turn?.abort();
    turn = null;
    app.hush();
    state('idle');
  }

  // ---------------------------------------------------------------- the voice

  function listen() {
    if (listening) return;
    const no = app.mayListen();
    if (no) return app.notice(no);
    stop();
    field.blur();
    listening = true;
    field.value = '';
    app.ears.borrow({
      mic({ state: now, level = 0, error = '' }) {
        if (!listening) return;
        if (now === 'off') {
          listening = false;
          field.placeholder = line.length > 1 ? 'Was ist das hier?' : 'Was ist das?';
          if (error) app.notice(error);
          if (!turn) state('idle');
          return;
        }
        app.level(level);
      },
      heard(text, final) {
        if (!listening) return;
        field.value = text;
        if (!final) return;
        listening = false;
        controls();
        if (text.trim()) ask(text.trim());
        else state('idle');
      },
    });
    field.placeholder = 'Ich höre zu …';
    app.haptic('mic');
    state('listening');
    app.ears.listen('de-DE');
  }

  function unlisten() {
    if (!listening) return;
    listening = false;
    app.ears.stop();
    controls();
    state('idle');
  }

  const hidden = () => {
    if (document.hidden) {
      unlisten();
      lensOff();
    } else if (!still && !circle) run();
  };
  const resized = new ResizeObserver(() => layout());

  return {
    el,
    shown() {
      document.addEventListener('visibilitychange', hidden);
      resized.observe(stage);
      kit.scene.stage = stage;
      kit.set(circle ? 'circle' : 'see', 'idle');
      check();
      if (picture) use(picture);
      else if (!circle) run();
      else controls();
    },
    spoken() { if (!turn && !listening) state('idle'); },
    close() {
      closed = true;
      document.removeEventListener('visibilitychange', hidden);
      resized.disconnect();
      turn?.abort();
      if (listening) app.ears.stop();
      listening = false;
      app.hush();
      lensOff();
    },
  };
}
