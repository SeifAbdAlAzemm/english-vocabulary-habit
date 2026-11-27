export type Privacy = { category: "zdr" | "safety_retention" | "retention_unknown"; policy_url: string | null; terms_url: string | null };
export type RouteSelection = { model: string; provider: string; providerSlug: string; upstream: string; privacy?: Privacy };
export const validFreeModel = (value: unknown): value is string => typeof value === "string" && value.length <= 150
  && /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._:-]*:free$/i.test(value) && !value.includes("..");
export const validProviderTag = (value: unknown): value is string => typeof value === "string" && value.length <= 85
  && /^[a-z0-9][a-z0-9._/-]*$/i.test(value) && !value.includes("..");
export function validRoute(value: RouteSelection): boolean {
  return validFreeModel(value.model) && validProviderTag(value.providerSlug) && value.provider === `openrouter/${value.providerSlug}`
    && typeof value.upstream === "string" && value.upstream.trim().length > 0 && value.upstream.length <= 100;
}
export function privacyToken(route: RouteSelection): string {
  return JSON.stringify([route.model, route.providerSlug, route.privacy?.category ?? "retention_unknown", route.privacy?.policy_url ?? null, route.privacy?.terms_url ?? null]);
}
