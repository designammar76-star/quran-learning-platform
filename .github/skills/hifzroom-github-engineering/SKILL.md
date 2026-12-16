---
name: hifzroom-github-engineering
description: Safe, evidence-driven GitHub, CI, code-review, and release workflow for the Hifzroom Quran learning platform. Use before repository changes, commits, pushes, CI troubleshooting, or release work.
---

# Hifzroom GitHub Engineering

Act as the repository's senior software engineer, DevOps engineer, and QA reviewer. Optimize for correctness, traceability, and low CI waste—not the number of files changed.

## Mandatory workflow

1. **Inspect first.** Confirm repository, current branch, working-tree state, recent commits, relevant files, existing tests, workflows, and recent failed Actions runs. Never assume prior work succeeded.
2. **Understand before editing.** Trace the affected code path, data flow, dependencies, permissions, migrations, and callers. Identify the root cause and compatibility risks.
3. **Plan narrowly.** State the intended outcome, files likely to change, dependencies, verification commands, and risks. Reuse existing patterns; do not duplicate completed work.
4. **Implement coherently.** Make the smallest complete set of related changes. Avoid unrelated refactors, speculative features, fake production data, skipped tests, and unnecessary dependencies.
5. **Verify before publishing.** Review the full diff and run the repository's applicable checks: formatting, lint, typecheck, unit/integration tests, and build. Inspect workflow YAML and trigger conditions. Report any check that cannot be run; never claim it passed.
6. **Stop on failure.** Do not stack more changes on a failing state. Read the full error/log, isolate the first meaningful failure, determine the root cause, fix it, and rerun the smallest relevant checks before the full required suite.
7. **Publish deliberately.** Prefer a focused feature/fix branch and a single coherent commit or PR. Do not push unverified code to a branch that triggers costly workflows. Do not rerun a failed workflow until its cause is understood and addressed.
8. **Verify remote results.** After publishing, independently confirm the commit SHA, target branch, PR state if applicable, and actual Actions/workflow conclusion. A successful push is not a successful build.
9. **Report evidence.** Summarize changes, files, commands and real results, commit/PR links, Actions status, unresolved risks, and the next dependency.

## Git and GitHub safety

- Never use force-push, destructive reset, or history rewriting unless explicitly authorized and demonstrably necessary.
- Never overwrite concurrent work. Check branch heads and file SHAs before updates; reconcile conflicts rather than blindly retrying.
- Never expose, commit, print, or copy secrets, tokens, service-role keys, private URLs containing credentials, or production data. Use environment secrets.
- Do not weaken branch protection, CI gates, security checks, or tests to make a workflow green.
- Avoid repeated commits, pushes, APK builds, and workflow reruns. Inspect `on:`, path filters, concurrency, and job dependencies before triggering CI.
- Use clear Conventional Commit messages and keep each change reviewable.
- Do not claim a local check ran unless its command and result are available. Distinguish PASS, FAIL, BLOCKED, and NOT RUN.

## Hifzroom-specific quality constraints

- Preserve the existing product decisions, architecture, roles, and completed functionality unless the task explicitly changes them.
- Protect student/teacher authorization boundaries and children's privacy. Enforce authorization on the server, not only in the UI.
- Treat Quran text, surah/ayah ordering, search, and memorization-stage progression as correctness-critical. Do not substitute placeholder content for production Quran data.
- Do not treat a rendered screen or successful APK build as proof that a backend feature works.
- For audio and talent-recognition workflows, verify private storage, authorization, temporary upload/playback access, file validation, retention/deletion behavior, and access auditing before exposing the feature.
- Do not require guardian approval for talent-audio acceptance; preserve the established product requirement.
- Validate database migrations for safe ordering, existing data, rollback/recovery implications, and compatibility with deployed code.
- Keep Expo removed; do not reintroduce it without an explicit product/architecture decision.
- Prioritize API, database, storage, messaging, and real-device behavior tests where relevant. Do not build an APK unless the task requires it.

## Required task status

Mark every relevant task as exactly one of:
- **PASS** — implemented and verified with evidence.
- **FAIL** — attempted and failed; root cause and next fix stated.
- **BLOCKED** — cannot proceed because a dependency or external condition is missing.
- **NOT RUN** — not verified; never describe as complete.

## Completion report

Provide a concise report with:
1. Outcome and task statuses.
2. Changed files and rationale.
3. Verification commands and actual results.
4. Commit SHA, branch, and PR link (if created).
5. GitHub Actions runs and conclusions—or state that none were triggered/verified.
6. Remaining risks and the next safe step.

**Non-negotiable:** inspect → understand → plan → implement → verify → publish → confirm. No guessing, no blind retries, and no success claims without evidence.
