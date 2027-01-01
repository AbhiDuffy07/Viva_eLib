import { memo } from 'react';

// One paragraph, cut wherever a highlight or the spoken sentence starts or ends.
function Paragraph({ index, text, marks, said }) {
  const cuts = new Set([0, text.length]);
  for (const m of marks) cuts.add(Math.min(m.start, text.length)).add(Math.min(m.end, text.length));
  if (said) cuts.add(said.start).add(said.end);
  const edges = [...cuts].sort((a, b) => a - b);

  return (
    <p data-p={index} className={text.includes('\n') ? 'verse' : undefined}>
      {edges.slice(0, -1).map((from, i) => {
        const to = edges[i + 1];
        const mark = marks.find(m => m.start <= from && to <= m.end);
        const spoken = said && said.start <= from && to <= said.end;
        const words = text.slice(from, to);
        if (!mark && !spoken) return words;
        const look = [mark && 'kept', mark?.note && 'noted', spoken && 'said'].filter(Boolean).join(' ');
        return <mark key={from} data-mark={mark?.id} className={look}>{words}</mark>;
      })}
    </p>
  );
}
export default memo(Paragraph);
