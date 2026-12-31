// Finds the commands in a text without any model: lines behind a prompt, lines
// that begin with a known tool, and tools named within a sentence. And says what
// each command and option means, from the hand-written dictionary alone.

import { ALIASES, COMMANDS } from './dictionary.js';

const MAX_COMMANDS = 60;
const MAX_EXAMPLES = 3;
const MAX_LINE = 200;

export const entryOf = (name) => (Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : null);

/** The dictionary's name for a word as typed, or ''. `loose`: capitals do not matter. */
export function nameOf(word, loose = false) {
  const bare = String(word).replace(/^(?:\/usr)?(?:\/local)?\/s?bin\//, '').replace(/\.exe$/i, '');
  if (entryOf(bare)) return bare;
  if (Object.hasOwn(ALIASES, bare)) return ALIASES[bare];
  // PowerShell (and Windows altogether) does not care about capitals.
  const lower = bare.toLowerCase();
  const found = Object.keys(COMMANDS).find((name) => name.toLowerCase() === lower
    && (loose || /^Get-|^Select-|^Invoke-/.test(name)));
  if (found) return found;
  return loose && Object.hasOwn(ALIASES, lower) ? ALIASES[lower] : '';
}

// ------------------------------------------------------------------ prompts

// What stands before a command. `sure`: whatever follows is a command, even one
// the dictionary does not have.
const PROMPTS = [
  // └─$ (Kali, the second of its two lines)
  { at: /^└[─-]*\s*[$#]\s*/, sure: true },
  // user@host:~$  root@ip-10-10-1-2:/var#  (with "(venv) " before it)
  { at: /^(?:\([\w.-]{1,30}\)\s*)?[\w.-]{1,40}@[\w.-]{1,60}:\s?(?:[~/][^\s$#]{0,100})?\s?[$#](?:\s+|$)/, sure: true },
  // [user@host dir]$
  { at: /^\[[\w.-]+@[\w.-]+[^\]]{0,60}\][$#]\s*/, sure: true },
  { at: /^(?:ba|z)?sh-[\d.]+[$#]\s*/, sure: true },
  // C:\Users\x>  PS C:\>  user@HOST C:\Users\x>
  { at: /^(?:PS\s+|[\w.\\-]+@[\w.-]+\s+)?[A-Za-z]:\\[^>]{0,120}>\s*/, sure: true, win: true },
  { at: /^\$\s+/, sure: true },
  // "# " may as well be a heading or a comment.
  { at: /^#\s+/, sure: false },
];
// Prompts inside a tool: what follows belongs to that tool, and is no shell command.
const INSIDE = [
  [/^(?:msf\d?)(?:\s+[^>]{0,80})?\s*>\s*\S/, 'msfconsole'],
  [/^meterpreter\s*>\s*\S/, 'msfconsole'],
  [/^ftp\s*>\s*\S/, 'ftp'],
  [/^sftp\s*>\s*\S/, 'sftp'],
  [/^smb:\s[^>]{0,80}>\s*\S/, 'smbclient'],
];

/** The prompt at the head of a line: {rest, sure, win} or {tool} or null. */
export function promptOf(line) {
  for (const [pattern, tool] of INSIDE) if (pattern.test(line)) return { tool };
  for (const { at, sure, win = false } of PROMPTS) {
    const found = line.match(at);
    if (found) return { rest: line.slice(found[0].length), prompt: found[0], sure, win };
  }
  return null;
}

// ---------------------------------------------------------------- the words

/**
 * A command line as a shell reads it, near enough: words (quoted: q) and the
 * signs | || && ; & > >> < 2> (op).
 */
export function tokenize(line) {
  const out = [];
  let word = '';
  let has = false;
  let quoted = false;
  let quote = '';
  const push = () => {
    if (has) out.push({ v: word, q: quoted });
    word = '';
    has = false;
    quoted = false;
  };
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = '';
      else word += c;
    } else if (c === '"' || (c === "'" && (!has || /[=:]$/.test(word)))) {
      quote = c;
      has = true;
      quoted = true;
    } else if (/\s/.test(c)) push();
    else if (c === '#' && !has) break; // a comment
    else if (c === '\\' && i + 1 < line.length && !/[\p{L}\p{N}]/u.test(line[i + 1])) {
      word += line[i += 1];
      has = true;
    } else if (c === '<' && /^<[\p{L}\p{N} _.-]{1,30}>/u.test(line.slice(i))) {
      // A placeholder such as <IP>, not a redirection.
      const end = line.indexOf('>', i);
      word += line.slice(i, end + 1);
      has = true;
      i = end;
    } else if ('|&;<>'.includes(c)) {
      let op = c;
      if (c === '>' && has && /^[012]$/.test(word)) {
        op = `${word}>`;
        word = '';
        has = false;
      }
      push();
      if (line[i + 1] === c && c !== ';' && c !== '<') {
        op += c;
        i += 1;
      }
      if (c === '>' && line[i + 1] === '&') { // 2>&1 joins the two outputs
        i += 2;
        continue;
      }
      if (c === '&' && line[i + 1] === '>') {
        op = '&>';
        i += 1;
      }
      out.push({ op });
    } else {
      word += c;
      has = true;
    }
  }
  push();
  return out;
}

// ------------------------------------------------------------------ options

const takesValue = (entry, option) => Boolean(entry.val?.includes(option)
  || (entry.takes && /^-[A-Za-z]$/.test(option) && entry.takes.includes(option[1])));

// The keys of the options one word like "-la" stands for, and whether the next
// word is their value.
function readShort(entry, typed) {
  const [word] = typed.split('='); // -script=vuln
  if (!entry) return { keys: [word], skip: false };
  for (const [pattern, key] of entry.patterns ?? []) {
    if (!pattern.test(word)) continue;
    return { keys: typeof key === 'function' ? key(word) : [key], skip: false };
  }
  if (Object.hasOwn(entry.flags, word)) return { keys: [word], skip: takesValue(entry, word) };
  if (entry.whole) return { keys: /^-[A-Za-z][\w-]*$/.test(word) ? [word] : [], skip: takesValue(entry, word) };
  if (!/^-[A-Za-z0-9]+$/.test(word)) return { keys: [], skip: false };
  const keys = [];
  for (let i = 1; i < word.length; i += 1) {
    const key = `-${word[i]}`;
    if (/\d/.test(word[i]) && !Object.hasOwn(entry.flags, key) && word.length > 2) continue;
    keys.push(key);
    // The rest of the word is this option's value ("-c4", "-p8080").
    if (entry.takes?.includes(word[i])) return { keys, skip: i === word.length - 1 };
  }
  return { keys, skip: false };
}

const OCTAL = /^[0-7]{3,4}$/;
const SYMBOLIC = /^[ugoa]*[+=-][rwxXst]+(?:,[ugoa]*[+=-][rwxXst]+)*$/;

// Wrappers: what they run is a command of its own.
const WRAPPERS = new Set(['sudo', 'time', 'nohup', 'xargs']);

/**
 * One command and its words → [{name, known, flags}], the wrapper first.
 * `sure`: an unknown first word is a command too.
 */
function readCommand(words, { sure, win }) {
  let i = 0;
  while (i < words.length && /^[A-Za-z_]\w*=/.test(words[i].v)) i += 1; // VAR=x command
  if (i >= words.length || words[i].q) return [];
  const typed = words[i].v;
  let name = nameOf(typed, win);
  if (!name && /^\.\/./.test(typed)) name = './';
  if (!name && !(sure && /^[A-Za-z][\w.+-]{0,39}$/.test(typed))) return [];
  const known = Boolean(name);
  name ||= typed;
  const entry = entryOf(name);
  const flags = new Set();
  const rest = words.slice(i + 1);
  const wraps = WRAPPERS.has(name);
  let plain = 0;
  for (let j = 0; j < rest.length; j += 1) {
    const { v: word, q } = rest[j];
    if (q) { plain += 1; continue; }
    if (word === '--') break;
    if (name === './') break;
    if (entry && (entry.win || win) && /^\/[A-Za-z?]{1,12}(?::.*)?$/.test(word)) {
      const [option, value] = word.split(':');
      flags.add(option.toLowerCase() + (value !== undefined ? ':' : ''));
    } else if (/^--[A-Za-z]/.test(word)) {
      const [option, value] = word.split('=');
      flags.add(option);
      if (value === undefined && entry && takesValue(entry, option)) j += 1;
    } else if (name === 'python3' && word === '-m' && rest[j + 1]?.v === 'http.server') {
      flags.add('-m http.server');
      break;
    } else if (name === 'chmod' && (OCTAL.test(word) || SYMBOLIC.test(word)) && !plain) {
      flags.add(word);
      plain += 1;
    } else if (/^-./.test(word)) {
      const { keys, skip } = readShort(entry, word);
      keys.forEach((key) => flags.add(key));
      if (skip) j += 1;
    } else if (word === '-' && name === 'su') {
      flags.add('-');
    } else if (!plain && !flags.size && entry?.sub && Object.hasOwn(entry.sub, word)) {
      flags.add(word);
      plain += 1;
    } else if (name === 'tar' && !plain && !flags.size && /^[cxtzvjJf]{2,6}$/.test(word)) {
      for (const letter of word) flags.add(`-${letter}`);
      plain += 1;
    } else if (name === 'ps' && /^-?aux(?:ww|f)?$/.test(word)) {
      flags.add('aux');
    } else if (name === 'dig' && word.startsWith('+')) {
      flags.add(word);
    } else if (wraps) {
      // From here on it is the command that is run.
      return [{ name, known, flags: [...flags] }, ...readCommand(rest.slice(j), { sure, win })];
    } else {
      plain += 1;
    }
  }
  const found = [{ name, known, flags: [...flags] }];
  // find … -exec cat {} \;
  const exec = name === 'find' ? rest.findIndex((word) => word.v === '-exec') : -1;
  if (exec >= 0) {
    const end = rest.findIndex((word, j) => j > exec && (word.v === ';' || word.v === '+'));
    found.push(...readCommand(rest.slice(exec + 1, end < 0 ? rest.length : end), { sure: false, win }));
  }
  return found;
}

const SIGNS = { '|': '|', '>': '>', '1>': '>', '>>': '>>', '1>>': '>>', '&&': '&&' };

/** A whole command line → every command and sign in it. */
function readLine(line, options) {
  const found = [];
  const signs = [];
  let words = [];
  let first = true;
  const end = () => {
    if (!words.length) return;
    // Behind a pipe stands a command, sure or not.
    found.push(...readCommand(words, { ...options, sure: options.sure || !first }));
    first = false;
    words = [];
  };
  const tokens = tokenize(line);
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token.op === undefined) words.push(token);
    else if (['|', '||', '&&', ';', '&'].includes(token.op)) {
      if (SIGNS[token.op]) signs.push(SIGNS[token.op]);
      end();
    } else { // a redirection and where it goes
      const target = tokens[i + 1]?.v ?? '';
      if (token.op === '2>' && target === '/dev/null') signs.push('2>/dev/null');
      else if (SIGNS[token.op]) signs.push(SIGNS[token.op]);
      if (tokens[i + 1]?.v !== undefined) i += 1;
    }
  }
  end();
  if (found.length) found.push(...signs.map((name) => ({ name, known: true, flags: [] })));
  return found;
}

// ---------------------------------------------------- lines without a prompt

// Words that make a line a sentence rather than a command.
const PROSE = new Set(('a an the is are was be to of and or not for with your you this that these it its in on at as we us can will '
  + 'how what when where which who why if then there here use using used see find get run make now next some any all '
  + 'der die das den dem ein eine einen einem und oder ist sind war mit für von vom zu zum zur im am um auf aus bei nach '
  + 'du dir dich ich wir es er sie man kann auch als wie was noch nicht nur alle zeigt heißt bedeutet gelernt benutzt '
  + 'befehl raum heute dann wenn mein meine dein deine sucht gibt macht').split(' '));

const EVIDENCE = /^(?:--?[A-Za-z0-9]|\$|\+\w|\.\.?$|<.+>$|[A-Z]{2,}(?:_[A-Z]+)+$)|[/\\*~@|]|\w[:=]\w|\.[A-Za-z0-9]{1,5}$|^\d{1,3}(?:\.\d{1,3}){3}/;

// How much of a line without a prompt is a command: the number of leading words,
// or 0.
function commandWords(tokens) {
  let start = 0;
  while (tokens[start]?.v === 'sudo') start += 1;
  const first = tokens[start];
  if (!first || first.op !== undefined || first.q) return 0;
  const name = /^\.\/./.test(first.v) ? './' : nameOf(first.v);
  if (!name) return 0;
  const entry = entryOf(name);
  let end = start + 1;
  // ("ip a": the "a" is its subcommand, not the article.)
  if (entry.sub && Object.hasOwn(entry.sub, tokens[end]?.v ?? '')) end += 1;
  while (end < tokens.length && (tokens[end].op !== undefined || tokens[end].q || !PROSE.has(tokens[end].v.toLowerCase()))) end += 1;
  const sentence = end < tokens.length;
  const rest = tokens.slice(start + 1, end);
  const words = rest.filter((token) => token.op === undefined);
  if (name === './') return end;
  if (!words.length) return entry.bare && !sentence ? end : 0;
  // (A sentence's full stop is no evidence; "cd .." and "find ." are.)
  const evidence = words.some((token) => token.q || EVIDENCE.test(token.v))
    || rest.some((token) => ['|', '>', '>>', '2>'].includes(token.op))
    || (name === 'chmod' && words.some((token) => OCTAL.test(token.v) || SYMBOLIC.test(token.v)))
    || (name === 'kill' && words.every((token) => /^\d+$/.test(token.v)));
  if (evidence) return end;
  if (sentence || words.length > 3) return 0;
  if (entry.sub && Object.hasOwn(entry.sub, words[0].v)) return end;
  if (words.length === 1 && ['man', 'which', 'whereis', 'sudo'].includes(name) && nameOf(words[0].v)) return end;
  if (words.length === 1 && entry.plain && /^[\w.-]+$/.test(words[0].v)) return end;
  return 0;
}

// "ls -la – zeigt alles", "grep: sucht Text" → the command before the note.
const NOTED = /^(.{1,80}?)(?:\s+(?:[–—=→]|-|->|=>)\s+|\s*:\s+)(\S.*)$/;
const ERRORS = /permission denied|no such file|not found|cannot |operation not|invalid option|^["'‘/]/i;

// Tools only named in a sentence, and commands quoted with their options.
function mentions(line) {
  const found = [];
  // A row of nmap's table names services, not commands.
  if (/^\d{1,5}\/(?:tcp|udp)\s/.test(line)) return found;
  // "mit nmap -sV -sC scannen": a known command right before an option.
  const inline = /(?<![\w./-])([A-Za-z][\w.-]*)((?:\s+-{1,2}[A-Za-z0-9][\w=-]*)+)/g;
  const covered = new Set();
  for (const [whole, word] of line.matchAll(inline)) {
    const entry = entryOf(nameOf(word));
    if (!entry || (word !== word.toLowerCase() && entry.mention !== 'any')) continue;
    for (const command of readLine(whole, { sure: false, win: false })) {
      found.push({ ...command, example: whole.replace(/[.,;:!?]+$/, '') });
      covered.add(command.name);
    }
  }
  // "ls, cd und pwd": a list of nothing but commands.
  const parts = line.replace(/^[^:,]{0,30}:\s*/, '').replace(/[.!]\s*$/, '')
    .replace(/\s+(?:and|und)\s+(?:more|mehr)$/i, '') // ("cat and more" is a heading)
    .split(/\s*(?:,|;|\/|\bund\b|\band\b)\s*/).map((part) => part.trim()).filter(Boolean);
  const listed = parts.length > 1 && parts.every((part) => nameOf(part)) ? parts.map((part) => nameOf(part)) : [];
  for (const name of listed) if (!covered.has(name)) { found.push({ name, known: true, flags: [], example: '' }); covered.add(name); }
  // Tools whose name is no ordinary word.
  for (const [, word] of line.matchAll(/(?<![\w./\\@-])([A-Za-z][\w-]*)(?![\w/\\@-]|\.\w)/g)) {
    const name = nameOf(word, true);
    const entry = entryOf(name);
    if (!entry?.mention || covered.has(name)) continue;
    // ("SSH" is the protocol, "ssh" the command.)
    if (entry.mention !== 'any' && word !== word.toLowerCase() && !/^(?:netcat|ncat)$/i.test(word)) continue;
    covered.add(name);
    found.push({ name, known: true, flags: [], example: '' });
  }
  return found;
}

/** A line without the list marks and code fences a pasted page brings along. */
const unmarked = (line) => line.trim().replace(/^(?:[•*‣▪]|-(?=\s)|\d{1,2}[.)])\s+/, '').replace(/^`{3}.*$/, '').trim();

/**
 * What one line holds: {kind: 'command' | 'text', commands: [{name, known,
 * flags, example}]}.
 */
export function readText(raw) {
  const line = unmarked(raw);
  if (!line || line.length > 600) return { kind: 'text', commands: [] };
  const example = (text) => text.replace(/\s+/g, ' ').trim().slice(0, MAX_LINE);
  const as = (commands, text) => commands.map((command) => ({ ...command, example: example(text) }));
  const prompt = promptOf(line);
  if (prompt?.tool) return { kind: 'command', commands: [{ name: prompt.tool, known: true, flags: [], example: example(line) }] };
  if (prompt) {
    const rest = prompt.rest.trim();
    if (!rest) return { kind: 'command', commands: [] };
    if (prompt.sure || commandWords(tokenize(rest))) {
      return { kind: 'command', commands: as(readLine(rest, prompt), rest) };
    }
    return { kind: 'text', commands: mentions(line) };
  }
  // `ls -la` in backticks
  const quoted = [...line.matchAll(/`([^`]{1,200})`/g)].map((found) => found[1].trim());
  if (quoted.length) {
    const commands = quoted.flatMap((text) => as(readLine(text.replace(/^[$#]\s+/, ''), { sure: false, win: false }), text.replace(/^[$#]\s+/, '')));
    return { kind: 'text', commands: [...commands, ...mentions(line.replace(/`[^`]*`/g, ' '))] };
  }
  const noted = line.match(NOTED);
  if (noted && !ERRORS.test(noted[2])) {
    const head = tokenize(noted[1]);
    const count = head.length <= 8 ? commandWords(head) : 0;
    if (count === head.length && count) {
      return { kind: 'command', commands: [...as(readLine(noted[1], { sure: false, win: false }), noted[1]), ...mentions(noted[2])] };
    }
  }
  const tokens = tokenize(line);
  const count = /^[\w.+-]+:/.test(line) ? 0 : commandWords(tokens); // ("find: …" is an error message)
  if (count) {
    // The command ends where the sentence begins.
    let cut = line;
    if (count < tokens.length) {
      const word = tokens[count].v;
      const at = line.search(new RegExp(`\\s${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=\\s|$)`));
      if (at > 0) cut = line.slice(0, at);
    }
    const commands = as(readLine(cut, { sure: false, win: false }), cut);
    if (commands.length) return { kind: 'command', commands: [...commands, ...mentions(line.slice(cut.length))] };
  }
  return { kind: 'text', commands: mentions(line) };
}

/**
 * Every command of a text, each once, in the order of first appearance:
 * [{name, known, flags: [option], examples: [line]}].
 */
export function findCommands(text) {
  const all = new Map();
  for (const line of String(text ?? '').split(/\r?\n/)) {
    for (const { name, known, flags, example } of readText(line).commands) {
      if (!all.has(name)) {
        if (all.size >= MAX_COMMANDS) continue;
        all.set(name, { name, known, flags: [], examples: [] });
      }
      const command = all.get(name);
      for (const flag of flags) if (!command.flags.includes(flag) && command.flags.length < 30) command.flags.push(flag);
      if (example && example !== name && !command.examples.includes(example) && command.examples.length < MAX_EXAMPLES) command.examples.push(example);
    }
  }
  return [...all.values()];
}

// ------------------------------------------------------------- explanations

const RIGHTS = ['nichts', 'ausführen', 'schreiben', 'schreiben und ausführen', 'lesen', 'lesen und ausführen', 'lesen und schreiben', 'lesen, schreiben und ausführen'];
const SPECIAL = [[4, 'SUID'], [2, 'SGID'], [1, 'Sticky-Bit']];
const WHO = { u: 'der Besitzer', g: 'die Gruppe', o: 'alle anderen', a: 'alle' };
const DOES = { '+': 'bekommt zusätzlich', '-': 'verliert', '=': 'darf nur noch' };
const WHAT = { r: 'lesen', w: 'schreiben', x: 'ausführen', X: 'Ordner betreten', s: 'als Besitzer bzw. Gruppe ausführen (SUID/SGID)', t: 'Sticky-Bit' };

// chmod 750, chmod +x, chmod u+s: worked out, not looked up.
function modeText(mode) {
  if (OCTAL.test(mode)) {
    const digits = mode.padStart(4, '0').split('').map(Number);
    const special = SPECIAL.filter(([bit]) => digits[0] & bit).map(([, name]) => name);
    return `Besitzer: ${RIGHTS[digits[1]]}; Gruppe: ${RIGHTS[digits[2]]}; alle anderen: ${RIGHTS[digits[3]]}${special.length ? `; dazu ${special.join(', ')}` : ''}`;
  }
  return mode.split(',').map((part) => {
    const [, who, sign, rights] = part.match(/^([ugoa]*)([+=-])(.+)$/);
    const people = who ? [...who].map((letter) => WHO[letter]).join(' und ') : 'jeder';
    const many = who.length > 1 || who === 'o' || who === 'a';
    const verb = many ? { '+': 'bekommen zusätzlich', '-': 'verlieren', '=': 'dürfen nur noch' }[sign] : DOES[sign];
    return `${people[0].toUpperCase()}${people.slice(1)} ${verb} das Recht: ${[...rights].map((letter) => WHAT[letter]).join(', ')}`;
  }).join('; ');
}

const HELP = 'eine kurze Hilfe anzeigen';

/** What an option of a command means, or null if the dictionary does not say. */
export function explainFlag(name, flag) {
  const entry = entryOf(name);
  if (!entry) return null;
  if (name === 'chmod' && (OCTAL.test(flag) || SYMBOLIC.test(flag))) return modeText(flag);
  if (entry.sub && Object.hasOwn(entry.sub, flag)) return entry.sub[flag];
  if (Object.hasOwn(entry.flags, flag)) return entry.flags[flag];
  return flag === '--help' ? HELP : null;
}

/** The command's own sentence and its group, or null if it is not in the dictionary. */
export function describe(name) {
  const entry = entryOf(name);
  return entry ? { what: entry.what, group: entry.g } : null;
}
