import { useEffect, useState } from 'react';
import { Link } from 'react-router';

const PARTS = [
  { key: 'overall', label: 'Overall' },
  { key: 'peak', label: 'Peak' },
  { key: 'offPeak', label: 'Off-peak' },
];

const hours = (minutes) => `${minutes / 60} h`;

// The occupancy rate of one court for one part of the day: a bar, the rate
// and the hours behind it.
function Rate({ label, value }) {
  if (value.rate === null) return <>No open hour</>;
  return (
    <>
      <meter
        aria-label={label}
        min="0"
        max="100"
        value={value.rate}
        title={`${value.rate} %`}
      />{' '}
      {`${value.rate} % (${hours(value.bookedMinutes)} of ${hours(value.openMinutes)})`}
    </>
  );
}

function OccupancyRow({ court }) {
  return (
    <tr>
      <th scope="row">{court.name}</th>
      {PARTS.map((part) => (
        <td key={part.key}>
          <Rate
            label={`${court.name}, ${part.label.toLowerCase()}`}
            value={court.occupancy[part.key]}
          />
        </td>
      ))}
    </tr>
  );
}

// Dashboard of the administrator (FR-28, UC-17): occupancy per court,
// bookings, cancellations, rentals, incidents and revenue of a period.
// Without a period, the API gives the last 30 days.
export default function Dashboard() {
  const [query, setQuery] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/dashboard${query}`)
      .then(async (res) => {
        const body = await res.json();
        if (cancelled) return;
        if (res.ok) {
          setData(body);
          setFrom(body.from);
          setTo(body.to);
          setError('');
        } else {
          setData(null);
          setError(body.error.message);
        }
      })
      .catch(() => {
        if (!cancelled) setError('Could not reach the server, try again later');
      });
    return () => {
      cancelled = true;
    };
  }, [query]);

  function handleSubmit(event) {
    event.preventDefault();
    setQuery(`?from=${from}&to=${to}`);
  }

  return (
    <main>
      <h1>Dashboard</h1>
      <form aria-label="Period" onSubmit={handleSubmit}>
        <label>
          From{' '}
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            required
          />
        </label>{' '}
        <label>
          To{' '}
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            required
          />
        </label>{' '}
        <button type="submit">Show the period</button>
      </form>

      {error && <p role="alert">{error}</p>}
      {!data && !error && <p>Loading…</p>}

      {data && (
        <>
          <section aria-label="Occupancy">
            <h2>Occupancy</h2>
            <table>
              <caption>{`From ${data.from} to ${data.to}`}</caption>
              <thead>
                <tr>
                  <th scope="col">Court</th>
                  {PARTS.map((part) => (
                    <th key={part.key} scope="col">
                      {part.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.courts.map((court) => (
                  <OccupancyRow key={court.id} court={court} />
                ))}
              </tbody>
            </table>
          </section>

          <section aria-label="Activity">
            <h2>Activity</h2>
            <ul>
              <li>Bookings: {data.bookings}</li>
              <li>Cancellations: {data.cancellations}</li>
              <li>Items rented: {data.rentals}</li>
              <li>Incidents (damaged or missing items): {data.incidents}</li>
              <li>
                {`Revenue: ${data.revenue.total} EUR (${data.revenue.paid} EUR already paid)`}
              </li>
            </ul>
          </section>
        </>
      )}

      <p>
        <Link to="/">Back to the home page</Link>
      </p>
    </main>
  );
}
