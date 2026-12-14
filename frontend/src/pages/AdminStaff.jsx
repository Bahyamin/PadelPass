import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import StaffRow, {
  STAFF_ROLES,
  fullName,
  roleLabel,
} from '../components/StaffRow.jsx';
import {
  Alert,
  Button,
  Field,
  Page,
  Question,
  Section,
  Table,
} from '../components/ui';
import s from './AdminStaff.module.css';

const FIELDS = [
  { name: 'firstName', label: 'First name' },
  { name: 'lastName', label: 'Last name' },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'phone', label: 'Phone', type: 'tel' },
  { name: 'password', label: 'First password', type: 'password' },
];
const EMPTY = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  password: '',
  role: 'STAFF',
};

// Sends a request to the API and returns [data, null] or [null, message].
async function callApi(url, method, body) {
  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    const data = await res.json();
    return res.ok ? [data, null] : [null, data.error.message];
  } catch {
    return [null, 'Could not reach the server, try again later'];
  }
}

// Staff accounts of the club (FR-06, BR-02, UC-16), for the administrator:
// (each row is a StaffRow, in src/components)
// the list with name, email, role and status, a form to create an account,
// and per account a new role or a deactivation. The administrator's own
// account cannot be changed here. The API checks everything again.
export default function AdminStaff() {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  // The account waiting for "Deactivate?".
  const [toDeactivate, setToDeactivate] = useState(null);

  useEffect(() => {
    callApi('/api/admin/staff', 'GET').then(([data, loadError]) => {
      setAccounts(data ?? []);
      if (loadError) setError(loadError);
    });
  }, []);

  async function handleCreate(event) {
    event.preventDefault();
    const [account, createError] = await callApi(
      '/api/admin/staff',
      'POST',
      form,
    );
    setError(createError ?? '');
    setMessage('');
    if (!account) return;
    setAccounts([...accounts, account]);
    setForm(EMPTY);
    setMessage(`Account of ${account.firstName} ${account.lastName} created.`);
  }

  const changeRole = (account, role) =>
    change(
      account,
      { role },
      (a) => `${fullName(a)} is now ${roleLabel(a.role).toLowerCase()}.`,
    );

  const toggleActive = (account) =>
    change(
      account,
      { isActive: !account.isActive },
      (a) =>
        `Account of ${fullName(a)} ` +
        (a.isActive ? 'reactivated.' : 'deactivated.'),
    );

  // A deactivation is asked first; a reactivation is done at once.
  function askToggle(account) {
    if (!account.isActive) return toggleActive(account);
    setError('');
    setMessage('');
    setToDeactivate(account);
  }

  async function change(account, body, success) {
    setToDeactivate(null);
    const [updated, changeError] = await callApi(
      `/api/admin/staff/${account.id}`,
      'PATCH',
      body,
    );
    setError(changeError ?? '');
    setMessage(updated ? success(updated) : '');
    if (updated) {
      setAccounts(accounts.map((a) => (a.id === updated.id ? updated : a)));
    }
  }

  return (
    <Page title="Staff accounts" className={s.page}>
      {error && <Alert>{error}</Alert>}
      {message && <Alert tone="success">{message}</Alert>}

      {accounts === null && <p className={s.note}>Loading…</p>}
      {/* The new account form waits with the list: shown first, it would
          drop below the accounts as they arrive on a phone. */}
      {accounts !== null && (
        <div className={s.layout}>
          {
            <div className={s.list}>
              <Table stacked>
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Email</th>
                    <th scope="col">Role</th>
                    <th scope="col">Status</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((account) => (
                    <StaffRow
                      key={account.id}
                      account={account}
                      isOwn={account.id === user.id}
                      onChangeRole={changeRole}
                      onToggleActive={askToggle}
                    />
                  ))}
                </tbody>
              </Table>
              {toDeactivate && (
                <Question
                  label="Deactivate an account"
                  confirm={`Deactivate ${fullName(toDeactivate)}`}
                  cancel="Keep the account"
                  onConfirm={() => toggleActive(toDeactivate)}
                  onCancel={() => setToDeactivate(null)}
                >
                  {`Deactivate the account of ${fullName(toDeactivate)}? ` +
                    'They are logged out and can no longer log in. You can ' +
                    'reactivate the account later.'}
                </Question>
              )}
            </div>
          }

          <Section title="New staff account" className={s.side}>
            <form onSubmit={handleCreate} noValidate className={s.form}>
              {FIELDS.map((field) => (
                <Field
                  key={field.name}
                  label={field.label}
                  type={field.type ?? 'text'}
                  value={form[field.name]}
                  onChange={(e) =>
                    setForm({ ...form, [field.name]: e.target.value })
                  }
                  autoComplete="off"
                  required
                />
              ))}
              <Field
                as="select"
                label="Role"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                {STAFF_ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </Field>
              <Button type="submit" className={s.submit}>
                Create the account
              </Button>
            </form>
          </Section>
        </div>
      )}
    </Page>
  );
}
