import { Link } from "react-router-dom";
import {
  Files,
  Clock3,
  CalendarCheck,
  Bookmark,
  ArrowRight,
  Compass,
  FileUp,
} from "lucide-react";
import { Heading, Badge } from "@/components/common/Parts";
import { State } from "@/components/feedback/State";
import { completion, recommended } from "./model";
import { JobCard, SectionTitle, useWorkspace } from "./shared";
import { dateLabel } from "@/utils/display";
export function CandidateDashboard() {
  const w = useWorkspace(),
    p = w.profile,
    apps = w.applications;
  const matches = recommended(w.jobs, p, apps);
  return (
    <>
      <Heading
        title={"Welcome back, " + p.name.split(" ")[0]}
        description="Your applications, next steps, and opportunities at DEFITEX."
      >
        <Link className="btn primary" to="/candidate/jobs">
          <Compass size={16} />
          Explore jobs
        </Link>
      </Heading>
      <div className="kpi-grid">
        {(
          [
            [Files, "Applications", apps.length],
            [
              Clock3,
              "Under review",
              apps.filter((a) => ["Applied", "Shortlisted"].includes(a.stage))
                .length,
            ],
            [
              CalendarCheck,
              "Interviews & offers",
              apps.filter((a) => ["Interview", "Offer"].includes(a.stage))
                .length,
            ],
            [Bookmark, "Saved jobs", w.saved.length],
          ] as const
        ).map(([Icon, name, n], i) => {
          return (
            <div key={i} className="panel kpi">
              <div className="k-label">
                <span className={"tile t" + i}>
                  <Icon size={17} />
                </span>
                {String(name)}
              </div>
              <div className="k-value">
                <b>{String(n)}</b>
              </div>
            </div>
          );
        })}
      </div>
      <div className="candidate-summary">
        <section className="panel">
          <SectionTitle name="Recent applications" to="/applications" />
          {[...apps]
            .sort((a, b) => b.updated.localeCompare(a.updated))
            .slice(0, 4)
            .map((a) => (
              <Link
                className="app-line"
                to={"/candidate/applications/" + a.id}
                key={a.id}
              >
                <span>
                  <strong>{a.job.title}</strong>
                  <small>
                    {a.job.location} · Applied {dateLabel(a.date)}
                  </small>
                </span>
                <Badge value={a.stage} />
              </Link>
            ))}
          {!apps.length && (
            <State empty="Your submitted applications will appear here." />
          )}
        </section>
        <section className="panel padded profile-progress">
          <h2>Your profile</h2>
          <div className="progress-label">
            <strong>{completion(p)}%</strong> complete
          </div>
          <progress
            max={100}
            value={completion(p)}
            aria-label="Profile completion"
          />
          <div className="actions">
            <Link className="text-link" to="/candidate/profile">
              {completion(p) === 100 ? "View profile" : "Complete profile"}{" "}
              <ArrowRight size={13} />
            </Link>
            <Link className="text-link" to="/candidate/resume">
              <FileUp size={14} />
              Upload resume
            </Link>
          </div>
        </section>
      </div>
      <div className="section-heading">
        <div>
          <h2>Recommended jobs</h2>
          <p>Matched by skills, location, and experience.</p>
        </div>
        <Link className="text-link" to="/candidate/jobs">
          Explore all <ArrowRight size={14} />
        </Link>
      </div>
      <div className="job-grid">
        {matches.map((j) => (
          <JobCard job={j} key={j.id} />
        ))}
      </div>
      {!matches.length && (
        <State empty="Add skills, experience, or a location to find matching roles." />
      )}
      <section className="panel recent-notices">
        <SectionTitle name="Recent notifications" to="/notifications" />
        {w.notifications.slice(0, 3).map((n) => (
          <Link
            className="app-line"
            to={
              n.applicationId
                ? "/candidate/applications/" + n.applicationId
                : "/candidate/notifications"
            }
            key={n.id}
          >
            <span>
              <strong>{n.title}</strong>
              <small>{n.message}</small>
            </span>
            <small>{dateLabel(n.date)}</small>
          </Link>
        ))}
        {!w.notifications.length && <State empty="No notifications yet." />}
      </section>
    </>
  );
}
