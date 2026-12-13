# Phase 6: GitHub evidence synchronization

> **For Claude:** Execute this plan using `/superbuild` skill.
> Generated: 2026-10-18
> Status: Deferred pending workflow-value evidence; implementation has not started under this plan.
> Source: user-approved interview in the RMP planning task.
> RMP-Item: del-phase-06-provider-sync
> Supporting outcome: out-connected-roadmap-evidence
> RMP-Item: del-github-release-deployment-sync
> Scope milestone: mil-github-release-scope
> Pilot milestone: mil-github-release-pilot

## Current direction · 12 December 2026

Start with [integration setup and management](integration-setup.md) during GitHub scoping.
Design the first-install choices and the existing-install flow before building
the connector. Use the team release and deployment pilot to test both flows.
Keep local Git distinct from GitHub and keep filters specific to each repository.

The earlier issue and pull request plan below is historical. Revise its scope,
acceptance criteria and implementation steps before execution.

## Priority decision after user interview

The user accepted fixing refresh reliability and testing GitHub value before building
this connector. The read-only PR sample was empty. See [value-check.md](value-check.md).
The plan below remains a candidate, not the next authorized implementation sequence.
On 2026-10-19 the user confirmed a team adoption need for GitHub, specifically
release/deployment status. Revise this earlier PR-focused design against that team
workflow before execution; the empty personal PR sample does not invalidate it.
Notion owns the concrete blogging publication truth and remains outside this MVP.

## Goal and scope

Reduce manual roadmap maintenance by importing trustworthy, linked GitHub issue
and pull-request observations into RMP, retaining their provenance, and applying
only transitions authorized by repository policy. Pilot on RMP itself.

The outcome is already active. This plan enables the first live connection; it
neither completes the broader outcome nor proves that shipped work achieved a
business result. Outcome completion still needs an observed success measurement.

### Interview decisions

| Question | Confirmed decision |
| --- | --- |
| MVP | GitHub; one repository; linked issues and pull requests; RMP pilot |
| Deferred | Other providers, provider writeback, hosting, portfolio aggregation |
| Baseline | Credentials excluded from files/logs; offline operation; bounded requests/retries |
| Security | Vulnerability and dependency management are ongoing responsibilities |
| Verification | At least 80% coverage for new code; fault cases; live traceability pilot |

Additional implementation choices below are engineering defaults, not additional
user commitments. No browser login flow, GitHub App installation, webhooks,
background polling, persistent HTTP cache, incremental watermark, or status-view
redesign is included. No new runtime dependency is planned.

### Success criteria

- [ ] AC-1: Disabled GitHub and explicit offline mode make zero network requests and do not read its token.
- [ ] AC-2: A selected-repository read-only token authenticates GET requests; credentials never enter artifacts or diagnostics.
- [ ] AC-3: Both resource lists paginate completely within bounds; failure or truncation contributes zero GitHub evidence from that run.
- [ ] AC-4: Repository-owned exact source links determine matching; remote text cannot create authority.
- [ ] AC-5: Linked open/non-actionable evidence remains visible, with deterministic identity and provenance; repeated observations are a no-op.
- [ ] AC-6: A linked merged PR can complete an eligible deliverable with one receipt under existing policy; it cannot automatically complete an outcome.
- [ ] AC-7: Failure leaves prior remote evidence intact, permits local collection, and visibly reports incomplete remote synchronization.
- [ ] AC-8: Collect and dry-run write nothing; render performs no collection; normal writes remain transactional.
- [ ] AC-9: New code meets 80% lines, statements, functions and branches, independently of existing code; all repository quality gates pass.
- [ ] AC-10: Dependency checks run on PRs and weekly; npm and Actions update proposals are reviewed; security ownership and remediation targets are documented.
- [ ] AC-11: A live pilot imports linked evidence without copying statuses, verifies every resulting change against GitHub, and produces a sanitized acceptance record.

## Technology and existing architecture

TypeScript ESM, Node CLI, npm lockfile, native Node APIs, Ajv JSON Schema validation.
Package declarations currently include TypeScript 6, ESLint 10, Prettier 3,
Vitest 5 with V8 coverage, and Playwright. Versions are repository observations,
not a claim that each is the latest. No application framework or database.

| Gate | Existing command/configuration |
| --- | --- |
| Formatting | `npm run format` / Prettier |
| Lint | `npm run lint` / ESLint |
| Types | `npm run typecheck` / TypeScript |
| Unit/integration | `npm test` / vitest.config.ts |
| Coverage | `npm run test:coverage` / four global 80% thresholds |
| E2E | `npm run test:e2e` / Playwright |
| Package | `npm run build`, `npm pack --dry-run` |
| CI | .github/workflows/ci.yml; Linux/macOS/Windows |

No tooling bootstrap is required. AGENTS.md contains maintenance instructions,
not a complete stack inventory, so code exploration and primary-source research
were performed. Three independent exploration agents reviewed patterns,
integration points, and security/debt.

