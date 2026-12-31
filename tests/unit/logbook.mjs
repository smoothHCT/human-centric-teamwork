// The Logbuch without a page: commands found and explained, photos' reading
// mistakes, the model's answer, storage and Markdown.
const at = (name) => import(new URL(`../../chatbot/logbook/${name}.js`, import.meta.url));
const { COMMANDS, ALIASES, GROUPS } = await at('dictionary');
const { findCommands, explainFlag, describe, readText } = await at('commands');
const { repair, doubts, linesFrom } = await at('ocr');
const { request, parseAnswer, analyze, TEXT_LIMIT } = await at('analyze');
const store = await at('store');

let failed = 0;
const same = (name, got, expected) => {
  if (JSON.stringify(got) !== JSON.stringify(expected)) { failed++; console.log('FAIL', name, '→', JSON.stringify(got), '≠', JSON.stringify(expected)); }
};
const ok = (name, value, detail = '') => { if (!value) { failed++; console.log('FAIL', name, detail); } };

// ------------------------------------------------------------- the dictionary

const groups = new Set(GROUPS.map(([id]) => id));
for (const [name, entry] of Object.entries(COMMANDS)) {
  ok(`${name}: a known group`, groups.has(entry.g), entry.g);
  ok(`${name}: says what it does`, entry.what?.length > 8);
  ok(`${name}: flags have meanings`, Object.values({ ...entry.flags, ...entry.sub }).every((each) => typeof each === 'string' && each.length > 2));
}
ok('at least 60 commands', Object.keys(COMMANDS).length >= 60);
ok('aliases lead somewhere', Object.values(ALIASES).every((name) => Object.hasOwn(COMMANDS, name)));

// ------------------------------------------------------------------- commands

const found = (text) => findCommands(text).map((command) => [command.name, ...command.flags].join(' '));
for (const [text, expected] of [
  ['root@ip-10-10-1-2:~# nmap -sV -sC -p- 10.10.10.10', ['nmap -sV -sC -p-']],
  ['$ ls -la /home', ['ls -l -a']],
  ['└─$ nc -lvnp 4444', ['nc -l -v -n -p']],
  ['sudo find / -perm -4000 -type f 2>/dev/null', ['sudo', 'find -perm -type', '2>/dev/null']],
  ['$ cat notes.txt | grep -i pass', ['cat', 'grep -i', '|']],
  ['C:\\Users\\x> ipconfig /all', ['ipconfig /all']],
  ['gobuster dir -u http://10.10.10.10 -w common.txt', ['gobuster dir -u -w']],
  ['ssh bob@10.10.10.10 -p 2222', ['ssh -p']],
  ['ip a', ['ip a']],
  ['chmod 600 id_rsa', ['chmod 600']],
  ['msf6 > search eternalblue', ['msfconsole']],
  // A sentence, a heading, nmap's table and an error message are no commands.
  ['Find the file in the folder and make it executable.', []],
  ['Is the port open? Who is the owner of this machine?', []],
  ['# Task 3: cat and more', []],
  ['22/tcp open  ssh     OpenSSH 7.6p1', []],
  ['bash: foo: command not found', []],
]) same(`found in „${text}“`, found(text), expected);
same('each command once, with every option', found('$ ls -a\n$ ls -l\nls -a'), ['ls -a -l']);
same('an unknown tool behind a prompt is kept as unknown', findCommands('$ rustscan -a 10.10.10.10').map((c) => [c.name, c.known]), [['rustscan', false]]);
same('a command with its note', readText('ls -la – zeigt auch versteckte Dateien').commands.map((c) => c.name), ['ls']);
ok('a very long text stays bounded', findCommands(Array.from({ length: 200 }, (_, i) => `$ tool${i} -x`).join('\n')).length === 60);

ok('meanings come from the dictionary', /Version/.test(explainFlag('nmap', '-sV')));
ok('capitals matter', explainFlag('nmap', '-sv') === null);
ok('chmod is worked out', /Besitzer: lesen und schreiben; Gruppe: nichts/.test(explainFlag('chmod', '600')), explainFlag('chmod', '600'));
ok('chmod +x', /ausführen/.test(explainFlag('chmod', '+x')));
same('nothing is invented for an unknown option', explainFlag('ls', '-Z9'), null);
same('nor for an unknown command', [describe('rustscan'), explainFlag('rustscan', '-a'), explainFlag('constructor', '-a')], [null, null, null]);

// --------------------------------------------------------------------- photos

