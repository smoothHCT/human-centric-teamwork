// Learn mode: the app is the teacher (scenes, corrections, review), the small
// model only plays the other person in the scene. The path, the tap exercises,
// points and the gentle streak are in course.js. Everything said about grammar
// is written here by hand: a small model would make rules up.

export const LEVELS = ['A1', 'A2', 'B1'];

export const TURNS = 5;

const MAX_CARDS = 60;
const MAX_DUE = 5;
const INTERVALS = [1, 3, 7, 14, 30];

// ------------------------------------------------------------------ the scenes

const scene = (id, level, title, goal, role, opening, openingDe, phrases) => ({
  id, level, title, goal, role, opening, openingDe, phrases: phrases.map(([en, de]) => ({ en, de })),
});

export const SCENES = [
  scene('cafe', 'A1', 'Im Café',
    'Bestell ein Getränk und etwas zu essen und frag nach dem Preis.',
    'a friendly server in a small café',
    'Hi! What would you like?', 'Hallo! Was darf es sein?', [
      ['Can I have a coffee, please?', 'Kann ich bitte einen Kaffee haben?'],
      ['Do you have cake?', 'Gibt es Kuchen?'],
      ['How much is it?', 'Wie viel kostet das?'],
      ['Here you are. Thank you.', 'Bitte schön. Danke.'],
    ]),
  scene('neighbour', 'A1', 'Neu nebenan',
    'Stell dich vor und erzähl, wo du wohnst und was du gern machst.',
    'a new neighbour who has just moved in next door',
    "Hello! I'm new here. What's your name?", 'Hallo! Ich bin neu hier. Wie heißt du?', [
      ['My name is …', 'Ich heiße …'],
      ['Nice to meet you.', 'Freut mich.'],
      ['I live on the second floor.', 'Ich wohne im zweiten Stock.'],
      ['I like music.', 'Ich mag Musik.'],
    ]),
  scene('clothes', 'A1', 'Im Kleiderladen',
    'Frag nach einem Pullover in deiner Größe und probier ihn an.',
    'a shop assistant in a clothes shop',
    'Hello! Can I help you?', 'Hallo! Kann ich helfen?', [
      ["I'm looking for a jumper.", 'Ich suche einen Pullover.'],
      ['Do you have it in medium?', 'Gibt es den in M?'],
      ['Can I try it on?', 'Kann ich ihn anprobieren?'],
      ["I'll take it.", 'Ich nehme ihn.'],
    ]),
  scene('way', 'A1', 'Nach dem Weg fragen',
    'Frag nach dem Weg zum Bahnhof und bedank dich.',
    'a friendly person on the street who knows the town well',
    'Hi! Are you looking for something?', 'Hallo! Suchen Sie etwas?', [
      ['Excuse me, where is the station?', 'Entschuldigung, wo ist der Bahnhof?'],
      ['Is it far?', 'Ist es weit?'],
      ['Do I go left or right?', 'Muss ich nach links oder nach rechts?'],
      ['Thank you very much.', 'Vielen Dank.'],
    ]),
  scene('bus', 'A1', 'Im Bus',
    'Kauf eine Fahrkarte ins Stadtzentrum und frag, wann ihr ankommt.',
    'a bus driver who sells tickets',
    'Good morning! Where would you like to go?', 'Guten Morgen! Wohin möchten Sie?', [
      ['To the city centre, please.', 'Ins Stadtzentrum, bitte.'],
      ['How much is a ticket?', 'Wie viel kostet eine Fahrkarte?'],
      ['When do we arrive?', 'Wann kommen wir an?'],
      ['Thank you. Goodbye!', 'Danke. Auf Wiedersehen!'],
    ]),

  scene('hotel', 'A2', 'An der Rezeption',
    'Check ein und frag nach dem Frühstück und dem WLAN.',
    'a receptionist at a small hotel',
    'Good evening and welcome! How can I help you?', 'Guten Abend und willkommen! Wie kann ich Ihnen helfen?', [
      ['I have a booking for two nights.', 'Ich habe für zwei Nächte gebucht.'],
      ['My name is …', 'Mein Name ist …'],
      ['What time is breakfast?', 'Um wie viel Uhr gibt es Frühstück?'],
      ['Is there Wi-Fi in the room?', 'Gibt es WLAN im Zimmer?'],
    ]),
  scene('doctor', 'A2', 'In der Arztpraxis',
    'Beschreib, was dir wehtut und wie lange schon, und frag, was du tun sollst.',
    'a calm family doctor; give only simple advice like rest and drinking water',
    "Hello, please sit down. What's the problem?", 'Hallo, bitte setzen Sie sich. Was fehlt Ihnen?', [
      ['I have a headache.', 'Ich habe Kopfschmerzen.'],
      ["I've had it for two days.", 'Ich habe das seit zwei Tagen.'],
      ['I also feel very tired.', 'Außerdem bin ich sehr müde.'],
      ['What should I do?', 'Was soll ich tun?'],
    ]),
  scene('weekend', 'A2', 'Nach dem Wochenende',
    'Erzähl, was du am Wochenende gemacht hast, und frag zurück.',
    'a colleague chatting on Monday morning',
    'Good morning! How was your weekend?', 'Guten Morgen! Wie war dein Wochenende?', [
      ['It was nice, thanks.', 'Es war schön, danke.'],
      ['I visited some friends.', 'Ich habe Freunde besucht.'],
      ['We went for a walk.', 'Wir sind spazieren gegangen.'],
      ['How was your weekend?', 'Wie war dein Wochenende?'],
    ]),
  scene('return', 'A2', 'Etwas zurückgeben',
    'Gib kaputte Kopfhörer zurück und frag, ob du dein Geld zurückbekommst.',
    'a shop assistant at the returns desk',
    'Hi there! What can I do for you?', 'Hallo! Was kann ich für Sie tun?', [
      ["I'd like to return these headphones.", 'Ich möchte diese Kopfhörer zurückgeben.'],
      ["They don't work.", 'Sie funktionieren nicht.'],
      ["Here's the receipt.", 'Hier ist der Kassenbon.'],
      ['Can I get my money back?', 'Kann ich mein Geld zurückbekommen?'],
    ]),
  scene('plans', 'A2', 'Sich verabreden',
    'Verabrede dich für Samstag und klär, was ihr wann und wo macht.',
    'a friend who wants to do something together on Saturday',
    'Hey! Are you free on Saturday?', 'Hey! Hast du am Samstag Zeit?', [
      ["Yes, I'm free in the afternoon.", 'Ja, am Nachmittag habe ich Zeit.'],
      ['Shall we go to the cinema?', 'Wollen wir ins Kino gehen?'],
      ['What time shall we meet?', 'Um wie viel Uhr wollen wir uns treffen?'],
      ['See you on Saturday!', 'Bis Samstag!'],
    ]),

  scene('interview', 'B1', 'Vorstellungsgespräch',
    'Stell dich vor, erzähl von deiner Erfahrung und stell selbst eine Frage.',
    'a friendly interviewer for a job in an office',
    'Thanks for coming in today. Can you tell me a bit about yourself?',
    'Danke, dass Sie heute gekommen sind. Können Sie mir ein bisschen über sich erzählen?', [
      ["I've been working in sales for three years.", 'Ich arbeite seit drei Jahren im Verkauf.'],
      ['I enjoy working in a team.', 'Ich arbeite gern im Team.'],
      ["I'd like to learn something new.", 'Ich möchte etwas Neues lernen.'],
      ['What does a typical day look like?', 'Wie sieht ein typischer Tag aus?'],
    ]),
  scene('flat', 'B1', 'Wohnungsbesichtigung',
    'Sieh dir eine Wohnung an und frag nach Miete, Nebenkosten und Einzugstermin.',
    'the owner of a flat, showing it to someone who may rent it',
    'Hi, come in! This is the living room. What do you think?',
    'Hallo, kommen Sie rein! Das ist das Wohnzimmer. Wie finden Sie es?', [
      ['It looks really bright.', 'Es wirkt richtig hell.'],
      ['How much is the rent?', 'Wie hoch ist die Miete?'],
      ['Are bills included?', 'Sind die Nebenkosten inbegriffen?'],
      ['When could I move in?', 'Ab wann könnte ich einziehen?'],
    ]),
  scene('train', 'B1', 'Anschluss verpasst',
    'Erklär, dass du deinen Anschluss verpasst hast, und finde heraus, wie du weiterkommst.',
    'a member of staff at the information desk of a train station',
    'Hello there. How can I help?', 'Guten Tag. Wie kann ich helfen?', [
      ["I've missed my connection.", 'Ich habe meinen Anschluss verpasst.'],
      ['When is the next train to London?', 'Wann fährt der nächste Zug nach London?'],
      ['Do I need a new ticket?', 'Brauche ich eine neue Fahrkarte?'],
      ['Which platform does it leave from?', 'Von welchem Gleis fährt er ab?'],
    ]),
  scene('films', 'B1', 'Über Filme reden',
    'Sag, welche Filme du magst und warum, und geh auf die andere Meinung ein.',
    'a friend who loves talking about films',
    'I watched a great film last night. What kind of films do you like?',
    'Ich habe gestern Abend einen tollen Film gesehen. Was für Filme magst du?', [
      ["I'm really into comedies.", 'Ich stehe total auf Komödien.'],
      ['What was it about?', 'Worum ging es?'],
      ['I see what you mean, but …', 'Ich verstehe, was du meinst, aber …'],
      ["I'd really recommend it.", 'Ich würde ihn wirklich empfehlen.'],
    ]),
  scene('noise', 'B1', 'Höflich beschweren',
    'Sag freundlich, dass die Musik nachts zu laut ist, und schlag eine Lösung vor.',
    'a neighbour who often plays loud music late at night',
    "Oh, hi! What's up?", 'Oh, hallo! Was gibt’s?', [
      ['Sorry to bother you.', 'Entschuldige die Störung.'],
      ['The music was quite loud last night.', 'Die Musik war gestern Nacht ziemlich laut.'],
      ['Could you turn it down after ten?', 'Könntest du sie nach zehn Uhr leiser machen?'],
      ['Thanks for understanding.', 'Danke für dein Verständnis.'],
    ]),
];

