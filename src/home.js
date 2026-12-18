// SolicitorData search suggestions (the homepage search and every sidebar and menu search box) from assets/firms.json and assets/pages.json, the example searches, and chart tooltips.
(() => {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c]));
  const norm = s => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  const SKIP = /^(ltd|limited|llp|plc|solicitors?|and|co|law|legal|lawyers|the)$/i;
  const mono = n => n.replace(/^The /i, '').split(/[\s&]+/).filter(w => /^[A-Za-z0-9]/.test(w) && !SKIP.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || n[0];
  const J = {}, json = u => J[u] || (J[u] = u ? fetch(u).then(r => r.json()).catch(() => null) : Promise.resolve(null));
  const ICON = {svc:'£', town:'◎', area:'⚖', page:'↗︎'};
  let uid = 0;

  // C: idx (firms.json), pgs (pages.json), root, ix, dir (results page), firm + end (static firm pages), dyn (other firms), compact (sidebar)
  const attach = (f, q, ul, C) => {
    const pre = 'sg' + (uid++) + '-';
    let sel = -1, items = [];
    const load = () => json(C.idx).then(d => d || []), loadP = () => json(C.pgs);
    const close = () => { ul.hidden = true; q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); sel = -1; };
    const go = v => { location.href = C.dir + (v ? '?q=' + encodeURIComponent(v) : ''); };
    const paint = () => { [...ul.querySelectorAll('[role=option]')].forEach((li, i) => li.setAttribute('aria-selected', i === sel)); if (sel >= 0) q.setAttribute('aria-activedescendant', pre + sel); else q.removeAttribute('aria-activedescendant'); };
    const url = (path, qs) => { const [a, b] = path.split('?'); return C.root + a + (a.endsWith('/') || !a ? C.ix : '') + (b ? '?' + b : '') + (qs ? (b ? '&' : '?') + qs : ''); };
    // pages: services, towns, practice areas, practice-in-town pages, pricing by town, research and tools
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
        p.svc.forEach(([h, path, kw]) => { if (all(norm(h + ' ' + kw))) hits.push([1, ICON.svc, h, 'Published fees: charts, filters and every firm', url(path)]); });
        p.areas.forEach(([, h, path, kw]) => { if (all(norm(h + ' ' + kw))) hits.push([2, ICON.area, h, 'Practice area', url(path)]); });
        p.pages.forEach(([h, sub, path, kw]) => { if (all(norm(h + ' ' + kw))) hits.push([4, ICON.page, h, sub, url(path)]); });
      }
      const seen = new Set();
      return hits.sort((a, z) => a[0] - z[0]).filter(h => !seen.has(h[4]) && seen.add(h[4])).slice(0, C.compact ? 3 : 4);
    };
    const run = async () => {
      const v = norm(q.value); if (v.length < 2) { close(); return; }
      const [d, p] = await Promise.all([load(), loadP()]); if (norm(q.value) !== v) return;
      const sc = r => { const b = norm(r[1]), n = norm(r[2]), t = norm(r[3]), pc = norm(r[10]); return b.startsWith(v) ? 0 : (' ' + b).includes(' ' + v) ? 1 : n.startsWith(v) ? 2 : pc.startsWith(v) ? 3 : t.startsWith(v) ? 4 : 9; };
      let fs = []; for (let i = 0; i < d.length && fs.length < 400; i++) { const s = sc(d[i]); if (s < 9) fs.push([s, i, d[i]]); }
      const pg = pageHits(v, p);
      const nf = C.compact ? (pg.length ? 4 : 6) : (pg.length ? 5 : 6);
      fs = fs.sort((a, z) => a[0] - z[0] || a[1] - z[1]).slice(0, nf).map(x => x[2]);
      const why = r => { const n = norm(r[2]), t = norm(r[3]), pc = norm(r[10]); return n.startsWith(v) ? 'Company number' : pc.startsWith(v) ? 'Postcode ' + esc(r[10]) : t.startsWith(v) && !norm(r[1]).includes(v) ? 'Based in ' + esc(r[3]) : esc(r[3] || ''); };
      const sub = r => C.compact ? esc([r[3], r[2]].filter(Boolean).join(' · ')) : esc(r[2]) + (r[9] === 'L' ? ' · LLP' : '');
      items = [...pg.map(h => ({u:h[4]})), ...fs.map(r => ({r}))];
      let k = 0;
      const pgHtml = pg.map(h => '<li id="' + pre + k + '" role="option" data-i="' + (k++) + '" class="pg"><span class="tok tpg" aria-hidden="true">' + h[1] + '</span><span class="sm"><b>' + esc(h[2]) + '</b><small>' + esc(h[3]) + '</small></span></li>').join('');
      const fHtml = fs.map(r => '<li id="' + pre + k + '" role="option" data-i="' + (k++) + '"><span class="tok' + (mono(r[1]).length > 3 ? ' m4' : '') + '">' + esc(mono(r[1])) + (r[12] ? '<img src="' + esc(r[12]) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onload="if(this.naturalWidth<24){this.remove()}else{this.parentNode.classList.add(\'hf\')}" onerror="this.remove()">' : '') + '</span><span class="sm"><b>' + esc(r[1]) + '</b><small>' + sub(r) + '</small></span>' + (C.compact ? '' : '<em>' + why(r) + '</em>') + '</li>').join('');
      const allTxt = C.compact ? (fs.length || pg.length ? 'See all results for' : 'Search everything for') : (fs.length ? 'See all firms matching' : 'No firm found. Search the directory for');
      ul.innerHTML = (pg.length ? '<li class="hgrp" role="presentation">Pages and data</li>' + pgHtml : '') + (fs.length ? (pg.length ? '<li class="hgrp" role="presentation">Law firms</li>' : '') + fHtml : '')
        + '<li id="' + pre + k + '" role="option" class="all" data-i="' + k + '">' + allTxt + ' <b>“' + esc(q.value.trim()) + '”</b> →</li>';
      sel = -1; paint(); ul.hidden = false; q.setAttribute('aria-expanded', 'true');
    };
    const pick = i => { const it = items[i]; if (it && it.u) { location.href = it.u; return; } const r = it && it.r; if (r && r[0]) location.href = C.firm + r[0] + C.end; else if (r && C.dyn) location.href = C.dyn + r[2]; else go(C.compact ? q.value.trim() : r ? r[1] : q.value.trim()); };
    q.addEventListener('focus', () => { load(); loadP(); if (q.value.trim().length > 1) run(); });
    q.addEventListener('input', run);
    q.addEventListener('keydown', e => { if (ul.hidden) return; const n = ul.querySelectorAll('[role=option]').length; if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % n; paint(); } else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + n) % n; paint(); } else if (e.key === 'Enter' && sel >= 0) { e.preventDefault(); pick(sel); } else if (e.key === 'Escape') { e.preventDefault(); close(); } });
    ul.addEventListener('mousedown', e => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); pick(+li.dataset.i); } });
    q.addEventListener('blur', () => setTimeout(close, 120));
    return run;
  };

  // homepage search
  const f = document.getElementById('hs'), q = document.getElementById('hq'), ul = document.getElementById('hsug');
  if (f && q && ul) {
    const run = attach(f, q, ul, f.dataset);
    document.querySelectorAll('.try button').forEach(b => b.addEventListener('click', () => { q.value = b.dataset.q; q.focus(); run(); }));
  }

  // sidebar and menu search boxes (not where the box already filters the page's own table)
  const live = document.getElementById('rows') || document.getElementById('xbody');
  document.querySelectorAll('form.gsearch').forEach(sf => {
    const si = sf.querySelector('input[name=q]'), a = sf.getAttribute('action') || '';
    if (!si || (live && si.id === 'tq') || !/search\/(index\.html)?$/.test(a)) return;
    const ix = /index\.html$/.test(a) ? 'index.html' : '', root = a.replace(/search\/(index\.html)?$/, ''), list = document.createElement('ul');
    list.className = 'hsug ssug'; list.hidden = true; list.id = 'ssug-' + (si.id || uid); list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'Search suggestions');
    si.setAttribute('role', 'combobox'); si.setAttribute('aria-autocomplete', 'list'); si.setAttribute('aria-expanded', 'false'); si.setAttribute('aria-controls', list.id);
    sf.appendChild(list);
    attach(sf, si, list, {idx:root + 'assets/firms.json', pgs:root + 'assets/pages.json', root, ix, dir:root + 'search/' + ix, firm:root + 'firms/', end:'/' + ix, dyn:ix ? root + 'firm/index.html?n=' : '', compact:1});
  });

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

