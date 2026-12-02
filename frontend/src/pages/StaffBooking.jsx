import { useEffect, useState } from 'react';
import { Link } from 'react-router';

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
    setBooked(null);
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
    setError(bookError ?? '');
    if (!data) return;
    setBooked(data);
    setStart('');
  }

  return (
    <main>
      <h1>Book for a player</h1>

      <section aria-label="Player or guest">
        <h2>Player or guest</h2>
        <p>
          <label>
            <input
              type="radio"
              name="who"
              checked={who === 'player'}
              onChange={() => setWho('player')}
            />{' '}
            Registered player
          </label>{' '}
          <label>
            <input
              type="radio"
              name="who"
              checked={who === 'guest'}
              onChange={() => setWho('guest')}
            />{' '}
            Guest
          </label>
        </p>

        {who === 'player' ? (
          <>
            <form onSubmit={handleSearch}>
              <label>
                Name, email or phone{' '}
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  required
                />
              </label>{' '}
              <button type="submit">Search</button>
            </form>
            {results?.length === 0 && <p>No player found.</p>}
            {results?.length > 0 && (
              <ul aria-label="Players found">
                {results.map((p) => (
                  <li key={p.id}>
                    {`${fullName(p)}, ${p.email}, ${p.phone}`}{' '}
                    <button type="button" onClick={() => setPlayer(p)}>
                      Choose {fullName(p)}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p>
              {player
                ? `Booking for: ${fullName(player)}, ${player.email}`
                : 'No player chosen yet.'}
            </p>
          </>
        ) : (
          <p>
            <label>
              Guest name{' '}
              <input
                value={guest.name}
                onChange={(e) => setGuest({ ...guest, name: e.target.value })}
              />
            </label>{' '}
            <label>
              Guest phone{' '}
              <input
                type="tel"
                value={guest.phone}
                onChange={(e) => setGuest({ ...guest, phone: e.target.value })}
              />
            </label>
          </p>
        )}
      </section>

      <section aria-label="Slot">
        <h2>Slot</h2>
        <form onSubmit={handleBook}>
          <p>
            <label>
              Day{' '}
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </label>
          </p>
          <p>
            <label>
              Court{' '}
              <select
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
              </select>
            </label>
          </p>
          <p>
            <label>
              Start time{' '}
              <select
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
              </select>
            </label>
          </p>
          <fieldset>
            <legend>Duration</legend>
            {DURATIONS.map((minutes) => (
              <label key={minutes}>
                <input
                  type="radio"
                  name="duration"
                  value={minutes}
                  checked={Number(duration) === minutes}
                  onChange={(e) => setDuration(e.target.value)}
                />{' '}
                {minutes} minutes{' '}
              </label>
            ))}
          </fieldset>
          <button type="submit">Book</button>
        </form>
      </section>

      {error && <p role="alert">{error}</p>}
      {booked && (
        <p role="status">
          {`Booking created: ${booked.courtName}, ${booked.date}, ` +
            `${booked.start} to ${booked.end}, for ` +
            `${booked.player ? fullName(booked.player) : booked.guest.name}. ` +
            `Price: ${booked.totalPrice} EUR.`}{' '}
          <Link to={`/staff/bookings/${booked.id}`}>See the booking</Link>
        </p>
      )}
      <p>
        <Link to="/staff/planning">Back to the planning</Link>
      </p>
    </main>
  );
}
