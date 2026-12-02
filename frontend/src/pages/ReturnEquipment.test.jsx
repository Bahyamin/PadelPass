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

const staff = { ...ada, firstName: 'Sam', role: 'STAFF' };
const RETURN = '/api/staff/bookings/7/return';

const rental = (id, code, extra = {}) => ({
  id,
  code,
  typeName: 'Racket',
  pickedUpAt: '2026-12-02T17:55',
  returnedAt: null,
  returnCondition: null,
  ...extra,
});

const details = {
  id: 7,
  courtId: 1,
  courtName: 'Court 1',
  date: '2026-12-02',
  start: '18:00',
  end: '19:30',
  duration: 90,
  status: 'CONFIRMED',
  paymentStatus: 'UNPAID',
  courtPrice: '60.00',
  equipment: [{ typeId: 1, name: 'Racket', quantity: 2, unitPrice: '4.00' }],
  equipmentPrice: '8.00',
  feesTotal: '0.00',
  totalPrice: '68.00',
  player: ada,
  guest: null,
  rentals: [rental(3, 'RKT-01'), rental(4, 'RKT-02')],
  payment: null,
};

const renderAt = (path, booking, routes = {}) => {
  const fetchMock = fakeApi({
    'GET /api/users/me': { status: 200, body: staff },
    'GET /api/bookings/7': { status: 200, body: booking },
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

const choose = (code, condition) =>
  fireEvent.click(
    within(
      screen.getByRole('group', { name: `${code} (Racket)` }),
    ).getByLabelText(condition),
  );

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Equipment return page', () => {
  it('asks a condition for each item, then sends them and shows the fees', async () => {
    const fetchMock = renderAt('/staff/bookings/7/return', details, {
      [`POST ${RETURN}`]: {
        status: 200,
        body: {
          ...details,
          feesTotal: '60.00',
          totalPrice: '128.00',
          rentals: [
            rental(3, 'RKT-01', {
              returnedAt: '2026-12-02T19:35',
              returnCondition: 'OK',
            }),
            rental(4, 'RKT-02', {
              returnedAt: '2026-12-02T19:35',
              returnCondition: 'DAMAGED',
            }),
          ],
        },
      },
    });

    expect(
      await screen.findByText(
        'Court 1, 2026-12-02, 18:00 to 19:30: Ada Lovelace',
      ),
    ).toBeTruthy();
    const validate = screen.getByRole('button', {
      name: 'Validate the return',
    });
    choose('RKT-01', 'OK');
    expect(validate.disabled).toBe(true); // RKT-02 has no condition yet
    choose('RKT-02', 'Damaged');
    expect(validate.disabled).toBe(false);
    fireEvent.click(validate);

    expect((await screen.findByRole('status')).textContent).toBe(
      'Return recorded. Damage fees of the booking: 60.00 EUR, amount due: 128.00 EUR.',
    );
    expect(screen.getByText('RKT-02 (Racket): Damaged')).toBeTruthy();
    expect(screen.getByText('No item is waiting to be returned.')).toBeTruthy();
    const [, options] = fetchMock.mock.calls.find(
      ([url, o]) => url === RETURN && o?.method === 'POST',
    );
    expect(JSON.parse(options.body)).toEqual({
      items: [
        { rentalId: 3, condition: 'OK' },
        { rentalId: 4, condition: 'DAMAGED' },
      ],
    });
  });

  it('shows the message of the API when the return is refused', async () => {
    renderAt(
      '/staff/bookings/7/return',
      { ...details, rentals: [rental(3, 'RKT-01')] },
      {
        [`POST ${RETURN}`]: {
          status: 409,
          body: {
            error: {
              code: 'ALREADY_RETURNED',
              message: 'RKT-01 is already returned',
            },
          },
        },
      },
    );

    await screen.findByRole('group', { name: 'RKT-01 (Racket)' });
    choose('RKT-01', 'Missing');
    fireEvent.click(
      screen.getByRole('button', { name: 'Validate the return' }),
    );

    expect((await screen.findByRole('alert')).textContent).toBe(
      'RKT-01 is already returned',
    );
  });

  it('is opened from the booking details while an item is not returned', async () => {
    renderAt('/staff/bookings/7', details);
    expect(
      (
        await screen.findByRole('link', { name: 'Record the return' })
      ).getAttribute('href'),
    ).toBe('/staff/bookings/7/return');
    cleanup();

    renderAt('/staff/bookings/7', {
      ...details,
      rentals: [
        rental(3, 'RKT-01', {
          returnedAt: '2026-12-02T19:35',
          returnCondition: 'OK',
        }),
      ],
    });
    expect(await screen.findByText('RKT-01')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Record the return' })).toBe(
      null,
    );
  });
});
