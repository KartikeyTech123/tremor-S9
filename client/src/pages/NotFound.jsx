import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { startNotFoundScene } from '../lib/notFoundScene.js';

// Full-screen animated 404. The server also answers unknown addresses with a 404 status.
// The animation lives in lib/notFoundScene.js; the styles are under ".nf404" in styles.css.
export default function NotFound() {
  const bgRef = useRef(null);
  const fxRef = useRef(null);
  const codeRef = useRef(null);
  const stackRef = useRef(null);

  useEffect(() => {
    const stop = startNotFoundScene({
      bg: bgRef.current, fx: fxRef.current, codeEl: codeRef.current, stackEl: stackRef.current
    });
    document.body.classList.add('nf404-open'); // no page scroll behind the full-screen 404
    return () => {
      stop();
      document.body.classList.remove('nf404-open');
    };
  }, []);

  return (
    <div className="nf404">
      <canvas ref={bgRef} className="nf404-bg" aria-hidden="true" />

      <div className="nf404-main">
        <div className="nf404-stack" ref={stackRef}>
          <h1 className="nf404-code" ref={codeRef} aria-label="404 error">404</h1>
          <div className="nf404-label" aria-hidden="true">
            <span className="nf404-line" /><span className="nf404-word">Error</span><span className="nf404-line" />
          </div>
          <p className="nf404-sub">The page you’re looking for has eclipsed.</p>
        </div>
        <Link className="nf404-home" to="/" data-track="404:home"><span>Return home</span></Link>
      </div>

      <canvas ref={fxRef} className="nf404-fx" aria-hidden="true" />
    </div>
  );
}
