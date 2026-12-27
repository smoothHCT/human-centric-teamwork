// The figure's own life: what she does when nothing happens, how tired she is
// late at night, and how she shows that she is listening while you type.

const between = (low, high) => low + Math.random() * (high - low);

export function drowsiness(hour) {
  if (hour >= 23 || hour < 5) return 1;
  return hour === 22 ? 0.6 : 0;
}

export function greeting(hour) {
  if (hour >= 5 && hour < 11) return 'Guten Morgen! ☀️';
  if (hour >= 18 && hour < 22) return 'Guten Abend! 👋';
  if (hour >= 22 || hour < 5) return 'Noch wach? 🌙';
  return 'Hallo! 👋';
}

// Each one is something a person waiting might do.
const ACTIONS = {
  lookAside: (avatar) => {
    const side = Math.random() < 0.5 ? -1 : 1;
    avatar.glance(side * between(0.6, 1), between(-0.3, 0.3), between(1.2, 2.4));
  },
  lookUp: (avatar) => avatar.glance(between(-0.4, 0.4), -1, between(1.4, 2.2)),
  hand: (avatar) => avatar.idle('listen', 1.8),
  roll: (avatar) => avatar.idle('roll', 2.2),
  stretch: (avatar) => {
    avatar.idle('stretch', 2.6);
    avatar.closeEyes(1.6);
  },
  yawn: (avatar) => {
    avatar.idle('yawn', 2.4);
    avatar.closeEyes(2);
  },
  hop: (avatar) => avatar.idle('hop', 1.4),
  breathe: (avatar) => {
    avatar.idle('breathe', 3.4);
    avatar.closeEyes(1.4);
  },
  wink: (avatar) => avatar.wink(),
};
// What Glimm does; the others have habits of their own (see figures.js).
const USUAL = ['lookAside', 'lookAside', 'lookUp', 'hand', 'roll', 'stretch'];

/**
 * resting() says whether nothing else is going on. clock and hour are only
 * replaced in tests.
 */
export function createLife(avatar, {
  resting,
  clock = () => Date.now(),
  hour = () => new Date().getHours(),
}) {
  let quietSince = clock();
  let wait = between(12, 20); // seconds of quiet until the next idea
  let last = '';
  let lively = 1;
  let typing = 0;
  let nodded = -Infinity;
  let habits = USUAL;

  function act() {
    const tired = drowsiness(hour()) > 0;
    // Late at night anyone yawns.
    const choices = (tired ? [...habits.filter((name) => name !== 'stretch'), 'yawn'] : habits)
      .filter((name) => name !== last);
    last = choices[Math.floor(Math.random() * choices.length)];
    ACTIONS[last](avatar);
    return last;
  }

  function nod(depth) {
    if (clock() - nodded < 3500) return false;
    nodded = clock();
    avatar.nod(depth);
    return true;
  }

  // Something is happening: she stops what she was doing by herself.
  function touched() {
    quietSince = clock();
    avatar.stopIdle();
  }

  return {
    touched,

    setLively(value) { lively = value; },
    setActions(list) { habits = list ?? USUAL; },

    // Call about once a second. Returns the action taken, if any.
    tick() {
      avatar.setDrowsy(drowsiness(hour()));
      if (!resting()) {
        quietSince = clock();
        return null;
      }
      if (clock() - quietSince < (wait * 1000) / lively) return null;
      quietSince = clock();
      wait = between(14, 30);
      return act();
    },

    // While the person types: a nod after a sentence, or when they pause.
    typed(text) {
      touched();
      clearTimeout(typing);
      if (!text.trim()) return;
      if (/[.!?…]\s*$/.test(text)) nod(0.8);
      else if (text.trim().length > 12) typing = setTimeout(() => nod(0.6), 900);
    },

    // The message is on its way: "mhm".
    sent() {
      clearTimeout(typing);
      touched();
      nodded = -Infinity;
      nod(1);
    },
  };
}
