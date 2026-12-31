// A sheet from below goes away when it is wiped down, wherever the finger takes
// hold of it: at once on its head, and on its content as soon as that is at its
// top. Touch only; the sheets keep their buttons. It listens on the sheet alone,
// so that scrolling everywhere else never has to wait for this.

const SLOP = 6; // px before a touch counts as a pull
const FAR = 120; // px: let go beyond this and it closes
const FLICK = 0.45; // px per ms: a quick wipe closes it from any height

/** Whether something between the touched spot and the sheet still scrolls up. */
function scrolledDown(target, sheet) {
  for (let node = target; node; node = node.parentElement) {
    if (node.scrollTop > 0 && node.scrollHeight > node.clientHeight + 1) return true;
    if (node === sheet) break;
  }
  return false;
}

/**
 * `close` is the sheet's own way of closing. `skip` names a part that handles
 * the pull itself.
 */
export function swipeClose(sheet, close, { skip = '' } = {}) {
  let pull = null; // { x, y, far, path, on }
  let after = 0;

  const rest = () => {
    clearTimeout(after);
    sheet.getAnimations().filter((motion) => motion.id === 'swipe').forEach((motion) => motion.cancel());
    sheet.style.translate = '';
    sheet.style.transition = '';
  };

  // From where the finger left it to where it belongs, on the compositor alone.
  const glide = (from, to, duration) => {
    sheet.style.translate = `0 ${to}px`;
    const motion = sheet.animate([{ translate: `0 ${from}px` }, { translate: `0 ${to}px` }], { duration, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
    motion.id = 'swipe';
    return motion;
  };

  sheet.addEventListener('touchstart', (event) => {
    pull = null;
    if (event.touches.length !== 1) return;
    const { target } = event;
    if (skip && target.closest(skip)) return;
    // (Sliders and writing fields have their own use for a moving finger.)
    if (target.closest('input, textarea, select') || scrolledDown(target, sheet)) return;
    rest();
    const [touch] = event.touches;
    pull = { x: touch.clientX, y: touch.clientY, far: 0, path: [[event.timeStamp, 0]], on: false };
  }, { passive: true });

  sheet.addEventListener('touchmove', (event) => {
    if (!pull) return;
    const [touch] = event.touches;
    const down = touch.clientY - pull.y;
    if (!pull.on) {
      // Upwards or sideways: it is not for the sheet.
      if (event.touches.length !== 1 || down < -SLOP || Math.abs(touch.clientX - pull.x) > Math.max(SLOP, down)) { pull = null; return; }
      if (down < SLOP) {
        if (down > 0 && event.cancelable) event.preventDefault();
        return;
      }
      // Already scrolling: too late to take over.
      if (!event.cancelable) { pull = null; return; }
      pull.on = true;
      pull.y += SLOP;
      sheet.style.transition = 'none';
    }
    if (event.cancelable) event.preventDefault();
    const far = Math.max(0, touch.clientY - pull.y);
    pull.far = far;
    // (The last tenth of a second tells how quick the finger is.)
    pull.path.push([event.timeStamp, far]);
    while (pull.path.length > 2 && event.timeStamp - pull.path[0][0] > 100) pull.path.shift();
    sheet.style.translate = `0 ${far}px`;
  }, { passive: false });

  const release = (event) => {
    if (!pull?.on) { pull = null; return; }
    const { far, path } = pull;
    pull = null;
    const [[since, from], [at]] = [path[0], path.at(-1)];
    const height = sheet.offsetHeight;
    // (Held still before letting go, it was no wipe.)
    const flick = event.timeStamp - at < 100 && (far - from) / Math.max(1, at - since) > FLICK;
    if (event.type === 'touchend' && (flick || far > Math.min(FAR, height * 0.35))) {
      const out = height + 40;
      glide(far, out, 180).finished.then(() => {
        close();
        // Its own closing runs on out of sight; then it is as it was, for next time.
        after = setTimeout(rest, 380);
      }, () => {});
    } else {
      glide(far, 0, 220).finished.then(rest, () => {});
    }
  };
  sheet.addEventListener('touchend', release, { passive: true });
  sheet.addEventListener('touchcancel', release, { passive: true });
}
