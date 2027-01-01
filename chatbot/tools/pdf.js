// A PDF made of pictures, one to a page: what the scanner saves. The JPEG goes
// in as it is (PDF reads JPEG itself), so nothing is packed twice.

const LONG = 842; // points: the long side of an A4 page

/** pages: [{jpeg: Uint8Array, width, height}] → the file as bytes. */
export function makePdf(pages) {
  if (!pages.length) throw new Error('Keine Seite.');
  const text = new TextEncoder();
  const parts = [];
  const offsets = [];
  let length = 0;
  const put = (part) => {
    const bytes = typeof part === 'string' ? text.encode(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (number, ...body) => {
    offsets[number] = length;
    put(`${number} 0 obj\n`);
    body.forEach(put);
    put('\nendobj\n');
  };
  // (The second line, of high bytes, says that the file is binary.)
  put('%PDF-1.4\n');
  put(Uint8Array.of(0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a));
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  pages.forEach(({ jpeg, width, height }, i) => {
    const at = 3 + i * 3;
    const scale = LONG / Math.max(width, height);
    const w = +(width * scale).toFixed(2);
    const h = +(height * scale).toFixed(2);
    const draw = `q ${w} 0 0 ${h} 0 0 cm /I Do Q`;
    object(at, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /I ${at + 2} 0 R >> >> /Contents ${at + 1} 0 R >>`);
    object(at + 1, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    object(
      at + 2,
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      jpeg,
      '\nendstream',
    );
  });
  const table = length;
  const count = 3 + pages.length * 3;
  put(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let n = 1; n < count; n++) put(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  put(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`);
  const out = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
