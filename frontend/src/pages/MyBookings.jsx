import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import clsx from 'clsx';
import { Alert, Button, Page, Section, Table } from '../components/ui';
import s from './MyBookings.module.css';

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

// The day of the headline, without the year: "Tuesday 15 December".
const headlineDay = (day) =>
  new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

// What is left to pay: nothing for a cancelled booking.
const paymentLabel = (b) =>
  b.status === 'CANCELLED' && b.paymentStatus !== 'PAID'
    ? 'Nothing to pay'
    : (PAYMENT_LABELS[b.paymentStatus] ?? b.paymentStatus);

// The past list shows the last ones until the player asks for all.
const PAST_SHOWN = 10;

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
    <div className={s.actions}>
      <Link to={`/my-bookings/${booking.id}/equipment`} className={s.link}>
        Change equipment
      </Link>{' '}
      <Button
        variant="secondary"
        size="small"
        disabled={!booking.canChange}
        onClick={() => onChangeSlot(booking)}
      >
        Change the slot
      </Button>{' '}
      <Button
        variant="quiet"
        disabled={!booking.canChange}
        onClick={() => onCancel(booking)}
      >
        Cancel
      </Button>
      {!booking.canChange && (
        <>
          {' '}
          <span className={s.deadline}>
            {`Less than ${rules.changeDeadlineHours} hours before the start: ` +
              `call the club at ${rules.clubPhone}.`}
          </span>
        </>
      )}
    </div>
  );
}

// One list of bookings (upcoming or past), as a table. With actions, each
// confirmed booking gets its action buttons.
function BookingTable({ title, bookings, empty, actions, past = false }) {
  const [all, setAll] = useState(false);
  const shown = past && !all ? bookings.slice(0, PAST_SHOWN) : bookings;
  return (
    <Section title={title}>
      {bookings.length === 0 ? (
        <p className={s.empty}>{empty}</p>
      ) : (
        <Table stacked className={clsx(past && s.past)}>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Time</th>
              <th scope="col">Court</th>
              <th scope="col" data-align="end">
                Duration
              </th>
              <th scope="col">Equipment</th>
              <th scope="col" data-align="end">
                Total price
              </th>
              <th scope="col">Status</th>
              <th scope="col">Payment</th>
              {actions && <th scope="col">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {shown.map((b) => (
              <tr key={b.id}>
                <td className={s.date}>{dayLabel(b.date)}</td>
                <td data-label="Time" className={s.nowrap}>
                  {b.start} - {b.end}
                </td>
                <td data-label="Court" className={s.court}>
                  {b.courtName}
                </td>
                <td data-label="Duration" data-align="end" className={s.nowrap}>
                  {b.duration} min
                </td>
                <td data-label="Equipment" className={s.equipment}>
                  {equipmentLabel(b.equipment)}
                </td>
                <td
                  data-label="Total price"
                  data-align="end"
                  className={s.price}
                >
                  {b.totalPrice} EUR
                </td>
                <td data-label="Status" className={clsx(s.status, s[b.status])}>
                  {STATUS_LABELS[b.status] ?? b.status}
                </td>
                <td
                  data-label="Payment"
                  className={clsx(
                    s.payment,
                    b.status !== 'CANCELLED' && s[b.paymentStatus],
                  )}
                >
                  {paymentLabel(b)}
                </td>
                {actions && <td>{actions(b)}</td>}
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {shown.length < bookings.length && (
        <Button
          variant="secondary"
          className={s.more}
          onClick={() => setAll(true)}
        >
          {`Show all past bookings (${bookings.length})`}
        </Button>
      )}
    </Section>
  );
}

// The headline of the page: the next game, or an invitation to book.
function NextGame({ booking }) {
  if (!booking) {
    return (
      <div className={s.next}>
        <p className={s.headline}>Nothing on the books yet</p>
        <Button to="/book">Book a court</Button>
      </div>
    );
  }
  return (
    <div className={s.next}>
      <div>
        <p className={s.headline}>
          Next game:{' '}
          <span className={s.when}>
            {headlineDay(booking.date)}, {booking.start}
          </span>
        </p>
        <p className={s.dek}>
          {booking.courtName}, {booking.duration} minutes.{' '}
          {booking.paymentStatus === 'PAID'
            ? `${booking.totalPrice} EUR, paid.`
            : `${booking.totalPrice} EUR to pay at the club.`}
        </p>
      </div>
      <Button variant="secondary" to="/book">
        Book a court
      </Button>
    </div>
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

  const next = bookings?.upcoming.find((b) => b.status === 'CONFIRMED');

  return (
    <Page title="My bookings" className={s.page}>
      {bookings && <NextGame booking={next} />}
      {error && <Alert>{error}</Alert>}
      {message && <Alert tone="success">{message}</Alert>}
      {toCancel && (
        <section aria-label="Cancel a booking" className={s.confirm}>
          <p>
            {`Cancel your booking of ${dayLabel(toCancel.date)}, ` +
              `${toCancel.start} - ${toCancel.end}, ${toCancel.courtName}? ` +
              'The slot will be free for other players.'}
          </p>
          <div className={s.confirmActions}>
            <Button onClick={confirmCancel}>Yes, cancel the booking</Button>
            <Button variant="secondary" onClick={() => setToCancel(null)}>
              Keep my booking
            </Button>
          </div>
        </section>
      )}
      {!bookings && !error && <p className={s.empty}>Loading…</p>}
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
            past
          />
        </>
      )}
    </Page>
  );
}
