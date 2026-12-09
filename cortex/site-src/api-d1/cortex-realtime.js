// CORTEX v5.29 per-user realtime room (Cloudflare Durable Object).
// The Worker authenticates and consumes a one-time ticket before forwarding a socket here.
export class CortexRealtimeRoom {
  constructor(state) { this.state = state; }
  async fetch(request) {
    if (request.headers.get('X-Cortex-Internal') === 'revoke-all' && request.method === 'POST') { let closed=0; for (const socket of this.state.getWebSockets()) { try { socket.close(4001,'session_revoked'); closed++; } catch {} } return Response.json({ok:true,closed}); }
    if (request.headers.get('X-Cortex-Internal') === 'revoke-device' && request.method === 'POST') { let body; try { body = await request.json(); } catch { return new Response('invalid_body', { status: 400 }); } if (!body || !/^[0-9a-f-]{36}$/i.test(body.deviceId || '')) return new Response('invalid_device', { status: 400 }); let closed=0; for (const socket of this.state.getWebSockets()) { const a=socket.deserializeAttachment(); if (a?.deviceId===body.deviceId) { try { socket.close(4001,'device_revoked'); closed++; } catch {} } } this.broadcast({type:'presence',online:this.state.getWebSockets().length,at:Date.now()}); return Response.json({ok:true,closed}); }
    if (request.headers.get('X-Cortex-Internal') === 'publish' && request.method === 'POST') { let event; try { event = await request.json(); } catch { return new Response('invalid_event', { status: 400 }); } if (!event || !['sync.updated','governance.notification'].includes(event.type)) return new Response('invalid_event', { status: 400 }); this.broadcast(event); return Response.json({ ok: true }); }
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('websocket_required', { status: 426 });
    const userId = request.headers.get('X-Cortex-User');
    const deviceId = request.headers.get('X-Cortex-Device');
    if (!userId || !/^[0-9a-f-]{20,64}$/i.test(userId)) return new Response('unauthorized', { status: 401 });
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ userId, deviceId: deviceId || null, connectedAt: Date.now() });
    this.broadcast({ type: 'presence', online: this.state.getWebSockets().length, at: Date.now() });
    server.send(JSON.stringify({ type: 'ready', online: this.state.getWebSockets().length, at: Date.now() }));
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(socket, message) {
    // Client messages are deliberately not relayed; this channel is server-push only.
    try { const value = JSON.parse(String(message)); if (value?.type === 'ping') socket.send(JSON.stringify({ type: 'pong', at: Date.now() })); } catch {}
  }
  webSocketClose() { this.broadcast({ type: 'presence', online: Math.max(0, this.state.getWebSockets().length), at: Date.now() }); }
  webSocketError() { this.webSocketClose(); }
  broadcast(event) {
    const data = JSON.stringify(event);
    for (const socket of this.state.getWebSockets()) { try { socket.send(data); } catch { try { socket.close(1011, 'delivery_failed'); } catch {} } }
  }
}
