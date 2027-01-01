import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import Cover from '../components/Cover.jsx';
import Notice from '../components/Notice.jsx';
import { copies, day } from '../format.js';
import { useApi } from '../hooks.js';

export default function BookPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data: book, error, reload } = useApi(`books/${id}`);
  const [message, setMessage] = useState({});
  const [busy, setBusy] = useState(false);

  async function act(path, describe) {
    setBusy(true);
    try {
      setMessage({ good: describe(await api(`books/${id}/${path}`, { method: 'POST' })) });
    } catch (problem) {
      setMessage({ bad: problem.message });
    }
    setBusy(false);
    reload();
  }
  const borrow = () => act('borrow', loan => `Borrowed. Collect it at the desk, and bring it back by ${day(loan.due_on)}.`);
  const queue = () => act('queue', entry => `You are number ${entry.place} in the queue. We will email you.`);

  async function join() {
    try {
      const card = await api(`libraries/${book.library}/join`, { method: 'POST' });
      setMessage({ good: `You joined. Your card number is ${card.number}.` });
    } catch (problem) {
      setMessage({ bad: problem.message });
    }
    reload();
  }

  if (error) return <main className="page"><Notice bad={error.message} /></main>;
  if (!book) return <main className="page" />;

  // Someone whose copy is kept aside sees "all out" here, so they borrow it from My books.
  return (
    <main className="page book-page">
      <Cover {...book} />
      <div>
        <h1>{book.title}</h1>
        <p className="by">{book.author}{book.year && `, ${book.year}`}</p>
        <p className="lead">{book.description}</p>
        <p>At <Link to={`/libraries/${book.library}`}>{book.library_name}</Link></p>
        <p>
          {book.free_copies
            ? `${copies(book.free_copies)} free to borrow.`
            : `Every copy is out. ${book.waiting ? `${book.waiting} waiting.` : 'Nobody is waiting yet.'}`}
        </p>
        <Notice {...message} />
        {book.also_at.length > 0 && !book.free_copies && (
          <p>Free now at {book.also_at.map((b, i) => <span key={b.id}>{i > 0 && ', '}<Link to={`/books/${b.id}`}>{b.library_name}, {b.city}</Link></span>)}.</p>
        )}
        <div className="actions">
          {!user && <Link className="button" to="/sign-in" state={{ from: `/books/${id}` }}>Sign in to borrow</Link>}
          {user && !book.has_card && <button className="button" disabled={busy} onClick={join}>Join this library to borrow</button>}
          {user && book.has_card && book.free_copies > 0 && <button className="button" disabled={busy} onClick={borrow}>Borrow the printed book</button>}
          {user && book.has_card && !book.free_copies && <button className="button" disabled={busy} onClick={queue}>Join the queue</button>}
          <Link className="button quiet" to={`/libraries/${book.library}`}>All books here</Link>
        </div>
      </div>
    </main>
  );
}
