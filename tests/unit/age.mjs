// The age groups: what each allows, that only the group is kept, and what is
// said to someone in danger at each age.
import assert from 'node:assert';
const { GROUPS, createAge, rulesFor } = await import('../../chatbot/age.js');
const { CHILD_HELP, helpFor, readReply, withHelp } = await import('../../chatbot/reply.js');

const storage = () => {
  const items = new Map();
  return { items, getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)) };
};

// Before the question has been answered nothing is allowed.
const store = storage();
assert.equal(createAge(store).group(), null);
assert.deepEqual(rulesFor(null), rulesFor('kid'));
assert.deepEqual(createAge(store).rules(), rulesFor('kid'));
assert.equal(createAge(undefined).group(), null);

// Only the group is kept, and it holds after a restart.
createAge(store).set('kid');
assert.deepEqual([...store.items], [['age', 'kid']]);
assert.equal(createAge(store).group(), 'kid');
createAge(store).set('dreizehn');
createAge(store).set('toString');
assert.equal(createAge(store).group(), 'kid');
store.items.set('age', '2014-05-01');
assert.equal(createAge(store).group(), null);
assert.deepEqual(Object.values(GROUPS), ['Bis 12', '13 bis 17', '18 oder älter']);

// The table of docs/lernen-paedagogik.md, section 1.
const allowed = (group) => Object.entries(rulesFor(group)).filter(([name, value]) => value && name !== 'minor').map(([name]) => name);
assert.deepEqual(allowed('kid'), []);
assert.deepEqual(allowed('teen'), ['chat', 'friend', 'share', 'photo', 'mic']);
assert.deepEqual(allowed('adult'), ['chat', 'friend', 'daily', 'online', 'share', 'photo', 'mic']);
assert.deepEqual(['kid', 'teen', 'adult'].map((group) => rulesFor(group).minor), [true, true, false]);

// Under 18 the youth line is named too, with what it cannot do.
for (const group of ['kid', 'teen']) {
  assert.match(helpFor(group), /116 111/);
  assert.match(helpFor(group), /14 bis 20 Uhr/);
  assert.match(helpFor(group), /0800 111 0 111/);
  assert.match(helpFor(group), /112/);
}
assert.equal(helpFor('kid'), CHILD_HELP);
assert.match(CHILD_HELP, /^Gut, dass du das sagst.*Sag es einem Erwachsenen/);
for (const group of ['adult', null]) assert.doesNotMatch(helpFor(group), /116 111/);
assert.doesNotMatch(withHelp('[sad] Ich bin da.'), /116 111/);
for (const raw of ['', '[sad] Ich bin da.', '[sad] Ruf 0800 111 0 111 an.', '[sad] Ich bin da. [mer']) {
  const said = readReply(withHelp(raw, true)).text;
  assert.match(said, /116 111/, raw);
  assert.match(said, /0800 111 0 111/, raw);
  assert.doesNotMatch(said, /\[/, raw);
}
assert.equal(withHelp('[sad] 0800 111 0 111 oder 116 111.', true), '[sad] 0800 111 0 111 oder 116 111.');
