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

const admin = { ...ada, role: 'ADMIN' };
const STAFF_URL = '/api/admin/staff';

const sam = {
  id: 2,
  firstName: 'Sam',
  lastName: 'Desk',
  email: 'sam@padelbook.local',
  phone: '0611111111',
  role: 'STAFF',
  isActive: true,
};
const accounts = [
  { ...admin, phone: '0600000000', isActive: true },
  sam,
  {
    id: 3,
    firstName: 'Max',
    lastName: 'Stock',
    email: 'max@padelbook.local',
    phone: '0622222222',
    role: 'EQUIPMENT_MANAGER',
    isActive: false,
  },
];

const renderAt = (path, routes = {}) => {
  const fetchMock = fakeApi({
    'GET /api/health': { status: 200, body: { status: 'OK' } },
    'GET /api/users/me': { status: 200, body: admin },
    [`GET ${STAFF_URL}`]: { status: 200, body: accounts },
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

const sentBody = (fetchMock, method, url) =>
  JSON.parse(
    fetchMock.mock.calls.find(([u, o]) => u === url && o?.method === method)[1]
      .body,
  );

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Staff accounts page', () => {
  it('lists the staff accounts with name, email, role and status', async () => {
    renderAt('/admin/staff');

    const rows = (await screen.findAllByRole('row')).slice(1);
    const max = within(rows[2]);
    expect(max.getByText('Max Stock')).toBeTruthy();
    expect(max.getByText('max@padelbook.local')).toBeTruthy();
    expect(max.getByLabelText('Role of Max Stock').value).toBe(
      'EQUIPMENT_MANAGER',
    );
    expect(max.getByText('Deactivated')).toBeTruthy();
    // The administrator's own account cannot be changed here.
    expect(within(rows[0]).getByText('Your account')).toBeTruthy();
  });

  it('creates an account with a role', async () => {
    const fetchMock = renderAt('/admin/staff', {
      [`POST ${STAFF_URL}`]: {
        status: 201,
        body: { ...sam, id: 4, firstName: 'Lea', lastName: 'New' },
      },
    });

    const form = within(
      await screen.findByRole('region', { name: 'New staff account' }),
    );
    const type = (label, value) =>
      fireEvent.change(form.getByLabelText(label), { target: { value } });
    type('First name', 'Lea');
    type('Last name', 'New');
    type('Email', 'lea@padelbook.local');
    type('Phone', '0633333333');
    type('First password', 'Desk1234');
    type('Role', 'EQUIPMENT_MANAGER');
    fireEvent.click(form.getByRole('button', { name: 'Create the account' }));

    expect((await screen.findByRole('status')).textContent).toBe(
      'Account of Lea New created.',
    );
    expect(sentBody(fetchMock, 'POST', STAFF_URL)).toEqual({
      firstName: 'Lea',
      lastName: 'New',
      email: 'lea@padelbook.local',
      phone: '0633333333',
      password: 'Desk1234',
      role: 'EQUIPMENT_MANAGER',
    });
  });

  it('changes the role of an account and deactivates it', async () => {
    const fetchMock = renderAt('/admin/staff', {
      [`PATCH ${STAFF_URL}/2`]: {
        status: 200,
        body: { ...sam, role: 'ADMIN' },
      },
    });

    fireEvent.change(await screen.findByLabelText('Role of Sam Desk'), {
      target: { value: 'ADMIN' },
    });
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: 'Save the role of Sam Desk' }),
    );
    expect((await screen.findByRole('status')).textContent).toBe(
      'Sam Desk is now administrator.',
    );
    expect(sentBody(fetchMock, 'PATCH', `${STAFF_URL}/2`)).toEqual({
      role: 'ADMIN',
    });

    const second = fakeApi({
      [`PATCH ${STAFF_URL}/2`]: {
        status: 200,
        body: { ...sam, role: 'ADMIN', isActive: false },
      },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Deactivate Sam Desk' }),
    );
    expect(second).not.toHaveBeenCalledWith(
      `${STAFF_URL}/2`,
      expect.objectContaining({ method: 'PATCH' }),
    );
    const question = screen.getByRole('region', {
      name: 'Deactivate an account',
    });
    fireEvent.click(
      within(question).getByRole('button', { name: 'Deactivate Sam Desk' }),
    );
    expect(
      await screen.findByText('Account of Sam Desk deactivated.'),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Reactivate Sam Desk' }),
    ).toBeTruthy();
    expect(sentBody(second, 'PATCH', `${STAFF_URL}/2`)).toEqual({
      isActive: false,
    });
  });

  it('shows the message of the API when the email is taken', async () => {
    renderAt('/admin/staff', {
      [`POST ${STAFF_URL}`]: {
        status: 409,
        body: {
          error: {
            code: 'EMAIL_ALREADY_USED',
            message: 'An account already exists with this email',
          },
        },
      },
    });

    const form = within(
      await screen.findByRole('region', { name: 'New staff account' }),
    );
    fireEvent.click(form.getByRole('button', { name: 'Create the account' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'An account already exists with this email',
    );
  });

  it('is in the home menu of an administrator', async () => {
    renderAt('/');

    expect(
      (
        await screen.findByRole('link', { name: 'Staff accounts' })
      ).getAttribute('href'),
    ).toBe('/admin/staff');
  });
});
