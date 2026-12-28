// The figure's hands and forearms. The hand is a real 3D model with a joint in
// every place a human hand has one (hand.glb, see hand.LICENSE.md); it is posed
// here and coloured like the bust. Forearms come up from below and fade out
// before the elbow, so the arms are never seen whole.
//
// Gestures move the way people move: they start slowly and settle softly, the
// wrist leads and the fingers follow one after another, a relaxed hand is never
// flat, and nothing ever quite freezes. On top of that each hand has inertia,
// so that it never jumps, whatever changes underneath.

const CENTER_PY = 600; // as in avatar.js
const HAND = 300; // wrist to middle finger tip, in the bust's design units

// ------------------------------------------------------------------ vectors

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => scale(a, 1 / (Math.hypot(...a) || 1));
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v) => Math.max(0, Math.min(1, v));
// The smoothest way from 0 to 1 (minimum jerk), as a reaching arm does it.
const ease = (t) => { const x = clamp(t); return x * x * x * (10 - 15 * x + 6 * x * x); };

// 4×4 matrices, column by column.
function multiply(a, b) {
  const out = new Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

// A turn by angle around an axis through a point.
function around(point, axis, angle) {
  const [x, y, z] = unit(axis);
  const c = Math.cos(angle), s = Math.sin(angle), k = 1 - c;
  const m = [
    k * x * x + c, k * x * y + s * z, k * x * z - s * y, 0,
    k * x * y - s * z, k * y * y + c, k * y * z + s * x, 0,
    k * x * z + s * y, k * y * z - s * x, k * z * z + c, 0,
    0, 0, 0, 1,
  ];
  for (let r = 0; r < 3; r++) m[12 + r] = point[r] - (m[r] * point[0] + m[4 + r] * point[1] + m[8 + r] * point[2]);
  return m;
}

function rotate(q, [x, y, z]) {
  const [a, b, c, w] = q;
  const tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);
  return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx];
}

// ------------------------------------------------------------------- model

const FINGERS = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];

function readGlb(buffer) {
  const view = new DataView(buffer);
  const length = view.getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, length)));
  const start = 28 + length;
  const data = (index, Type, size) => {
    const accessor = gltf.accessors[index];
    const offset = start + (gltf.bufferViews[accessor.bufferView].byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    return new Type(buffer.slice(offset, offset + accessor.count * size * Type.BYTES_PER_ELEMENT));
  };
  const { attributes, indices } = gltf.meshes[0].primitives[0];
  const joints = gltf.skins[0].joints.map((node) => gltf.nodes[node]);
  return {
    positions: data(attributes.POSITION, Float32Array, 3),
    normals: data(attributes.NORMAL, Float32Array, 3),
    joints: data(attributes.JOINTS_0, Uint8Array, 4),
    weights: data(attributes.WEIGHTS_0, Float32Array, 4),
    indices: data(indices, Uint16Array, 1),
    names: joints.map((node) => node.name),
    rest: joints.map((node) => ({ at: node.translation, turn: node.rotation })),
  };
}

// Puts the model upright: wrist at the centre, fingers up, palm to the viewer
// (a right hand then has its thumb towards +x).
function upright(model) {
  const joint = (name) => model.rest[model.names.indexOf(name)];
  const wrist = joint('wrist');
  const up = unit(sub(joint('middle-finger-phalanx-proximal').at, wrist.at));
  const back = rotate(wrist.turn, [0, 1, 0]);
  const front = unit(sub(scale(up, dot(back, up)), back));
  const side = cross(up, front);
  const size = HAND / Math.hypot(...sub(joint('middle-finger-tip').at, wrist.at));
  const m = [side[0], up[0], front[0], 0, side[1], up[1], front[1], 0, side[2], up[2], front[2], 0, 0, 0, 0, 1]
    .map((v, i) => (i % 4 === 3 ? v : v * size));
  for (let r = 0; r < 3; r++) m[12 + r] = -(m[r] * wrist.at[0] + m[4 + r] * wrist.at[1] + m[8 + r] * wrist.at[2]);
  return m;
}

