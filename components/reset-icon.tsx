import s from '@/app/site.module.css';

/** Small “reset” glyph (anticlockwise arrow), inline SVG like the swatch check mark; the site has no icon library. */
export function ResetIcon() {
  return <svg viewBox="0 0 16 16" className={s.resetIcon} aria-hidden="true" focusable="false">
    <path d="M3.2 6.2A5 5 0 1 1 3 9.4" /><path d="M2.6 2.8v3.6h3.6" /></svg>;
}
