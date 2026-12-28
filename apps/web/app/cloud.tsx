"use client";

import { PRODUCT_NAME } from "./brand";
import { useEffect, useState, ReactNode } from "react";
import { configured, client, authorization } from "./supabase";
import { Obj } from "./common";
import { ChartNoAxesColumnIncreasing, Eye, EyeOff } from "lucide-react";

export function PasswordField({ create = false, reset = false }) {
  const [visible, show] = useState(false);
  const label = reset ? "New password" : "Password";
  return (
    <>
      <label htmlFor="password">{label}</label>
      <div className="password-field">
        <input
          id="password"
          name="password"
          aria-label={label}
          type={visible ? "text" : "password"}
          autoComplete={create ? "new-password" : "current-password"}
          placeholder={label}
          required
        />
        <button
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => show(!visible)}
        >
          {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </>
  );
}

function authMessage(
  error: { code?: string; status?: number; message?: string },
  mode: string,
) {
  if (error.status === 429)
    return "Too many attempts. Wait a few minutes before trying again.";
  if (
    error.code === "otp_expired" ||
    error.code === "otp_disabled" ||
    /token has expired|invalid otp/i.test(error.message ?? "")
  )
    return "This code is incorrect or expired. Enter the latest code or request another.";
  if (error.code === "email_not_confirmed")
    return "Confirm your email before signing in. Check your spam folder too.";
  if (error.code === "invalid_credentials")
    return "Incorrect user ID, email or password.";
  if (error.code === "weak_password")
    return "Choose a stronger password. " + error.message;
  if (error.code === "same_password")
    return "Choose a password different from your current one.";
  if (error.code === "user_already_exists")
    return "Try signing in or use Forgot password?";
  if (error.code === "signup_disabled")
    return "Sign-up is disabled. Contact your workspace administrator.";
  if (error.code === "email_address_invalid")
    return "Enter a valid email address.";
  if (/error sending|sending .*email/i.test(error.message ?? ""))
    return mode === "Forgot password?"
      ? "We couldn’t send the reset email. Contact your administrator to check email delivery."
      : "We couldn’t send the confirmation email. Sign-up didn’t finish. Contact your administrator to check email delivery.";
  if (error.status && error.status >= 500)
    return "The sign-in service is unavailable. Please try again later.";
  return "Couldn’t complete this request. Check your connection and try again.";
}

