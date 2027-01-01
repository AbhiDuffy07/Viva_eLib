import { useRef } from 'react';

import { useScrollProgress } from '../hooks.js';

const STEPS = [
  { title: 'Make the page yours', text: 'Bigger letters, another font, more space between the lines. Your place never moves.' },
  { title: 'Read into the night', text: 'Switch to sepia or night, and the whole page goes easy on your eyes.' },
  { title: 'Keep the good lines', text: 'Select any words to highlight them and add a note. They wait for you in Highlights.' },
  { title: 'Or close your eyes', text: 'Press Read aloud and it carries on from this page. Or play a full audiobook, read by real people.' },
];
// The opening of Alice's Adventures in Wonderland, as the reader shows it.
const KEEP = '‘and what is the use of a book,’ thought Alice ‘without pictures or conversations?’';
const BEFORE = 'Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do: once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it, ';
const SPOKEN = 'So she was considering in her own mind whether the pleasure of making a daisy-chain would be worth the trouble of getting up and picking the daisies, when suddenly a White Rabbit with pink eyes ran close by her.'.split(' ');

// A real page that changes while you scroll, to show what the reader can do.
export default function ReadingDemo() {
  const section = useRef(null);
  const progress = useScrollProgress(section);
  const at = Math.min(STEPS.length - 1, Math.floor(progress * STEPS.length));
  const word = at === 3 ? Math.floor((progress * STEPS.length - 3) * (SPOKEN.length + 3)) : -1;

  return (
    <section className="story demo" ref={section} aria-labelledby="demo-title">
      <div className="story-stage" aria-hidden="true">
        <div className={`demo-page step-${at}`}>
          <h4>Down the Rabbit-Hole</h4>
          <p>{BEFORE}<mark>{KEEP}</mark></p>
          <p>{SPOKEN.map((w, i) => <span key={i} className={i <= word ? 'heard' : ''}>{w} </span>)}</p>
          <span className="demo-note">This is why I like picture books</span>
          <span className="bars" aria-hidden="true"><i /><i /><i /><i /><i /></span>
        </div>
      </div>
      <div className="story-text">
        <h2 id="demo-title">A reading room that never closes</h2>
        <ol>
          {STEPS.map((s, i) => (
            <li key={s.title} className={i === at ? 'chapter now' : 'chapter'}><h3>{s.title}</h3><p>{s.text}</p></li>
          ))}
        </ol>
      </div>
    </section>
  );
}
