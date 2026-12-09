/* Startup timing, measured on the device that is actually running the app.

   Why this exists: the emulator could not answer whether a slow cold start is the renderer or the
   app. It substitutes GPU modes without saying so ("Selected GPU option 'angle_indirect' is not
   valid, switching to 'auto' mode"), the runner has no GPU, and the same APK measured anywhere from
   2.2 s to 5.0 s across three cold starts on one machine. The only measurement that describes the
   phone in someone's hand is the one the phone takes itself, so the app takes it, keeps the last ten
   runs and shows them in About. Nothing leaves the device and nothing needs a console.

   Two numbers, both from navigation start on the same clock the browser uses:
   - shell: the frame where the shell is on screen - the point main.js unhides #root, removes the
     boot class and signals the platform splash, plus the same two frames of grace the splash waits
     for. That is the moment the app is visible, not the moment the page committed.
   - fcp: the browser's own first-contentful-paint.
   If the browser has no paint entries the row says so with nulls rather than a zero that reads like
   an instant start.
*/
const KEY = 'omni.startup';
const KEEP = 10;

function read() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch (e) {
    return [];
  }
}

export function recordStartup() {
  const navs = (performance.getEntriesByType && performance.getEntriesByType('navigation')) || [];
  const nav = navs[0] || null;
  const paints = (performance.getEntriesByName && performance.getEntriesByName('first-contentful-paint')) || [];
  const fcp = paints[0] ? Math.round(paints[0].startTime) : null;
  const meta = document.querySelector('meta[name="build"]');
  const tb = document.getElementById('topbar');
  const row = {
    at: Date.now(),
    build: meta ? meta.content : '',
    shell: Math.round(performance.now()),
    fcp,
    dom: nav && nav.domContentLoadedEventEnd ? Math.round(nav.domContentLoadedEventEnd) : null,
    header: tb ? Math.round(tb.getBoundingClientRect().height) : 0,
    w: window.innerWidth || 0,
    h: window.innerHeight || 0,
    dpr: Math.round((window.devicePixelRatio || 1) * 100) / 100,
    ua: (navigator.userAgent || '').slice(0, 120),
  };
  const list = read();
  list.unshift(row);
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, KEEP)));
  } catch (e) { /* private mode: the numbers stay in this session only */ }
  return row;
}

export function startupHistory() {
  return read();
}
