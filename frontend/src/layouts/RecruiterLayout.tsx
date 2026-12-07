import { ScreenSkeleton, InlineSkeleton } from "@/components/feedback/Skeleton";
import { Suspense, useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { Search, X } from "lucide-react";
import { Modal } from "@/components/ui/Dialog";
import { useList } from "@/services/api";
import { Navbar } from "./Navbar";
import { Sidebar } from "./Sidebar";
import { nav } from "@/constants/navigation";
export function RecruiterLayout() {
  const [mini, setMini] = useState(false),
    [mobile, setMobile] = useState(false),
    [search, setSearch] = useState(false),
    [query, setQuery] = useState("");

  const loc = useLocation(),
    jobs = useList("jobs"),
    candidates = useList("candidates");
  const page = loc.pathname.split("/")[2];
  useEffect(() => {
    setMobile(false);

    setSearch(false);
    document.title =
      (nav.find((n) => n.path === page)?.label || "Workspace") + " · Hireline";
  }, [loc.key, page]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearch((x) => !x);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const results = [
    ...nav.map((n) => ({
      name: n.label,
      type: "Page",
      url: "/recruiter/" + n.path,
    })),
    ...(candidates.data || []).map((c) => ({
      name: c.name,
      type: "Candidate",
      url: "/recruiter/candidates?view=" + c.id,
    })),
    ...(jobs.data || []).map((j) => ({
      name: j.title,
      type: "Job",
      url: "/recruiter/jobs?view=" + j.id,
    })),
  ]
    .filter((x) => x.name.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 12);
  return (
    <div
      className={
        "shell " + (mini ? "mini " : "") + (mobile ? "mobile-open" : "")
      }
    >
      {mobile && (
        <button
          aria-label="Close navigation"
          className="scrim"
          onClick={() => setMobile(false)}
        />
      )}
      <Sidebar
        mini={mini}
        toggle={() => {
          setMini(!mini);
          setMobile(false);
        }}
      />
      <div className="content">
        <Navbar
          page={page}
          openMobile={() => setMobile(true)}
          openSearch={() => {
            setQuery("");
            setSearch(true);
          }}
        />
        <main>
          <Suspense fallback={<ScreenSkeleton />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      {search && (
        <Modal title="Search workspace" close={() => setSearch(false)}>
          <div className="search-input">
            <Search size={16} />
            <input
              autoFocus
              placeholder="Search pages, candidates and jobs"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button aria-label="Clear search" onClick={() => setQuery("")}>
                <X size={14} />
              </button>
            )}
          </div>
          <div className="results">
            {results.map((r) => (
              <Link key={r.url} to={r.url} onClick={() => setSearch(false)}>
                {r.name}
                <small>{r.type}</small>
              </Link>
            ))}
            {(jobs.isPending || candidates.isPending) && (
              <InlineSkeleton label="Loading search results" />
            )}
            {!jobs.isPending && !candidates.isPending && !results.length && (
              <p>No matches found.</p>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
