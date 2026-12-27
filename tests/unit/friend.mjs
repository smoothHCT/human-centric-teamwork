const { findPlans, addPlans, cancelPlans, duePlan, markAsked, question, nextCheckIn, FRIEND_RULES } = await import('../../chatbot/friend.js');

let failed = 0, passed = 0;
const check = (name, ok, extra) => { ok ? passed++ : (failed++, console.log('FAIL', name, extra ?? '')); };
const same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got));

// Wednesday, 13 January 2027, 10:00
const now = new Date(2027, 0, 13, 10, 0);

// What is found: [message, what, day, late]
for (const [message, what, day, late] of [
  ['Morgen habe ich Prüfung', 'Prüfung', '2027-01-14'],
  ['Morgen hab ich Prüfung 😬', 'Prüfung', '2027-01-14'],
  ['Ich habe morgen eine wichtige Prüfung.', 'Prüfung', '2027-01-14'],
  ['Hab morgen Matheklausur', 'Matheklausur', '2027-01-14'],
  ['Oh man, morgen schreibe ich eine Klausur und hab nichts gelernt', 'Klausur', '2027-01-14'],
  ['Ich bin so nervös, weil ich morgen ein Vorstellungsgespräch habe.', 'Vorstellungsgespräch', '2027-01-14'],
  ['Übermorgen habe ich ein Vorstellungsgespräch bei Siemens.', 'Vorstellungsgespräch', '2027-01-15'],
  ['Am Freitag habe ich einen Termin beim Zahnarzt.', 'Zahnarzt', '2027-01-15'],
  ['Ich muss am Montag um 10 Uhr zum Arzt', 'Arzt', '2027-01-18'],
  ['Am Mittwoch habe ich Zahnarzt', 'Zahnarzt', '2027-01-20'],
  ['Nächsten Freitag habe ich eine Präsentation', 'Präsentation', '2027-01-22'],
  ['Nächste Woche ziehe ich um!', 'Umzug', '2027-01-24'],
  ['Nächste Woche Dienstag halte ich ein Referat', 'Referat', '2027-01-19'],
  ['Am 3. Mai habe ich meine Fahrprüfung.', 'Fahrprüfung', '2027-05-03'],
  ['Am 2.1. fliege ich nach Spanien', 'Flug', '2028-01-02'],
  ['Meine Prüfung ist am Freitag.', 'Prüfung', '2027-01-15'],
  ['Am Samstag ist mein Umzug', 'Umzug', '2027-01-16'],
  ['Heute Abend habe ich ein Date', 'Date', '2027-01-13', true],
  ['Am Samstag gehe ich auf eine Hochzeit', 'Hochzeit', '2027-01-16', true],
  ['Am Wochenende haben wir ein Turnier', 'Turnier', '2027-01-17'],
  ['Morgen habe ich meinen ersten Arbeitstag', 'erster Arbeitstag', '2027-01-14'],
  ['Nächste Woche fahre ich in den Urlaub.', 'Urlaub', '2027-01-24'],
  ['Ich werde morgen operiert', 'OP', '2027-01-14'],
  ['Morgen habe ich Prüfung, ich hoffe, dass es klappt.', 'Prüfung', '2027-01-14'],
  ['Nein, morgen habe ich Prüfung', 'Prüfung', '2027-01-14'],
  ['Heute Abend habe ich ein Date mit Alex', 'Date', '2027-01-13', true],
  ['Ich habe in 3 Tagen ein Spiel', 'Spiel', '2027-01-16'],
  ['Morgen um 19 Uhr habe ich einen Termin', 'Termin', '2027-01-14', true],
]) same(message, findPlans(message, now), [{ what, day, ...(late ? { late } : {}) }]);

same('two in one message', findPlans('Morgen habe ich Prüfung. Am Samstag ziehe ich um.', now),
  [{ what: 'Prüfung', day: '2027-01-14' }, { what: 'Umzug', day: '2027-01-16' }]);

// What is left alone.
for (const message of [
  'Habe ich morgen Prüfung?', 'Habe ich morgen Prüfung', 'Morgen habe ich Prüfung, oder?', 'Wann habe ich morgen Prüfung',
  'Morgen habe ich keine Prüfung', 'Ich habe morgen nicht die Prüfung', 'Morgen muss ich nicht zum Arzt',
  'Gestern hatte ich Prüfung', 'Am Freitag hatte ich ein Date', 'Ich habe am Freitag eine Prüfung gehabt',
  'Heute Morgen habe ich Prüfung', 'Heute habe ich meine Prüfung bestanden', 'Ich habe morgen die Prüfung bestanden',
  'Erinnere mich morgen an die Prüfung', 'Erinnere mich morgen: ich habe Prüfung', 'Kannst du mich morgen erinnern, dass ich Prüfung habe',
  'Stell einen Wecker, morgen habe ich Prüfung und du sollst mich wecken',
  'Übersetze: Morgen habe ich Prüfung', 'Wie sagt man auf Englisch: morgen habe ich Prüfung', 'Schreib mir: Morgen habe ich Prüfung.',
  'Wenn ich morgen Prüfung habe, sterbe ich', 'Vielleicht habe ich morgen ein Date', 'Ich glaube, morgen habe ich Prüfung',
  'Ich habe geträumt, dass ich morgen Prüfung habe', 'Er sagt, morgen habe ich Prüfung',
  'Morgen habe ich Urlaub, wenn mein Chef zustimmt', 'Morgen habe ich Prüfung, aber sie fällt aus',
  'Meine Prüfung morgen wurde abgesagt', 'Morgen habe ich doch nicht Prüfung', 'Morgen habe ich Prüfung. War nur Spaß.',
  'Morgen hat mein Bruder eine Prüfung', 'Meine Schwester hat am Freitag ein Date', 'Am Freitag ist die Party',
  'Morgen habe ich frei', 'Morgen habe ich keine Lust', 'Morgen habe ich Zeit für dich', 'Ich habe morgen Angst',
  'Montags habe ich immer Training', 'Jeden Freitag habe ich einen Test', 'Ich habe Prüfung', 'Bald habe ich Prüfung',
  'Morgen fahre ich nach Hause', 'Ich ziehe mich morgen um', 'Geh morgen zum Arzt', 'Hab morgen eine schöne Feier',
  'Ich habe morgen ein Gespräch mit meiner Therapeutin über Suizid', 'Morgen habe ich Prüfung und will nicht mehr leben',
  'Morgen habe ich Prüfung... nicht!', 'Morgen habe ich Prüfung. Nein, Quatsch.', 'Morgen habe ich Prüfung, aber ich gehe nicht hin',
  'Morgen habe ich ein Date mit der Couch', 'Ich habe morgen Spiel und Spaß', 'Im Lied heißt es, morgen habe ich Geburtstag',
  'Am 31.2. habe ich Prüfung', 'Morgen oder am Freitag habe ich Prüfung', 'Guten Morgen! Ich habe einen Test.',
]) same(message, findPlans(message, now), []);

