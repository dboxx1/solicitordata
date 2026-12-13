// Official pay for legal occupations: the ONS Annual Survey of Hours and Earnings (ASHE), Table 15
// (region by four-digit occupation). Reads gross annual pay for full-time employees in legal occupations
// (solicitors and lawyers, barristers and judges, legal professionals n.e.c., legal associate professionals,
// legal secretaries) for each UK region, and stores medians and percentiles in data/ashe.json.
// Runs in GitHub Actions (needs network, `unzip` and the xlsx package): node tools/ashe-pull.mjs [--debug]
import fs from 'node:fs';
import path from 'node:path';
import {execSync} from 'node:child_process';
import XLSX from 'xlsx';

const OUT = 'data/ashe.json', DEBUG = process.argv.includes('--debug');
const UA = 'SolicitorDataBot/1.0 (+https://solicitordata.com/about/)';
const DS = {15:'regionbyoccupation4digitsoc2010ashetable15', 14:'occupation4digitsoc2010ashetable14'};
const base = (y, e, t = 15) => `https://www.ons.gov.uk/file?uri=/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/${DS[t]}/${y}${e}/ashetable${t}${y}${e}.zip`;
const LEGAL = /solicitor|barrister|legal|judge|lawyer/i;
const REGIONS = ['North East', 'North West', 'Yorkshire and The Humber', 'East Midlands', 'West Midlands', 'East', 'London', 'South East', 'South West', 'Wales', 'Scotland', 'Northern Ireland', 'United Kingdom', 'England'];
const regionOf = s => { const t = String(s || '').trim().replace(/^Yorkshire and the Humber$/i, 'Yorkshire and The Humber'); return REGIONS.find(r => t.toLowerCase() === r.toLowerCase() || t.toLowerCase() === (r + ' of England').toLowerCase()) || (/^east of england$/i.test(t) ? 'East' : null); };
const num = v => { if (v == null) return null; const s = String(v).replace(/[,£\s]/g, ''); return /^-?\d+(\.\d+)?$/.test(s) ? +s : null; };

const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {years:{}};
const now = new Date().getUTCFullYear(), years = [];
for (let y = now; y >= now - 6; y--) years.push(y);

async function download(y, e, file, t = 15) {
  const r = await fetch(base(y, e, t), {headers:{'user-agent':UA}, redirect:'follow', signal:AbortSignal.timeout(300000)});
  if (!r.ok) return false;
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length < 1e5 || b[0] !== 0x50) return false; // not a zip
  fs.writeFileSync(file, b); return true;
}
function parse(dir, t = 15) {
  const files = fs.readdirSync(dir, {recursive:true}).map(String).filter(f => /\.xlsx?$/i.test(f));
  if (DEBUG) console.log('files:', files.length);
  // annual gross pay table (15.7a)
  const re7 = new RegExp(`${t}(\\s*\\(4\\))?\\s*\\.7a`, 'i'), f = files.find(x => /\(4\)/.test(x) && re7.test(x) && !/CV/.test(x)) || files.find(x => re7.test(x) && !/CV/.test(x));
  if (!f) return null;
  const wb = XLSX.readFile(path.join(dir, f));
  const sheet = wb.SheetNames.find(s => /full.?time/i.test(s) && !/male|female/i.test(s)) || wb.SheetNames.find(s => /^all$/i.test(s)) || wb.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheet], {header:1, raw:true, defval:null});
  const hi = rows.findIndex(r => r.some(c => /^median$/i.test(String(c || '').trim())));
  if (hi < 0) return null;
  const H = rows[hi].map(c => String(c || '').trim().toLowerCase());
  const col = re => H.findIndex(h => re.test(h));
  const C = {desc:0, code:col(/^code$/), jobs:col(/number of jobs/), med:col(/^median$/), mean:col(/^mean$/), p10:col(/^10$/), p25:col(/^25$/), p75:col(/^75$/), p90:col(/^90$/)};
  if (DEBUG) { console.log('file:', f, 'sheet:', sheet, 'sheets:', JSON.stringify(wb.SheetNames)); rows.slice(0, hi + 1).forEach((r, i) => console.log('H' + i, JSON.stringify(r))); rows.slice(hi + 1).filter(r => LEGAL.test(JSON.stringify(r)) || /north east|london/i.test(JSON.stringify(r).slice(0, 40))).slice(0, 30).forEach(r => console.log('R', JSON.stringify(r))); }
  let region = t === 14 ? 'United Kingdom' : null; const out = [];
  for (const r of rows.slice(hi + 1)) {
    const d = String(r[0] || '').trim(); if (!d) continue;
    // region rows: either a region on its own, or "Region, Occupation" in one cell
    const rg = regionOf(d); if (rg) { region = rg; continue; }
    const m = d.match(/^(.+?),\s*(.+)$/), rg2 = m && regionOf(m[1]);
    const occ = rg2 ? m[2] : d, reg = rg2 || region;
    if (!reg || !LEGAL.test(occ)) continue;
    const code = C.code >= 0 ? String(r[C.code] || '').replace(/\D/g, '').slice(-4) : '';
    const rec = {region:reg, occ:occ.replace(/\s+/g, ' '), code, jobs:C.jobs >= 0 ? num(r[C.jobs]) : null, med:num(r[C.med]), mean:C.mean >= 0 ? num(r[C.mean]) : null, p10:C.p10 >= 0 ? num(r[C.p10]) : null, p25:C.p25 >= 0 ? num(r[C.p25]) : null, p75:C.p75 >= 0 ? num(r[C.p75]) : null, p90:C.p90 >= 0 ? num(r[C.p90]) : null};
    if (rec.med != null || rec.mean != null) out.push(rec);
  }
  return {file:f, sheet, rows:out};
}

