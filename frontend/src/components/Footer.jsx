import { Link } from 'react-router-dom';

import Logo from './Logo.jsx';

export default function Footer() {
  return (
    <footer className="footer">
      <div>
        <Logo />
        <p>One app for any library, and a reading room that never closes.</p>
      </div>
      <nav aria-label="Library pages">
        <h2>Library</h2>
        <Link to="/libraries">Find a library</Link>
        <Link to="/my-books">My cards and books</Link>
        <Link to="/libraries/new">Add your library</Link>
      </nav>
      <nav aria-label="Reading pages">
        <h2>Read and listen</h2>
        <Link to="/ebooks">Ebooks</Link>
        <Link to="/audiobooks">Audiobooks</Link>
        <Link to="/my-shelf">My shelf</Link>
      </nav>
      <p className="footer-thanks">
        Ebooks from <a href="https://www.gutenberg.org">Project Gutenberg</a>. Audiobooks from <a href="https://librivox.org">LibriVox</a>.
        Printed book covers from <a href="https://openlibrary.org">Open Library</a>.
      </p>
    </footer>
  );
}
