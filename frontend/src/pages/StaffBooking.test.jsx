import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../App.jsx';
import { AuthProvider } from '../auth/AuthContext.jsx';
import { ada, fakeApi } from '../test/fakeApi.js';

const staff = { ...ada, firstName: 'Sam', role: 'STAFF' };
const BOOK = '/api/staff/bookings';

const grid = {
  date: '2026-12-02',
  slots: ['18:00', '18:30'],
  courts: [
    {
      id: 1,
      name: 'Court 1',
      slots: [
        { time: '18:00', status: 'FREE' },
        { time: '18:30', status: 'BOOKED' },
      ],
    },
  ],
};

const player = {
  id: 3,
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@example.com',
  phone: '0612345678',
};

const created = {
  id: 9,
  courtId: 1,
  courtName: 'Court 1',
  date: '2026-12-02',
  start: '18:00',
  end: '19:00',
  duration: 60,
  totalPrice: '40.00',
  player,
  guest: null,
};

const renderAt = (path, routes = {}) => {
  const fetchMock = fakeApi({
    'GET /api/health': { status: 200, body: { status: 'OK' } },
    'GET /api/users/me': { status: 200, body: staff },
    'GET /api/availability?date=2026-12-02': { status: 200, body: grid },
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

// Chooses Court 1 on 2 December 2026 at 18:00, then books.
async function chooseSlotAndBook() {
  fireEvent.change(screen.getByLabelText('Day'), {
    target: { value: '2026-12-02' },
  });
  await screen.findByRole('option', { name: 'Court 1' });
  fireEvent.change(screen.getByLabelText('Court'), { target: { value: '1' } });
  fireEvent.change(screen.getByLabelText('Start time'), {
    target: { value: '18:00' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Book' }));
}

const sentBody = (fetchMock) =>
  JSON.parse(
    fetchMock.mock.calls.find(([u, o]) => u === BOOK && o?.method === 'POST')[1]
      .body,
  );

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Book for a player page', () => {
  it('finds a registered player by name and books a court for them', async () => {
    const fetchMock = renderAt('/staff/book', {
      'GET /api/users?search=ada%20love': { status: 200, body: [player] },
      [`POST ${BOOK}`]: { status: 201, body: created },
    });

    fireEvent.change(await screen.findByLabelText('Name, email or phone'), {
      target: { value: 'ada love' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Choose Ada Lovelace' }),
    );
    expect(
      screen.getByText('Booking for: Ada Lovelace, ada@example.com'),
    ).toBeTruthy();
    await chooseSlotAndBook();

    const status = await screen.findByRole('status');
    expect(status.textContent).toBe(
      'Booking created: Court 1, 2026-12-02, 18:00 to 19:00, for Ada Lovelace. Price: 40.00 EUR. See the booking',
    );
    expect(
      screen
        .getByRole('link', { name: 'See the booking' })
        .getAttribute('href'),
    ).toBe('/staff/bookings/9');
    expect(sentBody(fetchMock)).toEqual({
      courtId: 1,
      date: '2026-12-02',
      start: '18:00',
      duration: 60,
      playerId: 3,
    });
  });

  it('books a court for a guest with a name and a phone number', async () => {
    const fetchMock = renderAt('/staff/book', {
      [`POST ${BOOK}`]: {
        status: 201,
        body: {
          ...created,
          player: null,
          guest: { name: 'John Guest', phone: '0699999999' },
        },
      },
    });

    fireEvent.click(await screen.findByLabelText('Guest'));
    fireEvent.change(screen.getByLabelText('Guest name'), {
      target: { value: 'John Guest' },
    });
    fireEvent.change(screen.getByLabelText('Guest phone'), {
      target: { value: '0699999999' },
    });
    await chooseSlotAndBook();

    expect((await screen.findByRole('status')).textContent).toMatch(
      /for John Guest\./,
    );
    expect(sentBody(fetchMock).guest).toEqual({
      name: 'John Guest',
      phone: '0699999999',
    });
  });

  it('shows the message of the API when the slot is taken', async () => {
    renderAt('/staff/book', {
      [`POST ${BOOK}`]: {
        status: 409,
        body: {
          error: {
            code: 'SLOT_UNAVAILABLE',
            message: 'This court is already booked',
          },
        },
      },
    });

    fireEvent.click(await screen.findByLabelText('Guest'));
    await chooseSlotAndBook();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'This court is already booked',
    );
  });

  it('is in the home menu of the front desk', async () => {
    renderAt('/');

    expect(
      (
        await screen.findByRole('link', { name: 'Book for a player' })
      ).getAttribute('href'),
    ).toBe('/staff/book');
  });
});
