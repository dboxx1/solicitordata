// Reads the prices law firms publish on their own websites.
//
// Since 6 December 2018 the SRA Transparency Rules have required firms in England and Wales to publish prices
// for residential conveyancing, uncontested probate, motoring offences, employment tribunal claims, immigration
// (not asylum), debt recovery up to £100,000 and business premises licensing. Many firms also publish prices for
// wills, lasting powers of attorney, settlement agreements and their hourly rates.
//
// For every firm whose own website SolicitorData has confirmed (data/web.json), this follows the site's links
// named fees, prices or costs, and its service pages, then reads the figures: the service, the type of matter
// (purchase, sale, grant only ...), the amount, whether it is quoted with or without VAT, and property value bands.
// Third-party costs (searches, Land Registry, stamp duty, court and Home Office fees) are left out: only the firm's
// own fees count. It stores numbers and the address of the page they came from, never copied text, and nothing
// about staff. It honours robots.txt (user agent SolicitorDataBot) and reads at most ten pages per site.
//
//   node tools/fees-crawl.mjs --shard 0 --of 6 --out part [--dump dir]   one slice of firms into part/fees-0.json
//   node tools/fees-crawl.mjs --merge part                                merge slices into data/fees.json, log changes
//   node tools/fees-crawl.mjs --parse page.html [url]                     read one saved page and print the figures
//   node tools/fees-crawl.mjs --dumped dir                                re-read saved pages from a --dump run

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { page as fetchPage, anchors, abs, pool, writeMap } from './web-crawl.mjs';

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const OUT = 'data', FEES = path.join(OUT, 'fees.json');
const TODAY = new Date().toISOString().slice(0, 10);
const log = (...a) => console.error(new Date().toISOString().slice(11, 19), ...a);

