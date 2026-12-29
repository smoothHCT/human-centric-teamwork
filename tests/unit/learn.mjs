import assert from 'node:assert/strict';
import {
  LEVELS, SCENES, TURNS, nextScene, scenePrompt, correct, summary, addCards, dueCards, review,
} from '../../chatbot/learn.js';

// ------------------------------------------------------------------ scenes

assert.deepEqual(LEVELS, ['A1', 'A2', 'B1']);
assert.equal(TURNS, 5);
assert.equal(new Set(SCENES.map((s) => s.id)).size, SCENES.length);
for (const level of LEVELS) assert.ok(SCENES.filter((s) => s.level === level).length >= 4);
for (const scene of SCENES) {
  for (const key of ['id', 'level', 'title', 'goal', 'role', 'opening', 'openingDe']) assert.ok(scene[key], `${scene.id} ${key}`);
  assert.ok(scene.phrases.length >= 3 && scene.phrases.length <= 4);
  for (const { en, de } of scene.phrases) assert.ok(en && de);
  assert.ok(scenePrompt(scene).length <= 600, `${scene.id}: ${scenePrompt(scene).length}`);
  assert.ok(scenePrompt(scene).includes(scene.role));
  assert.ok(scenePrompt(scene).includes(scene.level));
}

const a1 = SCENES.filter((s) => s.level === 'A1').map((s) => s.id);
assert.equal(nextScene([], 'A1').id, a1[0]);
assert.equal(nextScene([a1[0]], 'A1').id, a1[1]);
assert.equal(nextScene(a1, 'A1').id, a1[0]);
assert.equal(nextScene([...a1, a1[0]], 'A1').id, a1[1]);
assert.equal(nextScene(['hotel'], 'A1').id, a1[0]);
assert.equal(nextScene([], 'B1').level, 'B1');

// ------------------------------------------------------------------ mistakes

const WRONG = [
  ['I become a coffee', 'become', 'I get a coffee'],
  ['can i become a glass of water please', 'become', 'Can I get a glass of water'],
  ['I would like to become the bill.', 'become', 'I would like to get the bill'],
  ['I work at home since two years', 'live-since', 'I have worked at home for two years'],
  ['I work in IT since 2019', 'live-since', 'I have worked in IT since 2019'],
  ['I want order a pizza', 'want-to', 'I want to order'],
  ['I want to go to shopping', 'to-shopping', 'go shopping'],
  ['I live here since two years', 'live-since', 'I have lived here for two years'],
  ['i live in berlin since 2019', 'live-since', 'I have lived in berlin since 2019'],
  ['we work here since monday', 'live-since', 'We have worked here since Monday'],
  ['I am here since Monday.', 'am-since', 'I have been here since Monday'],
  ["I'm married since ten years", 'am-since', 'I have been married for ten years'],
  ['I am a teacher since three years', 'am-since', 'I have been a teacher for three years'],
  ['I learn English since two years', 'since-for', 'for two years'],
  ['since 3 weeks I have a cough', 'since-for', 'For 3 weeks'],
  ['my back hurts since a long time', 'since-for', 'for a long time'],
  ['How much is it cost', 'cost', 'How much does it cost'],
  ['how much cost this please', 'cost', 'How much does this cost'],
  ['How much does it costs?', 'cost', 'How much does it cost'],
  ['I am agree', 'agree', 'I agree'],
  ["Yes I'm agree with you", 'agree', 'I agree'],
  ['I am not agree', 'agree', "I don't agree"],
  ['are you agree', 'agree', 'Do you agree'],
  ['I am 25 years', 'age', 'I am 25 years old'],
  ['I have thirty years old', 'age', 'I am thirty years old'],
  ['can you make a photo of us', 'photo', 'take a photo'],
  ['we make a party on Saturday', 'party', 'have a party'],
  ['sorry I did a mistake', 'mistake', 'I made a mistake'],
  ['can we make a break', 'break', 'Can we take a break'],
  ['I have hunger', 'hunger', 'I am hungry'],
  ['I am born in Hamburg', 'born', 'I was born in'],
  ['I go to home now', 'to-home', 'go home'],
  ['tomorrow I go to shopping', 'to-shopping', 'go shopping'],
  ['can you borrow me a pen', 'borrow', 'Can you lend me'],
  ['can you explain me the way', 'explain', 'Can you explain to me the'],
  ['could you explain me that please', 'explain', 'Could you explain that to me'],
  ['it depends of the weather', 'depend-of', 'depends on the'],
  ['I need some informations', 'uncountable', 'some information'],
  ['I have an information about the train', 'uncountable', 'some information'],
  ['many advices', 'uncountable', 'A lot of advice'],
  ['I am teacher', 'job-article', 'I am a teacher'],
  ['I work as engineer in Bonn', 'job-article', 'work as an engineer'],
  ['that is more better', 'more-better', 'is better'],
  ['he have a dog', 'third-person', 'He has'],
  ['My sister live in London', 'third-person', 'My sister lives'],
  ['no she go to school', 'third-person', 'she goes'],
  ['I can to swim', 'modal-to', 'I can swim'],
  ['can I to pay', 'modal-to', 'Can I pay'],
  ['I want go home', 'want-to', 'I want to go'],
  ["I'd like pay by card", 'want-to', "I'd like to pay"],
  ['I have seen him yesterday', 'past-time', 'I saw him yesterday'],
  ['we have watched the match last night', 'past-time', 'We watched the match last night'],
  ['my handy is broken', 'handy', 'My phone'],
  ['what is your handy number', 'handy', 'your phone'],
];
for (const [text, id, right] of WRONG) {
  for (const said of [text, text.toUpperCase()]) {
    const found = correct(said);
    assert.equal(found?.id, id, said);
    if (said === text) assert.equal(found.right, right, said);
    assert.ok(said.replace(/[‘’]/g, "'").includes(found.wrong), said);
    assert.ok(found.why.length > 10);
  }
}
assert.equal(correct('I’m agree').right, 'I agree');