// The skin matrices for a finger posture. curl: 0 straight … 1 folded, for
// thumb to little finger; spread: fingers apart; out: thumb away from the hand.
// The same sums as with multiply() and around(), but into buffers kept from one
// picture to the next: this runs twice a frame, and the garbage adds up.
function createSkin(model, place) {
  const index = (name) => model.names.indexOf(name);
  const matrices = new Float32Array(model.names.length * 16);
  const wristAt = index('wrist');
  const chains = FINGERS.map((finger, f) => (f === 0
    ? ['metacarpal', 'phalanx-proximal', 'phalanx-distal', 'tip']
    : ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip']
  ).map((part) => {
    const j = index(`${finger}-${part}`);
    const { at, turn } = model.rest[j];
    return { j, at, side: unit(rotate(turn, [1, 0, 0])), up: unit(rotate(turn, [0, 1, 0])) };
  }));
  const A = new Float64Array(16), B = new Float64Array(16), local = new Float64Array(16);
  let parent = new Float64Array(16), next = new Float64Array(16);
  const world = new Float64Array(16);
  const turnAround = (out, point, [x, y, z], angle) => {
    const c = Math.cos(angle), s = Math.sin(angle), k = 1 - c;
    out[0] = k * x * x + c; out[1] = k * x * y + s * z; out[2] = k * x * z - s * y; out[3] = 0;
    out[4] = k * x * y - s * z; out[5] = k * y * y + c; out[6] = k * y * z + s * x; out[7] = 0;
    out[8] = k * x * z + s * y; out[9] = k * y * z - s * x; out[10] = k * z * z + c; out[11] = 0;
    for (let r = 0; r < 3; r++) out[12 + r] = point[r] - (out[r] * point[0] + out[4 + r] * point[1] + out[8 + r] * point[2]);
    out[15] = 1;
  };
  const times = (out, a, b) => {
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
  };
  matrices.set(place, wristAt * 16);
  return (curl, spread, out) => {
    for (let f = 0; f < 5; f++) {
      const c = curl[f];
      parent.fill(0);
      parent[0] = parent[5] = parent[10] = parent[15] = 1;
      chains[f].forEach(({ j, at, side, up }, n) => {
        let bend = 0, apart = 0;
        if (f === 0) {
          if (n === 0) { bend = 0.35 * c; apart = out * 0.55; }
          else if (n === 1) bend = 0.85 * c;
          else if (n === 2) bend = 1.2 * c;
        } else if (n === 1) { bend = 1.45 * c; apart = spread * SPREAD[f - 1]; }
        // Both outer finger joints bend together, as their tendons make them.
        else if (n === 2) bend = 1.75 * c;
        else if (n === 3) bend = 1.15 * c;
        turnAround(A, at, up, apart);
        turnAround(B, at, side, -bend);
        times(local, A, B);
        times(next, parent, local);
        [parent, next] = [next, parent];
        times(world, place, parent);
        matrices.set(world, j * 16);
      });
    }
    return matrices;
  };
}
const SPREAD = [0.16, 0.02, -0.12, -0.26];

// ----------------------------------------------------------------- shaders

