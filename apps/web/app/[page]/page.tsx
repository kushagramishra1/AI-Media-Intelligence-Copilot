import { connection } from "next/server";
import Workspace from "../workspace";

async function readStatus() {
  // Bindings are available only inside a running service function.
  await connection();
  const base = process.env.APP_URL;
  if (!base) return null;
  try {
    const response = await fetch(new URL("api/ready", base), {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    // FastAPI also returns readiness flags while integrations are pending.
    if (response.status !== 200 && response.status !== 503) return null;
    const flags = await response.json();
    if (flags?.backend !== true) return null;
    return {
      backend: true,
      database: flags.database === true,
      auth: flags.auth === true,
      storage: flags.storage === true,
      ai: flags.ai === true,
    };
  } catch {
    // The browser can still check the public same-origin endpoint.
    return null;
  }
}

export default async function Page({
  params,
}: {
  params: Promise<{ page: string }>;
}) {
  const { page } = await params;
  return <Workspace initial={page} readiness={await readStatus()} />;
}
