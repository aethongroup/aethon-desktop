// Bridge to the Android launcher shell (window.OmniNative), when running inside the APK.
// Contract (Sentrix OmniNative 1.4.x): listApps() JSON [{package,label,system}], getIcon(pkg,size) data URL,
// launch/appInfo/uninstall/openHomeSettings, events omni-apps-changed and omni-home. Everything degrades to "no phone apps" in a browser.
let apps = [];
let ready = false;

export function hasNative() {
  const n = window.OmniNative;
  return !!(n && typeof n.listApps === 'function');
}
function iconSrc(i) {
  if (!i) return '';
  return /^(data:|https?:|blob:)/.test(i) ? i : 'data:image/png;base64,' + i;
}
export async function loadNativeApps() {
  if (!hasNative()) { apps = []; ready = true; return apps; }
  try {
    let r = window.OmniNative.listApps();
    if (r && typeof r.then === 'function') r = await r;
    if (typeof r === 'string') r = JSON.parse(r);
    apps = (Array.isArray(r) ? r : [])
      .map(a => ({ pkg: String((a && (a.package || a.pkg)) || ''), label: String((a && a.label) || (a && (a.package || a.pkg)) || ''), icon: iconSrc(a && a.icon), system: !!(a && a.system) }))
      .filter(a => a.pkg && a.pkg !== 'com.aethon.omniverse')
      .sort((a, b) => a.label.localeCompare(b.label));
  } catch { apps = []; }
  ready = true;
  return apps;
}
export function nativeApps() { return apps; }
export function nativeReady() { return ready; }
export function launchNative(pkg) { try { const r = JSON.parse(localStorage.getItem('omni.recentApps') || '[]').filter(x => x.id !== 'pkg:' + pkg); r.unshift({ id: 'pkg:' + pkg, kind: 'pkg', ref: pkg, t: Date.now() }); localStorage.setItem('omni.recentApps', JSON.stringify(r.slice(0, 8))); } catch {} try { window.OmniNative.launch(pkg); } catch {} }
const iconCache = new Map();
export function nativeIcon(pkg) {
  if (iconCache.has(pkg)) return iconCache.get(pkg);
  let v = '';
  try { v = iconSrc(window.OmniNative.getIcon(pkg, 128)); } catch {}
  iconCache.set(pkg, v);
  return v;
}
export function uninstallNative(pkg) { try { window.OmniNative.uninstall(pkg); } catch {} }
export function openHomeSettings() { try { return window.OmniNative.openHomeSettings(); } catch { return false; } }
export function isLauncherShell() { try { return !!window.OmniNative.isLauncher(); } catch { return false; } }
export function appInfoNative(pkg) { try { window.OmniNative.appInfo(pkg); } catch {} }
export function filterNative(q) {
  const s = q.trim().toLowerCase();
  if (!s) return [];
  return apps.filter(a => a.label.toLowerCase().includes(s) || a.pkg.toLowerCase().includes(s)).slice(0, 12);
}
export function pinned() { try { const a = JSON.parse(localStorage.getItem('omni:pinned') || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } }
export function setPinned(a) { try { localStorage.setItem('omni:pinned', JSON.stringify(a)); } catch {} document.dispatchEvent(new CustomEvent('omni:pins')); }
export function nativeTile(a) {
  const img = `<span class="nt-fallback">${a.label.slice(0, 1).toUpperCase().replace(/[<>&"]/g, '')}</span>`;
  return `<button class="app-icon native" data-pkg="${a.pkg}"><span class="itile nt">${img}</span><span class="ai-name"></span></button>`;
}
// Fill labels with textContent (labels come from other apps: never inject as HTML), wire tap + long press.
let io = null;
function lazyIcon(b, a) {
  const host = b.querySelector('.itile');
  const apply = () => { const src = a.icon || nativeIcon(a.pkg); if (src) host.innerHTML = `<img src="${src}" alt="" decoding="async">`; };
  if (a.icon || iconCache.has(a.pkg)) return apply();
  if (!('IntersectionObserver' in window)) return apply();
  if (!io) io = new IntersectionObserver((es) => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); e.target.__apply && e.target.__apply(); } }), { rootMargin: '200px' });
  b.__apply = apply; io.observe(b);
}
export function wireNative(root, onChange, opts) {
  const custom = opts && opts.custom;
  root.querySelectorAll('.app-icon.native').forEach(b => {
    const a = apps.find(x => x.pkg === b.dataset.pkg);
    if (!a) return;
    b.querySelector('.ai-name').textContent = a.label;
    lazyIcon(b, a);
    if (custom && b.closest(custom)) return;
    let timer = null, long = false;
    const start = () => { long = false; timer = setTimeout(() => { long = true; sheet(a, b); }, 550); };
    const end = () => clearTimeout(timer);
    b.addEventListener('pointerdown', start);
    b.addEventListener('pointerup', end); b.addEventListener('pointerleave', end); b.addEventListener('pointercancel', end);
    b.addEventListener('contextmenu', (e) => { e.preventDefault(); });
    b.addEventListener('click', () => { if (!long) launchNative(a.pkg); });
  });
}
// v5.1: the same launcher-style menu as the home icons, with the real Android intents where the
// shell provides them (appInfo, uninstall) and Add/Remove from home. Share is not offered for a
// phone app: there is no store link we can honestly hand out.
export function sheet(a, anchor) {
  const { t } = window.__omni;
  const { openIconMenu, openAppInfo, buildLabel } = window.__omni.iconMenu;
  const isPin = pinned().includes(a.pkg);
  const name = a.label || a.pkg;
  const icon = `<span class="nt-fallback">${String(name).slice(0, 1).toUpperCase().replace(/[<>&"]/g, '')}</span>`;
  openIconMenu(anchor, [
    { a: 'open', icon: 'open', label: t('Open'), run: () => launchNative(a.pkg) },
    { a: 'info', icon: 'info', label: t('App info'), run: () => openAppInfo({ name, iconHtml: icon, kind: t('Phone app'), desc: '',
      rows: [[t('Package'), a.pkg], [t('Version'), buildLabel()]],
      actions: [
        { a: 'open', label: t('Open'), kind: 'cta', run: () => launchNative(a.pkg) },
        { a: 'sysinfo', label: t('System app info'), run: () => appInfoNative(a.pkg) },
      ] }) },
    { sep: true },
    { a: 'pin', icon: isPin ? 'hide' : 'show', label: isPin ? t('Remove from home') : t('Add to home'), run: () => setPinned(isPin ? pinned().filter(x => x !== a.pkg) : [...pinned(), a.pkg]) },
    { sep: true },
    { a: 'sysinfo', icon: 'info', label: t('System app info'), run: () => appInfoNative(a.pkg) },
    { a: 'un', icon: 'trash', danger: true, label: t('Uninstall'), run: () => uninstallNative(a.pkg) },
  ]);
}

