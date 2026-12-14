import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import clsx from 'clsx';
import { Link } from 'react-router';
import { callApiWithCode } from '../../api/client.js';
import {
  COURT_TYPES,
  DURATIONS,
  addMinutes,
  euros,
  fits,
  longDay,
  toCents,
} from './grid.js';
import s from './BookingPanel.module.css';

const Minus = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <path d="M3 8h10" stroke="currentColor" strokeWidth="1.75" />
  </svg>
);

const Plus = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <path d="M3 8h10M8 3v10" stroke="currentColor" strokeWidth="1.75" />
  </svg>
);

// Price of the chosen equipment, in cents: quantity x rental price.
const equipmentCents = (catalogue, quantities) =>
  catalogue.reduce(
    (sum, type) => sum + (quantities[type.id] ?? 0) * toCents(type.rentalPrice),
    0,
  );

function Legend() {
  return (
    <ul className={s.legend} aria-label="Legend">
      <li>
        <span className={clsx(s.swatch, s.swFree)} /> Free
      </li>
      <li>
        <span className={clsx(s.swatch, s.swSelected)} /> Your slot
      </li>
      <li>
        <span className={clsx(s.swatch, s.swBooked)} /> Booked
      </li>
      <li>
        <span className={clsx(s.swatch, s.swClosed)} /> Closed
      </li>
      <li>
        <span className={clsx(s.swatch, s.swShort)} /> 30 min, too short
      </li>
    </ul>
  );
}

function SlotTitle({ court, date, start, duration }) {
  return (
    <div className={s.slotTitle}>
      <h2 className={s.slotName}>
        {court.name} · {start}
      </h2>
      <p className={s.slotMeta}>
        {COURT_TYPES[court.type] ? `${COURT_TYPES[court.type]} · ` : ''}
        {longDay(date)} · until {addMinutes(start, duration)}
      </p>
    </div>
  );
}

SlotTitle.propTypes = {
  court: PropTypes.shape({
    name: PropTypes.string.isRequired,
    type: PropTypes.string,
  }).isRequired,
  date: PropTypes.string.isRequired,
  start: PropTypes.string.isRequired,
  duration: PropTypes.number.isRequired,
};

