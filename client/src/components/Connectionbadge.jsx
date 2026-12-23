const LABELS = {
  live: 'Live',
  connecting: 'Connecting…',
  reconnecting: 'Reconnecting…',
  error: 'Offline',
};

export default function ConnectionBadge({ status }) {
  return (
    <span className={`badge badge-${status}`} role="status">
      <span className="dot" aria-hidden="true" /> {LABELS[status]}
    </span>
  );
}