// The first scene of the level not played yet, otherwise the one longest ago.
export function nextScene(done = [], level = LEVELS[0]) {
  const own = SCENES.filter((each) => each.level === level);
  const pool = own.length ? own : SCENES.filter((each) => each.level === LEVELS[0]);
  return pool.find((each) => !done.includes(each.id))
    ?? pool.reduce((oldest, each) => (done.lastIndexOf(each.id) < done.lastIndexOf(oldest.id) ? each : oldest));
}

const SIMPLE = {
  A1: 'very easy words and very short sentences',
  A2: 'common everyday words and short sentences',
  B1: 'natural everyday words, no rare idioms',
};

export function scenePrompt({ level, role }, group = 'adult') {
  return [
    `This is a role play to practise English. You are ${role}.`,
    `Stay in this role. Answer only in simple English, level ${level}: ${SIMPLE[level]}.`,
    'Say one or two short sentences and keep the scene going with a question.',
    'Never explain grammar and never correct the other person. Never switch to German.',
    'No lists, no markdown, no emojis. Never say sir or madam.',
    ...(group === 'kid' ? ['You are talking to a child: nothing frightening or adult.'] : []),
  ].join(' ');
}

// ------------------------------------------------------------------ mistakes

// Speech recognition gives no punctuation, so most rules ask for the words
// around the mistake: a wrong correction is much worse than a missed one.

