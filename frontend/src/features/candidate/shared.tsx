import { Link, useOutletContext } from "react-router-dom";
import {
  Bookmark,
  BookmarkCheck,
  MapPin,
  BriefcaseBusiness,
  ArrowUpRight,
  Clock3,
} from "lucide-react";
import { useWrite } from "@/services/api";
import { State } from "@/components/feedback/State";
import type { Job } from "@/types";
import type { Workspace } from "./model";
import { dateLabel } from "@/utils/display";
export const base = "/candidate";
export const useWorkspace = () => useOutletContext<Workspace>();
export function SaveJob({ job }: { job: Job }) {
  const w = useWorkspace(),
    write = useWrite(),
    saved = w.saved.some((s) => s.jobId === job.id);
  return (
    <span>
      <button
        className={"icon save " + (saved ? "on" : "")}
        aria-label={(saved ? "Unsave " : "Save ") + job.title}
        aria-pressed={saved}
        disabled={write.isPending || (!saved && job.status !== "Open")}
        onClick={() =>
          write.mutate({
            path: "candidate/saved-jobs" + (saved ? "/" + job.id : ""),
            method: saved ? "DELETE" : "POST",
            body: saved ? undefined : { jobId: job.id },
          })
        }
      >
        {saved ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}
      </button>
      <State error={write.error} />
    </span>
  );
}
export function JobCard({ job }: { job: Job }) {
  const w = useWorkspace(),
    applied = w.applications.find((a) => a.jobId === job.id);
  return (
    <article className="panel job-card">
      <div className="job-top">
        <span className="job-monogram">
          {job.department.slice(0, 2).toUpperCase()}
        </span>
        <span className="job-org">
          DEFITEX<small>{job.department}</small>
        </span>
        <SaveJob job={job} />
      </div>
      <h2>
        <Link to={base + "/jobs/" + job.id}>{job.title}</Link>
      </h2>
      <div className="job-meta">
        <span>
          <MapPin />
          {job.location}
        </span>
        <span>
          <BriefcaseBusiness />
          {job.employmentType}
        </span>
      </div>
      <p>{job.description}</p>
      <div className="job-tags">
        <span>{job.experience}</span>
        {job.status !== "Open" && <span>{job.status}</span>}
        {applied && <span>Applied</span>}
      </div>
      <footer>
        <small>
          <Clock3 size={12} />
          Posted {dateLabel(job.date)}
        </small>
        <Link className="text-link" to={base + "/jobs/" + job.id}>
          View details <ArrowUpRight size={13} />
        </Link>
        {!applied && job.status === "Open" && (
          <Link className="text-link" to={base + "/jobs/" + job.id + "/apply"}>
            Apply
          </Link>
        )}
      </footer>
    </article>
  );
}
export function SectionTitle({ name, to }: { name: string; to?: string }) {
  return (
    <div className="panel-title">
      <h2>{name}</h2>
      {to && (
        <Link className="text-link" to={base + to}>
          View all <ArrowUpRight size={14} />
        </Link>
      )}
    </div>
  );
}
