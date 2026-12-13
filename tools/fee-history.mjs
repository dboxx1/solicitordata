// Keeps a change log of every firm's published fees: data/fee-history.json
// {companyNumber: {feeKey: [[date, lo, hi], ...]}}. An entry is added only when a fee first appears, changes,
// or disappears (then lo and hi are null), so the file stays small and every change is dated by the crawl that saw it.
// Run after each fees crawl merge: node tools/fee-history.mjs
import fs from 'node:fs';

const FEES = 'data/fees.json', OUT = 'data/fee-history.json';
const fees = JSON.parse(fs.readFileSync(FEES, 'utf8'));
const hist = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
let added = 0, gone = 0;
for (const [n, f] of Object.entries(fees)) {
  if (!f || f.err || !f.at) continue;
  const p = f.p || {}, h = hist[n] || {};
  for (const [k, x] of Object.entries(p)) {
    const lo = Math.round(x.lo), hi = Math.round(x.hi ?? x.lo), arr = h[k] || (h[k] = []), last = arr[arr.length - 1];
    if (!last || last[1] !== lo || last[2] !== hi) { if (!last || f.at >= last[0]) { arr.push([f.at, lo, hi]); added++; } }
  }
  // a fee the firm no longer publishes (only when its site was read successfully this time)
  for (const [k, arr] of Object.entries(h)) {
    const last = arr[arr.length - 1];
    if (!p[k] && last && last[1] != null && f.at > last[0] && (f.pages || []).length) { arr.push([f.at, null, null]); gone++; }
  }
  if (Object.keys(h).length) hist[n] = h;
}
fs.writeFileSync(OUT, JSON.stringify(hist) + '\n');
console.log(`fee history: ${Object.keys(hist).length} firms, ${added} new or changed fees, ${gone} withdrawn`);
