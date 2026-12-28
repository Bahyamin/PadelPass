import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useAuth } from '../auth/AuthContext.jsx';
import { STAFF, hasRole } from '../auth/roles.js';
import {
  Alert,
  Button,
  Field,
  Page,
  Section,
  Segmented,
} from '../components/ui';
import s from './ChangeBooking.module.css';

const TITLE = 'Change or cancel a booking';

const DURATIONS = [60, 90];

const dayLabel = (day) =>
  new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

const slotLabel = (b) =>
  `${b.courtName}, ${dayLabel(b.date)}, ${b.start} to ${b.end}`;

// Sends a request to the API and returns [data, null] or [null, message].
async function callApi(url, options) {
  try {
    const res = await fetch(url, options);
    const data = await res.json();
    return res.ok ? [data, null] : [null, data.error.message];
  } catch {
    return [null, 'Could not reach the server, try again later'];
  }
}

// Change the slot of a booking or cancel it (FR-15, UC-06), after a
// confirmation. Opened from "My bookings" by the player, up to 24 hours
// before the start, or from the booking details by staff, at any time.
// The API checks the deadline and the rules of a booking again (RULE-01 to
// RULE-06) and gives its own message when the change is refused.
export default function ChangeBooking() {
  const { id } = useParams();
  const { user } = useAuth();
  const [booking, setBooking] = useState(null);
  const [date, setDate] = useState('');
  const [courtId, setCourtId] = useState('');
  const [start, setStart] = useState('');
  const [duration, setDuration] = useState(60);
  const [grid, setGrid] = useState(null);
  const [confirm, setConfirm] = useState(null); // 'move' or 'cancel'
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    callApi(`/api/bookings/${id}`).then(([data, loadError]) => {
      if (loadError) return setError(loadError);
      setBooking(data);
      setDate(data.date);
      setCourtId(String(data.courtId));
      setDuration(data.duration);
    });
  }, [id]);

  // The grid of the chosen day gives the courts and their free start times.
  useEffect(() => {
    if (!date) return;
    let cancelled = false;
    callApi(`/api/availability?date=${date}`).then(([data, gridError]) => {
      if (cancelled) return;
      setGrid(data);
      if (gridError) setError(gridError);
    });
    return () => {
      cancelled = true;
    };
  }, [date]);

  const court = grid?.courts.find((c) => String(c.id) === courtId);
  const freeTimes = court
    ? court.slots.filter((s) => s.status === 'FREE').map((s) => s.time)
    : [];

  // Any change of the new slot hides a pending confirmation.
  const pick = (setter) => (value) => {
    setter(value);
    setConfirm(null);
    setError('');
    setMessage('');
  };
  const change = (setter) => (event) => pick(setter)(event.target.value);

  async function handleMove() {
    const [data, moveError] = await callApi(`/api/bookings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courtId: Number(courtId),
        date,
        start,
        duration: Number(duration),
      }),
    });
    setConfirm(null);
    setError(moveError ?? '');
    if (!data) return;
    setBooking({ ...booking, ...data });
    setStart('');
    setMessage(
      `Booking changed: ${slotLabel(data)}. New total price: ${data.totalPrice} EUR`,
    );
  }

  async function handleCancel() {
    const [data, cancelError] = await callApi(`/api/bookings/${id}/cancel`, {
      method: 'POST',
    });
    setConfirm(null);
    setError(cancelError ?? '');
    if (!data) return;
    setBooking({ ...booking, ...data });
    setMessage('Booking cancelled. The slot is free again.');
  }

  const back = hasRole(user, STAFF) ? (
    <Link to={`/staff/bookings/${id}`} className={s.back}>
      Back to the booking
    </Link>
  ) : (
    <Link to="/my-bookings" className={s.back}>
      Back to my bookings
    </Link>
  );

  if (!booking) {
    return (
      <Page title={TITLE} width="medium" className={s.page}>
        {error ? <Alert>{error}</Alert> : <p className={s.text}>Loading…</p>}
        {back}
      </Page>
    );
  }

  const newCourt = grid?.courts.find((c) => String(c.id) === courtId);

  return (
    <Page title={TITLE} width="medium" className={s.page}>
      <p className={s.current}>
        Current slot: <span className={s.slot}>{slotLabel(booking)}</span>
      </p>
      {error && <Alert>{error}</Alert>}
      {message && <Alert tone="success">{message}</Alert>}

      {booking.status !== 'CONFIRMED' ? (
        <p className={s.text}>
          This booking is cancelled or finished: it cannot be changed.
        </p>
      ) : (
        <div className={s.layout}>
          <Section title="Change the slot">
            <form
              className={s.form}
              onSubmit={(event) => {
                event.preventDefault();
                setConfirm('move');
              }}
            >
              <Field
                label="Day"
                type="date"
                value={date}
                onChange={change(setDate)}
                required
              />
              <div className={s.pair}>
                <Field
                  as="select"
                  label="Court"
                  value={courtId}
                  onChange={change(setCourtId)}
                  required
                >
                  <option value="">Choose a court</option>
                  {grid?.courts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Field>
                <Field
                  as="select"
                  label="New start time"
                  value={start}
                  onChange={change(setStart)}
                  required
                >
                  <option value="">Choose a time</option>
                  {freeTimes.map((time) => (
                    <option key={time} value={time}>
                      {time}
                    </option>
                  ))}
                </Field>
              </div>
              <Segmented
                legend="Duration"
                name="duration"
                plain
                value={Number(duration)}
                onChange={pick(setDuration)}
                options={DURATIONS.map((minutes) => ({
                  value: minutes,
                  label: `${minutes} minutes`,
                }))}
              />
              {confirm === 'move' ? (
                <div className={s.question}>
                  <p>
                    {`Move the booking to ${newCourt?.name}, ${dayLabel(date)}, ` +
                      `${start} (${duration} minutes)? The new price is computed ` +
                      'with the prices of the new slot.'}
                  </p>
                  <div className={s.answers}>
                    <Button onClick={handleMove}>Confirm the change</Button>
                    <Button
                      variant="secondary"
                      onClick={() => setConfirm(null)}
                    >
                      Back
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  type="submit"
                  variant={confirm === 'cancel' ? 'secondary' : 'primary'}
                  className={s.submit}
                >
                  Move the booking
                </Button>
              )}
            </form>
          </Section>

          <Section title="Cancel the booking" className={s.cancel}>
            {confirm === 'cancel' ? (
              <div className={s.question}>
                <p>
                  Cancel this booking? The slot will be free for other players.
                </p>
                <div className={s.answers}>
                  <Button onClick={handleCancel}>
                    Yes, cancel the booking
                  </Button>
                  <Button variant="secondary" onClick={() => setConfirm(null)}>
                    Keep the booking
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <p className={s.text}>
                  The slot is given back to the other players.
                </p>
                <Button
                  variant="secondary"
                  className={s.submit}
                  onClick={() => setConfirm('cancel')}
                >
                  Cancel this booking
                </Button>
              </>
            )}
          </Section>
        </div>
      )}
      {back}
    </Page>
  );
}
