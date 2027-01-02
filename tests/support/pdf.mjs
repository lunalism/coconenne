/** TEST ONLY. A small invented book: a cover with its names, how to use it, contents, pages of different kinds and answers. Plain letters alone. */
export function bookPdf({ series = 'Kitchen Korean Workbook', under = 'Ordering and Serving', volume = 1, mark = '' } = {}) {
  const page = (head, title, ...body) => [[14, 60, head], [9.5, 84, title], ...body.map((text, n) => [11, 130 + n * 26, text])], two = String(volume).padStart(2, '0');
  const pages = [[[11, 55, `SAMPLE - Vol. ${two}`], [29, 149, series], [17, 221, under], [12, 775, `40 expressions / 12 dialogues ${mark}`.trim()]], page('How to use this book', 'Five steps', 'Read the model first.', 'Answers are at the back of this book.'), page('Contents', 'Expressions and practice', '01 Ordering 4', 'Answers 9'),
    page('Expression 01', 'Ordering', 'A bowl of soup, please. Said at a counter.', 'With it: two spoons, one cup of water.'), page('Dialogue 01', 'At the counter', 'A: What would you like to have today?', 'B: One bowl of soup and some rice, please.'), page('Comparison 01', 'Two ways to ask', 'Please give me one. Could I have one?', 'The second one is softer than the first.'),
    page('Handwriting 01', 'Write it twice', 'One bowl of soup, please.', 'Two spoons, please. One cup of water.'), page('Error Correction 01', 'Find the mistake', 'Two spoon, please. Answers are at the back.', 'One cups of water, please.'), page('Answer Key 01', 'Error correction', '1 Two spoons, please.', '2 One cup of water, please.'), page('Answers 02', 'Writing', '1 One bowl of soup, please.', '2 Some rice, please.')];
  return drawn(pages.map((lines) => lines.map(([size, top, text]) => `BT /F1 ${size} Tf 43 ${842 - top} Td (${text.replace(/[^\x20-\x7e]|[()\\]/g, '')}) Tj ET`).join('\n')), [595, 842]);
}
// TEST ONLY. A small real PDF: `pages` pages of A4 (or `size` in points) with one line of text each. No product of the shop is in it.
export function testPdf(name, pages, size = [595, 842]) {
  name = name.replace(/[^\x20-\x7e]|[()\\]/g, ''); // a plain string in a plain font
  return drawn(Array.from({ length: pages }, (_, at) => `BT /F1 28 Tf 60 ${size[1] - 120} Td (${name}) Tj 0 -60 Td (TEST ONLY synthetic page ${at + 1}) Tj${at + 1 === pages ? ' 0 -60 Td (ANSWER KEY) Tj' : ''} ET`), size);
}
function drawn(contents, size) {
  const pages = contents.length, parts = ['%PDF-1.4\n'], at = []; let length = parts[0].length;
  const add = (body) => { at.push(length); const text = `${at.length} 0 obj\n${body}\nendobj\n`; parts.push(text); length += text.length; };
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add(`<< /Type /Pages /Count ${pages} /Kids [${Array.from({ length: pages }, (_, n) => `${4 + n * 2} 0 R`).join(' ')}] >>`);
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  for (const [at, text] of contents.entries()) { const n = at + 1;
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${size[0]} ${size[1]}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + (n - 1) * 2} 0 R >>`);
    add(`<< /Length ${text.length} >>\nstream\n${text}\nendstream`);
  }
  const xref = length;
  parts.push(`xref\n0 ${at.length + 1}\n0000000000 65535 f \n${at.map((one) => `${String(one).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${at.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return Buffer.from(parts.join(''), 'latin1');
}
