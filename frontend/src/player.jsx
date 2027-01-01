import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { savePlace } from './places.js';

const Player = createContext(null);
export const usePlayer = () => useContext(Player);

const SAVE_EVERY_S = 15;

// One audio element for the whole site, so a book keeps playing while people look around.
export function PlayerProvider({ children }) {
  const audio = useRef(null);
  const startAt = useRef(0);
  const savedAt = useRef(0);
  const [book, setBook] = useState(null);
  const [part, setPart] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [rate, setRateState] = useState(1);
  const [sleep, setSleep] = useState(''); // minutes, or "chapter"
  const [problem, setProblem] = useState(null);

  const save = useCallback(() => {
    if (!book) return;
    const seconds = audio.current.currentTime;
    savedAt.current = seconds;
    const before = book.sections.slice(0, part).reduce((sum, s) => sum + s.seconds, 0);
    const total = book.sections.reduce((sum, s) => sum + s.seconds, 0) || 1;
    savePlace('listen', book, { part, position: Math.floor(seconds), percent: (100 * (before + seconds)) / total });
  }, [book, part]);

  const play = useCallback((nextBook, nextPart = 0, seconds = 0) => {
    setBook(nextBook);
    setPart(nextPart);
    setProblem(null);
    setTime(seconds);
    setLength(nextBook.sections[nextPart].seconds);
    startAt.current = seconds;
    savedAt.current = seconds;
    audio.current.src = nextBook.sections[nextPart].url;
    audio.current.play().catch(() => {}); // a real failure also fires "error" below
  }, []);

  const pause = useCallback(() => audio.current?.pause(), []);
  const resume = useCallback(() => {
    const element = audio.current;
    if (element.error) {
      setProblem(null);
      startAt.current = element.currentTime || savedAt.current;
      element.load(); // start again after the internet came back
    }
    element.play().catch(() => {});
  }, []);
  const seek = useCallback(seconds => {
    audio.current.currentTime = Math.max(0, seconds);
    setTime(Math.max(0, seconds));
  }, []);
  const skip = useCallback(by => seek(audio.current.currentTime + by), [seek]);
  const setRate = useCallback(value => {
    setRateState(value);
    audio.current.playbackRate = value;
  }, []);
  const close = useCallback(() => {
    save();
    audio.current.pause();
    audio.current.removeAttribute('src');
    setBook(null);
  }, [save]);

  useEffect(() => {
    if (!playing || !Number(sleep)) return undefined;
    const timer = setTimeout(() => {
      pause();
      setSleep('');
    }, sleep * 60_000);
    return () => clearTimeout(timer);
  }, [playing, sleep, pause]);

  // The phone's lock screen and the keyboard's media keys.
  useEffect(() => {
    if (!('mediaSession' in navigator) || !book) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: book.sections[part].title,
      artist: book.author,
      album: book.title,
      artwork: book.cover ? [{ src: book.cover }] : [],
    });
    navigator.mediaSession.setActionHandler('play', resume);
    navigator.mediaSession.setActionHandler('pause', pause);
    navigator.mediaSession.setActionHandler('seekbackward', () => skip(-15));
    navigator.mediaSession.setActionHandler('seekforward', () => skip(30));
  }, [book, part, resume, pause, skip]);

  function onLoaded() {
    const element = audio.current;
    if (Number.isFinite(element.duration)) setLength(element.duration);
    if (startAt.current) element.currentTime = startAt.current;
    startAt.current = 0;
    element.playbackRate = rate;
  }
  function onTime() {
    const seconds = audio.current.currentTime;
    setTime(seconds);
    if (Math.abs(seconds - savedAt.current) >= SAVE_EVERY_S) save();
  }
  function onEnded() {
    if (sleep === 'chapter') setSleep('');
    else if (part < book.sections.length - 1) play(book, part + 1);
    else save();
  }
  function onError() {
    if (!audio.current.getAttribute('src')) return; // closing the player
    setPlaying(false);
    setProblem('This recording did not play. Check the internet connection and press play again.');
  }

  const value = useMemo(
    () => ({ book, part, playing, time, length, rate, sleep, problem, play, pause, resume, seek, skip, setRate, setSleep, close }),
    [book, part, playing, time, length, rate, sleep, problem, play, pause, resume, seek, skip, setRate, close],
  );
  return (
    <Player value={value}>
      {children}
      <audio
        ref={audio}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => { setPlaying(false); save(); }}
        onLoadedMetadata={onLoaded}
        onTimeUpdate={onTime}
        onEnded={onEnded}
        onError={onError}
      />
    </Player>
  );
}
