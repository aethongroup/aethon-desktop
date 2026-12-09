import { t } from '../i18n.js';
import { getNetworkDiagnostics, subscribeNetwork, flushNetworkQueue, clearNetworkHistory } from '../network-manager.js';

const EVT_LABEL = {
  'initialized': 'Initialized', 'online': 'Online', 'offline': 'Offline', 'connection-change': 'Connection changed',
  'job-queued': 'Task queued', 'job-completed': 'Task completed', 'job-retry': 'Task retry',
  'job-cancelled': 'Task cancelled', 'job-abandoned': 'Task abandoned', 'job-not-confirmed': 'Task not confirmed',
  'queue-flushed': 'Queue processed', 'queue-full': 'Queue full', 'history-cleared': 'History cleared',
  'already-flushing': 'Already processing', 'duplicate-id': 'Duplicate task', 'invalid-job': 'Invalid task',
  'change': 'Change',
};
export function renderNetwork(body) {
  let disposed = false;
  let unsubscribe = () => {};
  const draw = (notice = '') => {
    if (disposed || !body?.isConnected) return;
    const d = getNetworkDiagnostics();
    const conn = d.connection;
    body.innerHTML = `<div class="pad">
      <div class="row" style="justify-content:space-between;align-items:center;gap:10px"><div><h2 style="margin:0">${t('Network Manager')}</h2><p class="muted small">${t('Connectivity, connection hints and deferred tasks')}</p></div><span class="badge">${d.online === null ? t('Unknown') : d.online ? t('Online') : t('Offline')}</span></div>
      ${notice ? `<p class="muted small" role="status">${notice}</p>` : ''}
      <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:14px 0">
        <section class="card"><b>${d.online === null ? '—' : d.online ? t('Connected') : t('Disconnected')}</b><div class="muted small">${t('Browser status')}</div></section>
        <section class="card"><b>${d.queuedJobs}</b><div class="muted small">${t('Queued tasks')}</div></section>
        <section class="card"><b>${conn?.effectiveType || t('Unavailable')}</b><div class="muted small">${t('Effective type')}</div></section>
        <section class="card"><b>${conn?.rtt == null ? '—' : `${conn.rtt} ms`}</b><div class="muted small">${t('Estimated RTT')}</div></section>
      </div>
      <p class="muted small">${t('Connection speed and RTT are browser-provided estimates, not an internet speed test. Queue tasks exist only while this page remains open.')}</p>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="cta small" id="nm-flush" ${d.online === false || !d.queuedJobs ? 'disabled' : ''}>${t('Retry queued tasks')}</button><button class="ghost small" id="nm-clear">${t('Clear event history')}</button></div>
      <h3 style="margin-top:18px">${t('Recent network events')}</h3>
      <div class="list">${d.history.length ? d.history.map(e => `<div class="row" style="justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--line,rgba(128,128,128,.2))"><span>${t(EVT_LABEL[e.type] || e.type)}${e.jobId ? ` · ${e.jobId}` : ''}</span><span class="muted small">${new Date(e.at).toLocaleTimeString()}</span></div>`).join('') : `<p class="muted small">${t('No events recorded.')}</p>`}</div>
    </div>`;
    body.querySelector('#nm-flush').onclick = async () => { const r = await flushNetworkQueue(); draw(r.ok ? `${t('Queue processed')}: ${r.completed} ${t('completed')}, ${r.failed} ${t('failed')}.` : `${t('Retry unavailable')}: ${r.reason}.`); };
    body.querySelector('#nm-clear').onclick = () => { clearNetworkHistory(); draw(t('Event history cleared.')); };
  };
  draw();
  unsubscribe = subscribeNetwork(() => draw());
  return () => { disposed = true; unsubscribe(); };
}
