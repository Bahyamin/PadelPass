import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../App.jsx';
import { AuthProvider } from '../auth/AuthContext.jsx';
import { fakeApi } from '../test/fakeApi.js';

const SAME_ANSWER =
  'If an account exists with this email, a link to reset the password has been sent. It is valid for 1 hour.';

const renderApp = (path, routes = {}) => {
  const fetchMock = fakeApi({
    'GET /api/users/me': { status: 401, body: {} },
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

const bodyOf = (fetchMock, url) =>
  JSON.parse(fetchMock.mock.calls.find(([u]) => u === url)[1].body);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('forgotten password (FR-04)', () => {
  it('is linked from the login page and shows the answer of the API', async () => {
    const fetchMock = renderApp('/login', {
      'POST /api/auth/forgot-password': {
        status: 202,
        body: { message: SAME_ANSWER },
      },
    });

    fireEvent.click(
      await screen.findByRole('link', { name: 'Forgot your password?' }),
    );
    fireEvent.change(await screen.findByLabelText('Email'), {
      target: { value: 'ada@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send the link' }));

    expect((await screen.findByRole('status')).textContent).toBe(SAME_ANSWER);
    expect(bodyOf(fetchMock, '/api/auth/forgot-password')).toEqual({
      email: 'ada@example.com',
    });
  });

  it('sets the new password with the token of the link, then goes to the login', async () => {
    const fetchMock = renderApp('/reset-password?token=abc123', {
      'POST /api/auth/reset-password': {
        status: 200,
        body: { message: 'Your password has been changed, you can log in' },
      },
    });

    fireEvent.change(await screen.findByLabelText('New password'), {
      target: { value: 'newPadel99' },
    });
    fireEvent.change(screen.getByLabelText('Confirm the new password'), {
      target: { value: 'newPadel99' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Change my password' }));

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe(
      'Your password has been changed, you can log in',
    );
    expect(bodyOf(fetchMock, '/api/auth/reset-password')).toEqual({
      token: 'abc123',
      password: 'newPadel99',
    });
  });

  it('shows the password rule next to the field, and a different confirmation', async () => {
    renderApp('/reset-password?token=abc123', {
      'POST /api/auth/reset-password': {
        status: 400,
        body: {
          error: {
            code: 'VALIDATION_ERROR',
            field: 'password',
            message:
              'Password must be at least 8 characters with a letter and a digit',
          },
        },
      },
    });

    const password = await screen.findByLabelText('New password');
    fireEvent.change(password, { target: { value: 'short' } });
    fireEvent.change(screen.getByLabelText('Confirm the new password'), {
      target: { value: 'other' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Change my password' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'The two passwords are different',
    );

    fireEvent.change(screen.getByLabelText('Confirm the new password'), {
      target: { value: 'short' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Change my password' }));
    const error = await screen.findByText(
      'Password must be at least 8 characters with a letter and a digit',
    );
    expect(password.getAttribute('aria-describedby')).toBe(error.id);
  });

  it('offers a new link when the link has expired', async () => {
    renderApp('/reset-password?token=old', {
      'POST /api/auth/reset-password': {
        status: 400,
        body: {
          error: {
            code: 'TOKEN_EXPIRED',
            message: 'This reset link has expired, ask for a new one',
          },
        },
      },
    });

    fireEvent.change(await screen.findByLabelText('New password'), {
      target: { value: 'newPadel99' },
    });
    fireEvent.change(screen.getByLabelText('Confirm the new password'), {
      target: { value: 'newPadel99' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Change my password' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'This reset link has expired, ask for a new one Ask for a new link',
    );
  });
});
