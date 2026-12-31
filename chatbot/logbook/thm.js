// Path → Module → Room, read from what is on a screenshot or a photo of the
// screen: the line of crumbs on a room's page ("Cyber Security 101 > Start Your
// Cyber Security Journey > Search Skills"), the room's address and title, and the
// overview of a path ("Module 1", its title, the rooms below). Only names that
// were read; there is no list of what TryHackMe has, and nothing asks its site.

import { cleanPlace, moduleKey, placeKey, roomKey } from './sync.js';

export { moduleKey, placeKey };

const ADDRESS = /try ?hack ?(?:me|rne) ?\. ?(?:com|corn) ?\/ ?(?:r ?\/ ?)?roo(?:m|rn) ?\/ ?([A-Za-z0-9][A-Za-z0-9_-]{1,59})/i;

/** The room in a tryhackme.com/room/… address in the text, or ''. */
export function findAddress(text) {
  const found = String(text).match(ADDRESS);
  if (!found) return '';
  return found[1].toLowerCase()
    .replace(/part[li|](?![a-z])/g, 'part1')
    .replace(/(\d)[l|](?![a-z])/g, '$11')
    .replace(/[-_]+$/, '');
}

// ------------------------------------------------------------------- pieces

/**
 * What stands apart on the screen: {t, x0, x1, y0, y1, c}. `lines` are the
 * recognition's: {text, x0, y0, x1, y1, words?: [{text, x0, x1, confidence}]};
 * without them the text's own lines are taken, with columns for places.
 */
export function segmentsOf(text, lines = null) {
  const out = [];
  const add = (t, x0, x1, y0, y1, c = 100) => {
    const clean = t.replace(/\s+/g, ' ').trim();
    if (clean) out.push({ t: clean, x0, x1, y0, y1, c });
  };
  if (!lines) {
    String(text).split('\n').forEach((line, y) => {
      for (const found of line.matchAll(/\S+(?:\s{1,2}\S+)*/g)) add(found[0], found.index, found.index + found[0].length, y, y + 1);
    });
    return out;
  }
  for (const line of lines) {
    if (!line.words?.length) {
      add(line.text, line.x0, line.x1, line.y0, line.y1);
      continue;
    }
    // Far apart in one line: two things.
    let part = [];
    const close = () => {
      if (part.length) add(part.map((each) => each.text).join(' '), part[0].x0, part.at(-1).x1, line.y0, line.y1, part.reduce((sum, each) => sum + (each.confidence ?? 100), 0) / part.length);
      part = [];
    };
    for (const word of line.words) {
      if (part.length && word.x0 - part.at(-1).x1 > (line.y1 - line.y0) * 1.5) close();
      part.push(word);
    }
    close();
  }
  return out.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
}

// Something of TryHackMe's is on the screen.
const CUE = /try ?hack ?me|room progress|save room|recommend|\btask ?\d{1,2}\b/i;
// A room's header is in sight: what stands large there is its title.
const HEADER = /room progress|save room|\brecommend\b/i;
const ROOM_PAGE = /room progress|try ?hack ?me|\btask ?\d{1,2}\b|answer the questions?|no answer needed/i;
// Large words that are no room's name.
const NO_NAME = /^(task\b|answer|room (progress|completed)|learn\b|try ?hack ?me|start\b|dashboard|congratulations|woop|save room|options)/i;
const named = (text) => text.length >= 3 && text.length <= 60 && /^[\p{Lu}\p{N}]/u.test(text) && /\p{L}{2}/u.test(text)
  && !/[/\\|<>=$#{}[\]@]/.test(text) && text.replace(/[^\p{L}\p{N} ]/gu, '').length >= text.length * 0.75;

/** The title standing large on a room's page, or ''. */
export function findHeading(text, segments) {
  if (!ROOM_PAGE.test(text)) return '';
  const heights = segments.map((each) => each.y1 - each.y0).sort((a, b) => a - b);
  const usual = heights[Math.floor(heights.length / 2)];
  let best = '';
  let top = usual * 1.3;
  for (const each of segments) {
    const words = each.t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})!?]+$/gu, '');
    const height = each.y1 - each.y0;
    if (height < top || !named(words) || words.split(' ').length > 8 || words.length < 4 || NO_NAME.test(words) || /\.\p{L}/u.test(words)) continue;
    [best, top] = [words, height + 1];
  }
  return best;
}

