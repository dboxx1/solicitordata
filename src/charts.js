// Interactive market dashboard: fetches assets/series.json and draws trend, comparison and make-up charts.
// Everything is drawn as SVG here, in the site's own colours, with a table view and CSV for each chart.
(() => {
  const C = window.CHARTS || {}, $ = id => document.getElementById(id);
  const root = $('cx'); if (!root) return;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c]));
  const nf = new Intl.NumberFormat('en-GB'), nf1 = new Intl.NumberFormat('en-GB', {maximumFractionDigits:1});
  const SLOTS = 8, MAXK = 5;
  let D = null, st = {m:'inc', k:['UK'], range:'10y', per:'y', mode:'v', type:'line', fc:true, dim:'type', rg:'UK'};
  const colorOf = {}; // key -> slot; a key keeps its colour while it stays selected
  const slotFor = k => { if (colorOf[k] != null) return colorOf[k]; const used = new Set(st.k.filter(x => x !== k).map(x => colorOf[x])); for (let i = 0; i < SLOTS; i++) if (!used.has(i)) return colorOf[k] = i; return colorOf[k] = 0; };
  const col = k => `var(--c${slotFor(k) + 1})`;
  const DASH = ['', '7 4', '2 3', '10 3 2 3', '1 3', '5 2', '12 4', '3 6'];
  const dash = k => DASH[slotFor(k)] ? ` stroke-dasharray="${DASH[slotFor(k)]}"` : '';
  const swatch = k => `<svg class="cxsw" viewBox="0 0 22 8" aria-hidden="true"><path d="M1,4H21" stroke="${col(k)}" stroke-width="2.5"${dash(k)}/></svg>`;

  // ---------- state in the address, so a view can be shared ----------
  const readHash = () => { const h = new URLSearchParams(location.hash.slice(1)); for (const [k, v] of h) { if (k === 'k') st.k = v.split('|').filter(Boolean).slice(0, MAXK); else if (k === 'fc') st.fc = v === '1'; else if (k in st) st[k] = v; } };
  const writeHash = () => { const h = new URLSearchParams({m:st.m, k:st.k.join('|'), range:st.range, per:st.per, mode:st.mode, type:st.type, fc:st.fc ? '1' : '0', dim:st.dim, rg:st.rg}); history.replaceState(null, '', '#' + h); };

  // ---------- data ----------
  const ser = () => D.series.find(s => s.id === st.m) || D.series[0];
  const monthsFrom = (from, n) => { const [y, m] = from.split('-').map(Number); return Array.from({length:n}, (_, i) => { const d = new Date(Date.UTC(y, m - 1 + i, 1)); return d.toISOString().slice(0, 7); }); };
  const label = (k) => k === 'UK' ? 'United Kingdom' : k.startsWith('a:') ? (D.areas[k.slice(2)] || k.slice(2)) : k;
  const perKey = ym => st.per === 'm' ? ym : st.per === 'q' ? ym.slice(0, 4) + '-Q' + (Math.floor((+ym.slice(5) - 1) / 3) + 1) : ym.slice(0, 4);
  const perLabel = p => { if (st.per === 'y') return p; if (st.per === 'q') return p.slice(5) + ' ' + p.slice(0, 4); return new Date(p + '-15T12:00:00Z').toLocaleDateString('en-GB', {month:'short', year:'numeric', timeZone:'UTC'}); };
  const curM = () => D.months[1];
  // periods for the chosen range; the current period is partial unless the month is complete
  function build() {
    const S = ser(), ms = monthsFrom(S.from, (S.by.UK || Object.values(S.by)[0]).length);
    const yrs = {'1y':1, '3y':3, '5y':5, '10y':10, all:99}[st.range] || 10, [cy, cm] = curM().split('-').map(Number);
    const start = new Date(Date.UTC(cy - yrs, cm, 1)).toISOString().slice(0, 7);
    const keys = st.k.filter(k => S.by[k]);
    const groups = new Map();
    ms.forEach((m, i) => { if (m < start) return; const p = perKey(m); if (!groups.has(p)) groups.set(p, []); groups.get(p).push(i); });
    const periods = [...groups.keys()];
    const lastIdx = ms.length - 1;
    const agg = (arr, idx) => { const v = idx.map(i => arr[i]).filter(x => x != null); if (!v.length) return null; if (S.agg === 'sum') return v.reduce((a, b) => a + b, 0); if (S.agg === 'mean') return v.reduce((a, b) => a + b, 0) / v.length; return v[v.length - 1]; };
    const lines = keys.map(k => {
      let vals = periods.map(p => agg(S.by[k], groups.get(p)));
      if (st.mode === 'pc' && D.pop && S.unit !== '£') { const pop = k === 'UK' ? Object.values(D.pop).reduce((a, b) => a + b, 0) : D.pop[k]; vals = pop ? vals.map(v => v == null ? null : v / pop * 100) : vals.map(() => null); }
      if (st.mode === 'idx') { const b = vals.find(v => v != null && v !== 0); vals = vals.map(v => v == null || !b ? null : v / b * 100); }
      return {k, vals};
    });
    // drop periods at the end that no series has figures for yet (official statistics lag by a few months)
    while (periods.length > 1 && lines.every(l => l.vals[periods.length - 1] == null)) { periods.pop(); lines.forEach(l => l.vals.pop()); }
    // a sum over a period that isn't over yet reads low: flag it
    const lastP = periods[periods.length - 1], lastMonths = groups.get(lastP) || [];
    const partial = S.agg === 'sum' && (lastMonths.includes(lastIdx) && ms[lastIdx] === curM() || (st.per !== 'm' && lastMonths.length < (st.per === 'q' ? 3 : 12)));
    return {S, periods, lines, partial};
  }
  // straight-line trend over the recent complete periods, projected forward
  function forecast(vals, partial) {
    const n0 = vals.length - (partial ? 1 : 0), N = Math.min(n0, st.per === 'm' ? 36 : st.per === 'q' ? 12 : 8), xs = [], ys = [];
    for (let i = n0 - N; i < n0; i++) if (vals[i] != null) { xs.push(i); ys.push(vals[i]); }
    if (xs.length < 4) return null;
    const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
    let sxy = 0, sxx = 0; xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; });
    const b = sxx ? sxy / sxx : 0, a = my - b * mx, res = ys.map((y, i) => y - (a + b * xs[i])), sd = Math.sqrt(res.reduce((s, r) => s + r * r, 0) / Math.max(1, xs.length - 2));
    const H = st.per === 'm' ? 12 : st.per === 'q' ? 4 : 3, from = n0 - 1;
    return {from, pts:Array.from({length:H + 1}, (_, j) => { const x = from + j, y = a + b * x; return [x, Math.max(0, y), Math.max(0, y - 1.96 * sd), y + 1.96 * sd]; }), slope:b};
  }
  const nextLabels = (periods, H) => { const out = [], last = periods[periods.length - 1]; for (let j = 1; j <= H; j++) { if (st.per === 'y') out.push(String(+last + j)); else if (st.per === 'q') { let y = +last.slice(0, 4), q = +last.slice(6) + j; y += Math.floor((q - 1) / 4); q = ((q - 1) % 4) + 1; out.push(`${y}-Q${q}`); } else { const [y, m] = last.split('-').map(Number); out.push(new Date(Date.UTC(y, m - 1 + j, 1)).toISOString().slice(0, 7)); } } return out; };

  // ---------- formatting ----------
  const unitOf = S => st.mode === 'idx' ? 'index' : st.mode === 'pc' && S.unit !== '£' ? `per 100,000 people` : S.unit;
  const fmt = (v, S, short) => { if (v == null || !isFinite(v)) return '—'; if (st.mode === 'idx') return nf1.format(v); if (S.unit === '£') return '£' + (short && v >= 1e3 ? Math.round(v / 1e3) + 'k' : nf.format(Math.round(v))); if (st.mode === 'pc') return nf1.format(v); if (short && Math.abs(v) >= 1e4) return nf1.format(v / 1e3) + 'k'; return nf.format(Math.round(v)); };
  const pct = (a, b) => a == null || !b ? null : (a / b - 1) * 100;
  const sign = p => p == null ? '—' : (p >= 0 ? '+' : '−') + nf1.format(Math.abs(p)) + '%';
  const nice = max => { if (max <= 0) return [1, 0.25]; const e = Math.pow(10, Math.floor(Math.log10(max))), f = max / e, s = f <= 1 ? 0.2 : f <= 2 ? 0.5 : f <= 5 ? 1 : 2; const step = s * e; return [Math.ceil(max / step) * step, step]; };

  // ---------- the trend chart ----------
  const tip = $('cxtip');
  const LAVA = id => `<defs><linearGradient id="${id}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#E08A4A"/><stop offset=".32" stop-color="#E7C35A"/><stop offset=".62" stop-color="#B9D48A"/><stop offset="1" stop-color="#9FD6C9"/></linearGradient></defs>`;
  function drawTrend() {
    const B = build(), {S, periods, lines, partial} = B, box = $('cxtrend'), W = Math.max(300, box.clientWidth), H = W < 560 ? 260 : 340;
    const padL = W < 560 ? 44 : 60, padR = lines.length && st.type === 'line' && lines.length <= 4 && W >= 560 ? 130 : 16, padT = 16, padB = 34, iw = W - padL - padR, ih = H - padT - padB;
    const fcs = st.fc ? lines.map(l => forecast(l.vals, partial)) : [];
    const Hn = fcs.some(Boolean) ? (st.per === 'm' ? 12 : st.per === 'q' ? 4 : 3) : 0, ext = nextLabels(periods, Hn), all = [...periods, ...ext], n = all.length;
    let max = 0; lines.forEach(l => l.vals.forEach(v => { if (v != null) max = Math.max(max, v); })); fcs.forEach(f => f && f.pts.forEach(p => { max = Math.max(max, lines.length <= 2 ? p[3] : p[1]); }));
    const [ymax, step] = nice(max * 1.05), x = i => padL + (st.type === 'bar' ? (i + 0.5) * iw / n : n === 1 ? iw / 2 : i * iw / (n - 1)), y = v => padT + ih - v / ymax * ih;
    let g = '';
    for (let v = 0; v <= ymax + step / 2; v += step) g += `<line class="cxg" x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}"/><text class="cxa" x="${padL - 8}" y="${y(v) + 4}" text-anchor="end">${esc(fmt(v, S, true))}</text>`;
    const every = Math.max(1, Math.ceil(n / Math.floor(iw / (st.per === 'm' ? 74 : 54))));
    all.forEach((p, i) => { if (i % every === 0 || i === n - 1 && i % every > every / 2) g += `<text class="cxa" x="${x(i)}" y="${H - 10}" text-anchor="middle">${esc(perLabel(p))}</text>`; });
    if (ext.length) g += `<rect class="cxfz" x="${x(periods.length - 1)}" y="${padT}" width="${W - padR - x(periods.length - 1)}" height="${ih}"/><text class="cxa cxfl" x="${x(periods.length - 1) + 6}" y="${padT + 12}">Projection</text>`;
    let marks = '', ends = []; const lastC = (() => { const v = lines[0] ? lines[0].vals : []; for (let i = v.length - 1 - (partial ? 1 : 0); i >= 0; i--) if (v[i] != null) return i; return -1; })();
    if (st.type === 'bar') {
      const slot = iw / n / Math.max(1, lines.length), gap = slot > 6 ? 2 : 0, bw = Math.max(0.5, slot - gap - (lines.length > 1 && slot > 6 ? 0 : 0));
      lines.forEach((l, j) => l.vals.forEach((v, i) => { if (v == null) return; const x0 = x(i) - (lines.length * slot) / 2 + j * slot + gap / 2, h = Math.max(0, y(0) - y(v)); const hot = j === 0 && i === lastC; marks += `<rect class="cxbar${partial && i === periods.length - 1 ? ' cxpart' : ''}${hot ? ' cxhot' : ''}" x="${x0}" y="${y(v)}" width="${bw}" height="${h}" rx="${Math.min(4, bw / 2)}" fill="${hot ? 'url(#cxlava)' : col(l.k)}"/>`; }));
    } else {
      lines.forEach(l => { let d = '', pen = false; l.vals.forEach((v, i) => { if (v == null || (partial && i === periods.length - 1)) { pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1); pen = true; }); marks += `<path class="cxln" d="${d}" stroke="${col(l.k)}"${dash(l.k)}/>`;
        const li = l.vals.length - 1; if (partial && l.vals[li] != null && l.vals[li - 1] != null) marks += `<path class="cxln cxpart" d="M${x(li - 1)},${y(l.vals[li - 1])}L${x(li)},${y(l.vals[li])}" stroke="${col(l.k)}"/><circle class="cxpt" cx="${x(li)}" cy="${y(l.vals[li])}" r="4" stroke="${col(l.k)}"/>`;
        const lv = [...l.vals].reverse().find(v => v != null); if (lv != null) ends.push([l.k, y(lv)]); });
    }
    if (st.type !== 'bar' && lastC >= 0) marks += `<circle class="cxhotpt" cx="${x(lastC)}" cy="${y(lines[0].vals[lastC])}" r="6" fill="url(#cxlava)"/>`;
    fcs.forEach((f, j) => { if (!f) return; const k = lines[j].k; if (lines.length <= 2) marks += `<path class="cxband" fill="${col(k)}" d="M${f.pts.map(p => x(p[0]) + ',' + y(p[3])).join('L')}L${[...f.pts].reverse().map(p => x(p[0]) + ',' + y(p[2])).join('L')}Z"/>`; marks += `<path class="cxln cxfc" stroke="${col(k)}" d="M${f.pts.map(p => x(p[0]) + ',' + y(p[1])).join('L')}"/>`; });
    // direct labels at the line ends, nudged apart
    let lab = ''; if (padR > 16) { ends.sort((a, b) => a[1] - b[1]); for (let i = 1; i < ends.length; i++) if (ends[i][1] - ends[i - 1][1] < 15) ends[i][1] = ends[i - 1][1] + 15; ends.forEach(([k, yy]) => { lab += `<path d="M${W - padR + 6},${yy}h14" stroke="${col(k)}" stroke-width="2.5"${dash(k)}/><text class="cxend" x="${W - padR + 26}" y="${yy + 4}">${esc(label(k).length > 16 ? label(k).slice(0, 15) + '…' : label(k))}</text>`; }); }
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(S.label)}: ${esc(lines.map(l => label(l.k)).join(', '))}">${LAVA('cxlava')}${g}<line class="cxax" x1="${padL}" x2="${W - padR}" y1="${y(0)}" y2="${y(0)}"/>${marks}${lab}<line class="cxx" id="cxx" x1="0" x2="0" y1="${padT}" y2="${padT + ih}" visibility="hidden"/><rect x="${padL}" y="${padT}" width="${iw}" height="${ih}" fill="transparent" id="cxhit"/></svg>`;
    // hover: one tooltip with every series at that period
    const hit = $('cxhit'), xl = $('cxx');
    const show = ev => { const r = box.querySelector('svg').getBoundingClientRect(), px = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left; let i = st.type === 'bar' ? Math.floor((px - padL) / (iw / n)) : Math.round((px - padL) / (iw / Math.max(1, n - 1))); i = Math.max(0, Math.min(n - 1, i)); xl.setAttribute('x1', x(i)); xl.setAttribute('x2', x(i)); xl.setAttribute('visibility', 'visible');
      const isF = i >= periods.length, rows = lines.map((l, j) => { const v = isF ? (fcs[j] ? (fcs[j].pts.find(p => p[0] === i) || [])[1] : null) : l.vals[i]; return `<div><i style="background:${col(l.k)}"></i>${esc(label(l.k))}<b>${esc(fmt(v, S))}</b></div>`; }).join('');
      tip.innerHTML = `<p>${esc(perLabel(all[i]))}${isF ? ' (projection)' : partial && i === periods.length - 1 ? ' (so far)' : ''}</p>${rows}`; tip.hidden = false; const tw = tip.offsetWidth, bx = box.getBoundingClientRect(); tip.style.left = Math.min(bx.width - tw - 4, Math.max(4, x(i) + 12)) + 'px'; tip.style.top = '8px'; };
    hit.addEventListener('mousemove', show); hit.addEventListener('touchstart', show, {passive:true}); hit.addEventListener('touchmove', show, {passive:true});
    hit.addEventListener('mouseleave', () => { tip.hidden = true; xl.setAttribute('visibility', 'hidden'); });
    // legend (direct labels cover narrow layouts' absence)
    $('cxleg').innerHTML = lines.length > 1 || padR <= 16 ? lines.map(l => `<span>${swatch(l.k)}${esc(label(l.k))}</span>`).join('') + (st.fc && Hn ? '<span class="cxlf"><i></i>Projection (lighter)</span>' : '') : (st.fc && Hn ? '<span class="cxlf"><i></i>Projection (lighter)</span>' : '');
    // headline numbers for the first series
    const l0 = lines[0], f0 = fcs[0];
    if (l0) {
      const v = l0.vals, li = v.length - 1 - (partial ? 1 : 0), cur = v[li], prev = v[li - 1], yago = v[li - (st.per === 'm' ? 12 : st.per === 'q' ? 4 : 1)];
      const firstI = v.findIndex(x => x != null), yrsSpan = (li - firstI) / (st.per === 'm' ? 12 : st.per === 'q' ? 4 : 1), cagr = yrsSpan >= 1 && v[firstI] > 0 && cur > 0 ? (Math.pow(cur / v[firstI], 1 / yrsSpan) - 1) * 100 : null;
      const proj = f0 && f0.pts[f0.pts.length - 1];
      $('cxkpi').innerHTML = [
        [`${label(l0.k)}, ${perLabel(periods[li] || '')}`, fmt(cur, S), unitOf(S)],
        st.per === 'y' ? (() => { let bi = -1; v.forEach((x, i) => { if (i <= li && x != null && (bi < 0 || x > v[bi])) bi = i; }); return ['Highest in range', bi < 0 ? '\u2014' : fmt(v[bi], S), bi < 0 ? '' : perLabel(periods[bi])]; })() : ['On the period before', sign(pct(cur, prev)), prev != null ? 'from ' + fmt(prev, S) : ''],
        ['On a year earlier', sign(pct(cur, yago)), yago != null ? 'from ' + fmt(yago, S) : ''],
        ['Yearly growth over range', cagr == null ? '—' : sign(cagr), 'compound'],
        [`Trend for ${proj ? perLabel(all[proj[0]]) : 'next period'}`, proj ? fmt(proj[1], S) : '—', proj ? `range ${fmt(proj[2], S, true)} to ${fmt(proj[3], S, true)}` : st.fc ? 'not enough history' : 'projection off'],
      ].map(([a, b, c]) => `<div class="cxk"><span>${esc(a)}</span><b>${esc(b)}</b><small>${esc(c)}</small></div>`).join('');
    } else $('cxkpi').innerHTML = '<p class="mute">Pick something to compare.</p>';
    $('cxnote').innerHTML = `${esc(S.note)} Source: ${esc(S.src)}${S.nat ? ` (${esc(S.nat)})` : ''}.${partial ? ' The last period isn’t over yet, so it’s shown dashed.' : ''}${st.fc && Hn ? ' The projection extends the straight-line trend of recent complete periods with a 95% range: a guide to direction, not a prediction.' : ''}`;
    // table view and CSV
    const head = ['Period', ...lines.map(l => label(l.k))], body = periods.map((p, i) => [perLabel(p), ...lines.map(l => l.vals[i] == null ? '' : st.mode === 'v' && S.unit !== '£' ? Math.round(l.vals[i]) : Math.round(l.vals[i] * 10) / 10)]);
    if (Hn) ext.forEach((p, j) => body.push([perLabel(p) + ' (projection)', ...lines.map((l, k) => { const f = fcs[k]; const pt = f && f.pts.find(q => q[0] === periods.length + j); return pt ? Math.round(pt[1] * 10) / 10 : ''; })]));
    $('cxtbl').innerHTML = `<table class="tbl lawt" data-nocols><thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${r.map((c, i) => i ? `<td>${esc(typeof c === 'number' ? nf1.format(c) : c)}</td>` : `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const csv = [head, ...body].map(r => r.map(c => /[",]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c).join(',')).join('\n');
    const a = $('cxcsv'); a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv); a.download = `${S.id}-${st.per}-${st.range}.csv`;
    $('cxtitle').textContent = `${S.label}${st.mode === 'pc' && S.unit !== '£' ? ', per 100,000 people' : st.mode === 'idx' ? ' (first period = 100)' : ''}`;
  }

  // ---------- regions compared ----------
  function drawRegions() {
    const S = ser(), box = $('cxreg'), keys = D.keys.filter(k => k !== 'UK' && S.by[k]);
    if (!keys.length) { box.innerHTML = `<p class="mute">${esc(S.label)} is only published for ${esc(S.nat || 'the UK as a whole')}.</p>`; $('cxregh').textContent = 'Regions compared'; return; }
    const ms = monthsFrom(S.from, S.by[keys[0]].length), cut = ms.length - 12 - (S.agg === 'sum' && ms[ms.length - 1] === curM() ? 1 : 0);
    const val = k => { const a = S.by[k].slice(Math.max(0, cut), cut + 12).filter(v => v != null); if (!a.length) return null; let v = S.agg === 'sum' ? a.reduce((x, y) => x + y, 0) : S.agg === 'mean' ? a.reduce((x, y) => x + y, 0) / a.length : a[a.length - 1]; if (st.mode === 'pc' && S.unit !== '£' && D.pop[k]) v = v / D.pop[k] * 100; return v; };
    const rows = keys.map(k => [k, val(k)]).filter(r => r[1] != null).sort((a, b) => b[1] - a[1]), max = Math.max(...rows.map(r => r[1]), 1);
    $('cxregh').textContent = `Regions compared: ${S.agg === 'sum' ? 'last 12 complete months' : 'latest 12 months'}${st.mode === 'pc' && S.unit !== '£' ? ', per 100,000 people' : ''}`;
    box.innerHTML = rows.map(([k, v], ri) => `<button type="button" class="cxr${st.k.includes(k) ? ' on' : ''}" data-k="${esc(k)}" aria-pressed="${st.k.includes(k)}"><span class="cxrn">${esc(k)}</span><span class="cxrb"><i style="width:${(v / max * 100).toFixed(1)}%;${st.k.includes(k) ? `background:${col(k)}` : ri === 0 ? 'background:var(--brand-grad)' : ''}"></i></span><b>${esc(fmt(v, S))}</b></button>`).join('');
  }

  // ---------- make-up (donut) ----------
  function drawPie() {
    const k = D.comp[st.rg] ? st.rg : 'UK', parts = (D.comp[k] || {})[st.dim] || [], tot = parts.reduce((a, p) => a + p[1], 0), box = $('cxpie');
    const R = 92, r0 = 58, cx = 110, cy = 110; let a0 = -Math.PI / 2, svg = '';
    const grey = l => /^(Not filed|Unknown|None recorded)$/.test(l);
    const hot1 = parts.reduce((b, p, i) => !grey(p[0]) && (b < 0 || p[1] > parts[b][1]) ? i : b, -1);
    parts.forEach(([l, n], i) => { const a1 = a0 + n / tot * Math.PI * 2, big = a1 - a0 > Math.PI ? 1 : 0, gap = parts.length > 1 ? 0.012 : 0;
      const p = (a, rr) => [cx + rr * Math.cos(a), cy + rr * Math.sin(a)], s0 = a0 + gap, s1 = a1 - gap;
      const [x1, y1] = p(s0, R), [x2, y2] = p(s1, R), [x3, y3] = p(s1, r0), [x4, y4] = p(s0, r0);
      svg += parts.length === 1 ? `<circle cx="${cx}" cy="${cy}" r="${(R + r0) / 2}" fill="none" stroke="var(--c1)" stroke-width="${R - r0}"/>` : `<path class="cxsl" data-i="${i}" d="M${x1},${y1}A${R},${R} 0 ${big} 1 ${x2},${y2}L${x3},${y3}A${r0},${r0} 0 ${big} 0 ${x4},${y4}Z" fill="${grey(l) ? 'var(--cg)' : i === hot1 ? 'url(#cxlavap)' : `var(--c${(i % SLOTS) + 1})`}"/>`; a0 = a1; });
    box.innerHTML = `<svg viewBox="0 0 220 220" width="220" height="220" role="img" aria-label="${esc(D.dims[st.dim])}, ${esc(label(k))}">${LAVA('cxlavap')}${svg}<text x="${cx}" y="${cy - 2}" text-anchor="middle" class="cxpn">${nf.format(tot)}</text><text x="${cx}" y="${cy + 16}" text-anchor="middle" class="cxa">law firms</text></svg><ul class="cxpl">${parts.map(([l, n], i) => `<li data-i="${i}"><i style="background:${grey(l) ? 'var(--cg)' : i === hot1 ? 'var(--brand-grad)' : `var(--c${(i % SLOTS) + 1})`}"></i><span>${esc(l)}</span><b>${nf1.format(n / tot * 100)}%</b><small>${nf.format(n)}</small></li>`).join('')}</ul>`;
    const hi = i => { box.querySelectorAll('.cxsl').forEach(s => s.classList.toggle('dim', i != null && s.dataset.i !== String(i))); box.querySelectorAll('.cxpl li').forEach(s => s.classList.toggle('on', s.dataset.i === String(i))); };
    box.querySelectorAll('[data-i]').forEach(el => { el.addEventListener('mouseenter', () => hi(el.dataset.i)); el.addEventListener('mouseleave', () => hi(null)); });
  }

  // ---------- controls ----------
  function controls() {
    const S = ser(), opts = Object.keys(S.by);
    $('cxm').value = st.m;
    const regs = D.keys.filter(k => opts.includes(k)), extra = opts.filter(k => !D.keys.includes(k));
    const chip = k => `<button type="button" class="cxc${st.k.includes(k) ? ' on' : ''}" data-k="${esc(k)}" aria-pressed="${st.k.includes(k)}"${st.k.includes(k) ? ` style="--cc:${col(k)}"` : ''}>${st.k.includes(k) ? swatch(k) : ''}${esc(k === 'UK' ? 'UK' : label(k))}</button>`;
    const on = [...regs, ...extra].filter(k => st.k.includes(k)), offR = regs.filter(k => !st.k.includes(k)), offX = extra.filter(k => !st.k.includes(k));
    $('cxk').innerHTML = `<div class="cxkg">${on.map(chip).join('')}</div>${offR.length || offX.length ? `<select class="cxadd" id="cxadd" aria-label="Add to the chart"><option value="">+ Add to compare\u2026</option>${offR.length ? `<optgroup label="Regions">${offR.map(k => `<option value="${esc(k)}">${esc(label(k))}</option>`).join('')}</optgroup>` : ''}${offX.length ? `<optgroup label="${S.id === 'inc' ? 'Type and practice area' : 'Type'}">${offX.map(k => `<option value="${esc(k)}">${esc(label(k))}</option>`).join('')}</optgroup>` : ''}</select>` : ''}<p class="cxhint">${st.k.length > 1 ? 'Tap one to remove it. ' : ''}Compare up to ${MAXK}.</p>`;
    const ad = $('cxadd'); if (ad) ad.addEventListener('change', () => ad.value && toggleKey(ad.value));
    document.querySelectorAll('[data-set]').forEach(b => { const [k, v] = b.dataset.set.split(':'); b.setAttribute('aria-pressed', String(st[k] === v || (k === 'fc' && String(st.fc) === v))); b.classList.toggle('on', st[k] === v || (k === 'fc' && String(st.fc) === v)); });
    const pcOk = S.unit !== '£' && opts.some(k => D.pop[k] || k === 'UK');
    if (!pcOk && st.mode === 'pc') st.mode = 'v';
    const pco = document.querySelector('[data-sel="mode"] option[value="pc"]'); if (pco) pco.disabled = !pcOk;
    document.querySelectorAll('[data-sel]').forEach(x => { x.value = st[x.dataset.sel]; });
    $('cxrg').innerHTML = D.keys.map(k => `<option value="${esc(k)}"${k === st.rg ? ' selected' : ''}>${esc(label(k))}</option>`).join('');
    $('cxdim').value = st.dim;
  }
  function render() { const S = ser(); st.k = st.k.filter(k => S.by[k]); if (!st.k.length) st.k = [S.by.UK ? 'UK' : Object.keys(S.by)[0]]; Object.keys(colorOf).forEach(k => { if (!st.k.includes(k)) delete colorOf[k]; }); st.k.forEach(slotFor); controls(); drawTrend(); drawRegions(); drawPie(); writeHash(); }
  const toggleKey = k => { if (st.k.includes(k)) { if (st.k.length > 1) st.k = st.k.filter(x => x !== k); } else if (st.k.length < MAXK) st.k = [...st.k, k]; else st.k = [...st.k.slice(1), k]; render(); };

  document.addEventListener('click', e => {
    const c = e.target.closest('.cxc,.cxr'); if (c) { toggleKey(c.dataset.k); return; }
    const s = e.target.closest('[data-set]'); if (s && !s.disabled) { const [k, v] = s.dataset.set.split(':'); st[k] = k === 'fc' ? v === 'true' : v; render(); return; }
    const t = e.target.closest('#cxview'); if (t) { const on = t.getAttribute('aria-pressed') !== 'true'; t.setAttribute('aria-pressed', String(on)); t.textContent = on ? 'Show chart' : 'Show table'; $('cxtbl').hidden = !on; $('cxtrend').hidden = on; }
  });
  document.addEventListener('change', e => { const x = e.target.closest('[data-sel]'); if (x) { st[x.dataset.sel] = x.value; render(); } });
  $('cxm').addEventListener('change', e => { st.m = e.target.value; const S = ser(); if (S.agg !== 'sum' && st.per === 'm' && st.range === 'all') st.range = '10y'; render(); });
  $('cxrg').addEventListener('change', e => { st.rg = e.target.value; drawPie(); writeHash(); });
  $('cxdim').addEventListener('change', e => { st.dim = e.target.value; drawPie(); writeHash(); });
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => D && drawTrend(), 150); });

  fetch(C.data).then(r => r.json()).then(d => {
    D = d; readHash();
    $('cxm').innerHTML = D.series.map(s => `<option value="${esc(s.id)}">${esc(s.label)}</option>`).join('');
    $('cxdim').innerHTML = Object.entries(D.dims).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');
    if (!D.series.some(s => s.id === st.m)) st.m = D.series[0].id;
    root.classList.remove('cxload'); render();
  }).catch(() => { root.querySelector('.cxmain').innerHTML = '<p class="mute" style="padding:16px">The chart data couldn’t be loaded. Try refreshing the page.</p>'; });
})();
