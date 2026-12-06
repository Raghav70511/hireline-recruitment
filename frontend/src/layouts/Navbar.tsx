import { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import {
  Menu,
  Building2,
  ChevronRight,
  Search,
  Command,
  ChevronsUpDown,
  LogOut,
  Moon,
  Sun,
} from "lucide-react";
import { useSession } from "@/stores/session";
import { useTheme } from "@/hooks/useTheme";
import { Avatar } from "@/components/common/Parts";
import { nav } from "@/constants/navigation";
export function Navbar({
  page,
  openMobile,
  openSearch,
}: {
  page: string;
  openMobile: () => void;
  openSearch: () => void;
}) {
  const [profile, setProfile] = useState(false);
  const { theme, setTheme } = useTheme();
  function toggleTheme() {
    setTheme(theme === "Light" ? "Dark" : "Light");
  }
  const go = useNavigate(),
    loc = useLocation(),
    { role, logout } = useSession();
  useEffect(() => {
    setProfile(false);
  }, [loc.key]);
  return (
    <header className="topbar">
      <button
        className="icon mobile-toggle"
        onClick={() => openMobile()}
        aria-label="Open navigation"
      >
        <Menu />
      </button>
      <div className="crumb">
        <Building2 size={15} /> Workspace <ChevronRight size={13} />
        <strong>{nav.find((n) => n.path === page)?.label}</strong>
      </div>
      <div className="top-actions">
        <button
          aria-label="Search workspace"
          className="search-btn"
          onClick={() => {
            openSearch();
          }}
        >
          <Search size={15} />
          <span>Search workspace...</span>
          <kbd>
            <Command size={10} /> K
          </kbd>
        </button>
        <button
          className="icon theme-toggle"
          aria-label="Toggle theme"
          onClick={() => toggleTheme()}
        >
          {theme === "Light" ? <Moon size={16} /> : <Sun size={16} />}
        </button>
        <i />
        <button
          className="profile"
          aria-label="Profile menu"
          aria-expanded={profile}
          onClick={() => setProfile(!profile)}
        >
          <Avatar name="Alex Morgan" />
          <ChevronsUpDown size={13} />
        </button>
        {profile && (
          <div className="profile-menu">
            <strong>Alex Morgan</strong>
            <small>{role}</small>
            <Link to="/recruiter/settings">Profile & settings</Link>
            <button
              onClick={() => {
                logout();
                go("/login");
              }}
            >
              <LogOut size={15} /> Sign out
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
