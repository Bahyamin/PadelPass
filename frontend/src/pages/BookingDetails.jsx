import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useAuth } from '../auth/AuthContext.jsx';
import { EQUIPMENT_MANAGER, hasRole } from '../auth/roles.js';
import { Alert, Button, Page, Section, Table } from '../components/ui';
import s from './BookingDetails.module.css';

const TITLE = 'Booking details';

const STATUS_LABELS = {
  CONFIRMED: 'Confirmed',
  CANCELLED: 'Cancelled',
  COMPLETED: 'Completed',
  NO_SHOW: 'No-show',
};

const PAYMENT_LABELS = { UNPAID: 'Unpaid', PAID: 'Paid' };

const CONDITION_LABELS = { OK: 'OK', DAMAGED: 'Damaged', MISSING: 'Missing' };

const dayLabel = (day) =>
  new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

// "2026-11-25T17:55" -> "2026-11-25 17:55"
const showTime = (local) => (local ? local.replace('T', ' ') : '');

// Details of a booking for the front desk (FR-27, AC-16), opened from the
// daily planning: the slot, the player or guest, the prices and payment, the
// reserved equipment and the items handed out. The actions on the booking
// (pick-up, return, payment...) are added to their section by their stories.
export default function BookingDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState('');
  const [paymentError, setPaymentError] = useState('');
  // While the payment is sent, the button waits: no payment twice.
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    fetch(`/api/bookings/${id}`)
      .then(async (res) => {
        const data = await res.json();
        if (res.ok) setBooking(data);
        else setError(data.error.message);
      })
      .catch(() => setError('Could not reach the server, try again later'));
  }, [id]);

  // FR-29: the payment status becomes PAID; the API records who did it and
  // when, and sends back the booking with its payment.
  async function markAsPaid() {
    if (paying) return;
    setPaying(true);
    setPaymentError('');
    try {
      const res = await fetch(`/api/staff/bookings/${id}/payment`, {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok) setBooking(data);
      else setPaymentError(data.error.message);
    } catch {
      setPaymentError('Could not reach the server, try again later');
    }
    setPaying(false);
  }

  if (!booking) {
    return (
      <Page title={TITLE} className={s.page}>
        {error ? <Alert>{error}</Alert> : <p className={s.note}>Loading…</p>}
        <Link to="/staff/planning" className={s.back}>
          Back to the planning
        </Link>
      </Page>
    );
  }

  const { player, guest } = booking;

  const cancelled = booking.status === 'CANCELLED';

  return (
    <Page title={TITLE} className={s.page}>
      <p className={s.slot}>
        {`${booking.courtName}, ${dayLabel(booking.date)}, ` +
          `${booking.start} to ${booking.end} (${booking.duration} minutes)`}
      </p>

      <div className={s.layout}>
        <Section title="Booking">
          <ul className={s.facts}>
            <li className={cancelled ? s.cancelled : undefined}>
              Status: {STATUS_LABELS[booking.status] ?? booking.status}
            </li>
            {player ? (
              <li>
                Player: {player.firstName} {player.lastName}, {player.email},{' '}
                {player.phone}
              </li>
            ) : (
              <li>
                Guest: {guest.name}, {guest.phone}
              </li>
            )}
            <li>
              Price: court {booking.courtPrice} EUR, equipment{' '}
              {booking.equipmentPrice} EUR, fees {booking.feesTotal} EUR, total{' '}
              <strong>{booking.totalPrice} EUR</strong>
            </li>
            <li className={s[booking.paymentStatus]}>
              Payment:{' '}
              {PAYMENT_LABELS[booking.paymentStatus] ?? booking.paymentStatus}
            </li>
            {booking.payment && (
              <li>
                {`Paid ${booking.payment.amount} EUR on ` +
                  `${showTime(booking.payment.paidAt)}, recorded by ` +
                  booking.payment.paidBy}
              </li>
            )}
          </ul>
          {player && hasRole(user, EQUIPMENT_MANAGER) && (
            <Link to={`/admin/players/${player.id}/rentals`} className={s.link}>
              Rental history of the player
            </Link>
          )}
          {booking.paymentStatus === 'UNPAID' && !cancelled && (
            <p className={s.due}>
              Amount due (court, equipment and damage fees):{' '}
              <strong className={s.amount}>{booking.totalPrice} EUR</strong>{' '}
              <Button onClick={markAsPaid} disabled={paying}>
                Mark as paid
              </Button>
            </p>
          )}
          {paymentError && <Alert>{paymentError}</Alert>}
          <Button
            variant="secondary"
            to={`/bookings/${booking.id}/change`}
            className={s.start}
          >
            Change or cancel this booking
          </Button>
        </Section>

        <Section title="Equipment" className={s.side}>
          <p>
            Reserved:{' '}
            {booking.equipment.length
              ? booking.equipment
                  .map((e) => `${e.quantity} × ${e.name}`)
                  .join(', ')
              : 'none'}
          </p>
          <h3 className={s.subtitle}>Items handed out</h3>
          {booking.rentals.length === 0 ? (
            <p className={s.note}>No item handed out yet.</p>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th scope="col">Code</th>
                  <th scope="col">Type</th>
                  <th scope="col">Picked up</th>
                  <th scope="col">Returned</th>
                  <th scope="col">Condition</th>
                </tr>
              </thead>
              <tbody>
                {booking.rentals.map((rental) => (
                  <tr key={rental.id}>
                    <td className={s.code}>{rental.code}</td>
                    <td>{rental.typeName}</td>
                    <td className={s.nowrap}>{showTime(rental.pickedUpAt)}</td>
                    <td className={s.nowrap}>{showTime(rental.returnedAt)}</td>
                    <td
                      className={
                        rental.returnCondition &&
                        rental.returnCondition !== 'OK'
                          ? s.bad
                          : undefined
                      }
                    >
                      {CONDITION_LABELS[rental.returnCondition] ?? ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          <div className={s.actions}>
            {booking.status === 'CONFIRMED' && booking.equipment.length > 0 && (
              <Button
                variant="secondary"
                size="small"
                to={`/staff/bookings/${booking.id}/pick-up`}
              >
                Record the pick-up
              </Button>
            )}
            {booking.rentals.some((rental) => !rental.returnedAt) && (
              <Button
                variant="secondary"
                size="small"
                to={`/staff/bookings/${booking.id}/return`}
              >
                Record the return
              </Button>
            )}
          </div>
        </Section>
      </div>

      <Link to={`/staff/planning?date=${booking.date}`} className={s.back}>
        Back to the planning
      </Link>
    </Page>
  );
}
