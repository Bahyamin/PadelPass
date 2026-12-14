import { useState } from 'react';
import PropTypes from 'prop-types';
import { useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthContext.jsx';
import BookingPanel from './availability/BookingPanel.jsx';
import DayStrip from './availability/DayStrip.jsx';
import SlotGrid from './availability/SlotGrid.jsx';
import useDayGrid from './availability/useDayGrid.js';
import {
  DURATIONS,
  canStart,
  firstFreeTime,
  freeCourts,
  longDay,
  nextDays,
} from './availability/grid.js';
import s from './Availability.module.css';

const courtsWord = (n) => (n === 1 ? 'court' : 'courts');

// The headline of the board: the hour the player cares about, and how many
// courts are free then. With no slot chosen yet, the next free hour.
function HourHeadline({ grid, start }) {
  if (grid.slots.length === 0) {
    return (
      <div className={s.headline}>
        <h2 className={s.hour}>Closed</h2>
        <p className={s.dek}>The club is closed on {longDay(grid.date)}.</p>
      </div>
    );
  }
  const hour = start ?? firstFreeTime(grid);
  if (!hour) {
    return (
      <div className={s.headline}>
        <h2 className={s.hour}>Fully booked</h2>
        <p className={s.dek}>
          No court is free on {longDay(grid.date)}. Try another day.
        </p>
      </div>
    );
  }
  const free = freeCourts(grid, hour);
  return (
    <div className={s.headline}>
      <h2 className={s.hour}>
        {hour} <span className={s.dash}>—</span>{' '}
        <em className={s.count}>
          {free} {courtsWord(free)}
        </em>{' '}
        free
      </h2>
      <p className={s.dek}>
        <strong>{longDay(grid.date)}</strong>
        {start ? 'Your chosen time' : 'Next free time'}
      </p>
    </div>
  );
}

HourHeadline.propTypes = {
  grid: PropTypes.shape({
    date: PropTypes.string.isRequired,
    slots: PropTypes.array.isRequired,
    courts: PropTypes.array.isRequired,
  }).isRequired,
  start: PropTypes.string,
};

// Rows shown while the first grid of a day loads, at the size of the real
// table, so nothing moves when it arrives.
function GridSkeleton() {
  return (
    <div className={s.skeleton} aria-busy="true">
      <p className="visually-hidden">Loading the courts…</p>
      {Array.from({ length: 12 }, (_, i) => (
        <span key={i} className={s.skeletonRow} />
      ))}
    </div>
  );
}

// Book a court (FR-08 to FR-11, UC-03, UC-04, UC-05): the courts of a day
// by 30-minute slots, and the booking panel beside them. The chosen day and
// slot live in the URL (?date=&courtId=&start=), so a visitor who logs in
// comes back to the same slot.
export default function Availability() {
  const days = nextDays();
  const [params, setParams] = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const day = days.includes(params.get('date')) ? params.get('date') : days[0];
  const nextDay = days[days.indexOf(day) + 1];
  const { grid, loading, error, reload } = useDayGrid(day, nextDay);
  const [duration, setDuration] = useState(DURATIONS[0]);
  const [confirmed, setConfirmed] = useState(null);
  const [notice, setNotice] = useState('');

  // The chosen slot, only while it can still be booked.
  const court = grid?.courts.find(
    (c) => String(c.id) === params.get('courtId'),
  );
  const start = params.get('start');
  const chosen = court && start && canStart(court, start);
  const selection = chosen ? { courtId: court.id, start } : null;

  const show = (next) => setParams(next, { replace: true });

  function chooseDay(next) {
    setConfirmed(null);
    setNotice('');
    show({ date: next });
  }

  function chooseSlot(nextCourt, time) {
    setConfirmed(null);
    setNotice('');
    if (selection?.courtId === nextCourt.id && selection.start === time) {
      show({ date: day });
      return;
    }
    setDuration(DURATIONS[0]);
    show({ date: day, courtId: String(nextCourt.id), start: time });
  }

  function clear() {
    setConfirmed(null);
    setNotice('');
    show({ date: day });
  }

  function booked(booking) {
    setConfirmed(booking);
    show({ date: day });
    reload();
  }

  function slotTaken(message) {
    setNotice(message);
    show({ date: day });
    reload();
  }

  const loginPath = `/book?${new URLSearchParams(
    selection
      ? { date: day, courtId: String(selection.courtId), start }
      : { date: day },
  )}`;

  return (
    <main className={s.page}>
      <div className={s.band}>
        <h1 className={s.bandTitle}>Court availability</h1>
      </div>
      <div className={s.layout}>
        <section className={s.board} aria-label="Courts of the day">
          <DayStrip days={days} value={day} onChange={chooseDay} />
          {grid ? (
            <HourHeadline grid={grid} start={selection?.start} />
          ) : (
            <div className={s.headline}>
              <h2 className={s.hour}>{error ? 'Unavailable' : '…'}</h2>
              <p className={s.dek}>{longDay(day)}</p>
            </div>
          )}
          {error && (
            <p role="alert" className={s.alert}>
              {error}
            </p>
          )}
          {grid && grid.slots.length > 0 && (
            <SlotGrid
              grid={grid}
              selection={selection}
              duration={duration}
              onSelect={chooseSlot}
            />
          )}
          {!grid && loading && <GridSkeleton />}
        </section>
        <BookingPanel
          date={day}
          court={chosen ? court : null}
          start={chosen ? start : null}
          duration={duration}
          user={user}
          authLoading={authLoading}
          confirmed={confirmed}
          notice={notice}
          loginPath={loginPath}
          onDurationChange={setDuration}
          onBooked={booked}
          onSlotTaken={slotTaken}
          onClear={clear}
        />
      </div>
    </main>
  );
}
