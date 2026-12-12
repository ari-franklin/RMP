# Connect a roadmap to Notion, read-only

**RMP • Priority 1 • Implementation plan • 12 December 2026 • Draft for review**

RMP-Item: del-notion-content-sync

Parent outcome `out-connected-roadmap-evidence` · Follow-up to [plan 003](../003-notion-content-sync/plan.md) · [Existing provider behavior](../../docs/notion-provider.md)

## Executive summary

A team should be able to use a Notion source it already maintains to understand what changed on its roadmap. Connecting is optional. A repo without a connection must work offline exactly as it does today. RMP reads only the scope the user selects. It never edits Notion.

**Why this changes priority 1.** The prior plan coupled the connector to an editorial calendar. That calendar demonstrated useful pieces of the integration. A product team with a completely different workflow should get value without adopting editorial statuses, queue limits or custom tabs. The first release ends with evidence from an isolated comparison and a release decision. No existing installation is switched.

[Requirements](#requirements) · [Architecture](#architecture) · [Work plan](#work-plan) · [Browser acceptance](#browser-acceptance) · [Verification](#verification) · [Release decision](#release-decision)

## Requirements

Source: product owner’s Superplan interview and RMP roadmap revision 30. Type: product integration and reliability.

| Owner requirement                       | Observable result                                                                                                                                       |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Optional, domain-independent connection | A non-editorial project connects with its own vocabulary. Local-only repos need no token, extra files, new network calls or migration.                  |
| Read-only source                        | Only schema reads and data queries. No editing pages, adding properties, marking work complete in Notion, background polling or webhooks.               |
| Work through outages                    | Show the time of the last complete read and whether the latest attempt succeeded, failed or was skipped. Never replace good data with a partial result. |
| Local credentials                       | An operator supplies a read-only credential locally. No credential in arguments, config, generated files, diagnostics, logs, browser or CI.             |
| Prove correctness                       | At least 80% new-code coverage, full regression suite and a real comparison with zero false changes. Synthetic passes alone leave release pending.      |

**Excluded.** No Blogging migration or cutover, writeback, hosted service, dashboard redesign, backlog import, GitHub connector or changes to the other four bets. No automatic inference of outcomes from task completion. No production operations during planning.

### What already exists

| File and lines at planning time                                             | Reuse and test evidence                                                                                                | Change                                                                                                           |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `src/adapters/notion-client.ts:20–141`                                      | Fixed origin, versioned requests, redirect refusal, byte and time limits. Unit tests with fake clock.                  | Separate transport settings from editorial property requirements.                                                |
| `src/adapters/notion.ts:71–230`                                             | Property IDs, cursor validation, complete snapshot, typed failures. Adapter tests cover repeats and partial responses. | Keep editorial normalization behind its own entry point. Never assume every source is a set of posts.            |
| `src/core/run-sync.ts:150–417`                                              | Collect outside lock, reread, validate, transact. Integration tests exercise recovery.                                 | The current success path without a content policy reports a schema failure. Give generic sources their own path. |
| `src/core/source-health.ts:1–60`, `src/server/local.ts:187–239`             | Escaped notices and locally rendered saves.                                                                            | Select health by configured source and mapping. Page loads and saves must not make provider requests.            |
| `src/content/notion-policy.ts:82–266`, `src/content/project-notion.ts:115+` | Existing opt-in calendar behavior, tested separately.                                                                  | Leave these and both calendar templates out of generic execution.                                                |

**Refactoring assessment.** The request client and transaction boundaries are reusable. Extract the narrow transport contract under characterization tests. Keep the new projection pure. Avoid a rewrite of the sync coordinator or a requirement to migrate existing users. The older N5 visual acceptance is evidence for compatibility only. Its NS security work carries forward. Its N6 cutover is outside this plan.

**Stack.** TypeScript ESM, Node, npm lockfile, native fetch, Ajv, Vitest/V8, Playwright Chromium, ESLint and Prettier. Use Node 22.14+ or 24 for the development checks. No new service or package required. The package currently declares Node ≥20. Keep runtime support changes separate. AGENTS.md describes the maintenance lifecycle, so the stack was verified from source and official references.

### Research applied

- [Notion database discovery](https://developers.notion.com/reference/retrieve-a-database), [schema](https://developers.notion.com/reference/retrieve-a-data-source) and [queries](https://developers.notion.com/reference/query-a-data-source). A database can have distinct data sources. Use stable IDs, never select a source by position, and follow cursors even on short pages.
- [Notion capabilities](https://developers.notion.com/reference/capabilities) and [limits](https://developers.notion.com/reference/request-limits). Request read content only. Respect retry delays within the existing deadline and fail closed on incomplete reads.
- [TypeScript strictness](https://www.typescriptlang.org/tsconfig/strict.html) and [Node security guidance](https://nodejs.org/learn/getting-started/security-best-practices). Validate unknown input before using it and isolate test credentials.
- [GitHub Actions security](https://docs.github.com/en/actions/reference/security/secure-use) and [Dependabot configuration](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/configure-version-updates). Pin actions, minimize permissions and use reviewed dependency proposals.

### User journey and choices

1. Start from an ordinary repo. Share only the selected Notion database with a connection that has read access. Keep the token in a local secret store and inject it into the RMP process as `RMP_NOTION_TOKEN`. Do not ask for it in chat.
2. Inspect the data source locally. Select fields by their stable Notion property IDs. Link a Notion row to an existing RMP item explicitly. The connection must work with labels such as Investigating and Verified, with no concept of posts or publishing.
3. Run `npx rmp sync --dry-run --json`. Review planned matches, unmatched counts, unknown statuses and proposed local differences. Only a normal sync should persist results. A user can remove the connection without losing local work.
4. Whenever RMP refreshes, show what came from Notion, how recent it is and which item it concerns. Preserve local priorities, curation, history and human decisions.

**Proposed boundaries.** One selected data source per repo for the first release. A title and a status or select property are configurable. Explicit page-to-item links limit imported evidence. No cross-database joins or unbounded workspace search. Suggestions never change a local status. A future review flow can use RMP’s existing approval and receipt rules. Review these boundaries before implementation.

## Architecture

```mermaid
flowchart LR
  Owner[Maintainer] --> Config[Opt-in repository settings]
  Agent[Agent or CLI] --> Sync[runSync]
  Config --> Sync
  Sync -->|disabled| Local[Existing local and Git reconciliation]
  Sync -->|generic source enabled| Reader[Bounded Notion reader]
  Env[Local process credential] --> Reader
  Reader -->|read schema and query| Notion[Selected Notion data source]
  Reader -->|complete result| Links[Explicit matches and field mapping]
  Reader -->|incomplete or offline| Health[Last successful read and warning]
  Local --> Review[Local result plus read-only evidence]
  Links --> Review
  Review --> Tx[Validated repository transaction]
  Health --> Tx
  Tx --> Views[Markdown and HTML]
  Sync -->|legacy configuration only| Calendar[Existing editorial projection]
```

**Boundary.** Reuse the transport and completeness checks. Do not invoke `previewNotionMigration`, `projectNotionWorkflow`, or source mirror authority for generic data. Preserve existing calendar configuration. Reject ambiguous double activation before credentials are read. A connected repo needs no neighboring checkout, custom HTML transform or content policy.

### Data and example

Merge this example under the existing config, preserving authority, views and other adapters. All example IDs are synthetic.

```json
{
  "adapters": {
    "enabled": ["local", "git", "notion-source"],
    "notionSource": {
      "dataSourceId": "11111111-1111-4111-8111-111111111111",
      "titlePropertyId": "title",
      "statusPropertyId": "status",
      "statusMap": { "review": "active", "verified": "completed" },
      "links": { "22222222222242228222222222222222": "del-cli" }
    }
  }
}
```

Use a lowercase, hyphenated source UUID, 32 lowercase hex page IDs, stable option IDs as map keys and existing item IDs as values. Reject unknown keys, credentials and duplicate targets. Never match on text similarity. Missing or archived pages, unmapped options and nulls require review. Absence cannot cancel work.

| Artifact                                     | Ownership and lifetime                                                                                                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.roadmap/config.json`                       | Existing schema with additive optional adapter. Remove enabled entry to disconnect. Omit config entirely in untouched repos.                                             |
| `.roadmap/sources/notion-source.json`        | New versioned cache. Store only linked ID, mapped option ID, source edit time, mapping hash and last successful observation. Never persist raw pages or unlinked titles. |
| `.roadmap/sources/notion-source-health.json` | Source and binding fingerprint plus validated SourceHealth. Ignore mismatched health. Never reuse one source’s data for another.                                         |
| `.roadmap/roadmap.json`                      | Existing evidence and review records only. No new items, changed status, horizon, measures or inferred achievement. Preserve historical records on disconnect.           |
| `.roadmap/history.jsonl`                     | Only actual accepted transitions. No receipts for generic observations or suggestions.                                                                                   |
| `ROADMAP.md`, `.roadmap/roadmap.html`        | Freshness and linked changes in ordinary views. No extra tabs required.                                                                                                  |

**Migration.** Additive only. There is no database migration and no conversion of legacy files. First use is a reviewed config addition. Disabling the source skips credential lookup, collection and current notices. Retain accepted history. Remove only the two generic cache files through an explicit local cleanup after disconnect. Re-enable only with a matching fingerprint or a new complete read.

### Request and command contract

- Reuse `Notion-Version: 2026-03-11`. Only HTTPS on `api.notion.com`. GET `/v1/data_sources/{uuid}` verifies source and field types. POST `/v1/data_sources/{uuid}/query` reads pages with `page_size:100` and opaque `start_cursor`. Never follow page URLs, redirects or user-configured hosts. Do not send a token on an invalid binding.
- Existing limits are 10 s per request, 60 s per collection, 20 pages, two retries, 400 ms between starts, 2 MiB per response and 20 MiB total. No partial commit on timeout, invalid schema, repeated cursor, conflicting duplicate ID, incomplete result or missing last page.
- HTTP 200 requires valid JSON, matching identity and full pagination. 401 means authentication failed. 403/404 mean check scope and sharing. 429/529 honor Retry-After when present within budget. 500/502/503/504 use bounded retries. Fail closed on other responses including redirects. Sanitize all failures. Never mark a missing source fresh.
- Existing CLI exits 0 for success and intentional offline, 1 for a degraded online attempt or operational failure, 2 for usage. No new server endpoint. Collect and dry run write no durable state. Render and browser save read local files only. Sync and reconcile write through the existing transaction. The review preview is local and can contain roadmap details.
- View tree: source notice above tabs → Context overview → linked changes → item title, observed status and source link. The same changes appear in Markdown. Distinguish “Last checked” from “changed at.” A failed first read says there is no successful refresh. An outage after success displays the last good view and timestamp.

## Browser acceptance

### Slicing rationale

Use these checks when a roadmap owner can actually make a decision in the browser. Phase 3 is the first point where linked evidence, freshness and saved changes are visible together. Phase 4 verifies the installed experience against a source the owner can inspect independently. Phases 1A–2B remain enabling tasks with automated checks. No new tickets, estimates or dependencies are added to the work plan.

### Story sequence

| Order            | Phase | Story                                                                         | Outcome signal                                                                                  | Size |
| ---------------- | ----- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---- |
| [UAT-01](#uat-1) | 3     | Roadmap owners can weigh a suggestion without losing their own status         | One discrepancy is clear and the local status stays active.                                     | M    |
| [UAT-02](#uat-2) | 3     | Roadmap readers can tell when a source was last checked                       | The reader can identify both times without confusing them.                                      | S    |
| [UAT-03](#uat-3) | 3     | First-time users can recognize a connection that has never worked             | A failed first read cannot be mistaken for a successful check.                                  | S    |
| [UAT-04](#uat-4) | 3     | Roadmap readers can keep working through a failed refresh                     | The previous suggestion and success time survive the failed refresh.                            | M    |
| [UAT-05](#uat-5) | 3     | Roadmap readers can distinguish offline work from a failed connection         | Offline is clearly identified and the previous check remains visible.                           | S    |
| [UAT-06](#uat-6) | 3     | Roadmap owners can save their priorities without losing the freshness warning | The new horizon persists and the last successful time stays unchanged.                          | M    |
| [UAT-07](#uat-7) | 4     | Roadmap owners can verify a suggestion against the right Notion row           | Every reviewed link opens the intended row and the suggested status matches the agreed mapping. | M    |
| [UAT-08](#uat-8) | 4     | Roadmap owners can review unchanged work without duplicate suggestions        | The same set of suggestions appears exactly once per expected difference.                       | S    |
| [UAT-09](#uat-9) | 4     | Roadmap owners can return to local planning after disconnecting Notion        | The local roadmap remains usable without a current Notion notice.                               | S    |

### How to review

- Run the same scenarios in a desktop browser and Codex’s in-app browser. Record each surface separately. No mobile, analytics or monitoring steps. Check only visible behavior. The [technical verification](#verification) still covers credentials, files, network calls and data integrity.
- The implementer prepares the states and supplies the generated roadmap or the running local editor. The reviewer opens the prepared version. Reloading static HTML does not fetch Notion data. Connection setup, refresh and disconnection happen outside the browser.
- Record **Pass**, **Fail** or **Blocked** for each ID and surface, plus a short note for any discrepancy. Leave untested cases unchecked. Missing access or a missing representative case is blocked. Keep private titles, links, IDs and screenshots out of shared notes.
- The examples use the plan’s proposed suggestion-only behavior. A visible suggestion is a prompt for review. No browser approval, connection wizard or writeback is assumed.

### Browser review record

Copy this table into the verification record for each candidate. Use one result per cell. Phase 3 uses prepared examples. Phase 4 repeats them on the installed build and adds the real comparison.

| Check            | Phase 3 desktop | Phase 3 Codex | Phase 4 desktop | Phase 4 Codex | Notes |
| ---------------- | --------------- | ------------- | --------------- | ------------- | ----- |
| [UAT-01](#uat-1) | Pass            | Blocked       | Pass            | Blocked       |       |
| [UAT-02](#uat-2) | Pass            | Blocked       | Pass            | Blocked       |       |
| [UAT-03](#uat-3) | Pass            | Blocked       | Pass            | Blocked       |       |
| [UAT-04](#uat-4) | Pass            | Blocked       | Pass            | Blocked       |       |
| [UAT-05](#uat-5) | Pass            | Blocked       | Pass            | Blocked       |       |
| [UAT-06](#uat-6) | Pass            | Blocked       | Pass            | Blocked       |       |
| [UAT-07](#uat-7) | N/A             | N/A           | Pass            | Blocked       |       |
| [UAT-08](#uat-8) | N/A             | N/A           | Pass            | Blocked       |       |
| [UAT-09](#uat-9) | N/A             | N/A           | Pass            | Blocked       |       |

## Work plan

| Phase | Deliverable                           | Depends on | Parallel with       | Points | Status                |
| ----- | ------------------------------------- | ---------- | ------------------- | -----: | --------------------- |
| 1A    | Credential isolation                  | None       | 1B, 1C              |      3 | Complete              |
| 1B    | Dependency checks                     | None       | 1A, 1C              |      3 | Complete              |
| 1C    | Opt-in settings and source inspection | None       | 1A, 1B              |      5 | Complete              |
| 2A    | Generic collection and storage        | 1A, 1C     | 2B                  |      8 | Complete              |
| 2B    | Link and review rules                 | 1C         | 2A                  |      5 | Complete              |
| 3     | Transaction and presentation          | 2A, 2B     | 1B if still pending |      8 | Browser check blocked |
| 4     | Distribution and real comparison      | 1B, 3      | None                |      5 | Browser checks open   |

**37 points** across seven phases. Longest dependency path is 26 points. Estimates express relative complexity, not days.

```mermaid
flowchart LR
  A[1A] --> D[2A]
  C[1C] --> D
  C --> E[2B]
  D --> F[3]
  E --> F
  B[1B] --> G[4]
  F --> G
```

Use independent branches for concurrent work. Freeze the 1C contract before splitting 2A and 2B. Run shared checks again after merging. File ranges refer to the planning checkout and should be located by symbol after earlier edits. Each phase starts with a behavioral test. A compilation failure alone never satisfies RED. When a symbol is missing, first add its typed boundary with an explicit unsupported result, then observe the behavioral failure. Run all shared gates from Verification after every GREEN. Stage commands are for future execution only. Never auto-commit.

### Local verification for 1A and 1C — 12 December 2026

RMP-Item: del-notion-content-sync

Both phases passed local verification. The owner approved parallel work in one checkout with separate file ownership. Phase 1B awaits a candidate PR.

- [x] 1A rejected credentials assembled from title fragments, preserved the previous cache, checked durable outputs and filtered package child environments.
- [x] 1C validated opt-in settings and link targets before collection, skipped disabled bindings and verified schema-only discovery through the exported client with synthetic responses.
- [x] Node 22.14.0 passed repository formatting, lint, type checking, build, package dry run and roadmap validation. All 427 Vitest tests and 14 Playwright tests passed. Coverage with sequential test files reached 94.60% lines, 88.44% branches, 90.78% functions and 92.92% statements.
- [x] Updated package-lock.json within existing version ranges. After a clean npm ci, both npm audit and npm audit --omit=dev reported zero vulnerabilities, down from 16 and one respectively.
- [x] Repeated the full suite and parallel coverage on the updated lockfile. All 427 tests passed in both runs, with 94.60% lines, 88.40% branches, 90.78% functions and 92.88% statements. All 14 Playwright tests passed. A later run reproduced the intermittent package smoke failure when two suites built into dist concurrently.
- [x] Formatted this plan and verified it separately with Prettier.
- [x] Verified staged whitespace with git diff --cached --check.
- [x] Isolated the smoke build in a disposable sibling of dist. Both suites passed together three times. The staged candidate excludes unrelated local renderer changes. All 426 candidate tests and 14 Playwright tests passed. Parallel coverage reached 94.58% lines, 88.35% branches, 90.72% functions and 92.85% statements.

### Phase 1A — Keep credentials out of artifacts • 3 points

- [x] **Task — Prove isolation with synthetic credentials.** Modify `tests/unit/adapters/notion.test.ts:12–23` (insert after run helper), `src/adapters/notion.ts:179–189`, `tests/e2e/package-fixture.ts:20–29` and `tests/e2e/cli.test.ts:1–8`. The existing client checks raw and decoded JSON before title fragments are joined. Test the normalized result too.

**Step 1 — Write failing tests**

```ts
it('rejects a credential in a composed title', async () => {
  const p = page();
  p.properties.RenamedTitle.title = [token.slice(0, 6), token.slice(6)].map((plain_text) => ({
    plain_text,
  }));
  const result = await run([json(schema()), json(batch([p]))]);
  expect(result.ok).toBe(false);
  expect(JSON.stringify(result)).not.toContain(token);
});
```

Add this Playwright test to the CLI suite using its existing test and expect imports.

```ts
test('keeps local connection variables out of package children', async () => {
  const { run } = await import('./package-fixture.js');
  const names = ['RMP_NOTION_TOKEN', 'NOTION_TOKEN', 'NOTION_API_KEY'];
  const prior = names.map((name) => process.env[name]);
  try {
    for (const name of names) process.env[name] = 'synthetic-only';
    const result = await run(
      process.execPath,
      [
        '-e',
        'console.log(Object.keys(process.env).some(k => /^(RMP_NOTION_TOKEN|NOTION_TOKEN|NOTION_API_KEY)$/i.test(k)))',
      ],
      process.cwd(),
    );
    expect(result.stdout.trim()).toBe('false');
  } finally {
    names.forEach((name, i) => {
      const value = prior[i];
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    });
  }
});
```

**Step 2 — Verify RED.** Run `npm test -- tests/unit/adapters/notion.test.ts` and `npx playwright test tests/e2e/cli.test.ts -g "connection variables"`. Expect true where false is required. A startup error does not count.

**Step 3 — Minimal implementation**

```diff
@@ src/adapters/notion.ts after normalizePage
       const post = normalizePage(raw, options.config, schema);
+      if (JSON.stringify(post).includes(JSON.stringify(token).slice(1,-1))) throw new NotionFailure('schema');
@@ tests/e2e/package-fixture.ts in run
-    env: { ...process.env, NO_COLOR: '1' },
+    env: Object.fromEntries(Object.entries({ ...process.env, NO_COLOR: '1' })
+      .filter(([key]) => !/^(RMP_NOTION_TOKEN|NOTION_TOKEN|NOTION_API_KEY)$/i.test(key))),
```

**Step 4 — Verify GREEN.** Repeat both commands. Expect zero failures and no synthetic value in output. Reuse the normalized-value check in generic ingestion before persisting any field. Check every durable output in the integration suite and run the shared gates.

#### Definition of Done

- [x] Code passes linter.
- [x] Code passes formatter.
- [x] Code passes type checker.
- [x] All new tests pass.
- [x] All existing tests pass.
- [x] New code reaches at least 80% each for lines, branches, functions and statements. Record N/A for evidence-only work.
- [x] No new warnings introduced.

**Step 5 — Stage only reviewed paths after the gates**

`git add -- src/adapters/notion.ts tests/unit/adapters/notion.test.ts tests/e2e/package-fixture.ts tests/e2e/cli.test.ts`

```text
PHASE 1A COMPLETE - Conventional Commit Message:
fix(notion): isolate credentials during normalization and package tests

Reject composed secrets and sanitize subprocess environments.
Files changed: src/adapters/notion.ts tests/unit/adapters/notion.test.ts tests/e2e/package-fixture.ts tests/e2e/cli.test.ts
DO NOT COMMIT - User will handle git operations
```

- [x] **CHECKPOINT: Run `/compact focus on: Phase 1A complete, credential tests and package harness verified, reuse guards in the connector`**

### Phase 1B — Dependency checks • 3 points

- [x] **Task — Carry forward the security checks from NS.** Modify `.github/workflows/ci.yml:14–22`. Create the three files below. Execution requires repository access for confirming hosted check results. No Notion credentials in CI.

**Step 1 — Write the failing check.** The acceptance check is a real audit job on a candidate PR. First inspect the existing checks with `gh pr checks --json name,state`. Locally run `npm audit --audit-level=high` and record the exit code, finding counts and reachability separately. No install scripts or automatic fixes.

**Step 2 — Verify RED.** The existing PR lacks the named audit job. A missing PR or unavailable registry means unverified. Do not manufacture a dependency finding or assert against YAML text.

**Step 3 — Minimal implementation.** Verify the following pins against the upstream tags again at execution. These refs matched upstream at planning time. Keep the product engine floor unchanged.

```diff
@@ .github/workflows/ci.yml
-        node: [20, 22]
+        node: [20, 22, 24]
@@
-      - uses: actions/checkout@v4
-      - uses: actions/setup-node@v4
+      - uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6.1.0
+        with:
+          persist-credentials: false
+      - uses: actions/setup-node@249970729cb0ef3589644e2896645e5dc5ba9c38 # v6.5.0
```

`.github/workflows/security.yml` (CREATE)

```yaml
name: Dependency checks
on:
  pull_request:
  schedule:
    - cron: '17 13 * * 1'
  workflow_dispatch:
permissions:
  contents: read
jobs:
  audit:
    name: RMP dependency audit
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6.1.0
        with:
          persist-credentials: false
      - uses: actions/setup-node@249970729cb0ef3589644e2896645e5dc5ba9c38 # v6.5.0
        with:
          node-version: 24
      - run: npm audit --audit-level=high
```

`.github/dependabot.yml` (CREATE)

```yaml
version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule:
      interval: weekly
  - package-ecosystem: github-actions
    directory: /
    schedule:
      interval: weekly
```

`SECURITY.md` (CREATE, proposed policy for maintainer review)

```markdown
# Security

Contact a maintainer privately about suspected credential exposure. Share a redacted reproduction using synthetic data. Never post tokens or workspace exports.

The maintainer reviews dependency alerts and proposed updates weekly. Triage critical findings within one business day and high findings within three. Resolve critical issues within seven days and high issues within fourteen or document the risk, owner, mitigation and expiry before release. Review lower severities at the next weekly review. An exception requires maintainer approval and expires within 30 days. A failed audit stays visible. Review every dependency update before merging.
```

**Step 4 — Verify GREEN.** Run `actionlint .github/workflows/ci.yml .github/workflows/security.yml` and the local audit. Confirm a successful hosted audit, the expected permissions, dependency jobs and availability of alerts and branch protections in the actual repository. Record checks unavailable rather than marking them passed. No automated merging. Follow the shared gates. Publishing a branch or changing remote settings is outside planning scope.

#### Verification on 12 December 2026

- Draft PR #1 at `bf00210` had 12 passing checks and no dependency audit. The local registry was reachable. The initial and final local audits both exited 0 with zero findings. There were no findings to assess for code reachability.
- Verified checkout v6.1.0 and setup-node v6.5.0 against upstream commit IDs. Both workflows passed actionlint 1.7.12. The [hosted audit](https://github.com/ari-franklin/RMP/actions/runs/49018910232) at `65089ac` found zero vulnerabilities. Its token had read access to contents and metadata. Checkout did not persist credentials.
- All 19 checks passed, including the [PR matrix](https://github.com/ari-franklin/RMP/actions/runs/49018910146) and [push matrix](https://github.com/ari-franklin/RMP/actions/runs/49018906694) across three operating systems and Node 20, 22 and 24. A clean local candidate passed 426 Vitest tests, 14 Playwright tests, formatting, lint, type checking, build, package inspection, validation and whitespace checks. New runtime coverage is N/A for workflow and policy files. Existing coverage remained above 88% on all four metrics.
- Weekly npm and GitHub Actions update proposals are configured. Scheduled executions and manual dispatch remain unverified. GitHub reported disabled Dependabot alerts and no protection or active rules on main. No repository settings changed. Review the proposed response timelines in SECURITY.md before merging.

#### Definition of Done

- [x] Code passes linter.
- [x] Code passes formatter.
- [x] Code passes type checker.
- [x] All new tests pass.
- [x] All existing tests pass.
- [x] New runtime coverage is N/A for this workflow and policy change.
- [x] No new warnings introduced.

**Step 5 — Stage only reviewed paths after the gates**

`git add -- .github/workflows/ci.yml .github/workflows/security.yml .github/dependabot.yml SECURITY.md`

```text
PHASE 1B COMPLETE - Conventional Commit Message:
chore(security): check dependencies on pull requests and weekly

Pin CI actions and define how maintainers handle findings.
Files changed: .github/workflows/ci.yml .github/workflows/security.yml .github/dependabot.yml SECURITY.md
DO NOT COMMIT - User will handle git operations
```

- [x] **CHECKPOINT: Run `/compact focus on: Phase 1B complete, dependency checks and outstanding hosted evidence, verify before live use`**

### Phase 1C — Configure and inspect a source • 5 points

- [x] **Task — Validate the binding before accessing credentials.** Modify `src/types/config.ts:12–22`, `schemas/config.schema.json:49–66`, `src/config/load.ts:10–22`, `src/adapters/notion-client.ts:20–49` and `tests/unit/config/defaults.test.ts:5–26`. Use the existing package API for local schema discovery so setup does not depend on a custom CLI binary.

**Step 1 — Write the failing test**

```ts
it('requires a valid opt-in binding and refuses conflicting modes', () => {
  const enabled = ['local', 'notion-source'];
  const notionSource = {
    dataSourceId: '11111111-1111-4111-8111-111111111111',
    titlePropertyId: 'title',
    statusPropertyId: 'status',
    statusMap: { review: 'active' },
    links: { '22222222222242228222222222222222': 'del-cli' },
  };
  const valid = (settings: unknown, names = enabled) =>
    loadConfig({ adapters: { enabled: names, notionSource: settings } }).valid;
  expect(valid(notionSource)).toBe(true);
  expect(valid({ ...notionSource, token: 'synthetic' })).toBe(false);
  expect(valid(notionSource, [...enabled, 'notion'])).toBe(false);
  expect(loadConfig({ adapters: { enabled } }).valid).toBe(false);
  expect(loadConfig({}).valid).toBe(true);
});
```

**Step 2 — Verify RED.** `npm test -- tests/unit/config/defaults.test.ts`. Expect the valid new adapter to be rejected before the change. Add tests for duplicate targets, invalid UUID, unknown item ID at sync, a missing Notion credential while disabled and a bare schema request using the existing fake transport.

**Step 3 — Minimal implementation**

```diff
@@ src/types/config.ts
+export interface NotionSourceBinding {
+  dataSourceId: string;
+  titlePropertyId: string;
+  statusPropertyId: string;
+  statusMap: Record<string, 'active'|'blocked'|'completed'|'proposed'>;
+  links: Record<string,string>;
+}
@@ RmpConfig.adapters
+    notionSource?: NotionSourceBinding;
@@ schemas/config.schema.json inside adapters.properties before notion
+        "notionSource": {
+          "type":"object","additionalProperties":false,
+          "required":["dataSourceId","titlePropertyId","statusPropertyId","statusMap","links"],
+          "properties":{
+            "dataSourceId":{"type":"string","format":"uuid"},
+            "titlePropertyId":{"type":"string","minLength":1,"maxLength":200},
+            "statusPropertyId":{"type":"string","minLength":1,"maxLength":200},
+            "statusMap":{"type":"object","propertyNames":{"type":"string","minLength":1,"maxLength":200},"additionalProperties":{"type":"string","enum":["active","blocked","completed","proposed"]}},
+            "links":{"type":"object","minProperties":1,"propertyNames":{"type":"string","pattern":"^[0-9a-f]{32}$"},"additionalProperties":{"type":"string","minLength":1}}
+          }
+        },
@@ src/config/load.ts after const input
+  const enabled=input.adapters?.enabled ?? [];
+  const binding=input.adapters?.notionSource;
+  const targets=Object.values(binding?.links ?? {});
+  if ((enabled.includes('notion-source') && (!binding || enabled.includes('notion'))) ||
+      new Set(targets).size!==targets.length ||
+      (binding && binding.titlePropertyId===binding.statusPropertyId)) {
+    return {valid:false, diagnostics:[{pointer:'/adapters/notionSource',keyword:'binding',message:'Check the source, fields and unique item links.'}]};
+  }
```

For discovery, add a source-only overload via the following constructor change. Do not widen production config validation. No fabricated property IDs. The source-only form can only call schema. Preserve the current full-config path and default transport.

```diff
@@ src/adapters/notion-client.ts:24–34
-  private readonly config: NotionConfig;
+  private readonly config: Pick<NotionConfig,'dataSourceId'|'requestTimeoutMs'|'collectionTimeoutMs'|'maxRetries'>;
+  private readonly discovery: boolean;
@@ constructor
-    config: NotionConfig,
+    config: NotionConfig | Pick<NotionConfig,'dataSourceId'>,
@@
-    const result = loadConfig({ adapters: { notion: config } });
-    if (!result.valid || !result.config.adapters.notion) throw new NotionFailure('schema');
+    this.discovery = !('titlePropertyId' in config);
+    if (this.discovery) {
+      if(Object.keys(config).length!==1 || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(config.dataSourceId)) throw new NotionFailure('schema');
+      this.config={dataSourceId:config.dataSourceId,requestTimeoutMs:10000,collectionTimeoutMs:60000,maxRetries:2};
+    } else {
+      const result=loadConfig({adapters:{notion:config}});
+      if(!result.valid || !result.config.adapters.notion) throw new NotionFailure('schema');
+      this.config=result.config.adapters.notion;
+    }
@@
-    this.config = result.config.adapters.notion;
@@
-    this.deadline = this.transport.now() + config.collectionTimeoutMs;
+    this.deadline = this.transport.now() + this.config.collectionTimeoutMs;
@@ query(cursor?: string)
+    if(this.discovery) throw new NotionFailure('schema');
```

Run this setup example locally from an installed package. Use the data source ID chosen by the owner, never a workspace search. The terminal output contains private labels. Keep it local. Inspect source identity before choosing property and option IDs.

```sh
node --input-type=module <<'JS'
import {NotionClient} from 'roadmap-maintenance-protocol';
const {RMP_NOTION_TOKEN:token,RMP_NOTION_SOURCE_ID:dataSourceId}=process.env;
if(!token||!dataSourceId) throw Error('Set local connection variables first');
const s=await new NotionClient({dataSourceId},token).schema();
if(s.id.toLowerCase()!==dataSourceId.toLowerCase()) throw Error('Source mismatch');
for(const p of Object.values(s.properties)) {
  if(['title','status','select'].includes(p.type))
    console.log(JSON.stringify([p.name,p.id,p.type,p[p.type]?.options?.map(o=>[o.id,o.name])]));
}
JS
```

**Step 4 — Verify GREEN.** Repeat config tests, then `npm test -- tests/unit/adapters/notion-client.test.ts tests/unit/config`. Expect the new cases to pass and invalid IDs to make zero requests. Confirm `npm run build` exposes the constructor via the existing barrel.

#### Definition of Done

- [x] Code passes linter.
- [x] Code passes formatter.
- [x] Code passes type checker.
- [x] All new tests pass.
- [x] All existing tests pass.
- [x] New code reaches at least 80% each for lines, branches, functions and statements. Record N/A for evidence-only work.
- [x] No new warnings introduced.

**Step 5 — Stage only reviewed paths after the gates**

`git add -- schemas/config.schema.json src/types/config.ts src/config/load.ts src/adapters/notion-client.ts tests/unit/config/defaults.test.ts tests/unit/adapters/notion-client.test.ts`

```text
PHASE 1C COMPLETE - Conventional Commit Message:
feat(config): define optional Notion source bindings

Validate explicit links and allow schema inspection before connecting.
Files changed: schemas/config.schema.json src/types/config.ts src/config/load.ts src/adapters/notion-client.ts tests/unit/config/defaults.test.ts tests/unit/adapters/notion-client.test.ts
DO NOT COMMIT - User will handle git operations
```

- [x] **CHECKPOINT: Run `/compact focus on: Phase 1C complete, binding and discovery contract ready, split collection and review work`**

### Phase 2 verification — 12 December 2026

RMP-Item: del-notion-content-sync

- 2A initially returned an unlinked row and retried a 529 response too early. The final reader kept only linked, active observations and honored the server delay within the existing budget. All four coverage metrics for the reader reached 100%. Tests exercised every branch on the changed client and property validation lines. [Setup notes](../../docs/notion-provider.md#preparing-a-read-only-source-outside-the-calendar-workflow) describe the whole-read failure for null or malformed statuses.
- 2B initially returned no suggestion for a discrepancy. The final projection kept one suggestion through a serialized reload and option rename, preserved local decisions and handled genuine reversals. Branch coverage reached 97.14% with 100% lines, statements and functions.
- The clean combined candidate based on merged PR #1 passed 460 Vitest tests and 14 Playwright tests. Coverage reached 94.71% lines, 88.59% branches, 90.83% functions and 93.05% statements. Formatting, lint, type checking, build, package dry run, whitespace, roadmap validation and audit passed. Both modules shipped in the dry run. All provider responses were synthetic.
- Phase 3 owns sync, durable storage and presentation. Only complete reads may enter review. A failed or offline read must leave prior evidence and suggestions intact.

### Phase 2A — Read only linked observations • 8 points

- [x] **Task — Project the provider response into a minimal generic snapshot.** Reuse the bounded reader with the existing core title and status types internally. Add no publication fields or editorial prerequisites. Map failures before returning to the sync coordinator. Include strict tests for malformed and unexpectedly long fields, wrong parents and null status data. A null or malformed status in this version fails the entire refresh safely. Document this limitation during setup.

**Step 1 — Write `tests/unit/adapters/notion-source.test.ts` (CREATE)**

```ts
import { expect, it } from 'vitest';
import { readLinked } from '../../../src/adapters/notion-source.js';
import {
  batch,
  config,
  json,
  page,
  schema,
  token,
  transport,
} from '../../helpers/notion-transport.js';

it('keeps only a linked decision signal with non-editorial labels', async () => {
  const p = page();
  const s = schema();
  const option = { id: 'review', name: 'In review' };
  s.properties.RenamedStatus.status.options = [option];
  p.properties.RenamedStatus.status = option;
  p.properties.RenamedTitle.title = [{ plain_text: 'Private project name' }];
  const id = p.id.replaceAll('-', '');
  const t = transport([
    json(s),
    json(batch([p, { ...p, id: '33333333-3333-4333-8333-333333333333' }])),
  ]);
  const result = await readLinked(
    { ...config, links: { [id]: 'del-cli' }, statusMap: { review: 'active' } },
    { environment: () => token, transport: t },
  );
  expect(result.rows).toEqual([{ page: id, option: 'review', at: p.last_edited_time }]);
  expect(result.unlinked).toBe(1);
  expect(JSON.stringify(result)).not.toContain('Private project name');
  expect(JSON.stringify(result)).not.toContain(token);
});
```

**Step 2 — Verify RED.** `npm test -- tests/unit/adapters/notion-source.test.ts`. First demonstrate that returning an unfiltered snapshot fails the single-row assertion. Confirm the fake transport was called twice. Add a late failure after one valid page, repeated cursors, 529 with Retry-After, revoked access, unknown options, archived pages and offline credential-spy cases.

**Step 3 — Create `src/adapters/notion-source.ts`**

```ts
import type { NotionSourceBinding as Binding } from '../types/config.js';
import type { SourceHealth } from './notion-types.js';
import type { NotionRuntimeOptions } from './factory.js';
import { collectNotionSource } from './notion.js';
import { withNotionDefaults } from '../config/notion.js';

export type Row = { page: string; option: string; at: string };
export type Read = { health: SourceHealth; rows?: Row[]; unlinked: number };
export async function readLinked(
  b: Binding,
  runtime: NotionRuntimeOptions & { offline?: boolean },
): Promise<Read> {
  const { dataSourceId, titlePropertyId, statusPropertyId } = b;
  const env = runtime.environment ?? ((key: string) => process.env[key]);
  const result = await collectNotionSource({
    ...runtime,
    enabled: true,
    environment: (key) => (key === 'RMP_NOTION_TOKEN' ? env(key) : undefined),
    config: withNotionDefaults({ dataSourceId, titlePropertyId, statusPropertyId }),
    statusOptionIds: Object.keys(b.statusMap),
  });
  if (!result.ok) return { health: result.health, unlinked: 0 };
  const all = result.collection.snapshot.posts;
  const rows = all
    .filter((p) => Object.hasOwn(b.links, p.pageId) && !p.archived && !p.inTrash)
    .map((p) => ({ page: p.pageId, option: p.statusOptionId, at: p.lastEditedAt }));
  return {
    health: result.health,
    rows,
    unlinked: all.filter((p) => !Object.hasOwn(b.links, p.pageId)).length,
  };
}
```

Modify `src/adapters/notion-client.ts:120–131` to respect server delay on overload as well as throttling. Existing exponential delay for 529 without a header remains.

```diff
-        if (status === 429) {
+        if (status === 429 || (status === 529 && result.response.headers.has('Retry-After'))) {
```

In `tests/unit/adapters/notion-client.test.ts:42–54` add:

```ts
it('respects the overload delay', async () => {
  const t = transport([
    new Response('', { status: 529, headers: { 'Retry-After': '3' } }),
    json({ ok: true }),
  ]);
  await new NotionClient(config, token, t).schema();
  expect(t.sleep).toHaveBeenCalledWith(3000);
});
```

**Step 4 — Verify GREEN.** `npm test -- tests/unit/adapters`. Expect all adapter tests to pass, with exactly one linked observation and zero unlinked content retained. No connection implies no call to readLinked. Execute shared gates.

#### Definition of Done

- [x] Code passes linter.
- [x] Code passes formatter.
- [x] Code passes type checker.
- [x] All new tests pass.
- [x] All existing tests pass.
- [x] New code reaches at least 80% each for lines, branches, functions and statements. Record N/A for evidence-only work.
- [x] No new warnings introduced.

**Step 5 — Stage only reviewed paths after the gates**

`git add -- src/adapters/notion-source.ts src/adapters/notion-client.ts tests/unit/adapters/notion-source.test.ts tests/unit/adapters/notion-client.test.ts`

```text
PHASE 2A COMPLETE - Conventional Commit Message:
feat(notion): collect minimal linked observations

Restrict the generic result to mapped identities and respect retry delays.
Files changed: src/adapters/notion-source.ts src/adapters/notion-client.ts tests/unit/adapters/notion-source.test.ts tests/unit/adapters/notion-client.test.ts
DO NOT COMMIT - User will handle git operations
```

- [x] **CHECKPOINT: Run `/compact focus on: Phase 2A complete, bounded observation reader ready, connect after the local reconciliation step`**

### Phase 2B — Keep people in control of changes • 5 points

- [x] **Task — Turn a fresh discrepancy into one reviewable suggestion.** Proposed v1 default. Evidence is a fact about the linked row. The interpretation is a recommendation. Use the recommendation constructor directly. Routing deterministic observations through automatic authority could accidentally mark delivery complete.

**Step 1 — Create `tests/unit/core/notion-review.test.ts`**

```ts
import { expect, it } from 'vitest';
import { roadmap, item } from './helpers.js';
import { review } from '../../../src/core/notion-review.js';
import { config, pageId } from '../../helpers/notion-transport.js';

it('suggests once and leaves delivery untouched', () => {
  const page = pageId.replaceAll('-', '');
  const b = {
    ...config,
    links: { [page]: 'del-cli' },
    statusMap: { verified: 'completed' as const },
  };
  const original = roadmap({ items: [item()] });
  const row = { page, option: 'verified', at: '2026-12-12T15:00:00Z' };
  const first = review(original, b, [row]);
  expect(first.items).toEqual(original.items);
  expect(first.recommendations).toMatchObject([{ status: 'open', proposedStatus: 'completed' }]);
  const again = review(first, b, [{ ...row, at: '2026-12-12T15:05:00Z' }]);
  expect(again).toEqual(first);
  expect(review(first, b, []).recommendations[0]?.status).toBe('superseded');
});
```

**Step 2 — Verify RED.** `npm test -- tests/unit/core/notion-review.test.ts`. An identity projection returns zero recommendations. Add cases for matching status, outcome, cancelled item, release, unlinked row, unmapped option, missing page, rejection followed by unchanged refresh, change back to a previous value, and two successive mappings. Test no mutation of inputs.

**Step 3 — Create `src/core/notion-review.ts`**

```ts
import type { Roadmap, Evidence, NotionSourceBinding } from '../types/index.js';
import { createRecommendation } from './create-recommendation.js';
import { contentId } from '../utils/ids.js';
import { canonicalJson } from '../utils/json.js';

export function review(
  base: Roadmap,
  b: NotionSourceBinding,
  rows: readonly { page: string; option: string; at: string }[],
): Roadmap {
  const next = structuredClone(base);
  const wanted = new Set<string>();
  const owned = new Set(next.evidence.filter((e) => e.source === 'notion-source').map((e) => e.id));
  for (const row of rows) {
    const item = next.items.find((i) => i.id === b.links[row.page]);
    if (!item) continue;
    const sourceRef = 'https://www.notion.so/' + row.page;
    const proposed = Object.hasOwn(b.statusMap, row.option) ? b.statusMap[row.option] : undefined;
    const key = contentId('obs', [b.dataSourceId, row.page, item.id, row.option, proposed ?? null]);
    const prior = next.evidence
      .filter((e) => e.source === 'notion-source' && e.sourceRef === sourceRef)
      .at(-1);
    const same = prior?.extensions['rmp/notion']?.key === key;
    const fact: Evidence =
      same && prior
        ? prior
        : {
            id: contentId('ev', [key, prior?.id ?? null]),
            class: 'deterministic',
            source: 'notion-source',
            sourceRef,
            observedAt: row.at,
            summary: 'Linked Notion status observed for ' + item.id,
            extensions: { 'rmp/notion': { key, itemId: item.id, option: row.option } },
          };
    if (!same) next.evidence.push(fact);
    if (
      !proposed ||
      proposed === item.status ||
      !['milestone', 'deliverable'].includes(item.kind) ||
      ['completed', 'cancelled'].includes(item.status)
    )
      continue;
    const rec = createRecommendation({
      itemId: item.id,
      proposedStatus: proposed,
      supportingEvidence: [fact],
      requiredApprover: 'roadmap-owner',
      rationale:
        item.title + ' — Notion suggests ' + proposed + '. Local status is ' + item.status + '.',
    });
    wanted.add(rec.id);
    if (!next.recommendations.some((r) => r.id === rec.id)) next.recommendations.push(rec);
  }
  for (const r of next.recommendations) {
    if (
      r.status === 'open' &&
      r.supportingEvidenceIds.length === 1 &&
      owned.has(r.supportingEvidenceIds[0] ?? '') &&
      !wanted.has(r.id)
    )
      r.status = 'superseded';
  }
  if (canonicalJson(next) !== canonicalJson(base)) next.revision++;
  return next;
}
```

Keep the recommendation identity independent of display text. Before GREEN, add a regression that renames the item after rejecting a suggestion. Change the constructor call above to use the stable rationale below. Render the current title from the item reference in the view.

```diff
-      rationale:item.title+' — Notion suggests '+proposed+'. Local status is '+item.status+'.'});
+      rationale:item.id+' — Notion suggests '+proposed+'. Review the linked source.'});
```

A missing row in a complete snapshot can retire an obsolete open suggestion. It cannot change an item. A failed request must never call review with an empty array. Keep accepted and rejected records intact. Reinstating an unchanged, previously resolved observation must not reopen it automatically.

**Step 4 — Verify GREEN.** `npm test -- tests/unit/core`. Confirm original arrays and statuses match, one evidence record on first observation, no duplicate recommendations on repeat, and no transition receipts. Run shared gates.

#### Definition of Done

- [x] Code passes linter.
- [x] Code passes formatter.
- [x] Code passes type checker.
- [x] All new tests pass.
- [x] All existing tests pass.
- [x] New code reaches at least 80% each for lines, branches, functions and statements. Record N/A for evidence-only work.
- [x] No new warnings introduced.

**Step 5 — Stage only reviewed paths after the gates**

`git add -- src/core/notion-review.ts tests/unit/core/notion-review.test.ts`

```text
PHASE 2B COMPLETE - Conventional Commit Message:
feat(notion): propose linked discrepancies without applying transitions

Keep observation and review records idempotent and preserve local ownership.
Files changed: src/core/notion-review.ts tests/unit/core/notion-review.test.ts
DO NOT COMMIT - User will handle git operations
```

- [x] **CHECKPOINT: Run `/compact focus on: Phase 2B complete, review projection verified, integrate with source health and atomic writes`**

### Phase 3 — Refresh, save and show the result • 8 points

**Task — Preserve the last complete result through refresh, render and save.** Modify `tests/integration/notion-sync.test.ts:39–55`, `src/core/run-sync.ts:150–215,237–245,299–331,351–366,399–415`, `src/core/source-health.ts:1–58`, `src/server/local.ts:197–206`, `src/renderers/html.ts:869–904`, `src/renderers/markdown.ts:124–139`.

**Step 1 — Add the failing integration test** in the existing suite, reusing files(), online() and synthetic data. The test replaces editorial settings entirely.

```ts
it('preserves local decisions and last good evidence on failure', async () => {
  const root = await fixture();
  const b = {
    dataSourceId: sourceId,
    titlePropertyId: 'title',
    statusPropertyId: 'status',
    links: { [page().id.replaceAll('-', '')]: 'del-cli' },
    statusMap: { draft: 'blocked' },
  };
  const helpers = await import('../unit/core/helpers.js');
  const base = helpers.roadmap();
  await writeFile(join(root, '.roadmap/roadmap.json'), JSON.stringify(base));
  await writeFile(
    join(root, '.roadmap/config.json'),
    JSON.stringify({
      adapters: { enabled: ['notion-source'], notionSource: b },
    }),
  );
  const before = await files(root);
  const dry = await runSync({ root, mode: 'sync', dryRun: true, notion: online() });
  expect(await files(root)).toEqual(before);
  expect(dry.roadmap.recommendations).toHaveLength(1);
  const first = await runSync({ root, mode: 'sync', notion: online() });
  expect(first.roadmap.items).toEqual(base.items);
  expect(first.receipts).toEqual([]);
  const good = await files(root);
  expect(good['.roadmap/roadmap.html']).toContain('Notion suggests blocked');
  const again = await runSync({ root, mode: 'sync', notion: online() });
  expect(again.roadmap).toEqual(first.roadmap);
  const failed = await runSync({ root, mode: 'sync', notion: { environment: () => undefined } });
  expect(failed.sourceHealth?.state).toBe('stale');
  expect(failed.roadmap).toEqual(first.roadmap);
  const after = await files(root);
  for (const key of ['.roadmap/history.jsonl', '.roadmap/sources/notion-source.json'])
    expect(after[key]).toEqual(good[key]);
  expect(JSON.stringify(after)).not.toContain(token);
});
```

**Step 2 — Verify RED.** `npm test -- tests/integration/notion-sync.test.ts`. Expect no suggestion or no generic freshness before wiring. Add cases for a source switch, a disabled adapter, corrupted cache, a config edit during fetch, a concurrent save, intentional offline operation, a late page failure and a browser save after failure. Check all generated files and stderr for synthetic sentinels. If the failure is due to a missing test fixture, correct the fixture first.

**Step 3 — Minimal implementation.** Keep normal adapters running. Call the generic reader separately, outside the lock, so its observations can never enter automatic status matching. Scope cached data by the full binding. In `src/core/source-health.ts` append the helpers below and import `contentId` from `../utils/ids.js` and type `RmpConfig` from `../types/index.js`.

```ts
export function sourceFiles(c: RmpConfig) {
  const binding = c.adapters.enabled.includes('notion-source')
    ? c.adapters.notionSource
    : undefined;
  return {
    binding,
    fingerprint: binding ? contentId('binding', binding) : undefined,
    cache: binding ? '.roadmap/sources/notion-source.json' : '.roadmap/sources/notion-posts.json',
    health: binding
      ? '.roadmap/sources/notion-source-health.json'
      : '.roadmap/sources/notion-health.json',
  };
}

export function savedHealth(c: RmpConfig, text: string | undefined) {
  if (!text) return undefined;
  const f = sourceFiles(c);
  if (!f.binding) return c.adapters.enabled.includes('notion') ? readSourceHealth(text) : undefined;
  const record = JSON.parse(text) as { fingerprint?: unknown };
  return record.fingerprint === f.fingerprint ? readSourceHealth(text) : undefined;
}

export function validCache(text: string | undefined, fingerprint: string) {
  if (!text) return false;
  try {
    const cache = JSON.parse(text) as Record<string, unknown>;
    return (
      cache.version === 1 &&
      cache.fingerprint === fingerprint &&
      Array.isArray(cache.rows) &&
      cache.hash === contentId('rows', [fingerprint, cache.rows])
    );
  } catch {
    return false;
  }
}
```

```diff
@@ src/core/run-sync.ts imports
+import {readLinked} from '../adapters/notion-source.js';
+import {review} from './notion-review.js';
+import {sourceFiles,savedHealth,validCache} from './source-health.js';
@@ remove readSourceHealth from existing import
-  readSourceHealth,
@@ readState
-  const snapshotText = await read('.roadmap/sources/notion-posts.json');
-  const healthText = await read('.roadmap/sources/notion-health.json');
+  const paths=sourceFiles(config.config);
+  const snapshotText=await read(paths.cache);
+  const healthText=await read(paths.health);
@@ returned state
-    health: readSourceHealth(healthText),
+    healthText, health:savedHealth(config.config,healthText),
@@ after const shouldCollect
+  const paths=sourceFiles(initial.config);
+  const b=paths.binding;
+  if(b && Object.values(b.links).some(id=>!initial.roadmap.items.some(i=>i.id===id)))
+    throw new Error('Unknown Notion link target');
+  const linked=shouldCollect && b ? await readLinked(b,{
+    ...options.notion,offline:options.offline??false
+  }):undefined;
@@ optimistic checks
+      (linked && (initial.healthText!==current.healthText || initial.roadmap.revision!==current.roadmap.revision)) ||
       current.snapshotText !== initial.snapshotText
@@ before legacy cache validation
-    if (current.snapshotText) {
+    if(linked && paths.fingerprint){
+      const usable=validCache(current.snapshotText,paths.fingerprint);
+      sourceHealth=linked.rows ? linked.health : failedSourceHealth(linked.health,current.health,usable);
+      degraded=!linked.rows && linked.health.state!=='offline';
+      if(linked.rows && b){
+        const missing=Object.keys(b.links).length-linked.rows.length;
+        const unknown=linked.rows.filter(r=>!Object.hasOwn(b.statusMap,r.option)).length;
+        diagnostics.push(JSON.stringify({linked:linked.rows.length,unlinked:linked.unlinked,missing,unknown}));
+      }
+    }
+    if (!b && current.snapshotText) {
@@ before receipt merge after local reconciliation
+    if(b && linked?.rows){
+      const before=reconciled.roadmap;
+      const updated=review(before,b,linked.rows);
+      reconciled.roadmap=updated;
+      reconciled.recommendations.push(...updated.recommendations.slice(before.recommendations.length));
+      evidence.push(...updated.evidence.slice(before.evidence.length));
+    }
     const receipts = [...sourceReceipts, ...reconciled.receipts];
@@ inside sync/reconcile write set, before legacy health write
+      if(linked && paths.fingerprint && sourceHealth){
+        const fingerprint=paths.fingerprint;
+        if(linked.rows) writes.push({path:paths.cache,content:canonicalJson({
+          version:1,fingerprint,rows:linked.rows,hash:contentId('rows',[fingerprint,linked.rows])
+        })});
+        writes.push({path:paths.health,content:canonicalJson({...sourceHealth,fingerprint})});
+      }
@@ src/server/local.ts replace readSourceHealth import with savedHealth and sourceFiles
-  readSourceHealth,
+  savedHealth,sourceFiles,
@@ after reading history
-    const health = readSourceHealth(
-      await readFile(join(root, '.roadmap/sources/notion-health.json'), 'utf8').catch(
+    const health = savedHealth(config.config,
+      await readFile(join(root,sourceFiles(config.config).health), 'utf8').catch(
```

For presentation, add this shared function to `src/renderers/view-model.ts` after workSummary. Render only links built from trusted page IDs. The open record remains historical if the user disconnects. Do not present it as freshly verified.

```ts
export function notionReviews(roadmap: Roadmap) {
  return roadmap.recommendations.flatMap((r) => {
    if (r.status !== 'open') return [];
    const e = roadmap.evidence.find(
      (f) => f.source === 'notion-source' && r.supportingEvidenceIds.includes(f.id),
    );
    const item = roadmap.items.find((i) => i.id === r.itemId);
    if (!e || !item || !/^https:\/\/www\.notion\.so\/[a-f0-9]{32}$/.test(e.sourceRef)) return [];
    return [
      {
        id: r.id,
        text: item.title + ' — Notion suggests ' + r.proposedStatus + ' · ' + e.observedAt,
        href: e.sourceRef,
      },
    ];
  });
}
```

```diff
@@ src/renderers/html.ts import from view-model
+  notionReviews,
@@ before panels
+  const suggestions=notionReviews(roadmap);
+  const reviewSection=suggestions.length?'<section><h2>Notion suggestions</h2><ul>'+suggestions.map(s=>
+    '<li>'+escapeHtml(s.text)+' <a rel="noreferrer" href="'+escapeHtml(s.href)+'">Source</a></li>'
+  ).join('')+'</ul></section>':'';
@@ context branch
-      if (view === 'context') content = contextContent + qualityContent + portfolioContent;
+      if (view === 'context') content = reviewSection + contextContent + qualityContent + portfolioContent;
@@ src/renderers/markdown.ts import from view-model
+  notionReviews,
@@ before constructing lines
+  const linkedReviews=new Map(notionReviews(roadmap).map(s=>[s.id,s]));
@@ map open recommendations
-          .map((entry) => `- ${entry.rationale} (${entry.confidence} confidence)`)),
+          .map(entry=>{
+            const s=linkedReviews.get(entry.id);
+            return s ? '- '+s.text+' [Source]('+s.href+')' : `- ${entry.rationale} (${entry.confidence} confidence)`;
+          })),
```

**Step 4 — Verify GREEN.** Repeat the integration test, run `npm test -- tests/integration/local-server.test.ts tests/unit/renderers` and shared gates. Expect no status or receipt change attributable to generic Notion. A local Git event in the same sync can change status under its own authority. Verify against a control run with identical local inputs. Preview shows counts in JSON. Context and Markdown agree on open suggestions. A custom view set without Context still has Markdown and source health.

#### Browser acceptance for Phase 3

**Preparation for the implementer.** Use disposable synthetic data. Enable Context overview, Outcome roadmap and Release plan. Link the active deliverable “Search beta” to “Faster search” in Near. Prepare “Export beta” as a matching control. Use a source option mapped to blocked. Supply separate versions for a successful refresh, failed first connection, interrupted follow-up and deliberate offline use. Use the same calendar day for the example times and accept equivalent local time displays. For UAT-06 serve a fresh, editable copy of the stale state for each browser. Do not save test moves on the project roadmap.

**Presentation check.** The Step 1 integration fixture and Phase 4 package fixture exercise the plumbing. They do not provide every manual state. Label the refresh time and the source change time distinctly in the rendered view. If a reader cannot tell which is which, UAT-02 fails.

<a id="uat-1"></a>

##### UAT-01 · Roadmap owners can weigh a suggestion without losing their own status

**Story** · M · Roadmap owner

- **Slice** — Review one mapped difference alongside one matching item.
- **Outcome signal** — One discrepancy is clear and the local status stays active.

**When** a linked row disagrees with my roadmap, **I want** to compare both statuses before deciding **so that** I stay in control of the release plan.

**Acceptance criteria**

```gherkin
Scenario: A suggested status leaves my plan intact
  Given my release plan lists "Search beta" as active
    And my last refresh found "Search beta" blocked in Notion and "Export beta" in agreement
  When I open Context overview
  Then I see exactly one Notion suggestion for "Search beta" with the proposed status "blocked"
    And I see no suggestion for "Export beta"
    And on Release plan I still find "Search beta" under In progress
```

<a id="uat-2"></a>

##### UAT-02 · Roadmap readers can tell when a source was last checked

**Story** · S · Roadmap reader

- **Slice** — Compare the successful refresh notice with the observed change time.
- **Outcome signal** — The reader can identify both times without confusing them.

**When** an older change appears on my roadmap, **I want** to distinguish the time of the change from the time of the refresh **so that** I know how current the information is.

**Acceptance criteria**

```gherkin
Scenario: A recent check can report an older change
  Given my linked Notion row changed at 09:00 UTC
    And the last successful refresh finished at 10:00 UTC on the same day
  When I open Context overview
  Then I see a successful Notion refresh at 10:00 UTC above the tabs
    And the suggestion for "Search beta" shows the source change at 09:00 UTC
```

<a id="uat-3"></a>

##### UAT-03 · First-time users can recognize a connection that has never worked

**Story** · S · First-time user

- **Slice** — Open a new connection after a failed first read.
- **Outcome signal** — A failed first read cannot be mistaken for a successful check.

**When** my first connection attempt fails, **I want** to know whether any live data reached my roadmap **so that** I avoid treating an empty result as agreement.

**Acceptance criteria**

```gherkin
Scenario: No successful refresh yet
  Given my local roadmap contains "Search beta"
    And my first Notion refresh failed because access was unavailable
  When I open my roadmap
  Then the notice tells me Notion has never refreshed successfully
    And I see no claim that the source is current
    And I can still find "Search beta" in my release plan
```

<a id="uat-4"></a>

##### UAT-04 · Roadmap readers can keep working through a failed refresh

**Story** · M · Roadmap reader

- **Slice** — Read the previously verified result after an interrupted update.
- **Outcome signal** — The previous suggestion and success time survive the failed refresh.

**When** Notion becomes unavailable after a successful check, **I want** to keep the last reliable information with a visible warning **so that** I can continue planning without trusting incomplete changes.

**Acceptance criteria**

```gherkin
Scenario: An incomplete refresh preserves my last good view
  Given my 10:00 UTC refresh suggested "blocked" for "Search beta"
    And a later refresh stopped before all rows arrived
  When I reopen Context overview
  Then I see a stale-data warning above the tabs with 10:00 UTC as the last successful refresh
    And I still see the "blocked" suggestion for "Search beta"
    And I see no suggestion from the incomplete refresh
```

<a id="uat-5"></a>

##### UAT-05 · Roadmap readers can distinguish offline work from a failed connection

**Story** · S · Roadmap reader

- **Slice** — Read the same saved roadmap during an intentional offline session.
- **Outcome signal** — Offline is clearly identified and the previous check remains visible.

**When** I intentionally work offline, **I want** to know that a refresh was skipped **so that** I can judge the age of the information without troubleshooting access.

**Acceptance criteria**

```gherkin
Scenario: Offline means no refresh was attempted
  Given my last successful Notion refresh was at 10:00 UTC
    And my roadmap was subsequently prepared for offline use
  When I open Context overview
  Then the notice says Notion is offline and no refresh was attempted
    And I see 10:00 UTC as the last successful refresh
    And I can still read the saved "Search beta" suggestion
```

<a id="uat-6"></a>

##### UAT-06 · Roadmap owners can save their priorities without losing the freshness warning

**Story** · M · Roadmap owner

- **Slice** — Save one outcome move in the local editor using a disposable roadmap.
- **Outcome signal** — The new horizon persists and the last successful time stays unchanged.

**When** I reprioritize an outcome while the source is stale, **I want** to keep my edit and the warning together **so that** I know what changed locally and what still needs checking.

**Acceptance criteria**

```gherkin
Scenario: A local save does not imply a successful refresh
  Given I am using the editable local roadmap with "Faster search" in Near
    And the warning shows stale Notion data last refreshed successfully at 10:00 UTC
  When I drag "Faster search" to Now and choose "Save roadmap"
    And I reload the editor and open Outcome roadmap
  Then I find "Faster search" in Now
    And the stale warning still shows 10:00 UTC as the last successful refresh
```

**Notes and dependencies.** Requires the Phase 3 integration and prepared states above. See the [request and command contract](#request-and-command-contract) and [local roadmap guidance](../../README.md).

#### Phase 3 verification — 12 December 2026

RMP-Item: del-notion-content-sync

- Synthetic reads first reproduced an empty preview, absent freshness and failure to reject concurrent edits. The implementation now preserves the complete generation through failed reads, offline sync, browser saves and interrupted transactions. The same local completion with the provider enabled and disabled produced identical receipts and item statuses.
- A clean worktree passed 477 Vitest tests and 18 Playwright tests. Changed code reached 98.89% lines, 97.44% branches, 100% functions and 99% statements. Formatting, lint, type checks, package build and dry run, roadmap validation, whitespace checks and audit passed.
- Desktop Chrome passed UAT-01 through UAT-06 with the compact sync indicator. Four Playwright checks covered the green and yellow indicators, labels and mobile layout. One blocked suggestion left Search beta active. The notice showed 10:00 UTC and the change showed 09:00 UTC. First failure, stale and offline notices were distinct. Moving Faster search from Near to Now persisted after save and reload with the stale notice intact.
- Codex UAT-01 through UAT-06 remain blocked. The browser sandbox rejected a symlink in the workspace path before opening any page, including after the clean worktree was attached. Repeat the six scenarios in a Codex session rooted at the physical checkout path. The owner requested a draft PR with these checks left open.

#### Definition of Done

- [ ] Record both desktop browser results for UAT-01 through UAT-06. Resolve failures and keep blocked checks open.
- [x] Code passes linter.
- [x] Code passes formatter.
- [x] Code passes type checker.
- [x] All new tests pass.
- [x] All existing tests pass.
- [x] New code reaches at least 80% each for lines, branches, functions and statements. Record N/A for evidence-only work.
- [x] No new warnings introduced.

**Step 5 — Stage only reviewed paths after the gates**

`git add -- src/core/run-sync.ts src/core/source-health.ts src/server/local.ts src/renderers/view-model.ts src/renderers/html.ts src/renderers/markdown.ts tests/integration/notion-sync.test.ts`

```text
PHASE 3 COMPLETE - Conventional Commit Message:
feat(sync): preserve source freshness and show linked reviews

Save observations and review suggestions in the existing transaction.
Files changed: src/core/run-sync.ts src/core/source-health.ts src/server/local.ts src/renderers/view-model.ts src/renderers/html.ts src/renderers/markdown.ts tests/integration/notion-sync.test.ts
DO NOT COMMIT - User will handle git operations
```

- [ ] **CHECKPOINT: Run `/compact focus on: Phase 3 complete, sync and save parity established, move to packaged verification`**

### Phase 4 — Test the distributed package and compare real data • 5 points

**Task — Rehearse the user journey with no live credentials in CI.** Create `tests/e2e/notion-source.spec.ts`. Modify `docs/notion-provider.md:1–7` and `README.md` before the configuration section. Add the evidence report only after a real run. No prerequisite Blogging access.

**Step 1 — Write the package test.** Start the test against the previous package before integrating the new reader. It must demonstrate missing functionality. Do not break a passing implementation to produce a red test.

```ts
import { test, expect } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createPackedFixture, runCli, run } from './package-fixture.js';

test('optional source works from an installed package without editorial setup', async ({
  page,
}) => {
  const f = await createPackedFixture();
  await runCli(f, ['init', '--non-interactive', '--accept-agents-update']);
  const folder = join(f.root, '.roadmap');
  const before = await readFile(join(folder, 'history.jsonl'), 'utf8');
  const id = '11111111-1111-4111-8111-111111111111';
  const row = '22222222-2222-4222-8222-222222222222';
  const opts = {
    dataSourceId: id,
    titlePropertyId: 'title',
    statusPropertyId: 'state',
    statusMap: { review: 'blocked' },
    links: { [row.replaceAll('-', '')]: 'del-cli' },
  };
  await writeFile(
    join(folder, 'config.json'),
    JSON.stringify({
      adapters: {
        enabled: ['notion-source'],
        notionSource: opts,
      },
    }),
  );
  const option = { id: 'review', name: 'In review' };
  const schema = {
    object: 'data_source',
    id,
    properties: {
      Name: { id: 'title', type: 'title' },
      State: { id: 'state', type: 'select', select: { options: [option] } },
    },
  };
  const result = {
    object: 'list',
    has_more: false,
    next_cursor: null,
    results: [
      {
        id: row,
        object: 'page',
        parent: { type: 'data_source_id', data_source_id: id },
        in_trash: false,
        archived: false,
        last_edited_time: '2026-12-12T15:00:00Z',
        properties: {
          Name: { id: 'title', type: 'title', title: [{ plain_text: 'Private synthetic row' }] },
          State: { id: 'state', type: 'select', select: option },
        },
      },
    ],
  };
  const mock = join(f.root, 'reader.mjs');
  await writeFile(
    mock,
    [
      "process.env.RMP_NOTION_TOKEN='fixture-secret-only'",
      'const replies=' + JSON.stringify([schema, result]),
      'globalThis.fetch=async()=>Response.json(replies.shift())',
    ].join('\n'),
  );
  const invoke = () =>
    run(
      process.execPath,
      ['--import', pathToFileURL(mock).href, f.cli, 'sync', '--root', f.root, '--json'],
      f.root,
    );
  const first = await invoke();
  expect(first.stdout + first.stderr).not.toContain('fixture-secret-only');
  expect(first.stdout).not.toContain('Private synthetic row');
  const state = () => readFile(join(folder, 'roadmap.json'), 'utf8');
  const saved = await state();
  await invoke();
  expect(await state()).toBe(saved);
  await runCli(f, ['sync', '--offline']);
  expect(await state()).toBe(saved);
  expect(await readFile(join(folder, 'history.jsonl'), 'utf8')).toBe(before);
  await page.goto(pathToFileURL(join(folder, 'roadmap.html')).href);
  await expect(page.locator('[data-source-health="offline"]')).toBeVisible();
  await page.locator('#tab-context').click();
  await expect(page.getByRole('link', { name: 'Source', exact: true })).toHaveAttribute(
    'href',
    'https://www.notion.so/' + row.replaceAll('-', ''),
  );
});
```

**Step 2 — Verify RED.** `npx playwright test tests/e2e/notion-source.spec.ts`. The old package rejects the generic configuration or fails to display linked evidence. Ensure that missing browser binaries or registry errors are recorded as environment failures.

**Step 3 — Publish the setup procedure in the candidate package docs.** Prepend this block to `docs/notion-provider.md` and link it from README. Keep the original calendar instructions under their own heading.

```diff
@@ docs/notion-provider.md
+# Optional Notion evidence
+
+Give a read-only connection access to the one database you want to use.
+Keep RMP_NOTION_TOKEN in your local environment. Choose the data source ID,
+title property and status or select property. Use option IDs for statusMap.
+Map page IDs without hyphens to existing item IDs in links. The property
+must be populated for every accessible row. See the configuration example
+in the read-only connector plan.
+
+Review npx rmp sync --dry-run --json locally before npx rmp sync.
+Check Context for suggestions and last successful refresh. Review before
+changing local status. Use npx rmp sync --offline to skip the provider.
+Remove notion-source from adapters.enabled to disconnect. Existing
+observations remain in local history. Treat source links as private.
+
@@ README.md immediately before Configure the HTML roadmap
+See [Optional Notion evidence](docs/notion-provider.md) for read-only setup,
+preview, offline use and disconnection.
+
```

Copy the configuration block and schema inspection command verbatim from phases 1C and Architecture into the setup section. Replace “See the configuration example in the read-only connector plan” with the embedded example. Confirm README instructions on a fresh package install. Check the source identity, sharing and scope before using any real data.

**Step 4 — Verify GREEN and compare real data.** Run the packaged browser test and all shared gates. Then follow the release protocol below. An unperformed live check leaves this phase open even when CI is green. Only after the check, create `plans/005-notion-read-only/verification.md` using the redacted scorecard in Release decision. Record actual observations. Never label a blocked attempt a pass.

#### Browser acceptance for Phase 4

**Preparation for the implementer.** Use the installed package in the [isolated comparison](#release-decision). Repeat UAT-01 through UAT-06 on the packaged synthetic fixtures before the real comparison. For UAT-07 use the independently prepared reference and a signed-in browser at release step 4. For UAT-08 use step 5 with stable data. For UAT-09 use step 6 before discarding the copy. The reviewer does not edit Notion or a working repository.

**Acceptance boundary.** Compare every expected difference and at least one matching control. The browser review complements the quantitative scorecard. A synthetic link or an empty review list cannot establish live accuracy.

<a id="uat-7"></a>

##### UAT-07 · Roadmap owners can verify a suggestion against the right Notion row

**Story** · M · Roadmap owner

- **Slice** — Trace one real discrepancy, then repeat for each expected suggestion in the comparison.
- **Outcome signal** — Every reviewed link opens the intended row and the suggested status matches the agreed mapping.

**When** I need to decide whether a real suggestion is justified, **I want** to follow its source and compare the reported state **so that** I can spot incorrect links or interpretations before acting.

**Acceptance criteria**

```gherkin
Scenario: The source link explains the suggested change
  Given I have read access to the selected Notion source
    And I know which row and mapped status to expect for a linked roadmap item
  When I open Context overview and follow that item’s "Source" link
  Then I reach the expected Notion row
    And its status corresponds to the suggestion I saw on my roadmap
    And I can return to the roadmap without editing the source
```

<a id="uat-8"></a>

##### UAT-08 · Roadmap owners can review unchanged work without duplicate suggestions

**Story** · S · Roadmap owner

- **Slice** — Compare the installed roadmap before and after a second successful read.
- **Outcome signal** — The same set of suggestions appears exactly once per expected difference.

**When** the same source is checked twice, **I want** to review each difference only once **so that** I can tell whether anything new needs attention.

**Acceptance criteria**

```gherkin
Scenario: A repeated check keeps the review list stable
  Given I recorded the suggestions after the first successful refresh
    And the source and local roadmap items have stayed unchanged
  When I reopen Context overview after a second successful refresh
  Then I see the same suggestions once each
    And no matching or unlinked row has produced a suggestion
    And the notice still reports a successful refresh
```

<a id="uat-9"></a>

##### UAT-09 · Roadmap owners can return to local planning after disconnecting Notion

**Story** · S · Roadmap owner

- **Slice** — Compare a disconnected copy with the local control.
- **Outcome signal** — The local roadmap remains usable without a current Notion notice.

**When** I stop using Notion for a project, **I want** to keep my local work without a connection warning **so that** I can continue using RMP independently.

**Acceptance criteria**

```gherkin
Scenario: My local roadmap still works after disconnection
  Given I know the outcome priorities and delivery statuses in my local control
    And the connection has been disabled and the roadmap regenerated
  When I open the roadmap and switch between Outcome roadmap and Release plan
  Then I find the same local priorities and delivery statuses as in my control
    And I see no Notion freshness banner or request for credentials
```

**Notes and dependencies.** Requires the Phase 3 behavior in the installed package and an authorized comparison source. See the [release protocol](#release-decision) and [existing provider guidance](../../docs/notion-provider.md) for compatibility context.

#### Phase 4 package checks — 12 December 2026

RMP-Item: del-notion-content-sync

- The previous package built from `0b8f3bc` lacked a source notice. The first candidate built from `7d5366c` rendered linked evidence but omitted the setup guide. The revised tarball includes the guide and README link. The installed schema inspection example returned the expected synthetic property and option IDs.
- Desktop Chromium passed UAT-01 through UAT-06 on a fresh tarball installation. The package test also exercised a dry run, repeat sync, offline mode, source link construction, missing access, an interrupted read, a browser save and disconnection with synthetic data.
- Local checks passed with 477 Vitest tests and 19 Playwright tests. Coverage reached 95.05% lines, 89.17% branches, 91.65% functions and 93.41% statements. Formatting, lint, type checking, build, package dry run, validation and audit passed.
- Codex browser startup remains blocked by the symlinked workspace path. The [installed comparison](verification.md) matched the six-row reference. UAT-07 through UAT-09 passed on desktop. The source owner independently confirmed the count, linked rows, statuses and trial mappings.

#### Definition of Done

- [ ] Record both desktop browser results for UAT-01 through UAT-09 on the packaged build, including the live comparison. Resolve failures and keep blocked checks open.
- [x] Code passes linter.
- [x] Code passes formatter.
- [x] Code passes type checker.
- [x] All new tests pass.
- [x] All existing tests pass.
- [x] New runtime coverage is N/A for packaging, tests and documentation.
- [x] No new warnings introduced.

**Step 5 — Stage only reviewed paths after the gates**

`git add -- tests/e2e/notion-source.spec.ts docs/notion-provider.md README.md plans/005-notion-read-only/verification.md`

```text
PHASE 4 COMPLETE - Conventional Commit Message:
test(notion): verify optional evidence from the packaged CLI

Document setup and the reviewed comparison against a live source.
Files changed: tests/e2e/notion-source.spec.ts docs/notion-provider.md README.md plans/005-notion-read-only/verification.md
DO NOT COMMIT - User will handle git operations
```

- [ ] **CHECKPOINT: Run `/compact focus on: Phase 4 complete, record package and live results, decide whether to release or continue validation`**

## Verification

**Every phase.** Establish a clean baseline in a development checkout with `npm ci` and `npx playwright install chromium`. Use the project Node executable. Run tests with synthetic responses only. Keep the existing test and CI definitions. If using the Codex desktop executable on this machine triggers a native module signature error, select the installed system Node before launching npm. Do not change lockfiles to fix a runtime selection problem.

| Check                | Command                                                                              | Expected result                                                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formatting           | `npm run format`                                                                     | Prettier succeeds. Check the Markdown plan separately since plans are ignored.                                                                                                  |
| Static checks        | `npm run lint && npm run typecheck`                                                  | No warnings or type errors                                                                                                                                                      |
| Unit and integration | `npm test`                                                                           | All tests pass including existing editorial fixtures                                                                                                                            |
| Coverage             | `npm run test:coverage -- --coverage.reporter=text --coverage.reporter=json-summary` | All four existing gates pass. Inspect each new module in coverage/coverage-summary.json and require ≥80% in all four metrics. Check changed lines of existing files separately. |
| Distribution         | `npm run build && npm pack --dry-run`                                                | Schema, built modules and templates ship. No credentials, pilot data or generated roadmaps.                                                                                     |
| Browser and package  | `npm run test:e2e`                                                                   | Full Playwright suite passes including the installed CLI, local saves, existing custom views and offline fallback                                                               |
| Repository           | `git diff --check && npx rmp validate`                                               | No whitespace errors or invalid state                                                                                                                                           |
| Audit                | `npm audit --audit-level=high`                                                       | Completed scan. No unresolved high or critical findings. Registry failure is inconclusive.                                                                                      |

Use an approximate 80/15/5 split for new unit, integration and browser scenarios. Test the behavior at the smallest effective layer. No duplicate tests solely to meet proportions.

### Release-blocking cases

| Scenario                                                                   | Expected observation                                                                                                                                             |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No adapter, missing credential, offline                                    | Disabled performs no lookup. Missing token reports a safe setup issue. Offline performs no token lookup or network call.                                         |
| Changed option name, same ID                                               | Same interpretation, no duplicate suggestion. Changed or missing bound ID requires a fresh review.                                                               |
| A second page fails or cursor repeats                                      | No partial data accepted. Preserve last successful timestamp and previous observations.                                                                          |
| Exact repeat, unrelated edit, source reversal                              | First two add no evidence or suggestions. A genuine reversal supersedes the previous open discrepancy without reopening a rejected one for the same observation. |
| Two rows point to one item, missing link target                            | Configuration or validation failure before remote collection. No heuristic reassignment.                                                                         |
| Source is empty, filtered, archived or permission changes                  | Never infer cancellation or completion. A failed read cannot masquerade as an empty success. An unexplained count drop fails live sign-off.                      |
| Local work changes during fetch                                            | Reject stale result. Preserve local revision, receipts and source generation. Retry from current settings.                                                       |
| Source credentials or raw data in an error, rich text or serialized output | Reject and sanitize. Verify text, JSON, HTML, Markdown, cache, transaction files and test subprocess output.                                                     |
| Editorial repo and ordinary repo                                           | Existing calendar tests remain green. Generic setup works without calendar fields, editorial labels or a custom template.                                        |

## Release decision

**Live comparison recorded.** See the [verification record](verification.md) for observed results and outstanding browser checks. Choose a data source whose owner authorizes comparison. An editorial database is optional. Use a non-editorial synthetic fixture regardless of live source. Do not change the source to force a result.

1. Create a private disposable root with restricted permissions outside Git and cloud sync. Install the candidate tarball there. Initialize a fresh roadmap with synthetic local item titles. Keep all credentials outside the root. Use a read-only connection shared only with the chosen source. Stop on missing access, no authorized source or an ambiguous database selection.
2. Independently inspect an unfiltered source view or a locally held export. Record the comparison window, accessible row count, linked page IDs, expected local targets, expected mapped states, unmapped cases and the expected suggestion set in private storage. Pair at least one matching and one differing linked row. If no real difference is available, mark that live behavior unverified. Never use the connector output as its own reference.
3. Set up explicit bindings. Hold local inputs fixed. Run a control with the source disabled. Record item/status pairs, measures, relationships, receipt count and file hashes. Enable the connector in the disposable root. Run `npx rmp sync --dry-run --json` and check no file changes. Inspect only the aggregate report outside the private root.
4. Run `npx rmp sync --json` once. Compare every expected link, mapped state and proposed local change against the independent reference. Follow source links locally. Verify no titles from unlinked rows, no unintended private text and no Notion writes. Verify both outputs. Confirm at least one valid comparison before evaluating rates.
5. Repeat with stable source data. Freshness timestamps may advance. Item content, revision, evidence, recommendations and history must remain unchanged. If source rows changed during the window, recollect the reference and repeat. Separately simulate failed access by omitting the local credential in the disposable process. Run `npx rmp sync --offline` too. Verify distinct warnings, last successful timestamp and unchanged source cache.
6. Disable the generic adapter. Confirm a local refresh works without the credential and no current connection banner is shown. Discard the disposable root and private reference according to the owner’s retention policy. Never copy raw source data, IDs, access URLs or private titles into RMP. Never rewrite accepted receipts.

See the [verification record](verification.md) for results against this scorecard.

| Evidence                                                                       | Release rule                                                                      |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| Candidate commit, runtime, check date, independent reviewer                    | Recorded without workspace identifiers                                            |
| Expected and observed eligible rows, compared links and distinct mapped states | Nonempty sample, all eligible links accounted for. Note any unobserved cases.     |
| Desktop and Codex browser acceptance                                           | Record both results for UAT-01 through UAT-09. All must pass.                     |
| False suggestions = observed minus expected                                    | 0                                                                                 |
| Missed suggestions = expected minus observed                                   | 0                                                                                 |
| Local changes beyond reviewed evidence and suggestions compared with control   | 0 unintended changes, including status, priority, measurement and receipt changes |
| Untraceable suggestions, replay duplicates, source writes, secret leaks        | 0 each                                                                            |
| Repeat refresh, offline fallback, disconnection and compatibility checks       | All pass                                                                          |
| Coverage by metric, full test run, real audit, CI check                        | All pass with evidence                                                            |

**Stop and recover.** A discrepancy, privacy concern, missing live case or unavailable essential check leaves the result blocked or inconclusive. Keep the existing installation unchanged. A failed candidate transaction uses normal recovery. If the feature later needs to be disabled, remove only its activation, preserve history and compare against the previous complete generation before any manual repair. A successful comparison permits a release recommendation. It neither enrolls another repo nor proves that the parent outcome has been achieved.

### Review and handoff

- Product scope confirmed: optional read-only Notion, local credentials, usable last good view, visible freshness, ≥80% new-code coverage, regression checks and a real comparison with zero false changes.
- Proposed defaults to review: one selected data source, explicit links, suggestion-only local behavior and the initial supported field types. These choices are reversible without changing Notion.
- The source owner authorized the isolated comparison and reviewed the sample. Codex browser acceptance remains open.
- Start with 1A, 1B and 1C. Use `/superbuild plans/005-notion-read-only/plan.md` in this session or a new session after review. Do not treat a planning checkpoint as implementation evidence.
