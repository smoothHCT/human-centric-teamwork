// Glimm and his friends, the Glimmis: what each of them looks like, how each
// moves, and who plays which scene. How each talks is in personas.js.
//
// A look, in the units of avatar.js:
//   form   head width, head height, taper (> 0 narrow chin, < 0 wide), unused
//   crown  a soft bump on the head: where, how wide, how high, 1 = one each side
//   eyes   half width, half height, tilt (< 0 outer corners up), half distance
//   wink   how much smaller the eye on the viewer's right is; smile: at rest
//   head   colours of the head from crown to chin ([py, hex]), null: Glimm's
//   rim    colours of the edge, replacing the first of Glimm's
//   neck   three colours from the chin down to the shoulders
//   tone   hands: fingers, wrist, their two edges
//   glint  what her edges light up in while she speaks

const head = (colours) => [130, 230, 320, 400, 470, 530, 580].map((py, i) => [py, colours[i]]);
const rim = (colours) => [130, 240, 330, 430, 520, 600, 690, 760].slice(0, colours.length).map((py, i) => [py, colours[i]]);
const WARM_GLINT = [1, 0.93, 0.8];

// Motion: how far and how fast she sways when nothing happens, her breathing,
// the chin at rest, and how she listens (head down, head aside, eyes, smile).
// greet, right, wrong and cheer are little sequences, see react() in app.js:
// ['gesture', name, seconds], ['nod', depth, seconds, after], ['wink'].
export const FIGURES = {
  warm: {
    name: 'Glimm',
    line: '„Schön, dich zu sehen.“',
    look: {
      form: [1, 1, 0, 0], crown: [0, 1, 0, 0], eyes: [22, 24, -0.14, 60], wink: 0, smile: 0,
      head: null, rim: null, neck: null, tone: ['#f96d6c', '#ff9234', '#f4c6bb', '#fecb4a'], glint: WARM_GLINT,
    },
    motion: { lively: 1, sway: 1, speed: 1, breath: 4, pace: 1.5, chin: 0, listen: [0.08, 0.09, 1.06, 0.18], nod: 0.5 },
    greet: [['gesture', 'wave', 2.6]],
    right: [['gesture', 'heart', 1.8]],
    wrong: [['gesture', 'listen', 1.6], ['nod', 0.7]],
    cheer: [['gesture', 'heart', 2.4]],
    idle: null, // as life.js does it by itself
  },
  cheerful: {
    name: 'Pling',
    line: '„Was war heute lustig?“',
    look: {
      form: [1.14, 0.9, 0, 0], crown: [0, 1, 0, 0], eyes: [25, 27, -0.14, 62], wink: 0, smile: 0.32,
      head: head(['#f6e4c6', '#e9a63a', '#f0a400', '#f6b000', '#ffc800', '#ffe01c', '#fff36b']),
      rim: rim(['#f8eed2', '#ffe3a0', '#ffe680', '#fff06a', '#fff57a', '#fff28c']),
      neck: ['#ffdc30', '#f7b500', '#f2a81c'], tone: ['#f0a400', '#ffc800', '#ffe680', '#fff57a'], glint: WARM_GLINT,
    },
    motion: { lively: 1.3, sway: 1.25, speed: 1.25, breath: 4.5, pace: 1.9, chin: 0, listen: [0.05, 0.07, 1.1, 0.3], nod: 0.5 },
    greet: [['gesture', 'wave', 2.2], ['gesture', 'hop', 1.2]],
    right: [['gesture', 'victory', 2]],
    wrong: [['gesture', 'hop', 0.6]],
    cheer: [['gesture', 'victory', 2], ['gesture', 'hop', 1.2]],
    idle: ['hop', 'roll', 'lookAside', 'lookUp'],
  },
  calm: {
    name: 'Moos',
    line: '„Lass dir Zeit.“',
    look: {
      form: [1.09, 0.96, -0.07, 0], crown: [0, 1, 0, 0], eyes: [25, 24, 0, 59], wink: 0, smile: 0.05,
      head: head(['#e6ecd2', '#93b56a', '#6a9e4e', '#74a650', '#93b556', '#bcc766', '#e6d98a']),
      rim: rim(['#f2f4e2', '#d8ecb0', '#cfeaa0', '#e4ee9c', '#f6eda0', '#ffedac']),
      neck: ['#dcd078', '#a4b85c', '#729e50'], tone: ['#6ea24e', '#98b456', '#d8ecb0', '#f6eda0'], glint: WARM_GLINT,
    },
    motion: { lively: 0.7, sway: 0.7, speed: 0.7, breath: 5.5, pace: 1, chin: 0, listen: [0.11, 0.12, 1.02, 0.12], nod: 0.8 },
    greet: [['nod', 1, 0.9]],
    right: [['nod', 0.9, 1.1]],
    wrong: [['gesture', 'breathe', 3.2], ['nod', 0.8]],
    cheer: [['gesture', 'breathe', 3], ['nod', 1, 0.9]],
    idle: ['breathe', 'lookAside', 'lookUp', 'lookAside'],
  },
  witty: {
    name: 'Pfiff',
    line: '„Mein Beileid an deinen Bleistift.“',
    look: {
      form: [1, 1, 0.11, 0], crown: [40, 34, 48, 0], eyes: [23, 21, -0.3, 60], wink: 0.2, smile: 0.12,
      head: head(['#e8d4f0', '#9d68c8', '#8f48d2', '#a843cc', '#c948bc', '#e85faa', '#ff86a0']),
      rim: rim(['#f0def8', '#e2c0fa', '#e8b0ff', '#fcb0ee', '#ffb6da', '#ffc0d0']),
      neck: ['#f26ca6', '#c248bc', '#9b4ccc'], tone: ['#9b48d0', '#d84cb4', '#e8b0ff', '#ffb6da'], glint: WARM_GLINT,
    },
    motion: { lively: 1.2, sway: 1.1, speed: 1.15, breath: 4, pace: 1.6, chin: 0, listen: [0.04, -0.1, 1.04, 0.22], nod: 0.5 },
    greet: [['wink'], ['gesture', 'wave', 2.2]],
    right: [['wink'], ['nod', 1]],
    wrong: [['gesture', 'left', 1.8]], // an open hand, never a wink: that would mock
    cheer: [['wink'], ['gesture', 'victory', 2.4]],
    idle: ['wink', 'lookAside', 'roll', 'lookUp'],
  },
  brave: {
    name: 'Hopp',
    line: '„Probier’s mal.“',
    // Night blue with a golden chin. No gold anywhere around her edges.
    look: {
      form: [1.06, 0.98, -0.08, 0], crown: [0, 1, 0, 0], eyes: [26, 28, -0.12, 61], wink: 0, smile: 0.05,
      head: head(['#8c94cc', '#2a3488', '#16206e', '#1c2674', '#3a3a78', '#a87c48', '#ffca30']),
      rim: rim(['#d8d8ff', '#aeaefa', '#9c9ef6', '#9a98f0', '#a8a0f4', '#b4a8f6', '#a49cec', '#c8c2f0']),
      neck: ['#e8ae34', '#4a4074', '#1e2a74'], tone: ['#1c2874', '#3c3c7c', '#9c9ef6', '#b4a8f6'], glint: [0.8, 0.8, 1],
    },
    motion: { lively: 1, sway: 0.8, speed: 0.9, breath: 4.5, pace: 1.3, chin: -0.04, listen: [0.03, 0.03, 1.05, 0.2], nod: 0.5 },
    greet: [['gesture', 'thumbs', 2]],
    right: [['gesture', 'thumbs', 2], ['nod', 1, 0.5], ['nod', 1, 0.5, 0.6]],
    wrong: [['gesture', 'right', 1.8], ['nod', 0.6]],
    cheer: [['gesture', 'thumbs', 2.4], ['nod', 1]],
    idle: ['stretch', 'roll', 'hand', 'lookAside'],
  },
};

export const FRIENDS = Object.keys(FIGURES); // Glimm first

// Who plays which scene: each of them one on every level.
const CAST = {
  cafe: 'warm', hotel: 'warm', interview: 'warm',
  neighbour: 'cheerful', plans: 'cheerful', noise: 'cheerful',
  bus: 'calm', doctor: 'calm', train: 'calm',
  clothes: 'witty', weekend: 'witty', films: 'witty',
  way: 'brave', return: 'brave', flat: 'brave',
};
export const castOf = (scene) => CAST[scene] ?? 'warm';

// The figure to show for a chosen character: an own one looks like Glimm.
export const figureOf = (persona) => (!persona?.own && FIGURES[persona?.id] ? persona.id : 'warm');
