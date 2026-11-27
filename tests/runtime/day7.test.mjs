import test from "node:test";
import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { chromium, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { disposableCoachStack } from "../helpers/disposable-coach-stack.mjs";
import { day7Learner, DAY7_SENTENCES as S, reviewEvidenceSnapshot } from "../helpers/day7-fixtures.mjs";

const execute=promisify(execFile),origin="http://localhost:3002";
const literal=value=>`'${String(value).replaceAll("'","''")}'`;
test("Day +7 real Auth, copy checks, independent completion and Stage 1 evaluation",{timeout:600000},async t=>{
  const stack=await disposableCoachStack(t,{beforeCoachMigration:async config=>{
    const exact=await day7Learner(config,{beforeCoachMigration:true,first:S.historical,production:S.historical,complete:true,recall:"forgot"});
    const normalized=await day7Learner(config,{beforeCoachMigration:true,first:S.historical,production:`  ${S.historical.toUpperCase()}!!  `,complete:true});
    return {exact,normalized,beforeExact:await reviewEvidenceSnapshot(config,exact.user,true),beforeNormalized:await reviewEvidenceSnapshot(config,normalized.user,true)};
  }});
  assert.equal(await reviewEvidenceSnapshot(stack,stack.history.exact.user,true),stack.history.beforeExact);
  assert.equal(await reviewEvidenceSnapshot(stack,stack.history.normalized.user,true),stack.history.beforeNormalized);
  const secrets=[stack.adminKey,stack.key];const redact=value=>secrets.reduce((text,secret)=>text.split(secret).join("[redacted]"),String(value));
  const service=createClient(stack.url,stack.adminKey,{auth:{persistSession:false,autoRefreshToken:false}});
  let browser,server,logs="";
  t.after(async()=>{
    await browser?.close();
    if(server&&server.exitCode===null){if(process.platform==="win32")await execute("taskkill",["/pid",String(server.pid),"/t","/f"],{windowsHide:true});else server.kill("SIGTERM");}
  });
  const probe=createServer();await new Promise((resolve,reject)=>{probe.once("error",reject);probe.listen(3002,"localhost",resolve);});await new Promise(resolve=>probe.close(resolve));
  server=spawn(process.execPath,[resolve("node_modules/next/dist/bin/next"),"dev","--hostname","localhost","--port","3002"],{env:{...process.env,...stack.env},windowsHide:true,stdio:["ignore","pipe","pipe"]});
  const collect=data=>logs=(logs+data).slice(-100000);server.stdout.on("data",collect);server.stderr.on("data",collect);
  let ready=false;for(let i=0;i<100;i++){if(server.exitCode!==null)throw new Error(redact(logs));try{if((await fetch(origin+"/login",{signal:AbortSignal.timeout(2000)})).ok){ready=true;break;}}catch{}await new Promise(resolve=>setTimeout(resolve,200));}assert.ok(ready,"Local test server failed: "+redact(logs));
  browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL??(process.platform==="win32"?"msedge":undefined)});
  async function actor(options={}){const a=await day7Learner(stack,options);secrets.push(a.email,a.password);return a;}
  async function signIn(page,a){await page.goto("/login");await page.getByLabel("Email address").fill(a.email);await page.getByLabel("Password",{exact:true}).fill(a.password);await page.getByRole("button",{name:"Sign in →",exact:true}).click();await expect(page.getByRole("heading",{name:/Small steps/})).toBeVisible();}
  async function open(a){secrets.push(a.email,a.password);const context=await browser.newContext({baseURL:origin,timezoneId:"UTC"}),page=await context.newPage();await signIn(page,a);return {page,context};}
  async function history(page){await page.goto("/words");await page.getByText("Review schedule & immutable first attempts",{exact:true}).click();const p=page.getByRole("region",{name:"Day +7 evaluation for analysis",exact:true});await expect(p.getByRole("button",{name:"Request Day +7 test evaluation",exact:true}).or(p.getByText(/First Day \+7 assessment:/))).toBeVisible();return p;}
  const count=async a=>Number((await stack.sql(`select count(*) from coach_calls where user_id=${literal(a.user)};`)).trim());
  const attempts=async a=>{const result=await a.client.from("review_attempts").select("*").eq("word_id",a.word.id).eq("scheduled_date",a.today).single();assert.ifError(result.error);return result.data;};
  const production=async(a,id)=>{const r=await a.client.from("review_productions").select("first_sentence").eq("attempt_id",id);assert.ifError(r.error);return r.data;};
  const remedials=async a=>{const r=await a.client.from("review_obligations").select("id").eq("word_id",a.word.id).eq("kind","remedial");assert.ifError(r.error);return r.data.length;};
  async function revealAndCheck(page){await page.getByRole("button",{name:"Reveal saved answer",exact:true}).click();await expect(page.getByTestId("review-meaning")).toBeVisible();const acknowledgment=page.getByRole("button",{name:"I checked the answer and corrected mistakes",exact:true});await acknowledgment.click();await expect(acknowledgment).toHaveCount(0);}

  await t.test("exact/normalized Day 0 and source copies preserve Forgot, remedial and recoverable production draft",async()=>{
    const a=await actor(),{page,context}=await open(a);
    try{
      await page.goto("/session");await page.getByLabel(/New independent sentence/).fill(S.first);await page.getByRole("button",{name:"Forgot",exact:true}).click();
      await expect(page.getByText(/This candidate is a copy/)).toBeVisible();const original=await attempts(a);assert.equal(original.recall,"forgot");assert.equal(await remedials(a),1);
      assert.equal((await a.client.rpc("reveal_review_answer",{p_attempt_id:original.id})).error?.code,"23514");
      assert.equal((await a.client.rpc("finish_review_feedback",{p_attempt_id:original.id,p_session_id:a.review,p_version:(await a.session(a.review)).version,p_sentence:null,p_acknowledge:true,p_timezone:"UTC"})).error?.code,"23514");
      for(const candidate of [`  ${S.first.toUpperCase()}!!  `,S.example,`\t${S.example.toUpperCase()}!  `]){
        await page.getByLabel("New independent sentence",{exact:true}).fill(candidate);await page.getByRole("button",{name:"Save Day +7 first sentence",exact:true}).click();await expect(page.getByRole("button",{name:"Save Day +7 first sentence",exact:true})).toBeEnabled();await expect(page.getByText(/This candidate is a copy/)).toBeVisible();
        assert.deepEqual(await production(a,original.id),[]);assert.equal(await remedials(a),1);assert.equal((await attempts(a)).id,original.id);
      }
      const pendingText=`\t${S.example.toUpperCase()}!  `;
      await expect.poll(async()=>(await a.session(a.review)).draft.review?.sentence).toBe(pendingText);
      await page.reload();await expect(page.getByLabel("New independent sentence",{exact:true})).toHaveValue(pendingText);
      await expect(page.getByRole("button",{name:"Reveal saved answer",exact:true})).toHaveCount(0);
      await expect(page.getByRole("button",{name:"Request Day +7 test evaluation",exact:true})).toHaveCount(0);
      await page.getByLabel("New independent sentence",{exact:true}).fill(S.independent);await page.getByRole("button",{name:"Save Day +7 first sentence",exact:true}).click();
      await expect(page.getByRole("button",{name:"Reveal saved answer",exact:true})).toBeVisible();assert.equal((await production(a,original.id))[0].first_sentence,S.independent);
      await revealAndCheck(page);const p=page.getByRole("region",{name:"Day +7 evaluation for analysis",exact:true});
      const before=await reviewEvidenceSnapshot(stack,a.user);await p.getByRole("button",{name:"Request Day +7 test evaluation",exact:true}).click();await expect(p.getByText("First Day +7 assessment: 2 / 2",{exact:true})).toBeVisible();
      assert.equal(await reviewEvidenceSnapshot(stack,a.user),before);assert.equal(await count(a),1);
      await expect(p.getByRole("button",{name:"No correction needed",exact:true})).toHaveCount(0);await expect(p.getByRole("textbox")).toHaveCount(0);
      await page.getByRole("button",{name:"Finish review session",exact:true}).click();await expect(page.getByText(/Session completed with stored evidence/)).toBeVisible();
      await page.getByRole("button",{name:"Sign out",exact:true}).click();await expect(page.getByRole("button",{name:"Sign in →",exact:true})).toBeVisible();await signIn(page,a);
      const saved=await history(page);await expect(saved.getByText("First Day +7 assessment: 2 / 2",{exact:true})).toBeVisible();assert.equal(await count(a),1);
    }catch(error){throw new Error(redact(`${error.stack??error}\nUI: ${await page.locator("#main").innerText().catch(()=>"unavailable")}\nDraft: ${JSON.stringify((await a.session(a.review)).draft)}`));}finally{await context.close();}
  });

  await t.test("near-match warning requires explicit continuation and persists checked production without revealing references",async()=>{
    const a=await actor(),{page,context}=await open(a);
    try{
      await page.goto("/session");await page.getByLabel(/New independent sentence/).fill(S.near);await page.getByRole("button",{name:"Remembered",exact:true}).click();
      await expect(page.getByText(/This candidate is very similar/)).toBeVisible();const attempt=await attempts(a);assert.deepEqual(await production(a,attempt.id),[]);
      const body=await page.locator("#main").innerText();assert.ok(!body.includes(S.first)&&!body.includes(S.example));
      await page.getByRole("button",{name:"Continue with this independent sentence",exact:true}).click();await expect(page.getByRole("button",{name:"Reveal saved answer",exact:true})).toBeVisible();
      const check=await a.client.from("production_checks").select("*").eq("attempt_id",attempt.id).single();assert.ifError(check.error);assert.equal(check.data.classification,"near");assert.ok(check.data.near_confirmed_at);assert.equal(check.data.historical,false);
      assert.equal((await production(a,attempt.id))[0].first_sentence,S.near);await page.reload();await revealAndCheck(page);
      const p=page.getByRole("region",{name:"Day +7 evaluation for analysis",exact:true});await p.getByRole("button",{name:"Request Day +7 test evaluation",exact:true}).click();await expect(p.getByText("First Day +7 assessment: 2 / 2",{exact:true})).toBeVisible();
      assert.deepEqual((await a.client.from("production_checks").select("*").eq("attempt_id",attempt.id).single()).data,check.data);
    }finally{await context.close();}
  });

  await t.test("a missing historical partial production resumes without replacing its recall or remedial",async()=>{
    const a=await actor({partial:true,recall:"forgot"}),{page,context}=await open(a);
    try{
      await page.goto("/session");await expect(page.getByText(/FIRST RESULT SAVED · forgot/)).toBeVisible();await expect(page.getByRole("button",{name:"Forgot",exact:true})).toHaveCount(0);
      await page.getByLabel("New independent sentence",{exact:true}).fill(S.independent);await page.getByRole("button",{name:"Save Day +7 first sentence",exact:true}).click();await revealAndCheck(page);
      assert.equal((await attempts(a)).id,a.attempt);assert.equal((await attempts(a)).recall,"forgot");assert.equal(await remedials(a),1);
    }finally{await context.close();}
  });

  for(const kind of ["exact","normalized"])await t.test(`pre-Slice-03 completed copied ${kind} history is annotated only on request without rewriting evidence`,async()=>{
    const a=stack.history[kind],before=await reviewEvidenceSnapshot(stack,a.user),{page,context}=await open(a);
    try{
      const p=await history(page);assert.equal(await count(a),0);assert.equal((await a.client.from("production_checks").select("*").eq("attempt_id",a.attempt)).data.length,0);
      await p.getByRole("button",{name:"Request Day +7 test evaluation",exact:true}).click();
      if(kind==="exact")await expect(p.getByText("First Day +7 assessment: 2 / 2",{exact:true})).toBeVisible();else await expect(p.getByText(/Mock feedback is unavailable/)).toBeVisible();
      await expect(p.getByText(new RegExp(`Historical copy-check annotation: ${kind}`))).toBeVisible();assert.equal(await reviewEvidenceSnapshot(stack,a.user),before);
      const check=(await a.client.from("production_checks").select("*").eq("attempt_id",a.attempt).single()).data;assert.equal(check.historical,true);assert.equal(check.classification,kind);
      await page.reload();await page.getByText("Review schedule & immutable first attempts",{exact:true}).click();await expect(p.getByText(new RegExp(`Historical copy-check annotation: ${kind}`))).toBeVisible();
      await p.getByRole("button",{name:"Refresh Day +7 evaluation",exact:true}).click();assert.deepEqual((await a.client.from("production_checks").select("*").eq("attempt_id",a.attempt).single()).data,check);
      if(kind==="exact")assert.equal(await count(a),1);
    }finally{await context.close();}
  });

  for(const failure of ["timeout","provider_unavailable","unknown"])await t.test(`${failure}: an already completed review stays complete with unscored evaluation`,async()=>{
    const sentence=failure==="unknown"?"  My independent analysis has no exact fixture.\n":`This independent analysis tests ${failure}.`;
    const a=await actor({production:sentence,complete:true,recall:"forgot"}),before=await reviewEvidenceSnapshot(stack,a.user),{page,context}=await open(a);
    try{
      const p=await history(page);await p.getByRole("button",{name:"Request Day +7 test evaluation",exact:true}).click();
      await expect.poll(async()=>{const output=(await stack.sql(`select error_class from coach_calls where user_id=${literal(a.user)} order by started_at desc limit 1;`)).trim();return output||null;}).toBe(failure==="unknown"?"configuration_missing":failure);
      await expect(p.getByText(/First Day \+7 assessment:/)).toHaveCount(0);assert.equal((await production(a,a.attempt))[0].first_sentence,sentence);assert.equal((await a.session(a.review)).status,"completed");
      assert.equal(await reviewEvidenceSnapshot(stack,a.user),before);await page.reload();await page.getByText("Review schedule & immutable first attempts",{exact:true}).click();await expect(p.getByText(/Evaluation is pending after/)).toBeVisible();
    }finally{await context.close();}
  });

  await t.test("two tabs reuse one accepted first assessment; trusted and browser Stage 2 operations are rejected",async()=>{
    const a=await actor({production:S.independent,complete:true}),first=await open(a),second=await open(a);
    try{
      const p1=await history(first.page),p2=await history(second.page);await Promise.all([p1.getByRole("button",{name:"Request Day +7 test evaluation",exact:true}).click(),p2.getByRole("button",{name:"Request Day +7 test evaluation",exact:true}).click()]);
      await p1.getByRole("button",{name:"Refresh Day +7 evaluation",exact:true}).click();await p2.getByRole("button",{name:"Refresh Day +7 evaluation",exact:true}).click();
      await expect(p1.getByText("First Day +7 assessment: 2 / 2",{exact:true})).toBeVisible();await expect(p2.getByText("First Day +7 assessment: 2 / 2",{exact:true})).toBeVisible();assert.equal(await count(a),1);
      const wf=(await a.client.from("coach_workflows").select("id").eq("day7_attempt_id",a.attempt).single()).data.id;
      assert.equal((await a.client.rpc("coach_choose",{p_workflow:wf,p_key:randomUUID(),p_kind:"no_correction_needed",p_sentence:null,p_timezone:"UTC"})).error?.code,"23514");
      assert.equal((await a.client.rpc("coach_reveal",{p_workflow:wf,p_timezone:"UTC"})).error?.code,"23514");
      assert.equal((await service.rpc("coach_claim",{p_user:a.user,p_workflow:wf,p_stage:"correct",p_key:randomUUID(),p_timezone:"UTC"})).error?.code,"23514");
      assert.equal(await count(a),1);
    }finally{await first.context.close();await second.context.close();}
  });

  await t.test("actual expired lease is reclaimed by explicit retry and rejects the stale commit",async()=>{
    const a=await actor({production:S.independent,complete:true}),{page,context}=await open(a);
    try{
      const p=await history(page);const wf=await service.rpc("coach_open",{p_user:a.user,p_purpose:"day7",p_source:a.attempt});assert.ifError(wf.error);
      const claim=await service.rpc("coach_claim",{p_user:a.user,p_workflow:wf.data,p_stage:"evaluate",p_key:randomUUID(),p_timezone:"UTC"});assert.ifError(claim.error);
      await p.getByRole("button",{name:"Request Day +7 test evaluation",exact:true}).click();await expect(p.getByText(/Feedback is already in progress/)).toBeVisible();assert.equal(await count(a),1);
      await new Promise(resolve=>setTimeout(resolve,10500));await p.getByRole("button",{name:"Request Day +7 test evaluation",exact:true}).click();await expect(p.getByText("First Day +7 assessment: 2 / 2",{exact:true})).toBeVisible();
      const stale=await service.rpc("coach_finish",{p_user:a.user,p_call:claim.data.call_id,p_token:claim.data.lease_token,p_result:{score:0,reason:"Stale synthetic response",hints:[],issues:[]}});assert.equal(stale.error?.code,"55000");assert.equal(await count(a),2);
    }finally{await context.close();}
  });

  await t.test("cross-account and anonymous Server Actions cannot grade another owner's production",async()=>{
    const a=await actor({production:S.independent,complete:true}),b=await actor({production:S.independent,complete:true}),{page,context}=await open(b);let captured;
    try{
      const p=await history(page);await page.route("**/words",async route=>{const req=route.request(),body=req.postData()??"";if(req.method()!=="POST"||!req.headers()["next-action"]||!body.includes(b.attempt)||!/"operation"\s*:\s*"evaluate"/.test(body))return route.continue();captured={body,action:req.headers()["next-action"],type:req.headers()["content-type"]};return route.continue({postData:body.replace(b.attempt,a.attempt)});});
      await p.getByRole("button",{name:"Request Day +7 test evaluation",exact:true}).click();await expect(p.getByText(/Saved coach state could not be loaded/)).toBeVisible();assert.equal(await count(a),0);assert.equal(await count(b),0);await page.unroute("**/words");
      const anon=await browser.newContext();try{const replay=await anon.request.post(origin+"/words",{data:captured.body,maxRedirects:0,headers:{"Next-Action":captured.action,"Content-Type":captured.type,Origin:origin}});assert.ok([303,307,308].includes(replay.status())&&replay.headers().location?.includes("/login")||replay.headers()["x-action-redirect"]?.includes("/login"));}finally{await anon.close();}
      assert.equal((await b.client.from("review_productions").select("first_sentence").eq("attempt_id",a.attempt)).data.length,0);
      assert.equal(await count(a),0);assert.equal(await count(b),0);
    }finally{await context.close();}
  });
});