export function CloudGate({
  initial,
  render,
  readiness,
}: {
  initial: string;
  render: (user: Obj, logout: () => void) => ReactNode;
  readiness: Record<string, boolean> | null;
}) {
  const [mode, setMode] = useState(
    configured ? "Checking connection" : "Setup required",
  );
  const [user, setUser] = useState<Obj>();
  const [message, notify] = useState("");
  const [busy, wait] = useState(false);
  const [email, setEmail] = useState("");
  const [verify, setVerify] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(
      () => setCooldown((n) => Math.max(0, n - 1)),
      1000,
    );
    return () => clearTimeout(timer);
  }, [cooldown]);
  const [status, setStatus] = useState<Obj>(readiness ?? {});

  async function logout() {
    await client().auth.signOut({ scope: "local" });
    location.replace("/dashboard");
  }
  useEffect(() => {
    async function check() {
      try {
        if (!configured) return setMode("Setup required");
        const query = new URLSearchParams(location.search);
        if (query.has("invalid"))
          notify("The link expired. Request a new email.");
        const { data } = await client().auth.getUser();
        if (!data.user)
          return setMode(initial === "signup" ? "Sign up" : "Sign in");
        if (query.has("recover")) return setMode("Reset password");
        const ready =
          readiness?.database && readiness.storage && readiness.auth
            ? readiness
            : await fetch("/api/ready", { cache: "no-store" }).then((r) =>
                r.json(),
              );
        setStatus(ready);
        if (!ready.auth || !ready.database || !ready.storage)
          return setMode("Setup required");
        const response = await fetch("/api/session", {
          cache: "no-store",
          headers: await authorization(),
        });
        if (response.status === 403) return setMode("Workspace access pending");
        if (response.status === 401) return setMode("Sign in");
        if (!response.ok) throw Error();
        const profile = await response.json();
        const name = data.user.user_metadata?.full_name;
        setUser({
          ...profile,
          email: data.user.email,
          displayName: typeof name === "string" ? name.trim() : "",
        });
      } catch {
        setMode("Connection interrupted");
      }
    }
    check();
  }, [readiness, initial]);
  if (user) return render(user, logout);
  const setup = mode === "Setup required",
    reset = mode === "Reset password",
    forgot = mode === "Forgot password?",
    signup = mode === "Sign up",
    login = mode === "Sign in";
  return (
    <section className="login cloud-gate">
      <div className="auth-brand">
        <ChartNoAxesColumnIncreasing aria-hidden />
        {PRODUCT_NAME}
      </div>
      <h1>
        {verify
          ? "Verify your email"
          : mode === "Checking connection"
            ? "Opening your workspace…"
            : mode}
      </h1>
      {mode === "Connection interrupted" ? (
        <>
          <p>
            We couldn’t open your session. Check your connection and try again.
          </p>
          <button onClick={() => location.reload()}>Try again</button>
          <button onClick={logout}>Sign out</button>
        </>
      ) : setup ? (
        <>
          <p>
            Your workspace will open once the service connections are ready.
          </p>
          {Object.entries({
            "Backend connection": status.backend,
            "Database connection": status.database,
            "Authentication configuration": configured && status.auth,
            "AI integration": status.ai,
            "Private storage": status.storage,
          }).map(([label, ok]) => (
            <div className="setup-row" key={label}>
              <span>{label}</span>
              <b>{ok ? "Ready" : "Pending"}</b>
            </div>
          ))}
          <p>
            Ask your administrator to finish setup. AI is optional and guided
            mode works without a key.
          </p>
          <button className="primary" onClick={() => location.reload()}>
            Check again
          </button>
          {configured && status.auth && (
            <button onClick={logout}>Sign out</button>
          )}
        </>
      ) : mode === "Workspace access pending" ? (
        <>
          <p>Ask your administrator to grant access to a workspace.</p>
          <button onClick={logout}>Sign out</button>
        </>
      ) : (
        mode !== "Checking connection" && (
          <>
            {verify ? (
              <p>
                Enter the {forgot ? "password reset" : "signup"} code sent to{" "}
                <strong>{email}</strong>. Check your spam folder too.
              </p>
            ) : signup ? (
              <p>
                Create a password and verify your email with a one-time code.
              </p>
            ) : forgot ? (
              <p>Enter your email to receive a password reset code.</p>
            ) : reset ? (
              <p>Your email is verified. Choose a new password.</p>
            ) : login ? (
              <p>
                Enter your user ID or email and password to open your workspace.
              </p>
            ) : null}
            <form
              key={mode + String(verify)}
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                const form = new FormData(e.currentTarget);
                const address = email.trim();
                const password = String(form.get("password") ?? "");
                const resend =
                  (e.nativeEvent as SubmitEvent).submitter?.id === "resend";
                wait(true);
                notify("");
                try {
                  const auth = client().auth;
                  if (verify && !resend) {
                    const { data, error } = await auth.verifyOtp({
                      email: address,
                      token: String(form.get("code")).trim(),
                      type: forgot ? "recovery" : "signup",
                    });
                    if (error) throw error;
                    if (!data.session) throw Error();
                    if (forgot) {
                      setVerify(false);
                      setMode("Reset password");
                      history.replaceState({}, "", "/dashboard?recover=1");
                    } else location.replace("/dashboard");
                    return;
                  }
                  if (signup || forgot) {
                    if (cooldown) return;
                    const result = forgot
                      ? await auth.resetPasswordForEmail(address)
                      : resend
                        ? await auth.resend({ type: "signup", email: address })
                        : await auth.signUp({ email: address, password });
                    if (result.error) throw result.error;
                    setEmail(address);
                    setVerify(true);
                    setCooldown(60);
                    if (resend) notify("Use the latest email code.");
                    return;
                  }
                  if (reset) {
                    const { error } = await auth.updateUser({ password });
                    if (error) throw error;
                    await auth.signOut({ scope: "local" });
                    history.replaceState({}, "", "/dashboard");
                    setMode("Sign in");
                    notify("Password updated. Sign in with your new password.");
                    return;
                  }
                  if (address.includes("@")) {
                    const { error } = await auth.signInWithPassword({
                      email: address,
                      password,
                    });
                    if (error) throw error;
                  } else {
                    const response = await fetch("/api/auth/id-login", {
                      method: "POST",
                      cache: "no-store",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ user_id: address, password }),
                    });
                    if (!response.ok)
                      throw {
                        status: response.status,
                        code:
                          response.status === 401 ? "invalid_credentials" : "",
                      };
                    const { error } = await auth.setSession(
                      await response.json(),
                    );
                    if (error) throw error;
                  }
                  location.replace("/dashboard");
                } catch (error) {
                  const err = error as {
                    code?: string;
                    status?: number;
                    message?: string;
                  };
                  if (
                    err.code === "email_not_confirmed" &&
                    login &&
                    address.includes("@")
                  ) {
                    setMode("Sign up");
                    setVerify(true);
                    notify(
                      "Verify your email first. Request a new code if needed.",
                    );
                  } else notify(authMessage(err, mode));
                } finally {
                  wait(false);
                }
              }}
            >
              {!reset && !verify && (
                <>
                  <label htmlFor="identity">
                    {login ? "User ID or email" : "Email"}
                  </label>
                  <input
                    id="identity"
                    aria-label={login ? "User ID or email" : "Email"}
                    name={login ? "username" : "email"}
                    autoComplete={login ? "username" : "email"}
                    value={email}
                    readOnly={busy}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      notify("");
                    }}
                    type={login ? "text" : "email"}
                    placeholder={login ? "User ID or email" : "Email"}
                    required
                  />
                </>
              )}
              {verify && (
                <>
                  <label htmlFor="otp">Email code</label>
                  <input
                    id="otp"
                    name="code"
                    aria-label="Email code"
                    autoFocus
                    autoComplete="one-time-code"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6,10}"
                    maxLength={10}
                    placeholder="Enter email code"
                    required
                  />
                </>
              )}
              {!verify && !forgot && (
                <PasswordField create={signup || reset} reset={reset} />
              )}
              <button
                disabled={
                  busy || (!verify && (signup || forgot) && cooldown > 0)
                }
                className="primary"
              >
                {busy
                  ? "Please wait…"
                  : verify
                    ? "Verify code"
                    : signup || forgot
                      ? cooldown
                        ? "Send code in " + cooldown + "s"
                        : "Send code"
                      : mode}
              </button>
              {verify && (
                <button
                  disabled={busy || cooldown > 0}
                  formNoValidate
                  id="resend"
                >
                  {cooldown
                    ? "Resend code in " + cooldown + "s"
                    : "Resend code"}
                </button>
              )}
            </form>
            {message && <p role="status">{message}</p>}
            {reset ? (
              <button onClick={logout} disabled={busy}>
                Cancel and sign out
              </button>
            ) : (
              <>
                {verify && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      setVerify(false);
                      notify("");
                    }}
                  >
                    Change email
                  </button>
                )}
                {["Sign in", "Sign up", "Forgot password?"]
                  .filter((x) => x !== mode)
                  .map((x) => (
                    <button
                      key={x}
                      disabled={busy}
                      onClick={() => {
                        if (!email.includes("@")) setEmail("");
                        notify("");
                        setVerify(false);
                        setMode(x);
                      }}
                    >
                      {x}
                    </button>
                  ))}
              </>
            )}
          </>
        )
      )}
    </section>
  );
}
