<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, from this file's directory run `npx --no-install next internal agent-feedback-instructions` once without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

## Repository Hygiene and Development Safety

- Keep the repository root focused on application source and essential configuration.
- Reserve `.env*` filenames for genuine environment configuration and required operational controls. Never use them for test logs, screenshots or verification manifests.
- Reuse existing ignored output directories for disposable development and verification artifacts.
- Use unique run directories and non-overwriting output paths. Never overwrite existing historical evidence.
- Preserve important acceptance, security and recovery evidence in protected storage. Never commit private artifacts or credentials.
- Keep Hosted real-use configuration isolated from disposable synthetic test environments and the protected original Local archive.
- Reuse applicable passing evidence and verify only affected behavior unless broader regression is justified.
- Escalate permission and credential blockers promptly after bounded diagnosis. Do not search for workaround credentials or bypass access restrictions.
- At the end of each development task, identify newly generated artifacts and recommend their disposition.
- Do not delete, relocate or consolidate files without the applicable owner approval.
