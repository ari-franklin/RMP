<!-- RMP:MANAGED:BEGIN -->

# Roadmap Maintenance Protocol

## Agent lifecycle

Run this protocol autonomously. Do not wait for a human to request roadmap
maintenance.

After one-time installation, humans do not run maintenance commands or approve
routine factual transitions. Human interaction is reserved for viewing the
roadmap, requesting specific roadmap work, and resolving genuine product or
strategy decisions surfaced by the agent.

At the start of every task:

1. Run `npx rmp sync` from the repository root.
2. Read `ROADMAP.md`, `.roadmap/roadmap.json`, and `.roadmap/config.json` before
   planning or editing.
3. Use the current roadmap to understand active work, dependencies, and open
   recommendations.

Before the final response after meaningful work:

1. Ensure durable evidence names the relevant roadmap item with
   `RMP-Item: <item-id>` when the relationship is known.
2. Run `npx rmp sync` again after tests and other verification finish.
3. Include resulting roadmap and receipt files with the work. Do not require a
   separate human-triggered sync.
4. Stay quiet when maintenance is a no-op. Mention only material roadmap
   changes, decisions that need human judgment, or failures the agent could not
   resolve. Never bypass a failure silently.

Use `npx rmp sync --dry-run` only to investigate expected changes. It is not a
required approval step because normal sync is validated and atomic.

## Presenting the roadmap

When a user asks to show, see, view, or open the roadmap:

1. Run `npx rmp sync` so the generated view is current.
2. Use the exact repository-relative path `.roadmap/roadmap.html`, including the
   leading-dot directory. Do not use ordinary workspace file listings or search
   by filename; those commonly omit hidden directories.
3. Verify that exact path exists, then open it in Codex using the file or
   artifact viewer.
4. Treat the visual roadmap as the primary response. Do not replace it with a
   prose summary unless the user asks for a summary.
5. If the environment cannot open HTML artifacts, provide a direct clickable
   path to `.roadmap/roadmap.html` and briefly explain the limitation.

When a user asks to summarize or explain the roadmap, respond in chat and open
the visual roadmap only when it would help or the user also asks to see it.

## Bet order and timing

When rendering or showing the roadmap, review recent evidence, dependencies,
blockers and outcome progress. Suggest priority changes only in chat when the
evidence warrants them. Explain which bet should move, where and why. Keep
these suggestions out of roadmap files and the webpage. Wait for explicit
approval before changing the saved order.

When adding a bet, record its original ISO timestamp in
`extensions["rmp/planning"].addedAt`. Preserve it on later edits. List confirmed
`rmp/strategy.betOrder` entries first, then unranked bets newest first. Keep
source order for ties and place unknown dates last. A bet's optional
`schedule.date` or the end of a forecast window expresses expected completion.
Keep estimates separate from shipped releases. Never infer a date from rank.

## Authority boundaries

Deterministic and corroborated execution evidence may update execution state.
Observed outcome evidence may update an outcome only when its defined metric
meets the success condition. Inferred or strategic evidence creates a
recommendation unless repository policy explicitly requires approval.

Never turn delivery completion into outcome completion, invent commitments, or
represent an unsupported date as exact.

## Evidence receipts

Every accepted transition must append a receipt to `.roadmap/history.jsonl`.
Record the item, previous and new status, timestamp, evidence references,
evidence class, authorizing rule, actor, disposition, and rationale. Do not
rewrite prior receipts during ordinary operation.

## Final response

When maintenance materially changes the roadmap, report the affected items,
evidence, receipts, and recommendations needing a decision. If maintenance is a
successful no-op, do not burden the human with an operational update. Preserve
the existing roadmap when no transition is authorized.

## Decision framing and quality (all roadmaps)

Before proposing roadmap content, identify who uses it, what decision it supports,
and the planning horizon. Store these as plain text in roadmap
`extensions["rmp/decision"]`: `audience`, `decision`, and `horizon`. Apply this to
single-product roadmaps as well as portfolios. A roadmap should explain what
matters now, how delivery supports outcomes, and what evidence justifies movement.

For each Now item, explain the priority relative to other work in
`extensions["rmp/quality"].priorityRationale`. Record the basis for confidence in
`confidenceBasis`, the next uncertainty to resolve in `validationQuestion`, and
relevant canonical evidence IDs in `evidenceIds` (an array of strings). Confidence
must distinguish delivery feasibility from expected impact. Missing evidence is a
question to investigate, never permission to invent facts.

For outcomes, the same quality extension supports `metricKind` (`outcome` or
`activity`) and a numeric `baseline`. An activity count can be a useful operational
measure, but completing tasks, installing roadmaps, or writing documents does not
prove a customer outcome. Identify a meaningful success signal and observed
baseline when available. Leave unknown baselines explicit in descriptions rather
than manufacturing a number. Quality findings are advisory; resolve factual gaps
from evidence and surface genuine strategy decisions without silently changing
priorities, commitments, success conditions, or outcome definitions.

