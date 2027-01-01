import { useEffect, useRef } from 'react';

import { gutenbergCover } from './Cover.jsx';

const ROWS = [
  [844, 45, 16, 76, 12, 158, 1400, 105, 209, 46, 5230, 244, 155, 64, 514, 86],
  [1184, 74, 289, 14838, 10007, 27, 1260, 82, 78, 558, 2097, 503, 159, 696, 41],
];

// Two rows of covers that slide past each other as the page scrolls. Nothing moves by itself.
export default function CoverRiver() {
  const river = useRef(null);
  useEffect(() => {
    let waiting = false;
    function move() {
      waiting = false;
      const box = river.current?.getBoundingClientRect();
      if (box) river.current.style.setProperty('--past', (window.innerHeight - box.top) / (window.innerHeight + box.height));
    }
    function onScroll() {
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(move);
    }
    move();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <div className="river" ref={river} aria-hidden="true">
      {ROWS.map((ids, r) => (
        <div key={r} className="river-row">{ids.map(id => <img key={id} src={gutenbergCover(id)} alt="" loading="lazy" onError={event => event.target.remove()} />)}</div>
      ))}
    </div>
  );
}