const crumbPart = (text) => text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})!?.]+$/gu, '').trim();

/** The lines of crumbs in the text: [{path, module, room}], `room` perhaps ''. */
export function findCrumbs(text, segments = segmentsOf(text)) {
  if (!CUE.test(text)) return [];
  const out = [];
  segments.forEach((segment, at) => {
    if (!/[>›»]/.test(segment.t) || segment.t.length > 200) return;
    const parts = segment.t.split(/\s*[>›»]\s*/).map(crumbPart);
    // (Two parts only where the page is surely a room's: a prompt has ">" too.)
    if (parts.length > 3 || parts.length < (HEADER.test(text) ? 2 : 3)) return;
    const [path, module, last = ''] = parts;
    if (!named(path) || !named(module) || /^(PS|C:)/.test(path)) return;
    let room = last;
    if (!named(room)) {
      // The last crumb is pale and may be lost: the title stands below it.
      const below = segments.slice(at + 1).find((each) => each.y0 >= segment.y1 - (segment.y1 - segment.y0) / 2 && named(crumbPart(each.t)));
      room = below && below.y0 - segment.y1 < (segment.y1 - segment.y0) * 6 ? crumbPart(below.t) : '';
      if (NO_NAME.test(room) || room.split(' ').length > 8) room = '';
    }
    out.push({ path, module, room });
  });
  return out;
}

// The name in the tab of the browser: "TryHackMe | Search Skills".
function findTab(text) {
  const found = String(text).match(/(?:try|ry) ?Hack ?Me ?\| ?([^|\n]{3,60}?)(?=\s+[x×+*]\s|\s{2,}|\s*$)/im);
  const name = found ? crumbPart(found[1]) : '';
  return named(name) && !/^(paths?|dashboard|learn|hacktivities|compete|practice|login|rooms?)\b/i.test(name) ? name : '';
}

// ------------------------------------------------------------ a path's overview

const MODULE = /(?:^|\s)Module ?(\d{1,2})$/;
const OVERVIEW = /classic view|resume learning|next room|learning path|certificate of completion|try ?hack ?me\. ?com\/paths/i;
// Beside the map, not on it.
const SIDE = /certificate|resume learning|achievement|up next|plan your|contains the|learning path|module ?\d+ ?\/ ?\d+/i;
// (And a label cut off before its number.)
const NO_ROOM_LABEL = /^(mystery chest|recap with|module\b|resume|classic view|show |next room)|\bpart$/i;
const overlaps = (a, b) => a.x0 < b.x1 && b.x0 < a.x1;

/** Whether this is a path's overview (and no room's page). */
export function isOverview(text) {
  const marks = String(text).split('\n').flatMap((line) => line.split(/\s{3,}/)).filter((each) => MODULE.test(each.trim()) && each.trim().length < 24).length;
  return marks > 0 && !findAddress(text) && !findCrumbs(text).length && (marks > 1 || OVERVIEW.test(text));
}

