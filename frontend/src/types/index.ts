import { z } from "zod";
import { stages, statuses, availability } from "@/constants/options";
const required = z.string().trim().min(1, "Required");
const count = z.coerce.number().int().nonnegative();
export const jobSchema = z.object({
  title: required,
  department: required,
  location: required,
  employmentType: required,
  experience: required,
  openings: count.min(1),
  description: required,
  status: z.enum(statuses),
});
export const candidateSchema = z.object({
  name: required,
  email: z.string().trim().email(),
  phone: z
    .string()
    .regex(/^\+?[\d ()-]{7,22}$/, "Enter a valid phone number")
    .refine(
      (v) => /^\d{7,15}$/.test(v.replace(/\D/g, "")),
      "Enter 7–15 digits",
    ),
  jobId: required,
  skills: z.string(),
  experience: z.coerce.number().nonnegative(),
  notice: count,
  availability: z.enum(availability),
  stage: z.enum(stages),
  date: z.string().date("Enter a valid date in YYYY-MM-DD format"),
  notes: z.string(),
});
export type Job = z.infer<typeof jobSchema> & { id: string; date: string };
export type Candidate = z.infer<typeof candidateSchema> & {
  id: string;
  version: number;
};
export type Stage = Candidate["stage"];
export type Role = "Recruiter" | "Viewer" | "Candidate";
export interface Doc {
  id: string;
  name: string;
  size: number;
  date: string;
  readyAt: number;
  section?: string;
  content?: string;
}
export interface Activity {
  id: string;
  text: string;
  date: string;
  kind: "candidate" | "job" | "document" | "stage";
}
export interface Action {
  id: string;
  candidateId: string;
  name: string;
  from: Stage;
  to: Stage;
  version: number;
  status: "pending" | "confirmed" | "cancelled";
}
export interface Reply {
  text: string;
  sources?: string[];
  action?: Action;
}
export interface DB {
 portal?:import("@/mocks/candidateData").PortalData;
  jobs: Job[];
  candidates: Candidate[];
  documents: Doc[];
  activity: Activity[];
  actions: Action[];
}
