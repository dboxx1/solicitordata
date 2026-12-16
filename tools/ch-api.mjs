// The Companies House public API, for the readers that use it (officers). The key is CH_API_KEY (the SolicitorData
// application), allowed 600 requests every 5 minutes. Every request goes through one queue, at least 0.5 s apart,
// and if fewer than 60 are left in the current window it waits for the window to reset, so it stays near 500 every
// 5 minutes. Readers run one after another in the nightly job, so they never share the key at once.

export const keyFor = id => process.env['CH_API_KEY_' + id.toUpperCase()] || process.env.CH_API_KEY || '';
export const log = (...a) => console.error(new Date().toISOString().slice(11, 19), ...a);
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const TODAY = new Date().toISOString().slice(0, 10);
export const API = 'https://api.company-information.service.gov.uk';

// when to stop: --minutes N, else FILL_UNTIL (seconds since 1970, set by the workflow for the whole job), else 45 minutes
export function deadline(args) {
  const i = args.indexOf('--minutes');
  if (i >= 0) return Date.now() + +args[i + 1] * 60e3;
  if (process.env.FILL_UNTIL) return +process.env.FILL_UNTIL * 1000;
  return Date.now() + 45 * 60e3;
}

export function client(key) {
  const auth = 'Basic ' + Buffer.from(key + ':').toString('base64');
  let last = 0;
  async function raw(url, headers = {}) {
    for (let i = 0; i < 4; i++) {
      const wait = last + 500 - Date.now(); if (wait > 0) await sleep(wait); last = Date.now();
      let r;
      try { r = await fetch(url, { headers: { Authorization: auth, ...headers }, redirect: 'manual' }); }
      catch (e) { log('network error, retrying:', String(e).slice(0, 80)); await sleep(5000); continue; }
      if (r.status === 429) { log('rate limited, waiting 5 minutes'); await sleep(300000); continue; }
      if (r.status === 401) throw new Error('the API key was refused (401): check this site\'s CH_API_KEY_ secret');
      if (r.status === 403 && i < 3) { log('403 from Companies House (a firewall block?), retrying in a minute'); await sleep(60000); continue; }
      if (r.status >= 500) { log(r.status, 'from Companies House, retrying'); await sleep(10000); continue; }
      // the main API's own window (the document service sends headers of its own, which aren't this key's limit)
      if (url.startsWith(API)) {
        const left = +r.headers.get('x-ratelimit-remain'), reset = +r.headers.get('x-ratelimit-reset');
        if (r.headers.has('x-ratelimit-remain') && left < 60 && reset) { const ms = reset * 1000 - Date.now() + 2000; if (ms > 0 && ms < 310000) { log(`${left} requests left in this window, waiting ${Math.round(ms / 1000)}s`); await sleep(ms); } }
      }
      return r;
    }
    throw new Error('Companies House kept failing: ' + url);
  }
  async function json(url) {
    const r = await raw(url, { Accept: 'application/json' });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.json();
  }
  return { raw, json };
}

// a map file, one key per line so git diffs stay readable
import fs from 'node:fs';
export const saveMap = (file, map) => fs.writeFileSync(file, '{\n' + Object.keys(map).sort().map(k => JSON.stringify(k) + ':' + JSON.stringify(map[k])).join(',\n') + (Object.keys(map).length ? '\n' : '') + '}\n');
