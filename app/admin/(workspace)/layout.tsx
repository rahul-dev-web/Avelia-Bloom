import type { ReactNode } from "react";
import { requireStoreAdmin } from "../../../lib/auth/admin";

export default async function ProtectedAdminLayout({ children }: { children: ReactNode }) {
  await requireStoreAdmin();
  return children;
}
