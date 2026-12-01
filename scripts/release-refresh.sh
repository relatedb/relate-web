#!/usr/bin/env bash
# shellcheck disable=SC2329 # the step functions are called through `step NAME FUNCTION`
# Refreshes the site from a relate release: the deterministic release signal
# of DOCS-PLAN.md §6. Run by .github/workflows/engine-release.yml, which opens
# a pull request with the result; it never commits, and it runs the same way
# on a laptop (with `gh` signed in).
#
#   bash scripts/release-refresh.sh --version 0.17.0
#   bash scripts/release-refresh.sh --version 0.17.0 --report /tmp/report.md
#
# In order, each step recorded in the report:
#   1. reads the release (gh release view): it must be published and stable
#   2. the synced files, byte for byte, never edited here (CLAUDE.md):
#        public/install.sh      by scripts/fetch-discovery.sh (the deploys run it
#        public/releases.json   too, so these reach the live site with no
#        public/extensions.json review): upstream's release assets (ADR-0546),
#        public/extensions.json.sig   the newest stable core and extension releases
#        public/install.ps1     the same core release's Windows installer, when it
#                               attaches one (ADR-0066)
#      releases.json must list the release as latest; extensions.json must
#      verify against the release signing key pinned in install.sh
#      (SSHSIG namespace relate-release)
#   3. installs the release's binary for this machine with that install.sh
#      (which verifies SHA256SUMS.sig and the checksum) into a temporary HOME,
#      and checks `relate --version` names the release
#   4. public/wasm/ from the release's @relate/relate-wasm package
#      (asset relate-relate-wasm-<version>.tgz, else npm), the files CLAUDE.md lists
#   5. src/content/docs/_data/engine.json: version, verified, date (the
#      release's publication date, UTC) and commit (the tag's), merged into
#      the file by scripts/engine-bump.ts so its recorded runs survive;
#      source_build is dropped
#      the Node client the projects store uses (@relate/relate) is pinned to the
#      same version (npm install --save-exact), when package.json has it
#   6. the skill bundle: with an upstream checkout at the tag (--upstream),
#      `npm run skill:sync -- --upstream <dir>` publishes it to public/skills/
#      and records the commit; without one, the verified binary's embedded
#      bundle (`relate skill install --agent claude-code` into a temporary
#      HOME) is compared with public/skills/relate/ and a difference fails
#      the step
#   7. `npm run docs:samples -- --record --require` when RELATE_PY or
#      RELATE_NODE is set (scripts/samples/setup.sh); otherwise skipped, or
#      failed when RELATE_CLIENTS_BUILD (the workflow's client-build outcome)
#      says the build failed
#   5b. the projects store (src/data/projects.relate) is opened once with the new binary, so
#       a changed store layout is adopted and committed with the refresh
#   6b. the task skills' version strings move from the previous release's to this one's
#   8. `npm run docs:rerecord` against the binary (RELATE_BIN): the CLI recordings and
#      drifted page fences, the terminal and MCP fixtures and facts, the cookbook and
#      docs records, the example twin, the embeddings (Linux only; elsewhere run the
#      Docs embeddings workflow) and the recipe and docs that read them, then docs:test
#      and docs:check (with DOCS_CHANGELOG_PENDING=<version>: the release's changelog
#      entry is a `todo` row for the reviewer, not a failure), with the task skills'
#      review (--skills); what docs:check still finds is listed in the report by rule
# Every step after 3 runs even when an earlier one failed, so the pull request
# shows everything at once; the exit status is 1 when any step failed, and
# the report says which. A `todo` row (the changelog entry) is work for the
# reviewer, not a failure.
#
# Options:
#   --version X.Y.Z    the release (required; a leading v is accepted)
#   --tag TAG          its tag (default vX.Y.Z)
#   --repo OWNER/NAME  the upstream repository (default $RELATE_UPSTREAM_REPO, else relatedb/relate)
#   --report FILE      write the pull request body (markdown) here
#   --work DIR         scratch directory (default: a new temporary directory)
#   --upstream DIR     an upstream checkout at the tag, for skill:sync
#                      (default $RELATE_UPSTREAM; optional)
#
# Needs gh (GH_TOKEN, or `gh auth login`; the upstream repository is public),
# node and npm (after `npm ci`), curl, tar, ssh-keygen.
# When GITHUB_OUTPUT is set, writes ok=true|false, version and tag to it.
set -euo pipefail
export LC_ALL=C DO_NOT_TRACK=1

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd "$here/.." && pwd)"
cd "$repo_root"

