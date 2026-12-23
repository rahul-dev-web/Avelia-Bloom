import type { Metadata } from "next";
import { AdminWorkspaceShell } from "../../../components/admin/admin-workspace-shell";

export const metadata: Metadata = {
  title: "Owner workspace",
  robots: { index: false, follow: false },
};

export default function AdminWorkspacePage() {
  return <AdminWorkspaceShell />;
}
