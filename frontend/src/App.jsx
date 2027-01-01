import { useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';

import { useAuth } from './auth.jsx';
import Header from './components/Header.jsx';
import Account from './pages/Account.jsx';
import BookPage from './pages/BookPage.jsx';
import Books from './pages/Books.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Desk from './pages/Desk.jsx';
import Ebooks from './pages/Ebooks.jsx';
import Home from './pages/Home.jsx';
import MyBooks from './pages/MyBooks.jsx';

// Only decides what to SHOW. The server checks the role again on every request.
function Only({ roles, children }) {
  const { user, ready } = useAuth();
  const { pathname } = useLocation();
  if (!ready) return null;
  if (!user) return <Navigate to="/sign-in" state={{ from: pathname }} replace />;
  return roles.includes(user.role) ? children : <Navigate to="/books" replace />;
}

const EVERYONE = ['member', 'librarian', 'admin'];

export default function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0); // start each page at the top
  }, [pathname]);

  return (
    <>
      <Header />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/books" element={<Books />} />
        <Route path="/books/:id" element={<BookPage key={pathname} />} />
        <Route path="/ebooks" element={<Ebooks />} />
        <Route path="/sign-in" element={<Account />} />
        <Route path="/sign-up" element={<Account isNew />} />
        <Route path="/my-books" element={<Only roles={EVERYONE}><MyBooks /></Only>} />
        <Route path="/desk" element={<Only roles={['librarian', 'admin']}><Desk /></Only>} />
        <Route path="/dashboard" element={<Only roles={['admin']}><Dashboard /></Only>} />
        <Route path="*" element={<main className="page"><h1>No page here</h1><Link to="/">Go to the home page</Link></main>} />
      </Routes>
    </>
  );
}
