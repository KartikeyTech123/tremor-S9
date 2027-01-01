// Sponsors (/sponsors): a run of giant dominoes under the eclipse, one for each sponsor. Scrolling pushes the
// first one and the fall runs on from group to group; tapping a domino (or a name) opens that sponsor.
// The scene is TremorBackground, scene "sponsors" (client/public/tremor-bg/). It follows the sections
// below by their data-tremor-* attributes. Styles: ../sponsors.css.
// Sponsors and their logos come from Dashboard -> Sponsors (components/SponsorsPanel.jsx), in that order.

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import PageShell from '../components/PageShell.jsx';
import TremorBackground from '../components/TremorBackground.jsx';
import { api } from '../lib/api.js';
import { sponsorPlate } from '../lib/sponsorPlate.js';
import { SPONSOR_TIERS } from '../sponsorTiers.js';
import '../sponsors.css';

// A tier with more sponsors than this is shown as two or more runs, so every domino gets its turn in view
const RUN = 8;

// [{ title, list }] in the order of the tiers; a tier with no sponsor yet is left out
function makeGroups(rows) {
  const order = [...SPONSOR_TIERS, ...new Set(rows.map((r) => r.tier).filter((t) => !SPONSOR_TIERS.includes(t)))];
  return order.flatMap((tier) => {
    const list = rows.filter((r) => r.tier === tier);
    const runs = Math.ceil(list.length / RUN);
    return Array.from({ length: runs }, (_, i) => ({
      title: i ? `More ${tier}` : tier,
      list: list.slice(Math.round((i * list.length) / runs), Math.round(((i + 1) * list.length) / runs))
    }));
  });
}

export default function Sponsors() {
  const [rows, setRows] = useState([]);
  const [plates, setPlates] = useState(null); // the picture on each domino, in the order of the groups
  useEffect(() => { api('/sponsors').then(setRows).catch(() => setRows([])); }, []);
  const groups = useMemo(() => makeGroups(rows), [rows]);

  useEffect(() => {
    if (!groups.length) return undefined;
    let made = [];
    let gone = false;
    const drop = () => made.forEach((url) => URL.revokeObjectURL(url));
    Promise.all(groups.flatMap((g) => g.list).map(sponsorPlate)).then((urls) => {
      made = urls;
      if (gone) drop(); else setPlates(urls);
    }).catch(() => {}); // the dominoes stay, with dots instead of logos
    return () => { gone = true; drop(); };
  }, [groups]);

  let at = 0;
  return (
    <PageShell className="sponsors">
      <TremorBackground scene="sponsors" />

      <header className="sp-open">
        <div className="sp-head" data-tremor-header>
          <h1 className="chrome-text">Sponsors</h1>
          <p className="lead">The brands that power Tremor. Scroll to start the tremor, and tap a domino to see who it is.</p>
        </div>
      </header>

      {groups.map((g, i) => {
        const pictures = plates?.slice(at, at + g.list.length);
        at += g.list.length;
        return (
          <section className="sp-group" key={`${g.title} ${i}`} data-tremor-group={i + 1}
            {...(pictures ? { 'data-tremor-list': pictures.join(' ') } : {})}>
            <article className="sp-slip" style={{ '--tall': `${104 + 48 * g.list.length}px` }}>
              <h2 className="chrome-text">{g.title}</h2>
              <ul className={g.list.length === 1 ? 'is-one' : undefined}>
                {g.list.map((s) => (
                  <li key={s.name}>
                    <button type="button" data-tremor-name={s.name} data-tremor-line={s.role || ''}>
                      {s.name}{s.role && <small>{s.role}</small>}
                    </button>
                  </li>
                ))}
              </ul>
            </article>
          </section>
        );
      })}

      <section className="sp-group" data-tremor-group={groups.length + 1}>
        <article className="sp-slip" style={{ '--tall': '230px' }}>
          <h2 className="chrome-text">One is still standing</h2>
          <p>Put your name on it and push the next tremor.</p>
          <Link className="btn primary" to="/contact?kind=sponsor" data-track="sponsors:become">Become a Sponsor</Link>
        </article>
      </section>
    </PageShell>
  );
}
