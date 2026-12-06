import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  LayoutDashboard,
  Compass,
  Files,
  Bookmark,
  UserRound,
  FileText,
  Bell,
  Settings2,
  Menu,
  ChevronDown,
  LogOut,
  ChevronRight,
  BriefcaseBusiness,
} from "lucide-react";
import { useSession } from "@/stores/session";
import { api } from "@/services/api";
import { Avatar } from "@/components/common/Parts";
import { State } from "@/components/feedback/State";
import type { Workspace } from "@/features/candidate/model";
import "@/styles/candidate.css";
const nav = [
  ["dashboard", "Dashboard", LayoutDashboard],
  ["jobs", "Explore jobs", Compass],
  ["applications", "My applications", Files],
  ["saved-jobs", "Saved jobs", Bookmark],
  ["profile", "My profile", UserRound],
  ["resume", "My resume", FileText],
  ["notifications", "Notifications", Bell],
  ["settings", "Settings", Settings2],
] as const;
export function useCandidateLogout() {
  const logout = useSession((s) => s.logout),
    go = useNavigate();
  return async () => {
    try {
      await api("candidate/logout", "POST");
    } catch {
      // Local sign-out also clears expired demo sessions after a workspace reset.
    } finally {
      logout();
      go("/candidate/login", { replace: true });
    }
  };
}
export function CandidateLayout() {
  const loc = useLocation(),
    token = useSession((s) => s.token),
    logout = useCandidateLogout();
  const [mobile, setMobile] = useState(false),
    [menu, setMenu] = useState(false);
  const q = useQuery({
    queryKey: ["candidate-workspace", token],
    queryFn: ({ signal }) =>
      api<Workspace>("candidate/workspace", "GET", undefined, signal),
  });
  const label = nav.find((n) => n[0] === loc.pathname.split("/")[2])?.[1];
  useEffect(() => {
    setMobile(false);
    setMenu(false);
    document.title = label + " · Hireline";
  }, [loc.key, label]);
  const unread = q.data?.notifications.filter((n) => !n.read).length || 0;
  return (
    <div className={"shell candidate-shell " + (mobile ? "mobile-open" : "")}>
      {mobile && (
        <button
          className="scrim"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className="sidebar">
        <Link className="brand" to="/candidate/dashboard">
          <img src="/mark.svg" alt="" />
          <span>Hireline</span>
        </Link>
        <div className="workspace">
          <span className="workspace-icon">
            <BriefcaseBusiness size={17} />
          </span>
          <div>
            <strong>DEFITEX</strong>
            <small>Candidate workspace</small>
          </div>
        </div>
        <nav aria-label="Candidate navigation">
          {nav.map(([path, name, Icon], i) => (
            <div key={path}>
              {(i === 0 || i === 4) && (
                <label>{i === 0 ? "Job search" : "Account"}</label>
              )}
              <NavLink to={"/candidate/" + path}>
                <Icon size={17} />
                {name}
              </NavLink>
            </div>
          ))}
        </nav>
        <div className="side-bottom">
          <button className="btn" onClick={logout}>
            <LogOut size={15} />
            Sign out
          </button>
        </div>
      </aside>
      <div className="content">
        <header className="topbar">
          <button
            className="icon mobile-toggle"
            aria-label="Open navigation"
            onClick={() => setMobile(true)}
          >
            <Menu />
          </button>
          <div className="crumb">
            Candidate portal <ChevronRight size={13} />
            <strong>{label}</strong>
          </div>
          <div className="top-actions">
            <Link
              aria-label={"Notifications, " + unread + " unread"}
              className="bell"
              to="/candidate/notifications"
            >
              <Bell size={18} />
              {unread > 0 && <b>{unread}</b>}
            </Link>
            <i />
            <button
              className="profile"
              aria-label="Profile menu"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              <Avatar name={q.data?.profile.name || "Candidate"} />
              <ChevronDown size={12} />
            </button>
            {menu && (
              <div className="profile-menu">
                <strong>{q.data?.profile.name}</strong>
                <Link to="/candidate/profile">My profile</Link>
                <button onClick={logout}>Sign out</button>
              </div>
            )}
          </div>
        </header>
        <main>
          {q.isPending ? (
            <div className="skeleton" role="status">
              Loading candidate workspace…
            </div>
          ) : q.error ? (
            <>
              <State error={q.error} />
              <button className="btn" onClick={() => q.refetch()}>
                Retry
              </button>
            </>
          ) : (
            <Outlet context={q.data} />
          )}
        </main>
      </div>
    </div>
  );
}