| Existing pattern | Files | Reuse / necessary change |
| --- | --- | --- |
| Injectable provider | src/adapters/types.ts, git.ts, registry.ts | Retain Adapter contract; inject fetch, time, sleep for GitHub |
| Configuration | src/config/load.ts, defaults.ts; schemas/config.schema.json | Strict optional GitHub settings; defaults stay local/git |
| Collection | src/core/run-sync.ts | Honor enabled providers; add offline option |
| Matching | src/core/match-evidence.ts | Reuse exact rmp.dev/source.links; never remote body IDs |
| Authority | src/core/evaluate-authority.ts | Preserve measurement gate and policy |
| Evidence persistence | src/core/reconcile.ts | Retain matched GitHub observations even without a transition |
| Atomic writes | src/storage/transaction.ts | Reuse existing transaction and rollback tests |
| CLI diagnostics | src/commands/execute.ts | Human output must report degraded collection |

### Refactoring assessment

No rewrite or general cleanup is needed. Four scoped changes are prerequisites
inside this feature: honor enabled adapters, preserve provenance, retain linked
non-transition evidence, and display collection failures. The registry's cursor
contract stays unchanged: GitHub drains bounded pages internally and returns no
cursor. This avoids introducing a second durable state store and unsafe watermark
advancement. The tradeoff is a bounded full scan on each explicitly requested
online collection. Large repositories exceeding the cap require a later incremental
strategy; do not silently truncate or increase limits without review.

## Architecture and contracts

```mermaid
flowchart LR
  C[Repository config and exact source links] --> F[Adapter factory]
  E[Process environment token] --> H[Bounded GitHub GET client]
  F --> A[GitHub adapter]
  H --> A
  G[GitHub REST API] --> H
  A --> N[Validated normalized observations]
  L[Local and Git adapters] --> N
  N --> P[Domain evidence with provenance]
  P --> M[Existing matching and authority]
  M --> T[Repository transaction]
  T --> R[Roadmap, receipts and generated views]
  H --> D[Sanitized failure diagnostic]
```

The provider cannot write roadmap state. Failure before a complete snapshot
returns no GitHub evidence, but does not prevent other adapters from contributing.
No HTTP request runs while committing roadmap files.

### Configuration and authentication

Modify `src/types/config.ts` and `schemas/config.schema.json` to add optional
`adapters.github`. Required fields: `owner`, `repository`. Optional bounds have
the defaults below. Reject unknown fields, including token, password, baseUrl,
headers and credential paths. Existing configs remain valid without migration.
Missing GitHub settings with GitHub enabled is a configuration error before any
network access or writes. Unknown enabled provider names are a configuration error
when constructing built-in adapters; an explicit injected adapter list still wins.

Example complete config (illustrative owner only, not the asserted RMP remote):

```json
{
  "schemaVersion": "1.0.0",
  "adapters": {
    "enabled": ["local", "git", "github"],
    "github": {
      "owner": "example",
      "repository": "RMP",
      "requestTimeoutMs": 10000,
      "collectionTimeoutMs": 60000,
      "maxPages": 20,
      "maxRetries": 2
    }
  }
}
```

Use only `RMP_GITHUB_TOKEN`, provided by the invoking environment. Do not accept a
configurable environment-variable name: an untrusted checkout should not select
arbitrary process secrets. No CLI token argument, dotenv loading, credential
storage or automatic credential-manager lookup. Token must be nonempty printable
ASCII without whitespace/control characters; errors never echo its value.
Read it only for an enabled online collection. Document a fine-grained token
restricted to the selected repository, Issues: read and Pull requests: read.
No write scopes are needed. GitHub App/OAuth lifecycle is deferred.

Validate owner/repository as bounded path segments: owner 1–39 alphanumeric or
internal hyphens; repository 1–100 ASCII alphanumeric, dot, underscore or hyphen,
but not `.` or `..`. Encode segments individually. Timeout bounds: request
1,000–30,000 ms; collection 1,000–120,000 ms and at least request timeout.
maxPages 1–100 total across both lists; maxRetries 0–3 per request. Defaults above
are runtime policy, not a promise that every repository finishes in 60 seconds.

### HTTP and resource budget

Production origin is fixed to `https://api.github.com`. Use native fetch with
`redirect: 'manual'`, AbortController and injected fetch/clock/sleep for tests.
Request serially; GET only; Accept application/vnd.github+json and an explicit
supported X-GitHub-Api-Version (2026-03-10, verified in official documentation).
Use a constant User-Agent identifying RMP without credentials or machine details.

1. GET `/repos/{owner}/{repository}/pulls?state=all&sort=created&direction=asc&per_page=100`.
2. GET `/repos/{owner}/{repository}/issues?state=all&sort=created&direction=asc&per_page=100`.
3. Follow `Link` rel=next with URL parsing; accept only HTTPS, exact origin,
   no credentials/fragment/nondefault port, and the original resource pathname.
   Reject duplicate next links and cycles. Do not forward auth to a second host.
4. Reject redirects with an actionable fixed diagnostic; users can explicitly
   update config after a repository rename. This is a deliberate stricter MVP
   policy than GitHub's general redirect recommendation.
5. Abort each request including body consumption at its deadline. Stream-decode
   at most 2 MiB per response and 20 MiB per collection; cancel oversized bodies.
   Content-Length is an early check, not a substitute for counting actual bytes.
6. Count all attempts against the 60-second default collection deadline; page
   limits count successful pages. At most two retries per request by default.
7. If any list fails, is malformed, or has remaining pages at the cap, discard
   all observations from this GitHub collection. No partial status transitions.

