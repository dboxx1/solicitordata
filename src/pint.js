// Pricing intelligence: every service page becomes a live dashboard. The sidebar filters (work type, region, town,
// firm size, age, structure, ownership, fee type, fee range, property price) re-cut every chart and the firm table.
// Data: window.PI, embedded by the build. Every figure is a firm's own published fee, before VAT.
(() => {
  const D = window.PI, mark = document.getElementById('pi');
  let nodes = [...document.querySelectorAll('.pi-static')];
  const root = {set innerHTML(html) { nodes.forEach(n => n.remove()); const t = document.createElement('template'); t.innerHTML = html; nodes = [...t.content.children]; nodes.forEach(n => mark.before(n)); }, querySelectorAll: q => nodes.flatMap(n => [...n.querySelectorAll(q)]), scrollIntoView: o => (nodes[0] || mark).scrollIntoView(o)};
  if (!D || !mark) return;
  const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c]));
  const gb = n => Math.round(n).toLocaleString('en-GB'), unitOf = k => /^hr\./.test(k) ? '/hr' : '';
  const gbp = v => v == null ? '—' : '£' + gb(v);
  const quant = (a, q) => { const v = a.filter(x => x != null).sort((x, y) => x - y); if (!v.length) return null; const i = (v.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return v[lo] + (v[hi] - v[lo]) * (i - lo); };
  const stat = v => ({n:v.length, lq:quant(v, .25), med:quant(v, .5), uq:quant(v, .75), min:v.length ? Math.min(...v) : null, max:v.length ? Math.max(...v) : null});
  const MINR = 3, SIZE = ['1 person', '2 to 9', '10 to 49', '50 or more'], AGE = ['Under 3 years', '3 to 9 years', '10 to 24 years', '25 years or more'];
  // row: [name, href, town, region index, size band, age band, llp, company-owned, fees {k:[lo, hi, b250, bands]}, source [host, url]]
  const R = D.rows;
  const st = {k:D.keys[0][0], rg:'', town:'', size:new Set(), age:new Set(), str:new Set(), own:new Set(), fix:new Set(), lo:'', hi:'', fresh:'', price:D.val ? D.val.def : 0, sort:'lo', more:100};
  // ---- a fee at a property price, from a firm's own sane band table ----
  const atPrice = (f, k, p) => { const x = f[8][k]; if (!x) return null; const b = x[3]; if (b) { const band = b.find(([a, z]) => p >= a && (z == null || p <= z)); if (band) return band[2]; } return p === 250000 && D.val && D.val.b250 && x[2] != null ? x[2] : null; };
  const V = D.val, conv = () => !!V && V.keys.includes(st.k);
  const money = p => p >= 1e6 ? `£${+(p / 1e6).toFixed(2)}m` : p >= 1000 ? `£${+(p / 1000).toFixed(1)}k` : `£${gb(p)}`;
  const fee = f => { const x = f[8][st.k]; return x ? x[0] : null; };
  const pass = (f, skip) => {
    if (!f[8][st.k]) return false;
    if (skip !== 'rg' && st.rg !== '' && f[3] !== +st.rg) return false;
    if (st.town && !(f[2] || '').toLowerCase().startsWith(st.town.toLowerCase())) return false;
    if (skip !== 'size' && st.size.size && !st.size.has(String(f[4]))) return false;
    if (skip !== 'age' && st.age.size && !st.age.has(String(f[5]))) return false;
    if (skip !== 'str' && st.str.size && !st.str.has(String(f[6]))) return false;
    if (skip !== 'own' && st.own.size && !st.own.has(String(f[7]))) return false;
    const x = f[8][st.k];
    if (skip !== 'fix' && st.fix.size && !st.fix.has(x[0] === x[1] ? 'fixed' : 'from')) return false;
    if (st.fresh !== '' && (!f[10] || f[10] < new Date(Date.parse(D.end) - +st.fresh * 864e5).toISOString().slice(0, 10))) return false;
    if (st.lo !== '' && x[0] < +st.lo) return false;
    if (st.hi !== '' && x[0] > +st.hi) return false;
    return true;
  };
  // ---- chart pieces, matching the site's own markup ----
  const ins = (id, h, lead, viz, note, wide) => `<article class="ic${wide ? ' icw' : ''}" id="${id}"><header><h2>${h}</h2></header>${lead ? `<p class="lead">${lead}</p>` : ''}<div class="viz">${viz}</div>${note ? `<p class="src">${note}</p>` : ''}</article>`;
  const bars = (rows, hi) => { const m = Math.max(...rows.map(r => r[1]), 1); return `<ul class="bars ib">${rows.map(([l, v, shown, tip, on]) => `<li${on || l === hi ? ' class="on"' : ''}><span>${esc(l)}</span><span class="bar" data-tip="${esc(tip || `<b>${shown}</b> ${esc(l)}`)}" tabindex="0"><i style="width:${(v / m * 100).toFixed(1)}%"></i></span><b>${esc(shown)}</b></li>`).join('')}</ul>`; };
  const cols = (title, data, hiIdx, unit = '') => {
    const max = Math.max(...data.map(d => d[1]), 1), step = Math.pow(10, Math.floor(Math.log10(max))) / 2 || 1, top = Math.ceil(max / step) * step, every = data.length > 9 ? 2 : 1;
    return `<figure class="yc"><figcaption>${esc(title)}</figcaption><div class="ycp" role="img" aria-label="${esc(title)}"><div class="ygr">${[top, top * 2 / 3, top / 3, 0].map(t => `<span>${gb(t)}${unit}</span>`).join('')}</div><div class="ycols">${data.map(([l, v, tip], i) => `<div class="ycol${i === hiIdx ? ' now' : ''}" tabindex="0" data-tip="${esc(tip)}"><i style="height:${(v / top * 100).toFixed(1)}%"></i><span>${i % every === 0 || i === data.length - 1 ? esc(l) : ''}</span></div>`).join('')}</div></div></figure>`;
  };
  const share = parts => { const t = parts.reduce((a, p) => a + p[1], 0) || 1, SH = ['var(--sh1)', 'var(--sh2)', 'var(--sh3)', 'var(--sh4)'];
    return `<div class="shr"><div class="seg2" role="img">${parts.map(([l, v], i) => `<i style="flex:${v} 0 0;background:${SH[i % 4]}" data-tip="<b>${Math.round(v / t * 100)}%</b> ${esc(l)} (${gb(v)})" tabindex="0"></i>`).join('')}</div><ul class="lgd">${parts.map(([l, v], i) => `<li><i style="background:${SH[i % 4]}"></i>${esc(l)} <b>${Math.round(v / t * 100)}%</b></li>`).join('')}</ul></div>`; };
  const histo = (v, u) => {
    const lo = quant(v, .02), hi = quant(v, .9), raw = (hi - lo) / 9 || 1, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const stp = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw) || raw, start = Math.floor(lo / stp) * stp, bins = [];
    for (let a = start; a < hi || !bins.length; a += stp) bins.push([a, a + stp, 0]);
    for (const x of v) bins[Math.min(bins.length - 1, Math.max(0, Math.floor((x - start) / stp)))][2]++;
    return bins.map(([a, b, n], i) => [i === bins.length - 1 ? `£${gb(a)}+` : `£${gb(a)}`, n, `<b>${gb(n)}</b> ${n === 1 ? 'firm' : 'firms'}: ${i === bins.length - 1 ? '£' + gb(a) + ' or more' : '£' + gb(a) + ' to £' + gb(b - 1)}${u}`, a, b]);
  };
  const lbl = k => (D.keys.find(x => x[0] === k) || [k, k])[1];
  const medRows = (groups, base, u, hiLabel) => groups.filter(g => g[1].length >= MINR).map(([l, v]) => { const m = quant(v, .5); return [l, m, gbp(m) + u, `<b>${gbp(m)}${u}</b> median · ${gb(v.length)} firms${base ? ` · ${m >= base ? '+' : ''}${Math.round((m / base - 1) * 100)}% vs all firms` : ''}`, l === hiLabel]; });
  const pctTxt = (a, b) => { const d = Math.round((a / b - 1) * 100); return d === 0 ? 'in line with' : `${Math.abs(d)}% ${d > 0 ? 'above' : 'below'}`; };

  function render() {
    const u = unitOf(st.k), L0 = lbl(st.k).replace(/, per hour$/, ''), list = R.filter(f => pass(f)), v = list.map(fee), S = stat(v);
    const all = R.filter(f => f[8][st.k]).map(fee), A = stat(all), filtered = list.length !== all.length;
    const where = st.rg !== '' ? D.regions[+st.rg] : st.town ? st.town : 'the UK';
    // summary + KPIs
    const chips = [st.rg !== '' && D.regions[+st.rg], st.town && 'Town: ' + st.town, ...[...st.size].map(i => SIZE[i]), ...[...st.age].map(i => AGE[i]), ...[...st.str].map(i => i === '1' ? 'LLPs' : 'Companies'), ...[...st.own].map(i => i === '1' ? 'Owned by a company' : 'Owned by people'), ...[...st.fix].map(i => i === 'fixed' ? 'Fixed fee' : '“From” price'), st.fresh !== '' && 'Checked in the last ' + ({90:'3', 182:'6', 365:'12'}[st.fresh]) + ' months', st.lo !== '' && 'From £' + gb(+st.lo), st.hi !== '' && 'Up to £' + gb(+st.hi)].filter(Boolean);
    let h = `<div class="pisum"><div><b>${esc(L0)}</b> · ${gb(list.length)} ${list.length === 1 ? 'firm' : 'firms'}${chips.length ? ' · ' + chips.map(esc).join(' · ') : ' · All of the UK'}</div>${chips.length ? '<button type="button" class="gbtn" id="pireset">Clear filters</button>' : ''}</div>`;
    if (S.n < MINR) { root.innerHTML = h + `<section class="card piempty"><p>Fewer than ${MINR} firms match these filters, so there’s nothing to chart. Try widening them.</p></section>` + table(list); wire(); return; }
    const kp = [['Firms', gb(S.n), filtered ? `of ${gb(A.n)} publishing this fee` : 'publishing this fee'], ['Median', gbp(S.med) + u, filtered ? `${pctTxt(S.med, A.med)} the UK median` : 'half charge less'], ['Lower quarter', gbp(S.lq) + u, 'a quarter charge less'], ['Upper quarter', gbp(S.uq) + u, 'a quarter charge more'], ['Lowest published', gbp(S.min) + u, ''], ['Spread', (S.uq / S.lq).toFixed(1) + '×', 'upper quarter ÷ lower']];
    h += `<dl class="kpis pikp">${kp.map(([k, v, s]) => `<div class="kpi"><dt>${k}</dt><dd>${v}</dd>${s ? `<span class="ks">${esc(s)}</span>` : ''}</div>`).join('')}</dl><div class="insg">`;
    // 1. distribution
    const hb = histo(v, u), mi = hb.findIndex(b => S.med >= b[3] && S.med < b[4]);
    h += ins('pi-spread', 'What firms publish', `Half of these firms publish between <b>${gbp(S.lq)}</b> and <b>${gbp(S.uq)}</b>${u}. The highlighted column holds the median, ${gbp(S.med)}.`, cols(`Firms by published fee: ${L0.toLowerCase()}`, hb, mi), 'Each firm counted once, at the lowest fee it publishes for this work.', true);
    // 2. conveyancing: fee by property price
    if (conv()) {
      const pts = V.pts, curve = pts.map(p => { const fs = list.map(f => atPrice(f, st.k, p)).filter(x => x != null); return [money(p), fs.length >= MINR ? quant(fs, .5) : 0, fs.length]; }).filter(c => c[1]);
      if (curve.length >= 3) { const sel = curve.findIndex(c => c[0] === money(st.price));
        h += ins('pi-price', `How the fee rises with the ${V.what}`, `Median fee at each ${V.what}, from the firms that publish a fee table by ${V.what}. At ${curve[0][0]}: ${gbp(curve[0][1])}; at ${curve[curve.length - 1][0]}: ${gbp(curve[curve.length - 1][1])}.${curve.some((c, i) => i === sel) ? ` Your ${V.what} is highlighted.` : ''}`, cols(`Median legal fee by ${V.what}`, curve.map(([l, m, n]) => [l, m, `<b>${gbp(m)}</b> median at ${l} · ${gb(n)} firms`]), sel), `Only firms whose own table covers that ${V.what} are counted at it.`); }
    }
    // 3. region
    const byReg = D.regions.map((r, i) => [r, R.filter(f => f[3] === i && pass(f, 'rg')).map(fee)]);
    const rr = medRows(byReg, A.med, u, st.rg !== '' ? D.regions[+st.rg] : null).sort((a, z) => z[1] - a[1]);
    if (rr.length >= 2) h += ins('pi-region', 'By region', `Highest median: <b>${esc(rr[0][0])}</b> (${rr[0][2]}). Lowest: <b>${esc(rr[rr.length - 1][0])}</b> (${rr[rr.length - 1][2]}).`, bars(rr), `Median by the region of each firm’s registered office, where ${MINR}+ firms publish.${st.rg !== '' ? ' Your region is highlighted.' : ''}`);
    // 4. towns
    const towns = {}; list.forEach(f => { if (f[2]) (towns[f[2]] = towns[f[2]] || []).push(fee(f)); });
    const tr = medRows(Object.entries(towns), A.med, u).sort((a, z) => a[1] - z[1]);
    if (tr.length >= 4) { const k = Math.min(5, Math.floor(tr.length / 2)), lo = tr.slice(0, k), hi = tr.slice(-k).reverse();
      h += ins('pi-towns', 'Cheapest and dearest towns', `Among the ${gb(tr.length)} towns with ${MINR}+ firms publishing, the lowest median is in <b>${esc(lo[0][0])}</b> and the highest in <b>${esc(hi[0][0])}</b>.`, `<div class="pi2"><div><h3>Lowest medians</h3>${bars(lo)}</div><div><h3>Highest medians</h3>${bars(hi)}</div></div>`, 'Towns where three or more of the filtered firms publish this fee.'); }
    // 5. firm size and 6. age
    const sz = medRows(SIZE.map((l, i) => [l, R.filter(f => f[4] === i && pass(f, 'size')).map(fee)]), A.med, u);
    if (sz.length >= 2) h += ins('pi-size', 'By firm size', 'Median fee by the number of people the firm reports employing in its latest accounts.', bars(sz), `Firms without a headcount in their accounts are left out. ${gb(list.filter(f => f[4] < 0).length)} of the filtered firms have none.`);
    const ag = medRows(AGE.map((l, i) => [l, R.filter(f => f[5] === i && pass(f, 'age')).map(fee)]), A.med, u);
    if (ag.length >= 2) h += ins('pi-age', 'By firm age', 'Median fee by how long the firm’s company or LLP has existed.', bars(ag), 'Age of the company on Companies House, not of the practice behind it.');
    // 7. structure and ownership
    const sr = medRows([['Companies', R.filter(f => f[6] === 0 && pass(f, 'str')).map(fee)], ['LLPs', R.filter(f => f[6] === 1 && pass(f, 'str')).map(fee)]], A.med, u);
    const ow = medRows([['Owned by people', R.filter(f => f[7] === 0 && pass(f, 'own')).map(fee)], ['Owned by a company', R.filter(f => f[7] === 1 && pass(f, 'own')).map(fee)]], A.med, u);
    if (sr.length + ow.length >= 2) h += ins('pi-own', 'Structure and ownership', 'Do LLPs, or firms owned by another company (often a group or consolidator), publish different fees?', `${sr.length >= 2 ? `<h3 class="pih">Company or LLP</h3>${bars(sr)}` : ''}${ow.length >= 2 ? `<h3 class="pih">Who owns the firm</h3>${bars(ow)}` : ''}`, 'Ownership from the people with significant control each firm has named.');
    // 8. fixed vs from
    const fx = list.filter(f => { const x = f[8][st.k]; return x[0] === x[1]; }).length;
    h += ins('pi-fix', 'Fixed fees or “from” prices', `<b>${Math.round(fx / list.length * 100)}%</b> of these firms publish one fixed figure; the rest give a starting price or a range.`, share([['One fixed figure', fx], ['From a price, or a range', list.length - fx]]), 'Where a firm publishes a range, we use its lowest figure everywhere else on this page.');
    // 9. other work at the same firms
    if (D.keys.length > 1) { const kr = D.keys.map(([k, l]) => { const fs = list.map(f => f[8][k] ? f[8][k][0] : null).filter(x => x != null); return [l.replace(/, per hour$/, ''), fs.length >= MINR ? quant(fs, .5) : 0, fs.length >= MINR ? gbp(quant(fs, .5)) + unitOf(k) : '', `<b>${gbp(quant(fs, .5))}</b> median · ${gb(fs.length)} of these firms`, k === st.k]; }).filter(r => r[1]);
      if (kr.length >= 2) h += ins('pi-work', 'Other work at these firms', 'Medians for each kind of work in this service, across the firms you’ve filtered to.', bars(kr), 'Click a work type in the sidebar to make it the main measure.'); }
    root.innerHTML = h + '</div>' + table(list);
    wire();
  }
  function table(list) {
    const k = st.k, u = unitOf(k), other = D.keys.filter(x => x[0] !== k).slice(0, 3), cv = conv() && list.some(f => atPrice(f, k, st.price) != null);
    const srt = [...list].sort(st.sort === 'hi' ? (a, z) => fee(z) - fee(a) : st.sort === 'nm' ? (a, z) => a[0].localeCompare(z[0]) : st.sort === 'at' ? (a, z) => (atPrice(a, k, st.price) ?? 1e12) - (atPrice(z, k, st.price) ?? 1e12) : (a, z) => fee(a) - fee(z));
    const show = srt.slice(0, st.more), med = quant(list.map(fee), .5);
    const pl = money(st.price);
    return `<section class="card" id="firms"><header><h2 style="font-size:16px">${esc(lbl(k).replace(/, per hour$/, ''))}: the firms</h2><span class="mute" style="font-size:13px">${gb(list.length)} ${list.length === 1 ? 'firm' : 'firms'} · before VAT</span></header>
<div class="tblw"><table class="tbl lawt pfirms"><thead><tr><th scope="col">Firm</th><th scope="col">Region</th><th scope="col">${esc(lbl(k).replace(/, per hour$/, ''))}</th><th scope="col">vs median</th>${cv ? `<th scope="col">At ${pl}</th>` : ''}${other.map(([, l]) => `<th scope="col">${esc(l.replace(/, per hour$/, '').replace(/^Probate: /, ''))}</th>`).join('')}<th scope="col">Size</th><th scope="col">Source</th></tr></thead><tbody>${show.map(f => { const x = f[8][k], d = med ? Math.round((x[0] / med - 1) * 100) : 0, ap = cv ? atPrice(f, k, st.price) : null;
      return `<tr><td>${f[1] ? `<a class="bn" href="${esc(f[1])}">${esc(f[0])}</a>` : `<span class="bn">${esc(f[0])}</span>`}<small>${esc(f[2] || '')}</small></td><td>${esc(D.regions[f[3]] || '')}</td><td>${x[0] === x[1] ? '' : 'From '}${gbp(x[0])}${u}</td><td class="${d < 0 ? 'pilo' : d > 0 ? 'pihi' : ''}">${d === 0 ? 'Median' : (d > 0 ? '+' : '−') + Math.abs(d) + '%'}</td>${cv ? `<td>${ap != null ? gbp(ap) : '<span class="na">—</span>'}</td>` : ''}${other.map(([ok]) => `<td>${f[8][ok] ? gbp(f[8][ok][0]) : '<span class="na">—</span>'}</td>`).join('')}<td>${f[4] >= 0 ? esc(SIZE[f[4]]) : '<span class="na">—</span>'}</td><td>${f[9] ? `<a href="${esc(f[9][1])}" rel="nofollow noopener">${esc(f[9][0])}\u2060<span class="xa" aria-hidden="true"></span></a>` : ''}</td></tr>`; }).join('')}</tbody></table></div>
${list.length > st.more ? `<p class="pimore"><button type="button" class="gbtn" id="pimore">Show ${gb(Math.min(100, list.length - st.more))} more</button></p>` : ''}<p class="note">${esc(D.note)}</p></section>`;
  }
  function wire() {
    const r = $('pireset'); if (r) r.onclick = reset;
    const m = $('pimore'); if (m) m.onclick = () => { st.more += 100; const y = scrollY; render(); scrollTo(0, y); };
  }
  // ---- sidebar ----
  const form = $('pif');
  const read = () => {
    st.k = $('pik').value; st.rg = $('pirg').value; st.town = $('pitown').value.trim(); st.lo = $('pilo').value; st.fresh = $('piage').value; st.hi = $('pihi').value; st.sort = $('pisort').value;
    const pp = $('pipr'); if (pp) st.price = Math.max(V.min, +pp.value || V.def);
    for (const g of ['size', 'age', 'str', 'own', 'fix']) st[g] = new Set([...form.querySelectorAll(`input[data-g="${g}"]:checked`)].map(i => i.value));
    const pw = $('piprw'); if (pw) pw.hidden = !conv();
    st.more = 100;
  };
  const toURL = () => { const q = new URLSearchParams(); if (st.k !== D.keys[0][0]) q.set('k', st.k); if (st.rg !== '') q.set('rg', st.rg); if (st.town) q.set('town', st.town);
    for (const g of ['size', 'age', 'str', 'own', 'fix']) if (st[g].size) q.set(g, [...st[g]].join(','));
    if (st.fresh !== '') q.set('checked', st.fresh); if (st.lo !== '') q.set('lo', st.lo); if (st.hi !== '') q.set('hi', st.hi); if (st.sort !== 'lo') q.set('sort', st.sort); if (conv() && st.price !== V.def) q.set('price', st.price);
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); };
  const fromURL = () => { const q = new URLSearchParams(location.search), set = (id, v) => { const el = $(id); if (el && v != null) el.value = v; };
    if (q.get('k') && D.keys.some(x => x[0] === q.get('k'))) set('pik', q.get('k')); set('pirg', q.get('rg')); set('pitown', q.get('town')); set('pilo', q.get('lo')); set('piage', q.get('checked')); set('pihi', q.get('hi')); set('pisort', q.get('sort')); set('pipr', q.get('price'));
    for (const g of ['size', 'age', 'str', 'own', 'fix']) { const vs = (q.get(g) || '').split(',').filter(Boolean); form.querySelectorAll(`input[data-g="${g}"]`).forEach(i => { i.checked = vs.includes(i.value); }); } };
  const go = () => { read(); toURL(); render(); };
  function reset() { form.querySelectorAll('input[type=checkbox]').forEach(i => { i.checked = false; }); ['pirg', 'pitown', 'pilo', 'pihi', 'piage'].forEach(i => { $(i).value = ''; }); go(); }
  if (form) {
    let t; form.addEventListener('input', e => { clearTimeout(t); t = setTimeout(go, e.target.type === 'search' || e.target.type === 'number' ? 300 : 0); });
    form.addEventListener('change', go);
    const ap = $('piapply'); if (ap) ap.addEventListener('click', () => { go(); const c = document.querySelector('[data-close="side"], .sclose'); if (c) c.click(); root.scrollIntoView({behavior:'smooth'}); });
    const rs = $('pireset2'); if (rs) rs.addEventListener('click', reset);
    fromURL();
  }
  read(); render();
})();
