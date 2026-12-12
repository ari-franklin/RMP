# Optional Notion evidence

Connect one data source to compare Notion rows with existing roadmap items.
RMP reads the schema and queries rows. It never edits Notion. A linked difference
can suggest a change to an active, proposed or blocked deliverable or milestone.
Only a local decision can act on that suggestion. Ordinary local evidence still
follows your repository's authority rules.

## Choose the source

Give a read-only connection access to the selected database. Confirm the intended
data source with its owner, especially when the database has several sources.
Keep the token in a local secret store and supply it to the process as
`RMP_NOTION_TOKEN`. The generic reader ignores calendar fallback credentials.
Keep tokens out of chat, command arguments, configuration and CI.

For inspection, set `RMP_NOTION_SOURCE_ID` locally to the data source's lowercase,
hyphenated UUID. From a project with `roadmap-maintenance-protocol` installed,
run this command in a private terminal. It checks the source identity and prints
property names, IDs, types and available option IDs and names. Keep the output local.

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

## Link rows explicitly

Merge the following synthetic example into `.roadmap/config.json`. Preserve
other settings and enabled adapters. The existing `notion` calendar adapter
and `notion-source` cannot be enabled together.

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

- Replace the sample IDs. Choose the title property and one status or select
  property by their stable IDs. Every accessible row needs a valid selection.
  A null or malformed status anywhere, even on an unlinked row, fails the read.
- In `statusMap`, use option IDs as keys. Map to `proposed`, `active`,
  `blocked` or `completed`. An unmapped valid option produces no suggestion.
- In `links`, use lowercase page IDs without hyphens as keys and existing
  roadmap item IDs as values. Each target can appear once. Only linked pages
  outside the archive and trash supply observations.

## Preview and refresh

1. Run `npx rmp sync --dry-run --json` locally. Check the linked, unlinked,
   missing and unknown counts in the diagnostics. Compare each suggestion with
   its intended local item. A preview writes no files.
2. Run `npx rmp sync` to save the result. In Context overview, compare the
   proposed status with the local item and follow **Source** to check the row.
   The date beside the green dot is the last successful refresh. **Changed at**
   is when the source row was edited. ROADMAP.md also lists suggestions.
3. Keep source links and identifiers private. Check repository visibility before
   sharing generated files. The cache contains linked page IDs, option IDs and
   edit times. It omits source titles and unlinked row content.

## Work offline or disconnect

A failed online refresh exits with code 1. A yellow dot describes the problem.
If the same binding has a complete saved read, its suggestions and last success
time remain visible. Otherwise the notice says there has been no successful
refresh. An empty complete read can retire old suggestions without cancelling work.

Use `npx rmp sync --offline` to skip credentials and requests intentionally.
Rendering and browser saves use local state only. To disconnect, remove
`notion-source` from `adapters.enabled` and run `npx rmp sync`. This hides the
notice and current suggestions while preserving local work and historical
records. After disconnecting, you may remove only the two generic cache files,
`.roadmap/sources/notion-source.json` and `.roadmap/sources/notion-source-health.json`.

## Existing Notion calendar workflow

The Notion adapter reads one explicitly configured data source. It never writes to
Notion or publication files. The live Blogging migration and acceptance pilot are
still pending N6; do not claim that local implementation proves live freshness.

### Local entry point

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

### Source setup and failures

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
