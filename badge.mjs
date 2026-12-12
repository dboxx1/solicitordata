// SolicitorData badges: a horizontal bar and a round seal, as standalone SVG.
// Text is drawn from Inter glyph outlines (src/badge-font.json), so the badge looks
// the same on any site whatever fonts the visitor has.
import fs from 'node:fs';

const FONT = JSON.parse(fs.readFileSync(new URL('./src/badge-font.json', import.meta.url), 'utf8'));
const n2 = v => Math.round(v * 100) / 100;
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

const GREEN = '#0b9a2c', GREY = '#52525b';
const INK = '#18181b', MUTE = '#71717a', FAINT = '#a1a1aa', LINE = '#e4e4e7';

// one SVG's worth of glyphs: each glyph is defined once and reused
export function glyphs() {
  const used = new Map();
  const ref = (w, c) => { const k = `${w}-${c.codePointAt(0)}`; if (!used.has(k)) used.set(k, FONT[w].g[c][1]); return `#g${k}`; };
  const adv = (w, s, i, track) => { const f = FONT[w], c = s[i], g = f.g[c] || f.g['?']; return g[0] + (f.kern[c + (s[i + 1] || '')] || 0) + (i < s.length - 1 ? track * 100 : 0); };
  const width = (s, size, w = 600, track = 0) => [...s].reduce((t, _, i) => t + adv(w, s, i, track), 0) * size / 100;
  // a straight line of text; anchor start | middle | end
  const line = (s, {x, y, size, w = 600, fill, track = 0, anchor = 'start', op}) => {
    const total = width(s, size, w, track), x0 = anchor === 'end' ? x - total : anchor === 'middle' ? x - total / 2 : x;
    let pen = 0, out = '';
    for (let i = 0; i < s.length; i++) { if (s[i] !== ' ') out += `<use xlink:href="${ref(w, s[i])}" x="${n2(pen)}"/>`; pen += adv(w, s, i, track); }
    return `<g transform="translate(${n2(x0)} ${n2(y)}) scale(${size / 100})" fill="${fill}"${op ? ` opacity="${op}"` : ''}>${out}</g>`;
  };
  // text on a circle: top reads clockwise with letters pointing out; bottom reads left to right, upright
  const arc = (s, {cx, cy, r, size, w = 800, fill, track = 0, bottom = false}) => {
    const k = size / 100, total = width(s, size, w, track);
    let pen = -total / 2, out = '';
    for (let i = 0; i < s.length; i++) {
      const a = adv(w, s, i, track) * k, g = FONT[w].g[s[i]][0] * k, th = (pen + g / 2) / r;
      if (s[i] !== ' ') {
        const x = cx + r * Math.sin(th), y = bottom ? cy + r * Math.cos(th) : cy - r * Math.cos(th), rot = (bottom ? -th : th) * 180 / Math.PI;
        out += `<use xlink:href="${ref(w, s[i])}" transform="translate(${n2(x)} ${n2(y)}) rotate(${n2(rot)}) translate(${n2(-g / 2)} 0) scale(${k})"/>`;
      }
      pen += a;
    }
    return `<g fill="${fill}">${out}</g>`;
  };
  const defs = () => `<defs>${[...used].map(([k, d]) => `<path id="g${k}" d="${d}"/>`).join('')}</defs>`;
  return {line, arc, width, defs};
}

// rosette edge: smooth scallops around a circle
function scallops(cx, cy, rIn, rOut, n) {
  const pt = (a, r) => `${n2(cx + r * Math.sin(a))} ${n2(cy - r * Math.cos(a))}`, st = 2 * Math.PI / n;
  let d = `M${pt(0, rIn)}`;
  for (let i = 0; i < n; i++) d += `Q${pt((i + .5) * st, rOut)} ${pt((i + 1) * st, rIn)}`;
  return d + 'Z';
}

