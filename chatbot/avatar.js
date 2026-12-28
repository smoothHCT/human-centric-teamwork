// The figure: a gradient bust with glowing eyes, rendered with plain WebGL2.
// Its hands are in hands.js. All measurements are in the pixel space of the 1600×1080 design reference:
// x is the offset from the centre line, py grows downwards.

import { createHands } from './hands.js';
import { createLips } from './lips.js';
import { createFace } from './face.js';
import { FIGURES } from './figures.js';

const CENTER_PY = 600;
const CAMERA = 1500;
const HEAD_PIVOT = 470;
const NECK_PIVOT = 700;
const VIEW = { halfWidth: 480, top: 70, bottom: 1085 };

// ---------------------------------------------------------------- geometry

// [py, half width, front depth, back depth]
const HEAD = [
  [130, 0, -5, -5], [132, 31, 22, -32], [143, 62, 52, -68], [156, 86, 76, -90],
  [180, 114, 105, -118], [204, 131, 124, -137], [228, 145, 138, -152],
  [252, 152, 148, -163], [276, 157, 155, -166], [300, 158, 158, -165],
  [324, 156, 159, -161], [348, 153, 160, -153], [372, 149, 160, -142],
  [396, 145, 160, -128], [420, 139, 158, -106], [444, 131, 156, -82],
  [468, 122, 154, -58], [492, 110, 150, -28], [516, 95, 145, 2],
  [540, 72, 136, 30], [552, 59, 128, 44], [564, 43, 118, 62],
  [574, 24, 106, 76], [580, 0, 92, 92],
];

// [py, half width, half depth]
const BODY = [
  [440, 80, 72], [500, 84, 74], [540, 88, 75], [580, 89, 76], [600, 91, 77],
  [625, 93, 79], [650, 98, 82], [675, 113, 89], [700, 147, 100],
  [725, 190, 112], [750, 242, 122], [775, 300, 132], [800, 355, 142],
  [825, 385, 149], [850, 402, 155], [875, 411, 158], [900, 415, 160],
  [1000, 416, 163], [1090, 416, 165],
];

// Catmull-Rom through a table keyed on its first column.
function sample(table, py) {
  let i = 0;
  while (i < table.length - 2 && table[i + 1][0] < py) i++;
  const p1 = table[i], p2 = table[i + 1];
  const p0 = table[i - 1] || p1, p3 = table[i + 2] || p2;
  const h = p2[0] - p1[0];
  const t = Math.min(1, Math.max(0, (py - p1[0]) / h));
  return p1.slice(1).map((_, k) => {
    const c = k + 1;
    const m1 = (p2[c] - p0[c]) / (p2[0] - p0[0] || 1) * h;
    const m2 = (p3[c] - p1[c]) / (p3[0] - p1[0] || 1) * h;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[c] + (t3 - 2 * t2 + t) * m1 +
      (-2 * t3 + 3 * t2) * p2[c] + (t3 - t2) * m2;
  });
}

