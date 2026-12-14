import PropTypes from 'prop-types';
import clsx from 'clsx';
import s from './Checkbox.module.css';

// A checkbox with its sentence beside it; the whole line is clickable.
// Every other prop (name, checked, onChange, required...) goes to the <input>.
export default function Checkbox({ label, className, ...input }) {
  return (
    <label className={clsx(s.checkbox, className)}>
      <input type="checkbox" className={s.box} {...input} />
      <span>{label}</span>
    </label>
  );
}

Checkbox.propTypes = {
  label: PropTypes.node.isRequired,
  className: PropTypes.string,
};
