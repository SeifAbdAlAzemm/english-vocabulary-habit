// Explicit operator launcher only. No migration, provisioning, metadata refresh,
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
const execute=promisify(execFile);
export async function applicationCommand(action,environment,expectedMode){
 assert.ok(!environment.NODE_ENV || environment.NODE_ENV==="development","Only local development runtime is supported");
 const env={...environment,NODE_ENV:"development",__NEXT_PROCESSED_ENV:"true"};const t=targetConfiguration(env);assert.equal(t.mode,expectedMode);
 assert.ok(["start","stop","preflight","status","disable"].includes(action),"Legacy setup is retired; provision/import separately.");
 const owner=env.COACH_PILOT_OWNER;assert.match(owner??"",/^[0-9a-f-]{36}$/);
 const port=t.mode==="hosted"?3005:3004,pidFile=resolve(`.coach-disable/${t.id}.pid`),sentinel=resolve(`.coach-disable/${t.id}`);
 async function stop(pid){
  assert.ok(Number.isSafeInteger(pid)&&pid>1);
  const line=process.platform==="win32"?(await execute("powershell.exe",["-NoProfile","-Command",`(Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}').CommandLine`],{windowsHide:true})).stdout:(await execute("ps",["-p",String(pid),"-o","args="])).stdout;
  if(!line.trim())return;
  assert.ok(line.toLowerCase().includes(resolve("node_modules/next/dist/bin/next").toLowerCase())&&line.includes(`--port ${port}`),"Refusing to stop an unowned process");
  if(process.platform==="win32")await execute("taskkill",["/pid",String(pid),"/t","/f"],{windowsHide:true});else process.kill(pid,"SIGTERM");
 }
 if(action==="stop"){
  if(!existsSync(pidFile))throw new Error("No new-contract managed process recorded; use separately reviewed legacy recovery if needed.");
  const record=JSON.parse(await readFile(pidFile,"utf8"));assert.equal(record.root,resolve("."));assert.equal(record.target,t.id);await stop(record.pid);return;
 }
 if(action==="disable"){
  // The application stop control must latch even if the database is unreachable.
  await mkdir(resolve(".coach-disable"),{recursive:true});await writeFile(sentinel,"Target disabled; explicit operator clearance required.\n",{flag:"a"});
 }
 const client=createClient(t.origin,t.credential,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const r=await client.rpc("coach_configuration_read",{p_owner:owner,p_target_id:t.id});
 assert.ok(!r.error&&targetBindingMatches(t,r.data),"Owner/target configuration handshake failed; no automatic repair");
 if(action==="disable"){
  const disabled=await client.rpc("coach_emergency_disable",{p_owner:owner,p_target_id:t.id});assert.ifError(disabled.error);console.log("Application sentinel and database disable latched.");return;
 }
 console.log(JSON.stringify({configured:!!r.data.configuration.route,approved:r.data.live_approved,databaseDisabled:r.data.emergency_disabled,applicationDisabled:existsSync(sentinel)||(t.mode==="local"&&existsSync(".env.pilot.disabled")),usage:r.data.usage}));
 if(action!=="start")return;
 const probe=createServer();await new Promise((ok,fail)=>{probe.once("error",fail);probe.listen(port,"localhost",ok);});await new Promise(ok=>probe.close(ok));
 for(const name of Object.keys(env))if(name.startsWith("OPENAI")||name.startsWith("TEST_LEARNER")||name.startsWith("COACH_PILOT_PASSWORD")||name.startsWith("COACH_PILOT_EMAIL"))delete env[name];
 if(t.mode==="hosted")env.VOCABULARY_HOSTED_LOCAL="1";
 const child=spawn(process.execPath,[resolve("node_modules/next/dist/bin/next"),"dev","--hostname","localhost","--port",String(port)],{env,windowsHide:true,stdio:["ignore","ignore","ignore"]});
 await mkdir(resolve(".coach-disable"),{recursive:true});await writeFile(pidFile,JSON.stringify({pid:child.pid,root:resolve("."),target:t.id}));
 console.log(`Local application: http://localhost:${port}. Start does not enable AI.`);
 process.once("SIGINT",()=>void stop(child.pid));process.once("SIGTERM",()=>void stop(child.pid));
 await new Promise((ok,fail)=>{child.once("error",fail);child.once("exit",code=>code===0?ok():fail(new Error("Managed application stopped.")));});
}
