// Photos of a PC screen, read by the phone, confuse l 1 I, O 0, capitals and
// spaces. What the dictionary settles beyond doubt is repaired, and every repair
// is listed; what it cannot settle is only asked about, never changed.

import { ALIASES, COMMANDS } from './dictionary.js';
import { entryOf, explainFlag, nameOf, promptOf, readText } from './commands.js';

// The lines the phone found (tr.scanned) with their height and their row. A
// photo of a monitor is seldom straight: rows are told apart along the tilt.
function measured(scan) {
  const boxes = (scan?.lines ?? []).filter((line) => line.text && line.quad?.length === 4).map(({ text, quad }) => {
    const [[ax, ay], [bx, by], [cx, cy], [dx, dy]] = quad;
    return {
      text,
      x: (ax + bx + cx + dx) / 4,
      y: (ay + by + cy + dy) / 4,
      width: Math.hypot(bx - ax, by - ay),
      height: Math.max(1, Math.hypot(dx - ax, dy - ay)),
      slope: bx > ax ? (by - ay) / (bx - ax) : 0,
    };
  });
  const slopes = boxes.map((box) => box.slope).sort((a, b) => a - b);
  const tilt = slopes[slopes.length >> 1] ?? 0;
  for (const box of boxes) box.row = box.y - tilt * box.x;
  return boxes;
}

/** The lines and where they stand, the photo held straight: {text, x0, x1, y0, y1}. */
export const boxesOf = (scan) => measured(scan).map(({ text, x, width, row, height }) => (
  { text, x0: x - width / 2, x1: x + width / 2, y0: row - height / 2, y1: row + height / 2 }));

/** The lines the phone found (tr.scanned) → text, row by row as on the screen. */
export function linesFrom(scan) {
  const boxes = measured(scan).sort((a, b) => a.row - b.row);
  const rows = [];
  for (const box of boxes) {
    const last = rows.at(-1);
    if (last && box.row - last.row < 0.5 * Math.min(box.height, last.height)) last.parts.push(box);
    else rows.push({ row: box.row, height: box.height, parts: [box] });
  }
  return rows.map((row) => row.parts.sort((a, b) => a.x - b.x).map((part) => part.text.trim()).join(' ')).join('\n');
}

// Letters that look alike become one.
const skeleton = (word) => word.toLowerCase().replace(/rn/g, 'm').replace(/[1i|]/g, 'l').replace(/0/g, 'o').replace(/5/g, 's');

const NAMES = [...Object.keys(COMMANDS), ...Object.keys(ALIASES)].filter((name) => /^[A-Za-z]/.test(name));
const only = (list) => (new Set(list).size === 1 ? list[0] : '');
const namesLike = (word) => NAMES.filter((name) => skeleton(name) === skeleton(word));

const DASH = /^[—–−‒]+/;

const known = (name, option) => explainFlag(name, option) !== null;

// An option as the dictionary has it, or null to leave it alone.
function repairOption(name, word) {
  const entry = entryOf(name);
  if (!entry) return null;
  const [option] = word.split('=');
  const value = word.slice(option.length);
  if (known(name, option)) return null;
  if ((entry.patterns ?? []).some(([pattern]) => pattern.test(option))) return null;
  if (name === 'nmap') {
    const speed = option.match(/^-[Tt]([0-5lI|oO])$/);
    if (speed) return `-T${speed[1].replace(/[lI|]/, '1').replace(/[oO]/, '0')}`;
    const scans = option.match(/^-[sS]([cCvVsSuUtTaA]{2,})$/);
    if (scans) return `-s${scans[1].toUpperCase()}`;
  }
  const like = [...Object.keys(entry.flags), '--help'].filter((flag) => flag.startsWith('-') && skeleton(flag) === skeleton(option));
  if (like.length) return only(like) ? like[0] + value : null;
  if (entry.whole || option.startsWith('--') || !/^-[A-Za-z0-9|]{1,6}$/.test(option)) return null;
  // Several letters in one: each unknown one must have exactly one reading.
  let out = '-';
  for (let i = 1; i < option.length; i += 1) {
    const letter = option[i];
    if (known(name, `-${letter}`)) out += letter;
    else {
      const swapped = letter === letter.toLowerCase() ? letter.toUpperCase() : letter.toLowerCase();
      const readings = [swapped, ...(/[1I|]/.test(letter) ? ['l'] : []), ...(letter === '0' ? ['o', 'O'] : [])]
        .filter((each) => known(name, `-${each}`));
      if (!only(readings)) return null;
      out += readings[0];
    }
    if (entry.takes?.includes(out.at(-1))) return out + option.slice(i + 1) + value; // the rest is its value
  }
  return out === option ? null : out + value;
}

