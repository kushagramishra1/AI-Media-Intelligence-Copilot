"use client";
import { useState } from "react";
import {
  Activity,
  ArrowRight,
  Check,
  ChevronDown,
  Clock3,
  FileText,
  Search,
  UserRound,
  X,
} from "lucide-react";
import {
  Obj,
  Tag,
  useApp,
  useData,
  Loading,
  dateTime,
  fmt,
  period,
} from "./common";
import { label, member } from "./labels";

export function Snapshot({ data, results }: { data: Obj; results?: Obj }) {
  const rules = data.rules || {};
  const bookings = results?.SpotReview;
  const ads = results?.["Media Analytics"];
  const signal = results?.SignalGuard;
  return (
    <details className="snapshot">
      <summary>
        {results ? "How this report was calculated" : "Analysis settings"}
      </summary>
      <dl className="facts">
        <dt>Data source</dt>
        <dd>{label(data.dataset)}</dd>
        <dt>Reporting week</dt>
        <dd>{period(data.end)}</dd>
        {rules.timing != null && (
          <>
            <dt>Allowed start time difference</dt>
            <dd>±{rules.timing} min</dd>
          </>
        )}
        {rules.duration != null && (
          <>
            <dt>Allowed duration difference</dt>
            <dd>±{rules.duration} sec</dd>
          </>
        )}
        {rules.band != null && (
          <>
            <dt>Signal alert threshold</dt>
            <dd>{rules.band} × typical deviation</dd>
          </>
        )}
        {ads?.total != null && (
          <>
            <dt>Ads aired</dt>
            <dd>{fmt(ads.total)}</dd>
          </>
        )}
        {bookings?.booked != null && (
          <>
            <dt>Scheduled ads checked</dt>
            <dd>{fmt(bookings.booked)}</dd>
          </>
        )}
        {Object.entries(bookings?.counts || {}).map(([name, value]) => (
          <div key={name}>
            <dt>{label(name)}</dt>
            <dd>{fmt(value)}</dd>
          </div>
        ))}
        {signal?.devices != null && (
          <>
            <dt>Devices checked</dt>
            <dd>{fmt(signal.devices)}</dd>
            <dt>Devices flagged</dt>
            <dd>{fmt(signal.flagged)}</dd>
          </>
        )}
      </dl>
    </details>
  );
}

export function Timeline({ job }: { job: Obj }) {
  const { post, busy, user } = useApp();
  const latest = new Map<string, Obj>();
  for (const event of [...job.events].sort((a, b) => a.created - b.created))
    latest.set(event.node, event);
  const steps = [
    "Orchestrator",
    "Ingestion",
    ...(job.preset === "Reconciliation"
      ? ["SpotReview"]
      : job.preset === "Device checks"
        ? ["SignalGuard"]
        : ["Media Analytics", "SpotReview", "SignalGuard"]),
    "Investigation",
    "Validation",
    "Reporting",
  ];
  const completed = steps.filter(
    (name) => latest.get(name)?.status === "completed",
  ).length;
  const active = ["running", "queued"].includes(job.status);
  return (
    <div className="timeline">
      <div className="between">
        <h2>{label(job.preset)}</h2>
        <Tag v={job.status} />
      </div>
      <p>
        {member(job.actor, user.actor)} · {label(job.trigger)} ·{" "}
        {dateTime(job.created)} IST
      </p>
      {job.status === "completed" && job.updated && (
        <small>Completed {dateTime(job.updated)} IST</small>
      )}
      <div className="between progress-count">
        <b>Analysis steps</b>
        <span>
          {completed} of {steps.length} complete
        </span>
      </div>
      <progress
        aria-label="Analysis steps completed"
        max={steps.length}
        value={completed}
      />
      <ol className="steps">
        {steps.map((name, i) => {
          const event = latest.get(name);
          const state = event?.status || (active ? "Waiting" : "Not run");
          return (
            <li
              key={name}
              className={
                state === "completed"
                  ? "done"
                  : state === "running"
                    ? "working"
                    : ""
              }
            >
              <span className="step-num">
                {state === "completed" ? <Check size={15} /> : i + 1}
              </span>
              <span>{label(name)}</span>
              <Tag v={state} />
            </li>
          );
        })}
      </ol>
      <details className="step-log">
        <summary>Step history</summary>
        {job.events.map((event: Obj, i: number) => (
          <div key={i}>
            <span>
              {label(event.node)} · {label(event.status)}
            </span>
            <small>
              {dateTime(event.created)} IST{" "}
              {event.detail && " · " + label(event.detail)}
            </small>
          </div>
        ))}
      </details>
      <Snapshot data={job.manifest} />
      {user.role === "Admin" && (
        <details className="step-log">
          <summary>Technical details</summary>
          <small>Analysis ID · {job.id}</small>
          {job.events.map((e: Obj, i: number) => (
            <div key={i}>
              <span>
                {e.node} · {e.status}
              </span>
              <small>
                {dateTime(e.created)} IST · {e.detail}
              </small>
            </div>
          ))}
        </details>
      )}
      {["Admin", "Analyst"].includes(user.role) &&
        !["completed", "waiting_for_review"].includes(job.status) && (
          <button
            disabled={busy}
            onClick={() =>
              post("runs/" + job.id + (active ? "/Cancel" : "/Retry"))
            }
          >
            {active ? "Cancel" : "Retry"}
          </button>
        )}
    </div>
  );
}

