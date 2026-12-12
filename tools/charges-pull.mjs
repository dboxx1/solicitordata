// Reads each law firm's register of charges (secured borrowing) from the Companies House public API.
// Needs a free API key from https://developer.company-information.service.gov.uk/ in CH_API_KEY; without one it does nothing.
//
// Kept for each charge: date created, date satisfied, status, the kind of charge and who holds it.
// Holders are kept only when they're organisations (banks, lenders, landlords' companies). A charge held by
// a private individual is kept with no name, so no one's personal details are stored.
//
// Only firms whose charge count has changed since the last read (or that haven't been read) are fetched,
// plus a rolling slice of the rest so every firm is re-read every few months.
// Pension-scheme trustees and other named people are not named.
//
//   CH_API_KEY=... node tools/charges-pull.mjs            fetch what's due
//   CH_API_KEY=... node tools/charges-pull.mjs --max 50   fetch at most 50 firms (testing)

import fs from 'node:fs';
import path from 'node:path';

const KEY = process.env.CH_API_KEY;
if (!KEY) { console.error('charges: no CH_API_KEY, skipping'); process.exit(0); }
const args = process.argv.slice(2);
const MAX = +(args[args.indexOf('--max') + 1] || 0) || Infinity;
const OUT = 'data', FILE = path.join(OUT, 'charges.json');
const log = (...a) => console.error(new Date().toISOString().slice(11, 19), ...a);
const TODAY = new Date().toISOString().slice(0, 10);

const firms = JSON.parse(fs.readFileSync(path.join(OUT, 'firms.json'), 'utf8'));
const have = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {};

// organisations only: a holder without one of these words is treated as a private person and not named
const ORG = /\b(bank|banking|plc|p\.l\.c|limited|ltd|llp|l\.l\.p|lp|finance|financial|capital|funding|lending|lender|credit|council|building society|society|group|holdings?|partners|securities|leasing|investments?|fund|corporation|company|co\b|n\.?a\.?|ag|s\.?a\.?|gmbh|inc|b\.?v\.?|association|authority|university|college|church|hmrc|commissioners|secretary of state|lloyds|barclays|natwest|hsbc|santander|investec|allica|nucleus|coutts|handelsbanken|oaknorth|shawbrook|aldermore|cynergy|metro|tsb|clydesdale|yorkshire|virgin|close brothers|ultimate|iwoca|funding circle|svb|rbs|royal bank|ulster|danske|aib|bank of ireland|bank of scotland)\b/i;
// administrators, receivers, liquidators and executors are named people acting in a role: not named either
const ROLE = /\b(administrators?|receivers?|liquidators?|executors?|personal representatives?)\b/i;
const holder = s => { const n = String(s || '').replace(/\s+/g, ' ').trim(); return n && ORG.test(n) && !ROLE.test(n) ? n : null; };
// kind of charge, from the particulars and the classification
function kindOf(c) {
  const t = `${c.classification?.description || ''} ${c.particulars?.description || ''} ${c.secured_details?.description || ''}`.toLowerCase();
  if (/rent deposit|deposit deed|rent security/.test(t)) return 'rent';
  if (c.particulars?.floating_charge_covers_all || /debenture|all assets|all monies|floating charge/.test(t)) return 'deb';
  if (/legal charge|legal mortgage|mortgage|freehold|leasehold|property|land|title number/.test(t)) return 'prop';
  if (/book debts|receivables|invoice|work in progress|wip/.test(t)) return 'debts';
  if (/cash|account|deposit/.test(t)) return 'cash';
  return 'other';
}
const ST = {outstanding:'o', 'fully-satisfied':'s', satisfied:'s', 'part-satisfied':'p'};

const auth = 'Basic ' + Buffer.from(KEY + ':').toString('base64');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: { Authorization: auth } });
    if (r.status === 429) { log('rate limited, waiting 5 minutes'); await sleep(300000); continue; }
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.json();
  }
  throw new Error('too many retries: ' + url);
}

// due: count changed or never read first, then the oldest reads (about a quarter of the rest each run is plenty weekly)
const want = firms.filter(f => (f.chT || f.charges) > 0);
const changed = want.filter(f => !have[f.n] || have[f.n].t !== (f.chT ?? have[f.n].t));
const stale = want.filter(f => !changed.includes(f)).sort((a, z) => have[a.n].at.localeCompare(have[z.n].at)).slice(0, Math.ceil(want.length / 12));
const due = [...changed, ...stale].slice(0, MAX);
log(want.length, 'firms with charges;', changed.length, 'new or changed;', due.length, 'to read');

const save = () => fs.writeFileSync(FILE, '{\n' + Object.keys(have).sort().map(k => JSON.stringify(k) + ':' + JSON.stringify(have[k])).join(',\n') + '\n}\n');
let done = 0;
try {
for (const f of due) {
  const items = [];
  let total = 0;
  for (let start = 0; start < 1000; start += 100) {
    const j = await get(`https://api.company-information.service.gov.uk/company/${f.n}/charges?items_per_page=100&start_index=${start}`);
    await sleep(600); // the API allows 600 requests every 5 minutes: this stays near 500
    if (!j) break;
    total = j.total_count || 0;
    items.push(...(j.items || []));
    if (items.length >= total || !(j.items || []).length) break;
  }
  have[f.n] = {
    at: TODAY, t: f.chT ?? total,
    c: items.map(c => [c.created_on || null, c.satisfied_on || null, ST[c.status] || 'o', kindOf(c), (c.persons_entitled || []).map(p => holder(p.name))])
      .sort((a, z) => (z[0] || '').localeCompare(a[0] || '')),
  };
  if (++done % 100 === 0) { log(done, 'read'); save(); }
}
} finally { save(); } // keep what was read even if the run stops early
log('done:', done, 'firms read,', Object.keys(have).length, 'on file');
