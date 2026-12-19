// CORTEX v5.162.6 — the decision surface over the approval queue.
//
// The auditor portal asks one question of this module: given the approvals this auditor can see, which
// ones deserve a decision first, and what would each choice cost. The reasoning lives in
// decision-engine.js, which is pure and tested on its own; this file is the adapter between that engine
// and the approval rows the portal actually has, plus the record shape the server stores.
//
// It is deliberately as inert as the engine: no DOM, no network, no clock of its own. Every function
// takes the rows and the current time and returns a value, so the arithmetic can be checked in a test
// and nothing here can change an approval. Acting on a report stays in the approval queue, through
// /v1/auditor/approvals/{id}/decision, by a person.
//
// The approvals feed carries created_at, expires_at, a count of approving votes and, since v5.162.6,
// lastVoteAt: the time of the newest vote on that request, read from the vote rows themselves. The
// engine's "last movement" is the newest vote when there is one, because that is the last time anything
// happened to the request. Where there is no vote, creation is genuinely the last movement, so
// created_at is the answer and not an approximation of one. A feed that does not carry the field at all
// (an older server) maps exactly as it did before this release: creation time, conservative.

import {
  buildDecisionSet,
  createDecisionRecord,
  DECISION_ACTIONS,
  DECISION_ENGINE_VERSION,
} from './decision-engine.js';

export const SURFACE_VERSION = '1.1.0';

export const CONFIDENCE_LEVELS = Object.freeze(['high', 'medium', 'low']);
export const SUBJECT_KINDS = Object.freeze(['approval']);
export const MAX_REASON = 500;
const UUID_RE = /^[0-9a-f-]{36}$/i;

/* An approval is a row in the engine's shape. The two statuses that matter are the two the engine reads
   as active: `todo` when nobody has voted, `in_progress` when somebody has, because a request with one
   vote in is not in the same state as one with none. A decided or expired approval maps to the engine's
   terminal states so it can never appear as work to do. */
export function approvalToRow(approval, now) {
  const at = Number.isFinite(now) ? now : Date.now();
  const status = String(approval?.status || 'pending');
  const approvedCount = Number(approval?.approvedCount) || 0;
  const expiresAt = Number(approval?.expiresAt);
  const createdAt = Number(approval?.createdAt);
  /* The newest vote is the last time this request moved. lastVoteAt arrives as a number of milliseconds
     and as null when nobody has voted; 0, a negative or anything non-numeric is treated as absent rather
     than as the epoch, which would make a request look decades stale. */
  const lastVoteAt = Number(approval?.lastVoteAt);
  const movedAt = Number.isFinite(lastVoteAt) && lastVoteAt > 0 ? lastVoteAt : null;
  let engineStatus;
  if (status === 'approved') engineStatus = 'done';
  else if (status === 'rejected' || status === 'expired') engineStatus = 'cancelled';
  else if (expiresAt && expiresAt <= at) engineStatus = 'cancelled';
  else engineStatus = approvedCount > 0 ? 'in_progress' : 'todo';
  return {
    id: String(approval?.id || ''),
    title: [approval?.organizationName, approval?.reportLabel].filter(Boolean).join(' · ') || 'Approval',
    organizationName: approval?.organizationName || 'Organization',
    status: engineStatus,
    priority: 'medium',
    dueAt: Number.isFinite(expiresAt) && expiresAt > 0 ? expiresAt : null,
    createdAt: Number.isFinite(createdAt) && createdAt > 0 ? createdAt : null,
    updatedAt: movedAt !== null ? movedAt : (Number.isFinite(createdAt) && createdAt > 0 ? createdAt : null),
    completedAt: null,
    // Kept beside the engine's fields so a rendered card can name the request it is about.
    approval: {
      id: String(approval?.id || ''),
      organizationName: approval?.organizationName || '',
      reportLabel: approval?.reportLabel || '',
      approvedCount,
      requiredApprovals: Number(approval?.requiredApprovals) || 0,
      expiresAt: Number.isFinite(expiresAt) ? expiresAt : null,
      createdAt: Number.isFinite(createdAt) ? createdAt : null,
    },
  };
}

export function approvalRows(approvals, now) {
  const list = Array.isArray(approvals) ? approvals : [];
  /* Only rows the server could have sent: an id in the shape the record route accepts. A row with any
     other id could be ranked and shown but never recorded, and a card a person cannot act on is worse
     than no card. */
  return list
    .filter((a) => a && typeof a === 'object' && typeof a.id === 'string' && UUID_RE.test(a.id))
    .map((a) => approvalToRow(a, now));
}

/* The engine speaks about task rows, because that is the shape it reads. On this surface those rows are
   approval requests, and a card that says "3 active tasks" beside a queue of requests is the sort of
   small untruth that makes a reader distrust the numbers. The relabel is presentation only: it touches
   the strings a person reads, never a field the calculation uses. */
const RELABEL = [[/\btasks\b/g, 'requests'], [/\btask\b/g, 'request'], [/\bTasks\b/g, 'Requests'], [/\bTask\b/g, 'Request']];
/* The engine's sentences are written for a count, and a queue with exactly one request is common. These
   three fix the singular the engine would otherwise print - "1 active requests fall due" - and nothing
   else: they are anchored on the sentences the engine actually emits, so a later change to its wording
   leaves them inert rather than mangling something new. */