const res = {years:{...old.years}, source:'ONS Annual Survey of Hours and Earnings, Table 15 (region by occupation, four-digit SOC): gross annual pay, full-time employees', url:'https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/regionbyoccupation4digitsoc2010ashetable15'};
const tmp = fs.mkdtempSync('/tmp/ashe-');
for (const y of years) {
  if (res.years[y] && res.years[y].edition === 'revised') continue; // revised editions don't change
  for (const e of ['revised', 'provisional']) {
    if (res.years[y] && res.years[y].edition === e) break; // already have this edition
    const zip = path.join(tmp, `${y}${e}.zip`), dir = path.join(tmp, `${y}${e}`);
    let ok = false; try { ok = await download(y, e, zip); } catch (err) { console.log(y, e, 'download failed', String(err).slice(0, 80)); }
    if (!ok) { console.log(y, e, 'not available'); continue; }
    fs.mkdirSync(dir, {recursive:true}); execSync(`unzip -qq -o "${zip}" -d "${dir}"`);
    const p = parse(dir);
    console.log(y, e, p ? `${p.rows.length} legal rows from ${p.file} (${p.sheet})` : 'could not read the annual pay table');
    if (p && p.rows.length) {
      // UK totals: Table 14, same year and edition
      const z14 = path.join(tmp, `${y}${e}-14.zip`), d14 = path.join(tmp, `${y}${e}-14`);
      let uk = [];
      try { if (await download(y, e, z14, 14)) { fs.mkdirSync(d14, {recursive:true}); execSync(`unzip -qq -o "${z14}" -d "${d14}"`); const q = parse(d14, 14); uk = q ? q.rows.filter(r => r.region === 'United Kingdom') : []; console.log(y, e, 'UK rows:', uk.length); } } catch (err) { console.log(y, e, 'table 14 failed', String(err).slice(0, 80)); }
      res.years[y] = {edition:e, file:p.file, rows:[...p.rows.filter(r => r.region !== 'United Kingdom'), ...uk]};
    }
    break;
  }
}
res.pulled = new Date().toISOString();
fs.writeFileSync(OUT, JSON.stringify(res, null, 1) + '\n');
console.log('years:', Object.keys(res.years).join(', '));
