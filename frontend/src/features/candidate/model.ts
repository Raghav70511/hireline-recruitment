import { z } from "zod";
import { candidateSchema, type Stage, type Job } from "@/types";
import { availability } from "@/constants/options";
const optionalLink = z.union([
  z.literal(""),
  z
    .string()
    .url()
    .regex(/^https?:\/\//, "Use an http or https URL"),
]);
export const identity = candidateSchema.pick({
  name: true,
  email: true,
  phone: true,
});
const numericInput = z.union([z.number(), z.string().trim().min(1)]);
export const qualifications = candidateSchema
  .pick({ skills: true, experience: true, notice: true, availability: true })
  .extend({
    skills: z.string().trim().min(1, "Enter relevant skills"),
    experience: numericInput.pipe(candidateSchema.shape.experience),
    notice: numericInput.pipe(candidateSchema.shape.notice),
  });
export const applicationSchema = identity
  .merge(qualifications)
  .extend({
    jobId: z.string().min(1),
    resumeId: z.string().min(1, "Select a resume"),
    coverLetter: z.string().max(6000),
  })
  .strict();
export const profileSchema = z.object({
  name: z.string().trim().min(1),
  email: z.string().email(),
  phone: z.union([z.literal(""), candidateSchema.shape.phone]),
  location: z.string(),
  summary: z.string(),
  skills: z.array(z.string().trim().min(1)),
  work: z.array(
    z.object({
      role: z.string().trim().min(1),
      organization: z.string().trim().min(1),
    }),
  ),
  education: z.array(
    z.object({
      qualification: z.string().trim().min(1),
      school: z.string().trim().min(1),
    }),
  ),
  experience: z.number().nonnegative().nullable(),
  notice: z.number().int().nonnegative().nullable(),
  availability: z.enum(availability).or(z.literal("")),
  portfolio: optionalLink,
  linkedin: optionalLink,
});
export const registerSchema = z
  .object({
    name: z.string().trim().min(1),
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(8, "Use at least eight characters").max(128),
    confirm: z.string(),
    terms: z.literal(true, {
      error: "Confirm registration to continue",
    }),
  })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "Passwords must match",
  });
export type Profile = z.infer<typeof profileSchema> & {
  id: string;
  accountId: string;
};
export type Submission = z.infer<typeof applicationSchema>;
const configuredResumeBytes =
  Number(import.meta.env.VITE_RESUME_MAX_BYTES) || 5 * 1024 * 1024;
export const maxResumeBytes = import.meta.env.PROD
  ? Math.min(configuredResumeBytes, 4 * 1024 * 1024)
  : configuredResumeBytes;
export const fileSchema = z.object({
  name: z.string().regex(/\.(pdf|docx)$/i, "Choose a PDF or DOCX resume"),
  size: z
    .number()
    .int()
    .positive("File is empty")
    .max(maxResumeBytes, "Resume exceeds the file size limit"),
});
export interface Resume {
  id: string;
  profileId: string;
  name: string;
  size: number;
  type: string;
  date: string;
  isDefault: boolean;
}
export interface Application {
  id: string;
  profileId: string;
  jobId: string;
  job: Job;
  submitted: Submission;
  resume: Resume | null;
  date: string;
  updated: string;
  stage: Stage;
  history: { stage: Stage; date: string }[];
}
export interface Notice {
  id: string;
  accountId: string;
  type: "submission" | "stage" | "closure";
  title: string;
  message: string;
  date: string;
  read: boolean;
  applicationId?: string;
  jobId: string;
}
export interface Account {
  id: string;
  name: string;
  email: string;
  role: "Candidate";
  created: string;
  updates: boolean;
}
export interface Workspace {
  account: Account;
  profile: Profile;
  jobs: Job[];
  applications: Application[];
  saved: { profileId: string; jobId: string; date: string }[];
  resumes: Resume[];
  notifications: Notice[];
}
export function completion(p: Profile) {
  const checks = [
    p.name,
    p.email,
    p.phone,
    p.location,
    p.skills.length,
    p.experience !== null,
    p.availability,
    p.notice !== null,
  ];
  return Math.round((checks.filter(Boolean).length * 100) / checks.length);
}
export function recommended(jobs: Job[], p: Profile, apps: Application[]) {
  return jobs
    .filter((j) => j.status === "Open" && !apps.some((a) => a.jobId === j.id))
    .map((job) => {
      const terms = (
        job.title +
        " " +
        job.description +
        " " +
        job.department
      ).toLowerCase();
      const range = job.experience.match(/\d+/g)?.map(Number) || [];
      const score =
        p.skills.filter((s) => terms.includes(s.toLowerCase())).length * 3 +
        Number(
          !!p.location &&
            p.location.toLowerCase() === job.location.toLowerCase(),
        ) +
        Number(
          p.experience !== null &&
            p.experience >= range[0] &&
            p.experience <= (range[1] ?? Infinity),
        );
      return { job, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.job.date.localeCompare(a.job.date))
    .slice(0, 3)
    .map((x) => x.job);
}
export const stageLabel = (s: Stage) =>
  s === "Applied" ? "Application submitted" : s;