// What the player books: duration, equipment, price, then Confirm (FR-09,
// FR-10, FR-18, UC-04, UC-05). Mounted again for every new slot.
function BookingForm({
  date,
  court,
  start,
  duration,
  onDurationChange,
  onBooked,
  onSlotTaken,
}) {
  const [quote, setQuote] = useState({ key: null, data: null, error: '' });
  const [catalogue, setCatalogue] = useState([]);
  const [stockVersion, setStockVersion] = useState(0);
  const [quantities, setQuantities] = useState({});
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const quoteKey = `${court.id} ${date} ${start} ${duration}`;

  // The price of the slot, asked again whenever the duration changes.
  useEffect(() => {
    let current = true;
    const query = new URLSearchParams({
      courtId: court.id,
      date,
      start,
      duration,
    });
    callApiWithCode(`/api/pricing/quote?${query}`).then(([data, message]) => {
      if (current) setQuote({ key: quoteKey, data, error: message ?? '' });
    });
    return () => {
      current = false;
    };
  }, [quoteKey, court.id, date, start, duration]);

  // The equipment still available for this time (FR-17). Without it the
  // court can still be booked: the equipment part is simply not shown.
  useEffect(() => {
    let current = true;
    const query = new URLSearchParams({ date, start, duration });
    callApiWithCode(`/api/equipment/availability?${query}`).then(([data]) => {
      if (current) setCatalogue(data?.equipment ?? []);
    });
    return () => {
      current = false;
    };
  }, [date, start, duration, stockVersion]);

  const priced = quote.key === quoteKey ? quote.data : null;
  const quoteError = quote.key === quoteKey ? quote.error : '';
  const equipment = equipmentCents(catalogue, quantities);
  const total = priced ? toCents(priced.price) + equipment : null;

  const setQuantity = (type, value) => {
    const quantity = Math.max(0, Math.min(type.available, value || 0));
    setQuantities({ ...quantities, [type.id]: quantity });
    setError('');
  };

  async function handleConfirm() {
    setSending(true);
    setError('');
    const chosen = Object.entries(quantities)
      .filter(([, quantity]) => quantity > 0)
      .map(([typeId, quantity]) => ({ typeId: Number(typeId), quantity }));
    const [data, message, code] = await callApiWithCode('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courtId: court.id,
        date,
        start,
        duration,
        ...(chosen.length > 0 && { equipment: chosen }),
      }),
    });
    setSending(false);
    if (data) return onBooked(data);
    // FR-11: somebody booked this slot in the meantime.
    if (code === 'SLOT_UNAVAILABLE') return onSlotTaken(message);
    setError(message);
    // FR-19: the stock changed in the meantime: show the new quantities.
    if (code === 'EQUIPMENT_UNAVAILABLE') setStockVersion((v) => v + 1);
  }

  return (
    <>
      <fieldset className={s.group}>
        <legend className={s.label}>Duration</legend>
        <div className={s.segmented}>
          {DURATIONS.map((minutes) => {
            const possible = fits(court, start, minutes);
            return (
              <label
                key={minutes}
                className={clsx(
                  s.segment,
                  duration === minutes && s.segmentOn,
                  !possible && s.segmentOff,
                )}
              >
                <input
                  type="radio"
                  name="duration"
                  className="visually-hidden"
                  value={minutes}
                  checked={duration === minutes}
                  disabled={!possible}
                  onChange={() => onDurationChange(minutes)}
                />
                {minutes} minutes
              </label>
            );
          })}
        </div>
        {!fits(court, start, DURATIONS[1]) && (
          <p className={s.hint}>
            {court.name} is not free for {DURATIONS[1]} minutes from {start}.
          </p>
        )}
      </fieldset>

      {catalogue.length > 0 && (
        <fieldset className={s.group}>
          <legend className={s.label}>Rent equipment</legend>
          <ul className={s.equipment}>
            {catalogue.map((type) => {
              const quantity = quantities[type.id] ?? 0;
              return (
                <li key={type.id} className={s.item}>
                  <span className={s.itemName}>
                    {type.name}
                    <span className={s.itemMeta}>
                      {euros(toCents(type.rentalPrice))} ·{' '}
                      {type.available > 0
                        ? `${type.available} left`
                        : 'none left'}
                    </span>
                  </span>
                  <span className={s.stepper}>
                    <button
                      type="button"
                      aria-label={`One ${type.name} less`}
                      disabled={quantity === 0}
                      onClick={() => setQuantity(type, quantity - 1)}
                    >
                      <Minus />
                    </button>
                    <input
                      type="number"
                      min="0"
                      max={type.available}
                      aria-label={`${type.name} quantity`}
                      value={quantity}
                      onChange={(e) =>
                        setQuantity(type, Number(e.target.value))
                      }
                    />
                    <button
                      type="button"
                      aria-label={`One more ${type.name}`}
                      disabled={quantity >= type.available}
                      onClick={() => setQuantity(type, quantity + 1)}
                    >
                      <Plus />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}

      <section className={s.bill} aria-label="Price">
        <p className={s.line}>
          <span>Court, {duration} minutes</span>
          <span>{priced ? euros(toCents(priced.price)) : '—'}</span>
        </p>
        {equipment > 0 && (
          <p className={s.line}>
            <span>Equipment</span>
            <span>{euros(equipment)}</span>
          </p>
        )}
        <p className={s.total}>
          <span className={s.totalLabel}>Total, paid at the club</span>
          <span className={s.totalValue} aria-live="polite">
            {total === null ? '—' : euros(total)}
          </span>
        </p>
      </section>

      {(error || quoteError) && (
        <p role="alert" className={s.alert}>
          {error || quoteError}
        </p>
      )}

      <button
        type="button"
        className={s.primary}
        disabled={!priced || sending}
        onClick={handleConfirm}
      >
        {sending ? 'Booking…' : 'Confirm the booking'}
      </button>
    </>
  );
}

BookingForm.propTypes = {
  date: PropTypes.string.isRequired,
  court: PropTypes.object.isRequired,
  start: PropTypes.string.isRequired,
  duration: PropTypes.number.isRequired,
  onDurationChange: PropTypes.func.isRequired,
  onBooked: PropTypes.func.isRequired,
  onSlotTaken: PropTypes.func.isRequired,
};

// The panel docked beside the grid. It explains the grid until a slot is
// chosen, asks a visitor to log in, and otherwise holds the booking form.
// After a booking it shows the confirmation (FR-30). Its heading is what it
// holds: the chosen slot, Booked, or "Your booking" while empty.
export default function BookingPanel({
  date,
  court,
  start,
  duration,
  user,
  authLoading,
  confirmed,
  notice,
  loginPath,
  onDurationChange,
  onBooked,
  onSlotTaken,
  onClear,
}) {
  let body;
  if (court && start) {
    body = (
      <>
        <SlotTitle
          court={court}
          date={date}
          start={start}
          duration={duration}
        />
        {user ? (
          <BookingForm
            key={`${court.id} ${date} ${start}`}
            date={date}
            court={court}
            start={start}
            duration={duration}
            onDurationChange={onDurationChange}
            onBooked={onBooked}
            onSlotTaken={onSlotTaken}
          />
        ) : authLoading ? (
          <p className={s.text}>Loading…</p>
        ) : (
          <div className={s.visitor}>
            <p className={s.text}>
              Log in to book {court.name} at {start}, rent equipment and see the
              price.
            </p>
            <Link className={s.primary} to="/login" state={{ from: loginPath }}>
              Log in
            </Link>
            <Link className={s.secondary} to="/register">
              Create an account
            </Link>
          </div>
        )}
        <button type="button" className={s.clear} onClick={onClear}>
          Choose another slot
        </button>
      </>
    );
  } else if (confirmed) {
    body = (
      <div className={s.done}>
        <h2 className={s.doneMark}>Booked</h2>
        <p role="status" className={s.text}>
          {confirmed.courtName}, {longDay(confirmed.date)}, {confirmed.start} to{' '}
          {confirmed.end}: {confirmed.totalPrice} EUR, to pay at the club.
        </p>
        {confirmed.equipment.length > 0 && (
          <p className={s.text}>
            Equipment:{' '}
            {confirmed.equipment
              .map((e) => `${e.quantity} × ${e.name}`)
              .join(', ')}
          </p>
        )}
        <Link className={s.secondary} to="/my-bookings">
          See my bookings
        </Link>
        <button type="button" className={s.clear} onClick={onClear}>
          Book another slot
        </button>
      </div>
    );
  } else {
    body = (
      <>
        <h2 className={s.title}>Your booking</h2>
        {notice && (
          <p role="alert" className={s.alert}>
            {notice}
          </p>
        )}
        <p className={s.text}>
          Pick a free slot in the table. The price and the equipment you can
          rent show up here.
        </p>
        <Legend />
      </>
    );
  }

  return (
    <aside className={s.panel} aria-label="Your booking">
      {body}
    </aside>
  );
}

BookingPanel.propTypes = {
  date: PropTypes.string.isRequired,
  court: PropTypes.shape({
    id: PropTypes.number.isRequired,
    name: PropTypes.string.isRequired,
    type: PropTypes.string,
    slots: PropTypes.array.isRequired,
  }),
  start: PropTypes.string,
  duration: PropTypes.number.isRequired,
  user: PropTypes.object,
  authLoading: PropTypes.bool,
  confirmed: PropTypes.shape({
    courtName: PropTypes.string.isRequired,
    date: PropTypes.string.isRequired,
    start: PropTypes.string.isRequired,
    end: PropTypes.string.isRequired,
    totalPrice: PropTypes.string.isRequired,
    equipment: PropTypes.array.isRequired,
  }),
  notice: PropTypes.string,
  loginPath: PropTypes.string.isRequired,
  onDurationChange: PropTypes.func.isRequired,
  onBooked: PropTypes.func.isRequired,
  onSlotTaken: PropTypes.func.isRequired,
  onClear: PropTypes.func.isRequired,
};