version=""
tag=""
upstream_repo="${RELATE_UPSTREAM_REPO:-relatedb/relate}"
report=""
work=""
upstream_dir="${RELATE_UPSTREAM:-}"

die() { echo "release-refresh: $*" >&2; exit 1; }
say() { echo "release-refresh: $*" >&2; }

while [ $# -gt 0 ]; do
  case "$1" in
    --version) version="${2:?--version needs X.Y.Z}"; shift 2 ;;
    --tag) tag="${2:?--tag needs a tag}"; shift 2 ;;
    --repo) upstream_repo="${2:?--repo needs OWNER/NAME}"; shift 2 ;;
    --report) report="${2:?--report needs a file}"; shift 2 ;;
    --work) work="${2:?--work needs a directory}"; shift 2 ;;
    --upstream) upstream_dir="${2:?--upstream needs a directory}"; shift 2 ;;
    -h | --help) awk 'NR > 1 && /^#/ { if ($0 ~ /shellcheck/) next; sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"; exit 0 ;;
    *) die "unknown option $1 (see --help)" ;;
  esac
done

version="${version#v}"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "--version takes X.Y.Z (a stable release), not '${version}'"
tag="${tag:-v$version}"
if [ -n "$upstream_dir" ]; then
  [ -e "$upstream_dir/.git" ] || die "--upstream $upstream_dir is not a git checkout"
  upstream_dir="$(cd "$upstream_dir" && pwd)"
fi
for tool in gh node npm curl tar ssh-keygen; do
  command -v "$tool" >/dev/null 2>&1 || die "$tool is required"
done
export GITHUB_TOKEN="${GITHUB_TOKEN:-${GH_TOKEN:-}}"
if [ -z "$work" ]; then
  work="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/release-refresh.XXXXXX")"
fi
mkdir -p "$work"

# ---------------------------------------------------------------------------
# Step bookkeeping: one row per step for the report.

rows=()
failed=0
record() { # status step detail
  rows+=("$1|$2|$3")
  if [ "$1" = failed ]; then failed=1; fi
  say "$1: $2${3:+ ($3)}"
}
# step NAME FUNCTION: runs FUNCTION; its last line of output on fd 3 is the detail.
step() {
  local name="$1" fn="$2" detail_file="$work/.detail"
  : >"$detail_file"
  if "$fn" 3>"$detail_file"; then
    record ok "$name" "$(tail -n 1 "$detail_file")"
  else
    record failed "$name" "$(tail -n 1 "$detail_file")"
  fi
}
note() { echo "$*" >&3; }
has_script() { node -e 'process.exit(require("./package.json").scripts?.[process.argv[1]] ? 0 : 1)' "$1"; }
# The line of a log that says why it failed: the last one naming an error, else the last line.
why() { { grep -E '(^|[^A-Za-z])([Ee]rror|ERR!|FAIL)' "$1" || tail -n 1 "$1"; } | tail -n 1 | cut -c1-300; }

# ---------------------------------------------------------------------------
# 1. The release

say "reading $upstream_repo $tag"
gh release view "$tag" -R "$upstream_repo" --json tagName,publishedAt,isDraft,isPrerelease,url,assets >"$work/release.json" ||
  die "gh release view $tag -R $upstream_repo failed (is GH_TOKEN set?)"
