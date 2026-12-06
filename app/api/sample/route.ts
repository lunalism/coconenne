import { demoPdf } from '@/lib/pdf';

export function GET() {
  return new Response(demoPdf('FREE SAMPLE'), { headers: {
    'Content-Type': 'application/pdf',
    'Content-Disposition': 'attachment; filename="coconenne-demo-sample.pdf"',
  } });
}
