// Quelle: https://www.lehrplanplus.bayern.de/fachlehrplan/realschule/10/englisch (gelesen am 28.12.2026; ohne Hören und Sprechen)
export default {
  year: 10,
  chapters: [
    {
      id: 'e10-1', title: 'Zeiten und if-Sätze sicher anwenden', branch: '',
      stations: [
        {
          id: 'e10-1-1', title: 'Die Zeiten im Überblick', friend: 'calm',
          intro: 'In der Abschlussprüfung mischen sich die Zeiten – achte auf die Signalwörter.',
          explain: [
            'Gewohnheit: simple present. Gerade jetzt: present progressive. Bis jetzt: present perfect (so far, yet, since, for).',
            'Abgeschlossen: simple past. Davor: past perfect. In der Zukunft gerade dabei: will be + -ing.',
          ],
          example: { q: 'I ___ (work) here since May.', steps: ['„since May“: begonnen und noch im Gange.', 'I have been working here since May.'] },
          tasks: [
            { q: 'I ___ English for six years now.', options: ['have been learning', 'am learning', 'learn'], how: '„for six years now“: present perfect progressive.' },
            { q: 'Be quiet! The baby ___.', options: ['is sleeping', 'sleeps', 'has slept'], how: 'Gerade jetzt: present progressive.' },
            { q: 'She ___ three job interviews so far this month.', options: ['has had', 'will had', 'is having'], how: '„so far“: present perfect.' },
            { q: 'When I was in London, I ___ a famous actor.', options: ['met', 'have met', 'had been meeting'], how: 'Abgeschlossenes Ereignis: simple past.' },
            { q: 'This time next week we ___ on the beach.', options: ['will be lying', 'lie', 'are lain'], how: 'Verlauf in der Zukunft: will be + -ing.' },
          ],
          say: 'Erst das Signalwort suchen, dann die Zeit wählen.',
          recall: { q: 'Welche Zeit passt zu „so far“?', a: 'present perfect' },
        },
        {
          id: 'e10-1-2', title: 'if, unless, in case, as soon as', friend: 'witty',
          intro: '„Außer wenn“, „falls“, „sobald“: kleine Wörter, große Wirkung.',
          explain: [
            'unless = wenn nicht; in case = für den Fall, dass; as soon as = sobald; as long as = solange.',
            'Nach diesen Wörtern steht für die Zukunft das present, nicht „will“: I’ll text you as soon as I arrive.',
            'Gemischt: If I had taken the job (damals), I would be in London (jetzt).',
          ],
          example: { q: '„Ich komme, außer wenn es schneit.“', steps: ['außer wenn = unless', 'I’ll come unless it snows.'] },
          tasks: [
            { q: '„Du bestehst nicht, wenn du nicht lernst.“ → You won’t pass ___ you study.', options: ['unless', 'if', 'when'], how: 'unless = wenn nicht.' },
            { q: '„Nimm einen Schirm mit, falls es regnet.“ → Take an umbrella ___ it rains.', options: ['in case', 'unless', 'until'], how: 'in case = für den Fall, dass.' },
            { q: 'I’ll call you as soon as I ___ there.', options: ['get', 'will get', 'would get'], how: 'Nach „as soon as“ kein will.' },
            { q: 'If I had taken that job last year, I ___ in London now.', options: ['would be living', 'would have lived', 'will be living'], how: 'Bedingung damals, Folge jetzt: would + Grundform.' },
            { q: 'You can use my laptop as long as you ___ careful with it.', options: ['are', 'will', 'be'], how: 'as long as + simple present.' },
          ],
          say: 'unless heißt „wenn nicht“ – dann steht kein zweites „not“ dabei.',
          recall: { q: 'Was heißt „unless“?', a: 'außer wenn, wenn nicht' },
        },
      ],
    },
    {
      id: 'e10-2', title: 'Modalverben, auch in der Vergangenheit', branch: '',
      stations: [
        {
          id: 'e10-2-1', title: 'Modalverben wiederholen', friend: 'cheerful',
          intro: 'Müssen, dürfen, könnten: So klingst du klar und höflich.',
          explain: [
            'have to / must: müssen. mustn’t: nicht dürfen. don’t have to / needn’t: nicht müssen.',
            'might / may: vielleicht. could you …?: höfliche Bitte. should: sollte.',
          ],
          example: { q: '„Du musst nicht bezahlen.“', steps: ['nicht müssen: don’t have to', 'You don’t have to pay.'] },
          tasks: [
            { q: 'You ___ wear a helmet on a motorbike. It’s the law.', options: ['have to', 'needn’t', 'mustn’t'], how: 'Pflicht laut Gesetz: have to.' },
            { q: '„Es ist Sonntag, ich muss nicht früh aufstehen.“ → It’s Sunday, so I ___ get up early.', options: ['don’t have to', 'mustn’t', 'can’t'], how: 'nicht müssen: don’t have to.' },
            { q: 'Welche Bitte ist höflich und richtig?', options: ['Could you open the window, please?', 'Must you open the window, please?', 'Should you to open the window, please?'], how: 'Could you …, please?' },
            { q: 'He isn’t answering. I’m not sure, but he ___ be asleep.', options: ['might', 'can', 'has'], how: 'Vermutung: might.' },
            { q: '„Nach der Prüfung darfst du feiern.“', options: ['After the exam you’ll be allowed to celebrate.', 'After the exam you’ll may celebrate.', 'After the exam you’ll be allow to celebrate.'], how: 'Zukunft von „may“: will be allowed to.' },
          ],
          say: 'mustn’t ist ein Verbot, don’t have to ist Freiheit.',
          recall: { q: '„Du brauchst nicht zu warten.“?', a: 'You don’t have to wait.' },
        },
        {
          id: 'e10-2-2', title: 'must have done, should have done', friend: 'brave',
          intro: '„Ich hätte mehr lernen sollen“ – diesen Satz kennt jeder.',
          explain: [
            'Modalverb + have + past participle spricht über die Vergangenheit.',
            'must have: bestimmt; might have: vielleicht; can’t have: unmöglich; should have: hätte sollen; could have: hätte können; would have: wäre / hätte.',
          ],
          example: { q: '„Sie hat es bestimmt vergessen.“', steps: ['Sichere Vermutung: must have', 'She must have forgotten it.'] },
          tasks: [
            { q: 'I failed the test. I ___ harder.', options: ['should have studied', 'should have study', 'should had studied'], how: 'should + have + past participle.' },
            { q: 'The streets are wet this morning. It ___ last night.', options: ['must have rained', 'can’t have rained', 'must rain'], how: 'Sicherer Schluss über gestern: must have.' },
            { q: 'She ___ the email yet. I only sent it a second ago.', options: ['can’t have read', 'must have read', 'needs have read'], how: 'Unmöglich: can’t have + past participle.' },
            { q: 'You ___ me! I would have helped you.', options: ['could have asked', 'can have asked', 'could ask'], how: '„Du hättest fragen können“: could have asked.' },
            { q: 'Was bedeutet „He might have missed the bus.“?', options: ['Vielleicht hat er den Bus verpasst.', 'Er hätte den Bus verpassen sollen.', 'Er hat den Bus ganz sicher verpasst.'], how: 'might have = vielleicht (in der Vergangenheit).' },
          ],
          say: 'Nach dem Modalverb immer „have“, nie „had“ oder „of“.',
          recall: { q: '„Du hättest anrufen sollen.“?', a: 'You should have called.' },
        },
      ],
    },
    {
      id: 'e10-3', title: 'Passiv und reported speech', branch: '',
      stations: [
        {
          id: 'e10-3-1', title: 'Passiv in allen Zeiten', friend: 'calm',
          intro: 'Sachtexte über Technik und Wirtschaft sind voll von Passivsätzen.',
          explain: [
            'be in der passenden Zeit + past participle: is built, is being built, was built, has been built, had been built, will be built.',
          ],
          example: { q: 'Passiv: They are repairing the road.', steps: ['present progressive: is being + past participle', 'The road is being repaired.'] },
          tasks: [
            { q: 'Our new school ___ at the moment.', options: ['is being built', 'is being build', 'has built'], how: '„at the moment“: is being + built.' },
            { q: 'English ___ all over the world.', options: ['is spoken', 'speaks', 'is speaking'], how: 'Allgemein gültig: simple present passive.' },
            { q: 'The results ___ next week.', options: ['will be announced', 'will announce', 'are announce'], how: 'Zukunft: will be + past participle.' },
            { q: 'Was bedeutet „The hotel has been renovated.“?', options: ['Das Hotel ist renoviert worden.', 'Das Hotel hat etwas renoviert.', 'Das Hotel wird erst noch renoviert.'], how: 'has been + participle = ist … worden.' },
            { q: 'The bridge ___ before the storm began.', options: ['had been closed', 'had closed been', 'has been closing'], how: 'Vorher in der Vergangenheit: had been closed.' },
          ],
          say: 'Die Zeit steckt in „be“, das Verb bleibt past participle.',
          recall: { q: 'Passiv: „They are building a house.“?', a: 'A house is being built.' },
        },
        {
          id: 'e10-3-2', title: 'Reported speech gemischt', friend: 'warm',
          intro: 'Für die Sprachmittlung gibst du weiter, was andere sagen oder wollen.',
          explain: [
            'Aussagen: said / told me (that), Zeit zurück. Fragen: asked if / where + Subjekt + Verb.',
            'Bitten und Aufforderungen: asked / told / reminded me (not) to do.',
            'Zeitwörter: tomorrow → the next day, last year → the year before.',
          ],
          example: { q: '„Are you free tonight?“', steps: ['Ja-Nein-Frage: asked if', 'He asked if I was free that night.'] },
          tasks: [
            { q: 'A week ago he said „I’m leaving tomorrow.“ → He said he was leaving ___.', options: ['the next day', 'tomorrow', 'yesterday'], how: 'tomorrow → the next day.' },
            { q: '„Can you send me the file?“ → She asked me ___ her the file.', options: ['to send', 'send', 'that I send'], how: 'Bitte: asked me to send.' },
            { q: '„We’ve never been to Malta.“ → They said they ___ to Malta.', options: ['had never been', 'never were been', 'have never being'], how: 'have been → had been.' },
            { q: '„Where did you work last year?“ → He asked where I ___ the year before.', options: ['had worked', 'have worked', 'was work'], how: 'did work → had worked.' },
            { q: 'Mum: „Don’t forget your passport.“ → Mum reminded me ___ my passport.', options: ['not to forget', 'to don’t forget', 'not forgetting'], how: 'remind someone not to do.' },
          ],
          say: 'Erst klären: Aussage, Frage oder Bitte? Dann umbauen.',
          recall: { q: '„last year“ in der reported speech?', a: 'the year before' },
        },
      ],
    },
    {
      id: 'e10-4', title: 'to, -ing und phrasal verbs', branch: '',
      stations: [
        {
          id: 'e10-4-1', title: 'Infinitiv oder -ing-Form?', friend: 'witty',
          intro: '„stop smoking“ und „stop to smoke“ sind zwei ganz verschiedene Dinge.',
          explain: [
            'Nach Präpositionen steht -ing: good at solving, look forward to visiting.',
            'afford, decide, offer + to. stop doing = aufhören; stop to do = anhalten, um zu …',
            'remember to do = daran denken; remember doing = sich erinnern, getan zu haben.',
          ],
          example: { q: '„Denk daran, die Tür abzuschließen.“', steps: ['noch zu erledigen: remember to', 'Remember to lock the door.'] },
          tasks: [
            { q: 'Welcher Satz heißt: „Ich habe mit dem Rauchen aufgehört.“?', options: ['I stopped smoking.', 'I stopped to smoke.', 'I stopped smoke.'], how: 'stop + -ing = aufhören.' },
            { q: 'Remember ___ the door when you leave.', options: ['to lock', 'locking', 'lock'], how: 'Noch zu tun: remember to.' },
            { q: 'My boss is good at ___ problems.', options: ['solving', 'solve', 'to solve'], how: 'Nach „at“ steht -ing.' },
            { q: 'I’m looking forward to ___ New Zealand.', options: ['visiting', 'visit', 'visited'], how: '„to“ ist hier Präposition: -ing.' },
            { q: 'We can’t afford ___ a new car.', options: ['to buy', 'buying', 'buy'], how: 'afford + to + Grundform.' },
          ],
          say: 'Nach einer Präposition kommt -ing, auch nach „look forward to“.',
          recall: { q: '„stop to do“ bedeutet?', a: 'anhalten, um etwas zu tun' },
        },
        {
          id: 'e10-4-2', title: 'Phrasal verbs', friend: 'cheerful',
          intro: 'Ein kleines Wort dahinter, und das Verb bedeutet etwas ganz anderes.',
          explain: [
            'put off (verschieben), give up (aufgeben), get on well (sich gut verstehen), fill in (ausfüllen), take off (abheben).',
          ],
          example: { q: '„Gib nicht auf!“', steps: ['aufgeben: give up', 'Don’t give up!'] },
          tasks: [
            { q: 'We had to ___ the meeting because the boss was ill.', options: ['put off', 'put on', 'put up'], how: 'put off = verschieben.' },
            { q: 'She ___ smoking last year and feels much better.', options: ['gave up', 'gave in', 'gave back'], how: 'give up = aufhören mit.' },
            { q: 'I get ___ well with my colleagues.', options: ['on', 'of', 'to'], how: 'get on well with = sich gut verstehen mit.' },
            { q: 'Please ___ this form and sign it.', options: ['fill in', 'fill on', 'fill at'], how: 'fill in = ausfüllen.' },
            { q: 'Our plane ___ at 6 a.m. and landed at noon.', options: ['took off', 'took on', 'took up'], how: 'take off = abheben.' },
          ],
          say: 'Verb und Partikel gehören zusammen wie ein Wort.',
          recall: { q: 'Was heißt „put off“?', a: 'verschieben' },
        },
      ],
    },
    {
      id: 'e10-5', title: 'Nomen: Artikel, group und pair nouns', branch: '',
      stations: [
        {
          id: 'e10-5-1', title: 'Mit oder ohne Artikel?', friend: 'calm',
          intro: '„Das Leben“ heißt nur „life“ – hier stolpern viele.',
          explain: [
            'Ohne Artikel bei Allgemeinem: life, nature, by bus, play football. Mit „the“, wenn etwas Bestimmtes gemeint ist: the life of a nurse.',
            'Berufe mit a / an: She is a nurse. Unzählbar: information, advice (a piece of advice).',
          ],
          example: { q: '„Die Natur ist wichtig.“', steps: ['Natur allgemein: kein Artikel', 'Nature is important.'] },
          tasks: [
            { q: 'Welcher Satz heißt: „Das Leben ist kurz.“?', options: ['Life is short.', 'The life is short.', 'A life is short.'], how: 'Allgemein gemeint: ohne Artikel.' },
            { q: 'Welcher Satz heißt: „Meine Tante ist Ingenieurin.“?', options: ['My aunt is an engineer.', 'My aunt is engineer.', 'My aunt is a engineer.'], how: 'Beruf mit a / an; vor Vokal „an“.' },
            { q: 'Welcher Satz heißt: „Er spielt Fußball.“?', options: ['He plays football.', 'He plays the football.', 'He plays a football.'], how: 'Sportarten ohne Artikel.' },
            { q: '___ information she gave me was very useful.', options: ['The', 'An', 'A'], how: 'Bestimmte Information: the; „information“ hat kein „a“.' },
            { q: 'Wie heißt „ein Ratschlag“?', options: ['a piece of advice', 'an advice', 'one advices'], how: '„advice“ ist unzählbar.' },
          ],
          say: 'Allgemeines ohne „the“, Bestimmtes mit „the“.',
          recall: { q: '„eine Information“ auf Englisch?', a: 'a piece of information' },
        },
        {
          id: 'e10-5-2', title: 'jeans, scissors, police', friend: 'witty',
          intro: 'Manche Wörter gibt es im Englischen nur als Mehrzahl.',
          explain: [
            'Pair nouns (zweiteilig) stehen mit Plural: jeans, trousers, glasses, scissors. Eins davon: a pair of jeans.',
            'police und people stehen mit Plural. Gruppenwörter: a flock of sheep, a herd of cows, a team of experts.',
          ],
          example: { q: '„Wo ist meine Hose?“', steps: ['trousers ist Plural.', 'Where are my trousers?'] },
          tasks: [
            { q: 'My new jeans ___ too tight.', options: ['are', 'is', 'am'], how: 'jeans ist immer Plural.' },
            { q: 'Ich brauche eine neue Schere. → I need ___.', options: ['a new pair of scissors', 'a new scissor', 'two new scissor'], how: 'a pair of scissors = eine Schere.' },
            { q: 'The police ___ looking for the thief.', options: ['are', 'is', 'has'], how: 'police steht mit Plural.' },
            { q: 'Where ___ my glasses? I can’t read without them.', options: ['are', 'is', 'does'], how: 'glasses (Brille) ist Plural.' },
            { q: 'A flock of ___ was standing on the hill.', options: ['sheep', 'fish', 'cows'], how: 'flock of sheep; Kühe: herd.' },
          ],
          say: 'Eine Hose, eine Brille, eine Schere: a pair of …',
          recall: { q: '„Die Polizei ist hier.“?', a: 'The police are here.' },
        },
      ],
    },
    {
      id: 'e10-6', title: 'Zukunft, Gesundheit und Umwelt', branch: '',
      stations: [
        {
          id: 'e10-6-1', title: 'Nach der Schule', friend: 'warm',
          intro: 'Ausbildung, Auslandsjahr, erste Wohnung: Wie erzählst du von deinen Plänen?',
          explain: [
            'apprenticeship (Ausbildung), gap year, stay abroad (Auslandsaufenthalt), move out, independent.',
            'Gesundheit: balanced diet, exercise, stress. Gefühle: homesick (Heimweh haben).',
          ],
          example: { q: '„Ich möchte eine Zeit lang im Ausland arbeiten.“', steps: ['im Ausland: abroad (ohne „in“)', 'I’d like to work abroad for a while.'] },
          tasks: [
            { q: 'Was ist ein „gap year“?', options: ['ein Jahr Auszeit zwischen Schule und Ausbildung oder Studium', 'ein Schuljahr, das man wiederholt', 'ein Jahr ganz ohne Ferien'], how: 'gap = Lücke.' },
            { q: 'I want to do an ___ as an electrician.', options: ['apprenticeship', 'appointment', 'application'], how: 'apprenticeship = Ausbildung, Lehre.' },
            { q: 'To stay healthy, you should have a balanced ___.', options: ['diet', 'device', 'debt'], how: 'balanced diet = ausgewogene Ernährung.' },
            { q: 'She wants to move out and be ___.', options: ['independent', 'independence', 'depend'], how: 'Nach „be“ steht hier das Adjektiv.' },
            { q: 'Was bedeutet „to be homesick“?', options: ['Heimweh haben', 'krank zu Hause bleiben', 'vom Zuhause genug haben'], how: 'homesick = Heimweh.' },
          ],
          say: 'Plans with „I’d like to …“ and „I’m going to …“.',
          recall: { q: 'Was heißt „im Ausland“?', a: 'abroad' },
        },
        {
          id: 'e10-6-2', title: 'Energie, Umwelt, Technik', friend: 'brave',
          intro: 'Klimawandel und erneuerbare Energien sind beliebte Prüfungsthemen.',
          explain: [
            'renewable energy (erneuerbare Energie), sustainable (nachhaltig), carbon footprint (CO₂-Fußabdruck).',
            'pollution (Verschmutzung), water supply (Wasserversorgung), climate change.',
          ],
          example: { q: '„Wir sollten Energie sparen.“', steps: ['sparen: save', 'We should save energy.'] },
          tasks: [
            { q: 'Wind and sun are ___ sources of energy.', options: ['renewable', 'returnable', 'removable'], how: 'renewable = erneuerbar.' },
            { q: 'Was bedeutet „sustainable“?', options: ['nachhaltig', 'erträglich', 'verdächtig'], how: 'sustainable = nachhaltig, zukunftsfähig.' },
            { q: 'We should all reduce our carbon ___.', options: ['footprint', 'footstep', 'fingerprint'], how: 'carbon footprint = CO₂-Fußabdruck.' },
            { q: 'Many people have no access ___ clean water.', options: ['to', 'at', 'of'], how: 'access to = Zugang zu.' },
            { q: 'If we don’t protect the climate, sea levels will ___ even more.', options: ['rise', 'raise', 'arise'], how: 'rise = steigen; raise braucht ein Objekt.' },
          ],
          say: 'rise steigt von selbst, raise hebt etwas an.',
          recall: { q: '„erneuerbare Energie“?', a: 'renewable energy' },
        },
      ],
    },
    {
      id: 'e10-7', title: 'Englisch weltweit und Commonwealth', branch: '',
      stations: [
        {
          id: 'e10-7-1', title: 'Weltsprache, Handel, Fair Trade', friend: 'cheerful',
          intro: 'Wenn Menschen aus Japan und Brasilien verhandeln, sprechen sie meist Englisch.',
          explain: [
            'lingua franca (gemeinsame Verkehrssprache), mother tongue (Muttersprache), trade (Handel).',
            'export / import, supply and demand, fair trade, charity, raise money (Geld sammeln).',
          ],
          example: { q: '„Viele Waren werden aus Asien eingeführt.“', steps: ['einführen: import; Passiv', 'Many goods are imported from Asia.'] },
          tasks: [
            { q: '„Fair trade“ means that farmers get a fair ___.', options: ['price', 'prize', 'praise'], how: 'price = Preis beim Kaufen, prize = Gewinn, praise = Lob.' },
            { q: 'Germany ___ many cars to other countries.', options: ['exports', 'imports', 'reports'], how: 'export = ausführen.' },
            { q: 'A language that people with different mother tongues use together is a ___.', options: ['lingua franca', 'dialect', 'slang'], how: 'lingua franca = Verkehrssprache.' },
            { q: 'Was bedeutet „supply and demand“?', options: ['Angebot und Nachfrage', 'Lieferung und Rechnung', 'Hilfe und Befehl'], how: 'supply = Angebot, demand = Nachfrage.' },
            { q: 'Our class wants to ___ money for a school project in Africa.', options: ['raise', 'rise', 'arise'], how: 'raise money = Geld sammeln.' },
          ],
          say: 'English connects people: a lingua franca for work and travel.',
          recall: { q: 'Was heißt „to raise money“?', a: 'Geld sammeln' },
        },
        {
          id: 'e10-7-2', title: 'New Zealand and South Africa', friend: 'calm',
          intro: 'Zwei Länder des Commonwealth weit weg auf der Südhalbkugel.',
          explain: [
            'New Zealand: capital Wellington, indigenous people: the Māori. Famous for rugby and the haka.',
            'South Africa: many official languages. Apartheid (racial separation) ended in the early 1990s; Nelson Mandela became president in 1994.',
          ],
          example: { q: '„Die Ureinwohner Neuseelands heißen Māori.“', steps: ['Ureinwohner: indigenous people', 'The indigenous people of New Zealand are the Māori.'] },
          tasks: [
            { q: 'The indigenous people of New Zealand are the ___.', options: ['Māori', 'Aboriginal Australians', 'Inuit'], how: 'Die Māori leben in Neuseeland.' },
            { q: 'The capital of New Zealand is ___.', options: ['Wellington', 'Auckland', 'Sydney'], how: 'Auckland ist größer, Hauptstadt ist Wellington.' },
            { q: 'In South Africa the system that separated people by race was called ___.', options: ['apartheid', 'abolition', 'independence'], how: 'apartheid = Rassentrennung.' },
            { q: 'In 1994 ___ became South Africa’s first Black president.', options: ['Nelson Mandela', 'Martin Luther King', 'Mahatma Gandhi'], how: 'Mandela war jahrzehntelang in Haft.' },
            { q: 'The national rugby team that is famous for performing the haka is from ___.', options: ['New Zealand', 'India', 'Canada'], how: 'Die All Blacks tanzen den haka vor dem Spiel.' },
          ],
          say: 'Kia ora from New Zealand: Neben Englisch hörst du dort auch Māori.',
          recall: { q: 'Was war „apartheid“?', a: 'gesetzliche Rassentrennung in Südafrika' },
        },
      ],
    },
    {
      id: 'e10-8', title: 'Abschlussprüfung: Schreiben', branch: '',
      stations: [
        {
          id: 'e10-8-1', title: 'Anfrage, Beschwerde, Dank', friend: 'brave',
          intro: 'Förmliche E-Mails folgen einem Bauplan – den kannst du üben.',
          explain: [
            'Anfang: I am writing to ask about … / to complain about … Keine Kurzformen wie „I’m“.',
            'Bitte: I would be grateful if you could … Schluss: I look forward to hearing from you.',
            'Dear Ms Brown → Yours sincerely. Dear Sir or Madam → Yours faithfully.',
          ],
          example: { q: 'Beschwerde über ein kaputtes Gerät: erster Satz?', steps: ['Grund nennen: I am writing to complain about …', 'I am writing to complain about the headphones I bought.'] },
          tasks: [
            { q: 'I am writing to ___ about my stay at your hotel.', options: ['complain', 'complaint', 'complaining'], how: 'Nach „to“ die Grundform; complaint ist das Nomen.' },
            { q: 'Could you please send me further ___?', options: ['information', 'informations', 'informs'], how: '„information“ hat keine Mehrzahl.' },
            { q: 'Du beginnst mit „Dear Ms Brown,“. Welcher Schluss passt?', options: ['Yours sincerely,', 'Yours faithfully,', 'Your sincerely,'], how: 'Mit Namen: Yours sincerely.' },
            { q: 'Thank you very much ___ your help.', options: ['for', 'of', 'to'], how: 'thank someone for something.' },
            { q: 'Welcher Satz passt in eine förmliche Beschwerde?', options: ['I would be grateful if you could refund the money.', 'Give me my money back right now!', 'Hey, I want the cash, OK?'], how: 'Sachlich und höflich bleiben.' },
          ],
          say: 'Höflich im Ton, klar in der Sache.',
          recall: { q: 'Schlussformel nach „Dear Sir or Madam“?', a: 'Yours faithfully' },
        },
        {
          id: 'e10-8-2', title: 'Für und Wider abwägen', friend: 'witty',
          intro: 'Im argumentativen Text zeigst du beide Seiten und entscheidest dann.',
          explain: [
            'Aufbau: introduction, pros, cons, conclusion.',
            'On the one hand … On the other hand … Furthermore (außerdem) … Nevertheless (trotzdem) … To sum up, …',
            'despite + Nomen oder -ing; although + Subjekt und Verb.',
          ],
          example: { q: 'Füge ein zweites Argument an: Trains are fast.', steps: ['außerdem = furthermore', 'Furthermore, they are better for the environment.'] },
          tasks: [
            { q: 'Welcher Satz nennt richtig einen Vorteil?', options: ['One advantage of smartphones is that they are small.', 'One advance of smartphones is that they are small.', 'One advantage from smartphones is that they are small.'], how: 'an advantage of …' },
            { q: '___, phones are useful. On the other hand, they distract us.', options: ['On the one hand', 'In the one hand', 'At first hand'], how: 'on the one hand … on the other hand.' },
            { q: 'Cycling is healthy. ___, it is good for the environment.', options: ['Furthermore', 'Nevertheless', 'Otherwise'], how: 'Zweites Argument in dieselbe Richtung: außerdem.' },
            { q: 'Womit leitest du dein Fazit ein?', options: ['To sum up, I think that', 'For ending, I mean that', 'At the end of all, I am meaning that'], how: '„meinen“ heißt hier „think“, nicht „mean“.' },
            { q: '___ the high costs, many young people want to study abroad.', options: ['Despite', 'Although', 'However'], how: 'Vor einem Nomen: despite = trotz.' },
          ],
          say: 'Zwei Seiten zeigen, dann klar entscheiden und begründen.',
          recall: { q: 'Was heißt „nevertheless“?', a: 'trotzdem, dennoch' },
        },
      ],
    },
  ],
};
