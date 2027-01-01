import { Link } from 'react-router-dom';

import { clothFor } from '../components/Cover.jsx';
import Story from '../components/Story.jsx';
import { useAuth } from '../auth.jsx';
import { useApi } from '../hooks.js';

export default function Home() {
  const { user } = useAuth();
  const { data } = useApi('books');

  return (
    <main className="home">
      <section className="hero">
        <div className="hero-text">
          <h1>Every book has a next reader.</h1>
          <p>Borrow it, pass it on, and the library remembers who is waiting.</p>
          <div className="actions">
            <Link className="button" to="/books">Browse the books</Link>
            <Link className="button quiet" to="/ebooks">Read free ebooks</Link>
          </div>
        </div>
        {/* Every spine is a real book from the database. */}
        <ul className="shelf" aria-label="Books on the shelf">
          {data?.results.map(book => (
            <li key={book.id} style={{ '--tall': `${74 + ((book.id * 37) % 24)}%`, '--wide': 1 + ((book.id * 13) % 5) / 6 }}>
              <Link className={`spine cloth-${clothFor(book.id)}`} to={`/books/${book.id}`} title={`${book.title}, ${book.author}`}>
                <span>{book.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <Story />

      <section className="roles">
        <h2>Three people keep it moving</h2>
        <dl>
          <div>
            <dt>The member</dt>
            <dd>Borrows up to three books, joins queues and sees every due date in one place.</dd>
          </div>
          <div>
            <dt>The librarian</dt>
            <dd>Takes returns, adds books and copies. Late fees work themselves out at ₹2 a day.</dd>
          </div>
          <div>
            <dt>The admin</dt>
            <dd>Sees what is borrowed most, what is late, and decides who works at the desk.</dd>
          </div>
        </dl>
      </section>

      <section className="closing">
        <h2>Can’t wait for your turn?</h2>
        <p>Thousands of older books are free to read right now, from Project Gutenberg.</p>
        <div className="actions">
          <Link className="button light" to="/ebooks">Read free ebooks</Link>
          {!user && <Link className="button clear" to="/sign-up">Create an account</Link>}
        </div>
      </section>
    </main>
  );
}
