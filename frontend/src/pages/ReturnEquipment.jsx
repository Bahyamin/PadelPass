import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';

const CONDITIONS = [
  { value: 'OK', label: 'OK' },
  { value: 'DAMAGED', label: 'Damaged' },
  { value: 'MISSING', label: 'Missing' },
];
const CONDITION_LABELS = { OK: 'OK', DAMAGED: 'Damaged', MISSING: 'Missing' };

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

// Record the return of the equipment of a booking (FR-21, FR-22, UC-11),
// opened from the booking details. For each item handed out and not returned
// yet, the front desk chooses OK, damaged or missing, then validates. The
// API sets the status of each item and adds the damage fees to the booking.
export default function ReturnEquipment() {
  const { id } = useParams();
  const [booking, setBooking] = useState(null);
  const [conditions, setConditions] = useState({}); // { [rentalId]: 'OK' }
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    callApi(`/api/bookings/${id}`).then(([data, loadError]) => {
      setBooking(data);
      if (loadError) setError(loadError);
    });
  }, [id]);

  const back = (
    <p>
      <Link to={`/staff/bookings/${id}`}>Back to the booking</Link>
    </p>
  );

  if (!booking) {
    return (
      <main>
        <h1>Equipment return</h1>
        {error ? <p role="alert">{error}</p> : <p>Loading…</p>}
        {back}
      </main>
    );
  }

  const pending = booking.rentals.filter((rental) => !rental.returnedAt);
  const returned = booking.rentals.filter((rental) => rental.returnedAt);
  const allChosen = pending.every((rental) => conditions[rental.id]);

  async function handleSubmit(event) {
    event.preventDefault();
    const [data, saveError] = await callApi(
      `/api/staff/bookings/${id}/return`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: pending.map((rental) => ({
            rentalId: rental.id,
            condition: conditions[rental.id],
          })),
        }),
      },
    );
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
    <main>
      <h1>Equipment return</h1>
      <p>
        {`${booking.courtName}, ${booking.date}, ${booking.start} to ` +
          `${booking.end}: ` +
          (booking.player
            ? `${booking.player.firstName} ${booking.player.lastName}`
            : booking.guest.name)}
      </p>
      {pending.length === 0 ? (
        <p>No item is waiting to be returned.</p>
      ) : (
        <form onSubmit={handleSubmit}>
          {pending.map((rental) => (
            <fieldset key={rental.id}>
              <legend>{`${rental.code} (${rental.typeName})`}</legend>
              {CONDITIONS.map((condition) => (
                <label key={condition.value}>
                  <input
                    type="radio"
                    name={`condition-${rental.id}`}
                    value={condition.value}
                    checked={conditions[rental.id] === condition.value}
                    onChange={() => {
                      setConditions({
                        ...conditions,
                        [rental.id]: condition.value,
                      });
                      setMessage('');
                    }}
                  />{' '}
                  {condition.label}{' '}
                </label>
              ))}
            </fieldset>
          ))}
          <button type="submit" disabled={!allChosen}>
            Validate the return
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {returned.length > 0 && (
        <section aria-label="Items returned">
          <h2>Items returned</h2>
          <ul>
            {returned.map((rental) => (
              <li key={rental.id}>
                {`${rental.code} (${rental.typeName}): ` +
                  CONDITION_LABELS[rental.returnCondition]}
              </li>
            ))}
          </ul>
        </section>
      )}
      {back}
    </main>
  );
}
