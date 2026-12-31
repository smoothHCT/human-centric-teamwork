// How a kept report is laid out: the question, how many sources were read, the
// short conclusion, the sections and the list of articles. Nothing is added or
// reworded here; every line shown is a line of the report itself.

const NOTE = /^Diesen Bericht hat eine KI\b/;
const COUNT = /Gelesen hat sie dafür (\d+) Artikel/;
const SHORT = /^(?:Das )?Wichtigste(?: in Kürze)?$|^Kurz gesagt$/i;
const DETAILS = /^Einzelheiten aus den Artikeln$/i;
const OPEN = /^Offene Fragen$/i;
const ARTICLES = /^Artikel dazu \(/;
export const PREFIX = /^KI-Bericht:\s*/;

/** A line that stands as a heading in a report. */
export const isHeading = (line) => line.length <= 80 && !/[.!?:…\]]$/.test(line) && !/^[•\[]/.test(line);

/**
 * `lines`: the report's lines without the empty ones, in their order. Returns
 * indexes into them:
 *   note      the line that says an AI wrote it, or -1
 *   read      how many articles were read, or 0 where the report does not say
 *   short     the lines of the short conclusion (only the report's own part of
 *             that name; none, if it has no such part)
 *   shortHead its heading, or -1
 *   lead      lines before the first heading
 *   sections  [{ head, lines }]; in "lines" may stand further headings
 *   articles  { head, lines } – the list at the end, or null
 */
export function layout(lines) {
  const out = { note: -1, read: 0, shortHead: -1, short: [], lead: [], sections: [], articles: null };
  let at = 0;
  if (NOTE.test(lines[0] ?? '')) {
    out.note = 0;
    out.read = Number(lines[0].match(COUNT)?.[1] ?? 0);
    at = 1;
  }
  let section = null;
  let short = false;
  let grouped = false; // in "Einzelheiten", every article has its own line above
  for (; at < lines.length; at++) {
    const line = lines[at];
    if (ARTICLES.test(line)) {
      out.articles = { head: at, lines: [] };
      for (at += 1; at < lines.length; at++) out.articles.lines.push(at);
      break;
    }
    if (grouped && !OPEN.test(line)) {
      section.lines.push(at);
    } else if (isHeading(line)) {
      short = false;
      grouped = false;
      if (out.shortHead < 0 && !out.sections.length && SHORT.test(line)) {
        out.shortHead = at;
        short = true;
        section = null;
      } else if (section && !section.lines.length) {
        section.lines.push(at); // a heading right under a heading
      } else {
        section = { head: at, lines: [] };
        out.sections.push(section);
      }
      grouped = DETAILS.test(line);
    } else if (short) {
      // (The conclusion is three sentences: what follows belongs to no heading.)
      out.short.push(at);
    } else if (section) section.lines.push(at);
    else out.lead.push(at);
  }
  return out;
}

/** What "Behalten" puts into the pocket: the question, then the report as far as it fits. */
export function pocketText(topic, lines, max = 5800) {
  const plan = layout(lines);
  const short = plan.short.map((i) => lines[i]).join(' ');
  const rest = [
    ...plan.lead.map((i) => lines[i]),
    ...plan.sections.flatMap((each) => ['', lines[each.head], ...each.lines.map((i) => lines[i])]),
  ];
  const head = [topic, 'Von einer KI aus Wikipedia geschrieben. Prüfe Wichtiges.', ...(short ? ['', `Kurz gesagt: ${short}`] : [])];
  let out = head.join('\n');
  for (const line of rest) {
    if (out.length + line.length + 1 > max) return `${out}\n…\nDer ganze Bericht steht in deinem Notizbuch.`;
    out += `\n${line}`;
  }
  return out;
}
