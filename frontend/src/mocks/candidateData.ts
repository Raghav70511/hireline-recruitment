import type { DB, Candidate, Job, Stage } from "@/types";
import type {
  Account,
  Application,
  Profile,
  Resume,
  Notice,
  Submission,
  Workspace,
} from "@/features/candidate/model";
import { day } from "@/utils/display";
import type { PortalData } from "@/types/portal";
function publicJob({
  id,
  title,
  department,
  location,
  employmentType,
  experience,
  openings,
  description,
  status,
  date,
}: Job): Job {
  return {
    id,
    title,
    department,
    location,
    employmentType,
    experience,
    openings,
    description,
    status,
    date,
  };
}
export function blankProfile(account: Account): Profile {
  return {
    id: "P-" + account.id,
    accountId: account.id,
    name: account.name,
    email: account.email,
    phone: "",
    location: "",
    summary: "",
    skills: [],
    work: [],
    education: [],
    experience: null,
    notice: null,
    availability: "",
    portfolio: "",
    linkedin: "",
  };
}
export function notify(
  p: PortalData,
  a: Account,
  notice: Omit<Notice, "id" | "accountId" | "read">,
) {
  if (a.updates)
    p.notifications.unshift({
      ...notice,
      id: crypto.randomUUID(),
      accountId: a.id,
      read: false,
    });
}
export function linkApplication(
  p: PortalData,
  account: Account,
  profile: Profile,
  c: Candidate,
  job: Job,
  resume: Resume,
  submitted: Submission,
  date: string,
) {
  const app: Application = {
    id: c.id,
    profileId: profile.id,
    jobId: job.id,
    job: publicJob(job),
    resume: { ...resume },
    submitted: { ...submitted },
    date,
    updated: date,
    stage: "Applied",
    history: [{ stage: "Applied", date }],
  };
  p.applications.unshift(app);
  notify(p, account, {
    type: "submission",
    title: "Application submitted",
    message: "Your application for " + job.title + " has been received.",
    applicationId: app.id,
    jobId: job.id,
    date,
  });
  return app;
}
export function stageEvent(
  db: DB,
  id: string,
  stage: Stage,
  date = new Date().toISOString(),
) {
  const p = db.portal;
  const app = p?.applications.find((a) => a.id === id);
  if (!p || !app || app.stage === stage) return;
  app.stage = stage;
  app.updated = date;
  app.history.push({ stage, date });
  const owner = p.profiles.find((x) => x.id === app.profileId)!;
  const account = p.accounts.find((x) => x.id === owner.accountId)!;
  notify(p, account, {
    type: "stage",
    title:
      stage === "Interview"
        ? "Interview stage update"
        : stage === "Offer"
          ? "Offer stage update"
          : stage === "Rejected"
            ? "Application rejected"
            : "Application status updated",
    message: app.job.title + " · " + stage,
    applicationId: id,
    jobId: app.jobId,
    date,
  });
}
export function closeEvent(db: DB, job: Job) {
  const p = db.portal;
  if (!p) return;
  for (const profile of p.profiles) {
    const app = p.applications.find(
      (a) => a.jobId === job.id && a.profileId === profile.id,
    );
    if (
      !app &&
      !p.saved.some((s) => s.jobId === job.id && s.profileId === profile.id)
    )
      continue;
    notify(
      p,
      p.accounts.find((a) => a.id === profile.accountId)!,
      {
        type: "closure",
        title: "Job closed",
        message: job.title + " is no longer accepting applications.",
        applicationId: app?.id,
        jobId: job.id,
        date: new Date().toISOString(),
      },
    );
  }
}
export function initializePortal(db: DB) {
  if (db.portal) return db.portal;
  const p: PortalData = {
    accounts: [],
    profiles: [],
    applications: [],
    resumes: [],
    notifications: [],
    saved: [],
    sessions: {},
    verifiers: {},
  };
  db.portal = p;
  for (const [i, name] of ["James Wilson", "Maya Rivera"].entries()) {
    const email = name.toLowerCase().replace(" ", ".") + "@example.com";
    const account: Account = {
      id: "demo-" + i,
      name,
      email,
      role: "Candidate",
      created: day(-45),
      updates: true,
    };
    p.accounts.push(account);
    const profile = blankProfile(account);
    const records = db.candidates.filter((c) => c.email === email);
    const c = records[0];
    if (c)
      Object.assign(profile, {
        skills: c.skills.split(", "),
        phone: c.phone,
        experience: c.experience,
        availability: c.availability,
        notice: c.notice,
      });
    if (i === 0)
      Object.assign(profile, {
        location: "Bengaluru",
        summary:
          "Frontend engineer interested in accessible product experiences.",
        work: [{ role: "Frontend Engineer", organization: "Example Studio" }],
      });
    p.profiles.push(profile);
    const resume: Resume = {
      id: "RES-" + i,
      profileId: profile.id,
      name: name.replace(" ", "-") + "-Resume.pdf",
      type: "PDF",
      size: 102400,
      date: day(-40),
      isDefault: true,
    };
    p.resumes.push(resume);
    for (const c of records) {
      const j = db.jobs.find((j) => j.id === c.jobId);
      if (!j) continue;
      const {
        name,
        email,
        phone,
        experience,
        skills,
        notice,
        availability,
        jobId,
      } = c;
      const date = new Date(c.date + "T00:00:00").toISOString();
      linkApplication(
        p,
        account,
        profile,
        c,
        j,
        resume,
        {
          name,
          email,
          phone,
          experience,
          skills,
          notice,
          availability,
          jobId,
          resumeId: resume.id,
          coverLetter: "",
        },
        date,
      );
      stageEvent(db, c.id, c.stage, date);
    }
    const saved = db.jobs.find(
      (j) => j.status === "Open" && !records.some((c) => c.jobId === j.id),
    );
    if (saved)
      p.saved.push({ profileId: profile.id, jobId: saved.id, date: day(-1) });
    const notice = p.notifications
      .filter((n) => n.accountId === account.id)
      .at(-1);
    if (notice) notice.read = true;
  }
  return p;
}
export function workspace(db: DB, account: Account): Workspace {
  const p = initializePortal(db),
    profile = p.profiles.find((p) => p.accountId === account.id)!;
  const saved = p.saved.filter((s) => s.profileId === profile.id),
    applications = p.applications.filter((a) => a.profileId === profile.id);
  return {
    account,
    profile,
    saved,
    applications,
    resumes: p.resumes.filter((r) => r.profileId === profile.id),
    notifications: p.notifications
      .filter((n) => n.accountId === account.id)
      .sort((a, b) => b.date.localeCompare(a.date)),
    jobs: db.jobs
      .filter(
        (j) =>
          j.status === "Open" ||
          saved.some((s) => s.jobId === j.id) ||
          applications.some((a) => a.jobId === j.id),
      )
      .map(publicJob),
  };
}
