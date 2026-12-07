import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Badge } from "@/components/common/Parts";
import type { Job } from "@/types";
import { clean, fields } from "@/features/csv-import/clean";
describe("recruiter portal", () => {
  it("renders a readable stage label", () => {
    render(<Badge value="Interview" />);
    expect(screen.getByText("Interview")).toBeTruthy();
  });
  it("normalizes rows and flags missing and duplicate data", () => {
    const job: Job = {
      id: "test-job",
      title: "Developer",
      status: "Open",
      date: "2026-01-01",
      department: "Design",
      location: "Remote",
      experience: "1 year",
      employmentType: "Full-time",
      openings: 1,
      description: "Test role",
    };
    const row = {
      name: "Applicant",
      phone: "1234567890",
      skills: "React",
      notice: "0",
      experience: "2",
      availability: "Available",
      date: "2026-01-01",
      notes: "",
      email: "  NEW@example.com ",
      stage: "interview",
      jobId: job.title,
    };
    const [valid, duplicate, missing] = clean(
      [row, row, { ...row, email: "x@example.com", notice: "" }],
      Object.fromEntries(fields.map((k) => [k, k])),
      [job],
      [],
    );
    expect(valid.errors).toEqual([]);
    expect(valid.record?.email).toBe("new@example.com");
    expect(duplicate.errors).toContain("Duplicate email");
    expect(missing.errors.length).toBeGreaterThan(0);
  });
});