| Response/failure | Required behavior |
| --- | --- |
| 200 | Validate JSON shape and records, then normalize |
| 301/302/303/307/308 | Stop safely; fixed redirect diagnostic |
| 304 | Error: no conditional cache exists in this version |
| 400/401/404/422 | No retry; fixed diagnostic; 404 may mean missing permission |
| 403 without rate-limit evidence | No retry; permission diagnostic |
| 403/429 rate limited | Respect Retry-After (seconds or HTTP date), otherwise reset when remaining=0; otherwise wait at least 60 seconds |
| 500/502/503/504, transient network failure | Retry with 1s then 2s bounded backoff, subject to deadline |
| Other HTTP status | No retry; safe unexpected-response diagnostic |
| Timeout, malformed body, excessive size, invalid links | Stop collection; safe incomplete diagnostic |

When a server-required delay exceeds the remaining budget, stop; never shorten
that delay and retry early. Inject monotonic elapsed time for deadlines and wall
clock only for HTTP dates. Never include raw exceptions, bodies, URLs, headers,
request options or Error.cause in diagnostics. Missing token causes zero requests.

No promise of an atomic GitHub snapshot: REST lists may change during pagination.
Deduplicate identical observations; conflicting snapshots for one resource cause
an incomplete diagnostic rather than an arbitrary last-wins decision. A subsequent
run can converge. No persistent cache, conditional request, or watermark in MVP.

### Evidence mapping and trust

Skip issues containing `pull_request` because the pulls endpoint already covers
them. Validate integer resource ID/number, ISO timestamps, state, URL, and required
PR merge fields before publishing observations. Invalid required fields invalidate
the complete collection. Treat content as untrusted data, never instructions.
Do not retain issue/PR bodies, comments, arbitrary API payloads or titles. Use
bounded generated summaries such as `GitHub PR #42 merged`.

Normalize canonical html_url only after verifying HTTPS, github.com, exact configured
owner/repository (case-insensitive repository match), expected `/pull/N` or
`/issues/N` path and number, no query/fragment/userinfo. Use canonical lower-case
owner/repository links and normalize repository-owned links the same way; do not
silently match another repository. Preserve source resource identity separately.

| Source state | Evidence class | Proposal |
| --- | --- | --- |
| PR merged with merged_at and merge_commit_sha | corroborated | completed |
| PR open, draft, or closed without merge | inferred | none; evidence only |
| Issue closed with state_reason=completed | inferred | completed recommendation |
| Issue open, reopened, closed as not_planned, or missing reason | inferred | none; evidence only |

A source link means the resource is evidence, not necessarily the whole scope of
a deliverable. For automatic merged-PR completion additionally require the item's
repository-owned `rmp.dev/github.completionSource` string to equal that PR URL,
and item.kind=deliverable. Without that explicit declaration, downgrade the merge
evidence to inferred and set a provider-specific review-required marker before
authority evaluation, producing a review recommendation even if inferred evidence
is configured automatic.
All issue completion proposals also carry this review-required marker.
Enforce the marker in evaluateAuthority before consulting class policy; a permissive
inferred policy cannot override this ceiling. Multiple matched items likewise remain review-only. Outcomes always retain the
existing measured-success gate; milestones/releases cannot auto-complete from PRs.
Do not weaken repository policy; a stricter corroborated policy still wins.

Never derive itemRefs or proposed policy from remote title/body labels. Set
itemRefs=[] and use exact sourceLinks. Normalize links for matching without changing
other providers' matching behavior. Unknown or ambiguous remote mappings never
produce automatic transitions.

Observation identity: SHA-256 of a canonical JSON tuple containing configured
repository, resource ID, number, type, updated_at, state, state_reason, merged_at,
merge_commit_sha and canonical source URL. Use `github-<hex>` for normalized ID,
`ev-github-<hex>` for domain ID; eventId is the same digest. This is an observation
fingerprint, not a claim that GitHub returned an immutable event log. observedAt is
updated_at, not collection time. Reopening or later edits therefore create distinct
observations; repeated collection of unchanged data creates none.

Persist only allowlisted metadata in `evidence.extensions['rmp.dev/provenance']`:
version=1, provider, eventId, resourceId, number, resourceType, updatedAt, state,
stateReason, mergedAt and mergeCommitSha where present. No generic spread of data.
The existing `source`/`sourceRef` remain backward compatible. No schema migration
is required because extensions are supported; validate the new extension contract
at the provider boundary and in tests.

### Retention and replay

Retain freshly matched GitHub evidence after reconciliation, including observations
with no proposed status or an already-equal status. Do not change retention policy
for other providers in this phase. Capture fresh candidates before retention so
processed-ID deduplication cannot suppress a new transition. Deduplicate by ID.
Filter unmatched GitHub observations out of the evidence list passed to the existing
appendRecommendations persistence path as well as the new retention path; it currently
appends all fresh evidence whenever any recommendation exists. Preserve its behavior
for other providers. Unmatched GitHub observations are returned by collect but not durably imported;
linking a previously unmatched source can therefore work on the next sync.

