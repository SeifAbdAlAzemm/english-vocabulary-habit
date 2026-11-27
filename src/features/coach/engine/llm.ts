import { ProviderFailure } from "./contracts.ts";
import type { CallStructured } from "./contracts.ts";

// Deliberately no SDK, fetch, environment lookup or billable retry. A future
// approved adapter can replace this one function without importing application state.
export const callStructured: CallStructured = async () => { throw new ProviderFailure("configuration_missing"); };
