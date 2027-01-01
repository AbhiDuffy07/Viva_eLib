import { Link } from 'react-router-dom';

import { api } from '../api.js';
import Cover from '../components/Cover.jsx';
import Notice from '../components/Notice.jsx';
import { useApi } from '../hooks.js';

// Ebooks and audiobooks someone has started. Borrowed printed books live on their own page.
export default function MyShelf() {
  const { data, error, reload } = useApi('my-shelf');
  const reading = data?.places.filter(p => p.kind === 'read') ?? [];
  const listening = data?.places.filter(p => p.kind === 'listen') ?? [];
  const remove = place => api(`places/${place.kind}/${place.item_id}`, { method: 'DELETE' }).then(reload, reload);

  const list = (places, to, verb) => (
    <ul className="started">
      {places.map(p => (
        <li key={p.item_id}>
          <Link to={to(p)} className="tile" aria-label={p.title}><Cover id={p.item_id} title={p.title} author={p.author} image={p.cover} /></Link>
          <div>
            <h3>{p.title}</h3>
            <p>{p.author}</p>
            <p className="reached"><span style={{ '--part': p.percent / 100 }} />{p.percent}%</p>
            <div className="actions">
              <Link className="button small" to={to(p)}>{verb}</Link>
              <button className="button small quiet" onClick={() => remove(p)}>Remove</button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
  return (
    <main className="page">
      <h1>My shelf</h1>
      <Notice bad={error?.message} />
      <h2>Reading</h2>
      {data && !reading.length && <p>Nothing started yet. <Link to="/ebooks">Choose an ebook</Link>.</p>}
      {list(reading, p => `/ebooks/${p.item_id}/read`, 'Continue reading')}
      <h2>Listening</h2>
      {data && !listening.length && <p>Nothing started yet. <Link to="/audiobooks">Choose an audiobook</Link>.</p>}
      {list(listening, p => `/audiobooks/${p.item_id}`, 'Continue listening')}
    </main>
  );
}
