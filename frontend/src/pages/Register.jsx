import { useState } from 'react';
import { Link } from 'react-router';
import { Alert, Button, Checkbox, Field } from '../components/ui';
import AuthPage, { AuthForm } from './auth/AuthPage.jsx';
import s from './auth/AuthPage.module.css';

const TITLE = 'Create an account';

const EMPTY_FORM = {
  firstName: '',
  lastName: '',
  email: '',
  password: '',
  phone: '',
  acceptedTerms: false,
};

// Registration page (FR-01). The API checks every rule and sends back a
// readable message, so the rules live in one place: the backend.
export default function Register() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(false);

  function handleChange(event) {
    const { name, type, checked, value } = event.target;
    setForm({ ...form, [name]: type === 'checkbox' ? checked : value });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        setCreated(true);
      } else {
        const data = await res.json();
        setError(data.error.message);
      }
    } catch {
      setError('Could not reach the server, try again later');
    }
  }

  if (created) {
    return (
      <AuthPage title={TITLE}>
        <Alert tone="success">
          Account created, check your email to verify it
        </Alert>
        <Button to="/login" className={s.start}>
          Go to the login page
        </Button>
      </AuthPage>
    );
  }

  // A text field of the form, filled from and written to `form`.
  const text = (name, label, props) => (
    <Field
      label={label}
      name={name}
      value={form[name]}
      onChange={handleChange}
      required
      {...props}
    />
  );

  return (
    <AuthPage
      title={TITLE}
      wide
      links={
        <p>
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      }
    >
      <AuthForm onSubmit={handleSubmit}>
        <div className={s.pair}>
          {text('firstName', 'First name', { autoComplete: 'given-name' })}
          {text('lastName', 'Last name', { autoComplete: 'family-name' })}
        </div>
        {text('email', 'Email', { type: 'email', autoComplete: 'email' })}
        {text('password', 'Password', {
          type: 'password',
          autoComplete: 'new-password',
          hint: 'At least 8 characters, with a letter and a digit',
        })}
        {text('phone', 'Phone', { type: 'tel', autoComplete: 'tel' })}
        <Checkbox
          label="I accept the terms and the privacy policy"
          name="acceptedTerms"
          checked={form.acceptedTerms}
          onChange={handleChange}
          required
        />
        {error && <Alert>{error}</Alert>}
        <Button type="submit">Create my account</Button>
      </AuthForm>
    </AuthPage>
  );
}
