import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import worker,{__test} from '../api-d1/cortex-worker.js';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
const api=await read('../api-d1/cortex-worker.js');
const client=await read('../src/cloud-sync.js');
const ui=await read('../src/apps/cloud-sync.js');
const migration=await read('../api-d1/migrations/0007_mfa_recovery_codes.sql');
assert.equal(typeof worker.fetch,'function');
for(let i=0;i<100;i++){const code=__test.makeRecoveryCode();assert.match(code,/^[A-F0-9]{4}(?:-[A-F0-9]{4}){3}$/);}
for(const v of ['cortex_mfa_recovery_codes','consumeRecoveryCode','mfa_recovery_code_used','mfa/recovery/regenerate','recoveryCodes'])assert.ok(api.includes(v),`worker missing ${v}`);
for(const v of ['regenerateCloudMfaRecoveryCodes','mfa/recovery/regenerate'])assert.ok(client.includes(v),`client missing ${v}`);
for(const v of ['cs-mfa-recovery','Regenerate recovery codes','one-time recovery codes','remainingRecoveryCodes'])assert.ok(ui.includes(v),`UI missing ${v}`);
assert.ok(migration.includes('PRIMARY KEY(user_id, code_hash)')&&migration.includes('CREATE INDEX'));
console.log('v5.35 MFA recovery tests: PASS');
