import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import { clothFor, gutenbergCover } from './Cover.jsx';

// Real books from the ebook shelves. Written here so the first screen never waits for the server.
const BOOKS = [
  [2852, 'The Hound of the Baskervilles', 'Arthur Conan Doyle'],
  [120, 'Treasure Island', 'Robert Louis Stevenson'],
  [2226, 'Kim', 'Rudyard Kipling'],
  [1342, 'Pride and Prejudice', 'Jane Austen'],
  [1257, 'The Three Musketeers', 'Alexandre Dumas'],
  [113, 'The Secret Garden', 'Frances Hodgson Burnett'],
  [174, 'The Picture of Dorian Gray', 'Oscar Wilde'],
  [2591, 'Grimms’ Fairy Tales', 'The Brothers Grimm'],
  [345, 'Dracula', 'Bram Stoker'],
  [103, 'Around the World in Eighty Days', 'Jules Verne'],
  [62, 'A Princess of Mars', 'Edgar Rice Burroughs'],
  [1661, 'The Adventures of Sherlock Holmes', 'Arthur Conan Doyle'],
  [55, 'The Wonderful Wizard of Oz', 'L. Frank Baum'],
  [121, 'Northanger Abbey', 'Jane Austen'],
  [236, 'The Jungle Book', 'Rudyard Kipling'],
  [175, 'The Phantom of the Opera', 'Gaston Leroux'],
  [1597, 'Andersen’s Fairy Tales', 'Hans Christian Andersen'],
  [215, 'The Call of the Wild', 'Jack London'],
  [161, 'Sense and Sensibility', 'Jane Austen'],
  [8492, 'The King in Yellow', 'Robert W. Chambers'],
];
const NEXT_MS = 3400;
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// A shelf that hands you a book: one volume slides out and turns to show its cover, then the next.
// Pointing at a book picks that one. Pressing the picked book opens it.
export default function Shelf3D() {
  const [now, setNow] = useState(3);
  const [playing, setPlaying] = useState(() => !calm());
  const [held, setHeld] = useState(false); // the pointer or the keyboard is on the shelf
  const list = useRef(null);

  useEffect(() => {
    if (!playing || held) return undefined;
    const timer = setInterval(() => {
      // Small screens show fewer books, so only step through the ones that can be seen.
      const seen = [...list.current.children].filter(li => li.offsetParent).length;
      setNow(old => (old + 4) % seen);
    }, NEXT_MS);
    return () => clearInterval(timer);
  }, [playing, held]);

  const [, title, author] = BOOKS[now];
  return (
    <div className="shelf3d">
      <ul
        ref={list}
        aria-label="Ebooks you can open now"
        onPointerLeave={() => setHeld(false)}
        onFocus={() => setHeld(true)}
        onBlur={() => setHeld(false)}
      >
        {BOOKS.map(([id, name, by], i) => (
          <li key={id} className={i === now ? 'vol on' : 'vol'} style={{ '--tall': 0.8 + ((id * 7) % 20) / 100, '--thick': `${36 + (id % 5) * 5}px`, '--i': i }}>
            <Link
              to={`/ebooks/${id}`}
              aria-label={`${name}, ${by}`}
              onPointerEnter={event => {
                if (event.pointerType !== 'mouse') return;
                setHeld(true);
                setNow(i);
              }}
              onFocus={() => setNow(i)}
              onClick={event => {
                if (i === now) return;
                event.preventDefault(); // on a phone the first tap takes the book out
                setNow(i);
              }}
            >
              <span className={`vol-spine cloth-${clothFor(id)}`}><span>{name}</span></span>
              <span className={`vol-cover cloth-${clothFor(id)}`}><img src={gutenbergCover(id)} alt="" /></span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="shelf3d-foot">
        <p key={now}><strong>{title}</strong> {author}</p>
        <button className="link" onClick={() => setPlaying(old => !old)}>{playing ? 'Hold still' : 'Keep moving'}</button>
      </div>
    </div>
  );
}
