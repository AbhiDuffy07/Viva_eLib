import { useEffect } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';

import BookStage from '../components/BookStage.jsx';
import Icon from '../components/Icon.jsx';
import Loading from '../components/Loading.jsx';
import Notice from '../components/Notice.jsx';
import { clock, hours } from '../format.js';
import { useApi } from '../hooks.js';
import { localPlace } from '../places.js';
import { usePlayer } from '../player.jsx';

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];

export default function AudiobookPage() {
  const { id } = useParams();
  const { data: book, error } = useApi(`audiobooks/${id}`);
  const player = usePlayer();
  const seen = useLocation().state?.book;
  useEffect(() => {
    document.querySelector('.chapters [aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [player.part]);

  if (error) return <main className="page"><h1>This audiobook did not open</h1><Notice bad={error.message} /><Link to="/audiobooks">All audiobooks</Link></main>;
  if (!book) {
    if (!seen) return <main className="page"><Loading>Asking LibriVox…</Loading></main>;
    return <main className="detail"><BookStage book={seen} image={seen.image} square><h1>{seen.title}</h1><p className="by">{seen.author}</p><Loading>Asking LibriVox…</Loading></BookStage></main>;
  }
  if (!book.sections.length) return <main className="page"><h1>{book.title}</h1><p>This recording has no files to play. Try another one.</p><Link to="/audiobooks">All audiobooks</Link></main>;

  const open = player.book?.id === book.id;
  const place = book.place ?? localPlace('listen', book.id);
  const part = open ? player.part : Math.min(place?.part ?? 0, book.sections.length - 1);
  const time = open ? player.time : place?.position ?? 0;
  const length = open ? player.length : book.sections[part].seconds;
  const playing = open && player.playing;
  function press() {
    if (playing) player.pause();
    else if (open) player.resume();
    else player.play(book, part, time);
  }

  return (
    <main className={playing ? 'detail playing' : 'detail'}>
      <BookStage book={book} image={book.cover} square extra={<span className="bars" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></span>}>
        <h1>{book.title}</h1>
        <p className="by">{book.author}</p>
        <section className="player" aria-label="Player">
          <p>
            <strong>{book.sections[part].title}</strong>
            {book.sections[part].reader && <span>Read by {book.sections[part].reader}</span>}
          </p>
          <input type="range" min="0" max={Math.max(1, Math.floor(length))} value={Math.floor(time)} disabled={!open} onChange={e => player.seek(Number(e.target.value))} aria-label="Place in this chapter" aria-valuetext={clock(time)} />
          <div className="times"><span>{clock(time)}</span><span>{clock(length)}</span></div>
          <div className="controls">
            <button className="tool" disabled={part === 0} onClick={() => player.play(book, part - 1)}><Icon name="skipBack" /><span className="hidden">Previous chapter</span></button>
            <button className="tool" disabled={!open} onClick={() => player.skip(-15)}>−15<span className="hidden"> seconds</span></button>
            <button className="tool big" onClick={press}><Icon name={playing ? 'pause' : 'play'} filled={!playing} /><span className="hidden">{playing ? 'Pause' : 'Play'}</span></button>
            <button className="tool" disabled={!open} onClick={() => player.skip(30)}>+30<span className="hidden"> seconds</span></button>
            <button className="tool" disabled={part === book.sections.length - 1} onClick={() => player.play(book, part + 1)}><Icon name="skipNext" /><span className="hidden">Next chapter</span></button>
          </div>
          <div className="player-more">
            <label>Speed<select value={player.rate} onChange={e => player.setRate(Number(e.target.value))}>{SPEEDS.map(s => <option key={s} value={s}>{s}×</option>)}</select></label>
            <label>
              Stop after
              <select value={player.sleep} onChange={e => player.setSleep(e.target.value)}>
                <option value="">Keep playing</option>
                <option value="chapter">This chapter</option>
                <option value="15">15 minutes</option>
                <option value="30">30 minutes</option>
                <option value="60">1 hour</option>
              </select>
            </label>
          </div>
        </section>
        <Notice bad={open && player.problem} />
      </BookStage>
      <div className="detail-rest">
        <h2>Chapters</h2>
        <p>{book.sections.length} chapters, {hours(book.seconds)} in all.</p>
        <ol className="chapters">
          {book.sections.map((s, i) => (
            <li key={i}><button aria-current={i === part || undefined} onClick={() => player.play(book, i)}><span>{s.title}</span><span>{clock(s.seconds)}</span></button></li>
          ))}
        </ol>
      </div>
    </main>
  );
}
