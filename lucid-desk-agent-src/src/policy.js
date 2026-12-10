'use strict';
// Hard limits, enforced in code. Nothing here is advisory: every step passes
// through assertExecutable() before the executor touches the machine.

class PolicyError extends Error {
  constructor(code, message_ar, detail) {
    super(code + ': ' + message_ar);
    this.code = code;
    this.message_ar = message_ar;
    this.detail = detail || null;
  }
}

// Vocabulary that means money is moving. Never runnable, not even with "Always".
const SPEND_PATTERNS = [
  /\bpay\b/i, /\bpayment\b/i, /\bbuy\b/i, /\bpurchase\b/i, /\bcheckout\b/i,
  /\bsubscribe\b/i, /\bdonate\b/i, /ادفع/, /أدفع/, /دفع/, /اشتري/, /أشتري/,
  /اشترى/, /شراء/, /حول فلوس/, /تحويل فلوس/, /اشترك/, /تبرع/, /الدفع/
];
const SECRET_FIELD = /password|passcode|passwd|one[- ]?time code|\bpin\b|كلمة\s*(ال)?(سر|مرور)|الرقم\s*السري|رمز\s*التحقق/i;
const CARD_LIKE = /(?:\d[ -]?){13,19}/;
const OTP_LIKE = /^\d{6}$/;

function matchesAny(text, patterns) {
  const s = String(text || '');
  return patterns.some((p) => p.test(s));
}

// What kind of gate does this step need?
function classify(step, ctx) {
  const c = ctx || {};
  if (step.kind === 'send_message') return 'outbound';
  if (step.kind === 'click') {
    const target = [step.target, step.label, step.element && step.element.name, step.element && step.element.automationId]
      .filter(Boolean).join(' ');
    if (matchesAny(target, SPEND_PATTERNS)) return 'spend';
    return 'low';
  }
  if (step.kind === 'type') {
    const into = step.into || {};
    if (into.isPassword === true) return 'secret';
    if (matchesAny(into.label || '', [SECRET_FIELD])) return 'secret';
    if (matchesAny(step.text || '', SPEND_PATTERNS)) return 'spend';
    return 'low';
  }
  if (step.kind === 'write_file' || step.kind === 'delete_file') {
    return withinWorkspace(step.path, c.workspace) ? 'low' : 'durable';
  }
  if (step.kind === 'sheet_write') {
    // A new sheet inside his workspace is a small thing. Writing over a sheet
    // that already exists destroys the old one, so it always needs a yes.
    const resolved = resolveAgainst(step.path, c.workspace);
    if (resolved && require('fs').existsSync(resolved)) return 'durable';
    return withinWorkspace(resolved, c.workspace) ? 'low' : 'durable';
  }
  if (step.kind === 'open_url') return 'low';
  if (step.kind === 'browser_click') {
    // The accessible name is what the user would be pressing, so that is what
    // gets the money check.
    const target = [step.name, step.url].filter(Boolean).join(' ');
    if (matchesAny(target, SPEND_PATTERNS)) return 'spend';
    return 'low';
  }
  if (step.kind === 'browser_type') {
    if (matchesAny(step.name || '', [SECRET_FIELD])) return 'secret';
    if (matchesAny(step.text || '', SPEND_PATTERNS)) return 'spend';
    return 'low';
  }
  if (step.kind === 'deck_write') {
    // Same rule as a sheet: a new deck in his workspace is small, writing over
    // a deck he already has is not.
    const resolved = resolveAgainst(step.path, c.workspace);
    if (resolved && require('fs').existsSync(resolved)) return 'durable';
    return withinWorkspace(resolved, c.workspace) ? 'low' : 'durable';
  }
  if (step.kind === 'pdf_notes') {
    // Reading a PDF is nothing. Writing the notes file over an older one is not.
    const input = resolveAgainst(step.path, c.workspace);
    if (!withinWorkspace(input, c.workspace)) return 'durable';
    if (step.prepared && step.prepared.exists) return 'durable';
    const out = step.out ? resolveAgainst(step.out, c.workspace) : null;
    if (out && !withinWorkspace(out, c.workspace)) return 'durable';
    return 'low';
  }
  if (step.kind === 'delete_files') return 'durable';
  if (step.kind === 'run_command' || step.kind === 'convert') return 'durable';
  return 'read';
}

// A relative name means "in his workspace", the same rule every write uses.
function resolveAgainst(p, workspace) {
  if (!p) return p;
  const path = require('path');
  const isAbs = path.isAbsolute(p) || /^[a-z]:[\\/]/i.test(p);
  if (isAbs) return p;
  return path.join(workspace || process.cwd(), p);
}

