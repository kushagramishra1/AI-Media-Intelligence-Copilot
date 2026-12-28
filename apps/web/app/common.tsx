"use client";
import { useEffect, useRef, useState, createContext, useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import * as Dialog from "@radix-ui/react-dialog";
import {
  X,
  ArrowRight,
  ChevronRight,
  Tv,
  CircleCheck,
  Radio,
  ListChecks,
} from "lucide-react";
import { label as displayLabel } from "./labels";
import { authorization, cloud } from "./supabase";
import type { paths } from "./schema";
export type ApiPath = keyof paths;
export type Obj = Record<string, any>;
export const context = createContext<Obj>({});
export const useApp = () => useContext(context);
import { fmt, dateTime } from "./format";
export { fmt, dateTime, period } from "./format";
let csrf = "";
export async function api(path: string, data?: any, signal?: AbortSignal) {
  const res = await fetch("/api/" + path, {
    method: data === undefined ? "GET" : "POST",
    headers: {
      ...(await authorization()),
      "x-csrf": csrf,
      "x-suite": "local",
      ...(data instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
    },
    body: data instanceof FormData ? data : JSON.stringify(data),
    signal: signal || AbortSignal.timeout(60000),
  });
  const x = await res.json();
  if (!res.ok)
    throw new Error(
      typeof x.detail === "string" &&
        !/traceback|exception|postgres(ql)?:|stack trace/i.test(x.detail)
        ? x.detail
        : "The request failed. Check the details and try again.",
    );
  if (x?.csrf) csrf = x.csrf;
  return x;
}
export async function downloadProtected(
  event: React.MouseEvent<HTMLAnchorElement>,
) {
  if (!cloud) return;
  event.preventDefault();
  const href = event.currentTarget.getAttribute("href") || "";
  if (!href.startsWith("/api/")) return;
  try {
    const response = await fetch(href, {
      headers: { ...(await authorization()), "x-suite": "local" },
    });
    if (!response.ok) throw Error();
    if (href.startsWith("/api/downloads/")) {
      const { url } = await response.json();
      location.assign(url);
    } else {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download = href.split("/").slice(-2).join(".");
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    }
  } catch {
    window.alert("Download unavailable. Check your access and try again.");
  }
}
export function useData(path: string, poll = false) {
  const { user } = useApp();
  return useQuery({
    queryKey: [user?.scope, user?.role, path],
    queryFn: () => api(path),
    enabled: !!path,
    refetchInterval: poll ? 1800 : false,
  });
}
export function Panel({
  title,
  children,
  close,
}: {
  title: string;
  children: React.ReactNode;
  close: () => void;
}) {
  return (
    <Dialog.Root open onOpenChange={(v) => !v && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="shade" />
        <Dialog.Content className="modal" aria-describedby={undefined}>
          <div className="between">
            <Dialog.Title>{title}</Dialog.Title>
            <button aria-label="Close" onClick={close}>
              <X />
            </button>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Data({ v }: { v: unknown }) {
  if (v == null || v === "") return <>—</>;
  if (typeof v !== "object")
    return (
      <>
        {typeof v === "boolean"
          ? v
            ? "Yes"
            : "No"
          : typeof v === "number"
            ? fmt(v)
            : displayLabel(v)}
      </>
    );
  const entries = Object.entries(v).filter(
    ([key]) => !["scope", "batch"].includes(key),
  );
  if (!entries.length) return <>No details available</>;
  return (
    <dl className="facts">
      {entries.map(([key, value]) => {
        const name = Array.isArray(v)
          ? "Item " + (Number(key) + 1)
          : displayLabel(key);
        return value && typeof value === "object" ? (
          <div className="nested" key={key}>
            <dt>
              <details>
                <summary>{name}</summary>
                <Data v={value} />
              </details>
            </dt>
            <dd />
          </div>
        ) : (
          <div key={key}>
            <dt>{name}</dt>
            <dd>
              <Data v={value} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
export function Loading({ q }: { q: any }) {
  return (
    <section>
      {q.error ? (
        <>
          <p role="alert">
            {q.error.message === "Failed to fetch"
              ? "We couldn’t load your data. Check your connection and try again."
              : q.error.message}
          </p>
          <button onClick={() => q.refetch()}>Try again</button>
        </>
      ) : (
        <div className="skeleton" role="status">
          Loading records…
        </div>
      )}
    </section>
  );
}
export function Tag({ v }: { v: string }) {
  return (
    <span
      className={
        "tag " +
        (/High|Duration|failed|Blocked/.test(v)
          ? "red"
          : /Medium|Missing|partial|Draft|Synthetic|Incomplete/.test(v)
            ? "amber"
            : /Timing|Requested|running|queued|waiting_for_review/.test(v)
              ? "blue"
              : /Waiting|Not run|cancel/i.test(v)
                ? "neutral"
                : "")
      }
    >
      {displayLabel(v)}
    </span>
  );
}
export function Table({
  cols,
  items,
  click,
}: {
  cols: Obj;
  items: any[];
  click?: (r: any) => void;
}) {
  const [sort, set] = useState("");
  let data = [...items];
  if (sort)
    data.sort(
      (x, y) =>
        String(x[sort.replace("-", "")]).localeCompare(
          String(y[sort.replace("-", "")]),
          "en",
          { numeric: true },
        ) * (sort.startsWith("-") ? -1 : 1),
    );
  return (
    <div className="scroll records">
      <table>
        <thead>
          <tr>
            {Object.entries(cols).map(([k, v]) => (
              <th
                key={k}
                aria-sort={
                  sort === k
                    ? "ascending"
                    : sort === "-" + k
                      ? "descending"
                      : "none"
                }
              >
                <button
                  className="plain"
                  onClick={() => set(sort === k ? "-" + k : k)}
                >
                  {v}
                  {sort === k ? " ↑" : sort === "-" + k ? " ↓" : ""}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((x, i) => (
            <tr
              key={i}
              className={click ? "click" : ""}
              tabIndex={click ? 0 : undefined}
              onKeyDown={(e) => e.key === "Enter" && click?.(x)}
              onClick={() => click?.(x)}
            >
              {Object.keys(cols).map((k) => (
                <td key={k} data-label={cols[k]}>
                  {["severity", "status", "priority"].includes(k) ? (
                    <Tag v={x[k] || "—"} />
                  ) : ["created", "updated"].includes(k) ? (
                    dateTime(x[k])
                  ) : k === "source" ? (
                    displayLabel(x[k])
                  ) : (
                    fmt(x[k])
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!items.length && <p>No matching records.</p>}
    </div>
  );
}
export function Kpis({ items }: { items: any[][] }) {
  return (
    <div className="kpis">
      {items.map(([label, v, series, action, title], i) => {
        const Icon = [Tv, CircleCheck, Radio, ListChecks][i % 4];
        let values = (series || []).filter((n: any) => n != null).map(Number);
        let max = Math.max(...values),
          min = Math.min(...values);
        let line = values
          .map((v: number, j: number) =>
            [
              (j * 100) / Math.max(1, values.length - 1),
              36 - (30 * (v - min)) / Math.max(1, max - min),
            ].join(","),
          )
          .join(" ");
        let color =
          label === "Match rate" || label === "Healthy devices"
            ? "#009c88"
            : label === "Needs review"
              ? "#ff5656"
              : ["#009c88", "#6571ff", "#ffa000", "#ff5656"][i];
        return (
          <button
            className="card kpi"
            key={label}
            title={title}
            onClick={action}
          >
            <span>{label}</span>
            {title && <Icon className="metric-icon" aria-hidden />}
            <strong
              style={{
                color:
                  label === "Match rate"
                    ? "#00847b"
                    : ["Needs review", "Flagged"].includes(label)
                      ? "var(--warn)"
                      : undefined,
              }}
            >
              {fmt(v)}
            </strong>
            {title && <small>{title}</small>}
            {!title && values.length > 1 && (
              <svg viewBox="0 0 100 46" preserveAspectRatio="none">
                <defs>
                  <linearGradient x1="0" y1="0" x2="0" y2="1" id={"g" + i}>
                    <stop stopColor={color} stopOpacity=".32" />
                    <stop offset="1" stopColor={color} stopOpacity=".03" />
                  </linearGradient>
                </defs>
                <polygon
                  fill={"url(#g" + i + ")"}
                  points={"0,46 " + line + " 100,46"}
                />
                <polyline
                  points={line}
                  stroke={color}
                  fill="none"
                  strokeWidth="3"
                />
              </svg>
            )}
          </button>
        );
      })}
    </div>
  );
}
export function Chart({
  option,
  height = 270,
  id,
  click,
}: {
  option: any;
  height?: number;
  id?: string;
  click?: (x: any) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let chart: any,
      observer: ResizeObserver,
      active = true;
    import("echarts").then((E) => {
      if (!active || !ref.current) return;
      chart = E.init(ref.current);
      chart.setOption({
        animation: false,
        color: ["#00877e", "#717ffc", "#ffa10d"],
        tooltip: { trigger: "axis", renderMode: "richText", confine: true },
        aria: { enabled: true },
        textStyle: {
          fontFamily: "Inter Variable",
          fontSize: 14,
          color: "#374761",
        },
        ...option,
      });
      if (click) chart.on("click", click);
      observer = new ResizeObserver(() => chart?.resize());
      observer.observe(ref.current);
    });
    return () => {
      active = false;
      observer?.disconnect();
      chart?.dispose();
    };
  }, [JSON.stringify(option)]);
  return (
    <div
      id={id}
      ref={ref}
      style={{ height, width: "100%", minWidth: 0 }}
      role="img"
      aria-label={option.description || "Data chart"}
    />
  );
}
export function saveFile(name: string, data: string) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export async function png(id: string, label: string) {
  const root = document.getElementById(id);
  if (!root) return window.alert("No chart data to export.");
  // ECharts is lazy-loaded. An early click must wait for the first render.
  const deadline = performance.now() + 15000;
  let el = root.querySelector("canvas");
  while ((!el || !el.width || !el.height) && performance.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    if (!root.isConnected) return;
    el = root.querySelector("canvas");
  }
  if (!el || !el.width || !el.height)
    return window.alert("Chart unavailable. Reload the page and try again.");
  let c = document.createElement("canvas");
  c.width = el.width;
  c.height = el.height + 45;
  let ctx = c.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(el, 0, 0);
  ctx.fillStyle = "#073148";
  ctx.font = "16px sans-serif";
  ctx.fillText(label, 14, c.height - 12);
  let a = document.createElement("a");
  a.href = c.toDataURL();
  a.download = id + ".png";
  a.click();
}
export function Trend({ a }: { a: Obj }) {
  const days = Object.keys(a.days);
  return days.length ? (
    <Chart
      id="trend"
      option={{
        description: "Ads aired each day this week and the previous week",
        grid: { left: 55, right: 20, top: 25, bottom: 64 },
        legend: { bottom: 4, left: 0, textStyle: { fontSize: 14 } },
        xAxis: {
          type: "category",
          boundaryGap: false,
          axisLabel: { hideOverlap: true },
          data: days.map((d) =>
            new Date(d).toLocaleString("en-US", {
              month: "short",
              day: "numeric",
              timeZone: "UTC",
            }),
          ),
        },
        yAxis: { type: "value", scale: true },
        series: [
          {
            name: "This week",
            type: "line",
            smooth: true,
            symbol: "none",
            lineStyle: { width: 4 },
            areaStyle: {
              color: {
                type: "linear",
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: "#68cbbf" },
                  { offset: 1, color: "#effaf8" },
                ],
              },
            },
            data: Object.values(a.days),
          },
          {
            name: "Previous week",
            type: "line",
            smooth: true,
            symbol: "none",
            lineStyle: { type: "dotted", width: 4 },
            data: days.map(
              (d) =>
                a.previous.days[
                  new Date(Date.parse(d) - 604800000).toISOString().slice(0, 10)
                ] ?? null,
            ),
          },
        ],
      }}
    />
  ) : (
    <p>No aired ads for this period.</p>
  );
}
export function Composer({
  placeholder,
  submit,
}: {
  placeholder: string;
  submit: (q: string) => void;
}) {
  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        let f = e.currentTarget;
        submit(f.promptText.value);
        f.reset();
      }}
    >
      <input
        aria-label={placeholder}
        name="promptText"
        required
        maxLength={500}
        placeholder={placeholder}
      />
      <button aria-label="Send question" className="primary">
        <ArrowRight />
      </button>
    </form>
  );
}
export function Jump({
  children,
  action,
}: {
  children: React.ReactNode;
  action: () => void;
}) {
  return (
    <button className="jump" onClick={action}>
      {children}
      <ChevronRight />
    </button>
  );
}

export function focusDetail(selector: string) {
  if (!matchMedia("(max-width: 820px)").matches) return;
  requestAnimationFrame(() => {
    const detail = document.querySelector<HTMLElement>(selector);
    detail?.focus({ preventScroll: true });
    detail?.scrollIntoView({ block: "start" });
  });
}
