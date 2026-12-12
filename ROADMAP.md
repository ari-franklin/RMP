# RMP Roadmap

Revision: 26 | Schema: 1.0.0
Selected format: Now / Next / Later
Rationale: Horizon clarity is useful without unsupported date precision.

## Strategic anchor

- **Statuses are contextual to the view one is looking at** (proposed; medium confidence)
- **Roadmap evidence connects across tools and repositories** (active; medium confidence)
- **Roadmap outcomes can launch their next delivery workflow** (proposed; medium confidence)
- **Teams collaborate without weakening roadmap trust** (active; medium confidence)

## Current focus

### Completed

- **Offline-first RMP toolkit** (completed; high confidence)
- **Roadmaps expose decision gaps and upgrade guidance safely** (completed; high confidence)

### In progress

- **Notion MVP: Keep Blogging’s editorial roadmap current** (active; medium confidence)
- **Phase 6: Connected evidence — Notion first, GitHub follows** (active; medium confidence)

### Up next

- **Cross-view status semantics and controls** (proposed; medium confidence)
- **Phase 7: Hosted collaboration and multi-user editing** (proposed; low confidence)
- **Phase 9: Signed and verifiable transition receipts** (proposed; medium confidence)

### Blocked

- **Phase 10: Bidirectional provider updates** (blocked; low confidence)

## Assumptions

- Repositories remain the canonical owner of roadmap state.
- Provider integrations can preserve provenance without storing credentials in roadmap files.

## Outcomes

- **Statuses are contextual to the view one is looking at** (proposed; medium confidence) · Now
  - Supporting work: Roadmaps expose decision gaps and upgrade guidance safely (completed). Expected impact: Each view explains its own decision, measures and execution context without unsupported precision. Evidence: ev-local-plan-del-roadmap-decision-quality
- **Roadmap evidence connects across tools and repositories** (active; medium confidence) · Now
  - validated connected-evidence capability gates: target 3 phases
  - Supporting work: Offline-first RMP toolkit (completed). Expected impact: Provides the repository-native evidence baseline
  - Supporting work: Phase 6: Connected evidence — Notion first, GitHub follows (active). Expected impact: Brings live evidence into the existing authority model
  - Supporting work: Phase 8: Cross-repository portfolio aggregation (proposed). Expected impact: Makes cross-repository tradeoffs and dependencies visible
  - Supporting work: Phase 10: Bidirectional provider updates (blocked). Expected impact: Closes the loop between accepted roadmap changes and planning providers
  - Supporting work: Notion MVP: Keep Blogging’s editorial roadmap current (active). Expected impact: Current provider evidence reduces manual roadmap corrections.
  - Supporting work: GitHub: Keep team release and deployment status current (proposed). Expected impact: Current provider evidence reduces manual roadmap corrections.
- **Roadmap outcomes can launch their next delivery workflow** (proposed; medium confidence) · Near
- **Teams collaborate without weakening roadmap trust** (active; medium confidence) · Near
  - validated collaboration and integrity capability gates: target 3 phases
  - Supporting work: Offline-first RMP toolkit (completed). Expected impact: Provides conservative authority and append-only history
  - Supporting work: Cross-view status semantics and controls (proposed). Expected impact: Makes roadmap state legible and consistent with the purpose of each view
  - Supporting work: Phase 7: Hosted collaboration and multi-user editing (proposed). Expected impact: Supports shared decisions without state divergence
  - Supporting work: Phase 9: Signed and verifiable transition receipts (proposed). Expected impact: Preserves trust as evidence and collaboration cross machine boundaries
  - Supporting work: Phase 10: Bidirectional provider updates (blocked). Expected impact: Applies reviewed changes with explicit authority and rollback
  - Supporting work: Roadmaps expose decision gaps and upgrade guidance safely (completed). Expected impact: Expose evidence gaps and parent-child disagreement while preserving canonical authority and local protocol additions. Evidence: ev-local-plan-del-roadmap-decision-quality


## Provisional quality findings

Advisory only; recorded state and strategic authority are preserved.
- Name who uses this roadmap to make decisions.
- State the planning horizon without inventing dates.
- State the decision this roadmap should help its audience make.
- out-connected-roadmap-evidence: Record an observed measurement with supporting evidence, or identify how it will be collected.
- out-connected-roadmap-evidence: Record the numeric baseline in rmp/quality.baseline, or identify the baseline measurement needed.
- out-connected-roadmap-evidence: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- out-connected-roadmap-evidence: Explain why this active Now item deserves attention ahead of other work in rmp/quality.priorityRationale.
- out-trustworthy-collaboration: Record an observed measurement with supporting evidence, or identify how it will be collected.
- out-trustworthy-collaboration: Record the numeric baseline in rmp/quality.baseline, or identify the baseline measurement needed.
- out-trustworthy-collaboration: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- del-mvp-toolkit: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- del-mvp-toolkit: Explain what supports high confidence in rmp/quality.confidenceBasis, including whether it concerns scope, delivery, or impact.
- mil-mvp-package-ready: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-mvp-package-ready: Explain what supports high confidence in rmp/quality.confidenceBasis, including whether it concerns scope, delivery, or impact.
- rel-phase-01-canonical-contracts: Explain what supports high confidence in rmp/quality.confidenceBasis, including whether it concerns scope, delivery, or impact.
- del-phase-06-provider-sync: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- del-phase-06-provider-sync: Explain why this active Now item deserves attention ahead of other work in rmp/quality.priorityRationale.
- mil-phase-06-reference-connector: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- rel-phase-06-connected-evidence: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- del-cross-view-status-semantics: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-cross-view-status-model: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- del-phase-07-hosted-collaboration: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- del-phase-07-hosted-collaboration: Name the uncertainty to resolve before committing to this exploratory Next item in rmp/quality.validationQuestion.
- mil-phase-07-collaboration-pilot: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-phase-07-collaboration-pilot: Name the uncertainty to resolve before committing to this exploratory Next item in rmp/quality.validationQuestion.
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
- del-notion-content-sync: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- del-notion-content-sync: Explain why this active Now item deserves attention ahead of other work in rmp/quality.priorityRationale.
- mil-notion-n1: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-notion-n2: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-notion-ns: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-notion-n6: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- del-github-release-deployment-sync: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-github-release-scope: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.
- mil-github-release-pilot: Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.

