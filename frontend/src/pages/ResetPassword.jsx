import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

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
      <main>
        <h1>Choose a new password</h1>
        <p role="alert">This reset link is not valid</p>
        <p>
          <Link to="/forgot-password">Ask for a new link</Link>
        </p>
      </main>
    );
  }

  const field = (name, label, value, setValue) => (
    <p>
      <label>
        {label}{' '}
        <input
          name={name}
          type="password"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setErrors({});
          }}
          autoComplete="new-password"
          aria-invalid={errors[name] ? true : undefined}
          aria-describedby={errors[name] ? `${name}-error` : undefined}
        />
      </label>{' '}
      {errors[name] && (
        <span id={`${name}-error`} role="alert">
          {errors[name]}
        </span>
      )}
    </p>
  );

  return (
    <main>
      <h1>Choose a new password</h1>
      <p>At least 8 characters, with a letter and a digit.</p>
      <form onSubmit={handleSubmit} noValidate>
        {field('password', 'New password', password, setPassword)}
        {field('confirm', 'Confirm the new password', confirm, setConfirm)}
        {errors.form && (
          <p role="alert">
            {errors.form} <Link to="/forgot-password">Ask for a new link</Link>
          </p>
        )}
        <button type="submit">Change my password</button>
      </form>
    </main>
  );
}
