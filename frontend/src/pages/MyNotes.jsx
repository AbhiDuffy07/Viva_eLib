import { Link } from 'react-router-dom';

import Notice from '../components/Notice.jsx';
import { useApi } from '../hooks.js';

export default function MyNotes() {
  const { data, error } = useApi('my-shelf');
  const highlights = data?.marks.filter(m => m.kind === 'highlight') ?? [];
  const books = Object.values(Object.groupBy(highlights, m => m.ebook_id));
  return (
    <main className="page">
      <h1>Highlights</h1>
      <Notice bad={error?.message} />
      {data && !books.length && <p className="lead">Select words while you read an ebook, and they are kept here. <Link to="/ebooks">Open an ebook</Link>.</p>}
      {books.map(marks => (
        <section key={marks[0].ebook_id} className="notes">
          <h2><Link to={`/ebooks/${marks[0].ebook_id}`}>{marks[0].book_title}</Link></h2>
          <ul>
            {marks.map(m => (
              <li key={m.id}>
                <blockquote>{m.quote}</blockquote>
                {m.note && <p>{m.note}</p>}
                <Link to={`/ebooks/${m.ebook_id}/read?part=${m.part}&paragraph=${m.paragraph}`}>Open this page</Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
