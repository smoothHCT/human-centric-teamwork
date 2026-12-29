export default {
  year: 10,
  chapters: [
    {
      id: 'b10-1',
      title: 'Genetik',
      branch: '',
      wish: 'Gregor Mendel im Klostergarten mit Erbsenpflanzen oder Modell der DNA-Doppelhelix; Gregor Mendel, pea plants, DNA model',
      picture: { src: 'img/school/b10-1.jpg', alt: 'Maiskolben mit ganz verschiedenen Körnern: rot, gelb, gesprenkelt und fast schwarz.', caption: 'Keith Weller, „These ears of corn demonstrate … mutations …“ (Nr. K8712-1), ohne Jahr. USDA ARS, gemeinfrei.' },
      stations: [
        {
          id: 'b10-1-1',
          title: 'Von der DNA zum Protein',
          friend: 'witty',
          intro: 'In fast jeder deiner Zellen steckt eine Bauanleitung, die mit nur vier Buchstaben geschrieben ist.',
          explain: [
            'Die DNA ist eine Doppelhelix aus Nukleotiden. Ihre vier Basen paaren sich immer gleich: Adenin mit Thymin, Guanin mit Cytosin. Im Zellkern ist die DNA auf Chromosomen verteilt; die Körperzellen des Menschen haben in der Regel 46.',
            'Ein Gen ist ein DNA-Abschnitt mit der Information meist für ein Protein. Bei der Transkription entsteht im Zellkern eine Abschrift, die mRNA. Sie enthält Uracil statt Thymin.',
            'Bei der Translation liest ein Ribosom die mRNA. Jeweils drei Basen (ein Codon) stehen für eine Aminosäure, die eine tRNA herbeibringt. So entsteht eine Kette: das Protein.',
          ],
          example: {
            q: 'Der abgelesene DNA-Strang hat die Basenfolge T A C G G A. Wie lautet die mRNA?',
            steps: ['Zu jeder Base gehört der Partner: T → A, A → U, C → G, G → C.', 'Die mRNA lautet A U G C C U.', 'Das sind zwei Codons: AUG und CCU.'],
          },
          tasks: [
            {
              q: 'Welche Base paart sich in der DNA mit Guanin?',
              options: ['Cytosin', 'Thymin', 'Adenin'],
              how: 'Die Paare sind Adenin–Thymin und Guanin–Cytosin.',
            },
            {
              q: 'In einer doppelsträngigen DNA sind 30 % der Basen Adenin. Wie viel Prozent sind Guanin?',
              number: 20,
              calc: '(100 - 2 * 30) / 2',
              unit: '%',
              how: 'Thymin ebenfalls 30 %. Rest 40 %, je zur Hälfte Guanin und Cytosin: 20 %.',
            },
            {
              q: 'Wo im Zellinneren werden bei der Translation die Aminosäuren verknüpft?',
              options: ['An den Ribosomen', 'Im Zellkern', 'In der Zellmembran'],
              how: 'Im Zellkern entsteht die mRNA, übersetzt wird sie an den Ribosomen.',
            },
            {
              q: 'Ein Protein besteht aus 150 Aminosäuren. Wie viele Basen der mRNA legen diese Aminosäuren fest?',
              number: 450,
              calc: '150 * 3',
              how: 'Je Aminosäure ein Codon aus 3 Basen: 150 · 3 = 450. Das Stoppsignal zählt hier nicht mit.',
            },
            {
              q: 'Der abgelesene DNA-Strang hat die Folge A A T G. Welche mRNA entsteht?',
              options: ['U U A C', 'T T A C', 'A A U G'],
              how: 'A → U, T → A, G → C. Thymin kommt in der mRNA nicht vor.',
            },
          ],
          say: 'DNA wird zu mRNA abgeschrieben, mRNA wird in Protein übersetzt.',
          recall: { q: 'Wie viele Basen bilden ein Codon?', a: 'Drei.' },
        },
        {
          id: 'b10-1-2',
          title: 'Zellteilung und die Regeln von Mendel',
          friend: 'cheerful',
          intro: 'Warum siehst du deinen Verwandten ähnlich und bist doch keine Kopie von jemandem?',
          explain: [
            'Die Mitose dient Wachstum und Ersatz: Aus einer Zelle werden zwei erbgleiche mit 46 Chromosomen. Die Meiose bildet Keimzellen mit 23 Chromosomen, neu gemischt. Bei der Befruchtung kommen wieder 46 zusammen.',
            'Von jedem Gen hat man meist zwei Ausgaben (Allele). Sind sie gleich, ist man reinerbig, sonst mischerbig. Ein dominantes Allel (A) setzt sich gegen ein rezessives (a) durch. Der Genotyp sind die Anlagen, der Phänotyp ist das Erscheinungsbild.',
            'Mendel kreuzte Erbsen. Uniformitätsregel: AA × aa ergibt nur Aa. Spaltungsregel: Aa × Aa ergibt bei dominant-rezessivem Erbgang im Mittel 3 : 1 im Erscheinungsbild. Unabhängigkeitsregel: Merkmale auf verschiedenen Chromosomen werden unabhängig vererbt.',
          ],
          example: {
            q: 'Zwei Erbsen mit dem Genotyp Aa werden gekreuzt. A = gelb (dominant), a = grün. Was kommt heraus?',
            steps: ['Jede Pflanze gibt A oder a weiter.', 'Möglich sind AA, Aa, aA und aa, alle gleich wahrscheinlich.', '3 von 4 sind gelb, 1 von 4 ist grün.'],
          },
          tasks: [
            {
              q: 'Was entsteht bei der Mitose einer Körperzelle des Menschen?',
              options: ['Zwei erbgleiche Zellen mit je 46 Chromosomen', 'Vier verschiedene Zellen mit je 23 Chromosomen', 'Zwei Zellen mit je 23 Chromosomen'],
              how: 'Vor der Mitose wird die DNA verdoppelt und dann gleich verteilt.',
            },
            {
              q: 'Wozu dient die Meiose?',
              options: ['Zur Bildung von Keimzellen', 'Zur Heilung einer Schürfwunde', 'Zum Wachstum der Knochen'],
              how: 'Nur die Meiose halbiert den Chromosomensatz. Wachstum und Wundheilung laufen über die Mitose.',
            },
            {
              q: 'Zwei mischerbige Eltern (Aa × Aa): Mit wie viel Prozent Wahrscheinlichkeit ist ein Nachkomme aa?',
              number: 25,
              calc: '1 / 4 * 100',
              unit: '%',
              how: 'Von AA, Aa, aA, aa ist eine von vier Möglichkeiten aa.',
            },
            {
              q: 'Wie nennt man das sichtbare Erscheinungsbild eines Merkmals?',
              options: ['Phänotyp', 'Genotyp', 'Allel'],
              how: 'Der Genotyp beschreibt die Anlagen, der Phänotyp das, was sich zeigt.',
            },
            {
              q: 'Reinerbig gelbe (AA) und reinerbig grüne (aa) Erbsen werden gekreuzt, Gelb ist dominant. Wie sieht die F1 aus?',
              options: ['Alle gelb und mischerbig', 'Zur Hälfte gelb und zur Hälfte grün', 'Alle grün und reinerbig'],
              how: 'Uniformitätsregel: Jeder Nachkomme erhält A und a, also Aa.',
            },
          ],
          say: 'Mitose kopiert, Meiose halbiert und mischt.',
          recall: { q: 'Wie viele Chromosomen hat eine menschliche Keimzelle in der Regel?', a: '23.' },
        },
        {
          id: 'b10-1-3',
          title: 'Stammbäume, Mutationen und Gentechnik',
          friend: 'calm',
          intro: 'Genetik hilft, Krankheiten zu verstehen – und wirft Fragen auf, über die unsere Gesellschaft streitet.',
          explain: [
            'Im Stammbaum steht ein Quadrat für männlich, ein Kreis für weiblich, ausgefüllt heißt betroffen. Haben zwei nicht betroffene Eltern ein betroffenes Kind, ist der Erbgang in der Regel rezessiv. Rot-Grün-Sehschwäche liegt auf dem X-Chromosom und trifft öfter Jungen.',
            'Mutationen verändern das Erbgut, etwa durch UV-Strahlung; vererbt werden nur die in Keimzellen. Bei Trisomie 21 ist das Chromosom 21 dreimal vorhanden. Mukoviszidose ist rezessiv erblich. Fragen zur eigenen Familie klärt eine genetische Beratung in einer Arztpraxis.',
            'Gentechnik überträgt oder verändert Gene gezielt, etwa mit der Genschere CRISPR/Cas; Bakterien stellen so Insulin her. Stammzellen können sich teilen und zu Fachzellen werden. Embryonale sind vielseitiger, ihre Gewinnung ist ethisch umstritten.',
          ],
          example: {
            q: 'Zwei gesunde Eltern haben ein Kind mit Mukoviszidose. Was folgt daraus?',
            steps: ['Das Kind hat zwei Allele für die Krankheit (aa).', 'Es hat je eines von beiden Eltern bekommen.', 'Beide Eltern sind gesunde Überträger (Aa).'],
          },
          tasks: [
            {
              q: 'Zwei nicht betroffene Eltern haben ein betroffenes Kind. Was spricht das für den Erbgang?',
              options: ['Er ist rezessiv', 'Er ist dominant', 'Er ist intermediär'],
              how: 'Die Eltern tragen das Allel verdeckt. Bei einem dominanten Allel wären sie in der Regel selbst betroffen.',
            },
            {
              q: 'Warum ist die Rot-Grün-Sehschwäche bei Männern häufiger?',
              options: ['Sie haben nur ein X-Chromosom, ein zweites gleicht nichts aus', 'Das Gen dafür liegt auf dem Y-Chromosom, das nur Männer haben', 'Männer haben zwei X-Chromosomen mehr als Frauen'],
              how: 'Bei XX kann das zweite X das veränderte Allel ausgleichen, bei XY nicht.',
            },
            {
              q: 'Welche Mutation kann an Kinder vererbt werden?',
              options: ['Eine Mutation in einer Keimzelle', 'Eine Mutation in einer Hautzelle durch Sonnenbrand', 'Eine Mutation in einer Muskelzelle'],
              how: 'Nur Ei- und Samenzellen (und ihre Vorläufer) geben Erbgut an die Nachkommen weiter.',
            },
            {
              q: 'Was kennzeichnet Stammzellen?',
              options: ['Sie können sich teilen und zu spezialisierten Zellen werden', 'Sie haben keinen Zellkern und kein Erbgut', 'Sie können sich nach der Geburt nie mehr teilen'],
              how: 'Auch Erwachsene haben Stammzellen, zum Beispiel im Knochenmark für neue Blutzellen.',
            },
            {
              q: 'Wie gewinnt man mit Gentechnik menschliches Insulin?',
              options: ['Man bringt das Gen dafür in Bakterien oder Hefen ein', 'Man züchtet besonders zuckerreiche Pflanzen', 'Man bestrahlt Bakterien, bis zufällig Zucker entsteht'],
              how: 'Die veränderten Mikroorganismen lesen das Gen ab und stellen das Protein Insulin her.',
            },
          ],
          say: 'Wissen über Gene ist mächtig – was man damit tut, muss gut abgewogen werden.',
          recall: { q: 'Was ist bei Trisomie 21 anders?', a: 'Das Chromosom 21 ist dreimal vorhanden.' },
        },
      ],
    },
    {
      id: 'b10-2',
      title: 'Lokale und globale Auswirkungen auf Ökosysteme durch Eingriffe des Menschen',
      branch: '',
      wish: 'Flusslandschaft oder Wiese, in die der Mensch eingreift; river landscape factory fields oil painting',
      picture: { src: 'img/school/b10-2.jpg', alt: 'Blick aus dem All auf Regenwald, der von vielen hellen Rodungsstreifen durchzogen ist.', caption: '„Deforestation, Rondonia, Brazil“, Aufnahme aus dem Space Shuttle (STS-46), 1992. NASA, gemeinfrei.' },
      stations: [
        {
          id: 'b10-2-1',
          title: 'Stoffströme und Artenrückgang',
          friend: 'brave',
          intro: 'Was auf einem Feld gestreut wird, kann Wochen später in einem See ankommen.',
          explain: [
            'Zu viel Dünger gelangt in Gewässer (Eutrophierung): Algen wachsen massenhaft. Sterben sie, verbrauchen Zersetzer viel Sauerstoff, und Fische können ersticken.',
            'Manche Schadstoffe werden kaum abgebaut und reichern sich in der Nahrungskette an. Am Ende, etwa bei Greifvögeln, ist die Menge am größten. Verbranntes Erdöl, Gas und Kohle bringen zusätzliches CO2 in die Atmosphäre und verstärken den Treibhauseffekt.',
            'Viele Arten gehen zurück, vor allem weil Lebensräume verschwinden oder intensiv genutzt werden. Dazu kommen Schadstoffe, Klimawandel, Übernutzung und eingeschleppte Arten. Rote Listen zeigen, welche Arten gefährdet sind.',
          ],
          example: {
            q: 'Warum trifft ein langlebiges Gift den Greifvogel stärker als die Wasserpflanze?',
            steps: ['Pflanzen nehmen kleine Mengen auf.', 'Jedes Tier frisst viele Lebewesen der Stufe darunter und speichert das Gift.', 'Am Ende der Kette ist die Konzentration am höchsten.'],
          },
          tasks: [
            {
              q: 'Was ist Eutrophierung eines Sees?',
              options: ['Eine Überversorgung mit Nährstoffen', 'Eine Versalzung durch Meerwasser', 'Ein Mangel an allen Mineralstoffen'],
              how: 'Vor allem Stickstoff- und Phosphorverbindungen lassen die Algen stark wachsen.',
            },
            {
              q: 'Warum wird nach einer Algenblüte oft der Sauerstoff im See knapp?',
              options: ['Zersetzer verbrauchen ihn beim Abbau toter Algen', 'Tote Algen betreiben besonders viel Fotosynthese', 'Fische geben dann keinen Sauerstoff mehr ab'],
              how: 'Der Abbau großer Mengen toter Biomasse durch Bakterien braucht Sauerstoff.',
            },
            {
              q: 'In welchem Glied einer Nahrungskette ist ein kaum abbaubares Gift meist am stärksten angereichert?',
              options: ['Beim Endkonsumenten, etwa einem Greifvogel', 'Bei den Algen am Anfang der Kette', 'Bei den Kleinkrebsen, die Algen fressen'],
              how: 'Von Stufe zu Stufe nimmt die Konzentration im Körper zu.',
            },
            {
              q: 'Was gilt weltweit als besonders wichtige Ursache für den Artenrückgang an Land?',
              options: ['Der Verlust von Lebensräumen', 'Die Einrichtung von Nationalparks', 'Die Zunahme blühender Wiesen'],
              how: 'Rodung, Bebauung und intensive Landnutzung nehmen vielen Arten ihren Platz zum Leben.',
            },
          ],
          say: 'In der Natur verschwindet nichts einfach – Stoffe wandern weiter.',
          recall: { q: 'Was passiert mit kaum abbaubaren Giften in der Nahrungskette?', a: 'Sie reichern sich an.' },
        },
        {
          id: 'b10-2-2',
          title: 'Schützen, abwägen, anders konsumieren',
          friend: 'cheerful',
          intro: 'Was du kaufst und wie du unterwegs bist, wirkt weit über deinen Wohnort hinaus.',
          explain: [
            'Schutzgebiete, verbundene Biotope, Blühstreifen und Uferrandstreifen geben Arten Raum. Der Bayerische Wald wurde 1970 Deutschlands erster Nationalpark: Dort soll sich die Natur weitgehend selbst entwickeln.',
            'Der ökologische Fußabdruck gibt an, wie viel Fläche nötig wäre, um die verbrauchten Güter herzustellen und Abfälle wie CO2 aufzunehmen. Die Menschheit verbraucht derzeit mehr, als die Erde nachliefern kann.',
            'Nachhaltig heißt, so zu wirtschaften, dass auch künftige Generationen gut leben können. Beispiele: Dinge länger nutzen und reparieren, Bahn, Bus oder Rad, regional und saisonal einkaufen. Auch Politik und Firmen tragen Verantwortung.',
          ],
          example: {
            q: 'Erdbeeren im Januar oder Äpfel aus dem Lager der Region: Was ist zu bedenken?',
            steps: ['Erdbeeren im Winter kommen meist von weit her oder aus beheizten Häusern.', 'Regionale Lageräpfel brauchen Kühlung, aber kurze Wege.', 'Meist haben die Äpfel die bessere Bilanz. Man vergleicht den ganzen Weg.'],
          },
          tasks: [
            {
              q: 'Was misst der ökologische Fußabdruck?',
              options: ['Die Fläche, die der Lebensstil beansprucht', 'Die Zahl der Schritte, die man am Tag geht', 'Die Zahl der Tierarten in einem Wald'],
              how: 'Er rechnet Verbrauch und Abfälle in benötigte Land- und Wasserfläche um.',
            },
            {
              q: 'Wozu dient ein Biotopverbund?',
              options: ['Tiere und Pflanzen können zwischen Lebensräumen wandern', 'Felder werden zu größeren Flächen zusammengelegt', 'Straßen verbinden Naturschutzgebiete mit Parkplätzen'],
              how: 'Hecken, Gewässer und Trittsteine verhindern, dass kleine Bestände isoliert bleiben.',
            },
            {
              q: 'Welches Handeln spart in der Regel die meisten neuen Rohstoffe?',
              options: ['Ein Handy länger nutzen und reparieren lassen', 'Jedes Jahr das neueste Handy kaufen', 'Das alte Handy in den Restmüll werfen und neu kaufen'],
              how: 'Für jedes neue Gerät werden Metalle abgebaut und Energie verbraucht. Alte Geräte gehören ins Recycling.',
            },
            {
              q: 'Was bedeutet Nachhaltigkeit?',
              options: ['Nur so viel zu nutzen, wie auf Dauer nachkommen kann', 'Möglichst viel zu verbrauchen, solange es billig ist', 'Jede Nutzung der Natur vollständig zu verbieten'],
              how: 'Nutzen ja, aber so, dass auch spätere Generationen noch genug haben.',
            },
          ],
          say: 'Schützen kann man nur gemeinsam – im Alltag, in der Gemeinde und weltweit.',
          recall: { q: 'Was heißt nachhaltig wirtschaften?', a: 'So nutzen, dass auch künftige Generationen genug haben.' },
        },
      ],
    },
    {
      id: 'b10-3',
      title: 'Verantwortungsvolle Elternschaft',
      branch: '',
      wish: 'Familie, die sich um ein kleines Kind kümmert; family parents child interior painting',
      picture: { src: 'img/school/b10-3.jpg', alt: 'Ein leerer Spielplatz mit Klettergerüsten und Autoreifen zwischen großen Bäumen.', caption: 'Carol M. Highsmith, „Playground designed by the Rural Studio, Newbern, Alabama“, 2010. Library of Congress, keine bekannten Rechtebeschränkungen.' },
      stations: [
        {
          id: 'b10-3-1',
          title: 'Vorsorge, Reproduktionsmedizin und Abbruch',
          friend: 'calm',
          intro: 'Rund um eine Schwangerschaft gibt es viel Medizin und manche schwere Entscheidung.',
          explain: [
            'Vorsorge mit Mutterpass und Ultraschall begleitet die Schwangerschaft. Alkohol, Nikotin und Drogen können das Kind schädigen. Ein Bluttest (NIPT) schätzt das Risiko für bestimmte Trisomien; sicherer ist etwa eine Fruchtwasseruntersuchung mit kleinem Eingriffsrisiko.',
            'Bei unerfülltem Kinderwunsch kann die Medizin helfen: Bei der Insemination werden Samenzellen in die Gebärmutter gebracht, bei der IVF wird die Eizelle außerhalb des Körpers befruchtet, bei der ICSI dafür eine Samenzelle eingespritzt.',
            'Ein Abbruch ist in Deutschland in den ersten 12 Wochen nach der Empfängnis straffrei, wenn er nach Pflichtberatung und 3 Tagen Wartezeit ärztlich erfolgt. Die Ansichten dazu gehen auseinander. Wer betroffen ist, findet Hilfe bei Beratungsstellen und in Arztpraxen.',
          ],
          example: {
            q: 'Ein NIPT zeigt ein erhöhtes Risiko für Trisomie 21. Ist das schon eine Diagnose?',
            steps: ['Der Test untersucht Erbgutspuren im Blut der Schwangeren.', 'Er gibt nur eine Wahrscheinlichkeit an.', 'Sicherheit bringt erst eine weitere Untersuchung. Man darf darauf auch verzichten: Es gibt ein Recht auf Nichtwissen.'],
          },
          tasks: [
            {
              q: 'Was geschieht bei der In-vitro-Fertilisation (IVF)?',
              options: ['Die Eizelle wird außerhalb des Körpers befruchtet', 'Samenzellen werden in die Gebärmutter gebracht, sonst nichts', 'Das Kind wächst bis zur Geburt in einem Gerät heran'],
              how: 'Nach der Befruchtung im Labor wird der Embryo in die Gebärmutter eingesetzt.',
            },
            {
              q: 'Welche Aussage zum Alkohol in der Schwangerschaft stimmt?',
              options: ['Es ist keine unbedenkliche Menge bekannt', 'Ein Glas am Tag schadet dem Kind sicher nicht', 'Die Plazenta hält Alkohol vollständig zurück'],
              how: 'Alkohol gelangt über die Plazenta zum Kind und kann dauerhafte Schäden verursachen.',
            },
            {
              q: 'Was ist in Deutschland Voraussetzung für einen straffreien Abbruch nach der Beratungsregelung?',
              options: ['Eine Beratung bei einer anerkannten Stelle', 'Die Erlaubnis eines Gerichts', 'Die Zustimmung des Arbeitgebers'],
              how: 'Dazu gehören außerdem 3 Tage Wartezeit, ein ärztlicher Eingriff und die 12-Wochen-Frist.',
            },
            {
              q: 'Was liefert ein nicht-invasiver Pränataltest (NIPT) auf Trisomie 21?',
              options: ['Eine Aussage über die Wahrscheinlichkeit', 'Eine endgültig gesicherte Diagnose', 'Eine Behandlung der Trisomie'],
              how: 'Er ist ein Suchtest aus dem Blut der Mutter. Auffällige Ergebnisse müssen überprüft werden.',
            },
          ],
          say: 'Gute Beratung hilft, informiert und ohne Druck zu entscheiden.',
          recall: { q: 'Was bedeutet das Recht auf Nichtwissen?', a: 'Man darf eine Untersuchung des Erbguts ablehnen.' },
        },
        {
          id: 'b10-3-2',
          title: 'Verantwortung in Familie und Erziehung',
          friend: 'warm',
          intro: 'Ein Baby kann noch nichts allein – es braucht Menschen, die verlässlich da sind.',
          explain: [
            'Kinder brauchen Nahrung, Pflege, Sicherheit, Zuwendung und Anregung. Wer prompt und liebevoll reagiert, fördert eine sichere Bindung. Ein Baby darf man niemals schütteln: Das kann lebensgefährlich sein. Wenn es zu viel wird, sicher ablegen und Hilfe holen.',
            'Laut Grundgesetz sind Pflege und Erziehung Recht und Pflicht der Eltern. Kinder haben ein Recht auf gewaltfreie Erziehung: Körperliche Strafen und seelische Verletzungen sind verboten. Gute Erziehung verbindet Wärme mit klaren, erklärten Regeln.',
            'Hilfe gibt es bei Frühen Hilfen, Erziehungsberatung und Jugendamt. Erlebst du zu Hause Gewalt oder Überforderung, sprich mit einer Vertrauensperson, einer Ärztin oder einem Arzt. Kostenlos und anonym erreichst du das Kinder- und Jugendtelefon unter 116 111.',
          ],
          example: {
            q: 'Ein Vater ist nachts verzweifelt, weil das Baby nicht aufhört zu schreien. Was kann er tun?',
            steps: ['Das Baby sicher ins Bettchen legen.', 'Kurz aus dem Zimmer gehen, durchatmen und regelmäßig nachsehen.', 'Unterstützung holen; bei Sorge um das Kind eine Arztpraxis oder den Notruf 112.'],
          },
          tasks: [
            {
              q: 'Was fördert eine sichere Bindung eines Babys?',
              options: ['Verlässlich und liebevoll auf seine Signale reagieren', 'Es grundsätzlich lange schreien lassen, damit es nicht verwöhnt wird', 'Die Bezugspersonen möglichst oft wechseln'],
              how: 'Wer erlebt, dass jemand zuverlässig da ist, kann Vertrauen aufbauen.',
            },
            {
              q: 'Welche Erziehungsmaßnahme ist in Deutschland verboten?',
              options: ['Ein Klaps als Strafe', 'Eine Regel zur Handyzeit erklären', 'Ein Kind zum Mithelfen auffordern'],
              how: 'Kinder haben ein Recht auf gewaltfreie Erziehung. Auch ein Klaps ist körperliche Gewalt.',
            },
            {
              q: 'Ein Baby schreit lange, und die Betreuungsperson wird wütend. Was ist richtig?',
              options: ['Das Baby sicher ablegen und sich Hilfe holen', 'Das Baby kräftig schütteln, damit es aufhört', 'Die Wohnung für den ganzen Abend verlassen'],
              how: 'Schütteln kann schwere Hirnschäden verursachen. Allein lassen für Stunden ist ebenfalls gefährlich.',
            },
            {
              q: 'Wo können Eltern Unterstützung bei Fragen zur Erziehung bekommen?',
              options: ['Bei einer Erziehungsberatungsstelle', 'Beim Finanzamt', 'Bei der Kfz-Zulassungsstelle'],
              how: 'Erziehungsberatung ist ein Angebot der Jugendhilfe, vertraulich und in der Regel kostenlos.',
            },
            {
              q: 'Was sagt das Grundgesetz über die Erziehung von Kindern?',
              options: ['Sie ist Recht und Pflicht der Eltern', 'Sie ist allein Aufgabe der Schule', 'Sie ist eine freiwillige Sache ohne Pflichten'],
              how: 'Artikel 6 nennt Pflege und Erziehung Recht und Pflicht der Eltern; der Staat wacht darüber.',
            },
          ],
          say: 'Hilfe holen ist Teil von Verantwortung, nicht ihr Gegenteil.',
          recall: { q: 'Warum darf man ein Baby nie schütteln?', a: 'Das kann schwere Hirnschäden verursachen oder tödlich sein.' },
        },
      ],
    },
  ],
};
