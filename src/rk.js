// Rankings: show the UK lists, or each region's top 10, renumbered.
(() => {
  const sel = document.getElementById('rkrg'); if (!sel) return;
  const lists = [...document.querySelectorAll('ol.rk[data-n]')], only = [...document.querySelectorAll('[data-ukonly]')];
  const run = () => {
    const R = sel.value;
    for (const ol of lists) {
      const n = R ? 10 : +ol.dataset.n; let k = 0;
      for (const li of ol.children) { const on = (R ? li.dataset.rg === R : li.hasAttribute('data-uk')) && k < n; li.hidden = !on; if (on) { k++; const rn = li.querySelector('.rn'); if (rn) rn.textContent = k; } }
      let e = ol.nextElementSibling; if (!e || !e.classList.contains('rke')) { e = document.createElement('p'); e.className = 'rke mute'; ol.after(e); }
      e.textContent = k ? '' : 'No firms in this region yet.'; e.hidden = !!k;
    }
    only.forEach(c => { c.hidden = !!R; });
    const u = new URLSearchParams(location.search); R ? u.set('rg', R) : u.delete('rg'); history.replaceState(null, '', location.pathname + (u.toString() ? '?' + u : '') + location.hash);
  };
  const q = new URLSearchParams(location.search).get('rg'); if (q && [...sel.options].some(o => o.value === q)) { sel.value = q; run(); }
  sel.addEventListener('change', run);
  const ap = document.getElementById('rkapply'); if (ap) ap.addEventListener('click', () => { if (window.sdFilters) sdFilters(false); scrollTo({top:0}); });
  if (window.sdAcc) sdAcc();
})();
