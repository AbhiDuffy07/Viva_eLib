import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import Icon from '../components/Icon.jsx';
import { readingTime } from '../format.js';
import { FONTS, SIZES, SPACING, THEMES } from './settings.js';

function Panel({ title, onClose, children }) {
  return (
    <section className="panel" aria-label={title}>
      <header>
        <h2>{title}</h2>
        <button className="tool" onClick={onClose}><Icon name="close" /><span className="hidden">Close</span></button>
      </header>
      {children}
    </section>
  );
}

function Choice({ legend, name, options, value, onChange }) {
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      {Object.entries(options).map(([key, label]) => (
        <label key={key} className={`${name}-${key}`}>
          <input type="radio" name={name} checked={value === key} onChange={() => onChange(key)} />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

export function Contents({ book, part, marks, signedIn, onOpen, onClose }) {
  const [tab, setTab] = useState('chapters');
  const bookmarks = marks.filter(m => m.kind === 'bookmark');
  const highlights = marks.filter(m => m.kind === 'highlight');
  useEffect(() => {
    document.querySelector('.panel [aria-current]')?.scrollIntoView({ block: 'center' });
  }, [tab]);

  const list = { bookmarks, highlights }[tab];
  return (
    <Panel title={book.title} onClose={onClose}>
      <div className="tabs">
        {[['chapters', 'Chapters'], ['bookmarks', `Bookmarks (${bookmarks.length})`], ['highlights', `Highlights (${highlights.length})`]].map(([key, label]) => (
          <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
      {tab === 'chapters' ? (
        <ol className="chapters">
          {book.chapters.map((c, i) => (
            <li key={i}>
              <button aria-current={i === part || undefined} onClick={() => onOpen(i)}>
                <span>{c.title}</span><span>{readingTime(c.words)}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <ol className="chapters">
          {list.map(m => (
            <li key={m.id}>
              <button onClick={() => onOpen(m.part, { paragraph: m.paragraph })}>
                <span>
                  {m.quote}{tab === 'bookmarks' && '…'}
                  {m.note && <em>{m.note}</em>}
                  <small>{book.chapters[m.part]?.title}</small>
                </span>
              </button>
            </li>
          ))}
          {!signedIn && <li><p><Link to="/sign-in" state={{ from: `/ebooks/${book.id}/read` }}>Sign in</Link> to keep bookmarks and highlights.</p></li>}
          {signedIn && !list.length && <li><p>{tab === 'bookmarks' ? 'Press Bookmark on any page to keep it here.' : 'Select some words in the book to highlight them.'}</p></li>}
        </ol>
      )}
    </Panel>
  );
}

export function Look({ settings, change, onClose }) {
  const at = SIZES.indexOf(settings.size);
  return (
    <Panel title="Text" onClose={onClose}>
      <div className="sizes">
        <button onClick={() => change({ size: SIZES[at - 1] })} disabled={at <= 0}><span style={{ fontSize: 15 }}>A</span><span className="hidden">Smaller text</span></button>
        <span role="status">{settings.size} px</span>
        <button onClick={() => change({ size: SIZES[at + 1] })} disabled={at === SIZES.length - 1}><span style={{ fontSize: 26 }}>A</span><span className="hidden">Larger text</span></button>
      </div>
      <Choice legend="Page" name="theme" options={THEMES} value={settings.theme} onChange={theme => change({ theme })} />
      <Choice legend="Letters" name="font" options={FONTS} value={settings.font} onChange={font => change({ font })} />
      <Choice legend="Space between lines" name="lines" options={Object.fromEntries(Object.keys(SPACING).map(k => [k, k[0].toUpperCase() + k.slice(1)]))} value={settings.spacing} onChange={spacing => change({ spacing })} />
    </Panel>
  );
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const SLEEPS = [15, 30, 60];

export function Voice({ settings, change, voice, toggle, onClose }) {
  const [sleep, setSleep] = useState('');
  const { on, stop } = voice;
  useEffect(() => {
    if (!on || !sleep) return undefined;
    const timer = setTimeout(stop, sleep * 60_000);
    return () => clearTimeout(timer);
  }, [on, sleep, stop]);

  return (
    <Panel title="Read aloud" onClose={onClose}>
      <p>Your browser reads from this page and turns the pages for you.</p>
      <button className="button" onClick={toggle}><Icon name={on ? 'pause' : 'play'} filled={!on} /> {on ? 'Stop reading' : 'Start reading'}</button>
      <label>
        Speed
        <select value={settings.rate} onChange={e => change({ rate: Number(e.target.value) })}>
          {SPEEDS.map(s => <option key={s} value={s}>{s}×</option>)}
        </select>
      </label>
      {voice.voices.length > 1 && (
        <label>
          Voice
          <select value={settings.voice} onChange={e => change({ voice: e.target.value })}>
            <option value="">The usual one</option>
            {voice.voices.map(v => <option key={v.name} value={v.name}>{v.name}</option>)}
          </select>
        </label>
      )}
      <label>
        Stop after
        <select value={sleep} onChange={e => setSleep(Number(e.target.value) || '')}>
          <option value="">Keep going</option>
          {SLEEPS.map(m => <option key={m} value={m}>{m} minutes</option>)}
        </select>
      </label>
      <p className="small">A new speed or voice starts with the next sentence.</p>
    </Panel>
  );
}
