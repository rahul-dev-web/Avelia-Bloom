import assert from "node:assert/strict";
import test from "node:test";
import worker, { dispatchNotificationQueue } from "./index.mjs";

const secret = "cron-test-secret-with-more-than-32-characters";

test("scheduled trigger calls the Avelia dispatch API with bearer authentication", async () => {
  const originalFetch = globalThis.fetch;
  let requestUrl;
  let requestInit;
  let scheduledTask;

  globalThis.fetch = async (input, init) => {
    requestUrl = new URL(input);
    requestInit = init;
    return new Response(null, { status: 200 });
  };

  try {
    worker.scheduled(
      { cron: "*/5 * * * *" },
      {
        AVELIA_SITE_URL: "https://avelia-bloom.example.workers.dev",
        CRON_SECRET: secret,
      },
      { waitUntil(promise) { scheduledTask = promise; } },
    );

    await scheduledTask;
    assert.equal(requestUrl.toString(), "https://avelia-bloom.example.workers.dev/api/notifications/dispatch");
    assert.equal(requestInit.method, "POST");
    assert.equal(requestInit.headers.Authorization, `Bearer ${secret}`);
    assert.equal(requestInit.redirect, "error");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("dispatcher rejects URLs outside the Avelia production or Workers preview domains", async () => {
  const originalFetch = globalThis.fetch;
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return new Response(null, { status: 200 });
  };

  try {
    await assert.rejects(
      dispatchNotificationQueue({
        AVELIA_SITE_URL: "https://attacker.example",
        CRON_SECRET: secret,
      }),
      /HTTPS Avelia domain or Workers preview hostname/,
    );
    assert.equal(called, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("dispatcher rejects unrelated workers.dev hostnames before sending its secret", async () => {
  const originalFetch = globalThis.fetch;
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return new Response(null, { status: 200 });
  };
  try {
    await assert.rejects(
      dispatchNotificationQueue({
        AVELIA_SITE_URL: "https://other-worker.account.workers.dev",
        CRON_SECRET: secret,
      }),
      /HTTPS Avelia domain or Workers preview hostname/,
    );
    assert.equal(called, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("dispatcher requires a strong CRON_SECRET before making a request", async () => {
  await assert.rejects(
    dispatchNotificationQueue({
      AVELIA_SITE_URL: "https://aveliabloom.com",
      CRON_SECRET: "short",
    }),
    /at least 32 characters/,
  );
});
