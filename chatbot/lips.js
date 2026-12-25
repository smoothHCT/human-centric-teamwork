// Follows what the sound of the voice says the mouth does (see Mouth.kt in the
// app), in step with what is heard: each shape arrives with the time until its
// sound leaves the speaker.
//
// A mouth is not switched from shape to shape. It has weight, it already moves
// towards the next sound while it makes this one, and between syllables it
// narrows without shutting. It shuts for m, b, p and in pauses.

const LEAD = 0.06; // as early as the lips run ahead of a person's sound
const NEAR = 0.035; // shapes this close together blend into one movement
const AHEAD = 0.07; // rounding and spreading start before their sound
const SHUT = 0.02;

export function createLips() {
  let shapes = []; // in the order they are heard
  let synced = false; // this voice tells what the mouth does
  let open = 0;
  let speed = 0;
  let wide = 0;

  // The opening wanted at a moment, seen together with its neighbours.
  function wanted(at) {
    let now = null;
    let sum = 0;
    let weight = 0;
    let shutNeighbours = 0;
    let sounding = false;
    for (const shape of shapes) {
      const off = shape.at + shape.seconds / 2 - at;
      if (off > 0.09) break;
      if (Math.abs(off) <= shape.seconds / 2 + 0.001) now = shape;
      if (Math.abs(off) <= 0.09 && shape.open > SHUT) sounding = true;
      if (Math.abs(off) > NEAR) continue;
      const share = 1 - Math.abs(off) / (NEAR * 1.3);
      sum += shape.open * share;
      weight += share;
      if (shape.open <= SHUT) shutNeighbours++;
    }
    if (!weight) return 0;
    // Shut for longer than a flicker: a pause, or the lips closed on purpose.
    if (now && now.open <= SHUT && shutNeighbours >= 2) return 0;
    return Math.max(sum / weight, sounding ? 0.1 : 0);
  }

  return {
    push({ in: delay, step, open: opens, wide: wides, loud }, now) {
      synced = true;
      opens.forEach((value, i) => shapes.push({
        at: now + (delay + i * step) / 1000, seconds: step / 1000, open: value, wide: wides[i], loud: loud[i], told: false,
      }));
      shapes.sort((a, b) => a.at - b.at);
    },
    quiet() {
      shapes = [];
      synced = false;
    },
    step(now, dt) {
      const at = now + LEAD;
      shapes = shapes.filter((shape) => shape.at + shape.seconds > at - 0.1);
      const target = wanted(at);
      let rounding = 0;
      let count = 0;
      let heard = 0;
      for (const shape of shapes) {
        if (shape.at > at + AHEAD) break;
        if (shape.open > SHUT && shape.at + shape.seconds > at - NEAR) {
          rounding += shape.wide;
          count++;
        }
        if (!shape.told && shape.at <= at) {
          shape.told = true;
          heard = Math.max(heard, shape.loud);
        }
      }
      // A spring that does not overshoot: it starts and stops softly. It closes
      // quicker than it opens.
      for (let left = Math.min(dt, 0.1); left > 1e-6;) {
        const h = Math.min(left, 1 / 120);
        const w = target < open ? 46 : 36;
        speed += (w * w * (target - open) - 2 * w * speed) * h;
        open += speed * h;
        left -= h;
      }
      open = Math.min(1, Math.max(0, open));
      wide += ((count ? rounding / count : 0) - wide) * (1 - Math.exp(-dt * 14));
      return { open, wide, loud: heard, synced, waiting: shapes.some((shape) => shape.at > at) };
    },
  };
}
