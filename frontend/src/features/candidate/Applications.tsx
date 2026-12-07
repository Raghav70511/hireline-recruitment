import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, FileText } from "lucide-react";
import { Heading, Badge } from "@/components/common/Parts";
import { State } from "@/components/feedback/State";
import { useWrite } from "@/services/api";
import { availability, stages } from "@/constants/options";
import { useWorkspace } from "./shared";
import { ResumeUpload } from "./Resumes";
import {
  applicationSchema,
  identity,
  qualifications,
  stageLabel,
  type Application,
} from "./model";
import { dateLabel } from "@/utils/display";
function Submitted({ data }: { data: Record<string, string | number> }) {
  return (
    <dl className="details">
      {Object.entries(data).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v === "" ? "—" : v}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Apply() {
  const w = useWorkspace(),
    { jobId } = useParams(),
    p = w.profile,
    j = w.jobs.find((j) => j.id === jobId),
    [step, setStep] = useState(0),
    [complete, setComplete] = useState(""),
    [error, setError] = useState("");
  const [v, set] = useState({
    name: p.name,
    email: p.email,
    phone: p.phone,
    skills: p.skills.join(", "),
    experience: p.experience?.toString() ?? "",
    notice: p.notice?.toString() ?? "",
    availability: p.availability,
    resumeId: w.resumes.find((r) => r.isDefault)?.id || "",
    coverLetter: "",
    jobId: jobId || "",
  });
  const write = useWrite<Application>();
  const resume = w.resumes.find((r) => r.id === v.resumeId);
  const app = w.applications.find((a) => a.jobId === jobId);
  if (complete || (app && !write.isPending))
    return (
      <section className="panel padded prose">
        <span className="tile t1">
          <Check size={18} />
        </span>
        <h1>{complete ? "Application submitted" : "Already applied"}</h1>
        <p>{j?.title}</p>
        <Link
          className="btn primary"
          to={"/candidate/applications/" + (complete || app?.id)}
        >
          View application
        </Link>
      </section>
    );
  if (!j || j.status !== "Open")
    return <State empty="This job is no longer open for applications." />;
  const fields = (
    key: "name" | "email" | "phone" | "skills" | "experience" | "notice",
    label: string,
    type = "text",
  ) => (
    <label>
      {label}
      <input
        type={type}
        value={v[key]}
        onChange={(e) => set({ ...v, [key]: e.target.value })}
      />
    </label>
  );
  function next() {
    setError("");
    if (step === 1 && !resume) {
      setError("Select or upload a resume.");
      return;
    }
    if (step === 2 && (!v.notice.trim() || !v.experience.trim())) {
      setError("Enter your experience and notice period.");
      return;
    }
    const schema = step === 0 ? identity : step === 2 ? qualifications : null;
    const parsed = schema?.safeParse(v);
    if (parsed && !parsed.success) {
      setError(
        parsed.error.issues
          .map((i) => String(i.path[0]) + ": " + i.message)
          .join(" · "),
      );
      return;
    }
    setStep(step + 1);
  }
  function submit() {
    const parsed = applicationSchema.safeParse(v);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    write.mutate(
      { path: "candidate/applications", body: parsed.data },
      { onSuccess: (a) => setComplete(a.id) },
    );
  }
  return (
    <>
      <Link className="back-link" to={"/candidate/jobs/" + j.id}>
        <ArrowLeft size={14} />
        Job details
      </Link>
      <Heading
        title={"Apply for " + j.title}
        description={j.department + " · " + j.location}
      />
      <div className="steps">
        {["Personal information", "Resume", "Experience", "Review"].map(
          (n, i) => (
            <span className={i === step ? "current" : ""} key={n}>
              <b>{i < step ? <Check size={12} /> : i + 1}</b>
              {n}
            </span>
          ),
        )}
      </div>
      <section className="panel padded form-panel">
        <h2>
          {
            [
              "Review personal information",
              "Select a resume",
              "Application details",
              "Review your application",
            ][step]
          }
        </h2>
        {step === 0 ? (
          <div className="form-grid">
            {fields("name", "Full name")}
            {fields("email", "Email", "email")}
            {fields("phone", "Phone number", "tel")}
          </div>
        ) : step === 1 ? (
          <>
            <label className="field">
              Resume
              <select
                value={v.resumeId}
                onChange={(e) => set({ ...v, resumeId: e.target.value })}
              >
                <option value="">Select resume</option>
                {w.resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
            <ResumeUpload done={(resumeId) => set({ ...v, resumeId })} />
          </>
        ) : step === 2 ? (
          <div className="form-grid">
            {fields("skills", "Relevant skills")}
            {fields("experience", "Years of experience", "number")}
            {fields("notice", "Notice period (days)", "number")}
            <label>
              Availability
              <select
                value={v.availability}
                onChange={(e) =>
                  set({
                    ...v,
                    availability: e.target.value as typeof v.availability,
                  })
                }
              >
                <option value="">Select availability</option>
                {availability.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="wide">
              Cover letter (optional)
              <textarea
                value={v.coverLetter}
                onChange={(e) => set({ ...v, coverLetter: e.target.value })}
              />
            </label>
          </div>
        ) : (
          <Submitted
            data={{
              Name: v.name,
              Email: v.email,
              Phone: v.phone,
              Skills: v.skills,
              Experience: v.experience,
              "Notice period (days)": v.notice,
              Availability: v.availability,
              Resume: resume?.name || "Unavailable",
              "Cover letter": v.coverLetter,
            }}
          />
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <State error={write.error} />
        <footer>
          {step > 0 && (
            <button
              className="btn"
              disabled={write.isPending}
              onClick={() => {
                setStep(step - 1);
                setError("");
              }}
            >
              Back
            </button>
          )}
          {step < 3 ? (
            <button className="btn primary" onClick={next}>
              Continue
            </button>
          ) : (
            <button
              className="btn primary"
              disabled={write.isPending}
              onClick={submit}
            >
              {write.isPending ? "Submitting…" : "Submit application"}
            </button>
          )}
        </footer>
      </section>
    </>
  );
}
export function Applications() {
  const w = useWorkspace(),
    [q, setQ] = useState(""),
    [stage, setStage] = useState("");
  const list = w.applications
    .filter(
      (a) =>
        a.job.title.toLowerCase().includes(q.toLowerCase()) &&
        (!stage || a.stage === stage),
    )
    .sort((a, b) => b.updated.localeCompare(a.updated));
  return (
    <>
      <Heading
        title="My applications"
        description="Track submissions and the latest hiring updates."
      />
      <section className="panel padded">
        <div className="filters">
          <input
            placeholder="Search applied jobs"
            aria-label="Search applications"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select
            aria-label="Filter by stage"
            value={stage}
            onChange={(e) => setStage(e.target.value)}
          >
            <option value="">All stages</option>
            {stages.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        {list.map((a) => (
          <Link
            to={"/candidate/applications/" + a.id}
            className="app-line"
            key={a.id}
          >
            <span>
              <strong>{a.job.title}</strong>
              <small>
                {a.job.location} · Applied {dateLabel(a.date)} · Updated{" "}
                {dateLabel(a.updated)}
              </small>
            </span>
            <Badge value={a.stage} />
          </Link>
        ))}
        {!list.length && (
          <State empty="No applications match. Explore open roles to apply." />
        )}
      </section>
    </>
  );
}
export function ApplicationDetails() {
  const w = useWorkspace(),
    { applicationId } = useParams(),
    a = w.applications.find((a) => a.id === applicationId);
  if (!a) return <State empty="Application unavailable." />;
  const s = a.submitted;
  return (
    <>
      <Link className="back-link" to="/candidate/applications">
        <ArrowLeft size={14} />
        My applications
      </Link>
      <Heading
        title={a.job.title}
        description={a.job.department + " · " + a.job.location + " · " + a.id}
      >
        <Badge value={a.stage} />
      </Heading>
      <div className="candidate-summary">
        <section className="panel padded">
          <h2>Submitted application</h2>
          <Submitted
            data={{
              Name: s.name,
              Email: s.email,
              Phone: s.phone,
              Skills: s.skills,
              "Years of experience": s.experience,
              "Notice period (days)": s.notice,
              Availability: s.availability,
              "Cover letter": s.coverLetter,
              "Applied on": dateLabel(a.date),
              "Last updated": dateLabel(a.updated),
            }}
          />
          {a.resume && (
            <div className="resume-summary">
              <FileText size={17} />
              <span>
                {a.resume.name}
                <small>
                  {a.resume.type} · {Math.ceil(a.resume.size / 1024)} KB ·
                  Uploaded {dateLabel(a.resume.date)}
                </small>
              </span>
            </div>
          )}
        </section>
        <section className="panel padded">
          <h2>Application timeline</h2>
          <ol className="status-list">
            {a.history.map((h, i) => (
              <li key={i}>
                <span className="tile t0">
                  <Check size={13} />
                </span>
                <div>
                  <strong>{stageLabel(h.stage)}</strong>
                  <small>{dateLabel(h.date)}</small>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <section className="panel padded">
        <h2>Related updates</h2>
        {w.notifications
          .filter((n) => n.applicationId === a.id)
          .map((n) => (
            <div className="app-line" key={n.id}>
              <span>
                <strong>{n.title}</strong>
                <small>{n.message}</small>
              </span>
              <small>{dateLabel(n.date)}</small>
            </div>
          ))}
        {!w.notifications.some((n) => n.applicationId === a.id) && (
          <State empty="No updates for this application yet." />
        )}
      </section>
    </>
  );
}
