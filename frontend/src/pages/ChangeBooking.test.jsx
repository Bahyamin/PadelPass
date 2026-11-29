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

const booking = {
  id: 2,
  courtId: 1,
  courtName: 'Court 1',
  date: '2026-12-02',
  start: '18:00',
  end: '19:30',
  duration: 90,
  status: 'CONFIRMED',
  totalPrice: '60.00',
};

const grid = {
  date: '2026-12-02',
  slots: ['10:00', '10:30', '18:00'],
  courts: [
    {
      id: 1,
      name: 'Court 1',
      slots: [
        { time: '10:00', status: 'FREE' },
        { time: '10:30', status: 'FREE' },
        { time: '18:00', status: 'BOOKED' },
      ],
    },
    {
      id: 2,
      name: 'Court 2',
      slots: [
        { time: '10:00', status: 'FREE' },
        { time: '10:30', status: 'BOOKED' },
        { time: '18:00', status: 'FREE' },
      ],
    },
  ],
};

const renderPage = (user, routes) => {
  const fetchMock = fakeApi({
    'GET /api/users/me': { status: 200, body: user },
    'GET /api/bookings/2': { status: 200, body: booking },
    'GET /api/availability?date=2026-12-02': { status: 200, body: grid },
    ...routes,
  });
  render(
    <MemoryRouter initialEntries={['/bookings/2/change']}>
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

describe('Change or cancel a booking page', () => {
  it('moves the booking to a free slot after a confirmation', async () => {
    const fetchMock = renderPage(ada, {
      'PATCH /api/bookings/2': {
        status: 200,
        body: {
          ...booking,
          courtId: 2,
          courtName: 'Court 2',
          start: '10:00',
          end: '11:00',
          duration: 60,
          totalPrice: '40.00',
        },
      },
    });

    const court = await screen.findByLabelText('Court');
    await screen.findByRole('option', { name: 'Court 2' });
    fireEvent.change(court, { target: { value: '2' } });
    const times = screen.getByLabelText('New start time');
    // Only the free times of the chosen court are offered.
    expect(
      within(times)
        .getAllByRole('option')
        .map((o) => o.value),
    ).toEqual(['', '10:00', '18:00']);
    fireEvent.change(times, { target: { value: '10:00' } });
    fireEvent.click(screen.getByLabelText('60 minutes'));
    fireEvent.click(screen.getByRole('button', { name: 'Move the booking' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm the change' }));

    expect((await screen.findByRole('status')).textContent).toMatch(
      /^Booking changed: Court 2, .* 10:00 to 11:00\. New total price: 40\.00 EUR$/,
    );
    const [, options] = fetchMock.mock.calls.find(
      ([url, o]) => url === '/api/bookings/2' && o?.method === 'PATCH',
    );
    expect(JSON.parse(options.body)).toEqual({
      courtId: 2,
      date: '2026-12-02',
      start: '10:00',
      duration: 60,
    });
  });

  it('shows the message of the API when the change is refused', async () => {
    renderPage(ada, {
      'POST /api/bookings/2/cancel': {
        status: 409,
        body: {
          error: {
            code: 'CHANGE_DEADLINE_PASSED',
            message:
              'A booking can be changed or cancelled online up to 24 hours before its start. Please call the club: 01 23 45 67 89',
          },
        },
      },
    });

    fireEvent.click(
      await screen.findByRole('button', { name: 'Cancel this booking' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Yes, cancel the booking' }),
    );

    expect((await screen.findByRole('alert')).textContent).toMatch(
      /Please call the club: 01 23 45 67 89$/,
    );
    expect(
      screen.getByRole('link', { name: 'Back to my bookings' }),
    ).toBeTruthy();
  });

  it('lets staff cancel the booking, opened from the booking details', async () => {
    const staff = { ...ada, role: 'STAFF' };
    renderPage(staff, {
      'POST /api/bookings/2/cancel': {
        status: 200,
        body: { ...booking, status: 'CANCELLED' },
      },
    });

    fireEvent.click(
      await screen.findByRole('button', { name: 'Cancel this booking' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Yes, cancel the booking' }),
    );

    expect((await screen.findByRole('status')).textContent).toBe(
      'Booking cancelled. The slot is free again.',
    );
    expect(
      screen.getByText(
        'This booking is cancelled or finished: it cannot be changed.',
      ),
    ).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: 'Back to the booking' })
        .getAttribute('href'),
    ).toBe('/staff/bookings/2');
  });
});
