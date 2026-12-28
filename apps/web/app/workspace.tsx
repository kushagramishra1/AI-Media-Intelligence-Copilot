"use client";
import {
  descriptions,
  accountName,
  initials,
  label,
  pages as titles,
} from "./labels";
import { PRODUCT_NAME } from "./brand";
import { useEffect, useState } from "react";
import { CloudGate, PasswordField } from "./cloud";
import { cloud } from "./supabase";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  House,
  Sparkles,
  TvMinimalPlay,
  ShieldCheck,
  FileText,
  Search,
  Database,
  Settings,
  Network,
  CalendarClock,
  ScrollText,
  ChartColumn,
  ChevronDown,
  PanelLeft,
  Bell,
  Menu,
  CalendarDays,
  X,
  Play,
} from "lucide-react";
import {
  api,
  context,
  useApp,
  useData,
  period,
  Panel,
  Tag,
  Loading,
  Obj,
  dateTime,
} from "./common";
import { Dashboard, Copilot, Analytics } from "./media";
import { Spot, Signal } from "./monitor";
import { Operations, Report, Timeline } from "./operations";
const pages: Obj = {
  dashboard: [titles.dashboard, House, Dashboard],
  copilot: [titles.copilot, Sparkles, Copilot],
  spotreview: [titles.spotreview, TvMinimalPlay, Spot],
  signalguard: [titles.signalguard, ShieldCheck, Signal],
  reports: [titles.reports, FileText, Operations],
  investigations: [titles.investigations, Search, Operations],
  sources: [titles.sources, Database, Operations],
  agents: [titles.agents, Network, Operations],
  workflows: [titles.workflows, CalendarClock, Operations],
  audit: [titles.audit, ScrollText, Operations],
  settings: [titles.settings, Settings, Operations],
  analytics: [titles.analytics, ChartColumn, Analytics],
};
export function Header({
  children,
  title,
}: {
  children?: React.ReactNode;
  title?: string;
}) {
  const { page } = useApp();
  return (
    <div className="head">
      <div>
        <h1>{title || pages[page][0]}</h1>
        {descriptions[page] && <p>{descriptions[page]}</p>}
      </div>
      <div className="row">{children}</div>
    </div>
  );
}
export function Dates() {
  const { end, setEnd } = useApp();
  return (
    <label className="date">
      <CalendarDays />
      {period(end)}
      <ChevronDown />
      <input
        aria-label="Week ending"
        type="date"
        value={end}
        onChange={(e) => e.target.value && setEnd(e.target.value)}
      />
    </label>
  );
}
export function Run({ name = "Complete analysis" }: { name?: string }) {
  const { start, busy, runs, user } = useApp();
  return (
    <button
      className="primary"
      disabled={
        busy ||
        !["Admin", "Analyst"].includes(user.role) ||
        runs.some(
          (r: Obj) =>
            r.preset === name && ["running", "queued"].includes(r.status),
        )
      }
      onClick={() => start(name)}
    >
      <Play />
      {name === "Complete analysis" ? "Run Analysis" : "Run " + label(name)}
    </button>
  );
}
export default function Workspace({
  initial,
  readiness,
}: {
  initial: string;
  readiness: Record<string, boolean> | null;
}) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            refetchOnWindowFocus: false,
            staleTime: 10000,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      {cloud ? (
        <CloudGate
          initial={initial}
          readiness={readiness}
          render={(user, logout) => (
            <Shell initial={initial} user={user} logout={logout} />
          )}
        />
      ) : (
        <Bootstrap initial={initial} />
      )}
    </QueryClientProvider>
  );
}
function Bootstrap({ initial }: { initial: string }) {
  const qc = useQueryClient(),
    [signed, set] = useState(false),
    [error, err] = useState("");
  const q = useQuery({
    queryKey: ["session"],
    queryFn: async () => {
      try {
        return await api("session");
      } catch {
        if (
          process.env.LOCAL_DEMO_LOGIN === "true" &&
          ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) &&
          (await api("health")).demo
        ) {
          await api("login", {});
          return api("session");
        }
        return null;
      }
    },
  });
  if (q.isLoading || q.error) return <Loading q={q} />;
  if (!q.data || signed)
    return (
      <section className="login">
        <h1>{PRODUCT_NAME}</h1>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api(
                "login",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
              set(false);
              qc.clear();
              location.reload();
            } catch {
              err("Check your login and dataset ID.");
            }
          }}
        >
          <input name="actor" placeholder="Username" />
          <PasswordField />
          <input name="scope" placeholder="Dataset ID" />
          <button className="primary">Sign in</button>
          {error}
        </form>
      </section>
    );
  return <Shell initial={initial} user={q.data} logout={() => set(true)} />;
}
function Shell({
  initial,
  user,
  logout,
}: {
  initial: string;
  user: Obj;
  logout: () => void;
}) {
  const [page, setPage] = useState(pages[initial] ? initial : "dashboard"),
    [collapsed, collapse] = useState(false),
    [drawer, show] = useState(false),
    [modal, panel] = useState(""),
    [end, when] = useState(user.dataset.end_day),
    [busy, wait] = useState(false),
    [message, toast] = useState(""),
    [params, param] = useState<Obj>(() =>
      typeof window === "undefined"
        ? {}
        : Object.fromEntries(new URLSearchParams(window.location.search)),
    );
  useEffect(() => {
    try {
      collapse(localStorage.getItem("compactNav") === "true");
    } catch {}
  }, []);
  useEffect(() => {
    document.title = pages[page][0] + " · " + PRODUCT_NAME;
  }, [page]);
  useEffect(() => {
    if (!drawer) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        show(false);
        requestAnimationFrame(() =>
          document.querySelector<HTMLButtonElement>(".menu")?.focus(),
        );
      }
    };
    document.querySelector<HTMLButtonElement>("aside .active")?.focus();
    window.addEventListener("keydown", key);
    const desktop = matchMedia("(min-width:1101px)");
    const closeDrawer = () => {
      if (desktop.matches) show(false);
    };
    desktop.addEventListener("change", closeDrawer);
    return () => {
      window.removeEventListener("keydown", key);
      desktop.removeEventListener("change", closeDrawer);
    };
  }, [drawer]);
  const qc = useQueryClient();
  const jobs = useQuery({
    queryKey: ["runs", user.scope],
    queryFn: () => api("runs"),
    refetchInterval: (q) =>
      q.state.data?.some((x: Obj) => ["running", "queued"].includes(x.status))
        ? 1200
        : 12000,
  });
  const runs = jobs.data || [],
    latest = runs[0];
  const liveId =
    latest && ["queued", "running"].includes(latest.status) ? latest.id : "";
  useEffect(() => {
    if (cloud || !liveId || !window.EventSource) return;
    const stream = new EventSource("/api/runs/" + liveId + "/events");
    stream.onmessage = () =>
      qc.invalidateQueries({ queryKey: ["runs", user.scope] });
    stream.onerror = () => stream.close();
    return () => stream.close();
  }, [liveId, user.scope, qc]);
  function sync() {
    setPage(
      pages[location.pathname.slice(1)]
        ? location.pathname.slice(1)
        : "dashboard",
    );
    param(Object.fromEntries(new URLSearchParams(location.search)));
    when(sessionStorage.getItem("end" + user.scope) || user.dataset.end_day);
  }
  useEffect(() => {
    sync();
    addEventListener("popstate", sync);
    return () => removeEventListener("popstate", sync);
  }, []);
  function go(p: string, x: Obj = {}) {
    history.replaceState(
      { ...history.state, scroll: scrollY },
      "",
      location.href,
    );
    history.pushState(
      {},
      "",
      "/" + p + (Object.keys(x).length ? "?" + new URLSearchParams(x) : ""),
    );
    sync();
    show(false);
    panel("");
    window.scrollTo(0, 0);
  }
  function setEnd(d: string) {
    sessionStorage.setItem("end" + user.scope, d);
    when(d);
  }
  async function post(path: string, body: any = {}, msg = "") {
    wait(true);
    try {
      let x = await api(path, body);
      qc.invalidateQueries();
      if (msg) toast(msg);
      return x;
    } catch (e: any) {
      toast(e.message);
      return null;
    } finally {
      wait(false);
    }
  }
  function nav(key: string) {
    if (key === "audit" && !["Admin", "Reviewer"].includes(user.role))
      return null;
    let [title, Icon] = pages[key];
    return (
      <button
        key={key}
        title={title}
        aria-label={title}
        aria-current={page === key ? "page" : undefined}
        className={page === key ? "active" : ""}
        onClick={() => go(key)}
      >
        <Icon />
        <span>{title}</span>
      </button>
    );
  }
  const Screen = pages[page][2];
  function start(id: string) {
    post("runs", { id, end }).then((x) => x && panel("run" + x));
  }
  const active = runs.find((r: Obj) => r.id === modal.slice(3));
  const brand = label(user.dataset.name);
  const name = accountName(user);
  const ctx = {
    page,
    user,
    params,
    go,
    end,
    setEnd,
    post,
    busy,
    start,
    runs,
    jobs,
    panel,
    toast,
    brand,
  };
  return (
    <context.Provider value={ctx}>
      <div className={collapsed ? "compact shell" : "shell"}>
        {drawer && (
          <button
            aria-label="Close menu"
            className="shade"
            onClick={() => show(false)}
          />
        )}
        <aside className={drawer ? "visible" : ""}>
          <div className="word">
            <i>
              <b />
              <b />
              <b />
            </i>
            <span>
              AI Media <br />
              Intelligence Copilot
            </span>
          </div>
          <nav aria-label="Main navigation">
            {Object.entries({
              Workspace: ["dashboard", "copilot", "analytics"],
              Monitoring: ["spotreview", "signalguard", "investigations"],
              Operations: ["reports", "sources", "workflows"],
              Management: ["agents", "audit", "settings"],
            }).map(([group, keys]) => (
              <div key={group}>
                <div className="nav-heading">{group}</div>
                {keys.map(nav)}
              </div>
            ))}
          </nav>
          <footer>
            <button
              className="profile"
              title={name + " · " + user.role}
              aria-label={"Account for " + name}
              onClick={() => {
                show(false);
                panel("profile");
              }}
            >
              <b aria-hidden>{initials(name)}</b>
              <span>
                <strong>{name}</strong>
                <small>{user.role}</small>
              </span>
            </button>
          </footer>
        </aside>
        <main inert={drawer}>
          <div className="bar">
            <button
              aria-label="Menu"
              className="menu"
              onClick={() => show(true)}
            >
              <Menu />
            </button>
            <button
              className="plain collapse"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
              onClick={() => {
                collapse(!collapsed);
                try {
                  localStorage.setItem("compactNav", String(!collapsed));
                } catch {}
              }}
            >
              <PanelLeft />
            </button>
            <span>Workspace</span>
            <span className="slash">/</span>
            <b>{pages[page][0]}</b>
            {busy && (
              <small className="pending" role="status">
                Working…
              </small>
            )}
            {![
              "dashboard",
              "analytics",
              "copilot",
              "agents",
              "reports",
            ].includes(page) && (
              <button className="scope plain" onClick={() => go("sources")}>
                <CalendarDays size={15} />
                {period(end)}
              </button>
            )}
            <button className="plain badge" onClick={() => go("sources")}>
              <Tag v={brand} />
            </button>
            <button
              className="plain bell"
              aria-label="Notifications"
              onClick={() => panel("notifications")}
            >
              <Bell />
              {latest && user.settings.notify && <i />}
            </button>
          </div>
          <article>
            {end !== user.dataset.end_day && (
              <button
                className="banner"
                onClick={() => setEnd(user.dataset.end_day)}
              >
                Return to latest available week · {period(user.dataset.end_day)}
              </button>
            )}
            {latest && ["running", "queued"].includes(latest.status) && (
              <button
                className="banner"
                onClick={() => panel("run" + latest.id)}
              >
                Analysis in progress ·{" "}
                {label(latest.events.at(-1)?.node || "queued")} →
              </button>
            )}
            {jobs.isError && (
              <div className="warning" role="alert">
                Couldn’t load analysis history.{" "}
                <button onClick={() => jobs.refetch()}>Try again</button>
              </div>
            )}
            <Screen key={page + user.scope + JSON.stringify(params)} />
          </article>
        </main>
      </div>
      {message && (
        <button className="toast" role="status" onClick={() => toast("")}>
          {message}
          <X />
        </button>
      )}
      {modal === "profile" && (
        <Panel
          title={user.demo ? "Demo identity" : "Account"}
          close={() => panel("")}
        >
          {cloud ? (
            <div className="account-info">
              <strong>{name}</strong>
              {user.email && name !== user.email && <p>{user.email}</p>}{" "}
              <p>{user.role}</p>
              <details>
                <summary>View login ID</summary>
                <code>{user.actor.replace(/^supabase:/, "")}</code>
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        user.actor.replace(/^supabase:/, ""),
                      );
                      toast("User ID copied");
                    } catch {
                      toast("Select the ID to copy it");
                    }
                  }}
                >
                  Copy ID
                </button>
              </details>
            </div>
          ) : (
            <p>
              {user.actor} · {user.role}
            </p>
          )}
          {user.demo ? (
            ["Admin", "Analyst", "Reviewer", "Viewer"].map((role) => (
              <button
                key={role}
                onClick={async () => {
                  if (await post("login", { role })) location.reload();
                }}
              >
                {role}
              </button>
            ))
          ) : (
            <button
              onClick={async () => {
                await post("logout");
                logout();
              }}
            >
              Sign out
            </button>
          )}
        </Panel>
      )}
      {modal === "notifications" && (
        <Panel title="Notifications" close={() => panel("")}>
          {user.settings.notify
            ? runs.slice(0, 6).map((r: Obj) => (
                <button
                  className="jump"
                  key={r.id}
                  onClick={() => panel("run" + r.id)}
                >
                  {label(r.preset)} · {label(r.status)} · {dateTime(r.updated)}
                </button>
              ))
            : "Notifications are off."}
          {!runs.length && <p>No analysis updates yet.</p>}
        </Panel>
      )}
      {modal.startsWith("run") && (
        <Panel title="Analysis Progress" close={() => panel("")}>
          {active?.id === modal.slice(3) ? (
            <>
              <Timeline job={active} />
              {active.report && <Report id={active.id} />}
            </>
          ) : (
            "Queued…"
          )}
        </Panel>
      )}
    </context.Provider>
  );
}
