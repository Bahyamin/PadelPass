import { useState } from 'react';
import { Link } from 'react-router';
import { Alert, Button, Field } from '../components/ui';
import AuthPage, { AuthForm } from './auth/AuthPage.jsx';

// Forgotten password (FR-04): the user types their email and receives a
// reset link. The API always gives the same message, whether the email has
// an account or not, so the page never reveals which accounts exist.
export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage('');
    setError('');
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (res.ok) setMessage(data.message);
      else setError(data.error.message);
    } catch {
      setError('Could not reach the server, try again later');
    }
  }

  return (
    <AuthPage
      title="Forgot your password?"
      intro="Type the email of your account: we will send you a link to choose a new password."
      links={
        <p>
          <Link to="/login">Back to the login</Link>
        </p>
      }
    >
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
        {error && <Alert>{error}</Alert>}
        {message && <Alert tone="success">{message}</Alert>}
        <Button type="submit">Send the link</Button>
      </AuthForm>
    </AuthPage>
  );
}