const VERTEX = `#version 300 es
in vec3 position;
in vec3 normal;
in vec4 joint;
in vec4 weight;
uniform bool arm;
uniform mat4 bones[25];
uniform mat3 turn;       // of the hand
uniform vec3 wrist;
uniform vec3 elbow;
uniform float side;      // -1: mirrored to make the other hand
uniform vec2 viewScale;
uniform float viewShift;
out vec3 vNormal;
out vec3 vView;
out float vAlong;        // -1 finger tips, 0 wrist, 1 elbow
out float vHeight;       // on screen, y up

void main() {
  vec3 p, n;
  if (arm) {
    // A tapered tube from the wrist to the elbow. position: (cos, along, sin)
    float v = position.y;
    // It leaves the wrist partly in line with the hand, partly towards the
    // elbow: a wrist bends, it does not kink.
    vec3 control = wrist + normalize(mix(-turn[1], normalize(elbow - wrist), 0.6)) * ${(HAND * 0.34).toFixed(1)};
    float w = clamp(v, 0.0, 1.0);
    vec3 centre = mix(mix(wrist, control, w), mix(control, elbow, w), w) + turn[1] * min(v, 0.0) * -${(HAND * 0.6).toFixed(1)};
    vec3 tangent = normalize(mix(control - wrist, elbow - control, w));
    vec3 across = normalize(mix(turn[0], vec3(1.0, 0.0, 0.0), smoothstep(0.0, 0.8, w)));
    across = normalize(across - tangent * dot(across, tangent));
    vec3 other = cross(across, tangent);
    // At the wrist it is just as wide as the hand (measured on the model).
    float wide = mix(41.0, 76.0, smoothstep(0.05, 0.75, v));
    float deep = mix(24.0, 64.0, smoothstep(0.02, 0.75, v));
    centre += turn[2] * 6.0 * (1.0 - smoothstep(0.0, 0.25, v));
    p = centre + across * position.x * wide + other * position.z * deep;
    n = across * position.x / wide + other * position.z / deep;
    vAlong = v;
  } else {
    mat4 bone = weight.x * bones[int(joint.x)] + weight.y * bones[int(joint.y)]
      + weight.z * bones[int(joint.z)] + weight.w * bones[int(joint.w)];
    vec3 local = (bone * vec4(position, 1.0)).xyz;
    // The model's rounded end below the wrist is drawn in, into the forearm.
    local.xz = mix(vec2(0.0, 6.0), local.xz, mix(0.55, 1.0, smoothstep(-37.0, 34.0, local.y)));
    p = turn * local + wrist;
    n = turn * (mat3(bone) * normal);
    vAlong = -local.y / ${HAND.toFixed(1)};
  }
  p.x *= side;
  n.x *= side;
  vNormal = n;
  vView = vec3(0.0, 0.0, 1500.0) - p;
  float s = 1500.0 / (1500.0 - p.z);
  vHeight = p.y * s;
  gl_Position = vec4(p.x * s * viewScale.x, (p.y * s + viewShift) * viewScale.y, -p.z / 1000.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vView;
in float vAlong;
in float vHeight;
uniform float warmth;
uniform vec3 tone[4];    // fingers and wrist, then their edges: the figure's own
uniform vec3 glint;
out vec4 color;

vec3 rgb(float r, float g, float b) { return vec3(r, g, b) / 255.0; }

void main() {
  vec3 n = normalize(vNormal);
  float edge = 1.0 - clamp(dot(n, normalize(vView)), 0.0, 1.0);
  float t = vAlong;

  // Painted like the bust, with its colours: a flat gradient, a light rim and
  // hazy edges, no shadows. Fingers into wrist, then the lavender of the
  // shoulders.
  vec3 base = mix(tone[0], tone[1], smoothstep(-0.6, 0.1, t));
  base = mix(base, rgb(197.0, 175.0, 218.0), smoothstep(0.2, 0.62, t));
  vec3 rim = mix(tone[2], tone[3], smoothstep(-0.7, 0.05, t));
  rim = mix(rim, rgb(228.0, 226.0, 244.0), smoothstep(0.2, 0.62, t));

  // No rim where hand and forearm meet, so that no seam shows there.
  float seam = smoothstep(0.03, 0.3, abs(t + 0.02));
  vec3 c = mix(base, rim, smoothstep(0.22, 0.92, edge) * 0.95 * seam);
  c = mix(c, glint, warmth * 0.16 * smoothstep(0.1, 0.8, edge));

  float haze = 1.0 - smoothstep(-1.1, -0.3, t); // finger tips are the softest
  float alpha = 1.0 - smoothstep(0.62, 1.0, edge) * (0.22 + 0.4 * haze) * seam;
  alpha *= 1.0 - smoothstep(0.32, 0.92, t);
  alpha *= smoothstep(-485.0, -370.0, vHeight); // fades out where the bust does
  color = vec4(c * alpha, alpha);
}`;

// ------------------------------------------------------------------- poses

// Poses belong to the figure's right hand, on the viewer's left (x < 0), which
// gestures most, as with most people; the left hand mirrors it.
// at: wrist (x, py, towards the viewer). up: where the fingers point. palm:
// where the palm faces. Directions are x, up, towards the viewer.
const RELAXED = [0.16, 0.13, 0.2, 0.27, 0.33];
const STRETCHED = [0.04, 0.02, 0.04, 0.07, 0.12];
const pose = (at, up, palm, curl = RELAXED, spread = 0.25, out = 0.5, elbow = [-430, 1150, -40]) => {
  const y = unit(up);
  const z = unit(sub(palm, scale(y, dot(palm, y))));
  return { at: [at[0], CENTER_PY - at[1], at[2]], elbow: [elbow[0], CENTER_PY - elbow[1], elbow[2]], y, z, curl, spread, out };
};
const REST = pose([-330, 1400, 0], [0.25, 1, 0.2], [0.2, 0, 1], RELAXED, 0.2, 0.4, [-430, 1780, -60]);

const wobble = (t, speed, phase = 0) => Math.sin(t * speed + phase);
// A quick dip that settles again, starting at the given time; the hand draws
// back a little just before, as people do.
const stroke = (t, at, length = 0.45) => {
  if (t > at && t < at + length) return Math.sin(((t - at) / length) * Math.PI) ** 2;
  return t > at - 0.2 && t <= at ? -0.3 * Math.sin(((t - at + 0.2) / 0.2) * Math.PI) ** 2 : 0;
};

// The "so" hand: open, palm half up, as if handing something over.
const offer = (t, phase, y, beat) => pose(
  [-285 + 14 * wobble(t, 1.7, phase), y + beat * 42, 110 + 30 * wobble(t, 1.3, phase)],
  [-0.5 + 0.08 * wobble(t, 2.1, phase), 0.42 - beat * 0.2, 0.75],
  [0.3, 0.8, 0.5],
  [0.1, 0.1, 0.17, 0.25, 0.32], 0.35, 0.7,
);
const counting = (curl) => (t) => [
  pose([-255, 815 + stroke(t, 0.55) * 30, 90], [0.1, 1, 0.12], [0.35, 0, 1], curl, 0.55, 0.9, [-360, 1140, -20]),
  null,
];

