import { useEffect, useState } from 'react';
import { Link } from 'react-router';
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
import s from './AdminCourts.module.css';

const TYPE_LABELS = { INDOOR: 'Indoor', OUTDOOR: 'Outdoor' };

const EMPTY_COURT = { name: '', type: 'INDOOR' };
const EMPTY_CLOSURE = { courtId: '', start: '', end: '', reason: '' };

// "2026-11-30T08:00" -> "2026-11-30 08:00"
const showTime = (local) => local.replace('T', ' ');

// Sends a request to the API and returns [data, null] or [null, error message].
async function callApi(url, method = 'GET', body) {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    return res.ok ? [data, null] : [null, data.error.message];
  } catch {
    return [null, 'Could not reach the server, try again later'];
  }
}

// What the administrator sees after closing a court: the cancelled bookings.
function ClosureResult({ closure, courtName }) {
  const cancelled = closure.cancelledBookings;
  return (
    <section aria-label="Closure saved" className={s.result}>
      <Alert tone="success">
        {courtName} closed from {showTime(closure.start)} to{' '}
        {showTime(closure.end)}.{' '}
        {cancelled.length === 0
          ? 'No booking was affected.'
          : `${cancelled.length} booking(s) cancelled, the players were notified by email.`}
      </Alert>
      {cancelled.length > 0 && (
        <ul className={s.cancelled}>
          {cancelled.map((b) => (
            <li key={b.id}>
              {b.date} {b.start}-{b.end}: {b.player}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// Courts and closures page (FR-24, UC-14), for administrators: add, edit,
// deactivate a court, and close one for a period. The API checks the role.
export default function AdminCourts() {
  // null while loading: the tables and forms appear once, in place.
  const [courts, setCourts] = useState(null);
  const [form, setForm] = useState(EMPTY_COURT);
  const [editingId, setEditingId] = useState(null);
  const [feedback, setFeedback] = useState({});
  const [closure, setClosure] = useState(EMPTY_CLOSURE);
  const [closureError, setClosureError] = useState('');
  const [closed, setClosed] = useState(null);
  // The court waiting for "Deactivate?", and whether "Close?" is asked.
  const [toDeactivate, setToDeactivate] = useState(null);
  const [askClose, setAskClose] = useState(false);
  const [closing, setClosing] = useState(false);

  async function reload() {
    const [data, error] = await callApi('/api/admin/courts');
    if (data) setCourts(data);
    if (error) setFeedback({ error });
  }

  useEffect(() => {
    callApi('/api/admin/courts').then(([data, error]) => {
      setCourts(data ?? []);
      if (error) setFeedback({ error });
    });
  }, []);

  function startEditing(court) {
    setEditingId(court.id);
    setForm({ name: court.name, type: court.type });
    setFeedback({});
  }

  function cancelEditing() {
    setEditingId(null);
    setForm(EMPTY_COURT);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const [, error] = editingId
      ? await callApi(`/api/admin/courts/${editingId}`, 'PATCH', form)
      : await callApi('/api/admin/courts', 'POST', form);
    if (error) return setFeedback({ error });
    setFeedback({ message: editingId ? 'Court updated' : 'Court added' });
    cancelEditing();
    await reload();
  }

  async function setActive(court, isActive) {
    setToDeactivate(null);
    const [, error] = await callApi(`/api/admin/courts/${court.id}`, 'PATCH', {
      isActive,
    });
    if (error) return setFeedback({ error });
    setFeedback({
      message: `${court.name} ${isActive ? 'reactivated' : 'deactivated'}`,
    });
    await reload();
  }

  // The form only asks the question; the closure is sent once it is answered.
  function handleClose(event) {
    event.preventDefault();
    setClosed(null);
    setClosureError('');
    setAskClose(true);
  }

  async function confirmClose() {
    setClosing(true);
    const [data, error] = await callApi(
      `/api/admin/courts/${closure.courtId}/closures`,
      'POST',
      { start: closure.start, end: closure.end, reason: closure.reason },
    );
    setClosing(false);
    setAskClose(false);
    setClosureError(error ?? '');
    if (!data) return;
    setClosed(data);
    setClosure(EMPTY_CLOSURE);
    await reload();
  }

  const closureField = (name) => ({
    value: closure[name],
    onChange: (e) => {
      setAskClose(false);
      setClosure({ ...closure, [name]: e.target.value });
    },
  });

  if (courts === null) {
    return (
      <Page title="Courts and closures" className={s.page}>
        <p className={s.text}>Loading…</p>
      </Page>
    );
  }

  const closureCourt = courts.find((c) => String(c.id) === closure.courtId);

  return (
    <Page title="Courts and closures" className={s.page}>
      <Link to="/book" className={s.link}>
        See the availability grid
      </Link>

      <div className={s.layout}>
        <Section title="Courts">
          <Table stacked>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Type</th>
                <th scope="col">Status</th>
                <th scope="col">Closures to come</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {courts.map((court) => (
                <tr
                  key={court.id}
                  className={court.isActive ? undefined : s.off}
                >
                  <td className={s.name}>{court.name}</td>
                  <td data-label="Type">{TYPE_LABELS[court.type]}</td>
                  <td
                    data-label="Status"
                    className={court.isActive ? s.active : s.inactive}
                  >
                    {court.isActive ? 'Active' : 'Inactive'}
                  </td>
                  <td data-label="Closures to come" className={s.closures}>
                    {court.closures.length === 0
                      ? 'None'
                      : court.closures.map((c) => (
                          <div key={c.id}>
                            {showTime(c.start)} to {showTime(c.end)}: {c.reason}
                          </div>
                        ))}
                  </td>
                  <td data-label="Actions">
                    <div className={s.actions}>
                      <Button
                        variant="secondary"
                        size="small"
                        aria-label={`Edit ${court.name}`}
                        onClick={() => startEditing(court)}
                      >
                        Edit
                      </Button>{' '}
                      <Button
                        variant={court.isActive ? 'quiet' : 'secondary'}
                        size="small"
                        aria-label={`${court.isActive ? 'Deactivate' : 'Reactivate'} ${court.name}`}
                        onClick={() =>
                          court.isActive
                            ? setToDeactivate(court)
                            : setActive(court, true)
                        }
                      >
                        {court.isActive ? 'Deactivate' : 'Reactivate'}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>

          {toDeactivate && (
            <Question
              label="Deactivate a court"
              confirm={`Deactivate ${toDeactivate.name}`}
              cancel="Keep it open"
              onConfirm={() => setActive(toDeactivate, false)}
              onCancel={() => setToDeactivate(null)}
            >
              {`Deactivate ${toDeactivate.name}? Players will no longer see it ` +
                'in the grid. You can reactivate it later.'}
            </Question>
          )}

          <form
            onSubmit={handleSubmit}
            aria-label="Court"
            className={s.courtForm}
          >
            <h3 className={s.formTitle}>
              {editingId ? 'Edit the court' : 'Add a court'}
            </h3>
            <Field
              label="Name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <Field
              as="select"
              label="Type"
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
            >
              <option value="INDOOR">Indoor</option>
              <option value="OUTDOOR">Outdoor</option>
            </Field>
            <div className={s.formActions}>
              <Button type="submit" variant="secondary">
                {editingId ? 'Save the court' : 'Add the court'}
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

        <Section title="Close a court" className={s.side}>
          <p className={s.text}>
            The confirmed bookings during the closure are cancelled and their
            players are notified by email.
          </p>
          <form onSubmit={handleClose} aria-label="Closure" className={s.form}>
            <Field
              as="select"
              label="Court"
              required
              {...closureField('courtId')}
            >
              <option value="">Choose a court</option>
              {courts.map((court) => (
                <option key={court.id} value={court.id}>
                  {court.name}
                </option>
              ))}
            </Field>
            <Field
              label="From"
              type="datetime-local"
              required
              {...closureField('start')}
            />
            <Field
              label="To"
              type="datetime-local"
              required
              {...closureField('end')}
            />
            <Field
              label="Reason"
              type="text"
              required
              {...closureField('reason')}
            />
            {closureError && <Alert>{closureError}</Alert>}
            {!askClose && (
              <Button type="submit" className={s.start}>
                Close the court
              </Button>
            )}
          </form>
          {askClose && (
            <Question
              label="Confirm the closure"
              confirm="Yes, close the court"
              cancel="Go back"
              onConfirm={confirmClose}
              onCancel={() => setAskClose(false)}
              busy={closing}
            >
              {`Close ${closureCourt?.name ?? 'this court'} from ` +
                `${showTime(closure.start)} to ${showTime(closure.end)}? ` +
                'Every confirmed booking in this period will be cancelled and ' +
                'its player emailed. This cannot be undone.'}
            </Question>
          )}
          {closed && (
            <ClosureResult
              closure={closed}
              courtName={
                courts.find((c) => c.id === closed.courtId)?.name ?? 'The court'
              }
            />
          )}
        </Section>
      </div>
    </Page>
  );
}
