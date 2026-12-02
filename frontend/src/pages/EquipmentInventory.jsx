import { useEffect, useState } from 'react';
import { Link } from 'react-router';

// The statuses the manager can choose. RENTED is set by the pick-up and
// changes at the return (FR-21).
const STATUSES = ['AVAILABLE', 'MAINTENANCE', 'DAMAGED', 'LOST'];
const STATUS_LABELS = {
  AVAILABLE: 'Available',
  RENTED: 'Rented',
  MAINTENANCE: 'Maintenance',
  DAMAGED: 'Damaged',
  LOST: 'Lost',
};
// Statuses that count in the stock for rental (SDD 6.2).
const IN_STOCK = ['AVAILABLE', 'RENTED'];

const FIELDS = [
  { name: 'name', label: 'Name' },
  { name: 'category', label: 'Category' },
  { name: 'rentalPrice', label: 'Rental price (EUR)', type: 'number' },
  { name: 'damageFee', label: 'Damage fee (EUR)', type: 'number' },
];
const EMPTY_TYPE = { name: '', category: '', rentalPrice: '', damageFee: '' };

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

// Form of an equipment type, to create one or to edit it. onSave(type)
// returns true when the API saved it.
function TypeForm({ name, initial, submitLabel, onSave }) {
  const [form, setForm] = useState(initial);

  async function handleSubmit(event) {
    event.preventDefault();
    const saved = await onSave({
      name: form.name,
      category: form.category,
      rentalPrice: Number(form.rentalPrice),
      damageFee: Number(form.damageFee),
    });
    if (saved && initial === EMPTY_TYPE) setForm(EMPTY_TYPE);
  }

  return (
    <form aria-label={name} onSubmit={handleSubmit}>
      {FIELDS.map((field) => (
        <label key={field.name}>
          {field.label}{' '}
          <input
            type={field.type ?? 'text'}
            step={field.type ? '0.01' : undefined}
            min={field.type ? '0' : undefined}
            value={form[field.name]}
            onChange={(e) => setForm({ ...form, [field.name]: e.target.value })}
            required
          />{' '}
        </label>
      ))}
      <button type="submit">{submitLabel}</button>
    </form>
  );
}

function AddItemForm({ type, onAdd }) {
  const [code, setCode] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    if (await onAdd(type.id, code)) setCode('');
  }

  return (
    <form aria-label={`Add an item to ${type.name}`} onSubmit={handleSubmit}>
      <label>
        Code{' '}
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          required
        />
      </label>{' '}
      <button type="submit">Add the item</button>
    </form>
  );
}

// Equipment inventory of the equipment manager (FR-26, UC-13): create and
// edit the types (name, category, rental price, damage fee), add items with
// a unique code and change their status. The API checks everything again.
export default function EquipmentInventory() {
  const [types, setTypes] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    callApi('/api/admin/equipment-types', 'GET').then(([data, loadError]) => {
      setTypes(data ?? []);
      if (loadError) setError(loadError);
    });
  }, []);

  // Shows the answer of the API; returns the data, or null on a refusal.
  function show([data, apiError], success) {
    setError(apiError ?? '');
    setMessage(data ? success(data) : '');
    return data;
  }

  const replaceType = (id, change) =>
    setTypes((list) => list.map((t) => (t.id === id ? change(t) : t)));

  async function createType(body) {
    const type = show(
      await callApi('/api/admin/equipment-types', 'POST', body),
      (t) => `Equipment type ${t.name} created.`,
    );
    if (type) setTypes((list) => [...list, type]);
    return Boolean(type);
  }

  const updateType = (id) => async (body) => {
    const type = show(
      await callApi(`/api/admin/equipment-types/${id}`, 'PATCH', body),
      (t) => `Equipment type ${t.name} saved.`,
    );
    if (type) replaceType(id, () => type);
    return Boolean(type);
  };

  async function addItem(typeId, code) {
    const item = show(
      await callApi('/api/admin/equipment-items', 'POST', { typeId, code }),
      (i) => `Item ${i.code} added.`,
    );
    if (item) {
      replaceType(typeId, (t) => ({
        ...t,
        items: [...t.items, item].sort((a, b) => a.code.localeCompare(b.code)),
      }));
    }
    return Boolean(item);
  }

  async function changeStatus(item, status) {
    const changed = show(
      await callApi(`/api/admin/equipment-items/${item.id}`, 'PATCH', {
        status,
      }),
      (i) => `${i.code} is now ${STATUS_LABELS[i.status].toLowerCase()}.`,
    );
    if (changed) {
      replaceType(item.typeId, (t) => ({
        ...t,
        items: t.items.map((i) => (i.id === item.id ? changed : i)),
      }));
    }
  }

  return (
    <main>
      <h1>Equipment inventory</h1>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}

      <section aria-label="New equipment type">
        <h2>New equipment type</h2>
        <TypeForm
          name="New equipment type"
          initial={EMPTY_TYPE}
          submitLabel="Create the type"
          onSave={createType}
        />
      </section>

      {types === null && <p>Loading…</p>}
      {types?.map((type) => {
        const inStock = type.items.filter((i) =>
          IN_STOCK.includes(i.status),
        ).length;
        return (
          <section key={type.id} aria-label={type.name}>
            <h2>{type.name}</h2>
            <p>
              {`${type.items.length} item(s), ${inStock} in stock for rental`}
            </p>
            <TypeForm
              name={`Edit ${type.name}`}
              initial={type}
              submitLabel="Save the type"
              onSave={updateType(type.id)}
            />
            <table>
              <thead>
                <tr>
                  <th scope="col">Code</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {type.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <Link to={`/admin/equipment/items/${item.id}/history`}>
                        {item.code}
                      </Link>
                    </td>
                    <td>
                      {item.status === 'RENTED' ? (
                        STATUS_LABELS.RENTED
                      ) : (
                        <select
                          aria-label={`Status of ${item.code}`}
                          value={item.status}
                          onChange={(e) => changeStatus(item, e.target.value)}
                        >
                          {STATUSES.map((status) => (
                            <option key={status} value={status}>
                              {STATUS_LABELS[status]}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <AddItemForm type={type} onAdd={addItem} />
          </section>
        );
      })}

      <p>
        <Link to="/">Back to the home page</Link>
      </p>
    </main>
  );
}
