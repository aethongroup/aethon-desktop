'use strict';
const test = require('node:test');
const assert = require('node:assert');
const send = require('../src/send');

const contact = { name: 'سارة', channel: 'whatsapp' };

test('approval is bound to the exact words', () => {
  const d = send.draft({ channel: 'compose', contact, text: 'الملف جاهز' });
  assert.ok(send.assertApproved(d, { draftId: d.id, sha256: d.sha256 }));
  assert.throws(() => send.assertApproved(d, null), /not_approved/);
  const changed = send.draft({ channel: 'compose', contact, text: 'الملف جاهز شكرا' });
  assert.throws(() => send.assertApproved(changed, { draftId: d.id, sha256: d.sha256 }), /wrong_draft|text_changed/);
});

test('an approval for one draft cannot send a different one', () => {
  const a = send.draft({ channel: 'compose', contact, text: 'واحد' });
  const b = send.draft({ channel: 'compose', contact, text: 'اتنين' });
  assert.throws(() => send.assertApproved(b, { draftId: a.id, sha256: a.sha256 }), /wrong_draft/);
});