// Keeping them.
const exam = { what: 'Prüfung', day: '2027-01-14' };
let plans = addPlans([], [exam, exam], now);
same('no duplicates', plans, [exam]);
same('named again for another day: moved', addPlans(plans, [{ what: 'Prüfung', day: '2027-01-15' }], now), [{ what: 'Prüfung', day: '2027-01-15' }]);
same('old ones are dropped', addPlans([{ what: 'Test', day: '2027-01-05' }, { what: 'Date', day: '2027-01-06' }], [], now), [{ what: 'Date', day: '2027-01-06' }]);
const many = Array.from({ length: 30 }, (_, i) => ({ what: `${i}`, day: '2027-02-01' }));
check('at most 20, the newest', addPlans([], many, now).length === 20 && addPlans([], many, now).at(-1).what === '29');
same('called off', cancelPlans(plans, 'Die Prüfung wurde verschoben'), []);
same('something else called off', cancelPlans(plans, 'Das Konzert fällt aus'), plans);
same('only mentioned', cancelPlans(plans, 'Die Prüfung wird schwer'), plans);

// When to ask.
const at = (day, hour, minute = 0) => new Date(2027, 0, day, hour, minute);
same('not before', duePlan(plans, at(14, 17, 59)), null);
same('from six on the day', duePlan(plans, at(14, 18)), exam);
same('seven days later', duePlan(plans, at(21, 9)), exam);
same('not after that', duePlan(plans, at(22, 9)), null);
same('the latest first', duePlan([{ what: 'Test', day: '2027-01-12' }, exam], at(15, 9)), exam);
const asked = markAsked(plans, exam);
check('asked once', asked[0].asked && !plans[0].asked && duePlan(asked, at(14, 19)) === null);
const party = { what: 'Party', day: '2027-01-14', late: true };
check('an evening is asked about the next morning', !duePlan([party], at(14, 23)) && !duePlan([party], at(15, 1)) && duePlan([party], at(15, 10)));
check('"heute" said in the evening is not asked at once', !duePlan(findPlans('Heute habe ich noch eine Prüfung', at(13, 19)), at(13, 19, 1)));

// The sentences.
for (const [what, want] of [
  ['Prüfung', 'Wie ist deine Prüfung gelaufen?'], ['Test', 'Wie ist dein Test gelaufen?'], ['Referat', 'Wie ist dein Referat gelaufen?'],
  ['Klausuren', 'Wie sind deine Klausuren gelaufen?'], ['Matheprüfung', 'Wie ist deine Matheprüfung gelaufen?'],
  ['Vorstellungsgespräch', 'Wie war dein Vorstellungsgespräch?'], ['Termine', 'Wie waren deine Termine?'],
  ['Untersuchung', 'Wie war deine Untersuchung?'], ['Party', 'Wie war die Party?'], ['Konzert', 'Wie war das Konzert?'],
  ['Elternabend', 'Wie war der Elternabend?'], ['Zahnarzt', 'Wie war’s beim Zahnarzt?'], ['Ärztin', 'Wie war’s bei der Ärztin?'],
  ['OP', 'Wie geht es dir nach deiner OP?'], ['erster Arbeitstag', 'Wie war dein erster Arbeitstag?'],
  ['Urlaub', 'Und dein Urlaub – wie war’s, oder bist du noch mittendrin?'], ['Abgabe', 'Hat mit deiner Abgabe alles geklappt?'],
]) same(what, question({ what, day: '2027-01-14' }, now), want);

// The daily message.
const check1 = nextCheckIn(plans, now);
check('on the day at six', check1.at === at(14, 18).getTime(), new Date(check1.at));
check('says nothing about it', !/prüfung|vermiss|bitte|schade/i.test(check1.text), check1.text);
check('never a moment gone by', nextCheckIn(plans, at(14, 18)).at === at(15, 18).getTime());
check('an earlier hour: the day after', nextCheckIn(plans, now, { hour: 9 }).at === at(15, 9).getTime());
check('after an evening: the day after', nextCheckIn([party], now).at === at(15, 18).getTime());
same('nothing to ask about', [nextCheckIn([], now), nextCheckIn(asked, now), nextCheckIn(plans, at(21, 18))], [null, null, null]);

const rules = FRIEND_RULES('Mia');
check('short rules with the name', rules.includes('Mia') && rules.includes('KI') && rules.length < 400, rules.length);

console.log(failed ? `${failed} FAILED` : `all ${passed} passed`);
