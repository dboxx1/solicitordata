// SolicitorData Data Explorer: filter every firm, then see the result as a table or a chart, compare up to four
// firms, save the search in this browser or download it as CSV. Everything is kept in the address, so a search can be shared.
(() => {
  const C = window.XP, $ = id => document.getElementById(id);
  const body = $('xbody'), side = $('xf'), countEl = $('xcount'), ofEl = $('xof'), dsSel = $('xds');
  if (!C || !body) return;
  // row fields (see exploreData in build.mjs)
  const N = 0, NM = 1, HREF = 2, TOWN = 3, RG = 4, INC = 6, ST = 7, ACC = 8, TY = 9, EMP = 10, NET = 11, CORP = 12, OWN = 13, WEB = 14, BY = 15, OFF = 16, AREAS = 17, SC = 20, P = 21, B250 = 22, PC = 23;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const gb = v => Number(v).toLocaleString('en-GB');
  const gbp = v => v == null || v === 0 ? '' : '£' + gb(Math.round(v));
  const money = v => { if (v == null) return ''; const a = Math.abs(v), s = v < 0 ? '−' : ''; return s + '£' + (a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'm' : a >= 1e3 ? Math.round(a / 1e3) + 'k' : gb(a)); };
  const norm = s => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  const median = a => { const v = a.filter(x => x != null).sort((x, y) => x - y); return v.length ? (v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null; };
  const NOW = Date.now(), years = inc => inc ? (NOW - Date.parse(inc)) / 31557600000 : 0;
  const STL = {ok:'Active', od:'Filings overdue', so:'Strike-off proposed'};
  const SIZE = r => r[ACC] >= 4 ? 'Medium, full or group' : r[ACC] >= 2 ? 'Small' : r[ACC] === 1 ? 'Micro-entity' : 'None filed yet';
  const ACCL = {6:'Group', 5:'Full', 4:'Medium', 3:'Small', 2:'Small', 1:'Micro-entity', 0:'None yet'};
  const OWNL = r => r[OWN] === 0 ? 'No owners named' : r[CORP] ? 'Owned by a company' : 'Only people';
  const KI = Object.fromEntries(C.keys.map((k, i) => [k, i]));
  const price = (r, k) => r[P] ? r[P][KI[k]] || 0 : 0;

  // ---------- state ----------
  const ARR = ['st', 'ty', 'sz', 'web', 'fee'];
  const BLANK = () => ({q:'', rg:'', st:[], ty:[], sz:[], pa:'', age:'', emin:'', emax:'', own:'', sc:'', web:[], fee:[], pk:'conv.p', pmin:'', pmax:''});
  let F = BLANK(), ds = 'firms', view = 'table', sortK = 'rank', sortD = 1, pg = 1, grp = 'rg', met = 'n', sel = [];
  let D = [], V = [];
  const PER = 50;

  const pass = r => {
    if (F.q) { const h = r._h || (r._h = ' ' + norm([r[NM], r[TOWN], r[PC], r[N], r[WEB]].join(' ')) + ' '); if (!norm(F.q).split(' ').every(t => h.includes(t))) return false; }
    if (F.rg !== '' && String(r[RG]) !== String(F.rg)) return false;
    if (F.st.length && !F.st.includes(r[ST])) return false;
    if (F.ty.length && !F.ty.includes(r[TY])) return false;
    if (F.sz.length && !F.sz.some(v => v === '4' ? r[ACC] >= 4 : v === '2' ? r[ACC] >= 2 && r[ACC] < 4 : v === '1' ? r[ACC] === 1 : r[ACC] === 0)) return false;
    if (F.pa && !(',' + r[AREAS] + ',').includes(',' + F.pa + ',')) return false;
    if (F.age) { const y = years(r[INC]); if (F.age === 'a3' ? y >= 3 : F.age === 'a10' ? y < 3 || y >= 10 : F.age === 'a25' ? y < 10 || y >= 25 : y < 25) return false; }
    if (F.emin !== '' || F.emax !== '') { if (r[EMP] == null) return false; if (F.emin !== '' && r[EMP] < +F.emin) return false; if (F.emax !== '' && r[EMP] > +F.emax) return false; }
    if (F.own && OWNL(r) !== {p:'Only people', c:'Owned by a company', n:'No owners named'}[F.own]) return false;
    if (F.sc && r[SC] < +F.sc) return false;
    if (F.web.length && !r[WEB]) return false;
    if ((F.fee.length || ds === 'prices') && !r[P]) return false;
    if (F.pmin !== '' || F.pmax !== '') { const v = price(r, F.pk); if (!v) return false; if (F.pmin !== '' && v < +F.pmin) return false; if (F.pmax !== '' && v > +F.pmax) return false; }
    return true;
  };

  // ---------- columns ----------
  const firmCell = r => `<td class="xn">${r[HREF] ? `<a href="${esc(r[HREF])}">${esc(r[NM])}</a>` : esc(r[NM])}<small>${esc([r[TOWN], r[N]].filter(Boolean).join(' · '))}</small></td>`;
  const COLS = {
    firms:[['rg', 'Region', r => esc(C.regions[r[RG]] || '—'), r => C.regions[r[RG]] || ''], ['inc', 'Founded', r => r[INC] ? r[INC].slice(0, 4) : '—', r => r[INC] || ''], ['ty', 'Type', r => r[TY] === 'L' ? 'LLP' : 'Company', r => r[TY]], ['acc', 'Accounts', r => ACCL[r[ACC]] || '', r => r[ACC]], ['emp', 'Employees', r => r[EMP] != null ? gb(r[EMP]) : '<span class="na">—</span>', r => r[EMP] ?? -1, 1], ['net', 'Net assets', r => r[NET] != null ? money(r[NET]) : '<span class="na">—</span>', r => r[NET] ?? -1e12, 1], ['own', 'Owners', r => OWNL(r) === 'Owned by a company' ? `${r[OWN]} · company` : r[OWN] ? String(r[OWN]) : '<span class="na">—</span>', r => r[OWN]], ['web', 'Website', r => r[WEB] ? esc(r[WEB]) : '<span class="na">—</span>', r => r[WEB] || '~'], ['sc', 'Checks', r => `<span class="scp s${r[SC]}">${r[SC]}/6</span>`, r => r[SC], 1]],
    prices:[['rg', 'Region', r => esc(C.regions[r[RG]] || '—'), r => C.regions[r[RG]] || ''], ...['conv.p', 'conv.s', 'conv.r', 'prob.g', 'wills.s', 'lpa.s', 'settle', 'hr.p'].map(k => [k, C.pk[k], r => gbp(price(r, k)) || '<span class="na">—</span>', r => price(r, k) || 1e9]), ['b250', '£250k home', r => gbp(r[B250]) || '<span class="na">—</span>', r => r[B250] ?? 1e9]],
  };
  const sorted = () => {
    if (sortK === 'rank') return V;
    const c = sortK === 'name' ? [null, null, null, r => r[NM]] : COLS[ds].find(x => x[0] === sortK); if (!c) return V;
    const key = c[3]; return [...V].sort((a, z) => { const x = key(a), y = key(z); return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * sortD || a._i - z._i; });
  };

  // ---------- views ----------
  const table = () => {
    const rows = sorted(), pages = Math.max(1, Math.ceil(rows.length / PER)); pg = Math.min(pg, pages);
    const cols = COLS[ds], arrow = k => sortK === k ? (sortD > 0 ? ' ▲' : ' ▼') : '';
    const head = `<tr><th class="xc" scope="col"><span class="vh">Compare</span></th><th scope="col"><button type="button" data-sort="name">Firm${arrow('name')}</button></th>${cols.map(([k, l]) => `<th scope="col"><button type="button" data-sort="${k}">${esc(l)}${arrow(k)}</button></th>`).join('')}</tr>`;
    const out = rows.slice((pg - 1) * PER, pg * PER).map(r => `<tr><td class="xc"><input type="checkbox" data-sel="${r[N]}" aria-label="Compare ${esc(r[NM])}"${sel.includes(r[N]) ? ' checked' : ''}></td>${firmCell(r)}${cols.map(c => `<td>${c[2](r)}</td>`).join('')}</tr>`).join('');
    const pager = pages > 1 ? `<div class="xpg"><button type="button" data-pg="${pg - 1}"${pg <= 1 ? ' disabled' : ''}>‹ Previous</button><span>Page ${gb(pg)} of ${gb(pages)}</span><button type="button" data-pg="${pg + 1}"${pg >= pages ? ' disabled' : ''}>Next ›</button></div>` : '';
    return rows.length ? `<div class="tblw xtw"><table class="tbl lawt xt"><thead>${head}</thead><tbody>${out}</tbody></table></div>${pager}<p class="xnote">Tick up to four firms to compare them. Prices are the lowest fee each firm publishes, before VAT.</p>` : `<p class="xempty">No firms match. Loosen a filter or <button type="button" id="xreset2">reset them all</button>.</p>`;
  };
  const GROUPS = {rg:['Region', r => C.regions[r[RG]] || 'Unknown'], yr:['Year founded', r => r[INC] ? (+r[INC].slice(0, 4) < 2011 ? 'Before 2011' : r[INC].slice(0, 4)) : 'Unknown'], sz:['Business size', SIZE], ty:['Type', r => r[TY] === 'L' ? 'LLP' : 'Limited company'], st:['Status', r => STL[r[ST]] || r[ST]], own:['Ownership', OWNL], pa:['Practice area', null]};
  const METS = {n:['Number of firms', l => l.length, gb], pct:['Share of results', (l, all) => Math.round(l.length / (all || 1) * 1000) / 10, v => v + '%'], emp:['Median employees', l => median(l.map(r => r[EMP])), v => v == null ? '—' : gb(v)], net:['Median net assets', l => median(l.map(r => r[NET])), v => v == null ? '—' : money(v)], fee:['Median published fee', l => median(l.map(r => price(r, F.pk) || null)), v => v == null ? '—' : gbp(v)], web:['Share with a website', l => Math.round(l.filter(r => r[WEB]).length / (l.length || 1) * 1000) / 10, v => v + '%']};
  const chart = () => {
    if (!V.length) return `<p class="xempty">No firms match. Loosen a filter.</p>`;
    let groups = {};
    if (grp === 'pa') { for (const r of V) for (const a of (r[AREAS] ? r[AREAS].split(',') : [])) (groups[C.areas[a] || a] ||= []).push(r); }
    else for (const r of V) (groups[GROUPS[grp][1](r)] ||= []).push(r);
    const [ml, mf, fmt] = METS[met];
    let rows = Object.entries(groups).map(([g, l]) => [g, mf(l, V.length), l.length]).filter(x => x[1] != null);
    rows = grp === 'yr' ? rows.sort((a, z) => a[0].localeCompare(z[0])) : rows.sort((a, z) => z[1] - a[1]).slice(0, 15);
    const max = Math.max(...rows.map(r => r[1]), 1);
    const ctl = `<div class="xcc"><label class="dsel"><span>Group by</span><select id="xg">${Object.entries(GROUPS).map(([k, [l]]) => `<option value="${k}"${k === grp ? ' selected' : ''}>${l}</option>`).join('')}</select></label><label class="dsel"><span>Measure</span><select id="xm">${Object.entries(METS).map(([k, [l]]) => `<option value="${k}"${k === met ? ' selected' : ''}>${k === 'fee' ? 'Median fee: ' + C.pk[F.pk] : l}</option>`).join('')}</select></label></div>`;
    const viz = grp === 'yr'
      ? `<div class="yc"><div class="ycp xyc" role="img" aria-label="${esc(ml)} by year founded"><div class="ycols">${rows.map(([g, v, n]) => `<div class="ycol" tabindex="0" data-tip="<b>${esc(fmt(v))}</b> ${esc(g)} (${gb(n)} firms)"><i style="height:${(v / max * 100).toFixed(1)}%"></i><span>${esc(g === 'Before 2011' ? '<2011' : "'" + g.slice(2))}</span></div>`).join('')}</div></div></div>`
      : `<ul class="bars ib xbars">${rows.map(([g, v, n]) => `<li><span title="${esc(g)}">${esc(g)}</span><span class="bar" tabindex="0" data-tip="<b>${esc(fmt(v))}</b> ${esc(g)} (${gb(n)} firms)"><i style="width:${(v / max * 100).toFixed(1)}%"></i></span><b>${esc(fmt(v))}</b></li>`).join('')}</ul>`;
    return `<div class="dp xch">${ctl}<h2>${esc(ml === 'Median published fee' ? 'Median fee: ' + C.pk[F.pk] : ml)} by ${esc(GROUPS[grp][0].toLowerCase())}</h2>${viz}<p class="src">${gb(V.length)} firms in these results.${grp === 'pa' ? ' A firm naming several services counts in each.' : ''}${met === 'fee' ? ' Fees before VAT; only firms publishing that fee count.' : ''}</p></div>`;
  };
  const compare = () => {
    const rows = sel.map(n => D.find(r => r[N] === n)).filter(Boolean);
    if (!rows.length) return `<div class="xempty"><p><b>Compare up to four firms side by side.</b></p><p>Tick firms in the table, then come back here. Your choice is kept in the address, so you can share it.</p><button type="button" data-v="table" class="xpri">Go to the table</button></div>`;
    const F2 = [['Company number', r => esc(r[N])], ['Region', r => esc(C.regions[r[RG]] || '—')], ['Town', r => esc(r[TOWN] || '—')], ['Founded', r => r[INC] ? r[INC].slice(0, 4) : '—'], ['Type', r => r[TY] === 'L' ? 'LLP' : 'Limited company'], ['Status', r => STL[r[ST]] || r[ST]], ['Accounts filed', r => ACCL[r[ACC]] || ''], ['Employees', r => r[EMP] != null ? gb(r[EMP]) : '—'], ['Net assets', r => r[NET] != null ? money(r[NET]) : '—'], ['Owners named', r => String(r[OWN])], ['Ownership', OWNL], ['Website', r => r[WEB] ? esc(r[WEB]) + (r[BY] === 'p' ? ' <small>matched by postcode</small>' : '') : '—'], ['Offices listed', r => r[OFF] ? String(r[OFF]) : '—'], ['Practice areas', r => r[AREAS] ? esc(r[AREAS].split(',').map(a => C.areas[a] || a).join(', ')) : '—'], ...C.keys.map(k => [C.pk[k], r => gbp(price(r, k)) || '—']), ['Checks passed', r => `<span class="scp s${r[SC]}">${r[SC]}/6</span>`]];
    return `<div class="tblw"><table class="tbl lawt xcmp"><thead><tr><th scope="col"></th>${rows.map(r => `<th scope="col">${r[HREF] ? `<a href="${esc(r[HREF])}">${esc(r[NM])}</a>` : esc(r[NM])}<button type="button" class="xrm" data-unsel="${r[N]}" aria-label="Remove ${esc(r[NM])}">×</button></th>`).join('')}</tr></thead><tbody>${F2.filter(([, fn]) => rows.some(r => !/^—$/.test(fn(r)))).map(([l, fn]) => `<tr><th scope="row">${esc(l)}</th>${rows.map(r => `<td>${fn(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="xnote">Fees are the lowest each firm publishes, before VAT. Facts from Companies House and each firm’s own website.</p>`;
  };
  const draw = () => {
    body.innerHTML = view === 'chart' ? chart() : view === 'compare' ? compare() : table();
    document.querySelectorAll('.xviews [data-v]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.v === view)));
    $('xcn').textContent = sel.length ? `(${sel.length})` : '';
  };

  // ---------- run ----------
  const run = (keep = false) => {
    V = D.filter(pass); if (!keep) pg = 1;
    countEl.textContent = gb(V.length); ofEl.textContent = `of ${gb(C.total)} ${ds === 'prices' ? 'firms · ' + gb(D.filter(r => r[P]).length) + ' publish prices' : 'firms'}`;
    draw(); save(); savedChips();
  };
  const qs = () => {
    const p = new URLSearchParams();
    if (ds !== 'firms') p.set('ds', ds); if (view !== 'table') p.set('view', view);
    for (const [k, v] of Object.entries(F)) { if (k === 'pk' && F.pmin === '' && F.pmax === '' && met !== 'fee') continue; if (Array.isArray(v) ? v.length : v !== '') p.set(k, Array.isArray(v) ? v.join(',') : v); }
    if (sortK !== 'rank') p.set('sort', sortK + (sortD < 0 ? ':-1' : '')); if (view === 'chart') { p.set('g', grp); p.set('m', met); }
    if (sel.length) p.set('sel', sel.join(','));
    return p.toString();
  };
  const save = () => { const s = qs(); history.replaceState(null, '', location.pathname + (s ? '?' + s : '')); };
  const load = () => {
    const p = new URLSearchParams(location.search); F = BLANK();
    for (const k of Object.keys(F)) { const v = p.get(k); if (v != null) F[k] = ARR.includes(k) ? v.split(',').filter(Boolean) : v; }
    ds = p.get('ds') === 'prices' ? 'prices' : 'firms'; view = ['chart', 'compare'].includes(p.get('view')) ? p.get('view') : 'table';
    const s = (p.get('sort') || '').split(':'); if (s[0]) { sortK = s[0]; sortD = +s[1] || (['emp', 'net', 'sc'].includes(s[0]) ? -1 : 1); }
    if (p.get('g') && GROUPS[p.get('g')]) grp = p.get('g'); if (p.get('m') && METS[p.get('m')]) met = p.get('m');
    sel = (p.get('sel') || '').split(',').filter(Boolean).slice(0, 4);
    sync();
  };
  const sync = () => {
    side.querySelectorAll('[data-f]').forEach(el => { const v = F[el.dataset.f]; if (el.type === 'checkbox') el.checked = Array.isArray(v) && v.includes(el.value); else el.value = v ?? ''; });
    if (dsSel) dsSel.value = ds;
  };

  // ---------- saved searches (this browser only) ----------
  const store = {get() { try { return JSON.parse(localStorage.getItem('sd-saved') || '[]'); } catch { return []; } }, set(v) { try { localStorage.setItem('sd-saved', JSON.stringify(v)); return true; } catch { return false; } }};
  const label = () => { const bits = []; if (F.rg !== '') bits.push(C.regions[+F.rg]); if (F.pa) bits.push(C.areas[F.pa]); if (F.ty.length === 1) bits.push(F.ty[0] === 'L' ? 'LLPs' : 'Companies'); if (F.sz.length) bits.push(F.sz.map(v => ({4:'Larger', 2:'Small', 1:'Micro', 0:'No accounts'})[v]).join('/')); if (F.own) bits.push({p:'People-owned', c:'Company-owned', n:'No owners'}[F.own]); if (F.fee.length || ds === 'prices') bits.push('Publish prices'); if (F.pmin || F.pmax) bits.push(`${C.pk[F.pk]} ${F.pmin ? '£' + F.pmin : ''}–${F.pmax ? '£' + F.pmax : ''}`); if (F.q) bits.push('“' + F.q + '”'); if (F.age) bits.push({a3:'Under 3 yrs', a10:'3–10 yrs', a25:'10–25 yrs', a99:'25+ yrs'}[F.age]); return bits.join(' · ') || 'All firms'; };
  const savedChips = () => { const el = $('xsaved'), l = store.get(); el.hidden = !l.length; el.innerHTML = l.length ? `<span class="xsl">Saved</span>${l.map((s, i) => `<span class="xsc"><a href="?${esc(s.q)}" data-load="${i}">${esc(s.n)}</a><button type="button" data-del="${i}" aria-label="Delete saved search ${esc(s.n)}">×</button></span>`).join('')}` : ''; };

  // ---------- CSV ----------
  const csv = () => {
    const cell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const head = ['Firm', 'Company number', 'Town', 'Postcode', 'Region', 'Incorporated', 'Type', 'Status', 'Accounts filed', 'Employees', 'Net assets', 'Owners named', 'Company-owned', 'Website', 'Offices listed', 'Practice areas', 'Checks passed', ...C.keys.map(k => C.pk[k] + ' (£, before VAT)'), 'Fee for a £250,000 home', 'SolicitorData page'];
    const rows = sorted().map(r => [r[NM], r[N], r[TOWN], r[PC], C.regions[r[RG]] || '', r[INC], r[TY] === 'L' ? 'LLP' : 'Limited company', STL[r[ST]] || r[ST], ACCL[r[ACC]] || '', r[EMP] ?? '', r[NET] ?? '', r[OWN], r[CORP] ? 'Yes' : 'No', r[WEB], r[OFF] || '', r[AREAS] ? r[AREAS].split(',').map(a => C.areas[a] || a).join('; ') : '', r[SC], ...C.keys.map(k => price(r, k) || ''), r[B250] ?? '', r[HREF] ? new URL(r[HREF], location.href).href : '']);
    const text = '﻿' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type: 'text/csv;charset=utf-8'})); a.download = `solicitordata-${ds}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    const b = $('xcsv'); b.textContent = `Downloaded ${gb(rows.length)} rows`; setTimeout(() => { b.textContent = 'Download CSV'; }, 2500);
  };

  // ---------- events ----------
  let tm;
  side.addEventListener('input', e => { const el = e.target.closest('[data-f]'); if (!el) return; const f = el.dataset.f;
    if (el.type === 'checkbox') F[f] = [...side.querySelectorAll(`input[data-f="${f}"]:checked`)].map(x => x.value); else F[f] = el.value;
    clearTimeout(tm); tm = setTimeout(run, el.type === 'search' || el.type === 'number' ? 250 : 0); });
  $('xreset').addEventListener('click', () => { F = BLANK(); sync(); run(); });
  if (dsSel) dsSel.addEventListener('change', () => { ds = dsSel.value; sortK = 'rank'; run(); });
  document.querySelector('.xviews').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; view = b.dataset.v; draw(); save(); });
  body.addEventListener('click', e => {
    const s = e.target.closest('[data-sort]'); if (s) { const k = s.dataset.sort; if (sortK === k) sortD = -sortD; else { sortK = k; sortD = ['emp', 'net', 'sc'].includes(k) ? -1 : 1; } pg = 1; draw(); save(); return; }
    const p = e.target.closest('[data-pg]'); if (p && !p.disabled) { pg = +p.dataset.pg; draw(); $('xbody').scrollIntoView({block: 'start', behavior: 'smooth'}); return; }
    const u = e.target.closest('[data-unsel]'); if (u) { sel = sel.filter(n => n !== u.dataset.unsel); draw(); save(); return; }
    const v = e.target.closest('[data-v]'); if (v) { view = v.dataset.v; draw(); save(); return; }
    if (e.target.id === 'xreset2') { F = BLANK(); sync(); run(); }
  });
  body.addEventListener('change', e => {
    const c = e.target.closest('[data-sel]'); if (c) { const n = c.dataset.sel; if (c.checked) { if (sel.length >= 4) { c.checked = false; const t = $('xcn'); t.textContent = '(4 max)'; setTimeout(() => { t.textContent = `(${sel.length})`; }, 1500); return; } sel.push(n); } else sel = sel.filter(x => x !== n); $('xcn').textContent = sel.length ? `(${sel.length})` : ''; save(); return; }
    if (e.target.id === 'xg') { grp = e.target.value; draw(); save(); } if (e.target.id === 'xm') { met = e.target.value; draw(); save(); }
  });
  $('xsave').addEventListener('click', () => { const l = store.get(), q = qs(); if (!l.some(s => s.q === q)) l.unshift({n: label(), q}); const ok = store.set(l.slice(0, 12)); const b = $('xsave'); b.textContent = ok ? 'Saved' : 'Can’t save here'; setTimeout(() => { b.textContent = 'Save search'; }, 1800); savedChips(); });
  $('xsaved').addEventListener('click', e => { const d = e.target.closest('[data-del]'); if (d) { const l = store.get(); l.splice(+d.dataset.del, 1); store.set(l); savedChips(); return; } const a = e.target.closest('[data-load]'); if (a) { e.preventDefault(); history.replaceState(null, '', location.pathname + '?' + store.get()[+a.dataset.load].q); load(); run(); } });
  $('xcsv').addEventListener('click', csv);
  // filters slide in on small screens
  // on small screens the sidebar (filters tab) slides in
  const tabs = [...document.querySelectorAll('[data-st]')], tab = w => tabs.forEach(b => { const on = b.dataset.st === w; b.setAttribute('aria-selected', String(on)); $('sp-' + b.dataset.st).hidden = !on; });
  tabs.forEach(b => b.addEventListener('click', () => tab(b.dataset.st)));
  const fb = $('xfb'), ap = $('xapply'), open = v => { tab('f'); const sd = $('side'); if (sd && sd.classList.contains('open') !== v) $(v ? 'menu' : 'sclose').click(); fb.setAttribute('aria-expanded', String(v)); };
  fb.addEventListener('click', () => open(true)); ap.addEventListener('click', () => { open(false); $('xbody').scrollIntoView({block: 'start'}); });

  fetch(C.data).then(r => r.json()).then(rows => { rows.forEach((r, i) => { r._i = i; }); D = rows; load(); run(true); })
    .catch(() => { body.innerHTML = '<p class="xempty">The firm data didn’t load. Refresh to try again.</p>'; });
})();
