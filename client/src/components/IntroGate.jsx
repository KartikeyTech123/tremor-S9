import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { MEDIA } from '../config.js';

// Plays the intro film (muted, no controls) when the website is opened (once per browser tab session).
//
// The page itself loads BEHIND the film, so it is ready the moment the film ends. (Before, the page only
// started loading afterwards: visitors waited longer, and Google's speed test saw nothing but the film.)
// The big background videos wait for the film to finish: see useIntroPlaying().
const IntroCtx = createContext(false);
export const useIntroPlaying = () => useContext(IntroCtx);

// Phones get the smaller copy of the film
const FILM = window.matchMedia?.('(max-width: 900px)').matches && MEDIA.introMobile ? MEDIA.introMobile : MEDIA.intro;

const START_LIMIT = 5000;  // ms: if the film has not started by then (slow internet), go straight to the site
const TOTAL_LIMIT = 12000; // ms: never keep a visitor on the intro longer than this

export default function IntroGate({ children }) {
  const [done, setDone] = useState(() => {
    if (!MEDIA.intro || navigator.connection?.saveData) return true; // data saver on: no film
    try { return sessionStorage.getItem('tremor_intro') === '1'; } catch { return false; }
  });
  const film = useRef(null);

  const finish = useCallback(() => {
    try { sessionStorage.setItem('tremor_intro', '1'); } catch { /* storage blocked */ }
    setDone(true);
  }, []);

  useEffect(() => {
    if (done) return undefined;
    const el = film.current;
    let started = false;
    const onPlaying = () => { started = true; };
    el?.addEventListener('playing', onPlaying);
    // Autoplay refused (for example low-power mode on an iPhone): don't leave a black screen
    const p = el?.play();
    if (p && p.catch) p.catch((err) => { if (err?.name === 'NotAllowedError') finish(); });
    const a = setTimeout(() => { if (!started) finish(); }, START_LIMIT);
    const b = setTimeout(finish, TOTAL_LIMIT);
    document.documentElement.classList.add('intro-on'); // no scrolling behind the film (styles.css)
    return () => {
      el?.removeEventListener('playing', onPlaying);
      clearTimeout(a);
      clearTimeout(b);
      document.documentElement.classList.remove('intro-on');
    };
  }, [done, finish]);

  return (
    <IntroCtx.Provider value={!done}>
      {/* inert: nothing behind the film can be focused, clicked or read out until it ends */}
      <div className="intro-behind" inert={done ? undefined : ''}>{children}</div>
      {!done && (
        <div className="intro" role="dialog" aria-label="Opening film">
          <video ref={film} className="intro-video" src={FILM} autoPlay muted playsInline onEnded={finish} onError={finish} />
        </div>
      )}
    </IntroCtx.Provider>
  );
}
