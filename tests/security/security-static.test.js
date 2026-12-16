import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(process.cwd());
const migration = fs.readFileSync(path.join(root, "supabase/migrations/202612160001_initial_schema.sql"), "utf8");
const fixMigration = fs.readFileSync(path.join(root, "supabase/migrations/202612160002_security_and_booking_fixes.sql"), "utf8");

describe("database security and booking invariants", () => {
  it("uses row level security on protected tables", () => {
    expect(migration).toContain("alter table public.bookings enable row level security");
    expect(migration).toContain("alter table public.commissions enable row level security");
  });

  it("uses a database exclusion constraint for accepted overlap", () => {
    expect(migration).toContain("bookings_no_accepted_overlap");
  });

  it("hardens profile privilege changes", () => {
    expect(fixMigration).toContain("لا يمكن تعطيل الحساب من واجهة المستخدم");
  });

  it("does not expose a service-role key in client configuration", () => {
    const env = fs.existsSync(path.join(root, ".env.local"))
      ? fs.readFileSync(path.join(root, ".env.local"), "utf8")
      : "";
    expect(env).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY|service_role/i);
  });
});
