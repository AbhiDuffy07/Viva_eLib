import { Link, useNavigate } from 'react-router-dom';

import Cover from './Cover.jsx';

const ARRIVES_WITHIN_MS = 500;

// Waits until the book's own page has drawn its big cover.
async function arrived() {
  for (let waited = 0; waited < ARRIVES_WITHIN_MS && !document.querySelector('.big-cover'); waited += 16) {
    await new Promise(next => setTimeout(next, 16));
  }
}

// A book in a list. Pressing it flies the cover into the book's page, where the browser can do that.
export function Tile({ to, book, image, children }) {
  const navigate = useNavigate();
  function open(event) {
    const plain = event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!plain || calm || !document.startViewTransition) return; // the ordinary link does its job
    event.preventDefault();
    const cover = event.currentTarget.querySelector('.cover');
    cover.style.viewTransitionName = 'book';
    document.startViewTransition(() => {
      cover.style.viewTransitionName = '';
      navigate(to, { state: { book: { ...book, image } } });
      return arrived();
    });
  }
  return (
    <Link className="tile" to={to} onClick={open}>
      <Cover {...book} image={image} />
      <strong>{book.title}</strong>
      <span>{book.author}</span>
      {children}
    </Link>
  );
}

// Books stand up one after another when they arrive.
export function BookGrid({ books, square, to, children }) {
  return (
    <ul className={square ? 'grid square' : 'grid'}>
      {books?.map((book, i) => (
        <li key={book.id} style={{ '--i': Math.min(i, 16) }}>
          <Tile to={to(book)} book={book} image={book.cover}>{children?.(book)}</Tile>
        </li>
      ))}
    </ul>
  );
}
