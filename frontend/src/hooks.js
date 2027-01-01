import { useCallback, useEffect, useState } from 'react';

import { api } from './api.js';

// Loads one thing from the API and gives back {data, error, reload}.
export function useApi(path) {
  const [state, setState] = useState({ data: null, error: null });

  const reload = useCallback(() => {
    let current = true; // ignore an old answer that arrives after a newer one
    api(path)
      .then(data => current && setState({ data, error: null }))
      .catch(error => current && setState(old => ({ ...old, error })));
    return () => {
      current = false;
    };
  }, [path]);

  useEffect(() => reload(), [reload]);
  return { ...state, reload };
}

// How far the page has scrolled through an element: 0 at its top, 1 at its end.
export function useScrollProgress(ref) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let waiting = false;
    function measure() {
      waiting = false;
      if (!ref.current) return;
      const box = ref.current.getBoundingClientRect();
      const distance = box.height - window.innerHeight;
      setProgress(Math.min(1, Math.max(0, -box.top / distance)));
    }
    function onScroll() {
      if (waiting) return; // measure at most once per frame
      waiting = true;
      requestAnimationFrame(measure);
    }
    measure();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [ref]);

  return progress;
}
