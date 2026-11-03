# Decision-oriented roadmaps and safe upgrades

Status: Complete locally. User approved the combined approach on 2026-11-03.

RMP-Item: del-roadmap-decision-quality
RMP-Status: completed

## Goal and scope

Improve framing, quality feedback, distinct projections and installed guidance for
every RMP roadmap. Add optional independently owned child roadmaps for local
portfolio use. Existing strategy and outcome definitions remain human decisions.
No portfolio repository is modified by this implementation.

## Architecture

TypeScript/Node, AJV contracts, Vitest and Playwright, existing atomic repository
transactions. Additive extension contracts avoid changing schema 1.0.0. Quality
assessment is advisory, deterministic and does not change authority or statuses.
Read-only child snapshots feed a derived portfolio report, not duplicate canonical
items. Managed guidance is refreshed separately from repository-specific notes.

Flow: canonical state → reconcile existing evidence → quality + child assessment
→ derived report + Markdown + HTML, committed in the existing transaction.
Upgrade: package guidance → bounded managed section → preserve local protocol
→ sync. No content generation or strategic rewrite is implied by upgrade.

## Parallel phases

| Phase | Scope | Depends on | Points |
|---|---|---|---|
| 1A | Deterministic quality assessment for all roadmaps | None | 5 |
| 1B | Distinct views and quality-aware presentation | 1A contract | 5 |
| 1C | Safe managed guidance upgrades and universal instructions | None | 5 |
| 2 | Optional child snapshots, conflicts, derived report and integration | 1A | 8 |
| 3 | Full verification, documentation and roadmap evidence | All | 3 |

## Contracts

- Roadmap `extensions['rmp/decision']`: audience, horizon, decision (plain text).
- Item `extensions['rmp/quality']`: priorityRationale, confidenceBasis,
  validationQuestion, evidenceIds (string array). Outcome adds metricKind
  (`outcome` or `activity`) and baseline (number).
- Pure `assessRoadmap(roadmap)` returns findings `{code, message, itemId?}[]`.
- Config `extensions['rmp/portfolio'].children`: entries `{id, path, mappings}`;
  mappings `{childItemId, parentItemId, rationale?}`. Paths stay inside the root,
  including resolved symlinks. Read only explicitly configured direct children.
- `PortfolioReport`: children `{id,path,title?,revision?,state,items}` and findings.
  State is available/missing/invalid. Items contain mapped child and parent IDs,
  child title/status/horizon and parent status/horizon. No automatic rollup.

## Acceptance and testing

Use failing behavioral tests before implementation. Single-project fixtures must
receive framing, missing evidence/baseline, activity metric, confidence and priority
feedback. Existing valid state remains usable and unchanged by assessment.
HTML/Markdown must expose findings, preserve outcome editing and distinguish
outcomes from supporting delivery. Child tests cover disagreement, missing/invalid
state, broken mappings, traversal/symlink rejection, deterministic repeated sync,
and no child writes. Upgrade tests cover legacy/custom protocols, repeated runs,
dry-run and local additions. Package CLI journey verifies upgrade then sync.

Each phase is complete only after relevant tests, lint, format, type checks and
80% new-code coverage; final gates include full unit/integration, E2E and build.
Checkpoint after each phase: preserve contracts, files changed and validation
results before continuing. Suggested commits: `feat(quality): assess roadmap
decision gaps`; `feat(views): explain outcomes and supporting evidence`;
`feat(upgrade): refresh managed guidance safely`; `feat(portfolio): inspect
independent child roadmaps`. No commits are made automatically.

## Upgrade acceptance

Installing the newer package alone is insufficient. `rmp upgrade` refreshes
managed guidance; `rmp sync` regenerates from current evidence and existing
canonical state. Quality findings identify decisions an agent or human still
needs to resolve. Portfolio mappings require explicit setup.

## Verification — 2026-11-03

All five phases are implemented locally. Full suite: 400 unit/integration tests
pass; 11 end-to-end tests pass, including packed package installation, legacy
guidance upgrade, child-evidence projection, preserving unmeasured parent outcomes,
browser filtering/editing and saving without invented delivery windows. Global
coverage passes all 80% gates (92.89% statements, 88.24% branches, 90.94%
functions, 94.50% lines). New assessment/portfolio modules have 100% statement,
function and line coverage; upgrade exceeds 84% across all metrics. Lint, type
checks, formatting, build and diff whitespace checks pass. The final format
rationale change also passes the 34 format/renderer tests.

Review fixed custom protocol activation upgrades, evidence linkage through all
supported reference paths, overly broad editorial exemptions, incorrect relative
Markdown child links, stale assessment after browser saves, and synthetic delivery
windows. Guidance freshness is inspected on sync without modifying instructions.

No changes have been pushed or published. Portfolio dependency update, child mapping
setup and its real-content review remain a separate adoption step. Tests establish
tool behavior, not customer impact or a live portfolio pilot. Child inspection is
bounded and local; hosted/cross-machine portfolio aggregation remains future work.
