// How a report is laid out: only its own lines, its own conclusion on top.
const base = new URL('../../chatbot/', import.meta.url);
const { layout, pocketText } = await import(`${base}research/report.js`);

let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(detail)); };

const lines = [
  'Diesen Bericht hat eine KI aus Wikipedia-Artikeln geschrieben. Gelesen hat sie dafür 21 Artikel. Sie kann sich irren: Prüfe Wichtiges in den Artikeln.',
  'Das Wichtigste in Kürze',
  'Meist kommt vieles zusammen. Die Milbe ist wichtig.',
  'Das Futter',
  'Es fehlt oft Futter [1].',
  '• Weniger Blüten [2].',
  'Einzelheiten aus den Artikeln',
  'Honigbiene',
  '• Sie sammelt Nektar [1].',
  'Varroamilbe',
  '• Sie überträgt Viren [2].',
  'Offene Fragen',
  '• Wie viel das Wetter ausmacht.',
  'Artikel dazu (Wikipedia, CC BY-SA 4.0):',
  '[1] Honigbiene – https://de.wikipedia.org/wiki/Honigbiene',
  '[2] Varroamilbe – https://de.wikipedia.org/wiki/Varroamilbe',
];
const plan = layout(lines);
check('who wrote it, and how much was read', plan.note === 0 && plan.read === 21, plan);
check('the report’s own conclusion', plan.shortHead === 1 && plan.short.join() === '2' && !plan.lead.length, plan);
check('the sections, the details as one', plan.sections.map((each) => lines[each.head]).join() === 'Das Futter,Einzelheiten aus den Artikeln,Offene Fragen' && plan.sections[1].lines.join() === '7,8,9,10', plan.sections);
check('the list of articles', plan.articles.head === 13 && plan.articles.lines.join() === '14,15', plan.articles);
const all = [plan.note, plan.shortHead, ...plan.short, ...plan.lead, ...plan.sections.flatMap((each) => [each.head, ...each.lines]), plan.articles.head, ...plan.articles.lines].sort((a, b) => a - b);
check('no line is lost or doubled', all.join() === lines.map((_, i) => i).join(), all);

const bare = layout(['Vulkane bringen Gestein nach oben.', 'Vulkane', 'Aufbau', 'Ein Vulkan stößt Lava aus [1].']);
check('without a conclusion of that name nothing is called one', !bare.short.length && bare.lead.join() === '0' && !bare.read && bare.note === -1, bare);
check('a heading right under a heading stays with it', bare.sections.length === 1 && bare.sections[0].lines.join() === '2,3', bare.sections);

const kept = pocketText('Bienen', lines);
check('for the pocket: question, warning, conclusion', kept.startsWith('Bienen\nVon einer KI aus Wikipedia geschrieben. Prüfe Wichtiges.\n\nKurz gesagt: Meist kommt vieles zusammen.'), kept);
const long = pocketText('Bienen', [...lines.slice(0, 4), ...Array.from({ length: 200 }, (_, i) => `Satz ${i} über Bienen und ihr Futter [1].`)]);
check('a long one is cut at a line, and says so', long.length <= 6000 && /\n…\nDer ganze Bericht steht in deinem Notizbuch\.$/.test(long), long.slice(-200));

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
