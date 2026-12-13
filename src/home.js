// SolicitorData home: search suggestions from assets/firms.json, the example searches, and chart tooltips.
(() => {
  const f = document.getElementById('hs'), q = document.getElementById('hq'), ul = document.getElementById('hsug');
  if (f && q && ul) {
    let I = null, sel = -1, items = [];
    const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c]));
    const norm = s => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
    const SKIP = /^(ltd|limited|llp|plc|solicitors?|and|co|law|legal|lawyers|the)$/i;
    const mono = n => n.replace(/^The /i, '').split(/[\s&]+/).filter(w => /^[A-Za-z0-9]/.test(w) && !SKIP.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || n[0];
    const load = () => I || (I = fetch(f.dataset.idx).then(r => r.json()).catch(() => []));
    const close = () => { ul.hidden = true; q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); sel = -1; };
    const go = v => { location.href = f.dataset.dir + '?q=' + encodeURIComponent(v); };
    const paint = () => { [...ul.children].forEach((li, i) => li.setAttribute('aria-selected', i === sel)); if (sel >= 0) q.setAttribute('aria-activedescendant', 'hs-' + sel); else q.removeAttribute('aria-activedescendant'); };
    const run = async () => {
      const v = norm(q.value); if (v.length < 2) { close(); return; }
      const d = await load(); if (norm(q.value) !== v) return;
      const sc = r => { const b = norm(r[1]), n = norm(r[2]), t = norm(r[3]), p = norm(r[10]); return b.startsWith(v) ? 0 : (' ' + b).includes(' ' + v) ? 1 : n.startsWith(v) ? 2 : p.startsWith(v) ? 3 : t.startsWith(v) ? 4 : b.includes(v) ? 5 : 9; };
      items = []; for (let i = 0; i < d.length && items.length < 400; i++) { const s = sc(d[i]); if (s < 9) items.push([s, i, d[i]]); }
      items = items.sort((a, z) => a[0] - z[0] || a[1] - z[1]).slice(0, 6).map(x => x[2]);
      const why = r => { const n = norm(r[2]), t = norm(r[3]), p = norm(r[10]); return n.startsWith(v) ? 'Company number' : p.startsWith(v) ? 'Postcode ' + esc(r[10]) : t.startsWith(v) && !norm(r[1]).includes(v) ? 'Based in ' + esc(r[3]) : esc(r[3] || ''); };
      ul.innerHTML = items.map((r, i) => '<li id="hs-' + i + '" role="option" data-i="' + i + '"><span class="tok">' + esc(mono(r[1])) + (r[12] ? '<img src="' + esc(r[12]) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onload="if(this.naturalWidth<24){this.remove()}else{this.parentNode.classList.add(\'hf\')}" onerror="this.remove()">' : '') + '</span><span class="sm"><b>' + esc(r[1]) + '</b><small>' + esc(r[2]) + (r[9] === 'L' ? ' · LLP' : '') + '</small></span><em>' + why(r) + '</em></li>').join('')
        + '<li id="hs-' + items.length + '" role="option" class="all" data-i="' + items.length + '">' + (items.length ? 'See all results for' : 'No firm found. Search the directory for') + ' <b>“' + esc(q.value.trim()) + '”</b> →</li>';
      sel = -1; paint(); ul.hidden = false; q.setAttribute('aria-expanded', 'true');
    };
    const pick = i => { const r = items[i]; if (r && r[0]) location.href = f.dataset.firm + r[0] + f.dataset.end; else if (r && f.dataset.dyn) location.href = f.dataset.dyn + r[2]; else go(r ? r[1] : q.value.trim()); };
    q.addEventListener('focus', load); q.addEventListener('input', run);
    q.addEventListener('keydown', e => { if (ul.hidden) return; const n = ul.children.length; if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % n; paint(); } else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + n) % n; paint(); } else if (e.key === 'Enter' && sel >= 0) { e.preventDefault(); pick(sel); } else if (e.key === 'Escape') close(); });
    ul.addEventListener('mousedown', e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); pick(+li.dataset.i); } });
    q.addEventListener('blur', () => setTimeout(close, 120));
    document.querySelectorAll('.try button').forEach(b => b.addEventListener('click', () => { q.value = b.dataset.q; q.focus(); run(); }));
  }
  const tip = document.getElementById('tip'), pan = tip && tip.parentNode;
  if (tip) {
    const show = el => { tip.innerHTML = el.dataset.tip; tip.hidden = false; const a = el.getBoundingClientRect(), p = pan.getBoundingClientRect(), w = tip.offsetWidth; let x = a.left + a.width / 2 - p.left - w / 2; x = Math.max(8, Math.min(x, p.width - w - 8)); tip.style.left = x + 'px'; tip.style.top = (a.top - p.top - tip.offsetHeight - 8) + 'px'; };
    const hide = () => { tip.hidden = true; };
    // delegated, so charts drawn later (the dashboard) get tips too
    document.addEventListener('mouseover', e => { const el = e.target.closest('[data-tip]'); if (el) show(el); });
    document.addEventListener('mouseout', e => { const el = e.target.closest('[data-tip]'); if (el && !el.contains(e.relatedTarget)) hide(); });
    document.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); if (el) show(el); });
    document.addEventListener('focusout', e => { if (e.target.closest('[data-tip]')) hide(); });
  }
})();