// Each gesture gives [dominant, other] for the time t since it began. A null
// hand stays down. beat (0 … 1) follows the stresses of the voice.
const GESTURES = {
  wave: (t) => {
    const swing = -0.08 + 0.36 * wobble(t - 0.35, 9.5) * ease(t * 2);
    return [pose([-340 + swing * 40, 690, 50], [Math.sin(swing), Math.cos(swing), 0.06], [0.18, 0, 1],
      [0.1, 0.05, 0.08, 0.12, 0.17], 0.45, 0.65, [-420, 1060, -50]), null];
  },
  explain: (t, beat) => [
    offer(t, 0, 885, beat + stroke(t, 0.55) + stroke(t, 1.75) * 0.7),
    offer(t, 2.1, 925, beat * 0.6 + stroke(t, 0.68) * 0.8),
  ],
  right: (t, beat) => [offer(t, 0.6, 850, beat + stroke(t, 0.55) + stroke(t, 1.5) * 0.6), null],
  left: (t, beat) => [null, offer(t, 1.4, 850, beat + stroke(t, 0.55) + stroke(t, 1.5) * 0.6)],
  point: (t, beat) => [
    pose([-265, 800 + (beat + stroke(t, 0.6) + stroke(t, 1.25) * 0.7) * 34, 100], [0.08, 1, 0.14], [0.75, 0, 0.66],
      [0.72, 0, 0.9, 0.95, 0.98], 0.1, 0.15, [-350, 1130, -10]),
    null,
  ],
  one: counting([0.02, 0.9, 0.95, 0.97, 1]), // Germans start counting with the thumb
  two: counting([0.02, 0.02, 0.92, 0.97, 1]),
  three: counting([0.02, 0.02, 0.05, 0.92, 0.95]),
  thumbs: (t) => [
    pose([-305, 800 + stroke(t, 0.55, 0.4) * 36, 60], [0.82, 0.04, 0.55], [0.55, 0, -0.83],
      [-0.12, 0.92, 0.95, 0.98, 1], 0, 0.55, [-430, 1040, 0]),
    null,
  ],
  victory: (t) => [
    pose([-295, 785 - stroke(t, 0.55) * 28, 70], [-0.06 + 0.03 * wobble(t, 5), 1, 0.1], [0.3, 0, 1],
      [0.72, 0, 0, 0.93, 0.97], 1.25, 0.1, [-390, 1110, -20]),
    null,
  ],
  heart: (t) => [
    pose([-160, 925 - 6 * wobble(t, 2.2), 150 - stroke(t, 0.55, 0.6) * 40], [0.93, 0.36, 0.02], [0, 0, -1],
      [0.14, 0.1, 0.13, 0.18, 0.24], 0.15, 0.55, [-430, 1060, 90]),
    null,
  ],
  shrug: (t) => {
    const lift = ease(t / 0.8) - 0.35 * ease((t - 1.4) / 0.9);
    const hand = pose([-268 - lift * 6, 935 - lift * 70, 100], [-0.66, 0.2, 0.72], [0.1, 0.95, 0.3],
      [0.08, 0.12, 0.18, 0.25, 0.32], 0.45, 0.8, [-420, 1190, -20]);
    return [hand, hand];
  },
  surprised: (t) => {
    const hand = pose([-285, 735 - stroke(t, 0.1, 0.7) * 30, 90], [-0.24, 1, 0.12], [0.12, 0, 1],
      [0.05, 0.03, 0.05, 0.08, 0.12], 1.1, 0.9, [-420, 1070, -30]);
    return [hand, t > 0.07 ? hand : null];
  },
  think: (t) => [
    pose([-128, 815 + 4 * wobble(t, 1.4), 185], [0.5, 0.86, 0.06], [0.55, -0.1, 0.83],
      [0.3, 0.12 + 0.06 * Math.max(0, wobble(t, 3.3)) ** 6, 0.68, 0.8, 0.86], 0.05, 0.35, [-250, 1170, 80]),
    null,
  ],
  // Between sentences: lowered, but still with the conversation.
  low: () => [
    pose([-300, 1045, 70], [-0.25, 0.7, 0.66], [0.3, 0.45, 0.84], RELAXED, 0.2, 0.45, [-420, 1330, 0]),
    pose([-330, 1100, 60], [-0.2, 0.65, 0.73], [0.35, 0.45, 0.82], RELAXED, 0.2, 0.45, [-430, 1390, -10]),
  ],
  listen: () => [pose([-300, 1000, 80], [-0.1, 0.75, 0.65], [0.35, 0.3, 0.88], RELAXED, 0.2, 0.45, [-400, 1300, 0]), null],
  // What she does by herself when nothing happens (see life.js).
  stretch: (t) => {
    const reach = ease(t / 1.2);
    const hand = pose([-300 + reach * 8, 900 - reach * 190, 30], [-0.2 - reach * 0.12, 1, 0.1], [0.15, 0.2, 1],
      [0.3 - reach * 0.34, 0.25 - reach * 0.3, 0.3 - reach * 0.33, 0.35 - reach * 0.33, 0.4 - reach * 0.33],
      0.2 + reach * 0.35, 0.7, [-440, 1070, -40]);
    return [hand, t > 0.15 ? hand : null];
  },
  yawn: () => [
    pose([-150, 640, 250], [0.86, 0.5, 0.05], [0.05, -0.1, -1], [0.2, 0.16, 0.24, 0.34, 0.42], 0.05, 0.3, [-330, 1040, 90]),
    null,
  ],
  roll: () => [null, null], // only the shoulders move
  hop: () => [null, null], // two little jumps of the shoulders
  breathe: () => [null, null], // one long breath
};

