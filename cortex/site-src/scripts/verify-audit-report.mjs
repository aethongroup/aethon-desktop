#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { webcrypto } from 'node:crypto';
const file=process.argv[2];
if(!file){console.error('Usage: node scripts/verify-audit-report.mjs <signed-report.json>');process.exit(2);}
try{
 const envelope=JSON.parse(await readFile(file,'utf8'));
 if(envelope?.signatureAlgorithm!=='ECDSA-P256-SHA256'||!envelope.report||!envelope.signature||!envelope.publicKey)throw new Error('unsupported_or_incomplete_report');
 const publicKey=await webcrypto.subtle.importKey('jwk',envelope.publicKey,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
 const signature=Uint8Array.from(Buffer.from(envelope.signature.replace(/-/g,'+').replace(/_/g,'/'),'base64'));
 const payload=new TextEncoder().encode(JSON.stringify(envelope.report));
 const valid=await webcrypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},publicKey,signature,payload);
 const keyMaterial=JSON.stringify({kty:'EC',crv:'P-256',x:envelope.publicKey.x,y:envelope.publicKey.y});
 const keyId=Buffer.from(await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode(keyMaterial))).toString('base64url');
 const pinned=process.env.CORTEX_TRUSTED_AUDIT_KEY_ID||'';
 console.log(JSON.stringify({signatureValid:valid,keyId,keyPinned:!!pinned&&pinned===keyId,trustedKeyIdConfigured:!!pinned,reportVersion:envelope.report.version,eventCount:envelope.report.eventCount,integrity:envelope.report.integrity},null,2));
 if(!valid)process.exit(1);
 if(pinned&&pinned!==keyId){console.error('The report signing key does not match CORTEX_TRUSTED_AUDIT_KEY_ID.');process.exit(1);}
 if(!pinned)console.warn('Signature is mathematically valid, but signer identity is NOT established. Pin the key ID through a trusted channel.');
}catch(error){console.error(`Audit report verification failed: ${error.message}`);process.exit(1);}
