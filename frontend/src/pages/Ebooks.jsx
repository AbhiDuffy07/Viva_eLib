import { useState } from 'react';

import Cover from '../components/Cover.jsx';
import Notice from '../components/Notice.jsx';
import { useApi } from '../hooks.js';

export default function Ebooks() {
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const { data, error } = useApi(`ebooks?search=${encodeURIComponent(search)}`);

  return (
    <main className="page">
      <h1>Free ebooks</h1>
      <p className="lead">Older books whose copyright has ended, from Project Gutenberg. No account needed.</p>
      <form
        className="filters"
        role="search"
        onSubmit={e => {
          e.preventDefault();
          setSearch(typed);
        }}
      >
        <label>
          Title or author
          <input type="search" value={typed} onChange={e => setTyped(e.target.value)} />
        </label>
        <button className="button">Search</button>
      </form>
      <Notice
        bad={error?.message}
        good={data?.source === 'saved' && 'Project Gutenberg is not answering right now, so this is a short saved list.'}
      />
      {!data && !error && <p>Asking Project Gutenberg…</p>}
      {data?.results.length === 0 && <p>Nothing found. Try the author’s last name.</p>}
      <ul className="grid">
        {data?.results.map(book => (
          <li key={book.id}>
            <a className="tile" href={book.read_url} target="_blank" rel="noreferrer">
              <Cover {...book} image={book.cover} />
              <strong>{book.title}</strong>
              <span>{book.author}</span>
              <span className="free">Read on Gutenberg</span>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
