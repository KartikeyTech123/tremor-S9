import { useEffect, useRef, useState } from 'react';
import { useBackground } from '../lib/background.jsx';
import { useIntroPlaying } from './IntroGate.jsx';

// One fixed background video behind every page. It sits outside the animated page
// wrapper, so page transitions cannot hide it.
export default function BackgroundVideo() {
  const { video } = useBackground();
  const intro = useIntroPlaying(); // wait for the opening film, so the two don't compete for the connection
  const ref = useRef(null);
  const [failed, setFailed] = useState(false);
  const saveData = navigator.connection?.saveData;

  // A new page starts with its own video again
  useEffect(() => { setFailed(false); }, [video]);

  // Start playback explicitly (muted), because autoplay alone can leave a black frame
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.muted = true;
    const p = el.play();
    if (p && p.catch) p.catch(() => {});
  }, [video, failed, intro]);

  if (!video || failed || saveData || intro) {
    return <div className="bg-fallback" aria-hidden="true" />;
  }

  return (
    <>
      <video
        key={video}
        ref={ref}
        className="bg-video"
        src={video}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        onError={() => setFailed(true)}
      />
      <div className="bg-veil" aria-hidden="true" />
    </>
  );
}