import { Link, useLocation, useParams } from 'react-router-dom';

import BookStage from '../components/BookStage.jsx';
import Loading from '../components/Loading.jsx';
import Notice from '../components/Notice.jsx';
import { hours, readingTime } from '../format.js';
import { useApi } from '../hooks.js';
import { localPlace } from '../places.js';

export default function EbookPage() {
  const { id } = useParams();
  const { data, error } = useApi(`ebooks/${id}`);
  const seen = useLocation().state?.book; // the list already knew the title and the cover
  if (error) return <main className="page"><h1>This book did not open</h1><Notice bad={error.message} /><Link to="/ebooks">All ebooks</Link></main>;
  const book = data ?? seen;
  if (!book) return <main className="page"><Loading>Opening the book…</Loading></main>;

  const words = data?.chapters.reduce((sum, c) => sum + c.words, 0);
  const place = data?.place ?? localPlace('read', id);
  return (
    <main className="detail">
      <BookStage book={book} image={data ? data.cover : seen.image}>
        <h1>{book.title}</h1>
        <p className="by">{book.author}</p>
        <p className="lead">{data ? `${data.chapters.length} chapters, about ${readingTime(words)} of reading.` : '\u00a0'}</p>
        {place && <p className="reached"><span style={{ '--part': place.percent / 100 }} />{place.percent}% read</p>}
        <div className="actions">
          <Link className="button gold" to={`/ebooks/${id}/read`}>{place ? 'Continue reading' : 'Read now'}</Link>
          <Link className="button clear" to="/ebooks">All ebooks</Link>
        </div>
      </BookStage>
      <div className="detail-rest">
        <Recordings id={id} />
        <h2>Chapters</h2>
        {!data && <Loading>Opening the book…</Loading>}
        <ol className="chapters">
          {data?.chapters.map((c, i) => (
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