// Prompts whose "$" was read as S, 5, % or "$%", and Kali's "└─$" as "L$".
const mendPrompt = (line) => line
  .replace(/^([\w.-]+@[\w.-]+:\s?~[^\s$#%]{0,100}?)\s?(?:\$?%|\$?[S5]|\$\$)(?=\s)/, '$1$')
  .replace(/^\s*[L|]\s?[-—–_]{0,3}\s?\$(?=\s)/, '└─$');

const ROOTS = 'usr|etc|var|home|opt|tmp|root|bin|dev|proc';
const INNER = 'share|wordlists|bin|passwd|shadow|hosts|log|www|html|dirb|dirbuster';

// Spaces the reading puts into addresses and well-known paths.
const SPACES = [
  [/\b(https?|ftp): ?\/ ?\/ ?(?=[\w<])/g, '$1://'],
  [/\b(\d{1,3}) ?\. ?(\d{1,3}) ?\. ?(\d{1,3}) ?\. ?(\d{1,3})\b/g, '$1.$2.$3.$4'],
  [new RegExp(`(?<=\\s)\\/ ((?:${ROOTS})\\/)`, 'g'), '/$1'],
  [new RegExp(`(\\/(?:${ROOTS}|${INNER}))(?: \\/ ?| ?\\/ )((?:${INNER})\\b)`, 'g'), '$1/$2'],
];
const mendSpaces = (line, note) => SPACES.reduce((out, [pattern, to]) => out.replace(pattern, (...found) => {
  const better = to.replace(/\$(\d)/g, (_, i) => found[i]);
  note(found[0], better);
  return better;
}), line);

function repairLine(line, note) {
  const mended = mendPrompt(line);
  const prompt = promptOf(mended.trim());
  if (prompt?.tool) return mended;
  const head = prompt ? mended.indexOf(prompt.prompt) + prompt.prompt.length : 0;
  const parts = mended.slice(head).split(/(\s+)/);
  const words = parts.map((part, i) => ({ part, i })).filter(({ part }) => part && !/^\s+$/.test(part));
  const option = (word) => /^(?:-{1,2}|[—–−‒]{1,2})[A-Za-z0-9|]/.test(word);
  // A line of a terminal, or one that names a command with an option: only there
  // is anything repaired. A sentence stays as it was read.
  const commandLine = Boolean(prompt) || words.some(({ part }, n) => option(part) && words.slice(0, n).some((w) => nameOf(w.part, true)));
  if (!commandLine) return line;
  let name = '';
  let starts = true; // the next word names a command
  for (let n = 0; n < words.length; n += 1) {
    const { part, i } = words[n];
    if (/^(?:\||\|\||&&|;)$/.test(part)) { starts = true; continue; }
    const next = words[n + 1]?.part ?? '';
    const found = nameOf(part, Boolean(prompt?.win));
    // Within a sentence a tool is taken at its word only before an option.
    const named = found || (option(next) || (prompt && starts) ? only(namesLike(part).map((each) => nameOf(each))) : '');
    if (named && (starts || !name || option(next))) {
      if (!found) {
        const fixed = only(namesLike(part));
        if (fixed) {
          note(part, fixed);
          parts[i] = fixed;
        }
      }
      name = named;
      starts = name === 'sudo';
      continue;
    }
    if (name && option(part)) {
      let text = part;
      if (DASH.test(text)) { // a long dash is never typed in a terminal
        const body = text.replace(DASH, '');
        const long = Object.keys(entryOf(name)?.flags ?? {}).some((flag) => skeleton(flag) === skeleton(`--${body.split('=')[0]}`));
        text = long ? `--${body}` : `-${body}`;
      }
      // "-p -" is "-p-"
      if (name === 'nmap' && text === '-p' && next === '-') {
        note('-p -', '-p-');
        parts[i] = '-p-';
        parts[words[n + 1].i] = '';
        n += 1;
        continue;
      }
      const better = repairOption(name, text);
      if (better) note(part, better);
      parts[i] = better ?? text;
      continue;
    }
    const sub = entryOf(name)?.sub;
    if (sub && !Object.hasOwn(sub, part) && words[n - 1] && nameOf(parts[words[n - 1].i]) === name) {
      const fixed = only(Object.keys(sub).filter((each) => skeleton(each) === skeleton(part)));
      if (fixed) {
        note(part, fixed);
        parts[i] = fixed;
      }
    }
    starts = false;
  }
  return mended.slice(0, head) + mendSpaces(parts.join(''), note);
}

/** Recognised text → {text, fixed: [{from, to}]}. */
export function repair(text) {
  const fixed = [];
  const note = (from, to) => {
    if (from !== to && fixed.length < 20 && !fixed.some((each) => each.from === from && each.to === to)) fixed.push({ from, to });
  };
  const lines = String(text).split('\n').map((line) => repairLine(line, note));
  return { text: lines.join('\n'), fixed };
}

// Letters whose capital looks like the small one, only bigger.
const ALIKE = 'copsuvwxzk';

/**
 * What a photo leaves open in this text: [{line, why}]. Worked out from the text
 * as it is now, so a corrected line is no longer asked about.
 */
export function doubts(text) {
  const out = [];
  const ask = (line, why) => {
    if (out.length < 8 && !out.some((each) => each.why === why)) out.push({ line, why });
  };
  for (const raw of String(text).split('\n')) {
    const { kind, commands } = readText(raw);
    for (const { name, known: found, flags, example } of commands) {
      const line = example || raw.trim();
      const entry = entryOf(name);
      if (!found) {
        ask(line, `„${name}“ kenne ich nicht. Richtig gelesen?`);
        continue;
      }
      for (const flag of flags) {
        if (!flag.startsWith('-')) continue;
        const letter = flag.length === 2 ? flag[1] : '';
        const twin = letter && (letter === letter.toLowerCase() ? letter.toUpperCase() : letter.toLowerCase());
        if (!known(name, flag)) ask(line, `${name} ${flag}: richtig gelesen?`);
        else if (letter === '1' && Object.hasOwn(entry.flags, '-l')) ask(line, `${name}: -1 (Eins) oder -l (kleines L)?`);
        else if (letter && ALIKE.includes(letter.toLowerCase()) && Object.hasOwn(entry.flags, `-${twin}`)) {
          ask(line, `${name}: -${letter.toLowerCase()} oder -${letter.toUpperCase()}? Auf Fotos sehen sie fast gleich aus.`);
        }
      }
    }
    if (kind === 'command' && /[\w.]\s+\/\s+[\w.]/.test(raw)) ask(raw.trim(), 'Leerzeichen neben einem „/“: gehört es zusammen?');
  }
  return out;
}
