import "server-only";
import { applicationEnabled, coachTarget } from "../../lib/supabase/coach-target.ts";
import { activeRoute } from "../admin/store.ts";
import { createOpenRouterProvider } from "./openrouter-provider.ts";
import { createCoachEngine } from "./engine/index.ts";
import { createFakeProvider } from "./engine/fake.ts";
import { DAY0_MOCK_FIXTURES, DAY7_MOCK_FIXTURES } from "./mock-fixtures.ts";
import { ProviderFailure } from "./engine/contracts.ts";
import type { ClaimConfig } from "./contracts.ts";

export function pilotSelected(owner:string,marker:string|null){
 try{const t=coachTarget();return t.mode!=="disposable" && owner===process.env.COACH_PILOT_OWNER && marker===t.marker;}catch{return false;}
}
export function pilotAllowed(owner:string,marker:string|null){return pilotSelected(owner,marker)&&applicationEnabled()&&!!process.env.OPENROUTER_API_KEY;}

export function configuredCoachEngine(owner: string, purpose: "day0" | "day7") {
  return (config: Pick<ClaimConfig, "timeout_ms" | "max_output_tokens">, provenance: ClaimConfig, beforeDispatch: () => Promise<void>) => createCoachEngine(provenance.mode === "live" ? async request => {
    // A key alone cannot select live transport. Recheck immediately before I/O,
    // including the emergency sentinel. The paid adapter is never selected here.
    if (!pilotAllowed(owner, coachTarget().marker)) {
      console.warn('COACH_PROVIDER_FAILURE {"classification":"configuration_missing","provider_code":"runtime_gate"}');
      throw new ProviderFailure("configuration_missing");
    }
    const selection = await activeRoute(owner);
    // Configuration saves fence running claims. An expired/stale claim must never
    // silently adopt a newer route or commit it under the old provenance.
    if (provenance.provider !== selection.provider || provenance.model !== selection.model) throw new ProviderFailure("configuration_missing");
    return createOpenRouterProvider(process.env.OPENROUTER_API_KEY!, undefined, selection, async () => {
      if (!pilotAllowed(owner,coachTarget().marker)) throw new ProviderFailure("configuration_missing");
      await beforeDispatch();
      if (!pilotAllowed(owner,coachTarget().marker)) throw new ProviderFailure("configuration_missing");
    })(request);
  } : async request => { await beforeDispatch(); return createFakeProvider(purpose === "day0" ? DAY0_MOCK_FIXTURES : DAY7_MOCK_FIXTURES)(request); },
  { timeout_ms: config.timeout_ms, max_output_tokens: config.max_output_tokens });
}
