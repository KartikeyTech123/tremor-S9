import { MEDIA } from '../config.js';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import PageShell from '../components/PageShell.jsx';
import TiltCard from '../components/TiltCard.jsx';
import { api } from '../lib/api.js';
import { fullTitle } from '../lib/auth.jsx';
import { SITE } from '../config.js';

const ROUTE_TEXT = {
  event: [],
  sponsor: ['Marketing HOD',]
};
export default function Contact() {
  const [params] = useSearchParams();
  const [kind, setKind] = useState(params.get('kind') === 'sponsor' ? 'sponsor' : 'event');
  const [members, setMembers] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', phone: '', org: '', subject: '', message: '' });
  const [status, setStatus] = useState({ type: '', text: '' });
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  // Spam protection: when the form was opened, and a hidden field only bots fill in
  const [openedAt] = useState(() => Date.now());
  const [website, setWebsite] = useState('');

  useEffect(() => { api('/members').then(setMembers).catch(() => {}); }, []);
  useEffect(() => { setKind(params.get('kind') === 'sponsor' ? 'sponsor' : 'event'); }, [params]);

  // Phone shown on the "Routed to" card for the selected kind of query
  const phone = kind === 'event'
    ? { label: 'PR Head of Department', number: SITE.eventsPhone }
    : { label: 'Sponsorships', number: SITE.sponsorPhone };

  const contacts = members.filter((m) => m.team === 'core' && m.email && ROUTE_TEXT[kind].includes(m.role));

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setStatus({ type: '', text: '' });
    try {
      const r = await api('/contact', { method: 'POST', body: { kind, ...form, website, opened_at: openedAt } });
      navigate('/thank-you', { state: { routedTo: r.routedTo, kind } });
    } catch (err) {
      setStatus({ type: 'err', text: err.message });
      setBusy(false);
    }
  };

  return (
    <PageShell video={MEDIA.contact} className="contact">
      <section className="page-hero">
        <p className="eyebrow fade-up">Get in touch</p>
        <h1 className="chrome-text fade-up">Contact Us</h1>
        <p className="lead">Have a question about an event, or want to partner with Tremor? Pick your query below and it goes straight to the team that can help.</p>
      </section>

      <div className="two-col">
        <div className="stack">
          <div className="radio-cards">
            <label className={`rc ${kind === 'event' ? 'on' : ''}`}>
              <input type="radio" name="kind" checked={kind === 'event'} onChange={() => setKind('event')} />
              <b>CL AND ACL</b><span>Event queries, rules and registration</span>
            </label>
            <label className={`rc ${kind === 'sponsor' ? 'on' : ''}`}>
              <input type="radio" name="kind" checked={kind === 'sponsor'} onChange={() => setKind('sponsor')} />
              <b>Sponsors</b><span>Packages, promotions and partnerships</span>
            </label>
          </div>

          <TiltCard className="glass">
            <span className="tag">Routed to</span>
            <h3>{kind === 'event' ? 'Event & CL And ACL' : 'Sponsorship enquiries'}</h3>
            <p className="muted">{ROUTE_TEXT[kind].map(fullTitle).join(' · ')}</p>
            {phone.number && (
              <p className="muted">
                {phone.label}: <a href={`tel:${phone.number.replace(/[^\d+]/g, '')}`}>{phone.number}</a>
              </p>
            )}
            {contacts.length > 0 && (
              <div className="contacts">
                {contacts.map((c) => <a key={c.id} href={`mailto:${c.email}`}><b>{fullTitle(c.role)}</b> {c.email}</a>)}
              </div>
            )}
          </TiltCard>

          <TiltCard className="glass">
            <h3>Direct</h3>
            <p className="muted"><a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a></p>
            <p className="muted small">{SITE.college}, {SITE.address}</p>
          </TiltCard>
        </div>

        <form className="glass form" onSubmit={submit} data-track="contact:form">
          <div className="grid2">
            <label>Full name<input required minLength={2} maxLength={80} value={form.name} onChange={set('name')} /></label>
            <label>Email<input required type="email" value={form.email} onChange={set('email')} /></label>
            <label>Phone<input type="tel" value={form.phone} onChange={set('phone')} /></label>
            <label>{kind === 'sponsor' ? 'Company' : 'College'}<input value={form.org} onChange={set('org')} /></label>
          </div>
          <label>Subject
            <select value={form.subject} onChange={set('subject')}>
              <option value="">Select a topic</option>
              {kind === 'event'
                ? ['Event registration', 'Event rules', 'Other event query'].map((o) => <option key={o}>{o}</option>)
                : ['Sponsorship package', 'Marketing collaboration', 'Stall or promotion', 'Other sponsor query'].map((o) => <option key={o}>{o}</option>)}
            </select>
          </label>
          <label>Message<textarea required minLength={5} maxLength={2000} rows={5} value={form.message} onChange={set('message')} /></label>
          {/* Honeypot: hidden from people and screen readers; bots fill it in and are ignored */}
          <div className="hp-field" aria-hidden="true">
            <label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
          </div>
          <p className="muted small">By sending this form you agree to our <Link to="/privacy">Privacy Policy</Link>.</p>
          <button className="btn primary" disabled={busy}>{busy ? 'Sending…' : 'Send message'}</button>
          {status.text && <p className={status.type === 'ok' ? 'status' : 'error'}>{status.text}</p>}
        </form>
      </div>
    </PageShell>
  );
}
