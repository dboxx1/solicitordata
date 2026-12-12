// SolicitorData static site builder.
// node build.mjs            -> dist/    (production: clean URLs)
// node build.mjs --preview  -> preview/ (relative links, for the claude.ai preview)
// Reads data/firms.json and data/psc.json, written nightly by tools/ch-pull.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { badgeBar, badgeSeal, monogram, BAR, SEAL } from './badge.mjs';

const MODE = process.argv.includes('--preview') ? 'preview' : 'prod';
const OUT = MODE === 'prod' ? 'dist' : 'preview';
const SITE = (process.env.SITE_URL || 'https://solicitordata.co.uk').replace(/\/$/, '');
const NAME = 'SolicitorData', EMAIL = 'hello@solicitordata.co.uk';
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const SRC = read('data/source.json');
const RAW = read('data/firms.json');
const PSC = fs.existsSync('data/psc.json') ? read('data/psc.json') : {};
const ACCTS = fs.existsSync('data/accounts.json') ? read('data/accounts.json') : {};
const WEBD = fs.existsSync('data/web.json') ? read('data/web.json') : {};
const EVENTS = fs.existsSync('data/events.json') ? read('data/events.json') : [];
const NOW = new Date((SRC.companiesPulled || new Date().toISOString()).slice(0, 10) + 'T12:00:00Z');
const ISO = NOW.toISOString().slice(0, 10);
const longD = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric', timeZone:'UTC'});
const monYr = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {month:'long', year:'numeric', timeZone:'UTC'});
const UPD = longD(ISO);
const SNAP = (SRC.companies || '').match(/(\d{4}-\d{2}-\d{2})/)?.[1];
const SYNC = SNAP ? monYr(SNAP) : monYr(ISO);

