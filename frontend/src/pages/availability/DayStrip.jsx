import PropTypes from 'prop-types';
import clsx from 'clsx';
import { shortDay } from './grid.js';
import s from './DayStrip.module.css';

// The 15 days a player can book (RULE-03), one button each. The chosen day
// is pressed; the first one is labelled Today.
export default function DayStrip({ days, value, onChange }) {
  return (
    <nav aria-label="Choose a day" className={s.strip}>
      {days.map((day, i) => {
        const { weekday, date } = shortDay(day);
        return (
          <button
            key={day}
            type="button"
            className={clsx(s.day, day === value && s.on)}
            aria-pressed={day === value}
            onClick={() => onChange(day)}
          >
            <span className={s.weekday}>{i === 0 ? 'Today' : weekday}</span>
            <span className={s.date}>{date}</span>
          </button>
        );
      })}
    </nav>
  );
}

DayStrip.propTypes = {
  days: PropTypes.arrayOf(PropTypes.string).isRequired,
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
};
