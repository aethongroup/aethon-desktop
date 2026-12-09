import { validateAppManifest, createDeveloperSDK } from './developer-platform.js';

const MAX_HTML = 256 * 1024;
const sessions = new Map();
let sequence = 0;
const clean = value => String(value ?? '').slice(0, 160);

export function validateRuntimePayload(manifest, html) {
  const check = validateAppManifest(manifest);
  if (!check.ok) return check;
  if (typeof html !== 'string' || !html.trim()) return { ok: false, reason: 'empty-source' };
  if (html.length > MAX_HTML) return { ok: false, reason: 'source-too-large' };
  return { ok: true, bytes: new TextEncoder().encode(html).length };
}

export function createSandboxDocument(html, token) {
  if (typeof html !== 'string' || html.length > MAX_HTML) throw new TypeError('Invalid app source');
  const safeToken = String(token).replace(/[^a-zA-Z0-9_-]/g, '');
  const bootstrap = `<script>(()=>{const token='${safeToken}';let port=null,seq=0;const pending=new Map();window.addEventListener('message',e=>{if(e.source!==parent||e.data?.type!=='cortex:init'||e.data?.token!==token||!e.ports?.[0])return;port=e.ports[0];port.onmessage=ev=>{const m=ev.data||{};if(m.type==='response'&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.ok?p.resolve(m.value):p.reject(new Error(m.error||'Host request failed'));}};port.start?.();window.CORTEX=Object.freeze({app:Object.freeze({id:e.data.appId}),storage:Object.freeze({get:key=>request('storage.get',{key}),set:(key,value)=>request('storage.set',{key,value}),remove:key=>request('storage.remove',{key})}),events:Object.freeze({emit:(name,detail={})=>request('events.emit',{name,detail})}),log:(...args)=>request('log',{args:args.map(x=>String(x).slice(0,300))})});function request(action,payload){if(!port)return Promise.reject(new Error('Runtime not connected'));const id=++seq;return new Promise((resolve,reject)=>{pending.set(id,{resolve,reject});port.postMessage({type:'request',id,action,payload});});}document.dispatchEvent(new Event('cortex:ready'));});})();<\/script>`;
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">`;
  const source = html.replace(/<meta\s+http-equiv=["']Content-Security-Policy["'][^>]*>/ig, '');
  return `<!doctype html><html><head><meta charset="utf-8">${csp}<meta name="viewport" content="width=device-width,initial-scale=1"></head><body>${source}${bootstrap}</body></html>`;
}

export function listRuntimeSessions() {
  return [...sessions.values()].map(s => ({ id: s.id, appId: s.appId, status: s.status, startedAt: s.startedAt, messages: s.messages }));
}

export function launchSandboxedApp(container, manifest, html, options = {}) {
  const check = validateRuntimePayload(manifest, html);
  if (!check.ok) return check;
  if (!container || typeof document === 'undefined') return { ok: false, reason: 'dom-unavailable' };
  const id = `runtime-${++sequence}`;
  const iframe = document.createElement('iframe');
  iframe.title = clean(manifest.name) || manifest.id;
  iframe.setAttribute('sandbox', 'allow-scripts');
  iframe.setAttribute('referrerpolicy', 'no-referrer');
  iframe.style.cssText = 'display:block;width:100%;height:100%;min-height:280px;border:0;border-radius:12px;background:#fff';
  const token = `${Date.now().toString(36)}-${id}`;
  const channel = new MessageChannel();
  const sdk = createDeveloperSDK(manifest.id);
  const session = { id, appId: manifest.id, status: 'starting', startedAt: Date.now(), messages: 0, iframe, channel };
  const onMessage = event => {
    if (event.source !== iframe.contentWindow || event.data?.type !== 'cortex:hello' || event.data?.token !== token) return;
  };
  const respond = (id, ok, value, error) => { try { channel.port1.postMessage({ type: 'response', id, ok, value, error }); } catch {} };
  channel.port1.onmessage = event => {
    const msg = event.data;
    if (!msg || msg.type !== 'request' || !Number.isSafeInteger(msg.id) || typeof msg.action !== 'string') return;
    session.messages++;
    try {
      const p = msg.payload || {};
      if (msg.action === 'storage.get') respond(msg.id, true, sdk.storage.get(clean(p.key), null));
      else if (msg.action === 'storage.set') respond(msg.id, sdk.storage.set(clean(p.key), p.value));
      else if (msg.action === 'storage.remove') { sdk.storage.remove(clean(p.key)); respond(msg.id, true, true); }
      else if (msg.action === 'events.emit') respond(msg.id, sdk.events.emit(clean(p.name), p.detail && typeof p.detail === 'object' ? p.detail : {}));
      else if (msg.action === 'log') { document.dispatchEvent(new CustomEvent('cortex:runtime-log', { detail: { appId: manifest.id, args: Array.isArray(p.args) ? p.args.slice(0, 8).map(clean) : [] } })); respond(msg.id, true, true); }
      else respond(msg.id, false, null, 'unsupported-action');
    } catch (error) { respond(msg.id, false, null, clean(error?.message || 'runtime-error')); }
  };
  iframe.addEventListener('load', () => {
    if (!sessions.has(id)) return;
    session.status = 'running';
    try { iframe.contentWindow.postMessage({ type: 'cortex:init', token, appId: manifest.id }, '*', [channel.port2]); }
    catch { session.status = 'error'; }
    document.dispatchEvent(new CustomEvent('cortex:runtime-state', { detail: { id, appId: manifest.id, status: session.status } }));
  }, { once: true });
  window.addEventListener('message', onMessage);
  session.dispose = () => {
    if (!sessions.has(id)) return;
    sessions.delete(id); window.removeEventListener('message', onMessage);
    try { channel.port1.close(); channel.port2.close(); } catch {}
    iframe.srcdoc = '<!doctype html><title>Stopped</title>';
    iframe.remove(); session.status = 'stopped';
    document.dispatchEvent(new CustomEvent('cortex:runtime-state', { detail: { id, appId: manifest.id, status: 'stopped' } }));
  };
  sessions.set(id, session);
  iframe.srcdoc = createSandboxDocument(html, token);
  container.replaceChildren(iframe);
  if (options.onSession) options.onSession({ id, appId: manifest.id, stop: session.dispose });
  return { ok: true, id, stop: session.dispose };
}

export function stopRuntimeSession(id) {
  const session = sessions.get(id);
  if (!session) return { ok: false, reason: 'not-found' };
  session.dispose();
  return { ok: true };
}
export function stopAllRuntimeSessions() { for (const session of [...sessions.values()]) session.dispose(); }
export function getRuntimeDiagnostics() { const list = listRuntimeSessions(); return { active: list.length, running: list.filter(x => x.status === 'running').length, starting: list.filter(x => x.status === 'starting').length, totalMessages: list.reduce((n, x) => n + x.messages, 0), maxSourceBytes: MAX_HTML }; }
