import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';

import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import Notice from '../components/Notice.jsx';

export default function AddLibrary() {
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  if (user.library && !busy) return <Navigate to="/desk" replace />;

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('libraries', { method: 'POST', body: Object.fromEntries(new FormData(event.target)) });
      await refresh(); // this account is now the library's admin
      navigate('/desk');
    } catch (problem) {
      setError(problem.message);
      setBusy(false);
    }
  }
  return (
    <main className="page narrow">
      <h1>Add your library</h1>
      <p>You become its admin. Next, you load its books and choose who works at the desk.</p>
      <Notice bad={error} />
      <form className="form" onSubmit={submit}>
        <label>Library name<input name="name" required maxLength="120" /></label>
        <label>City<input name="city" required maxLength="60" /></label>
        <label>Address<input name="address" maxLength="200" /></label>
        <button className="button" disabled={busy}>Add library</button>
      </form>
    </main>
  );
}