for (const [read, meant] of [
  ['root@ip-10-10-1-2:~# 1s -la', 'root@ip-10-10-1-2:~# ls -la'],
  ['user@kali:~$ Nmap -sv -sc -p— 10. 10.10.10', 'user@kali:~$ nmap -sV -sC -p— 10.10.10.10'],
  ['root@kali:~# nmap -5V', 'root@kali:~# nmap -sV'],
  ['nmap -0 -T4 x', 'nmap -O -T4 x'],
  ['nmap -sV —scrlpt=vuln 1.2.3.4', 'nmap -sV --script=vuln 1.2.3.4'],
  ['nc -1vnp 4444', 'nc -lvnp 4444'],
  ['$ netstat -tu1pn', '$ netstat -tulpn'],
  ['user@host:~S find / -narne flag.txt', 'user@host:~$ find / -name flag.txt'],
  ['karen@wade7363:~$% cat notiz.txt', 'karen@wade7363:~$ cat notiz.txt'],
  ['karen@wade7363:~% cd ..', 'karen@wade7363:~$ cd ..'],
  ['L$ g0buster d1r -u http: //10.10.1.1 -w / usr/share/wordlists /dirb/common.txt', '└─$ gobuster dir -u http://10.10.1.1 -w /usr/share/wordlists/dirb/common.txt'],
  ['$ Is', '$ ls'],
  ['ssh -P 22 bob@1.2.3.4', 'ssh -p 22 bob@1.2.3.4'],
]) same(`repaired: ${read}`, repair(read).text, meant);
for (const text of [
  'Is the port open?', 'Find the file in l the folder', 'Use the -l option of 1 command.', 'PORT   STATE SERVICE', 'cat /etc / passwd', 'curl -0 http://x',
]) same(`left alone: ${text}`, repair(text), { text, fixed: [] });
ok('every changed command and option is listed', repair('$ 1s -1a\n$ nmap -sv x').fixed.map((each) => `${each.from}>${each.to}`).join().includes('-sv>-sV'));

const asked = (text) => doubts(text).map((each) => each.why).join(' | ');
ok('one or small L', /-1 \(Eins\) oder -l/.test(asked('$ ls -1a')), asked('$ ls -1a'));
ok('p or P', /-p oder -P/.test(asked('hydra -L u.txt -P p.txt ssh://1.2.3.4')), asked('hydra -L u.txt -P p.txt ssh://1.2.3.4'));
ok('an unknown command is asked about', /rustscan/.test(asked('$ rustscan -a x')));
ok('an option it cannot settle is asked about', /curl -0/.test(asked('curl -0 http://x')), asked('curl -0 http://x'));
ok('a lone slash is asked about', /„\/“/.test(asked('cat /etc / passwd')), asked('cat /etc / passwd'));
same('a clean line raises nothing', doubts('$ nmap -sV 10.10.10.10\nDas war gut.'), []);

const box = (text, x, y) => ({ text, quad: [[x, y], [x + 100, y + 5], [x + 100, y + 25], [x, y + 20]] });
same('rows of a tilted photo, left to right', linesFrom({ lines: [box('-la', 120, 16), box('pwd', 10, 60), box('$ ls', 10, 10)] }), '$ ls -la\npwd');
same('nothing read', linesFrom({ lines: [] }), '');

// ---------------------------------------------------------------------- model

const prompt = request('Raum', 'x'.repeat(TEXT_LIMIT + 10), ['rustscan', 'ls -Z']);
ok('long notes are cut and said so', prompt.cut && prompt.text.length < TEXT_LIMIT + 100);
ok('only unknown commands are to be explained', prompt.text.endsWith('ERKLÄRE: rustscan, ls -Z') && prompt.system.includes('ERKLÄRT:'));
ok('else not asked at all', !request('Raum', 'ls').system.includes('ERKLÄRT:'));

same('the answer is read', parseAnswer(`[fröhlich] **GELERNT:**
- Offene Ports findet man mit nmap.
2. SSH läuft meist auf Port 22.
WISSEN:
- **Port**: Eine Tür eines Rechners.
Leer: keine
ERKLÄRT:
rustscan = Sucht schnell offene Ports.
nmap = Darf nie übernommen werden.
\`ls -Z\`: zeigt Sicherheitsmarken.`, ['rustscan', 'ls -Z']), {
  learned: ['Offene Ports findet man mit nmap.', 'SSH läuft meist auf Port 22.'],
  concepts: [{ title: 'Port', text: 'Eine Tür eines Rechners.' }],
  explained: { rustscan: 'Sucht schnell offene Ports.', 'ls -Z': 'zeigt Sicherheitsmarken.' },
});
same('a list without headings is what was learned', parseAnswer('- eins\n- zwei').learned, ['eins', 'zwei']);
same('chatter gives nothing', parseAnswer('Gern helfe ich dir dabei!'), { learned: [], concepts: [], explained: {} });
ok('never more than five points', parseAnswer(`GELERNT:\n${'- a\n- b\n- c\n- d\n- e\n- f\n- g\n'}`).learned.length === 5);

