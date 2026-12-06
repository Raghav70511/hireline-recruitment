import { useTheme } from "@/hooks/useTheme";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import { Heading, Person } from "@/components/common/Parts";
import { Modal } from "@/components/ui/Dialog";
import { State } from "@/components/feedback/State";
import { useSession } from "@/stores/session";
import { useWrite } from "@/services/api";
import type { Role } from "@/types";
export function Settings() {
  const session = useSession(),
    go = useNavigate(),
    write = useWrite();
  const { theme, setTheme } = useTheme();
  const [reset, setReset] = useState(false),
    [success, setSuccess] = useState(false);
  return (
    <>
      <Heading
        title="Settings"
        description="Manage your profile, appearance, and demo workspace."
      />
      <section className="panel settings">
        <h2>Profile</h2>
        <Person
          name="Alex Morgan"
          email={session.role?.toLowerCase() + "@defitex.demo"}
        />
        <div className="setting">
          <div>
            <h3>Demo role</h3>
            <p>
              {session.role === "Recruiter"
                ? "Can manage records, import candidates, and approve assistant actions."
                : "Can browse records and ask the assistant questions."}
            </p>
          </div>
          <select
            aria-label="Demo role"
            value={session.role!}
            onChange={(e) =>
              session.login(
                e.target.value as Role,
                !!localStorage.getItem("hireline.session"),
              )
            }
          >
            <option>Recruiter</option>
            <option>Viewer</option>
          </select>
        </div>
        <div className="setting">
          <div>
            <h3>Appearance</h3>
            <p>Choose a workspace theme.</p>
          </div>
          <select
            aria-label="Appearance"
            value={theme}
            onChange={(e) => {
              setTheme(e.target.value);
            }}
          >
            <option>Light</option>
            <option>Dark</option>
          </select>
        </div>
        {session.role === "Recruiter" && (
          <div className="setting">
            <div>
              <h3>Reset demo data</h3>
              <p>Restore seed records and clear conversations.</p>
            </div>
            <button
              className="btn danger"
              onClick={() => {
                write.reset();
                setReset(true);
              }}
            >
              Reset data
            </button>
          </div>
        )}
        {success && <p role="status">Demo data restored.</p>}
        <button
          className="btn"
          onClick={() => {
            session.logout();
            go("/login");
          }}
        >
          <LogOut size={15} />
          Sign out
        </button>
      </section>
      {reset && (
        <Modal title="Reset demo workspace?" close={() => setReset(false)}>
          <p>
            Your local edits, imports, uploads, and conversations will be
            removed.
          </p>
          <State error={write.error} />
          <footer>
            <button className="btn" onClick={() => setReset(false)}>
              Cancel
            </button>
            <button
              disabled={write.isPending}
              className="btn danger"
              onClick={() =>
                write.mutate(
                  { path: "reset" },
                  {
                    onSuccess: () => {
                      localStorage.removeItem("hireline.chats");
                      setReset(false);
                      setSuccess(true);
                    },
                  },
                )
              }
            >
              Restore demo data
            </button>
          </footer>
        </Modal>
      )}
    </>
  );
}
