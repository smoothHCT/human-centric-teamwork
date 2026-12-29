// Deep research: the search service reads many pages for a few minutes and
// writes a report. What comes back is text from strangers and from an AI: it
// is shown as text only, and said to be what it is.
import { hostOf, webAddress } from '../notebook/web.js';

export const PAGES = 6; // pages of a report that become sources of their own

export const request = (topic) => `Recherchiere gründlich und schreibe den Bericht auf Deutsch, klar und verständlich.
Nenne, wo sich Quellen widersprechen oder etwas unsicher ist.
Thema: ${topic.replace(/\s+/g, ' ').trim().slice(0, 300)}`;

/**
 * The report as plain text: headings and list points keep their own lines,
 * marks of markdown go, and the service's own list of sources is cut off (the
 * app lists them itself).
 */
export function plainReport(markdown) {
  const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  for (const raw of lines) {
    if (/^\s*#{0,6}\s*\*{0,2}(?:Sources|Quellen|References|Quellenverzeichnis|Literatur)\*{0,2}\s*:?\s*$/i.test(raw)) break;
    if (/^\s*(?:[-*_]\s*){3,}$/.test(raw) || /^\s*\|?\s*:?-{3,}/.test(raw)) continue;
    const line = raw
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]*)\]\((?:[^()]|\([^)]*\))*\)/g, '$1')
      .replace(/^\s*#{1,6}\s*/, '')
      .replace(/^\s*[-*+]\s+/, '• ')
      .replace(/^\s*>\s?/, '')
      .replace(/^\s*\|\s*|\s*\|\s*$/g, '')
      .replace(/\s*\|\s*/g, ' · ')
      .replace(/\*\*|__|`/g, '')
      .replace(/(?<![\p{L}\d])\*(?=\S)|(?<=\S)\*(?![\p{L}\d])/gu, '')
      .replace(/[ \t]+/g, ' ')
      .trim();
    if (line || out.at(-1)) out.push(line);
  }
  return out.join('\n').trim();
}

/** The pages a report used: real addresses, each once. */
export function reportSources(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).flatMap((each) => {
    const url = webAddress(each?.url);
    if (!url || seen.has(url)) return [];
    seen.add(url);
    return [{ url, title: String(each.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) || hostOf(url) }];
  });
}

/** Which pages to read: in the report's order, at most two from one site. */
export function choosePages(sources, max = PAGES) {
  const sites = new Map();
  return sources.filter(({ url }) => {
    const site = hostOf(url);
    sites.set(site, (sites.get(site) ?? 0) + 1);
    return sites.get(site) <= 2;
  }).slice(0, max);
}

/** The report with its numbered list of pages under it, cut to what a source holds. */
export function reportSource(report, sources, max) {
  const list = sources.map((each, i) => `[${i + 1}] ${each.title} – ${each.url}`).join('\n');
  const tail = list ? `\n\nSeiten dazu:\n${list}`.slice(0, max / 2) : '';
  const head = 'Diesen Bericht hat eine KI aus Webseiten geschrieben. Prüfe Wichtiges in den Quellen.\n\n';
  const room = max - head.length - tail.length;
  let body = report;
  if (body.length > room) body = `${body.slice(0, Math.max(0, body.lastIndexOf('\n', room - 2)) || room - 2)}\n…`;
  return head + body + tail;
}

/** What the service said about a task → {state: 'running' | 'done' | 'failed', ...}. */
export function readStatus(answer) {
  const status = String(answer?.status ?? '');
  if (status === 'failed') return { state: 'failed' };
  if (status !== 'completed') return { state: 'running' };
  const report = plainReport(answer.report);
  return report ? { state: 'done', report, sources: reportSources(answer.sources) } : { state: 'failed' };
}

// ----------------------------------------------- the task that is under way

const KEY = 'research';
const DAY = 24 * 60 * 60 * 1000;

/** A task costs credits once started, so it is kept until its report is in. */
export const pending = {
  get(storage = globalThis.localStorage, now = Date.now()) {
    try {
      const value = JSON.parse(storage.getItem(KEY));
      if (value && typeof value.job === 'string' && typeof value.topic === 'string' && now - value.started < DAY) return value;
    } catch (error) {
      console.error(error);
    }
    return null;
  },
  set(value, storage = globalThis.localStorage) {
    try { storage.setItem(KEY, JSON.stringify(value)); } catch (error) { console.error(error); }
  },
  clear(storage = globalThis.localStorage) {
    try { storage.removeItem(KEY); } catch (error) { console.error(error); }
  },
};
