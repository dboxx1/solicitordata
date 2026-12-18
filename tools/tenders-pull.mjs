// Open tenders and recently awarded contracts in each site's industry, from the two official UK notice services:
//   Contracts Finder (England, contracts over £12,000 or so)   /Published/Notices/OCDS/Search?stages=tender|award
//   Find a Tender (all of the UK, higher-value contracts)      /api/1.0/ocdsReleasePackages?stages=tender|award
// Open Government Licence v3.0.
//
// SolicitorData's version (the OptixData sites share another): legal services, CPV 791. Every morning this reads the notices published since the last run (the first run reads 60 days of tenders
// and 90 of awards), keeps those carrying one of a site's codes, then drops tenders closed more than 30 days ago (their
// pages stay up for a month, marked closed) and awards more than 90 days old.
//
// Writes data/tenders.json:
//   {open: [[ocid, src, published, closes, title, buyer, value, buyer postcode, buyer region, url, description, more], ...],
//    awarded: [[award id, src, date, title, buyer, value, winner, our firm's number or '', other winners, url, more], ...],
// where `more` holds what each tender's own page shows: the full description, codes, procedure, contract dates, lots,
// suitability for small firms and charities, documents, the buyer's town and website and, for awards, every supplier.
//    '~': {at}}
// and state/tenders.json: the last day read for each source and stage.
//
//   node tools/tenders-pull.mjs              carry on from the last run (or start)
//   node tools/tenders-pull.mjs --dry        read, print what each site would get, save nothing
//   node tools/tenders-pull.mjs --full       read the whole window again (60 days of tenders, 90 of awards)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (file, fallback) => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;
const writeMap = (file, map) => fs.writeFileSync(file, '{\n' + Object.keys(map).sort().map(k => JSON.stringify(k) + ':' + JSON.stringify(map[k])).join(',\n') + (Object.keys(map).length ? '\n' : '') + '}\n');
// SolicitorData: legal services (CPV 791: legal advice and representation, legal documentation, legal information)
const sites = async () => [{id:'law', data:path.join(ROOT, 'data'), cfg:{cpv:['791']}}];

const args = process.argv.slice(2);
const DRY = args.includes('--dry'), FULL = args.includes('--full');
const UA = 'SolicitorDataBot/1.0 (+https://solicitordata.com; public tenders for the UK law firm directory)';
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const STATE_FILE = path.join(ROOT, 'state', 'tenders.json');
const TODAY = new Date().toISOString().slice(0, 10), NOW = new Date().toISOString();
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const KEEP_AWARDS = 90, FIRST_TENDERS = 60, KEEP_CLOSED = 30;
const URL_OF = {
  cf: (stage, from, to) => `https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search?stages=${stage}&limit=100&publishedFrom=${from}T00:00:00&publishedTo=${to}T00:00:00`,
  // Find a Tender's stage filter only finds a few older-style notices, so it's read whole and sorted by each release's tag
  ft: (stage, from, to) => `https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages?limit=100&updatedFrom=${from}T00:00:00&updatedTo=${to}T00:00:00`,
};
const NOTICE = {
  cf: rel => 'https://www.contractsfinder.service.gov.uk/Notice/' + encodeURIComponent(String(rel.ocid || rel.id || '').replace(/^ocds-[a-z0-9]+-/, '').replace(/-\d+$/, '')),
  ft: rel => 'https://www.find-tender.service.gov.uk/Notice/' + encodeURIComponent(String(rel.id || '').replace(/^ocds-[a-z0-9]+-/, '')),
};

