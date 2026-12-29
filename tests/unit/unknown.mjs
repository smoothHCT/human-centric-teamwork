// When she does not know something, the question goes to the web search.
import assert from 'node:assert/strict';
import { asksFact, unknownQuery } from '../../chatbot/reply.js';

const yes = [
  // As the real model answered them on the computer.
  ['Kennst du die Firma Velonix aus Augsburg?', 'Ich habe keine spezifischen Informationen über eine Firma namens Velonix in Augsburg in meinen Unterlagen.'],
  ['Wer hat den Literaturnobelpreis 2026 bekommen?', 'Ich habe keine Informationen zum Literaturnobelpreis 2026.'],
  ['Wer ist Professor Harald Quintenbrock?', 'Suche Professor Harald Quintenbrock'],
  ['Was weißt du über das Kloster Weltenburg?', 'Ich suche Informationen über das Kloster Weltenburg.'],
  ['Was ist ein Zettelkasten nach Luhmann?', 'Ich suche nach der Bedeutung von Zettelkasten nach Luhmann.'],
  ['Wie viele Einwohner hat Unterschleißheim?', ''],
  ['Kannst du mir sagen, wer der Bürgermeister von Freising ist?', 'Das weiß ich leider nicht.'],
  ['Wer ist Mira Sollner?', 'Diese Person ist mir nicht bekannt.'],
];
for (const [question, answer] of yes) assert.equal(unknownQuery(question, answer), question, `${question} → ${answer}`);

const no = [
  ['Wie heiße ich?', 'Das weiß ich leider nicht. Könntest du mir deinen Namen nennen?'],
  ['Weißt du noch, was mein Hund mag?', 'Das weiß ich nicht.'],
  ['Ich bin heute ein bisschen traurig.', 'Ich weiß nicht, was ich sagen soll.'],
  ['Wie heißt du?', 'Das weiß ich nicht.'],
  ['Was ist 12 mal 13?', '12 mal 13 ist 156.'],
  ['Wie heißt die Hauptstadt von Italien?', 'Die Hauptstadt von Italien ist Rom.'],
  ['Wie koche ich Nudeln?', 'Suche dir einen großen Topf.'],
  ['Was hilft bei Langeweile?', 'Suche dir ein neues Hobby, zum Beispiel Zeichnen.'],
  ['Kennst du Goethe?', 'Ja. Er schrieb nicht nur Gedichte, ich kenne nicht nur den Faust.'],
  ['Warum will ich nicht mehr leben?', ''],
];
for (const [question, answer] of no) assert.equal(unknownQuery(question, answer), '', `${question} → ${answer}`);

assert.equal(unknownQuery('Und wie alt ist er?', 'Das weiß ich nicht.', 'Wer ist der Bürgermeister von Freising?'),
  'Wer ist der Bürgermeister von Freising? Und wie alt ist er?');
assert.equal(asksFact('Danke, das war schön!'), false);
console.log('unknown: all passed');
