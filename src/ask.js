// "Ask SolicitorData" on the dashboard: a plain-words box that points people to the right page.
// It runs in the browser from assets/pages.json and assets/firms.json (no AI service): it picks out
// towns, regions, practice areas, priced services, firm names and what the person wants to do
// (prices, owners, rankings, new firms, compare, data), then lists the best places to start.
// Config: window.ASK = {pages, firms, root, ix, search, dir, dyn, areas:{key:label}}
(() => {
  const C = window.ASK, f = document.getElementById('askf'), q = document.getElementById('askq'), out = document.getElementById('askr');
  if (!C || !f || !q || !out) return;
  // the dark band behind the header runs down to the middle of the box
  const hero = f.closest('main.askhero');
  if (hero) { const band = () => { const m = hero.getBoundingClientRect(), r = f.getBoundingClientRect(); hero.style.setProperty('--band', Math.round(r.top - m.top + r.height / 2) + 'px'); };
    band(); addEventListener('resize', band); addEventListener('load', band); if (document.fonts) document.fonts.ready.then(band); }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const norm = s => String(s || '').toLowerCase().replace(/[’']/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  const J = {}, json = u => J[u] || (J[u] = fetch(u).then(r => r.json()).catch(() => null));
  const url = (path, qs) => { const [a, b] = path.split('?'); return C.root + a + (a.endsWith('/') || !a ? C.ix : '') + (b ? '?' + b : '') + (qs ? (b ? '&' : '?') + qs : ''); };
  // everyday words for the same thing
  const SYN = {divorce:'family', separation:'family', separating:'family', custody:'family', children:'family', child:'family', marriage:'family', prenup:'family',
    will:'wills', lpa:'wills', attorney:'wills', inheritance:'probate', estate:'probate', executor:'probate', died:'probate', death:'probate',
    house:'conveyancing', home:'conveyancing', flat:'conveyancing', buying:'conveyancing', buy:'conveyancing', selling:'conveyancing', sell:'conveyancing', move:'conveyancing', moving:'conveyancing', mortgage:'conveyancing', remortgage:'conveyancing', property:'conveyancing', conveyancer:'conveyancing',
    accident:'injury', crash:'injury', injured:'injury', hurt:'injury', whiplash:'injury', hospital:'clinical', medical:'clinical', doctor:'clinical', surgery:'clinical', nhs:'clinical',
    fired:'employment', dismissed:'employment', dismissal:'employment', sacked:'employment', redundancy:'employment', redundant:'employment', tribunal:'employment', discrimination:'employment', boss:'employment', employer:'employment',
    visa:'immigration', asylum:'immigration', deportation:'immigration', citizenship:'immigration', settlement:'immigration', ilr:'immigration',
    arrested:'criminal', arrest:'criminal', police:'criminal', crime:'criminal', charged:'criminal', court:'disputes',
    speeding:'motoring', driving:'motoring', drink:'motoring', points:'motoring', owed:'debt', owes:'debt', invoice:'debt', unpaid:'debt', debts:'debt',
    landlord:'housing', tenant:'housing', eviction:'housing', evicted:'housing', rent:'housing',
    cheap:'fees', cheapest:'fees', cost:'fees', costs:'fees', price:'fees', prices:'fees', charge:'fees', charges:'fees', quote:'fees', fee:'fees', much:'fees', afford:'fees', expensive:'fees', hourly:'hourly'};
  // what the person wants to do: [words, label, page path or anchor, why]
  const INTENT = [
    [['own', 'owns', 'owner', 'owners', 'owned', 'shareholder', 'shareholders', 'director', 'directors'], 'Owners', '#owners'],
    [['fees'], 'Prices', '#prices'],
    [['accounts', 'revenue', 'turnover', 'profit', 'assets', 'staff', 'employees', 'size'], 'Accounts', '#money'],
    [['borrowing', 'loan', 'loans', 'lender', 'mortgaged', 'charge', 'debt'], 'Borrowing', '#charges'],
    [['score', 'rating', 'rated', 'trust', 'trustworthy', 'legit', 'regulated', 'sra', 'genuine', 'scam'], 'Checks', '#score'],
    [['history', 'renamed', 'name', 'timeline'], 'History', '#history'],
  ];
  const TOPIC = [ // site sections for questions about the market
    [['biggest', 'largest', 'top', 'leading', 'ranking', 'rankings', 'ranked'], 'rankings'],
    [['new', 'newest', 'started', 'opened', 'launched', 'startups', 'formed'], 'new'],
    [['oldest', 'established', 'longest'], 'oldest'],
    [['buyers', 'acquisitions', 'acquired', 'acquiring', 'takeover', 'takeovers', 'consolidation', 'consolidators', 'mergers', 'merger', 'private', 'equity', 'groups'], 'consolidation'],
    [['compare', 'versus', 'vs', 'comparison'], 'compare'],
    [['trend', 'trends', 'growth', 'growing', 'forecast', 'market', 'index', 'monitor'], 'trends'],
    [['download', 'csv', 'dataset', 'datasets', 'export', 'spreadsheet', 'data'], 'data'],
    [['api', 'mcp', 'developer', 'developers', 'integrate'], 'api'],
    [['jobs', 'hiring', 'careers', 'recruiting', 'talent', 'salary', 'salaries', 'pay'], 'talent'],
    [['borrowing', 'lenders', 'loans', 'charges', 'debt'], 'borrowing'],
    [['how', 'many'], 'count'],
  ];
  const STOP = new Set('i im me my we our a an the to for in of on at and or with who what whats which where when how is are was were be been do does did can could should would will want need needs find finding looking look help show tell get give me us please about near nearby around best good great recommend recommended local uk britain england solicitor solicitors lawyer lawyers law legal firm firms company companies one some any all list there that this these those it its from by up out into just'.split(' '));

  const understand = (raw, P) => {
    const v = norm(raw), toks = v.split(' ').filter(Boolean), set = new Set(toks.map(t => SYN[t] || t)), has = w => set.has(w) || toks.includes(w);
    const padded = ' ' + v + ' ';
    const town = P ? P.towns.map((t, i) => [norm(t[0]), i]).filter(([n]) => n.length >= 3 && padded.includes(' ' + n + ' ')).sort((a, z) => z[0].length - a[0].length)[0] : null;
    const region = P ? P.pages.filter(p => p[1] === 'Region').find(p => padded.includes(' ' + norm(p[0]) + ' ')) : null;
    // practice area: by key word, then by the page's own keywords
    let area = null;
    const short = h => h.replace(/ solicitors$/i, '');
    if (P) for (const [k, h, path, kw] of P.areas) { const words = norm(kw + ' ' + h).split(' ').filter(w => w.length > 3 && !STOP.has(w)); if (words.some(w => set.has(w))) { area = {k, h, l: short(C.areas && C.areas[k] || h), path}; break; } }
    if (!area && C.areas) for (const [k, l] of Object.entries(C.areas)) { const words = norm(k + ' ' + l).split(' ').filter(w => w.length > 3 && !STOP.has(w)); if (words.some(w => set.has(w))) { area = {k, h: l, l, path: null}; break; } }
    let svc = null;
    if (P) for (const [h, path, kw] of P.svc) { const words = norm(kw).split(' ').filter(w => w.length > 3 && !['fees', 'prices', 'price', 'cost', 'costs', 'charge'].includes(w)); if (words.some(w => set.has(w))) { svc = {h, path}; break; } }
    const fees = has('fees') || has('hourly');
    if (fees && !svc && P && has('hourly')) { const s = P.svc.find(x => /hourly/i.test(x[0])); if (s) svc = {h:s[0], path:s[1]}; }
    const intents = INTENT.filter(([w]) => w.some(has)).map(([, l, a]) => ({l, a}));
    const topics = TOPIC.filter(([w]) => w.every(x => x === 'many' ? has(x) : true) && w.some(has)).map(([, k]) => k);
    const aboutFirms = toks.some(t => /^(firm|firms|solicitors?|lawyers?|practices?)$/.test(t));
    // words left over might be a firm's name
    const known = new Set([...(town ? town[0].split(' ') : []), ...(region ? norm(region[0]).split(' ') : [])]);
    const name = toks.filter(t => !known.has(t));
    return {v, toks, set, town: town ? P.towns[town[1]] : null, townIdx: town ? town[1] : -1, region, area, svc, fees, intents, name,
      topics: topics.filter(t => !((t === 'new' || t === 'oldest') && (area || svc) && !aboutFirms))};
  };

  let VOCAB = null;
  const vocab = P => VOCAB || (VOCAB = new Set([...Object.keys(SYN), ...Object.values(SYN), ...INTENT.flatMap(x => x[0]), ...TOPIC.flatMap(x => x[0]),
    ...[...P.areas.map(a => a[1] + ' ' + a[3]), ...P.svc.map(x => x[0] + ' ' + x[2])].flatMap(t => norm(t).split(' '))]));
  const firmHits = (U, rows, P) => {
    if (!rows) return [];
    const V = vocab(P), w = U.name, out = [];
    const odd = w.map(t => !(STOP.has(t) || V.has(t) || t.length < 3)), run = odd.reduce((m, x, i) => x ? Math.max(m, (odd[i - 1] ? 2 : 1)) : m, 0);
    for (let len = Math.min(5, w.length); len >= (run >= 2 ? 2 : 1) && !out.length; len--) for (let i = 0; i + len <= w.length && out.length < 3; i++) {
      const ph = w.slice(i, i + len);
      if (ph.every(t => STOP.has(t) || V.has(t) || t.length < 3)) continue;
      if (len === 1 && ph[0].length < 5) continue;
      const p = ph.join(' ');
      for (const r of rows) { const n = ' ' + norm(r[1]) + ' '; if (n.startsWith(' ' + p + ' ') || (len > 1 && n.includes(' ' + p + ' '))) { if (!out.some(x => x[2] === r[2])) { r.lead = n.startsWith(' ' + p + ' '); out.push(r); } if (out.length >= 3) break; } }
    }
    return out;
  };

  const ICON = {svc:'£', town:'◎', area:'⚖', page:'↗︎', firm:'◆', search:'⌕'};
  const plan = (U, P, rows) => {
    const R = [], add = (rank, kind, title, sub, href) => { title = String(title).replace(/\b(\w+) \1\b/gi, '$1'); if (href && !R.some(x => x.href === href)) R.push({rank, kind, title, sub, href}); };
    const T = U.town, tn = T ? T[0] : '';
    // 1. a named firm, straight to the part they asked about
    const firms = firmHits(U, rows, P), ctx = !!(T || U.region || U.area || U.svc || U.topics.length);
    for (const r of firms) {
      const it = U.intents[0], base = r[0] ? C.root + 'firms/' + r[0] + '/' + C.ix : C.dyn ? C.dyn + r[2] : C.search + '?q=' + encodeURIComponent(r[1]);
      // with a town, a service or a topic in the question, a firm only leads when its name is what they typed, or it's in that town
      const here = T && r[3] && norm(r[3]) === norm(tn);
      if (ctx && !it && !here && !r.lead) continue;
      add(it ? 0 : ctx ? (here ? 2 : 3) : 1, 'firm', r[1], (it ? it.l + ' · ' : 'Firm profile · ') + [r[3], 'Company ' + r[2]].filter(Boolean).join(' · '), base + (it && r[0] ? it.a : ''));
    }
    if (firms.length >= 2 && U.topics.includes('compare')) add(1, 'page', 'Compare these firms side by side', 'Data Explorer, compare view', url('explorer/?view=compare'));
    // 2. prices for a service, in a town if one was named
    if (U.svc && (U.fees || !U.area)) add(T ? 1 : 2, 'svc', U.svc.h + (T ? ' in ' + tn : ''), T ? 'Published fees, filtered to ' + tn : 'Published fees: medians, ranges and every firm', url(U.svc.path, T ? 'town=' + encodeURIComponent(tn) : ''));
    // 3. firms for a practice area, in a town
    if (U.area) {
      const pr = T && P.prac.find(([a, t]) => P.areas[a][0] === U.area.k && t === U.townIdx);
      if (pr) add(1, 'area', U.area.h + ' in ' + tn, 'Firms in ' + tn + ' that list this work', url(pr[2]));
      else if (T) add(1, 'area', U.area.l + ' solicitors in ' + tn, 'Directory, filtered to ' + tn + ' and ' + U.area.l.toLowerCase(), url('directory/', 'q=' + encodeURIComponent(tn) + '&pa=' + U.area.k));
      else if (U.area.path) add(2, 'area', U.area.h, 'Every firm that lists this work, by region and town', url(U.area.path));
      else add(2, 'area', U.area.l + ' solicitors', 'Directory, filtered to ' + U.area.l.toLowerCase(), url('directory/', 'pa=' + U.area.k));
      if (U.svc && !U.fees) add(3, 'svc', U.svc.h + (T ? ' in ' + tn : ''), 'What firms publish for this work', url(U.svc.path, T ? 'town=' + encodeURIComponent(tn) : ''));
    }
    if (T) add(U.area || U.svc ? 4 : 1, 'town', 'Solicitors in ' + tn, T[2].toLocaleString('en-GB') + ' law firms, ranked', url(T[1]));
    if (U.region && !T) add(2, 'town', U.region[0] + ' legal market', 'Firms, new firms, ownership and fees in the region', url(U.region[2]));
    // 4. questions about the market
    const page = (re, rank, sub) => { const p = P.pages.find(x => re.test(x[2])); if (p) add(rank, 'page', p[0], sub || p[1], url(p[2])); };
    const aboutFirms = U.toks.some(t => /^(firm|firms|solicitors?|lawyers?|practices?)$/.test(t));
    for (const t of U.topics) {
      if ((t === 'new' || t === 'oldest') && (U.area || U.svc) && !aboutFirms) continue;
      if (t === 'rankings') { if (U.region || T) add(1, 'page', 'Largest law firms by region', 'The biggest firms in each region', url('rankings/largest-law-firms-by-region/')); page(/rankings\/largest-law-firms\/$/, 2); page(/^rankings\/$/, 3, 'Every ranking'); }
      if (t === 'new') { page(/new-law-firms/, 1, 'Ranking of the newest firms'); page(/^changes\/$/, 2, 'New firms, renames and owner changes, as they happen'); }
      if (t === 'oldest') page(/oldest-law-firms/, 1);
      if (t === 'consolidation') page(/^consolidation\/$/, 1, 'Groups and investors buying law firms');
      if (t === 'compare' && firms.length < 2) page(/view=compare/, 1, 'Pick firms and compare them side by side');
      if (t === 'trends') { page(/^index\/$/, 2, 'Monthly activity index'); page(/^charts\/$/, 3, 'Charts and forecasts'); }
      if (t === 'data') { page(/^data\/$/, 1, 'Download the data'); page(/^explorer\/$/, 2, 'Filter, chart and export firms'); }
      if (t === 'api') page(/^api\/$/, 1, 'Query the data from your own tools');
      if (t === 'talent') page(/^talent\/$/, 1, 'Who’s hiring and where');
      if (t === 'borrowing' && !firms.length) page(/^borrowing\/$/, 1, 'Lenders and secured borrowing across law firms');
      if (t === 'count') page(/how-many-law-firms/, 1, 'Guide');
    }
    if (U.intents.some(i => i.l === 'Owners') && !firms.length) page(/^consolidation\/$/, 1, 'Who owns law firms: groups and investors');
    if (U.intents.some(i => i.l === 'Checks') && !firms.length) page(/how-to-check/, 2, 'Guide: check a firm before you instruct it');
    // 5. anything else whose keywords match
    if (!R.length) {
      const words = [...U.set].filter(w => w.length > 2 && !STOP.has(w));
      const scored = P.pages.map(p => [p, words.filter(w => (' ' + norm(p[0] + ' ' + p[3]) + ' ').includes(' ' + w)).length]).filter(x => x[1] > 0).sort((a, z) => z[1] - a[1]);
      for (const [p] of scored.slice(0, 3)) add(5, 'page', p[0], p[1], url(p[2]));
    }
    return R.sort((a, z) => a.rank - z.rank).slice(0, 5);
  };

  const TL = {rankings:'Rankings', new:'New firms', oldest:'Oldest firms', consolidation:'Ownership', compare:'Compare', trends:'Trends', data:'Data', api:'API', talent:'Hiring', borrowing:'Borrowing', count:'Market size'};
  const chips = U => [U.area && ['Service', U.area.l], U.svc && U.fees && ['Prices', U.svc.h], U.town && ['Town', U.town[0]], U.region && !U.town && ['Region', U.region[0]], ...U.intents.map(i => ['About', i.l]), ...U.topics.map(t => ['Topic', TL[t]])].filter((x, i, a) => x && x[1] && a.findIndex(y => y && y[1] === x[1]) === i);
  const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ico = x => x.kind === 'svc' ? '<span class="sxgbp" aria-hidden="true">£</span>' : x.kind === 'search' ? '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="width:16px;height:16px"><path fill-rule="evenodd" d="M10.5 2.5a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm0 2.7a5.3 5.3 0 1 0 0 10.6 5.3 5.3 0 0 0 0-10.6z"/><path d="M15.4 17.3l1.9-1.9 4.3 4.3a1.35 1.35 0 0 1-1.9 1.9z"/></svg>' : `<span aria-hidden="true">${ICON[x.kind]}</span>`;
  const go = document.querySelector('#askf .askgo'), hint = document.getElementById('askhint');
  let last = '', timer = 0, seq = 0;
  const show = async (now) => {
    const raw = q.value.trim();
    if (raw.length < 2) { out.hidden = true; out.innerHTML = ''; last = ''; if (now) q.focus(); return; }
    if (raw === last && !out.hidden) return;
    const my = ++seq;
    if (out.hidden) { out.hidden = false; out.innerHTML = '<p class="askw">Finding the best places to start…</p>'; }
    const [P, rows] = await Promise.all([json(C.pages), json(C.firms)]);
    if (my !== seq) return; // they kept typing
    if (!P) { location.href = C.search + '?q=' + encodeURIComponent(raw); return; }
    last = raw;
    const U = understand(raw, P), R = plan(U, P, rows), ch = chips(U), [best, ...rest] = R;
    const row = x => `<li><a class="askrow" href="${esc(x.href)}"><span class="sxi">${ico(x)}</span><span class="sxt"><b>${esc(x.title)}</b><small>${esc(x.sub)}</small></span><span class="sxa" aria-hidden="true">→</span></a></li>`;
    out.innerHTML = (ch.length ? `<p class="askread"><span>We read this as</span>${ch.map(([k, v]) => `<b><i>${esc(k)}</i>${esc(v)}</b>`).join('')}</p>` : '')
      + (best ? `<a class="askbest" href="${esc(best.href)}"><span class="askbl">Best match</span><span class="askbm"><span class="sxi">${ico(best)}</span><span class="sxt"><b>${esc(best.title)}</b><small>${esc(best.sub)}</small></span><span class="askbgo">Open ${ARROW}</span></span></a>`
        : `<p class="askno"><b>Nothing matched those words yet.</b> Try a town, a region or a firm’s name, or search everything.</p>`)
      + `<ul class="asklist">${rest.map(row).join('')}<li><a class="askrow askall" href="${esc(C.search + '?q=' + encodeURIComponent(raw))}"><span class="sxi">${ico({kind:'search'})}</span><span class="sxt"><b>Search everything for “${esc(raw)}”</b><small>Firms, towns and every page</small></span><span class="sxa" aria-hidden="true">→</span></a></li></ul>`;
    if (hint) hint.innerHTML = best ? 'Press <kbd>Enter</kbd> to open the best match, or <kbd>↓</kbd> to pick another.' : 'Press <kbd>Enter</kbd> to search everything.';
    if (now && window.matchMedia('(max-width:700px)').matches) out.scrollIntoView({behavior:'smooth', block:'start'});
  };
  const links = () => [...out.querySelectorAll('a')];
  // the box grows with what's typed
  const grow = () => { q.style.height = 'auto'; q.style.height = Math.min(q.scrollHeight, 160) + 'px'; };
  const state = () => { if (go) go.disabled = q.value.trim().length < 2; };
  f.addEventListener('submit', e => { e.preventDefault(); show(true); });
  q.addEventListener('input', () => { grow(); state(); clearTimeout(timer); timer = setTimeout(() => show(false), q.value.trim().length < 3 ? 0 : 220); });
  q.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const raw = q.value.trim(), first = out.hidden ? null : out.querySelector('a');
      if (first && raw === last) location.href = first.href; else show(true);
    } else if (e.key === 'ArrowDown' && !out.hidden) { const a = links()[0]; if (a) { e.preventDefault(); a.focus(); } }
    else if (e.key === 'Escape') { q.value = ''; grow(); state(); show(false); }
  });
  out.addEventListener('keydown', e => {
    const a = links(), i = a.indexOf(document.activeElement); if (i < 0) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); (a[i + 1] || a[i]).focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); (a[i - 1] || q).focus(); }
  });
  q.addEventListener('focus', () => { json(C.pages); json(C.firms); }, {once:true});
  // the examples: an icon for what each one asks, and one press shows its answers
  const KIND = [[/^who owns|owner/i, '<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 8a7 7 0 0 1 14 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'],
    [/^(biggest|largest|top)/i, '<path d="M4 20V10m6 10V4m6 16v-7m4 7H2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'],
    [/^new\b/i, '<path d="M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5m7 7L18 18m0-12l-2.5 2.5m-7 7L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'],
    [/^oldest/i, '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'],
    [/fees|cost|price|how much/i, '<text x="12" y="17" text-anchor="middle" font-size="15" font-weight="700" fill="currentColor" font-family="Inter,sans-serif">£</text>'],
    [/ in /i, '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="10" r="2.3" fill="currentColor"/>']];
  const EG = [...document.querySelectorAll('#asktry [data-q]')];
  EG.forEach(b => { const k = KIND.find(([re]) => re.test(b.dataset.q)); if (k) b.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 24 24" aria-hidden="true">${k[1]}</svg>`);
    b.addEventListener('click', e => { e.preventDefault(); q.value = b.dataset.q; grow(); state(); show(true); }); });
  // the placeholder cycles through the examples while the box is empty
  if (EG.length > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) { let n = 0; setInterval(() => { if (q.value || document.activeElement === q) return; n = (n + 1) % EG.length; q.placeholder = 'e.g. ' + EG[n].dataset.q; }, 3500); }
  grow(); state();
})();
