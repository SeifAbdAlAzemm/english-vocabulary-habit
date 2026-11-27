import { validFreeModel, validProviderTag, type Privacy, type RouteSelection } from "./route-selection.ts";

type Model = { id: string; name?: string; pricing?: Record<string, unknown>; supported_parameters?: string[] };
type Endpoint = { model_id?: string; provider_name?: string; tag?: string; status?: number; pricing?: Record<string, unknown>;
  supported_parameters?: string[]; max_completion_tokens?: number | null; context_length?: number; safety_retention?: boolean };
type Provider = { name?: string; slug?: string; privacy_policy_url?: string; terms_of_service_url?: string };
export type CatalogModel = { id: string; name: string };
export type EligibleRoute = RouteSelection & { structured_outputs: true; reasoning: "provider_default" };
const safeURL = (value?: string) => { try { const u = new URL(value!); return u.protocol === "https:" && !u.username && !u.password ? u.href : null; } catch { return null; } };
export function zeroPricing(pricing?: Record<string, unknown>): boolean {
  return !!pricing && pricing.prompt !== undefined && pricing.completion !== undefined
    && Object.entries(pricing).every(([key, value]) => key === "discount" || (typeof value === "string" && value.trim() !== "" || typeof value === "number") && Number(value) === 0);
}
async function json<T>(path: string, transport: typeof fetch): Promise<T> {
  const response = await transport(`https://openrouter.ai/api/v1/${path}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("OpenRouter metadata is unavailable. Current configuration is unchanged.");
  return await response.json() as T;
}
export async function listFreeModels(transport: typeof fetch = fetch): Promise<CatalogModel[]> {
  const result = await json<{ data?: Model[] }>("models", transport);
  if (!Array.isArray(result.data)) throw new Error("Invalid model catalog.");
  return result.data.filter(m => validFreeModel(m.id) && zeroPricing(m.pricing)
    && ["structured_outputs", "response_format"].every(p => m.supported_parameters?.includes(p)))
    .map(m => ({ id: m.id, name: m.name ?? m.id })).sort((a, b) => a.name.localeCompare(b.name));
}
export async function inspectFreeModel(model: string, transport: typeof fetch = fetch): Promise<EligibleRoute[]> {
  if (!validFreeModel(model)) throw new Error("Use an explicit model ID ending in :free. Paid models and generic routers are unavailable.");
  const [routes, providers, zdr] = await Promise.all([
    json<{ data?: { id?: string; endpoints?: Endpoint[] } }>(`models/${model}/endpoints`, transport),
    json<{ data?: Provider[] }>("providers", transport),
    json<{ data?: Endpoint[] }>("endpoints/zdr", transport),
  ]);
  if (routes.data?.id !== model || !Array.isArray(routes.data.endpoints) || !Array.isArray(providers.data) || !Array.isArray(zdr.data)) throw new Error("Invalid route metadata.");
  const eligible = routes.data.endpoints.filter(e => e.status === 0 && validProviderTag(e.tag) && e.provider_name
    && zeroPricing(e.pricing) && ["structured_outputs", "response_format", "max_tokens"].every(p => e.supported_parameters?.includes(p))
    && (e.max_completion_tokens == null || e.max_completion_tokens >= 4096) && (e.context_length ?? 0) >= 20_480);
  if (!eligible.length) throw new Error("No available zero-price provider supports the required JSON Schema and output limits. Current configuration is unchanged.");
  return eligible.map(e => {
    const p = providers.data!.find(p => p.name === e.provider_name && (e.tag === p.slug || e.tag?.startsWith(`${p.slug}/`)));
    const z = zdr.data!.find(z => z.model_id === model && z.tag === e.tag);
    const privacy: Privacy = { category: z ? z.safety_retention ? "safety_retention" : "zdr" : "retention_unknown",
      policy_url: safeURL(p?.privacy_policy_url), terms_url: safeURL(p?.terms_of_service_url) };
    return { model, provider: `openrouter/${e.tag}`, providerSlug: e.tag!, upstream: e.provider_name!, privacy,
      structured_outputs: true, reasoning: "provider_default" };
  });
}
