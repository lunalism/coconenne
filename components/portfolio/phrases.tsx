import s from '@/app/portfolio.module.css';

/** Text whose U+200B marks are the only places it may wrap (Japanese headings). */
export function Phrases({ text }: { text: string }) {
  if (!text.includes('\u200b')) return text;
  return text.split('\u200b').map((part, index) => <span key={index} className={s.phrase}>{part}</span>);
}
