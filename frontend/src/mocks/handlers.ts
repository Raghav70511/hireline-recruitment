import { initializePortal, stageEvent, closeEvent } from "./candidateData";
import { candidateApi } from "./candidateApi";
import { useSession } from "@/stores/session";
import { http, HttpResponse } from "msw";
import { z } from "zod";
import { seed } from "./seed";
import { answer } from "./assistant";
import {
  candidateSchema,
  jobSchema,
  type DB,
  type Candidate,
  type Activity,
} from "@/types";
import { day } from "@/utils/display";
const key = "hireline.data.v1";
function read(): DB {
  const s = localStorage.getItem(key);
  const db: DB = s ? JSON.parse(s) : seed();
  if (db.portal) return db;
  initializePortal(db);
  save(db);
  return db;
}
function save(db: DB) {
  localStorage.setItem(key, JSON.stringify(db));
}
const fail = (message: string, status = 400) =>
  HttpResponse.json({ message }, { status });
function log(db: DB, text: string, kind: Activity["kind"]) {
  db.activity.unshift({
    id: crypto.randomUUID(),
    text,
    kind,
    date: new Date().toISOString(),
  });
}
export const handlers = [
  http.all("*/api/*", async ({ request }) =>
    navigator.locks.request(key, async () => {
      const role = request.headers.get("X-Demo-Role");
      const parts = new URL(request.url).pathname.split("/api/")[1].split("/");
      if (parts[0] === "candidate" || parts[0] === "auth") {
        const db = read();
        const result = await candidateApi(request, db, parts);
        if (result.ok && request.method !== "GET") save(db);
        return result;
      }
      if (role === "Candidate" || useSession.getState().role === "Candidate")
        return fail("Recruiter workspace access required.", 403);
      if (!["Recruiter", "Viewer"].includes(role || ""))
        return fail("Sign in to continue.", 401);
      const [group, id, op, verb] = new URL(request.url).pathname
        .split("/api/")[1]
        .split("/");
      const m = request.method;
      const methods =
        group === "assistant" ||
        group === "reset" ||
        (group === "candidates" && id === "import")
          ? ["POST"]
          : group === "activity"
            ? ["GET"]
            : id
              ? group === "documents"
                ? ["GET", "DELETE"]
                : ["GET", "PATCH", "DELETE"]
              : ["GET", "POST"];
      if (!methods.includes(m)) return fail("Method not supported.", 405);
      const data =
        m === "POST" || m === "PATCH"
          ? ((await request.json()) as Record<string, unknown>)
          : {};
      const db = read();
      if (m === "GET") {
        const rows =
          group === "jobs"
            ? db.jobs
            : group === "candidates"
              ? db.candidates
              : group === "documents"
                ? db.documents
                : group === "activity"
                  ? db.activity
                  : null;
        if (!rows) return fail("Unknown resource.", 404);
        const projected =
          group === "candidates"
            ? db.candidates.map((c) => {
                const app = db.portal?.applications.find((a) => a.id === c.id);
                return app
                  ? {
                      ...c,
                      submittedResume: app.resume.name,
                      coverLetter: app.submitted.coverLetter,
                    }
                  : c;
              })
            : rows;
        const value = id ? projected.find((r) => r.id === id) : projected;
        return value
          ? HttpResponse.json(value)
          : fail("Record no longer exists.", 404);
      }
      if (group === "assistant" && id === "chat") {
        const reply = answer(String(data.prompt || ""), db);
        save(db);
        return HttpResponse.json(reply);
      }
      if (role !== "Recruiter" && !(group === "assistant" && verb === "cancel"))
        return fail("Recruiter permission required.", 403);
      if (group === "reset") {
        save(seed());
        return HttpResponse.json({ ok: true });
      }
      if (group === "assistant" && id === "actions") {
        const a = db.actions.find((a) => a.id === op);
        if (!a || a.status !== "pending")
          return fail("This proposal is no longer pending.", 409);
        if (verb === "cancel") a.status = "cancelled";
        else if (verb === "confirm") {
          const c = db.candidates.find((c) => c.id === a.candidateId);
          if (!c || c.version !== a.version || c.stage !== a.from)
            return fail("Candidate changed. Request a new proposal.", 409);
          c.stage = a.to;
          stageEvent(db, c.id, c.stage);
          c.version++;
          a.status = "confirmed";
          log(db, c.name + " moved to " + a.to, "stage");
        } else return fail("Unknown action.");
        save(db);
        return HttpResponse.json(a);
      }
      try {
        if (group === "jobs") {
          const j = db.jobs.find((j) => j.id === id);
          if (id && !j) return fail("Job no longer exists.", 404);
          if (m === "DELETE") {
            if (db.candidates.some((c) => c.jobId === id))
              return fail(
                "This job has candidates. Reassign them before deleting.",
                409,
              );
            db.jobs = db.jobs.filter((j) => j.id !== id);
            if (db.portal)
              db.portal.saved = db.portal.saved.filter((s) => s.jobId !== id);
          } else {
            const values = jobSchema.parse({ ...j, ...data });
            if (j) {
              if (j.status === "Open" && values.status !== "Open")
                closeEvent(db, j);
              Object.assign(j, values);
            } else
              db.jobs.unshift({
                ...values,
                id: "JOB-" + crypto.randomUUID().slice(0, 8),
                date: day(),
              });
          }
          log(
            db,
            (j?.title || data.title) +
              " · " +
              (m === "DELETE"
                ? "job removed"
                : j
                  ? "job updated"
                  : "job created"),
            "job",
          );
        } else if (group === "candidates") {
          const existing = db.candidates.find((c) => c.id === id);
          if (id && id !== "import" && !existing)
            return fail("Candidate no longer exists.", 404);
          if (m === "DELETE") {
            db.candidates = db.candidates.filter((c) => c.id !== id);
            if (db.portal) {
              db.portal.applications = db.portal.applications.filter(
                (a) => a.id !== id,
              );
              db.portal.notifications = db.portal.notifications.filter(
                (n) => n.applicationId !== id,
              );
            }
            log(db, existing!.name + " removed", "candidate");
          } else {
            const rows =
              id === "import"
                ? z.array(candidateSchema).min(1).parse(data.records)
                : [candidateSchema.parse({ ...existing, ...data })];
            for (const row of rows) {
              if (!db.jobs.some((j) => j.id === row.jobId))
                return fail("Choose an existing job.");
              if (
                db.candidates.some(
                  (c) =>
                    c.id !== existing?.id &&
                    c.email.toLowerCase() === row.email.toLowerCase() &&
                    (!existing || c.jobId === row.jobId),
                )
              )
                return fail("A candidate with this email already exists.", 409);
              const linked = db.portal?.applications.find(
                (a) => a.id === existing?.id,
              );
              if (linked && linked.jobId !== row.jobId)
                return fail(
                  "A submitted application belongs to its original job.",
                  409,
                );
              const changed = existing && existing.stage !== row.stage;
              if (changed) stageEvent(db, existing.id, row.stage);
              if (existing)
                Object.assign(existing, row, { version: existing.version + 1 });
              else
                db.candidates.unshift({
                  ...row,
                  id: "CAN-" + crypto.randomUUID().slice(0, 8),
                  version: 1,
                } as Candidate);
              log(
                db,
                row.name +
                  (changed
                    ? " moved to " + row.stage
                    : existing
                      ? " updated"
                      : " added"),
                changed ? "stage" : "candidate",
              );
            }
          }
        } else if (group === "documents") {
          if (m === "DELETE") {
            db.documents = db.documents.filter((d) => d.id !== id);
            log(db, "Policy document removed", "document");
          } else {
            const doc = z
              .object({
                name: z.string().regex(/\.(pdf|docx|txt)$/i),
                size: z
                  .number()
                  .positive()
                  .max(10 * 1024 * 1024),
              })
              .parse(data);
            db.documents.unshift({
              ...doc,
              id: crypto.randomUUID(),
              date: day(),
              readyAt: Date.now() + 2000,
            });
            log(db, doc.name + " uploaded", "document");
          }
        } else return fail("Unknown route.", 404);
        save(db);
        return HttpResponse.json({ ok: true });
      } catch (e) {
        return fail(
          e instanceof z.ZodError
            ? e.issues.map((i) => i.path.join(".") + " " + i.message).join(", ")
            : "Unable to save this change.",
        );
      }
    }),
  ),
];
