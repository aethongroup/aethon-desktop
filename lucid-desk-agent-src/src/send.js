'use strict';
// Outbound messages. The words are frozen into a draft and approved by hash:
// if the text changes after approval, the approval is void.
const crypto = require('crypto');

function hashText(text) {
  return crypto.createHash('sha256').update(String(text || ''), 'utf8').digest('hex');
}

function draft(input) {
  const d = {
    id: 'd' + crypto.randomBytes(4).toString('hex'),
    channel: input.channel,
    contact: input.contact,
    text: String(input.text || ''),
    attachments: (input.attachments || []).slice(),
    created_at: new Date().toISOString()
  };
  d.sha256 = hashText(d.text + '\u0000' + d.attachments.join('\u0000'));
  return d;
}

class SendError extends Error {
  constructor(code, message_ar) { super(code + ': ' + message_ar); this.code = code; this.message_ar = message_ar; }
}

// Approval must be for exactly these words and this recipient.
function assertApproved(d, approval) {
  if (!approval) throw new SendError('not_approved', 'مش هبعت قبل ما تشوف الكلام وتوافق.');
  if (approval.draftId !== d.id) throw new SendError('wrong_draft', 'الموافقة دي على مسودة تانية.');
  if (approval.sha256 !== d.sha256) throw new SendError('text_changed', 'الكلام اتغير بعد الموافقة، محتاج تشوفه تاني.');
  return true;
}

// Channel adapters. `compose` is the only one that works with no extra setup:
// it opens the user's own app with the words ready and stops short of sending.
const CHANNELS = {
  compose: {
    sends: false,
    available: () => true,
    // Opens WhatsApp Desktop / Mail with the draft prefilled. The user presses send.
    prepare: async (d, deps) => deps.compose(d)
  },
  telegram: {
    sends: true,
    available: (deps) => Boolean(deps && deps.telegramBotToken),
    // A bot can only DM people who started it, so the contact must carry a chat_id.
    prepare: async (d, deps) => {
      if (!d.contact || !d.contact.telegram_chat_id) {
        throw new SendError('no_chat_id', 'الرقم ده مش متسجل في بوت لوسيد، فمش هقدر أبعتله لوحده.');
      }
      return deps.telegramSend(d.contact.telegram_chat_id, d.text);
    }
  }
};

// Only a channel that really delivers counts as sending. Everything else
// prepares and hands the last press to the user.
function sends(channel) {
  return Boolean(CHANNELS[channel] && CHANNELS[channel].sends);
}

module.exports = { draft, assertApproved, hashText, CHANNELS, SendError, sends };