read -r rel_draft rel_pre rel_date rel_url < <(node -e '
  const r = require(process.argv[1]);
  console.log([r.isDraft, r.isPrerelease, (r.publishedAt || "").slice(0, 10) || "-", r.url].join(" "));
' "$work/release.json")
[ "$rel_draft" = false ] || die "$tag is a draft release"
[ "$rel_pre" = false ] || die "$tag is a prerelease; the docs track stable releases"
[ "$rel_date" != - ] || die "$tag has no publication date"
asset_names() { node -e 'for (const a of require(process.argv[1]).assets) console.log(a.name)' "$work/release.json"; }
record ok "Release $tag" "published $rel_date"

# ---------------------------------------------------------------------------
# 2. The synced files

raw() { # PATH REF OUT
  gh api -H 'Accept: application/vnd.github.raw+json' "repos/$upstream_repo/contents/$1?ref=$2" >"$3"
}
signing_key() { sed -n "s/^SIGNING_KEY='\(.*\)'$/\1/p" "$1"; }

# The same script the deploys run (scripts/fetch-discovery.sh): the newest
# stable core release's assets and the newest extension release's signed pair,
# verified. The deploys publish them with no review; they are copied here only
# so the steps below (the binary install, the CLI recordings) read the same files.
sync_discovery() {
  GH_TOKEN="${GH_TOKEN:-}" RELATE_UPSTREAM_REPO="$upstream_repo" bash scripts/fetch-discovery.sh >"$work/fetch-discovery.log" 2>&1 ||
    { tail -n 5 "$work/fetch-discovery.log" >&2; note "$(tail -n 1 "$work/fetch-discovery.log")"; return 1; }
  local latest
  latest="$(node -e 'console.log(JSON.parse(require("fs").readFileSync("public/releases.json", "utf8")).latest?.tag ?? "")')"
  [ "$latest" = "$tag" ] || { note "releases.json lists $latest as latest, not $tag (is $tag the newest core release?)"; return 1; }
  note "$(grep -c . "$work/fetch-discovery.log") lines; releases.json lists $tag as latest"
}
step "install.sh, releases.json, extensions.json (+ .sig)" sync_discovery

# ---------------------------------------------------------------------------
# 3. The binary, through install.sh

bin=""
install_binary() {
  # install.sh reads relatedb.ai/releases.json, which the deploy for this same release poke
  # publishes at the same time: wait (up to ~10 minutes) for it to name the release.
  local home="$work/home" got="" attempt
  mkdir -p "$home"
  for attempt in $(seq 1 20); do
    if HOME="$home" sh public/install.sh >"$work/install.log" 2>&1; then
      got="$("$home/.local/bin/relate" --version | head -n 1)"
      case "$got" in *"v$version") break ;; esac
    else
      got=""
    fi
    [ "$attempt" -lt 20 ] && { say "relatedb.ai does not offer v$version yet (attempt $attempt of 20); waiting"; sleep 30; }
  done
  if [ -z "$got" ]; then
    tail -n 5 "$work/install.log" >&2
    note "$(tail -n 1 "$work/install.log")"
    return 1
  fi
  case "$got" in
    *"v$version") ;;
    *) note "install.sh installed '$got', not v$version after waiting (it installs the latest release the live releases.json names; is $tag the latest?)"; return 1 ;;
  esac
  bin="$home/.local/bin/relate"
  note "$got, signature and checksum verified by install.sh"
}
step "relate binary (install.sh)" install_binary

# ---------------------------------------------------------------------------
# 4. public/wasm

