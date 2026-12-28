// CORTEX v5.162.36 — predictive risk over the approval queue.
//
// The auditor portal asks one more question of this module than it asked of the decision surface:
// given the requests this auditor can see and the decisions this auditor has recorded, which requests
// are likely to expire before anyone decides them, and why. The reasoning lives in risk-forecast.js,
// which is pure and tested on its own; this file is the adapter between that engine and the two feeds
// the portal already reads.
//
// Two mappings, and both are stated on the screen rather than buried here:
//
//   - An approval request is a row with a deadline: its expiry. A request already decided or already
//     expired is terminal and never enters the queue, because "at risk of expiring" is not a thing
//     that can be true of a request that has already expired.
//   - A decision this auditor recorded is the completion event for the pace. It is the only completion
//     this page can observe, and it is this auditor's own: a recorded decision is a statement of
//     intent, not a vote, and it does not move the request. The panel says so, and the engine's
//     sentences are relabelled so a reader is never told that "tasks were completed".
//
// It is as inert as the engine: no DOM, no network, no clock of its own. Every function takes the
// feeds and the current time and returns a value, so the arithmetic can be checked in a test. Acting
// on a request stays in the approval queue, through /v1/auditor/approvals/{id}/decision, by a person.

import { buildRiskForecast, RISK_FORECAST_VERSION, RISK_THRESHOLDS } from './risk-forecast.js';
import { approvalRows, relabel as relabelTasks } from './decision-surface.js';
import { countOf } from './plural.js';

export const RISK_SURFACE_VERSION = '1.0.0';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const UUID_RE = /^[0-9a-f-]{36}$/i;

/* The engine writes about tasks, and about work being completed. On this surface a task is a request
   and a completion is a decision the auditor recorded, so the two words are replaced. Phrase first,
   word second: replacing "completed" before "completed tasks" would produce "recorded requests",
   which is a different and false claim. */
const WORDING = [
  ['completed tasks', 'recorded decisions'],
  ['Completed tasks', 'Recorded decisions'],
  ['completed task(s)', 'recorded decision(s)'],
  ['completed task', 'recorded decision'],
  ['Completed task', 'Recorded task'],
  ['No completed', 'No recorded'],
  ['no completed', 'no recorded'],
  ['completions', 'recorded decisions'],
  ['Completions', 'Recorded decisions'],
  ['completion timestamps', 'decision timestamps'],
  ['completion pace', 'decision pace'],
  ['Completion pace', 'Decision pace'],
  ['completion', 'decision recording'],
  ['Completion', 'Decision recording'],
];
export function relabel(text) {
  if (typeof text !== 'string') return text;
  let out = text;
  for (const [from, to] of WORDING) out = out.split(from).join(to);
  /* The engine writes "1 task(s)" because it is written for counts. Once the noun is a request the
     singular is worth getting right: "1 request(s) must clear" reads like a machine talking. */
  /* The engine writes "1 task(s)" and "0.1 week(s)" because it is written for counts. Once the nouns
     are a person's, the count and the noun have to agree: "1 request", "2 requests", "0.1 weeks". */
  const pluralised = relabelTasks(out).replace(/(\d+(?:\.\d+)?) (request|decision|week)\(s\)/g, (m, n, word) => `${n} ${n === '1' ? word : word + 's'}`);
  /* A machine's date in a sentence a person reads. "2026-12-29" becomes "29 Dec"; anything that needs
     the exact date has it in the details, and the panel never prints an ISO string in prose. */
  /* A month table rather than a Date: this module has no clock, and a test forbids one. Formatting an
     explicit calendar date needs no clock. */
  return pluralised.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m, y, mo, d) => {
    const month = MONTHS[Number(mo) - 1];
    return month ? `${Number(d)} ${month}` : m;
  });
}
const relabelList = (list) => (Array.isArray(list) ? list.map(relabel) : list);

/* A recorded decision is a completion event and nothing else here: the trail carries when it was
   recorded and which request it was about, and no due date of its own, so it can contribute to the
   pace without ever joining the queue. A record with no usable time, or a time in the future, is not
   an observed completion and is dropped rather than counted at the epoch or ahead of now. */
export function decisionToRow(record, now) {
  const at = Number.isFinite(now) ? now : Date.now();
  const id = record && typeof record.id === 'string' ? record.id : '';
  if (!UUID_RE.test(id)) return null;
  const recordedAt = Number(record.recordedAt);
  if (!Number.isFinite(recordedAt) || recordedAt <= 0 || recordedAt > at) return null;
  const subjectTitle = record && record.subject && typeof record.subject.title === 'string' ? record.subject.title : '';
  return {
    id,
    title: subjectTitle || 'Recorded decision',
    organizationName: '',
    status: 'done',
    priority: 'medium',
    dueAt: null,
    /* A decision is one event: it has no earlier moment than the one it was recorded at. Carrying that
       time as its creation as well is what lets a plan written afterwards measure the pace it was
       written against, and it claims nothing that did not happen. */
    createdAt: recordedAt,
    updatedAt: recordedAt,
    completedAt: recordedAt,
  };
}

