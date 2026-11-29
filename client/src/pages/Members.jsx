import { MEDIA } from '../config.js';
import PageShell from '../components/PageShell.jsx';
import CoreCommittee from '../components/CoreCommittee.jsx';

// /members -> the core committee roster. The Web Team is one of its departments (/members#web).
// The people are listed at the top of components/CoreCommittee.jsx.
const WORDS = ['Our', 'Backbone'];

export default function Members() {
  let n = 0; // running letter number, so the entrance and shine travel across both words

  return (
    <PageShell video={MEDIA.members} className="members">
      {/* Each letter is its own span for the hover ripple; styles are under ".bb-" in styles.css */}
      <section className="page-hero bb-hero">
        <h1 className="bb-title" aria-label="Our Backbone">
          {WORDS.map((word) => (
            <span className="bb-word" key={word} aria-hidden="true">
              {[...word].map((ch, i) => (
                <span className="bb-ch" key={i} style={{ '--i': n++ }}>{ch}</span>
              ))}
            </span>
          ))}
        </h1>
      </section>

      <CoreCommittee />
    </PageShell>
  );
}
