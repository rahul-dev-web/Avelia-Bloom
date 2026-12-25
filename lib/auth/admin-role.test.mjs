import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

import {
  getSafeAdminNextPath,
  isStoreAdminRole,
} from "./admin-role.mjs";

const authDirectory = dirname(fileURLToPath(import.meta.url));
const root = resolve(authDirectory, "../..");

function readProjectFile(path) {
  return readFileSync(resolve(root, path), "utf8");
}

test("only explicit owner and admin database roles are privileged", () => {
  assert.equal(isStoreAdminRole("owner"), true);
  assert.equal(isStoreAdminRole("admin"), true);

  for (const role of [null, undefined, "", "customer", "support", "Owner", "OWNER", 1]) {
    assert.equal(isStoreAdminRole(role), false, String(role));
  }
});

test("post-auth destinations remain inside the protected admin route tree", () => {
  assert.equal(getSafeAdminNextPath(null), "/admin");
  assert.equal(getSafeAdminNextPath("/"), "/admin");
  assert.equal(getSafeAdminNextPath("/administrator"), "/admin");
  assert.equal(getSafeAdminNextPath("https://evil.example/path"), "/admin");
  assert.equal(getSafeAdminNextPath("//evil.example/path"), "/admin");
  assert.equal(getSafeAdminNextPath("/admin/../checkout"), "/admin");
  assert.equal(getSafeAdminNextPath("/admin/%2e%2e/checkout"), "/admin");
  assert.equal(getSafeAdminNextPath("/admin/products?view=drafts#list"), "/admin/products?view=drafts#list");
  assert.equal(getSafeAdminNextPath("/admin"), "/admin");
});

test("admin page tree is protected by the server-side role gate", () => {
  const layout = readProjectFile("app/admin/(workspace)/layout.tsx");
  assert.match(layout, /await requireStoreAdmin\(\)/);
});

test("every exported administrative Server Action re-checks database-backed authorization", () => {
  const paths = [
    "app/admin/(workspace)/actions.ts",
    "app/admin/(workspace)/customisations/actions.ts",
    "lib/notifications/actions.ts",
    "lib/shipping/actions.ts",
  ];

  let checkedActions = 0;

  for (const path of paths) {
    const source = readProjectFile(path);
    const exports = [...source.matchAll(/export async function ([A-Za-z0-9_]+)\s*\([^)]*\)\s*\{/g)];
    assert.ok(exports.length > 0, `Expected Server Actions in ${path}`);

    exports.forEach((entry, index) => {
      const nextIndex = exports[index + 1]?.index ?? source.length;
      const functionBlock = source.slice(entry.index, nextIndex);
      assert.match(
        functionBlock,
        /await requireStoreAdmin\(/,
        `${path}:${entry[1]} must verify the signed-in user and database role`,
      );
      checkedActions += 1;
    });
  }

  assert.equal(checkedActions, 29);
});

test("authorization uses a verified Supabase user and the store_admins database mapping", () => {
  const guard = readProjectFile("lib/auth/admin.ts");
  assert.match(guard, /supabase\.auth\.getUser\(\)/);
  assert.match(guard, /from\("store_admins"\)/);
  assert.match(guard, /membershipError \|\| !membership \|\| !isStoreAdminRole\(membership\.role\)/);
  assert.doesNotMatch(guard, /auth\.getSession\(/);
});

test("magic-link login cannot create new accounts and callback rejects non-admins", () => {
  const login = readProjectFile("components/admin/admin-login-form.tsx");
  const callback = readProjectFile("app/auth/callback/route.ts");

  assert.match(login, /shouldCreateUser:\s*false/);
  assert.match(login, /emailRedirectTo:\s*origin\s*\+\s*"\/auth\/callback/);
  assert.match(callback, /supabase\.auth\.getUser\(\)/);
  assert.match(callback, /from\("store_admins"\)/);
  assert.match(callback, /isStoreAdminRole\(membership\.role\)/);
  assert.match(callback, /await supabase\.auth\.signOut\(\)/);
});

test("service-key client is explicitly server-only and never uses a public env name", () => {
  const service = readProjectFile("lib/supabase/service.ts");
  assert.match(service, /^import ["']server-only["'];/);
  assert.match(service, /process\.env\.SUPABASE_SECRET_KEY/);
  assert.doesNotMatch(service, /NEXT_PUBLIC_SUPABASE_SECRET_KEY/);
});
