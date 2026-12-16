# ADR-0083: Dispatch upstream Slack release announcements after Cloudflare Pages deploys

Status: Accepted

Date: 2026-12-15

## Context

When upstream publishes a core `relate` release, it attaches `releases.json`,
`install.sh` and `install.ps1` to the GitHub release and sends a
`relate-release` `repository_dispatch` poke to this repository (upstream
ADR-0546). `deploy-cf.yml` fetches those release-discovery files and deploys
the site to Cloudflare Pages (ADR-0074), typically within two to three minutes.

Previously, upstream's release pipeline posted the Slack announcement and ran
`self-update-smoke` directly, before `relatedb.ai/releases.json` served the new
version. Readers who saw the Slack message and ran `relate upgrade` right away
could still see the prior release until Cloudflare Pages finished deploying.
Upstream decoupled the Slack announcement and `self-update-smoke` into a
standalone `workflow_dispatch` workflow (`slack-announce.yml`, amending upstream
ADR-0465) so the site deploy can trigger it once the discovery files are live.

Two constraints apply here. First, `deploy-cf.yml` enforces strict secret
isolation across jobs (ADR-0059): `CLOUDFLARE_API_TOKEN` stays in `deploy` and
`RELATE_UPSTREAM_TOKEN` stays read-only. Second, `deploy-cf.yml` cancelled
in-progress runs and used GitHub's default single pending concurrency slot
(`cf-pages-<ref>`), so a push to `main` arriving while a `relate-release`
deploy was running or waiting in the pending slot would cancel the dispatch run
and redeploy without its `client_payload`, silently dropping the announcement.

## Decision

1. **Post-deploy `announce` job in `deploy-cf.yml`.** A fourth job, `announce`,
   runs after `build` and `deploy` only on `repository_dispatch` runs whose
   `client_payload` has `kind == 'cli'` and `announce == true` when Cloudflare
   is configured and discovery files were actually fetched
   (`needs.build.outputs.discovery_fetched == 'true'`). Every production deploy
   runs `scripts/fetch-discovery.sh` (using `github.token` when
   `RELATE_UPSTREAM_TOKEN` is unset) so neither release dispatches nor
   subsequent `main` pushes can roll back to checked-in seed files. `build`
   passes the fetched `releases.json` `.latest.tag` to `announce`, which skips
   with a notice if a newer release superseded the dispatched tag before the
   fetch ran. Manual backfills and extension pokes omit `announce: true` and
   never trigger Slack posts.
2. **Strict secret and runner isolation (ADR-0059).** `announce` has empty
   `GITHUB_TOKEN` permissions, no checkout and no dependency code. It authenticates
   only with a dedicated secret, `RELATE_ANNOUNCE_TOKEN` — a fine-grained PAT
   scoped to `relatedb/relate` with `Actions: Read and write` only (no `contents`
   write). `RELATE_UPSTREAM_TOKEN` remains read-only and `CLOUDFLARE_API_TOKEN`
   stays confined to `deploy`. While the secret is unset, the step emits a
   notice and exits cleanly instead of failing the deploy.
3. **Fail-closed version parsing and dispatch.** The job reads the release tag
   from `client_payload.tag` via an environment variable, strips a leading `v`,
   validates the bare semver against `^[0-9]+\.[0-9]+\.[0-9]+([.-][0-9A-Za-z.-]+)?$`,
   and dispatches `relatedb/relate`'s `slack-announce.yml` on `main` with that
   `version` input. Any malformed tag or non-204 GitHub API response fails the job.
4. **Multi-pending FIFO queuing instead of cancellation (`queue: max`).**
   `deploy-cf.yml` replaces `cancel-in-progress` with `queue: max` (up to 100
   pending runs per `cf-pages-<ref>` group; GitHub Actions forbids combining
   `queue: max` with `cancel-in-progress: true`). Pushes to `main`, manual
   redeploys and `relate-release` dispatches queue in order so concurrent pushes
   cannot cancel or evict a release dispatch and drop its announcement.

## Alternatives considered

- **Trigger from `engine-release.yml` or `release-post.yml`.** Rejected:
  `engine-release.yml` opens a human-reviewed docs pull request and does not
  gate the discovery files, and `release-post.yml` is optional and agent-driven
  (ADR-0075). Waiting on either delays the Slack announcement and couples it to
  unrelated workflows.
- **Reuse `RELATE_UPSTREAM_TOKEN` with `Actions: Read and write` added.**
  Rejected: `RELATE_UPSTREAM_TOKEN` is passed to `build` and other read-only
  workflows; expanding its scope widens what can trigger upstream workflows and
  breaks least privilege (ADR-0059).
- **Use `repository_dispatch` back to `relatedb/relate`.** Rejected:
  `repository_dispatch` requires `Contents: Read and write` on the target
  repository, whereas `workflow_dispatch` needs only `Actions: Read and write`
  and also doubles as an operator's manual retry entry point.
- **Poll `relatedb.ai/releases.json` inside `deploy-cf.yml` before dispatching.**
  Rejected: `wrangler pages deploy` returns only once Cloudflare Pages activates
  the deployment, `releases.json` is served with `max-age=0, must-revalidate`,
  and upstream's `slack-announce.yml` already polls `releases.json` briefly
  before `self-update-smoke` to absorb edge PoP propagation lag.

## Consequences

- Slack release announcements and upstream's `self-update-smoke` run only after
  Cloudflare Pages has deployed the updated discovery files.
- A push to `main` during or ahead of a release deploy waits in the
  `queue: max` FIFO queue rather than cancelling or evicting the release
  dispatch and losing the announcement; rapid pushes to the same pull request
  likewise queue behind its in-progress preview deploy rather than cancelling
  it.
- Operators provision one new repository secret (`RELATE_ANNOUNCE_TOKEN`) in
  `relatedb/relate-web`; until it is set, release deploys stay green and log a
  notice.
- A failed dispatch marks `announce` red without rolling back the already-live
  Cloudflare Pages deployment; an operator can re-run the failed job or invoke
  `slack-announce.yml` by hand in `relatedb/relate`.
