// Sponsors (/sponsors): a crowd under the eclipse holds up its phones, and the lights rise and write each
// sponsor's logo in the sky, then turn into the real logo, sharp and in its own colours. The logos of a group take turns; tapping a name lights up its logo, and tapping
// the logo (or the name again) opens that sponsor. At the end every logo stands round the sun.
// The scene is TremorBackground, scene "sponsors" (client/public/tremor-bg/). It follows the sections
// below by their data-tremor-* attributes. Styles: ../sponsors.css.
// Sponsors and their logos come from Dashboard -> Sponsors (components/SponsorsPanel.jsx), in that order.

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import PageShell from '../components/PageShell.jsx';
import TremorBackground from '../components/TremorBackground.jsx';
import { api } from '../lib/api.js';
import { sponsorPictures } from '../lib/sponsorPlate.js';
import { SPONSOR_TIERS } from '../sponsorTiers.js';
import '../sponsors.css';

// A tier with more sponsors than this is shown as two or more groups, so every logo gets its turn in the sky
const MOST = 8;

// [{ title, list }] in the order of the tiers; a tier with no sponsor yet is left out
function makeGroups(rows) {
  const order = [...SPONSOR_TIERS, ...new Set(rows.map((r) => r.tier).filter((t) => !SPONSOR_TIERS.includes(t)))];
  return order.flatMap((tier) => {
    const list = rows.filter((r) => r.tier === tier);
    const parts = Math.ceil(list.length / MOST);
    return Array.from({ length: parts }, (_, i) => ({
      title: i ? `More ${tier}` : tier,
      list: list.slice(Math.round((i * list.length) / parts), Math.round(((i + 1) * list.length) / parts))
    }));
  });
}

export default function Sponsors() {
  const [rows, setRows] = useState([]);
  const [pictures, setPictures] = useState(null); // { card, plate, light } of each sponsor, in the order of the groups
  useEffect(() => { api('/sponsors').then(setRows).catch(() => setRows([])); }, []);
  const groups = useMemo(() => makeGroups(rows), [rows]);

  useEffect(() => {
    if (!groups.length) return undefined;
    let made = [];
    let gone = false;
    const drop = () => made.forEach((p) => Object.values(p).forEach((url) => URL.revokeObjectURL(url)));
    Promise.all(groups.flatMap((g) => g.list).map(sponsorPictures)).then((list) => {
      made = list;
      if (gone) drop(); else setPictures(list);
    }).catch(() => {}); // the names still show, without logos in the sky
    return () => { gone = true; drop(); };
  }, [groups]);

  let at = 0;
  return (
    <PageShell className="sponsors">
      <TremorBackground scene="sponsors" />

      <header className="sp-open">
        <div className="sp-head" data-tremor-header>
          <h1 className="chrome-text">Sponsors</h1>
          <p className="lead">The brands that power Tremor, written in lights. Tap a name to light it up, then tap the logo to open it.</p>
        </div>
      </header>

      {groups.map((g, i) => {
        const mine = pictures?.slice(at, at + g.list.length);
        at += g.list.length;
        return (
          <section className="sp-group" key={`${g.title} ${i}`} data-tremor-group={i + 1}
            {...(mine ? { 'data-tremor-list': mine.map((p) => p.plate).join(' '), 'data-tremor-lights': mine.map((p) => p.light).join(' '), 'data-tremor-cards': mine.map((p) => p.card).join(' ') } : {})}>
            <article className="sp-slip" data-tremor-card style={{ '--tall': `${104 + 48 * g.list.length}px` }}>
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

      <section className="sp-group" data-tremor-group={groups.length + 1} data-tremor-words="Your name in lights">
        <article className="sp-slip" data-tremor-card style={{ '--tall': '230px' }}>
          <h2 className="chrome-text">Want your name up there?</h2>
          <p>Join the brands that light up Tremor.</p>
          <Link className="btn primary" to="/contact?kind=sponsor" data-track="sponsors:become">Become a Sponsor</Link>
        </article>
      </section>
    </PageShell>
  );
}
