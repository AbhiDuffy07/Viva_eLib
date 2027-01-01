const paragraphOf = node => (node.nodeType === 1 ? node : node.parentElement)?.closest('[data-p]');

// What the reader has selected, as letters inside one paragraph. Null when nothing useful is selected.
export function selectedWords() {
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  const paragraph = paragraphOf(range.startContainer);
  if (!paragraph) return null;

  const before = document.createRange();
  before.selectNodeContents(paragraph);
  before.setEnd(range.startContainer, range.startOffset);
  const whole = paragraph.textContent;
  let start = before.toString().length;
  // A selection that runs into the next paragraph is kept up to the end of this one.
  let end = paragraphOf(range.endContainer) === paragraph ? start + range.toString().length : whole.length;
  while (start < end && /\s/.test(whole[start])) start += 1;
  while (end > start && /\s/.test(whole[end - 1])) end -= 1;
  if (start === end) return null;
  return { paragraph: Number(paragraph.dataset.p), start, end, text: whole.slice(start, end), box: range.getBoundingClientRect() };
}
