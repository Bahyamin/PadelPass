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

const upcoming = {
  id: 2,
  date: '2026-11-25',
  start: '18:00',
  end: '19:30',
  duration: 90,
  courtName: 'Court 1',
  equipment: [
    { name: 'Racket', quantity: 2, unitPrice: '4.00' },
    { name: 'Balls (tube of 3)', quantity: 1, unitPrice: '5.00' },
  ],
  courtPrice: '60.00',
  equipmentPrice: '13.00',
  feesTotal: '0.00',
  totalPrice: '73.00',
  status: 'CONFIRMED',
  paymentStatus: 'UNPAID',
  changeDeadline: '2026-11-24T18:00',
  canChange: true,
};

// What the API adds to the two lists (PAD-26).
const rules = { changeDeadlineHours: 24, clubPhone: '01 23 45 67 89' };

const past = {
  ...upcoming,
  id: 1,
  date: '2026-11-10',
  start: '10:00',
  end: '11:00',
  duration: 60,
  courtName: 'Court 2',
  equipment: [],
  totalPrice: '28.00',
  status: 'COMPLETED',
  paymentStatus: 'PAID',
};

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/my-bookings']}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('My bookings page', () => {
  it('shows the upcoming bookings first, then the past ones, with all their details', async () => {
    fakeApi({
      'GET /api/users/me': { status: 200, body: ada },
      'GET /api/bookings/me': {
        status: 200,
        body: { upcoming: [upcoming], past: [past], ...rules },
      },
    });

    renderPage();

    const upcomingSection = await screen.findByRole('region', {
      name: 'Upcoming bookings',
    });
    const pastSection = screen.getByRole('region', { name: 'Past bookings' });
    // Upcoming comes before past in the page.
    expect(
      upcomingSection.compareDocumentPosition(pastSection) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    const [, row] = within(upcomingSection).getAllByRole('row');
    expect(
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual([
      'Wed, 25 Nov 2026',
      '18:00 - 19:30',
      'Court 1',
      '90 min',
      '2 × Racket, 1 × Balls (tube of 3)',
      '73.00 EUR',
      'Confirmed',
      'To pay at the club',
      'Change equipment Change the slot Cancel',
    ]);
    expect(
      within(row)
        .getByRole('link', { name: 'Change equipment' })
        .getAttribute('href'),
    ).toBe('/my-bookings/2/equipment');

    const [, pastRow] = within(pastSection).getAllByRole('row');
    expect(pastRow.textContent).toMatch(/Court 2/);
    expect(pastRow.textContent).toMatch(/None/);
    expect(pastRow.textContent).toMatch(/Completed/);
    expect(pastRow.textContent).toMatch(/Paid/);
  });

  it('cancels a booking after a confirmation and shows the new list', async () => {
    const fetchMock = fakeApi({
      'GET /api/users/me': { status: 200, body: ada },
      'GET /api/bookings/me': {
        status: 200,
        body: { upcoming: [upcoming], past: [], ...rules },
      },
      'POST /api/bookings/2/cancel': {
        status: 200,
        body: { id: 2, status: 'CANCELLED' },
      },
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    const question = screen.getByRole('region', { name: 'Cancel a booking' });
    expect(question.textContent).toMatch(
      /^Cancel your booking of Wed, 25 Nov 2026, 18:00 - 19:30, Court 1\?/,
    );
    // Nothing is sent before the confirmation.
    expect(
      fetchMock.mock.calls.some(([url]) => url === '/api/bookings/2/cancel'),
    ).toBe(false);

    fireEvent.click(
      within(question).getByRole('button', { name: 'Yes, cancel the booking' }),
    );

    expect((await screen.findByRole('status')).textContent).toBe(
      'Booking cancelled. The slot is free again.',
    );
    expect(
      fetchMock.mock.calls.filter(([url]) => url === '/api/bookings/me'),
    ).toHaveLength(2);
  });

  it('disables the buttons and gives the phone of the club less than 24 hours before', async () => {
    fakeApi({
      'GET /api/users/me': { status: 200, body: ada },
      'GET /api/bookings/me': {
        status: 200,
        body: {
          upcoming: [{ ...upcoming, canChange: false }],
          past: [],
          ...rules,
        },
      },
    });
    renderPage();

    expect(
      (await screen.findByRole('button', { name: 'Change the slot' })).disabled,
    ).toBe(true);
    expect(screen.getByRole('button', { name: 'Cancel' }).disabled).toBe(true);
    expect(
      screen.getByText(
        'Less than 24 hours before the start: call the club at 01 23 45 67 89.',
      ),
    ).toBeTruthy();
    // The equipment can still be changed until 2 hours before (PAD-29).
    expect(screen.getByRole('link', { name: 'Change equipment' })).toBeTruthy();
  });

  it('shows the last 10 past bookings, and all of them on demand', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      ...past,
      id: 100 + i,
      courtName: `Court ${i + 1}`,
    }));
    fakeApi({
      'GET /api/users/me': { status: 200, body: ada },
      'GET /api/bookings/me': {
        status: 200,
        body: { upcoming: [], past: many, ...rules },
      },
    });
    renderPage();

    const section = await screen.findByRole('region', {
      name: 'Past bookings',
    });
    // The heading row, then 10 bookings.
    expect(within(section).getAllByRole('row')).toHaveLength(11);
    fireEvent.click(
      within(section).getByRole('button', {
        name: 'Show all past bookings (12)',
      }),
    );
    expect(within(section).getAllByRole('row')).toHaveLength(13);
    expect(
      within(section).queryByRole('button', { name: /Show all/ }),
    ).toBeNull();
  });

  it('says there is nothing to pay for a cancelled booking', async () => {
    fakeApi({
      'GET /api/users/me': { status: 200, body: ada },
      'GET /api/bookings/me': {
        status: 200,
        body: {
          upcoming: [
            { ...upcoming, status: 'CANCELLED', paymentStatus: 'UNPAID' },
          ],
          past: [],
          ...rules,
        },
      },
    });
    renderPage();

    const section = await screen.findByRole('region', {
      name: 'Upcoming bookings',
    });
    const [, row] = within(section).getAllByRole('row');
    expect(row.textContent).toMatch(/Cancelled/);
    expect(row.textContent).toMatch(/Nothing to pay/);
    expect(row.textContent).not.toMatch(/To pay at the club/);
  });

  it('says when a list is empty', async () => {
    fakeApi({
      'GET /api/users/me': { status: 200, body: ada },
      'GET /api/bookings/me': {
        status: 200,
        body: { upcoming: [], past: [] },
      },
    });

    renderPage();

    expect(await screen.findByText('No upcoming booking.')).toBeTruthy();
    expect(screen.getByText('No past booking.')).toBeTruthy();
  });

  it('sends a visitor who is not logged in to the login page', async () => {
    fakeApi({ 'GET /api/users/me': { status: 401, body: {} } });

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy();
  });
});
