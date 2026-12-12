// SolicitorData dashboard: draws the overview for the UK or one region from assets/dash.json.
// The region picker redraws every panel; the choice is kept in the address (?rg=).
(() => {
  const C = window.DASH, root = document.getElementById('dash'), sel = document.getElementById('drg'), nameEl = document.getElementById('dname');
  if (!C || !root) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const gb = v => Number(v).toLocaleString('en-GB');
  const gbp = v => v == null ? '—' : '£' + gb(Math.round(v));
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  const delta = (a, b) => !b ? '' : a >= b ? `<b class="kup">+${Math.round((a - b) / b * 100)}%</b>` : `<b class="kdn">−${Math.round((b - a) / b * 100)}%</b>`;
  const tok = m => `<span class="tok">${esc(m)}</span>`;

  // the same chart markup the static pages use
  const colChart = (title, data, {every = 1, hiLast = true, fmt = gb} = {}) => {
    const max = Math.max(...data.map(d => d[1]), 1), step = Math.pow(10, Math.floor(Math.log10(max))) / 2 || 1, top = Math.ceil(max / step) * step;
    return `<figure class="yc"><figcaption>${esc(title)}</figcaption><div class="ycp" role="img" aria-label="${esc(title)}: ${data.map(([l, v]) => l + ' ' + fmt(v)).join(', ')}"><div class="ygr">${[top, top * 2 / 3, top / 3, 0].map(t => `<span>${fmt(Math.round(t))}</span>`).join('')}</div><div class="ycols">${data.map(([l, v], i) => `<div class="ycol${hiLast && i === data.length - 1 ? ' now' : ''}" tabindex="0" data-tip="<b>${fmt(v)}</b> ${esc(l)}"><i style="height:${(v / top * 100).toFixed(1)}%">${hiLast && i === data.length - 1 ? `<em>${fmt(v)}</em>` : ''}</i><span>${(i % every === 0 && data.length - 1 - i >= Math.ceil(every / 2)) || i === data.length - 1 ? esc(l) : ''}</span></div>`).join('')}</div></div></figure>`;
  };
  const bars = (rows, {max, unit = ''} = {}) => { const m = max || Math.max(...rows.map(r => r[1]), 1); return `<ul class="bars ib">${rows.map(([l, v, href, shown]) => `<li>${href ? `<a href="${href}">${esc(l)}</a>` : `<span>${esc(l)}</span>`}<span class="bar" data-tip="<b>${esc(shown || gb(v) + unit)}</b> ${esc(l)}" tabindex="0"><i style="width:${(v / m * 100).toFixed(1)}%"></i></span><b>${esc(shown || gb(v) + unit)}</b></li>`).join('')}</ul>`; };
  const SH = ['var(--sh1)', 'var(--sh2)', 'var(--sh3)', 'var(--sh4)'];
  const share = (parts, total) => `<div class="shr"><div class="seg2" role="img" aria-label="${parts.map(([l, v]) => `${l} ${pct(v, total)}%`).join(', ')}">${parts.map(([l, v], i) => `<i style="flex:${v} 0 0;background:${SH[i % 4]}" data-tip="<b>${pct(v, total)}%</b> ${esc(l)} (${gb(v)})" tabindex="0"></i>`).join('')}</div><ul class="lgd">${parts.map(([l, v], i) => `<li><i style="background:${SH[i % 4]}"></i>${esc(l)} <b>${pct(v, total)}%</b></li>`).join('')}</ul></div>`;
  const STC = {ok:'sw-g', od:'sw-w', so:'sw-c'};
  const status = (rows, total) => `<div class="stb"><div class="seg" role="img" aria-label="${rows.map(r => r[0] + ' ' + r[1]).join(', ')}">${rows.filter(r => r[1]).map(([l, n, k]) => `<i class="${STC[k]}" style="flex:${n} 0 0" data-tip="<b>${gb(n)}</b> ${esc(l.toLowerCase())}" tabindex="0"></i>`).join('')}</div><ul class="stl">${rows.map(([l, n, k]) => `<li><i class="${STC[k]}"></i>${esc(l)}<b>${gb(n)}</b></li>`).join('')}</ul></div>`;
  const panel = (w, k, h, inner, note = '', more = '') => `<section class="dp w${w}"><header><h2>${h}</h2></header><div class="dv">${inner}</div>${more}${note ? `<p class="src">${note}</p>` : ''}</section>`;
  const kpi = (l, v, s = '') => `<div class="kpi"><dt>${esc(l)}</dt><dd>${v}</dd>${s ? `<span class="ks">${s}</span>` : ''}</div>`;

  let D = null;
  const draw = key => {
    const d = D[key] || D.uk, uk = D.uk, U = uk.ukRef, reg = key !== 'uk';
    if (nameEl) nameEl.textContent = reg ? d.name : 'UK';
    const lede = document.getElementById('dlede'); if (lede) lede.textContent = `${gb(d.n)} law firms${reg ? ' in ' + d.name : ' across the UK'}: who owns them, how they file, what they publish online and what they charge, with every change logged nightly. Pick a region to redraw every panel.`;
    const kp = [
      kpi('Law firms', gb(d.n), reg ? `${pct(d.n, U.n)}% of the UK` : `${gb(d.llp)} LLPs`),
      kpi('New in 12 months', gb(d.new12), `${delta(d.new12, d.prev12)} on the year before`),
      kpi('Activity index', uk.idxNow ?? '—', `UK, ${esc(uk.idxMonth)} · 100 is normal`),
      kpi('Company-owned', pct(d.corp, d.n) + '%', reg ? `UK ${pct(U.corp, U.n)}%` : `${gb(d.corp)} firms`),
      kpi('Office locations', gb(d.offices), `postcodes on ${gb(d.officeFirms)} firm websites`),
      kpi('Pricing records', gb(d.precs), `from ${gb(d.priced)} firms\u2019 own sites`),
      kpi('Fee to buy a home', d.conv[1] >= 3 ? gbp(d.conv[0]) : '—', reg ? `UK ${gbp(U.conv[0])}` : `median of ${gb(d.conv[1])} · before VAT`),
      kpi('Partner, per hour', d.hr[1] >= 3 ? gbp(d.hr[0]) : '—', reg ? `UK ${gbp(U.hr[0])}` : `median of ${gb(d.hr[1])} · before VAT`),
    ].join('');
    const narrow = root.clientWidth < 640;
    const months = colChart(`New law firms by month${reg ? ', ' + d.name : ''}`, d.months, {every: narrow ? 6 : 3});
    const prices = d.prices.length ? `<div class="tblw"><table class="tbl lawt ptab"><thead><tr><th scope="col">Work</th><th scope="col">Firms</th><th scope="col">Median</th>${reg ? '<th scope="col">UK</th>' : '<th scope="col">Middle half</th>'}</tr></thead><tbody>${d.prices.map(([l, n, m, lq, uq, u, h]) => `<tr><td><a href="${h}">${esc(l)}</a></td><td>${gb(n)}</td><td><b>${gbp(m)}</b></td><td>${reg ? (u != null ? `${gbp(u)} <small>${m === u ? 'same' : (m > u ? '+' : '−') + Math.abs(Math.round((m - u) / u * 100)) + '%'}</small>` : '—') : `${gbp(lq)}–${gbp(uq)}`}</td></tr>`).join('')}</tbody></table></div>` : '<p class="mute">Fewer than three firms here publish prices we could read.</p>';
    const big = `<ol class="rk">${d.big.map(([n, h, t, e, m], i) => `<li><span class="rn">${i + 1}</span><span class="mvt">${h ? `<a class="nm" href="${h}">${esc(n)}</a>` : `<span class="nm">${esc(n)}</span>`}<small>${esc(t)}</small></span><span class="rv">${e != null ? gb(e) + ' staff' : ''}</span></li>`).join('')}</ol>`;
    const moves = d.moves.length ? `<ol class="rk mvh">${d.moves.map(([dt, n, h, t, m]) => `<li><span class="mvt">${h ? `<a class="nm" href="${h}">${esc(n)}</a>` : `<span class="nm">${esc(n)}</span>`}<small>${esc(t)}</small></span><span class="rv">${esc(dt)}</span></li>`).join('')}</ol>` : '<p class="mute">No changes logged here yet.</p>';
    const towns = bars(d.towns.map(([t, c, h]) => [t, c, h]));
    const areas = bars(d.areas.map(([a, p, c, h]) => [a, p, h, p + '%']), {max: 100});
    const side = reg
      ? panel(12, 'Compared', `${esc(d.name)} against the UK`, `<div class="tblw"><table class="tbl lawt itab"><thead><tr><th scope="col"></th><th scope="col">${esc(d.name)}</th><th scope="col">UK</th></tr></thead><tbody>${[['LLPs', pct(d.llp, d.n) + '%', pct(U.llp, U.n) + '%'], ['New in 12 months', pct(d.new12, d.n) + '%', pct(U.new12, U.n) + '%'], ['Company-owned', pct(d.corp, d.n) + '%', pct(U.corp, U.n) + '%'], ['Website found', pct(d.web, d.n) + '%', pct(U.web, U.n) + '%'], ['Pass all 6 checks', pct(d.all6, d.n) + '%', pct(U.all6, U.n) + '%']].map(([l, a, b]) => `<tr><td>${l}</td><td><b>${a}</b></td><td>${b}</td></tr>`).join('')}</tbody></table></div>`, 'Shares of each area’s law firms.', `<a class="more" href="${d.regionHref}">The ${esc(d.name)} market →</a>`)
      : panel(4, 'Regions', 'Law firms by region', bars(d.regions.map(([r, n, i]) => [r, n, '?rg=' + i])), 'Pick a region to redraw the dashboard for it.', `<a class="more" href="${d.regionHref}">Compare regions →</a>`);
    const tile = (href, ic, h, p) => `<a class="xtile" href="${href}"><b>${h}</b><span>${p}</span></a>`;
    const tiles = `<div class="xtiles"><p class="xth">Explore intelligence</p>${tile(C.explorer + (reg ? '?rg=' + key : ''), '⌕', 'Data Explorer', `Filter ${gb(d.n)} firms, chart them, compare and export`)}${tile(C.pricing, '£', 'Legal pricing', `${gb(d.precs)} published fees from ${gb(d.priced)} firms`)}${tile(reg ? d.regionHref : C.regions, '◧', 'Regional data', reg ? `The ${esc(d.name)} market in depth` : '12 regions compared')}${tile(C.changes, '↗', 'Market trends', `${gb(C.events || 0)} changes logged since tracking began`)}</div>`;
    root.innerHTML = `<dl class="kpis k8">${kp}</dl>${tiles}<div class="dgrid">`
      + panel(8, 'Formation', 'New law firms by month', months, 'Firms still on the register, by month incorporated; this month is to date.')
      + panel(4, 'Health', 'Register status', status(d.status, d.n) + `<div class="nums2"><div><b>${pct(d.all6, d.n)}%</b><span>pass all 6 checks</span></div><div><b>${gb(d.status[1][1] + d.status[2][1])}</b><span>with a filing problem</span></div></div>`, 'From the Companies House register.')
      + panel(4, 'Structure', 'Size and ownership', `<p class="dsub">Accounts filed</p>${share(d.sizes, d.n)}<p class="dsub">Who owns the firms</p>${share(d.owners, d.n)}<div class="nums2"><div><b>${pct(d.llp, d.n)}%</b><span>are LLPs</span></div><div><b>${pct(d.corp, d.n)}%</b><span>owned by a company</span></div></div>`, 'Accounts type from the register; owners from the register of people with significant control.')
      + panel(4, 'Practice areas', 'What firms say they do', areas, `Share of ${gb(d.web)} confirmed firm websites naming each service.`)
      + panel(4, 'Towns', `Where firms are${reg ? ' in ' + esc(d.name) : ''}`, towns, 'By post town of the registered office.')
      + panel(12, 'Pricing', `Published fees${reg ? ' in ' + esc(d.name) : ''}`, prices, 'Lowest fee each firm publishes on its own website, before VAT.', `<a class="more" href="${C.pricing || '../pricing/index.html'}">All published prices →</a>`)
      + panel(4, 'Size', `Biggest firms${reg ? ' in ' + esc(d.name) : ''}`, big, 'By the type of accounts filed, then checks passed. Staff from filed accounts.', `<a class="more" href="${d.dirHref}">All ${gb(d.n)} in the directory →</a>`)
      + panel(8, 'Live', 'Latest market moves', moves, '', `<a class="more" href="${C.changes || '../changes/index.html'}">All market moves →</a>`)
      + side
      + (reg ? '' : panel(8, 'Index', 'UK Legal Market Index, last 13 months', colChart('Activity index (100 = the average month of the year before)', uk.idx, {every: narrow ? 4 : 2}), 'New firms, ownership changes and rebrands each month against the average month of the 12 before.', `<a class="more" href="${uk.idxHref}">Read the ${esc(uk.idxMonth)} edition →</a>`))
      + `</div>`;
    document.dispatchEvent(new Event('dash:drawn'));
  };
  const pick = () => { const v = new URLSearchParams(location.search).get('rg'); return v != null && D[v] ? v : 'uk'; };
  fetch(C.data).then(r => r.json()).then(data => {
    const rl = document.getElementById('drl'), mark = v => { if (rl) rl.querySelectorAll('[data-rg]').forEach(x => { if (x.dataset.rg === v) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); }); };
    const go = (v, top) => { if (sel) sel.value = v; history.replaceState(null, '', location.pathname + (v === 'uk' ? '' : '?rg=' + v)); draw(v); mark(v); if (top) scrollTo({top: 0, behavior: 'smooth'}); };
    D = data; const k = pick(); if (sel) sel.value = k; draw(k); mark(k);
    if (rl) rl.addEventListener('click', e => { const a = e.target.closest('[data-rg]'); if (!a) return; e.preventDefault(); if (window.sdFilters) sdFilters(false); go(a.dataset.rg, true); });
    if (sel) sel.addEventListener('change', () => { const v = sel.value; history.replaceState(null, '', location.pathname + (v === 'uk' ? '' : '?rg=' + v) + location.hash); draw(v); });
    root.addEventListener('click', e => { const a = e.target.closest('a[href^="?rg="]'); if (!a) return; e.preventDefault(); go(a.getAttribute('href').slice(4), true); });
  }).catch(() => { root.innerHTML = '<p class="dload">The dashboard data didn’t load. Refresh to try again.</p>'; });
})();
