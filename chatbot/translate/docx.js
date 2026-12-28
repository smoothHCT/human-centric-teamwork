// Files for translating: .txt, .md and .docx (a ZIP read and written here, no
// library). A file is somebody else's data: sizes are limited, nothing of it is
// ever used as HTML.
//
// openDocument(name, bytes) → {kind, segments, paragraphs, build(results, opts)}
//   segments    the strings to translate
//   paragraphs  [{parts}], each part a kept string or the index of a segment
//   build       → {name, mime, bytes}: the translated file

export const LIMITS = {
  file: 15 * 1024 * 1024, // the file itself
  part: 12 * 1024 * 1024, // one XML part of a .docx, unpacked
  entries: 3000,
  chars: 200000, // text to translate
  paragraphs: 8000,
};

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const LETTER = /\p{L}/u;
const TOO_LONG = 'Die Datei hat zu viel Text. Teile sie und nimm ein Stück.';
const BROKEN = 'Die Datei ist kein lesbares Word-Dokument.';

/** The text of a paragraph, with the translations put in (or the original). */
export const textOf = (paragraph, strings) => paragraph.parts.map((part) => (typeof part === 'number' ? strings[part] ?? '' : part)).join('');

export async function openDocument(name, bytes) {
  if (bytes.length > LIMITS.file) throw new Error('Die Datei ist zu groß (höchstens 15 MB).');
  const ending = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';
  let doc;
  if (ending === 'docx') doc = await openDocx(name, bytes);
  else if (ending === 'md' || ending === 'markdown') doc = openText(name, decode(bytes), 'md');
  else if (ending === 'txt' || ending === 'text' || !ending) doc = openText(name, decode(bytes), 'txt');
  else if (ending === 'doc') throw new Error('Das alte Word-Format .doc geht nicht. Speichere es als .docx.');
  else if (ending === 'pdf') throw new Error('PDF geht noch nicht. Mach ein Foto der Seite.');
  else throw new Error('Nur Word (.docx), Text (.txt) und Markdown (.md).');
  if (!doc.segments.length) throw new Error('In der Datei ist kein Text zum Übersetzen.');
  if (doc.segments.reduce((sum, text) => sum + text.length, 0) > LIMITS.chars || doc.paragraphs.length > LIMITS.paragraphs) throw new Error(TOO_LONG);
  return doc;
}

const stem = (name) => name.replace(/\.[a-z0-9]+$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 80) || 'Text';

// ------------------------------------------------------------- text, markdown

function decode(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { text = new TextDecoder('windows-1252').decode(bytes); }
  if (text.includes('\u0000')) throw new Error('Das ist keine Textdatei.');
  return text;
}

// A segment keeps the spaces around it outside of what is translated.
function addSegment(segments, parts, text) {
  const [, before, core, after] = text.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (before) parts.push(before);
  if (core && LETTER.test(core)) parts.push(segments.push(core) - 1);
  else if (core) parts.push(core);
  if (after) parts.push(after);
}

