// Managed application/operator launcher. No migration, provisioning, metadata refresh,
// approval or generation is performed by start/preflight.
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {spawn,execFile} from "node:child_process";
import {promisify} from "node:util";
import {createServer} from "node:net";
import {createClient} from "@supabase/supabase-js";
import {targetConfiguration,targetBindingMatches} from "../src/lib/supabase/coach-target-config.ts";
import {HOSTED_FIELDS,systemEnvironment} from "./hosted-environment.mjs";
const execute=promisify(execFile);
export function ownedNextProcess(line,port){
 const path=resolve("node_modules/next/dist/bin/next").replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
 return typeof line==="string"&&new RegExp(`(?:^|[\\s\"])${path}(?=[\\s\"]|$)`,"i").test(line)
  &&new RegExp(`(?:^|\\s)--port(?:=|\\s+)${port}(?=\\s|$)`).test(line);
}
export async function availablePort(port){
 const probe=createServer();await new Promise((ok,fail)=>{probe.once("error",fail);probe.listen(port,"localhost",ok);});await new Promise(ok=>probe.close(ok));
}
export async function applicationCommand(action,environment,expectedMode,overrides={}){
 const io={exists:existsSync,read:readFile,write:writeFile,mkdir,execute,client:createClient,spawn,probe:availablePort,platform:process.platform,
  onSignal:(name,fn)=>{process.once(name,fn);return()=>process.removeListener(name,fn);},log:console.log,...overrides};
 assert.ok(!environment.NODE_ENV || environment.NODE_ENV==="development","Only local development runtime is supported");
 const env={...environment,NODE_ENV:"development",__NEXT_PROCESSED_ENV:"true"};const t=targetConfiguration(env);assert.equal(t.mode,expectedMode);
 assert.ok(["start","stop","preflight","status","disable"].includes(action),"Legacy setup is retired; provision/import separately.");
 const owner=env.COACH_PILOT_OWNER;assert.match(owner??"",/^[0-9a-f-]{36}$/);
 const port=t.mode==="hosted"?3000:3004,pidFile=resolve(`.coach-disable/${t.id}.pid`),sentinel=resolve(`.coach-disable/${t.id}`);
 async function processLine(pid){
  assert.ok(Number.isSafeInteger(pid)&&pid>1);
  return io.platform==="win32"?(await io.execute("powershell.exe",["-NoProfile","-Command",`(Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}').CommandLine`],{windowsHide:true})).stdout:(await io.execute("ps",["-p",String(pid),"-o","args="])).stdout;
 }
 async function stop(pid){
  const line=await processLine(pid);
  if(!line.trim())return;
  assert.ok(ownedNextProcess(line,port)||(t.mode==="hosted"&&ownedNextProcess(line,3005)),"Refusing to stop an unowned process");
  if(io.platform==="win32")await io.execute("taskkill",["/pid",String(pid),"/t","/f"],{windowsHide:true});else await io.execute("kill",["-TERM",String(pid)],{windowsHide:true});
 }
 if(action==="stop"){
  if(!io.exists(pidFile))throw new Error("No new-contract managed process recorded; use separately reviewed legacy recovery if needed.");
  const record=JSON.parse(await io.read(pidFile,"utf8"));assert.equal(record.root,resolve("."));assert.equal(record.target,t.id);await stop(record.pid);return;
 }
 if(action==="disable"){
  // The application stop control must latch even if the database is unreachable.
  await io.mkdir(resolve(".coach-disable"),{recursive:true});await io.write(sentinel,"Target disabled; explicit operator clearance required.\n",{flag:"a"});
 }
 const client=io.client(t.origin,t.credential,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const r=await client.rpc("coach_configuration_read",{p_owner:owner,p_target_id:t.id});
 assert.ok(!r.error&&targetBindingMatches(t,r.data),"Owner/target configuration handshake failed; no automatic repair");
 if(action==="disable"){
  const disabled=await client.rpc("coach_emergency_disable",{p_owner:owner,p_target_id:t.id});assert.ok(!disabled.error,"Database emergency-disable confirmation unavailable.");io.log("Application sentinel and database disable latched.");return;
 }
 io.log(JSON.stringify({configured:!!r.data.configuration.route,approved:r.data.live_approved,databaseDisabled:r.data.emergency_disabled,applicationDisabled:io.exists(sentinel)||(t.mode==="local"&&io.exists(".env.pilot.disabled")),usage:r.data.usage}));
 if(action!=="start")return;
 if(io.exists(pidFile)){
  const record=JSON.parse(await io.read(pidFile,"utf8"));assert.equal(record.root,resolve("."));assert.equal(record.target,t.id);
  assert.ok(!(await processLine(record.pid)).trim(),"Recorded process is still active; use ownership-checked stop before starting.");
 }
 await io.probe(port);
 for(const name of Object.keys(env))if(name.startsWith("OPENAI")||name.startsWith("TEST_LEARNER")||name.startsWith("COACH_PILOT_PASSWORD")||name.startsWith("COACH_PILOT_EMAIL"))delete env[name];
 const runtimeEnv=t.mode==="hosted"?{...systemEnvironment(env),...Object.fromEntries([...HOSTED_FIELDS.filter(k=>k!=="COACH_CREDENTIAL_MANIFEST"),"COACH_SERVER_SERVICE_ROLE_KEY","OPENROUTER_API_KEY"].filter(k=>env[k]!==undefined).map(k=>[k,env[k]])),NODE_ENV:"development",__NEXT_PROCESSED_ENV:"true",COACH_INSTALLATION_MARKER:t.marker,VOCABULARY_HOSTED_LOCAL:"1"}:env;
 const child=io.spawn(process.execPath,[resolve("node_modules/next/dist/bin/next"),"dev","--hostname","localhost","--port",String(port)],{env:runtimeEnv,windowsHide:true,stdio:["ignore","ignore","ignore"]});
 const completion=new Promise((ok,fail)=>{child.once("error",()=>fail(new Error("Managed application could not start.")));child.once("exit",code=>code===0?ok():fail(new Error("Managed application stopped.")));});
 try{await io.mkdir(resolve(".coach-disable"),{recursive:true});await io.write(pidFile,JSON.stringify({pid:child.pid,root:resolve("."),target:t.id,port}));}
 catch{await stop(child.pid);await completion.catch(()=>{});throw new Error("Managed process record could not be saved.");}
 io.log(`Local application: http://localhost:${port}. Start does not enable AI.`);
 const shutdown=()=>void stop(child.pid).catch(()=>io.log("Managed shutdown ownership could not be verified."));
 const unhook=[io.onSignal("SIGINT",shutdown),io.onSignal("SIGTERM",shutdown)];
 try{await completion;}finally{for(const remove of unhook)remove();}
}
