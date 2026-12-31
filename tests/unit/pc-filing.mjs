// Which screenshots the PC files into the room, and which it only remembers.
import { emptyBook, file } from '../../pc/src/book.js';

let failed = 0;
const filed = (text) => {
  const book = emptyBook();
  book.room = 'Search Skills';
  const { shot } = file(book, { found: { text, commands: [], room: '' }, hash: 'h', name: 'b.png', date: Date.now() });
  return shot.status === 'filed' ? shot.room : shot.status;
};
const same = (name, got, expected) => { if (got !== expected) { failed++; console.log('FAIL', name, '→', got, '≠', expected); } };

same('a task with its questions', filed('Shodan is a search engine for devices.\nAnswer the questions below'), 'Search Skills');
same('a task without them in sight', filed('Room progress: 20%\nTask 4 Vulnerability Databases (CVE)\nThe CVE programme is a dictionary.'), 'Search Skills');
same('another window', filed('Urlaubsfotos\nSommer am Meer, drei Bilder ausgewählt.'), 'nothing');
same('a to-do list with one "Task"', filed('Task 3: Müll rausbringen'), 'nothing');
same('a page that only names the site', filed('TryHackMe ist eine Lernseite.'), 'nothing');

{
  const { toMarkdown, entries } = await import(new URL('../../pc/src/book.js', import.meta.url));
  const book = emptyBook();
  book.room = 'defensivesecurityintro';
  file(book, { found: { room: '', text: 'Defensive Security Intro\n$ ping 10.10.1.5', commands: [{ name: 'ping' }] }, hash: 'n', name: 'n.png', date: 1_800_000_000_000 });
  const text = toMarkdown(book);
  same('the export names the room properly', /### Defensive Security Intro/.test(text), true);
  same('the stored name stays', entries(book)[0].room, 'defensivesecurityintro');
}

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