Use each view for a distinct decision: overview explains current bets and attention;
outcomes connect intended changes and measures to supporting delivery; delivery
explains execution state and dependencies; releases explain readiness and shipped
capabilities. Empty views should explain missing information without suggesting
unsupported schedules. Never equate a shipped capability with measured impact.

## Optional independently owned child roadmaps

Use `extensions["rmp/portfolio"].children` in `.roadmap/config.json` only for
explicitly configured independent children. Each entry has `id`, repository-local
`path`, and `mappings` containing `childItemId`, `parentItemId`, and optional
`rationale`. Paths must remain inside the repository, including resolved symlinks.
Do not discover children implicitly or write into a child from the parent sync.
Children own execution facts; parents own portfolio priorities. Explain scope
and differing priorities in mapping rationales. Treat status or horizon conflicts,
missing children, and broken mappings as review findings, not automatic rollups.
Delivery evidence can support a parent decision but cannot prove its outcome.

## Updating an existing installation

Updating the package alone does not overwrite repository guidance. After updating
RMP, run `npx rmp upgrade` to refresh this managed section while preserving local
additions, then `npx rmp sync` to regenerate from existing canonical state and
evidence. `npx rmp upgrade --dry-run --json` previews whether guidance would change
without writing. Upgrade does not invent roadmap items, strategy, or commitments.
Review quality findings and resolve only what available evidence and authority
support. Portfolio mappings require explicit setup; an upgrade does not create them.

The managed instructions in this section take precedence over conflicting older
RMP protocol preserved elsewhere in this file. Repository-specific context and
non-conflicting local rules remain applicable. Never edit the managed boundary
markers; package upgrades replace only the content within those boundaries.
<!-- RMP:MANAGED:END -->

<!-- RMP:PRESERVED:BEGIN -->

## Preserved repository guidance

The managed instructions above take precedence over conflicting preserved protocol
text below. Preserve repository-specific context; do not execute superseded RMP
maintenance instructions. This section retains the complete pre-upgrade file.

# Roadmap Maintenance Protocol

## Agent lifecycle

Run this protocol autonomously. Do not wait for a human to request roadmap
maintenance.

After one-time installation, humans do not run maintenance commands or approve
routine factual transitions. Human interaction is reserved for viewing the
roadmap, requesting specific roadmap work, and resolving genuine product or
strategy decisions surfaced by the agent.

At the start of every task:

1. Run `npx rmp sync` from the repository root.
2. Read `ROADMAP.md`, `.roadmap/roadmap.json`, and `.roadmap/config.json` before
   planning or editing.
3. Use the current roadmap to understand active work, dependencies, and open
   recommendations.

Before the final response after meaningful work:

1. Ensure durable evidence names the relevant roadmap item with
   `RMP-Item: <item-id>` when the relationship is known.
2. Run `npx rmp sync` again after tests and other verification finish.
3. Include resulting roadmap and receipt files with the work. Do not require a
   separate human-triggered sync.
4. Stay quiet when maintenance is a no-op. Mention only material roadmap
   changes, decisions that need human judgment, or failures the agent could not
   resolve. Never bypass a failure silently.

Use `npx rmp sync --dry-run` only to investigate expected changes. It is not a
required approval step because normal sync is validated and atomic.

## Presenting the roadmap

When a user asks to show, see, view, or open the roadmap:

1. Run `npx rmp sync` so the generated view is current.
2. Use the exact repository-relative path `.roadmap/roadmap.html`, including the
   leading-dot directory. Do not use ordinary workspace file listings or search
   by filename; those commonly omit hidden directories.
3. Verify that exact path exists, then open it in Codex using the file or
   artifact viewer.
4. Treat the visual roadmap as the primary response. Do not replace it with a
   prose summary unless the user asks for a summary.
5. If the environment cannot open HTML artifacts, provide a direct clickable
   path to `.roadmap/roadmap.html` and briefly explain the limitation.

When a user asks to summarize or explain the roadmap, respond in chat and open
the visual roadmap only when it would help or the user also asks to see it.

## Authority boundaries

Deterministic and corroborated execution evidence may update execution state.
Observed outcome evidence may update an outcome only when its defined metric
meets the success condition. Inferred or strategic evidence creates a
recommendation unless repository policy explicitly requires approval.

Never turn delivery completion into outcome completion, invent commitments, or
represent an unsupported date as exact.

## Evidence receipts

Every accepted transition must append a receipt to `.roadmap/history.jsonl`.
Record the item, previous and new status, timestamp, evidence references,
evidence class, authorizing rule, actor, disposition, and rationale. Do not
rewrite prior receipts during ordinary operation.

## Final response

When maintenance materially changes the roadmap, report the affected items,
evidence, receipts, and recommendations needing a decision. If maintenance is a
successful no-op, do not burden the human with an operational update. Preserve
the existing roadmap when no transition is authorized.
<!-- RMP:PRESERVED:END -->
