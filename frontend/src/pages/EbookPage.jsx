import { Link, useParams } from 'react-router-dom';

import Cover from '../components/Cover.jsx';
import Notice from '../components/Notice.jsx';
import { hours, readingTime } from '../format.js';
import { useApi } from '../hooks.js';
import { localPlace } from '../places.js';

export default function EbookPage() {
  const { id } = useParams();
  const { data: book, error } = useApi(`ebooks/${id}`);
  if (error) return <main className="page"><h1>This book did not open</h1><Notice bad={error.message} /><Link to="/ebooks">All ebooks</Link></main>;
  if (!book) return <main className="page"><p role="status">Opening the book…</p></main>;

  const words = book.chapters.reduce((sum, c) => sum + c.words, 0);
  const place = book.place ?? localPlace('read', book.id);
  return (
    <main className="page book-page">
      <Cover {...book} image={book.cover} />
      <div>
        <h1>{book.title}</h1>
        <p className="by">{book.author}</p>
        <p className="lead">{book.chapters.length} chapters, about {readingTime(words)} of reading.</p>
        {place && <p className="reached"><span style={{ '--part': place.percent / 100 }} />{place.percent}% read</p>}
        <div className="actions">
          <Link className="button" to={`/ebooks/${id}/read`}>{place ? 'Continue reading' : 'Read now'}</Link>
          <Link className="button quiet" to="/ebooks">All ebooks</Link>
        </div>
        <Recordings id={id} />
        <h2>Chapters</h2>
        <ol className="chapters">
          {book.chapters.map((c, i) => (
            <li key={i}><Link to={`/ebooks/${id}/read?part=${i}`}><span>{c.title}</span><span>{readingTime(c.words)}</span></Link></li>
          ))}
        </ol>
      </div>
    </main>
  );
}

function Recordings({ id }) {
  const { data } = useApi(`ebooks/${id}/recordings`);
  if (!data?.length) return null; // the reader can still read it aloud
  return (
    <>
      <h2>Listen to it</h2>
      <ul className="recordings">
        {data.map(r => <li key={r.id}><Link to={`/audiobooks/${r.id}`}>{r.title}</Link><span>{hours(r.seconds)}</span></li>)}
      </ul>
    </>
  );
}
