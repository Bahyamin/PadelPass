import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import clsx from 'clsx';
import Button from './Button.jsx';
import s from './Question.module.css';

// The question asked before a change that cannot be undone: the sentence
// says what will happen, the brick answer does it, the other one backs out.
// It takes the focus when it appears, so a keyboard or screen reader user
// lands on the sentence instead of the button that opened it.
export default function Question({
  label,
  children,
  confirm,
  cancel,
  onConfirm,
  onCancel,
  busy = false,
  className,
}) {
  const ref = useRef(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-label={label}
      className={clsx(s.question, className)}
    >
      <p className={s.sentence}>{children}</p>
      <div className={s.actions}>
        <Button onClick={onConfirm} disabled={busy}>
          {confirm}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          {cancel}
        </Button>
      </div>
    </section>
  );
}

Question.propTypes = {
  label: PropTypes.string.isRequired,
  children: PropTypes.node.isRequired,
  confirm: PropTypes.string.isRequired,
  cancel: PropTypes.string.isRequired,
  onConfirm: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  busy: PropTypes.bool,
  className: PropTypes.string,
};
