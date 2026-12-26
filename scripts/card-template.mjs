// HTML for one 1200 × 630 social card (scripts/brand-assets.mjs cards). The site's own palette and type:
// ivory page, dark text, muted secondary text, the neutral cover backdrop, Georgia wordmark with the green period,
// Pretendard (Korean/English) or Klee One (Japanese). No shadows, gradients or decoration.
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { markSvg } from '../lib/brand/mark.ts';

/** Mellow (card B): name, line and two genuine app screens as plain rounded pictures, without a drawn device. */
const mellowArt = (screens) => `<div class="app"><img src="${screens[0]}" alt="" style="width:214px;left:0;top:112px"><img src="${screens[1]}" alt="" style="width:246px;left:186px;top:48px"></div>`;

const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function cardHtml(card, root) {
  const font = (file) => pathToFileURL(join(root, 'assets/fonts/pretendard', file)).href;
  const japanese = card.locale === 'ja';
  const family = japanese ? "'Klee One', serif" : "'Pretendard', sans-serif";
  const covers = card.covers.map((cover) => pathToFileURL(join(root, 'public', cover)).href);
  const screens = (card.screens ?? []).map((path) => pathToFileURL(join(root, 'public', path)).href);
  const app = screens.length > 0 && covers.length === 0;
  // The cover panel is 480 px wide inside its padding; stacked covers overlap so the whole stack fits.
  const coverHeight = covers.length === 1 ? 470 : covers.length === 2 ? 350 : 300;
  const overlap = covers.length === 3 ? 0.45 : 0.3;
  const art = app ? mellowArt(screens) : screens.length
    ? `<img src="${covers[0]}" alt="" style="height:300px"><img src="${covers[1]}" alt="" style="height:300px;margin-left:-70px;margin-top:44px"><img class="screen" src="${screens[0]}" alt="" style="height:430px;margin-left:-70px">`
    : covers.length
    ? covers.map((src, i) => `<img src="${src}" alt="" style="height:${coverHeight}px;margin-left:${i ? -coverHeight * 0.75 * overlap : 0}px;margin-top:${(i % 2) * 36}px">`).join('')
    : `<div class="mark">${markSvg({ fill: 0.8, background: 'transparent' })}</div>`;
  const titleSize = app ? 38 : card.title.join('').length > 26 ? 50 : 58;
  return `<!doctype html><html lang="${card.locale}"><head><meta charset="utf-8">
${japanese ? '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Klee+One:wght@400;600&display=block">' : ''}
<style>
@font-face { font-family: 'Pretendard'; font-weight: 400; src: url('${font('Pretendard-Regular.subset.woff2')}') format('woff2'); }
@font-face { font-family: 'Pretendard'; font-weight: 500; src: url('${font('Pretendard-Medium.subset.woff2')}') format('woff2'); }
@font-face { font-family: 'Pretendard'; font-weight: 600; src: url('${font('Pretendard-SemiBold.subset.woff2')}') format('woff2'); }
* { box-sizing: border-box; }
html, body { margin: 0; width: 1200px; height: 630px; background: #faf9f5; color: #24271f; }
body { display: grid; grid-template-columns: 1fr 560px; font-family: ${family}; ${japanese ? '' : 'word-break: keep-all;'} }
.text { min-width: 0; padding: 64px 40px 56px 72px; display: flex; flex-direction: column; }
.brand { font: bold 40px/1 Georgia, 'Times New Roman', serif; letter-spacing: -0.078em; color: #24271f; }
.brand span { color: #60804c; }
.copy { margin-top: auto; }
.eyebrow { font-size: 24px; font-weight: 500; color: #52574b; margin: 0 0 18px; }
h1 span { display: block; white-space: nowrap; }
h1 { font-size: ${titleSize}px; line-height: 1.18; font-weight: 600; margin: 0; letter-spacing: ${japanese ? '0' : '-0.01em'}; }
.note { font-size: 25px; line-height: 1.45; color: #52574b; margin: 22px 0 0; font-weight: 400; }
.art { background: #efeee8; display: flex; align-items: center; justify-content: center; padding: 40px; overflow: hidden; }
.art img { display: block; border: 1px solid #deded3; }
.art .screen, .app img { border: 1px solid #c3c8c2; border-radius: 26px; }
${app ? `body, .art { background: #dfe7ee; } .app { position: relative; width: 432px; height: 630px; } .app img { position: absolute; }
.text { padding-top: 112px; } .copy { margin: 26px 0 0; } .name { font: 400 172px/1 Georgia, 'Times New Roman', serif; letter-spacing: -0.075em; margin-left: -8px; } .copy { display: flex; flex-direction: column-reverse; } .eyebrow { margin: 14px 0 0; } .brand { margin-top: auto; font-size: 34px; }` : ''}
.mark svg { width: 300px; height: 300px; display: block; }
</style></head><body>
<div class="text">${app ? '<div class="name">Mellow</div>' : '<div class="brand">coconenne<span>.</span></div>'}
<div class="copy"><p class="eyebrow">${esc(card.eyebrow)}</p><h1>${card.title.map((line) => `<span>${esc(line)}</span>`).join('')}</h1>${card.note ? `<p class="note">${esc(card.note)}</p>` : ''}</div>${app ? '<div class="brand">coconenne<span>.</span></div>' : ''}</div>
<div class="art">${art}</div>
</body></html>`;
}
