import { useCallback, useEffect, useRef, useState } from 'react';

// Loads data for a page and keeps it fresh.
//   const { data, error, loading, reload } = useFetch(() => getStats(id, range), `${id}:${range}`)
// - `key`: when it changes (new id, new range), the data is fetched again.
// - `refreshMs`: optionally re-fetch in the background, e.g. every 30 s.
// Old data stays on screen while reloading, so charts don't flash empty.
export function useFetch(fetcher, key, { refreshMs } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  // Always call the latest fetcher without re-running effects on every render.
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  // If a slow response for an old key arrives after a newer one, ignore it.
  const latestRequest = useRef(0);

  const reload = useCallback(async () => {
    const requestId = ++latestRequest.current;
    try {
      const result = await fetcherRef.current();
      if (requestId !== latestRequest.current) return;
      setData(result);
      setError(null);
    } catch (err) {
      if (requestId !== latestRequest.current) return;
      setError(err);
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    reload();
  }, [key, reload]);

  useEffect(() => {
    if (!refreshMs) return undefined;
    const timer = setInterval(reload, refreshMs);
    return () => clearInterval(timer);
  }, [reload, refreshMs]);

  return { data, error, loading, reload, setData };
}
