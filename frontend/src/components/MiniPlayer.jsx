import { Link, useLocation } from 'react-router-dom';

import { clock } from '../format.js';
import { usePlayer } from '../player.jsx';
import Icon from './Icon.jsx';

// Stays at the bottom of every page while an audiobook is open, except on that audiobook's own page.
export default function MiniPlayer() {
  const { book, part, playing, time, length, problem, pause, resume, skip, close } = usePlayer();
  const { pathname } = useLocation();
  if (!book || pathname === `/audiobooks/${book.id}`) return null;
  return (
    <aside className="mini" aria-label="Audiobook player">
      <span className="mini-line" style={{ '--part': length ? time / length : 0 }} />
      <span className={playing ? 'bars on' : 'bars'} aria-hidden="true"><i /><i /><i /><i /><i /></span>
      <Link to={`/audiobooks/${book.id}`}>
        <strong>{book.title}</strong>
        <span>{problem || `${book.sections[part].title}, ${clock(time)}`}</span>
      </Link>
      <button className="tool" onClick={() => skip(-15)}>−15<span className="hidden"> seconds</span></button>
      <button className="tool big" onClick={playing ? pause : resume}><Icon name={playing ? 'pause' : 'play'} filled={!playing} /><span className="hidden">{playing ? 'Pause' : 'Play'}</span></button>
      <button className="tool" onClick={close}><Icon name="close" /><span className="hidden">Close the player</span></button>
    </aside>
  );
}
