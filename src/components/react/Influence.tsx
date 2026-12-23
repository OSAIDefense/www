import { useEffect, useState } from 'react';
import FilingsChart from './FilingsChart';
import Icon from './Icon';
import './Influence.css';

interface Lobbying {
  generatedAt: string;
  quarters: { year: number; period: string; filings: number }[];
  latest: {
    year: number;
    period: string;
    filings: number;
    reports: number;
    uniqueClients: number;
    uniqueRegistrants: number;
    totalReported: number;
    topClients: { name: string; amount: number; filings: number; registrants: string[]; state: string | null; example: string }[];
    topRegistrants: { name: string; clients: number; amount: number }[];
    issueAreas: [string, number][];
  };
  sources: { label: string; url: string }[];
}
interface Fec {
  generatedAt: string;
  cycle: string;
  committees: {
    id: string;
    name: string;
    type: string | null;
    why: string;
    inclusion: string;
    receipts: number | null;
    disbursements: number | null;
    independentExpenditures: number | null;
    cashOnHand: number | null;
    coverageEnd: string | null;
    topTargets: { candidate: string; support: number; oppose: number }[];
    url: string;
  }[];
  sources: { label: string; url: string }[];
}

const usd = (n: number | null | undefined) =>
  n == null ? 'Not reported' : n >= 1e6 ? `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3).toLocaleString()}K` : `$${Math.round(n).toLocaleString()}`;
const when = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

