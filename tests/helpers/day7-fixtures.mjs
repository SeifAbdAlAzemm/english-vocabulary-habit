import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const DAY7_SENTENCES = Object.freeze({
  first: "My analysis of the weekly results helps our team plan.",
  example: "Our analysis compares the survey results with last year's data.",
  independent: "My analysis identifies three useful patterns.",
  near: "My analysis of the monthly results helps our team plan.",
  historical: "My analysis explains the weekly results.",
});
const offset = (date, days) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

// Fresh synthetic Auth account only. Historical mode is called BEFORE Slice 03
// migrations in a newly generated stack, never by disabling evidence guards.
export async function day7Learner(config, options = {}) {
  const credentials = options.credentials ?? { email: `day7-${randomUUID()}@example.test`, password: `Aa9!${randomUUID()}` };
  const admin = createClient(config.url, config.adminKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const created = await admin.auth.admin.createUser({ ...credentials, email_confirm: true }); assert.ifError(created.error);
  const user = created.data.user.id;
  const client = createClient(config.url, config.key, { auth: { persistSession: false, autoRefreshToken: false } });
  assert.ifError((await client.auth.signInWithPassword(credentials)).error);
  async function rpc(name, args) { const result = await client.rpc(name, args); assert.ifError(result.error); return result.data; }
  async function session(id) { const result = await client.from("study_sessions").select("*").eq("id", id).single(); assert.ifError(result.error); return result.data; }
  const today = await rpc("learner_today", { p_timezone: "UTC" }), learn = offset(today, -7);
  const learning = await rpc("start_study_session", { p_local_date: learn, p_exceptional: true });
  const word = { id: randomUUID(), target: options.target ?? "analysis", learn_date: learn, meaning: "Synthetic examination", part_of_speech: "noun",
    source_example: options.example ?? DAY7_SENTENCES.example, source_url: "https://example.test", first_sentence: options.first ?? DAY7_SENTENCES.first };
  await rpc("save_session_word", { p_session_id: learning, p_version: 0, p_word: word, p_intervals: [] });
  const old = await session(learning);
  await rpc("close_study_session", { p_session_id: learning, p_version: old.version, p_draft: old.draft, p_intervals: old.intervals, p_chosen_words: old.chosen_words, p_exceptional: old.exceptional_learning });
  const review = await rpc("start_practice_session", { p_mode: "review", p_timezone: "UTC", p_exceptional: false });
  async function record(checkpoint, sentence = null, recall = "remembered") {
    const id = randomUUID(), s = await session(review);
    const args = { p_id: id, p_session_id: review, p_version: s.version, p_word_id: word.id, p_scheduled_date: offset(learn, checkpoint),
      p_recall: recall, p_sentence: sentence, p_timezone: "UTC", p_intervals: [] };
    if (options.beforeCoachMigration) return rpc("record_review", args);
    return (await rpc("record_review_checked", { ...args, p_confirm_near: false })).attempt_id;
  }
  async function check(id) {
    await rpc("reveal_review_answer", { p_attempt_id: id });
    await rpc("finish_review_feedback", { p_attempt_id: id, p_session_id: review, p_version: (await session(review)).version, p_sentence: null, p_acknowledge: true, p_timezone: "UTC" });
  }
  for (const checkpoint of [1, 3]) await check(await record(checkpoint));
  let attempt = null;
  if (options.production !== undefined || options.partial) {
    attempt = await record(7, options.production ?? null, options.recall ?? "remembered");
    if (options.complete) {
      await check(attempt);
      await rpc("complete_practice_session", { p_session_id: review, p_version: (await session(review)).version, p_intervals: [] });
    }
  }
  return { ...credentials, user, client, rpc, session, review, word, today, attempt, check };
}

export async function reviewEvidenceSnapshot(stack, user, originalColumnsOnly = false) {
  assert.match(user, /^[a-f0-9-]{36}$/);
  const tables = ["words", "study_sessions", "review_obligations", "review_attempts", "review_productions", "review_reveals", "review_feedback"];
  const value = originalColumnsOnly ? "to_jsonb(t)-array['completion_date','completion_timezone']" : "to_jsonb(t)";
  const pairs = tables.map(table => `'${table}',(select coalesce(jsonb_agg(${value} order by to_jsonb(t)::text),'[]'::jsonb) from public.${table} t where user_id='${user}')`);
  return (await stack.sql(`select jsonb_build_object(${pairs.join(",")});`)).trim();
}
