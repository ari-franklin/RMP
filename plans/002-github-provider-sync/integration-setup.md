# Choose integrations when setting up RMP

RMP-Item: del-github-release-deployment-sync

**Design for the [GitHub scope milestone](plan.md).** Review this flow before implementing the team release and deployment pilot. The commands and prompts below describe proposed behavior.

## User outcome

A repository owner can connect the tools their team uses, see exactly what will enter the roadmap and change those choices later without reinstalling RMP.

## First installation

During interactive `npx rmp init`, ask **Where does your work live?** Show only supported integrations. Keep local files enabled and suggest local Git when the repository uses it. Explain that GitHub requires separate permission. Detecting a remote never grants access.

```text
[x] Local project files
[x] Git — local branches, tags and commits
[ ] GitHub — releases and deployments
[ ] Notion — database rows

[Continue]   [Set up later]
```

Skipping leaves a usable local roadmap. Non-interactive installs keep existing defaults, never prompt and never enable remote access implicitly. Re-running setup preserves existing choices.

## Walkthrough for the GitHub pilot

1. **Connect.** Choose a team repository and verify read-only access. Explain the requested permissions. Keep credentials in a local secret store, outside repository files, generated views and logs.
2. **Choose evidence.** Select releases, deployments or both. Choose whether prereleases count and which environments matter. Show staging and production separately.
3. **Map records.** Link a release or deployment to an existing delivery item. Show the source link, the observed event and any suggested change. A release alone cannot prove production deployment or outcome success.
4. **Preview.** Show included, excluded, unlinked and ambiguous records, affected items and proposed changes. For example, a release deployed to staging with a failed production deployment must show both results and leave production unconfirmed. Let users inspect source links, revise filters or cancel without writing roadmap changes.
5. **Confirm and sync.** Save approved settings per repository. Apply only changes allowed by its authority rules. Show last successful refresh and any stale state. A partial read preserves the last complete view.

## Reuse the flow for Notion

Offer only modes supported by the selected provider. Explain who controls each field before asking for confirmation.

| Mode | Behavior |
| --- | --- |
| Suggest updates | Compare explicitly linked rows with existing items. The owner reviews differences. This is the current generic Notion behavior. |
| Import and maintain items | Preview new items and identify which fields the source maintains. Preserve local curation and history when a record leaves the filter. Generalizing this mode from Blogging is future work. |

For example, Blogging includes rows whose Type contains the exact Blog tag, including rows with additional tags. Drafting and Scheduled go to Now without a cap, Outlining to Next, Idea to Later and Published to Published. Skip other statuses. These choices belong to Blogging alone. Discover each database's properties and options before offering mappings.

## After installation

Propose `npx rmp integrations` for existing installations. Show enabled sources, scope, last successful sync and errors. Let users add, test, reconfigure, pause or disconnect each source independently. Preview scope changes before saving. Disconnecting stops reads and preserves accepted history. Offline operation needs no provider credentials.

## Acceptance for the team pilot

- [ ] A new user can skip setup and an existing user can add GitHub without reinstalling or disturbing Notion.
- [ ] A team member can select a repository, distinguish staging from production and explain a proposed change from its source link without editing JSON.
- [ ] Preview counts reconcile with an independent sample. Cancel and repeat sync produce no unintended changes or duplicate evidence.
- [ ] Disabled and offline providers read no credentials and make no remote requests. Failed access preserves the last good view and offers a retry.
- [ ] Two repositories can use different filters and mappings without affecting one another. No credential appears in tracked files, output or diagnostics.

Record setup completion, manual interventions and incorrect suggestions during the pilot. Decide whether to expand based on those observations. OAuth and additional providers such as Linear and Jira remain later options.

## Release history in the team pilot

Keep future work in the ranked bets list. A bet may have an expected end date for the optional timeline. A planned date passing, merging a pull request or completing a bet never creates a release.

After connecting GitHub, summarize published releases newest first. Show the repository, version, actual publication date, a short summary of what shipped, links to the original release and any explicitly linked bets. Deduplicate refreshes by repository and release ID. Exclude drafts and respect the owner's prerelease selection. Report deployment environments separately. Verify that a revised forecast changes only the bet timeline and a published release appears once in history.
