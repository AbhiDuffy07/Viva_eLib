import { useState } from 'react';

// A cloth-bound cover made with CSS, so no image has to be downloaded.
// The same book always gets the same cloth, because the colour comes from its id.
const CLOTHS = ['green', 'oxblood', 'blue', 'mustard', 'plum', 'teal'];
export const clothFor = id => CLOTHS[id % CLOTHS.length];

export default function Cover({ id, title, author, image }) {
  const [broken, setBroken] = useState(false);
  if (image && !broken) {
    return <img className="cover cover-photo" src={image} alt="" loading="lazy" onError={() => setBroken(true)} />;
  }
  return (
    <div className={`cover cloth-${clothFor(id)}`} aria-hidden="true">
      <span className="cover-title">{title}</span>
      <span className="cover-author">{author}</span>
    </div>
  );
}
