import { Link } from 'react-router-dom';
import PageShell from '../components/PageShell.jsx';
import { SITE } from '../config.js';

// Plain-language privacy policy. Have the college review it before launch,
// and update SITE.legalUpdated in config.js whenever you change it.
export default function Privacy() {
  return (
    <PageShell className="legal">
      <section className="page-hero">
        <p className="eyebrow fade-up">Legal</p>
        <h1 className="chrome-text fade-up">Privacy Policy</h1>
        <p className="muted">Last updated: {SITE.legalUpdated}</p>
      </section>

      <article className="glass legal-body">
        <p>
          This website is run by the organising committee of {SITE.festName} {SITE.edition}, Department of
          Bachelor of Management Studies, {SITE.college}, {SITE.address} (“Tremor”, “we”). This policy explains what
          personal data we collect, why, and the choices you have. We follow India’s Digital Personal Data Protection
          Act, 2023.
        </p>

        <h2>1. What we collect</h2>
        <ul>
          <li><b>Contact form:</b> your name, email, and optionally phone, college or company, subject and message.</li>
          <li><b>College representative (CL / ACL) accounts:</b> name, email, college name and CC code. Passwords are stored only as a one-way hash; nobody can read them.</li>
          <li><b>Students registered by their college:</b> full name, and optionally phone, email, department, year and age; the events they are registered for; and a copy of their Aadhaar card and college ID card. Please upload a <b>masked Aadhaar</b> (first 8 digits hidden) where possible.</li>
          <li><b>Activity and security log:</b> pages opened, buttons clicked, sign-ins and failed sign-ins, with your IP address, device and browser type, and the time.</li>
          <li><b>Analytics:</b> Google Analytics collects anonymised usage data such as pages visited, approximate location and device type.</li>
        </ul>

        <h2>2. Why we use it</h2>
        <ul>
          <li>To answer your questions and run event registration.</li>
          <li>To verify that participants are genuine students (ID documents).</li>
          <li>To keep the site secure: detect password guessing, spam and misuse.</li>
          <li>To understand how the site is used and improve it (analytics).</li>
        </ul>
        <p>We do <b>not</b> sell your data, and we do not use it for advertising.</p>

        <h2>3. Who can see it</h2>
        <ul>
          <li>Contact messages: only the committee members responsible for that kind of query.</li>
          <li>Student details and ID documents: only that college’s own CL / ACL and Tremor’s Chairperson and PR Head of Department. ID documents are kept in a private folder that is never published on the web, and every view is logged.</li>
          <li>Our hosting and database providers, who store the data for us.</li>
          <li>Google, for analytics (Google Tag Manager and Google Analytics).</li>
          <li>Authorities, if the law requires it.</li>
        </ul>

        <h2>4. Cookies</h2>
        <table className="legal-table">
          <thead><tr><th>Name</th><th>Purpose</th><th>Lasts</th></tr></thead>
          <tbody>
            <tr><td data-label="Name">tremor_vid</td><td data-label="Purpose">Anonymous visitor ID to count visits</td><td data-label="Lasts">180 days</td></tr>
            <tr><td data-label="Name">tremor_csrf</td><td data-label="Purpose">Security: blocks forged requests from other sites</td><td data-label="Lasts">Until the browser closes</td></tr>
            <tr><td data-label="Name">tremor_session</td><td data-label="Purpose">Keeps Tremor team members signed in</td><td data-label="Lasts">Browser session, max 1 hour</td></tr>
            <tr><td data-label="Name">tremor_college</td><td data-label="Purpose">Keeps CL / ACL signed in</td><td data-label="Lasts">Browser session, max 4 hours</td></tr>
            <tr><td data-label="Name">_ga, _ga_*</td><td data-label="Purpose">Google Analytics: counts visits and pages viewed</td><td data-label="Lasts">Up to 2 years</td></tr>
          </tbody>
        </table>
        <p>
          Google Analytics is not used on the sign-in pages, the college portal or the staff dashboard. To stop it,
          block cookies for this site in your browser settings, or install Google’s Analytics opt-out browser add-on
          (tools.google.com/dlpage/gaoptout).
        </p>

        <h2>5. How long we keep it</h2>
        <p>
          Registration data, ID documents and contact messages are kept until the end of {SITE.festName} {SITE.edition} and
          deleted within 6 months after it, unless the law requires us to keep them longer. Security logs are kept for up to
          6 months.
        </p>

        <h2>6. How we protect it</h2>
        <p>
          Encrypted connections (HTTPS), hashed passwords, sign-in lockouts, rate limits, protection against forged
          requests and script injection, role-based access for every team member, and logging of every access to ID documents.
        </p>

        <h2>7. Your rights</h2>
        <p>
          You can ask us to show you, correct or delete your personal data, or withdraw your consent. Students can also ask
          their college’s CL / ACL to correct or remove their details. Email us at{' '}
          <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a> and we will reply within 30 days. If you are not
          satisfied, you can complain to the Data Protection Board of India.
        </p>

        <h2>8. Children</h2>
        <p>Tremor is for college students. Participants under 18 should register with the knowledge of a parent or guardian.</p>

        <h2>9. Changes</h2>
        <p>
          We will update this page if anything changes and show the new date at the top. See also our{' '}
          <Link to="/terms">Terms &amp; Conditions</Link>, or <Link to="/contact">contact us</Link> with any questions.
        </p>
      </article>
    </PageShell>
  );
}
