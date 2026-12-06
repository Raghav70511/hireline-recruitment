export function State({
  error,
  loading = false,
  empty,
}: {
  error?: Error | null;
  loading?: boolean;
  empty?: string;
}) {
  return error ? (
    <p role="alert" className="error">
      {error.message}
    </p>
  ) : loading ? (
    <p role="status" className="empty">
      Loading workspace…
    </p>
  ) : empty ? (
    <p className="empty">{empty}</p>
  ) : null;
}