// ---------- framed-grid effects: headline decode and the register character field ----------
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, CH = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789#/%*<>';
  // decode: each letter cycles through random characters, then settles, left to right. The headline keeps the exact
  // lines it has at rest: the line breaks are read from the plain text first and held with <br>, each word is held at its
  // final width, and nothing else may wrap while it plays (balanced wrapping isn't applied to the held words otherwise).
  const LOW = 'abcdeghknopqrsuvxyz', UP = 'ABCDEFGHJKLNPRSTUVXYZ0123456789#/%*<>'; // no m or w: too wide
  const rnd = c => { const set = c !== c.toUpperCase() ? LOW : UP; return set[Math.random() * set.length | 0]; };
  const decode = el => {
    const parts = [...el.querySelectorAll('span')].length ? [...el.querySelectorAll('span')] : [el];
    parts.forEach(p => {
      const txt = p.dataset.t || (p.dataset.t = p.textContent), n = txt.length, t0 = performance.now(), dur = 300 + n * 18;
      // where each line starts, and each word's width, from the text as it sits now
      p.textContent = txt;
      const tn = p.firstChild, words = [], re = /\S+/g; let m;
      while ((m = re.exec(txt))) {
        const r = document.createRange(); r.setStart(tn, m.index); r.setEnd(tn, m.index + m[0].length);
        const rs = r.getClientRects(), a = rs[0], z = rs[rs.length - 1] || a;
        words.push({w: m[0], at: m.index, top: a ? a.top : 0, width: a ? (rs.length > 1 ? r.getBoundingClientRect().width : a.width) : 0});
      }
      const h = p.getBoundingClientRect().height;
      p.style.whiteSpace = 'nowrap'; p.style.minHeight = h + 'px';
      p.textContent = '';
      words.forEach((x, i) => {
        if (i) { if (x.top > words[i - 1].top + 2) p.append(document.createElement('br')); else p.append(txt.slice(words[i - 1].at + words[i - 1].w.length, x.at)); }
        const b = document.createElement('span');
        b.style.cssText = `display:inline-block;white-space:pre;overflow-x:clip;width:${x.width}px`;
        b.setAttribute('aria-hidden', 'true'); b.textContent = x.w; p.append(b); x.b = b;
      });
      const step = now => {
        const k = Math.min(1, (now - t0) / dur), done = Math.floor(k * n);
        words.forEach(x => { x.b.textContent = [...x.w].map((c, j) => x.at + j < done ? c : rnd(c)).join(''); });
        if (k < 1) requestAnimationFrame(step); else { p.textContent = txt; p.style.whiteSpace = ''; p.style.minHeight = ''; }
      };
      requestAnimationFrame(step);
    });
  };
  if (!still) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); decode(e.target); } }), {threshold: .4});
    document.querySelectorAll('.dec, .dhd h1, .fxh h1').forEach(el => { if (!el.classList.contains('dec') && el.children.length) return; if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', el.textContent.trim()); io.observe(el); });
  }
  // character field: real company numbers and postcodes, densest at the bottom, a few cells changing at a time
  const cv = document.querySelector('.gly');
  if (!cv) return;
  const src = (cv.dataset.g || '').replace(/\s+/g, ' '), ctx = cv.getContext('2d');
  let W, H, cols, rows, cells, cw = 9, rh = 15, dpr = Math.min(2, devicePixelRatio || 1);
  const size = () => {
    const r = cv.getBoundingClientRect(); W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.font = '500 11px ui-monospace,Menlo,Consolas,monospace'; ctx.textBaseline = 'top';
    cols = Math.ceil(W / cw); rows = Math.ceil(H / rh); cells = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const d = y / rows, p = Math.max(0, (d - .45) / .55) ** 1.6;           // probability rises towards the bottom
      if (Math.random() < p * .55) cells.push({x, y, c: src[(y * cols + x) % src.length] || '0', a: .06 + Math.random() * .2 * (.4 + d), g: Math.random() < .04});
    }
    draw(true);
  };
  const draw = () => {
    ctx.clearRect(0, 0, W, H);
    for (const k of cells) { if (k.c === ' ') continue; ctx.fillStyle = k.g ? `rgba(52,227,160,${k.a + .15})` : `rgba(255,255,255,${k.a})`; ctx.fillText(k.c, k.x * cw, k.y * rh); }
  };
  let last = 0, vis = true;
  new IntersectionObserver(es => vis = es[0].isIntersecting).observe(cv);
  const tick = now => {
    if (vis && now - last > 90) {
      last = now;
      for (let i = 0; i < Math.max(4, cells.length / 60); i++) { const k = cells[Math.random() * cells.length | 0]; if (k) { k.c = Math.random() < .5 ? src[Math.random() * src.length | 0] : CH[Math.random() * CH.length | 0]; k.a = .06 + Math.random() * .28; } }
      draw();
    }
    requestAnimationFrame(tick);
  };
  size(); addEventListener('resize', () => { clearTimeout(size.t); size.t = setTimeout(size, 150); });
  if (!still) requestAnimationFrame(tick);
})();
