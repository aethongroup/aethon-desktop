'use strict';
// Compose-only sending. LUCID prepares the exact approved words in the user's
// own app and stops there: it never presses send, never presses Enter, and never
// claims a message went anywhere. The composer is given an opener, not the
// keyboard, so "it sent something" is not a thing this module can do.

const APP_BY_CHANNEL = { whatsapp: 'WhatsApp', email: 'Mail', mail: 'Mail', telegram: 'Telegram' };

function digitsOf(s) { return String(s || '').replace(/[^\d]/g, ''); }

// A number is used only when the contact actually carries one. Nothing here
// guesses a country code or a missing digit: a wrong number is a message to a
// stranger.
function phoneOf(contact) {
  const c = contact || {};
  const d = digitsOf(c.phone || c.phone_e164 || c.msisdn || '');
  return d.length >= 8 && d.length <= 15 ? d : null;
}

function emailOf(contact) {
  const c = contact || {};
  const a = String(c.email || c.mail || '').trim();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a) ? a : null;
}

function buildRequest(d) {
  const draft = d || {};
  const contact = draft.contact || {};
  const text = String(draft.text || '');
  const files = (draft.attachments || []).slice();
  const contactChannel = String(contact.channel || '').toLowerCase();
  const app = APP_BY_CHANNEL[contactChannel] || null;
  const phone = phoneOf(contact);
  const email = emailOf(contact);
  const base = {
    mode: 'clipboard',
    uri: null,
    app,
    text,
    files,
    // A link can carry words, never a file. Anything attached is his to add.
    manual_attach: files.length > 0,
    // Structural, not decorative: there is no key path in this module at all.
    presses_send: false,
    opens: false,
    why_ar: ''
  };

  if (contactChannel === 'whatsapp' && phone) {
    return Object.assign(base, {
      mode: 'whatsapp',
      opens: true,
      uri: 'whatsapp://send?phone=' + phone + '&text=' + encodeURIComponent(text)
    });
  }
  if ((contactChannel === 'email' || contactChannel === 'mail') && email) {
    return Object.assign(base, {
      mode: 'mailto',
      opens: true,
      uri: 'mailto:' + email + '?body=' + encodeURIComponent(text)
    });
  }
  if (contactChannel === 'whatsapp') {
    return Object.assign(base, {
      why_ar: 'مفيش رقم متسجل لـ' + (contact.name || 'الشخص ده') + '، فهفتح واتساب وأنت تختار الشات.'
    });
  }
  return Object.assign(base, {
    why_ar: 'هحط الكلام في الحافظة وأفتح ' + (app || 'برنامجك') + '.'
  });
}

// The opener is injected so this file stays pure and testable, and so the only
// thing it can ever do to the machine is open something.
function makeComposer(deps) {
  const open = deps && deps.open;
  return async function composeDraft(draft) {
    const req = buildRequest(draft);
    if (!open) {
      return { ok: false, sent: false, prepared: false, reason: 'no_opener', mode: req.mode, app: req.app };
    }
    const r = await open({ mode: req.mode, uri: req.uri, text: req.text, app: req.app, wait_ms: 900 });
    if (!r || r.ok === false) {
      return {
        ok: false,
        sent: false,
        prepared: false,
        mode: req.mode,
        app: req.app,
        reason: (r && r.reason) || 'compose_failed',
        clipboard: Boolean(r && r.clipboard),
        why_ar: req.why_ar
      };
    }
    return {
      ok: true,
      sent: false,
      prepared: true,
      mode: req.mode,
      app: req.app,
      clipboard: Boolean(r.clipboard),
      opened: Boolean(r.opened),
      window: r.foreground || null,
      file_to_attach: req.files[0] || null,
      manual_attach: req.manual_attach,
      why_ar: req.why_ar
    };
  };
}

module.exports = { buildRequest, makeComposer, phoneOf, emailOf, APP_BY_CHANNEL };