WASM_FILES=(relate.js relate.d.ts relate_bg.wasm relate_bg.wasm.d.ts opfs.js trap.js)
refresh_wasm() {
  local asset="relate-relate-wasm-$version.tgz" dl="$work/wasm-download" pkg="$work/wasm-package" source
  rm -rf "$dl" "$pkg"
  mkdir -p "$dl" "$pkg"
  if asset_names | grep -qx "$asset"; then
    gh release download "$tag" -R "$upstream_repo" --pattern "$asset" --dir "$dl" || { note "could not download $asset"; return 1; }
    source="release asset $asset"
  elif (cd "$dl" && npm pack "@relate/relate-wasm@$version" --silent >/dev/null 2>&1); then
    source="npm @relate/relate-wasm@$version"
  else
    note "$tag has no $asset asset and npm has no @relate/relate-wasm@$version"
    return 1
  fi
  tar -xzf "$dl"/*.tgz -C "$pkg" --no-same-owner || { note "could not unpack the package"; return 1; }
  local got
  got="$(node -e 'console.log(require(process.argv[1]).version)' "$pkg/package/package.json")"
  [ "$got" = "$version" ] || { note "the package is version $got, not $version"; return 1; }
  local f
  for f in "${WASM_FILES[@]}"; do
    [ -f "$pkg/package/$f" ] || { note "the package has no $f"; return 1; }
  done
  [ -d "$pkg/package/snippets" ] || { note "the package has no snippets/"; return 1; }
  for f in "${WASM_FILES[@]}"; do cp "$pkg/package/$f" "public/wasm/$f" || return 1; done
  rm -rf public/wasm/snippets
  cp -R "$pkg/package/snippets" public/wasm/snippets || return 1
  note "$source"
}
step "public/wasm/" refresh_wasm

# ---------------------------------------------------------------------------
# 5. engine.json (before the skill, which skill:sync stamps with its version)

# The version the docs named before this refresh: the task skills name it, and step 6b moves them.
prev_version="$(node -p 'require("./src/content/docs/_data/engine.json").version' 2>/dev/null || true)"

write_engine() {
  # Merged, never replaced: the recorded runs in engine.json are read by the
  # build and re-recorded by step 7 (src/lib/docs/release.ts).
  local commit
  commit="$(gh api "repos/$upstream_repo/commits/$tag" --jq '.sha[0:7]' 2>/dev/null || true)"
  node scripts/engine-bump.ts --version "$version" --date "$rel_date" ${commit:+--commit "$commit"} >"$work/engine-bump.log" 2>&1 ||
    { cat "$work/engine-bump.log" >&2; note "failed: $(why "$work/engine-bump.log")"; return 1; }
  if [ -n "$commit" ]; then
    note "version and verified $version, date $rel_date, commit $commit"
  else
    note "version and verified $version, date $rel_date; no commit (could not read the commit of $tag)"
  fi
}
step "_data/engine.json" write_engine

# The projects store (ADR-0076) is read and written with the Node client, pinned to the engine release.
pin_client() {
  if ! node -e 'process.exit(require("./package.json").dependencies?.["@relate/relate"] ? 0 : 1)'; then
    note "package.json has no @relate/relate dependency: nothing to pin"
    return 0
  fi
  npm install --save-exact --ignore-scripts --no-audit --no-fund "@relate/relate@$version" >"$work/pin-client.log" 2>&1 ||
    { tail -n 20 "$work/pin-client.log" >&2; note "failed: $(why "$work/pin-client.log")"; return 1; }
  note "@relate/relate pinned to $version"
}
step "@relate/relate pin" pin_client

# The projects store (ADR-0076) is committed: a release that changes how a store directory is laid out (1.5.0 renamed
# its lock markers) must be adopted by one writable open with the new binary, and the result committed. The Node client
# does not adopt a store reliably (relatedb/relate#1083), so the build would fail on the old layout.
adopt_projects_store() {
  local store=src/data/projects.relate
  [ -d "$store" ] || { note "no $store: nothing to adopt"; return 0; }
  [ -n "$bin" ] || { note "no verified binary (step 3 failed)"; return 1; }
  RELATE_SNAPSHOT_FORMAT=json "$bin" --database "$store" "RETURN 1" >"$work/projects-store.log" 2>&1 ||
    { tail -n 20 "$work/projects-store.log" >&2; note "failed: $(why "$work/projects-store.log")"; return 1; }
  note "opened once for writing with $("$bin" --version | head -n 1); $( (git status --porcelain -- "$store" 2>/dev/null || true) | wc -l | tr -d ' ') file(s) changed"
}
step "projects store" adopt_projects_store

# ---------------------------------------------------------------------------
# 6. The skill bundle

sync_skill() {
  if [ -n "$upstream_dir" ]; then
    has_script skill:sync || { note "package.json has no skill:sync script"; return 1; }
    local head
    head="$(git -C "$upstream_dir" describe --tags --exact-match 2>/dev/null || git -C "$upstream_dir" rev-parse --short HEAD)"
    npm run --silent skill:sync -- --upstream "$upstream_dir" >"$work/skill-sync.log" 2>&1 ||
      { tail -n 20 "$work/skill-sync.log" >&2; note "skill:sync failed: $(why "$work/skill-sync.log")"; return 1; }
    note "skill:sync from the upstream checkout at $head; $( (git diff --shortstat -- public/skills 2>/dev/null || true) | sed 's/^ //')"
    return 0
  fi
  # No checkout: the verified binary embeds the same bundle, stamped with the
  # release's version. It shows whether the published copy is current, but
  # skill:sync records an upstream commit, so it is not published from here.
  [ -n "$bin" ] || { note "no upstream checkout (--upstream) and no verified binary: the skill bundle was not checked"; return 1; }
  local home="$work/skill-home" bundle="$work/skill-home/.claude/skills/relate"
  rm -rf "$home"
  mkdir -p "$home"
  HOME="$home" "$bin" skill install --agent claude-code >/dev/null || { note "relate skill install failed"; return 1; }
  rm -f "$bundle/.relate-installed"
  grep -qx "version: $version" "$bundle/SKILL.md" || { note "the binary's SKILL.md does not say version: $version"; return 1; }
  if diff -r "$bundle" public/skills/relate >"$work/skill.diff" 2>&1; then
    note "no upstream checkout; the release binary's bundle equals public/skills/relate/"
  else
    note "no upstream checkout, and the release binary's bundle differs from public/skills/relate/ ($(grep -c '^diff\|^Only in' "$work/skill.diff") file(s)): run skill:sync -- --upstream <checkout at $tag>"
    return 1
  fi
}
step "skill bundle" sync_skill

# The five task skills (authored here, not synced) name the engine version in their front matter and prose, and
# docs:check requires it to be _data/engine.json's. Move it; skills:record (docs:rerecord --skills) then re-stamps
# the review, and what remains for the reviewer is reading the diff.
bump_task_skills() {
  if [ -z "$prev_version" ] || [ "$prev_version" = "$version" ]; then
    note "the task skills already name $version"
    return 0
  fi
  local d f n=0 esc="${prev_version//./\\.}"
  for d in public/skills/relate-*/; do
    [ -d "$d" ] || continue
    while IFS= read -r f; do
      sed "s/$esc/$version/g" "$f" >"$f.tmp" && mv "$f.tmp" "$f"
      n=$((n + 1))
    done < <(grep -rlF "$prev_version" "$d" 2>/dev/null || true)
  done
  note "$prev_version moved to $version in $n file(s); review them with the rest of the skill diff"
}
step "task skills" bump_task_skills