// Builds a closed tube from horizontal elliptic cross sections.
function loft(rows, segments, section) {
  const positions = [];
  for (const py of rows) {
    const { rx, cz, rz } = section(py);
    for (let s = 0; s <= segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      positions.push(Math.sin(a) * rx, CENTER_PY - py, cz + Math.cos(a) * rz);
    }
  }
  const stride = segments + 1;
  const indices = [];
  for (let r = 0; r < rows.length - 1; r++) {
    for (let s = 0; s < segments; s++) {
      const a = r * stride + s, b = a + stride;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  // Smooth normals from the surface tangents.
  const at = (r, s) => {
    const i = (r * stride + s) * 3;
    return [positions[i], positions[i + 1], positions[i + 2]];
  };
  const normals = [];
  for (let r = 0; r < rows.length; r++) {
    for (let s = 0; s <= segments; s++) {
      const left = at(r, (s - 1 + segments) % segments);
      const right = at(r, (s + 1) % segments);
      const up = at(Math.max(0, r - 1), s);
      const down = at(Math.min(rows.length - 1, r + 1), s);
      const u = right.map((v, k) => v - left[k]);
      const v = up.map((w, k) => w - down[k]);
      // u × v points away from the axis.
      const n = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ];
      let len = Math.hypot(...n);
      if (len < 1e-4) { n[0] = 0; n[1] = r === 0 ? 1 : -1; n[2] = 0; len = 1; }
      normals.push(n[0] / len, n[1] / len, n[2] / len);
    }
  }
  return { positions, normals, indices };
}

function headMesh() {
  const rows = [];
  const count = 90;
  for (let i = 0; i <= count; i++) {
    // Cosine spacing keeps crown and chin round.
    rows.push(130 + (580 - 130) * (1 - Math.cos((i / count) * Math.PI)) / 2);
  }
  // Smooth out measuring noise in the profile, leaving the two poles alone.
  const profile = rows.map((py) => sample(HEAD, py));
  for (let pass = 0; pass < 24; pass++) {
    const before = profile.map((values) => values.slice());
    for (let i = 5; i <= count - 5; i++) {
      profile[i] = before[i].map((v, k) => (before[i - 1][k] + 2 * v + before[i + 1][k]) / 4);
    }
  }
  return loft(rows, 96, (py) => {
    const [rx, front, back] = profile[rows.indexOf(py)];
    return { rx: Math.max(0, rx), cz: (front + back) / 2, rz: Math.max(0, (front - back) / 2) };
  });
}

function bodyMesh() {
  const rows = [];
  for (let py = 440; py <= 1090; py += 5) rows.push(py);
  return loft(rows, 120, (py) => {
    const [rx, rz] = sample(BODY, py);
    return { rx, rz, cz: -5 };
  });
}

// ----------------------------------------------------------------- colours

const HEAD_STOPS = [
  [130, '#dccbe0'], [170, '#c796b9'], [200, '#c0799e'], [230, '#c96d8e'],
  [260, '#d86a81'], [290, '#e76b78'], [320, '#f76b70'], [350, '#fd7065'],
  [380, '#fe7557'], [410, '#fc7a4d'], [440, '#fd8342'], [470, '#fe8c37'],
  [500, '#ff9d2e'], [530, '#ffb824'], [560, '#fdd71c'], [580, '#ffe414'],
];

const RIM_STOPS = [
  [130, '#e9dbe8'], [240, '#f4c6bb'], [330, '#fdc383'], [430, '#fecb4a'],
  [520, '#fee020'], [600, '#ffdc3c'], [690, '#ffd45c'], [760, '#e8d4cc'],
  [820, '#e4e2f4'], [950, '#e2edf5'], [1085, '#ffffff'],
];

// Torso colour field: nine columns (x = -360 … 360) per row.
const fill = (c) => Array(9).fill(c);
const BODY_GRID = [
  [540, fill('#ffc21c')],
  [590, fill('#fd962f')],
  [650, fill('#ff8a2f')],
  [690, ['#fd8530', '#fd8530', '#fd8530', '#fc7f32', '#fc822f', '#fd9030', '#fda035', '#fda035', '#fda035']],
  [730, ['#e6b4c3', '#e6b4c3', '#d795a8', '#e17e5e', '#e88345', '#e6a74d', '#e5c08a', '#e5c08a', '#e5c08a']],
  [780, ['#c5afda', '#c5afda', '#ba85ad', '#c37c7a', '#cb8d65', '#cea663', '#cbb08b', '#d2c1cd', '#d2c1cd']],
  [830, ['#c6cbe3', '#a196cb', '#a485b2', '#b18a98', '#ba9985', '#bead7b', '#b8af91', '#b2aabc', '#c8c8e6']],
  [880, ['#b6c5de', '#9da3ce', '#9f97bc', '#a79ba8', '#b1a89a', '#b7b892', '#b5bca2', '#afb4c1', '#bec7df']],
  [940, ['#c2d5e6', '#abbfd8', '#a6b3ca', '#a9b3bd', '#b0bcb3', '#b7c6b1', '#b9cdbb', '#b9cdd0', '#c9dae4']],
  [1000, ['#d9e7f0', '#c3d8e4', '#b8cdd9', '#b6ccd0', '#bad1c9', '#bfd6ca', '#c4dbd3', '#cee3df', '#e0eef0']],
  [1050, ['#f6f9fc', '#dbebf1', '#cce0e6', '#c9dddf', '#cbe1dc', '#cde2de', '#d4e7e6', '#e1eeee', '#f7fbfb']],
  [1090, fill('#ffffff')],
];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mixHex = (a, b, t) => '#' + rgb(a).map((v, k) => Math.round(v + (rgb(b)[k] - v) * t).toString(16).padStart(2, '0')).join('');

// A figure's colours of head and edge (Glimm's where it has none of its own).
export const colourStops = (look) => ({
  head: look.head ?? HEAD_STOPS,
  rim: look.rim ? [...look.rim, ...RIM_STOPS.slice(look.rim.length)] : RIM_STOPS,
});
// The same, ready for the graphics chip.
const coloursOf = (look) => [
  [1, ramp(1, colourStops(look).head)],
  [1, ramp(1, colourStops(look).rim)],
  [33, bodyColours(look.neck)],
];

/**
 * The head of a figure seen from the front, for a still picture: the same
 * profile and the same changes of shape as the vertex shader makes. Returns an
 * SVG path in design units (x from the middle, py downwards), and where eyes go.
 */
export function headOutline({ form, crown, eyes }) {
  const [wide, tall, taper] = form;
  const [at, width, height, both] = crown;
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  const step = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const rows = [];
  for (let py = 130; py <= 580; py += 2) rows.push([py, Math.max(0, sample(HEAD, py)[0])]);
  const x = (half, py) => half * wide * (1 + taper * clamp((CENTER_PY - py - 219) / 200));
  const y = (px, py) => {
    const t = ((both ? Math.abs(px) : px) - at) / width;
    const up = CENTER_PY - py;
    return CENTER_PY - (20 + (up + height * Math.exp(-t * t) * step(370, 465, up) - 20) * tall);
  };
  // Column by column: the highest and the lowest point of the surface there.
  const reach = Math.max(...rows.map(([py, half]) => x(half, py)));
  const top = [], bottom = [];
  for (let i = 0; i <= 96; i++) {
    const px = -reach + (2 * reach * i) / 96;
    const inside = rows.filter(([py, half]) => x(half, py) >= Math.abs(px) - 0.01);
    if (!inside.length) continue;
    top.push([px, Math.min(...inside.map(([py]) => y(px, py)))]);
    bottom.push([px, Math.max(...inside.map(([py]) => y(px, py)))]);
  }
  const points = [...top, ...bottom.reverse()].map(([px, py]) => `${px.toFixed(1)} ${py.toFixed(1)}`);
  const eyeY = CENTER_PY - (20 + (CENTER_PY - 381 - 20) * tall);
  return { path: `M${points.join('L')}Z`, eyeX: eyes[3] * wide, eyeY, eyeW: eyes[0], eyeH: eyes[1] * tall };
}

// Resamples stops into an evenly spaced texture covering py 130 … 1090.
const RAMP_TOP = 130, RAMP_BOTTOM = 1090, RAMP_ROWS = 193;

function ramp(columns, stops) {
  const data = new Uint8Array(columns * RAMP_ROWS * 4);
  for (let r = 0; r < RAMP_ROWS; r++) {
    const py = RAMP_TOP + (r / (RAMP_ROWS - 1)) * (RAMP_BOTTOM - RAMP_TOP);
    let i = 0;
    while (i < stops.length - 2 && stops[i + 1][0] < py) i++;
    const [a, ca] = stops[i], [b, cb] = stops[i + 1];
    const t = Math.min(1, Math.max(0, (py - a) / (b - a)));
    for (let c = 0; c < columns; c++) {
      const from = rgb(Array.isArray(ca) ? ca[c] : ca);
      const to = rgb(Array.isArray(cb) ? cb[c] : cb);
      const o = (r * columns + c) * 4;
      for (let k = 0; k < 3; k++) data[o + k] = from[k] + (to[k] - from[k]) * t;
      data[o + 3] = 255;
    }
  }
  return data;
}

// Box blur (run twice ≈ Gaussian) so the sampled torso colours melt together.
function blur(data, width, rx, ry) {
  const source = data.slice();
  for (let y = 0; y < RAMP_ROWS; y++) {
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0];
      let count = 0;
      for (let j = Math.max(0, y - ry); j <= Math.min(RAMP_ROWS - 1, y + ry); j++) {
        for (let i = Math.max(0, x - rx); i <= Math.min(width - 1, x + rx); i++) {
          for (let k = 0; k < 3; k++) sum[k] += source[(j * width + i) * 4 + k];
          count++;
        }
      }
      for (let k = 0; k < 3; k++) data[(y * width + x) * 4 + k] = sum[k] / count;
    }
  }
  return data;
}

