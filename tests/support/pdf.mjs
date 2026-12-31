// TEST ONLY. A small real PDF: `pages` pages of A4 (or `size` in points) with one line of text each. No product of the shop is in it.
export function testPdf(name, pages, size = [595, 842]) {
  name = name.replace(/[^\x20-\x7e]|[()\\]/g, ''); // a plain string in a plain font
  const parts = ['%PDF-1.4\n'], at = []; let length = parts[0].length;
  const add = (body) => { at.push(length); const text = `${at.length} 0 obj\n${body}\nendobj\n`; parts.push(text); length += text.length; };
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add(`<< /Type /Pages /Count ${pages} /Kids [${Array.from({ length: pages }, (_, n) => `${4 + n * 2} 0 R`).join(' ')}] >>`);
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  for (let n = 1; n <= pages; n += 1) {
    const text = `BT /F1 28 Tf 60 ${size[1] - 120} Td (${name}) Tj 0 -60 Td (TEST ONLY synthetic page ${n}) Tj${n === pages ? ' 0 -60 Td (ANSWER KEY) Tj' : ''} ET`;
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${size[0]} ${size[1]}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + (n - 1) * 2} 0 R >>`);
    add(`<< /Length ${text.length} >>\nstream\n${text}\nendstream`);
  }
  const xref = length;
  parts.push(`xref\n0 ${at.length + 1}\n0000000000 65535 f \n${at.map((one) => `${String(one).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${at.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return Buffer.from(parts.join(''), 'latin1');
}
