import { Link, NavLink } from "react-router-dom";
import { Building2, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { nav } from "@/constants/navigation";
export function Sidebar({
  mini,
  toggle,
}: {
  mini: boolean;
  toggle: () => void;
}) {
  function item(n: (typeof nav)[number]) {
    return (
      <NavLink key={n.path} to={"/recruiter/" + n.path} title={n.label}>
        <n.icon size={18} />
        <span>{n.label}</span>
        {n.path === "assistant" && <b className="ai-label">AI</b>}
      </NavLink>
    );
  }
  return (
    <aside className="sidebar">
      <Link className="brand" to="/recruiter/dashboard">
        <img alt="" src="/mark.svg" />
        <span>Hireline</span>
      </Link>
      <div className="workspace">
        <span className="workspace-icon">
          <Building2 size={18} />
        </span>
        <span>
          <strong>DEFITEX</strong>
          <small>Recruiter workspace</small>
        </span>
      </div>
      <nav>
        <label>Workspace</label>
        {nav.slice(0, 4).map(item)}
        <label>Tools</label>
        {nav.slice(4, 7).map(item)}
      </nav>
      <div className="side-bottom">
        <nav>{item(nav[7])}</nav>
        <button
          className="sidebar-collapse"
          aria-label={mini ? "Expand sidebar" : "Collapse sidebar"}
          onClick={toggle}
        >
          {mini ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          <span>Collapse sidebar</span>
        </button>
      </div>
    </aside>
  );
}
