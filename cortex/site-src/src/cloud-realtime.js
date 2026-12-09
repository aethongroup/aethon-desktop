// CORTEX v5.29 realtime client. Access tokens remain memory-only.
import { store } from './store.js';
let socket = null;
let listeners = new Set();
let reconnectTimer = null;
let stopped = true;
const cfg = () => { const v = store.get('cloudSync.config', {}); return v && typeof v === 'object' ? v : {}; };
function emit(event) { for (const fn of [...listeners]) { try { fn(event); } catch {} } }
export function onCloudRealtime(listener) { if (typeof listener !== 'function') return () => {}; listeners.add(listener); return () => listeners.delete(listener); }
export async function connectCloudRealtime(accessToken) {
  if (typeof accessToken !== 'string' || accessToken.length < 16) return { ok: false, reason: 'invalid-token' };
  const base = cfg().baseUrl; if (!base) return { ok: false, reason: 'cloud-not-configured' };
  if (typeof WebSocket !== 'function') return { ok: false, reason: 'websocket-unavailable' };
  disconnectCloudRealtime(); stopped = false;
  try {
    const ticketResponse = await fetch(`${base}/v1/realtime/ticket`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' }, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
    /* A 200 is transport, not content: a body that is not JSON is no answer, not a ticket. It takes the
       same path as a dead network, with its own reason, so nobody reads a web page as a ticket. */
    const ticketText = await ticketResponse.text();
    let ticketData = null;
    try { ticketData = JSON.parse(ticketText || '{}'); } catch { ticketData = null; }
    if (ticketData === null || typeof ticketData !== 'object') return { ok: false, reason: 'not-json' };
    if (!ticketResponse.ok || typeof ticketData.ticket !== 'string') return { ok: false, reason: ticketData.error || 'ticket-request-failed' };
    const wsBase = base.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:');
    socket = new WebSocket(`${wsBase}/v1/realtime?ticket=${encodeURIComponent(ticketData.ticket)}`);
    socket.addEventListener('message', event => { try { emit(JSON.parse(event.data)); } catch {} });
    socket.addEventListener('close', () => { socket = null; emit({ type: 'disconnected', at: Date.now() }); if (!stopped) { clearTimeout(reconnectTimer); reconnectTimer = setTimeout(() => { if (!stopped) connectCloudRealtime(accessToken); }, 3000); } });
    socket.addEventListener('error', () => emit({ type: 'error', at: Date.now() }));
    return await new Promise(resolve => { const timer = setTimeout(() => resolve({ ok: false, reason: 'connection-timeout' }), 8000); socket.addEventListener('open', () => { clearTimeout(timer); emit({ type: 'connected', at: Date.now() }); resolve({ ok: true }); }, { once: true }); socket.addEventListener('error', () => { clearTimeout(timer); resolve({ ok: false, reason: 'connection-failed' }); }, { once: true }); });
  } catch (error) { return { ok: false, reason: error?.message || 'connection-failed' }; }
}
export function disconnectCloudRealtime() { stopped = true; clearTimeout(reconnectTimer); reconnectTimer = null; if (socket) { const current = socket; socket = null; try { current.close(1000, 'client_disconnect'); } catch {} } return { ok: true }; }
export function getCloudRealtimeStatus() { return { connected: !!socket && socket.readyState === 1, connecting: !!socket && socket.readyState === 0, listeners: listeners.size, transport: 'websocket', credentialPersistence: 'memory-only' }; }
