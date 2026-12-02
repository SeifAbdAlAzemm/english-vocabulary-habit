import test from "node:test";
import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, readdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { identitySchema, migrationSql } from "../helpers/database.mjs";
import { testEnvironment } from "../helpers/test-environment.mjs";

const exec=promisify(execFile);
const execute=(file,args,options={})=>exec(file,args,{...options,env:testEnvironment()});
const container="supabase_db_english-vocabulary-habit";
async function sql(database,input) {
  return new Promise((resolve,reject)=>{
    const child=spawn("docker",["exec","-i",container,"psql","-XAtq","-v","ON_ERROR_STOP=1","-U","postgres","-d",database],{env:testEnvironment(),windowsHide:true,stdio:["pipe","pipe","pipe"]});
    let output="",errors="";
    const timeout=setTimeout(()=>{child.kill(); reject(new Error("Local database test timed out"));},60000);
    child.stdout.on("data",data=>{output+=data;}); child.stderr.on("data",data=>{errors+=data;});
    child.on("error",error=>{clearTimeout(timeout);reject(error);});
    child.on("exit",code=>{clearTimeout(timeout); if(code===0) resolve(output); else reject(new Error(errors));});
    child.stdin.end(input);
  });
}
test("disposable database in local Supabase: real roles and strict schema lint",{timeout:180000},async t=>{
  // Local Docker pipe + container stdin: no credentials, .env, TCP forwarding,
  // remote daemon context, hosted API, or existing database reset.
  const endpoint=(await execute("docker",["context","inspect","--format","{{.Endpoints.docker.Host}}"],{windowsHide:true})).stdout.trim();
  assert.ok(endpoint.startsWith("npipe:") || endpoint==="unix:///var/run/docker.sock");
  const name=`vocabulary_slice03_${randomUUID().replaceAll("-","")}`;
  assert.match(name,/^vocabulary_slice03_[a-f0-9]{32}$/);
  const nameCheck=(await execute("docker",["inspect","--format","{{.Name}}",container],{windowsHide:true})).stdout.trim();
  assert.equal(nameCheck,"/"+container);
  let created=false;
  t.after(async()=>{
    if(created) {
      assert.match(name,/^vocabulary_slice03_[a-f0-9]{32}$/);
      await sql("postgres",`drop database "${name}" with (force);\n`);
    }
  });
  await sql("postgres",`create database "${name}" template template0 encoding 'UTF8';\n`); created=true;
  assert.equal((await sql(name,"select current_database();\n")).trim(),name);
  const roles=await sql(name,"select rolname,rolbypassrls from pg_roles where rolname in ('anon','authenticated','service_role') order by rolname;\n");
  assert.match(roles,/service_role\|t/); assert.match(roles,/authenticated\|f/); assert.match(roles,/anon\|f/);
  await sql(name,identitySchema.replace(/  create role [^;]+;\n/g,"")+await migrationSql());
  await sql(name,await readFile(new URL("../fixtures/coach-local.sql",import.meta.url),"utf8"));
  const lint=await sql(name,`
    create schema if not exists extensions;
    create extension if not exists plpgsql_check with schema extensions;
    select p.oid::regprocedure,c.lineno,c.level,c.message,c.detail from pg_proc p
      join pg_namespace n on n.oid=p.pronamespace join pg_language l on l.oid=p.prolang
      left join lateral (select tgrelid from pg_trigger where tgfoid=p.oid limit 1) t on true
      cross join lateral extensions.plpgsql_check_function_tb(p.oid,coalesce(t.tgrelid,0)::regclass) c
      where n.nspname in ('public','coach_private') and l.lanname='plpgsql'
        and c.level in ('error','warning','warning extra');
  `);
  assert.equal(lint.trim(),"",`Strict plpgsql_check findings:\n${lint}`);
  const names=(await readdir("supabase/migrations")).filter(n=>n.endsWith(".sql")).sort();
  await sql(name,"create schema supabase_migrations;create table supabase_migrations.schema_migrations(version text primary key);"+
    names.map(n=>`insert into supabase_migrations.schema_migrations values('${n.split("_")[0]}');`).join("\n"));
  for(const file of ["slice03_legacy_snapshot.sql","slice03_coach_snapshot.sql","slice03_release_checks.sql"]){
    const result=await sql(name,"begin read only;\n"+await readFile(new URL("../../supabase/verification/"+file,import.meta.url),"utf8")+"\nrollback;");
    const value=JSON.parse(result.trim());
    if(file==="slice03_release_checks.sql"){
      assert.equal(value.rpc_count,5);assert.equal(value.rpc_privilege_violations,0);assert.equal(value.private_execute_violations,0);
      assert.equal(value.function_owner_or_path_violations,0);assert.equal(value.tables_missing_rls,0);assert.equal(value.private_table_privilege_violations,0);
      assert.equal(value.configuration_invalid,0);assert.equal(value.invalid_dispatch_timestamps,0);assert.equal(value.retired_policy_is_disabled,true);
      assert.equal(value.private_function_owner_or_path_violations,0);assert.equal(value.table_owner_violations,0);assert.equal(value.privileged_coach_rpc_violations,0);
      assert.equal(value.live_approved_count,0);assert.equal(value.mock_enabled_count,0);assert.equal(value.unvalidated_constraints,0);
      assert.deepEqual(value.migration_versions,names.map(n=>n.split("_")[0]));
      assert.equal(value.correction_policy_present,true);assert.equal(value.coach_results_invoker,true);
    }
  }
});
