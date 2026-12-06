import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useSession } from "@/stores/session";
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
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { remember: false },
  });
  if (session.role)
    return (
      <Navigate
        to={
          session.role === "Candidate"
            ? "/candidate/dashboard"
            : "/recruiter/dashboard"
        }
        replace
      />
    );
  return (
    <>
      <h1>Welcome back</h1>
      <p>Sign in to the DEFITEX recruiter workspace.</p>
      <form
        noValidate
        onSubmit={handleSubmit((v) => {
          const email = v.email.toLowerCase();
          if (
            !["recruiter@defitex.demo", "viewer@defitex.demo"].includes(
              email,
            ) ||
            v.password !== "Hireline123"
          )
            return setError("Check the demo email and password below.");
          session.login(
            email.startsWith("viewer") ? "Viewer" : "Recruiter",
            v.remember,
          );
          go("/recruiter/dashboard");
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
        <button className="btn primary">
          Sign in <ArrowRight size={15} />
        </button>
      </form>
      <div className="demo">
        <strong>Demo credentials</strong>
        <p>
          recruiter@defitex.demo
          <br />
          viewer@defitex.demo
          <br />
          Password · Hireline123
        </p>
        <small>Authentication is simulated for this local demo.</small>
      </div>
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