const answer = async function* () { yield 'GELERNT:\n- Ein '; yield 'Punkt.'; };
same('the stream is collected', (await analyze(answer, { room: 'R', notes: 'x' })).learned, ['Ein Punkt.']);
const stopped = new AbortController();
stopped.abort();
ok('a stopped one throws', await analyze(answer, { room: 'R', notes: 'x', signal: stopped.signal }).then(() => false, (error) => error.name === 'AbortError'));

// -------------------------------------------------------------------- storage

const memory = (quota = Infinity) => {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem(key, value) {
      const size = [...items].reduce((sum, [k, v]) => sum + (k === key ? 0 : v.length), value.length);
      if (size > quota) throw new Error('QuotaExceededError');
      items.set(key, String(value));
    },
    removeItem: (key) => items.delete(key),
  };
};
let now = new Date(2026, 11, 30, 18).getTime();
const disk = memory();
const log = store.createStore(disk, () => now);
const entry = { room: 'Linux Fundamentals', raw: '$ ls -a', commands: findCommands('$ ls -a'), learned: [{ text: 'ls zeigt Dateien.', ai: true }], concepts: [{ title: 'Ordner', text: 'Enthält Dateien.', ai: true }] };
const first = log.add(entry);
ok('saved', first.ok && log.entries().length === 1);
ok('a room needs a name', !log.add({ ...entry, room: ' ' }).ok);
now += 1000;
log.add({ ...entry, room: 'linux fundamentals', raw: '$ pwd', commands: findCommands('$ pwd\n$ ls -l'), learned: [{ text: 'ls zeigt Dateien.', ai: true }, { text: 'pwd zeigt den Ort.' }] });
const [merged] = log.entries();
same('the same room on the same day is one entry', [log.entries().length, merged.learned.length, merged.commands.map((c) => [c.name, ...c.flags].join(' ')), merged.raw], [1, 2, ['ls -a -l', 'pwd'], '$ ls -a\n\n$ pwd']);
now += 86_400_000;
log.add(entry);
same('the next day is another', log.entries().length, 2);
same('by day, newest first', store.byDay(log.entries(), now).map((day) => day.name), ['Heute', 'Gestern']);
const all = store.commandsOf(log.entries());
same('every command once', all.map((c) => c.name), ['ls', 'pwd']);
same('with its rooms once', all[0].rooms.map((r) => r.room), ['Linux Fundamentals']);
same('a concept once', store.conceptsOf(log.entries()).map((c) => c.title), ['Ordner']);
ok('it survives a new start', store.createStore(disk).entries().length === 2);

const guess = store.cleanEntry({ room: 'R', commands: [{ name: 'rustscan', flags: ['-a'], ai: 'Sucht Ports.', aiFlags: { '-a': 'die Adresse' } }, { name: 'ls', flags: ['-a'], ai: 'Falsch.' }] });
const [unknown, known] = guess.commands.map(store.explained);
same('the model explains only what the dictionary lacks', [unknown.what, unknown.byAi, unknown.flags[0].ai], ['Sucht Ports.', true, true]);
ok('and never overrules it', known.byAi === false && known.what === describe('ls').what && !known.flags[0].ai);
same('what is still unknown', store.unknownIn(findCommands('$ rustscan -a x\n$ ls -a')), ['rustscan']);

const md = store.markdown(log.entries());
ok('Markdown', md.startsWith('# Logbuch\n') && md.includes('### Linux Fundamentals') && md.includes('- `ls` – ') && md.includes(`_(${store.AI_MARK})_`) && md.includes('~~~~text'), md);
ok('without the notes on wish', !store.markdown(log.entries(), { notes: false }).includes('~~~~'));

ok('a draft is kept', (log.keepDraft({ room: 'x' }), log.draft().room === 'x') && (log.keepDraft(null), log.draft() === null));
ok('an entry can be changed', log.update(first.id, { ...entry, room: 'Neu' }).ok && log.get(first.id).room === 'Neu');
ok('and removed', log.remove(first.id).ok && log.entries().length === 1);
const quiet = console.error;
console.error = () => {}; // (the store reports what it survives)
ok('a full phone is said, nothing is lost', (() => {
  const full = store.createStore(memory(store.ROOM), () => now);
  const result = full.add(entry);
  return !result.ok && result.error === store.NO_ROOM && full.entries().length === 0;
})());
const broken = memory();
broken.setItem(store.KEY, '{nonsense');
ok('broken storage starts empty and keeps the old', store.createStore(broken).entries().length === 0 && broken.getItem(`${store.KEY}.broken`) === '{nonsense');
console.error = quiet;


// ------------------------------------------------------------- room by room