// neck: the three colours of another figure, from the chin down to the shoulders.
function bodyColours(neck) {
  let grid = BODY_GRID;
  if (neck) {
    const [chin, throat, base] = neck;
    const soft = mixHex(base, '#d9c3dc', 0.6);
    grid = BODY_GRID.map((row, i) => (i < 6 ? [row[0], fill([chin, throat, base, base, soft, '#c4b4dc'][i])] : row));
  }
  // Widen the nine columns to 33 before blurring.
  const wide = grid.map(([py, row]) => [py, Array.from({ length: 33 }, (_, i) => {
    const at = i / 4, a = Math.floor(at), b = Math.min(8, a + 1), t = at - a;
    const from = rgb(row[a]), to = rgb(row[b]);
    return '#' + from.map((v, k) => Math.round(v + (to[k] - v) * t).toString(16).padStart(2, '0')).join('');
  })]);
  return blur(blur(ramp(33, wide), 33, 2, 5), 33, 2, 5);
}

// ----------------------------------------------------------------- shaders

const VERTEX = `#version 300 es
in vec3 position;
in vec3 normal;
uniform bool isHead;
uniform vec3 headRot;   // yaw, pitch, roll
uniform vec3 mouth;      // see the fragment shader
uniform vec3 neckRot;
uniform float torsoYaw;
uniform float breath;
uniform vec2 shoulders;  // lift on the viewer's left and right
uniform vec2 viewScale;
uniform float viewShift;
uniform vec4 form;       // head: width, height, taper, unused
uniform vec4 crown;      // bump: where, how wide, how high, 1 = one on each side
out vec3 vObject;
out vec3 vNormal;
out vec3 vView;

mat3 rotation(vec3 a) {
  float cy = cos(a.x), sy = sin(a.x), cp = cos(a.y), sp = sin(a.y), cr = cos(a.z), sr = sin(a.z);
  mat3 yaw = mat3(cy, 0.0, -sy,  0.0, 1.0, 0.0,  sy, 0.0, cy);
  mat3 pitch = mat3(1.0, 0.0, 0.0,  0.0, cp, sp,  0.0, -sp, cp);
  mat3 roll = mat3(cr, sr, 0.0,  -sr, cr, 0.0,  0.0, 0.0, 1.0);
  return roll * yaw * pitch;
}

void main() {
  float py = ${CENTER_PY.toFixed(1)} - position.y;
  vec3 p = position;
  vec3 n = normal;

  if (isHead) {
    // The chin goes down a little with the open mouth.
    p.y -= 11.0 * mouth.x * mouth.y * smoothstep(455.0, 545.0, py);
    p.x *= form.x * (1.0 + form.z * clamp((p.y - 219.0) / 200.0, -1.0, 1.0));
    float t = (mix(p.x, abs(p.x), crown.w) - crown.x) / crown.y;
    p.y += crown.z * exp(-t * t) * smoothstep(370.0, 465.0, p.y);
    p.y = 20.0 + (p.y - 20.0) * form.y;
    n /= vec3(form.x, form.y, 1.0);
    vec3 pivot = vec3(0.0, ${(CENTER_PY - HEAD_PIVOT).toFixed(1)}, 20.0);
    mat3 m = rotation(headRot);
    p = m * (p - pivot) + pivot;
    n = m * n;
  }

  // The neck bends with the head and fades out towards the shoulders.
  float w = isHead ? 1.0 : 1.0 - smoothstep(500.0, 760.0, py);
  vec3 base = vec3(0.0, ${(CENTER_PY - NECK_PIVOT).toFixed(1)}, -5.0);
  mat3 bend = rotation(neckRot * w);
  p = bend * (p - base) + base;
  n = bend * n;

  // The shoulders rise and drop with the gestures; the neck stays.
  float band = smoothstep(620.0, 760.0, py) * (1.0 - smoothstep(860.0, 1060.0, py));
  if (!isHead) p.y += band * (shoulders.x * smoothstep(40.0, 300.0, -position.x) + shoulders.y * smoothstep(40.0, 300.0, position.x));

  // Slight turn and breathing of the whole bust.
  mat3 turn = rotation(vec3(torsoYaw, 0.0, 0.0));
  p = turn * p;
  n = turn * n;
  p.y += breath * (1.0 - smoothstep(700.0, 1085.0, py));

  float s = ${CAMERA.toFixed(1)} / (${CAMERA.toFixed(1)} - p.z);
  vObject = position;
  vNormal = n;
  vView = vec3(-p.xy, ${CAMERA.toFixed(1)} - p.z);
  gl_Position = vec4(p.x * s * viewScale.x, (p.y * s + viewShift) * viewScale.y, -p.z / 1000.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 vObject;
in vec3 vNormal;
in vec3 vView;
uniform bool isHead;
uniform sampler2D headRamp;
uniform sampler2D rimRamp;
uniform sampler2D bodyRamp;
uniform vec2 blink;      // left, right: 0 open … 1 closed
uniform float smile;
uniform float sad;
uniform float eyeScale;
uniform float warmth;    // extra glow while speaking
uniform vec3 mouth;      // there at all and how far open (0 … 1), round -1 … 1 spread
uniform vec2 gaze;       // where the eyes have wandered to
out vec4 color;
uniform vec4 eyes;       // half width, half height, tilt, half distance
uniform float wink;      // how much smaller the eye on the viewer's right is
uniform vec3 glint;      // what the edges light up in while she speaks

float rampV(float py) {
  float t = clamp((py - ${RAMP_TOP.toFixed(1)}) / ${(RAMP_BOTTOM - RAMP_TOP).toFixed(1)}, 0.0, 1.0);
  return (t * ${(RAMP_ROWS - 1).toFixed(1)} + 0.5) / ${RAMP_ROWS.toFixed(1)};
}

// Signed distance to one eye, including lids.
float eye(vec2 p, float side, float closed) {
  p -= vec2(side * eyes.w, 0.0) + gaze;
  float a = side * eyes.z;
  vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
  float t = smoothstep(0.0, 0.6, closed);
  vec2 size = vec2(eyes.x * (1.0 + 0.14 * t), mix(eyes.y, 2.0, closed)) * eyeScale * (side > 0.0 ? 1.0 - wink : 1.0);

  float oval = (length(q / size) - 1.0) * min(size.x, size.y);
  float radius = min(size.x, size.y) * 0.75;
  vec2 b = abs(q) - size + radius;
  float capsule = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - radius;
  float d = mix(oval, capsule, t);

  float u = p.x / eyes.x;
  // Lower lid rises into a smile.
  float lower = size.y * (1.0 - 1.35 * smile) - 0.12 * p.x * side + 8.0 * u * u * smile;
  if (smile > 0.001) d = max(d, p.y - lower);
  // Upper lid droops towards the outside when sad.
  float upper = -size.y * (1.0 - 1.1 * sad) + 0.34 * p.x * side * sad;
  if (sad > 0.001) d = max(d, upper - p.y);
  return d;
}

// The mouth: two lips that meet in soft corners, around an opening with teeth
// and tongue. p is measured from the middle between the eyes. Returns the
// distance to the lips' outer edge, the distance to the opening, and how deep
// down in the opening this point lies (0 top … 1 bottom).
vec3 lips(vec2 p) {
  float open = mouth.y;
  // Spread for an i or e, pursed and rounder for an o or u.
  float pursed = max(0.0, -mouth.z) * min(1.0, open * 3.0);
  float reach = 38.0 - 3.0 * open + mouth.z * (mouth.z > 0.0 ? 9.0 : 17.0);
  float u = p.x / reach;
  // A little upwards even when she is neutral: a flat line looks cross.
  float y = p.y - (80.0 - (6.0 + 6.0 * smile - 12.0 * sad) * (min(u * u, 1.0) - 0.4));
  // It opens downwards, as a jaw does.
  float across = max(0.0001, 1.0 - u * u);
  float curve = pow(across, mix(0.75, 0.5, pursed));
  float top = (4.0 + 5.0 * pursed) * open * curve;
  float bottom = (23.0 + 8.0 * pursed) * open * curve;
  float hole = y < 0.0 ? -y - top : y - bottom;
  // The upper lip has its small dip in the middle, the lower one is fuller.
  float dip = 1.2 * exp(-u * u * 28.0);
  float thick = (y < 0.0 ? 3.4 - dip : 4.3) * (0.35 + 0.65 * sqrt(across));
  float beyond = max(abs(p.x) - reach, 0.0);
  float outer = beyond > 0.0 ? length(vec2(beyond, y)) - 1.2 : hole - thick;
  return vec3(outer, beyond > 0.0 ? 20.0 : hole, clamp((y + top) / max(top + bottom, 0.001), 0.0, 1.0));
}

void main() {
  float py = ${CENTER_PY.toFixed(1)} - vObject.y;
  float pixel = fwidth(vObject.y); // here, where every pixel passes
  vec3 n = normalize(vNormal);
  float facing = clamp(dot(n, normalize(vView)), 0.0, 1.0);
  float edge = 1.0 - facing;

  vec3 base;
  if (isHead) {
    base = texture(headRamp, vec2(0.5, rampV(py))).rgb;
  } else {
    float u = (clamp(vObject.x / 22.5 + 16.0, 0.0, 32.0) + 0.5) / 33.0;
    base = texture(bodyRamp, vec2(u, rampV(py))).rgb;
  }
  vec3 rim = texture(rimRamp, vec2(0.5, rampV(py))).rgb;
  vec3 c = mix(base, rim, smoothstep(0.22, 0.92, edge) * 0.95);
  c = mix(c, glint, warmth * 0.16 * smoothstep(0.1, 0.8, edge));

  float alpha = 1.0;
  if (isHead) {
    float soft = 1.0 - smoothstep(300.0, 500.0, py);   // crisp chin, hazy crown
    alpha = 1.0 - smoothstep(0.62, 1.0, edge) * (0.12 + 0.55 * soft);

    if (vObject.z > 40.0) {
      vec2 p = vec2(vObject.x, py - 381.0);
      float d = min(eye(p, -1.0, blink.x), eye(p, 1.0, blink.y));
      float aa = max(fwidth(d), 0.8);
      c = mix(c, vec3(1.0, 0.9, 0.86), exp(-max(d, 0.0) / 7.0) * 0.55);
      c = mix(c, vec3(1.0), 1.0 - smoothstep(-aa, aa, d));
      // Nothing of the mouth may reach beyond this oval: some graphics chips
      // showed a chequered face when its sums ran everywhere.
      float near = 1.0 - smoothstep(0.7, 1.0, length(vec2(p.x / 66.0, (p.y - 90.0) / 44.0)));
      if (mouth.x > 0.001 && near > 0.0) {
        vec3 m = lips(p);
        float soft = max(pixel, 0.8);
        float show = mouth.x * near;
        float glow = 1.0 - smoothstep(0.0, 14.0, m.x);
        c = mix(c, vec3(1.0, 0.9, 0.86), glow * glow * 0.4 * show);
        // Upper lip a shade rosier than the lower one.
        vec3 lip = mix(vec3(1.0, 0.76, 0.76), vec3(1.0, 0.97, 0.95), smoothstep(0.15, 0.7, m.z));
        c = mix(c, lip, (1.0 - smoothstep(-soft, soft, m.x)) * show);
        // Inside: dark, the tongue below, a hint of teeth above.
        float inside = (1.0 - smoothstep(-soft, soft, m.y)) * smoothstep(0.04, 0.2, mouth.y) * show;
        vec3 throat = mix(vec3(0.5, 0.07, 0.2), vec3(0.86, 0.29, 0.36), smoothstep(0.55, 0.9, m.z));
        float teeth = (1.0 - smoothstep(0.2, 0.3, m.z)) * smoothstep(0.22, 0.5, mouth.y) * (1.0 - max(0.0, -mouth.z));
        c = mix(c, mix(throat, vec3(1.0, 0.99, 0.97), teeth), inside);
      }
    }
  } else {
    alpha = 1.0 - smoothstep(0.55, 1.0, edge) * mix(0.15, 0.85, smoothstep(680.0, 860.0, py));
    alpha *= 1.0 - smoothstep(960.0, 1085.0, py);
  }
  color = vec4(c * alpha, alpha);
}`;

