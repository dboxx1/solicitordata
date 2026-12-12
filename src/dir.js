// SolicitorData directory: loads every live firm from assets/firms.json, then filters, sorts and pages in the browser.
// Row: [slug, name, number, town, nation, incorporated, checks, status, accounts rank, type, postcode, extra search text, icon, practice areas, employees, website, publishes prices (1), region]
(() => {
  const S = window.SD || {}, $ = id => document.getElementById(id);
  const rows = $('rows'), cnt = $('cnt'), showing = $('showing'), pager = $('pager'), q = $('q') || $('tq'), fs = $('fs'), chips = $('chips'), fcount = $('fcount'), side = $('dfilt') || $('side');
  const NATN = {E:'England', S:'Scotland', W:'Wales', N:'Northern Ireland'};
  const STL = {ok:['', 'Active'], od:[' warn', 'Filings overdue'], so:[' warn', 'Strike-off proposed']};
  const ACC = ['Dormant or none', 'Micro-entity', 'Small', 'Small', 'Medium', 'Full', 'Group'];
  const PS = 50, NOW = Date.now();
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const norm = s => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  const url = s => S.firm[0] + s + S.firm[1];
  const SKIP = /^(ltd|limited|llp|plc|solicitors?|and|co|law|legal|lawyers|the)$/i;
  const mono = n => n.replace(/^The /i, '').split(/[\s&]+/).filter(w => /^[A-Za-z0-9]/.test(w) && !SKIP.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || n[0];
  let D = [], V = [], pg = 1, k = 'rank', d = 1;
  const F = {nat:'', rg:'', st:[], sc:'', ty:[], sz:[], age:'', pa:'', web:[], fee:[]};
  const AREA = S.areas || {};
  const LABEL = {nat:v => NATN[v], st:v => STL[v][1], sc:v => v === '6' ? 'All 6 checks' : v + '+ checks', ty:v => v === 'L' ? 'LLP' : 'Limited company', sz:v => ({4:'Medium, full or group', 2:'Small', 1:'Micro-entity', 0:'Dormant or none'})[v], age:v => ({a3:'Under 3 years', a10:'3–10 years', a25:'10–25 years', a99:'25+ years'})[v], pa:v => AREA[v] || v, web:() => 'Website found', fee:() => 'Publishes prices', rg:v => (S.regions || [])[+v] || v};
  const years = inc => inc ? (NOW - Date.parse(inc)) / 31557600000 : 0;
  const pass = r => {
    if (F.nat && r[4] !== F.nat) return false;
    if (F.st.length && !F.st.includes(r[7])) return false;
    if (F.sc && r[6] < +F.sc) return false;
    if (F.ty.length && !F.ty.includes(r[9])) return false;
    if (F.sz.length && !F.sz.some(v => v === '4' ? r[8] >= 4 : v === '2' ? r[8] >= 2 && r[8] < 4 : v === '1' ? r[8] === 1 : r[8] === 0)) return false;
    if (F.pa && !(',' + (r[13] || '') + ',').includes(',' + F.pa + ',')) return false;
    if (F.web.length && !r[15]) return false;
    if (F.fee.length && !r[16]) return false;
    if (F.rg !== '' && String(r[17]) !== F.rg) return false;
    if (F.age) { const y = years(r[5]); if (F.age === 'a3' ? y >= 3 : F.age === 'a10' ? y < 3 || y >= 10 : F.age === 'a25' ? y < 10 || y >= 25 : y < 25) return false; }
    return true;
  };
  const cmp = {rank:(a, b) => a.i - b.i, name:(a, b) => a.r[1].localeCompare(b.r[1]), t:(a, b) => (a.r[5] || '9').localeCompare(b.r[5] || '9'), sc:(a, b) => a.r[6] - b.r[6] || b.i - a.i, town:(a, b) => (a.r[3] || '~').localeCompare(b.r[3] || '~') || a.i - b.i};
  const pill = sc => `<span class="scp s${sc}" title="SolicitorData checks: ${sc} of 6 passed">${sc}/6</span>`;
  const tr = ({r}) => { const link = r[0] ? url(r[0]) : S.dyn ? S.dyn + r[2] : '', y = r[5] ? r[5].slice(0, 4) : '', a = Math.floor(years(r[5])), s = STL[r[7]] || STL.ok;
    return `<tr${link ? ` data-href="${link}"` : ''}><td class="c-b"><div class="bc"><span class="mono${mono(r[1]).length > 3 ? ' m4' : ''}">${esc(mono(r[1]))}${r[12] ? `<img src="${esc(r[12])}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onload="if(this.naturalWidth<24){this.remove()}else{this.parentNode.classList.add('hf')}" onerror="this.remove()">` : ''}</span><div>${link ? `<a class="bn" href="${link}">${esc(r[1])}</a>` : `<span class="bn">${esc(r[1])}</span>`}<span class="dom">${r[15] ? esc(r[15]) + ' \u00B7 ' : ''}${esc(r[2])}${r[15] ? '' : ' \u00B7 ' + (r[9] === 'L' ? 'LLP' : 'Company')}</span></div></div></td>`
      + `<td class="c-rg">${r[3] ? esc(r[3]) : '<span class="na">—</span>'}<small>${esc(r[10] || NATN[r[4]])}</small></td>`
      + `<td class="c-yr">${y ? y + `<small>${a < 1 ? 'Under a year' : a + (a === 1 ? ' year' : ' years')}</small>` : '<span class="na">—</span>'}</td>`
      + `<td class="c-sz">${esc(ACC[r[8]] || '')}</td><td class="c-ck">${pill(r[6])}</td><td class="c-st"><span class="pill"><span class="dot${s[0]}"></span>${s[1]}</span></td></tr>`; };
  const pages = () => Math.max(1, Math.ceil(V.length / PS));
  const paint = () => {
    const n = pages(); pg = Math.min(pg, n);
    const slice = V.slice((pg - 1) * PS, pg * PS);
    rows.innerHTML = slice.length ? slice.map(tr).join('') : '<tr><td colspan="6" class="ld">No firms match. Try fewer filters or another search.</td></tr>';
    cnt.textContent = V.length.toLocaleString('en-GB') + (V.length === 1 ? ' firm' : ' firms');
    showing.textContent = V.length ? `Showing ${((pg - 1) * PS + 1).toLocaleString('en-GB')}–${Math.min(pg * PS, V.length).toLocaleString('en-GB')} of ${V.length.toLocaleString('en-GB')}` : '';
    const nums = [...new Set([1, pg - 2, pg - 1, pg, pg + 1, pg + 2, n])].filter(x => x >= 1 && x <= n).sort((a, b) => a - b);
    pager.innerHTML = (pg > 1 ? `<button type="button" data-p="${pg - 1}" aria-label="Previous page">‹</button>` : '') + nums.map((x, i) => (i && x - nums[i - 1] > 1 ? '<span>…</span>' : '') + `<button type="button" data-p="${x}"${x === pg ? ' aria-current="page"' : ''}>${x}</button>`).join('') + (pg < n ? `<button type="button" data-p="${pg + 1}" aria-label="Next page">›</button>` : '');
    const act = Object.entries(F).flatMap(([f, v]) => (Array.isArray(v) ? v : v ? [v] : []).map(x => [f, x]));
    chips.innerHTML = act.map(([f, x]) => `<button type="button" class="fchip" data-f="${f}" data-v="${esc(x)}">${esc(LABEL[f](x))} <span aria-hidden="true">×</span><span class="vh">Remove filter</span></button>`).join('');
    if (fcount) { fcount.hidden = !act.length; fcount.textContent = act.length; }
    const sb = $('sapply'); if (sb) sb.textContent = `Show ${V.length.toLocaleString('en-GB')} ${V.length === 1 ? 'firm' : 'firms'}`;
  };
  const run = (keepPage) => {
    const tok = norm(q.value).split(' ').filter(Boolean);
    V = D.filter(x => pass(x.r) && tok.every(t => x.h.includes(t)));
    if (tok.length) V.sort((a, b) => b.s(tok) - a.s(tok) || cmp[k](a, b) * d); else V.sort((a, b) => cmp[k](a, b) * d);
    if (!keepPage) pg = 1;
    paint(); save();
  };
  const save = () => {
    const P = new URLSearchParams();
    if (q.value.trim()) P.set('q', q.value.trim());
    for (const [f, v] of Object.entries(F)) if (Array.isArray(v) ? v.length : v) P.set(f, Array.isArray(v) ? v.join(',') : v);
    if (k !== 'rank' || d !== 1) P.set('sort', k + ':' + d);
    if (pg > 1) P.set('p', pg);
    const s = P.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : ''));
  };
  const sync = () => { side.querySelectorAll('input[data-f]').forEach(i => { const v = F[i.dataset.f]; i.checked = Array.isArray(v) ? v.includes(i.value) : v === i.value; }); const pa = $('fpa'); if (pa) pa.value = F.pa; const rg = $('frg'); if (rg) rg.value = F.rg; fs.value = [...fs.options].some(o => o.value === k + ':' + d) ? k + ':' + d : 'rank:1'; };
  const toTable = () => { const t = document.getElementById('register'); if (!t) return; const r = t.getBoundingClientRect(); if (r.top > innerHeight * .6 || r.top < 0) scrollTo({top:r.top + scrollY - 72, behavior:'smooth'}); };
  // load
  const P = new URLSearchParams(location.search);
  q.value = P.get('q') || '';
  for (const f of Object.keys(F)) { const v = P.get(f); if (v) F[f] = Array.isArray(F[f]) ? v.split(',') : v; }
  if (P.get('sort')) { const [a, b] = P.get('sort').split(':'); if (cmp[a]) { k = a; d = +b || 1; } }
  pg = +P.get('p') || 1;
  sync();
  if (window.sdAcc) sdAcc();
  fetch(S.data).then(r => r.json()).then(list => {
    D = list.map((r, i) => { const nm = norm(r[1]), h = ' ' + [nm, norm(r[2]), norm(r[3]), norm(r[10]), norm(NATN[r[4]]), norm(r[11])].join(' ') + ' ';
      return {r, i, h, s:tok => tok.reduce((n, t) => n + (nm.startsWith(t) ? 4 : (' ' + nm).includes(' ' + t) ? 3 : nm.includes(t) ? 2 : norm(r[2]) === t ? 5 : norm(r[3]).startsWith(t) ? 1 : 0), 0)}; });
    run(true);
    if ([...P.keys()].some(x => x !== 'p')) setTimeout(toTable, 50);
  }).catch(() => { rows.innerHTML = '<tr><td colspan="6" class="ld">The firm list didn’t load. Refresh to try again.</td></tr>'; });
  // events
  let tm; q.addEventListener('input', () => { run(); clearTimeout(tm); tm = setTimeout(toTable, 450); });
  if (q.form) q.form.addEventListener('submit', e => e.preventDefault());
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); q.blur(); toTable(); } });
  fs.addEventListener('change', () => { [k, d] = [fs.value.split(':')[0], +fs.value.split(':')[1]]; run(); });
  side.addEventListener('change', e => { const i = e.target.closest('[data-f]'); if (!i) return; const f = i.dataset.f;
    if (Array.isArray(F[f])) F[f] = [...side.querySelectorAll(`input[data-f="${f}"]:checked`)].map(x => x.value); else F[f] = i.value; run(); });
  $('reset').addEventListener('click', () => { for (const f of Object.keys(F)) F[f] = Array.isArray(F[f]) ? [] : ''; sync(); run(); });
  chips.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; const f = b.dataset.f; F[f] = Array.isArray(F[f]) ? F[f].filter(x => x !== b.dataset.v) : ''; sync(); run(); });
  pager.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; pg = +b.dataset.p; paint(); save(); toTable(); });
  rows.addEventListener('click', e => { const r = e.target.closest('tr[data-href]'); if (!r || e.target.closest('a,button') || getSelection().toString()) return; location.href = r.dataset.href; });
})();
