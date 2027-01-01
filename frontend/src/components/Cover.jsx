import { useState } from 'react';

// Every book starts as a cloth-bound cover made with CSS. The real cover is laid over it once it
// has loaded, so a slow or missing picture never leaves a gap.
// The same book always gets the same cloth, because the colour comes from its id.
const CLOTHS = ['green', 'oxblood', 'blue', 'mustard', 'plum', 'teal'];
export const clothFor = id => CLOTHS[id % CLOTHS.length];

export const gutenbergCover = id => `https://www.gutenberg.org/cache/epub/${id}/pg${id}.cover.medium.jpg`;
// Open Library finds a printed book's cover by ISBN. default=false means "say so if there is none".
const byIsbn = isbn => `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`;
export const coverOf = ({ cover, isbn }) => cover || (isbn ? byIsbn(isbn) : null);

export default function Cover({ id, title, author, image, isbn }) {
  const src = coverOf({ cover: image, isbn });
  const [loaded, setLoaded] = useState(null); // the address that loaded, so a new book starts again
  return (
    <div className={`cover cloth-${clothFor(id)}`} aria-hidden="true">
      <span className="cover-title">{title}</span>
      <span className="cover-author">{author}</span>
      {src && <img className={loaded === src ? 'on' : ''} src={src} alt="" loading="lazy" onLoad={() => setLoaded(src)} />}
    </div>
  );
}
