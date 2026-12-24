// The figure's hands and forearms. They come up from below and fade out before
// the elbow, so the arms are never seen whole. Each arm is one soft shape made
// of rounded segments, coloured like the bust. Same coordinates as avatar.js:
// x from the centre line, py downwards.

const SEGMENTS = 14; // forearm, palm (3), four fingers (2 each), thumb (2)
const SIZE = 1.18; // of the hands

// ----------------------------------------------------------------- shaders

const VERTEX = `#version 300 es
in vec2 corner;
uniform vec4 box;
uniform vec2 viewScale;
uniform float viewShift;
out vec2 vP;
void main() {
  vP = mix(box.xy, box.zw, corner);
  gl_Position = vec4(vP.x * viewScale.x, (600.0 - vP.y + viewShift) * viewScale.y, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vP;
uniform vec4 segment[${SEGMENTS}];   // from.xy, to.xy
uniform vec2 radius[${SEGMENTS}];    // at from, at to
uniform vec2 wrist;
uniform vec2 toElbow;
uniform float warmth;
out vec4 color;

// Distance to a segment with round ends of different size (after I. Quilez).
float cone(vec2 p, vec4 s, vec2 r) {
  p -= s.xy;
  vec2 ba = s.zw - s.xy;
  float h = dot(ba, ba);
  float diff = r.x - r.y;
  if (h <= diff * diff + 1.0) return min(length(p) - r.x, length(p - ba) - r.y);
  vec2 q = vec2(abs(dot(p, vec2(ba.y, -ba.x))), dot(p, ba)) / h;
  vec2 c = vec2(sqrt(h - diff * diff), diff);
  float k = c.x * q.y - c.y * q.x;
  if (k < 0.0) return sqrt(h * dot(q, q)) - r.x;
  if (k > c.x) return sqrt(h * (dot(q, q) + 1.0 - 2.0 * q.y)) - r.y;
  return dot(c, q) - r.x;
}

float merge(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

void main() {
  float d = cone(vP, segment[0], radius[0]);
  for (int i = 1; i < 4; i++) d = merge(d, cone(vP, segment[i], radius[i]), 12.0);
  float fingers = 1e5;
  for (int i = 4; i < ${SEGMENTS}; i++) {
    float f = cone(vP, segment[i], radius[i]);
    fingers = min(fingers, f);
    d = merge(d, f, 5.0);
  }

  // 0 at the wrist, 1 at the elbow, negative towards the fingertips.
  float t = dot(vP - wrist, toElbow) / dot(toElbow, toElbow);
  vec3 base = mix(vec3(0.97, 0.42, 0.44), vec3(0.99, 0.48, 0.30), smoothstep(-0.75, -0.25, t));
  base = mix(base, vec3(1.0, 0.57, 0.20), smoothstep(-0.25, 0.1, t));
  base = mix(base, vec3(0.77, 0.69, 0.85), smoothstep(0.15, 0.6, t));
  vec3 rim = mix(vec3(1.0, 0.79, 0.38), vec3(0.89, 0.89, 0.96), smoothstep(0.1, 0.6, t));

  float aa = max(fwidth(d), 0.8);
  float inside = smoothstep(0.0, 1.0, clamp(-d / 24.0, 0.0, 1.0));
  vec3 c = mix(rim, base, inside);
  // Fingers keep a fine light outline, also where they lie on the palm.
  c = mix(c, vec3(1.0, 0.82, 0.55), exp(-abs(fingers) / 4.0) * 0.34);
  c = mix(c, vec3(1.0, 0.93, 0.8), warmth * 0.12);

  // A faint halo sets the hand apart from the chest behind it.
  float cover = 1.0 - smoothstep(-aa, aa, d);
  float halo = 0.36 * exp(-max(d, 0.0) / 12.0);
  float alpha = cover * mix(0.88, 1.0, inside);
  vec4 shape = vec4(c * alpha, alpha);
  vec4 glow = vec4(vec3(1.0, 0.94, 0.86) * halo, halo);
  color = shape + glow * (1.0 - alpha);
  color *= (1.0 - smoothstep(0.3, 0.92, t)) * (1.0 - smoothstep(975.0, 1085.0, vP.y));
}`;

// ------------------------------------------------------------------- poses

// A pose of the right hand (on the viewer's right); the left one is mirrored.
// angle: 0 = fingers up, positive = tilted outwards. curl: 0 open … 1 folded,
// for thumb, index, middle, ring, little finger.
const pose = (x, y, angle, ex, ey, curl, spread = 0.5, thumb = 0.75) =>
  [x, y, angle, ex, ey, ...curl, spread, thumb];

const OPEN = [0, 0, 0, 0, 0];
const RELAXED = [0.15, 0.1, 0.16, 0.22, 0.28];
const REST = pose(300, 1330, 0.1, 380, 1600, RELAXED);

