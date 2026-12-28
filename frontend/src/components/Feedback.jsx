import PropTypes from 'prop-types';
import { Alert } from './ui/index.js';

// The answer of the API after an action: the error (role alert, read at once
// by screen readers) or the success message (role status). Nothing when
// there is neither.
export default function Feedback({ message, error }) {
  if (error) return <Alert tone="error">{error}</Alert>;
  if (message) return <Alert tone="success">{message}</Alert>;
  return null;
}

Feedback.propTypes = {
  message: PropTypes.string,
  error: PropTypes.string,
};
