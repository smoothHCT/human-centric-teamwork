// „Strömung“: about four thousand particles, each a short stroke of light. Where
// one is, is a function of the particle and the time only, worked out on the
// graphics chip; the page says which shape (a few numbers) and sends points to
// aim at once. Nothing is done per particle here, and nothing of the page is
// touched while it moves.
//
// A layer is a group of particles with its shapes. A new shape does not replace
// the old one: each particle bends over from where it is, a little later than
// its neighbour. There are two canvases: one behind the page and one over it,
// which lies there only while something is drawn on the interface itself.
//
// It rests while a finger or a scroll moves, while the page is hidden, and a
// while after the last touch; with less motion asked for, each change is one
// still picture. Without WebGL the style sheet's gradients stand in (no-gl).
// Where there is no graphics chip to do it (WebGL worked out in software), it
// draws coarser and far less often, so that the page stays quick to use.

export const COUNT = 4000;
const JOINTS = 4; // of a stroke's tail
const LANES = 46;
const IDLE_AFTER = 11000; // ms without a touch, a key or a change
const REST_OVER = 1.4; // s: how long the flow takes to stand still
const SETTLE = 160; // ms after the last scroll or finger until it goes on
const MAX_PIXELS = 1150000;
const RECTS = 10;

const KINDS = { none: 0, river: 1, wave: 2, swirl: 3, tiles: 4, rim: 5, points: 6, burst: 7, threads: 8, braid: 9 };

