import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { PortalAccountSwitch } from "./PortalAccountSwitch";
import { api } from "@/services/api";
import { useSession, type Account } from "@/stores/session";
const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1, "Enter your password"),
  remember: z.boolean(),
});
export function Login() {
  const go = useNavigate(),
    session = useSession();
  const [show, setShow] = useState(false),
    [error, setError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { remember: false },
  });
  if (session.role === "Candidate")
    return <PortalAccountSwitch portal="Recruiter" />;
  if (session.role === "Recruiter" || session.role === "Viewer")
    return <Navigate to="/recruiter/dashboard" replace />;
  return (
    <>
      <h1>Recruiter Workspace</h1>
      <p>Sign in to the DEFITEX recruiter workspace.</p>
      <form
        noValidate
        onSubmit={handleSubmit(async (v) => {
          try {
            session.login(await api<Account>("auth/login", "POST", v));
            go("/recruiter/dashboard");
          } catch (e) {
            setError((e as Error).message);
          }
        })}
      >
        <label>
          Email
          <input autoComplete="username" type="email" {...register("email")} />
          <small className="error">{errors.email?.message}</small>
        </label>
        <label>
          Password
          <div className="password">
            <input
              type={show ? "text" : "password"}
              autoComplete="current-password"
              {...register("password")}
            />
            <button
              type="button"
              aria-label={show ? "Hide password" : "Show password"}
              onClick={() => setShow(!show)}
            >
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <small className="error">{errors.password?.message}</small>
        </label>
        <label className="check">
          <input type="checkbox" {...register("remember")} />
          Remember me
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn primary" disabled={isSubmitting}>
          {isSubmitting ? "Signing in…" : "Sign in"} <ArrowRight size={15} />
        </button>
      </form>
      <footer>
        <Link className="text-link" to="/candidate/login">
          Candidate sign in
        </Link>
        <Link className="text-link" to="/candidate/register">
          Create candidate account
        </Link>
      </footer>
    </>
  );
}
