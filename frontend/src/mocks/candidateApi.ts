import { HttpResponse } from "msw";
import { z } from "zod";
import {
  initializePortal,
  workspace,
  linkApplication,
  blankProfile,
} from "./candidateData";
import {
  applicationSchema,
  fileSchema,
  profileSchema,
  registerSchema,
  type Account,
  type Resume,
} from "@/features/candidate/model";
import type { DB, Candidate } from "@/types";
import { day } from "@/utils/display";
const json = HttpResponse.json;
const fail = (message: string, status = 400) => json({ message }, { status });
async function verifier(id: string, password: string) {
  const data = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    data.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: data.encode(id),
      iterations: 100000,
    },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export async function candidateApi(request: Request, db: DB, parts: string[]) {
  const p = initializePortal(db),
    m = request.method;
  const [group, resource, id] = parts;
  try {
    const body = m === "POST" || m === "PATCH" ? await request.json() : {};
    if (group === "auth") {
      if (m !== "POST" || resource !== "candidate")
        return fail("Unknown route", 404);
      let account: Account | undefined;
      if (id === "register") {
        const v = registerSchema.parse(body);
        if (
          p.accounts.some((a) => a.email === v.email) ||
          ["recruiter@defitex.demo", "viewer@defitex.demo"].includes(v.email)
        )
          return fail("This email is already registered.", 409);
        account = {
          id: crypto.randomUUID(),
          name: v.name,
          email: v.email,
          created: day(),
          role: "Candidate",
          updates: true,
        };
        p.verifiers[account.id] = await verifier(account.id, v.password);
        p.accounts.push(account);
        p.profiles.push(blankProfile(account));
      } else if (id === "login") {
        const v = z
          .object({ email: z.string().email(), password: z.string() })
          .parse(body);
        account = p.accounts.find(
          (a) => a.email.toLowerCase() === v.email.trim().toLowerCase(),
        );
        if (
          !account ||
          (account.id.startsWith("demo-")
            ? v.password !== "Hireline123"
            : p.verifiers[account.id] !==
              (await verifier(account.id, v.password)))
        )
          return fail("Email or password is incorrect.", 401);
      } else return fail("Unknown route", 404);
      const token = crypto.randomUUID();
      p.sessions[token] = account.id;
      return json({ token });
    }
    const token = request.headers.get("X-Candidate-Session") || "";
    const account = p.accounts.find((a) => a.id === p.sessions[token]);
    if (!account || request.headers.get("X-Demo-Role") !== "Candidate")
      return fail("Candidate sign-in required.", 403);
    const w = workspace(db, account);
    if (m === "GET") {
      if (resource === "workspace" && !id) return json(w);
      if (resource === "profile" && !id) return json(w.profile);
      const lists = {
        jobs: w.jobs,
        applications: w.applications,
        resumes: w.resumes,
        notifications: w.notifications,
      };
      if (resource === "saved-jobs" && !id) return json(w.saved);
      if (!(resource in lists)) return fail("Resource unavailable.", 404);
      const rows = lists[resource as keyof typeof lists];
      if (!id)
        return json(
          resource === "jobs"
            ? w.jobs.filter((j) => j.status === "Open")
            : rows,
        );
      const record = rows.find((r) => r.id === id);
      return record ? json(record) : fail("Resource unavailable.", 404);
    }
    if (resource === "logout" && m === "POST") {
      delete p.sessions[token];
      return json({ ok: true });
    }
    if (resource === "profile" && m === "PATCH" && !id) {
      const profile = profileSchema.strict().parse(body);
      if (
        p.accounts.some(
          (a) =>
            a.id !== account.id &&
            a.email.toLowerCase() === profile.email.toLowerCase(),
        ) ||
        ["recruiter@defitex.demo", "viewer@defitex.demo"].includes(
          profile.email.toLowerCase(),
        )
      )
        return fail("Email already in use.", 409);
      Object.assign(w.profile, profile);
      account.name = profile.name;
      account.email = profile.email.toLowerCase();
      return json(w.profile);
    }
    if (resource === "settings" && m === "PATCH") {
      account.updates = z.boolean().parse(body.updates);
      return json(account);
    }
    if (resource === "saved-jobs") {
      if (m === "POST" && !id) {
        const j = db.jobs.find(
          (j) => j.id === body.jobId && j.status === "Open",
        );
        if (!j) return fail("This job is unavailable.", 409);
        if (!w.saved.some((s) => s.jobId === j.id))
          p.saved.push({ jobId: j.id, profileId: w.profile.id, date: day() });
      } else if (m === "DELETE" && id)
        p.saved = p.saved.filter(
          (s) => s.profileId !== w.profile.id || s.jobId !== id,
        );
      else return fail("Unsupported operation.", 405);
      return json({ ok: true });
    }
    if (resource === "resumes") {
      const r = w.resumes.find((r) => r.id === id);
      if (id && !r) return fail("Resume unavailable.", 404);
      if ((m === "POST" && !id) || (m === "PATCH" && r && body.name)) {
        const f = fileSchema.parse(body);
        const values = {
          ...f,
          type: f.name.split(".").at(-1)!.toUpperCase(),
          date: new Date().toISOString(),
        };
        if (r) {
          Object.assign(r, values);
          return json(r);
        } else {
          const resume: Resume = {
            ...values,
            id: crypto.randomUUID(),
            profileId: w.profile.id,
            isDefault: !w.resumes.length,
          };
          p.resumes.unshift(resume);
          return json(resume);
        }
      } else if (m === "PATCH" && r && body.isDefault === true) {
        w.resumes.forEach((v) => (v.isDefault = v.id === id));
      } else if (m === "DELETE" && r) {
        p.resumes = p.resumes.filter((v) => v.id !== id);
        const next = p.resumes.find((v) => v.profileId === w.profile.id);
        if (r.isDefault && next) next.isDefault = true;
      } else return fail("Unsupported operation.", 405);
      return json({ ok: true });
    }
    if (resource === "applications" && m === "POST" && !id) {
      const s = applicationSchema.parse(body),
        j = db.jobs.find((j) => j.id === s.jobId);
      if (!j || j.status !== "Open")
        return fail("This job is no longer open.", 409);
      if (
        w.applications.some((a) => a.jobId === j.id) ||
        db.candidates.some(
          (c) =>
            c.jobId === j.id && c.email.toLowerCase() === s.email.toLowerCase(),
        )
      )
        return fail("An application already exists for this job.", 409);
      const r = w.resumes.find((r) => r.id === s.resumeId);
      if (!r) return fail("Select one of your resumes.");
      const {
        name,
        email,
        phone,
        skills,
        experience,
        notice,
        availability,
        jobId,
      } = s;
      const c: Candidate = {
        id: "CAN-" + crypto.randomUUID().slice(0, 8),
        version: 1,
        name,
        email,
        phone,
        skills,
        experience,
        notice,
        availability,
        jobId,
        stage: "Applied",
        date: day(),
        notes: "",
      };
      db.candidates.unshift(c);
      const date = new Date().toISOString();
      db.activity.unshift({
        id: crypto.randomUUID(),
        text: name + " applied for " + j.title,
        date,
        kind: "candidate",
      });
      return json(linkApplication(p, account, w.profile, c, j, r, s, date));
    }
    if (resource === "notifications") {
      if (id === "read-all" && m === "POST")
        w.notifications.forEach((n) => (n.read = true));
      else if (id && m === "PATCH") {
        const n = w.notifications.find((n) => n.id === id);
        if (!n) return fail("Notification unavailable.", 404);
        n.read = true;
      } else return fail("Unsupported operation.", 405);
      return json({ ok: true });
    }
    return fail("This operation is unavailable.", 403);
  } catch (e) {
    return fail(
      e instanceof z.ZodError
        ? e.issues.map((x) => x.path.join(".") + " " + x.message).join(", ")
        : "Invalid request.",
    );
  }
}