// Each gesture gives [right, left] for the time t since it began.
// talk (0 … 1) is how loud the figure is speaking right now.
const GESTURES = {
  wave: (t) => [pose(305, 640, 0.12 + 0.34 * Math.sin(t * 9), 420, 950, OPEN, 0.9), null],
  explain: (t, talk) => [
    pose(275, 850 - talk * 45, 0.55 + 0.18 * Math.sin(t * 3.1), 420, 1100, RELAXED, 0.7),
    pose(290, 885 - talk * 35, 0.6 + 0.18 * Math.sin(t * 2.6 + 2), 430, 1130, RELAXED, 0.7),
  ],
  right: (t, talk) => [
    pose(250 + 22 * Math.sin(t * 2.4), 805 - talk * 55, 0.25 + 0.22 * Math.sin(t * 2.9), 400, 1080, RELAXED, 0.7),
    null,
  ],
  left: (t, talk) => [
    null,
    pose(250 + 22 * Math.sin(t * 2.4), 805 - talk * 55, 0.25 + 0.22 * Math.sin(t * 2.9), 400, 1080, RELAXED, 0.7),
  ],
  point: (t, talk) => [
    pose(255, 735 - talk * 30 + 12 * Math.sin(t * 6), -0.04, 370, 1040, [0.7, 0, 1, 1, 1], 0.2, 0.5),
    null,
  ],
  thumbs: (t) => [pose(235, 745 - 22 * Math.abs(Math.sin(t * 4)) * Math.exp(-t), 1.45, 400, 990, [0, 1, 1, 1, 1], 0, 1.5), null],
  victory: (t) => [pose(275, 690, 0.12 + 0.08 * Math.sin(t * 5), 400, 990, [0.85, 0, 0, 1, 1], 1.6, 0.3), null],
  heart: (t) => [pose(140, 905 + 5 * Math.sin(t * 2), -1.0, 355, 1070, [0.1, 0.05, 0.08, 0.12, 0.18], 0.25, 0.6), null],
  shrug: (t) => {
    const hand = pose(330, 795 - 30 * Math.sin(Math.min(1, t * 1.5) * Math.PI / 2), 1.1, 405, 1070, OPEN, 0.8, 0.9);
    return [hand, hand];
  },
  surprised: (t) => {
    const hand = pose(290, 660 + 6 * Math.sin(t * 14) * Math.exp(-t * 2), 0.22, 390, 980, OPEN, 1.5, 1.0);
    return [hand, hand];
  },
  think: (t) => [pose(112, 738 + 4 * Math.sin(t * 2.2), -0.48, 250, 1060, [0.25, 0.05, 0.8, 0.9, 0.95], 0.2, 0.55), null],
  listen: () => [pose(272, 985, 0.35, 400, 1220, RELAXED, 0.5), null],
};

// Picks a gesture that suits a sentence; turn varies the neutral ones.
export function gestureFor(sentence, mood, turn = 0) {
  const s = sentence.toLowerCase();
  const has = (words) => new RegExp(`(?<![a-zäöüß])(${words})`).test(s);
  if (has('hallo|hi(?![a-zäöüß])|hey|guten (morgen|tag|abend)|tschüss|bis bald|bis später|gute nacht|willkommen')) return 'wave';
  if (has('leid|traurig|schade|fühl|umarm|herz|liebe?(?![a-zäöüß])|danke|für dich da')) return 'heart';
  if (has('geschafft|juhu|hurra|gewonnen|bestanden')) return 'victory';
  if (has('super|toll|klasse|prima|perfekt|großartig|glückwunsch|gratul|gut gemacht|sehr gut|gerne?(?![a-zäöüß])')) return 'thumbs';
  if (has('wow|wahnsinn|unglaublich|echt\\?|wirklich\\?') || mood === 'surprised') return 'surprised';
  if (has('wichtig|achtung|vorsicht|tipp|denk dran|merk|zuerst|erstens')) return 'point';
  if (s.trim().endsWith('?') || has('vielleicht|keine ahnung|weiß nicht|nicht sicher')) return 'shrug';
  return ['explain', 'right', 'explain', 'left'][turn % 4];
}

// ---------------------------------------------------------------- geometry

