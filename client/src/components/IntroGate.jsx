import { MEDIA } from '../config.js';
import { useEffect, useState } from 'react';

// Plays the intro film (muted, no controls) when the website is opened (once per browser tab session).
export default function IntroGate({ children }) {
  const [done, setDone] = useState(() => {
    try { return sessionStorage.getItem('tremor_intro') === '1'; } catch { return false; }
  });

  const finish = () => {
    try { sessionStorage.setItem('tremor_intro', '1'); } catch { /* storage blocked */ }
    setDone(true);
  };

  // Safety: never leave the visitor stuck on the intro
  useEffect(() => {
    if (done) return undefined;
    const t = setTimeout(finish, 16000);
    return () => clearTimeout(t);
  }, [done]);

  if (done) return children;

  return (
    <div className="intro" role="dialog" aria-label="Opening film">
      <video
        className="intro-video"
        src={MEDIA.intro}
        autoPlay
        muted
        playsInline
        onEnded={finish}
        onError={finish}
      />
    </div>
  );
}
