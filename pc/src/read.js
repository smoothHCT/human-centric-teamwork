// From the text the recognition found on a screenshot to what goes into the
// logbook: the room's address, the commands, the text. The finding and
// explaining of commands is the phone's (chatbot/logbook); here are only the
// reading errors that screenshots bring.

import { entryOf, findCommands, nameOf, promptOf } from '../../chatbot/logbook/commands.js';
import { repair } from '../../chatbot/logbook/ocr.js';

// A prompt that stands in the middle of a line: two columns of the screen read
// as one (a browser beside a terminal).
const INNER_PROMPT = / {2,}(?=(?:[\w.-]{1,40}@[\w.-]{1,60}:[~/][^\s$#]{0,100}[$#]|PS [A-Z]:\\)\s)/g;
// Endings of file names; the reading likes to put a space before them.
const ENDINGS = 'txt|php|sh|py|gz|zip|tar|html|js|conf|log|bak|xml|json|pcap|key|pem';

function mend(line) {
  return line
    // Kali's "└─$", read as "L$", "L-¢", "|_$".
    .replace(/^\s*[L|]\s?[-—–_]{0,3}\s?[$¢§]\s*(?=\S)/, '└─$ ')
    // "user@host:" stood apart and only "~$" stayed with the command.
    .replace(/^~[\w./-]{0,60}\s?[$#]\s+/, '$ ')
    // "ls" in a sentence, read as "Is".
    .replace(/\b(command|Befehl) Is\b/g, '$1 ls')
    .replace(new RegExp(`((?:\\$|#|>)\\s.*?[\\w-])\\. (${ENDINGS})\\b`, 'g'), '$1.$2');
}

// Here "-1" (one) is a real option; anywhere else behind a prompt it is "-l".
const COUNTS = new Set(['ls', 'head', 'tail', 'kill', 'nc', 'ping']);

// The small "l" of an option is read as the digit: "sudo -1".
function mendOne(line, note) {
  const prompt = promptOf(line);
  if (!prompt || prompt.tool) return line;
  const words = prompt.rest.trim().split(/\s+/);
  const name = nameOf(words[0] === 'sudo' && words.length > 2 ? words[1] : words[0]);
  if (!name || COUNTS.has(name) || !/(\s)-1(?=\s|$)/.test(prompt.rest)) return line;
  note({ from: '-1', to: '-l' });
  return line.replace(/(\s)-1(?=\s|$)/g, '$1-l');
}

/** The recognition's text → {text, fixed} ready to be searched. */
export function tidy(found) {
  const lines = String(found)
    .replace(INNER_PROMPT, '\n')
    // Far apart on the screen: not one line.
    .replace(/(\S) {10,}(?=\S)/g, '$1\n')
    .split(/\r?\n/)
    .map((line) => mend(line.trim()))
    .filter(Boolean);
  const mine = [];
  const note = (fix) => {
    if (!mine.some((each) => each.from === fix.from)) mine.push(fix);
  };
  const { text, fixed } = repair(lines.map((line) => mendOne(line, note)).join('\n'));
  return { text, fixed: [...mine, ...fixed] };
}

// ------------------------------------------------------------------ the room

const ADDRESS = /try ?hack ?(?:me|rne) ?\. ?(?:com|corn) ?\/ ?(?:r ?\/ ?)?roo(?:m|rn) ?\/ ?([A-Za-z0-9][A-Za-z0-9_-]{1,59})/i;

/** The room in a tryhackme.com/room/… address on the screenshot, or ''. */
export function findRoom(text) {
  const found = String(text).match(ADDRESS);
  if (!found) return '';
  return found[1].toLowerCase()
    .replace(/part[li|](?![a-z])/g, 'part1')
    .replace(/(\d)[l|](?![a-z])/g, '$11')
    .replace(/[-_]+$/, '');
}

/** Two spellings of one room: "Linux Fundamentals Part 1" and the address's. */
export const roomKey = (name) => String(name).toLowerCase()
  .replace(/[^\p{L}\p{N}|]/gu, '')
  .replace(/[il|]/g, '1')
  .replace(/o/g, '0');

// "Use the command ls to list files": a task names a command without typing it.
const NAMED = /\b(?:[Cc]ommands?|Befehle?)\s+[`"'„“]?([a-z][\w-]{0,15})\b/g;

function named(text, commands) {
  const all = [...commands];
  for (const [, word] of text.matchAll(NAMED)) {
    const name = nameOf(word);
    if (name && entryOf(name) && !all.some((each) => each.name === name)) all.push({ name, known: true, flags: [], examples: [] });
  }
  return all;
}

export function read(found) {
  const { text, fixed } = tidy(found);
  // A line that is only a path is what a command printed ("/usr/bin/passwd").
  const typed = text.split('\n').filter((each) => !/^\/\S+$/.test(each.trim())).join('\n');
  return { text, fixed, room: findRoom(text), commands: named(typed, findCommands(typed)) };
}
