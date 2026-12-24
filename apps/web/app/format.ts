export const fmt = (x: any) =>
  x == null
    ? "—"
    : typeof x === "number"
      ? x.toLocaleString("en-US")
      : String(x);
export const dateTime = (x: number) =>
  new Date(x * 1000).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });
export function period(end: string) {
  let d = new Date(end + "T12:00:00"),
    a = new Date(+d - 518400000);
  return (
    a.getDate() +
    (a.getMonth() !== d.getMonth()
      ? " " + a.toLocaleString("en-GB", { month: "short" })
      : "") +
    " – " +
    d.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    })
  );
}
