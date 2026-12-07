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
const headerAliases: Partial<Record<Field, string[]>> = {
  jobId: ["job id", "job title"],
  notice: ["notice days"],
};
export function mapColumns(headers: string[]): Raw {
  const normalize = (value: string) =>
    value.toLowerCase().replace(/[\s_-]/g, "");
  return Object.fromEntries(
    fields.map((key) => [
      key,
      headers.find((header) =>
        [key, labels[key], ...(headerAliases[key] || [])].some(
          (alias) => normalize(alias) === normalize(header),
        ),
      ) || "",
    ]),
  );
}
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
    const idMatch = jobs.find(
      (j) => j.id.toLowerCase() === v.jobId.toLowerCase(),
    );
    const titleMatches = jobs.filter(
      (j) => j.title.toLowerCase() === v.jobId.toLowerCase(),
    );
    const job =
      idMatch || (titleMatches.length === 1 ? titleMatches[0] : undefined);
    v.jobId = job?.id || v.jobId;
    const errors: string[] = [];
    if (!job)
      errors.push(
        titleMatches.length > 1
          ? "Applied job: Multiple jobs have this title. Use the job ID."
          : "Applied job: Missing or unknown job. Choose an existing job ID or exact title.",
      );
    if (!v.experience) errors.push("Years of experience: Required");
    if (
      !v.notice ||
      !Number.isInteger(Number(v.notice)) ||
      Number(v.notice) < 0
    )
      errors.push("Notice period: Enter whole days, such as 0, 15, or 30.");
    if (v.notice && Number(v.notice) > 2147483647)
      errors.push("Notice period: Must be at most 2147483647 days.");
    if (
      v.experience &&
      (Number(v.experience) > 999.99 ||
        Math.abs(
          Number(v.experience) * 100 - Math.round(Number(v.experience) * 100),
        ) > 1e-8)
    )
      errors.push(
        "Years of experience: Enter 0–999.99 with at most two decimal places.",
      );
    if (!availability.includes(v.availability as (typeof availability)[number]))
      errors.push(
        "Availability: Use Available, Serving notice, or Unavailable. Enter notice days in Notice period.",
      );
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
