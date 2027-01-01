import { useRef } from 'react';
import { Link } from 'react-router-dom';

import Cover from './Cover.jsx';
import Icon from './Icon.jsx';

// One shelf of ebooks that scrolls sideways.
export default function BookRow({ name, books }) {
  const row = useRef(null);
  const slide = by => row.current.scrollBy({ left: by * row.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <section className="row">
      <header>
        <h2>{name}</h2>
        <Link to={`/ebooks?topic=${encodeURIComponent(name)}`}>See all</Link>
        <button className="tool" onClick={() => slide(-1)}><Icon name="back" /><span className="hidden">Back along {name}</span></button>
        <button className="tool" onClick={() => slide(1)}><Icon name="next" /><span className="hidden">Further along {name}</span></button>
      </header>
      <ul ref={row}>
        {books.map(book => (
          <li key={book.id}>
            <Link className="tile" to={`/ebooks/${book.id}`}>
              <Cover {...book} image={book.cover} />
              <strong>{book.title}</strong>
              <span>{book.author}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
