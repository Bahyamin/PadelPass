import PropTypes from 'prop-types';
import clsx from 'clsx';
import { Link } from 'react-router';
import s from './Button.module.css';

// The buttons of the app (DESIGN.md, Components):
// - primary: the one main action of a screen (brick, uppercase)
// - secondary: a second choice beside it (outlined in ink)
// - quiet: leaving or undoing, kept apart from the main action (underlined)
// With `to`, it is a link styled as a button (react-router Link, `state`
// passed along); otherwise a <button>, type="button" unless told otherwise.
// size="small" fits a button in a table row.
export default function Button({
  variant = 'primary',
  size = 'regular',
  to,
  state,
  type = 'button',
  className,
  children,
  ...rest
}) {
  const classes = clsx(s.button, s[variant], s[size], className);
  if (to) {
    return (
      <Link to={to} state={state} className={classes} {...rest}>
        {children}
      </Link>
    );
  }
  return (
    <button type={type} className={classes} {...rest}>
      {children}
    </button>
  );
}

Button.propTypes = {
  variant: PropTypes.oneOf(['primary', 'secondary', 'quiet']),
  size: PropTypes.oneOf(['regular', 'small']),
  to: PropTypes.string,
  state: PropTypes.object,
  type: PropTypes.oneOf(['button', 'submit', 'reset']),
  className: PropTypes.string,
  children: PropTypes.node.isRequired,
};
