import test from "node:test";
import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { createServer } from "node:net";
import { chromium, expect as baseExpect } from "@playwright/test";
import { disposableCoachStack } from "../helpers/disposable-coach-stack.mjs";
import { learningLearner } from "../helpers/learning-fixtures.mjs";
import { INITIAL_ROUTE } from "../../src/features/admin/configuration.ts";

const execute=promisify(execFile), origin="http://localhost:3002", expect=baseExpect.configure({timeout:15000});
test("owner-only Admin switches free routes persistently without generation, including authenticated HTTP authorization",{timeout:360000},async t=>{
  const stack=await disposableCoachStack(t);
  const owner=await learningLearner(stack);
  const literal=value=>"'"+String(value).replaceAll("'","''")+"'";
  const ack=[INITIAL_ROUTE.model,INITIAL_ROUTE.providerSlug,INITIAL_ROUTE.privacy.category,INITIAL_ROUTE.privacy.policy_url,INITIAL_ROUTE.privacy.terms_url];
  await stack.sql(`update coach_private.configuration set mock_enabled=false where owner_id='${owner.user}';`);
  let server,browser,logs="";
  t.after(async()=>{await browser?.close();await stop();});
  async function stop(){if(server && server.exitCode===null){if(process.platform==="win32")await execute("taskkill",["/pid",String(server.pid),"/t","/f"],{windowsHide:true});else server.kill("SIGTERM");await new Promise(ok=>{if(server.exitCode!==null)ok();else server.once("exit",ok);});}}
  async function start(){
    const probe=createServer();await new Promise((ok,fail)=>{probe.once("error",fail);probe.listen(3002,"localhost",ok);});await new Promise(ok=>probe.close(ok));
    const env={...stack.env,COACH_PILOT_OWNER:owner.user,COACH_ADMIN_TEST_CONTAINER:`supabase_db_${stack.projectId}`,COACH_ADMIN_METADATA_FIXTURE:stack.fixtureId};
    for(const key of ["OPENAI_API_KEY","OPENROUTER_API_KEY","COACH_LOCAL_LIVE_ENABLED"])delete env[key];
    server=spawn(process.execPath,[resolve("node_modules/next/dist/bin/next"),"dev","--hostname","localhost","--port","3002"],{env,windowsHide:true,stdio:["ignore","pipe","pipe"]});
    server.stdout.on("data",d=>logs=(logs+d).slice(-10000));server.stderr.on("data",d=>logs=(logs+d).slice(-10000));
    for(let i=0;i<100;i++){if(server.exitCode!==null)throw new Error("Disposable Next server exited");try{if((await fetch(origin+"/login",{signal:AbortSignal.timeout(2000)})).ok)return;}catch{}await new Promise(ok=>setTimeout(ok,200));}
    throw new Error("Disposable Next server unavailable");
  }
  await start();
  browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL??(process.platform==="win32"?"msedge":undefined)});
  const context=await browser.newContext({baseURL:origin}); const page=await context.newPage();
  async function signIn(page,a){await page.goto(origin+"/login");await page.getByLabel("Email address").fill(a.email);await page.getByLabel("Password",{exact:true}).fill(a.password);await page.getByRole("button",{name:"Sign in →",exact:true}).click();await expect(page.getByRole("heading",{name:/Small steps/})).toBeVisible();}
  const anon=await browser.newContext({baseURL:origin});const anonPage=await anon.newPage();
  await anonPage.goto(origin+"/admin");await expect(anonPage.getByRole("heading",{name:"Welcome back."})).toBeVisible();
  await signIn(page,owner);await expect(page.getByRole("link",{name:"Admin",exact:true})).toBeVisible();
  // Use Next's built-in development testing API to hold dynamic data while
  // asserting that the destination's own loading UI commits during navigation.
  await page.evaluate(()=>{document.cookie='next-instant-navigation-testing=[0]; Path=/';});
  try{
    await page.getByRole("link",{name:"Admin",exact:true}).click();
    await expect.poll(async()=>new URL(page.url()).pathname).toBe("/admin");
    await expect(page.getByText("Opening administration…",{exact:true})).toBeVisible();
    await expect(page.getByRole("heading",{name:"Administration",exact:true})).toHaveCount(0);
  }finally{await page.evaluate(()=>{document.cookie='next-instant-navigation-testing=; Path=/; Max-Age=0';});}
  await expect(page.getByRole("heading",{name:"Administration",exact:true})).toBeVisible();
  const activeModel=page.locator("p").filter({hasText:"Active model:"});
  await expect(activeModel).toContainText("Unconfigured");
  const initial=JSON.parse(await stack.sql(`select public.coach_configuration_read('${owner.user}','${stack.targetId}');`));
  assert.equal(initial.live_approved,false);assert.equal(initial.mock_enabled,false);assert.equal(initial.configuration.route,null);
  await stack.sql(`set role service_role;select coach_configuration_save_route('${owner.user}','${stack.targetId}','${initial.configuration.revision}',${literal(JSON.stringify(INITIAL_ROUTE))}::jsonb,${literal(JSON.stringify(ack))}::jsonb);`);
  await page.reload();
  await expect(activeModel).toContainText("baidu/ernie-5.5-flash-preview:free");
  const calls=async()=>Number((await stack.sql("select count(*) from coach_calls;")).trim());
  const config=async()=>JSON.parse((await stack.sql(`select public.coach_configuration_read('${owner.user}','${stack.targetId}')->'configuration';`)).trim()||"null");
  assert.equal(await calls(),0);
  const limits=page.getByRole("region",{name:"AI Usage & Limits",exact:true});
  await expect(limits.getByLabel("Daily OpenRouter generation limit")).toHaveValue("20");
  await limits.getByLabel("Daily OpenRouter generation limit").fill("3");
  const limitPost=page.waitForRequest(r=>r.method()==="POST"&&!!r.headers()["next-action"]&&r.postData()?.includes('"limit":3'));
  await limits.getByRole("button",{name:"Save Daily Limit",exact:true}).click();const limitRequest=await limitPost;
  const replayLimit={method:"POST",headers:{"next-action":limitRequest.headers()["next-action"],"content-type":limitRequest.headers()["content-type"],origin},data:limitRequest.postData()};
  await expect(limits.getByRole("status")).toContainText("Daily limit saved");
  const beforeModel=await config();assert.equal(beforeModel.daily_request_limit,3);
  await limits.getByLabel("Daily OpenRouter generation limit").fill("1.5");await limits.getByRole("button",{name:"Save Daily Limit",exact:true}).click();await expect(limits.getByRole("status")).toContainText("whole number");assert.deepEqual(await config(),beforeModel);
  await page.getByLabel("Search free models",{exact:true}).fill("english-alt");
  await expect(page.getByLabel("Available free model",{exact:true})).toContainText("fixture/english-alt:free");
  await page.getByLabel("Available free model",{exact:true}).selectOption("fixture/english-alt:free");
  await expect(page.getByLabel("Eligible upstream provider",{exact:true})).toContainText("fixture/second");
  await page.getByLabel("Eligible upstream provider",{exact:true}).selectOption("fixture/second");
  const button=page.getByRole("button",{name:"Validate and Save Configuration",exact:true});
  const modelStatus=page.getByRole("region",{name:"AI Configuration",exact:true}).getByRole("status");
  await button.click();await expect(modelStatus).toContainText("acknowledge");assert.deepEqual(await config(),beforeModel);
  await page.getByRole("checkbox").check();
  const posted=page.waitForRequest(r=>r.method()==="POST"&&!!r.headers()["next-action"]&&r.postData()?.includes("fixture/second"));
  await button.click();const request=await posted;
  const replay={method:"POST",headers:{"next-action":request.headers()["next-action"],"content-type":request.headers()["content-type"],origin},data:request.postData()};
  await expect(modelStatus).toContainText("Configuration saved");
  const saved=await config();assert.equal(saved.route.provider,"openrouter/fixture/second");assert.equal(saved.daily_request_limit,3);assert.equal(await calls(),0);
  await page.reload();await expect(activeModel).toContainText("fixture/english-alt:free");
  await page.goto("about:blank");await stop();await start();await page.goto(origin+"/admin");await expect(activeModel).toContainText("fixture/english-alt:free");
  await expect(limits.getByLabel("Daily OpenRouter generation limit")).toHaveValue("3");
  assert.deepEqual(await config(),saved);
  await page.getByLabel("Manual model ID",{exact:true}).fill("fixture/paid-model");
  await button.click();await expect(modelStatus).toContainText("explicit model ID ending in :free");assert.deepEqual(await config(),saved);
  await page.getByRole("button",{name:"Refresh available models",exact:true}).click();await expect(modelStatus).toContainText("No generation request");assert.equal(await calls(),0);
  await limits.getByRole("button",{name:"Refresh usage",exact:true}).click();await expect(limits.getByRole("status")).toContainText("No generation request");assert.deepEqual(await config(),saved);
  const denied=await anon.request.fetch(origin+"/admin",replay);assert.ok(denied.status()>=300 || !(await denied.text()).includes("Configuration saved"));assert.deepEqual(await config(),saved);
  const other=await learningLearner(stack);const foreign=await browser.newContext({baseURL:origin});const foreignPage=await foreign.newPage();await signIn(foreignPage,other);
  await expect(foreignPage.getByRole("link",{name:"Admin",exact:true})).toHaveCount(0);
  await foreignPage.goto(origin+"/admin");await expect(foreignPage.getByRole("heading",{name:"Administration",exact:true})).toHaveCount(0);
  const response=await foreign.request.fetch(origin+"/admin",replay);assert.ok(response.status()>=400);assert.deepEqual(await config(),saved);assert.equal(await calls(),0);
  for(const client of [anon,foreign]){const r=await client.request.fetch(origin+"/admin",replayLimit);assert.ok(r.status()>=300||!(await r.text()).includes("Daily limit saved"));assert.deepEqual(await config(),saved);}
  await stack.sql(`set role service_role;select coach_emergency_disable('${owner.user}','${stack.targetId}');`);
  await page.reload();await expect(page.getByText(/emergency disable/i)).toBeVisible();
  await limits.getByLabel("Daily OpenRouter generation limit").fill("5");await limits.getByRole("button",{name:"Save Daily Limit",exact:true}).click();
  await expect(limits.getByRole("status")).toContainText("emergency disable");assert.equal((await config()).daily_request_limit,3);assert.equal(await calls(),0);
  // Reads/catalog actions have the same authorization boundary as writes.
  await context.close();await anon.close();await foreign.close();
});
