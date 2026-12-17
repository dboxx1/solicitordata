// Finds each law firm's own website and reads a few facts from it.
//
// Finding the site: likely domains are made from the firm's name (smithjones.co.uk, smithjonessolicitors.co.uk, ...).
// A domain only counts when one of its pages shows the firm's Companies House number, which every UK company
// must show on its website. No search engines, no social networks, no third-party directories.
//
// What it reads, from the firm's own pages only: website address, logo and icon links, links to the firm's
// social accounts, its main phone number, the SRA number it publishes and whether it shows the SRA badge,
// practice areas named in its menus and headings, office postcodes and its careers page. It stores facts, never copied text, and no
// personal data about staff. It honours robots.txt (user agent SolicitorDataBot) and reads at most a few pages
// per site.
//
//   node tools/web-crawl.mjs --shard 0 --of 6 --out part     crawl one slice of firms into part/web-0.json
//   node tools/web-crawl.mjs --merge part                     merge slices into data/web.json and log changes
//   node tools/web-crawl.mjs --firm 03718422                  try one firm and print the result (testing)

import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns';
import { pathToFileURL } from 'node:url';
// Node's built-in fetch can throw an internal assertion (undici: assert(!this.paused)) when a site drops its
// connection at an awkward moment. It escapes every try/catch and would end the whole shard; that one request
// just times out instead.
process.on('uncaughtException', e => { if (e && e.code === 'ERR_ASSERTION' && /paused/.test(String(e.message))) { console.error('ignored an internal fetch assertion'); return; } console.error(e); process.exit(1); });


const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const OUT = 'data', WEB = path.join(OUT, 'web.json');
export const UA = 'Mozilla/5.0 (compatible; SolicitorDataBot/1.0; +https://solicitordata.com/about/#crawler)';
const TODAY = new Date().toISOString().slice(0, 10);
const log = (...a) => console.error(new Date().toISOString().slice(11, 19), ...a);
const resolver = new dns.promises.Resolver({timeout: 4000, tries: 2});
resolver.setServers(['1.1.1.1', '8.8.8.8', '1.0.0.1', '8.8.4.4']);
// at most 48 lookups in flight, so the resolvers don't start dropping queries
let dnsBusy = 0; const dnsWait = [];
const dnsSlot = async fn => { while (dnsBusy >= 48) await new Promise(r => dnsWait.push(r)); dnsBusy++; try { return await fn(); } finally { dnsBusy--; const n = dnsWait.shift(); if (n) n(); } };

// ---------- which firms ----------
const SHELL = /\b(NOMINEES?|TRUSTEES?|TRUST CORPORATION|SECRETARIES|SECRETARIAL|REGISTRARS?)\b/i;
const firmsAll = () => JSON.parse(fs.readFileSync(path.join(OUT, 'firms.json'), 'utf8'))
  .filter(f => /^Active/.test(f.st) && (f.acc.cat || '').toUpperCase() !== 'DORMANT' && !SHELL.test(f.name));

