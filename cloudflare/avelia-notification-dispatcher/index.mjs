const APPROVED_HOST = (hostname) =>
  hostname === "aveliabloom.com" ||
  hostname.endsWith(".aveliabloom.com") ||
  hostname.endsWith(".workers.dev") && hostname.split(".")[0].startsWith("avelia-bloom");

function dispatchEndpoint(rawSiteUrl) {
  if (typeof rawSiteUrl !== "string" || !rawSiteUrl.trim()) {
    throw new Error("AVELIA_SITE_URL is not configured.");
  }

  const site = new URL(rawSiteUrl);
  if (
    site.protocol !== "https:" ||
    site.username ||
    site.password ||
    site.search ||
    site.hash ||
    !APPROVED_HOST(site.hostname.toLowerCase())
  ) {
    throw new Error("AVELIA_SITE_URL must be an HTTPS Avelia domain or Workers preview hostname.");
  }

  return new URL("/api/notifications/dispatch", site);
}

export async function dispatchNotificationQueue(env) {
  const secret = env.CRON_SECRET;
  if (typeof secret !== "string" || secret.length < 32) {
    throw new Error("CRON_SECRET must be configured with at least 32 characters.");
  }

  const endpoint = dispatchEndpoint(env.AVELIA_SITE_URL);
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      Accept: "application/json",
    },
    redirect: "error",
    signal: AbortSignal.timeout(25_000),
  });

  if (!response.ok) {
    throw new Error(`Avelia notification dispatch returned HTTP ${response.status}.`);
  }

  return { status: response.status };
}

export default {
  scheduled(_controller, env, context) {
    const task = dispatchNotificationQueue(env).catch((error) => {
      const message = error instanceof Error ? error.message : "Unknown scheduler error.";
      console.error("Avelia notification dispatch failed:", message);
    });
    context.waitUntil(task);
  },
};
