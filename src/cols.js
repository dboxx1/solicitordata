// Show and hide table columns. Adds a "Columns" menu to every table with four or more columns;
// the first column always stays. Choices are remembered per page (all numbered pages of a list share them).
(() => {
  const KEY = 'sd-cols:' + location.pathname.replace(/page\/\d+\/$/, '');
  let n = 0;
  document.querySelectorAll('table').forEach(t => {
    if (t.closest('#xbody,.xtw,[data-nocols]') || !t.tHead || !t.tHead.rows.length) return;
    const ths = [...t.tHead.rows[t.tHead.rows.length - 1].cells];
    if (ths.length < 4 || ths.some(c => c.colSpan > 1)) return;
    const id = 'tc' + n, key = KEY + '#' + n++;
    t.dataset.tc = id;
    const st = document.createElement('style'); document.head.appendChild(st);
    let hid = new Set();
    try { hid = new Set(JSON.parse(localStorage.getItem(key) || '[]').filter(i => i > 0 && i < ths.length)); } catch (e) { /* storage unavailable */ }
    const box = document.createElement('details'); box.className = 'tcol';
    // a small three-dot button in the card's corner; the menu says what it's for
    box.innerHTML = '<summary aria-label="Choose columns" title="Choose columns"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg><em></em></summary><div class="tcm" role="group" aria-label="Columns to show"><p class="tch">Show columns</p></div>';
    const em = box.querySelector('em'), menu = box.querySelector('.tcm'), boxes = [];
    const apply = () => {
      st.textContent = [...hid].map(i => `table[data-tc="${id}"] tr>:nth-child(${i + 1}){display:none}`).join('');
      em.textContent = hid.size ? ` ${ths.length - hid.size}/${ths.length}` : '';
      boxes.forEach(([cb, i]) => { cb.checked = !hid.has(i); });
      try { hid.size ? localStorage.setItem(key, JSON.stringify([...hid])) : localStorage.removeItem(key); } catch (e) { /* storage unavailable */ }
    };
    ths.forEach((th, i) => {
      if (!i) return;
      const lab = document.createElement('label'), cb = document.createElement('input'), sp = document.createElement('span');
      cb.type = 'checkbox'; sp.textContent = th.textContent.trim() || 'Column ' + (i + 1);
      cb.addEventListener('change', () => { cb.checked ? hid.delete(i) : hid.add(i); apply(); });
      lab.append(cb, sp); menu.append(lab); boxes.push([cb, i]);
    });
    const all = document.createElement('button'); all.type = 'button'; all.className = 'tca'; all.textContent = 'Show all';
    all.addEventListener('click', () => { hid.clear(); apply(); });
    menu.append(all);
    const card = t.closest('.card,.ic,.panel'), bar = card && (card.querySelector(':scope>header') || card.querySelector('.tbc'));
    if (bar) bar.append(box); else { const w = t.closest('.tblw') || t; w.parentNode.insertBefore(box, w); box.classList.add('tcol-free'); }
    // keep the menu on screen: open it to the right of the button when there's no room to the left
    box.addEventListener('toggle', () => { if (!box.open) return; menu.classList.remove('tcl'); const r = menu.getBoundingClientRect(); if (r.left < 8) menu.classList.add('tcl'); const r2 = menu.getBoundingClientRect(); if (r2.right > innerWidth - 8) menu.style.maxWidth = (innerWidth - 16 - Math.max(8, r2.left)) + 'px'; });
    document.addEventListener('click', e => { if (box.open && !box.contains(e.target)) box.open = false; });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && box.open) { box.open = false; box.querySelector('summary').focus(); } });
    apply();
  });
})();