/** → {path, modules: [{no, name, rooms: [name]}]}, or null. `boxed`: the segments have real places. */
export function findOverview(text, segments, boxed) {
  if (!isOverview(text) && !isOverview(segments.map((each) => each.t).join('\n'))) return null;
  const marks = segments.flatMap((each, i) => (MODULE.test(each.t) && each.t.length < 24 ? [{ ...each, i, no: Number(each.t.match(MODULE)[1]) }] : []));
  if (!marks.length) return null;
  const title = (mark) => {
    const near = segments.filter((each) => each !== mark && named(each.t) && !MODULE.test(each.t)
      && (boxed ? each.y0 >= mark.y1 - 4 && each.y0 - mark.y1 < (mark.y1 - mark.y0) * 2.5 && overlaps(each, { x0: mark.x0 - 20, x1: mark.x1 + 20 })
        : each.y0 > mark.y0 && each.y0 - mark.y0 <= 2));
    const best = near.filter((each) => each.t.split(' ').length > 1 || near.length === 1)
      .sort((a, b) => (boxed ? a.y0 - b.y0 : b.t.length - a.t.length))[0];
    return best ?? null;
  };
  const found = marks.map((mark) => ({ mark, title: title(mark) })).filter((each) => each.title);
  if (!found.length) return null;

  // The path: beside "Module 1/14" in the card at the side, else the large title above.
  let path = '';
  const count = segments.find((each) => /Module ?\d+ ?\/ ?\d+/.test(each.t));
  if (count) {
    const beside = count.t.replace(/Module ?\d+ ?\/ ?\d+.*/, '').trim()
      || segments.find((each) => each !== count && each.x1 <= count.x0 && Math.abs(each.y0 - count.y0) < (count.y1 - count.y0))?.t;
    if (beside && named(beside)) path = beside;
  }
  if (!path) {
    const above = segments.filter((each) => each.y1 < found[0].mark.y0 && named(each.t) && each.t.split(' ').length > 1 && !/^(next room|dashboard|tryhackme)/i.test(each.t));
    const usual = segments.map((each) => each.y1 - each.y0).sort((a, b) => a - b)[Math.floor(segments.length / 2)];
    const large = boxed ? above.filter((each) => each.y1 - each.y0 > usual * 1.3).sort((a, b) => (b.y1 - b.y0) - (a.y1 - a.y0))[0] : null;
    path = large ? crumbPart(large.t) : '';
  }

  const left = Math.min(...found.map((each) => each.mark.x0));
  const side = segments.filter((each) => SIDE.test(each.t) && each.x0 < left);
  const edge = side.length ? Math.max(...side.map((each) => each.x1).filter((x) => x < left + 40)) : -Infinity;
  const modules = found.map(({ mark, title: name }, n) => {
    const until = found[n + 1]?.mark.y0 ?? Infinity;
    const labels = [];
    if (boxed) {
      // A label may run over two or three lines, aligned left or right.
      for (const each of segments) {
        if (each.y0 <= name.y1 || each.y1 >= until || each.x0 <= edge) continue;
        const height = each.y1 - each.y0;
        const above = labels.find((label) => each.y0 - label.y1 < height * 1.2 && each.y0 >= label.y0 && (Math.abs(label.x0 - each.x0) < height * 1.5 || Math.abs(label.x1 - each.x1) < height * 1.5));
        if (above) Object.assign(above, { t: `${above.t} ${each.t}`, y1: each.y1, c: Math.min(above.c, each.c) });
        else labels.push({ ...each });
      }
    }
    const rooms = labels.filter((each) => each.c >= 75 && each.t.length >= 4 && named(each.t) && !NO_ROOM_LABEL.test(each.t) && each.t.split(' ').length <= 9 && /\p{Ll}/u.test(each.t))
      .map((each) => each.t)
      // (A piece of the module's own name is a label cut apart.)
      .filter((each) => !(each.split(' ').length < name.t.split(' ').length && name.t.includes(each)));
    return { no: mark.no, name: crumbPart(name.t), rooms };
  });
  return { path, modules };
}

/**
 * Everything of it on one picture → {address, addressOnTop, crumbs, header
 * (title on a room's page), tab, overview}.
 */
export function readThm(text, lines = null) {
  const segments = segmentsOf(text, lines);
  const address = findAddress(text);
  const at = String(text).split('\n').filter((each) => each.trim()).findIndex((each) => ADDRESS.test(each));
  const overview = findOverview(String(text), segments, Boolean(lines));
  return {
    address,
    addressOnTop: at >= 0 && at < 8,
    crumbs: overview ? [] : findCrumbs(String(text), segments),
    header: !overview && lines && HEADER.test(text) ? findHeading(String(text), segments) : '',
    tab: overview ? '' : findTab(text),
    overview,
  };
}

// ----------------------------------------------------------------- learning

