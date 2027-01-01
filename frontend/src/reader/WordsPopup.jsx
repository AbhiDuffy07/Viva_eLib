import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

const ONE_WORD = /^[\p{L}'’-]{2,40}$/u;

// The free dictionary at dictionaryapi.dev. It needs no key.
async function meaningOf(word) {
  const reply = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`);
  if (reply.status === 404) return { none: 'This word is not in the dictionary.' };
  if (!reply.ok) throw new Error(String(reply.status));
  const [entry] = await reply.json();
  return {
    sound: entry.phonetic,
    meanings: entry.meanings.slice(0, 3).map(m => ({ kind: m.partOfSpeech, text: m.definitions[0].definition })),
  };
}

// Appears beside selected words, or beside a highlight that was pressed.
export default function WordsPopup({ words, signedIn, onKeep, onNote, onRemove, onSpeak, onClose }) {
  const { pathname } = useLocation();
  const [mark, setMark] = useState(words.mark ?? null);
  const [note, setNote] = useState(words.mark?.note ?? '');
  const [writing, setWriting] = useState(!!words.mark);
  const [meaning, setMeaning] = useState(null);
  const [problem, setProblem] = useState(null);
  const word = ONE_WORD.test(words.text ?? '') ? words.text : null;

  useEffect(() => {
    if (!word) return undefined;
    let current = true;
    meaningOf(word)
      .then(found => current && setMeaning(found))
      .catch(() => current && setMeaning({ none: 'The dictionary did not answer.' }));
    return () => {
      current = false;
    };
  }, [word]);

  async function attempt(action) {
    try {
      await action();
    } catch (error) {
      setProblem(error.message);
    }
  }
  const highlight = () => attempt(async () => { await onKeep(); onClose(); });
  const addNote = () => attempt(async () => { setMark(await onKeep()); setWriting(true); });
  const save = event => {
    event.preventDefault();
    attempt(async () => { await onNote(mark, note); onClose(); });
  };

  const below = words.box.top < 260;
  const style = {
    left: Math.min(Math.max(words.box.left + words.box.width / 2, 170), window.innerWidth - 170),
    ...(below ? { top: Math.min(words.box.bottom + 12, window.innerHeight - 220) } : { bottom: window.innerHeight - words.box.top + 12 }),
  };
  return (
    <div className="words" style={style} role="dialog" aria-label="Selected words">
      {word && (
        <div className="meaning" aria-live="polite">
          <strong>{word}</strong> {meaning?.sound}
          {!meaning && <p>Looking it up…</p>}
          {meaning?.none && <p>{meaning.none}</p>}
          {meaning?.meanings?.map((m, i) => <p key={i}><em>{m.kind}</em> {m.text}</p>)}
        </div>
      )}
      {!writing && (
        <div className="words-actions">
          {signedIn ? (
            <>
              <button onClick={highlight}>Highlight</button>
              <button onClick={addNote}>Add a note</button>
            </>
          ) : (
            <Link to="/sign-in" state={{ from: pathname }}>Sign in to highlight</Link>
          )}
          <button onClick={onSpeak}>Read aloud from here</button>
        </div>
      )}
      {writing && (
        <form onSubmit={save}>
          <label>Your note<textarea autoFocus rows="3" maxLength="1000" value={note} onChange={e => setNote(e.target.value)} /></label>
          <div className="words-actions">
            <button>Save note</button>
            <button type="button" onClick={() => attempt(() => onRemove(mark))}>Remove highlight</button>
          </div>
        </form>
      )}
      {problem && <p role="alert">{problem}</p>}
    </div>
  );
}
