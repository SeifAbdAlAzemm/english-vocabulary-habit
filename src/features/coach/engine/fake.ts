import { PROVIDER_FAILURES, ProviderFailure } from "./contracts.ts";
import type { CallStructured, Operation, ProviderFailureCode, ProviderProvenance } from "./contracts.ts";

export type FakeFixture = { operation: Operation; input: unknown; output?: unknown; failure?: ProviderFailureCode };
export const FAKE_PROVENANCE: Readonly<ProviderProvenance> = Object.freeze({ mode: "mock", provider: "deterministic_fake", model: "fixture_lookup.v1" });
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(",")}}`;
  return JSON.stringify(value);
}
export function createFakeProvider(fixtures: readonly FakeFixture[]): CallStructured {
  const snapshots = JSON.parse(JSON.stringify(fixtures)) as FakeFixture[];
  const keyed = new Map<string, FakeFixture>();
  for (const fixture of snapshots) {
    const key = `${fixture.operation}:${canonical(fixture.input)}`;
    if (keyed.has(key) || (fixture.failure !== undefined) === Object.hasOwn(fixture, "output")
      || (fixture.failure !== undefined && !PROVIDER_FAILURES.includes(fixture.failure))) throw new Error("Fake fixtures must be unambiguous and contain output or a classified failure.");
    keyed.set(key, fixture);
  }
  return async request => {
    if (request.signal.aborted) throw new ProviderFailure("timeout", { ...FAKE_PROVENANCE });
    const fixture = keyed.get(`${request.operation}:${canonical(JSON.parse(request.input_json))}`);
    if (!fixture) throw new ProviderFailure("configuration_missing", { ...FAKE_PROVENANCE });
    if (fixture.failure === "refusal" || fixture.failure === "incomplete") return { status: fixture.failure, provenance: { ...FAKE_PROVENANCE } };
    if (fixture.failure) throw new ProviderFailure(fixture.failure, { ...FAKE_PROVENANCE });
    return { status: "completed", output: JSON.parse(JSON.stringify(fixture.output)), provenance: { ...FAKE_PROVENANCE } };
  };
}
