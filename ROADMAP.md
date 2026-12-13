# RMP Roadmap

Revision: 38 | Schema: 1.0.0
Selected format: Now / Next / Later
Rationale: Horizon clarity is useful without unsupported date precision.

## Strategic anchor

- **Roadmap evidence connects across tools and repositories** (active; medium confidence)
- **People can tell what each status means** (proposed; medium confidence)
- **Teams can update RMP without rebuilding their setup** (proposed; medium confidence)
- **Roadmap outcomes can launch their next delivery workflow** (proposed; medium confidence)
- **Teams collaborate without weakening roadmap trust** (active; medium confidence)

## Current focus

### Completed

- **Offline-first RMP toolkit** (completed; high confidence)
- **Connect an optional read-only Notion source** (completed; medium confidence)
- **Roadmaps expose decision gaps and upgrade guidance safely** (completed; high confidence)

### In progress

- **Phase 6: Connected evidence — Notion first, GitHub follows** (active; medium confidence)

### Up next

- **Update RMP with one command** (proposed; medium confidence)
- **Match status labels and filters to each view** (proposed; medium confidence)
- **Connect GitHub releases and deployments** (proposed; low confidence)
- **Start a workflow from an outcome** (proposed; medium confidence)
- **Phase 9: Signed and verifiable transition receipts** (proposed; medium confidence)

### Blocked

- **Phase 10: Bidirectional provider updates** (blocked; low confidence)

## Decisions

- **Keep RMP focused on outcomes and the bets behind them.** (product) — People and agents need a shared history and a way to decide what comes next. Individual tasks stay in the tools used to deliver them.
- **Use Now, Near and Next for outcome priorities.** (design) — The release plan connects active bets and milestones to their outcomes. Work history records status changes separately from directional decisions.
- **Prove the local workflow before investing in hosted editing.** (product) — Finish the Notion pilot, simplify upgrades, clarify statuses, connect GitHub releases and deployments, then let people start work from an outcome.
- **Make Notion an optional read-only source for any RMP repository.** (product) — Each team should be able to use its own workflow. Blogging is an example, not a required setup.

## Assumptions

- Repositories remain the canonical owner of roadmap state.
- Provider integrations can preserve provenance without storing credentials in roadmap files.

## Outcomes

