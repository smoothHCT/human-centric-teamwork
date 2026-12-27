// Still pictures of the figures' heads, drawn from the same numbers as the live
// one: for choosing a friend and for the signs on the learning path. Only one
// figure is ever alive, so these cost next to nothing.

import { colourStops, headOutline } from './avatar.js';
import { FIGURES } from './figures.js';

const TOP = 110, BOTTOM = 600;
let drawn = 0; // every picture needs names of its own for its colours

export function faceOf(id) {
  const { look } = FIGURES[id] ?? FIGURES.warm;
  const { path, eyeX, eyeY, eyeW, eyeH } = headOutline(look);
  const { head, rim } = colourStops(look);
  const name = `face-${drawn += 1}`;
  const stops = head.map(([py, colour]) => `<stop offset="${((py - TOP) / (BOTTOM - TOP)).toFixed(3)}" stop-color="${colour}"/>`);
  const eye = (side) => {
    const small = side > 0 ? 1 - look.wink : 1;
    const x = side * eyeX;
    return `<ellipse cx="${x}" cy="${eyeY}" rx="${eyeW * small}" ry="${eyeH * small}" fill="#fff" `
      + `transform="rotate(${(side * look.eyes[2] * -57.3).toFixed(1)} ${x} ${eyeY})"/>`;
  };
  const picture = document.createElement('span');
  picture.className = 'face';
  picture.setAttribute('aria-hidden', 'true');
  picture.innerHTML = `<svg viewBox="-220 ${TOP} 440 ${BOTTOM - TOP}">
    <linearGradient id="${name}" x1="0" y1="${TOP}" x2="0" y2="${BOTTOM}" gradientUnits="userSpaceOnUse">${stops.join('')}</linearGradient>
    <path d="${path}" fill="url(#${name})" stroke="${rim[2][1]}" stroke-width="12" stroke-opacity="0.85"/>
    ${eye(-1)}${eye(1)}</svg>`;
  return picture;
}
