import type {
  Account,
  Application,
  Profile,
  Resume,
  Notice,
  Workspace,
} from "@/features/candidate/model";
export interface PortalData {
  accounts: Account[];
  profiles: Profile[];
  resumes: Resume[];
  applications: Application[];
  notifications: Notice[];
  saved: Workspace["saved"];
  verifiers: Record<string, string>;
  sessions: Record<string, string>;
}
