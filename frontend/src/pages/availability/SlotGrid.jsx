import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import clsx from 'clsx';
import {
  COURT_TYPES,
  canStart,
  firstUpcomingTime,
  freeCourts,
  longDay,
} from './grid.js';
import s from './SlotGrid.module.css';

const STATUS_LABELS = {
  BOOKED: 'Booked',
  CLOSED: 'Closed',
  PAST: 'Past',
};

const SLOT_MINUTES = 30;

// Moves from cell (row, col) in a direction to the next cell that can start
// a booking, or returns null at the edge.
function nextCell(bookable, row, col, key) {
  const rows = bookable.length;
  const cols = bookable[0]?.length ?? 0;
  const step = {
    ArrowDown: [1, 0],
    ArrowUp: [-1, 0],
    ArrowRight: [0, 1],
    ArrowLeft: [0, -1],
  }[key];
  if (!step) return null;
  let [r, c] = [row + step[0], col + step[1]];
  while (r >= 0 && r < rows && c >= 0 && c < cols) {
    if (bookable[r][c]) return [r, c];
    [r, c] = [r + step[0], c + step[1]];
  }
  return null;
}

// The availability of one day, set like a results table: times down, courts
// across (FR-08). Every cell says its status in words, so the grid never
// relies on colour alone (SDD 11). A cell that can start a booking is a
// button; the arrow keys move between those buttons.
export default function SlotGrid({ grid, selection, duration, onSelect }) {
  const scroller = useRef(null);
  const cells = useRef(new Map());
  const [active, setActive] = useState(null);
  const { courts, slots } = grid;

  const bookable = slots.map((time) => courts.map((c) => canStart(c, time)));
  const selRow = selection ? slots.indexOf(selection.start) : -1;
  const selCol = selection
    ? courts.findIndex((c) => c.id === selection.courtId)
    : -1;
  const spanRows = selection ? duration / SLOT_MINUTES : 0;

  // The one cell reachable with Tab: the last focused, else the selected,
  // else the first one that can be booked.
  const firstFree = (() => {
    for (let r = 0; r < slots.length; r++)
      for (let c = 0; c < courts.length; c++) if (bookable[r][c]) return [r, c];
    return null;
  })();
  const tabStop =
    active && bookable[active[0]]?.[active[1]]
      ? active
      : selRow >= 0 && selCol >= 0
        ? [selRow, selCol]
        : firstFree;

  // On a new day, open the table at the first hour that is not past (or at
  // the chosen slot), so the evening is in view without scrolling.
  const focusTime = selection?.start ?? firstUpcomingTime(grid);
  useEffect(() => {
    const box = scroller.current;
    const row = box?.querySelector(`[data-time="${focusTime}"]`);
    if (!box || !row) return;
    const head = box.querySelector('thead');
    box.scrollTop = row.offsetTop - (head?.offsetHeight ?? 0) - 8;
    // Only when the day changes: picking a slot must not move the table.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grid.date]);

  function handleKey(event, row, col) {
    const next = nextCell(bookable, row, col, event.key);
    if (!next) return;
    event.preventDefault();
    setActive(next);
    cells.current.get(next.join('-'))?.focus();
  }

  return (
    <div className={s.scroller} ref={scroller}>
      <table className={s.table}>
        <caption className="visually-hidden">
          Availability on {longDay(grid.date)}
        </caption>
        <thead>
          <tr>
            <th scope="col" className={s.timeHead}>
              Time
            </th>
            <th scope="col" className={s.rampHead}>
              Free
            </th>
            {courts.map((court) => (
              <th key={court.id} scope="col" className={s.courtHead}>
                {court.name}{' '}
                <span className={s.courtType}>
                  {COURT_TYPES[court.type] ?? ''}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {slots.map((time, row) => {
            const free = freeCourts(grid, time);
            const past = courts.every((c) => c.slots[row]?.status === 'PAST');
            return (
              <tr
                key={time}
                data-time={time}
                className={clsx(
                  past && s.past,
                  row === selRow && s.hot,
                  time.endsWith(':00') && s.hour,
                )}
              >
                <th scope="row" className={s.time}>
                  {time}
                </th>
                <td className={s.ramp}>
                  <span className={s.bars} aria-hidden="true">
                    {courts.map((c, i) => (
                      <i key={c.id} className={clsx(i < free && s.lit)} />
                    ))}
                  </span>
                  <span className="visually-hidden">
                    {free} of {courts.length} courts free
                  </span>
                </td>
                {courts.map((court, col) => {
                  const slot = court.slots[row];
                  const isStart = row === selRow && col === selCol;
                  const inSpan =
                    col === selCol && row > selRow && row < selRow + spanRows;
                  if (bookable[row][col]) {
                    const isTab = tabStop?.[0] === row && tabStop?.[1] === col;
                    return (
                      <td key={court.id} className={s.cell}>
                        <button
                          type="button"
                          ref={(el) => {
                            if (el) cells.current.set(`${row}-${col}`, el);
                            else cells.current.delete(`${row}-${col}`);
                          }}
                          className={clsx(
                            s.slot,
                            s.free,
                            isStart && s.selected,
                            inSpan && s.span,
                          )}
                          aria-pressed={isStart}
                          aria-label={`${court.name} at ${time}, free`}
                          tabIndex={isTab ? 0 : -1}
                          onFocus={() => setActive([row, col])}
                          onKeyDown={(e) => handleKey(e, row, col)}
                          onClick={() => onSelect(court, time)}
                        >
                          {isStart ? 'Selected' : 'Free'}
                        </button>
                      </td>
                    );
                  }
                  if (slot.status === 'FREE') {
                    return (
                      <td key={court.id} className={s.cell}>
                        <span
                          className={clsx(s.slot, s.short, inSpan && s.span)}
                        >
                          30 min
                          <span className="visually-hidden">
                            {' '}
                            free, too short to book
                          </span>
                        </span>
                      </td>
                    );
                  }
                  return (
                    <td key={court.id} className={s.cell}>
                      <span
                        className={clsx(s.slot, s[slot.status.toLowerCase()])}
                      >
                        {STATUS_LABELS[slot.status] ?? slot.status}
                      </span>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const slotShape = PropTypes.shape({
  time: PropTypes.string.isRequired,
  status: PropTypes.oneOf(['FREE', 'BOOKED', 'CLOSED', 'PAST']).isRequired,
});

SlotGrid.propTypes = {
  grid: PropTypes.shape({
    date: PropTypes.string.isRequired,
    slots: PropTypes.arrayOf(PropTypes.string).isRequired,
    courts: PropTypes.arrayOf(
      PropTypes.shape({
        id: PropTypes.number.isRequired,
        name: PropTypes.string.isRequired,
        type: PropTypes.string,
        slots: PropTypes.arrayOf(slotShape).isRequired,
      }),
    ).isRequired,
  }).isRequired,
  selection: PropTypes.shape({
    courtId: PropTypes.number.isRequired,
    start: PropTypes.string.isRequired,
  }),
  duration: PropTypes.number.isRequired,
  onSelect: PropTypes.func.isRequired,
};
