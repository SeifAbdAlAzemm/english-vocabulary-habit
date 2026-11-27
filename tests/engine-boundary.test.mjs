import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { resolve, dirname, relative } from "node:path";
import ts from "typescript";

const root=resolve("src/features/coach/engine");
const pureComparison=resolve("src/lib/production-comparison.ts");
const inside=path=>path===root || (!relative(root,path).startsWith("..") && !relative(root,path).startsWith("/"));
function inspect(path,source) {
  const file=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
  const violations=[]; const imports=[];
  function dependency(specifier) {
    if(!ts.isStringLiteral(specifier)) {violations.push("nonliteral dependency");return;}
    const name=specifier.text;
    if(!name.startsWith(".")) {violations.push(`external dependency: ${name}`);return;}
    const target=resolve(dirname(path),name);
    if(!inside(target) && target!==pureComparison) violations.push(`application dependency: ${name}`);
    else imports.push(target);
  }
  function visit(node) {
    if((ts.isImportDeclaration(node)||ts.isExportDeclaration(node)) && node.moduleSpecifier) dependency(node.moduleSpecifier);
    if(ts.isImportEqualsDeclaration(node)) violations.push("import assignment");
    if(ts.isCallExpression(node) && (node.expression.kind===ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && ["require","eval","Function"].includes(node.expression.text)))) violations.push("dynamic dependency or execution");
    if(ts.isIdentifier(node) && ["process","fetch","XMLHttpRequest","WebSocket","user_id","session_id","word_id","workflow_id","attempt_id","email"].includes(node.text)) violations.push(`forbidden capability or application field: ${node.text}`);
    ts.forEachChild(node,visit);
  }
  visit(file); return {violations,imports};
}
test("engine and its transitive pure comparator have no Next/Supabase/UI/auth/network dependencies",async()=>{
  const pending=[root]; const files=[];
  while(pending.length) for(const entry of await readdir(pending.pop(),{withFileTypes:true})) {
    const path=resolve(entry.parentPath??root,entry.name);
    if(entry.isDirectory()) pending.push(path); else if(path.endsWith(".ts")) files.push(path);
  }
  files.push(pureComparison);
  const checked=new Set();
  while(files.length) {
    const path=files.pop(); if(checked.has(path)) continue; checked.add(path);
    const result=inspect(path,await readFile(path,"utf8"));
    assert.deepEqual(result.violations,[],relative(process.cwd(),path));
    files.push(...result.imports);
  }
  assert.ok(checked.size>=10);
});
test("boundary guard rejects forbidden imports, re-exports and indirect capabilities",()=>{
  for(const source of ['import x from "next/server";', 'export { x } from "@supabase/supabase-js";',
    'import { x } from "../../../app/actions.ts";', 'await import("node:fs");', 'const client=require("anything");',
    'globalThis.fetch("https://example.test");','const x=process.env.OPENAI_API_KEY;', 'const x={user_id:"untrusted"};']) {
    assert.ok(inspect(resolve(root,"boundary-probe.ts"),source).violations.length,source);
  }
});
