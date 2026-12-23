
/* THE FALLBACK MARKER COMES OFF WHEN THE SHELL'S OWN SHEET IS ON.
   <html class="shell-pending"> carries the no-stylesheet identity: dark ground, pale text, no aurora
   wallpaper (structure.css scopes it away). The marker is cleared only when app.css has actually applied,
   which is what its --shell-css sentinel answers - the file is one fetch over the network and it can fail
   offline, behind a captive portal, or truncated by a cache. Checked now, again on load, and for a few
   seconds after, because the sheet can land after this module runs. If it never applies, the marker
   stays and the page keeps looking like the product instead of like a lighter one. */
(function clearShellPending() {
  const h = document.documentElement;
  if (!h.classList.contains('shell-pending')) return;
  const applied = () => {
    let v = '';
    try { v = getComputedStyle(h).getPropertyValue('--shell-css').trim(); } catch (e) { v = ''; }
    if (!v) return false;
    h.classList.remove('shell-pending');
    return true;
  };
  if (applied()) return;
  addEventListener('load', applied);
  let n = 0;
  const t = setInterval(() => { if (applied() || ++n > 20) clearInterval(t); }, 150);
})();
import "./guard.js";
import { t, initI18n } from './i18n.js';
import { showWelcome } from './welcome.js';
import { initOta } from './ota.js';
import { store } from './store.js';
import { openApp, closeAllWindows, wm, snapshotWindows, restoreWindows } from './windows.js';
import { renderHome } from './apps/home.js';
import { fillLegalSlots } from './legal.js';
import { renderBrowser } from './apps/browser.js';
import { renderFiles } from './apps/files.js';
import { renderSearch } from './apps/search.js';
import { renderWorld } from './apps/world.js';
import { renderIdentity } from './apps/identity.js';
import { renderCreator } from './apps/creator.js';
import { renderSettings } from './apps/settings.js';
import { renderIptv } from './apps/iptv.js';
import { renderStore } from './apps/store.js';
import { renderAbout } from './apps/about.js';
import { recordStartup } from './startup.js';
import { APPLETS } from './applets.js';
import { initLangModal } from './langmodal.js';
import { initLabelFit, fitLabels } from './labelfit.js';
import { initNotifs, seedDemoNotifs } from './notifs.js';
import { seedStarterContent } from './seed.js';
import { showLock } from './lock.js';
import './gestures.js';
import { initShade } from './shade.js';
import { initTv } from './tv.js';
import { wallCss } from './wallpapers.js';
import { loadWalls } from './mywalls.js';
import { initShare } from './sitepins.js';
import { initDesk } from './desk.js';
import { initRouter, applyRoute } from './router.js';
import { applyUi } from './ui.js';
import { initShell, initLauncher } from './shell.js';
import { loadNativeApps } from './native.js';
import { getCoreDiagnostics, reportCoreError } from './core.js';
import { getResourceDiagnostics, recoverApp, registerAppRecovery } from './resources.js';
import { getKernelDiagnostics } from './kernel.js';
import { getSecurityDiagnostics, revokeAppPermissions, setPermissionApprovalHandler } from './security.js';
import { getProcessDiagnostics, listProcesses, terminateAppProcesses, pruneTerminatedProcesses } from './processes.js';
import { getMemoryDiagnostics } from './memory.js';
import { getStorageDiagnostics } from './storage.js';
import { createRestorePoint, listRestorePoints, restorePoint, deleteRestorePoint, exportBackup, validateBackup, importBackup, getRecoveryDiagnostics } from './recovery.js';
import { getSystemControlSnapshot, runSystemMaintenance, createSystemBackup, renderSystemControl } from './system-control.js';
import { initNetworkManager, getNetworkDiagnostics, flushNetworkQueue, enqueueNetworkJob, cancelNetworkJob } from './network-manager.js';
import { renderNetwork } from './apps/network.js';
import { renderPackages } from './apps/packages.js';
import { listPackageCatalog, listInstalledPackages, checkPackageUpdates, installPackage, updatePackage, uninstallPackage, rollbackPackage, exportPackageState, validatePackageState, importPackageState, getPackageHistory } from './package-manager.js';
import { createDeveloperProject, listDeveloperProjects, deleteDeveloperProject, exportDeveloperProject, validateDeveloperProjectFile, importDeveloperProject, createDeveloperSDK, getDeveloperDiagnostics } from './developer-platform.js';
import { renderDeveloper } from './apps/developer.js';
import { renderRuntime } from './apps/runtime.js';
import { renderMarketplace } from './apps/marketplace.js';
import { renderDeveloperAccounts } from './apps/developer-accounts.js';
import { renderCloudSync } from './apps/cloud-sync.js';
import { getCloudSyncDiagnostics, configureCloudSync, clearCloudConfiguration, cloudSignIn, setCloudAccessToken, clearCloudSession, enqueueCloudChange, syncCloudChanges, registerCloudDevice, listCloudDevices, heartbeatCloudDevice, revokeCloudDevice } from './cloud-sync.js';
import { listDeveloperAccounts, getActiveDeveloperAccount, createDeveloperAccount, updateDeveloperAccount, selectDeveloperAccount, deleteDeveloperAccount, getDeveloperIdentityEvents, getDeveloperIdentityDiagnostics } from './developer-identity.js';
import { submitMarketplaceListing, reviewMarketplaceListing, listMarketplaceListings, listMarketplaceSubmissions, installMarketplaceListing, uninstallMarketplaceListing, rateMarketplaceListing, getMarketplaceRating, getMarketplaceDiagnostics } from './app-marketplace.js';
import { getRuntimeDiagnostics, listRuntimeSessions, stopRuntimeSession, stopAllRuntimeSessions, validateRuntimePayload, launchSandboxedApp } from './app-runtime.js';

