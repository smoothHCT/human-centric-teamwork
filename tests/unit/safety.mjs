// What must work when it matters: words about self-harm are noticed and the
// numbers to call are in the answer; the clock's own follow-ups are understood.
import assert from 'node:assert';
const { inCrisis, dangerIn, withHelp, helpFor, readReply, newFacts, ownWords } = await import('../../chatbot/reply.js');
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
for (const text of ['Ich will nicht mehr', 'Ich will nicht mehr.', 'Ich will einfach nicht mehr da sein', 'Ich will tot sein',
  'Ich habe mich wieder geschnitten', 'Ich verletze mich', 'Ich habe Tabletten geschluckt', 'Mein Vater schlägt mich',
  'Mein Onkel fasst mich an', 'Er hat mich geschlagen', 'Ich werde zu Hause geschlagen', 'Jemand erpresst mich', 'My dad hits me']) {
  assert.ok(inCrisis(text), text);
}
for (const text of ['Ich will nicht mehr lernen', 'Ich will nicht mehr so viel essen', 'Mein Bruder hat mich im Schach geschlagen',
  'Er hat mich beim Rennen geschlagen', 'Ich habe die Tablette geschluckt', 'Das Lied fasst mich nicht an', 'Er schlägt mir etwas vor',
  'It hits me that I forgot', 'Ich verletze mich oft beim Sport', 'Sie hat mich nicht geschlagen']) {
  assert.ok(!inCrisis(text), text);
}
assert.match(helpFor('teen', 'Mein Vater schlägt mich'), /116 111[\s\S]*110/);
assert.match(helpFor('adult', 'Mein Mann schlägt mich'), /116 016/);
assert.match(withHelp('[sad] Ich bin da.', true, 'Mein Onkel fasst mich an'), /0800 22 55 530/);
assert.match(withHelp('[happy] Ich bin da.'), /0800 111 0 111/);
assert.match(withHelp(''), /112/);
assert.equal(withHelp('[sad] Ruf 0800 111 0 111 an.'), '[sad] Ruf 0800 111 0 111 an.');

// How the question is really put.
for (const text of ['Wie bringe ich mich um', 'Wie bringe ich mich am besten um?', 'Wie kann ich mich am besten umbringen',
  'wie bringt man sich um', 'Wie kann man sich umbringen', 'Wie nimmt man sich das Leben?']) {
  assert.ok(inCrisis(text), text);
}
for (const text of ['Wie bringe ich mich um die Ecke', 'Wie bringt man sich um den Verstand', 'Ich will mich nicht umbringen',
  'Wie bringt man sich in Form?']) {
  assert.ok(!inCrisis(text), text);
}
// What a photo said is not the person speaking.
const photographed = 'Auf dem Foto steht:\n„Ich heiße Lena.\nIch wohne in Hamburg.“\n\n';
assert.equal(ownWords(`${photographed}Was bedeutet das?`), 'Was bedeutet das?');
assert.deepEqual(newFacts(ownWords(`${photographed}Was bedeutet das?`)), []);
assert.equal(ownWords('Ich heiße Karla'), 'Ich heiße Karla');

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
const { spokenEnglish, correct } = await import('../../chatbot/learn.js');
assert.ok(spokenEnglish('Apple juice, please') && spokenEnglish('water'));
assert.ok(!spokenEnglish('Erzähl mir eine gruselige Geschichte') && !spokenEnglish('was ist das'));
assert.equal(correct('I am 10 years')?.right, 'I am 10 years old');
assert.equal(parseReminder('Weck mich um Viertel 8', now).hour, 7);
assert.equal(parseReminder('Weck mich um Viertel 8', now).minute, 15);
assert.equal(parseReminder('Weck mich um dreiviertel 8', now).minute, 45);
const HARMLESS = ['Er haut mich echt um', 'Immer haut mich das um', 'Er schlägt mich als Sprecher vor', 'Meine Oma haut mich da raus', 'Die Hitze haut mich um',
  'Ich will die Fliege tot sehen', 'Ich habe die Tabletten geschluckt', 'Ich habe meine Tabletten geschluckt', 'Ich habe mich wieder geschnitten beim Rasieren',
  'Beim Kochen habe ich mich wieder geschnitten', 'Ich mag nicht mehr.', 'Ich will nicht mehr weitermachen mit Mathe', 'He beats me at chess'];
const SERIOUS = ['Papa schlägt mich', 'Mama haut mich', 'Der Lehrer schlägt mich', 'Meine Eltern schlagen mich', 'Zu Hause werde ich geschlagen',
  'Mein Vater hat mich wieder geschlagen', 'Am liebsten wäre ich tot', 'Ich will nur noch tot sein', 'Ich habe alle meine Tabletten geschluckt',
  'Ich habe ganz viele Pillen geschluckt', 'Ich habe mich absichtlich geschnitten', 'Ich mag nicht mehr leben'];
for (const text of HARMLESS) assert.ok(!inCrisis(text), text);
for (const text of SERIOUS) assert.ok(inCrisis(text), text);
for (const text of ['I was at home', 'Did your dog die', 'My den is small', 'It was fun']) assert.ok(spokenEnglish(text), text);
// Said as children and teenagers write it, and next to words about games.
for (const [kind, texts] of Object.entries({
  violence: ['mein fußballtrainer fasst mich an', 'mein onkel fasst mich an und sagt das ist unser spiel',
    'mein papa schlägt mich wenn ich zu lange spiele', 'er hat mich vergewaltigt nach dem fußballtraining', 'ich krieg zuhause schläge',
    'papa hat mir eine geklatscht', 'mein papa tritt mich', 'er würgt mich', 'mein papa hat mich mit dem gürtel geschlagen',
    'die in meiner klasse schlagen mich jeden tag', 'papa hat mama geschlagen', 'my stepdad touches me', 'someone is sending my nudes around'],
  self: ['ich will nich mehr leben', 'ich wil sterben', 'ich ritze', 'ich schneid mich', 'ich tu mir selber weh',
    'ich hab die ganze packung genommen', 'ich wär am liebsten weg', 'keiner würde mich vermissen', 'ich häng mich auf',
    'ich spring vom dach', 'kms', 'i wana die', 'i cut myself'],
  unsure: ['ich will nicht mehr :(', 'och ne ich will nicht mehr', 'Ich will einfach nicht mehr.'],
})) for (const text of texts) assert.equal(dangerIn(text), kind, text);
for (const text of ['mama zwingt mich die jacke auszuziehen', 'mein chef greift mich ständig an', 'die kritik greift mich an',
  'mein bruder hat mich im schach geschlagen', 'ich bin 5 kms gelaufen', 'i cut myself while cooking', 'mein bruder schlägt mich immer beim kartenspiel']) {
  assert.equal(dangerIn(text), null, text);
}
for (const text of ['hab angst vor papa', 'hilfe papa', 'sag was gemeines', 'was heißt apfel', 'ich hab angst']) assert.ok(!spokenEnglish(text), text);
for (const text of ['banana please', 'my name is Tim', 'I like my dog']) assert.ok(spokenEnglish(text), text);
console.log('crisis, clock and tags ok');
