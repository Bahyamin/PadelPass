import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { sendJson } from '../api/client.js';
import useApi from '../hooks/useApi.js';
import clsx from 'clsx';
import { Alert, Button, Page, Section } from '../components/ui';
import s from './PickUpEquipment.module.css';

const TITLE = 'Equipment pick-up';

const STATUS_LABELS = {
  RENTED: 'rented',
  DAMAGED: 'damaged',
  MAINTENANCE: 'in maintenance',
  LOST: 'lost',
};

// "2026-11-25T18:02" -> "18:02"
const clock = (local) => local.slice(11);

// Record the equipment pick-up of a booking (FR-20, BR-10, UC-10), opened
// from the booking details. For each reserved type, the front desk ticks the
// codes of the items handed out, up to the quantity that remains. Only
// AVAILABLE items can be ticked; the API checks everything again.
export default function PickUpEquipment() {
  const { id } = useParams();
  const url = `/api/staff/bookings/${id}/pickup`;
  const { data, error: loadError, setData } = useApi(url);
  const [chosen, setChosen] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  // While the pick-up is sent, the button waits: no item handed out twice.
  const [sending, setSending] = useState(false);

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
    if (sending) return;
    setSending(true);
    const [result, saveError] = await sendJson(url, { codes: chosen });
    setSending(false);
    setError(saveError ?? '');
    if (!result) return;
    const time = clock(result.handedOut.at(-1).pickedUpAt);
    setMessage(`${chosen.length} item(s) handed out at ${time}.`);
    setChosen([]);
    setData(result);
  }

  const back = (
    <Link to={`/staff/bookings/${id}`} className={s.back}>
      Back to the booking
    </Link>
  );

  if (!data) {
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

  const { booking } = data;

  return (
    <Page title={TITLE} width="medium" className={s.page}>
      <p className={s.slot}>
        {`${booking.courtName}, ${booking.date}, ${booking.start} to ` +
          `${booking.end}: ${booking.player}`}
      </p>
      {data.types.length === 0 ? (
        <p className={s.note}>No equipment is reserved for this booking.</p>
      ) : (
        <form onSubmit={handleSubmit} className={s.form}>
          {data.types.map((type) => {
            const ticked = type.items.filter((i) =>
              chosen.includes(i.code),
            ).length;
            return (
              <fieldset key={type.typeId} className={s.type}>
                <legend className={s.legend}>
                  {`${type.name}: ${type.reserved} reserved, ` +
                    `${type.handedOut} handed out`}
                </legend>
                <div className={s.items}>
                  {type.items.map((item) => {
                    const isChosen = chosen.includes(item.code);
                    const available = item.status === 'AVAILABLE';
                    // Once enough items of the type are ticked, the others wait.
                    const full = !isChosen && ticked >= type.remaining;
                    return (
                      <label
                        key={item.id}
                        className={clsx(
                          s.item,
                          isChosen && s.on,
                          !available && s.away,
                        )}
                      >
                        <input
                          type="checkbox"
                          className="visually-hidden"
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
                </div>
              </fieldset>
            );
          })}
          {error && <Alert>{error}</Alert>}
          {message && <Alert tone="success">{message}</Alert>}
          <Button
            type="submit"
            disabled={chosen.length === 0 || sending}
            className={s.submit}
          >
            Record the pick-up
          </Button>
        </form>
      )}
      {data.handedOut.length > 0 && (
        <Section title="Items handed out">
          <ul className={s.list}>
            {data.handedOut.map((rental) => (
              <li key={rental.id}>
                {`${rental.code} (${rental.typeName}), at ${clock(rental.pickedUpAt)}`}
              </li>
            ))}
          </ul>
        </Section>
      )}
      {back}
    </Page>
  );
}
