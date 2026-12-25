import { createServerClient } from "@supabase/ssr";
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "../../../lib/supabase/database.types";
import { getSafeAdminNextPath, isStoreAdminRole } from "../../../lib/auth/admin-role.mjs";

const allowedOtpTypes: EmailOtpType[] = ["invite", "email", "magiclink"];

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const next = getSafeAdminNextPath(url.searchParams.get("next"));

  if (!code && (!tokenHash || !type || !allowedOtpTypes.includes(type))) {
    return NextResponse.redirect(new URL("/admin/login?error=invalid-link", request.url));
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) {
    return NextResponse.redirect(new URL("/admin/login?error=configuration", request.url));
  }

  // Keep one redirect response for the whole callback. Supabase SSR writes
  // refreshed session cookies to this exact response before it is returned.
  const response = NextResponse.redirect(new URL("/admin", request.url));
  const redirectTo = (path: string) => {
    response.headers.set("Location", new URL(path, request.url).toString());
    return response;
  };

  const supabase = createServerClient<Database>(supabaseUrl, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value, options }) => {
          request.cookies.set(name, value);
          response.cookies.set(name, value, options);
        });
        Object.entries(headers ?? {}).forEach(([name, value]) => {
          response.headers.set(name, value);
        });
      },
    },
  });

  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: type! });

  if (error) {
    const errorCode = error.code?.toLowerCase() ?? "";
    const detail = error.message.toLowerCase();
    const browserMismatch =
      errorCode === "bad_code_verifier" ||
      errorCode === "flow_state_not_found" ||
      detail.includes("code verifier") ||
      detail.includes("pkce verifier");
    return redirectTo(browserMismatch
      ? "/admin/login?error=browser-mismatch"
      : "/admin/login?error=link-expired");
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    await supabase.auth.signOut();
    return redirectTo("/admin/login?error=sign-in-failed");
  }

  const { data: membership, error: membershipError } = await supabase
    .from("store_admins")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (membershipError || !membership || !isStoreAdminRole(membership.role)) {
    await supabase.auth.signOut();
    return redirectTo("/admin/login?access=not-authorized");
  }

  return redirectTo(next);
}
