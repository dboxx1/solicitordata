// Pricing service pages: filter the every-firm table by region and sort it by any fee column.
(() => {
  const $ = i => document.getElementById(i), tb = document.querySelector('.pfirms tbody'), rg = $('prg'), so = $('psort'), cnt = $('pfn');
  if (!tb || !rg) return;
  const rows = [...tb.rows], base = cnt ? cnt.textContent : '';
  const num = (tr, i) => { const c = tr.cells[i], v = c && c.textContent.replace(/[^\d.]/g, ''); return v ? +v : Infinity; };
  const run = () => {
    const R = rg.value, k = +so.value || 2;
    const vis = rows.filter(tr => !R || tr.dataset.rg === R).sort((a, z) => num(a, k) - num(z, k));
    rows.forEach(tr => { tr.hidden = !vis.includes(tr); });
    vis.forEach(tr => tb.appendChild(tr));
    if (cnt) cnt.textContent = R ? `${vis.length} ${vis.length === 1 ? 'firm' : 'firms'} in ${R} · lowest first · before VAT` : base;
    const u = new URLSearchParams(location.search); R ? u.set('rg', R) : u.delete('rg'); k !== 2 ? u.set('sort', k) : u.delete('sort');
    history.replaceState(null, '', location.pathname + (u.toString() ? '?' + u : '') + location.hash);
  };
  const u = new URLSearchParams(location.search);
  if (u.get('rg') && [...rg.options].some(o => o.value === u.get('rg'))) rg.value = u.get('rg');
  if (u.get('sort') && [...so.options].some(o => o.value === u.get('sort'))) so.value = u.get('sort');
  if (u.get('rg') || u.get('sort')) run();
  rg.addEventListener('change', run); so.addEventListener('change', run);
  const ap = $('papply'); if (ap) ap.addEventListener('click', () => { if (window.sdFilters) sdFilters(false); $('firms').scrollIntoView({block:'start'}); });
  if (window.sdAcc) sdAcc();
})();
