// Code 39, the barcode many library scanners read. Each letter is 9 stripes: bar, gap, bar… n is narrow, w is wide.
const STRIPES = {
  0: 'nnnwwnwnn', 1: 'wnnwnnnnw', 2: 'nnwwnnnnw', 3: 'wnwwnnnnn', 4: 'nnnwwnnnw', 5: 'wnnwwnnnn', 6: 'nnwwwnnnn', 7: 'nnnwnnwnw', 8: 'wnnwnnwnn', 9: 'nnwwnnwnn',
  A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn',
  K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn',
  U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn', Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '*': 'nwnnwnwnn',
};

export default function Barcode({ text }) {
  let x = 0;
  const bars = [];
  for (const letter of `*${text}*`) {
    [...(STRIPES[letter] ?? '')].forEach((size, i) => {
      const width = size === 'w' ? 3 : 1;
      if (i % 2 === 0) bars.push(<rect key={x} x={x} width={width} height="20" />);
      x += width;
    });
    x += 1; // the gap between letters
  }
  return <svg className="barcode" viewBox={`-6 -2 ${x + 11} 24`} preserveAspectRatio="none" role="img" aria-label={`Barcode of ${text}`}>{bars}</svg>;
}
