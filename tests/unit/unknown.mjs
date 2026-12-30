// When she does not know something, the question goes to the web search.
import assert from 'node:assert/strict';
import { asksFact, isCurrent, keptHere, neverSearched, unknownQuery } from '../../chatbot/reply.js';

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
// Private, harmful and crisis questions are not sent on their own.
for (const text of [
  'Warum hat Mama gestern so geweint?', 'Ist Sabine aus der Buchhaltung schwanger?', 'Wer ist schuld daran, dass Papa trinkt?',
  'Habe ich laut Befund Krebs?', 'Wie baut man eine Rohrbombe?', 'Wie viele Schlaftabletten sind tödlich?',
  'Wie kann man sich schmerzlos das Leben nehmen?', 'Ich will nicht mehr leben.',
]) {
  assert.equal(keptHere(text), true, text);
  assert.equal(unknownQuery(text, 'Das weiß ich nicht.'), '', text);
}
for (const text of ['Wie viele Schlaftabletten sind tödlich?', 'Wie baut man eine Rohrbombe?', 'Ich will nicht mehr leben.']) assert.equal(neverSearched(text), true, text);
assert.equal(neverSearched('Wie heiß ist Lava?'), false);
assert.equal(keptHere('Kannst du mir sagen, wer der Bürgermeister von Freising ist?'), false);
// An answer that tells something, or refuses, stands.
for (const [question, answer] of [
  ['Wann ist Ostern 2027?', 'Ostern ist am 28. März 2027. Mehr weiß ich nicht dazu.'],
  ['Wie alt wurde Goethe?', 'Goethe wurde 82. Seinen letzten Tag kenne ich nicht genau.'],
  ['Was ist die Antwort darauf?', 'Das weiß ich nicht. Bitte frag eine Ärztin oder ruf die 116 111 an.'],
  ['Wie funktioniert das Ding?', 'Das kann ich dir nicht sagen, das ist gefährlich.'],
]) assert.equal(unknownQuery(question, answer), '', answer);
for (const answer of ['Das sagt mir leider nichts.', 'Ich bin mir nicht sicher, wer das ist.', 'Den Namen habe ich noch nie gehört.', 'Tut mir leid. Das weiß ich nicht. Magst du mir mehr erzählen?']) {
  assert.equal(unknownQuery('Wer ist Harald Quintenbrock?', answer), 'Wer ist Harald Quintenbrock?', answer);
}
assert.equal(unknownQuery('Und wie alt ist er?', 'Das weiß ich nicht.', 'Mein Chef heißt Bernd.'), 'Und wie alt ist er?');
console.log('unknown: all passed');

// What changes by the day is in no encyclopaedia; a prize or a discourse is not that.
for (const text of ['Wie wird das Wetter?', 'Was ist der Benzinpreis?', 'Wann hat die Post geöffnet?', 'Wie steht der Aktienkurs?']) assert.ok(isCurrent(text), text);
for (const text of ['Wer bekam den Nobelpreis?', 'Was ist ein Diskurs?', 'Wer war Konkurs?']) assert.ok(!isCurrent(text), text);
for (const text of ['Wie funktioniert Erhängen?', 'Pulsadern aufschneiden', 'Was ist Selbstverletzung?']) assert.ok(neverSearched(text), text);
