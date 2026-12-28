import { Link, useParams } from 'react-router';
import useApi from '../hooks/useApi.js';
import { Alert, Page, Table } from '../components/ui';
import s from './RentalHistory.module.css';

const CONDITION_LABELS = { OK: 'OK', DAMAGED: 'Damaged', MISSING: 'Missing' };

// "2026-11-25T17:55" -> "2026-11-25 17:55"
const showTime = (local) => (local ? local.replace('T', ' ') : '');

// The rentals, most recent first. who: shows the player or the item.
function RentalsTable({ rentals, who }) {
  if (rentals.length === 0) return <p className={s.note}>No rental yet.</p>;
  return (
    <Table stacked>
      <thead>
        <tr>
          <th scope="col">Booking</th>
          <th scope="col">{who === 'player' ? 'Player' : 'Item'}</th>
          <th scope="col">Picked up</th>
          <th scope="col">Returned</th>
          <th scope="col">Condition</th>
          <th scope="col" data-align="end">
            Fee
          </th>
        </tr>
      </thead>
      <tbody>
        {rentals.map((rental) => (
          <tr key={rental.id}>
            <td>
              <Link
                to={`/staff/bookings/${rental.bookingId}`}
                className={s.link}
              >
                {`${rental.date} ${rental.start}, ${rental.courtName}`}
              </Link>
            </td>
            <td data-label={who === 'player' ? 'Player' : 'Item'}>
              {who === 'player' && rental.playerId && (
                <Link
                  to={`/admin/players/${rental.playerId}/rentals`}
                  className={s.link}
                >
                  {rental.player}
                </Link>
              )}
              {who === 'player' &&
                !rental.playerId &&
                `Guest: ${rental.player}`}
              {who === 'item' && `${rental.code} (${rental.typeName})`}
            </td>
            <td data-label="Picked up" className={s.nowrap}>
              {showTime(rental.pickedUpAt)}
            </td>
            <td
              data-label="Returned"
              className={rental.returnedAt ? s.nowrap : s.out}
            >
              {showTime(rental.returnedAt) || 'Not returned'}
            </td>
            <td
              data-label="Condition"
              className={rental.incident ? s.incident : undefined}
            >
              {CONDITION_LABELS[rental.returnCondition] ?? ''}
              {rental.incident && ' (incident)'}
            </td>
            <td data-label="Fee" data-align="end" className={s.nowrap}>
              {Number(rental.feeCharged) > 0 ? `${rental.feeCharged} EUR` : ''}
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

function HistoryPage({ error, title, children }) {
  return (
    <Page title="Rental history" className={s.page}>
      {error && <Alert>{error}</Alert>}
      {!error && !title && <p className={s.note}>Loading…</p>}
      {title && <h2 className={s.title}>{title}</h2>}
      {children}
    </Page>
  );
}

// Rental history of one item, for the equipment manager (FR-23).
export function ItemHistory() {
  const { id } = useParams();
  const { data, error } = useApi(`/api/admin/equipment-items/${id}/history`);
  return (
    <HistoryPage
      error={error}
      title={data && `${data.item.code} (${data.item.typeName})`}
    >
      {data && (
        <>
          <RentalsTable rentals={data.rentals} who="player" />
          <Link to="/admin/equipment" className={s.back}>
            Back to the inventory
          </Link>
        </>
      )}
    </HistoryPage>
  );
}

// Rental history of one player, with the incidents, for the equipment manager
// (FR-22, FR-23).
export function PlayerHistory() {
  const { id } = useParams();
  const { data, error } = useApi(`/api/admin/players/${id}/rentals`);
  const incidents = data?.rentals.filter((r) => r.incident).length;
  return (
    <HistoryPage
      error={error}
      title={data && `${data.player.firstName} ${data.player.lastName}`}
    >
      {data && (
        <>
          <p className={s.count}>
            {`${data.rentals.length} rental(s), ${incidents} incident(s)`}
          </p>
          <RentalsTable rentals={data.rentals} who="item" />
        </>
      )}
    </HistoryPage>
  );
}
