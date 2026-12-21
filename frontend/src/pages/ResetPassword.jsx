import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Alert, Button, Field } from '../components/ui';
import AuthPage, { AuthForm } from './auth/AuthPage.jsx';

const TITLE = 'Choose a new password';

// Choose a new password (FR-04), opened from the link of the email
// (/reset-password?token=...). The API checks the link (single-use, 1 hour)
// and the password rules of the registration; its message about the
// password is shown next to the field. After the change, every open session
// is closed and the user logs in again with the new password.
export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});

  async function handleSubmit(event) {
    event.preventDefault();
    if (password !== confirm) {
      return setErrors({ confirm: 'The two passwords are different' });
    }
    setErrors({});
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (res.ok) {
        navigate('/login', { state: { info: data.message } });
        return;
      }
      const { field, message } = data.error;
      setErrors(
        field === 'password' ? { password: message } : { form: message },
      );
    } catch {
      setErrors({ form: 'Could not reach the server, try again later' });
    }
  }

  if (!token) {
    return (
      <AuthPage
        title={TITLE}
        links={
          <p>
            <Link to="/forgot-password">Ask for a new link</Link>
          </p>
        }
      >
        <Alert>This reset link is not valid</Alert>
      </AuthPage>
    );
  }

  const field = (name, label, value, setValue) => (
    <Field
      label={label}
      name={name}
      type="password"
      value={value}
      onChange={(e) => {
        setValue(e.target.value);
        setErrors({});
      }}
      autoComplete="new-password"
      error={errors[name]}
    />
  );

  return (
    <AuthPage
      title={TITLE}
      intro="At least 8 characters, with a letter and a digit."
    >
      <AuthForm onSubmit={handleSubmit} noValidate>
        {field('password', 'New password', password, setPassword)}
        {field('confirm', 'Confirm the new password', confirm, setConfirm)}
        {errors.form && (
          <Alert>
            {errors.form} <Link to="/forgot-password">Ask for a new link</Link>
          </Alert>
        )}
        <Button type="submit">Change my password</Button>
      </AuthForm>
    </AuthPage>
  );
}
