import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import { Alert, Button, Field, Page, Section } from '../components/ui';
import s from './Profile.module.css';

// The fields the player can change (FR-05). The email is shown, not editable.
const FIELDS = [
  { name: 'firstName', label: 'First name', autoComplete: 'given-name' },
  { name: 'lastName', label: 'Last name', autoComplete: 'family-name' },
  { name: 'phone', label: 'Phone', autoComplete: 'tel', type: 'tel' },
];

const formOf = (user) => ({
  firstName: user.firstName ?? '',
  lastName: user.lastName ?? '',
  phone: user.phone ?? '',
});

// My profile page (FR-05), only reachable when logged in (RequireAuth in
// App.jsx). The API checks every value, with the same rules as the
// registration, and names the wrong field: its message is shown next to it.
export default function Profile() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState(() => formOf(user));
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState('');
  const [deleteError, setDeleteError] = useState('');

  // The user of the login has no phone: ask the API for the whole profile.
  useEffect(() => {
    fetch('/api/users/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((profile) => profile && setForm(formOf(profile)))
      .catch(() => {});
  }, []);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm({ ...form, [name]: value });
    setErrors({ ...errors, [name]: undefined });
    setMessage('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setErrors({});
    setMessage('');
    try {
      const res = await fetch('/api/users/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (res.ok) {
        setForm(formOf(data));
        setUser(data); // the home page greets the new first name
        setMessage('Profile saved');
      } else {
        const { field, message: error } = data.error;
        setErrors(field ? { [field]: error } : { form: error });
      }
    } catch {
      setErrors({ form: 'Could not reach the server, try again later' });
    }
  }

  // FR-05, NFR-10: after the confirmation, the API anonymises the account
  // and clears the login cookie; the app forgets the user.
  async function handleDelete(event) {
    event.preventDefault();
    setDeleteError('');
    try {
      const res = await fetch('/api/users/me', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      // Without a user, the page guard opens the login page.
      if (res.ok) setUser(null);
      else setDeleteError((await res.json()).error.message);
    } catch {
      setDeleteError('Could not reach the server, try again later');
    }
  }

  const field = ({ name, label, autoComplete, type = 'text' }) => (
    <Field
      key={name}
      label={label}
      name={name}
      type={type}
      value={form[name]}
      onChange={handleChange}
      autoComplete={autoComplete}
      error={errors[name]}
    />
  );
  const [firstName, lastName, phone] = FIELDS;

  return (
    <Page title="My profile" width="medium" className={s.layout}>
      <form onSubmit={handleSubmit} noValidate className={s.form}>
        <div className={s.pair}>
          {field(firstName)}
          {field(lastName)}
        </div>
        {field(phone)}
        <p className={s.email}>
          <span className={s.emailLabel}>Email</span>
          <span>{user.email}</span>
          <small className={s.note}>(the email cannot be changed)</small>
        </p>
        {errors.form && <Alert>{errors.form}</Alert>}
        {message && <Alert tone="success">{message}</Alert>}
        <Button type="submit" className={s.start}>
          Save my profile
        </Button>
      </form>

      <Section title="My data" className={s.data}>
        <p className={s.text}>
          <a href="/api/users/me/export" download className={s.export}>
            Export my data
          </a>{' '}
          (a JSON file with my profile and my bookings)
        </p>
        {user.role === 'PLAYER' &&
          (deleting ? (
            <form onSubmit={handleDelete} className={s.question}>
              <p>
                Delete my account? My name, email and phone will be erased and
                my upcoming bookings cancelled. This cannot be undone.
              </p>
              <Field
                label="Password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
              <div className={s.answers}>
                <Button type="submit">Yes, delete my account</Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setDeleting(false);
                    setPassword('');
                    setDeleteError('');
                  }}
                >
                  Keep my account
                </Button>
              </div>
              {deleteError && <Alert>{deleteError}</Alert>}
            </form>
          ) : (
            <Button
              variant="secondary"
              className={s.start}
              onClick={() => setDeleting(true)}
            >
              Delete my account
            </Button>
          ))}
      </Section>
    </Page>
  );
}
