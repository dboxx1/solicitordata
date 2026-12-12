// Share images (1200x630) and PNG logos, drawn as SVG with Inter outlines.
// Not run by the build: `node og.mjs` writes SVGs to /tmp/og-svg, which are
// rasterised once and committed under static/.
import fs from 'node:fs';
import { glyphs, monogram } from './badge.mjs';
import { POSTS as POSTS1 } from './src/posts.mjs';
import { NEW as POSTS2 } from './src/posts-new.mjs';
const POSTS = [...POSTS1, ...POSTS2];

const W = 1200, H = 630, X = 80;
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

// break text into lines no wider than max at this size and weight
function wrap(G, text, size, w, max) {
  const out = []; let line = '';
  for (const word of text.split(' ')) {
    const t = line ? line + ' ' + word : word;
    if (G.width(t, size, w, -.02) > max && line) { out.push(line); line = word; } else line = t;
  }
  return line ? [...out, line] : out;
}

function frame(G, inner) {
  // faded grid of tiles on the right, like the site's page heroes (opacity steps instead of a mask: faster to render)
  let tiles = '';
  for (let r = 0; r < 11; r++) for (let c = 0; c < 10; c++) {
    const x = 600 + c * 62, y = -20 + r * 62, on = (r * 7 + c * 3) % 17 === 0, f = Math.min(1, (c + 1) / 6).toFixed(2);
    tiles += on ? `<rect x="${x}" y="${y}" width="50" height="50" rx="8" fill="#22c55e" fill-opacity="${(.1 * f).toFixed(3)}" stroke="#22c55e" stroke-opacity="${(.35 * f).toFixed(3)}"/>`
      : `<rect x="${x}" y="${y}" width="50" height="50" rx="8" fill="#fff" fill-opacity="${(.025 * f).toFixed(3)}" stroke="#fff" stroke-opacity="${(.07 * f).toFixed(3)}"/>`;
  }
  const mark = `<g transform="translate(${X} 72)"><rect width="56" height="56" rx="12" fill="#18181b" stroke="#fff" stroke-opacity=".16"/>${G.line('C', {x: 28, y: 39, size: 30, w: 800, fill: '#fff', anchor: 'middle'})}</g>`;
  const word = G.line('CompsData', {x: X + 74, y: 112, size: 32, w: 800, fill: '#fff', track: -.01});
  const foot = G.line('compsdata.org', {x: X, y: H - 64, size: 24, w: 600, fill: '#a1a1aa'});
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="#0d0d10"/>${tiles}
<rect y="${H - 6}" width="${W}" height="6" fill="#22c55e" fill-opacity=".85"/>
${mark}${word}${inner}${foot}${G.defs()}</svg>`;
}

const pill = (G, text, y, dot = '#22c55e') => {
  const w = G.width(text, 20, 600) + 56;
  return `<rect x="${X}" y="${y}" width="${w}" height="40" rx="8" fill="#fff" fill-opacity=".05" stroke="#fff" stroke-opacity=".16"/><circle cx="${X + 22}" cy="${y + 20}" r="5" fill="${dot}"/>${G.line(text, {x: X + 38, y: y + 27, size: 20, w: 600, fill: '#e4e4e7'})}`;
};

function title(G, text, top, maxLines, sizes) {
  for (const size of sizes) {
    const lines = wrap(G, text, size, 800, W - X * 2 - 40);
    if (lines.length <= maxLines) return {svg: lines.map((l, i) => G.line(l, {x: X, y: top + size * .92 + i * size * 1.12, size, w: 800, fill: '#fff', track: -.02})).join(''), h: lines.length * size * 1.12};
  }
  throw new Error('title too long: ' + text);
}

export function ogDefault() {
  const G = glyphs();
  const t = title(G, 'Every UK prize competition, and who runs it', 236, 2, [68]);
  const sub = wrap(G, 'Brands matched to Companies House records, with Trustpilot ratings and checks', 27, 600, 860).map((l, i) => G.line(l, {x: X, y: 236 + t.h + 52 + i * 38, size: 27, w: 600, fill: '#a1a1aa'})).join('');
  return frame(G, pill(G, 'UK prize competition directory', 168) + t.svg + sub);
}

export function ogGuide(p) {
  const G = glyphs();
  return frame(G, pill(G, 'Guide', 168) + title(G, p.title, 236, 4, [60, 54, 48]).svg);
}

const STAR = (x, y, r, fill) => { let d = ''; for (let i = 0; i < 10; i++) { const a = Math.PI / 5 * i - Math.PI / 2, rr = i % 2 ? r * .45 : r; d += (i ? 'L' : 'M') + (x + rr * Math.cos(a)).toFixed(1) + ' ' + (y + rr * Math.sin(a)).toFixed(1); } return `<path d="${d}Z" fill="${fill}"/>`; };

// brand page: name, company line and up to three stats. stats: [[label, value, star?]]
export function ogBrand({name, kicker, dot, sub, stats}) {
  const G = glyphs();
  let size = [76, 66, 58, 50, 44].find(z => G.width(name, z, 800, -.02) <= W - X * 2 - 20) || 40;
  let svg = pill(G, kicker, 168, dot) + G.line(name, {x: X, y: 296, size, w: 800, fill: '#fff', track: -.02});
  if (sub) { let t = sub; while (G.width(t, 26, 600) > 900 && t.length > 4) t = t.slice(0, -2).trimEnd() + '\u2026'; svg += G.line(t, {x: X, y: 348, size: 26, w: 600, fill: '#a1a1aa'}); }
  if (stats.length) {
    const cw = 240, y = sub ? 392 : 340, h = 104;
    svg += `<rect x="${X}" y="${y}" width="${cw * stats.length}" height="${h}" rx="14" fill="#18181b" fill-opacity=".92" stroke="#fff" stroke-opacity=".12"/>`;
    stats.forEach(([label, value, star], i) => {
      const x = X + i * cw;
      if (i) svg += `<rect x="${x}" y="${y + 1}" width="1" height="${h - 2}" fill="#fff" fill-opacity=".08"/>`;
      svg += G.line(label, {x: x + 26, y: y + 38, size: 19, w: 600, fill: '#a1a1aa'});
      const vx = star ? x + 26 + 36 : x + 26;
      if (star) svg += STAR(x + 26 + 15, y + 72, 15, '#fff');
      svg += G.line(value, {x: vx, y: y + 84, size: 40, w: 800, fill: '#fff', track: -.02});
    });
  }
  return frame(G, svg);
}

if (process.argv[1] && process.argv[1].endsWith('og.mjs')) {
  const out = '/tmp/og-svg'; fs.mkdirSync(out + '/guides', {recursive: true});
  fs.writeFileSync(out + '/default.svg', ogDefault());
  for (const p of POSTS) fs.writeFileSync(`${out}/guides/${p.slug}.svg`, ogGuide(p));
  const mono = monogram();
  fs.writeFileSync(out + '/logo.svg', mono.replace('viewBox="0 0 32 32"', 'viewBox="0 0 32 32" width="512" height="512"'));
  fs.writeFileSync(out + '/apple-touch-icon.svg', mono.replace('viewBox="0 0 32 32"', 'viewBox="0 0 32 32" width="180" height="180"').replace('rx="7"', 'rx="0"'));
  console.log('wrote', fs.readdirSync(out + '/guides').length + 3, 'svgs');
}
