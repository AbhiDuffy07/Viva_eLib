// A few line icons, drawn for this site. The button around an icon always carries the words.
const PATHS = {
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  list: 'M4 6h16M4 12h16M4 18h10',
  bookmark: 'M7 4h10v16l-5-4-5 4z',
  play: 'M8 5l11 7-11 7z',
  pause: 'M8 5v14M16 5v14',
  sound: 'M4 10v4h4l5 4V6L8 10zM17 9a4 4 0 010 6',
  close: 'M6 6l12 12M18 6L6 18',
  skipBack: 'M6 5v14M19 5l-9 7 9 7z',
  skipNext: 'M18 5v14M5 5l9 7-9 7z',
};

export default function Icon({ name, filled }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}
