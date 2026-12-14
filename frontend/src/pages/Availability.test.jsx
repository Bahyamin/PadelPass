import { useEffect } from 'react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import App from '../App.jsx';
import { AuthProvider } from '../auth/AuthContext.jsx';
import { ada, fakeApi } from '../test/fakeApi.js';
import Availability from './Availability.jsx';
import { nextDays, toDay } from './availability/grid.js';

const TODAY = toDay(new Date());

// Two courts, 17:30 to 19:00. Court 1: booked at 17:30, then free (18:00 to
// 19:00: 60 minutes from 18:00, 30 only from 18:30). Court 2: free from 17:30
// to 18:30 (60 minutes from 17:30, 30 only from 18:00), then closed.
const gridOf = (date) => ({
  date,
  openTime: '17:30',
  closeTime: '19:00',
  slots: ['17:30', '18:00', '18:30'],
  courts: [
    {
      id: 1,
      name: 'Court 1',
      type: 'INDOOR',
      slots: [
        { time: '17:30', status: 'BOOKED' },
        { time: '18:00', status: 'FREE' },
        { time: '18:30', status: 'FREE' },
      ],
    },
    {
      id: 2,
      name: 'Court 2',
      type: 'OUTDOOR',
      slots: [
        { time: '17:30', status: 'FREE' },
        { time: '18:00', status: 'FREE' },
        { time: '18:30', status: 'CLOSED' },
      ],
    },
  ],
});

// A longer grid where Court 1 is free from 18:00 to 19:30 (90 minutes).
const longGrid = (date) => {
  const grid = gridOf(date);
  grid.slots.push('19:00');
  grid.courts[0].slots.push({ time: '19:00', status: 'FREE' });
  grid.courts[1].slots.push({ time: '19:00', status: 'CLOSED' });
  return grid;
};

const GRID_URL = `GET /api/availability?date=${TODAY}`;
const quoteUrl = (duration) =>
  `GET /api/pricing/quote?courtId=1&date=${TODAY}&start=18%3A00&duration=${duration}`;
const equipmentUrl = (duration) =>
  `GET /api/equipment/availability?date=${TODAY}&start=18%3A00&duration=${duration}`;

const quote = (duration, price) => ({
  courtId: 1,
  courtName: 'Court 1',
  date: TODAY,
  start: '18:00',
  end: duration === 60 ? '19:00' : '19:30',
  duration,
  price,
});

const equipment = {
  equipment: [
    { id: 1, name: 'Racket', rentalPrice: '4.00', available: 3 },
    { id: 2, name: 'Balls', rentalPrice: '5.00', available: 2 },
  ],
};

// Where the page sent the browser, to check redirections.
const seen = {};
function Spy() {
  const location = useLocation();
  useEffect(() => {
    seen.location = location;
  });
  return null;
}

const renderPage = (routes, { user = ada, path = '/book' } = {}) => {
  // The same object: a test can change a route while the page is open.
  routes['GET /api/users/me'] = user
    ? { status: 200, body: user }
    : { status: 401, body: {} };
  const fetchMock = fakeApi(routes);
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route path="/book" element={<Availability />} />
          <Route path="*" element={<p>Other page</p>} />
        </Routes>
        <Spy />
      </AuthProvider>
    </MemoryRouter>,
  );
  return fetchMock;
};

const slot = (name) => screen.findByRole('button', { name });
const panel = () => screen.getByRole('complementary', { name: 'Your booking' });

