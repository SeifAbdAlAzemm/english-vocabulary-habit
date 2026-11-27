// The owner's one-off local approval. Never inferred from the presence of a key.
export const PILOT = Object.freeze({
  model: "gpt-5.4-mini-2026-03-17", provider: "openai", wireVersion: "openai.responses.coach.v1",
  timeout_ms: 25_000, lease_ms: 60_000, max_output_tokens: 1200, max_request_bytes: 16 * 1024,
  max_calls: 5, max_stage_attempts: 2, daily_spend: 2, reserve_cost: 0.40,
  input_usd_per_million: 0.75, output_usd_per_million: 4.50,
});

// Separate approval and ledger scope. Never renews or reuses the paid allowance.
export const FREE_PILOT = Object.freeze({
  model: "baidu/ernie-5.5-flash-preview:free", provider: "openrouter/baidu", upstream: "Baidu", providerSlug: "baidu",
  timeout_ms: 30_000, lease_ms: 60_000, max_output_tokens: 4096, max_request_bytes: 16 * 1024,
  max_calls: 10, max_stage_attempts: 10, daily_spend: 0, reserve_cost: 0,
});

export type PilotEnvironment = {
  nodeEnv?: string; enabled?: string; offline?: string; runtimeTest?: string; url?: string;
  owner?: string; pilotId?: string; activationDate?: string; keyPresent: boolean; credentialPresent: boolean;
};
export function localPilotIdentity(env: PilotEnvironment, owner: string, marker: string | null): boolean {
  return env.nodeEnv === "development" && !env.offline && !env.runtimeTest
    && env.url === "http://127.0.0.1:54321"
    && /^[0-9a-f-]{36}$/.test(owner) && env.owner === owner
    && /^pilot_[0-9a-f]{32}$/.test(env.pilotId ?? "") && env.pilotId === marker;
}
export function localPilotAllowed(env: PilotEnvironment, owner: string, marker: string | null, utcDate = new Date().toISOString().slice(0, 10)): boolean {
  return localPilotIdentity(env, owner, marker) && env.enabled === "1" && env.keyPresent && env.credentialPresent
    && /^\d{4}-\d{2}-\d{2}$/.test(env.activationDate ?? "") && env.activationDate === utcDate;
}

export function localFreePilotIdentity(env: PilotEnvironment & { provider?: string }, owner: string, marker: string | null): boolean {
  return env.nodeEnv === "development" && !env.offline && !env.runtimeTest && env.url === "http://127.0.0.1:54321"
    // The legacy value selects only the gateway. Models/providers come from
    // the persisted claim configuration, never from this environment switch.
    && ["openrouter", FREE_PILOT.provider].includes(env.provider ?? "") && /^[0-9a-f-]{36}$/.test(owner) && env.owner === owner
    && /^orfree_[0-9a-f]{32}$/.test(env.pilotId ?? "") && env.pilotId === marker;
}
export function localFreePilotAllowed(env: PilotEnvironment & { provider?: string }, owner: string, marker: string | null): boolean {
  return localFreePilotIdentity(env, owner, marker) && env.enabled === "1" && env.keyPresent && env.credentialPresent;
}
