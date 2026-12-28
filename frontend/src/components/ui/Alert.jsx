import PropTypes from 'prop-types';
import clsx from 'clsx';
import s from './Alert.module.css';

// A message after an action. tone="error" is read at once by screen readers
// (role="alert"); tone="success" is announced politely (role="status").
export default function Alert({ tone = 'error', className, children }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={clsx(s.alert, s[tone], className)}
    >
      {children}
    </p>
  );
}

Alert.propTypes = {
  tone: PropTypes.oneOf(['error', 'success']),
  className: PropTypes.string,
  children: PropTypes.node.isRequired,
};