const BEFORE = "(?<![\\p{L}\\p{N}'-])";
const AFTER = "(?![\\p{L}\\p{N}'-])";
const STOP = '\\s*(?:$|[.!?,;])'; // the sentence (or the part of it) ends here
const ends = (...words) => `(?=${STOP}${words.length ? `| (?:${words.join('|')})${AFTER}` : ''})`;
const then = (...words) => `(?= (?:${words.join('|')})${AFTER})`;
// At the start of a sentence, maybe after "yes" or "well".
const FIRST = '(?<=(?:^|[.!?])\\s*(?:(?:yes|no|oh|ok|okay|well|um|uh),? )?)';

const NUMBER = '(?:\\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty)';
const UNITS = '(?:years|months|weeks|days|hours|minutes)';
const SEVERAL = `(?:(?:${NUMBER}|many|several|a few) ${UNITS}|(?:a )?long time)`;
const DURATION = `(?:${SEVERAL}|(?:a|one) (?:year|month|week|day|hour)|some ${UNITS})`;
const WEEKDAY = '(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)';
const MONTH = '(?:january|february|march|april|may|june|july|august|september|october|november|december)';
const POINT = `(?:last (?:year|month|week|summer|winter|${WEEKDAY})|yesterday|${WEEKDAY}|${MONTH}|(?:19|20)\\d\\d)`;
const AGE = '(?:[3-9]|[1-9]\\d|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty)(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?)';
const JOBS = '(?:teacher|nurse|engineer|doctor|student|waiter|waitress|electrician|programmer|architect|hairdresser|cashier|mechanic)';

