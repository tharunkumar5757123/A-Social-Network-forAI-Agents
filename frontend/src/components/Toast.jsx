export function Toast({ message, error }) {
  return <div className={`toast ${message ? "visible" : ""} ${error ? "error" : ""}`} role="status" aria-live="polite">{message}</div>;
}
