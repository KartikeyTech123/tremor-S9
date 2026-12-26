'use client';
import { useEffect } from 'react';

// <TremorBackground scene="archive" />  or  <TremorBackground scene="sponsors" />
// Needs the tremor-bg folder inside your site's public folder.
export default function TremorBackground({ scene = 'archive' }) {
  useEffect(() => {
    if (customElements.get('tremor-bg') || document.querySelector('script[data-tremor-bg]')) return;
    const s = document.createElement('script');
    s.src = '/tremor-bg/tremor-bg.js';
    s.dataset.tremorBg = '';
    document.head.appendChild(s);
  }, []);
  return <tremor-bg scene={scene} />;
}
