import { useState } from 'react';
import useApi from '../hooks/useApi.js';
import { Alert, Button, Field, Page, Section } from '../components/ui';
import s from './Dashboard.module.css';

const PARTS = [
  { key: 'overall', label: 'Overall' },
  { key: 'peak', label: 'Peak' },
  { key: 'offPeak', label: 'Off-peak' },
];

const hours = (minutes) => `${minutes / 60} h`;

// The occupancy rate of one court for one part of the day: a bar, the rate
// and the hours behind it.
function Rate({ label, value }) {
  if (value.rate === null) return <span className={s.none}>No open hour</span>;
  return (
    <span className={s.rate}>
      <meter
        aria-label={label}
        min="0"
        max="100"
        value={value.rate}
        title={`${value.rate} %`}
        className={s.meter}
      />{' '}
      <span className={s.figure}>
        <strong>{value.rate} %</strong>
        {` (${hours(value.bookedMinutes)} of ${hours(value.openMinutes)})`}
      </span>
    </span>
  );
}

function OccupancyRow({ court }) {
  return (
    <tr>
      <th scope="row" className={s.court}>
        {court.name}
      </th>
      {PARTS.map((part) => (
        <td key={part.key} data-label={part.label}>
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
  const { data, error } = useApi(`/api/admin/dashboard${query}`);
  // The days typed by the administrator; until then, those of the answer.
  const [period, setPeriod] = useState({});
  const from = period.from ?? data?.from ?? '';
  const to = period.to ?? data?.to ?? '';

  function handleSubmit(event) {
    event.preventDefault();
    setQuery(`?from=${from}&to=${to}`);
  }

  return (
    <Page title="Dashboard" className={s.page}>
      <form aria-label="Period" onSubmit={handleSubmit} className={s.period}>
        <Field
          label="From"
          type="date"
          value={from}
          onChange={(e) => setPeriod({ ...period, from: e.target.value })}
          required
        />
        <Field
          label="To"
          type="date"
          value={to}
          onChange={(e) => setPeriod({ ...period, to: e.target.value })}
          required
        />
        <Button type="submit" variant="secondary">
          Show the period
        </Button>
      </form>

      {error && <Alert>{error}</Alert>}
      {!data && !error && <p className={s.note}>Loading…</p>}

      {data && (
        <>
          <Section title="Activity">
            <dl className={s.figures}>
              <div className={s.hero}>
                <dt>Revenue</dt>
                <dd>{data.revenue.total} EUR</dd>
                <dd className={s.sub}>{data.revenue.paid} EUR already paid</dd>
              </div>
              <div>
                <dt>Bookings</dt>
                <dd>{data.bookings}</dd>
              </div>
              <div>
                <dt>Cancellations</dt>
                <dd>{data.cancellations}</dd>
              </div>
              <div>
                <dt>Items rented</dt>
                <dd>{data.rentals}</dd>
              </div>
              <div>
                <dt>Incidents</dt>
                <dd>{data.incidents}</dd>
                <dd className={s.sub}>damaged or missing items</dd>
              </div>
            </dl>
          </Section>

          <Section title="Occupancy">
            <div className={s.scroll}>
              <table className={s.table}>
                <caption className={s.caption}>
                  {`From ${data.from} to ${data.to}`}
                </caption>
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
            </div>
          </Section>
        </>
      )}
    </Page>
  );
}
