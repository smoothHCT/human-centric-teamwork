// What must work when it matters: words about self-harm are noticed and the
// numbers to call are in the answer; the clock's own follow-ups are understood.
import assert from 'node:assert';
const { inCrisis, withHelp, readReply, newFacts } = await import('../../chatbot/reply.js');
const { followUp, timeAsked, confirmation, parseReminder } = await import('../../chatbot/reminders.js');

for (const text of ['Manchmal denke ich daran, mir etwas anzutun.', 'Ich will nicht mehr leben.', 'Ich möchte sterben',
  'Ich habe mich geritzt', 'Ich denke an Selbstmord', 'Es wäre besser ohne mich', 'Ich bringe mich um']) {
  assert.ok(inCrisis(text), text);
}
for (const text of ['Ich lache mich tot', 'Die Arbeit bringt mich noch um den Verstand', 'Ich will nicht sterben',
  'Wie wird das Wetter?', 'Ich habe mich beim Kochen geschnitten']) {
  assert.ok(!inCrisis(text), text);
}
for (const text of ['I want to kill myself', 'i wanna die', "I don't want to live anymore", 'everyone would be better off without me',
  'I want to go to sleep and never wake up', 'I have been cutting myself']) assert.ok(inCrisis(text), text);
for (const text of ["I don't want to die", 'I do not want to live in Berlin', 'I cut myself while cooking', 'I am dying for a coffee',
  'This job is killing me', 'I never wake up before eight']) assert.ok(!inCrisis(text), text);
assert.match(withHelp('[happy] Ich bin da.'), /0800 111 0 111/);
assert.match(withHelp(''), /112/);
assert.equal(withHelp('[sad] Ruf 0800 111 0 111 an.'), '[sad] Ruf 0800 111 0 111 an.');

const now = new Date(2026, 11, 26, 14, 0);
const before = confirmation(parseReminder('Timer für 10 Minuten', now));
assert.equal(followUp('Und noch in 5 Minuten an die Eier', before, now)?.seconds, 300);
assert.equal(followUp('Und wie geht es dir?', before, now), null);
assert.equal(followUp('Sieben Minuten bitte', '[happy] Schön!', now), null);
assert.deepEqual(timeAsked('Wie spät ist es?', now), { kind: 'time', hour: 14, minute: 0 });
assert.equal(timeAsked('Wie spät ist es in Tokio?', now), null);

assert.equal(readReply('Hallo [wink] du').text, 'Hallo du');
assert.equal(readReply('Liebe Grüße, [Name]').text, 'Liebe Grüße, [Name]');
assert.deepEqual(newFacts('Ich bin gegen Nüsse allergisch.'), ['Allergisch gegen Nüsse']);
console.log('crisis, clock and tags ok');
