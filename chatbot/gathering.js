// Thinking begins: the words of the question draw together into the drop of
// light that is born where the answer will stand (light.js). A picture of the
// words only, moved by transform and opacity: nothing waits for it.

const MOST = 28; // words; of a longer question the last ones
const LOOK = ['fontFamily', 'fontSize', 'fontWeight', 'fontStretch', 'letterSpacing', 'color'];

function measure(element, box) {
  const words = [];
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const style = getComputedStyle(node.parentElement);
    const look = Object.fromEntries(LOOK.map((name) => [name, style[name]]));
    const fresh = node.parentElement.classList.contains('new');
    for (const match of node.data.matchAll(/\S+/g)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const at = range.getClientRects()[0];
      // (What has scrolled out of the box is not seen, and does not fly.)
      if (!at?.width || at.bottom <= box.top + 2 || at.top >= box.bottom - 2) continue;
      words.push({
        text: match[0],
        x: at.left,
        y: at.top,
        width: at.width,
        height: at.height,
        fresh,
        look,
      });
    }
  }
  return words.slice(-MOST);
}

// The words as they stand in an element (what was heard) …
export function wordsOf(element) {
  const box = element.getBoundingClientRect();
  return box.height ? measure(element, box) : [];
}

// … or in a text field, whose words cannot be measured: a copy is laid over it.
export function wordsInField(field) {
  const box = field.getBoundingClientRect();
  // (A long pasted text is not measured word by word; it simply goes.)
  if (!box.height || !field.value.trim() || field.value.length > 1500) return [];
  const style = getComputedStyle(field);
  const copy = document.createElement('div');
  copy.textContent = field.value;
  for (const name of [...LOOK, 'lineHeight', 'padding']) copy.style[name] = style[name];
  Object.assign(copy.style, {
    position: 'fixed', left: `${box.left}px`, top: `${box.top - field.scrollTop}px`, width: `${box.width}px`,
    boxSizing: 'border-box', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', visibility: 'hidden',
  });
  document.body.append(copy);
  const words = measure(copy, box);
  copy.remove();
  return words;
}

/** to(): where the drop is born. Returns { stop() }, which lets them fade. */
export function drawTogether(words, to) {
  const layer = document.createElement('div');
  layer.className = 'gathering';
  layer.setAttribute('aria-hidden', 'true');
  const spans = words.map((word) => {
    const span = document.createElement('span');
    span.textContent = word.text;
    if (word.fresh) span.className = 'new';
    Object.assign(span.style, word.look, { left: `${word.x}px`, top: `${word.y}px`, lineHeight: `${word.height}px` });
    layer.append(span);
    return span;
  });
  document.body.append(layer);
  const frame = requestAnimationFrame(() => {
    const target = to();
    const flights = spans.map((span, i) => {
      const word = words[i];
      const x = target.x - word.x - word.width / 2;
      const y = target.y - word.y - word.height / 2;
      return span.animate([
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
        { transform: `translate(${x * 0.45}px, ${y * 0.3}px) scale(0.8)`, opacity: 0.95, offset: 0.4 },
        { transform: `translate(${x}px, ${y}px) scale(0.12)`, opacity: 0 },
      ], { duration: 520, delay: (i * 90) / spans.length, easing: 'cubic-bezier(0.45, 0, 0.35, 1)', fill: 'both' });
    });
    Promise.allSettled(flights.map((flight) => flight.finished)).then(() => layer.remove());
  });
  let stopped = false;
  return {
    stop() {
      if (stopped || !layer.isConnected) return;
      stopped = true;
      cancelAnimationFrame(frame);
      const fade = layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' });
      fade.finished.finally(() => layer.remove());
    },
  };
}
