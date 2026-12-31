// How loud it is right now, and the waveform in the pill. What the bars and the
// light show while listening and speaking is the real loudness: of the
// microphone, or of the voice as it is heard. (While the app thinks there is
// nothing to hear: the bars then run as one quiet wave.)

const BARS = 37;
const HALF = (BARS - 1) / 2;
const GAP = 33; // ms: thirty pictures a second

export function createMeter(clock = () => performance.now()) {
  let heard = 0; // the latest level of the microphone or the browser's voice
  let at = 0;
  let spans = []; // of the voice on the phone: { from, to, loud }

  return {
    // A level as it comes in: 0…1.
    push(level) {
      heard = Math.max(0, Math.min(1, Number(level) || 0));
      at = clock();
    },
    // One piece of sound, heard `in` ms from now: one loudness every `step` ms.
    sound({ in: wait = 0, step = 20, loud = [] }) {
      const start = Math.max(clock() + wait, spans.at(-1)?.to ?? 0);
      loud.forEach((value, i) => spans.push({ from: start + i * step, to: start + (i + 1) * step, loud: value }));
    },
    now() {
      const time = clock();
      while (spans.length && spans[0].to <= time) spans.shift();
      const spoken = spans.length && spans[0].from <= time ? spans[0].loud : 0;
      // A level that no new one follows dies away.
      return Math.max(spoken, heard * Math.max(0, 1 - (time - at) / 400));
    },
    quiet() {
      heard = 0;
      spans = [];
    },
  };
}

export function createWave(canvas, meter, calm = () => false) {
  const context = canvas.getContext('2d');
  let mode = null; // 'listen', 'think', 'speak' or null
  let history = new Array(HALF + 1).fill(0);
  let frame = 0;
  let timer = 0;
  let drawn = 0;
  let flat = ''; // the size and mode of the flat line that stands there

  function draw(time) {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    // Nothing to hear, as while words arrive without a voice: the flat line is
    // there already.
    const still = mode !== 'think' && history.every((value) => value < 0.005) ? `${width} ${height}` : '';
    if (still && still === flat) return;
    flat = still;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const step = width / BARS;
    const bar = Math.max(2, step * 0.56);
    for (let i = 0; i < BARS; i++) {
      const envelope = 0.35 + 0.65 * Math.sin((Math.PI * (i + 0.5)) / BARS);
      let value;
      if (mode === 'think') value = calm() ? 0.2 : 0.12 + 0.36 * (0.5 + 0.5 * Math.sin(time / 143 - i * 0.42)) ** 4;
      // The newest in the middle, older ones further out: what was just heard.
      else value = history[Math.abs(i - HALF)] * envelope;
      const tall = 4 + value * (height - 4);
      context.fillStyle = `hsl(${190 + i * 4} 95% ${68 - i * 0.2}%)`;
      context.beginPath();
      context.roundRect(i * step + (step - bar) / 2, (height - tall) / 2, bar, tall, bar / 2);
      context.fill();
    }
  }

  // Between two pictures nothing runs: a timer, and the next frame after it.
  function next() {
    timer = setTimeout(() => { frame = requestAnimationFrame(loop); }, GAP - 14);
  }

  function loop(time) {
    if (time - drawn < GAP - 4) {
      frame = requestAnimationFrame(loop);
      return;
    }
    drawn = time;
    history.unshift(meter.now());
    history.length = HALF + 1;
    draw(time);
    next();
  }

  function run() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    frame = 0;
    if (mode && !document.hidden) frame = requestAnimationFrame(loop);
  }
  document.addEventListener('visibilitychange', run);

  return {
    mode(next) {
      if (next === mode) return;
      mode = next;
      if (!next) history.fill(0);
      run();
    },
  };
}
