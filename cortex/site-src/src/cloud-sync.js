// CORTEX Cloud Sync foundation. Requires a separately deployed, trusted API service.
import { store } from './store.js';
import { connectCloudRealtime, onCloudRealtime, disconnectCloudRealtime } from './cloud-realtime.js';
const CONFIG_KEY = 'cloudSync.config';
const OUTBOX_KEY = 'cloudSync.outbox';
const MAX_OUTBOX = 200;
const MAX_HISTORY = 100;
let accessToken = null; // Deliberately memory-only; never persisted to localStorage.
let syncing = false;
const history = [];
const clean = (v, n = 160) => typeof v === 'string' ? v.trim().slice(0, n) : '';
function config() { const c = store.get(CONFIG_KEY, {}); return c && typeof c === 'object' ? c : {}; }
function outbox() { const q = store.get(OUTBOX_KEY, []); return Array.isArray(q) ? q.slice(-MAX_OUTBOX) : []; }
function record(type, detail = {}) { history.unshift({ type, at: Date.now(), ...detail }); if (history.length > MAX_HISTORY) history.length = MAX_HISTORY; }
function validBaseUrl(value) {
  try { const u = new URL(value); return (u.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(u.hostname)) && !u.username && !u.password ? u.origin : null; } catch { return null; }
}
export function configureCloudSync(baseUrl) {
  const origin = validBaseUrl(baseUrl);
  if (!origin) return { ok: false, reason: 'https-required' };
  store.set(CONFIG_KEY, { baseUrl: origin }); record('configured', { origin });
  return { ok: true, baseUrl: origin };
}
export function clearCloudConfiguration() { store.remove(CONFIG_KEY); accessToken = null; record('configuration-cleared'); return { ok: true }; }
export function setCloudAccessToken(token) {
  if (typeof token !== 'string' || token.length < 16 || token.length > 4096) return { ok: false, reason: 'invalid-token' };
  accessToken = token; record('session-established'); return { ok: true };
}
export function clearCloudSession() { accessToken = null; record('session-cleared'); return { ok: true }; }
// The settings sync asks who is signed in without owning the session: one accessor, read only.
export function getCloudAccessToken() { return accessToken; }
async function request(path, options = {}) {
  const base = config().baseUrl;
  if (!base) throw new Error('cloud-not-configured');
  if (typeof fetch !== 'function') throw new Error('fetch-unavailable');
  const headers = { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}), ...(options.headers || {}) };
  const response = await fetch(`${base}${path}`, { ...options, headers, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
  /* A 200 is not an answer until the body is the data we asked for. This endpoint has answered with the
     app's own HTML shell before; treating that as success stores a web page as state and the next write
     never reaches the server. A body that is not JSON throws the same way a dead network does, so every
     caller takes the path it already has for "no answer". */
  const text = await response.text();
  let data = null;
  try { data = JSON.parse(text || '{}'); } catch { data = null; }
  if (data === null || typeof data !== 'object') {
    const error = new Error('not-json'); error.status = response.status; error.data = null; throw error;
  }
  if (!response.ok) { const error = new Error(response.status === 401 ? 'unauthorized' : response.status === 409 ? 'conflict' : `http-${response.status}`); error.status = response.status; error.data = data; throw error; }
  return data;
}
export async function cloudSignIn(email, password, otp = '') {
  const e = clean(email, 160).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(e) || typeof password !== 'string' || password.length < 8 || password.length > 256) return { ok: false, reason: 'invalid-credentials' };
  try {
    const data = await request('/v1/auth/session', { method: 'POST', body: JSON.stringify({ email: e, password, deviceId: localDeviceId(), deviceLabel: clean(globalThis.navigator?.userAgent,64)||'CORTEX device', platform: clean(globalThis.navigator?.platform,32)||'unknown', ...(otp ? { otp: String(otp).replace(/\D/g,'').slice(0,6) } : {}) }) });
    if (!data || typeof data.accessToken !== 'string' || data.accessToken.length < 16) return { ok: false, reason: 'invalid-server-response' };
    setCloudAccessToken(data.accessToken); return { ok: true, user: data.user && typeof data.user === 'object' ? data.user : null, expiresAt: Number.isFinite(data.expiresAt) ? data.expiresAt : null, sessionId: data.sessionId || null, newDevice: data.newDevice === true };
  } catch (error) { record('sign-in-failed', { reason: error.message }); return { ok: false, reason: error.message }; }
}
export function enqueueCloudChange(change) {
  if (!change || typeof change !== 'object' || Array.isArray(change)) return { ok: false, reason: 'invalid-change' };
  const type = clean(change.type, 48), entityId = clean(change.entityId, 96), operation = clean(change.operation, 16);
  if (!/^[a-z][a-z0-9._-]*$/i.test(type) || !entityId || !['upsert', 'delete'].includes(operation)) return { ok: false, reason: 'invalid-change' };
  let payload; try { payload = JSON.stringify(change.payload ?? null); } catch { return { ok: false, reason: 'invalid-payload' }; }
  if (payload.length > 64000) return { ok: false, reason: 'payload-too-large' };
  const q = outbox(); if (q.length >= MAX_OUTBOX) return { ok: false, reason: 'outbox-full' };
  const item = { id: `chg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`, type, entityId, operation, payload: JSON.parse(payload), queuedAt: Date.now() };
  q.push(item); store.set(OUTBOX_KEY, q); record('change-queued', { id: item.id, type }); return { ok: true, id: item.id, queued: q.length };
}
export async function syncCloudChanges() {
  if (syncing) return { ok: false, reason: 'already-syncing' };
  if (!accessToken) return { ok: false, reason: 'not-authenticated' };
  const q = outbox(); if (!q.length) return { ok: true, synced: 0, remaining: 0 };
  syncing = true;
  try {
    const data = await request('/v1/sync/changes', { method: 'POST', body: JSON.stringify({ changes: q }) });
    if (!data || !Array.isArray(data.acceptedIds)) return { ok: false, reason: 'invalid-server-response' };
    const accepted = new Set(data.acceptedIds.filter(x => typeof x === 'string'));
    const remaining = q.filter(x => !accepted.has(x.id));
    store.set(OUTBOX_KEY, remaining);
    record('sync-completed', { synced: q.length - remaining.length, remaining: remaining.length });
    return { ok: true, synced: q.length - remaining.length, remaining: remaining.length, conflicts: Array.isArray(data.conflicts) ? data.conflicts.slice(0, 50) : [] };
  } catch (error) {
    record('sync-failed', { reason: error.message });
    return { ok: false, reason: error.message, conflict: error.message === 'conflict', remaining: q.length };
  } finally { syncing = false; }
}
export function getCloudSyncDiagnostics() {
  const c = config(); return { configured: !!c.baseUrl, baseUrl: c.baseUrl || null, authenticated: !!accessToken, syncing, queuedChanges: outbox().length, maxQueuedChanges: MAX_OUTBOX, recentEvents: history.slice(0, 20), credentialPersistence: 'memory-only' };
}


