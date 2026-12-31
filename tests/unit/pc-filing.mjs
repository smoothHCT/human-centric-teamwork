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

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
