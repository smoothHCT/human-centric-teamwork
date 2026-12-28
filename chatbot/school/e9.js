// Quelle: https://www.lehrplanplus.bayern.de/fachlehrplan/realschule/9/englisch (gelesen am 28.12.2026; ohne Hören und Sprechen)
export default {
  year: 9,
  chapters: [
    {
      id: 'e9-1', title: 'Zeiten wiederholen', branch: '',
      stations: [
        {
          id: 'e9-1-1', title: 'Simple past oder present perfect?', friend: 'calm',
          intro: 'Im Vorstellungsgespräch erzählst du, was du gemacht hast – und was du schon kannst.',
          explain: [
            'Simple past: abgeschlossen, mit Zeitangabe wie yesterday, last week, an hour ago, in 2020.',
            'Present perfect: Bezug zu jetzt, mit ever, never, already, yet, since, for. I have lived here since 2019.',
            'Dauert etwas noch an, passt oft das present perfect progressive: I have been waiting for an hour.',
          ],
          example: { q: 'I ___ (start) my internship two weeks ago.', steps: ['„two weeks ago“ ist eine abgeschlossene Zeitangabe.', 'I started my internship two weeks ago.'] },
          tasks: [
            { q: 'I ___ my homework an hour ago.', options: ['finished', 'have finished', 'was finish'], how: '„an hour ago“: Simple past.' },
            { q: 'She ___ in this town since 2019. She still loves it.', options: ['has lived', 'lives', 'is living'], how: '„since 2019“ bis jetzt: present perfect.' },
            { q: '„Warst du schon einmal in Indien?“', options: ['Have you ever been to India?', 'Did you ever been to India?', 'Were you ever being to India?'], how: '„ever“ ohne feste Zeit: present perfect mit „been“.' },
            { q: 'We ___ Grandma last weekend.', options: ['visited', 'have visited', 'visit'], how: '„last weekend“: Simple past.' },
            { q: 'He started three hours ago and is still working. He ___ for three hours now.', options: ['has been working', 'works', 'is working'], how: 'Begonnen und noch im Gange: present perfect progressive.' },
          ],
          say: 'Mit „ago“ und „last“: simple past. Mit „since“ und „for … now“: present perfect.',
          recall: { q: 'Welche Zeit nach „yesterday“?', a: 'simple past' },
        },
        {
          id: 'e9-1-2', title: 'Vorher, währenddessen, demnächst', friend: 'witty',
          intro: '„Als wir ankamen, hatte der Film schon angefangen“ – die Reihenfolge zählt.',
          explain: [
            'Past perfect (had + past participle): Das war noch vor etwas anderem in der Vergangenheit.',
            'Past progressive (was / were + -ing): etwas lief gerade, als etwas anderes passierte.',
            'Zukunft: going to für Pläne und sichtbare Anzeichen, will für spontane Entschlüsse.',
          ],
          example: { q: 'I ___ (read) when the lights went out.', steps: ['Das Lesen lief gerade.', 'I was reading when the lights went out.'] },
          tasks: [
            { q: 'When we arrived, the film ___.', options: ['had already started', 'has already started', 'is already starting'], how: 'Vor der Ankunft: past perfect.' },
            { q: 'I ___ TV when the phone rang.', options: ['was watching', 'have watched', 'am watching'], how: 'Lief gerade: past progressive.' },
            { q: 'Look at those black clouds! It ___.', options: ['is going to rain', 'rains', 'had rained'], how: 'Sichtbares Anzeichen: going to.' },
            { q: '„Someone is at the door.“ – „OK, I ___ it.“', options: ['will get', 'had got', 'have been getting'], how: 'Spontaner Entschluss: will.' },
            { q: 'By the time I got to the station, the train ___.', options: ['had left', 'has left', 'was leave'], how: 'Der Zug fuhr vorher ab: had + left.' },
          ],
          say: 'Noch früher als früher: had + past participle.',
          recall: { q: 'Wie bildet man das past perfect?', a: 'had + past participle' },
        },
      ],
    },
    {
      id: 'e9-2', title: 'used to und be used to', branch: '',
      stations: [
        {
          id: 'e9-2-1', title: 'used to: Früher war das so', friend: 'warm',
          intro: 'Oma erzählt: Früher gab es hier ein Kino. Dafür gibt es „used to“.',
          explain: [
            '„used to“ + Grundform: früher regelmäßig oder früher wahr, heute nicht mehr. I used to play football.',
            'Fragen und Verneinung mit did: Did you use to …? I didn’t use to …',
          ],
          example: { q: '„Er hat früher viel gelesen.“', steps: ['früher, heute nicht mehr: used to', 'He used to read a lot.'] },
          tasks: [
            { q: 'My grandpa ___ smoke, but he stopped years ago.', options: ['used to', 'use to', 'is used to'], how: 'Frühere Gewohnheit: used to + Grundform.' },
            { q: 'Wie sagst du: „Früher gab es hier ein Kino.“?', options: ['There used to be a cinema here.', 'There was used to be a cinema here.', 'There used to being a cinema here.'], how: 'There used to be …' },
            { q: '„Hast du früher im Park gespielt?“', options: ['Did you use to play in the park?', 'Do you used to play in the park?', 'Were you use to play in the park?'], how: 'Frage: Did + Subjekt + use to.' },
            { q: 'I ___ like spinach, but now I love it.', options: ['didn’t use to', 'didn’t used', 'wasn’t used'], how: 'Verneinung: didn’t use to.' },
            { q: 'Was bedeutet „He used to live in Delhi.“?', options: ['Er lebte früher in Delhi, heute nicht mehr.', 'Er ist daran gewöhnt, in Delhi zu leben.', 'Er lebt normalerweise in Delhi.'], how: 'used to + Grundform = früher einmal.' },
          ],
          say: '„used to do“ = früher getan, heute nicht mehr.',
          recall: { q: '„Ich habe früher getanzt.“ auf Englisch?', a: 'I used to dance.' },
        },
        {
          id: 'e9-2-2', title: 'be used to und get used to', friend: 'brave',
          intro: 'Linksverkehr in Australien: erst komisch, dann gewöhnt man sich daran.',
          explain: [
            '„be used to“ = gewohnt sein; „get used to“ = sich gewöhnen an.',
            'Danach steht ein Nomen oder die -ing-Form: I’m used to getting up early. She got used to the heat.',
          ],
          example: { q: '„Ich bin es gewohnt, zu Fuß zu gehen.“', steps: ['gewohnt sein: be used to', 'Danach -ing: I’m used to walking.'] },
          tasks: [
            { q: 'I’m used to ___ up early.', options: ['getting', 'get', 'got'], how: 'be used to + -ing.' },
            { q: 'At first driving on the left was strange, but she soon ___ it.', options: ['got used to', 'used to', 'was use to'], how: 'sich gewöhnen an: get used to.' },
            { q: 'They aren’t used to ___ spicy food.', options: ['eating', 'eat', 'ate'], how: 'be used to + -ing.' },
            { q: 'Welcher Satz heißt: „Ich bin an den Lärm gewöhnt.“?', options: ['I’m used to the noise.', 'I used to the noise.', 'I use to the noise.'], how: 'Mit Form von „be“: I’m used to + Nomen.' },
            { q: 'Will you get used to ___ a school uniform?', options: ['wearing', 'wear', 'wore'], how: 'get used to + -ing.' },
          ],
          say: 'Mit „be“ oder „get“ davor folgt nach „used to“ die -ing-Form.',
          recall: { q: 'Was folgt auf „be used to“: Grundform oder -ing?', a: '-ing (oder ein Nomen)' },
        },
      ],
    },
    {
      id: 'e9-3', title: 'So do I, neither do I', branch: '',
      stations: [
        {
          id: 'e9-3-1', title: '„Ich auch“ und „ich auch nicht“', friend: 'cheerful',
          intro: 'Jemand sagt „I love curry“ – und du willst kurz sagen: Ich auch!',
          explain: [
            'Auf einen bejahten Satz: So + Hilfsverb + Subjekt. I’m hungry. – So am I.',
            'Auf einen verneinten Satz: Neither oder Nor + Hilfsverb + Subjekt. I can’t ski. – Neither can I.',
            'Ohne Hilfsverb im Satz nimmst du do / does / did: I like it. – So do I.',
          ],
          example: { q: 'I don’t eat meat. – Du auch nicht.', steps: ['Verneinter Satz: Neither.', 'Hilfsverb do, dann Subjekt: Neither do I.'] },
          tasks: [
            { q: '„I like curry.“ – Du auch:', options: ['So do I.', 'So am I.', 'So like I.'], how: 'Kein Hilfsverb im Satz, Simple present: do.' },
            { q: '„I’m tired.“ – Du auch:', options: ['So am I.', 'So do I.', 'Neither am I.'], how: '„am“ wird wiederholt.' },
            { q: '„I don’t like spiders.“ – Du auch nicht:', options: ['Neither do I.', 'So do I.', 'Neither don’t I.'], how: 'Neither ist schon verneint, danach „do“ ohne n’t.' },
            { q: '„I can’t swim.“ – Du auch nicht:', options: ['Nor can I.', 'Nor do I.', 'Neither I can.'], how: 'Nor + Hilfsverb „can“ + Subjekt.' },
            { q: 'Was bedeutet „So do I.“ als Antwort?', options: ['Ich auch.', 'Ich auch nicht.', 'So mache ich das.'], how: 'So + Hilfsverb + I = ich auch.' },
          ],
          say: 'Ja-Satz: So … Nein-Satz: Neither … Das Hilfsverb kommt vor das Subjekt.',
          recall: { q: '„I’m not ready.“ – „Ich auch nicht.“?', a: 'Neither am I.' },
        },
        {
          id: 'e9-3-2', title: 'Das passende Hilfsverb finden', friend: 'witty',
          intro: 'have, was, will: Die Antwort spiegelt die Zeit des ersten Satzes.',
          explain: [
            'Das Hilfsverb der Antwort passt zum ersten Satz: have → So have I; was → So was I; will → So will I.',
            'Simple past ohne Hilfsverb → did: We won. – So did we.',
          ],
          example: { q: 'She has finished. – Tom auch.', steps: ['Hilfsverb im Satz: has.', 'So has Tom.'] },
          tasks: [
            { q: '„I’ve been to Australia.“ – Du auch:', options: ['So have I.', 'So did I.', 'So am I.'], how: 'Hilfsverb „have“ wiederholen.' },
            { q: '„We went to the concert.“ – Ihr auch:', options: ['So did we.', 'So have we.', 'So were we.'], how: 'Simple past: did.' },
            { q: '„She wasn’t at school.“ – „___ Tom.“', options: ['Neither was', 'So was', 'Neither did'], how: 'Verneint und Hilfsverb „was“.' },
            { q: '„I’ll never do that again.“ – Du auch nicht:', options: ['Neither will I.', 'So will I.', 'Neither do I.'], how: '„never“ verneint: Neither, Hilfsverb „will“.' },
            { q: '„My parents have got a dog.“ – „___ mine.“', options: ['So have', 'So are', 'Neither have'], how: 'Bejaht, Hilfsverb „have“.' },
          ],
          say: 'Höre auf das Hilfsverb im ersten Satz – es kommt in der Antwort wieder.',
          recall: { q: '„He can cook.“ – „Ich auch.“?', a: 'So can I.' },
        },
      ],
    },
    {
      id: 'e9-4', title: 'Reported speech: Aussagen und Fragen', branch: '',
      stations: [
        {
          id: 'e9-4-1', title: 'Weitersagen, was jemand gesagt hat', friend: 'calm',
          intro: '„Sie hat gesagt, sie kommt nicht.“ Weitersagen musst du oft.',
          explain: [
            'Steht das Einleitungsverb in der Vergangenheit (said, told), rückt die Zeit zurück: am → was, have → had, will → would, saw → had seen.',
            'say (that) … / tell someone (that) …: He said he was ill. He told me he was ill.',
            'Auch Wörter ändern sich: yesterday → the day before, tomorrow → the next day.',
          ],
          example: { q: 'Ben: „I work at a bank.“ Berichte.', steps: ['Zeit zurück: work → worked, I → he.', 'Ben said he worked at a bank.'] },
          tasks: [
            { q: 'Sam: „I am hungry.“ → Sam said he ___ hungry.', options: ['was', 'has', 'were'], how: 'am → was.' },
            { q: 'Kim: „I have finished.“ → Kim said she ___ finished.', options: ['had', 'were', 'did'], how: 'have → had.' },
            { q: '„We will call you.“ → They said they ___ call me.', options: ['would', 'were', 'had'], how: 'will → would.' },
            { q: 'On Monday: „I saw it yesterday.“ A week later: He said he had seen it ___.', options: ['the day before', 'tomorrow', 'the next day'], how: 'yesterday → the day before.' },
            { q: 'Lisa: „I can’t come.“ Wie berichtest du das?', options: ['Lisa told me she couldn’t come.', 'Lisa said me she couldn’t come.', 'Lisa told that she couldn’t come me.'], how: 'tell + Person, say ohne Person.' },
          ],
          say: 'say ohne Person, tell mit Person – und die Zeit rückt zurück.',
          recall: { q: 'Was wird aus „will“ in der reported speech?', a: 'would' },
        },
        {
          id: 'e9-4-2', title: 'Fragen weitergeben', friend: 'cheerful',
          intro: 'Nach dem Bewerbungsgespräch willst du erzählen, was man dich gefragt hat.',
          explain: [
            'Berichtete Fragen haben die Wortstellung eines Aussagesatzes, ohne do / does / did: He asked where I lived.',
            'Ja-Nein-Fragen mit if oder whether: She asked if I liked tea.',
          ],
          example: { q: '„Do you have a CV?“ Berichte.', steps: ['Ja-Nein-Frage: if.', 'She asked if I had a CV.'] },
          tasks: [
            { q: '„Where do you live?“ → He asked me where ___.', options: ['I lived', 'did I live', 'do I live'], how: 'Fragewort + Subjekt + Verb, Zeit zurück.' },
            { q: '„Do you like tea?“ → She asked ___ I liked tea.', options: ['if', 'that', 'what'], how: 'Ja-Nein-Frage: if.' },
            { q: '„What time is it?“ → He asked what time ___.', options: ['it was', 'was it', 'it be'], how: 'Erst Subjekt, dann Verb.' },
            { q: 'Mum: „Have you done your homework?“ Berichte:', options: ['Mum asked whether I had done my homework.', 'Mum asked whether had I done my homework.', 'Mum asked that I had done my homework.'], how: 'whether + Subjekt + had + past participle.' },
            { q: '„Why are you laughing?“ → The teacher asked us why ___.', options: ['we were laughing', 'were we laughing', 'we did laughing'], how: 'are → were, Subjekt vor dem Verb.' },
          ],
          say: 'In berichteten Fragen steht das Subjekt vor dem Verb.',
          recall: { q: 'Womit berichtest du eine Ja-Nein-Frage?', a: 'if oder whether' },
        },
      ],
    },
    {
      id: 'e9-5', title: 'Bitten berichten, have something done, be said to', branch: '',
      stations: [
        {
          id: 'e9-5-1', title: 'Befehle und Bitten berichten', friend: 'brave',
          intro: '„Der Chef hat gesagt, ich soll warten.“ So berichtest du Anweisungen.',
          explain: [
            'Aufforderungen: tell someone to do. „Wait!“ → He told me to wait.',
            'Bitten: ask someone to do. „Please help me.“ → She asked me to help her.',
            'Verbote: not to. „Don’t run!“ → He told us not to run.',
          ],
          example: { q: 'Teacher: „Don’t use your phones.“', steps: ['Verbot: told … not to.', 'The teacher told us not to use our phones.'] },
          tasks: [
            { q: '„Close the door!“ → Dad told me ___ the door.', options: ['to close', 'close', 'that close'], how: 'tell someone to + Grundform.' },
            { q: '„Don’t touch it!“ → She told us ___ it.', options: ['not to touch', 'to not touching', 'don’t touch'], how: 'Verbot: not to + Grundform.' },
            { q: '„Please help me.“ → He asked me ___ him.', options: ['to help', 'help', 'helping'], how: 'ask someone to + Grundform.' },
            { q: '„Could you wait, please?“ → She ___ me to wait.', options: ['asked', 'said', 'spoke'], how: 'Höfliche Bitte: asked me to.' },
            { q: '„Don’t be late!“ → The coach told them ___ late.', options: ['not to be', 'not being', 'not be'], how: 'not to + be.' },
          ],
          say: 'told me to …, told me not to …, asked me to …',
          recall: { q: '„Don’t go!“ → He told me …', a: 'not to go.' },
        },
        {
          id: 'e9-5-2', title: 'have something done und be said to', friend: 'warm',
          intro: 'Beim Friseur schneidest du nicht selbst: Du lässt schneiden.',
          explain: [
            '„etwas machen lassen“: have + Sache + past participle. I had my phone repaired.',
            '„be said to“ + Grundform: man sagt, dass … He is said to be rich.',
          ],
          example: { q: '„Wir lassen das Haus streichen.“', steps: ['have + Sache + past participle', 'We are having the house painted.'] },
          tasks: [
            { q: 'Welcher Satz heißt: „Ich lasse mir die Haare schneiden.“?', options: ['I’m having my hair cut.', 'I’m cutting my hair.', 'I’m having cut my hair.'], how: 'Die Sache steht vor dem past participle „cut“.' },
            { q: 'We had our car ___ last week.', options: ['repaired', 'repair', 'repairing'], how: 'have something done: past participle.' },
            { q: 'Was bedeutet „She had her photo taken.“?', options: ['Sie ließ ein Foto von sich machen.', 'Sie hat selbst ein Foto gemacht.', 'Sie hat jemand anderen fotografiert.'], how: 'had + Sache + participle = machen lassen.' },
            { q: 'The company is said ___ very successful.', options: ['to be', 'be', 'being'], how: 'be said to + Grundform.' },
            { q: 'Was bedeutet „He is said to be rich.“?', options: ['Man sagt, er sei reich.', 'Er sagt, er sei reich.', 'Man befiehlt ihm, reich zu werden.'], how: 'be said to = angeblich, man sagt.' },
          ],
          say: 'Lassen: have + Sache + past participle.',
          recall: { q: '„Er lässt sein Rad reparieren.“?', a: 'He has his bike repaired.' },
        },
      ],
    },
    {
      id: 'e9-6', title: 'Berufs- und Arbeitswelt', branch: '',
      stations: [
        {
          id: 'e9-6-1', title: 'Praktikum und Bewerbung', friend: 'brave',
          intro: 'Ein Praktikum im Ausland beginnt mit einer guten Bewerbung.',
          explain: [
            'Wörter: internship (Praktikum), CV / résumé (Lebenslauf), job interview, strengths and weaknesses.',
            'Brief: Dear Sir or Madam, … I would like to apply for … Yours faithfully, (Name unbekannt).',
            'Kennst du den Namen: Dear Mr Green, … Yours sincerely,',
          ],
          example: { q: '„Ich interessiere mich für die Stelle.“', steps: ['sich interessieren für: be interested in', 'I am interested in the job.'] },
          tasks: [
            { q: 'Was ist ein „CV“?', options: ['ein Lebenslauf', 'ein Arbeitsvertrag', 'ein Zeugnis'], how: 'CV = curriculum vitae, amerikanisch „résumé“.' },
            { q: 'I would like to apply ___ the internship.', options: ['for', 'at', 'of'], how: 'apply for = sich bewerben um.' },
            { q: 'Du kennst den Namen nicht. Welche Anrede passt?', options: ['Dear Sir or Madam,', 'Hello dear people,', 'Dear Mister or Woman,'], how: 'Förmlich: Dear Sir or Madam.' },
            { q: 'Welcher Schluss passt zu „Dear Sir or Madam,“?', options: ['Yours faithfully,', 'Yours friendly,', 'With friendly greetings,'], how: 'Ohne Namen: Yours faithfully.' },
            { q: '„What are your strengths?“ Wonach wirst du gefragt?', options: ['nach deinen Stärken', 'nach deinen Schwächen', 'nach deinem Wunschgehalt'], how: 'strength = Stärke, weakness = Schwäche.' },
          ],
          say: 'apply for a job, send a CV, prepare for the interview.',
          recall: { q: '„sich um eine Stelle bewerben“?', a: 'to apply for a job' },
        },
        {
          id: 'e9-6-2', title: 'Basic Business English', friend: 'calm',
          intro: 'Am Telefon und in E-Mails im Büro helfen feste Wendungen.',
          explain: [
            'Telefon: Could I speak to …? Hold the line, please. Can I take a message?',
            'E-Mail: Please find attached … I look forward to hearing from you.',
            'Wirtschaft: customer (Kunde), invoice (Rechnung), order (Bestellung), stock exchange (Börse).',
          ],
          example: { q: '„Im Anhang finden Sie meinen Lebenslauf.“', steps: ['Feste Wendung: Please find attached …', 'Please find attached my CV.'] },
          tasks: [
            { q: 'Was bedeutet am Telefon „Hold the line, please.“?', options: ['Bitte bleiben Sie am Apparat.', 'Bitte legen Sie auf.', 'Bitte stellen Sie sich in die Reihe.'], how: 'line = Leitung.' },
            { q: 'Du möchtest eine Nachricht hinterlassen:', options: ['Can I leave a message?', 'Can I let a message?', 'Can I stay a message?'], how: 'leave a message = eine Nachricht hinterlassen.' },
            { q: 'Was ist eine „invoice“?', options: ['eine Rechnung', 'eine Einladung', 'eine Bewerbung'], how: 'invoice = Rechnung für Ware oder Leistung.' },
            { q: 'Was bedeutet „to attach a file“?', options: ['eine Datei anhängen', 'eine Datei angreifen', 'eine Datei löschen'], how: 'attachment = Anhang.' },
            { q: 'I look forward to ___ from you.', options: ['hearing', 'hear', 'heard'], how: 'Nach „look forward to“ steht -ing.' },
          ],
          say: 'Merke als Ganzes: I look forward to hearing from you.',
          recall: { q: 'Was heißt „customer“?', a: 'Kundin oder Kunde' },
        },
      ],
    },
    {
      id: 'e9-7', title: 'Leben im digitalen Zeitalter', branch: '',
      stations: [
        {
          id: 'e9-7-1', title: 'Netz, Apps und soziale Netzwerke', friend: 'cheerful',
          intro: 'Über Handy und Netz reden alle – auch auf Englisch.',
          explain: [
            'download / upload, password, account, social network, screen time.',
            'Risiken: cyberbullying, fake news, data protection (Datenschutz).',
          ],
          example: { q: '„Ich verbringe zu viel Zeit am Handy.“', steps: ['Zeit verbringen: spend time', 'I spend too much time on my phone.'] },
          tasks: [
            { q: 'Was tust du, wenn du eine App „downloadest“?', options: ['sie auf dein Gerät herunterladen', 'etwas von deinem Gerät ins Netz hochladen', 'sie vom Gerät löschen'], how: 'download = herunterladen, upload = hochladen.' },
            { q: 'A secret word that protects your account is a ___.', options: ['password', 'username', 'nickname'], how: 'Nur das password ist geheim.' },
            { q: 'Was ist „cyberbullying“?', options: ['jemanden über digitale Medien gezielt fertigmachen', 'in einem Onlinespiel gewinnen', 'ein Virus auf dem Computer'], how: 'bully = schikanieren.' },
            { q: 'I spend too much time ___ my phone.', options: ['on', 'at', 'by'], how: 'on my phone = am Handy.' },
            { q: 'Don’t believe everything you ___ online.', options: ['read', 'lecture', 'lesson'], how: 'read = lesen; lecture = Vorlesung, lesson = Unterrichtsstunde.' },
          ],
          say: 'Think before you post: Erst denken, dann teilen.',
          recall: { q: 'Was heißt „hochladen“?', a: 'to upload' },
        },
        {
          id: 'e9-7-2', title: 'Phrasal verbs und Wendungen', friend: 'witty',
          intro: '„put up with“, „bear in mind“ – solche Päckchen machen dein Englisch natürlich.',
          explain: [
            'Phrasal verbs: log on / log off (an- und abmelden), look up (nachschlagen), run out of (ausgehen), put up with (ertragen).',
            'Feste Wendungen: bear in mind (bedenken), make a decision (eine Entscheidung treffen).',
          ],
          example: { q: '„Uns ist die Milch ausgegangen.“', steps: ['ausgehen, keine mehr haben: run out of', 'We’ve run out of milk.'] },
          tasks: [
            { q: 'I can’t put up ___ this noise any longer.', options: ['with', 'by', 'on'], how: 'put up with = ertragen.' },
            { q: 'Please bear in ___ that the shop closes at six.', options: ['mind', 'head', 'brain'], how: 'bear in mind = bedenken.' },
            { q: 'Was bedeutet „to log off“?', options: ['sich abmelden', 'sich anmelden', 'den Akku laden'], how: 'log on = anmelden, log off = abmelden.' },
            { q: 'Could you look ___ the word in an online dictionary?', options: ['up', 'after', 'down'], how: 'look up = nachschlagen.' },
            { q: 'Oh no, we’ve run out ___ data.', options: ['of', 'from', 'off'], how: 'run out of = aufgebraucht haben.' },
          ],
          say: 'Lerne phrasal verbs mit einem ganzen Beispielsatz.',
          recall: { q: 'Was heißt „put up with“?', a: 'etwas ertragen' },
        },
      ],
    },
    {
      id: 'e9-8', title: 'Commonwealth: Indien und Australien', branch: '',
      stations: [
        {
          id: 'e9-8-1', title: 'India', friend: 'warm',
          intro: 'Englisch ist in Indien Alltag – im Büro, an der Uni und in der IT.',
          explain: [
            'India was a British colony until 1947. Capital: New Delhi.',
            'Most people are Hindus. Bangalore is a centre of the IT industry. There is a big gap between rich and poor.',
          ],
          example: { q: '„Indien wurde 1947 unabhängig.“', steps: ['unabhängig werden: become independent', 'India became independent in 1947.'] },
          tasks: [
            { q: 'India was a British ___ until 1947.', options: ['colony', 'capital', 'continent'], how: 'colony = Kolonie.' },
            { q: 'The capital of India is ___.', options: ['New Delhi', 'Mumbai', 'Kolkata'], how: 'Mumbai ist sehr groß, Hauptstadt ist New Delhi.' },
            { q: 'Most people in India are ___.', options: ['Hindus', 'Buddhists', 'Christians'], how: 'Der Hinduismus ist die größte Religion.' },
            { q: 'Bangalore is famous for its ___ industry.', options: ['IT', 'skiing', 'whaling'], how: 'IT = information technology.' },
            { q: 'In India there is a big ___ between rich and poor.', options: ['gap', 'hole', 'break'], how: 'the gap between rich and poor = die Kluft.' },
          ],
          say: 'the gap between rich and poor – eine Wendung, die du oft brauchst.',
          recall: { q: 'Wann wurde Indien unabhängig?', a: '1947' },
        },
        {
          id: 'e9-8-2', title: 'Australia', friend: 'brave',
          intro: 'Weihnachten am Strand? In Australien ganz normal.',
          explain: [
            'Aboriginal peoples have lived in Australia for many thousands of years. The British arrived in the 18th century and sent convicts there.',
            'Capital: Canberra. The dry inland is called the outback. Seasons are the other way round.',
          ],
          example: { q: '„Die Jahreszeiten sind umgekehrt.“', steps: ['umgekehrt: the other way round', 'The seasons are the other way round.'] },
          tasks: [
            { q: 'The capital of Australia is ___.', options: ['Canberra', 'Sydney', 'Melbourne'], how: 'Sydney ist bekannter, Hauptstadt ist Canberra.' },
            { q: 'The first people who lived in Australia were ___.', options: ['Aboriginal peoples', 'Maori', 'Inuit'], how: 'Maori leben in Neuseeland, Inuit im Norden Amerikas.' },
            { q: 'The dry and lonely inland of Australia is called the ___.', options: ['outback', 'backyard', 'outside'], how: 'outback = das Landesinnere.' },
            { q: 'When it is summer in Germany, it is ___ in Australia.', options: ['winter', 'summer', 'spring'], how: 'Australien liegt auf der Südhalbkugel.' },
            { q: 'In the 18th century Britain sent ___ to Australia.', options: ['convicts', 'astronauts', 'knights'], how: 'convict = Sträfling.' },
          ],
          say: 'Down under: outback, Canberra and summer at Christmas.',
          recall: { q: 'Was ist das „outback“?', a: 'das trockene Landesinnere Australiens' },
        },
      ],
    },
  ],
};