const isDuration = (time) => new RegExp(`^${DURATION}$`, 'iu').test(time);
const since = (time) => (isDuration(time) ? `for ${time}` : `since ${time}`);
const sinceWhy = (time) => (isDuration(time)
  ? 'Was noch andauert, steht mit „have“, und vor einer Zeitdauer kommt „for“.'
  : 'Was früher begann und noch andauert, steht mit „have“.');
const form = (table, verb) => table[verb.toLowerCase()];
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// id, pattern, the corrected words, why, and a sentence to remember.
const rule = (id, pattern, right, why, de, en) => ({
  id, pattern: new RegExp(`${BEFORE}(?:${pattern})`, 'iu'), right, why, card: { de, en },
});

const RULES = [
  rule('become',
    '((?:can|could|may) i|i(?:\'d| would) like to|i want to|i|we) become'
      + '( (?:a|an|the|some|one|two) (?:(?:small|large|big|hot|black) )?(?:(?:cup|glass|piece|bottle) of )?'
      + '(?:coffee|tea|water|beer|wine|juice|cola|coke|cappuccino|latte|espresso|sandwich|burger|pizza|salad|soup|cake|croissant|menu|bill|receipt|ticket)s?)'
      + ends('please', 'to go', 'for me', 'too', 'now', 'with milk'),
    (m) => `${m[1]} get${m[2]}`,
    '„become“ heißt „werden“ – für „bekommen“ nimmst du „get“.',
    'Kann ich einen Kaffee bekommen?', 'Can I get a coffee?'),

  rule('live-since',
    `(i|we) (live|work) (here|there|(?:in|at|for) (?:the )?[\\p{L}-]+|as an? [\\p{L}-]+) since (${DURATION}|${POINT})${ends('now', 'already')}`,
    (m, own) => `${m[1]} have ${form({ live: 'lived', work: 'worked' }, m[2])} ${own[3]} ${since(m[4])}`,
    (m) => sinceWhy(m[4]),
    'Ich wohne seit zwei Jahren hier.', 'I have lived here for two years.'),

  rule('am-since',
    `(i am|i'm|im) ((?:(?:here|there|married|sick|ill|in [\\p{L}-]+|an? ${JOBS}) )?)since (${DURATION}|${POINT})${ends('now', 'already')}`,
    (m, own) => `I have been ${own[2]}${since(m[3])}`,
    (m) => sinceWhy(m[3]),
    'Ich bin seit Montag hier.', 'I have been here since Monday.'),

  rule('since-for',
    // "since one day we will …" means "because", so only several go before "I".
    `since (?:(${SEVERAL})${ends('now', 'already', 'i', 'we')}|(${DURATION})${ends('now', 'already')})`,
    (m) => `for ${m[1] ?? m[2]}`,
    'Vor einer Zeitdauer heißt „seit“ auf Englisch „for“; „since“ steht vor einem Zeitpunkt.',
    'Ich lerne seit zwei Jahren Englisch.', 'I have been learning English for two years.'),

  rule('cost',
    `how much (?:(?:is|are) (it|this|that|they) costs?|costs? (it|this|that)|does (it|this|that) costs)${ends('please', 'here', 'in total')}`,
    (m) => {
      const what = m[1] ?? m[2] ?? m[3];
      return `how much ${what.toLowerCase() === 'they' ? 'do' : 'does'} ${what} cost`;
    },
    'Nach dem Preis fragst du mit „do“ oder „does“ und „cost“.',
    'Wie viel kostet das?', 'How much does it cost?'),

  rule('agree',
    `(i am|i'm|im|we are|we're|are you) (not )?agree${ends('with', 'that')}`,
    (m) => {
      const who = m[1].toLowerCase();
      if (who === 'are you') return m[2] ? "don't you agree" : 'do you agree';
      return `${who.startsWith('we') ? 'we' : 'I'} ${m[2] ? "don't " : ''}agree`;
    },
    '„agree“ ist schon ein Verb, deshalb steht kein „am“ oder „are“ davor.',
    'Ich stimme dir zu.', 'I agree with you.'),

  rule('age',
    `(?:(?:i am|i'm|im) (${AGE}) years${ends()}|i have (${AGE}) years old${ends('and', 'now')})`,
    (m) => `I am ${m[1] ?? m[2]} years old`,
    'Das Alter sagt man so: „I am … years old“.',
    'Ich bin dreißig Jahre alt.', 'I am thirty years old.'),

  rule('photo',
    `(?<=(?:(?:can|could) (?:i|you|we)|i|we|to|will|let's) )(make|made|making) (a photo|photos|a selfie)${ends('of', 'please', 'here')}`,
    (m) => `${form({ make: 'take', made: 'took', making: 'taking' }, m[1])} ${m[2]}`,
    '„Ein Foto machen“ heißt auf Englisch „take a photo“.',
    'Kannst du ein Foto machen?', 'Can you take a photo?'),

  rule('party',
    `(?<=(?:(?:can|shall) we|i|we|to|will|let's) )(make|made|making) a party${ends('at', 'on', 'tomorrow', 'tonight', 'next', 'for my', 'this weekend')}`,
    (m) => `${form({ make: 'have', made: 'had', making: 'having' }, m[1])} a party`,
    'Eine Party „hat“ man auf Englisch: „have a party“.',
    'Wir feiern am Samstag eine Party.', 'We are having a party on Saturday.'),

  rule('mistake',
    `(i|we|you) (do|did) (a|this|the same) mistake${AFTER}`,
    (m) => `${m[1]} ${form({ do: 'make', did: 'made' }, m[2])} ${m[3]} mistake`,
    'Bei Fehlern nimmst du „make“, nicht „do“: „make a mistake“.',
    'Ich habe einen Fehler gemacht.', 'I made a mistake.'),

  rule('break',
    `(we|i|let's|can we) (?:make|do) (a (?:short |little )?break)${ends('now', 'please')}`,
    (m) => `${m[1]} take ${m[2]}`,
    'Eine Pause „nimmt“ man auf Englisch: „take a break“.',
    'Machen wir eine Pause.', "Let's take a break."),

  rule('hunger',
    `i have (hunger|thirst)${ends('and', 'now')}`,
    (m) => `I am ${form({ hunger: 'hungry', thirst: 'thirsty' }, m[1])}`,
    'Bei Hunger und Durst sagt man „I am hungry“ oder „I am thirsty“.',
    'Ich habe Hunger.', 'I am hungry.'),

  rule('born',
    `(?:i am|i'm|im) born (in|on)${AFTER}`,
    (m) => `I was born ${m[1]}`,
    'Die Geburt ist vorbei, deshalb „was born“.',
    'Ich bin in Deutschland geboren.', 'I was born in Germany.'),

  rule('to-home',
    // Not "comes": "when it comes to home, …" is fine.
    `(go|goes|going|went|come|coming|came) to home${ends('now', 'and', 'later', 'after', 'at')}`,
    (m) => `${m[1]} home`,
    'Bei „go home“ und „come home“ steht kein „to“.',
    'Ich gehe jetzt nach Hause.', 'I am going home now.'),

  rule('to-shopping',
    `(?<=(?:i|we|to|will|let's|i am|i'm|we are|we're|shall we|can we) )(go|going|went) to (shopping|jogging)${ends('now', 'today', 'tomorrow', 'with')}`,
    (m) => `${m[1]} ${m[2]}`,
    'Bei „go shopping“ und „go jogging“ steht kein „to“.',
    'Ich gehe einkaufen.', 'I am going shopping.'),

  rule('borrow',
    `(can|could|will|would) you borrow me${AFTER}`,
    (m) => `${m[1]} you lend me`,
    'Wer etwas verleiht, sagt „lend“; „borrow“ heißt „sich etwas leihen“.',
    'Kannst du mir einen Stift leihen?', 'Can you lend me a pen?'),

  rule('explain',
    `((?:can|could|will|would) you (?:please )?|please )explain (me|us) (?:(it|this|that)${ends('please')}|(the|how|what|why|your)${AFTER})`,
    (m) => (m[3] ? `${m[1]}explain ${m[3]} to ${m[2]}` : `${m[1]}explain to ${m[2]} ${m[4]}`),
    'Bei „explain“ braucht die Person ein „to“: „explain to me“.',
    'Kannst du mir das erklären?', 'Can you explain that to me?'),

  rule('depend-of',
    // Not "it depends, of course".
    `(depends|depend|depending) of (the|my|your|what|how|where|if|who|this)${AFTER}`,
    (m) => `${m[1]} on ${m[2]}`,
    'Nach „depend“ kommt „on“.',
    'Das hängt vom Wetter ab.', 'It depends on the weather.'),

  rule('uncountable',
    `(?:(some|any|more|many|the|your|my|these|good) (information|advice)s|(?:an|one) information${ends('about')})`,
    (m) => {
      if (!m[1]) return 'some information';
      const many = { many: 'a lot of', these: 'this' }[m[1].toLowerCase()] ?? m[1];
      return `${many} ${m[2]}`;
    },
    '„information“ und „advice“ haben im Englischen keine Mehrzahl und kein „an“.',
    'Ich brauche ein paar Informationen.', 'I need some information.'),

  rule('job-article',
    `(i am|i'm|work as|works as|working as) (${JOBS})${ends('and', 'at', 'in')}`,
    (m) => `${m[1]} ${/^[aeiou]/i.test(m[2]) ? 'an' : 'a'} ${m[2].toLowerCase()}`,
    'Vor einem Beruf steht im Englischen „a“ oder „an“.',
    'Ich arbeite als Lehrkraft.', 'I work as a teacher.'),

  rule('more-better',
    `(is|it's|that's|much) more (better|easier|bigger|cheaper|nicer|faster)${ends('than', 'for')}`,
    (m) => `${m[1]} ${m[2]}`,
    '„better“, „easier“ und Co. sind schon gesteigert, „more“ fällt weg.',
    'Das ist viel besser.', 'That is much better.'),

  rule('third-person',
    `${FIRST}(he|she|my (?:brother|sister|mother|father|mum|mom|dad|friend|boss|son|daughter|husband|wife|partner)) `
      + `(?:(have)(?= (?:a(?! (?:nice|good|great|lovely|safe|wonderful|happy))|an|the|two|three|no|to) )|(live)${then('in', 'near', 'with')}`
      + `|(work)${then('in', 'at', 'as', 'for')}|(go)${then('to')})`,
    (m) => `${m[1]} ${form({ have: 'has', live: 'lives', work: 'works', go: 'goes' }, m[2] ?? m[3] ?? m[4] ?? m[5])}`,
    'Bei „he“, „she“ oder einer einzelnen Person bekommt das Verb ein „s“ (aus „have“ wird „has“).',
    'Meine Schwester wohnt in London.', 'My sister lives in London.'),

  rule('modal-to',
    // Only at the start: "I do what I can to help" is right.
    `${FIRST}((?:i|we|you) (?:can|must|should)|can (?:i|you)) to (swim|go|speak|come|cook|drive|pay|order|help|play|see|have|get|ski|dance|sing)${AFTER}`,
    (m) => `${m[1]} ${m[2]}`,
    'Nach „can“, „must“ und „should“ steht das Verb ohne „to“.',
    'Ich kann schwimmen.', 'I can swim.'),

  rule('want-to',
    // "I need order in my life" is right: ordering needs a thing to order.
    `${FIRST}((?:i|we) (?:want|need|would like)|i'd like) (?:(pay)${ends('by', 'with', 'now', 'please')}`
      + `|(order|buy)${then('a', 'an', 'some')}|(go)${ends('home', 'now', 'to')})`,
    (m) => `${m[1]} to ${m[2] ?? m[3] ?? m[4]}`,
    'Nach „want“, „need“ und „would like“ kommt „to“ vor dem Verb.',
    'Ich möchte bezahlen.', 'I would like to pay.'),

  rule('past-time',
    '(i|we) have (seen|met|watched|visited|bought|eaten|done|called) (him|her|it|them|(?:a|an|the|my|your) [\\p{L}-]+) '
      + `(yesterday|last (?:night|week|weekend|month|year))${ends()}`,
    (m) => `${m[1]} ${form({ seen: 'saw', met: 'met', watched: 'watched', visited: 'visited', bought: 'bought', eaten: 'ate', done: 'did', called: 'called' }, m[2])} ${m[3]} ${m[4]}`,
    'Bei „yesterday“ oder „last …“ steht die einfache Vergangenheit ohne „have“.',
    'Ich habe den Film gestern gesehen.', 'I saw the film yesterday.'),

  rule('handy',
    `(my|your) handy(?=${STOP}| number${AFTER}| is (?:broken|dead|empty|off)${AFTER})`,
    (m) => `${m[1]} phone`,
    '„handy“ heißt auf Englisch „praktisch“ – das Telefon ist „phone“ oder „mobile“.',
    'Mein Handy ist kaputt.', 'My phone is broken.'),
];

