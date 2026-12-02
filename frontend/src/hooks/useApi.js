import { useCallback, useEffect, useState } from 'react';
import { callApi } from '../api/client.js';

// Loads the data of `url` from the API (Lab 8: a custom hook keeps the fetch,
// loading and error code out of the pages). Returns:
// - data: the answer of the API (the last one received while a new request
//   runs), null before the first answer or after an error
// - loading: true while a request runs
// - error: the message of the API or of the network, '' when it worked
// - reload(): asks again
// - setData(data): replaces the data, e.g. with the answer of a POST
// A page that changes `url` gets the new data; an answer that arrives after
// the url changed or the page closed is ignored.
export default function useApi(url) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState({ key: null, data: null, error: '' });
  const key = `${version} ${url}`;

  useEffect(() => {
    let current = true;
    callApi(url).then(([data, error]) => {
      if (current) setResult({ key, data, error: error ?? '' });
    });
    return () => {
      current = false;
    };
  }, [key, url]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const setData = useCallback(
    (data) => setResult((r) => ({ ...r, data, error: '' })),
    [],
  );

  return {
    data: result.data,
    loading: result.key !== key,
    error: result.error,
    reload,
    setData,
  };
}
