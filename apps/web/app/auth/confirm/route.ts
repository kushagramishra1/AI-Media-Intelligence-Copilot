import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { configured, url, key } from "../../supabase";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const type = params.get("type"),
    token_hash = params.get("token_hash");
  const failed = NextResponse.redirect(
    new URL("/dashboard?invalid=1", request.url),
  );
  const code = params.get("code");
  if (
    !configured ||
    (!token_hash && !code) ||
    (type !== "email" && type !== "recovery")
  )
    return failed;
  const response = NextResponse.redirect(
    new URL(
      type === "recovery" ? "/dashboard?recover=1" : "/dashboard",
      request.url,
    ),
  );
  response.headers.set("Cache-Control", "private, no-store");
  const auth = createServerClient(url, key, {
    cookieOptions: { secure: true, sameSite: "lax" },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(changes) {
        for (const { name, value, options } of changes)
          response.cookies.set(name, value, options);
      },
    },
  });
  const { error } = token_hash
    ? await auth.auth.verifyOtp({ type, token_hash })
    : await auth.auth.exchangeCodeForSession(code!);
  return error ? failed : response;
}
