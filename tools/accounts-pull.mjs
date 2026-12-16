// Reads the law firms' accounts from the free Companies House accounts bulk data (iXBRL files, no API key).
// For each firm and each balance sheet date it keeps: average employees, net assets, turnover, profit, cash, current assets,
// debtors (fees owed and work in progress), net current assets, fixed assets, where filed.
// Paper and PDF accounts aren't in the bulk data, so some firms (often LLPs and larger firms) won't have figures.
//
//   node tools/accounts-pull.mjs --daily                 process daily and monthly files not read yet (nightly job)
//   node tools/accounts-pull.mjs --list-months 12        print the newest monthly archives as JSON (for the backfill matrix)
//   node tools/accounts-pull.mjs --month <file> --out d  process one monthly archive into d/<file>.json
//   node tools/accounts-pull.mjs --merge d               merge every d/**/*.json into data/accounts.json
//   node tools/accounts-pull.mjs --local f.zip           process a local zip (testing)

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const BASE = 'https://download.companieshouse.gov.uk/';
const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const OUT = 'data', FILE = path.join(OUT, 'accounts.json'), SRC_FILE = path.join(OUT, 'source.json');
const log = (...a) => console.error(new Date().toISOString().slice(11, 19), ...a);
const firms = JSON.parse(fs.readFileSync(path.join(OUT, 'firms.json'), 'utf8'));
const WANT = new Set(firms.map(f => f.n));

// ---------- iXBRL ----------
const TAG = {
  AverageNumberEmployeesDuringPeriod:'emp', AverageNumberOfEmployees:'emp', EmployeesTotal:'emp',
  NetAssetsLiabilities:'net', NetAssetsLiabilitiesIncludingPensionAssetLiability:'net', TotalNetAssetsLiabilities:'net', NetAssetsAttributableToMembers:'net',
  Equity:'eq', ShareholderFunds:'eq', TotalEquity:'eq',
  TurnoverRevenue:'turn', TurnoverGrossOperatingRevenue:'turn', Turnover:'turn', Revenue:'turn',
  ProfitLoss:'profit', ProfitLossForPeriod:'profit', ProfitLossOnOrdinaryActivitiesAfterTax:'profit', ProfitLossForFinancialYearAvailableForDiscretionaryDivisionAmongMembers:'profit',
  CashBankOnHand:'cash', CashBankInHand:'cash', CashCashEquivalents:'cash',
  CurrentAssets:'ca', Debtors:'debt', FixedAssets:'fa', PropertyPlantEquipment:'ppe',
  NetCurrentAssetsLiabilities:'nca', TotalAssetsLessCurrentLiabilities:'talcl',
  GrossProfitLoss:'gross', OperatingProfitLoss:'op', ProfitLossOnOrdinaryActivitiesBeforeTax:'pbt',
  StaffCostsEmployeeBenefitsExpense:'staff', StaffCosts:'staff', DirectorRemuneration:'dirpay', DirectorsEmoluments:'dirpay',
  CreditorsDueWithinOneYear:'cr1', CreditorsDueAfterOneYear:'cr2', ProfitLossAccountReserve:'ret', RetainedEarningsAccumulatedLosses:'ret',
};
// figures FRS 102 accounts tag as one line of a breakdown: name|dimension|member (one dimension only, so never a group's)
const DTAG = {
  'Creditors|MaturitiesOrExpirationPeriodsDimension|WithinOneYear':'cr1', 'Creditors|MaturitiesOrExpirationPeriodsDimension|AfterOneYear':'cr2',
  'Equity|EquityClassesOfReservesDimension|RetainedEarningsAccumulatedLosses':'ret',
};
const attr = (s, k) => (s.match(new RegExp('\\b' + k + '\\s*=\\s*"([^"]*)"', 'i')) || [])[1];
export function parseIx(html) {
  const ctx = {}, dctx = {};
  for (const m of html.matchAll(/<(?:[\w-]+:)?context\b[^>]*\bid\s*=\s*"([^"]+)"[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?context>/gi)) {
    const end = (m[2].match(/<(?:[\w-]+:)?(?:instant|endDate)>\s*(\d{4}-\d{2}-\d{2})/i) || [])[1];
    if (!end || /typedMember/i.test(m[2])) continue;
    // a breakdown (by class of share, member, group or company...) is not the total: only a few known lines are kept
    const dims = [...m[2].matchAll(/<(?:[\w-]+:)?explicitMember\b[^>]*\bdimension\s*=\s*"([^"]+)"[^>]*>\s*([^<\s]+)\s*</gi)];
    if (dims.length === 1) dctx[m[1]] = [end, dims[0][1].split(':').pop() + '|' + dims[0][2].split(':').pop()];
    else if (!dims.length) ctx[m[1]] = end;
  }
  const out = {};
  for (const m of html.matchAll(/<ix:nonFraction\b([^>]*)>([\s\S]*?)<\/ix:nonFraction>/gi)) {
    const name = (attr(m[1], 'name') || '').split(':').pop(), cref = attr(m[1], 'contextRef');
    let key = TAG[name], end = ctx[cref];
    if (!end && dctx[cref]) { key = DTAG[name + '|' + dctx[cref][1]]; end = dctx[cref][0]; }
    if (!key || !end) continue;
    const text = m[2].replace(/<[^>]+>/g, '').replace(/&nbsp;|\s/g, '');
    const fmt = attr(m[1], 'format') || '';
    let v = /zero|fixed-zero/i.test(fmt) || /^[-–—]*$/.test(text) ? 0 : parseFloat(text.replace(/[,£$]/g, '').replace(/^\((.*)\)$/, '$1'));
    if (!isFinite(v)) continue;
    // a headcount is never scaled: some accounts software marks it scale="-2" (as if pence), which would turn 428 staff into 4
    if (key !== 'emp') v *= Math.pow(10, +(attr(m[1], 'scale') || 0));
    if (attr(m[1], 'sign') === '-') v = -v;
    if (key === 'emp') v = Math.abs(v); // nor is it ever negative
    const row = (out[end] ||= {});
    if (row[key] === undefined) row[key] = Math.round(v);
  }
  for (const r of Object.values(out)) { if (r.net === undefined && r.eq !== undefined) r.net = r.eq; delete r.eq; if (r.fa === undefined && r.ppe !== undefined) r.fa = r.ppe; delete r.ppe; }
  for (const [d, r] of Object.entries(out)) if (!Object.keys(r).length) delete out[d];
  return out;
}