export function decisionRows(decisions, now) {
  const list = Array.isArray(decisions) ? decisions : [];
  const at = Number.isFinite(now) ? now : Date.now();
  const out = [];
  for (const d of list) {
    const row = decisionToRow(d, at);
    if (row) out.push(row);
  }
  return out;
}

/* The whole surface in one call. `requests` is the ranked forecast for the queue this auditor can see;
   a forecast that names no request in that queue is dropped, because a card a person cannot find in
   the queue is a card they cannot act on. Patterns and warnings keep their portfolio-level entries
   (an empty id list is a statement about the queue, not about one request) and lose the ones that name
   work outside it. */
export function riskSurface(approvals, decisions, now) {
  const at = Number.isFinite(now) ? now : Date.now();
  const queue = approvalRows(approvals, at);
  const done = decisionRows(decisions, at);
  const forecast = buildRiskForecast([...queue, ...done], at);
  const byId = new Map(queue.map((r) => [r.id, r.approval]));

  const requests = (forecast.tasks || [])
    .filter((t) => byId.has(t.id))
    .map((t) => ({
      ...t,
      title: relabel(t.title),
      drivers: relabelList(t.drivers),
      subject: byId.get(t.id) || null,
    }));

  const keepIds = (ids) => (Array.isArray(ids) ? ids.filter((id) => byId.has(id)) : []);
  const patterns = (forecast.patterns || [])
    .map((p) => ({ ...p, label: relabel(p.label), evidence: relabel(p.evidence), taskIds: keepIds(p.taskIds), affected: keepIds(p.taskIds).length }))
    .filter((p) => p.taskIds.length > 0 || (Array.isArray(p.taskIds) && p.affected === 0 && p.code === 'throughput_slowdown'));
  const warnings = (forecast.warnings || [])
    .map((w) => ({ ...w, message: relabel(w.message), trigger: relabel(w.trigger), taskIds: keepIds(w.taskIds) }))
    .filter((w) => w.taskIds.length > 0 || w.code === 'throughput_slowdown' || w.code === 'forecast_pressure' || w.code === 'no_recent_completions' || w.code === 'deadline_pileup');

  const atRisk = requests.filter((t) => t.pLate !== null && t.pLate >= RISK_THRESHOLDS.lateThreshold).length;
  /* What distinguishes one request from another here is the time available against the pace, not a
     probability that saturates at 100% once the queue is short. The headline says the one thing that is
     true of the whole queue; the rows carry the differences. */
  const dated = requests.filter((t) => t.weeksAvailable !== undefined && t.weeksAvailable !== null);
  const soonest = dated.length ? Math.min(...dated.map((t) => t.weeksAvailable)) : null;
  /* The sentence leads with the count, because the count is what an auditor is looking for: how many requests,
     and how many of them are in trouble. "None of the 1 open request looks likely" is grammatical and still
     reads like a machine; "1 open request, not likely to expire" reads like a person. */
  const open = countOf(requests.length, 'open request', 'open requests');
  const headline = !queue.length
    ? 'No request is visible, so there is nothing to forecast.'
    : !requests.length
      ? 'No open request carries an expiry, so no request can be forecast.'
      : atRisk === 0
        ? `${open}, none of them likely to expire undecided at the pace measured.`
        : atRisk === requests.length
          ? (requests.length === 1
            ? `${open}, due to expire sooner than the pace measured can reach it.`
            : `${open}, all of them due to expire sooner than the pace measured can reach them.`)
          : `${open}, ${atRisk} of them likely to expire undecided at the pace measured.`;
  const limits = [
    'The pace is measured from the decisions you recorded in this panel, not from organization-wide voting. A recorded decision is a statement of intent, not a vote.',
    ...((forecast.dataQuality && forecast.dataQuality.limits) || []).map(relabel),
  ];
  const gaps = ((forecast.dataQuality && forecast.dataQuality.gaps) || []).map(relabel);

  return {
    engineVersion: forecast.engineVersion || RISK_FORECAST_VERSION,
    surfaceVersion: RISK_SURFACE_VERSION,
    generatedAt: at,
    statement:
      'Advisory only. Every number below is derived from the requests visible to this signed-in auditor and the decisions that auditor recorded; nothing here changes a request, casts a vote or decides a report.',
    confidence: forecast.confidence,
    headline,
    soonestWeeks: soonest === null ? null : Math.round(soonest * 100) / 100,
    pace: { ...forecast.pace, reason: relabel(forecast.pace && forecast.pace.reason) },
    counts: {
      requests: (forecast.counts && Number.isFinite(forecast.counts.active)) ? forecast.counts.active : queue.length,
      dated: requests.length,
      atRisk,
      patterns: patterns.length,
      warnings: warnings.length,
    },
    horizons: (forecast.horizons || []).map((h) => ({ ...h })),
    requests,
    patterns,
    warnings,
    limits,
    gaps,
    requestsSeen: queue.length,
    decisionsSeen: done.length,
  };
}
