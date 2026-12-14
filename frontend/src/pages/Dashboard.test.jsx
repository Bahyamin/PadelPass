import { afterEach, describe, it, expect, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../App.jsx';
import { AuthProvider } from '../auth/AuthContext.jsx';
import { ada, fakeApi } from '../test/fakeApi.js';

const occupancy = {
  overall: { bookedMinutes: 150, openMinutes: 900, rate: 16.7 },
  peak: { bookedMinutes: 90, openMinutes: 300, rate: 30 },
  offPeak: { bookedMinutes: 0, openMinutes: 0, rate: null },
};
const dashboard = {
  from: '2026-11-01',
  to: '2026-11-30',
  courts: [{ id: 1, name: 'Court 1', occupancy }],
  bookings: 12,
  cancellations: 3,
  rentals: 5,
  incidents: 2,
  revenue: { total: '208.00', paid: '128.00' },
};

const renderApp = (path, role, routes = {}) => {
  const fetchMock = fakeApi({
    'GET /api/health': { status: 200, body: { status: 'OK' } },
    'GET /api/users/me': { status: 200, body: { ...ada, role } },
    'GET /api/admin/dashboard': { status: 200, body: dashboard },
    ...routes,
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

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Dashboard page', () => {
  it('shows the occupancy per court, the activity and the revenue', async () => {
    renderApp('/admin/dashboard', 'ADMIN');

    const row = await screen.findByRole('row', { name: /^Court 1/ });
    expect(row.textContent).toContain('16.7 % (2.5 h of 15 h)');
    expect(row.textContent).toContain('No open hour');
    expect(
      within(row).getByRole('meter', { name: 'Court 1, peak' }).value,
    ).toBe(30);
    // Each figure of the activity: its term, then its value(s).
    const activity = within(screen.getByRole('region', { name: 'Activity' }));
    const figure = (term) =>
      [...activity.getByText(term, { selector: 'dt' }).parentElement.children]
        .filter((el) => el.tagName === 'DD')
        .map((dd) => dd.textContent);
    expect(figure('Bookings')).toEqual(['12']);
    expect(figure('Cancellations')).toEqual(['3']);
    expect(figure('Items rented')).toEqual(['5']);
    expect(figure('Incidents')).toEqual(['2', 'damaged or missing items']);
    expect(figure('Revenue')).toEqual([
      '208.00 EUR',
      '128.00 EUR already paid',
    ]);
  });

  it('loads the chosen period', async () => {
    const fetchMock = renderApp('/admin/dashboard', 'ADMIN', {
      'GET /api/admin/dashboard?from=2026-11-10&to=2026-11-30': {
        status: 200,
        body: { ...dashboard, from: '2026-11-10' },
      },
    });

    await screen.findByText('From 2026-11-01 to 2026-11-30');
    fireEvent.change(screen.getByLabelText('From'), {
      target: { value: '2026-11-10' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Show the period' }));

    expect(
      await screen.findByText('From 2026-11-10 to 2026-11-30'),
    ).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/admin/dashboard?from=2026-11-10&to=2026-11-30',
    );
  });

  it('shows the refusal of the API', async () => {
    renderApp('/admin/dashboard', 'ADMIN', {
      'GET /api/admin/dashboard': {
        status: 400,
        body: { error: { message: 'from must not be after to' } },
      },
    });

    expect((await screen.findByRole('alert')).textContent).toBe(
      'from must not be after to',
    );
  });

  it('is linked from the home page for administrators only', async () => {
    renderApp('/', 'ADMIN');
    expect(await screen.findByRole('link', { name: 'Dashboard' })).toBeTruthy();
    cleanup();

    renderApp('/', 'STAFF');
    expect(
      await screen.findByRole('heading', { name: 'Daily planning' }),
    ).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Dashboard' })).toBeNull();
  });
});
