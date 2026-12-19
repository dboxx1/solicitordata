// SolicitorData firm profile layout.
// One transform for both page kinds: the static build runs it over each firm page (Node + linkedom),
// and the in-browser preview (firm/index.html) runs it after firm.js has drawn a firm.
// It reads the profile's sections and lays them out for two readers: people choosing a solicitor
// (hero, score, prices, checks, contact) and analysts (market position, accounts, company, owners,
// borrowing, timeline, data downloads).
(function (g, f) { const api = f(); if (typeof module === 'object' && module.exports) module.exports = api; else g.SDFX = api; })(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const gb = v => Number(v).toLocaleString('en-GB');
  const pc = v => (Math.round(v) === v ? v : v.toFixed(0)) + '%';
  const W = {reg: 45, age: 25, web: 15, fee: 15};
  const band = s => s >= 85 ? 'Excellent' : s >= 70 ? 'Good' : s >= 50 ? 'Fair' : 'Low';
  const REGIONS = ['London', 'South East', 'East of England', 'South West', 'West Midlands', 'East Midlands', 'Yorkshire and the Humber', 'North West', 'North East', 'Wales', 'Scotland', 'Northern Ireland'];
  let AS_OF = '12 December 2026';
  const ASOF_ISO = '2026-12-12';
  const LAW99 = ''; // was https://law99.co.uk/audit/ (audit box off for now)
  const T = Date.parse(ASOF_ISO + 'T12:00:00Z');
  const yearsOf = inc => inc ? Math.max(0, (T - Date.parse(inc + 'T12:00:00Z')) / 31557600000) : 0;
  const partsOf = (checks, yrs, web, fee) => ({reg: Math.round(W.reg * (checks || 0) / 6), age: Math.round(W.age * Math.min(yrs, 20) / 20), web: web ? W.web : 0, fee: fee ? W.fee : 0});

  const I = {
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 1 7 7c0 5.2-7 13-7 13S5 14.2 5 9a7 7 0 0 1 7-7zm0 4.3a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4z"/></svg>',
    web: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm2.9 11H9.1c.2 2.6 1.2 4.9 2.9 6.6 1.7-1.7 2.7-4 2.9-6.6zm4.9 0h-2.9a13 13 0 0 1-1.7 5.9A8 8 0 0 0 19.8 13zM7.1 13H4.2a8 8 0 0 0 4.6 5.9A13 13 0 0 1 7.1 13zm1.7-7.9A8 8 0 0 0 4.2 11h2.9a13 13 0 0 1 1.7-5.9zM12 4.4c-1.7 1.7-2.7 4-2.9 6.6h5.8c-.2-2.6-1.2-4.9-2.9-6.6zm3.2.7a13 13 0 0 1 1.7 5.9h2.9a8 8 0 0 0-4.6-5.9z"/></svg>',
    reg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2 3 6v6c0 5 3.8 9.4 9 10 5.2-.6 9-5 9-10V6zm-1.2 13.6-3.6-3.6 1.6-1.6 2 2 4.8-4.8 1.6 1.6z"/></svg>',
    doc: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 2h8l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm7 1.5V8h4.5zM8 12v1.8h8V12zm0 4v1.8h8V16z"/></svg>',
    ext: '\u2060<span class="xa" aria-hidden="true"></span>',
    tick: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    dash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 12h10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>',
  };

  // Everything the layout needs beyond the page itself: score, ranks, benchmarks.
  function makeCtx(o, bench) {
    const b = bench && bench.f && bench.f[o.n];
    const yrs = yearsOf(o.inc), parts = partsOf(o.checks, yrs, o.web, o.fee);
    const score = b ? b[0] : parts.reg + parts.age + parts.web + parts.fee;
    const tw = bench && bench.tw[o.town], rg = bench && bench.rg[o.rgi], uk = bench && bench.uk;
    return Object.assign({ix: 'index.html'}, o, {
      yrs, parts, score, band: band(score),
      tr: b ? b[1] : null, uk: b ? b[2] : null, ukN: bench ? bench.ukN : null, tn: tw ? tw.n : null,
      yPctUK: b ? b[3] : null, yPctTown: b ? b[4] : null, sPctUK: b ? b[5] : null, sPctTown: b ? b[6] : null,
      twS: tw, rgS: rg, ukS: uk, rgName: REGIONS[o.rgi] || '',
    });
  }

  const ring = (s, big) => `<div class="fxring${big ? ' big' : ''}" role="img" aria-label="SolicitorData Score ${s} out of 100"><svg viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="fxg${big ? 'b' : 's'}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#E08A4A"/><stop offset=".32" stop-color="#E7C35A"/><stop offset=".62" stop-color="#B9D48A"/><stop offset="1" stop-color="#9FD6C9"/></linearGradient></defs><circle class="t" cx="60" cy="60" r="52"/><circle class="v" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="${s} 100" stroke="url(#fxg${big ? 'b' : 's'})"/></svg><div><b>${s}</b><small>/100</small></div></div>`;
  const bar = (v, max) => `<div class="fxbar"><i style="width:${Math.max(2, Math.round(100 * v / max))}%"></i></div>`;
  const pos = (p, label) => `<div class="fxpos"><div class="fxposl"><span>${label}</span><b>${p}%</b></div><div class="fxpost" aria-hidden="true"><i style="left:${Math.min(98, Math.max(2, p))}%"></i></div></div>`;

  function layout(doc, main, C) {
    if (C.asOf) AS_OF = C.asOf;
    const $ = (s, el) => (el || main).querySelector(s), $$ = (s, el) => [...(el || main).querySelectorAll(s)];
    const txt = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
    const hero = $('header.phero');
    if (!hero) return;
    // ---- read the profile as drawn
    const name = txt($('h1', hero));
    const pkEl = $('.pk', hero), pkText = txt(pkEl), pkKind = (($('.pk i', hero) || {}).className || 'k-ok').replace('k-', '');
    const monoEl = $('.mono', hero); if (monoEl) monoEl.classList.add('fxlogo');
    const mono = monoEl ? monoEl.outerHTML : '';
    const sub = txt($('.sub', hero));
    const b1 = $('.acts a.b1', hero), b2 = $('.acts a.b2', hero);
    const webUrl = b1 && /^Visit/.test(txt(b1)) ? b1.getAttribute('href') : null;
    const regUrl = b2 ? b2.getAttribute('href') : 'https://www.sra.org.uk/consumers/register/';
    const glance = {}; $$('.glance span', hero).forEach(s => { const v = s.nextElementSibling; if (v) glance[txt(s)] = v.innerHTML; });
    const sec = id => main.querySelector('#' + id);
    const kvMap = el => { const m = {}; if (!el) return m; $$('dt', el).forEach(dt => { const dd = dt.nextElementSibling; if (dd) m[txt(dt)] = dd; }); return m; };
    const co = kvMap(sec('company')), wk = kvMap(sec('web'));
    const addr = co['Registered office'] ? txt(co['Registered office']) : '';
    const host = webUrl ? webUrl.replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, '') : '';
    const sra = glance['SRA number'] ? glance['SRA number'].replace(/<[^>]+>/g, '').trim() : (wk['SRA number'] ? txt(wk['SRA number']).split('·')[0].trim() : '');
    const telEl = wk['Phone'] && wk['Phone'].querySelector('a[href^="tel:"]'), tel = telEl ? telEl.outerHTML : '';
    const offices = wk['Offices listed'] ? txt(wk['Offices listed']) : '';
    const coNum = co['Company number'] ? co['Company number'].innerHTML : esc(C.n);
    const isEW = !C.nation || C.nation === 'England' || C.nation === 'Wales';
    const regName = isEW ? 'SRA' : C.nation === 'Scotland' ? 'Law Society of Scotland' : 'Law Society NI';
    const regBtn = isEW ? 'Check the SRA record' : 'Check with the ' + regName;
    const side = {}; $$('.side > section').forEach(s => { const h = txt($('h2', s)); if (/^Before you instruct/.test(h)) side.tips = s; else if (/^Same address/.test(h)) side.same = s; else if (/^Open tenders/.test(h)) side.tend = s; else if (/^Solicitors in/.test(h)) side.town = s; });
    const related = sec('related'), pn = $('nav.pn');
    const town = C.town || '', townLink = C.townUrl ? `<a href="${esc(C.townUrl)}">${esc(town)}</a>` : esc(town);

    // ---- adapt the existing sections
    // long lists and tables: the first 10 rows, a fade and "Show all N". The rest stay in the page (so search engines
    // read them); a checkbox and label open them with CSS alone, on static and in-browser pages alike
    const CLIP_NOUN = {directors:'officers', owners:'owners', history:'events', charges:'charges', contracts:'contracts', licence:'licences', hse:'notices', ea:'actions', cqc:'locations', ofsted:'settings', related:'firms'};
    let clipN = 0;
    $$('section[id]').forEach(s => {
      const lists = [...$$('table.tbl > tbody', s).filter(b => !b.closest('table').classList.contains('stmt')), ...$$('ul.ppl', s)];
      lists.forEach(l => {
        if (l.closest('.fxmore, .clip')) return;
        const rows = [...l.children].filter(c => /^(TR|LI)$/.test(c.tagName));
        if (rows.length <= 12) return;
        const host = l.tagName === 'TBODY' ? (l.closest('.tblw') || l.closest('table')) : l;
        const id = 'clip-' + s.id + '-' + (++clipN), box = doc.createElement('div'), cb = doc.createElement('input'), lab = doc.createElement('label');
        box.className = 'clip'; cb.setAttribute('type', 'checkbox'); cb.setAttribute('id', id); cb.className = 'clipx vh';
        lab.setAttribute('for', id); lab.className = 'clipb';
        lab.innerHTML = `<span class="clipm">Show all ${gb(rows.length)}${CLIP_NOUN[s.id] ? ' ' + CLIP_NOUN[s.id] : ''}</span><span class="clipl">Show fewer</span>`;
        host.parentNode.insertBefore(box, host); box.appendChild(cb); box.appendChild(host); box.appendChild(lab);
      });
    });
    const card = el => { if (!el) return ''; el.classList.remove('card'); el.classList.add('fxc'); $$('h2[style]', el).forEach(h => h.removeAttribute('style')); $$('header>span[style]', el).forEach(s => s.removeAttribute('style')); return el.outerHTML; };
    // About: two paragraphs up front, the rest on request
    const ov = sec('overview');
    if (ov) {
      const ps = $$('.ovw p', ov);
      if (ps.length > 2) {
        const more = doc.createElement('details'); more.className = 'fxmore';
        more.innerHTML = '<summary>Read the full summary</summary>';
        ps.slice(2).forEach(p => more.appendChild(p));
        $('.ovw', ov).appendChild(more);
      }
      const hd = $('header h2', ov); if (hd) hd.textContent = 'About';
    }
    // Prices: say how each one compares with the UK median
    const pr = sec('prices');
    if (pr) $$('dd', pr).forEach(dd => {
      const cmp = $('.cmp', dd); if (!cmp) return;
      const m = /£([\d,]+)/.exec(txt(cmp)), own = /£([\d,]+)/.exec(txt(dd).replace(txt(cmp), ''));
      if (!m || !own) return;
      const med = +m[1].replace(/,/g, ''), p = +own[1].replace(/,/g, ''), d = Math.round(100 * (p - med) / med);
      const tag = doc.createElement('span');
      tag.className = 'fxd ' + (Math.abs(d) < 5 ? 'eq' : d < 0 ? 'lo' : 'hi');
      tag.textContent = Math.abs(d) < 5 ? 'In line with the UK median' : `${Math.abs(d)}% ${d < 0 ? 'below' : 'above'} the UK median`;
      dd.insertBefore(tag, cmp);
    });
    // Checks: compact two-column list
    const ck = sec('score'); if (ck) { const hd = $('header h2', ck); if (hd) hd.textContent = 'Register checks'; }
    // Timeline: the latest eight events, the rest on request
    const hi = sec('history');
    if (hi) { const lis = $$('.tl > li', hi); if (lis.length > 10) { const d = doc.createElement('details'); d.className = 'fxmore fxtlm'; d.innerHTML = `<summary>Show all ${lis.length} events</summary><ol class="tl"></ol>`; lis.slice(8).forEach(li => d.querySelector('ol').appendChild(li)); $('.tl', hi).after(d); } }
    const rg = sec('regulator'); if (rg) { const hd = $('header h2', rg); if (hd) hd.textContent = 'Regulation'; }

    // ---- new pieces
    const P = C.parts, tw = C.twS, rgS = C.rgS, uk = C.ukS;
    const statusCls = pkKind === 'ok' ? 'ok' : 'warn';
    const badges = `<span class="fxb ${statusCls}"><i></i>${esc(pkText || 'Active on Companies House')}</span>`
      + (sra ? `<span class="fxb sra">${I.reg}SRA number ${esc(sra)}</span>` : '')
      + (C.llp ? '<span class="fxb">LLP</span>' : '');
    const areas = (C.areas || []).filter(Boolean);
    const chips = areas.length ? `<div class="fxpa">${areas.slice(0, 6).map(a => `<span>${esc(a)}</span>`).join('')}${areas.length > 6 ? `<span class="more">+${areas.length - 6} more</span>` : ''}</div>` : '';
    const acts = (cls) => `<div class="fxacts${cls ? ' ' + cls : ''}">${webUrl ? `<a class="fxbtn pri" href="${esc(webUrl)}" rel="nofollow noopener" target="_blank">Visit website${I.ext}</a>` : ''}<a class="fxbtn${webUrl ? '' : ' pri'}" href="${esc(regUrl)}" rel="noopener" target="_blank">${esc(regBtn)}${I.ext}</a></div>`;
    const rankLines = [C.tr && C.tn ? `<li><b>#${gb(C.tr)}</b> of ${gb(C.tn)} firms in ${townLink}</li>` : '', C.uk ? `<li><b>#${gb(C.uk)}</b> of ${gb(C.ukN)} in the UK</li>` : ''].join('');
    const heroHtml = `<section class="fxh" id="top"><div class="fxw fxhg">
      <div class="fxhl">
        <div class="fxid">${mono}<div><h1>${esc(name)}</h1><p class="fxmeta">${esc(sub)}${C.rgName && C.rgName !== town ? ' · ' + esc(C.rgName) : ''}</p></div></div>
        <div class="fxbad">${badges}</div>
        <ul class="fxfacts">${addr ? `<li>${I.pin}<span>${esc(addr)}</span></li>` : ''}${webUrl ? `<li>${I.web}<a href="${esc(webUrl)}" rel="nofollow noopener" target="_blank">${esc(host)}</a></li>` : ''}<li>${I.doc}<span>Company ${coNum}</span></li></ul>
        ${chips}
        ${acts('')}
      </div>
    </div></section>`;

    const tile = (label, value, pts, max, cmp) => `<div class="fxt"><p class="fxtl">${label}</p><p class="fxtv">${value}</p>${bar(pts, max)}<p class="fxtp">${pts} of ${max} points</p>${cmp ? `<p class="fxcmp">${cmp}</p>` : ''}</div>`;
    const yr = Math.floor(C.yrs);
    const where = tw && C.tn >= 10 ? town + ' firms' : 'UK firms', pick = k => (tw && C.tn >= 10 ? tw : uk) || {};
    const scoreHtml = `<section class="fxc" id="fxscore"><header><h2>SolicitorData Score</h2><span class="fxtag">${C.score} / 100 · ${C.band}</span></header>
      <div class="fxsum">${ring(C.score, true)}<div class="fxsct"><p class="fxband b-${C.band.toLowerCase()}">${C.band}</p><ul class="fxrk">${rankLines}</ul><p class="fxsn">How complete and up to date this firm’s public record is, from four measures.</p></div></div>
      <div class="fxsg">
        ${tile('Register health', `${C.checks}/6 checks`, P.reg, W.reg, pick().p6 != null ? `${pc(pick().p6)} of ${esc(where)} pass all six` : '')}
        ${tile('Track record', yr < 1 ? 'Under a year' : `${yr} year${yr === 1 ? '' : 's'} trading`, P.age, W.age, C.yPctTown != null && C.tn >= 10 ? `Trading longer than ${C.yPctTown}% of ${esc(town)} firms` : C.yPctUK != null ? `Trading longer than ${C.yPctUK}% of UK firms` : '')}
        ${tile('Website', C.web ? 'Linked to this company' : 'Not linked yet', P.web, W.web, pick().pw != null ? `${pc(pick().pw)} of ${esc(where)} have one we can link` : '')}
        ${tile('Published prices', C.fee ? 'Publishes prices' : 'None found', P.fee, W.fee, pick().pf != null ? `${pc(pick().pf)} of ${esc(where)} publish prices` : '')}
      </div>
      <details class="fxhow"><summary>How the score works</summary><div><p>The SolicitorData Score measures how complete and up to date a firm’s public record is, out of 100. It is worked out the same way for all ${gb(C.ukN || 11986)} firms, from public records only, and firms can’t pay to change it.</p><ul><li><b>Register health, 45 points:</b> the six Companies House checks below, 7.5 points each.</li><li><b>Track record, 25 points:</b> years trading, up to 20 years.</li><li><b>Website, 15 points:</b> a website we can link to this company, because it shows the company number or registered office.</li><li><b>Published prices, 15 points:</b> prices published on that website.</li></ul><p>It isn’t a rating of legal skill or client service. <a href="${esc(C.root)}about/${C.ix}#score">Full method</a></p></div></details>
    </section>`;

    const contact = `<section class="fxc fxcon"><header><h2>Contact and details</h2></header><dl class="fxdl">
      ${webUrl ? `<div><dt>Website</dt><dd><a href="${esc(webUrl)}" rel="nofollow noopener" target="_blank">${esc(host)}${I.ext}</a></dd></div>` : ''}
      ${tel ? `<div><dt>Phone</dt><dd>${tel}</dd></div>` : ''}
      ${addr ? `<div><dt>Registered office</dt><dd>${esc(addr)}</dd></div>` : ''}
      <div><dt>${isEW ? 'SRA number' : 'Regulator'}</dt><dd>${sra ? `${esc(sra)} <small>as published on its website</small>` : `<a href="${esc(regUrl)}" rel="noopener" target="_blank">Search the ${esc(regName)} register${I.ext}</a>`}</dd></div>
      <div><dt>Company number</dt><dd>${coNum}</dd></div>
      ${offices ? `<div><dt>Offices listed</dt><dd>${esc(offices)}</dd></div>` : ''}
      ${town ? `<div><dt>Town</dt><dd>${townLink}${C.tn ? ` <small>${gb(C.tn)} firm${C.tn === 1 ? '' : 's'}</small>` : ''}</dd></div>` : ''}
    </dl>${acts('col')}</section>`;

    // the LAW99 audit box: off for now (Joel, 17 Dec 2026); set PROMO to true to bring it back
    const PROMO = false;
    const law = !PROMO ? '' : `<section class="fxlaw"><p class="fxk">For law firms</p><h3>Is this your firm?</h3><p>See how your website, Google rankings and AI search visibility compare with ${C.tn ? `the ${gb(C.tn)} firms in ${esc(town)}` : 'firms near you'}. A free 48-hour audit from LAW99, the agency built on SolicitorData.</p><a class="fxbtn pri" href="${LAW99}?firm=${encodeURIComponent(C.n)}" rel="noopener" target="_blank">Get a free audit${I.ext}</a></section>`;

    // Market position: the analyst's view
    const yn = v => v ? `<span class="fxy">${I.tick}Yes</span>` : `<span class="fxn">${I.dash}No</span>`;
    const col = s => s ? [s.n, s.s, s.y, s.p6, s.pw, s.pf, s.pb] : null;
    const cols = [[town, col(tw)], [C.rgName !== town ? C.rgName : '', col(rgS)], ['UK', col(uk)]].filter(c => c[0] && c[1]);
    const row = (label, mine, i, fmt) => `<tr><th scope="row">${label}</th><td class="me">${mine}</td>${cols.map(c => `<td>${c[1][i] == null ? '—' : fmt(c[1][i])}</td>`).join('')}</tr>`;
    const big = C.acc >= 4;
    const market = `<section class="fxc" id="market"><header><h2>Market position</h2><span class="mute">Against ${cols.map(c => esc(c[0])).join(', ')}</span></header>
      <div class="fxposw">${C.sPctUK != null ? pos(C.sPctUK, 'Higher score than UK firms') : ''}${C.sPctTown != null && C.tn >= 10 ? pos(C.sPctTown, `Higher score than ${esc(town)} firms`) : ''}${C.yPctUK != null ? pos(C.yPctUK, 'Trading longer than UK firms') : ''}</div>
      <div class="tblw"><table class="tbl fxmt" data-nocols><thead><tr><th scope="col">Measure</th><th scope="col" class="me">This firm</th>${cols.map(c => `<th scope="col">${esc(c[0])}</th>`).join('')}</tr></thead><tbody>
        ${row('Firms', '1', 0, gb)}
        ${row('SolicitorData Score <small>median</small>', `<b>${C.score}</b>`, 1, v => String(v))}
        ${row('Years trading <small>median</small>', `<b>${yr}</b>`, 2, v => String(Math.floor(v)))}
        ${row('Passes all six checks', yn(C.checks === 6), 3, pc)}
        ${row('Website linked', yn(C.web), 4, pc)}
        ${row('Publishes prices', yn(C.fee), 5, pc)}
        ${row('Files medium, full or group accounts', yn(big), 6, pc)}
      </tbody></table></div>
      <p class="note">Shares of all firms with a registered office in each area, from the ${AS_OF} snapshot. <a href="${esc(C.root)}explorer/${C.ix}?view=compare">Compare firms</a> · <a href="${esc(C.root)}rankings/${C.ix}">Rankings</a></p>
    </section>`;

    const data = {
      name, company_number: C.n, url: C.url || '', type: co['Type'] ? txt(co['Type']) : '', status: co['Status'] ? txt(co['Status']) : '',
      incorporated: C.inc || '', town, region: C.rgName, nation: C.nation || '', registered_office: addr, website: webUrl || '', sra_number_on_website: sra || '',
      practice_areas: areas, checks_passed: C.checks, solicitordata_score: C.score, score_parts: {register_health: P.reg, track_record: P.age, website: P.web, published_prices: P.fee},
      rank_in_town: C.tr, firms_in_town: C.tn, rank_uk: C.uk, firms_uk: C.ukN, accounts: co['Last accounts'] ? txt(co['Last accounts']) : '', as_of: ASOF_ISO,
      source: 'SolicitorData from Companies House (Open Government Licence v3.0) and the firm’s own website',
    };
    const cite = `SolicitorData (${(AS_OF.match(/\d{4}$/) || ['2026'])[0]}). ${name}: firm profile. ${C.url || ''} (data as of ${AS_OF}).`;
    const dataHtml = `<section class="fxc fxbare" id="data"><header><h2>Use this data</h2><span class="mute">Updated ${AS_OF}</span></header>
      <div class="fxdwrap"><div class="fxacts"><button type="button" class="fxbtn" data-dl="json">Download JSON</button><button type="button" class="fxbtn" data-dl="csv">Download CSV</button><a class="fxbtn ghost" href="${esc(C.root)}api/${C.ix}">API and MCP server</a></div>
      <div class="fxcite"><p class="fxk">Cite this page</p><p class="fxct" id="fxcite">${esc(cite)}</p><button type="button" class="fxcopy" data-copy="fxcite">Copy</button></div></div>
      <p class="note">Register data is public sector information licensed under the Open Government Licence v3.0. Website facts and prices are read from the firm’s own site. <a href="${esc(C.root)}about/${C.ix}#sources">Sources</a></p>
      <script type="application/json" id="fxjson">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
    </section>`;

    // Top-scoring firms in the town (static build passes them in)
    const topHtml = C.top && C.top.length ? `<section class="fxc" id="top-firms"><header><h2>Highest-scoring firms in ${esc(town)}</h2>${C.townUrl ? `<a class="fxlnk" href="${esc(C.townUrl)}">All ${gb(C.tn)}</a>` : ''}</header><ol class="fxtop">${C.top.map(t => `<li><span class="fxrn">${t.r}</span><a href="${esc(t.href)}">${esc(t.name)}</a><span class="fxmeta2">${t.y} yrs</span><span class="fxsp s-${band(t.s).toLowerCase()}">${t.s}</span></li>`).join('')}</ol></section>` : '';

    // Nearby firms: rebuilt as compact cards
    let relHtml = '';
    if (related) {
      const h = txt($('h2', related));
      const items = $$('a.mini', related).map(a => `<a class="fxm" href="${esc(a.getAttribute('href'))}">${($('.mono', a) || {outerHTML: ''}).outerHTML}<span><b>${esc(txt($('b', a)))}</b><small>${esc(txt($('small', a)))}</small></span>${a.getAttribute('data-s') ? `<span class="fxsp s-${band(+a.getAttribute('data-s')).toLowerCase()}">${a.getAttribute('data-s')}</span>` : ''}</a>`);
      relHtml = `<section class="fxrel" id="related"><h2>${esc(h)}</h2><div class="fxms">${items.join('')}</div></section>`;
    }
    const pnHtml = pn ? `<nav class="fxpn" aria-label="Next and previous firms">${pn.innerHTML}</nav>` : '';

    // ---- assemble
    const has = id => !!sec(id);
    const tabs = [['overview', 'About'], ['fxscore', 'Score'], ['prices', 'Prices'], ['score', 'Checks'], ['web', 'Website'], ['market', 'Market'], ['money', 'Accounts'], ['charges', 'Borrowing'], ['directors', 'Directors'], ['owners', 'Owners'], ['company', 'Company'], ['history', 'Timeline'], ['faq', 'FAQ'], ['data', 'Data']]
      .filter(([id]) => ['fxscore', 'market', 'data'].includes(id) || has(id));
    const sameHtml = side.same ? card(side.same) : '';
    const tipsHtml = ''; // no hiring advice: the platform reports, it doesn't advise
    const consumer = `<div class="fxw fxgrid"><div class="fxcol">${scoreHtml}${card(sec('overview'))}${card(sec('prices'))}${card(sec('score'))}${card(sec('web'))}${card(sec('regulator'))}</div><aside class="fxrail">${contact}${tipsHtml}${side.tend ? card(side.tend) : ''}${sameHtml}</aside></div>`;
    const analyst = `<div class="fxw fxan"><div class="fxsh"><p class="fxk">For analysts and researchers</p><h2>Company data and market position</h2></div>${market}${card(sec('money'))}${card(sec('charges'))}${card(sec('directors'))}${card(sec('owners'))}${card(sec('company'))}${card(sec('history'))}</div>`;
    const tail = `<div class="fxw fxtail">${card(sec('faq'))}${dataHtml}${topHtml}${relHtml}${pnHtml}</div>`;
    // tabs in the order their sections appear on the page, so the active tab only ever moves one way as you scroll
    { const body = consumer + analyst + tail, at = id => { const k = body.indexOf(`id="${id}"`); return k < 0 ? 1e9 : k; }; tabs.sort((a, z) => at(a[0]) - at(z[0])); }
    const tabsHtml = `<nav class="fxtabs" aria-label="On this page"><div class="fxw">${tabs.map(([id, l]) => `<a href="#${id}">${l}</a>`).join('')}</div></nav>`;
    const bar2 = `<div class="fxmbar">${webUrl ? `<a class="fxbtn pri" href="${esc(webUrl)}" rel="nofollow noopener" target="_blank">Visit website</a>` : ''}<a class="fxbtn${webUrl ? '' : ' pri'}" href="${esc(regUrl)}" rel="noopener" target="_blank">Check ${esc(regName)}</a></div>`;
    main.innerHTML = heroHtml + tabsHtml + consumer + analyst + tail + bar2;
    main.className = 'pg fx';
    // sidebar "On this page"
    const sn = doc.getElementById('secnav'); if (sn) sn.innerHTML = tabs.map(([id, l]) => `<a href="#${id}">${l}</a>`).join('');
  }

  /*BIND-START*/
  // Browser behaviour: downloads, copy, active tab.
  let clicksBound = false;
  function bind(doc) {
    if (!clicksBound) { clicksBound = true; bindClicks(doc); }
    watchTabs(doc);
  }
  function bindClicks(doc) {
    const w = doc.defaultView || self;
    doc.addEventListener('click', e => {
      const dl = e.target.closest && e.target.closest('[data-dl]'), cp = e.target.closest && e.target.closest('[data-copy]');
      if (dl) {
        let d = {}; try { d = JSON.parse(doc.getElementById('fxjson').textContent); } catch (_) {}
        const flat = {}; Object.entries(d).forEach(([k, v]) => { if (v && typeof v === 'object' && !Array.isArray(v)) Object.entries(v).forEach(([k2, v2]) => { flat[k + '_' + k2] = v2; }); else flat[k] = Array.isArray(v) ? v.join('; ') : v; });
        const csvq = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
        const kind = dl.getAttribute('data-dl');
        const body = kind === 'json' ? JSON.stringify(d, null, 2) : Object.keys(flat).join(',') + '\n' + Object.values(flat).map(csvq).join(',') + '\n';
        const blob = new Blob([body], {type: kind === 'json' ? 'application/json' : 'text/csv'});
        const a = doc.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${(d.company_number || 'firm')}-solicitordata.${kind}`; doc.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      }
      if (cp) {
        const t = doc.getElementById(cp.getAttribute('data-copy')); if (!t) return;
        const done = () => { cp.textContent = 'Copied'; setTimeout(() => { cp.textContent = 'Copy'; }, 1600); };
        if (w.navigator.clipboard) w.navigator.clipboard.writeText(t.textContent).then(done, done); else done();
      }
    });
  }
  // highlight the tab for the section in view; on phones, show the action bar once the hero's buttons scroll away
  function watchTabs(doc) {
    const w = doc.defaultView || self;
    const mb = doc.querySelector('.fxmbar'), ha = doc.querySelector('.fxhl > .fxacts');
    if (mb && ha && w.IntersectionObserver) new w.IntersectionObserver(es => es.forEach(en => mb.classList.toggle('show', !en.isIntersecting && en.boundingClientRect.top < 0))).observe(ha);
    else if (mb) mb.classList.add('show');
    const tabs = [...doc.querySelectorAll('.fxtabs a')]; if (!tabs.length) return;
    const bar = doc.querySelector('.fxtabs'), strip = tabs[0].parentNode, T = tabs.map(a => doc.getElementById(a.getAttribute('href').slice(1)));
    let cur = -1, raf = 0, hold = 0;
    ['touchstart', 'pointerdown', 'wheel'].forEach(e => strip.addEventListener(e, () => { hold = Date.now() + 1500; }, {passive: true}));
    const set = () => {
      raf = 0;
      const bb = bar.getBoundingClientRect().bottom, line = bb + Math.max(8, (w.innerHeight - bb) * .3); let k = 0;
      T.forEach((t, i) => { if (t && t.getBoundingClientRect().top <= line) k = i; });
      if (w.innerHeight + w.scrollY >= doc.documentElement.scrollHeight - 2) k = tabs.length - 1;
      if (k === cur) return; cur = k;
      tabs.forEach((a, i) => a.classList.toggle('on', i === k));
      if (Date.now() < hold || strip.scrollWidth <= strip.clientWidth) return;
      const r = tabs[k].getBoundingClientRect(), sr = strip.getBoundingClientRect();
      if (r.left < sr.left + 8 || r.right > sr.right - 8) strip.scrollLeft += r.left - sr.left - 16;
    };
    w.addEventListener('scroll', () => { if (!raf) raf = w.requestAnimationFrame(set); }, {passive: true});
    set();
  }

  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    const go = () => bind(document);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  }
  /*BIND-END*/
  return {layout, bind, watchTabs, makeCtx, yearsOf, partsOf, band, REGIONS};
});
