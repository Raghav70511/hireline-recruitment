import { useSession } from "@/stores/session";
import { AuthLayout } from "@/layouts/AuthLayout";
import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate, Link } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RecruiterLayout } from "@/layouts/RecruiterLayout";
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
    queries: { retry: 1, staleTime: 15000 },
    mutations: { retry: false },
  },
});
document.documentElement.dataset.theme =
  localStorage.getItem("hireline.theme") || "Light";
if (
  location.pathname === "/" &&
  !useSession.getState().role &&
  !localStorage.getItem("hireline.visited")
) {
  useSession.getState().login("Recruiter");
  localStorage.setItem("hireline.visited", "1");
}
export function App() {
  const role = useSession((s) => s.role);
  return (
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <Suspense
          fallback={
            <div className="empty" role="status">
              Loading workspace…
            </div>
          }
        >
          <Routes>
            <Route
              path="/"
              element={
                <Navigate
                  replace
                  to={role ? "/recruiter/dashboard" : "/login"}
                />
              }
            />
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<Login />} />
            </Route>
            <Route
              path="/recruiter"
              element={
                role ? <RecruiterLayout /> : <Navigate replace to="/login" />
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
