// The answer of the API after an action: the error (role alert, read at once
// by screen readers) or the success message (role status). Nothing when
// there is neither.
export default function Feedback({ message, error }) {
  if (error) return <p role="alert">{error}</p>;
  if (message) return <p role="status">{message}</p>;
  return null;
}
