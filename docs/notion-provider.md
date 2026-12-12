# Notion content workflow

The Notion adapter reads one explicitly configured data source. It never writes to
Notion or publication files. The live Blogging migration and acceptance pilot are
still pending N6; do not claim that local implementation proves live freshness.

## Local entry point

Blogging uses `node .roadmap/sync.mjs <command>` with the neighboring RMP checkout
built (`npm run build` in RMP). No pull inside Blogging is needed. Updating another
machine requires pulling/building RMP and installing the local wrapper there.
The portable presentation and orchestration templates live in RMP's `templates/`.
Only synthetic post data appears in RMP tests.

- `sync` or `refresh`: collect configured sources and render the calendar.
- `view`: refresh once and print the exact HTML URL to open in Codex.
- `serve`: refresh once before listening, then serve the calendar on localhost.
  Browser saves use the same presentation. **Refresh source** performs one explicit
  refresh; page loads, health checks, and asset requests do not fetch Notion.
- `render`: rebuild presentation from local data without contacting Notion.
- `--offline`: avoid provider credentials and network calls, retaining an explicit
  offline notice. Static HTML never refreshes itself.
- `--dry-run`: preview sync/render changes without writes; unavailable with serve.

Each refresh preserves Themes, Posts (Kanban), Releases (Published), analytics,
and hidden default panels. Tabs and filters use repository-scoped preferences
independent of roadmap revision. Only explicitly published posts appear in
Published; completed infrastructure milestones do not. Unassigned posts remain
visible under Unassigned. Existing publication dates and source dates are retained.

The presentation callback is trusted application code passed to `runSync`,
`startLocalServer`, and `saveRoadmapChanges`. It runs before the transaction commits.
Repository JSON cannot select scripts or execute shell commands. Source health is
inserted after the transform so it remains above the calendar even after saves.
If the transform fails, the transaction does not replace the existing roadmap.

## Source setup and failures

Bind the source, properties, and status options by ID through the N1 migration
preview before enabling live cutover. Preserve Now selection, aliases, curation,
and theme relationships. Drafting fills at most two Now slots; overflow and
outlining go Next, ideas Later, and publication goes Done.

Online credentials are read from `RMP_NOTION_TOKEN`, `NOTION_TOKEN`, then
`NOTION_API_KEY`. Keep these outside the repository and browser. Responses and
pagination are bounded; failed or incomplete collection retains the last good
source snapshot with a visible notice. A missing legacy configuration is an
uninitialized source, not a successful refresh. Offline mode explicitly reports
that no refresh was attempted.

Blogging's old ingestion scripts remain for rollback until the N6 pilot succeeds.
Do not combine them with the new transaction pipeline. The original presentation
script and maintenance instructions are backed up locally under
`.roadmap/legacy-n5/`. NS adds the ongoing dependency/security controls before N6.

## Preparing a read-only source outside the calendar workflow

The optional `notion-source` adapter adds review suggestions to the local roadmap.
Keep the existing `notion` calendar adapter separate. Enable only one at a time.

1. Choose one data source and share it with a read-only connection. Supply
   `RMP_NOTION_TOKEN` through the local process environment. This reader ignores
   the calendar adapter's fallback credentials.
2. Select a title property and a status or select property by stable ID. Check
   **every row**, including unlinked rows. A null or malformed status anywhere
   fails the whole read. Correct the source data before retrying. A valid option
   without a local mapping can be observed but cannot suggest a status.
3. Map option IDs to local statuses and link page IDs to existing item IDs
   explicitly. Only linked, non-archived pages outside the trash contribute
   observations. Each observation contains the page ID, option ID and edit time.
   Titles and unlinked page contents are omitted.

Review uses complete reads only. A discrepancy can suggest a change to an open
deliverable or milestone. It cannot change local status or generate a transition
receipt. A failed or offline read supplies no rows for review. An empty successful
read can retire obsolete suggestions without cancelling local work.

Add the binding to `adapters.notionSource` and include `notion-source` in
`adapters.enabled`. Preserve your other settings. See the
[synthetic configuration](../plans/005-notion-read-only/plan.md#data-and-example).

Run `npx rmp sync --dry-run --json` to inspect recommendations and counts for
linked, unlinked, missing and unmapped rows in the diagnostics. Run `npx rmp sync`
to save the complete result. Context and ROADMAP.md show the linked suggestion
and change time. The source notice reports the last successful refresh separately.

A failed online read returns exit code 1 and retains the last complete result for
the same binding. Use `npx rmp sync --offline` to skip the request deliberately.
Rendering and browser saves use local state only. Remove `notion-source` from the
enabled list and sync to hide current suggestions while retaining history.
