// What one entry of the logbook is, on the phone, on the PC and between them:
// everything from storage, from the model or from the other device goes through
// here before it is used.

// (learned, point, concepts, card: what the model may write. What is kept may
// be longer: the notes written on the PC are whole paragraphs.)
export const MAX = { entries: 500, room: 60, raw: 40_000, learned: 30, point: 200, commands: 80, flags: 30, examples: 5, line: 200, concepts: 20, title: 40, card: 300, explanation: 160, lines: 400, lineLength: 8000, cards: 40, cardLength: 4000 };

const list = (value) => (Array.isArray(value) ? value : []);
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const line = (value, max) => text(value, max * 2).replace(/\s+/g, ' ').trim().slice(0, max);
const object = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const unique = (values) => [...new Set(values)];
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

let count = 0;
export const newId = () => `${Date.now().toString(36)}-${(count += 1).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function cleanCommand(value) {
  const name = object(value) ? line(value.name, 41) : '';
  if (!name) return null;
  const aiFlags = [];
  for (const [flag, meaning] of Object.entries(object(value.aiFlags) ? value.aiFlags : {}).slice(0, MAX.flags)) {
    if (flag !== '__proto__' && flag.length <= 40 && line(meaning, MAX.explanation)) aiFlags.push([flag, line(meaning, MAX.explanation)]);
  }
  return {
    name,
    flags: unique(list(value.flags).map((flag) => line(flag, 40)).filter(Boolean)).slice(0, MAX.flags),
    examples: unique(list(value.examples).map((each) => line(each, MAX.line)).filter(Boolean)).slice(0, MAX.examples),
    ai: line(value.ai, MAX.explanation), // the model's sentence on a command the dictionary lacks
    aiFlags: Object.fromEntries(aiFlags),
  };
}

/**
 * What a model wrote about the text of a PC entry's screenshots. `of` is that
 * text's fingerprint; it is kept apart from everything the person wrote.
 */
function cleanAuto(value) {
  if (!object(value) || !line(value.of, 40)) return null;
  return {
    of: line(value.of, 40),
    by: value.by === 'online' ? 'online' : 'phone',
    points: list(value.points).map((each) => line(each, MAX.point)).filter(Boolean).slice(0, 5),
    concepts: list(value.concepts).map((each) => ({ title: line(each?.title, MAX.title), text: line(each?.text, MAX.card) }))
      .filter((each) => each.title && each.text).slice(0, 3),
  };
}

export function cleanEntry(value) {
  if (!object(value)) return null;
  const room = line(value.room, MAX.room);
  if (!room) return null;
  return {
    id: text(value.id, 60) || newId(),
    room,
    date: Number.isFinite(value.date) ? value.date : 0,
    learned: list(value.learned).map((each) => ({ text: line(each?.text, MAX.lineLength), ai: Boolean(each?.ai) })).filter((each) => each.text).slice(0, MAX.lines),
    commands: list(value.commands).map(cleanCommand).filter(Boolean).slice(0, MAX.commands),
    concepts: list(value.concepts).map((each) => ({ title: line(each?.title, MAX.title), text: line(each?.text, MAX.cardLength), ai: Boolean(each?.ai) }))
      .filter((each) => each.title && each.text).slice(0, MAX.cards),
    raw: text(value.raw, MAX.raw).trim(),
    ...(line(value.of, 40) ? { of: line(value.of, 40) } : {}), // the PC's screenshot text
    ...(cleanAuto(value.auto) ? { auto: cleanAuto(value.auto) } : {}),
  };
}

/** The same room on the same day, told twice, is one entry. */
export function merge(old, more) {
  const learned = [...old.learned];
  for (const point of more.learned) if (!learned.some((each) => same(each.text, point.text))) learned.push(point);
  const commands = old.commands.map((each) => ({ ...each }));
  for (const command of more.commands) {
    const known = commands.find((each) => each.name === command.name);
    if (!known) commands.push(command);
    else {
      known.flags = unique([...known.flags, ...command.flags]);
      known.examples = unique([...known.examples, ...command.examples]);
      known.ai = command.ai || known.ai;
      known.aiFlags = { ...known.aiFlags, ...command.aiFlags };
    }
  }
  const concepts = old.concepts.filter((each) => !more.concepts.some((other) => same(other.title, each.title)));
  const raw = [old.raw, more.raw].filter(Boolean).join('\n\n');
  const of = more.of || old.of;
  return cleanEntry({
    ...old,
    of,
    auto: [more.auto, old.auto].find((each) => each && each.of === of) ?? more.auto ?? old.auto,
    learned,
    commands,
    concepts: [...concepts, ...more.concepts],
    raw: raw.length > MAX.raw ? raw.slice(raw.length - MAX.raw) : raw,
  });
}
