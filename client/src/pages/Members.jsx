import PageShell from '../components/PageShell.jsx';
import CoreCommittee from '../components/CoreCommittee.jsx';

// /members -> the core committee roster. The Web Team is one of its departments (/members#web).
// The people are listed at the top of components/CoreCommittee.jsx.
export default function Members() {
  return (
    // No video here: the background is the image images/download.jpg (see "MEMBERS" in styles.css)
    <PageShell className="members">
      {/* Same look as the big "Events" title on the Events page; styles are under ".bb-" in styles.css */}
      <section className="page-hero bb-hero">
        <h1 className="bb-title">
          <span className="chrome-text">Our Backbone</span>
        </h1>
      </section>

      <CoreCommittee />
    </PageShell>
  );
}
