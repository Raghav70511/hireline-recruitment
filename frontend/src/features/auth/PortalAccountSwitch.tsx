import { Link } from "react-router-dom";
import { useSession } from "@/stores/session";

export function PortalAccountSwitch({
  portal,
}: {
  portal: "Recruiter" | "Candidate";
}) {
  const logout = useSession((s) => s.logout);
  const current = portal === "Recruiter" ? "candidate" : "recruiter";
  return (
    <>
      <h1>{portal} sign in</h1>
      <p>You’re currently signed in to the {current} workspace.</p>
      <footer>
        <Link className="btn" to={`/${current}/dashboard`}>
          Return to workspace
        </Link>
        <button className="btn primary" onClick={logout}>
          Sign out to continue
        </button>
      </footer>
    </>
  );
}
