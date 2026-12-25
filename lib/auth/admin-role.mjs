export function isStoreAdminRole(role) {
  return role === "owner" || role === "admin";
}

/**
 * Only allow same-origin destinations inside the protected /admin route tree.
 * URL parsing normalizes dot segments before the path check, preventing
 * values such as /admin/../checkout from escaping the intended destination.
 */
export function getSafeAdminNextPath(candidate) {
  if (typeof candidate !== "string" || !candidate.startsWith("/admin")) {
    return "/admin";
  }

  try {
    const destination = new URL(candidate, "https://avelia-admin.invalid");
    const isAdminPath =
      destination.pathname === "/admin" ||
      destination.pathname.startsWith("/admin/");

    if (destination.origin !== "https://avelia-admin.invalid" || !isAdminPath) {
      return "/admin";
    }

    return destination.pathname + destination.search + destination.hash;
  } catch {
    return "/admin";
  }
}
