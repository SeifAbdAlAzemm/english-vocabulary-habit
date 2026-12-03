import test from "node:test";
import assert from "node:assert/strict";
import {EventEmitter} from "node:events";
import {createServer} from "node:net";
import {resolve} from "node:path";
import {readFile} from "node:fs/promises";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {randomUUID} from "node:crypto";
import {HOSTED_FIELDS,hostedFileConfiguration,applicationCredentials,dailyHostedEnvironment,credentialHost,systemEnvironment} from "../scripts/hosted-environment.mjs";
import {applicationCommand,availablePort,ownedNextProcess} from "../scripts/coach-application.mjs";

const config={NEXT_PUBLIC_SUPABASE_URL:"https://synthetic.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"synthetic-public",
 COACH_TARGET_MODE:"hosted",COACH_TARGET_ID:"11111111-1111-4111-8111-111111111111",COACH_EXPECTED_SUPABASE_URL:"https://synthetic.supabase.co",
 COACH_INSTALLATION_MARKER:"hosted_"+"0".repeat(32),COACH_PILOT_OWNER:"22222222-2222-4222-8222-222222222222",COACH_LIVE_ENABLED:"0",COACH_CREDENTIAL_MANIFEST:"C:/synthetic/live-environment-manifest.json"};
const text=value=>Object.entries(value).map(([k,v])=>`${k}=${v}`).join("\n");
const credentials={owner:config.COACH_PILOT_OWNER,target:config.COACH_TARGET_ID,origin:config.COACH_EXPECTED_SUPABASE_URL,marker:config.COACH_INSTALLATION_MARKER,
 COACH_SERVER_SERVICE_ROLE_KEY:"synthetic-service",OPENROUTER_API_KEY:"synthetic-provider"};
const env={...config,...applicationCredentials(credentials,config),NODE_ENV:"development"};
const binding={contract_version:3,target_id:config.COACH_TARGET_ID,environment:"hosted",target_origin:config.COACH_EXPECTED_SUPABASE_URL,
 installation_marker:config.COACH_INSTALLATION_MARKER,runtime_profile:"free_v1",live_approved:false,emergency_disabled:true,mock_enabled:false,
 configuration:{revision:"initial",daily_request_limit:20,updated_at:null,route:null},usage:{attempts:0}};

test("daily file accepts explicit Hosted binding and preserves both enable states",()=>{
 assert.deepEqual(hostedFileConfiguration(text(config)),config);
 assert.equal(hostedFileConfiguration(text({...config,COACH_LIVE_ENABLED:"1"})).COACH_LIVE_ENABLED,"1");
 assert.deepEqual(hostedFileConfiguration(text(config),{COACH_TARGET_ID:config.COACH_TARGET_ID,NODE_ENV:"development"}),config);
});
test("missing, malformed, duplicate, plaintext credential and inherited conflicts fail closed",()=>{
 for(const k of HOSTED_FIELDS){const c={...config};delete c[k];assert.throws(()=>hostedFileConfiguration(text(c)));}
 for(const c of [{...config,COACH_TARGET_MODE:"local"},{...config,COACH_LIVE_ENABLED:"true"},{...config,COACH_CREDENTIAL_MANIFEST:"relative.json"},
  {...config,COACH_PILOT_OWNER:"wrong"},{...config,COACH_INSTALLATION_MARKER:"wrong"},{...config,NEXT_PUBLIC_SUPABASE_URL:"https://other.supabase.co"},
  {...config,COACH_SERVER_SERVICE_ROLE_KEY:"synthetic-secret"},{...config,OPENROUTER_API_KEY:"synthetic-secret"}])assert.throws(()=>hostedFileConfiguration(text(c)));
 assert.throws(()=>hostedFileConfiguration(text(config)+"\nCOACH_LIVE_ENABLED=1"));
 for(const inherited of [{COACH_TARGET_ID:"wrong"},{COACH_LIVE_ENABLED:"1"},{NODE_ENV:"production"},{NODE_OPTIONS:"synthetic"},{PORT:"3005"},
  {COACH_OFFLINE_ONLY:"1"},{COACH_OFFLINE_ONLY:"0"},{VOCABULARY_RUNTIME_TEST:"1"},{TEST_LEARNER_PASSWORD:"synthetic"},
  {COACH_SERVER_SERVICE_ROLE_KEY:"synthetic"},{OPENROUTER_API_KEY:"synthetic"}])assert.throws(()=>hostedFileConfiguration(text(config),inherited));
});
test("credential projection rejects wrong owner, target, marker and operator-only objects",()=>{
 assert.deepEqual(Object.keys(applicationCredentials(credentials,config)).sort(),["COACH_SERVER_SERVICE_ROLE_KEY","OPENROUTER_API_KEY"]);
 for(const c of [null,[],{...credentials,owner:"wrong"},{...credentials,target:"wrong"},{...credentials,origin:"wrong"},{...credentials,marker:"wrong"},
  {...credentials,PGPASSWORD:"synthetic"},{...credentials,OPENROUTER_API_KEY:""},{...credentials,COACH_SERVER_SERVICE_ROLE_KEY:"bad\nvalue"}])assert.throws(()=>applicationCredentials(c,config));
});
test("daily loader reads only .env.local, projects credentials and suppresses sensitive errors",async()=>{
 const paths=[];
 const loaded=await dailyHostedEnvironment({root:"synthetic-root",inherited:{PATH:"synthetic",PGPASSWORD:"operator-only"},read:async path=>{paths.push(path);return text(config);},decrypt:async()=>credentials});
 assert.deepEqual(paths,[resolve("synthetic-root/.env.local")]);
 assert.equal(loaded.COACH_CREDENTIAL_MANIFEST,undefined);assert.equal(loaded.PGPASSWORD,undefined);assert.equal(loaded.__NEXT_PROCESSED_ENV,"true");
 for(const failure of ["read","decrypt"]){
  const seen=[];
  await assert.rejects(dailyHostedEnvironment({inherited:{},read:async path=>{seen.push(path);if(failure==="read")throw new Error("SENSITIVE_SYNTHETIC");return text(config);},
   decrypt:async()=>{throw new Error("SENSITIVE_SYNTHETIC");}}),error=>!error.message.includes("SENSITIVE_SYNTHETIC"));
  assert.equal(seen.length,1);assert.ok(seen[0].endsWith(".env.local"));
 }
});

