// Builds the SolicitorData Score, town/UK ranks and market benchmarks for every firm.
// Input: assets/firms.json rows
//   [slug, name, number, town, nation, incorporated, checks, status, accounts rank, type,
//    postcode, search text, icon, practice areas, employees, website, publishes prices, region]
// Output: assets/bench.json, and the same object for the static build.
import fs from 'node:fs';

export let ASOF = '2026-12-12';
export const REGIONS = ['London', 'South East', 'East of England', 'South West', 'West Midlands', 'East Midlands',
  'Yorkshire and the Humber', 'North West', 'North East', 'Wales', 'Scotland', 'Northern Ireland'];

let T = Date.parse(ASOF + 'T12:00:00Z');
export const years = inc => inc ? Math.max(0, (T - Date.parse(inc + 'T12:00:00Z')) / 31557600000) : 0;

// The score: how complete and up to date a firm's public record is. Not a rating of legal quality.
export const W = {reg: 45, age: 25, web: 15, fee: 15};
export function scoreParts(checks, yrs, web, fee) {
  // each part is rounded, so the parts always add up to the score shown
  const reg = Math.round(W.reg * (checks || 0) / 6), age = Math.round(W.age * Math.min(yrs, 20) / 20);
  return {reg, age, web: web ? W.web : 0, fee: fee ? W.fee : 0};
}
export const scoreOf = p => Math.round(p.reg + p.age + p.web + p.fee);
export const band = s => s >= 85 ? 'Excellent' : s >= 70 ? 'Good' : s >= 50 ? 'Fair' : 'Low';

const med = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pct = (n, d) => d ? Math.round(1000 * n / d) / 10 : 0;

export function build(rows, asof) {
  if (asof) { ASOF = asof; T = Date.parse(ASOF + 'T12:00:00Z'); }
  const F = rows.map(r => {
    const y = years(r[5]);
    const parts = scoreParts(r[6], y, !!r[15], !!r[16]);
    const emp = r[14] === '' || r[14] == null ? null : +r[14];
    return {r, n: r[2], town: r[3] || '', rg: r[17], y, emp, s: scoreOf(parts), parts};
  });
  const order = (a, b) => b.s - a.s || b.y - a.y || (b.emp || 0) - (a.emp || 0) || a.r[1].localeCompare(b.r[1]);
  // UK rank
  [...F].sort(order).forEach((f, i) => { f.uk = i + 1; });
  // groups
  const byTown = new Map(), byRg = new Map();
  for (const f of F) {
    if (!byTown.has(f.town)) byTown.set(f.town, []); byTown.get(f.town).push(f);
    if (!byRg.has(f.rg)) byRg.set(f.rg, []); byRg.get(f.rg).push(f);
  }
  for (const g of byTown.values()) g.sort(order).forEach((f, i) => { f.tr = i + 1; });
  const stats = g => {
    const emp = g.map(f => f.emp).filter(v => v != null && v > 0);
    return {
      n: g.length,
      s: med(g.map(f => f.s)),
      y: Math.round(10 * med(g.map(f => f.y))) / 10,
      p6: pct(g.filter(f => f.r[6] === 6).length, g.length),
      pw: pct(g.filter(f => f.r[15]).length, g.length),
      pf: pct(g.filter(f => f.r[16]).length, g.length),
      pb: pct(g.filter(f => f.r[8] >= 4).length, g.length),
    };
  };
  // percentiles: share of the group with a strictly lower value
  const pctl = (g, key) => {
    const v = g.map(key).sort((a, b) => a - b);
    return x => { let lo = 0, hi = v.length; while (lo < hi) { const m = (lo + hi) >> 1; if (v[m] < x) lo = m + 1; else hi = m; } return Math.round(100 * lo / v.length); };
  };
  const ukY = pctl(F, f => f.y), ukS = pctl(F, f => f.s);
  const townY = new Map([...byTown].map(([t, g]) => [t, pctl(g, f => f.y)]));
  const townS = new Map([...byTown].map(([t, g]) => [t, pctl(g, f => f.s)]));
  const out = {asof: ASOF, w: W, uk: stats(F), rg: {}, tw: {}, f: {}};
  for (const [k, g] of byRg) out.rg[k] = stats(g);
  for (const [k, g] of byTown) if (k) out.tw[k] = stats(g);
  for (const f of F) {
    // [score, town rank, UK rank, years pct UK, years pct town, score pct UK, score pct town]
    out.f[f.n] = [f.s, f.tr, f.uk, ukY(f.y), townY.get(f.town)(f.y), ukS(f.s), townS.get(f.town)(f.s)];
  }
  out.ukN = F.length;
  return {bench: out, F};
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const {bench} = build(rows);
  fs.writeFileSync(process.argv[3], JSON.stringify(bench));
  console.log('firms', Object.keys(bench.f).length, 'towns', Object.keys(bench.tw).length, 'uk', bench.uk, 'bytes', fs.statSync(process.argv[3]).size);
}
