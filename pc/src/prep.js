// Makes a screenshot easier to read before the text recognition sees it: grey,
// dark places turned light (black letters on white is what it knows best), and
// twice as large, because terminal letters are only a few pixels high.
// Dark or light is decided tile by tile, so that a browser beside a terminal
// comes out right on both halves.

const TILE = 32; // px
const DARK = 115; // below this a pixel counts as dark
export const MAX_PIXELS = 12_000_000; // what the recognition gets at most

/** RGBA pixels → one grey byte per pixel: black on white everywhere. */
export function greyOf(data, width, height) {
  const cols = Math.ceil(width / TILE);
  const rows = Math.ceil(height / TILE);
  const light = new Uint8ClampedArray(width * height); // as it is
  const inverse = new Uint8ClampedArray(width * height); // turned light
  const dark = new Uint32Array(cols * rows);
  const all = new Uint32Array(cols * rows);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = y * width + x;
      const r = data[p * 4];
      const g = data[p * 4 + 1];
      const b = data[p * 4 + 2];
      light[p] = 0.3 * r + 0.59 * g + 0.11 * b;
      // On black the brightest channel counts: a blue prompt is bright, too.
      inverse[p] = 255 - Math.max(r, g, b);
      const tile = Math.floor(y / TILE) * cols + Math.floor(x / TILE);
      all[tile] += 1;
      if (light[p] < DARK) dark[tile] += 1;
    }
  }
  // A tile goes with its neighbours, so that a dense word does not flip alone.
  const flip = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      let d = 0;
      let n = 0;
      for (let y = Math.max(0, r - 1); y <= Math.min(rows - 1, r + 1); y += 1) {
        for (let x = Math.max(0, c - 1); x <= Math.min(cols - 1, c + 1); x += 1) {
          d += dark[y * cols + x];
          n += all[y * cols + x];
        }
      }
      const own = dark[r * cols + c] / all[r * cols + c];
      flip[r * cols + c] = own > 0.5 && d / n > 0.35 ? 1 : 0;
    }
  }
  // Each tile's ground (most of it is ground, not letters) becomes white.
  const ground = new Uint8Array(cols * rows);
  const histogram = new Uint32Array(256);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const tile = r * cols + c;
      const from = flip[tile] ? inverse : light;
      histogram.fill(0);
      for (let y = r * TILE; y < Math.min(height, (r + 1) * TILE); y += 1) {
        for (let x = c * TILE; x < Math.min(width, (c + 1) * TILE); x += 1) histogram[from[y * width + x]] += 1;
      }
      let seen = 0;
      let level = 255;
      while (level > 0 && seen + histogram[level] < all[tile] * 0.3) {
        seen += histogram[level];
        level -= 1;
      }
      ground[tile] = level;
    }
  }
  const out = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = y * width + x;
      const tile = Math.floor(y / TILE) * cols + Math.floor(x / TILE);
      const value = flip[tile] ? inverse[p] : light[p];
      // (A ground this dark is no ground but a filled shape: left alone.)
      out[p] = ground[tile] < 90 ? value : (value * 255) / Math.max(1, ground[tile] - 6);
    }
  }
  return out;
}

export const scaleFor = (width, height, wanted = 2) => Math.min(wanted, Math.sqrt(MAX_PIXELS / (width * height)));

/** An image file → a grey canvas for the recognition. Throws if it is no picture. */
export async function prepare(blob, wanted = 0) {
  const bitmap = await createImageBitmap(blob);
  try {
    const { width, height } = bitmap;
    const source = new OffscreenCanvas(width, height);
    const pen = source.getContext('2d', { willReadFrequently: true });
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, width, height);
    pen.drawImage(bitmap, 0, 0);
    const image = pen.getImageData(0, 0, width, height);
    const grey = greyOf(image.data, width, height);
    for (let p = 0; p < grey.length; p += 1) {
      image.data[p * 4] = grey[p];
      image.data[p * 4 + 1] = grey[p];
      image.data[p * 4 + 2] = grey[p];
    }
    pen.putImageData(image, 0, 0);
    // (A small screen has small print: it is enlarged more.)
    const scale = scaleFor(width, height, wanted || (width < 1600 ? 3 : 2));
    const out = document.createElement('canvas');
    out.width = Math.round(width * scale);
    out.height = Math.round(height * scale);
    const big = out.getContext('2d');
    big.imageSmoothingQuality = 'high';
    big.drawImage(source, 0, 0, out.width, out.height);
    return out;
  } finally {
    bitmap.close();
  }
}
