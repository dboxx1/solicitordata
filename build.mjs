// SolicitorData static site builder.
// node build.mjs            -> dist/    (production: clean URLs)
// node build.mjs --preview  -> preview/ (relative links, for the claude.ai preview)
// Reads data/firms.json and data/psc.json, written nightly by tools/ch-pull.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { monogram } from './badge.mjs';
import { makeGuides } from './guides.mjs';
import { parseHTML } from 'linkedom';
import { build as benchBuild } from './src/bench.mjs';
import { searchFrom } from './src/search-page.mjs';
// firm profile layout (src/fx.js): the same transform runs here over each static firm page and in the browser on the preview's firm page
const SDFX = (() => { const m = {exports:{}}; new Function('module', 'exports', fs.readFileSync('src/fx.js', 'utf8'))(m, m.exports); return m.exports; })();

const MODE = process.argv.includes('--preview') ? 'preview' : 'prod';
const OUT = MODE === 'prod' ? 'dist' : 'preview';
const SITE = (process.env.SITE_URL || 'https://solicitordata.com').replace(/\/$/, '');
const NAME = 'SolicitorData', EMAIL = 'hello@solicitordata.com';
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const SRC = read('data/source.json');
const RAW = read('data/firms.json');
const PSC = fs.existsSync('data/psc.json') ? read('data/psc.json') : {};
const ACCTS = fs.existsSync('data/accounts.json') ? read('data/accounts.json') : {};
const WEBD = fs.existsSync('data/web.json') ? read('data/web.json') : {};
const EVENTS = fs.existsSync('data/events.json') ? read('data/events.json') : [];
const FEESD = fs.existsSync('data/fees.json') ? read('data/fees.json') : {};
const CHGD = fs.existsSync('data/charges.json') ? read('data/charges.json') : {};
const OFFD = fs.existsSync('data/officers.json') ? read('data/officers.json') : {};
const SNAPS = fs.existsSync('data/snapshots') ? fs.readdirSync('data/snapshots').filter(f => /^\d{4}-\d{2}\.json$/.test(f)).sort().map(f => read('data/snapshots/' + f)) : [];
const NOW = new Date((SRC.companiesPulled || new Date().toISOString()).slice(0, 10) + 'T12:00:00Z');
const ISO = NOW.toISOString().slice(0, 10);
// postcode sector and district centres (ONS Postcode Directory, OGL v3): distances in the directory, map points in firm markup
const GEO = JSON.parse(fs.readFileSync('src/geo.json', 'utf8'));
const pcLL = pc => { const m = String(pc || '').toUpperCase().replace(/\s+/g, '').match(/^([A-Z]{1,2}\d[A-Z\d]?)(\d)[A-Z]{2}$/); return m ? GEO.s[m[1] + ' ' + m[2]] || GEO.o[m[1]] || null : null; };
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
// regions: England by postcode area (the nine English regions), then Wales, Scotland and Northern Ireland
const REGION_PC = {London:'E EC N NW SE SW W WC BR CR EN HA IG RM SM TW UB', 'South East':'BN CT GU HP ME MK OX PO RG RH SL SO TN DA KT', 'East of England':'AL CB CM CO IP LU NR PE SG SS WD', 'South West':'BA BH BS DT EX GL PL SN SP TA TQ TR', 'West Midlands':'B CV DY HR ST TF WR WS WV SY', 'East Midlands':'DE LE LN NG NN', 'Yorkshire and the Humber':'BD DN HD HG HU HX LS S WF YO', 'North West':'BB BL CA CH CW FY L LA M OL PR SK WA WN', 'North East':'DH DL NE SR TS'};
const PC2REG = {}; for (const [r, v] of Object.entries(REGION_PC)) for (const a of v.split(' ')) PC2REG[a] = r;
const REGIONS = ['London', 'South East', 'East of England', 'South West', 'West Midlands', 'East Midlands', 'Yorkshire and the Humber', 'North West', 'North East', 'Wales', 'Scotland', 'Northern Ireland'];
const regionOf = (nation, pc, town) => nation !== 'England' ? nation : /^london$/i.test(town) ? 'London' : PC2REG[(pc.match(/^[A-Z]{1,2}(?=\d)/) || [''])[0]] || null;
// public legal services tenders (tools/tenders-pull.mjs): open now, and awarded in the last 90 days
const TEND = fs.existsSync('data/tenders.json') ? read('data/tenders.json') : null;
const NATION_PC = {Scotland:'AB DD DG EH FK G HS IV KA KW KY ML PA PH TD ZE', Wales:'CF LD LL NP SA', 'Northern Ireland':'BT'};
const NUTS1 = {UKC:'North East', UKD:'North West', UKE:'Yorkshire and the Humber', UKF:'East Midlands', UKG:'West Midlands', UKH:'East of England', UKI:'London', UKJ:'South East', UKK:'South West', UKL:'Wales', UKM:'Scotland', UKN:'Northern Ireland'};
const tRegion = (pc, txt) => { const a = (String(pc || '').toUpperCase().match(/^[A-Z]{1,2}(?=\d)/) || [''])[0];
  for (const [n, v] of Object.entries(NATION_PC)) if (a && v.split(' ').includes(a)) return n;
  if (a && PC2REG[a]) return PC2REG[a];
  const t = String(txt || '').trim(); const nuts = t.toUpperCase().match(/^UK[C-N]/); if (nuts) return NUTS1[nuts[0]];
  return REGIONS.find(r => r.toLowerCase() === t.toLowerCase()) || null; };
const tCaps = x => /[a-z]/.test(x || '') ? x || '' : tc(x); // notices in capitals: written normally
// text written all in capitals: in sentences
const tSent = x => /[a-z]/.test(x || '') ? x || '' : String(x || '').toLowerCase().replace(/(^|[.!?]\s+|\n)([a-z])/g, (m, a, b) => a + b.toUpperCase());
// buyers' names compared without punctuation, 'the' or 'limited'
const bKey = s => String(s || '').toUpperCase().replace(/&/g, ' AND ').replace(/\b(THE|LIMITED|LTD)\b/g, ' ').replace(/[^A-Z0-9]+/g, '');
// tenders still open and those closed in the last month (their pages stay up, marked closed and kept out of search)
const T_ROWS = TEND ? (TEND.open || []).map(r => ({id:r[0], src:r[1], pub:r[2], closes:r[3], title:tCaps(r[4]), buyer:tCaps(r[5]), value:r[6], region:tRegion(r[7], r[8]), url:r[9], desc:tSent(r[10]), more:r[11] || {}})) : [];
// the same tender published twice (a second notice with the same title, buyer and closing date): the newer one only
const tKey = t => bKey(t.title) + '|' + bKey(t.buyer) + '|' + t.closes.slice(0, 10);
const T_ALL = (() => { const m = new Map(); for (const t of T_ROWS) { const o = m.get(tKey(t)); if (!o || t.pub > o.pub) m.set(tKey(t), t); } return T_ROWS.filter(t => m.get(tKey(t)) === t); })();
const T_OPEN = T_ALL.filter(t => t.closes.slice(0, 10) >= ISO), T_CLOSED = T_ALL.filter(t => t.closes.slice(0, 10) < ISO);
const T_AWD = TEND ? (TEND.awarded || []).map(r => ({id:r[0], src:r[1], date:r[2], title:tCaps(r[3]), buyer:tCaps(r[4]), value:r[5], winner:tCaps(r[6]), n:r[7], others:r[8], url:r[9], more:r[10] || {}})).filter(a => a.date <= ISO) : []; // a few notices give a future date: not an award yet
const T_ON = !!TEND && (T_OPEN.length + T_AWD.length > 0);
// each tender and award has a page: /tenders/<its title>-<a short code from its id>/ and /tenders/awarded/<...>/
const tSlug = (title, id) => { const a = slugify(title || 'tender'), b = a.length > 70 ? a.slice(0, 70).replace(/-[^-]*$/, '') : a; return (b || 'tender') + '-' + hash(String(id)).toString(36); };
const tPath = t => `tenders/${tSlug(t.title, t.id)}/`, aPath = a => `tenders/awarded/${tSlug(a.title, a.id)}/`;
const T_FILES = T_ON ? T_ALL.length + T_AWD.length : 0;
const regPath = r => `regions/${slugify(r)}/`;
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
// officers come as "SURNAME, Forenames": shown "Forenames Surname" (a suffix such as III kept as it is)
const nameCase = w => /^(I{1,3}|IV|VI{0,3}|IX)$/.test(w) ? w : w.toLowerCase().replace(/(^|[-'\u2019])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/^Mc([a-z])/, (m, a) => 'Mc' + a.toUpperCase());
const offName = (s, role) => { if (/^corporate/.test(role) || !s.includes(',')) return tc(s); const i = s.indexOf(','), fix = x => x.split(' ').map(w => w === w.toUpperCase() ? nameCase(w) : w).join(' '); return `${fix(s.slice(i + 1).trim())} ${fix(s.slice(0, i).trim())}`.trim(); };
const ROLE = {director:'Director', secretary:'Secretary', 'llp-member':'LLP member', 'llp-designated-member':'Designated member', 'corporate-director':'Corporate director', 'corporate-secretary':'Corporate secretary', 'corporate-llp-member':'Corporate LLP member', 'corporate-llp-designated-member':'Corporate designated member', 'nominee-director':'Nominee director', 'nominee-secretary':'Nominee secretary', 'corporate-nominee-director':'Corporate nominee director', 'corporate-nominee-secretary':'Corporate nominee secretary', 'judicial-factor':'Judicial factor', 'cic-manager':'CIC manager', member:'Member'};
const roleOf = r => ROLE[r] || (r ? r[0].toUpperCase() + r.slice(1).replace(/-/g, ' ') : 'Officer');
const roleLc = r => roleOf(r).replace(/^(?!LLP|CIC)\S/, c => c.toLowerCase());
const isBoard = r => /director|llp-(designated-)?member/.test(r || '');
// charges: lender names tidied for display, and a key that joins spellings of the same lender
const ORG_HOLDER = /\b(bank|banking|plc|p\.l\.c|limited|ltd|llp|l\.l\.p|lp|finance|financial|capital|funding|lending|lender|credit|council|building society|society|group|holdings?|partners|securities|leasing|investments?|fund|corporation|company|co\b|n\.?a\.?|ag|s\.?a\.?|gmbh|inc|b\.?v\.?|association|authority|university|college|church|hmrc|commissioners|secretary of state|lloyds|barclays|natwest|hsbc|santander|investec|allica|nucleus|coutts|handelsbanken|oaknorth|shawbrook|aldermore|cynergy|metro|tsb|clydesdale|yorkshire|virgin|close brothers|ultimate|iwoca|funding circle|svb|rbs|royal bank|ulster|danske|aib|bank of ireland|bank of scotland)\b/i; // organisations only: anyone else is a private person and isn't named
const HOLDER_ROLE = /\b(administrators?|receivers?|liquidators?|executors?|personal representatives?)\b/i;
const LENDER_FIX = [[/\bHsbc\b/g, 'HSBC'], [/\bTsb\b/g, 'TSB'], [/\bAib\b/g, 'AIB'], [/\bAb\b/g, 'AB'], [/\bPubl\b/g, 'publ'], [/\bLlc\b/g, 'LLC'], [/\bDac\b/g, 'DAC'], [/\bSpv\b/g, 'SPV'], [/\bLp\b/g, 'LP'], [/\bSpg\b/g, 'SPG'], [/\bVfs\b/g, 'VFS'], [/\bSps\b/g, 'SPS'], [/\bScrp\b/g, 'SCRP'], [/\bNpif\b/g, 'NPIF'], [/\bMeif\b/g, 'MEIF'], [/\bBz\b/g, 'BZ'], [/\bPlc\b/g, 'plc'], [/\bLlp\b/g, 'LLP'], [/\bUk\b/g, 'UK'], [/\bLtd\b/g, 'Ltd'], [/\bComapny\b/g, 'Company']];
const lenderName = x => { let n = String(x).replace(/\s+/g, ' ').trim()
    .replace(/\s*\((?:trading as|t\/a|company number|crn|registered|as |the funder|on behalf|acting)[^()]*(?:\([^()]*\)[^()]*)*\)?/gi, '')
    .replace(/,?\s+(?:as|acting)\s+(?:security\s+)?(?:agent|trustee|on behalf|by|for)\b.*$/i, '').replace(/\s+t\/a\s+.*$/i, '')
    .replace(/\bp\.?\s?l\.?\s?c\.?(?=\s|$)|\bpublic limited company\b/gi, 'plc').replace(/[.,;:\s]+$/, '');
  n = n.replace(/^the governor and company of the (bank of (?:scotland|ireland))$/i, '$1');
  n = tc(n); for (const [r, t] of LENDER_FIX) n = n.replace(r, t); return n; };
const lenderKey = x => x.toUpperCase().replace(/&/g, ' AND ').replace(/\b(THE|PLC|LIMITED|LTD|LLP|UK|CO|COMPANY|COMAPNY|AND)\b/g, '').replace(/[^A-Z0-9]/g, '');
const CHK = {deb:['Debenture', 'a debenture over the firm\u2019s assets'], prop:['Property', 'a mortgage or legal charge over property'], rent:['Rent deposit', 'a rent deposit for its offices'], debts:['Fees and work in progress', 'a charge over fees owed or work in progress'], cash:['Bank account or deposit', 'a charge over a bank account or deposit'], other:['Other', 'another kind of charge']};
const chStatus = st => st === 's' ? 'Satisfied' : st === 'p' ? 'Part satisfied' : 'Outstanding';
const holderTxt = h => { const n = h.filter(Boolean); return n.length ? n.join(', ') : h.length ? 'A private lender (not named)' : 'Not stated'; };

const F = RAW.map(r => {
  const nm = tc(r.name), town = tc(r.addr[2] || r.addr[3] || ''), pc = (r.addr[4] || '').toUpperCase(), nation = nationOf(r);
  const allOwn = (PSC[r.n] || []).filter(o => kindOf(o.kind) && o.name);
  const own = allOwn.filter(o => !o.ceased), exOwn = allOwn.filter(o => o.ceased);
  // an average headcount of 0 is what small firms file when only unpaid directors work there: treat it as not stated, so no page says '0 employees'
  const fin = Object.entries(ACCTS[r.n] || {}).filter(([d]) => d <= ISO).sort((a, z) => a[0].localeCompare(z[0])).map(([d, v]) => ({d, ...v, ...(v.emp === 0 ? {emp: null} : {})}));
  const web = WEBD[r.n] && WEBD[r.n].url ? WEBD[r.n] : null;
  const fee = web && FEESD[r.n] && FEESD[r.n].p ? FEESD[r.n] : null;
  const stmt = (PSC[r.n] || []).find(o => o.statement);
  // registered charges, newest first: {d created, s satisfied, st o/s/p, k kind, h holders (organisations; null = a person, not named)}
  const chg = ((CHGD[r.n] || {}).c || []).map(([d, s, st, k, h]) => ({d, s, st, k, h:(h || []).map(x => x && ORG_HOLDER.test(x) && !HOLDER_ROLE.test(x) ? lenderName(x) : null)}));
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
  const ofr = OFFD[r.n], offs = ofr ? ofr.o.map(([name, role, from, to]) => ({name:offName(name, role), role, from, to})) : [];
  return {...r, nm, town, pc, nation, region: regionOf(nation, pc, town), own, exOwn, fin, web, fee, chg, emp: emp ? emp.emp : null, empD: emp ? emp.d : null, stmt, dirs:offs.filter(o => !o.to), exDirs:offs.filter(o => o.to).sort((a, z) => z.to.localeCompare(a.to)), exN:ofr ? (ofr.r ?? 0) : 0, offAt:ofr ? ofr.at : null, nDir:ofr ? offs.filter(o => !o.to && isBoard(o.role)).length : null, stKey: st, accL, accR, ck, sc: Object.values(ck).filter(Boolean).length, yrs: yrsSince(r.inc), out};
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
const PREVIEW_FIRMS = 309, PREVIEW_TOWNS = 48;
const PAGED = new Set(MODE === 'prod' ? LIVE : RANKED.filter(f => f.stKey === 'ok').map(f => [f, rank(f) + (f.web ? 150 : 0) + (f.fin.length ? 40 : 0)]).sort((a, z) => z[1] - a[1]).slice(0, PREVIEW_FIRMS).map(x => x[0]));
const hasPage = f => PAGED.has(f);
// Dataset extras for Google Dataset Search: the years the register covers (oldest incorporation to today), keywords and place
const DS_MORE = {temporalCoverage:`${(F.reduce((m, f) => f.inc && f.inc < m ? f.inc : m, ISO)).slice(0, 10)}/${ISO}`, keywords:['UK law firms', 'solicitors', 'Companies House', 'legal market data', 'market intelligence'], spatialCoverage:{'@type':'Place', name:'United Kingdom'}, inLanguage:'en-GB', isAccessibleForFree:true};
const DS_DL = {'directory/':{distribution:[{'@type':'DataDownload', encodingFormat:'application/json', contentUrl:SITE + '/assets/firms.json'}], variableMeasured:['Company number', 'Company type', 'Company status', 'Incorporation date', 'Registered office town and postcode', 'Accounts type', 'Accounts filing dates', 'People with significant control', 'Directors', 'Average employees', 'Net assets', 'SRA number', 'Website', 'Telephone']},
  'insights/':{distribution:[{'@type':'DataDownload', encodingFormat:'application/json', contentUrl:SITE + '/assets/dash.json'}, {'@type':'DataDownload', encodingFormat:'application/json', contentUrl:SITE + '/assets/trends.json'}], variableMeasured:['New firms per year', 'Firms closing per year', 'Group ownership', 'Firm size bands', 'Late filing', 'Websites and social media', 'Practice areas', 'Firms by region']}};
// towns: by registered office post town; spelling variants (Stoke-on-Trent, Stoke on Trent) share the commonest spelling
{ const key = t => t.toLowerCase().replace(/[-\s]+/g, ' '), by = {};
  for (const f of F) if (f.town) ((by[key(f.town)] ||= {})[f.town] = (by[key(f.town)][f.town] || 0) + 1);
  for (const f of F) if (f.town) { const v = by[key(f.town)]; f.town = Object.keys(v).sort((a, z) => v[z] - v[a])[0]; } }
const TOWNS = {};
for (const f of LIVE) if (f.town) (TOWNS[f.town] ||= []).push(f);
const TOWN_LIST = Object.entries(TOWNS).sort((a, z) => z[1].length - a[1].length || a[0].localeCompare(z[0]));
const TOWN_MIN = 3, TOWN_ROWS = 250, TOWN_INDEX_MIN = 5; // towns with fewer firms keep a page but stay out of search
const TOWN_PAGED = new Set((MODE === 'prod' ? TOWN_LIST.filter(([, l]) => l.length >= TOWN_MIN) : TOWN_LIST.slice(0, PREVIEW_TOWNS)).map(([t]) => t));
const townSlug = t => slugify(t);
const STL = {ok:['', 'Active'], od:[' warn', 'Filings overdue'], so:[' warn', 'Strike-off proposed'], ins:[' off', 'Not trading']};
const stLabel = f => f.stKey === 'ins' ? f.st : STL[f.stKey][1];
const mono = f => f.nm.replace(/^The /i, '').split(/[\s&]+/).filter(w => /^[A-Za-z0-9]/.test(w) && !/^(Ltd|Limited|LLP|PLC|Solicitors?|And|Co|Law|Legal|Lawyers)$/i.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || f.nm[0].toUpperCase();

// ---------- money, areas, socials, timeline ----------
const money = v => { if (v == null) return ''; const a = Math.abs(v), s = v < 0 ? '\u2212' : ''; return s + '\u00A3' + (a >= 1e9 ? (a / 1e9).toFixed(a >= 1e10 ? 0 : 1).replace(/\.0$/, '') + 'bn' : a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'm' : a >= 1e3 ? Math.round(a / 1e3) + 'k' : gb(a)); };
const shortD = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'});
const AREA = {conveyancing:'Conveyancing', family:'Family and divorce', wills:'Wills and probate', trusts:'Trusts and private client', injury:'Personal injury', clinneg:'Clinical negligence', employment:'Employment', immigration:'Immigration', crime:'Criminal defence', commprop:'Commercial property', corporate:'Corporate and commercial', disputes:'Disputes and litigation', housing:'Housing', ip:'Intellectual property', insolvency:'Insolvency', cop:'Court of Protection', tax:'Tax', education:'Education', agri:'Agriculture and rural', regulatory:'Regulatory', mental:'Mental health', care:'Community care', sport:'Sports law', media:'Media and defamation', construction:'Construction'};
const SOCN = {li:['LinkedIn', 'in'], fb:['Facebook', 'facebook'], x:['X', 'x'], ig:['Instagram', 'instagram'], yt:['YouTube', 'youtube'], tt:['TikTok', 'tiktok']};
// social brand icons, inline (Simple Icons, CC0); LinkedIn as the plain "in" mark
const SOC_SVG = {"facebook": "<svg class=\"si\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z\"/></svg>", "x": "<svg class=\"si\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z\"/></svg>", "instagram": "<svg class=\"si\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077\"/></svg>", "youtube": "<svg class=\"si\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z\"/></svg>", "tiktok": "<svg class=\"si\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z\"/></svg>"};
const socIco = k => SOCN[k][1] === 'in' ? '<b class="lin" aria-hidden="true">in</b>' : SOC_SVG[SOCN[k][1]] || `<i class="bi bi-${SOCN[k][1]}" aria-hidden="true"></i>`;
const socHandle = (k, u) => decodeURIComponent(u.replace(/^https?:\/\/(www\.)?[^/]+\//, '').replace(/^(company|school|showcase)\//, '').replace(/\/$/, ''));
// what a social link shows: the handle, or the platform's name where the address is only an id
const socShow = (k, u) => { const h = socHandle(k, u).split(/[?#]/)[0].replace(/^(c|user)\//, ''); return !h || /^(channel|profile\.php|pages?)\b/.test(h) ? SOCN[k][0] + (k === 'yt' ? ' channel' : ' page') : h; };
const EVT = {
  listed: e => 'Added to the register data', delisted: e => 'No longer on the register data', renamed: e => `Renamed from ${tc(e.a)}`, status: e => `Status changed to \u201C${e.b}\u201D`,
  moved: e => `Registered office moved${e.b ? ' to ' + tc(e.b.replace(/ [A-Z0-9]+ [A-Z0-9]+$/, '')) + ' ' + (e.b.match(/[A-Z0-9]+ [A-Z0-9]+$/) || [''])[0] : ''}`, accounts: e => `Filed accounts made up to ${shortD(e.b)}`, 'accounts-type': e => `Accounts type changed to ${(ACC[e.b] || [e.b])[0].toLowerCase()}`,
  statement: e => 'Filed a confirmation statement', sic: e => `Business code changed to ${e.b || 'none'}`, 'owner-added': e => `New owner on record: ${e.b}`, 'owner-removed': e => `${e.a} no longer listed as an owner`,
  'web-found': e => `Website found: ${e.b}`, 'web-moved': e => `Website moved to ${e.b}`, 'office-seen': e => `Office postcode ${e.b} listed on its website`, 'office-gone': e => `Office postcode ${e.a} no longer on its website`,
  'area-added': e => `Website now lists ${(AREA[e.b] || e.b).toLowerCase()}`, 'social-added': e => `${(SOCN[e.a] || [e.a])[0]} account linked from its website`,
  'prices-found': e => 'Published prices found on its website', 'charge-new': e => +e.b - +e.a > 1 ? `Registered ${+e.b - +e.a} new charges` : 'Registered a new charge', 'charge-satisfied': e => +e.b - +e.a > 1 ? `${+e.b - +e.a} charges satisfied` : 'A charge was satisfied', 'price-changed': e => { const [k, a] = (e.a || '').split(' '); return `Published ${(PK[k] ? PK[k][0] : 'price').toLowerCase().replace(/, per hour$/, ' hourly rate')} fee changed from \u00A3${gb(+a)} to \u00A3${gb(+e.b)}`; },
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
const scPill = (sc, long = false) => sc == null ? '<span class="na">\u2014</span>' : `<span class="scp s${sc}" title="${NAME} checks: ${sc} of 6 passed">${long ? `${sc} of 6 passed` : `${sc}/6`}</span>`;
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';

// ---------- icons ----------
const ICO = {
  home:'<path d="M12 3.2 2.6 11a1 1 0 0 0 1.3 1.5l.6-.5V20a1.5 1.5 0 0 0 1.5 1.5h3.5v-6h5v6H18A1.5 1.5 0 0 0 19.5 20v-8l.6.5a1 1 0 0 0 1.3-1.5z"/>',
  grid:'<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
  pin:'<path fill-rule="evenodd" d="M12 2a7.5 7.5 0 0 0-7.5 7.5c0 5.3 6.2 11.6 6.9 12.3a.9.9 0 0 0 1.2 0c.7-.7 6.9-7 6.9-12.3A7.5 7.5 0 0 0 12 2zm0 4.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"/>',
  info:'<path fill-rule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-1.3 8.5v7h2.6v-7zm1.3-4.3a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z"/>',
  chart:'<path d="M4 20V10.5h3.6V20zm6.2 0V4h3.6v16zm6.2 0v-6.5H20V20z"/>',
  pulse:'<path d="M2 12.5h4.2l2.3-6 4 12.5 3-9.2 1.6 2.7H22v2.2h-5.9l-.9-1.5-3.2 9.8L8.4 10.8 7.6 14.7H2z"/>',
  tag:'<path fill-rule="evenodd" d="M2.5 11.4V4A1.5 1.5 0 0 1 4 2.5h7.4a1.5 1.5 0 0 1 1 .44l8.6 8.6a1.5 1.5 0 0 1 0 2.12l-7.4 7.4a1.5 1.5 0 0 1-2.12 0l-8.6-8.6a1.5 1.5 0 0 1-.44-1.06zM7.5 5.6a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8z"/>',
  map:'<path fill-rule="evenodd" d="M8.6 3.1a1 1 0 0 1 .8 0l5.6 2.4 5.1-2.2A1 1 0 0 1 21.5 4.2v14.1a1 1 0 0 1-.6.9l-5.5 2.4a1 1 0 0 1-.8 0L9 19.2l-5.1 2.2A1 1 0 0 1 2.5 20.5V6.4a1 1 0 0 1 .6-.9zM10 5.6v11.7l4 1.7V7.3z"/>',
  podium:'<path d="M9 7.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1V21H9zM2.5 12.5a1 1 0 0 1 1-1H7.5V21h-5zm14 3h4a1 1 0 0 1 1 1V21h-5zM12 1.8l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2L9.1 3.9l2-.3z"/>',
  doc:'<path fill-rule="evenodd" d="M6.5 2h7.4a1.5 1.5 0 0 1 1.06.44l4.6 4.6A1.5 1.5 0 0 1 20 8.1v12.4a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 5 20.5v-17A1.5 1.5 0 0 1 6.5 2zM8 12v1.9h8V12zm0 4v1.9h5.5V16zm5.5-12v4.5H18z"/>',
  filter:'<path d="M3.2 4h17.6a1 1 0 0 1 .8 1.6L15 14v5.4a1 1 0 0 1-.55.9l-3 1.5A1 1 0 0 1 10 20.9V14L2.4 5.6A1 1 0 0 1 3.2 4z"/>',
  db:'<path d="M12 2.5c4.7 0 8.5 1.6 8.5 3.5S16.7 9.5 12 9.5 3.5 7.9 3.5 6 7.3 2.5 12 2.5zM3.5 8.6C5.2 10 8.4 11 12 11s6.8-1 8.5-2.4V12c0 1.9-3.8 3.5-8.5 3.5S3.5 13.9 3.5 12zm0 6c1.7 1.4 4.9 2.4 8.5 2.4s6.8-1 8.5-2.4V18c0 1.9-3.8 3.5-8.5 3.5S3.5 19.9 3.5 18z"/>',
  cmp:'<path d="M3 4.5A1.5 1.5 0 0 1 4.5 3h5A1.5 1.5 0 0 1 11 4.5v15A1.5 1.5 0 0 1 9.5 21h-5A1.5 1.5 0 0 1 3 19.5zm10 0A1.5 1.5 0 0 1 14.5 3h5A1.5 1.5 0 0 1 21 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-5a1.5 1.5 0 0 1-1.5-1.5z"/>',
  code:'<path d="M8.3 5.9 2.2 12l6.1 6.1 1.6-1.6L5.4 12l4.5-4.5zm7.4 0-1.6 1.6 4.5 4.5-4.5 4.5 1.6 1.6 6.1-6.1z"/>',
  scale:'<path d="M11 3h2v2.1l5.5 1.4 2.4 6.3A3.5 3.5 0 0 1 18 15a3.5 3.5 0 0 1-2.9-2.2l2.1-5.4L13 6.3V19h4v2H7v-2h4V6.3L6.8 7.4l2.1 5.4A3.5 3.5 0 0 1 6 15a3.5 3.5 0 0 1-2.9-2.2l2.4-6.3L11 5.1zM6 8.6l-1.4 3.7h2.8zm12 0-1.4 3.7h2.8z"/>',
};
Object.assign(ICO, {
  list:'<path d="M3 5.5A1.5 1.5 0 0 1 4.5 4h1A1.5 1.5 0 0 1 7 5.5v1A1.5 1.5 0 0 1 5.5 8h-1A1.5 1.5 0 0 1 3 6.5zm6 0A1.5 1.5 0 0 1 10.5 4h9A1.5 1.5 0 0 1 21 5.5v1A1.5 1.5 0 0 1 19.5 8h-9A1.5 1.5 0 0 1 9 6.5zm-6 6A1.5 1.5 0 0 1 4.5 10h1A1.5 1.5 0 0 1 7 11.5v1A1.5 1.5 0 0 1 5.5 14h-1A1.5 1.5 0 0 1 3 12.5zm6 0a1.5 1.5 0 0 1 1.5-1.5h9a1.5 1.5 0 0 1 1.5 1.5v1a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 9 12.5zm-6 6A1.5 1.5 0 0 1 4.5 16h1A1.5 1.5 0 0 1 7 17.5v1A1.5 1.5 0 0 1 5.5 20h-1A1.5 1.5 0 0 1 3 18.5zm6 0a1.5 1.5 0 0 1 1.5-1.5h9a1.5 1.5 0 0 1 1.5 1.5v1a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 9 18.5z"/>',
  flag:'<path d="M5 2.5a1 1 0 0 1 1 1V4h12.6a1 1 0 0 1 .8 1.6L16.6 9.5l2.8 3.9a1 1 0 0 1-.8 1.6H6v6.5a1 1 0 1 1-2 0v-18a1 1 0 0 1 1-1z"/>',
  check:'<path fill-rule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm4.7 6.3a1 1 0 0 0-1.4 0L10.5 13l-1.8-1.8a1 1 0 1 0-1.4 1.4l2.5 2.5a1 1 0 0 0 1.4 0l5.5-5.4a1 1 0 0 0 0-1.4z"/>',
  shield:'<path fill-rule="evenodd" d="M11.6 2.1a1 1 0 0 1 .8 0l7.5 3a1 1 0 0 1 .6.9v5.2c0 4.8-3.2 8.9-8.2 10.7a1 1 0 0 1-.6 0C6.7 20.1 3.5 16 3.5 11.2V6a1 1 0 0 1 .6-.9zm4.1 7.2a1 1 0 0 0-1.4 0L11 12.6l-1.3-1.3a1 1 0 1 0-1.4 1.4l2 2a1 1 0 0 0 1.4 0l4-4a1 1 0 0 0 0-1.4z"/>',
  building:'<path fill-rule="evenodd" d="M4.5 2h9A1.5 1.5 0 0 1 15 3.5V8h4.5A1.5 1.5 0 0 1 21 9.5V20h1v2H2v-2h1V3.5A1.5 1.5 0 0 1 4.5 2zM6 5v2h2V5zm4 0v2h2V5zM6 9v2h2V9zm4 0v2h2V9zm-4 4v2h2v-2zm4 0v2h2v-2zm6-1v2h2v-2zm0 4v2h2v-2zm-8 1v3h4v-3z"/>',
  case:'<path fill-rule="evenodd" d="M9 3h6a1.5 1.5 0 0 1 1.5 1.5V6h3A1.5 1.5 0 0 1 21 7.5V11H3V7.5A1.5 1.5 0 0 1 4.5 6h3V4.5A1.5 1.5 0 0 1 9 3zm.5 2v1h5V5zM3 12.5h7.5V14h3v-1.5H21v6a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/>',
  cal:'<path d="M4.5 4H7V3a1 1 0 0 1 2 0v1h6V3a1 1 0 1 1 2 0v1h2.5A1.5 1.5 0 0 1 21 5.5V8H3V5.5A1.5 1.5 0 0 1 4.5 4zM3 9.5h18v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5z"/>',
  people:'<path d="M9 3.5a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM2 19c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5v1a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1zm14.5-15a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zm1.3 9.6c2.5.5 4.2 2.3 4.2 4.9V20a1 1 0 0 1-1 1h-3.2c.1-.3.2-.6.2-1v-1c0-2.1-.9-3.9-2.4-5.2.7-.2 1.4-.2 2.2-.2z"/>',
  key:'<path fill-rule="evenodd" d="M15 2a7 7 0 1 1-2.4 13.6L11 17.2V19H9v2H6.5A1.5 1.5 0 0 1 5 19.5v-2.4a1.5 1.5 0 0 1 .44-1.06l3-3A7 7 0 0 1 15 2zm1.5 4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"/>',
  calc:'<path fill-rule="evenodd" d="M6.5 2h11A1.5 1.5 0 0 1 19 3.5v17a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20.5v-17A1.5 1.5 0 0 1 6.5 2zm1 2.5v4h9v-4zm0 6.5v2h2v-2zm3.5 0v2h2v-2zm3.5 0v2h2v-2zm-7 3.5v2h2v-2zm3.5 0v2h2v-2zm3.5 0v5h2v-5zm-7 3.5v1.5h2V18zm3.5 0v1.5h2V18z"/>',
  web:'<path fill-rule="evenodd" d="M4.5 3h15A1.5 1.5 0 0 1 21 4.5V7H3V4.5A1.5 1.5 0 0 1 4.5 3zm1.5 1.3a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8zm3 0a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8z"/><path d="M3 8.5h18v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5z"/>'
});
const CHEV = '<svg class="chev" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.3 9.3a1 1 0 0 1 1.4 0L12 13.6l4.3-4.3a1 1 0 1 1 1.4 1.4l-5 5a1 1 0 0 1-1.4 0l-5-5a1 1 0 0 1 0-1.4z"/></svg>';
// a sidebar section: a filled icon, its name and a chevron; collapses. The panel opens the first one.
const acc = (icon, head, inner) => `<details class="sacc"><summary>${ico(icon)}<span>${head}</span>${CHEV}</summary><div class="sab">${inner}</div></details>`;
const ico = k => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICO[k]}</svg>`;
const MODEBTN = `<button class="mode" id="mode" title="Light or dark mode" type="button" aria-label="Switch to dark mode"><svg class="moon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.6 14.3a.9.9 0 0 0-1.2-1A7.5 7.5 0 0 1 10.7 4.6a.9.9 0 0 0-1-1.2A9 9 0 1 0 20.6 14.3z"/></svg><svg class="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="currentColor" stroke="none"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></button>`;
const ICON_ATTR = `alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onload="if(this.naturalWidth<24){this.remove()}else{this.parentNode.classList.add('hf')}" onerror="this.remove()"`;
const iconOf = f => f.web && (f.web.icon || f.web.logo) || '';
const monoSpan = (f, cls = 'mono') => `<span class="${cls}${mono(f).length > 3 ? ' m4' : ''}">${esc(mono(f))}${iconOf(f) ? `<img src="${esc(iconOf(f))}" ${ICON_ATTR}>` : ''}</span>`;

// ---------- layout ----------
const CSS = ['src/base.css', 'src/blog.css', 'src/dash.css', 'src/theme.css', 'src/spacing.css', 'src/shell.css', 'src/pulse.css', 'src/pages.css', 'src/law.css', 'src/ui.css', 'src/firm2.css', 'src/scale.css', 'src/system.css'].map(f => fs.readFileSync(f, 'utf8')).join('\n');
// the menu: one list, used in the header, the side menu, the mobile menu and the footer
const MENU = [
  ['insights/', 'insights', 'chart', 'Dashboard', 'Market dashboard'],
  ['directory/', 'dir', 'grid', 'Directory', 'Law firm directory'],
  ['pricing/', 'pricing', 'tag', 'Pricing', 'Published prices'],
  ['regions/', 'regions', 'map', 'Regions', 'Regions and towns'],
  ['rankings/', 'rankings', 'podium', 'Rankings', 'Rankings'],
  ['changes/', 'changes', 'pulse', 'Market moves', 'Market moves'],
  ...(T_ON ? [['tenders/', 'tenders', 'doc', 'Tenders', 'Open tenders']] : []),
  ['index/', 'index', 'doc', 'Index', 'UK Legal Market Monitor'],
  ['api/', 'api', 'code', 'API & MCP', 'API and MCP'],
];
const HEAD_MENU = ['insights', 'dir', 'pricing', 'regions', 'rankings', 'index', 'api'];
const nav = (L, active) => `<header class="nav"><div class="wrap">
<a class="brand" href="${L('')}" aria-label="${NAME} home">${NAME}</a>
<nav class="links" aria-label="Main">${MENU.filter(m => HEAD_MENU.includes(m[1])).map(([u, k, , l]) => `<a href="${L(u)}"${active === k ? ' aria-current="page"' : ''}>${esc(l)}</a>`).join('')}</nav>
<a class="spons" href="mailto:${EMAIL}?subject=Claim%20a%20listing">Claim your firm</a><button class="mbtn" id="mbtn" type="button" aria-label="Menu" aria-expanded="false" aria-controls="mnav"><svg class="i-open" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="5.5" width="18" height="2.6" rx="1"/><rect x="3" y="10.7" width="18" height="2.6" rx="1"/><rect x="3" y="15.9" width="18" height="2.6" rx="1"/></svg><svg class="i-close" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="2.5" y="10.7" width="19" height="2.6" rx="1" transform="rotate(45 12 12)"/><rect x="2.5" y="10.7" width="19" height="2.6" rx="1" transform="rotate(-45 12 12)"/></svg></button></div>
<nav class="mnav" id="mnav" aria-label="Mobile"><div class="wrap">
${MENU.map(([u, , , , l]) => `<a href="${L(u)}">${esc(l)} <span aria-hidden="true">\u203A</span></a>`).join('')}<a href="${L('about/')}">About the data <span aria-hidden="true">\u203A</span></a>
<p class="nh">Biggest towns</p><div class="cats">${TOWN_LIST.filter(([t]) => TOWN_PAGED.has(t)).slice(0, 8).map(([t]) => `<a href="${L(townPath(t))}">Solicitors in ${esc(t)} <span aria-hidden="true">\u203A</span></a>`).join('')}</div>
</div></nav></header>`;
const footer = () => `<footer class="foot"><div class="wrap"><span>\u00A9 ${NOW.getUTCFullYear()} ${NAME}. Company data from Companies House, licensed under the Open Government Licence v3.0. Facts only: not legal advice, and not a register of regulated firms.</span></div></footer>`;
const ORG_ID = SITE + '/#org', WEB_ID = SITE + '/#website';
const graphLD = ({canon, title, desc, main, crumbs}) => ld => {
  const nodes = ld.map(({['@context']: _, ...n}) => n);
  const site = {'@type':'WebSite', '@id':WEB_ID, name:NAME, url:SITE + '/', inLanguage:'en-GB', publisher:{'@id':ORG_ID}};
  const org = {'@type':'Organization', '@id':ORG_ID, name:NAME, url:SITE + '/', logo:{'@type':'ImageObject', url:SITE + '/assets/logo-512.png'}, description:'Directory of UK law firms built from the Companies House register.'};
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
// detail pages: Back (to wherever you came from on the site, filters and scroll kept; else the parent page) and the trail
const crumbBar = (L, crumbs) => `<nav class="crumbs" aria-label="Breadcrumb"><ol>${[['Home', ''], ...crumbs].map(([n, u], i, a) => i === a.length - 1 ? `<li aria-current="page"><span>${esc(n)}</span></li>` : `<li><a href="${L(u)}">${esc(n)}</a></li>`).join('')}</ol></nav>`;
const cur = (on, exact) => on ? ` aria-current="${exact ? 'page' : 'true'}"` : '';
const sideNav = (L, active, p) => `<nav class="anav" aria-label="Main"><a href="${L('')}"${cur(active === 'home', true)}>${ico('home')}Home</a>${MENU.map(([u, k, ic, l]) => `<a href="${L(u)}"${cur(active === k, p === u)}>${ico(ic)}${esc(l)}${k === 'dir' ? `<em>${gb(LIVE.length)}</em>` : k === 'pricing' && PRICED.length ? `<em>${gb(PRICED.length)}</em>` : ''}</a>`).join('')}<a href="${L('about/')}"${cur(active === 'about', true)}>${ico('info')}About the data</a></nav>`;
// the intelligence sidebar: every data view, grouped; a section's own pages open beneath it when you're in it
const dashSide = (L, p) => {
  const on = u => p === u || (u === 'directory/' && (p.startsWith('firms/') || p === 'firm/')) || (u === 'solicitors-in/' && p.startsWith('solicitors-in/')) || (u === 'index/' && p.startsWith('index/')) || (u === 'regions/' && p.startsWith('regions/')) || (u === 'pricing/' && p.startsWith('pricing/')) || (u === 'data/' && p.startsWith('data/'));
  const a = (u, label, em) => `<a href="${L(u)}"${on(u) ? ` aria-current="${p === u ? 'page' : 'true'}"` : ''}>${esc(label)}${em != null ? `<em>${em}</em>` : ''}</a>`;
  const sub = (show, items) => show ? `<div class="dsub2">${items.map(([u, l, em]) => `<a href="${L(u)}"${cur(p === u, true)}>${esc(l)}${em != null ? `<em>${em}</em>` : ''}</a>`).join('')}</div>` : '';
  return `<a class="dback" href="${L('')}"><span aria-hidden="true">\u2039</span> Home</a>
<nav class="sgrp dg" aria-label="Overview"><div class="sgh">Overview</div>${a('insights/', 'Dashboard', null, 'chart')}${a('charts/', 'Trends and forecasts', null, 'pulse')}${a('regions/', 'Regional intelligence', null, 'map')}${sub(p.startsWith('regions/'), REG_ON.map(r => [regPath(r), r, gb(REGF[r].length)]))}${a('index/', 'Market Monitor', null, 'doc')}${sub(p.startsWith('index/'), EDITIONS.map(m => [idxPath(m), mLabel(m), idxOf(m)]))}</nav>
<nav class="sgrp dg" aria-label="Directory"><div class="sgh">Directory</div>${a('directory/', 'Law firms', gb(LIVE.length), 'grid')}${a('solicitors-in/', 'Towns', gb(TOWN_LIST.filter(([, l]) => l.length >= TOWN_MIN).length), 'pin')}${a('explorer/', 'Data Explorer', null, 'filter')}</nav>
<nav class="sgrp dg" aria-label="Data intelligence"><div class="sgh">Data intelligence</div>${a('pricing/', 'Pricing intelligence', gb(PRICED.length), 'tag')}${sub(p.startsWith('pricing/'), PSEC_ON.map(sec => [pricePath(sec.s), sec.short, gb(PRICED.filter(f => sec.keys.some(k => pv(f, k) != null)).length)]))}${a('changes/', 'Market trends', null, 'pulse')}${T_ON ? a('tenders/', 'Open tenders', T_OPEN.length ? gb(T_OPEN.length) : null, 'doc') + a('tenders/awarded/', 'Recently awarded', null, 'podium') : ''}${a('rankings/', 'Rankings', null, 'podium')}${a('explorer/?view=compare', 'Compare firms', null, 'cmp')}</nav>
<nav class="sgrp dg" aria-label="Research tools"><div class="sgh">Research tools</div>${a('research/', 'Market research', null, 'chart')}${a('reports/', 'Reports', null, 'doc')}${a('guides/', 'Guides', null, 'doc')}${a('data/', 'Datasets', String(DATASETS.length), 'db')}${a('api/', 'API & MCP', null, 'code')}${a('about/', 'About the data', null, 'info')}</nav>
<div class="dsoon"><div class="sgh">Coming soon</div><span>Ask SolicitorData AI</span><span>Regulatory data</span><span>Saved research and alerts</span></div>`;
};
// collapsible sidebar (icon rail on desktop) and search boxes that work without native form submission (the claude.ai viewer blocks it)
const GCOL = "<button type=\"button\" class=\"gcol\" id=\"gcol\" aria-label=\"Collapse sidebar\" aria-pressed=\"false\" title=\"Collapse sidebar\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M9 4v16\"/><path d=\"M16 10l-2 2 2 2\"/></svg></button>";
const SB_EARLY = ";try{if(localStorage.getItem('sd-sb')==='c')document.documentElement.dataset.sb='c'}catch(e){}";
const SB_JS = "<script data-sb>(()=>{document.querySelectorAll('form.gsearch,form.hsearch').forEach(f=>f.addEventListener('submit',e=>{if(e.defaultPrevented)return;e.preventDefault();const i=f.querySelector('input[name=q]'),v=i?i.value.trim():'';location.href=f.getAttribute('action')+(v?'?q='+encodeURIComponent(v):'')}));const r=document.documentElement,b=document.getElementById('gcol'),s=document.getElementById('side');if(!b||!s)return;const wide=()=>matchMedia('(min-width:981px)').matches,isC=()=>r.dataset.sb==='c';let tip=null;const set=(c,save)=>{if(save){r.classList.add('sbanim');setTimeout(()=>{r.classList.remove('sbanim');dispatchEvent(new Event('resize'))},230)}if(c)r.dataset.sb='c';else delete r.dataset.sb;const t=c?'Expand sidebar':'Collapse sidebar';b.setAttribute('aria-pressed',c);b.setAttribute('aria-label',t);b.title=t;if(tip)tip.classList.remove('on');if(save)try{localStorage.setItem('sd-sb',c?'c':'')}catch(e){}};set(isC());b.addEventListener('click',()=>set(!isC(),true));const lab=el=>{const t=el.matches('form')?el.querySelector('input'):el.querySelector('span');return t?(t.placeholder||t.textContent).trim():''};const item=e=>e.target.closest&&e.target.closest('.snav a,.sacc>summary,.gsearch');s.addEventListener('pointerover',e=>{const el=item(e);if(!el||!isC()||!wide())return;if(!tip){tip=document.createElement('div');tip.className='sbtip';tip.setAttribute('aria-hidden','true');document.body.appendChild(tip)}const q=el.getBoundingClientRect();tip.textContent=lab(el);tip.style.left=(s.getBoundingClientRect().right+8)+'px';tip.style.top=(q.top+q.height/2)+'px';tip.classList.add('on')});s.addEventListener('pointerout',e=>{if(tip&&!(e.relatedTarget&&item({target:e.relatedTarget})))tip.classList.remove('on')});s.addEventListener('scroll',()=>{if(tip)tip.classList.remove('on')},{passive:true});s.addEventListener('click',e=>{if(!isC()||!wide())return;const m=e.target.closest('.sacc>summary');if(m){e.preventDefault();set(false,true);m.parentElement.open=true;return}const q=e.target.closest('.gsearch');if(q){e.preventDefault();set(false,true);const i=q.querySelector('input');if(i)i.focus()}},true);s.addEventListener('focusin',e=>{if(isC()&&wide()&&e.target.matches('.gsearch input'))set(false,true)})})();</script>";
// a card left alone on its row (half or two-thirds width, blank space beside it) stretches to the full width
const FILL_JS = "<script data-fill>(()=>{const run=()=>{for(const g of document.querySelectorAll('.dgrid,.insg,.dsgrid,.tnd,.pcols,.minis')){const K=[...g.children];K.forEach(k=>k.classList.remove('rfill'));const cs=getComputedStyle(g);if(cs.display!=='grid'||cs.gridTemplateColumns.split(' ').length<2)continue;const rows=new Map();for(const k of K){if(k.hidden||!k.offsetParent)continue;const t=Math.round(k.offsetTop);if(!rows.has(t))rows.set(t,[]);rows.get(t).push(k)}const W=g.clientWidth;for(const r of rows.values())if(r.length===1&&r[0].offsetWidth<W*.8)r[0].classList.add('rfill')}};let t;const go=()=>{clearTimeout(t);t=setTimeout(run,80)};run();addEventListener('load',run);addEventListener('resize',go);const d=document.getElementById('dash');if(d)new MutationObserver(go).observe(d,{childList:true,subtree:true})})();</script>";
const HOME_SUBMIT = "<script data-sb>(()=>{document.querySelectorAll('form.gsearch,form.hsearch').forEach(f=>f.addEventListener('submit',e=>{if(e.defaultPrevented)return;e.preventDefault();const i=f.querySelector('input[name=q]'),v=i?i.value.trim():'';location.href=f.getAttribute('action')+(v?'?q='+encodeURIComponent(v):'')}));})();</script>";
const SEARCH_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M10.5 2.5a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm0 2.7a5.3 5.3 0 1 0 0 10.6 5.3 5.3 0 0 0 0-10.6z"/><path d="M15.4 17.3l1.9-1.9 4.3 4.3a1.35 1.35 0 0 1-1.9 1.9z"/></svg>';
// ---------- app shell: sections along the top, the page's own controls down the side ----------
const SECTIONS = [
  ['Overview', [['insights/', 'Dashboard'], ['charts/', 'Trends'], ['regions/', 'Regions']]],
  ['Directory', [['directory/', 'Law firms'], ['solicitors-in/', 'Towns'], ['solicitors/', 'Practice areas'], ['explorer/', 'Data Explorer'], ['explorer/?view=compare', 'Compare firms']]],
  ['Intelligence', [['pricing/', 'Pricing'], ['changes/', 'Market moves'], ...(T_ON ? [['tenders/', 'Open tenders'], ['tenders/awarded/', 'Recently awarded']] : []), ['consolidation/', 'Consolidation'], ['borrowing/', 'Borrowing'], ['talent/', 'Talent'], ['rankings/', 'Rankings']]],
  ['Research', [['index/', 'Market Monitor'], ['research/', 'Market research'], ['reports/', 'Reports'], ['guides/', 'Guides']]],
  ['Data', [['data/', 'Datasets'], ['api/', 'API & MCP'], ['about/', 'About the data']]],
];
const SUB_RX = {'rankings/': /^rankings\//, 'directory/': /^(directory|firms|firm)\//, 'regions/': /^regions\//, 'index/': /^index\//, 'solicitors-in/': /^solicitors-in\//, 'solicitors/': /^solicitors\//, 'pricing/': /^pricing\//, 'data/': /^data\//, 'guides/': /^guides\//};
const subOn = (u, p) => u === p || !!(SUB_RX[u] && SUB_RX[u].test(p));
const secOf = p => SECTIONS.find(([, subs]) => subs.some(([u]) => subOn(u, p))) || SECTIONS[0];
const BURGER = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="5.5" width="18" height="2.6" rx="1"/><rect x="3" y="10.7" width="18" height="2.6" rx="1"/><rect x="3" y="15.9" width="18" height="2.6" rx="1"/></svg>';
const subLinks = (L, p, subs) => subs.map(([u, l]) => `<a href="${L(u)}"${subOn(u, p) ? ' aria-current="page"' : ''}>${esc(l)}</a>`).join('');
const gtop = (L, p, lab, rail = false) => { const [cur] = p === '' ? [null] : secOf(p);
  return `<header class="gtop" id="gtop">
<button type="button" class="gbtn gmenu" data-open="navd" aria-controls="navd" aria-expanded="false" aria-label="Menu">${BURGER}</button>${rail ? GCOL : ''}
<a class="gbrand" href="${L('insights/')}" aria-label="${NAME} Intelligence dashboard"><b>${NAME}</b><small>Intelligence</small></a>
<nav class="gnav" aria-label="Sections">${SECTIONS.map(([s, subs], i) => `<a href="${L(subs[0][0])}" data-sec="${i}"${s === cur ? ' class="on" aria-current="true"' : ''}>${s}</a>`).join('')}</nav>
<span class="gsp"></span>
${lab ? `<button type="button" class="gbtn gctl" data-open="side" aria-controls="side" aria-expanded="false">${esc(lab)}</button>` : ''}${MODEBTN}
</header>`; };
const navDrawer = (L, p) => `<div class="navd" id="navd" aria-label="Menu"><div class="ah"><a class="sdmark" href="${L('insights/')}"><span>${NAME}<small>Intelligence</small></span></a><button type="button" class="sclose" data-close aria-label="Close menu">×</button></div>
${SIDE_SEARCH(L, 'tq2')}
<a class="dback" href="${L('')}"><span aria-hidden="true">‹</span> Home</a>
${SECTIONS.map(([s, subs]) => `<nav class="slist" aria-label="${s}"><div class="sgh">${s}</div>${subLinks(L, p, subs)}</nav>`).join('')}
<div class="nfoot"><button type="button" class="mode mode2" aria-label="Switch to dark mode">Light or dark mode</button></div></div>`;
const SIDE_SEARCH = (L, id = 'tq') => `<form class="gsearch ssearch" role="search" action="${L('search/')}" method="get">${SEARCH_ICON}<label class="vh" for="${id}">Search law firms</label><input id="${id}" name="q" type="search" placeholder="Search law firms" autocomplete="off"><kbd class="skbd" aria-hidden="true">/</kbd></form>`;
// the section's pages, at the top of the sidebar: the page you're on, with a back button to the others
const SUB_ICO = {'reports/':'doc', 'guides/':'doc', 'charts/':'pulse', 'solicitors/':'case', 'insights/':'chart', 'regions/':'map', 'index/':'pulse', 'directory/':'grid', 'solicitors-in/':'home', 'explorer/':'filter', 'pricing/':'tag', 'changes/':'pulse', 'consolidation/':'key', 'borrowing/':'building', 'talent/':'people', 'rankings/':'podium', 'explorer/?view=compare':'cmp', 'research/':'chart', 'data/':'db', 'api/':'code', 'about/':'info'};
const secNav = (L, p) => { const [sec, subs] = secOf(p), cur = subs.find(([u]) => subOn(u, p)) || subs[0];
  const item = ([u, l], on) => `<a href="${L(u)}"${on ? ' aria-current="page"' : ''}>${ico(SUB_ICO[u] || 'list')}<span>${esc(l)}</span></a>`;
  // every page in the section stays visible, the current one marked; the top nav swaps in another section's list on hover/focus
  return `<div class="snav snflat">${SECTIONS.map(([s, ss], i) => `<nav class="snl" id="snl${s === sec ? '' : i}" data-sec="${i}" aria-label="${esc(s)}"${s === sec ? '' : ' hidden'}><div class="snl-h">${esc(s)}</div>${ss.map(x => item(x, x === cur)).join('')}</nav>`).join('')}</div>`; };
// a page's own controls: [label, html] (a bare string is a filter panel), under the section's pages
const sidePanel = (side, top = '', L) => { const [lab, html] = Array.isArray(side) ? side : side ? ['Filters', side] : ['Menu', ''];
  return `<aside class="aside" id="side" aria-label="${esc(lab)}"><div class="ah"><b>${esc(lab)}</b><button type="button" class="sclose" data-close aria-label="Close ${esc(lab.toLowerCase())}">×</button></div><div class="sbody">${top ? SIDE_SEARCH(L) + top : ''}${html.replace('<details class="sacc">', '<details class="sacc" open>')}</div></aside>`; };
const SIDE_ICO = {Research:'chart', 'Practice areas':'case', Regions:'map', Editions:'pulse', Services:'tag', Towns:'home', Datasets:'db', Rankings:'podium', Consolidation:'key', Borrowing:'building', Tools:'calc', 'Market analysis, UK':'chart'};
const sideList = (L, p, head, items) => acc(SIDE_ICO[head] || 'list', esc(head), `<nav class="slist" aria-label="${esc(head)}">${items.map(([u, l, em, at = '']) => `<a href="${/^[#?]/.test(u) ? u : L(u)}"${u === p ? ' aria-current="page"' : ''}${at}>${esc(l)}${em != null ? `<em>${em}</em>` : ''}</a>`).join('')}</nav>`);
const SIDE_REG = (L, p) => ['Regions', sideList(L, p, 'Regions', [['regions/', 'All regions', null], ...REG_ON.map(r => [regPath(r), r, gb(REGF[r].length)])])];
const SIDE_IDX = (L, p) => ['Editions', sideList(L, p, 'Editions', EDITIONS.map(m => [idxPath(m), mLabel(m), idxOf(m)]))];
const SIDE_PRICE = (L, p) => ['Services', sideList(L, p, 'Services', [['pricing/', 'All services', gb(PRICED.length)], ...PSEC_ON.map(sec => [pricePath(sec.s), sec.short, gb(PRICED.filter(f => sec.keys.some(k => pv(f, k) != null)).length)])])];
const SIDE_TOWN = (L, p) => ['Towns', sideList(L, p, 'Towns', [['solicitors-in/', 'All towns', null], ...TOWN_LIST.filter(([t]) => TOWN_PAGED.has(t)).map(([t, l]) => [townPath(t), t, gb(l.length)])])];
const SIDE_DATA = (L, p) => ['Datasets', sideList(L, p, 'Datasets', [['data/', 'All datasets', String(DATASETS.length)], ...DATASETS.map(x => [dataPath(x.s), x.h, null])])];
const shell = (L, active, p, body, crumbs, dash, side = '') => { const lab = side ? (Array.isArray(side) ? side[0] : 'Filters') : '', top = p === '' ? '' : secNav(L, p);
  return `<a class="skip" href="#content">Skip to content</a>
${gtop(L, p, lab, !!(side || top))}
<div class="appx dsh${side || top ? '' : ' noside'}">
${side || top ? sidePanel(side, top, L) : ''}
<div class="amain">
<div class="pgc" id="content">
${crumbs && crumbs.length >= 2 ? `<div class="bcb">${crumbBar(L, crumbs)}</div>` : ''}
${/<main[\s>]/.test(body) ? body : `<main>${body}</main>`}
${footer(L, true)}
</div></div></div>
${navDrawer(L, p)}
<div class="scrim" id="scrim" hidden></div>`; };
const SHELL_JS = `<script>{const $=i=>document.getElementById(i),k=$('scrim');let cur=null,from=null;const ex=(el,v)=>document.querySelectorAll('[aria-controls="'+el.id+'"]').forEach(b=>b.setAttribute('aria-expanded',v));
const hide=()=>{if(!cur)return;cur.classList.remove('open');ex(cur,false);k.hidden=true;document.body.style.overflow='';const f=from;cur=from=null;if(f)f.focus()};
const show=(el,b)=>{if(!el)return;if(cur)hide();cur=el;from=b||null;el.classList.add('open');ex(el,true);k.hidden=false;document.body.style.overflow='hidden';const c=el.querySelector('[data-close]');if(c)c.focus()};
window.sdFilters=v=>v?show($('side')):hide();
{const b=$('bcback');if(b){let same=false;try{same=!!document.referrer&&new URL(document.referrer).origin===location.origin&&document.referrer!==location.href}catch(e){}if(same){b.title='Back to the page you came from';b.addEventListener('click',e=>{if(history.length>1){e.preventDefault();history.back()}})}}}
const accOn=()=>document.querySelectorAll('#side details.sacc:not([open])').forEach(d=>{if(d.querySelector('[aria-current],input[type=checkbox]:checked,input[type=radio]:checked:not([value=""]),[role=tab][aria-selected=true]:not(:first-child)')||[...d.querySelectorAll('input[type=number]')].some(i=>i.value)||[...d.querySelectorAll('select')].some(s=>s.selectedIndex>0))d.open=true});
window.sdAcc=accOn;addEventListener('load',accOn);addEventListener('pageshow',accOn);
document.addEventListener('click',e=>{const o=e.target.closest('[data-open]');if(o){show($(o.dataset.open),o);return}if(e.target.closest('[data-close]')||e.target===k)hide()});
{const a=document.querySelector('#side'),open=(l,b,key)=>{if(!a||!l)return false;a.classList.add('snopen');a.querySelectorAll('.snl').forEach(x=>x.hidden=x!==l);if(b)b.setAttribute('aria-expanded','true');if(window.innerWidth<=980&&window.sdShow)sdShow(a);if(key){const f=l.querySelector('a[aria-current]')||l.querySelector('a');if(f)f.focus()}return true};
const b=document.querySelector('.snback');if(b)b.addEventListener('click',e=>open($('snl'),b,!e.detail));
}
document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();if((e.key==='/'||(e.key==='k'&&(e.metaKey||e.ctrlKey)))&&!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)){const q=$('tq');if(q&&q.offsetParent){e.preventDefault();q.focus()}}});matchMedia('(min-width:981px)').addEventListener('change',e=>{if(e.matches)hide()})}</script>`;
const page = ({p, depth, title, desc, active, body, ld = [], scripts = '', type = 'website', robots = '', app = false, site = false, crumbs = null, main = null, dash = false, side = ''}) => {
  const L = linker(depth), canon = SITE + '/' + p;
  ld = ld.map(x => x['@type'] === 'Dataset' ? {publisher:{'@id':ORG_ID}, ...DS_MORE, ...x, ...(DS_DL[p] || {})} : x);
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
<meta property="og:type" content="${type}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${canon}"><meta property="og:site_name" content="${NAME}"><meta property="og:locale" content="en_GB"><meta property="og:image" content="${SITE}/assets/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${NAME}: UK law firm intelligence"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${SITE}/assets/og.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<script>try{document.documentElement.dataset.mode=localStorage.getItem('sd-mode')||'light'}catch(e){document.documentElement.dataset.mode='light'}${SB_EARLY}</script>
<link rel="icon" href="${L('favicon.ico')}" sizes="48x48"><link rel="icon" href="${L('assets/icon.svg')}" type="image/svg+xml"><link rel="apple-touch-icon" href="${L('apple-touch-icon.png')}">
<link rel="stylesheet" href="${L('assets/site.css')}">
<script type="application/ld+json">${JSON.stringify(graph(ld)).replace(/</g, '\\u003c')}</script>
</head>
${site ? `<body class="site">
<a class="skip" href="#content">Skip to content</a>
<header class="gtop ghome" id="gtop"><a class="gbrand" href="${L('')}" aria-label="${NAME} home"><b>${NAME}</b><small>Intelligence</small></a><a class="gcta" href="${L('insights/')}">Open dashboard <span aria-hidden="true">\u2192</span></a></header>
<main id="content">${body}</main>
${footer(L, false)}
<div class="scrim" id="scrim" hidden></div>` : `<body class="app${app ? '' : ' shell'}">
${app ? body : shell(L, active, p, body, crumbs, dash, side)}`}
<script>{const r=document.documentElement,B=[...document.querySelectorAll('.mode')];if(B.length){const lab=()=>B.forEach(b=>b.setAttribute('aria-label',r.dataset.mode==='dark'?'Switch to light mode':'Switch to dark mode'));lab();B.forEach(b=>b.addEventListener('click',()=>{r.dataset.mode=r.dataset.mode==='dark'?'light':'dark';lab();try{localStorage.setItem('sd-mode',r.dataset.mode)}catch(e){}}))}}</script>
<script>{const b=document.getElementById('mbtn'),n=document.getElementById('mnav');if(b&&n){const set=o=>{b.setAttribute('aria-expanded',o);b.setAttribute('aria-label',o?'Close menu':'Menu');n.classList.toggle('open',o)};b.addEventListener('click',()=>set(b.getAttribute('aria-expanded')!=='true'));n.addEventListener('click',e=>{if(e.target.closest('a'))set(false)});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&n.classList.contains('open')){set(false);b.focus()}})}}</script>
${SHELL_JS}
${site ? HOME_SUBMIT : SB_JS + FILL_JS}
${scripts}${site || scripts.includes('assets/home.js') ? '' : `<script src="${L('assets/home.js')}" defer></script>`}${/<table/.test(body) ? `\n<script src="${L('assets/cols.js')}" defer></script>` : ''}
</body>
</html>`;
};
const heroTiles = (list, on) => list.slice(0, 160).map((f, i) => `<span${on && on(f) ? ' class="on"' : ''}${i % 19 === 5 ? ' data-p' : ''}>${esc(mono(f))}</span>`).join('');
const statBar = st => `<div class="pbar"><dl class="pstats wrap">${st.map(([v, l]) => `<div><dt>${esc(l)}</dt><dd>${v}</dd></div>`).join('')}</dl></div>`;
const dhead = ({kicker = '', h1, lede = '', stats = [], tools = ''}) => `<div class="wrap dtop"><header class="dhd"><div class="dht"><h1>${h1}</h1>${lede ? `<p class="dl">${lede}</p>` : ''}</div>${tools || `<span class="dsnap">Updated ${esc(UPD)}</span>`}</header>${stats.length ? `<dl class="kpis">${stats.map(([v, l, s]) => `<div class="kpi"><dt>${esc(l)}</dt><dd>${v}</dd>${s ? `<span class="ks">${s}</span>` : ''}</div>`).join('')}</dl>` : ''}</div>`;
const phero = ({kicker = '', h1, lede = '', stats = [], tiles = RANKED, dash = false}) => dash ? dhead({kicker, h1, lede, stats}) : `<header class="phero${stats.length ? ' hb' : ''}"><div class="ptiles" aria-hidden="true"><div>${heroTiles(tiles, f => f.accR >= 4)}</div></div><div class="wrap">
${kicker ? `<p class="pk"><i></i>${esc(kicker)}</p>` : ''}
<h1>${h1}</h1>${lede ? `<p class="pl">${lede}</p>` : ''}
</div>${stats.length ? statBar(stats) : ''}</header>`;
const fmtTel = d => /^02/.test(d) ? d.replace(/^(\d{3})(\d{4})(\d{4})$/, '$1 $2 $3') : /^01(\d1|1)/.test(d) ? d.replace(/^(\d{4})(\d{3})(\d{4})$/, '$1 $2 $3') : /^01/.test(d) ? d.replace(/^(\d{5})(\d+)$/, '$1 $2') : d.replace(/^(\d{4})(\d{3})(\d+)$/, '$1 $2 $3');
const telA = d => `<a href="tel:+44${d.slice(1)}">${fmtTel(d)}</a>`;
const kv = pairs => '<dl class="kv">' + pairs.filter(p => p[1]).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('') + '</dl>';
const statusPill = f => `<span class="pill"><span class="dot${STL[f.stKey][0]}"></span>${esc(stLabel(f))}</span>`;
// every live firm is clickable: its own page, or in the preview (which can't hold 12,000 pages) one page that draws any firm from data
const LIVESET = new Set(LIVE);
const firmHref = (f, L) => hasPage(f) ? L(firmPath(f)) : MODE === 'preview' && LIVESET.has(f) ? L('firm/') + '?n=' + f.n : null;
const fname = (f, L, cls = 'nm') => firmHref(f, L) ? `<a class="${cls}" href="${firmHref(f, L)}">${esc(f.nm)}</a>` : `<span class="${cls}">${esc(f.nm)}</span>`;

// ---------- a table of firms (town pages) ----------
const firmTable = (list, L) => `<div class="tblw"><table class="tbl lawt twt"><thead><tr><th scope="col">Firm</th><th scope="col">Type</th><th scope="col">Founded</th><th scope="col">Checks</th><th scope="col">Status</th></tr></thead><tbody>${list.map(f => `<tr><td>${fname(f, L, 'bn')}<small>${esc(f.n)}${f.pc ? ' \u00B7 ' + esc(f.pc) : ''}</small></td><td>${esc(f.cat === 'Limited Liability Partnership' ? 'LLP' : 'Company')}</td><td>${f.inc ? esc(f.inc.slice(0, 4)) : '\u2014'}</td><td>${scPill(f.sc)}</td><td>${statusPill(f)}</td></tr>`).join('')}</tbody></table></div>`;

// ---------- directory ----------
const DIR_ICO = {Distance:'pin', Nation:'flag', Region:'pin', Status:'check', checks:'shield', Type:'building', 'Accounts filed':'doc', 'Practice area':'case', 'Firm age':'cal'};
// ---------- pagination: 100 firms a page, every page at its own crawlable address (base/page/N/), linked with plain <a href> ----------
const PER = 100;
const pages = n => Math.max(1, Math.ceil(n / PER));
const pgPath = (base, i) => i <= 1 ? base : `${base}page/${i}/`;
function pager(base, cur, total, L) {
  if (total <= 1) return '';
  const nums = [...new Set([1, total, cur - 2, cur - 1, cur, cur + 1, cur + 2].filter(i => i >= 1 && i <= total))].sort((a, z) => a - z);
  const out = []; let prev = 0;
  for (const i of nums) { if (i - prev > 1) out.push('<span class="pgg" aria-hidden="true">…</span>'); out.push(i === cur ? `<span class="pgn" aria-current="page">${i}</span>` : `<a class="pgn" href="${L(pgPath(base, i))}">${i}</a>`); prev = i; }
  return `<nav class="pgr" aria-label="Pages">${cur > 1 ? `<a class="pgs" rel="prev" href="${L(pgPath(base, cur - 1))}">← Previous</a>` : ''}${out.join('')}${cur < total ? `<a class="pgs" rel="next" href="${L(pgPath(base, cur + 1))}">Next →</a>` : ''}</nav>`;
}
const pgRange = (i, n) => `${gb((i - 1) * PER + 1)}–${gb(Math.min(i * PER, n))} of ${gb(n)}`;
// page 2 onwards of a list: the same firms table, the pager and a way back to the full page
function listPage({base, baseDepth, i, list, h1, title, desc, crumbs, side, robots = '', kicker = '', back}) {
  const depth = baseDepth + 2, L = linker(depth), total = pages(list.length), p = pgPath(base, i);
  const body = `<main class="hp bpg">${dhead({kicker, h1:`${esc(h1)}: page ${i} of ${total}`, lede:`Firms ${pgRange(i, list.length)}, biggest first. <a href="${L(base)}">${esc(back)} →</a>`})}
<div class="wrap"><div class="tfull"><section class="card" id="firms"><header><h2 style="font-size:16px">${esc(h1)}</h2><span class="mute" style="font-size:13px">${pgRange(i, list.length)}</span></header>${firmTable(list.slice((i - 1) * PER, i * PER), L)}${pager(base, i, total, L)}</section></div></div></main>`;
  const ld = [{'@context':'https://schema.org', '@type':'CollectionPage', mainEntity:{'@type':'ItemList', name:h1, numberOfItems:list.length, itemListElement:list.slice((i - 1) * PER, i * PER).filter(hasPage).slice(0, 50).map((f, j) => ({'@type':'ListItem', position:(i - 1) * PER + j + 1, url:SITE + '/' + firmPath(f)}))}}];
  return page({dash:true, side:side(L, p), p, depth, robots, title:`${title}: page ${i} of ${total}`, desc:`${desc} Page ${i} of ${total}: firms ${pgRange(i, list.length)}.`.slice(0, 158), active:'dir', body, ld, crumbs:[...crumbs, [`Page ${i}`]]});
}
const PG_ALL = []; // [path, html] for every page 2+, filled by the builders below
const PC_EG = (RANKED.find(f => f.pc && /\d[A-Z]{2}$/.test(f.pc)) || {}).pc || 'M1 1AE';
function directory() {
  const depth = 1, L = linker(depth);
  const n = fn => gb(LIVE.filter(fn).length);
  const opt = (f, v, label, count, type = 'checkbox', checked = false) => `<label class="opt"><input type="${type}" name="${f}" data-f="${f}" value="${v}"${checked ? ' checked' : ''}><span>${esc(label)}</span><em>${count}</em></label>`;
  const llp = LIVE.filter(f => f.cat === 'Limited Liability Partnership').length;
  const side = `<div class="xf xfs dirs" id="dfilt" role="search" aria-label="Filters">
<div class="fg"><p class="nh">Distance</p><select id="fmi" data-f="mi" aria-label="Distance from the town or postcode">${[1, 5, 10, 25, 50].map(m => `<option value="${m}"${m === 5 ? ' selected' : ''}>Within ${m} mile${m > 1 ? 's' : ''}</option>`).join('')}</select><span class="fgl" style="display:block">From the town or postcode you search for above</span></div>
<div class="fg"><p class="nh">Nation</p>${[['', 'All'], ...Object.entries(NAT).map(([k, v]) => [v, k])].map(([v, l]) => opt('nat', v, l, v ? n(f => NAT[f.nation] === v) : gb(LIVE.length), 'radio', !v)).join('')}</div>
<div class="fg"><p class="nh">Region</p><select id="frg" data-f="rg" aria-label="Region"><option value="">Any region</option>${REG_ON.map(r => `<option value="${REGIONS.indexOf(r)}">${esc(r)} (${gb(REGF[r].length)})</option>`).join('')}</select></div>
<div class="fg"><p class="nh">Status</p>${[['ok', 'Active'], ['od', 'Filings overdue'], ['so', 'Strike-off proposed']].map(([k, l]) => opt('st', k, l, n(f => f.stKey === k))).join('')}</div>
<div class="fg"><p class="nh">${NAME} checks</p>${[['', 'Any'], ['4', '4 or more'], ['5', '5 or more'], ['6', 'All 6']].map(([k, l]) => opt('sc', k, l, k ? n(f => f.sc >= +k) : gb(LIVE.length), 'radio', !k)).join('')}<a class="fgl" href="${L('about/#checks')}">How the checks work</a></div>
<div class="fg"><p class="nh">Type</p>${opt('ty', 'C', 'Limited company', n(f => f.cat !== 'Limited Liability Partnership'))}${opt('ty', 'L', 'LLP', gb(llp))}</div>
<div class="fg"><p class="nh">Accounts filed</p>${[['4', 'Medium, full or group'], ['2', 'Small'], ['1', 'Micro-entity'], ['0', 'Dormant or none']].map(([k, l]) => opt('sz', k, l, n(f => k === '4' ? f.accR >= 4 : k === '2' ? f.accR >= 2 && f.accR < 4 : k === '1' ? f.accR === 1 : f.accR === 0))).join('')}</div>
<div class="fg"><p class="nh">Practice area</p><select id="fpa" data-f="pa" aria-label="Practice area"><option value="">Any practice area</option>${Object.entries(AREA).map(([k, l]) => [k, l, LIVE.filter(f => f.web && f.web.areas && f.web.areas.includes(k)).length]).filter(x => x[2]).sort((a, z) => z[2] - a[2]).map(([k, l, c]) => `<option value="${k}">${esc(l)} (${gb(c)})</option>`).join('')}</select>${opt('web', '1', 'Website found', n(f => !!f.web))}${opt('fee', '1', 'Publishes prices', n(f => !!f.fee))}<span class="fgl" style="display:block">From each firm\u2019s own website</span></div>
<div class="fg"><p class="nh">Firm age</p>${[['', 'Any'], ['a3', 'Under 3 years'], ['a10', '3 to 10 years'], ['a25', '10 to 25 years'], ['a99', '25 years or more']].map(([k, l]) => opt('age', k, l, k ? n(f => { const y = f.yrs ?? 0; return k === 'a3' ? y < 3 : k === 'a10' ? y >= 3 && y < 10 : k === 'a25' ? y >= 10 && y < 25 : y >= 25; }) : gb(LIVE.length), 'radio', !k)).join('')}</div>
<div class="xfoot"><button type="button" class="xapply" id="sapply">Show results</button><button type="button" class="xrst" id="reset">Reset filters</button></div>
</div>`.replace(/<div class="fg"><p class="nh">(.*?)<\/p>([\s\S]*?)<\/div>/g, (m, h, inner) => acc(DIR_ICO[h.replace(NAME + ' ', '')] || 'filter', h, `<div class="fg">${inner}</div>`));
  const body = `<main class="hp bpg">${dhead({h1:'Every UK law firm on Companies House', lede:`${gb(LIVE.length)} law firms on the register: companies that list their business as solicitors, firms with \u201Csolicitors\u201D in their name, and LLPs whose names say law or legal. Search by name, company number, town, postcode or owner.`, stats:[[gb(LIVE.length), 'Law firms'], [gb(llp), 'LLPs'], [gb(TOWN_LIST.length), 'Towns'], [n(f => f.sc === 6), 'Pass all 6 checks']]})}
<div class="wrap whw"><section class="whs" aria-labelledby="whh"><h2 id="whh">Find solicitors near you</h2>
<form id="whf" class="whf" role="search" action="" method="get">
<label class="whl"><span>What do you need help with?</span><select id="whsv" name="pa"><option value="">Any area of law</option>${Object.entries(AREA).map(([k, l]) => [k, l, LIVE.filter(f => f.web && f.web.areas && f.web.areas.includes(k)).length]).filter(x => x[2]).sort((a, z) => z[2] - a[2]).map(([k, l, c]) => `<option value="${k}">${esc(l)} (${gb(c)})</option>`).join('')}</select></label>
<label class="whl"><span>Where?</span><input id="whloc" name="loc" type="search" list="whtowns" placeholder="Town or postcode" aria-describedby="wheg" autocomplete="off" enterkeyhint="search"></label>
<button class="whgo" type="submit">Search</button></form>
<p class="wheg" id="wheg">For example ${esc((TOWN_LIST[0] || ['London'])[0])}, or a postcode such as ${esc(PC_EG)}.</p>
<datalist id="whtowns">${TOWN_LIST.slice(0, 600).map(([t]) => `<option value="${esc(t)}">`).join('')}</datalist>
<p class="whmsg" id="whmsg" role="status" hidden></p>
</section></div>
<div class="wrap xp xp1">
<section class="panel xres dirp" id="register" aria-label="Directory">
<div class="tb"><span class="cnt" id="cnt">${gb(LIVE.length)} firms</span><div class="chipsx" id="chips"></div><div class="tbc"><label class="tsel"><span class="tl">Sort</span> <select id="fs"><option value="dist:1">Nearest first</option><option value="rank:1">Biggest first</option><option value="name:1">A to Z</option><option value="t:1">Oldest first</option><option value="t:-1">Newest first</option><option value="sc:-1">Most checks passed</option><option value="town:1">Town</option></select></label></div></div>
<table class="dt lawd"><thead><tr><th class="c-b" scope="col">Firm</th><th class="c-rg" scope="col">Town</th><th class="c-yr" scope="col">Founded</th><th class="c-sz" scope="col">Accounts</th><th class="c-ck" scope="col">Checks</th><th class="c-st" scope="col">Status</th></tr></thead>
<tbody id="rows"><tr><td colspan="6" class="ld">Loading ${gb(LIVE.length)} firms\u2026</td></tr></tbody></table>
<div class="pf"><span id="showing"></span><div class="pager" id="pager"></div><a href="${L('solicitors-in/')}">Law firms by town \u2192</a></div>
</section>
<p class="whsrc">Distances are to the centre of each firm’s postcode sector, from the ONS Postcode Directory. Contains OS data © Crown copyright and database right 2026; Royal Mail data © Royal Mail copyright and database right 2026; National Statistics data © Crown copyright and database right 2026.</p>
<section class="card dbrowse" aria-label="Browse every firm"><header><h2 style="font-size:16px">Browse every firm, biggest first</h2><span class="mute" style="font-size:13px">${gb(pages(RANKED.length))} pages of ${PER}</span></header>${pager('directory/', 1, pages(RANKED.length), L)}</section></div></main>`;
  const ld = [{'@context':'https://schema.org', '@type':'CollectionPage', mainEntity:{'@type':'ItemList', '@id':SITE + '/directory/#list', name:'UK law firms', numberOfItems:LIVE.length, itemListElement:RANKED.filter(hasPage).slice(0, 50).map((f, i) => ({'@type':'ListItem', position:i + 1, url:SITE + '/' + firmPath(f), name:f.nm}))}},
    {'@context':'https://schema.org', '@type':'Dataset', license:'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/', creator:{'@id':ORG_ID}, '@id':SITE + '/directory/#dataset', name:'UK law firms on the Companies House register', description:`${LIVE.length} UK law firms from the Companies House register: company number, type, status, incorporation date, registered office town and postcode, accounts type and filing dates, and people with significant control.`, url:SITE + '/directory/', creator:{'@id':ORG_ID}, publisher:{'@id':ORG_ID}, isAccessibleForFree:true, inLanguage:'en-GB', dateModified:ISO, spatialCoverage:{'@type':'Place', name:'United Kingdom'}, license:'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/', isBasedOn:['https://download.companieshouse.gov.uk/en_output.html']}];
  return page({dash:true, side, p:'directory/', depth, crumbs:[['Law firms']], title:`UK law firm directory: ${gb(LIVE.length)} firms with Companies House records`, desc:`Search ${gb(LIVE.length)} UK law firms and solicitors by name, town, postcode or company number. Status, owners, accounts and six checks for each, from Companies House.`, active:'dir', body, ld,
    scripts:`<script>{const a=document.getElementById('sapply');a&&a.addEventListener('click',()=>{if(window.sdFilters)sdFilters(false);document.getElementById('register').scrollIntoView({block:'start'})})}</script>
<script>window.SD={data:'${L('assets/firms.json')}',firm:${JSON.stringify(MODE === 'prod' ? ['/firms/', '/'] : ['../firms/', '/index.html'])},dyn:${JSON.stringify(MODE === 'preview' ? '../firm/index.html?n=' : '')},areas:${JSON.stringify(AREA)},regions:${JSON.stringify(REGIONS)},geo:'${L('assets/geo.json')}',pcEg:${JSON.stringify(PC_EG)}}</script>\n<script src="${L('assets/dir.js')}"></script>`});
}

// ---------- home ----------
const HOME_GO = [['solicitors-in/', 'Solicitors by town', 'Every town with law firms'], ['solicitors/', 'Practice areas', 'Conveyancing, family, wills and more'], ['rankings/', 'Rankings', 'Biggest, newest and fastest-growing'], ['charts/', 'Trends dashboard', 'Chart and compare the market'], ['research/', 'Market research', 'Regional scorecard and official figures'], ['index/', 'Market Monitor', 'What changed last month']];
const homeStats = L => [[gb(LIVE.length), 'Law firms tracked', 'directory/'], [gb((IDX[CURM] || {inc:[]}).inc.length), `New in ${new Date(ISO).toLocaleDateString('en-GB', {month:'long', timeZone:'UTC'})}`, 'rankings/new-law-firms/'], ...(SRA ? [[gb(SRA.sol[SRA.sol.length - 1].prac), 'Practising solicitors', 'research/#regulated']] : []), [gb(PRICED.length), 'Firms publishing prices', 'pricing/']];
// homepage feature cards: each shows a small live preview of the page it opens, drawn from the real figures
function homeCards(L) {
  const bars = (rows, fmt = gb) => { const m = Math.max(...rows.map(r => r[1]), 1); return `<ul class="mk-bars">${rows.map(([l, v]) => `<li><span>${esc(l)}</span><i><b style="width:${(v / m * 100).toFixed(1)}%"></b></i><em>${fmt(v)}</em></li>`).join('')}</ul>`; };
  const towns = TOWN_LIST.slice(0, 5).map(([t, l]) => [t, l.length]);
  const areas = AREA_ON.slice(0, 7).map(k => [AREA[k], AREA_FIRMS[k].length]);
  const big = RANKS.defs[0].list.slice(0, 4);
  const Y2 = +ISO.slice(0, 4), yrs = Array.from({length:10}, (_, i) => Y2 - 10 + i).map(y => [y, LIVE.filter(f => f.inc && +f.inc.slice(0, 4) === y).length]);
  const ym = Math.max(...yrs.map(x => x[1]), 1), W = 260, H = 92, px = i => 6 + i * (W - 12) / (yrs.length - 1), py = v => H - 8 - v / ym * (H - 22);
  const line = yrs.map(([, v], i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(''), last = yrs[yrs.length - 1];
  const spark = `<svg class="mk-line" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="g" d="M6,${H - 8}H${W - 6}"/><path class="a" d="${line}L${px(yrs.length - 1)},${H - 8}L6,${H - 8}Z"/><path class="l" d="${line}"/><path class="f" d="M${px(yrs.length - 1)},${py(last[1])}L${W - 2},${py(last[1] * 1.04)}"/><circle cx="${px(yrs.length - 1)}" cy="${py(last[1])}" r="3.5"/></svg><div class="mk-ax"><span>${yrs[0][0]}</span><span>${last[0]}</span></div>`;
  const R = RESEARCH.regs.filter(x => x.per).sort((a, z) => z.per - a.per).slice(0, 5).map(x => [x.r, x.per]);
  const mons = Array.from({length:12}, (_, i) => addM(LASTM, i - 11)).map(m => [m, idxOf(m) || 0]), mm = Math.max(...mons.map(x => x[1]), 1);
  const cols = `<div class="mk-cols">${mons.map(([m, v], i) => `<i style="height:${(v / mm * 100).toFixed(0)}%"${i === 11 ? ' class="on"' : ''}></i>`).join('')}</div>`;
  const C = [
    ['solicitors-in/', 'Solicitors by town', `Every town with law firms: the biggest firms, local fees, practice areas and how the town compares.`, bars(towns)],
    ['solicitors/', 'Practice areas', `Firms by what they do, from conveyancing to immigration, with published prices for each area and town.`, `<div class="mk-chips">${areas.map(([l, n]) => `<span>${esc(l)} <b>${gb(n)}</b></span>`).join('')}</div>`],
    ['rankings/', 'Rankings', `The biggest, newest, fastest-growing and longest-established firms, ranked on filed figures.`, `<ol class="mk-rank">${big.map((f, i) => `<li><span>${i + 1}</span><b>${esc(f.nm)}</b><em>${gb(f.emp)} staff</em></li>`).join('')}</ol>`],
    ['charts/', 'Trends dashboard', `Chart new firms, takeovers, borrowing, solicitor numbers and home sales by region, with a trend projection.`, `<div class="mk-k"><b>${gb(last[1])}</b><span>new law firms in ${last[0]}</span></div>${spark}`],
    ['research/', 'Market research', `Firms per head of population, new entrants, ownership and financial health for every region, with official figures.`, `<p class="mk-t">Firms per 100,000 people</p>${bars(R, v => v.toFixed(1))}`],
    ['index/', 'Market Monitor', `What changed last month: new firms, owner changes, takeovers, borrowing and the regulator’s figures.`, `<div class="mk-k"><b>${idxOf(LASTM) ?? '—'}</b><span>activity index, ${esc(mLabel(LASTM))}</span></div>${cols}`],
  ];
  return `<section class="hcards" aria-label="Explore the UK legal market"><div class="wrap"><div class="hcg xfr">${C.map(([u, t, d, mk], i) => `<a class="hcard" href="${L(u)}"><div class="hct"><span class="hcn">0${i + 1} //</span><h3 class="dec">${t}</h3><p>${d}</p><span class="hcm">Open →</span></div><div class="mk" aria-hidden="true">${mk}</div></a>`).join('')}</div></div></section>`;
}
function home() {
  const depth = 0, L = linker(depth);
  const li = (f, i, v) => `<li>${i == null ? '' : `<span class="rn">${i + 1}</span>`}${fname(f, L)}<span class="rv">${v}</span></li>`;
  const card = (k, h, d, list, more, cls = '') => `<article class="mc${cls}"><header><span class="k">${k}</span><h2>${h}</h2>${d ? `<p>${d}</p>` : ''}</header>${list}${more ? `<a class="more" href="${more[0]}">${more[1]} \u2192</a>` : ''}</article>`;
  const ul = items => `<ol class="rk">${items}</ol>`;
  const ok = LIVE.filter(f => f.inc);
  const biggest = RANKED.filter(f => f.stKey === 'ok').slice(0, 10);
  const oldest = [...ok].filter(f => LAWNAME.test(f.name)).sort((a, z) => a.inc.localeCompare(z.inc)).slice(0, 10);
  const newest = [...ok].sort((a, z) => z.inc.localeCompare(a.inc)).slice(0, 10);
  const llps = RANKED.filter(f => f.cat === 'Limited Liability Partnership' && f.stKey === 'ok').slice(0, 10);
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
    card('Live', 'Market moves', 'The latest changes we\u2019ve seen on the register and firms\u2019 websites.', `<ol class="rk mvh">${mv.map(([d, f, t]) => `<li><span class="mvt">${fname(f, L)}<small>${esc(t)}</small></span><span class="rv">${esc(shortD(d).replace(/ \d{4}$/, ''))}</span></li>`).join('')}</ol>`, [L('changes/'), 'All market moves']),
    ...(PRICED.length >= MINP ? [card('Pricing', 'What law firms charge', `Median fees published by ${gb(PRICED.length)} firms on their own websites, before VAT.`, ul(['conv.p', 'conv.s', 'prob.g', 'wills.s', 'lpa.s', 'hr.p'].map(k => [k, pstat(PRICED, k)]).filter(([, x]) => x.n >= MINP).map(([k, x]) => `<li><a class="nm" href="${L(pricePath(PK[k][1]))}">${esc(PK[k][0].replace(/, per hour$/, ', per hour'))}</a><span class="rv">${gbp(x.med)}</span></li>`).join('')), [L('pricing/'), 'All published prices'])] : []),
    card('Index', 'UK Legal Market Monitor', `${esc(mLabel(LASTM))}: activity index <b>${idxOf(LASTM) ?? '\u2014'}</b>, against 100 for an average month.`, ul([['New law firms', (IDX[LASTM] || {inc:[]}).inc.length], ['Firms that changed owners', (IDX[LASTM] || {own:new Set()}).own.size], ['Gained a corporate owner', (IDX[LASTM] || {corp:new Map()}).corp.size], ['Renamed', (IDX[LASTM] || {ren:new Map()}).ren.size]].map(([l, v]) => `<li><span class="nm">${esc(l)}</span><span class="rv">${gb(v)}</span></li>`).join('')), [L('index/'), `Read the ${esc(mLabel(LASTM))} edition`]),
    card('Size', 'Biggest law firms', 'Firms filing group, full or medium-sized accounts, then the most checks passed.', ul(biggest.map((f, i) => li(f, i, esc(f.town))).join('')), [L('directory/?sz=4'), 'All the biggest firms']),
    card('Since', 'Longest established', 'Law firms with the oldest records on the register.', ul(oldest.map((f, i) => li(f, i, 'since ' + esc(f.inc.slice(0, 4)))).join('')), [L('directory/?sort=t:1'), 'All by oldest']),
    card('Towns', 'Where law firms are based', 'Registered offices by post town.', `<ul class="bars">${towns.map(([t, l]) => `<li>${TOWN_PAGED.has(t) ? `<a href="${L(townPath(t))}">${esc(t)}</a>` : `<span>${esc(t)}</span>`}<span class="bar"><i style="width:${(l.length / towns[0][1].length * 100).toFixed(1)}%"></i></span><b>${gb(l.length)}</b></li>`).join('')}</ul>`, [L('solicitors-in/'), 'All towns']),
    card('LLPs', 'Biggest LLPs', 'Limited liability partnerships, the usual structure for larger firms.', ul(llps.map((f, i) => li(f, i, esc(f.town))).join('')), [L('directory/?ty=L'), 'All LLPs']),
    card('Nations', 'Across the UK', 'Law firms by nation of the registered office.', `<ul class="bars">${nats.map(([r, c]) => `<li><a href="${L('directory/?nat=' + NAT[r])}">${esc(r)}</a><span class="bar"><i style="width:${(c / natMax * 100).toFixed(1)}%"></i></span><b>${gb(c)}</b></li>`).join('')}</ul>`, null),
  ];
  const cols = [[], [], []]; cards.forEach((c, i) => cols[i % 3].push(c.replace(/^<(article|a) class="mc/, `<$1 style="order:${i}" class="mc`)));
  // the hero's character field is drawn from real register data: company numbers and registered-office postcodes
  const glyphs = RANKED.slice(0, 240).map(f => f.n + (f.pc ? ' ' + f.pc : '')).join(' ').replace(/[^A-Z0-9 ]/gi, '').toUpperCase();
  const logoFirms = RANKED.filter(f => f.web && f.web.logo && /^https:/.test(f.web.logo) && f.web.lt !== 'x' && firmHref(f, L)).slice(0, 6);
  const tryQ = [RANKED[0] && RANKED[0].nm.split(' ')[0], 'Manchester', RANKED[3] && RANKED[3].n, 'LS1', 'Cardiff'].filter(Boolean);
  const body = `<section class="hero2 hfull sc"><div class="h2bg" aria-hidden="true"><canvas class="gly" data-g="${esc(glyphs)}"></canvas><i class="prism p1"></i><i class="prism p2"></i></div><div class="wrap"><div class="h2c">
<p class="eyb"><i class="ld"></i>// Register snapshot ${esc(SYNC)} //</p>
<h1 class="dec" aria-label="Explore the UK legal market"><span class="dim" aria-hidden="true">Explore the</span> <span aria-hidden="true">UK legal market</span></h1>
<p class="lede">Search ${gb(LIVE.length)} law firms from Companies House: who owns them, their accounts, prices and borrowing, and how the market around them is moving.</p>
<form class="hsearch" action="${L('search/')}" method="get" role="search" id="hs" data-pgs="${L('assets/pages.json')}" data-root="${MODE === 'prod' ? '/' : ''}" data-ix="${MODE === 'prod' ? '' : 'index.html'}" data-idx="${L('assets/firms.json')}" data-dir="${L('search/')}" data-firm="${MODE === 'prod' ? '/firms/' : 'firms/'}" data-end="${MODE === 'prod' ? '/' : '/index.html'}" data-dyn="${MODE === 'preview' ? 'firm/index.html?n=' : ''}"><label class="search" for="hq">${SEARCH_ICON}<span hidden>Search</span><input id="hq" name="q" type="search" placeholder="Firm name, company number, town or postcode" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="hsug"></label><button class="btn bk" type="submit">Search</button><ul class="hsug" id="hsug" role="listbox" hidden></ul></form>
<div class="try"><span>Try</span>${tryQ.map(t => `<button class="bk" type="button" data-q="${esc(t)}">${esc(t)}</button>`).join('')}</div>
</div>
<dl class="h2stats hst4 xfr">${homeStats(L).map(([v, t, u]) => `<div><dt>${t}</dt><dd><a href="${L(u)}">${v}</a></dd></div>`).join('')}</dl>
</div></section>
${logoFirms.length >= 4 ? `<section class="hlogos" aria-label="Some of the largest firms on the register"><div class="wrap"><p class="eyb">// Among ${gb(LIVE.length)} firms on the register //</p><div class="hlg xfr">${logoFirms.map(f => `<a href="${firmHref(f, L)}" title="${esc(f.nm)}"><img src="${esc(f.web.logo)}"${f.web.lt ? ` class="lt-${f.web.lt}"` : ''} alt="${esc(f.nm)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('b'),{textContent:this.alt}))"></a>`).join('')}</div></div></section>` : ''}
${tendersStrip(L)}
${homeCards(L)}`;
  const ld = [{'@context':'https://schema.org', '@type':'WebSite', description:'Directory of UK law firms built from the Companies House register.', potentialAction:{'@type':'SearchAction', target:{'@type':'EntryPoint', urlTemplate:SITE + '/directory/?q={search_term_string}'}, 'query-input':'required name=search_term_string'}}];
  return page({p:'', depth, site:true, title:`${NAME}: search every UK law firm and the legal market`, desc:`${gb(LIVE.length)} UK law firms and solicitors from Companies House: who owns them, how long they\u2019ve traded, whether filings are on time, and six checks for each.`, active:'home', body, ld, scripts:`<script src="${L('assets/home.js')}"></script>`});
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
// Everything that changed among law firms, with a date: new firms, owners added and leaving, firms gaining a company
// owner, renames, and (since tracking began) websites and prices found. Owners who are people are counted, not named.
const TR_FROM = '2017-01-01';
// the first read of firms' websites found thousands at once: only websites found after that day count as changes
const WEB0 = LIVE.map(f => f.web && f.web.first).filter(Boolean).sort()[0] || ISO;
function trendsData(L) {
  const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5, idx = new Map(), firms = [], ev = [];
  // a firm's link is stored as its slug (a page), #number (a drawn page, preview only) or '' (no page)
  const fk = f => hasPage(f) ? f.slug : MODE === 'preview' && LIVESET.has(f) ? '#' + f.n : '';
  const fi = f => { if (!idx.has(f)) { idx.set(f, firms.length); firms.push([f.nm, fk(f), f.town || '', f.region ? REGIONS.indexOf(f.region) : -1]); } return idx.get(f); };
  const add = (d, t, f, x = '') => { if (d && d >= TR_FROM && d <= ISO) ev.push([d, t, fi(f), x]); };
  for (const f of LIVE) {
    add(f.inc, 'n', f, isLLP(f) ? 'L' : '');
    for (const o of [...f.own, ...f.exOwn]) {
      const corp = o.kind === 'corporate-entity';
      if (o.since && f.inc && days(f.inc, o.since) > 60 && o.since > '2016-06-30') add(o.since, corp ? 'c' : 'o', f, corp ? ownerName(o) : '');
      if (typeof o.ceased === 'string' && f.inc && days(f.inc, o.ceased) > 60) add(o.ceased, 'x', f, corp ? ownerName(o) : '');
    }
    for (const x of f.prev || []) if (x.until) add(x.until, 'r', f, tc(x.name));
    if (f.web && f.web.first && f.web.first > WEB0) add(f.web.first, 'w', f, f.web.host);
    for (const o of [...f.dirs, ...f.exDirs]) if (isBoard(o.role)) { if (o.from && f.inc && days(f.inc, o.from) > 60) add(o.from, 'd', f); if (o.to) add(o.to, 'e', f); }
  }
  for (const f of LIVE) for (const c of f.chg) { add(c.d, 'g', f, c.h.find(Boolean) || ''); add(c.s, 'q', f); }
  for (const e of EVENTS) { const f = BYN[e.n]; if (!f || !LIVESET.has(f)) continue;
    if (e.t === 'prices-found' && e.d > WEB0) add(e.d, 'p', f);
    else if (!f.chg.length && (e.t === 'charge-new' || e.t === 'charge-satisfied')) for (let i = +e.a; i < +e.b; i++) add(e.d, e.t === 'charge-new' ? 'g' : 'q', f); }
  ev.sort((a, z) => z[0].localeCompare(a[0]) || firms[a[2]][0].localeCompare(firms[z[2]][0]));
  const probe = L(firmPath({slug:'\u0000'})).split('\u0000');
  return {firms, ev, regions:REGIONS, from:TR_FROM, today:ISO, link:[...probe, L('firm/') + '?n=']};
}
const HAS_CHG = F.some(f => f.chg.length) || EVENTS.some(e => /^charge-/.test(e.t));
const HAS_DIR = F.some(f => f.offAt);
const TR_TYPES = [['n', 'New firms'], ['o', 'New owners (people)'], ['c', 'Company owners'], ['x', 'Owners leaving'], ...(HAS_DIR ? [['d', 'New directors'], ['e', 'Directors leaving']] : []), ['r', 'Renames'], ['w', 'Websites found'], ['p', 'Prices found'], ...(HAS_CHG ? [['g', 'New charges'], ['q', 'Charges satisfied']] : [])];
const trendSide = (pre = 365, types = TR_TYPES.map(t => t[0])) => acc('cal', 'Date range', `<div class="xf xfs cfm trf"><div class="prs" role="group" aria-label="Quick ranges">${[[30, '30 days'], [90, '90 days'], [365, '12 months'], [1095, '3 years'], [0, 'All']].map(([d, l]) => `<button type="button" data-pr="${d}"${d === pre ? ' aria-pressed="true"' : ''}>${l}</button>`).join('')}</div>
<div class="xr2"><label class="xl">From<input type="date" id="tfrom" min="${TR_FROM}" max="${ISO}"></label><label class="xl">To<input type="date" id="tto" min="${TR_FROM}" max="${ISO}"></label></div></div>`)
  + (types.length > 1 ? acc('list', 'Type of change', `<div class="xf xfs cfm trf">${TR_TYPES.filter(([k]) => types.includes(k)).map(([k, l]) => `<label class="xo"><input type="checkbox" data-t="${k}" checked><span>${esc(l)}</span></label>`).join('')}</div>`) : '')
  + acc('pin', 'Region', `<div class="xf xfs cfm trf"><label class="xl"><span class="sr">Region</span><select id="trg"><option value="">All of the UK</option>${REG_ON.map(r => `<option value="${REGIONS.indexOf(r)}">${esc(r)}</option>`).join('')}</select></label>
<div class="xfoot"><button type="button" class="xapply" id="tapply">Show changes</button></div></div>`);
function changesPage() {
  const depth = 1, L = linker(depth), p = 'changes/';
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'Market moves', h1:'What\u2019s changing among UK law firms', lede:`New firms, new owners and directors, firms bought by companies, renames, and new websites and prices, from the Companies House register and firms\u2019 own sites. Pick any date range, back to ${new Date(TR_FROM).getUTCFullYear()}.`})}
<div class="wrap ins-w">
<div class="csum"><span id="tline">Last 12 months \u00B7 All of the UK</span><button type="button" class="gbtn cchg" data-open="side" aria-controls="side">Change</button></div>
<dl class="kpis" id="tk"></dl>
<article class="ic" id="tchart"><header><h2 id="tct">Changes over time</h2></header><div class="viz" id="tcv"><p class="dload">Loading\u2026</p></div><p class="src" id="tcs"></p></article>
<section class="card" id="tlist"><header><h2 style="font-size:16px">Every change</h2><span class="mute" style="font-size:13px" id="tln"></span></header><div class="tblw"><table class="tbl lawt ctbl"><thead><tr><th scope="col">Date</th><th scope="col">Law firm</th><th scope="col">What happened</th><th scope="col">Where</th></tr></thead><tbody id="trows"></tbody></table></div><p class="cmore"><button type="button" id="tmore" hidden>Show more</button></p></section>
<p class="mute">From the Companies House register: incorporations, people with significant control (added and ceased, counted from 60 days after a firm was set up), previous names and registered charges. Owners and directors who are people are counted, not named; directors count from 60 days after a firm was set up. Websites and prices are counted from when ${NAME} began reading firms\u2019 sites.</p>
<div class="tip" id="tip" role="status" hidden></div></div></main>`;
  return page({dash:true, side:['Filters', trendSide()], p, depth, title:`UK law firm market trends: new firms, owners and changes by date`, desc:`New law firms, new owners, company takeovers, renames and new websites across ${gb(LIVE.length)} UK law firms, for any date range and region, from Companies House.`, active:'changes', body, crumbs:[['Market trends']],
    scripts:`<script>window.TR=${JSON.stringify({data:L('assets/trends.json'), types:Object.fromEntries(TR_TYPES)}).replace(/</g, '\\u003c')}</script><script src="${L('assets/trends.js')}"></script><script src="${L('assets/home.js')}"></script>`});
}

// ---------- insights ----------
const pctOf = (a, b) => b ? Math.round(a / b * 100) : 0;
const median = a => { const v = a.filter(x => x != null).sort((x, y) => x - y); return v.length ? (v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null; };
// column chart (one series, one axis), with hover tips and a table for screen readers
function colChart(title, data, {note = '', fmt = gb, every = 1, hiLast = true, unit = ''} = {}) {
  const max = Math.max(...data.map(d => d[1]), 1), step = Math.pow(10, Math.floor(Math.log10(max))) / 2 || 1, top = Math.ceil(max / step) * step;
  const ticks = [top, top * 2 / 3, top / 3, 0].map(t => fmt(Math.round(t)));
  return `<figure class="yc"><figcaption>${esc(title)}</figcaption><div class="ycp" role="img" aria-label="${esc(title)}: ${data.map(([l, v]) => l + ' ' + fmt(v) + unit).join(', ')}"><div class="ygr">${ticks.map(t => `<span>${t}</span>`).join('')}</div><div class="ycols">${data.map(([l, v, tip], i) => `<div class="ycol${hiLast && i === data.length - 1 ? ' now' : ''}" tabindex="0" data-tip="${esc(tip || `<b>${fmt(v)}${unit}</b> ${esc(l)}`)}"><i style="height:${(v / top * 100).toFixed(1)}%">${hiLast && i >= data.length - 1 ? `<em>${fmt(v)}${unit}</em>` : ''}</i><span>${(i % every === 0 && data.length - 1 - i >= Math.ceil(every / 2)) || i === data.length - 1 ? esc(l) : ''}</span></div>`).join('')}</div></div>${note ? `<p class="ynote">${note}</p>` : ''}<table class="vh"><caption>${esc(title)}</caption>${data.map(([l, v]) => `<tr><td>${esc(l)}</td><td>${fmt(v)}${unit}</td></tr>`).join('')}</table></figure>`;
}
// horizontal bars: [label, value, href, shown]
const barRows = (rows, {fmt = gb, unit = '', max} = {}) => { const m = max || Math.max(...rows.map(r => r[1]), 1); return `<ul class="bars ib">${rows.map(([l, v, href, shown]) => `<li>${href ? `<a href="${href}">${esc(l)}</a>` : `<span>${esc(l)}</span>`}<span class="bar" data-tip="<b>${esc(shown || fmt(v) + unit)}</b> ${esc(l)}" tabindex="0"><i style="width:${(v / m * 100).toFixed(1)}%"></i></span><b>${esc(shown || fmt(v) + unit)}</b></li>`).join('')}</ul>`; };
// 100% bar in one hue (shades), labelled with a legend
const SHADES = ['var(--sh1)', 'var(--sh2)', 'var(--sh3)', 'var(--sh4)'];
const shareBar = (parts, total) => `<div class="shr"><div class="seg2" role="img" aria-label="${parts.map(([l, v]) => `${l} ${pctOf(v, total)}%`).join(', ')}">${parts.map(([l, v], i) => `<i style="flex:${v} 0 0;background:${SHADES[i % 4]}" data-tip="<b>${pctOf(v, total)}%</b> ${esc(l)} (${gb(v)})" tabindex="0"></i>`).join('')}</div><ul class="lgd">${parts.map(([l, v], i) => `<li><i style="background:${SHADES[i % 4]}"></i>${esc(l)} <b>${pctOf(v, total)}%</b></li>`).join('')}</ul></div>`;
const ins = (id, k, h, lead, viz, note) => `<article class="ic" id="${id}"><header><h2>${h}</h2></header>${lead ? `<p class="lead">${lead}</p>` : ''}<div class="viz">${viz}</div>${note ? `<p class="src">${note}</p>` : ''}</article>`;

function insightsPage() {
  const depth = 1, L = linker(depth);
  const T = LIVE.length, Y2 = NOW.getUTCFullYear(), dated = LIVE.filter(f => f.inc);
  // 1. formation
  const years = []; for (let y = Y2 - 14; y <= Y2; y++) years.push([String(y), dated.filter(f => +f.inc.slice(0, 4) === y).length]);
  const months = []; for (let i = 23; i >= 0; i--) { const d = new Date(Date.UTC(Y2, NOW.getUTCMonth() - i, 1)), k = d.toISOString().slice(0, 7); months.push([d.toLocaleDateString('en-GB', {month:'short', timeZone:'UTC'}) + ' ’' + String(d.getUTCFullYear()).slice(2), dated.filter(f => f.inc.slice(0, 7) === k).length]); }
  const last12 = months.slice(-12).reduce((s, m) => s + m[1], 0), prev12 = months.slice(0, 12).reduce((s, m) => s + m[1], 0);
  const young = dated.filter(f => (f.yrs ?? 0) < 3).length;
  // 2. structure and size
  const llp = LIVE.filter(isLLP).length;
  const sizes = [['Medium, full or group accounts', LIVE.filter(f => f.accR >= 4).length], ['Small company accounts', LIVE.filter(f => f.accR >= 2 && f.accR < 4).length], ['Micro-entity accounts', LIVE.filter(f => f.accR === 1).length], ['None filed yet', LIVE.filter(f => f.accR === 0).length]];
  // 3. ownership
  const corpOwned = LIVE.filter(f => f.own.some(o => o.kind === 'corporate-entity'));
  const owners = {};
  for (const f of LIVE) for (const o of f.own) if (o.kind === 'corporate-entity') { const key = o.reg ? 'r' + o.reg.replace(/^0+/, '') : 'n' + o.name.toUpperCase().replace(/[^A-Z0-9]/g, ''); (owners[key] ||= {name:ownerName(o), reg:o.reg, firms:new Set()}).firms.add(f); }
  const groups = Object.values(owners).filter(g => g.firms.size >= 2).sort((a, z) => z.firms.size - a.firms.size || a.name.localeCompare(z.name));
  const inGroups = new Set(groups.flatMap(g => [...g.firms])).size;
  const solo = LIVE.filter(f => f.own.length === 1 && f.own[0].kind === 'individual').length;
  // 4. compliance health
  const stc = [['Active, filings on time', LIVE.filter(f => f.stKey === 'ok').length], ['Filings overdue', LIVE.filter(f => f.stKey === 'od').length], ['Strike-off proposed', LIVE.filter(f => f.stKey === 'so').length]];
  const distress = F.filter(f => f.stKey === 'ins' && !f.out).length;
  const checksHist = [0, 1, 2, 3, 4, 5, 6].map(k => [String(k), LIVE.filter(f => f.sc === k).length]);
  // 5. digital presence
  const withWeb = LIVE.filter(f => f.web), W = withWeb.length;
  const soc = Object.entries(SOCN).map(([k, [n]]) => [n, withWeb.filter(f => f.web.soc && f.web.soc[k]).length]).sort((a, z) => z[1] - a[1]);
  const ew = withWeb.filter(f => f.nation === 'England' || f.nation === 'Wales');
  const badge = ew.filter(f => f.web.badge).length, sraNo = ew.filter(f => f.web.sra).length;
  const offices = [['1 office', withWeb.filter(f => (f.web.pcs || []).length <= 1).length], ['2 or 3', withWeb.filter(f => (f.web.pcs || []).length >= 2 && f.web.pcs.length <= 3).length], ['4 to 9', withWeb.filter(f => (f.web.pcs || []).length >= 4 && f.web.pcs.length <= 9).length], ['10 or more', withWeb.filter(f => (f.web.pcs || []).length >= 10).length]];
  const hiring = withWeb.filter(f => f.web.careers).length;
  // 6. practice areas
  const areaN = Object.keys(AREA).map(k => [k, withWeb.filter(f => (f.web.areas || []).includes(k))]).filter(x => x[1].length >= 20).sort((a, z) => z[1].length - a[1].length);
  const london = areaN.map(([k, l]) => [AREA[k], pctOf(l.filter(f => f.town === 'London').length, l.length), l.length]).sort((a, z) => z[1] - a[1]);
  const londonAll = pctOf(withWeb.filter(f => f.town === 'London').length, W);
  // 7. towns
  const towns = TOWN_LIST.slice(0, 12).map(([t, l]) => ({t, n:l.length, llp:pctOf(l.filter(isLLP).length, l.length), age:median(l.map(f => f.yrs)), web:pctOf(l.filter(f => f.web).length, l.length), newer:l.filter(f => (f.yrs ?? 99) < 3).length}));
  // 8. names
  const periods = [['Before 2000', 0, 1999], ['2000s', 2000, 2009], ['2010–14', 2010, 2014], ['2015–19', 2015, 2019], ['2020–22', 2020, 2022], [`2023–${String(Y2).slice(2)}`, 2023, Y2]];
  const nameOf = f => /\bSOLICITORS?\b/i.test(f.name) ? 'Solicitors' : /\bLAW\b|\bLAWYERS\b/i.test(f.name) ? 'Law or Lawyers' : /\bLEGAL\b/i.test(f.name) ? 'Legal' : 'Other';
  const names = periods.map(([l, a, b]) => { const c = dated.filter(f => +f.inc.slice(0, 4) >= a && +f.inc.slice(0, 4) <= b); return [l, ['Solicitors', 'Law or Lawyers', 'Legal', 'Other'].map(k => [k, c.filter(f => nameOf(f) === k).length]), c.length]; });
  const solThen = pctOf(names[0][1][0][1], names[0][2]), solNow = pctOf(names[names.length - 1][1][0][1], names[names.length - 1][2]);
  const lawThen = pctOf(names[0][1][1][1], names[0][2]), lawNow = pctOf(names[names.length - 1][1][1][1], names[names.length - 1][2]);
  // 9. accounts
  const fin = LIVE.filter(f => f.emp != null), emps = fin.map(f => f.emp);
  const empBands = [['1', emps.filter(e => e <= 1).length], ['2 to 4', emps.filter(e => e >= 2 && e <= 4).length], ['5 to 9', emps.filter(e => e >= 5 && e <= 9).length], ['10 to 49', emps.filter(e => e >= 10 && e <= 49).length], ['50 or more', emps.filter(e => e >= 50).length]];
  const nets = LIVE.map(f => { const r = [...f.fin].reverse().find(x => x.net != null); return r ? r.net : null; }).filter(x => x != null);
  const negNet = nets.filter(n => n < 0).length;
  const mv = moves(6);

  const cards = [
    ins('formation', 'Formation', last12 >= prev12 ? 'More new law firms are being set up' : 'Fewer new law firms are being set up', `${gb(last12)} law firms were incorporated in the last 12 months, ${last12 >= prev12 ? `up ${pctOf(last12 - prev12, prev12 || 1)}% on` : `down ${pctOf(prev12 - last12, prev12 || 1)}% on`} the 12 months before (${gb(prev12)}). ${pctOf(young, T)}% of today’s firms are under three years old.`, colChart('New law firms by month, last 24 months', months, {every:6}), 'Firms still on the register, by month incorporated; this month is to date. Firms that were set up and have since closed aren’t counted.'),
    ins('years', 'Formation', '15 years of new firms', `The register holds ${gb(dated.filter(f => +f.inc.slice(0, 4) >= Y2 - 14).length)} law firms set up since ${Y2 - 14}, against ${gb(dated.filter(f => +f.inc.slice(0, 4) < Y2 - 14).length)} older ones.`, colChart('Law firms still on the register, by year incorporated', years, {every:2}), `${Y2} is the year to date.`),
    ins('owners', 'Consolidation', 'Who owns the most law firms', `${pctOf(corpOwned.length, T)}% of firms are owned at least in part by another company. ${gb(groups.length)} corporate owners control two or more law firms, ${gb(inGroups)} firms in all. ${pctOf(solo, T)}% are owned by a single person.`, barRows(groups.slice(0, 12).map(g => { const x = g.reg && BYN[g.reg.padStart(8, '0')] || (g.reg && BYN[g.reg]); return [g.name, g.firms.size, x && firmHref(x, L) || '', `${g.firms.size} firms`]; })), 'From the register of people with significant control: companies named as a controlling owner of two or more law firms.'),
    ins('size', 'Structure', 'Most firms are small', `${pctOf(sizes[2][1], T)}% of firms file micro-entity accounts and only ${pctOf(sizes[0][1], T)}% file medium, full or group accounts. ${pctOf(llp, T)}% are LLPs, the usual structure for larger partnerships.`, shareBar(sizes, T), 'By the type of accounts each firm last filed at Companies House.'),
    ...(fin.length >= 50 ? [ins('people', 'People', 'How many people law firms employ', `Across ${gb(fin.length)} firms whose filed accounts give a headcount, the median is ${gb(median(emps))} ${median(emps) === 1 ? 'employee' : 'employees'}. ${pctOf(empBands.slice(3).reduce((s, b) => s + b[1], 0), fin.length)}% employ ten or more.${nets.length >= 50 ? ` Median net assets are ${money(median(nets))}; ${pctOf(negNet, nets.length)}% report net liabilities.` : ''}`, colChart('Firms by average employees', empBands, {hiLast:false}), `Average employees from accounts read so far (${gb(fin.length)} firms). This sample grows every night as new accounts are filed.`)] : []),
    ...(PRICED.length >= MINP ? [ins('prices', 'Pricing', 'What law firms charge', `Fees published by ${gb(PRICED.length)} firms on their own websites. Half of firms charge between ${gbp(pstat(PRICED, 'conv.p').lq)} and ${gbp(pstat(PRICED, 'conv.p').uq)} to act on a home purchase, before VAT and third-party costs.`, compactRows(['conv.p', 'conv.s', 'prob.g', 'wills.s', 'lpa.s', 'settle', 'hr.p', 'hr.s'], PRICED) + `<a class="more" href="${L('pricing/')}">All published prices \u2192</a>`, 'The lowest fee each firm publishes for the work, before VAT.')] : []),
    ins('digital', 'Digital', 'Where law firms are on social media', `Of ${gb(W)} firms whose websites we’ve confirmed, ${pctOf(soc[0][1], W)}% link to ${soc[0][0]} and ${pctOf(soc[1][1], W)}% to ${soc[1][0]}. Only ${pctOf((soc.find(x => x[0] === 'TikTok') || [0, 0])[1], W)}% link to TikTok.`, barRows(soc.map(([n, c]) => [n, pctOf(c, W), '', pctOf(c, W) + '%']), {max:100}), 'Share of confirmed firm websites linking to each platform from their own pages.'),
    ins('trust', 'Compliance', 'How many sites show the SRA badge', `${pctOf(badge, ew.length)}% of firm websites in England and Wales show the SRA’s clickable badge, and ${pctOf(sraNo, ew.length)}% publish their SRA number in the pages we read.`, barRows([['Show the SRA badge', pctOf(badge, ew.length), '', pctOf(badge, ew.length) + '%'], ['Publish an SRA number', pctOf(sraNo, ew.length), '', pctOf(sraNo, ew.length) + '%'], ['Have a careers page', pctOf(ew.filter(f => f.web.careers).length, ew.length), '', pctOf(ew.filter(f => f.web.careers).length, ew.length) + '%']], {max:100}), `From ${gb(ew.length)} confirmed websites of firms in England and Wales. “Not found” can mean it’s on a page we didn’t read.`),
    ins('areas', 'Practice areas', 'What firms say they do', `Wills and probate, disputes and family law are the most common services named on firm websites. ${gb(hiring)} firms (${pctOf(hiring, W)}%) have a careers page.`, barRows(areaN.slice(0, 12).map(([k, l]) => [AREA[k], pctOf(l.length, W), L('directory/?pa=' + k), pctOf(l.length, W) + '%']), {max:Math.max(...areaN.map(([, l]) => pctOf(l.length, W)))}), 'Share of confirmed firm websites whose menus or headings name each service.'),
    ins('london', 'Geography', 'Which specialisms cluster in London', `${londonAll}% of firms with a website are based in London, but ${london[0][1]}% of those offering ${london[0][0].toLowerCase()} are. ${london[london.length - 1][0]} is the least London-heavy at ${london[london.length - 1][1]}%.`, barRows(london.slice(0, 10).map(([l, p, n]) => [l, p, '', p + '%']), {max:100}), `Share of firms naming each service whose registered office is in London. All firms with a website: ${londonAll}%.`),
    ins('offices', 'Footprint', 'Multi-office firms', `${pctOf(W - offices[0][1], W)}% of firms with a website list more than one office postcode; ${gb(offices[3][1])} list ten or more.`, shareBar(offices, W), 'Distinct UK postcodes listed on each firm’s own website.'),
    ins('names', 'Branding', 'How law firms name themselves', `${solThen}% of firms set up before 2000 have “solicitors” in their name; ${solNow}% of firms set up since 2023 do. “Law” or “lawyers”: ${lawThen}% then, ${lawNow}% now. Most use neither.`, `<div class="stk">${names.map(([l, parts, n]) => `<div class="stkr"><span>${esc(l)}</span>${shareBar(parts, n).replace(/<ul class="lgd">[\s\S]*<\/ul>/, '')}</div>`).join('')}</div>${shareBar(names[names.length - 1][1], names[names.length - 1][2]).replace(/^[\s\S]*?(<ul class="lgd">)/, '$1').replace(/<\/div>$/, '').replace(/ <b>\d+%<\/b>/g, '')}`, 'Registered names of firms still on the register, grouped by when they were incorporated.'),
    ins('health', 'Health', 'Filing health across the market', `${pctOf(stc[1][1], T)}% of firms have overdue filings and ${gb(stc[2][1])} face a proposal to strike them off. Another ${gb(distress)} are in liquidation or administration. ${pctOf(checksHist[6][1], T)}% pass all six ${NAME} checks.`, colChart('Firms by number of checks passed', checksHist.map(([k, v]) => [k + '/6', v]), {hiLast:true}), `${NAME} checks: active, accounts on time, statement on time, trading accounts, three years or more, owners on record.`),
    ins('towns', 'Geography', 'The biggest legal towns', `${esc(towns[0].t)} has ${gb(towns[0].n)} law firms, ${pctOf(towns[0].n, T)}% of the UK total.`, `<div class="tblw"><table class="tbl lawt itab"><thead><tr><th scope="col">Town</th><th scope="col">Firms</th><th scope="col">LLPs</th><th scope="col">Median age</th><th scope="col">Under 3 years</th><th scope="col">Website found</th></tr></thead><tbody>${towns.map(x => `<tr><td>${TOWN_PAGED.has(x.t) ? `<a href="${L(townPath(x.t))}">${esc(x.t)}</a>` : esc(x.t)}</td><td>${gb(x.n)}</td><td>${x.llp}%</td><td>${x.age != null ? x.age + ' yrs' : '—'}</td><td>${gb(x.newer)}</td><td>${x.web}%</td></tr>`).join('')}</tbody></table></div>`, 'By the post town of each firm’s registered office.'),
    ins('moves', 'Live', 'Latest market moves', '', `<ol class="rk mvh">${mv.map(([d, f, t]) => `<li><span class="mvt">${fname(f, L)}<small>${esc(t)}</small></span><span class="rv">${esc(shortD(d).replace(/ \d{4}$/, ''))}</span></li>`).join('')}</ol><a class="more" href="${L('changes/')}">All market moves →</a>`, ''),
  ];
  const jump = cards.map(c => { const m = c.match(/id="([a-z]+)"[\s\S]*?<h2>([\s\S]*?)<\/h2>/); return ['#' + m[1], m[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '\u2019')]; });
  const side = ['Region', acc('pin', 'Region', `<nav class="slist" id="drl" aria-label="Region"><a href="?rg=uk" data-rg="uk" aria-current="true">United Kingdom<em>${gb(T)}</em></a>${REG_ON.map(r => `<a href="?rg=${REGIONS.indexOf(r)}" data-rg="${REGIONS.indexOf(r)}">${esc(r)}<em>${gb(REGF[r].length)}</em></a>`).join('')}</nav>`) + sideList(L, 'insights/', 'Market analysis, UK', jump)];
  const body = `<main class="hp bpg dsb askhero">${dhead({kicker:'Overview \u00B7 Legal market intelligence', h1:'<span id="dname">UK</span> legal market', lede:`<span id="dlede">${gb(T)} law firms across the UK: who owns them, how they file, what they publish online and what they charge, with every change logged nightly. Pick a region to redraw every panel.</span>`})}
<div class="wrap askwrap"><section class="ask" aria-labelledby="askh"><p class="askk">${SEARCH_ICON}Ask ${NAME}</p><h2 id="askh">What do you want to find out?</h2><p class="askld">Describe it in your own words and we’ll point you to the right firms, prices or data.</p>
<form id="askf" class="askf" action="${L('search/')}" method="get" role="search"><label class="vh" for="askq">Describe what you’re looking for</label><span class="aski" aria-hidden="true">${SEARCH_ICON}</span><textarea id="askq" name="q" rows="1" placeholder="e.g. How much does conveyancing cost in Leeds?" enterkeyhint="go" autocomplete="off"></textarea><button class="askgo" type="submit" aria-label="Show results"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></form><p class="askhint" id="askhint">Type a town, a service, a firm’s name or a question. Answers show as you type.</p>
<div class="try" id="asktry"><span>Try</span>${['Divorce solicitors in Manchester', 'Conveyancing fees in Leeds', 'Who owns Slater and Gordon?', 'Biggest law firms in Wales', 'New law firms this year'].map(x => `<a href="${esc(L('search/') + '?q=' + encodeURIComponent(x))}" data-q="${esc(x)}">${esc(x)}</a>`).join('')}</div>
<div class="askr" id="askr" aria-live="polite" hidden></div></section></div>
<div class="wrap"><div id="dash" class="dash" aria-live="polite"><p class="dload">Loading the dashboard…</p></div></div>
<div class="wrap ins-w"><h2 class="dsec">Market analysis, UK</h2>
<div class="insg">${cards.join('')}</div>

<div class="tip" id="tip" role="status" hidden></div>
</div></main>`;
  const ld = [{'@context':'https://schema.org', '@type':'Dataset', license:'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/', creator:{'@id':ORG_ID}, '@id':SITE + '/insights/#dataset', name:'UK law firm market insights', description:`Market statistics on ${T} UK law firms: formation, ownership and consolidation, size, filing health, websites and social media, practice areas and geography.`, url:SITE + '/insights/', creator:{'@id':ORG_ID}, publisher:{'@id':ORG_ID}, isAccessibleForFree:true, inLanguage:'en-GB', dateModified:ISO, spatialCoverage:{'@type':'Place', name:'United Kingdom'}}];
  return page({dash:true, side, p:'insights/', depth, title:`UK legal market dashboard: law firms, prices and change by region`, desc:`A live dashboard of ${gb(T)} UK law firms: new firms, filing health, size, ownership, practice areas, published fees and market moves, for the UK and each region.`, active:'insights', body, ld, crumbs:[['Dashboard']], scripts:`<script>window.DASH={data:'${L('assets/dash.json')}',pricing:'${L('pricing/')}',changes:'${L('changes/')}',explorer:'${L('explorer/')}',regions:'${L('regions/')}',events:${EVENTS.length}}</script><script src="${L('assets/dash.js')}"></script><script src="${L('assets/home.js')}"></script>
<script>window.ASK=${JSON.stringify({pages:L('assets/pages.json'), firms:L('assets/firms.json'), root:MODE === 'prod' ? '/' : '../', ix:MODE === 'prod' ? '' : 'index.html', search:L('search/'), dir:L('directory/'), dyn:MODE === 'preview' ? '../firm/index.html?n=' : '', areas:AREA})}</script><script>${fs.readFileSync('src/ask.js', 'utf8')}</script>`});
}

// ---------- preview only: one page that draws any firm from data ----------
const SHARDS = 48;
const shardOf = n => hash(n) % SHARDS;
const dynData = f => strip({
  n:f.n, nm:f.nm, t:typeOf(f), llp:isLLP(f) ? 1 : 0, st:f.st, sk:f.stKey, inc:f.inc, yrs:f.yrs, town:f.town, nat:f.nation, pc:f.pc, mono:mono(f), icon:iconOf(f),
  a:[...[f.addr[0], f.addr[1]].filter(Boolean).map(tc), f.town, tc(f.addr[3] || ''), f.pc].filter(Boolean).join(', '),
  sic:f.sic.map(c => c + (SIC[c] ? ' ' + SIC[c] : '')), acc:[f.accL, f.acc.last, f.acc.due], cs:[f.cs.last, f.cs.due], ch:f.charges || 0,
  prev:(f.prev || []).map(x => [tc(x.name), x.until]), own:f.own.map(o => [ownerName(o), kindOf(o.kind), o.control ? [...new Set(o.control.map(ctl))].slice(0, 2).join(', ') : '', o.since || '']), stmt:f.stmt ? 1 : 0,
  ck:CHECKS.map(([k, , fact]) => [f.ck[k] ? 1 : 0, fact(f)]), sc:f.sc, ov:overview(f), emp:f.emp, empD:f.empD,
  web:f.web ? strip({url:f.web.url, host:f.web.host, tel:f.web.tel, sra:f.web.sra, badge:f.web.badge, areas:f.web.areas, pcs:f.web.pcs, careers:f.web.careers, soc:f.web.soc, at:f.web.at}) : null,
  fin:f.fin.slice(-6), rg:f.region,
  dirs:f.offAt ? f.dirs.map(o => [o.name, roleOf(o.role), o.from || '']) : null, ex:f.exDirs.slice(0, 40).map(o => [o.name, roleOf(o.role), o.from || '', o.to]), exN:f.exN, nDir:f.nDir, offAt:f.offAt,
  fee:f.fee ? {at:f.fee.at, pages:f.fee.pages, p:Object.fromEntries(Object.keys(PK).filter(k => f.fee.p[k]).map(k => [k, [f.fee.p[k].lo, f.fee.p[k].hi, f.fee.p[k].pg, f.fee.p[k].b250]]))} : null,
});
function dynFirmPage() {
  const depth = 1, L = linker(depth);
  const body = `<main class="pg hp bpg" id="fdyn"><div class="wrap"><p class="ld" style="padding:60px 0;color:var(--mute)">Loading firm\u2026</p></div></main>`;
  const cfg = {pk:Object.fromEntries(Object.entries(PK).map(([k, v]) => [k, v[0]])), pmed:Object.fromEntries(Object.keys(PK).map(k => [k, pstat(PRICED, k)]).filter(([, x]) => x.n >= MINP).map(([k, x]) => [k, Math.round(x.med)])), pricing:L('pricing/'), fd:L('assets/firm.js').replace('firm.js', 'fd/'), shards:SHARDS, checks:CHECKS.map(c => c[1]), areas:AREA, soc:Object.fromEntries(Object.entries(SOCN).map(([k, v]) => [k, v[0]])), reg:REG, ch:'https://find-and-update.company-information.service.gov.uk/company/', town:Object.fromEntries([...TOWN_PAGED].map(t => [t, L(townPath(t))])), name:NAME, email:EMAIL, about:L('about/'), dir:L('directory/')};
  return page({dash:true, side:['On this page', acc('list', 'On this page', '<div class="slist"><nav class="secnav" id="secnav" aria-label="On this page"></nav></div>')], p:'firm/', depth, title:`Law firm details | ${NAME}`, desc:'Company details, owners, filings and checks for a UK law firm, from Companies House.', active:'dir', body, robots:'noindex', crumbs:[['Directory', 'directory/'], ['Firm']],
    scripts:`<script>window.FD=${JSON.stringify(cfg).replace(/</g, '\\u003c')}</script><script src="${L('assets/firm.js')}"></script><script>document.addEventListener('fd:ready',()=>${SECNAV_JS.replace(/^<script>/, '').replace(/<\/script>$/, '')})</script>`});
}

// ---------- firm pages ----------
const SECL = {score:'Checks', web:'Website', prices:'Prices', money:'Accounts', company:'Company', charges:'Borrowing', owners:'Owners', directors:'Directors', history:'Timeline', regulator:'Regulator', faq:'Quick answers'};
const secnav = main => {
  const ids = [...main.matchAll(/<section class="card" id="([a-z]+)"/g)].map(m => m[1]).filter((v, i, a) => SECL[v] && a.indexOf(v) === i);
  return `<nav class="secnav" id="secnav" aria-label="On this page"><a href="#overview">Overview</a>${ids.map(id => `<a href="#${id}">${SECL[id]}</a>`).join('')}<a href="#related">Nearby</a></nav>`;
};
const SECNAV_JS = `<script>{const n=document.getElementById('secnav');if(n){const L=[...n.querySelectorAll('a')],T=L.map(a=>document.getElementById(a.hash.slice(1))),now=()=>Date.now(),off=()=>{const s=document.querySelector('.ssub');return(s?s.getBoundingClientRect().bottom:64)+12};let raf=0,cur=-1,lock=0,hold=0,prog=0;
const mark=k=>{if(k===cur)return;cur=k;L.forEach((a,i)=>a.toggleAttribute('aria-current',i===k));const a=L[k];if(!a||n.scrollWidth<=n.clientWidth||now()<hold)return;const l=a.offsetLeft-24,r=a.offsetLeft+a.offsetWidth+24;if(l<n.scrollLeft||r>n.scrollLeft+n.clientWidth){prog=now()+700;n.scrollTo({left:Math.max(0,l),behavior:'smooth'})}};
const set=()=>{raf=0;if(now()<lock)return;const y=off()+4;let k=0;T.forEach((t,i)=>{if(t&&t.getBoundingClientRect().top<=y)k=i});if(innerHeight+scrollY>=document.documentElement.scrollHeight-2)k=L.length-1;mark(k)};
['touchstart','pointerdown','wheel'].forEach(e=>n.addEventListener(e,()=>{hold=now()+1500},{passive:true}));
n.addEventListener('scroll',()=>{if(now()>prog)hold=now()+1500},{passive:true});
L.forEach((a,i)=>a.addEventListener('click',e=>{const t=T[i];if(!t)return;e.preventDefault();if(window.sdFilters)sdFilters(false);lock=now()+1000;hold=0;mark(i);scrollTo({top:Math.max(0,Math.round(t.getBoundingClientRect().top+scrollY-off())),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});history.replaceState(null,'',a.hash)}));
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
// secured borrowing: the firm's register of charges
function chargesCard(f) {
  const det = f.chg.length, out = det ? f.chg.filter(c => c.st !== 's').length : f.charges || 0, tot = det ? f.chg.length : f.chT || out, sat = tot - out;
  if (!tot) return '';
  const last = f.chg.find(c => c.d);
  const lead = `${f.nm} has registered ${plural(tot, 'charge')} at Companies House${tot > out ? `: ${gb(out)} outstanding and ${gb(sat)} satisfied` : out === 1 ? ', still outstanding' : ', all still outstanding'}.${last ? ` The most recent, created on ${longD(last.d)}, is ${CHK[last.k][1]}${last.h.some(Boolean) ? ` held by ${last.h.filter(Boolean).join(', ')}` : ''}.` : ''}`;
  const tbl = det ? `<div class="tblw"><table class="tbl lawt"><thead><tr><th scope="col">Created</th><th scope="col">Kind</th><th scope="col">Held by</th><th scope="col">Status</th></tr></thead><tbody>${f.chg.slice(0, 300).map(c => `<tr><td>${c.d ? esc(shortD(c.d)) : '—'}</td><td>${esc(CHK[c.k][0])}</td><td>${esc(holderTxt(c.h))}</td><td>${esc(chStatus(c.st))}${c.s ? ` <span class="mute">${esc(shortD(c.s))}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>${f.chg.length > 300 ? `<p class="mute">And ${gb(f.chg.length - 300)} older.</p>` : ''}` : '';
  return `<section class="card" id="charges"><header><h2 style="font-size:16px">Secured borrowing</h2><span class="mute" style="font-size:13px">Register of charges</span></header><p>${esc(lead)}</p>${tbl}<p class="note">A charge is security a firm gives a lender, such as a bank for a loan or overdraft, or a landlord for a rent deposit. It’s a normal part of business finance and doesn’t by itself say anything about a firm’s health. Lenders who are private individuals aren’t named. <a href="${chUrl(f.n)}/charges" rel="nofollow noopener">Charges on Companies House ↗</a></p></section>`;
}
function firmPage(f) {
  const depth = 2, L = linker(depth), reg = REG[f.nation];
  const W = f.web;
  const glance = [...(W ? [['Website', `<a href="${esc(W.url)}" rel="nofollow noopener">${esc(W.host)}</a>`]] : []), ['Company number', `<a href="${chUrl(f.n)}" rel="nofollow noopener">${esc(f.n)}</a>`], ['Type', esc(typeOf(f))], ['Town', esc(f.town || '\u2014')], ...(W && W.sra ? [['SRA number', esc(W.sra)]] : [['Nation', esc(f.nation)]]), ['Accounts', esc(f.accL)], ...(f.prev && f.prev.length && !W ? [['Previous name', esc(tc(f.prev[0].name))]] : [])];
  let main = '';
  // checks
  {
    main += `<section class="card" id="score"><header><h2 style="font-size:16px">Register checks</h2>${scPill(f.sc, true)}</header>`
      + `<ul class="ckl">${CHECKS.map(([k, label, fact]) => `<li class="${f.ck[k] ? 'cy' : 'cn'}"><i>${f.ck[k] ? TICK : CROSS}</i><div><b>${esc(label)}</b><small>${esc(fact(f))}</small></div><span class="vh">${f.ck[k] ? 'Passed' : 'Not passed'}</span></li>`).join('')}</ul>`
      + `<p class="ckn">Six facts from the Companies House register, checked the same way for every firm. They don\u2019t show whether a firm is authorised to practise. <a href="${L('about/#checks')}">How the checks work</a></p>`
      + `</section>`; }
  // website
  if (W) {
    const soc = Object.entries(W.soc || {}).filter(([k]) => SOCN[k]).sort((a, z) => Object.keys(SOCN).indexOf(a[0]) - Object.keys(SOCN).indexOf(z[0]));
    main += `<section class="card" id="web"><header><h2 style="font-size:16px">Website</h2><span class="mute" style="font-size:13px">Read ${esc(shortD(W.at))}</span></header>` + kv([
      ['Website', `<a href="${esc(W.url)}" rel="nofollow noopener">${esc(W.host)} \u2197</a>`],
      ['Phone', W.tel ? `${telA(W.tel)} <span class="mute">\u00B7 from the site</span>` : ''],
      ['SRA number', W.sra ? `${esc(W.sra)} <span class="mute">\u00B7 as published on the site</span>` : (f.nation === 'England' || f.nation === 'Wales' ? '<span class="mute">Not found on the pages we read</span>' : '')],
      ['SRA badge', f.nation === 'England' || f.nation === 'Wales' ? (W.badge ? '<span class="yes">Shown on the site</span>' : '<span class="mute">Not found on the pages we read</span>') : ''],
      ['Offices listed', W.pcs && W.pcs.length ? `${plural(W.pcs.length, 'postcode')}: ${W.pcs.slice(0, 8).map(esc).join(', ')}${W.pcs.length > 8 ? '\u2026' : ''}` : ''],
      ['Careers page', W.careers ? `<a href="${esc(W.careers)}" rel="nofollow noopener">Open \u2197</a>` : ''],
    ]) + (W.areas && W.areas.length ? `<div class="chips"><span class="mute" style="font-size:13px;width:100%">Practice areas named on the site</span>${W.areas.map(a => { const h = AREA[a] && ((f.town && pracHref(a, f.town, L)) || pracHref(a, null, L)); return h ? `<a class="chip" href="${h}">${esc(AREA[a])}</a>` : `<span class="chip">${esc(AREA[a] || a)}</span>`; }).join('')}</div>` : '')
      + (soc.length ? `<ul class="socl socb">${soc.map(([k, u]) => `<li><a href="${esc(u)}" rel="nofollow noopener" aria-label="${SOCN[k][0]}: ${esc(socShow(k, u))}" title="${SOCN[k][0]}">${socIco(k)}<span>${esc(socShow(k, u))}</span></a></li>`).join('')}</ul>` : '')
      + `<p class="note">Found because the site shows company number ${esc(f.n)}. Facts read from the firm\u2019s own pages; practice areas are the services its menus and headings name. <a href="${L('about/#crawler')}">How we read websites</a></p></section>`;
  }
  main += priceCard(f, L);
  // accounts figures: a small chart per figure over the years, then the table
  if (f.fin.length) {
    const cols = [['emp', 'Employees', v => gb(v)], ['turn', 'Turnover', money], ['profit', 'Profit', money], ['net', 'Net assets', money], ['cash', 'Cash', money], ['nca', 'Net current assets', money], ['debt', 'Owed to the firm', money], ['cr1', 'Owes within a year', money], ['cr2', 'Owes after a year', money], ['ret', 'Retained profits', money]].filter(([k]) => f.fin.some(r => r[k] != null) && !((k === 'turn' || k === 'profit') && f.fin.some(r => r.gross != null || r.op != null || r.pbt != null || r.staff != null || r.dirpay != null)));
    const rows = [...f.fin].reverse().slice(0, 6);
    const plc = [['turn', 'Turnover'], ['gross', 'Gross profit'], ['op', 'Operating profit'], ['pbt', 'Profit before tax'], ['profit', 'Profit after tax'], ['staff', 'Staff costs'], ['dirpay', 'Directors\u2019 pay'], ['talcl', 'Capital employed']].filter(([k]) => rows.some(r => r[k] != null));
    const pl = rows.some(r => r.gross != null || r.op != null || r.pbt != null || r.staff != null || r.dirpay != null) ? `<h3 class="finh">Profit and loss</h3><div class="tblw"><table class="tbl lawt fin"><thead><tr><th scope="col">Year to</th>${plc.map(([, l]) => `<th scope="col">${l}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><td>${esc(shortD(r.d))}</td>${plc.map(([k]) => `<td>${r[k] != null ? money(r[k]) : '<span class="na">\u2014</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '';
    const e = f.fin.filter(r => r.emp != null), n = f.fin.filter(r => r.net != null);
    const trend = [e.length > 1 ? (e[e.length - 1].emp === e[e.length - 2].emp ? `Average employees stayed at ${gb(e[e.length - 1].emp)} in the year to ${shortD(e[e.length - 1].d)}.` : `Average employees went from ${gb(e[e.length - 2].emp)} to ${gb(e[e.length - 1].emp)} in the year to ${shortD(e[e.length - 1].d)}.`) : '', n.length > 1 ? `Net assets ${n[n.length - 1].net >= n[n.length - 2].net ? 'rose' : 'fell'} from ${money(n[n.length - 2].net)} to ${money(n[n.length - 1].net)}.` : ''].filter(Boolean).join(' ');
    // charts: figures with two or more years, all zero or above (one axis from zero), most useful first
    const yrs = f.fin.slice(-6), yl = d => 'YE ' + shortD(d).replace(/^\d+ /, '');
    const charts = [['emp', 'Employees', v => gb(v)], ['turn', 'Turnover', money], ['net', 'Net assets', money], ['cash', 'Cash', money], ['debt', 'Owed to the firm', money], ['nca', 'Net current assets', money]]
      .map(([k, l, fm]) => [l, fm, yrs.filter(r => r[k] != null).map(r => [yl(r.d), r[k], `<b>${fm(r[k])}</b> ${esc(l.toLowerCase())}, year to ${esc(shortD(r.d))}`])])
      .filter(([, , d]) => d.length >= 2 && d.every(x => x[1] >= 0)).slice(0, 4);
    const viz = charts.length ? `<div class="fcharts">${charts.map(([l, fm, d]) => `<div class="fch"><h3>${esc(l)}</h3>${colChart(`${l} by year`, d, {fmt:fm})}</div>`).join('')}</div>` : '';
    main += `<section class="card" id="money"><header><h2 style="font-size:16px">Accounts</h2><span class="mute" style="font-size:13px">From filed accounts</span></header>${trend ? `<p>${esc(trend)}</p>` : ''}${viz}<div class="tblw"><table class="tbl lawt fin"><thead><tr><th scope="col">Year to</th>${cols.map(([, l]) => `<th scope="col">${l}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><td>${esc(shortD(r.d))}</td>${cols.map(([k, , fm]) => `<td>${r[k] != null ? fm(r[k]) : '<span class="na">—</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${pl}<p class="note">Read from the accounts ${esc(f.nm)} filed at Companies House. Small firms can file shortened accounts, so turnover and profit are often not shown. “Owes within a year” and “after a year” are creditors: what the firm owes suppliers, lenders and HMRC. Retained profits are the profits kept in the business over the years. “Owed to the firm” is debtors: mostly fees billed and work in progress. <a href="${chUrl(f.n)}/filing-history" rel="nofollow noopener">Filed accounts ↗</a></p></section>`;
  }
  // company
  main += `<section class="card" id="company"><header><h2 style="font-size:16px">Companies House record</h2>${statusPill(f)}</header>` + kv([
    ['Registered name', esc(f.nm)], ['Company number', `<a href="${chUrl(f.n)}" rel="nofollow noopener">${esc(f.n)}</a>`], ['Type', esc(typeOf(f))], ['Status', esc(f.st)],
    ['Incorporated', f.inc ? `${esc(longD(f.inc))} <span class="mute">\u00B7 ${esc(ageTxt(f.inc))}</span>` : ''],
    ['Registered office', esc([f.addr[0], f.addr[1], f.town, tc(f.addr[3] || ''), f.pc].map(x => tc(x) === x ? x : x).filter(Boolean).map((x, i) => i < 2 ? tc(x) : x).join(', '))],
    ['Nature of business', f.sic.length ? f.sic.map(s => `${esc(s)} ${esc(SIC[s] || '')}`).join('<br>') : '<span class="mute">None filed (LLPs don\u2019t file one)</span>'],
    ['Last accounts', f.acc.last ? `Made up to ${esc(longD(f.acc.last))} <span class="mute">\u00B7 ${esc(f.accL)}</span>` : 'None filed yet'],
    ['Next accounts due', f.acc.due ? esc(longD(f.acc.due)) + (past(f.acc.due) ? ' <b style="color:var(--tv)">overdue</b>' : '') : ''],
    ['Confirmation statement', f.cs.due ? `Next due ${esc(longD(f.cs.due))}` + (past(f.cs.due) ? ' <b style="color:var(--tv)">overdue</b>' : '') + (f.cs.last ? ` <span class="mute">\u00B7 last made up to ${esc(longD(f.cs.last))}</span>` : '') : ''],
    ['Charges outstanding', f.charges ? `${gb(f.charges)} <span class="mute">\u00B7 <a href="#charges">secured borrowing</a></span>` : ''],
    [isLLP(f) ? 'Members' : 'Directors', f.nDir != null ? `${gb(f.nDir)} <span class="mute">\u00B7 <a href="#directors">who they are</a></span>` : ''],
    ['Previous names', f.prev && f.prev.length ? f.prev.map(x => esc(tc(x.name)) + (x.until ? ` <span class="mute">until ${esc(x.until.slice(0, 4))}</span>` : '')).join('<br>') : ''],
  ]) + `<p class="note">From the Companies House bulk register, ${esc(SYNC)} snapshot. <a href="${chUrl(f.n)}/filing-history" rel="nofollow noopener">Filing history on Companies House \u2197</a></p></section>`;
  main += chargesCard(f);
  // owners
  if (f.own.length || f.stmt) main += `<section class="card" id="owners"><header><h2 style="font-size:16px">Owners</h2><span class="mute" style="font-size:13px">People with significant control</span></header>${f.own.length ? `<ul class="ppl">${f.own.map(o => { const x = o.kind === 'corporate-entity' && o.reg && BYN[o.reg]; const nm = esc(ownerName(o)); return `<li><span>${x && firmHref(x, L) ? `<a href="${firmHref(x, L)}">${nm}</a>` : nm}</span><small>${esc(kindOf(o.kind))}${o.control ? ' \u00B7 ' + esc([...new Set(o.control.map(ctl))].slice(0, 2).join(', ')) : ''}${o.since ? ` \u00B7 since ${esc(monYr(o.since))}` : ''}</small></li>`; }).join('')}</ul>` : '<p>The firm has filed a statement instead of naming people with significant control.</p>'}<p class="note">From the Companies House register of people with significant control. <a href="${chUrl(f.n)}/persons-with-significant-control" rel="nofollow noopener">See it on Companies House \u2197</a></p></section>`;
  // directors (the register of officers): names, roles and dates only
  if (f.offAt) {
    const li = o => `<li><span>${esc(o.name)}</span><small>${esc([roleOf(o.role), o.from && (o.to ? `${monYr(o.from)} to ${monYr(o.to)}` : `since ${monYr(o.from)}`), !o.to && o.from && (yrsSince(o.from) < 1 ? 'under a year' : plural(yrsSince(o.from), 'year'))].filter(Boolean).join(' \u00B7 '))}</small></li>`;
    const who = isLLP(f) ? ['member', 'members'] : ['director', 'directors'];
    main += `<section class="card" id="directors"><header><h2 style="font-size:16px">Directors</h2><span class="mute" style="font-size:13px">${plural(f.nDir, ...who)}${f.exN ? ` \u00B7 ${gb(f.exN)} past` : ''}</span></header>`
      + (f.dirs.length ? `<ul class="ppl">${f.dirs.map(li).join('')}</ul>` : '<p>No current officers on the register.</p>')
      + (f.exDirs.length ? `<details class="pex"><summary>Past officers (${gb(f.exN || f.exDirs.length)})</summary><ul class="ppl">${f.exDirs.slice(0, 300).map(li).join('')}</ul></details>` : '')
      + `<p class="note">From the Companies House register of officers, read ${esc(shortD(f.offAt))}. Names, roles and dates only. <a href="${chUrl(f.n)}/officers" rel="nofollow noopener">See it on Companies House \u2197</a></p></section>`;
  }
  // timeline
  { const T = [];
    if (f.inc) T.push([f.inc, 'Incorporated at Companies House']);
    for (const x of f.prev || []) if (x.until) T.push([x.until, `Changed its name from ${tc(x.name)}`]);
    for (const o of f.own) if (o.since) T.push([o.since, `${o.kind === 'individual' ? 'Owner' : 'Corporate owner'} on record: ${ownerName(o)}`]);
    for (const o of f.exOwn) if (typeof o.ceased === 'string') T.push([o.ceased, `${ownerName(o)} stopped being an owner`]);
    for (const o of [...f.dirs, ...f.exDirs]) if (isBoard(o.role)) { if (o.from && o.from > (f.inc || '')) T.push([o.from, `${o.name} joined as ${roleLc(o.role)}`]); if (o.to) T.push([o.to, `${o.name} stepped down as ${roleLc(o.role)}`]); }
    const finD = new Set(f.fin.map(r => r.d));
    for (const r of f.fin) T.push([r.d, `Year end: ${[r.emp != null && plural(r.emp, 'employee'), r.net != null && 'net assets ' + money(r.net), r.turn != null && 'turnover ' + money(r.turn)].filter(Boolean).join(', ') || 'accounts filed'}`]);
    if (f.acc.last && !finD.has(f.acc.last)) T.push([f.acc.last, `Accounts made up to this date (${f.accL.toLowerCase()})`]);
    if (W && W.first && !(EV_BY[f.n] || []).some(e => e.t === 'web-found')) T.push([W.first, `Website found: ${W.host}`]);
    for (const c of f.chg) { if (c.d) T.push([c.d, `Registered a charge: ${CHK[c.k][1]}${c.h.some(Boolean) ? ', held by ' + c.h.filter(Boolean).join(', ') : ''}`]); if (c.s) T.push([c.s, `A charge from ${monYr(c.d || c.s)} was satisfied`]); }
    for (const e of EV_BY[f.n] || []) if (EVT[e.t] && !['accounts', 'statement', 'listed'].includes(e.t) && !(f.chg.length && /^charge-/.test(e.t))) T.push([e.d, EVT[e.t](e)]);
    T.sort((a, z) => z[0].localeCompare(a[0]));
    if (T.length > 1) main += `<section class="card" id="history"><header><h2 style="font-size:16px">Timeline</h2><span class="mute" style="font-size:13px">${plural(T.length, 'event')}</span></header><ol class="tl">${T.slice(0, 120).map(([d, t]) => `<li><time datetime="${d}">${esc(shortD(d))}</time><span>${esc(t)}</span></li>`).join('')}</ol><p class="note">From the Companies House register, filed accounts and the firm\u2019s website, plus changes ${NAME} has seen since it started tracking in ${esc(monYr(ISO))}.</p></section>`; }
  // regulator
  main += `<section class="card" id="regulator"><header><h2 style="font-size:16px">Regulation</h2></header><p>Companies House doesn\u2019t say whether a firm is authorised to practise law. ${f.nation === 'Scotland' ? 'Solicitors in Scotland are regulated by the Law Society of Scotland.' : f.nation === 'Northern Ireland' ? 'Solicitors in Northern Ireland are regulated by the Law Society of Northern Ireland.' : 'Solicitors and law firms in England and Wales are regulated by the Solicitors Regulation Authority (SRA).'} ${W && W.sra ? `${esc(f.nm)}\u2019s website gives its SRA number as ${esc(W.sra)}${W.badge ? ' and shows the SRA\u2019s badge' : ''}. ` : ''}Its record is on <a href="${reg[1]}" rel="noopener">${esc(reg[2])} \u2197</a>${W && W.sra ? `, under number ${esc(W.sra)}` : ''}.</p><p class="note">${NAME} will add each firm\u2019s regulator record when it adds the SRA\u2019s own data.</p></section>`;
  // quick answers
  const qa = [];
  qa.push([`Who owns ${f.nm}?`, f.own.length ? `Companies House lists ${andList(f.own.slice(0, 4).map(ownerName))}${f.own.length > 4 ? ` and ${f.own.length - 4} more` : ''} as ${f.own.length === 1 ? 'a person' : 'people or companies'} with significant control over ${f.nm}.` : `${f.nm} hasn\u2019t named any people with significant control on the Companies House register.`]);
  { const b = f.dirs.filter(o => isBoard(o.role)); if (b.length) qa.push([`Who are the ${isLLP(f) ? 'members' : 'directors'} of ${f.nm}?`, `Companies House lists ${andList(b.slice(0, 5).map(o => o.name))}${b.length > 5 ? ` and ${b.length - 5} more` : ''} as current ${isLLP(f) ? 'members' : 'directors'} of ${f.nm}.`]); }
  if (f.town) qa.push([`Where is ${f.nm} based?`, `The registered office of ${f.nm} is in ${f.town}, ${f.nation}${f.pc ? `, postcode ${f.pc}` : ''}.`]);
  if (f.inc) qa.push([`When was ${f.nm} set up?`, `${f.nm} was incorporated on ${longD(f.inc)}, ${ageTxt(f.inc)} ago, under company number ${f.n}.`]);
  if (W) qa.push([`What is ${f.nm}\u2019s website?`, `${f.nm}\u2019s website is ${W.host}. ${NAME} confirmed it because the site shows the firm\u2019s company number, ${f.n}.${W.sra ? ` The site gives its SRA number as ${W.sra}.` : ''}`]);
  if (f.emp != null) qa.push([`How many people work at ${f.nm}?`, `${f.nm} had an average of ${plural(f.emp, 'employee')} in the year to ${longD(f.empD)}, according to the accounts it filed at Companies House.`]);
  if (W && W.areas && W.areas.length) qa.push([`What does ${f.nm} specialise in?`, `${f.nm}\u2019s website names ${andList(W.areas.map(a => (AREA[a] || a).toLowerCase()))}.`]);
  qa.push([`Is ${f.nm} still trading?`, f.stKey === 'ok' ? `Companies House lists ${f.nm} as active, with its accounts and confirmation statement up to date (${NAME} snapshot ${SYNC}).` : f.stKey === 'od' ? `Companies House lists ${f.nm} as active, but shows ${[past(f.acc.due) && 'its accounts', past(f.cs.due) && 'its confirmation statement'].filter(Boolean).join(' and ')} as overdue.` : f.stKey === 'so' ? `Companies House has proposed striking ${f.nm} off the register.` : `Companies House shows ${f.nm} as \u201C${f.st.toLowerCase()}\u201D.`]);
  main += `<section class="card" id="faq"><header><h2 style="font-size:16px">Quick answers</h2></header><div class="qa">${qa.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></section>`;
  main = `<section class="card" id="overview"><header><h2 style="font-size:16px">About</h2><span class="mute" style="font-size:13px">Updated ${esc(monYr(ISO))}</span></header><div class="ovw">${overview(f).map(t => `<p>${esc(t)}</p>`).join('')}</div><p class="ovn">Written from the Companies House register. Facts only, no opinions.</p></section>` + main;
  // the overview and the checks sit beside the side column; every section after them runs full width
  const sAt = main.indexOf('<section class="card" id="score"'), sEnd = main.indexOf('</section>', sAt >= 0 ? sAt : 0) + 10, rest = main.slice(sEnd);
  const sameAddr = F.filter(x => x !== f && x.pc && x.pc === f.pc && x.addr[0] === f.addr[0]).slice(0, 6);
  const side = [
    ``,
    (() => { const n = f.region ? T_OPEN.filter(t => t.region === f.region).length : 0; return n ? `<section class="card"><header><h2 style="font-size:16px">Open tenders in ${esc(f.region)}</h2></header><p>${plural(n, 'public sector legal services tender')} ${n === 1 ? 'is' : 'are'} open to bids in ${esc(f.region)} now.</p><p class="note nl"><a href="${L('tenders/')}?r=${encodeURIComponent(f.region)}">See the tenders \u2192</a></p></section>` : ''; })(),
    sameAddr.length ? `<section class="card"><header><h2 style="font-size:16px">Same address</h2></header><p>Other firms registered at this office:</p><div class="chips" style="padding-top:0">${sameAddr.map(x => firmHref(x, L) ? `<a class="chip" href="${firmHref(x, L)}">${esc(x.nm)}</a>` : `<span class="chip">${esc(x.nm)}</span>`).join('')}</div></section>` : '',
    f.town && TOWN_PAGED.has(f.town) ? `<section class="card"><header><h2 style="font-size:16px">Solicitors in ${esc(f.town)}</h2></header><p>${gb(TOWNS[f.town].length)} law firms have a registered office in ${esc(f.town)}. <a href="${L(townPath(f.town))}">See them all</a></p></section>` : '',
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
<details class="glance"><summary><h2>At a glance</h2><svg class="gchev" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></summary><div class="glg">${glance.map(([k, v]) => `<div><span>${esc(k)}</span><b style="font-weight:500">${v}</b></div>`).join('')}</div></details></div></div>${statBar(hst)}</header><div class="wrap">
<div class="pb"><div class="main">${main.slice(0, main.length - rest.length)}</div><div class="side">${side}</div></div>${rest ? `<div class="pfull">${rest}</div>` : ''}
<section class="rel" id="related"><h2>${f.town && rel.some(x => x.town === f.town) ? 'More law firms in ' + esc(f.town) : 'More law firms in ' + esc(f.nation)}</h2><div class="minis">${rel.map(mini).join('')}</div></section>
<nav class="pn" aria-label="Next and previous firms"><a href="${L(firmPath(pv))}">\u2039 <b>${esc(pv.nm)}</b></a><a href="${L(firmPath(nx))}" style="text-align:right"><b>${esc(nx.nm)}</b> \u203A</a></nav>
</div></main>`;
  const canon = SITE + '/' + firmPath(f);
  const ll = pcLL(f.pc);
  const org = {'@context':'https://schema.org', '@type':f.out || f.stKey === 'ins' ? 'Organization' : 'LegalService', '@id':canon + '#org', ...(ll ? {geo:{'@type':'GeoCoordinates', latitude:ll[0], longitude:ll[1]}} : {}), name:f.nm, legalName:f.nm, ...(f.inc ? {foundingDate:f.inc} : {}),
    address:{'@type':'PostalAddress', streetAddress:[f.addr[0], f.addr[1]].filter(Boolean).map(tc).join(', '), ...(f.town ? {addressLocality:f.town} : {}), ...(f.pc ? {postalCode:f.pc} : {}), addressRegion:f.nation, addressCountry:'GB'},
    identifier:{'@type':'PropertyValue', propertyID:'Companies House company number', value:f.n}, sameAs:[chUrl(f.n), ...(W ? Object.values(W.soc || {}) : [])],
    ...(W ? {url:W.url, ...(W.tel ? {telephone:'+44 ' + fmtTel(W.tel).slice(1)} : {}), ...(W.logo ? {logo:W.logo} : {}), ...(W.areas && W.areas.length ? {knowsAbout:W.areas.map(a => AREA[a] || a)} : {})} : {}),
    ...(f.emp != null ? {numberOfEmployees:{'@type':'QuantitativeValue', value:f.emp}} : {})};
  const faqLD = {'@context':'https://schema.org', '@type':'FAQPage', '@id':canon + '#faq', mainEntity:qa.map(([q, a]) => ({'@type':'Question', name:q, acceptedAnswer:{'@type':'Answer', text:a}}))};
  const t = `${f.nm}: owners, company details and checks`;
  const p1 = `${f.nm} is ${isLLP(f) ? 'an LLP' : 'a law firm'}${f.town ? ' in ' + f.town : ''}${f.inc ? `, set up in ${monYr(f.inc)}` : ''}.`;
  const d = [`Owners, filings, company number ${f.n} and ${f.sc}/6 ${NAME} checks.`, `Owners, filings and ${f.sc}/6 checks.`, 'Owners and checks.'].map(x => p1 + ' ' + x).find(x => x.length <= 158) || p1;
  const thin = f.stKey === 'ins' || f.sc < 3;
  return page({dash:true, side:['On this page', acc('list', 'On this page', `<div class="slist">${secnav(main)}</div>`)], p:firmPath(f), depth, title:t, desc:d, active:'dir', body, scripts:SECNAV_JS + COPY_JS + (f.fin.length ? `<script src="${L('assets/home.js')}"></script>` : ''), robots:thin ? 'noindex,follow' : '', ld:[org, faqLD], main:canon + '#org',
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
  const others = TOWN_LIST.filter(([x]) => x !== t && TOWN_PAGED.has(x) && TOWNS[x][0].nation === nation).slice(0, 12);
  const body = `<main class="hp bpg">${phero({dash:1, kicker:`Law firms \u00B7 ${nation}`, h1:`Solicitors in ${esc(t)}`, lede:esc(intro), tiles:list, stats:[[gb(list.length), 'Law firms'], [gb(llp), 'LLPs'], [dated[0] ? dated[0].inc.slice(0, 4) : '\u2014', 'Earliest record'], [gb(all6), 'Pass all 6 checks']]})}
<div class="wrap"><div class="tfull">
<section class="card" id="firms"><header><h2 style="font-size:16px">Law firms in ${esc(t)}</h2><span class="mute" style="font-size:13px">${list.length > PER ? `Biggest first \u00B7 ${pgRange(1, list.length)}` : 'Biggest first'}</span></header>${firmTable(list.slice(0, PER), L)}${pager(townPath(t), 1, pages(list.length), L)}<p class="note">Biggest first, by the type of accounts each firm files, then checks passed. <a href="${L('directory/?q=' + encodeURIComponent(t))}">${list.length > TOWN_ROWS ? `All ${gb(list.length)} in the directory` : 'Filter these in the directory'}</a></p></section></div>
${(() => { const lp = list.filter(f => f.fee), rows = ['conv.p', 'conv.s', 'prob.g', 'wills.s', 'hr.p'].map(k => [k, pstat(lp, k)]).filter(([, x]) => x.n >= MINR); return rows.length ? `<section class="card"><header><h2 style="font-size:16px">Published fees in ${esc(t)}</h2></header>${kv(rows.map(([k, x]) => [PK[k][0].replace(/, per hour$/, ' (hourly)'), `${gbp(x.med)} <span class="mute">median of ${gb(x.n)}</span>`]))}<p class="note">Before VAT, from ${plural(lp.length, 'firm')}\u2019 own websites. <a href="${L('pricing/')}">Compare UK prices</a></p></section>` : ''; })()}
${(() => { const ar = AREA_ON.filter(k => PRAC_PAGED.has(k + '|' + t)); return ar.length ? `<section class="card"><header><h2 style="font-size:16px">Solicitors in ${esc(t)} by practice area</h2></header><div class="chips" style="padding-top:0">${ar.map(k => `<a class="chip" href="${L(pracPath(k, t))}">${esc(AREA[k])} <span class="mute">${gb(PRAC[k][t].length)}</span></a>`).join('')}</div></section>` : ''; })()}
${list[0].region ? `<section class="card"><header><h2 style="font-size:16px">${esc(list[0].region)}</h2></header><p>${t === list[0].region ? `The ${esc(t)} region has ${gb(REGF[list[0].region].length)} law firms, counting those registered in its other towns.` : `${esc(t)} is in ${esc(list[0].region)}, which has ${gb(REGF[list[0].region].length)} law firms.`} <a href="${L(regPath(list[0].region))}">The ${esc(list[0].region)} market</a></p></section>` : ''}
${others.length ? `<section class="card"><header><h2 style="font-size:16px">Other towns in ${esc(nation)}</h2></header><div class="chips" style="padding-top:0">${others.map(([x, l]) => `<a class="chip" href="${L(townPath(x))}">${esc(x)} <span class="mute">${gb(l.length)}</span></a>`).join('')}</div></section>` : ''}

<section class="card" id="faq"><header><h2 style="font-size:16px">Quick answers: solicitors in ${esc(t)}</h2></header><div class="qa">${qa.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></section>
</div></div></main>`;
  const faqLD = {'@context':'https://schema.org', '@type':'FAQPage', mainEntity:qa.map(([q, a]) => ({'@type':'Question', name:q, acceptedAnswer:{'@type':'Answer', text:a}}))};
  const listLD = {'@context':'https://schema.org', '@type':'CollectionPage', mainEntity:{'@type':'ItemList', name:`Law firms in ${t}`, numberOfItems:list.length, itemListElement:list.filter(hasPage).slice(0, 50).map((f, i) => ({'@type':'ListItem', position:i + 1, url:SITE + '/' + firmPath(f), name:f.nm}))}};
  return page({dash:true, side:SIDE_TOWN(L, townPath(t)), p:townPath(t), depth, robots:list.length < TOWN_INDEX_MIN ? 'noindex,follow' : '', title:`Solicitors in ${t}: ${gb(list.length)} law firms checked`, desc:`${gb(list.length)} law firms in ${t} from Companies House, biggest first, with owners, filings and six checks for each. ${gb(all6)} pass all six.`.slice(0, 158), active:'towns', body, ld:[listLD, faqLD], crumbs:[['By town', 'solicitors-in/'], [`Solicitors in ${t}`]]});
}
function townsIndex() {
  const depth = 1, L = linker(depth);
  const byNat = Object.keys(NAT).map(n => [n, TOWN_LIST.filter(([t, l]) => l[0].nation === n && l.length >= TOWN_MIN)]);
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'Browse', h1:'Law firms by town', lede:`Every UK town with ${TOWN_MIN} or more law firms on the Companies House register, by the town of each firm\u2019s registered office.`, stats:[[gb(TOWN_LIST.filter(([, l]) => l.length >= TOWN_MIN).length), 'Towns'], [gb(LIVE.length), 'Law firms']]})}
<div class="wrap" style="padding-top:var(--s)">${byNat.filter(([, l]) => l.length).map(([n, l]) => `<section class="card twn"><header><h2 style="font-size:16px">${esc(n)}</h2><span class="mute" style="font-size:13px">${plural(l.length, 'town')}</span></header><ul class="tgrid">${l.map(([t, x]) => `<li>${TOWN_PAGED.has(t) ? `<a href="${L(townPath(t))}">${esc(t)}</a>` : `<a href="${L('directory/?q=' + encodeURIComponent(t))}">${esc(t)}</a>`}<b>${gb(x.length)}</b></li>`).join('')}</ul></section>`).join('')}</div></main>`;
  return page({dash:true, side:SIDE_TOWN(L, 'solicitors-in/'), p:'solicitors-in/', depth, title:`Solicitors by town: law firms in ${gb(TOWN_LIST.filter(([, l]) => l.length >= TOWN_MIN).length)} UK towns`, desc:`Find law firms by town across England, Scotland, Wales and Northern Ireland, with owners, filings and checks from Companies House.`, active:'towns', body, crumbs:[['By town']]});
}

// ---------- published prices ----------
// Figures read from each firm's own price pages by tools/fees-crawl.mjs. For each kind of work, a firm's figure is
// the lowest fee it publishes, before VAT (VAT-inclusive prices are converted) and without third-party costs.
const PK = {
  'conv.p': ['Buying a freehold home', 'conveyancing'], 'conv.s': ['Selling a freehold home', 'conveyancing'], 'conv.pl': ['Buying a leasehold home', 'conveyancing'], 'conv.sl': ['Selling a leasehold home', 'conveyancing'], 'conv.r': ['Remortgage', 'conveyancing'],
  'prob.g': ['Probate: grant only', 'probate'], 'prob.f': ['Probate: full estate administration', 'probate'], 'prob.x': ['Probate: service not specified', 'probate'],
  'wills.s': ['Single will', 'wills'], 'wills.m': ['Mirror wills for a couple', 'wills'], 'lpa.s': ['Lasting power of attorney', 'wills'],
  'settle': ['Settlement agreement advice', 'employment'], 'emptrib': ['Employment tribunal claim', 'employment'],
  'motor': ['Motoring offence', 'motoring'], 'immig': ['Immigration application', 'immigration'], 'debt': ['Debt recovery', 'debt-recovery'], 'lic': ['Premises licence application', 'licensing'],
  'hr.p': ['Partner or director, per hour', 'hourly-rates'], 'hr.s': ['Solicitor or associate, per hour', 'hourly-rates'], 'hr.j': ['Trainee or paralegal, per hour', 'hourly-rates'], 'hr.x': ['Hourly rate, grade not stated', 'hourly-rates'],
};
const PSEC = [
  {s:'conveyancing', h:'Conveyancing fees', short:'Conveyancing', keys:['conv.p', 'conv.s', 'conv.pl', 'conv.sl', 'conv.r'], what:'buying, selling or remortgaging a home', sra:true},
  {s:'probate', h:'Probate fees', short:'Probate', keys:['prob.g', 'prob.f', 'prob.x'], what:'dealing with an estate after a death', sra:true},
  {s:'wills', h:'Will and LPA fees', short:'Wills and LPAs', keys:['wills.s', 'wills.m', 'lpa.s'], what:'wills and lasting powers of attorney'},
  {s:'hourly-rates', h:'Solicitor hourly rates', short:'Hourly rates', keys:['hr.p', 'hr.s', 'hr.j', 'hr.x'], what:'work charged by the hour', hourly:true},
  {s:'employment', h:'Employment law fees', short:'Employment', keys:['settle', 'emptrib'], what:'settlement agreements and employment tribunal claims', sra:true},
  {s:'motoring', h:'Motoring offence fees', short:'Motoring offences', keys:['motor'], what:'speeding, drink driving and other summary motoring offences', sra:true},
  {s:'immigration', h:'Immigration fees', short:'Immigration', keys:['immig'], what:'visa and immigration applications (not asylum)', sra:true},
  {s:'debt-recovery', h:'Debt recovery fees', short:'Debt recovery', keys:['debt'], what:'recovering unpaid debts for businesses', sra:true},
];
const PRICED = LIVE.filter(f => f.fee);
const pv = (f, k) => f.fee && f.fee.p[k] ? f.fee.p[k].lo : null;
const quant = (a, q) => { const v = a.filter(x => x != null).sort((x, y) => x - y); if (!v.length) return null; const i = (v.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return v[lo] + (v[hi] - v[lo]) * (i - lo); };
const pstat = (list, k) => { const v = list.map(f => pv(f, k)).filter(x => x != null); return {n:v.length, lq:quant(v, .25), med:quant(v, .5), uq:quant(v, .75), p95:quant(v, .95), v}; };
const gbp = v => v == null ? '—' : '£' + gb(Math.round(v));
const MINP = 8, MINR = 3;
const PSEC_ON = PSEC.filter(x => pstat(PRICED, x.keys[0]).n >= MINP);
const pricePath = sec => `pricing/${sec}/`;
const EW = f => f.nation === 'England' || f.nation === 'Wales';
const feeTxt = (r, k) => (r.lo === r.hi ? '' : 'From ') + gbp(r.lo) + (k.startsWith('hr.') ? ' an hour' : '');
const pageName = u => { try { const p = decodeURIComponent(new URL(u).pathname).replace(/\/$/, '').split('/').pop().replace(/\.(html?|php|aspx?)$/i, '').replace(/[-_]+/g, ' ').trim(); return p ? p.charAt(0).toUpperCase() + p.slice(1, 40) : 'Price page'; } catch { return 'Price page'; } };
// a range bar: the middle half of published fees, with the median marked
const rangeBar = (st, top) => { const x = v => Math.max(0, Math.min(100, v / top * 100)).toFixed(1); return `<span class="rng" role="img" aria-label="Middle half ${gbp(st.lq)} to ${gbp(st.uq)}, median ${gbp(st.med)}"><i style="left:${x(st.lq)}%;width:${Math.max(1.5, x(st.uq) - x(st.lq))}%"></i><b style="left:${x(st.med)}%"></b></span>`; };
const compactRows = (keys, list) => `<div class="tblw"><table class="tbl lawt ptab"><thead><tr><th scope="col">Work</th><th scope="col">Firms</th><th scope="col">Median</th><th scope="col">Middle half</th></tr></thead><tbody>${keys.map(k => [k, pstat(list, k)]).filter(([, s]) => s.n >= MINR).map(([k, s]) => `<tr><td>${esc(PK[k][0].replace(/, per hour$/, ''))}</td><td>${gb(s.n)}</td><td><b>${gbp(s.med)}</b></td><td>${gbp(s.lq)}\u2013${gbp(s.uq)}</td></tr>`).join('')}</tbody></table></div>`;
const priceRows = (keys, list, L) => `<div class="tblw"><table class="tbl lawt ptab"><thead><tr><th scope="col">Work</th><th scope="col">Firms</th><th scope="col">Lower quarter</th><th scope="col">Median</th><th scope="col">Upper quarter</th><th scope="col" class="c-rng">Spread</th></tr></thead><tbody>${keys.map(k => [k, pstat(list, k)]).filter(([, s]) => s.n >= MINR).map(([k, s]) => `<tr><td>${L && PSEC_ON.some(x => x.s === PK[k][1]) ? `<a href="${L(pricePath(PK[k][1]))}">${esc(PK[k][0])}</a>` : esc(PK[k][0])}</td><td>${gb(s.n)}</td><td>${gbp(s.lq)}</td><td><b>${gbp(s.med)}</b></td><td>${gbp(s.uq)}</td><td class="c-rng">${rangeBar(s, s.p95 * 1.15 || 1)}</td></tr>`).join('')}</tbody></table></div>`;
const PRICE_NOTE = `Each firm’s figure is the lowest fee it publishes on its own website for that work, before VAT (prices quoted with VAT are converted) and without third-party costs such as searches, Land Registry, court or Home Office fees. Firms describe their services differently, so use these figures to compare the market, not as a quote.`;

// ---------- fee calculator ----------
// What firms publish for a matter of a given value: each firm's fee for the band that covers the value (from its own
// price table: property price for conveyancing, debt size for debt recovery), or, for conveyancing, its quote for a
// £250,000 home when the price is close. Other firms are listed with their range. A firm's table is only used when it
// hangs together: no two bands start at the same value, bands don't overlap and fees don't fall as the value rises.
const saneBands = b => { if (!b || b.length < 2) return null; const s = [...b].sort((a, z) => a[0] - z[0] || (a[1] ?? 1e15) - (z[1] ?? 1e15));
  for (let i = 1; i < s.length; i++) { const a = s[i - 1], z = s[i]; if (z[0] === a[0] || z[2] < a[2] || (a[1] != null && z[0] < a[1] - 1)) return null; } return s; };
function pricingHub() {
  const depth = 1, L = linker(depth);
  const ew = LIVE.filter(f => f.web && EW(f)), ewP = ew.filter(f => f.fee), pdfOnly = ew.filter(f => !f.fee && FEESD[f.n] && FEESD[f.n].pdf).length;
  const read = Object.values(FEESD).filter(x => !x.err).length;
  const st = k => pstat(PRICED, k);
  const regRows = REGIONS.map(r => { const l = PRICED.filter(f => f.region === r); return [r, l.length, ...['conv.p', 'prob.g', 'wills.s', 'hr.p'].map(k => pstat(l, k))]; }).filter(x => x[1] >= MINR);
  const cards = PSEC_ON.map(sec => { const s = pstat(PRICED, sec.keys[0]); return `<a class="mc pcard" href="${L(pricePath(sec.s))}"><span class="k">${sec.sra ? 'SRA price rules' : 'Published prices'}</span><h2>${esc(sec.h)}</h2><p>${esc(PK[sec.keys[0]][0])}: median <b>${gbp(s.med)}</b>${sec.hourly ? ' an hour' : ''}, from ${gb(s.n)} firms.</p><span class="more">Compare ${gb(PRICED.filter(f => sec.keys.some(k => pv(f, k) != null)).length)} firms →</span></a>`; });
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'Pricing', h1:'What UK law firms charge', lede:`Fees published by ${gb(PRICED.length)} law firms on their own websites, read by ${NAME}’s crawler. Since December 2018 the SRA’s transparency rules have required firms in England and Wales to publish prices for conveyancing, probate, motoring offences, employment tribunals, immigration, debt recovery and licensing.`, tiles:PRICED.length ? PRICED : RANKED, stats:[[gb(PRICED.length), 'Firms with prices read'], [gbp(st('conv.p').med), 'Median fee to buy a home'], [gbp(st('prob.g').med), 'Median probate, grant only'], [st('hr.p').n ? gbp(st('hr.p').med) + '/hr' : '—', 'Median partner rate']]})}
<div class="wrap ins-w">
<section class="card"><header><h2 style="font-size:16px">Median published fees, UK</h2><span class="mute" style="font-size:13px">Before VAT · read ${esc(monYr(SRC.feesCrawled ? SRC.feesCrawled.slice(0, 10) : ISO))}</span></header>${priceRows(Object.keys(PK), PRICED, L)}<p class="note">${PRICE_NOTE} The bar shows the middle half of firms, with the median marked.</p></section>
<div class="mcols pcols">${cards.join('')}</div>
${regRows.length ? `<section class="card"><header><h2 style="font-size:16px">Published fees by region</h2><span class="mute" style="font-size:13px">Medians, before VAT</span></header><div class="tblw"><table class="tbl lawt"><thead><tr><th scope="col">Region</th><th scope="col">Firms</th><th scope="col">Buying a home</th><th scope="col">Probate, grant only</th><th scope="col">Single will</th><th scope="col">Partner, per hour</th></tr></thead><tbody>${regRows.map(([r, n, ...ss]) => `<tr><td><a href="${L(regPath(r))}">${esc(r)}</a></td><td>${gb(n)}</td>${ss.map(s => `<td>${s.n >= MINR ? gbp(s.med) : '<span class="na">—</span>'}${s.n >= MINR ? `<small>${gb(s.n)} firms</small>` : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="note">By the region of each firm’s registered office. A dash means fewer than ${MINR} firms in that region publish a price we could read.</p></section>` : ''}
<section class="card"><header><h2 style="font-size:16px">How many firms publish prices</h2></header><p>Of ${gb(ew.length)} firm websites in England and Wales that ${NAME} has confirmed, we read published prices on ${gb(ewP.length)} (${pctOf(ewP.length, ew.length)}%). Another ${gb(pdfOnly)} link to a price list as a PDF, which we don’t read yet. A firm can also publish prices on a page we didn’t reach or in a format we can’t read, so a missing price here doesn’t mean a firm hasn’t published one.</p>${barRows([['Prices read from the site', pctOf(ewP.length, ew.length), '', pctOf(ewP.length, ew.length) + '%'], ['Price list as a PDF only', pctOf(pdfOnly, ew.length), '', pctOf(pdfOnly, ew.length) + '%'], ['None found yet', pctOf(ew.length - ewP.length - pdfOnly, ew.length), '', pctOf(ew.length - ewP.length - pdfOnly, ew.length) + '%']], {max:100})}<p class="note">Firm websites read: ${gb(read)}. <a href="${L('about/#prices')}">How we read prices</a></p></section>
<div class="tip" id="tip" role="status" hidden></div>
</div></main>`;
  const ld = [{'@context':'https://schema.org', '@type':'Dataset', license:'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/', creator:{'@id':ORG_ID}, '@id':SITE + '/pricing/#dataset', name:'Published UK law firm fees', description:`Fees published by ${PRICED.length} UK law firms on their own websites: conveyancing, probate, wills, lasting powers of attorney, hourly rates and other services, before VAT.`, url:SITE + '/pricing/', creator:{'@id':ORG_ID}, publisher:{'@id':ORG_ID}, isAccessibleForFree:true, inLanguage:'en-GB', dateModified:ISO, spatialCoverage:{'@type':'Place', name:'United Kingdom'}, variableMeasured:Object.values(PK).map(x => x[0])}];
  return page({dash:true, side:SIDE_PRICE(L, 'pricing/'), p:'pricing/', depth, title:`UK solicitor fees: what ${gb(PRICED.length)} law firms publish`, desc:`Median published fees for conveyancing, probate, wills, LPAs and solicitor hourly rates across ${gb(PRICED.length)} UK law firms, by region, from firms’ own websites.`, active:'pricing', body, ld, crumbs:[['Pricing']], scripts:`<script src="${L('assets/home.js')}"></script>`});
}
function histo(v, hourly) {
  const lo = quant(v, .02), hi = quant(v, .95), raw = (hi - lo) / 9, mag = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw) || raw, start = Math.floor(lo / step) * step;
  const bins = []; for (let a = start; a < hi; a += step) bins.push([a, a + step, 0]);
  if (!bins.length) return [];
  for (const x of v) { const i = Math.min(bins.length - 1, Math.max(0, Math.floor((x - start) / step))); bins[i][2]++; }
  return bins.map(([a, b, n], i) => [i === bins.length - 1 ? `£${gb(a)}+` : `£${gb(a)}`, n, `<b>${gb(n)}</b> firms: ${i === bins.length - 1 ? '£' + gb(a) + ' or more' : '£' + gb(a) + ' to £' + gb(b - 1)}${hourly ? ' an hour' : ''}`]);
}
function pricingPage(sec) {
  const depth = 2, L = linker(depth), k0 = sec.keys[0], S0 = pstat(PRICED, k0);
  const keys = sec.keys.filter(k => pstat(PRICED, k).n >= MINR);
  const list = PRICED.filter(f => keys.some(k => pv(f, k) != null)).sort((a, z) => (pv(a, k0) ?? 1e9) - (pv(z, k0) ?? 1e9) || a.nm.localeCompare(z.nm));
  const regs = REGIONS.map(r => [r, pstat(PRICED.filter(f => f.region === r), k0)]).filter(([, s]) => s.n >= MINR).sort((a, z) => z[1].med - a[1].med);
  const b250 = sec.s === 'conveyancing' ? PRICED.map(f => f.fee.p['conv.p'] && f.fee.p['conv.p'].b250).filter(x => x != null) : [];
  const hourly = !!sec.hourly, unit = hourly ? '/hr' : '';
  const others = PSEC_ON.filter(x => x !== sec);
  const h = histo(S0.v, hourly);
  const cols = keys.slice(0, 5);
  const body = `<main class="hp bpg">${phero({dash:1, kicker:`Pricing · ${sec.short}`, h1:esc(sec.h), lede:`What ${gb(list.length)} UK law firms publish on their own websites for ${esc(sec.what)}.${sec.sra ? ' Firms in England and Wales have to publish these prices under the SRA’s transparency rules.' : ''} Before VAT.`, tiles:list})}
<div class="wrap ins-w"><i id="pi" hidden></i><div class="insg pi-static">
${ins('spread', 'Spread', `${esc(PK[k0][0].replace(/, per hour$/, ''))}: what firms publish`, `Half of firms publish a fee between ${gbp(S0.lq)} and ${gbp(S0.uq)}${hourly ? ' an hour' : ''}; the median is ${gbp(S0.med)}.${b250.length >= MINP ? ` ${gb(b250.length)} firms quote by property value: their median fee to buy a £250,000 home is ${gbp(quant(b250, .5))}.` : ''}`, h.length ? colChart(`Firms by published fee: ${PK[k0][0].toLowerCase()}`, h, {hiLast:false, every:h.length > 8 ? 2 : 1}) : '', 'Each firm counted once, at the lowest fee it publishes, before VAT.')}
${keys.length > 1 ? ins('kinds', 'Compare', 'By type of work', '', compactRows(keys, PRICED), 'Medians across firms that publish each fee, before VAT.') : ''}
${regs.length >= 2 ? ins('regions', 'Regions', 'Where it costs more', `The median ${esc(PK[k0][0].replace(/, per hour$/, '').toLowerCase())} fee is highest in ${esc(regs[0][0])} (${gbp(regs[0][1].med)}) and lowest in ${esc(regs[regs.length - 1][0])} (${gbp(regs[regs.length - 1][1].med)}).`, barRows(regs.map(([r, s]) => [r, s.med, PREG_ON.has(sec.s + '|' + r) ? L(pregPath(sec, r)) : L(regPath(r)), gbp(s.med) + unit])), `Median by region of the firm’s registered office, where ${MINR} or more firms publish a fee.`) : ''}
</div>
<section class="card pi-static" id="firms"><header><h2 style="font-size:16px">${esc(sec.h)}: every firm</h2><span class="mute" style="font-size:13px" id="pfn">${plural(list.length, 'firm')} · lowest first · before VAT</span></header><div class="tblw"><table class="tbl lawt pfirms"><thead><tr><th scope="col">Firm</th><th scope="col">Region</th>${cols.map(k => `<th scope="col">${esc(PK[k][0].replace(/, per hour$/, '').replace(/^Probate: /, ''))}</th>`).join('')}${sec.s === 'conveyancing' ? '<th scope="col">£250k home</th>' : ''}<th scope="col">Source</th></tr></thead><tbody>${list.map(f => { const P = f.fee.p, srcs = [...new Set(cols.filter(k => P[k]).map(k => P[k].pg))]; return `<tr data-rg="${esc(f.region || '')}"><td>${fname(f, L, 'bn')}<small>${esc(f.town || f.nation)}</small></td><td>${esc(f.region || f.nation)}</td>${cols.map(k => `<td>${P[k] ? gbp(P[k].lo) : '<span class="na">—</span>'}</td>`).join('')}${sec.s === 'conveyancing' ? `<td>${P['conv.p'] && P['conv.p'].b250 != null ? gbp(P['conv.p'].b250) : '<span class="na">—</span>'}</td>` : ''}<td>${srcs.map(i => f.fee.pages[i] ? `<a href="${esc(f.fee.pages[i])}" rel="nofollow noopener">${esc(f.web.host)} ↗</a>` : '').join('<br>')}</td></tr>`; }).join('')}</tbody></table></div><p class="note">${PRICE_NOTE} Read ${esc(monYr(SRC.feesCrawled ? SRC.feesCrawled.slice(0, 10) : ISO))}.</p></section>
${others.length ? `<section class="card"><header><h2 style="font-size:16px">Other published prices</h2></header><div class="chips" style="padding-top:0">${others.map(x => `<a class="chip" href="${L(pricePath(x.s))}">${esc(x.h)}</a>`).join('')}<a class="chip" href="${L('pricing/')}">All prices</a></div></section>` : ''}
<div class="tip" id="tip" role="status" hidden></div></div></main>`;
  const rgN = REG_ON.map(r => [r, list.filter(f => f.region === r).length]).filter(x => x[1]);
  const ck = (g, v, l, n) => `<label class="xo"><input type="checkbox" data-g="${g}" value="${v}"><span>${esc(l)}${n != null ? ` <em class="xn">${gb(n)}</em>` : ''}</span></label>`;
  const sizeOf = f => f.emp == null ? -1 : f.emp <= 1 ? 0 : f.emp <= 9 ? 1 : f.emp <= 49 ? 2 : 3, ageOf = f => f.yrs == null ? -1 : f.yrs < 3 ? 0 : f.yrs < 10 ? 1 : f.yrs < 25 ? 2 : 3;
  const corpOwned = f => f.own.some(o => o.kind === 'corporate-entity') ? 1 : 0;
  const towns = [...new Set(list.map(f => f.town).filter(Boolean))].sort();
  const VAL = {conveyancing:{label:'Property price', what:'property price', def:250000, step:25000, min:50000, b250:true, pts:[100, 150, 200, 250, 300, 400, 500, 750, 1000].map(t => t * 1000)}, 'debt-recovery':{label:'Debt amount', what:'debt size', def:5000, step:500, min:100, pts:[500, 1000, 2500, 5000, 10000, 25000, 50000, 100000]}}[sec.s];
  const isConv = !!VAL;
  if (VAL) VAL.keys = keys.filter(k => k.startsWith('conv.') || k === 'debt');
  const psvc = `<div class="xf xfs cfm psvc"><label class="xl"><span class="xgh">Service</span><select id="pisvc" onchange="if(this.value)location.href=this.value">${PSEC_ON.map(x => `<option value="${L(pricePath(x.s))}"${x === sec ? ' selected' : ''}>${esc(x.short)} (${gb(PRICED.filter(f => x.keys.some(k => pv(f, k) != null)).length)})</option>`).join('')}<option value="${L('pricing/')}">All services: overview</option></select></label></div>`;
  const pform = `<div class="xf xfs cfm pif" id="pif">
<label class="xl">Work<select id="pik">${keys.map(k => `<option value="${k}">${esc(PK[k][0].replace(/, per hour$/, ''))} (${gb(pstat(PRICED, k).n)})</option>`).join('')}</select></label>
${isConv ? `<label class="xl" id="piprw">${VAL.label} (\u00A3)<input id="pipr" type="number" inputmode="numeric" min="${VAL.min}" step="${VAL.step}" value="${VAL.def}"><span class="fgl">Shows each firm\u2019s fee at this ${VAL.what}, where its own fee table covers it.</span></label>` : ''}
<label class="xl">Region<select id="pirg"><option value="">All of the UK</option>${rgN.map(([r, c]) => `<option value="${REGIONS.indexOf(r)}">${esc(r)} (${gb(c)})</option>`).join('')}</select></label>
<label class="xl">Town<input id="pitown" type="search" list="pitl" placeholder="Any town" autocomplete="off"><datalist id="pitl">${towns.map(t => `<option value="${esc(t)}">`).join('')}</datalist></label>
<div class="xg"><span class="xgh">Firm size (people)</span>${['1 person', '2 to 9', '10 to 49', '50 or more'].map((l, i) => ck('size', i, l, list.filter(f => sizeOf(f) === i).length)).join('')}</div>
<div class="xg"><span class="xgh">Firm age</span>${['Under 3 years', '3 to 9 years', '10 to 24 years', '25 years or more'].map((l, i) => ck('age', i, l, list.filter(f => ageOf(f) === i).length)).join('')}</div>
<div class="xg"><span class="xgh">Structure</span>${ck('str', 0, 'Company', list.filter(f => !isLLP(f)).length)}${ck('str', 1, 'LLP', list.filter(isLLP).length)}</div>
<div class="xg"><span class="xgh">Ownership</span>${ck('own', 0, 'Owned by people', list.filter(f => !corpOwned(f)).length)}${ck('own', 1, 'Owned by a company', list.filter(f => corpOwned(f)).length)}</div>
<div class="xg"><span class="xgh">Fee type</span>${ck('fix', 'fixed', 'One fixed figure')}${ck('fix', 'from', '“From” price or range')}</div>
<label class="xl">Price last checked<select id="piage"><option value="">Any time</option><option value="90">In the last 3 months</option><option value="182">In the last 6 months</option><option value="365">In the last 12 months</option></select></label>
<div class="xr2"><label class="xl">Fee from £<input id="pilo" type="number" inputmode="numeric" min="0" placeholder="Any"></label><label class="xl">to £<input id="pihi" type="number" inputmode="numeric" min="0" placeholder="Any"></label></div>
<label class="xl">Sort firms<select id="pisort"><option value="lo">Lowest fee first</option><option value="hi">Highest fee first</option>${isConv ? `<option value="at">Lowest at your ${VAL.what}</option>` : ''}<option value="nm">Name, A to Z</option></select></label>
<div class="xfoot"><button type="button" class="gbtn" id="pireset2">Clear</button><button type="button" class="xapply" id="piapply">Show results</button></div></div>`;
  const PI = {end:ISO, val:VAL || null, keys:keys.map(k => [k, PK[k][0]]), regions:REGIONS, note:PRICE_NOTE, rows:list.map(f => { const P = f.fee.p, pg = (P[k0] || P[keys.find(k => P[k])]).pg, u = f.fee.pages[pg];
    return [f.nm, firmHref(f, L) || '', f.town || '', f.region ? REGIONS.indexOf(f.region) : -1, sizeOf(f), ageOf(f), isLLP(f) ? 1 : 0, corpOwned(f), Object.fromEntries(keys.filter(k => P[k]).map(k => { const x = P[k], b = isConv ? saneBands(x.bands) : null; return [k, [Math.round(x.lo), Math.round(x.hi ?? x.lo), x.b250 != null ? Math.round(x.b250) : null, b ? b.map(([a, z, v]) => [a, z ?? null, Math.round(v)]) : null]]; })), u ? [f.web.host, u] : null, f.fee.at || '']; })};
  const ld = [{'@context':'https://schema.org', '@type':'Dataset', license:'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/', creator:{'@id':ORG_ID}, '@id':SITE + '/' + pricePath(sec.s) + '#dataset', name:`${sec.h} published by UK law firms`, description:`${sec.h} published by ${list.length} UK law firms on their own websites, before VAT.`, url:SITE + '/' + pricePath(sec.s), creator:{'@id':ORG_ID}, isAccessibleForFree:true, inLanguage:'en-GB', dateModified:ISO}];
  return page({dash:true, side:['Filters', psvc + acc('filter', 'Filter the data', pform).replace('<details class="sacc">', '<details class="sacc" open>')], p:pricePath(sec.s), depth, title:`${sec.s === 'conveyancing' ? 'Conveyancing fees calculator' : sec.s === 'debt-recovery' ? 'Debt recovery fees calculator' : sec.h}: what ${gb(list.length)} UK law firms charge`, desc:`${sec.h} published by ${gb(list.length)} UK law firms: median ${gbp(S0.med)}${hourly ? ' an hour' : ''}, by region and firm, before VAT, from firms’ own websites.`.slice(0, 158), active:'pricing', body, ld, crumbs:[['Pricing', 'pricing/'], [sec.h]], scripts:`<script src="${L('assets/home.js')}"></script><script>window.PI=${JSON.stringify(PI).replace(/</g, '\\u003c')}</script><script src="${L('assets/pint.js')}"></script>`});
}
const priceCard = (f, L) => {
  if (!f.fee) return '';
  const P = f.fee.p, keys = Object.keys(PK).filter(k => P[k]), pgs = [...new Set(keys.map(k => P[k].pg))];
  return `<section class="card" id="prices"><header><h2 style="font-size:16px">Published prices</h2><span class="mute" style="font-size:13px">Read ${esc(shortD(f.fee.at))}</span></header>` + kv(keys.map(k => [PK[k][0], `${feeTxt(P[k], k)} <span class="mute">+ VAT</span>${P[k].b250 != null ? ` <span class="mute">· ${gbp(P[k].b250)} for a £250,000 home</span>` : ''}${PK[k][1] && PSEC_ON.some(x => x.s === PK[k][1]) && pstat(PRICED, k).n >= MINP ? ` <a class="cmp" href="${L(pricePath(PK[k][1]))}">UK median ${gbp(pstat(PRICED, k).med)}</a>` : ''}`]))
    + `<p class="note">As published on ${esc(f.web.host)}: ${pgs.map(i => f.fee.pages[i] ? `<a href="${esc(f.fee.pages[i])}" rel="nofollow noopener">${esc(pageName(f.fee.pages[i]))} ↗</a>` : '').filter(Boolean).join(', ')}. Shown before VAT and without third-party costs such as searches, Land Registry or court fees. What’s included varies, so check the firm’s own page. <a href="${L('pricing/')}">Compare prices</a></p></section>`;
};

// ---------- regions ----------
const REGF = Object.fromEntries(REGIONS.map(r => [r, LIVE.filter(f => f.region === r)]));
const REG_ON = REGIONS.filter(r => REGF[r].length);
function regionsHub() {
  const depth = 1, L = linker(depth), T = LIVE.length, cut = new Date(NOW.getTime() - 365 * 864e5).toISOString().slice(0, 10);
  const rows = REG_ON.map(r => { const l = REGF[r]; return {r, n:l.length, llp:pctOf(l.filter(isLLP).length, l.length), nw:l.filter(f => f.inc && f.inc >= cut).length, age:median(l.map(f => f.yrs)), web:pctOf(l.filter(f => f.web).length, l.length), corp:pctOf(l.filter(f => f.own.some(o => o.kind === 'corporate-entity')).length, l.length), conv:pstat(l, 'conv.p')}; });
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'Regions', h1:'The UK legal market, region by region', lede:`${gb(T)} law firms across the nine English regions, Wales, Scotland and Northern Ireland, by the registered office of each firm. Open a region for its biggest firms, towns, published fees and recent changes.`, stats:[[String(REG_ON.length), 'Regions'], [gb(T), 'Law firms'], [pctOf(REGF.London.length, T) + '%', 'In London'], [gb(TOWN_LIST.filter(([, l]) => l.length >= TOWN_MIN).length), 'Towns']]})}
<div class="wrap ins-w"><div class="insg">
${ins('size', 'Size', 'Law firms by region', `London has ${gb(REGF.London.length)} law firms, ${pctOf(REGF.London.length, T)}% of the UK total. ${esc(rows.filter(x => x.r !== 'London').sort((a, z) => z.n - a.n)[0].r)} is next with ${gb(rows.filter(x => x.r !== 'London').sort((a, z) => z.n - a.n)[0].n)}.`, barRows(rows.slice().sort((a, z) => z.n - a.n).map(x => [x.r, x.n, L(regPath(x.r))])), 'By the region of each firm’s registered office: English regions by postcode area.')}
${ins('growth', 'Formation', 'Where new firms are being set up', `New law firms incorporated in the last 12 months, as a share of each region’s firms.`, barRows(rows.map(x => [x.r, pctOf(x.nw, x.n), L(regPath(x.r)), `${pctOf(x.nw, x.n)}%`]).sort((a, z) => z[1] - a[1]), {max:Math.max(...rows.map(x => pctOf(x.nw, x.n))) || 1}), 'Firms still on the register, incorporated in the last 12 months.')}
</div>
<section class="card"><header><h2 style="font-size:16px">Every region compared</h2></header><div class="tblw"><table class="tbl lawt itab"><thead><tr><th scope="col">Region</th><th scope="col">Firms</th><th scope="col">New, 12 months</th><th scope="col">Median age</th><th scope="col">LLPs</th><th scope="col">Company-owned</th><th scope="col">Website found</th><th scope="col">Buying a home</th></tr></thead><tbody>${rows.map(x => `<tr><td><a href="${L(regPath(x.r))}">${esc(x.r)}</a></td><td>${gb(x.n)}</td><td>${gb(x.nw)}</td><td>${x.age != null ? x.age + ' yrs' : '—'}</td><td>${x.llp}%</td><td>${x.corp}%</td><td>${x.web}%</td><td>${x.conv.n >= MINR ? gbp(x.conv.med) : '<span class="na">—</span>'}</td></tr>`).join('')}</tbody></table></div><p class="note">“Buying a home” is the median published conveyancing fee to buy a freehold home, before VAT, where ${MINR} or more firms in the region publish one. <a href="${L('solicitors-in/')}">All towns</a></p></section>
<div class="tip" id="tip" role="status" hidden></div></div></main>`;
  return page({dash:true, side:SIDE_REG(L, 'regions/'), p:'regions/', depth, title:`UK law firms by region: market data for ${REG_ON.length} regions`, desc:`Law firms, new firms, ownership, websites and published fees for each English region, Wales, Scotland and Northern Ireland, from Companies House and firms’ own websites.`, active:'regions', body, crumbs:[['Regions']], scripts:`<script src="${L('assets/home.js')}"></script>`});
}
function regionPage(r) {
  const depth = 2, L = linker(depth), l = REGF[r], T = LIVE.length, cut = new Date(NOW.getTime() - 365 * 864e5).toISOString().slice(0, 10);
  const big = RANKED.filter(f => f.region === r && f.stKey === 'ok').slice(0, 12);
  const towns = TOWN_LIST.filter(([t, x]) => x.filter(f => f.region === r).length >= Math.max(2, x.length / 2)).slice(0, 24);
  const nw = l.filter(f => f.inc && f.inc >= cut), newest = [...l].filter(f => f.inc).sort((a, z) => z.inc.localeCompare(a.inc)).slice(0, 8);
  const lp = l.filter(f => f.fee), pk = ['conv.p', 'conv.s', 'prob.g', 'wills.s', 'hr.p'].map(k => [k, pstat(lp, k), pstat(PRICED, k)]).filter(([, s]) => s.n >= MINR);
  const ww = l.filter(f => f.web), areaN = Object.keys(AREA).map(k => [k, pctOf(ww.filter(f => (f.web.areas || []).includes(k)).length, ww.length), pctOf(LIVE.filter(f => f.web && (f.web.areas || []).includes(k)).length, LIVE.filter(f => f.web).length)]).filter(x => x[1] > 0).sort((a, z) => z[1] - a[1]).slice(0, 8);
  const corp = l.filter(f => f.own.some(o => o.kind === 'corporate-entity')).length;
  const mv = moves(500).filter(m => m[1].region === r).slice(0, 8);
  const li = (f, v) => `<li>${fname(f, L)}<span class="rv">${v}</span></li>`;
  const body = `<main class="hp bpg">${phero({dash:1, kicker:`Region · ${r === 'Wales' || r === 'Scotland' || r === 'Northern Ireland' ? 'Nation' : 'England'}`, h1:`${esc(r)} law firm market`, lede:`${gb(l.length)} law firms have their registered office in ${esc(r)}, ${pctOf(l.length, T)}% of the UK total. ${gb(nw.length)} were set up in the last 12 months.`, tiles:l, stats:[[gb(l.length), 'Law firms'], [gb(nw.length), 'New in 12 months'], [pctOf(l.filter(isLLP).length, l.length) + '%', 'LLPs'], [pctOf(ww.length, l.length) + '%', 'Website found']]})}
<div class="wrap ins-w"><div class="insg">
${ins('biggest', 'Size', `Biggest law firms in ${esc(r)}`, '', `<ol class="rk">${big.map((f, i) => `<li><span class="rn">${i + 1}</span>${fname(f, L)}<span class="rv">${f.emp != null ? gb(f.emp) + ' staff' : r === 'London' || !f.town ? (f.inc ? 'since ' + f.inc.slice(0, 4) : '') : esc(f.town)}</span></li>`).join('')}</ol><a class="more" href="${L('directory/?rg=' + REGIONS.indexOf(r))}">All ${gb(l.length)} in the directory →</a>`, 'By the type of accounts each firm files, then checks passed. Staff numbers from filed accounts.')}
${pk.length ? ins('prices', 'Pricing', `What firms in ${esc(r)} charge`, `Medians from ${gb(lp.length)} firms in ${esc(r)} that publish prices, against the UK median.`, `<div class="tblw"><table class="tbl lawt itab"><thead><tr><th scope="col">Work</th><th scope="col">${esc(r)}</th><th scope="col">UK</th><th scope="col">Difference</th></tr></thead><tbody>${pk.map(([k, s, u]) => `<tr><td><a href="${L(pricePath(PK[k][1]))}">${esc(PK[k][0].replace(/, per hour$/, ' (hourly)'))}</a></td><td><b>${gbp(s.med)}</b><small>${gb(s.n)} firms</small></td><td>${gbp(u.med)}</td><td>${u.med ? (s.med >= u.med ? '+' : '−') + Math.abs(Math.round((s.med - u.med) / u.med * 100)) + '%' : ''}</td></tr>`).join('')}</tbody></table></div>`, 'Before VAT, from firms’ own websites.') : ''}
${towns.length ? ins('towns', 'Towns', `Towns in ${esc(r)}`, '', `<ul class="bars ib">${towns.slice(0, 12).map(([t, x]) => `<li>${TOWN_PAGED.has(t) ? `<a href="${L(townPath(t))}">${esc(t)}</a>` : `<a href="${L('directory/?q=' + encodeURIComponent(t))}">${esc(t)}</a>`}<span class="bar"><i style="width:${(x.length / towns[0][1].length * 100).toFixed(1)}%"></i></span><b>${gb(x.length)}</b></li>`).join('')}</ul>${towns.length > 12 ? `<div class="chips">${towns.slice(12).map(([t, x]) => `<a class="chip" href="${TOWN_PAGED.has(t) ? L(townPath(t)) : L('directory/?q=' + encodeURIComponent(t))}">${esc(t)} <span class="mute">${gb(x.length)}</span></a>`).join('')}</div>` : ''}`, 'Law firms by post town of the registered office.') : ''}
${areaN.length ? ins('areas', 'Practice areas', `What firms in ${esc(r)} do`, `Share of firm websites naming each service, in ${esc(r)} and across the UK.`, `<div class="tblw"><table class="tbl lawt itab"><thead><tr><th scope="col">Service</th><th scope="col">${esc(r)}</th><th scope="col">UK</th></tr></thead><tbody>${areaN.map(([k, p, u]) => `<tr><td><a href="${L('directory/?pa=' + k + '&rg=' + REGIONS.indexOf(r))}">${esc(AREA[k])}</a></td><td><b>${p}%</b></td><td>${u}%</td></tr>`).join('')}</tbody></table></div>`, `From ${gb(ww.length)} confirmed firm websites in ${esc(r)}.`) : ''}
${ins('owners', 'Ownership', 'Who owns firms here', `${pctOf(corp, l.length)}% of firms in ${esc(r)} are owned at least in part by another company (UK: ${pctOf(LIVE.filter(f => f.own.some(o => o.kind === 'corporate-entity')).length, T)}%).`, shareBar([['Only people', l.filter(f => f.own.length && f.own.every(o => o.kind === 'individual')).length], ['Another company', corp], ['Statement or none', l.filter(f => !f.own.length).length]], l.length), 'From the register of people with significant control.')}
${ins('newest', 'Formation', `Newest firms in ${esc(r)}`, '', `<ol class="rk">${newest.map(f => li(f, esc(shortD(f.inc)))).join('')}</ol>`, '')}
${mv.length ? ins('moves', 'Live', `Market moves in ${esc(r)}`, '', `<ol class="rk mvh">${mv.map(([d, f, t]) => `<li><span class="mvt">${fname(f, L)}<small>${esc(t)}</small></span><span class="rv">${esc(shortD(d).replace(/ \d{4}$/, ''))}</span></li>`).join('')}</ol>`, '') : ''}
</div>
<section class="card"><header><h2 style="font-size:16px">Other regions</h2></header><div class="chips" style="padding-top:0">${REG_ON.filter(x => x !== r).map(x => `<a class="chip" href="${L(regPath(x))}">${esc(x)} <span class="mute">${gb(REGF[x].length)}</span></a>`).join('')}</div></section>
<div class="tip" id="tip" role="status" hidden></div></div></main>`;
  return page({dash:true, side:SIDE_REG(L, regPath(r)), p:regPath(r), depth, title:`${r} law firms: ${gb(l.length)} firms, new firms and published fees`, desc:`${gb(l.length)} law firms in ${r}: the biggest firms, towns, new firms, ownership and published fees, from Companies House and firms’ own websites.`.slice(0, 158), active:'regions', body, crumbs:[['Regions', 'regions/'], [r]], scripts:`<script src="${L('assets/home.js')}"></script>`});
}

// ---------- rankings ----------
function rankingsPage() {
  const depth = 1, L = linker(depth);
  const latest = (f, k) => { const r = [...f.fin].reverse().find(x => x[k] != null); return r ? [r[k], r.d] : null; };
  const byEmp = LIVE.filter(f => f.emp != null).sort((a, z) => z.emp - a.emp);
  const byNet = LIVE.map(f => [f, latest(f, 'net')]).filter(x => x[1]).sort((a, z) => z[1][0] - a[1][0]);
  const growth = LIVE.map(f => { const e = f.fin.filter(x => x.emp != null); return e.length >= 2 ? [f, e[e.length - 2].emp, e[e.length - 1].emp] : null; }).filter(x => x && x[1] >= 5 && x[2] > x[1]).sort((a, z) => (z[2] - z[1]) / z[1] - (a[2] - a[1]) / a[1] || z[2] - a[2]);
  const owners = {}; for (const f of LIVE) for (const o of f.own) if (o.kind === 'corporate-entity') { const key = o.reg ? 'r' + o.reg.replace(/^0+/, '') : 'n' + o.name.toUpperCase().replace(/[^A-Z0-9]/g, ''); (owners[key] ||= {name:ownerName(o), reg:o.reg, firms:new Set()}).firms.add(f); }
  const groups = Object.values(owners).filter(g => g.firms.size >= 2).sort((a, z) => z.firms.size - a.firms.size || a.name.localeCompare(z.name)).slice(0, 15);
  const offices = LIVE.filter(f => f.web && (f.web.pcs || []).length >= 2).sort((a, z) => z.web.pcs.length - a.web.pcs.length || rank(z) - rank(a));
  const oldest = LIVE.filter(f => f.inc && LAWNAME.test(f.name) && f.sc >= 4).sort((a, z) => a.inc.localeCompare(z.inc));
  const leaders = REG_ON.map(r => [r, LIVE.filter(f => f.region === r && f.emp != null).sort((a, z) => z.emp - a.emp)[0] || RANKED.find(f => f.region === r)]).filter(x => x[1]);
  const areasMost = LIVE.filter(f => f.web && (f.web.areas || []).length).sort((a, z) => z.web.areas.length - a.web.areas.length || rank(z) - rank(a));
  // the UK top n, plus the top 10 in each region, in rank order; the regional ones start hidden
  const keep = (arr, nUK, fOf = x => x) => { const per = {}; return arr.map((x, i) => [x, i < nUK]).filter(([x, uk]) => { const r = fOf(x).region; const inR = r && (per[r] = (per[r] || 0) + 1) <= 10; return uk || inR; }); };
  const row = (f, i, v, uk = true) => `<li data-rg="${esc(f.region || '')}"${uk ? ' data-uk' : ' hidden'}><span class="rn">${i + 1}</span><span class="mvt">${fname(f, L)}<small>${esc(f.town || f.nation)}</small></span><span class="rv">${v}</span></li>`;
  const cards = [
    byEmp.length >= 5 ? ins('employees', 'Recent accounts', 'Most employees in recently filed accounts', `Average employees in accounts filed since ${NAME} began reading them: ${gb(LIVE.filter(f => f.emp != null).length)} firms so far. Firms file once a year, so the biggest firms join this list as they file.`, `<ol class="rk" data-n="20">${keep(byEmp, 20).map(([f, uk], i) => row(f, i, gb(f.emp), uk)).join('')}</ol>`, 'From accounts filed at Companies House. Firms that file shortened accounts may not report employees.') : '',
    byNet.length >= 5 ? ins('net-assets', 'Recent accounts', 'Largest net assets in recently filed accounts', '', `<ol class="rk" data-n="20">${keep(byNet, 20, x => x[0]).map(([[f, [v]], uk], i) => row(f, i, money(v), uk)).join('')}</ol>`, 'Net assets at the latest year end in filed accounts.') : '',
    growth.length >= 3 ? ins('growth', 'Recent accounts', 'Fastest-growing headcount', 'Among recently filed accounts: firms with five or more staff, by growth in average employees on the year before.', `<ol class="rk" data-n="15">${keep(growth, 15, x => x[0]).map(([[f, a, b], uk], i) => row(f, i, `+${Math.round((b - a) / a * 100)}% <small>${gb(a)}→${gb(b)}</small>`, uk)).join('')}</ol>`, 'From the last two years of filed accounts.') : '',
    ins('groups', 'Consolidation', 'Biggest law firm groups', 'Companies named as a controlling owner of the most law firms.', `<ol class="rk">${groups.map((g, i) => { const x = g.reg && (BYN[g.reg.padStart(8, '0')] || BYN[g.reg]); return `<li><span class="rn">${i + 1}</span><span class="mvt">${x && firmHref(x, L) ? `<a class="nm" href="${firmHref(x, L)}">${esc(g.name)}</a>` : `<span class="nm">${esc(g.name)}</span>`}<small>${esc([...g.firms].slice(0, 2).map(f => f.nm).join(', '))}${g.firms.size > 2 ? ` and ${g.firms.size - 2} more` : ''}</small></span><span class="rv">${gb(g.firms.size)} firms</span></li>`; }).join('')}</ol>`, 'From the register of people with significant control.'),
    offices.length >= 5 ? ins('offices', 'Footprint', 'Most offices', 'Distinct UK office postcodes each firm lists on its own website.', `<ol class="rk" data-n="15">${keep(offices, 15).map(([f, uk], i) => row(f, i, f.web.pcs.length >= 25 ? '25+' : gb(f.web.pcs.length), uk)).join('')}</ol>`, 'From firms’ own websites; we record up to 25 postcodes per firm.') : '',
    ins('oldest', 'History', 'Longest-established firms', 'Law firms with the oldest incorporation dates on the register that pass four or more checks.', `<ol class="rk" data-n="15">${keep(oldest, 15).map(([f, uk], i) => row(f, i, esc(f.inc.slice(0, 4)), uk)).join('')}</ol>`, 'Older firms may have changed structure: the date is when the current company or LLP was registered.'),
    ins('leaders', 'Regions', 'Largest firm in each region', '', `<ol class="rk">${leaders.map(([r, f]) => `<li><span class="mvt">${fname(f, L)}<small><a href="${L(regPath(r))}">${esc(r)}</a></small></span><span class="rv">${f.emp != null ? gb(f.emp) + ' staff' : ''}</span></li>`).join('')}</ol>`, 'By employees in filed accounts, otherwise by the type of accounts filed.'),
    areasMost.length >= 5 ? ins('breadth', 'Services', 'Widest range of services', 'Firms whose websites name the most practice areas.', `<ol class="rk" data-n="10">${keep(areasMost, 10).map(([f, uk], i) => row(f, i, gb(f.web.areas.length) + ' areas', uk)).join('')}</ol>`, 'From the menus and headings of firms’ own websites.') : '',
  ].filter(Boolean);
  // each card links to its own full ranking page
  const RK_LINK = {employees:'largest-law-firms', 'net-assets':'biggest-law-firms-by-net-assets', growth:'fastest-growing-law-firms', groups:'law-firm-groups', offices:'law-firms-most-offices', oldest:'oldest-law-firms', leaders:'largest-law-firms-by-region', breadth:'law-firms-most-services'};
  for (let i = 0; i < cards.length; i++) { const id = (cards[i].match(/id="([a-z-]+)"/) || [])[1]; if (RK_LINK[id]) cards[i] = cards[i].replace(/<\/article>$/, `<p class="rkmore"><a href="${L(rkPath(RK_LINK[id]))}">Full ranking \u2192</a></p></article>`); }
  const nf = RANKS.defs.find(d => d.s === 'new-law-firms');
  if (nf && nf.list.length) cards.push(ins('new', 'New entrants', 'Newest law firms', `${gb(nf.list.length)} law firms incorporated in the last 12 months.`, `<ol class="rk">${nf.list.slice(0, 10).map((f, i) => `<li><span class="rn">${i + 1}</span><span class="mvt">${fname(f, L)}<small>${esc(f.town || f.nation)}</small></span><span class="rv">${esc(longD(f.inc))}</span></li>`).join('')}</ol>`, 'Incorporation date on the Companies House register.').replace(/<\/article>$/, `<p class="rkmore"><a href="${L(rkPath('new-law-firms'))}">All new law firms \u2192</a></p></article>`).replace('<article class="ic"', '<article class="ic" data-ukonly'));
  // the group and regional-leader lists are UK-wide: they hide when a region is picked
  for (let i = 0; i < cards.length; i++) if (/id="(groups|leaders)"/.test(cards[i])) cards[i] = cards[i].replace('<article class="ic"', '<article class="ic" data-ukonly');
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'Rankings', h1:'UK law firm rankings', lede:`The biggest, fastest-growing and longest-established UK law firms, ranked on filed figures and facts, not opinions or paid placement.`, stats:[[String(cards.length), 'Rankings'], [gb(Object.values(owners).filter(g => g.firms.size >= 2).length), 'Corporate groups'], [gb(LIVE.filter(f => f.emp != null).length), 'Accounts read so far'], [gb(LIVE.filter(f => f.web && (f.web.pcs || []).length >= 2).length), 'Multi-office firms']]})}
<div class="wrap ins-w"><div class="insg">${cards.join('')}</div>
<p class="mute" style="font-size:14px;margin:var(--s) 0">Rankings use figures from Companies House and firms’ own websites. Accounts figures cover firms whose electronically filed accounts ${NAME} has read so far, a sample that grows every night. No firm pays to be ranked. <a href="${L('about/')}">About the data</a></p></div></main>`;
  const side = ['Filters', acc('pin', 'Region', `<div class="xf xfs cfm"><label class="xl"><span class="sr">Region</span><select id="rkrg"><option value="">All of the UK</option>${REG_ON.map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('')}</select></label><div class="xfoot"><button type="button" class="xapply" id="rkapply">Show rankings</button></div></div>`) + sideList(L, 'rankings/', 'Rankings', cards.map(c => { const m = c.match(/id="([a-z-]+)"[\s\S]*?<h2>([\s\S]*?)<\/h2>/); return ['#' + m[1], m[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&')]; }))];
  const itemList = (name, list) => list.length ? [{'@context':'https://schema.org', '@type':'ItemList', name, itemListOrder:'https://schema.org/ItemListOrderDescending', numberOfItems:list.length, itemListElement:list.map((f, i) => ({'@type':'ListItem', position:i + 1, name:f.nm, ...(hasPage(f) ? {url:SITE + '/' + firmPath(f)} : {})}))}] : [];
  const ld = [...itemList('Most employees: UK law firms', byEmp.slice(0, 20)), ...itemList('Largest net assets: UK law firms', byNet.slice(0, 20).map(x => x[0])), ...itemList('Longest-established UK law firms', oldest.slice(0, 15))];
  return page({dash:true, side, ld, p:'rankings/', depth, title:'UK law firm rankings: biggest, fastest-growing and oldest firms', desc:`UK law firms ranked by employees, net assets, headcount growth, offices, group size and age, from filed accounts and the Companies House register.`, active:'rankings', body, crumbs:[['Rankings']], scripts:`<script src="${L('assets/rk.js')}"></script>`});
}

// ---------- one page per ranking: top 100, how it's worked out, CSV ----------
const RK_N = 100;
const RANKS = (() => {
  const latest = (f, k) => { const r = [...f.fin].reverse().find(x => x[k] != null); return r ? [r[k], r.d] : null; };
  const yr = d => d ? d.slice(0, 4) : '';
  const okey = o => o.reg ? 'r' + o.reg.replace(/^0+/, '') : 'n' + o.name.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const owners = {}; for (const f of LIVE) for (const o of f.own) if (o.kind === 'corporate-entity') (owners[okey(o)] ||= {name:ownerName(o), reg:o.reg, firms:new Set()}).firms.add(f);
  const yearAgo = new Date(Date.parse(ISO) - 365 * 864e5).toISOString().slice(0, 10);
  const defs = [
    {s:'largest-law-firms', h:'Largest UK law firms by employees', short:'Largest law firms', cols:['Employees', 'Accounts to'],
      list:LIVE.filter(f => f.emp != null).sort((a, z) => z.emp - a.emp || rank(z) - rank(a)), vals:f => { const e = [...f.fin].reverse().find(x => x.emp != null); return [gb(f.emp), e ? yr(e.d) : '']; },
      lede:'UK law firms ranked by the average number of people they employed, as stated in their latest filed accounts.',
      how:'Average employees in the latest accounts each firm has filed electronically at Companies House. Groups that report staff in a parent company, and small firms filing micro-entity accounts without a headcount, aren’t included.'},
    {s:'biggest-law-firms-by-net-assets', h:'UK law firms with the largest net assets', short:'Largest net assets', cols:['Net assets', 'Accounts to'],
      list:LIVE.map(f => [f, latest(f, 'net')]).filter(x => x[1]).sort((a, z) => z[1][0] - a[1][0]).map(x => x[0]), vals:f => { const v = latest(f, 'net'); return [money(v[0]), yr(v[1])]; },
      lede:'Law firm companies and LLPs ranked by net assets (total assets less all liabilities) in their latest filed accounts.',
      how:'Net assets from the balance sheet in each firm’s latest electronically filed accounts. LLPs that pay out all profit to members often show low net assets, so this favours companies.'},
    {s:'fastest-growing-law-firms', h:'Fastest-growing UK law firms by headcount', short:'Fastest-growing', cols:['Employees before', 'Employees now', 'Growth'],
      list:LIVE.map(f => { const e = f.fin.filter(x => x.emp != null); return e.length >= 2 && e[e.length - 2].emp >= 5 && e[e.length - 1].emp > e[e.length - 2].emp ? f : null; }).filter(Boolean).sort((a, z) => { const g = f => { const e = f.fin.filter(x => x.emp != null); return e[e.length - 1].emp / e[e.length - 2].emp; }; return g(z) - g(a); }),
      vals:f => { const e = f.fin.filter(x => x.emp != null), a = e[e.length - 2], b = e[e.length - 1]; return [`${gb(a.emp)} (${yr(a.d)})`, `${gb(b.emp)} (${yr(b.d)})`, `+${Math.round((b.emp / a.emp - 1) * 100)}%`]; },
      lede:'UK law firms with five or more staff, ranked by growth in average employees between their two latest filed accounts.',
      how:'Needs two years of filed headcount, which we’re still reading for most firms, so this list grows each week. Firms with fewer than five staff in the earlier year are left out so small numbers don’t dominate.'},
    {s:'new-law-firms', h:'New UK law firms', short:'New law firms', cols:['Incorporated', 'Type'],
      list:LIVE.filter(f => f.inc && f.inc > yearAgo && f.inc <= ISO).sort((a, z) => z.inc.localeCompare(a.inc) || a.nm.localeCompare(z.nm)), vals:f => [longD(f.inc), f.llp ? 'LLP' : 'Company'],
      lede:'Law firm companies and LLPs incorporated at Companies House in the last 12 months, newest first.',
      how:'Incorporation date on the Companies House register. Updated every night. Some are new holding or service companies of existing firms.'},
    {s:'oldest-law-firms', h:'Longest-established UK law firms', short:'Longest-established', cols:['Incorporated'],
      list:LIVE.filter(f => f.inc && LAWNAME.test(f.name) && f.sc >= 4).sort((a, z) => a.inc.localeCompare(z.inc)), vals:f => [longD(f.inc)],
      lede:'The law firms with the oldest incorporation dates on the Companies House register.',
      how:'Incorporation date of the company or LLP, among firms with a law-firm name that pass four or more of our checks. Many practices are far older than their company: they traded as partnerships before incorporating.'},
    {s:'law-firms-most-offices', h:'UK law firms with the most offices', short:'Most offices', cols:['Offices'],
      list:LIVE.filter(f => f.web && (f.web.pcs || []).length >= 2).sort((a, z) => z.web.pcs.length - a.web.pcs.length || rank(z) - rank(a)), vals:f => [f.web.pcs.length >= 25 ? '25+' : gb(f.web.pcs.length)],
      lede:'UK law firms ranked by the number of distinct office postcodes on their own website.',
      how:'Distinct UK postcodes each firm lists on its own website, read by our crawler. We record up to 25 per firm.'},
    {s:'law-firms-most-services', h:'UK law firms offering the most services', short:'Widest range of services', cols:['Practice areas'],
      list:LIVE.filter(f => f.web && (f.web.areas || []).length).sort((a, z) => z.web.areas.length - a.web.areas.length || rank(z) - rank(a)), vals:f => [gb(f.web.areas.length)],
      lede:'UK law firms whose websites name the most practice areas.',
      how:`Practice areas named on each firm’s own website, out of the ${Object.keys(AREA).length} we track.`},
  ];
  const groups = Object.values(owners).filter(g => g.firms.size >= 2).sort((a, z) => z.firms.size - a.firms.size || a.name.localeCompare(z.name));
  return {defs, groups};
})();
const rkPath = s => `rankings/${s}/`;
function rankingPage(d) {
  const depth = 2, L = linker(depth), p = rkPath(d.s), top = d.list.slice(0, RK_N);
  const rows = top.map((f, i) => `<tr><td class="rkn">${i + 1}</td><td>${fname(f, L, 'bn')}<small>${esc(f.cn || f.n)}</small></td><td>${esc(f.town || '')}</td><td>${f.region ? `<a href="${L(regPath(f.region))}">${esc(f.region)}</a>` : esc(f.nation || '')}</td>${d.vals(f).map(v => `<td>${v}</td>`).join('')}</tr>`).join('');
  const others = RANKS.defs.filter(x => x.list.length).map(x => [rkPath(x.s), x.short]).concat([[rkPath('law-firm-groups'), 'Biggest law firm groups'], [rkPath('largest-law-firms-by-region'), 'Largest firm in each region']]);
  const body = `<main class="hp bpg">${dhead({kicker:'Rankings', h1:d.h, lede:d.lede, stats:[[gb(d.list.length), 'Firms ranked'], [gb(Math.min(RK_N, d.list.length)), 'Shown here']]})}
<div class="wrap"><div class="tfull"><section class="card" id="ranking"><header><h2 style="font-size:16px">${esc(d.short)}: top ${gb(Math.min(RK_N, d.list.length))}</h2><a class="chip rdl" href="${L(`rankings/${d.s}.csv`)}" download>Download CSV</a></header><div class="tblw"><table class="tbl lawt rkt"><thead><tr><th scope="col">#</th><th scope="col">Firm</th><th scope="col">Town</th><th scope="col">Region</th>${d.cols.map(c => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></section>
<section class="card" id="method"><header><h2 style="font-size:16px">How this ranking works</h2></header><div class="about" style="padding:0 16px 16px"><p>${d.how}</p><p>Rankings are calculated by ${NAME} from public records and rebuilt every night. They measure size and facts, not quality: no firm pays to appear or to be left out. <a href="${L('about/')}">About our data →</a></p></div></section></div></div></main>`;
  const side = ['Rankings', sideList(L, p, 'Rankings', [['rankings/', 'All rankings'], ...others])];
  const ld = [{'@context':'https://schema.org', '@type':'ItemList', name:d.h, numberOfItems:top.length, itemListOrder:'https://schema.org/ItemListOrderDescending', itemListElement:top.filter(hasPage).slice(0, 100).map(f => ({'@type':'ListItem', position:top.indexOf(f) + 1, url:SITE + '/' + firmPath(f), name:f.nm}))}];
  return page({dash:true, side, p, depth, title:`${d.h} (${new Date(ISO).getFullYear()})`, desc:`${d.lede} Top ${Math.min(RK_N, d.list.length)}, updated ${longD(ISO)}. Free CSV.`.slice(0, 158), active:'rankings', body, ld, crumbs:[['Rankings', 'rankings/'], [d.short]]});
}
const rankingCsv = d => [['Rank', 'Firm', 'Company number', 'Town', 'Region', ...d.cols], ...d.list.slice(0, RK_N).map((f, i) => [i + 1, f.nm, f.n, f.town || '', f.region || '', ...d.vals(f).map(v => String(v).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&'))])].map(r => r.map(v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v).join(',')).join('\n') + '\n';
function groupsRankPage() {
  const depth = 2, L = linker(depth), p = rkPath('law-firm-groups'), G = RANKS.groups.slice(0, RK_N);
  const rows = G.map((g, i) => { const x = g.reg && (BYN[g.reg.padStart(8, '0')] || BYN[g.reg]); const nm = x && firmHref(x, L) ? `<a class="bn" href="${firmHref(x, L)}">${esc(g.name)}</a>` : g.reg ? `<a class="bn" href="${chUrl(g.reg.padStart(8, '0'))}" rel="nofollow noopener">${esc(g.name)}</a>` : `<span class="bn">${esc(g.name)}</span>`; const fs = [...g.firms].sort((a, z) => rank(z) - rank(a)); return `<tr><td class="rkn">${i + 1}</td><td>${nm}</td><td>${gb(g.firms.size)}</td><td>${fs.slice(0, 4).map(f => fname(f, L, 'lk')).join(', ')}${fs.length > 4 ? ` and ${fs.length - 4} more` : ''}</td></tr>`; }).join('');
  const body = `<main class="hp bpg">${dhead({kicker:'Rankings', h1:'Biggest UK law firm groups', lede:'Companies named as a controlling owner of two or more UK law firms, ranked by how many they own.', stats:[[gb(RANKS.groups.length), 'Groups'], [gb(RANKS.groups.reduce((s, g) => s + g.firms.size, 0)), 'Firms they own']]})}
<div class="wrap"><div class="tfull"><section class="card" id="ranking"><header><h2 style="font-size:16px">Law firm groups</h2></header><div class="tblw"><table class="tbl lawt rkt"><thead><tr><th scope="col">#</th><th scope="col">Owner</th><th scope="col">Law firms</th><th scope="col">Including</th></tr></thead><tbody>${rows}</tbody></table></div></section>
<section class="card"><header><h2 style="font-size:16px">How this ranking works</h2></header><div class="about" style="padding:0 16px 16px"><p>From the register of people with significant control at Companies House: each company listed as a current controlling owner, counted once per law firm it controls. Firms owned through a chain of companies count under the company named on their own register entry. <a href="${L('consolidation/')}">Who’s buying law firms →</a></p></div></section></div></div></main>`;
  const side = ['Rankings', sideList(L, p, 'Rankings', [['rankings/', 'All rankings'], ...RANKS.defs.filter(x => x.list.length).map(x => [rkPath(x.s), x.short]), [p, 'Biggest law firm groups'], [rkPath('largest-law-firms-by-region'), 'Largest firm in each region']])];
  return page({dash:true, side, p, depth, title:'Biggest UK law firm groups and consolidators', desc:`Companies that own the most UK law firms, from the Companies House register of people with significant control. ${gb(RANKS.groups.length)} groups own two or more firms.`, active:'rankings', body, crumbs:[['Rankings', 'rankings/'], ['Law firm groups']]});
}
function regionLeadersPage() {
  const depth = 2, L = linker(depth), p = rkPath('largest-law-firms-by-region');
  const cards = REG_ON.map(r => { const l = RANKED.filter(f => f.region === r && f.emp != null).sort((a, z) => z.emp - a.emp).slice(0, 10); if (!l.length) return ''; return `<section class="card" id="${slugify(r)}"><header><h2 style="font-size:16px"><a href="${L(regPath(r))}">${esc(r)}</a></h2><span class="mute" style="font-size:13px">By employees</span></header><div class="tblw"><table class="tbl lawt rkt"><thead><tr><th scope="col">#</th><th scope="col">Firm</th><th scope="col">Town</th><th scope="col">Employees</th></tr></thead><tbody>${l.map((f, i) => `<tr><td class="rkn">${i + 1}</td><td>${fname(f, L, 'bn')}</td><td>${esc(f.town || '')}</td><td>${gb(f.emp)}</td></tr>`).join('')}</tbody></table></div></section>`; }).join('');
  const body = `<main class="hp bpg">${dhead({kicker:'Rankings', h1:'Largest law firms in each UK region', lede:'The ten biggest law firms by employees in each region, from their latest filed accounts.'})}<div class="wrap"><div class="tfull">${cards}</div></div></main>`;
  const side = ['Regions', sideList(L, p, 'Regions', [['rankings/', 'All rankings'], ...REG_ON.map(r => [p + '#' + slugify(r), r])])];
  return page({dash:true, side, p, depth, title:'Largest law firms in each UK region by employees', desc:'The ten biggest law firms in every UK region, ranked by average employees in their latest filed accounts at Companies House.', active:'rankings', body, crumbs:[['Rankings', 'rankings/'], ['By region']]});
}

// ---------- who's buying law firms ----------
// From the register of people with significant control: each time a company becomes a controlling owner of a law
// firm that already existed (more than 60 days after it was set up, and after the register began in mid-2016).
function ownershipPage() {
  const depth = 1, L = linker(depth), p = 'consolidation/', days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
  const okey = o => o.reg ? 'r' + o.reg.replace(/^0+/, '') : 'n' + o.name.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const ownerLink = (name, reg) => { const x = reg && (BYN[reg.padStart(8, '0')] || BYN[reg]); return x && firmHref(x, L) ? `<a href="${firmHref(x, L)}">${esc(name)}</a>` : reg ? `<a href="${chUrl(reg.padStart(8, '0'))}" rel="nofollow noopener">${esc(name)}</a>` : esc(name); };
  const ev = [];
  for (const f of LIVE) for (const o of [...f.own, ...f.exOwn]) if (o.kind === 'corporate-entity' && o.since && o.since > '2016-06-30' && o.since <= ISO && f.inc && days(f.inc, o.since) > 60) ev.push({f, o, d:o.since, key:okey(o)});
  ev.sort((a, z) => z.d.localeCompare(a.d) || a.f.nm.localeCompare(z.f.nm));
  const back = n => new Date(Date.parse(ISO) - n * 864e5).toISOString().slice(0, 10);
  const c12 = back(365), c24 = back(730);
  const n12 = new Set(ev.filter(e => e.d > c12).map(e => e.f)).size, p12 = new Set(ev.filter(e => e.d > c24 && e.d <= c12).map(e => e.f)).size;
  // groups: companies that control two or more law firms now
  const owners = {};
  for (const f of LIVE) for (const o of f.own) if (o.kind === 'corporate-entity') { const g = owners[okey(o)] ||= {name:ownerName(o), reg:o.reg, firms:new Map()}; if (!g.firms.has(f)) g.firms.set(f, o.since || ''); }
  const groups = Object.values(owners).filter(g => g.firms.size >= 2).sort((a, z) => z.firms.size - a.firms.size || a.name.localeCompare(z.name));
  const corpOwned = LIVE.filter(f => f.own.some(o => o.kind === 'corporate-entity'));
  const inGroups = new Set(groups.flatMap(g => [...g.firms.keys()])).size;
  // by year
  const Y2 = +ISO.slice(0, 4), years = [];
  for (let y = 2017; y <= Y2; y++) { const l = ev.filter(e => +e.d.slice(0, 4) === y); years.push([y, new Set(l.map(e => e.f)).size, new Set(l.map(e => e.key)).size]); }
  const top = Math.max(...years.map(y => y[1]), 1), yMax = Math.ceil(top / 30) * 30;
  const chart = `<figure class="yc"><div class="ycp" role="img" aria-label="Law firms gaining a company owner by year: ${years.map(([y, n]) => y + ' ' + n).join(', ')}"><div class="ygr">${[yMax, yMax * 2 / 3, yMax / 3, 0].map(t => `<span>${gb(Math.round(t))}</span>`).join('')}</div><div class="ycols">${years.map(([y, n, b], i) => `<div class="ycol${i === years.length - 1 ? ' now' : ''}" tabindex="0" data-tip="<b>${gb(n)}</b> firms gained a company owner in ${y}${i === years.length - 1 ? ' (to date)' : ''}, ${gb(b)} ${b === 1 ? 'owner' : 'owners'}"><i style="height:${(n / yMax * 100).toFixed(1)}%">${i >= years.length - 2 ? `<em>${gb(n)}</em>` : ''}</i><span>’${String(y).slice(2)}</span></div>`).join('')}</div></div></figure>`;
  // most active owners over the last three years
  const since3 = `${Y2 - 2}-01-01`, act = {};
  for (const e of ev) if (e.d >= since3) { const a = act[e.key] ||= {name:ownerName(e.o), reg:e.o.reg, firms:new Set()}; a.firms.add(e.f); }
  const active = Object.values(act).filter(a => a.firms.size >= 2).sort((a, z) => z.firms.size - a.firms.size || a.name.localeCompare(z.name)).slice(0, 8);
  const regs = REG_ON.map(r => { const l = LIVE.filter(f => f.region === r); return [r, pctOf(l.filter(f => f.own.some(o => o.kind === 'corporate-entity')).length, l.length), L(regPath(r))]; }).sort((a, z) => z[1] - a[1]);
  const recent = ev.slice(0, 40);
  const ppl = LIVE.filter(f => f.own.length && f.own.every(o => o.kind === 'individual')).length, stm = LIVE.filter(f => !f.own.length && f.stmt).length;
  const mix = [['Only people', ppl], ['A company', corpOwned.length], ['Statement filed', stm], ['None on record', LIVE.length - ppl - corpOwned.length - stm]].map(([l, n]) => [`${l} \u00B7 ${pctOf(n, LIVE.length)}%`, n, null, gb(n)]);
  const cards = [
    ins('regions', 'Regions', 'Company-owned firms by region', 'Share of each region’s law firms with a company among their controlling owners.', barRows(regs, {unit:'%', max:Math.max(...regs.map(r => r[1]), 1)}), 'By the region of each firm’s registered office.'),
    ins('mix', 'Owners', 'Who owns UK law firms', `${pctOf(corpOwned.length, LIVE.length)}% of law firms have a company among their controlling owners; ${gb(inGroups)} sit in a group of two or more firms.`, barRows(mix, {max:LIVE.length}), 'From the register of people with significant control, for all firms on the register.'),
    ins('groups', 'Groups', `Every law firm group: ${gb(groups.length)} companies`, `Companies named as a controlling owner of two or more law firms on the register today. Together they control ${gb(inGroups)} firms.`, `<div class="tblw"><table class="tbl lawt"><thead><tr><th scope="col">Company owner</th><th scope="col">Law firms</th><th scope="col">Where</th><th scope="col">Latest added</th></tr></thead><tbody>${groups.map(g => { const fl = [...g.firms.keys()].sort((a, z) => (g.firms.get(z) || '').localeCompare(g.firms.get(a) || '')), where = Object.entries(fl.reduce((m, f) => (m[f.region || f.nation] = (m[f.region || f.nation] || 0) + 1, m), {})).sort((a, z) => z[1] - a[1]).map(x => x[0]).filter(Boolean), last = fl.map(f => g.firms.get(f)).filter(Boolean).sort().pop();
      return `<tr><td>${ownerLink(g.name, g.reg)}</td><td><details class="gfl"><summary>${gb(g.firms.size)} firms</summary><ul>${fl.map(f => `<li>${fname(f, L)}</li>`).join('')}</ul></details></td><td>${esc(where.slice(0, 2).join(', '))}${where.length > 2 ? ` +${where.length - 2}` : ''}</td><td>${last ? esc(longD(last)) : '—'}</td></tr>`; }).join('')}</tbody></table></div>`, 'Owners are matched by company number where the register gives one, otherwise by name.'),
  ].filter(Boolean);
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'Consolidation', h1:'Who’s buying UK law firms', lede:`Every time a company becomes a controlling owner of a UK law firm on the Companies House register: who’s buying, how many firms each group owns, where and how fast. Facts from the register, updated nightly.`})}
<div class="wrap ins-w">
<i id="ci" hidden></i><section class="card pi-static" id="cideals0"><header><h2 style="font-size:16px">Latest deals</h2></header><div class="tblw"><table class="tbl lawt ctbl"><thead><tr><th scope="col">Date</th><th scope="col">Law firm</th><th scope="col">New company owner</th><th scope="col">Where</th></tr></thead><tbody>${recent.map(e => `<tr><td>${esc(longD(e.d))}</td><td>${fname(e.f, L, 'bn')}</td><td>${ownerLink(ownerName(e.o), e.o.reg)}</td><td>${esc(e.f.town || e.f.region || '')}</td></tr>`).join('')}</tbody></table></div></section>
<h2 class="dsec">Ownership today</h2>
<div class="insg">${cards.join('')}</div>
<p class="mute">A company becoming a controlling owner usually means a sale, but it can also be a restructure, such as the same owners putting a firm under a new holding company. The register doesn’t say which. Firms set up by a company from day one are not counted as deals.</p>
<div class="tip" id="tip" role="status" hidden></div></div></main>`;
  const sizeOf = f => f.emp == null ? -1 : f.emp <= 1 ? 0 : f.emp <= 9 ? 1 : f.emp <= 49 ? 2 : 3;
  const ageAt = (f, d) => { const y = (Date.parse(d) - Date.parse(f.inc)) / (365.25 * 864e5); return y < 3 ? 0 : y < 10 ? 1 : y < 25 ? 2 : 3; };
  const FI = new Map(), OI = new Map(), cF = [], cO = [];
  const dealRows = ev.map(e => { if (!FI.has(e.f)) { FI.set(e.f, cF.length); cF.push([e.f.nm, firmHref(e.f, L) || '', e.f.town || '', e.f.region ? REGIONS.indexOf(e.f.region) : -1, sizeOf(e.f), isLLP(e.f) ? 1 : 0]); }
    if (!OI.has(e.key)) { const x = e.o.reg && (BYN[e.o.reg.padStart(8, '0')] || BYN[e.o.reg]); OI.set(e.key, cO.length); cO.push([ownerName(e.o), x && firmHref(x, L) ? firmHref(x, L) : e.o.reg ? chUrl(e.o.reg.padStart(8, '0')) : '', e.key]); }
    return [e.d, FI.get(e.f), OI.get(e.key), ageAt(e.f, e.d)]; });
  const CI = {deals:dealRows, firms:cF, owners:cO, regions:REGIONS, regionFirms:REGIONS.map(r => (REGF[r] || []).length), end:ISO, start:'2016-07-01', corpNow:corpOwned.length, corpPct:pctOf(corpOwned.length, LIVE.length)};
  const bset = Object.values(ev.reduce((m, e) => { (m[e.key] = m[e.key] || {k:e.key, n:new Set(), nm:ownerName(e.o)}).n.add(e.f); return m; }, {})).filter(x => x.n.size >= 2).sort((a, z) => z.n.size - a.n.size || a.nm.localeCompare(z.nm));
  const ck = (g, v, l) => `<label class="xo"><input type="checkbox" data-g="${g}" value="${v}"><span>${esc(l)}</span></label>`;
  const cform = `<div class="xf xfs cfm pif trf" id="cif"><div class="prs" role="group" aria-label="Quick ranges">${[[90, '90 days'], [365, '12 months'], [1095, '3 years'], [1825, '5 years'], [0, 'All']].map(([d, l]) => `<button type="button" data-pr="${d}"${d === 365 ? ' aria-pressed="true"' : ''}>${l}</button>`).join('')}</div>
<div class="xr2"><label class="xl">From<input type="date" id="cifrom" min="2016-07-01" max="${ISO}"></label><label class="xl">To<input type="date" id="cito" min="2016-07-01" max="${ISO}"></label></div>
<label class="xl">Buyer<select id="cibuy"><option value="">Any buyer</option>${bset.map(x => `<option value="${OI.get(x.k)}">${esc(x.nm)} (${gb(x.n.size)})</option>`).join('')}</select></label>
<label class="xo"><input type="checkbox" id="cirep"><span>Repeat buyers only (2+ firms in range)</span></label>
<label class="xl">Region<select id="cirg"><option value="">All of the UK</option>${REG_ON.map(r => `<option value="${REGIONS.indexOf(r)}">${esc(r)}</option>`).join('')}</select></label>
<label class="xl">Town<input id="citown" type="search" list="citl" placeholder="Any town" autocomplete="off"><datalist id="citl">${[...new Set(cF.map(f => f[2]).filter(Boolean))].sort().map(t => `<option value="${esc(t)}">`).join('')}</datalist></label>
<div class="xg"><span class="xgh">Size of firm bought</span>${['1 person', '2 to 9', '10 to 49', '50 or more'].map((l, i) => ck('size', i, l)).join('')}</div>
<div class="xg"><span class="xgh">Age when bought</span>${['Under 3 years', '3 to 9 years', '10 to 24 years', '25 years or more'].map((l, i) => ck('age', i, l)).join('')}</div>
<div class="xg"><span class="xgh">Structure</span>${ck('str', 0, 'Company')}${ck('str', 1, 'LLP')}</div>
<div class="xfoot"><button type="button" class="gbtn" id="cireset2">Clear</button><button type="button" class="xapply" id="ciapply">Show results</button></div></div>`;
  const side = ['Filters', acc('filter', 'Filter the deals', cform).replace('<details class="sacc">', '<details class="sacc" open>') + sideList(L, p, 'On this page', [['#ci', 'Deals and buyers'], ...cards.map(c => { const m = c.match(/id="([a-z-]+)"[\s\S]*?<h2>([\s\S]*?)<\/h2>/); return ['#' + m[1], m[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/: \d[\d,]* companies$/, '')]; })])];
  return page({dash:true, side, p, depth, title:'Who’s buying UK law firms: law firm consolidation tracker', desc:`${gb(n12)} UK law firms gained a company owner in the last 12 months. Every law firm group, the most active buyers and the latest deals, from the Companies House register.`, active:'rankings', body, crumbs:[['Consolidation']],
    scripts:`<script src="${L('assets/home.js')}"></script><script>window.CI=${JSON.stringify(CI).replace(/</g, '\\u003c')}</script><script src="${L('assets/cint.js')}"></script>`});
}

// ---------- secured borrowing ----------
// ---------- talent: headcount from filed accounts, plus the SRA's workforce figures ----------
function talentPage() {
  const depth = 1, L = linker(depth), p = 'talent/';
  const AK = AREA_ON.filter(k => AREA_FIRMS[k].length >= 20), aix = new Map(AK.map((k, i) => [k, i]));
  const sizeOf = e => e <= 1 ? 0 : e <= 9 ? 1 : e <= 49 ? 2 : e <= 249 ? 3 : 4, ageOf = f => f.yrs == null ? -1 : f.yrs < 3 ? 0 : f.yrs < 10 ? 1 : f.yrs < 25 ? 2 : 3;
  const careerBits = f => { const c = f.web && f.web.car; if (!c) return f.web && f.web.careers ? 'c' : ''; return 'c' + (c.tc ? 't' : '') + (c.qwe || c.sqe ? 'q' : '') + (c.appr ? 'a' : '') + (c.para ? 'p' : '') + (c.open ? 'o' : '') + (c.vac ? 'v' : ''); };
  const firms = LIVE.map(f => { const s = f.fin.filter(x => x.emp != null && x.d).map(x => [x.d, x.emp]); return s.length ? [f, s] : null; }).filter(Boolean);
  const TI = {regions:REGIONS, areas:AK.map(k => AREA[k]), firms:firms.map(([f, s]) => [f.nm, firmHref(f, L) || '', f.town || '', f.region ? REGIONS.indexOf(f.region) : -1, sizeOf(s[Math.max(0, s.length - 2)][1]), ageOf(f), isLLP(f) ? 1 : 0, (f.web && f.web.areas || []).filter(k => aix.has(k)).map(k => aix.get(k)), s, careerBits(f)])};
  const sl = SRA && SRA.sol[SRA.sol.length - 1], s0 = SRA && sl ? SRA.ago(SRA.sol, sl.m) : null;
  TI.sra = {prac:sl ? sl.prac : 0, chg:sl && s0 ? (sl.prac / s0.prac - 1) * 100 : null};
  // static fallback for search engines: the 25 firms that added the most people in their latest year
  const lastPair = s => { for (let i = s.length - 1; i > 0; i--) { const m = (Date.parse(s[i][0]) - Date.parse(s[i - 1][0])) / (30.44 * 864e5); if (m >= 9 && m <= 15) return [s[i - 1][1], s[i][1], s[i][0]]; } return null; };
  const grow = firms.map(([f, s]) => [f, lastPair(s)]).filter(x => x[1] && x[1][0] >= 3 && x[1][1] < x[1][0] * 2.5 && x[1][0] < x[1][1] * 2.5).sort((a, z) => (z[1][1] - z[1][0]) - (a[1][1] - a[1][0])).slice(0, 25);
  // SRA: qualification routes and solicitor numbers
  const adm = SRA && SRA.adm ? SRA.adm : null, nice = h => h.replace(/^Legal Practice Course.*/, 'LPC and training contract').replace(/^Chartered Legal Executives.*/, 'CILEX and other routes').replace(/^Qualified Lawyers Transfer.*/, 'Qualified lawyers transfer');
  const admCard = adm && adm[0] ? ins('routes', 'Qualification', 'How new solicitors qualify', `${esc(adm[0].label)}: ${gb(adm[0].total)} people were admitted as solicitors.${adm[1] ? ` A year earlier it was ${gb(adm[1].total)}.` : ''}`, barRows(adm[0].vals.filter(([, v]) => v).map(([h, v]) => [nice(h), v, null, `${pctOf(v, adm[0].total)}%`]).reduce((m, r) => { const x = m.find(y => y[0] === r[0]); if (x) { x[1] += r[1]; x[3] = `${pctOf(x[1], adm[0].total)}%`; } else m.push(r); return m; }, []).sort((a, z) => z[1] - a[1])), adm[1] ? `${esc(adm[1].label)}: ${adm[1].vals.filter(([, v]) => v).sort((a, z) => z[1] - a[1]).slice(0, 2).map(([h, v]) => `${nice(h)} ${pctOf(v, adm[1].total)}%`).join(', ')}. Source: <a href="${esc(SRA.url('admission'))}" rel="noopener">SRA</a>.` : '') : '';
  const yrsS = SRA ? [...new Set(SRA.sol.map(x => x.m.slice(0, 4)))].map(y => { const l = SRA.sol.filter(x => x.m.startsWith(y)); return [y, l[l.length - 1].prac]; }).slice(-8) : [];
  const solCard = yrsS.length >= 3 ? ins('solicitors', 'Solicitors', 'Practising solicitors in England and Wales', `${gb(sl.prac)} in ${esc(monYr(sl.m + '-15'))}${s0 ? `, ${sl.prac >= s0.prac ? 'up' : 'down'} ${gb(Math.abs(sl.prac - s0.prac))} on a year earlier` : ''}.`, colChart('Practising solicitors, latest month of each year', yrsS.map(([y, v]) => [y, v, `<b>${gb(v)}</b> practising solicitors, ${y}`]), {every:1}), `Source: <a href="${esc(SRA.url('solicitors'))}" rel="noopener">SRA population of solicitors</a>.`) : '';
  // careers: what firms' own careers pages mention (all firms with a website, not only those with headcounts)
  const W = LIVE.filter(f => f.web), withC = W.filter(f => f.web.careers), C = k => W.filter(f => f.web.car && f.web.car[k]).length;
  const carCard = withC.length >= 20 ? ins('careers', 'Careers', 'What firms offer on their careers pages', `${gb(withC.length)} of the ${gb(W.length)} firm websites we\u2019ve confirmed have a careers or vacancies page. Here\u2019s what those pages mention.`, barRows([['Current vacancies', C('open')], ['Paralegal roles', C('para')], ['Training contracts', C('tc')], ['Apprenticeships', C('appr')], ['SQE or qualifying work experience', W.filter(f => f.web.car && (f.web.car.qwe || f.web.car.sqe)).length], ['Work experience or vacation schemes', C('vac')]].map(([l, v]) => [l, v, null, gb(v)])), `Read from each firm\u2019s own careers page; a firm may offer more than its page says. ${gb(C('none'))} pages say there are no current vacancies.`) : '';
  // official pay: ONS ASHE, full-time gross annual pay
  const AY = ASHE ? Object.keys(ASHE.years).sort() : [], AL = AY[AY.length - 1], A0 = AY[0];
  const ukRow = (y, re) => y && (ASHE.years[y].rows.find(r => r.region === 'United Kingdom' && re.test(r.occ)) || null);
  const OCC = [['Solicitors and lawyers', /^solicitors/i], ['Barristers and judges', /^barristers/i], ['Legal professionals n.e.c.', /n\.e\.c/i], ['Legal associate professionals', /^legal associate/i], ['Legal secretaries', /^legal secretar/i]];
  const payRows = AL ? OCC.map(([l, re]) => { const r = ukRow(AL, re), r0 = A0 !== AL ? ukRow(A0, re) : null; return r && r.med ? [l, Math.round(r.med), null, `\u00A3${gb(Math.round(r.med))}`] : null; }).filter(Boolean) : [];
  const payCard = payRows.length ? ins('pay', 'Pay', 'What legal jobs pay', `Median gross annual pay for full-time employees in ${AL}${ASHE.years[AL].edition === 'provisional' ? ' (provisional)' : ''}, from the Office for National Statistics.${(() => { const a = ukRow(AL, /^solicitors/i), b = A0 !== AL ? ukRow(A0, /^solicitors/i) : null; return a && b && a.med && b.med ? ` Solicitors\u2019 median pay is ${a.med >= b.med ? 'up' : 'down'} <b>${Math.abs(Math.round((a.med / b.med - 1) * 100))}%</b> since ${A0}.` : ''; })()}`, barRows(payRows), `Employees only, so partners and sole practitioners are not included. Source: <a href="${esc(ASHE.url)}" rel="noopener">ONS Annual Survey of Hours and Earnings, Tables 14 and 15</a>.`) : '';
  const regPay = AL ? ASHE.years[AL].rows.filter(r => r.region !== 'United Kingdom' && /^solicitors/i.test(r.occ) && r.med).map(r => [r.region === 'East' ? 'East of England' : r.region === 'Yorkshire and The Humber' ? 'Yorkshire and the Humber' : r.region, Math.round(r.med), null, '\u00A3' + gb(Math.round(r.med))]).sort((a, z) => z[1] - a[1]) : [];
  const regCard = regPay.length >= 3 ? ins('payreg', 'Pay', 'Solicitors\u2019 pay by region', `Median full-time pay for solicitors and lawyers, ${AL}. Highest: <b>${esc(regPay[0][0])}</b> (\u00A3${gb(regPay[0][1])}).`, barRows(regPay), 'Regions where the ONS sample is too small for a reliable median are left out.') : '';
  const ck = (g, v, l) => `<label class="xo"><input type="checkbox" data-g="${g}" value="${v}"><span>${esc(l)}</span></label>`;
  const tform = `<div class="xf xfs cfm pif" id="tif">
<label class="xl">Region<select id="tirg"><option value="">All of the UK</option>${REG_ON.map(r => `<option value="${REGIONS.indexOf(r)}">${esc(r)}</option>`).join('')}</select></label>
<label class="xl">Town<input id="titown" type="search" list="titl" placeholder="Any town" autocomplete="off"><datalist id="titl">${[...new Set(firms.map(([f]) => f.town).filter(Boolean))].sort().map(t => `<option value="${esc(t)}">`).join('')}</datalist></label>
<label class="xl">Practice area<select id="tiarea"><option value="">Any practice area</option>${AK.map((k, i) => `<option value="${i}">${esc(AREA[k])}</option>`).join('')}</select></label>
<div class="xg"><span class="xgh">Firm size (people)</span>${['1 person', '2 to 9', '10 to 49', '50 to 249', '250 or more'].map((l, i) => ck('size', i, l)).join('')}</div>
<div class="xg"><span class="xgh">Firm age</span>${['Under 3 years', '3 to 9 years', '10 to 24 years', '25 years or more'].map((l, i) => ck('age', i, l)).join('')}</div>
<div class="xg"><span class="xgh">Structure</span>${ck('str', 0, 'Company')}${ck('str', 1, 'LLP')}</div>
<div class="xg"><span class="xgh">Careers page mentions</span>${ck('car', 'o', 'Current vacancies')}${ck('car', 't', 'Training contracts')}${ck('car', 'q', 'SQE or qualifying work experience')}${ck('car', 'a', 'Apprenticeships')}${ck('car', 'p', 'Paralegal roles')}</div>
<label class="xl">Firm table<select id="tisort"><option value="abs">Most people added</option><option value="pct">Fastest growth (10+ people)</option><option value="drop">Biggest falls</option></select></label>
<div class="xfoot"><button type="button" class="gbtn" id="tireset2">Clear</button><button type="button" class="xapply" id="tiapply">Show results</button></div></div>`;
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'Talent', h1:'The UK legal workforce', lede:`Who\u2019s hiring and where: headcount from the accounts ${gb(firms.length)} law firms file at Companies House, with the SRA\u2019s figures for practising solicitors and how new solicitors qualify. Filter by region, town, practice area and firm size.`})}
<div class="wrap ins-w">
<i id="ti" hidden></i><section class="card pi-static" id="tihire0"><header><h2 style="font-size:16px">Who\u2019s hiring</h2></header><div class="tblw"><table class="tbl lawt ctbl"><thead><tr><th scope="col">Firm</th><th scope="col">Where</th><th scope="col">Year before</th><th scope="col">Latest</th><th scope="col">Change</th></tr></thead><tbody>${grow.map(([f, x]) => `<tr><td>${fname(f, L, 'bn')}</td><td>${esc(f.town || f.region || '')}</td><td>${gb(x[0])}</td><td>${gb(x[1])}</td><td>+${gb(x[1] - x[0])}</td></tr>`).join('')}</tbody></table></div></section>
<h2 class="dsec">Pay, careers and qualification</h2>
<div class="insg">${payCard}${regCard}${carCard}${solCard}${admCard}</div>
<p class="mute">Headcount is the average number of employees each firm states in its filed accounts: everyone employed, not only lawyers. Small companies filing micro-entity accounts often don\u2019t state a headcount, and partners in an LLP are usually not employees. </p>
<div class="tip" id="tip" role="status" hidden></div></div></main>`;
  const side = ['Filters', acc('filter', 'Filter the workforce', tform).replace('<details class="sacc">', '<details class="sacc" open>') + sideList(L, p, 'On this page', [['#ti', 'Headcount and hiring'], ['#pay', 'What legal jobs pay'], ['#careers', 'Careers pages'], ['#solicitors', 'Practising solicitors'], ['#routes', 'How solicitors qualify']])];
  const ld = [{'@context':'https://schema.org', '@type':'Dataset', license:'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/', creator:{'@id':ORG_ID}, '@id':SITE + '/talent/#dataset', name:'UK law firm headcount', description:`Average employees from the filed accounts of ${firms.length} UK law firms, year on year.`}];
  return page({dash:true, side, p, depth, title:'UK legal workforce: which law firms are hiring, and what legal jobs pay', desc:`Headcount trends for ${gb(firms.length)} UK law firms from their filed accounts: who\u2019s hiring, growth by region, practice area and firm size, and how new solicitors qualify (SQE vs LPC).`, active:'rankings', body, ld, crumbs:[['Talent']],
    scripts:`<script src="${L('assets/home.js')}"></script><script>window.TI=${JSON.stringify(TI).replace(/</g, '\\u003c')}</script>${MODE === 'preview' ? `<script>${fs.readFileSync('src/tint.js', 'utf8')}</script>` : `<script src="${L('assets/tint.js')}"></script>`}`});
}
function borrowingPage() {
  const depth = 1, L = linker(depth), p = 'borrowing/';
  const withC = LIVE.filter(f => f.charges > 0), det = LIVE.filter(f => f.chg.length), all = det.flatMap(f => f.chg.map(c => ({...c, f})));
  const share = l => pctOf(l.filter(f => f.charges > 0).length, l.length);
  const byRows = groups => groups.filter(([, l]) => l.length >= 20).map(([lab, l, href]) => [lab, share(l), href, `${share(l)}%`]);
  const regs = byRows(REG_ON.map(r => [r, LIVE.filter(f => f.region === r), L(regPath(r))])).sort((a, z) => z[1] - a[1]);
  const size = byRows([['Micro-entities', LIVE.filter(f => f.accR <= 1 && f.acc.last)], ['Small companies', LIVE.filter(f => f.accR === 2 || f.accR === 3)], ['Medium companies', LIVE.filter(f => f.accR === 4)], ['Large and groups', LIVE.filter(f => f.accR >= 5)]]);
  const age = byRows([['Under 3 years', LIVE.filter(f => f.yrs != null && f.yrs < 3)], ['3 to 9 years', LIVE.filter(f => f.yrs >= 3 && f.yrs < 10)], ['10 to 19 years', LIVE.filter(f => f.yrs >= 10 && f.yrs < 20)], ['20 years or more', LIVE.filter(f => f.yrs >= 20)]]);
  const form = byRows([['Limited companies', LIVE.filter(f => !isLLP(f))], ['LLPs', LIVE.filter(f => isLLP(f))]]);
  const pmax = r => Math.max(...r.map(x => x[1]), 1);
  const cards = [
    ins('regions', 'Regions', 'Borrowing by region', 'Share of each region\u2019s law firms with at least one outstanding charge.', barRows(regs, {unit:'%', max:pmax(regs)}), 'By the region of each firm\u2019s registered office.'),
    ins('size', 'Size', 'Borrowing by firm size', 'Share of firms with an outstanding charge, by the type of accounts they file.', barRows(size, {unit:'%', max:pmax(size)}), 'Accounts type is set by turnover, assets and staff.'),
    ins('age', 'Age', 'Borrowing by firm age', 'Share of firms with an outstanding charge, by years since incorporation.', barRows(age, {unit:'%', max:pmax(age)}), 'From incorporation dates on the register.'),
    ins('form', 'Form', 'Companies and LLPs', 'Share of each legal form with an outstanding charge.', barRows(form, {unit:'%', max:pmax(form)}), ''),
  ];
  if (det.length) {
    // lenders: firms with an outstanding charge held by each organisation
    const lend = {};
    for (const f of det) for (const c of f.chg) if (c.st !== 's') for (const h of c.h) if (h) { const g = lend[lenderKey(h)] ||= {names:{}, firms:new Set()}; g.names[h] = (g.names[h] || 0) + 1; g.firms.add(f); }
    const top = Object.values(lend).map(g => [Object.entries(g.names).sort((a, z) => z[1] - a[1])[0][0], g.firms.size]).sort((a, z) => z[1] - a[1] || a[0].localeCompare(z[0])).slice(0, 15);
    const open = all.filter(c => c.st !== 's'), kinds = Object.keys(CHK).map(k => [CHK[k][0], open.filter(c => c.k === k).length]).filter(x => x[1] / open.length >= 0.005).sort((a, z) => z[1] - a[1]);
    cards.unshift(
      ins('lenders', 'Lenders', 'Who lends to law firms', 'Organisations holding outstanding charges over the most law firms, by number of firms.', barRows(top.map(([n, v]) => [n, v, null, gb(v)])), 'Lenders who are private individuals aren\u2019t named or counted here. Spellings of the same lender are joined.'),
      ins('kinds', 'Kinds', 'What the charges are', `The ${gb(open.length)} outstanding charges we\u2019ve read, by kind.`, shareBar(kinds, open.length), 'From the particulars filed with each charge.'));
  }
  const hero = phero({dash:1, kicker:'Borrowing', h1:'How UK law firms borrow', lede:`Secured borrowing among ${gb(LIVE.length)} UK law firms, from the register of charges at Companies House: who borrows, ${det.length ? 'who lends, ' : ''}by region, size and age. A charge is normal business finance, not a warning sign.`});
  const top = det.length ? `<div class="csum"><span id="tline">Last 12 months \u00B7 All of the UK</span><button type="button" class="gbtn cchg" data-open="side" aria-controls="side">Change</button></div>
<dl class="kpis" id="tk"></dl>
<div class="insg">
<article class="ic" id="tchart"><header><h2 id="tct">New charges</h2></header><div class="viz" id="tcv"><p class="dload">Loading\u2026</p></div><p class="src" id="tcs"></p></article>
<article class="ic" id="buyers"><header><h2>Most active lenders</h2></header><p class="lead">Organisations taking new charges over the most law firms in this date range.</p><div class="viz" id="tbuy"></div><p class="src">Private individuals aren\u2019t named.</p></article>
</div>
<section class="card" id="tlist"><header><h2 style="font-size:16px">Charges in this range</h2><span class="mute" style="font-size:13px" id="tln"></span></header><div class="tblw"><table class="tbl lawt ctbl"><thead><tr><th scope="col">Date</th><th scope="col">Law firm</th><th scope="col">What happened</th><th scope="col">Where</th></tr></thead><tbody id="trows"></tbody></table></div><p class="cmore"><button type="button" id="tmore" hidden>Show more</button></p></section>
<h2 class="dsec">Borrowing today</h2>` : `<dl class="kpis"><div class="kpi"><dt>Firms with an outstanding charge</dt><dd>${gb(withC.length)}</dd><span class="ks">${pctOf(withC.length, LIVE.length)}% of all firms</span></div><div class="kpi"><dt>Outstanding charges</dt><dd>${gb(withC.reduce((s, f) => s + f.charges, 0))}</dd></div><div class="kpi"><dt>Firms with 2 or more</dt><dd>${gb(withC.filter(f => f.charges >= 2).length)}</dd></div><div class="kpi"><dt>Highest region</dt><dd>${regs[0][1]}%</dd><span class="ks">${esc(regs[0][0])}</span></div></dl>`;
  const body = `<main class="hp bpg">${hero}
<div class="wrap ins-w">
${top}
<div class="insg">${cards.join('')}</div>
<p class="mute">A charge is security a firm gives a lender: a bank for a loan or overdraft, an asset finance company, or a landlord for a rent deposit. Most businesses that borrow have one, so a charge doesn\u2019t by itself say anything about a firm\u2019s health. When the debt is repaid the charge is marked satisfied. Each firm\u2019s charges are on its page.</p>
<div class="tip" id="tip" role="status" hidden></div></div></main>`;
  const nav = [...(det.length ? [['#tchart', 'New charges over time'], ['#buyers', 'Most active lenders'], ['#tlist', 'Charges in this range']] : []), ...cards.map(c => { const m = c.match(/id="([a-z-]+)"[\s\S]*?<h2>([\s\S]*?)<\/h2>/); return ['#' + m[1], m[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&')]; })];
  const side = ['Filters', (det.length ? trendSide(365, ['g', 'q']) : '') + sideList(L, p, 'Borrowing', nav)];
  const desc = `${gb(withC.length)} UK law firms (${pctOf(withC.length, LIVE.length)}%) have secured borrowing registered at Companies House. ${det.length ? 'Who lends to law firms, ' : 'Borrowing '}by region, size and age.`;
  return page({dash:true, side, p, depth, title:'How UK law firms borrow: secured charges and lenders', desc, active:'rankings', body, crumbs:[['Borrowing']],
    scripts: det.length ? `<script>window.TR=${JSON.stringify({data:L('assets/trends.json'), types:{g:'New charges', q:'Charges satisfied'}, chart:'Charges', unit:'charges', one:'charge', who:'g', whoUnit:['firm', 'firms'], none:'No new charges in this range.', kpis:[['New charges', ['g']], ['Charges satisfied', ['q']], ['Different lenders', ['g'], 'buyers'], ['Firms with an outstanding charge', null, null, gb(withC.length), `${pctOf(withC.length, LIVE.length)}% of all firms`]]}).replace(/</g, '\\u003c')}</script><script src="${L('assets/trends.js')}"></script><script src="${L('assets/home.js')}"></script>` : `<script src="${L('assets/home.js')}"></script>`});
}

// ---------- published fees by region ----------
const PREG_MIN = 10;
const PREG_ALL = PSEC_ON.flatMap(sec => REG_ON.filter(r => pstat(PRICED.filter(f => f.region === r), sec.keys[0]).n >= PREG_MIN).map(r => [sec, r]));
const PREG_ON = new Set((MODE === 'prod' ? PREG_ALL : PREG_ALL.slice(0, 3)).map(([sec, r]) => sec.s + '|' + r));
const pregPath = (sec, r) => `pricing/${sec.s}/${slugify(r)}/`;
function pricingRegion(sec, r) {
  const depth = 3, L = linker(depth), p = pregPath(sec, r), k0 = sec.keys[0], hourly = !!sec.hourly, unit = hourly ? '/hr' : '';
  const inR = PRICED.filter(f => f.region === r), S = pstat(inR, k0), U = pstat(PRICED, k0);
  const keys = sec.keys.filter(k => pstat(inR, k).n >= MINR), cols = keys.slice(0, 4);
  const list = inR.filter(f => keys.some(k => pv(f, k) != null)).sort((a, z) => (pv(a, k0) ?? 1e9) - (pv(z, k0) ?? 1e9) || a.nm.localeCompare(z.nm));
  const diff = U.med ? Math.round((S.med - U.med) / U.med * 100) : 0;
  const towns = Object.entries(list.reduce((m, f) => (f.town && pv(f, k0) != null && (m[f.town] ||= []).push(f), m), {})).map(([t, l]) => [t, pstat(l, k0)]).filter(([, x]) => x.n >= MINR).sort((a, z) => z[1].n - a[1].n);
  const what = PK[k0][0].replace(/, per hour$/, '').toLowerCase();
  const lede = `${gb(list.length)} law firms in ${r} publish ${sec.short.toLowerCase()} fees on their own websites. The median of the ${gb(S.n)} that quote for ${what} is ${gbp(S.med)}${hourly ? ' an hour' : ''}, ${diff === 0 ? 'the same as' : `${Math.abs(diff)}% ${diff > 0 ? 'above' : 'below'}`} the UK median of ${gbp(U.med)}. Before VAT.`;
  const qa = [[`How much do solicitors in ${r} charge for ${what}?`, `Half of the ${gb(S.n)} firms in ${r} that publish a fee charge between ${gbp(S.lq)} and ${gbp(S.uq)}${hourly ? ' an hour' : ''}, before VAT; the median is ${gbp(S.med)}. Third-party costs such as searches and Land Registry fees are extra.`],
    [`Is ${r} more expensive than the rest of the UK?`, diff === 0 ? `No. The ${r} median matches the UK median of ${gbp(U.med)}.` : `The ${r} median of ${gbp(S.med)} is ${Math.abs(diff)}% ${diff > 0 ? 'above' : 'below'} the UK median of ${gbp(U.med)}, across firms that publish a fee.`]];
  const body = `<main class="hp bpg">${phero({dash:1, kicker:`Pricing · ${r}`, h1:`${esc(sec.h)} in ${esc(r)}`, lede:esc(lede), stats:[[gb(list.length), 'Firms publishing'], [gbp(S.med) + unit, 'Median'], [gbp(S.lq) + unit, 'Lower quarter'], [gbp(S.uq) + unit, 'Upper quarter']]})}
<div class="wrap ins-w"><div class="insg">
${ins('compare', 'Compare', `${esc(r)} against the UK`, '', `<div class="tblw"><table class="tbl lawt ptab"><thead><tr><th scope="col">Work</th><th scope="col">${esc(r)}</th><th scope="col">UK</th></tr></thead><tbody>${keys.map(k => { const a = pstat(inR, k), b = pstat(PRICED, k); return `<tr><td>${esc(PK[k][0].replace(/, per hour$/, ''))}</td><td>${gbp(a.med)}${unit} <span class="mute">(${gb(a.n)})</span></td><td>${gbp(b.med)}${unit} <span class="mute">(${gb(b.n)})</span></td></tr>`; }).join('')}</tbody></table></div>`, 'Medians before VAT; the number of firms publishing each fee in brackets.')}
${towns.length ? ins('towns', 'Towns', `By town in ${esc(r)}`, '', `<div class="tblw"><table class="tbl lawt ptab"><thead><tr><th scope="col">Town</th><th scope="col">Firms</th><th scope="col">Median</th></tr></thead><tbody>${towns.map(([t, x]) => `<tr><td>${TOWN_PAGED.has(t) ? `<a href="${L(townPath(t))}">${esc(t)}</a>` : esc(t)}</td><td>${gb(x.n)}</td><td>${gbp(x.med)}${unit}</td></tr>`).join('')}</tbody></table></div>`, `Towns where ${MINR} or more firms publish a fee for ${what}.`) : ''}
</div>
<section class="card" id="firms"><header><h2 style="font-size:16px">${esc(sec.h)} in ${esc(r)}: every firm</h2><span class="mute" style="font-size:13px">${plural(list.length, 'firm')} · lowest first · before VAT</span></header><div class="tblw"><table class="tbl lawt pfirms"><thead><tr><th scope="col">Firm</th><th scope="col">Town</th>${cols.map(k => `<th scope="col">${esc(PK[k][0].replace(/, per hour$/, '').replace(/^Probate: /, ''))}</th>`).join('')}</tr></thead><tbody>${list.map(f => `<tr><td>${fname(f, L, 'bn')}</td><td>${esc(f.town || '—')}</td>${cols.map(k => `<td>${pv(f, k) != null ? feeTxt(f.fee.p[k], k) : '<span class="na">—</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="note">${PRICE_NOTE}</p></section>
<section class="card" id="faq"><header><h2 style="font-size:16px">Quick answers</h2></header><div class="qa">${qa.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></section>
<div class="tip" id="tip" role="status" hidden></div></div></main>`;
  const faqLD = {'@context':'https://schema.org', '@type':'FAQPage', mainEntity:qa.map(([q, a]) => ({'@type':'Question', name:q, acceptedAnswer:{'@type':'Answer', text:a}}))};
  const ld = [{'@context':'https://schema.org', '@type':'Dataset', license:'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/', creator:{'@id':ORG_ID}, '@id':SITE + '/' + p + '#dataset', name:`${sec.h} published by law firms in ${r}`, description:`${sec.h} published by ${list.length} law firms in ${r} on their own websites, before VAT.`, url:SITE + '/' + p, isAccessibleForFree:true, inLanguage:'en-GB', dateModified:ISO}, faqLD];
  const side = ['Regions', sideList(L, p, 'Regions', [[pricePath(sec.s), 'All of the UK', gb(U.n)], ...PREG_ALL.filter(([x, y]) => x === sec && PREG_ON.has(x.s + '|' + y)).map(([x, y]) => [pregPath(x, y), y, gb(pstat(PRICED.filter(f => f.region === y), x.keys[0]).n)])]) + SIDE_PRICE(L, p)[1]];
  return page({dash:true, side, p, depth, title:`${sec.h} in ${r}: what ${gb(list.length)} law firms charge`, desc:`${sec.h} in ${r}: median ${gbp(S.med)}${hourly ? ' an hour' : ''} from ${gb(S.n)} law firms’ own websites, ${diff === 0 ? 'level with' : `${Math.abs(diff)}% ${diff > 0 ? 'above' : 'below'}`} the UK, by town and firm, before VAT.`.slice(0, 158), active:'pricing', body, ld, crumbs:[['Pricing', 'pricing/'], [sec.h, pricePath(sec.s)], [r]], scripts:`<script src="${L('assets/home.js')}"></script>`});
}

// ---------- practice areas by town ----------
// A firm is in a town if its registered office is there or its own website lists an office postcode there
// (postcode districts are matched to the town most firms registered in that district use). Areas are the
// services a firm's website names. Pages are made only where there are enough firms to be useful.
const PRAC_MIN = 10, PRAC_HUB_MIN = 30;
const DIST = (() => { const by = {}; for (const f of LIVE) { const d = (f.pc || '').split(' ')[0]; if (d && f.town) ((by[d] ||= {})[f.town] = (by[d][f.town] || 0) + 1); }
  return Object.fromEntries(Object.entries(by).map(([d, c]) => [d, Object.entries(c).sort((a, z) => z[1] - a[1])[0][0]])); })();
// a postcode that several firms' sites show is usually a shared address (a web agency, a court, a referral network), not an office
const PC_SEEN = {}; for (const f of LIVE) for (const pc of new Set((f.web && f.web.pcs) || [])) PC_SEEN[String(pc).toUpperCase()] = (PC_SEEN[String(pc).toUpperCase()] || 0) + 1;
for (const f of LIVE) { const t = new Set(f.town ? [f.town] : []), pcs = ((f.web && f.web.pcs) || []).map(x => String(x).toUpperCase());
  if (pcs.length <= 8) for (const pc of pcs) { if (PC_SEEN[pc] >= 3 && pc !== f.pc) continue; const x = DIST[pc.split(' ')[0]]; if (x) t.add(x); }
  f.otowns = t; }
const AREA_KEYS = Object.keys(AREA);
const areaSlug = k => slugify(AREA[k]);
const areaNoun = k => `${AREA[k]} solicitors`;
const AREA_FIRMS = Object.fromEntries(AREA_KEYS.map(k => [k, RANKED.filter(f => f.web && (f.web.areas || []).includes(k))]));
const AREA_ON = AREA_KEYS.filter(k => AREA_FIRMS[k].length >= PRAC_HUB_MIN).sort((a, z) => AREA_FIRMS[z].length - AREA_FIRMS[a].length);
const PRAC = {}; // area -> town -> firms
for (const k of AREA_ON) for (const f of AREA_FIRMS[k]) for (const t of f.otowns) ((PRAC[k] ||= {})[t] ||= []).push(f);
const PRAC_ALL = AREA_ON.flatMap(k => Object.entries(PRAC[k] || {}).filter(([t, l]) => l.length >= PRAC_MIN && l.filter(f => f.town === t).length >= 5).map(([t, l]) => [k, t, l])).sort((a, z) => z[2].length - a[2].length);
const PRAC_PREV = ['conveyancing|Manchester', 'immigration|Birmingham', 'family|Leeds', 'wills|Bristol'];
const PRAC_PAGED = new Set(MODE === 'prod' ? PRAC_ALL.map(([k, t]) => k + '|' + t) : PRAC_PREV.filter(x => PRAC_ALL.some(([k, t]) => k + '|' + t === x)));
const AREA_PAGED = new Set(MODE === 'prod' ? AREA_ON : [...PRAC_PAGED].map(x => x.split('|')[0]).slice(0, 3));
const pracPath = (k, t) => `solicitors/${areaSlug(k)}/${t ? townSlug(t) + '/' : ''}`;
const pracHref = (k, t, L) => t ? (PRAC_PAGED.has(k + '|' + t) ? L(pracPath(k, t)) : null) : AREA_PAGED.has(k) ? L(pracPath(k)) : null;
// published fees that go with an area
const AREA_FEES = {conveyancing:['conv.p', 'conv.s', 'conv.r'], wills:['wills.s', 'wills.m', 'lpa.s', 'prob.g'], employment:['settle', 'emptrib'], immigration:['immig'], crime:['motor']};
const AREA_PSEC = {conveyancing:'conveyancing', wills:'wills', employment:'employment', immigration:'immigration'};
const yrsMed = l => { const y = l.map(f => f.yrs).filter(x => x != null).sort((a, z) => a - z); return y.length ? y[y.length >> 1] : null; };
const SIDE_PRAC = (L, p, k) => ['Practice areas', sideList(L, p, 'Practice areas', [['solicitors/', 'All practice areas', null], ...AREA_ON.filter(x => AREA_PAGED.has(x)).map(x => [pracPath(x), AREA[x], gb(AREA_FIRMS[x].length)])])
  + (k ? sideList(L, p, 'Towns', Object.entries(PRAC[k] || {}).filter(([t]) => PRAC_PAGED.has(k + '|' + t)).sort((a, z) => z[1].length - a[1].length).map(([t, l]) => [pracPath(k, t), t, gb(l.length)])) : '')];

function practiceIndex() {
  const depth = 1, L = linker(depth), p = 'solicitors/';
  const withAreas = LIVE.filter(f => f.web && (f.web.areas || []).length).length;
  const rows = AREA_ON.map(k => [AREA[k], AREA_FIRMS[k].length, pracHref(k, null, L), `${gb(AREA_FIRMS[k].length)} firms`]);
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'Directory', h1:'Solicitors by practice area', lede:`What UK law firms say they do, from the services named on ${gb(withAreas)} firms’ own websites, with the towns where each kind of firm is found.`, stats:[[gb(AREA_ON.length), 'Practice areas'], [gb(withAreas), 'Firms with services listed'], [gb(PRAC_ALL.length), 'Town pages']]})}
<div class="wrap ins-w"><div class="insg">${ins('areas', 'Areas', 'Practice areas by number of firms', 'Firms whose websites name each service. Most firms name several.', barRows(rows), `Only firms whose websites ${NAME} has read are counted; firms without a website aren’t included.`)}</div></div></main>`;
  return page({dash:true, side:SIDE_PRAC(L, p), p, depth, title:'Solicitors by practice area: UK law firms by the services they offer', desc:`UK law firms by practice area: conveyancing, family, wills and probate, immigration, employment and more, from ${gb(withAreas)} firms’ own websites, with the towns where each is found.`.slice(0, 158), active:'dir', body, crumbs:[['Practice areas']], scripts:`<script src="${L('assets/home.js')}"></script>`});
}

function practiceHub(k) {
  const depth = 2, L = linker(depth), p = pracPath(k), list = AREA_FIRMS[k], name = areaNoun(k);
  const withWeb = LIVE.filter(f => f.web && (f.web.areas || []).length);
  const regs = REG_ON.map(r => { const all = withWeb.filter(f => f.region === r), n = all.filter(f => f.web.areas.includes(k)).length; return [r, all.length >= 20 ? pctOf(n, all.length) : null, L(regPath(r)), all.length >= 20 ? `${pctOf(n, all.length)}% · ${gb(n)}` : '']; }).filter(x => x[1] != null).sort((a, z) => z[1] - a[1]);
  const towns = Object.entries(PRAC[k] || {}).filter(([, l]) => l.length >= PRAC_MIN).sort((a, z) => z[1].length - a[1].length);
  const fees = (AREA_FEES[k] || []).map(x => [x, pstat(list, x), pstat(PRICED, x)]).filter(([, s]) => s.n >= MINR);
  const co = list.filter(f => f.own.some(o => o.kind === 'corporate-entity')).length, newer = list.filter(f => f.yrs != null && f.yrs < 3).length;
  const lede = `${gb(list.length)} UK law firms name ${AREA[k].toLowerCase()} among their services on their own websites: ${pctOf(list.length, withWeb.length)}% of the firms whose sites ${NAME} has read. ${regs.length ? `It’s most common among firms in ${regs[0][0]} (${regs[0][1]}%).` : ''}`;
  const cards = [
    regs.length ? ins('regions', 'Regions', `Where ${AREA[k].toLowerCase()} firms are`, 'Share of each region’s firms (with a website we’ve read) that name this service.', barRows(regs, {max:Math.max(...regs.map(r => r[1]), 1)}), 'By the region of each firm’s registered office.') : '',
    fees.length ? ins('fees', 'Fees', `What ${AREA[k].toLowerCase()} firms publish`, '', kv(fees.map(([x, s, u]) => [PK[x][0].replace(/, per hour$/, ''), `${gbp(s.med)} <span class="mute">median of ${gb(s.n)} · UK all firms ${gbp(u.med)}</span>`])), `Before VAT, the lowest fee each firm publishes.${AREA_PSEC[k] ? ` <a href="${L(pricePath(AREA_PSEC[k]))}">All published ${AREA[k].toLowerCase()} fees</a>` : ''}`) : '',
  ].filter(Boolean);
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'Practice area', h1:esc(name), lede:esc(lede), stats:[[gb(list.length), 'Firms'], [gb(towns.length), 'Towns with 10+'], [gb(co), 'Company-owned'], [gb(newer), 'Under 3 years old']]})}
<div class="wrap ins-w">
${towns.length ? `<section class="card" id="towns"><header><h2 style="font-size:16px">${esc(name)} by town</h2><span class="mute" style="font-size:13px">Towns with ${PRAC_MIN} or more</span></header><div class="chips" style="padding-top:0">${towns.map(([t, l]) => { const h = pracHref(k, t, L); return h ? `<a class="chip" href="${h}">${esc(t)} <span class="mute">${gb(l.length)}</span></a>` : `<span class="chip">${esc(t)} <span class="mute">${gb(l.length)}</span></span>`; }).join('')}</div></section>` : ''}
${cards.length ? `<div class="insg">${cards.join('')}</div>` : ''}
<section class="card" id="firms"><header><h2 style="font-size:16px">${esc(name)}: biggest firms</h2><span class="mute" style="font-size:13px">${list.length > PER ? `Biggest first \u00B7 ${pgRange(1, list.length)}` : 'Biggest first'}</span></header>${firmTable(list.slice(0, PER), L)}${pager(p, 1, pages(list.length), L)}<p class="note">Biggest first, by the type of accounts each firm files. A firm is listed if its own website names ${esc(AREA[k].toLowerCase())}; ${NAME} doesn’t check the quality of its work or whether it’s regulated for it.</p></section>
<div class="tip" id="tip" role="status" hidden></div></div></main>`;
  const ld = [{'@context':'https://schema.org', '@type':'CollectionPage', mainEntity:{'@type':'ItemList', name, numberOfItems:list.length, itemListElement:list.filter(hasPage).slice(0, 50).map((f, i) => ({'@type':'ListItem', position:i + 1, url:SITE + '/' + firmPath(f), name:f.nm}))}}];
  return page({dash:true, side:SIDE_PRAC(L, p, k), p, depth, title:`${name}: ${gb(list.length)} UK law firms and where they are`, desc:`${gb(list.length)} UK law firms that offer ${AREA[k].toLowerCase()}, by region and town, with company details, owners and published fees from Companies House and firms’ own websites.`.slice(0, 158), active:'dir', body, ld, crumbs:[['Practice areas', 'solicitors/'], [name]], scripts:`<script src="${L('assets/home.js')}"></script>`});
}

function practiceTown(k, t) {
  const depth = 3, L = linker(depth), p = pracPath(k, t), list = PRAC[k][t], name = areaNoun(k);
  const here = list.filter(f => f.town === t).length, away = list.length - here;
  const co = list.filter(f => f.own.some(o => o.kind === 'corporate-entity')).length, ym = yrsMed(list), ukym = yrsMed(AREA_FIRMS[k]);
  const newest = list.filter(f => f.inc).sort((a, z) => z.inc.localeCompare(a.inc)).slice(0, 3);
  const fees = (AREA_FEES[k] || []).map(x => [x, pstat(list, x), pstat(PRICED, x)]).filter(([, s]) => s.n >= MINR);
  const nation = (TOWNS[t] && TOWNS[t][0] && TOWNS[t][0].nation) || list[0].nation, reg = REG[nation] || REG.England, region = TOWNS[t] && TOWNS[t][0] && TOWNS[t][0].region;
  const otherAreas = AREA_ON.filter(x => x !== k && PRAC_PAGED.has(x + '|' + t)).map(x => [x, PRAC[x][t].length]).sort((a, z) => z[1] - a[1]);
  const nearby = Object.entries(PRAC[k]).filter(([x, l]) => x !== t && PRAC_PAGED.has(k + '|' + x) && l[0] && (TOWNS[x] || [])[0] && TOWNS[x][0].region === region).sort((a, z) => z[1].length - a[1].length).slice(0, 10);
  const lede = `${gb(list.length)} law firms with an office in ${t} name ${AREA[k].toLowerCase()} on their websites${away ? `: ${gb(here)} have their registered office here and ${gb(away)} list a ${t} office on their site` : ''}. ${ym != null ? `The typical firm has been incorporated for ${plural(ym, 'year')}${ukym != null && ukym !== ym ? `, against ${ukym} for ${AREA[k].toLowerCase()} firms across the UK` : ''}.` : ''}`;
  const qa = [[`How many ${AREA[k].toLowerCase()} solicitors are there in ${t}?`, `${NAME} finds ${gb(list.length)} law firms with an office in ${t} whose websites name ${AREA[k].toLowerCase()}. It only counts firms whose websites it has read, so there may be more.`]];
  if (fees.length) qa.push([`How much do ${AREA[k].toLowerCase()} solicitors in ${t} charge?`, fees.map(([x, s]) => `${PK[x][0]}: a median of ${gbp(s.med)} before VAT, from ${plural(s.n, 'firm')} that publish a fee`).join('. ') + '. Fees vary with the work, so ask each firm for a quote.']);
  if (co) qa.push([`Are any ${AREA[k].toLowerCase()} firms in ${t} owned by a company?`, `${gb(co)} of the ${gb(list.length)} have a company among their controlling owners on the Companies House register, often a sign the firm is part of a group.`]);
  const body = `<main class="hp bpg">${phero({dash:1, kicker:`${AREA[k]} · ${t}`, h1:`${esc(name)} in ${esc(t)}`, lede:esc(lede), tiles:list, stats:[[gb(list.length), 'Firms'], [ym != null ? `${ym} yrs` : '—', 'Typical age'], [gb(co), 'Company-owned'], [gb(list.filter(f => f.fee).length), 'Publish fees']]})}
<div class="wrap"><div class="tfull">
<section class="card" id="firms"><header><h2 style="font-size:16px">${esc(name)} in ${esc(t)}</h2><span class="mute" style="font-size:13px">${list.length > PER ? `Biggest first \u00B7 ${pgRange(1, list.length)}` : 'Biggest first'}</span></header>${firmTable(list.slice(0, PER), L)}${pager(p, 1, pages(list.length), L)}<p class="note">Firms whose own websites name ${esc(AREA[k].toLowerCase())} and which have their registered office in ${esc(t)} or list an office here. Biggest first, by the type of accounts each firm files. ${NAME} doesn’t rate the quality of a firm’s work.</p></section></div>
${fees.length ? `<section class="card" id="fees"><header><h2 style="font-size:16px">Published fees in ${esc(t)}</h2></header>${kv(fees.map(([x, s, u]) => [PK[x][0].replace(/, per hour$/, ''), `${gbp(s.med)} <span class="mute">median of ${gb(s.n)} · UK ${gbp(u.med)}</span>`]))}<p class="note">Before VAT, the lowest fee each firm publishes on its own website.${AREA_PSEC[k] ? ` <a href="${L(pricePath(AREA_PSEC[k]))}">Compare across the UK</a>` : ''}</p></section>` : ''}
${otherAreas.length ? `<section class="card"><header><h2 style="font-size:16px">Other solicitors in ${esc(t)}</h2></header><div class="chips" style="padding-top:0">${otherAreas.map(([x, n]) => `<a class="chip" href="${L(pracPath(x, t))}">${esc(AREA[x])} <span class="mute">${gb(n)}</span></a>`).join('')}${TOWN_PAGED.has(t) ? `<a class="chip" href="${L(townPath(t))}">All law firms in ${esc(t)}</a>` : ''}</div></section>` : ''}
${nearby.length ? `<section class="card"><header><h2 style="font-size:16px">${esc(name)} nearby</h2></header><div class="chips" style="padding-top:0">${nearby.map(([x, l]) => `<a class="chip" href="${L(pracPath(k, x))}">${esc(x)} <span class="mute">${gb(l.length)}</span></a>`).join('')}</div></section>` : ''}
${newest.length ? `<section class="card"><header><h2 style="font-size:16px">Newest firms</h2></header><ul class="tips">${newest.map(f => `<li>${fname(f, L)} <span class="mute">${esc(monYr(f.inc))}</span></li>`).join('')}</ul></section>` : ''}

<section class="card" id="faq"><header><h2 style="font-size:16px">Quick answers: ${esc(AREA[k].toLowerCase())} solicitors in ${esc(t)}</h2></header><div class="qa">${qa.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></section>
</div></div></main>`;
  const faqLD = {'@context':'https://schema.org', '@type':'FAQPage', mainEntity:qa.map(([q, a]) => ({'@type':'Question', name:q, acceptedAnswer:{'@type':'Answer', text:a}}))};
  const listLD = {'@context':'https://schema.org', '@type':'CollectionPage', mainEntity:{'@type':'ItemList', name:`${name} in ${t}`, numberOfItems:list.length, itemListElement:list.filter(hasPage).slice(0, 50).map((f, i) => ({'@type':'ListItem', position:i + 1, url:SITE + '/' + firmPath(f), name:f.nm}))}};
  return page({dash:true, side:SIDE_PRAC(L, p, k), p, depth, title:`${name} in ${t}: ${gb(list.length)} law firms compared`, desc:`${gb(list.length)} law firms in ${t} offering ${AREA[k].toLowerCase()}, with owners, company records${fees.length ? ', published fees' : ''} and checks from Companies House and their own websites.`.slice(0, 158), active:'dir', body, ld:[listLD, faqLD], crumbs:[['Practice areas', 'solicitors/'], [name, pracPath(k)], [t]]});
}

// ---------- public tenders: open now, and recently awarded ----------
const T_SRC = {cf:'Contracts Finder', ft:'Find a Tender'};
const tDays = d => Math.ceil((Date.parse(d.length > 10 ? d + ':00Z' : d + 'T23:59:00Z') - NOW.getTime()) / 864e5);
const tCloses = t => { const n = tDays(t.closes); return `Closes ${shortD(t.closes.slice(0, 10))}${n <= 0 ? ' (today)' : n === 1 ? ' (tomorrow)' : n <= 14 ? ` (${n} days)` : ''}`; };
const T_NOTE = `From the UK government\u2019s two official notice services, read every morning: Contracts Finder (contracts in England worth more than about \u00A312,000) and Find a Tender (higher-value contracts across the UK). Picked by the industry codes (CPV) on each notice. Lower-value contracts in Scotland, Wales and Northern Ireland are on Public Contracts Scotland, Sell2Wales and eTendersNI. Contains public sector information licensed under the Open Government Licence v3.0.`;
// a tender as a card: when it closes, what it is, who's buying, then the same three facts in the same place on every card
const tDue = t => { const n = tDays(t.closes); return n <= 0 ? 'Closes today' : n === 1 ? 'Closes tomorrow' : n <= 60 ? `Closes in ${n} days` : `Closes ${shortD(t.closes.slice(0, 10))}`; };
const tItem = (t, L) => { const m = t.more || {}, d = t.desc && t.desc.trim().toLowerCase() !== (t.title || '').trim().toLowerCase() ? t.desc : '';
  const tags = [m.sme ? 'Suits small firms' : '', m.vcse ? 'Suits charities' : '', (m.lots || []).length > 1 ? `${m.lots.length} lots` : ''].filter(Boolean);
  const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  return `<li class="tc" data-r="${esc(t.region || 'Other')}"><div class="tc-h"><span class="tc-badge">Open</span><span class="tc-due${tDays(t.closes) <= 7 ? ' soon' : ''}">${tDue(t)}</span></div>
<a class="tnd-t" href="${L(tPath(t))}">${esc(t.title || 'Untitled notice')}</a>
<dl class="tc-m">${row('Buyer', esc(t.buyer || 'Public buyer'))}${row('Value', t.value ? `<b>${money(t.value)}</b>` : '<span class="mute">Not given</span>')}${row('Closes', esc(tWhen(t.closes)))}${row('Region', esc(t.region || 'UK-wide'))}${row('Listed on', `${T_SRC[t.src]} <span class="mute">\u00B7 ${esc(shortD(t.pub))}</span>`)}</dl>${tags.length ? `<p class="tc-tags">${tags.map(x => `<span>${x}</span>`).join('')}</p>` : ''}${d ? `<p class="tnd-d">${esc(d.length > 220 ? d.slice(0, 217).replace(/\s+\S*$/, '') + '\u2026' : d)}</p>` : ''}</li>`; };
function tendersPage() {
  const depth = 1, L = linker(depth), p = 'tenders/';
  const week = T_OPEN.filter(t => tDays(t.closes) <= 7).length, fresh = T_OPEN.filter(t => t.pub >= new Date(NOW.getTime() - 7 * 864e5).toISOString().slice(0, 10)).length;
  const val = T_OPEN.reduce((a, t) => a + (t.value || 0), 0);
  const regs = REGIONS.map(r => [r, T_OPEN.filter(t => t.region === r).length]).filter(x => x[1]);
  const other = T_OPEN.filter(t => !t.region).length;
  const regNav = acc('pin', 'Region', `<nav class="slist" id="tndr" aria-label="Region"><a href="?" data-f="" aria-current="true">All regions<em>${gb(T_OPEN.length)}</em></a>${regs.map(([r, n]) => `<a href="?r=${encodeURIComponent(r)}" data-f="${esc(r)}">${esc(r)}<em>${gb(n)}</em></a>`).join('')}${other ? `<a href="?r=Other" data-f="Other">UK-wide or not given<em>${gb(other)}</em></a>` : ''}</nav>`);
  const hero = phero({dash:1, kicker:'Tenders', h1:'Open UK legal services tenders', lede:`Public sector contracts for law firms that are open to bids now, soonest closing first, with a link to apply on the government\u2019s own site. Updated every morning.`,
    stats:[[gb(T_OPEN.length), 'Open now'], [gb(week), 'Closing in 7 days'], [gb(fresh), 'Published in the last 7 days'], ...(val ? [[money(val), 'Combined value, where given']] : [])]});
  const grp = [['Closing in the next 7 days', t => tDays(t.closes) <= 7], ['Closing in 8 to 30 days', t => tDays(t.closes) > 7 && tDays(t.closes) <= 30], ['Closing later', t => tDays(t.closes) > 30]].map(([h, fn]) => [h, T_OPEN.filter(fn)]).filter(g => g[1].length);
  const list = T_OPEN.length ? `${grp.map(([h, ts]) => `<h3 class="tnd-gh">${h} <b>${gb(ts.length)}</b></h3><ol class="tnd">${ts.map(t => tItem(t, L)).join('')}</ol>`).join('')}<p class="tnd-none mute" id="tndn" hidden>No open tenders in this region right now.</p>`
    : `<p class="tnd-empty">No legal services tenders are open right now. New ones are added every morning; meanwhile, see <a href="${L('tenders/awarded/')}">who won what in the last 90 days</a>.</p>`;
  const body = `<main class="hp bpg">${hero}
<div class="wrap ins-w">
<section class="card tnd-card" id="open"><header><h2 style="font-size:16px">Open to bids<span id="tndrn"></span></h2><span class="mute" style="font-size:13px" id="tndc">${plural(T_OPEN.length, 'tender')}</span></header>${list}<p class="note">${T_NOTE}</p></section>
<section class="card" id="next"><header><h2 style="font-size:16px">Recently awarded</h2></header><p>${plural(T_AWD.length, 'legal services contract')} ${T_AWD.length === 1 ? 'was' : 'were'} awarded in the last 90 days. <a href="${L('tenders/awarded/')}">See who won them \u2192</a></p></section>
</div></main>`;
  const side = ['Filters', (T_OPEN.length ? regNav : '') + sideList(L, p, 'Tenders', [['#open', 'Open to bids'], ['tenders/awarded/', 'Recently awarded']])];
  const ld = T_OPEN.length ? [{'@context':'https://schema.org', '@type':'ItemList', name:`Open UK legal services tenders`, numberOfItems:T_OPEN.length, itemListElement:T_OPEN.slice(0, 50).map((t, i) => ({'@type':'ListItem', position:i + 1, name:t.title, url:SITE + '/' + tPath(t)}))}] : [];
  return page({dash:true, side, p, depth, title:`Open UK legal services tenders and public contracts`, desc:`${plural(T_OPEN.length, 'open legal services tender')} from UK councils, the NHS and other public buyers, with closing dates, values and links to apply. Updated every morning.`, active:'tenders', body, ld, crumbs:[['Open tenders']],
    scripts:`<script>(()=>{const f=document.getElementById('tndr'),ls=[...document.querySelectorAll('#open ol.tnd')],n=document.getElementById('tndn'),c=document.getElementById('tndc'),h=document.getElementById('tndrn');if(!f||!ls.length)return;const set=r=>{let t=0;for(const l of ls){let k=0;for(const li of l.children){const on=!r||li.dataset.r===r;li.hidden=!on;if(on){t++;k++}}l.hidden=!k;const g=l.previousElementSibling;if(g&&g.matches('.tnd-gh')){g.hidden=!k;g.querySelector('b').textContent=k}}for(const a of f.querySelectorAll('a[data-f]')){if(a.dataset.f===r)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current')}n.hidden=t>0;c.textContent=t+(t===1?' tender':' tenders');h.textContent=r?(r==='Other'?': UK-wide or not given':': '+r):''};f.addEventListener('click',e=>{const a=e.target.closest('a[data-f]');if(!a)return;e.preventDefault();set(a.dataset.f);const u=new URL(location);a.dataset.f?u.searchParams.set('r',a.dataset.f):u.searchParams.delete('r');history.replaceState(null,'',u);if(window.sdFilters)sdFilters(false);document.getElementById('open').scrollIntoView({behavior:'smooth',block:'start'})});const r=new URLSearchParams(location.search).get('r');if(r&&f.querySelector('[data-f="'+CSS.escape(r)+'"]'))set(r)})();</script>`});
}
function awardedPage() {
  const depth = 2, L = linker(depth), p = 'tenders/awarded/';
  const ours = T_AWD.filter(a => a.n && BYN[a.n]);
  const solo = T_AWD.filter(a => !a.others && a.value);
  const val = solo.reduce((t, a) => t + a.value, 0);
  const buyers = Object.entries(T_AWD.reduce((m, a) => (m[a.buyer] = (m[a.buyer] || 0) + 1, m), {})).filter(([b]) => b).sort((a, z) => z[1] - a[1]).slice(0, 10);
  const wins = {}; for (const a of T_AWD) { const k = a.n && BYN[a.n] ? 'n:' + a.n : 'w:' + a.winner.toUpperCase(); (wins[k] ||= {a, c:0}).c++; }
  const top = Object.values(wins).filter(w => w.a.winner).sort((a, z) => z.c - a.c).slice(0, 10);
  const who = a => a.n && BYN[a.n] ? fname(BYN[a.n], L) : esc(a.winner);
  const row = a => `<tr><td>${esc(shortD(a.date))}</td><td><a href="${L(aPath(a))}">${esc(a.title || 'Untitled notice')}</a></td><td>${esc(a.buyer)}</td><td>${who(a)}${a.others ? ` <span class="mute">and ${plural(a.others, 'other')}</span>` : ''}</td><td class="num">${a.value ? money(a.value) + (a.others ? ' <span class="mute">shared</span>' : '') : '<span class="mute">\u2014</span>'}</td></tr>`;
  const hero = phero({dash:1, kicker:'Tenders', h1:'Recently awarded UK legal services contracts', lede:`Who won what in the last 90 days: public sector legal services contracts, the buyers, the winners and the values, newest first. Winners link to their page where they\u2019re in the directory.`,
    stats:[[gb(T_AWD.length), 'Contracts awarded'], ...(val ? [[money(val), 'Value won by a single firm']] : []), [gb(new Set(T_AWD.map(a => a.buyer)).size), 'Public buyers'], [gb(new Set(ours.map(a => a.n)).size), 'Winners in the directory']]});
  const cards = [buyers.length ? ins('buyers', 'Buyers', 'Who\u2019s buying', 'Public bodies awarding the most legal services contracts in the last 90 days.', barRows(buyers.map(([b, c]) => [b, c, null, gb(c)])), '') : '',
    top.length ? ins('winners', 'Winners', 'Who\u2019s winning', 'Suppliers named on the most awards in the last 90 days.', barRows(top.map(w => w.a.n && BYN[w.a.n] ? [BYN[w.a.n].nm, w.c, firmHref(BYN[w.a.n], L), gb(w.c)] : [w.a.winner, w.c, null, gb(w.c)])), 'A framework or shared lot names several suppliers; each is counted.') : ''].filter(Boolean);
  const body = `<main class="hp bpg">${hero}
<div class="wrap ins-w">
${cards.length ? `<div class="insg">${cards.join('')}</div>` : ''}
<section class="card" id="list"><header><h2 style="font-size:16px">Contracts awarded in the last 90 days</h2><span class="mute" style="font-size:13px">${plural(T_AWD.length, 'award')}</span></header>${T_AWD.length ? `<div class="tblw"><table class="tbl lawt cont awt"><thead><tr><th scope="col">Date</th><th scope="col">Contract</th><th scope="col">Buyer</th><th scope="col">Winner</th><th scope="col">Value</th></tr></thead><tbody>${T_AWD.slice(0, 600).map(row).join('')}</tbody></table></div>` : '<p>No awards in the last 90 days.</p>'}<p class="note">${T_NOTE} A value marked shared is for every supplier on that award together.</p></section>
<section class="card"><header><h2 style="font-size:16px">Open to bids now</h2></header><p>${plural(T_OPEN.length, 'open legal services tender')}. <a href="${L('tenders/')}">See the open tenders \u2192</a></p></section>
</div></main>`;
  const side = ['Filters', sideList(L, p, 'Tenders', [['tenders/', 'Open to bids'], ['#list', 'Recently awarded']])];
  return page({dash:true, side, p, depth, title:`Recently awarded UK legal services contracts: buyers and winners`, desc:`${plural(T_AWD.length, 'legal services contract')} awarded by UK public bodies in the last 90 days: who bought, who won and for how much.`, active:'tenders', body, crumbs:[['Open tenders', 'tenders/'], ['Recently awarded']]});
}
// a strip for the home page: the newest open tenders
const tendersStrip = L => {
  if (!T_OPEN.length) return '';
  const pick = [...T_OPEN].sort((a, z) => z.pub.localeCompare(a.pub) || a.closes.localeCompare(z.closes)).slice(0, 4);
  return `<section class="hsec tnd-home"><div class="wrap"><div class="tnd-hh"><h2>Open legal services tenders</h2><a href="${L('tenders/')}">All ${gb(T_OPEN.length)} open tenders \u2192</a></div><ol class="tnd tnd-g">${pick.map(t => tItem(t, L)).join('')}</ol></div></section>`;
};
// ---------- a page for each tender and each award ----------
const tParas = s => esc(s).split(/\n{2,}/).map(x => `<p>${x.replace(/\n/g, '<br>')}</p>`).join('');
const tWhen = d => d.length > 10 && !/T(00:00|23:59)/.test(d) ? `${longD(d.slice(0, 10))} at ${d.slice(11, 16)}` : longD(d.slice(0, 10));
const tCodes = m => (m.cpv || []).map(([c, d]) => `${esc(c)}${d ? ` <span class="mute">${esc(tSent(d))}</span>` : ''}`).join('<br>');
const tPeriod = m => m.st && m.en ? `${esc(longD(m.st))} to ${esc(longD(m.en))}` : m.st ? `From ${esc(longD(m.st))}` : m.en ? `Until ${esc(longD(m.en))}` : m.dd ? `${gb(m.dd)} days` : '';
const tValue = (v, m) => m.lo && m.hi && m.lo !== m.hi ? `${money(m.lo)} to ${money(m.hi)}` : v ? money(v) : '';
const tNo = x => { try { return decodeURIComponent(String(x.url || '').split('/').pop()) || x.id; } catch (e) { return x.id; } };
const tH1 = s => s.length > 90 ? `<span class="tnd-long">${esc(s)}</span>` : esc(s);
const tSrcLink = (x, what) => `<a class="btn tnd-go" href="${esc(x.url)}" rel="nofollow noopener" target="_blank">${what} on ${T_SRC[x.src]} \u2197</a>`;
// directory firms that have won contracts from a buyer (from the firms' own contract records), most contracts first
let BUYIX = null;
const buyerFirms = buyer => {
  if (!BUYIX) { BUYIX = new Map(); for (const f of F) if (!f.out && f.con) for (const r of f.con) { const k = bKey(r[2]); if (!k) continue; const m = BUYIX.get(k) || new Map(); BUYIX.set(k, m); const e = m.get(f) || {c:0, won:0, last:''}; m.set(f, e); e.c++; if (!r[6] && r[4] > 0) e.won += r[4]; if (r[1] > e.last) e.last = r[1]; } }
  return [...(BUYIX.get(bKey(buyer)) || new Map())].sort((a, z) => z[1].c - a[1].c || z[1].last.localeCompare(a[1].last));
};
const buyerCard = (buyer, L, skip = null) => {
  const firms = buyerFirms(buyer).slice(0, 12), awd = T_AWD.filter(a => a !== skip && bKey(a.buyer) === bKey(buyer)).slice(0, 8);
  if (!firms.length && !awd.length) return '';
  return `<section class="card" id="buyer"><header><h2 style="font-size:16px">Who has won work from ${esc(buyer)}</h2></header>${firms.length ? `<p>${plural(buyerFirms(buyer).length, 'law firm')} in the directory ${buyerFirms(buyer).length === 1 ? 'has' : 'have'} won public contracts from ${esc(buyer)} before.</p><div class="tblw"><table class="tbl lawt" data-nocols><thead><tr><th scope="col">Firm</th><th scope="col" class="num">Contracts</th><th scope="col">Latest</th><th scope="col" class="num">Won alone</th></tr></thead><tbody>${firms.map(([f, e]) => `<tr><td>${fname(f, L)}</td><td class="num">${gb(e.c)}</td><td>${e.last ? esc(shortD(e.last)) : ''}</td><td class="num">${e.won ? money(e.won) : '<span class="mute">\u2014</span>'}</td></tr>`).join('')}</tbody></table></div>` : ''}${awd.length ? `<h3 class="tnd-h3">Other ${esc(buyer)} awards in the last 90 days</h3><ul class="tnd-ol">${awd.map(a => `<li><a href="${L(aPath(a))}">${esc(a.title || 'Untitled notice')}</a> <span class="mute">${esc(shortD(a.date))}${a.value ? ' \u00B7 ' + money(a.value) : ''}</span></li>`).join('')}</ul>` : ''}<p class="note">From award notices on Contracts Finder and Find a Tender, matched to firms by company number or exact name and postcode.</p></section>`;
};
function tenderPage(t) {
  const p = tPath(t), depth = 2, L = linker(depth), m = t.more, open = t.closes.slice(0, 10) >= ISO, n = tDays(t.closes);
  const awd = T_AWD.find(a => a.more.oc && a.more.oc === t.id);
  const desc = m.d && m.d.length >= (t.desc || '').length ? tSent(m.d) : t.desc;
  const hero = dhead({kicker:'Tender', h1:tH1(t.title || 'Untitled notice'), lede:`${esc(t.buyer || 'A public buyer')} ${open ? 'is asking for bids' : 'asked for bids'}${t.region ? ` in ${esc(t.region)}` : ''}. ${open ? `Bids close ${esc(tWhen(t.closes))}.` : `Bids closed ${esc(longD(t.closes.slice(0, 10)))}.`}`,
    stats:[[tValue(t.value, m) || '<span class="mute">Not given</span>', 'Value, as published'], [esc(shortD(t.closes.slice(0, 10))), open ? 'Closes' : 'Closed'], [open ? (n <= 0 ? 'Today' : n === 1 ? 'Tomorrow' : `${gb(n)} days`) : 'Closed', 'Time left'], [esc(shortD(t.pub)), 'Published']]});
  const lots = (m.lots || []).length ? `<h3 class="tnd-h3">${plural(m.lots.length, 'lot')}</h3><ol class="tnd-ol">${m.lots.map(([lt, lv]) => `<li>${esc(tSent(lt) || 'Lot')}${lv ? ` <span class="mute">\u00B7 ${money(lv)}</span>` : ''}</li>`).join('')}</ol>` : '';
  const facts = kv([['Buyer', `${esc(t.buyer)}${m.town ? ` <span class="mute">\u00B7 ${esc(tCaps(m.town))}</span>` : ''}`], ['Buyer\u2019s website', m.web ? `<a href="${esc(m.web)}" rel="nofollow noopener" target="_blank">${esc(m.web.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>` : ''], ['Region', esc(t.region || '')],
    [open ? 'Closes' : 'Closed', esc(tWhen(t.closes))], ['Questions by', m.q ? esc(tWhen(m.q)) : ''], ['Published', esc(longD(t.pub))], ['Value', tValue(t.value, m)], ['Contract period', tPeriod(m)], ['Procedure', esc(m.m || '')],
    ['Suitable for', [m.sme ? 'Small and medium-sized firms' : '', m.vcse ? 'Charities and social enterprises' : ''].filter(Boolean).join(', ')], ['Category codes', tCodes(m)], ['Notice', `${T_SRC[t.src]} <span class="mute">\u00B7 ${esc(tNo(t))}</span>`]]);
  const docs = (m.docs || []).length ? `<h3 class="tnd-h3">Documents named on the notice</h3><ul class="tnd-ol">${m.docs.map(([dt, du]) => `<li><a href="${esc(du)}" rel="nofollow noopener" target="_blank">${esc(dt || 'Document')} \u2197</a></li>`).join('')}</ul>` : '';
  const apply = open ? `<p>Bids go to ${esc(t.buyer || 'the buyer')} through the official notice, not through ${NAME}. The notice has the full specification, the documents, any questions and answers, and how to submit.</p>${m.how ? `<p class="tnd-how"><b>How to submit, from the notice:</b> ${esc(m.how)}</p>` : ''}<p>${tSrcLink(t, 'Read the notice and bid')}</p>${docs}`
    : `<p>This tender closed on ${esc(longD(t.closes.slice(0, 10)))}.${awd ? ` It was awarded to ${awd.n && BYN[awd.n] ? fname(BYN[awd.n], L) : esc(awd.winner)}${awd.others ? ` and ${plural(awd.others, 'other supplier')}` : ''} on ${esc(longD(awd.date))}: <a href="${L(aPath(awd))}">see the award</a>.` : ' The award will be listed here once it\u2019s published.'}</p><p>${tSrcLink(t, 'Read the notice')}</p>`;
  const like = T_OPEN.filter(x => x !== t).sort((a, z) => ((z.region && z.region === t.region) - (a.region && a.region === t.region)) || (bKey(z.buyer) === bKey(t.buyer)) - (bKey(a.buyer) === bKey(t.buyer)) || a.closes.localeCompare(z.closes)).slice(0, 5);
  const body = `<main class="hp bpg">${hero}
<div class="wrap ins-w">
${open ? '' : `<p class="tnd-shut">This tender has closed. <a href="${L('tenders/')}">See the ${plural(T_OPEN.length, 'tender')} open now \u2192</a></p>`}
<section class="card" id="about"><header><h2 style="font-size:16px">About this tender</h2></header><div class="tnd-body">${desc ? tParas(desc) : `<p>${esc(t.title)}.</p>`}</div>${lots}</section>
<section class="card" id="details"><header><h2 style="font-size:16px">Key details</h2></header>${facts}</section>
<section class="card" id="apply"><header><h2 style="font-size:16px">${open ? 'How to bid' : 'The outcome'}</h2></header>${apply}</section>
${buyerCard(t.buyer, L)}
${like.length ? `<section class="card tnd-card" id="more"><header><h2 style="font-size:16px">${t.region && like.every(x => x.region === t.region) ? `More open tenders in ${esc(t.region)}` : 'More open tenders'}</h2><a class="mute" style="font-size:13px" href="${L('tenders/')}">All ${gb(T_OPEN.length)} \u2192</a></header><ol class="tnd">${like.map(x => tItem(x, L)).join('')}</ol></section>` : ''}
<p class="note">${T_NOTE}</p>
</div></main>`;
  const side = ['On this page', sideList(L, p, 'Tenders', [['#about', 'About this tender'], ['#details', 'Key details'], ['#apply', open ? 'How to bid' : 'The outcome'], ...(buyerFirms(t.buyer).length || T_AWD.some(a => bKey(a.buyer) === bKey(t.buyer)) ? [['#buyer', 'Who has won work']] : []), ['tenders/', 'All open tenders'], ['tenders/awarded/', 'Recently awarded']])];
  const short = (t.title || 'Tender').length > 62 ? t.title.slice(0, 60).replace(/\s+\S*$/, '') + '\u2026' : t.title || 'Tender';
  return page({dash:true, side, p, depth, title:`${short}: ${open ? 'tender' : 'closed tender'}`, robots:open ? '' : 'noindex,follow', active:'tenders', body, crumbs:[['Open tenders', 'tenders/'], [short]],
    desc:`${t.buyer || 'A public buyer'} ${open ? 'is asking for bids' : 'asked for bids'}: ${t.title}.${t.value ? ` Value ${money(t.value)}.` : ''} ${open ? 'Closes' : 'Closed'} ${longD(t.closes.slice(0, 10))}.${t.region ? ' ' + t.region + '.' : ''}`.slice(0, 158)});
}
// an award page goes to search engines when it says more than the line in the list: a description, a winner in the directory, or the buyer's record
const awardRich = a => (a.more.d || '').length >= 160 || (a.n && BYN[a.n]) || (a.more.sup || []).some(([, n]) => n && BYN[n]) || buyerFirms(a.buyer).length > 0;
function awardPage(a) {
  const p = aPath(a), depth = 3, L = linker(depth), m = a.more;
  const sup = (m.sup && m.sup.length ? m.sup : [[a.winner, a.n]]).map(([nm, n]) => ({nm:tCaps(nm), f:n && BYN[n]}));
  const nSup = m.sup && m.sup.length ? m.sup.length : (a.others || 0) + 1, rest = nSup - sup.length; // older records name one supplier and count the rest
  const who = x => x.f ? fname(x.f, L) : esc(x.nm);
  const tnd = T_ALL.find(t => m.oc && t.id === m.oc);
  const months = m.st && m.en ? Math.max(1, Math.round((Date.parse(m.en) - Date.parse(m.st)) / (30.44 * 864e5))) : 0, reg = tRegion(m.pc, m.rg);
  const hero = dhead({kicker:'Contract awarded', h1:tH1(a.title || 'Untitled notice'), lede:`${esc(a.buyer || 'A public buyer')} awarded this contract to ${who(sup[0])}${nSup > 1 ? ` and ${plural(nSup - 1, 'other supplier')}` : ''} on ${esc(longD(a.date))}.`,
    stats:[[a.value ? money(a.value) : '<span class="mute">Not given</span>', nSup > 1 ? 'Value, shared' : 'Value'], [esc(shortD(a.date)), 'Awarded'], [gb(nSup), nSup === 1 ? 'Supplier' : 'Suppliers'], months ? [plural(months, 'month'), 'Contract length'] : reg ? [esc(reg), 'Region'] : [T_SRC[a.src], 'Published on']]});
  const winners = `<ul class="tnd-ol">${sup.map(x => `<li>${who(x)}${x.f ? ` <span class="mute">\u00B7 ${esc(x.f.town || '')}${x.f.con ? `${x.f.town ? ' \u00B7 ' : ''}${plural(x.f.con.length, 'public contract')} on record` : ''}</span>` : ''}</li>`).join('')}${rest > 0 ? `<li class="mute">and ${plural(rest, 'other supplier')}, named on the notice</li>` : ''}</ul>`;
  const facts = kv([['Buyer', esc(a.buyer)], ['Region', esc(tRegion(m.pc, m.rg) || '')], ['Awarded', esc(longD(a.date))], ['Value', a.value ? money(a.value) + (nSup > 1 ? ' <span class="mute">\u00B7 for every supplier on the award together</span>' : '') : ''], ['Contract period', tPeriod(m)], ['Procedure', esc(m.m || '')], ['Category codes', tCodes(m)], ['Notice', `${T_SRC[a.src]} <span class="mute">\u00B7 ${esc(tNo(a))}</span>`]]);
  const body = `<main class="hp bpg">${hero}
<div class="wrap ins-w">
<section class="card" id="about"><header><h2 style="font-size:16px">About this contract</h2></header><div class="tnd-body">${m.d ? tParas(tSent(m.d)) : `<p>${esc(a.title)}.</p>`}</div>${tnd ? `<p class="note nl">It was advertised as <a href="${L(tPath(tnd))}">${esc(tnd.title)}</a>.</p>` : ''}</section>
<section class="card" id="winners"><header><h2 style="font-size:16px">${nSup === 1 ? 'Who won it' : `The ${gb(nSup)} suppliers`}</h2></header>${winners}${sup.some(x => x.f) ? '' : `<p class="note nl">${nSup === 1 ? 'The winner isn\u2019t' : rest > 0 ? 'The supplier named here isn\u2019t' : 'None of the suppliers is'} in the ${NAME} directory.</p>`}</section>
<section class="card" id="details"><header><h2 style="font-size:16px">Key details</h2></header>${facts}<p>${tSrcLink(a, 'Read the award notice')}</p></section>
${buyerCard(a.buyer, L, a)}
<section class="card"><header><h2 style="font-size:16px">Open to bids now</h2></header><p>${plural(T_OPEN.length, 'open legal services tender')}. <a href="${L('tenders/')}">See the open tenders \u2192</a></p></section>
<p class="note">${T_NOTE}</p>
</div></main>`;
  const side = ['On this page', sideList(L, p, 'Tenders', [['#about', 'About this contract'], ['#winners', 'Who won it'], ['#details', 'Key details'], ['tenders/awarded/', 'Recently awarded'], ['tenders/', 'Open tenders']])];
  const short = (a.title || 'Contract').length > 56 ? a.title.slice(0, 54).replace(/\s+\S*$/, '') + '\u2026' : a.title || 'Contract';
  return page({dash:true, side, p, depth, title:`${short}: contract awarded`, robots:awardRich(a) ? '' : 'noindex,follow', active:'tenders', body, crumbs:[['Open tenders', 'tenders/'], ['Recently awarded', 'tenders/awarded/'], [short]],
    desc:`${a.buyer || 'A public buyer'} awarded ${a.title} to ${sup[0].nm}${nSup > 1 ? ` and ${nSup - 1} more` : ''} on ${longD(a.date)}${a.value ? `, worth ${money(a.value)}` : ''}.`.slice(0, 158)});
}
// ---------- API & MCP ----------
function apiPage() {
  const depth = 1, L = linker(depth);
  const tools = [['search_firms', 'Find firms by name, town, region, practice area, size or published fee'], ['get_firm', 'Everything on one firm: register record, owners, accounts, website facts and published prices'], ['market_moves', 'New firms, owner changes, renames, office moves and price changes since a date'], ['published_prices', 'Published fees by service, region or firm, with medians'], ['market_index', 'The UK Legal Market Monitor for any month']];
  const qs = ['Which family law firms in Leeds changed owner this year?', 'What is the median fee to buy a home in the North West?', 'Which firms have the most offices in Wales?', 'Which law firms were bought by a company in November?'];
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'API & MCP', h1:'Put UK legal market data in your own tools', lede:`${NAME}’s data, ${gb(LIVE.length)} firms with owners, accounts, websites, published prices and a nightly change log, as an API and as an MCP server for AI assistants.`, stats:[[gb(LIVE.length), 'Firms'], [gb(EVENTS.length), 'Changes logged'], [gb(PRICED.length), 'Firms with prices'], ['Nightly', 'Updates']]})}
<div class="wrap ins-w"><div class="insg">
${ins('mcp', 'MCP server', 'Ask your AI assistant', 'Connect the MCP server to Claude or any assistant that supports the Model Context Protocol, and ask questions in plain English.', `<ul class="apil">${qs.map(q => `<li>“${esc(q)}”</li>`).join('')}</ul>`, '')}
${ins('tools', 'Tools', 'What it can do', '', `<ul class="apil api-t">${tools.map(([t, d]) => `<li><code>${t}</code><span>${esc(d)}</span></li>`).join('')}</ul>`, 'The same queries are available as a REST API returning JSON.')}
${ins('data', 'Data', 'What’s in it', '', kv([['Firms', `${gb(LIVE.length)} UK law firms from Companies House`], ['Owners', `${gb(LIVE.reduce((s, f) => s + f.own.length, 0))} people and companies with significant control`], ['Accounts', 'Employees, net assets, turnover, profit and cash where filed'], ['Websites', `${gb(LIVE.filter(f => f.web).length)} confirmed sites: socials, SRA number, practice areas, offices`], ['Prices', `${gb(PRICED.length)} firms’ published fees`], ['Changes', 'A log of every change since tracking began, updated nightly']]), 'Register data is public sector information licensed under the Open Government Licence v3.0.')}
</div>
<section class="api" id="data-access"><div><span class="k">Early access</span><h2>Register interest</h2><p>The API and MCP server are being built now. Tell us what you’d use them for and we’ll let you know when access opens.</p></div><a class="btn" href="mailto:${EMAIL}?subject=${encodeURIComponent('Data access: API and MCP')}">Register interest</a></section>
</div></main>`;
  return page({dash:true, p:'api/', depth, title:`${NAME} API and MCP server: UK law firm data for your tools`, desc:`UK law firm data by API and MCP server: firms, owners, accounts, websites, published prices and a nightly change log. Register interest for early access.`, active:'api', body, crumbs:[['API & MCP']]});
}

// ---------- UK Legal Market Monitor ----------
// A monthly report rebuilt from the register: new firms, ownership changes (including firms gaining a corporate
// owner) and rebrands, with an activity index against the average month of the year before (= 100).
const addM = (ym, k) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 7); };
const mLabel = ym => new Date(ym + '-15T12:00:00Z').toLocaleDateString('en-GB', {month:'long', year:'numeric', timeZone:'UTC'});
const mShort = ym => new Date(ym + '-15T12:00:00Z').toLocaleDateString('en-GB', {month:'short', timeZone:'UTC'}) + ' ’' + ym.slice(2, 4);
const CURM = ISO.slice(0, 7), LASTM = addM(CURM, -1);
const IDX = {};
{ const blank = () => ({inc:[], own:new Set(), corp:new Map(), ren:new Map(), gone:new Set()}), at = m => IDX[m] ||= blank(), days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
  for (const f of F) {
    if (f.out) continue;
    if (f.inc) at(f.inc.slice(0, 7)).inc.push(f);
    for (const o of [...f.own, ...f.exOwn]) {
      if (o.since && f.inc && days(f.inc, o.since) > 60) { const b = at(o.since.slice(0, 7)); b.own.add(f); if (o.kind === 'corporate-entity' && !f.exOwn.includes(o)) b.corp.set(f, ownerName(o)); }
      if (typeof o.ceased === 'string' && f.inc && days(f.inc, o.ceased) > 60) at(o.ceased.slice(0, 7)).own.add(f);
    }
    for (const x of f.prev || []) if (x.until) at(x.until.slice(0, 7)).ren.set(f, x.name);
  } }
const act = m => { const b = IDX[m]; return b ? b.inc.length + b.own.size + b.ren.size : 0; };
const idxOf = m => { let s = 0; for (let i = 1; i <= 12; i++) s += act(addM(m, -i)); return s ? Math.round(act(m) / (s / 12) * 1000) / 10 : null; };
const avg12m = (m, fn) => { let t = 0; for (let i = 1; i <= 12; i++) t += fn(addM(m, -i)); return t / 12; };
const avg12 = (m, fn) => { let s = 0; for (let i = 1; i <= 12; i++) s += fn(IDX[addM(m, -i)] || {inc:[], own:new Set(), corp:new Map(), ren:new Map()}); return s / 12; };
const EDITIONS = Array.from({length: MODE === 'prod' ? 12 : 6}, (_, i) => addM(CURM, -1 - i));
const idxPath = m => m === LASTM ? 'index/' : `index/${m}/`;
const versus = (v, a) => !a ? '' : v >= a ? `${Math.round((v - a) / a * 100)}% above` : `${Math.round((a - v) / a * 100)}% below`;
function indexPage(m) {
  const hub = m === LASTM, p = idxPath(m), depth = hub ? 1 : 2, L = linker(depth), b = IDX[m] || {inc:[], own:new Set(), corp:new Map(), ren:new Map()};
  const v = idxOf(m), pv1 = idxOf(addM(m, -1));
  const aInc = avg12(m, x => x.inc.length), aOwn = avg12(m, x => x.own.size), aCorp = avg12(m, x => x.corp.size), aRen = avg12(m, x => x.ren.size);
  const series = Array.from({length: 24}, (_, i) => addM(m, i - 23)).map(x => [mShort(x), idxOf(x) || 0, `<b>${idxOf(x) ?? '—'}</b> ${mLabel(x)}`]);
  const regNew = REGIONS.map(r => [r, b.inc.filter(f => f.region === r).length]).filter(x => x[1]).sort((a, z) => z[1] - a[1]);
  const corp = [...b.corp].sort((a, z) => a[0].nm.localeCompare(z[0].nm)), ren = [...b.ren].sort((a, z) => a[0].nm.localeCompare(z[0].nm));
  const ev = EVENTS.filter(e => e.d.slice(0, 7) === m), evc = t => ev.filter(e => e.t === t).length;
  const snap = SNAPS.find(s => s.month === m), snapPrev = SNAPS.find(s => s.month === addM(m, -1));
  const lede = `UK law firm activity stood at <b>${v ?? '—'}</b> in ${mLabel(m)}, against 100 for the average month of the year before${pv1 != null ? ` and ${pv1} the month before` : ''}. ${gb(b.inc.length)} new law firms were incorporated (${versus(b.inc.length, aInc)} the monthly average), ${gb(b.own.size)} firms changed owners, ${gb(b.corp.size)} of them gaining a corporate owner, and ${gb(b.ren.size)} firms changed their names.`;
  const table = Array.from({length: 6}, (_, i) => addM(m, -i)).map(x => { const c = IDX[x] || {inc:[], own:new Set(), corp:new Map(), ren:new Map()}; return `<tr${x === m ? ' class="on"' : ''}><td>${x === m ? `<b>${esc(mLabel(x))}</b>` : EDITIONS.includes(x) ? `<a href="${L(idxPath(x))}">${esc(mLabel(x))}</a>` : esc(mLabel(x))}</td><td>${gb(c.inc.length)}</td><td>${gb(c.own.size)}</td><td>${gb(c.corp.size)}</td><td>${gb(c.ren.size)}</td><td><b>${idxOf(x) ?? '—'}</b></td></tr>`; }).join('');
  const i = EDITIONS.indexOf(m), newer = EDITIONS[i - 1], older = EDITIONS[i + 1];
  const curB = IDX[CURM] || {inc:[], own:new Set(), corp:new Map(), ren:new Map()};
  const cards = [
    ins('activity', 'Index', 'Activity index, last 24 months', '', colChart('UK Legal Market activity index', series, {every:6}), 'New firms, ownership changes and rebrands in each month, against the average month of the 12 before (= 100).'),
    ins('components', 'Components', 'What moved', '', `<div class="tblw"><table class="tbl lawt itab"><thead><tr><th scope="col">Month</th><th scope="col">New</th><th scope="col">Owners</th><th scope="col">Corporate</th><th scope="col">Renamed</th><th scope="col">Index</th></tr></thead><tbody>${table}</tbody></table></div>`, `New firms, firms whose owners changed, firms gaining a corporate owner and renamed firms. 12-month averages: ${gb(Math.round(aInc))} new firms, ${gb(Math.round(aOwn))} owner changes, ${gb(Math.round(aCorp))} corporate owners and ${gb(Math.round(aRen))} renames a month.`),
    regNew.length ? ins('regions', 'Regions', `Where ${mLabel(m)}’s new firms are`, `${regNew[0][0]} accounted for ${pctOf(regNew[0][1], b.inc.length)}% of new law firms.`, barRows(regNew.map(([r, n]) => [r, n, L(regPath(r))])), 'By the region of each new firm’s registered office.') : '',
    corp.length ? ins('consolidation', 'Consolidation', `Firms that gained a corporate owner`, `${gb(corp.length)} existing law firms named a company as a new person with significant control in ${mLabel(m)}${aCorp ? `, against ${gb(Math.round(aCorp))} in an average month` : ''}.`, `<ol class="rk">${corp.slice(0, 15).map(([f, o]) => `<li><span class="mvt">${fname(f, L)}<small>${esc(o)}</small></span><span class="rv">${esc(f.region || f.nation)}</span></li>`).join('')}</ol>${corp.length > 15 ? `<p class="mute" style="font-size:13px;margin:8px 0 0">And ${gb(corp.length - 15)} more.</p>` : ''}`, 'Notified to Companies House more than 60 days after the firm was incorporated, so new firms’ founding owners aren’t counted.') : '',
    ren.length ? ins('rebrands', 'Branding', 'Renamed firms', '', `<ol class="rk">${ren.slice(0, 12).map(([f, o]) => `<li><span class="mvt">${fname(f, L)}<small>formerly ${esc(tc(o))}</small></span></li>`).join('')}</ol>${ren.length > 12 ? `<p class="mute" style="font-size:13px;margin:8px 0 0">And ${gb(ren.length - 12)} more.</p>` : ''}`, 'From previous names on the Companies House register.') : '',
    ev.length ? ins('tracked', 'Tracked', `What ${NAME} saw on firms’ websites`, '', kv([['Websites found', gb(evc('web-found'))], ['Offices opened on websites', gb(evc('office-seen'))], ['Offices removed from websites', gb(evc('office-gone'))], ['Started publishing prices', gb(evc('prices-found'))], ['Changed a published price', gb(evc('price-changed'))], ['Registered office moves', gb(evc('moved'))]].filter(x => x[1] !== '0')), `${NAME} began tracking firms’ websites in December 2026.`) : '',
    snap && snap.prices ? ins('prices', 'Pricing', 'Published fees', '', `<div class="tblw"><table class="tbl lawt itab"><thead><tr><th scope="col">Work</th><th scope="col">Median</th><th scope="col">Firms</th>${snapPrev ? '<th scope="col">Month before</th>' : ''}</tr></thead><tbody>${Object.entries(snap.prices).filter(([k]) => PK[k]).map(([k, s]) => `<tr><td>${esc(PK[k][0])}</td><td><b>${gbp(s.med)}</b></td><td>${gb(s.n)}</td>${snapPrev ? `<td>${snapPrev.prices && snapPrev.prices[k] ? gbp(snapPrev.prices[k].med) : '—'}</td>` : ''}</tr>`).join('')}</tbody></table></div>`, 'Medians of fees published on firms’ own websites, before VAT.') : '',
  ].filter(Boolean);
  // official and lending figures for the same month
  const chN = LIVE.reduce((t, f) => t + f.chg.filter(c => c.d && c.d.slice(0, 7) === m).length, 0), chS = LIVE.reduce((t, f) => t + f.chg.filter(c => c.s && c.s.slice(0, 7) === m).length, 0);
  const chAvg = avg12m(m, x => LIVE.reduce((t, f) => t + f.chg.filter(c => c.d && c.d.slice(0, 7) === x).length, 0));
  if (HAS_CHG && (chN || chS)) cards.push(ins('lending', 'Lending', 'New borrowing secured on law firms', `${gb(chN)} new charges were registered against law firms in ${mLabel(m)}${chAvg ? ` (${versus(chN, chAvg)} the monthly average)` : ''}, and ${gb(chS)} were paid off.`, kv([['New charges', gb(chN)], ['Charges satisfied', gb(chS)], ['Average month, year before', gb(Math.round(chAvg))]]), `From charges registered at Companies House. <a href="${L('borrowing/')}">Who lends to law firms \u2192</a>`));
  const entry = REG_ON.map(r => { const base = REGF[r] ? REGF[r].length : 0, n = b.inc.filter(f => f.region === r).length; return [r, base ? n / base * 1000 : 0, n]; }).filter(x => x[2]).sort((a, z) => z[1] - a[1]);
  if (entry.length >= 3) cards.push(ins('entry', 'Entry rate', 'New firms per 1,000 existing firms', `Where new law firms are being set up fastest relative to the size of each region\u2019s market in ${mLabel(m)}.`, barRows(entry.map(([r, v, n]) => [r, v, L(regPath(r)), `${v.toFixed(1)} (${gb(n)})`])), 'New incorporations in the month against active law firms in the region today.'));
  if (SRA) { const sr = SRA.sol.find(x => x.m === m), fr = SRA.firms.find(x => x.m === m), oc = SRA.oc.find(x => x.m === m), sp = SRA.sol.find(x => x.m === addM(m, -1)), fp = SRA.firms.find(x => x.m === addM(m, -1));
    const rows = [sr && ['Practising solicitors', `${gb(sr.prac)}${sp ? ` (${sr.prac >= sp.prac ? '+' : '\u2212'}${gb(Math.abs(sr.prac - sp.prac))} on the month)` : ''}`], fr && ['Firms regulated', `${gb(fr.total)}${fp ? ` (${fr.total >= fp.total ? '+' : '\u2212'}${gb(Math.abs(fr.total - fp.total))})` : ''}`], oc && oc.open != null && ['Firms opened', gb(oc.open)], oc && oc.closed != null && ['Firms closed', gb(oc.closed)]].filter(Boolean);
    if (rows.length) cards.push(ins('sra', 'SRA', 'The regulator\u2019s figures', `Official numbers for England and Wales in ${mLabel(m)}.`, kv(rows), `<a href="${SRA_SRC}" rel="noopener">SRA regulated community statistics</a>. <a href="${L('research/#regulated')}">Trends \u2192</a>`)); }
  if (HPI) { const A = OFF.hpi.areas['United Kingdom'].m, x = A[m], x0 = A[addM(m, -12)];
    if (x && x[1]) cards.push(ins('homes', 'Property', 'Home sales and prices', `Activity in the housing market that drives conveyancing work.`, kv([['UK home sales', `${gb(x[1])}${x0 && x0[1] ? ` (${chg(x[1], x0[1])} on a year earlier)` : ''}`], ['Average price', `${gbp(x[0])}${x0 && x0[0] ? ` (${chg(x[0], x0[0])})` : ''}`]]), `UK House Price Index (HM Land Registry and others). Recent months are revised up as sales are registered. <a href="${L('research/#property')}">By region \u2192</a>`)); }
  const body = `<main class="hp bpg">${phero({dash:1, kicker:`UK Legal Market Monitor · ${mLabel(m)}`, h1:hub ? `UK Legal Market Monitor` : `UK Legal Market Monitor: ${esc(mLabel(m))}`, lede:(hub ? `The latest edition: ${esc(mLabel(m))}. ` : '') + lede.replace(/<\/?b>/g, '') + (addM(m, 2) > CURM ? ' This is a first estimate: owner changes and renames can be filed late, so it\u2019s revised as they arrive.' : ''), stats:[[String(v ?? '—'), 'Activity index'], [gb(b.inc.length), 'New firms'], [gb(b.own.size), 'Owner changes'], [gb(b.ren.size), 'Renamed']]})}
<div class="wrap ins-w">
${hub ? `<section class="card idxnow"><header><h2 style="font-size:16px">${esc(mLabel(CURM))} so far</h2><span class="mute" style="font-size:13px">To ${esc(shortD(ISO))}</span></header><p>${gb(curB.inc.length)} new law firms, ${gb(curB.own.size)} owner changes (${gb(curB.corp.size)} corporate) and ${gb(curB.ren.size)} renames. The ${esc(mLabel(CURM))} edition is published when the month closes.</p></section>` : ''}
<div class="insg">${cards.join('')}</div>
<section class="card" id="method"><header><h2 style="font-size:16px">How the index works</h2></header><div class="about" style="padding:0"><p><b>Activity</b> adds up three things for each month: law firms incorporated, firms whose people with significant control changed (a new owner notified, or an owner ceasing, more than 60 days after the firm was set up), and firms that changed their name. The <b>index</b> divides a month’s activity by the average month of the 12 before it, so 100 is a normal month.</p><p>It’s rebuilt every night from the Companies House register. Companies that have since been dissolved drop out of the register file, so earlier months can slightly understate activity. Owner changes can be notified up to 14 days late and take time to reach the register, so the latest month is a first estimate and rises as late filings arrive. Website and price changes are tracked by ${NAME} from December 2026.</p><p class="mute">Cite as: ${NAME} UK Legal Market Monitor, ${esc(mLabel(m))}. ${SITE}/${idxPath(m)}</p></div></section>
<nav class="pn" aria-label="Editions">${older ? `<a href="${L(idxPath(older))}">‹ <b>${esc(mLabel(older))}</b></a>` : '<span></span>'}${newer ? `<a href="${L(idxPath(newer))}" style="text-align:right"><b>${esc(mLabel(newer))}</b> ›</a>` : '<span></span>'}</nav>
<section class="card"><header><h2 style="font-size:16px">All editions</h2></header><div class="chips" style="padding-top:0">${EDITIONS.map(x => x === m ? `<span class="chip on">${esc(mLabel(x))}</span>` : `<a class="chip" href="${L(idxPath(x))}">${esc(mLabel(x))}</a>`).join('')}</div></section>
<div class="tip" id="tip" role="status" hidden></div></div></main>`;
  const ld = [{'@context':'https://schema.org', '@type':'Report', '@id':SITE + '/' + p + '#report', name:`UK Legal Market Monitor: ${mLabel(m)}`, datePublished:addM(m, 1) + '-01', inLanguage:'en-GB', publisher:{'@id':ORG_ID}, about:'UK law firm market activity: new firms, ownership changes and rebrands'}];
  return page({dash:true, side:SIDE_IDX(L, p), p, depth, title:`UK Legal Market Monitor: ${mLabel(m)}${hub ? ' (latest)' : ''}`, desc:`${mLabel(m)}: activity index ${v ?? ''}, ${b.inc.length} new law firms, ${b.own.size} ownership changes (${b.corp.size} corporate) and ${b.ren.size} rebrands across UK law firms.`.slice(0, 158), active:'index', body, ld, crumbs:hub ? [['UK Legal Market Monitor']] : [['UK Legal Market Monitor', 'index/'], [mLabel(m)]], scripts:`<script src="${L('assets/home.js')}"></script>`});
}
// ---------- overview dashboard: the same panels for the UK and for each region, drawn by src/dash.js ----------
function dashData() {
  const L = linker(1), cut12 = new Date(NOW.getTime() - 365 * 864e5).toISOString().slice(0, 10), cut24 = new Date(NOW.getTime() - 730 * 864e5).toISOString().slice(0, 10);
  const Y2 = NOW.getUTCFullYear(), mk = []; for (let i = 23; i >= 0; i--) { const d = new Date(Date.UTC(Y2, NOW.getUTCMonth() - i, 1)); mk.push([d.toISOString().slice(0, 7), d.toLocaleDateString('en-GB', {month:'short', timeZone:'UTC'}) + ' \u2019' + String(d.getUTCFullYear()).slice(2)]); }
  const allMoves = moves(2000);
  const KEYS = ['conv.p', 'conv.s', 'conv.r', 'prob.g', 'wills.s', 'lpa.s', 'settle', 'hr.p', 'hr.s'];
  const uk = {};
  const block = (l, r) => {
    const web = l.filter(f => f.web), corp = l.filter(f => f.own.some(o => o.kind === 'corporate-entity')).length, priced = l.filter(f => f.fee);
    const ck = k => pstat(priced, k);
    const d = {
      name:r || 'UK', n:l.length, llp:l.filter(isLLP).length, new12:l.filter(f => f.inc && f.inc >= cut12).length, prev12:l.filter(f => f.inc && f.inc >= cut24 && f.inc < cut12).length,
      corp, web:web.length, priced:priced.length, all6:l.filter(f => f.sc === 6).length,
      offices:new Set(web.flatMap(f => f.web.pcs || [])).size, officeFirms:web.filter(f => (f.web.pcs || []).length).length, precs:priced.reduce((s, f) => s + Object.keys(f.fee.p).filter(k => PK[k]).length, 0),
      conv:[ck('conv.p').med, ck('conv.p').n], hr:[ck('hr.p').med, ck('hr.p').n],
      months:mk.map(([k, lab]) => [lab, l.filter(f => f.inc && f.inc.slice(0, 7) === k).length]),
      status:[['Active, filings on time', l.filter(f => f.stKey === 'ok').length, 'ok'], ['Filings overdue', l.filter(f => f.stKey === 'od').length, 'od'], ['Strike-off proposed', l.filter(f => f.stKey === 'so').length, 'so']],
      sizes:[['Medium, full or group', l.filter(f => f.accR >= 4).length], ['Small', l.filter(f => f.accR >= 2 && f.accR < 4).length], ['Micro-entity', l.filter(f => f.accR === 1).length], ['None filed yet', l.filter(f => f.accR === 0).length]],
      owners:[['Only people', l.filter(f => f.own.length && f.own.every(o => o.kind === 'individual')).length], ['Another company', corp], ['Statement or none', l.filter(f => !f.own.length).length]],
      areas:Object.keys(AREA).map(k => [AREA[k], web.filter(f => (f.web.areas || []).includes(k)).length, L('directory/?pa=' + k + (r ? '&rg=' + REGIONS.indexOf(r) : ''))]).filter(x => x[1]).sort((a, z) => z[1] - a[1]).slice(0, 10).map(([a, c, h]) => [a, pctOf(c, web.length), c, h]),
      towns:(() => { const m = {}; for (const f of l) if (f.town) m[f.town] = (m[f.town] || 0) + 1; return Object.entries(m).sort((a, z) => z[1] - a[1]).slice(0, 10).map(([t, c]) => [t, c, TOWN_PAGED.has(t) ? L(townPath(t)) : L('directory/?q=' + encodeURIComponent(t))]); })(),
      prices:KEYS.map(k => [k, ck(k)]).filter(([, s]) => s.n >= MINR).map(([k, s]) => [PK[k][0].replace(/, per hour$/, ' (hourly)'), s.n, Math.round(s.med), Math.round(s.lq), Math.round(s.uq), uk.prices ? (uk.pm[k] ?? null) : null, PSEC_ON.some(x => x.s === PK[k][1]) ? L(pricePath(PK[k][1])) : L('pricing/')]),
      big:RANKED.filter(f => l.includes(f) && f.stKey === 'ok').slice(0, 8).map(f => [f.nm, firmHref(f, L), f.town || f.nation, f.emp, mono(f)]),
      moves:allMoves.filter(m => !r || m[1].region === r).slice(0, 8).map(([dt, f, t]) => [shortD(dt).replace(/ \d{4}$/, ''), f.nm, firmHref(f, L), t, mono(f)]),
      regionHref:r ? L(regPath(r)) : L('regions/'), dirHref:L('directory/' + (r ? '?rg=' + REGIONS.indexOf(r) : '')),
    };
    if (!r) d.regions = REG_ON.map(x => [x, REGF[x].length, REGIONS.indexOf(x)]).sort((a, z) => z[1] - a[1]);
    return d;
  };
  Object.assign(uk, block(LIVE, null)); uk.pm = Object.fromEntries(KEYS.map(k => [k, pstat(PRICED, k)]).filter(([, s]) => s.n >= MINR).map(([k, s]) => [k, Math.round(s.med)]));
  uk.prices = KEYS.map(k => [k, pstat(PRICED, k)]).filter(([, s]) => s.n >= MINR).map(([k, s]) => [PK[k][0].replace(/, per hour$/, ' (hourly)'), s.n, Math.round(s.med), Math.round(s.lq), Math.round(s.uq), null, PSEC_ON.some(x => x.s === PK[k][1]) ? L(pricePath(PK[k][1])) : L('pricing/')]);
  uk.idx = Array.from({length: 13}, (_, i) => addM(LASTM, i - 12)).map(m => [mShort(m), idxOf(m) || 0]);
  uk.idxNow = idxOf(LASTM); uk.idxMonth = mLabel(LASTM); uk.idxHref = L('index/');
  const out = {uk:{...uk}}; delete out.uk.pm;
  for (const r of REG_ON) { const b = block(REGF[r], r); b.prices = b.prices.map(x => { const k = KEYS.find(k => PK[k][0].replace(/, per hour$/, ' (hourly)') === x[0]); return [...x.slice(0, 5), uk.pm[k] ?? null, x[6]]; }); out[REGIONS.indexOf(r)] = b; }
  out.uk.ukRef = {n:LIVE.length, llp:uk.llp, new12:uk.new12, corp:uk.corp, web:uk.web, priced:uk.priced, all6:uk.all6, conv:uk.conv, hr:uk.hr};
  return out;
}
// one month's headline figures, saved nightly to data/snapshots so the index can track what the register can't rebuild
function snapshot() {
  const prices = Object.fromEntries(Object.keys(PK).map(k => [k, pstat(PRICED, k)]).filter(([, s]) => s.n >= MINP).map(([k, s]) => [k, {n:s.n, lq:Math.round(s.lq), med:Math.round(s.med), uq:Math.round(s.uq)}]));
  return {month:CURM, asOf:ISO, firms:LIVE.length, llp:LIVE.filter(isLLP).length, byRegion:Object.fromEntries(REG_ON.map(r => [r, REGF[r].length])), status:{ok:LIVE.filter(f => f.stKey === 'ok').length, od:LIVE.filter(f => f.stKey === 'od').length, so:LIVE.filter(f => f.stKey === 'so').length, ins:F.filter(f => f.stKey === 'ins' && !f.out).length}, websites:LIVE.filter(f => f.web).length, corpOwned:LIVE.filter(f => f.own.some(o => o.kind === 'corporate-entity')).length, priced:PRICED.length, prices};
}

// ---------- datasets: one information page per dataset ----------
// Each says what it measures, where it comes from, how fresh it is, how many records, which fields are reported,
// read automatically or derived, how gaps are handled, its limits, and how far to trust it (accuracy and coverage).
const pctHas = (list, fn) => pctOf(list.filter(fn).length, list.length);
const LV = {3:'High', 2:'Medium', 1:'Low'};
const DATASETS = (() => {
  const W = LIVE.filter(f => f.web), byNum = W.filter(f => f.web.by === 'number').length, recs = PRICED.reduce((s, f) => s + Object.keys(f.fee.p).filter(k => PK[k]).length, 0);
  const finN = LIVE.filter(f => f.fin.length).length, owners = LIVE.reduce((s, f) => s + f.own.length, 0);
  const d = (x, s) => x ? longD(x.slice(0, 10)) : s;
  return [
    {s:'law-firms', h:'Law firms (Companies House register)', short:'Law firms', kind:'Reported', acc:3, cov:2, records:LIVE.length, unit:'firms', updated:d(SRC.companiesPulled), cadence:'Checked nightly; Companies House publishes a new file each month',
      what:`Every UK company and LLP that looks like a law firm on the Companies House register: companies giving SIC code 69102 (solicitors), companies with \u201Csolicitors\u201D in their name, and LLPs whose names say law, legal, lawyers or solicitors.`,
      source:[['Companies House free company data product', 'https://download.companieshouse.gov.uk/en_output.html']], licence:'Open Government Licence v3.0',
      fields:[['Registered name and number', 'As filed', 'Reported', 100], ['Type and status', 'Company or LLP; active, overdue or proposed for strike-off', 'Reported', 100], ['Incorporated', 'Date the current company or LLP was registered', 'Reported', pctHas(LIVE, f => f.inc)], ['Registered office', 'Address, post town and postcode', 'Reported', pctHas(LIVE, f => f.pc)], ['Nature of business', 'SIC codes (LLPs can\u2019t file one)', 'Reported', pctHas(LIVE, f => f.sic.length)], ['Accounts and confirmation statement', 'Type of accounts, last made up to, next due', 'Reported', pctHas(LIVE, f => f.acc.due)], ['Previous names and charges', 'Name history and outstanding secured charges', 'Reported', null], ['Region', 'English region by postcode area, or nation', 'Derived', pctHas(LIVE, f => f.region)], ['Six checks', 'Active, accounts on time, statement on time, trading accounts, 3 years or more, owners named', 'Derived', 100]],
      gaps:'Sole practitioners and traditional partnerships aren\u2019t on Companies House. LLPs whose names don\u2019t mention law are missed. Dissolved companies drop out of the file. Dormant companies, nominee and trustee vehicles and bodies that clearly aren\u2019t law firms are left out.',
      limits:'Companies House doesn\u2019t say whether a firm is authorised to practise, and a firm chooses its own SIC code. SolicitorData never describes a firm as regulated.',
      accWhy:'Official register data, shown as filed.', covWhy:'Covers companies and LLPs, but not sole practitioners or partnerships.'},
    {s:'owners', h:'Owners (people with significant control)', short:'Owners', kind:'Reported', acc:3, cov:3, records:owners, unit:'owners named', updated:d(SRC.pscPulled), cadence:'Weekly snapshot from Companies House',
      what:'The people and companies each firm has named as having significant control: who owns more than 25% of shares or votes, or can appoint the board or members.',
      source:[['Companies House people with significant control snapshot', 'https://download.companieshouse.gov.uk/en_pscdata.html']], licence:'Open Government Licence v3.0',
      fields:[['Owner name and kind', 'Person, company or legal person', 'Reported', pctHas(LIVE, f => f.own.length)], ['Nature of control', 'Shares, votes, right to appoint', 'Reported', null], ['Notified and ceased', 'When the owner was notified and, for former owners, when they stopped', 'Reported', null], ['Company-owned and groups', 'Firms owned by another company; companies controlling two or more firms', 'Derived', null]],
      gaps:'Some firms file a statement instead of naming owners. Dates of birth, home addresses and nationalities are in the source but deliberately not stored.',
      limits:'Owners are notified up to 14 days late, so recent changes appear with a lag.',
      accWhy:'Official register data, shown as filed.', covWhy:`${pctHas(LIVE, f => f.own.length)}% of firms name at least one owner.`},
    {s:'accounts', h:'Accounts figures', short:'Accounts', kind:'Reported', acc:3, cov:1, records:finN, unit:'firms with figures', updated:d(SRC.companiesPulled), cadence:'Nightly, from the accounts Companies House published that day',
      what:'Employees, net assets, turnover, profit and cash, read from the tagged figures in accounts firms file electronically.',
      source:[['Companies House accounts data product', 'https://download.companieshouse.gov.uk/en_accountsdata.html']], licence:'Open Government Licence v3.0',
      fields:[['Average employees', 'For the financial year', 'Reported', pctHas(LIVE, f => f.emp != null)], ['Net assets', 'At the year end', 'Reported', pctHas(LIVE, f => f.fin.some(x => x.net != null))], ['Turnover and profit', 'Usually only in full accounts', 'Reported', pctHas(LIVE, f => f.fin.some(x => x.turn != null))], ['Cash', 'At the year end', 'Reported', pctHas(LIVE, f => f.fin.some(x => x.cash != null))]],
      gaps:'Only accounts filed electronically since tracking began are read, so most firms have no figures yet; a backfill is planned. Small firms can file shortened accounts without turnover or profit.',
      limits:'Firms file once a year, up to nine months after their year end, so figures can be up to 21 months old.',
      accWhy:'Read from the firm\u2019s own tagged filing, figure for figure.', covWhy:`${pctHas(LIVE, f => f.fin.length)}% of firms so far: it grows every night.`},
    {s:'websites', h:'Firm websites', short:'Websites', kind:'Read automatically', acc:2, cov:1, records:W.length, unit:'confirmed websites', updated:d(SRC.webCrawled), cadence:'Weekly crawl',
      what:'Each firm\u2019s own website and the facts it states: logo, social accounts, SRA number and badge, practice areas in its menus, office postcodes and careers page.',
      source:[['Firms\u2019 own websites, read by SolicitorDataBot', null]], licence:'Facts only; no text copied',
      fields:[['Website', `Confirmed by the company number on the site (${gb(byNum)}) or by registered postcode and name (${gb(W.length - byNum)})`, 'Read automatically', pctHas(LIVE, f => f.web)], ['SRA number and badge', 'As shown on the site', 'Read automatically', pctHas(W, f => f.web.sra)], ['Practice areas', 'Services named in menus and headings', 'Read automatically', pctHas(W, f => (f.web.areas || []).length)], ['Office postcodes', 'Distinct UK postcodes listed, up to 25', 'Read automatically', pctHas(W, f => (f.web.pcs || []).length)], ['Social accounts', 'LinkedIn, Facebook, X, Instagram, YouTube, TikTok', 'Read automatically', pctHas(W, f => f.web.soc)]],
      gaps:'Sites are found by trying addresses made from the firm\u2019s name, so firms with unrelated domain names are missed. \u201CNot found\u201D can mean it\u2019s on a page we didn\u2019t read.',
      limits:'Read automatically: practice areas reflect what a site names, not what a firm is authorised or good at. Postcode matches are less certain than number matches.',
      accWhy:`${pctOf(byNum, W.length)}% confirmed by company number; the rest by postcode and name.`, covWhy:`${pctHas(LIVE, f => f.web)}% of firms so far.`},
    {s:'prices', h:'Published prices', short:'Prices', kind:'Read automatically', acc:2, cov:1, records:recs, unit:'price figures', updated:d(SRC.feesCrawled), cadence:'Weekly crawl',
      what:'Fees firms publish on their own websites for conveyancing, probate, wills, lasting powers of attorney, employment, motoring, immigration, debt recovery, licensing and hourly rates. The SRA\u2019s transparency rules require many of these in England and Wales.',
      source:[['Firms\u2019 own price pages, read by SolicitorDataBot', null], ['SRA transparency rules', 'https://www.sra.org.uk/solicitors/guidance/ethics-guidance/transparency-in-price-and-service/']], licence:'Figures and source links only; no text copied',
      fields:[['Lowest published fee per kind of work', 'Converted to before VAT where quoted with VAT', 'Read automatically', pctHas(W, f => f.fee)], ['Fee for a \u00A3250,000 home', 'Where conveyancing is priced by property value', 'Read automatically', null], ['Source page', 'The page each figure came from', 'Reported', null], ['Medians by service and region', 'Across firms publishing each fee', 'Derived', null]],
      gaps:'Price lists published only as PDFs aren\u2019t read yet. Figures far from a firm\u2019s other fees for the same work are dropped as likely misreads.',
      limits:'Firms describe their services differently, so figures compare the market and aren\u2019t quotes. Third-party costs are excluded.',
      accWhy:'Automated reading with checks; every figure links to its page.', covWhy:`${pctHas(W, f => f.fee)}% of confirmed websites.`},
    {s:'change-log', h:'Change log (market moves)', short:'Change log', kind:'Derived', acc:3, cov:2, records:EVENTS.length, unit:'changes logged', updated:d(SRC.companiesPulled), cadence:'Nightly and weekly, as each source refreshes',
      what:'Every change SolicitorData sees between one pull and the next: new and closed firms, renames, status changes, office moves, owner changes, accounts filed, websites found, offices added or removed, new practice areas and price changes.',
      source:[['Comparisons of successive register, website and price reads', null]], licence:'Open Government Licence v3.0 for register data',
      fields:[['Date, firm and kind of change', 'When SolicitorData saw it', 'Derived', null], ['Before and after', 'The old and new value', 'Reported', null]],
      gaps:'The log starts in December 2026; history before that comes from dates on the register itself.',
      limits:'A change is dated when SolicitorData saw it, which can be days after it happened.',
      accWhy:'Register changes are exact; website changes inherit the crawler\u2019s limits.', covWhy:'Every firm in the directory, since tracking began.'},
    {s:'legal-market-index', h:'UK Legal Market Monitor', short:'Index', kind:'Derived', acc:2, cov:3, records:EDITIONS.length, unit:'monthly editions', updated:d(SRC.companiesPulled), cadence:'Rebuilt nightly; each month published when it closes',
      what:'A monthly measure of activity among UK law firms: new firms, ownership changes (including firms gaining a corporate owner) and rebrands, against the average month of the year before (100).',
      source:[['Built from the law firm, owner and change log datasets', null]], licence:'Open Government Licence v3.0 for register data',
      fields:[['Activity index', 'Month\u2019s activity against the average of the 12 before', 'Derived', null], ['New firms, owner changes, corporate owners, renames', 'Counts for the month', 'Derived', null]],
      gaps:'Dissolved companies drop out of the register file, so earlier months slightly understate activity.',
      limits:'Late filings revise the latest month upwards: it\u2019s a first estimate.',
      accWhy:'A defined method over register data.', covWhy:'Every firm in the directory.'},
  ];
})();
const dataPath = s => `data/${s}/`;
const confMeter = (label, v, why) => `<div class="conf"><span class="cl">${label}</span><span class="cm c${v}" role="img" aria-label="${label}: ${LV[v]}"><i></i><i></i><i></i></span><b>${LV[v]}</b><small>${esc(why)}</small></div>`;
function dataHub() {
  const depth = 1, L = linker(depth);
  const body = `<main class="hp bpg">${dhead({kicker:'Data', h1:'Datasets', lede:`Everything in ${NAME} comes from ${DATASETS.length} datasets. Each page says what it measures, where it comes from, how fresh it is, what\u2019s missing and how far to trust it.`, stats:[[String(DATASETS.length), 'Datasets'], [gb(LIVE.length), 'Law firms'], [gb(EVENTS.length), 'Changes logged'], [esc(UPD), 'Last updated']]})}
<div class="wrap ins-w"><div class="dsgrid">${DATASETS.map(x => `<a class="dscard" href="${L(dataPath(x.s))}"><span class="dkind">${esc(x.kind)}</span><h2>${esc(x.h)}</h2><p>${esc(x.what.split(/(?<=\.)\s/)[0])}</p><dl><div><dt>Records</dt><dd>${gb(x.records)} <small>${esc(x.unit)}</small></dd></div><div><dt>Updated</dt><dd>${esc(x.updated)}</dd></div></dl>${confMeter('Accuracy', x.acc, '')}${confMeter('Coverage', x.cov, '')}</a>`).join('')}</div>
<p class="mute" style="font-size:14px;margin-top:var(--s)">Reported: as filed or published by the source. Read automatically: taken from firms\u2019 own websites by our crawler. Derived: calculated by ${NAME} from other datasets.</p></div></main>`;
  return page({dash:true, side:SIDE_DATA(L, 'data/'), p:'data/', depth, title:`${NAME} datasets: sources, coverage and confidence`, desc:`The ${DATASETS.length} datasets behind ${NAME}: law firms, owners, accounts, websites, published prices, the change log and the UK Legal Market Monitor, with sources, coverage and limits.`, active:'data', body, crumbs:[['Datasets']]});
}
function dataPage(x) {
  const depth = 2, L = linker(depth);
  const use = {'law-firms':[['Explore the firms', 'explorer/'], ['Open the directory', 'directory/']], owners:[['Who\u2019s buying law firms', 'consolidation/'], ['Company-owned firms', 'explorer/?own=c']], accounts:[['Firms with headcounts', 'explorer/?sort=emp'], ['Rankings', 'rankings/']], websites:[['Firms with a website', 'explorer/?web=1'], ['Market overview', 'insights/']], prices:[['Pricing intelligence', 'pricing/'], ['Firms that publish prices', 'explorer/?ds=prices']], 'change-log':[['Market trends', 'changes/']], 'legal-market-index':[['Latest edition', 'index/']]}[x.s] || [];
  const body = `<main class="hp bpg">${dhead({kicker:`Dataset \u00B7 ${x.kind}`, h1:esc(x.h), lede:esc(x.what), stats:[[gb(x.records), x.unit.charAt(0).toUpperCase() + x.unit.slice(1)], [esc(x.updated.replace(/ \d{4}$/, '')), 'Last updated'], [LV[x.acc], 'Accuracy'], [LV[x.cov], 'Coverage']]})}
<div class="wrap ins-w"><div class="dsd">
<section class="card"><header><h2 style="font-size:16px">How far to trust it</h2></header><div class="confs">${confMeter('Accuracy', x.acc, x.accWhy)}${confMeter('Coverage', x.cov, x.covWhy)}</div></section>
<section class="card"><header><h2 style="font-size:16px">Fields</h2><span class="mute" style="font-size:13px">Coverage across UK law firms</span></header><div class="tblw"><table class="tbl lawt dsf"><thead><tr><th scope="col">Field</th><th scope="col">What it is</th><th scope="col">Type</th><th scope="col">Coverage</th></tr></thead><tbody>${x.fields.map(([f, w, t, c]) => `<tr><td><b>${esc(f)}</b></td><td>${esc(w)}</td><td><span class="dkind k-${t.split(' ')[0].toLowerCase()}">${esc(t)}</span></td><td>${c == null ? '<span class="na">\u2014</span>' : c + '%'}</td></tr>`).join('')}</tbody></table></div></section>
<section class="card"><header><h2 style="font-size:16px">Source and updates</h2></header>${kv([['Source', x.source.map(([n, u]) => u ? `<a href="${u}" rel="noopener">${esc(n)} \u2197</a>` : esc(n)).join('<br>')], ['Licence', esc(x.licence)], ['Updates', esc(x.cadence)], ['Last updated', esc(x.updated)], ['Records', `${gb(x.records)} ${esc(x.unit)}`]])}</section>
<section class="card"><header><h2 style="font-size:16px">Missing information</h2></header><p class="dsp">${esc(x.gaps)}</p></section>
<section class="card"><header><h2 style="font-size:16px">Limitations</h2></header><p class="dsp">${esc(x.limits)}</p></section>
${use.length ? `<section class="card"><header><h2 style="font-size:16px">Use this data</h2></header><div class="chips" style="padding-top:14px">${use.map(([l, u]) => `<a class="chip" href="${L(u)}">${esc(l)}</a>`).join('')}<a class="chip" href="${L('api/')}">API and MCP</a></div></section>` : ''}
</div>
<section class="card"><header><h2 style="font-size:16px">Other datasets</h2></header><div class="chips" style="padding-top:14px">${DATASETS.filter(y => y !== x).map(y => `<a class="chip" href="${L(dataPath(y.s))}">${esc(y.short)}</a>`).join('')}</div></section></div></main>`;
  return page({dash:true, side:SIDE_DATA(L, dataPath(x.s)), p:dataPath(x.s), depth, title:`${x.h}: dataset sources, coverage and limits | ${NAME}`, desc:`${x.h}: what it measures, where it comes from, ${gb(x.records)} ${x.unit}, updated ${x.updated}, with coverage, gaps and limitations.`.slice(0, 158), active:'data', body, crumbs:[['Datasets', 'data/'], [x.short]],
    ld:[{'@context':'https://schema.org', '@type':'Dataset', license:'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/', creator:{'@id':ORG_ID}, name:x.h, description:x.what, url:SITE + '/' + dataPath(x.s), creator:{'@id':ORG_ID}, isAccessibleForFree:true, dateModified:ISO, ...(x.licence.startsWith('Open') ? {license:'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/'} : {})}]});
}

// ---------- official statistics (tools/official-pull.mjs): SRA regulated community and Land Registry UK HPI ----------
const OFF = fs.existsSync('data/official.json') ? read('data/official.json') : {};
const ASHE = fs.existsSync('data/ashe.json') ? read('data/ashe.json') : null;
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const offNum = s => s == null || /^\s*-?\s*$/.test(s) ? null : +String(s).replace(/\(.*?\)/g, '').replace(/[^\d.]/g, '') || 0;
const offMon = s => { const m = String(s).trim().match(/^([A-Za-z]{3})[a-z]*[\s-]+(\d{2}|\d{4})$/); if (!m) return null; const i = MON.indexOf(m[1].toLowerCase()); return i < 0 ? null : `${m[2].length === 2 ? '20' + m[2] : m[2]}-${String(i + 1).padStart(2, '0')}`; };
const SRA = (() => {
  const P = OFF.sra && OFF.sra.pages; if (!P) return null;
  const tab = k => (P[k] && P[k].tables[0]) || null;
  const series = (k, f) => { const t = tab(k); return t ? t.rows.map(r => ({m:offMon(r[0]), ...f(r.map(offNum))})).filter(x => x.m).sort((a, z) => a.m < z.m ? -1 : 1) : []; };
  const sol = series('solicitors', c => ({roll:c[1], prac:c[2]}));
  const firms = series('firms', c => ({sole:c[1], part:c[2], inc:c[3], llp:c[4], other:c[5], total:c[6]}));
  const oc = series('openClose', c => ({open:c[1], closed:c[2]}));
  const parts = (k, n) => { const t = tab(k); if (!t) return null; const rows = t.rows.map(r => ({label:r[0], vals:t.head.slice(1, -1).map((h, i) => [h, offNum(r[i + 1])]), total:offNum(r[r.length - 1])})); return rows.length ? rows.slice(0, n) : null; };
  if (!sol.length || !firms.length) return null;
  const ago = (s, m, n = 12) => { const [y, mo] = m.split('-').map(Number), d = new Date(Date.UTC(y, mo - 1 - n, 1)).toISOString().slice(0, 7); return s.find(x => x.m === d) || null; };
  return {sol, firms, oc, clos:parts('closures', 1), adm:parts('admission', 2), ago, url:k => P[k] && P[k].url, pulled:OFF.sra.pulled};
})();
const HPI_NAME = {'Yorkshire and the Humber':'Yorkshire and The Humber', 'West Midlands':'West Midlands Region'};
const HPI = (() => {
  const A = OFF.hpi && OFF.hpi.areas; if (!A || !A['United Kingdom']) return null;
  const uk = A['United Kingdom'].m, months = Object.keys(uk).sort(), withS = months.filter(m => uk[m][1] != null), last = withS[withS.length - 1], lastP = months[months.length - 1];
  const win = (m, n) => { const i = months.indexOf(m); return months.slice(Math.max(0, i - n + 1), i + 1); };
  const end = months[months.indexOf(last) - 3], cur = win(end, 12), prior = win(months[months.indexOf(end) - 12], 12); // the latest months are still being registered
  const sum = (a, ms) => ms.reduce((s, m) => s + ((a.m[m] || [])[1] || 0), 0);
  const area = name => { const a = A[HPI_NAME[name] || name]; if (!a) return null; const p = (a.m[lastP] || [])[0], p0 = (a.m[months[months.indexOf(lastP) - 12]] || [])[0]; return {sales:sum(a, cur), sales0:sum(a, prior), price:p, chg:p && p0 ? (p / p0 - 1) * 100 : null}; };
  return {area, last, lastP, cur, monthly:win(last, 36).map(m => [m, uk[m][1]]), uk:area('United Kingdom'), file:OFF.hpi.file, pulled:OFF.hpi.pulled};
})();
const SRA_SRC = 'https://www.sra.org.uk/sra/research-publications/regulated-community-statistics/', HPI_SRC = 'https://www.gov.uk/government/collections/uk-house-price-index-reports';
const shortM = ym => new Date(ym + '-15T12:00:00Z').toLocaleDateString('en-GB', {month:'short', year:'2-digit', timeZone:'UTC'});
const chg = (a, b) => a != null && b ? `${a >= b ? 'up' : 'down'} ${Math.abs((a / b - 1) * 100).toFixed(1)}%` : '';
// ---------- data for the interactive dashboard (charts/): monthly series and today's make-up, by region ----------
function seriesData() {
  const M0 = '2000-01', months = []; for (let m = M0; m <= CURM; m = addM(m, 1)) months.push(m);
  const ix = Object.fromEntries(months.map((m, i) => [m, i])), keys = ['UK', ...REG_ON];
  const blank = () => Object.fromEntries(keys.map(k => [k, new Array(months.length).fill(0)]));
  const bump = (S, d, f, k2) => { const i = ix[d && d.slice(0, 7)]; if (i == null) return; S.UK[i]++; if (f.region && S[f.region]) S[f.region][i]++; if (k2) (S[k2] ||= new Array(months.length).fill(0))[i]++; };
  const inc = blank(), own = blank(), chn = blank(), chs = blank(), days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
  for (const f of LIVE) {
    bump(inc, f.inc, f);
    const i = f.inc ? ix[f.inc.slice(0, 7)] : null;
    if (i != null) { const t = isLLP(f) ? 'LLPs' : 'Companies'; (inc[t] ||= new Array(months.length).fill(0))[i]++; for (const a of (f.web && f.web.areas) || []) if (AREA_ON.includes(a)) (inc['a:' + a] ||= new Array(months.length).fill(0))[i]++; }
    for (const o of f.own) if (o.kind === 'corporate-entity' && o.since && o.since > '2016-06-30' && f.inc && days(f.inc, o.since) > 60) bump(own, o.since, f);
    for (const c of f.chg) { bump(chn, c.d, f); bump(chs, c.s, f); }
  }
  const trim = (S, from) => { const i = ix[from] || 0; return Object.fromEntries(Object.entries(S).map(([k, v]) => [k, v.slice(i)])); };
  const S = [
    {id:'inc', label:'New law firms', unit:'firms', agg:'sum', from:M0, by:trim(inc, M0), note:'Law firms incorporated each month that are still active today. Firms that have since closed have left the register, so older years read low.', src:'Companies House'},
    {id:'own', label:'Firms bought by a company', unit:'firms', agg:'sum', from:'2016-07', by:trim(own, '2016-07'), note:'Existing law firms that named a company as a new controlling owner (more than 60 days after they were set up).', src:'Companies House: people with significant control'},
  ];
  if (HAS_CHG) { const f0 = '2005-01'; S.push({id:'chn', label:'New borrowing (charges)', unit:'charges', agg:'sum', from:f0, by:trim(chn, f0), note:'Charges registered against law firms: secured loans, overdrafts and guarantees.', src:'Companies House: charges'}, {id:'chs', label:'Borrowing paid off (charges satisfied)', unit:'charges', agg:'sum', from:f0, by:trim(chs, f0), note:'Charges marked as satisfied.', src:'Companies House: charges'}); }
  if (HPI) {
    const A = OFF.hpi.areas, hm = months.filter(m => A['United Kingdom'].m[m]), f0 = hm[0];
    const pick = (j, cut) => Object.fromEntries(keys.map(k => { const a = A[k === 'UK' ? 'United Kingdom' : HPI_NAME[k] || k]; return [k, a ? months.slice(ix[f0]).map(m => m > cut ? null : (a.m[m] || [])[j] ?? null) : null]; }).filter(x => x[1]));
    S.push({id:'sales', label:'Home sales', unit:'sales', agg:'sum', from:f0, by:pick(1, HPI.last), note:'Residential sales registered each month. The latest months rise as sales are registered.', src:'UK House Price Index (HM Land Registry)'}, {id:'price', label:'Average house price', unit:'£', agg:'mean', from:f0, by:pick(0, HPI.lastP), note:'Mix-adjusted average price.', src:'UK House Price Index (HM Land Registry)'});
  }
  if (SRA) {
    const sm = (arr, k) => { const f0 = arr[0].m, v = months.slice(ix[f0]).map(m => { const x = arr.find(y => y.m === m); return x && x[k] != null ? x[k] : null; }); return [f0, v]; };
    const add = (id, label, unit, agg, arr, k, note) => { if (!arr.length || ix[arr[0].m] == null) return; const [f0, v] = sm(arr, k); S.push({id, label, unit, agg, from:f0, by:{UK:v}, note, src:'SRA regulated community statistics', nat:'England and Wales'}); };
    add('sraSol', 'Practising solicitors (SRA)', 'solicitors', 'last', SRA.sol, 'prac', 'Solicitors holding a practising certificate in England and Wales.');
    add('sraFirms', 'Firms regulated by the SRA', 'firms', 'last', SRA.firms, 'total', 'All firms the SRA authorises, by month where published.');
    const fx = S[S.length - 1]; if (fx && fx.id === 'sraFirms') for (const [k, l] of [['inc', 'Companies'], ['llp', 'LLPs'], ['sole', 'Sole practitioners'], ['part', 'Partnerships']]) fx.by[l] = sm(SRA.firms, k)[1];
    add('sraOpen', 'Firms opened (SRA)', 'firms', 'sum', SRA.oc, 'open', 'New firms authorised by the SRA each month.');
    add('sraClosed', 'Firms closed (SRA)', 'firms', 'sum', SRA.oc, 'closed', 'Firms whose SRA authorisation ended each month.');
  }
  // today's make-up: groups that don't overlap, so they can be drawn as a share of the whole
  const emp = f => f.emp == null ? 'Not filed' : f.emp < 5 ? '1 to 4' : f.emp < 10 ? '5 to 9' : f.emp < 25 ? '10 to 24' : f.emp < 50 ? '25 to 49' : f.emp < 250 ? '50 to 249' : '250+';
  const age = f => f.yrs == null ? 'Unknown' : f.yrs < 2 ? 'Under 2 years' : f.yrs < 5 ? '2 to 4 years' : f.yrs < 10 ? '5 to 9 years' : f.yrs < 20 ? '10 to 19 years' : '20 years or more';
  const ownr = f => f.own.some(o => o.kind === 'corporate-entity') ? 'A company' : f.own.length ? 'People' : 'None recorded';
  const stat = f => f.stKey === 'so' ? 'Strike-off proposed' : f.stKey === 'od' ? 'Filings overdue' : 'Active';
  const DIMS = {type:['Legal form', f => isLLP(f) ? 'LLP' : 'Company', ['Company', 'LLP']], size:['Size (employees)', emp, ['1 to 4', '5 to 9', '10 to 24', '25 to 49', '50 to 249', '250+', 'Not filed']], age:['Age', age, ['Under 2 years', '2 to 4 years', '5 to 9 years', '10 to 19 years', '20 years or more', 'Unknown']], owner:['Owned by', ownr, ['People', 'A company', 'None recorded']], status:['Status', stat, ['Active', 'Filings overdue', 'Strike-off proposed']]};
  const comp = {}; for (const k of keys) { const l = k === 'UK' ? LIVE : LIVE.filter(f => f.region === k); comp[k] = Object.fromEntries(Object.entries(DIMS).map(([d, [, fn, order]]) => { const c = {}; for (const f of l) { const v = fn(f); c[v] = (c[v] || 0) + 1; } return [d, order.filter(o => c[o]).map(o => [o, c[o]])]; })); comp[k].n = l.length; }
  const areas = Object.fromEntries(AREA_ON.map(a => [a, AREA[a]]));
  return {updated:ISO, months:[M0, CURM], keys, pop:POP, areas, dims:Object.fromEntries(Object.entries(DIMS).map(([k, v]) => [k, v[0]])), comp, series:S};
}
// ---------- interactive trends dashboard: drawn in the browser by src/charts.js from assets/series.json ----------
function chartsPage() {
  const depth = 1, L = linker(depth), p = 'charts/';
  const seg = (k, opts) => `<div class="cxs" role="group">${opts.map(([v, l]) => `<button type="button" data-set="${k}:${v}">${l}</button>`).join('')}</div>`;
  const body = `<main class="hp bpg">${dhead({kicker:'Dashboard', h1:'UK legal market trends', lede:`Chart and compare ${NAME}’s monthly records with the regulator’s and Land Registry’s: new law firms, takeovers, borrowing, solicitor numbers and home sales, for the UK and each region, with a trend projection. Every view can be shared and downloaded.`})}
<div class="wrap"><div class="cx cxload" id="cx">
<section class="card cxmain"><header class="cxh"><h2 id="cxtitle" style="font-size:16px">Loading…</h2><span class="cxhb"><button type="button" class="chip" id="cxview" aria-pressed="false">Show table</button><a class="chip" id="cxcsv" href="#" download>Download CSV</a></span></header>
<div class="cxleg" id="cxleg"></div>
<div class="cxplot"><div id="cxtrend" class="cxtrend"></div><div class="cxtip" id="cxtip" role="status" hidden></div><div id="cxtbl" class="tblw cxtbl" hidden></div></div>
<div class="cxkpis" id="cxkpi"></div>
<p class="src cxnote" id="cxnote"></p></section>
<div class="cxrow">
<section class="card"><header><h2 style="font-size:16px" id="cxregh">Regions compared</h2></header><p class="cxhint" style="margin:0 16px 8px">Tap a region to add it to the chart above.</p><div class="cxregs" id="cxreg"></div></section>
<section class="card"><header class="cxh"><h2 style="font-size:16px">What law firms look like</h2></header><div class="cxctl"><label class="cxf"><span>Split by</span><select id="cxdim"></select></label><label class="cxf"><span>Where</span><select id="cxrg"></select></label></div><div class="cxpie" id="cxpie"></div><p class="src" style="padding:0 16px 14px">Active law firm companies and LLPs today, from Companies House.</p></section>
</div>
<noscript><p class="card" style="padding:16px">This dashboard needs JavaScript. The same figures are on the <a href="${L('research/')}">research page</a> and in our <a href="${L('data/')}">datasets</a>.</p></noscript>
</div></div></main>`;
  const op = h => h.replace('<details class="sacc">', '<details class="sacc" open>');
  const sel = (k, l, opts) => `<label class="cxf"><span>${l}</span><select data-sel="${k}">${opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`;
  const ctl = `<div class="xf xfs cxside">
<label class="cxf"><span>Measure</span><select id="cxm"></select></label>
${sel('range', 'Period', [['1y', 'Last year'], ['3y', 'Last 3 years'], ['5y', 'Last 5 years'], ['10y', 'Last 10 years'], ['all', 'All years']])}
${sel('per', 'Group by', [['m', 'Month'], ['q', 'Quarter'], ['y', 'Year']])}
${sel('mode', 'Show', [['v', 'Values'], ['pc', 'Per 100,000 people'], ['idx', 'Index (first period = 100)']])}
<div class="cxf"><span>Chart</span>${seg('type', [['line', 'Line'], ['bar', 'Bars']])}</div>
<div class="cxf"><span>Projection</span>${seg('fc', [['true', 'On'], ['false', 'Off']])}</div></div>`;
  const side = ['Chart', op(acc('chart', 'Chart settings', ctl)) + op(acc('pin', 'Compare', `<div class="xf xfs cxside"><div class="cxkeys" id="cxk"></div></div>`)) + acc('grid', 'Dashboards', `<nav class="cxnav">${[['charts/', 'Trends and forecasts'], ['insights/', 'Market overview'], ['regions/', 'Regions'], ['index/', 'Market Monitor'], ['research/', 'Market research'], ['rankings/', 'Rankings']].map(([u, t]) => `<a href="${L(u)}"${u === p ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`)];
  return page({dash:true, side, p, depth, title:'UK legal market trends dashboard: charts, comparisons and forecasts', desc:'Interactive charts of new UK law firms, takeovers, borrowing, solicitor numbers and home sales by region, with trend projections, table view and CSV download.', active:'insights', body, crumbs:[['Trends dashboard']],
    scripts:`<script>window.CHARTS={data:'${L('assets/series.json')}'}</script><script src="${L('assets/charts.js')}" defer></script>`});
}
// ---------- paid reports: coming soon, with register-interest links (no accounts or checkout yet) ----------
const REPORTS = [
  {s:'uk-legal-market', t:'UK Legal Market Report', price:395, sub:'The whole UK law firm market in one report',
    pts:['Firms by region, town, legal form and size, with firms per 100,000 people', 'New firms, closures and entry rates, month by month', 'Ownership, groups and consolidation', 'Accounts benchmarks: headcount, net assets and growth', 'Borrowing secured on law firms and who lends', 'Published fees by service and region', 'The regulator’s figures and a trend outlook'], bars:() => RESEARCH.regs.filter(x => x.per).sort((a, z) => z.per - a.per).slice(0, 5).map(x => x.per)},
  {s:'ireland-legal-market', t:'Ireland Legal Market Report', price:295, sub:'Law firms in the Republic of Ireland', ie:true,
    pts:['Firms by county, legal form and age', 'New firms and closures', 'Ownership and groups', 'Published fees where firms show them', 'How Ireland compares with Northern Ireland and the UK'], bars:() => [8, 5, 4, 3, 2]},
  {s:'uk-conveyancing-market', t:'UK Conveyancing Market', price:295, sub:'Conveyancing firms set against the housing market',
    pts:['Conveyancing firms by region and town', 'Home sales and prices by region (Land Registry)', 'Home sales per conveyancing firm', 'Published conveyancing fees by region and price band', 'New entrants, groups and takeovers'], bars:() => RESEARCH.regs.filter(x => x.perConv).sort((a, z) => z.perConv - a.perConv).slice(0, 5).map(x => x.perConv)},
  {s:'uk-personal-injury-market', t:'UK Personal Injury Market', price:245, sub:'Personal injury and clinical negligence firms',
    pts:['Personal injury firms by region and size', 'Ownership, groups and outside investment', 'Accounts benchmarks for the biggest firms', 'New entrants and firms leaving the market', 'Borrowing secured on personal injury firms'], bars:() => REG_ON.map(r => (AREA_FIRMS.injury || []).filter(f => f.region === r).length).sort((a, z) => z - a).slice(0, 5)},
  {s:'uk-law-firm-growth-rankings', t:'UK Law Firm Growth & Rankings', price:195, sub:'Who is growing, who is biggest and who is new',
    pts:['Largest firms by headcount and net assets', 'Fastest-growing firms on filed accounts', 'New law firms of the year', 'Biggest groups and acquirers', 'Leaders in every region', 'Full ranked tables as a spreadsheet'], bars:() => RANKS.defs[0].list.slice(0, 5).map(f => f.emp)},
];
// ---------- Guides: long-form sourced articles (guides.mjs) ----------
const GUIDES = makeGuides({NAME, gb, esc, LIVE, isLLP, SRA, pctOf, ISO, L:linker(2)});
const guidePath = g => `guides/${g.s}/`;
const longDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric', timeZone:'UTC'});
function guidePage(g) {
  const depth = 2, L = linker(depth), p = guidePath(g);
  const body = `<main class="hp bpg">${dhead({kicker:'Guide', h1:esc(g.h1), lede:esc(g.lede)})}
<div class="wrap"><article class="about gart"><p class="gmeta">By ${NAME} \u00B7 Written from official sources and our own records</p>${g.body}
<nav class="gmore" aria-label="More guides"><h2>More guides</h2><ul>${GUIDES.filter(x => x !== g).map(x => `<li><a href="${L(guidePath(x))}">${esc(x.title)}</a></li>`).join('')}<li><a href="${L('guides/')}">All guides</a></li></ul></nav></article></div></main>`;
  const side = ['On this page', sideList(L, p, 'On this page', g.toc.map(([id, t]) => ['#' + id, t]))];
  const ld = [{'@context':'https://schema.org', '@type':'Article', headline:g.title, description:g.desc, datePublished:g.pub, dateModified:ISO, inLanguage:'en-GB', author:{'@id':ORG_ID}, publisher:{'@id':ORG_ID}, mainEntityOfPage:SITE + '/' + p}];
  return page({dash:true, side, p, depth, title:g.title, desc:g.desc, active:'data', body, ld, type:'article', crumbs:[['Guides', 'guides/'], [g.h1]]});
}
// ---------- site search index: pages, services, towns, practice areas, research (assets/pages.json) ----------
function pagesIndex() {
  const SVC_KW = {conveyancing:'conveyancing conveyancer buying selling house home property remortgage purchase sale', probate:'probate estate administration executor grant inheritance', wills:'will wills lpa lasting power attorney', 'hourly-rates':'hourly rate rates per hour charge out', employment:'employment settlement agreement tribunal', motoring:'motoring speeding drink driving offence', immigration:'immigration visa', 'debt-recovery':'debt recovery collection unpaid invoice'};
  const AREA_KW = {conveyancing:'conveyancing conveyancer property house', family:'family divorce separation children', wills:'wills probate estate', trusts:'trusts private client', injury:'personal injury accident claim', clinneg:'clinical medical negligence', employment:'employment', immigration:'immigration visa', crime:'criminal crime defence', commercial:'commercial business corporate', comprop:'commercial property', disputes:'disputes litigation', housing:'housing landlord tenant', mental:'mental health', debt:'debt recovery'};
  const towns = TOWN_LIST.filter(([t]) => TOWN_PAGED.has(t)).map(([t, l]) => [t, townPath(t), l.length]);
  const ti = new Map(towns.map(([t], i) => [t, i]));
  const areas = AREA_ON.filter(k => AREA_PAGED.has(k)).map(k => [k, areaNoun(k), pracPath(k), AREA_KW[k] || AREA[k].toLowerCase()]);
  const ai = new Map(areas.map(([k], i) => [k, i]));
  const prac = [...PRAC_PAGED].map(x => x.split('|')).filter(([k, t]) => ai.has(k) && ti.has(t)).map(([k, t]) => [ai.get(k), ti.get(t), pracPath(k, t)]);
  const svc = PSEC_ON.map(x => [x.h, pricePath(x.s), (SVC_KW[x.s] || x.short.toLowerCase()) + ' fees fee prices price cost costs charge']);
  const pages = [
    ['Dashboard', 'Overview', 'insights/', 'dashboard overview market'], ['Trends and forecasts', 'Overview', 'charts/', 'trends charts forecast growth'], ['Regions', 'Overview', 'regions/', 'regions regional'],
    ...REG_ON.map(r => [r, 'Region', regPath(r), 'region ' + r.toLowerCase()]),
    ['Law firm directory', 'Directory', 'directory/', 'directory all firms list'], ['Data Explorer', 'Directory', 'explorer/', 'explorer filter export data'], ['Compare firms', 'Directory', 'explorer/?view=compare', 'compare'],
    ['Published legal fees', 'Pricing', 'pricing/', 'pricing fees prices cost transparency'], ['Market moves', 'Intelligence', 'changes/', 'market moves changes new firms renames'], ['Who’s buying law firms', 'Intelligence', 'consolidation/', 'consolidation acquisitions buyers takeovers mergers groups'], ['How law firms borrow', 'Intelligence', 'borrowing/', 'borrowing charges lenders debt finance'], ['The UK legal workforce', 'Talent', 'talent/', 'talent hiring jobs careers headcount employees staff workforce sqe lpc training contract qualify'],
    ['Rankings', 'Intelligence', 'rankings/', 'rankings top biggest largest'], ...RANKS.defs.filter(x => x.list.length).map(x => [x.h || x.short, 'Ranking', rkPath(x.s), 'ranking top ' + (x.short || '').toLowerCase()]),
    ['Market Monitor', 'Research', 'index/', 'market monitor index monthly'], ['Market research', 'Research', 'research/', 'research statistics regional scorecard'], ['Reports', 'Research', 'reports/', 'reports report'],
    ...GUIDES.map(g => [g.title, 'Guide', guidePath(g), 'guide ' + g.title.toLowerCase()]), ['Datasets', 'Data', 'data/', 'datasets data download csv'], ['API & MCP', 'Data', 'api/', 'api mcp developers'], ['About the data', 'Data', 'about/', 'about method sources'],
  ];
  return {towns, areas, prac, svc, pages};
}
function guidesIndex() {
  const depth = 1, L = linker(depth), p = 'guides/';
  const cards = GUIDES.map(g => `<article class="hcard gcard"><div class="hct"><h3><a href="${L(guidePath(g))}">${esc(g.title)}</a></h3><p>${esc(g.lede)}</p><a class="gread" href="${L(guidePath(g))}">Read the guide →</a></div></article>`).join('');
  const body = `<main class="hp bpg">${dhead({kicker:'Guides', h1:'Guides to the UK legal market', lede:`Plain-English guides to how law firms are regulated, counted and checked, built from official sources and ${NAME}’s own records. Every figure is sourced.`})}
<div class="wrap"><div class="tfull"><div class="rgrid">${cards}</div></div></div></main>`;
  const side = ['Guides', sideList(L, p, 'Guides', GUIDES.map(g => [guidePath(g), g.h1]))];
  return page({dash:true, side, p, depth, title:'Guides to UK law firms: regulation, numbers and checks', desc:'Sourced, plain-English guides to the UK legal market: how to check a solicitor is regulated, how many law firms there are, and more.', active:'data', body, crumbs:[['Guides']]});
}
function reportsPage() {
  const depth = 1, L = linker(depth), p = 'reports/', yr = +ISO.slice(0, 4) + 1;
  const ask = (t, what) => `mailto:${EMAIL}?subject=${encodeURIComponent(`${what}: ${t}`)}&body=${encodeURIComponent(`I'd like to hear when the ${t} is available.\n\nName:\nOrganisation:\nWhat I'd use it for:\n`)}`;
  const cover = r => { const v = r.bars().filter(x => x > 0), m = Math.max(...v, 1); return `<div class="rcov"><span class="rck">${NAME} · ${yr}</span><b>${esc(r.t.replace(/ Report$/, ''))}</b><div class="rcb">${(v.length ? v : [5, 4, 3, 2, 1]).map(x => `<i style="height:${(x / m * 100).toFixed(0)}%"></i>`).join('')}</div></div>`; };
  const cards = REPORTS.map(r => `<article class="hcard rcard" id="${r.s}"><div class="hct"><span class="rsoon">Coming soon</span><h3>${esc(r.t)}</h3><p>${esc(r.sub)}${r.ie ? '. Our Irish coverage is being built now.' : '.'}</p><ul class="rpts">${r.pts.map(x => `<li>${esc(x)}</li>`).join('')}</ul><div class="rbuy"><span class="rpr">£${r.price}<small>single licence</small></span><a class="chip" href="${ask(r.t, 'Report interest')}">Register interest</a></div></div><div class="mk" aria-hidden="true">${cover(r)}</div></article>`).join('');
  const body = `<main class="hp bpg">${dhead({kicker:'Reports', h1:'UK legal market reports', lede:`In-depth reports built from ${NAME}’s records of ${gb(LIVE.length)} law firms, the regulator’s figures and Land Registry data, written for law firms, lenders, investors, recruiters and suppliers. The first five are in preparation.`})}
<div class="wrap"><div class="tfull"><div class="rgrid">${cards}</div>
<section class="card" id="licences"><header><h2 style="font-size:16px">Licences</h2></header><div class="rlic">
<div><h3>Single licence</h3><p>For one person. The price shown on each report.</p></div>
<div><h3>Team licence</h3><p>Share a report with colleagues across your organisation’s internal systems.</p><a href="${ask('Team licence', 'Licence enquiry')}">Ask about team licences →</a></div>
<div><h3>Commercial and data licence</h3><p>Use the figures in your own products, client work or presentations, with the underlying data.</p><a href="${ask('Commercial licence', 'Licence enquiry')}">Ask about commercial licences →</a></div>
</div></section>
<section class="card"><header><h2 style="font-size:16px">More to follow</h2></header><div class="about" style="padding:0 16px 16px"><p>Regional reports (London, the North West, Scotland and others) and specialist reports on areas such as family, immigration and wills will follow as our records build up. <a href="${ask('Regional or specialist report', 'Report suggestion')}">Tell us what you’d want covered →</a></p><p class="mute">In the meantime, our <a href="${L('research/')}">market research</a>, <a href="${L('rankings/')}">rankings</a> and <a href="${L('charts/')}">trends dashboard</a> are free.</p></div></section>
</div></div></main>`;
  const side = ['Reports', sideList(L, p, 'Reports', [...REPORTS.map(r => [p + '#' + r.s, r.t]), [p + '#licences', 'Licences']])];
  return page({dash:true, side, p, depth, title:'UK legal market reports: market, conveyancing, personal injury and rankings', desc:'Upcoming UK legal market reports from SolicitorData: the UK and Irish legal markets, conveyancing, personal injury, and law firm growth and rankings. Register interest.', active:'data', body, crumbs:[['Reports']]});
}

// ---------- Research: original datasets SolicitorData builds by combining its sources ----------
// Population: HM Treasury Country and regional analysis, November 2026 (ONS, NRS and NISRA mid-2025 estimates), thousands
const POP = {'North East':2763, 'North West':7773, 'Yorkshire and the Humber':5672, 'East Midlands':5086, 'West Midlands':6206, 'East of England':6614, 'London':9123, 'South East':9692, 'South West':5907, 'Scotland':5546, 'Wales':3175, 'Northern Ireland':1928};
const POP_SRC = ['HM Treasury Country and regional analysis, November 2026 (ONS, NRS and NISRA mid-2025 estimates)', 'https://www.gov.uk/government/statistics/country-and-regional-analysis-2026/country-and-regional-analysis-november-2026'];
const RS_MIN = 40; // smallest group a share is shown for
const latestFin = f => [...f.fin].reverse().find(x => x.net != null || x.nca != null) || null;
const RESEARCH = (() => {
  const grp = l => {
    const fin = l.map(latestFin).filter(Boolean), net = fin.filter(x => x.net != null), nca = fin.filter(x => x.nca != null);
    return {n:l.length, age:yrsMed(l), llp:pctOf(l.filter(isLLP).length, l.length), corp:pctOf(l.filter(f => f.own.some(o => o.kind === 'corporate-entity')).length, l.length),
      web:pctOf(l.filter(f => f.web).length, l.length), price:pctOf(l.filter(f => PRICED.includes(f)).length, l.length), chg:pctOf(l.filter(f => f.charges > 0).length, l.length),
      od:pctOf(l.filter(f => f.stKey === 'od').length, l.length), so:pctOf(l.filter(f => f.stKey === 'so').length, l.length), young:pctOf(l.filter(f => f.yrs != null && f.yrs < 3).length, l.length),
      finN:fin.length, negNet:net.length >= RS_MIN ? pctOf(net.filter(x => x.net < 0).length, net.length) : null, negNca:nca.length >= RS_MIN ? pctOf(nca.filter(x => x.nca < 0).length, nca.length) : null};
  };
  const regs = REGIONS.filter(r => POP[r]).map(r => { const l = LIVE.filter(f => f.region === r), h = HPI && HPI.area(r), conv = AREA_FIRMS.conveyancing.filter(f => f.region === r).length; return {r, pop:POP[r], per:l.length / POP[r] * 100, residents:Math.round(POP[r] * 1000 / Math.max(l.length, 1)), sales:h ? h.sales : null, sales0:h ? h.sales0 : null, hp:h ? h.price : null, pchg:h ? h.chg : null, conv, perConv:h && conv >= 10 ? Math.round(h.sales / conv) : null, ...grp(l)}; });
  const popUK = Object.values(POP).reduce((s, v) => s + v, 0), inReg = LIVE.filter(f => POP[f.region]);
  const hu = HPI && HPI.uk, convUK = AREA_FIRMS.conveyancing.length;
  const uk = {r:'United Kingdom', pop:popUK, per:inReg.length / popUK * 100, residents:Math.round(popUK * 1000 / inReg.length), sales:hu ? hu.sales : null, sales0:hu ? hu.sales0 : null, hp:hu ? hu.price : null, pchg:hu ? hu.chg : null, conv:convUK, perConv:hu ? Math.round(hu.sales / convUK) : null, ...grp(LIVE)};
  // practice area mix: share of firms with a website naming each area, by region, against the UK
  const WEB = LIVE.filter(f => f.web && (f.web.areas || []).length), areas = AREA_KEYS.map(k => [k, pctOf(WEB.filter(f => f.web.areas.includes(k)).length, WEB.length)]).filter(([, v]) => v >= 5).sort((a, z) => z[1] - a[1]).slice(0, 10).map(x => x[0]);
  const mix = REG_ON.map(r => { const l = WEB.filter(f => f.region === r); return [r, l.length, Object.fromEntries(areas.map(k => [k, l.length >= RS_MIN ? l.filter(f => f.web.areas.includes(k)).length / l.length * 100 : null]))]; });
  const mixUK = Object.fromEntries(areas.map(k => [k, WEB.filter(f => f.web.areas.includes(k)).length / WEB.length * 100]));
  // cohorts: active firms by year incorporated
  const Y = +ISO.slice(0, 4), years = Array.from({length:26}, (_, i) => Y - 25 + i);
  const cohort = years.map(y => [y, LIVE.filter(f => f.inc && +f.inc.slice(0, 4) === y)]);
  // size: employees where filed
  const E = LIVE.filter(f => f.emp != null), bands = [['1 to 4', 1, 4], ['5 to 9', 5, 9], ['10 to 24', 10, 24], ['25 to 49', 25, 49], ['50 to 249', 50, 249], ['250 or more', 250, 1e9]].map(([l, a, z]) => [l, E.filter(f => f.emp >= a && f.emp <= z).length]);
  const empAll = E.reduce((s, f) => s + f.emp, 0), top = [...E].sort((a, z) => z.emp - a.emp), topShare = n => pctOf(top.slice(0, n).reduce((s, f) => s + f.emp, 0), empAll);
  return {regs, uk, areas, mix, mixUK, WEB, cohort, E, bands, empAll, topShare};
})();
const pc = v => v == null ? '—' : v + '%';
function researchCsv() {
  const R = RESEARCH, head = ['Region', 'Population (thousands, mid-2025)', 'Law firms', 'Firms per 100,000 residents', 'Residents per firm', 'Median firm age (years)', 'LLPs %', 'Company-owned %', 'Under 3 years old %', 'Website found %', 'Publish prices %', 'Outstanding charge %', 'Filings overdue %', 'Strike-off proposed %', 'Firms with accounts figures', 'Negative net assets %', 'Negative net current assets %', 'Home sales, last 12 months', 'Average house price', 'House price change, 12 months %', 'Conveyancing firms found', 'Home sales per conveyancing firm'];
  const row = x => [x.r, x.pop, x.n, x.per.toFixed(1), x.residents, x.age, x.llp, x.corp, x.young, x.web, x.price, x.chg, x.od, x.so, x.finN, x.negNet ?? '', x.negNca ?? '', x.sales ?? '', x.hp ?? '', x.pchg == null ? '' : x.pchg.toFixed(1), x.conv, x.perConv ?? ''];
  return [head, ...R.regs.map(row), row(R.uk)].map(r => r.map(v => /[",]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v).join(',')).join('\n') + '\n';
}
function researchPage() {
  const depth = 1, L = linker(depth), p = 'research/', R = RESEARCH, UK = R.uk;
  const byPer = [...R.regs].sort((a, z) => z.per - a.per), hi = byPer[0], lo = byPer[byPer.length - 1];
  const rr = (key, fmt = v => v + '%') => { const rows = R.regs.filter(x => x[key] != null).sort((a, z) => z[key] - a[key]).map(x => [x.r, x[key], L(regPath(x.r)), fmt(x[key])]); return barRows(rows, {max:Math.max(...rows.map(r => r[1]), 1)}); };
  const access = barRows(byPer.map(x => [x.r, x.per, L(regPath(x.r)), x.per.toFixed(1)]), {max:hi.per});
  const cohortChart = colChart('Active law firms by year incorporated', R.cohort.map(([y, l]) => [String(y), l.length, `<b>${gb(l.length)}</b> active firms incorporated in ${y}`]), {every:5});
  const mixHead = `<tr><th scope="col">Region</th>${R.areas.map(k => `<th scope="col">${esc(AREA[k])}</th>`).join('')}</tr>`;
  const cell = (v, u) => { if (v == null) return '<td class="rmx">—</td>'; const q = v / u, t = q >= 1.15 ? ' rhi' : q <= 0.85 ? ' rlo' : ''; return `<td class="rmx${t}" title="${Math.round(v)}% against ${Math.round(u)}% across the UK">${Math.round(v)}%</td>`; };
  const mixRows = R.mix.map(([r, n, m]) => `<tr><td><a class="bn" href="${L(regPath(r))}">${esc(r)}</a><small>${gb(n)} firms</small></td>${R.areas.map(k => cell(m[k], R.mixUK[k])).join('')}</tr>`).join('') + `<tr class="rtot"><td>United Kingdom<small>${gb(R.WEB.length)} firms</small></td>${R.areas.map(k => `<td class="rmx">${Math.round(R.mixUK[k])}%</td>`).join('')}</tr>`;
  const scHead = ['Region', 'Firms', 'Per 100k people', 'Median age', 'LLPs', 'Company-owned', 'Website', 'Publish prices', 'Charge', 'Overdue', 'Negative net assets'];
  const scRow = (x, tot) => `<tr${tot ? ' class="rtot"' : ''}><td>${tot ? esc(x.r) : `<a class="bn" href="${L(regPath(x.r))}">${esc(x.r)}</a>`}</td><td>${gb(x.n)}</td><td>${x.per.toFixed(1)}</td><td>${x.age ?? '—'} yrs</td><td>${pc(x.llp)}</td><td>${pc(x.corp)}</td><td>${pc(x.web)}</td><td>${pc(x.price)}</td><td>${pc(x.chg)}</td><td>${pc(x.od)}</td><td>${pc(x.negNet)}</td></tr>`;
  const negNetUK = UK.negNet, sizeTot = R.bands.reduce((s, b) => s + b[1], 0);
  const cards = [
    ins('access', 'Access', 'Law firms per 100,000 residents', `How many law firms each region has for its population. ${esc(hi.r)} has the most (${hi.per.toFixed(1)}), ${esc(lo.r)} the fewest (${lo.per.toFixed(1)}): one firm for every ${gb(lo.residents)} people, against one for every ${gb(UK.residents)} across the UK.`, access, `Firms by registered office; population from <a href="${POP_SRC[1]}" rel="noopener">${esc(POP_SRC[0])}</a>. A firm counts once, wherever it has offices.`),
    ins('cohorts', 'Cohorts', 'When today’s firms were founded', `Active law firms by the year they were incorporated. ${pctOf(LIVE.filter(f => f.yrs != null && f.yrs < 5).length, LIVE.length)}% of firms on the register are under five years old.`, cohortChart, 'Dissolved companies leave the register, so older years count only the firms that survived. Many older practices incorporated after trading as partnerships.'),
    ins('young', 'New entrants', 'Share of firms under three years old', 'Where new law firms are being set up, as a share of each region’s firms.', rr('young'), 'By incorporation date on the Companies House register.'),
    ins('size', 'Size', 'How big UK law firms are', `${gb(R.E.length)} firms have filed a headcount. The 10 biggest employ ${R.topShare(10)}% of all staff at those firms, and the 100 biggest ${R.topShare(100)}%.`, barRows(R.bands.map(([l, v]) => [l + ' staff', v, null, `${pctOf(v, sizeTot)}%`])), 'Average employees in the latest filed accounts. Micro-entities don’t have to file a headcount, so small firms are under-counted.'),
    ins('owned', 'Ownership', 'Company-owned firms by region', 'Share of firms with a company, rather than people, among its owners: a sign of group and investor ownership.', rr('corp'), `From people with significant control filings. <a href="${L('consolidation/')}">Who’s buying law firms →</a>`),
    ins('digital', 'Transparency', 'Price transparency by region', 'Share of each region’s firms that publish fees on their own website.', rr('price'), `Read from firms’ websites. <a href="${L('pricing/')}">Published prices →</a>`),
    ins('health', 'Health indicators', 'Negative net assets by region', `Share of firms whose latest accounts show liabilities above assets (${pc(negNetUK)} across the UK). Common in young firms and LLPs that pay out all profit, so it isn’t a verdict on any firm.`, rr('negNet'), `Only firms whose accounts figures we’ve read (${gb(UK.finN)}); regions with fewer than ${RS_MIN} left out. Firms aren’t named here.`),
    ins('overdue', 'Health indicators', 'Filings overdue by region', 'Share of firms with accounts or a confirmation statement past its deadline on the register.', rr('od'), `${pc(UK.so)} of UK firms have been proposed for strike-off.`),
  ];
  // official figures alongside our own
  const off = [], prop = [];
  if (SRA) {
    const S = SRA, s1 = S.sol[S.sol.length - 1], s0 = S.ago(S.sol, s1.m), f1 = S.firms[S.firms.length - 1], f0 = S.ago(S.firms, f1.m), fFirst = S.firms[0];
    const yearly = (ser, key) => { const mo = ser[ser.length - 1].m.slice(5); const by = {}; for (const x of ser) if (x[key] != null) by[x.m.slice(0, 4)] = x.m.slice(5) === mo || !by[x.m.slice(0, 4)] || by[x.m.slice(0, 4)].m.slice(5) !== mo ? x : by[x.m.slice(0, 4)]; return Object.values(by).sort((a, z) => a.m < z.m ? -1 : 1); };
    const sy = yearly(S.sol, 'prac'), fy = yearly(S.firms, 'total');
    off.push(ins('sra-sol', 'SRA', 'Practising solicitors in England and Wales', `${gb(s1.prac)} solicitors held a practising certificate in ${mLabel(s1.m)}${s0 ? `, ${chg(s1.prac, s0.prac)} on a year earlier` : ''}. ${gb(s1.roll)} are on the roll.`, colChart('Practising solicitors', sy.map(x => [x.m.slice(0, 4), x.prac, `<b>${gb(x.prac)}</b> practising solicitors, ${mLabel(x.m)}`]), {every:3}), `From the <a href="${SRA_SRC}" rel="noopener">SRA’s regulated community statistics</a>. Each year shows ${esc(mLabel(s1.m).split(' ')[0])} or the nearest month published.`));
    const types = [['Incorporated companies', f1.inc], ['LLPs', f1.llp], ['Sole practitioners', f1.sole], ['Partnerships', f1.part], ['Other', f1.other]].filter(x => x[1]);
    off.push(ins('sra-firms', 'SRA', 'Firms regulated by the SRA', `${gb(f1.total)} firms in ${mLabel(f1.m)}${f0 ? `, ${chg(f1.total, f0.total)} on a year earlier` : ''}, against ${gb(fFirst.total)} in ${mLabel(fFirst.m)}. Sole practitioners have fallen from ${pctOf(fFirst.sole, fFirst.total)}% of firms to ${pctOf(f1.sole, f1.total)}%.`, shareBar(types, f1.total) + colChart('Regulated firms', fy.map(x => [x.m.slice(0, 4), x.total, `<b>${gb(x.total)}</b> firms, ${mLabel(x.m)}`]), {every:4}), 'Firms the SRA authorises in England and Wales, by legal form.'));
    if (S.oc.length >= 6) {
      const last12 = S.oc.slice(-12), o = last12.reduce((a, x) => a + (x.open || 0), 0), c = last12.filter(x => x.closed != null), cl = c.reduce((a, x) => a + x.closed, 0);
      off.push(ins('sra-oc', 'SRA', 'Firms opening and closing', `In the 12 months to ${mLabel(last12[last12.length - 1].m)}, ${gb(o)} firms opened${c.length ? ` and ${gb(cl)} closed${c.length < 12 ? ` (closures for ${c.length} months; the latest aren’t published yet)` : ''}` : ''}.`, `<div class="ocg"><p class="ocl">Firms opened</p>${colChart('Opened', S.oc.slice(-24).map(x => [shortM(x.m), x.open || 0, `<b>${gb(x.open || 0)}</b> firms opened, ${mLabel(x.m)}`]), {every:6, hiLast:false})}<p class="ocl">Firms closed</p>${colChart('Closed', S.oc.slice(-24).filter(x => x.closed != null).map(x => [shortM(x.m), x.closed, `<b>${gb(x.closed)}</b> firms closed, ${mLabel(x.m)}`]), {every:6, hiLast:false})}</div>`, 'SRA-authorised firms, by month.'));
    }
    if (S.clos) { const r = S.clos[0]; off.push(ins('sra-why', 'SRA', 'Why firms close', `The ${gb(r.total)} firm closures from ${esc(r.label.replace(' to ', ' to '))}, by reason.`, shareBar(r.vals.filter(v => v[1]).sort((a, z) => z[1] - a[1]), r.total), 'Ceasing to practise includes retirement. A change of status is usually a firm moving to a new legal form.')); }
    if (S.adm) { const [a1, a0] = S.adm, top = v => { const s = [...v.vals].filter(x => x[1]).sort((a, z) => z[1] - a[1]), k = s.slice(0, 3), rest = s.slice(3).reduce((t, x) => t + x[1], 0); return [...k.map(([h, n]) => [h.replace(/ followed by .*/, '').replace(/\s*\(.*?\)|&.*$/g, '').trim(), n]), ...(rest ? [['Other routes', rest]] : [])]; };
      const sq = v => (v.vals.find(x => /^SQE$/i.test(x[0])) || [0, 0])[1];
      off.push(ins('sra-adm', 'SRA', 'How new solicitors qualify', `${gb(a1.total)} solicitors were admitted from ${esc(a1.label)}. ${a0 ? `The Solicitors Qualifying Exam route grew from ${pctOf(sq(a0), a0.total)}% to ${pctOf(sq(a1), a1.total)}% of admissions on the year before.` : ''}`, shareBar(top(a1), a1.total), 'SQE replaced the Legal Practice Course route from September 2021, with transitional arrangements.')); }
    off.push(ins('sra-vs', 'Coverage', 'Two ways to count law firms', `The SRA counts ${gb(f1.total)} firms it regulates in England and Wales. ${NAME} tracks ${gb(LIVE.length)} companies and LLPs on Companies House across the UK.`, kv([['SRA-regulated firms', gb(f1.total)], ['of which companies and LLPs', gb(f1.inc + f1.llp)], ['of which sole practitioners and partnerships', gb(f1.sole + f1.part)], [`${NAME}: law firm companies and LLPs`, gb(LIVE.length)], ['of which in England and Wales', gb(LIVE.filter(f => f.nation === 'England' || f.nation === 'Wales').length)]]), `The two don’t match one for one: Companies House also holds holding and service companies, firms regulated by other bodies and firms in Scotland and Northern Ireland, while sole practitioners and partnerships aren’t companies.`));
  }
  if (HPI) {
    const H = HPI, rs = R.regs.filter(x => x.sales), period = `${mLabel(H.cur[0])} to ${mLabel(H.cur[H.cur.length - 1])}`;
    prop.push(ins('sales', 'Land Registry', 'Home sales by region', `${gb(UK.sales)} homes sold across the UK in the 12 months from ${period}${UK.sales0 ? `, ${chg(UK.sales, UK.sales0)} on the 12 months before` : ''}. The latest three months are left out while sales are still being registered.`, barRows(rs.sort((a, z) => z.sales - a.sales).map(x => [x.r, x.sales, L(regPath(x.r)), gb(x.sales)])), `From the <a href="${HPI_SRC}" rel="noopener">UK House Price Index</a> (HM Land Registry, Registers of Scotland, LPS Northern Ireland). Recent months are revised up as sales are registered.`));
    prop.push(ins('uksales', 'Land Registry', 'Home sales each month', `Monthly UK home sales to ${mLabel(H.last)}.`, colChart('UK home sales', H.monthly.map(([m, v]) => [shortM(m), v || 0, `<b>${gb(v || 0)}</b> sales, ${mLabel(m)}`]), {every:6}), 'Sales are counted when registered, so the latest months will rise.'));
    const pc2 = R.regs.filter(x => x.perConv);
    prop.push(ins('perconv', 'Conveyancing', 'Home sales per conveyancing firm', `Home sales in the last 12 months for each conveyancing firm we’ve found in the region: a rough measure of how much work there is to go round. ${gb(UK.perConv)} across the UK.`, barRows(pc2.sort((a, z) => z.perConv - a.perConv).map(x => [x.r, x.perConv, L(regPath(x.r)), gb(x.perConv)])), `Conveyancing firms are those naming it on their website (${gb(UK.conv)} found), so true numbers are higher and the measure is best read between regions. Online conveyancers work across regions.`));
    prop.push(ins('hprice', 'Land Registry', 'Average house price by region', `The UK average was ${gbp(UK.hp)} in ${mLabel(H.lastP)}${UK.pchg != null ? `, ${UK.pchg >= 0 ? 'up' : 'down'} ${Math.abs(UK.pchg).toFixed(1)}% on a year earlier` : ''}.`, barRows(R.regs.filter(x => x.hp).sort((a, z) => z.hp - a.hp).map(x => [x.r, x.hp, L(regPath(x.r)), `${gbp(x.hp)}${x.pchg != null ? ` (${x.pchg >= 0 ? '+' : '−'}${Math.abs(x.pchg).toFixed(1)}%)` : ''}`])), 'Average price from the UK House Price Index, with the change on 12 months earlier.'));
  }
  const nav = [['#scorecard', 'Regional scorecard'], ...cards.map(c => { const m = c.match(/id="([a-z-]+)"[\s\S]*?<h2>([\s\S]*?)<\/h2>/); return ['#' + m[1], m[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;|’/g, '’')]; }), ['#mix', 'Practice area mix'], ...(off.length ? [['#regulated', 'The regulated market (SRA)']] : []), ...(prop.length ? [['#property', 'Home sales and conveyancing']] : []), ['#method', 'Method and sources']];
  const body = `<main class="hp bpg">${dhead({kicker:'Research', h1:'UK legal market research', lede:`Original figures ${NAME} builds by joining the Companies House register, firms’ own websites and accounts with official population, SRA and Land Registry statistics: access, new entrants, size, ownership, transparency and financial health, region by region.`, stats:[[UK.per.toFixed(1), 'Firms per 100k people'], ...(SRA ? [[gb(SRA.sol[SRA.sol.length - 1].prac), 'Practising solicitors (SRA)']] : [[gb(UK.residents), 'Residents per firm']]), [`${UK.young}%`, 'Under 3 years old'], [`${UK.age} yrs`, 'Median firm age']]})}
<div class="wrap ins-w">
<section class="card" id="scorecard"><header><h2 style="font-size:16px">Regional scorecard</h2><a class="chip rdl" href="${L('research/regional-scorecard.csv')}" download>Download CSV</a></header><div class="tblw"><table class="tbl lawt rsc"><thead><tr>${scHead.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${R.regs.map(x => scRow(x)).join('')}${scRow(UK, true)}</tbody></table></div><p class="src" style="padding:0 16px 14px">Shares are of each region’s active law firms. Negative net assets counts only firms whose accounts figures we’ve read. The CSV has every column, including population and net current assets.</p></section>
<div class="insg">${cards.join('')}</div>
<section class="card" id="mix"><header><h2 style="font-size:16px">Practice area mix by region</h2><span class="mute" style="font-size:13px">Share of firms naming each area on their website</span></header><div class="tblw"><table class="tbl lawt rmix"><thead>${mixHead}</thead><tbody>${mixRows}</tbody></table></div><p class="src" style="padding:0 16px 14px"><span class="rkey rhi"></span> at least 15% above the UK share <span class="rkey rlo"></span> at least 15% below. From the menus of ${gb(R.WEB.length)} firm websites; regions with fewer than ${RS_MIN} such firms left out. <a href="${L('solicitors/')}">Practice areas by town →</a></p></section>
${off.length ? `<h2 class="dsec" id="regulated">The regulated market: official SRA figures</h2><div class="insg">${off.join('')}</div>` : ''}
${prop.length ? `<h2 class="dsec" id="property">Home sales and conveyancing</h2><div class="insg">${prop.join('')}</div>` : ''}
<section class="card" id="method"><header><h2 style="font-size:16px">Method and sources</h2></header><div class="about" style="padding:0 16px 16px"><p>Every figure here is calculated by ${NAME} and rebuilt each night. Law firms are the active companies and LLPs in our <a href="${L('data/law-firms/')}">law firms dataset</a>, placed in a region by their registered office. Population comes from <a href="${POP_SRC[1]}" rel="noopener">${esc(POP_SRC[0])}</a>. Solicitor and firm numbers come from the <a href="${SRA_SRC}" rel="noopener">SRA\u2019s regulated community statistics</a>, and home sales and prices from the <a href="${HPI_SRC}" rel="noopener">UK House Price Index</a> (Open Government Licence); both are read each month and shown as published.</p><p>Sole practitioners and traditional partnerships aren’t on Companies House, so firm counts are lower than regulators’ totals, most of all where small practices are common. Practice areas, prices and websites come from firms’ own sites (<a href="${L('data/websites/')}">websites dataset</a>), and financial indicators from <a href="${L('data/accounts/')}">accounts</a> we’ve read so far. Indicators describe groups of firms, never a named firm.</p><p class="mute">Cite as: ${NAME} UK legal market research, ${esc(UPD)}. ${SITE}/research/</p></div></section>
<div class="tip" id="tip" role="status" hidden></div></div></main>`;
  const side = ['Research', sideList(L, p, 'Research', nav)];
  const desc = `Original UK legal market research: law firms per 100,000 residents (${UK.per.toFixed(1)}), new entrants, firm size, ownership, price transparency and financial health by region. Free CSV.`;
  return page({dash:true, side, p, depth, title:'UK legal market research: law firms by region, size and health', desc:desc.slice(0, 158), active:'data', body, crumbs:[['Research']],
    ld:[{'@context':'https://schema.org', '@type':'Dataset', name:'UK legal market regional scorecard', description:'Law firms per 100,000 residents, median firm age, legal form, ownership, websites, published prices, secured borrowing, overdue filings and negative net assets for each UK region.', url:SITE + '/research/', creator:{'@id':ORG_ID}, isAccessibleForFree:true, dateModified:ISO, license:'https://creativecommons.org/licenses/by/4.0/', spatialCoverage:'United Kingdom', distribution:[{'@type':'DataDownload', encodingFormat:'text/csv', contentUrl:SITE + '/research/regional-scorecard.csv'}]}],
    scripts:`<script src="${L('assets/home.js')}"></script>`});
}

// ---------- Data Explorer: build your own dataset from every firm, drawn by src/explore.js ----------
const EXK = ['conv.p', 'conv.s', 'conv.r', 'prob.g', 'prob.f', 'wills.s', 'lpa.s', 'settle', 'hr.p', 'hr.s'];
function exploreData() {
  const L = linker(1);
  // [number, name, href, town, region, nation, incorporated, status, accounts rank, type, employees, net assets, company-owned, owners, website, matched by, offices, areas, socials, badge, checks, prices, £250k fee, postcode]
  return RANKED.map(f => { const net = [...f.fin].reverse().find(x => x.net != null);
    return [f.n, f.nm, firmHref(f, L) || '', f.town, f.region ? REGIONS.indexOf(f.region) : -1, NAT[f.nation], f.inc || '', f.stKey, f.accR, isLLP(f) ? 'L' : 'C', f.emp, net ? net.net : null, f.own.some(o => o.kind === 'corporate-entity') ? 1 : 0, f.own.length, f.web ? f.web.host : '', f.web ? (f.web.by === 'number' ? 'n' : 'p') : '', f.web ? (f.web.pcs || []).length : 0, f.web && f.web.areas ? f.web.areas.join(',') : '', f.web && f.web.soc ? Object.keys(f.web.soc).length : 0, f.web && f.web.badge ? 1 : 0, f.sc, f.fee ? EXK.map(k => f.fee.p[k] ? Math.round(f.fee.p[k].lo) : 0) : 0, f.fee && f.fee.p['conv.p'] && f.fee.p['conv.p'].b250 != null ? Math.round(f.fee.p['conv.p'].b250) : null, f.pc];
  });
}
function explorerPage() {
  const depth = 1, L = linker(depth);
  const opt = (v, l) => `<option value="${v}">${esc(l)}</option>`;
  const ck = (f, v, l) => `<label class="xo"><input type="checkbox" data-f="${f}" value="${v}"><span>${esc(l)}</span></label>`;
  const sr = s => `<span class="sr">${s}</span>`;
  const side = `<div class="xf xfs" id="xf" role="search" aria-label="Filters">
${acc('db', 'Dataset', `<label class="xl">${sr('Dataset')}<select id="xds">${opt('firms', 'Law firms')}${opt('prices', 'Published prices')}</select></label>`)}
${acc('grid', 'View', `<div class="xl xvl">${sr('View')}<div class="xviews" role="tablist" aria-label="View"><button type="button" role="tab" data-v="table" aria-selected="true">Table</button><button type="button" role="tab" data-v="chart" aria-selected="false">Chart</button><button type="button" role="tab" data-v="compare" aria-selected="false">Compare <span id="xcn"></span></button></div></div>`)}
${acc('pin', 'Geography', `<label class="xl">${sr('Geography')}<select data-f="rg">${opt('', 'All United Kingdom')}${REG_ON.map(r => opt(REGIONS.indexOf(r), r)).join('')}</select></label>`)}
${acc('check', 'Firm status', `<fieldset class="xg"><legend class="sr">Firm status</legend>${ck('st', 'ok', 'Active, filings on time')}${ck('st', 'od', 'Filings overdue')}${ck('st', 'so', 'Strike-off proposed')}</fieldset>`)}
${acc('building', 'Type', `<fieldset class="xg"><legend class="sr">Type</legend>${ck('ty', 'C', 'Limited company')}${ck('ty', 'L', 'LLP')}</fieldset>`)}
${acc('doc', 'Business size', `<fieldset class="xg"><legend class="sr">Business size (accounts filed)</legend>${ck('sz', '4', 'Medium, full or group')}${ck('sz', '2', 'Small')}${ck('sz', '1', 'Micro-entity')}${ck('sz', '0', 'None filed yet')}</fieldset>`)}
${acc('case', 'Practice area', `<label class="xl">${sr('Practice area')}<select data-f="pa">${opt('', 'Any')}${Object.entries(AREA).map(([k, l]) => opt(k, l)).join('')}</select></label>`)}
${acc('cal', 'Firm age', `<label class="xl">${sr('Firm age')}<select data-f="age">${opt('', 'Any')}${opt('a3', 'Under 3 years')}${opt('a10', '3 to 10 years')}${opt('a25', '10 to 25 years')}${opt('a99', '25 years or more')}</select></label>`)}
${acc('people', 'Employees', `<div class="xl"><div class="xr2"><input data-f="emin" type="number" min="0" inputmode="numeric" placeholder="Min" aria-label="Fewest employees"><input data-f="emax" type="number" min="0" inputmode="numeric" placeholder="Max" aria-label="Most employees"></div></div>`)}
${acc('key', 'Ownership', `<label class="xl">${sr('Ownership')}<select data-f="own">${opt('', 'Any')}${opt('p', 'Only people')}${opt('c', 'Owned by a company')}${opt('n', 'No owners named')}</select></label>`)}
${acc('shield', 'Checks passed', `<label class="xl">${sr('Checks passed')}<select data-f="sc">${opt('', 'Any')}${opt('4', '4 or more')}${opt('5', '5 or more')}${opt('6', 'All 6')}</select></label>`)}
${acc('web', 'Online', `<fieldset class="xg"><legend class="sr">Online</legend>${ck('web', '1', 'Website found')}${ck('fee', '1', 'Publishes prices')}</fieldset>`)}
${acc('tag', 'Published fee', `<div class="xl"><select data-f="pk" aria-label="Published fee">${EXK.map(k => opt(k, PK[k][0].replace(/, per hour$/, ' (hourly)'))).join('')}</select><div class="xr2"><input data-f="pmin" type="number" min="0" inputmode="numeric" placeholder="\u00A3 min" aria-label="Lowest fee"><input data-f="pmax" type="number" min="0" inputmode="numeric" placeholder="\u00A3 max" aria-label="Highest fee"></div></div>`)}
<div class="xfoot"><button type="button" class="xapply" id="xapply">Show results</button><button type="button" class="xrst" id="xreset">Reset filters</button></div>
</div>`;
  const body = `<main class="hp bpg">${dhead({kicker:'Directory \u00B7 Advanced search', h1:'Data Explorer', lede:`Build your own dataset from ${gb(LIVE.length)} UK law firms: filter, then view as a table or chart, compare firms side by side, save the search or download it as CSV.`})}
<div class="wrap xp xp1">
<section class="xres" aria-label="Results">
<div class="xbar"><p class="xcount"><b id="xcount">\u2026</b> <span id="xof">of ${gb(LIVE.length)} firms</span></p>
<div class="xact"><button type="button" id="xsave">Save search</button><button type="button" id="xcsv" class="xpri">Download CSV</button></div></div>
<div class="xsaved" id="xsaved" hidden></div>
<div id="xbody" class="xbody"><p class="dload">Loading ${gb(LIVE.length)} firms\u2026</p></div>
</section></div>
<div class="tip" id="tip" role="status" hidden></div></main>`;
  return page({dash:true, side, p:'explorer/', depth, title:`Data Explorer: filter, chart, compare and export UK law firms | ${NAME}`, desc:`Filter ${gb(LIVE.length)} UK law firms by region, size, ownership, practice area, age and published fees, then chart, compare and download the results.`, active:'explorer', body, crumbs:[['Data Explorer']],
    scripts:`<script>window.XP=${JSON.stringify({data:L('assets/explore.json'), regions:REGIONS, areas:AREA, pk:Object.fromEntries(EXK.map(k => [k, PK[k][0].replace(/, per hour$/, ' (hourly)')])), keys:EXK, total:LIVE.length, sraTowns:0}).replace(/</g, '\\u003c')}</script><script src="${L('assets/explore.js')}"></script><script src="${L('assets/home.js')}"></script>`});
}

// ---------- about ----------
function aboutPage() {
  const depth = 1, L = linker(depth);
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'About', h1:'About the data', lede:`How ${NAME} finds law firms, where the data comes from and what the checks mean.`, stats:[[gb(LIVE.length), 'Law firms'], [gb(LIVE.reduce((s, f) => s + f.own.length, 0)), 'Owner records'], ['6', 'Checks per firm'], [esc(SYNC), 'Register snapshot']]})}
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
<h2 id="prices">How we read published prices</h2>
<p>Since 6 December 2018 the SRA\u2019s transparency rules have required firms in England and Wales to publish prices for residential conveyancing, uncontested probate, summary motoring offences, employment tribunal claims for unfair or wrongful dismissal, immigration (not asylum), debt recovery up to \u00A3100,000 and business premises licensing. Many firms also publish prices for wills, lasting powers of attorney and settlement agreements, and their hourly rates.</p>
<p>Once a week, for each firm website we\u2019ve confirmed, our crawler follows the links named fees, prices or costs and the service pages, and reads the figures: the kind of work, the amount, whether it\u2019s quoted with or without VAT and any property value bands. Searches, Land Registry, stamp duty, court and Home Office fees are left out, because they aren\u2019t the firm\u2019s own charges. We store the figures and the address of the page they came from, not copies of the text. A firm\u2019s figure for each kind of work is the lowest fee it publishes, shown before VAT. Firms describe their services differently, so the figures compare the market; they aren\u2019t quotes. Price lists published only as PDFs aren\u2019t read yet.</p>
<h2 id="index">The UK Legal Market Monitor</h2>
<p>A monthly report rebuilt every night from the register: new law firms, firms whose owners changed (including those gaining a corporate owner) and firms that changed their names, with an activity index against the average month of the year before (100). <a href="${L('index/')}">Read the latest edition</a></p>
<h2 id="checks">How the checks work</h2>
<p>Each firm gets six yes-or-no checks, worked out the same way for every firm from its Companies House record:</p>
<ol>${CHECKS.map(([, l]) => `<li><b>${esc(l)}</b>${{active:': the register lists the firm as active, not in liquidation, administration or being struck off.', acc:': the next accounts aren\u2019t past their due date.', cs:': the next confirmation statement isn\u2019t past its due date.', trade:': the last accounts filed weren\u2019t dormant accounts.', age:': incorporated three or more years ago.', own:': at least one person or company with significant control is named, rather than a statement.'}[CHECKS.find(c => c[1] === l)[0]]}</li>`).join('')}</ol>
<p>The checks are facts, not a rating of a firm\u2019s legal work. A new firm can be excellent and fail the three-year check.</p>
<h2 id="score">How the SolicitorData Score works</h2>
<p>Every firm gets a score out of 100 for how complete and up to date its public record is. It is worked out the same way for every firm, from public records only, and no firm can pay to change it.</p>
<ol><li><b>Register health, 45 points</b>: the six checks above, 7.5 points each.</li><li><b>Track record, 25 points</b>: years trading since incorporation, 1.25 points a year up to 20 years.</li><li><b>Website, 15 points</b>: a website we can link to the company, because it shows the company number or the registered office with the firm’s name.</li><li><b>Published prices, 15 points</b>: prices published on that website for at least one service.</li></ol>
<p>Scores of 85 and over are shown as Excellent, 70 to 84 as Good, 50 to 69 as Fair and under 50 as Low. Firms are ranked by score within their town and across the UK; ties go to the firm trading longer.</p>
<p>The score isn’t a rating of a firm’s legal work, its client service or its prices. A new firm can do excellent work and still score lower because it hasn’t traded for long.</p>
<h2 id="corrections">Corrections and listings</h2>
<p>If something is wrong, it\u2019s usually wrong on Companies House too, and updating the register fixes it here at the next refresh. To add your website, practice areas or logo, or to ask about anything else, email <a href="mailto:${EMAIL}">${EMAIL}</a>. No firm pays to be listed, and nothing here is legal advice.</p>
</div></div></main>`;
  return page({dash:true, p:'about/', depth, title:`About ${NAME}: where the data comes from`, desc:`How ${NAME} lists UK law firms from Companies House, what the six checks mean, and what the register doesn\u2019t show.`, active:'about', body, crumbs:[['About the data']]});
}

// ---------- snapshot mode: save this month's headline figures and stop ----------
if (process.argv.includes('--snapshot')) {
  fs.mkdirSync('data/snapshots', {recursive:true});
  fs.writeFileSync(`data/snapshots/${CURM}.json`, JSON.stringify(snapshot(), null, 1) + '\n');
  console.log(`snapshot: data/snapshots/${CURM}.json`);
  process.exit(0);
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
// arrows that iOS draws as emoji get the text-style selector
// ↗ after a link's text becomes a drawn arrow icon (.xa) that matches the text size; scripts, styles, titles and form fields keep theirs
const arrows = html => html.split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<textarea\b[\s\S]*?<\/textarea>|<title\b[\s\S]*?<\/title>|<option\b[\s\S]*?<\/option>|<[^>]*>)/).map((t, i) => i % 2 ? t : t.replace(/[ \u00A0]?\u2197\uFE0E?/g, '\u2060<span class="xa" aria-hidden="true"></span>')).join('');
const noEmoji = s => s.replace(/([\u2197\u2198\u2196\u2199\u2194\u2195\u21A9\u21AA\u2B06\u2B07\u27A1\u2B05])(?![\uFE0E\uFE0F])/g, '$1\uFE0E');
const put = (p, s) => { if (p.endsWith('.html')) s = noEmoji(arrows(extLinks(s))); else if (/\.(js)$/.test(p)) s = noEmoji(s); const f = path.join(OUT, p); fs.mkdirSync(path.dirname(f), {recursive:true}); fs.writeFileSync(f, s); };
// ---------- firm profile: lay each static firm page out with src/fx.js (score, ranks, market position, analyst data) ----------
const FXBIND = (() => { const s = fs.readFileSync('src/fx.js', 'utf8'); return '(function(){"use strict";' + s.slice(s.indexOf('/*BIND-START*/') + 14, s.indexOf('/*BIND-END*/')) + '})();'; })();
const FX_NAT = {E:'England', S:'Scotland', W:'Wales', N:'Northern Ireland'};
let FXB = null;
const fxIndex = () => { if (FXB) return FXB;
  const byN = new Map(BENCH.F.map(x => [x.n, x])), byTown = new Map();
  const order = (a, b) => b.s - a.s || b.y - a.y || (b.emp || 0) - (a.emp || 0) || a.r[1].localeCompare(b.r[1]);
  for (const x of BENCH.F) { if (!byTown.has(x.town)) byTown.set(x.town, []); byTown.get(x.town).push(x); }
  for (const g of byTown.values()) g.sort(order);
  const bySlug = new Map(BENCH.F.filter(x => x.r[0]).map(x => [x.r[0], x]));
  return FXB = {byN, byTown, bySlug}; };
const fxFirm = (html, f) => {
  const {byN, byTown, bySlug} = fxIndex(), x = byN.get(f.n);
  if (!x) return html;
  const depth = firmPath(f).split('/').filter(Boolean).length, L = linker(depth), r = x.r, town = r[3] || '';
  const {document} = parseHTML(html), main = document.querySelector('main');
  if (!main || !main.querySelector('header.phero')) return html;
  const ctx = SDFX.makeCtx({root: MODE === 'prod' ? '/' : '../'.repeat(depth), ix: MODE === 'prod' ? '' : 'index.html', asOf: UPD,
    n: r[2], name: r[1], slug: r[0], url: SITE + '/' + firmPath(f), town, townUrl: town && TOWN_PAGED.has(town) ? L(townPath(town)) : null,
    rgi: r[17], nation: FX_NAT[r[4]] || '', checks: r[6], inc: r[5], web: !!r[15], fee: !!r[16], acc: r[8], llp: r[9] === 'L',
    areas: String(r[13] || '').split(',').filter(Boolean).map(c => AREA[c] || c)}, BENCH.bench);
  ctx.top = (byTown.get(x.town) || []).filter(y => y !== x).slice(0, 5).map(y => ({r: y.tr, name: y.r[1], href: firmHref(BYN[y.n], L), s: y.s, y: Math.floor(y.y)})).filter(y => y.href);
  // nearby firms get their score chip
  for (const a of document.querySelectorAll('#related a.mini')) { const m = /firms\/([^/]+)\//.exec(a.getAttribute('href') || ''), o = m && bySlug.get(m[1]); if (o) a.setAttribute('data-s', String(o.s)); }
  SDFX.layout(document, main, ctx);
  const title = `${r[1]}${town ? ', ' + town : ''}: score ${ctx.score}/100, owners and checks`;
  const desc = `${r[1]}${town ? ' in ' + town : ''} scores ${ctx.score}/100 on ${NAME}${ctx.tr && ctx.tn ? `, #${ctx.tr} of ${ctx.tn.toLocaleString('en-GB')} firms in ${town}` : ''}. Owners, accounts, borrowing, website, prices and register checks from Companies House.`;
  const t = document.querySelector('title'); if (t) t.textContent = title + ' | ' + NAME;
  const meta = (sel, v) => { const m = document.querySelector(sel); if (m) m.setAttribute('content', v); };
  meta('meta[name=description]', desc); meta('meta[property="og:title"]', title); meta('meta[property="og:description"]', desc); meta('meta[name="twitter:title"]', title); meta('meta[name="twitter:description"]', desc);
  document.body.insertAdjacentHTML('beforeend', `<script>${FXBIND}</script>`);
  const out = document.toString();
  return /^<!DOCTYPE/i.test(out) ? out : '<!DOCTYPE html>\n' + out;
};
put('assets/site.css', CSS);
// favicons: the Law99 mark (SolicitorData sits with Law99, not Optix). Files in src/brand: law99.svg is Law99's own icon.svg;
// the .ico, home-screen icon and 512px logo were drawn from it.
{ const b = 'src/brand/law99';
  put('assets/icon.svg', fs.readFileSync(b + '.svg', 'utf8'));
  put('favicon.ico', fs.readFileSync(b + '.ico'));
  put('apple-touch-icon.png', fs.readFileSync(b + '-180.png'));
  put('assets/logo-512.png', fs.readFileSync(b + '-512.png'));
}
put('assets/dir.js', fs.readFileSync('src/dir.js', 'utf8'));
put('assets/home.js', fs.readFileSync('src/home.js', 'utf8'));
put('assets/og.png', fs.readFileSync('src/og.png'));
put('assets/rk.js', fs.readFileSync('src/rk.js', 'utf8'));
put('assets/trends.js', fs.readFileSync('src/trends.js', 'utf8'));
put('assets/trends.json', JSON.stringify(trendsData(linker(1))));
put('assets/pint.js', fs.readFileSync('src/pint.js', 'utf8'));
put('assets/cint.js', fs.readFileSync('src/cint.js', 'utf8'));
if (MODE === 'prod') put('assets/tint.js', fs.readFileSync('src/tint.js', 'utf8'));
// directory data: one row per live firm, most useful first
// ---------- where firms are: postcode sector centres (ONS Postcode Directory), and each town's middle from its firms ----------
const midOf = a => { const v = [...a].sort((x, y) => x - y); return v[v.length >> 1]; };
const TOWN_LL = {}; for (const [t, list] of TOWN_LIST) { const p = list.map(f => pcLL(f.pc)).filter(Boolean); if (p.length) TOWN_LL[t] = [midOf(p.map(x => x[0])), midOf(p.map(x => x[1]))]; }
put('assets/geo.json', JSON.stringify({s:GEO.s, o:GEO.o, t:{...GEO.t, ...TOWN_LL}}));
const ROWS = RANKED.map(f => [hasPage(f) ? f.slug : '', f.nm, f.n, f.town, NAT[f.nation], f.inc || '', f.sc, f.stKey, f.accR, isLLP(f) ? 'L' : 'C', f.pc,
  [...(f.prev || []).map(x => x.name), ...f.own.map(o => o.name), f.web ? f.web.host : ''].join(' ').toLowerCase(), iconOf(f), f.web && f.web.areas ? f.web.areas.join(',') : '', f.emp ?? '', f.web ? f.web.host : '', f.fee ? 1 : 0, f.region ? REGIONS.indexOf(f.region) : -1, f.web && f.web.tel ? fmtTel(f.web.tel) : '']);
put('assets/firms.json', JSON.stringify(ROWS));
// the SolicitorData Score, town and UK ranks, and benchmarks (src/bench.mjs)
const BENCH = benchBuild(ROWS, ISO);
put('assets/bench.json', JSON.stringify(BENCH.bench));
put('index.html', home());
{ const dir = directory(); put('directory/index.html', dir); put('search/index.html', searchFrom(dir, {L:linker(1), SITE, MODE})); }
put('about/index.html', aboutPage());
put('solicitors-in/index.html', townsIndex());
put('changes/index.html', changesPage());
put('insights/index.html', insightsPage());
put('assets/dash.json', JSON.stringify(dashData()));
put('assets/dash.js', fs.readFileSync('src/dash.js', 'utf8'));
put('pricing/index.html', pricingHub());
for (const sec of PSEC_ON) put(pricePath(sec.s) + 'index.html', pricingPage(sec));
put('regions/index.html', regionsHub());
for (const r of REG_ON) put(regPath(r) + 'index.html', regionPage(r));
put('rankings/index.html', rankingsPage());
for (const d of RANKS.defs) if (d.list.length) { put(rkPath(d.s) + 'index.html', rankingPage(d)); put(`rankings/${d.s}.csv`, rankingCsv(d)); }
put(rkPath('law-firm-groups') + 'index.html', groupsRankPage());
put(rkPath('largest-law-firms-by-region') + 'index.html', regionLeadersPage());
put('consolidation/index.html', ownershipPage());
put('talent/index.html', talentPage());
put('borrowing/index.html', borrowingPage());
if (T_ON) { put('tenders/index.html', tendersPage()); put('tenders/awarded/index.html', awardedPage());
  for (const t of T_ALL) put(tPath(t) + 'index.html', tenderPage(t));
  for (const a of T_AWD) put(aPath(a) + 'index.html', awardPage(a)); }
put('api/index.html', apiPage());
for (const m of EDITIONS) put(idxPath(m) + 'index.html', indexPage(m));
put('research/index.html', researchPage());
put('reports/index.html', reportsPage());
put('guides/index.html', guidesIndex());
put('assets/pages.json', JSON.stringify(pagesIndex()));
for (const g of GUIDES) put(guidePath(g) + 'index.html', guidePage(g));
put('charts/index.html', chartsPage());
put('assets/series.json', JSON.stringify(seriesData()));
put('assets/charts.js', fs.readFileSync('src/charts.js', 'utf8'));
put('research/regional-scorecard.csv', researchCsv());
put('data/index.html', dataHub());
for (const x of DATASETS) put(dataPath(x.s) + 'index.html', dataPage(x));
put('explorer/index.html', explorerPage());
put('assets/explore.json', JSON.stringify(exploreData()));
put('assets/explore.js', fs.readFileSync('src/explore.js', 'utf8'));
put('assets/cols.js', fs.readFileSync('src/cols.js', 'utf8'));
if (MODE === 'preview') {
  const sh = Array.from({length: SHARDS}, () => ({}));
  for (const f of LIVE) if (!hasPage(f)) sh[shardOf(f.n)][f.n] = dynData(f);
  sh.forEach((m, i) => put(`assets/fd/${i}.json`, JSON.stringify(m)));
  put('firm/index.html', dynFirmPage());
  put('assets/firm.js', fs.readFileSync('src/fx.js', 'utf8') + '\n' + fs.readFileSync('src/firm.js', 'utf8'));
}
for (const t of TOWN_PAGED) put(townPath(t) + 'index.html', townPage(t));
// page 2 onwards of every long list (in the preview, just one of each kind)
{
  const PV = MODE === 'preview', one = (lst, n) => PV ? (lst.length > PER ? [2] : []) : Array.from({length:Math.max(0, n - 1)}, (_, j) => j + 2);
  const DSIDE = (L, p) => ['Law firms', sideList(L, p, 'Law firms', [['directory/', 'Search all firms'], ['solicitors-in/', 'By town'], ['solicitors/', 'By practice area'], ['explorer/', 'Data Explorer']])];
  for (const i of one(RANKED, pages(RANKED.length))) put(pgPath('directory/', i) + 'index.html', listPage({base:'directory/', baseDepth:1, i, list:RANKED, h1:'UK law firms', title:'UK law firm directory', desc:`Every UK law firm on Companies House, biggest first.`, crumbs:[['Law firms', 'directory/']], side:DSIDE, back:'Search and filter all firms'}));
  const towns = [...TOWN_PAGED].filter(t => TOWNS[t].length > PER).sort((a, z) => TOWNS[z].length - TOWNS[a].length);
  for (const t of PV ? towns.slice(0, 1) : towns) { const list = [...TOWNS[t]].sort((a, z) => rank(z) - rank(a) || a.nm.localeCompare(z.nm));
    for (const i of one(list, pages(list.length))) put(pgPath(townPath(t), i) + 'index.html', listPage({base:townPath(t), baseDepth:2, i, list, h1:`Law firms in ${t}`, title:`Solicitors in ${t}`, desc:`${gb(list.length)} law firms in ${t} from Companies House, biggest first.`, crumbs:[['By town', 'solicitors-in/'], [`Solicitors in ${t}`, townPath(t)]], side:L => SIDE_TOWN(L, townPath(t)), robots:list.length < TOWN_INDEX_MIN ? 'noindex,follow' : '', back:`Solicitors in ${t}`})); }
  if (!PV) {
    for (const k of AREA_PAGED) { const list = AREA_FIRMS[k], name = areaNoun(k);
      for (const i of one(list, pages(list.length))) put(pgPath(pracPath(k), i) + 'index.html', listPage({base:pracPath(k), baseDepth:2, i, list, h1:name, title:name, desc:`${gb(list.length)} UK law firms that offer ${AREA[k].toLowerCase()}, biggest first.`, crumbs:[['Practice areas', 'solicitors/'], [name, pracPath(k)]], side:(L, p) => SIDE_PRAC(L, p, k), back:`${name}: overview`})); }
    for (const [k, t] of PRAC_ALL) if (PRAC_PAGED.has(k + '|' + t)) { const list = PRAC[k][t], name = areaNoun(k);
      for (const i of one(list, pages(list.length))) put(pgPath(pracPath(k, t), i) + 'index.html', listPage({base:pracPath(k, t), baseDepth:3, i, list, h1:`${name} in ${t}`, title:`${name} in ${t}`, desc:`${gb(list.length)} law firms in ${t} offering ${AREA[k].toLowerCase()}, biggest first.`, crumbs:[['Practice areas', 'solicitors/'], [name, pracPath(k)], [t, pracPath(k, t)]], side:(L, p) => SIDE_PRAC(L, p, k), back:`${name} in ${t}`})); }
  }
}
put('solicitors/index.html', practiceIndex());
for (const [sec, r] of PREG_ALL) if (PREG_ON.has(sec.s + '|' + r)) put(pregPath(sec, r) + 'index.html', pricingRegion(sec, r));
for (const k of AREA_PAGED) put(pracPath(k) + 'index.html', practiceHub(k));
for (const [k, t] of PRAC_ALL) if (PRAC_PAGED.has(k + '|' + t)) put(pracPath(k, t) + 'index.html', practiceTown(k, t));
for (const f of F) if (hasPage(f)) put(firmPath(f) + 'index.html', fxFirm(firmPage(f), f));
if (MODE === 'prod') {
  const urls = ['', 'directory/', 'insights/', 'pricing/', ...PSEC_ON.map(x => pricePath(x.s)), 'regions/', ...REG_ON.map(regPath), 'rankings/', 'consolidation/', 'borrowing/', 'talent/', ...(T_ON ? ['tenders/', 'tenders/awarded/', ...T_OPEN.map(tPath), ...T_AWD.filter(awardRich).map(aPath)] : []), ...EDITIONS.map(idxPath), 'api/', 'explorer/', 'research/', 'reports/', 'guides/', ...GUIDES.map(guidePath), 'data/', ...DATASETS.map(x => dataPath(x.s)), 'solicitors-in/', 'changes/', 'about/', ...[...TOWN_PAGED].filter(t => TOWNS[t].length >= TOWN_INDEX_MIN).map(townPath), 'solicitors/', ...[...AREA_PAGED].map(k => pracPath(k)), ...PRAC_ALL.filter(([k, t]) => PRAC_PAGED.has(k + '|' + t)).map(([k, t]) => pracPath(k, t)), ...PREG_ALL.filter(([x, y]) => PREG_ON.has(x.s + '|' + y)).map(([x, y]) => pregPath(x, y)), ...RANKED.filter(f => hasPage(f) && f.stKey !== 'ins' && f.sc >= 3).map(firmPath)];
  // sitemaps by type (so Search Console reports each kind of page separately); a firm page's date is the last time its facts changed
  const firmMod = new Map();
  for (const f of LIVE) { const ds = [f.inc, f.acc.last, f.cs.last, ...(EV_BY[f.n] || []).map(e => e.d), f.web && f.web.first, ...f.chg.flatMap(c => [c.d, c.s]), ...[...f.own, ...f.exOwn].flatMap(o => [o.since, typeof o.ceased === 'string' ? o.ceased : null])].filter(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d)).map(d => d.slice(0, 10)).filter(d => d <= ISO).sort(); firmMod.set(firmPath(f), ds.pop() || ISO); }
  const isFirm = u => firmMod.has(u), isTown = u => /^solicitors-in\/./.test(u), isPrac = u => /^solicitors\/./.test(u);
  const smap = list => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${list.map(u => `<url><loc>${SITE}/${u}</loc><lastmod>${firmMod.get(u) || ISO}</lastmod></url>`).join('\n')}\n</urlset>\n`;
  const parts = [['pages', urls.filter(u => !isFirm(u) && !isTown(u) && !isPrac(u))], ['towns', urls.filter(isTown)], ['practice-areas', urls.filter(isPrac)], ['firms', urls.filter(isFirm)]];
  for (const [k, list] of parts) put(`sitemap-${k}.xml`, smap(list));
  put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${parts.map(([k, list]) => `<sitemap><loc>${SITE}/sitemap-${k}.xml</loc><lastmod>${list.map(u => firmMod.get(u) || ISO).sort().pop()}</lastmod></sitemap>`).join('\n')}\n</sitemapindex>\n`);
  put('_redirects', '/pricing/calculator/ /pricing/conveyancing/ 301\n/pricing/calculator /pricing/conveyancing/ 301\n');
  put('_headers', `https://solicitordata.optix-a9c.workers.dev/*\n  X-Robots-Tag: noindex\n`);
  put('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  put('404.html', page({p:'404.html', depth:0, title:'Page not found', desc:'This page does not exist.', active:'', robots:'noindex', site:true, body:`<section class="gh"><div class="wrap"><h1>Page not found</h1><p class="lede">Try the <a href="/directory/">directory</a> or <a href="/solicitors-in/">law firms by town</a>.</p></div></section>`}));
}
const nPages = fs.readdirSync(OUT, {recursive:true}).filter(f => f.endsWith('.html')).length;
const nFiles = fs.readdirSync(OUT, {recursive:true}).filter(f => fs.statSync(path.join(OUT, f)).isFile()).length;
console.log(`${MODE}: wrote ${nPages} pages (${nFiles} files) to ${OUT}/ from ${F.length} firms, ${LIVE.length} live, ${TOWN_PAGED.size} town pages`);
