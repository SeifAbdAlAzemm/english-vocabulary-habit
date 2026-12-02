import "server-only";
import { requireLearner } from "@/lib/supabase/server";
import { disposableMockAllowed } from "../coach/offline-config.ts";
import { coachTarget } from "../../lib/supabase/coach-target.ts";

export function administratorAllowed(user: string): boolean {
  try { coachTarget(); } catch { return false; }
  if (!/^[0-9a-f-]{36}$/.test(user) || user !== process.env.COACH_PILOT_OWNER || process.env.NODE_ENV === "production") return false;
  if (["local","hosted"].includes(process.env.COACH_TARGET_MODE??"")) return true;
  return !!process.env.COACH_ADMIN_TEST_CONTAINER && disposableMockAllowed({ nodeEnv: process.env.NODE_ENV, enabled: process.env.COACH_OFFLINE_ONLY,
    fixtureId: process.env.COACH_OFFLINE_FIXTURE_ID, credentialPresent: !!process.env.COACH_LOCAL_SERVICE_ROLE_KEY, url: process.env.NEXT_PUBLIC_SUPABASE_URL }, process.env.COACH_OFFLINE_FIXTURE_ID ?? null);
}
export async function requireAdministrator() {
  const auth = await requireLearner();
  if (!administratorAllowed(auth.user.id)) throw new Error("Administrator access required.");
  return auth;
}
