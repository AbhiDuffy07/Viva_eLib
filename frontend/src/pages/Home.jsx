import { useRef } from 'react';
import { Link } from 'react-router-dom';

import CoverRiver from '../components/CoverRiver.jsx';
import { Mark } from '../components/Logo.jsx';
import ReadingDemo from '../components/ReadingDemo.jsx';
import Shelf3D from '../components/Shelf3D.jsx';
import Story from '../components/Story.jsx';
import { useAuth } from '../auth.jsx';

export default function Home() {
  const { user } = useAuth();
  const hero = useRef(null);
  // A reading lamp that follows the pointer along the shelf.
  function light(event) {
    const box = hero.current.getBoundingClientRect();
    hero.current.style.setProperty('--lamp-x', `${event.clientX - box.left}px`);
    hero.current.style.setProperty('--lamp-y', `${event.clientY - box.top}px`);
  }

  return (
    <main className="home">
      <section className="hero" ref={hero} onPointerMove={light}>
        <div className="hero-text">
          <h1><span>Every book has</span> <span>a next reader.</span></h1>
          <p>Join your library online and borrow its printed books. Or open a free ebook or audiobook right now.</p>
          <div className="actions">
            <Link className="button gold" to="/libraries">Find your library</Link>
            <Link className="button clear" to="/ebooks">Read and listen</Link>
          </div>
        </div>
        <Shelf3D />
      </section>

      <section className="doors" aria-label="Two parts of Viva eLib">
        <Link className="door door-library" to="/libraries">
          <span className="door-art" aria-hidden="true">
            <span className="door-slip"><b>Date due</b><i>12 Jan</i><i>15 Jan</i></span>
          </span>
          <h2>The library</h2>
          <p>Printed books, in a real building. Join, borrow, queue and bring them back on time.</p>
          <span className="door-go">Find your library</span>
        </Link>
        <Link className="door door-reading" to="/ebooks">
          <span className="door-art" aria-hidden="true">
            <span className="bars">{Array.from({ length: 21 }, (_, i) => <i key={i} />)}</span>
          </span>
          <h2>The reading room</h2>
          <p>Free ebooks and audiobooks. No card and no due date. Open one and start.</p>
          <span className="door-go">Open a book</span>
        </Link>
      </section>

      <Story />

      <section className="roles">
        <h2>Three people keep it moving</h2>
        <dl>
          <div>
            <dt>The member</dt>
            <dd>Joins a library in one press, borrows up to three of its books and sees every due date.</dd>
          </div>
          <div>
            <dt>The librarian</dt>
            <dd>Lends by card number, takes returns and loads the book list. Late fees work themselves out at ₹2 a day.</dd>
          </div>
          <div>
            <dt>The admin</dt>
            <dd>Sees what is borrowed most, what is late, and decides who works at the desk.</dd>
          </div>
        </dl>
      </section>

      <CoverRiver />
      <ReadingDemo />

      <section className="closing">
        <Mark />
        <h2>Your next book is waiting</h2>
        <div className="actions">
          <Link className="button gold" to="/ebooks">Open an ebook</Link>
          <Link className="button clear" to={user ? '/libraries' : '/sign-up'}>{user ? 'Find your library' : 'Create an account'}</Link>
        </div>
      </section>
    </main>
  );
}
