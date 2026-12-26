import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageShell from '../components/PageShell.jsx';
import TiltCard from '../components/TiltCard.jsx';
import TremorBackground from '../components/TremorBackground.jsx';
import { api } from '../lib/api.js';
import { SPONSOR_TIERS } from '../sponsorTiers.js';

// Sponsors (/sponsors): an eclipse behind the title, then one section for each sponsor tier.
// The four tiers always show, in this order; a tier with no sponsor yet says "Coming soon".
// Sponsors are added from Dashboard -> Sponsors.
export default function Sponsors() {
  const [rows, setRows] = useState([]);
  useEffect(() => { api('/sponsors').then(setRows).catch(() => setRows([])); }, []);

  const tiers = rows.reduce((acc, r) => {
    (acc[r.tier] = acc[r.tier] || []).push(r.name);
    return acc;
  }, {});
  // the four tiers first, then any older tier still used by a sponsor
  const order = [...SPONSOR_TIERS, ...Object.keys(tiers).filter((t) => !SPONSOR_TIERS.includes(t))];

  return (
    <PageShell className="sponsors">
      <TremorBackground scene="sponsors" />
      <section className="sp-top">
        <h1 className="chrome-text" data-tremor-title>Sponsors</h1>
        <p className="lead">The brands that power Tremor.</p>
        <Link className="btn primary" to="/contact?kind=sponsor" data-track="sponsors:become">Become a Sponsor</Link>
      </section>

      {order.map((tier) => {
        const names = tiers[tier] || [];
        return (
          <section className={`block sp-tier${tier === 'Title Sponsor' ? ' sp-title' : ''}`} key={tier}>
            <h2 className="section-title chrome-text">{tier}</h2>
            <div className="logos">
              {names.length === 0 && <TiltCard className="logo is-empty"><span>Coming soon</span></TiltCard>}
              {names.map((n) => (
                <TiltCard key={n} className="logo">
                  <span>{n}</span>
                </TiltCard>
              ))}
            </div>
          </section>
        );
      })}
    </PageShell>
  );
}
