import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { cloud, configured, url, key } from "./app/supabase";

export async function proxy(request: NextRequest) {
  if (!cloud || !configured) return NextResponse.next();

  const pending = new NextResponse();
  const auth = createServerClient(url, key, {
    cookieOptions: { secure: true, sameSite: "lax" },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(changes) {
        for (const { name, value, options } of changes) {
          request.cookies.set(name, value);
          pending.cookies.set(name, value, options);
        }
      },
    },
  });
  try {
    await auth.auth.getClaims();
  } catch {
    // The page gate checks identity and FastAPI independently authenticates each request.
  }
  const response = NextResponse.next({ request });
  for (const cookie of pending.cookies.getAll()) response.cookies.set(cookie);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = { matcher: ["/:page"] };
