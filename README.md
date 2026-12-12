# SolicitorData

A directory of UK law firms built from public registers, run the same way as CompsData.

## Data

`tools/ch-pull.mjs` reads the free Companies House bulk files (no API key) and writes:

- `data/firms.json`: one line per firm. A firm is kept when it gives SIC code 69102 (Solicitors), when its name says SOLICITOR(S), or when it is an LLP whose name says LAW, LAWYERS, LEGAL or SOLICITOR(S). LLPs cannot file SIC codes, so name matching is the only way to find them here. `why` records which rule matched (`sic`, `name`, `llp-name`).
- `data/psc.json`: current people with significant control for those firms, keyed by company number. Only kind, name, nature of control, date notified and (for companies) registration number are kept: no dates of birth, nationality or addresses.
- `data/source.json`: which bulk files were used and when.

The GitHub Action in `.github/workflows/companies-house.yml` runs nightly. The company file changes monthly; owners refresh weekly. Run it by hand from the Actions tab (tick "force" to re-download both files).

Other jobs:

- `tools/accounts-pull.mjs` (nightly, after the register pull): reads newly filed iXBRL accounts into `data/accounts.json`.
- `tools/web-crawl.mjs` (weekly, `web-crawl.yml`): finds each firm's own website (verified by its company number or registered postcode and name) and reads facts from it into `data/web.json`.
- `tools/fees-crawl.mjs` (weekly, `fees-crawl.yml`): reads the prices firms publish on their own sites (SRA Transparency Rules services, wills, LPAs, hourly rates) into `data/fees.json`. Figures and source URLs only, never copied text. `--parse page.html` and `--dumped dir` test the reader on saved pages; the workflow's `dump` input saves sample pages to the `fee-samples` branch. Set `RESET=1` on a merge after changing the reader so the re-read isn't logged as price changes.
- `node build.mjs --snapshot` (nightly): saves this month's headline figures to `data/snapshots/YYYY-MM.json` for the UK Legal Market Index.

Every job logs what changed to `data/events.json`, which feeds Market moves, firm timelines and the Index.

## Site

`node build.mjs` builds `dist/` (clean URLs, every firm and town). `node build.mjs --preview` builds `preview/` for the claude.ai artifact (relative links, under 512 files: the best-documented firms get static pages, the rest open in one data-driven page). Sections: market overview (`/insights/`), directory, pricing, regions, rankings, market moves, UK Legal Market Index (`/index/`), API & MCP.

## Limits

- Companies House does not say whether a firm is regulated. A SIC code is chosen by the firm itself, and "solicitor" is a protected title, so the site describes firms as "registered as solicitors on Companies House", never as SRA-regulated. SRA authorisation becomes a check once the SRA firm data API key is added.
- Sole practitioners and traditional partnerships are not on Companies House.
- LLPs with names that don't mention law (for example "Smith Jones LLP") are missed until the SRA data is added.
