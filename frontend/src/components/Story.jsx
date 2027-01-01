import { useRef } from 'react';

import { useScrollProgress } from '../hooks.js';

// The life of one copy, told while you scroll. The book opens and closes with the scroll
// position, and the slip inside it fills up. This is what the queue in services.py really does.
const CHAPTERS = [
  { title: 'It waits on the shelf', text: 'One copy of Dune. Anyone can look. Members can borrow it for 14 days.' },
  { title: 'Asha takes it home', text: 'The due date goes on the slip. For everyone else, no copy is free now.' },
  { title: 'Ravi joins the queue', text: 'He is first in line. Nobody can jump ahead of him, even if they click faster.' },
  { title: 'It comes back, and moves on', text: 'The librarian takes the return. The copy is kept for Ravi for 2 days, and he gets an email.' },
];

const dateIn = days =>
  new Date(Date.now() + days * 86_400_000).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
const between = (value, from, to) => Math.min(1, Math.max(0, (value - from) / (to - from)));

export default function Story() {
  const section = useRef(null);
  const progress = useScrollProgress(section);
  const chapter = Math.min(CHAPTERS.length - 1, Math.floor(progress * CHAPTERS.length));
  const open = between(progress, 0.14, 0.3) - between(progress, 0.93, 1);

  return (
    <section className="story" ref={section} aria-labelledby="story-title">
      <div className="story-stage" aria-hidden="true">
        <div className="book" style={{ '--open': open }}>
          <div className="book-back" />
          <div className="slip">
            <strong>Date due</strong>
            <ol>
              <li><span className={chapter >= 1 ? 'stamp on' : 'stamp'}>{dateIn(14)}</span></li>
              <li><span className={chapter >= 3 ? 'stamp on returned' : 'stamp'}>Returned</span></li>
              <li />
              <li />
            </ol>
            <p className={chapter >= 2 ? 'next-reader on' : 'next-reader'}>
              {chapter >= 3 ? 'Kept for Ravi' : 'Next: Ravi'}
            </p>
          </div>
          <div className="book-turn">
            <div className="book-front">
              <span className="cover-title">Dune</span>
              <span className="cover-author">Frank Herbert</span>
            </div>
            <div className="book-inside" />
          </div>
        </div>
      </div>
      <div className="story-text">
        <h2 id="story-title">The life of one copy</h2>
        <ol>
          {CHAPTERS.map((c, i) => (
            <li key={c.title} className={i === chapter ? 'chapter now' : 'chapter'}>
              <h3>{c.title}</h3>
              <p>{c.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
