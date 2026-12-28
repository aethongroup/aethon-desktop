// CORTEX v5.84 — the operations centre's surface.
//
// Thin on purpose: the centre has no mapping of its own to do. It hands the three feeds to the engine, which
// asks the four panels and quotes them. What this file adds is the version the page can print and the single
// entry point the panel calls, so the page never reaches into four modules to draw one screen.

import { operationsCentre, queueSummary, OPERATIONS_ENGINE_VERSION } from './operations-engine.js';

export const OPERATIONS_SURFACE_VERSION = '1.0.0';

export function operationsView(approvals, decisions, plans, now) {
  const centre = operationsCentre(approvals, decisions, plans, now);
  return { ...centre, surfaceVersion: OPERATIONS_SURFACE_VERSION };
}

export { queueSummary, OPERATIONS_ENGINE_VERSION };
