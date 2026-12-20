// Meta channels: WhatsApp Cloud API, Messenger and Instagram messaging behind one adapter.
// The product talks to this interface, never to Meta directly, so the demo workspace and a
// connected workspace run the same code. Every function is pure except send(), which needs env.

export function config(env) {
  return {
    verifyToken: env?.META_VERIFY_TOKEN || '',
    whatsapp: { token: env?.META_WHATSAPP_TOKEN || '', phoneId: env?.META_PHONE_NUMBER_ID || '' },
    messenger: { token: env?.META_PAGE_TOKEN || '', pageId: env?.META_PAGE_ID || '' },
    instagram: { token: env?.META_IG_TOKEN || '', igId: env?.META_IG_ID || '' },
  };
}

export function connected(env) {
  const c = config(env);
  return {
    whatsapp: !!(c.whatsapp.token && c.whatsapp.phoneId),
    messenger: !!(c.messenger.token && c.messenger.pageId),
    instagram: !!(c.instagram.token && c.instagram.igId),
    webhook: !!c.verifyToken,
  };
}

// GET /webhook - Meta's subscription handshake.
export function verifyWebhook(query, env) {
  const c = config(env);
  const mode = query.get('hub.mode');
  const token = query.get('hub.verify_token');
  const challenge = query.get('hub.challenge') || '';
  if (mode === 'subscribe' && c.verifyToken && token === c.verifyToken) return { ok: true, body: challenge };
  return { ok: false, status: 403, body: 'forbidden' };
}

// POST /webhook - normalize every Meta payload shape into one inbound event.
// Shapes: WhatsApp (object=whatsapp_business_account), Messenger (object=page), Instagram (object=instagram).
export function parseWebhook(payload) {
  const out = [];
  if (!payload || !payload.object) return out;
  if (payload.object === 'whatsapp_business_account') {
    for (const entry of payload.entry || []) {
      for (const change of entry.changes || []) {
        const v = change.value || {};
        const names = Object.fromEntries((v.contacts || []).map(c => [c.wa_id, c.profile?.name]));
        for (const m of v.messages || []) {
          const text = m.text?.body || m.button?.text || m.interactive?.button_reply?.title || '';
          if (!text) continue;
          out.push({ channel: 'whatsapp', handle: m.from, name: names[m.from] || m.from, body: text, externalId: m.id, at: Number(m.timestamp) * 1000 });
        }
      }
    }
    return out;
  }
  if (payload.object === 'page' || payload.object === 'instagram') {
    const channel = payload.object === 'page' ? 'messenger' : 'instagram';
    for (const entry of payload.entry || []) {
      for (const ev of entry.messaging || []) {
        if (!ev.message || ev.message.is_echo) continue;
        const text = ev.message.text || '';
        if (!text) continue;
        out.push({ channel, handle: ev.sender?.id, name: ev.sender?.id, body: text, externalId: ev.message.mid, at: ev.timestamp });
      }
    }
  }
  return out;
}

// Send one reply back through the same channel. Returns a result instead of throwing,
// so a failed send never breaks the inbox: the message is already stored locally.
export async function sendMessage(env, { channel, to, text }) {
  const c = config(env);
  const pick = { whatsapp: c.whatsapp, messenger: c.messenger, instagram: c.instagram }[channel];
  if (!pick || !pick.token) return { ok: false, reason: 'not_connected' };
  const base = 'https://graph.facebook.com/v21.0';
  const url = channel === 'whatsapp' ? `${base}/${pick.phoneId}/messages` : `${base}/${pick.pageId || pick.igId}/messages`;
  const body = channel === 'whatsapp'
    ? { messaging_product: 'whatsapp', to, type: 'text', text: { body: text } }
    : { recipient: { id: to }, messaging_type: 'RESPONSE', message: { text } };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${pick.token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, reason: data?.error?.message || `http ${res.status}` };
    return { ok: true, id: data.message_id || data.messages?.[0]?.id };
  } catch (e) {
    return { ok: false, reason: String(e.message || e) };
  }
}
