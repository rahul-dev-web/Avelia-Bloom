import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "../supabase/server";
import { isStoreAdminRole } from "./admin-role.mjs";

export async function getStoreAdmin() {
  try {
    const supabase = await createClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) return null;

    const { data: membership, error: membershipError } = await supabase
      .from("store_admins")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    if (membershipError || !membership || !isStoreAdminRole(membership.role)) {
      return null;
    }

    return { user, role: membership.role, supabase };
  } catch {
    return null;
  }
}

export async function requireStoreAdmin() {
  const context = await getStoreAdmin();
  if (!context) redirect("/admin/login?access=required");
  return context;
}
