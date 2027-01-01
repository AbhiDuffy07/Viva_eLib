import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import Icon from '../components/Icon.jsx';
import Loading from '../components/Loading.jsx';
import { readingTime } from '../format.js';
import { useApi } from '../hooks.js';
import { localPlace, savePlace } from '../places.js';
import { usePlayer } from '../player.jsx';
import Paragraph from '../reader/Paragraph.jsx';
import { Contents, Look, Voice } from '../reader/Panels.jsx';
import { selectedWords } from '../reader/selection.js';
import { SPACING, useReaderSettings } from '../reader/settings.js';
import { usePages } from '../reader/usePages.js';
import { useReadAloud } from '../reader/useReadAloud.js';
import WordsPopup from '../reader/WordsPopup.jsx';

const NONE = []; // the same empty list each time, so paragraphs without highlights never redraw
const SAVE_AFTER_MS = 900;
const SWIPE_PX = 45;

export default function Reader() {
  const { id } = useParams();
  const { data: book, error } = useApi(`ebooks/${id}`);
  if (error) {
    return (
      <main className="page">
        <h1>This book did not open</h1>
        <p className="lead">{error.message}</p>
        <div className="actions">
          <button className="button" onClick={() => window.location.reload()}>Try again</button>
          <Link className="button quiet" to="/ebooks">All ebooks</Link>
        </div>
      </main>
    );
  }
  if (!book) return <main className="reader theme-paper"><div className="reader-wait"><Loading>Opening the book…</Loading></div></main>;
  return <OpenBook key={id} book={book} />;
}