# ---------------------------------------------------------------------------
# 7–9. Recordings and checks

npm_step() { # LOG ARGS...
  local log="$work/$1.log"
  shift
  npm run --silent "$@" >"$log" 2>&1 || { tail -n 30 "$log" >&2; note "failed: $(why "$log")"; return 1; }
  note "$(tail -n 1 "$log")"
}

# The language samples record first: the docs' recordings digest their results.
samples() {
  if [ -z "${RELATE_PY:-}" ] && [ -z "${RELATE_NODE:-}" ]; then
    case "${RELATE_CLIENTS_BUILD:-}" in
      "" | success | skipped)
        note "skipped: no client built (RELATE_PY, RELATE_NODE; scripts/samples/setup.sh needs the upstream checkout)"
        return 0 ;;
      *)
        note "not run: building the clients failed (the workflow's 'Build the clients' step: ${RELATE_CLIENTS_BUILD}); see its log"
        return 1 ;;
    esac
  fi
  local args=(--record)
  if [ -n "${RELATE_PY:-}" ] && [ -n "${RELATE_NODE:-}" ]; then args+=(--require); fi
  npm_step docs-samples docs:samples -- "${args[@]}"
}
if has_script docs:samples; then
  step "docs:samples --record" samples
else
  record skipped "docs:samples --record" "package.json has no docs:samples script"