function actionGroup(action: string) {
  if (/approv|report|review|download|export/i.test(action))
    return "Reports & reviews";
  if (/membership|workspace|settings|schedule/i.test(action))
    return "Workspace";
  if (/import|upload|dataset/i.test(action)) return "Data";
  return "Analysis";
}
function ActivityEntry({
  item,
  actor,
  subject,
}: {
  item: Obj;
  actor: string;
  subject: string;
}) {
  const group = actionGroup(item.action);
  const [copy, setCopy] = useState("Copy event ID");
  const Icon =
    group === "Workspace"
      ? UserRound
      : group === "Analysis"
        ? Activity
        : FileText;
  return (
    <details className="activity-entry">
      <summary>
        <span className="activity-symbol">
          <Icon size={18} />
        </span>
        <span className="activity-body">
          <strong>{label(item.action)}</strong>
          <small>
            {actor}
            {subject && subject !== "—" && " · " + subject}
          </small>
        </span>
        <time dateTime={new Date(item.created * 1000).toISOString()}>
          {dateTime(item.created)}
        </time>
        <ChevronDown size={17} />
      </summary>
      <div className="activity-extra">
        <span>{group}</span>
        {item.previous !== item.current && (item.previous || item.current) && (
          <span className="change">
            {label(item.previous)} <ArrowRight size={14} />{" "}
            {label(item.current)}
          </span>
        )}
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(item.id);
              setCopy("Copied");
            } catch {
              setCopy("Copy unavailable");
            }
          }}
        >
          {copy}
        </button>
      </div>
    </details>
  );
}

export function ActivityLog() {
  const q = useData("audit");
  const { user, runs } = useApp();
  const [search, find] = useState(""),
    [group, filter] = useState(""),
    [page, pick] = useState(0);
  if (!q.data) return <Loading q={q} />;
  const names = new Map<string, string>(
    runs.map((r: Obj) => [r.id, label(r.preset) + " · " + dateTime(r.created)]),
  );
  const entries = q.data
    .map((item: Obj) => ({
      item,
      actor: member(item.actor, user.actor),
      subject:
        item.actor === "Provider"
          ? "AI response"
          : names.get(item.target) ||
            (item.target?.startsWith("supabase:")
              ? member(item.target, user.actor)
              : label(item.target)),
    }))
    .filter(
      ({ item, actor, subject }: Obj) =>
        (!group || actionGroup(item.action) === group) &&
        [
          actor,
          subject,
          label(item.action),
          item.actor,
          item.action,
          item.target,
          item.id,
          item.previous,
          item.current,
        ]
          .join(" ")
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort((a: Obj, b: Obj) => b.item.created - a.item.created);
  const count = entries.length,
    size = 10,
    max = Math.max(0, Math.ceil(count / size) - 1),
    current = Math.min(page, max),
    start = current * size;
  return (
    <section className="activity-log">
      <div className="activity-tools">
        <label>
          <Search size={18} />
          <input
            type="search"
            aria-label="Search activity"
            placeholder="Search people, actions or records"
            value={search}
            onChange={(e) => {
              find(e.target.value);
              pick(0);
            }}
          />
        </label>
        <select
          aria-label="Filter activity"
          value={group}
          onChange={(e) => {
            filter(e.target.value);
            pick(0);
          }}
        >
          <option value="">All activity</option>
          {["Analysis", "Reports & reviews", "Data", "Workspace"].map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        {(search || group) && (
          <button
            onClick={() => {
              filter("");
              find("");
              pick(0);
            }}
          >
            <X size={16} />
            Clear
          </button>
        )}
      </div>
      <div className="between log-heading">
        <b>
          {count} {count === 1 ? "event" : "events"}
        </b>
        <span>
          <Clock3 size={14} /> India time (IST)
        </span>
      </div>
      {entries.slice(start, start + size).map((entry: Obj) => (
        <ActivityEntry
          key={entry.item.id}
          item={entry.item}
          actor={entry.actor}
          subject={entry.subject}
        />
      ))}
      {!count && (
        <p>
          {q.data.length
            ? "No matching activity. Try a different search or filter."
            : "New workspace activity will appear here."}
        </p>
      )}
      {count > size && (
        <div className="between pagination">
          <button disabled={!current} onClick={() => pick(current - 1)}>
            Previous
          </button>
          <span>
            {start + 1}–{Math.min(start + size, count)} of {count}
          </span>
          <button disabled={current === max} onClick={() => pick(current + 1)}>
            Next
          </button>
        </div>
      )}
    </section>
  );
}
