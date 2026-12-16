import { Fragment, type ReactNode } from 'react';
import f from '@/app/concept-f.module.css';
import s from '@/app/site.module.css';

// The approved concept F homepage, as shared building blocks for every storefront language (i18n Phase 1).
// Each block renders the same markup and classes the Korean homepage always had; a locale supplies its own
// content (components/home/korean-home.tsx, components/home/showcase-home.tsx).

/** A line's phrases: U+200B in a dictionary line marks where it may wrap (Japanese), and nowhere else. */
const Phrases = ({ line }: { line: string }) => (line.includes('\u200b')
  ? <>{line.split('\u200b').map((phrase, index) => <span key={index} className={f.phrase}>{phrase}</span>)}</> : <>{line}</>);

/** Lines separated by <br />. */
export const Lines = ({ lines }: { lines: readonly string[] }) => <>{lines.map((line, index) =>
  <Fragment key={index}>{index > 0 && <br />}<Phrases line={line} /></Fragment>)}</>;

/** Page frame. Korean keeps its word-boundary wrapping wrapper (.koProse, DEC-081; display: contents). */
export function HomeFrame({ korean, children }: { korean: boolean; children: ReactNode }) {
  const home = <div className={f.home} data-concept="f">{children}</div>;
  return korean ? <div className={s.koProse}>{home}</div> : home;
}

export function HomeHero({ title, lead }: { title: readonly string[]; lead: readonly string[] }) {
  return <section className={f.balance} id="about" data-cta-clear>
    <h1><Lines lines={title} /></h1>
    <p><Lines lines={lead} /></p>
  </section>;
}

export function HomeDual({ children }: { children: ReactNode }) {
  return <section className={f.dual} data-cta-clear>{children}</section>;
}

export function HomePanel({ tone, eyebrow, title, text, art, action, textId }: {
  tone: 'sample' | 'workbook'; eyebrow: string; title: string; text: ReactNode; art: ReactNode; action: ReactNode; textId?: string;
}) {
  return <article className={`${f.panel} ${tone === 'sample' ? f.sample : f.workbook}`}>
    <span className={f.eyebrow}>{eyebrow}</span>
    <h2>{title}</h2>
    <p id={textId}>{text}</p>
    <div className={f.panelArt}>{art}</div>
    {action}
  </article>;
}

export function HomeFlow({ items }: { items: readonly (readonly string[])[] }) {
  return <div className={f.flow}>{items.map(([strong, rest]) => <span key={strong}><b>{strong}</b>{rest}</span>)}</div>;
}

export function SectionHead({ eyebrow, title, titleId, aside }: { eyebrow?: string; title: string; titleId?: string; aside: ReactNode }) {
  return <div className={f.sectionHead}>{eyebrow === undefined ? <h2 id={titleId}>{title}</h2>
    : <div><span className={f.eyebrow}>{eyebrow}</span><h2 id={titleId}>{title}</h2></div>}{aside}</div>;
}

/** A cover with a visible label over it, for a cover that belongs to another edition (“英語解説版の見本”). */
export function LabelledCover({ label, children }: { label: string | null; children: ReactNode }) {
  if (!label) return <>{children}</>;
  return <span className={f.labelledCover}>{children}<span className={f.coverLabel}>{label}</span></span>;
}

export function HomeLibraryCall({ title, text, action }: { title: string; text: string; action: ReactNode }) {
  return <section className={f.libraryCall}>
    <div><h2>{title}</h2><p>{text}</p></div>
    {action}
  </section>;
}

export function HomeJournal({ title, note, stories }: { title: string; note: string; stories: readonly { glyph: string; glyphLang: string; label: string; title: string }[] }) {
  return <section className={f.wrap} id="journal">
    <SectionHead title={title} aside={<span className={f.small}>{note}</span>} />
    <div className={f.journal}>{stories.map((story) => <article key={story.glyph} className={f.story}>
      <div className={f.glyph} lang={story.glyphLang} aria-hidden="true" data-specimen>{story.glyph}</div>
      <span className={f.small}>{story.label}</span><h3>{story.title}</h3>
    </article>)}</div>
  </section>;
}

export function HomeFontStrip({ eyebrow, text, action, specimen }: { eyebrow: string; text: readonly string[]; action: ReactNode; specimen: ReactNode }) {
  return <section className={f.fontStrip}>
    <div>
      <span className={f.eyebrow}>{eyebrow}</span><h2>FUMIUNE</h2>
      <p><Lines lines={text} /></p>
      {action}
    </div>
    <div className={f.specimen} data-specimen>{specimen}</div>
  </section>;
}
