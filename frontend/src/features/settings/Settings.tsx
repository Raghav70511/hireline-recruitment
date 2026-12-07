import { useTheme } from "@/hooks/useTheme";
import { Heading, Person } from "@/components/common/Parts";
import { useSession } from "@/stores/session";
export function Settings() {
  const { account, logout } = useSession();
  const { theme, setTheme } = useTheme();
  if (!account) return null;
  return (
    <>
      <Heading
        title="Settings"
        description="Manage your account and appearance."
      />
      <section className="panel settings">
        <h2>Profile</h2>
        <Person name={account.name} email={account.email} />
        <div className="setting">
          <h3>Role</h3>
          <span>{account.role}</span>
        </div>
        <div className="setting">
          <h3>Appearance</h3>
          <select
            aria-label="Appearance"
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
          >
            <option>Light</option>
            <option>Dark</option>
          </select>
        </div>
        <button className="btn" onClick={logout}>
          Sign out
        </button>
      </section>
    </>
  );
}