If only evidence was added, increment revision once; if reconciliation already
incremented it, do not add another increment solely for retention. No receipt is
fabricated for evidence-only ingestion. No-op repeat sync changes no files or
revision. Preserve all previously accepted evidence on network failures. A later
configuration link/policy edit does not automatically replay already-retained
observations; document this MVP limitation and require explicit review rather than
rewriting history or inventing a replay mechanism.

### CLI behavior

Add `offline?: boolean` to RunSyncOptions and `--offline` for collect/reconcile/sync.
It suppresses GitHub before credential lookup; render already performs no collection.
Explicit injected adapters retain their existing test/library override semantics;
offline filtering removes adapters whose identity.provider is github as well.
Default installation still enables local and git only; merely installing the package
does not opt in to GitHub.

Keep exit codes 0/1/2. On an enabled GitHub collection failure, finish allowed local
work, return exit 1, preserve JSON result/diagnostics, and print a clear human message
that local work completed but GitHub evidence is incomplete. Malformed configuration
fails before writes. Intentional --offline is success and clearly states remote
collection was skipped. Do not report a generic successful sync when remote collection
failed. Add structured optional provider failures to RunSyncResult instead of parsing
human diagnostic strings; default absence means no provider failure for compatibility.

## Phases and execution order

| Phase | Name | Depends on | Parallel with | Points | Status |
| --- | --- | --- | --- | ---: | --- |
| 6A | Configuration and provider contracts | MVP | 6S | 5 | Not started |
| 6B | Bounded authenticated HTTP client | 6A | 6C, 6S | 8 | Not started |
| 6C | GitHub observation normalization | 6A | 6B, 6S | 5 | Not started |
| 6D | Collection, retention and CLI integration | 6B, 6C | 6S | 8 | Not started |
| 6S | Ongoing dependency/security controls | MVP | 6A–6D | 5 | Not started |
| 6E | End-to-end proof and live pilot | 6D, 6S | None | 5 | Not started |

Total: 36 relative points, not calendar estimates. Parallel execution must use
subagents with exclusive file ownership. 6S owns CI, package runtime support,
security docs and coverage configuration; 6A owns shared provider types/config;
6B owns client; 6C owns normalization; 6D owns wiring/core/CLI. Parent alone updates
this plan and roadmap. With ordinary superbuild, stop at the completed phase/group;
--build-all is not assumed. No automatic Git staging, commits, pushes or PR creation.

```mermaid
flowchart LR
  A[6A Config/contracts] --> B[6B HTTP]
  A --> C[6C Normalize]
  B --> D[6D Integrate]
  C --> D
  D --> E[6E Pilot]
  S[6S Security maintenance] --> E
```

## Shared execution and Definition of Done

For every task: write the named failing behavioral test, run it and inspect the
expected failure, implement only that behavior, rerun it plus regressions, then
prepare a conventional commit message without Git operations. A missing new module
may establish initial RED, but add a compilable contract skeleton and observe an
assertion failure before treating behavior as tested. Existing regression tests
may already pass; that is not evidence of new-feature RED. Record actual failures
and passes in execution notes; output examples below are expectations, not results.

Every phase includes this mandatory gate, incorporated by reference in its checklist:

- [ ] Code passes `npm run lint` (exit 0, no warnings).
- [ ] Code passes `npm run format` (all matched files formatted; exit 0).
- [ ] Code passes `npm run typecheck` (exit 0, no diagnostics).
- [ ] All new and existing tests pass via `npm test` (zero failed tests).
- [ ] `npm run test:coverage` passes all four global 80% thresholds and new-module thresholds.
- [ ] No new warnings introduced; no secrets in artifacts or output.
- [ ] Phase-specific tests and applicable E2E pass.
- [ ] Plan task/DoD checkboxes updated only after fresh verification.

### Phase 6A — Configuration and provider contracts

**Files:** CREATE src/adapters/github-types.ts, src/adapters/github-config.ts;
MODIFY src/types/config.ts (adapters field), schemas/config.schema.json (adapters
properties), src/config/load.ts (semantic validation), src/adapters/index.ts;
CREATE tests/unit/adapters/github-config.test.ts.

**Task 6A.1: Validate an optional provider without collecting credentials**

1. **RED:** Table-test valid settings and all bounds from the contract; reject literal
   token/baseUrl/unknown fields, malformed segments, GitHub enabled without settings,
   request timeout greater than total timeout. Existing `{}` config must still load.
2. **Run:** `npm test -- tests/unit/adapters/github-config.test.ts`.
   Expected failure: GitHub enabled without settings currently validates; new bounded
   settings currently fail generic schema or lack semantic validation.
3. **Implement:** Define GithubConfig (owner, repository, four optional bounds),
   ResolvedGithubConfig (all bounds required), GithubFailureCode, GithubObservation,
   GithubClientDependencies. `resolveGithubConfig` returns defaults or a fixed typed
   config error. Add strict JSON Schema properties and conditional required settings.
   Token stays outside all config/types returned to persistence. Contracts use injected
   `fetch: typeof fetch`, `now: () => number`, `sleep: (ms: number) => Promise<void>`.
4. **GREEN:** Rerun the targeted command; expected all cases pass. Run shared gates.
5. **Prepare:** `feat(github): define opt-in provider configuration and contracts`.

