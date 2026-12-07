import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, BriefcaseBusiness, Check, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import "./portal-selection.css";

const portals = [
  {
    role: "Recruiter",
    path: "/recruiter/login",
    icon: BriefcaseBusiness,
    description:
      "Find talent, manage jobs and streamline your hiring process with AI.",
  },
  {
    role: "Candidate",
    path: "/candidate/login",
    icon: UserRound,
    description:
      "Discover opportunities, apply for jobs and track your career journey.",
  },
] as const;

export function PortalSelectionPage() {
  const [selected, select] = useState<(typeof portals)[number]>();
  const navigate = useNavigate();
  return (
    <main className="portal-entry">
      <div className="portal-entry-inner">
        <header className="portal-intro">
          <img src="/mark.svg" width="52" height="52" alt="" />
          <h1>Welcome to Hireline</h1>
          <p>Recruitment made smarter.</p>
        </header>
        <form
          className="portal-picker"
          onSubmit={(event) => {
            event.preventDefault();
            if (selected) navigate(selected.path);
          }}
        >
          <fieldset>
            <legend>How would you like to continue?</legend>
            <div className="portal-options">
              {portals.map((portal) => (
                <label className="portal-option" key={portal.role}>
                  <input
                    type="radio"
                    name="portal"
                    value={portal.role}
                    checked={selected === portal}
                    aria-labelledby={portal.role + "-label"}
                    aria-describedby={portal.role + "-description"}
                    onChange={() => select(portal)}
                  />
                  <span className="portal-option-body">
                    <span className="portal-option-top" aria-hidden="true">
                      <span className="portal-symbol">
                        <portal.icon size={25} strokeWidth={1.7} />
                      </span>
                      <span className="portal-indicator">
                        {selected === portal && (
                          <Check size={12} strokeWidth={3} />
                        )}
                      </span>
                    </span>
                    <strong id={portal.role + "-label"}>
                      I'm a {portal.role}
                    </strong>
                    <span
                      className="portal-description"
                      id={portal.role + "-description"}
                    >
                      {portal.description}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <Button
            type="submit"
            className="portal-continue"
            disabled={!selected}
          >
            {selected ? "Continue as " + selected.role : "Continue"}{" "}
            <ArrowRight size={17} />
          </Button>
        </form>
      </div>
    </main>
  );
}
