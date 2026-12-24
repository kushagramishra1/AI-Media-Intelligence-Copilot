"use client";

import { PRODUCT_NAME } from "./brand";
import { useEffect, useState, ReactNode } from "react";
import { configured, client, authorization } from "./supabase";
import { Obj } from "./common";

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
  const [status, setStatus] = useState<Obj>(readiness ?? {});

  async function logout() {
    await client().auth.signOut({ scope: "local" });
    location.replace("/dashboard");
  }
  useEffect(() => {
    async function check() {
      try {
        const ready =
          readiness ??
          (await fetch("/api/ready", { cache: "no-store" }).then((r) => r.json()));
        setStatus(ready);
        if (!configured || !ready.database || !ready.auth || !ready.storage)
          return setMode("Setup required");
        const query = new URLSearchParams(location.search);
        if (query.has("invalid"))
          notify("The link expired. Request a new email.");
        const { data } = await client().auth.getUser();
        if (!data.user) return setMode(initial === "signup" ? "Sign up" : "Sign in");
        if (query.has("recover")) return setMode("Set password");
        const response = await fetch("/api/session", {
          cache: "no-store",
          headers: await authorization(),
        });
        if (response.status === 403) return setMode("Workspace access pending");
        if (response.status === 401) return setMode("Sign in");
        if (!response.ok) throw Error();
        setUser(await response.json());
      } catch {
        setMode("Setup required");
      }
    }
    check();
  }, [readiness, initial]);
  if (user) return render(user, logout);
  const setup = mode === "Setup required",
    reset = mode === "Set password";
  return (
    <section className="login cloud-gate">
      <small>{PRODUCT_NAME}</small>
      <h1>{mode}</h1>
      {setup ? (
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
        </>
      ) : mode === "Workspace access pending" ? (
        <>
          <p>Ask your administrator to grant access to a workspace.</p>
          <button onClick={logout}>Sign out</button>
        </>
      ) : (
        mode !== "Checking connection" && (
          <>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                const email = String(form.get("email")),
                  password = String(form.get("password"));
                const auth = client().auth;
                try {
                  const result = reset
                    ? await auth.updateUser({ password })
                    : mode === "Recover password"
                      ? await auth.resetPasswordForEmail(email)
                      : mode === "Sign up"
                        ? await auth.signUp({ email, password })
                        : await auth.signInWithPassword({ email, password });
                  if (result.error) throw Error();
                  if (reset || mode === "Sign in")
                    location.replace("/dashboard");
                  else
                    notify(
                      "Check your email for a verification or recovery link.",
                    );
                } catch {
                  notify(
                    "Unable to continue. Check your details and try again.",
                  );
                }
              }}
            >
              {!reset && (
                <input
                  aria-label="Email"
                  name="email"
                  type="email"
                  placeholder="Email"
                  required
                />
              )}
              {mode !== "Recover password" && (
                <input
                  aria-label="Password"
                  name="password"
                  type="password"
                  placeholder="Password"
                  required
                />
              )}
              <button className="primary">{mode}</button>
            </form>
            {["Sign in", "Sign up", "Recover password"]
              .filter((x) => x !== mode)
              .map((x) => (
                <button
                  key={x}
                  onClick={() => {
                    notify("");
                    setMode(x);
                  }}
                >
                  {x}
                </button>
              ))}
            <p role="status">{message}</p>
          </>
        )
      )}
    </section>
  );
}
