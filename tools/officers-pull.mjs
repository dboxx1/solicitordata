// Reads each active firm's officers (directors, secretaries, LLP members) from the Companies House API.
//
// Kept for each officer: name as Companies House gives it, role, date appointed, date resigned. Not kept: dates of
// birth, nationality, occupation, addresses, or the officer's own Companies House id, so nothing links one person's
// appointments across firms. The same as the owners (PSC) data.
//
// Due: firms never read first (bigger firms first), then firms last read over OFFICERS_DAYS days ago (default 120),
// oldest first. Stops at the deadline (--minutes, or FILL_UNTIL for the whole job) and keeps what it read.
//
//   CH_API_KEY=... node tools/officers-pull.mjs --minutes 30
//   CH_API_KEY=... node tools/officers-pull.mjs --max 20         (testing)

import fs from 'node:fs';
import { log, client, deadline, saveMap, TODAY, API } from './ch-api.mjs';
const readJson = (f, d) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d;

const args = process.argv.slice(2);
const MAX = +(args[args.indexOf('--max') + 1] || 0) || Infinity;
const STOP = deadline(args);
const DAYS = +process.env.OFFICERS_DAYS || 120;
const old = new Date(Date.now() - DAYS * 864e5).toISOString().slice(0, 10);
const SIZE = {GROUP:6, FULL:5, MEDIUM:4, SMALL:3, 'AUDITED ABRIDGED':3, 'UNAUDITED ABRIDGED':2, 'TOTAL EXEMPTION FULL':2, 'TOTAL EXEMPTION SMALL':2, 'MICRO ENTITY':1};
const size = f => SIZE[(f.acc?.cat || '').toUpperCase()] || 0;

{
  const key = process.env.CH_API_KEY;
  if (!key) { log('no CH_API_KEY, skipping officers'); process.exit(0); }
  const api = client(key);
  const FILE = 'data/officers.json';
  const have = readJson(FILE, {});
  const firms = readJson('data/firms.json', []).filter(f => /^Active/.test(f.st));
  const fresh = firms.filter(f => !have[f.n]).sort((a, z) => size(z) - size(a) || a.n.localeCompare(z.n));
  const stale = firms.filter(f => have[f.n] && have[f.n].at < old).sort((a, z) => have[a.n].at.localeCompare(have[z.n].at));
  const due = [...fresh, ...stale].slice(0, MAX);
  log(`${firms.length} active firms, ${fresh.length} never read, ${stale.length} due a re-read`);
  let done = 0;
  try {
    for (const f of due) {
      if (Date.now() > STOP) { log('time is up: the rest wait for the next run'); break; }
      const items = []; let counts = {};
      for (let start = 0; start < 200; start += 100) {
        const j = await api.json(`${API}/company/${f.n}/officers?items_per_page=100&start_index=${start}`);
        if (!j) break;
        counts = j;
        items.push(...(j.items || []));
        if (items.length >= (j.total_results || 0) || !(j.items || []).length) break;
      }
      have[f.n] = {
        at: TODAY, a: counts.active_count ?? items.filter(o => !o.resigned_on).length, r: counts.resigned_count ?? items.filter(o => o.resigned_on).length,
        o: items.map(o => [String(o.name || '').replace(/\s+/g, ' ').trim(), o.officer_role || '', o.appointed_on || null, o.resigned_on || null])
          .sort((x, y) => (!!x[3] - !!y[3]) || (y[2] || '').localeCompare(x[2] || '')),
      };
      if (++done % 200 === 0) { log(done, 'read'); saveMap(FILE, have); }
    }
  } finally { saveMap(FILE, have); }
  log(`done, ${done} firms read, ${Object.keys(have).length} on file`);
}