// The words the model may use for a gesture, as in [winken].
export const GESTURE_TAGS = {
  winken: 'wave', daumen: 'thumbs', herz: 'heart', zeigen: 'point',
  schultern: 'shrug', staunen: 'surprised', jubeln: 'victory', 'erklären': 'explain',
};

// Picks a gesture that suits a sentence; turn varies the neutral ones. Not
// every sentence gets one: people's hands also rest.
export function gestureFor(sentence, mood, turn = 0) {
  const s = sentence.toLowerCase();
  const has = (words) => new RegExp(`(?<![a-zäöüß])(${words})`).test(s);
  if (has('hallo|hi(?![a-zäöüß])|hey|guten (morgen|tag|abend)|tschüss|bis bald|bis später|gute nacht|willkommen')) return 'wave';
  if (has('leid|traurig|schade|fühl|umarm|herz|liebe?(?![a-zäöüß])|danke|für dich da')) return 'heart';
  if (has('geschafft|juhu|hurra|gewonnen|bestanden')) return 'victory';
  if (has('super|toll|klasse|prima|perfekt|großartig|glückwunsch|gratul|gut gemacht|sehr gut|gerne?(?![a-zäöüß])')) return 'thumbs';
  if (has('wow|wahnsinn|unglaublich|echt\\?|wirklich\\?') || mood === 'surprised') return 'surprised';
  if (has('erstens|zum einen')) return 'one';
  if (has('zweitens|zum anderen')) return 'two';
  if (has('drittens')) return 'three';
  if (has('wichtig|achtung|vorsicht|tipp|denk dran|merk')) return 'point';
  if (has('vielleicht|keine ahnung|weiß nicht|nicht sicher')) return 'shrug';
  if (s.trim().endsWith('?')) return turn % 2 ? 'shrug' : 'right';
  return ['explain', 'right', '', 'explain', 'left', ''][turn % 6];
}

// --------------------------------------------------------------- variation

// People never make a gesture the same way twice. Each time one begins, it
// gets its own tempo, timing, strength, place and finger posture.
// Some have a contact or a shape to keep, so they vary less.
const FREEDOM = { think: 0.35, heart: 0.5, one: 0.6, two: 0.6, three: 0.6 };
const EITHER_HAND = ['wave', 'point', 'thumbs', 'victory']; // now and then the other one

function newTake(name) {
  const any = () => Math.random() * 2 - 1;
  const free = FREEDOM[name] ?? 1;
  return {
    tempo: 1 + 0.14 * any(),
    delay: 0.14 * Math.random(),
    strength: 1 + 0.3 * any(),
    swap: EITHER_HAND.includes(name) && Math.random() < 0.15,
    tilt: Math.random() < 0.5 ? -1 : 1,
    hands: [0, 1].map(() => ({
      // x > 0 is inwards: more room that way than towards the edge.
      at: [(8 + 16 * any()) * free, 26 * any() * free, 26 * any() * free],
      turn: [0.11 * any() * free, 0.16 * any() * free, 0.11 * any() * free],
      curl: [0, 1, 2, 3, 4].map(() => 0.035 * any() * free),
      spread: 0.14 * any() * free,
    })),
  };
}

function vary(p, v) {
  const x = cross(p.y, p.z);
  const y = unit(add(add(p.y, scale(x, v.turn[0])), scale(p.z, v.turn[2])));
  const z = add(p.z, scale(x, v.turn[1]));
  return {
    ...p,
    at: add(p.at, v.at),
    y,
    z: unit(sub(z, scale(y, dot(z, y)))),
    curl: p.curl.map((c, f) => Math.max(-0.12, Math.min(1, c + v.curl[f]))),
    spread: p.spread + v.spread,
  };
}