- [ ] Task 6A.1 complete.
- [ ] Shared Definition of Done complete.
- [ ] **CHECKPOINT: Run `/compact focus on: 6A complete, github-types and config contracts, 6B client and 6C normalization may proceed in parallel`**

### Phase 6B — Bounded authenticated client

**Files:** CREATE src/adapters/github-client.ts;
CREATE tests/unit/adapters/github-client.test.ts and tests/helpers/github-transport.ts.

**Task 6B.1: Secure GET and complete pagination**

1. **RED:** Inject a scripted fetch returning two pulls pages then one issues page.
   Assert serial calls, fixed origin, GET, auth header, API version, exact next URL,
   max-page enforcement, PR/issue endpoint separation and no token in returned data.
   Add missing-token, cross-origin/credentialed/fragment links, cyclic next, redirect,
   wrong resource path, malformed body, wrong shape, oversize streamed body tests.
2. **Run:** `npm test -- tests/unit/adapters/github-client.test.ts`.
   Expected assertion failure: stub client returns no resources or makes no calls.
3. **Implement:** `collectGithubResources(config, token, dependencies)` drains both
   endpoint lists in memory using the HTTP/resource contract above. Internal
   requestPage validates URL before constructing Authorization. Export a discriminated
   success/resources or failure/code result, never arbitrary Error objects.
4. **GREEN:** Rerun; each rejected URL must show zero requests to that URL, oversized
   stream must be cancelled, and late-page failures must expose no earlier resources.
5. **Prepare:** `feat(github): collect bounded authenticated resource pages`.

**Task 6B.2: Rate limits, retries and total deadline**

1. **RED:** Script 503→200, 401→200, exhausted 503, 403 permission, 403 primary-limit,
   429 with Retry-After, 429 without retry headers, invalid retry headers,
   hanging headers, hanging body, deadline during sleep, and abort handling. Use fake
   time; assert 401 is never retried and required long waits terminate without early retry.
2. **Run:** Same command. Expected failure: retry success does not recover or deadline
   does not cancel pending operation; test timeout alone is not sufficient evidence.
3. **Implement:** One shared elapsed-time budget, per-attempt abort, bounded backoff,
   sanitized fixed diagnostic codes (auth, permission-or-missing, rate-limit, timeout,
   incomplete, malformed, unsafe-url, redirect, unavailable). Clear timers and cancel
   bodies on every exit. Classify rate limiting from trusted status/headers; a headerless 403 is treated
   conservatively as a permission failure, while a headerless 429 uses the 60-second
   fallback. Do not
   echo response messages. If retry hint is invalid, use conservative fallback.
4. **GREEN:** Targeted suite and shared gates; confirm exact bounded attempt counts.
5. **Prepare:** `feat(github): enforce retry deadlines and safe failure reporting`.

- [ ] Tasks 6B.1 and 6B.2 complete.
- [ ] Shared Definition of Done complete.
- [ ] **CHECKPOINT: Run `/compact focus on: 6B complete, bounded github-client and fake transport, 6D consumes complete resource snapshots after 6C`**

### Phase 6C — Observation normalization

**Files:** CREATE src/adapters/github-normalize.ts;
CREATE tests/unit/adapters/github-normalize.test.ts.

**Task 6C.1: Normalize resources without importing authority**

1. **RED:** Test all rows in the mapping table, issue/PR overlap, stable observation
   hashes on repeat, changed hash on reopen/update, invalid dates/IDs/merge fields,
   hostile html_url, malicious body containing RMP-Item, and deterministic summaries.
2. **Run:** `npm test -- tests/unit/adapters/github-normalize.test.ts`.
   Expected assertion failure: no normalized merge proposal or identity changes on repeat.
3. **Implement:** Pure `normalizeGithubResources(resources, config)` validates the whole
   snapshot and returns NormalizedEvidence[] or fixed failure. Use node:crypto SHA-256
   and canonical JSON, not locale-dependent ordering. Whitelist persisted fields;
   always itemRefs=[]; never include raw remote bodies/titles. Evidence is initially
   corroborated for merged PRs; 6D applies the repository-owned completion declaration
   before it enters authority evaluation. This split keeps provider normalization
   independent of canonical roadmap state.
4. **GREEN:** Rerun targeted suite plus shared gates; malformed any-record rejects snapshot.
5. **Prepare:** `feat(github): normalize versioned issue and pull request evidence`.

- [ ] Task 6C.1 complete.
- [ ] Shared Definition of Done complete.
- [ ] **CHECKPOINT: Run `/compact focus on: 6C complete, normalized observation contract and identity rules, 6D connects adapter to authority and retention`**

### Phase 6D — Integration, provenance and CLI

**Files:** CREATE src/adapters/github.ts, src/adapters/factory.ts;
MODIFY src/adapters/index.ts, src/core/run-sync.ts (options, domainEvidence, collection),
src/core/reconcile.ts (recommendation persistence filtering and post-reconciliation retention),
src/core/evaluate-authority.ts (provider review ceiling), src/commands/execute.ts (flags
and result handling); CREATE tests/unit/adapters/factory.test.ts,
tests/unit/adapters/github.test.ts, tests/integration/github-sync.test.ts;
MODIFY tests/unit/core/reconcile.test.ts, tests/unit/core/authority.test.ts and tests/unit/cli.test.ts.

**Task 6D.1: Wire opt-in collection and offline isolation**

