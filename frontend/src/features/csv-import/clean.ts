import { candidateSchema, type Job, type Candidate } from "@/types";
import { stages, availability } from "@/constants/options";
export const fields = [
  "name",
  "email",
  "phone",
  "jobId",
  "skills",
  "experience",
  "notice",
  "availability",
  "stage",
  "date",
  "notes",
] as const;
export type Field = (typeof fields)[number];
export const labels: Record<Field, string> = {
  name: "Full name",
  email: "Email",
  phone: "Phone number",
  jobId: "Applied job",
  skills: "Skills",
  experience: "Years of experience",
  notice: "Notice period",
  availability: "Availability",
  stage: "Hiring stage",
  date: "Application date",
  notes: "Recruiter notes",
};
export type Raw = Record<string, string>;
export function clean(rows: Raw[], mapping: Raw, jobs: Job[], cs: Candidate[]) {
  const seen = new Set(cs.map((c) => c.email.toLowerCase()));
  return rows.map((row, index) => {
    const v = Object.fromEntries(
      fields.map((k) => [k, (row[mapping[k]] || "").trim()]),
    );
    v.name = v.name.replace(/\s+/g, " ");
    if (v.name === v.name.toLowerCase() || v.name === v.name.toUpperCase())
      v.name = v.name
        .toLowerCase()
        .replace(/\b\p{L}/gu, (x) => x.toUpperCase());
    v.email = v.email.toLowerCase();
    v.phone = v.phone.replace(/[ ().-]/g, "");
    v.stage =
      stages.find((x) => x.toLowerCase() === v.stage.toLowerCase()) || v.stage;
    v.availability =
      availability.find(
        (x) => x.toLowerCase() === v.availability.toLowerCase(),
      ) || v.availability;
    const job = jobs.find((j) =>
      [j.id, j.title].some((x) => x.toLowerCase() === v.jobId.toLowerCase()),
    );
    v.jobId = job?.id || v.jobId;
    const errors: string[] = [];
    if (!job) errors.push("Missing or unknown job");
    if (!v.notice || !v.experience)
      errors.push("Experience and notice period are required");
    const parsed = candidateSchema.safeParse(v);
    if (!parsed.success)
      errors.push(
        ...parsed.error.issues.map(
          (i) => labels[i.path[0] as Field] + ": " + i.message,
        ),
      );
    if (seen.has(v.email)) errors.push("Duplicate email");
    if (!errors.length) seen.add(v.email);
    return {
      row: index + 2,
      value: v,
      errors,
      record: parsed.success ? parsed.data : undefined,
    };
  });
}
