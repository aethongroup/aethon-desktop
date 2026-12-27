#!/usr/bin/env node
// A step begins this lease when it reaches the actual public build. A tracked worker
// process renews it while the Actions job lives. Never clear RUNNER_TRACKING_ID: GitHub
// must kill this process when the job ends, even if the final step cannot run.
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
const AUDIENCE = 'datum-build-status-v1';
const WRITE_URL = 'https://aethon-dl.aethongroup.workers.dev/build-status/write';
const mode = process.argv[2];
const recordKey = process.argv[3];
const folder = join(process.env.RUNNER_TEMP || '.', 'datum-build-status');
const canReport = process.env.GITHUB_REPOSITORY === 'aethongroup/aethon-desktop' &&
  process.env.GITHUB_REF === 'refs/heads/main' && Boolean(process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN) &&
  Boolean(process.env.ACTIONS_ID_TOKEN_REQUEST_URL) && Boolean(process.env.RUNNER_TRACKING_ID) &&
  /^[a-z0-9-]{1,40}$/.test(recordKey || '');
const file = join(folder,(canReport ? recordKey : 'unused') + '.json');
async function update(op, record) {
  const url = new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
  url.searchParams.set('audience',AUDIENCE);
  const answer = await fetch(url, {headers:{authorization:`Bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}`},
    signal:AbortSignal.timeout(3500),redirect:'error'});
  if (!answer.ok) return false;
  const {value} = await answer.json();
  if (typeof value !== 'string' || !value) return false;
  const response = await fetch(WRITE_URL, {method:'POST',
    headers:{authorization:`Bearer ${value}`,'content-type':'application/json'},
    body:JSON.stringify({product:record.product,version:record.version,platforms:record.platforms,session:record.session,op}),
    signal:AbortSignal.timeout(5000),redirect:'error'});
  return response.status === 204;
}
async function readRecord() { try { return JSON.parse(await readFile(file,'utf8')); } catch { return null; } }
async function saveRecord(record) {
  const temp = file+'.'+process.pid+'.new';
  await writeFile(temp,JSON.stringify(record),{mode:0o600});
  await rename(temp,file);
}
async function main() {
  if (!canReport) {
    if (mode === 'begin') console.log('::notice::Build status not reported (this is not an eligible main release runner).');
    return;
  }
  if (mode === 'begin') {
    const version = process.env.DATUM_BUILD_VERSION;
    const product = process.env.DATUM_BUILD_PRODUCT;
    const platforms = (process.env.DATUM_BUILD_PLATFORMS || '').split(',').filter(Boolean);
    if (!/^[0-9][a-zA-Z0-9.+-]{0,47}$/.test(version || '') || !/^[a-z0-9-]{1,40}$/.test(product || '') || !platforms.length) {
      console.log('::warning::Build status was not reported: this cut did not name its version, product or platform.');
      return;
    }
    await mkdir(folder,{mode:0o700,recursive:true});
    const record = {product,version,platforms,session:randomUUID(),finished:false};
    await saveRecord(record);
    // Launch only after the store records the real start, so no heartbeat can create a claim.
    if (!await update('begin',record)) throw new Error('begin refused');
    const child = spawn(process.execPath,[fileURLToPath(import.meta.url),'heartbeat',recordKey],{
      detached:true,stdio:'ignore',windowsHide:true,
    });
    child.unref();
    console.log('Build status lease recorded.');
  } else if (mode === 'heartbeat') {
    const start = Date.now();
    while (Date.now() - start < 3*60*60_000) {
      /* HALF THE LEASE, NOT A THIRD OF IT. The lease is 125 seconds (LEASE_MS in worker.js) and this
         heartbeat was every 40 seconds, so one lease cost three Durable Object writes for every window
         that can only expire once - and on 2026-12-27 the account's DO allowance ran out at 16:36Z. Twice
         per window still leaves a full 65 seconds of margin for a slow run, and a lease that misses its
         heartbeat expires on its own rather than showing a dead cut as building. */
      await delay(60_000);
      const record = await readRecord();
      if (!record || record.finished) return;
      try { await update('heartbeat',record); } catch { /* expires on its own */ }
    }
  } else if (mode === 'finish' || mode === 'end-phase') {
    const record = await readRecord();
    if (!record || record.finished) return;
    await saveRecord({...record,finished:true}); // stop the local heartbeat first
    if (mode === 'finish' && !await update('finish',record)) throw new Error('finish refused');
  }
}
try { await main(); } catch {
  // Never print request URLs, issuer payloads or tokens. An optional display must not stop a release.
  if (mode !== 'heartbeat') console.log('::warning::Build status store or identity issuer did not confirm the write; any old notice will expire. The release is unaffected.');
}