// The rounded segments of one hand, from its pose.
function build([x, y, angle, ex, ey, thumbCurl, c1, c2, c3, c4, spread, thumbAngle], side, segment, radius) {
  const along = [Math.sin(angle), -Math.cos(angle)];
  const across = [Math.cos(angle), Math.sin(angle)];
  const at = (u, v) => [x + (along[0] * u + across[0] * v) * SIZE, y + (along[1] * u + across[1] * v) * SIZE];
  const towards = (from, a, length) =>
    [from[0] + Math.sin(a) * length * SIZE, from[1] - Math.cos(a) * length * SIZE];
  let i = 0;
  const add = (from, to, a, b) => {
    segment.set([from[0] * side, from[1], to[0] * side, to[1]], i * 4);
    radius.set([a * SIZE, b * SIZE], i * 2);
    i++;
  };

  add([ex, ey], [x, y], 54, 29);
  add([x, y], at(80, 0), 34, 41);
  add(at(6, -12), at(82, -28), 26, 17);
  add(at(6, 12), at(80, 28), 26, 17);
  [c1, c2, c3, c4].forEach((curl, finger) => {
    const offset = (finger - 1.5) * 28;
    const base = at(90 - Math.abs(offset) * 0.2, offset);
    const direction = angle + (finger - 1.5) * spread * 0.13;
    const length = [1, 1.09, 1.02, 0.8][finger];
    const middle = towards(base, direction, 49 * length * (1 - 0.6 * curl));
    const tip = towards(middle, direction, 40 * length * (1 - 1.9 * curl));
    add(base, middle, 15, 13.5);
    add(middle, tip, 13.5, 12);
  });
  const root = at(24, -28);
  const out = angle - thumbAngle;
  const knuckle = towards(root, out, 52 * (1 - 0.3 * thumbCurl));
  add(root, knuckle, 22, 17);
  add(knuckle, towards(knuckle, out + 0.3 + 0.9 * thumbCurl, 39 * (1 - 0.5 * thumbCurl)), 17, 13.5);
}

// ---------------------------------------------------------------- renderer

export function createHands(gl, createProgram, calm) {
  const program = createProgram(gl, VERTEX, FRAGMENT);
  const u = {};
  for (const name of ['box', 'viewScale', 'viewShift', 'segment', 'radius', 'wrist', 'toElbow', 'warmth']) {
    u[name] = gl.getUniformLocation(program, name);
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  // Right and left; every number of the pose follows its target like a spring.
  const hands = [1, -1].map((side) => ({ side, now: REST.slice(), speed: REST.map(() => 0) }));
  const segment = new Float32Array(SEGMENTS * 4);
  const radius = new Float32Array(SEGMENTS * 2);
  const queue = []; // gestures still to come: { name, seconds }
  let shown = ''; // the gesture being made
  let since = 0;
  let nextFidget = 9;

  function choose(now, state) {
    if (state === 'offline') return '';
    if (state === 'thinking') return 'think';
    while (queue.length && queue[0].until !== undefined && now > queue[0].until) queue.shift();
    if (queue.length) {
      queue[0].until ??= now + queue[0].seconds;
      return queue[0].name;
    }
    if (state === 'speaking') return 'explain';
    if (state === 'listening') return 'listen';
    // Now and then a small movement of its own while resting.
    if (now > nextFidget) {
      nextFidget = now + 14 + Math.random() * 12;
      queue.push({ name: Math.random() < 0.5 ? 'listen' : 'right', seconds: 1.6 });
    }
    return '';
  }

  return {
    // Queues a gesture; without a name, forgets everything queued.
    gesture(name, seconds = 2) {
      if (!name) queue.length = 0;
      else if (queue.length < 6 && GESTURES[name]) queue.push({ name, seconds });
    },

    draw({ now, dt, state, talk, viewScale, viewShift }) {
      const name = choose(now, state);
      if (name !== shown) {
        shown = name;
        since = now;
      }
      const t = calm.matches ? 1 : now - since;
      const targets = name ? GESTURES[name](t, talk) : [null, null];

      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.uniform2f(u.viewScale, ...viewScale);
      gl.uniform1f(u.viewShift, viewShift);
      gl.uniform1f(u.warmth, talk);

      hands.forEach((hand, index) => {
        const target = targets[index] ?? REST;
        // Two small steps keep the spring stable at 30 pictures a second.
        for (let step = 0; step < 2; step++) {
          for (let k = 0; k < target.length; k++) {
            hand.speed[k] += ((target[k] - hand.now[k]) * 80 - hand.speed[k] * 14) * (dt / 2);
            hand.now[k] += hand.speed[k] * (dt / 2);
          }
        }
        if (hand.now[1] > 1230) return; // out of sight
        build(hand.now, hand.side, segment, radius);
        let left = Infinity, top = Infinity, right = -Infinity;
        for (let i = 0; i < SEGMENTS; i++) {
          const r = Math.max(radius[i * 2], radius[i * 2 + 1]) + 34;
          left = Math.min(left, segment[i * 4] - r, segment[i * 4 + 2] - r);
          right = Math.max(right, segment[i * 4] + r, segment[i * 4 + 2] + r);
          top = Math.min(top, segment[i * 4 + 1] - r, segment[i * 4 + 3] - r);
        }
        const [x, y, , ex, ey] = hand.now;
        gl.uniform4f(u.box, left, top, right, 1085);
        gl.uniform4fv(u.segment, segment);
        gl.uniform2fv(u.radius, radius);
        gl.uniform2f(u.wrist, x * hand.side, y);
        gl.uniform2f(u.toElbow, (ex - x) * hand.side, ey - y);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      });

      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
    },
  };
}
