import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { calculateProgress, recommendPlan } from "../src/features/progress/calculate.ts";
import { progressUiFixture } from "./helpers/progress-ui-fixture.mjs";

const require = createRequire(import.meta.url);
// Exercise the actual action/component with explicit offline dependencies,
// following the existing word-reviews rendering tests. Never contact a database.
function load(path, imports) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const exports = {};
  new Function("require", "exports", outputText)(name => {
    if (name === "react/jsx-runtime") return require(name);
    if (Object.hasOwn(imports, name)) return imports[name];
    throw new Error(`Unexpected offline adoption dependency: ${name}`);
  }, exports);
  return exports;
}

const endedPilot = { user_id: "synthetic-owner", cutoff_at: "2000-01-15T00:00:00Z", decision: null, time_manageable: null, evidence_sufficient: null };
function actionFixture({ pilot = endedPilot, denied = false, rpcError = null } = {}) {
  const calls = [], revalidated = [], owners = [];
  const supabase = { rpc: async (name, args) => { calls.push({ name, args }); return { error: rpcError }; } };
  const actions = load("../src/features/progress/actions.ts", {
    "next/cache": { revalidatePath: path => revalidated.push(path) },
    "@/lib/supabase/server": { requireLearner: async () => {
      if (denied) throw new Error("Authentication required");
      return { supabase, user: { id: "synthetic-owner" } };
    } },
    "@/lib/model": {},
    "./repository": { loadPilotState: async (client, owner) => {
      assert.equal(client, supabase); owners.push(owner); return { pilot };
    } },
  });
  return { ...actions, calls, revalidated, owners };
}

function renderControls(report, manageable, sufficient, { ready = true, pending = false, ended = true, pilot = endedPilot } = {}) {
  const { PilotControls } = load("../src/features/progress/controls.tsx", {
    react: { ...React, useTransition: () => [pending, () => { throw new Error("Rendering must not submit an action"); }] },
    "next/navigation": { useRouter: () => ({}) },
    "./actions": {},
    "./calculate": { recommendPlan },
    "@/lib/use-local-date": { useLocalDate: () => ready ? "2026-12-04" : null },
    "./progress.css": {},
  });
  return renderToStaticMarkup(React.createElement(PilotControls, {
    report, timezone: "Africa/Cairo", enabled: false, ended,
    pilot: pilot && { ...pilot, time_manageable: manageable, evidence_sufficient: sufficient },
  }));
}
function adoptDisabled(html) {
  const button = html.match(/<button\b([^>]*)>Adopt<\/button>/);
  assert.ok(button, "Adopt control must be present");
  return /\bdisabled=/.test(button[1]);
}

test("owner can adopt despite unmet numerical guidelines while the stay recommendation and disclosures remain", async () => {
  const { evidence } = progressUiFixture();
  // Use fully dated synthetic evidence here; unknown-date uncertainty is a
  // separate recommendation case and must keep its existing precedence.
  for (const word of evidence.words) if (!word.activity_date) word.activity_date = "2026-11-19";
  const report = calculateProgress(evidence, { throughDate: "2026-11-28", before: "2026-11-29T00:00:00Z" });
  assert.equal(recommendPlan(report, true, true), "stay");
  const html = renderControls(report, true, true);
  assert.equal(adoptDisabled(html), false);
  for (const text of ["Suggested next plan: stay at 2.", "The guidelines are advisory", "Small or late samples call for caution", "Review Results"]) assert.ok(html.includes(text), text);
  const fixture = actionFixture();
  assert.deepEqual(await fixture.decideLearningPlan("adopt", "Africa/Cairo", true, true), { saved: true });
  assert.deepEqual(fixture.calls, [{ name: "decide_learning_plan", args: { p_decision: "adopt", p_timezone: "Africa/Cairo", p_manageable: true, p_sufficient: true } }]);
  assert.deepEqual(fixture.owners, ["synthetic-owner"]);
  assert.deepEqual(fixture.revalidated, ["/progress", "/", "/session"]);
});

test("N/A numerical evidence keeps its review recommendation without vetoing an explicit owner choice", () => {
  const report = calculateProgress({ words: [], sessions: [], obligations: [], attempts: [], productions: [], feedback: [], reveals: [], recalls: [], workflows: [], assessments: [] }, { throughDate: "2026-11-28", before: "2026-11-29T00:00:00Z" });
  assert.equal(recommendPlan(report, true, true), "review");
  const html = renderControls(report, true, true);
  assert.equal(adoptDisabled(html), false);
  assert.ok(html.includes("Review Results: evidence or time judgment remains uncertain."));
});

test("adoption still requires explicit affirmative owner judgments in the UI and server action", async () => {
  const { report } = progressUiFixture();
  for (const [manageable, sufficient] of [[null, true], [true, null], [false, true], [true, false], [false, false]]) {
    assert.equal(adoptDisabled(renderControls(report, manageable, sufficient)), true);
    const fixture = actionFixture();
    assert.ok((await fixture.decideLearningPlan("adopt", "Africa/Cairo", manageable, sufficient)).error);
    assert.deepEqual(fixture.calls, []);
  }
  const stay = actionFixture();
  assert.deepEqual(await stay.decideLearningPlan("stay", "Africa/Cairo", false, false), { saved: true });
  assert.equal(stay.calls[0].args.p_decision, "stay");
});

test("completed-pilot, authentication and valid explicit-choice gates remain", async () => {
  for (const pilot of [null, { ...endedPilot, cutoff_at: "2999-01-15T00:00:00Z" }]) {
    const fixture = actionFixture({ pilot });
    assert.deepEqual(await fixture.decideLearningPlan("adopt", "UTC", true, true), { error: "A completed pilot is required." });
    assert.deepEqual(fixture.calls, []);
  }
  const anonymous = actionFixture({ denied: true });
  await assert.rejects(anonymous.decideLearningPlan("adopt", "UTC", true, true), /Authentication required/);
  assert.deepEqual(anonymous.calls, []);
  for (const [decision, timezone] of [["automatic", "UTC"], ["adopt", "invalid/timezone"]]) {
    const fixture = actionFixture();
    assert.ok((await fixture.decideLearningPlan(decision, timezone, true, true)).error);
    assert.deepEqual(fixture.calls, []);
  }
});

test("RPC conflicts remain errors without success revalidation or alternate writes", async () => {
  const fixture = actionFixture({ rpcError: { code: "23514" } });
  assert.match((await fixture.decideLearningPlan("adopt", "UTC", true, true)).error, /conflicting choice/);
  assert.equal(fixture.calls.length, 1);
  assert.deepEqual(fixture.revalidated, []);
});

test("readiness, pending requests, unfinished pilots and immutable saved decisions retain their UI gates", () => {
  const { report } = progressUiFixture();
  for (const options of [{ ready: false }, { pending: true }]) assert.equal(adoptDisabled(renderControls(report, true, true, options)), true);
  assert.ok(!renderControls(report, true, true, { ended: false }).includes(">Adopt</button>"));
  assert.ok(!renderControls(report, true, true, { pilot: null }).includes(">Adopt</button>"));
  const saved = renderControls(report, true, true, { pilot: { ...endedPilot, decision: "adopt", previous_words: 2, next_words: 3, decision_date: "2026-12-04", decision_timezone: "Africa/Cairo", effective_date: "2026-12-05" } });
  assert.ok(saved.includes("Saved choice: Adopt 3 words"));
  assert.ok(saved.includes("effective 2026-12-05"));
  assert.ok(!saved.includes(">Adopt</button>"));
});
