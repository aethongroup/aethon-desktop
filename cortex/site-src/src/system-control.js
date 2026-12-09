// CORTEX System Control Center — read-only diagnostics with explicit maintenance actions.
import { t } from './i18n.js';
import { getCoreDiagnostics } from './core.js';
import { getResourceDiagnostics } from './resources.js';
import { getKernelDiagnostics } from './kernel.js';
import { getSecurityDiagnostics } from './security.js';
import { getProcessDiagnostics, pruneTerminatedProcesses } from './processes.js';
import { getMemoryDiagnostics } from './memory.js';
import { getStorageDiagnostics } from './storage.js';
import { createRestorePoint, listRestorePoints, exportBackup, getRecoveryDiagnostics } from './recovery.js';

const safe = (fn) => { try { return fn(); } catch (error) { return { unavailable: true, error: String(error?.message || error).slice(0, 160) }; } };
export function getSystemControlSnapshot() {
  return {
    generatedAt: Date.now(), online: typeof navigator === 'undefined' ? null : !!navigator.onLine,
    core: safe(getCoreDiagnostics), resources: safe(getResourceDiagnostics), kernel: safe(getKernelDiagnostics),
    security: safe(getSecurityDiagnostics), processes: safe(getProcessDiagnostics), memory: safe(getMemoryDiagnostics),
    storage: safe(getStorageDiagnostics), recovery: safe(getRecoveryDiagnostics), restorePoints: safe(listRestorePoints),
  };
}
export function runSystemMaintenance(action) {
  if (action === 'prune-processes') return { ok: true, removed: safe(() => pruneTerminatedProcesses({ keep: 20 })) };
  if (action === 'restore-point') {
    const snapshot = getSystemControlSnapshot();
    return createRestorePoint('System Control Center snapshot', snapshot);
  }
  return { ok: false, reason: 'unsupported-action' };
}
export function createSystemBackup() {
  return exportBackup(getSystemControlSnapshot(), { product: 'CORTEX', purpose: 'system-diagnostics' });
}

export function renderSystemControl(body) {
  const draw = (notice = '') => {
    const data = getSystemControlSnapshot();
    const active = data.processes?.activeCount ?? '—';
    const restoreCount = Array.isArray(data.restorePoints) ? data.restorePoints.length : '—';
    body.innerHTML = `<div class="pad cortex-control">
      <div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div><h2 style="margin:0">${t('System Control Center')}</h2><p class="muted small">${t('CORTEX runtime diagnostics and maintenance')}</p></div><span class="badge">${data.online === null ? t('Status unknown') : data.online ? t('Online') : t('Offline')}</span></div>
      ${notice ? `<p class="muted small" role="status">${notice}</p>` : ''}
      <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px;margin:14px 0">
        <section class="card"><b>${active}</b><div class="muted small">${t('Active processes')}</div></section>
        <section class="card"><b>${restoreCount}</b><div class="muted small">${t('Restore points')}</div></section>
        <section class="card"><b>${data.core?.apps?.length ?? '—'}</b><div class="muted small">${t('Tracked apps')}</div></section>
        <section class="card"><b>${data.core?.errors?.length ?? '—'}</b><div class="muted small">${t('Recent errors')}</div></section>
      </div>
      <h3>${t('Subsystem health')}</h3><div class="list">
        ${[['Core', data.core], ['Resources', data.resources], ['Kernel', data.kernel], ['Security', data.security], ['Processes', data.processes], ['Memory', data.memory], ['Storage', data.storage], ['Recovery', data.recovery]].map(([name, value]) => `<div class="row" style="justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line,rgba(128,128,128,.2))"><span>${t(name)}</span><span class="muted small">${value?.unavailable ? t('Unavailable') : t('Responding')}</span></div>`).join('')}
      </div>
      <h3 style="margin-top:18px">${t('Maintenance')}</h3><div class="row" style="gap:8px;flex-wrap:wrap">
        <button class="cta small" id="cc-refresh">${t('Refresh')}</button><button class="ghost small" id="cc-restore">${t('Create restore point')}</button><button class="ghost small" id="cc-backup">${t('Export diagnostics backup')}</button><button class="ghost small" id="cc-prune">${t('Prune old processes')}</button>
      </div><p class="muted small" style="margin-top:12px">${t('Diagnostics are local to this browser. A diagnostics backup does not include credentials, arbitrary app data, or a full device image.')}</p>
    </div>`;
    body.querySelector('#cc-refresh').onclick = () => draw(t('Diagnostics refreshed.'));
    body.querySelector('#cc-restore').onclick = () => { const result = runSystemMaintenance('restore-point'); draw(result.ok ? t('Restore point created.') : t('Restore point failed: ') + (result.reason || t('unknown error'))); };
    body.querySelector('#cc-prune').onclick = () => { const result = runSystemMaintenance('prune-processes'); draw(t('Maintenance complete. Removed ') + (result.removed ?? 0) + t(' old process records.')); };
    body.querySelector('#cc-backup').onclick = () => {
      const result = createSystemBackup();
      if (!result.ok) { draw(t('Backup failed: ') + result.reason); return; }
      try { const blob = new Blob([result.backup], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `cortex-diagnostics-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); draw(t('Diagnostics backup exported.')); }
      catch { draw(t('Backup created but browser download was unavailable.')); }
    };
  };
  draw();
}
