export function isStoreAdminRole(role: unknown): role is "owner" | "admin";
export function getSafeAdminNextPath(candidate: string | null | undefined): string;