const SINGULAR = [
  [/\b1 (active )?requests\b/g, '1 $1request'],
  [/\b1 active request fall\b/g, '1 active request falls'],
  [/\b1 active request have\b/g, '1 active request has'],
];
export function relabel(text) {
  if (typeof text !== 'string') return text;
  const plural = RELABEL.reduce((out, [re, to]) => out.replace(re, to), text);
  return SINGULAR.reduce((out, [re, to]) => out.replace(re, to), plural);
}
const relabelList = (list) => (Array.isArray(list) ? list.map(relabel) : list);

/* The whole surface in one call: the engine's ranked decisions for the approvals this auditor can see,
   with each decision carrying the approval it is about. Decisions that name no approval are dropped,
   because a card whose subject cannot be decided in the queue is a card a person cannot act on. */
export function decisionSurface(approvals, now) {
  const at = Number.isFinite(now) ? now : Date.now();
  const rows = approvalRows(approvals, at);
  const byId = new Map(rows.map((r) => [r.id, r.approval]));
  const set = buildDecisionSet(rows, at);
  const decisions = (set.decisions || [])
    .filter((d) => Array.isArray(d.taskIds) && d.taskIds.some((id) => byId.has(id)))
    .map((d) => {
      const subjectIds = d.taskIds.filter((id) => byId.has(id));
      const primary = subjectIds[0];
      return {
        ...d,
        title: relabel(d.title),
        reason: relabel(d.reason),
        recommendation: relabel(d.recommendation),
        confidence: d.confidence ? { ...d.confidence, limits: relabelList(d.confidence.limits) } : d.confidence,
        risk: d.risk ? { ...d.risk, sideEffects: relabelList(d.risk.sideEffects) } : d.risk,
        comparison: d.comparison
          ? {
              ...d.comparison,
              basis: relabel(d.comparison.basis),
              expected: relabel(d.comparison.expected),
              best: relabel(d.comparison.best),
              worst: relabel(d.comparison.worst),
              tradeoffs: relabelList(d.comparison.tradeoffs),
            }
          : d.comparison,
        subjectIds,
        subject: byId.get(primary) || null,
      };
    });
  return {
    engineVersion: set.engineVersion || DECISION_ENGINE_VERSION,
    surfaceVersion: SURFACE_VERSION,
    generatedAt: at,
    statement: relabel(set.statement),
    dataQuality: set.dataQuality || null,
    approvalsSeen: rows.length,
    decisions,
  };
}

/* The same validation the server applies, so the portal can refuse an impossible record before it
   travels and a test can hold the two to one rule. It is not a substitute for the server's check: a
   client that skips it still meets the same refusals there. */
export function validateDecisionInput(input, now) {
  const at = Number.isFinite(now) ? now : Date.now();
  const d = input && typeof input === 'object' ? input : {};
  if (!DECISION_ACTIONS.includes(d.action)) return { ok: false, error: 'action' };
  if (!SUBJECT_KINDS.includes(d.subjectKind)) return { ok: false, error: 'subjectKind' };
  if (typeof d.subjectId !== 'string' || !UUID_RE.test(d.subjectId)) return { ok: false, error: 'subjectId' };
  const reason = typeof d.reason === 'string' ? d.reason.trim() : '';
  if (!reason || reason.length > MAX_REASON) return { ok: false, error: 'reason' };
  if (typeof d.score !== 'number' || !Number.isFinite(d.score) || d.score < 0 || d.score > 100) {
    return { ok: false, error: 'score' };
  }
  if (!CONFIDENCE_LEVELS.includes(d.confidence)) return { ok: false, error: 'confidence' };
  const hasDefer = d.deferUntil !== undefined && d.deferUntil !== null;
  if (d.action === 'defer') {
    if (!hasDefer) return { ok: false, error: 'deferUntil' };
    if (typeof d.deferUntil !== 'number' || !Number.isFinite(d.deferUntil) || d.deferUntil <= at) {
      return { ok: false, error: 'deferUntil' };
    }
  } else if (hasDefer) {
    return { ok: false, error: 'deferUntil' };
  }
  return { ok: true, reason };
}

/* The record the server stores, in the shape the trail reads back. The engine's createDecisionRecord
   decides the state; this adds the subject, the auditor's reason and the deferral time, which are about
   the approval rather than about the ranking. `decision` is the engine decision being recorded; a record
   with no engine decision behind it (a manual note) still gets a code and a title rather than nothing. */
export function decisionRecord({ decision, action, reason, confidence, score, deferUntil, subjectId, subjectKind, title }, now, auditorId) {
  const at = Number.isFinite(now) ? now : Date.now();
  const input = { action, subjectKind, subjectId, reason, score, confidence, deferUntil };
  const check = validateDecisionInput(input, at);
  if (!check.ok) throw new Error(`invalid decision: ${check.error}`);
  const source = decision && typeof decision.code === 'string'
    ? decision
    : { code: 'manual', title: title || '', priority: { score }, confidence: { level: confidence, score: 0 }, taskIds: [subjectId] };
  const base = createDecisionRecord(source, action, at, auditorId);
  return {
    ...base,
    reason: check.reason,
    confidence,
    score,
    engineVersion: DECISION_ENGINE_VERSION,
    surfaceVersion: SURFACE_VERSION,
    subject: { kind: subjectKind, id: subjectId, title: title || base.decisionTitle || '' },
    deferUntil: action === 'defer' ? deferUntil : null,
  };
}
