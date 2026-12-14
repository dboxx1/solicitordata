// Preview only: draws any firm's page from assets/fd/<shard>.json (the live site has a static page per firm).
(() => {
  const C = window.FD, root = document.getElementById('fdyn');
  const n = (new URLSearchParams(location.search).get('n') || '').toUpperCase();
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const gb = v => Number(v).toLocaleString('en-GB');
  const D = d => new Date(d + 'T12:00:00Z');
  const longD = d => D(d).toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric', timeZone:'UTC'});
  const shortD = d => D(d).toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'});
  const today = new Date().toISOString().slice(0, 10), past = d => d && d < today;
  const plural = (v, a, b = a + 's') => `${gb(v)} ${v === 1 ? a : b}`;
  const gbp = v => '£' + gb(Math.round(v));
  const pageName = u => { try { const p = decodeURIComponent(new URL(u).pathname).replace(/\/$/, '').split('/').pop().replace(/\.(html?|php|aspx?)$/i, '').replace(/[-_]+/g, ' ').trim(); return p ? p.charAt(0).toUpperCase() + p.slice(1, 40) : 'Price page'; } catch { return 'Price page'; } };
  const money = v => { if (v == null) return ''; const a = Math.abs(v), s = v < 0 ? '−' : ''; return s + '£' + (a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'm' : a >= 1e3 ? Math.round(a / 1e3) + 'k' : gb(a)); };
  const kv = rows => '<dl class="kv">' + rows.filter(r => r[1]).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('') + '</dl>';
  const STL = {ok:['', 'Active'], od:[' warn', 'Filings overdue'], so:[' warn', 'Strike-off proposed']};
  const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
  const card = (id, h, right, inner) => `<section class="card" id="${id}"><header><h2 style="font-size:16px">${h}</h2>${right || ''}</header>${inner}</section>`;
  const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const fail = msg => { root.innerHTML = `<div class="wrap"><p style="padding:60px 0">${msg} <a href="${C.dir}">Back to the directory</a></p></div>`; };
  if (!n) return fail('No firm chosen.');
  fetch(C.fd + (hash(n) % C.shards) + '.json').then(r => r.json()).then(all => {
    const f = all[n]; if (!f) return fail('That firm isn’t in this preview.');
    document.title = `${f.nm}: owners, company details and checks | ${C.name}`;
    const crumb = document.querySelector('.crumbs li[aria-current] span'); if (crumb) crumb.textContent = f.nm;
    const W = f.web, reg = C.reg[f.nat] || C.reg.England, ew = f.nat === 'England' || f.nat === 'Wales';
    const pill = `<span class="pill"><span class="dot${(STL[f.sk] || STL.ok)[0]}"></span>${esc((STL[f.sk] || STL.ok)[1])}</span>`;
    const mono = `<span class="mono${f.mono.length > 3 ? ' m4' : ''}">${esc(f.mono)}${f.icon ? `<img src="${esc(f.icon)}" alt="" referrerpolicy="no-referrer" onload="if(this.naturalWidth<24){this.remove()}else{this.parentNode.classList.add('hf')}" onerror="this.remove()">` : ''}</span>`;
    const ch = C.ch + f.n;
    let main = '';
    main += card('overview', `About ${esc(f.nm)}`, '', `<div class="ovw">${(f.ov || []).map(t => `<p>${esc(t)}</p>`).join('')}</div><p class="ovn">Written from the Companies House register. Facts only, no opinions.</p>`);
    main += card('score', `${C.name} checks for ${esc(f.nm)}`, `<span class="scp s${f.sc}">${f.sc} of 6 passed</span>`, `<ul class="ckl">${f.ck.map(([ok, fact], i) => `<li class="${ok ? 'cy' : 'cn'}"><i>${ok ? TICK : CROSS}</i><div><b>${esc(C.checks[i])}</b><small>${esc(fact)}</small></div></li>`).join('')}</ul><p class="ckn">Six facts from the Companies House register, checked the same way for every firm. They don’t show whether a firm is authorised to practise. <a href="${C.about}#checks">How the checks work</a></p>`);
    if (W) {
      const soc = Object.entries(W.soc || {}).filter(([k]) => C.soc[k]);
      main += card('web', `${esc(f.nm)}’s website`, `<span class="mute" style="font-size:13px">Read ${esc(shortD(W.at))}</span>`, kv([
        ['Website', `<a href="${esc(W.url)}" rel="nofollow noopener" target="_blank">${esc(W.host)} ↗</a>`],
        ['SRA number', W.sra ? `${esc(W.sra)} <span class="mute">· as published on the site</span>` : ew ? '<span class="mute">Not found on the pages we read</span>' : ''],
        ['SRA badge', ew ? (W.badge ? '<span class="yes">Shown on the site</span>' : '<span class="mute">Not found on the pages we read</span>') : ''],
        ['Offices listed', W.pcs && W.pcs.length ? `${plural(W.pcs.length, 'postcode')}: ${W.pcs.slice(0, 8).map(esc).join(', ')}` : ''],
        ['Careers page', W.careers ? `<a href="${esc(W.careers)}" rel="nofollow noopener" target="_blank">Open ↗</a>` : ''],
      ]) + (W.areas && W.areas.length ? `<div class="chips"><span class="mute" style="font-size:13px;width:100%">Practice areas named on the site</span>${W.areas.map(a => `<span class="chip">${esc(C.areas[a] || a)}</span>`).join('')}</div>` : '')
        + (soc.length ? `<ul class="socl">${soc.map(([k, u]) => `<li><div><a href="${esc(u)}" rel="nofollow noopener" target="_blank">${esc(C.soc[k])}</a></div></li>`).join('')}</ul>` : '')
        + `<p class="note">Found because the site shows company number ${esc(f.n)}, or its registered office with its name.</p>`);
    }
    if (f.fee && f.fee.p && W) {
      const keys = Object.keys(C.pk).filter(k => f.fee.p[k]), pgs = [...new Set(keys.map(k => f.fee.p[k][2]))];
      main += card('prices', `${esc(f.nm)}’s published prices`, `<span class="mute" style="font-size:13px">Read ${esc(shortD(f.fee.at))}</span>`, kv(keys.map(k => { const [lo, hi, , b250] = f.fee.p[k];
        return [C.pk[k], `${lo === hi ? '' : 'From '}${gbp(lo)}${k.startsWith('hr.') ? ' an hour' : ''} <span class="mute">+ VAT</span>${b250 != null ? ` <span class="mute">· ${gbp(b250)} for a £250,000 home</span>` : ''}${C.pmed[k] ? ` <a class="cmp" href="${C.pricing}">UK median ${gbp(C.pmed[k])}</a>` : ''}`]; }))
        + `<p class="note">As published on ${esc(W.host)}: ${pgs.map(i => f.fee.pages[i] ? `<a href="${esc(f.fee.pages[i])}" rel="nofollow noopener" target="_blank">${esc(pageName(f.fee.pages[i]))} ↗</a>` : '').filter(Boolean).join(', ')}. Shown before VAT and without third-party costs such as searches, Land Registry or court fees. What’s included varies, so check the firm’s own page.</p>`);
    }
    if (f.fin && f.fin.length) {
      const cols = [['emp', 'Employees', gb], ['turn', 'Turnover', money], ['profit', 'Profit', money], ['net', 'Net assets', money], ['cash', 'Cash', money]].filter(([k]) => f.fin.some(r => r[k] != null));
      main += card('money', `${esc(f.nm)} accounts`, '<span class="mute" style="font-size:13px">From filed accounts</span>', `<div class="tblw"><table class="tbl lawt fin"><thead><tr><th>Year to</th>${cols.map(c => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${[...f.fin].reverse().map(r => `<tr><td>${esc(shortD(r.d))}</td>${cols.map(([k, , fm]) => `<td>${r[k] != null ? fm(r[k]) : '<span class="na">—</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="note">Read from the accounts filed at Companies House.</p>`);
    }
    main += card('company', `${esc(f.nm)} on Companies House`, pill, kv([
      ['Registered name', esc(f.nm)], ['Company number', `<a href="${ch}" rel="nofollow noopener" target="_blank">${esc(f.n)}</a>`], ['Type', esc(f.t)], ['Status', esc(f.st)],
      ['Incorporated', f.inc ? `${esc(longD(f.inc))} <span class="mute">· ${f.yrs < 1 ? 'under a year' : plural(f.yrs, 'year')}</span>` : ''], ['Registered office', esc(f.a)],
      ['Nature of business', f.sic && f.sic.length ? f.sic.map(esc).join('<br>') : '<span class="mute">None filed (LLPs don’t file one)</span>'],
      ['Last accounts', f.acc[1] ? `Made up to ${esc(longD(f.acc[1]))} <span class="mute">· ${esc(f.acc[0])}</span>` : 'None filed yet'],
      ['Next accounts due', f.acc[2] ? esc(longD(f.acc[2])) + (past(f.acc[2]) ? ' <b style="color:var(--tv)">overdue</b>' : '') : ''],
      ['Confirmation statement', f.cs[1] ? `Next due ${esc(longD(f.cs[1]))}` + (past(f.cs[1]) ? ' <b style="color:var(--tv)">overdue</b>' : '') : ''],
      ['Charges outstanding', f.ch ? gb(f.ch) : ''],
      ['Previous names', f.prev && f.prev.length ? f.prev.map(([p, u]) => esc(p) + (u ? ` <span class="mute">until ${esc(u.slice(0, 4))}</span>` : '')).join('<br>') : ''],
    ]) + `<p class="note"><a href="${ch}/filing-history" rel="nofollow noopener" target="_blank">Filing history on Companies House ↗</a></p>`);
    if ((f.own && f.own.length) || f.stmt) main += card('owners', `Who owns ${esc(f.nm)}`, '<span class="mute" style="font-size:13px">People with significant control</span>', f.own && f.own.length ? `<ul class="ppl">${f.own.map(([nm, kind, ctl, since]) => `<li><span>${esc(nm)}</span><small>${esc([kind, ctl, since && 'since ' + D(since).toLocaleDateString('en-GB', {month:'long', year:'numeric', timeZone:'UTC'})].filter(Boolean).join(' · '))}</small></li>`).join('')}</ul>` : '<p>The firm has filed a statement instead of naming people with significant control.</p>');
    main += card('regulator', `Is ${esc(f.nm)} regulated?`, '', `<p>Companies House doesn’t say whether a firm is authorised to practise law. ${W && W.sra ? `${esc(f.nm)}’s website gives its SRA number as ${esc(W.sra)}. ` : ''}Search for ${esc(f.nm)} on <a href="${reg[1]}" rel="noopener" target="_blank">${esc(reg[2])} ↗</a> before you instruct it.</p>`);
    const sEnd = main.indexOf('</section>', main.indexOf('id="score"')) + 10, top = main.slice(0, sEnd), rest = main.slice(sEnd);
    const glance = [...(W ? [['Website', `<a href="${esc(W.url)}" rel="nofollow noopener" target="_blank">${esc(W.host)}</a>`]] : []), ['Company number', `<a href="${ch}" rel="nofollow noopener" target="_blank">${esc(f.n)}</a>`], ['Type', esc(f.t)], ['Town', f.town && C.town[f.town] ? `<a href="${C.town[f.town]}">${esc(f.town)}</a>` : esc(f.town || '—')], W && W.sra ? ['SRA number', esc(W.sra)] : ['Nation', esc(f.nat)], ['Accounts', esc(f.acc[0])]];
    const stats = [f.inc && [f.inc.slice(0, 4), 'Founded'], [`${f.sc}/6`, 'Checks passed'], f.emp != null ? [gb(f.emp), 'Employees'] : [String((f.own || []).length), 'Owners named'], f.yrs != null && [String(f.yrs), f.yrs === 1 ? 'Year trading' : 'Years trading']].filter(Boolean);
    const sk = {ok:'Active on Companies House', od:'Active, filings overdue', so:'Proposal to strike off'}[f.sk] || f.st;
    const nav = ['overview', 'score', 'web', 'prices', 'money', 'company', 'owners', 'regulator'].filter(id => main.includes(`id="${id}"`));
    const LBL = {overview:'Overview', score:'Checks', web:'Website', prices:'Prices', money:'Accounts', company:'Company', owners:'Owners', regulator:'Regulator'};
    root.innerHTML = `<header class="phero bhero hb" id="top"><div class="bgrid" aria-hidden="true"></div><div class="wrap"><div class="bh"><div class="bhl"><p class="pk"><i class="k-${f.sk === 'ok' ? 'ok' : f.sk}"></i>${esc(sk)}</p><div class="idb">${mono}<div><h1>${esc(f.nm)}</h1><div class="sub">${[f.llp ? 'LLP' : 'Law firm', f.town, f.inc && 'since ' + f.inc.slice(0, 4)].filter(Boolean).map(esc).join(' · ')}</div></div></div>`
      + `<p class="abt">${esc(f.llp ? `Limited liability partnership registered in ${f.nat}.` : `Law firm at Companies House, based in ${f.town || f.nat}.`)}</p><div class="acts">${W ? `<a class="b1" href="${esc(W.url)}" rel="nofollow noopener" target="_blank">Visit ${esc(W.host)} ↗</a>` : `<a class="b1" href="${ch}" rel="nofollow noopener" target="_blank">View on Companies House ↗</a>`}<a class="b2" href="${reg[1]}" rel="noopener" target="_blank">Check the regulator ↗</a></div></div>`
      + `<aside class="glance"><h2>At a glance</h2>${glance.map(([k, v]) => `<div><span>${esc(k)}</span><b style="font-weight:500">${v}</b></div>`).join('')}</aside></div></div><div class="pbar"><dl class="pstats wrap">${stats.map(([v, l]) => `<div><dt>${esc(l)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div></header>`
      + `<div class="wrap"><div class="pb"><div class="main">${top}</div><div class="side">`
      + `<section class="card"><header><h2 style="font-size:16px">Before you instruct a firm</h2></header><ul class="tips"><li>Check it on <a href="${reg[1]}" rel="noopener" target="_blank">${esc(reg[2])}</a>.</li><li>Ask for its costs in writing and who will handle your matter.</li></ul></section>`
      + `<section class="card"><header><h2 style="font-size:16px">About this page</h2></header><p class="mute" style="font-size:14px">This preview has full pages for 340 firms; the rest are drawn from the same data like this. On the live site every firm has its own page.</p></section></div></div>${rest ? `<div class="pfull">${rest}</div>` : ''}</div>`;
    const sn = document.getElementById('secnav'); if (sn) sn.innerHTML = nav.map(id => `<a href="#${id}">${LBL[id]}</a>`).join('');
    // Lay the profile out like the static firm pages: score, ranks and market position from bench.json.
    const ready = () => document.dispatchEvent(new Event('fd:ready'));
    if (!window.SDFX) return ready();
    fetch(C.fd.replace(/fd\/$/, 'bench.json')).then(r => r.json()).catch(() => null).then(bench => {
      const X = window.SDFX;
      document.title = `${f.nm}${f.town ? ', ' + f.town : ''}: owners and checks | ${C.name}`;
      const ctx = X.makeCtx({
        root: '../', n: f.n, name: f.nm, url: location.href.split('#')[0], town: f.town || '', townUrl: f.town && C.town[f.town] ? C.town[f.town] : null,
        rgi: X.REGIONS.indexOf(f.rg), nation: f.nat, checks: f.sc, inc: f.inc, web: !!W, fee: !!(f.fee && f.fee.p && W), acc: /medium|full|group/i.test(f.acc[0] || '') ? 4 : 0, llp: !!f.llp,
        areas: (W && W.areas || []).map(a => C.areas[a] || a),
      }, bench);
      X.layout(document, root, ctx);
      X.bind(document);
      ready();
    });
  }).catch(() => fail('The firm data didn’t load. Refresh to try again.'));
})();
