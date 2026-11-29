import { useRef } from 'react';

// Card that tilts in 3D toward the cursor and shows a metallic light sheen
export default function TiltCard({ as: Tag = 'article', className = '', children, ...rest }) {
  const ref = useRef(null);

  const onMove = (e) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty('--rx', `${-y * 10}deg`);
    el.style.setProperty('--ry', `${x * 12}deg`);
    el.style.setProperty('--sx', `${(x + 0.5) * 100}%`);
    el.style.setProperty('--sy', `${(y + 0.5) * 100}%`);
  };

  const onLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  };

  return (
    <Tag ref={ref} className={`tilt ${className}`} onMouseMove={onMove} onMouseLeave={onLeave} {...rest}>
      {children}
    </Tag>
  );
}
