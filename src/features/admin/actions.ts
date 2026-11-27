"use server";
import { requireAdministrator } from "./authorization.ts";
import { inspectFreeModel, listFreeModels } from "../coach/openrouter-catalog.ts";
import { privacyToken } from "../coach/route-selection.ts";
import { readAdminState, saveAdminState } from "./store.ts";
import { adminMetadataTransport } from "./metadata.ts";
import { validDailyLimit } from "./usage.ts";

export async function refreshModels() {
  await requireAdministrator();
  try { return { models: await listFreeModels(adminMetadataTransport()), error: null }; }
  catch { return { models: [], error: "Model metadata is unavailable. Current configuration is unchanged; refresh to retry." }; }
}
export async function inspectModel(model: string) {
  await requireAdministrator();
  try { return { routes: await inspectFreeModel(model, adminMetadataTransport()), error: null }; }
  catch { return { routes: [], error: "No compatible, available, zero-price route was verified for this explicit :free model." }; }
}
export async function saveConfiguration(input: unknown) {
  const { user } = await requireAdministrator();
  try {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Check the configuration fields.");
    const data = input as Record<string, unknown>;
    if (Object.keys(data).some(k => !["model", "providerTag", "revision", "privacyToken", "acknowledged"].includes(k))
      || typeof data.model !== "string" || typeof data.providerTag !== "string" || typeof data.revision !== "string"
      || typeof data.acknowledged !== "boolean" || typeof data.privacyToken !== "string") throw new Error("Check the configuration fields.");
    const state = await readAdminState(user.id);
    const routes = await inspectFreeModel(data.model, adminMetadataTransport());
    const route = routes.find(r => r.providerSlug === data.providerTag);
    if (!route) throw new Error("The selected provider has no eligible free route. Current configuration is unchanged.");
    const token = privacyToken(route);
    if (token !== privacyToken(state.configuration.route) && (!data.acknowledged || data.privacyToken !== token))
      return { state: null, error: "Review and acknowledge the displayed route privacy and retention information before saving.", route };
    const saved = await saveAdminState(user.id, data.revision, route, state.usage.limit);
    return { state: saved, error: null, route };
  } catch (error) {
    return { state: null, route: null, error: error instanceof Error ? error.message : "Configuration was not saved." };
  }
}

export async function saveDailyLimit(input: unknown) {
  const {user} = await requireAdministrator();
  try {
    if(!input || typeof input!=="object" || Array.isArray(input)) throw new Error("Check the daily limit.");
    const data=input as Record<string,unknown>;
    if(Object.keys(data).some(k=>!["revision","limit"].includes(k)) || typeof data.revision!=="string" || !validDailyLimit(data.limit)) throw new Error("Use a whole number from 0 to 1000. Zero pauses generation.");
    const current=await readAdminState(user.id);
    return {state:await saveAdminState(user.id,data.revision,current.configuration.route,data.limit),error:null};
  } catch(error) { return {state:null,error:error instanceof Error?error.message:"Daily limit was not saved."}; }
}
export async function refreshUsage() {
  const {user}=await requireAdministrator();
  return readAdminState(user.id);
}
