// client/src/components/StudentDocs.jsx
// "Aadhaar" and "College ID" buttons for a student, and the viewer that opens when one is clicked.
// Used on the CL / ACL dashboard and on the staff "Colleges & contingents" tab.
//   baseUrl: "/api/college/students/12/docs" or "/api/staff/contingent/students/12/docs"
//   student: needs aadhaar_type and college_id_type ("jpg" | "png" | "pdf" | null)

import { useEffect, useState } from 'react';

const KINDS = [
  { kind: 'aadhaar', label: 'Aadhaar' },
  { kind: 'college_id', label: 'College ID' }
];

function Viewer({ url, title, isPdf, onClose }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 1000, display: 'grid', placeItems: 'center',
        padding: '4vh 4vw', background: 'rgba(0,0,0,.88)', backdropFilter: 'blur(4px)'
      }}
    >
      <div onClick={(e) => e.stopPropagation()} className="glass panel" style={{ maxWidth: '92vw', maxHeight: '92vh', overflow: 'auto', textAlign: 'center' }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <b>{title}</b>
          <div className="row">
            <a className="btn" href={url} target="_blank" rel="noopener noreferrer">Open in new tab</a>
            <button type="button" className="btn" onClick={onClose}>Close</button>
          </div>
        </div>
        {isPdf ? (
          <p className="muted">This file is a PDF. Use “Open in new tab” to view it.</p>
        ) : failed ? (
          <p className="error">Could not load this file. Please refresh the page and try again.</p>
        ) : (
          <img src={url} alt={title} onError={() => setFailed(true)}
            style={{ maxWidth: '86vw', maxHeight: '74vh', objectFit: 'contain', borderRadius: 10 }} />
        )}
      </div>
    </div>
  );
}

export default function StudentDocs({ baseUrl, student }) {
  const [open, setOpen] = useState(null); // { url, title, isPdf }
  return (
    <>
      <div style={{ display: 'flex', gap: 6 }}>
        {KINDS.map(({ kind, label }) => {
          const type = student[`${kind}_type`];
          return type ? (
            <button
              key={kind}
              type="button"
              className="btn"
              onClick={() =>
                setOpen({ url: `${baseUrl}/${kind}`, title: `${student.full_name} · ${label}`, isPdf: type === 'pdf' })
              }
            >
              {label}
            </button>
          ) : (
            <span key={kind} className="muted small" title={`${label} not uploaded`}>No {label}</span>
          );
        })}
      </div>
      {open && <Viewer {...open} onClose={() => setOpen(null)} />}
    </>
  );
}

