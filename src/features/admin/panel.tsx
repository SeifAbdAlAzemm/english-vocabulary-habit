"use client";
import { useEffect, useRef, useState } from "react";
import { refreshModels, inspectModel, saveConfiguration, saveDailyLimit, refreshUsage } from "./actions";
import type { AdminState } from "./store";
import type { CatalogModel, EligibleRoute } from "../coach/openrouter-catalog";
import { privacyToken, type RouteSelection } from "../coach/route-selection";

function PrivacyDetails({ route }: { route: RouteSelection }) {
  return <div className="notice"><p><strong>Privacy / retention:</strong> {route.privacy?.category === "zdr" ? "Listed as zero-retention. In-memory processing and legal/safety exceptions may still apply."
    : route.privacy?.category === "safety_retention" ? "Safety retention may apply; this is not strict zero retention."
      : "Retention or training details are not fully verified for this exact free endpoint. Do not assume zero retention. Use non-sensitive practice sentences."}</p>
    {route.privacy?.policy_url && <p><a href={route.privacy.policy_url} target="_blank" rel="noreferrer">Provider privacy policy</a></p>}
    {route.privacy?.terms_url && <p><a href={route.privacy.terms_url} target="_blank" rel="noreferrer">Provider terms</a></p>}</div>;
}
export function AIConfigurationPanel({ initial }: { initial: AdminState }) {
  const [state, setState] = useState(initial), [models, setModels] = useState<CatalogModel[]>([]), [search, setSearch] = useState("");
  const [selected, setSelected] = useState(initial.configuration.route?.model ?? ""), [manual, setManual] = useState("");
  const [routes, setRoutes] = useState<EligibleRoute[]>([]), [provider, setProvider] = useState(initial.configuration.route?.providerSlug ?? "");
  const [preview, setPreview] = useState<RouteSelection | null>(null), [ack, setAck] = useState(false), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const [limit,setLimit]=useState(String(initial.usage.limit)),[limitMessage,setLimitMessage]=useState("");
  const generation = useRef(0);
  const messageEpoch = useRef(0);
  const model = manual.trim() || selected;
  async function refresh() { setBusy(true); try { const r = await refreshModels(); setModels(r.models); setMessage(r.error ?? "Free model catalog refreshed. No generation request was made."); } catch { setMessage("Could not refresh metadata."); } finally { setBusy(false); } }
  useEffect(() => { void refreshModels().then(r => { setModels(r.models); if(r.error) setMessage(r.error); }); }, []);
  useEffect(() => {
    const current = ++generation.current, epoch = messageEpoch.current;
    if (!model) return;
    const timer = setTimeout(() => { setAck(false); setPreview(null); setRoutes([]); void inspectModel(model).then(r => { if(current !== generation.current) return; setRoutes(r.routes);
      const route = r.routes.find(r => r.providerSlug === state.configuration.route?.providerSlug) ?? r.routes[0];
      if(route) { setProvider(route.providerSlug); setPreview(route); } else if(epoch === messageEpoch.current) setMessage(r.error ?? "No eligible routes.");
    }).catch(() => { if(current === generation.current && epoch === messageEpoch.current) setMessage("Route metadata could not be loaded."); }); }, 350);
    return () => clearTimeout(timer);
  }, [model, state.configuration.route?.providerSlug]);
  const changedPrivacy = !!preview && privacyToken(preview) !== (state.configuration.route ? privacyToken(state.configuration.route) : "");
  async function save() {
    messageEpoch.current++;
    setBusy(true); setMessage("");
    try { const result = await saveConfiguration({ model, providerTag: provider, revision: state.configuration.revision, acknowledged: ack,
      privacyToken: preview ? privacyToken(preview) : "" });
      if(result.route) setPreview(result.route);
      if(result.state) { setState(result.state); setAck(false); setMessage("Configuration saved. New eligible workflows use this route without restarting. The request allowance is unchanged."); }
      else setMessage(result.error ?? "Configuration was not saved.");
    } catch { setMessage("Administrator access or storage was unavailable. Current configuration was not replaced."); }
    finally { setBusy(false); }
  }
  async function saveLimit(){
    setBusy(true);setLimitMessage("");
    try{const result=await saveDailyLimit({revision:state.configuration.revision,limit:limit.trim()===""?null:Number(limit)});
      if(result.state){setState(result.state);setLimit(String(result.state.usage.limit));setLimitMessage("Daily limit saved. Today's existing attempts still count; the selected model is unchanged.");}
      else setLimitMessage(result.error??"Daily limit was not saved.");
    }catch{setLimitMessage("Save response unavailable. Refresh to check the persisted limit before retrying.");}finally{setBusy(false);}
  }
  async function reloadUsage(){setBusy(true);try{const next=await refreshUsage();setState(next);setLimit(String(next.usage.limit));setLimitMessage("Usage refreshed. No generation request was made.");}catch{setLimitMessage("Usage could not be refreshed. Reload to retry.");}finally{setBusy(false);}}
  return <div className="stack"><p role="status">{state.disabled ? "AI is emergency disabled." : state.approved ? "Free-only policy approved; application controls also apply." : "Live AI is not approved. Configuration saves do not enable generation."}</p><section className="card stack" aria-label="AI Configuration"><div><span className="eyebrow">ADMINISTRATION</span><h2>AI Configuration</h2></div>
    <div className="notice stack"><p><strong>Active gateway:</strong> OpenRouter</p><p><strong>Active model:</strong> {state.configuration.route?.model ?? "Unconfigured"}</p>
      <p><strong>Upstream provider:</strong> {state.configuration.route?.upstream ?? "Unconfigured"} ({state.configuration.route?.providerSlug})</p>
      <p><strong>Pricing:</strong> Free only · $0 input/output/request · no fallback</p><p><strong>Structured Outputs:</strong> Declared JSON Schema support; local validation is always enforced.</p>
      <p><strong>Requests today:</strong> {state.usage.used} / {state.usage.limit} used · {state.usage.remaining} remaining (UTC).</p></div>
    {state.configuration.route && <PrivacyDetails route={state.configuration.route}/>}
    {!!(state.active || state.pending) && <p className="notice">Active requests: {state.active}. Accepted assessments still needing correction: {state.pending}. Model changes may be blocked until these finish.</p>}
    <label>Search free models<input value={search} onChange={e=>setSearch(e.target.value)} disabled={busy}/></label>
    <label>Available free model<select aria-label="Available free model" value={selected} onChange={e=>{setSelected(e.target.value);setManual("");}} disabled={busy}>
      {!models.some(m=>m.id===selected) && <option value={selected}>{selected}</option>}
      {models.filter(m=>m.id===selected || `${m.id} ${m.name}`.toLowerCase().includes(search.toLowerCase())).map(m=><option key={m.id} value={m.id}>{m.name} — {m.id}</option>)}</select></label>
    <label>Manual model ID<input value={manual} placeholder="author/model:free" maxLength={150} onChange={e=>setManual(e.target.value)} disabled={busy}/></label>
    <label>Eligible upstream provider<select aria-label="Eligible upstream provider" value={provider} disabled={busy || !routes.length} onChange={e=>{setProvider(e.target.value);setPreview(routes.find(r=>r.providerSlug===e.target.value)??null);setAck(false);}}>
      {!routes.length && <option value={provider}>{provider}</option>}{routes.map(r=><option key={r.providerSlug} value={r.providerSlug}>{r.upstream} — {r.providerSlug}</option>)}</select></label>
    {preview && <><p className="fine-print">Selection: {preview.model} · Provider-default reasoning, including mandatory reasoning where required. Metadata validation does not test linguistic quality or guarantee a live model response.</p><PrivacyDetails route={preview}/></>}
    {changedPrivacy && <label className="checkbox"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/>
      I acknowledge this route&apos;s privacy and retention information for non-sensitive English practice.</label>}
    <div className="flex flex-wrap gap-4"><button className="button secondary" onClick={()=>void refresh()} disabled={busy}>Refresh available models</button>
      <button className="button" onClick={()=>void save()} disabled={busy}>{busy?"Checking configuration…":"Validate and Save Configuration"}</button></div>
    {message && <p role="status">{message}</p>}
    <p className="fine-print">Catalog reads and saves make no generation requests. Paid OpenAI stays disabled. Historical results remain immutable; switching is blocked when it would change pending accepted feedback or an active claim.</p>
  </section><section className="card stack" aria-label="AI Usage & Limits"><h2>AI Usage &amp; Limits</h2>
    <p className="fine-print">These counts cover OpenRouter generation attempts. Previous OpenAI accounting remains separate.</p>
    <p><strong>UTC accounting day:</strong> {state.usage.utc_day}</p>
    <p><strong>Today&apos;s generation attempts:</strong> {state.usage.used}</p><p><strong>Daily request limit:</strong> {state.usage.limit}</p>
    <p><strong>Remaining requests today:</strong> {state.usage.remaining}</p><p><strong>Lifetime generation attempts:</strong> {state.usage.lifetime}</p>
    <p><strong>Successful / failed attempts (lifetime):</strong> {state.usage.successful} / {state.usage.failed} · {state.usage.running} in progress</p>
    <p><strong>Successful / failed attempts today:</strong> {state.usage.today_successful} / {state.usage.today_failed}</p>
    <p><strong>Next daily reset (UTC):</strong> {state.usage.reset_at.replace("T"," ").replace("Z"," UTC")}</p>
    <p><strong>Pricing:</strong> Free only · zero-price route checked before generation · no paid fallback.</p>
    {state.usage.remaining<2 && <p className="notice">Fewer than two requests remain today. A new evaluation and correction need at least two requests; retries need additional requests. Saved work can continue after the UTC reset or a limit adjustment.</p>}
    <label>Daily OpenRouter generation limit<input type="number" min="0" max="1000" step="1" value={limit} onChange={e=>setLimit(e.target.value)} disabled={busy}/></label>
    <button className="button" onClick={()=>void saveLimit()} disabled={busy}>Save Daily Limit</button>
    <button className="button secondary" onClick={()=>void reloadUsage()} disabled={busy}>Refresh usage</button>
    {limitMessage && <p role="status">{limitMessage}</p>}
    <p className="fine-print">Use a whole number from 0 to 1000; zero pauses generation. All models and providers share this allowance. Failures, expired claims and explicit retries count. Decreasing the limit never removes recorded usage. This application limit does not guarantee OpenRouter availability or external rate limits.</p>
  </section></div>;
}
