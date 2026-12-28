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

const manager = { ...ada, firstName: 'Max', role: 'EQUIPMENT_MANAGER' };
const TYPES = '/api/admin/equipment-types';

const racket = {
  id: 1,
  name: 'Racket',
  category: 'RACKET',
  rentalPrice: '4.00',
  damageFee: '60.00',
  isActive: true,
  items: [
    { id: 1, typeId: 1, code: 'RKT-01', status: 'AVAILABLE' },
    { id: 2, typeId: 1, code: 'RKT-02', status: 'RENTED' },
    { id: 3, typeId: 1, code: 'RKT-03', status: 'MAINTENANCE' },
  ],
};

const renderApp = (path, user, routes = {}) => {
  const fetchMock = fakeApi({
    'GET /api/health': { status: 200, body: { status: 'OK' } },
    'GET /api/users/me': { status: 200, body: user },
    [`GET ${TYPES}`]: { status: 200, body: [racket] },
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

// The body sent with the first call to `url` with this method.
const sentBody = (fetchMock, method, url) =>
  JSON.parse(
    fetchMock.mock.calls.find(([u, o]) => u === url && o?.method === method)[1]
      .body,
  );

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Equipment inventory page', () => {
  it('lists the types with their items and creates a type', async () => {
    const fetchMock = renderApp('/admin/equipment', manager, {
      [`POST ${TYPES}`]: {
        status: 201,
        body: {
          id: 2,
          name: 'Shoes',
          category: 'SHOES',
          rentalPrice: '3.00',
          damageFee: '40.00',
          isActive: true,
          items: [],
        },
      },
    });

    const section = within(
      await screen.findByRole('region', { name: 'Racket' }),
    );
    expect(section.getByText('3 item(s), 2 in stock for rental')).toBeTruthy();
    expect(section.getByText('Rented')).toBeTruthy(); // RKT-02 cannot be changed
    expect(section.getByLabelText('Status of RKT-03').value).toBe(
      'MAINTENANCE',
    );

    const form = within(
      screen.getByRole('form', { name: 'New equipment type' }),
    );
    fireEvent.change(form.getByLabelText('Name'), {
      target: { value: 'Shoes' },
    });
    fireEvent.change(form.getByLabelText('Category'), {
      target: { value: 'SHOES' },
    });
    fireEvent.change(form.getByLabelText('Rental price (EUR)'), {
      target: { value: '3' },
    });
    fireEvent.change(form.getByLabelText('Damage fee (EUR)'), {
      target: { value: '40' },
    });
    fireEvent.click(form.getByRole('button', { name: 'Create the type' }));

    expect((await screen.findByRole('status')).textContent).toBe(
      'Equipment type Shoes created.',
    );
    expect(screen.getByRole('region', { name: 'Shoes' })).toBeTruthy();
    expect(sentBody(fetchMock, 'POST', TYPES)).toEqual({
      name: 'Shoes',
      category: 'SHOES',
      rentalPrice: 3,
      damageFee: 40,
    });
  });

  it('adds an item and changes the status of another one', async () => {
    const fetchMock = renderApp('/admin/equipment', manager, {
      'POST /api/admin/equipment-items': {
        status: 201,
        body: { id: 4, typeId: 1, code: 'RKT-04', status: 'AVAILABLE' },
      },
      'PATCH /api/admin/equipment-items/3': {
        status: 200,
        body: { id: 3, typeId: 1, code: 'RKT-03', status: 'AVAILABLE' },
      },
    });

    const section = within(
      await screen.findByRole('region', { name: 'Racket' }),
    );
    fireEvent.change(section.getByLabelText('Code'), {
      target: { value: 'rkt-04' },
    });
    fireEvent.click(section.getByRole('button', { name: 'Add the item' }));

    expect(await section.findByText('RKT-04')).toBeTruthy();
    expect(section.getByText('4 item(s), 3 in stock for rental')).toBeTruthy();
    expect(sentBody(fetchMock, 'POST', '/api/admin/equipment-items')).toEqual({
      typeId: 1,
      code: 'rkt-04',
    });

    fireEvent.change(section.getByLabelText('Status of RKT-03'), {
      target: { value: 'AVAILABLE' },
    });
    expect(section.getByText('4 item(s), 3 in stock for rental')).toBeTruthy();
    fireEvent.click(
      section.getByRole('button', { name: 'Save the status of RKT-03' }),
    );
    expect((await screen.findByRole('status')).textContent).toBe(
      'RKT-03 is now available.',
    );
    expect(section.getByText('4 item(s), 4 in stock for rental')).toBeTruthy();
  });

  it('shows the message of the API when a code is already taken', async () => {
    renderApp('/admin/equipment', manager, {
      'POST /api/admin/equipment-items': {
        status: 409,
        body: {
          error: {
            code: 'ITEM_CODE_TAKEN',
            message: 'An item already has the code RKT-01',
          },
        },
      },
    });

    const section = within(
      await screen.findByRole('region', { name: 'Racket' }),
    );
    fireEvent.change(section.getByLabelText('Code'), {
      target: { value: 'RKT-01' },
    });
    fireEvent.click(section.getByRole('button', { name: 'Add the item' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'An item already has the code RKT-01',
    );
  });

  it('is in the home menu of an equipment manager, not of the front desk', async () => {
    renderApp('/', manager);
    expect(
      (
        await screen.findByRole('link', { name: 'Equipment inventory' })
      ).getAttribute('href'),
    ).toBe('/admin/equipment');
    cleanup();

    renderApp('/', { ...manager, role: 'STAFF' });
    expect(
      await screen.findByRole('heading', { name: 'Daily planning' }),
    ).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Equipment inventory' })).toBe(
      null,
    );
  });
});
