import { Link, useSearchParams } from 'react-router-dom';

import BookRow from '../components/BookRow.jsx';
import Cover from '../components/Cover.jsx';
import Notice from '../components/Notice.jsx';
import { useApi } from '../hooks.js';

const NUMBER = new Intl.NumberFormat('en-IN');

export default function Ebooks() {
  const [params, setParams] = useSearchParams();
  const shelves = useApi('ebooks/shelves').data;
  const searching = params.has('search') || params.has('topic');

  function submit(event) {
    event.preventDefault();
    const { search, topic } = Object.fromEntries(new FormData(event.target));
    setParams({ ...(search.trim() && { search: search.trim() }), ...(topic && { topic }) });
  }

  return (
    <main className="page">
      <h1>Ebooks</h1>
      <p className="lead">Free to open and read right here. No card, no due date, no account needed.</p>
      <form className="filters" role="search" onSubmit={submit} key={params.toString()}>
        <label>Title or author<input type="search" name="search" defaultValue={params.get('search') || ''} /></label>
        <label>
          Kind
          <select name="topic" defaultValue={params.get('topic') || ''}>
            <option value="">All kinds</option>
            {shelves?.map(s => <option key={s.name}>{s.name}</option>)}
          </select>
        </label>
        <button className="button">Search</button>
        {searching && <Link className="button quiet" to="/ebooks">Show the shelves</Link>}
      </form>
      {searching ? <Results key={params.toString()} /> : (
        <>
          {shelves?.map(s => <BookRow key={s.name} {...s} />)}
          <section className="more-books">
            <h2>Looking for something else?</h2>
            <p>These shelves are kept in the library itself. Search also covers the whole of Project Gutenberg.</p>
            <Link className="button quiet" to="/ebooks?search=">Browse everything</Link>
          </section>
        </>
      )}
    </main>
  );
}

function Results() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') || 1);
  const { data, error } = useApi(`ebooks?${params}`);
  const goTo = next => {
    setParams(old => ({ ...Object.fromEntries(old), page: next }));
    window.scrollTo(0, 0);
  };
  return (
    <>
      <Notice
        bad={error?.message}
        good={data?.source === 'built_in' && 'Project Gutenberg is not answering right now, so this shows the books kept in the library itself.'}
      />
      {!data && !error && <p role="status">Searching Project Gutenberg…</p>}
      {data && <p role="status">{data.count ? `${NUMBER.format(data.count)} ${data.count === 1 ? 'book' : 'books'} found` : 'Nothing found. Try the author’s last name.'}</p>}
      <ul className="grid">
        {data?.results.map(book => (
          <li key={book.id}>
            <Link className="tile" to={`/ebooks/${book.id}`}>
              <Cover {...book} image={book.cover} />
              <strong>{book.title}</strong>
              <span>{book.author}</span>
            </Link>
          </li>
        ))}
      </ul>
      {(page > 1 || data?.more) && (
        <div className="actions">
          <button className="button quiet" disabled={page <= 1} onClick={() => goTo(page - 1)}>Previous page</button>
          <button className="button quiet" disabled={!data?.more} onClick={() => goTo(page + 1)}>Next page</button>
        </div>
      )}
    </>
  );
}
