import { useEffect, useRef } from 'react';
import { animate, stagger } from 'animejs';

// Words light up one by one as the text scrolls into view
export default function ScrollWords({ text, as: Tag = 'p', className = '' }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const words = el.querySelectorAll('.w');
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        animate(words, {
          opacity: [0.12, 1],
          translateY: [16, 0],
          delay: stagger(35),
          duration: 700,
          ease: 'outExpo'
        });
        io.disconnect();
      }
    }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [text]);

  return (
    <Tag ref={ref} className={`scroll-words ${className}`}>
      {text.split(' ').map((w, i) => (
        <span key={i} className="w">{w}&nbsp;</span>
      ))}
    </Tag>
  );
}
