import { it, expect } from "vitest";
import {
  applicationSchema,
  fileSchema,
  maxResumeBytes,
  registerSchema,
} from "@/features/candidate/model";
it("rejects invalid submissions, resume metadata and mismatched registration", () => {
  const s = {
    jobId: "job",
    resumeId: "resume",
    name: "Applicant",
    email: "person@example.org",
    phone: "1234567890",
    skills: "React",
    experience: 2,
    notice: 0,
    availability: "Available",
    coverLetter: "",
  };
  expect(applicationSchema.safeParse(s).success).toBe(true);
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
