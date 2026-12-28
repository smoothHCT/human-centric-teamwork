// Quelle: https://www.lehrplanplus.bayern.de/fachlehrplan/realschule/5/biologie (LehrplanPLUS, Biologie)
export default {
  year: 5,
  chapters: [
    {
      id: "b5-1",
      title: "Biologie, die Wissenschaft von den Lebewesen",
      branch: "",
      wish: "Kind betrachtet draußen eine Pflanze oder ein Tier mit der Lupe; child magnifying glass nature",
      stations: [
        {
          id: "b5-1-1",
          title: "Lebt das?",
          friend: "cheerful",
          intro: "Ein Auto fährt, eine Kerzenflamme wird größer. Leben die beiden deshalb?",
          explain: [
            "Alle Lebewesen haben gemeinsame Kennzeichen: Sie haben einen Stoffwechsel, wachsen und entwickeln sich, pflanzen sich fort, reagieren auf Reize, bewegen sich aus eigener Kraft und bestehen aus Zellen.",
            "Ein Lebewesen zeigt alle diese Kennzeichen. Ein einzelnes reicht nicht: Ein Roboter kann sich bewegen, aber er wächst nicht und bekommt keine Nachkommen.",
            "Auch Pflanzen leben. Sie bewegen sich meist langsam: Blüten öffnen sich, Triebe wachsen zum Licht.",
          ],
          example: {
            q: "Ist eine Sonnenblume ein Lebewesen?",
            steps: ["Sie nimmt Wasser und Stoffe auf: Stoffwechsel.", "Sie wächst aus einem Samen und bildet neue Samen: Wachstum und Fortpflanzung.", "Sie reagiert auf Licht: Reizbarkeit. Also ist sie ein Lebewesen."],
          },
          tasks: [
            { q: "Eine Zimmerpflanze wächst zum Fenster hin. Welches Kennzeichen des Lebens zeigt sich hier besonders?", options: ["Sie reagiert auf einen Reiz.", "Sie pflanzt sich fort.", "Sie scheidet Kot aus."], how: "Das Licht ist ein Reiz, auf den die Pflanze reagiert." },
            { q: "Was davon ist ein Lebewesen?", options: ["ein Pilz auf einem Baumstumpf", "eine brennende Kerze", "ein Saugroboter"], how: "Nur der Pilz hat alle Kennzeichen: Er besteht aus Zellen, wächst und pflanzt sich fort." },
            { q: "Ein Hund frisst, verdaut und gibt Reste wieder ab. Wie heißt dieses Kennzeichen?", options: ["Stoffwechsel", "Fortpflanzung", "Reizbarkeit"], how: "Stoffe aufnehmen, umbauen und abgeben nennt man Stoffwechsel." },
            { q: "Warum ist ein Auto kein Lebewesen, obwohl es sich bewegt und Kraftstoff braucht?", options: ["Es wächst nicht und bekommt keine Nachkommen.", "Es ist zu schwer.", "Es macht beim Fahren Geräusche."], how: "Wachstum und Fortpflanzung fehlen, und es besteht nicht aus Zellen." },
            { q: "Woraus sind alle Lebewesen aufgebaut?", options: ["aus Zellen", "aus Knochen", "aus Blättern"], how: "Ob Pflanze, Tier oder Pilz: Alle bestehen aus Zellen." },
          ],
          say: "Lebewesen haben Stoffwechsel, wachsen, pflanzen sich fort, reagieren, bewegen sich und bestehen aus Zellen.",
          recall: { q: "Nenne drei Kennzeichen von Lebewesen.", a: "z. B. Stoffwechsel, Wachstum, Fortpflanzung" },
        },
        {
          id: "b5-1-2",
          title: "Forschen wie in der Biologie",
          friend: "witty",
          intro: "Fressen Asseln lieber feuchtes oder trockenes Laub? Raten kann jeder, Forscher prüfen nach.",
          explain: [
            "Biologie ist die Naturwissenschaft von den Lebewesen. Sie beginnt mit einer Frage. Dann vermutest du eine Antwort und prüfst sie durch Beobachten oder durch ein Experiment.",
            "Bei einem fairen Experiment änderst du nur eine einzige Sache. Alles andere bleibt gleich, sonst weißt du nicht, woran das Ergebnis liegt.",
            "Beobachten heißt: genau beschreiben, was zu sehen ist. Deuten heißt: erklären, warum es so ist. Beides schreibst du getrennt auf.",
          ],
          example: {
            q: "Braucht Kresse Licht, um grün zu werden?",
            steps: ["Vermutung: Ohne Licht wird sie nicht grün.", "Zwei Schalen mit gleich viel Wasser und Wärme: eine ins Helle, eine ins Dunkle.", "Ergebnis: Die Kresse im Dunkeln bleibt gelblich. Die Vermutung stimmt."],
          },
          tasks: [
            { q: "Womit beginnt eine naturwissenschaftliche Untersuchung?", options: ["mit einer Frage", "mit dem Ergebnis", "mit der Auswertung"], how: "Erst die Frage, dann Vermutung, Versuch, Beobachtung und Auswertung." },
            { q: "Du willst prüfen, ob Pflanzen Wasser brauchen. Zwei gleiche Pflanzen stehen bereit. Was darf sich unterscheiden?", options: ["nur das Gießen", "das Gießen und das Licht", "das Gießen und die Wärme"], how: "Nur eine Sache wird geändert, alles andere bleibt gleich." },
            { q: "Welcher Satz ist eine reine Beobachtung?", options: ["Die Schnecke zieht ihre Fühler ein.", "Die Schnecke hat große Angst.", "Die Schnecke mag mich nicht."], how: "Das Einziehen kann man sehen. Gefühle sind hier schon eine Deutung." },
            { q: "Welches Gerät brauchst du, um eine einzelne Zelle aus einer Zwiebelhaut genau zu sehen?", options: ["ein Mikroskop", "ein Fernglas", "ein Thermometer"], how: "Das Mikroskop vergrößert sehr kleine Dinge stark." },
          ],
          say: "Frage, Vermutung, Versuch, Beobachtung, Auswertung.",
          recall: { q: "Wie viele Dinge änderst du bei einem fairen Experiment?", a: "nur eines" },
        },
      ],
    },
    {
      id: "b5-2",
      title: "Bau und Funktion des menschlichen Körpers",
      branch: "",
      wish: "Modell oder Darstellung eines menschlichen Skeletts; human skeleton anatomy model",
      stations: [
        {
          id: "b5-2-1",
          title: "Organe arbeiten zusammen",
          friend: "warm",
          intro: "Beim Rennen klopft dein Herz und du atmest schneller. Viele Organe helfen dabei zusammen.",
          explain: [
            "Ein Organ ist ein Körperteil mit einer bestimmten Aufgabe. Das Herz pumpt Blut, die Lunge nimmt Sauerstoff auf, die Nieren filtern das Blut und bilden Harn.",
            "Organe, die gemeinsam eine große Aufgabe erfüllen, bilden ein Organsystem. Zum Verdauungssystem gehören zum Beispiel Mund, Speiseröhre, Magen und Darm.",
            "Weitere Organsysteme sind Atmung, Blutkreislauf, Nervensystem und der Bewegungsapparat aus Skelett und Muskeln.",
          ],
          example: {
            q: "Welchen Weg nimmt ein Bissen Brot?",
            steps: ["Im Mund wird er gekaut und mit Speichel gemischt.", "Durch die Speiseröhre kommt er in den Magen.", "Im Darm werden die Nährstoffe ins Blut aufgenommen."],
          },
          tasks: [
            { q: "Welches Organ pumpt das Blut durch den Körper?", options: ["das Herz", "die Lunge", "die Leber"], how: "Das Herz ist ein Hohlmuskel, der wie eine Pumpe arbeitet." },
            { q: "Wo kommt beim Einatmen der Sauerstoff aus der Luft ins Blut?", options: ["in der Lunge", "im Magen", "in den Nieren"], how: "Die Lunge ist das Organ für den Gasaustausch." },
            { q: "Welche Organe filtern das Blut und bilden Harn?", options: ["die Nieren", "die Lungenflügel", "die Muskeln"], how: "Die Nieren reinigen das Blut; der Harn sammelt sich in der Harnblase." },
            { q: "Zu welchem Organsystem gehören Gehirn, Rückenmark und Nerven?", options: ["zum Nervensystem", "zum Verdauungssystem", "zum Blutkreislauf"], how: "Sie nehmen Meldungen auf, verarbeiten sie und geben Befehle." },
            { q: "Was ist ein Organsystem?", options: ["mehrere Organe, die gemeinsam eine Aufgabe erfüllen", "ein einzelner Knochen mit seinem Mark", "alle Körperteile auf der linken Seite"], how: "Beispiel: Mund, Speiseröhre, Magen und Darm verdauen zusammen." },
          ],
          say: "Jedes Organ hat seine Aufgabe, und zusammen bilden Organe Organsysteme.",
          recall: { q: "Welche Organe bilden Harn?", a: "die Nieren" },
        },
        {
          id: "b5-2-2",
          title: "Skelett, Gelenke und Muskeln",
          friend: "brave",
          intro: "Springen, winken, sich bücken: Das klappt nur, weil Knochen, Gelenke und Muskeln zusammenspielen.",
          explain: [
            "Das Skelett stützt den Körper und schützt Organe. Die Wirbelsäule ist wie ein doppeltes S gebogen. Zwischen den Wirbeln liegen Bandscheiben, die Stöße abfedern.",
            "Gelenke verbinden Knochen beweglich. Kugelgelenke (Schulter, Hüfte) drehen in viele Richtungen, Scharniergelenke (Fingerglieder) nur in einer Ebene.",
            "Muskeln können nur ziehen. Darum arbeiten Beuger und Strecker als Gegenspieler. Bewegung, wechselnde Haltung und ein gut getragener Ranzen halten Rücken und Muskeln gesund.",
          ],
          example: {
            q: "Wie beugst und streckst du den Arm?",
            steps: ["Beim Beugen zieht sich der Bizeps zusammen, der Trizeps wird gedehnt.", "Beim Strecken zieht sich der Trizeps zusammen, der Bizeps wird gedehnt.", "Sehnen übertragen den Zug auf die Knochen."],
          },
          tasks: [
            { q: "Welche Knochen schützen Herz und Lunge wie ein Korb?", options: ["die Rippen", "die Schädelknochen", "die Beckenknochen"], how: "Rippen, Brustbein und Brustwirbel bilden den Brustkorb." },
            { q: "Welche Art von Gelenk ist das Schultergelenk?", options: ["ein Kugelgelenk", "ein Scharniergelenk", "ein Sattelgelenk"], how: "Du kannst den Arm in viele Richtungen bewegen und kreisen." },
            { q: "Der Bizeps beugt den Arm. Wer streckt ihn wieder?", options: ["der Trizeps als Gegenspieler", "der Bizeps, indem er schiebt", "die Sehne ganz allein"], how: "Muskeln können nicht schieben, nur ziehen." },
            { q: "Was liegt zwischen den Wirbeln und federt Stöße ab?", options: ["die Bandscheiben", "die Sehnen", "die Rippen"], how: "Bandscheiben sind elastische Puffer in der Wirbelsäule." },
            { q: "Was ist gut für deinen Rücken?", options: ["den Ranzen auf beiden Schultern tragen", "den Ranzen immer auf einer Schulter tragen", "stundenlang in derselben Haltung sitzen"], how: "So verteilt sich das Gewicht gleichmäßig." },
          ],
          say: "Knochen stützen, Gelenke machen beweglich, Muskeln ziehen.",
          recall: { q: "Warum braucht ein Muskel einen Gegenspieler?", a: "Muskeln können nur ziehen, nicht schieben." },
        },
      ],
    },
    {
      id: "b5-3",
      title: "Tiere und Pflanzen in der Umgebung des Menschen",
      branch: "",
      wish: "Bauernhof mit Tieren auf der Weide oder ein Getreidefeld; farm animals pasture wheat field",
      stations: [
        {
          id: "b5-3-1",
          title: "Haustiere und Nutztiere",
          friend: "warm",
          intro: "Hund, Katze, Kuh und Huhn: Sie leben beim Menschen, stammen aber von wilden Vorfahren ab.",
          explain: [
            "Säugetiere haben Haare oder Fell und säugen ihre Jungen mit Milch. Bei uns leben zum Beispiel Reh, Fuchs, Igel und Fledermaus wild.",
            "Bei der Züchtung wählt der Mensch Tiere mit erwünschten Eigenschaften zur Fortpflanzung aus. So wurde über viele Generationen aus dem Wolf der Hund und aus dem Wildschwein das Hausschwein.",
            "Artgerechte Haltung heißt: Das Tier bekommt, was zu seiner Art passt, etwa Platz, richtiges Futter, Beschäftigung und je nach Art Gesellschaft.",
          ],
          example: {
            q: "Was brauchen Hühner, damit ihre Haltung artgerecht ist?",
            steps: ["Hühner scharren und picken gern: Auslauf mit Boden.", "Sie baden im Sand, um ihr Gefieder zu pflegen.", "Nachts sitzen sie erhöht: Sitzstangen. Zum Eierlegen: geschützte Nester."],
          },
          tasks: [
            { q: "Von welchem Wildtier stammt der Haushund ab?", options: ["vom Wolf", "vom Fuchs", "vom Dachs"], how: "Alle Hunderassen wurden aus Wölfen gezüchtet." },
            { q: "Woran erkennst du, dass die Fledermaus ein Säugetier ist?", options: ["Sie säugt ihre Jungen mit Milch.", "Sie kann fliegen.", "Sie ist nachts wach."], how: "Fliegen können auch Vögel; Milch für die Jungen gibt es nur bei Säugetieren." },
            { q: "Wie hält man Meerschweinchen artgerecht?", options: ["mindestens zu zweit, mit Platz und Verstecken", "allein in einem kleinen Käfig", "zusammen mit einer Katze in einem Korb"], how: "Meerschweinchen sind gesellige Tiere und brauchen Artgenossen." },
            { q: "Was macht ein Züchter, der Kühe mit viel Milch haben möchte?", options: ["Er wählt für die Nachzucht Tiere mit hoher Milchleistung aus.", "Er melkt eine beliebige Kuh besonders oft am Tag.", "Er gibt allen Kälbern denselben Namen."], how: "Züchtung bedeutet, gezielt die Eltern der nächsten Generation auszusuchen." },
            { q: "Das Rind ist ein Wiederkäuer. Was bedeutet das?", options: ["Es würgt Futter wieder hoch und kaut es noch einmal gründlich.", "Es frisst immer nur dasselbe Futter.", "Es kaut Futter für sein Kalb vor."], how: "So kann das Rind das zähe Gras besser verdauen; sein Magen hat mehrere Abteilungen." },
          ],
          say: "Wer ein Tier hält, sorgt dafür, dass es nach seiner Art leben kann.",
          recall: { q: "Was bedeutet Züchtung?", a: "Gezielt Tiere mit erwünschten Eigenschaften zur Fortpflanzung auswählen." },
        },
        {
          id: "b5-3-2",
          title: "Blütenpflanzen und Getreide",
          friend: "calm",
          intro: "Brot, Nudeln, Müsli: Vieles auf deinem Teller stammt von Gräsern, die auf Feldern wachsen.",
          explain: [
            "Eine Blütenpflanze hat Wurzel, Sprossachse, Blätter und Blüten. Die Wurzel verankert sie und nimmt Wasser und Mineralstoffe auf. Die Sprossachse trägt und leitet.",
            "In den grünen Blättern stellt die Pflanze mit Licht Nährstoffe her. Die Blüte dient der Fortpflanzung.",
            "Getreide sind Gräser, deren Körner wir nutzen: Weizen, Roggen, Gerste, Hafer, Mais und Reis. Andere Nutzpflanzen sind Kartoffel, Raps und Zuckerrübe.",
          ],
          example: {
            q: "Welchen Pflanzenteil isst du bei Karotte, Salat und Kirsche?",
            steps: ["Karotte: eine verdickte Wurzel.", "Kopfsalat: die Blätter.", "Kirsche: die Frucht, die aus der Blüte entsteht."],
          },
          tasks: [
            { q: "Welcher Pflanzenteil nimmt Wasser aus dem Boden auf?", options: ["die Wurzel", "die Blüte", "das Blatt"], how: "Feine Wurzelhaare saugen Wasser und Mineralstoffe auf." },
            { q: "Welches Getreide trägt seine Körner in einer locker verzweigten Rispe?", options: ["Hafer", "Weizen", "Roggen"], how: "Weizen und Roggen haben dichte Ähren, Hafer hat eine Rispe." },
            { q: "Aus welcher Nutzpflanze wird in Deutschland vor allem Speiseöl gewonnen?", options: ["aus Raps", "aus Roggen", "aus Kartoffeln"], how: "Raps blüht gelb; aus seinen Samen presst man Öl." },
            { q: "Was ist die Aufgabe der Blüte?", options: ["Sie dient der Fortpflanzung.", "Sie nimmt Wasser aus dem Boden auf.", "Sie verankert die Pflanze."], how: "Aus der Blüte entstehen Früchte mit Samen." },
          ],
          say: "Wurzel, Sprossachse, Blatt und Blüte: jeder Teil mit eigener Aufgabe.",
          recall: { q: "Nenne drei Getreidearten.", a: "z. B. Weizen, Roggen, Hafer" },
        },
      ],
    },
  ],
};
