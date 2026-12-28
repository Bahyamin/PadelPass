import PropTypes from 'prop-types';
import clsx from 'clsx';
import s from './Segmented.module.css';

// A choice between a few options, shown side by side in one bordered strip
// (radio buttons underneath). The chosen one inverts to ink; an impossible
// one is hatched and disabled, and `hint` says why under the strip.
// In a form of fields, `plain` gives the legend the look of a field label;
// `hideLegend` keeps it for screen readers only, when a heading says it.
export default function Segmented({
  legend,
  name,
  options,
  value,
  onChange,
  hint,
  plain = false,
  hideLegend = false,
  className,
}) {
  return (
    <fieldset className={clsx(s.group, className)}>
      <legend
        className={clsx(
          s.legend,
          plain && s.plain,
          hideLegend && 'visually-hidden',
        )}
      >
        {legend}
      </legend>
      <div className={s.segmented}>
        {options.map((option) => (
          <label
            key={option.value}
            className={clsx(
              s.segment,
              value === option.value && s.on,
              option.disabled && s.off,
            )}
          >
            <input
              type="radio"
              name={name}
              className="visually-hidden"
              value={option.value}
              checked={value === option.value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
      {hint && <p className={s.hint}>{hint}</p>}
    </fieldset>
  );
}

Segmented.propTypes = {
  legend: PropTypes.string.isRequired,
  name: PropTypes.string.isRequired,
  options: PropTypes.arrayOf(
    PropTypes.shape({
      value: PropTypes.oneOfType([PropTypes.string, PropTypes.number])
        .isRequired,
      label: PropTypes.string.isRequired,
      disabled: PropTypes.bool,
    }),
  ).isRequired,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onChange: PropTypes.func.isRequired,
  hint: PropTypes.node,
  plain: PropTypes.bool,
  hideLegend: PropTypes.bool,
  className: PropTypes.string,
};
