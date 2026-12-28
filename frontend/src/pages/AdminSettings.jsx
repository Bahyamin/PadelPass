import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import Feedback from '../components/Feedback.jsx';
import {
  Alert,
  Button,
  Field,
  Page,
  Question,
  Section,
  Table,
} from '../components/ui';
import s from './AdminSettings.module.css';

const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
// Days shown from Monday to Sunday.
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

const SETTING_LABELS = {
  maxActiveBookings: 'Maximum active bookings per player',
  bookingWindowDays: 'Booking window (days ahead)',
  cancellationDeadlineHours: 'Cancellation deadline (hours before the start)',
  equipmentChangeDeadlineHours:
    'Equipment change deadline (hours before the start)',
};

const EMPTY_RULE = {
  dayOfWeek: '1',
  startTime: '',
  endTime: '',
  pricePerHour: '',
  label: '',
};

// Sends a request to the API and returns [data, null] or [null, error message].
async function callApi(url, method = 'GET', body) {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 204) return [null, null];
    const data = await res.json();
    return res.ok ? [data, null] : [null, data.error.message];
  } catch {
    return [null, 'Could not reach the server, try again later'];
  }
}

// Each part gets its first data from the page (`initial`, as [data, error]
// from callApi), so the page appears once, in its final layout.
const firstFeedback = ([, error]) => (error ? { error } : {});