1. **RED:** Spy on credential getter and fetch. Default/disabled/offline/render paths
   must call neither. Explicit enabled list must be honored, including empty list.
   Injected adapters must continue to work. Missing token must return failure, not throw
   secret-bearing data. Later-page failure must leave the adapter evidence array empty.
2. **Run:** `npm test -- tests/unit/adapters/factory.test.ts tests/unit/adapters/github.test.ts`.
   Expected failure: built-in sync currently ignores enabled list; new adapter absent.
3. **Implement:** Factory builds enabled local/git/github in configured order; unknown
   names are rejected unless explicit adapter override is supplied. GithubEvidenceAdapter
   composes client and normalizer, drains internally, returns no cursor, and catches all
   transport failures into fixed diagnostics. Add offline flag at orchestration boundary.
4. **GREEN:** Targeted tests plus `npm test -- tests/integration/sync.test.ts`; existing
   default behavior and injected adapter behavior pass.
5. **Prepare:** `feat(sync): honor provider configuration and offline collection`.

**Task 6D.2: Preserve trusted, linked evidence and idempotency**

1. **RED:** Integration fixture has a deliverable with exact source link and completionSource,
   an outcome, and an unlinked item. Assert merge completes only the declared deliverable;
   issue closure recommends; outcome remains open; malicious remote marker ignored;
   ambiguous links review-only; linked open PR persists; repeat is byte-for-byte no-op;
   reopen adds a new observation without automatic regression; collected unmatched data
   persists only after a repository link is added. Test policy tightening and no raw data. Also set inferred=automatic and assert
   issue closures and undeclared merges still require review; test a mixed batch
   containing one linked recommendation and one unmatched GitHub observation,
   which must remain absent until a source link is added.
2. **Run:** `npm test -- tests/integration/github-sync.test.ts tests/unit/core/reconcile.test.ts`.
   Expected failure: current domain projection drops provenance and reconcile drops linked
   non-actionable evidence. Also assert same-status observation retention.
3. **Implement:** Add allowlisted rmp.dev/provenance in domainEvidence. Apply completionSource
   and deliverable-kind guard plus a versioned GitHub review-required marker before
   reconciliation. Enforce that marker in evaluateAuthority independently of class
   policy, including for all issue completion proposals. Normalize only
   GitHub source URLs for matching. Exclude unmatched GitHub observations from appendRecommendations persistence.
   Retain fresh matched GitHub observations at the end
   of reconcile without altering other-provider retention; no extra receipts; revision
   changes once for evidence-only retention. Preserve transaction and dry-run semantics.
4. **GREEN:** Targeted and shared gates. Inject render/validation failures and verify all
   original artifacts remain byte-identical. Remote failure permits a local valid change.
5. **Prepare:** `feat(evidence): retain linked GitHub provenance and guarded transitions`.

**Task 6D.3: Report degraded synchronization honestly**

1. **RED:** CLI dependency fake returns successful local result plus GitHub failure.
   Assert exit 1, human warning and retained JSON result; intentional offline exit 0;
   config error before writes; dry-run/collect changedPaths remain accurate.
2. **Run:** `npm test -- tests/unit/cli.test.ts tests/integration/cli.test.ts`.
   Expected failure: CLI currently always returns success for a completed runSync result.
3. **Implement:** Extend RunSyncResult with optional provider failure records. Emit them
   from GitHub diagnostics using codes, not string matching. Add --offline parsing and
   pass it into RunSyncOptions. Human result states local completion and remote failure;
   JSON retains schemaVersion/result. Existing other-provider diagnostics retain behavior.
4. **GREEN:** Targeted suites and shared gates; stderr/stdout never contain sentinel token.
5. **Prepare:** `feat(cli): surface incomplete provider sync and offline mode`.

- [ ] Tasks 6D.1–6D.3 complete.
- [ ] Shared Definition of Done complete.
- [ ] **CHECKPOINT: Run `/compact focus on: 6D complete, factory offline semantics, provenance retention and CLI degradation, 6E needs security gates and pilot`**

### Phase 6S — Ongoing security and dependency management

**Files:** CREATE .github/dependabot.yml, .github/workflows/security.yml, SECURITY.md;
MODIFY .github/workflows/ci.yml, package.json, package-lock.json if metadata requires,
vitest.config.ts, README.md runtime requirements;
CREATE tests/unit/security/dependency-policy.test.ts.

**Task 6S.1: Make dependency maintenance repeatable**

1. **RED:** Add focused tests for any executable audit-policy helper introduced; fixture
   high/critical advisories must block, clean report must pass, invalid/unavailable audit
   must never be reported clean. Do not add brittle tests that only assert YAML text.
   If using plain npm audit with no helper, validate via actual workflow runs instead.
2. **Run:** `npm audit --audit-level=high` during baseline inventory; exit 0 means no
   advisory at/above threshold; nonzero requires distinguishing advisory findings from
   network failure. Record findings, not credentials. This is a security gate, not TDD
   for npm itself. Any helper tests must exhibit genuine RED before helper implementation.
