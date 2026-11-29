import { useEffect } from 'react';
import { useBackground } from '../lib/background.jsx';

// Each page tells the background layer which video to play.
export default function PageShell({ video, className = '', children }) {
  const { setVideo } = useBackground();

  useEffect(() => {
    setVideo(video || null);
    return () => setVideo(null);
  }, [video, setVideo]);

  return (
    <div className={`page-shell ${className}`}>
      <div className="page-inner">{children}</div>
    </div>
  );
}