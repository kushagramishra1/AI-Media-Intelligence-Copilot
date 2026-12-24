import { createBrowserClient } from "@supabase/ssr";
export const cloud = process.env.NEXT_PUBLIC_CLOUD === "true";
export const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
export const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";
export const configured = /^https:\/\/[a-z0-9.-]+\/?$/i.test(url) && !!key;
export function client() {
  return createBrowserClient(url, key, {
    cookieOptions: { secure: true, sameSite: "lax" },
  });
}
export async function authorization(): Promise<Record<string, string>> {
  if (!cloud || !configured) return {};
  const { data } = await client().auth.getSession();
  return data.session
    ? { Authorization: "Bearer " + data.session.access_token }
    : {};
}
