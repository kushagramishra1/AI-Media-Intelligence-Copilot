"use client";
import { PRODUCT_NAME } from "./brand";
import { useEffect, useState } from "react";
import { CloudGate } from "./cloud";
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
  ChevronDown,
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
  dashboard: ["Dashboard", House, Dashboard],
  copilot: ["AI Copilot", Sparkles, Copilot],
  spotreview: ["SpotReview", TvMinimalPlay, Spot],
  signalguard: ["SignalGuard", ShieldCheck, Signal],
  reports: ["Reports", FileText, Operations],
  investigations: ["Investigations", Search, Operations],
  sources: ["Data sources", Database, Operations],
  agents: ["Agent Centre", Network, Operations],
  workflows: ["Workflows", CalendarClock, Operations],
  audit: ["Audit logs", ScrollText, Operations],
  settings: ["Settings", Settings, Operations],
  analytics: ["Media Analytics", Network, Analytics],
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
      <h1>{title || pages[page][0]}</h1>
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
      Run {name.toLowerCase()}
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
          <input name="password" placeholder="Password" type="password" />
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
    [drawer, show] = useState(false),
    [ops, toggle] = useState(["agents", "workflows", "audit"].includes(page)),
    [modal, panel] = useState(""),
    [end, when] = useState(user.dataset.end_day),
    [busy, wait] = useState(false),
    [message, toast] = useState(""),
    [params, param] = useState<Obj>({});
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
    let [title, Icon] = pages[key];
    return (
      <button
        key={key}
        className={page === key ? "active" : ""}
        onClick={() => go(key)}
      >
        <Icon />
        {title}
      </button>
    );
  }
  const Screen = pages[page][2];
  function start(id: string) {
    post("runs", { id, end }).then((x) => x && panel("run" + x));
  }
  const active = runs.find((r: Obj) => r.id === modal.slice(3));
  const brand = user.dataset.name;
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
    panel,
    toast,
    brand,
  };
  return (
    <context.Provider value={ctx}>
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
          <span>{PRODUCT_NAME}</span>
        </div>
        <nav>
          {Object.keys(pages).slice(0, 4).map(nav)}
          <hr />
          {Object.keys(pages).slice(4, 7).map(nav)}
          <button className="ops" onClick={() => toggle(!ops)}>
            <Network />
            Operations
            <ChevronDown />
          </button>
          {ops && Object.keys(pages).slice(7, 10).map(nav)}
        </nav>
        <footer>
          {nav("settings")}
          <button className="profile" onClick={() => panel("profile")}>
            <b>
              {user.actor
                .split(" ")
                .map((s: string) => s[0])
                .join("")}
            </b>
            <div>
              {user.actor}
              <small>{user.role}</small>
            </div>
          </button>
        </footer>
      </aside>
      <main>
        <div className="bar">
          <button aria-label="Menu" className="menu" onClick={() => show(true)}>
            <Menu />
          </button>
          <span>Workspace</span>
          <span className="slash">/</span>
          <b>{pages[page][0]}</b>
          <button className="scope plain" onClick={() => go("sources")}>
            {user.scope === "demo"
              ? "Demo · 8 Dec 2026"
              : user.scope.slice(0, 8)}{" "}
            · {period(end)} ·{" "}
            {user.scope === "demo" ? "All India" : "All markets"}
          </button>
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
            <button className="banner" onClick={() => panel("run" + latest.id)}>
              Analysis in progress · {latest.events.at(-1)?.node} →
            </button>
          )}
          <Screen key={page + user.scope + JSON.stringify(params)} />
        </article>
      </main>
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
          <p>
            {user.actor} · {user.role}
          </p>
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
                  {r.preset} · {r.status} · {dateTime(r.updated)}
                </button>
              ))
            : "Notifications are off."}
          {!runs.length && <p>No analysis updates yet.</p>}
        </Panel>
      )}
      {modal.startsWith("run") && (
        <Panel title="Analysis progress" close={() => panel("")}>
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
