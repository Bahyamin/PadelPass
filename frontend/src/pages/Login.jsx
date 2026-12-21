import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext.jsx';
import { Alert, Button, Field } from '../components/ui';
import AuthPage, { AuthForm } from './auth/AuthPage.jsx';

// Login page (FR-03). Errors come from the API: a generic message for wrong
// credentials, and an explicit one when the email is locked or not verified.
export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  // Message passed by another page, e.g. after the email verification, and
  // the page to go back to after logging in (e.g. the chosen slot of /book).
  const { info, from } = useLocation().state ?? {};
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    try {
      const message = await login(email, password);
      if (message) setError(message);
      else navigate(from ?? '/');
    } catch {
      setError('Could not reach the server, try again later');
    }
  }

  return (
    <AuthPage
      title="Log in"
      links={
        <>
          <p>
            <Link to="/forgot-password">Forgot your password?</Link>
          </p>
          <p>
            No account yet? <Link to="/register">Create an account</Link>
          </p>
          <p>
            Did not receive the verification email?{' '}
            <Link to="/verify-email">Get a new link</Link>
          </p>
        </>
      }
    >
      {info && <Alert tone="success">{info}</Alert>}
      <AuthForm onSubmit={handleSubmit}>
        <Field
          label="Email"
          name="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />
        <Field
          label="Password"
          name="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
        {error && <Alert>{error}</Alert>}
        <Button type="submit">Log in</Button>
      </AuthForm>
    </AuthPage>
  );
}
