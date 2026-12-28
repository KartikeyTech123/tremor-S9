import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageShell from '../components/PageShell.jsx';
import TiltCard from '../components/TiltCard.jsx';
import TremorBackground from '../components/TremorBackground.jsx';
import { api } from '../lib/api.js';
import { SPONSOR_TIERS } from '../sponsorTiers.js';

// Sponsors (/sponsors): an eclipse behind the title, then one section for each sponsor tier.
// The tiers always show, in this order; a tier with no sponsor yet says "Coming soon".
// Sponsors and their logos are added from Dashboard -> Sponsors (components/SponsorsPanel.jsx).
// These tiers stay off the page until a sponsor is added to them (the others say "Coming soon")
const HIDE_WHEN_EMPTY = ['Title Sponsor', 'Partners'];

export default function Sponsors() {
  const [rows, setRows] = useState([]);
  useEffect(() => { api('/sponsors').then(setRows).catch(() => setRows([])); }, []);

  const tiers = rows.reduce((acc, r) => {
    (acc[r.tier] = acc[r.tier] || []).push(r);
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
        const list = tiers[tier] || [];
        if (HIDE_WHEN_EMPTY.includes(tier) && !list.length) return null; // shows only once it has someone
        return (
          <section className={`block sp-tier${tier === 'Title Sponsor' ? ' sp-title' : ''}`} key={tier}>
            <h2 className="section-title chrome-text">{tier}</h2>
            <div className="logos">
              {list.length === 0 && <TiltCard className="logo is-empty"><span>Coming soon</span></TiltCard>}
              {list.map((sp) => (
                <TiltCard key={`${sp.name}:${sp.logo_url || ''}`} className={`logo${sp.logo_url ? ' has-img' : ''}`}>
                  {sp.logo_url && <img className="logo-img" src={sp.logo_url} alt="" loading="lazy" decoding="async" draggable="false" />}
                  <span>{sp.name}</span>
                  {sp.role && <small className="logo-role">{sp.role}</small>}
                </TiltCard>
              ))}
            </div>
          </section>
        );
      })}
    </PageShell>
  );
}
