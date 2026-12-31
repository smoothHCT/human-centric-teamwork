// The living light: one WebGL layer behind the whole app. Its colour says where
// one is (talk, learn, translate, research), its movement what the app does:
// it breathes at rest, rises out of the pill with the voice while listening,
// gathers into two drops that merge while an answer is waited for, and pulses
// with the voice while it is read out.
//
// It costs little: half the size of the screen or less, thirty pictures a second
// at most, none while the page is hidden or covered or while something on it is
// being moved (see busy()), and fewer whenever nothing
// quick is to be seen: the model needs the phone while it writes, and a light
// that only breathes is as calm with half the pictures (see pace()). Only the
// fine dust along the veins is sharper: soft dots on a second layer of its own,
// over the upper part of the screen, where a dot costs only the few points it
// covers, drawn twelve times a second at most. Without WebGL (or once it
// is lost) the style sheet's still gradients stand in (html.no-gl); with less
// motion asked for, one still picture is drawn for each state.

const PLACES = {
  talk: ['#2340ff', '#2fc6ff', '#8a45ff'],
  learn: ['#e8336d', '#ff9a3d', '#8b3bff'],
  translate: ['#0b8f86', '#3ff0c0', '#2560ff'],
  research: ['#4b22e8', '#c052ff', '#1f7bff'],
  notebook: ['#d6246e', '#ff6ab0', '#8a2be2'],
  logbook: ['#2f8f2f', '#b8f264', '#0e7c6b'],
};
// The time between two pictures, ms.
const FRAME = 1000 / 30; // something quick: her voice, listening, a ring, a flash
const RESTING_FRAME = 1000 / 20; // it only breathes
const QUIET_FRAME = 1000 / 15; // words arrive without a voice: the eye is on them
const IDLE_FRAME = 1000 / 10; // nothing has happened for a while
const IDLE_AFTER = 12000; // ms without a touch, a key or a change
const MOVING_WAIT = 100; // ms: how soon to look again while it holds still
const SETTLE = 180; // ms after the last scroll or lifted finger until it goes on
const LAID_OUT = 400; // ms: how often the places on the screen are measured again
const MAX_PIXELS = 130000;
const TILE = 16; // the clouds repeat after so many of their largest grains
const GRAIN = 512; // points of their picture, each way
const DUST_CELL = 5; // CSS pixels: room for one dot
const DUST_GAP = 1000 / 12; // ms: it shimmers slower than the light moves
const DUST_SLOW_GAP = 1000 / 6; // while the model works, or nothing happens
const DUST_HIGH = 0.62; // the share of the screen the veins reach
const MAX_DOTS = 12000;

// Shared by the light and its dust, so that the dots lie on the veins. The
// clouds it is made of (four sizes of noise on one another) are reckoned once,
// into a picture that repeats (clouds() below): then every dot of the screen
// takes six looks into it instead of reckoning a hundred random numbers.
const NOISE = `
uniform mediump sampler2D u_n;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float fbm(vec2 p){return texture2D(u_n,p/${TILE}.).r;}`;

