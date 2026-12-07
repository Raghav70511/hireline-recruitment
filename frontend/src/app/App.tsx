import { ScreenSkeleton } from "@/components/feedback/Skeleton";
import { useSession } from "@/stores/session";
import { PortalSelectionPage } from "@/features/auth/PortalSelectionPage";
import { AuthLayout } from "@/layouts/AuthLayout";
import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, Link } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RecruiterLayout } from "@/layouts/RecruiterLayout";
const CandidateRoutes = lazy(() => import("./CandidateRoutes"));
const CandidateAuth = lazy(() =>
  import("@/features/candidate/Auth").then((m) => ({
    default: m.CandidateAuth,
  })),
);
const Dashboard = lazy(() =>
  import("@/features/dashboard/Dashboard").then((m) => ({
    default: m.Dashboard,
  })),
);
const Candidates = lazy(() =>
  import("@/features/candidates/Candidates").then((m) => ({
    default: m.Candidates,
  })),
);
const Jobs = lazy(() =>
  import("@/features/jobs/Jobs").then((m) => ({ default: m.Jobs })),
);
const Pipeline = lazy(() =>
  import("@/features/pipeline/Pipeline").then((m) => ({ default: m.Pipeline })),
);
const ImportPage = lazy(() =>
  import("@/features/csv-import/ImportPage").then((m) => ({
    default: m.ImportPage,
  })),
);
const Documents = lazy(() =>
  import("@/features/documents/Documents").then((m) => ({
    default: m.Documents,
  })),
);
const Assistant = lazy(() =>
  import("@/features/ai-assistant/Assistant").then((m) => ({
    default: m.Assistant,
  })),
);
const Settings = lazy(() =>
  import("@/features/settings/Settings").then((m) => ({ default: m.Settings })),
);
const Login = lazy(() =>
  import("@/features/auth/Login").then((m) => ({ default: m.Login })),
);
const client = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 5000, refetchInterval: 30000 },
    mutations: { retry: false },
  },
});
window.addEventListener("storage", (e) => {
  if (e.key === "hireline.auth-change") {
    client.clear();
    window.location.reload();
  }
});
useSession.subscribe((next, prev) => {
  if (next.account?.id !== prev.account?.id || next.role !== prev.role)
    client.clear();
});
document.documentElement.dataset.theme =
  localStorage.getItem("hireline.theme") || "Light";
export function App() {
  const role = useSession((s) => s.role);
  useEffect(() => {
    if (role === "Admin") window.location.replace("/admin/");
  }, [role]);
  if (role === "Admin") return null;
  return (
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <Suspense
          fallback={
            <main>
              <ScreenSkeleton />
            </main>
          }
        >
          <Routes>
            <Route
              path="/"
              element={
                role ? (
                  <Navigate
                    replace
                    to={
                      role === "Candidate"
                        ? "/candidate/dashboard"
                        : "/recruiter/dashboard"
                    }
                  />
                ) : (
                  <PortalSelectionPage />
                )
              }
            />
            <Route element={<AuthLayout />}>
              <Route
                path="/login"
                element={<Navigate replace to="/recruiter/login" />}
              />
              <Route path="/recruiter/login" element={<Login />} />
              <Route
                path="/candidate/login"
                element={<CandidateAuth key="login" />}
              />
              <Route
                path="/candidate/register"
                element={<CandidateAuth key="register" registering />}
              />
            </Route>
            <Route
              path="/recruiter"
              element={
                role === "Recruiter" || role === "Viewer" ? (
                  <RecruiterLayout />
                ) : (
                  <Navigate replace to="/recruiter/login" />
                )
              }
            >
              <Route index element={<Navigate replace to="dashboard" />} />
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="jobs" element={<Jobs />} />
              <Route path="candidates" element={<Candidates />} />
              <Route path="pipeline" element={<Pipeline />} />
              <Route path="import" element={<ImportPage />} />
              <Route path="documents" element={<Documents />} />
              <Route path="assistant" element={<Assistant />} />
              <Route path="settings" element={<Settings />} />
            </Route>
            <Route path="/candidate/*" element={<CandidateRoutes />} />
            <Route
              path="*"
              element={
                <main>
                  <h1>Page not found</h1>
                  <Link to="/">Return to workspace</Link>
                </main>
              }
            />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
