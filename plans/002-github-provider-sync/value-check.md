# GitHub value check and refresh reliability

Date: 2026-10-18
RMP-Item: del-phase-06-provider-sync

## Decision

Defer the full GitHub connector build until a useful source-to-roadmap workflow is
identified. Preserve the implementation plan as a candidate. Fix the demonstrated
refresh reliability issue first. This records the user's accepted sequence, not a
claim that the broader connected-evidence outcome is completed or blocked.

## User evidence

The user expects to inspect and correct stale roadmap information before using it.
Their concrete publication example is a blogging repository: they manually publish
a post and update Notion, which is that repository's source of truth. GitHub alone
cannot observe that publication truth. Notion remains outside this MVP.

The user clarified that the lost repository-specific UI preferences are the selected
tab and filters. These should survive refreshed roadmap content.

## GitHub experiment

Read-only queries against ari-franklin/RMP returned:

- Latest 20 merged pull requests: empty list.
- Latest 20 pull requests in any state: empty list.

Source: authenticated GitHub CLI queries for the [RMP repository](https://github.com/ari-franklin/RMP).
No provider credential was printed or saved. No external changes were made.
The local recent commit history shows implementation activity, but there is no PR
sample from which to measure PR-to-roadmap matching accuracy or maintenance saved.
Issues, deployments, Notion records and historical publication data were not audited.

The result does not prove GitHub has no future value. It means this repository
currently provides no pull-request workflow to validate the proposed pilot. Do not
manufacture PRs or claim a reduction in manual maintenance from this empty sample.

## Refresh fix

Reproduced with regression tests:

1. The browser stored tabs, filters and content drafts under one revision-specific
   localStorage key. New revisions reset view preferences; the unscoped key also
   allowed repositories served at the same URL to share preferences.
2. Saving delivery-window labels replaced other rmp/view extension fields.
3. Browser saves rendered without the configured default view, unlike regular sync.

The fix separates stable repository-scoped browser preferences from revision-scoped
content drafts. Clearing a saved draft preserves the selected tab and filters.
Repository view extensions are merged, and browser saves honor the configured default
view using the same scope as sync. Invalid stored tab names fall back to the configured
view. Existing unscoped browser state is not migrated because its originating repository
cannot be identified safely; users may need to select preferences once after upgrading.

Preferences remain local to the browser/origin and checkout path. Moving a checkout,
clearing browser storage, or changing browser origins does not promise preference
transfer. Saved repository configuration continues to live in repository files.

## Revisit gate

Before building Phase 6, identify several real source records that repeatedly make a
roadmap stale, verify which system owns their truth, and estimate setup/review effort
against maintenance avoided. Resume the GitHub plan only if GitHub provides that
useful workflow. A Notion connector is a separate future scope decision.

## Verification

- 132 unit/integration tests passed.
- Eight E2E tests passed, including cross-revision preferences, repository isolation,
  and preferences surviving a successful save/reload.
- Build, type checking, lint and formatting for changed source/tests/plan passed.
- Repository-wide formatting still flags .agents/skills/high-end-visual-design/SKILL.md
  and generated roadmap artifacts; no claim that this global check passed.
- Changes are in this RMP checkout. Other repositories using an installed copy need
  the updated package and a regenerated roadmap before receiving the fix.

## Team-workflow clarification — 2026-10-19

The user intends to introduce RMP to their team, whose work requires GitHub.
The empty personal-repository PR sample does not invalidate that use case.
Keep GitHub as a planned team integration; validate its mappings against a team
repository when available. Use the existing Blogging/Notion workflow for the
first personal MVP. No team repository or team access has been requested yet.

The user subsequently selected release/deployment status as the first GitHub team
workflow. The PR-focused plan must be revised for that use case before execution.
On 2026-10-19 the user explicitly chose to keep the settings changes local; no
commit or push is authorized by the current task.