export default function Influence({ prelaunch }: { prelaunch: boolean }) {
  const [lda, setLda] = useState<Lobbying | null | undefined>(undefined);
  const [fec, setFec] = useState<Fec | null | undefined>(undefined);

  useEffect(() => {
    const load = (f: string) =>
      fetch(`/data/influence/${f}.json`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
    load('lobbying').then(setLda);
    load('fec').then(setFec);
  }, []);

  const now = new Date();
  const qNow = Math.floor(now.getUTCMonth() / 3) + 1;
  const quarters = lda?.quarters.map((q) => ({ ...q, partial: q.year === now.getUTCFullYear() && Number(q.period.slice(1)) >= qNow })) ?? [];
  const fecCommittees = fec?.committees ?? [];

  return (
    <div className="inf">
      {/* ---------------- Federal lobbying ---------------- */}
      <section className="inf__sec" id="lobbying" aria-labelledby="lob-h">
        <header className="inf__head">
          <p className="eyebrow">Federal lobbying</p>
          <h2 id="lob-h">Who is lobbying Congress on AI?</h2>
          <p className="lede">
            Lobbyists must file quarterly reports under the Lobbying Disclosure Act listing the issues they worked on. We count every report that names
            artificial intelligence.
          </p>
        </header>
        {lda === undefined ? (
          <p className="muted">Loading lobbying data…</p>
        ) : !lda ? (
          <div className="notice">
            <p>Lobbying data is rebuilt from LDA.gov on each deploy and isn’t available right now.</p>
          </div>
        ) : (
          <>
            <div className="inf__chart card">
              <div className="inf__chart-head">
                <h3>Lobbying reports mentioning AI, by quarter</h3>
                <p className="small muted">Source: LDA.gov. Each bar counts filings whose specific lobbying issues include “artificial intelligence.”</p>
              </div>
              <FilingsChart quarters={quarters} />
            </div>

            <dl className="inf__stats">
              <div>
                <dt>
                  Clients lobbying on AI, {lda.latest.year} {lda.latest.period}
                </dt>
                <dd>{lda.latest.uniqueClients.toLocaleString()}</dd>
              </div>
              <div>
                <dt>Lobbying firms and organizations</dt>
                <dd>{lda.latest.uniqueRegistrants.toLocaleString()}</dd>
              </div>
              <div>
                <dt>Reported spending on those filings*</dt>
                <dd>{usd(lda.latest.totalReported)}</dd>
              </div>
            </dl>
            <p className="inf__caveat">
              * Reported income and expenses cover <strong>every issue</strong> in a filing, not only AI. Lobbying disclosures do not break spending down by
              issue, so these totals overstate AI-specific spending.
            </p>

            <div className="inf__grid">
              <div className="card">
                <h3>
                  Largest clients, {lda.latest.year} {lda.latest.period}
                </h3>
                <p className="small muted">Ranked by total reported income or expenses on filings that mention AI.</p>
                <div className="table-wrap inf__tbl" role="region" aria-label={`Largest clients, ${lda.latest.year} ${lda.latest.period}`} tabIndex={0}>
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Client</th>
                        <th scope="col">Lobbyists</th>
                        <th scope="col" className="num">
                          Reported*
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {lda.latest.topClients.slice(0, 15).map((c) => (
                        <tr key={c.name}>
                          <td>
                            <a href={c.example} target="_blank" rel="noopener">
                              {c.name}
                            </a>
                          </td>
                          <td className="muted">{c.registrants.slice(0, 2).join('; ')}</td>
                          <td className="num">{usd(c.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="card">
                <h3>Issue areas where AI comes up</h3>
                <p className="small muted">LDA general issue codes on activities that mention AI.</p>
                <ul className="inf__bars" role="list">
                  {lda.latest.issueAreas.map(([name, n]) => (
                    <li key={name}>
                      <span className="inf__bar-l">{name}</span>
                      <span className="inf__bar-t">
                        <span className="inf__bar" style={{ width: `${(n / lda.latest.issueAreas[0][1]) * 100}%` }} />
                      </span>
                      <span className="inf__bar-n">{n.toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
                <h3 className="inf__mt">Most active lobbying firms</h3>
                <ol className="inf__reg">
                  {lda.latest.topRegistrants.slice(0, 8).map((r) => (
                    <li key={r.name}>
                      <span>{r.name}</span>
                      <span className="muted">{r.clients} clients</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
            <Sources list={lda.sources} updated={lda.generatedAt} />
          </>
        )}
      </section>

      {/* ---------------- FEC ---------------- */}
      <section className="inf__sec" id="campaign-finance" aria-labelledby="fec-h">
        <header className="inf__head">
          <p className="eyebrow">Campaign finance</p>
          <h2 id="fec-h">AI money in federal elections.</h2>
          <p className="lede">
            Political committees that raise and spend money around AI policy, as reported to the Federal Election Commission. Super PACs may spend unlimited
            amounts but must disclose donors and spending.
          </p>
        </header>
        {fec === undefined ? (
          <p className="muted">Loading FEC data…</p>
        ) : !fec || fecCommittees.length === 0 ? (
          <div className="notice notice--blue">
            <p>
              <strong>FEC data is being connected.</strong> This section pulls receipts, spending and independent expenditures directly from the FEC’s
              public API. In the meantime, you can search any committee at{' '}
              <a href="https://www.fec.gov/data/" target="_blank" rel="noopener">
                FEC.gov
              </a>
              .
            </p>
          </div>
        ) : (
          <>
            <div className="inf__fec">
              {fecCommittees.map((c) => (
                <article className="card inf__pac" key={c.id}>
                  <div className="inf__pac-top">
                    <div>
                      <p className="small muted">{c.type}</p>
                      <h3>{c.name}</h3>
                    </div>
                    {c.inclusion === 'curated' && prelaunch && <span className="badge badge--amber">Under review</span>}
                  </div>
                  <dl className="inf__pac-stats">
                    <div>
                      <dt>Raised ({fec.cycle} cycle)</dt>
                      <dd>{usd(c.receipts)}</dd>
                    </div>
                    <div>
                      <dt>Spent</dt>
                      <dd>{usd(c.disbursements)}</dd>
                    </div>
                    <div>
                      <dt>Independent expenditures</dt>
                      <dd>{usd(c.independentExpenditures)}</dd>
                    </div>
                    <div>
                      <dt>Cash on hand</dt>
                      <dd>{usd(c.cashOnHand)}</dd>
                    </div>
                  </dl>
                  {c.topTargets.length > 0 && (
                    <details>
                      <summary>Candidates it spent for or against</summary>
                      <ul className="inf__targets">
                        {c.topTargets.map((t) => (
                          <li key={t.candidate}>
                            <span>{t.candidate}</span>
                            {t.support > 0 && <span className="badge badge--blue">Support {usd(t.support)}</span>}
                            {t.oppose > 0 && <span className="badge badge--red">Oppose {usd(t.oppose)}</span>}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                  <p className="small muted">
                    Why it’s listed: {c.why} {c.coverageEnd && <>Reported through {when(c.coverageEnd)}.</>}
                  </p>
                  <a className="link-arrow small" href={c.url} target="_blank" rel="noopener">
                    Full filings on FEC.gov
                  </a>
                </article>
              ))}
            </div>
            <Sources list={fec.sources} updated={fec.generatedAt} />
          </>
        )}
      </section>
    </div>
  );
}

function Sources({ list, updated }: { list: { label: string; url: string }[]; updated: string }) {
  return (
    <p className="inf__sources">
      <Icon name="doc" size={14} /> Updated {when(updated)} from{' '}
      {list.map((s, i) => (
        <span key={s.url}>
          {i > 0 && '; '}
          <a href={s.url} target="_blank" rel="noopener">
            {s.label}
          </a>
        </span>
      ))}
      .
    </p>
  );
}
