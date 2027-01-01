import { useState } from 'react';

import { api } from '../api.js';
import Notice from '../components/Notice.jsx';
import { day, daysUntil, rupees } from '../format.js';
import { useApi } from '../hooks.js';

const EMPTY = { title: '', author: '', genre: '', year: '', total_copies: 1, description: '' };

export default function Desk() {
  const { data, error, reload } = useApi('loans');
  const genres = useApi('genres').data;
  const [message, setMessage] = useState({});
  const [book, setBook] = useState(EMPTY);
  const field = name => ({ name, value: book[name], onChange: e => setBook({ ...book, [name]: e.target.value }) });

  async function takeBack(loan) {
    try {
      const done = await api(`loans/${loan.id}/return`, { method: 'POST' });
      const fee = done.fee_paise ? `Collect ${rupees(done.fee_paise)} from ${done.reader}.` : 'No late fee.';
      setMessage({ good: `${done.book_title} is back. ${fee}` });
    } catch (problem) {
      setMessage({ bad: problem.message });
    }
    reload();
  }

  async function addBook(event) {
    event.preventDefault();
    try {
      const added = await api('books', { method: 'POST', body: { ...book, year: book.year || null } });
      setMessage({ good: `Added ${added.title}.` });
      setBook(EMPTY);
    } catch (problem) {
      setMessage({ bad: problem.message });
    }
  }

  return (
    <main className="page">
      <h1>The desk</h1>
      <Notice good={message.good} bad={message.bad || error?.message} />

      <h2>Books out now</h2>
      {data?.count === 0 && <p>Every book is on the shelf.</p>}
      <div className="scroll-x">
        {data?.count > 0 && (
          <table>
            <thead>
              <tr><th>Book</th><th>Reader</th><th>Due</th><th>Late fee</th><th><span className="hidden">Action</span></th></tr>
            </thead>
            <tbody>
              {data.results.map(loan => (
                <tr key={loan.id} className={daysUntil(loan.due_on) < 0 ? 'late' : ''}>
                  <td>{loan.book_title}</td>
                  <td>{loan.reader}</td>
                  <td>{day(loan.due_on)}</td>
                  <td>{loan.fee_paise ? rupees(loan.fee_paise) : 'None'}</td>
                  <td><button className="button small" onClick={() => takeBack(loan)}>Take back</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <h2>Add a book</h2>
      <form className="form wide" onSubmit={addBook}>
        <label>Title<input required maxLength="200" {...field('title')} /></label>
        <label>Author<input required maxLength="120" {...field('author')} /></label>
        <label>Kind<input required maxLength="40" list="genres" {...field('genre')} /></label>
        <datalist id="genres">{genres?.map(g => <option key={g} value={g} />)}</datalist>
        <label>Year<input type="number" min="1" max="2100" {...field('year')} /></label>
        <label>Copies<input required type="number" min="1" max="999" {...field('total_copies')} /></label>
        <label className="full">About the book<textarea rows="3" {...field('description')} /></label>
        <button className="button">Add book</button>
      </form>
    </main>
  );
}