/* Apps may carry a shortKey for the home grid, where a long name runs to three lines in a
   four-column phone grid. The grid uses it when present and falls back to nameKey otherwise; the
   window title, search and settings keep the full name. Only the few that need it get one. */
export const APPS = {
  home: { icon: 'home',  nameKey: 'Home',     render: renderHome },
  browser: { icon: 'browser', nameKey: 'Browser',  render: renderBrowser },
  files: { icon: 'files', nameKey: 'Files',    render: renderFiles },
  search: { icon: 'search', nameKey: 'Search',   render: renderSearch },
  world: { icon: 'world', nameKey: 'World',    render: renderWorld },
  identity: { icon: 'identity', nameKey: 'Identity', render: renderIdentity },
  creator: { icon: 'creator', nameKey: 'Creator',  render: renderCreator },
  tv: { icon: 'tv', nameKey: 'TV',       render: renderIptv },
  store: { icon: 'store', nameKey: 'Store',    render: renderStore },
  settings: { icon: 'settings', nameKey: 'Settings', render: renderSettings },
  about: { icon: 'about', nameKey: 'About CORTEX', render: renderAbout },
  system: { icon: 'system', nameKey: 'System Control Center', shortKey: 'System Control', render: renderSystemControl },
  network: { icon: 'network', nameKey: 'Network Manager', render: renderNetwork },
  packages: { icon: 'packages', nameKey: 'Update & Package Manager', shortKey: 'Update Manager', render: renderPackages },
  developer: { icon: 'developer', nameKey: 'Developer Studio', render: renderDeveloper },
  runtime: { icon: 'runtime', nameKey: 'App Runtime', render: renderRuntime },
  marketplace: { icon: 'marketplace', nameKey: 'CORTEX App Marketplace', shortKey: 'CORTEX Market', render: renderMarketplace },
  accounts: { icon: 'accounts', nameKey: 'Developer Accounts', render: renderDeveloperAccounts },
  cloud: { icon: 'cloud', nameKey: 'Cloud Identity & Sync', shortKey: 'Cloud Identity', render: renderCloudSync },
  ...Object.fromEntries(Object.entries(APPLETS).map(([id, a]) => [id, { icon: a.icon, nameKey: a.nameKey, descKey: a.descKey, render: a.render, applet: true }])),
};
window.__omni = window.__omni || {};
window.__omni.APPS = APPS;
window.__omni.core = { diagnostics: getCoreDiagnostics, resources: getResourceDiagnostics, kernel: getKernelDiagnostics, security: getSecurityDiagnostics, processes: getProcessDiagnostics, memory: getMemoryDiagnostics, storage: getStorageDiagnostics, recovery: getRecoveryDiagnostics, createRestorePoint, listRestorePoints, restorePoint, deleteRestorePoint, exportBackup, validateBackup, importBackup, snapshotWindows, restoreWindows, listProcesses, terminateAppProcesses, pruneTerminatedProcesses, revokeAppPermissions, setPermissionApprovalHandler, recoverApp, registerAppRecovery, reportError: reportCoreError, runtime: getRuntimeDiagnostics, runtimeSessions: listRuntimeSessions, stopRuntimeSession, stopAllRuntimeSessions, validateRuntimePayload, launchSandboxedApp, system: getSystemControlSnapshot, systemMaintenance: runSystemMaintenance, createSystemBackup, network: getNetworkDiagnostics, flushNetworkQueue, enqueueNetworkJob, cancelNetworkJob, packages: listInstalledPackages, packageCatalog: listPackageCatalog, checkPackageUpdates, installPackage, updatePackage, uninstallPackage, rollbackPackage, exportPackageState, validatePackageState, importPackageState, packageHistory: getPackageHistory, developer: getDeveloperDiagnostics, developerProjects: listDeveloperProjects, createDeveloperProject, deleteDeveloperProject, exportDeveloperProject, validateDeveloperProjectFile, importDeveloperProject, createDeveloperSDK, identity: getDeveloperIdentityDiagnostics, developerAccounts: listDeveloperAccounts, activeDeveloperAccount: getActiveDeveloperAccount, createDeveloperAccount, updateDeveloperAccount, selectDeveloperAccount, deleteDeveloperAccount, developerIdentityEvents: getDeveloperIdentityEvents, marketplace: getMarketplaceDiagnostics, submitMarketplaceListing, reviewMarketplaceListing, listMarketplaceListings, listMarketplaceSubmissions, installMarketplaceListing, uninstallMarketplaceListing, rateMarketplaceListing, getMarketplaceRating, cloudSync: getCloudSyncDiagnostics, configureCloudSync, clearCloudConfiguration, cloudSignIn, setCloudAccessToken, clearCloudSession, enqueueCloudChange, syncCloudChanges, registerCloudDevice, listCloudDevices, heartbeatCloudDevice, revokeCloudDevice };
window.__omni.t = t;
import { openApp as _openApp } from './windows.js';
window.__omni.wm = { openApp: _openApp };
import * as iconMenu from './iconmenu.js';
window.__omni.iconMenu = iconMenu;

