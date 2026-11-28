import { useState } from 'react';
import { Link } from 'react-router';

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
    <main>
      <h1>Forgot your password?</h1>
      <p>
        Type the email of your account: we will send you a link to choose a new
        password.
      </p>
      <form onSubmit={handleSubmit}>
        <p>
          <label>
            Email{' '}
            <input
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </label>
        </p>
        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
        <button type="submit">Send the link</button>
      </form>
      <p>
        <Link to="/login">Back to the login</Link>
      </p>
    </main>
  );
}
