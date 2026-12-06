import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Badge } from "@/components/common/Parts";
import { seed } from "@/mocks/seed";
import { answer } from "@/mocks/assistant";
import { clean, fields } from "@/features/csv-import/clean";
describe("recruiter portal", () => {
  it("renders a readable stage label", () => {
    render(<Badge value="Interview" />);
    expect(screen.getByText("Interview")).toBeTruthy();
  });
  it("proposes without executing and handles ambiguity", () => {
    const db = seed();
    const c = db.candidates[0];
    const reply = answer("Move " + c.id + " to Interview", db);
    expect(reply.action?.status).toBe("pending");
    expect(c.stage).toBe("Applied");
    db.candidates.push({ ...c, id: "another", name: "Olivia Taylor" });
    expect(answer("Move Olivia to Interview", db).text).toMatch(/Several/);
    expect(answer("Move Olivia to Mystery", db).action).toBeUndefined();
  });
  it("requires an existing policy source", () => {
    const db = seed();
    expect(answer("What is our interview policy?", db).sources?.[0]).toContain(
      "Section 2",
    );
    db.documents = [];
    expect(answer("What is our interview policy?", db).sources).toBeUndefined();
  });
  it("normalizes rows and flags missing and duplicate data", () => {
    const db = seed();
    const row = {
      ...Object.fromEntries(
        Object.entries(db.candidates[0]).map(([k, v]) => [k, String(v)]),
      ),
      email: "  NEW@example.com ",
      stage: "interview",
      jobId: "Frontend Engineer",
    };
    const [valid, duplicate, missing] = clean(
      [row, row, { ...row, email: "x@example.com", notice: "" }],
      Object.fromEntries(fields.map((k) => [k, k])),
      db.jobs,
      db.candidates,
    );
    expect(valid.errors).toEqual([]);
    expect(valid.record?.email).toBe("new@example.com");
    expect(duplicate.errors).toContain("Duplicate email");
    expect(missing.errors.length).toBeGreaterThan(0);
  });
});
