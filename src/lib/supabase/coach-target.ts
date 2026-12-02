import "server-only";
import { createClient } from "@supabase/supabase-js";
import { existsSync } from "node:fs";
import { targetConfiguration,targetBindingMatches,applicationEnableFlag } from "./coach-target-config.ts";
export function coachTarget(){return targetConfiguration(process.env);}
export function applicationDisabled(){const t=coachTarget();return existsSync(`.coach-disable/${t.id}`)||(t.mode==="local"&&existsSync(".env.pilot.disabled"));}
export function applicationEnabled(){
  const t=coachTarget();
  return applicationEnableFlag(process.env,t.mode) && !applicationDisabled();
}
export async function configurationOperation(owner:string,name="coach_configuration_read",args:Record<string,unknown>={}){
  const t=coachTarget();
  if(!/^[0-9a-f-]{36}$/.test(owner) || t.mode!=="disposable" && owner!==process.env.COACH_PILOT_OWNER) throw new Error("Configured owner required.");
  const client=createClient(t.origin,t.credential,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const binding=await client.rpc("coach_configuration_read",{p_owner:owner,p_target_id:t.id});const state=binding.data;
  if(binding.error || !targetBindingMatches(t,state)) throw new Error("Configured owner/target unavailable.");
  if(name==="coach_configuration_read")return state;
  const result=await client.rpc(name,{...args,p_owner:owner,p_target_id:t.id});
  if(result.error){
    const code=["CONFIG_BUSY","CONFIG_STALE","CONFIG_DISABLED"].find(c=>result.error!.message.includes(c));
    throw new Error(code==="CONFIG_BUSY"?"Finish pending feedback and wait for active requests before switching models.":code==="CONFIG_STALE"?"Configuration changed in another tab. Refresh before saving.":code==="CONFIG_DISABLED"?"The database emergency disable is set. Configuration was not changed.":"Coach configuration operation failed.");
  }
  return result.data;
}
