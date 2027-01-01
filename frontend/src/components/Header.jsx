import { NavLink, useNavigate } from 'react-router-dom';

import { useAuth } from '../auth.jsx';

export default function Header() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const staff = user && user.role !== 'member';

  return (
    <header className="header">
      <NavLink to="/" className="brand">Viva eLib</NavLink>
      <nav aria-label="Main">
        <NavLink to="/books">Books</NavLink>
        <NavLink to="/ebooks">Free ebooks</NavLink>
        {user && <NavLink to="/my-books">My books</NavLink>}
        {staff && <NavLink to="/desk">Desk</NavLink>}
        {user?.role === 'admin' && <NavLink to="/dashboard">Dashboard</NavLink>}
        {user ? (
          <button
            className="link"
            onClick={() => {
              signOut();
              navigate('/');
            }}
          >
            Sign out
          </button>
        ) : (
          <NavLink to="/sign-in">Sign in</NavLink>
        )}
      </nav>
    </header>
  );
}
