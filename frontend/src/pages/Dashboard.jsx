import { useState } from 'react';

import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import Notice from '../components/Notice.jsx';
import { day, rupees } from '../format.js';
import { useApi } from '../hooks.js';

export default function Dashboard() {
  const { user } = useAuth();
  const { data, error } = useApi('dashboard');
  const people = useApi('users');
  const [message, setMessage] = useState({});

  async function changeRole(person, role) {
    try {
      await api(`users/${person.id}`, { method: 'PATCH', body: { role } });
      setMessage({ good: `${person.first_name || person.username} is now ${role === 'member' ? 'a member' : role === 'admin' ? 'an admin' : 'a librarian'}.` });
    } catch (problem) {
      setMessage({ bad: problem.message });
    }
    people.reload();
  }

  if (error) return <main className="page"><Notice bad={error.message} /></main>;
  if (!data) return <main className="page" />;
  const busiest = Math.max(1, ...data.loans_per_day.map(d => d.loans));
  const most = Math.max(1, ...data.most_borrowed.map(b => b.times));

  return (
    <main className="page">
      <h1>{data.library}</h1>
      <p className="lead">
        {data.members} {data.members === 1 ? 'member' : 'members'}. {data.on_loan} of {data.copies} copies are out. {data.overdue} late, {data.waiting} {data.waiting === 1 ? 'person' : 'people'} waiting,
        and {rupees(data.fees_paise)} collected in late fees.
      </p>

      <div className="charts">
        <section>
          <h2>Borrowed in the last 14 days</h2>
          <ol className="columns">
            {data.loans_per_day.map((d, i) => (
              <li key={d.day}>
                <span className="count">{d.loans || ''}</span>
                <span className="column" style={{ '--part': d.loans / busiest }} />
                <span className="hidden">{day(d.day)}: {d.loans}</span>
                <span className="when" aria-hidden="true">{i % 3 === 1 ? day(d.day) : ''}</span>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h2>Borrowed most</h2>
          <ol className="bars">
            {data.most_borrowed.map(b => (
              <li key={b.id}>
                <span>{b.title}</span>
                <span className="bar" style={{ '--part': b.times / most }} />
                <span>{b.times}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <h2>People</h2>
      <Notice good={message.good} bad={message.bad || people.error?.message} />
      <ul className="rows">
        {people.data?.results.map(person => (
          <li key={person.id}>
            <strong>{person.first_name || person.username}</strong>
            <span>{person.email}</span>
            <select
              aria-label={`Role of ${person.first_name || person.username}`}
              value={person.role}
              disabled={person.id === user.id}
              onChange={e => changeRole(person, e.target.value)}
            >
              <option value="member">Member</option>
              <option value="librarian">Librarian</option>
              <option value="admin">Admin</option>
            </select>
          </li>
        ))}
      </ul>
    </main>
  );
}
