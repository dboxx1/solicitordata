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
    const paint = () => { [...ul.querySelectorAll('[role=option]')].forEach((li, i) => li.setAttribute('aria-selected', i === sel)); if (sel >= 0) q.setAttribute('aria-activedescendant', 'hs-' + sel); else q.removeAttribute('aria-activedescendant'); };
    // pages: services, towns, practice areas, practice-in-town pages, pricing by town, research and tools
    let P = null;
    const loadP = () => P || (P = f.dataset.pgs ? fetch(f.dataset.pgs).then(r => r.json()).catch(() => null) : Promise.resolve(null));
    const url = (path, qs) => { const [a, b] = path.split('?'); return f.dataset.root + a + (a.endsWith('/') || !a ? f.dataset.ix : '') + (b ? '?' + b : '') + (qs ? (b ? '&' : '?') + qs : ''); };
    const ICON = {svc:'£', town:'◎', area:'⚖', page:'↗'};
    const pageHits = (v, p) => {
      if (!p) return [];
      const toks = v.split(' ').filter(Boolean), has = (txt, t) => (' ' + txt).includes(' ' + t);
      const all = txt => toks.every(t => has(txt, t)), hits = [];
      // a town named in the query ("conveyancing leeds", "solicitors in bristol")
      const town = p.towns.map((t, i) => [norm(t[0]), i]).filter(([n]) => n.length >= 3 && (' ' + v + ' ').includes(' ' + n + ' ')).sort((a, z) => z[0].length - a[0].length)[0];
      const rest = town ? toks.filter(t => !town[0].split(' ').includes(t) && !['in', 'near', 'solicitors', 'solicitor', 'lawyers', 'law', 'firms'].includes(t)) : toks;
      const restAll = txt => rest.length && rest.every(t => has(txt, t) || rest.length > 1 && txt.includes(t));
      if (town) {
        const [tn, tp] = p.towns[town[1]];
        p.svc.forEach(([h, path, kw]) => { if (restAll(norm(h + ' ' + kw))) hits.push([0, ICON.svc, h + ' in ' + tn, 'Published fees, filtered to ' + tn, url(path, 'town=' + encodeURIComponent(tn))]); });
        p.prac.forEach(([a, t, path]) => { if (t === town[1] && restAll(norm(p.areas[a][1] + ' ' + p.areas[a][3]))) hits.push([0, ICON.area, p.areas[a][1] + ' in ' + tn, 'Practice area in this town', url(path)]); });
        hits.push([rest.length ? 2 : 1, ICON.town, 'Solicitors in ' + tn, p.towns[town[1]][2].toLocaleString('en-GB') + ' law firms', url(tp)]);
      } else {
        p.towns.forEach(([t, path, n]) => { const tn = norm(t); if (tn.startsWith(v)) hits.push([tn === v ? 1 : 3, ICON.town, 'Solicitors in ' + t, n.toLocaleString('en-GB') + ' law firms', url(path)]); });
      }
      if (!town) {
        p.svc.forEach(([h, path, kw]) => { if (all(norm(h + ' ' + kw))) hits.push([1, ICON.svc, h, 'Published fees: charts, filters and every firm', url(path)]); });
        p.areas.forEach(([, h, path, kw]) => { if (all(norm(h + ' ' + kw))) hits.push([2, ICON.area, h, 'Practice area', url(path)]); });
        p.pages.forEach(([h, sub, path, kw]) => { if (all(norm(h + ' ' + kw))) hits.push([4, ICON.page, h, sub, url(path)]); });
      }
      const seen = new Set();
      return hits.sort((a, z) => a[0] - z[0]).filter(h => !seen.has(h[4]) && seen.add(h[4])).slice(0, 4);
    };
    const run = async () => {
      const v = norm(q.value); if (v.length < 2) { close(); return; }
      const [d, p] = await Promise.all([load(), loadP()]); if (norm(q.value) !== v) return;
      const sc = r => { const b = norm(r[1]), n = norm(r[2]), t = norm(r[3]), pc = norm(r[10]); return b.startsWith(v) ? 0 : (' ' + b).includes(' ' + v) ? 1 : n.startsWith(v) ? 2 : pc.startsWith(v) ? 3 : t.startsWith(v) ? 4 : 9; };
      let fs = []; for (let i = 0; i < d.length && fs.length < 400; i++) { const s = sc(d[i]); if (s < 9) fs.push([s, i, d[i]]); }
      const pg = pageHits(v, p);
      fs = fs.sort((a, z) => a[0] - z[0] || a[1] - z[1]).slice(0, pg.length ? 5 : 6).map(x => x[2]);
      const why = r => { const n = norm(r[2]), t = norm(r[3]), pc = norm(r[10]); return n.startsWith(v) ? 'Company number' : pc.startsWith(v) ? 'Postcode ' + esc(r[10]) : t.startsWith(v) && !norm(r[1]).includes(v) ? 'Based in ' + esc(r[3]) : esc(r[3] || ''); };
      items = [...pg.map(h => ({u:h[4]})), ...fs.map(r => ({r}))];
      let k = 0;
      const pgHtml = pg.map(h => '<li id="hs-' + k + '" role="option" data-i="' + (k++) + '" class="pg"><span class="tok tpg" aria-hidden="true">' + h[1] + '</span><span class="sm"><b>' + esc(h[2]) + '</b><small>' + esc(h[3]) + '</small></span></li>').join('');
      const fHtml = fs.map(r => '<li id="hs-' + k + '" role="option" data-i="' + (k++) + '"><span class="tok">' + esc(mono(r[1])) + (r[12] ? '<img src="' + esc(r[12]) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onload="if(this.naturalWidth<24){this.remove()}else{this.parentNode.classList.add(\'hf\')}" onerror="this.remove()">' : '') + '</span><span class="sm"><b>' + esc(r[1]) + '</b><small>' + esc(r[2]) + (r[9] === 'L' ? ' · LLP' : '') + '</small></span><em>' + why(r) + '</em></li>').join('');
      ul.innerHTML = (pg.length ? '<li class="hgrp" role="presentation">Pages and data</li>' + pgHtml : '') + (fs.length ? (pg.length ? '<li class="hgrp" role="presentation">Law firms</li>' : '') + fHtml : '')
        + '<li id="hs-' + k + '" role="option" class="all" data-i="' + k + '">' + (fs.length ? 'See all firms matching' : 'No firm found. Search the directory for') + ' <b>“' + esc(q.value.trim()) + '”</b> →</li>';
      sel = -1; paint(); ul.hidden = false; q.setAttribute('aria-expanded', 'true');
    };
    const pick = i => { const it = items[i]; if (it && it.u) { location.href = it.u; return; } const r = it && it.r; if (r && r[0]) location.href = f.dataset.firm + r[0] + f.dataset.end; else if (r && f.dataset.dyn) location.href = f.dataset.dyn + r[2]; else go(r ? r[1] : q.value.trim()); };
    q.addEventListener('focus', () => { load(); loadP(); }); q.addEventListener('input', run);
    q.addEventListener('keydown', e => { if (ul.hidden) return; const n = ul.querySelectorAll('[role=option]').length; if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % n; paint(); } else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + n) % n; paint(); } else if (e.key === 'Enter' && sel >= 0) { e.preventDefault(); pick(sel); } else if (e.key === 'Escape') close(); });
    ul.addEventListener('mousedown', e => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); pick(+li.dataset.i); } });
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
