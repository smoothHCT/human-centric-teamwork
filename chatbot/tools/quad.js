// Finding a sheet of paper in a picture and laying it flat. Plain arithmetic on
// pixels ({data: RGBA, width, height}), no canvas and no page: tests/unit/tools.mjs
// runs it in node.
//
// Finding is a guess that is often right on a sheet that stands out from what it
// lies on, and the person can always pull the corners where they belong.

/** The whole picture, a little inside its edges: where nothing was found. */
export const inset = (width, height, by = 0.05) => {
  const x = width * by;
  const y = height * by;
  return [[x, y], [width - x, y], [width - x, height - y], [x, height - y]];
};

// Brightness, with colour counted against it: paper is light and pale.
function paleness({ data, width, height }) {
  const out = new Float32Array(width * height);
  for (let i = 0; i < out.length; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    out[i] = Math.max(0, 0.299 * r + 0.587 * g + 0.114 * b - 0.5 * (Math.max(r, g, b) - Math.min(r, g, b)));
  }
  return out;
}

// The mean of a square round each point, across and then down.
function blurred(values, width, height, radius) {
  const pass = (from, count, lines, at) => {
    const out = new Float32Array(from.length);
    for (let line = 0; line < lines; line++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += from[at(line, Math.min(count - 1, Math.max(0, k)))];
      for (let i = 0; i < count; i++) {
        out[at(line, i)] = sum / (radius * 2 + 1);
        sum += from[at(line, Math.min(count - 1, i + radius + 1))] - from[at(line, Math.max(0, i - radius))];
      }
    }
    return out;
  };
  const across = pass(values, width, height, (y, x) => y * width + x);
  return pass(across, height, width, (x, y) => y * width + x);
}

// The threshold that best parts the values into two groups (Otsu).
function otsu(values) {
  const tally = new Uint32Array(256);
  for (const value of values) tally[Math.min(255, value | 0)]++;
  let total = 0;
  for (let i = 0; i < 256; i++) total += i * tally[i];
  let seen = 0;
  let sum = 0;
  let best = 0;
  let at = 127;
  for (let i = 0; i < 256; i++) {
    seen += tally[i];
    if (!seen || seen === values.length) continue;
    sum += i * tally[i];
    const apart = (sum / seen - (total - sum) / (values.length - seen)) ** 2 * seen * (values.length - seen);
    if (apart > best) {
      best = apart;
      at = i;
    }
  }
  return at;
}

// Where the picture changes sharply.
function edges(values, width, height) {
  const out = new Float32Array(values.length);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const dx = values[i - width + 1] + 2 * values[i + 1] + values[i + width + 1] - values[i - width - 1] - 2 * values[i - 1] - values[i + width - 1];
      const dy = values[i + width - 1] + 2 * values[i + width] + values[i + width + 1] - values[i - width - 1] - 2 * values[i - width] - values[i - width + 1];
      out[i] = Math.hypot(dx, dy) / 4;
    }
  }
  return out;
}

// Each point of a mask grown (on) or shrunk (off) by one.
function step(mask, width, height, on) {
  const out = mask.slice();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (mask[i] === on) continue;
      if ((x > 0 && mask[i - 1] === on) || (x < width - 1 && mask[i + 1] === on) || (y > 0 && mask[i - width] === on) || (y < height - 1 && mask[i + width] === on)) out[i] = on;
    }
  }
  return out;
}

// The connected pieces of a mask, the largest first: {size, border}.
function pieces(mask, width, height) {
  const seen = new Uint8Array(mask.length);
  const found = [];
  const stack = new Int32Array(mask.length);
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    let top = 0;
    stack[top++] = start;
    seen[start] = 1;
    let size = 0;
    const border = [];
    while (top) {
      const i = stack[--top];
      const x = i % width;
      const y = (i - x) / width;
      size++;
      let edge = false;
      for (const [n, ok] of [[i - 1, x > 0], [i + 1, x < width - 1], [i - width, y > 0], [i + width, y < height - 1]]) {
        if (!ok || !mask[n]) {
          edge = true;
        } else if (!seen[n]) {
          seen[n] = 1;
          stack[top++] = n;
        }
      }
      if (edge) border.push([x, y]);
    }
    found.push({ size, border });
  }
  return found.sort((a, b) => b.size - a.size).slice(0, 3);
}

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

