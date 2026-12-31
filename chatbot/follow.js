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

  // One Range for good: every new one stays tied to the document until it is
  // collected, and slows each change to it down.
  const range = new Range();

  // Everything after the first `said` characters, up to the end of the word.
  // Painted anew only when that has changed: a word ends, or the text was redrawn.
  function mark() {
    let left = Math.min(sent(), seconds(performance.now()) * pace);
    const walker = document.createTreeWalker(bubble, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => (node.parentElement.closest('.sources, .learned') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    let from = null;
    let offset = 0;
    let last = null;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      last = node;
      if (from) continue;
      if (left >= node.length) {
        left -= node.length;
        continue;
      }
      const space = left > 0 ? node.data.slice(Math.floor(left)).search(/\s/) : 0;
      if (space < 0) {
        left = 0;
        continue;
      }
      from = node;
      offset = Math.floor(Math.max(0, left)) + space;
    }
    if (!from) return CSS.highlights.delete('unsaid');
    if (CSS.highlights.has('unsaid') && range.startContainer === from && range.startOffset === offset
      && range.endContainer === last && range.endOffset === last.length) return;
    range.setStart(from, offset);
    range.setEnd(last, last.length);
    CSS.highlights.set('unsaid', new Highlight(range));
  }

  // (Fifteen times a second is as close as one reads along; her voice is made on
  // the phone and needs it too.)
  let looked = 0;
  function paint(time) {
    frame = requestAnimationFrame(paint);
    if (time - looked < 62) return;
    looked = time;
    mark();
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    bubble = null;
    pieces = [];
    if (can) CSS.highlights.delete('unsaid');
  }

  return {
    // Call after the words have been drawn anew, so that no frame shows them all dark.
    refresh() {
      if (bubble) mark();
    },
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
