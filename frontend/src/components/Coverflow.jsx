import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import Cover from './Cover.jsx';
import Icon from './Icon.jsx';

const NEXT_MS = 4200;
const SWIPE_PX = 40;

// Featured books on a turning stand. It moves by itself until somebody touches it.
export default function Coverflow({ books }) {
  const [now, setNow] = useState(0);
  const [held, setHeld] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [over, setOver] = useState(false);
  const from = useRef(null);
  const count = books.length;
  const turn = by => setNow(old => (old + by + count) % count);

  useEffect(() => {
    if (held || over) return undefined;
    const timer = setInterval(() => setNow(old => (old + 1) % count), NEXT_MS);
    return () => clearInterval(timer);
  }, [held, over, count]);

  const book = books[now];
  const choose = by => { setHeld(true); turn(by); };
  return (
    <div className="flow" onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)} onFocus={() => setOver(true)} onBlur={() => setOver(false)}>
      <div
        className="flow-stand"
        onPointerDown={e => { from.current = e.clientX; }}
        onPointerUp={e => {
          const moved = e.clientX - (from.current ?? e.clientX);
          if (Math.abs(moved) > SWIPE_PX) choose(moved < 0 ? 1 : -1);
        }}
      >
        {books.map((b, i) => {
          // The shortest way round, so the last book sits beside the first.
          let away = i - now;
          if (away > count / 2) away -= count;
          if (away < -count / 2) away += count;
          return (
            <div key={b.id} className="flow-book" style={{ '--away': away, '--far': Math.abs(away), zIndex: count - Math.abs(away), visibility: Math.abs(away) > 3 ? 'hidden' : undefined }} onClick={() => away && choose(away)}>
              <Cover {...b} image={b.cover} />
            </div>
          );
        })}
      </div>
      <div className="flow-foot">
        <button className="tool" onClick={() => choose(-1)}><Icon name="back" /><span className="hidden">Previous featured book</span></button>
        <p key={book.id}><strong>{book.title}</strong><span>{book.author}</span></p>
        <button className="tool" onClick={() => choose(1)}><Icon name="next" /><span className="hidden">Next featured book</span></button>
      </div>
      <div className="actions">
        <Link className="button gold" to={`/ebooks/${book.id}/read`}>Read now</Link>
        <Link className="button clear" to={`/ebooks/${book.id}`}>About this book</Link>
      </div>
    </div>
  );
}
