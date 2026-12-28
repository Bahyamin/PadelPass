import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import clsx from 'clsx';
import PropTypes from 'prop-types';
import { Alert, Button, Field, Page, Section, Table } from '../components/ui';
import s from './EquipmentInventory.module.css';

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
function TypeForm({ name, initial, submitLabel, onSave, compact = false }) {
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
    <form
      aria-label={name}
      onSubmit={handleSubmit}
      className={clsx(s.typeForm, compact && s.compact)}
    >
      {FIELDS.map((field) => (
        <Field
          key={field.name}
          label={field.label}
          type={field.type ?? 'text'}
          step={field.type ? '0.01' : undefined}
          min={field.type ? '0' : undefined}
          value={form[field.name]}
          onChange={(e) => setForm({ ...form, [field.name]: e.target.value })}
          required
        />
      ))}
      <Button type="submit" variant={compact ? 'primary' : 'secondary'}>
        {submitLabel}
      </Button>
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
    <form
      aria-label={`Add an item to ${type.name}`}
      onSubmit={handleSubmit}
      className={s.addItem}
    >
      <Field
        label="Code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        required
      />
      <Button type="submit" variant="secondary">
        Add the item
      </Button>
    </form>
  );
}

// The status of an item on the shelf. A new status waits in the select
// until "Save": marking an item lost or damaged takes it out of the stock.
function ItemStatus({ item, onSave }) {
  const [status, setStatus] = useState(item.status);
  return (
    <div className={s.statusCell}>
      <select
        aria-label={`Status of ${item.code}`}
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        className={clsx(s.status, s[status])}
      >
        {STATUSES.map((value) => (
          <option key={value} value={value}>
            {STATUS_LABELS[value]}
          </option>
        ))}
      </select>
      {status !== item.status && (
        <Button
          variant="secondary"
          size="small"
          aria-label={`Save the status of ${item.code}`}
          onClick={() => onSave(item, status)}
        >
          Save
        </Button>
      )}
    </div>
  );
}

ItemStatus.propTypes = {
  item: PropTypes.shape({
    code: PropTypes.string.isRequired,
    status: PropTypes.string.isRequired,
  }).isRequired,
  onSave: PropTypes.func.isRequired,
};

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
    <Page title="Equipment inventory" className={s.page}>
      {error && <Alert>{error}</Alert>}
      {message && <Alert tone="success">{message}</Alert>}

      <Section title="New equipment type">
        <TypeForm
          name="New equipment type"
          initial={EMPTY_TYPE}
          submitLabel="Create the type"
          onSave={createType}
          compact
        />
      </Section>

      {types === null && <p className={s.note}>Loading…</p>}
      {types?.map((type) => {
        const inStock = type.items.filter((i) =>
          IN_STOCK.includes(i.status),
        ).length;
        return (
          <section key={type.id} aria-label={type.name} className={s.type}>
            <div className={s.typeHead}>
              <h2 className={s.typeName}>{type.name}</h2>
              <p className={s.count}>
                {`${type.items.length} item(s), ${inStock} in stock for rental`}
              </p>
            </div>
            <div className={s.typeBody}>
              <TypeForm
                name={`Edit ${type.name}`}
                initial={type}
                submitLabel="Save the type"
                onSave={updateType(type.id)}
              />
              <div className={s.items}>
                <Table>
                  <thead>
                    <tr>
                      <th scope="col" className={s.codeCol}>
                        Code
                      </th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {type.items.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <Link
                            to={`/admin/equipment/items/${item.id}/history`}
                            className={s.code}
                          >
                            {item.code}
                          </Link>
                        </td>
                        <td>
                          {item.status === 'RENTED' ? (
                            <span className={s.rented}>
                              {STATUS_LABELS.RENTED}
                            </span>
                          ) : (
                            <ItemStatus item={item} onSave={changeStatus} />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
                <AddItemForm type={type} onAdd={addItem} />
              </div>
            </div>
          </section>
        );
      })}
    </Page>
  );
}
