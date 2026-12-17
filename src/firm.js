// Preview only: draws any firm's page from assets/fd/<shard>.json (the live site has a static page per firm).
const SOC_SVG = {"facebook": "<svg class=\"si\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z\"/></svg>", "x": "<svg class=\"si\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z\"/></svg>", "instagram": "<svg class=\"si\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077\"/></svg>", "youtube": "<svg class=\"si\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z\"/></svg>", "tiktok": "<svg class=\"si\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z\"/></svg>"};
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
  const fmtTel = d => /^02/.test(d) ? d.replace(/^(\d{3})(\d{4})(\d{4})$/, '$1 $2 $3') : /^01(\d1|1)/.test(d) ? d.replace(/^(\d{4})(\d{3})(\d{4})$/, '$1 $2 $3') : /^01/.test(d) ? d.replace(/^(\d{5})(\d+)$/, '$1 $2') : d.replace(/^(\d{4})(\d{3})(\d+)$/, '$1 $2 $3');
  const telA = d => `<a href="tel:+44${d.slice(1)}">${fmtTel(d)}</a>`;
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
        ['Phone', W.tel ? `${telA(W.tel)} <span class="mute">· from the site</span>` : ''],
        ['SRA number', W.sra ? `${esc(W.sra)} <span class="mute">· as published on the site</span>` : ew ? '<span class="mute">Not found on the pages we read</span>' : ''],
        ['SRA badge', ew ? (W.badge ? '<span class="yes">Shown on the site</span>' : '<span class="mute">Not found on the pages we read</span>') : ''],
        ['Offices listed', W.pcs && W.pcs.length ? `${plural(W.pcs.length, 'postcode')}: ${W.pcs.slice(0, 8).map(esc).join(', ')}` : ''],
        ['Careers page', W.careers ? `<a href="${esc(W.careers)}" rel="nofollow noopener" target="_blank">Open ↗</a>` : ''],
      ]) + (W.areas && W.areas.length ? `<div class="chips"><span class="mute" style="font-size:13px;width:100%">Practice areas named on the site</span>${W.areas.map(a => `<span class="chip">${esc(C.areas[a] || a)}</span>`).join('')}</div>` : '')
        + (soc.length ? `<ul class="socl socb">${soc.map(([k, u]) => { const ic = {li:'in', fb:'facebook', x:'x', ig:'instagram', yt:'youtube', tt:'tiktok'}[k], h = decodeURIComponent(u.replace(/^https?:\/\/(www\.)?[^/]+\//, '').replace(/^(company|school|showcase)\//, '').replace(/\/$/, '')).split(/[?#]/)[0].replace(/^(c|user)\//, ''), hs = !h || /^(channel|profile\.php|pages?)\b/.test(h) ? C.soc[k] + (k === 'yt' ? ' channel' : ' page') : h; return `<li><a href="${esc(u)}" rel="nofollow noopener" target="_blank" aria-label="${esc(C.soc[k])}: ${esc(hs)}" title="${esc(C.soc[k])}">${ic === 'in' ? '<b class="lin" aria-hidden="true">in</b>' : SOC_SVG[ic] || ''}<span>${esc(hs)}</span></a></li>`; }).join('')}</ul>` : '')
        + `<p class="note">Found because the site shows company number ${esc(f.n)}, or its registered office with its name.</p>`);
    }
    if (f.fee && f.fee.p && W) {
      const keys = Object.keys(C.pk).filter(k => f.fee.p[k]), pgs = [...new Set(keys.map(k => f.fee.p[k][2]))];
      main += card('prices', `${esc(f.nm)}’s published prices`, `<span class="mute" style="font-size:13px">Read ${esc(shortD(f.fee.at))}</span>`, kv(keys.map(k => { const [lo, hi, , b250] = f.fee.p[k];
        return [C.pk[k], `${lo === hi ? '' : 'From '}${gbp(lo)}${k.startsWith('hr.') ? ' an hour' : ''} <span class="mute">+ VAT</span>${b250 != null ? ` <span class="mute">· ${gbp(b250)} for a £250,000 home</span>` : ''}${C.pmed[k] ? ` <a class="cmp" href="${C.pricing}">UK median ${gbp(C.pmed[k])}</a>` : ''}`]; }))
        + `<p class="note">As published on ${esc(W.host)}: ${pgs.map(i => f.fee.pages[i] ? `<a href="${esc(f.fee.pages[i])}" rel="nofollow noopener" target="_blank">${esc(pageName(f.fee.pages[i]))} ↗</a>` : '').filter(Boolean).join(', ')}. Shown before VAT and without third-party costs such as searches, Land Registry or court fees. What’s included varies, so check the firm’s own page.</p>`);
    }
    if (f.fin && f.fin.length) {
      const cols = [['emp', 'Employees', gb], ['turn', 'Turnover', money], ['profit', 'Profit', money], ['net', 'Net assets', money], ['cash', 'Cash', money], ['nca', 'Net current assets', money], ['debt', 'Owed to the firm', money], ['cr1', 'Owes within a year', money], ['cr2', 'Owes after a year', money], ['ret', 'Retained profits', money]].filter(([k]) => f.fin.some(r => r[k] != null) && !((k === 'turn' || k === 'profit') && f.fin.some(r => r.gross != null || r.op != null || r.pbt != null || r.staff != null || r.dirpay != null)));
      const rows = [...f.fin].reverse(), plc = [['turn', 'Turnover'], ['gross', 'Gross profit'], ['op', 'Operating profit'], ['pbt', 'Profit before tax'], ['profit', 'Profit after tax'], ['staff', 'Staff costs'], ['dirpay', 'Directors’ pay'], ['talcl', 'Capital employed']].filter(([k]) => rows.some(r => r[k] != null));
      const pl = rows.some(r => r.gross != null || r.op != null || r.pbt != null || r.staff != null || r.dirpay != null) ? `<h3 class="finh">Profit and loss</h3><div class="tblw"><table class="tbl lawt fin"><thead><tr><th>Year to</th>${plc.map(c => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><td>${esc(shortD(r.d))}</td>${plc.map(([k]) => `<td>${r[k] != null ? money(r[k]) : '<span class="na">—</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '';
      main += card('money', `${esc(f.nm)} accounts`, '<span class="mute" style="font-size:13px">From filed accounts</span>', `<div class="tblw"><table class="tbl lawt fin"><thead><tr><th>Year to</th>${cols.map(c => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${[...f.fin].reverse().map(r => `<tr><td>${esc(shortD(r.d))}</td>${cols.map(([k, , fm]) => `<td>${r[k] != null ? fm(r[k]) : '<span class="na">—</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${pl}<p class="note">Read from the accounts filed at Companies House. “Owes within a year” and “after a year” are what the firm owes suppliers, lenders and HMRC. Retained profits are the profits kept in the business over the years.</p>`);
    }
    main += card('company', `${esc(f.nm)} on Companies House`, pill, kv([
      ['Registered name', esc(f.nm)], ['Company number', `<a href="${ch}" rel="nofollow noopener" target="_blank">${esc(f.n)}</a>`], ['Type', esc(f.t)], ['Status', esc(f.st)],
      ['Incorporated', f.inc ? `${esc(longD(f.inc))} <span class="mute">· ${f.yrs < 1 ? 'under a year' : plural(f.yrs, 'year')}</span>` : ''], ['Registered office', esc(f.a)],
      ['Nature of business', f.sic && f.sic.length ? f.sic.map(esc).join('<br>') : '<span class="mute">None filed (LLPs don’t file one)</span>'],
      ['Last accounts', f.acc[1] ? `Made up to ${esc(longD(f.acc[1]))} <span class="mute">· ${esc(f.acc[0])}</span>` : 'None filed yet'],
      ['Next accounts due', f.acc[2] ? esc(longD(f.acc[2])) + (past(f.acc[2]) ? ' <b style="color:var(--tv)">overdue</b>' : '') : ''],
      ['Confirmation statement', f.cs[1] ? `Next due ${esc(longD(f.cs[1]))}` + (past(f.cs[1]) ? ' <b style="color:var(--tv)">overdue</b>' : '') : ''],
      ['Charges outstanding', f.ch ? gb(f.ch) : ''],
      [f.llp ? 'Members' : 'Directors', f.nDir != null ? `${gb(f.nDir)} <span class="mute">· <a href="#directors">who they are</a></span>` : ''],
      ['Previous names', f.prev && f.prev.length ? f.prev.map(([p, u]) => esc(p) + (u ? ` <span class="mute">until ${esc(u.slice(0, 4))}</span>` : '')).join('<br>') : ''],
    ]) + `<p class="note"><a href="${ch}/filing-history" rel="nofollow noopener" target="_blank">Filing history on Companies House ↗</a></p>`);
    if ((f.own && f.own.length) || f.stmt) main += card('owners', `Who owns ${esc(f.nm)}`, '<span class="mute" style="font-size:13px">People with significant control</span>', f.own && f.own.length ? `<ul class="ppl">${f.own.map(([nm, kind, ctl, since]) => `<li><span>${esc(nm)}</span><small>${esc([kind, ctl, since && 'since ' + D(since).toLocaleDateString('en-GB', {month:'long', year:'numeric', timeZone:'UTC'})].filter(Boolean).join(' · '))}</small></li>`).join('')}</ul>` : '<p>The firm has filed a statement instead of naming people with significant control.</p>');
    if (f.offAt) {
      const my = d => D(d).toLocaleDateString('en-GB', {month:'long', year:'numeric', timeZone:'UTC'}), yrs = d => { const y = Math.floor((Date.now() - D(d)) / 31557600000); return y < 1 ? 'under a year' : plural(y, 'year'); };
      const li = ([nm, role, from, to]) => `<li><span>${esc(nm)}</span><small>${esc([role, from && (to ? `${my(from)} to ${my(to)}` : `since ${my(from)}`), !to && from && yrs(from)].filter(Boolean).join(' · '))}</small></li>`;
      main += card('directors', `Who runs ${esc(f.nm)}`, `<span class="mute" style="font-size:13px">${plural(f.nDir || 0, ...(f.llp ? ['member', 'members'] : ['director', 'directors']))}${f.exN ? ` · ${gb(f.exN)} past` : ''}</span>`,
        (f.dirs && f.dirs.length ? `<ul class="ppl">${f.dirs.map(li).join('')}</ul>` : '<p>No current officers on the register.</p>')
        + (f.ex && f.ex.length ? `<details class="pex"><summary>Past officers (${gb(f.exN || f.ex.length)})</summary><ul class="ppl">${f.ex.map(li).join('')}</ul></details>` : '')
        + `<p class="note">From the Companies House register of officers, read ${esc(shortD(f.offAt))}. Names, roles and dates only. <a href="${ch}/officers" rel="nofollow noopener" target="_blank">See it on Companies House ↗</a></p>`);
    }
    main += card('regulator', `Is ${esc(f.nm)} regulated?`, '', `<p>Companies House doesn’t say whether a firm is authorised to practise law. ${W && W.sra ? `${esc(f.nm)}’s website gives its SRA number as ${esc(W.sra)}. ` : ''}Search for ${esc(f.nm)} on <a href="${reg[1]}" rel="noopener" target="_blank">${esc(reg[2])} ↗</a> before you instruct it.</p>`);
    const sEnd = main.indexOf('</section>', main.indexOf('id="score"')) + 10, top = main.slice(0, sEnd), rest = main.slice(sEnd);
    const glance = [...(W ? [['Website', `<a href="${esc(W.url)}" rel="nofollow noopener" target="_blank">${esc(W.host)}</a>`]] : []), ['Company number', `<a href="${ch}" rel="nofollow noopener" target="_blank">${esc(f.n)}</a>`], ['Type', esc(f.t)], ['Town', f.town && C.town[f.town] ? `<a href="${C.town[f.town]}">${esc(f.town)}</a>` : esc(f.town || '—')], W && W.sra ? ['SRA number', esc(W.sra)] : ['Nation', esc(f.nat)], ['Accounts', esc(f.acc[0])]];
    const stats = [f.inc && [f.inc.slice(0, 4), 'Founded'], [`${f.sc}/6`, 'Checks passed'], f.emp != null ? [gb(f.emp), 'Employees'] : [String((f.own || []).length), 'Owners named'], f.yrs != null && [String(f.yrs), f.yrs === 1 ? 'Year trading' : 'Years trading']].filter(Boolean);
    const sk = {ok:'Active on Companies House', od:'Active, filings overdue', so:'Proposal to strike off'}[f.sk] || f.st;
    const nav = ['overview', 'score', 'web', 'prices', 'money', 'charges', 'directors', 'owners', 'company', 'regulator'].filter(id => main.includes(`id="${id}"`));
    const LBL = {overview:'Overview', score:'Checks', web:'Website', prices:'Prices', money:'Accounts', company:'Company', owners:'Owners', directors:'Directors', regulator:'Regulator'};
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
