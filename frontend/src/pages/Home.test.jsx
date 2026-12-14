import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { AuthProvider } from '../auth/AuthContext.jsx';
import { ada, fakeApi } from '../test/fakeApi.js';
import Home from './Home.jsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// Shows the path the router ended on.
function Arrived() {
  return <p>Arrived at {useLocation().pathname}</p>;
}

// Renders "/" for this user (null: a visitor).
function renderHome(user) {
  fakeApi({
    'GET /api/users/me': user
      ? { status: 200, body: user }
      : { status: 401, body: {} },
  });
  render(
    <MemoryRouter initialEntries={['/']}>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="*" element={<Arrived />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('Home page', () => {
  it.each([
    ['a visitor', null, '/book'],
    ['a player', ada, '/book'],
    ['the front desk', { ...ada, role: 'STAFF' }, '/staff/planning'],
    [
      'an equipment manager',
      { ...ada, role: 'EQUIPMENT_MANAGER' },
      '/admin/equipment',
    ],
    ['an administrator', { ...ada, role: 'ADMIN' }, '/admin/dashboard'],
  ])('sends %s to the page of the role', async (_, user, path) => {
    renderHome(user);
    expect(await screen.findByText(`Arrived at ${path}`)).toBeTruthy();
  });
});
