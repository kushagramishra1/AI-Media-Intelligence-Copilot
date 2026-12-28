"use client";
import { useState, useEffect } from "react";
import {
  TriangleAlert,
  Check,
  ExternalLink,
  Upload,
  Zap,
  Search,
  Sparkles,
} from "lucide-react";
import { member, label } from "./labels";
import { focusDetail } from "./common";
import { Header, Run } from "./workspace";
import {
  Obj,
  Chart,
  Data,
  Jump,
  Kpis,
  Loading,
  Panel,
  Table,
  Tag,
  fmt,
  useApp,
  useData,
} from "./common";
function useCase() {
  const { post, end, go } = useApp();
  return async (id: string) => {
    let k = await post("cases", { id, end });
    if (k) go("investigations", { id: k });
  };
}
function selectId(id: string) {
  history.replaceState(
    {},
    "",
    location.pathname + "?id=" + encodeURIComponent(id),
  );
}
export function Spot() {
  const { params, user, end, go, post, busy } = useApp(),
    open = useCase(),
    q = useData("reconciliations?end=" + end);
  const [selected, pick] = useState(params.id || ""),
    [offset, move] = useState(Number(params.offset || 0)),
    [issue, filter] = useState(
      params.issue ?? (params.id && !params.search ? "All bookings" : ""),
    ),
    [text, search] = useState(params.search || ""),
    [modal, show] = useState(""),
    [ids, check] = useState<string[]>([]);
  useEffect(() => {
    const query = new URLSearchParams();
    if (selected) query.set("id", selected);
    if (offset) query.set("offset", String(offset));
    if (issue || selected) query.set("issue", issue);
    if (text) query.set("search", text);
    history.replaceState(
      {},
      "",
      location.pathname + (query.size ? "?" + query : ""),
    );
  }, [selected, offset, issue, text]);
  const b = q.data;
  if (!b) return <Loading q={q} />;
  const items = b.items.filter(
    (x: Obj) =>
      (issue
        ? issue === "All bookings" || x.issue === issue
        : x.issue !== "Matched") &&
      [
        x.id,
        x.brand,
        x.channel,
        x.start,
        x.campaign,
        b.decisions[x.id]?.status || "Pending",
      ]
        .join(" ")
        .toLowerCase()
        .includes(text.toLowerCase()),
  );
  const selectedIndex = selected
    ? items.findIndex((item: Obj) => item.id === selected)
    : -1;
  const page =
    selectedIndex >= 0
      ? Math.floor(selectedIndex / 5)
      : Math.min(
          Math.max(0, Math.ceil(items.length / 5) - 1),
          Number.isInteger(offset) && offset > 0 ? offset : 0,
        );
  const shown = items.slice(page * 5, page * 5 + 5),
    x = selected ? items[selectedIndex] : shown[0],
    p = x?.observed,
    r = b.decisions[x?.id],
    s = user.settings;
  const diff = p ? x.duration - p.duration : 0;
  const perDay = (key: string) =>
    [...new Set(b.items.map((z: Obj) => z.start.slice(0, 10)))]
      .sort()
      .map(
        (day) =>
          b.items.filter(
            (z: Obj) =>
              z.start.slice(0, 10) === day &&
              (!key || (key === "Matched") === (z.issue === "Matched")),
          ).length,
      );
  function change(v: string) {
    check([]);
    filter(v);
    move(0);
    pick("");
  }
  function choose(k: string) {
    pick(k);
    move(page);
    focusDetail(".evidence");
  }
  function draft() {
    return (
      user.scope +
      "-note-" +
      (modal === "Assign bookings" ? "bulk-" + ids.join(",") : x.id)
    );
  }
  return (
    <>
      <Header>
        <button
          disabled={!["Admin", "Analyst"].includes(user.role)}
          onClick={() => go("sources", { kind: "playouts" })}
        >
          <Upload />
          Upload Data
        </button>
        <Run name="Reconciliation" />
      </Header>
      <Kpis
        items={[
          ["Scheduled ads", b.booked, perDay(""), () => change("All bookings")],
          ["Matched", b.matched, perDay("Matched"), () => change("Matched")],
          ["Needs review", b.review, perDay("Review"), () => change("")],
          [
            "Match rate",
            b.rate != null ? b.rate + "%" : null,
            perDay("Matched"),
            () => go("settings"),
          ],
        ]}
      />
      {b.error ? (
        <Jump action={() => go("sources")}>{b.error}</Jump>
      ) : (
        <div className="grid split">
          <section>
            <div className="between">
              <h2>Review queue ({items.length})</h2>
              <button
                className="plain link"
                onClick={() => {
                  search("");
                  change("All bookings");
                }}
              >
                Clear filters
              </button>
            </div>
            <div className="row filters">
              <select
                aria-label="Issue"
                value={issue}
                onChange={(e) => change(e.target.value)}
              >
                <option value="">Needs review</option>
                {["All bookings", ...Object.keys(b.counts)].map((v) => (
                  <option value={v} key={v}>
                    {label(v)}
                  </option>
                ))}
              </select>
              <input
                aria-label="Search ads by ID, brand, channel, status, date or campaign"
                placeholder="Search ads"
                value={text}
                onChange={(e) => {
                  check([]);
                  pick("");
                  search(e.target.value);
                  move(0);
                }}
              />
            </div>
            {shown.map((z: Obj) => (
              <div
                key={z.id}
                className={"queue " + (x?.id === z.id ? "chosen" : "")}
              >
                <input
                  type="checkbox"
                  disabled={user.role === "Viewer" || busy}
                  aria-label={"Assign " + z.id}
                  checked={ids.includes(z.id)}
                  onChange={(e) =>
                    check(
                      e.target.checked
                        ? [...ids, z.id]
                        : ids.filter((id) => z.id !== id),
                    )
                  }
                />
                <button className="plain" onClick={() => choose(z.id)}>
                  <b>{z.id}</b>
                  <span>
                    {z.channel}
                    {b.decisions[z.id] && (
                      <small>{b.decisions[z.id].status}</small>
                    )}
                  </span>
                  <Tag v={z.issue} />
                </button>
              </div>
            ))}
            <div className="between">
              <button
                disabled={!page}
                onClick={() => {
                  move(page - 1);
                  pick("");
                }}
              >
                Previous
              </button>
              {ids.length && x ? (
                <button onClick={() => show("Assign bookings")}>
                  Assign {ids.length}
                </button>
              ) : (
                <small>
                  {items.length
                    ? page * 5 +
                      1 +
                      " – " +
                      (page * 5 + shown.length) +
                      " of " +
                      items.length
                    : "No ads match your current filters"}
                </small>
              )}
              <button
                disabled={(page + 1) * 5 >= items.length}
                onClick={() => {
                  move(page + 1);
                  pick("");
                }}
              >
                Next
              </button>
            </div>
          </section>
          {selected && !x && (
            <section role="status">
              This ad is unavailable in the selected week. Select an ad from the
              review queue.
            </section>
          )}
          {x && (
            <section className="evidence" tabIndex={-1}>
              <h2>Scheduled ad {x.id}</h2>
              <p>
                {x.brand}　•　{x.channel}　{r && <Tag v={r.status} />}
              </p>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Field</th>
                      <th>Scheduled</th>
                      <th>Actual</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      [
                        "Start time",
                        x.start.slice(11, 16),
                        p?.start.slice(11, 16),
                      ],
                      ["Duration", x.duration + "s", p && p.duration + "s"],
                      ["Creative", x.creative, p?.creative],
                      ...(p && x.channel !== p.channel
                        ? [["Channel", x.channel, p.channel]]
                        : []),
                    ].map(([k, a, b]) => (
                      <tr key={k} className={a !== b ? "diff" : ""}>
                        <td>{k}</td>
                        <td>{a}</td>
                        <td>{b || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="warning">
                <TriangleAlert />
                <div>
                  <b>
                    {diff
                      ? Math.abs(diff) +
                        " seconds " +
                        (diff > 0 ? "shorter" : "longer") +
                        " than scheduled"
                      : x.issue}
                  </b>
                  <p>
                    {diff
                      ? "Check the approved creative length before resolving."
                      : x.issue === "Missing log"
                        ? "Supporting details are unavailable. Check the source feed before drawing conclusions."
                        : "Verify transmission time, creative and candidate logs."}
                  </p>
                </div>
              </div>
              <div className="row equal">
                <button onClick={() => show("View log")}>
                  <ExternalLink />
                  View log
                </button>
                <button
                  className="primary"
                  disabled={user.role === "Viewer"}
                  onClick={() =>
                    show(r?.status === "Reviewed" ? "Reopen" : "Mark reviewed")
                  }
                >
                  <Check />
                  {r?.status === "Reviewed" ? "Reopen" : "Mark reviewed"}
                </button>
              </div>
              <div className="between">
                <small>
                  Rule v{s.version} · ±{s.timing} min · ±{s.duration}s
                </small>
                <button
                  className="plain link"
                  disabled={user.role === "Viewer"}
                  onClick={() => open(x.id)}
                >
                  Open issue
                </button>
              </div>
              {r && (
                <p>
                  {r.owner && member(r.owner, user.actor)} {r.note}
                </p>
              )}
              {modal && (
                <Panel title={modal} close={() => show("")}>
                  {modal === "View log" ? (
                    <Data v={x} />
                  ) : (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        let d = Object.fromEntries(
                          new FormData(e.currentTarget),
                        );
                        if (
                          await post(
                            "reviews",
                            {
                              ...d,
                              id: x.id,
                              end,
                              ids: modal === "Assign bookings" ? ids : [],
                              status:
                                modal === "Assign bookings"
                                  ? "Assigned"
                                  : modal === "Reopen"
                                    ? "Reopened"
                                    : "Reviewed",
                            },
                            "Review saved",
                          )
                        ) {
                          sessionStorage.removeItem(draft());
                          show("");
                          check([]);
                        }
                      }}
                    >
                      <p>
                        {modal === "Assign bookings" ? ids.join(", ") : x.id} ·
                        Evidence stays unchanged.
                      </p>
                      <input
                        name="owner"
                        required={modal === "Assign bookings"}
                        placeholder="Owner"
                        defaultValue={
                          modal === "Assign bookings" ? "" : r?.owner
                        }
                      />
                      <textarea
                        name="note"
                        placeholder="Review note"
                        defaultValue={
                          sessionStorage.getItem(draft()) ??
                          (modal === "Assign bookings" ? "" : r?.note)
                        }
                        onChange={(e) =>
                          sessionStorage.setItem(draft(), e.target.value)
                        }
                      />
                      <button className="primary" disabled={busy}>
                        Confirm
                      </button>
                    </form>
                  )}
                </Panel>
              )}
            </section>
          )}
        </div>
      )}
    </>
  );
}
export function Signal() {
  const { params, user, end, post, go, busy } = useApp(),
    open = useCase();
  const [market, choose] = useState(""),
    [id, pick] = useState(params.id || ""),
    [zoom, scale] = useState("Last 24 hours"),
    [modal, show] = useState(
      String(params.id).startsWith("D-") ? "High priority" : "",
    ),
    q = useData("alerts?end=" + end + "&market=" + encodeURIComponent(market));
  if (!q.data) return <Loading q={q} />;
  const g = q.data,
    a = g.alerts.find((a: Obj) => a.id === id) || g.alerts[0],
    ix = a?.index || 0,
    series =
      zoom === "Last 24 hours"
        ? g.series
        : g.series.slice(Math.max(0, ix - 75), ix + 76);
  function select(x: Obj) {
    pick(x.id);
    selectId(x.id);
    focusDetail(".incident");
  }
  const flags = g.flags.filter(
    (x: Obj) => modal !== "High priority" || x.severity === "High",
  );
  const dist = ["High", "Medium"].map(
    (v) => g.flags.filter((x: Obj) => x.severity === v).length,
  );
  const values = series.map((p: any[]) => p[1]);
  return (
    <>
      <Header>
        {g.markets.length > 1 && (
          <select
            aria-label="Market"
            value={g.market}
            onChange={(e) => {
              pick("");
              choose(e.target.value);
            }}
          >
            {g.markets.map((k: string) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        )}
        <select
          aria-label="Time range"
          value={zoom}
          onChange={(e) => scale(e.target.value)}
        >
          <option>Last 24 hours</option>
          <option>Incident context</option>
        </select>
        {user.scope === "demo" && (
          <button
            className="primary"
            disabled={
              busy ||
              !["Admin", "Analyst"].includes(user.role) ||
              end !== user.dataset.end_day
            }
            onClick={() => show("Simulate incident")}
          >
            <Zap />
            Simulate incident
          </button>
        )}
      </Header>
      <Kpis
        items={["Monitored devices", "Healthy", "Flagged", "High priority"].map(
          (label, i) => [
            label,
            [g.devices, g.healthy, g.flagged, g.high][i],
            g.groups?.map(
              (z: Obj) => [z.devices, z.healthy, z.flagged, z.high][i],
            ) || [...dist, g.healthy],
            () => show(i === 3 ? label : "Device health"),
            "All devices · latest snapshot",
          ],
        )}
      />
      {g.simulation.length > 0 && (
        <button
          className="banner"
          onClick={async () => {
            await post("simulation/Remove");
            pick("");
          }}
        >
          Synthetic {g.simulation[0].kind} · Remove simulation
        </button>
      )}
      {g.error ? (
        <Jump action={() => go("sources")}>{g.error}</Jump>
      ) : (
        <div className="grid lower">
          <div>
            <section>
              <h2>Device activity · events per minute (IST)</h2>
              <Chart
                height={270}
                option={{
                  description:
                    "Expected and actual device events per minute in " +
                    g.market,
                  grid: { left: 62, right: 16, top: 38, bottom: 58 },
                  legend: {
                    bottom: 2,
                    left: 0,
                    data: ["Incoming events", "Expected range"],
                  },
                  xAxis: {
                    type: "category",
                    axisLabel: {
                      hideOverlap: true,
                      fontSize: 12,
                      interval: series.length > 400 ? 179 : 29,
                    },
                    data: series.map((p: any[]) => p[0]),
                    boundaryGap: false,
                  },
                  yAxis: { type: "value", scale: true },
                  series: [
                    {
                      name: "Lower bound",
                      type: "line",
                      stack: "band",
                      symbol: "none",
                      lineStyle: { opacity: 0 },
                      data: series.map((x: any[]) => x[2]),
                    },
                    {
                      name: "Expected range",
                      type: "line",
                      stack: "band",
                      symbol: "none",
                      lineStyle: { opacity: 0 },
                      tooltip: { valueFormatter: () => "See source events" },
                      areaStyle: { color: "#c7ceff" },
                      data: series.map((x: any[]) =>
                        x[3] == null ? null : x[3] - x[2],
                      ),
                    },
                    {
                      name: "Incoming events",
                      type: "line",
                      color: "#00877e",
                      symbol: "none",
                      data: values,
                      markPoint: a
                        ? {
                            symbol: "circle",
                            symbolSize: 14,
                            itemStyle: { color: "#ff5353" },
                            label: {
                              show: true,
                              position: "top",
                              formatter: a.time,
                              backgroundColor: "#ff5353",
                              padding: 6,
                              color: "white",
                            },
                            data: [{ coord: [a.time, a.observed ?? a.lo] }],
                          }
                        : undefined,
                    },
                  ],
                }}
              />
              <button
                className="plain link"
                onClick={() => show("Source events")}
              >
                {g.market} · {end} IST · Source events
              </button>
            </section>
            <section>
              <h2>Alert queue</h2>
              <Table
                cols={{ time: "Time", issue: "Alert", severity: "Severity" }}
                items={g.alerts}
                click={select}
              />
              {g.warning}
            </section>
          </div>
          {a ? (
            <section className="incident" tabIndex={-1}>
              <h2>
                <TriangleAlert />
                {a.issue}
              </h2>
              <Tag v={a.severity + " priority"} />
              <p>
                {a.time} IST　•　{a.market}
              </p>
              <div className="measure">
                <div>
                  Observed
                  <strong>
                    {fmt(a.observed)}
                    {a.observed != null && "/min"}
                  </strong>
                </div>
                <div>
                  Expected
                  <strong>
                    {a.lo == null ? "—" : fmt(a.lo) + "–" + fmt(a.hi) + "/min"}
                  </strong>
                </div>
              </div>
              <div className="advice">
                <h2>
                  <Sparkles />
                  Suggested checks
                </h2>
                {a.issue === "Missing data"
                  ? "Check transmission gaps and delayed batches. Missing data differs from zero events."
                  : "Review live programme events and check for duplicate uploads."}
              </div>
              <button
                className="primary"
                disabled={user.role === "Viewer"}
                onClick={() => open(a.id)}
              >
                <Search />
                Open issue
              </button>
              <details>
                <summary>Advanced Details</summary>
                <p>
                  Same-minute historical median ± {user.settings.band} MAD.
                  Isolation Forest score is a ranking, not a probability.
                </p>
                <Data v={{ ...a, evaluation: g.evaluation }} />
              </details>
            </section>
          ) : (
            <section>No alerts for {g.market}.</section>
          )}
        </div>
      )}
      {modal && (
        <Panel title={modal} close={() => show("")}>
          {modal === "Simulate incident" ? (
            <>
              <p>
                Add a tagged batch at 21:10 IST. This replaces the previous
                simulation.
              </p>
              {["Gap", "Spike", "Duplicate"].map((k) => (
                <button
                  key={k}
                  disabled={busy}
                  onClick={async () => {
                    let result = await post("simulation/" + k);
                    if (result) {
                      pick(
                        result.alerts.find((x: Obj) => x.time === "21:10")?.id,
                      );
                      show("");
                    }
                  }}
                >
                  {k}
                </button>
              ))}
            </>
          ) : modal === "Source events" ? (
            <Table
              cols={{ 0: "IST", 1: "Count", 2: "Lower", 3: "Upper" }}
              items={series}
            />
          ) : (
            <>
              <p>
                {fmt(g.healthy)} healthy across all markets. Flagged devices
                below.
              </p>
              <Table
                cols={{
                  id: "Device",
                  severity: "Priority",
                  delay: "Delay (s)",
                  duplicates: "Duplicates",
                  rate: "Rate",
                  reasons: "Reason",
                }}
                items={flags}
              />
            </>
          )}
        </Panel>
      )}
    </>
  );
}
