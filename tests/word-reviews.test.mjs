import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
// Render the actual TSX without importing server actions or contacting services.
function loadTsx(path, imports) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
  } });
  const exports = {};
  new Function("require", "exports", outputText)(name => {
    if (name === "react/jsx-runtime") return require(name);
    if (Object.hasOwn(imports, name)) return imports[name];
    throw new Error("Unexpected component dependency in offline rendering test.");
  }, exports);
  return exports;
}
const { WordReviews } = loadTsx("../src/components/word-reviews.tsx", {
  "@/features/coach/day7-panel": { Day7CoachPanel: ({ attemptId }) => createElement("section", { "data-day7-assessment": attemptId }) },
});
const extra = production => ({ id: "extra-1", word_id: "word-1", actual_date: "2026-12-02", recall: "remembered", review_productions: production });
const scheduled = patch => ({ id: "review-1", word_id: "word-1", attempt_id: null, kind: "milestone", checkpoint: 1,
  due_date: "2026-12-01", completed: false, completed_date: null, completion_was_late: null,
  recall: null, actual_date: null, was_late: null, first_sentence: null, evaluation_state: null, ...patch });
const render = props => renderToStaticMarkup(createElement(WordReviews, { reviews: [], extra: [], target: "analysis", ...props }));
const originalFetch = globalThis.fetch;
globalThis.fetch = () => { throw new Error("Review rendering must remain offline."); };
test.after(() => { globalThis.fetch = originalFetch; });

test("Extra Practice renders the singleton production intact without mutating evidence", () => {
  const sentence = "  My analysis <retains> its original wording.\n  ";
  const production = Object.freeze({ first_sentence: sentence });
  const attempt = Object.freeze(extra(production));
  const html = render({ extra: Object.freeze([attempt]) });
  assert.ok(html.includes("Extra Practice"));
  assert.ok(html.includes("2026-12-02")); assert.ok(html.includes("remembered"));
  assert.ok(html.includes("  My analysis &lt;retains&gt; its original wording.\n  "));
  assert.equal((html.match(/class="preserved-text"/g) ?? []).length, 1);
  assert.equal(attempt.review_productions, production); assert.equal(production.first_sentence, sentence);
  assert.ok(!html.includes("data-day7-assessment"));
});

test("Extra Practice with no production retains recall evidence without inventing a sentence", () => {
  const html = render({ extra: [extra(null)] });
  assert.ok(html.includes("Extra Practice")); assert.ok(html.includes("2026-12-02"));
  assert.ok(html.includes("remembered")); assert.ok(!html.includes('class="preserved-text"'));
  assert.ok(!render({}).includes("<h3>Extra Practice</h3>"));
});

test("scheduled, remedial and Day +7 history stay separate from Extra Practice", () => {
  const html = render({ reviews: [scheduled({}), scheduled({ id: "remedial", kind: "remedial", checkpoint: null,
    completed: true, completed_date: "2026-12-02", completion_was_late: true, recall: "forgot", actual_date: "2026-12-02", was_late: true }),
    scheduled({ id: "day7", attempt_id: "day7-attempt", checkpoint: 7, first_sentence: "My original analysis is saved.", evaluation_state: "pending_evaluation" }),
    scheduled({ id: "partial", checkpoint: 7, recall: "remembered" })], extra: [extra(null)] });
  for (const text of ["Day +1", "Remedial", "Late recall", "Late completion", "Day +7", "My original analysis is saved.",
    "Evaluation is recorded separately below.", "Recall saved; independent sentence pending", "Extra Practice",
    "Extra Practice and remedial reviews are separate from milestone measurements."]) assert.ok(html.includes(text), text);
  assert.equal((html.match(/data-day7-assessment=/g) ?? []).length, 1);
});

test("My Words renders the real embedded object/null query results and all saved evidence", async () => {
  const attempts = [extra({ first_sentence: "An extra independent production remains saved." }), { ...extra(null), id: "extra-2", recall: "forgot" }];
  const before = structuredClone(attempts), queries = [];
  const supabase = { from(table) {
    const query = { table, filters: [] }; queries.push(query);
    const builder = {
      select(value) { query.select = value; return builder; },
      eq(...value) { query.filters.push(["eq", ...value]); return builder; },
      is(...value) { query.filters.push(["is", ...value]); return builder; },
      order() { return builder; }, overrideTypes() { return builder; },
      then(resolve, reject) { return Promise.resolve({ data: table === "review_attempts" ? attempts : [], error: null }).then(resolve, reject); },
    }; return builder;
  } };
  const { default: WordsPage } = loadTsx("../src/app/words/page.tsx", {
    "next/link": { default: ({ children, href }) => createElement("a", { href }, children) },
    "@/components/word-reviews": { WordReviews },
    "@/components/shell": { Shell: ({ children }) => createElement("main", null, children) },
    "@/lib/supabase/server": { requireLearner: async () => ({ supabase, user: { id: "synthetic-owner" } }) },
    "@/lib/data": { loadWords: async () => [{ id: "word-1", target: "analysis", part_of_speech: "noun", learn_date: "2026-11-25",
      meaning: "an examination", first_sentence: "The original first sentence stays unchanged.", source_example: "A synthetic source example.", source_url: "https://example.test/" }] },
    "@/features/coach/panel": { Day0CoachPanel: () => null },
  });
  const html = renderToStaticMarkup(await WordsPage({ searchParams: Promise.resolve({}) }));
  for (const text of ["My Words", "The original first sentence stays unchanged.", "An extra independent production remains saved.", "remembered", "forgot"]) assert.ok(html.includes(text));
  const query = queries.find(q => q.table === "review_attempts");
  assert.ok(query.select.includes("review_productions(first_sentence)"));
  assert.deepEqual(query.filters, [["eq", "user_id", "synthetic-owner"], ["is", "scheduled_date", null]]);
  assert.deepEqual(attempts, before);
});