// ---------- zips ----------
const NAME = /([A-Z0-9]{8})_(\d{8})\.(?:x?html?|xml)$/i;
function processZip(zip) {
  const list = execFileSync('unzip', ['-Z1', zip], {maxBuffer: 1 << 30}).toString().split('\n').filter(Boolean);
  const mine = list.filter(f => { const m = f.match(NAME); return m && WANT.has(m[1].toUpperCase()); });
  log(path.basename(zip) + ':', list.length, 'accounts,', mine.length, 'from law firms');
  const res = {}, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'acc-'));
  for (let i = 0; i < mine.length; i += 300) {
    const chunk = mine.slice(i, i + 300);
    try { execFileSync('unzip', ['-o', '-qq', zip, ...chunk, '-d', tmp], {stdio: ['ignore', 'ignore', 'inherit']}); } catch { /* a bad entry shouldn't stop the rest */ }
    for (const f of chunk) {
      const p = path.join(tmp, f); if (!fs.existsSync(p)) continue;
      const n = f.match(NAME)[1].toUpperCase();
      try { const got = parseIx(fs.readFileSync(p, 'utf8')); for (const [d, r] of Object.entries(got)) (res[n] ||= {})[d] = {...((res[n] || {})[d] || {}), ...r}; } catch { /* unreadable file */ }
      fs.rmSync(p, {force: true});
    }
  }
  fs.rmSync(tmp, {recursive: true, force: true});
  log(path.basename(zip) + ':', Object.keys(res).length, 'firms with figures');
  return res;
}
async function links(page, re) {
  const res = await fetch(BASE + page);
  if (!res.ok) throw new Error(`${page}: HTTP ${res.status}`);
  const html = await res.text();
  return [...new Set([...html.matchAll(re)].map(m => m[1]))];
}
function download(href) {
  const dest = path.join(os.tmpdir(), path.basename(href));
  log('downloading', href);
  execFileSync('curl', ['-fsSL', '--retry', '4', '--retry-delay', '20', '-o', dest, new URL(href, BASE).href], {stdio: 'inherit'});
  log('downloaded', (fs.statSync(dest).size / 1e6).toFixed(0) + ' MB');
  return dest;
}
// newer filings win for the same balance sheet date
function merge(into, add) { for (const [n, byDate] of Object.entries(add)) for (const [d, r] of Object.entries(byDate)) (into[n] ||= {})[d] = {...((into[n] || {})[d] || {}), ...r}; return into; }
const write = map => { const keys = Object.keys(map).sort(); fs.writeFileSync(FILE, '{\n' + keys.map(k => JSON.stringify(k) + ':' + JSON.stringify(Object.fromEntries(Object.entries(map[k]).sort()))).join(',\n') + '\n}\n'); log('wrote', keys.length, 'firms to', FILE); };
const load = () => fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {};
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const monthKey = f => { const m = f.match(/([A-Za-z]+)(\d{4})\.zip$/); return m ? +m[2] * 12 + MONTHS.indexOf(m[1]) : 0; };

