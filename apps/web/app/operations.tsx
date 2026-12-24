"use client";
import { PRODUCT_NAME } from "./brand";
import { useState } from "react";
import { Header, Run, Dates } from "./workspace";
import {
  Obj,
  Data,
  Jump,
  Loading,
  Panel,
  Table,
  Tag,
  dateTime,
  fmt,
  saveFile,
  downloadProtected,
  useApp,
  useData,
} from "./common";
import { Download } from "lucide-react";
export function Timeline({ job: j }: { job: Obj }) {
  const { post, busy, user } = useApp();
  return (
    <>
      <div className="between">
        <b>{j.preset}</b>
        <Tag v={j.status} />
      </div>
      <p>
        {dateTime(j.updated)} · {j.trigger} · {j.actor}
      </p>
      <details open={!j.report}>
        <summary>Show details</summary>
        <p>
          Orchestrator → Ingestion →{" "}
          {j.preset === "Reconciliation"
            ? "SpotReview"
            : j.preset === "Device checks"
              ? "SignalGuard"
              : "[Media Analytics + SpotReview + SignalGuard]"}{" "}
          → Investigation → Validation → Reporting
        </p>
        <Table
          cols={{
            node: "Agent",
            status: "Status",
            created: "Time",
            detail: "Details",
          }}
          items={j.events}
        />
        <Data v={j.manifest} />
      </details>
      {["Admin", "Analyst"].includes(user.role) &&
        !["completed", "waiting_for_review"].includes(j.status) && (
          <button
            disabled={busy}
            onClick={() =>
              post(
                "runs/" +
                  j.id +
                  (["running", "queued"].includes(j.status)
                    ? "/Cancel"
                    : "/Retry"),
              )
            }
          >
            {["running", "queued"].includes(j.status) ? "Cancel" : "Retry"}
          </button>
        )}
    </>
  );
}
export function Report({ id }: { id: string }) {
  const { user, go, post, busy, end, setEnd } = useApp(),
    q = useData("reports/" + id);
  if (!q.data) return <Loading q={q} />;
  const r = q.data,
    m = r.payload.manifest,
    o = r.payload.results,
    f = o.Reporting.facts,
    v = o.Validation;
  const action =
    r.status === "Approved"
      ? "Reopen"
      : r.status === "Requested"
        ? "Approve"
        : "Request";
  return (
    <div className="report">
      <h2>Management report</h2>
      <p>{o.Reporting.summary}</p>
      <Tag v={r.status} /> <Tag v={v.status} />
      <p>
        {m.dataset} · {m.start} – {m.end} IST · {o.Reporting.mode}
      </p>
      {(m.end !== end || m.rules.version !== user.settings.version) && (
        <p className="warning">
          Earlier snapshot. Current filters or rules differ.
        </p>
      )}
      {m.simulation.length > 0 && <p>Includes simulated inputs.</p>}
      {v.missing.map((s: string) => (
        <p key={s}>{s}</p>
      ))}
      {f.spots != null && (
        <Jump
          action={() => {
            setEnd(m.end);
            go("analytics");
          }}
        >
          {fmt(f.spots)} observed spots
        </Jump>
      )}
      {f.exceptions != null && (
        <Jump
          action={() => {
            setEnd(m.end);
            go("spotreview");
          }}
        >
          {fmt(f.exceptions)} bookings need review
        </Jump>
      )}
      {f.alerts != null && (
        <Jump
          action={() => {
            setEnd(m.end);
            go("signalguard");
          }}
        >
          {f.alerts} market alerts
        </Jump>
      )}
      <details>
        <summary>View draft and snapshot evidence</summary>
        <Data v={r.payload} />
      </details>
      {v.status === "Validated" && (
        <div className="row">
          {(
            action === "Request"
              ? ["Admin", "Analyst"].includes(user.role)
              : user.role === "Reviewer"
          ) ? (
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                post("approvals/" + id + "/" + action, {}, "Report updated")
              }
            >
              {action === "Request" ? "Request review" : action}
            </button>
          ) : (
            <p>
              {action === "Approve" ? "Switch to Reviewer to approve." : ""}
            </p>
          )}
        </div>
      )}
      {(r.status === "Approved" || user.role !== "Viewer") && (
        <>
          <h4>
            Download {r.status === "Approved" ? "approved report" : "draft"}
          </h4>
          <div className="row">
            {["pdf", "pptx", "xlsx", "csv"].map((x) => (
              <a
                className="button"
                onClick={downloadProtected}
                key={x}
                href={
                  "/api/downloads/" +
                  id +
                  "/" +
                  x +
                  (r.status === "Approved" ? "" : "?draft=true")
                }
              >
                <Download />
                {x.toUpperCase()}
              </a>
            ))}
          </div>
        </>
      )}
      <small>
        Run {id} · {o.Reporting.generated}
      </small>
    </div>
  );
}
function Runs() {
  const { runs, page, params } = useApp(),
    [id, pick] = useState(params.id);
  const list = page === "reports" ? runs.filter((r: Obj) => r.report) : runs,
    j = list.find((x: Obj) => x.id === id) || list[0];
  return (
    <div className="grid split">
      <section>
        <h2>Run history</h2>
        {list.map((x: Obj) => (
          <Jump key={x.id} action={() => pick(x.id)}>
            {x.preset} · {dateTime(x.created)} · {x.report || x.status}
          </Jump>
        ))}
        {!j && <p>Run complete analysis to prepare your first draft.</p>}
      </section>
      {j && (
        <section>
          {page === "agents" && <Timeline job={j} />}
          {j.report && <Report id={j.id} />}
        </section>
      )}
    </div>
  );
}
function Cases() {
  const { params, post, go, user, brand } = useApp(),
    q = useData("cases"),
    [key, pick] = useState(params.id),
    [search, set] = useState("");
  if (!q.data) return <Loading q={q} />;
  const items = q.data.filter((x: Obj) =>
      JSON.stringify(x).toLowerCase().includes(search.toLowerCase()),
    ),
    x = items.find((x: Obj) => x.id === key) || items[0];
  return (
    <div className="grid lower">
      <section>
        <input
          placeholder="Search investigations"
          onChange={(e) => set(e.target.value)}
        />
        <Table
          cols={{
            id: "Case",
            issue: "Issue",
            severity: "Priority",
            status: "Status",
          }}
          items={items}
          click={(x) => pick(x.id)}
        />
      </section>
      {x && (
        <section key={x.id}>
          <h2>
            {x.id} · {x.issue}
          </h2>
          <p>
            {x.source} · {x.owner}
          </p>
          <Tag v={x.status} />
          <Jump
            action={() =>
              go(x.evidence.market ? "signalguard" : "spotreview", {
                id: x.ref,
              })
            }
          >
            {x.ref}
          </Jump>
          <p>
            Check source records and timing. No supporting link found across
            datasets.
          </p>
          <details>
            <summary>Original evidence</summary>
            <Data v={x.evidence} />
          </details>
          {x.timeline.map((z: Obj, i: number) => (
            <p key={i}>
              {z.at} · {z.actor} · {z.status}
              <br />
              {z.note}
            </p>
          ))}
          {user.role !== "Viewer" && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                if (
                  await post(
                    "cases",
                    { id: x.id, ...Object.fromEntries(new FormData(form)) },
                    "Case updated",
                  )
                )
                  form.reset();
              }}
            >
              <input placeholder="Owner" name="owner" />
              <textarea
                name="note"
                placeholder="Add a note (required to resolve)"
              />
              <select name="status">
                {[
                  "Comment",
                  "Assigned",
                  "Investigating",
                  "Information requested",
                  "Resolved",
                  "Reopened",
                  ...(user.role === "Reviewer" ? ["Approved"] : []),
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <button className="primary">Save update</button>
            </form>
          )}
          <button
            onClick={async () => {
              if (process.env.NEXT_PUBLIC_CLOUD === "true") {
                const note = await post("cases/" + x.id + "/export");
                if (note?.url) location.assign(note.url);
                return;
              }
              saveFile(x.id + ".txt", PRODUCT_NAME + "\n" + brand + "\n" + JSON.stringify(x, null, 2));
            }}
          >
            Export case note
          </button>
        </section>
      )}
    </div>
  );
}
function Sources() {
  const { user, params, post, busy, go, toast } = useApp(),
    [kind, type] = useState(params.kind || "bookings"),
    [file, choose] = useState<File>(),
    [mapping, map] = useState<Obj>({}),
    [preview, show] = useState<Obj>();
  async function upload(confirm: boolean) {
    if (!file) return;
    let data = new FormData();
    if (process.env.NEXT_PUBLIC_CLOUD === "true" && file.size > 4000000) {
      if (file.size > 5000000 || !/\.(xlsx|csv)$/i.test(file.name))
        return toast("Choose a CSV or XLSX up to 5 MB.");
      const ticket = await post("upload-ticket", {});
      if (!ticket) return;
      try {
        const upload = await fetch(ticket.url, {
          method: "PUT",
          body: file,
          headers: { "Content-Type": "application/octet-stream" },
        });
        if (!upload.ok) throw Error();
      } catch {
        return toast("Upload unavailable. Please retry.");
      }
      data.set("staged", ticket.id);
      data.set("filename", file.name);
    } else data.set("filedata", file);
    data.set("kind", kind);
    data.set("mapping", JSON.stringify(mapping));
    data.set("confirm", String(confirm));
    let p = await post("imports", data);
    if (p?.scope) location.assign("/dashboard");
    else show(p);
  }
  return (
    <div className="grid split">
      <section>
        <h2>Datasets</h2>
        <p>
          Each import creates a version. Start from the demo to create an
          isolated upload or select an upload to add another source.
        </p>
        {user.datasets.map((d: Obj) => (
          <div className="dataset" key={d.id}>
            <b>{d.name}</b>
            <p>
              {d.id.slice(0, 8)} · {dateTime(d.created)} · through {d.end_day}
            </p>
            <p>
              {Object.entries(d.counts)
                .map(([k, v]) => fmt(v) + " " + k)
                .join(" · ")}
            </p>
            {d.id === user.scope ? (
              <Tag v="Active" />
            ) : (
              <button
                onClick={async () => {
                  if (await post("datasets/" + d.id))
                    location.assign("/dashboard");
                }}
              >
                Use version
              </button>
            )}
          </div>
        ))}
      </section>
      <section>
        <h2>Upload files</h2>
        <p>CSV or XLSX · IST or ISO with offset · 5 MB · 20,000 rows</p>
        <select
          value={kind}
          onChange={(e) => {
            type(e.target.value);
            show(undefined);
            map({});
          }}
        >
          {["bookings", "playouts", "telemetry", "devices"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <p>
          Download template　
          {["csv", "xlsx"].map((x) => (
            <a
              onClick={downloadProtected}
              key={x}
              href={"/api/templates/" + kind + "/" + x}
            >
              {x.toUpperCase()}　
            </a>
          ))}
        </p>
        <input
          type="file"
          accept=".csv,.xlsx"
          onChange={(e) => {
            choose(e.target.files?.[0]);
            show(undefined);
            map({});
          }}
        />
        <button disabled={busy || !file} onClick={() => upload(false)}>
          Preview
        </button>
        {preview && (
          <>
            <Data v={preview.preview} />
            {preview.fields.map((k: string) => (
              <label className="between" key={k}>
                {k}
                <select
                  value={mapping[k] || k}
                  onChange={(e) => map({ ...mapping, [k]: e.target.value })}
                >
                  <option value="">Map column</option>
                  {preview.headers.map((h: string) => (
                    <option key={h}>{h}</option>
                  ))}
                </select>
              </label>
            ))}
            <p>{preview.valid} valid rows</p>
            {preview.errors.map((e: string) => (
              <p key={e}>{e}</p>
            ))}
            <button
              className="primary"
              disabled={busy}
              onClick={() => upload(!preview.errors.length)}
            >
              {preview.errors.length ? "Recheck mapping" : "Confirm import"}
            </button>
          </>
        )}
      </section>
    </div>
  );
}
function Settings() {
  const { user, post, panel, busy, toast } = useApp(),
    r = user.settings,
    q = useData(user.role === "Admin" ? "providers" : ""),
    [result, set] = useState<Obj>();
  return (
    <div className="grid split">
      <div>
        <section>
          <h2>Profile and access</h2>
          <p>
            {user.actor} · {user.role}
          </p>
          <button onClick={() => panel("profile")}>
            {user.demo ? "Switch demo identity" : "Account"}
          </button>
        </section>
        {user.demo && user.role === "Admin" && user.scope === "demo" && (
          <section>
            <h2>Reset synthetic workspace</h2>
            <p>
              Clear demo history, decisions and simulations. Uploaded versions
              and audit records stay intact.
            </p>
            <button
              onClick={async () => {
                if (
                  confirm(
                    "Reset the synthetic workspace and delete its reports?",
                  ) &&
                  (await post("reset", { id: "RESET" }))
                ) {
                  sessionStorage.removeItem("enddemo");
                  location.assign("/dashboard");
                }
              }}
            >
              Reset demo
            </button>
          </section>
        )}
      </div>
      {user.role === "Admin" && (
        <section>
          <h2>AI providers</h2>
          <p>
            {q.data?.key} ·{" "}
            {q.data?.forced ? "Forced guided mode" : "Models optional"}
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              let form = e.currentTarget;
              let v = Object.fromEntries(new FormData(form));
              let change = await post("settings", { ...v, notify: !!v.notify });
              if (change) {
                set(undefined);
                toast(
                  change.before == null
                    ? "Preferences saved"
                    : "Rule v" +
                        change.version +
                        " · bookings needing review " +
                        change.before +
                        " → " +
                        change.after,
                );
              }
            }}
          >
            <select name="provider" defaultValue={r.provider}>
              {process.env.NEXT_PUBLIC_CLOUD !== "true" && (
                <option value="ollama">Local AI</option>
              )}
              <option value="guided">Guided offline</option>
              <option disabled={!q.data?.cloud} value="groq">
                Cloud AI · opt in for synthetic aggregates
              </option>
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={async () => set(await post("providers"))}
            >
              Test connection
            </button>
            {result && (
              <p>
                {result.mode} · {result.reason || result.model}
              </p>
            )}
            <details>
              <summary>Advanced</summary>
              <p>
                Last successful response · {q.data?.lastSuccess || "None"}
                <br />
                Average latency · {q.data?.average || 0} ms
                <br />
                Cached responses · {q.data?.hits || 0}
              </p>
              <label hidden={process.env.NEXT_PUBLIC_CLOUD === "true"}>
                Ollama model
                <input name="model" list="models" defaultValue={r.model} />
              </label>
              <datalist id="models">
                {result?.models?.map((m: string) => (
                  <option key={m}>{m}</option>
                ))}
              </datalist>
              <p>
                Groq requests and estimated or reported tokens today. Remaining
                capacity is shown per minute and per day.
              </p>
              <Data v={q.data} />
            </details>
            <h2>Rules · version {r.version}</h2>
            {[
              ["timing", "Timing tolerance (minutes)"],
              ["duration", "Duration tolerance (seconds)"],
              ["band", "Signal threshold (MAD)"],
            ].map(([k, label]) => (
              <label className="between" key={k}>
                {label}
                <input
                  name={k}
                  type="number"
                  min={k === "band" ? 1 : 0}
                  defaultValue={r[k]}
                />
              </label>
            ))}
            <label>
              <input type="checkbox" name="notify" defaultChecked={r.notify} />{" "}
              Analysis notifications
            </label>
            <button disabled={busy} className="primary">
              Save preferences
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
function Workflows() {
  const { user, post, start } = useApp(),
    q = useData("schedules");
  if (!q.data) return <Loading q={q} />;
  return (
    <div className="grid half">
      {q.data.presets.map((name: string) => {
        let x = q.data.items.find((z: Obj) => z.id === name);
        return (
          <section key={name}>
            <h2>{name}</h2>
            <p>
              {x?.enabled
                ? "Next run " + dateTime(x.due) + " IST"
                : "Schedule paused"}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                let v = Object.fromEntries(new FormData(e.currentTarget));
                let [hour, minute] = String(v.time).split(":");
                post(
                  "schedules",
                  {
                    id: name,
                    enabled: !!v.enabled,
                    on_import: !!v.on_import,
                    weekday: v.weekday,
                    hour,
                    minute,
                  },
                  "Schedule saved",
                );
              }}
            >
              <div className="row">
                <select name="weekday" defaultValue={x?.weekday}>
                  {[
                    "Monday",
                    "Tuesday",
                    "Wednesday",
                    "Thursday",
                    "Friday",
                    "Saturday",
                    "Sunday",
                  ].map((s, i) => (
                    <option key={s} value={i}>
                      {s}
                    </option>
                  ))}
                </select>
                <input
                  type="time"
                  name="time"
                  required
                  defaultValue={
                    x
                      ? [x.hour, x.minute]
                          .map((v) => String(v).padStart(2, "0"))
                          .join(":")
                      : "09:00"
                  }
                />{" "}
                IST
              </div>
              <label>
                <input
                  type="checkbox"
                  name="enabled"
                  defaultChecked={!!x?.enabled}
                />{" "}
                Weekly
              </label>
              <label>
                <input
                  type="checkbox"
                  name="on_import"
                  defaultChecked={!!x?.on_import}
                />{" "}
                After import into this version
              </label>
              <div className="row">
                <button disabled={user.role !== "Admin"}>Save schedule</button>
                <button
                  type="button"
                  className="primary"
                  onClick={() => start(name)}
                >
                  Test run
                </button>
              </div>
            </form>
          </section>
        );
      })}
    </div>
  );
}
function Audit() {
  const q = useData("audit"),
    [find, set] = useState("");
  if (!q.data) return <Loading q={q} />;
  return (
    <section>
      <input
        placeholder="Search audit history"
        onChange={(e) => set(e.target.value)}
      />
      <Table
        cols={{
          created: "IST",
          actor: "Actor",
          action: "Action",
          target: "Target",
          previous: "Before",
          current: "After",
          id: "Trace",
        }}
        items={q.data.filter((z: Obj) =>
          JSON.stringify(z).toLowerCase().includes(find.toLowerCase()),
        )}
      />
    </section>
  );
}
export function Operations() {
  const { page } = useApp(),
    Page =
      (
        {
          settings: Settings,
          workflows: Workflows,
          investigations: Cases,
          sources: Sources,
          audit: Audit,
        } as Obj
      )[page] || Runs;
  return (
    <>
      <Header>
        {Page === Runs && (
          <>
            <Dates />
            <Run />
          </>
        )}
      </Header>
      <Page />
    </>
  );
}