// One dot per cell of a grid, shaken nine times a second; bright only near a vein.
const DUST_VERTEX = `
precision highp float;
attribute float a_i;
uniform float u_t,u_top,u_topH,u_cols,u_cell,u_px;
uniform vec2 u_res,u_box;
uniform vec3 u_c2;
varying vec4 v_c;
${NOISE}
void main(){
  vec2 id=vec2(mod(a_i,u_cols),floor((a_i+.5)/u_cols));
  float beat=mod(floor(u_t*9.+hash(id+7.)*3.),89.);
  vec2 x=(id+vec2(hash(id+vec2(beat*.37,1.7)),hash(id.yx+vec2(3.1,beat*.53))))*u_cell;
  float high=x.y/u_res.y,t=u_t,lit=0.;
  if(high<u_topH+.25){
    vec2 p=x/min(u_res.x,520.);
    vec2 q=vec2(fbm(p*1.7+vec2(t*.11,0.)),fbm(p*1.7+vec2(5.2,1.3-t*.09)));
    float n=fbm(p*2.1+q*1.8+vec2(0.,t*.07));
    float s=smoothstep(u_topH,-.04,high+(n-.5)*.30);
    float f=fbm(p*3.4+q*2.6+vec2(t*.05,-t*.03));
    lit=pow(max(0.,1.-abs(f*2.-1.)),7.)*s*s*u_top*(.45+.75*hash(id+vec2(9.,beat)));
  }
  if(lit<.03){gl_Position=vec4(2.,2.,0.,1.);gl_PointSize=1.;v_c=vec4(0.);return;}
  gl_Position=vec4(x.x/u_box.x*2.-1.,1.-x.y/u_box.y*2.,0.,1.);
  gl_PointSize=u_px*(1.5+1.3*hash(id+3.));
  v_c=vec4(mix(vec3(1.),u_c2,.35),1.)*min(lit*1.15,.95);
}`;
const DUST_FRAGMENT = `
precision mediump float;
varying vec4 v_c;
void main(){gl_FragColor=v_c*smoothstep(.5,.08,length(gl_PointCoord-.5));}`;