function openText(name, text, kind) {
  if (text.length > LIMITS.chars * 2) throw new Error(TOO_LONG);
  const md = kind === 'md';
  const prefix = md
    ? /^\s*(?:(?:#{1,6}|>|[-*+]|\d{1,3}[.)])\s+(?:\[[ xX]\]\s+)?|>\s*)*/
    : /^\s*(?:(?:[-*•–]|\d{1,3}[.)]|[a-z]\))\s+)?/;
  // Kept as they are inside a line: code, the address of a link, web addresses.
  const keep = md ? /(`[^`]*`|\]\([^)]*\)|!?\[|https?:\/\/\S+)/ : /(https?:\/\/\S+|\t+| {3,})/;
  // Hard-wrapped lines of one paragraph are translated as one.
  const lines = [];
  let fenced = false;
  let previous = null; // the line another one may continue
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (md && /^\s*(```|~~~)/.test(line)) { fenced = !fenced; lines.push({ literal: line }); previous = null; continue; }
    if (fenced || !line.trim() || (md && (/^\s*([-*_=]\s*){3,}$/.test(line) || /^[\s|:-]+$/.test(line) || /^( {4}|\t)/.test(line)))) {
      lines.push({ literal: line }); previous = null; continue;
    }
    const lead = line.match(prefix)[0];
    const rest = line.slice(lead.length);
    const table = md && line.trim().startsWith('|');
    if (previous && !table && !lead.trim() && previous.width >= 55 && (!/[.:!?]\s*$/.test(previous.rest) || /^\p{Ll}/u.test(rest))) {
      previous.rest = `${previous.rest.replace(/\s+$/, '')} ${rest}`;
      previous.width = line.length;
      continue;
    }
    const entry = { lead, rest, table, width: line.length };
    lines.push(entry);
    previous = table || (md && /^\s*#/.test(line)) ? null : entry;
  }

  const segments = [];
  const paragraphs = lines.map((entry) => {
    if (entry.literal !== undefined) return { parts: [entry.literal] };
    const parts = entry.lead ? [entry.lead] : [];
    entry.rest.split(entry.table ? /(\|)/ : keep).forEach((piece, i) => {
      if (i % 2) parts.push(piece);
      else if (entry.table) piece.split(keep).forEach((inner, j) => (j % 2 ? parts.push(inner) : addSegment(segments, parts, inner)));
      else addSegment(segments, parts, piece);
    });
    return { parts, lead: entry.lead };
  });

  return {
    kind,
    segments,
    paragraphs,
    build: (results, options = {}) => writeText({ name, kind, segments, paragraphs, results, ...options }),
  };
}

