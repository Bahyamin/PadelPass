import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../App.jsx';
import { AuthProvider } from '../auth/AuthContext.jsx';
import { ada, fakeApi } from '../test/fakeApi.js';
import Feedback from './Feedback.jsx';
import { NAV_LINKS } from './Header.jsx';

// Renders the app at `path` for a user with this role (null: a visitor).
const renderAt = (path, role) => {
  const fetchMock = fakeApi({
    'GET /api/health': { status: 200, body: { status: 'OK' } },
    'GET /api/users/me': role
      ? { status: 200, body: { ...ada, role } }
      : { status: 401, body: {} },
    'POST /api/auth/logout': { status: 204, body: {} },
  });
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
  return fetchMock;
};

// The labels of the links of the navigation, in order.
const navLabels = () =>
  [...screen.getByRole('navigation', { name: 'Main' }).querySelectorAll('a')]
    .map((a) => a.textContent)
    .slice(1); // without the name of the app

const labels = (...paths) =>
  paths.map((path) => NAV_LINKS.find((l) => l.to === path).label);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('Header and navigation (FR-07)', () => {
  it('shows a visitor the public pages, Log in and Create an account', async () => {
    renderAt('/', null);

    await screen.findByRole('link', { name: 'Log in' });
    expect(navLabels()).toEqual([
      'Book a court',
      'Equipment for rent',
      'Log in',
      'Create an account',
    ]);
    expect(screen.queryByRole('button', { name: 'Log out' })).toBeNull();
  });

  it.each([
    ['PLAYER', labels('/book', '/equipment', '/my-bookings', '/profile')],
    [
      'STAFF',
      labels(
        '/book',
        '/equipment',
        '/my-bookings',
        '/staff/planning',
        '/staff/book',
        '/profile',
      ),
    ],
    [
      'EQUIPMENT_MANAGER',
      labels(
        '/book',
        '/equipment',
        '/my-bookings',
        '/staff/planning',
        '/staff/book',
        '/admin/equipment',
        '/profile',
      ),
    ],
    ['ADMIN', NAV_LINKS.map((l) => l.label)],
  ])('shows a %s only the pages of the role', async (role, expected) => {
    renderAt('/', role);

    await screen.findByRole('button', { name: 'Log out' });
    expect(navLabels()).toEqual(expected);
  });

  it('is on every page, and Log out goes to the login page', async () => {
    const fetchMock = renderAt('/my-bookings', 'PLAYER');

    fireEvent.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', {
      method: 'POST',
    });
    expect(navLabels()).toContain('Create an account');
  });
});

describe('Feedback', () => {
  it('shows the error, else the success message, else nothing', () => {
    const { rerender, container } = render(
      <Feedback message="Saved" error="Refused" />,
    );
    expect(screen.getByRole('alert').textContent).toBe('Refused');
    expect(screen.queryByRole('status')).toBeNull();

    rerender(<Feedback message="Saved" />);
    expect(screen.getByRole('status').textContent).toBe('Saved');

    rerender(<Feedback />);
    expect(container.innerHTML).toBe('');
  });

  it('draws the links of the last user seen while the session is read', () => {
    localStorage.setItem(
      'padelbook.header',
      JSON.stringify({ role: 'ADMIN', firstName: 'Club' }),
    );
    // The session never answers in this test: only the remembered role shows.
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    );
    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeTruthy();
    expect(screen.getByText('Club')).toBeTruthy();
  });

  it('remembers the role of the user once the session is read', async () => {
    renderAt('/login', 'STAFF');

    await screen.findByRole('button', { name: 'Log out' });
    expect(JSON.parse(localStorage.getItem('padelbook.header'))).toEqual({
      role: 'STAFF',
      firstName: 'Ada',
    });
  });
});
