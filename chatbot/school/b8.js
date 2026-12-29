export default {
  year: 8,
  chapters: [
    {
      id: 'b8-1',
      title: 'Pilze, Bakterien und Viren',
      branch: '',
      wish: 'Pilze auf einem Waldboden, mit Hut und Stiel; mushrooms forest still life',
      picture: { src: 'img/school/b8-1.jpg', alt: 'Elektronenmikroskopbild: ein Häufchen länglicher E.-coli-Bakterien, nachträglich eingefärbt.', caption: 'Eric Erbe, Farbe: Christopher Pooley, „… cluster of … E. coli bacteria“ (Nr. K11077-1), ohne Jahr. USDA ARS, gemeinfrei.' },
      stations: [
        {
          id: 'b8-1-1',
          title: 'Wie sind sie gebaut und wie vermehren sie sich?',
          friend: 'witty',
          intro: 'Schimmel auf dem Brot, Hefe im Teig, Schnupfen in der Nase: Dahinter stecken drei ganz verschiedene Gruppen.',
          explain: [
            'Bakterien sind winzige Einzeller ohne Zellkern: Ihr Erbgut liegt frei im Zellplasma. Sie haben eine Zellwand und vermehren sich durch Zweiteilung, manche unter günstigen Bedingungen etwa alle 20 Minuten.',
            'Pilze haben Zellen mit Zellkern und machen keine Fotosynthese. Viele bilden ein Geflecht aus feinen Fäden (Myzel) und vermehren sich durch Sporen. Hefe ist ein einzelliger Pilz und vermehrt sich durch Sprossung.',
            'Viren sind keine Zellen: Sie bestehen aus Erbgut in einer Eiweißhülle und haben keinen eigenen Stoffwechsel. Vermehren können sie sich nur in einer Wirtszelle, die dann neue Viren herstellt.',
          ],
          example: {
            q: 'Ein Bakterium teilt sich, und alle Nachkommen teilen sich alle 20 Minuten weiter. Wie viele sind es nach 1 Stunde?',
            steps: ['1 Stunde hat 3 · 20 Minuten, also 3 Teilungen.', 'Verdoppeln: 1 → 2 → 4 → 8.', 'Nach 1 Stunde sind es 8 Bakterien.'],
          },
          tasks: [
            {
              q: 'Was fehlt einer Bakterienzelle im Vergleich zu einer Pflanzenzelle?',
              options: ['Ein Zellkern', 'Eine Zellmembran', 'Erbgut'],
              how: 'Bakterien haben Erbgut und eine Zellmembran, aber das Erbgut liegt ohne Kernhülle im Zellplasma.',
            },
            {
              q: 'Warum gelten Viren meist nicht als Lebewesen?',
              options: ['Sie haben keinen eigenen Stoffwechsel', 'Sie besitzen überhaupt kein eigenes Erbgut', 'Sie bestehen aus nur einer einzigen Zelle'],
              how: 'Viren sind keine Zellen. Sie tragen Erbgut, können aber allein weder wachsen noch sich vermehren.',
            },
            {
              q: '200 Bakterien teilen sich alle 30 Minuten. Alle überleben. Wie viele sind es nach 2 Stunden?',
              number: 3200,
              calc: '200 * 2 ** 4',
              how: '2 Stunden sind 4 · 30 Minuten: 200 · 2 · 2 · 2 · 2 = 3.200.',
            },
            {
              q: 'Was ist bei einem Steinpilz das Myzel?',
              options: ['Das Geflecht feiner Pilzfäden im Boden', 'Der Hut mit den Röhren an der Unterseite', 'Die Gesamtheit der Sporen in der Luft'],
              how: 'Der eigentliche Pilz lebt als Myzel im Boden. Hut und Stiel sind nur der Fruchtkörper.',
            },
            {
              q: 'Was geschieht, nachdem ein Virus sein Erbgut in eine Wirtszelle gebracht hat?',
              options: ['Die Zelle stellt nach diesem Bauplan neue Viren her', 'Das Virus teilt sich wie ein Bakterium in zwei Hälften', 'Das Virus bildet Sporen, die in der Zelle keimen'],
              how: 'Die Wirtszelle baut Virusteile, diese werden zusammengesetzt und freigesetzt.',
            },
          ],
          say: 'Bakterien teilen sich selbst, Pilze bilden Sporen oder Sprosse, Viren lassen sich von Zellen herstellen.',
          recall: { q: 'Was brauchen Viren, um sich zu vermehren?', a: 'Eine Wirtszelle.' },
        },
        {
          id: 'b8-1-2',
          title: 'Nützliche Winzlinge: Biotechnologie und Zersetzer',
          friend: 'cheerful',
          intro: 'Joghurt, Käse und Brot gäbe es ohne Kleinstlebewesen nicht so, wie du sie kennst.',
          explain: [
            'Hefepilze bauen Zucker zu Alkohol und Kohlenstoffdioxid ab (alkoholische Gärung). Das Gas lockert den Teig. Milchsäurebakterien machen aus Milchzucker Milchsäure: Die Milch wird zu Joghurt.',
            'Viele Bakterien und Pilze sind Destruenten: Sie zersetzen tote Pflanzen und Tiere zu Mineralstoffen, die Pflanzen wieder aufnehmen. Auch Kläranlagen und Biogasanlagen arbeiten mit Mikroorganismen.',
            'Heute stellen gentechnisch veränderte Bakterien und Hefen Arzneistoffe wie Insulin her. Aber Vorsicht: Verschimmelte Lebensmittel wie Brot gehören ganz in den Müll, weil Pilzfäden und Gifte unsichtbar weit reichen.',
          ],
          example: {
            q: 'Warum geht ein Hefeteig auf?',
            steps: ['Die Hefe baut Zucker aus dem Teig ab.', 'Dabei entstehen Alkohol und Kohlenstoffdioxid.', 'Die Gasbläschen dehnen den Teig. Beim Backen verdampft der Alkohol größtenteils.'],
          },
          tasks: [
            {
              q: 'Welches Gas lockert einen Hefeteig?',
              options: ['Kohlenstoffdioxid', 'Sauerstoff', 'Stickstoff'],
              how: 'Bei der alkoholischen Gärung entsteht aus Zucker Alkohol und Kohlenstoffdioxid.',
            },
            {
              q: 'Welche Lebewesen machen aus Milch Joghurt?',
              options: ['Milchsäurebakterien', 'Schimmelpilze', 'Grippeviren'],
              how: 'Milchsäurebakterien bauen Milchzucker zu Milchsäure ab, dadurch wird die Milch dick und sauer.',
            },
            {
              q: 'Welche Aufgabe haben Destruenten in einem Ökosystem?',
              options: ['Sie zersetzen tote Stoffe zu Mineralstoffen', 'Sie bauen mit Sonnenlicht Traubenzucker auf', 'Sie jagen Pflanzenfresser und halten ihre Zahl klein'],
              how: 'Destruenten schließen den Stoffkreislauf. Fotosynthese betreiben die Produzenten.',
            },
            {
              q: 'Was tust du mit einem Brot, auf dem an einer Stelle Schimmel wächst?',
              options: ['Das ganze Brot wegwerfen', 'Nur die sichtbare Stelle abschneiden', 'Die Scheiben toasten und dann essen'],
              how: 'Pilzfäden durchziehen weiches Brot unsichtbar, und manche Schimmelgifte überstehen auch Hitze.',
            },
            {
              q: 'Woher stammt der bakterienhemmende Stoff, den Alexander Fleming 1928 entdeckte?',
              options: ['Aus einem Schimmelpilz', 'Aus einem Virus', 'Aus einer Alge'],
              how: 'Fleming bemerkte, dass der Schimmelpilz Penicillium Bakterien hemmt. So wurde Penicillin entdeckt.',
            },
          ],
          say: 'Die meisten Mikroorganismen schaden uns nicht – viele brauchen wir sogar.',
          recall: { q: 'Nenne ein Lebensmittel, das mit Bakterien entsteht.', a: 'Zum Beispiel Joghurt.' },
        },
      ],
    },
    {
      id: 'b8-2',
      title: 'Schutz- und Abwehrsystem beim Menschen',
      branch: '',
      wish: 'Arztbesuch mit Impfung eines Kindes; vaccination doctor child painting',
      picture: { src: 'img/school/b8-2.jpg', alt: 'Mikroskopbild von Blut: viele blasse rote Blutkörperchen und zwei violett gefärbte weiße Blutkörperchen.', caption: 'Dr. Mae Melvin (CDC), „… blood smear … two lymphocytes“, 1966. CDC Public Health Image Library Nr. 20402, gemeinfrei.' },
      stations: [
        {
          id: 'b8-2-1',
          title: 'Haut, Blut und Immunreaktion',
          friend: 'brave',
          intro: 'Jeden Tag treffen Krankheitserreger auf deinen Körper, und meistens merkst du davon nichts.',
          explain: [
            'Zuerst halten Barrieren die Erreger auf: Haut mit Säureschutzmantel, Schleim und Flimmerhärchen in den Atemwegen, Magensäure. Im Blut wehren die weißen Blutzellen ab; rote transportieren Sauerstoff, Blutplättchen helfen bei der Gerinnung.',
            'Fresszellen verschlingen Eindringlinge sofort. Die gezielte Abwehr dauert länger: T-Helferzellen geben Alarm, Plasmazellen (aus B-Zellen) bilden passende Antikörper, T-Killerzellen zerstören befallene Körperzellen.',
            'Gedächtniszellen merken sich den Erreger. Beim nächsten Kontakt läuft die Abwehr so schnell, dass man oft gar nicht krank wird: Man ist immun.',
          ],
          example: {
            q: 'Du schneidest dich in den Finger. Was passiert?',
            steps: ['Die Hautbarriere ist offen, Erreger können eindringen.', 'Blutplättchen helfen, die Wunde zu verschließen.', 'Weiße Blutzellen wehren die Erreger ab; die Stelle kann rot und warm werden.'],
          },
          tasks: [
            {
              q: 'Welche Blutbestandteile dienen vor allem der Abwehr von Krankheitserregern?',
              options: ['Die weißen Blutzellen', 'Die roten Blutzellen', 'Die Blutplättchen'],
              how: 'Rote Blutzellen transportieren Sauerstoff, Blutplättchen helfen bei der Gerinnung.',
            },
            {
              q: 'Was tun Antikörper?',
              options: ['Sie binden passgenau an Merkmale eines Erregers', 'Sie verschlingen und verdauen ganze Bakterien', 'Sie transportieren Sauerstoff zu befallenen Organen'],
              how: 'Antikörper passen wie Schlüssel und Schloss zu Antigenen und verklumpen Erreger. Gefressen werden diese von Fresszellen.',
            },
            {
              q: 'Welche Zellen sorgen dafür, dass die Abwehr beim zweiten Kontakt viel schneller ist?',
              options: ['Gedächtniszellen', 'Rote Blutzellen', 'Hautzellen der Hornschicht'],
              how: 'Gedächtniszellen bleiben lange erhalten und erkennen den Erreger sofort wieder.',
            },
            {
              q: 'Was gehört zu den Barrieren, die Erreger gar nicht erst eindringen lassen?',
              options: ['Schleim und Flimmerhärchen in den Atemwegen', 'Antikörper aus den Plasmazellen', 'Gedächtniszellen im Lymphknoten'],
              how: 'Schleim fängt Erreger ab, Flimmerhärchen befördern ihn hinaus. Die anderen beiden wirken erst nach dem Eindringen.',
            },
          ],
          say: 'Erst Barrieren, dann Fresszellen, dann gezielte Abwehr mit Gedächtnis.',
          recall: { q: 'Welche Zellen bilden Antikörper?', a: 'Plasmazellen, sie entstehen aus B-Zellen.' },
        },
        {
          id: 'b8-2-2',
          title: 'Impfung, Antibiotika, Allergie und HIV',
          friend: 'calm',
          intro: 'Warum hilft ein Antibiotikum nicht gegen Schnupfen, und wovor schützt eine Impfung?',
          explain: [
            'Bei der Schutzimpfung (aktiv) übt der Körper an harmlos gemachten Erregern, ihren Teilen oder deren Bauplan und bildet selbst Antikörper und Gedächtniszellen. Bei der passiven Impfung bekommt man fertige Antikörper: Sie wirken sofort, aber nur kurz.',
            'Antibiotika wirken gegen Bakterien, nicht gegen Viren. Nimm sie nur nach ärztlicher Anweisung, sonst werden Resistenzen gefördert. Bei einer Allergie reagiert das Immunsystem übertrieben auf Harmloses wie Pollen. Bei Verdacht hilft die Ärztin oder der Arzt.',
            'HIV befällt T-Helferzellen; AIDS ist das späte Stadium mit stark geschwächter Abwehr. Übertragung: ungeschützter Sex, Blut, von der Mutter aufs Kind. Händedruck oder Toilette stecken nicht an. Medikamente halten das Virus gut in Schach, heilen HIV aber nicht. Fragen? Arzt oder Beratungsstelle.',
          ],
          example: {
            q: 'Ole hat eine Erkältung durch Viren und will ein Antibiotikum. Ist das sinnvoll?',
            steps: ['Antibiotika greifen Bakterien an, zum Beispiel ihre Zellwand.', 'Viren haben keine Zellwand und keinen eigenen Stoffwechsel.', 'Es hilft also nicht. Ob etwas anderes nötig ist, entscheidet die Ärztin oder der Arzt.'],
          },
          tasks: [
            {
              q: 'Was passiert bei einer Schutzimpfung (aktive Immunisierung)?',
              options: ['Der Körper bildet selbst Antikörper und Gedächtniszellen', 'Man bekommt nur fertige Antikörper, die bald abgebaut sind', 'Die Impfung tötet alle Bakterien im Körper ab'],
              how: 'Aktiv heißt: Das eigene Immunsystem arbeitet und merkt sich den Erreger.',
            },
            {
              q: 'Gegen welche Erreger wirken Antibiotika?',
              options: ['Gegen Bakterien', 'Gegen Viren', 'Gegen Pollen'],
              how: 'Antibiotika stören Bau oder Stoffwechsel von Bakterien. Viren haben beides nicht.',
            },
            {
              q: 'Was ist eine Allergie?',
              options: ['Eine übertriebene Abwehr gegen eigentlich harmlose Stoffe', 'Eine Ansteckung mit besonders kleinen Viren, die durch die Luft fliegen', 'Ein völliger Ausfall des Immunsystems'],
              how: 'Das Immunsystem behandelt zum Beispiel Pollen wie eine Gefahr. Anstecken kann man sich damit nicht.',
            },
            {
              q: 'Auf welchem Weg kann HIV übertragen werden?',
              options: ['Durch ungeschützten Geschlechtsverkehr', 'Durch eine Umarmung', 'Durch das Benutzen derselben Toilette'],
              how: 'HIV wird über bestimmte Körperflüssigkeiten wie Blut übertragen, nicht im normalen Alltag.',
            },
            {
              q: 'Wodurch entstehen antibiotikaresistente Bakterien vermehrt?',
              options: ['Durch häufigen oder falschen Einsatz von Antibiotika', 'Durch Schutzimpfungen gegen Viren', 'Durch gründliches Händewaschen mit Seife'],
              how: 'Unter Antibiotika überleben und vermehren sich vor allem zufällig widerstandsfähige Bakterien.',
            },
          ],
          say: 'Impfen beugt vor, Antibiotika helfen nur gegen Bakterien.',
          recall: { q: 'Welche Körperzellen befällt HIV vor allem?', a: 'Die T-Helferzellen.' },
        },
      ],
    },
    {
      id: 'b8-3',
      title: 'Menschliche Sexualität und Entwicklung',
      branch: '',
      wish: 'Mutter oder Eltern mit neugeborenem Kind; mother newborn baby painting',
      picture: { src: 'img/school/b8-3.jpg', alt: 'Eine Mutter hält ihr Baby mit weißem Häubchen vor gelbem Hintergrund.', caption: 'Vincent van Gogh, „Madame Roulin and Her Baby“, 1888 (Ausschnitt). The Metropolitan Museum of Art, CC0.' },
      stations: [
        {
          id: 'b8-3-1',
          title: 'Ich und die anderen: Identität, Beziehungen, Zyklus',
          friend: 'warm',
          intro: 'In der Pubertät verändert sich viel: der Körper, die Gefühle und die Frage, wer man ist.',
          explain: [
            'Menschen verlieben sich verschieden: heterosexuell, homosexuell, bisexuell; manche spüren kaum sexuelle Anziehung (asexuell). Niemand sucht sich das aus, und es ist keine Krankheit. Trans Menschen erleben ein anderes Geschlecht als das bei der Geburt eingetragene.',
            'In einer guten Beziehung achtet man Grenzen: Du bestimmst über deinen Körper, ein Nein gilt immer. Wenn dich etwas bedrückt, sprich mit einer Vertrauensperson, einer Ärztin oder einem Arzt, oder ruf anonym und kostenlos 116 111 an.',
            'Der Zyklus beginnt am ersten Tag der Blutung und dauert im Mittel etwa 28 Tage, oft auch kürzer oder länger. Etwa 14 Tage vor der nächsten Blutung ist der Eisprung. Ohne Befruchtung wird die aufgebaute Gebärmutterschleimhaut abgestoßen.',
          ],
          example: {
            q: 'Ein Zyklus dauert 30 Tage. Wann ist ungefähr der Eisprung?',
            steps: ['Der Eisprung liegt etwa 14 Tage vor der nächsten Blutung.', '30 − 14 = 16.', 'Also um den 16. Zyklustag. Er kann sich aber verschieben.'],
          },
          tasks: [
            {
              q: 'Was ist der erste Tag des Menstruationszyklus?',
              options: ['Der erste Tag der Blutung', 'Der Tag des Eisprungs', 'Der letzte Tag der Blutung'],
              how: 'Man zählt vom ersten Tag einer Blutung bis zum Tag vor der nächsten.',
            },
            {
              q: 'Was geschieht beim Eisprung?',
              options: ['Eine reife Eizelle verlässt den Eierstock', 'Die Eizelle nistet sich in der Gebärmutter ein', 'Die Gebärmutterschleimhaut wird abgestoßen'],
              how: 'Die Eizelle gelangt vom Eierstock in den Eileiter.',
            },
            {
              q: 'Welche Aussage über sexuelle Orientierung stimmt?',
              options: ['Man sucht sie sich nicht aus, und sie ist keine Krankheit', 'Man legt sie mit einem Entschluss selbst fest', 'Sie steht schon am Aussehen eines Menschen fest'],
              how: 'Zu wem man sich hingezogen fühlt, ist keine Entscheidung und lässt sich nicht am Aussehen ablesen.',
            },
            {
              q: 'Jemand möchte dich küssen, und du willst das nicht. Was gilt?',
              options: ['Dein Nein muss beachtet werden', 'Wer befreundet ist, darf trotzdem', 'Nur ein wiederholtes Nein zählt'],
              how: 'Über den eigenen Körper bestimmt jede Person selbst. Schon das erste Nein gilt.',
            },
          ],
          say: 'Menschen sind verschieden, und Respekt vor Grenzen gilt für alle.',
          recall: { q: 'Wann im Zyklus ist ungefähr der Eisprung?', a: 'Etwa 14 Tage vor der nächsten Blutung.' },
        },
        {
          id: 'b8-3-2',
          title: 'Schwangerschaft, Geburt und Verhütung',
          friend: 'calm',
          intro: 'Aus einer einzigen Zelle wird in rund neun Monaten ein Kind.',
          explain: [
            'Eine Samenzelle befruchtet die Eizelle meist im Eileiter. Nach einigen Tagen nistet sich der Keim in der Gebärmutter ein. Bis zum Ende der 8. Woche nach der Befruchtung heißt er Embryo, danach Fetus.',
            'Über Plazenta und Nabelschnur bekommt das Kind Sauerstoff und Nährstoffe; auch Alkohol und Nikotin gelangen hinüber und können dem Kind schaden. Die Geburt läuft in Eröffnungsphase, Austreibung und Nachgeburt ab.',
            'Verhütung: Das Kondom schützt, richtig angewendet, gut vor Schwangerschaft und senkt das Risiko sexuell übertragbarer Krankheiten, aber nie zu 100 %. Die Pille verhindert vor allem den Eisprung, schützt aber nicht vor Ansteckung. Berate dich dazu in einer Arztpraxis oder Beratungsstelle.',
          ],
          example: {
            q: 'Warum kann man sich nicht auf „sichere Tage“ verlassen?',
            steps: ['Der Eisprung kann sich verschieben, besonders bei Jugendlichen.', 'Samenzellen können im Körper einige Tage überleben.', 'Deshalb ist Tagezählen keine sichere Verhütung.'],
          },
          tasks: [
            {
              q: 'Wo findet die Befruchtung der Eizelle normalerweise statt?',
              options: ['Im Eileiter', 'Im Eierstock', 'In der Harnblase'],
              how: 'Nach dem Eisprung wartet die Eizelle im Eileiter. Erst danach wandert der Keim in die Gebärmutter.',
            },
            {
              q: 'Welches Organ tauscht Stoffe zwischen dem Blut der Mutter und des Kindes aus?',
              options: ['Die Plazenta', 'Die Fruchtblase', 'Der Eierstock'],
              how: 'In der Plazenta wandern Stoffe hinüber, ohne dass sich die beiden Blutkreisläufe direkt mischen.',
            },
            {
              q: 'Welches Verhütungsmittel senkt auch das Risiko, sich mit HIV anzustecken?',
              options: ['Das Kondom', 'Die Antibabypille', 'Das Zählen der Zyklustage'],
              how: 'Das Kondom verhindert den Austausch von Körperflüssigkeiten. Die Pille schützt nicht vor Erregern.',
            },
            {
              q: 'Wie heißt das Kind im Mutterleib ab der 9. Woche nach der Befruchtung?',
              options: ['Fetus', 'Embryo', 'Zygote'],
              how: 'Zygote ist die befruchtete Eizelle, Embryo heißt der Keim bis zum Ende der 8. Woche.',
            },
            {
              q: 'In welcher Reihenfolge läuft eine Geburt ab?',
              options: ['Eröffnung, Austreibung, Nachgeburt', 'Austreibung, Eröffnung, Nachgeburt', 'Nachgeburt, Eröffnung, Austreibung'],
              how: 'Erst weitet sich der Muttermund, dann wird das Kind geboren, zuletzt löst sich die Plazenta.',
            },
          ],
          say: 'Wer verhütet, übernimmt Verantwortung – am besten beide gemeinsam.',
          recall: { q: 'Wodurch bekommt das Ungeborene Nährstoffe?', a: 'Über Plazenta und Nabelschnur.' },
        },
      ],
    },
    {
      id: 'b8-4',
      title: 'Evolution',
      branch: '',
      wish: 'Fossil des Urvogels Archaeopteryx oder Finken der Galápagos-Inseln; Archaeopteryx fossil, Galapagos finches',
      picture: { src: 'img/school/b8-4.jpg', alt: 'Mehrere versteinerte Fische mit sichtbaren Gräten in einer hellen Steinplatte.', caption: 'Annie Scott (USGS), „Green River Formation Fish Fossils“, 2019. USGS, Public Domain.' },
      stations: [
        {
          id: 'b8-4-1',
          title: 'Darwin, Mutation und Selektion',
          friend: 'witty',
          intro: 'Warum passen Schnäbel, Pfoten und Flossen so gut zu dem, was ein Tier tut?',
          explain: [
            'Lebewesen einer Art sind nicht alle gleich. Neue erbliche Unterschiede entstehen durch Mutationen, also zufällige Veränderungen im Erbgut, und werden bei der Fortpflanzung neu gemischt.',
            'Selektion heißt Auslese: Wer besser an die Umwelt angepasst ist, hat im Mittel mehr Nachkommen und gibt seine Anlagen häufiger weiter. Über viele Generationen kann sich eine Art verändern; getrennte Gruppen können zu neuen Arten werden.',
            'Charles Darwin beschrieb die Auslese 1859 in „Über die Entstehung der Arten“. Lamarck hatte vorher angenommen, im Leben erworbene Eigenschaften würden vererbt. Das gilt für antrainierte Muskeln oder gestreckte Hälse nicht.',
          ],
          example: {
            q: 'Auf rußgeschwärzten Bäumen wurden dunkle Birkenspanner häufiger. Warum?',
            steps: ['Es gab helle und, durch Mutation, dunkle Falter.', 'Auf dunkler Rinde entdeckten Vögel die hellen eher.', 'Dunkle überlebten öfter und hatten mehr Nachkommen.'],
          },
          tasks: [
            {
              q: 'Was ist eine Mutation?',
              options: ['Eine zufällige Veränderung im Erbgut', 'Eine gezielte Anpassung, weil ein Tier sie braucht', 'Eine durch Training gestärkte Muskulatur'],
              how: 'Mutationen geschehen ungerichtet. Erst die Selektion entscheidet, ob sie sich ausbreiten.',
            },
            {
              q: 'Was bedeutet in der Evolution „gut angepasst“ vor allem?',
              options: ['Im Mittel mehr fortpflanzungsfähige Nachkommen zu haben', 'Immer das größte und stärkste Tier zu sein', 'Möglichst alt zu werden, auch ohne Nachkommen'],
              how: 'Entscheidend ist, wie oft die eigenen Erbanlagen an die nächste Generation weitergegeben werden.',
            },
            {
              q: 'Wie erklärt Darwins Theorie den langen Hals der Giraffe?',
              options: ['Tiere mit angeboren längerem Hals hatten mehr Nachkommen', 'Die Tiere streckten den Hals und vererbten die Dehnung', 'Alle Giraffen bekamen gleichzeitig dieselbe Mutation'],
              how: 'Zuerst gibt es erbliche Unterschiede, dann wirkt die Auslese. Dass die Dehnung vererbt wird, war Lamarcks Idee.',
            },
            {
              q: 'Was begünstigt, dass aus einer Art zwei Arten werden?',
              options: ['Die Trennung von Gruppen, etwa auf verschiedenen Inseln', 'Die ständige Vermischung aller Tiere einer Art miteinander', 'Völlig gleiche Erbanlagen bei allen Tieren'],
              how: 'Getrennte Gruppen (Isolation) entwickeln sich unabhängig weiter, wie die Finken auf Galápagos.',
            },
          ],
          say: 'Mutation liefert Unterschiede, Selektion wählt aus.',
          recall: { q: 'Welche zwei Vorgänge treiben die Evolution an, die du kennst?', a: 'Mutation und Selektion.' },
        },
        {
          id: 'b8-4-2',
          title: 'Belege, Verwandtschaft und die Herkunft des Menschen',
          friend: 'brave',
          intro: 'In Solnhofen in Bayern kam ein Tier aus dem Stein, halb Saurier, halb Vogel.',
          explain: [
            'Fossilien zeigen Lebewesen früherer Zeiten. Der etwa 150 Millionen Jahre alte Archaeopteryx hatte Federn wie ein Vogel, aber Zähne und eine lange Schwanzwirbelsäule. Er ist eine Übergangsform.',
            'Homologe Organe haben denselben Grundbauplan durch gemeinsame Vorfahren, wie Menschenarm und Walflosse. Analoge Organe erfüllen dieselbe Aufgabe, sind aber unabhängig entstanden. Eine Art umfasst Lebewesen, die gemeinsam fruchtbare Nachkommen haben können.',
            'Der Mensch gehört zu den Säugetieren, Primaten und Menschenaffen. Er stammt nicht vom Schimpansen ab: Beide haben gemeinsame Vorfahren vor mehreren Millionen Jahren. Homo sapiens entstand vor rund 300.000 Jahren in Afrika.',
          ],
          example: {
            q: 'Sind Vogelflügel und Insektenflügel homolog oder analog?',
            steps: ['Beide dienen zum Fliegen.', 'Der Vogelflügel hat Knochen, der Insektenflügel besteht aus Chitin.', 'Anderer Bauplan, gleiche Aufgabe: analog.'],
          },
          tasks: [
            {
              q: 'Welches Paar besteht aus homologen Organen?',
              options: ['Arm des Menschen und Flügel der Fledermaus', 'Flügel des Schmetterlings und Flügel der Amsel', 'Kiemen des Fisches und Lunge des Regenpfeifers'],
              how: 'Arm und Fledermausflügel haben die gleichen Knochen in gleicher Anordnung.',
            },
            {
              q: 'Warum gilt Archaeopteryx als Übergangsform?',
              options: ['Er vereint Merkmale von Reptilien und Vögeln', 'Er lebt heute noch unverändert weiter', 'Er war der direkte Vorfahr des Menschen'],
              how: 'Federn und Flügel wie bei Vögeln, Zähne und langer Knochenschwanz wie bei Reptilien.',
            },
            {
              q: 'Wie ist der Mensch mit dem Schimpansen verwandt?',
              options: ['Beide haben gemeinsame Vorfahren', 'Der Mensch stammt vom heutigen Schimpansen ab', 'Der Schimpanse stammt vom Homo sapiens ab'],
              how: 'Die beiden Linien haben sich vor mehreren Millionen Jahren getrennt.',
            },
            {
              q: 'Wo entstand nach heutigem Wissen der Homo sapiens?',
              options: ['In Afrika', 'In Europa', 'In Australien'],
              how: 'Die ältesten Funde stammen aus Afrika. Von dort breitete sich der Mensch aus.',
            },
            {
              q: 'Wofür steht im Namen Homo sapiens das Wort Homo?',
              options: ['Für die Gattung', 'Für die Art allein', 'Für die Klasse'],
              how: 'Die zweiteilige Benennung nach Linné nennt zuerst die Gattung, dann den Artzusatz.',
            },
          ],
          say: 'Fossilien und Baupläne zeigen: Alle Lebewesen sind miteinander verwandt.',
          recall: { q: 'Was sind homologe Organe?', a: 'Organe mit gleichem Grundbauplan durch gemeinsame Vorfahren.' },
        },
      ],
    },
  ],
};
