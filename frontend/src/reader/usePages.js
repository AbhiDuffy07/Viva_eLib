import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const GAP = 72; // space between two columns
const TWO_COLUMNS_FROM = 980; // px wide, like an open book

// Cuts a chapter into pages. The browser flows the text into columns as tall as the screen, and
// turning a page slides those columns sideways by exactly one screen.
export function usePages(chapter, settings, startAt) {
  const frame = useRef(null);
  const flow = useRef(null);
  // Where to land after the text is laid out again: {paragraph}, {fraction} or {end: true}.
  const goal = useRef(startAt);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [fontsReady, setFontsReady] = useState(0);
  const [view, setView] = useState({ page: 0, pages: 1, smooth: false, chapter: null });

  const columns = box.width >= TWO_COLUMNS_FROM ? 2 : 1;
  const step = box.width + GAP;

  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setBox({ width: Math.floor(width), height: Math.floor(height) });
    });
    watch.observe(frame.current);
    const again = () => setFontsReady(n => n + 1); // letters change width when a font arrives
    document.fonts?.addEventListener('loadingdone', again);
    return () => {
      watch.disconnect();
      document.fonts?.removeEventListener('loadingdone', again);
    };
  }, []);

  const pageOf = useCallback(
    element => {
      const left = element.getClientRects()[0]?.left ?? 0;
      return Math.max(0, Math.floor((left - flow.current.getBoundingClientRect().left + 2) / step));
    },
    [step],
  );

  const firstParagraphOn = useCallback(
    page => {
      let last = 0;
      for (const element of flow.current.querySelectorAll('[data-p]')) {
        const at = pageOf(element);
        if (at > page) break;
        last = Number(element.dataset.p);
        if (at === page) break;
      }
      return last;
    },
    [pageOf],
  );

  useLayoutEffect(() => {
    if (!chapter || !box.width) return;
    const pages = Math.max(1, Math.ceil((flow.current.scrollWidth + GAP) / step - 0.02));
    const { paragraph, fraction, end } = goal.current;
    const target = paragraph != null && flow.current.querySelector(`[data-p="${paragraph}"]`);
    const page = end ? pages - 1 : target ? pageOf(target) : Math.floor((fraction || 0) * pages);
    setView({ page: Math.min(page, pages - 1), pages, smooth: false, chapter });
  }, [chapter, box, step, pageOf, fontsReady, settings.font, settings.size, settings.spacing]);

  const goToPage = useCallback(
    page => {
      goal.current = { paragraph: firstParagraphOn(page) };
      setView(old => ({ ...old, page, smooth: true }));
    },
    [firstParagraphOn],
  );

  const style = {
    height: box.height,
    columnWidth: (box.width - GAP * (columns - 1)) / columns,
    columnGap: GAP,
    transform: `translateX(${-view.page * step}px)`,
    transition: view.smooth ? 'transform 0.28s ease-out' : 'none',
  };
  // Until the new chapter is measured, page and pages still describe the old one.
  const ready = !!chapter && view.chapter === chapter;
  return { frame, flow, goal, style, page: view.page, pages: view.pages, ready, pageOf, firstParagraphOn, goToPage };
}
