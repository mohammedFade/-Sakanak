import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(process.cwd());

describe("release file integrity", () => {
  it("contains the PWA manifest and service worker", () => {
    expect(fs.existsSync(path.join(root, "manifest.webmanifest"))).toBe(true);
    expect(fs.existsSync(path.join(root, "service-worker.js"))).toBe(true);
  });

  it("contains both database migrations", () => {
    expect(fs.existsSync(path.join(root, "supabase/migrations/202612160001_initial_schema.sql"))).toBe(true);
    expect(fs.existsSync(path.join(root, "supabase/migrations/202612160002_security_and_booking_fixes.sql"))).toBe(true);
  });

  it("keeps demo seed separate from production configuration", () => {
    const envExample = fs.readFileSync(path.join(root, ".env.example"), "utf8");
    expect(envExample).toContain("VITE_SUPABASE_URL");
    expect(envExample).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  });
});