const RIGHT = [
  'I want to become a doctor', 'I want to become a coffee farmer', 'I would like to become a wine and cheese expert',
  'I want to become a ticket inspector', 'I become nervous when I speak', 'can I become a member',
  'I want to become the best', 'It will become a problem', 'I want to become a water engineer',
  'since two days ago I feel sick', 'I have lived here for two years', 'I have lived here since 2019',
  'I have been here since Monday', "I've been ill since last week", 'since two weeks is a long time we can wait',
  'since one day we will all be old we should travel', 'since some days I work late I need a quick dinner',
  'since Monday is a holiday I am free', 'I am here since Monday is my day off', 'since I live here I am happy',
  'I live here since I got married', 'it is two years since I moved', 'ever since that day',
  'How much is it', 'How much does it cost', 'how much is this cost estimate', 'how much is it costing you',
  'how much did that cost', 'how much cost that company a year ago was huge', 'how much do they cost',
  'I agree', 'I am agreeing with you', 'I am agreeable', 'do you agree', 'we are in agreement',
  'I am 25', 'I am 25 years old', 'I have 25 years of experience', 'I have twenty years to pay it back',
  'I am two years older than my brother', 'I have been married for 20 years', 'I have 5 years old twins',
  'can you take a photo', 'we make a photo album every year', 'it would make a great photo', 'these colours make photos look warm',
  'we make a party of five', 'we had a party', 'I want to make a party hat', 'I made a mistake', 'how did a mistake like this happen',
  'what did you do', 'we should take a break', 'we have to make a break for it', 'can we do a break dance class',
  'I have hunger pains', 'I am born again', 'I was born in Hamburg',
  'I want to go home', 'when it comes to home, I am picky', 'when it comes to home improvement I am useless',
  'I go to Home Depot', 'go to home screen', 'click to go to home page',
  'I am going to the shopping centre', 'I am going to shopping centres a lot', 'when it comes to shopping I am slow', 'I go shopping',
  'I am going to swimming lessons', 'can I borrow your pen', 'can you lend me a pen',
  'can you explain that to me', 'let me explain', 'can you explain to me how it works', 'please explain me to your parents',
  'it depends of course', 'it depends on the weather', 'I need some information', 'where is the information desk',
  'is there an information office here', 'she advises us', 'an information sign would help',
  'I am a teacher', 'I am student council president', 'I am doctor Brown', "I'm nurse Kelly", 'I work as a nurse',
  'I am Baker', 'we are teachers', 'I work as teacher trainer',
  'that is much better', 'there are more older people now', 'there are more cheaper options online', 'I should practise more, better late than never',
  'does he have a dog', 'did you and he have fun', 'I think he has to go', 'will she live in London', 'can my friend work at home',
  'my friend and I live in Bonn', 'does my sister live in London', 'let my boss go to lunch', 'she has a dog',
  'I do what I can to help', 'we will do all we can to help', 'do what you must to survive', 'I can, to a degree',
  'I can swim', 'I want to go', "I'd like a coffee", 'do what I want go where I like', 'I need order in my life',
  'I want pay to be fair', 'I would like to pay', 'I need to order',
  'I saw him yesterday', 'I have seen him before', 'I have been thinking about what happened yesterday', 'I have seen it since yesterday',
  'I should have called him yesterday', 'I have seen the news from last week', 'I have done nothing since last week',
  'I have met the man from yesterday', 'have you seen it', 'I have watched it twice since last night',
  'this will come in handy', 'my handy little guide book', 'your handy work is great', 'it is handy',
  'I like you', 'the same as you', 'Where is the next train', 'I am boring sometimes', 'I am waiting since you asked me to',
  'most of my money goes to shopping', 'the money is going to shopping', 'my friend have a nice day', 'my son have a good trip',
  'can you explain me to them', 'I work at home since I have a child', 'we need order in the house', 'I want to go to bed',
  'yes please', 'no thanks', 'can I have a coffee please and how much is it', '',
  'Ich möchte einen Kaffee', 'ich bin seit zwei Jahren hier', 'mein Handy ist kaputt',
];
for (const text of RIGHT) assert.equal(correct(text), null, text);
for (const scene of SCENES) {
  for (const text of [scene.opening, ...scene.phrases.map((p) => p.en)]) {
    assert.equal(correct(text), null, text);
    assert.equal(correct(text.toLowerCase().replace(/[.,?!]/g, '')), null, text);
  }
}

