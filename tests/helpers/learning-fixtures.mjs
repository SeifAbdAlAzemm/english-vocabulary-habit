import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

// Synthetic software fixtures, not independently reviewed linguistic labels.
// These use the already accepted Day 0 provider catalog without adding grades.
export const LEARNING_WORDS = Object.freeze([
  { target: "analysis", first: "My analysis explains the weekly results.", score: 2 },
  { target: "derive", first: "We derive our estimate of last month's measurements.", score: 1, second: "We derive our estimate from last month's measurements." },
  { target: "policy", first: "The team discussed its plans yesterday.", score: 0, second: "The team discussed its policy yesterday." },
]);
export async function learningLearner(config, { credentials, recovery = false } = {}) {
  credentials ??= { email: `learning-${randomUUID()}@example.test`, password: `Aa9!${randomUUID()}` };
  const admin = createClient(config.url, config.adminKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const created = await admin.auth.admin.createUser({ ...credentials, email_confirm: true }); assert.ifError(created.error);
  const user = created.data.user.id;
  const client = createClient(config.url, config.key, { auth: { persistSession: false, autoRefreshToken: false } });
  assert.ifError((await client.auth.signInWithPassword(credentials)).error);
  async function rpc(name, args) { const r = await client.rpc(name, args); assert.ifError(r.error); return r.data; }
  async function session(id) { const r = await client.from("study_sessions").select("*").eq("id", id).single(); assert.ifError(r.error); return r.data; }
  const today = await rpc("learner_today", { p_timezone: "UTC" });
  const input = (item, date = today) => ({ id: randomUUID(), target: item.target, learn_date: date, meaning: `Synthetic meaning for ${item.target}`,
    part_of_speech: item.target === "derive" ? "verb" : "noun", source_example: `Synthetic source example for ${item.target}.`, source_url: "https://example.test", context: "", word_family: "", synonym: "", first_sentence: item.first });
  let sid = null, word = null;
  if (recovery) {
    const yesterday = new Date(Date.parse(today + "T12:00:00Z") - 86400000).toISOString().slice(0, 10);
    sid = await rpc("start_study_session", { p_local_date: yesterday, p_exceptional: true });
    word = input(LEARNING_WORDS[0], yesterday);
    await rpc("save_session_word", { p_session_id: sid, p_version: 0, p_word: word, p_intervals: [] });
    const r = await client.from("study_sessions").update({ draft: { ...input(LEARNING_WORDS[1], yesterday), stage: "sentence", learning: { connected_paragraph: "Preserved recovery paragraph." }, recovery: { retained: true } } }).eq("id", sid);
    assert.ifError(r.error);
  }
  return { ...credentials, user, client, rpc, session, input, today, sid, word };
}