fi

# Every recording the docs take from the binary, in dependency order (scripts/docs-rerecord.ts):
# the CLI recordings and the page fences that drifted, the terminal and MCP fixtures, the terminal
# facts, the cookbook and docs records, the example twin, then (on Linux, where the embeddings
# model runs) the embeddings with the recipe and docs that read them, and last docs:test and
# docs:check. The refresh never writes release notes, so the changelog entry for the release is
# the one docs:check failure it expects: DOCS_CHANGELOG_PENDING turns exactly that error into a
# warning (src/lib/docs/generated/changelog.ts) and the entry is a `todo` row below, not a
# failure. CI never sets it, so the pull request cannot merge until the entry is written.
export DOCS_CHANGELOG_PENDING="$version"
rerecord() {
  has_script docs:rerecord || { note "package.json has no docs:rerecord script"; return 1; }
  [ -n "$bin" ] || { note "no verified binary (step 3 failed)"; return 1; }
  # --skills builds the site and records the task skills' review (needs the build, which the job has).
  local args=(--skills) tail_note=""
  if [ "$(uname -s)" = Linux ]; then
    # The embeddings need onnxruntime-node, which ships no macOS Intel build; elsewhere run the Docs embeddings workflow.
    npm ci --prefix scripts/embeddings >"$work/embeddings-install.log" 2>&1 ||
      { tail -n 20 "$work/embeddings-install.log" >&2; note "failed: $(why "$work/embeddings-install.log")"; return 1; }
    args+=(--embeddings)
  else
    tail_note="; embeddings not recorded (not Linux): run the Docs embeddings workflow"
  fi
  RELATE_BIN="$bin" npm run --silent docs:rerecord -- ${args[@]+"${args[@]}"} >"$work/rerecord.log" 2>&1 ||
    { tail -n 40 "$work/rerecord.log" >&2; note "failed: $(grep -E '^  failed' "$work/rerecord.log" | head -n 3 | tr -s ' ' | paste -sd ';' - | cut -c1-300)"; return 1; }
  note "recorded against $("$bin" --version | head -n 1)$tail_note"
}
step "docs:rerecord" rerecord

# What docs:check still finds after the recordings. A new command or flag, a reworded message, a new engine field
# or a breaking client change are not something a recorder can do: they land here, by rule, for the reviewer.
findings() {
  npm run --silent docs:check >"$work/docs-check.log" 2>&1 || true
  grep -E '^ +[-0-9]+ +error ' "$work/docs-check.log" | sed 's/^ *//' >"$work/findings.txt" || true
  nfind="$(wc -l <"$work/findings.txt" | tr -d ' ')"
}
if has_script docs:check; then findings; else nfind=0; fi
if [ "$nfind" -gt 0 ]; then
  record todo "docs:check findings" "$nfind error(s) left for the reviewer, listed below by rule"
fi

if node -e '
  const c = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
  process.exit((c.releases ?? []).some((r) => r.version === process.argv[2]) ? 0 : 1);
' src/content/docs/_data/changelog.json "$version" 2>/dev/null; then
  record ok "changelog entry" "src/content/docs/_data/changelog.json has $version"
else
  record todo "changelog entry" "write the $version entry in src/content/docs/_data/changelog.json from the release notes; docs:check warns until then, and the required check fails"
fi

# ---------------------------------------------------------------------------
# The report (the pull request body)

