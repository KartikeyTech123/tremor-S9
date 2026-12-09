import PageShell from '../components/PageShell.jsx';
import CoreCommittee from '../components/CoreCommittee.jsx';
import { MEDIA } from '../config.js';

// /members -> the core committee roster. The Web Team is one of its departments (/members#web).
// The people are listed at the top of components/CoreCommittee.jsx.
export default function Members() {
  return (
    // Background: the video videos/members-bg.mp4 (images/download.jpg is shown only if it cannot play)
    <PageShell video={MEDIA.members} className="members">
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
