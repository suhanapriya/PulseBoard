import { act, renderHook, waitFor } from '@testing-library/react';
import { useFetch } from './useFetch.js';

// A promise we can resolve from the test, to control the order responses arrive in.
function deferred() {
  let resolve;
  const promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
}

describe('useFetch', () => {
  it('loads data, then exposes it', async () => {
    const { result } = renderHook(() => useFetch(() => Promise.resolve('hello'), 'k'));

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.data).toBe('hello'));
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('exposes errors', async () => {
    const { result } = renderHook(() => useFetch(() => Promise.reject(new Error('boom')), 'k'));
    await waitFor(() => expect(result.current.error?.message).toBe('boom'));
  });

  it('ignores a slow response for an old key that arrives after a newer one', async () => {
    const slow = deferred();
    const fast = deferred();
    const responses = { '24h': slow.promise, '7d': fast.promise };

    const { result, rerender } = renderHook(
      ({ range }) => useFetch(() => responses[range], range),
      {
        initialProps: { range: '24h' },
      },
    );
    rerender({ range: '7d' }); // user switches tabs before 24h answers

    await act(async () => fast.resolve('7d data'));
    await act(async () => slow.resolve('24h data')); // the old answer arrives last

    expect(result.current.data).toBe('7d data');
  });
});
