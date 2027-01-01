import { Link } from 'react-router-dom';

import { clothFor } from '../components/Cover.jsx';
import Story from '../components/Story.jsx';
import { useAuth } from '../auth.jsx';
import { useApi } from '../hooks.js';

export default function Home() {
  const { user } = useAuth();
  const { data } = useApi('books');
  // Two libraries can own the same title. One spine is enough here.
  const spines = data && [...new Map(data.results.map(b => [b.title, b])).values()];

  return (
    <main className="home">
      <section className="hero">
        <div className="hero-text">
          <h1>Every book has a next reader.</h1>
          <p>Join your library online and borrow its printed books. Or open a free ebook or audiobook right now.</p>
          <div className="actions">
            <Link className="button" to="/libraries">Find your library</Link>
            <Link className="button quiet" to="/ebooks">Read and listen</Link>
          </div>
        </div>
        {/* Every spine is a real book from the database. */}
        <ul className="shelf" aria-label="Books on the shelf">
          {spines?.map(book => (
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
            <dd>Joins a library in one press, borrows up to three of its books and sees every due date.</dd>
          </div>
          <div>
            <dt>The librarian</dt>
            <dd>Lends by card number, takes returns and loads the book list. Late fees work themselves out at ₹2 a day.</dd>
          </div>
          <div>
            <dt>The admin</dt>
            <dd>Sees what is borrowed most, what is late, and decides who works at the desk.</dd>
          </div>
        </dl>
      </section>

      <section className="closing">
        <h2>And a reading room that never closes</h2>
        <p>Separate from the printed books: free ebooks with bookmarks, highlights and your own page settings, and audiobooks that keep playing while you look around.</p>
        <div className="actions">
          <Link className="button light" to="/ebooks">Open an ebook</Link>
          <Link className="button clear" to="/audiobooks">Play an audiobook</Link>
          {!user && <Link className="button clear" to="/sign-up">Create an account</Link>}
        </div>
      </section>
    </main>
  );
}
