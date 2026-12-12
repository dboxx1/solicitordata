# SolicitorData

A directory of UK law firms built from public registers, run the same way as CompsData.

## Data

`tools/ch-pull.mjs` reads the free Companies House bulk files (no API key) and writes:

- `data/firms.json`: one line per firm. A firm is kept when it gives SIC code 69102 (Solicitors), when its name says SOLICITOR(S), or when it is an LLP whose name says LAW, LAWYERS, LEGAL or SOLICITOR(S). LLPs cannot file SIC codes, so name matching is the only way to find them here. `why` records which rule matched (`sic`, `name`, `llp-name`).
- `data/psc.json`: current people with significant control for those firms, keyed by company number. Only kind, name, nature of control, date notified and (for companies) registration number are kept: no dates of birth, nationality or addresses.
- `data/source.json`: which bulk files were used and when.

The GitHub Action in `.github/workflows/companies-house.yml` runs nightly. The company file changes monthly; owners refresh weekly. Run it by hand from the Actions tab (tick "force" to re-download both files).

## Limits

- Companies House does not say whether a firm is regulated. A SIC code is chosen by the firm itself, and "solicitor" is a protected title, so the site describes firms as "registered as solicitors on Companies House", never as SRA-regulated. SRA authorisation becomes a check once the SRA firm data API key is added.
- Sole practitioners and traditional partnerships are not on Companies House.
- LLPs with names that don't mention law (for example "Smith Jones LLP") are missed until the SRA data is added.
