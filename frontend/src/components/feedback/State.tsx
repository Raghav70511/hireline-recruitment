import { ScreenSkeleton } from "@/components/feedback/Skeleton";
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
    <ScreenSkeleton />
  ) : empty ? (
    <p className="empty">{empty}</p>
  ) : null;
}
