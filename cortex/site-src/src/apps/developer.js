import { mark } from '../icons.js';
import { t } from '../i18n.js';
import { createDeveloperProject, listDeveloperProjects, deleteDeveloperProject, exportDeveloperProject, getDeveloperEvents, validateAppManifest } from '../developer-platform.js';

export function renderDeveloper(body) {
  let notice = '';
  const draw = () => {
    const projects = listDeveloperProjects();
    body.innerHTML = `<div class="pad"><h2>${mark('tool')} ${t('Developer Studio')}</h2><p class="muted small">${t('Create and manage CORTEX app manifests and starter projects. Project source is not executed by this build.')}</p>${notice ? `<p class="muted small" role="status">${notice}</p>` : ''}
      <section class="card" style="margin:12px 0"><h3>${t('New application')}</h3><div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px"><label>${t('App ID')}<input id="dev-id" maxlength="48" placeholder="my-first-app"></label><label>${t('Display name')}<input id="dev-name" maxlength="80" placeholder="My First App"></label><label>${t('Version')}<input id="dev-version" value="0.1.0"></label><label>${t('Entry file')}<input id="dev-entry" value="src/main.js"></label></div><p class="muted small">${t('Allowed permissions: storage, notifications, network, filesystem')}</p><div class="row" style="gap:8px;flex-wrap:wrap"><button class="cta small" id="dev-create">${t('Create project')}</button><button class="ghost small" id="dev-template">${t('Show manifest example')}</button></div><pre id="dev-example" hidden style="white-space:pre-wrap;overflow-wrap:anywhere"></pre></section>
      <h3>${t('Projects')} (${projects.length})</h3>${projects.length ? projects.map(p => `<section class="card" style="margin:8px 0"><div class="row" style="justify-content:space-between;gap:8px"><b>${escapeHtml(p.manifest.name)}</b><span class="badge">v${escapeHtml(p.manifest.version)}</span></div><p class="muted small">${escapeHtml(p.manifest.id)} · ${escapeHtml(p.manifest.entry)}</p><div class="row" style="gap:8px;flex-wrap:wrap"><button class="ghost small" data-export="${escapeHtml(p.manifest.id)}">${t('Export manifest')}</button><button class="danger small" data-delete="${escapeHtml(p.manifest.id)}">${t('Delete')}</button></div></section>`).join('') : `<p class="muted small">${t('No developer projects yet.')}</p>`}
      <h3>${t('Recent developer events')}</h3>${getDeveloperEvents().slice(0,8).map(e => `<p class="muted small">${escapeHtml(e.action)} · ${escapeHtml(e.id)} · ${new Date(e.at).toLocaleString()}</p>`).join('') || `<p class="muted small">${t('No events yet.')}</p>`}</div>`;
    body.querySelector('#dev-create').onclick = () => {
      const input = { id: body.querySelector('#dev-id').value, name: body.querySelector('#dev-name').value, version: body.querySelector('#dev-version').value, entry: body.querySelector('#dev-entry').value, permissions: [] };
      const check = validateAppManifest({ ...input, permissions: [] });
      if (!check.ok) { notice = `${t('Manifest error')}: ${check.reason}`; draw(); return; }
      const result = createDeveloperProject(input); notice = result.ok ? t('Project {0} created.').replace('{0}', input.id) : `${t('Could not create project')}: ${result.reason}`; draw();
    };
    body.querySelector('#dev-template').onclick = () => { const el = body.querySelector('#dev-example'); el.hidden = !el.hidden; el.textContent = JSON.stringify({ id: 'my-first-app', name: 'My First App', version: '0.1.0', entry: 'src/main.js', permissions: ['storage'] }, null, 2); };
    body.querySelectorAll('[data-delete]').forEach(b => b.onclick = () => { deleteDeveloperProject(b.dataset.delete); notice = t('Deleted {0}.').replace('{0}', b.dataset.delete); draw(); });
    body.querySelectorAll('[data-export]').forEach(b => b.onclick = () => { const result = exportDeveloperProject(b.dataset.export); if (!result.ok) return; downloadJson(result.file, `${b.dataset.export}.cortex-app.json`); notice = t('Exported {0}.').replace('{0}', b.dataset.export); draw(); });
  };
  draw();
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function downloadJson(value, name) { const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
