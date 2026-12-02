import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../App.jsx';
import { AuthProvider } from '../auth/AuthContext.jsx';
import { ada, fakeApi } from '../test/fakeApi.js';

const line = {
  id: 1,
  itemId: 3,
  code: 'RKT-01',
  typeName: 'Racket',
  bookingId: 7,
  date: '2026-11-20',
  start: '18:00',
  courtName: 'Court 1',
  playerId: 1,
  player: 'Ada Lovelace',
  pickedUpAt: '2026-11-20T17:55',
  returnedAt: '2026-11-20T19:35',
  returnCondition: 'DAMAGED',
  incident: true,
  feeCharged: '60.00',
};
const guestLine = {
  ...line,
  id: 2,
  playerId: null,
  player: 'John Guest',
  returnedAt: null,
  returnCondition: null,
  incident: false,
  feeCharged: '0.00',
};
const ITEM_URL = 'GET /api/admin/equipment-items/3/history';
const PLAYER_URL = 'GET /api/admin/players/1/rentals';

const renderApp = (path, role, routes) => {
  fakeApi({
    'GET /api/users/me': { status: 200, body: { ...ada, role } },
    ...routes,
  });
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Rental history pages', () => {
  it('shows the rentals of an item, with the player, the condition and the fee', async () => {
    renderApp('/admin/equipment/items/3/history', 'EQUIPMENT_MANAGER', {
      [ITEM_URL]: {
        status: 200,
        body: {
          item: { id: 3, code: 'RKT-01', typeName: 'Racket' },
          rentals: [guestLine, line],
        },
      },
    });

    expect(
      await screen.findByRole('heading', { name: 'RKT-01 (Racket)' }),
    ).toBeTruthy();
    const [, guest, player] = screen.getAllByRole('row');
    expect(guest.textContent).toContain('Guest: John Guest');
    expect(guest.textContent).toContain('Not returned');
    expect(player.textContent).toContain('Damaged (incident)60.00 EUR');
    expect(
      screen.getByRole('link', { name: 'Ada Lovelace' }).getAttribute('href'),
    ).toBe('/admin/players/1/rentals');
  });

  it('shows the rentals and incidents of a player', async () => {
    renderApp('/admin/players/1/rentals', 'EQUIPMENT_MANAGER', {
      [PLAYER_URL]: {
        status: 200,
        body: {
          player: { id: 1, firstName: 'Ada', lastName: 'Lovelace' },
          rentals: [line],
        },
      },
    });

    expect(await screen.findByText('1 rental(s), 1 incident(s)')).toBeTruthy();
    expect(screen.getByText('RKT-01 (Racket)')).toBeTruthy();
  });

  it('says when there is no rental, and shows the refusal of the API', async () => {
    renderApp('/admin/players/1/rentals', 'EQUIPMENT_MANAGER', {
      [PLAYER_URL]: {
        status: 200,
        body: {
          player: { id: 1, firstName: 'Ada', lastName: 'Lovelace' },
          rentals: [],
        },
      },
    });
    expect(await screen.findByText('No rental yet.')).toBeTruthy();
    cleanup();

    renderApp('/admin/players/1/rentals', 'EQUIPMENT_MANAGER', {
      [PLAYER_URL]: {
        status: 404,
        body: { error: { message: 'This player does not exist' } },
      },
    });
    expect((await screen.findByRole('alert')).textContent).toBe(
      'This player does not exist',
    );
  });

  it('opens from the inventory and from the booking details', async () => {
    const racket = {
      id: 1,
      name: 'Racket',
      category: 'RACKET',
      rentalPrice: '4.00',
      damageFee: '60.00',
      isActive: true,
      items: [{ id: 3, code: 'RKT-01', status: 'AVAILABLE' }],
    };
    renderApp('/admin/equipment', 'EQUIPMENT_MANAGER', {
      'GET /api/admin/equipment-types': { status: 200, body: [racket] },
    });
    const item = await screen.findByRole('link', { name: 'RKT-01' });
    expect(item.getAttribute('href')).toBe('/admin/equipment/items/3/history');
    cleanup();

    const booking = {
      id: 7,
      courtName: 'Court 1',
      date: '2026-12-02',
      start: '18:00',
      end: '19:30',
      duration: 90,
      status: 'CONFIRMED',
      paymentStatus: 'UNPAID',
      player: { ...ada, phone: '0612345678' },
      equipment: [],
      rentals: [],
    };
    const details = { 'GET /api/bookings/7': { status: 200, body: booking } };
    renderApp('/staff/bookings/7', 'EQUIPMENT_MANAGER', details);
    const player = await screen.findByRole('link', {
      name: 'Rental history of the player',
    });
    expect(player.getAttribute('href')).toBe('/admin/players/1/rentals');
    cleanup();

    // The front desk does not see the link: the page is for the manager.
    renderApp('/staff/bookings/7', 'STAFF', details);
    expect(await screen.findByText('Status: Confirmed')).toBeTruthy();
    expect(
      screen.queryByRole('link', { name: 'Rental history of the player' }),
    ).toBeNull();
  });
});