function OpenBook({ book }) {
  const { user } = useAuth();
  const player = usePlayer();
  const [params] = useSearchParams();
  const [settings, change] = useReaderSettings();
  // Start where a link from the notes page points, or else where the reader stopped.
  const [start] = useState(() => {
    const asked = params.has('part') && { part: params.get('part'), position: params.get('paragraph') };
    const place = asked || book.place || localPlace('read', book.id) || {};
    return {
      part: Math.min(Math.max(0, Number(place.part) || 0), book.chapters.length - 1),
      goal: Number(place.position) ? { paragraph: Number(place.position) } : { fraction: 0 },
    };
  });
  const [part, setPart] = useState(start.part);
  const [chapter, setChapter] = useState(null);
  const [failed, setFailed] = useState(null);
  const [panel, setPanel] = useState(null); // contents, look or voice
  const [bars, setBars] = useState(true);
  const [words, setWords] = useState(null); // what is selected, or the highlight that was pressed
  const [marks, setMarks] = useState([]);
  const pages = usePages(chapter, settings, start.goal);
  const { frame, flow, goal, page, ready, goToPage, pageOf, firstParagraphOn } = pages;
  const keepReading = useRef(false); // read aloud carries on into the next chapter

  useEffect(() => {
    let current = true;
    setFailed(null);
    api(`ebooks/${book.id}/chapters/${part}`)
      .then(data => current && setChapter({ ...data, part }))
      .catch(problem => current && setFailed(problem.message));
    return () => {
      current = false;
    };
  }, [book.id, part]);

  useEffect(() => {
    document.title = `${book.title} · Viva eLib`;
    return () => {
      document.title = 'Viva eLib';
    };
  }, [book.title]);

  useEffect(() => {
    if (user) api(`ebooks/${book.id}/marks`).then(setMarks).catch(() => {});
  }, [user, book.id]);

  // --- Moving around ---
  const openPart = useCallback(
    (next, where = { fraction: 0 }) => {
      goal.current = where;
      setWords(null);
      if (next === part) setChapter(old => ({ ...old })); // same chapter, new place: lay it out again
      else setPart(next);
    },
    [goal, part],
  );
  const turn = useCallback(
    by => {
      if (!ready) return;
      setWords(null);
      window.getSelection()?.removeAllRanges();
      const next = page + by;
      if (next >= 0 && next < pages.pages) goToPage(next);
      else if (by > 0 && part < book.chapters.length - 1) openPart(part + 1);
      else if (by < 0 && part > 0) openPart(part - 1, { end: true });
    },
    [ready, page, pages.pages, goToPage, part, book.chapters.length, openPart],
  );

  // --- How far through the book ---
  const before = useMemo(() => {
    const sums = [0];
    for (const c of book.chapters) sums.push(sums.at(-1) + c.words);
    return sums;
  }, [book.chapters]);
  const total = before.at(-1);
  const inChapter = (page + 1) / pages.pages;
  const percent = (100 * (before[part] + book.chapters[part].words * inChapter)) / total;
  function jumpTo(wanted) {
    const word = (wanted / 100) * total;
    const next = Math.max(0, before.findLastIndex((sum, i) => i < book.chapters.length && sum <= word));
    openPart(next, { fraction: Math.min(0.999, (word - before[next]) / book.chapters[next].words) });
  }

  useEffect(() => {
    if (!ready) return undefined;
    const timer = setTimeout(() => savePlace('read', book, { part, position: firstParagraphOn(page), percent }), SAVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [ready, book, part, page, percent, firstParagraphOn]);

  // --- Reading aloud ---
  const voice = useReadAloud({
    paragraphs: chapter?.paragraphs ?? NONE,
    rate: settings.rate,
    voice: settings.voice,
    onChapterEnd: () => {
      if (part >= book.chapters.length - 1) voice.stop();
      else {
        keepReading.current = true;
        openPart(part + 1);
      }
    },
  });
  const { speakFrom, now } = voice;
  function toggleVoice() {
    if (voice.on) voice.stop();
    else {
      player.pause();
      speakFrom(firstParagraphOn(page));
    }
  }
  useEffect(() => {
    if (!ready || !keepReading.current) return;
    keepReading.current = false;
    speakFrom(0, 0, chapter.paragraphs);
  }, [ready, chapter, speakFrom]);
  // Turn the page when the voice reaches the next one.
  useEffect(() => {
    if (!now || !ready) return;
    const spoken = flow.current.querySelector('.said');
    if (spoken && pageOf(spoken) !== page) goToPage(pageOf(spoken));
  }, [now]); // eslint-disable-line react-hooks/exhaustive-deps -- only when the sentence changes

  // --- Bookmarks and highlights ---
  const here = useMemo(() => marks.filter(m => m.part === chapter?.part), [marks, chapter]);
  const highlights = useMemo(() => Object.groupBy(here.filter(m => m.kind === 'highlight'), m => m.paragraph), [here]);
  const bookmark = ready && here.find(m => {
    const element = m.kind === 'bookmark' && flow.current?.querySelector(`[data-p="${m.paragraph}"]`);
    return element && pageOf(element) === page;
  });
  async function keep(mark) {
    const made = await api(`ebooks/${book.id}/marks`, { method: 'POST', body: { part, ...mark } });
    setMarks(old => [...old, made]);
    return made;
  }
  async function remove(mark) {
    await api(`marks/${mark.id}`, { method: 'DELETE' });
    setMarks(old => old.filter(m => m.id !== mark.id));
    setWords(null);
  }
  async function saveNote(mark, note) {
    const saved = await api(`marks/${mark.id}`, { method: 'PATCH', body: { note } });
    setMarks(old => old.map(m => (m.id === saved.id ? saved : m)));
  }
  const toggleBookmark = () =>
    (bookmark ? remove(bookmark) : keep({ kind: 'bookmark', paragraph: firstParagraphOn(page) })).catch(problem => setFailed(problem.message));

  // --- Keys, taps and swipes ---
  useEffect(() => {
    function onKey(event) {
      if (event.target.closest('input, textarea, select') || event.ctrlKey || event.metaKey || event.altKey) return;
      if (['ArrowRight', 'PageDown'].includes(event.key)) turn(1);
      else if (['ArrowLeft', 'PageUp'].includes(event.key)) turn(-1);
      else if (event.key === ' ' && !event.target.closest('button, a')) turn(event.shiftKey ? -1 : 1);
      else if (event.key === 'Escape') {
        setPanel(null);
        setWords(null);
      } else return;
      event.preventDefault();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [turn]);

  const touch = useRef(null);
  function onPointerUp(event) {
    const from = touch.current;
    touch.current = null;
    const selected = selectedWords();
    if (selected) {
      setWords(selected);
      return;
    }
    const moved = from ? event.clientX - from : 0;
    if (event.pointerType !== 'mouse' && Math.abs(moved) > SWIPE_PX) turn(moved < 0 ? 1 : -1);
  }
  function onClick(event) {
    if (selectedWords()) return; // the click that ends a selection
    const pressed = event.target.closest('[data-mark]');
    const mark = pressed && marks.find(m => String(m.id) === pressed.dataset.mark);
    if (mark) {
      setWords({ mark, box: pressed.getBoundingClientRect() });
      return;
    }
    if (words || panel) {
      setWords(null);
      setPanel(null);
      return;
    }
    const box = frame.current.getBoundingClientRect();
    const across = (event.clientX - box.left) / box.width;
    if (across < 0.3) turn(-1);
    else if (across > 0.7) turn(1);
    else setBars(old => !old);
  }

  const left = book.chapters[part].words * (1 - inChapter);
  const toggle = name => setPanel(old => (old === name ? null : name));
  const look = { '--size': `${settings.size}px`, '--lines': SPACING[settings.spacing] };

  return (
    <main className={`reader theme-${settings.theme} font-${settings.font} ${bars ? '' : 'plain'}`} style={look}>
      <header className="reader-top">
        <Link className="tool" to={`/ebooks/${book.id}`}><Icon name="back" /><span className="hidden">Back to the book’s page</span></Link>
        <p><strong>{book.title}</strong><span>{book.chapters[part].title}</span></p>
        {player.playing && <button className="tool" onClick={player.pause}><Icon name="pause" /><span>Pause audiobook</span></button>}
        <button className="tool" aria-expanded={panel === 'contents'} onClick={() => toggle('contents')}><Icon name="list" /><span>Contents</span></button>
        <button className="tool" aria-expanded={panel === 'look'} onClick={() => toggle('look')}><b aria-hidden="true">Aa</b><span>Text</span></button>
        <button className="tool" aria-expanded={panel === 'voice'} onClick={() => toggle('voice')}><Icon name="sound" /><span>Read aloud</span></button>
        {user && (
          <button className="tool" aria-pressed={!!bookmark} onClick={toggleBookmark}><Icon name="bookmark" filled={!!bookmark} /><span>Bookmark</span></button>
        )}
      </header>

      <div className="reader-body">
        <button className="turn" onClick={() => turn(-1)} disabled={part === 0 && page === 0}><Icon name="back" /><span className="hidden">Previous page</span></button>
        {/* Keys and the two arrow buttons do the same as tapping here. */}
        <div className="reader-frame" ref={frame} onPointerDown={e => (touch.current = e.clientX)} onPointerUp={onPointerUp} onClick={onClick}>
          {chapter && (
            <article ref={flow} key={chapter.part} className="reader-flow" style={pages.style} lang="en">
              <h1>{chapter.title}</h1>
              {chapter.paragraphs.map((text, i) => (
                <Paragraph key={i} index={i} text={text} marks={highlights[i] ?? NONE} said={now?.paragraph === i ? now : null} />
              ))}
            </article>
          )}
          {!chapter && !failed && <div className="reader-wait"><Loading>Opening the book…</Loading></div>}
        </div>
        <button className="turn" onClick={() => turn(1)} disabled={part === book.chapters.length - 1 && page === pages.pages - 1}><Icon name="next" /><span className="hidden">Next page</span></button>
      </div>

      <footer className="reader-foot">
        <span>Page {page + 1} of {pages.pages}</span>
        <input type="range" min="0" max="100" step="0.5" value={percent} onChange={e => jumpTo(Number(e.target.value))} aria-label="Place in the whole book" aria-valuetext={`${Math.round(percent)} percent`} />
        <span>{Math.round(percent)}%</span>
        <span className="wide-only">{left > 60 ? `${readingTime(left)} left in this chapter` : 'End of this chapter'}</span>
      </footer>

      {(failed || voice.problem) && <p className="reader-problem" role="alert">{failed || voice.problem}</p>}
      {panel === 'contents' && <Contents book={book} part={part} marks={marks} signedIn={!!user} onClose={() => setPanel(null)} onOpen={(...to) => { openPart(...to); setPanel(null); }} />}
      {panel === 'look' && <Look settings={settings} change={change} onClose={() => setPanel(null)} />}
      {panel === 'voice' && <Voice settings={settings} change={change} voice={voice} toggle={toggleVoice} onClose={() => setPanel(null)} />}
      {words && (
        <WordsPopup
          key={words.mark?.id ?? `${words.paragraph}-${words.start}-${words.end}`}
          words={words}
          signedIn={!!user}
          onKeep={(note = '') => keep({ kind: 'highlight', paragraph: words.paragraph, start: words.start, end: words.end, note })}
          onNote={saveNote}
          onRemove={remove}
          onSpeak={() => { player.pause(); speakFrom(words.paragraph, words.start); setWords(null); }}
          onClose={() => { setWords(null); window.getSelection()?.removeAllRanges(); }}
        />
      )}
    </main>
  );
}