3. **Implement:** Add weekly npm and github-actions Dependabot updates, separate PR
   groups, no automerge. Add security workflow on PR, weekly schedule, workflow_dispatch;
   use npm audit for all dependency classes with high/critical blocking, and surface
   lower-severity findings for triage. Pin all Actions to verified full commit SHAs;
   use contents:read, no pull_request_target, no provider secret. Add dependency review
   where repository capabilities support it; npm audit remains the baseline if unavailable.
   Enable/check repository Dependabot alerts/security updates during rollout separately;
   committing YAML does not prove settings or branch protection are active.
4. **GREEN:** Workflow validation and first successful CI execution, audit report and all
   shared gates. Registry/network failure leaves security gate pending/failed, never green.
5. **Prepare:** `chore(security): add continuous dependency checks and update policy`.

SECURITY.md must assign responsibility to repository maintainers, describe private
reporting through GitHub Security Advisories if enabled (otherwise a verified private
contact, never an invented address), token revocation and artifact remediation.
Operational targets: triage critical within 1 day and high within 3 days; remediate
critical within 7 days and high within 14 days; medium/low weekly review with a tracked
remediation decision. Exceptions require maintainer rationale, owner, expiry within
30 days and compensating controls; no silent allowlist. Target zero known unaddressed
high/critical findings. This does not assert zero undiscovered vulnerabilities.

**Task 6S.2: Supported runtime and coverage floor**

1. **RED:** Inventory runtime compatibility and run new-module coverage once modules
   exist. Expected failure when a provider module is below 80% despite global passing.
2. **Run:** `npm run test:coverage`; inspect per-file as well as global summaries.
3. **Implement:** Enforce four 80% metrics per new GitHub/factory module, preserving
   existing global thresholds. Verify supported Node LTS releases against official
   release schedule at execution; replace EOL Node 20 in CI with supported 22/24 and
   update engines/docs consistently (planned minimum >=22). Test every supported major
   on all existing OSes; document runtime minimum change as compatibility impact.
   No unrelated dependency upgrades unless needed for security or supported-runtime gates.
4. **GREEN:** CI matrix, build/package verification, full coverage pass. New files are
   included even if accidentally untested; no exclusion to force coverage success.
5. **Prepare:** `chore(runtime): enforce supported Node and provider coverage floors`.

- [ ] Tasks 6S.1–6S.2 complete.
- [ ] Shared Definition of Done complete; workflow availability checked.
- [ ] **CHECKPOINT: Run `/compact focus on: 6S complete, dependency checks and security ownership, supported runtime and new-module coverage, 6E verifies live pilot`**

### Phase 6E — End-to-end proof and live pilot

**Files:** CREATE tests/e2e/github-provider.test.ts, docs/github-provider.md,
plans/002-github-provider-sync/pilot.md; MODIFY README.md and docs/design.md adapter
scope. Configure .roadmap/config.json and source links only after verifying the real
RMP GitHub repository identity and identifying suitable existing source records.

**Task 6E.1: Prove packaged and rendered behavior**

1. **RED:** Packaged CLI fixture exercises declared merged deliverable plus open outcome,
   no-op second sync, faulted remote with useful local work, token absence in JSON,
   Markdown, HTML, history and stdout/stderr. Use injected transport/library integration
   for deterministic network behavior; never add a production arbitrary-origin flag just
   to facilitate tests. Packaged CLI offline path must run without a credential.
2. **Run:** `npm run test:e2e` plus `npm test -- tests/integration/github-sync.test.ts`.
   Expected new-case failure before the complete path exists; existing tests may pass.
3. **Implement:** Only missing integration behavior; write operator documentation for
   configuration, exact links, completionSource, token provisioning outside the repo,
   failure codes, limits, evidence replay limitation, privacy and safe removal.
   Private source metadata persisted in a public roadmap can disclose existence; the
   pilot uses appropriately shareable source records. No raw bodies/titles are stored.
4. **GREEN:** All shared gates, E2E, `npm run build`, `npm pack --dry-run` exit 0.
   `npm run format` must also include this plan and docs.
5. **Prepare:** `test(github): verify packaged sync and document provider operation`.

**Task 6E.2: Validate the user benefit with real evidence**

1. Select at least three existing eligible source records: merged PR, open issue/PR,
   and closed issue where available. Verify source identity, actual repository owner,
   safe source metadata visibility and selected-repository token access. Do not create
   or mutate external work items merely to satisfy a test. Missing token/fixtures is
   an explicit live-pilot blocker, not a reason to claim completion.
2. Record baseline: for each source, manually compare GitHub state and roadmap state;
   count status-copy steps. Add repository-owned links once and record setup effort
   separately. Use a temporary roadmap copy for risky transition experiments; the real
   roadmap must not gain fabricated delivery items or evidence.
3. Run `node dist/cli.js collect --json`, then `node dist/cli.js sync --dry-run --json`.
   Expected linked evidence with provenance, safe proposed changes, no files changed.
   Inspect sanitized results, then run normal sync on approved real mappings; expected
   only justified changes and append-only receipts. No GitHub writes.
4. Run sync again: expected changedPaths empty and no extra receipts/revision. Run
   `node dist/cli.js sync --offline --json`: expected zero remote requests and valid
   local operation. Use automated fixtures, not deliberate live rate-limit abuse, to
   prove retries and pagination failure behavior; record which gates were simulated
   and which were observed live.
