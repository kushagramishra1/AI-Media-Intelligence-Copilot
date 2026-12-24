"use client";
import { useEffect, useState, useRef } from "react";
import {
  Download,
  Sparkle,
  Sparkles,
  CodeXml,
  Plus,
  History,
  Calendar,
  MapPin,
  Clock,
  Database,
} from "lucide-react";
import { Header, Dates, Run } from "./workspace";
import {
  api,
  Obj,
  Chart,
  Composer,
  Data,
  Jump,
  Kpis,
  Loading,
  Panel,
  Table,
  Tag,
  Trend,
  fmt,
  period,
  png,
  saveFile,
  useApp,
  useData,
} from "./common";
export function Dashboard() {
  const { go, end, runs, panel, user, setEnd } = useApp(),
    q = useData("dashboard?end=" + end);
  if (!q.data) return <Loading q={q} />;
  const { ads: a, bookings: b, signal: g, cases: c } = q.data,
    open = c.filter((x: Obj) => !["Resolved", "Approved"].includes(x.status)),
    v = Object.values(a.days);
  const health = g.devices
    ? ((g.healthy / g.devices) * 100).toFixed(1) + "%"
    : null;
  return (
    <>
      <Header>
        <Dates />
        <Run />
        <button onClick={() => go("reports")}>
          <Download />
          Export report
        </button>
      </Header>
      {!a.total && (
        <Jump
          action={() =>
            end !== user.dataset.end_day
              ? setEnd(user.dataset.end_day)
              : go("sources")
          }
        >
          {end !== user.dataset.end_day
            ? "No logs in this period. Restore the dataset week."
            : "Upload playout logs for this week."}
        </Jump>
      )}
      <Kpis
        items={[
          [
            "Ad spots",
            a.total || null,
            v,
            () => go("analytics"),
            "Playout logs · " + a.period,
          ],
          [
            "Booking match rate",
            b.rate != null ? b.rate + "%" : null,
            Object.values(b.counts || {}),
            () => go("spotreview"),
            b.matched + " of " + b.booked,
          ],
          [
            "Healthy devices",
            health,
            [g.high, g.flagged, g.healthy],
            () => go("signalguard"),
            g.healthy + " of " + g.devices + " · snapshot",
          ],
          [
            "Open investigations",
            open.length,
            [...open].reverse().map((_: any, i: number) => i + 1),
            () => go("investigations"),
            "All open cases",
          ],
        ]}
      />
      <div className="grid wide">
        <section>
          <h2>
            <button className="plain" onClick={() => go("analytics")}>
              Advertising activity
            </button>
          </h2>
          <Trend a={a} />
        </section>
        <section>
          <h2>Booking reconciliation</h2>
          {b.error ? (
            <Jump action={() => go("sources")}>{b.error}</Jump>
          ) : (
            <div className="donut" onClick={() => go("spotreview")}>
              <Chart
                height={260}
                option={{
                  tooltip: { trigger: "item" },
                  series: [
                    {
                      type: "pie",
                      radius: ["68%", "91%"],
                      label: { show: false },
                      color: ["#ffa410", "#00877e"],
                      data: [
                        { value: b.review, name: "Review" },
                        { value: b.matched, name: "Matched" },
                      ],
                    },
                  ],
                  title: {
                    text: b.rate + "%",
                    left: "center",
                    top: "43%",
                    textStyle: {
                      fontSize: 32,
                      fontWeight: 800,
                      color: "#00877e",
                    },
                  },
                }}
              />
              <div>
                <p>Matched</p>
                <strong>{fmt(b.matched)}</strong>
                <p>Review</p>
                <strong className="orange">{fmt(b.review)}</strong>
              </div>
            </div>
          )}
        </section>
      </div>
      <div className="grid lower">
        <section>
          <h2>Recent investigations</h2>
          <Table
            cols={{
              id: "ID",
              issue: "Issue",
              source: "Source",
              severity: "Priority",
            }}
            items={c.slice(0, 3)}
            click={(x) => go("investigations", { id: x.id })}
          />
        </section>
        <section className="mint">
          <h2>
            <Sparkles /> AI Copilot
          </h2>
          <h3>What changed this week?</h3>
          <Composer
            placeholder="Ask Copilot"
            submit={(question) => go("copilot", { question })}
          />
        </section>
      </div>
      {runs[0] && (
        <Jump action={() => panel("run" + runs[0].id)}>
          Latest analysis · {runs[0].status}
        </Jump>
      )}
    </>
  );
}
const first = "Which brands led prime-time advertising last week?";
export function Copilot() {
  const { end, params, go, brand, user, panel, toast } = useApp(),
    q = useData("conversations");
  const [msg, set] = useState<Obj>(),
    [conversation, chat] = useState("saved"),
    [modal, show] = useState(""),
    [busy, wait] = useState(false),
    [last, retry] = useState("");
  const pending = useRef<AbortController | null>(null),
    started = useRef(false),
    current = useRef(end);
  async function ask(question: string) {
    pending.current?.abort();
    let ac = new AbortController();
    pending.current = ac;
    retry(question);
    wait(true);
    try {
      let x = await api(
        "conversations",
        { question, conversation, end },
        ac.signal,
      );
      if (!ac.signal.aborted) {
        set(x);
        q.refetch();
        if (x.answer.run) panel("run" + x.answer.run);
      }
    } catch (e: any) {
      if (!ac.signal.aborted) toast(e.message);
    } finally {
      if (!ac.signal.aborted) wait(false);
    }
  }
  useEffect(() => {
    if (q.data && !started.current) {
      started.current = true;
      const saved =
        q.data.find((m: Obj) => m.question === first && m.answer.end === end) ||
        q.data.at(-1);
      if (params.question) {
        ask(params.question);
        history.replaceState({}, "", "/copilot");
      } else if (saved && saved.answer.end === end) {
        set(saved);
        chat(saved.conversation);
      } else if (user.scope === "demo")
        ask(
          end === user.dataset.end_day
            ? first
            : "Which brands led prime-time advertising this period?",
        );
    }
  }, [q.data]);
  useEffect(() => {
    if (current.current !== end) {
      current.current = end;
      if (msg?.answer.analytics)
        ask(msg.question.replace(/last week/i, "this period"));
    }
  }, [end]);
  const a = msg?.answer,
    values = a?.bars || {},
    labels = Object.keys(values),
    details = a?.analytics;
  function open() {
    go(a.link, {
      ...(a.link === "analytics"
        ? { brand: details.filters.brand, prime: a.prime }
        : { id: a.refs?.[0] || "" }),
    });
  }
  return (
    <div className="grid cop">
      <div>
        <Header>
          <button aria-label="Saved chats" onClick={() => show("Saved chats")}>
            <History />
          </button>
          <button
            className="primary"
            onClick={() => {
              set(undefined);
              chat(crypto.randomUUID());
              retry("");
            }}
          >
            <Plus />
            New chat
          </button>
        </Header>
        <section className="conversation">
          {msg ? (
            <>
              <div className="bubble">{msg.question}</div>
              <div className="response">
                <Sparkle />
                <div>
                  {a.text}
                  <small>
                    {a.mode} · {a.source} · {period(a.end)}
                  </small>
                </div>
              </div>
              {labels.length > 0 && (
                <div className="card bars">
                  <h2>{a.prime ? "Prime-time" : "All-day"} ad spots</h2>
                  <Chart
                    id="bars"
                    height={Math.max(225, labels.length * 47 + 56)}
                    option={{
                      grid: { left: 118, right: 17, bottom: 40, top: 12 },
                      xAxis: {
                        type: "value",
                        splitNumber: 4,
                        axisLabel: { hideOverlap: true },
                        splitLine: { show: false },
                      },
                      yAxis: {
                        type: "category",
                        inverse: true,
                        data: labels,
                        axisLabel: {
                          fontSize: 17,
                          fontWeight: 600,
                          width: 110,
                          overflow: "truncate",
                        },
                      },
                      series: [
                        {
                          type: "bar",
                          barMaxWidth: 38,
                          label: {
                            show: true,
                            position: "insideRight",
                            fontSize: 18,
                            fontWeight: 800,
                            color: "white",
                            formatter: (x: Obj) => fmt(x.value),
                          },
                          data: labels.map((k, i) => ({
                            value: values[k],
                            itemStyle: {
                              color: i ? "#7287ed" : "#00877e",
                              borderRadius: [0, 5, 5, 0],
                            },
                          })),
                        },
                      ],
                    }}
                  />
                  <div className="row">
                    <button onClick={() => show("View query")}>
                      <CodeXml />
                      View query
                    </button>
                    <button
                      onClick={() => png("bars", brand + " · " + period(a.end))}
                    >
                      <Download />
                      Export chart
                    </button>
                    <button onClick={open}>Source rows</button>
                  </div>
                </div>
              )}
              {!labels.length && a.link && (
                <Jump action={open}>Open {a.link}</Jump>
              )}
              {a.refs?.length > 0 && (
                <details>
                  <summary>Evidence ({a.refs.length})</summary>
                  {a.refs.map((id: string) => (
                    <button key={id} onClick={() => go(a.link, { id })}>
                      {id}
                    </button>
                  ))}
                </details>
              )}
            </>
          ) : (
            <p>
              Choose a question to begin. Guided offline supports advertising,
              bookings and signal checks.
            </p>
          )}
          {busy ? (
            <button
              onClick={() => {
                pending.current?.abort();
                wait(false);
              }}
            >
              Cancel request
            </button>
          ) : (
            <Composer placeholder="Ask a follow-up…" submit={ask} />
          )}
        </section>
      </div>
      <div className="rail">
        <section>
          <h2>Analysis details</h2>
          <div className="detail">
            <Calendar />
            Period <Dates />
          </div>
          <div className="detail">
            <Clock />
            Time slot{" "}
            <span>{details && a.prime ? "19:00 – 23:00 IST" : "All day"}</span>
          </div>
          <div className="detail">
            <MapPin />
            Market{" "}
            <span>{user.scope === "demo" ? "All India" : "All markets"}</span>
          </div>
          <div className="detail">
            <Database />
            Source <span>{a?.source || "—"}</span>
          </div>
          {details && <small>Compared with {details.prior}</small>}
        </section>
        <section>
          <h2>Suggested questions</h2>
          {[
            ...(details
              ? [
                  "Break " + a.brand + " down by day.",
                  "Compare it with the previous seven days.",
                ]
              : [first]),
            "Show ads shorter than booked.",
            "Show high-priority device alerts.",
            "Run complete analysis",
          ].map((x) => (
            <Jump key={x} action={() => ask(x)}>
              {x}
            </Jump>
          ))}
          {last && (
            <button className="plain" onClick={() => ask(last)}>
              Retry
            </button>
          )}
        </section>
      </div>
      {modal && (
        <Panel title={modal} close={() => show("")}>
          {modal === "Saved chats" ? (
            q.data
              ?.slice()
              .reverse()
              .map((x: Obj) => (
                <Jump
                  key={x.id}
                  action={() => {
                    set(x);
                    chat(x.conversation);
                    show("");
                  }}
                >
                  {x.question}
                </Jump>
              ))
          ) : (
            <>
              <p>
                Count observed playout records per brand. Percentage change uses
                the prior seven days, rounded to the nearest percent.
              </p>
              <Data
                v={{
                  query: a.query_id,
                  version: user.scope,
                  sql: details.query,
                  bindings: details.bindings,
                  days: details.days,
                  previous: details.previous.days,
                }}
              />
            </>
          )}
        </Panel>
      )}
    </div>
  );
}
export function Analytics() {
  const { params, end, brand } = useApp(),
    [f, change] = useState<Obj>(params),
    q = useData("analytics?" + new URLSearchParams({ ...f, end }));
  const a = q.data;
  return (
    <>
      <Header>
        <Dates />
      </Header>
      <section>
        <div className="row">
          {["brand", "channel", "market", "genre"].map((k) => (
            <select
              key={k}
              value={f[k] || ""}
              onChange={(e) => change({ ...f, [k]: e.target.value })}
            >
              <option value="">All {k}s</option>
              {a?.options[k]?.map((v: string) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          ))}
          <label>
            <input
              type="checkbox"
              checked={String(f.prime) === "true"}
              onChange={(e) => change({ ...f, prime: e.target.checked })}
            />{" "}
            Prime time
          </label>
        </div>
        {a ? (
          <>
            <h2>{fmt(a.total)} observed spots</h2>
            <Trend a={a} />
            <div className="row">
              <button onClick={() => png("trend", brand + " · " + period(end))}>
                Export PNG
              </button>
              <button
                onClick={() =>
                  saveFile(
                    "activity.csv",
                    [
                      brand.replace(/[^a-zA-Z0-9 .]/g, ""),
                      "Day,Spots",
                      ...Object.entries(a.days).map((x) => x.join(",")),
                    ].join("\n"),
                  )
                }
              >
                Daily CSV
              </button>
            </div>
            <Table
              cols={{ day: "Date", count: "Spots" }}
              items={Object.entries(a.days).map(([day, count]) => ({
                day,
                count,
              }))}
            />
            <h2>Source rows · first 200</h2>
            <Table
              cols={{
                id: "Spot",
                brand: "Brand",
                start: "Start IST",
                channel: "Channel",
                duration: "Seconds",
                source: "Source",
              }}
              items={a.logs}
            />
          </>
        ) : (
          <Loading q={q} />
        )}
      </section>
    </>
  );
}