const VERTEX = `
precision highp float;
attribute vec3 a_c;
attribute vec4 a_p, a_q, a_t0, a_t1, a_t2;
uniform vec2 u_view;
uniform float u_t, u_m, u_dt, u_alpha, u_width, u_level, u_white;
uniform vec3 u_kind, u_start, u_dur, u_spread, u_amp;
uniform vec4 u_p[9];
uniform vec4 u_rect[${RECTS}];
uniform vec4 u_tint[${RECTS}];
uniform float u_share[${RECTS}];
uniform vec3 u_c1, u_c2, u_c3;
varying vec4 v_c;
varying float v_s;
const float PI = 3.14159265, TAU = 6.2831853;
float sp;
vec4 tint;

float ease(float x){ return x*x*x*(x*(6.*x-15.)+10.); }
int pick(){
  for(int i = 0; i < ${RECTS - 1}; i++) if(a_q.z <= u_share[i]) return i;
  return ${RECTS - 1};
}

// x, y, how strong, and whether it is writing
vec4 shape(float kind, vec4 A, vec4 B, vec4 C, vec4 tg, float t, float m){
  float v = a_p.y, lane = a_p.z, g = a_q.x, k = a_q.z;
  bool stray = a_p.w > .5;
  if(kind < 1.5){ // river along a curve
    float u = fract(a_p.x + t*C.y*sp), mu = 1.-u;
    vec2 pos = mu*mu*mu*A.xy + 3.*mu*mu*u*A.zw + 3.*mu*u*u*B.xy + u*u*u*B.zw;
    vec2 tn = 3.*mu*mu*(A.zw-A.xy) + 6.*mu*u*(B.xy-A.zw) + 3.*u*u*(B.zw-B.xy);
    vec2 n = vec2(-tn.y, tn.x) / max(length(tn), .001);
    float phi = u*C.z - t*.42, w = C.x*(.35+.65*sin(PI*u));
    float o = v*w*cos(phi) + v*v*w*.35*sin(u*9.-t*.6)
      + (7.*sin(u*13.+lane*.33-t*1.1) + 4.*sin(u*29.+lane*.9+t*.8)) * min(1., C.x/60.);
    if(stray) o += g*w*2.1;
    float al = min(1., min(u*7., (1.-u)*7.)) * (stray ? .38 : .5+.42*v*sin(phi));
    pos += n*o;
    if(C.w > 0.) al *= 1. - smoothstep(C.w-70., C.w+30., pos.y);
    return vec4(pos, al, 0.);
  }
  if(kind < 2.5){ // the voice as a wave
    float u = fract(a_p.x + t*.05*sp), x = A.z + u*A.w;
    float ex = (x - A.z - A.w*.5) / (A.w*.29), env = exp(-ex*ex);
    float amp = (A.y + u_level*B.y) * env, f = x*470./A.w;
    float s = sin(f*.031-t*6.2+v*1.7)*.62 + sin(f*.067+t*4.4+v*2.9)*.28 + sin(f*.013-t*2.1-v)*.25;
    float y = A.x + v*(8.+6.*env)*B.x + amp*s*(1.-.35*abs(v)) + amp*v*.35;
    if(stray) y += g*(28.*B.x + amp);
    return vec4(x, y, min(1., min(u*8., (1.-u)*8.)) * (stray ? .3 : .35+.6*(1.-abs(v)*.6)), 0.);
  }
  if(kind < 3.5){ // a swirl of three arms
    float q = fract(a_p.x - t*.085*sp*B.y), r = A.z*(.11 + pow(q, .9));
    float ang = mod(lane, 3.)*TAU/3. + q*6.4 - t*1.25*B.y + g*.62*(1.-.4*q) + (stray ? k*TAU : 0.) + v*.16;
    vec2 e = vec2(cos(ang)*r, sin(ang)*r*A.w);
    float c = cos(B.x), s = sin(B.x);
    return vec4(A.x + e.x*c - e.y*s, A.y + e.x*s + e.y*c + v*4.,
      min(1., (1.-q)*3.5) * (stray ? .28 : .9-q*.42) * min(1., .3+q*3.), 0.);
  }
  if(kind < 4.5){ // a current inside each of several bands
    float i = mod(lane + floor(k*7.), A.x);
    vec4 R = u_rect[int(i)];
    tint = u_tint[int(i)];
    float u = fract(a_p.x + t*A.y*sp + i*.13), env = sin(PI*u);
    float y = R.y + R.w*.5 + R.w*.22*sin(u*TAU + t*.9 + i*1.7) + v*R.w*A.z*(.35+.65*env) + 3.*sin(u*17.+lane*.5-t*2.);
    if(stray) y += g*R.w*.3;
    return vec4(R.x + u*R.z, y, sqrt(max(env, 0.)) * (stray ? .3 : .9), 0.);
  }
  if(kind < 5.5){ // a current round rounded rectangles
    int i = pick();
    vec4 R = u_rect[i];
    tint = u_tint[i];
    float r = min(B.x, min(R.z, R.w)*.5), a = R.z-2.*r, b = R.w-2.*r, arc = PI*.5*r, L = max(1., 2.*a+2.*b+4.*arc);
    float q = fract(a_p.x*2.), al, s;
    if(A.w < .99){
      s = fract(t*A.y/L + floor(a_p.x*2.)*.5 + float(i)*.23 - pow(q, 1.6)*A.w);
      al = (1.-q*.82) * (stray ? .22 : .9);
    } else {
      s = fract(a_p.x + t*A.y*sp/L);
      al = stray ? .28 : .7;
    }
    s *= L;
    vec2 pos, n;
    if(s < a){ pos = vec2(R.x+r+s, R.y); n = vec2(0., -1.); }
    else if((s -= a) < arc){ float w = -PI*.5+s/r; n = vec2(cos(w), sin(w)); pos = vec2(R.x+R.z-r, R.y+r) + n*r; }
    else if((s -= arc) < b){ pos = vec2(R.x+R.z, R.y+r+s); n = vec2(1., 0.); }
    else if((s -= b) < arc){ float w = s/r; n = vec2(cos(w), sin(w)); pos = vec2(R.x+R.z-r, R.y+R.w-r) + n*r; }
    else if((s -= arc) < a){ pos = vec2(R.x+R.z-r-s, R.y+R.w); n = vec2(0., 1.); }
    else if((s -= a) < arc){ float w = PI*.5+s/r; n = vec2(cos(w), sin(w)); pos = vec2(R.x+r, R.y+R.w-r) + n*r; }
    else if((s -= arc) < b){ pos = vec2(R.x, R.y+R.w-r-s); n = vec2(-1., 0.); }
    else { s -= b; float w = PI+s/r; n = vec2(cos(w), sin(w)); pos = vec2(R.x+r, R.y+r) + n*r; }
    float o = (v*.5 + (stray ? g*1.6 : 0.))*A.z + sin(a_p.x*40.+t*2.+lane)*A.z*.25;
    return vec4(pos + n*o, al, 0.);
  }
  if(kind < 6.5){ // points to aim at: letters, marks, nodes
    if(tg.z < -.5) return vec4(tg.xy, 0., 0.);
    vec2 pos = tg.xy + A.y*vec2(sin(t*5.+k*9.), cos(t*4.+a_q.y*9.));
    float al = A.w;
    if(A.x >= 0.){
      float d = clamp((m - A.x)/B.x*1.5 - a_q.w*.5, 0., 1.);
      pos += vec2(g*26.*d, -d*d*(24. + 46.*a_q.w));
      al *= 1. - d;
    }
    return vec4(pos, al, A.z);
  }
  if(kind < 7.5){ // a burst from a point
    float age = (m - A.w)/B.x;
    if(age < 0. || age > 1.) return vec4(A.xy, 0., 0.);
    float ang = k*TAU + v*.1, far = A.z*(1. - pow(1.-age, 3.))*(.3 + .7*fract(a_q.w*7.3));
    vec2 pos = A.xy + vec2(cos(ang), sin(ang))*far;
    pos.y += B.y*age*age;
    return vec4(pos, pow(1.-age, 1.4)*min(1., age*10.), 0.);
  }
  if(kind < 8.5){ // threads: along many short ways
    vec2 d = tg.zw - tg.xy;
    float len = length(d);
    if(len < .5) return vec4(tg.xy, 0., 0.);
    float u = fract(a_p.x + t*A.x*sp*min(1., 120./len)), env = sin(PI*u);
    vec2 n = vec2(-d.y, d.x)/len;
    vec2 pos = mix(tg.xy, tg.zw, u) + n*(v*A.y + sin(u*9.+lane+t*2.)*A.y*.35 + (stray ? g*A.y*2. : 0.));
    return vec4(pos, pow(max(env, 0.), .35)*(stray ? .3 : .85)*A.z, 0.);
  }
  // two strands that wind round each other
  float strand = mod(lane, 2.);
  tint = u_tint[strand > .5 ? 1 : 0];
  float u = fract(a_p.x + t*.04*sp), x = A.z + u*A.w, ph = x*B.x - t*B.y + strand*PI;
  float y = A.x + sin(ph)*A.y*(.45+.55*sin(PI*u)) + v*7.*B.z + (stray ? g*20.*B.z : 0.);
  return vec4(x, y, min(1., min(u*6., (1.-u)*6.)) * (stray ? .25 : .55+.35*cos(ph)), 0.);
}

vec4 bend(vec4 a, vec4 b, float s, float amp){
  vec2 d = b.xy - a.xy;
  float l = max(length(d), 1.), k = sin(PI*s)*amp*(a_p.y*.7+.55);
  return vec4(a.xy + d*s + vec2(-d.y, d.x)/l*k, mix(a.z, b.z, s), s > .97 ? b.w : 0.);
}

// (Loops, not six copies of the same code: it is built far quicker.)
vec4 chain(float t, float m){
  vec4 r = vec4(0.);
  for(int i = 0; i < 3; i++){
    float kind = u_kind[i];
    if(kind < .5) continue;
    float s = i == 0 ? 1. : clamp((m - u_start[i] - a_q.w*u_spread[i])/u_dur[i], 0., 1.);
    if(s <= 0.) continue;
    vec4 was = tint;
    vec4 n = shape(kind, u_p[i*3], u_p[i*3+1], u_p[i*3+2], i == 0 ? a_t0 : i == 1 ? a_t1 : a_t2, t, m);
    if(i == 0){ r = n; continue; }
    // (Out of nothing: it gathers from nearby.)
    if(i == 1 && u_kind.x < .5) r = vec4(n.xy + vec2(a_q.x*60., (a_q.z-.5)*160.), 0., 0.);
    r = bend(r, n, ease(s), u_amp[i]);
    if(s < .5 && was.w > 0.) tint = was;
  }
  return r;
}

void main(){
  sp = .9 + mod(a_p.z*37., 11.)/55.;
  // One piece of the tail: this end of it, and the other one.
  float j = a_c.x, o = a_c.y, side = a_c.z;
  vec4 head = vec4(0.), far = vec4(0.), own = vec4(0.);
  for(int e = 0; e < 2; e++){
    float back = e == 0 ? j : o;
    tint = vec4(0.);
    vec4 here = chain(u_t - back*u_dt, u_m - back*u_dt);
    if(e == 0){ head = here; own = tint; } else far = here;
  }
  vec2 d = (head.xy - far.xy) * sign(o - j);
  float l = length(d), al = head.z*u_alpha;
  vec2 dir = l > .01 ? d/l : vec2(1., 0.);
  bool written = head.w > .5;
  float size = written ? (a_q.z > .6 ? 2. : 1.45) : (a_q.y > .965 ? 3.1 : a_q.y > .7 ? 2. : 1.35);
  size *= u_width;
  float cap = j < .5 ? .5 : j > ${JOINTS - 0.5} ? -.5 : 0.;
  vec2 pos = head.xy + vec2(-dir.y, dir.x)*side*size*(1. - j/${JOINTS}.*.5)*.5 + dir*cap*size;
  al *= (1. - j/${JOINTS}.*.9) * (written ? .8 : a_q.y > .965 ? 1. : .9);
  float col = clamp(.5 + a_p.y*.5 + .12*sin(a_p.x*TAU), 0., 1.);
  vec3 c = col < .5 ? mix(u_c1, u_c2, col*2.) : mix(u_c2, u_c3, col*2.-1.);
  if(own.w > 0.) c = mix(own.rgb*.78, mix(own.rgb, vec3(1.), .3), col);
  if(a_q.z > 1. - u_white || (written && a_q.z > .35)) c = vec3(.894, .94, 1.);
  al = clamp(al, 0., 1.);
  // (Both ends of a piece must decide alike, or it would stretch to nowhere.)
  if(l > 55. || max(head.z, far.z)*u_alpha < .012){ gl_Position = vec4(2., 2., 0., 1.); v_c = vec4(0.); v_s = 0.; return; }
  v_c = vec4(c*al, al);
  v_s = side;
  gl_Position = vec4(pos.x/u_view.x*2.-1., 1.-pos.y/u_view.y*2., 0., 1.);
}`;