function fixture({record=null,line="",response=binding,probeError=false,writeError=false}={}){
 const calls=[],writes=[],executions=[],logs=[],children=[];
 const io={exists:path=>record!==null&&path.endsWith(".pid"),read:async()=>JSON.stringify(record),mkdir:async()=>{},
  write:async(path,data)=>{if(writeError)throw new Error("synthetic write failure");writes.push({path,data});},
  execute:async(file,args)=>{executions.push({file,args});if(file==="taskkill")children[0]?.emit("exit",0);return {stdout:line};},
  client:()=>({rpc:async(name,args)=>{calls.push({name,args});return {data:response,error:null};}}),
  probe:async port=>{assert.equal(port,3000);if(probeError)throw new Error("occupied");},
  spawn:(file,args,options)=>{const child=new EventEmitter();child.pid=456789;children.push(child);calls.push({file,args,options});setImmediate(()=>child.emit("exit",0));return child;},
  onSignal:()=>()=>{},log:value=>logs.push(value),platform:"win32"};
 return {io,calls,writes,executions,logs,children};
}
test("managed start handshakes read-only, binds loopback 3000 and exposes only application credentials",async()=>{
 const f=fixture();await applicationCommand("start",{...env,PGPASSWORD:"operator-only",COACH_PILOT_PASSWORD:"learner-only",SUPABASE_ACCESS_TOKEN:"management-only"},"hosted",f.io);
 assert.deepEqual(f.calls.filter(c=>c.name).map(c=>c.name),["coach_configuration_read"]);
 const child=f.calls.find(c=>c.file);assert.deepEqual(child.args.slice(-4),["--hostname","localhost","--port","3000"]);
 for(const key of ["PGPASSWORD","COACH_PILOT_PASSWORD","SUPABASE_ACCESS_TOKEN","COACH_CREDENTIAL_MANIFEST"])assert.equal(child.options.env[key],undefined);
 assert.equal(child.options.env.COACH_LIVE_ENABLED,"0");assert.equal(child.options.env.OPENROUTER_API_KEY,"synthetic-provider");assert.equal(child.options.env.VOCABULARY_HOSTED_LOCAL,"1");
 assert.equal(JSON.parse(f.writes[0].data).port,3000);assert.ok(f.logs.every(v=>!v.includes("synthetic-service")&&!v.includes("synthetic-provider")));
});
test("wrong handshake, occupied port and active PID never spawn or replace controls",async()=>{
 for(const opts of [{response:{...binding,target_id:"wrong"}},{response:{...binding,environment:"disposable"}},{response:null},{probeError:true},
  {record:{pid:123,root:resolve("."),target:config.COACH_TARGET_ID},line:"unrelated process"},
  {record:{pid:123,root:"wrong",target:config.COACH_TARGET_ID}}]){
  const f=fixture(opts);await assert.rejects(applicationCommand("start",env,"hosted",f.io));assert.equal(f.children.length,0);assert.equal(f.writes.length,0);
 }
});
test("process stop verifies repository, target, exact Next path and exact current/legacy port",async()=>{
 const path=resolve("node_modules/next/dist/bin/next");
 assert.equal(ownedNextProcess(`node ${path} dev --port 30000`,3000),false);
 assert.equal(ownedNextProcess("node elsewhere dev --port 3000",3000),false);
 assert.equal(ownedNextProcess(`node ${path}-unrelated dev --port 3000`,3000),false);
 for(const port of [3000,3005]){
  const f=fixture({record:{pid:123,root:resolve("."),target:config.COACH_TARGET_ID},line:`node "${path}" dev --hostname localhost --port ${port}`});
  await applicationCommand("stop",env,"hosted",f.io);assert.equal(f.executions.at(-1).file,"taskkill");
 }
 const foreign=fixture({record:{pid:123,root:resolve("."),target:config.COACH_TARGET_ID},line:"unrelated process"});
 await assert.rejects(applicationCommand("stop",env,"hosted",foreign.io));assert.equal(foreign.executions.length,1);
});
test("Windows custody adapter validates synthetic DPAPI, binding, checksum, access and secret projection",{skip:process.platform!=="win32"},async()=>{
 const result=await promisify(execFile)(credentialHost(),["-NoLogo","-NoProfile","-NonInteractive","-File",resolve("tests/helpers/hosted-credentials-fixture.ps1"),"-RunRoot",resolve(`.compatibility-verification/credentials-${randomUUID()}`)],
  {env:systemEnvironment(process.env),windowsHide:true,timeout:30000});
 assert.match(result.stdout,/9 checks passed/);assert.equal(result.stderr,"");
});
test("failed PID persistence stops only the task-created owned child",async()=>{
 const f=fixture({writeError:true,line:`node "${resolve("node_modules/next/dist/bin/next")}" dev --port 3000`});
 await assert.rejects(applicationCommand("start",env,"hosted",f.io),/record could not be saved/);assert.equal(f.executions.at(-1).file,"taskkill");
});
test("emergency sentinel latches even when handshake fails; preflight never mutates controls",async()=>{
 const disabled=fixture({response:null});await assert.rejects(applicationCommand("disable",env,"hosted",disabled.io));
 assert.equal(disabled.writes.length,1);assert.ok(!disabled.writes[0].path.endsWith(".pid"));assert.equal(disabled.calls.length,1);
 const status=fixture();await applicationCommand("preflight",env,"hosted",status.io);assert.equal(status.writes.length,0);assert.equal(status.children.length,0);
 assert.match(status.logs[0],/"databaseDisabled":true/);
});
test("occupied loopback socket rejects without touching any existing server",async()=>{
 const server=createServer();await new Promise(done=>server.listen(0,"localhost",done));
 try{await assert.rejects(availablePort(server.address().port),error=>error.code==="EADDRINUSE");assert.equal(server.listening,true);}
 finally{await new Promise(done=>server.close(done));}
});
test("default browser command uses disposable wrapper and direct default config fails closed",async()=>{
 const pkg=JSON.parse(await readFile(new URL("../package.json",import.meta.url),"utf8"));assert.equal(pkg.scripts["test:e2e"],"node --experimental-strip-types scripts/audit-e2e-local.mjs");
 await assert.rejects(import("../playwright.config.ts"),/Direct Playwright configuration is disabled/);
 const wrapper=await readFile(new URL("../scripts/audit-e2e-local.mjs",import.meta.url),"utf8");
 assert.match(wrapper,/disposableCoachStack/);assert.match(wrapper,/reuseExistingServer: false/);assert.match(wrapper,/--config/);assert.match(wrapper,/\.\.\.fixture\.env/);
});