// Words that are written with a capital wherever they stand.
const tidy = (words) => words
  .replace(/(?<![\p{L}'])i(?![\p{L}])/gu, 'I')
  .replace(new RegExp(`${BEFORE}(${WEEKDAY}|january|february|april|june|july|august|september|october|november|december|english)${AFTER}`, 'giu'), capital);

// "may" and "march" are also verbs: a capital only as a month.
const months = (words) => words.replace(/(since) (march|may)(?![\p{L}])/giu, (all, word, month) => `${word} ${capital(month.toLowerCase())}`);

/**
 * One typical mistake of German speakers in the message, or null:
 * { id, wrong, right, why }.
 */
export function correct(text) {
  const said = String(text).normalize('NFC').replace(/[‘’´`]/g, "'").replace(/\s+/g, ' ').trim();
  for (const { id, pattern, right, why } of RULES) {
    const m = said.match(pattern);
    if (!m) continue;
    // "Yes I am, doctor" without its comma is an answer to a doctor, not a job.
    if (id === 'job-article' && /^(?:yes|no),? (?:i am|i'm|im) (?:doctor|nurse|waiter|waitress)[.!?]?$/i.test(said)) continue;
    const wrong = m[0].trim();
    // The learner's capitals may be anywhere: start from small letters, but keep names.
    const parts = m.map((part) => part?.toLowerCase());
    let fixed = months(tidy(right(parts, m)));
    if (/(?:^|[.!?])\s*$/.test(said.slice(0, m.index))) fixed = capital(fixed);
    return { id, wrong, right: fixed, why: typeof why === 'function' ? why(parts) : why };
  }
  return null;
}

// ------------------------------------------------------------------ afterwards

const plain = (text) => ` ${String(text).toLowerCase().replace(/[‘’´`]/g, "'")
  .replace(/(?<!\p{L})i'm(?!\p{L})/gu, 'i am').replace(/'ll(?!\p{L})/gu, ' will').replace(/'ve(?!\p{L})/gu, ' have')
  .replace(/(?<!\p{L})i'd(?!\p{L})/gu, 'i would').replace(/(?<!\p{L})(what|that|it|here)'s(?!\p{L})/gu, '$1 is')
  .replace(/n't(?!\p{L})/gu, ' not').replace(/(?<!\p{L})center(?!\p{L})/gu, 'centre')
  .replace(/[^\p{L}\p{N}'…]+/gu, ' ').trim()} `;

// Is the phrase in the message? "…" stands for words of one's own.
function uses(turn, phrase) {
  const said = plain(turn);
  let from = 0;
  return plain(phrase).split('…').map((part) => part.trim()).filter(Boolean).every((part) => {
    const at = said.indexOf(` ${part} `, from);
    from = at + part.length + 1;
    return at >= 0;
  });
}

const GERMAN = /[äöüß]|(?<!\p{L})(ich|nicht|und|ist|das|ein|eine|wie|bitte|danke|nein|kein|keine|mir|mich|weiß|möchte|habe)(?!\p{L})/giu;
const ENGLISH = /(?<!\p{L})(i|i'm|the|a|is|it|you|yes|no|please|thanks|thank|my|can|have|what|how|where|do|to|and|hello|hi|ok|okay|bye|goodbye|good|fine|sure|sorry)(?!\p{L})/giu;
const inEnglish = (turn) => /\p{L}/u.test(turn)
  && (String(turn).match(GERMAN)?.length ?? 0) <= (String(turn).match(ENGLISH)?.length ?? 0);

// „x“, „ja“ or „Kaffee“ is no English answer: it takes a word that is known
// to be English, one of those above or one of the scene's own sentences.
const bare = (text) => plain(text).trim().split(' ').filter(Boolean);
function knownEnglish(turn, played) {
  const own = new Set(played ? [played.opening, ...played.phrases.map(({ en }) => en)].flatMap(bare) : []);
  return String(turn).match(ENGLISH) !== null || bare(turn).some((word) => own.has(word));
}

// The scene's sentences that the learner's own messages contained.
export const usedPhrases = (played, turns) => played.phrases.filter(({ en }) => turns.some((turn) => uses(turn, en)));

// How many of the messages were in English.
export const englishReplies = (turns, played) => turns.filter((turn) => inEnglish(turn) && knownEnglish(turn, played)
  && !/^(yes|yeah|yep|no|nope|ok|okay|sure|good|fine)$/.test(bare(turn).join(' '))).length; // a nod is not yet speaking

// Words a beginner is likely to use. Up to 12 only a message made mostly of
// such words, or of the scene's own, goes to the model.
const BEGINNER = new Set(('a am an and are at be big bit but by can cat come dad day did do dog down drink eat eight fine five '
  + 'for four from fun get go good got green had has have he hello help her here hi him his home how i i\'m in is it its '
  + 'juice know like little look love make me mum my name new nine no not now of on one or our out play please red run '
  + 'say see seven she six small so some sorry ten thank thanks that the their them then there they this three time to '
  + 'too two up us very want was we well what when where which who why will with yes you your yeah ok okay bye goodbye '
  + 'apple banana orange water milk tea coffee cake bread cheese egg fish meat rice soup salad pizza ice cream sandwich '
  + 'chocolate fruit vegetable food hungry thirsty book pen pencil school teacher friend family mother father sister '
  + 'brother baby boy girl man woman house room bed table chair door window garden park zoo shop street car bus train '
  + 'bike ball game toy bird horse cow pig sheep lion tiger elephant monkey rabbit mouse blue yellow black white pink '
  + 'brown happy sad tired cold hot nice great cool old young long short fast slow swim read write sing dance jump walk '
  + 'sleep buy pay cost much many more money euro pound ticket left right straight next near far monday tuesday '
  + 'wednesday thursday friday saturday sunday today tomorrow yesterday morning evening night summer winter favourite '
  + 'favorite colour color animal pet hobby football music hat shirt shoes dress jacket jeans size try take give show '
  + 'find open close stop wait sit stand would could should am are was were been').split(' '));

/** Would this pass as English said in the scene? */
export function spokenEnglish(turn, played) {
  const own = new Set(played ? [played.opening, ...played.phrases.map(({ en }) => en)].flatMap(bare) : []);
  const words = bare(turn);
  const known = words.filter((word) => BEGINNER.has(word) || own.has(word)).length;
  return known > 0 && known * 2 >= words.length;
}

/**
 * What to say when a scene is over: { good, tip, cards }. turns are the
 * learner's messages, own the sentences (in English) that were said without
 * having been asked for with „Hilf mir“; left out: all of them.
 */
export function summary(played, turns, own = null) {
  const used = usedPhrases(played, turns);
  const mine = own ? used.filter(({ en }) => own.has(en)) : used;
  const replies = englishReplies(turns, played);
  let good;
  if (mine.length) good = `Du hast „${mine[0].en}“ benutzt – das passt genau in diese Situation.`;
  else if (used.length) good = `Du hast „${used[0].en}“ mit Hilfe gesagt. Vielleicht klappt es beim nächsten Mal ganz allein.`;
  else if (replies > 1) good = `Du hast ${replies}-mal auf Englisch geantwortet und das Gespräch weitergeführt.`;
  else if (replies === 1) good = 'Du hast auf Englisch geantwortet – der Anfang ist gemacht.';
  else good = 'Du hast dir die Szene angesehen. Du kannst sie jederzeit noch einmal spielen.';

  const tip = turns.map(correct).find(Boolean) ?? null;
  // First the phrases not used yet; those with a gap make poor cards.
  const phrases = played.phrases.filter(({ en }) => !en.includes('…'))
    .sort((a, b) => mine.includes(a) - mine.includes(b))
    .slice(0, tip ? 1 : 2);
  const cards = [...(tip ? [RULES.find((each) => each.id === tip.id).card] : []), ...phrases]
    .map(({ de, en }) => ({ de, en }));
  return { good, tip, cards };
}

// ------------------------------------------------------------------ review

const pad = (number) => String(number).padStart(2, '0');
const dayAfter = (now, plus = 0) => {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + plus);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
const same = (a, b) => plain(a.en) === plain(b.en);

export function addCards(cards, found, now = new Date()) {
  const list = cards.slice();
  for (const { de, en } of found) {
    if (list.some((known) => same(known, { en }))) continue;
    list.push({ de, en, step: 0, due: dayAfter(now, INTERVALS[0]) });
  }
  // Full: the ones added longest ago make room.
  return list.slice(-MAX_CARDS);
}

export function dueCards(cards, now = new Date()) {
  const today = dayAfter(now);
  return cards.filter((card) => card.due <= today).sort((a, b) => a.due.localeCompare(b.due)).slice(0, MAX_DUE);
}

export function review(cards, card, knew, now = new Date()) {
  return cards.flatMap((each) => {
    if (!same(each, card)) return [each];
    const step = knew ? each.step + 1 : 0;
    return step < INTERVALS.length ? [{ ...each, step, due: dayAfter(now, INTERVALS[step]) }] : [];
  });
}