function hull(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (sorted.length < 4) return sorted;
  const half = (list) => {
    const out = [];
    for (const p of list) {
      while (out.length > 1 && cross(out.at(-2), out.at(-1), p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

export const areaOf = (quad) => Math.abs(quad.reduce((sum, p, i) => {
  const q = quad[(i + 1) % quad.length];
  return sum + p[0] * q[1] - q[0] * p[1];
}, 0)) / 2;

// The four points of the outline that hold the most between them.
function corners(outline) {
  const points = [...outline];
  // The flattest points go until few are left to try.
  while (points.length > 22) {
    let least = Infinity;
    let at = 0;
    for (let i = 0; i < points.length; i++) {
      const size = Math.abs(cross(points[(i + points.length - 1) % points.length], points[i], points[(i + 1) % points.length]));
      if (size < least) {
        least = size;
        at = i;
      }
    }
    points.splice(at, 1);
  }
  let best = null;
  let most = 0;
  const n = points.length;
  for (let a = 0; a < n - 3; a++) {
    for (let b = a + 1; b < n - 2; b++) {
      for (let c = b + 1; c < n - 1; c++) {
        for (let d = c + 1; d < n; d++) {
          const size = areaOf([points[a], points[b], points[c], points[d]]);
          if (size > most) {
            most = size;
            best = [points[a], points[b], points[c], points[d]];
          }
        }
      }
    }
  }
  return best;
}

/** Top left, top right, bottom right, bottom left. */
export function ordered(quad) {
  const cx = quad.reduce((s, p) => s + p[0], 0) / 4;
  const cy = quad.reduce((s, p) => s + p[1], 0) / 4;
  const round = [...quad].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  const first = round.reduce((best, p, i) => (p[0] + p[1] < round[best][0] + round[best][1] ? i : best), 0);
  return [0, 1, 2, 3].map((i) => round[(first + i) % 4]);
}

// Nothing that folds over or comes to a point is a sheet.
export function sheetLike(quad) {
  let turn = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[(i + 3) % 4];
    const b = quad[i];
    const c = quad[(i + 1) % 4];
    const side = cross(a, b, c);
    if (!side || (turn && Math.sign(side) !== turn)) return false;
    turn = Math.sign(side);
    const u = [a[0] - b[0], a[1] - b[1]];
    const v = [c[0] - b[0], c[1] - b[1]];
    const angle = Math.acos((u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v))) * (180 / Math.PI);
    if (angle < 45 || angle > 135) return false;
  }
  return true;
}

// How much of the four sides lies on a change in the picture.
function support(quad, edge, width, height, strong) {
  let on = 0;
  let all = 0;
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = quad[i];
    const [bx, by] = quad[(i + 1) % 4];
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const nx = -(by - ay) / length;
    const ny = (bx - ax) / length;
    for (let k = 3; k < 40; k++) {
      const t = k / 42;
      all++;
      for (let off = -3; off <= 3; off++) {
        const x = Math.round(ax + (bx - ax) * t + nx * off);
        const y = Math.round(ay + (by - ay) * t + ny * off);
        if (x >= 0 && y >= 0 && x < width && y < height && edge[y * width + x] > strong) {
          on++;
          break;
        }
      }
    }
  }
  return on / all;
}

/**
 * The sheet in `image` (best about 300 to 500 pixels on the long side):
 * its four corners in the image's pixels, or null.
 */
export function findSheet(image) {
  const { width, height } = image;
  const pale = blurred(paleness(image), width, height, 1);
  const edge = edges(pale, width, height);
  // "Strong": well above what the grain of a table gives.
  const sorted = Float32Array.from(edge).sort();
  const strong = Math.max(9, Math.min(40, sorted[Math.floor(sorted.length * 0.9)]));

  const masks = [];
  // Lighter than what is round it.
  const cut = otsu(pale);
  let light = Uint8Array.from(pale, (value) => (value > cut ? 1 : 0));
  light = step(step(step(step(light, width, height, 0), width, height, 0), width, height, 1), width, height, 1);
  masks.push(light);
  // Fenced in by edges: everything that cannot be walked to from the rim.
  let wall = Uint8Array.from(edge, (value) => (value > strong ? 1 : 0));
  wall = step(wall, width, height, 1);
  const outside = new Uint8Array(wall.length);
  const stack = [];
  const visit = (i) => {
    if (!outside[i] && !wall[i]) {
      outside[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < width; x++) {
    visit(x);
    visit((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    visit(y * width);
    visit(y * width + width - 1);
  }
  while (stack.length) {
    const i = stack.pop();
    const x = i % width;
    if (x > 0) visit(i - 1);
    if (x < width - 1) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i < wall.length - width) visit(i + width);
  }
  masks.push(Uint8Array.from(outside, (value) => (value ? 0 : 1)));

  let best = null;
  let mark = 0;
  for (const mask of masks) {
    for (const piece of pieces(mask, width, height)) {
      if (piece.size < width * height * 0.12) continue;
      const found = corners(hull(piece.border));
      if (!found) continue;
      const quad = ordered(found);
      const share = areaOf(quad) / (width * height);
      if (share < 0.15 || share > 0.97 || !sheetLike(quad)) continue;
      // Does the piece fill the four-cornered shape, and do its sides lie on edges?
      const fill = Math.min(piece.size / areaOf(quad), areaOf(quad) / piece.size);
      const held = support(quad, edge, width, height, strong * 0.6);
      if (fill < 0.72 || held < 0.45) continue;
      const score = Math.sqrt(share) * fill * fill * held;
      if (score > mark) {
        mark = score;
        best = quad;
      }
    }
  }
  return best;
}

// ------------------------------------------------------------- laying it flat

const A4 = Math.SQRT2;

/** The size of the flat sheet, from the lengths of its sides. */
export function flatSize([tl, tr, br, bl], longest = 2200) {
  const length = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let w = Math.max(length(tl, tr), length(bl, br));
  let h = Math.max(length(tl, bl), length(tr, br));
  // Close to the proportions of A4, it is taken to be A4.
  const ratio = Math.max(w, h) / Math.min(w, h);
  if (Math.abs(ratio - A4) < 0.11) {
    if (h >= w) h = w * A4;
    else w = h * A4;
  }
  const scale = Math.min(1, longest / Math.max(w, h));
  return [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
}

// The eight numbers that carry a point of the flat sheet into the picture.
export function homography(from, to) {
  const rows = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i];
    const [u, v] = to[i];
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    rows.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let col = 0; col < 8; col++) {
    let pivot = col;
    for (let r = col + 1; r < 8; r++) if (Math.abs(rows[r][col]) > Math.abs(rows[pivot][col])) pivot = r;
    [rows[col], rows[pivot]] = [rows[pivot], rows[col]];
    for (let r = 0; r < 8; r++) {
      if (r === col || !rows[r][col]) continue;
      const factor = rows[r][col] / rows[col][col];
      for (let c = col; c < 9; c++) rows[r][c] -= factor * rows[col][c];
    }
  }
  return rows.map((row, i) => row[8] / row[i]);
}

/** The part of `image` inside `quad`, as a flat sheet of [width, height]. */
export function flatten(image, quad, [width, height] = flatSize(quad)) {
  const [a, b, c, d, e, f, g, h] = homography([[0, 0], [width, 0], [width, height], [0, height]], quad);
  const out = new Uint8ClampedArray(width * height * 4);
  const { data } = image;
  const maxX = image.width - 1.001;
  const maxY = image.height - 1.001;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const w = g * (x + 0.5) + h * (y + 0.5) + 1;
      const u = Math.min(maxX, Math.max(0, (a * (x + 0.5) + b * (y + 0.5) + c) / w - 0.5));
      const v = Math.min(maxY, Math.max(0, (d * (x + 0.5) + e * (y + 0.5) + f) / w - 0.5));
      const left = u | 0;
      const top = v | 0;
      const s = u - left;
      const t = v - top;
      const i = (top * image.width + left) * 4;
      const j = i + image.width * 4;
      const o = (y * width + x) * 4;
      for (let k = 0; k < 3; k++) {
        out[o + k] = (data[i + k] * (1 - s) + data[i + 4 + k] * s) * (1 - t) + (data[j + k] * (1 - s) + data[j + 4 + k] * s) * t;
      }
      out[o + 3] = 255;
    }
  }
  return { data: out, width, height };
}

/**
 * Evens out the light: what is paper becomes white, shadows go. With `black`
 * only ink and paper are left.
 */
export function brighten(image, { black = false } = {}) {
  const { data, width, height } = image;
  // The paper's own brightness, place by place, on a coarse grid: the lightest
  // of each cell, then of its neighbours, so that a thick letter does not count.
  const cell = Math.max(8, Math.round(Math.max(width, height) / 64));
  const across = Math.ceil(width / cell);
  const down = Math.ceil(height / cell);
  let paper = new Float32Array(across * down);
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4;
      const light = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const at = Math.floor(y / cell) * across + Math.floor(x / cell);
      if (light > paper[at]) paper[at] = light;
    }
  }
  const grown = paper.slice();
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; x++) {
      for (let k = -1; k <= 1; k++) {
        for (let m = -1; m <= 1; m++) {
          const nx = Math.min(across - 1, Math.max(0, x + m));
          const ny = Math.min(down - 1, Math.max(0, y + k));
          grown[y * across + x] = Math.max(grown[y * across + x], paper[ny * across + nx]);
        }
      }
    }
  }
  paper = blurred(grown, across, down, 1);
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < height; y++) {
    const gy = Math.min(down - 1.001, Math.max(0, y / cell - 0.5));
    const top = gy | 0;
    const t = gy - top;
    const below = Math.min(down - 1, top + 1);
    for (let x = 0; x < width; x++) {
      const gx = Math.min(across - 1.001, Math.max(0, x / cell - 0.5));
      const left = gx | 0;
      const s = gx - left;
      const right = Math.min(across - 1, left + 1);
      const white = (paper[top * across + left] * (1 - s) + paper[top * across + right] * s) * (1 - t)
        + (paper[below * across + left] * (1 - s) + paper[below * across + right] * s) * t;
      // (A dark page stays a dark page: nothing is blown up without end.)
      const gain = 255 / Math.max(90, white * 0.96);
      const i = (y * width + x) * 4;
      if (black) {
        const light = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) * gain;
        out[i] = out[i + 1] = out[i + 2] = (light - 165) * 4 + 128;
      } else {
        // A little more contrast: ink darker, paper white.
        for (let k = 0; k < 3; k++) out[i + k] = (data[i + k] * gain - 40) * 1.19;
      }
      out[i + 3] = 255;
    }
  }
  return { data: out, width, height };
}
