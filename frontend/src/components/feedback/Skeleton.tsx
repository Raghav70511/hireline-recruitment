import "./skeleton.css";

type Shape =
  | "selection"
  | "login"
  | "dashboard"
  | "table"
  | "cards"
  | "board"
  | "form"
  | "chat"
  | "list";

function shapeFor(path: string): Shape {
  const [, portal, page, detail] = path.split("/");
  if (!portal) return "selection";
  if (portal === "login" || page === "login" || page === "register")
    return "login";
  if (!page || page === "dashboard") return "dashboard";
  if (page === "pipeline") return "board";
  if (page === "assistant") return "chat";
  if (
    portal === "recruiter" &&
    ["jobs", "candidates", "documents"].includes(page)
  )
    return "table";
  if (
    portal === "candidate" &&
    !detail &&
    ["jobs", "saved-jobs"].includes(page)
  )
    return "cards";
  if (detail || ["settings", "profile", "import"].includes(page)) return "form";
  return "list";
}

function Lines({ count = 2 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <span className="sk-line" key={i} />
      ))}
    </>
  );
}

function Panels({ count, lines }: { count: number; lines: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <div className="sk-panel" key={i}>
          <Lines count={lines} />
        </div>
      ))}
    </>
  );
}

export function InlineSkeleton({ label }: { label: string }) {
  return (
    <div className="sk-inline" role="status" aria-label={label}>
      <span aria-hidden="true" className="sk-line" />
    </div>
  );
}

export function ScreenSkeleton({
  path = window.location.pathname,
}: {
  path?: string;
}) {
  const shape = shapeFor(path);
  const publicPage = shape === "selection" || shape === "login";
  return (
    <div
      className={"sk-screen sk-" + shape}
      role="status"
      aria-label="Loading page"
    >
      <div aria-hidden="true" className="sk-content">
        <div className="sk-heading">
          {publicPage && <span className="sk-mark" />}
          <Lines />
        </div>
        <div className="sk-grid">
          {shape === "selection" && <Panels count={2} lines={3} />}
          {shape === "dashboard" && (
            <>
              <Panels count={4} lines={2} />
              <div className="sk-chart" />
            </>
          )}
          {shape === "cards" && <Panels count={6} lines={4} />}
          {shape === "board" && <Panels count={6} lines={6} />}
          {shape === "chat" && <Panels count={2} lines={5} />}
          {(shape === "form" || shape === "login") && (
            <Panels count={1} lines={4} />
          )}
          {(shape === "list" || shape === "table") && (
            <Panels count={1} lines={6} />
          )}
        </div>
        {shape === "selection" && <span className="sk-submit" />}
      </div>
    </div>
  );
}
