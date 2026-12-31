// The light in the big button: six soft ribbons that swing through one another
// and add up to white where they meet. At rest they move calmly; while the
// phone listens they grow and hurry along with the voice. The numbers below
// were fitted to a screen recording of the light it is meant to look like.

const FRAME = { half: 68.10, ends: 1.366, base: 6.625, falloff: 0.600, tips: 3.408 };
const RIBBONS = [
  { offset: -10.311, swing: 6.060, waves: 1.113, phase: -0.491, speed: -0.651, thick: 4.570, low: 1.190, ripple: 0.338, rippleWaves: 0.924, ripplePhase: -2.567, rippleSpeed: 0.789,
    tint: [0.110, 0.560, 0.970] },
  { offset: -10.959, swing: 9.266, waves: 0.855, phase: 0.228, speed: 0.460, thick: 6.561, low: 0.931, ripple: 0.328, rippleWaves: 1.182, ripplePhase: -2.971, rippleSpeed: -0.429,
    tint: [0.720, 2.180, 1.280] },
  { offset: 2.773, swing: 5.413, waves: 1.123, phase: 6.413, speed: 0.668, thick: 4.422, low: 1.002, ripple: 0.281, rippleWaves: 0.980, ripplePhase: -1.995, rippleSpeed: -1.752,
    tint: [0.200, 1.050, 1.550] },
  { offset: 0.885, swing: 9.630, waves: 0.904, phase: -3.636, speed: 0.535, thick: 2.647, low: 0.841, ripple: 0.297, rippleWaves: 1.521, ripplePhase: -1.045, rippleSpeed: 0.870,
    tint: [0.780, 0.960, 0.800] },
  { offset: 1.044, swing: 11.938, waves: 0.750, phase: 2.183, speed: 0.383, thick: 4.334, low: 1.318, ripple: 0.368, rippleWaves: 1.533, ripplePhase: 0.389, rippleSpeed: 0.891,
    tint: [0.060, 0.930, 0.850] },
  { offset: 10.606, swing: 8.874, waves: 0.869, phase: 0.586, speed: 0.453, thick: 7.388, low: 0.752, ripple: 0.292, rippleWaves: 1.258, ripplePhase: -1.906, rippleSpeed: -1.531,
    tint: [0.060, 0.280, 0.900] },
];

const VERTEX = 'attribute vec2 spot; void main() { gl_Position = vec4(spot, 0.0, 1.0); }';
const FRAGMENT = `
precision highp float;
uniform vec2 canvas;      // pixels
uniform vec2 room;        // the same in CSS pixels
uniform vec4 frame;       // half length, sharpness of the ends, baseline, falloff
uniform float tips;
uniform float grow;
uniform vec4 shape[6];    // offset, swing, waves, phase
uniform vec4 body[6];     // thickness, lower half, ripple, ripple waves
uniform float ripple[6];  // ripple phase
uniform vec3 tint[6];
void main() {
  vec2 at = (gl_FragCoord.xy / canvas - 0.5) * room;
  float y = -at.y;
  float u = clamp(at.x / (2.0 * frame.x) + 0.5, 0.0, 1.0);
  float ends = pow(max(sin(3.14159265 * u), 0.0), frame.y);
  if (ends <= 0.0008) { gl_FragColor = vec4(0.0); return; }
  vec3 light = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float middle = frame.z + ends * (shape[i].x + shape[i].y * sin(6.2831853 * shape[i].z * u + shape[i].w)) * grow;
    float half_ = body[i].x * ends * (1.0 + body[i].z * sin(6.2831853 * body[i].w * u + ripple[i])) * grow + 0.25;
    float d = (y - middle) / half_;
    if (d > 0.0) d /= body[i].y;
    light += tint[i] * exp(-frame.w * d * d);
  }
  vec3 colour = 1.0 - exp(-light * min(1.0, ends * tips));
  gl_FragColor = vec4(colour, max(colour.r, max(colour.g, colour.b)));
}`;

const TURN = Math.PI * 2;

