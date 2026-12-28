// Quelle: https://www.lehrplanplus.bayern.de/fachlehrplan/realschule/8/englisch (gelesen am 28.12.2026; ohne Hören und Sprechen)
export default {
  year: 8,
  chapters: [
    {
      id: 'e8-1', title: 'Pronomen: myself und each other', branch: '',
      stations: [
        {
          id: 'e8-1-1', title: 'myself, yourself, himself', friend: 'warm',
          intro: 'Wenn du stolz erzählst, dass du etwas ganz allein gebaut hast, brauchst du „myself“.',
          explain: [
            'Reflexivpronomen: myself, yourself, himself, herself, itself, ourselves, yourselves, themselves. Sie zeigen auf das Subjekt zurück: She hurt herself.',
            'Sie können auch betonen: I made it myself. (Ich habe es selbst gemacht.)',
            'Viele deutsche Verben mit „sich“ brauchen im Englischen keins: sich fühlen = feel, sich treffen = meet, sich erinnern = remember.',
          ],
          example: { q: 'Setze ein: He taught ___ to play the guitar.', steps: ['Das Subjekt ist „he“.', 'Die Handlung geht auf ihn zurück: He taught himself to play the guitar.'] },
          tasks: [
            { q: 'My brother cut ___ while he was cooking.', options: ['himself', 'hisself', 'itself'], how: 'Zu „he / my brother“ gehört „himself“. „hisself“ gibt es im Standardenglisch nicht.' },
            { q: 'We really enjoyed ___ at the beach.', options: ['ourselves', 'us', 'ourself'], how: '„enjoy oneself“ = Spaß haben; zu „we“ gehört „ourselves“.' },
            { q: 'Nobody helped Mia with the poster. She made it ___.', options: ['herself', 'himself', 'myself'], how: 'Betonung „selbst“: zu „she“ gehört „herself“.' },
            { q: 'Welcher Satz heißt: „Die Jungen fühlen sich krank.“?', options: ['The boys feel ill.', 'The boys feel themselves ill.', 'The boys feel each other ill.'], how: '„feel“ steht im Englischen ohne Reflexivpronomen.' },
            { q: 'Welcher Satz heißt: „Ich treffe mich um drei mit Tom.“?', options: ['I’m meeting Tom at three.', 'I’m meeting myself with Tom at three.', 'I’m meeting me with Tom at three.'], how: '„sich mit jemandem treffen“ = meet someone, ohne „myself“.' },
          ],
          say: 'Selbst gemacht: myself. Und „sich fühlen“ ist nur „feel“.',
          recall: { q: 'Welches Reflexivpronomen gehört zu „they“?', a: 'themselves' },
        },
        {
          id: 'e8-1-2', title: 'each other oder themselves?', friend: 'witty',
          intro: 'Zwei Freunde schreiben sich – aber bestimmt nicht jeder sich selbst.',
          explain: [
            '„each other“ heißt „einander, sich gegenseitig“: They help each other. (A hilft B und B hilft A.)',
            '„themselves“ heißt „sich selbst“: They help themselves. (Jeder hilft sich selbst.)',
          ],
          example: { q: 'Tom sees Ann and Ann sees Tom. Wie sagst du das kurz?', steps: ['Die Handlung geht gegenseitig hin und her.', 'They see each other.'] },
          tasks: [
            { q: 'Anna likes Ben, and Ben likes Anna. They like ___.', options: ['each other', 'themselves', 'himself'], how: 'Gegenseitig: „each other“.' },
            { q: 'Welcher Satz heißt: „Die Freunde schreiben sich jeden Tag.“ (gegenseitig)?', options: ['The friends text each other every day.', 'The friends text themselves every day.', 'The friends text each every day.'], how: 'Gegenseitig: „each other“, immer beide Wörter.' },
            { q: 'Was bedeutet: „The two girls looked at themselves in the mirror.“?', options: ['Jede sah sich selbst im Spiegel an.', 'Jede sah nur die andere im Spiegel an.', 'Jemand anderes sah die Mädchen an.'], how: '„themselves“ = sich selbst.' },
            { q: 'My grandparents have known ___ for fifty years.', options: ['each other', 'each others', 'other each'], how: 'Die feste Form heißt „each other“.' },
            { q: 'My friend and I often help ___ with our homework.', options: ['each other', 'each', 'us'], how: 'Wir helfen uns gegenseitig: „each other“.' },
          ],
          say: 'Gegenseitig heißt „each other“, sich selbst heißt „-self / -selves“.',
          recall: { q: 'Was heißt „each other“?', a: 'einander, sich gegenseitig' },
        },
      ],
    },
    {
      id: 'e8-2', title: 'Fragen stellen', branch: '',
      stations: [
        {
          id: 'e8-2-1', title: 'Subject und object questions', friend: 'calm',
          intro: 'Wer hat wen angerufen? Im Englischen macht das beim Fragen einen großen Unterschied.',
          explain: [
            'Subject question: Du fragst nach dem Subjekt. Kein do/does/did: Who called you? What happened?',
            'Object question: Du fragst nach dem Objekt. Mit do/does/did und Grundform: Who did you call? What did you see?',
          ],
          example: { q: '„Sam invited Lea.“ Frage nach Sam und nach Lea.', steps: ['Nach Sam (Subjekt): Who invited Lea?', 'Nach Lea (Objekt): Who did Sam invite?'] },
          tasks: [
            { q: '„Tom broke the window.“ Wie fragst du nach Tom?', options: ['Who broke the window?', 'Who broke did the window?', 'Whom did break the window?'], how: 'Frage nach dem Subjekt: „Who“ + Verb, ohne „did“.' },
            { q: '„Lisa called Jake.“ Wie fragst du nach Jake?', options: ['Who did Lisa call?', 'Who called Lisa?', 'Who did Lisa called?'], how: 'Jake ist das Objekt: Who + did + Subjekt + Grundform.' },
            { q: 'What ___ at the party yesterday?', options: ['happened', 'did happened', 'was happen'], how: '„What“ ist hier das Subjekt: What happened?' },
            { q: '„They visited Chicago last summer.“ Frage nach der Stadt:', options: ['Which city did they visit last summer?', 'Which city visited they last summer?', 'Which city did they visited last summer?'], how: 'Objektfrage: did + Subjekt + Grundform „visit“.' },
            { q: 'Which of the students ___ the most points in the last test?', options: ['got', 'did got', 'getting'], how: '„Which of the students“ ist das Subjekt, also direkt das Verb im Simple Past.' },
          ],
          say: 'Fragst du, wer etwas tut, brauchst du kein „did“.',
          recall: { q: 'Frage nach dem Subjekt: „Ann wrote the letter.“', a: 'Who wrote the letter?' },
        },
        {
          id: 'e8-2-2', title: 'Verneinte Fragen', friend: 'cheerful',
          intro: '„Kennst du den Film etwa nicht?“ – so klingt Überraschung.',
          explain: [
            'Verneinte Fragen beginnen mit der Kurzform: Isn’t it …? Don’t you …? Haven’t you …? Sie zeigen Überraschung oder bitten um Zustimmung.',
            'Die Antwort richtet sich nach der Wahrheit: Don’t you like it? – Yes, I do. (Doch.) / No, I don’t. (Nein.)',
          ],
          example: { q: 'Du bist überrascht: Dein Freund war noch nie im Kino.', steps: ['Hilfsverb + n’t nach vorn: haven’t.', 'Haven’t you ever been to the cinema?'] },
          tasks: [
            { q: 'Du bist überrascht, dass dein Freund den Film nicht kennt. Was fragst du?', options: ['Haven’t you seen that film?', 'Have not you seen that film?', 'Don’t you have seen that film?'], how: 'Present perfect: Haven’t + you + past participle.' },
            { q: 'Was möchte jemand mit „Isn’t it hot today?“?', options: ['Zustimmung: Die Person findet es heiß.', 'Sagen, dass es heute kalt ist.', 'Fragen, wie spät es ist.'], how: 'Verneinte Fragen suchen oft Zustimmung: „Ist das heiß heute!“' },
            { q: '„Don’t you like pizza?“ Du magst Pizza. Was antwortest du?', options: ['Yes, I do.', 'No, I do.', 'Yes, I don’t.'], how: 'Du magst sie, also „Yes“ und bejahte Kurzantwort.' },
            { q: '___ we meet at the station yesterday?', options: ['Didn’t', 'Don’t', 'Haven’t'], how: '„yesterday“ verlangt Simple Past: Didn’t we meet …?' },
            { q: '„Aren’t you coming with us?“ Du kommst nicht mit. Was antwortest du?', options: ['No, I’m not.', 'Yes, I’m not.', 'No, I am.'], how: 'Du kommst nicht, also „No“ und verneinte Kurzantwort.' },
          ],
          say: 'Auch bei verneinten Fragen gilt: „Yes“ mit Ja-Satz, „No“ mit Nein-Satz.',
          recall: { q: '„Don’t you know him?“ – Du kennst ihn. Kurzantwort?', a: 'Yes, I do.' },
        },
      ],
    },
    {
      id: 'e8-3', title: 'Passiv und Verben mit zwei Objekten', branch: '',
      stations: [
        {
          id: 'e8-3-1', title: 'Das Passiv', friend: 'brave',
          intro: 'In Nachrichten zählt oft, was passiert ist – nicht, wer es getan hat.',
          explain: [
            'Passiv = Form von „be“ + past participle: The room is cleaned. / was cleaned / has been cleaned / will be cleaned.',
            'Wer handelt, kann mit „by“ dazukommen: The window was broken by a ball.',
          ],
          example: { q: 'Setze ins Passiv: People grow corn in Iowa.', steps: ['Das Objekt „corn“ wird Subjekt.', 'Simple present: Corn is grown in Iowa.'] },
          tasks: [
            { q: 'The Statue of Liberty ___ by a French sculptor.', options: ['was designed', 'designed', 'has designing'], how: 'Die Statue hat nicht selbst entworfen: was + past participle.' },
            { q: 'Millions of vehicles ___ in the USA every year.', options: ['are built', 'build', 'are building'], how: '„every year“: Passiv im Simple Present, are + built.' },
            { q: 'The letter ___ tomorrow.', options: ['will be sent', 'will send', 'will sent'], how: 'Passiv in der Zukunft: will be + past participle.' },
            { q: 'Welcher Passivsatz passt zu „Someone has stolen my bike.“?', options: ['My bike has been stolen.', 'My bike has stolen.', 'My bike is been stolen.'], how: 'Present perfect passive: has been + stolen.' },
            { q: 'Welcher Passivsatz passt zu „They don’t sell tickets here.“?', options: ['Tickets aren’t sold here.', 'Tickets don’t sold here.', 'Tickets aren’t sell here.'], how: 'aren’t + past participle „sold“.' },
          ],
          say: 'Passiv: erst „be“ in der richtigen Zeit, dann das past participle.',
          recall: { q: 'Passiv von „They built the house.“?', a: 'The house was built.' },
        },
        {
          id: 'e8-3-2', title: 'Zwei Objekte und personal passive', friend: 'calm',
          intro: '„Mir wurde ein Job angeboten“ – im Englischen fängt der Satz mit „I“ an.',
          explain: [
            'Verben wie give, send, show, offer haben zwei Objekte: He gave me a book. / He gave a book to me.',
            'Personal passive: Die Person wird Subjekt: I was given a book. She was offered a job. We were shown the city.',
          ],
          example: { q: 'Setze ins Passiv: They sent him an email.', steps: ['Die Person „him“ wird zum Subjekt „he“.', 'He was sent an email.'] },
          tasks: [
            { q: 'Welcher Satz heißt: „Er gab mir ein Buch.“?', options: ['He gave me a book.', 'He gave a book me.', 'He gave for me a book.'], how: 'Ohne „to“ steht zuerst die Person, dann die Sache.' },
            { q: 'She sent a postcard ___ her uncle.', options: ['to', 'at', 'by'], how: 'Steht die Sache zuerst, folgt die Person mit „to“.' },
            { q: 'Welcher Satz heißt: „Mir wurde ein Job angeboten.“?', options: ['I was offered a job.', 'Me was offered a job.', 'I offered a job.'], how: 'Personal passive: I was + past participle.' },
            { q: 'Welches personal passive passt zu „Someone showed us the city.“?', options: ['We were shown the city.', 'We were showed the city.', 'We have shown the city.'], how: 'were + past participle von show: shown.' },
            { q: 'The students ___ a prize at the end of the show.', options: ['were given', 'were gave', 'was given'], how: 'Mehrzahl: were; past participle von give: given.' },
          ],
          say: 'Im personal passive wird die beschenkte Person zum Subjekt.',
          recall: { q: 'Passiv: „They told me the truth.“ beginnt mit „I …“', a: 'I was told the truth.' },
        },
      ],
    },
    {
      id: 'e8-4', title: 'If-clauses Typ 0 bis 3', branch: '',
      stations: [
        {
          id: 'e8-4-1', title: 'Wiederholung: Typ 0, 1 und 2', friend: 'cheerful',
          intro: 'Was wäre, wenn …? Für Pläne, Regeln und Träume brauchst du if-Sätze.',
          explain: [
            'Typ 0 (immer so): If you heat ice, it melts. Typ 1 (möglich): If it rains, we will stay in.',
            'Typ 2 (nur vorgestellt): If I had a dog, I would walk it every day. Im if-Satz Simple Past, im Hauptsatz would + Grundform.',
            'Im if-Satz steht in der Regel weder „will“ noch „would“.',
          ],
          example: { q: 'If I ___ (be) rich, I ___ (buy) a boat.', steps: ['Nur vorgestellt: Typ 2.', 'If I were rich, I would buy a boat.'] },
          tasks: [
            { q: 'If you heat ice, it ___.', options: ['melts', 'would melt', 'melted'], how: 'Naturgesetz, Typ 0: Simple Present in beiden Teilen.' },
            { q: 'If it rains tomorrow, we ___ at home.', options: ['will stay', 'would stay', 'stayed'], how: 'Typ 1: if + Simple Present, will + Grundform.' },
            { q: 'If I ___ more money, I would travel to New York.', options: ['had', 'would have', 'will have'], how: 'Typ 2: im if-Satz Simple Past.' },
            { q: 'If I ___ you, I’d see a doctor.', options: ['were', 'am', 'would be'], how: 'Rat geben: „If I were you, …“' },
            { q: 'She would join the club if she ___ more time.', options: ['had', 'has', 'will have'], how: '„would“ im Hauptsatz: Typ 2, also Simple Past.' },
          ],
          say: 'Typ 1: if + present, will. Typ 2: if + past, would.',
          recall: { q: 'If I had time, I ___ help you.', a: 'would' },
        },
        {
          id: 'e8-4-2', title: 'Typ 3: Hätte, wäre, wenn', friend: 'witty',
          intro: 'Bus verpasst? Mit Typ 3 sagst du, was anders gelaufen wäre.',
          explain: [
            'Typ 3 spricht über die Vergangenheit, die man nicht mehr ändern kann.',
            'if + past perfect (had + past participle), Hauptsatz: would have + past participle. If I had seen you, I would have said hello.',
          ],
          example: { q: 'I didn’t get up early, so I missed the train.', steps: ['Vergangenheit, nicht mehr änderbar: Typ 3.', 'If I had got up early, I wouldn’t have missed the train.'] },
          tasks: [
            { q: 'If I had known about yesterday’s party, I ___.', options: ['would have come', 'would come', 'will have come'], how: 'Gestern vorbei: would have + past participle.' },
            { q: 'If they ___ earlier, they wouldn’t have missed the bus.', options: ['had left', 'would have left', 'have left'], how: 'Im if-Satz steht das past perfect.' },
            { q: 'If Tom had studied, he ___ the test yesterday.', options: ['would have passed', 'would pass', 'had passed'], how: 'Hauptsatz bei Typ 3: would have + passed.' },
            { q: 'Du hast nicht angerufen, deshalb habe ich dich nicht abgeholt. Welcher Satz passt?', options: ['If you had called, I would have picked you up.', 'If you called, I would pick you up.', 'If you would have called, I had picked you up.'], how: 'Vergangenheit: if + had called, would have picked up.' },
            { q: 'We ___ lost if we hadn’t had a map.', options: ['would have got', 'will get', 'had got'], how: 'Typ 3: would have + past participle.' },
          ],
          say: 'Typ 3: had im if-Satz, would have im Hauptsatz.',
          recall: { q: 'If I had asked, she ___ helped. (would)', a: 'would have' },
        },
      ],
    },
    {
      id: 'e8-5', title: 'Modalverben und Verben mit to oder -ing', branch: '',
      stations: [
        {
          id: 'e8-5-1', title: 'can, must, may und ihre Ersatzformen', friend: 'brave',
          intro: '„Ich werde helfen können“ – „will can“ gibt es nicht. Dafür gibt es Ersatzformen.',
          explain: [
            'can → be able to; must → have to; may (dürfen) → be allowed to. Die Ersatzformen gibt es in allen Zeiten.',
            'Achtung: mustn’t = nicht dürfen. needn’t / don’t have to = nicht müssen.',
          ],
          example: { q: 'Setze in die Vergangenheit: I must go.', steps: ['„must“ hat keine eigene Vergangenheitsform.', 'I had to go.'] },
          tasks: [
            { q: 'I ___ swim when I was five.', options: ['was able to', 'can', 'am able to'], how: 'Vergangenheit: was able to.' },
            { q: 'Tomorrow we ___ get up early.', options: ['will have to', 'will must', 'must to'], how: 'Zukunft von „must“: will have to.' },
            { q: 'Welcher Satz ist die Zukunft von „I can help you.“?', options: ['I will be able to help you.', 'I will can help you.', 'I will be able help you.'], how: 'will + be able to + Grundform.' },
            { q: 'Was bedeutet „You mustn’t park here.“?', options: ['Du darfst hier nicht parken.', 'Du musst hier nicht parken.', 'Du sollst hier parken.'], how: 'mustn’t = Verbot.' },
            { q: 'Yesterday we ___ stay up late. Our parents said yes.', options: ['were allowed to', 'may', 'were allowed'], how: '„durften“: were allowed to + Grundform.' },
          ],
          say: 'Kein „will can“ und kein „will must“: nimm be able to und have to.',
          recall: { q: 'Ersatzform für „may“ (dürfen)?', a: 'be allowed to' },
        },
        {
          id: 'e8-5-2', title: 'enjoy doing, hope to do', friend: 'warm',
          intro: 'Ob nach einem Verb „to“ oder „-ing“ kommt, lernt man am besten als festes Paar.',
          explain: [
            'Mit -ing: enjoy, keep, mind, finish, practise. Beispiel: I enjoy cooking.',
            'Mit to + Grundform: decide, hope, plan, want, promise. Beispiel: We plan to travel.',
          ],
          example: { q: 'She promised ___ (call) me.', steps: ['„promise“ gehört zur to-Gruppe.', 'She promised to call me.'] },
          tasks: [
            { q: 'I enjoy ___ comics.', options: ['reading', 'to read', 'read'], how: 'enjoy + -ing.' },
            { q: 'We decided ___ Boston.', options: ['to visit', 'visiting', 'visit'], how: 'decide + to + Grundform.' },
            { q: 'My little sister keeps ___ me questions.', options: ['asking', 'to ask', 'ask'], how: 'keep + -ing = etwas immer wieder tun.' },
            { q: 'They hope ___ Canada one day.', options: ['to see', 'seeing', 'see'], how: 'hope + to + Grundform.' },
            { q: 'Do you mind ___ the window?', options: ['opening', 'to open', 'open'], how: 'mind + -ing.' },
          ],
          say: 'Lerne Verben immer mit ihrem Partner: enjoy doing, hope to do.',
          recall: { q: 'Nach „decide“: to oder -ing?', a: 'to + Grundform' },
        },
      ],
    },
    {
      id: 'e8-6', title: 'Partizipien', branch: '',
      stations: [
        {
          id: 'e8-6-1', title: 'interesting oder interested?', friend: 'witty',
          intro: '„I am boring“ heißt nicht „Mir ist langweilig“ – das kann peinlich werden.',
          explain: [
            '-ing beschreibt, wie etwas wirkt: a boring lesson (langweilig), an exciting game (spannend).',
            '-ed beschreibt, wie sich jemand fühlt: I’m bored (mir ist langweilig), we’re excited (wir sind aufgeregt).',
          ],
          example: { q: 'The match was ___. We were ___. (excite)', steps: ['Das Spiel wirkt auf uns: exciting.', 'Wir fühlen etwas: excited.'] },
          tasks: [
            { q: 'The film was so ___ that I fell asleep.', options: ['boring', 'bored', 'bore'], how: 'Der Film wirkt langweilig: -ing.' },
            { q: 'I’m really ___ in American history.', options: ['interested', 'interesting', 'interest'], how: 'Dein Gefühl: interested in.' },
            { q: 'After the long flight we felt ___.', options: ['tired', 'tiring', 'tire'], how: 'So fühlt ihr euch: -ed.' },
            { q: 'The news was ___. Nobody had expected it.', options: ['surprising', 'surprised', 'surprise'], how: 'Die Nachricht wirkt überraschend: -ing.' },
            { q: 'My sister is ___ of spiders.', options: ['frightened', 'frightening', 'frighten'], how: 'Sie hat Angst: frightened of.' },
          ],
          say: '-ed fühlt man, -ing löst das Gefühl aus.',
          recall: { q: '„Mir ist langweilig.“ auf Englisch?', a: 'I’m bored.' },
        },
        {
          id: 'e8-6-2', title: 'Sätze mit Partizipien verstehen', friend: 'calm',
          intro: 'In Zeitungen und Reiseführern stehen oft kurze Sätze mit -ing oder past participle.',
          explain: [
            'Partizipien können Nebensätze verkürzen: the man sitting there = the man who is sitting there.',
            'Past participle hat passive Bedeutung: a bridge built in 1900 = a bridge which was built in 1900.',
            'Am Satzanfang: Walking home, I saw a fox. = Während ich nach Hause ging, sah ich einen Fuchs.',
          ],
          example: { q: 'Was heißt „the cars made in Detroit“?', steps: ['„made“ ist passiv: hergestellt.', 'die Autos, die in Detroit gebaut werden bzw. wurden'] },
          tasks: [
            { q: '„The man sitting next to me was from Texas.“ Wer war aus Texas?', options: ['der Mann, der neben mir saß', 'ich selbst', 'der Mann, neben dem ich früher gesessen hatte'], how: '„sitting next to me“ = who was sitting next to me.' },
            { q: 'Was bedeutet „The songs sung at the festival were very old.“?', options: ['Die beim Festival gesungenen Lieder waren sehr alt.', 'Die Sänger beim Festival waren sehr alt.', 'Beim Festival sang man sehr lange.'], how: '„sung“ = die gesungen wurden.' },
            { q: 'Was bedeutet „Walking through Chicago, we saw many skyscrapers.“?', options: ['Als wir durch Chicago gingen, sahen wir viele Wolkenkratzer.', 'Wir sahen Wolkenkratzer durch Chicago laufen.', 'Bevor wir nach Chicago gingen, sahen wir Wolkenkratzer.'], how: '„Walking …“ bezieht sich auf „we“.' },
            { q: '„Built in 1931, the Empire State Building is still famous.“ Was geschah 1931?', options: ['Das Gebäude wurde gebaut.', 'Das Gebäude wurde berühmt, war aber älter.', 'Das Gebäude wurde abgerissen.'], how: '„Built in 1931“ = which was built in 1931.' },
            { q: 'Welche Kurzform passt zu „The girl who is wearing a red cap is my cousin.“?', options: ['The girl wearing a red cap is my cousin.', 'The girl worn a red cap is my cousin.', 'The girl wears a red cap is my cousin.'], how: '„who is wearing“ wird zu „wearing“.' },
          ],
          say: '-ing: tut selbst etwas. Past participle: mit ihm wurde etwas getan.',
          recall: { q: 'Kurzform für „the boy who is standing there“?', a: 'the boy standing there' },
        },
      ],
    },
    {
      id: 'e8-7', title: 'Nordamerika: USA und Kanada', branch: '',
      stations: [
        {
          id: 'e8-7-1', title: 'Schlaglichter der US-Geschichte', friend: 'brave',
          intro: 'Wer Filme und Nachrichten aus den USA verstehen will, braucht ein paar Wörter zur Geschichte.',
          explain: [
            'Native Americans lebten lange vor den Europäern in Amerika. Die europäischen settlers gründeten colonies.',
            '1776 erklärten 13 Kolonien ihre independence. Slavery wurde nach dem Civil War (1861–1865) abgeschafft (abolished).',
            'In den 1950er und 1960er Jahren kämpfte das civil rights movement für gleiche Rechte.',
          ],
          example: { q: 'Was heißt „to abolish slavery“?', steps: ['slavery = Sklaverei', 'to abolish = abschaffen: die Sklaverei abschaffen'] },
          tasks: [
            { q: 'The people who lived in America before the Europeans arrived are called ___.', options: ['Native Americans', 'pilgrims', 'settlers'], how: 'Pilgrims und settlers kamen aus Europa.' },
            { q: 'In 1776 the thirteen colonies declared their ___.', options: ['independence', 'slavery', 'immigration'], how: 'independence = Unabhängigkeit.' },
            { q: 'The northern states won the Civil War, and soon after that ___ was abolished.', options: ['slavery', 'independence', 'immigration'], how: '1865 wurde die Sklaverei abgeschafft.' },
            { q: 'Martin Luther King fought for ___.', options: ['equal rights', 'slavery', 'British rule'], how: 'equal rights = gleiche Rechte.' },
            { q: 'People who come to another country to live there are ___.', options: ['immigrants', 'tourists', 'natives'], how: 'immigrant = Einwanderin oder Einwanderer.' },
          ],
          say: 'independence, slavery, equal rights: drei Schlüsselwörter der US-Geschichte.',
          recall: { q: 'Was heißt „independence“?', a: 'Unabhängigkeit' },
        },
        {
          id: 'e8-7-2', title: 'Canada', friend: 'cheerful',
          intro: 'Das zweitgrößte Land der Erde – und du kannst dort auch Französisch hören.',
          explain: [
            'Capital: Ottawa. Big cities: Toronto, Montreal, Vancouver.',
            'Official languages: English and French. In Québec most people speak French. Canada is divided into provinces and territories.',
          ],
          example: { q: 'Wie sagst du: „Kanada hat zwei Amtssprachen.“?', steps: ['Amtssprache = official language', 'Canada has two official languages.'] },
          tasks: [
            { q: 'The capital of Canada is ___.', options: ['Ottawa', 'Toronto', 'Vancouver'], how: 'Toronto ist am größten, die Hauptstadt ist Ottawa.' },
            { q: 'Canada has two official languages: English and ___.', options: ['French', 'Spanish', 'German'], how: 'Amtssprachen: English and French.' },
            { q: 'Canada’s only neighbour with a very long land border is ___.', options: ['the USA', 'Mexico', 'Russia'], how: 'Im Süden und über Alaska grenzt Kanada an die USA.' },
            { q: 'In Québec most people speak ___ at home.', options: ['French', 'Spanish', 'Chinese'], how: 'Québec ist die französischsprachige Provinz.' },
            { q: 'Ontario is not a state. It is a Canadian ___.', options: ['province', 'county town', 'continent'], how: 'Kanada hat „provinces“, die USA haben „states“.' },
          ],
          say: 'Canada: Ottawa, provinces, English and French.',
          recall: { q: 'Hauptstadt von Kanada?', a: 'Ottawa' },
        },
      ],
    },
    {
      id: 'e8-8', title: 'Alltag: Hotel, Arzt, Meinung', branch: '',
      stations: [
        {
          id: 'e8-8-1', title: 'Im Hotel und beim Arzt', friend: 'warm',
          intro: 'Zimmer buchen oder Halsweh erklären: Das willst du unterwegs können.',
          explain: [
            'Hotel: I’d like to book a room. Is breakfast included? single / double room, reception.',
            'Arzt: I feel sick. I have a sore throat / a headache / a cough. prescription = Rezept.',
            'AE und BE: elevator / lift, vacation / holiday, apartment / flat.',
          ],
          example: { q: 'Du hast seit Montag Kopfschmerzen. Wie sagst du das?', steps: ['„seit“ + Zeitpunkt = since, mit present perfect.', 'I’ve had a headache since Monday.'] },
          tasks: [
            { q: 'Du willst ein Zimmer für zwei Nächte buchen. Was sagst du?', options: ['I’d like to book a room for two nights.', 'I like booking a room since two nights.', 'I’d like to become a room for two nights.'], how: '„I’d like to …“ ist höflich; „become“ heißt „werden“.' },
            { q: 'Du fragst, ob das Frühstück dabei ist:', options: ['Is breakfast included?', 'Is breakfast inclusive you?', 'Has breakfast included?'], how: 'included = inbegriffen, mit „be“.' },
            { q: 'Du hast Halsschmerzen. Was sagst du?', options: ['I have a sore throat.', 'I have a sour neck.', 'My throat is making ill.'], how: 'sore throat = Halsschmerzen.' },
            { q: 'The doctor says: „Take one tablet twice a day.“ Was sollst du tun?', options: ['zweimal am Tag eine Tablette nehmen', 'alle zwei Tage eine Tablette nehmen', 'einmal am Tag zwei Tabletten nehmen'], how: 'twice a day = zweimal am Tag.' },
            { q: 'Wie heißt das britische „lift“ im amerikanischen Englisch?', options: ['elevator', 'escalator', 'staircase'], how: 'escalator = Rolltreppe, staircase = Treppenhaus.' },
          ],
          say: 'Höflich und klar: „I’d like to …“ und „I have a sore …“.',
          recall: { q: 'Was heißt „prescription“ beim Arzt?', a: 'Rezept für Medikamente' },
        },
        {
          id: 'e8-8-2', title: 'Meinung sagen und vortragen', friend: 'witty',
          intro: 'Ob Referat oder Leserbrief: Mit den richtigen Verbindungswörtern klingt es rund.',
          explain: [
            'Vortrag: Today I’d like to talk about … / First, … / Finally, …',
            'Meinung: In my opinion … / I agree with you. / I see your point, but …',
            'Linking words: however (jedoch), although (obwohl), because (weil), that’s why (deshalb).',
          ],
          example: { q: 'Verbinde: It was cold. We went swimming.', steps: ['Gegensatz: obwohl = although.', 'Although it was cold, we went swimming.'] },
          tasks: [
            { q: 'Wie beginnst du einen Vortrag?', options: ['Today I’d like to talk about New York.', 'Today I want speaking over New York.', 'Today I become to talk about New York.'], how: '„I’d like to talk about …“' },
            { q: 'Canada is huge. ___, not many people live there.', options: ['However', 'Because', 'Unless'], how: 'Gegensatz zwischen zwei Sätzen: However = jedoch.' },
            { q: '___ it was raining, we walked through the park.', options: ['Although', 'However', 'Despite'], how: 'Vor einem Nebensatz mit Subjekt und Verb: although.' },
            { q: 'Du stimmst jemandem zu:', options: ['I agree with you.', 'I am agree with you.', 'I agree you.'], how: '„agree“ ist ein Verb, dazu „with“.' },
            { q: 'Du widersprichst höflich:', options: ['I see your point, but I’m not sure.', 'I see your dot, but I’m not sure.', 'I look your meaning, but I’m not sure.'], how: '„I see your point“ = Ich verstehe, was du meinst.' },
          ],
          say: 'Erst zuhören zeigen, dann die eigene Meinung: „I see your point, but …“',
          recall: { q: 'Was heißt „however“?', a: 'jedoch, allerdings' },
        },
      ],
    },
  ],
};
