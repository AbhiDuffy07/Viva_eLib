import { useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';

import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import Cover from '../components/Cover.jsx';
import LibraryCard from '../components/LibraryCard.jsx';
import Notice from '../components/Notice.jsx';
import { useApi } from '../hooks.js';

function availability(book) {
  if (book.free_copies > 0) return `${book.free_copies} of ${book.total_copies} free`;
  return book.waiting ? `All out, ${book.waiting} waiting` : 'All out';
}

// One library: join it, then look through the printed books in that building.
export default function Books() {
  const { id } = useParams();
  const library = useApi(`libraries/${id}`);
  // The search lives in the address bar, so a search can be shared or bookmarked.
  const [params, setParams] = useSearchParams();
  const { data, error } = useApi(`books?library=${id}&${params}`);
  const genres = useApi(`genres?library=${id}`).data;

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

  if (library.error) return <main className="page"><Notice bad={library.error.message} /><Link to="/libraries">All libraries</Link></main>;
  return (
    <main className="page">
      <div className="library-head">
        <div>
          <h1>{library.data?.name ?? '…'}</h1>
          <p className="lead">{library.data && [library.data.address, library.data.city].filter(Boolean).join(', ')}</p>
        </div>
        <Card library={id} />
      </div>
      <h2>Books in this library</h2>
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

// The reader's card for this library, or a way to get one.
function Card({ library }) {
  const { user, ready } = useAuth();
  const { pathname } = useLocation();
  if (!ready) return null;
  if (!user) return <Link className="button" to="/sign-in" state={{ from: pathname }}>Sign in to join</Link>;
  return <MyCard library={library} />;
}

function MyCard({ library }) {
  const { user } = useAuth();
  const { data, reload } = useApi('my-cards');
  const [error, setError] = useState(null);
  const card = data?.find(c => String(c.library) === library);
  const join = () => api(`libraries/${library}/join`, { method: 'POST' }).then(reload, problem => setError(problem.message));
  if (!data) return null;
  if (!card) return <div><button className="button" onClick={join}>Join this library</button><Notice bad={error} /></div>;
  return <LibraryCard card={card} name={user.first_name || user.username} />;
}
