import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';

const CONDITION_LABELS = { OK: 'OK', DAMAGED: 'Damaged', MISSING: 'Missing' };

// "2026-11-25T17:55" -> "2026-11-25 17:55"
const showTime = (local) => (local ? local.replace('T', ' ') : '');

// Loads a history; returns { data, error }.
function useHistory(url) {
  const [state, setState] = useState({ data: null, error: '' });
  useEffect(() => {
    let cancelled = false;
    const show = (next) => !cancelled && setState(next);
    fetch(url)
      .then(async (res) => {
        const body = await res.json();
        show(
          res.ok
            ? { data: body, error: '' }
            : { data: null, error: body.error.message },
        );
      })
      .catch(() =>
        show({
          data: null,
          error: 'Could not reach the server, try again later',
        }),
      );
    return () => {
      cancelled = true;
    };
  }, [url]);
  return state;
}

// The rentals, most recent first. who: shows the player or the item.
function RentalsTable({ rentals, who }) {
  if (rentals.length === 0) return <p>No rental yet.</p>;
  return (
    <table>
      <thead>
        <tr>
          <th scope="col">Booking</th>
          <th scope="col">{who === 'player' ? 'Player' : 'Item'}</th>
          <th scope="col">Picked up</th>
          <th scope="col">Returned</th>
          <th scope="col">Condition</th>
          <th scope="col">Fee</th>
        </tr>
      </thead>
      <tbody>
        {rentals.map((rental) => (
          <tr key={rental.id}>
            <td>
              <Link to={`/staff/bookings/${rental.bookingId}`}>
                {`${rental.date} ${rental.start}, ${rental.courtName}`}
              </Link>
            </td>
            <td>
              {who === 'player' && rental.playerId && (
                <Link to={`/admin/players/${rental.playerId}/rentals`}>
                  {rental.player}
                </Link>
              )}
              {who === 'player' &&
                !rental.playerId &&
                `Guest: ${rental.player}`}
              {who === 'item' && `${rental.code} (${rental.typeName})`}
            </td>
            <td>{showTime(rental.pickedUpAt)}</td>
            <td>{showTime(rental.returnedAt) || 'Not returned'}</td>
            <td>
              {CONDITION_LABELS[rental.returnCondition] ?? ''}
              {rental.incident && ' (incident)'}
            </td>
            <td>
              {Number(rental.feeCharged) > 0 ? `${rental.feeCharged} EUR` : ''}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function HistoryPage({ error, title, children }) {
  return (
    <main>
      <h1>Rental history</h1>
      {error && <p role="alert">{error}</p>}
      {!error && !title && <p>Loading…</p>}
      {title && <h2>{title}</h2>}
      {children}
      <p>
        <Link to="/">Back to the home page</Link>
      </p>
    </main>
  );
}

// Rental history of one item, for the equipment manager (FR-23).
export function ItemHistory() {
  const { id } = useParams();
  const { data, error } = useHistory(
    `/api/admin/equipment-items/${id}/history`,
  );
  return (
    <HistoryPage
      error={error}
      title={data && `${data.item.code} (${data.item.typeName})`}
    >
      {data && (
        <>
          <RentalsTable rentals={data.rentals} who="player" />
          <p>
            <Link to="/admin/equipment">Back to the inventory</Link>
          </p>
        </>
      )}
    </HistoryPage>
  );
}

// Rental history of one player, with the incidents, for the equipment manager
// (FR-22, FR-23).
export function PlayerHistory() {
  const { id } = useParams();
  const { data, error } = useHistory(`/api/admin/players/${id}/rentals`);
  const incidents = data?.rentals.filter((r) => r.incident).length;
  return (
    <HistoryPage
      error={error}
      title={data && `${data.player.firstName} ${data.player.lastName}`}
    >
      {data && (
        <>
          <p>{`${data.rentals.length} rental(s), ${incidents} incident(s)`}</p>
          <RentalsTable rentals={data.rentals} who="item" />
        </>
      )}
    </HistoryPage>
  );
}