// The WebGL side, or null where there is none.
function painter(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  if (!gl) return null;
  let at = null; // the uniforms, once the program stands

  function setUp() {
    const program = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const spot = gl.getAttribLocation(program, 'spot');
    gl.enableVertexAttribArray(spot);
    gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, 0, 0);
    at = {};
    for (const name of ['canvas', 'room', 'frame', 'tips', 'grow', 'shape', 'body', 'ripple', 'tint']) at[name] = gl.getUniformLocation(program, name);
    gl.uniform4f(at.frame, FRAME.half, FRAME.ends, FRAME.base, FRAME.falloff);
    gl.uniform1f(at.tips, FRAME.tips);
    gl.uniform4fv(at.body, RIBBONS.flatMap((r) => [r.thick, r.low, r.ripple, r.rippleWaves]));
    gl.uniform3fv(at.tint, RIBBONS.flatMap((r) => r.tint));
    return true;
  }

  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); at = null; });
  canvas.addEventListener('webglcontextrestored', setUp);
  if (!setUp()) return null;

  const shape = new Float32Array(RIBBONS.length * 4);
  const ripple = new Float32Array(RIBBONS.length);
  return (clock, grow) => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!at || !width || !height) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1); // it is all soft light
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    RIBBONS.forEach((r, i) => {
      shape.set([r.offset, r.swing, r.waves, (r.phase + r.speed * clock) % TURN], i * 4);
      ripple[i] = (r.ripplePhase + r.rippleSpeed * clock) % TURN;
    });
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(at.canvas, canvas.width, canvas.height);
    gl.uniform2f(at.room, width, height);
    gl.uniform1f(at.grow, grow);
    gl.uniform4fv(at.shape, shape);
    gl.uniform1fv(at.ripple, ripple);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

// Without WebGL the same colours stand still as a simple lens.
function plain(canvas) {
  const brush = canvas.getContext('2d');
  return () => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!brush || !width || !height) return;
    canvas.width = width;
    canvas.height = height;
    const down = brush.createLinearGradient(0, height * 0.3, 0, height * 0.85);
    ['#1f8a6a00', '#8ff5cf', '#f2fffb', '#45d6d0', '#2560ff00'].forEach((colour, i) => down.addColorStop(i / 4, colour));
    brush.fillStyle = down;
    brush.beginPath();
    brush.moveTo(width * 0.09, height * 0.58);
    brush.quadraticCurveTo(width / 2, height * 0.06, width * 0.91, height * 0.58);
    brush.quadraticCurveTo(width / 2, height * 1.04, width * 0.09, height * 0.58);
    brush.fill();
  };
}

/** `canvas` lies in the button, `halo` is the green light around it while it listens. */
export function createWave(canvas, halo) {
  let paint = null;
  let frame = 0;
  let before = 0;
  let painted = 0;
  let clock = 0.2; // seconds of the ribbons' own time
  let level = 0;
  let loud = 0; // what the microphone says
  let hot = 0; // 0 resting … 1 listening
  let listening = false;

  function draw() {
    paint ??= painter(canvas) ?? plain(canvas);
    paint(clock, 1 + hot * (0.1 + 0.35 * level));
  }

  function glow() {
    halo.style.opacity = (hot * (0.4 + 0.6 * level)).toFixed(3);
    halo.style.scale = (1 + hot * level * 0.1).toFixed(3);
  }

  function step(now) {
    frame = requestAnimationFrame(step);
    const passed = before ? Math.min(0.1, (now - before) / 1000) : 0.016;
    before = now;
    // Quickly up, slowly down: the voice is followed without flicker.
    const want = listening ? loud : 0;
    level += (want - level) * (1 - Math.exp(-passed / (want > level ? 0.06 : 0.26)));
    hot += ((listening ? 1 : 0) - hot) * (1 - Math.exp(-passed / 0.4));
    clock += passed * (1 + 1.6 * hot + 1.4 * level);
    glow();
    if (hot < 0.02 && now - painted < 30) return; // at rest half as often
    painted = now;
    draw();
  }

  return {
    listen(on) {
      listening = on;
      if (!on) loud = 0;
    },
    level(value) { loud = Math.max(0, Math.min(1, value)); },
    /** `moving` false: nothing runs. */
    run(moving) {
      if (moving) {
        if (!frame) { before = 0; frame = requestAnimationFrame(step); }
        return;
      }
      cancelAnimationFrame(frame);
      frame = 0;
    },
    /** One picture, where nothing is to move. */
    still() {
      hot = listening ? 1 : 0;
      level = 0;
      glow();
      draw();
    },
  };
}
