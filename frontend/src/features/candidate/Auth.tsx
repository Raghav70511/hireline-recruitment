import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useSession } from "@/stores/session";
import { useWrite } from "@/services/api";
import { registerSchema } from "./model";
export function CandidateAuth({
  registering = false,
}: {
  registering?: boolean;
}) {
  const session = useSession(),
    go = useNavigate(),
    write = useWrite<{ token: string }>();
  const [show, setShow] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<{
    name: string;
    email: string;
    password: string;
    confirm: string;
    terms: boolean;
    remember: boolean;
  }>();
  if (session.role === "Candidate")
    return <Navigate replace to="/candidate/dashboard" />;
  if (session.role)
    return (
      <>
        <h1>Candidate sign in</h1>
        <p>You’re currently signed in to the recruiter workspace.</p>
        <footer>
          <Link className="btn" to="/recruiter/dashboard">
            Return to workspace
          </Link>
          <button className="btn primary" onClick={session.logout}>
            Sign out to continue
          </button>
        </footer>
      </>
    );
  return (
    <>
      <h1>{registering ? "Create your account" : "Candidate sign in"}</h1>
      <p>
        {registering
          ? "Use fictional details for your demo account."
          : "Explore opportunities and follow your applications."}
      </p>
      <form
        noValidate
        onSubmit={handleSubmit((values) => {
          const schema = registering
            ? registerSchema
            : z.object({
                email: z.string().email(),
                password: z.string().min(1, "Enter a password"),
              });
          const parsed = schema.safeParse(values);
          if (!parsed.success) {
            for (const i of parsed.error.issues)
              setError(i.path[0] as keyof typeof values, {
                message: i.message,
              });
            return;
          }
          write.mutate(
            {
              path: "auth/candidate/" + (registering ? "register" : "login"),
              body: parsed.data,
            },
            {
              onSuccess: ({ token }) => {
                session.login("Candidate", values.remember, token);
                go("/candidate/dashboard", { replace: true });
              },
            },
          );
        })}
      >
        {registering && (
          <label>
            Full name
            <input {...register("name")} />
            <small className="error">{errors.name?.message}</small>
          </label>
        )}
        <label>
          Email
          <input type="email" autoComplete="username" {...register("email")} />
          <small className="error">{errors.email?.message}</small>
        </label>
        <label>
          Password
          <div className="password">
            <input
              type={show ? "text" : "password"}
              autoComplete={registering ? "new-password" : "current-password"}
              {...register("password")}
            />
            <button
              type="button"
              aria-label={show ? "Hide password" : "Show password"}
              onClick={() => setShow(!show)}
            >
              {show ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          <small className="error">{errors.password?.message}</small>
        </label>
        {registering ? (
          <>
            <label>
              Confirm password
              <input
                type={show ? "text" : "password"}
                autoComplete="new-password"
                {...register("confirm")}
              />
              <small className="error">{errors.confirm?.message}</small>
            </label>
            <label className="check">
              <input type="checkbox" {...register("terms")} />I accept the demo
              terms and will use fictional information.
            </label>
            <small className="error">{errors.terms?.message}</small>
          </>
        ) : (
          <label className="check">
            <input type="checkbox" {...register("remember")} />
            Remember me
          </label>
        )}
        {write.error && (
          <p className="error" role="alert">
            {write.error.message}
          </p>
        )}
        <button className="btn primary" disabled={write.isPending}>
          {write.isPending
            ? "Please wait…"
            : registering
              ? "Create account"
              : "Sign in"}
        </button>
      </form>
      <div className="demo">
        <strong>Fictional candidate accounts</strong>
        <p>
          james.wilson@example.com
          <br />
          maya.rivera@example.com
          <br />
          Password · Hireline123
        </p>
      </div>
      <footer>
        <Link
          className="text-link"
          to={registering ? "/candidate/login" : "/candidate/register"}
        >
          {registering ? "Candidate sign in" : "Create an account"}
        </Link>
        <Link className="text-link" to="/login">
          Recruiter sign in
        </Link>
      </footer>
    </>
  );
}
