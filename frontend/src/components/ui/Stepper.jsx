import PropTypes from 'prop-types';
import s from './Stepper.module.css';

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

// A quantity between 0 and `max`: minus, the number (typed in, kept within
// the bounds) and plus. `name` names the three controls for screen readers:
// "One Racket less", "Racket quantity", "One more Racket".
export default function Stepper({ name, value, max, onChange, disabled }) {
  const set = (next) => onChange(Math.max(0, Math.min(max, next || 0)));
  return (
    <span className={s.stepper}>
      <button
        type="button"
        aria-label={`One ${name} less`}
        disabled={disabled || value <= 0}
        onClick={() => set(value - 1)}
      >
        <Minus />
      </button>
      <input
        type="number"
        min="0"
        max={max}
        aria-label={`${name} quantity`}
        value={value}
        disabled={disabled}
        onChange={(e) => set(Number(e.target.value))}
      />
      <button
        type="button"
        aria-label={`One more ${name}`}
        disabled={disabled || value >= max}
        onClick={() => set(value + 1)}
      >
        <Plus />
      </button>
    </span>
  );
}

Stepper.propTypes = {
  name: PropTypes.string.isRequired,
  value: PropTypes.number.isRequired,
  max: PropTypes.number.isRequired,
  onChange: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
};
