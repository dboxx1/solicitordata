// Talent intelligence: headcount from the accounts law firms file at Companies House. The sidebar filters
// (region, town, firm size, firm age, structure, practice area) re-cut every chart and the hiring table.
// "Like for like" compares each firm with itself: its average employees in one year's accounts against the year
// before, so firms that start or stop filing headcounts don't distort the trend. Data: window.TI from the build.
(() => {
  const D = window.TI, mark = document.getElementById('ti');
  if (!D || !mark) return;
  let nodes = [...document.querySelectorAll('.pi-static')];
  const root = {set innerHTML(html) { nodes.forEach(n => n.remove()); const t = document.createElement('template'); t.innerHTML = html; nodes = [...t.content.children]; nodes.forEach(n => mark.before(n)); }, scrollIntoView: o => (nodes[0] || mark).scrollIntoView(o)};
  const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c]));
  const gb = n => Math.round(n).toLocaleString('en-GB'), pct = (a, b) => b ? (a / b - 1) * 100 : 0, sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + '%';
  const SIZE = ['1 person', '2 to 9', '10 to 49', '50 to 249', '250 or more'], AGE = ['Under 3 years', '3 to 9 years', '10 to 24 years', '25 years or more'];
  // firm: [name, href, town, region index, size band, age band, llp, [area indexes], [[accounts date, employees], ...]]
  const F = D.firms, st = {rg:'', town:'', size:new Set(), age:new Set(), str:new Set(), car:new Set(), area:'', sort:'abs', more:25};
  const pass = (f, skip) => {
    if (skip !== 'rg' && st.rg !== '' && f[3] !== +st.rg) return false;
    if (st.town && !(f[2] || '').toLowerCase().startsWith(st.town.toLowerCase())) return false;
    if (skip !== 'size' && st.size.size && !st.size.has(String(f[4]))) return false;
    if (skip !== 'age' && st.age.size && !st.age.has(String(f[5]))) return false;
    if (skip !== 'str' && st.str.size && !st.str.has(String(f[6]))) return false;
    if (skip !== 'area' && st.area !== '' && !f[7].includes(+st.area)) return false;
    if (st.car.size && ![...st.car].every(c => (f[9] || '').includes(c))) return false;
    return true;
  };
  // year-on-year pairs: consecutive filings 9 to 15 months apart
  const pairs = f => { const s = f[8], out = []; for (let i = 1; i < s.length; i++) { const m = (Date.parse(s[i][0]) - Date.parse(s[i - 1][0])) / (30.44 * 864e5); if (m >= 9 && m <= 15) out.push([s[i][0].slice(0, 4), s[i - 1][1], s[i][1]]); } return out; };
  // a jump of 2.5x or more either way is usually a merger or staff moving between group companies: left out of the trends
  const real = p => p && p[1] > 0 && p[2] > 0 && p[2] < p[1] * 2.5 && p[1] < p[2] * 2.5;
  const latest = f => { const p = pairs(f); return p.length ? p[p.length - 1] : null; };
  const lfl = list => { let a = 0, b = 0, n = 0; list.forEach(f => { const p = latest(f); if (real(p)) { a += p[1]; b += p[2]; n++; } }); return {a, b, n, g:pct(b, a)}; };
  const ins = (id, h, lead, viz, note, wide) => `<article class="ic${wide ? ' icw' : ''}" id="${id}"><header><h2>${h}</h2></header>${lead ? `<p class="lead">${lead}</p>` : ''}<div class="viz">${viz}</div>${note ? `<p class="src">${note}</p>` : ''}</article>`;
  const bars = rows => { const m = Math.max(...rows.map(r => Math.abs(r[1])), 0.1); return `<ul class="bars ib">${rows.map(([l, v, shown, tip, on]) => `<li${on ? ' class="on"' : ''}><span>${esc(l)}</span><span class="bar" data-tip="${esc(tip || `<b>${shown}</b> ${esc(l)}`)}" tabindex="0"><i style="width:${(Math.abs(v) / m * 100).toFixed(1)}%${v < 0 ? ';opacity:.45' : ''}"></i></span><b>${esc(shown)}</b></li>`).join('')}</ul>`; };
  const cols = (title, data, hi) => { const max = Math.max(...data.map(d => d[1]), 0.1), top = Math.ceil(max / 2) * 2 || 1;
    return `<figure class="yc"><figcaption>${esc(title)}</figcaption><div class="ycp" role="img" aria-label="${esc(title)}"><div class="ygr">${[top, top * 2 / 3, top / 3, 0].map(t => `<span>${t.toFixed(1)}%</span>`).join('')}</div><div class="ycols">${data.map(([l, v, tip], i) => `<div class="ycol${i === hi ? ' now' : ''}" tabindex="0" data-tip="${esc(tip)}"><i style="height:${(Math.max(v, 0) / top * 100).toFixed(1)}%"></i><span>${esc(l)}</span></div>`).join('')}</div></div></figure>`; };
  const share = parts => { const t = parts.reduce((a, p) => a + p[1], 0) || 1, SH = ['var(--sh1)', 'var(--sh3)', 'var(--sh2)'];
    return `<div class="shr"><div class="seg2" role="img">${parts.map(([l, v], i) => `<i style="flex:${v} 0 0;background:${SH[i % 3]}" data-tip="<b>${Math.round(v / t * 100)}%</b> ${esc(l)} (${gb(v)})" tabindex="0"></i>`).join('')}</div><ul class="lgd">${parts.map(([l, v], i) => `<li><i style="background:${SH[i % 3]}"></i>${esc(l)} <b>${Math.round(v / t * 100)}%</b></li>`).join('')}</ul></div>`; };
  const grpRows = (groups, base, hiLabel) => groups.map(([l, list]) => { const r = lfl(list); return r.n >= 5 ? [l, r.g, sgn(r.g), `<b>${sgn(r.g)}</b> like for like · ${gb(r.n)} firms · ${gb(r.a)} → ${gb(r.b)} people`, l === hiLabel] : null; }).filter(Boolean);

  function render() {
    const list = F.filter(f => pass(f)), all = lfl(F), L = lfl(list), withP = list.filter(f => latest(f));
    const up = withP.filter(f => { const p = latest(f); return p[2] > p[1]; }).length, dn = withP.filter(f => { const p = latest(f); return p[2] < p[1]; }).length;
    const now = list.reduce((a, f) => a + f[8][f[8].length - 1][1], 0), meds = list.map(f => f[8][f[8].length - 1][1]).sort((a, z) => a - z);
    const chips = [st.rg !== '' && D.regions[+st.rg], st.town && 'Town: ' + st.town, st.area !== '' && D.areas[+st.area], ...[...st.size].map(i => SIZE[i]), ...[...st.age].map(i => AGE[i]), ...[...st.str].map(i => i === '1' ? 'LLPs' : 'Companies'), ...[...st.car].map(c => ({o:'Advertising vacancies', t:'Training contracts', q:'SQE / QWE', a:'Apprenticeships', p:'Paralegal roles'}[c]))].filter(Boolean);
    let h = `<div class="pisum"><div><b>Law firm headcount</b> · ${gb(list.length)} firms reporting${chips.length ? ' · ' + chips.map(esc).join(' · ') : ' · All of the UK'}</div>${chips.length ? '<button type="button" class="gbtn" id="tireset">Clear filters</button>' : ''}</div>`;
    const kp = [['People employed', gb(now), `at ${gb(list.length)} firms, latest accounts`], ['Like-for-like change', L.n ? sgn(L.g) : '—', L.n ? `${gb(L.n)} firms, year on year` : 'not enough filings'], ['Firms growing', withP.length ? Math.round(up / withP.length * 100) + '%' : '—', `${gb(up)} added staff`], ['Firms shrinking', withP.length ? Math.round(dn / withP.length * 100) + '%' : '—', `${gb(dn)} lost staff`], ['Median firm size', meds.length ? gb(meds[Math.floor(meds.length / 2)]) : '—', 'people, latest accounts'], ['Practising solicitors', gb(D.sra.prac), D.sra.chg != null ? `${sgn(D.sra.chg)} on a year ago (SRA)` : 'England and Wales (SRA)']];
    h += `<dl class="kpis pikp">${kp.map(([k, v, s]) => `<div class="kpi"><dt>${k}</dt><dd>${v}</dd><span class="ks">${esc(s)}</span></div>`).join('')}</dl>`;
    if (list.length < 5) { root.innerHTML = h + '<section class="card piempty"><p>Fewer than five firms match these filters. Try widening them.</p></section>'; wire(); return; }
    h += '<div class="insg">';
    // 1. like-for-like headcount change by accounts year
    const yrs = {}; list.forEach(f => pairs(f).filter(real).forEach(([y, a, b]) => { const r = yrs[y] = yrs[y] || [0, 0, 0]; r[0] += a; r[1] += b; r[2]++; }));
    const ys = Object.keys(yrs).sort().filter(y => yrs[y][2] >= 50).slice(-6), ser = ys.map(y => [y, pct(yrs[y][1], yrs[y][0]), `<b>${sgn(pct(yrs[y][1], yrs[y][0]))}</b> like for like in accounts dated ${y} · ${gb(yrs[y][2])} firms`]);
    if (ser.length >= 2) h += ins('ti-trend', 'Is the legal workforce growing?', `Like-for-like change in average employees, comparing each firm with its own accounts a year earlier. Latest: <b>${sgn(ser[ser.length - 1][1])}</b> in accounts dated ${ser[ser.length - 1][0]}.`, bars(ser.map((x, i) => [`Accounts dated ${x[0]}`, x[1], sgn(x[1]), x[2], i === ser.length - 1])), 'Faded bars are falls. Jumps of 2.5 times or more either way, usually mergers or staff moving between group companies, are left out. Years with fewer than 50 firms are not shown.');
    // 2. growing vs shrinking
    if (withP.length >= 5) h += ins('ti-mix', 'Growing, flat or shrinking', `Of ${gb(withP.length)} firms with two years of headcounts, <b>${Math.round(up / withP.length * 100)}%</b> grew and ${Math.round(dn / withP.length * 100)}% shrank in their latest year.`, share([['Grew', up], ['Shrank', dn], ['No change', withP.length - up - dn]]), 'Year-on-year, latest two filings that are 9 to 15 months apart.');
    // 3. regions, size, area
    const rr = grpRows(D.regions.map((r, i) => [r, F.filter(f => f[3] === i && pass(f, 'rg'))]), L.g, st.rg !== '' ? D.regions[+st.rg] : null).sort((a, z) => z[1] - a[1]);
    if (rr.length >= 2) h += ins('ti-region', 'Where firms are hiring', `Like-for-like headcount change by region. Fastest growth: <b>${esc(rr[0][0])}</b> (${rr[0][2]}).`, bars(rr), 'Faded bars are falls. By each firm’s registered office.');
    const sz = grpRows(SIZE.map((l, i) => [l, F.filter(f => f[4] === i && pass(f, 'size'))]), L.g);
    if (sz.length >= 2) h += ins('ti-size', 'Growth by firm size', 'Are small firms or large ones adding people faster?', bars(sz), 'Size from the firm’s headcount at the start of the year, so firms that shrank aren’t counted as small.');
    const ar = grpRows(D.areas.map((a, i) => [a, F.filter(f => f[7].includes(i) && pass(f, 'area'))]), L.g, st.area !== '' ? D.areas[+st.area] : null).sort((a, z) => z[1] - a[1]);
    if (ar.length >= 2) h += ins('ti-area', 'Growth by practice area', `Firms that list each area on their website. Fastest growth: <b>${esc(ar[0][0])}</b>.`, bars(ar), 'A firm working in several areas counts in each.');
    const ag = grpRows(AGE.map((l, i) => [l, F.filter(f => f[5] === i && pass(f, 'age'))]), L.g);
    if (ag.length >= 2) h += ins('ti-age', 'Growth by firm age', 'Young firms usually grow fastest; established firms are where most people work.', bars(ag), 'Age of the company on Companies House.');
    root.innerHTML = h + '</div>' + table(withP);
    wire();
  }
  function table(withP) {
    const rows = withP.map(f => { const p = latest(f); return [f, p, p[2] - p[1], pct(p[2], p[1])]; }).filter(r => r[1][1] >= 3 && real(r[1]) && (st.sort === 'pct' ? r[1][1] >= 10 : true));
    rows.sort(st.sort === 'pct' ? (a, z) => z[3] - a[3] : st.sort === 'drop' ? (a, z) => a[2] - z[2] : (a, z) => z[2] - a[2]);
    const show = rows.slice(0, st.more);
    return `<section class="card" id="tihire"><header><h2 style="font-size:16px">${st.sort === 'drop' ? 'Firms losing the most staff' : 'Who’s hiring'}</h2><span class="mute" style="font-size:13px">${st.sort === 'pct' ? 'fastest growth, firms with 10+ people' : st.sort === 'drop' ? 'biggest falls in people' : 'most people added'} · latest year</span></header>
<div class="tblw"><table class="tbl lawt ctbl"><thead><tr><th scope="col">Firm</th><th scope="col">Where</th><th scope="col">Year before</th><th scope="col">Latest</th><th scope="col">Change</th><th scope="col">Accounts to</th></tr></thead><tbody>${show.map(([f, p, d, g]) => `<tr><td>${f[1] ? `<a class="bn" href="${esc(f[1])}">${esc(f[0])}</a>` : `<span class="bn">${esc(f[0])}</span>`}</td><td>${esc(f[2] || D.regions[f[3]] || '')}</td><td>${gb(p[1])}</td><td>${gb(p[2])}</td><td><b>${d > 0 ? '+' : d < 0 ? '−' : ''}${gb(Math.abs(d))}</b> <span class="mute">${sgn(g)}</span>${p[2] >= p[1] * 2.5 || p[1] >= p[2] * 2.5 ? ' <span class="mute" title="A jump this size often reflects a merger or staff moving between group companies">\u2020</span>' : ''}</td><td>${esc(f[8][f[8].length - 1][0].slice(0, 7))}</td></tr>`).join('')}</tbody></table></div>
${rows.length > st.more ? `<p class="pimore"><button type="button" class="gbtn" id="timore">Show 25 more</button></p>` : ''}<p class="note">Average employees as stated in each firm’s filed accounts, which includes everyone employed, not only lawyers. Partners in an LLP are usually not employees. Changes of 2.5 times or more either way are left out: they usually reflect a merger or staff moving between companies in the same group, not hiring. So are firms with fewer than 3 people the year before.</p></section>`;
  }
  function wire() { const r = $('tireset'); if (r) r.onclick = reset; const m = $('timore'); if (m) m.onclick = () => { st.more += 25; const y = scrollY; render(); scrollTo(0, y); }; }
  const form = $('tif');
  const read = () => { st.rg = $('tirg').value; st.town = $('titown').value.trim(); st.area = $('tiarea').value; st.sort = $('tisort').value; for (const g of ['size', 'age', 'str', 'car']) st[g] = new Set([...form.querySelectorAll(`input[data-g="${g}"]:checked`)].map(i => i.value)); st.more = 25; };
  const toURL = () => { const q = new URLSearchParams(); if (st.rg !== '') q.set('rg', st.rg); if (st.town) q.set('town', st.town); if (st.area !== '') q.set('area', st.area); if (st.sort !== 'abs') q.set('sort', st.sort); for (const g of ['size', 'age', 'str', 'car']) if (st[g].size) q.set(g, [...st[g]].join(',')); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); };
  const fromURL = () => { const q = new URLSearchParams(location.search), set = (id, v) => { if (v != null) $(id).value = v; }; set('tirg', q.get('rg')); set('titown', q.get('town')); set('tiarea', q.get('area')); set('tisort', q.get('sort')); for (const g of ['size', 'age', 'str', 'car']) { const vs = (q.get(g) || '').split(',').filter(Boolean); form.querySelectorAll(`input[data-g="${g}"]`).forEach(i => { i.checked = vs.includes(i.value); }); } };
  const go = () => { read(); toURL(); render(); };
  function reset() { form.querySelectorAll('input[type=checkbox]').forEach(i => { i.checked = false; }); ['tirg', 'titown', 'tiarea'].forEach(i => { $(i).value = ''; }); go(); }
  if (form) { let t; form.addEventListener('input', e => { clearTimeout(t); t = setTimeout(go, e.target.type === 'search' ? 300 : 0); }); form.addEventListener('change', go);
    const ap = $('tiapply'); if (ap) ap.addEventListener('click', () => { go(); const c = document.querySelector('.sclose'); if (c) c.click(); root.scrollIntoView({behavior:'smooth'}); });
    const rs = $('tireset2'); if (rs) rs.addEventListener('click', reset); fromURL(); }
  read(); render();
})();