// ------------------------------------------------------------- body language

// Head and shoulders go along with the hands. In radians: yaw > 0 looks to the
// viewer's right, pitch > 0 down, roll > 0 tilts towards the viewer's left.
// right and left lift the figure's shoulders (its right is the viewer's left).
const nod = (t, at) => Math.max(0, stroke(t, at + 0.05, 0.5));
function bodyLanguage(name, t, beat, take) {
  const b = { yaw: 0, pitch: 0, roll: 0, right: 0, left: 0 };
  if (name === 'wave') Object.assign(b, { yaw: -0.09, roll: 0.12, pitch: -0.04, right: 18 });
  else if (name === 'explain') Object.assign(b, { pitch: 0.02 + 0.07 * (nod(t, 0.55) + nod(t, 1.75)), roll: 0.03 * take.tilt, right: 9, left: 7 });
  else if (name === 'right') Object.assign(b, { yaw: -0.1, roll: -0.04, pitch: 0.07 * nod(t, 0.55), right: 12 });
  else if (name === 'left') Object.assign(b, { yaw: 0.1, roll: 0.04, pitch: 0.07 * nod(t, 0.55), left: 12 });
  else if (name === 'point') Object.assign(b, { pitch: 0.05 + 0.1 * (nod(t, 0.6) + nod(t, 1.25)), roll: -0.03, right: 11 });
  else if (name === 'one' || name === 'two' || name === 'three') Object.assign(b, { yaw: -0.07, pitch: 0.02 + 0.09 * nod(t, 0.55), right: 9 });
  else if (name === 'thumbs') Object.assign(b, { pitch: 0.14 * nod(t, 0.55), roll: 0.09, right: 14 });
  else if (name === 'victory') Object.assign(b, { pitch: -0.09, roll: 0.08, right: 16, left: 8 });
  else if (name === 'heart') Object.assign(b, { pitch: 0.1, roll: 0.11, right: -9, left: -11 });
  else if (name === 'shrug') {
    const lift = ease(t / 0.8) - 0.55 * ease((t - 1.4) / 0.9);
    Object.assign(b, { roll: 0.16 * take.tilt * lift, pitch: -0.03 * lift, right: 36 * lift, left: 36 * lift });
  } else if (name === 'surprised') Object.assign(b, { pitch: -0.11, right: 24, left: 24 });
  else if (name === 'think') b.right = 12;
  else if (name === 'listen') b.pitch = 0.03;
  else if (name === 'stretch') {
    const reach = ease(t / 1.2);
    Object.assign(b, { pitch: -0.2 * reach, roll: 0.08 * take.tilt * reach, right: 30 * reach, left: 30 * reach });
  } else if (name === 'yawn') Object.assign(b, { pitch: -0.14, roll: 0.06, right: 14, left: 8 });
  else if (name === 'roll') {
    // Up, back and down, one shoulder a little after the other.
    const lift = (at) => 34 * Math.sin(clamp((t - at) / 1.5) * Math.PI) ** 2;
    Object.assign(b, { right: lift(0), left: lift(0.25), roll: 0.1 * take.tilt * Math.sin(clamp(t / 2) * Math.PI * 2) });
  } else if (name === 'hop') {
    const lift = t < 1.2 ? 22 * Math.sin(((t % 0.6) / 0.6) * Math.PI) ** 2 : 0;
    Object.assign(b, { right: lift, left: lift, pitch: -0.002 * lift });
  } else if (name === 'breathe') {
    const lift = 22 * Math.sin(clamp(t / 3.2) * Math.PI) ** 2;
    Object.assign(b, { right: lift, left: lift, pitch: -0.004 * lift });
  }
  for (const key in b) b[key] *= take.strength;
  b.pitch += 0.06 * beat; // the head dips with the stresses of the voice
  if (take.swap) Object.assign(b, { yaw: -b.yaw, roll: -b.roll, right: b.left, left: b.right });
  return [b.yaw, b.pitch, b.roll, b.right, b.left];
}

// ------------------------------------------------------------------ motion

// The hand between two poses; every part of it may be at its own point.
function between(a, b, place, turn, fingers, arc) {
  const s = ease(place);
  const lift = Math.sin(s * Math.PI) * arc; // hands travel in arcs, not lines
  const q = ease(turn);
  const y = unit(a.y.map((v, i) => mix(v, b.y[i], q)));
  const z = a.z.map((v, i) => mix(v, b.z[i], q));
  return {
    at: [mix(a.at[0], b.at[0], s) - lift * 0.3, mix(a.at[1], b.at[1], s), mix(a.at[2], b.at[2], s) + lift],
    elbow: a.elbow.map((v, i) => mix(v, b.elbow[i], s)),
    y,
    z: unit(sub(z, scale(y, dot(z, y)))),
    curl: a.curl.map((v, i) => mix(v, b.curl[i], ease(fingers[i]))),
    spread: mix(a.spread, b.spread, ease(fingers[2])),
    out: mix(a.out, b.out, ease(fingers[0])),
  };
}

