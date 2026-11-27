// Synthetic public-catalog-shaped data for isolated local Admin tests only.
export const metadataFixture: typeof fetch = async input => {
  const url = String(input);
  const parameters = ["structured_outputs", "response_format", "max_tokens"];
  const ids = ["baidu/ernie-5.5-flash-preview:free", "fixture/english-alt:free"];
  let data: unknown;
  if (url.endsWith("/models")) data = ids.map(id => ({ id, name: id, pricing: { prompt: "0", completion: "0" }, supported_parameters: parameters }));
  else if (url.endsWith("/providers")) data = [{ name: "Baidu", slug: "baidu", privacy_policy_url: "https://intl.cloud.baidu.com/en/doc/Agreements/s/Plr0fi68q-intl-en", terms_of_service_url: "https://intl.cloud.baidu.com/en/doc/Agreements/s/bmesahnjh-intl-en" }, { name: "Synthetic Provider", slug: "fixture", privacy_policy_url: "https://example.test/privacy" }];
  else if (url.endsWith("/endpoints/zdr")) data = [];
  else {
    const id = ids.find(id => url.includes(`/models/${id}/endpoints`));
    data = id ? { id, endpoints: (id.startsWith("baidu/") ? ["baidu"] : ["fixture", "fixture/second"]).map(tag => ({ tag,
      provider_name: tag === "baidu" ? "Baidu" : "Synthetic Provider", status: 0, supported_parameters: parameters,
      pricing: { prompt: "0", completion: "0" }, context_length: 32768, max_completion_tokens: 8192 })) } : { id: "unknown", endpoints: [] };
  }
  return new Response(JSON.stringify({ data }), { headers: { "content-type": "application/json" } });
};
