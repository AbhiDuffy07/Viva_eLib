import { Link, useSearchParams } from 'react-router-dom';

import { useAuth } from '../auth.jsx';
import Notice from '../components/Notice.jsx';
import { useApi } from '../hooks.js';

export default function Libraries() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const { data, error } = useApi(`libraries?${params}`);
  return (
    <main className="page">
      <h1>Which library are you visiting?</h1>
      <p className="lead">Pick it, join online instead of filling in a paper form, and borrow its printed books.</p>
      <form className="filters" role="search" onSubmit={e => e.preventDefault()}>
        <label>
          Library or city
          <input type="search" value={params.get('search') || ''} onChange={e => setParams(e.target.value ? { search: e.target.value } : {}, { replace: true })} />
        </label>
      </form>
      <Notice bad={error?.message} />
      {data?.count === 0 && <p>No library matches that. Try the city.</p>}
      <ul className="libraries">
        {data?.results.map(l => (
          <li key={l.id}>
            <Link to={`/libraries/${l.id}`}>
              <h2>{l.name}</h2>
              <p>{l.address && `${l.address}, `}{l.city}</p>
              <p>{l.titles} titles, {l.copies} copies</p>
            </Link>
          </li>
        ))}
      </ul>
      {!user?.library && (
        <section className="more-books">
          <h2>Do you run a library?</h2>
          <p>Put it on Viva eLib and load your book list from an Excel file.</p>
          <Link className="button quiet" to="/libraries/new">Add your library</Link>
        </section>
      )}
    </main>
  );
}
