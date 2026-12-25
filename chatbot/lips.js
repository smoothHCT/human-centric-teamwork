// Follows what the sound of the voice says the mouth does (see Mouth.kt in the
// app), in step with what is heard: each shape arrives with the time until its
// sound leaves the speaker.

const LEAD = 0.035; // the lips move this much early, which the easing eats up

export function createLips() {
  let queue = [];
  let target = { open: 0, wide: 0 };
  let until = -Infinity; // the last shape holds until here
  let synced = false; // this voice tells what the mouth does
  let open = 0;
  let wide = 0;

  return {
    push({ in: delay, step, open: opens, wide: wides, loud }, now) {
      synced = true;
      opens.forEach((value, i) => queue.push({
        at: now + (delay + i * step) / 1000, seconds: step / 1000, open: value, wide: wides[i], loud: loud[i],
      }));
    },
    quiet() {
      queue = [];
      until = -Infinity;
      synced = false;
    },
    step(now, dt) {
      let heard = 0;
      while (queue.length && queue[0].at <= now + LEAD) {
        const shape = queue.shift();
        target = shape;
        until = shape.at + shape.seconds + 0.02;
        heard = Math.max(heard, shape.loud);
      }
      if (now + LEAD > until) target = { open: 0, wide: 0 };
      // Lips close quicker than they open.
      open += (target.open - open) * (1 - Math.exp(-dt * (target.open < open ? 40 : 28)));
      wide += (target.wide - wide) * (1 - Math.exp(-dt * 18));
      return { open, wide, loud: heard, synced, waiting: queue.length > 0 };
    },
  };
}
