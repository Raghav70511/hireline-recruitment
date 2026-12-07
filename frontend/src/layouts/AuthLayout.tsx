import { ArrowLeft } from "lucide-react";
import { Link, Outlet } from "react-router-dom";
import { useSession } from "@/stores/session";
export function AuthLayout() {
  const role = useSession((s) => s.role);
  return (
    <main className="auth">
      <section className="login panel">
        <div className="brand">
          <img src="/mark.svg" alt="" />
          Hireline
        </div>
        <Outlet />
        {!role && (
          <Link className="auth-back" to="/">
            <ArrowLeft size={13} />
            Back to portal selection
          </Link>
        )}
      </section>
    </main>
  );
}
