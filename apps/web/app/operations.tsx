"use client";
import { PRODUCT_NAME } from "./brand";
import { useState } from "react";
import { Header, Run, Dates } from "./workspace";
import {
  Obj,
  focusDetail,
  Data,
  Jump,
  Loading,
  Panel,
  Table,
  Tag,
  dateTime,
  period,
  fmt,
  saveFile,
  downloadProtected,
  useApp,
  useData,
} from "./common";
import { Download } from "lucide-react";
import { Timeline, Snapshot, ActivityLog } from "./history";
import { accountName, member, label, prettyDate } from "./labels";
export { Timeline };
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
      <small>Executive summary</small>
      <p>{o.Reporting.summary}</p>
      <Tag v={r.status} /> <Tag v={v.status} />
      <p>
        {label(m.dataset)} · {period(m.end)} · {label(o.Reporting.mode)}
      </p>
      {(m.end !== end || m.rules.version !== user.settings.version) && (
        <p className="warning">
          This report uses an earlier date range or review settings.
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
          {fmt(f.spots)} ads aired
        </Jump>
      )}
      {f.exceptions != null && (
        <Jump
          action={() => {
            setEnd(m.end);
            go("spotreview");
          }}
        >
          {fmt(f.exceptions)} scheduled ads need review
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
      <Snapshot data={m} results={o} />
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
              {action === "Approve"
                ? user.demo
                  ? "Switch to Reviewer to approve."
                  : "Waiting for a reviewer to approve this report."
                : ""}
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
      <small>Generated {o.Reporting.generated}</small>
    </div>
  );
}
function Runs() {
  const { runs, jobs, page, params } = useApp(),
    [id, pick] = useState(params.id);
  if (jobs.isPending) return <Loading q={jobs} />;
  if (jobs.isError && !jobs.data) return null;
  const list = page === "reports" ? runs.filter((r: Obj) => r.report) : runs,
    j = list.find((x: Obj) => x.id === id) || list[0];
  return (
    <div className="run-layout">
      <section className="run-list">
        <h2>{page === "reports" ? "Saved reports" : "Recent analyses"}</h2>
        {list.map((x: Obj) => (
          <button
            key={x.id}
            className="run-item"
            aria-pressed={j?.id === x.id}
            onClick={() => {
              pick(x.id);
              focusDetail(".run-detail");
            }}
          >
            <span>
              {label(x.preset)}
              <small>{dateTime(x.created)} IST</small>
            </span>
            <Tag v={page === "reports" ? x.report : x.status} />
          </button>
        ))}
        {!j && <p>Run a complete analysis to prepare your first report.</p>}
      </section>
      {j && (
        <section className="run-detail" tabIndex={-1} key={j.id}>
          {page === "agents" && <Timeline job={j} />}
          {j.report && <Report id={j.id} />}
        </section>
      )}
    </div>
  );
}
function Cases() {
  const { params, post, go, user, brand, busy } = useApp(),
    q = useData("cases"),
    [key, pick] = useState(params.id),
    [search, set] = useState("");
  if (!q.data) return <Loading q={q} />;
  const items = q.data.filter((x: Obj) =>
      JSON.stringify(x).toLowerCase().includes(search.toLowerCase()),
    ),
    x =
      key && !search
        ? items.find((row: Obj) => row.id === key)
        : items.find((row: Obj) => row.id === key) || items[0];
  return (
    <div className="grid lower">
      <section>
        <div className="row issue-counts">
          {Array.from(
            new Set<string>(q.data.map((item: Obj) => item.status)),
          ).map((status) => (
            <span key={status}>
              {label(status)} ·{" "}
              {q.data.filter((item: Obj) => item.status === status).length}
            </span>
          ))}
        </div>
        <input
          aria-label="Search issues"
          placeholder="Search issues"
          onChange={(e) => set(e.target.value)}
        />
        <Table
          cols={{
            source: "Source",
            owner: "Owner",
            issue: "Issue",
            severity: "Priority",
            status: "Status",
          }}
          items={items.map((record: Obj) => ({
            ...record,
            owner: record.owner
              ? member(record.owner, user.actor)
              : "Unassigned",
          }))}
          click={(x) => {
            pick(x.id);
            focusDetail(".issue-detail");
          }}
        />
      </section>
      {key &&
        !search &&
        !x &&
        (q.isFetching || q.error ? (
          <Loading q={q} />
        ) : (
          <section role="status">
            This issue is unavailable. Select an issue from the list.
          </section>
        ))}
      {x && (
        <section className="issue-detail" tabIndex={-1} key={x.id}>
          <h2>{x.issue}</h2>
          <p>
            {label(x.source)} ·{" "}
            {x.owner ? member(x.owner, user.actor) : "Unassigned"} · Created{" "}
            {dateTime(x.created)} IST
          </p>
          <Tag v={x.status} />
          <Jump
            action={() =>
              go(x.evidence.market ? "signalguard" : "spotreview", {
                id: x.ref,
              })
            }
          >
            View related record · {label(x.ref)}
          </Jump>
          <p>
            Check source records and timing. No supporting link found across
            datasets.
          </p>
          <details>
            <summary>Supporting Details</summary>
            <Data v={x.evidence} />
          </details>
          {x.timeline.map((z: Obj, i: number) => (
            <p key={i}>
              {z.at} · {member(z.actor, user.actor)} · {label(z.status)}
              <br />
              {z.note}
            </p>
          ))}
          {user.role !== "Viewer" &&
            (x.status !== "Approved" || user.role === "Reviewer") && (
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
                <input aria-label="Owner" placeholder="Owner" name="owner" />
                <textarea
                  aria-label="Issue note"
                  name="note"
                  placeholder="Add a note (required to resolve)"
                />
                <select key={x.status} aria-label="Issue update" name="status">
                  {(x.status === "Approved"
                    ? ["Reopened"]
                    : [
                        "Comment",
                        "Assigned",
                        "Investigating",
                        "Information requested",
                        "Resolved",
                        "Reopened",
                        ...(user.role === "Reviewer" && x.status === "Resolved"
                          ? ["Approved"]
                          : []),
                      ]
                  ).map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
                <button disabled={busy} className="primary">
                  Save update
                </button>
              </form>
            )}
          <button
            onClick={async () => {
              if (process.env.NEXT_PUBLIC_CLOUD === "true") {
                const note = await post("cases/" + x.id + "/export");
                if (note?.url) location.assign(note.url);
                return;
              }
              saveFile(
                x.id + ".txt",
                PRODUCT_NAME + "\n" + brand + "\n" + JSON.stringify(x, null, 2),
              );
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
        <h2>Data Sets</h2>
        <p>
          Each import creates a new version. Start from sample data for a
          separate upload, or select an existing upload to add another source.
        </p>
        {user.datasets.map((d: Obj) => (
          <div className="dataset" key={d.id}>
            <b>{label(d.name)}</b>
            <p>
              Added {dateTime(d.created)} · Data through {prettyDate(d.end_day)}
            </p>
            <p>
              {Object.entries(d.counts)
                .map(([k, v]) => fmt(v) + " " + label(k).toLowerCase())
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
      <section className="upload">
        <h2>Upload files</h2>
        <p>CSV or XLSX · IST or ISO with offset · 5 MB · 20,000 rows</p>
        <label htmlFor="dataType">1. Select data type</label>
        <select
          id="dataType"
          value={kind}
          onChange={(e) => {
            type(e.target.value);
            show(undefined);
            map({});
          }}
        >
          {["bookings", "playouts", "telemetry", "devices"].map((k) => (
            <option key={k} value={k}>
              {label(k)}
            </option>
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
        {!["Admin", "Analyst"].includes(user.role) && (
          <p>Ask an analyst or administrator to import a file.</p>
        )}
        <label htmlFor="upload">2. Choose a file</label>
        <input
          id="upload"
          disabled={busy || !["Admin", "Analyst"].includes(user.role)}
          type="file"
          accept=".csv,.xlsx"
          onChange={(e) => {
            choose(e.target.files?.[0]);
            show(undefined);
            map({});
          }}
        />
        {file && (
          <p>
            {file.name} · {fmt(file.size)} bytes
          </p>
        )}
        {busy && <p role="status">Processing your file…</p>}
        <button disabled={busy || !file} onClick={() => upload(false)}>
          Preview
        </button>
        {preview && (
          <>
            <h3>3. Review column mapping</h3>
            <details>
              <summary>Preview rows</summary>
              <Data v={preview.preview} />
            </details>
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
            <h3>4. Check validation results</h3>
            <p>{preview.valid} valid rows</p>
            {preview.errors.length > 0 && (
              <p role="alert">Your file contains rows that need correction.</p>
            )}
            {preview.errors.map((e: string) => (
              <p key={e}>{e}</p>
            ))}
            {!preview.errors.length && <h3>5. Confirm import</h3>}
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
    [dirty, markDirty] = useState(false),
    [result, set] = useState<Obj>();
  return (
    <div className="grid split">
      <div>
        <section>
          <h2>Profile and access</h2>
          <p>
            {accountName(user)} · {user.role}
          </p>
          <button onClick={() => panel("profile")}>
            {user.demo ? "Switch demo identity" : "Account"}
          </button>
        </section>
        {user.demo && user.role === "Admin" && user.scope === "demo" && (
          <section>
            <h2>Reset sample workspace</h2>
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
          <h2>AI Settings</h2>
          <p>
            {q.error && (
              <span role="alert">Connection details unavailable. </span>
            )}
            {q.data?.forced
              ? "Guided answers are active"
              : "AI is optional. Guided answers are always available."}
          </p>
          <form
            onChange={() => markDirty(true)}
            onSubmit={async (e) => {
              e.preventDefault();
              let form = e.currentTarget;
              let v = Object.fromEntries(new FormData(form));
              let change = await post("settings", { ...v, notify: !!v.notify });
              if (change) {
                markDirty(false);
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
            <label htmlFor="provider">AI provider</label>
            <select id="provider" name="provider" defaultValue={r.provider}>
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
                {label(result.mode)} · {result.reason || "Connected"}
              </p>
            )}
            <details>
              <summary>Advanced</summary>
              {result?.model && <p>Model · {result.model}</p>}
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
              <Data
                v={{
                  "Requests today": q.data?.requests,
                  "Tokens today": q.data?.tokens,
                  "Requests left this minute": q.data?.remaining?.[0],
                  "Requests left today": q.data?.remaining?.[1],
                }}
              />
            </details>
            <h2>Analysis Preferences</h2>
            <p>
              Ad verification allows the differences below. The data quality
              threshold controls how far device activity can deviate from its
              usual range.
            </p>
            {[
              ["timing", "Timing tolerance (0–60 minutes)"],
              ["duration", "Duration tolerance (0–120 seconds)"],
              ["band", "Data quality threshold (1–20 MAD)"],
            ].map(([k, label]) => (
              <label className="between" key={k}>
                {label}
                <input
                  name={k}
                  type="number"
                  min={k === "band" ? 1 : 0}
                  max={k === "timing" ? 60 : k === "duration" ? 120 : 20}
                  defaultValue={r[k]}
                />
              </label>
            ))}
            <label>
              <input type="checkbox" name="notify" defaultChecked={r.notify} />{" "}
              Analysis notifications
            </label>
            {dirty && <small role="status">Unsaved changes</small>}
            <button disabled={busy} className="primary">
              {busy ? "Saving…" : "Save preferences"}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
function Workflows() {
  const { user, post, start, busy } = useApp(),
    q = useData("schedules");
  if (!q.data) return <Loading q={q} />;
  return (
    <div className="grid half">
      {q.data.presets.map((name: string) => {
        let x = q.data.items.find((z: Obj) => z.id === name);
        return (
          <section key={name} data-preset={name}>
            <h2>{label(name)}</h2>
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
                <select
                  aria-label="Day of week"
                  name="weekday"
                  defaultValue={x?.weekday}
                >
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
                  aria-label="Start time in India"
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
                Run after data upload
              </label>
              <div className="row">
                <button disabled={busy || user.role !== "Admin"}>
                  Save schedule
                </button>
                <button
                  type="button"
                  className="primary"
                  disabled={busy || !["Admin", "Analyst"].includes(user.role)}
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
export function Operations() {
  const { page } = useApp(),
    Page =
      (
        {
          settings: Settings,
          workflows: Workflows,
          investigations: Cases,
          sources: Sources,
          audit: ActivityLog,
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
