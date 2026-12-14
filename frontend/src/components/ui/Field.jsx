import { useId } from 'react';
import PropTypes from 'prop-types';
import clsx from 'clsx';
import s from './Field.module.css';

// A labelled text input (DESIGN.md, Components). The hint and the error sit
// under the input and are tied to it with aria-describedby; with an error the
// input is marked aria-invalid and the error is read at once (role="alert").
// Every other prop (name, type, value, onChange, autoComplete...) goes to the
// <input>.
export default function Field({ label, hint, error, className, ...input }) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : null;
  const errorId = error ? `${id}-error` : null;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ');
  return (
    <div className={clsx(s.field, className)}>
      <label htmlFor={id} className={s.label}>
        {label}
      </label>
      <input
        id={id}
        className={s.input}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        {...input}
      />
      {hint && (
        <p id={hintId} className={s.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className={s.error}>
          {error}
        </p>
      )}
    </div>
  );
}

Field.propTypes = {
  label: PropTypes.string.isRequired,
  hint: PropTypes.node,
  error: PropTypes.node,
  className: PropTypes.string,
};