// The translated text file. Without the layout, markdown becomes plain text.
function writeText({ name, kind, segments, paragraphs, results, bilingual = false, layout = true, to = '' }) {
  const plain = !layout && kind === 'md';
  const out = [];
  for (const paragraph of paragraphs) {
    let translated = textOf(paragraph, results);
    let original = textOf(paragraph, segments);
    if (plain) [translated, original] = [translated, original].map((line) => line.slice(paragraph.lead?.length ?? 0).replace(/\*\*|__|`/g, ''));
    const changed = paragraph.parts.some((part) => typeof part === 'number');
    if (bilingual && changed) out.push(original, translated, '');
    else out.push(translated);
  }
  const ending = plain ? 'txt' : kind;
  return {
    name: `${stem(name)}${to ? `.${to}` : ''}.${ending}`,
    mime: ending === 'md' ? 'text/markdown' : 'text/plain',
    bytes: new TextEncoder().encode(`${out.join('\n').replace(/\n+$/, '')}\n`),
  };
}

// ------------------------------------------------------------------------ zip

function readZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error(BROKEN);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  if (count > LIMITS.entries || at === 0xffffffff) throw new Error(BROKEN);
  const entries = [];
  for (let n = 0; n < count; n += 1) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error(BROKEN);
    const flags = view.getUint16(at + 8, true);
    const csize = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    if (flags & 1) throw new Error('Das Dokument ist verschlüsselt. Speichere es ohne Passwort.');
    if (view.getUint32(local, true) !== 0x04034b50) throw new Error(BROKEN);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    if (start + csize > bytes.length) throw new Error(BROKEN);
    const rawName = bytes.subarray(at + 46, at + 46 + nameLength);
    entries.push({
      name: new TextDecoder().decode(rawName),
      rawName,
      flags: flags & 0x0800,
      method: view.getUint16(at + 10, true),
      time: view.getUint16(at + 12, true),
      date: view.getUint16(at + 14, true),
      crc: view.getUint32(at + 16, true),
      usize: view.getUint32(at + 24, true),
      data: bytes.subarray(start, start + csize),
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return entries;
}

// Stops as soon as more comes out than is allowed, whatever the header claims.
async function inflate(entry) {
  if (entry.method === 0 && entry.data.length <= LIMITS.part) return entry.data;
  if (entry.method !== 8 || entry.usize > LIMITS.part) throw new Error(BROKEN);
  const reader = new Blob([entry.data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > LIMITS.part) { reader.cancel(); throw new Error(BROKEN); }
      chunks.push(value);
    }
  } catch { throw new Error(BROKEN); }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Untouched entries keep their packed bytes; changed ones are packed anew.
async function writeZip(entries, changed) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const entry of entries) {
    let { method, crc, usize, data } = entry;
    const fresh = changed.get(entry.name);
    if (fresh) {
      method = 8;
      crc = crc32(fresh);
      usize = fresh.length;
      data = new Uint8Array(await new Response(new Blob([fresh]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    }
    const common = (view, at) => {
      view.setUint16(at, 20, true);
      view.setUint16(at + 2, entry.flags, true);
      view.setUint16(at + 4, method, true);
      view.setUint16(at + 6, entry.time, true);
      view.setUint16(at + 8, entry.date, true);
      view.setUint32(at + 10, crc, true);
      view.setUint32(at + 14, data.length, true);
      view.setUint32(at + 18, usize, true);
      view.setUint16(at + 22, entry.rawName.length, true);
    };
    const local = new Uint8Array(30);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, 0x04034b50, true);
    common(localView, 4);
    const head = new Uint8Array(46);
    const headView = new DataView(head.buffer);
    headView.setUint32(0, 0x02014b50, true);
    headView.setUint16(4, 20, true);
    common(headView, 6);
    headView.setUint32(42, offset, true);
    central.push(head, entry.rawName);
    chunks.push(local, entry.rawName, data);
    offset += local.length + entry.rawName.length + data.length;
  }
  const size = central.reduce((sum, chunk) => sum + chunk.length, 0);
  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(8, entries.length, true);
  view.setUint16(10, entries.length, true);
  view.setUint32(12, size, true);
  view.setUint32(16, offset, true);
  return new Uint8Array(await new Blob([...chunks, ...central, end]).arrayBuffer());
}

// ----------------------------------------------------------------------- docx

const PARTS = [/^word\/header\d*\.xml$/, /^word\/document\.xml$/, /^word\/footnotes\.xml$/, /^word\/endnotes\.xml$/, /^word\/footer\d*\.xml$/];

function parseXml(text) {
  if (/<!DOCTYPE/i.test(text)) throw new Error(BROKEN);
  const xml = new DOMParser().parseFromString(text, 'application/xml');
  if (xml.getElementsByTagName('parsererror').length) throw new Error(BROKEN);
  return xml;
}

// The runs of one paragraph, cut where the layout must stay: tabs, line breaks,
// pictures and fields. → [{literal} | {nodes: [w:t…]}]
function piecesOf(paragraph, W) {
  const pieces = [];
  let nodes = [];
  let field = 0; // inside a field (page number, date …): left alone
  const cut = (literal = '') => {
    if (nodes.length) pieces.push({ nodes });
    nodes = [];
    if (literal) pieces.push({ literal });
  };
  const walk = (element) => {
    for (const child of element.children) {
      const name = child.localName;
      if (child.namespaceURI !== W) {
        if (name !== 'Fallback') walk(child);
        continue;
      }
      if (['p', 'pPr', 'rPr', 'del', 'moveFrom', 'instrText', 'delText', 'txbxContent'].includes(name)) continue;
      if (name === 't') {
        if (field) pieces.push({ literal: child.textContent });
        else nodes.push(child);
      } else if (name === 'tab' || name === 'ptab') cut('\t');
      else if (name === 'br' || name === 'cr') cut('\n');
      else if (name === 'drawing' || name === 'pict' || name === 'object') cut();
      else if (name === 'fldChar') {
        const type = child.getAttributeNS(W, 'fldCharType');
        cut();
        if (type === 'begin') field += 1;
        if (type === 'end') field = Math.max(0, field - 1);
      } else if (name === 'fldSimple') {
        cut();
        pieces.push({ literal: child.textContent });
      } else walk(child);
    }
  };
  walk(paragraph);
  cut();
  return pieces;
}

const inside = (node, name) => {
  for (let at = node.parentElement; at; at = at.parentElement) if (at.localName === name) return true;
  return false;
};

// The same order every time: it ties a paragraph to its segments.
const paragraphsOf = (xml, W) => [...xml.getElementsByTagNameNS(W, 'p')].filter((p) => !inside(p, 'Fallback'));

// The translation goes into the run that holds the most of the original, so it
// gets the look the paragraph mostly has (not that of a bold first word).
function setText(nodes, text) {
  const best = nodes.reduce((a, b) => {
    const score = (node) => node.textContent.length - (inside(node, 'hyperlink') ? 100000 : 0);
    return score(b) > score(a) ? b : a;
  });
  for (const node of nodes) node.textContent = node === best ? text : '';
  best.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
}

function applyTo(paragraph, W, segments, results) {
  for (const piece of piecesOf(paragraph, W)) {
    if (!piece.nodes) continue;
    const raw = piece.nodes.map((node) => node.textContent).join('');
    const [, before, core, after] = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
    const i = segments.get(core);
    if (i !== undefined && results[i] !== undefined) setText(piece.nodes, before + results[i] + after);
  }
}

// What must not appear twice when a paragraph is copied.
const ONCE = ['bookmarkStart', 'bookmarkEnd', 'commentRangeStart', 'commentRangeEnd', 'commentReference', 'footnoteReference',
  'endnoteReference', 'drawing', 'pict', 'object', 'sectPr', 'numPr', 'AlternateContent', 'fldChar', 'instrText'];
function copyOf(paragraph) {
  const copy = paragraph.cloneNode(true);
  for (const element of [...copy.getElementsByTagName('*')]) if (ONCE.includes(element.localName)) element.remove();
  for (const attribute of [...copy.attributes]) if (attribute.localName === 'paraId' || attribute.localName === 'textId') copy.removeAttributeNode(attribute);
  return copy;
}

// Side by side: the body's paragraphs go into a borderless table of two columns,
// elsewhere (tables, headers) the translation follows below the original.
function bilingualise(xml, W, segments, results) {
  const make = (name, attributes = {}, ...children) => {
    const element = xml.createElementNS(W, `w:${name}`);
    for (const [key, value] of Object.entries(attributes)) element.setAttributeNS(W, `w:${key}`, value);
    element.append(...children);
    return element;
  };
  const table = () => make('tbl', {},
    make('tblPr', {}, make('tblW', { w: '5000', type: 'pct' }),
      make('tblBorders', {}, ...['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((side) => make(side, { val: 'nil' })))),
    make('tblGrid', {}, make('gridCol', { w: '4600' }), make('gridCol', { w: '4600' })));
  const cell = (p) => make('tc', {}, make('tcPr', {}, make('tcW', { w: '2500', type: 'pct' })), p);
  const spoken = (p) => piecesOf(p, W).some((piece) => piece.nodes && segments.has(piece.nodes.map((node) => node.textContent).join('').trim()));

  // A list counts the originals only, also where the style does the numbering.
  const BEFORE = ['pStyle', 'keepNext', 'keepLines', 'pageBreakBefore', 'framePr', 'widowControl'];
  const unnumber = (p) => {
    const properties = [...p.children].find((child) => child.localName === 'pPr');
    if (!properties) return;
    const next = [...properties.children].find((child) => !BEFORE.includes(child.localName));
    properties.insertBefore(make('numPr', {}, make('ilvl', { val: '0' }), make('numId', { val: '0' })), next ?? null);
  };

  let open = null; // the table being filled
  for (const paragraph of paragraphsOf(xml, W).filter(spoken)) {
    const copy = copyOf(paragraph);
    applyTo(copy, W, segments, results);
    unnumber(copy);
    const parent = paragraph.parentElement;
    const section = paragraph.getElementsByTagNameNS(W, 'sectPr').length;
    if (parent?.localName !== 'body' || section) {
      paragraph.after(copy);
      open = null;
      continue;
    }
    if (!open || paragraph.previousElementSibling !== open) {
      open = table();
      // Two tables with nothing between them would become one.
      if (paragraph.previousElementSibling?.localName === 'tbl') paragraph.before(make('p'));
      paragraph.before(open);
    }
    open.append(make('tr', {}, cell(paragraph), cell(copy)));
    const next = open.nextElementSibling;
    if (next?.localName === 'tbl') open.after(make('p'));
  }
  const body = xml.getElementsByTagNameNS(W, 'body')[0];
  const last = [...(body?.children ?? [])].filter((child) => child.localName !== 'sectPr').at(-1);
  if (last?.localName === 'tbl') last.after(make('p'));
}

async function openDocx(name, bytes) {
  if (typeof DecompressionStream === 'undefined') throw new Error('Dieses Gerät kann keine Word-Dateien öffnen.');
  const entries = readZip(bytes);
  const sources = []; // [{name, xml text}]
  for (const pattern of PARTS) {
    for (const entry of entries.filter((e) => pattern.test(e.name)).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))) {
      sources.push({ name: entry.name, text: new TextDecoder().decode(await inflate(entry)) });
    }
  }
  if (!sources.some((source) => source.name === 'word/document.xml')) throw new Error(BROKEN);

  const segments = [];
  const known = new Map(); // text → index: the same line is translated once
  const paragraphs = [];
  for (const source of sources) {
    const xml = parseXml(source.text);
    const W = xml.documentElement.namespaceURI;
    for (const paragraph of paragraphsOf(xml, W)) {
      const parts = [];
      for (const piece of piecesOf(paragraph, W)) {
        if (!piece.nodes) { parts.push(piece.literal); continue; }
        const raw = piece.nodes.map((node) => node.textContent).join('');
        const [, before, core, after] = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
        if (before) parts.push(before);
        if (core && LETTER.test(core)) {
          if (!known.has(core)) known.set(core, segments.push(core) - 1);
          parts.push(known.get(core));
        } else parts.push(core);
        if (after) parts.push(after);
      }
      if (parts.join('') !== '' || parts.some((part) => typeof part === 'number')) paragraphs.push({ parts });
      if (paragraphs.length > LIMITS.paragraphs) throw new Error(TOO_LONG);
    }
  }

  return {
    kind: 'docx',
    segments,
    paragraphs,
    async build(results, { bilingual = false, layout = true, to = '' } = {}) {
      // Without the layout there is only the text.
      if (!layout) return writeText({ name, kind: 'txt', segments, paragraphs, results, bilingual, to });
      const base = `${stem(name)}${to ? `.${to}` : ''}`;
      const changed = new Map();
      for (const source of sources) {
        const xml = parseXml(source.text);
        const W = xml.documentElement.namespaceURI;
        if (bilingual) bilingualise(xml, W, known, results);
        else for (const paragraph of paragraphsOf(xml, W)) applyTo(paragraph, W, known, results);
        // Word's copy of a text box for old versions gets the translation too.
        for (const fallback of xml.getElementsByTagName('mc:Fallback')) {
          for (const paragraph of fallback.getElementsByTagNameNS(W, 'p')) applyTo(paragraph, W, known, results);
        }
        const out = new XMLSerializer().serializeToString(xml).replace(/^<\?xml[^>]*\?>\s*/, '');
        changed.set(source.name, new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n${out}`));
      }
      return { name: `${base}.docx`, mime: DOCX_MIME, bytes: await writeZip(entries, changed) };
    },
  };
}
