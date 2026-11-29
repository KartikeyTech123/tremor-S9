import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { PageLink } from '../lib/launch.jsx';
import { MEDIA, SITE } from '../config.js';
import PageShell from '../components/PageShell.jsx';
import ScrollWords from '../components/ScrollWords.jsx';

const festDate = new Date(SITE.eventDate).toLocaleDateString('en-IN', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata'
});

// Edit the questions and answers here. Answers may contain links to other pages.
const FAQ = [
  ['What is Tremor?',
    <>Tremor is the flagship annual intercollegiate fest of the BMS department at {SITE.college}, Mumbai, with management, cultural and sports events. See the <PageLink to="/archive">archive</PageLink> for past seasons.</>],
  [`When and where is ${SITE.festName} ${SITE.edition}?`,
    <>Season 9 · ECLIPSE begins on {festDate} at {SITE.college}, {SITE.address.replace(/,\s*$/, '')}. The full schedule will be on the <PageLink to="/events">Events</PageLink> page.</>],
  ['Who can take part?',
    <>Students of any college can take part. Students register through their college’s contingent, managed by the college’s two representatives, the CL and the ACL.</>],
  ['How do I register for an event?',
    <>Your college’s CL or ACL <Link to="/signin">signs in to the college portal</Link>, adds each student and registers them for events. If you are a student, contact your college’s CL.</>],
  ['What is a CC code and how do we get one?',
    <>A CC code (contingent code, for example CC-07) is given to each college by Team Tremor. Your CL and ACL need it to create their logins. To get one, <Link to="/contact">contact us</Link>.</>],
  ['Which documents does each student need?',
    <>A copy of the student’s Aadhaar card (masked, if possible) and college ID card, as JPG, PNG or PDF, up to 5 MB each. Bring the college ID card to the venue too.</>],
  ['Where can I read the rules of each event?',
    <>Every event card on the <PageLink to="/events">Events</PageLink> page has its rules and regulations.</>],
  ['How can my company sponsor Tremor?',
    <>Send a sponsorship enquiry through the <Link to="/contact?kind=sponsor">contact form</Link>, and our Marketing team will get back to you. See our current <PageLink to="/sponsors">sponsors</PageLink>.</>],
  ['How is my personal data protected?',
    <>ID documents are stored privately and only seen by your college’s CL / ACL and the Tremor team that verifies them. Read the <Link to="/privacy">Privacy Policy</Link> and <Link to="/terms">Terms &amp; Conditions</Link>.</>],
  ['I have another question.',
    <>Write to us through the <Link to="/contact">Contact Us</Link> page or email <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.</>]
];

// Adds FAQ structured data so search engines can show the answers. Built from the
// rendered text, so the answers are only written once (above).
function useFaqSchema(ref) {
  useEffect(() => {
    if (!ref.current) return undefined;
    const items = [...ref.current.querySelectorAll('.faq-item')].map((el) => ({
      '@type': 'Question',
      name: el.querySelector('summary').textContent.trim(),
      acceptedAnswer: { '@type': 'Answer', text: el.querySelector('.faq-a').textContent.trim() }
    }));
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items });
    document.head.appendChild(script);
    return () => script.remove();
  }, [ref]);
}

export default function About() {
  const faqRef = useRef(null);
  useFaqSchema(faqRef);

  return (
    <PageShell video={MEDIA.about} className="about">
      <section className="page-hero">
        <p className="eyebrow fade-up">Our story</p>
        <h1 className="chrome-text fade-up">About Us</h1>
        <ScrollWords className="lead" text={`${SITE.festName} is the flagship annual intercollegiate festival hosted by the Department of Bachelor of Management Studies (BMS and BBA) at ${SITE.college}, in ${SITE.address}.`} />
      </section>

      {/* 1. About the college: crest on the left, text on the right */}
      <section className="block ab-split" id="college" aria-labelledby="ab-college-title">
        <div className="ab-media">
          <img src="/images/college-logo.png" alt="K.P.B. Hinduja College of Commerce crest" loading="lazy" />
        </div>
        <div className="ab-text">
          <h2 className="section-title chrome-text" id="ab-college-title">About Hinduja College</h2>
          <p>
            K.P.B Hinduja College of Commerce is a leading institution in Mumbai, known for its strong academic
            tradition and focus on preparing students for a changing world. With a wide range of programmes in
            commerce, management, and the liberal arts, the college encourages intellectual curiosity, practical
            learning, and personal growth. Its vibrant campus brings students together through clubs, cultural
            events, and community initiatives, helping them build the knowledge, confidence, and skills to shape
            their futures.
          </p>
        </div>
      </section>

      {/* 2. About Tremor: text on the left, round logo on the right */}
      <section className="block ab-split ab-split-flip" id="tremor" aria-labelledby="ab-tremor-title">
        <div className="ab-text">
          <h2 className="section-title chrome-text" id="ab-tremor-title">About Tremor</h2>
          <p>
            Tremor was born in 2018 with a vision to bring people together through a vibrant celebration of
            culture, creativity, and talent. Founded by BMS students Ronak Mulani and Gaurav Khatri, Tremor was
            created to build a legacy and give everyone a platform to express themselves, connect, and celebrate
            together.
          </p>
          <p>
            Over the years, Tremor has grown with every season, welcoming new ideas, fresh talent, and
            unforgettable moments. Now, Season 9 marks a new milestone. We’re raising the bar with a bigger
            celebration, more exciting experiences, and the same spirit that has brought our community together
            from the very beginning.
          </p>
          <p>
            Get ready for Tremor Season 9, a cultural extravaganza bigger, bolder, and more unforgettable than
            ever before.
          </p>
          <p className="muted about-more">
            Relive past seasons in the <PageLink to="/archive">archive</PageLink>, meet the <Link to="/members">core committee</Link>,
            or explore this year’s <PageLink to="/events">events</PageLink>.
          </p>
        </div>
        <div className="ab-media ab-media-round">
          <img src="/images/tremor-logo.png" alt={`${SITE.festName} ${SITE.edition} logo`} loading="lazy" />
        </div>
      </section>

      {/* 3. FAQ */}
      <section className="block" id="faq" aria-labelledby="faq-title" ref={faqRef}>
        <h2 className="section-title chrome-text" id="faq-title">Frequently asked questions</h2>
        <div className="faq">
          {FAQ.map(([q, a]) => (
            <details className="faq-item glass" key={q}>
              <summary>{q}</summary>
              <p className="faq-a">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </PageShell>
  );
}