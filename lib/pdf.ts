// Only synthetic documents. The protected variant is generated server-side.
export function demoPdf(label: string) {
  const stream = [
    'BT /F1 26 Tf 64 750 Td (COCONENNE) Tj',
    '/F1 12 Tf 0 -38 Td (SYNTHETIC DEMO - ' + label + ') Tj',
    '0 -24 Td (This one-page placeholder is not a commercial workbook.) Tj ET',
    '0.65 G',
    ...Array.from({ length: 5 }, (_, i) => {
      const y = 620 - i * 75;
      return Array.from({ length: 8 }, (_, j) => `${64 + j * 58} ${y} 58 58 re S`).join('\n');
    }),
  ].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}
