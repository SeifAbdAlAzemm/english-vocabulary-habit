import "server-only";
import { existsSync } from "node:fs";
import { coachTarget, configurationOperation } from "../../lib/supabase/coach-target.ts";
import { validRoute, privacyToken, type RouteSelection } from "../coach/route-selection.ts";
import { validDailyLimit, type Usage, type DailyAllowance } from "./usage.ts";
export type AdminState={configuration:{revision:string;route:RouteSelection|null;updated_at:string|null;daily_request_limit:number};usage:Usage;pending:number;active:number;approved:boolean;disabled:boolean};
export async function readAdminState(owner:string):Promise<AdminState>{
 const s=await configurationOperation(owner);
 if(!s.configuration || s.configuration.route!==null && !validRoute(s.configuration.route) || !validDailyLimit(s.configuration.daily_request_limit) || !Number.isInteger(s.usage?.used))throw new Error("Invalid stored configuration");
 return {configuration:s.configuration,usage:s.usage,pending:s.pending,active:s.active,approved:s.live_approved,disabled:s.emergency_disabled};
}
export async function dailyAllowance(owner:string):Promise<DailyAllowance>{return (await readAdminState(owner)).usage;}
export async function activeRoute(owner:string):Promise<RouteSelection>{const r=(await readAdminState(owner)).configuration.route;if(!r)throw new Error("AI route is unconfigured.");return r;}
function saveAllowed(){const t=coachTarget();if(existsSync(`.coach-disable/${t.id}`)||t.mode==="local"&&existsSync(".env.pilot.disabled"))throw new Error("The emergency disable is set. Configuration was not changed.");}
export async function saveAdminState(owner:string,revision:string,route:RouteSelection){
 saveAllowed();await configurationOperation(owner,"coach_configuration_save_route",{p_expected_revision:revision,p_route:route,p_privacy_ack:JSON.parse(privacyToken(route))});return readAdminState(owner);
}
export async function saveAdminLimit(owner:string,revision:string,limit:number){saveAllowed();await configurationOperation(owner,"coach_configuration_save_limit",{p_expected_revision:revision,p_limit:limit});return readAdminState(owner);}
