// Consolidation intelligence: every time a company became a controlling owner of an existing law firm. The sidebar
// filters (date range, region, town, buyer, repeat buyers, firm size, age at the deal, structure) re-cut every chart
// and the deal table. Data: window.CI, embedded by the build, from the Companies House register of people with
// significant control. A deal here can also be a restructure under a new holding company: the register can't tell.
(() => {
  const D = window.CI, mark = document.getElementById('ci');
  let nodes = [...document.querySelectorAll('.pi-static')];
  const root = {set innerHTML(html) { nodes.forEach(n => n.remove()); const t = document.createElement('template'); t.innerHTML = html; nodes = [...t.content.children]; nodes.forEach(n => mark.before(n)); }, querySelectorAll: q => nodes.flatMap(n => [...n.querySelectorAll(q)]), scrollIntoView: o => (nodes[0] || mark).scrollIntoView(o)};
  if (!D || !mark) return;
  const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c]));
  const gb = n => Math.round(n).toLocaleString('en-GB'), pc = (a, b) => b ? Math.round(a / b * 100) : 0;
  const SIZE = ['1 person', '2 to 9', '10 to 49', '50 or more'], AGE = ['Under 3 years', '3 to 9 years', '10 to 24 years', '25 years or more'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtD = d => `${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
  // deal: [date, firm index, owner index, age band at deal]; firm: [name, href, town, region index, size band, llp, firms in region]; owner: [name, href]
  const E = D.deals, F = D.firms, O = D.owners, END = D.end;
  const back = n => new Date(Date.parse(END) - n * 864e5).toISOString().slice(0, 10);
  const st = {from:back(365), to:END, pr:365, rg:'', town:'', buyer:'', rep:false, size:new Set(), age:new Set(), str:new Set(), more:50};
  const pass = (e, skip) => {
    const f = F[e[1]];
    if (e[0] < st.from || e[0] > st.to) return false;
    if (skip !== 'rg' && st.rg !== '' && f[3] !== +st.rg) return false;
    if (st.town && !(f[2] || '').toLowerCase().startsWith(st.town.toLowerCase())) return false;
    if (skip !== 'buyer' && st.buyer !== '' && e[2] !== +st.buyer) return false;
    if (skip !== 'size' && st.size.size && !st.size.has(String(f[4]))) return false;
    if (skip !== 'age' && st.age.size && !st.age.has(String(e[3]))) return false;
    if (skip !== 'str' && st.str.size && !st.str.has(String(f[5]))) return false;
    return true;
  };
  const ins = (id, h, lead, viz, note, wide) => `<article class="ic${wide ? ' icw' : ''}" id="${id}"><header><h2>${h}</h2></header>${lead ? `<p class="lead">${lead}</p>` : ''}<div class="viz">${viz}</div>${note ? `<p class="src">${note}</p>` : ''}</article>`;
  const bars = rows => { const m = Math.max(...rows.map(r => r[1]), 1); return `<ul class="bars ib">${rows.map(([l, v, shown, tip, on, attr]) => `<li${on ? ' class="on"' : ''}>${attr ? `<button type="button" class="cib" ${attr}>${esc(l)}</button>` : `<span>${esc(l)}</span>`}<span class="bar" data-tip="${esc(tip || `<b>${shown}</b> ${esc(l)}`)}" tabindex="0"><i style="width:${(v / m * 100).toFixed(1)}%"></i></span><b>${esc(shown)}</b></li>`).join('')}</ul>`; };
  const cols = (title, data, hiIdx) => {
    const max = Math.max(...data.map(d => d[1]), 1), step = Math.pow(10, Math.floor(Math.log10(max))) / 2 || 1, top = Math.ceil(max / step) * step, every = data.length > 24 ? 6 : data.length > 12 ? 3 : 1;
    return `<figure class="yc"><figcaption>${esc(title)}</figcaption><div class="ycp" role="img" aria-label="${esc(title)}"><div class="ygr">${[top, top * 2 / 3, top / 3, 0].map(t => `<span>${gb(t)}</span>`).join('')}</div><div class="ycols">${data.map(([l, v, tip], i) => `<div class="ycol${i === hiIdx ? ' now' : ''}" tabindex="0" data-tip="${esc(tip)}"><i style="height:${(v / top * 100).toFixed(1)}%"></i><span>${(data.length - 1 - i) % every === 0 ? esc(l) : ''}</span></div>`).join('')}</div></div></figure>`;
  };
  const share = parts => { const t = parts.reduce((a, p) => a + p[1], 0) || 1, SH = ['var(--sh1)', 'var(--sh2)', 'var(--sh3)', 'var(--sh4)'];
    return `<div class="shr"><div class="seg2" role="img">${parts.map(([l, v], i) => `<i style="flex:${v} 0 0;background:${SH[i % 4]}" data-tip="<b>${pc(v, t)}%</b> ${esc(l)} (${gb(v)})" tabindex="0"></i>`).join('')}</div><ul class="lgd">${parts.map(([l, v], i) => `<li><i style="background:${SH[i % 4]}"></i>${esc(l)} <b>${pc(v, t)}%</b></li>`).join('')}</ul></div>`; };
  const firmsIn = l => new Set(l.map(e => e[1])).size;
  const ownLink = i => O[i][1] ? `<a href="${esc(O[i][1])}">${esc(O[i][0])}</a>` : esc(O[i][0]);
  const firmLink = i => F[i][1] ? `<a class="bn" href="${esc(F[i][1])}">${esc(F[i][0])}</a>` : `<span class="bn">${esc(F[i][0])}</span>`;

  function render() {
    // repeat buyers: 2+ firms in this range (judged before the buyer and repeat filters)
    const base = E.filter(e => pass(e)), cnt = {};
    base.forEach(e => { (cnt[e[2]] = cnt[e[2]] || new Set()).add(e[1]); });
    const list = st.rep ? base.filter(e => cnt[e[2]].size >= 2) : base;
    const days = Math.max(1, (Date.parse(st.to) - Date.parse(st.from)) / 864e5), pf = new Date(Date.parse(st.from) - days * 864e5).toISOString().slice(0, 10);
    const prev = E.filter(e => { const s = st.from, t = st.to; st.from = pf; st.to = new Date(Date.parse(s) - 864e5).toISOString().slice(0, 10); const ok = pass(e); st.from = s; st.to = t; return ok; });
    const n = firmsIn(list), np = firmsIn(prev), buyers = new Set(list.map(e => e[2])), rep = [...buyers].filter(b => cnt[b] && cnt[b].size >= 2);
    const repDeals = list.filter(e => cnt[e[2]] && cnt[e[2]].size >= 2).length;
    const chips = [st.rg !== '' && D.regions[+st.rg], st.town && 'Town: ' + st.town, st.buyer !== '' && 'Buyer: ' + O[+st.buyer][0], st.rep && 'Repeat buyers only', ...[...st.size].map(i => SIZE[i]), ...[...st.age].map(i => 'Aged ' + AGE[i].toLowerCase()), ...[...st.str].map(i => i === '1' ? 'LLPs' : 'Companies')].filter(Boolean);
    let h = `<div class="pisum"><div><b>${fmtD(st.from)} to ${fmtD(st.to)}</b> · ${gb(n)} ${n === 1 ? 'firm' : 'firms'} gained a company owner${chips.length ? ' · ' + chips.map(esc).join(' · ') : ' · All of the UK'}</div>${chips.length ? '<button type="button" class="gbtn" id="cireset">Clear filters</button>' : ''}</div>`;
    const chg = np ? Math.round((n / np - 1) * 100) : null;
    const kp = [['Firms bought', gb(n), chg == null ? 'no deals in the period before' : `${chg >= 0 ? '+' : '−'}${Math.abs(chg)}% on the period before`], ['Different buyers', gb(buyers.size), `${(list.length / (buyers.size || 1)).toFixed(1)} deals per buyer`], ['Repeat buyers', gb(rep.length), 'bought 2 or more firms'], ['Deals by repeat buyers', pc(repDeals, list.length) + '%', 'of all deals in range'], ['Typical firm bought', (() => { const s = list.map(e => F[e[1]][4]).filter(x => x >= 0); if (!s.length) return '—'; const c = [0, 0, 0, 0]; s.forEach(x => c[x]++); return SIZE[c.indexOf(Math.max(...c))]; })(), 'most common headcount band'], ['Company-owned now', gb(D.corpNow), `${D.corpPct}% of all law firms`]];
    h += `<dl class="kpis pikp">${kp.map(([k, v, s]) => `<div class="kpi"><dt>${k}</dt><dd>${v}</dd>${s ? `<span class="ks">${esc(s)}</span>` : ''}</div>`).join('')}</dl>`;
    if (!list.length) { root.innerHTML = h + `<section class="card piempty"><p>No deals match these filters. Try a longer date range or fewer filters.</p></section>`; wire(); return; }
    h += '<div class="insg">';
    // over time: monthly up to 3 years, else yearly
    const monthly = days <= 1100, buckets = new Map();
    const key = d => monthly ? d.slice(0, 7) : d.slice(0, 4);
    for (let d = new Date(st.from.slice(0, 7) + '-01T00:00:00Z'); d.toISOString().slice(0, 10) <= st.to; monthly ? d.setUTCMonth(d.getUTCMonth() + 1) : d.setUTCFullYear(d.getUTCFullYear() + 1)) buckets.set(key(d.toISOString()), new Set());
    list.forEach(e => { const b = buckets.get(key(e[0])); if (b) b.add(e[1]); });
    const ser = [...buckets].map(([k, s]) => [monthly ? `${MON[+k.slice(5, 7) - 1]} ’${k.slice(2, 4)}` : k, s.size, `<b>${gb(s.size)}</b> ${s.size === 1 ? 'firm' : 'firms'} in ${monthly ? MON[+k.slice(5, 7) - 1] + ' ' + k.slice(0, 4) : k}`]);
    const peak = ser.reduce((b, x, i) => x[1] > ser[b][1] ? i : b, 0);
    h += ins('ci-time', 'Deals over time', `${monthly ? 'Monthly' : 'Yearly'} count of law firms gaining a company owner. The busiest ${monthly ? 'month' : 'year'} is highlighted: <b>${esc(ser[peak][0])}</b> with ${gb(ser[peak][1])}.`, cols('Law firms gaining a company owner', ser, peak), 'Firms set up by a company from day one aren’t counted.', true);
    // buyers
    const byB = Object.entries(list.reduce((m, e) => ((m[e[2]] = m[e[2]] || new Set()).add(e[1]), m), {})).map(([b, s]) => [+b, s.size]).sort((a, z) => z[1] - a[1] || O[a[0]][0].localeCompare(O[z[0]][0]));
    h += ins('ci-buyers', 'Most active buyers', `${byB[0] ? `<b>${esc(O[byB[0][0]][0])}</b> bought the most in this range: ${gb(byB[0][1])} ${byB[0][1] === 1 ? 'firm' : 'firms'}.` : ''} Click a buyer to see only its deals.`, bars(byB.slice(0, 10).map(([b, v]) => [O[b][0], v, gb(v), `<b>${gb(v)}</b> ${v === 1 ? 'firm' : 'firms'}`, st.buyer !== '' && +st.buyer === b, `data-buyer="${b}"`])), 'Matched by company number where the register gives one.');
    // concentration
    const top5 = byB.slice(0, 5).reduce((a, x) => a + x[1], 0), single = byB.filter(x => x[1] === 1).length;
    if (byB.length >= 3) h += ins('ci-conc', 'How concentrated buying is', `The five most active buyers account for <b>${pc(top5, n)}%</b> of the firms bought. ${gb(single)} buyers bought a single firm.`, share([['Top 5 buyers', top5], ['Other repeat buyers', byB.slice(5).filter(x => x[1] >= 2).reduce((a, x) => a + x[1], 0)], ['One-off buyers', single]]), 'Each firm counted once, under the buyer that took control of it.');
    // regions: count and rate per 1,000 firms
    const byR = D.regions.map((r, i) => [r, firmsIn(E.filter(e => F[e[1]][3] === i && pass(e, 'rg') && (!st.rep || (cnt[e[2]] && cnt[e[2]].size >= 2)))), D.regionFirms[i]]).filter(x => x[1]);
    if (byR.length >= 2) { const rr = byR.map(([r, v, t]) => [r, t ? v / t * 1000 : 0, `${(t ? v / t * 1000 : 0).toFixed(1)}`, `<b>${gb(v)}</b> firms bought · ${(v / t * 1000).toFixed(1)} per 1,000 firms in the region`, st.rg !== '' && D.regions[+st.rg] === r]).sort((a, z) => z[1] - a[1]);
      h += ins('ci-region', 'Where firms are being bought', `Deals per 1,000 law firms in each region, so big and small regions compare fairly. Highest: <b>${esc(rr[0][0])}</b>.`, bars(rr), 'By the region of the firm bought.'); }
    // towns
    const byT = Object.entries(list.reduce((m, e) => { const t = F[e[1]][2]; if (t) (m[t] = m[t] || new Set()).add(e[1]); return m; }, {})).map(([t, s]) => [t, s.size]).sort((a, z) => z[1] - a[1]).slice(0, 8);
    if (byT.length >= 3 && byT[0][1] >= 2) h += ins('ci-towns', 'Towns with the most deals', '', bars(byT.map(([t, v]) => [t, v, gb(v), `<b>${gb(v)}</b> firms bought in ${esc(t)}`])), 'By the town of each firm’s registered office.');
    // size and age of firms bought
    const sz = SIZE.map((l, i) => [l, firmsIn(E.filter(e => F[e[1]][4] === i && pass(e, 'size')))]).filter(x => x[1]);
    if (sz.length >= 2) h += ins('ci-size', 'Size of firms bought', 'By the headcount in each firm’s latest filed accounts.', bars(sz.map(([l, v]) => [l, v, gb(v), '', st.size.has(String(SIZE.indexOf(l)))])), `${gb(list.filter(e => F[e[1]][4] < 0).length)} deals involve firms with no headcount in their accounts.`);
    const ag = AGE.map((l, i) => [l, firmsIn(E.filter(e => e[3] === i && pass(e, 'age')))]).filter(x => x[1]);
    if (ag.length >= 2) h += ins('ci-age', 'Age of firms when bought', 'How long the firm’s company or LLP had existed when the buyer took control.', bars(ag.map(([l, v]) => [l, v, gb(v), '', st.age.has(String(AGE.indexOf(l)))])), 'Age of the company on Companies House, not of the practice behind it.');
    root.innerHTML = h + '</div>' + table(list);
    wire();
  }
  function table(list) {
    const show = list.slice(0, st.more);
    return `<section class="card" id="cideals"><header><h2 style="font-size:16px">The deals</h2><span class="mute" style="font-size:13px">${gb(list.length)} ${list.length === 1 ? 'deal' : 'deals'} · newest first</span></header>
<div class="tblw"><table class="tbl lawt ctbl"><thead><tr><th scope="col">Date</th><th scope="col">Law firm</th><th scope="col">New company owner</th><th scope="col">Where</th><th scope="col">Size</th></tr></thead><tbody>${show.map(e => { const f = F[e[1]]; return `<tr><td>${fmtD(e[0])}</td><td>${firmLink(e[1])}</td><td>${ownLink(e[2])}</td><td>${esc(f[2] || D.regions[f[3]] || '')}</td><td>${f[4] >= 0 ? esc(SIZE[f[4]]) : '<span class="na">—</span>'}</td></tr>`; }).join('')}</tbody></table></div>
${list.length > st.more ? `<p class="pimore"><button type="button" class="gbtn" id="cimore">Show ${gb(Math.min(50, list.length - st.more))} more</button></p>` : ''}</section>`;
  }
  function wire() {
    const r = $('cireset'); if (r) r.onclick = reset;
    const m = $('cimore'); if (m) m.onclick = () => { st.more += 50; const y = scrollY; render(); scrollTo(0, y); };
    root.querySelectorAll('[data-buyer]').forEach(b => { b.onclick = () => { const v = String(b.dataset.buyer); $('cibuy').value = st.buyer === v ? '' : v; go(); }; });
  }
  // ---- sidebar ----
  const form = $('cif');
  const read = () => {
    st.from = $('cifrom').value || back(365); st.to = $('cito').value || END; if (st.from > st.to) [st.from, st.to] = [st.to, st.from];
    st.rg = $('cirg').value; st.town = $('citown').value.trim(); st.buyer = $('cibuy').value; st.rep = $('cirep').checked;
    for (const g of ['size', 'age', 'str']) st[g] = new Set([...form.querySelectorAll(`input[data-g="${g}"]:checked`)].map(i => i.value));
    st.more = 50;
  };
  const setRange = d => { $('cifrom').value = d ? back(d) : D.start; $('cito').value = END; form.querySelectorAll('[data-pr]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.pr === d))); };
  const toURL = () => { const q = new URLSearchParams(), def = back(365);
    if (st.from !== def) q.set('from', st.from); if (st.to !== END) q.set('to', st.to); if (st.rg !== '') q.set('rg', st.rg); if (st.town) q.set('town', st.town); if (st.buyer !== '') q.set('buyer', O[+st.buyer][2] || st.buyer); if (st.rep) q.set('rep', '1');
    for (const g of ['size', 'age', 'str']) if (st[g].size) q.set(g, [...st[g]].join(','));
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); };
  const fromURL = () => { const q = new URLSearchParams(location.search), set = (id, v) => { const el = $(id); if (el && v != null) el.value = v; };
    if (q.get('from')) { set('cifrom', q.get('from')); form.querySelectorAll('[data-pr]').forEach(b => b.setAttribute('aria-pressed', 'false')); } set('cito', q.get('to')); set('cirg', q.get('rg')); set('citown', q.get('town'));
    if (q.get('buyer')) { const i = O.findIndex(o => o[2] === q.get('buyer')); set('cibuy', i >= 0 ? String(i) : q.get('buyer')); } $('cirep').checked = q.get('rep') === '1';
    for (const g of ['size', 'age', 'str']) { const vs = (q.get(g) || '').split(',').filter(Boolean); form.querySelectorAll(`input[data-g="${g}"]`).forEach(i => { i.checked = vs.includes(i.value); }); } };
  const go = () => { read(); toURL(); render(); };
  function reset() { form.querySelectorAll('input[type=checkbox]').forEach(i => { i.checked = false; }); ['cirg', 'citown', 'cibuy'].forEach(i => { $(i).value = ''; }); setRange(365); go(); }
  if (form) {
    let t; form.addEventListener('input', e => { clearTimeout(t); t = setTimeout(go, e.target.type === 'search' ? 300 : 0); });
    form.addEventListener('change', go);
    form.querySelectorAll('[data-pr]').forEach(b => b.addEventListener('click', () => { setRange(+b.dataset.pr); go(); }));
    $('cifrom').addEventListener('change', () => form.querySelectorAll('[data-pr]').forEach(b => b.setAttribute('aria-pressed', 'false')));
    const ap = $('ciapply'); if (ap) ap.addEventListener('click', () => { go(); const c = document.querySelector('.sclose'); if (c) c.click(); root.scrollIntoView({behavior:'smooth'}); });
    const rs = $('cireset2'); if (rs) rs.addEventListener('click', reset);
    setRange(365); fromURL();
  }
  read(); render();
})();