const VERTEX = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform float u_scale,u_t,u_top,u_topH,u_bot,u_botH,u_edge,u_botY,u_drop,u_k,u_fa,u_fr;
uniform vec2 u_res,u_fc;
uniform vec3 u_c1,u_c2,u_c3,u_d1,u_d2;
uniform vec4 u_ring,u_ring2;
${NOISE}
vec3 ring(vec2 x,vec4 r){
  if(r.w<=0.)return vec3(0.);
  vec2 v=x-r.xy;float d=length(v),a=atan(v.y,v.x);
  float R=r.z*(1.+.075*sin(3.*a+u_t*7.)+.045*sin(5.*a-u_t*9.)+.03*sin(2.*a+u_t*3.));
  float e=(d-R)/(15.+r.z*.085);
  if(abs(e)>3.)return vec3(0.);
  vec3 c=vec3(.05,.16,.95)*exp(-pow(e-.95,2.)*1.3)
        +vec3(.25,.80,1.)*exp(-pow(e,2.)*2.6)
        +vec3(.85,.90,1.)*exp(-pow(e+.15,2.)*9.)*.55
        +vec3(1.,.28,.52)*exp(-pow(e+1.05,2.)*2.2)*(.35+.65*smoothstep(-.3,.9,cos(a-.6)))
        +vec3(.45,.20,1.)*exp(-pow(e+.75,2.)*2.)*(.3+.7*smoothstep(-.4,.8,-sin(a)));
  return c*r.w;
}
float circ(vec2 x,vec3 d){return length(x-d.xy)-d.z;}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
void main(){
  vec2 x=vec2(gl_FragCoord.x/u_scale,u_res.y-gl_FragCoord.y/u_scale);
  float wide=min(u_res.x,520.),t=u_t;
  vec2 p=x/wide;
  vec3 col=vec3(.031,.031,.043);
  float high=x.y/u_res.y;
  vec2 d=(x-vec2(u_res.x*.5,u_botY))/vec2(wide*.73,max(u_botH,1.));
  /* (Only where the sky or the plume is: elsewhere nothing needs it.) */
  vec2 q=vec2(0.);
  if(high<u_topH+.25||dot(d,d)<5.)q=vec2(fbm(p*1.7+vec2(t*.11,0.)),fbm(p*1.7+vec2(5.2,1.3-t*.09)));
  /* the sky of light at the upper edge, with fine veins */
  if(high<u_topH+.25){
    float n=fbm(p*2.1+q*1.8+vec2(0.,t*.07));
    float s=smoothstep(u_topH,-.04,high+(n-.5)*.30);
    vec3 c=mix(u_c1,u_c2,smoothstep(.30,.68,q.x));c=mix(c,u_c3,smoothstep(.46,.74,q.y));
    col=1.-(1.-col)*(1.-c*pow(s,1.5)*u_top*(.55+.75*n));
    float f=fbm(p*3.4+q*2.6+vec2(t*.05,-t*.03));
    float fil=pow(max(0.,1.-abs(f*2.-1.)*1.05),22.);
    col+=mix(vec3(1.),u_c2,.35)*fil*.34*s*s*u_top;
  }
  /* the light that rises out of the pill */
  if(dot(d,d)<5.){
    float m=fbm(p*2.6+vec2(q.x,-t*.55));
    float plume=exp(-dot(d,d)*1.7-(m-.5)*1.6);
    vec3 bc=mix(mix(u_c1,vec3(.15,.85,1.),.5),mix(u_c3,vec3(.71,.30,1.),.3),smoothstep(.32,.68,fbm(p*1.9+vec2(-t*.25,t*.1))));
    col=1.-(1.-col)*(1.-clamp(bc*plume*u_bot,0.,1.));
  }
  /* glow along the lower sides */
  float side=exp(-min(x.x,u_res.x-x.x)/11.)*smoothstep(.42,1.,high);
  col+=mix(u_c2,u_c3,.5+.5*sin(t*.9+x.y/90.))*side*u_edge;
  col+=ring(x,u_ring)+ring(x,u_ring2);
  /* two drops of light that merge: waiting for the answer */
  if(u_drop>0.){
    float a=circ(x,u_d1),b=circ(x,u_d2);
    float s=smin(a,b,max(u_k,.5));
    if(s<60.){
      float w=clamp(.5+.5*(b-a)/40.,0.,1.);
      vec3 base=mix(u_c3,u_c2,w);
      vec2 c=mix(u_d2.xy,u_d1.xy,w);float r=max(mix(u_d2.z,u_d1.z,w),1.);
      float inside=smoothstep(1.1,-1.1,s);
      float depth=clamp(-s/r,0.,1.);
      float ang=atan(x.y-c.y,x.x-c.x);
      vec3 iri=.55+.45*cos(6.2831*(ang/6.2831+t*.35)+vec3(0.,2.1,4.2));
      vec2 v=(x-c)/r;
      float spec=exp(-dot(v-vec2(-.34,-.42),v-vec2(-.34,-.42))*16.);
      float flow=fbm(v*1.9+vec2(t*.9,-t*.6));
      vec3 fill=mix(base,iri,smoothstep(.34,.72,flow)*.65)*(.78+.3*flow)+vec3(1.)*(pow(depth,1.6)*.28+spec*.16);
      fill+=iri*exp(-depth*7.)*.35;
      vec3 drop=fill*inside+mix(iri,vec3(1.),.45)*exp(-abs(s)/1.8)*.55+base*exp(-max(s,0.)/17.)*(1.-inside)*.55;
      col=1.-(1.-col)*(1.-clamp(drop*u_drop,0.,1.));
    }
  }
  if(u_fa>0.){
    float e=length(x-u_fc);
    col=1.-(1.-col)*(1.-clamp((vec3(1.,.98,1.)*exp(-pow(e/u_fr,2.)*1.7)+vec3(.3,.45,1.)*exp(-e/(u_fr*2.3))*.55)*u_fa,0.,1.));
  }
  col+=(hash(x*u_scale+fract(t))-.5)/110.;
  gl_FragColor=vec4(col,1.);
}`;

// The picture of the clouds, the same in every run: the sum of smooth noise in
// four sizes, each half as strong as the one before, and each repeating where
// the picture does.
let picture = null;
function clouds() {
  if (picture) return picture;
  let seed = 7;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 8) / 0x1000000;
  };
  const sum = new Float32Array(GRAIN * GRAIN);
  [0.53, 0.265, 0.133, 0.066].forEach((strength, octave) => {
    const cells = TILE << octave;
    const grid = Float32Array.from({ length: cells * cells }, random);
    // Which two points of the grid each point of the picture lies between, and
    // how far along; the same across as down.
    const low = new Int32Array(GRAIN);
    const high = new Int32Array(GRAIN);
    const along = new Float32Array(GRAIN);
    for (let i = 0; i < GRAIN; i++) {
      const x = (i * cells) / GRAIN;
      const f = x % 1;
      low[i] = x;
      high[i] = (low[i] + 1) % cells;
      along[i] = f * f * (3 - 2 * f);
    }
    const line = new Float32Array(cells); // one row of the grid, mixed from the two around it
    for (let y = 0, point = 0; y < GRAIN; y++) {
      for (let x = 0; x < cells; x++) {
        const above = grid[low[y] * cells + x];
        line[x] = strength * (above + (grid[high[y] * cells + x] - above) * along[y]);
      }
      for (let x = 0; x < GRAIN; x++, point++) sum[point] += line[low[x]] + (line[high[x]] - line[low[x]]) * along[x];
    }
  });
  picture = new Uint8Array(sum.length);
  for (let i = 0; i < sum.length; i++) picture[i] = sum[i] * 255 + 0.5;
  return picture;
}

function grain(gl) {
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, GRAIN, GRAIN, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, clouds());
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.REPEAT);
  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k;

// The dust, on its own canvas; without it the light goes on as it is.
function createDust(canvas) {
  let gl = null;
  let where = {};
  function compile() {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, DUST_VERTEX], [gl.FRAGMENT_SHADER, DUST_FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    grain(gl);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from({ length: MAX_DOTS }, (_, i) => i), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(program, 'a_i');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 1, gl.FLOAT, false, 0, 0);
    where = {};
    for (const name of ['t', 'top', 'topH', 'cols', 'cell', 'px', 'res', 'box', 'c2']) where[name] = gl.getUniformLocation(program, `u_${name}`);
  }
  function start() {
    try {
      gl ??= canvas.getContext('webgl', { antialias: false, depth: false, powerPreference: 'low-power' });
      if (gl) compile();
    } catch (error) {
      console.warn('No dust:', error.message);
      gl = null;
    }
  }
  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', start);
  start();
  let drawn = 0;
  return {
    // (Between two of its own pictures the layer simply stays as it is. at
    // once: nothing moves, and this picture is the only one.)
    draw(width, height, { t, top, topH, colour }, atOnce, gap = DUST_GAP) {
      if (!gl || gl.isContextLost()) return;
      const high = Math.ceil(height * DUST_HIGH);
      const px = Math.min(1.5, window.devicePixelRatio || 1);
      const w = Math.round(width * px);
      const h = Math.round(high * px);
      const time = performance.now();
      const sized = canvas.width === w && canvas.height === h;
      if (sized && !atOnce && time - drawn < gap - 4) return;
      drawn = time;
      if (!sized) {
        canvas.width = w;
        canvas.height = h;
        canvas.style.height = `${high}px`;
      }
      const cell = Math.max(DUST_CELL, Math.sqrt((width * high) / (MAX_DOTS * 0.95)));
      const cols = Math.ceil(width / cell);
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(where.t, t);
      gl.uniform1f(where.top, top);
      gl.uniform1f(where.topH, topH);
      gl.uniform1f(where.cols, cols);
      gl.uniform1f(where.cell, cell);
      gl.uniform1f(where.px, px);
      gl.uniform2f(where.res, width, height);
      gl.uniform2f(where.box, width, high);
      gl.uniform3fv(where.c2, colour);
      gl.drawArrays(gl.POINTS, 0, Math.min(MAX_DOTS, cols * Math.ceil(high / cell)));
    },
  };
}

/**
 * level(): how loud it is now (0…1). pill(): the pill's box on the screen.
 * anchor(): where the drops belong while an answer is waited for, or null.
 * calm(): whether less motion is asked for.
 */
export function createLight(canvas, { dust = null, level = () => 0, pill = () => null, anchor = () => null, calm = () => false, finest = 0.5, pixels = MAX_PIXELS } = {}) {
  const root = document.documentElement;
  let gl = null;
  const dots = dust && createDust(dust);
  let where = {};
  let frame = 0;
  let timer = 0; // until the next picture is due
  let drawn = 0;
  let acted = performance.now(); // the last touch, key or change
  // Where things are on the screen. Asking for it every picture would make the
  // browser work out its styles anew each time.
  let laid = null;
  let changed = 0;
  let clock = 3; // seconds of movement
  let state = 'idle';
  let place = 'talk';
  let soft = 1; // dimmer where there is much to read
  const paused = new Set();
  const now = { top: 0, topH: 0.34, bot: 0, botH: 80, edge: 0.3, loud: 0, soft: 1, c: PLACES.talk.map(rgb) };
  let botY = 0;
  const rings = [];
  let flash = null; // { x, y, from, size }
  let bumped = 0; // a short brightening, dying away
  const drops = { since: 0, until: 0, x: 0, y: 0 };
  let touching = 0; // when a finger that is down was last heard of; 0: none
  let lifted = -1e9;
  let scrolled = -1e9;
  let held = 0; // until when it was asked to hold still

  function compile() {
    const make = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      return shader;
    };
    const program = gl.createProgram();
    gl.attachShader(program, make(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, make(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    grain(gl);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(program, 'a');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    where = {};
    for (const name of ['scale', 't', 'top', 'topH', 'bot', 'botH', 'edge', 'botY', 'drop', 'k', 'fa', 'fr', 'res', 'fc', 'c1', 'c2', 'c3', 'd1', 'd2', 'ring', 'ring2']) {
      where[name] = gl.getUniformLocation(program, `u_${name}`);
    }
  }

  function start() {
    try {
      gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, powerPreference: 'low-power' });
      if (!gl) throw new Error('no WebGL');
      compile();
      root.classList.remove('no-gl');
    } catch (error) {
      console.warn('The light stands still:', error.message);
      gl = null;
      root.classList.add('no-gl');
    }
  }

  // Where each value wants to be in this state.
  function wanted(loud) {
    const listening = state === 'listening';
    const thinking = state === 'thinking';
    const working = state === 'working'; // busy with something: brighter, and flowing
    const speaking = state === 'speaking';
    const breath = calm() ? 0 : Math.sin(clock * 1.9);
    return {
      top: (state === 'offline' ? 0.42 : 0.8 + 0.035 * breath) * (listening ? 0.55 : 1) * (thinking ? 0.55 : 1) + (speaking ? 0.3 * loud : 0) + (working ? 0.22 : 0),
      topH: 0.34 + (speaking ? 0.05 + 0.08 * loud : 0) + (working ? 0.1 : 0) + 0.008 * breath,
      bot: listening ? 0.46 + 0.5 * loud : thinking ? 0.1 : working ? 0.5 + 0.1 * breath : 0.19 + 0.05 * breath,
      botH: listening ? 120 + 320 * loud : thinking ? 120 : working ? 210 : 80 + (speaking ? 60 * loud : 0),
      edge: listening ? 0.66 : speaking ? 0.4 + 0.3 * loud : working ? 0.62 : 0.28 + 0.03 * breath,
    };
  }

  function step(dt) {
    // Loudness comes up fast and falls softly, like a light would.
    const heard = level();
    now.loud += (heard - now.loud) * (1 - Math.exp(-dt / (heard > now.loud ? 0.05 : 0.16)));
    bumped *= Math.exp(-dt / 0.14);
    const goal = wanted(Math.min(1, now.loud + bumped));
    const move = calm() ? 1 : 1 - Math.exp(-dt / 0.16);
    for (const key of Object.keys(goal)) now[key] += (goal[key] - now[key]) * move;
    now.soft += (soft - now.soft) * (calm() ? 1 : 1 - Math.exp(-dt / 0.3));
    const slow = calm() ? 1 : 1 - Math.exp(-dt / 0.26);
    PLACES[place].map(rgb).forEach((colour, i) => {
      now.c[i] = now.c[i].map((value, j) => value + (colour[j] - value) * slow);
    });
  }

  // Measured again while things may still be on the move, else now and then.
  function places(at) {
    if (laid && at - changed > 700 && at - laid.at < LAID_OUT) return laid;
    laid = {
      at,
      width: canvas.clientWidth || innerWidth,
      height: canvas.clientHeight || innerHeight,
      box: pill(),
      spot: drops.since ? anchor() : null,
    };
    return laid;
  }

  function draw(frozen = !moving(), slow = false) {
    if (!gl || gl.isContextLost()) return;
    const { width, height, box, spot } = places(performance.now());
    const scale = Math.min(finest, Math.sqrt(pixels / Math.max(1, width * height)));
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    const time = performance.now() / 1000;
    botY = box && box.height ? box.top + Math.min(60, box.height / 2) : height - 70;

    const [d1, d2, amount, merge] = dropsNow(time, width, height, spot);
    const ringNow = (ring) => {
      const k = ring && (time - ring.from) / ring.time;
      if (!ring || k >= 1) return [0, 0, 0, 0];
      const alpha = ease((time - ring.from) / 0.08) * (1 - ease((k - 0.55) / 0.45));
      return [ring.x, ring.y, 26 + ring.size * (1 - (1 - k) ** 2), alpha * 0.9];
    };
    while (rings.length && (time - rings[0].from) / rings[0].time >= 1) rings.shift();
    const lit = flash ? (time - flash.from) / 0.55 : 1;
    if (lit >= 1) flash = null;

    gl.uniform1f(where.scale, w / width);
    gl.uniform2f(where.res, width, height);
    gl.uniform1f(where.t, clock);
    gl.uniform1f(where.top, now.top * now.soft);
    gl.uniform1f(where.topH, now.topH);
    gl.uniform1f(where.bot, now.bot * now.soft);
    gl.uniform1f(where.botH, now.botH);
    gl.uniform1f(where.edge, now.edge * now.soft);
    gl.uniform1f(where.botY, botY);
    gl.uniform3fv(where.c1, now.c[0]);
    gl.uniform3fv(where.c2, now.c[1]);
    gl.uniform3fv(where.c3, now.c[2]);
    gl.uniform4fv(where.ring, ringNow(rings[0]));
    gl.uniform4fv(where.ring2, ringNow(rings[1]));
    gl.uniform3fv(where.d1, d1);
    gl.uniform3fv(where.d2, d2);
    gl.uniform1f(where.drop, amount);
    gl.uniform1f(where.k, merge);
    gl.uniform1f(where.fa, flash ? Math.sin(Math.PI * clamp(lit)) * 0.85 : 0);
    gl.uniform1f(where.fr, flash ? mix(flash.size * 0.4, flash.size, ease(lit)) : 1);
    gl.uniform2f(where.fc, flash?.x ?? 0, flash?.y ?? 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    dots?.draw(width, height, { t: clock, top: now.top * now.soft, topH: now.topH, colour: now.c[1] }, frozen, slow ? DUST_SLOW_GAP : DUST_GAP);
    // (Written only when new: an attribute set again is a change to the page.)
    for (const [name, value] of [['state', state], ['place', place], ['soft', String(soft)]]) {
      if (canvas.dataset[name] !== value) canvas.dataset[name] = value;
    }
    shown = true;
  }

  // The two drops: they come together and part again as long as the answer is
  // waited for, and become one, quickly, once it is there. Nothing waits for them.
  function dropsNow(time, width, height, spot) {
    const none = [[0, 0, 0], [0, 0, 0], 0, 1];
    if (!drops.since) return none;
    if (spot) Object.assign(drops, spot);
    const age = calm() ? 1.2 : time - drops.since;
    const gone = drops.until ? (time - drops.until) / 0.45 : 0;
    if (gone >= 1) {
      drops.since = drops.until = 0;
      return none;
    }
    const born = ease(age / 0.5);
    const size = Math.min(1, width / 390, height / 700);
    // 0: one drop, 1: two apart
    const apart = calm() ? 0.6 : (0.5 + 0.5 * Math.cos(age * 2.1)) * (drops.until ? 1 - ease(gone * 2.4) : 1);
    const turn = calm() ? -0.6 : age * 1.5 - 0.6;
    const far = 74 * apart * size * born;
    const fade = drops.until ? 1 - ease((gone - 0.45) / 0.55) : 1;
    const wobble = calm() ? 0 : 0.04 * Math.sin(time * 9);
    return [
      [drops.x + Math.cos(turn) * far * 0.72, drops.y + Math.sin(turn) * far * 0.5, 46 * size * born * (1 + wobble)],
      [drops.x - Math.cos(turn) * far * 1.12, drops.y - Math.sin(turn) * far * 0.8, 29 * size * born * (1 - wobble)],
      fade * born,
      mix(16, 52, 1 - apart) * size,
    ];
  }

  // How long until the next picture: only as often as there is something to see.
  function pace(time) {
    // (The two drops that turn while the answer is waited for are watched.)
    if (state === 'listening' || state === 'thinking' || state === 'working' || drops.since || rings.length || flash) return FRAME;
    if (state === 'speaking') return now.loud > 0.03 ? FRAME : QUIET_FRAME;
    if (bumped > 0.02) return RESTING_FRAME;
    return time - acted > IDLE_AFTER ? IDLE_FRAME : RESTING_FRAME;
  }

  // Between two pictures nothing runs at all: a timer until the next one is
  // nearly due, then the frame that draws it.
  function next(wait) {
    if (wait < 8) frame = requestAnimationFrame(loop);
    else timer = setTimeout(() => { timer = 0; frame = requestAnimationFrame(loop); }, wait - 6);
  }

  // While the screen is being moved the light holds its picture: a canvas that
  // is not drawn anew costs next to nothing, and the phone has its strength for
  // the motion. Scrolling always stops it; a finger or something sliding does
  // only while the light has nothing of its own to show.
  function busy(time) {
    if (time - scrolled < SETTLE || time < held) return true;
    if (state === 'listening' || state === 'thinking' || drops.since || rings.length || flash) return false;
    // (A lift that was never reported does not hold it for good.)
    if ((touching && time - touching < 6000) || time - lifted < SETTLE) return true;
    // (What goes round without end does not count.)
    return document.getAnimations().some((each) => each.playState === 'running' && each.effect?.getComputedTiming().iterations !== Infinity);
  }

  function loop(time) {
    frame = 0;
    // (Never before the first picture: there is nothing to hold yet.)
    if (shown && busy(time)) return next(MOVING_WAIT);
    const gap = pace(time);
    if (time - drawn < gap - 8) return next(gap - (time - drawn));
    const dt = Math.min(0.1, (time - drawn) / 1000);
    drawn = time;
    clock += state === 'working' ? dt * 2.4 : dt;
    step(dt);
    draw(false, gap === QUIET_FRAME || gap === IDLE_FRAME || state === 'thinking');
    next(pace(time) - (performance.now() - time));
  }

  function halt() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    frame = 0;
    timer = 0;
  }

  // Something happened: a long wait for the next picture is cut short.
  function wake() {
    acted = performance.now();
    if (!timer) return;
    clearTimeout(timer);
    timer = 0;
    frame = requestAnimationFrame(loop);
  }

  const moving = () => gl && !gl.isContextLost() && !calm() && !paused.size && !document.hidden;
  function run() {
    if (moving()) {
      if (!frame && !timer) frame = requestAnimationFrame(loop);
      return;
    }
    halt();
  }
  // One picture as it is now, where nothing moves.
  // (Covered from the start, as under the first question: one picture all the same.)
  let asked = 0;
  let shown = false;
  function still() {
    if (!gl || moving() || document.hidden || (paused.size && shown) || asked) return;
    asked = requestAnimationFrame(() => {
      asked = 0;
      step(1);
      draw();
    });
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    halt();
    root.classList.add('no-gl');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    try {
      compile();
      root.classList.remove('no-gl');
      run();
      still();
    } catch (error) {
      console.warn(error.message);
    }
  });
  document.addEventListener('visibilitychange', () => { wake(); run(); still(); });
  addEventListener('resize', () => { laid = null; still(); });
  for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, wake, { capture: true, passive: true });
  // Where the finger is. (Touch events: they go on while the page scrolls, where
  // pointer events are cancelled; a mouse has only those.)
  const down = () => { touching = performance.now(); };
  const up = (event) => {
    if (event.touches?.length) return;
    touching = 0;
    lifted = performance.now();
  };
  const listen = (type, then) => document.addEventListener(type, then, { capture: true, passive: true });
  listen('touchstart', down);
  listen('touchmove', down);
  listen('touchend', up);
  listen('touchcancel', up);
  listen('pointerdown', (event) => { if (event.pointerType === 'mouse') down(); });
  listen('pointerup', (event) => { if (event.pointerType === 'mouse') up(event); });
  listen('wheel', () => { scrolled = performance.now(); });
  // (The list that moves to its end by itself, as an answer grows, does not count:
  // only what a finger set going, with the run that follows it.)
  listen('scroll', () => {
    const time = performance.now();
    if (touching || time - lifted < 800 || time - scrolled < SETTLE) scrolled = time;
  });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => { run(); still(); });

  start();
  root.dataset.light = gl ? 'gl' : 'css';
  run();
  still();

  return {
    set(next = {}) {
      const was = state;
      const before = `${state} ${place} ${soft}`;
      if (next.state) state = next.state;
      if (next.place) place = next.place;
      if (next.soft !== undefined) soft = next.soft;
      if (`${state} ${place} ${soft}` === before) return;
      changed = performance.now();
      laid = null;
      wake();
      const time = performance.now() / 1000;
      const merging = state === 'thinking' || state === 'working';
      if (merging && was !== state) Object.assign(drops, { since: time, until: 0 });
      else if (!merging && drops.since && !drops.until) {
        // (Without moving pictures they simply go.)
        if (calm()) drops.since = 0;
        else {
          drops.until = time;
          if (state === 'speaking') flash = { x: drops.x, y: drops.y, from: time, size: 80 };
        }
      }
      still();
    },
    // A ring from the point of a tap.
    ring(x, y) {
      if (!moving()) return;
      wake();
      if (rings.length > 1) rings.shift();
      rings.push({ x, y, from: performance.now() / 1000, time: 0.9, size: Math.hypot(innerWidth, innerHeight) * 0.85 });
    },
    // Something was done: a flash of light.
    burst(x = innerWidth / 2, y = innerHeight * 0.38, size = 130) {
      if (!moving()) return;
      wake();
      flash = { x, y, from: performance.now() / 1000, size };
    },
    // A short brightening, for words that arrive without a voice.
    pulse(strength = 0.5) { bumped = Math.min(1, Math.max(bumped, strength * 0.5)); },
    // Something is being typed: it holds its picture for a moment.
    hold(ms = 400) { held = performance.now() + ms; },
    // Covered (by a sheet, say): it stops until every reason is gone again.
    pause(reason, on) {
      if (on === paused.has(reason)) return;
      if (on) paused.add(reason);
      else paused.delete(reason);
      laid = null;
      acted = performance.now();
      run();
      still();
    },
    get running() { return Boolean(frame || timer); },
  };
}
