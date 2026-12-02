import test from "node:test";
import assert from "node:assert/strict";
import { listFreeModels, inspectFreeModel } from "../src/features/coach/openrouter-catalog.ts";
import { metadataFixture } from "../src/features/admin/test-metadata.ts";
import { createOpenRouterProvider } from "../src/features/coach/openrouter-provider.ts";
import { createCoachEngine } from "../src/features/coach/engine/index.ts";
import { FREE_PILOT } from "../src/features/coach/pilot-config.ts";
import { INITIAL_ROUTE, configurationSaveSQL } from "../src/features/admin/configuration.ts";
import { DEFAULT_DAILY_LIMIT, validDailyLimit } from "../src/features/admin/usage.ts";
import { randomUUID } from "node:crypto";
import { privacyToken } from "../src/features/coach/route-selection.ts";

// No environment, keys, Docker or real network in these software contracts.
const originalFetch = globalThis.fetch;
globalThis.fetch = () => { throw new Error("Unexpected network"); };
test.after(() => { globalThis.fetch = originalFetch; });
const model = "fixture/english-alt:free";
const input = { purpose: "day0", target_word: "analysis", first_sentence: "My analysis explains the weekly results." };
const assessment = { score: 2, reason: "Synthetic software fixture.", hints: [], issues: [] };
test("denied or uncertain final dispatch authorization never sends generation or retries",async()=>{
 const route=(await inspectFreeModel(model,metadataFixture))[0];
 for(const outcome of ["denied","uncertain"]){
  let generated=0,checked=0;
  const transport=async(url,init)=>{if(String(url).includes("chat/completions")){generated++;throw new Error("Generation forbidden");}return metadataFixture(url,init);};
  const provider=createOpenRouterProvider("offline",transport,route,async()=>{checked++;throw new Error(outcome);});
  const engine=createCoachEngine(provider,{timeout_ms:FREE_PILOT.timeout_ms,max_output_tokens:FREE_PILOT.max_output_tokens});
  assert.equal((await engine.evaluate(input)).ok,false);assert.equal(checked,1);assert.equal(generated,0);
 }
});
test("daily limits default to 20, accept bounded whole numbers, and reject malformed privileged writes",()=>{
  assert.equal(DEFAULT_DAILY_LIMIT,20);
  for(const n of [0,1,20,1000])assert.equal(validDailyLimit(n),true);
  for(const n of [-1,1.5,1001,Infinity,NaN,"20",null,undefined]){
    assert.equal(validDailyLimit(n),false);
    if(n!==undefined)assert.throws(()=>configurationSaveSQL(randomUUID(),`orfree_${randomUUID().replaceAll("-","")}`,"initial",{revision:randomUUID(),route:INITIAL_ROUTE,updated_at:null,daily_request_limit:n}));
  }
});
function metadata(change) {
  return async (url, init) => {
    const response = await metadataFixture(url, init); const body = await response.json(); change(body, String(url));
    return Response.json(body);
  };
}
test("Admin discovers schema-capable free models and multiple explicit provider routes", async () => {
  assert.equal((await listFreeModels(metadataFixture)).length, 2);
  const routes = await inspectFreeModel(model, metadataFixture);
  assert.deepEqual(routes.map(r => r.providerSlug), ["fixture", "fixture/second"]);
  assert.equal(routes[0].reasoning, "provider_default");
  assert.equal(privacyToken((await inspectFreeModel(INITIAL_ROUTE.model, metadataFixture))[0]), privacyToken(INITIAL_ROUTE));
});
test("Admin rejects paid, generic, absent, nonzero-priced, unavailable and schema-incompatible routes", async () => {
  for (const id of ["openrouter/free", "fixture/english-alt", "unknown/missing:free", "https://attacker.test/x:free"])
    await assert.rejects(inspectFreeModel(id, metadataFixture));
  for (const change of [e => e.pricing.prompt = "0.01", e => e.pricing.request = "0.01", e => e.pricing.image = "0.01",
    e => e.pricing.prompt = null, e => e.pricing.completion = "", e => e.status = 1,
    e => e.supported_parameters = ["response_format"], e => e.max_completion_tokens = 1200, e => e.context_length = 1000]) {
    await assert.rejects(inspectFreeModel(model, metadata((b, u) => { if(u.endsWith("/endpoints")) b.data.endpoints.forEach(change); })));
  }
});
test("privacy distinguishes the exact free route from a paid counterpart and binds acknowledgement to route and policy", async () => {
  const route = (await inspectFreeModel(model, metadataFixture))[0];
  assert.equal(route.privacy.category, "retention_unknown");
  const paid = metadata((b, u) => { if(u.endsWith("/endpoints/zdr")) b.data = [{model_id:model.replace(":free",""),tag:"fixture"}]; });
  assert.equal((await inspectFreeModel(model, paid))[0].privacy.category, "retention_unknown");
  const free = metadata((b,u) => { if(u.endsWith("/endpoints/zdr")) b.data=[{model_id:model,tag:"fixture",safety_retention:true}]; });
  const fresh = (await inspectFreeModel(model, free))[0]; assert.equal(fresh.privacy.category, "safety_retention");
  assert.notEqual(privacyToken(route), privacyToken(fresh));
  assert.notEqual(privacyToken(route), privacyToken({...route,providerSlug:"fixture/second"}));
});
test("dynamic adapter pins selected model/provider, preserves provenance and refuses changed privacy before generation", async () => {
  const selection = (await inspectFreeModel(model, metadataFixture))[1]; let calls=0;
  const transport = async (url, init) => {
    if(!String(url).endsWith("/chat/completions")) return metadataFixture(url,init);
    calls++; const body=JSON.parse(init.body);
    assert.equal(body.model, model); assert.deepEqual(body.provider.only,["fixture/second"]);
    assert.equal(body.provider.allow_fallbacks,false); assert.equal(body.reasoning,undefined);
    assert.deepEqual(body.provider.max_price,{prompt:0,completion:0,request:0});
    return Response.json({id:"offline-admin",model,provider:"Synthetic Provider",choices:[{finish_reason:"stop",message:{content:JSON.stringify(assessment)}}],usage:{prompt_tokens:20,completion_tokens:20,cost:0}});
  };
  const engine = createCoachEngine(createOpenRouterProvider("offline",transport,selection), {timeout_ms:FREE_PILOT.timeout_ms,max_output_tokens:FREE_PILOT.max_output_tokens});
  const result=await engine.evaluate(input); assert.equal(result.ok,true); assert.equal(calls,1);
  assert.equal(result.meta.model,model); assert.equal(result.meta.provider,"openrouter/fixture/second");
  const changed={...selection,privacy:{...selection.privacy,policy_url:"https://example.test/changed"}};
  const blocked=createCoachEngine(createOpenRouterProvider("offline",transport,changed),{timeout_ms:FREE_PILOT.timeout_ms,max_output_tokens:FREE_PILOT.max_output_tokens});
  assert.equal((await blocked.evaluate(input)).error.code,"configuration_missing"); assert.equal(calls,1);
  assert.throws(()=>createOpenRouterProvider("offline",transport,{...selection,privacy:undefined}),error=>error.code==="configuration_missing");
  const drift=metadata((body,url)=>{if(url.endsWith("/endpoints"))body.data.endpoints.forEach(e=>e.pricing.request="0.01");});
  const paid=createCoachEngine(createOpenRouterProvider("offline",drift,selection),{timeout_ms:FREE_PILOT.timeout_ms,max_output_tokens:FREE_PILOT.max_output_tokens});
  assert.equal((await paid.evaluate(input)).error.code,"configuration_missing");assert.equal(calls,1);
});