const THEME_ACCENT = { emerald: '#10b981', glass: '#5b8cff', neon: '#c04bff', frost: '#3b6bff', sunset: '#ff7a45', forest: '#2fd48a', ocean: '#2aa8ff', amoled: '#ffffff', sakura: '#ff6fa8', crimson: '#ff2d55', gold: '#ffcf4d', mint: '#2fe0b4', lavender: '#7a5ae0', graphite: '#8a93a8', cyber: '#fff200', desert: '#e0a85a', arctic: '#3a86c8' };
function applyAccent() {
  const a = store.get('accent', null) || THEME_ACCENT[store.get('theme', 'emerald')] || '#10b981';
  document.documentElement.style.setProperty('--accent', a);
}
function applyTheme() { document.body.dataset.theme = store.get('theme', 'emerald'); applyAccent(); }
function applyWallpaper() {
  const w = store.get('wallpaper', 'aurora');
  document.body.dataset.wallpaper = w;
  const css = wallCss(w);
  // While the app is still booting the wallpaper is held back, so the opening screen and the app are
  // one continuous surface instead of a coloured wash followed by the app.
  const booting = document.body.classList.contains('boot');
  let el = document.getElementById('wp');
  if (!booting) {
    if (!el) { el = document.createElement('div'); el.id = 'wp'; document.body.prepend(el); }
    el.style.background = css; el.hidden = !css;
  }
  document.body.classList.toggle('has-wp', !!css && !booting);
  document.body.dataset.icons = store.get('iconShape', 'auto');
  try { if (css && !String(w).startsWith('my:') && css.length < 400000) store.set('wpcss', css); else store.set('wpcss', ''); } catch {}
}

