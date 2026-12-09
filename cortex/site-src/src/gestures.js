// Edge-swipe back: on the phone UI, drag from the screen edge (the left edge, or the right edge in RTL)
// while an app is open to close it, like the system back gesture. Does nothing on the home screen.
let x0 = null, y0 = 0, edge = false;
const rtl = () => document.documentElement.dir === 'rtl';
document.addEventListener('touchstart', (e) => {
  const t = e.touches[0]; if (!t || e.touches.length > 1) { x0 = null; return; }
  const w = innerWidth, near = rtl() ? w - t.clientX <= 22 : t.clientX <= 22;
  edge = near && document.body.dataset.ui !== 'desktop' && !!document.querySelector('.window.sheet.focus .w-close') && !document.getElementById('lockscreen');
  x0 = edge ? t.clientX : null; y0 = t.clientY;
}, { passive: true });
document.addEventListener('touchend', (e) => {
  if (x0 == null) return; const t = e.changedTouches[0]; const dx = (t.clientX - x0) * (rtl() ? -1 : 1), dy = Math.abs(t.clientY - y0);
  x0 = null; if (dx > 90 && dy < 70) { const b = document.querySelector('.window.sheet.focus .w-close'); if (b) b.click(); }
}, { passive: true });