{
  const { properName, slugLike, roomsOf, knowledgeOf, datesOf } = await at('rooms');
  const { isQuiz } = await at('analyze');
  const page = 'TryHackMe | Defensive Security Intro\ntryhackme.com/room/defensivesecurityintro\nTask 1';
  same('the address name as the page writes it', properName('defensivesecurityintro', [page]), 'Defensive Security Intro');
  same('the best of several writings', properName('defensivesecurityintro', ['DEFENSIVE SECURITY INTRO', 'Room: Defensive security intro', '› Defensive Security Intro ›']), 'Defensive Security Intro');
  same('with digits and hyphens', properName('linux-fundamentals-part1', ['Linux Fundamentals Part 1']), 'Linux Fundamentals Part 1');
  same('only the very same name', [properName('defensivesecurityintro', ['Defensive Security', 'Intro to Defensive Security', 'https://x/defensivesecurityintro']), properName('nmap01', ['Nmap Live Host Discovery'])], ['', '']);
  same('what is a name from an address', ['defensivesecurityintro', 'nmap01', 'linux-fundamentals', 'Linux', 'nmap basics'].map(slugLike), [true, true, true, false, false]);

  const day = (n) => new Date(2026, 11, n, 12).getTime();
  const entry = (room, date, more = {}) => ({ id: `${room}${date}`, room, date, learned: [], commands: [], concepts: [], raw: '', ...more });
  const entries = [entry('defensivesecurityintro', day(27), { raw: page }), entry('Nmap', day(28)), entry('defensivesecurityintro', day(29))];
  const rooms = roomsOf(entries);
  same('one room per name, all days, the newest first', rooms.map((each) => [each.name, each.stored, each.entries.length]), [['Defensive Security Intro', 'defensivesecurityintro', 2], ['Nmap', 'Nmap', 1]]);
  same('nothing stored is renamed', entries.map((each) => each.room), ['defensivesecurityintro', 'Nmap', 'defensivesecurityintro']);
  same('a spelling someone wrote wins', roomsOf([...entries, entry('Defensive Security intro', day(20))])[0].name, 'Defensive Security intro');
  same('a name found before is used', roomsOf([entry('defensivesecurityintro', day(1))], { names: { [roomsOf(entries)[0].key]: { name: 'Defensive Security Intro' } } })[0].name, 'Defensive Security Intro');
  same('its days', datesOf(rooms[0], day(29)), '27. Dezember – Heute');

  const learned = (text, ai) => ({ text, ai });
  const many = [
    entry('r', day(1), { learned: [learned('Mein Satz.', false), learned('Die KI sagt A.', true)], auto: { points: ['die KI sagt a', 'B.'], concepts: [{ title: 'Port', text: 'x', ai: true }] } }),
    entry('r', day(2), { learned: [learned('Mein Satz', false)], concepts: [{ title: 'port', text: 'y', ai: true }] }),
  ];
  const without = knowledgeOf(many);
  same('nothing twice', [without.own, without.ai, without.aiConcepts.length], [['Mein Satz.'], ['Die KI sagt A.', 'B.'], 1]);
  const withSum = knowledgeOf(many, { learned: ['Zusammengefasst.', 'Mein Satz.'] });
  same('with a summary, its points stand instead of the entries’', [withSum.own, withSum.ai], [['Mein Satz.'], ['Zusammengefasst.']]);

  for (const point of ['Ein SOC greift an. (Antwort: Falsch)', 'Firewalls sind Software (Frage war falsch)', 'Die Frage war richtig.', 'Antwort: Richtig']) ok(`a quiz is no fact: ${point}`, isQuiz(point));
  for (const point of ['Blue Teams verteidigen Systeme.', 'Der Server gibt eine Antwort auf Port 80.', 'Ein falsches Passwort wird abgelehnt.', 'Mit ping sieht man, ob eine Antwort kommt.']) ok(`a fact stays: ${point}`, !isQuiz(point));
  same('such points are left out of a new answer', parseAnswer('GELERNT:\n- SOC heißt Security Operations Center.\n- Angreifer verteidigen. (Antwort: Falsch)\n\nWISSEN:\nSOC: Ein Team (Frage war falsch)\nSIEM: Sammelt Meldungen.'), { learned: ['SOC heißt Security Operations Center.'], concepts: [{ title: 'SIEM', text: 'Sammelt Meldungen.' }], explained: {} });
  ok('and asked for as facts', /nie Quizfragen oder Antworten/.test((await at('analyze')).SYSTEM));

  const storage = memory();
  const log = store.createStore(storage);
  log.learnName('abc', 'Abc Def', ['1']);
  log.learnName('abc', '', ['2']);
  same('found names are kept beside the logbook', [log.names(), log.outgoing().records.length], [{ abc: { name: 'Abc Def', of: ['1', '2'] } }, 0]);
  log.removeAll();
  same('and go with it', log.names(), {});
}

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
