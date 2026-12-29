// Sentences of a source, each an exact piece of its text, so that a sentence
// can be found (and marked) again with indexOf. Used by the questions and the net.
const SHORT = /(?:^|[\s(„"])(?:\p{L}|bzw|ca|vgl|Nr|St|Dr|Prof|usw|etc|ggf|evtl|inkl|Abb|Kap|Jh|\d{1,3})\.$/iu;

export function sentences(text) {
  const out = [];
  for (const line of String(text).split(/\n+/)) {
    let start = 0;
    const end = /[.!?…]+[“"»)]*(?=\s+[„"«(]?[\p{Lu}\d]|\s*$)/gu;
    let match;
    while ((match = end.exec(line))) {
      if (match[0] === '.' && SHORT.test(line.slice(start, match.index + 1))) continue;
      out.push(line.slice(start, match.index + match[0].length).trim());
      start = match.index + match[0].length;
    }
    out.push(line.slice(start).trim());
  }
  return out.filter(Boolean);
}
