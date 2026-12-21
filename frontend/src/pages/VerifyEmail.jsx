import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Alert, Button, Field } from '../components/ui';
import AuthPage, { AuthForm } from './auth/AuthPage.jsx';
import s from './auth/AuthPage.module.css';

const TITLE = 'Email verification';

// Page opened from the link of the verification email (FR-02):
// /verify-email?token=... activates the account and goes to the login page.
// If the link is invalid or expired, or without a token, the player can ask
// for a new link.
export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(Boolean(token));
  const sent = useRef(false);

  useEffect(() => {
    // StrictMode runs effects twice in development: send the token only once.
    if (!token || sent.current) return;
    sent.current = true;
    fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (res.ok) {
          navigate('/login', { replace: true, state: { info: data.message } });
        } else {
          setError(data.error.message);
          setChecking(false);
        }
      })
      .catch(() => {
        setError('Could not reach the server, try again later');
        setChecking(false);
      });
  }, [token, navigate]);

  if (checking) {
    return (
      <AuthPage title={TITLE}>
        <p className={s.waiting}>Checking your link…</p>
      </AuthPage>
    );
  }

  return (
    <AuthPage
      title={TITLE}
      links={
        <p>
          <Link to="/login">Back to the login</Link>
        </p>
      }
    >
      {error && <Alert>{error}</Alert>}
      <ResendForm />
    </AuthPage>
  );
}

function ResendForm() {
  const [email, setEmail] = useState('');
  // The answer of the API: { tone, text }, a success or an error.
  const [answer, setAnswer] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      setAnswer(
        res.ok
          ? { tone: 'success', text: data.message }
          : { tone: 'error', text: data.error.message },
      );
    } catch {
      setAnswer({
        tone: 'error',
        text: 'Could not reach the server, try again later',
      });
    }
  }

  return (
    <AuthForm onSubmit={handleSubmit}>
      <h2 className={s.sectionTitle}>Get a new verification link</h2>
      <Field
        label="Email"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        autoComplete="email"
        required
      />
      <Button type="submit">Send a new link</Button>
      {answer && <Alert tone={answer.tone}>{answer.text}</Alert>}
    </AuthForm>
  );
}