const FRAGMENT = `
precision mediump float;
varying vec4 v_c;
varying float v_s;
void main(){ gl_FragColor = v_c*(1. - v_s*v_s*.55); }`;

const QUAD = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
const BLUR = `
precision mediump float;
uniform sampler2D u_i;
uniform vec2 u_d;
varying vec2 v;
void main(){
  gl_FragColor = texture2D(u_i, v)*.227
    + (texture2D(u_i, v+u_d*1.385) + texture2D(u_i, v-u_d*1.385))*.316
    + (texture2D(u_i, v+u_d*3.231) + texture2D(u_i, v-u_d*3.231))*.0702;
}`;
// The ground with its soft colours, the strokes, and their glow.
const JOIN = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_sharp, u_glow;
uniform vec2 u_view;
uniform vec4 u_spot[3];
uniform vec3 u_hue[3];
uniform vec4 u_hush[3];
uniform float u_front, u_soft, u_time;
varying vec2 v;
void main(){
  vec2 p = vec2(v.x, 1.-v.y)*u_view;
  float quiet = 1.;
  for(int i = 0; i < 3; i++){
    vec4 h = u_hush[i];
    if(h.z > 0.){
      vec2 q = abs(p - h.xy) - h.zw;
      quiet *= 1. - .78*(1. - smoothstep(-22., 26., max(q.x, q.y)));
    }
  }
  vec3 part = (texture2D(u_sharp, v).rgb + texture2D(u_glow, v).rgb*1.15)*u_soft*quiet;
  part = min(part, 1.);
  if(u_front > .5){ gl_FragColor = vec4(part, max(part.r, max(part.g, part.b))); return; }
  vec3 bg = vec3(.0314, .0314, .0431);
  for(int i = 0; i < 3; i++){
    vec4 s = u_spot[i];
    if(s.w > 0.){
      float far = clamp(1. - length(p - s.xy)/s.z, 0., 1.);
      bg = mix(bg, u_hue[i], s.w*far);
    }
  }
  vec3 out_ = 1. - (1.-bg)*(1.-part);
  out_ += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)))*43758.5453) - .5)/160.;
  gl_FragColor = vec4(out_, 1.);
}`;

export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

// The particles, the same in every run.
function particles() {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const data = new Float32Array(COUNT * 8);
  for (let i = 0; i < COUNT; i++) {
    const lane = i % LANES;
    const u = random();
    const v = (lane / (LANES - 1)) * 2 - 1 + (random() - 0.5) * 0.028;
    const stray = random() < 0.16 ? 1 : 0;
    const g = random() + random() + random() - 1.5;
    data.set([u, v, lane, stray, g, random(), random(), random()], i * 8);
  }
  // Mixed once, so that any stretch of them has every lane in it.
  for (let i = COUNT - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const held = data.slice(i * 8, i * 8 + 8);
    data.copyWithin(i * 8, j * 8, j * 8 + 8);
    data.set(held, j * 8);
  }
  return data;
}

// One canvas with everything needed to draw on it.
function createSurface(canvas, front, body) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: front, premultipliedAlpha: true, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return null;
  let kit = null;
  const surface = { canvas, gl, front, width: 0, height: 0 };
  const name = gl.getExtension('WEBGL_debug_renderer_info');
  surface.software = /swiftshader|llvmpipe|software/i.test(gl.getParameter(name ? name.UNMASKED_RENDERER_WEBGL : gl.RENDERER));

  function program(vertex, fragment, bound) {
    const made = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(made, shader);
    }
    bound.forEach((name, i) => gl.bindAttribLocation(made, i, name));
    gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made));
    const where = {};
    const count = gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const name = gl.getActiveUniform(made, i).name.replace('[0]', '');
      where[name] = gl.getUniformLocation(made, name);
    }
    return { made, where };
  }

  function buffer(data, usage = gl.STATIC_DRAW) {
    const made = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, made);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    return made;
  }

  function target(width, height) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, frame, width, height };
  }

  surface.build = () => {
    const many = gl.getExtension('ANGLE_instanced_arrays');
    if (!many) throw new Error('no instancing');
    const draw = program(VERTEX, FRAGMENT, ['a_c', 'a_p', 'a_q', 'a_t0', 'a_t1', 'a_t2']);
    const blur = program(QUAD, BLUR, ['a']);
    const join = program(QUAD, JOIN, ['a']);
    // The tail in separate pieces: where it would jump (round the end of its
    // way), only that piece goes.
    const corners = new Float32Array(JOINTS * 12);
    const order = new Uint8Array(JOINTS * 6);
    for (let j = 0; j < JOINTS; j++) {
      corners.set([j, j + 1, -1, j, j + 1, 1, j + 1, j, -1, j + 1, j, 1], j * 12);
      order.set([0, 1, 2, 2, 1, 3].map((i) => j * 4 + i), j * 6);
    }
    const pieces = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, pieces);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
    kit = {
      many, draw, blur, join,
      corners: buffer(corners),
      pieces,
      body: buffer(body),
      none: buffer(new Float32Array(COUNT * 4)),
      quad: buffer(new Float32Array([-1, -1, 3, -1, -1, 3])),
      targets: new Map(), // of the points a shape aims at
      sized: null,
    };
    surface.width = surface.height = 0;
  };

  surface.size = (width, height, ratio) => {
    const w = Math.max(1, Math.round(width * ratio));
    const h = Math.max(1, Math.round(height * ratio));
    surface.view = [width, height];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    } else if (kit.sized && surface.width === w && surface.height === h) return;
    surface.width = w;
    surface.height = h;
    for (const old of kit.sized ?? []) {
      gl.deleteTexture(old.texture);
      gl.deleteFramebuffer(old.frame);
    }
    const third = [Math.max(1, Math.round(w / 3)), Math.max(1, Math.round(h / 3))];
    kit.sized = [target(w, h), target(...third), target(...third)];
  };

  surface.points = (data) => {
    if (!kit) return null;
    let made = kit.targets.get(data);
    if (!made) {
      made = buffer(data);
      kit.targets.set(data, made);
    }
    return made;
  };
  surface.forget = (data) => {
    const made = data && kit?.targets.get(data);
    if (!made) return;
    gl.deleteBuffer(made);
    kit.targets.delete(data);
  };

  surface.paint = (layers, frame) => {
    if (!kit || gl.isContextLost()) return 0;
    const [sharp, one, two] = kit.sized;
    const { many, draw } = kit;
    let calls = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, sharp.frame);
    gl.viewport(0, 0, sharp.width, sharp.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(draw.made);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    const u = draw.where;
    gl.uniform2fv(u.u_view, surface.view);
    gl.uniform1f(u.u_t, frame.t);
    gl.uniform1f(u.u_m, frame.m);
    gl.uniform1f(u.u_level, frame.level);
    for (let i = 0; i < 6; i++) gl.enableVertexAttribArray(i);
    gl.bindBuffer(gl.ARRAY_BUFFER, kit.corners);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, kit.pieces);
    many.vertexAttribDivisorANGLE(0, 0);
    for (let i = 1; i < 6; i++) many.vertexAttribDivisorANGLE(i, 1);
    for (const layer of layers) {
      if (layer.alpha < 0.01 || !layer.count) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, kit.body);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, layer.from * 32);
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, layer.from * 32 + 16);
      for (let i = 0; i < 3; i++) {
        const data = layer.stages[i]?.targets;
        gl.bindBuffer(gl.ARRAY_BUFFER, data ? surface.points(data) : kit.none);
        gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, 0, 0);
      }
      const kind = [0, 0, 0];
      const start = [0, 0, 0];
      const dur = [1, 1, 1];
      const spread = [0, 0, 0];
      const amp = [0, 0, 0];
      const p = new Float32Array(36);
      layer.stages.forEach((stage, i) => {
        kind[i] = stage.kind;
        start[i] = stage.start;
        dur[i] = stage.dur;
        spread[i] = stage.spread;
        amp[i] = stage.amp;
        p.set(stage.p, i * 12);
      });
      gl.uniform3fv(u.u_kind, kind);
      gl.uniform3fv(u.u_start, start);
      gl.uniform3fv(u.u_dur, dur);
      gl.uniform3fv(u.u_spread, spread);
      gl.uniform3fv(u.u_amp, amp);
      gl.uniform4fv(u.u_p, p);
      gl.uniform4fv(u.u_rect, layer.rects);
      gl.uniform4fv(u.u_tint, layer.tints);
      gl.uniform1fv(u.u_share, layer.shares);
      gl.uniform3fv(u.u_c1, layer.colours[0]);
      gl.uniform3fv(u.u_c2, layer.colours[1]);
      gl.uniform3fv(u.u_c3, layer.colours[2]);
      gl.uniform1f(u.u_alpha, layer.alpha);
      gl.uniform1f(u.u_width, layer.width);
      gl.uniform1f(u.u_dt, layer.dt);
      gl.uniform1f(u.u_white, layer.white);
      many.drawElementsInstancedANGLE(gl.TRIANGLES, JOINTS * 6, gl.UNSIGNED_BYTE, 0, layer.count);
      calls++;
    }
    gl.disable(gl.BLEND);
    for (let i = 1; i < 6; i++) {
      many.vertexAttribDivisorANGLE(i, 0);
      gl.disableVertexAttribArray(i);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, kit.quad);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    // The glow: a third of the size, blurred across and down.
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(kit.blur.made);
    const pass = (from, to, x, y) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame);
      gl.viewport(0, 0, to.width, to.height);
      gl.bindTexture(gl.TEXTURE_2D, from.texture);
      gl.uniform2f(kit.blur.where.u_d, x, y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      calls++;
    };
    pass(sharp, one, 1.3 / one.width, 0);
    pass(one, two, 0, 1.3 / one.height);
    const join = kit.join;
    gl.useProgram(join.made);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, surface.width, surface.height);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, two.texture);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sharp.texture);
    gl.uniform1i(join.where.u_sharp, 0);
    gl.uniform1i(join.where.u_glow, 1);
    gl.uniform2fv(join.where.u_view, surface.view);
    gl.uniform1f(join.where.u_front, front ? 1 : 0);
    gl.uniform1f(join.where.u_soft, front ? 1 : frame.soft);
    gl.uniform4fv(join.where.u_spot, frame.spots);
    gl.uniform3fv(join.where.u_hue, frame.hues);
    gl.uniform4fv(join.where.u_hush, front ? NOTHING : frame.hush);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return calls + 1;
  };

  surface.build();
  return surface;
}
const NOTHING = new Float32Array(12);

/**
 * level(): how loud it is now (0…1). calm(): whether less motion is asked for.
 * onGl(ok): whether particles are drawn at all.
 */
export function createStream(canvas, { level = () => 0, calm = () => false, onGl = () => {} } = {}) {
  const root = document.documentElement;
  const body = particles();
  const layers = new Map(); // in the order they are drawn
  const paused = new Set();
  const frame = { t: 3, m: 10, level: 0, soft: 1, spots: new Float32Array(12), hues: new Float32Array(9), hush: new Float32Array(12) };
  let back = null;
  let over = null;
  let overBox = null; // the front canvas in its clip
  let loop = 0;
  let last = 0;
  let acted = performance.now();
  let rate = 1; // how fast the flow runs just now (0: at rest)
  let pace = 1; // how fast it is asked to run
  let busy = false; // listening, speaking, thinking: it may not rest
  let soft = 1;
  let softNow = 1;
  let touching = 0;
  let scrolled = -1e9;
  let held = 0;
  let dirty = true;
  let spotsGoal = [];
  const stats = { frames: 0, ms: 0, calls: 0, worst: 0 }; // what the drawing costs

  const stillness = () => calm();
  const alive = () => back && !back.gl.isContextLost();
  const now = () => performance.now();

  function fail(error) {
    console.warn('The light stands still:', error.message);
    back = null;
    root.classList.add('no-gl');
    onGl(false);
  }

  function start() {
    try {
      back = createSurface(canvas, false, body);
      if (!back) throw new Error('no WebGL');
      root.classList.remove('no-gl');
      onGl(true);
      // (The picture over the page is made ready in a quiet moment, so that the
      // first tap on something drawn there does not have to wait for it.)
      setTimeout(front, 900);
    } catch (error) {
      fail(error);
    }
  }

  // The second canvas is made when something is first drawn over the page.
  function front() {
    if (over || !alive()) return over;
    overBox = document.createElement('div');
    overBox.className = 'stream-over';
    overBox.setAttribute('aria-hidden', 'true');
    overBox.hidden = true;
    const element = document.createElement('canvas');
    overBox.append(element);
    document.body.append(overBox);
    try {
      over = createSurface(element, true, body);
    } catch (error) {
      console.warn('No strokes over the page:', error.message);
      overBox.remove();
      over = overBox = null;
    }
    element.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      overBox.remove();
      over = overBox = null;
      for (const [id, layer] of layers) if (layer.front) layers.delete(id);
    });
    return over;
  }

  const moving = (layer) => layer.stages.some((stage) => frame.m < stage.start + stage.dur + stage.spread);

  function prune() {
    for (const [id, layer] of layers) {
      // What a newer shape has fully taken over is let go.
      while (layer.stages.length > 1 && frame.m > layer.stages[1].start + layer.stages[1].dur + layer.stages[1].spread + 0.25) {
        const [gone] = layer.stages.splice(0, 1);
        if (gone.targets && !layer.stages.some((stage) => stage.targets === gone.targets)) (layer.front ? over : back)?.forget(gone.targets);
      }
      const done = layer.life && frame.m > layer.born + layer.life;
      if (done || (layer.goal <= 0 && layer.alpha < 0.012)) drop(id);
    }
  }

  function drop(id) {
    const layer = layers.get(id);
    if (!layer) return;
    for (const stage of layer.stages) if (stage.targets) (layer.front ? over : back)?.forget(stage.targets);
    layers.delete(id);
  }

  // Colours, strengths and the ground go over softly.
  function ease(dt) {
    const k = stillness() ? 1 : 1 - Math.exp(-dt / 0.22);
    let changing = false;
    const near = (a, b) => {
      if (Math.abs(a - b) < 0.004) return b;
      changing = true;
      return a + (b - a) * k;
    };
    for (const layer of layers.values()) {
      layer.alpha = near(layer.alpha, layer.goal);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) layer.colours[i][j] = near(layer.colours[i][j], layer.goals[i][j]);
    }
    softNow = near(softNow, soft);
    frame.soft = softNow;
    for (let i = 0; i < 3; i++) {
      const spot = spotsGoal[i];
      frame.spots[i * 4 + 3] = near(frame.spots[i * 4 + 3], spot?.alpha ?? 0);
      if (!spot) continue;
      const first = frame.spots[i * 4 + 2] === 0;
      [spot.x, spot.y, spot.r].forEach((value, j) => { frame.spots[i * 4 + j] = first ? value : near(frame.spots[i * 4 + j], value); });
      spot.colour.forEach((value, j) => { frame.hues[i * 3 + j] = first ? value : near(frame.hues[i * 3 + j], value); });
    }
    return changing;
  }

  function paint() {
    if (!alive()) return;
    const from = performance.now();
    let calls = 0;
    const sharp = Math.min(1.5, window.devicePixelRatio || 1);
    const ratio = back.software ? 0.6 : sharp;
    const behind = [];
    const above = [];
    for (const layer of layers.values()) (layer.front ? above : behind).push(layer);
    const width = canvas.clientWidth || innerWidth;
    const height = canvas.clientHeight || innerHeight;
    // (Covered, its picture stays as it is; only a new size draws it anew.)
    if (!paused.size || !back.width || back.view[0] !== width || back.view[1] !== height) {
      back.size(width, height, Math.min(ratio, Math.sqrt(MAX_PIXELS / Math.max(1, width * height))));
      calls += back.paint(behind, frame);
    }
    if (over) {
      const show = above.some((layer) => layer.alpha >= 0.012 || layer.goal > 0);
      if (overBox.hidden === show) overBox.hidden = !show;
      if (show) {
        over.size(innerWidth, innerHeight, Math.min(back.software ? 0.75 : sharp, Math.sqrt(MAX_PIXELS / Math.max(1, innerWidth * innerHeight))));
        calls += over.paint(above, frame);
      }
    }
    dirty = false;
    const took = performance.now() - from;
    stats.frames++;
    stats.ms += took;
    stats.calls += calls;
    stats.worst = Math.max(stats.worst, took);
  }

  const idle = (time) => !busy && time - acted > IDLE_AFTER && ![...layers.values()].some(moving);

  function tick(time) {
    loop = 0;
    if (!alive() || document.hidden) return;
    const held_ = time < held || time - scrolled < SETTLE || (touching && time - touching < SETTLE);
    if (held_ && !dirty) { last = 0; return next(); }
    const resting = idle(time);
    const flowing = [...layers.values()].some(moving);
    // Sixty pictures a second while something changes, thirty while it only flows.
    const gap = (flowing || busy ? 1000 / 60 : 1000 / 30) * (back.software ? 3 : 1);
    if (last && time - last < gap - 5) return next();
    const dt = last ? Math.min(0.05, (time - last) / 1000) : 1 / 60;
    last = time;
    rate = resting ? Math.max(0, rate - dt / REST_OVER) : Math.min(1, rate + dt * 3);
    frame.t += dt * pace * rate;
    frame.m += dt;
    const heard = level();
    frame.level += (heard - frame.level) * (1 - Math.exp(-dt / (heard > frame.level ? 0.05 : 0.16)));
    const changing = ease(dt);
    prune();
    paint();
    if (resting && rate === 0 && !changing) { last = 0; return; }
    next();
  }
  function next() { if (!loop) loop = requestAnimationFrame(tick); }

  // One picture as it is meant to be, where nothing moves.
  let asked = 0;
  function still() {
    if (asked || !alive() || document.hidden) return;
    asked = requestAnimationFrame(() => {
      asked = 0;
      frame.m += 30; // every change has arrived
      ease(1);
      prune();
      dirty = true;
      paint();
    });
  }

  function run() {
    if (!alive()) return;
    if (document.hidden) {
      cancelAnimationFrame(loop);
      loop = 0;
      last = 0;
      return;
    }
    if (stillness()) {
      cancelAnimationFrame(loop);
      loop = 0;
      still();
      return;
    }
    next();
  }
  function wake() {
    acted = now();
    run();
  }

  function stageOf(shape, options) {
    const p = new Float32Array(12);
    p.set(shape.p ?? []);
    return {
      kind: KINDS[shape.kind] ?? 0,
      p,
      targets: shape.targets ?? null,
      start: frame.m + (options.delay ?? 0),
      dur: options.dur ?? 0.8,
      spread: options.spread ?? 0.3,
      amp: options.amp ?? 40,
    };
  }

  const same = (stage, shape) => stage.kind === (KINDS[shape.kind] ?? 0) && stage.targets === (shape.targets ?? null)
    && (shape.p ?? []).every((value, i) => Math.abs(stage.p[i] - value) < 0.5);

  /**
   * A layer is set to a shape: { kind, p, targets }. Options: front, from (first
   * particle), count, colours (three hex), tints (hex per rect), rects, shares,
   * from0 (the shape a new layer comes out of), dur, spread, amp, delay, alpha,
   * width, dt (length of the tail), white, life (gone after so many seconds).
   */
  function set(id, shape, options = {}) {
    if (options.front && !front()) return;
    let layer = layers.get(id);
    const fresh = !layer;
    if (fresh) {
      layer = {
        front: Boolean(options.front),
        from: 0, count: COUNT, stages: [],
        rects: new Float32Array(RECTS * 4), tints: new Float32Array(RECTS * 4), shares: new Float32Array(RECTS),
        colours: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], goals: [[0, 0, 0], [0, 0, 0], [0, 0, 0]],
        alpha: 0, goal: 1, width: 1, dt: 0.034, white: 0.05, life: 0, born: frame.m,
      };
      layers.set(id, layer);
    }
    for (const key of ['from', 'count', 'width', 'dt', 'white', 'life']) if (options[key] !== undefined) layer[key] = options[key];
    layer.goal = options.alpha ?? (fresh ? 1 : layer.goal || 1);
    if (options.colours) {
      layer.goals = options.colours.map((colour) => (typeof colour === 'string' ? rgb(colour) : colour));
      if (fresh) layer.colours = layer.goals.map((colour) => [...colour]);
    }
    if (options.rects) {
      layer.rects.fill(0);
      layer.tints.fill(0);
      let sum = 0;
      const rects = options.rects.slice(0, RECTS);
      const lengths = rects.map(([, , w, h]) => w + h);
      const whole = lengths.reduce((a, b) => a + b, 0) || 1;
      layer.shares.fill(1);
      rects.forEach((rect, i) => {
        layer.rects.set(rect, i * 4);
        sum += lengths[i] / whole;
        layer.shares[i] = i === rects.length - 1 ? 1 : sum;
        const colour = options.tints?.[i] ?? options.tints?.[0];
        if (colour) layer.tints.set([...(typeof colour === 'string' ? rgb(colour) : colour), 1], i * 4);
      });
    } else if (options.tints) {
      options.tints.forEach((colour, i) => layer.tints.set([...rgb(colour), 1], i * 4));
    }
    const top = layer.stages.at(-1);
    if (top && same(top, shape)) {
      // The same shape, moved a little (a line grew, the list scrolled).
      top.p.set(shape.p ?? []);
    } else {
      if (fresh) {
        layer.alpha = options.fade ? 0 : layer.goal;
        if (options.from0) layer.stages.push({ ...stageOf(options.from0, {}), start: -100, dur: 1, spread: 0 });
        else layer.stages.push({ kind: 0, p: new Float32Array(12), targets: null, start: -100, dur: 1, spread: 0, amp: 0 });
      }
      if (options.now) layer.stages = [{ ...stageOf(shape, options), start: -100, dur: 1, spread: 0 }];
      else layer.stages.push(stageOf(shape, options));
      while (layer.stages.length > 3) layer.stages.shift();
    }
    dirty = true;
    wake();
  }

  function remove(id, at = 0) {
    const layer = layers.get(id);
    if (!layer) return;
    if (at) layer.life = frame.m - layer.born + at;
    else layer.goal = 0;
    dirty = true;
    wake();
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    cancelAnimationFrame(loop);
    loop = 0;
    root.classList.add('no-gl');
    onGl(false);
    if (overBox) overBox.hidden = true;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    try {
      back.build();
      root.classList.remove('no-gl');
      onGl(true);
      dirty = true;
      wake();
    } catch (error) {
      fail(error);
    }
  });
  document.addEventListener('visibilitychange', () => { last = 0; dirty = true; wake(); });
  addEventListener('resize', () => { dirty = true; wake(); });
  const listen = (type, then) => document.addEventListener(type, then, { capture: true, passive: true });
  listen('pointerdown', wake);
  listen('keydown', wake);
  listen('touchmove', () => { touching = now(); acted = touching; });
  listen('touchend', () => { touching = 0; run(); });
  listen('touchcancel', () => { touching = 0; run(); });
  listen('wheel', () => { scrolled = now(); wake(); });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => { dirty = true; run(); });

  start();

  return {
    get gl() { return alive(); },
    set,
    remove,
    has: (id) => layers.has(id),
    /** Soft colours in the ground: { x, y, r, alpha, colour }. */
    ground(spots) {
      spotsGoal = spots.slice(0, 3).map((spot) => ({ ...spot, colour: typeof spot.colour === 'string' ? rgb(spot.colour) : spot.colour }));
      dirty = true;
      wake();
    },
    /** Where the ground layer steps back for what is written: [x, y, w, h]. */
    hush(rects) {
      frame.hush.fill(0);
      rects.slice(0, 3).forEach(([x, y, w, h], i) => frame.hush.set([x + w / 2, y + h / 2, w / 2, h / 2], i * 4));
      dirty = true;
      run();
    },
    soft(value) {
      if (soft === value) return;
      soft = value;
      wake();
    },
    /** busy: it may not come to rest; speed: of the flow. */
    mood({ busy: holds = false, speed = 1 } = {}) {
      busy = holds;
      pace = speed;
      wake();
    },
    wake,
    /** A scroll: the picture on the page's things holds still for it. */
    scrolled() { scrolled = now(); },
    /** The picture over the page: moved with what it lies on, cut to its window. */
    follow(dy = 0, clip = null) {
      if (!over) return;
      overBox.style.clipPath = clip ? `inset(${clip[1]}px ${innerWidth - clip[0] - clip[2]}px ${innerHeight - clip[1] - clip[3]}px ${clip[0]}px)` : '';
      over.canvas.style.translate = dy ? `0 ${dy}px` : '';
    },
    /** Where the picture over the page lies: the body, or inside a sheet. */
    over(host = document.body) {
      if (!front() || overBox.parentNode === host) return;
      host.append(overBox);
      dirty = true;
    },
    hold(ms = 400) { held = now() + ms; run(); },
    pause(reason, on) {
      if (on === paused.has(reason)) return;
      if (on) paused.add(reason);
      else paused.delete(reason);
      dirty = true;
      wake();
    },
    get running() { return Boolean(loop); },
    get clock() { return frame.m; },
    stats,
  };
}
