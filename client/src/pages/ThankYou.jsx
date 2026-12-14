import { Link, useLocation } from 'react-router-dom';
import PageShell from '../components/PageShell.jsx';
import { fullTitle } from '../lib/auth.jsx';
import { PageLink, isLive } from '../lib/launch.jsx';

// Shown after the contact form is sent. Contact.jsx passes who the message went to.
export default function ThankYou() {
  const { state } = useLocation();
  const routedTo = Array.isArray(state?.routedTo) ? state.routedTo : [];
  const isSponsor = state?.kind === 'sponsor';

  return (
    <PageShell className="thankyou">
      <section className="page-hero center">
        <p className="eyebrow fade-up">Message received</p>
        <h1 className="chrome-text fade-up">Thank you</h1>
        <p className="lead">
          {routedTo.length
            ? <>Your message has been sent to: <strong>{routedTo.map(fullTitle).join(', ')}</strong>.</>
            : 'Your message has reached the Tremor team.'}
          {' '}We usually reply by email within 2 to 3 working days.
        </p>
        <div className="ty-actions">
          <Link className="btn primary" to="/" data-track="thanks:home">Back to home</Link>
          {isSponsor && isLive('/sponsors')
            ? <PageLink className="btn" to="/sponsors" data-track="thanks:sponsors">See our sponsors</PageLink>
            : <Link className="btn" to="/events" data-track="thanks:events">Explore events</Link>}
          <Link className="btn" to="/about#faq" data-track="thanks:faq">Read the FAQ</Link>
        </div>
      </section>
    </PageShell>
  );
}