// ---------- finding price pages ----------
const FEE_W = /\b(fees?|prices?|pricing|costs?|charges|tariffs?|transparency|how much)\b/i;
const SVC_W = /conveyanc|remortgag|probate|\bwills?\b|estate admin|power of attorney|\blpa\b|motoring|driving|speeding|employment|settlement agreement|immigration|\bvisas?\b|debt recovery|debt collection|licensing|licen[cs]es?\b/i;
const NOT_W = /court fees?|fee earners?|no win|legal aid|\bblog\b|\bnews\b|article|insight|categor|\/tag\/|privacy|cookie|terms|complain|vacanc|career|login|sign in|account|basket|cart|calculator|instant quote|get a quote|quote request|feed\b|wp-json|xmlrpc|\?replytocom/i;
function priceLinks(html, base, host) {
  const pages = new Map(), pdf = new Set(), self = (() => { const u = new URL(base); return u.origin + u.pathname; })();
  for (const a of anchors(html)) {
    const u = abs(a.href, base); if (!u) continue;
    const url = new URL(u); if (url.hostname.replace(/^www\./, '') !== host) continue;
    const key = url.origin + url.pathname; if (key === self) continue;
    const p = decodeURIComponent(url.pathname).replace(/[-_/.]+/g, ' ');
    if (NOT_W.test(a.text + ' ' + url.pathname)) continue;
    const t = a.text + ' ' + p, fee = FEE_W.test(t), svc = SVC_W.test(t);
    if (/\.pdf$/i.test(url.pathname)) { if (fee) pdf.add(key); continue; }
    if (/\.(jpe?g|png|gif|webp|svg|docx?|xlsx?|zip|mp4)$/i.test(url.pathname)) continue;
    const s = (fee ? 4 : 0) + (FEE_W.test(p) ? 2 : 0) + (svc ? 1 : 0) + (fee && svc ? 2 : 0);
    if (s) pages.set(key, Math.max(pages.get(key) || 0, s));
  }
  return {pages: [...pages].sort((a, z) => z[1] - a[1]), pdf: [...pdf]};
}
export async function crawlFees(w, dump) {
  const home = await fetchPage(w.url);
  if (!home) return {at: TODAY, err: 'home'};
  const host = new URL(home.url).hostname.replace(/^www\./, '');
  const L = priceLinks(home.html, home.url, host);
  const queue = [...L.pages.filter(x => x[1] >= 4).slice(0, 5), ...L.pages.filter(x => x[1] < 4).slice(0, 4)];
  const got = [], seen = new Set([home.url.split('#')[0]]), pdf = new Set(L.pdf);
  const take = async u => {
    if (got.length >= 10 || seen.has(u)) return null; seen.add(u);
    if (/additional|supplement|extras?\b|disbursement|third-party|referral/i.test(decodeURIComponent(new URL(u).pathname))) return null;
    const p = await fetchPage(u); if (!p || seen.has(p.url.split('#')[0]) && p.url.split('#')[0] !== u) return null;
    seen.add(p.url.split('#')[0]); if (!/£|&pound;|&#163;|&#xa3;/i.test(p.html)) return null;
    got.push(p); return p;
  };
  for (const [u] of queue) await take(u);
  // a fees hub usually links on to one page per service
  for (const p of got.slice()) {
    if (!FEE_W.test(decodeURIComponent(new URL(p.url).pathname)) && !FEE_W.test((p.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '')) continue;
    const L2 = priceLinks(p.html, p.url, host);
    for (const u of L2.pdf) pdf.add(u);
    for (const [u, s] of L2.pages) if (s >= 5) await take(u);
  }
  if (dump) got.forEach((p, i) => fs.writeFileSync(path.join(dump, `${w.n}-${i}.html`), `<!-- ${p.url} -->\n` + p.html));
  const items = got.flatMap((p, i) => readPrices(p.html, p.url).map(x => ({...x, pg: i})));
  return {at: TODAY, ...summarise(items, got.map(p => p.url)), ...(pdf.size ? {pdf: [...pdf].slice(0, 3)} : {})};
}

// ---------- reading a page ----------
const ENT = {pound: '£', nbsp: ' ', amp: '&', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '"', rdquo: '"', hellip: '…', quot: '"', apos: "'", lt: '<', gt: '>', euro: '€', times: '×', middot: '·', bull: '•'};
const dec = s => s.replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&([a-z]+);/gi, (m, k) => ENT[k.toLowerCase()] ?? m);
const clean = h => dec(h.replace(/<[^>]+>/g, ' ')).replace(/[ \s]+/g, ' ').trim();
// the services, in the order they are tried
const SVC = [
  ['lpa', /lasting powers? of attorney|\blpas?\b|powers? of attorney/i],
  ['wills', /\bwills\b|\b(a|your|single|mirror|simple|basic|standard|complex|joint|new|making a|make a|writing a|draft(ing)? a|living|individual|couples?'?|one|two) wills?\b|will[- ](writing|drafting|package|review)|^\s*wills?\s*$|codicil/i],
  ['prob', /probate|estate administration|administ(er|ering|ration of) (an |the |a )?(deceased|estate)|grant of (probate|representation|letters)|letters of administration|deceased/i],
  ['conv', /conveyanc|re-?mortgag|transfer of equity|freehold|leasehold|(house|home|property|flat|bungalow) (purchase|sale)|(purchas|sale|buy|sell)\w* (of )?(a |an |your )?(new.build |residential )?(house|home|property|flat|freehold|leasehold|apartment)|right to buy|shared ownership|new.build|help to buy|purchase price|sale price|property value|value of (the )?property/i],
  ['motor', /motoring|speeding|drink.?driv|drug.?driv|careless driving|dangerous driving|driving (offen|ban|without|whilst|while)|road traffic offen|totting|exceptional hardship|single justice|magistrates/i],
  ['settle', /settlement agreements?|compromise agreements?/i],
  ['emptrib', /employment tribunal|unfair dismissal|wrongful dismissal|tribunal claim|discrimination claim/i],
  ['immig', /immigration|\bvisas?\b|leave to remain|\bilr\b|naturalisation|citizenship|eu settlement|skilled worker|sponsor licen|biometric|entry clearance|first.tier tribunal/i],
  ['debt', /debt recovery|debt collection|unpaid (invoice|debt)s?|letters? before (action|claim)|money claim|county court (claim|judgment)|statutory demand|recover(ing|y of)? (a )?debts?|undefended claim/i],
  ['lic', /premises licen[cs]e|licensing (application|act|matter)|personal licen[cs]e|alcohol licen|variation of (a |the )?(premises )?licen/i],
];
const BOUNDS = {conv: [350, 6000], 'conv.r': [250, 4000], 'conv.t': [250, 4000], prob: [400, 60000], 'prob.g': [400, 9000], wills: [90, 1500], 'wills.m': [120, 2500], lpa: [150, 1500], 'lpa.m': [250, 2600], motor: [150, 25000], settle: [150, 2500], emptrib: [400, 150000], immig: [250, 15000], debt: [50, 20000], lic: [150, 15000], hr: [80, 1000]};
const DISB = /search|land registry|\bhm ?lr\b|\blr\b|stamp duty|\bsdlt\b|\blbtt\b|land transaction|\bltt\b|\bid\b|identity|anti.?money|\baml\b|bank (transfer|charge)|telegraphic|\btt\b|\bchaps\b|court fees?|issue fee|hearing fee|registry fee|application fee|home office|disbursement|indemnity|lawyer ?checker|office cop|official cop|bankruptcy|swift|transfer fee|e-?search|local authority|drainage|environmental|chancel|management (pack|company|information|fee)|notice fee|deed of covenant|registration fee|statutory|gazette|advert|valuation|estate agent|insurance|ground rent|service charge|\bvat\b|deposit|postage|courier|archiv|storage|electronic|translation|interpreter|medical report|counsel|barrister|expert|witness|travel|mileage|surveyor|third.party|payable to|paid to|charged by|lender|mortgage (fee|arrangement|broker)|land charges|probate registry|swearing|oath|trustee act|section 27|asset|estate (value|worth)|gross|net estate|legacy|bequest|nhs|immigration health|ihs|biometric|priority|super priority|translation|fine\b|fines\b|penalty|compensation|recovered|award|saved|savings|salary|income|earn|turnover|budget|price of|worth|limit|threshold|cap\b|maximum award/i;
const LEGAL = /legal (fee|cost|charge|work)|our (fixed |basic |legal |professional |standard )?(fee|charge|cost|price)s?|professional (fee|charge|cost)s?|fixed (fee|price|cost)|basic fee|solicitor'?s? (fee|cost)|conveyancing (fee|cost)|probate fee|we charge|our charges/i;
const AMT = /£\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?![\d,])(\s?(k|m|million)\b)?/gi;
const HOURLY = /^\s*(\+\s*vat\s*)?(per hour|an hour|a hour|p\.?\s?h\b|\/\s?(hr|hour)\b|per hr\b|hourly)|hourly rate|rates? per hour|charge[ds]? (out )?(at|on) an hourly/i;
const VAT_EX = /(\+|plus|ex\.?|excl?\.?|exclud\w*|exclusive of|before|not including|without)\s*(the\s*)?vat|vat\s*(on top|extra|is (charged|payable|added)|to be added|will be added|in addition)|\bnet of vat|no vat|vat free|exempt/i;
const VAT_IN = /(inc\.?|incl\.?|includ\w*|inclusive( of)?|with)\s*(the\s*)?vat|vat (inc|incl|included)|gross\b/i;
const num = m => { let v = +m[1].replace(/,/g, '') + (m[2] ? +('0.' + m[2]) : 0); const k = (m[4] || '').toLowerCase(); if (k === 'k') v *= 1e3; else if (k) v *= 1e6; return v; };

// The page as lines of text, with headings kept as context and tables kept as rows of cells.
function blocks(html) {
  let h = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|svg|nav|footer|form|select|iframe|template|button)\b[\s\S]*?<\/\1>/gi, ' ');
  const title = clean((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || ['', ''])[1]);
  const tables = [];
  h = h.replace(/<table\b[\s\S]*?<\/table>/gi, t => {
    tables.push([...t.matchAll(/<tr\b[\s\S]*?<\/tr>/gi)].map(r => [...r[0].matchAll(/<t([hd])\b([^>]*)>([\s\S]*?)<\/t[hd]>/gi)].flatMap(c => { const cell = {th: c[1].toLowerCase() === 'h', t: clean(c[3])}; const span = Math.min(6, +((c[2].match(/colspan\s*=\s*["']?(\d+)/i) || [])[1] || 1)); return Array(span).fill(cell); })).filter(r => r.length));
    return `\n§T${tables.length - 1}§\n`;
  });
  h = h.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (m, l, t) => `\n§H${l}§${clean(t)}\n`)
    .replace(/<(p|div|li|span)\b[^>]*>\s*<(strong|b)\b[^>]*>([^<£]{3,90})<\/\2>\s*:?\s*<\/\1>/gi, (m, a, b, t) => `\n§H6§${clean(t)}\n`)
    .replace(/<\/dt>\s*<dd\b[^>]*>/gi, ': ')
    .replace(/<br\s*\/?>|<\/?(p|div|li|ul|ol|section|article|dd|dt|tr|blockquote|main|aside|details|summary|header|figure|figcaption)\b[^>]*>/gi, '\n');
  const lines = dec(h.replace(/<[^>]+>/g, ' ')).split('\n').map(x => x.replace(/[ \s]+/g, ' ').trim()).filter(Boolean);
  return {title, lines, tables};
}

// Every amount on the page, with the words around it.
function amounts(s) { return [...s.matchAll(AMT)].map(m => ({v: num(m), i: m.index, j: m.index + m[0].length})); }
function itemsOf(s, ctx, colVat = '') {
  const A = amounts(s); if (!A.length) return [];
  const out = [];
  for (let k = 0; k < A.length; k++) {
    const a = A[k], prevEnd = k ? A[k - 1].j : 0, next = k + 1 < A.length ? A[k + 1].i : s.length;
    let label = s.slice(prevEnd, a.i), after = s.slice(a.j, next);
    // a range, "£800 to £1,200": one item
    const rng = k + 1 < A.length && /^\s*(-|–|—|to|and|up to)\s*$/i.test(s.slice(a.j, A[k + 1].i));
    const hi = rng ? A[k + 1].v : a.v;
    if (rng) { after = s.slice(A[k + 1].j, k + 2 < A.length ? A[k + 2].i : s.length); k++; }
    if (k > 0 && !rng) label = label.replace(/^\s*(\+|plus|ex\.?|excl\w*|inc\w*)\s*vat\b/i, '');
    const tail = after.split(/[;|•]|\.\s|\s[-–]\s|,\s(?=[A-Z])/)[0].slice(0, 60);
    const pre = s.slice(0, a.i).split(/[.;!?]\s|•/).pop().slice(-160), before = s.slice(0, a.i).slice(-400);
    out.push({v: a.v, hi, label: label.slice(-140), pre, before, tail, s, ctx, colVat});
  }
  return out;
}
export function readPrices(html, url = '') {
  const {title, lines, tables} = blocks(html);
  const flat = lines.join(' ');
  const pageVat = /(all |our )?(fees|prices|figures|costs|charges|rates)[^.]{0,40}(are |is )?(shown |quoted |stated )?(exclusive of|excluding|exclude|plus|\+|before) vat|vat (is |will be )?(charged|payable|added) (at 20% )?(on top|in addition)|subject to vat/i.test(flat) ? 'ex' : /(all |our )?(fees|prices|figures|costs) (are |shown |quoted )*(inclusive of|including|include) vat/i.test(flat) ? 'inc' : '';
  const path = decodeURIComponent((() => { try { return new URL(url).pathname; } catch { return ''; } })()).replace(/[-_/.]+/g, ' ');
  const H = [], raw = [];
  let lab = '';
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    const hm = ln.match(/^§H(\d)§(.*)$/);
    if (hm) { const l = +hm[1] - 1; H[l] = hm[2]; H.length = l + 1; lab = ''; continue; }
    const heads = H.filter(Boolean).slice(-3).reverse();
    const tm = ln.match(/^§T(\d+)§$/);
    if (tm) {
      const rows = tables[+tm[1]]; if (!rows || !rows.length) continue;
      let hdr = rows[0].every(c => c.th || !/£/.test(c.t)) ? rows[0].map(c => c.t) : null;
      for (const [ri, r] of rows.entries()) {
        if (ri === 0 && hdr) continue;
        if (r.length > 1 && r.every(c => !/£/.test(c.t)) && r.some(c => c.th)) { hdr = r.map(c => c.t); continue; }
        const labelled = r.length > 1 && r.slice(1).some(c => /£/.test(c.t)) && (!/£/.test(r[0].t) || amounts(r[0].t).every(x => x.v >= 20000) || /up to|over|under|between|to £|-|–/i.test(r[0].t));
        const rowLab = labelled || (r[0] && !/£/.test(r[0].t)) ? r[0].t : '';
        r.forEach((c, ci) => { if (!/£/.test(c.t) || (ci === 0 && labelled)) return; const col = hdr && hdr[ci] || '';
          for (const it of itemsOf(c.t, {heads, row: rowLab, col, title, path, cap: lab})) raw.push(it); });
      }
      lab = ''; continue;
    }
    if (!/£/.test(ln)) { lab = ln.length <= 120 ? ln : ''; continue; }
    let s = ln;
    if (i + 1 < lines.length && lines[i + 1].length < 40 && /^\(?\s*(\+|plus|ex|excl|inc|incl|including|excluding)\b.{0,6}vat|^\(?\s*per (hour|hr)|^\(?vat/i.test(lines[i + 1])) s += ' ' + lines[i + 1];
    const startsWithAmount = /^\W{0,3}£/.test(s) || /^(from|only|just|fixed fee|fee)\W{0,3}£/i.test(s);
    for (const it of itemsOf(s, {heads, row: startsWithAmount ? lab : '', col: '', title, path, cap: startsWithAmount ? '' : lab})) raw.push(it);
    if (!startsWithAmount) lab = '';
  }
  return raw.flatMap(it => classify(it, pageVat) || []);
}
const firstSvc = (...texts) => { for (const t of texts) { if (!t) continue; const hits = SVC.filter(([, re]) => re.test(t)).map(([k]) => k);
  if (hits.length === 1) return hits[0];
  if (hits.length > 1) { // "Wills and probate": the earliest mention wins only when the others are clearly secondary
    const pos = hits.map(k => [k, t.search(SVC.find(x => x[0] === k)[1])]).sort((a, z) => a[1] - z[1]);
    if (hits.length === 2 && hits.includes('prob') && hits.includes('wills')) return null;
    return pos[0][0]; } }
  return null; };
// A value band from the row or column label (or the words before the fee): "£250,001 to £500,000", "Up to £10,000",
// "Estates over £1m". Only amounts at or above min count, so the fee itself is never read as a band.
function bandOf(bandTxt, min, v, hi) {
  const vals = [...amounts(bandTxt).map(x => x.v), ...[...bandTxt.matchAll(/(?<![£\d,.])(\d{1,3}(?:,\d{3}){1,2})(?![\d,])/g)].map(m => +m[1].replace(/,/g, ''))].filter(x => x >= min && x !== v && x !== hi).filter((x, i, a) => a.indexOf(x) === i).slice(-2);
  if (vals.length === 2) return [Math.min(...vals), Math.max(...vals)];
  if (vals.length === 1) return /over|above|more than|exceed|greater|\d\s?(k|m|million)?\s?\+|plus\b|and above|from £/i.test(bandTxt) && !/up to|under|below|less than|not exceed|max/i.test(bandTxt) ? [vals[0], 1e9] : [0, vals[0]];
  return null;
}
function classify(it, pageVat) {
  const {v, hi, label, pre, before, tail, s, ctx, colVat} = it;
  if (process.env.FDEBUG) DBG = `[${label.slice(-45)}|£|${tail.slice(0, 25)}] row=${ctx.row.slice(0, 40)} col=${ctx.col.slice(0, 30)} h=${(ctx.heads[0] || '').slice(0, 40)}`;
  // a claim value or a threshold, not a fee: "claims up to £10,000:"
  if (/(up to|over|under|below|above|between|exceeding|not exceeding|valued? (at|of)|worth|claims? (of|for)|debts? (of|up to)|estates? (of|up to|worth))\s*$/i.test(label) && /^\s*(:|–|-|and|to\b|in value|or (less|more))/i.test(tail + ' ')) return null;
  const near = (label + ' £ ' + tail).replace(/\s+/g, ' ');
  const hourly = HOURLY.test(tail) || /per hour|hourly/i.test(ctx.col) || (/hourly|per hour/i.test(label) && !/fixed/i.test(label));
  if (/per (month|annum|year|week|day|page|letter|minute|unit|mile)|\/month|\bpcm\b|\bpa\b|a month|monthly|%/i.test(tail)) return null;
  const labels = [label, ctx.row, ctx.col].join(' ');
  if (DISB.test(labels) && !LEGAL.test(labels)) return null;
  if (/\btotal\b|in total|altogether|overall/i.test(label) && !LEGAL.test(label)) return null;
  // totals, and amounts that are the VAT itself: "(£180 total)", "£260 VAT", "(+ £300 VAT)"
  if (/total/i.test(ctx.col) || /total/i.test(ctx.row) || /^\W*total/i.test(tail) || /total(l)?ing|total of|totals?\W*$|= ?\W*$/i.test(label)) return null;
  if (/^\s*\)?\s*vat\b(?!\s*(inc|incl|included|exc|excl|extra|on top|payable|exclusive|inclusive))/i.test(tail) || /(\+|plus|add)\s*$/i.test(label) && /^\s*vat/i.test(tail)) return null;
  // a value, not a fee: "debts up to £5,000", "if our fee exceeds £1,500"
  if (/(debts?|claims?|estates?|propert(y|ies)|values?|valued|worth|sums?|amounts?|exceed(ing|s)?|in.excess of|threshold( of)?|limit( of)?|turnover|salary|earnings)\s*(of|is|up to|between|over|under|below|above|exceeding|from|to|at|not exceeding|less than|more than)?\s*$/i.test(label)) return null;
  // add-ons to a base fee aren't the fee
  if (/supplement|additional|extra\b|add.?on|uplift|surcharge|per (additional|extra)|each additional|further|mortgage lender|acting for (the )?lender|gifted deposit|help to buy (isa|equity)|lifetime isa|new.build supplement|unregistered|express|discount|saving|off\b|reduced|reduction/i.test(label + ' ' + ctx.row) || /supplement|additional (fees|charges|costs)|extras|add.?ons|disbursements|third.party/i.test(ctx.heads[0] || '')) return null;
  const vat = VAT_EX.test(tail) || VAT_EX.test(label.slice(-30)) || VAT_EX.test(ctx.col) ? 'ex' : VAT_IN.test(tail) || VAT_IN.test(label.slice(-30)) || VAT_IN.test(ctx.col) ? 'inc' : pageVat || '?';
  const ex = x => vat === 'inc' ? Math.round(x / 1.2) : x;
  if (hourly) {
    const g = [label, ctx.row, ctx.col, ctx.cap].join(' ');
    const grade = /partner|director|grade a\b|head of|principal|senior solicitor|consultant|over 8|8\+? years|more than 8/i.test(g) ? 'p' : /trainee|paralegal|grade d\b|legal assistant|assistant|support|secretar|clerk|apprentice/i.test(g) ? 'j' : /solicitor|associate|grade [bc]\b|legal executive|cilex|chartered|lawyer|fee earner|caseworker|adviser/i.test(g) ? 's' : 'x';
    if (ex(v) < BOUNDS.hr[0] || ex(hi) > BOUNDS.hr[1]) return null;
    return {k: 'hr.' + grade, v: ex(v), hi: ex(hi), vat};
  }
  const svc = firstSvc(label, ctx.row, ctx.col, pre, ctx.cap, s.length < 260 ? s : '', ...ctx.heads, ctx.title, ctx.path);
  if (!svc) return null;
  const all = [label, ctx.row, ctx.col, pre, ctx.cap, ...ctx.heads].join(' | ');
  let key = svc;
  if (svc === 'conv') {
    // property value bands are amounts too: anything over £20,000 here is a price, not a fee
    if (v >= 20000) return null;
    const SUBW = /purchas|buy|sale|sell|re-?mortgag|transfer of equity/i, t = [label, ctx.row, ctx.col].join(' ');
    const lastSub = ((before || '').match(/purchas\w*|buy\w*|sales?\b|sell\w*|re-?mortgag\w*|transfer of equity/gi) || []).pop();
    const t2 = SUBW.test(t) ? t : SUBW.test(pre) ? pre : lastSub || [ctx.cap, ...ctx.heads].find(x => SUBW.test(x || '')) || '';
    const r = /re-?mortgag/i.test(t2), te = /transfer of equity/i.test(t2), p = /purchas|buying|\bbuy\b|acquisition/i.test(t2), sl = /\bsales?\b|selling|\bsell\b/i.test(t2);
    const either = p && sl && /(sale|selling|sell)\s*(or|\/)\s*(a\s*)?(purchas|buy)|(purchas\w*|buy\w*)\s*(or|\/)\s*(a\s*)?(sale|sell)/i.test(t2);
    const sub = r ? 'r' : te ? 't' : p && !sl ? 'p' : sl && !p ? 's' : either ? 'ps' : 'x';
    const lease = /leasehold/i.test(t2) && !/freehold (or|and|\/) leasehold|leasehold (or|and|\/) freehold/i.test(t2);
    key = 'conv.' + sub + (lease && /^(p|s|ps)$/.test(sub) ? 'l' : '');
    const bandTxt = ctx.row || ctx.col ? [ctx.row, ctx.col].join(' | ') : pre;
    const band = bandOf(bandTxt, 20000, v, hi);
    if (key.startsWith('conv.ps')) return [chk(key.replace('ps', 'p'), ex(v), ex(hi), vat, band), chk(key.replace('ps', 's'), ex(v), ex(hi), vat, band)].filter(Boolean);
    return chk(key, ex(v), ex(hi), vat, band);
  }
  if (svc === 'prob') {
    const g = /grant only|grant of probate only|obtain(ing)? (the |a )?grant|grant (of probate )?(application|only)|application for (the |a )?grant|apply(ing)? for (the |a )?(grant|probate)|probate application/i.test(all), f = /full (estate |probate )?(administration|service)|complete (estate )?administration|full probate|whole estate|entire estate|administration of the (whole |entire )?estate|estate administration service/i.test(all);
    const bt = ctx.row || ctx.col ? [ctx.row, ctx.col].join(' | ') : /estate/i.test(pre) ? pre : '';
    return chk(g && !f ? 'prob.g' : f && !g ? 'prob.f' : 'prob.x', ex(v), ex(hi), vat, bt ? bandOf(bt, 10000, v, hi) : null);
  }
  if (svc === 'debt') { // fees by the size of the debt: "Debts up to £5,000", "Claims of £10,001 to £25,000"
    const bt = ctx.row || ctx.col ? [ctx.row, ctx.col].join(' | ') : /(debts?|claims?|sums?|invoices?|owed)\b/i.test(pre) ? pre : '';
    return chk('debt', ex(v), ex(hi), vat, bt && /£|\d,\d{3}/.test(bt) ? bandOf(bt, 100, v, hi) : null);
  }
  if (svc === 'wills' || svc === 'lpa') return chk(svc + (/mirror|joint|couple|pair|two (wills|lpas|lasting)|both|each of you|per couple/i.test([label, ctx.row, ctx.col, ctx.cap, pre, ctx.heads[0]].join(' ')) ? '.m' : '.s'), ex(v), ex(hi), vat);
  return chk(svc, ex(v), ex(hi), vat);
}
function chk(k, v, hi, vat, band) {
  const b = BOUNDS[k] || BOUNDS[k.replace(/l$/, '')] || BOUNDS[k.split('.')[0]];
  if (v < b[0] || hi > b[1] || hi < v) return null;
  return {k, v, hi, vat, ...(band ? {band} : {}), ...(DBG ? {dbg: DBG} : {})};
}
let DBG = '';

// One firm's figures: for each kind of matter, the lowest and highest fee, the VAT basis most used, the page,
// and, for conveyancing, the fee for a £250,000 property where the firm quotes by price band.
export function summarise(items, urls) {
  const by = {};
  for (const it of items) (by[it.k] ||= []).push(it);
  const p = {};
  for (let [k, l] of Object.entries(by)) {
    // a stray figure far from the firm's other fees for the same work is usually an add-on or a misread
    if (l.length >= 3) { const v = l.map(x => x.v).sort((a, z) => a - z), m = v[v.length >> 1]; l = l.filter(x => x.v >= m * 0.4 && x.hi <= m * 4); if (!l.length) continue; }
    const vats = l.map(x => x.vat).filter(x => x !== '?'), vat = vats.length ? (vats.filter(x => x === 'ex').length >= vats.length / 2 ? 'ex' : 'inc') : '?';
    const r = {lo: Math.min(...l.map(x => x.v)), hi: Math.max(...l.map(x => x.hi)), n: l.length, vat, pg: l[0].pg ?? 0};
    const banded = k.startsWith('conv.') ? l.filter(x => x.band && x.band[0] <= 250000 && x.band[1] >= 250000) : [];
    if (banded.length) r.b250 = Math.min(...banded.map(x => x.v));
    // conveyancing, probate and debt recovery: keep the firm's fee table by property price, estate value or debt
    // size, so a fee can be looked up for any value
    if (/^(conv\.|prob\.|debt$)/.test(k)) { const tb = {}; for (const x of l) if (x.band) { const id = x.band[0] + '-' + x.band[1]; tb[id] = Math.min(tb[id] ?? 1e9, x.v); }
      const rows = Object.entries(tb).map(([id, v]) => [...id.split('-').map(Number), v]).sort((a, z) => a[0] - z[0] || a[1] - z[1]);
      if (rows.length >= 2 && rows.length <= 30) r.bands = rows.map(([a, b, v]) => [a, b >= 1e9 ? null : b, Math.round(v)]); }
    p[k] = r;
  }
  return {pages: urls, ...(Object.keys(p).length ? {p} : {})};
}

// ---------- runs ----------
const MAIN = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (!MAIN) { /* imported */ }
else if (opt('--parse')) {
  const items = readPrices(fs.readFileSync(opt('--parse'), 'utf8'), args[args.indexOf('--parse') + 2] || '');
  for (const x of items) console.log(x.k.padEnd(9), String(x.v).padStart(7), x.hi !== x.v ? '-' + x.hi : '', x.vat, x.band ? JSON.stringify(x.band) : '', x.dbg || '');
  console.log(JSON.stringify(summarise(items.map(x => ({...x, pg: 0})), ['page']), null, 1));
} else if (opt('--dumped')) {
  const dir = opt('--dumped'), by = {};
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.html')).sort()) { const n = f.split('-')[0], html = fs.readFileSync(path.join(dir, f), 'utf8'), url = (html.match(/^<!-- (\S+) -->/) || [])[1] || ''; (by[n] ||= []).push([url, html]); }
  const res = {};
  for (const [n, pgs] of Object.entries(by)) res[n] = summarise(pgs.flatMap(([u, h], i) => readPrices(h, u).map(x => ({...x, pg: i}))), pgs.map(x => x[0]));
  console.log(JSON.stringify(res, null, 1));
} else if (opt('--shard')) {
  const shard = +opt('--shard'), of = +opt('--of'), dir = opt('--out') || 'part', dump = opt('--dump');
  const web = JSON.parse(fs.readFileSync(path.join(OUT, 'web.json'), 'utf8'));
  const todo = Object.entries(web).filter(([, w]) => w.url && !w.lost).sort((a, z) => a[0].localeCompare(z[0])).filter((x, i) => i % of === shard).map(([n, w]) => ({...w, n}));
  if (+process.env.LIMIT) todo.splice(+process.env.LIMIT);
  if (dump) fs.mkdirSync(dump, {recursive: true});
  log('shard', shard, 'of', of + ':', todo.length, 'firm websites');
  const res = {}; let priced = 0;
  await pool(todo, +(process.env.CONCURRENCY || 32), async w => {
    try { res[w.n] = await Promise.race([crawlFees(w, dump), new Promise(r => setTimeout(() => r({at: TODAY, err: 'slow'}), 150000))]); if (res[w.n].p) priced++; }
    catch (e) { res[w.n] = {at: TODAY, err: String(e).slice(0, 80)}; }
  });
  fs.mkdirSync(dir, {recursive: true}); fs.writeFileSync(path.join(dir, `fees-${shard}.json`), JSON.stringify(res));
  log('shard', shard, 'done:', priced, 'of', todo.length, 'sites publish prices we could read');
} else if (opt('--merge')) {
  const fees = fs.existsSync(FEES) ? JSON.parse(fs.readFileSync(FEES, 'utf8')) : {};
  const events = [], ev = (n, t, a, b) => events.push(Object.fromEntries(Object.entries({d: TODAY, n, t, a, b}).filter(([, v]) => v !== undefined && v !== '')));
  const WATCH = ['conv.p', 'conv.s', 'prob.g', 'prob.f', 'wills.s', 'hr.p'];
  // the first run is a baseline, not news; RESET=1 re-reads without logging changes (after the reader itself changes)
  const quiet = !Object.values(fees).some(x => x.p) || process.env.RESET === '1';
  for (const f of fs.readdirSync(opt('--merge'), {recursive: true})) {
    if (!/fees-\d+\.json$/.test(String(f))) continue;
    for (const [n, r] of Object.entries(JSON.parse(fs.readFileSync(path.join(opt('--merge'), String(f)), 'utf8')))) {
      const o = fees[n];
      if (r.err && o) { fees[n] = {...o, err: r.err, errAt: TODAY}; continue; }
      if (!quiet && r.p && !(o && o.p)) ev(n, 'prices-found', undefined, Object.keys(r.p).length);
      if (!quiet && r.p && o && o.p) for (const k of WATCH) {
        const a = o.p[k] && (o.p[k].b250 ?? o.p[k].lo), b = r.p[k] && (r.p[k].b250 ?? r.p[k].lo);
        if (a && b && Math.abs(b - a) / a >= 0.03 && (o.p[k].b250 != null) === (r.p[k].b250 != null)) ev(n, 'price-changed', k + ' ' + a, String(b));
      }
      fees[n] = {...r, first: (o && o.first) || (r.p ? TODAY : undefined)};
      if (!fees[n].first) delete fees[n].first;
    }
  }
  writeMap(FEES, fees);
  if (events.length) { const file = path.join(OUT, 'events.json'); const all = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []; fs.writeFileSync(file, '[\n' + [...all, ...events].map(x => JSON.stringify(x)).join(',\n') + '\n]\n'); }
  const src = JSON.parse(fs.readFileSync(path.join(OUT, 'source.json'), 'utf8')); src.feesCrawled = new Date().toISOString(); src.firmsWithPrices = Object.values(fees).filter(x => x.p).length;
  fs.writeFileSync(path.join(OUT, 'source.json'), JSON.stringify(src, null, 2) + '\n');
  log('merged:', src.firmsWithPrices, 'firms with published prices,', events.length, 'changes logged');
}
