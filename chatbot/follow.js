// Darkens the words of her answer as her voice gets to them. The phone does not
// say which word it is at, only how long each piece of sound is, so the place is
// reckoned from the seconds heard and how fast this voice speaks.

export function createFollow(sent) {
  let bubble = null;
  let pieces = []; // of sound: [from, to] in the page's clock, ms
  let pace = 14; // characters a second; learned from each answer
  let frame = 0;
  const can = typeof Highlight === 'function' && Boolean(globalThis.CSS?.highlights);

  const seconds = (now) => pieces.reduce((all, [from, to]) => all + Math.max(0, Math.min(now, to) - from), 0) / 1000;

  // Everything after the first `said` characters, up to the end of the word.
  function paint() {
    frame = requestAnimationFrame(paint);
    let left = Math.min(sent(), seconds(performance.now()) * pace);
    const walker = document.createTreeWalker(bubble, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => (node.parentElement.closest('.sources, .learned') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const range = new Range();
    let started = false;
    let last = null;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      last = node;
      if (started) continue;
      if (left >= node.length) {
        left -= node.length;
        continue;
      }
      const space = left > 0 ? node.data.slice(Math.floor(left)).search(/\s/) : 0;
      if (space < 0) {
        left = 0;
        continue;
      }
      range.setStart(node, Math.floor(Math.max(0, left)) + space);
      started = true;
    }
    if (!started) return CSS.highlights.delete('unsaid');
    range.setEnd(last, last.length);
    CSS.highlights.set('unsaid', new Highlight(range));
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    bubble = null;
    pieces = [];
    if (can) CSS.highlights.delete('unsaid');
  }

  return {
    start(element) {
      stop();
      if (!can) return;
      bubble = element;
      frame = requestAnimationFrame(paint);
    },
    // One piece of sound starts `wait` ms from now and lasts `length` ms.
    sound(wait, length) {
      if (!bubble) return;
      const from = Math.max(performance.now() + wait, pieces.at(-1)?.[1] ?? 0);
      pieces.push([from, from + length]);
    },
    finish() {
      if (!bubble) return;
      const heard = seconds(performance.now());
      if (heard > 3) pace = Math.min(20, Math.max(10, sent() / heard));
      stop();
    },
    stop,
  };
}
