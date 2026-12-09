'use strict';
// Card assembly. The step list is numbered and visible before anything runs,
// Stop is one word, and the footer is the desktop's own sentence.
const { t } = require('./strings');
const describe = require('./describe');

function planCard(opts) {
  const o = opts || {};
  const lang = o.lang || 'ar';
  return {
    key: 'card.task',
    dir: 'rtl',
    no_truncate: true,
    lang,
    title: t('card.task.title', lang).replace('{instruction}', o.instruction || ''),
    numbered: true,
    steps: (o.steps || []).map((s, i) => ({
      n: i + 1,
      id: s.id,
      label: s.label_ar || s.label,
      detail: s.detail_ar || s.detail || '',
      gated: Boolean(s.gated)
    })),
    status: t('card.action.running', lang),
    actions: {
      start: { key: 'card.action.start', label: t('card.action.start', lang) },
      stop: { key: 'card.action.stop', label: t('card.action.stop', lang), single_word: true }
    },
    foot: t('card.foot', lang)
  };
}

function confirmCard(opts) {
  const o = opts || {};
  const lang = o.lang || 'ar';
  const cons = describe.consequence(o.step || {});
  return {
    key: 'card.confirm',
    dir: 'rtl',
    no_truncate: true,
    lang,
    title: cons.title_ar,
    lines: cons.lines_ar,
    irreversible: cons.irreversible,
    irreversible_text: cons.irreversible_ar,
    // Exactly three answers, so "إلغاء" can never mean two different things on
    // the same card. The specific wording ("أيوه، امسح") is the hint line, not a
    // fourth button.
    action_hint: cons.confirm_label_ar,
    answers: [
      { key: 'card.answer.deny', decision: 'deny', label: t('card.answer.deny', lang) },
      { key: 'card.answer.once', decision: 'once', label: t('card.answer.once', lang) },
      { key: 'card.answer.always', decision: 'always', label: t('card.answer.always', lang) }
    ],
    default_decision: 'deny',
    focus: 'cancel',
    foot: t('card.foot', lang)
  };
}

module.exports = { planCard, confirmCard };
