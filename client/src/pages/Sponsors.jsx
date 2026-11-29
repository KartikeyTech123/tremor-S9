import { MEDIA } from '../config.js';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageShell from '../components/PageShell.jsx';
import TiltCard from '../components/TiltCard.jsx';
import { api } from '../lib/api.js';


export default function Sponsors() {
  const [rows, setRows] = useState([]);
  useEffect(() => { api('/sponsors').then(setRows).catch(() => setRows([])); }, []);

  const tiers = rows.reduce((acc, r) => {
    (acc[r.tier] = acc[r.tier] || []).push(r.name);
    return acc;
  }, {});

  return (
    <PageShell video={MEDIA.sponsors} className="sponsors">
      <section className="page-hero">
        <p className="eyebrow fade-up">Partners</p>
        <h1 className="chrome-text fade-up">Sponsors</h1>
        <p className="lead">The brands that power Tremor. Sample names below show the layout; real partner logos will replace them.</p>
        <Link className="btn primary" to="/contact?kind=sponsor" data-track="sponsors:become">Become a Sponsor</Link>
      </section>

      {Object.entries(tiers).map(([tier, names]) => (
        <section className="block" key={tier}>
          <h2 className="section-title chrome-text">{tier}</h2>
          <div className="logos">
            {names.map((n) => (
              <TiltCard key={n} className="logo">
                <span>{n}</span>
              </TiltCard>
            ))}
          </div>
        </section>
      ))}

      {rows.length === 0 && <p className="muted">Sponsor list coming soon.</p>}
    </PageShell>
  );
}
