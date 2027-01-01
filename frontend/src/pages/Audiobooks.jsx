import { Link, useSearchParams } from 'react-router-dom';

import Cover from '../components/Cover.jsx';
import { hours } from '../format.js';
import { useApi } from '../hooks.js';

const AUTHORS = ['Arthur Conan Doyle', 'Jane Austen', 'H. G. Wells', 'Jules Verne', 'Mark Twain', 'Charles Dickens', 'Rabindranath Tagore', 'Edgar Allan Poe'];

export default function Audiobooks() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') || 1);
  const { data, error } = useApi(`audiobooks?${params}`);
  const goTo = next => {
    setParams(old => ({ ...Object.fromEntries(old), page: next }));
    window.scrollTo(0, 0);
  };
  function submit(event) {
    event.preventDefault();
    const search = new FormData(event.target).get('search').trim();
    setParams(search ? { search } : {});
  }

  return (
    <main className="page">
      <h1>Audiobooks</h1>
      <p className="lead">Read by volunteers at LibriVox. Free to play, and no account needed.</p>
      <form className="filters" role="search" onSubmit={submit} key={params.get('search')}>
        <label>Title or author<input type="search" name="search" defaultValue={params.get('search') || ''} /></label>
        <button className="button">Search</button>
      </form>
      <ul className="chips">
        {AUTHORS.map(a => <li key={a}><Link aria-current={params.get('search') === a || undefined} to={`/audiobooks?search=${encodeURIComponent(a)}`}>{a}</Link></li>)}
      </ul>
      {error && (
        <div className="notice bad" role="alert">
          <p>{error.message}</p>
          <Link to="/ebooks">Open an ebook and press Read aloud</Link>
        </div>
      )}
      {!data && !error && <p role="status">Asking LibriVox…</p>}
      {data?.results.length === 0 && <p role="status">Nothing found. Try the author’s last name.</p>}
      {!error && (
        <ul className="grid square">
          {data?.results.map(book => (
            <li key={book.id}>
              <Link className="tile" to={`/audiobooks/${book.id}`}>
                <Cover {...book} image={book.cover} />
                <strong>{book.title}</strong>
                <span>{book.author}</span>
                <span>{hours(book.seconds)}{book.language !== 'English' && `, ${book.language}`}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {(page > 1 || data?.more) && (
        <div className="actions">
          <button className="button quiet" disabled={page <= 1} onClick={() => goTo(page - 1)}>Previous page</button>
          <button className="button quiet" disabled={!data?.more} onClick={() => goTo(page + 1)}>Next page</button>
        </div>
      )}
    </main>
  );
}