const TICK = (cx, cy, s, stroke) => `<path d="M${n2(cx - 6.5 * s)} ${n2(cy + .3 * s)}l${n2(4.4 * s)} ${n2(4.4 * s)} ${n2(8.6 * s)}-${n2(9.2 * s)}" fill="none" stroke="${stroke}" stroke-width="${n2(2.9 * s)}" stroke-linecap="round" stroke-linejoin="round"/>`;
const head = (w, h, label) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title>`;
export const label = (brand, sc, min) => sc >= min ? `Checked by SolicitorData: ${brand} passed ${sc} of 6 checks` : `See the SolicitorData checks for ${brand}`;

export const BAR = {w: 272, h: 72}, SEAL = {w: 128, h: 128};

export function badgeBar({brand, sc, min, month}) {
  const ok = sc >= min, G = glyphs(), col = ok ? GREEN : GREY, X = 76, R = 258;
  let s = `<rect x=".5" y=".5" width="${BAR.w - 1}" height="${BAR.h - 1}" rx="10" fill="#fff" stroke="${LINE}"/>`;
  s += `<path d="${scallops(38, 36, 24.5, 30.5, 16)}" fill="${col}"/><circle cx="38" cy="36" r="19.5" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1"/>`;
  s += ok ? TICK(38, 35.5, 1.25, '#fff') : `<path d="M31 36h13m-5-5 5 5-5 5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += G.line('CHECKED BY', {x: X, y: 22, size: 8.5, w: 800, fill: MUTE, track: .12});
  s += G.line(month.toUpperCase(), {x: R, y: 22, size: 8.5, w: 600, fill: FAINT, track: .06, anchor: 'end'});
  s += G.line('SolicitorData', {x: X - .5, y: 41.5, size: 17.5, w: 800, fill: INK, track: -.01});
  if (ok) {
    for (let i = 0; i < 6; i++) s += `<rect x="${X + i * 19}" y="50" width="16" height="6" rx="3" fill="${i < sc ? GREEN : LINE}"/>`;
    s += G.line(`${sc}/6 passed`, {x: X + 6 * 19 + 5, y: 57, size: 10, w: 600, fill: '#3f3f46'});
  } else s += G.line('See the checks', {x: X, y: 58, size: 10.5, w: 600, fill: '#3f3f46'});
  return head(BAR.w, BAR.h, label(brand, sc, min)) + G.defs() + s + '</svg>';
}

export function badgeSeal({brand, sc, min, month}) {
  const ok = sc >= min, G = glyphs(), col = ok ? GREEN : GREY, c = 64;
  let s = `<path d="${scallops(c, c, 58, 66.6, 22)}" fill="${col}"/>`;
  s += `<circle cx="${c}" cy="${c}" r="55" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1"/><circle cx="${c}" cy="${c}" r="52" fill="#fff"/>`;
  s += G.arc('CHECKED BY SOLICITORDATA', {cx: c, cy: c, r: 42.8, size: 8, w: 800, fill: col, track: .08});
  s += G.arc(month.toUpperCase(), {cx: c, cy: c, r: 49.4, size: 8.4, w: 800, fill: col, track: .14, bottom: true});
  for (const a of [-1, 1]) s += `<circle cx="${n2(c + 46 * Math.sin(a * 2.3))}" cy="${n2(c - 46 * Math.cos(a * 2.3))}" r="1.7" fill="${col}"/>`;
  s += `<circle cx="${c}" cy="${c}" r="38.5" fill="${col}"/>`;
  if (ok) {
    s += G.line(`${sc}/6`, {x: c, y: c + 5, size: 28, w: 800, fill: '#fff', anchor: 'middle', track: -.02});
    s += G.line('PASSED', {x: c, y: c + 18, size: 7.6, w: 800, fill: '#fff', anchor: 'middle', track: .18, op: .92});
  } else {
    s += G.line('SEE THE', {x: c, y: c - 1, size: 10, w: 800, fill: '#fff', anchor: 'middle', track: .08});
    s += G.line('CHECKS', {x: c, y: c + 12, size: 10, w: 800, fill: '#fff', anchor: 'middle', track: .08});
  }
  return head(SEAL.w, SEAL.h, label(brand, sc, min)) + G.defs() + s + '</svg>';
}

// site icon: a plain "C" in Inter, centred on a dark rounded square
export function monogram() {
  const d = FONT[800].g['C'][1], nums = d.match(/-?\d*\.?\d+/g).map(Number), xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2);
  const k = .21, w = (Math.max(...xs) - Math.min(...xs)) * k, h = (Math.max(...ys) - Math.min(...ys)) * k;
  const tx = (32 - w) / 2 - Math.min(...xs) * k, ty = (32 - h) / 2 - Math.min(...ys) * k;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${INK}"/><path transform="translate(${n2(tx)} ${n2(ty)}) scale(${k})" fill="#fff" d="${d}"/></svg>`;
}
