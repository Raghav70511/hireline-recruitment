import { Outlet } from "react-router-dom";
export function AuthLayout() {
  return (
    <main className="auth">
      <section className="login panel">
        <div className="brand">
          <img src="/mark.svg" alt="" />
          Hireline
        </div>
        <Outlet />
      </section>
    </main>
  );
}
