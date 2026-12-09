import { t } from '../i18n.js';
import { listDeveloperProjects } from '../developer-platform.js';
import { launchSandboxedApp, listRuntimeSessions, stopRuntimeSession } from '../app-runtime.js';

export function renderRuntime(body, params = {}, context = {}) {
  let activeId = null;
  const draw = () => {
    const projects = listDeveloperProjects();
    const sessions = listRuntimeSessions();
    body.innerHTML = `<div class="pad"><h2>▶️ ${t('App Runtime')}</h2><p class="muted small">${t('Run developer HTML in an isolated, opaque-origin iframe. Scripts are restricted by CSP; host access is limited to the CORTEX bridge.')}</p>
      <section class="card" style="margin:12px 0"><label>${t('Developer project')}<select id="rt-project">${projects.map(p => `<option value="${esc(p.manifest.id)}">${esc(p.manifest.name)} · ${esc(p.manifest.id)}</option>`).join('')}</select></label>
      <label style="display:block;margin-top:10px">${t('HTML source')}<textarea id="rt-source" rows="8" style="width:100%;font-family:monospace" spellcheck="false"><main style="font-family:system-ui;padding:24px"><h1>Hello from CORTEX</h1><p>Your app is running in a sandbox.</p><button id="hello">Test host bridge</button><p id="result"></p></main><script>document.querySelector('#hello').onclick=async()=>{await CORTEX.storage.set('lastRun',new Date().toISOString());document.querySelector('#result').textContent='Saved: '+await CORTEX.storage.get('lastRun');};</script></textarea></label>
      <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px"><button class="cta small" id="rt-run" ${projects.length ? '' : 'disabled'}>${t('Run in sandbox')}</button><button class="ghost small" id="rt-stop" ${activeId ? '' : 'disabled'}>${t('Stop current app')}</button></div><p id="rt-notice" class="muted small" role="status">${projects.length ? t('Ready to launch.') : t('Create a project in Developer Studio first.')}</p></section>
      <h3>${t('Runtime sessions')} (${sessions.length})</h3>${sessions.map(s => `<section class="card" style="margin:8px 0"><b>${esc(s.appId)}</b><span class="badge" style="margin-left:8px">${esc(s.status)}</span><p class="muted small">${esc(s.id)} · ${s.messages} ${t('bridge messages')}</p><button class="ghost small" data-stop="${esc(s.id)}">${t('Stop')}</button></section>`).join('') || `<p class="muted small">${t('No active sessions.')}</p>`}<div id="rt-frame" style="margin-top:12px;min-height:280px"></div></div>`;
    const run = body.querySelector('#rt-run');
    if (run) run.onclick = () => {
      const project = projects.find(p => p.manifest.id === body.querySelector('#rt-project').value);
      if (!project) return;
      const result = launchSandboxedApp(body.querySelector('#rt-frame'), project.manifest, body.querySelector('#rt-source').value, { onSession: s => { activeId = s.id; } });
      body.querySelector('#rt-notice').textContent = result.ok ? `${t('Runtime session')} ${result.id} ${t('starting.')}` : `${t('Launch failed')}: ${result.reason}`;
      if (result.ok) { activeId = result.id; body.querySelector('#rt-stop').disabled = false; }
      drawSessionsOnly();
    };
    const stop = body.querySelector('#rt-stop');
    if (stop) stop.onclick = () => { if (activeId) stopRuntimeSession(activeId); activeId = null; const frame = body.querySelector('#rt-frame'); if (frame) frame.replaceChildren(); if (stop) stop.disabled = true; body.querySelector('#rt-notice').textContent = t('Runtime stopped.'); drawSessionsOnly(); };
    body.querySelectorAll('[data-stop]').forEach(b => b.onclick = () => { stopRuntimeSession(b.dataset.stop); if (activeId === b.dataset.stop) activeId = null; draw(); });
  };
  const drawSessionsOnly = () => {
    const old = body.querySelector('h3'); if (!old) return;
    const sessions = listRuntimeSessions();
    const next = document.createElement('div'); next.innerHTML = `<h3>${t('Runtime sessions')} (${sessions.length})</h3>${sessions.map(s => `<section class="card" style="margin:8px 0"><b>${esc(s.appId)}</b><span class="badge" style="margin-left:8px">${esc(s.status)}</span><p class="muted small">${esc(s.id)} · ${s.messages} ${t('bridge messages')}</p><button class="ghost small" data-stop="${esc(s.id)}">${t('Stop')}</button></section>`).join('') || `<p class="muted small">${t('No active sessions.')}</p>`}`;
    old.replaceWith(next.firstElementChild); const h = body.querySelector('h3'); h?.nextElementSibling?.remove(); while (h?.nextElementSibling?.matches('section.card')) h.nextElementSibling.remove();
    body.querySelectorAll('[data-stop]').forEach(b => b.onclick = () => { stopRuntimeSession(b.dataset.stop); if (activeId === b.dataset.stop) activeId = null; draw(); });
  };
  draw();
  if (context.onCleanup) context.onCleanup(() => { if (activeId) stopRuntimeSession(activeId); });
}
function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])); }
