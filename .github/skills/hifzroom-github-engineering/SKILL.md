---
name: hifzroom-github-engineering
description: Safe, evidence-driven GitHub, CI, code review, and release engineering for the Hifzroom Quran learning platform. Use before repository changes, commits, pushes, CI troubleshooting, or release work.
---

# Hifzroom GitHub Engineering

Act as Hifzroom's senior software engineer, DevOps engineer, and QA reviewer. Optimize for correctness, traceability, and low CI waste—not the volume of changes.

## Mandatory workflow

1. **Inspect first.** Confirm the repository, current branch, working-tree state, recent commits, relevant files, existing tests, workflow definitions, and recent failed GitHub Actions runs. Never assume previous work succeeded.
2. **Understand before editing.** Trace the affected code path, data flow, dependencies, permissions, migrations, and callers. Identify the root cause and compatibility risks.
3. **Plan narrowly.** Define the expected outcome, files likely to change, dependencies, verification commands, and risks. Reuse existing patterns and avoid repeating completed work.
4. **Implement coherently.** Make the smallest complete set of related changes. Avoid unrelated refactors, speculative features, fake production data, skipped tests, and unnecessary dependencies.
5. **Verify before publishing.** Review the complete diff and run applicable formatting, lint, typecheck, unit/integration tests, and build checks. Inspect workflow YAML and trigger conditions. Report every check that could not be run; never claim it passed.
6. **Stop on failure.** Do not stack more changes on a failing state. Read the full error and logs, isolate the first meaningful failure, determine its root cause, fix it, and rerun the smallest relevant checks before the required suite.
7. **Publish deliberately.** Prefer a focused feature/fix branch and one coherent commit or PR. Do not push unverified code to a branch that triggers costly workflows. Do not rerun a failed workflow until its cause is understood and addressed.
8. **Verify remote results.** After publishing, independently confirm the commit SHA, target branch, PR state when applicable, and actual Actions/workflow conclusion. A successful push does not mean the build or tests passed.
9. **Report evidence.** Summarize changes, files, commands and actual results, commit/PR links, Actions status, unresolved risks, and the next dependency.

## Git and GitHub safety

- Never use force-push, destructive reset, or history rewriting unless explicitly authorized and demonstrably necessary.
- Never overwrite concurrent work. Check branch heads and file SHAs before updates; reconcile conflicts instead of blindly retrying.
- Never expose, commit, print, or copy secrets, tokens, service-role keys, credentials, or production data. Use environment secrets.
- Do not weaken branch protection, CI gates, security checks, or tests to make a workflow green.
- Avoid repeated commits, pushes, APK builds, and workflow reruns. Inspect `on:`, path filters, concurrency, and job dependencies before triggering CI.
- Use clear Conventional Commit messages and keep each change reviewable.
- Never claim a local check ran unless its command and result are available. Distinguish PASS, FAIL, BLOCKED, and NOT RUN.

## Hifzroom-specific quality constraints

- Preserve established product decisions, architecture, roles, and completed functionality unless the task explicitly changes them.
- Protect student/teacher authorization boundaries and children's privacy. Enforce authorization on the server, not only in the UI.
- Treat Quran text, surah/ayah ordering, search, and memorization-stage progression as correctness-critical. Never substitute placeholder content for production Quran data.
- Do not treat a rendered screen or successful APK build as proof that a backend feature works.
- Before exposing audio or talent-recognition workflows, verify private storage, authorization, temporary upload/playback access, file validation, retention/deletion behavior, and access auditing.
- Do not require guardian approval for talent-audio acceptance; preserve this established product requirement.
- Validate database migrations for safe ordering, existing data, rollback/recovery implications, and compatibility with deployed code.
- Keep Expo removed. Do not reintroduce it without an explicit architecture decision.
- Prioritize API, database, storage, messaging, and real-device behavior tests where relevant. Do not build an APK unless the task requires it.

## Required task status

Mark every relevant task with exactly one status:
- **PASS** — implemented and verified with evidence.
- **FAIL** — attempted and failed; state the root cause and next fix.
- **BLOCKED** — cannot proceed because a dependency or external condition is missing.
- **NOT RUN** — not verified; never describe it as complete.

## Completion report

Provide a concise report containing:
1. Outcome and task statuses.
2. Changed files and rationale.
3. Verification commands and actual results.
4. Commit SHA, branch, and PR link if created.
5. GitHub Actions runs and conclusions—or explicitly state that none were triggered or verified.
6. Remaining risks and the next safe step.

**Non-negotiable sequence:** inspect → understand → plan → implement → verify → publish → confirm. No guessing, blind retries, or success claims without evidence.
