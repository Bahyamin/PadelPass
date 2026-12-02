import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../App.jsx';
import { AuthProvider } from '../auth/AuthContext.jsx';
import { ada, fakeApi } from '../test/fakeApi.js';

const profile = { ...ada, phone: '0612345678' };

const renderProfile = (user, routes = {}) => {
  const fetchMock = fakeApi({
    'GET /api/health': { status: 200, body: { status: 'OK' } },
    'GET /api/users/me': { status: 200, body: user },
    ...routes,
  });
  render(
    <MemoryRouter initialEntries={['/profile']}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
  return fetchMock;
};

async function confirmDeletion(password) {
  fireEvent.click(
    await screen.findByRole('button', { name: 'Delete my account' }),
  );
  fireEvent.change(screen.getByLabelText('Password'), {
    target: { value: password },
  });
  fireEvent.click(
    screen.getByRole('button', { name: 'Yes, delete my account' }),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// FR-05, NFR-10: export my data, delete my account.
describe('My data (profile page)', () => {
  it('downloads my data as a file', async () => {
    renderProfile(profile);

    const link = await screen.findByRole('link', { name: 'Export my data' });
    expect(link.getAttribute('href')).toBe('/api/users/me/export');
    expect(link.hasAttribute('download')).toBe(true);
  });

  it('deletes my account after the confirmation and logs me out', async () => {
    const fetchMock = renderProfile(profile, {
      'DELETE /api/users/me': { status: 204, body: {} },
    });

    await confirmDeletion('padel1234');

    // Logged out: the login page opens.
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy();
    const [, options] = fetchMock.mock.calls.find(
      ([url, o]) => url === '/api/users/me' && o?.method === 'DELETE',
    );
    expect(JSON.parse(options.body)).toEqual({ password: 'padel1234' });
  });

  it('keeps me on the page when the password is wrong', async () => {
    renderProfile(profile, {
      'DELETE /api/users/me': {
        status: 400,
        body: {
          error: {
            code: 'WRONG_PASSWORD',
            message: 'The password is not correct',
          },
        },
      },
    });

    await confirmDeletion('wrong');

    expect((await screen.findByRole('alert')).textContent).toBe(
      'The password is not correct',
    );
    expect(screen.getByRole('heading', { name: 'My profile' })).toBeTruthy();
  });

  it('offers no deletion to a staff account', async () => {
    renderProfile({ ...profile, role: 'STAFF' });

    expect(
      await screen.findByRole('link', { name: 'Export my data' }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete my account' })).toBe(
      null,
    );
  });
});
