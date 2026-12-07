import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useWrite } from "@/services/api";
import { candidateSchema, jobSchema, type Candidate, type Job } from "@/types";
import { stages, statuses, availability } from "@/constants/options";
import { day } from "@/utils/display";
import { State } from "@/components/feedback/State";
type Field = {
  key: string;
  label: string;
  type?: string;
  options?: readonly string[] | { label: string; value: string }[];
};
const commonJob: Field[] = [
  { key: "title", label: "Job title" },
  { key: "department", label: "Department" },
  { key: "location", label: "Location" },
  {
    key: "employmentType",
    label: "Employment type",
    options: ["Full-time", "Part-time", "Contract", "Internship"],
  },
  { key: "experience", label: "Experience requirement" },
  { key: "openings", label: "Number of openings", type: "number" },
  { key: "status", label: "Status", options: statuses },
  { key: "description", label: "Job description", type: "textarea" },
];
export function RecordForm({
  group,
  record,
  jobs,
  done,
}: {
  group: "jobs" | "candidates";
  record?: Job | Candidate;
  jobs: Job[];
  done: () => void;
}) {
  const isJob = group === "jobs",
    write = useWrite();
  const fields: Field[] = isJob
    ? commonJob
    : [
        { key: "name", label: "Full name" },
        { key: "email", label: "Email", type: "email" },
        { key: "phone", label: "Phone number" },
        {
          key: "jobId",
          label: "Applied job",
          options: jobs.map((j) => ({ value: j.id, label: j.title })),
        },
        { key: "skills", label: "Skills (comma separated)" },
        { key: "experience", label: "Years of experience", type: "number" },
        { key: "notice", label: "Notice period (days)", type: "number" },
        { key: "availability", label: "Availability", options: availability },
        { key: "stage", label: "Hiring stage", options: stages },
        { key: "date", label: "Application date", type: "date" },
        { key: "notes", label: "Recruiter notes", type: "textarea" },
      ];
  const schema: z.ZodType<
    Record<string, unknown>,
    Record<string, unknown>
  > = isJob ? jobSchema : candidateSchema;
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Record<string, unknown>>({
    resolver: zodResolver(schema),
    defaultValues:
      record ||
      (isJob
        ? { openings: 1, status: "Open", employmentType: "Full-time" }
        : {
            date: day(),
            availability: "Available",
            stage: "Applied",
            notes: "",
            skills: "",
          }),
  });
  return (
    <form
      noValidate
      onSubmit={handleSubmit((body) =>
        write.mutate(
          {
            path: group + (record ? "/" + record.id : ""),
            method: record ? "PATCH" : "POST",
            body:
              record && "version" in record
                ? { ...body, version: record.version }
                : body,
          },
          { onSuccess: done },
        ),
      )}
    >
      <div className="form-grid">
        {fields.map((f) => (
          <label key={f.key} className={f.type === "textarea" ? "wide" : ""}>
            {f.label}
            {f.options ? (
              <select {...register(f.key)}>
                <option value="">Select…</option>
                {f.options.map((x) =>
                  typeof x === "string" ? (
                    <option key={x}>{x}</option>
                  ) : (
                    <option key={x.value} value={x.value}>
                      {x.label}
                    </option>
                  ),
                )}
              </select>
            ) : f.type === "textarea" ? (
              <textarea rows={3} {...register(f.key)} />
            ) : (
              <input
                type={f.type || "text"}
                {...register(f.key, {
                  setValueAs: (v) =>
                    f.type === "number" && v === "" ? NaN : v,
                })}
              />
            )}
            <small className="error">{errors[f.key]?.message}</small>
          </label>
        ))}
      </div>
      <State error={write.error} />
      <footer>
        <button type="button" className="btn" onClick={done}>
          Cancel
        </button>
        <button className="btn primary" disabled={write.isPending}>
          Save {isJob ? "job" : "candidate"}
        </button>
      </footer>
    </form>
  );
}
