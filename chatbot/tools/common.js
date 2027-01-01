// What the screens of the tools share: the camera's picture, and how a picture
// lies on the screen.
import { h } from '../translate/ui.js';

/** A line that says where something goes: green stays here, amber leaves. */
export function privacy(words, away = false) {
  return h('p', { class: `kit-privacy${away ? ' kit-away' : ''}` }, words);
}

/** A hidden file chooser; `take(file)` for what was chosen. */
export function chooser(accept, take) {
  const input = h('input', { type: 'file', accept, hidden: true });
  input.addEventListener('change', () => {
    const [file] = input.files;
    input.value = '';
    if (file) take(file);
  });
  return input;
}

export function canvasOf(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

/** A photo from a file, upright, at most `longest` pixels a side. */
export async function loadPicture(file, longest = 2560) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
  const canvas = canvasOf(bitmap.width * scale, bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

/** Where a picture of w × h lies inside a box, shown whole: {x, y, scale, width, height}. */
export function contain(box, w, h) {
  const scale = Math.min(box.width / w, box.height / h);
  return { scale, width: w * scale, height: h * scale, x: (box.width - w * scale) / 2, y: (box.height - h * scale) / 2 };
}

/**
 * The camera in `video`. start() resolves to '' or, if it cannot be used, to
 * the words that say why.
 */
export function viewfinder(video, bridge) {
  let stream = null;
  let run = 0;
  video.muted = true;

  function stop() {
    run += 1;
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    video.srcObject = null;
  }

  return {
    stop,
    get on() { return Boolean(stream) && video.videoWidth > 0; },
    async start() {
      stop();
      const mine = run;
      if (!navigator.mediaDevices?.getUserMedia) return 'Die Kamera lässt sich hier nicht öffnen.';
      let granted = false;
      try { granted = await bridge.camera(); } catch { /* treated as no */ }
      if (mine !== run) return '';
      if (!granted) return 'Ohne Erlaubnis keine Kamera. Du kannst sie in den Einstellungen des Handys erlauben oder ein Foto wählen.';
      let next;
      try {
        next = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } } });
      } catch {
        return mine === run ? 'Keine Kamera verfügbar. Wähle ein Foto.' : '';
      }
      if (mine !== run) {
        next.getTracks().forEach((track) => track.stop());
        return '';
      }
      stream = next;
      video.srcObject = stream;
      try { await video.play(); } catch { /* autoplay does it */ }
      return '';
    },
    /** What is seen of the video in a box of this size (it fills the box), or null. */
    grab(box, longest = 1600) {
      if (!stream || !video.videoWidth || !box.width) return null;
      const fill = Math.max(box.width / video.videoWidth, box.height / video.videoHeight);
      const width = box.width / fill;
      const height = box.height / fill;
      const scale = Math.min(1, longest / Math.max(width, height));
      const canvas = canvasOf(width * scale, height * scale);
      canvas.getContext('2d').drawImage(video, (video.videoWidth - width) / 2, (video.videoHeight - height) / 2, width, height, 0, 0, canvas.width, canvas.height);
      return canvas;
    },
  };
}
