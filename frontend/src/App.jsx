import { useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';

import { useAuth } from './auth.jsx';
import Footer from './components/Footer.jsx';
import Header from './components/Header.jsx';
import MiniPlayer from './components/MiniPlayer.jsx';
import Account from './pages/Account.jsx';
import AddLibrary from './pages/AddLibrary.jsx';
import AudiobookPage from './pages/AudiobookPage.jsx';
import Audiobooks from './pages/Audiobooks.jsx';
import BookPage from './pages/BookPage.jsx';
import Books from './pages/Books.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Desk from './pages/Desk.jsx';
import EbookPage from './pages/EbookPage.jsx';
import Ebooks from './pages/Ebooks.jsx';
import Home from './pages/Home.jsx';
import Libraries from './pages/Libraries.jsx';
import MyBooks from './pages/MyBooks.jsx';
import MyNotes from './pages/MyNotes.jsx';
import MyShelf from './pages/MyShelf.jsx';
import Reader from './pages/Reader.jsx';

// Only decides what to SHOW. The server checks the role again on every request.
function Only({ roles, children }) {
  const { user, ready } = useAuth();
  const { pathname } = useLocation();
  if (!ready) return null;
  if (!user) return <Navigate to="/sign-in" state={{ from: pathname }} replace />;
  return roles.includes(user.role) ? children : <Navigate to="/libraries" replace />;
}

const EVERYONE = ['member', 'librarian', 'admin'];
const STAFF = ['librarian', 'admin'];

export default function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0); // start each page at the top
  }, [pathname]);
  const reading = /^\/ebooks\/\d+\/read$/.test(pathname); // the reader fills the whole screen

  return (
    <>
      {!reading && <Header />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/sign-in" element={<Account />} />
        <Route path="/sign-up" element={<Account isNew />} />

        {/* The library: printed books in real buildings */}
        <Route path="/libraries" element={<Libraries />} />
        <Route path="/libraries/new" element={<Only roles={EVERYONE}><AddLibrary /></Only>} />
        <Route path="/libraries/:id" element={<Books key={pathname} />} />
        <Route path="/books/:id" element={<BookPage key={pathname} />} />
        <Route path="/my-books" element={<Only roles={EVERYONE}><MyBooks /></Only>} />
        <Route path="/desk" element={<Only roles={STAFF}><Desk /></Only>} />
        <Route path="/dashboard" element={<Only roles={['admin']}><Dashboard /></Only>} />

        {/* Read and listen: free ebooks and audiobooks */}
        <Route path="/ebooks" element={<Ebooks />} />
        <Route path="/ebooks/:id" element={<EbookPage key={pathname} />} />
        <Route path="/ebooks/:id/read" element={<Reader />} />
        <Route path="/audiobooks" element={<Audiobooks />} />
        <Route path="/audiobooks/:id" element={<AudiobookPage key={pathname} />} />
        <Route path="/my-shelf" element={<Only roles={EVERYONE}><MyShelf /></Only>} />
        <Route path="/my-notes" element={<Only roles={EVERYONE}><MyNotes /></Only>} />

        <Route path="*" element={<main className="page"><h1>No page here</h1><Link to="/">Go to the home page</Link></main>} />
      </Routes>
      {!reading && <Footer />}
      {!reading && <MiniPlayer />}
    </>
  );
}
