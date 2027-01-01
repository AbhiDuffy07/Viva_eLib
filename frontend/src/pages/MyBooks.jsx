import { useState } from 'react';
import { Link } from 'react-router-dom';

import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import LibraryCard from '../components/LibraryCard.jsx';
import Notice from '../components/Notice.jsx';
import { day, daysUntil, rupees } from '../format.js';
import { useApi } from '../hooks.js';

function dueText(loan) {
  const left = daysUntil(loan.due_on);
  if (left < 0) return `${-left} ${left === -1 ? 'day' : 'days'} late, ${rupees(loan.fee_paise)} so far`;
  if (left === 0) return 'Due today';
  return `${left} ${left === 1 ? 'day' : 'days'} left`;
}

export default function MyBooks() {
  const { data, error, reload } = useApi('my-books');
  const { user } = useAuth();
  const cards = useApi('my-cards').data;
  const [message, setMessage] = useState({});

  async function act(path, method, good) {
    try {
      await api(path, { method });
      setMessage({ good });
    } catch (problem) {
      setMessage({ bad: problem.message });
    }
    reload();
  }

  const now = data?.loans.filter(loan => !loan.returned_on) ?? [];
  const before = data?.loans.filter(loan => loan.returned_on) ?? [];

  return (
    <main className="page">
      <h1>My cards and books</h1>
      <Notice good={message.good} bad={message.bad || error?.message} />

      <h2>Library cards</h2>
      {cards?.length === 0 && <p>You have not joined a library yet. <Link to="/libraries">Find yours</Link>.</p>}
      <ul className="slips">
        {cards?.map(c => <li key={c.library}><Link className="plain" to={`/libraries/${c.library}`}><LibraryCard card={c} name={user.first_name || user.username} /></Link></li>)}
      </ul>

      <h2>Printed books with you now</h2>
      {data && now.length === 0 && <p>You have no library books right now.</p>}
      <ul className="slips">
        {now.map(loan => (
          <li key={loan.id} className={daysUntil(loan.due_on) < 0 ? 'due-slip late' : 'due-slip'}>
            <Link to={`/books/${loan.book}`}>{loan.book_title}</Link>
            <span className="stamp on">{day(loan.due_on)}</span>
            <span>{dueText(loan)}</span>
            <span>{loan.library_name}</span>
          </li>
        ))}
      </ul>

      {data?.queue.length > 0 && (
        <>
          <h2>Waiting for</h2>
          <ul className="rows">
            {data.queue.map(entry => (
              <li key={entry.id}>
                <Link to={`/books/${entry.book}`}>{entry.book_title}</Link>
                <span>
                  {entry.status === 'ready' ? `Kept for you until ${day(entry.hold_until)}` : `Number ${entry.place} in the queue`}
                </span>
                <span className="actions">
                  {entry.status === 'ready' && (
                    <button className="button small" onClick={() => act(`books/${entry.book}/borrow`, 'POST', `You borrowed ${entry.book_title}.`)}>
                      Borrow
                    </button>
                  )}
                  <button className="button small quiet" onClick={() => act(`queue/${entry.id}`, 'DELETE', 'You left the queue.')}>
                    Leave the queue
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {before.length > 0 && (
        <>
          <h2>Returned</h2>
          <ul className="rows">
            {before.map(loan => (
              <li key={loan.id}>
                <Link to={`/books/${loan.book}`}>{loan.book_title}</Link>
                <span>Returned {day(loan.returned_on)}</span>
                <span>{loan.fee_paise > 0 && `Late fee ${rupees(loan.fee_paise)}`}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