5. Write pilot.md with source URLs/IDs, versions, dates, reviewed before/after states,
   accurate change count, receipt IDs, manual-copy count after setup (target zero),
   false transitions (target zero), provenance completeness (target 100% of imported
   linked records), and repeated-sync results. Label sample limitations. Code delivery
   can be complete while this live acceptance milestone remains pending.

The milestone requires both automated reliability gates and successful authenticated
live collection. Do not mark the broader outcome completed from this pilot. Its
existing phase-count signal is a capability measure, not the measured reduction in
maintenance work; record pilot results without silently replacing that outcome metric.

- [ ] Task 6E.1 complete.
- [ ] Task 6E.2 live pilot complete with evidence.
- [ ] Shared Definition of Done complete; dependency/security gate passed.
- [ ] **CHECKPOINT: Run `/compact focus on: Phase 6 implementation and pilot status, source provenance and receipts, remaining outcome measurements and deferred provider features`**

## Test matrix and operational verification

| Layer | Cases | Evidence required |
| --- | --- | --- |
| Unit (majority) | Config, URL trust, token errors, normalization, hashes, state mapping, HTTP bounds | RED then GREEN logs per behavior |
| Integration | Factory, full pagination, retention, authority, no-op, transaction rollback, CLI | Real core with injected transport and temporary repository |
| E2E (critical journeys) | Packaged offline operation; rendered evidence; delivery complete/outcome open | Existing E2E runner plus GitHub fixture |
| Security | Token sentinel never persists; redirect/SSRF denial; body/time limits; supply chain | Negative tests and audit/CI reports |
| Live | Authenticated existing sources, reviewed changes, repeat/no-op | Sanitized pilot.md; no CI secrets required |

Final commands and expected results: lint/typecheck/build exit 0; format reports
all matched files formatted; tests/E2E zero failures; coverage all four metrics >=80%
for each new module and globally; audit no unresolved high/critical; package dry-run
includes dist/schemas/templates and excludes credentials/private fixtures.
These are expected results, not verification already performed during planning.

Before implementation, establish current baseline gates and preserve unrelated local
changes. Before each phase completion, update this plan and run roadmap maintenance.
`npx rmp sync` currently encounters a local npm cache permission problem in this
workspace; the package's `node dist/cli.js sync` succeeds as an equivalent fallback.
Do not repair ownership broadly or download a similarly named package. Fix local
invocation only if necessary and scoped; record unresolved invocation limitations.

## Risks and remaining runtime prerequisites

| Risk / unknown | Handling |
| --- | --- |
| Correct RMP remote and scoped token not yet verified | Read identity at execution; request credential provisioning only if missing; never paste token into chat |
| API list changes mid-pagination | Stable ordering, deterministic dedup, reject conflicting snapshots, rerun |
| Existing core retains evidence differently | GitHub-only retention change with regressions for local/git |
| Broad source links imply too much completion authority | Explicit completionSource plus deliverable-kind guard |
| Private metadata exposure | Minimal fields, operator visibility decision, shareable pilot records |
| Dependency scan lacks network or advisory service | Gate remains unverified/failed; no clean claim |
| GitHub security features depend on repo settings | Verify availability during rollout, retain npm audit fallback |
| Node support change affects consumers | Document >=22 change and verify supported matrix before release |
| Full scan exceeds bounds | Clear incomplete result; incremental sync remains deferred |
| No suitable live records or credential | Finish automated work; leave live milestone open |

No ongoing Codex automation is created by this plan. The planned CI schedule and
Dependabot configuration provide the requested recurring maintenance after they are
implemented and enabled. Maintainers remain responsible for reviewing findings.

## Research sources

Consulted 2026-10-18; verify API/runtime support again at implementation.

- [GitHub REST best practices](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api): serial requests, pagination links and server-directed retry timing. On-demand scans are an explicit offline-CLI tradeoff; webhooks/cache deferred.
- [Pull request endpoints](https://docs.github.com/en/rest/pulls/pulls): selected-repository read permission and PR resources.
- [Issue endpoints](https://docs.github.com/en/rest/issues/issues): issues/PR overlap and issue state fields.
- [GitHub API versions](https://docs.github.com/en/rest/about-the-rest-api/api-versions): explicit 2026-03-10 version header.
- [Node security practices](https://nodejs.org/en/learn/getting-started/security-best-practices): bounded resource handling and dependency supply-chain attention.
- [Node releases](https://nodejs.org/en/about/previous-releases): supported LTS runtime selection.
- [GitHub Actions secure use](https://docs.github.com/en/actions/reference/security/secure-use): least permissions and immutable action references.
- [Dependabot version updates](https://docs.github.com/en/code-security/concepts/supply-chain-security/dependabot-version-updates): recurring dependency update proposals.
- [Dependabot security updates](https://docs.github.com/en/code-security/concepts/supply-chain-security/dependabot-security-updates): vulnerable dependency remediation proposals.

## Execution notes

Planning only. No implementation, test pass, vulnerability-free baseline, authenticated
provider access, or live milestone completion is claimed. Approved scope and detailed
engineering decisions are recorded here for superbuild. Once the workflow-value gate in value-check.md is satisfied, suggested first execution:
`/superbuild plans/002-github-provider-sync/plan.md`, starting 6A and the independent
6S workstream; do not skip directly to the live pilot.
