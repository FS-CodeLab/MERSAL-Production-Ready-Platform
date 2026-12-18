import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("employee sessions load only active permission grants", async () => {
  const source = await read("../src/lib/auth.ts");
  assert.match(source, /employee_permission_grants/);
  assert.match(source, /\.eq\("active", true\)/);
  assert.match(source, /employeePermissions/);
});

test("employee dashboard has a permission-scoped data branch", async () => {
  const source = await read("../supabase/functions/mersal-api/index.ts");
  assert.match(source, /if \(primaryRole === "employee"\)/);
  assert.match(source, /wantsFinance/);
  assert.match(source, /wantsApplications/);
  assert.match(source, /wantsUsers/);
  assert.match(source, /employee_permissions:\[\.\.\.employeePermissions\]/);
});

test("admin actions map to explicit employee grants", async () => {
  const source = await read("../supabase/functions/mersal-api/index.ts");
  for (const key of [
    '"admin.assign_captain":"orders.assign"',
    '"admin.review_topup":"finance.approve"',
    '"admin.review_withdrawal":"finance.approve"',
    '"admin.reverse_citizen_wallet":"finance.reverse"',
    '"admin.save_payment_provider":"payments.manage"',
    '"admin.update_operational_settings":"settings.manage"'
  ]) assert.ok(source.includes(key), `Missing permission mapping: ${key}`);
});

test("employee navigation is limited to granted modules", async () => {
  const source = await read("../src/components/portal-shell.tsx");
  assert.match(source, /const employeeNav = \[/);
  assert.match(source, /const navGroups = kind === "customer"/);
  assert.match(source, /items:employeeNav/);
  assert.match(source, /grants\.has\("finance.read"\)/);
});

test("customer, captain, business and admin portal layouts remain role-guarded", async () => {
  const [customer, captain, business, admin] = await Promise.all([
    read("../src/app/(portals)/customer/layout.tsx"),
    read("../src/app/(portals)/portal/captain/layout.tsx"),
    read("../src/app/(portals)/portal/business/layout.tsx"),
    read("../src/app/(portals)/admin/layout.tsx")
  ]);
  assert.match(customer, /requireRoles\(\["citizen"\]\)/);
  assert.match(captain, /requireRoles\(\["captain"\]\)/);
  assert.match(business, /requireRoles\(\["business"\]\)/);
  assert.match(admin, /requireRoles\(\["admin","employee"\]\)/);
});

test("database migrations remain additive (no DROP statements)", async () => {
  const { readdir } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const dir = new URL("../supabase/migrations/", import.meta.url);
  const files = (await readdir(dir)).filter((name) => name.endsWith(".sql"));
  assert.ok(files.length >= 30, "Expected existing migration history to remain present");
  for (const file of files) {
    const sql = await readFile(join(dir.pathname, file), "utf8");
    assert.doesNotMatch(sql, /\bDROP\s+(TABLE|SCHEMA|COLUMN|DATABASE)\b/i, `Destructive migration detected: ${file}`);
  }
});