// ------------------------------------------------------------------ afterwards

const cafe = SCENES.find((s) => s.id === 'cafe');
let end = summary(cafe, ['hi', 'can i have a coffee please', 'how much is it cost', 'thanks', 'bye']);
assert.ok(end.good.includes('Can I have a coffee, please?'));
assert.equal(end.tip.id, 'cost');
assert.deepEqual(end.cards.map((c) => c.en), ['How much does it cost?', 'Do you have cake?']);
end = summary(cafe, ['hi', 'tea please', 'yes', 'ich weiß nicht', 'bye']);
assert.ok(end.good.includes('3-mal'), end.good); // ("yes" alone is only a nod)
assert.equal(end.tip, null);
assert.equal(end.cards.length, 2);
assert.ok(summary(cafe, ['hello']).good.includes('Anfang'));
assert.ok(summary(cafe, []).good.includes('angesehen'));
assert.ok(summary(SCENES.find((s) => s.id === 'hotel'), ["my name's Kim", 'My name is Kim']).good.includes('My name is …'));
assert.ok(summary(SCENES.find((s) => s.id === 'clothes'), ["I'm looking for a jumper"]).good.includes('looking'));
// Every rule has a card, and its sentence passes the check itself.
for (const [text, id] of WRONG) {
  const card = summary(cafe, [text]).cards[0];
  assert.ok(card.de && card.en, id);
  assert.equal(correct(card.en), null, card.en);
}

const day = (d, h = 12) => new Date(2026, 11, d, h);
const found = [{ de: 'eins', en: 'One.' }, { de: 'zwei', en: 'two' }, { de: 'eins', en: 'one' }];
let cards = addCards([], found, day(31, 23));
assert.deepEqual(cards, [{ de: 'eins', en: 'One.', step: 0, due: '2027-01-01' }, { de: 'zwei', en: 'two', step: 0, due: '2027-01-01' }]);
assert.equal(addCards(cards, found, day(31)).length, 2);
const many = addCards(cards, Array.from({ length: 70 }, (_, i) => ({ de: `${i}`, en: `card ${i}` })), day(1));
assert.equal(many.length, 60);
assert.equal(many.at(-1).en, 'card 69');
assert.equal(dueCards(many, day(1)).length, 0);
assert.equal(dueCards(many, day(2)).length, 5);
const mixed = [{ en: 'b', due: '2026-12-03' }, { en: 'a', due: '2026-12-01' }, { en: 'c', due: '2026-12-09' }];
assert.deepEqual(dueCards(mixed, day(5)).map((c) => c.en), ['a', 'b']);

cards = addCards([], [{ de: 'eins', en: 'one' }], day(1));
const before = JSON.stringify(cards);
assert.equal(review(cards, cards[0], true, day(2))[0].due, '2026-12-05');
assert.equal(JSON.stringify(cards), before);
for (const due of ['2026-12-05', '2026-12-09', '2026-12-16', '2027-01-01']) {
  cards = review(cards, cards[0], true, day(2));
  assert.equal(cards[0].due, due);
}
assert.deepEqual(review(cards, cards[0], false, day(2))[0], { de: 'eins', en: 'one', step: 0, due: '2026-12-03' });
assert.deepEqual(review(cards, cards[0], true, day(2)), []);

assert.equal(correct('yes I am doctor'), null);
assert.equal(correct('no I am waiter'), null);
assert.equal(correct('I am doctor')?.right, 'I am a doctor');
console.log(`learn: ${SCENES.length} scenes, ${WRONG.length} mistakes corrected, ${RIGHT.length} right sentences left alone – ok`);
