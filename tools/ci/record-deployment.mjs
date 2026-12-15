#!/usr/bin/env node
/*
 * Record one deployment in the owner repository's record, so provenance-check can trace it later.
 *
 * A deploy workflow calls this AFTER its upload succeeded, and only then - a record line is a claim that a
 * workflow deployed this deployment id, and provenance-check verifies the run it names. Called before the
 * upload it would claim something that had not happened yet; called by hand it would claim a run that does not
 * exist, which is exactly the line the check refuses.
 *
 *   node tools/ci/record-deployment.mjs --surface orion-2t5 \
 *     --deployment-id a75b1246-b67c-475c-b6c0-640e0a64eb70 \
 *     --commit "$GITHUB_SHA" --run-id "$GITHUB_RUN_ID" --workflow orion-web-deploy.yml
 *
 * Appends one JSON line to tools/ci/surface-deployments.jsonl. Append-only on purpose: the record is a log, and
 * two deploys racing must not lose each other's line (measured 2026-12-15: a read-modify-write record lost 20
 * of 40 entries).
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };

const surface = opt('surface', '');
const deployment = opt('deployment-id', '');
const commit = opt('commit', process.env.GITHUB_SHA || '');
const runId = opt('run-id', process.env.GITHUB_RUN_ID || '');
const workflow = opt('workflow', (process.env.GITHUB_WORKFLOW_REF || '').split('/').slice(-2, -1)[0] || '');
const file = opt('file', path.join('tools', 'ci', 'surface-deployments.jsonl'));

const missing = [];
if (!surface) missing.push('--surface');
if (!deployment) missing.push('--deployment-id');
if (!commit) missing.push('--commit (or GITHUB_SHA)');
if (!runId) missing.push('--run-id (or GITHUB_RUN_ID)');
if (missing.length) {
  console.log(`COULD-NOT-RUN: nothing was written, because the line would not be verifiable without ${missing.join(', ')}`);
  process.exit(3);
}

const line = JSON.stringify({
  surface,
  deployment_id: deployment,
  commit,
  run_id: Number(runId),
  workflow,
  at: new Date().toISOString(),
});
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.appendFileSync(file, line + '\n');
console.log(`recorded ${surface} deployment ${deployment} (run ${runId}) in ${file}`);
console.log('commit this file with the deploy, so the record and the tree that was deployed travel together');