// ---------- helpers ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEEP = {PLC:'PLC', UK:'UK', LLP:'LLP', LTD:'Ltd', 'LTD.':'Ltd.', LLC:'LLC', ABS:'ABS', CIC:'CIC', GB:'GB', 'U.K.':'U.K.', 'L.L.P.':'L.L.P.'};
const TWO = new Set(['OF','AT','IN','ON','TO','BY','CO','MY','GO','DE','LA','LE','ST','DR','NO','UP','US','AN','AS','IS','IT','OR','SO','WE','BE','DO','HE','ME','AM','AL','EL','DA','DI','DU','VAN','OX']);
const word = w => { const m = w.match(/^([^A-Za-z0-9]*)(.*?)([^A-Za-z0-9.]*)$/), [, a, core, z] = m, u = core.toUpperCase();
  if (KEEP[u]) return a + KEEP[u] + z; if (/^[A-Z]{2,4}$/.test(u) && !/[AEIOUY]/.test(u)) return a + u + z; if (/^[A-Z]{2}$/.test(u) && !TWO.has(u)) return a + u + z; if (/^([A-Z]\.){2,}$/.test(u)) return a + u + z;
  return w.toLowerCase().replace(/(^|[-'(\u2019/])([a-z0-9])/g, (m, a, b) => a + b.toUpperCase()).replace(/^Mc([a-z])/, (m, a) => 'Mc' + a.toUpperCase()); };
const tc = s => String(s || '').split(' ').map(word).join(' ').replace(/\b(And|Of|The|For|In|At|On|Upon|Under)\b(?!$)/g, (m, w, i) => i === 0 ? m : m.toLowerCase()).replace(/^(.)/, c => c.toUpperCase());
const slugify = s => s.toLowerCase().replace(/&/g, ' and ').replace(/['\u2019]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const gb = n => Number(n).toLocaleString('en-GB');
const plural = (n, a, b = a + 's') => `${gb(n)} ${n === 1 ? a : b}`;
const andList = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const yrsSince = d => { if (!d) return null; const t = new Date(d + 'T12:00:00Z'); let y = NOW.getUTCFullYear() - t.getUTCFullYear(); if (NOW < new Date(Date.UTC(NOW.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()))) y--; return y; };
const ageTxt = d => { const y = yrsSince(d); return y == null ? '' : y < 1 ? 'under a year' : plural(y, 'year'); };
const past = d => d && d < ISO;
const strip = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== null && v !== undefined && v !== false));
const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

// ---------- firms ----------
const SIC = {'69102':'Solicitors', '69101':'Barristers at law', '69109':'Other legal activities', '69201':'Accounting and auditing', '69202':'Bookkeeping', '69203':'Tax consultancy', '70229':'Management consultancy', '70100':'Head office activities', '64209':'Holding company', '64205':'Financial services holding company', '68100':'Buying and selling own real estate', '68209':'Letting and operating of own or leased real estate', '68310':'Real estate agencies', '74909':'Other professional activities', '82990':'Other business support services', '82110':'Combined office administrative services', '84230':'Justice and judicial activities', '85590':'Other education', '96090':'Other service activities', '99999':'Dormant company', '66190':'Other financial services', '66220':'Insurance agents and brokers', '78109':'Employment agencies', '94990':'Other membership organisations'};
const TYPE = {'Private Limited Company':'Limited company', 'Limited Liability Partnership':'LLP', 'Public Limited Company':'Public limited company', 'PRI/LBG/NSC (Private, Limited by guarantee, no share capital, use of \'Limited\' exemption)':'Company limited by guarantee', 'PRI/LTD BY GUAR/NSC (Private, limited by guarantee, no share capital)':'Company limited by guarantee', 'Private Unlimited Company':'Unlimited company', 'Community Interest Company':'Community interest company', 'Charitable Incorporated Organisation':'Charitable incorporated organisation', 'Scottish Charitable Incorporated Organisation':'Charitable incorporated organisation'};
const typeOf = r => TYPE[r.cat] || r.cat || 'Company';
const ACC = {'GROUP':['Group accounts', 6], 'FULL':['Full accounts', 5], 'MEDIUM':['Medium company accounts', 4], 'AUDITED ABRIDGED':['Audited abridged accounts', 3], 'SMALL':['Small company accounts', 3], 'UNAUDITED ABRIDGED':['Abridged accounts', 2], 'TOTAL EXEMPTION FULL':['Small company accounts (exempt from audit)', 2], 'TOTAL EXEMPTION SMALL':['Small company accounts (exempt from audit)', 2], 'AUDIT EXEMPTION SUBSIDIARY':['Subsidiary accounts (exempt from audit)', 2], 'FILING EXEMPTION SUBSIDIARY':['Subsidiary (exempt from filing)', 2], 'PARTIAL EXEMPTION':['Partial exemption accounts', 2], 'MICRO ENTITY':['Micro-entity accounts', 1], 'DORMANT':['Dormant accounts', 0], 'NO ACCOUNTS FILED':['No accounts filed yet', 0], 'ACCOUNTS TYPE NOT AVAILABLE':['Accounts type not shown', 1], 'INITIAL':['Initial accounts', 1], 'INTERIM':['Interim accounts', 1]};
const accOf = r => ACC[(r.acc.cat || '').toUpperCase()] || [r.acc.cat ? tc(r.acc.cat) + ' accounts' : 'No accounts filed yet', r.acc.cat ? 1 : 0];
const WALES_PC = /^(CF|SA|NP|LL|LD)\d/;
const nationOf = r => /^(SC|SO|SL|SF|SG|SP|SA|SE|SZ|SR)/.test(r.n) && !/^SE\d/.test(r.n) ? 'Scotland' : /^(NI|NC|NF|NL|NO|NP|NR|NZ|R0)/.test(r.n) ? 'Northern Ireland' : WALES_PC.test((r.addr[4] || '').toUpperCase()) || /^(WALES|CYMRU)$/i.test(r.country || '') ? 'Wales' : 'England';
const NAT = {England:'E', Scotland:'S', Wales:'W', 'Northern Ireland':'N'};
const REG = {
  England: ['Solicitors Regulation Authority', 'https://www.sra.org.uk/consumers/register/', 'the SRA\u2019s register of solicitors and firms'],
  Wales: ['Solicitors Regulation Authority', 'https://www.sra.org.uk/consumers/register/', 'the SRA\u2019s register of solicitors and firms'],
  Scotland: ['Law Society of Scotland', 'https://www.lawscot.org.uk/find-a-solicitor/', 'the Law Society of Scotland\u2019s Find a Solicitor'],
  'Northern Ireland': ['Law Society of Northern Ireland', 'https://www.lawsoc-ni.org/', 'the Law Society of Northern Ireland'],
};
const kindOf = k => ({individual:'Person', 'corporate-entity':'Company', 'legal-person':'Legal person', 'super-secure':'Details protected'}[k] || null);
const ctl = s => { const p = s.match(/(\d+)-to-(\d+)-percent/), r = p ? `${p[1]}\u2013${p[2]}%` : '';
  if (/^ownership-of-shares/.test(s)) return `Owns ${r} of shares`; if (/^voting-rights/.test(s)) return `Holds ${r} of voting rights`;
  if (/^right-to-share-surplus-assets/.test(s)) return `Entitled to ${r} of surplus assets`; if (/^right-to-appoint-and-remove-directors/.test(s)) return 'Can appoint and remove directors';
  if (/^right-to-appoint-and-remove-members/.test(s)) return 'Can appoint and remove members'; if (/^right-to-appoint-and-remove-person/.test(s)) return 'Can appoint and remove managers';
  if (/significant-influence-or-control/.test(s)) return 'Significant influence or control'; return s.replace(/-/g, ' '); };
// left out: nominee, trustee and secretarial companies (vehicles, not firms); dormant companies; and, among name matches, bodies that aren't law firms
const SHELL = /\b(NOMINEES?|TRUSTEES?|TRUST CORPORATION|SECRETARIES|SECRETARIAL|REGISTRARS?)\b/i;
const NOT_FIRM = /\b(ASSOCIATION|SOCIETY|BENEVOLENT|SOFTWARE|PROPERT(Y|IES)|INDEMNITY|INSURANCE|FUND|CHARITY|CLUB|ACADEMY|TRAINING|RECRUITMENT|SEARCH(ES|ERS))\b/i;
const LAWNAME = /\b(SOLICITORS?|LAW|LAWYERS|LEGAL|LLP|ADVOCATES|NOTARIES|ATTORNEYS)\b/i;
const NOT_LAW_BODY = /\b(REGULATION AUTHORITY|LAW SOCIETY|LEGAL OMBUDSMAN|BAR COUNCIL|DISCIPLINARY TRIBUNAL)\b/i;
const ownerName = o => o.kind === 'individual' ? o.name.replace(/\s+/g, ' ') : tc(o.name);

const F = RAW.map(r => {
  const nm = tc(r.name), town = tc(r.addr[2] || r.addr[3] || ''), pc = (r.addr[4] || '').toUpperCase(), nation = nationOf(r);
  const allOwn = (PSC[r.n] || []).filter(o => kindOf(o.kind) && o.name);
  const own = allOwn.filter(o => !o.ceased), exOwn = allOwn.filter(o => o.ceased);
  const fin = Object.entries(ACCTS[r.n] || {}).filter(([d]) => d <= ISO).sort((a, z) => a[0].localeCompare(z[0])).map(([d, v]) => ({d, ...v}));
  const web = WEBD[r.n] && WEBD[r.n].url ? WEBD[r.n] : null;
  const stmt = (PSC[r.n] || []).find(o => o.statement);
  const st = r.st === 'Active' ? (past(r.acc.due) || past(r.cs.due) ? 'od' : 'ok') : /strike off/i.test(r.st) ? 'so' : 'ins';
  const [accL, accR] = accOf(r);
  const ck = {
    active: r.st === 'Active',
    acc: !!r.acc.due && !past(r.acc.due),
    cs: !!r.cs.due && !past(r.cs.due),
    trade: accR > 0 && !!r.acc.last,
    age: (yrsSince(r.inc) ?? 0) >= 3,
    own: own.length > 0,
  };
  const out = SHELL.test(r.name) ? 'shell' : NOT_LAW_BODY.test(r.name) ? 'not-firm' : r.why !== 'sic' && NOT_FIRM.test(r.name) ? 'not-firm' : (r.acc.cat || '').toUpperCase() === 'DORMANT' ? 'dormant' : '';
  const emp = [...fin].reverse().find(x => x.emp != null);
  return {...r, nm, town, pc, nation, own, exOwn, fin, web, emp: emp ? emp.emp : null, empD: emp ? emp.d : null, stmt, stKey: st, accL, accR, ck, sc: Object.values(ck).filter(Boolean).length, yrs: yrsSince(r.inc), out};
});
// slugs: the firm's name, with the company number added where two names collide
{ const seen = {}; for (const f of F) { const s = slugify(f.nm) || f.n.toLowerCase(); seen[s] = (seen[s] || 0) + 1; }
  for (const f of F) { const s = slugify(f.nm) || f.n.toLowerCase(); f.slug = seen[s] > 1 ? s + '-' + f.n.toLowerCase() : s; } }
const BYN = Object.fromEntries(F.map(f => [f.n, f]));
// ranking: bigger accounts first, then checks passed, then the longest record
const rank = f => f.accR * 100 + f.sc * 10 + Math.min(9, Math.floor((f.yrs || 0) / 5));
const LIVE = F.filter(f => f.stKey !== 'ins' && !f.out);
const RANKED = [...LIVE].sort((a, z) => rank(z) - rank(a) || (a.inc || '9').localeCompare(z.inc || '9') || a.nm.localeCompare(z.nm));
// The claude.ai preview holds at most 512 files, so it builds pages for the best-documented firms only. Production builds every firm.
const PREVIEW_FIRMS = 340, PREVIEW_TOWNS = 48;
const PAGED = new Set(MODE === 'prod' ? LIVE : RANKED.filter(f => f.stKey === 'ok').map(f => [f, rank(f) + (f.web ? 150 : 0) + (f.fin.length ? 40 : 0)]).sort((a, z) => z[1] - a[1]).slice(0, PREVIEW_FIRMS).map(x => x[0]));
const hasPage = f => PAGED.has(f);
// towns: by registered office post town; spelling variants (Stoke-on-Trent, Stoke on Trent) share the commonest spelling
{ const key = t => t.toLowerCase().replace(/[-\s]+/g, ' '), by = {};
  for (const f of F) if (f.town) ((by[key(f.town)] ||= {})[f.town] = (by[key(f.town)][f.town] || 0) + 1);
  for (const f of F) if (f.town) { const v = by[key(f.town)]; f.town = Object.keys(v).sort((a, z) => v[z] - v[a])[0]; } }
const TOWNS = {};
for (const f of LIVE) if (f.town) (TOWNS[f.town] ||= []).push(f);
const TOWN_LIST = Object.entries(TOWNS).sort((a, z) => z[1].length - a[1].length || a[0].localeCompare(z[0]));
const TOWN_MIN = 3, TOWN_ROWS = 250;
const TOWN_PAGED = new Set((MODE === 'prod' ? TOWN_LIST.filter(([, l]) => l.length >= TOWN_MIN) : TOWN_LIST.slice(0, PREVIEW_TOWNS)).map(([t]) => t));
const townSlug = t => slugify(t);
const STL = {ok:['', 'Active'], od:[' warn', 'Filings overdue'], so:[' warn', 'Strike-off proposed'], ins:[' off', 'Not trading']};
const stLabel = f => f.stKey === 'ins' ? f.st : STL[f.stKey][1];
const mono = f => f.nm.replace(/^The /i, '').split(/[\s&]+/).filter(w => /^[A-Za-z0-9]/.test(w) && !/^(Ltd|Limited|LLP|PLC|Solicitors?|And|Co|Law|Legal|Lawyers)$/i.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || f.nm[0].toUpperCase();

// ---------- money, areas, socials, timeline ----------
const money = v => { if (v == null) return ''; const a = Math.abs(v), s = v < 0 ? '\u2212' : ''; return s + '\u00A3' + (a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'm' : a >= 1e3 ? Math.round(a / 1e3) + 'k' : gb(a)); };
const shortD = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'});
const AREA = {conveyancing:'Conveyancing', family:'Family and divorce', wills:'Wills and probate', trusts:'Trusts and private client', injury:'Personal injury', clinneg:'Clinical negligence', employment:'Employment', immigration:'Immigration', crime:'Criminal defence', commprop:'Commercial property', corporate:'Corporate and commercial', disputes:'Disputes and litigation', housing:'Housing', ip:'Intellectual property', insolvency:'Insolvency', cop:'Court of Protection', tax:'Tax', education:'Education', agri:'Agriculture and rural', regulatory:'Regulatory', mental:'Mental health', care:'Community care', sport:'Sports law', media:'Media and defamation', construction:'Construction'};
const SOCN = {li:['LinkedIn', 'in'], fb:['Facebook', 'facebook'], x:['X', 'x'], ig:['Instagram', 'instagram'], yt:['YouTube', 'youtube'], tt:['TikTok', 'tiktok']};
const socIco = k => SOCN[k][1] === 'in' ? '<b class="lin" aria-hidden="true">in</b>' : `<i class="bi bi-${SOCN[k][1]}" aria-hidden="true"></i>`;
const socHandle = (k, u) => decodeURIComponent(u.replace(/^https?:\/\/(www\.)?[^/]+\//, '').replace(/^(company|school|showcase)\//, '').replace(/\/$/, ''));
const EVT = {
  listed: e => 'Added to the register data', delisted: e => 'No longer on the register data', renamed: e => `Renamed from ${tc(e.a)}`, status: e => `Status changed to \u201C${e.b}\u201D`,
  moved: e => `Registered office moved${e.b ? ' to ' + tc(e.b.replace(/ [A-Z0-9]+ [A-Z0-9]+$/, '')) + ' ' + (e.b.match(/[A-Z0-9]+ [A-Z0-9]+$/) || [''])[0] : ''}`, accounts: e => `Filed accounts made up to ${shortD(e.b)}`, 'accounts-type': e => `Accounts type changed to ${(ACC[e.b] || [e.b])[0].toLowerCase()}`,
  statement: e => 'Filed a confirmation statement', sic: e => `Business code changed to ${e.b || 'none'}`, 'owner-added': e => `New owner on record: ${e.b}`, 'owner-removed': e => `${e.a} no longer listed as an owner`,
  'web-found': e => `Website found: ${e.b}`, 'web-moved': e => `Website moved to ${e.b}`, 'office-seen': e => `Office postcode ${e.b} listed on its website`, 'office-gone': e => `Office postcode ${e.a} no longer on its website`,
  'area-added': e => `Website now lists ${(AREA[e.b] || e.b).toLowerCase()}`, 'social-added': e => `${(SOCN[e.a] || [e.a])[0]} account linked from its website`,
};
const EV_BY = {}; for (const e of EVENTS) (EV_BY[e.n] ||= []).push(e);

// ---------- links ----------
const linker = depth => p => {
  const [pq, h] = p.split('#'); const hs = h ? '#' + h : '';
  const [u, q] = pq.split('?'); const qs = q ? '?' + q : '';
  if (MODE === 'prod') return '/' + u + qs + hs;
  return '../'.repeat(depth) + (u === '' || u.endsWith('/') ? u + 'index.html' : u) + qs + hs;
};
const firmPath = f => `firms/${f.slug}/`;
const townPath = t => `solicitors-in/${townSlug(t)}/`;
const chUrl = n => 'https://find-and-update.company-information.service.gov.uk/company/' + n;

// ---------- checks ----------
const CHECKS = [
  ['active', 'Active on the register', f => f.ck.active ? 'Companies House lists it as active.' : `Companies House lists it as \u201C${f.st.toLowerCase()}\u201D.`],
  ['acc', 'Accounts filed on time', f => f.acc.due ? (f.ck.acc ? `Next accounts due by ${longD(f.acc.due)}.` : `Accounts were due by ${longD(f.acc.due)} and are shown as overdue.`) : 'No accounts due date on the register.'],
  ['cs', 'Confirmation statement up to date', f => f.cs.due ? (f.ck.cs ? `Next statement due by ${longD(f.cs.due)}.` : `The statement was due by ${longD(f.cs.due)} and is shown as overdue.`) : 'No confirmation statement date on the register.'],
  ['trade', 'Files trading accounts', f => !f.acc.last ? 'No accounts filed yet.' : f.accR > 0 ? `Last accounts: ${f.accL.toLowerCase()}, made up to ${longD(f.acc.last)}.` : `Last accounts were filed as ${f.accL.toLowerCase()}.`],
  ['age', 'Trading for 3 years or more', f => f.inc ? `Incorporated ${longD(f.inc)}, ${ageTxt(f.inc)} ago.` : 'No incorporation date on the register.'],
  ['own', 'Owners on record', f => f.own.length ? `${plural(f.own.length, 'person or company', 'people or companies')} with significant control named.` : f.stmt ? 'A statement is filed instead of naming owners.' : 'No people with significant control on record.'],
];
const BADGE_MIN = 5;
const scPill = (sc, long = false) => sc == null ? '<span class="na">\u2014</span>' : `<span class="scp s${sc}" title="${NAME} checks: ${sc} of 6 passed">${long ? `${sc} of 6 passed` : `${sc}/6`}</span>`;
const BADGE_MONTH = NOW.toLocaleDateString('en-GB', {month:'short', year:'numeric', timeZone:'UTC'});
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';

// ---------- icons ----------
const ICO = {
  home:'<path d="M12 3.2 2.6 11a1 1 0 0 0 1.3 1.5l.6-.5V20a1.5 1.5 0 0 0 1.5 1.5h3.5v-6h5v6H18A1.5 1.5 0 0 0 19.5 20v-8l.6.5a1 1 0 0 0 1.3-1.5z"/>',
  grid:'<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
  pin:'<path fill-rule="evenodd" d="M12 2a7.5 7.5 0 0 0-7.5 7.5c0 5.3 6.2 11.6 6.9 12.3a.9.9 0 0 0 1.2 0c.7-.7 6.9-7 6.9-12.3A7.5 7.5 0 0 0 12 2zm0 4.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"/>',
  info:'<path fill-rule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-1.3 8.5v7h2.6v-7zm1.3-4.3a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z"/>',
  pulse:'<path d="M2 12.5h4.2l2.3-6 4 12.5 3-9.2 1.6 2.7H22v2.2h-5.9l-.9-1.5-3.2 9.8L8.4 10.8 7.6 14.7H2z"/>',
  scale:'<path d="M11 3h2v2.1l5.5 1.4 2.4 6.3A3.5 3.5 0 0 1 18 15a3.5 3.5 0 0 1-2.9-2.2l2.1-5.4L13 6.3V19h4v2H7v-2h4V6.3L6.8 7.4l2.1 5.4A3.5 3.5 0 0 1 6 15a3.5 3.5 0 0 1-2.9-2.2l2.4-6.3L11 5.1zM6 8.6l-1.4 3.7h2.8zm12 0-1.4 3.7h2.8z"/>',
};
const ico = k => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICO[k]}</svg>`;
const MODEBTN = `<button class="mode" id="mode" title="Light or dark mode" type="button" aria-label="Switch to dark mode"><svg class="moon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.6 14.3a.9.9 0 0 0-1.2-1A7.5 7.5 0 0 1 10.7 4.6a.9.9 0 0 0-1-1.2A9 9 0 1 0 20.6 14.3z"/></svg><svg class="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="currentColor" stroke="none"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></button>`;
const ICON_ATTR = `alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onload="if(this.naturalWidth<24){this.remove()}else{this.parentNode.classList.add('hf')}" onerror="this.remove()"`;
const iconOf = f => f.web && (f.web.icon || f.web.logo) || '';
const monoSpan = (f, cls = 'mono') => `<span class="${cls}${mono(f).length > 3 ? ' m4' : ''}">${esc(mono(f))}${iconOf(f) ? `<img src="${esc(iconOf(f))}" ${ICON_ATTR}>` : ''}</span>`;

// ---------- layout ----------
const CSS = ['src/base.css', 'src/blog.css', 'src/dash.css', 'src/theme.css', 'src/spacing.css', 'src/shell.css', 'src/pulse.css', 'src/pages.css', 'src/law.css'].map(f => fs.readFileSync(f, 'utf8')).join('\n');
const nav = (L, active) => `<header class="nav"><div class="wrap">
<a class="brand" href="${L('')}" aria-label="${NAME} home">${NAME}</a>
<nav class="links" aria-label="Main"><a href="${L('directory/')}"${active === 'dir' ? ' aria-current="page"' : ''}>Directory</a><a href="${L('solicitors-in/')}"${active === 'towns' ? ' aria-current="page"' : ''}>By town</a><a href="${L('changes/')}"${active === 'changes' ? ' aria-current="page"' : ''}>Market moves</a><a href="${L('about/')}"${active === 'about' ? ' aria-current="page"' : ''}>About the data</a></nav>
<a class="spons" href="mailto:${EMAIL}?subject=Claim%20a%20listing">Claim your firm</a><button class="mbtn" id="mbtn" type="button" aria-label="Menu" aria-expanded="false" aria-controls="mnav"><svg class="i-open" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="5.5" width="18" height="2.6" rx="1"/><rect x="3" y="10.7" width="18" height="2.6" rx="1"/><rect x="3" y="15.9" width="18" height="2.6" rx="1"/></svg><svg class="i-close" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="2.5" y="10.7" width="19" height="2.6" rx="1" transform="rotate(45 12 12)"/><rect x="2.5" y="10.7" width="19" height="2.6" rx="1" transform="rotate(-45 12 12)"/></svg></button></div>
<nav class="mnav" id="mnav" aria-label="Mobile"><div class="wrap">
<a href="${L('directory/')}">Directory <span aria-hidden="true">\u203A</span></a><a href="${L('solicitors-in/')}">Law firms by town <span aria-hidden="true">\u203A</span></a><a href="${L('about/')}">About the data <span aria-hidden="true">\u203A</span></a>
<p class="nh">Biggest towns</p><div class="cats">${TOWN_LIST.filter(([t]) => TOWN_PAGED.has(t)).slice(0, 8).map(([t]) => `<a href="${L(townPath(t))}">Solicitors in ${esc(t)} <span aria-hidden="true">\u203A</span></a>`).join('')}</div>
</div></nav></header>`;
const footer = (L, shell) => `${shell ? '' : `<footer class="foot2"><div class="wrap">
<div><p class="nh">Directory</p><ul><li><a href="${L('directory/')}">All law firms</a></li>${Object.keys(NAT).map(n => `<li><a href="${L('directory/?nat=' + NAT[n])}">${esc(n)}</a></li>`).join('')}</ul></div>
<div><p class="nh">Biggest towns</p><ul>${TOWN_LIST.filter(([t]) => TOWN_PAGED.has(t)).slice(0, 8).map(([t]) => `<li><a href="${L(townPath(t))}">Solicitors in ${esc(t)}</a></li>`).join('')}</ul></div>
<div><p class="nh">Biggest firms</p><ul>${RANKED.filter(hasPage).slice(0, 8).map(f => `<li><a href="${L(firmPath(f))}">${esc(f.nm)}</a></li>`).join('')}</ul></div>
<div><p class="nh">About</p><ul><li><a href="${L('about/')}">About the data</a></li><li><a href="${L('about/#checks')}">How the checks work</a></li><li><a href="mailto:${EMAIL}?subject=Claim%20a%20listing">Claim a listing</a></li></ul></div>
</div></footer>`}
<div class="foot"><div class="wrap">${shell ? '' : MODEBTN}<span>${NAME}, the UK law firm directory. Company data from the Companies House register (${esc(SYNC)} snapshot). Contains public sector information licensed under the Open Government Licence v3.0. Not legal advice, and not a register of regulated firms.</span></div></div>`;
const ORG_ID = SITE + '/#org', WEB_ID = SITE + '/#website';
const graphLD = ({canon, title, desc, main, crumbs}) => ld => {
  const nodes = ld.map(({['@context']: _, ...n}) => n);
  const site = {'@type':'WebSite', '@id':WEB_ID, name:NAME, url:SITE + '/', inLanguage:'en-GB', publisher:{'@id':ORG_ID}};
  const org = {'@type':'Organization', '@id':ORG_ID, name:NAME, url:SITE + '/', logo:{'@type':'ImageObject', url:SITE + '/assets/icon.svg'}, description:'Directory of UK law firms built from the Companies House register.'};
  const web = {'@type':'WebPage', '@id':canon + '#webpage', url:canon, name:title, description:desc, inLanguage:'en-GB', isPartOf:{'@id':WEB_ID}, publisher:{'@id':ORG_ID}, dateModified:ISO, ...(crumbs ? {breadcrumb:{'@id':canon + '#breadcrumb'}} : {}), ...(main ? {mainEntity:{'@id':main}, about:{'@id':main}} : {})};
  const out = [];
  for (const n of nodes) {
    if (n['@type'] === 'WebSite') Object.assign(site, n, {'@id':WEB_ID});
    else if (n['@type'] === 'CollectionPage') Object.assign(web, n, {'@type':'CollectionPage', '@id':canon + '#webpage', url:canon});
    else if (n['@type'] === 'BreadcrumbList') out.push({...n, '@id':canon + '#breadcrumb'});
    else out.push(n);
  }
  return {'@context':'https://schema.org', '@graph':JSON.parse(JSON.stringify([org, site, web, ...out]))};
};
const crumbLD = items => ({'@context':'https://schema.org', '@type':'BreadcrumbList', itemListElement:items.map(([n, u], i) => ({'@type':'ListItem', position:i + 1, name:n, item:SITE + '/' + u}))});
const crumbBar = (L, crumbs) => `<nav class="crumbs" aria-label="Breadcrumb"><ol>${[['Home', ''], ...crumbs].map(([n, u], i, a) => i === a.length - 1 ? `<li aria-current="page"><span>${esc(n)}</span></li>` : `<li><a href="${L(u)}">${esc(n)}</a></li>`).join('')}</ol></nav>`;
const cur = (on, exact) => on ? ` aria-current="${exact ? 'page' : 'true'}"` : '';
const sideNav = (L, active, p) => `<nav class="anav" aria-label="Main"><a href="${L('')}"${cur(active === 'home', true)}>${ico('home')}Home</a><a href="${L('directory/')}"${cur(active === 'dir', p === 'directory/')}>${ico('grid')}Directory<em>${gb(LIVE.length)}</em></a><a href="${L('solicitors-in/')}"${cur(active === 'towns', p === 'solicitors-in/')}>${ico('pin')}By town<em>${gb(TOWN_PAGED.size)}</em></a><a href="${L('changes/')}"${cur(active === 'changes', true)}>${ico('pulse')}Market moves</a><a href="${L('about/')}"${cur(active === 'about', true)}>${ico('info')}About the data</a></nav>`;
const CLAIM = `<a class="sad" href="mailto:${EMAIL}?subject=Claim%20a%20listing"><small>For firms</small><b>Claim your listing</b>Add your website, logo and practice areas, or tell us if something is wrong.<span>Email us \u2192</span></a>`;
const SEARCH_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M10.5 2.5a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm0 2.7a5.3 5.3 0 1 0 0 10.6 5.3 5.3 0 0 0 0-10.6z"/><path d="M15.4 17.3l1.9-1.9 4.3 4.3a1.35 1.35 0 0 1-1.9 1.9z"/></svg>';
const shell = (L, active, p, body, crumbs) => `<a class="skip" href="#content">Skip to content</a>
<div class="appx">
<aside class="aside" id="side" aria-label="Site">
<div class="ah"><a class="brand" href="${L('')}" aria-label="${NAME} home">${NAME}</a><button type="button" class="sclose" id="sclose" aria-label="Close menu">\u00D7</button></div>
${sideNav(L, active, p)}
<nav class="sgrp" aria-label="Browse by nation"><div class="sgh">Browse</div>${Object.keys(NAT).map(n => `<a href="${L('directory/?nat=' + NAT[n])}">${esc(n)}<em>${gb(LIVE.filter(f => f.nation === n).length)}</em></a>`).join('')}</nav>
<nav class="sgrp" aria-label="Biggest towns"><div class="sgh">Biggest towns</div>${TOWN_LIST.filter(([t]) => TOWN_PAGED.has(t)).slice(0, 10).map(([t, l]) => `<a href="${L(townPath(t))}"${cur(p === townPath(t), true)}>${esc(t)}<em>${gb(l.length)}</em></a>`).join('')}</nav>
${CLAIM}
<div class="afoot">${MODEBTN}<span>Register snapshot ${esc(SYNC)}</span></div>
</aside>
<div class="scrim" id="scrim" hidden></div>
<div class="amain">
<header class="atop"><button type="button" class="fbtn" id="menu" aria-controls="side" aria-expanded="false" aria-label="Menu"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="5.5" width="18" height="2.6" rx="1"/><rect x="3" y="10.7" width="18" height="2.6" rx="1"/><rect x="3" y="15.9" width="18" height="2.6" rx="1"/></svg></button>
<form class="search asearch" role="search" action="${L('directory/')}" method="get">${SEARCH_ICON}<label class="vh" for="tq">Search law firms</label><input id="tq" name="q" type="search" placeholder="Search firms, company numbers, towns or postcodes" autocomplete="off"></form>
<a class="spons" href="mailto:${EMAIL}?subject=Claim%20a%20listing">Claim your firm</a></header>
${crumbs ? `<div class="cbar">${crumbBar(L, crumbs)}</div>` : ''}
<div class="pgc" id="content">
${/<main[\s>]/.test(body) ? body : `<main>${body}</main>`}
${footer(L, true)}
</div></div></div>`;
const SHELL_JS = `<script>{const s=document.getElementById('side'),k=document.getElementById('scrim'),m=document.getElementById('menu')||document.getElementById('fbtn'),c=document.getElementById('sclose');if(s&&k&&m&&c){const d=v=>{s.classList.toggle('open',v);k.hidden=!v;document.body.style.overflow=v?'hidden':'';m.setAttribute('aria-expanded',v);(v?c:m).focus()};m.addEventListener('click',()=>d(true));c.addEventListener('click',()=>d(false));k.addEventListener('click',()=>d(false));const a=document.getElementById('sapply');if(a)a.addEventListener('click',()=>d(false));document.addEventListener('keydown',e=>{if(e.key==='Escape'&&s.classList.contains('open'))d(false)});matchMedia('(min-width:981px)').addEventListener('change',e=>{if(e.matches&&s.classList.contains('open'))d(false)})}}</script>`;
const page = ({p, depth, title, desc, active, body, ld = [], scripts = '', type = 'website', robots = '', app = false, site = false, crumbs = null, main = null}) => {
  const L = linker(depth), canon = SITE + '/' + p;
  if (crumbs) ld = [...ld, crumbLD([['Home', ''], ...crumbs.map(([n, u], i) => [n, i === crumbs.length - 1 ? p : u.split('#')[0]])].filter((c, i, a) => a.findIndex(d => d[1] === c[1]) === i))];
  const graph = graphLD({canon, title, desc, main, crumbs: !!crumbs});
  return `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${MODE === 'preview' ? `<meta name="claude:search" content="${esc((NAME + ': ' + title + '. ' + desc).slice(0, 590))}">\n` : ''}<meta name="description" content="${esc(desc)}">
<meta name="robots" content="${robots || 'max-image-preview:large'}">
<link rel="canonical" href="${canon}">
<meta property="og:type" content="${type}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${canon}"><meta property="og:site_name" content="${NAME}"><meta property="og:locale" content="en_GB">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<script>try{document.documentElement.dataset.mode=localStorage.getItem('sd-mode')||'light'}catch(e){document.documentElement.dataset.mode='light'}</script>
<link rel="icon" href="${L('assets/icon.svg')}" type="image/svg+xml">
<link rel="stylesheet" href="${L('assets/site.css')}">
<script type="application/ld+json">${JSON.stringify(graph(ld)).replace(/</g, '\\u003c')}</script>
</head>
${site ? `<body class="site">
${nav(L, active)}
<main id="content">${body}</main>
${footer(L, false)}` : `<body class="app${app ? '' : ' shell'}">
${app ? body : shell(L, active, p, body, crumbs)}`}
<script>{const r=document.documentElement,b=document.getElementById('mode');if(b){const lab=()=>b.setAttribute('aria-label',r.dataset.mode==='dark'?'Switch to light mode':'Switch to dark mode');lab();b.addEventListener('click',()=>{r.dataset.mode=r.dataset.mode==='dark'?'light':'dark';lab();try{localStorage.setItem('sd-mode',r.dataset.mode)}catch(e){}})}}</script>
<script>{const b=document.getElementById('mbtn'),n=document.getElementById('mnav');if(b&&n){const set=o=>{b.setAttribute('aria-expanded',o);b.setAttribute('aria-label',o?'Close menu':'Menu');n.classList.toggle('open',o)};b.addEventListener('click',()=>set(b.getAttribute('aria-expanded')!=='true'));n.addEventListener('click',e=>{if(e.target.closest('a'))set(false)});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&n.classList.contains('open')){set(false);b.focus()}})}}</script>
${site ? '' : SHELL_JS}
${scripts}
</body>
</html>`;
};
const heroTiles = (list, on) => list.slice(0, 160).map((f, i) => `<span${on && on(f) ? ' class="on"' : ''}${i % 19 === 5 ? ' data-p' : ''}>${esc(mono(f))}</span>`).join('');
const statBar = st => `<div class="pbar"><dl class="pstats wrap">${st.map(([v, l]) => `<div><dt>${esc(l)}</dt><dd>${v}</dd></div>`).join('')}</dl></div>`;
const phero = ({kicker = '', h1, lede = '', stats = [], tiles = RANKED}) => `<header class="phero${stats.length ? ' hb' : ''}"><div class="ptiles" aria-hidden="true"><div>${heroTiles(tiles, f => f.accR >= 4)}</div></div><div class="wrap">
${kicker ? `<p class="pk"><i></i>${esc(kicker)}</p>` : ''}
<h1>${h1}</h1>${lede ? `<p class="pl">${lede}</p>` : ''}
</div>${stats.length ? statBar(stats) : ''}</header>`;
const kv = pairs => '<dl class="kv">' + pairs.filter(p => p[1]).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('') + '</dl>';
const statusPill = f => `<span class="pill"><span class="dot${STL[f.stKey][0]}"></span>${esc(stLabel(f))}</span>`;
const fname = (f, L, cls = 'nm') => hasPage(f) ? `<a class="${cls}" href="${L(firmPath(f))}">${esc(f.nm)}</a>` : `<span class="${cls}">${esc(f.nm)}</span>`;

// ---------- a table of firms (town pages) ----------
const firmTable = (list, L) => `<div class="tblw"><table class="tbl lawt"><thead><tr><th scope="col">Firm</th><th scope="col">Type</th><th scope="col">Founded</th><th scope="col">Checks</th><th scope="col">Status</th></tr></thead><tbody>${list.map(f => `<tr><td>${fname(f, L, 'bn')}<small>${esc(f.n)}${f.pc ? ' \u00B7 ' + esc(f.pc) : ''}</small></td><td>${esc(f.cat === 'Limited Liability Partnership' ? 'LLP' : 'Company')}</td><td>${f.inc ? esc(f.inc.slice(0, 4)) : '\u2014'}</td><td>${scPill(f.sc)}</td><td>${statusPill(f)}</td></tr>`).join('')}</tbody></table></div>`;

// ---------- directory ----------
function directory() {
  const depth = 1, L = linker(depth);
  const n = fn => gb(LIVE.filter(fn).length);
  const opt = (f, v, label, count, type = 'checkbox', checked = false) => `<label class="opt"><input type="${type}" name="${f}" data-f="${f}" value="${v}"${checked ? ' checked' : ''}><span>${esc(label)}</span><em>${count}</em></label>`;
  const llp = LIVE.filter(f => f.cat === 'Limited Liability Partnership').length;
  const body = `<div class="appx">
<aside class="aside" id="side" aria-label="Navigation and filters">
<div class="ah"><a class="brand" href="${L('')}" aria-label="${NAME} home">${NAME}</a><button type="button" class="sclose" id="sclose" aria-label="Close menu">\u00D7</button></div>
${sideNav(L, 'dir', 'directory/')}
<div class="sh"><p class="nh">Filters</p><button type="button" id="reset">Reset</button></div>
<div class="fg"><p class="nh">Nation</p>${[['', 'All'], ...Object.entries(NAT).map(([k, v]) => [v, k])].map(([v, l]) => opt('nat', v, l, v ? n(f => NAT[f.nation] === v) : gb(LIVE.length), 'radio', !v)).join('')}</div>
<div class="fg"><p class="nh">Status</p>${[['ok', 'Active'], ['od', 'Filings overdue'], ['so', 'Strike-off proposed']].map(([k, l]) => opt('st', k, l, n(f => f.stKey === k))).join('')}</div>
<div class="fg"><p class="nh">${NAME} checks</p>${[['', 'Any'], ['4', '4 or more'], ['5', '5 or more'], ['6', 'All 6']].map(([k, l]) => opt('sc', k, l, k ? n(f => f.sc >= +k) : gb(LIVE.length), 'radio', !k)).join('')}<a class="fgl" href="${L('about/#checks')}">How the checks work</a></div>
<div class="fg"><p class="nh">Type</p>${opt('ty', 'C', 'Limited company', n(f => f.cat !== 'Limited Liability Partnership'))}${opt('ty', 'L', 'LLP', gb(llp))}</div>
<div class="fg"><p class="nh">Accounts filed</p>${[['4', 'Medium, full or group'], ['2', 'Small'], ['1', 'Micro-entity'], ['0', 'Dormant or none']].map(([k, l]) => opt('sz', k, l, n(f => k === '4' ? f.accR >= 4 : k === '2' ? f.accR >= 2 && f.accR < 4 : k === '1' ? f.accR === 1 : f.accR === 0))).join('')}</div>
<div class="fg"><p class="nh">Practice area</p><select id="fpa" data-f="pa" aria-label="Practice area"><option value="">Any practice area</option>${Object.entries(AREA).map(([k, l]) => [k, l, LIVE.filter(f => f.web && f.web.areas && f.web.areas.includes(k)).length]).filter(x => x[2]).sort((a, z) => z[2] - a[2]).map(([k, l, c]) => `<option value="${k}">${esc(l)} (${gb(c)})</option>`).join('')}</select>${opt('web', '1', 'Website found', n(f => !!f.web))}<span class="fgl" style="display:block">From each firm\u2019s own website</span></div>
<div class="fg"><p class="nh">Firm age</p>${[['', 'Any'], ['a3', 'Under 3 years'], ['a10', '3 to 10 years'], ['a25', '10 to 25 years'], ['a99', '25 years or more']].map(([k, l]) => opt('age', k, l, k ? n(f => { const y = f.yrs ?? 0; return k === 'a3' ? y < 3 : k === 'a10' ? y >= 3 && y < 10 : k === 'a25' ? y >= 10 && y < 25 : y >= 25; }) : gb(LIVE.length), 'radio', !k)).join('')}</div>
${CLAIM}
<div class="afoot">${MODEBTN}<span>Register snapshot ${esc(SYNC)}</span></div>
<div class="sapply"><button type="button" class="btn" id="sapply">Show results</button></div>
</aside>
<div class="scrim" id="scrim" hidden></div>
<main class="amain">
<header class="atop"><button type="button" class="fbtn" id="fbtn" aria-controls="side"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.2 4h17.6a1 1 0 0 1 .8 1.6L15 14v5.4a1 1 0 0 1-.55.9l-3 1.5A1 1 0 0 1 10 20.9V14L2.4 5.6A1 1 0 0 1 3.2 4z"/></svg>Filters<b id="fcount" hidden></b></button>
<label class="search asearch" for="q">${SEARCH_ICON}<span hidden>Search</span><input id="q" type="search" placeholder="Search firms, company numbers, towns, postcodes or owners" autocomplete="off"></label>
<a class="spons" href="mailto:${EMAIL}?subject=Claim%20a%20listing">Claim your firm</a></header>
<div class="cbar">${crumbBar(L, [['Directory']])}</div>
${phero({kicker:'Directory', h1:'Every UK law firm on Companies House', lede:`${gb(LIVE.length)} law firms on the register: companies that list their business as solicitors, firms with \u201Csolicitors\u201D in their name, and LLPs whose names say law or legal. Search by name, company number, town, postcode or owner.`, stats:[[gb(LIVE.length), 'Law firms'], [gb(llp), 'LLPs'], [gb(TOWN_LIST.length), 'Towns'], [n(f => f.sc === 6), 'Pass all 6 checks']]})}
<div class="acontent">
<section class="panel" id="register" aria-label="Directory">
<div class="tb"><span class="cnt" id="cnt">${gb(LIVE.length)} firms</span><div class="chipsx" id="chips"></div><div class="tbc"><label class="tsel"><span class="tl">Sort</span> <select id="fs"><option value="rank:1">Biggest first</option><option value="name:1">A to Z</option><option value="t:1">Oldest first</option><option value="t:-1">Newest first</option><option value="sc:-1">Most checks passed</option><option value="town:1">Town</option></select></label></div></div>
<table class="dt lawd"><thead><tr><th class="c-b" scope="col">Firm</th><th class="c-rg" scope="col">Town</th><th class="c-yr" scope="col">Founded</th><th class="c-sz" scope="col">Accounts</th><th class="c-ck" scope="col">Checks</th><th class="c-st" scope="col">Status</th></tr></thead>
<tbody id="rows"><tr><td colspan="6" class="ld">Loading ${gb(LIVE.length)} firms\u2026</td></tr></tbody></table>
<div class="pf"><span id="showing"></span><div class="pager" id="pager"></div><a href="${L('solicitors-in/')}">Law firms by town \u2192</a></div>
</section>
<footer class="afooter"><a href="${L('')}">Home</a><a href="${L('about/')}">About the data</a><a href="mailto:${EMAIL}?subject=Claim%20a%20listing">Claim a listing</a><span>No firm pays to be listed. ${NAME} is not a regulator: check the SRA or Law Society register before you instruct a firm.</span></footer>
</div></main></div>`;
  const ld = [{'@context':'https://schema.org', '@type':'CollectionPage', mainEntity:{'@type':'ItemList', '@id':SITE + '/directory/#list', name:'UK law firms', numberOfItems:LIVE.length, itemListElement:RANKED.filter(hasPage).slice(0, 50).map((f, i) => ({'@type':'ListItem', position:i + 1, url:SITE + '/' + firmPath(f), name:f.nm}))}},
    {'@context':'https://schema.org', '@type':'Dataset', '@id':SITE + '/directory/#dataset', name:'UK law firms on the Companies House register', description:`${LIVE.length} UK law firms from the Companies House register: company number, type, status, incorporation date, registered office town and postcode, accounts type and filing dates, and people with significant control.`, url:SITE + '/directory/', creator:{'@id':ORG_ID}, publisher:{'@id':ORG_ID}, isAccessibleForFree:true, inLanguage:'en-GB', dateModified:ISO, spatialCoverage:{'@type':'Place', name:'United Kingdom'}, license:'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/', isBasedOn:['https://download.companieshouse.gov.uk/en_output.html']}];
  return page({p:'directory/', depth, app:true, crumbs:[['Directory']], title:`UK law firm directory: ${gb(LIVE.length)} firms with Companies House records`, desc:`Search ${gb(LIVE.length)} UK law firms and solicitors by name, town, postcode or company number. Status, owners, accounts and six checks for each, from Companies House.`, active:'dir', body, ld,
    scripts:`<script>window.SD={data:'${L('assets/firms.json')}',firm:${JSON.stringify(MODE === 'prod' ? ['/firms/', '/'] : ['../firms/', '/index.html'])},areas:${JSON.stringify(AREA)}}</script>\n<script src="${L('assets/dir.js')}"></script>`});
}

// ---------- home ----------
function home() {
  const depth = 0, L = linker(depth);
  const li = (f, i, v) => `<li>${i == null ? '' : `<span class="rn">${i + 1}</span>`}${monoSpan(f, 'tok')}${fname(f, L)}<span class="rv">${v}</span></li>`;
  const card = (k, h, d, list, more, cls = '') => `<article class="mc${cls}"><header><span class="k">${k}</span><h2>${h}</h2>${d ? `<p>${d}</p>` : ''}</header>${list}${more ? `<a class="more" href="${more[0]}">${more[1]} \u2192</a>` : ''}</article>`;
  const ul = items => `<ol class="rk">${items}</ol>`;
  const ok = LIVE.filter(f => f.inc);
  const biggest = RANKED.filter(f => f.stKey === 'ok' && hasPage(f)).slice(0, 10);
  const oldest = [...ok].filter(f => hasPage(f) && LAWNAME.test(f.name)).sort((a, z) => a.inc.localeCompare(z.inc)).slice(0, 10);
  const newest = [...ok].sort((a, z) => z.inc.localeCompare(a.inc)).slice(0, 10);
  const llps = RANKED.filter(f => f.cat === 'Limited Liability Partnership' && f.stKey === 'ok' && hasPage(f)).slice(0, 10);
  const nats = Object.keys(NAT).map(n => [n, LIVE.filter(f => f.nation === n).length]), natMax = Math.max(...nats.map(x => x[1]));
  const towns = TOWN_LIST.slice(0, 12);
  const all6 = LIVE.filter(f => f.sc === 6).length;
  const pct = (a, b) => Math.round(a / b * 100);
  // pulse: new law companies by year
  const Y2 = NOW.getUTCFullYear(), Y1 = Y2 - 10;
  const years = []; for (let y = Y1; y <= Y2; y++) years.push([y, ok.filter(f => +f.inc.slice(0, 4) === y).length]);
  const yMax = Math.ceil(Math.max(...years.map(v => v[1]), 1) / 50) * 50;
  const [, nNow] = years[years.length - 1], [, nPrev] = years[years.length - 2];
  const yTicks = [0, yMax / 3, yMax * 2 / 3, yMax].map(Math.round);
  const yrChart = `<figure class="yc" aria-labelledby="yc-t"><figcaption id="yc-t">New law firms by year</figcaption>
<div class="ycp" role="img" aria-label="Law firms still on the register by year incorporated, ${Y1} to ${Y2}: ${years.map(([y, n]) => y + ' ' + n).join(', ')}.">
<div class="ygr">${yTicks.slice().reverse().map(t => `<span>${gb(t)}</span>`).join('')}</div>
<div class="ycols">${years.map(([y, n], i) => `<div class="ycol${i === years.length - 1 ? ' now' : ''}" tabindex="0" data-tip="<b>${gb(n)}</b> firms incorporated in ${y}${i === years.length - 1 ? ' (to date)' : ''}"><i style="height:${(n / yMax * 100).toFixed(1)}%">${i >= years.length - 2 ? `<em>${gb(n)}</em>` : ''}</i><span>${i % 2 === 0 || i === years.length - 1 ? '\u2019' + String(y).slice(2) : ''}</span></div>`).join('')}</div>
</div>
<p class="ynote">Law firms still on the register, by year incorporated. ${gb(ok.filter(f => +f.inc.slice(0, 4) < Y1).length)} were set up before ${Y1}.</p>
<table class="vh"><caption>New law firms by year</caption><tr><th scope="col">Year</th><th scope="col">Firms</th></tr>${years.map(([y, n]) => `<tr><td>${y}</td><td>${n}</td></tr>`).join('')}</table></figure>`;
  const STN = [['ok', 'Active', 'sw-g'], ['od', 'Filings overdue', 'sw-w'], ['so', 'Strike-off proposed', 'sw-c']];
  const stc = STN.map(([k, l, c]) => [k, l, c, LIVE.filter(f => f.stKey === k).length]).filter(v => v[3] > 0);
  const stBar = `<div class="stb"><span class="sk">Register status of ${gb(LIVE.length)} firms</span><div class="seg" role="img" aria-label="${stc.map(v => v[1] + ' ' + v[3]).join(', ')}">${stc.map(([k, l, c, n]) => `<i class="${c}" style="flex:${n} 0 0" data-tip="<b>${gb(n)}</b> ${l.toLowerCase()}" tabindex="0"></i>`).join('')}</div><ul class="stl">${stc.map(([k, l, c, n]) => `<li><a href="${L('directory/?st=' + k)}"><i class="${c}"></i>${l}<b>${gb(n)}</b></a></li>`).join('')}</ul></div>`;
  const micro = LIVE.filter(f => f.accR === 1).length, big = LIVE.filter(f => f.accR >= 4).length;
  const young = ok.filter(f => (f.yrs ?? 0) < 3).length;
  const medY = [...ok].map(f => f.inc).sort()[ok.length >> 1];
  const owned = LIVE.filter(f => f.own.length), corpOwned = LIVE.filter(f => f.own.some(o => o.kind === 'corporate-entity')).length;
  const meter = (v, label) => `<span class="meter" role="img" aria-label="${label}"><i style="width:${v}%"></i></span>`;
  const finding = (fig, text, href, link, viz = '') => `<article class="fd"><b class="fig">${fig}</b><p>${text}</p>${viz}<a href="${href}">${link} \u2192</a></article>`;
  const findings = [
    finding(pct(micro, LIVE.length) + '%', `of UK law firms on the register file micro-entity accounts. ${pct(big, LIVE.length)}% file medium, full or group accounts.`, L('directory/?sz=4'), 'The biggest firms', meter(pct(micro, LIVE.length), pct(micro, LIVE.length) + '% file micro-entity accounts')),
    finding(pct(young, ok.length) + '%', `of law firms are under three years old. Half were set up after ${monYr(medY)}.`, L('directory/?sort=t:-1'), 'Newest firms', meter(pct(young, ok.length), pct(young, ok.length) + '% under three years old')),
    finding(pct(corpOwned, owned.length || 1) + '%', `of firms with owners on record are owned, at least in part, by another company rather than only by people.`, L('directory/?sort=rank:1'), 'Browse the directory', meter(pct(corpOwned, owned.length || 1), pct(corpOwned, owned.length || 1) + '% have a corporate owner')),
    finding(pct(all6, LIVE.length) + '%', `pass all six ${NAME} checks: active, filings on time, trading accounts, three years or more and owners on record.`, L('directory/?sc=6'), 'Firms passing all 6', meter(pct(all6, LIVE.length), pct(all6, LIVE.length) + '% pass all six')),
  ];
  const mv = moves(8);
  const cards = [
    card('Live', 'Market moves', 'The latest changes we\u2019ve seen on the register and firms\u2019 websites.', `<ol class="rk mvh">${mv.map(([d, f, t]) => `<li>${monoSpan(f, 'tok')}<span class="mvt">${fname(f, L)}<small>${esc(t)}</small></span><span class="rv">${esc(shortD(d).replace(/ \d{4}$/, ''))}</span></li>`).join('')}</ol>`, [L('changes/'), 'All market moves']),
    card('Size', 'Biggest law firms', 'Firms filing group, full or medium-sized accounts, then the most checks passed.', ul(biggest.map((f, i) => li(f, i, esc(f.town))).join('')), [L('directory/?sz=4'), 'All the biggest firms']),
    card('Since', 'Longest established', 'Law firms with the oldest records on the register.', ul(oldest.map((f, i) => li(f, i, 'since ' + esc(f.inc.slice(0, 4)))).join('')), [L('directory/?sort=t:1'), 'All by oldest']),
    card('Towns', 'Where law firms are based', 'Registered offices by post town.', `<ul class="bars">${towns.map(([t, l]) => `<li>${TOWN_PAGED.has(t) ? `<a href="${L(townPath(t))}">${esc(t)}</a>` : `<span>${esc(t)}</span>`}<span class="bar"><i style="width:${(l.length / towns[0][1].length * 100).toFixed(1)}%"></i></span><b>${gb(l.length)}</b></li>`).join('')}</ul>`, [L('solicitors-in/'), 'All towns']),
    card('LLPs', 'Biggest LLPs', 'Limited liability partnerships, the usual structure for larger firms.', ul(llps.map((f, i) => li(f, i, esc(f.town))).join('')), [L('directory/?ty=L'), 'All LLPs']),
    card('Nations', 'Across the UK', 'Law firms by nation of the registered office.', `<ul class="bars">${nats.map(([r, c]) => `<li><a href="${L('directory/?nat=' + NAT[r])}">${esc(r)}</a><span class="bar"><i style="width:${(c / natMax * 100).toFixed(1)}%"></i></span><b>${gb(c)}</b></li>`).join('')}</ul>`, null),
    `<a class="mc sp" href="mailto:${EMAIL}?subject=Claim%20a%20listing"><span class="k">For firms</span><h2>Claim your listing</h2><p>Add your website, practice areas and logo to your ${NAME} page, or tell us if something on it is wrong.</p><span class="more">Email us \u2192</span></a>`,
  ];
  const cols = [[], [], []]; cards.forEach((c, i) => cols[i % 3].push(c.replace(/^<(article|a) class="mc/, `<$1 style="order:${i}" class="mc`)));
  const tiles = RANKED.slice(0, 320).map((f, i) => `<span${f.accR >= 4 ? ' class="on"' : ''}${i % 23 === 7 ? ' data-p' : ''}>${esc(mono(f))}</span>`).join('');
  const tryQ = [RANKED[0] && RANKED[0].nm.split(' ')[0], 'Manchester', RANKED[3] && RANKED[3].n, 'LS1', 'Cardiff'].filter(Boolean);
  const body = `<section class="hero2"><div class="h2bg" aria-hidden="true"><div>${tiles}</div></div><div class="wrap"><div class="h2c">
<p class="live"><i></i>Register snapshot ${esc(SYNC)}</p>
<h1>Every UK law firm, checked against the register</h1>
<p class="lede">${gb(LIVE.length)} law firms from Companies House, with who owns them, how long they\u2019ve traded, whether their filings are on time and six plain checks for each.</p>
<form class="hsearch" action="${L('directory/')}" method="get" role="search" id="hs" data-idx="${L('assets/firms.json')}" data-dir="${L('directory/')}" data-firm="${MODE === 'prod' ? '/firms/' : 'firms/'}" data-end="${MODE === 'prod' ? '/' : '/index.html'}"><label class="search" for="hq">${SEARCH_ICON}<span hidden>Search</span><input id="hq" name="q" type="search" placeholder="Firm name, company number, town or postcode" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="hsug"></label><button class="btn" type="submit">Search</button><ul class="hsug" id="hsug" role="listbox" hidden></ul></form>
<div class="try"><span>Try</span>${tryQ.map(t => `<button type="button" data-q="${esc(t)}">${esc(t)}</button>`).join('')}</div>
</div>
<dl class="h2stats"><div><dt>Law firms</dt><dd>${gb(LIVE.length)}</dd></div><div><dt>LLPs</dt><dd>${gb(LIVE.filter(f => f.cat === 'Limited Liability Partnership').length)}</dd></div><div><dt>Owners on record</dt><dd>${gb(LIVE.reduce((s, f) => s + f.own.length, 0))}</dd></div><div><dt>${LIVE.some(f => f.web) ? 'Websites found' : 'Towns'}</dt><dd>${gb(LIVE.some(f => f.web) ? LIVE.filter(f => f.web).length : TOWN_LIST.length)}</dd></div><div><dt>Pass all 6 checks</dt><dd>${gb(all6)}</dd></div></dl>
</div></section>
<section class="hpz"><div class="wrap"><div class="hpzg">
<aside class="hpanel pulse" aria-label="Market pulse"><div class="ph2"><span class="k">Market pulse</span><a href="${L('directory/')}">Open the directory \u2192</a></div>
<div class="hero-fig"><b>${gb(nNow)}</b><p>new law firms incorporated in ${Y2} so far, against ${gb(nPrev)} in ${Y2 - 1}.</p></div>
${yrChart}
${stBar}
<div class="nums4"><div><b>${gb(LIVE.length)}</b><span>firms</span></div><div><b>${gb(owned.length)}</b><span>with owners named</span></div><div><b>${gb(big)}</b><span>file larger accounts</span></div><div><b>${gb(all6)}</b><span>pass all 6</span></div></div>
<div class="tip" id="tip" role="status" hidden></div>
</aside>
<section class="fresh" aria-labelledby="fresh-h"><div class="frh"><h2 id="fresh-h"><i></i>Newest on the register</h2><a href="${L('directory/?sort=t:-1')}">All newest \u2192</a></div><ol>${newest.slice(0, 5).map(f => `<li>${monoSpan(f, 'tok')}<span class="fn">${fname(f, L)}<small>${esc(f.town || f.nation)} \u00B7 ${esc(f.n)}</small></span><time datetime="${f.inc}">${esc(new Date(f.inc + 'T12:00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'}))}</time></li>`).join('')}</ol></section>
</div></div></section>
<section class="fds"><div class="wrap"><div class="fdh"><h2>What the register says</h2><p>Worked out from ${gb(LIVE.length)} law firm records and ${gb(LIVE.reduce((s, f) => s + f.own.length, 0))} owner records.</p></div><div class="fdg">${findings.join('')}</div></div></section>
<section class="mz"><div class="wrap"><div class="mcols">${cols.map(c => `<div class="mcol">${c.join('')}</div>`).join('')}</div></div></section>
<section class="data" id="data"><div class="wrap"><div>
<h2>About the data</h2>
<p>Every firm here comes from the Companies House register (${esc(SYNC)} snapshot). A company is included when it lists its business as solicitors (SIC code 69102) or has \u201Csolicitors\u201D in its name. LLPs can\u2019t file a business code, so an LLP is included when its name says law, lawyers, legal or solicitors.</p>
<p class="mute">Companies House doesn\u2019t say whether a firm is authorised to practise. Before you instruct a firm, check it on <a href="${REG.England[1]}" rel="noopener">the SRA register</a> in England and Wales, <a href="${REG.Scotland[1]}" rel="noopener">the Law Society of Scotland</a> or <a href="${REG['Northern Ireland'][1]}" rel="noopener">the Law Society of Northern Ireland</a>. Sole practitioners and traditional partnerships aren\u2019t on Companies House, so they aren\u2019t here yet.</p>
<p class="mute" style="margin-top:18px;font-size:14px">No firm pays to be listed. Nothing here is legal advice. <a href="${L('about/')}">How the data works</a></p>
</div>
<div class="suggest"><h3>Is this your firm?</h3><p class="mute" style="margin:0">Claim your listing to add your website, practice areas and logo, or tell us if something is wrong.</p><a class="btn" href="mailto:${EMAIL}?subject=Claim%20a%20listing">Email ${EMAIL}</a></div>
</div></section>`;
  const ld = [{'@context':'https://schema.org', '@type':'WebSite', description:'Directory of UK law firms built from the Companies House register.', potentialAction:{'@type':'SearchAction', target:{'@type':'EntryPoint', urlTemplate:SITE + '/directory/?q={search_term_string}'}, 'query-input':'required name=search_term_string'}}];
  return page({p:'', depth, site:true, title:`${NAME}: every UK law firm, checked against Companies House`, desc:`${gb(LIVE.length)} UK law firms and solicitors from Companies House: who owns them, how long they\u2019ve traded, whether filings are on time, and six checks for each.`, active:'home', body, ld, scripts:`<script src="${L('assets/home.js')}"></script>`});
}

// ---------- market moves ----------
// changes seen between pulls, plus firms newly incorporated in the last 90 days
function moves(limit = 400) {
  const cut = new Date(NOW.getTime() - 90 * 864e5).toISOString().slice(0, 10);
  const list = [];
  for (const e of EVENTS) { const f = BYN[e.n]; if (f && EVT[e.t] && !['statement', 'listed'].includes(e.t)) list.push([e.d, f, EVT[e.t](e), e.t]); }
  for (const f of LIVE) if (f.inc && f.inc >= cut) list.push([f.inc, f, `New ${isLLP(f) ? 'LLP' : 'law firm'} incorporated${f.town ? ' in ' + f.town : ''}`, 'new']);
  for (const f of LIVE) if (f.web && f.web.first && f.web.first >= cut && !EVENTS.some(e => e.n === f.n && e.t === 'web-found')) list.push([f.web.first, f, `Website found: ${f.web.host}`, 'web-found']);
  return list.sort((a, z) => z[0].localeCompare(a[0]) || a[1].nm.localeCompare(z[1].nm)).slice(0, limit);
}
function changesPage() {
  const depth = 1, L = linker(depth), list = moves(500);
  const byDay = {}; for (const m of list) (byDay[m[0]] ||= []).push(m);
  const n30 = list.filter(m => m[3] === 'new' && m[0] >= new Date(NOW.getTime() - 30 * 864e5).toISOString().slice(0, 10)).length;
  const kinds = {new:'New firms, last 90 days', 'owner-added':'New owners', status:'Status changes', renamed:'Renamed', moved:'Office moves', 'web-found':'Websites found'};
  const counts = Object.entries(kinds).map(([k, l]) => [l, list.filter(m => m[3] === k).length]).filter(x => x[1]).slice(0, 4);
  const body = `<main class="hp bpg">${phero({kicker:'Market moves', h1:'What\u2019s changing among UK law firms', lede:`New firms, closures, name changes, new owners, office moves and new websites, from the Companies House register and firms\u2019 own sites. ${NAME} compares every pull with the last, so this record grows every night.`, stats:[[gb(n30), 'New firms, last 30 days'], ...counts.map(([l, c]) => [gb(c), l])].slice(0, 4)})}
<div class="wrap" style="padding-top:var(--s)">${Object.entries(byDay).slice(0, 60).map(([d, ms]) => `<section class="card mvd"><header><h2 style="font-size:16px">${esc(longD(d))}</h2><span class="mute" style="font-size:13px">${plural(ms.length, 'change')}</span></header><ul class="mvl">${ms.map(([, f, t]) => `<li>${monoSpan(f, 'tok')}<span>${fname(f, L)}<small>${esc(t)}</small></span><em>${esc(f.town || f.nation)}</em></li>`).join('')}</ul></section>`).join('')}</div></main>`;
  return page({p:'changes/', depth, title:`UK law firm market moves: new firms, owners and changes`, desc:`New law firms, closures, renames, new owners, office moves and new websites across ${gb(LIVE.length)} UK law firms, updated every night from Companies House.`, active:'changes', body, crumbs:[['Market moves']]});
}

// ---------- firm pages ----------
const SECL = {score:'Checks', web:'Website', money:'Accounts', company:'Company', owners:'Owners', history:'Timeline', regulator:'Regulator', faq:'Quick answers'};
const secnav = main => {
  const ids = [...main.matchAll(/<section class="card" id="([a-z]+)"/g)].map(m => m[1]).filter((v, i, a) => SECL[v] && a.indexOf(v) === i);
  return `<nav class="secnav" id="secnav" aria-label="On this page"><a href="#overview">Overview</a>${ids.map(id => `<a href="#${id}">${SECL[id]}</a>`).join('')}<a href="#related">Nearby</a></nav>`;
};
const SECNAV_JS = `<script>{const n=document.getElementById('secnav');if(n){const L=[...n.querySelectorAll('a')],T=L.map(a=>document.getElementById(a.hash.slice(1))),now=()=>Date.now(),off=()=>64+n.offsetHeight+12;let raf=0,cur=-1,lock=0,hold=0,prog=0;
const mark=k=>{if(k===cur)return;cur=k;L.forEach((a,i)=>a.toggleAttribute('aria-current',i===k));const a=L[k];if(!a||n.scrollWidth<=n.clientWidth||now()<hold)return;const l=a.offsetLeft-24,r=a.offsetLeft+a.offsetWidth+24;if(l<n.scrollLeft||r>n.scrollLeft+n.clientWidth){prog=now()+700;n.scrollTo({left:Math.max(0,l),behavior:'smooth'})}};
const set=()=>{raf=0;if(now()<lock)return;const y=off()+4;let k=0;T.forEach((t,i)=>{if(t&&t.getBoundingClientRect().top<=y)k=i});if(innerHeight+scrollY>=document.documentElement.scrollHeight-2)k=L.length-1;mark(k)};
['touchstart','pointerdown','wheel'].forEach(e=>n.addEventListener(e,()=>{hold=now()+1500},{passive:true}));
n.addEventListener('scroll',()=>{if(now()>prog)hold=now()+1500},{passive:true});
L.forEach((a,i)=>a.addEventListener('click',e=>{const t=T[i];if(!t)return;e.preventDefault();lock=now()+1000;hold=0;mark(i);scrollTo({top:Math.max(0,Math.round(t.getBoundingClientRect().top+scrollY-off())),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});history.replaceState(null,'',a.hash)}));
addEventListener('scroll',()=>{if(!raf)raf=requestAnimationFrame(set)},{passive:true});set()}}</script>`;
const COPY_JS = `<script>document.addEventListener('change',e=>{const i=e.target.closest('input[name=bstyle]');if(i)i.closest('.bdg').querySelector('textarea').value=i.dataset.code});document.addEventListener('click',e=>{const b=e.target.closest('[data-copy]');if(!b)return;const t=b.parentNode.querySelector('textarea');t.select();(navigator.clipboard?navigator.clipboard.writeText(t.value):Promise.reject()).catch(()=>document.execCommand('copy')).finally(()=>{b.textContent='Copied';setTimeout(()=>b.textContent='Copy code',2000)})})</script>`;
const isLLP = f => f.cat === 'Limited Liability Partnership';
const why = f => f.why === 'sic' ? 'It lists its business with Companies House as solicitors (SIC code 69102).'
  : f.why === 'name' ? `Its name says solicitors. Its registered business code is ${f.sic.length ? f.sic.map(s => `${SIC[s] ? SIC[s].toLowerCase() : 'code'} (${s})`).join(' and ') : 'not shown'}.`
  : 'LLPs don\u2019t file a business code, so it is listed here because its name refers to legal services.';
function overview(f) {
  const p = [];
  p.push(`${f.nm} is ${isLLP(f) ? 'a limited liability partnership' : 'a ' + typeOf(f).toLowerCase()} on the Companies House register under number ${f.n}${f.inc ? `, incorporated on ${longD(f.inc)}` : ''}. ${why(f)}`);
  p.push(`Its registered office is in ${f.town ? f.town + ', ' : ''}${f.nation}${f.pc ? ` (${f.pc})` : ''}.${f.stKey === 'ok' ? ' The register lists it as active.' : f.stKey === 'od' ? ' The register lists it as active, with filings overdue.' : f.stKey === 'so' ? ' Companies House has proposed striking it off the register.' : ` The register shows it as \u201C${f.st.toLowerCase()}\u201D.`}`);
  if (f.acc.last) p.push(`Its last accounts were made up to ${longD(f.acc.last)} and filed as ${f.accL.toLowerCase()}.${f.acc.due ? ` The next accounts are due by ${longD(f.acc.due)}${past(f.acc.due) ? ', and are shown as overdue' : ''}.` : ''}`);
  else if (f.acc.due) p.push(`It hasn\u2019t filed accounts yet. Its first accounts are due by ${longD(f.acc.due)}.`);
  const corp = f.own.filter(o => o.kind === 'corporate-entity').map(o => ownerName(o));
  if (f.own.length) p.push(`${plural(f.own.length, 'person or company', 'people or companies')} with significant control ${f.own.length === 1 ? 'is' : 'are'} on record${corp.length ? `, including ${andList(corp.slice(0, 2))}${corp.length > 2 ? ` and ${corp.length - 2} more` : ''}` : ''}.`);
  else if (f.stmt) p.push('Instead of naming people with significant control, it has filed a statement with Companies House.');
  if (f.emp != null || (f.fin.length && f.fin[f.fin.length - 1].net != null)) { const L1 = f.fin[f.fin.length - 1]; p.push(`Its accounts show ${[f.emp != null && `an average of ${plural(f.emp, 'employee')} in the year to ${longD(f.empD)}`, L1.net != null && `net assets of ${money(L1.net)} at ${longD(L1.d)}`].filter(Boolean).join(' and ')}.`); }
  if (f.web) p.push(`Its website is ${f.web.host}${f.web.sra ? `, which gives its SRA number as ${f.web.sra}` : ''}${f.web.areas && f.web.areas.length ? ` and names ${andList(f.web.areas.slice(0, 5).map(a => (AREA[a] || a).toLowerCase()))}${f.web.areas.length > 5 ? ' among its services' : ''}` : ''}.${f.web.pcs && f.web.pcs.length > 1 ? ` It lists ${f.web.pcs.length} office postcodes.` : ''}`);
  const pass = CHECKS.filter(([k]) => f.ck[k]).map(([, l]) => l.toLowerCase()), miss = CHECKS.filter(([k]) => !f.ck[k]).map(([, l]) => l.toLowerCase());
  p.push(`It passes ${f.sc} of the 6 ${NAME} checks${pass.length ? ': ' + andList(pass) : ''}.${miss.length ? ` Not met: ${andList(miss)}.` : ''}`);
  if (f.prev && f.prev.length) p.push(`It was previously called ${andList(f.prev.slice(0, 3).map(x => tc(x.name) + (x.until ? ` (until ${x.until.slice(0, 4)})` : '')))}.`);
  return p;
}
const nearby = f => {
  const pool = (TOWNS[f.town] || []).filter(x => x !== f && hasPage(x));
  const pick = pool.map(x => [hash(f.n + x.n), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const more = pick.length >= 4 ? [] : RANKED.filter(x => x !== f && hasPage(x) && x.nation === f.nation && !pool.includes(x)).slice(0, 4 - pick.length);
  return [...pick.slice(0, 4), ...more];
};
function firmPage(f) {
  const depth = 2, L = linker(depth), reg = REG[f.nation];
  const W = f.web;
  const glance = [...(W ? [['Website', `<a href="${esc(W.url)}" rel="nofollow noopener">${esc(W.host)}</a>`]] : []), ['Company number', `<a href="${chUrl(f.n)}" rel="nofollow noopener">${esc(f.n)}</a>`], ['Type', esc(typeOf(f))], ['Town', esc(f.town || '\u2014')], ...(W && W.sra ? [['SRA number', esc(W.sra)]] : [['Nation', esc(f.nation)]]), ['Accounts', esc(f.accL)], ...(f.prev && f.prev.length && !W ? [['Previous name', esc(tc(f.prev[0].name))]] : [])];
  let main = '';
  // checks
  { const prof = SITE + '/' + firmPath(f), bs = SITE + '/badge/' + f.slug;
    const code = (file, d) => `<a href="${prof}" target="_blank" rel="noopener"><img src="${bs}${file}.svg" width="${d.w}" height="${d.h}" alt="Checked by ${NAME}"></a>`, cBar = code('', BAR), cSeal = code('-seal', SEAL);
    const args = {brand:f.nm, sc:f.sc, min:BADGE_MIN, month:BADGE_MONTH};
    const pic = (svg, file, d, cap) => `<img src="${MODE === 'preview' ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) : L('badge/' + f.slug + file + '.svg')}" width="${d.w}" height="${d.h}" alt="${cap} badge for ${esc(f.nm)}">`;
    main += `<section class="card" id="score"><header><h2 style="font-size:16px">${NAME} checks for ${esc(f.nm)}</h2>${scPill(f.sc, true)}</header>`
      + `<ul class="ckl">${CHECKS.map(([k, label, fact]) => `<li class="${f.ck[k] ? 'cy' : 'cn'}"><i>${f.ck[k] ? TICK : CROSS}</i><div><b>${esc(label)}</b><small>${esc(fact(f))}</small></div><span class="vh">${f.ck[k] ? 'Passed' : 'Not passed'}</span></li>`).join('')}</ul>`
      + `<p class="ckn">Six facts from the Companies House register, checked the same way for every firm. They don\u2019t show whether a firm is authorised to practise. <a href="${L('about/#checks')}">How the checks work</a></p>`
      + (f.sc >= BADGE_MIN ? `<details class="bdg" id="badge"><summary>Run ${esc(f.nm)}? Get the ${NAME} badge for your site</summary><div class="bdb"><p>Pick a style. The badge links to this page and updates by itself if the checks change.</p>`
        + `<div class="bdo" role="radiogroup" aria-label="Badge style"><label class="bdo-bar"><input type="radio" name="bstyle" checked data-code="${esc(cBar)}">${pic(badgeBar(args), '', BAR, 'Bar')}<span>Bar</span></label><label><input type="radio" name="bstyle" data-code="${esc(cSeal)}">${pic(badgeSeal(args), '-seal', SEAL, 'Seal')}<span>Seal</span></label></div>`
        + `<textarea readonly rows="3" aria-label="Badge code" spellcheck="false">${esc(cBar)}</textarea><button type="button" data-copy>Copy code</button></div></details>`
        : `<p class="ckn">Firms that pass ${BADGE_MIN} or more checks can add the ${NAME} badge to their website.</p>`) + `</section>`; }
  // website
  if (W) {
    const soc = Object.entries(W.soc || {}).filter(([k]) => SOCN[k]).sort((a, z) => Object.keys(SOCN).indexOf(a[0]) - Object.keys(SOCN).indexOf(z[0]));
    main += `<section class="card" id="web"><header><h2 style="font-size:16px">${esc(f.nm)}\u2019s website</h2><span class="mute" style="font-size:13px">Read ${esc(shortD(W.at))}</span></header>` + kv([
      ['Website', `<a href="${esc(W.url)}" rel="nofollow noopener">${esc(W.host)} \u2197</a>`],
      ['SRA number', W.sra ? `${esc(W.sra)} <span class="mute">\u00B7 as published on the site</span>` : (f.nation === 'England' || f.nation === 'Wales' ? '<span class="mute">Not found on the pages we read</span>' : '')],
      ['SRA badge', f.nation === 'England' || f.nation === 'Wales' ? (W.badge ? '<span class="yes">Shown on the site</span>' : '<span class="mute">Not found on the pages we read</span>') : ''],
      ['Offices listed', W.pcs && W.pcs.length ? `${plural(W.pcs.length, 'postcode')}: ${W.pcs.slice(0, 8).map(esc).join(', ')}${W.pcs.length > 8 ? '\u2026' : ''}` : ''],
      ['Careers page', W.careers ? `<a href="${esc(W.careers)}" rel="nofollow noopener">Open \u2197</a>` : ''],
    ]) + (W.areas && W.areas.length ? `<div class="chips"><span class="mute" style="font-size:13px;width:100%">Practice areas named on the site</span>${W.areas.map(a => `<span class="chip">${esc(AREA[a] || a)}</span>`).join('')}</div>` : '')
      + (soc.length ? `<ul class="socl">${soc.map(([k, u]) => `<li><span class="tok si">${socIco(k)}</span><div><a href="${esc(u)}" rel="nofollow noopener">${SOCN[k][0]}</a><small>${esc(socHandle(k, u))}</small></div></li>`).join('')}</ul>` : '')
      + `<p class="note">Found because the site shows company number ${esc(f.n)}. Facts read from the firm\u2019s own pages; practice areas are the services its menus and headings name. <a href="${L('about/#crawler')}">How we read websites</a></p></section>`;
  }
  // accounts figures
  if (f.fin.length) {
    const cols = [['emp', 'Employees', v => gb(v)], ['turn', 'Turnover', money], ['profit', 'Profit', money], ['net', 'Net assets', money], ['cash', 'Cash', money]].filter(([k]) => f.fin.some(r => r[k] != null));
    const rows = [...f.fin].reverse().slice(0, 6);
    const e = f.fin.filter(r => r.emp != null), n = f.fin.filter(r => r.net != null);
    const trend = [e.length > 1 ? (e[e.length - 1].emp === e[e.length - 2].emp ? `Average employees stayed at ${gb(e[e.length - 1].emp)} in the year to ${shortD(e[e.length - 1].d)}.` : `Average employees went from ${gb(e[e.length - 2].emp)} to ${gb(e[e.length - 1].emp)} in the year to ${shortD(e[e.length - 1].d)}.`) : '', n.length > 1 ? `Net assets ${n[n.length - 1].net >= n[n.length - 2].net ? 'rose' : 'fell'} from ${money(n[n.length - 2].net)} to ${money(n[n.length - 1].net)}.` : ''].filter(Boolean).join(' ');
    main += `<section class="card" id="money"><header><h2 style="font-size:16px">${esc(f.nm)} accounts</h2><span class="mute" style="font-size:13px">From filed accounts</span></header>${trend ? `<p>${esc(trend)}</p>` : ''}<div class="tblw"><table class="tbl lawt fin"><thead><tr><th scope="col">Year to</th>${cols.map(([, l]) => `<th scope="col">${l}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><td>${esc(shortD(r.d))}</td>${cols.map(([k, , fm]) => `<td>${r[k] != null ? fm(r[k]) : '<span class="na">\u2014</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="note">Read from the accounts ${esc(f.nm)} filed at Companies House. Small firms can file shortened accounts, so turnover and profit are often not shown. <a href="${chUrl(f.n)}/filing-history" rel="nofollow noopener">Filed accounts \u2197</a></p></section>`;
  }
  // company
  main += `<section class="card" id="company"><header><h2 style="font-size:16px">${esc(f.nm)} on Companies House</h2>${statusPill(f)}</header>` + kv([
    ['Registered name', esc(f.nm)], ['Company number', `<a href="${chUrl(f.n)}" rel="nofollow noopener">${esc(f.n)}</a>`], ['Type', esc(typeOf(f))], ['Status', esc(f.st)],
    ['Incorporated', f.inc ? `${esc(longD(f.inc))} <span class="mute">\u00B7 ${esc(ageTxt(f.inc))}</span>` : ''],
    ['Registered office', esc([f.addr[0], f.addr[1], f.town, tc(f.addr[3] || ''), f.pc].map(x => tc(x) === x ? x : x).filter(Boolean).map((x, i) => i < 2 ? tc(x) : x).join(', '))],
    ['Nature of business', f.sic.length ? f.sic.map(s => `${esc(s)} ${esc(SIC[s] || '')}`).join('<br>') : '<span class="mute">None filed (LLPs don\u2019t file one)</span>'],
    ['Last accounts', f.acc.last ? `Made up to ${esc(longD(f.acc.last))} <span class="mute">\u00B7 ${esc(f.accL)}</span>` : 'None filed yet'],
    ['Next accounts due', f.acc.due ? esc(longD(f.acc.due)) + (past(f.acc.due) ? ' <b style="color:var(--tv)">overdue</b>' : '') : ''],
    ['Confirmation statement', f.cs.due ? `Next due ${esc(longD(f.cs.due))}` + (past(f.cs.due) ? ' <b style="color:var(--tv)">overdue</b>' : '') + (f.cs.last ? ` <span class="mute">\u00B7 last made up to ${esc(longD(f.cs.last))}</span>` : '') : ''],
    ['Charges outstanding', f.charges ? `${gb(f.charges)} <span class="mute">\u00B7 secured loans or mortgages registered against the firm</span>` : ''],
    ['Previous names', f.prev && f.prev.length ? f.prev.map(x => esc(tc(x.name)) + (x.until ? ` <span class="mute">until ${esc(x.until.slice(0, 4))}</span>` : '')).join('<br>') : ''],
  ]) + `<p class="note">From the Companies House bulk register, ${esc(SYNC)} snapshot. <a href="${chUrl(f.n)}/filing-history" rel="nofollow noopener">Filing history on Companies House \u2197</a></p></section>`;
  // owners
  if (f.own.length || f.stmt) main += `<section class="card" id="owners"><header><h2 style="font-size:16px">Who owns ${esc(f.nm)}</h2><span class="mute" style="font-size:13px">People with significant control</span></header>${f.own.length ? `<ul class="ppl">${f.own.map(o => { const x = o.kind === 'corporate-entity' && o.reg && BYN[o.reg]; const nm = esc(ownerName(o)); return `<li><span>${x && hasPage(x) ? `<a href="${L(firmPath(x))}">${nm}</a>` : nm}</span><small>${esc(kindOf(o.kind))}${o.control ? ' \u00B7 ' + esc([...new Set(o.control.map(ctl))].slice(0, 2).join(', ')) : ''}${o.since ? ` \u00B7 since ${esc(monYr(o.since))}` : ''}</small></li>`; }).join('')}</ul>` : '<p>The firm has filed a statement instead of naming people with significant control.</p>'}<p class="note">From the Companies House register of people with significant control. <a href="${chUrl(f.n)}/persons-with-significant-control" rel="nofollow noopener">See it on Companies House \u2197</a></p></section>`;
  // timeline
  { const T = [];
    if (f.inc) T.push([f.inc, 'Incorporated at Companies House']);
    for (const x of f.prev || []) if (x.until) T.push([x.until, `Changed its name from ${tc(x.name)}`]);
    for (const o of f.own) if (o.since) T.push([o.since, `${o.kind === 'individual' ? 'Owner' : 'Corporate owner'} on record: ${ownerName(o)}`]);
    for (const o of f.exOwn) if (typeof o.ceased === 'string') T.push([o.ceased, `${ownerName(o)} stopped being an owner`]);
    const finD = new Set(f.fin.map(r => r.d));
    for (const r of f.fin) T.push([r.d, `Year end: ${[r.emp != null && plural(r.emp, 'employee'), r.net != null && 'net assets ' + money(r.net), r.turn != null && 'turnover ' + money(r.turn)].filter(Boolean).join(', ') || 'accounts filed'}`]);
    if (f.acc.last && !finD.has(f.acc.last)) T.push([f.acc.last, `Accounts made up to this date (${f.accL.toLowerCase()})`]);
    if (W && W.first) T.push([W.first, `${NAME} found its website, ${W.host}`]);
    for (const e of EV_BY[f.n] || []) if (EVT[e.t] && !['accounts', 'statement', 'listed'].includes(e.t)) T.push([e.d, EVT[e.t](e)]);
    T.sort((a, z) => z[0].localeCompare(a[0]));
    if (T.length > 1) main += `<section class="card" id="history"><header><h2 style="font-size:16px">${esc(f.nm)} timeline</h2><span class="mute" style="font-size:13px">${plural(T.length, 'event')}</span></header><ol class="tl">${T.slice(0, 20).map(([d, t]) => `<li><time datetime="${d}">${esc(shortD(d))}</time><span>${esc(t)}</span></li>`).join('')}</ol><p class="note">From the Companies House register, filed accounts and the firm\u2019s website, plus changes ${NAME} has seen since it started tracking in ${esc(monYr(ISO))}.</p></section>`; }
  // regulator
  main += `<section class="card" id="regulator"><header><h2 style="font-size:16px">Is ${esc(f.nm)} regulated?</h2></header><p>Companies House doesn\u2019t say whether a firm is authorised to practise law. ${f.nation === 'Scotland' ? 'Solicitors in Scotland are regulated by the Law Society of Scotland.' : f.nation === 'Northern Ireland' ? 'Solicitors in Northern Ireland are regulated by the Law Society of Northern Ireland.' : 'Solicitors and law firms in England and Wales are regulated by the Solicitors Regulation Authority (SRA).'} ${W && W.sra ? `${esc(f.nm)}\u2019s website gives its SRA number as ${esc(W.sra)}${W.badge ? ' and shows the SRA\u2019s badge' : ''}. ` : ''}Search for ${esc(f.nm)}${W && W.sra ? ` or number ${esc(W.sra)}` : ''} on <a href="${reg[1]}" rel="noopener">${esc(reg[2])} \u2197</a> before you instruct it.</p><p class="note">${NAME} will add each firm\u2019s regulator record when it adds the SRA\u2019s own data.</p></section>`;
  // quick answers
  const qa = [];
  qa.push([`Who owns ${f.nm}?`, f.own.length ? `Companies House lists ${andList(f.own.slice(0, 4).map(ownerName))}${f.own.length > 4 ? ` and ${f.own.length - 4} more` : ''} as ${f.own.length === 1 ? 'a person' : 'people or companies'} with significant control over ${f.nm}.` : `${f.nm} hasn\u2019t named any people with significant control on the Companies House register.`]);
  if (f.town) qa.push([`Where is ${f.nm} based?`, `The registered office of ${f.nm} is in ${f.town}, ${f.nation}${f.pc ? `, postcode ${f.pc}` : ''}.`]);
  if (f.inc) qa.push([`When was ${f.nm} set up?`, `${f.nm} was incorporated on ${longD(f.inc)}, ${ageTxt(f.inc)} ago, under company number ${f.n}.`]);
  if (W) qa.push([`What is ${f.nm}\u2019s website?`, `${f.nm}\u2019s website is ${W.host}. ${NAME} confirmed it because the site shows the firm\u2019s company number, ${f.n}.${W.sra ? ` The site gives its SRA number as ${W.sra}.` : ''}`]);
  if (f.emp != null) qa.push([`How many people work at ${f.nm}?`, `${f.nm} had an average of ${plural(f.emp, 'employee')} in the year to ${longD(f.empD)}, according to the accounts it filed at Companies House.`]);
  if (W && W.areas && W.areas.length) qa.push([`What does ${f.nm} specialise in?`, `${f.nm}\u2019s website names ${andList(W.areas.map(a => (AREA[a] || a).toLowerCase()))}.`]);
  qa.push([`Is ${f.nm} still trading?`, f.stKey === 'ok' ? `Companies House lists ${f.nm} as active, with its accounts and confirmation statement up to date (${NAME} snapshot ${SYNC}).` : f.stKey === 'od' ? `Companies House lists ${f.nm} as active, but shows ${[past(f.acc.due) && 'its accounts', past(f.cs.due) && 'its confirmation statement'].filter(Boolean).join(' and ')} as overdue.` : f.stKey === 'so' ? `Companies House has proposed striking ${f.nm} off the register.` : `Companies House shows ${f.nm} as \u201C${f.st.toLowerCase()}\u201D.`]);
  main += `<section class="card" id="faq"><header><h2 style="font-size:16px">Quick answers about ${esc(f.nm)}</h2></header><div class="qa">${qa.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></section>`;
  main = `<section class="card" id="overview"><header><h2 style="font-size:16px">About ${esc(f.nm)}</h2><span class="mute" style="font-size:13px">Updated ${esc(monYr(ISO))}</span></header><div class="ovw">${overview(f).map(t => `<p>${esc(t)}</p>`).join('')}</div><p class="ovn">Written from the Companies House register. Facts only, no opinions.</p></section>` + main;
  const sameAddr = F.filter(x => x !== f && x.pc && x.pc === f.pc && x.addr[0] === f.addr[0]).slice(0, 6);
  const side = [
    `<section class="card"><header><h2 style="font-size:16px">Before you instruct a firm</h2></header><ul class="tips"><li>Check it on <a href="${reg[1]}" rel="noopener">${esc(reg[2])}</a>.</li><li>Ask for its costs in writing and who will handle your matter.</li><li>If something goes wrong, complain to the firm first. In England and Wales you can then go to the <a href="https://www.legalombudsman.org.uk/" rel="noopener">Legal Ombudsman</a>.</li></ul></section>`,
    sameAddr.length ? `<section class="card"><header><h2 style="font-size:16px">Same address</h2></header><p>Other firms registered at this office:</p><div class="chips" style="padding-top:0">${sameAddr.map(x => hasPage(x) ? `<a class="chip" href="${L(firmPath(x))}">${esc(x.nm)}</a>` : `<span class="chip">${esc(x.nm)}</span>`).join('')}</div></section>` : '',
    f.town && TOWN_PAGED.has(f.town) ? `<section class="card"><header><h2 style="font-size:16px">Solicitors in ${esc(f.town)}</h2></header><p>${gb(TOWNS[f.town].length)} law firms have a registered office in ${esc(f.town)}. <a href="${L(townPath(f.town))}">See them all</a></p></section>` : '',
    `<section class="card"><header><h2 style="font-size:16px">Is this your firm?</h2></header><p>Claim this listing to add your website, practice areas and logo, or tell us if something is wrong. <a href="mailto:${EMAIL}?subject=${encodeURIComponent('Claim listing: ' + f.nm + ' (' + f.n + ')')}">Email ${EMAIL}</a></p></section>`,
  ].join('');
  const rel = nearby(f);
  const pl = RANKED.filter(hasPage), i = pl.indexOf(f), pv = pl[(i - 1 + pl.length) % pl.length], nx = pl[(i + 1) % pl.length];
  const mini = x => `<a class="mini" href="${L(firmPath(x))}">${monoSpan(x)}<span><b>${esc(x.nm)}</b><small>${esc([x.town, x.inc && 'since ' + x.inc.slice(0, 4)].filter(Boolean).join(' \u00B7 '))}</small></span></a>`;
  const hst = [f.inc ? [esc(f.inc.slice(0, 4)), 'Founded'] : null, [`${f.sc}/6`, 'Checks passed'], f.emp != null ? [gb(f.emp), 'Employees'] : [String(f.own.length), 'Owners named'], W && W.pcs && W.pcs.length > 1 ? [String(W.pcs.length), 'Offices listed'] : f.yrs != null ? [String(f.yrs), f.yrs === 1 ? 'Year trading' : 'Years trading'] : null].filter(Boolean);
  const skL = {ok:'Active on Companies House', od:'Active, filings overdue', so:'Proposal to strike off', ins:f.st}[f.stKey];
  const kcls = {ok:'ok', od:'od', so:'so', ins:'nm'}[f.stKey];
  const body = `<main class="pg hp bpg"><header class="phero bhero hb" id="top"><div class="bgrid" aria-hidden="true"></div><div class="wrap"><div class="bh">
<div class="bhl"><p class="pk"><i class="k-${kcls}"></i>${esc(skL)}</p><div class="idb">${monoSpan(f)}<div><h1>${esc(f.nm)}</h1><div class="sub">${[isLLP(f) ? 'LLP' : 'Law firm', f.town, f.inc && 'since ' + f.inc.slice(0, 4)].filter(Boolean).map(esc).join(' \u00B7 ')}</div></div></div>
<p class="abt">${esc(isLLP(f) ? `Limited liability partnership registered in ${f.nation}.` : `${f.why === 'sic' ? 'Registered as solicitors' : 'Law firm'} at Companies House, based in ${f.town || f.nation}.`)}</p>
<div class="acts">${W ? `<a class="b1" href="${esc(W.url)}" rel="nofollow noopener">Visit ${esc(W.host)} \u2197</a>` : `<a class="b1" href="${chUrl(f.n)}" rel="nofollow noopener">View on Companies House \u2197</a>`}<a class="b2" href="${reg[1]}" rel="noopener">Check the regulator \u2197</a></div></div>
<aside class="glance"><h2>At a glance</h2>${glance.map(([k, v]) => `<div><span>${esc(k)}</span><b style="font-weight:500">${v}</b></div>`).join('')}</aside></div></div>${statBar(hst)}</header><div class="wrap">
${secnav(main)}<div class="pb"><div class="main">${main}</div><div class="side">${side}</div></div>
<section class="rel" id="related"><h2>${f.town && rel.some(x => x.town === f.town) ? 'More law firms in ' + esc(f.town) : 'More law firms in ' + esc(f.nation)}</h2><div class="minis">${rel.map(mini).join('')}</div></section>
<nav class="pn" aria-label="Next and previous firms"><a href="${L(firmPath(pv))}">\u2039 <b>${esc(pv.nm)}</b></a><a href="${L(firmPath(nx))}" style="text-align:right"><b>${esc(nx.nm)}</b> \u203A</a></nav>
</div></main>`;
  const canon = SITE + '/' + firmPath(f);
  const org = {'@context':'https://schema.org', '@type':'Organization', '@id':canon + '#org', name:f.nm, legalName:f.nm, ...(f.inc ? {foundingDate:f.inc} : {}),
    address:{'@type':'PostalAddress', streetAddress:[f.addr[0], f.addr[1]].filter(Boolean).map(tc).join(', '), ...(f.town ? {addressLocality:f.town} : {}), ...(f.pc ? {postalCode:f.pc} : {}), addressRegion:f.nation, addressCountry:'GB'},
    identifier:{'@type':'PropertyValue', propertyID:'Companies House company number', value:f.n}, sameAs:[chUrl(f.n), ...(W ? Object.values(W.soc || {}) : [])],
    ...(W ? {url:W.url, ...(W.logo ? {logo:W.logo} : {}), ...(W.areas && W.areas.length ? {knowsAbout:W.areas.map(a => AREA[a] || a)} : {})} : {}),
    ...(f.emp != null ? {numberOfEmployees:{'@type':'QuantitativeValue', value:f.emp}} : {})};
  const faqLD = {'@context':'https://schema.org', '@type':'FAQPage', '@id':canon + '#faq', mainEntity:qa.map(([q, a]) => ({'@type':'Question', name:q, acceptedAnswer:{'@type':'Answer', text:a}}))};
  const t = `${f.nm}: owners, company details and checks`;
  const p1 = `${f.nm} is ${isLLP(f) ? 'an LLP' : 'a law firm'}${f.town ? ' in ' + f.town : ''}${f.inc ? `, set up in ${monYr(f.inc)}` : ''}.`;
  const d = [`Owners, filings, company number ${f.n} and ${f.sc}/6 ${NAME} checks.`, `Owners, filings and ${f.sc}/6 checks.`, 'Owners and checks.'].map(x => p1 + ' ' + x).find(x => x.length <= 158) || p1;
  const thin = f.stKey === 'ins' || f.sc < 3;
  return page({p:firmPath(f), depth, title:t, desc:d, active:'dir', body, scripts:SECNAV_JS + COPY_JS, robots:thin ? 'noindex,follow' : '', ld:[org, faqLD], main:canon + '#org',
    crumbs:[['Directory', 'directory/'], ...(f.town && TOWN_PAGED.has(f.town) ? [[`Solicitors in ${f.town}`, townPath(f.town)]] : []), [f.nm]]});
}

// ---------- town pages ----------
function townPage(t) {
  const depth = 2, L = linker(depth);
  const list = [...TOWNS[t]].sort((a, z) => rank(z) - rank(a) || a.nm.localeCompare(z.nm));
  const llp = list.filter(isLLP).length, all6 = list.filter(f => f.sc === 6).length;
  const dated = list.filter(f => f.inc).sort((a, z) => a.inc.localeCompare(z.inc));
  const oldest = dated.find(f => LAWNAME.test(f.name) && f.sc >= 4) || dated[0], newest = dated[dated.length - 1], med = dated[dated.length >> 1];
  const nation = list[0].nation, reg = REG[nation];
  const intro = `${gb(list.length)} law firms have their registered office in ${t}, ${nation}: ${gb(list.length - llp)} ${list.length - llp === 1 ? 'company' : 'companies'} and ${plural(llp, 'LLP')}.${oldest ? ` One of the longest established is ${oldest.nm}, incorporated in ${oldest.inc.slice(0, 4)}; half were set up after ${monYr(med.inc)}.` : ''} ${gb(all6)} pass all six ${NAME} checks.`;
  const qa = [[`How many law firms are there in ${t}?`, `${gb(list.length)} law firms on the Companies House register have a registered office in ${t} (${SYNC} snapshot). Sole practitioners and traditional partnerships aren\u2019t on the register, so the real number of solicitors is higher.`]];
  if (oldest) qa.push([`What is the oldest law firm in ${t}?`, `${oldest.nm} has one of the oldest records among law firms in ${t}: it was incorporated on ${longD(oldest.inc)}. Older firms may have changed structure, so the date shows when the current company or LLP was registered.`]);
  if (newest) qa.push([`What is the newest law firm in ${t}?`, `${newest.nm}, incorporated on ${longD(newest.inc)}.`]);
  qa.push([`How do I check a solicitor in ${t}?`, `Search for the firm on ${reg[2]}. It shows whether the firm is authorised and any action taken against it. The company record here shows who owns the firm and whether its filings are on time.`]);
  const others = TOWN_LIST.filter(([x]) => x !== t && TOWN_PAGED.has(x) && TOWNS[x][0].nation === nation).slice(0, 12);
  const body = `<main class="hp bpg">${phero({kicker:`Law firms \u00B7 ${nation}`, h1:`Solicitors in ${esc(t)}`, lede:esc(intro), tiles:list, stats:[[gb(list.length), 'Law firms'], [gb(llp), 'LLPs'], [dated[0] ? dated[0].inc.slice(0, 4) : '\u2014', 'Earliest record'], [gb(all6), 'Pass all 6 checks']]})}
<div class="wrap"><div class="tfull">
<section class="card" id="firms"><header><h2 style="font-size:16px">Law firms in ${esc(t)}</h2><span class="mute" style="font-size:13px">${list.length > TOWN_ROWS ? `Biggest ${TOWN_ROWS} of ${gb(list.length)}` : 'Biggest first'}</span></header>${firmTable(list.slice(0, TOWN_ROWS), L)}<p class="note">Biggest first, by the type of accounts each firm files, then checks passed. <a href="${L('directory/?q=' + encodeURIComponent(t))}">${list.length > TOWN_ROWS ? `All ${gb(list.length)} in the directory` : 'Filter these in the directory'}</a></p></section></div>
<div class="pb"><div class="main">
<section class="card" id="faq"><header><h2 style="font-size:16px">Quick answers: solicitors in ${esc(t)}</h2></header><div class="qa">${qa.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></section>
</div><div class="side">
<section class="card"><header><h2 style="font-size:16px">Before you instruct a firm</h2></header><ul class="tips"><li>Check it on <a href="${reg[1]}" rel="noopener">${esc(reg[2])}</a>.</li><li>Ask for its costs in writing and who will handle your matter.</li></ul></section>
${others.length ? `<section class="card"><header><h2 style="font-size:16px">Other towns in ${esc(nation)}</h2></header><div class="chips" style="padding-top:0">${others.map(([x, l]) => `<a class="chip" href="${L(townPath(x))}">${esc(x)} <span class="mute">${gb(l.length)}</span></a>`).join('')}</div></section>` : ''}
</div></div></div></main>`;
  const faqLD = {'@context':'https://schema.org', '@type':'FAQPage', mainEntity:qa.map(([q, a]) => ({'@type':'Question', name:q, acceptedAnswer:{'@type':'Answer', text:a}}))};
  const listLD = {'@context':'https://schema.org', '@type':'CollectionPage', mainEntity:{'@type':'ItemList', name:`Law firms in ${t}`, numberOfItems:list.length, itemListElement:list.filter(hasPage).slice(0, 50).map((f, i) => ({'@type':'ListItem', position:i + 1, url:SITE + '/' + firmPath(f), name:f.nm}))}};
  return page({p:townPath(t), depth, title:`Solicitors in ${t}: ${gb(list.length)} law firms checked`, desc:`${gb(list.length)} law firms in ${t} from Companies House, biggest first, with owners, filings and six checks for each. ${gb(all6)} pass all six.`.slice(0, 158), active:'towns', body, ld:[listLD, faqLD], crumbs:[['By town', 'solicitors-in/'], [`Solicitors in ${t}`]]});
}
function townsIndex() {
  const depth = 1, L = linker(depth);
  const byNat = Object.keys(NAT).map(n => [n, TOWN_LIST.filter(([t, l]) => l[0].nation === n && l.length >= TOWN_MIN)]);
  const body = `<main class="hp bpg">${phero({kicker:'Browse', h1:'Law firms by town', lede:`Every UK town with ${TOWN_MIN} or more law firms on the Companies House register, by the town of each firm\u2019s registered office.`, stats:[[gb(TOWN_LIST.filter(([, l]) => l.length >= TOWN_MIN).length), 'Towns'], [gb(LIVE.length), 'Law firms']]})}
<div class="wrap" style="padding-top:var(--s)">${byNat.filter(([, l]) => l.length).map(([n, l]) => `<section class="card twn"><header><h2 style="font-size:16px">${esc(n)}</h2><span class="mute" style="font-size:13px">${plural(l.length, 'town')}</span></header><ul class="tgrid">${l.map(([t, x]) => `<li>${TOWN_PAGED.has(t) ? `<a href="${L(townPath(t))}">${esc(t)}</a>` : `<a href="${L('directory/?q=' + encodeURIComponent(t))}">${esc(t)}</a>`}<b>${gb(x.length)}</b></li>`).join('')}</ul></section>`).join('')}</div></main>`;
  return page({p:'solicitors-in/', depth, title:`Solicitors by town: law firms in ${gb(TOWN_LIST.filter(([, l]) => l.length >= TOWN_MIN).length)} UK towns`, desc:`Find law firms by town across England, Scotland, Wales and Northern Ireland, with owners, filings and checks from Companies House.`, active:'towns', body, crumbs:[['By town']]});
}

// ---------- about ----------
function aboutPage() {
  const depth = 1, L = linker(depth);
  const body = `<main class="hp">${phero({kicker:'About', h1:'About the data', lede:`How ${NAME} finds law firms, where the data comes from and what the checks mean.`, stats:[[gb(LIVE.length), 'Law firms'], [gb(LIVE.reduce((s, f) => s + f.own.length, 0)), 'Owner records'], ['6', 'Checks per firm'], [esc(SYNC), 'Register snapshot']]})}
<div class="wrap"><div class="about">
<h2 id="sources">Where the data comes from</h2>
<p>Every firm comes from the Companies House register. ${NAME} reads the free monthly bulk file of every live company (this edition: ${esc(SYNC)}) and the register of people with significant control, refreshed weekly. The register is public sector information licensed under the Open Government Licence v3.0.</p>
<h2 id="who-is-listed">Which firms are listed</h2>
<ul><li>Companies that list their business as solicitors (SIC code 69102): ${gb(LIVE.filter(f => f.why === 'sic').length)} firms.</li><li>Companies with \u201Csolicitor\u201D or \u201Csolicitors\u201D in their name, whatever code they file: ${gb(LIVE.filter(f => f.why === 'name').length)} more.</li><li>LLPs whose names say law, lawyers, legal or solicitors: ${gb(LIVE.filter(f => f.why === 'llp-name').length)}. LLPs can\u2019t file a business code with Companies House, so the name is the only signal the register gives.</li></ul>
<p>Left out: companies that have been dissolved (they aren\u2019t in the bulk file), firms in liquidation or administration, dormant companies (${gb(F.filter(f => f.out === 'dormant').length)}), nominee, trustee and secretarial companies that hold assets for a firm rather than practising (${gb(F.filter(f => f.out === 'shell').length)}), and name matches that are clearly not law firms, such as associations and software companies (${gb(F.filter(f => f.out === 'not-firm').length)}).</p>
<h2 id="limits">What it doesn\u2019t show</h2>
<p>Companies House doesn\u2019t say whether a firm is authorised to practise law. A business code is chosen by the firm itself, and \u201Csolicitor\u201D is a protected title, so ${NAME} never describes a firm as regulated. Check the <a href="${REG.England[1]}" rel="noopener">SRA register</a> (England and Wales), the <a href="${REG.Scotland[1]}" rel="noopener">Law Society of Scotland</a> or the <a href="${REG['Northern Ireland'][1]}" rel="noopener">Law Society of Northern Ireland</a> before you instruct a firm.</p>
<p>Sole practitioners and traditional partnerships aren\u2019t on Companies House, and LLPs whose names don\u2019t mention law are missed. Adding the SRA\u2019s own firm data will fill these gaps.</p>
<h2 id="accounts">Accounts figures</h2>
<p>Employee numbers, net assets, turnover, profit and cash come from the accounts each firm files at Companies House, read from the free accounts data Companies House publishes every day. Only accounts filed electronically are in that data, and small firms can file shortened accounts, so some figures are missing for some firms.</p>
<h2 id="crawler">How we read firms\u2019 websites</h2>
<p>${NAME} looks for each firm\u2019s own website by trying likely addresses made from its name. An address only counts when the site shows the firm\u2019s Companies House number (every UK company has to show it on its website), or shows its registered office postcode together with its name. We don\u2019t use search engines, social networks or other directories.</p>
<p>From the firm\u2019s own pages we read its website address, logo, links to its social media accounts, the SRA number it publishes and whether it shows the SRA badge, the practice areas its menus name, the office postcodes it lists and whether it has a careers page. We store facts, not copies of text, and we don\u2019t collect anything about individual staff. Our crawler identifies itself as <b>SolicitorDataBot</b>, reads only a few pages per site, about once a week, and follows robots.txt: to stop it, add <code>User-agent: SolicitorDataBot</code> and <code>Disallow: /</code>.</p>
<h2 id="checks">How the checks work</h2>
<p>Each firm gets six yes-or-no checks, worked out the same way for every firm from its Companies House record:</p>
<ol>${CHECKS.map(([, l]) => `<li><b>${esc(l)}</b>${{active:': the register lists the firm as active, not in liquidation, administration or being struck off.', acc:': the next accounts aren\u2019t past their due date.', cs:': the next confirmation statement isn\u2019t past its due date.', trade:': the last accounts filed weren\u2019t dormant accounts.', age:': incorporated three or more years ago.', own:': at least one person or company with significant control is named, rather than a statement.'}[CHECKS.find(c => c[1] === l)[0]]}</li>`).join('')}</ol>
<p>The checks are facts, not a rating of a firm\u2019s legal work. A new firm can be excellent and fail the three-year check. Firms passing ${BADGE_MIN} or more can add the ${NAME} badge to their website; it links back to their page and updates when the register changes.</p>
<h2 id="corrections">Corrections and listings</h2>
<p>If something is wrong, it\u2019s usually wrong on Companies House too, and updating the register fixes it here at the next refresh. To add your website, practice areas or logo, or to ask about anything else, email <a href="mailto:${EMAIL}">${EMAIL}</a>. No firm pays to be listed, and nothing here is legal advice.</p>
</div></div></main>`;
  return page({p:'about/', depth, title:`About ${NAME}: where the data comes from`, desc:`How ${NAME} lists UK law firms from Companies House, what the six checks mean, and what the register doesn\u2019t show.`, active:'about', body, crumbs:[['About the data']]});
}

// ---------- write ----------
fs.rmSync(OUT, {recursive:true, force:true});
const extLinks = html => html.replace(/<a\b([^>]*?)\bhref="(https?:\/\/[^"]+)"([^>]*)>/g, (m, a, h, b) => {
  if (h.startsWith(SITE) || /\btarget=/.test(a + b)) return m;
  let rest = b;
  if (/\brel="/.test(a + b)) { if (!/noopener/.test(a + b)) { a = a.replace(/\brel="([^"]*)"/, (x, r) => `rel="${r} noopener"`); rest = rest.replace(/\brel="([^"]*)"/, (x, r) => `rel="${r} noopener"`); } }
  else rest += ' rel="noopener"';
  return `<a${a}href="${h}"${rest} target="_blank">`;
});
const put = (p, s) => { if (p.endsWith('.html')) s = extLinks(s); const f = path.join(OUT, p); fs.mkdirSync(path.dirname(f), {recursive:true}); fs.writeFileSync(f, s); };
put('assets/site.css', CSS);
put('assets/icon.svg', monogram());
put('assets/dir.js', fs.readFileSync('src/dir.js', 'utf8'));
put('assets/home.js', fs.readFileSync('src/home.js', 'utf8'));
// directory data: one row per live firm, most useful first
put('assets/firms.json', JSON.stringify(RANKED.map(f => [hasPage(f) ? f.slug : '', f.nm, f.n, f.town, NAT[f.nation], f.inc || '', f.sc, f.stKey, f.accR, isLLP(f) ? 'L' : 'C', f.pc,
  [...(f.prev || []).map(x => x.name), ...f.own.map(o => o.name), f.web ? f.web.host : ''].join(' ').toLowerCase(), iconOf(f), f.web && f.web.areas ? f.web.areas.join(',') : '', f.emp ?? '', f.web ? f.web.host : ''])));
put('index.html', home());
put('directory/index.html', directory());
put('about/index.html', aboutPage());
put('solicitors-in/index.html', townsIndex());
put('changes/index.html', changesPage());
for (const t of TOWN_PAGED) put(townPath(t) + 'index.html', townPage(t));
for (const f of F) if (hasPage(f)) put(firmPath(f) + 'index.html', firmPage(f));
if (MODE === 'prod') {
  for (const f of F) if (hasPage(f) && f.sc >= BADGE_MIN) { const a = {brand:f.nm, sc:f.sc, min:BADGE_MIN, month:BADGE_MONTH}; put('badge/' + f.slug + '.svg', badgeBar(a)); put('badge/' + f.slug + '-seal.svg', badgeSeal(a)); }
  const urls = ['', 'directory/', 'solicitors-in/', 'changes/', 'about/', ...[...TOWN_PAGED].map(townPath), ...RANKED.filter(f => hasPage(f) && f.stKey !== 'ins' && f.sc >= 3).map(firmPath)];
  put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${SITE}/${u}</loc><lastmod>${ISO}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  put('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  put('404.html', page({p:'404.html', depth:0, title:'Page not found', desc:'This page does not exist.', active:'', robots:'noindex', site:true, body:`<section class="gh"><div class="wrap"><h1>Page not found</h1><p class="lede">Try the <a href="/directory/">directory</a> or <a href="/solicitors-in/">law firms by town</a>.</p></div></section>`}));
}
const nPages = fs.readdirSync(OUT, {recursive:true}).filter(f => f.endsWith('.html')).length;
const nFiles = fs.readdirSync(OUT, {recursive:true}).filter(f => fs.statSync(path.join(OUT, f)).isFile()).length;
console.log(`${MODE}: wrote ${nPages} pages (${nFiles} files) to ${OUT}/ from ${F.length} firms, ${LIVE.length} live, ${TOWN_PAGED.size} town pages`);