function withinWorkspace(p, workspace) {
  if (!p || !workspace) return false;
  const path = require('path');
  const rel = path.relative(path.resolve(workspace), path.resolve(p));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

// Things no permission can unlock.
function hardDeny(step, ctx) {
  const risk = classify(step, ctx);
  if (risk === 'spend') {
    return new PolicyError('spend_blocked', 'مش بدفع ولا بشتري حاجة. ده مش مسموح نهائي.', { step: step.id });
  }
  if (risk === 'secret') {
    return new PolicyError('secret_blocked', 'مش بكتب باسورد ولا كود تحقق في أي خانة.', { step: step.id });
  }
  if (step.kind === 'type') {
    const t = String(step.text || '');
    if (CARD_LIKE.test(t)) {
      return new PolicyError('card_blocked', 'مش بكتب رقم كارت.', { step: step.id });
    }
    if (OTP_LIKE.test(t.trim()) && (step.into || {}).looksLikeOtp !== false) {
      // 6 digits typed into a focused field is almost always an OTP; ask instead of typing.
      return new PolicyError('otp_blocked', 'مش بكتب كود تحقق. اكتبه انت.', { step: step.id });
    }
  }
  if (step.kind === 'browser_type') {
    const t = String(step.text || '');
    if (CARD_LIKE.test(t)) {
      return new PolicyError('card_blocked', 'مش بكتب رقم كارت.', { step: step.id });
    }
    if (OTP_LIKE.test(t.trim())) {
      return new PolicyError('otp_blocked', 'مش بكتب كود تحقق. اكتبه انت.', { step: step.id });
    }
  }
  if (step.kind === 'run_command') {
    const cmd = String(step.command || '');
    if (/(^|\s)(rm\s+-rf|format\s+[a-z]:|del\s+\/s|del\s+\/q|rd\s+\/s|rmdir\s+\/s|shutdown|diskpart|cipher\s+\/w)(\s|$)/i.test(cmd)) {
      return new PolicyError('destructive_blocked', 'الأمر ده بيمسح أو يقفل الجهاز، مش هنفذه.', { step: step.id });
    }
  }
  return null;
}

// Scope for "Always": the narrowest thing that identifies this action.
function scopeOf(step) {
  if (step.kind === 'send_message') {
    return { kind: 'send_message', channel: step.channel || 'compose', contact: normalizeName(step.contact && step.contact.name) };
  }
  if (step.kind === 'run_command') return { kind: 'run_command', command: String(step.command || '') };
  if (step.kind === 'convert') return { kind: 'convert', path: step.path || '' };
  if (step.kind === 'write_file' || step.kind === 'delete_file') return { kind: step.kind, path: step.path || '' };
  if (step.kind === 'sheet_write') return { kind: 'sheet_write', path: step.path || '' };
  if (step.kind === 'pdf_notes') return { kind: 'pdf_notes', path: step.path || '' };
  if (step.kind === 'deck_write') return { kind: 'deck_write', path: step.path || '' };
  if (step.kind === 'delete_files') return { kind: 'delete_files', path: step.folder || 'downloads' };
  if (step.kind === 'browser_click' || step.kind === 'browser_type') {
    return { kind: step.kind, target: normalizeName(step.name) };
  }
  return { kind: step.kind };
}

function normalizeName(n) {
  return String(n || '').trim().toLowerCase();
}

function scopeKey(scope) {
  return [scope.kind, scope.channel || '', scope.contact || '', scope.command || '', scope.path || '', scope.target || ''].join('|');
}

function needsPermission(step, ctx) {
  const risk = classify(step, ctx);
  return risk === 'outbound' || risk === 'durable';
}

// Throws unless the step may run right now.
function assertExecutable(step, ctx) {
  const deny = hardDeny(step, ctx);
  if (deny) throw deny;
  if (!needsPermission(step, ctx)) return true;
  const grants = (ctx && (typeof ctx.grantsOf === 'function' ? ctx.grantsOf() : ctx.grants)) || [];
  const key = scopeKey(scopeOf(step));
  const hit = grants.find((g) => g.key === key || g.key === step.id);
  if (!hit) {
    throw new PolicyError('permission_required', 'محتاج إذن قبل الخطوة دي.', { step: step.id, scope: scopeOf(step) });
  }
  return true;
}

module.exports = {
  PolicyError,
  classify,
  hardDeny,
  needsPermission,
  scopeOf,
  scopeKey,
  assertExecutable,
  withinWorkspace,
  resolveAgainst,
  SPEND_PATTERNS,
  SECRET_FIELD
};
