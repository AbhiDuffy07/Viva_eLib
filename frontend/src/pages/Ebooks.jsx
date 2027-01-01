import { Link, useSearchParams } from 'react-router-dom';

import BookRow from '../components/BookRow.jsx';
import Coverflow from '../components/Coverflow.jsx';
import Loading from '../components/Loading.jsx';
import Notice from '../components/Notice.jsx';
import { BookGrid } from '../components/Tile.jsx';
import { useApi } from '../hooks.js';

const FEATURED = [1342, 2852, 120, 174, 62, 113, 2226, 175, 1257];
const NUMBER = new Intl.NumberFormat('en-IN');

export default function Ebooks() {
  const [params, setParams] = useSearchParams();
  const shelves = useApi('ebooks/shelves').data;
  const searching = params.has('search') || params.has('topic');

  const all = shelves?.flatMap(s => s.books) ?? [];
  const featured = FEATURED.map(id => all.find(b => b.id === id)).filter(Boolean);

  function submit(event) {
    event.preventDefault();
    const { search, topic } = Object.fromEntries(new FormData(event.target));
    setParams({ ...(search.trim() && { search: search.trim() }), ...(topic && { topic }) });
  }

  return (
    <main className="page">
      <div className={searching ? 'banner' : 'banner tall'}>
        <div>
          <h1>Ebooks</h1>
          <p className="lead">Free to open and read right here. No card, no due date, no account needed.</p>
        </div>
        {!searching && featured.length > 0 && <Coverflow books={featured} />}
      </div>
      <form className="filters" role="search" onSubmit={submit} key={`${params} ${!!shelves}`}>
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
            <p>These shelves open even without internet. Search covers all of Project Gutenberg, more than 77,000 books.</p>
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
      <Notice bad={error?.message} />
      {!data && !error && <Loading>Searching…</Loading>}
      {data && <p role="status">{data.count ? `${NUMBER.format(data.count)} ${data.count === 1 ? 'book' : 'books'} found` : 'Nothing found. Try the author’s last name.'}</p>}
      <BookGrid books={data?.results} to={book => `/ebooks/${book.id}`} />
      {(page > 1 || data?.more) && (
        <div className="actions">
          <button className="button quiet" disabled={page <= 1} onClick={() => goTo(page - 1)}>Previous page</button>
          <button className="button quiet" disabled={!data?.more} onClick={() => goTo(page + 1)}>Next page</button>
        </div>
      )}
    </>
  );
}
