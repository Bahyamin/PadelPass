import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Alert, Button, Page, Section, Stepper } from '../components/ui';
import s from './BookingEquipment.module.css';

const toCents = (price) => Math.round(Number(price) * 100);
const euros = (cents) => (cents / 100).toFixed(2);

// The quantity of each type reserved by the booking: { [typeId]: quantity }.
const quantitiesOf = (result) =>
  Object.fromEntries(result.equipment.map((t) => [t.typeId, t.quantity]));

const TITLE = 'Equipment of my booking';

// "2026-11-25T16:00" -> "2026-11-25 16:00"
const showTime = (local) => local.replace('T', ' ');

// Sends a request to the API and returns [data, null] or [null, error message].
async function callApi(url, options) {
  try {
    const res = await fetch(url, options);
    const data = await res.json();
    return res.ok ? [data, null] : [null, data.error.message];
  } catch {
    return [null, 'Could not reach the server, try again later'];
  }
}

// Change the equipment of a booking (FR-18, FR-19, UC-05), until 2 hours
// before its start. The total price follows the quantities; the API checks
// the stock of the slot and the deadline again when saving.
export default function BookingEquipment() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [quantities, setQuantities] = useState({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function load() {
    const [result, loadError] = await callApi(`/api/bookings/${id}/equipment`);
    setData(result);
    if (loadError) setError(loadError);
    if (result) setQuantities(quantitiesOf(result));
  }

  useEffect(() => {
    callApi(`/api/bookings/${id}/equipment`).then(([result, loadError]) => {
      setData(result);
      if (loadError) setError(loadError);
      if (result) setQuantities(quantitiesOf(result));
    });
  }, [id]);

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage('');
    const equipment = Object.entries(quantities)
      .filter(([, quantity]) => quantity > 0)
      .map(([typeId, quantity]) => ({ typeId: Number(typeId), quantity }));
    const [saved, saveError] = await callApi(`/api/bookings/${id}/equipment`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ equipment }),
    });
    setError(saveError ?? '');
    if (!saved) return;
    await load();
    setMessage(`Equipment saved. New total price: ${saved.totalPrice} EUR`);
  }

  const back = (
    <Link to="/my-bookings" className={s.back}>
      Back to my bookings
    </Link>
  );

  if (!data) {
    return (
      <Page title={TITLE} width="medium" className={s.page}>
        {error ? <Alert>{error}</Alert> : <p className={s.text}>Loading…</p>}
        {back}
      </Page>
    );
  }

  const { booking } = data;
  const equipmentCents = data.equipment.reduce(
    (sum, type) =>
      sum + (quantities[type.typeId] ?? 0) * toCents(type.unitPrice),
    0,
  );
  const totalCents =
    toCents(booking.courtPrice) + equipmentCents + toCents(booking.feesTotal);

  return (
    <Page title={TITLE} width="medium" className={s.page}>
      <div className={s.head}>
        <h2 className={s.slot}>
          {booking.courtName}, {booking.date}, {booking.start} to {booking.end}
        </h2>
        <p className={s.text}>
          {data.canChange
            ? `You can change the equipment until ${showTime(data.changeDeadline)}.`
            : `The equipment could be changed until ${showTime(data.changeDeadline)}.`}
        </p>
      </div>
      {/* noValidate: the API checks the stock and gives its own message. */}
      <form onSubmit={handleSubmit} noValidate className={s.layout}>
        <Section title="Rented equipment">
          <ul className={s.items}>
            {data.equipment.map((type) => (
              <li key={type.typeId} className={s.item}>
                <span className={s.name}>
                  {type.name}
                  <span className={s.meta}>
                    {type.unitPrice} EUR ·{' '}
                    {type.available > 0
                      ? `${type.available} available`
                      : 'none available'}
                  </span>
                </span>
                <Stepper
                  name={type.name}
                  value={quantities[type.typeId] ?? 0}
                  max={type.available}
                  disabled={!data.canChange}
                  onChange={(quantity) => {
                    setQuantities({ ...quantities, [type.typeId]: quantity });
                    setMessage('');
                  }}
                />
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Price">
          <div className={s.bill}>
            <p className={s.line}>Court: {booking.courtPrice} EUR</p>
            <p className={s.line}>Equipment: {euros(equipmentCents)} EUR</p>
            <p className={s.total}>
              Total price: <strong>{euros(totalCents)} EUR</strong>
            </p>
            {error && <Alert>{error}</Alert>}
            {message && <Alert tone="success">{message}</Alert>}
            {data.canChange && (
              <Button type="submit">Save the equipment</Button>
            )}
          </div>
        </Section>
      </form>
      {back}
    </Page>
  );
}