// Waits until the total of the panel shows `amount`.
const priced = (amount) =>
  vi.waitFor(() =>
    expect(
      within(panel()).getByRole('region', { name: 'Price' }).textContent,
    ).toMatch(new RegExp(`Total, paid at the club${amount}`)),
  );

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Availability page: the grid', () => {
  it('sets the day as a table: times down, courts across, a status in every cell', async () => {
    renderPage({ [GRID_URL]: { status: 200, body: gridOf(TODAY) } });

    expect(
      await screen.findByRole('rowheader', { name: '18:00' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('columnheader', { name: 'Court 1 Indoor' }),
    ).toBeTruthy();
    const row = screen.getByRole('rowheader', { name: '17:30' }).closest('tr');
    const cells = within(row)
      .getAllByRole('cell')
      .map((cell) => cell.textContent);
    expect(cells).toEqual(['1 of 2 courts free', 'Booked', 'Free']);
    // 18:30 is free on Court 1, but only for 30 minutes before closing.
    expect(screen.getAllByText('30 min')).toHaveLength(2);
    expect(
      screen.queryByRole('button', { name: 'Court 1 at 18:30, free' }),
    ).toBe(null);
  });

  it('names the next free time in the headline', async () => {
    renderPage({ [GRID_URL]: { status: 200, body: gridOf(TODAY) } });

    const headline = await screen.findByRole('heading', {
      level: 2,
      name: /17:30/,
    });
    expect(headline.textContent).toMatch(/17:30 — 1 court free/);
  });

  it('offers today and the next 14 days, and loads the chosen day', async () => {
    const days = nextDays();
    const fetchMock = renderPage({
      [GRID_URL]: { status: 200, body: gridOf(TODAY) },
      [`GET /api/availability?date=${days[3]}`]: {
        status: 200,
        body: gridOf(days[3]),
      },
    });
    await screen.findByRole('table');

    const nav = screen.getByRole('navigation', { name: 'Choose a day' });
    const dayButtons = within(nav).getAllByRole('button');
    expect(dayButtons).toHaveLength(15);
    expect(dayButtons[0].textContent).toMatch(/^Today/);

    fireEvent.click(dayButtons[3]);

    await vi.waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url]) => url === `/api/availability?date=${days[3]}`,
        ),
      ).toBe(true),
    );
    expect(dayButtons[3].getAttribute('aria-pressed')).toBe('true');
    expect(seen.location.search).toBe(`?date=${days[3]}`);
  });

  it('shows the message sent by the API', async () => {
    renderPage({
      [GRID_URL]: {
        status: 400,
        body: {
          error: {
            code: 'OUTSIDE_BOOKING_WINDOW',
            message: 'date must be between 2026-11-16 and 2026-11-30',
          },
        },
      },
    });

    expect((await screen.findByRole('alert')).textContent).toBe(
      'date must be between 2026-11-16 and 2026-11-30',
    );
  });

  it('says when the club is closed that day', async () => {
    renderPage({
      [GRID_URL]: {
        status: 200,
        body: { date: TODAY, slots: [], courts: [] },
      },
    });

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Closed' }),
    ).toBeTruthy();
    expect(screen.queryByRole('table')).toBe(null);
  });

  it('moves between free slots with the arrow keys', async () => {
    renderPage({ [GRID_URL]: { status: 200, body: longGrid(TODAY) } });

    // Only one cell is reached with Tab: the first that can be booked.
    const first = await slot('Court 2 at 17:30, free');
    expect(first.getAttribute('tabindex')).toBe('0');
    const cell = screen.getByRole('button', { name: 'Court 1 at 18:00, free' });
    expect(cell.getAttribute('tabindex')).toBe('-1');

    cell.focus();
    fireEvent.keyDown(cell, { key: 'ArrowDown' });
    expect(document.activeElement.getAttribute('aria-label')).toBe(
      'Court 1 at 18:30, free',
    );
    fireEvent.keyDown(document.activeElement, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(cell);
    // Nothing bookable to the right: the focus stays.
    fireEvent.keyDown(cell, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(cell);
    expect(cell.getAttribute('tabindex')).toBe('0');
  });
});

