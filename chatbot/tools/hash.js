// Comparing a file's SHA-256 with the value someone published.

const OTHERS = { 32: 'MD5', 40: 'SHA-1', 128: 'SHA-512' };

/**
 * The SHA-256 in what was pasted: on its own, in a line such as
 * "3a7b…  datei.iso" or "SHA256: 3A:7B:…". → { hash } or { problem }.
 */
export function expectedHash(pasted) {
  const text = String(pasted ?? '').trim();
  if (!text) return {};
  const found = [...new Set((text.match(/(?<![0-9a-z])[0-9a-f]{64}(?![0-9a-z])/gi) ?? []).map((each) => each.toLowerCase()))];
  if (found.length === 1) return { hash: found[0] };
  if (found.length > 1) return { problem: 'Da stehen mehrere Prüfsummen. Füge nur die deiner Datei ein.' };
  // Written in groups: "3a7b 0c91 …" or with colons.
  const bare = text.replace(/^sha-?256\s*[:=]?\s*/i, '').replace(/[\s:-]/g, '');
  if (/^[0-9a-f]{64}$/i.test(bare)) return { hash: bare.toLowerCase() };
  const other = /^[0-9a-f]+$/i.test(bare) && OTHERS[bare.length];
  if (other) return { problem: `Das sieht nach ${other} aus. Hier wird SHA-256 verglichen (64 Zeichen).` };
  return { problem: 'Das ist keine SHA-256-Prüfsumme (64 Zeichen aus 0–9 und a–f).' };
}

/** In groups of eight, to be read. */
export const grouped = (hash) => hash.match(/.{1,8}/g).join(' ');

/** Only the sum goes into the address, nothing of the file. */
export const virusTotal = (hash) => {
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error('keine Prüfsumme');
  return `https://www.virustotal.com/gui/file/${hash}`;
};

export function sized(bytes) {
  if (!(bytes >= 0)) return '';
  const units = ['Byte', 'kB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${value.toLocaleString('de-DE', { maximumFractionDigits: unit && value < 10 ? 1 : 0 })} ${units[unit]}`;
}