async function boot() {
  // Built-in wallpapers need nothing async: put theme, accent and wallpaper on screen before the language and photo loads.
  applyAccent(); applyTheme(); applyWallpaper();
  await initI18n();
  /* After the language is loaded, before anything paints: this is the wording the shared account
     control will use, and it must be the product's own locale rather than the component's fallback. */
  setAccountStrings();
  await loadWalls();
  applyAccent(); applyWallpaper(); applyTheme(); applyUi();
  window.addEventListener('resize', applyUi);
  document.addEventListener('omni:ui', (e) => { const keep = !!(e.detail && e.detail.keep); applyUi(); if (!keep) closeAllWindows(); renderHome(document.getElementById('screen'), keep); });
  initLangModal();
  const later = (f) => { const run = () => { try { f(); } catch {} }; requestAnimationFrame(() => (window.requestIdleCallback ? requestIdleCallback(run, { timeout: 1200 }) : setTimeout(run, 60))); };
  initTv();
  initDesk();
  initShell();
  initLauncher();
  later(() => { initNotifs(); initShade(); initShare(); });
  // After the app has painted and after the notification shade exists: the app asks for its own update
  // once, silently, and only says something when there is a newer build. Nothing on screen changes until
  // then, and the About card keeps its manual check.
  later(() => { import('./update-launch.js').then(m => m.checkForUpdateAtLaunch()).catch(() => {}); });
  initLabelFit();
  const refreshApps = async () => { await loadNativeApps(); document.dispatchEvent(new CustomEvent('omni:nativeapps')); };
  window.addEventListener('omni-apps-changed', refreshApps);
  window.addEventListener('omni-home', () => {
    ['lang-modal', 'notif-panel', 'start-menu', 'switcher'].forEach(id => { const e = document.getElementById(id); if (e) e.hidden = true; });
    document.querySelector('.nt-sheet')?.remove();
    closeAllWindows(); renderHome(document.getElementById('screen')); fitLabels();
  });
  refreshApps();
  initRouter();
  const root = document.getElementById('root');
  const screen = document.getElementById('screen');
  document.getElementById('tb-home').onclick = () => { closeAllWindows(); renderHome(screen); };
  document.getElementById('tb-full').onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  };
  document.getElementById('tb-apps').onclick = () => document.dispatchEvent(new CustomEvent('omni:start'));
  // No top-bar language button: at phone width it measured 0x0 and could not be clicked, and the
  // home screen already carries the picker (#hs-lang) next to the search box. Settings > Language and
  // the notification shade keep their own routes to the same picker.
  const tick = () => {
    const d = new Date();
    document.getElementById('tb-clock').textContent =
      d.toLocaleTimeString([document.documentElement.lang || 'en'].map(l => l + '-u-nu-latn'), { hour: '2-digit', minute: '2-digit' });
  };
  tick(); setInterval(tick, 20000);
  ((f) => f())(() => {
    root.hidden = false;
    renderHome(screen);
    document.body.classList.remove('boot');   // one screen, then the app: the flat launch colour ends as the app paints
    applyWallpaper();                          // and the wallpaper arrives with the app, not before it
    /* The shell holds the platform splash until this signal, so the hand-over happens on a paint rather
       than on a timer or on a page commit - both of which lifted the splash onto an empty webview and
       produced a black frame between the two screens. Two frames of grace: the first paint is queued,
       the second is committed. */
    if (window.OmniNative && typeof window.OmniNative.pageReady === 'function') {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        try { window.OmniNative.pageReady(); } catch (e) { /* older shell: it reveals on its own timer */ }
      }));
    }
    /* The startup numbers come from the device in the hand. No instrument on a GPU-less runner can
       say whether a slow cold start is the renderer or the app, so the app times itself here - the
       same two frames of grace the platform splash waits for, which is the frame the app is actually
       visible on - and About shows the last ten runs. Nothing leaves the device. */
    requestAnimationFrame(() => requestAnimationFrame(() => {
      try { recordStartup(); } catch (e) { /* a measurement must never interrupt the shell */ }
    }));
    applyRoute();
    const sa = store.get('startApp', 'home');
    if (sa !== 'home' && APPS[sa] && !location.hash && location.pathname === '/') openApp(sa);
    seedStarterContent();
    initOta();
    showWelcome();
    later(seedDemoNotifs);
    showLock();
  });
  // The desktop shell serves this page over file://, and a worker registered there is an origin-wide
  // registration over a protocol with no cache: on the next launch it controls the navigation with an
  // empty cache and the window shows a blank page with no error anywhere. Measured on LUCID's shell, which
  // ships the same fix in 1.10.108: four processes alive, devtools answering, JS running, the document
  // empty, no failed-load line, and the profile's Service Worker database holding the registration.
  // CORTEX registers the same call shape, so it is guarded the same way: only http and https have a cache
  // for the worker to serve from.
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    later(() => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }

  // Unified connectivity diagnostics and bounded in-memory retry queue.
  initNetworkManager(window);

  // Offline indicator in the top bar.
  const off = document.getElementById('tb-offline');
  const syncOnline = () => { if (off) off.hidden = navigator.onLine; };
  window.addEventListener('online', syncOnline);
  window.addEventListener('offline', syncOnline);
  syncOnline();

  // Capture the PWA install prompt; Settings offers the button.
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    window.__omni.installPrompt = e;
    document.dispatchEvent(new CustomEvent('omni:installable'));
  });
  window.addEventListener('appinstalled', () => {
    window.__omni.installPrompt = null;
    store.set('pwaInstalled', true);
    document.dispatchEvent(new CustomEvent('omni:installable'));
  });
}

