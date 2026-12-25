import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "../../../lib/supabase/server";

const allowedOtpTypes: EmailOtpType[] = ["invite", "email", "magiclink"];

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const requestedNext = url.searchParams.get("next") ?? "/admin";
  const next = requestedNext.startsWith("/admin") ? requestedNext : "/admin";

  if (!tokenHash || !type || !allowedOtpTypes.includes(type)) {
    return NextResponse.redirect(new URL("/admin/login?error=invalid-link", request.url));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error) {
    return NextResponse.redirect(new URL("/admin/login?error=link-expired", request.url));
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/admin/login?error=sign-in-failed", request.url));
  }

  const { data: membership, error: membershipError } = await supabase
    .from("store_admins")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (membershipError || !membership || !["owner", "admin"].includes(membership.role)) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/admin/login?access=not-authorized", request.url));
  }

  return NextResponse.redirect(new URL(next, request.url));
}
