import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';

const STATUS_LABELS = {
  RENTED: 'rented',
  DAMAGED: 'damaged',
  MAINTENANCE: 'in maintenance',
  LOST: 'lost',
};

// "2026-11-25T18:02" -> "18:02"
const clock = (local) => local.slice(11);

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

// Record the equipment pick-up of a booking (FR-20, BR-10, UC-10), opened
// from the booking details. For each reserved type, the front desk ticks the
// codes of the items handed out, up to the quantity that remains. Only
// AVAILABLE items can be ticked; the API checks everything again.
export default function PickUpEquipment() {
  const { id } = useParams();
  const url = `/api/staff/bookings/${id}/pickup`;
  const [data, setData] = useState(null);
  const [chosen, setChosen] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    callApi(`/api/staff/bookings/${id}/pickup`).then(([result, loadError]) => {
      setData(result);
      if (loadError) setError(loadError);
    });
  }, [id]);

  const toggle = (code) => (event) => {
    setChosen(
      event.target.checked
        ? [...chosen, code]
        : chosen.filter((c) => c !== code),
    );
    setMessage('');
    setError('');
  };

  async function handleSubmit(event) {
    event.preventDefault();
    const [result, saveError] = await callApi(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codes: chosen }),
    });
    setError(saveError ?? '');
    if (!result) return;
    const time = clock(result.handedOut.at(-1).pickedUpAt);
    setMessage(`${chosen.length} item(s) handed out at ${time}.`);
    setChosen([]);
    setData(result);
  }

  const back = (
    <p>
      <Link to={`/staff/bookings/${id}`}>Back to the booking</Link>
    </p>
  );

  if (!data) {
    return (
      <main>
        <h1>Equipment pick-up</h1>
        {error ? <p role="alert">{error}</p> : <p>Loading…</p>}
        {back}
      </main>
    );
  }

  const { booking } = data;

  return (
    <main>
      <h1>Equipment pick-up</h1>
      <p>
        {`${booking.courtName}, ${booking.date}, ${booking.start} to ` +
          `${booking.end}: ${booking.player}`}
      </p>
      {data.types.length === 0 ? (
        <p>No equipment is reserved for this booking.</p>
      ) : (
        <form onSubmit={handleSubmit}>
          {data.types.map((type) => {
            const ticked = type.items.filter((i) =>
              chosen.includes(i.code),
            ).length;
            return (
              <fieldset key={type.typeId}>
                <legend>
                  {`${type.name}: ${type.reserved} reserved, ` +
                    `${type.handedOut} handed out`}
                </legend>
                {type.items.map((item) => {
                  const isChosen = chosen.includes(item.code);
                  const available = item.status === 'AVAILABLE';
                  // Once enough items of the type are ticked, the others wait.
                  const full = !isChosen && ticked >= type.remaining;
                  return (
                    <label key={item.id}>
                      <input
                        type="checkbox"
                        checked={isChosen}
                        disabled={!available || full}
                        onChange={toggle(item.code)}
                      />{' '}
                      {available
                        ? item.code
                        : `${item.code} (${STATUS_LABELS[item.status] ?? item.status})`}{' '}
                    </label>
                  );
                })}
              </fieldset>
            );
          })}
          <button type="submit" disabled={chosen.length === 0}>
            Record the pick-up
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {data.handedOut.length > 0 && (
        <section aria-label="Items handed out">
          <h2>Items handed out</h2>
          <ul>
            {data.handedOut.map((rental) => (
              <li key={rental.id}>
                {`${rental.code} (${rental.typeName}), at ${clock(rental.pickedUpAt)}`}
              </li>
            ))}
          </ul>
        </section>
      )}
      {back}
    </main>
  );
}
