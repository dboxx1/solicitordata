// Market trends: every dated change among law firms, filtered by date range, type and region.
(() => {
  const C = window.TR, $ = i => document.getElementById(i), DAY = 864e5;
  const gb = n => Math.round(n).toLocaleString('en-GB');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'})[c]);
  const iso = t => new Date(t).toISOString().slice(0, 10), ms = d => Date.parse(d + 'T00:00:00Z');
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const nice = d => `${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
  const href = k => !k ? '' : k[0] === '#' ? D.link[2] + k.slice(1) : D.link[0] + k + D.link[1];
  const KPIS = C.kpis || [['New firms', ['n']], ['New owners', ['o', 'c']], ['Gained a company owner', ['c']], ['Renamed', ['r']]];
  const WHAT = {n:(x) => `New ${x === 'L' ? 'LLP' : 'law firm'} incorporated`, o:() => 'New owner named (a person)', c:x => `Company owner: ${x}`, x:x => x ? `Owner left: ${x}` : 'An owner left', r:x => `Renamed (was ${x})`, w:x => `Website found: ${x}`, p:() => 'Prices found on its website', g:x => x ? `New charge, held by ${x}` : 'New charge registered', q:() => 'Charge satisfied', d:() => 'New director appointed', e:() => 'A director stepped down'};
  const from = $('tfrom'), to = $('tto'), rg = $('trg'), boxes = [...document.querySelectorAll('[data-t]')], pres = [...document.querySelectorAll('[data-pr]')];
  let D = null, pre = 365, shown = 50;
  const setPre = d => { pre = d; pres.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.pr === d))); to.value = D.today; from.value = d ? iso(ms(D.today) - (d - 1) * DAY) : D.from; };
  const types = () => new Set(boxes.length ? boxes.filter(b => b.checked).map(b => b.dataset.t) : Object.keys(C.types));
  const unitOf = span => span <= 45 ? 'day' : span <= 200 ? 'week' : span <= 1100 ? 'month' : 'year';
  const keyOf = (d, u) => u === 'day' ? d : u === 'week' ? iso(ms(d) - ((new Date(ms(d)).getUTCDay() + 6) % 7) * DAY) : u === 'month' ? d.slice(0, 7) : d.slice(0, 4);
  const lab = (k, u) => u === 'year' ? k : u === 'month' ? `${MON[+k.slice(5, 7) - 1]} ’${k.slice(2, 4)}` : `${+k.slice(8, 10)} ${MON[+k.slice(5, 7) - 1]}`;
  const run = (keepShown) => {
    if (!D) return;
    let a = from.value || D.from, b = to.value || D.today; if (a > b) [a, b] = [b, a];
    const R = rg ? rg.value : '', T = types(), inR = e => R === '' || String(D.firms[e[2]][3]) === R;
    const span = Math.round((ms(b) - ms(a)) / DAY) + 1, pa = iso(ms(a) - span * DAY), pb = iso(ms(a) - DAY), cmp = pa >= D.from;
    const cur = D.ev.filter(e => e[0] >= a && e[0] <= b && inR(e)), prev = cmp ? D.ev.filter(e => e[0] >= pa && e[0] <= pb && inR(e)) : [];
    const place = R === '' ? 'All of the UK' : D.regions[+R];
    $('tline').textContent = `${pre ? pres.find(x => +x.dataset.pr === pre)?.textContent === 'All' ? 'Since ' + a.slice(0, 4) : 'Last ' + pres.find(x => +x.dataset.pr === pre).textContent : nice(a) + ' to ' + nice(b)} · ${place}`;
    const val = (l, ks, mode) => { const own = {}; for (const e of l) if (ks.includes(e[1]) && e[3]) (own[e[3]] ||= new Set()).add(e[2]);
      return mode === 'buyers' ? Object.keys(own).length : mode === 'repeat' ? Object.values(own).filter(s => s.size >= 2).length : l.filter(e => ks.includes(e[1])).length; };
    $('tk').innerHTML = KPIS.map(([l, ks, mode, fixed, fsub]) => { if (!ks) return `<div class="kpi"><dt>${esc(l)}</dt><dd>${esc(fixed)}</dd>${fsub ? `<span class="ks">${esc(fsub)}</span>` : ''}</div>`;
      const n = val(cur, ks, mode), m = val(prev, ks, mode);
      const s = cmp ? (m ? `${n >= m ? '+' : '−'}${Math.abs(Math.round((n - m) / m * 100))}% on the ${span} days before` : n ? 'None in the period before' : '') : '';
      return `<div class="kpi"><dt>${esc(l)}</dt><dd>${gb(n)}</dd>${s ? `<span class="ks">${esc(s)}</span>` : ''}</div>`; }).join('');
    // chart: every selected change, bucketed by day, week, month or year
    const sel = cur.filter(e => T.has(e[1])), u = unitOf(span), keys = [];
    for (let t = ms(a); t <= ms(b); t += DAY) { const k = keyOf(iso(t), u); if (keys[keys.length - 1] !== k) keys.push(k); }
    const cnt = Object.fromEntries(keys.map(k => [k, 0])); for (const e of sel) cnt[keyOf(e[0], u)]++;
    const vals = keys.map(k => cnt[k]), max = Math.max(...vals, 1), step = Math.pow(10, Math.floor(Math.log10(max))) / 2 || 1, top = Math.ceil(max / step) * step;
    const every = Math.max(1, Math.ceil(keys.length / 12)), partial = b === D.today && u !== 'day';
    $('tct').textContent = C.chart ? `${C.chart} by ${u}` : `${sel.length === cur.length ? 'All changes' : [...T].map(t => C.types[t]).join(', ')} by ${u}`;
    $('tcv').innerHTML = `<figure class="yc"><div class="ycp" role="img" aria-label="Changes by ${u}: ${keys.map((k, i) => lab(k, u) + ' ' + vals[i]).join(', ')}"><div class="ygr">${[top, top * 2 / 3, top / 3, 0].map(t => `<span>${gb(t)}</span>`).join('')}</div><div class="ycols">${keys.map((k, i) => `<div class="ycol${partial && i === keys.length - 1 ? ' now' : ''}" tabindex="0" data-tip="<b>${gb(vals[i])}</b> ${u === 'week' ? 'week of ' : ''}${esc(lab(k, u))}${partial && i === keys.length - 1 ? ' (to date)' : ''}"><i style="height:${(vals[i] / top * 100).toFixed(1)}%"></i><span>${i % every === 0 ? esc(lab(k, u)) : ''}</span></div>`).join('')}</div></div></figure>`;
    $('tcs').textContent = `${gb(sel.length)} ${C.unit || 'changes'} from ${nice(a)} to ${nice(b)}${R === '' ? '' : ' in ' + place}.`;
    const tb = $('tbuy');
    if (tb) { const own = {}; const who = C.who || 'c', wu = C.whoUnit || ['firm', 'firms']; for (const e of sel) if (e[1] === who && e[3]) (own[e[3]] ||= new Map()).set(e[2], e);
      const top = Object.entries(own).sort((x, z) => z[1].size - x[1].size || x[0].localeCompare(z[0])).slice(0, 10);
      tb.innerHTML = top.length ? `<ol class="rk">${top.map(([nm, fs], i) => { const l = [...fs.keys()].map(k => D.firms[k][0]); return `<li><span class="rn">${i + 1}</span><span class="mvt"><span class="nm">${esc(nm)}</span><small>${esc(l.slice(0, 2).join(', '))}${l.length > 2 ? ` and ${l.length - 2} more` : ''}</small></span><span class="rv">${gb(fs.size)} ${fs.size === 1 ? wu[0] : wu[1]}</span></li>`; }).join('')}</ol>` : `<p class="mute" style="padding:0 var(--s)">${esc(C.none || 'No deals in this range.')}</p>`; }
    // the list
    if (!keepShown) shown = 50;
    $('tln').textContent = `${gb(sel.length)} ${sel.length === 1 ? (C.one || 'change') : (C.unit || 'changes')}, newest first`;
    $('trows').innerHTML = sel.slice(0, shown).map(e => { const f = D.firms[e[2]]; return `<tr><td>${esc(nice(e[0]))}</td><td>${f[1] ? `<a class="bn" href="${esc(href(f[1]))}">${esc(f[0])}</a>` : `<span class="bn">${esc(f[0])}</span>`}<small class="cm">${esc(f[2])}</small></td><td>${esc(WHAT[e[1]](e[3]))}</td><td>${esc(f[2] || '—')}</td></tr>`; }).join('') || `<tr><td colspan="4">No changes match. Try a longer date range or more types.</td></tr>`;
    const more = $('tmore'); more.hidden = sel.length <= shown; more.textContent = `Show more (${gb(sel.length - shown)} left)`;
    const q = new URLSearchParams(); if (pre) { if (pre !== 365) q.set('r', pre); } else { q.set('from', a); q.set('to', b); }
    if (boxes.length && T.size !== boxes.length) q.set('t', [...T].join('')); if (R !== '') q.set('rg', R);
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : ''));
  };
  pres.forEach(b => b.addEventListener('click', () => { setPre(+b.dataset.pr); run(); }));
  [from, to].forEach(i => i.addEventListener('change', () => { pre = 0; pres.forEach(b => b.setAttribute('aria-pressed', 'false')); run(); }));
  boxes.forEach(b => b.addEventListener('change', () => run()));
  if (rg) rg.addEventListener('change', () => run());
  $('tmore').addEventListener('click', () => { shown += 100; run(true); });
  const ap = $('tapply'); if (ap) ap.addEventListener('click', () => { if (window.sdFilters) sdFilters(false); $('tk').scrollIntoView({block:'start'}); });
  fetch(C.data).then(r => r.json()).then(d => {
    D = d; const q = new URLSearchParams(location.search);
    if (q.get('from') || q.get('to')) { pre = 0; pres.forEach(b => b.setAttribute('aria-pressed', 'false')); from.value = q.get('from') || D.from; to.value = q.get('to') || D.today; }
    else setPre(q.get('r') != null && pres.some(b => b.dataset.pr === q.get('r')) ? +q.get('r') : 365);
    if (q.get('t')) boxes.forEach(b => { b.checked = q.get('t').includes(b.dataset.t); });
    if (rg && q.get('rg') != null && [...rg.options].some(o => o.value === q.get('rg'))) rg.value = q.get('rg');
    run(); if (window.sdAcc) sdAcc();
  });
})();
