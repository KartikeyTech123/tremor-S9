// Past Sessions (/archive): the whole screen is a wall of photos from past seasons, row after row
// sliding from right to left without ever stopping. The photos sit dim; the one under the cursor
// lights up and comes forward, and clicking it opens it big (it grows out of the spot you clicked)
// while the rows keep running behind it. Esc, the × or a click outside the photo closes it.
// The rows keep moving even when the device asks for less motion, the same as the Events background.
// Photos come from Dashboard -> Past sessions (the ones ticked "Highlight" go first).
// Styles: ../archive.css (classes start with "ar-").

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import PageShell from '../components/PageShell.jsx';
import { api } from '../lib/api.js';
import { MEDIA } from '../config.js';
import '../archive.css';

const ROWS = 4;        // rows of sliding photos
const PER_ROW = 10;    // tiles in one copy of a row (each row is drawn twice so the loop has no gap)
const MAX_PHOTOS = 60;
const CLOSE_MS = 320;  // matches the closing animation in archive.css

// Spread the photos over the rows so neighbouring rows start on different photos.
// With no photos yet, the tiles are plain glowing panels.
function buildRows(items) {
  const photos = items.filter((m) => m.kind !== 'video' && m.file_url);
  const pool = [...photos.filter((m) => m.featured), ...photos.filter((m) => !m.featured)].slice(0, MAX_PHOTOS);
  const step = Math.max(1, Math.ceil(pool.length / ROWS));
  return Array.from({ length: ROWS }, (_, r) =>
    Array.from({ length: PER_ROW }, (_, i) => (pool.length ? pool[(r * step + i) % pool.length] : null))
  );
}

function Wall({ rows, onOpen }) {
  // The tiles never stop moving, so a photo is chosen the moment the button goes down:
  // by the time the button comes back up, a different photo may be under the cursor.
  const pick = (e, m) => {
    if (!m || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const r = e.currentTarget.getBoundingClientRect();
    onOpen(m, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
  };

  return createPortal(
    <div className="ar-wall" aria-hidden="true">
      <div className="ar-wall-rows">
        {rows.map((row, r) => (
          <div className={`ar-wall-row ar-wall-row-${r}`} key={r}>
            <div className="ar-wall-track">
              {[0, 1].map((copy) => row.map((m, i) => (
                <span
                  className={`ar-wall-tile${m ? '' : ' is-blank'}`}
                  key={`${copy}-${i}`}
                  onPointerDown={(e) => pick(e, m)}
                  onMouseDown={(e) => e.preventDefault()} // keeps focus on the opened photo's close button
                >
                  {m && <img src={m.file_url} alt="" decoding="async" draggable="false" />}
                </span>
              )))}
            </div>
          </div>
        ))}
      </div>
    </div>,
    document.body
  );
}

function Viewer({ photo, from, closing, onClose }) {
  const closeBtn = useRef(null);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    closeBtn.current?.focus({ preventScroll: true });
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // The photo starts small at the tile it came from and grows to the middle of the screen
  const origin = {
    '--fx': `${Math.round(from.x - window.innerWidth / 2)}px`,
    '--fy': `${Math.round(from.y - window.innerHeight / 2)}px`
  };

  return createPortal(
    <div
      className={`ar-view${closing ? ' is-closing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={photo.title || 'Photo'}
      onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onMouseDown={(e) => e.preventDefault()} // a press here must not pull focus off the close button
    >
      <figure className="ar-view-photo" style={origin}>
        <img src={photo.file_url} alt={photo.title || ''} draggable="false" />
      </figure>
      <button type="button" className="ar-view-x" aria-label="Close" onClick={onClose} ref={closeBtn}>&times;</button>
    </div>,
    document.body
  );
}

export default function Archive() {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(null); // { photo, from: {x, y} }
  const [closing, setClosing] = useState(false);
  const timer = useRef(0);

  useEffect(() => {
    api('/media').then(setItems).catch(() => setItems([]));
    return () => clearTimeout(timer.current);
  }, []);

  const rows = useMemo(() => buildRows(items), [items]);

  const show = useCallback((photo, from) => {
    clearTimeout(timer.current);
    setClosing(false);
    setOpen({ photo, from });
  }, []);

  const close = useCallback(() => {
    setClosing(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { setOpen(null); setClosing(false); }, CLOSE_MS);
  }, []);

  return (
    <PageShell video={MEDIA.archive} className="archive">
      <h1 className="ar-sr">Past Sessions</h1>
      <Wall rows={rows} onOpen={show} />
      {open && <Viewer key={open.photo.id + ':' + open.from.x} photo={open.photo} from={open.from} closing={closing} onClose={close} />}
    </PageShell>
  );
}
