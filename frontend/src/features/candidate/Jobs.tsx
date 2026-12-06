import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Search, MapPin, BriefcaseBusiness, ArrowLeft } from "lucide-react";
import { Heading, Badge } from "@/components/common/Parts";
import { State } from "@/components/feedback/State";
import { useWorkspace, JobCard, SaveJob } from "./shared";
import type { Job } from "@/types";
import { dateLabel } from "@/utils/display";
const filters = {
  location: "Location",
  department: "Department",
  employmentType: "Employment type",
  experience: "Experience",
} as const;
export function JobList({ saved = false }: { saved?: boolean }) {
  const w = useWorkspace(),
    [keyword, setKeyword] = useState(""),
    [criteria, setCriteria] = useState<Record<string, string>>({}),
    [sort, setSort] = useState("Newest"),
    [page, setPage] = useState(1);
  const pool = w.jobs.filter((j) =>
    saved ? w.saved.some((s) => s.jobId === j.id) : j.status === "Open",
  );
  const jobs = pool
    .filter(
      (j) =>
        [j.title, j.description, j.department]
          .join(" ")
          .toLowerCase()
          .includes(keyword.toLowerCase()) &&
        Object.entries(criteria).every(
          ([k, v]) => !v || j[k as keyof Job] === v,
        ),
    )
    .sort((a, b) =>
      sort === "Title A–Z"
        ? a.title.localeCompare(b.title)
        : b.date.localeCompare(a.date),
    );
  const pages = Math.max(1, Math.ceil(jobs.length / 6)),
    current = Math.min(page, pages);
  return (
    <>
      <Heading
        title={saved ? "Saved jobs" : "Explore jobs"}
        description={
          saved
            ? "Revisit roles you bookmarked and check their availability."
            : "Find open opportunities across DEFITEX teams."
        }
      />
      <div className="panel discovery">
        <div className="search-input">
          <Search size={16} />
          <input
            aria-label="Search jobs"
            placeholder="Search job titles or keywords"
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="filters">
          {Object.entries(filters).map(([k, label]) => (
            <label key={k}>
              {label}
              <select
                aria-label={label}
                value={criteria[k] || ""}
                onChange={(e) => {
                  setCriteria({ ...criteria, [k]: e.target.value });
                  setPage(1);
                }}
              >
                <option value="">All</option>
                {[...new Set(pool.map((j) => String(j[k as keyof Job])))]
                  .sort()
                  .map((v) => (
                    <option key={v}>{v}</option>
                  ))}
              </select>
            </label>
          ))}
          <button
            className="text-link"
            onClick={() => {
              setKeyword("");
              setCriteria({});
              setPage(1);
            }}
          >
            Clear filters
          </button>
        </div>
      </div>
      <div className="section-heading">
        <h2>
          {jobs.length} {jobs.length === 1 ? "role" : "roles"}
        </h2>
        <select
          aria-label="Sort jobs"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setPage(1);
          }}
        >
          <option>Newest</option>
          <option>Title A–Z</option>
        </select>
      </div>
      <div className="job-grid">
        {jobs.slice((current - 1) * 6, current * 6).map((j) => (
          <JobCard key={j.id} job={j} />
        ))}
      </div>
      {!jobs.length && (
        <State
          empty={
            saved
              ? "No saved jobs match. Explore jobs to bookmark a role."
              : "No open roles match your search."
          }
        />
      )}
      <div className="pagination">
        <button
          className="btn"
          disabled={current === 1}
          onClick={() => setPage(current - 1)}
        >
          Previous
        </button>
        Page {current} of {pages}
        <button
          className="btn"
          disabled={current === pages}
          onClick={() => setPage(current + 1)}
        >
          Next
        </button>
      </div>
    </>
  );
}
export function JobDetails() {
  const { jobId } = useParams(),
    w = useWorkspace(),
    j = w.jobs.find((j) => j.id === jobId);
  if (!j) return <State empty="This job is unavailable." />;
  const a = w.applications.find((a) => a.jobId === j.id);
  const similar = w.jobs
    .filter(
      (x) =>
        x.id !== j.id &&
        x.status === "Open" &&
        (x.department === j.department || x.location === j.location),
    )
    .slice(0, 3);
  return (
    <>
      <Link className="back-link" to="/candidate/jobs">
        <ArrowLeft size={14} />
        Explore jobs
      </Link>
      <Heading title={j.title} description={"DEFITEX · " + j.department}>
        <SaveJob job={j} />
        {a ? (
          <Link className="btn" to={"/candidate/applications/" + a.id}>
            View application
          </Link>
        ) : (
          j.status === "Open" && (
            <Link
              className="btn primary"
              to={"/candidate/jobs/" + j.id + "/apply"}
            >
              Apply now
            </Link>
          )
        )}
      </Heading>
      <section className="panel padded prose">
        <div className="job-meta">
          <span>
            <MapPin />
            {j.location}
          </span>
          <span>
            <BriefcaseBusiness />
            {j.employmentType}
          </span>
          <Badge value={j.status} />
          {a && <Badge value={a.stage} />}
        </div>
        <h2>About the role</h2>
        <p>{j.description}</p>
        <h2>Requirements</h2>
        <p>{j.experience} experience</p>
        <small>
          Posted {dateLabel(j.date)} · {j.openings} opening
          {j.openings !== 1 ? "s" : ""}
        </small>
      </section>
      {similar.length > 0 && (
        <>
          <div className="section-heading">
            <h2>Similar open roles</h2>
          </div>
          <div className="job-grid">
            {similar.map((j) => (
              <JobCard key={j.id} job={j} />
            ))}
          </div>
        </>
      )}
    </>
  );
}
