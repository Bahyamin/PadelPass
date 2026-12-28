import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { sendJson } from '../api/client.js';
import useApi from '../hooks/useApi.js';
import { Alert, Button, Page, Section, Segmented } from '../components/ui';
import s from './PickUpEquipment.module.css';

const TITLE = 'Equipment return';

const CONDITIONS = [
  { value: 'OK', label: 'OK' },
  { value: 'DAMAGED', label: 'Damaged' },
  { value: 'MISSING', label: 'Missing' },
];
const CONDITION_LABELS = { OK: 'OK', DAMAGED: 'Damaged', MISSING: 'Missing' };

// Record the return of the equipment of a booking (FR-21, FR-22, UC-11),
// opened from the booking details. For each item handed out and not returned
// yet, the front desk chooses OK, damaged or missing, then validates. The
// API sets the status of each item and adds the damage fees to the booking.
export default function ReturnEquipment() {
  const { id } = useParams();
  const {
    data: booking,
    error: loadError,
    setData: setBooking,
  } = useApi(`/api/bookings/${id}`);
  const [conditions, setConditions] = useState({}); // { [rentalId]: 'OK' }
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  // While the return is sent, the button waits: no return twice.
  const [sending, setSending] = useState(false);

  const back = (
    <Link to={`/staff/bookings/${id}`} className={s.back}>
      Back to the booking
    </Link>
  );

  if (!booking) {
    return (
      <Page title={TITLE} width="medium" className={s.page}>
        {loadError ? (
          <Alert>{loadError}</Alert>
        ) : (
          <p className={s.note}>Loading…</p>
        )}
        {back}
      </Page>
    );
  }

  const pending = booking.rentals.filter((rental) => !rental.returnedAt);
  const returned = booking.rentals.filter((rental) => rental.returnedAt);
  const allChosen = pending.every((rental) => conditions[rental.id]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    const [data, saveError] = await sendJson(
      `/api/staff/bookings/${id}/return`,
      {
        items: pending.map((rental) => ({
          rentalId: rental.id,
          condition: conditions[rental.id],
        })),
      },
    );
    setSending(false);
    setError(saveError ?? '');
    if (!data) return;
    setMessage(
      `Return recorded. Damage fees of the booking: ${data.feesTotal} EUR, ` +
        `amount due: ${data.totalPrice} EUR.`,
    );
    setConditions({});
    setBooking(data);
  }

  return (
    <Page title={TITLE} width="medium" className={s.page}>
      <p className={s.slot}>
        {`${booking.courtName}, ${booking.date}, ${booking.start} to ` +
          `${booking.end}: ` +
          (booking.player
            ? `${booking.player.firstName} ${booking.player.lastName}`
            : booking.guest.name)}
      </p>
      {pending.length === 0 ? (
        <p className={s.note}>No item is waiting to be returned.</p>
      ) : (
        <form onSubmit={handleSubmit} className={s.form}>
          <div className={s.returns}>
            {pending.map((rental) => (
              <Segmented
                key={rental.id}
                legend={`${rental.code} (${rental.typeName})`}
                name={`condition-${rental.id}`}
                plain
                value={conditions[rental.id]}
                onChange={(condition) => {
                  setConditions({ ...conditions, [rental.id]: condition });
                  setMessage('');
                }}
                options={CONDITIONS}
              />
            ))}
          </div>
          {error && <Alert>{error}</Alert>}
          <Button
            type="submit"
            disabled={!allChosen || sending}
            className={s.submit}
          >
            Validate the return
          </Button>
        </form>
      )}
      {message && <Alert tone="success">{message}</Alert>}
      {returned.length > 0 && (
        <Section title="Items returned">
          <ul className={s.list}>
            {returned.map((rental) => (
              <li
                key={rental.id}
                className={rental.returnCondition !== 'OK' ? s.bad : undefined}
              >
                {`${rental.code} (${rental.typeName}): ` +
                  CONDITION_LABELS[rental.returnCondition]}
              </li>
            ))}
          </ul>
        </Section>
      )}
      {back}
    </Page>
  );
}
