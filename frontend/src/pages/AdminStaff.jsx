import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../auth/AuthContext.jsx';

const ROLES = [
  { value: 'STAFF', label: 'Front desk' },
  { value: 'EQUIPMENT_MANAGER', label: 'Equipment manager' },
  { value: 'ADMIN', label: 'Administrator' },
];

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

const roleLabel = (role) => ROLES.find((r) => r.value === role)?.label;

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
// the list with name, email, role and status, a form to create an account,
// and per account a new role or a deactivation. The administrator's own
// account cannot be changed here. The API checks everything again.
export default function AdminStaff() {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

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

  async function change(account, body, success) {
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

  const name = (a) => `${a.firstName} ${a.lastName}`;

  return (
    <main>
      <h1>Staff accounts</h1>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}

      {accounts === null ? (
        <p>Loading…</p>
      ) : (
        <table>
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
            {accounts.map((account) => {
              const own = account.id === user.id;
              return (
                <tr key={account.id}>
                  <td>{name(account)}</td>
                  <td>{account.email}</td>
                  <td>
                    {own ? (
                      roleLabel(account.role)
                    ) : (
                      <select
                        aria-label={`Role of ${name(account)}`}
                        value={account.role}
                        onChange={(e) =>
                          change(
                            account,
                            { role: e.target.value },
                            (a) =>
                              `${name(a)} is now ${roleLabel(a.role).toLowerCase()}.`,
                          )
                        }
                      >
                        {ROLES.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td>{account.isActive ? 'Active' : 'Deactivated'}</td>
                  <td>
                    {own ? (
                      'Your account'
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          change(
                            account,
                            { isActive: !account.isActive },
                            (a) =>
                              `Account of ${name(a)} ` +
                              (a.isActive ? 'reactivated.' : 'deactivated.'),
                          )
                        }
                      >
                        {account.isActive
                          ? `Deactivate ${name(account)}`
                          : `Reactivate ${name(account)}`}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <section aria-label="New staff account">
        <h2>New staff account</h2>
        <form onSubmit={handleCreate} noValidate>
          {FIELDS.map((field) => (
            <p key={field.name}>
              <label>
                {field.label}{' '}
                <input
                  type={field.type ?? 'text'}
                  value={form[field.name]}
                  onChange={(e) =>
                    setForm({ ...form, [field.name]: e.target.value })
                  }
                  autoComplete="off"
                  required
                />
              </label>
            </p>
          ))}
          <p>
            <label>
              Role{' '}
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                {ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
          </p>
          <button type="submit">Create the account</button>
        </form>
      </section>

      <p>
        <Link to="/">Back to the home page</Link>
      </p>
    </main>
  );
}
