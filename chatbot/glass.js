// Liquid Glass for the controls that float above the content (the messages stay
// solid). The frosting and highlights are in style.css; here the rim is made to
// bend what lies behind it, like the edge of a lens, with a map drawn to the
// exact shape of each control.

const BEZEL = 14; // width of the curved rim, px
const SHIFT = 22; // feDisplacementMap scale: at most half of it, at the very edge
const SVG = 'http://www.w3.org/2000/svg';

// Red and green say from how far right and below each pixel is taken (128: none).
// The rim takes from further inside, so the picture bulges towards the edge.
export function lensMap(width, height, radius) {
  const data = new Uint8ClampedArray(width * height * 4);
  const r = Math.min(radius, width / 2, height / 2);
  const bezel = Math.min(BEZEL, width / 3, height / 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Seen from the middle: how far past the rounded rectangle's inner core.
      const dx = x + 0.5 - width / 2;
      const dy = y + 0.5 - height / 2;
      const qx = Math.abs(dx) - (width / 2 - r);
      const qy = Math.abs(dy) - (height / 2 - r);
      const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
      const depth = r - outside - Math.min(Math.max(qx, qy), 0); // distance to the edge
      let nx = 0;
      let ny = 0;
      if (qx > 0 && qy > 0) [nx, ny] = [qx / outside, qy / outside];
      else if (qx > qy) nx = 1;
      else ny = 1;
      const bend = Math.max(0, 1 - Math.max(0, depth) / bezel) ** 2;
      const i = (y * width + x) * 4;
      data[i] = 128 - 127 * bend * nx * Math.sign(dx);
      data[i + 1] = 128 - 127 * bend * ny * Math.sign(dy);
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }
  return data;
}

export function createGlass(elements) {
  let on = false;
  const defs = document.body.appendChild(document.createElementNS(SVG, 'svg'));
  defs.setAttribute('aria-hidden', 'true');
  defs.style.cssText = 'position:absolute;width:0;height:0';
  const canvas = document.createElement('canvas');
  const filters = new Map(); // element -> { filter, size }

  function shape(element, id) {
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    if (!on || !width || !height) return;
    const known = filters.get(element);
    const size = `${width}x${height}`;
    if (known?.size !== size) {
      canvas.width = width;
      canvas.height = height;
      const radius = parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;
      // (A percentage, as on the round buttons, means a circle here.)
      const round = getComputedStyle(element).borderTopLeftRadius.endsWith('%') ? Math.min(width, height) / 2 : radius;
      canvas.getContext('2d').putImageData(new ImageData(lensMap(width, height, round), width, height), 0, 0);
      const filter = known?.filter ?? defs.appendChild(document.createElementNS(SVG, 'filter'));
      for (const [name, value] of Object.entries({
        id, x: 0, y: 0, width, height, filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB',
      })) filter.setAttribute(name, value);
      const image = document.createElementNS(SVG, 'feImage');
      for (const [name, value] of Object.entries({
        href: canvas.toDataURL(), x: 0, y: 0, width, height, result: 'lens',
      })) image.setAttribute(name, value);
      const bend = document.createElementNS(SVG, 'feDisplacementMap');
      for (const [name, value] of Object.entries({
        in: 'SourceGraphic', in2: 'lens', scale: SHIFT, xChannelSelector: 'R', yChannelSelector: 'G',
      })) bend.setAttribute(name, value);
      filter.replaceChildren(image, bend);
      filters.set(element, { filter, size });
    }
    // (Over the strong colour at the top the glass stays quiet, else it glares.)
    const tone = element.classList.contains('round') ? 'blur(5px) saturate(1.15) brightness(1.14)' : 'blur(3px) saturate(2.1) brightness(1.03)';
    element.style.backdropFilter = `url(#${id}) ${tone}`;
  }

  const shapes = new Map(elements.map((element, i) => [element, () => shape(element, `lens-${i}`)]));
  const watcher = new ResizeObserver((entries) => entries.forEach((entry) => shapes.get(entry.target)()));
  elements.forEach((element) => watcher.observe(element, { box: 'border-box' }));

  return {
    set(value) {
      on = value;
      document.body.classList.toggle('glass', on);
      for (const [element, draw] of shapes) {
        if (on) draw();
        else element.style.backdropFilter = '';
      }
    },
  };
}