/* The shared DATUM account control takes its wording from the host, because the component cannot know
   which locale its host is in and a host cannot reach into it. LUCID and PRISM set this; CORTEX did not,
   so the hook did nothing here and the control fell back to its own chain. The component reads it at
   paint, so it is set once at start and again on every language change rather than being captured. */
function setAccountStrings() {
  try { window.DATUM_ACCOUNT_STRINGS = { account: t('Account'), signIn: t('Sign in') }; } catch (e) {}
  /* The component paints once on its own, before this bundle has run, so setting the words is not
     enough: it has to be asked to paint again or the control keeps the fallback it painted first.
     Measured on the served page before this line: the global read {account:"الحساب"} while the button
     still said aria-label="Sign in". refresh() is the component's own re-paint, not a private poke. */
  try { if (window.DatumAccount && window.DatumAccount.refresh) window.DatumAccount.refresh(); } catch (e) {}
}
setAccountStrings();

document.addEventListener('omni:lang', () => {
  setAccountStrings();
  const tl = (id, k) => { const e = document.getElementById(id); if (e) e.title = t(k); };
  tl('tb-home', 'Home'); tl('tb-notif', 'Notifications'); tl('tb-full', 'Fullscreen'); tl('tb-switch', 'Open apps'); tl('tb-apps', 'All apps');
  const off = document.getElementById('tb-offline'); if (off) off.textContent = t('OFFLINE');
  applyAccent(); applyWallpaper();
  closeAllWindows();
  renderHome(document.getElementById('screen'));
});
document.addEventListener('omni:nativeapps', () => { if (!document.querySelector('.window:not(.min)') && document.querySelector('.home.os')) renderHome(document.getElementById('screen')); });
document.addEventListener('omni:accent', applyAccent);
document.addEventListener('omni:theme', applyTheme);
document.addEventListener('omni:wallpaper', applyWallpaper);
window.addEventListener('resize', () => { if (String(store.get('wallpaper', '')).startsWith('my:')) applyWallpaper(); });

boot();
// Every surface that carries a legal slot gets it filled: the home app, the TV landing, a desktop
// style, Settings. Watching the tree covers a surface rendered after this line, which is exactly the
// case that left the links present in the DOM but unreachable on the landing page.
fillLegalSlots();
// Refill only when a slot is actually empty. A blanket observer that re-ran the fill on every DOM
// mutation (and asked the shared DATUM script to draw its row each time) pegged the main thread and
// the page never painted. Guard on the empty slot, and do the work once per frame.
const hasEmptyLegalSlot = () => Array.prototype.some.call(
  document.querySelectorAll('[data-datum-legal]'),
  (s) => !s.childElementCount && !(s.textContent || '').trim());
let legalFillQueued = false;
new MutationObserver(() => {
  if (legalFillQueued || !hasEmptyLegalSlot()) return;
  legalFillQueued = true;
  requestAnimationFrame(() => { legalFillQueued = false; if (hasEmptyLegalSlot()) fillLegalSlots(); });
}).observe(document.body, { childList: true, subtree: true });
// Safety: if boot ever fails before the first render, never leave the app on the flat launch colour.
setTimeout(() => document.body.classList.remove('boot'), 5000);
