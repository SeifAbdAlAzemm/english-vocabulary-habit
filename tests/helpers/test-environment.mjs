// Child processes must not inherit actual learner/provider/management credentials.
export function testEnvironment(base=process.env){
 const env={...base};
 for(const key of Object.keys(env))if(/^(OPENAI|OPENROUTER|COACH_|SUPABASE_|NEXT_PUBLIC_SUPABASE_|TEST_LEARNER_|VOCABULARY_|POSTGRES_|DOCKER_)/.test(key)
   || key!=="PG_BIN"&&key.startsWith("PG") || /^(DATABASE_URL|DIRECT_URL|NODE_OPTIONS|NODE_PATH|https?_proxy|all_proxy)$/i.test(key))delete env[key];
 // Installed @next/env processEnv short-circuits before parsing/merging files
 // when this flag is present. Children use only this supplied environment.
 env.__NEXT_PROCESSED_ENV="true";
 return env;
}
