// Pure validation; never loads environment files or performs I/O.
import {validRoute,type RouteSelection} from "../../features/coach/route-selection.ts";
import {validDailyLimit} from "../../features/admin/usage.ts";
export type Target = { mode: "local" | "hosted" | "disposable"; id: string; origin: string; marker: string; credential: string };
export function applicationEnableFlag(env:Record<string,string|undefined>,mode:Target["mode"]):boolean{
  // An explicit new disable must override the retained Local enable flag.
  return (env.COACH_LIVE_ENABLED ?? (mode==="local" ? env.COACH_LOCAL_LIVE_ENABLED : undefined))==="1";
}
export function targetBindingMatches(t:Target,value:unknown):boolean{
  if(!value || typeof value!=="object" || Array.isArray(value))return false;
  const s=value as Record<string,unknown>;
  const c=s.configuration as Record<string,unknown>|undefined;
  if(!c || typeof c!=="object" || Array.isArray(c) || typeof c.revision!=="string" || !/^(initial|[0-9a-f-]{36})$/.test(c.revision)
    || !validDailyLimit(c.daily_request_limit) || !(c.updated_at===null || typeof c.updated_at==="string" && Number.isFinite(Date.parse(c.updated_at))))return false;
  if(c.route!==null){
    if(!c.route || typeof c.route!=="object" || Array.isArray(c.route) || !validRoute(c.route as RouteSelection))return false;
    const r=c.route as RouteSelection;
    if(!r.privacy || !["zdr","safety_retention","retention_unknown"].includes(r.privacy.category)
      || ![r.privacy.policy_url,r.privacy.terms_url].every(url=>url===null || typeof url==="string" && /^https:\/\//.test(url)))return false;
  }
  return s.contract_version===3 && s.target_id===t.id && s.environment===t.mode && s.target_origin===t.origin && s.installation_marker===t.marker
    && typeof s.live_approved==="boolean" && typeof s.emergency_disabled==="boolean" && typeof s.mock_enabled==="boolean"
    && (t.mode==="disposable" ? ["free_v1","mock_v1"].includes(String(s.runtime_profile)) : s.runtime_profile==="free_v1" && s.mock_enabled===false);
}
export function targetConfiguration(env: Record<string, string | undefined>): Target {
  const mode=env.COACH_TARGET_MODE, id=env.COACH_TARGET_ID??"", origin=env.NEXT_PUBLIC_SUPABASE_URL??"";
  const marker=env.COACH_INSTALLATION_MARKER??(mode==="disposable"?env.COACH_OFFLINE_FIXTURE_ID:env.COACH_FREE_PILOT_ID)??"";
  const credential=env.COACH_SERVER_SERVICE_ROLE_KEY??(mode!=="hosted"?env.COACH_LOCAL_SERVICE_ROLE_KEY:undefined);
  if(env.NODE_ENV!=="development" || !["local","hosted","disposable"].includes(mode??"")
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
    || origin!==env.COACH_EXPECTED_SUPABASE_URL || !credential?.trim()) throw new Error("Coach target configuration unavailable.");
  if(mode==="local" && (origin!=="http://127.0.0.1:54321" || !/^orfree_[0-9a-f]{32}$/.test(marker) || env.COACH_OFFLINE_ONLY || env.VOCABULARY_RUNTIME_TEST)) throw new Error("Invalid local Coach target.");
  if(mode==="hosted" && (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(origin) || !/^hosted_[0-9a-f]{32}$/.test(marker) || env.COACH_OFFLINE_ONLY || env.VOCABULARY_RUNTIME_TEST)) throw new Error("Invalid Hosted Coach target.");
  if(mode==="disposable" && (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin) || origin.endsWith(":54321")
    || !/^coach_m4_[0-9a-f]{32}$/.test(marker) || marker!==env.COACH_OFFLINE_FIXTURE_ID || env.COACH_OFFLINE_ONLY!=="1")) throw new Error("Invalid disposable Coach target.");
  return {mode:mode as Target["mode"],id,origin,marker,credential};
}
