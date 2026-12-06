import { it, expect } from "vitest";
import { seed } from "@/mocks/seed";
import { workspace, initializePortal, stageEvent } from "@/mocks/candidateData";
import {
  completion,
  applicationSchema,
  fileSchema,
  maxResumeBytes,
  registerSchema,
  recommended,
} from "@/features/candidate/model";
it("seeds distinct account scopes, live stages and recommendation inputs", () => {
  const db = seed(),
    p = initializePortal(db),
    a = workspace(db, p.accounts[0]),
    b = workspace(db, p.accounts[1]);
  expect(a.applications.length).toBe(2);
  expect(
    a.applications.some((x) => b.applications.some((y) => y.id === x.id)),
  ).toBe(false);
  expect(completion(a.profile)).toBeGreaterThan(completion(b.profile));
  const before = a.applications[0].submitted.name;
  a.profile.name = "Edited";
  expect(a.applications[0].submitted.name).toBe(before);
  expect(
    recommended(a.jobs, a.profile, a.applications).every(
      (j) => j.status === "Open",
    ),
  ).toBe(true);
  const n = b.notifications.length;
  stageEvent(db, a.applications[0].id, "Rejected");
  expect(workspace(db, p.accounts[0]).notifications[0].title).toBe(
    "Application rejected",
  );
  expect(workspace(db, p.accounts[1]).notifications.length).toBe(n);
});
it("rejects invalid submissions, resume metadata and mismatched registration", () => {
  const db = seed(),
    p = initializePortal(db),
    s = p.applications[0].submitted;
  expect(applicationSchema.safeParse({ ...s, phone: "oops" }).success).toBe(
    false,
  );
  expect(applicationSchema.safeParse({ ...s, stage: "Hired" }).success).toBe(
    false,
  );
  expect(
    fileSchema.safeParse({ name: "bad.pdf", size: maxResumeBytes + 1 }).success,
  ).toBe(false);
  expect(
    registerSchema.safeParse({
      name: "Demo",
      email: "demo@example.com",
      password: "demoonly1",
      confirm: "different",
      terms: true,
    }).success,
  ).toBe(false);
});
