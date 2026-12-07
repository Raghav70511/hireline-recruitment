import { describe, expect, it } from "vitest";
import { clean, fields, mapColumns } from "@/features/csv-import/clean";
import type { Job } from "@/types";

const job = {
  id: "e2900e42-4a6d-52f0-b160-dbfecec0ef82",
  title: "UX Researcher",
} as Job;
const mapping = Object.fromEntries(fields.map((field) => [field, field]));
const row = {
  name: "  AARAV   MEHTA ",
  email: " AARAV@example.com ",
  phone: "+91 (98765) 01001",
  jobId: job.id,
  skills: "React, SQL",
  experience: "0",
  notice: "0",
  availability: " available ",
  stage: " applied ",
  date: "2026-12-08",
  notes: "",
};

describe("CSV validation", () => {
  it("maps common spreadsheet headers and preserves zero values", () => {
    expect(
      mapColumns([" Full_Name ", "job_id", "notice_period"]),
    ).toMatchObject({
      name: " Full_Name ",
      jobId: "job_id",
      notice: "notice_period",
    });
    const [result] = clean([row], mapping, [job], []);
    expect(result.errors).toEqual([]);
    expect(result.record).toMatchObject({
      name: "Aarav Mehta",
      experience: 0,
      notice: 0,
    });
  });

  it("explains unsupported availability even when the job ID is valid", () => {
    for (const availability of ["Immediate", "15 days", "30 days", "60 days"]) {
      const [result] = clean([{ ...row, availability }], mapping, [job], []);
      expect(result.errors.join(" ")).toContain(
        "Use Available, Serving notice, or Unavailable",
      );
    }
  });

  it("resolves a unique title and rejects ambiguous or unknown jobs", () => {
    expect(
      clean([{ ...row, jobId: "ux researcher" }], mapping, [job], [])[0].record
        ?.jobId,
    ).toBe(job.id);
    expect(
      clean(
        [{ ...row, jobId: job.title }],
        mapping,
        [job, { ...job, id: "other" }],
        [],
      )[0].errors.join(" "),
    ).toContain("Multiple jobs");
    expect(clean([row], mapping, [], [])[0].errors.join(" ")).toContain(
      "unknown job",
    );
  });

  it("rejects invalid backend numeric formats and duplicate emails", () => {
    expect(
      clean(
        [{ ...row, notice: "15 days", experience: "1.234" }],
        mapping,
        [job],
        [],
      )[0].errors.join(" "),
    ).toContain("whole days");
    expect(clean([row, row], mapping, [job], [])[1].errors).toContain(
      "Duplicate email",
    );
  });
});
