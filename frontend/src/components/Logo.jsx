// Two books leaning on each other make the V of Viva. They tip into place once, and again on hover.
export function Mark() {
  return (
    <svg className="mark" viewBox="0 0 48 44" aria-hidden="true">
      <g className="mark-left">
        <path className="mark-a" d="M3.4 2h10.2a2 2 0 0 1 1.9 1.3L29 42H18.6L1.6 4.6A1.9 1.9 0 0 1 3.4 2z" />
        <path className="mark-band" d="M3.3 8.4h14l1.1 3.1H4.7zM5.7 13.7h13.5l.5 1.5H6.4z" />
      </g>
      <g className="mark-right">
        <path className="mark-b" d="M44.6 2H34.4a2 2 0 0 0-1.9 1.3L18.6 42H29.4L46.4 4.6A1.9 1.9 0 0 0 44.6 2z" />
        <path className="mark-band" d="M44.7 8.4h-14l-1.1 3.1h13.7zM37.9 24.2H24.9l-1 2.9h12.6z" />
      </g>
    </svg>
  );
}

export default function Logo() {
  return (
    <span className="logo">
      <Mark />
      <span className="logo-name">Viva eLib</span>
    </span>
  );
}
