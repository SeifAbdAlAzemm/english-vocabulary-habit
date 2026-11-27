import OpenAI from "openai";
import type { ResponseCreateParamsNonStreaming } from "openai/resources/responses/responses";
import { ProviderFailure } from "./engine/contracts.ts";
import type { CallStructured, JsonSchema, ProviderProvenance, StructuredRequest } from "./engine/contracts.ts";
import { PILOT } from "./pilot-config.ts";

// Adapt only the wire representation. Domain schemas and semantic validation
// remain authoritative. Strict output requires nullable, required optionals.
export function openAIWireSchema(schema: JsonSchema): Record<string, unknown> {
  if (typeof schema === "boolean") throw new ProviderFailure("configuration_missing");
  const wire: Record<string, unknown> = { ...schema };
  delete wire.uniqueItems; // Enforced by the unchanged domain validator.
  if (schema.properties) {
    wire.properties = Object.fromEntries(Object.entries(schema.properties).map(([name, child]) => [name,
      schema.required?.includes(name) ? openAIWireSchema(child) : { anyOf: [openAIWireSchema(child), { type: "null" }] }]));
    wire.required = Object.keys(schema.properties);
    wire.additionalProperties = false;
  }
  if (schema.items) wire.items = openAIWireSchema(schema.items);
  if (schema.anyOf) wire.anyOf = schema.anyOf.map(openAIWireSchema);
  return wire;
}

export function openAIRequest(request: StructuredRequest): ResponseCreateParamsNonStreaming {
  if (request.max_output_tokens !== PILOT.max_output_tokens) throw new ProviderFailure("configuration_missing");
  const body: ResponseCreateParamsNonStreaming = {
    model: PILOT.model, instructions: request.instructions, input: request.input_json,
    reasoning: { effort: "none" }, max_output_tokens: PILOT.max_output_tokens,
    store: false, stream: false, background: false, service_tier: "default",
    text: { format: { type: "json_schema", name: request.schema_name, strict: true, schema: openAIWireSchema(request.schema) } },
  };
  if (new TextEncoder().encode(JSON.stringify(body)).byteLength > PILOT.max_request_bytes) throw new ProviderFailure("configuration_missing");
  return body;
}

// Credentials are supplied by a server-only caller. A custom fetch is solely a
// transport test seam; ordinary tests supply one and never contact OpenAI.
export function createOpenAIProvider(apiKey: string, transport?: typeof fetch): CallStructured {
  if (typeof window !== "undefined" || !apiKey?.trim()) throw new ProviderFailure("configuration_missing");
  const client = new OpenAI({ apiKey, baseURL: "https://api.openai.com/v1", maxRetries: 0,
    timeout: PILOT.timeout_ms, logLevel: "off", ...(transport ? { fetch: transport } : {}) });
  return async request => {
    const body = openAIRequest(request); // Reject oversized requests before any transport attempt.
    let provenance: ProviderProvenance = { mode: "live", provider: PILOT.provider, model: PILOT.model };
    try {
      const response = await client.responses.create(body, { signal: request.signal, maxRetries: 0, timeout: PILOT.timeout_ms });
      provenance = { ...provenance, ...(response._request_id ? { request_id: response._request_id } : {}),
        ...(response.usage ? { usage: { input_tokens: response.usage.input_tokens, output_tokens: response.usage.output_tokens } } : {}) };
      if (response.model !== PILOT.model || !Array.isArray(response.output)) throw new ProviderFailure("invalid_output", provenance);
      if (response.output.some(item => item.type === "message" && item.content.some(content => content.type === "refusal")))
        return { status: "refusal", provenance };
      if (response.status !== "completed") return { status: "incomplete", provenance };
      const messages = response.output.filter(item => item.type === "message");
      if (messages.length !== 1 || messages[0].content.length !== 1 || messages[0].content[0].type !== "output_text")
        throw new ProviderFailure("invalid_output", provenance);
      const output: unknown = JSON.parse(messages[0].content[0].text);
      if (request.operation === "correct" && output && typeof output === "object" && !Array.isArray(output)) {
        const value = output as Record<string, unknown>;
        if (!Object.keys(correctionSchemaProperties(request.schema)).every(field => Object.hasOwn(value, field)))
          throw new ProviderFailure("invalid_output", provenance);
        for (const field of ["pattern", "alternative"]) if (value[field] === null) delete value[field];
      }
      return { status: "completed", output, provenance };
    } catch (error) {
      if (error instanceof ProviderFailure) throw error;
      if (error instanceof OpenAI.APIError && error.requestID) provenance = { ...provenance, request_id: error.requestID };
      const code = request.signal.aborted || error instanceof OpenAI.APIConnectionTimeoutError || error instanceof OpenAI.APIUserAbortError ? "timeout"
        : error instanceof OpenAI.RateLimitError ? "rate_limited"
        : error instanceof SyntaxError ? "invalid_output"
        : error instanceof OpenAI.AuthenticationError || error instanceof OpenAI.PermissionDeniedError || error instanceof OpenAI.BadRequestError ? "configuration_missing"
        : "provider_unavailable";
      if (error instanceof OpenAI.APIError) {
        const allowed = ["insufficient_quota", "rate_limit_exceeded", "invalid_json_schema", "model_not_found", "invalid_api_key"];
        // Only controlled diagnostic codes; never SDK messages, bodies, headers,
        // credentials, learner text or raw request/response payloads.
        console.warn("COACH_PROVIDER_FAILURE " + JSON.stringify({ classification: code, provider_code: allowed.includes(error.code ?? "") ? error.code : "other" }));
      }
      // Never return SDK errors: they can include request content or headers.
      throw new ProviderFailure(code, provenance);
    }
  };
}

function correctionSchemaProperties(schema: JsonSchema) {
  return typeof schema === "object" ? schema.properties ?? {} : {};
}
