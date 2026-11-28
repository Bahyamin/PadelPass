import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';

const STATUS_LABELS = {
  CONFIRMED: 'Confirmed',
  CANCELLED: 'Cancelled',
  COMPLETED: 'Completed',
  NO_SHOW: 'No-show',
};

const PAYMENT_LABELS = {
  UNPAID: 'To pay at the club',
  PAID: 'Paid',
};

const dayLabel = (day) =>
  new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

const equipmentLabel = (equipment) =>
  equipment.length
    ? equipment.map((e) => `${e.quantity} × ${e.name}`).join(', ')
    : 'None';

// The actions on an upcoming confirmed booking: change its equipment (FR-18),
// change its slot or cancel it (FR-15). Less than 24 hours before the start,
// the slot and the cancellation can only be changed by the club: the buttons
// are disabled and the phone number of the club is shown (UC-06 A1).
function BookingActions({ booking, rules, onChangeSlot, onCancel }) {
  if (booking.status !== 'CONFIRMED') return null;
  return (
    <>
      <Link to={`/my-bookings/${booking.id}/equipment`}>Change equipment</Link>{' '}
      <button
        type="button"
        disabled={!booking.canChange}
        onClick={() => onChangeSlot(booking)}
      >
        Change the slot
      </button>{' '}
      <button
        type="button"
        disabled={!booking.canChange}
        onClick={() => onCancel(booking)}
      >
        Cancel
      </button>
      {!booking.canChange && (
        <>
          {' '}
          <span>
            {`Less than ${rules.changeDeadlineHours} hours before the start: ` +
              `call the club at ${rules.clubPhone}.`}
          </span>
        </>
      )}
    </>
  );
}

// One list of bookings (upcoming or past), as a table. With actions, each
// confirmed booking gets its action buttons.
function BookingTable({ title, bookings, empty, actions }) {
  return (
    <section aria-label={title}>
      <h2>{title}</h2>
      {bookings.length === 0 ? (
        <p>{empty}</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Time</th>
              <th scope="col">Court</th>
              <th scope="col">Duration</th>
              <th scope="col">Equipment</th>
              <th scope="col">Total price</th>
              <th scope="col">Status</th>
              <th scope="col">Payment</th>
              {actions && <th scope="col">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {bookings.map((b) => (
              <tr key={b.id}>
                <td>{dayLabel(b.date)}</td>
                <td>
                  {b.start} - {b.end}
                </td>
                <td>{b.courtName}</td>
                <td>{b.duration} min</td>
                <td>{equipmentLabel(b.equipment)}</td>
                <td>{b.totalPrice} EUR</td>
                <td>{STATUS_LABELS[b.status] ?? b.status}</td>
                <td>{PAYMENT_LABELS[b.paymentStatus] ?? b.paymentStatus}</td>
                {actions && <td>{actions(b)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// My bookings page (FR-14, UC-07): the upcoming bookings first, then the
// past ones. The API only returns the bookings of the logged-in player.
// A booking can be cancelled from here, after a confirmation (FR-15, UC-06).
export default function MyBookings() {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [toCancel, setToCancel] = useState(null);

  const load = useCallback(
    () =>
      fetch('/api/bookings/me')
        .then(async (res) => {
          const data = await res.json();
          if (res.ok) setBookings(data);
          else setError(data.error.message);
        })
        .catch(() => setError('Could not reach the server, try again later')),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  async function confirmCancel() {
    setMessage('');
    setError('');
    try {
      const res = await fetch(`/api/bookings/${toCancel.id}/cancel`, {
        method: 'POST',
      });
      const data = await res.json();
      setToCancel(null);
      if (!res.ok) return setError(data.error.message);
      setMessage('Booking cancelled. The slot is free again.');
      await load();
    } catch {
      setError('Could not reach the server, try again later');
    }
  }

  const actions = (booking) => (
    <BookingActions
      booking={booking}
      rules={bookings}
      onChangeSlot={(b) => navigate(`/bookings/${b.id}/change`)}
      onCancel={(b) => {
        setToCancel(b);
        setMessage('');
        setError('');
      }}
    />
  );

  return (
    <main>
      <h1>My bookings</h1>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {toCancel && (
        <section aria-label="Cancel a booking">
          <p>
            {`Cancel your booking of ${dayLabel(toCancel.date)}, ` +
              `${toCancel.start} - ${toCancel.end}, ${toCancel.courtName}? ` +
              'The slot will be free for other players.'}
          </p>
          <button type="button" onClick={confirmCancel}>
            Yes, cancel the booking
          </button>{' '}
          <button type="button" onClick={() => setToCancel(null)}>
            Keep my booking
          </button>
        </section>
      )}
      {!bookings && !error && <p>Loading…</p>}
      {bookings && (
        <>
          <BookingTable
            title="Upcoming bookings"
            bookings={bookings.upcoming}
            empty="No upcoming booking."
            actions={actions}
          />
          <BookingTable
            title="Past bookings"
            bookings={bookings.past}
            empty="No past booking."
          />
        </>
      )}
      <p>
        <Link to="/book">Book a court</Link>
      </p>
    </main>
  );
}
