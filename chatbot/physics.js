// Physics in learn mode: fixed, written texts and the little logic around them.
// The model explains nothing here – it can get physics wrong. The texts follow
// docs/physik-plan.md and are not yet checked by a teacher.

const RANK = { kid: 0, teen: 1, adult: 2 };
// Whether something meant „from“ an age group is meant for this one.
export const fits = (group, from = 'kid') => RANK[group] >= RANK[from];
const only = (group, list) => list.filter((each) => fits(group, each.from));

export const CHAPTER = 'Schwerkraft';

const STATIONS = [
  {
    id: 'apfel',
    name: 'Der Apfel',
    title: 'Warum fällt der Apfel?',
    answer: 'Zur Mitte der Erde.',
    friend: 'warm',
    image: 'img/physik/apfel.jpg',
    caption: 'Mit KI gemalt. So stellt man es sich vor, es ist kein Foto.',
    alt: 'Ein Mann lehnt an einem Apfelbaum. Ein Apfel fällt. Am Abendhimmel steht der Mond.',
    question: 'Der Apfel fällt nach unten. Aber wo ist eigentlich „unten“?',
    guesses: ['Für alle Menschen dieselbe Richtung im Weltall', 'Zur Mitte der Erde', 'Dahin, wo der Apfel will'],
    experiment: [
      { text: 'Binde einen Schlüssel an einen Faden und halte ihn still neben den Türrahmen.' },
      { text: 'Lass dann daneben einen weichen Ball fallen. Schau, in welche Richtung beides zeigt.' },
    ],
    safety: 'Den Faden nie um den Hals legen und danach wegräumen.',
    skipped: 'So geht es aus: Der Faden hängt gerade nach unten, und der Ball fällt in genau dieselbe Richtung.',
    observe: [{ options: ['Faden und Ball zeigen in dieselbe Richtung', 'Der Ball fällt schräg weg'], usual: 0 }],
    explain: [
      { text: 'Die Erde zieht alles zu sich. Das heißt Schwerkraft. „Unten“ ist die Richtung zur Mitte der Erde. Deshalb fällt auch auf der anderen Seite der Erde niemand weg.' },
      { from: 'teen', text: 'Die Anziehung wirkt in beide Richtungen: Der Apfel zieht die Erde genauso stark an. Die Erde hat aber so viel Masse, dass man ihre Bewegung nicht merkt.' },
      { from: 'adult', text: 'Zwei Massen ziehen sich umso stärker an, je größer sie sind, und bei doppeltem Abstand (Mitte zu Mitte) nur noch ein Viertel so stark. Die Erde ist keine perfekte Kugel; ein Lot zeigt nur fast genau zur Mitte.' },
    ],
    aside: {
      title: 'Die Geschichte dazu',
      text: 'Als alter Mann erzählte Isaac Newton, ein fallender Apfel habe ihn ins Grübeln gebracht, damals um 1666, als er wegen der Pest nicht an seiner Universität war. Dass der Apfel ihn am Kopf traf, davon steht in den alten Berichten nichts. Dass Dinge fallen, wusste jeder. Neu war sein Gedanke: Vielleicht reicht dieselbe Kraft bis zum Mond. Sein großes Buch dazu erschien erst 1687.',
    },
    tasks: [
      { q: 'Ein Kind in Australien lässt einen Ball los. Wohin fällt er?', options: ['Zum Boden, Richtung Erdmitte', 'Ins Weltall', 'Nach Europa'] },
      { q: 'Was zieht den Apfel nach unten?', options: ['Die Erde', 'Die Luft', 'Der Baum'] },
      { from: 'teen', q: 'Zieht der Apfel auch an der Erde?', options: ['Ja, genauso stark', 'Nein, gar nicht', 'Nur ein bisschen schwächer'] },
    ],
    say: 'Die Erde zieht den Apfel zu ihrer Mitte.',
    recall: { q: 'Wohin zeigt „unten“?', a: 'Zur Mitte der Erde.' },
  },
  {
    id: 'feder',
    name: 'Schwer und leicht',
    title: 'Fällt Schweres schneller?',
    answer: 'Vor allem die Luft bremst.',
    friend: 'witty',
    image: 'img/physik/seifenblasen.jpg',
    caption: 'Jean Siméon Chardin, „Seifenblasen“, um 1733. Metropolitan Museum of Art, gemeinfrei.',
    alt: 'Ein junger Mann lehnt sich aus einem Fenster und bläst eine große Seifenblase. Ein Kind schaut zu.',
    question: 'Die Seifenblase sinkt ganz langsam, ein Stein wäre gleich unten. Liegt das am Gewicht?',
    guesses: ['Ja, Schweres fällt immer schneller', 'Nein, etwas anderes bremst die Blase', 'Beides spielt mit'],
    experiment: [
      { text: 'Lass aus Bauchhöhe zugleich los: ein Taschenbuch und ein Blatt Papier.' },
      { text: 'Knülle das Blatt fest zusammen und lass noch einmal beides zugleich los.' },
      { text: 'Lege ein kleineres Blatt flach oben auf das Buch und lass das Buch fallen.' },
    ],
    safety: 'Füße weg, nichts Zerbrechliches, nicht auf Stühle steigen und nichts aus Fenstern werfen.',
    skipped: 'So geht es aus: Das Buch ist vor dem flachen Blatt unten. Zusammengeknüllt fällt das Blatt fast so schnell wie das Buch. Und oben auf dem Buch bleibt das kleine Blatt liegen.',
    observe: [{ options: ['Geknüllt war das Blatt fast so schnell wie das Buch', 'Geknüllt war es genauso langsam wie flach'], usual: 0 }],
    explain: [
      { text: 'Die Luft bremst. Ein flaches Blatt wird stark gebremst, ein Knäuel kaum. Eine Seifenblase ist fast nur Luft, darum schwebt sie beinahe. Oben auf dem Buch bleibt das Blatt liegen, weil das Buch die Luft für das Blatt aus dem Weg schiebt. Ohne Luft fallen Feder und Stein gleich schnell. Auf dem Mond, wo es keine Luft gibt, hat ein Astronaut 1971 einen Hammer und eine Feder fallen lassen: Beide kamen zugleich an.' },
      { from: 'teen', text: 'An mehr Masse zieht die Erde stärker, aber mehr Masse ist auch schwerer in Bewegung zu bringen. Beides gleicht sich genau aus.' },
      { from: 'adult', text: 'Der Luftwiderstand wächst mit der Geschwindigkeit, bis er das Gewicht ausgleicht; dann wird der Fall nicht mehr schneller. In Luft spielt die Masse deshalb doch mit: Bei gleicher Form und Größe gewinnt das Schwerere.' },
    ],
    tasks: [
      { q: 'Warum segelt eine Feder langsam?', options: ['Die Luft bremst sie', 'Die Erde zieht sie nicht an', 'Sie will nicht fallen'] },
      { q: 'Ein Hammer und eine Feder fallen auf dem Mond. Was passiert?', options: ['Beide kommen zugleich an', 'Der Hammer ist zuerst da', 'Die Feder schwebt davon'] },
      { from: 'teen', q: 'Zwei gleich große Bälle, einer leer, einer voll Sand, fallen sehr tief durch die Luft. Was passiert?', options: ['Der mit Sand ist zuerst unten', 'Beide sind genau gleich', 'Der leere ist zuerst unten'] },
    ],
    say: 'Nicht das Gewicht allein: Die Luft bremst. Ohne Luft fällt alles gleich schnell.',
    recall: { q: 'Was bremst ein flaches Blatt beim Fallen?', a: 'Die Luft.' },
  },
  {
    id: 'wasser',
    name: 'Der Strahl aus dem Krug',
    title: 'Wird Fallen schneller?',
    answer: 'Er wird nach unten schneller.',
    friend: 'brave',
    image: 'img/physik/milchmagd.jpg',
    caption: 'Jan Vermeer, „Die Milchmagd“, um 1660. Rijksmuseum, gemeinfrei.',
    alt: 'Eine Frau gießt an einem Tisch Milch aus einem Krug in eine Schüssel.',
    question: 'Schau auf die Milch, die aus dem Krug läuft. Fällt so ein Strahl weiter nach unten, wird er dünner. Warum?',
    guesses: ['Er wird nach unten schneller', 'Unten kommt weniger an', 'Die Luft drückt ihn zusammen'],
    experiment: [
      { text: 'Dreh den Wasserhahn so auf, dass ein dünner, glatter Strahl läuft. Schau oben und unten hin. Danach wieder zudrehen.' },
      { text: 'Ab etwa 8 Jahren, zu zweit: Eine Person hält ein Lineal oben fest, die 0 unten zwischen deinen offenen Fingern. Sie lässt ohne Ansage los, du greifst zu. Lies ab, wo du es gefangen hast.' },
    ],
    safety: 'Nur ein stumpfes Lineal, nie ein Messer oder einen spitzen Stift.',
    skipped: 'So geht es aus: Der Strahl ist unten dünner. Wo man das Lineal fängt, hängt davon ab, wie schnell man zugreift.',
    observe: [
      { options: ['Der Strahl ist unten dünner', 'Er ist überall gleich dick'], usual: 0 },
      { options: ['Gefangen bei etwa 10 cm', 'Bei etwa 20 cm', 'Bei etwa 30 cm', 'Lineal nicht probiert'] },
    ],
    explain: [
      { text: 'Was fällt, wird immer schneller. Schnelleres Wasser verteilt sich auf ein längeres Stück, darum wird der Strahl dünner. Weit unten zerfällt er in Tropfen.' },
      { from: 'teen', text: 'Am Lineal kannst du deine Reaktionszeit ablesen: 10 cm sind etwa 0,14 Sekunden, 20 cm etwa 0,20 und 30 cm etwa 0,25. Doppelt so lange fallen heißt viermal so weit.' },
      { from: 'adult', text: 'Ohne Luft gilt v = g·t und s = ½·g·t², mit g ≈ 9,81 m/s².' },
    ],
    aside: {
      from: 'teen',
      title: 'Im Alltag',
      text: 'Bevor man bremst, fährt man erst einmal weiter. Bei 15 km/h sind das in 0,2 Sekunden fast ein Meter. Im Straßenverkehr dauert Reagieren meist viel länger als beim Lineal.',
    },
    tasks: [
      { q: 'Kurz vor dem Boden ist ein fallender Ball …', options: ['schneller als am Anfang', 'langsamer als am Anfang', 'genauso schnell'] },
      { q: 'Du fängst das Lineal erst bei einer großen Zahl. Du hast …', options: ['später zugegriffen', 'früher zugegriffen'] },
      { from: 'teen', q: 'Doppelt so lange fallen: Wie weit kommt man dann?', options: ['Viermal so weit', 'Doppelt so weit', 'Gleich weit'] },
      { from: 'adult', q: 'Nach 2 Sekunden freiem Fall ohne Luft ist man ungefähr …', options: ['20 m/s schnell (rund 70 km/h)', '2 m/s schnell', '100 m/s schnell'] },
    ],
    say: 'Beim Fallen kommt in jeder Sekunde Tempo dazu.',
    recall: { q: 'Wird ein fallender Ball schneller, oder bleibt er gleich schnell?', a: 'Er wird schneller.' },
  },
  {
    id: 'mond',
    name: 'Der Mond',
    title: 'Warum fällt der Mond nicht herunter?',
    answer: 'Er fällt, aber immer vorbei.',
    friend: 'calm',
    image: 'img/physik/zwei-maenner.jpg',
    caption: 'Caspar David Friedrich, „Zwei Männer in Betrachtung des Mondes“, um 1825. Metropolitan Museum of Art, gemeinfrei.',
    alt: 'Zwei Männer stehen an einem Waldweg unter einem alten Baum und schauen zur schmalen Mondsichel.',
    question: 'Die Erde zieht einen Apfel an – und den Mond auch. Warum fällt der Mond den beiden Männern nicht vor die Füße?',
    guesses: ['So weit oben gibt es keine Schwerkraft', 'Er fällt, aber immer vorbei', 'Etwas hält ihn oben fest'],
    experiment: [
      { text: 'Roll einen weichen kleinen Ball vom Tisch, erst langsam, dann schneller. Wo landet er?' },
    ],
    safety: 'Such dir freien Platz, niemand darf im Weg stehen, und nichts aus Glas in der Nähe.',
    skipped: 'So geht es aus: Je schneller der Ball rollt, desto weiter weg landet er.',
    observe: [
      { options: ['Schneller gerollt landet er weiter weg', 'Er landet immer an derselben Stelle'], usual: 0 },
    ],
    explain: [
      { text: 'Der Mond fällt die ganze Zeit zur Erde. Gleichzeitig fliegt er so schnell zur Seite, dass er immer an ihr vorbeifällt. So kreist er um die Erde. Stell dir deinen Ball immer schneller vor. Die Erde ist rund: Ist er schnell genug, biegt sich der Boden unter ihm so schnell weg, wie er fällt. In echt würde ihn die Luft bremsen.' },
      { from: 'teen', text: 'Die Astronauten in der Raumstation schweben nicht, weil dort die Schwerkraft fehlt; sie ist noch etwa 90 % so stark. Sie fallen zusammen mit der Station um die Erde.' },
      { from: 'adult', text: 'Der Mond ist rund 60 Erdradien entfernt, die Anziehung dort also etwa 3600-mal schwächer: 0,0027 m/s². Genau so stark krümmt sich seine Bahn. Er fällt pro Sekunde gut einen Millimeter von der Geraden weg. Diesen Vergleich hat Newton angestellt. Streng genommen kreisen Erde und Mond um einen gemeinsamen Schwerpunkt.' },
    ],
    aside: { title: 'Zum Weiterschauen', text: 'Such den Mond an mehreren Abenden. Wo steht er, und wie sieht er aus? Schau dabei nie in die Sonne.' },
    tasks: [
      { q: 'Was täte der Mond, wenn er plötzlich stillstünde?', options: ['Er würde auf die Erde zufallen', 'Er bliebe einfach oben', 'Er würde zur Sonne hüpfen'] },
      { from: 'teen', q: 'Warum schweben Astronauten in der Raumstation?', options: ['Sie fallen mit der Station um die Erde', 'Dort gibt es keine Schwerkraft', 'Ihre Anzüge sind so leicht'] },
      { from: 'adult', q: 'Ohne die Anziehung der Erde würde der Mond …', options: ['nicht mehr um sie kreisen', 'auf sie herunterfallen', 'genauso weiterkreisen'] },
    ],
    say: 'Er fällt, aber er ist so schnell, dass er immer vorbeifällt.',
    recall: { q: 'Fällt der Mond?', a: 'Ja, ständig um die Erde herum.' },
  },
];

