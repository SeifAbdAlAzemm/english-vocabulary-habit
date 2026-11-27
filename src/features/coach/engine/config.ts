import type { Operation } from "./contracts.ts";

export const VERSIONS = Object.freeze({ engine: "coach.engine.v1", rubric: "production.rubric.v1", schema: "coach.schema.v1" });
export const PROMPT_VERSIONS: Readonly<Record<Operation, string>> = Object.freeze({ evaluate: "coach.evaluate.v1", correct: "coach.correct.v1" });
export type EngineConfig = { timeout_ms: number; max_output_tokens: number; max_response_characters: number };
// Finite offline defaults only. These are NOT approved live/provider/hosting limits.
export const OFFLINE_CONFIG: Readonly<EngineConfig> = Object.freeze({ timeout_ms: 2000, max_output_tokens: 800, max_response_characters: 24_000 });
export function validConfig(value: EngineConfig): boolean {
  return Object.keys(value).every(key => ["timeout_ms", "max_output_tokens", "max_response_characters"].includes(key))
    && Number.isInteger(value.timeout_ms) && value.timeout_ms >= 1 && value.timeout_ms <= 30_000
    && Number.isInteger(value.max_output_tokens) && value.max_output_tokens >= 1 && value.max_output_tokens <= 4096
    && Number.isInteger(value.max_response_characters) && value.max_response_characters >= 1 && value.max_response_characters <= 100_000;
}
