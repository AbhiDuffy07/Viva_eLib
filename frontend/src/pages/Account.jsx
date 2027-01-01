import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';

import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import Notice from '../components/Notice.jsx';

// Sign in and sign up share one form. A new account is always a member; the server decides that.
export default function Account({ isNew }) {
  const { user, signIn } = useAuth();
  const from = useLocation().state?.from || '/libraries';
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={from} replace />;

  async function submit(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.target));
    setBusy(true);
    setError(null);
    try {
      if (isNew) await api('auth/register', { method: 'POST', body: form });
      await signIn(form.username, form.password);
    } catch (problem) {
      setError(problem.status === 401 ? 'That username and password do not match.' : problem.message);
      setBusy(false);
    }
  }

  return (
    <main className="page narrow">
      <h1>{isNew ? 'Create an account' : 'Sign in'}</h1>
      {isNew && import.meta.env.VITE_DEMO && <p>This is a demo. Every account and everything in it is erased when the server restarts.</p>}
      <Notice bad={error} />
      <form className="form" onSubmit={submit} key={String(isNew)}>
        {isNew && <label>First name<input name="first_name" required autoComplete="given-name" /></label>}
        {isNew && <label>Email<input name="email" type="email" required autoComplete="email" /></label>}
        <label>Username<input name="username" required autoComplete="username" /></label>
        <label>
          Password
          <input name="password" type="password" required minLength={isNew ? 8 : undefined} autoComplete={isNew ? 'new-password' : 'current-password'} />
        </label>
        <button className="button" disabled={busy}>{isNew ? 'Create account' : 'Sign in'}</button>
      </form>
      <p>{isNew ? <Link to="/sign-in">I already have an account</Link> : <Link to="/sign-up">Create an account</Link>}</p>
    </main>
  );
}
