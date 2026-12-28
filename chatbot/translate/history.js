// The conversations of "Sprechen", kept on the phone only.
import { german, own } from './languages.js';
import { numbers } from './checks.js';

const KEY = 'translate.history';

const escape = (text) => String(text ?? '').replace(/[&<>"']/g, (char) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const date = (at) => new Date(at).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const time = (at) => new Date(at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const speaker = (turn) => (turn.who === 'me' ? 'Du' : 'Gegenüber');
const FOOT = 'Übersetzt mit Google Translate. Maschinell erstellt, bitte prüfen.';
const SUMMARY = 'Zusammenfassung (von der Figur, kann falsch sein)';
// What was said, if the figure said it more simply before it was translated.
const said = (turn) => (turn.simple && turn.original ? turn.original : '');
const SIMPLE = 'Gesagt (danach von der Figur einfacher gesagt, kann falsch sein)';
const warning = (turn) => {
  const check = numbers(said(turn) || turn.source, turn.target);
  return check.ok ? '' : `Zahl weicht ab: ${check.missing.join(', ') || '–'} / ${check.extra.join(', ') || '–'}`;
};

// A first title from what the user's side of the first sentence says.
function titleFrom(turn, me) {
  const text = String((turn.from === me ? turn.source : turn.target) || turn.source || '').trim().replace(/\s+/g, ' ');
  if (!text) return 'Gespräch';
  if (text.length <= 34) return text.replace(/[.!]$/, '');
  return `${text.slice(0, 34).replace(/\s+\S*$/, '')} …`;
}

export function createHistory(storage) {
  const read = () => {
    try {
      const list = JSON.parse(storage.getItem(KEY));
      return Array.isArray(list) ? list.filter((one) => one && Array.isArray(one.turns)) : [];
    } catch { return []; }
  };
  let all = read();
  const fresh = new Map(); // started, nothing said yet
  const save = () => {
    try { storage.setItem(KEY, JSON.stringify(all)); return true; } catch { return false; /* full */ }
  };
  const stored = (id) => all.find((one) => one.id === id);
  const any = (id) => stored(id) ?? fresh.get(id);
  const copy = (one) => (one ? { ...one, turns: one.turns.map((turn) => ({ ...turn })) } : null);
  let serial = 0;

  function text(id) {
    const one = any(id);
    if (!one) return '';
    const lines = [one.title || 'Gespräch', `${date(one.turns[0]?.at ?? one.at)} · ${german(one.me)} / ${german(one.other)}`, ''];
    if (one.summary) lines.push(`${SUMMARY}:`, one.summary, '');
    for (const turn of one.turns) {
      lines.push(`${time(turn.at)} ${speaker(turn)} (${german(turn.from)}): ${turn.source}`,
        `→ ${german(turn.to)}: ${turn.target}`);
      if (said(turn)) lines.push(`${SIMPLE}: ${said(turn)}`);
      if (warning(turn)) lines.push(`⚠ ${warning(turn)}`);
      lines.push('');
    }
    lines.push(FOOT);
    return lines.join('\n');
  }

  function html(id) {
    const one = any(id);
    if (!one) return '';
    const turns = one.turns.map((turn) => `<section>
<small>${escape(time(turn.at))} · ${speaker(turn)} · ${escape(own(turn.from))} → ${escape(own(turn.to))}</small>
<p class="source" lang="${escape(turn.from)}" dir="auto">${escape(turn.source)}</p>
<p lang="${escape(turn.to)}" dir="auto">${escape(turn.target)}</p>${said(turn) ? `\n<p class="source">${escape(SIMPLE)}: ${escape(said(turn))}</p>` : ''}${warning(turn) ? `\n<p class="warn">${escape(warning(turn))}</p>` : ''}
</section>`).join('\n');
    return `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><title>${escape(one.title || 'Gespräch')}</title>
<style>
body { font-family: system-ui, sans-serif; color: #1a1722; margin: 24px; line-height: 1.45; }
h1 { font-size: 22px; margin: 0 0 2px; font-weight: 600; }
h2 { font-size: 13px; margin: 0 0 4px; }
small { color: #625c74; font-size: 11px; }
section { break-inside: avoid; border-top: 1px solid #ddd9e8; padding: 10px 0; }
p { margin: 2px 0; font-size: 14px; white-space: pre-wrap; overflow-wrap: anywhere; }
.source { color: #625c74; }
.warn { font-weight: 600; font-size: 12px; }
.summary { border: 1px solid #ddd9e8; border-radius: 8px; padding: 10px 14px; margin: 16px 0; }
footer { margin-top: 16px; color: #625c74; font-size: 11px; }
</style></head><body>
<h1>${escape(one.title || 'Gespräch')}</h1>
<small>${escape(date(one.turns[0]?.at ?? one.at))} · ${escape(german(one.me))} / ${escape(german(one.other))}</small>
${one.summary ? `<div class="summary"><h2>${escape(SUMMARY)}</h2><p>${escape(one.summary)}</p></div>` : ''}
${turns}
<footer>${escape(FOOT)}</footer>
</body></html>`;
  }

  return {
    /** Newest first. */
    list: () => [...all].sort((a, b) => b.at - a.at)
      .map(({ id, title, at, me, other, turns }) => ({ id, title, at, me, other, count: turns.length })),
    get: (id) => copy(any(id)),
    start({ me, other }) {
      const one = { id: `${Date.now().toString(36)}-${(serial += 1)}-${Math.random().toString(36).slice(2, 6)}`, title: '', at: Date.now(), me, other, turns: [], summary: '' };
      fresh.set(one.id, one);
      return copy(one);
    },
    /**
     * Keeps a sentence. An unknown or removed id keeps nothing (→ false);
     * throws if the phone cannot store it.
     */
    add(id, turn) {
      const one = any(id);
      if (!one) return false;
      const at = turn.at ?? Date.now();
      one.turns.push({ ...turn, at }); // with what the screen noted: used, simple, original
      one.at = Number(new Date(at)) || Date.now(); // the last thing said sorts it
      one.title ||= titleFrom(turn, one.me);
      one.summary = ''; // it no longer says everything
      if (fresh.delete(id)) all.push(one);
      if (!save()) throw new Error('Der Speicher ist voll. Lösche alte Gespräche im Verlauf.');
      return true;
    },
    rename(id, title) {
      const one = any(id);
      const name = String(title ?? '').trim();
      if (!one || !name) return;
      one.title = name;
      if (stored(id)) save();
    },
    remove(id) {
      fresh.delete(id);
      all = all.filter((one) => one.id !== id);
      save();
    },
    clear() {
      fresh.clear();
      all = [];
      save();
    },
    setSummary(id, summary) {
      const one = any(id);
      if (!one) return;
      one.summary = String(summary ?? '');
      if (stored(id)) save();
    },
    text,
    html,
  };
}