describe('Availability page: booking from the panel', () => {
  it('asks a visitor to log in, and brings them back to the slot', async () => {
    renderPage(
      { [GRID_URL]: { status: 200, body: gridOf(TODAY) } },
      { user: null },
    );

    fireEvent.click(await slot('Court 1 at 18:00, free'));

    expect(seen.location.search).toBe(`?date=${TODAY}&courtId=1&start=18%3A00`);
    const login = within(panel()).getByRole('link', { name: 'Log in' });
    fireEvent.click(login);
    expect(seen.location.pathname).toBe('/login');
    expect(seen.location.state.from).toBe(
      `/book?date=${TODAY}&courtId=1&start=18%3A00`,
    );
  });

  it('shows the price, then books the court and marks it booked', async () => {
    const routes = {
      [GRID_URL]: { status: 200, body: longGrid(TODAY) },
      [quoteUrl(60)]: { status: 200, body: quote(60, '40.00') },
      [quoteUrl(90)]: { status: 200, body: quote(90, '60.00') },
      'POST /api/bookings': {
        status: 201,
        body: {
          ...quote(90, '60.00'),
          id: 7,
          equipment: [],
          totalPrice: '60.00',
        },
      },
    };
    const fetchMock = renderPage(routes);

    fireEvent.click(await slot('Court 1 at 18:00, free'));
    await priced('€40.00');

    fireEvent.click(within(panel()).getByLabelText('90 minutes'));
    await priced('€60.00');

    const taken = longGrid(TODAY);
    taken.courts[0].slots.forEach((s, i) => {
      if (i > 0) s.status = 'BOOKED';
    });
    routes[GRID_URL] = { status: 200, body: taken };
    fireEvent.click(
      within(panel()).getByRole('button', { name: 'Confirm the booking' }),
    );

    expect((await screen.findByRole('status')).textContent).toMatch(
      /Court 1, .* 18:00 to 19:30: 60\.00 EUR, to pay at the club/,
    );
    const [url, options] = fetchMock.mock.calls.find(
      ([u, o]) => u === '/api/bookings' && o?.method === 'POST',
    );
    expect(url).toBe('/api/bookings');
    expect(JSON.parse(options.body)).toEqual({
      courtId: 1,
      date: TODAY,
      start: '18:00',
      duration: 90,
    });
    // The grid is loaded again: the slot is now booked.
    await vi.waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Court 1 at 18:00, free' }),
      ).toBe(null),
    );
  });

  it('does not offer 90 minutes when the court is not free that long', async () => {
    renderPage({
      [GRID_URL]: { status: 200, body: gridOf(TODAY) },
      [quoteUrl(60)]: { status: 200, body: quote(60, '40.00') },
    });

    fireEvent.click(await slot('Court 1 at 18:00, free'));

    expect(within(panel()).getByLabelText('90 minutes').disabled).toBe(true);
    expect(
      within(panel()).getByText(
        'Court 1 is not free for 90 minutes from 18:00.',
      ),
    ).toBeTruthy();
  });

  it('adds rackets and balls: the total follows and they are sent with the booking', async () => {
    const fetchMock = renderPage({
      [GRID_URL]: { status: 200, body: gridOf(TODAY) },
      [quoteUrl(60)]: { status: 200, body: quote(60, '40.00') },
      [equipmentUrl(60)]: { status: 200, body: equipment },
      'POST /api/bookings': {
        status: 201,
        body: {
          ...quote(60, '40.00'),
          id: 8,
          equipment: [
            { typeId: 1, name: 'Racket', quantity: 2 },
            { typeId: 2, name: 'Balls', quantity: 1 },
          ],
          totalPrice: '53.00',
        },
      },
    });

    fireEvent.click(await slot('Court 1 at 18:00, free'));
    const racket = await within(panel()).findByLabelText('Racket quantity');
    expect(racket.getAttribute('max')).toBe('3');

    fireEvent.click(screen.getByRole('button', { name: 'One more Racket' }));
    fireEvent.click(screen.getByRole('button', { name: 'One more Racket' }));
    fireEvent.change(screen.getByLabelText('Balls quantity'), {
      target: { value: '1' },
    });
    // More than the stock is not possible.
    fireEvent.change(screen.getByLabelText('Balls quantity'), {
      target: { value: '9' },
    });
    expect(screen.getByLabelText('Balls quantity').value).toBe('2');
    fireEvent.click(screen.getByRole('button', { name: 'One Balls less' }));

    const bill = within(panel()).getByRole('region', { name: 'Price' });
    await vi.waitFor(() => expect(bill.textContent).toMatch(/€53\.00/));
    expect(bill.textContent).toMatch(/Equipment€13\.00/);

    fireEvent.click(
      within(panel()).getByRole('button', { name: 'Confirm the booking' }),
    );

    expect(
      await screen.findByText('Equipment: 2 × Racket, 1 × Balls'),
    ).toBeTruthy();
    const [, options] = fetchMock.mock.calls.find(
      ([u, o]) => u === '/api/bookings' && o?.method === 'POST',
    );
    expect(JSON.parse(options.body).equipment).toEqual([
      { typeId: 1, quantity: 2 },
      { typeId: 2, quantity: 1 },
    ]);
  });

  it('explains and refreshes the grid when the slot was booked in the meantime', async () => {
    const routes = {
      [GRID_URL]: { status: 200, body: gridOf(TODAY) },
      [quoteUrl(60)]: { status: 200, body: quote(60, '40.00') },
      'POST /api/bookings': {
        status: 409,
        body: {
          error: {
            code: 'SLOT_UNAVAILABLE',
            message: 'This court is already booked',
          },
        },
      },
    };
    const fetchMock = renderPage(routes);

    fireEvent.click(await slot('Court 1 at 18:00, free'));
    await priced('€40.00');
    const taken = gridOf(TODAY);
    taken.courts[0].slots[1].status = 'BOOKED';
    routes[GRID_URL] = { status: 200, body: taken };
    fireEvent.click(
      within(panel()).getByRole('button', { name: 'Confirm the booking' }),
    );

    // Refused booking, then the grid asked again: two round trips, which
    // can pass the default 1 s wait on a busy machine (coverage run).
    const slow = { timeout: 3000 };
    expect((await screen.findByRole('alert', {}, slow)).textContent).toBe(
      'This court is already booked',
    );
    expect(seen.location.search).toBe(`?date=${TODAY}`);
    await vi.waitFor(
      () =>
        expect(
          screen.queryByRole('button', { name: 'Court 1 at 18:00, free' }),
        ).toBe(null),
      slow,
    );
    const gridCalls = fetchMock.mock.calls.filter(
      ([url]) => url === `/api/availability?date=${TODAY}`,
    );
    expect(gridCalls).toHaveLength(2);
  });

  it('keeps the slot and asks the stock again when the equipment ran out', async () => {
    const fetchMock = renderPage({
      [GRID_URL]: { status: 200, body: gridOf(TODAY) },
      [quoteUrl(60)]: { status: 200, body: quote(60, '40.00') },
      [equipmentUrl(60)]: { status: 200, body: equipment },
      'POST /api/bookings': {
        status: 409,
        body: {
          error: {
            code: 'EQUIPMENT_UNAVAILABLE',
            message: 'Only 1 × Racket available for this slot, you asked for 3',
          },
        },
      },
    });

    fireEvent.click(await slot('Court 1 at 18:00, free'));
    await priced('€40.00');
    fireEvent.change(await screen.findByLabelText('Racket quantity'), {
      target: { value: '3' },
    });
    fireEvent.click(
      within(panel()).getByRole('button', { name: 'Confirm the booking' }),
    );

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Only 1 × Racket available for this slot, you asked for 3',
    );
    expect(within(panel()).getByText(/Court 1 · 18:00/)).toBeTruthy();
    await vi.waitFor(() =>
      expect(
        fetchMock.mock.calls.filter(([url]) =>
          url.startsWith('/api/equipment/availability'),
        ),
      ).toHaveLength(2),
    );
  });

  it('shows the message of the API when the slot cannot be priced', async () => {
    renderPage({
      [GRID_URL]: { status: 200, body: gridOf(TODAY) },
      [quoteUrl(60)]: {
        status: 400,
        body: {
          error: {
            code: 'MAX_ACTIVE_BOOKINGS',
            message: 'You already have 3 upcoming bookings',
          },
        },
      },
    });

    fireEvent.click(await slot('Court 1 at 18:00, free'));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'You already have 3 upcoming bookings',
    );
    expect(
      within(panel()).getByRole('button', { name: 'Confirm the booking' })
        .disabled,
    ).toBe(true);
  });

  it('lets the player leave the slot, by the panel or by clicking it again', async () => {
    renderPage({
      [GRID_URL]: { status: 200, body: gridOf(TODAY) },
      [quoteUrl(60)]: { status: 200, body: quote(60, '40.00') },
    });

    fireEvent.click(await slot('Court 1 at 18:00, free'));
    fireEvent.click(
      within(panel()).getByRole('button', { name: 'Choose another slot' }),
    );
    expect(seen.location.search).toBe(`?date=${TODAY}`);
    expect(within(panel()).getByRole('list', { name: 'Legend' })).toBeTruthy();

    const cell = screen.getByRole('button', { name: 'Court 1 at 18:00, free' });
    fireEvent.click(cell);
    expect(cell.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(cell);
    expect(seen.location.search).toBe(`?date=${TODAY}`);
  });
});

describe('Old booking form address', () => {
  it('opens /book with the slot of a /book/new link', async () => {
    fakeApi({
      'GET /api/users/me': { status: 200, body: ada },
      [GRID_URL]: { status: 200, body: gridOf(TODAY) },
      [quoteUrl(60)]: { status: 200, body: quote(60, '40.00') },
    });
    render(
      <MemoryRouter
        initialEntries={[`/book/new?date=${TODAY}&courtId=1&start=18:00`]}
      >
        <AuthProvider>
          <App />
          <Spy />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Court 1 · 18:00/)).toBeTruthy();
    expect(seen.location.pathname).toBe('/book');
  });
});