## Release plan

- **Notion MVP: Keep Blogging’s editorial roadmap current** (active; medium confidence)
  - Outcome: Roadmap evidence connects across tools and repositories
  - **N5: Preserve Blogging views on every sync and save** (active; medium confidence)
- **Phase 6: Connected evidence — Notion first, GitHub follows** (active; medium confidence)
  - Outcome: Roadmap evidence connects across tools and repositories
- **Phase 1: Canonical contracts and protocol assets** (completed; high confidence; Published: 2026-09-22)
- **Phase 6: Connected evidence preview** (proposed; medium confidence)
  - Outcome: Roadmap evidence connects across tools and repositories
  - **Phase 6: Connected evidence — Notion first, GitHub follows** (active; medium confidence)
  - **Notion reference connector passes live reliability and provenance gates** (proposed; medium confidence)
- **Phase 7: Collaboration preview** (proposed; low confidence)
  - Outcome: Teams collaborate without weakening roadmap trust
  - **Phase 7: Hosted collaboration and multi-user editing** (proposed; low confidence)
  - **A multi-user pilot resolves concurrent proposals without state divergence** (proposed; low confidence)
- **Phase 8: Portfolio preview** (proposed; low confidence)
  - Outcome: Roadmap evidence connects across tools and repositories
  - **Phase 8: Cross-repository portfolio aggregation** (proposed; low confidence)
  - **Three repository roadmaps aggregate without ID or authority conflicts** (proposed; low confidence)
- **Phase 9: Verifiable history preview** (proposed; medium confidence)
  - Outcome: Teams collaborate without weakening roadmap trust
  - **Phase 9: Signed and verifiable transition receipts** (proposed; medium confidence)
  - **Threat model and cross-machine verification format are approved** (proposed; medium confidence)
- **Phase 10: Bidirectional synchronization preview** (blocked; low confidence)
  - Outcome: Roadmap evidence connects across tools and repositories
  - Outcome: Teams collaborate without weakening roadmap trust
  - **Phase 10: Bidirectional provider updates** (blocked; low confidence)
  - **One provider supports idempotent writeback with approval and rollback** (blocked; low confidence)

## Work history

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
- 2026-10-20 · Notion MVP: Keep Blogging’s editorial roadmap current · proposed → active
- 2026-09-20 · del-cli · proposed → active

## Recommendations

No open recommendations.

## Evidence

- Plan explicitly completed for del-roadmap-decision-quality (deterministic; local)
- Phases 0-5 are marked complete and establish the tested offline-first toolkit baseline. (deterministic; implementation plan)
- Notion N1 source contracts and migration-preview implementation exist locally with behavioral tests. (deterministic; Local implementation and tests)
- N1 complete: 204 unit/integration tests, eight E2E tests, lint, format, types, build and global/new-module coverage gates pass. No live provider or Blogging migration performed. (deterministic; Verified local quality gates)
- Read-only bounded Notion client and snapshot collection implemented locally with behavioral tests. (deterministic; N2 implementation and verified local test results)
- N2 verified: 259 tests, eight E2E, format/lint/types/build, global coverage and both new modules exceed all 80% gates. No live provider or Blogging cutover claimed. (deterministic; N2 implementation and verified local test results)
- N3 pure editorial projection, source-mirror authority and append-only source audit are implemented locally. (deterministic; N3 implementation and verified local test results)
- N3 verified: 298 tests, eight E2E tests, lint, format, types, build and all global/new-module coverage gates pass. Live refresh and Blogging cutover remain pending. (deterministic; N3 implementation and verified local test results)
- N4 source-refresh orchestration, last-good fallback, process locks and transaction recovery are implemented locally. (deterministic; N4 implementation and verified local test results)
- N4 verified: 333 tests, eight E2E tests, lint, format, types, build and global/new-module coverage gates pass. Blogging presentation, live pilot and security controls remain separate phases. (deterministic; N4 implementation and verified local test results)
- N5 presentation pipeline and Blogging wrapper implemented; 345 tests, nine E2E and code/coverage gates pass. Actual Blogging visual acceptance blocked by browser URL policy; live migration remains pending. (deterministic; Local implementation and verified automated tests)
- Phase 1 canonical contracts and protocol assets were included in the first complete RMP implementation pushed to main. (deterministic; Git commit on origin/main)
- The design defers provider authentication, hosted collaboration, portfolio aggregation, signed receipts, and bidirectional provider writes. (strategic; design document)
- User selected Notion first for the existing Blogging workflow; GitHub follows for team release/deployment status. Provider work is planned, not implemented. Roadmap detail added at user request. (strategic; User-approved provider sequence and Notion implementation plan)
- RMP now renders delivery as a horizontal output schedule and releases as an evidence-backed chronology, enabling its own post-MVP roadmap to use the protocol. (deterministic; Git commit)

## Validation needs

- low uncertainty