function OpeningHours({ initial }) {
  const [days, setDays] = useState(initial[0]);
  const [feedback, setFeedback] = useState(firstFeedback(initial));

  const update = (dayOfWeek, field, value) =>
    setDays(
      days.map((d) =>
        d.dayOfWeek === dayOfWeek ? { ...d, [field]: value } : d,
      ),
    );

  async function handleSubmit(event) {
    event.preventDefault();
    const [data, error] = await callApi(
      '/api/admin/opening-hours',
      'PUT',
      days,
    );
    if (data) setDays(data);
    setFeedback(error ? { error } : { message: 'Opening hours saved' });
  }

  return (
    <Section title="Opening hours">
      {days && (
        <form onSubmit={handleSubmit} className={s.form}>
          <Table>
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col">Closed</th>
                <th scope="col">Opens</th>
                <th scope="col">Closes</th>
              </tr>
            </thead>
            <tbody>
              {WEEK_ORDER.map((dayOfWeek) => {
                const day = days.find((d) => d.dayOfWeek === dayOfWeek);
                const name = DAY_NAMES[dayOfWeek];
                return (
                  <tr
                    key={dayOfWeek}
                    className={day.closed ? s.closed : undefined}
                  >
                    <th scope="row">{name}</th>
                    <td>
                      <input
                        type="checkbox"
                        className={s.check}
                        aria-label={`${name} closed`}
                        checked={day.closed}
                        onChange={(e) =>
                          update(dayOfWeek, 'closed', e.target.checked)
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="time"
                        step="1800"
                        className={s.time}
                        aria-label={`${name} opens`}
                        value={day.openTime ?? ''}
                        disabled={day.closed}
                        onChange={(e) =>
                          update(dayOfWeek, 'openTime', e.target.value)
                        }
                        required={!day.closed}
                      />
                    </td>
                    <td>
                      <input
                        type="time"
                        step="1800"
                        className={s.time}
                        aria-label={`${name} closes`}
                        value={day.closeTime ?? ''}
                        disabled={day.closed}
                        onChange={(e) =>
                          update(dayOfWeek, 'closeTime', e.target.value)
                        }
                        required={!day.closed}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          <Feedback {...feedback} />
          <Button type="submit" variant="secondary" className={s.start}>
            Save the opening hours
          </Button>
        </form>
      )}
      {!days && <Feedback {...feedback} />}
    </Section>
  );
}

// "Monday 08:00-17:00", to name a rule in a button or a question.
const ruleName = (rule) =>
  `${DAY_NAMES[rule.dayOfWeek]} ${rule.startTime}-${rule.endTime}`;

function PricingRules({ initial }) {
  const [rules, setRules] = useState(initial[0] ?? []);
  const [form, setForm] = useState(EMPTY_RULE);
  const [editingId, setEditingId] = useState(null);
  const [feedback, setFeedback] = useState(firstFeedback(initial));
  const [toDelete, setToDelete] = useState(null);

  async function reload() {
    const [data, error] = await callApi('/api/admin/pricing-rules');
    if (data) setRules(data);
    if (error) setFeedback({ error });
  }

  const field = (name) => ({
    value: form[name],
    onChange: (e) => setForm({ ...form, [name]: e.target.value }),
  });

  function startEditing(rule) {
    setEditingId(rule.id);
    setForm({ ...rule, dayOfWeek: String(rule.dayOfWeek) });
    setFeedback({});
  }

  function cancelEditing() {
    setEditingId(null);
    setForm(EMPTY_RULE);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const body = {
      dayOfWeek: Number(form.dayOfWeek),
      startTime: form.startTime,
      endTime: form.endTime,
      pricePerHour: Number(form.pricePerHour),
      label: form.label,
    };
    const [, error] = editingId
      ? await callApi(`/api/admin/pricing-rules/${editingId}`, 'PATCH', body)
      : await callApi('/api/admin/pricing-rules', 'POST', body);
    if (error) return setFeedback({ error });
    setFeedback({ message: editingId ? 'Rule updated' : 'Rule added' });
    cancelEditing();
    await reload();
  }

  async function handleDelete(rule) {
    setToDelete(null);
    const [, error] = await callApi(
      `/api/admin/pricing-rules/${rule.id}`,
      'DELETE',
    );
    setFeedback(error ? { error } : { message: 'Rule deleted' });
    if (!error) await reload();
  }

  return (
    <Section title="Pricing rules">
      <Table>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">From</th>
            <th scope="col">To</th>
            <th scope="col" data-align="end">
              Price per hour
            </th>
            <th scope="col">Label</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rules.map((rule) => (
            <tr key={rule.id}>
              <td className={s.day}>{DAY_NAMES[rule.dayOfWeek]}</td>
              <td>{rule.startTime}</td>
              <td>{rule.endTime}</td>
              <td data-align="end" className={s.price}>
                {rule.pricePerHour} EUR
              </td>
              <td>{rule.label}</td>
              <td>
                <div className={s.actions}>
                  <Button
                    variant="secondary"
                    size="small"
                    aria-label={`Edit the rule ${ruleName(rule)}`}
                    onClick={() => startEditing(rule)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="quiet"
                    aria-label={`Delete the rule ${ruleName(rule)}`}
                    onClick={() => {
                      setFeedback({});
                      setToDelete(rule);
                    }}
                  >
                    Delete
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>

      {toDelete && (
        <Question
          label="Delete a pricing rule"
          confirm="Yes, delete the rule"
          cancel="Keep the rule"
          onConfirm={() => handleDelete(toDelete)}
          onCancel={() => setToDelete(null)}
        >
          {`Delete the rule ${ruleName(toDelete)} ` +
            `(${toDelete.pricePerHour} EUR per hour)? Bookings already made ` +
            'keep their price.'}
        </Question>
      )}

      <form
        onSubmit={handleSubmit}
        aria-label="Pricing rule"
        className={s.ruleForm}
      >
        <h3 className={s.formTitle}>
          {editingId ? 'Edit the rule' : 'Add a rule'}
        </h3>
        <Field as="select" label="Day" {...field('dayOfWeek')}>
          {WEEK_ORDER.map((d) => (
            <option key={d} value={d}>
              {DAY_NAMES[d]}
            </option>
          ))}
        </Field>
        <Field
          label="From"
          type="time"
          step="1800"
          required
          {...field('startTime')}
        />
        <Field
          label="To"
          type="time"
          step="1800"
          required
          {...field('endTime')}
        />
        <Field
          label="Price per hour (EUR)"
          type="number"
          min="0"
          step="0.01"
          required
          {...field('pricePerHour')}
        />
        <Field label="Label" type="text" required {...field('label')} />
        <div className={s.formActions}>
          <Button type="submit" variant="secondary">
            {editingId ? 'Save the rule' : 'Add the rule'}
          </Button>
          {editingId && (
            <Button variant="quiet" onClick={cancelEditing}>
              Cancel
            </Button>
          )}
        </div>
      </form>
      <Feedback {...feedback} />
    </Section>
  );
}

function BookingSettings({ initial }) {
  const [settings, setSettings] = useState(initial[0]);
  const [feedback, setFeedback] = useState(firstFeedback(initial));

  async function handleSubmit(event) {
    event.preventDefault();
    const body = Object.fromEntries(
      Object.entries(settings).map(([name, value]) => [name, Number(value)]),
    );
    const [data, error] = await callApi('/api/admin/settings', 'PUT', body);
    if (data) setSettings(data);
    setFeedback(error ? { error } : { message: 'Booking parameters saved' });
  }

  return (
    <Section title="Booking parameters">
      {settings && (
        <form onSubmit={handleSubmit} className={s.form}>
          {Object.entries(SETTING_LABELS).map(([name, label]) => (
            <Field
              key={name}
              label={label}
              type="number"
              min="0"
              step="1"
              required
              value={settings[name]}
              onChange={(e) =>
                setSettings({ ...settings, [name]: e.target.value })
              }
              className={s.number}
            />
          ))}
          <Feedback {...feedback} />
          <Button type="submit" variant="secondary" className={s.start}>
            Save the parameters
          </Button>
        </form>
      )}
      {!settings && <Feedback {...feedback} />}
    </Section>
  );
}

// Club settings page (FR-25, UC-15), for administrators: opening hours,
// pricing rules and booking parameters. The API checks the role again.
export default function AdminSettings() {
  const { user } = useAuth();
  const isAdmin = user.role === 'ADMIN';
  // The three parts load together: shown one by one, each would push the
  // parts under it down as it arrives.
  const [loaded, setLoaded] = useState(null);

  useEffect(() => {
    if (!isAdmin) return;
    Promise.all([
      callApi('/api/admin/opening-hours'),
      callApi('/api/admin/pricing-rules'),
      callApi('/api/admin/settings'),
    ]).then(([hours, rules, settings]) =>
      setLoaded({ hours, rules, settings }),
    );
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <Page title="Club settings">
        <Alert>This page is for administrators only.</Alert>
      </Page>
    );
  }

  return (
    <Page title="Club settings" className={s.page}>
      <p className={s.intro}>
        Existing bookings keep the price they were booked at.
      </p>
      {!loaded && <p className={s.note}>Loading…</p>}
      {loaded && (
        <>
          <div className={s.top}>
            <OpeningHours initial={loaded.hours} />
            <BookingSettings initial={loaded.settings} />
          </div>
          <PricingRules initial={loaded.rules} />
        </>
      )}
    </Page>
  );
}
