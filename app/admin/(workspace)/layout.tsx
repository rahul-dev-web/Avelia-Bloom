import type { ReactNode } from "react";
import { redirect } from "next/navigation";

export default function ProtectedAdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  // Fail closed until Supabase SSR authentication and a database-backed admin
  // role check are implemented. Never expose the workspace based on UI state,
  // an environment variable alone, or a client-side redirect.
  void children;
  redirect("/admin/login?setup=pending");
}
