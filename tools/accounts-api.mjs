// Fills in past accounts for every active law firm from the Companies House API (filing history + document API),
// for firms whose figures the bulk files haven't given us. Reads each firm's two latest electronically filed accounts:
// each holds this year and last year, so that's three or four years of figures. PDF and paper accounts are skipped.
// Needs CH_API_KEY. Stays under the API limit (600 requests per 5 minutes) and stops after --minutes, saving progress,
// so a big backlog is worked through over a few nights.
//
//   CH_API_KEY=... node tools/accounts-api.mjs --minutes 320
//   CH_API_KEY=... node tools/accounts-api.mjs --max 20          (testing)
//   CH_API_KEY=... node tools/accounts-api.mjs --refresh         re-read every firm once (from 16 Dec 2026), for figures the parser has
//                                                                learned since; run it again to carry on where it stopped

import fs from 'node:fs';
import path from 'node:path';
import { parseIx } from './accounts-pull.mjs';

const KEY = process.env.CH_API_KEY;
if (!KEY) { console.error('accounts-api: no CH_API_KEY, skipping'); process.exit(0); }
const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const REFRESH = args.includes('--refresh'), REFRESH_FROM = '2026-12-16';
const MAX = +(opt('--max') || 0) || Infinity, STOP = Date.now() + (+(opt('--minutes') || 320)) * 60e3;
const OUT = 'data', FILE = path.join(OUT, 'accounts.json'), SEEN_FILE = path.join(OUT, 'accounts-api.json');
const log = (...a) => console.error(new Date().toISOString().slice(11, 19), ...a);
const read = (f, d) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d;

const firms = read(path.join(OUT, 'firms.json'), []);
const accts = read(FILE, {}), seen = read(SEEN_FILE, {});
const SIZE = {GROUP:6, FULL:5, MEDIUM:4, SMALL:3, 'AUDITED ABRIDGED':3, 'UNAUDITED ABRIDGED':2, 'TOTAL EXEMPTION FULL':2, 'TOTAL EXEMPTION SMALL':2, 'MICRO ENTITY':1};
// due: active firms that file accounts, whose latest accounts we haven't checked; bigger firms first
const due = firms.filter(f => f.st === 'Active' && f.acc.last && !/DORMANT|NO ACCOUNTS/i.test(f.acc.cat || '') && (REFRESH ? !(seen['@' + f.n] >= REFRESH_FROM) : seen[f.n] !== f.acc.last))
  .sort((a, z) => (SIZE[(z.acc.cat || '').toUpperCase()] || 0) - (SIZE[(a.acc.cat || '').toUpperCase()] || 0) || a.n.localeCompare(z.n));
log(due.length, 'firms to check');

const auth = 'Basic ' + Buffer.from(KEY + ':').toString('base64');
const sleep = ms => new Promise(r => setTimeout(r, ms));
// every request to Companies House goes through here, 0.6 s apart: about 500 every 5 minutes
let last = 0;
async function ch(url, headers = {}) {
  for (let i = 0; i < 3; i++) {
    const wait = last + 600 - Date.now(); if (wait > 0) await sleep(wait); last = Date.now();
    const r = await fetch(url, { headers: { Authorization: auth, ...headers }, redirect: 'manual' });
    if (r.status === 429) { log('rate limited, waiting 5 minutes'); await sleep(300000); continue; }
    return r;
  }
  throw new Error('rate limited too often');
}
async function accountsDoc(meta) {
  // the content link redirects to a signed storage address, fetched without our key
  const r = await ch(meta.replace(/\/$/, '') + '/content', { Accept: 'application/xhtml+xml' });
  if (r.status === 302 || r.status === 301 || r.status === 307) {
    const s = await fetch(r.headers.get('location'));
    return s.ok && /html|xml/.test(s.headers.get('content-type') || '') ? s.text() : null;
  }
  return r.ok && /html|xml/.test(r.headers.get('content-type') || '') ? r.text() : null;
}
const merge = (n, got) => { for (const [d, r] of Object.entries(got)) (accts[n] ||= {})[d] = {...r, ...((accts[n] || {})[d] || {})}; };
const save = () => {
  const w = (f, m) => fs.writeFileSync(f, '{\n' + Object.keys(m).sort().map(k => JSON.stringify(k) + ':' + JSON.stringify(typeof m[k] === 'object' ? Object.fromEntries(Object.entries(m[k]).sort()) : m[k])).join(',\n') + '\n}\n');
  w(FILE, accts); w(SEEN_FILE, seen);
};

let done = 0, docs = 0, pdf = 0;
try {
  for (const f of due) {
    if (done >= MAX || Date.now() > STOP) break;
    const r = await ch(`https://api.company-information.service.gov.uk/company/${f.n}/filing-history?category=accounts&items_per_page=6`);
    if (r.ok) {
      const items = ((await r.json()).items || []).filter(x => /^AA/.test(x.type || '') && x.links?.document_metadata).slice(0, 2);
      for (const it of items) {
        try { const html = await accountsDoc(it.links.document_metadata); if (html) { merge(f.n, parseIx(html)); docs++; } else pdf++; }
        catch (e) { log(f.n, 'document failed', String(e).slice(0, 80)); }
      }
    }
    if (r.ok || r.status === 404) seen[f.n] = f.acc.last;
    if (REFRESH && (r.ok || r.status === 404)) seen['@' + f.n] = new Date().toISOString().slice(0, 10);
    if (++done % 100 === 0) { log(done, 'firms,', docs, 'accounts read,', pdf, 'PDF or paper'); save(); }
  }
} finally { save(); }
const src = read(path.join(OUT, 'source.json'), {}); src.firmsWithAccounts = Object.keys(accts).length;
fs.writeFileSync(path.join(OUT, 'source.json'), JSON.stringify(src, null, 2) + '\n');
log('done:', done, 'firms checked,', docs, 'accounts read,', pdf, 'PDF or paper,', due.length - done, 'left');
