import { mark } from '../icons.js';
import { t } from '../i18n.js';
import { listPackageCatalog, listInstalledPackages, checkPackageUpdates, installPackage, updatePackage, uninstallPackage, rollbackPackage, getPackageHistory, exportPackageState } from '../package-manager.js';

export function renderPackages(body) {
  let notice = '';
  const draw = () => {
    const catalog = listPackageCatalog(), installed = listInstalledPackages(), byId = new Map(installed.map(x => [x.id, x]));
    const updates = checkPackageUpdates(); const updateIds = new Set(updates.ok ? updates.updates.map(x => x.id) : []);
    body.innerHTML = `<div class="pad"><h2>${mark('package')} ${t('Update & Package Manager')}</h2><p class="muted small">${t('Manage package records, versions and rollback history')}</p>${notice ? `<p class="muted small" role="status">${notice}</p>` : ''}
      <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:14px 0"><section class="card"><b>${installed.length}</b><div class="muted small">${t('Installed packages')}</div></section><section class="card"><b>${updates.updates?.length || 0}</b><div class="muted small">${t('Available updates')}</div></section><section class="card"><b>${getPackageHistory().length}</b><div class="muted small">${t('Recent actions')}</div></section></div>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="ghost small" id="pm-export">${t('Export package state')}</button><button class="ghost small" id="pm-refresh">${t('Check updates')}</button></div><h3>${t('Built-in catalog')}</h3><div class="list">${catalog.map(p => { const cur = byId.get(p.id); return `<section class="card" style="margin:8px 0"><div class="row" style="justify-content:space-between;gap:8px"><b>${t(p.name)}</b><span class="badge">v${cur?.version || p.version}</span></div><p class="muted small">${t(p.description)}</p><div class="row" style="gap:8px;flex-wrap:wrap">${!cur ? `<button class="cta small" data-install="${p.id}">${t('Install')}</button>` : `<button class="ghost small" data-remove="${p.id}">${t('Remove')}</button>${updateIds.has(p.id) ? `<button class="cta small" data-update="${p.id}">${t('Update to')} ${p.version}</button>` : ''}${cur.previousVersions?.length ? `<button class="ghost small" data-rollback="${p.id}">${t('Rollback')}</button>` : ''}`}</div></section>`; }).join('')}</div>
      <h3>${t('Recent package actions')}</h3><div class="list">${getPackageHistory().slice(0,8).map(x => `<div class="row" style="justify-content:space-between;padding:6px 0"><span>${x.action} · ${x.id}</span><span class="muted small">${new Date(x.at).toLocaleString()}</span></div>`).join('') || `<p class="muted small">${t('No actions yet.')}</p>`}</div>
      <p class="muted small">${t('This release manages trusted built-in package metadata only. It does not download or execute third-party code, and update checks use the bundled catalog.')}</p></div>`;
    body.querySelector('#pm-refresh').onclick = () => { const r = checkPackageUpdates(); notice = r.ok ? `${r.updates.length} ${t('update(s) found.')}` : t('Catalog validation failed.'); draw(); };
    body.querySelector('#pm-export').onclick = () => { const data = exportPackageState(); const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'cortex-package-state.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); notice = t('Package state exported.'); draw(); };
    body.querySelectorAll('[data-install]').forEach(b => b.onclick = () => { const p = catalog.find(x => x.id === b.dataset.install); const r = installPackage(p); notice = r.ok ? `${t(p.name)} ${t('installed.')}` : `${t('Install failed')}: ${r.reason}`; draw(); });
    body.querySelectorAll('[data-remove]').forEach(b => b.onclick = () => { const r = uninstallPackage(b.dataset.remove); notice = r.ok ? t('Package removed.') : `${t('Remove failed')}: ${r.reason}`; draw(); });
    body.querySelectorAll('[data-update]').forEach(b => b.onclick = () => { const p = catalog.find(x => x.id === b.dataset.update); const r = updatePackage(p); notice = r.ok ? `${t(p.name)} ${t('updated.')}` : `${t('Update failed')}: ${r.reason}`; draw(); });
    body.querySelectorAll('[data-rollback]').forEach(b => b.onclick = () => { const r = rollbackPackage(b.dataset.rollback); notice = r.ok ? `${t('Rolled back to')} ${r.package.version}.` : `${t('Rollback failed')}: ${r.reason}`; draw(); });
  };
  draw();
}
