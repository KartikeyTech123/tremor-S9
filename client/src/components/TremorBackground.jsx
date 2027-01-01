import { useEffect } from 'react';

// The moving background of the Archive and Sponsors pages: <TremorBackground scene="archive" />
// or scene="sponsors". The script and its pictures live in client/public/tremor-bg/.
// Archive: a moon (or a ball of the season's photos) inside a dial that turns as the page scrolls.
// Sponsors: a crowd holds up its phones, and the lights rise into the sky and write each sponsor's logo.
export default function TremorBackground({ scene = 'archive' }) {
  useEffect(() => {
    if (customElements.get('tremor-bg') || document.querySelector('script[data-tremor-bg]')) return;
    const s = document.createElement('script');
    s.src = '/tremor-bg/tremor-bg.js?v=2'; // browsers keep it for a day: raise the number when the script changes
    s.dataset.tremorBg = '';
    document.head.appendChild(s);
  }, []);
  return <tremor-bg scene={scene} />;
}
