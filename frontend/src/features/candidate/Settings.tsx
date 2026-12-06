import { Heading, Person } from "@/components/common/Parts";
import { State } from "@/components/feedback/State";
import { useTheme } from "@/hooks/useTheme";
import { useCandidateLogout } from "@/layouts/CandidateLayout";
import { useWrite } from "@/services/api";
import { useWorkspace } from "./shared";
export function CandidateSettings() {
  const w = useWorkspace(),
    write = useWrite(),
    logout = useCandidateLogout(),
    { theme, setTheme } = useTheme();
  return (
    <>
      <Heading
        title="Settings"
        description="Manage your candidate account and in-app preferences."
      />
      <section className="panel settings">
        <h2>Candidate account</h2>
        <Person name={w.account.name} email={w.account.email} />
        <small>Created {w.account.created}</small>
        <div className="setting">
          <div>
            <h3>Appearance</h3>
            <p>Choose your workspace theme.</p>
          </div>
          <select
            aria-label="Appearance"
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
          >
            <option>Light</option>
            <option>Dark</option>
          </select>
        </div>
        <div className="setting">
          <div>
            <h3>In-app notifications</h3>
            <p>Receive new submission, stage, and job closure updates.</p>
          </div>
          <input
            type="checkbox"
            aria-label="In-app notifications"
            checked={w.account.updates}
            disabled={write.isPending}
            onChange={(e) =>
              write.mutate({
                path: "candidate/settings",
                method: "PATCH",
                body: { updates: e.target.checked },
              })
            }
          />
        </div>
        <State error={write.error} />
        <button className="btn" onClick={logout}>
          Sign out of account
        </button>
      </section>
    </>
  );
}
