// Fixed offline/disposable commands, sanitized child environment, retained logs.
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { testEnvironment } from "../tests/helpers/test-environment.mjs";
const commands={unit:"npm test",offline:"npm run eval:offline",native:"npm run test:concurrency",roles:"npm run test:database:local",runtime:"npm run test:runtime",browser:"node --experimental-strip-types scripts/audit-e2e-local.mjs",lint:"npm run lint",typecheck:"npm run typecheck",build:"npm run build"};
const key=process.argv[2];if(!Object.hasOwn(commands,key))throw new Error("Choose a fixed compatibility verification command.");
await mkdir(".compatibility-verification/reports",{recursive:true});
const file=`.compatibility-verification/reports/${key}-${Date.now()}.log`;
const env={...testEnvironment(),NEXT_PUBLIC_SUPABASE_URL:"http://127.0.0.1:55321",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"offline-build-placeholder"};
if(key==="build")env.VOCABULARY_COMPATIBILITY_BUILD="1";
const child=spawn(commands[key],{shell:true,env,windowsHide:true,stdio:["ignore","pipe","pipe"]});
let output="";child.stdout.on("data",d=>output+=d);child.stderr.on("data",d=>output+=d);
child.on("error",e=>{output+=e.message;});
const code=await new Promise(ok=>child.on("close",ok));await writeFile(file,output,{flag:"wx"});
console.log(JSON.stringify({command:commands[key],exitCode:code,evidence:file}));
console.log(output.split(/\r?\n/).filter(l=>/^# (tests|pass|fail|cancelled|skipped|duration)|^\s*\d+ (passed|failed)|error|Error|not ok/.test(l)).slice(-35).join("\n"));
process.exitCode=code??1;
