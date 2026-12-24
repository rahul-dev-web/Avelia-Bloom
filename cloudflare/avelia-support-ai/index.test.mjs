import assert from "node:assert/strict";
import test from "node:test";
import worker from "./index.mjs";

const secret = "support-worker-test-secret-with-more-than-32-characters";

test("health endpoint rejects requests without the shared secret", async () => {
  const response = await worker.fetch(
    new Request("https://support.example.workers.dev/health"),
    {},
  );
  assert.equal(response.status, 401);
});

test("health endpoint returns service metadata only to an authenticated caller", async () => {
  const response = await worker.fetch(
    new Request("https://support.example.workers.dev/health", {
      headers: { Authorization: `Bearer ${secret}` },
    }),
    { SUPPORT_SHARED_SECRET: secret },
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    service: "avelia-support-ai",
    model: "@cf/ibm-granite/granite-4.0-h-micro",
  });
});

test("answer endpoint rejects an unauthenticated caller before reading AI bindings", async () => {
  const response = await worker.fetch(
    new Request("https://support.example.workers.dev/v1/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Hello" }),
    }),
    {},
  );
  assert.equal(response.status, 401);
});

test("unknown paths do not expose the Worker", async () => {
  const response = await worker.fetch(
    new Request("https://support.example.workers.dev/debug"),
    {},
  );
  assert.equal(response.status, 404);
});
