import { useState } from 'react';
import { Link } from 'react-router-dom';
import { analyticsEnabled, getConsent, setConsent } from '../lib/analytics.js';

// Asks once before Google Analytics loads. Shown only when an analytics ID is configured.
export default function ConsentBanner() {
  const [open, setOpen] = useState(() => analyticsEnabled() && !getConsent());
  if (!open) return null;

  const choose = (value) => {
    setConsent(value);
    setOpen(false);
  };

  return (
    <div className="consent glass" role="dialog" aria-live="polite" aria-label="Cookie notice">
      <p>
        We use Google Analytics cookies to count visits and improve the site. They load only if you accept.
        Read our <Link to="/privacy">Privacy Policy</Link>.
      </p>
      <div className="consent-actions">
        <button type="button" className="btn" onClick={() => choose('denied')} data-track="consent:decline">Decline</button>
        <button type="button" className="btn primary" onClick={() => choose('granted')} data-track="consent:accept">Accept</button>
      </div>
    </div>
  );
}