// All numbers of a pose in a row, and back.
const flatten = (p) => [...p.at, ...p.elbow, ...p.y, ...p.z, ...p.curl, p.spread, p.out];
function unflatten(v) {
  const y = unit(v.slice(6, 9));
  const z = v.slice(9, 12);
  return {
    at: v.slice(0, 3), elbow: v.slice(3, 6), y, z: unit(sub(z, scale(y, dot(z, y)))),
    curl: v.slice(12, 17), spread: v[17], out: v[18],
  };
}

// Inertia: each number is pulled towards its target like a well damped spring,
// so speed never changes abruptly. In small steps, to stay stable.
function follow(value, speed, target, dt, pull = 19) {
  const damping = 0.9;
  const steps = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / steps;
  for (let step = 0; step < steps; step++) {
    for (let k = 0; k < value.length; k++) {
      speed[k] += (pull * pull * (target[k] - value[k]) - 2 * damping * pull * speed[k]) * h;
      value[k] += speed[k] * h;
    }
  }
}

// ---------------------------------------------------------------- renderer

export function createHands(gl, createProgram, calm) {
  let program;
  const u = {};
  const buffers = (attributes, indices) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    for (const [name, data, size, type] of attributes) {
      const location = gl.getAttribLocation(program, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, type ?? gl.FLOAT, false, 0, 0);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: indices.length };
  };

  // The forearm: rings around the way from just inside the hand to the elbow.
  const tube = [];
  const faces = [];
  const ROUND = 28, RINGS = 30;
  for (let r = 0; r <= RINGS; r++) {
    for (let s = 0; s <= ROUND; s++) {
      const angle = (s / ROUND) * Math.PI * 2;
      tube.push(Math.cos(angle), -0.05 + (r / RINGS) * 1.0, Math.sin(angle));
      if (r < RINGS && s < ROUND) {
        const a = r * (ROUND + 1) + s, b = a + ROUND + 1;
        faces.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  let forearm;

  let model = null;
  let bonesFor = null; // bone matrices for a posture, see createSkin
  let hand = null;
  let place = null;
  const handBuffers = () => buffers([
    ['position', model.positions, 3], ['normal', model.normals, 3],
    ['joint', model.joints, 4, gl.UNSIGNED_BYTE], ['weight', model.weights, 4],
  ], model.indices);
  // All that lives on the graphics chip; made again if that loses it.
  function build() {
    program = createProgram(gl, VERTEX, FRAGMENT);
    for (const name of ['arm', 'bones', 'turn', 'wrist', 'elbow', 'side', 'viewScale', 'viewShift', 'warmth', 'tone', 'glint']) {
      u[name] = gl.getUniformLocation(program, name);
    }
    forearm = buffers([['position', new Float32Array(tube), 3]], new Uint16Array(faces));
    hand = model ? handBuffers() : null;
  }
  build();
  fetch(new URL('hand.glb', import.meta.url))
    .then((response) => {
      if (!response.ok) throw new Error(`hand.glb: HTTP ${response.status}`);
      return response.arrayBuffer();
    })
    .then((data) => {
      model = readGlb(data);
      place = upright(model);
      bonesFor = createSkin(model, place);
      hand = handBuffers();
    })
    .catch((error) => console.error(error)); // the figure then simply has no hands

  const queue = []; // gestures still to come: { name, seconds }
  let shown = ''; // the gesture being made
  let since = 0;
  let lively = 1; // how much she moves, depends on her character
  let loud = 0; // smoothed voice, to find its stresses
  // For each hand: where it came from, and where it is.
  const hands = [-1, 1].map(() => ({ from: REST, now: REST, started: -9, value: flatten(REST), speed: flatten(REST).map(() => 0) }));
  const sides = [1, -1]; // the second is mirrored
  let take = newTake('');
  let taken = ''; // what the take was made for
  // yaw, pitch, roll and the two shoulders, read by avatar.js
  const body = [0, 0, 0, 0, 0];
  const bodySpeed = [0, 0, 0, 0, 0];

  function choose(now, state) {
    if (state === 'offline') return '';
    if (state === 'thinking') return 'think';
    while (queue.length && queue[0].until !== undefined && now > queue[0].until) queue.shift();
    if (queue.length) {
      queue[0].until ??= now + queue[0].seconds;
      return queue[0].name || (state === 'speaking' ? 'low' : '');
    }
    return ''; // while she listens to you, nothing gets in the way
  }

  return {
    body,
    build,

    // Queues a gesture ('' rests for that long); without a name, forgets all.
    // An idle one (something of her own) makes way for any other.
    gesture(name, seconds = 2, idle = false) {
      if (queue[0]?.idle) queue.shift();
      if (name === null || name === undefined) queue.length = 0;
      else if (queue.length < 6 && (name === '' || GESTURES[name])) queue.push({ name, seconds, idle });
    },

    // Stops what she was doing by herself, if anything.
    stopIdle() {
      if (queue[0]?.idle) queue.shift();
    },

    setLively(value) {
      lively = value;
    },

    // Returns whether a hand is noticeably moving.
    draw({ now, dt, state, talk, viewScale, viewShift, look }) {
      if (!hand) return false;
      const name = choose(now, state);
      // The same gesture asked for again is a new take of it.
      const asked = queue[0]?.name === name ? queue[0] : name;
      if (asked !== taken) {
        taken = asked;
        take = newTake(name);
        take.strength = Math.min(1.35, take.strength * lively);
        take.tempo /= 0.7 + 0.3 * lively;
        for (const each of hands) {
          each.from = each.now;
          each.started = now;
        }
        shown = name;
        since = now;
      }
      // A stress is where the voice suddenly gets louder than just before.
      const beat = state === 'speaking' ? clamp((talk - loud) * 2.2) : 0;
      loud += (talk - loud) * Math.min(1, dt * 4);

      gl.useProgram(program);
      gl.clear(gl.DEPTH_BUFFER_BIT); // the hands are in front of the bust
      gl.disable(gl.CULL_FACE);
      gl.uniform2f(u.viewScale, ...viewScale);
      gl.uniform1f(u.viewShift, viewShift);
      gl.uniform1f(u.warmth, talk);
      gl.uniform3fv(u.tone, look.tone.flatMap((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)));
      gl.uniform3f(u.glint, ...look.glint);

      const age = now - since;
      const t = calm.matches ? 1 : Math.max(0, age - take.delay);
      const made = shown ? GESTURES[shown](t, beat * take.strength) : [];
      if (take.swap) made.reverse();
      follow(body, bodySpeed, bodyLanguage(shown, t, beat, take), dt, 9);

      const drawn = [];
      hands.forEach((each, i) => {
        const target = made[i] ? vary(made[i], take.hands[i]) : REST;
        // Up comes quicker than down; the arm sinks back without any hurry.
        const seconds = (target === REST ? 0.85 : 0.56) * take.tempo;
        const passed = now - each.started - i * 0.05; // never quite in step
        // The wrist leads, the hand turns after it, then finger after finger.
        const wanted = between(each.from, target, passed / seconds, (passed - 0.06) / seconds,
          [0, 1, 2, 3, 4].map((f) => (passed - 0.09 - f * 0.028) / seconds),
          target === REST ? 30 : 70);
        follow(each.value, each.speed, flatten(wanted), dt);
        each.now = unflatten(each.value);
        if (each.now.at[1] > CENTER_PY - 1310) drawn.push([each.now, sides[i], i]);
      });

      for (const [{ at, elbow, y, z, curl, spread, out }, side, i] of drawn) {
        const x = cross(y, z);
        const alive = calm.matches ? 0 : 1;
        const fingers = curl.map((c, f) => c + alive * 0.022 * wobble(now, 1.3 + f * 0.23, f * 2 + i * 3));
        // The hands rise and fall with the breathing of the bust.
        const wrist = [at[0] + alive * 3 * wobble(now, 0.9, i), at[1] + alive * 4 * wobble(now, 1.5), at[2]];
        gl.uniform1f(u.side, side);
        gl.uniformMatrix3fv(u.turn, false, [...x, ...y, ...z]);
        gl.uniform3f(u.wrist, ...wrist);
        gl.uniform3f(u.elbow, ...elbow);
        gl.uniformMatrix4fv(u.bones, false, bonesFor(fingers, spread, out));
        // First only the depth, then the colour of what is in front: soft
        // edges and the fading arm never show what lies behind them twice.
        for (const colour of [false, true]) {
          gl.colorMask(colour, colour, colour, colour);
          gl.depthFunc(colour ? gl.LEQUAL : gl.LESS);
          for (const [mesh, isArm] of [[hand, 0], [forearm, 1]]) {
            gl.uniform1i(u.arm, isArm);
            gl.bindVertexArray(mesh.vao);
            gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
          }
        }
        gl.depthFunc(gl.LESS);
      }
      gl.bindVertexArray(null);
      gl.enable(gl.CULL_FACE);
      // Wrist speed in design units a second, and how fast fingers close.
      return drawn.length > 0
        && hands.some(({ speed }) => Math.hypot(speed[0], speed[1], speed[2]) > 30 || speed.slice(12, 17).some((v) => Math.abs(v) > 0.15));
    },
  };
}