// Device storage (optional OmniNative methods, v1.6+).
// Saving a file the page built. In a browser this is the usual a[download]. In the phone shell it cannot be:
// a WebView never hands a blob: URL to DownloadListener, so a[download] there writes nothing at all and the
// person gets a button that does nothing. When the shell offers saveBase64 the bytes go through it instead,
// and it writes them into the phone's Downloads folder through MediaStore. The browser path stays exactly as
// it was, and the branch only exists when the bridge does, so an older APK keeps working unchanged.
export function canSaveFile() { const n = window.OmniNative; return !!(n && typeof n.saveBase64 === 'function'); }
export async function saveFile(blob, name) {
  if (canSaveFile()) {
    try {
      const b64 = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result || '').replace(/^data:[^,]*,/, ''));
        r.onerror = rej;
        r.readAsDataURL(blob);
      });
      if (window.OmniNative.saveBase64(name, (blob && blob.type) || 'application/octet-stream', b64) === true) return true;
    } catch {}
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch { return false; }
}
export function hasFilesApi() { const n = window.OmniNative; return !!(n && typeof n.listDir === 'function'); }
export function filesAccess() { try { return !!window.OmniNative.hasAllFilesAccess(); } catch { return false; } }
export function requestFilesAccess() { try { return window.OmniNative.requestAllFilesAccess(); } catch { return false; } }
export function storageRoot() { try { return window.OmniNative.storageRoot() || '/storage/emulated/0'; } catch { return '/storage/emulated/0'; } }
export function listDir(path) {
  try {
    const r = window.OmniNative.listDir(path || '');
    if (!r) return null; // empty string = access not granted
    const a = typeof r === 'string' ? JSON.parse(r) : r;
    return Array.isArray(a) ? a : null;
  } catch { return null; }
}
