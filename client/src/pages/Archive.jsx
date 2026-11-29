// Past Sessions: season buttons (1 to 8) at the top show one season at a time, and a Highlights gallery sits at the bottom.
// Photos and videos are uploaded by the CP and media team in Dashboard → Photo & video,
// where they choose the season and can tick "Highlight".

import { useCallback, useEffect, useMemo, useState } from 'react';
import PageShell from '../components/PageShell.jsx';
import { api } from '../lib/api.js';
import { MEDIA, SITE } from '../config.js';
import '../archive.css';

// Past seasons shown on this page. Add a theme to show it under the season name, e.g. 7: 'Nebula'.
const PAST_SEASONS = [1, 2, 3, 4, 5, 6, 7, 8];
const SEASON_THEMES = { 1: '', 2: '', 3: '', 4: '', 5: '', 6: '', 7: '', 8: '' };
const PREVIEW_COUNT = 6; // items shown per season before "Show all"

const KIND_LABEL = { winner: 'Winner', video: 'Memory video', photo: 'Photo' };
const pad = (n) => String(n).padStart(2, '0');

function scrollToId(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function MediaThumb({ item, onOpen }) {
  if (item.kind === 'video') {
    return (
      <figure className="ps-item ps-video">
        <video src={item.file_url} controls preload="metadata" playsInline />
        <figcaption>
          <span>{item.title}</span>
          <small>{KIND_LABEL.video}</small>
        </figcaption>
      </figure>
    );
  }
  return (
    <button type="button" className={`ps-item${item.kind === 'winner' ? ' ps-winner' : ''}`} onClick={() => onOpen(item)}>
      <img src={item.file_url} alt={item.title} loading="lazy" decoding="async" />
      <span className="ps-caption">
        <span>{item.title}</span>
        <small>{KIND_LABEL[item.kind] || 'Photo'}</small>
      </span>
    </button>
  );
}

function SeasonSection({ season, items, onOpen }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? items : items.slice(0, PREVIEW_COUNT);
  const theme = SEASON_THEMES[season];

  return (
    <section className="ps-season" id={`season-${season}`} aria-labelledby={`season-${season}-title`}>
      <header className="ps-season-head">
        <span className="ps-num" aria-hidden="true">{pad(season)}</span>
        <div>
          <p className="eyebrow">Tremor</p>
          <h2 id={`season-${season}-title`} className="chrome-text">Season {season}</h2>
          {theme && <p className="ps-theme">{theme}</p>}
        </div>
        <span className="ps-count">{items.length ? `${items.length} memories` : 'Coming soon'}</span>
      </header>

      {items.length === 0 ? (
        <p className="ps-empty">Photos from Season {season} are being collected. Check back soon.</p>
      ) : (
        <>
          <div className="ps-grid">
            {shown.map((m) => (
              <MediaThumb key={m.id} item={m} onOpen={onOpen} />
            ))}
          </div>
          {items.length > PREVIEW_COUNT && (
            <div className="center">
              <button type="button" className="btn" onClick={() => setShowAll((v) => !v)}>
                {showAll ? 'Show less' : `Show all ${items.length}`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Lightbox({ list, index, onClose, onMove }) {
  const item = list[index];

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') onMove(1);
      if (e.key === 'ArrowLeft') onMove(-1);
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, onMove]);

  if (!item) return null;
  return (
    <div className="ps-lightbox" role="dialog" aria-modal="true" aria-label={item.title} onClick={onClose}>
      <figure onClick={(e) => e.stopPropagation()}>
        <img src={item.file_url} alt={item.title} />
        <figcaption>
          <b>{item.title}</b>
          <span>
            {item.season ? `Season ${item.season}` : ''}
            {item.year ? ` · ${item.year}` : ''}
          </span>
        </figcaption>
      </figure>
      {list.length > 1 && (
        <>
          <button type="button" className="ps-lb-nav prev" aria-label="Previous photo" onClick={(e) => { e.stopPropagation(); onMove(-1); }}>‹</button>
          <button type="button" className="ps-lb-nav next" aria-label="Next photo" onClick={(e) => { e.stopPropagation(); onMove(1); }}>›</button>
        </>
      )}
      <button type="button" className="ps-lb-close" aria-label="Close" onClick={onClose}>×</button>
    </div>
  );
}

export default function Archive() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewer, setViewer] = useState(null); // { list, index }
  const [active, setActive] = useState(PAST_SEASONS[PAST_SEASONS.length - 1]); // opens on the latest season

  useEffect(() => {
    api('/media')
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  const bySeason = useMemo(() => {
    const map = new Map(PAST_SEASONS.map((s) => [s, []]));
    for (const m of items) if (map.has(m.season)) map.get(m.season).push(m);
    return map;
  }, [items]);

  const highlights = useMemo(() => items.filter((m) => m.featured && m.kind !== 'video'), [items]);

  const open = useCallback((list, item) => {
    const photos = list.filter((m) => m.kind !== 'video');
    setViewer({ list: photos, index: Math.max(0, photos.findIndex((m) => m.id === item.id)) });
  }, []);
  const close = useCallback(() => setViewer(null), []);
  const move = useCallback(
    (step) => setViewer((v) => (v ? { ...v, index: (v.index + step + v.list.length) % v.list.length } : v)),
    []
  );

  return (
    <PageShell video={MEDIA.archive} className="archive">
      <section className="page-hero">
        <p className="eyebrow fade-up">Eight seasons of Tremor</p>
        <h1 className="chrome-text fade-up">Past Sessions</h1>
        <p className="lead fade-up">Every season, its memories and its winners. Pick a season to see its photos.</p>
      </section>

      {SITE.comingSoon?.archive && (
        <div className="coming-banner">
          <div>
            <strong>COMING SOON</strong>
            <p>Memory videos and winner photographs from every season are being gathered. Check back soon.</p>
          </div>
          <span className="badge">Coming soon</span>
        </div>
      )}

      <nav className="ps-nav" aria-label="Choose a season">
        {PAST_SEASONS.map((s) => (
          <button
            key={s}
            type="button"
            className={s === active ? 'active' : ''}
            aria-pressed={s === active}
            onClick={() => setActive(s)}
            data-track={`archive:season-${s}`}
          >
            <b>{pad(s)}</b>
            <span>Season {s}</span>
          </button>
        ))}
        <button type="button" className="ps-nav-hl" onClick={() => scrollToId('highlights')} data-track="archive:highlights">
          <b>★</b>
          <span>Highlights</span>
        </button>
      </nav>

      {loading ? (
        <p className="muted center">Loading memories…</p>
      ) : (
        <div className="ps-panel" key={active}>
          <SeasonSection season={active} items={bySeason.get(active)} onOpen={(item) => open(bySeason.get(active), item)} />
        </div>
      )}

      <section className="ps-highlights" id="highlights" aria-labelledby="highlights-title">
        <header className="page-hero">
          <p className="eyebrow">The best of eight seasons</p>
          <h2 id="highlights-title" className="chrome-text">Highlights</h2>
        </header>
        {highlights.length === 0 ? (
          <p className="ps-empty">Highlights will appear here soon.</p>
        ) : (
          <div className="hl-grid">
            {highlights.map((m, i) => (
              <button
                key={m.id}
                type="button"
                className={`hl-card hl-${i % 7}`}
                onClick={() => open(highlights, m)}
                aria-label={`Open ${m.title}`}
              >
                <img src={m.file_url} alt={m.title} loading="lazy" decoding="async" />
                <span className="hl-overlay">
                  {m.season && <small>Season {m.season}</small>}
                  <b>{m.title}</b>
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {viewer && <Lightbox list={viewer.list} index={viewer.index} onClose={close} onMove={move} />}
    </PageShell>
  );
}