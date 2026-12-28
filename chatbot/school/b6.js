// Quelle: https://www.lehrplanplus.bayern.de/fachlehrplan/realschule/6/biologie (LehrplanPLUS, Biologie)
export default {
  year: 6,
  chapters: [
    {
      id: "b6-1",
      title: "Fortpflanzung und Sexualität",
      branch: "",
      wish: "Nahaufnahme einer Blüte mit Biene, Staubblätter sichtbar; bee pollinating flower",
      stations: [
        {
          id: "b6-1-1",
          title: "Von der Blüte zum Samen",
          friend: "cheerful",
          intro: "Ohne Bienen und Wind gäbe es viel weniger Obst. Was passiert da in der Blüte?",
          explain: [
            "Die Staubblätter bilden Pollen, der Stempel hat Narbe, Griffel und Fruchtknoten. Gelangt Pollen auf die Narbe, ist das die Bestäubung, meist durch Insekten oder Wind.",
            "Dann verschmilzt eine männliche Keimzelle mit der Eizelle: Befruchtung. Aus der Samenanlage wird der Samen, aus dem Fruchtknoten die Frucht. Zum Keimen braucht der Samen Wasser, Luft und passende Wärme.",
            "Nachkommen erhalten Erbinformationen von beiden Eltern. Deshalb ähneln sie ihnen, sind aber keine genaue Kopie. Die Erbinformation liegt im Zellkern auf den Chromosomen.",
          ],
          example: {
            q: "Wie entsteht aus einer Kirschblüte eine Kirsche?",
            steps: ["Eine Biene bringt Pollen auf die Narbe: Bestäubung.", "Ein Pollenschlauch wächst zur Samenanlage, dort folgt die Befruchtung.", "Der Fruchtknoten wird zur Frucht, die Samenanlage zum Samen im Kern."],
          },
          tasks: [
            { q: "Was ist die Bestäubung?", options: ["Pollen gelangt auf die Narbe.", "Ein Samen beginnt zu wachsen.", "Die Frucht fällt vom Baum."], how: "Erst danach kann die Befruchtung stattfinden." },
            { q: "Was entsteht nach der Befruchtung aus dem Fruchtknoten?", options: ["die Frucht", "das Staubblatt", "die Wurzel"], how: "Der Fruchtknoten wächst zur Frucht heran, die die Samen enthält." },
            { q: "Was braucht ein Samen, um zu keimen?", options: ["Wasser, Luft und passende Wärme", "nur Dünger und Sand", "Salz und Frost"], how: "Den Nährstoffvorrat bringt der Samen selbst mit." },
            { q: "Welche Blüte ist typisch für Windbestäubung?", options: ["unscheinbar, mit sehr viel leichtem Pollen", "bunt, mit süßem Nektar", "stark duftend, mit klebrigem Pollen"], how: "Der Wind muss nicht angelockt werden, er braucht aber viel flugfähigen Pollen." },
            { q: "Was wird nicht vererbt?", options: ["dass jemand Fahrrad fahren kann", "die Blutgruppe", "die natürliche Augenfarbe"], how: "Fahrradfahren wird geübt und gelernt, es steckt nicht in den Erbinformationen." },
          ],
          say: "Erst Bestäubung, dann Befruchtung, dann Frucht und Samen.",
          recall: { q: "Was ist der Unterschied zwischen Bestäubung und Befruchtung?", a: "Bestäubung: Pollen auf die Narbe. Befruchtung: Keimzellen verschmelzen." },
        },
        {
          id: "b6-1-2",
          title: "Pubertät und neues Leben",
          friend: "calm",
          intro: "In der Pubertät verändert sich der Körper. Wann und wie schnell, ist bei jedem Menschen anders.",
          explain: [
            "Hormone lösen die Pubertät aus. Körperhaare wachsen, die Haut wird oft fettiger. Bei Mädchen reifen nun in den Eierstöcken Eizellen, die Regelblutung setzt ein. Bei Jungen entstehen in den Hoden Spermien, die Stimme wird tiefer.",
            "Trifft im Eileiter ein Spermium auf eine Eizelle, kann es zur Befruchtung kommen. Die befruchtete Eizelle nistet sich in der Gebärmutter ein, die Schwangerschaft dauert etwa neun Monate.",
            "Verhütung verhindert eine Schwangerschaft. Das Kondom schützt auch vor vielen ansteckenden Krankheiten. Zur Hygiene gehören tägliches Waschen, frische Wäsche und regelmäßiges Wechseln von Binde oder Tampon.",
          ],
          example: {
            q: "Ist es normal, wenn die Pubertät bei Gleichaltrigen verschieden weit ist?",
            steps: ["Die Hormone beginnen nicht bei allen zur gleichen Zeit zu wirken.", "Manche starten früher, andere einige Jahre später.", "Ja, das ist normal. Bei Sorgen hilft ein Gespräch mit Eltern oder Arzt."],
          },
          tasks: [
            { q: "Was löst die Veränderungen in der Pubertät aus?", options: ["Hormone", "Vitamine aus dem Obst", "das Wetter"], how: "Hormone sind Botenstoffe, die mit dem Blut im Körper verteilt werden." },
            { q: "Wo werden die Spermien gebildet?", options: ["in den Hoden", "in den Eierstöcken", "in der Harnblase"], how: "Die Hoden bilden ab der Pubertät Spermien." },
            { q: "Wo nistet sich eine befruchtete Eizelle ein?", options: ["in der Gebärmutter", "im Magen", "im Eierstock"], how: "Die Schleimhaut der Gebärmutter nimmt sie auf und versorgt sie." },
            { q: "Welches Verhütungsmittel schützt zugleich vor vielen sexuell übertragbaren Krankheiten?", options: ["das Kondom", "die Antibabypille", "die Spirale"], how: "Das Kondom trennt Schleimhäute und Körperflüssigkeiten voneinander." },
            { q: "Was passiert bei der Regelblutung?", options: ["Der Körper stößt die aufgebaute Gebärmutterschleimhaut ab.", "Eine Wunde im Magen blutet.", "Die Eierstöcke werden vollständig erneuert."], how: "Wurde keine befruchtete Eizelle eingenistet, wird die Schleimhaut nicht gebraucht." },
          ],
          say: "Jeder Körper hat sein eigenes Tempo.",
          recall: { q: "Wo findet die Befruchtung beim Menschen normalerweise statt?", a: "im Eileiter" },
        },
      ],
    },
    {
      id: "b6-2",
      title: "Vielfalt von Wirbeltieren",
      branch: "",
      wish: "Heimisches Wirbeltier in der Natur, z. B. Frosch, Eidechse oder Eisvogel; native frog lizard kingfisher",
      stations: [
        {
          id: "b6-2-1",
          title: "Fünf Gruppen mit Wirbelsäule",
          friend: "witty",
          intro: "Forelle, Frosch, Eidechse, Amsel und Maus sehen verschieden aus, haben aber alle eine Wirbelsäule.",
          explain: [
            "Fische atmen mit Kiemen. Amphibien haben feuchte, nackte Haut; ihre Larven atmen mit Kiemen, erwachsene Tiere mit Lunge und Haut. Reptilien haben trockene Hornschuppen und atmen mit Lungen.",
            "Vögel und Säugetiere sind gleichwarm: Ihre Körpertemperatur bleibt fast gleich. Fische, Amphibien und Reptilien sind wechselwarm: Sie richtet sich nach der Umgebung.",
            "Bionik heißt: Technik lernt von der Natur. Die hakigen Früchte der Klette waren das Vorbild für den Klettverschluss.",
          ],
          example: {
            q: "Warum ist der Wal kein Fisch?",
            steps: ["Er atmet mit Lungen und muss zum Luftholen auftauchen.", "Er bringt lebende Junge zur Welt und säugt sie.", "Also ist er ein Säugetier."],
          },
          tasks: [
            { q: "Welches Tier ist ein Amphibium?", options: ["der Grasfrosch", "die Zauneidechse", "die Bachforelle"], how: "Der Frosch legt Laich ins Wasser, seine Larven sind die Kaulquappen." },
            { q: "Womit atmet ein Fisch?", options: ["mit Kiemen", "mit Lungen", "mit Luftsäcken"], how: "Die Kiemen nehmen den im Wasser gelösten Sauerstoff auf." },
            { q: "Was bedeutet wechselwarm?", options: ["Die Körpertemperatur richtet sich nach der Umgebung.", "Die Körpertemperatur bleibt immer fast gleich.", "Das Tier wechselt jedes Jahr sein Fell."], how: "Darum sonnen sich Eidechsen, um beweglich zu werden." },
            { q: "Welche Eier haben eine harte Kalkschale?", options: ["Vogeleier", "Froscheier", "Forelleneier"], how: "Die Schale schützt das Ei an Land vor dem Austrocknen." },
            { q: "Was ist ein Beispiel für Bionik?", options: ["ein Klettverschluss nach dem Vorbild der Klette", "ein Vogelhaus aus Holz", "ein Zaun um eine Weide"], how: "Bei der Bionik wird ein Prinzip aus der Natur technisch nachgebaut." },
          ],
          say: "Fische, Amphibien, Reptilien, Vögel und Säugetiere sind Wirbeltiere.",
          recall: { q: "Welche zwei Wirbeltiergruppen sind gleichwarm?", a: "Vögel und Säugetiere" },
        },
        {
          id: "b6-2-2",
          title: "Verhalten und Artenschutz",
          friend: "brave",
          intro: "Warum singt die Amsel so früh, und wohin verschwindet der Igel im Winter?",
          explain: [
            "Manches Verhalten ist angeboren, anderes wird erlernt. Junge Singvögel sperren von Anfang an den Schnabel auf. Mit ihrem Gesang grenzen viele Vogelmännchen ein Revier ab und locken Weibchen an.",
            "Überwintern: Igel halten Winterschlaf, Eichhörnchen Winterruhe mit Wachphasen. Frösche und Eidechsen fallen in Winterstarre, viele Vögel ziehen in den Süden.",
            "Viele heimische Arten sind gefährdet, weil Lebensräume verschwinden. Schutz hilft: Der Biber war in Bayern ausgerottet und ist nach der Wiederansiedlung wieder häufig.",
          ],
          example: {
            q: "Wie hilft ein Krötenzaun?",
            steps: ["Erdkröten wandern im Frühjahr zu ihrem Laichgewässer.", "Der Zaun hält sie vor der Straße auf, sie fallen in Eimer.", "Helfer tragen sie sicher auf die andere Seite."],
          },
          tasks: [
            { q: "Welches Verhalten ist angeboren?", options: ["Ein frisch geschlüpfter Jungvogel sperrt den Schnabel auf.", "Ein Hund gibt auf ein Kommando die Pfote.", "Ein Papagei sagt „Hallo“."], how: "Der Jungvogel kann das sofort, ohne es zu üben." },
            { q: "Wie überwintert der Igel?", options: ["Er hält Winterschlaf.", "Er zieht nach Afrika.", "Er bleibt die ganze Zeit wach."], how: "Körpertemperatur und Herzschlag sinken stark, er lebt von seinen Fettreserven." },
            { q: "Was passiert mit einem Frosch im Winter?", options: ["Er fällt in Winterstarre.", "Er wärmt sich durch Zittern.", "Er bekommt ein dickes Fell."], how: "Als wechselwarmes Tier kühlt er ab und wird starr." },
            { q: "Wozu singt ein Amselmännchen im Frühling vor allem?", options: ["um sein Revier abzugrenzen und ein Weibchen anzulocken", "um Regenwürmer aus dem Boden zu rufen", "um sich beim Fliegen abzukühlen"], how: "Der Gesang sagt anderen Männchen: Hier ist besetzt." },
            { q: "Was schützt heimische Wildtiere am besten auf Dauer?", options: ["ihre Lebensräume erhalten und vernetzen", "Wildtiere im Zimmer halten", "alle Hecken und Tümpel beseitigen"], how: "Ohne passenden Lebensraum kann keine Art überleben." },
          ],
          say: "Wer Arten schützen will, schützt ihre Lebensräume.",
          recall: { q: "Nenne ein Tier mit Winterruhe.", a: "z. B. das Eichhörnchen" },
        },
      ],
    },
    {
      id: "b6-3",
      title: "Ein heimatnahes Ökosystem",
      branch: "",
      wish: "Blumenwiese oder Teich mit Insekten; wildflower meadow pond insects",
      stations: [
        {
          id: "b6-3-1",
          title: "Lebensraum und Insekten",
          friend: "warm",
          intro: "Auf einer Wiese summt und krabbelt es. Jede Art braucht dort ganz bestimmte Bedingungen.",
          explain: [
            "Ein Ökosystem besteht aus dem Lebensraum und der Lebensgemeinschaft darin, etwa Wiese, Wald oder Teich.",
            "Abiotische Faktoren gehören zur unbelebten Natur: Licht, Temperatur, Wasser, Wind und Boden. Biotische Faktoren gehen von Lebewesen aus: Nahrung, Fressfeinde, Konkurrenz, Parasiten.",
            "Insekten haben sechs Beine und einen Körper aus Kopf, Brust und Hinterleib. Viele verwandeln sich: beim Schmetterling vom Ei über Raupe und Puppe zum Falter.",
          ],
          example: {
            q: "Welche Faktoren wirken auf einen Grashüpfer?",
            steps: ["Abiotisch: Sonne und Wärme machen ihn aktiv.", "Biotisch: Er frisst Gräser.", "Biotisch: Vögel und Spinnen jagen ihn."],
          },
          tasks: [
            { q: "Was ist ein abiotischer Faktor?", options: ["die Temperatur", "ein Fressfeind", "eine Futterpflanze"], how: "Abiotisch heißt: aus der unbelebten Natur." },
            { q: "Woran erkennst du ein erwachsenes Insekt?", options: ["an sechs Beinen", "an acht Beinen", "an vierzehn Beinen"], how: "Spinnen haben acht Beine und sind keine Insekten." },
            { q: "In welcher Reihenfolge entwickelt sich ein Schmetterling?", options: ["Ei, Raupe, Puppe, Falter", "Ei, Puppe, Raupe, Falter", "Raupe, Ei, Falter, Puppe"], how: "Aus dem Ei schlüpft die Raupe, sie verpuppt sich, dann schlüpft der Falter." },
            { q: "Zwei Pflanzen stehen dicht beieinander und nehmen sich Licht weg. Was ist das für eine Beziehung?", options: ["Konkurrenz", "Räuber und Beute", "Bestäubung"], how: "Beide brauchen dasselbe, das nur begrenzt da ist." },
            { q: "Woraus besteht ein Ökosystem?", options: ["aus Lebensraum und Lebensgemeinschaft", "nur aus den Tieren eines Gebiets", "nur aus Boden und Wasser"], how: "Unbelebte Umwelt und Lebewesen gehören zusammen." },
          ],
          say: "Abiotisch ist unbelebt, biotisch kommt von Lebewesen.",
          recall: { q: "Nenne zwei abiotische Faktoren.", a: "z. B. Licht und Wasser" },
        },
        {
          id: "b6-3-2",
          title: "Fressen, zersetzen, schützen",
          friend: "calm",
          intro: "Im Herbst fällt massenhaft Laub. Warum versinkt der Wald trotzdem nicht darin?",
          explain: [
            "Grüne Pflanzen stellen selbst Nährstoffe her: Sie sind Produzenten. Tiere, die Pflanzen oder andere Tiere fressen, sind Konsumenten. Viele Nahrungsketten bilden zusammen ein Nahrungsnetz.",
            "Destruenten, vor allem Pilze und Bakterien, zersetzen tote Reste zu Mineralstoffen. Die nehmen Pflanzen wieder auf: ein Stoffkreislauf. Regenwürmer und Asseln zerkleinern vorher das Laub.",
            "Gefahren sind zugebaute Flächen, Gifte und zu viel Dünger. Hecken, Blühwiesen und seltenes Mähen schaffen Lebensraum.",
          ],
          example: {
            q: "Baue eine Nahrungskette auf einer Wiese.",
            steps: ["Am Anfang steht eine Pflanze: Gras.", "Die Heuschrecke frisst das Gras.", "Ein Vogel frisst die Heuschrecke: Gras → Heuschrecke → Vogel."],
          },
          tasks: [
            { q: "Wer steht am Anfang einer Nahrungskette auf der Wiese?", options: ["eine grüne Pflanze", "ein Raubvogel", "eine Maus"], how: "Nur Produzenten bauen mithilfe von Licht selbst Nährstoffe auf." },
            { q: "Was tun Destruenten?", options: ["Sie zersetzen tote Reste zu Mineralstoffen.", "Sie stellen mit Licht Traubenzucker her.", "Sie jagen lebende Beutetiere."], how: "Pilze und Bakterien schließen so den Stoffkreislauf." },
            { q: "Welche Nahrungskette ist richtig geordnet? Der Pfeil bedeutet „wird gefressen von“.", options: ["Klee → Feldmaus → Mäusebussard", "Mäusebussard → Feldmaus → Klee", "Feldmaus → Klee → Mäusebussard"], how: "Die Maus frisst den Klee, der Bussard frisst die Maus." },
            { q: "Was passiert wahrscheinlich zuerst, wenn in einem Gebiet die Mäuse stark abnehmen?", options: ["Ihre Fressfeinde finden weniger Nahrung.", "Ihre Fressfeinde finden mehr Nahrung.", "Für Mäusejäger ändert sich nichts."], how: "Die Arten im Nahrungsnetz hängen voneinander ab." },
            { q: "Was hilft Insekten auf einer Wiese?", options: ["seltener mähen und Blühstreifen stehen lassen", "jede Woche kurz mähen", "Insektengift sprühen"], how: "So finden sie Blüten, Verstecke und Plätze für ihre Eier." },
          ],
          say: "In der Natur ist der Abfall des einen Nahrung für den anderen.",
          recall: { q: "Wie heißen die drei Rollen im Stoffkreislauf?", a: "Produzenten, Konsumenten, Destruenten" },
        },
      ],
    },
  ],
};