- **Roadmap evidence connects across tools and repositories** (active; medium confidence) · Now
  - validated connected-evidence capability gates: target 3 phases
  - Evidence: ev-notion-n5-implementation-20261025: N5 presentation pipeline and Blogging wrapper implemented; 345 tests, nine E2E and code/coverage gates pass. Actual Blogging visual acceptance blocked by browser URL policy; live migration remains pending. (plans/003-notion-content-sync/plan.md#n5-verification--2026-10-25)
  - Supporting work: Offline-first RMP toolkit (completed). Expected impact: Provides the repository-native evidence baseline
  - Supporting work: Phase 6: Connected evidence — Notion first, GitHub follows (active). Expected impact: Brings live evidence into the existing authority model Evidence: ev-notion-n5-implementation-20261025
  - Supporting work: Phase 8: Cross-repository portfolio aggregation (proposed). Expected impact: Makes cross-repository tradeoffs and dependencies visible
  - Supporting work: Phase 10: Bidirectional provider updates (blocked). Expected impact: Closes the loop between accepted roadmap changes and planning providers
  - Supporting work: Connect an optional read-only Notion source (completed). Expected impact: Current provider evidence reduces manual roadmap corrections. Evidence: ev-notion-isolation-audit-20261212, ev-notion-n5-implementation-20261025, ev-notion-verified-pilot-20261212
  - Supporting work: Connect GitHub releases and deployments (proposed). Expected impact: Current provider evidence reduces manual roadmap corrections.
- **People can tell what each status means** (proposed; medium confidence) · Near
  - Supporting work: Roadmaps expose decision gaps and upgrade guidance safely (completed). Expected impact: Each view explains its own decision, measures and execution context without unsupported precision. Evidence: ev-local-plan-del-roadmap-decision-quality
  - Supporting work: Match status labels and filters to each view (proposed). Expected impact: Readers can distinguish priority, progress and release readiness.
- **Teams can update RMP without rebuilding their setup** (proposed; medium confidence) · Near
  - Pilot upgrades requiring no manual repairs: target 100 %
  - Supporting work: Update RMP with one command (proposed). Expected impact: Teams can adopt a new version without recreating their local setup.
- **Roadmap outcomes can launch their next delivery workflow** (proposed; medium confidence) · Next
  - Supporting work: Start a workflow from an outcome (proposed). Expected impact: People can start the next step without rebuilding context in another tool.
- **Teams collaborate without weakening roadmap trust** (active; medium confidence) · Next
  - validated collaboration and integrity capability gates: target 3 phases
  - Supporting work: Offline-first RMP toolkit (completed). Expected impact: Provides conservative authority and append-only history
  - Supporting work: Match status labels and filters to each view (proposed). Expected impact: Makes roadmap state legible and consistent with the purpose of each view
  - Supporting work: Phase 7: Hosted collaboration and multi-user editing (proposed). Expected impact: Supports shared decisions without state divergence
  - Supporting work: Phase 9: Signed and verifiable transition receipts (proposed). Expected impact: Preserves trust as evidence and collaboration cross machine boundaries
  - Supporting work: Phase 10: Bidirectional provider updates (blocked). Expected impact: Applies reviewed changes with explicit authority and rollback
  - Supporting work: Roadmaps expose decision gaps and upgrade guidance safely (completed). Expected impact: Expose evidence gaps and parent-child disagreement while preserving canonical authority and local protocol additions. Evidence: ev-local-plan-del-roadmap-decision-quality

## Decision frame

- audience: People and agents maintaining RMP
- horizon: Now / Near / Next
- decision: Which bet should we test next?

## Provisional quality findings

Advisory only; recorded state and strategic authority are preserved.
- out-connected-roadmap-evidence: Record an observed measurement with supporting evidence, or identify how it will be collected.
- out-connected-roadmap-evidence: Record the numeric baseline in rmp/quality.baseline, or identify the baseline measurement needed.
- out-trustworthy-collaboration: Record an observed measurement with supporting evidence, or identify how it will be collected.
- out-trustworthy-collaboration: Record the numeric baseline in rmp/quality.baseline, or identify the baseline measurement needed.
- out-trustworthy-collaboration: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- del-mvp-toolkit: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- del-mvp-toolkit: Explain what supports high confidence in rmp/quality.confidenceBasis, including whether it concerns scope, delivery, or impact.
- mil-mvp-package-ready: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-mvp-package-ready: Explain what supports high confidence in rmp/quality.confidenceBasis, including whether it concerns scope, delivery, or impact.
- rel-phase-01-canonical-contracts: Explain what supports high confidence in rmp/quality.confidenceBasis, including whether it concerns scope, delivery, or impact.
- mil-phase-06-reference-connector: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- rel-phase-06-connected-evidence: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- del-cross-view-status-semantics: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-cross-view-status-model: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- del-phase-07-hosted-collaboration: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-phase-07-collaboration-pilot: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- rel-phase-07-collaboration-preview: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- del-phase-08-portfolio-aggregation: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-phase-08-portfolio-model: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- rel-phase-08-portfolio-preview: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- del-phase-09-signed-receipts: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-phase-09-threat-model: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- rel-phase-09-verifiable-history: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- del-phase-10-provider-writeback: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-phase-10-safe-writeback: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- rel-phase-10-bidirectional-sync: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- out-browser-muir334r: Record an observed measurement with supporting evidence, or identify how it will be collected.
- out-browser-muir334r: Record the numeric baseline in rmp/quality.baseline, or identify the baseline measurement needed.
- out-browser-muir334r: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- out-browser-muir699h: Record an observed measurement with supporting evidence, or identify how it will be collected.
- out-browser-muir699h: Record the numeric baseline in rmp/quality.baseline, or identify the baseline measurement needed.
- out-browser-muir699h: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-notion-n1: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-notion-n2: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-notion-ns: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-notion-n6: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- del-github-release-deployment-sync: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-github-release-scope: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-github-release-pilot: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- out-upgrades-preserve-work: Record an observed measurement with supporting evidence, or identify how it will be collected.
- out-upgrades-preserve-work: Record the numeric baseline in rmp/quality.baseline, or identify the baseline measurement needed.
- out-upgrades-preserve-work: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- del-safe-updates: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- del-start-workflow: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-notion-codex-browser: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.

## Bets and releases

### Upcoming bets

- **1 · Update RMP with one command**
  - Outcome: Teams can update RMP without rebuilding their setup
- **2 · Match status labels and filters to each view**
  - Outcome: People can tell what each status means
  - Outcome: Teams collaborate without weakening roadmap trust
- **3 · Connect GitHub releases and deployments**
  - Outcome: Roadmap evidence connects across tools and repositories
- **4 · Start a workflow from an outcome**
  - Outcome: Roadmap outcomes can launch their next delivery workflow
- **Unranked · Hosted collaboration and multi-user editing**
  - Outcome: Teams collaborate without weakening roadmap trust
- **Unranked · Cross-repository portfolio aggregation**
  - Outcome: Roadmap evidence connects across tools and repositories
- **Unranked · Signed and verifiable transition receipts**
  - Outcome: Teams collaborate without weakening roadmap trust
- **Unranked · Bidirectional provider updates** (blocked)
  - Outcome: Roadmap evidence connects across tools and repositories
  - Outcome: Teams collaborate without weakening roadmap trust

### In progress

- **Connected evidence — Notion first, GitHub follows** (active; medium confidence)
  - Outcome: Roadmap evidence connects across tools and repositories

### Release history

- **Canonical contracts and protocol assets** · 2026-09-22
  - Released the shared roadmap file format, validation rules, and maintenance instructions that the rest of RMP builds on.

## Work history

- 2026-12-13 · Connect an optional read-only Notion source · active → completed
- 2026-12-13 · Compare the Notion connection with real data · active → completed
- 2026-12-13 · Compare the Notion connection with real data · proposed → active
- 2026-12-13 · NS: Verify credential safety and ongoing dependency checks · active → completed
- 2026-12-13 · NS: Verify credential safety and ongoing dependency checks · proposed → active
- 2026-12-12 · N5: Preserve Blogging views on every sync and save · active → completed
- 2026-11-03 · Roadmaps expose decision gaps and upgrade guidance safely · active → completed
- 2026-10-25 · N5: Preserve Blogging views on every sync and save · proposed → active
- 2026-10-20 · N4: Refresh safely with last-good data and stale notices · active → completed
- 2026-10-20 · N4: Refresh safely with last-good data and stale notices · proposed → active
- 2026-10-20 · N3: Map editorial statuses and preserve the two-post Now queue · active → completed
- 2026-10-20 · N3: Map editorial statuses and preserve the two-post Now queue · proposed → active
- 2026-10-20 · N2: Read complete Notion snapshots securely · active → completed
- 2026-10-20 · N2: Read complete Notion snapshots securely · proposed → active
- 2026-10-20 · N1: Preview migration without losing post IDs or curation · active → completed
- 2026-10-20 · N1: Preview migration without losing post IDs or curation · proposed → active
- 2026-10-20 · Connect an optional read-only Notion source · proposed → active
- 2026-09-20 · del-cli · proposed → active

## Recommendations

No open recommendations.

## Evidence

- Design first-install integration choices and later management during GitHub scoping. Test the flow with team release and deployment evidence. Repository-specific filters remain independent. (strategic; User request to attach integration setup to future GitHub work)
- Plan explicitly completed for del-roadmap-decision-quality (deterministic; local)
- Plan explicitly completed for mil-notion-n5 (deterministic; local)
- Phases 0-5 are marked complete and establish the tested offline-first toolkit baseline. (deterministic; implementation plan)
- The owner accepted delivery on desktop and live evidence and moved Codex browser checks to follow-up. Release sign-off remains separate. (strategic; Roadmap owner confirmation in this session)
- Phases 1A and 1B verified credential isolation and enabled ongoing dependency checks. The audit passed on the merged pilot PR. (deterministic; Merged Notion implementation and verification)
- Notion N1 source contracts and migration-preview implementation exist locally with behavioral tests. (deterministic; Local implementation and tests)
- N1 complete: 204 unit/integration tests, eight E2E tests, lint, format, types, build and global/new-module coverage gates pass. No live provider or Blogging migration performed. (deterministic; Verified local quality gates)
- Read-only bounded Notion client and snapshot collection implemented locally with behavioral tests. (deterministic; N2 implementation and verified local test results)
- N2 verified: 259 tests, eight E2E, format/lint/types/build, global coverage and both new modules exceed all 80% gates. No live provider or Blogging cutover claimed. (deterministic; N2 implementation and verified local test results)
- N3 pure editorial projection, source-mirror authority and append-only source audit are implemented locally. (deterministic; N3 implementation and verified local test results)
- N3 verified: 298 tests, eight E2E tests, lint, format, types, build and all global/new-module coverage gates pass. Live refresh and Blogging cutover remain pending. (deterministic; N3 implementation and verified local test results)
- N4 source-refresh orchestration, last-good fallback, process locks and transaction recovery are implemented locally. (deterministic; N4 implementation and verified local test results)
- N4 verified: 333 tests, eight E2E tests, lint, format, types, build and global/new-module coverage gates pass. Blogging presentation, live pilot and security controls remain separate phases. (deterministic; N4 implementation and verified local test results)
- N5 presentation pipeline and Blogging wrapper implemented; 345 tests, nine E2E and code/coverage gates pass. Actual Blogging visual acceptance blocked by browser URL policy; live migration remains pending. (deterministic; Local implementation and verified automated tests)
- The owner verified six links and mappings among 279 accessible rows. Both expected suggestions appeared with zero false or missed suggestions. Repeat, offline and disconnect checks passed on desktop. (deterministic; Merged Notion implementation and verification)
- Phase 1 canonical contracts and protocol assets were included in the first complete RMP implementation pushed to main. (deterministic; Git commit on origin/main)
- The design defers provider authentication, hosted collaboration, portfolio aggregation, signed receipts, and bidirectional provider writes. (strategic; design document)
- User selected Notion first for the existing Blogging workflow; GitHub follows for team release/deployment status. Provider work is planned, not implemented. Roadmap detail added at user request. (strategic; User-approved provider sequence and Notion implementation plan)
- RMP now renders delivery as a horizontal output schedule and releases as an evidence-backed chronology, enabling its own post-MVP roadmap to use the protocol. (deterministic; Git commit)

## Validation needs

- low uncertainty

