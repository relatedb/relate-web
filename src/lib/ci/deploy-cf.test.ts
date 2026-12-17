import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';

interface WorkflowStep {
  name?: string;
  uses?: string;
  env?: Record<string, string>;
  run?: string;
}

interface WorkflowJob {
  needs?: string | string[];
  if?: string;
  permissions?: Record<string, string>;
  steps?: WorkflowStep[];
}

interface Workflow {
  concurrency?: {
    group?: string;
    queue?: string;
    'cancel-in-progress'?: string | boolean;
  };
  jobs?: Record<string, WorkflowJob>;
}

const WORKFLOW_PATH = join(import.meta.dirname, '..', '..', '..', '.github', 'workflows', 'deploy-cf.yml');
const workflowText = readFileSync(WORKFLOW_PATH, 'utf8');
const workflow = parse(workflowText) as Workflow;

const buildJob = workflow.jobs?.build;
const discoveryStep = buildJob?.steps?.find((s) => s.name === 'Fetch release-discovery files');
const announceJob = workflow.jobs?.announce;
const announceStep = announceJob?.steps?.find((s) => s.name === 'Dispatch Slack release announcement');

function runAnnounceScript(opts: {
  tag: string;
  deployedTag?: string;
  token?: string;
  httpStatus?: string;
  responseBody?: string;
  curlExit?: number;
}) {
  assert.ok(announceStep?.run, 'announce step must have a run script');
  const dir = mkdtempSync(join(tmpdir(), 'deploy-cf-test-'));
  const binDir = join(dir, 'bin');
  const runnerTemp = join(dir, 'temp');
  const logFile = join(dir, 'curl-args.txt');
  const mockBodyFile = join(dir, 'mock-body.txt');
  execFileSync('mkdir', ['-p', binDir, runnerTemp]);
  writeFileSync(mockBodyFile, opts.responseBody ?? '');

  const fakeCurl = join(binDir, 'curl');
  writeFileSync(
    fakeCurl,
    `#!/usr/bin/env bash
set -euo pipefail
out=""
write_out=""
printf '%s\\0' "$@" > ${JSON.stringify(logFile)}
while [ "$#" -gt 0 ]; do
  case "$1" in
    -o) out="$2"; shift 2 ;;
    -w) write_out="$2"; shift 2 ;;
    -X|-H|-d|--connect-timeout|--max-time) shift 2 ;;
    *) shift ;;
  esac
done
if [ -n "$out" ]; then
  cp ${JSON.stringify(mockBodyFile)} "$out"
fi
if [ "${opts.curlExit ?? 0}" != "0" ]; then
  echo "curl: simulated transport failure" >&2
  exit ${opts.curlExit ?? 0}
fi
if [ "$write_out" = '%{http_code}' ]; then
  printf '%s' ${JSON.stringify(opts.httpStatus ?? '204')}
fi
`,
  );
  chmodSync(fakeCurl, 0o755);

  try {
    const stdout = execFileSync('bash', ['-euo', 'pipefail', '-c', announceStep.run], {
      env: {
        PATH: `${binDir}:${process.env.PATH ?? ''}`,
        RUNNER_TEMP: runnerTemp,
        TAG: opts.tag,
        DEPLOYED_TAG: opts.deployedTag ?? (opts.tag.startsWith('v') ? opts.tag : `v${opts.tag}`),
        RELATE_ANNOUNCE_TOKEN: opts.token ?? '',
      },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let curlArgs: string[] | null = null;
    try {
      const raw = readFileSync(logFile, 'utf8');
      curlArgs = raw.split('\0').filter((s) => s.length > 0);
    } catch {
      curlArgs = null;
    }
    return { status: 0, stdout, stderr: '', curlArgs };
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string };
    let curlArgs: string[] | null = null;
    try {
      const raw = readFileSync(logFile, 'utf8');
      curlArgs = raw.split('\0').filter((s) => s.length > 0);
    } catch {
      curlArgs = null;
    }
    return {
      status: e.status ?? 1,
      stdout: e.stdout ?? '',
      stderr: e.stderr ?? '',
      curlArgs,
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('deploy-cf.yml concurrency uses queue: max without cancel-in-progress', () => {
  assert.equal(workflow.concurrency?.group, 'cf-pages-${{ github.ref }}');
  assert.equal(workflow.concurrency?.queue, 'max');
  assert.equal(workflow.concurrency?.['cancel-in-progress'], undefined);
});

test('deploy-cf.yml fetches discovery on every production deploy and outputs latest_tag', () => {
  assert.ok(discoveryStep?.run, 'discovery step must have a run script');
  assert.equal(discoveryStep.env?.GH_TOKEN, '${{ secrets.RELATE_UPSTREAM_TOKEN || github.token }}');
  assert.doesNotMatch(discoveryStep.run, /RELATE_UPSTREAM_TOKEN is not set/);

  const dir = mkdtempSync(join(tmpdir(), 'deploy-cf-discovery-'));
  const scriptsDir = join(dir, 'scripts');
  const publicDir = join(dir, 'public');
  const outFile = join(dir, 'github-output.txt');
  const markerFile = join(dir, 'fetched.marker');
  execFileSync('mkdir', ['-p', scriptsDir, publicDir]);
  writeFileSync(outFile, '');
  writeFileSync(
    join(scriptsDir, 'fetch-discovery.sh'),
    `#!/usr/bin/env bash
printf '%s' "\${GH_TOKEN:-}" > ${JSON.stringify(markerFile)}
printf '{"latest":{"tag":"v1.6.1"}}\\n' > public/releases.json
`,
  );
  try {
    execFileSync('bash', ['-euo', 'pipefail', '-c', discoveryStep.run], {
      cwd: dir,
      env: {
        PATH: process.env.PATH ?? '',
        GITHUB_OUTPUT: outFile,
        GH_TOKEN: 'fallback-github-token',
      },
      encoding: 'utf8',
    });
    const outputs = readFileSync(outFile, 'utf8');
    assert.equal(readFileSync(markerFile, 'utf8'), 'fallback-github-token');
    assert.match(outputs, /^fetched=true$/m);
    assert.match(outputs, /^latest_tag=v1\.6\.1$/m);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('deploy-cf.yml announce job enforces gating and ADR-0059 secret isolation', () => {
  assert.ok(announceJob, 'announce job must exist');
  assert.deepEqual(announceJob.needs, ['build', 'deploy']);
  assert.deepEqual(announceJob.permissions, {});

  const gate = announceJob.if ?? '';
  assert.match(gate, /github\.event_name == 'repository_dispatch'/);
  assert.match(gate, /github\.event\.client_payload\.kind == 'cli'/);
  assert.match(gate, /github\.event\.client_payload\.announce == true/);
  assert.match(gate, /needs\.build\.outputs\.configured == 'true'/);
  assert.match(gate, /needs\.build\.outputs\.discovery_fetched == 'true'/);

  const steps = announceJob.steps ?? [];
  assert.equal(steps.length, 1);
  assert.equal(steps.some((s) => s.uses?.startsWith('actions/checkout')), false);

  const announceJson = JSON.stringify(announceJob);
  assert.doesNotMatch(announceJson, /CLOUDFLARE_API_TOKEN|CLOUDFLARE_ACCOUNT_ID|RELATE_UPSTREAM_TOKEN|npm ci/);
  assert.equal(announceStep?.env?.TAG, '${{ github.event.client_payload.tag }}');
  assert.equal(announceStep?.env?.DEPLOYED_TAG, '${{ needs.build.outputs.discovery_latest_tag }}');
  assert.equal(announceStep?.env?.RELATE_ANNOUNCE_TOKEN, '${{ secrets.RELATE_ANNOUNCE_TOKEN }}');
  assert.doesNotMatch(announceStep?.run ?? '', /\$\{\{/);

  for (const jobName of ['build', 'deploy', 'comment'] as const) {
    assert.doesNotMatch(JSON.stringify(workflow.jobs?.[jobName]), /RELATE_ANNOUNCE_TOKEN/, jobName);
  }
});

test('announce script dispatches slack-announce.yml for valid release tags', () => {
  for (const [tag, expected] of [
    ['v1.6.0', '1.6.0'],
    ['v2.0.0-rc.1', '2.0.0-rc.1'],
    ['1.6.0', '1.6.0'],
    ['v1.6.0.1', '1.6.0.1'],
  ]) {
    const res = runAnnounceScript({ tag, token: 'test-pat-value', httpStatus: '204' });
    assert.equal(res.status, 0, `${tag}: ${res.stdout}${res.stderr}`);
    assert.ok(res.curlArgs, `${tag}: expected curl invocation`);
    assert.equal(
      res.curlArgs.at(-1),
      'https://api.github.com/repos/relatedb/relate/actions/workflows/slack-announce.yml/dispatches',
    );
    const dataIdx = res.curlArgs.indexOf('-d');
    assert.notEqual(dataIdx, -1);
    assert.deepEqual(JSON.parse(res.curlArgs[dataIdx + 1]!), {
      ref: 'main',
      inputs: { version: expected },
    });
    assert.ok(res.curlArgs.includes('Authorization: Bearer test-pat-value'));
    assert.ok(res.curlArgs.includes('Accept: application/vnd.github+json'));
    assert.ok(res.curlArgs.includes('X-GitHub-Api-Version: 2022-11-28'));
    assert.match(res.stdout, new RegExp(`Dispatched relatedb/relate slack-announce\\.yml for version ${expected.replaceAll('.', '\\.')}`));
  }
});

test('announce script skips superseded releases when deployed latest_tag differs', () => {
  for (const deployedTag of ['v1.6.1', '']) {
    const res = runAnnounceScript({ tag: 'v1.6.0', deployedTag, token: 'test-pat-value' });
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /^::notice::.*superseded release/m);
    assert.equal(res.curlArgs, null);
  }
});

test('announce script skips with notice when RELATE_ANNOUNCE_TOKEN is unset', () => {
  const res = runAnnounceScript({ tag: 'v1.6.0', token: '' });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /^::notice::.*RELATE_ANNOUNCE_TOKEN/m);
  assert.equal(res.curlArgs, null);
});

test('announce script fails closed on malformed tags regardless of token', () => {
  const badTags = ['', 'v', 'vv1.6.0', 'v1.6', 'main', 'v1.6.0; id', 'v1.6.0\nfoo', 'v1.6.0\n', '../1.6.0'];
  for (const tag of badTags) {
    for (const token of ['', 'test-pat-value']) {
      const res = runAnnounceScript({ tag, token });
      assert.notEqual(res.status, 0, `expected failure for tag=${JSON.stringify(tag)}`);
      assert.match(res.stdout, /^::error::/m);
      assert.equal(res.curlArgs, null);
    }
  }
});

test('announce script fails on non-204 API responses and transport errors', () => {
  const apiErr = runAnnounceScript({
    tag: 'v1.6.0',
    token: 'test-pat-value',
    httpStatus: '404',
    responseBody: '{"message":"Not Found"}',
  });
  assert.notEqual(apiErr.status, 0);
  assert.match(apiErr.stdout, /HTTP 404/);
  assert.match(apiErr.stderr, /Not Found/);

  const netErr = runAnnounceScript({
    tag: 'v1.6.0',
    token: 'test-pat-value',
    curlExit: 7,
  });
  assert.notEqual(netErr.status, 0);
  assert.match(netErr.stderr, /simulated transport failure/);
});
