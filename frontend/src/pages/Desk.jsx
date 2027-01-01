import { useState } from 'react';

import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import Notice from '../components/Notice.jsx';
import { day, daysUntil, rupees } from '../format.js';
import { useApi } from '../hooks.js';

const EMPTY = { title: '', author: '', genre: '', year: '', isbn: '', total_copies: 1, description: '' };

export default function Desk() {
  const { user } = useAuth();
  const { data, error, reload } = useApi('loans');
  const genres = useApi(`genres?library=${user.library}`).data;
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

  async function lend(event) {
    event.preventDefault();
    const form = event.target;
    const { card, book: title } = Object.fromEntries(new FormData(form));
    try {
      const found = await api(`books?library=${user.library}&search=${encodeURIComponent(title)}`);
      const match = found.results.find(b => b.title.toLowerCase() === title.trim().toLowerCase()) ?? (found.count === 1 ? found.results[0] : null);
      if (!match) throw new Error(found.count ? 'More than one book matches. Type the full title.' : 'No book with this title in your library.');
      const loan = await api('loans', { method: 'POST', body: { card, book: match.id } });
      setMessage({ good: `Lent ${loan.book_title} to ${loan.reader}. Due ${day(loan.due_on)}.` });
      form.reset();
    } catch (problem) {
      setMessage({ bad: problem.message });
    }
    reload();
  }

  async function loadFile(event) {
    const file = event.target.files[0];
    event.target.value = ''; // so the same file can be chosen again after fixing it
    if (!file) return;
    try {
      const done = await api('books/import', { method: 'POST', body: { csv: await file.text() } });
      const bad = done.problems.map(p => `Row ${p.row}: ${p.why}`).join(' ');
      setMessage({ good: `Added ${done.added} books and updated ${done.updated}.${done.skipped ? ` ${done.skipped} ${done.skipped === 1 ? 'row was' : 'rows were'} skipped. ${bad}` : ''}` });
    } catch (problem) {
      setMessage({ bad: problem.message });
    }
  }

  return (
    <main className="page">
      <h1>The desk</h1>
      <p className="lead">{user.library_name}</p>
      <Notice good={message.good} bad={message.bad || error?.message} />

      <h2>Lend a book</h2>
      <form className="filters" onSubmit={lend}>
        <label>Card number<input name="card" required placeholder="RCL-00004" autoComplete="off" /></label>
        <label>Book title<input name="book" required autoComplete="off" /></label>
        <button className="button">Lend for 14 days</button>
      </form>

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

      <h2>Load your book list</h2>
      <p>In Excel, choose Save As, then CSV. The first row needs the headings Title and Author. Kind, Year, Copies, ISBN and Description are optional. An ISBN brings the cover picture.</p>
      <label className="button quiet file">Choose a CSV file<input type="file" accept=".csv,text/csv" onChange={loadFile} /></label>

      <h2>Add one book</h2>
      <form className="form wide" onSubmit={addBook}>
        <label>Title<input required maxLength="200" {...field('title')} /></label>
        <label>Author<input required maxLength="120" {...field('author')} /></label>
        <label>Kind<input required maxLength="40" list="genres" {...field('genre')} /></label>
        <datalist id="genres">{genres?.map(g => <option key={g} value={g} />)}</datalist>
        <label>Year<input type="number" min="1" max="2100" {...field('year')} /></label>
        <label>ISBN, for the cover<input maxLength="20" inputMode="numeric" {...field('isbn')} /></label>
        <label>Copies<input required type="number" min="1" max="999" {...field('total_copies')} /></label>
        <label className="full">About the book<textarea rows="3" {...field('description')} /></label>
        <button className="button">Add book</button>
      </form>
    </main>
  );
}