// ---------- the sites, their codes, their firms ----------
const all = (await sites()).map(s => ({...s, cpv: (s.cfg && s.cfg.cpv) || []})).filter(s => s.cpv.length);
if (!all.length) { log('no site lists CPV codes'); process.exit(0); }
const normNo = s => { s = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^\d{1,8}$/.test(s) ? s.padStart(8, '0') : /^[A-Z]{2}\d{6}$/.test(s) ? s : ''; };
const normName = s => ' ' + String(s || '').toUpperCase().replace(/&/g, ' AND ').replace(/[^A-Z0-9 ]+/g, ' ').replace(/\bLIMITED\b/g, 'LTD').replace(/\bPUBLIC LIMITED COMPANY\b/g, 'PLC')
  .replace(/\b(THE|COMPANY|CO)\b/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
const normPc = s => String(s || '').toUpperCase().replace(/\s+/g, '');
const FIRMS = {};
for (const s of all) {
  const no = new Set(), np = new Map();
  for (const f of readJson(path.join(s.data, 'firms.json'), [])) { no.add(f.n); const pc = normPc(f.addr && f.addr[4]); if (pc) np.set(normName(f.name) + '|' + pc, f.n); }
  FIRMS[s.id] = {no, np};
}
log(`${all.length} sites: ${all.map(s => `${s.id} (${s.cpv.join(' ')})`).join(', ')}`);

// ---------- reading, a day at a time (Contracts Finder stops at 1,200 per search) ----------
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function getJson(url) {
  for (let i = 0; i < 9; i++) {
    try {
      const r = await fetch(url, {headers: {'User-Agent': UA, Accept: 'application/json'}});
      if (r.status === 429 || r.status >= 500) { await sleep(Math.min(90e3, 3000 * 2 ** i)); continue; }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) { if (i === 8) throw e; await sleep(Math.min(90e3, 3000 * 2 ** i)); }
  }
  throw new Error(`gave up: ${url}`);
}
const skipped = [];
async function readDay(src, stage, day, fn) {
  let url = URL_OF[src](stage, day, addDays(day, 1)), n = 0;
  try {
    while (url) {
      const j = await getJson(url);
      for (const rel of j.releases || []) { fn(rel, src); n++; }
      url = j.links && j.links.next && (j.releases || []).length ? j.links.next : null;
      await sleep(400);
    }
  } catch (e) { log(`  ${src} ${stage} ${day}: skipped (${e.message.slice(0, 80)}) after ${n}`); skipped.push(`${src} ${stage} ${day}`); }
  return n;
}

// ---------- what a notice says ----------
// the notice's main codes only: a big building contract lists fire alarms, scaffolding and security among its extra
// codes, and would otherwise turn up as a scaffolding or security tender
function cpvOf(rel) {
  const out = new Set(), add = c => { if (c && c.id && (!c.scheme || /cpv/i.test(c.scheme))) out.add(String(c.id).replace(/\D/g, '').slice(0, 8)); };
  const t = rel.tender || {};
  add(t.classification);
  for (const it of t.items || []) add(it.classification);
  for (const a of rel.awards || []) for (const it of a.items || []) add(it.classification);
  // many Procurement Act notices give no main code, only a list of extra ones: then those are all there is
  if (!out.size) {
    for (const it of t.items || []) (it.additionalClassifications || []).forEach(add);
    (t.additionalClassifications || []).forEach(add);
    for (const a of rel.awards || []) for (const it of a.items || []) (it.additionalClassifications || []).forEach(add);
  }
  return [...out].filter(Boolean);
}
const sitesFor = codes => all.filter(s => codes.some(c => s.cpv.some(p => c.startsWith(p))));
const buyerOf = rel => {
  const parties = rel.parties || [];
  const p = (rel.buyer && parties.find(x => x.id === rel.buyer.id)) || parties.find(x => (x.roles || []).includes('buyer')) || rel.buyer || {};
  const a = p.address || {};
  const nm = v => Array.isArray(v) ? v.join(' ') : String(v || '');
  return {name: nm((rel.buyer && rel.buyer.name) || p.name).replace(/\s+/g, ' ').trim().slice(0, 120), pc: String(a.postalCode || '').toUpperCase().trim().slice(0, 9), region: String(a.region || '').trim().slice(0, 40),
    town: clean(a.locality, 60), web: url((p.details && p.details.url) || (p.contactPoint && p.contactPoint.url) || '')};
};
const clean = (s, n) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
// longer text for a tender's own page: paragraphs kept, tags and entities undone, email addresses left on the notice
const ENT = {amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' ', pound:'\u00A3', rsquo:'\u2019', lsquo:'\u2018', ldquo:'\u201C', rdquo:'\u201D', ndash:'\u2013', mdash:'\u2014', hellip:'\u2026'};
const text = (s, n) => String(s || '').replace(/<br\s*\/?>|<\/(p|li|div|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ')
  .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(parseInt(e.slice(1).replace(/^x/i, ''), /^#x/i.test(e) ? 16 : 10) || 32) : ENT[e.toLowerCase()] ?? m)
  .replace(/[\w.+'-]+@[\w-]+(\.[\w-]+)+/g, '(email on the notice)').replace(/\r/g, '').replace(/[ \t\f\v\u00A0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  .slice(0, n).replace(/(.{40,}?)\s+\S*$/s, (m, a) => m.length >= n - 1 ? a + '\u2026' : m);
const day16 = d => String(d || '').slice(0, 16);
const url = u => /^https?:\/\/[^\s]+$/i.test(String(u || '').trim()) ? String(u).trim().slice(0, 300) : '';
const drop = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length)));
// the codes a notice carries, with their names, main ones first
function codesOf(rel) {
  const m = new Map(), t = rel.tender || {}, add = c => { if (c && c.id && (!c.scheme || /cpv/i.test(c.scheme))) { const k = String(c.id).replace(/\D/g, '').slice(0, 8); if (k && !m.has(k)) m.set(k, clean(c.description, 90)); } };
  add(t.classification); for (const it of t.items || []) add(it.classification);
  for (const it of t.items || []) (it.additionalClassifications || []).forEach(add); (t.additionalClassifications || []).forEach(add);
  return [...m].slice(0, 10);
}
// what a tender's own page shows beyond the list
function moreOf(rel, n) {
  const t = rel.tender || {}, lots = t.lots || [], b = buyerOf(rel);
  const per = t.contractPeriod || (lots.find(l => l.contractPeriod) || {}).contractPeriod || {};
  const suit = [t.suitability, ...lots.map(l => l.suitability)].filter(Boolean);
  const vals = [t.minValue, t.value, t.maxValue, ...lots.map(l => l.value)].map(amount).filter(Boolean);
  return drop({
    d: text(t.description, n), cpv: codesOf(rel),
    m: clean(t.procurementMethodDetails || ({open:'Open procedure', selective:'Restricted procedure', limited:'Limited tendering', direct:'Direct award'})[t.procurementMethod] || '', 90),
    sme: suit.some(x => x.sme) ? 1 : '', vcse: suit.some(x => x.vcse) ? 1 : '',
    st: String(per.startDate || '').slice(0, 10), en: String(per.endDate || '').slice(0, 10), dd: per.durationInDays || '',
    lo: vals.length > 1 ? Math.min(...vals) : '', hi: vals.length > 1 ? Math.max(...vals) : '',
    lots: lots.length > 1 ? lots.slice(0, 15).map(l => [clean(l.title || l.description, 160), amount(l.value)]) : [],
    q: day16(t.enquiryPeriod && t.enquiryPeriod.endDate),
    how: text(t.submissionMethodDetails, 400),
    docs: (t.documents || []).map(d => [clean(d.title || d.description || d.documentType, 120), url(d.url)]).filter(d => d[1]).slice(0, 8),
    town: b.town, web: b.web, oc: rel.ocid,
  });
}
const amount = v => v && typeof v.amount === 'number' && v.amount > 1 ? Math.round(v.amount) : null;

// ---------- the lists ----------
const OUT = {};
for (const s of all) {
  const old = DRY ? {} : readJson(path.join(s.data, 'tenders.json'), {});
  OUT[s.id] = {open: new Map((old.open || []).map(r => [r[0], r])), awarded: new Map((old.awarded || []).map(r => [r[0], r]))};
}
let tSeen = 0, aSeen = 0;
function takeTender(rel, src) {
  tSeen++;
  const t = rel.tender || {};
  if (/cancelled|unsuccessful|complete|withdrawn/i.test(t.status || '')) { for (const s of all) OUT[s.id].open.delete(rel.ocid); return; }
  const closes = String((t.tenderPeriod && t.tenderPeriod.endDate) || '');
  if (!closes || closes < addDays(TODAY, -KEEP_CLOSED)) return;
  const hit = sitesFor(cpvOf(rel)); if (!hit.length) return;
  const b = buyerOf(rel);
  const row = [rel.ocid, src, String(rel.date || t.datePublished || '').slice(0, 10), closes.slice(0, 16), clean(t.title, 200), b.name, amount(t.value) ?? amount(t.maxValue) ?? amount(t.minValue), b.pc, b.region, NOTICE[src](rel), clean(t.description, 320), moreOf(rel, 6000)];
  for (const s of hit) OUT[s.id].open.set(rel.ocid, row);
}
function takeAward(rel, src) {
  const hit = sitesFor(cpvOf(rel)); if (!hit.length) return;
  const t = rel.tender || {}, P = new Map((rel.parties || []).map(p => [p.id, p])), b = buyerOf(rel);
  for (const a of rel.awards || []) {
    aSeen++;
    if (a.status && /cancelled|unsuccessful|pending/i.test(a.status)) continue;
    const sups = (a.suppliers || []).map(x => P.get(x.id) || x); if (!sups.length) continue;
    const con = (rel.contracts || []).filter(c => c.awardID === a.id);
    const value = amount(a.value) ?? (con.length ? amount({amount: con.reduce((t, c) => t + ((c.value && c.value.amount) || 0), 0)}) : null) ?? (sups.length === 1 ? amount(t.value) : null);
    const date = String(a.date || (con[0] && (con[0].dateSigned || con[0].date)) || rel.date || '').slice(0, 10);
    if (!date || date < addDays(TODAY, -KEEP_AWARDS)) continue;
    const title = clean(a.title || t.title, 200).replace(/\s*[-:|,]?\s*(driver|employee|staff|user)( name)?\s*:.*$/i, '');
    const more = moreOf(rel, 2500); delete more.docs; delete more.q; delete more.how; delete more.sme; delete more.vcse;
    if (a.description) more.d = text(a.description, 2500) || more.d;
    const ac = con.find(c => c.period) || {};
    if (ac.period) { more.st = String(ac.period.startDate || more.st || '').slice(0, 10); more.en = String(ac.period.endDate || more.en || '').slice(0, 10); }
    if (b.pc) more.pc = b.pc; if (b.region) more.rg = b.region;
    for (const s of hit) {
      // the winner we can name on the page: one of our firms if any of the suppliers is, else the first
      let ours = '', name = '';
      for (const p of sups) {
        const ids = [p.identifier, ...(p.additionalIdentifiers || [])].filter(Boolean);
        let n = ids.map(x => /COH/i.test(x.scheme || '') || (!x.scheme && /^(\d{8}|[A-Z]{2}\d{6})$/.test(String(x.id || '').trim())) ? normNo(x.id) : '').find(Boolean) || '';
        if (!n || !FIRMS[s.id].no.has(n)) n = FIRMS[s.id].np.get(normName((p.identifier && p.identifier.legalName) || p.name) + '|' + normPc(p.address && p.address.postalCode)) || '';
        if (n && FIRMS[s.id].no.has(n)) { ours = n; name = p.name || ''; break; }
      }
      if (!name) name = sups[0].name || '';
      // every supplier on the award, with our firm's number where it's one of ours
      const sup = sups.slice(0, 30).map(p => { const ids = [p.identifier, ...(p.additionalIdentifiers || [])].filter(Boolean);
        let n = ids.map(x => /COH/i.test(x.scheme || '') || (!x.scheme && /^(\d{8}|[A-Z]{2}\d{6})$/.test(String(x.id || '').trim())) ? normNo(x.id) : '').find(Boolean) || '';
        if (!n || !FIRMS[s.id].no.has(n)) n = FIRMS[s.id].np.get(normName((p.identifier && p.identifier.legalName) || p.name) + '|' + normPc(p.address && p.address.postalCode)) || '';
        return [clean(p.name, 120), n && FIRMS[s.id].no.has(n) ? n : ''] });
      OUT[s.id].awarded.set(a.id, [a.id, src, date, title, b.name, value, clean(name, 120), ours, sups.length - 1, NOTICE[src](rel), {...more, ...(sups.length > 1 ? {sup} : {})}]);
    }
  }
}

// ---------- --probe DAY: how many notices each search gives for one day (to check the reading) ----------
if (args.includes('--probe')) {
  const day = args[args.indexOf('--probe') + 1];
  for (const [src, q] of [['cf', 'stages=tender'], ['cf', 'stages=planning'], ['cf', 'stages=award'], ['cf', ''], ['ft', 'stages=tender'], ['ft', 'stages=planning'], ['ft', 'stages=award'], ['ft', '']]) {
    let url = src === 'cf' ? `https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search?${q}&limit=100&publishedFrom=${day}T00:00:00&publishedTo=${addDays(day, 1)}T00:00:00`
      : `https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages?${q}&limit=100&updatedFrom=${day}T00:00:00&updatedTo=${addDays(day, 1)}T00:00:00`;
    let n = 0, pages = 0; const tags = {};
    try { while (url && pages < 30) { const j = await getJson(url); pages++; for (const r of j.releases || []) { n++; for (const t of r.tag || []) tags[t] = (tags[t] || 0) + 1; } url = j.links && j.links.next && (j.releases || []).length ? j.links.next : null; await sleep(300); } }
    catch (e) { log(src, q, 'error', e.message); }
    log(src, q || '(no stage)', `${n} releases in ${pages} pages`, JSON.stringify(tags));
  }
  // what a Find a Tender tender notice looks like, for the fields we read
  const j = await getJson(`https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages?limit=100&updatedFrom=${day}T00:00:00&updatedTo=${addDays(day, 1)}T00:00:00`);
  for (const rel of (j.releases || []).filter(r => (r.tag || []).includes('tender')).slice(0, 2)) {
    const t = rel.tender || {};
    log('FT tender', rel.id, rel.ocid, 'tags', (rel.tag || []).join(','), 'tender keys', Object.keys(t).join(','));
    log('  classification', JSON.stringify(t.classification), 'items', JSON.stringify((t.items || []).slice(0, 2)).slice(0, 400));
    log('  tenderPeriod', JSON.stringify(t.tenderPeriod), 'value', JSON.stringify(t.value), 'status', t.status);
    log('  lots', JSON.stringify((t.lots || []).slice(0, 1)).slice(0, 600));
    log('  cpvOf', cpvOf(rel).join(' '));
  }
  process.exit(0);
}

// ---------- read since the last run ----------
const state = DRY ? {} : readJson(STATE_FILE, {});
// Find a Tender, read whole: each release goes by its tags
const takeFt = (rel, src) => {
  const tags = rel.tag || [];
  if (tags.includes('tenderCancellation')) { for (const s of all) OUT[s.id].open.delete(rel.ocid); }
  else if (tags.some(t => /^tender(Update|Amendment)?$/.test(t))) takeTender(rel, src);
  if ((rel.awards || []).length) takeAward(rel, src);
};
const PASSES = [['cf', 'tender', takeTender, FIRST_TENDERS], ['cf', 'award', takeAward, KEEP_AWARDS], ['ft', 'all', takeFt, KEEP_AWARDS]];
// days a previous run had to skip are read again first
const retry = (state.skipped || []).map(x => x.split(' ')).filter(([src, stage, day]) => day >= addDays(TODAY, -KEEP_AWARDS) && PASSES.some(p => p[0] === src && p[1] === stage));
for (const [src, stage, day] of retry) { const fn = PASSES.find(p => p[0] === src && p[1] === stage)[2]; log(`  again: ${src} ${stage} ${day}: ${await readDay(src, stage, day, fn)} notices`); }
for (const [src, stage, fn, first] of PASSES) {
  const key = `${src}-${stage}`;
  // from the day after the last full day read (re-reading the last two days, which may have filled in since)
  let day = state[key] && !FULL ? addDays(state[key], -1) : addDays(TODAY, -first);
  if (DRY) day = addDays(TODAY, -(+(args[args.indexOf('--days') + 1]) || 3));
  let n = 0, d0 = day;
  for (; day <= TODAY; day = addDays(day, 1)) n += await readDay(src, stage, day, fn);
  log(`${key}: ${days(d0, TODAY) + 1} days, ${n} notices`);
  state[key] = addDays(TODAY, -1);
}
log(`${tSeen} tender notices and ${aSeen} awards read${skipped.length ? `, ${skipped.length} days skipped: ${skipped.join(', ')}` : ''}`);

// ---------- tidy and write ----------
const cutoff = addDays(TODAY, -KEEP_AWARDS);
for (const s of all) {
  const o = OUT[s.id];
  // still open, soonest closing first; then those closed in the last month (their pages say so), latest closed first
  const kept = [...o.open.values()].filter(r => r[3] >= addDays(TODAY, -KEEP_CLOSED));
  const open = [...kept.filter(r => r[3] >= NOW.slice(0, 16)).sort((a, z) => a[3].localeCompare(z[3])), ...kept.filter(r => r[3] < NOW.slice(0, 16)).sort((a, z) => z[3].localeCompare(a[3]))];
  const awarded = [...o.awarded.values()].filter(r => r[2] >= cutoff).sort((a, z) => z[2].localeCompare(a[2]) || (z[5] || 0) - (a[5] || 0)).slice(0, 1500);
  log(`${s.id}: ${open.filter(r => r[3] >= NOW.slice(0, 16)).length} open tenders (and ${open.filter(r => r[3] < NOW.slice(0, 16)).length} closed this month), ${awarded.length} awards in the last ${KEEP_AWARDS} days (${awarded.filter(r => r[7]).length} won by firms in the directory)`);
  if (DRY) {
    for (const r of open.slice(0, 3)) log('   open', r[3], r[1], r[6], r[5].slice(0, 40), r[7], r[8], '|', r[4].slice(0, 70), r[9]);
    for (const r of awarded.slice(0, 2)) log('   award', r[2], r[6], r[7], '|', r[3].slice(0, 60), r[9]);
    // do the notice links open?
    for (const u of [open.find(r => r[1] === 'cf'), open.find(r => r[1] === 'ft')].filter(Boolean).map(r => r[9])) { const r = await fetch(u, {headers: {'User-Agent': UA}, redirect: 'manual'}).catch(e => ({status: String(e)})); log('   link', r.status, u); }
    continue;
  }
  writeMap(path.join(s.data, 'tenders.json'), {open, awarded, '~': {at: TODAY}});
}
if (!DRY) { state.at = TODAY; state.skipped = skipped; fs.mkdirSync(path.dirname(STATE_FILE), {recursive: true}); fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 1) + '\n'); }
