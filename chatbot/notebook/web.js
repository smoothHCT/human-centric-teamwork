// What comes from the web search is text from strangers: it is cut down to its
// sentences here, shown only as text, and given to the model only as material.

export const PAGE = 8000; // characters of one web page that become a source
export const QUERIES = `Du formulierst Suchanfragen für eine Websuche.
Nenne zum Thema zwei kurze Suchanfragen auf Deutsch, eine je Zeile. Schreibe sonst nichts.`;

/** The topic itself first, then what the model proposed: at most three searches. */
export function readQueries(raw, topic) {
  const proposed = String(raw ?? '')
    .replace(/\[(?:neutral|happy|surprised|sad|thinking|suche)\]/gi, ' ')
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-*•]|\d[.)])\s*/, '').replace(/["„“”*]/g, '').replace(/\s+/g, ' ').trim())
    .filter((line) => line.length >= 3 && line.length <= 100 && !line.endsWith(':'));
  const seen = new Set();
  return [topic.replace(/\s+/g, ' ').trim().slice(0, 100), ...proposed]
    .filter((query) => query && !seen.has(query.toLowerCase()) && seen.add(query.toLowerCase()))
    .slice(0, 3);
}

// Menus, banners and foot lines.
const CLUTTER = /cookie|datenschutz|impressum|newsletter|abonnier|anmelden|registrieren|einloggen|javascript|alle rechte|nutzungsbedingungen|werbung|teilen auf|©|zum (?:haupt)?inhalt/i;

/** The sentences of a page: short lines (menus, buttons) and boilerplate go. */
export function cleanPage(raw) {
  return String(raw ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/<[^<>]{0,200}>/g, ' ')
      .replace(/^\s*(?:#+|[*•>|])\s*/, '')
      .replace(/\*\*|__|`/g, '')
      .replace(/[ \t\u00a0]+/g, ' ')
      .trim())
    .filter((line) => {
      const words = line.match(/\p{L}{2,}/gu)?.length ?? 0;
      const sentence = /[.!?:]["“”)]?$/.test(line);
      if (line.length < 300 && CLUTTER.test(line)) return false;
      return (sentence && words >= 4) || (line.length >= 60 && words >= 8);
    })
    .join('\n');
}

/** An address that may be shown and opened, else ''. */
export function webAddress(value) {
  try {
    const url = new URL(String(value));
    return /^https?:$/.test(url.protocol) && url.href.length <= 500 ? url.href : '';
  } catch {
    return '';
  }
}

export const hostOf = (url) => (webAddress(url) ? new URL(url).hostname.replace(/^www\./, '') : '');

// Wikipedia is looked up without a key; its text has a licence of its own.
export const fromWikipedia = (url) => /(^|\.)wikipedia\.org$/.test(hostOf(url));

/** A search result as a proposed source, or null if it has no address or text. */
export function proposal(result, max = PAGE) {
  const url = webAddress(result?.url);
  let text = cleanPage(result?.text);
  if (text.length < 200) text = cleanPage(result?.content) || String(result?.content ?? '').replace(/\s+/g, ' ').trim();
  if (text.length > max) {
    const end = Math.max(text.lastIndexOf('. ', max), text.lastIndexOf('\n', max));
    text = text.slice(0, end > max / 2 ? end + 1 : max).trim();
  }
  if (!url || !text) return null;
  const title = String(result.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) || hostOf(url);
  return { url, title, text };
}
