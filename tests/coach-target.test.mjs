import test from "node:test";
import assert from "node:assert/strict";
import { targetConfiguration,targetBindingMatches,applicationEnableFlag } from "../src/lib/supabase/coach-target-config.ts";
import { testEnvironment } from "./helpers/test-environment.mjs";
import nextEnv from "@next/env";

test("explicit application disable overrides the retained Local enable control",()=>{
 assert.equal(applicationEnableFlag({},"local"),false);assert.equal(applicationEnableFlag({},"hosted"),false);
 assert.equal(applicationEnableFlag({COACH_LOCAL_LIVE_ENABLED:"1"},"local"),true);
 assert.equal(applicationEnableFlag({COACH_LOCAL_LIVE_ENABLED:"1"},"hosted"),false);
 for(const mode of ["local","hosted"]){
   for(const flag of ["0","","true","malformed"])assert.equal(applicationEnableFlag({COACH_LIVE_ENABLED:flag,COACH_LOCAL_LIVE_ENABLED:"1"},mode),false);
   assert.equal(applicationEnableFlag({COACH_LIVE_ENABLED:"1"},mode),true);
 }
});

test("test environment strips credentials and installed Next dotenv processing cannot refill them",()=>{
 const env=testEnvironment({PATH:"synthetic",OPENAI_API_KEY:"synthetic-remove",OPENROUTER_API_KEY:"synthetic-remove",SUPABASE_ACCESS_TOKEN:"synthetic-remove",COACH_PILOT_OWNER:"synthetic-remove",NEXT_PUBLIC_SUPABASE_URL:"synthetic-remove",PGPASSWORD:"synthetic-remove",DATABASE_URL:"synthetic-remove",DOCKER_HOST:"synthetic-remove",NODE_OPTIONS:"synthetic-remove"});
 assert.deepEqual(env,{PATH:"synthetic",__NEXT_PROCESSED_ENV:"true"});
 process.env.__NEXT_PROCESSED_ENV=env.__NEXT_PROCESSED_ENV;
 const name="COMPATIBILITY_SYNTHETIC_DOTENV_PROBE";delete process.env[name];
 nextEnv.processEnv([{path:".env.synthetic-test-only",contents:`${name}=must-not-load`}],".");assert.equal(process.env[name],undefined);
});
test("explicit target authorization rejects missing, mismatched and cross-mode configuration without I/O",()=>{
 const env={NODE_ENV:"development",COACH_TARGET_MODE:"hosted",COACH_TARGET_ID:"11111111-1111-4111-8111-111111111111",NEXT_PUBLIC_SUPABASE_URL:"https://synthetic.supabase.co",COACH_EXPECTED_SUPABASE_URL:"https://synthetic.supabase.co",COACH_INSTALLATION_MARKER:"hosted_"+"0".repeat(32),COACH_SERVER_SERVICE_ROLE_KEY:"offline-placeholder"};
 assert.equal(targetConfiguration(env).mode,"hosted");
 const target=targetConfiguration(env),binding={contract_version:3,target_id:target.id,environment:target.mode,target_origin:target.origin,installation_marker:target.marker,runtime_profile:"free_v1",live_approved:false,emergency_disabled:false,mock_enabled:false,configuration:{revision:target.id,daily_request_limit:20,updated_at:null,route:null}};
 assert.equal(targetBindingMatches(target,binding),true);
 for(const patch of [{target_id:"wrong"},{environment:"disposable"},{target_origin:"https://different.supabase.co"},{installation_marker:"wrong"},{runtime_profile:"mock_v1"},{live_approved:"true"},{mock_enabled:true},{configuration:null},{configuration:{...binding.configuration,daily_request_limit:1.5}},{configuration:{...binding.configuration,route:{model:"fixture/paid"}}}])assert.equal(targetBindingMatches(target,{...binding,...patch}),false);
 assert.equal(targetBindingMatches(target,null),false);
 for(const patch of [{NODE_ENV:"production"},{COACH_TARGET_MODE:undefined},{COACH_TARGET_ID:"wrong"},{COACH_EXPECTED_SUPABASE_URL:"https://different.supabase.co"},{COACH_SERVER_SERVICE_ROLE_KEY:""},{COACH_TARGET_MODE:"local"},{COACH_OFFLINE_ONLY:"1"},{COACH_INSTALLATION_MARKER:"orfree_"+"0".repeat(32)},{NEXT_PUBLIC_SUPABASE_URL:"https://synthetic.supabase.co/path",COACH_EXPECTED_SUPABASE_URL:"https://synthetic.supabase.co/path"}])assert.throws(()=>targetConfiguration({...env,...patch}));
});