// Device registry: one random ID per browser installation, scoped to the signed-in account.
const DEVICE_KEY = 'cloudSync.deviceId';
function localDeviceId() {
  let id = store.get(DEVICE_KEY, '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) { id = globalThis.crypto?.randomUUID?.() || `xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx`.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16);}); store.set(DEVICE_KEY,id); }
  return id;
}
export async function registerCloudDevice(label = 'CORTEX device', platform = globalThis.navigator?.platform || 'unknown') {
  if (!accessToken) return { ok:false, reason:'not-authenticated' };
  try { return await request('/v1/devices',{method:'POST',body:JSON.stringify({id:localDeviceId(),label:clean(label,64)||'CORTEX device',platform:clean(platform,32)||'unknown'})}); }
  catch(error){ record('device-register-failed',{reason:error.message}); return {ok:false,reason:error.message}; }
}
export async function listCloudDevices() {
  if (!accessToken) return {ok:false,reason:'not-authenticated',devices:[]};
  try { const data=await request('/v1/devices'); return {ok:true,devices:Array.isArray(data.devices)?data.devices:[]}; }
  catch(error){ return {ok:false,reason:error.message,devices:[]}; }
}
export async function heartbeatCloudDevice() {
  if (!accessToken) return {ok:false,reason:'not-authenticated'};
  try { const id=localDeviceId(); return await request(`/v1/devices/${encodeURIComponent(id)}/heartbeat`,{method:'POST',body:'{}'}); }
  catch(error){ return {ok:false,reason:error.message}; }
}
export async function revokeCloudDevice(id) {
  if (!accessToken || typeof id!=='string' || !/^[0-9a-f-]{36}$/i.test(id)) return {ok:false,reason:'invalid-request'};
  try { const result=await request(`/v1/devices/${encodeURIComponent(id)}`,{method:'DELETE'}); if(id===store.get(DEVICE_KEY,''))store.remove(DEVICE_KEY); record('device-revoked',{deviceId:id}); return result; }
  catch(error){ return {ok:false,reason:error.message}; }
}

export async function listCloudSessions() {
  if (!accessToken) return {ok:false,reason:'not-authenticated',sessions:[]};
  try { const data=await request('/v1/auth/sessions'); return {ok:true,sessions:Array.isArray(data.sessions)?data.sessions:[]}; }
  catch(error){ return {ok:false,reason:error.message,sessions:[]}; }
}
export async function revokeCloudSession(id) {
  if (!accessToken || typeof id!=='string' || !/^[0-9a-f-]{36}$/i.test(id)) return {ok:false,reason:'invalid-request'};
  try { const result=await request(`/v1/auth/sessions/${encodeURIComponent(id)}`,{method:'DELETE'}); if(result.current)clearCloudSession(); record('session-revoked',{sessionId:id}); return result; }
  catch(error){ return {ok:false,reason:error.message}; }
}

export async function getCloudSecurityPolicy() {if(!accessToken)return {ok:false,reason:'not-authenticated'};try{return await request('/v1/security/policy');}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function updateCloudSecurityPolicy(policy) {if(!accessToken)return {ok:false,reason:'not-authenticated'};if(!policy||!['monitor','enforce'].includes(policy.mode)||typeof policy.alertOnNewDevice!=='boolean'||typeof policy.alertOnRepeatedFailures!=='boolean'||!Number.isInteger(policy.repeatedFailureThreshold)||policy.repeatedFailureThreshold<2||policy.repeatedFailureThreshold>20)return {ok:false,reason:'invalid-policy'};try{return await request('/v1/security/policy',{method:'PUT',body:JSON.stringify(policy)});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}

export async function getCloudSecurityOverview() {
  if (!accessToken) return {ok:false,reason:'not-authenticated'};
  try { const data=await request('/v1/security/overview'); return {ok:true,overview:data.overview||{}}; }
  catch(error){ return {ok:false,reason:error.message}; }
}
export async function verifyCloudAuditIntegrity() {
  if (!accessToken) return {ok:false,reason:'not-authenticated'};
  try { const data=await request('/v1/security/audit/integrity'); return {ok:true,integrity:data.integrity||{}}; }
  catch(error) { return {ok:false,reason:error.data?.error||error.message}; }
}
export async function exportCloudAuditLog(limit=200) {
  if (!accessToken) return {ok:false,reason:'not-authenticated',events:[]};
  const safeLimit=Math.max(1,Math.min(500,Math.floor(Number(limit)||200)));
  try { const data=await request(`/v1/security/audit/export?limit=${safeLimit}`); return {ok:true,...data,events:Array.isArray(data.events)?data.events:[]}; }
  catch(error) { return {ok:false,reason:error.data?.error||error.message,events:[]}; }
}
export async function createCloudSignedAuditReport() {if(!accessToken)return {ok:false,reason:'not-authenticated'};try{return await request('/v1/security/audit/report',{method:'POST'});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function createCloudAuditAnchor() {if(!accessToken)return {ok:false,reason:'not-authenticated'};try{return await request('/v1/security/audit/anchors',{method:'POST'});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function listCloudAuditAnchors() {if(!accessToken)return {ok:false,reason:'not-authenticated',anchors:[]};try{const data=await request('/v1/security/audit/anchors');return {ok:true,anchors:Array.isArray(data.anchors)?data.anchors:[],complete:data.complete!==false};}catch(error){return {ok:false,reason:error.data?.error||error.message,anchors:[]};}}

export async function listCloudSecurityEvents(limit=50) {
  if (!accessToken) return {ok:false,reason:'not-authenticated',events:[]};
  const safeLimit=Math.max(1,Math.min(100,Math.floor(Number(limit)||50)));
  try { const data=await request(`/v1/security/events?limit=${safeLimit}`); return {ok:true,events:Array.isArray(data.events)?data.events:[]}; }
  catch(error){ return {ok:false,reason:error.message,events:[]}; }
}


export async function changeCloudPassword(currentPassword,newPassword) {
  if (!accessToken) return {ok:false,reason:'not-authenticated'};
  if (typeof currentPassword!=='string' || typeof newPassword!=='string' || newPassword.length<12 || newPassword.length>256 || currentPassword===newPassword) return {ok:false,reason:'invalid-password-policy'};
  try { const data=await request('/v1/auth/password/change',{method:'POST',body:JSON.stringify({currentPassword,newPassword})}); record('password-changed',{otherSessionsRevoked:data.otherSessionsRevoked===true}); return {ok:true,...data}; }
  catch(error){ return {ok:false,reason:error.data?.error||error.message}; }
}

export async function beginCloudMfaEnrollment() { if(!accessToken)return {ok:false,reason:'not-authenticated'};try{return await request('/v1/auth/mfa/enroll',{method:'POST',body:'{}'});}catch(error){return {ok:false,reason:error.data?.error||error.message};} }
export async function confirmCloudMfaEnrollment(code) { if(!accessToken||!/^\d{6}$/.test(String(code)))return {ok:false,reason:'invalid-code'};try{return await request('/v1/auth/mfa/confirm',{method:'POST',body:JSON.stringify({code:String(code)})});}catch(error){return {ok:false,reason:error.data?.error||error.message};} }
export async function disableCloudMfa(code) { if(!accessToken||!/^\d{6}$/.test(String(code)))return {ok:false,reason:'invalid-code'};try{return await request('/v1/auth/mfa/disable',{method:'POST',body:JSON.stringify({code:String(code)})});}catch(error){return {ok:false,reason:error.data?.error||error.message};} }
export async function getCloudMfaStatus() { if(!accessToken)return {ok:false,reason:'not-authenticated'};try{return await request('/v1/auth/mfa/status');}catch(error){return {ok:false,reason:error.data?.error||error.message};} }

export async function regenerateCloudMfaRecoveryCodes(code) { if(!accessToken||!/^\d{6}$/.test(String(code)))return {ok:false,reason:'invalid-code'};try{return await request('/v1/auth/mfa/recovery/regenerate',{method:'POST',body:JSON.stringify({code:String(code)})});}catch(error){return {ok:false,reason:error.data?.error||error.message};} }

export async function listCloudSecurityAlerts(limit=50, filters={}) {
  if (!accessToken) return {ok:false,reason:'not-authenticated',alerts:[]};
  const safeLimit=Math.max(1,Math.min(100,Math.floor(Number(limit)||50))),severity=['all','low','medium','high','critical'].includes(filters.severity)?filters.severity:'all',status=['all','open','acknowledged','resolved'].includes(filters.status)?filters.status:'all';
  try { const data=await request(`/v1/security/alerts?limit=${safeLimit}&severity=${encodeURIComponent(severity)}&status=${encodeURIComponent(status)}`); return {ok:true,alerts:Array.isArray(data.alerts)?data.alerts:[]}; }
  catch(error){ return {ok:false,reason:error.message,alerts:[]}; }
}
export async function updateCloudSecurityAlert(id, action) {
  if (!accessToken || typeof id!=='string' || !/^[0-9a-f-]{36}$/i.test(id) || !['acknowledge','resolve','reopen'].includes(action)) return {ok:false,reason:'invalid-request'};
  try { return await request(`/v1/security/alerts/${encodeURIComponent(id)}/action`,{method:'POST',body:JSON.stringify({action})}); }
  catch(error){ return {ok:false,reason:error.message}; }
}
export async function acknowledgeCloudSecurityAlert(id) {
  if (!accessToken || typeof id!=='string' || !/^[0-9a-f-]{36}$/i.test(id)) return {ok:false,reason:'invalid-request'};
  try { return await request(`/v1/security/alerts/${encodeURIComponent(id)}/acknowledge`,{method:'POST',body:'{}'}); }
  catch(error){ return {ok:false,reason:error.message}; }
}

export async function listCloudSecurityApprovals(){if(!accessToken)return {ok:false,reason:'not-authenticated',approvals:[]};try{const data=await request('/v1/security/approvals');return {ok:true,approvals:Array.isArray(data.approvals)?data.approvals:[]};}catch(error){return {ok:false,reason:error.data?.error||error.message,approvals:[]};}}
export async function requestCloudSessionRevocation(sessionId){if(!accessToken||typeof sessionId!=='string'||!/^[0-9a-f-]{36}$/i.test(sessionId))return {ok:false,reason:'invalid-request'};try{return await request('/v1/security/approvals',{method:'POST',body:JSON.stringify({sessionId})});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function decideCloudSecurityApproval(id,decision){if(!accessToken||typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id)||!['approve','reject'].includes(decision))return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/approvals/${encodeURIComponent(id)}/decision`,{method:'POST',body:JSON.stringify({decision})});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function simulateCloudSecurityResponse(id) {if(!accessToken||typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id))return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/alerts/${encodeURIComponent(id)}/simulate`,{method:'POST',body:'{}'});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function listCloudSecurityResponses(){if(!accessToken)return {ok:false,reason:'not-authenticated',responses:[]};try{const data=await request('/v1/security/responses');return {ok:true,responses:Array.isArray(data.responses)?data.responses:[]};}catch(error){return {ok:false,reason:error.data?.error||error.message,responses:[]};}}


export async function createCloudAuditorShare(auditorLabel='External auditor',expiresInHours=24){if(!accessToken)return {ok:false,reason:'not-authenticated'};if(typeof auditorLabel!=='string'||!Number.isInteger(expiresInHours)||expiresInHours<1||expiresInHours>168)return {ok:false,reason:'invalid-share-options'};try{return await request('/v1/security/auditor-shares',{method:'POST',body:JSON.stringify({auditorLabel,expiresInHours})});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function listCloudAuditorShares(){if(!accessToken)return {ok:false,reason:'not-authenticated',shares:[]};try{const data=await request('/v1/security/auditor-shares');return {ok:true,shares:Array.isArray(data.shares)?data.shares:[]};}catch(error){return {ok:false,reason:error.data?.error||error.message,shares:[]};}}
export async function revokeCloudAuditorShare(id){if(!accessToken||typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id))return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/auditor-shares/${encodeURIComponent(id)}`,{method:'DELETE'});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function listCloudAuditorAccessLog(id){if(!accessToken||typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id))return {ok:false,reason:'invalid-request',accesses:[]};try{const data=await request(`/v1/security/auditor-shares/${encodeURIComponent(id)}/access-log`);return {ok:true,accesses:Array.isArray(data.accesses)?data.accesses:[]};}catch(error){return {ok:false,reason:error.data?.error||error.message,accesses:[]};}}

// v5.47 auditor identity and scoped access APIs.
export async function createCloudAuditorInvitation(email,shareId,role='auditor'){const e=clean(email,254).toLowerCase();if(!accessToken||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)||typeof shareId!=='string'||!['auditor','reviewer'].includes(role))return {ok:false,reason:'invalid-request'};try{return await request('/v1/security/auditors/invitations',{method:'POST',body:JSON.stringify({email:e,shareId,role})});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function listCloudAuditors(){if(!accessToken)return {ok:false,reason:'not-authenticated',memberships:[],invitations:[]};try{const d=await request('/v1/security/auditors');return {ok:true,memberships:d.memberships||[],invitations:d.invitations||[]};}catch(error){return {ok:false,reason:error.data?.error||error.message,memberships:[],invitations:[]};}}
export async function suspendCloudAuditorMembership(id){if(!accessToken||typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id))return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/auditors/${encodeURIComponent(id)}/suspend`,{method:'POST',body:'{}'});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function reactivateCloudAuditorMembership(id){if(!accessToken||typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id))return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/auditors/${encodeURIComponent(id)}/reactivate`,{method:'POST',body:'{}'});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function revokeCloudAuditorMembership(id){if(!accessToken||typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id))return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/auditors/${encodeURIComponent(id)}`,{method:'DELETE'});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
async function auditorRequest(path,token,options={}){const base=config().baseUrl;if(!base||typeof token!=='string')throw new Error('auditor-session-unavailable');const r=await fetch(`${base}${path}`,{...options,headers:{Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{}),Authorization:`Bearer ${token}`,...(options.headers||{})},credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});let d=null;try{d=await r.json();}catch{}if(!r.ok){const e=new Error(d?.error||`http-${r.status}`);e.data=d;throw e;}return d;}
export async function acceptCloudAuditorInvitation(token,password,displayName){if(typeof token!=='string'||typeof password!=='string'||password.length<12)return {ok:false,reason:'invalid-invitation'};try{const base=config().baseUrl;if(!base)throw new Error('cloud-not-configured');const r=await fetch(`${base}/v1/auditor/invitations/accept`,{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({token,password,displayName:clean(displayName,80)}),credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});const d=await r.json();if(!r.ok)return {ok:false,reason:d?.error||'invitation-failed'};return d;}catch(error){return {ok:false,reason:error.message};}}
export async function getCloudAuditorMfaStatus(token){try{return await auditorRequest('/v1/auditor/mfa/status',token);}catch(error){return {ok:false,reason:error.message};}}
export async function beginCloudAuditorMfa(token){try{return await auditorRequest('/v1/auditor/mfa/enroll',token,{method:'POST',body:'{}'});}catch(error){return {ok:false,reason:error.message};}}
export async function confirmCloudAuditorMfa(token,code){try{return await auditorRequest('/v1/auditor/mfa/confirm',token,{method:'POST',body:JSON.stringify({code:String(code||'').replace(/\D/g,'').slice(0,6)})});}catch(error){return {ok:false,reason:error.message};}}
export async function disableCloudAuditorMfa(token,code){try{return await auditorRequest('/v1/auditor/mfa/disable',token,{method:'POST',body:JSON.stringify({code:String(code||'').replace(/\D/g,'').slice(0,6)})});}catch(error){return {ok:false,reason:error.message};}}
export async function regenerateCloudAuditorRecoveryCodes(token,code){try{return await auditorRequest('/v1/auditor/mfa/recovery/regenerate',token,{method:'POST',body:JSON.stringify({code:String(code||'').replace(/\D/g,'').slice(0,6)})});}catch(error){return {ok:false,reason:error.message};}}
export async function listCloudAuditorSessions(membershipId){if(!accessToken)return {ok:false,reason:'not-authenticated',sessions:[]};try{return await request(`/v1/security/auditors/${encodeURIComponent(membershipId)}/sessions`);}catch(error){return {ok:false,reason:error.data?.error||error.message,sessions:[]};}}
export async function revokeCloudAuditorSession(membershipId,sessionId){if(!accessToken)return {ok:false,reason:'not-authenticated'};try{return await request(`/v1/security/auditors/${encodeURIComponent(membershipId)}/sessions/${encodeURIComponent(sessionId)}`,{method:'DELETE'});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function cloudAuditorSignIn(email,password,otp='',recoveryCode=''){const e=clean(email,254).toLowerCase();if(!/^\S+@\S+\.\S+$/.test(e)||typeof password!=='string')return {ok:false,reason:'invalid-credentials'};try{const base=config().baseUrl;if(!base)throw new Error('cloud-not-configured');const r=await fetch(`${base}/v1/auditor/auth/session`,{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({email:e,password,...(otp?{otp:String(otp).replace(/\D/g,'').slice(0,6)}:{}),...(recoveryCode?{recoveryCode:String(recoveryCode).slice(0,32)}:{})}),credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});const d=await r.json();if(!r.ok)return {ok:false,reason:d?.error||'sign-in-failed'};return {ok:true,accessToken:d.accessToken,expiresAt:d.expiresAt,auditor:d.auditor};}catch(error){return {ok:false,reason:error.message};}}
export async function getCloudAuditorReport(shareId,token){if(typeof shareId!=='string'||!/^[0-9a-f-]{36}$/i.test(shareId))return {ok:false,reason:'invalid-share-id'};try{return await auditorRequest(`/v1/auditor/reports/${encodeURIComponent(shareId)}`,token);}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function revokeCloudAuditorInvitation(id){if(!accessToken||typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id))return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/auditor-invitations/${encodeURIComponent(id)}`,{method:'DELETE'});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function listCloudAuditorActivity(membershipId){if(!accessToken||typeof membershipId!=='string'||!/^[0-9a-f-]{36}$/i.test(membershipId))return {ok:false,reason:'invalid-request',activity:[]};try{const d=await request(`/v1/security/auditors/${encodeURIComponent(membershipId)}/activity`);return {ok:true,activity:Array.isArray(d.activity)?d.activity:[]};}catch(error){return {ok:false,reason:error.data?.error||error.message,activity:[]};}}

// v5.50 auditor organization and team APIs.
export async function createCloudAuditorOrganization(name,description=''){if(!accessToken||typeof name!=='string'||!name.trim()||name.trim().length>100)return {ok:false,reason:'invalid-request'};try{return await request('/v1/security/organizations',{method:'POST',body:JSON.stringify({name:name.trim(),description:clean(description,500)})});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function listCloudAuditorOrganizations(){if(!accessToken)return {ok:false,reason:'not-authenticated',organizations:[]};try{const d=await request('/v1/security/organizations');return {ok:true,organizations:d.organizations||[]};}catch(error){return {ok:false,reason:error.data?.error||error.message,organizations:[]};}}
export async function addCloudAuditorToOrganization(organizationId,membershipId){if(!accessToken||typeof organizationId!=='string'||typeof membershipId!=='string')return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/organizations/${encodeURIComponent(organizationId)}/auditors`,{method:'POST',body:JSON.stringify({membershipId})});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function listCloudOrganizationAuditors(organizationId){if(!accessToken||typeof organizationId!=='string')return {ok:false,reason:'invalid-request',members:[]};try{const d=await request(`/v1/security/organizations/${encodeURIComponent(organizationId)}/auditors`);return {ok:true,members:d.members||[]};}catch(error){return {ok:false,reason:error.data?.error||error.message,members:[]};}}
export async function removeCloudAuditorFromOrganization(organizationId,assignmentId){if(!accessToken||typeof organizationId!=='string'||typeof assignmentId!=='string')return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/organizations/${encodeURIComponent(organizationId)}/auditors/${encodeURIComponent(assignmentId)}`,{method:'DELETE'});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}

// v5.51 organization profile governance.
export async function updateCloudAuditorOrganization(id,name,description=''){if(!accessToken||typeof id!=='string'||typeof name!=='string'||!name.trim()||name.trim().length>100)return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/organizations/${encodeURIComponent(id)}`,{method:'PUT',body:JSON.stringify({name:name.trim(),description:clean(description,500)})});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}

// v5.52 — organization-scoped report access policies.
export async function listCloudOrganizationReportPolicies(organizationId){if(!accessToken||typeof organizationId!=='string')return {ok:false,reason:'invalid-request',policies:[]};try{const d=await request(`/v1/security/organizations/${encodeURIComponent(organizationId)}/reports`);return {ok:true,policies:d.policies||[]};}catch(error){return {ok:false,reason:error.data?.error||error.message,policies:[]};}}
export async function addCloudOrganizationReportPolicy(organizationId,shareId){if(!accessToken||typeof organizationId!=='string'||typeof shareId!=='string')return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/organizations/${encodeURIComponent(organizationId)}/reports/${encodeURIComponent(shareId)}`,{method:'POST'});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function revokeCloudOrganizationReportPolicy(organizationId,shareId){if(!accessToken||typeof organizationId!=='string'||typeof shareId!=='string')return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/organizations/${encodeURIComponent(organizationId)}/reports/${encodeURIComponent(shareId)}`,{method:'DELETE'});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}

// v5.53 — quorum-based organization report approvals.
export async function requestCloudOrganizationReportApproval(organizationId,shareId,requiredApprovals=2,ttlHours=24){if(!accessToken||typeof organizationId!=='string'||typeof shareId!=='string')return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/organizations/${encodeURIComponent(organizationId)}/reports/${encodeURIComponent(shareId)}/approvals`,{method:'POST',body:JSON.stringify({requiredApprovals,ttlHours})});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function listCloudOrganizationApprovals(organizationId){if(!accessToken||typeof organizationId!=='string')return {ok:false,reason:'invalid-request',approvals:[]};try{const d=await request(`/v1/security/organizations/${encodeURIComponent(organizationId)}/approvals`);return {ok:true,approvals:d.approvals||[]};}catch(error){return {ok:false,reason:error.data?.error||error.message,approvals:[]};}}
export async function listCloudAuditorApprovals(token){try{return await auditorRequest('/v1/auditor/approvals',token);}catch(error){return {ok:false,reason:error.data?.error||error.message,approvals:[]};}}
export async function decideCloudAuditorApproval(id,decision,comment='',token){if(typeof id!=='string'||!['approved','rejected'].includes(decision))return {ok:false,reason:'invalid-request'};try{return await auditorRequest(`/v1/auditor/approvals/${encodeURIComponent(id)}/decision`,token,{method:'POST',body:JSON.stringify({decision,comment:clean(comment,500)})});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}

// v5.55 — governance notifications and approval analytics.
export async function listCloudGovernanceNotifications(){if(!accessToken)return {ok:false,reason:'not-authenticated',notifications:[]};try{const d=await request('/v1/security/governance/notifications');return {ok:true,notifications:d.notifications||[]};}catch(error){return {ok:false,reason:error.data?.error||error.message,notifications:[]};}}
export async function markCloudGovernanceNotificationRead(id){if(!accessToken||typeof id!=='string')return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/governance/notifications/${encodeURIComponent(id)}/read`,{method:'POST'});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function getCloudOrganizationApprovalAnalytics(id){if(!accessToken||typeof id!=='string')return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/organizations/${encodeURIComponent(id)}/analytics`);}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function getCloudOrganizationGovernanceIntelligence(id,days=30){if(!accessToken||typeof id!=='string'||![7,30,90].includes(Number(days)))return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/organizations/${encodeURIComponent(id)}/intelligence?days=${Number(days)}`);}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function listCloudAuditorGovernanceNotifications(token){try{return await auditorRequest('/v1/auditor/notifications',token);}catch(error){return {ok:false,reason:error.data?.error||error.message,notifications:[]};}}
export async function markCloudAuditorGovernanceNotificationRead(id,token){if(typeof id!=='string')return {ok:false,reason:'invalid-request'};try{return await auditorRequest(`/v1/auditor/notifications/${encodeURIComponent(id)}/read`,token,{method:'POST'});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}

// v5.56: authenticated owner-side governance event stream.
export async function connectCloudGovernanceRealtime(listener){if(!accessToken)return {ok:false,reason:'not-authenticated'};const off=typeof listener==='function'?onCloudRealtime(listener):()=>{};const result=await connectCloudRealtime(accessToken);return {...result,unsubscribe:off};}
export function disconnectCloudGovernanceRealtime(){return disconnectCloudRealtime();}


// v5.57 — download organization governance reports without exposing credentials in URLs.
async function downloadOrganizationGovernanceExport(id,kind){if(!accessToken||typeof id!=='string'||!['csv','pdf'].includes(kind))return {ok:false,reason:'invalid-request'};const base=config().baseUrl;if(!base)return {ok:false,reason:'cloud-not-configured'};try{const path=kind==='csv'?`/v1/security/organizations/${encodeURIComponent(id)}/analytics.csv`:`/v1/security/organizations/${encodeURIComponent(id)}/report.pdf`;const res=await fetch(base+path,{headers:{Authorization:`Bearer ${accessToken}`,Accept:kind==='csv'?'text/csv':'application/pdf'},credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});if(!res.ok){let d={};try{d=await res.json()}catch{}return {ok:false,reason:d.error||`http-${res.status}`};}const blob=await res.blob();if(blob.size>8*1024*1024)return {ok:false,reason:'export_too_large'};return {ok:true,blob,filename:`cortex-governance-${id}.${kind}`};}catch(error){return {ok:false,reason:error.message||'export-failed'};}}
export async function exportCloudOrganizationGovernanceCsv(id){return downloadOrganizationGovernanceExport(id,'csv');}
export async function exportCloudOrganizationGovernancePdf(id){return downloadOrganizationGovernanceExport(id,'pdf');}

// v5.59 — organization risk monitoring controls.
export async function getCloudOrganizationRiskSettings(id){if(!accessToken||typeof id!=='string')return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/organizations/${encodeURIComponent(id)}/risk-settings`);}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function updateCloudOrganizationRiskSettings(id,settings){if(!accessToken||typeof id!=='string'||!settings||typeof settings!=='object')return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/organizations/${encodeURIComponent(id)}/risk-settings`,{method:'PUT',body:JSON.stringify(settings)});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function scanCloudOrganizationRisk(id){if(!accessToken||typeof id!=='string')return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/organizations/${encodeURIComponent(id)}/risk-scan`,{method:'POST',body:JSON.stringify({})});}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
export async function listCloudOrganizationRiskAlerts(id){if(!accessToken||typeof id!=='string')return {ok:false,reason:'invalid-request'};try{return await request(`/v1/security/organizations/${encodeURIComponent(id)}/risk-alerts`);}catch(error){return {ok:false,reason:error.data?.error||error.message};}}
