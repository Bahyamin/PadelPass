import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useAuth } from '../auth/AuthContext.jsx';
import { STAFF, hasRole } from '../auth/roles.js';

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
  const change = (setter) => (event) => {
    setter(event.target.value);
    setConfirm(null);
    setError('');
    setMessage('');
  };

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
    <Link to={`/staff/bookings/${id}`}>Back to the booking</Link>
  ) : (
    <Link to="/my-bookings">Back to my bookings</Link>
  );

  if (!booking) {
    return (
      <main>
        <h1>Change or cancel a booking</h1>
        {error ? <p role="alert">{error}</p> : <p>Loading…</p>}
        <p>{back}</p>
      </main>
    );
  }

  const newCourt = grid?.courts.find((c) => String(c.id) === courtId);

  return (
    <main>
      <h1>Change or cancel a booking</h1>
      <p>Current slot: {slotLabel(booking)}</p>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}

      {booking.status !== 'CONFIRMED' ? (
        <p>This booking is cancelled or finished: it cannot be changed.</p>
      ) : (
        <>
          <section aria-label="Change the slot">
            <h2>Change the slot</h2>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                setConfirm('move');
              }}
            >
              <p>
                <label>
                  Day{' '}
                  <input
                    type="date"
                    value={date}
                    onChange={change(setDate)}
                    required
                  />
                </label>
              </p>
              <p>
                <label>
                  Court{' '}
                  <select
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
                  </select>
                </label>
              </p>
              <p>
                <label>
                  New start time{' '}
                  <select value={start} onChange={change(setStart)} required>
                    <option value="">Choose a time</option>
                    {freeTimes.map((time) => (
                      <option key={time} value={time}>
                        {time}
                      </option>
                    ))}
                  </select>
                </label>
              </p>
              <fieldset>
                <legend>Duration</legend>
                {DURATIONS.map((minutes) => (
                  <label key={minutes}>
                    <input
                      type="radio"
                      name="duration"
                      value={minutes}
                      checked={Number(duration) === minutes}
                      onChange={change(setDuration)}
                    />{' '}
                    {minutes} minutes{' '}
                  </label>
                ))}
              </fieldset>
              <button type="submit">Move the booking</button>
            </form>
            {confirm === 'move' && (
              <p>
                {`Move the booking to ${newCourt?.name}, ${dayLabel(date)}, ` +
                  `${start} (${duration} minutes)? The new price is computed ` +
                  'with the prices of the new slot.'}{' '}
                <button type="button" onClick={handleMove}>
                  Confirm the change
                </button>{' '}
                <button type="button" onClick={() => setConfirm(null)}>
                  Back
                </button>
              </p>
            )}
          </section>

          <section aria-label="Cancel the booking">
            <h2>Cancel the booking</h2>
            {confirm === 'cancel' ? (
              <p>
                Cancel this booking? The slot will be free for other players.{' '}
                <button type="button" onClick={handleCancel}>
                  Yes, cancel the booking
                </button>{' '}
                <button type="button" onClick={() => setConfirm(null)}>
                  Keep the booking
                </button>
              </p>
            ) : (
              <button type="button" onClick={() => setConfirm('cancel')}>
                Cancel this booking
              </button>
            )}
          </section>
        </>
      )}
      <p>{back}</p>
    </main>
  );
}
