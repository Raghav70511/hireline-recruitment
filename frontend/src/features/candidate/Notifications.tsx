import { Link } from "react-router-dom";
import { Bell } from "lucide-react";
import { Heading } from "@/components/common/Parts";
import { State } from "@/components/feedback/State";
import { useWrite } from "@/services/api";
import { useWorkspace } from "./shared";
export function Notifications() {
  const w = useWorkspace(),
    write = useWrite(),
    unread = w.notifications.filter((n) => !n.read);
  return (
    <>
      <Heading
        title="Notifications"
        description={unread.length + " unread updates from your job search."}
      >
        <button
          className="btn"
          disabled={!unread.length || write.isPending}
          onClick={() =>
            write.mutate({ path: "candidate/notifications/read-all" })
          }
        >
          Mark all as read
        </button>
      </Heading>
      <section className="panel">
        {w.notifications.map((n) => (
          <div
            className={"app-line notice-row " + (!n.read ? "unread" : "")}
            key={n.id}
          >
            <span className="tile t0">
              <Bell size={16} />
            </span>
            <div className="flex-grow">
              <strong>{n.title}</strong>
              <p>{n.message}</p>
              <small>{new Date(n.date).toLocaleString()}</small>
              <Link
                className="text-link"
                to={
                  n.applicationId
                    ? "/candidate/applications/" + n.applicationId
                    : "/candidate/jobs/" + n.jobId
                }
              >
                View {n.applicationId ? "application" : "job"}
              </Link>
            </div>
            {!n.read && (
              <button
                className="btn"
                disabled={write.isPending}
                onClick={() =>
                  write.mutate({
                    path: "candidate/notifications/" + n.id,
                    method: "PATCH",
                  })
                }
              >
                Mark as read
              </button>
            )}
          </div>
        ))}
        {!w.notifications.length && (
          <State empty="Your application updates will appear here." />
        )}
        <State error={write.error} />
      </section>
    </>
  );
}