// ---------- domains from a name ----------
const SUFFIX = new Set(['limited', 'ltd', 'llp', 'plc', 'lp', 'l', 'p', 'uk', 'gb']);
const LAWW = new Set(['solicitors', 'solicitor', 'law', 'legal', 'lawyers', 'llp', 'services', 'group', 'the', 'firm', 'practice', 'uk', 'and', 'co', 'company']);
export function candidates(name) {
  let w = name.toLowerCase().replace(/&/g, ' and ').replace(/\(.*?\)/g, ' ').replace(/['\u2019.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  while (w.length > 1 && SUFFIX.has(w[w.length - 1])) w.pop();
  if (w[0] === 'the' && w.length > 1) w = w.slice(1);
  const core = w.filter(x => !LAWW.has(x)), coreAnd = w.filter(x => !LAWW.has(x) || x === 'and' || x === 'co');
  const A = w.join(''), B = w.join('-'), C = core.join(''), D = core.join('-'), E = coreAnd.join('');
  const out = [];
  const add = d => { const label = d.split('.')[0]; if (label.length >= 3 && label.length <= 63 && !out.includes(d)) out.push(d); };
  if (A) add(A + '.co.uk');
  if (C) { add(C + '.co.uk'); add(C + 'solicitors.co.uk'); add(C + 'law.co.uk'); add(C + 'legal.co.uk'); }
  if (A) add(A + '.com');
  if (C) { add(C + '.com'); add(C + 'law.com'); add(C + 'lawyers.co.uk'); add(C + '.uk'); add(C + 'solicitors.com'); }
  if (E && E !== C) add(E + '.co.uk');
  if (B !== A) add(B + '.co.uk');
  if (D && D !== C) { add(D + '.co.uk'); add(D + '-solicitors.co.uk'); }
  if (C) add(C + '-solicitors.co.uk');
  return out.slice(0, 16);
}
const resolves = d => dnsSlot(async () => { for (const h of [d, 'www.' + d]) { try { if ((await resolver.resolve4(h)).length) return true; } catch { /* try the next */ } } return false; });

// ---------- fetching ----------
export async function get(url, max = 1_500_000, ms = 10000) {
  try {
    const res = await fetch(url, {redirect: 'follow', signal: AbortSignal.timeout(ms), headers: {'user-agent': UA, accept: 'text/html,application/xhtml+xml', 'accept-language': 'en-GB,en;q=0.8'}});
    if (!res.ok || !/text\/html|xhtml/i.test(res.headers.get('content-type') || 'text/html')) { res.body?.cancel().catch(() => {}); return null; }
    const reader = res.body.getReader(); const chunks = []; let n = 0;
    while (n < max) { const {done, value} = await reader.read(); if (done) break; chunks.push(value); n += value.length; }
    reader.cancel().catch(() => {});
    return {url: res.url, html: Buffer.concat(chunks).toString('utf8')};
  } catch { return null; }
}
const ROBOTS = new Map();
export async function allowed(u) {
  const {origin, pathname} = new URL(u);
  if (!ROBOTS.has(origin)) ROBOTS.set(origin, (async () => {
    try {
      const res = await fetch(origin + '/robots.txt', {signal: AbortSignal.timeout(6000), headers: {'user-agent': UA}});
      if (!res.ok) return [];
      const txt = (await res.text()).slice(0, 200000); const groups = []; let g = null, lastUA = false;
      for (const raw of txt.split(/\r?\n/)) {
        const line = raw.replace(/#.*/, '').trim(); const m = line.match(/^([\w-]+)\s*:\s*(.*)$/); if (!m) continue;
        const k = m[1].toLowerCase(), v = m[2].trim();
        if (k === 'user-agent') { if (!lastUA) { g = {ua: [], rules: []}; groups.push(g); } g.ua.push(v.toLowerCase()); lastUA = true; }
        else { lastUA = false; if (g && (k === 'allow' || k === 'disallow')) g.rules.push([k === 'allow', v]); }
      }
      const mine = groups.filter(x => x.ua.some(a => a.includes('solicitordatabot'))), any = groups.filter(x => x.ua.includes('*'));
      return (mine.length ? mine : any).flatMap(x => x.rules);
    } catch { return []; }
  })());
  const rules = await ROBOTS.get(origin);
  let best = null;
  for (const [allow, p] of rules) {
    if (!p) continue;
    const re = new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    if (re.test(pathname) && (!best || p.length > best[1].length || (p.length === best[1].length && allow))) best = [allow, p];
  }
  return !best || best[0];
}
export async function page(u) { return (await allowed(u)) ? get(u) : null; }

// ---------- reading a page ----------
export const text = html => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
export const attrOf = (tag, k) => (tag.match(new RegExp('\\s' + k + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i')) || []).slice(1).find(x => x !== undefined);
export const abs = (h, base) => { try { const u = new URL(h.trim().replace(/&amp;/g, '&'), base); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };
export const anchors = html => [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].map(m => ({href: attrOf(m[1], 'href') || '', text: text(m[2]).trim()}));
export function numberRe(n) {
  const m = n.match(/^([A-Z]{2})?(\d+)$/i); if (!m) return null;
  return m[1] ? new RegExp(`\\b${m[1]}\\s?0*${m[2].replace(/^0+/, '')}\\b`, 'i') : new RegExp(`(?<![\\d])0*${m[2].replace(/^0+/, '')}(?![\\d])`);
}
const AREAS = {
  conveyancing: /conveyancing|residential property|buying (a )?(house|home|property)|selling (a )?(house|home|property)|remortgag/,
  family: /family law|divorce|separation|child arrangements|children law|prenup|cohabitation/,
  wills: /\bwills?\b|probate|estate administration|lasting powers? of attorney|\blpa\b|inheritance tax planning/,
  trusts: /trusts?\b(?! ?pilot)|private client/,
  injury: /personal injury|accident claim|road traffic accident|serious injur|injury claim/,
  clinneg: /clinical negligence|medical negligence/,
  employment: /employment law|employment tribunal|unfair dismissal|settlement agreement|employment (advice|solicitor)|for employers|for employees/,
  immigration: /immigration|visa|asylum|nationality|citizenship/,
  crime: /criminal (defence|law)|crime\b|police station|motoring offen|road traffic offen|fraud defence/,
  commprop: /commercial property|landlord and tenant|commercial lease|business lease/,
  corporate: /corporate (law|services)|company law|mergers|acquisitions|business law|commercial law|commercial contracts/,
  disputes: /dispute resolution|litigation|debt recovery|commercial disputes|contentious probate|civil disputes/,
  housing: /housing law|housing disrepair|housing (advice|solicitor)|eviction/,
  ip: /intellectual property|trade ?marks?|patents?|copyright/,
  insolvency: /insolvency|bankruptcy|restructuring/,
  cop: /court of protection|deputyship/,
  tax: /\btax (law|advice|disputes|planning)|tax\b/,
  education: /education law|special educational needs|\bsend\b/,
  agri: /agricultur|rural|farm(s|ing)?\b|estates? and land/,
  regulatory: /regulatory|compliance|health and safety/,
  mental: /mental health law|mental health tribunal/,
  care: /community care|care home fees|nhs continuing (health)?care/,
  sport: /sports? law/,
  media: /media law|defamation|reputation management/,
  construction: /construction law|construction disputes/,
};
const SOC = {
  fb: [/facebook\.com\/(?!sharer|share|dialog|plugins|tr\b|login|hashtag)((?:pages\/|people\/)?[A-Za-z0-9.\-_%]+(?:\/[A-Za-z0-9.\-_%]+)?(?:\/\d+)?|profile\.php\?id=\d+)/i, h => 'https://www.facebook.com/' + h.replace(/\/$/, '')],
  ig: [/instagram\.com\/(?!p\/|explore|accounts)([A-Za-z0-9._]+)/i, h => 'https://www.instagram.com/' + h],
  li: [/linkedin\.com\/(company|school|showcase)\/([^/?#"'\s]+)/i, (t, h) => `https://www.linkedin.com/${t}/${h}`],
  x: [/(?:twitter|x)\.com\/(?!intent|share|home|search|hashtag|i\/)([A-Za-z0-9_]{1,15})\b/i, h => 'https://x.com/' + h],
  yt: [/youtube\.com\/((?:channel|c|user)\/[^/?#"'\s]+|@[^/?#"'\s]+)/i, h => 'https://www.youtube.com/' + h],
  tt: [/tiktok\.com\/@([A-Za-z0-9._]+)/i, h => 'https://www.tiktok.com/@' + h],
};
const PC = /\b([A-PR-UWYZ][A-HK-Y]?\d[A-Z\d]?) ?(\d[ABD-HJLNP-UW-Z]{2})\b/g;
const SKIP_IMG = /sra|yoshki|lexcel|accredit|award|badge|cqs|legal-?500|chambers|trustpilot|google|review|partner|affiliat|member|icon-|social|facebook|twitter|linkedin|instagram|youtube|cyber|iso\b|investors|law ?society|resolution|stepl?|\bapil\b|footer|legal ?aid|feefo|ciarb|sfe\b|wiq|accred/i;
// phone: the firm's own main number, from its tel: links and schema.org telephone, else a number labelled Tel or Phone
// in its text. UK landlines and 03/08 numbers only: no mobiles (often one person's own), and never the regulator's or
// the ombudsman's line, which firms must print on their complaints pages.
const NOT_FIRM = new Set(['03031231113', '03005550333', '03706062555', '03706082555', '02072421222', '03005000555', '08453453453']);
export function ukTel(s) {
  let d = String(s).replace(/\(0\)/g, '').replace(/[^\d+]/g, '');
  if (d.startsWith('+44')) d = '0' + d.slice(3); else if (d.startsWith('0044')) d = '0' + d.slice(4); else if (/^44\d{10}$/.test(d)) d = '0' + d.slice(2);
  if (!/^0[1238]\d{8,9}$/.test(d) || (d.length === 10 && !/^0(800|1)/.test(d))) return null;
  return NOT_FIRM.has(d) ? null : d;
}
const TEL_TXT = /(?:\b(?:tel|telephone|phone|call us(?: on)?)\b\s*[:.]?|\bT\s*:)\s*((?:\+44\s?(?:\(0\)\s?)?|0)\d{2,4}\s?\d{3,4}\s?\d{3,4})(?!\d)/gi;
export function phoneOf(pages) {
  const score = new Map(), add = (raw, w) => { const d = ukTel(raw); if (d) score.set(d, (score.get(d) || 0) + w); };
  pages.forEach((p, i) => {
    for (const m of p.html.matchAll(/href\s*=\s*["']\s*tel:([^"']+)["']/gi)) { let v = m[1]; try { v = decodeURIComponent(v); } catch {} add(v, i ? 2 : 3); }
    for (const m of p.html.matchAll(/"telephone"\s*:\s*"([^"]+)"/gi)) add(m[1], 4);
    for (const m of text(p.html).matchAll(TEL_TXT)) add(m[1], 1);
  });
  let best = null, top = 0; for (const [d, v] of score) if (v > top) { best = d; top = v; }
  return best;
}
export function read(pages, base) {
  const home = pages[0].html, all = pages.map(p => p.html).join('\n');
  const out = {};
  const title = (home.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]; if (title) out.title = text(title).trim().slice(0, 120);
  // logo: an <img> marked as the logo, not an accreditation badge
  const head = (home.match(/<header\b[\s\S]*?<\/header>/i) || [''])[0];
  for (const m of [...head.matchAll(/<img\b[^>]*>/gi), ...home.matchAll(/<img\b[^>]*>/gi)]) {
    const t = m[0]; if (!/logo/i.test(t) || SKIP_IMG.test(attrOf(t, 'src') || '') || SKIP_IMG.test(attrOf(t, 'alt') || '')) continue;
    const src = attrOf(t, 'src') || attrOf(t, 'data-src') || (attrOf(t, 'srcset') || '').split(/[ ,]/)[0];
    const u = src && !src.startsWith('data:') && abs(src, base); if (u) { out.logo = u; break; }
  }
  const icons = [...home.matchAll(/<link\b[^>]*>/gi)].map(m => m[0]).filter(t => /rel\s*=\s*["']?[^"'>]*icon/i.test(t));
  const touch = icons.find(t => /apple-touch-icon/i.test(t)), big = icons.map(t => [t, +((attrOf(t, 'sizes') || '').split('x')[0]) || 0]).sort((a, b) => b[1] - a[1])[0];
  const ic = touch || (big && big[0]); if (ic && attrOf(ic, 'href')) out.icon = abs(attrOf(ic, 'href'), base);
  // socials: links on the firm's own pages
  const soc = {};
  for (const a of pages.flatMap(p => anchors(p.html))) for (const [k, [re, mk]] of Object.entries(SOC)) {
    if (soc[k]) continue; const m = a.href.match(re); if (m) soc[k] = m.length > 2 && k === 'li' ? mk(m[1].toLowerCase(), m[2]) : mk(m[1]);
  }
  if (Object.keys(soc).length) out.soc = soc;
  const tel = phoneOf(pages); if (tel) out.tel = tel;
  // regulator
  const t = text(all);
  const sra = t.match(/\bSRA\b[^0-9]{0,60}?(\d{5,7})(?!\d)/i) || t.match(/Solicitors Regulation Authority[^0-9]{0,80}?(\d{5,7})(?!\d)/i);
  if (sra) out.sra = sra[1];
  if (/yoshki\.com|sra\.org\.uk\/consumers\/register/i.test(all)) out.badge = true;
  // practice areas: from menus, links and headings
  const nav = [...anchors(home).map(a => a.text), ...[...home.matchAll(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/gi)].map(m => text(m[1]))].join(' | ').toLowerCase();
  const areas = Object.entries(AREAS).filter(([, re]) => re.test(nav)).map(([k]) => k);
  if (areas.length) out.areas = areas;
  const pcs = [...new Set([...t.toUpperCase().matchAll(PC)].map(m => m[1] + ' ' + m[2]))].slice(0, 25);
  if (pcs.length) out.pcs = pcs;
  const car = pages.flatMap(p => anchors(p.html).map(a => ({...a, base: p.url}))).find(a => /careers?|vacanc|\bjobs?\b|join (our|the) team|work (with|for) us/i.test(a.text + ' ' + a.href));
  if (car) { const u = abs(car.href, car.base); if (u && new URL(u).hostname.replace(/^www\./, '') === new URL(base).hostname.replace(/^www\./, '')) out.careers = u; }
  return out;
}
// careers signals from a firm's careers page: which entry routes and roles it mentions, and whether it says it has
// no vacancies. Only these yes/no facts are stored.
export function careers(html) {
  const t = text(html).toLowerCase(), o = {};
  if (/training contracts?/.test(t)) o.tc = 1;
  if (/qualifying work experience|\bqwe\b/.test(t)) o.qwe = 1;
  if (/\bsqe\b|solicitors qualifying exam/.test(t)) o.sqe = 1;
  if (/apprentice/.test(t)) o.appr = 1;
  if (/paralegal/.test(t)) o.para = 1;
  if (/vacation scheme|work experience placement|summer placement|insight (day|scheme)/.test(t)) o.vac = 1;
  if (/no (current )?vacancies|not currently recruiting|no (current )?(job )?openings|no positions (are )?(currently )?available/.test(t)) o.none = 1;
  else if (/(current|latest|open) (vacancies|opportunities|roles|positions)|apply now|job description|closing date/.test(t)) o.open = 1;
  return Object.keys(o).length ? o : null;
}
const EXTRA = /contact|about|privacy|legal|terms|regulat|complaint|cookie|disclaimer|notice|imprint|accessib/i;
const nameWords = f => f.name.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 2 && !SUFFIX.has(w) && !LAWW.has(w));
function verified(pages, f, re) {
  const t = pages.map(p => text(p.html)).join(' ');
  if (re.test(t)) return 'number';
  const pc = (f.addr[4] || '').toUpperCase().replace(/\s+/g, ''), words = nameWords(f);
  if (pc.length >= 5 && words.length && t.toUpperCase().replace(/\s+/g, '').includes(pc)) {
    const low = t.toLowerCase(), title = ((pages[0].html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').toLowerCase();
    if (words.every(w => low.includes(w)) && words.some(w => title.includes(w)) && /solicitor|law|legal/.test(low)) return 'postcode';
  }
  return null;
}
async function tryDomain(d, f) {
  const re = numberRe(f.n); if (!re) return null;
  const home = await page('https://' + d + '/') || await page('https://www.' + d + '/');
  if (!home) return null;
  const host = new URL(home.url).hostname;
  const pages = [home];
  let ok = verified(pages, f, re);
  const rank = a => /contact/i.test(a.text + a.href) ? 0 : /privacy|legal|terms|regulat|complaint|disclaimer|notice/i.test(a.text + a.href) ? 1 : 2;
  const more = [...new Set(anchors(home.html).filter(a => EXTRA.test(a.text + ' ' + a.href)).sort((a, b) => rank(a) - rank(b)).map(a => abs(a.href, home.url)).filter(u => u && new URL(u).hostname === host && u.split('#')[0] !== home.url))].slice(0, 4);
  for (const u of more) {
    const p = await page(u); if (!p) continue; pages.push(p);
    if (!ok) ok = verified(pages, f, re);
    if (ok && pages.length >= 2) break;
  }
  if (!ok) return null;
  const r = read(pages, home.url);
  // careers: read the firm's own careers page once and note which routes in it mentions (facts only, no text kept)
  if (r.careers) { const cp = await page(r.careers); if (cp) { const c = careers(cp.html); if (c) r.car = c; } }
  return {url: new URL(home.url).origin + '/', host: host.replace(/^www\./, ''), via: d, by: ok, ...r, at: TODAY};
}
export async function crawl(f, known) {
  const deadline = Date.now() + 75000;
  if (known && known.url) {
    const d = known.host || new URL(known.url).hostname.replace(/^www\./, '');
    const r = await tryDomain(d, f); if (r) return r;
  }
  const cands = candidates(f.name); let tried = 0;
  for (let i = 0; i < cands.length && tried < 6 && Date.now() < deadline; i += 4) {
    const live = (await Promise.all(cands.slice(i, i + 4).map(async d => (await resolves(d)) ? d : null))).filter(Boolean);
    for (const d of live) { if (tried >= 6 || Date.now() > deadline) break; tried++; const r = await tryDomain(d, f); if (r) return r; }
  }
  return {miss: TODAY, tried};
}

// ---------- runs ----------
export async function pool(items, n, fn) { let i = 0, done = 0; const t0 = Date.now(); await Promise.all(Array.from({length: n}, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); if (++done % 200 === 0) log(done, 'of', items.length, Math.round((Date.now() - t0) / 1000) + 's'); } })); }
const loadWeb = () => fs.existsSync(WEB) ? JSON.parse(fs.readFileSync(WEB, 'utf8')) : {};
export const writeMap = (file, map) => fs.writeFileSync(file, '{\n' + Object.keys(map).sort().map(k => JSON.stringify(k) + ':' + JSON.stringify(map[k])).join(',\n') + '\n}\n');

const MAIN = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (!MAIN) { /* imported by another tool */ }
else if (opt('--firm')) {
  const f = JSON.parse(fs.readFileSync(path.join(OUT, 'firms.json'), 'utf8')).find(x => x.n === opt('--firm'));
  console.log(candidates(f.name)); console.log(JSON.stringify(await crawl(f, loadWeb()[f.n]), null, 1));
} else if (opt('--shard')) {
  const shard = +opt('--shard'), of = +opt('--of'), dir = opt('--out') || 'part', web = loadWeb();
  const recheck = +(process.env.RECHECK_DAYS || 28);
  const todo = firmsAll().filter((f, i) => i % of === shard).filter(f => { const w = web[f.n]; return !w || w.url || !w.miss || (Date.parse(TODAY) - Date.parse(w.miss)) / 864e5 >= recheck; });
  if (+process.env.LIMIT) todo.splice(+process.env.LIMIT);
  log('shard', shard, 'of', of + ':', todo.length, 'firms');
  const res = {}; let found = 0;
  await pool(todo, +(process.env.CONCURRENCY || 32), async f => { try { res[f.n] = await crawl(f, web[f.n]); if (res[f.n].url) found++; } catch (e) { res[f.n] = {miss: TODAY, err: String(e).slice(0, 80)}; } });
  fs.mkdirSync(dir, {recursive: true}); fs.writeFileSync(path.join(dir, `web-${shard}.json`), JSON.stringify(res));
  log('shard', shard, 'done:', found, 'websites found for', todo.length, 'firms');
} else if (opt('--merge')) {
  const web = loadWeb(), events = [], ev = (n, t, a, b) => events.push(Object.fromEntries(Object.entries({d: TODAY, n, t, a, b}).filter(([, v]) => v !== undefined && v !== '')));
  for (const f of fs.readdirSync(opt('--merge'), {recursive: true})) {
    if (!String(f).endsWith('.json')) continue;
    for (const [n, r] of Object.entries(JSON.parse(fs.readFileSync(path.join(opt('--merge'), String(f)), 'utf8')))) {
      const o = web[n];
      if (r.url) {
        if (!o || !o.url) ev(n, 'web-found', undefined, r.host);
        else {
          if (o.host !== r.host) ev(n, 'web-moved', o.host, r.host);
          for (const p of r.pcs || []) if (!(o.pcs || []).includes(p)) ev(n, 'office-seen', undefined, p);
          for (const p of o.pcs || []) if (!(r.pcs || []).includes(p)) ev(n, 'office-gone', p);
          for (const a of r.areas || []) if (!(o.areas || []).includes(a)) ev(n, 'area-added', undefined, a);
          for (const [k, u] of Object.entries(r.soc || {})) if (!(o.soc || {})[k]) ev(n, 'social-added', k, u);
        }
        // the logo's tone (tools/logo-tone.mjs) carries over while the logo address stays the same
        web[n] = {...r, first: (o && o.first) || TODAY, ...(o && o.ltu && o.ltu === r.logo ? {lt: o.lt, ltu: o.ltu} : {})};
      } else if (o && o.url) web[n] = {...o, lost: TODAY};
      else web[n] = r;
    }
  }
  // a number found on three or more different websites is a helpline (the ICO's, an ombudsman's), not the firm's own
  const telHosts = {}; for (const r of Object.values(web)) if (r.tel) (telHosts[r.tel] ||= new Set()).add(r.host);
  for (const r of Object.values(web)) if (r.tel && telHosts[r.tel].size >= 3) delete r.tel;
  writeMap(WEB, web);
  if (events.length) { const file = path.join(OUT, 'events.json'); const all = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []; fs.writeFileSync(file, '[\n' + [...all, ...events].map(x => JSON.stringify(x)).join(',\n') + '\n]\n'); }
  const src = JSON.parse(fs.readFileSync(path.join(OUT, 'source.json'), 'utf8')); src.webCrawled = new Date().toISOString(); src.firmsWithWebsite = Object.values(web).filter(w => w.url).length;
  fs.writeFileSync(path.join(OUT, 'source.json'), JSON.stringify(src, null, 2) + '\n');
  log('merged:', src.firmsWithWebsite, 'firms with a website,', events.length, 'changes logged');
}
