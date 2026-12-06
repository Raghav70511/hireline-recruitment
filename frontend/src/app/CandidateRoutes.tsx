import { lazy } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { CandidateLayout } from "@/layouts/CandidateLayout";
import { useSession } from "@/stores/session";
import { CandidateDashboard } from "@/features/candidate/Dashboard";
import { JobList, JobDetails } from "@/features/candidate/Jobs";
import {
  Applications,
  ApplicationDetails,
  Apply,
} from "@/features/candidate/Applications";
import { Resumes } from "@/features/candidate/Resumes";
import { CandidateSettings } from "@/features/candidate/Settings";
import { Notifications } from "@/features/candidate/Notifications";
const Profile = lazy(() =>
  import("@/features/candidate/Profile").then((m) => ({
    default: m.ProfilePage,
  })),
);
export default function CandidateRoutes() {
  const role = useSession((s) => s.role);
  if (role !== "Candidate")
    return (
      <Navigate
        replace
        to={role ? "/recruiter/dashboard" : "/candidate/login"}
      />
    );
  return (
    <Routes>
      <Route element={<CandidateLayout />}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<CandidateDashboard />} />
        <Route path="jobs" element={<JobList key="all" />} />
        <Route path="saved-jobs" element={<JobList key="saved" saved />} />
        <Route path="jobs/:jobId" element={<JobDetails />} />
        <Route path="jobs/:jobId/apply" element={<Apply />} />
        <Route path="applications" element={<Applications />} />
        <Route
          path="applications/:applicationId"
          element={<ApplicationDetails />}
        />
        <Route path="resume" element={<Resumes />} />
        <Route path="profile" element={<Profile />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="settings" element={<CandidateSettings />} />
        <Route
          path="*"
          element={<Navigate replace to="/candidate/dashboard" />}
        />
      </Route>
    </Routes>
  );
}
