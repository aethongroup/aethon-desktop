'use strict';
// Slack-style incoming webhook: POST {"text": ...} to a URL. Works with Slack, Mattermost, Discord (/slack suffix) and similar.
const { guardedFetch, statusError } = require('./http');
module.exports = {
  type: 'slack.webhook',
  validate(p) {
    const e = [];
    if (!p.url || typeof p.url !== 'string') e.push('params.url is required (use {{secrets.SLACK_WEBHOOK_URL}})');
    if (p.text === undefined && !p.blocks) e.push('params.text or params.blocks is required');
    return e;
  },
  async run(p, ctx, { signal, allowPrivate }) {
    const payload = { text: p.text === undefined ? '' : String(p.text) };
    if (p.blocks) payload.blocks = p.blocks;
    if (p.username) payload.username = String(p.username);
    if (p.channel) payload.channel = String(p.channel);
    const { res, text } = await guardedFetch(p.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) }, { signal, allowPrivate });
    if (!res.ok) throw statusError(res.status, text.slice(0, 300));
    return { output: { ok: true, status: res.status, response: text.slice(0, 300) } };
  },
};
