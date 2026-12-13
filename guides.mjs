// Guides: long-form, sourced articles. Every figure is either computed from SolicitorData's own records at build time
// or taken from an official source listed under the article. No legal advice, no opinions about named firms.

const PUB = '2026-12-13';

export function makeGuides(c) {
  const {NAME, gb, esc, LIVE, isLLP, SRA, pctOf, ISO, L} = c;
  const monthName = ym => new Date(ym + '-15T12:00:00Z').toLocaleDateString('en-GB', {month:'long', year:'numeric', timeZone:'UTC'});
  const src = (t, u) => `<a href="${u}" rel="noopener">${esc(t)}</a>`;
  const ew = LIVE.filter(f => f.nation === 'England' || f.nation === 'Wales');
  const withWeb = ew.filter(f => f.web), badge = withWeb.filter(f => f.web.badge).length, sraNo = withWeb.filter(f => f.web.sra).length;
  const fl = SRA ? SRA.firms[SRA.firms.length - 1] : null, fl0 = SRA && fl ? SRA.ago(SRA.firms, fl.m) : null;
  const sl = SRA ? SRA.sol[SRA.sol.length - 1] : null, sl0 = SRA && sl ? SRA.ago(SRA.sol, sl.m) : null;
  const clos = SRA && SRA.clos ? SRA.clos[0] : null;
  const byNation = ['England', 'Wales', 'Scotland', 'Northern Ireland'].map(n => [n, LIVE.filter(f => f.nation === n).length]);
  const llp = LIVE.filter(isLLP).length, sic = LIVE.filter(f => f.why === 'sic').length, nm = LIVE.filter(f => f.why === 'name').length;
  const yr = +ISO.slice(0, 4);
  const newYr = LIVE.filter(f => f.inc && f.inc.slice(0, 4) === String(yr)).length;
  const pct = (a, b) => b ? (a / b * 100).toFixed(1) + '%' : '—';

  const S = {
    register: ['SRA: Solicitors Register', 'https://www.sra.org.uk/consumers/register/'],
    bogus: ['SRA: Bogus solicitors', 'https://www.sra.org.uk/consumers/problems/fraud-dishonesty/bogus-fake-solicitors/'],
    scams: ['SRA: Scam alerts', 'https://www.sra.org.uk/consumers/scam-alerts/'],
    badge: ['SRA: Clickable logo', 'https://www.sra.org.uk/solicitors/resources/transparency/clickable-logo/'],
    transp: ['SRA Transparency Rules', 'https://www.sra.org.uk/solicitors/standards-regulations/transparency-rules/'],
    pii: ['SRA Indemnity Insurance Rules', 'https://www.sra.org.uk/solicitors/standards-regulations/indemnity-insurance-rules'],
    fund: ['SRA: How the compensation fund works', 'https://guidance.sra.org.uk/consumers/compensation-fund/compensation-fund'],
    leo: ['Legal Ombudsman: when should I complain to my service provider?', 'https://www.legalombudsman.org.uk/for-consumers/factsheets/when-should-i-complain-to-my-service-provider/'],
    lss: ['Law Society of Scotland: Find a Solicitor', 'https://www.lawscot.org.uk/find-a-solicitor/'],
    lssYour: ['Law Society of Scotland: Your Scottish solicitor', 'https://lawscot.org.uk/for-the-public/your-scottish-solicitor/'],
    slcc: ['Scottish Legal Complaints Commission', 'https://www.scottishlegalcomplaints.org.uk/'],
    lsni: ['Law Society of Northern Ireland', 'https://www.lawsoc-ni.org/'],
    lsniC: ['Law Society of Northern Ireland: Making a complaint', 'https://www.lawsoc-ni.org/professional-conduct-complaint'],
    cilex: ['CILEx Regulation', 'https://cilexregulation.org.uk/'],
    clc: ['Council for Licensed Conveyancers', 'https://www.clc-uk.org/'],
    bsb: ['Bar Standards Board: Barristers’ Register', 'https://www.barstandardsboard.org.uk/for-the-public/search-a-barristers-record/the-barristers-register.html'],
    ch: ['Companies House: Find and update company information', 'https://find-and-update.company-information.service.gov.uk/'],
    sraStats: ['SRA: Regulated community statistics', 'https://www.sra.org.uk/sra/research-publications/regulated-community-statistics/'],
    sraFirms: ['SRA: Solicitor firms', 'https://www.sra.org.uk/sra/research-publications/regulated-community-statistics/data/solicitor_firms/'],
    sraClos: ['SRA: Firm closure breakdown', 'https://www.sra.org.uk/sra/research-publications/regulated-community-statistics/data/firm_closure_breakdown/'],
    sraSol: ['SRA: Population of solicitors', 'https://www.sra.org.uk/sra/research-publications/regulated-community-statistics/data/population_solicitors/'],
    lssAbout: ['Law Society of Scotland: About us', 'https://lawscot.org.uk/about-us/'],
    lssHigh: ['Law Society of Scotland: Working on the high street', 'https://lawscot.org.uk/members/professional-support/high-street'],
    lsniGaz: ['The Gazette: The role of the Law Society of Northern Ireland', 'https://www.thegazette.co.uk/all-notices/content/102304'],
  };
  const sources = keys => `<h2 id="sources">Sources</h2><ul class="gsrc">${keys.map(k => `<li>${src(...S[k])}</li>`).join('')}<li>${NAME}: the Companies House register and firms’ own websites, as described in <a href="${L('about/')}">About the data</a>.</li></ul>`;
  const note = `<p class="gnote">This guide explains how the system works. It isn’t legal advice, and it doesn’t recommend or rate any firm. Rules change: check the regulator’s own pages before you rely on a detail.</p>`;

  const check = {
    s:'how-to-check-a-solicitor-is-regulated',
    title:'How to check a solicitor or law firm is regulated in the UK',
    h1:'How to check a solicitor or law firm is regulated',
    desc:'Check a solicitor or law firm in England, Wales, Scotland or Northern Ireland: which register to use, what to match, how to spot a cloned firm and what regulation protects.',
    lede:'Which register to use in each part of the UK, what to match, how to spot a cloned firm, and what being regulated actually protects.',
    pub:PUB,
    toc:[['quick', 'The short answer'], ['england-wales', 'England and Wales'], ['scotland', 'Scotland'], ['northern-ireland', 'Northern Ireland'], ['other-lawyers', 'Lawyers who aren’t solicitors'], ['cloned-firms', 'Cloned and fake firms'], ['protections', 'What regulation protects'], ['companies-house', 'What Companies House adds'], ['sources', 'Sources']],
    body:`
<div class="gquick" id="quick"><h2>The short answer</h2><ol>
<li><b>Work out where the firm practises.</b> England and Wales, Scotland and Northern Ireland each have their own register.</li>
<li><b>Search the register yourself</b>, by the firm’s full name or its regulator number, rather than following a link someone sent you.</li>
<li><b>Match three things</b>: the name, the office address and the phone number or website. All three should agree with the register.</li>
<li><b>Contact the firm using the details on the register</b>, never only the ones in an email, especially before you send money.</li>
</ol></div>

<h2 id="england-wales">England and Wales</h2>
<p>Solicitors and law firms in England and Wales are regulated by the Solicitors Regulation Authority (SRA). Its free ${src('Solicitors Register', S.register[1])} lists every firm and solicitor it authorises.</p>
<ul>
<li><b>Search by the firm’s regulated name or its SRA number.</b> The SRA says the register searches a firm’s regulated name, not its trading names, so a firm that trades as “Smith Law” may be registered as “Smith & Co Solicitors Limited”. If the trading name finds nothing, ask the firm for its SRA number.</li>
<li><b>Check the record, not just the name.</b> The entry shows the firm’s head office and other offices, its website, the type of firm, the areas of law it works in and any published regulatory decisions.</li>
<li><b>Look for the SRA badge on its website.</b> Every SRA-regulated firm with a website has had to display the SRA’s clickable logo since November 2019, with its SRA number, under the ${src('SRA Transparency Rules', S.transp[1])}. Clicking the badge opens a page on the SRA’s own site confirming the firm. A picture of the badge that doesn’t click through to sra.org.uk proves nothing.</li>
</ul>
${withWeb.length >= 200 ? `<p>On the ${gb(withWeb.length)} websites of firms in England and Wales that ${NAME}’s crawler has confirmed, we found the SRA badge on ${gb(badge)} (${pct(badge, withWeb.length)}) and an SRA number on ${gb(sraNo)} (${pct(sraNo, withWeb.length)}). Our crawler can miss a badge that loads late, and not every company we list is a regulated firm, so treat a missing badge as a reason to check the register rather than as a warning on its own.</p>` : ''}

<h2 id="scotland">Scotland</h2>
<p>Every solicitor in Scotland who gives legal advice must hold a practising certificate from the Law Society of Scotland, which regulates them. Use its ${src('Find a Solicitor', S.lss[1])} search to look up firms and individual solicitors. It also lists organisations other than law firms that employ solicitors; the Law Society points out that those organisations aren’t regulated by it.</p>

<h2 id="northern-ireland">Northern Ireland</h2>
<p>The ${src('Law Society of Northern Ireland', S.lsni[1])} is the statutory regulator of solicitors in Northern Ireland and runs its own Find a Solicitor search. If you can’t find a firm there, contact the Law Society directly before you instruct it.</p>

<h2 id="other-lawyers">Lawyers who aren’t solicitors</h2>
<p>Not everyone who does legal work is a solicitor, and the right register depends on who you’re dealing with. In England and Wales:</p>
<ul>
<li><b>Chartered legal executives and CILEX practitioners</b> are regulated by ${src('CILEx Regulation', S.cilex[1])}.</li>
<li><b>Licensed conveyancers</b> are regulated by the ${src('Council for Licensed Conveyancers', S.clc[1])}.</li>
<li><b>Barristers</b> are on the ${src('Bar Standards Board’s register', S.bsb[1])}.</li>
</ul>
<p>Some legal services, such as will writing, can be offered by businesses that no legal regulator oversees. That isn’t unlawful, but the protections below may not apply, so it’s worth asking any provider who regulates them before you start.</p>

<h2 id="cloned-firms">Cloned and fake firms</h2>
<p>The most common fraud isn’t a made-up firm. It’s a real firm’s name, SRA number and solicitors’ names copied onto a fake website, email address or letterhead. The SRA publishes ${src('scam alerts', S.scams[1])} about these every month, often involving property purchases, inheritances, trademark applications or recovering lost investments.</p>
<ul>
<li><b>A real SRA number doesn’t prove you’re dealing with the real firm.</b> Check that the website address, phone number and office match the register entry.</li>
<li><b>Be wary of a change of bank details by email</b>, particularly near the end of a house purchase. Phone the firm on the number from the register to confirm it before you pay.</li>
<li><b>Search the SRA’s scam alerts</b> for the firm’s name if anything feels wrong, and report concerns to the SRA. Its ${src('guidance on bogus solicitors', S.bogus[1])} explains how.</li>
</ul>

<h2 id="protections">What regulation protects</h2>
<p>Using a regulated firm gives you protections that an unregulated provider may not. For SRA-regulated firms:</p>
<ul>
<li><b>Professional indemnity insurance.</b> Firms must hold insurance meeting the SRA’s minimum terms, of at least £2 million or £3 million for each claim depending on the type of firm, under the ${src('SRA Indemnity Insurance Rules', S.pii[1])}.</li>
<li><b>The SRA Compensation Fund.</b> If a regulated firm steals or fails to account for your money, or should have had insurance and didn’t, you may be able to apply to the ${src('compensation fund', S.fund[1])}. Payments are at the SRA’s discretion, usually up to £2 million a claim, and larger businesses and charities can’t apply.</li>
<li><b>A route for complaints.</b> Complain to the firm first. It has up to eight weeks to respond. If you’re not happy with its answer, or it doesn’t reply in time, you can take the complaint to the ${src('Legal Ombudsman', S.leo[1])}: generally within six months of the firm’s final response, and within a year of the problem (or of when you found out about it).</li>
</ul>
<p>In Scotland, complaints about solicitors go to the ${src('Scottish Legal Complaints Commission', S.slcc[1])}. In Northern Ireland, you complain to the firm first and then to the ${src('Law Society of Northern Ireland', S.lsniC[1])}; the Legal Services Oversight Commissioner reviews how the Law Society handled it.</p>

<h2 id="companies-house">What Companies House adds</h2>
<p>A regulator’s register tells you whether a firm is allowed to practise. ${src('Companies House', S.ch[1])} tells you about the business behind it: whether the company is active, who owns and controls it, whether its accounts are up to date and whether a lender has a charge over its assets. Most law firms are companies or LLPs, so most appear there; sole practitioners and traditional partnerships don’t.</p>
<p>${NAME} brings those Companies House facts together for ${gb(LIVE.length)} firms, with each firm’s ownership, filing record and accounts. It doesn’t confirm that a firm is regulated, so always check the regulator’s register too. <a href="${L('directory/')}">Search the directory</a>.</p>
${note}
${sources(['register', 'bogus', 'scams', 'badge', 'transp', 'pii', 'fund', 'leo', 'lss', 'lssYour', 'slcc', 'lsni', 'lsniC', 'cilex', 'clc', 'bsb', 'ch'])}`,
  };

  const howMany = {
    s:'how-many-law-firms-are-there-in-the-uk',
    title:'How many law firms are there in the UK?',
    h1:'How many law firms are there in the UK?',
    desc:`There are ${fl ? gb(fl.total) : 'about 9,000'} SRA-regulated law firms in England and Wales${fl ? ` (${monthName(fl.m)})` : ''}. Official figures for each part of the UK, and why counts of “law firms” vary so much.`,
    lede:'The official figures for each part of the UK, what they count, and why other counts come out so much higher.',
    pub:PUB,
    toc:[['quick', 'The short answer'], ['england-wales', 'England and Wales'], ['solicitors', 'How many solicitors'], ['scotland-ni', 'Scotland and Northern Ireland'], ['companies-house', 'The Companies House count'], ['why-different', 'Why the numbers differ'], ['churn', 'Openings and closures'], ['sources', 'Sources']],
    body: fl ? `
<div class="gquick" id="quick"><h2>The short answer</h2>
<p>In ${monthName(fl.m)} the Solicitors Regulation Authority regulated <b>${gb(fl.total)} law firms</b> in England and Wales${fl0 ? `, ${fl.total >= fl0.total ? 'up' : 'down'} ${gb(Math.abs(fl.total - fl0.total))} on a year earlier` : ''}. Scotland and Northern Ireland have their own regulators and add several hundred firms each. Counts of 20,000 or 30,000+ “law firms” usually include dissolved companies and businesses that aren’t law firms.</p></div>

<h2 id="england-wales">England and Wales</h2>
<p>The SRA publishes the number of firms it regulates every month. In ${monthName(fl.m)}:</p>
<div class="gtw"><table class="gtab"><thead><tr><th>Type of firm</th><th class="r">Firms</th><th class="r">Share</th></tr></thead><tbody>
${[['Incorporated companies', fl.inc], ['Limited liability partnerships (LLPs)', fl.llp], ['Sole practitioners', fl.sole], ['Partnerships', fl.part], ['Other', fl.other]].filter(r => r[1] != null).map(([t, v]) => `<tr><td>${t}</td><td class="r">${gb(v)}</td><td class="r">${pct(v, fl.total)}</td></tr>`).join('')}
<tr class="tot"><td>All SRA-regulated firms</td><td class="r">${gb(fl.total)}</td><td class="r">100%</td></tr></tbody></table></div>
<p>Most firms are now companies. Sole practitioners and partnerships, the traditional shapes of a high street practice, make up ${pct((fl.sole || 0) + (fl.part || 0), fl.total)} between them.</p>

<h2 id="solicitors">How many solicitors</h2>
${sl ? `<p>In ${monthName(sl.m)} there were <b>${gb(sl.prac)} practising solicitors</b> in England and Wales${sl0 ? ` (${sl.prac >= sl0.prac ? 'up' : 'down'} ${gb(Math.abs(sl.prac - sl0.prac))} on a year earlier)` : ''}, out of ${gb(sl.roll)} on the roll. The difference is solicitors who have qualified but don’t hold a practising certificate. Not every practising solicitor works in a law firm: many work in-house for companies, councils and government.</p>` : ''}

<h2 id="scotland-ni">Scotland and Northern Ireland</h2>
<p>Scotland and Northern Ireland have separate legal systems, and the SRA’s figures don’t include them.</p>
<ul>
<li><b>Scotland:</b> the Law Society of Scotland describes itself as the professional body for more than 14,000 Scottish solicitors, and has said that some 8,100 of them work in private practice, more than 5,000 in firms with ten or fewer partners. It doesn’t publish a regular count of firms that we could find.</li>
<li><b>Northern Ireland:</b> the Law Society of Northern Ireland has described a profession of some 2,700 practising solicitors in more than 530 firms in private practice.</li>
</ul>

<h2 id="companies-house">The Companies House count</h2>
<p>${NAME} counts law firms a different way: from the Companies House register. We list <b>${gb(LIVE.length)} active companies and LLPs</b> that look like law firms: ${gb(sic)} that give their business as solicitors (SIC code 69102), and ${gb(nm)} more with “solicitor” in their name.</p>
<div class="gtw"><table class="gtab"><thead><tr><th>Registered in</th><th class="r">Firms</th></tr></thead><tbody>
${byNation.map(([n, v]) => `<tr><td>${n}</td><td class="r">${gb(v)}</td></tr>`).join('')}
<tr class="tot"><td>United Kingdom</td><td class="r">${gb(LIVE.length)}</td></tr></tbody></table></div>
<p>${gb(llp)} of them are LLPs and the rest are companies. ${newYr ? `${gb(newYr)} were incorporated in ${yr}.` : ''}</p>

<h2 id="why-different">Why the numbers differ</h2>
<p>Our ${gb(LIVE.length)} and the SRA’s ${gb(fl.total)} are both right. They count different things:</p>
<ul>
<li><b>Sole practitioners and partnerships aren’t companies</b>, so the ${gb((fl.sole || 0) + (fl.part || 0))} the SRA regulates don’t appear on Companies House at all.</li>
<li><b>One firm can have several companies.</b> Groups often hold the practice in one company and property, staff or services in others, and some keep old companies alive after a merger. Each shows up separately on Companies House.</li>
<li><b>A business code is chosen by the company.</b> Some companies that give their business as solicitors aren’t authorised to practise, such as in-house legal teams set up as companies, or practices that haven’t started yet.</li>
<li><b>Our count covers the whole UK</b>, including Scotland and Northern Ireland; the SRA’s covers England and Wales.</li>
</ul>
<p>Much larger figures, of 30,000 or more, usually come from counting every company with any legal business code. That includes SIC 69109, “other legal activities”, which covers will writers, claims managers, legal consultancies and legal technology businesses, and sometimes dissolved companies as well. Those aren’t law firms in the sense most people mean.</p>

<h2 id="churn">Openings and closures</h2>
${clos ? `<p>Between ${esc(clos.label.replace(/ to /, ' and '))}, ${gb(clos.total)} SRA-regulated firms closed. ${(() => { const W = {'ceased practising':'stopped practising', 'merged/amalgamated':'merged with another firm', 'change of status':'changed status, for example from a partnership to a company', 'split':'split', 'other/ unknown':'closed for other or unknown reasons'}; const parts = clos.vals.filter(([, v]) => v).map(([h, v]) => `${gb(v)} (${pct(v, clos.total)}) ${W[h.toLowerCase()] || h.toLowerCase()}`); return parts.length ? 'Of those, ' + parts.slice(0, -1).join(', ') + (parts.length > 1 ? ' and ' : '') + parts[parts.length - 1] + '.' : ''; })()}</p>` : ''}
<p>Track new firms, takeovers and closures month by month on the <a href="${L('charts/')}">Trends</a> dashboard, or see the <a href="${L('rankings/new-law-firms/')}">newest law firms</a>.</p>
<p class="gnote">The SRA’s figures are the ones it publishes each month; we refresh them twice a month. ${NAME}’s own counts are rebuilt every night from Companies House.</p>
${sources(['sraFirms', 'sraSol', 'sraClos', 'sraStats', 'lssAbout', 'lssHigh', 'lsniGaz', 'ch'])}` : '',
  };
  return [check, howMany].filter(g => g.body);
}
