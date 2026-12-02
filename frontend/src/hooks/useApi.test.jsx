import { afterEach, describe, it, expect, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { callApi, sendJson, SERVER_UNREACHABLE } from '../api/client.js';
import { fakeApi } from '../test/fakeApi.js';
import useApi from './useApi.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('callApi and sendJson (api/client.js)', () => {
  it('returns the data, or the message of the API', async () => {
    fakeApi({
      'GET /api/courts': { status: 200, body: [{ id: 1 }] },
      'GET /api/admin/staff': {
        status: 403,
        body: { error: { message: 'Access denied' } },
      },
    });

    expect(await callApi('/api/courts')).toEqual([[{ id: 1 }], null]);
    expect(await callApi('/api/admin/staff')).toEqual([null, 'Access denied']);
  });

  it('says when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('down')));

    expect(await callApi('/api/courts')).toEqual([null, SERVER_UNREACHABLE]);
  });

  it('sends a JSON body', async () => {
    const fetchMock = fakeApi({
      'PATCH /api/users/me': { status: 200, body: { firstName: 'Ada' } },
    });

    await sendJson('/api/users/me', { firstName: 'Ada' }, 'PATCH');

    expect(fetchMock).toHaveBeenCalledWith('/api/users/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: '{"firstName":"Ada"}',
    });
  });
});

describe('useApi', () => {
  it('loads the data of the url', async () => {
    fakeApi({ 'GET /api/courts': { status: 200, body: [{ id: 1 }] } });

    const { result } = renderHook(() => useApi('/api/courts'));

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual([{ id: 1 }]);
    expect(result.current.error).toBe('');
  });

  it('gives the error of the API, or of the network', async () => {
    fakeApi({
      'GET /api/admin/staff': {
        status: 403,
        body: { error: { message: 'Access denied' } },
      },
    });
    const refused = renderHook(() => useApi('/api/admin/staff'));
    await waitFor(() => expect(refused.result.current.loading).toBe(false));
    expect(refused.result.current).toMatchObject({
      data: null,
      error: 'Access denied',
    });

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('down')));
    const down = renderHook(() => useApi('/api/courts'));
    await waitFor(() =>
      expect(down.result.current.error).toBe(SERVER_UNREACHABLE),
    );
  });

  it('asks again on reload, and loads a new url', async () => {
    const fetchMock = fakeApi({
      'GET /api/a': { status: 200, body: 'a' },
      'GET /api/b': { status: 200, body: 'b' },
    });
    const { result, rerender } = renderHook(({ url }) => useApi(url), {
      initialProps: { url: '/api/a' },
    });
    await waitFor(() => expect(result.current.data).toBe('a'));

    act(() => result.current.reload());
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetchMock).toHaveBeenCalledTimes(2);

    rerender({ url: '/api/b' });
    await waitFor(() => expect(result.current.data).toBe('b'));
  });

  it('lets the page replace the data with the answer of an action', async () => {
    fakeApi({ 'GET /api/a': { status: 200, body: 'a' } });
    const { result } = renderHook(() => useApi('/api/a'));
    await waitFor(() => expect(result.current.data).toBe('a'));

    act(() => result.current.setData('saved'));

    expect(result.current.data).toBe('saved');
    expect(result.current.loading).toBe(false);
  });
});
