// The life in her face while she listens and talks: the look that wanders and
// comes back, a dip of the head and wider eyes on a stressed word, a blink where
// a sentence ends, and an expression that fits what she is saying.

const EXPRESSIONS = {
  laugh: { smile: 0.8, pitch: -0.07, roll: 0.06, bounce: 1 },
  smile: { smile: 0.5, pitch: -0.02, roll: 0.035 },
  question: { eyeScale: 0.12, roll: 0.1, pitch: -0.05 },
  surprise: { eyeScale: 0.24, pitch: -0.11 },
  tender: { lids: 0.2, smile: 0.2, pitch: 0.08, roll: -0.08 },
};

// Which face goes with a sentence; null for a calm one.
export function faceFor(sentence) {
  const s = sentence.toLowerCase().trim();
  const has = (words) => new RegExp(`(?<![a-zäöüß])(${words})`).test(s);
  if (/[😂🤣😄😆]/u.test(s) || has('haha|hihi|lustig|witzig|lach')) return 'laugh';
  if (has('leider|schade|tut mir|traurig|schwer für|das ist hart|ich verstehe dich|mitgefühl')) return 'tender';
  if (has('wow|oha|krass|unglaublich|was für') || /\?!|!\?/.test(s)) return 'surprise';
  if (/\?["“”)]*$/.test(s)) return 'question';
  if (/[😊🙂😉❤🥰👋]/u.test(s) || has('schön|toll|super|klasse|prima|freu|gern|hallo|hey|danke|glückwunsch') || s.endsWith('!')) return 'smile';
  return null;
}

export function createFace(random = Math.random) {
  let waiting = []; // expressions still to come
  let current = null;
  let left = 0;
  const shown = { smile: 0, eyeScale: 0, lids: 0, pitch: 0, roll: 0, bounce: 0 };
  let usual = 0; // how loud the voice has been lately
  let beatAt = -Infinity;
  let beatSide = 1;
  let quietFor = 0;
  let spoke = false;
  const gaze = { x: 0, y: 0, toX: 0, toY: 0, next: 0 };
  let was = 'idle';

  return {
    express(name, seconds) {
      if (!name) return;
      waiting.push({ name, seconds });
      if (waiting.length > 2) waiting.shift();
    },
    quiet() {
      waiting = [];
      current = null;
      left = 0;
    },
    // voice: how loud (0 … 1, newly heard), how far the mouth is open, and
    // whether it is the sound that moves it.
    step(now, dt, { state, loud, open }) {
      // Expressions follow one another.
      left -= dt;
      if (left <= 0) {
        current = state === 'speaking' && waiting.length ? waiting.shift() : null;
        left = current ? Math.min(5, Math.max(1.2, current.seconds)) : 0;
      }
      const wanted = EXPRESSIONS[current?.name] ?? {};
      for (const key in shown) shown[key] += ((wanted[key] ?? 0) - shown[key]) * (1 - Math.exp(-dt * 6));

      // A stressed syllable: clearly louder than what came before.
      if (state === 'speaking' && loud > 0.3 && loud > usual * 1.3 && now - beatAt > 0.7) {
        beatAt = now;
        beatSide = random() < 0.7 ? -beatSide : beatSide;
      }
      if (loud > 0) usual += (loud - usual) * (1 - Math.exp(-dt * 3));
      const beat = now - beatAt < 0.45 ? Math.sin(((now - beatAt) / 0.45) * Math.PI) ** 2 : 0;

      // People blink where they pause.
      let blink = false;
      if (state === 'speaking' && open > 0.15) spoke = true;
      quietFor = open < 0.04 ? quietFor + dt : 0;
      if (spoke && quietFor > 0.2) {
        spoke = false;
        blink = true;
      }

      // The eyes rest on you, make small jumps, and look away to think.
      if (state !== was) {
        if (state === 'thinking') Object.assign(gaze, { toX: random() < 0.5 ? -7 : 7, toY: -4.5, next: now + 1.6 });
        else Object.assign(gaze, { toX: 0, toY: 0, next: now + 0.8 });
        was = state;
      } else if (now >= gaze.next) {
        const away = random() < (state === 'listening' ? 0.08 : 0.3);
        gaze.toX = (random() - 0.5) * (away ? 12 : 3);
        gaze.toY = (random() - 0.5) * (away ? 6 : 1.5);
        gaze.next = now + (away ? 0.4 + random() * 0.6 : 0.8 + random() * 2);
      }
      const jump = 1 - Math.exp(-dt * 28);
      gaze.x += (gaze.toX - gaze.x) * jump;
      gaze.y += (gaze.toY - gaze.y) * jump;

      const bounce = shown.bounce * Math.sin(now * 17) * 0.02;
      return {
        smile: shown.smile + (state === 'listening' ? 0.18 : 0),
        eyeScale: shown.eyeScale + 0.07 * beat,
        lids: shown.lids,
        pitch: shown.pitch + 0.075 * beat + bounce,
        roll: shown.roll * beatSide + 0.03 * beat * beatSide,
        gazeX: gaze.x,
        gazeY: gaze.y,
        blink,
      };
    },
  };
}
