#!/usr/bin/env node
// Official statistics that put SolicitorData's own figures in context. Run monthly by .github/workflows/official-stats.yml.
//  - SRA regulated community statistics: the monthly tables on six public pages (solicitor numbers, firm types,
//    firms opening and closing, closure reasons). Read as published, respecting robots.txt; only the numbers are kept.
//  - HM Land Registry UK House Price Index: monthly average price and sales volume for every region and local
//    authority, from the full open-data file (Open Government Licence).
// Writes data/official.json: {sra:{pulled, pages:{key:{url, title, tables:[{head, rows}]}}}, hpi:{pulled, file, areas:{name:{code, m:{"YYYY-MM":[price, sales]}}}}}
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import {Readable} from 'node:stream';
import {UA, allowed} from './web-crawl.mjs';

const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'data', 'official.json');
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};

// ---------- SRA ----------
const SRA = 'https://www.sra.org.uk/sra/research-publications/regulated-community-statistics/data/';
const PAGES = {solicitors:'population_solicitors', firms:'solicitor_firms', openClose:'firms_opened_closed', closures:'firm_closure_breakdown', admission:'routes_admission', rights:'higher_rights_of_audience'};
const cellText = h => h.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '’').replace(/\s+/g, ' ').trim();
function tables(html) {
  return [...html.matchAll(/<table\b[\s\S]*?<\/table>/gi)].map(([t]) => {
    const rows = [...t.matchAll(/<tr\b[\s\S]*?<\/tr>/gi)].map(([r]) => [...r.matchAll(/<t([hd])\b[^>]*>([\s\S]*?)<\/t\1>/gi)].map(c => cellText(c[2])));
    const caption = cellText((t.match(/<caption\b[^>]*>([\s\S]*?)<\/caption>/i) || [])[1] || '');
    const hi = rows.findIndex(r => r.length > 1);
    return {caption, head: rows[hi] || [], rows: rows.slice(hi + 1).filter(r => r.length)};
  }).filter(t => t.rows.length);
}
async function sra() {
  const pages = {};
  for (const [k, slug] of Object.entries(PAGES)) {
    const url = SRA + slug + '/';
    if (!(await allowed(url))) { log('robots.txt disallows', url); continue; }
    try {
      const res = await fetch(url, {headers: {'user-agent': UA, accept: 'text/html'}, signal: AbortSignal.timeout(30000)});
      if (!res.ok) { log('SRA', k, res.status); continue; }
      const html = await res.text();
      const title = cellText((html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || '');
      const t = tables(html), old = prev.sra?.pages?.[k]?.tables || [];
      // keep months that have dropped off the page: rows are keyed by their first cell, the newest reading wins
      t.forEach((x, i) => { const o = old[i]; if (o && o.head.join('|') === x.head.join('|')) { const seen = new Set(x.rows.map(r => r[0])); x.rows.push(...o.rows.filter(r => !seen.has(r[0]))); } });
      pages[k] = {url, title, tables: t};
      log('SRA', k, pages[k].tables.map(t => t.rows.length + ' rows').join(', ') || 'no tables');
    } catch (e) { log('SRA', k, e.message); }
    await new Promise(r => setTimeout(r, 2000));
  }
  return Object.keys(pages).length ? {pulled: new Date().toISOString(), pages: {...(prev.sra?.pages || {}), ...pages}} : prev.sra;
}

// ---------- Land Registry UK HPI ----------
const csv = line => { const out = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
const HPI = 'https://publicdata.landregistry.gov.uk/market-trend-data/house-price-index-data/';
async function hpi() {
  const now = new Date();
  for (let back = 0; back < 6; back++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1)), ym = d.toISOString().slice(0, 7);
    if (prev.hpi?.file?.includes(ym)) { log('HPI', ym, 'already read'); return prev.hpi; }
    const url = `${HPI}UK-HPI-full-file-${ym}.csv`;
    const res = await fetch(url, {headers: {'user-agent': UA}, signal: AbortSignal.timeout(600000)}).catch(() => null);
    if (!res || !res.ok) { log('HPI', ym, res ? res.status : 'failed'); res?.body?.cancel().catch(() => {}); continue; }
    const since = new Date(Date.UTC(now.getUTCFullYear() - 6, 0, 1)).toISOString().slice(0, 7);
    const rl = readline.createInterface({input: Readable.fromWeb(res.body), crlfDelay: Infinity});
    let head = null, ix = {}; const areas = {};
    for await (const line of rl) {
      const c = csv(line);
      if (!head) { head = c; c.forEach((h, i) => ix[h.trim()] = i); continue; }
      const dm = c[ix.Date]?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/) || c[ix.Date]?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!dm) continue;
      const m = dm[3].length === 4 ? `${dm[3]}-${dm[2]}` : `${dm[1]}-${dm[2]}`;
      if (m < since) continue;
      const name = c[ix.RegionName], price = +c[ix.AveragePrice], sales = c[ix.SalesVolume] === '' ? null : +c[ix.SalesVolume];
      const a = areas[name] ||= {code: c[ix.AreaCode], m: {}};
      a.m[m] = [Number.isFinite(price) ? Math.round(price) : null, Number.isFinite(sales) ? sales : null];
    }
    log('HPI', ym, Object.keys(areas).length, 'areas');
    return {pulled: new Date().toISOString(), file: url, areas};
  }
  return prev.hpi;
}

const out = {sra: await sra(), hpi: await hpi()};
fs.writeFileSync(OUT, JSON.stringify(out) + '\n');
log('wrote', OUT, Math.round(fs.statSync(OUT).size / 1024) + ' KB');
