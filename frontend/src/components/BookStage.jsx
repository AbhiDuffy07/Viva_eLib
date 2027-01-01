import { useRef } from 'react';

import Cover, { coverOf } from './Cover.jsx';

// The top of a book's own page: the book itself, lit by the colours of its own cover.
// It leans towards the pointer, like something you are holding.
export default function BookStage({ book, image, square, children, extra }) {
  const stage = useRef(null);
  const src = coverOf({ cover: image, isbn: book.isbn });
  function lean(event) {
    if (event.pointerType !== 'mouse') return;
    const box = stage.current.getBoundingClientRect();
    stage.current.style.setProperty('--lean-y', `${((event.clientX - box.left) / box.width - 0.5) * 36}deg`);
    stage.current.style.setProperty('--lean-x', `${(0.5 - (event.clientY - box.top) / box.height) * 16}deg`);
  }
  function rest() {
    stage.current.style.removeProperty('--lean-y');
    stage.current.style.removeProperty('--lean-x');
  }
  return (
    <section className="stage" ref={stage} onPointerMove={lean} onPointerLeave={rest}>
      {src && <div className="stage-glow" style={{ backgroundImage: `url("${src}")` }} aria-hidden="true" />}
      <div className={square ? 'big-cover square' : 'big-cover'}>
        <div className="big-cover-body"><Cover {...book} image={image} />{extra}</div>
      </div>
      <div className="stage-text">{children}</div>
    </section>
  );
}
