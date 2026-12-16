import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

export const isConfigured = Boolean(
  SUPABASE_URL &&
  SUPABASE_ANON_KEY &&
  /^https?:\/\//i.test(SUPABASE_URL) &&
  !SUPABASE_URL.includes("127.0.0.1:5173") &&
  SUPABASE_ANON_KEY !== "your-publishable-anon-key"
);
export const supabase = isConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;
