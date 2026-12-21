import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import {
  Alert,
  Button,
  Field,
  Page,
  Section,
  Segmented,
} from '../components/ui';
import s from './StaffBooking.module.css';

const DURATIONS = [60, 90];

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

const fullName = (player) => `${player.firstName} ${player.lastName}`;

// Book a court for a player who calls or comes to the club (FR-16, BR-08,
// UC-08): the front desk finds a registered player by name, email or phone,
// or enters the name and phone number of a guest, then chooses the slot.
// The API applies the rules of a booking, except the limit of active
// bookings, and records who made the booking.
export default function StaffBooking() {
  const [who, setWho] = useState('player'); // 'player' or 'guest'
  const [search, setSearch] = useState('');
  const [results, setResults] = useState(null);
  const [player, setPlayer] = useState(null);
  const [guest, setGuest] = useState({ name: '', phone: '' });
  const [date, setDate] = useState('');
  const [grid, setGrid] = useState(null);
  const [courtId, setCourtId] = useState('');
  const [start, setStart] = useState('');
  const [duration, setDuration] = useState(60);
  const [error, setError] = useState('');
  const [booked, setBooked] = useState(null);
  // While a booking is sent, the button waits: no booking twice.
  const [sending, setSending] = useState(false);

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

  async function handleSearch(event) {
    event.preventDefault();
    const [data, searchError] = await callApi(
      `/api/users?search=${encodeURIComponent(search)}`,
    );
    setError(searchError ?? '');
    setResults(data);
  }

  async function handleBook(event) {
    event.preventDefault();
    if (sending) return;
    setBooked(null);
    setSending(true);
    const [data, bookError] = await callApi('/api/staff/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courtId: Number(courtId),
        date,
        start,
        duration: Number(duration),
        ...(who === 'player' ? { playerId: player?.id } : { guest }),
      }),
    });
    setSending(false);
    setError(bookError ?? '');
    if (!data) return;
    setBooked(data);
    setStart('');
  }

  return (
    <Page title="Book for a player" className={s.page}>
      <div className={s.layout}>
        <Section title="Player or guest">
          <Segmented
            legend="Who plays"
            hideLegend
            name="who"
            value={who}
            onChange={setWho}
            options={[
              { value: 'player', label: 'Registered player' },
              { value: 'guest', label: 'Guest' },
            ]}
          />

          {who === 'player' ? (
            <>
              <form onSubmit={handleSearch} className={s.search}>
                <Field
                  label="Name, email or phone"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  required
                />
                <Button type="submit" variant="secondary">
                  Search
                </Button>
              </form>
              {results?.length === 0 && (
                <p className={s.note}>No player found.</p>
              )}
              {results?.length > 0 && (
                <ul aria-label="Players found" className={s.results}>
                  {results.map((p) => (
                    <li
                      key={p.id}
                      className={player?.id === p.id ? s.chosen : undefined}
                    >
                      <span className={s.person}>
                        {`${fullName(p)}, ${p.email}, ${p.phone}`}
                      </span>{' '}
                      <Button
                        variant="secondary"
                        size="small"
                        onClick={() => setPlayer(p)}
                      >
                        Choose {fullName(p)}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              <p className={player ? s.for : s.note}>
                {player
                  ? `Booking for: ${fullName(player)}, ${player.email}`
                  : 'No player chosen yet.'}
              </p>
            </>
          ) : (
            <div className={s.pair}>
              <Field
                label="Guest name"
                value={guest.name}
                onChange={(e) => setGuest({ ...guest, name: e.target.value })}
              />
              <Field
                label="Guest phone"
                type="tel"
                value={guest.phone}
                onChange={(e) => setGuest({ ...guest, phone: e.target.value })}
              />
            </div>
          )}
        </Section>

        <Section title="Slot" className={s.slot}>
          <form onSubmit={handleBook} className={s.form}>
            <Field
              label="Day"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
            <div className={s.pair}>
              <Field
                as="select"
                label="Court"
                value={courtId}
                onChange={(e) => setCourtId(e.target.value)}
                required
              >
                <option value="">Choose a court</option>
                {grid?.courts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Field>
              <Field
                as="select"
                label="Start time"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                required
              >
                <option value="">Choose a time</option>
                {freeTimes.map((time) => (
                  <option key={time} value={time}>
                    {time}
                  </option>
                ))}
              </Field>
            </div>
            <Segmented
              legend="Duration"
              name="duration"
              plain
              value={Number(duration)}
              onChange={setDuration}
              options={DURATIONS.map((minutes) => ({
                value: minutes,
                label: `${minutes} minutes`,
              }))}
            />
            {error && <Alert>{error}</Alert>}
            {booked && (
              <Alert tone="success">
                {`Booking created: ${booked.courtName}, ${booked.date}, ` +
                  `${booked.start} to ${booked.end}, for ` +
                  `${booked.player ? fullName(booked.player) : booked.guest.name}. ` +
                  `Price: ${booked.totalPrice} EUR.`}{' '}
                <Link to={`/staff/bookings/${booked.id}`}>See the booking</Link>
              </Alert>
            )}
            <Button type="submit" disabled={sending} className={s.submit}>
              Book
            </Button>
          </form>
        </Section>
      </div>
      <Link to="/staff/planning" className={s.back}>
        Back to the planning
      </Link>
    </Page>
  );
}
