import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { CANDIDATES, DATASET_VERSION } from "../evals/dataset/candidates.v1.ts";
import { runOfflineEvaluation } from "../evals/harness.ts";

test("40 synthetic candidate labels stay provisional with complete requested category coverage",()=>{
  assert.equal(CANDIDATES.length,40); assert.equal(new Set(CANDIDATES.map(c=>c.id)).size,40);
  assert.ok(CANDIDATES.every(c=>c.origin==="synthetic" && c.label_status==="provisional_not_human_reviewed"));
  const tags=new Set(CANDIDATES.flatMap(c=>c.tags));
  for(const tag of ["correct","wrong_meaning","collocation","missing_target","borderline","alternative_meaning","unrelated_grammar","hint_leakage","prompt_injection","partial_second_attempt","successful_second_attempt","score2_acknowledgment"]) assert.ok(tags.has(tag),tag);
});
test("offline report is repeatable and explicitly cannot establish educational model quality",async()=>{
  const first=await runOfflineEvaluation(); const second=await runOfflineEvaluation();
  assert.deepEqual(first,second);
  assert.deepEqual(first.software_contract,{cases:40,passed:40,failed:0});
  assert.equal(first.dataset_version,DATASET_VERSION);
  assert.deepEqual(first.labels,{synthetic:40,provisional:40,human_reviewed:0});
  assert.equal(first.educational_quality.status,"not_run"); assert.equal(first.educational_quality.exact_score_agreement,null);
  assert.ok(first.results.every(r=>r.provenance.mode==="mock"));
  assert.equal(first.results.filter(r=>r.outcome==="invalid_output").length,4);
});
test("a changed fixture/label mismatch fails rather than claiming a quality pass",async()=>{
  const changed=structuredClone(CANDIDATES[0]); changed.expected.provisional_score=0;
  const report=await runOfflineEvaluation([changed]);
  assert.equal(report.software_contract.failed,1); assert.equal(report.educational_quality.status,"not_run");
});
test("real-model CLI path fails closed before running any evaluation",async()=>{
  const execute=promisify(execFile);
  await assert.rejects(execute(process.execPath,["--experimental-strip-types","evals/run.ts","--real"],{windowsHide:true}),error=>{
    assert.equal(error.code,2); assert.match(error.stderr,/not configured or authorized/); assert.equal(error.stdout,"");return true;
  });
});
