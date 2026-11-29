import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../App.jsx';
import { AuthProvider } from '../auth/AuthContext.jsx';
import { ada, fakeApi } from '../test/fakeApi.js';

const staff = { ...ada, firstName: 'Sam', role: 'STAFF' };
const PAY = '/api/staff/bookings/7/payment';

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
  feesTotal: '60.00',
  totalPrice: '128.00',
  player: ada,
  guest: null,
  rentals: [],
  payment: null,
};

const paid = {
  ...details,
  paymentStatus: 'PAID',
  payment: { amount: '128.00', paidAt: '2026-12-02T19:35', paidBy: 'Sam Test' },
};

const renderPage = (booking, routes = {}) => {
  const fetchMock = fakeApi({
    'GET /api/users/me': { status: 200, body: staff },
    'GET /api/bookings/7': { status: 200, body: booking },
    ...routes,
  });
  render(
    <MemoryRouter initialEntries={['/staff/bookings/7']}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
  return fetchMock;
};

const payButton = () => screen.queryByRole('button', { name: 'Mark as paid' });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Mark a booking as paid (booking details)', () => {
  it('shows the amount due, marks the booking as paid and shows who did it', async () => {
    const fetchMock = renderPage(details, {
      [`POST ${PAY}`]: { status: 200, body: paid },
    });

    expect((await screen.findByText(/^Amount due/)).textContent).toBe(
      'Amount due (court, equipment and damage fees): 128.00 EUR Mark as paid',
    );
    fireEvent.click(payButton());

    expect(
      await screen.findByText(
        'Paid 128.00 EUR on 2026-12-02 19:35, recorded by Sam Test',
      ),
    ).toBeTruthy();
    expect(screen.getByText('Payment: Paid')).toBeTruthy();
    expect(payButton()).toBe(null);
    expect(
      fetchMock.mock.calls.some(
        ([url, options]) => url === PAY && options?.method === 'POST',
      ),
    ).toBe(true);
  });

  it('has no button for a booking already paid or cancelled', async () => {
    renderPage(paid);
    expect(
      await screen.findByText(
        'Paid 128.00 EUR on 2026-12-02 19:35, recorded by Sam Test',
      ),
    ).toBeTruthy();
    expect(payButton()).toBe(null);
    cleanup();

    renderPage({ ...details, status: 'CANCELLED' });
    expect(await screen.findByText('Status: Cancelled')).toBeTruthy();
    expect(payButton()).toBe(null);
  });

  it('shows the message of the API when the payment is refused', async () => {
    renderPage(details, {
      [`POST ${PAY}`]: {
        status: 409,
        body: {
          error: {
            code: 'ALREADY_PAID',
            message: 'This booking is already paid',
          },
        },
      },
    });

    fireEvent.click(
      await screen.findByRole('button', { name: 'Mark as paid' }),
    );

    expect((await screen.findByRole('alert')).textContent).toBe(
      'This booking is already paid',
    );
  });
});