// The stations as an age group gets them.
export const stationsFor = (group) => STATIONS.map((station) => ({
  ...station,
  experiment: only(group, station.experiment),
  observe: only(group, station.observe),
  explain: only(group, station.explain),
  tasks: only(group, station.tasks),
  aside: station.aside && fits(group, station.aside.from) ? station.aside : null,
}));

// --------------------------------------------------------------- the progress

// { done, tried }: the tasks are finished; the experiment was made at home.
export const progress = (lessons, id) => {
  const own = lessons.physics?.stations?.[id];
  return { done: own?.done === true, tried: own?.tried === true };
};

export const stateOf = ({ done, tried }) => (done ? (tried ? 'laut dir ausprobiert' : 'gelernt') : 'neu');
export const ringOf = ({ done, tried }) => (done ? (tried ? 'full' : 'half') : 'empty');

// Where one goes on: the first station not done; the last when all are.
export const nextPhysics = (lessons, group) => {
  const all = stationsFor(group);
  return all.find(({ id }) => !progress(lessons, id).done) ?? all.at(-1);
};

// Nothing is ever taken back.
export function markPhysics(lessons, id, { done = false, tried = false } = {}) {
  const before = progress(lessons, id);
  return {
    ...lessons.physics,
    stations: { ...lessons.physics?.stations, [id]: { done: before.done || done, tried: before.tried || tried } },
  };
}

// Recall questions, repeated like the English sentences.
export const recallCard = (station) => ({ de: station.recall.q, en: station.recall.a });
export const physicsCards = (lessons) => (Array.isArray(lessons.physics?.cards) ? lessons.physics.cards.filter((each) => each?.en && each?.de) : []);
