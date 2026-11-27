import "server-only";
import { existsSync } from "node:fs";
import { localFreePilotAllowed, localFreePilotIdentity, type PilotEnvironment } from "./pilot-config.ts";
import { activeRoute } from "../admin/store.ts";
import { createOpenRouterProvider } from "./openrouter-provider.ts";
import { createCoachEngine } from "./engine/index.ts";
import { createFakeProvider } from "./engine/fake.ts";
import { DAY0_MOCK_FIXTURES, DAY7_MOCK_FIXTURES } from "./mock-fixtures.ts";
import { ProviderFailure } from "./engine/contracts.ts";
import type { ClaimConfig } from "./contracts.ts";

function environment(): PilotEnvironment & { provider?: string } {
  return { nodeEnv: process.env.NODE_ENV, enabled: existsSync(".env.pilot.disabled") ? "0" : process.env.COACH_LOCAL_LIVE_ENABLED,
    offline: process.env.COACH_OFFLINE_ONLY, runtimeTest: process.env.VOCABULARY_RUNTIME_TEST,
    url: process.env.NEXT_PUBLIC_SUPABASE_URL, owner: process.env.COACH_PILOT_OWNER,
    pilotId: process.env.COACH_FREE_PILOT_ID, provider: process.env.COACH_PILOT_PROVIDER,
    keyPresent: !!process.env.OPENROUTER_API_KEY, credentialPresent: !!process.env.COACH_LOCAL_SERVICE_ROLE_KEY };
}
export const pilotSelected = (owner: string, marker: string | null) => localFreePilotIdentity(environment(), owner, marker);
export const pilotAllowed = (owner: string, marker: string | null) => localFreePilotAllowed(environment(), owner, marker);

export function configuredCoachEngine(owner: string, purpose: "day0" | "day7") {
  return (config: Pick<ClaimConfig, "timeout_ms" | "max_output_tokens">, provenance: ClaimConfig) => createCoachEngine(provenance.mode === "live" ? async request => {
    // A key alone cannot select live transport. Recheck immediately before I/O,
    // including the emergency sentinel. The paid adapter is never selected here.
    if (!pilotAllowed(owner, process.env.COACH_FREE_PILOT_ID ?? null)) {
      console.warn('COACH_PROVIDER_FAILURE {"classification":"configuration_missing","provider_code":"runtime_gate"}');
      throw new ProviderFailure("configuration_missing");
    }
    const selection = await activeRoute(owner);
    // Configuration saves fence running claims. An expired/stale claim must never
    // silently adopt a newer route or commit it under the old provenance.
    if (provenance.provider !== selection.provider || provenance.model !== selection.model) throw new ProviderFailure("configuration_missing");
    return createOpenRouterProvider(process.env.OPENROUTER_API_KEY!, undefined, selection)(request);
  } : createFakeProvider(purpose === "day0" ? DAY0_MOCK_FIXTURES : DAY7_MOCK_FIXTURES),
  { timeout_ms: config.timeout_ms, max_output_tokens: config.max_output_tokens });
}
