import { animate, stagger } from 'animejs';

// Grid items fly in one after another when the grid scrolls into view
export function revealItems(container, selector = '.tile') {
  const items = container.querySelectorAll(selector);
  items.forEach((el) => { el.style.opacity = '0'; });
  const io = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    animate(items, {
      opacity: [0, 1],
      translateY: [70, 0],
      scale: [0.94, 1],
      delay: stagger(110),
      duration: 1000,
      ease: 'outExpo'
    });
    io.disconnect();
  }, { threshold: 0.12 });
  io.observe(container);
  return () => io.disconnect();
}