changed="$( (git status --porcelain -- public src/content scripts 2>/dev/null || true) | wc -l | tr -d ' ')"
skill_stat="$( (git diff --shortstat -- public/skills 2>/dev/null || true) | sed 's/^ //')"
wasm_stat="$( (git diff --stat -- public/wasm 2>/dev/null || true) | tail -n 1 | sed 's/^ //')"
{
  echo "Refreshes the site from relate [$tag]($rel_url), published $rel_date, by \`scripts/release-refresh.sh\` (DOCS-PLAN.md §6). Generated; nothing here was edited by hand."
  echo
  if [ "$failed" = 1 ]; then
    echo "**At least one step failed**, so this pull request is a draft. The failed steps below say why; the logs are in the workflow run."
    echo
  fi
  echo "| Step | Result | Detail |"
  echo "| --- | --- | --- |"
  for row in "${rows[@]}"; do
    IFS='|' read -r st name detail <<<"$row"
    echo "| $name | $st | ${detail//|/\\|} |"
  done
  echo
  echo "$changed changed or new file(s) under public/, src/content/ and scripts/."
  echo
  if [ "${nfind:-0}" -gt 0 ]; then
    echo "<details><summary>docs:check findings (${nfind})</summary>"
    echo
    echo "By rule:"
    echo
    # shellcheck disable=SC2016 # the backticks are markdown
    awk '{print $3}' "$work/findings.txt" | sort | uniq -c | sort -rn | sed 's/^ *\([0-9]*\) \(.*\)$/- `\2`: \1/'
    echo
    echo "How to read them:"
    echo
    echo "- \`cli-agent-context\`, \`cli-message\`, \`graph-cli\`: a new or changed command, flag or message. Curate \`_data/cli.json\` (the data a recorder cannot write), and give a new command its reference page"
    echo "- \`task-skill-*\`, \`skill-*\`: the skill bundle or the task skills; read the diff, then \`npm run skills:record\` after a build"
    echo "- a failing \`mcp-tryout\` or plan test: code that must follow a new engine field (\`src/lib/docs/elements/_mcp-tryout-protocol.ts\`)"
    echo "- \`sample-*\`, a samples warning: an upstream BREAKING client change usually broke a sample; fix the page, then run Docs samples"
    echo
    echo '```text'
    head -n 60 "$work/findings.txt" | cut -c1-300
    echo '```'
    echo
    echo "</details>"
    echo
  fi
  echo "Docs samples (Swift and the example page's samples) and then Docs embeddings start on this branch after the pull request opens; the embeddings go last, so edit text before they finish or run them again."
  echo
  echo "## Before merging"
  echo
  echo "- [ ] Review the skill bundle diff under \`public/skills/\` line by line (ADR-0013: the published bundle is reviewed as a diff)${skill_stat:+: $skill_stat}"
  echo "- [ ] Review the CLI recordings and \`_data/cli.json\` (docs:cli-check): every changed flag, message and exit code is a change in the engine, not in the docs"
  echo "- [ ] Review the recorded results: cookbook result blocks, docs \`*.results.json\` (Cypher cells and language samples)"
  echo "- [ ] \`public/wasm/\`: ${wasm_stat:-unchanged}. The cookbook CI job runs every recipe and the playground in a browser on the new engine; read its result"
  echo "- [ ] Write the changelog entry for $tag (\`reference/changelog\`) from the release notes"
  echo "- [ ] Pages that describe changed behavior are updated in this pull request or in an issue linked from it"
} >"$work/report.md"
if [ -n "$report" ]; then cp "$work/report.md" "$report"; fi

if [ -n "${GITHUB_OUTPUT:-}" ]; then
  {
    echo "ok=$([ "$failed" = 0 ] && echo true || echo false)"
    echo "version=$version"
    echo "tag=$tag"
  } >>"$GITHUB_OUTPUT"
fi

say "report: ${report:-$work/report.md}"
exit "$failed"
