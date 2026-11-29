import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../App.jsx';
import { AuthProvider } from '../auth/AuthContext.jsx';
import { ada, fakeApi } from '../test/fakeApi.js';

const staff = { ...ada, firstName: 'Sam', role: 'STAFF' };
const URL = '/api/staff/bookings/7/pickup';

const view = {
  booking: {
    id: 7,
    courtName: 'Court 1',
    date: '2026-12-02',
    start: '18:00',
    end: '19:30',
    player: 'Ada Lovelace',
  },
  types: [
    {
      typeId: 1,
      name: 'Racket',
      reserved: 2,
      handedOut: 0,
      remaining: 2,
      items: [
        { id: 1, code: 'RKT-01', status: 'AVAILABLE' },
        { id: 2, code: 'RKT-02', status: 'AVAILABLE' },
        { id: 3, code: 'RKT-03', status: 'AVAILABLE' },
        { id: 4, code: 'RKT-04', status: 'RENTED' },
      ],
    },
  ],
  handedOut: [],
};

const renderPage = (routes) => {
  const fetchMock = fakeApi({
    'GET /api/users/me': { status: 200, body: staff },
    [`GET ${URL}`]: { status: 200, body: view },
    ...routes,
  });
  render(
    <MemoryRouter initialEntries={['/staff/bookings/7/pick-up']}>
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

describe('Equipment pick-up page', () => {
  it('only lets the front desk tick available items, up to the quantity reserved', async () => {
    renderPage({});

    expect(
      await screen.findByText('Racket: 2 reserved, 0 handed out'),
    ).toBeTruthy();
    // An item that is not AVAILABLE cannot be selected.
    expect(screen.getByLabelText('RKT-04 (rented)').disabled).toBe(true);
    expect(
      screen.getByRole('button', { name: 'Record the pick-up' }).disabled,
    ).toBe(true);

    fireEvent.click(screen.getByLabelText('RKT-01'));
    fireEvent.click(screen.getByLabelText('RKT-02'));
    // 2 rackets reserved: the third one waits.
    expect(screen.getByLabelText('RKT-03').disabled).toBe(true);
  });

  it('sends the codes and shows the items handed out', async () => {
    const fetchMock = renderPage({
      [`POST ${URL}`]: {
        status: 201,
        body: {
          ...view,
          types: [{ ...view.types[0], handedOut: 1, remaining: 1 }],
          handedOut: [
            {
              id: 9,
              code: 'RKT-01',
              typeName: 'Racket',
              pickedUpAt: '2026-12-02T17:55',
            },
          ],
        },
      },
    });

    fireEvent.click(await screen.findByLabelText('RKT-01'));
    fireEvent.click(screen.getByRole('button', { name: 'Record the pick-up' }));

    expect((await screen.findByRole('status')).textContent).toBe(
      '1 item(s) handed out at 17:55.',
    );
    expect(screen.getByText('RKT-01 (Racket), at 17:55')).toBeTruthy();
    const [, options] = fetchMock.mock.calls.find(
      ([url, o]) => url === URL && o?.method === 'POST',
    );
    expect(JSON.parse(options.body)).toEqual({ codes: ['RKT-01'] });
  });

  it('shows the message of the API when the pick-up is refused', async () => {
    renderPage({
      [`POST ${URL}`]: {
        status: 409,
        body: {
          error: {
            code: 'ITEM_NOT_AVAILABLE',
            message: 'RKT-01 cannot be handed out: its status is RENTED',
          },
        },
      },
    });

    fireEvent.click(await screen.findByLabelText('RKT-01'));
    fireEvent.click(screen.getByRole('button', { name: 'Record the pick-up' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'RKT-01 cannot be handed out: its status is RENTED',
    );
  });

  it('is opened from the booking details', async () => {
    fakeApi({
      'GET /api/users/me': { status: 200, body: staff },
      'GET /api/bookings/7': {
        status: 200,
        body: {
          id: 7,
          courtName: 'Court 1',
          date: '2026-12-02',
          start: '18:00',
          end: '19:30',
          duration: 90,
          status: 'CONFIRMED',
          paymentStatus: 'UNPAID',
          courtPrice: '60.00',
          equipmentPrice: '8.00',
          feesTotal: '0.00',
          totalPrice: '68.00',
          equipment: [{ typeId: 1, name: 'Racket', quantity: 2 }],
          player: ada,
          guest: null,
          rentals: [],
        },
      },
    });
    render(
      <MemoryRouter initialEntries={['/staff/bookings/7']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(
      (
        await screen.findByRole('link', { name: 'Record the pick-up' })
      ).getAttribute('href'),
    ).toBe('/staff/bookings/7/pick-up');
  });
});