if (opt('--local')) {
  console.log(JSON.stringify(processZip(opt('--local')), null, 1));
} else if (opt('--list-months')) {
  const all = await links('en_monthlyaccountsdata.html', /href="([^"]*Accounts_Monthly_Data-[A-Za-z]+\d{4}\.zip)"/gi);
  console.log(JSON.stringify(all.sort((a, b) => monthKey(b) - monthKey(a)).slice(0, +opt('--list-months'))));
} else if (opt('--month')) {
  const dir = opt('--out') || 'part'; fs.mkdirSync(dir, {recursive: true});
  const zip = download(opt('--month'));
  fs.writeFileSync(path.join(dir, path.basename(zip).replace(/\.zip$/, '.json')), JSON.stringify(processZip(zip)));
  fs.rmSync(zip, {force: true});
} else if (opt('--merge')) {
  const map = load(); let parts = 0;
  for (const f of fs.readdirSync(opt('--merge'), {recursive: true})) if (String(f).endsWith('.json')) { merge(map, JSON.parse(fs.readFileSync(path.join(opt('--merge'), String(f)), 'utf8'))); parts++; }
  log('merged', parts, 'parts'); write(map);
  const src = JSON.parse(fs.readFileSync(SRC_FILE, 'utf8')); src.accountsBackfill = new Date().toISOString(); src.firmsWithAccounts = Object.keys(map).length;
  fs.writeFileSync(SRC_FILE, JSON.stringify(src, null, 2) + '\n');
} else if (args.includes('--daily')) {
  // Companies House keeps about a week of daily files, and each monthly file for only a few days early in
  // the next month, so the nightly run takes whatever is listed and hasn't been read yet.
  const src = JSON.parse(fs.readFileSync(SRC_FILE, 'utf8'));
  const seen = new Set(src.accountsFiles || []);
  const daily = await links('en_accountsdata.html', /href="([^"]*Accounts_Bulk_Data-\d{4}-\d{2}-\d{2}\.zip)"/gi).catch(() => []);
  const monthly = await links('en_monthlyaccountsdata.html', /href="([^"]*Accounts_Monthly_Data-[A-Za-z]+\d{4}\.zip)"/gi).catch(() => []);
  const todo = [...monthly, ...daily].filter(f => !seen.has(path.basename(f)));
  log(daily.length, 'daily and', monthly.length, 'monthly files listed,', todo.length, 'not read yet');
  const map = load();
  for (const f of todo) {
    try { const zip = download(f); merge(map, processZip(zip)); fs.rmSync(zip, {force: true}); seen.add(path.basename(f)); }
    catch (e) { log('skipped', f, String(e).slice(0, 120)); }
  }
  if (todo.length) { write(map); src.accountsFiles = [...seen].sort().slice(-400); src.firmsWithAccounts = Object.keys(map).length; fs.writeFileSync(SRC_FILE, JSON.stringify(src, null, 2) + '\n'); }
}
