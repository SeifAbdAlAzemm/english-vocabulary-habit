import OpenAI from "openai";
import type { ChatCompletionCreateParamsNonStreaming, ChatCompletion } from "openai/resources/chat/completions";
import { ProviderFailure } from "./engine/contracts.ts";
import { diagnostic, httpDiagnostic, validationDiagnostic } from "./engine/diagnostics.ts";
import type { CallStructured, ProviderProvenance, StructuredRequest } from "./engine/contracts.ts";
import { openAIWireSchema } from "./openai-provider.ts";
import { FREE_PILOT } from "./pilot-config.ts";
import { inspectFreeModel } from "./openrouter-catalog.ts";
import { privacyToken, validRoute, type RouteSelection } from "./route-selection.ts";

type Route = { data?: { id?: string; endpoints?: { provider_name?: string; tag?: string; status?: number;
  pricing?: Record<string, unknown>; supported_parameters?: string[] }[] } };
export async function verifyFreeRoute(transport: typeof fetch = fetch, signal?: AbortSignal, selection?: RouteSelection): Promise<void> {
  try {
    if (selection) {
      if (!validRoute(selection)) throw new Error("Invalid selection");
      const fresh = (await inspectFreeModel(selection.model, transport)).find(r => r.providerSlug === selection.providerSlug && r.upstream === selection.upstream);
      if (!fresh || !selection.privacy || privacyToken(fresh) !== privacyToken(selection)) throw new Error("Route or privacy changed");
      return;
    }
    const response = await transport(`https://openrouter.ai/api/v1/models/${FREE_PILOT.model}/endpoints`, { cache: "no-store", signal: signal ?? AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error("Catalog unavailable");
    const route = await response.json() as Route;
    if (route.data?.id !== FREE_PILOT.model || !route.data.endpoints?.some(endpoint =>
      endpoint.provider_name === FREE_PILOT.upstream && endpoint.tag === FREE_PILOT.providerSlug && endpoint.status === 0
      && endpoint.pricing?.prompt === "0" && endpoint.pricing?.completion === "0"
      && Object.entries(endpoint.pricing).every(([key, value]) => key === "discount" || Number(value) === 0)
      && ["structured_outputs", "response_format", "max_tokens", "reasoning"].every(name => endpoint.supported_parameters?.includes(name))))
      throw new Error("Approved zero-price schema endpoint unavailable");
  } catch { console.warn('COACH_PROVIDER_FAILURE {"classification":"configuration_missing","provider_code":"free_route_unavailable"}'); throw new ProviderFailure("configuration_missing"); }
}

export function openRouterRequest(request: StructuredRequest, selection: RouteSelection = FREE_PILOT) {
  if (!validRoute(selection)) throw new ProviderFailure("configuration_missing");
  if (request.max_output_tokens !== FREE_PILOT.max_output_tokens) throw new ProviderFailure("configuration_missing");
  const body = {
    model: selection.model, messages: [{ role: "system" as const, content: request.instructions }, { role: "user" as const, content: request.input_json }],
    max_tokens: FREE_PILOT.max_output_tokens, stream: false as const,
    response_format: { type: "json_schema" as const, json_schema: { name: request.schema_name, strict: true, schema: openAIWireSchema(request.schema) } },
    provider: { only: [selection.providerSlug], allow_fallbacks: false, require_parameters: true,
      ...(selection.privacy && selection.privacy.category !== "retention_unknown" ? { zdr: true } : {}),
      data_collection: "allow", max_price: { prompt: 0, completion: 0, request: 0 } },
  } satisfies ChatCompletionCreateParamsNonStreaming & { provider: unknown };
  if (new TextEncoder().encode(JSON.stringify(body)).byteLength > FREE_PILOT.max_request_bytes) throw new ProviderFailure("configuration_missing");
  return body;
}

type RouterCompletion = ChatCompletion & { provider?: string; usage?: ChatCompletion["usage"] & { cost?: number } };
export function createOpenRouterProvider(apiKey: string, transport?: typeof fetch, selection: RouteSelection = FREE_PILOT, beforeGenerate?: () => Promise<void>): CallStructured {
  if (!selection.privacy && (selection.model !== FREE_PILOT.model || selection.provider !== FREE_PILOT.provider
    || selection.providerSlug !== FREE_PILOT.providerSlug || selection.upstream !== FREE_PILOT.upstream)) throw new ProviderFailure("configuration_missing");
  if (typeof window !== "undefined" || !apiKey?.trim()) { console.warn('COACH_PROVIDER_FAILURE {"classification":"configuration_missing","provider_code":"provider_construction"}'); throw new ProviderFailure("configuration_missing"); }
  const client = new OpenAI({ apiKey, baseURL: "https://openrouter.ai/api/v1", maxRetries: 0,
    timeout: FREE_PILOT.timeout_ms, logLevel: "off", organization: null, project: null, ...(transport ? { fetch: transport } : {}) });
  return async request => {
    let body;
    try { body = openRouterRequest(request, selection); }
    catch { console.warn('COACH_PROVIDER_FAILURE {"classification":"configuration_missing","provider_code":"wire_configuration"}'); throw new ProviderFailure("configuration_missing"); }
    // Public metadata only: no key, learner text or account identifier is sent.
    await verifyFreeRoute(transport, request.signal, selection.privacy ? selection : undefined);
    if (beforeGenerate) await beforeGenerate();
    let provenance: ProviderProvenance = { mode: "live", provider: selection.provider, model: selection.model };
    try {
      const response = await client.chat.completions.create(body, { signal: request.signal, maxRetries: 0, timeout: FREE_PILOT.timeout_ms }) as RouterCompletion;
      provenance = { ...provenance, ...(response.id ? { request_id: response.id } : {}), ...(response.usage ? {
        usage: { input_tokens: response.usage.prompt_tokens, output_tokens: response.usage.completion_tokens } } : {}) };
      // OpenRouter may normalize the response model to the same base ID. Never
      // accept a different model/provider or treat that normalization as fallback.
      if (![selection.model, selection.model.replace(/:free$/, "")].includes(response.model)
        || response.provider !== selection.upstream || response.usage?.cost !== undefined && response.usage.cost !== 0)
        throw new ProviderFailure("invalid_output", provenance, ![selection.model, selection.model.replace(/:free$/, "")].includes(response.model)
          ? diagnostic("semantic_validation", "provider", "model_mismatch", "$.model") : response.provider !== selection.upstream
            ? diagnostic("semantic_validation", "provider", "provider_mismatch", "$.provider") : diagnostic("safety_validation", "provider", "nonzero_cost", "$.usage.cost"));
      if (!Array.isArray(response.choices) || response.choices.length !== 1) throw new ProviderFailure("invalid_output", provenance, diagnostic("schema_validation", "provider", "choice_count", "$.choices"));
      const choice = response.choices[0];
      if (choice.message.refusal || choice.finish_reason === "content_filter") return { status: "refusal", provenance };
      if (choice.finish_reason === "length") return { status: "incomplete", provenance };
      if (choice.finish_reason !== "stop" || typeof choice.message.content !== "string" || choice.message.tool_calls?.length)
        throw new ProviderFailure("invalid_output", provenance, choice.finish_reason !== "stop"
          ? diagnostic("semantic_validation", "provider", "finish_reason", "$.choices[0].finish_reason") : typeof choice.message.content !== "string"
            ? diagnostic("schema_validation", "provider", "message_content", "$.choices[0].message.content") : diagnostic("semantic_validation", "provider", "tool_calls", "$.choices[0].message.tool_calls"));
      const output: unknown = JSON.parse(choice.message.content);
      if (request.operation === "correct" && output && typeof output === "object" && !Array.isArray(output)) {
        const record = output as Record<string, unknown>;
        if (typeof request.schema !== "object" || !Object.keys(request.schema.properties ?? {}).every(key => Object.hasOwn(record, key)))
          throw new ProviderFailure("invalid_output", provenance, diagnostic("schema_validation", "provider", "required", `$.${typeof request.schema === "object" ? Object.keys(request.schema.properties ?? {}).find(key => !Object.hasOwn(record, key)) ?? "output" : "output"}`));
        for (const field of ["pattern", "alternative"]) if (record[field] === null) delete record[field];
      }
      return { status: "completed", output, provenance };
    } catch (error) {
      if (error instanceof ProviderFailure) throw error;
      const code = request.signal.aborted || error instanceof OpenAI.APIConnectionTimeoutError || error instanceof OpenAI.APIUserAbortError ? "timeout"
        : error instanceof OpenAI.RateLimitError ? "rate_limited" : error instanceof SyntaxError ? "invalid_output"
        : error instanceof OpenAI.AuthenticationError || error instanceof OpenAI.PermissionDeniedError || error instanceof OpenAI.BadRequestError || error instanceof OpenAI.NotFoundError ? "configuration_missing"
        : "provider_unavailable";
      if (error instanceof OpenAI.APIError) {
        const message = error.message.toLowerCase();
        const reason = /privacy|data polic/.test(message) ? "privacy_filter" : /schema/.test(message) ? "schema_rejected"
          : /reasoning/.test(message) ? "reasoning_rejected" : /paramet/.test(message) ? "unsupported_parameters"
          : /credit|fund|balance/.test(message) ? "insufficient_credit" : error.status === 429 ? "rate_limited" : `http_${error.status}`;
        console.warn("COACH_PROVIDER_FAILURE " + JSON.stringify({ classification: code, provider_code: reason }));
      }
      // No raw SDK messages, bodies or headers cross the engine boundary.
      throw new ProviderFailure(code, provenance, error instanceof OpenAI.APIError ? httpDiagnostic(error.status, error.headers) : validationDiagnostic(error, "provider"));
    }
  };
}
