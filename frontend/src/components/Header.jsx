import { NavLink, useLocation, useNavigate } from 'react-router-dom';

import { useAuth } from '../auth.jsx';
import Logo from './Logo.jsx';

const READING = /^\/(ebooks|audiobooks|my-shelf|my-notes)/;
const LIBRARY = /^\/(libraries|books|my-books|desk|dashboard)/;

// Two separate halves, so a printed book and an ebook are never confused.
export default function Header() {
  const { user, signOut } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const staff = user && user.role !== 'member';
  const half = READING.test(pathname) ? 'reading' : LIBRARY.test(pathname) ? 'library' : null;

  return (
    <header className="header">
      <div className="header-main">
        <NavLink to="/" className="brand"><Logo /></NavLink>
        <nav aria-label="Main">
          <NavLink to="/libraries" className={half === 'library' ? 'active' : ''}>Library</NavLink>
          <NavLink to="/ebooks" className={half === 'reading' ? 'active' : ''}>Read and listen</NavLink>
          {user ? (
            <button className="link" onClick={() => { signOut(); navigate('/'); }}>Sign out</button>
          ) : (
            <NavLink to="/sign-in">Sign in</NavLink>
          )}
        </nav>
      </div>
      {half === 'library' && (user || staff) && (
        <nav className="header-sub" aria-label="Library">
          <NavLink to="/libraries">Find a library</NavLink>
          <NavLink to="/my-books">My cards and books</NavLink>
          {staff && <NavLink to="/desk">Desk</NavLink>}
          {user?.role === 'admin' && <NavLink to="/dashboard">Dashboard</NavLink>}
        </nav>
      )}
      {half === 'reading' && (
        <nav className="header-sub" aria-label="Read and listen">
          <NavLink to="/ebooks">Ebooks</NavLink>
          <NavLink to="/audiobooks">Audiobooks</NavLink>
          <NavLink to="/my-shelf">My shelf</NavLink>
          <NavLink to="/my-notes">Highlights</NavLink>
        </nav>
      )}
    </header>
  );
}