// ---------------------------------------------------------------- renderer

function createProgram(gl, vertex, fragment) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader));
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }
  return program;
}

function upload(gl, program, mesh) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  for (const [name, data] of [['position', mesh.positions], ['normal', mesh.normals]]) {
    const location = gl.getAttribLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, 0);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.indices), gl.STATIC_DRAW);
  return { vao, count: mesh.indices.length };
}

function texture(gl, unit, width, data) {
  const made = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, made);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, RAMP_ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  for (const [key, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ]) gl.texParameteri(gl.TEXTURE_2D, key, value);
  return made;
}

// Coarser when most pictures come late, sharper again after a long good run.
// (A mean would let a few long hitches decide, and there was no way back.)
function createPace(change) { // change(-1 | 1) returns whether it could
  let late = 0;
  let pictures = 0;
  let slow = 0; // windows of 90 pictures, in a row
  let good = 0;
  let failed = 0; // times sharper turned out to be too much
  let trying = false;
  const step = (dt) => {
    if (dt > 1 / 45) late++;
    if (++pictures < 90) return;
    const bad = late > 36; // more than 40 %
    late = 0;
    pictures = 0;
    slow = bad ? slow + 1 : 0;
    good = bad ? 0 : good + 1;
    if (slow >= 2) {
      slow = 0;
      if (change(-1) && trying) failed++;
      trying = false;
    } else if (good >= 3 && trying) {
      trying = false; // it holds
    } else if (good >= 10 * (1 + 2 * failed) && failed < 2) {
      good = 0;
      trying = change(1);
    }
  };
  step.restart = () => { late = 0; pictures = 0; slow = 0; good = 0; failed = 0; };
  return step;
}

