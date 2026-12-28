import { useCallback, useEffect, useState } from 'react';
import { callApi } from '../../api/client.js';

const gridUrl = (day) => `/api/availability?date=${day}`;

// Loads the availability grid of `day`. A day already seen is shown at once
// from memory while it is asked again, and the next day is loaded in the
// background, so moving from one day to the next never waits.
// Returns { grid, loading, error, reload }: grid stays the last one received
// for this day; loading is true while the answer for this day is awaited.
export default function useDayGrid(day, nextDay) {
  // Grids already received, by day. Kept for the life of the page.
  const [cache] = useState(() => new Map());
  const [version, setVersion] = useState(0);
  const [state, setState] = useState({ key: null, grid: null, error: '' });
  const key = `${version} ${day}`;

  useEffect(() => {
    let current = true;
    callApi(gridUrl(day)).then(([data, error]) => {
      if (!current) return;
      if (data) cache.set(day, data);
      setState({ key, grid: data, error: error ?? '' });
      // Warm the next day once this one is on screen.
      if (data && nextDay && !cache.has(nextDay)) {
        callApi(gridUrl(nextDay)).then(([next]) => {
          if (next) cache.set(nextDay, next);
        });
      }
    });
    return () => {
      current = false;
    };
  }, [key, day, nextDay, cache]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const fresh = state.key === key;
  const cached = cache.get(day) ?? null;

  return {
    grid: fresh ? state.grid : cached,
    loading: !fresh,
    error: fresh ? state.error : '',
    reload,
  };
}
