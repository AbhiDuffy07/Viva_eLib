import { useCallback, useEffect, useRef, useState } from 'react';

const synth = window.speechSynthesis;

// Short pieces, because some browsers stop speaking in the middle of a long one.
function sentencesOf(text) {
  if (window.Intl?.Segmenter) {
    return [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)].map(s => ({ start: s.index, text: s.segment }));
  }
  return [...text.matchAll(/[^.!?]+[.!?]*\s*/g)].map(m => ({ start: m.index, text: m[0] }));
}

// Reads the chapter aloud with the voice that is already on the device. No API needed.
export function useReadAloud({ paragraphs, rate, voice, onChapterEnd }) {
  const [on, setOn] = useState(false);
  const [now, setNow] = useState(null); // {paragraph, start, end}: what is being said
  const [voices, setVoices] = useState([]);
  const [problem, setProblem] = useState(null);
  const run = useRef(0); // stopping also fires "end" events, so each start gets its own number
  const latest = useRef({});
  useEffect(() => {
    latest.current = { paragraphs, rate, voice, voices, onChapterEnd };
  });

  useEffect(() => {
    if (!synth) return undefined;
    const load = () => setVoices(synth.getVoices().filter(v => v.lang.startsWith('en')));
    load();
    synth.addEventListener?.('voiceschanged', load);
    return () => synth.removeEventListener?.('voiceschanged', load);
  }, []);

  const stop = useCallback(() => {
    run.current += 1;
    synth?.cancel();
    setOn(false);
    setNow(null);
  }, []);

  const speakFrom = useCallback(
    (paragraph, wantedStart = 0, texts = latest.current.paragraphs) => {
      if (!synth) {
        setProblem('This browser cannot read aloud. Try Chrome or Edge.');
        return;
      }
      const mine = ++run.current;
      synth.cancel();
      setProblem(null);
      setOn(true);

      function say(p, sentences, i) {
        if (mine !== run.current) return;
        if (p >= texts.length) {
          latest.current.onChapterEnd();
          return;
        }
        if (i >= sentences.length) {
          say(p + 1, p + 1 < texts.length ? sentencesOf(texts[p + 1]) : [], 0);
          return;
        }
        const { start, text } = sentences[i];
        if (!/[\p{L}\p{N}]/u.test(text)) {
          say(p, sentences, i + 1);
          return;
        }
        const words = new SpeechSynthesisUtterance(text);
        words.lang = 'en-GB';
        words.rate = latest.current.rate;
        words.voice = latest.current.voices.find(v => v.name === latest.current.voice) ?? null;
        words.onend = () => say(p, sentences, i + 1);
        words.onerror = event => {
          if (mine !== run.current || event.error === 'canceled' || event.error === 'interrupted') return;
          stop();
          setProblem('The voice stopped. Check that this device has an English voice, then try again.');
        };
        setNow({ paragraph: p, start, end: start + text.trimEnd().length });
        synth.speak(words);
      }
      const first = sentencesOf(texts[paragraph] ?? '');
      say(paragraph, first, Math.max(0, first.findLastIndex(s => s.start <= wantedStart)));
    },
    [stop],
  );

  useEffect(() => stop, [stop]); // silence when the reader closes
  return { on, now, voices, problem, speakFrom, stop };
}
