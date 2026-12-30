// Deep research: at least twenty articles, each read from beginning to end,
// and a report of at least 500 words, also when the model writes little.
const base = new URL('../../chatbot/', import.meta.url);
const { research, parts, wordCount, MIN_WORDS, DEPTHS } = await import(`${base}research/research.js`);

let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(detail)); };
console.error = () => {};

const sentence = (i) => `Satz ${i} über Vulkane ist hier zu lesen. `;
const long = Array.from({ length: 900 }, (_, i) => sentence(i)).join('') + 'Ganz am Ende.';
const cut = parts(long, 6000);
check('a long article in parts that lose nothing', cut.length > 5 && cut.join(' ') === long && cut.every((part) => part.length <= 6000 && part.endsWith('.')), cut.map((part) => part.length));
check('words are counted without the source numbers', wordCount('Lava ist 1200 Grad heiß [1], z. B. am Ätna [12].') === 9, wordCount('Lava ist 1200 Grad heiß [1], z. B. am Ätna [12].'));

const run = async ({ deep = false, online = false, section = () => 'Kurz\nDie Lava ist sehr heiß und fließt den Hang hinab, wie die Artikel zeigen [1].', failing = () => false, enough, article = () => long } = {}) => {
  const asked = [];
  const read = [];
  let calls = 0;
  const result = await research({
    topic: 'Vulkane',
    deep,
    online,
    ...(enough && { enough }),
    search: async (query) => Array.from({ length: 10 }, (_, i) => ({ title: `${query} ${i}`, url: `https://de.wikipedia.org/wiki/${encodeURIComponent(query)}_${i}` })),
    read: async (url) => { read.push(url); return article(url); },
    ask: async (system, text) => {
      calls += 1;
      asked.push({ system, text });
      if (failing(calls)) throw new Error('aus');
      if (/Du planst/.test(system)) return Array.from({ length: 15 }, (_, i) => `Begriff ${i}`).join('\n');
      if (/Du liest einen Teil/.test(system)) return `- Im Artikel steht eine genaue Zahl zum Vulkan, nämlich ${calls} Meter Höhe.\n- Außerdem brach er im Jahr ${1000 + calls} das letzte Mal aus.`;
      if (/Du fasst/.test(system)) return Array.from({ length: 8 }, (_, i) => `- Zusammengefasste Tatsache Nummer ${i} aus dem Artikel mit ${calls} Metern.`).join('\n');
      if (/Du schreibst aus Notizen/.test(system)) return section(text);
      return 'Hier ist die Analyse Ihres Berichts:\n\n**Einleitung**\n\nVulkane sind Öffnungen der Erde, durch die heißes Gestein nach oben kommt.\n\nOffene Fragen\n- Wann der nächste Ausbruch kommt.';
    },
  });
  return { ...result, asked, fetched: read };
};

let done = await run();
check('twenty articles are read', done.read === 20 && done.articles.length === 20 && DEPTHS.normal.articles === 20, [done.read, done.articles.length]);
const notes = done.asked.filter((each) => /Du liest einen Teil/.test(each.system));
check('every one of them to its last sentence', notes.filter((each) => each.text.includes('Ganz am Ende.')).length === 20, notes.length);
const sections = done.asked.filter((each) => /Du schreibst aus Notizen/.test(each.system));
check('at most three articles to a section', sections.length >= 7 && sections.every((each) => (each.text.match(/^\[\d+\] /gm) ?? []).length <= 3), sections.length);
check('at least 500 words, though the model wrote little', MIN_WORDS === 500 && wordCount(done.report) >= MIN_WORDS && done.report.includes('Einzelheiten aus den Artikeln'), wordCount(done.report));
check('each fact keeps the number of its article', /• .+ \[20\]/.test(done.report), done.report.slice(-200));

check('the report starts with the introduction itself', done.report.startsWith('Vulkane sind Öffnungen') && !/Hier ist|^Einleitung/m.test(done.report), done.report.slice(0, 100));

const much = Array.from({ length: 120 }, (_, i) => `Wort${i}`).join(' ');
done = await run({ section: () => `Abschnitt\n${much} [1].` });
check('a long report gets no list of facts', wordCount(done.report) >= MIN_WORDS && !done.report.includes('Einzelheiten'), wordCount(done.report));

done = await run({ deep: true, article: () => sentence(1).repeat(20) });
check('very thorough: thirty articles', done.read === 30, done.read);

done = await run({ section: () => '' });
check('if writing fails the facts are not lost', wordCount(done.report) >= MIN_WORDS && done.report.includes('Einzelheiten'), wordCount(done.report));

done = await run({ failing: (call) => call % 4 === 0 });
check('single failures are asked again', done.read === 20 && wordCount(done.report) >= MIN_WORDS, [done.read, wordCount(done.report)]);
const stopped = await run({ failing: (call) => call > 3 }).catch((error) => error);
check('but a model that is gone ends it', stopped instanceof Error && stopped.message === 'aus', String(stopped));

let asked = 0;
done = await run({ enough: () => asked++ > 40 });
check('„enough“ stops reading and writes', done.read > 0 && done.read < 20 && done.report.length > 80, done.read);
// Stopped between two articles: none counts that was not read.
const opened = done.asked.filter((each) => /Du liest einen Teil/.test(each.system)).map((each) => each.text.match(/ARTIKEL „(.+?)“/)[1]);
check('only articles read count, and a part is said to be one', done.read === new Set(opened).size && typeof done.partly === 'boolean', [done.read, new Set(opened).size]);

if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
