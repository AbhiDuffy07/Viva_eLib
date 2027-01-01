import { Link, useSearchParams } from 'react-router-dom';

import Cover from '../components/Cover.jsx';
import Notice from '../components/Notice.jsx';
import { useApi } from '../hooks.js';

function availability(book) {
  if (book.free_copies > 0) return `${book.free_copies} of ${book.total_copies} free`;
  return book.waiting ? `All out, ${book.waiting} waiting` : 'All out';
}

export default function Books() {
  // The search lives in the address bar, so a search can be shared or bookmarked.
  const [params, setParams] = useSearchParams();
  const { data, error } = useApi(`books?${params}`);
  const genres = useApi('genres').data;

  function change(name, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    next.delete('page');
    setParams(next, { replace: true });
  }
  function goTo(page) {
    const next = new URLSearchParams(params);
    next.set('page', page);
    setParams(next);
    window.scrollTo(0, 0);
  }
  const page = Number(params.get('page') || 1);

  return (
    <main className="page">
      <h1>Books</h1>
      <form className="filters" role="search" onSubmit={e => e.preventDefault()}>
        <label>
          Title or author
          <input type="search" value={params.get('search') || ''} onChange={e => change('search', e.target.value)} />
        </label>
        <label>
          Kind
          <select value={params.get('genre') || ''} onChange={e => change('genre', e.target.value)}>
            <option value="">All kinds</option>
            {genres?.map(g => <option key={g}>{g}</option>)}
          </select>
        </label>
      </form>
      <Notice bad={error?.message} />
      {data?.count === 0 && <p>No book matches that. Try fewer letters, or another kind.</p>}
      <ul className="grid">
        {data?.results.map(book => (
          <li key={book.id}>
            <Link to={`/books/${book.id}`} className="tile">
              <Cover {...book} />
              <strong>{book.title}</strong>
              <span>{book.author}</span>
              <span className={book.free_copies ? 'free' : 'out'}>{availability(book)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {(data?.previous || data?.next) && (
        <div className="actions">
          <button className="button quiet" disabled={!data.previous} onClick={() => goTo(page - 1)}>Previous page</button>
          <button className="button quiet" disabled={!data.next} onClick={() => goTo(page + 1)}>Next page</button>
        </div>
      )}
    </main>
  );
}
