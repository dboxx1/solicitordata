// Fee calculator: matches each firm's published fees to a property price or a debt size.
(() => {
  const C = window.FC, $ = i => document.getElementById(i);
  const gb = n => Math.round(n).toLocaleString('en-GB'), gbp = n => '\u00A3' + gb(n);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'})[c]);
  const q = (v, p) => { if (!v.length) return null; const s = [...v].sort((a, z) => a - z), i = (s.length - 1) * p, lo = Math.floor(i); return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo); };
  const VAT = {ex:'+ VAT', inc:'inc. VAT', '?':'VAT not stated'};
  // [lo, hi, vat, b250, bands] -> [fee, basis] or null
  const at = (e, P) => {
    if (e[4]) { const m = e[4].filter(([a, b]) => P >= a && (b == null || P <= b)).map(x => x[2]); return m.length ? [Math.min(...m), 'Price band'] : null; }
    if (e[3] != null && Math.abs(P - 250000) <= 25000) return [e[3], 'Quote for a \u00A3250k home'];
    return null;
  };
  const k = $('ck'), pr = $('cp'), rg = $('crg');
  // what the value means for each kind of matter
  const VAL = K => K === 'debt' ? ['Amount owed', 5000, 'The size of the debt you want to recover.', 'debt'] : ['Property price', 250000, 'The price you\u2019re buying or selling at, or the value for a remortgage.', 'price'];
  const label = () => { const v = VAL(k.value); $('cpl').textContent = v[0]; $('cph').textContent = v[2]; };
  let all = false, grp = VAL(k.value)[3];
  const load = () => { const u = new URLSearchParams(location.search); if (u.get('k') && C.keys[u.get('k')]) k.value = u.get('k'); grp = VAL(k.value)[3]; pr.value = +u.get('price') > 0 ? +u.get('price') : VAL(k.value)[1]; label(); if (u.get('rg') != null && [...rg.options].some(o => o.value === u.get('rg'))) rg.value = u.get('rg'); };
  const run = () => {
    const K = k.value, P = Math.max(0, +pr.value || 0), R = rg.value;
    const inR = f => R === '' || String(f[3]) === R;
    const hit = [], miss = [], uk = [];
    for (const f of C.firms) { const e = f[4][K]; if (!e) continue; const m = P ? at(e, P) : null; if (m) uk.push(m[0]); if (!inR(f)) continue; if (m) hit.push([f, m, e]); else miss.push([f, e]); }
    hit.sort((a, z) => a[1][0] - z[1][0] || a[0][0].localeCompare(z[0][0])); miss.sort((a, z) => a[1][0] - z[1][0]);
    const v = hit.map(h => h[1][0]), med = q(v, .5), lq = q(v, .25), ukm = q(uk, .5), place = R === '' ? 'the UK' : C.regions[+R];
    $('cline').textContent = `${C.keys[K]} \u00B7 ${P ? gbp(P) : 'any price'} \u00B7 ${R === '' ? 'All of the UK' : C.regions[+R]}`;
    $('ckp').innerHTML = [[med != null ? gbp(med) : '\u2014', `Median fee in ${place}`, v.length ? `${gb(v.length)} firms quote this ${K === 'debt' ? 'debt size' : 'price'}` : `No firm quotes this ${K === 'debt' ? 'debt size' : 'price'} yet`], [lq != null ? gbp(lq) : '\u2014', 'Lowest quarter starts at', v.length >= 4 ? 'A quarter of firms charge this or less' : ''], [v.length ? gbp(v[0]) : '\u2014', 'Lowest published fee', hit[0] ? hit[0][0][0] : ''], R === '' ? [q(v, .75) != null ? gbp(q(v, .75)) : '\u2014', 'Upper quarter starts at', v.length >= 4 ? 'A quarter of firms charge this or more' : ''] : [ukm != null ? gbp(ukm) : '\u2014', 'UK median at this price', med != null && ukm ? `${place} is ${med === ukm ? 'level' : gbp(Math.abs(med - ukm)) + (med > ukm ? ' higher' : ' lower')}` : `${gb(uk.length)} firms across the UK`]]
      .map(([val, l, s]) => `<div class="kpi"><dt>${esc(l)}</dt><dd>${val}</dd>${s ? `<span class="ks">${esc(s)}</span>` : ''}</div>`).join('');
    $('cft').textContent = `Fees ${K === 'debt' ? 'for a debt of' : 'at'} ${P ? gbp(P) : 'your value'}: ${C.keys[K].toLowerCase()}`;
    $('cfn').textContent = `${gb(hit.length)} ${hit.length === 1 ? 'firm' : 'firms'}, lowest first`;
    const name = f => f[1] ? `<a class="bn" href="${esc(f[1])}">${esc(f[0])}</a>` : `<span class="bn">${esc(f[0])}</span>`;
    const rows = all ? hit : hit.slice(0, 25);
    $('crows').innerHTML = rows.length ? rows.map(([f, [fee, basis], e]) => `<tr><td>${name(f)}<small class="cm">${esc([f[2], basis].filter(Boolean).join(' \u00B7 '))}</small></td><td>${esc(f[2] || '\u2014')}</td><td><b>${gbp(fee)}</b> <small>${VAT[e[2]] || ''}</small></td><td>${esc(basis)}</td></tr>`).join('') : `<tr><td colspan="4">No firm in ${esc(place)} publishes a fee that matches this ${K === 'debt' ? 'debt' : 'price'} yet. The firms below publish fees for this work without matching it to a price.</td></tr>`;
    const b = $('call'); b.hidden = all || hit.length <= 25; b.textContent = `Show all ${gb(hit.length)} firms`;
    $('cr2').innerHTML = miss.length ? miss.map(([f, e]) => `<tr><td>${name(f)}<small class="cm">${esc(f[2] || '')}</small></td><td>${esc(f[2] || '\u2014')}</td><td>${e[1] > e[0] ? gbp(e[0]) + ' to ' + gbp(e[1]) : gbp(e[0]) + ` <small>one fee, ${K === 'debt' ? 'debt size' : 'price'} not stated</small>`} <small>${VAT[e[2]] || ''}</small></td></tr>`).join('') : `<tr><td colspan="3">None.</td></tr>`;
    $('crange').hidden = !miss.length;
    const u = new URLSearchParams(); u.set('k', K); if (P) u.set('price', P); if (R !== '') u.set('rg', R); history.replaceState(null, '', location.pathname + '?' + u);
  };
  load(); run(); if (window.sdAcc) sdAcc();
  k.addEventListener('change', () => { all = false; const v = VAL(k.value); if (v[3] !== grp) { grp = v[3]; pr.value = v[1]; } label(); run(); });
  rg.addEventListener('change', () => { all = false; run(); });
  pr.addEventListener('input', () => { all = false; clearTimeout(pr._t); pr._t = setTimeout(run, 250); });
  $('call').addEventListener('click', () => { all = true; run(); });
  $('capply').addEventListener('click', () => { if (window.sdFilters) sdFilters(false); $('cfirms').scrollIntoView({block:'start'}); });
})();