// One letter or two read wrongly make no second module; numbers must agree.
function alike(a, b) {
  const [x, y] = [roomKey(a), roomKey(b)];
  if (x === y) return true;
  const room = Math.min(x.length, y.length) >= 12 ? 2 : Math.min(x.length, y.length) >= 8 ? 1 : 0;
  if (!room || Math.abs(x.length - y.length) > room || x.replace(/\D/g, '') !== y.replace(/\D/g, '')) return false;
  let row = [...Array(y.length + 1).keys()];
  for (let i = 1; i <= x.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= y.length; j += 1) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    row = next;
  }
  return row[y.length] <= room;
}
const known = (places, field, value) => (value ? Object.values(places).map((each) => each[field]).find((each) => each && alike(each, value)) ?? value : '');

function put(places, key, value) {
  const place = cleanPlace(value);
  if (!place || JSON.stringify(places[key]) === JSON.stringify(place)) return false;
  places[key] = place;
  return true;
}

/**
 * Notes where the room stored as `stored` stands. What is read now takes the
 * place of what was read before; `title` is its official name. → changed?
 */
export function learnRoom(places, stored, { path = '', module = '', title = '', at = 0 }) {
  const key = placeKey(stored);
  const old = places[key];
  const next = {
    room: title && roomKey(title) !== roomKey(stored) ? title : title || old?.room || stored,
    path: known(places, 'path', path) || old?.path || '',
    module: known(places, 'module', module) || old?.module || '',
    at: at || old?.at || 0,
  };
  return put(places, key, next);
}

/** The overview's modules, numbers and the order of the rooms. → changed? */
export function learnOverview(places, overview) {
  let changed = false;
  for (const each of overview.modules) {
    const module = known(places, 'module', each.name);
    // (Scrolled down, the path's name may be out of sight: a module known tells it.)
    const path = known(places, 'path', overview.path) || Object.values(places).find((place) => place.module === module && place.path)?.path || '';
    if (put(places, moduleKey(path, module), { room: '', path, module, no: each.no })) changed = true;
    each.rooms.forEach((room, i) => {
      if (learnRoom(places, room, { path, module, at: i + 1 })) changed = true;
    });
  }
  return changed;
}

/** What stored text says (of earlier screenshots and photos): [{text, room}] → changed? */
export function learnFromTexts(places, items) {
  let changed = false;
  for (const { text, room } of items) {
    if (!text) continue;
    const seen = readThm(text);
    if (seen.overview && learnOverview(places, seen.overview)) changed = true;
    for (const crumb of seen.crumbs) {
      // The room as it is stored, where it is plainly the one of the crumbs.
      const same = room && (!crumb.room || roomKey(room) === roomKey(crumb.room) || (seen.address && roomKey(seen.address) === roomKey(room)));
      const stored = same ? room : crumb.room;
      if (stored && learnRoom(places, stored, { ...crumb, title: crumb.room })) changed = true;
    }
  }
  return changed;
}

/** The number of a module, 0 if no overview told it. */
export function moduleNo(places, path, module) {
  const exact = places[moduleKey(path, module)]?.no;
  return exact || Object.values(places).find((each) => !each.room && each.no && (!each.path || !path) && alike(each.module, module))?.no || 0;
}

/**
 * The rooms (as roomsOf gives them, the latest first) → {paths: [{path, modules:
 * [{module, no, rooms}]}], other: [rooms whose path is not known]}.
 */
export function treeOf(rooms, places) {
  const paths = [];
  const other = [];
  for (const room of rooms) {
    const place = places[placeKey(room.stored)];
    if (!place?.path) {
      other.push(room);
      continue;
    }
    let path = paths.find((each) => alike(each.path, place.path));
    if (!path) paths.push(path = { path: place.path, modules: [] });
    let module = path.modules.find((each) => alike(each.module, place.module));
    if (!module) path.modules.push(module = { module: place.module, no: moduleNo(places, place.path, place.module), rooms: [] });
    module.rooms.push({ ...room, at: place.at });
  }
  for (const path of paths) {
    path.modules.sort((a, b) => (a.no || 100) - (b.no || 100));
    for (const module of path.modules) module.rooms.sort((a, b) => (a.at || 100) - (b.at || 100) || a.name.localeCompare(b.name, 'de', { numeric: true }));
  }
  return { paths, other };
}