// --------------------------------------------------------------- behaviour

const MOODS = {
  neutral: {},
  happy: { smile: 0.82, pitch: -0.05, roll: 0.05 },
  surprised: { eyeScale: 1.28, pitch: -0.14 },
  sad: { sad: 0.62, pitch: 0.2, roll: -0.08 },
  thinking: { yaw: 0.34, pitch: -0.17, roll: 0.11, lids: 0.3 },
  gentle: { smile: 0.35, roll: 0.07, pitch: 0.03 }, // „not yet, and that is fine“
};

// The soft lower edge, painted into the picture itself: the same ramp as a CSS
// mask (full down to 80 %, gone at 99 %), without the compositor having to mask
// the whole canvas again for every frame.
const FADE_VERTEX = `#version 300 es
void main() {
  // A strip over the lowest fifth.
  gl_Position = vec4(float(gl_VertexID & 1) * 2.0 - 1.0, float(gl_VertexID >> 1) * 0.42 - 1.0, 0.0, 1.0);
}`;
const FADE_FRAGMENT = `#version 300 es
precision highp float;
uniform float height;
out vec4 color;
void main() {
  color = vec4(clamp((0.99 - (1.0 - gl_FragCoord.y / height)) / 0.19, 0.0, 1.0));
}`;

// onVoice: told in every picture how strongly her voice sounds (0 … 1).
export function createAvatar(canvas, { onVoice } = {}) {
  const gl = canvas.getContext('webgl2', { antialias: true, premultipliedAlpha: true });
  if (!gl) throw new Error('WebGL2 wird von diesem Browser nicht unterstützt.');

  // What is worked out once, to be sent to the graphics chip again if it forgets.
  const meshes = [headMesh(), bodyMesh()];
  let look = FIGURES.warm.look; // who is there
  let ramps = coloursOf(look);
  let program, head, body, fade, fadeHeight, textures;
  const u = {};
  // The shape and face of the figure.
  function dress() {
    gl.useProgram(program);
    gl.uniform4f(u.form, ...look.form);
    gl.uniform4f(u.crown, ...look.crown);
    gl.uniform4f(u.eyes, ...look.eyes);
    gl.uniform1f(u.wink, look.wink);
    gl.uniform3f(u.glint, ...look.glint);
  }
  function build() {
    program = createProgram(gl, VERTEX, FRAGMENT);
    gl.useProgram(program);
    [head, body] = meshes.map((mesh) => upload(gl, program, mesh));
    textures = ramps.map(([width, data], unit) => texture(gl, unit, width, data));
    for (const name of ['isHead', 'headRot', 'neckRot', 'torsoYaw', 'breath', 'shoulders', 'viewScale', 'viewShift',
      'headRamp', 'rimRamp', 'bodyRamp', 'blink', 'smile', 'sad', 'eyeScale', 'warmth', 'mouth', 'gaze', 'form', 'crown', 'eyes', 'wink', 'glint']) {
      u[name] = gl.getUniformLocation(program, name);
    }
    gl.uniform1i(u.headRamp, 0);
    gl.uniform1i(u.rimRamp, 1);
    gl.uniform1i(u.bodyRamp, 2);
    dress();
    fade = createProgram(gl, FADE_VERTEX, FADE_FRAGMENT);
    fadeHeight = gl.getUniformLocation(fade, 'height');
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  build();

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  let hands;
  try {
    hands = createHands(gl, createProgram, calm);
  } catch (error) {
    console.error(error); // better without hands than without the figure
    hands = { gesture() {}, draw() {}, stopIdle() {}, setLively() {}, build() {}, body: [0, 0, 0, 0, 0] };
  }
  gl.useProgram(program);

  // Android takes the graphics memory away from apps in the background. Unless
  // the loss is "prevented", it is never given back and she stays invisible.
  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => {
    try {
      build();
      hands.build();
    } catch (error) {
      console.error(error); // lost again while rebuilding: the next restore tries again
    }
  });
  const pose = { yaw: 0, pitch: 0, roll: 0, smile: 0, sad: 0, lids: 0, eyeScale: 1 };
  const pointer = { x: 0, y: 0, at: -Infinity };
  let state = 'idle';
  let mood = 'neutral';
  let energy = 0;
  let swell = 0; // energy without its sudden jumps, in two stages
  let talk = 0;
  let speaking = 0; // how much of her mouth is there
  let opened = 0; // and how far it is open
  let spread = 0; // and whether round or spread
  const lips = createLips();
  const face = createFace();
  let gesturing = false; // the hands are on the move
  let nextBlink = 1.5;
  let blinkStart = -1;
  let wink = 0;
  let drowsy = 0; // 0 awake … 1 late at night
  let nodAt = -9;
  let nodDepth = 1;
  let nodSeconds = 0.5;
  let manner = FIGURES.warm.motion; // how she moves (see figures.js)
  // Speed and breath are summed up picture by picture, and changes of them
  // eased in: so another figure's way of moving never makes her jump.
  let swayed = 0;
  let breathed = 0;
  const eased = { sway: manner.sway, speed: manner.speed, breath: manner.breath, pace: manner.pace, chin: manner.chin };
  let glance = { x: 0, y: 0, until: 0 }; // where she looks by herself
  let shutUntil = 0; // eyes closed until then
  let busy = false; // the model is writing
  let last = performance.now() / 1000;
  let size = null; // wanted canvas size

  // Drawn as sharp as the screen is, and a step coarser only if the phone
  // cannot keep up: smooth matters more.
  let sharpness = 3; // at most this many pixels to one of the page's
  const measure = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, sharpness);
    size = [Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio)];
  };
  new ResizeObserver(measure).observe(canvas);
  const pace = createPace((step) => {
    const now = Math.min(window.devicePixelRatio || 1, sharpness);
    if (step < 0 && now <= 1.5) return false; // coarse enough
    const next = Math.max(1.5, Math.min(window.devicePixelRatio || 1, 3, now + step * 0.5));
    if (next === now) return false;
    sharpness = next;
    measure();
    return true;
  });
  document.addEventListener('visibilitychange', pace.restart);

  function frame(time) {
    requestAnimationFrame(frame);
    // Under the translator nobody sees her, except under its "Fragen".
    const covered = document.body.classList;
    if (covered.contains('translating') && !covered.contains('tr-asking')) return;
    const now = time / 1000;
    // Every picture up to about 100 a second (a 90 Hz screen gets all of its
    // own, a 120 Hz one every other). Half as many only where little moves:
    // while she thinks, or behind an open menu.
    const resting = (busy && state === 'thinking' && !gesturing) || document.querySelector('dialog[open]');
    if (now - last < (resting ? 1 / 30 - 0.004 : 0.0095)) return;
    const dt = Math.min(0.05, now - last);
    if (!resting && !busy && now - last < 0.25) pace(now - last);
    last = now;
    if (gl.isContextLost()) return;
    const motion = calm.matches ? 0.15 : 1;
    for (const key in eased) eased[key] += (manner[key] - eased[key]) * (1 - Math.exp(-dt * 2));
    swayed += dt * eased.speed;
    breathed += dt * eased.pace;

    // Where the head wants to be.
    const target = { yaw: 0, pitch: 0, roll: 0, smile: 0, sad: 0, lids: 0, eyeScale: 1 };
    const following = now - pointer.at < 4;
    if (following) {
      target.yaw = pointer.x * 0.55;
      target.pitch = pointer.y * 0.28;
    } else if (now < glance.until) {
      target.yaw = glance.x * 0.55;
      target.pitch = glance.y * 0.28;
      target.roll = -glance.x * 0.05;
    } else {
      const wide = motion * eased.sway;
      target.yaw = (Math.sin(swayed * 0.41) + Math.sin(swayed * 0.23 + 2)) * 0.09 * wide;
      target.pitch = Math.sin(swayed * 0.31 + 1) * 0.05 * wide + eased.chin;
      target.roll = Math.sin(swayed * 0.19) * 0.04 * wide;
    }

    const feeling = state === 'thinking' ? MOODS.thinking : MOODS[mood];
    for (const [key, value] of Object.entries(feeling)) {
      if (key === 'yaw') target.yaw = value + Math.sin(now * 1.3) * 0.08 * motion;
      else if (key === 'eyeScale') target.eyeScale = value;
      else target[key] += value;
    }
    if (state === 'listening') {
      const [down, aside, open, smile] = manner.listen;
      target.pitch += down;
      target.roll += aside;
      target.eyeScale *= open;
      target.smile += smile;
    }
    if (state === 'offline') Object.assign(target, { yaw: 0, pitch: 0.24, roll: 0.06, lids: 0.9 });
    // Tired: heavy lids and a heavier head, though not while she talks.
    if (state === 'idle') {
      target.lids += 0.3 * drowsy;
      target.pitch += 0.07 * drowsy;
    }
    if (now < shutUntil) target.lids = 1;

    const follow = 1 - Math.exp(-dt * 5);
    for (const key in pose) pose[key] += (target[key] - pose[key]) * follow;
    energy *= Math.exp(-dt * 4);

    // Blinking, with the occasional wink.
    if (blinkStart < 0 && now > nextBlink) {
      blinkStart = now;
      wink = Math.random() < 0.08 && state === 'idle' ? (Math.random() < 0.5 ? -1 : 1) : 0;
    }
    let lid = 0;
    if (blinkStart >= 0) {
      const t = (now - blinkStart) / (wink ? 0.45 : 0.18 + 0.24 * drowsy);
      if (t >= 1) {
        blinkStart = -1;
        nextBlink = now + 1.8 + Math.random() * 3.8;
      } else {
        lid = Math.sin(t * Math.PI);
      }
    }

    const settle = 1 - Math.exp(-dt * 13);
    swell += ((state === 'speaking' ? energy : 0) - swell) * settle;
    talk += (swell - talk) * settle;
    onVoice?.(talk);
    // The mouth is there only while she speaks, and moves like syllables: as
    // loud as the voice, with a quicker open and shut on top.
    speaking += ((state === 'speaking' ? 1 : 0) - speaking) * (1 - Math.exp(-dt * 8));
    const syllable = Math.abs(Math.sin(now * 11) * Math.sin(now * 4.3 + 1));
    const heard = lips.step(now, dt);
    if (heard.synced) {
      // She speaks aloud: the mouth does what the sound says.
      opened = heard.open;
      spread = heard.wide;
      energy = Math.max(energy, heard.loud);
    } else {
      opened += (Math.min(1, talk * 1.5) * (0.25 + 0.75 * syllable) - opened) * (1 - Math.exp(-dt * 22));
      spread *= Math.exp(-dt * 8);
    }
    const alive = face.step(now, dt, { state, loud: heard.synced ? heard.loud : talk, open: opened });
    if (alive.blink && blinkStart < 0) blinkStart = now;
    const blinkLeft = Math.min(1, Math.max(pose.lids + alive.lids, wink === 1 ? 0 : lid));
    const blinkRight = Math.min(1, Math.max(pose.lids + alive.lids, wink === -1 ? 0 : lid));

    // Head and shoulders go along with the gestures (from the last picture).
    const [turned, dipped, tilted, rightShoulder, leftShoulder] = hands.body.map((v) => v * motion);
    const yaw = pose.yaw + turned;
    // A nod is one soft dip of the head.
    const nodding = now - nodAt < nodSeconds ? Math.sin(((now - nodAt) / nodSeconds) * Math.PI) ** 2 : 0;
    const pitch = pose.pitch + dipped + (0.2 * nodding * nodDepth + alive.pitch) * motion;
    const roll = pose.roll + tilted + alive.roll * motion;

    if (size && (canvas.width !== size[0] || canvas.height !== size[1])) [canvas.width, canvas.height] = size;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Fit the bust into the canvas, anchored to the bottom edge.
    const viewHeight = VIEW.bottom - VIEW.top;
    const scale = Math.min(canvas.width / (VIEW.halfWidth * 2), canvas.height / viewHeight);
    const viewScale = [(2 * scale) / canvas.width, (2 * scale) / canvas.height];
    const viewShift = -(CENTER_PY - VIEW.bottom) - canvas.height / scale / 2;
    gl.useProgram(program);
    gl.uniform2f(u.viewScale, ...viewScale);
    gl.uniform1f(u.viewShift, viewShift);

    gl.uniform3f(u.headRot, yaw * 0.6, pitch * 0.75, roll * 0.55);
    gl.uniform3f(u.neckRot, yaw * 0.3, pitch * 0.25, roll * 0.45);
    gl.uniform1f(u.torsoYaw, yaw * 0.14);
    gl.uniform1f(u.breath, Math.sin(breathed) * eased.breath * motion);
    gl.uniform2f(u.shoulders, rightShoulder, leftShoulder);
    gl.uniform2f(u.blink, blinkLeft, blinkRight);
    gl.uniform1f(u.smile, Math.min(1, look.smile + pose.smile + alive.smile));
    gl.uniform1f(u.sad, pose.sad);
    gl.uniform1f(u.eyeScale, pose.eyeScale * (1 + alive.eyeScale));
    gl.uniform2f(u.gaze, alive.gazeX * motion, alive.gazeY * motion);
    gl.uniform1f(u.warmth, talk);
    gl.uniform3f(u.mouth, speaking, opened, spread);

    for (const [mesh, isHead] of [[body, 0], [head, 1]]) {
      gl.uniform1i(u.isHead, isHead);
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    }
    gesturing = hands.draw({ now, dt, state, talk, viewScale, viewShift, look });

    // Multiply the lowest part by the fade, whatever was drawn there.
    gl.useProgram(fade);
    gl.uniform1f(fadeHeight, canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ZERO, gl.SRC_ALPHA);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
  }
  requestAnimationFrame(frame);

  const lookAt = (event) => {
    const box = canvas.getBoundingClientRect();
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    pointer.x = clamp((event.clientX - box.left - box.width / 2) / (window.innerWidth / 2));
    pointer.y = clamp((event.clientY - box.top - box.height * 0.3) / (window.innerHeight / 2));
    pointer.at = performance.now() / 1000;
  };
  window.addEventListener('pointermove', lookAt);
  window.addEventListener('pointerdown', lookAt); // taps on touch screens

  return {
    setState(value) { state = value; },
    setBusy(value) { busy = value; },
    gesture: (name, seconds) => hands.gesture(name, seconds), // see hands.js
    // What she does by herself; gives way as soon as something happens.
    idle: (name, seconds) => hands.gesture(name, seconds, true),
    stopIdle() {
      hands.stopIdle();
      glance.until = 0;
      shutUntil = 0;
    },
    // x, y: -1 … 1 from her left to right and from top to bottom.
    glance(x, y, seconds) { glance = { x, y, until: performance.now() / 1000 + seconds }; },
    closeEyes(seconds) { shutUntil = performance.now() / 1000 + seconds; },
    nod(depth = 1, seconds = manner.nod) {
      const now = performance.now() / 1000;
      if (now - nodAt < nodSeconds) return;
      nodAt = now;
      nodDepth = depth;
      nodSeconds = seconds;
    },
    // One eye, briefly: the one on the viewer's right.
    wink() {
      if (calm.matches) return;
      wink = 1;
      blinkStart = performance.now() / 1000;
    },
    // Another of them: shape, colours and way of moving (see figures.js). The
    // colours take the place of the old ones on the graphics chip.
    setFigure(figure) {
      manner = figure.motion;
      hands.setLively(manner.lively);
      if (figure.look === look) return;
      look = figure.look;
      ramps = coloursOf(look);
      if (gl.isContextLost()) return; // build() sends them when it is back
      ramps.forEach(([width, data], unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, textures[unit]);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, RAMP_ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      });
      dress();
    },
    setDrowsy(value) { drowsy = value; },
    setLively(value) { hands.setLively(value); },
    setMood(value) { mood = MOODS[value] ? value : 'neutral'; },
    // The shapes of the mouth for a stretch of speech that is about to be heard.
    lips(shapes) { lips.push(shapes, performance.now() / 1000); },
    quiet() { // nothing more is coming
      lips.quiet();
      face.quiet();
    },
    express: (name, seconds) => face.express(name, seconds), // see face.js
    // A bump for each new piece of text, or the loudness of the voice (0 … 1).
    pulse(level) { energy = level === undefined ? Math.min(1, energy + 0.45) : Math.max(energy, level); },
  };
}
