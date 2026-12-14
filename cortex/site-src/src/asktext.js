// One sheet for the dialogs a WebView refuses to draw.
//
// prompt() inside a WebView returns null without drawing anything, and every caller reads null as "the
// person cancelled" - so a playlist link, a pasted playlist, a publisher name and a publisher email were
// silently impossible to enter on the phone. This is the one replacement: a promise-based sheet built from
// the app's own classes, with a scrim and a blur so it reads as a modal rather than a card on a page, and an
// opaque card so nothing behind can show through its edge.
//
// Resolves with the typed string, or null when the person cancels - Escape, a press outside, or Cancel - so
// every existing "null means no" path stays exactly as it was.
import { t } from './i18n.js';

export function askText(title, value, opts = {}) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;isolation:isolate';
    overlay.style.setProperty('background', 'rgba(6,8,7,.72)', 'important');
    overlay.style.setProperty('backdrop-filter', 'blur(7px)', 'important');
    overlay.style.setProperty('-webkit-backdrop-filter', 'blur(7px)', 'important');

    const card = document.createElement('div');
    card.className = 'card';
    card.style.cssText = 'position:relative;z-index:1;width:100%;max-width:min(92vw,440px);padding:16px;border-radius:16px;border:1px solid rgba(163,230,53,.28);color:#e8eae6;box-shadow:0 24px 70px rgba(0,0,0,.7)';
    card.style.setProperty('background', '#0e100f', 'important');

    const heading = document.createElement('div');
    heading.textContent = title || '';
    heading.style.cssText = 'font-weight:600;margin-bottom:10px';

    const field = opts.multiline ? document.createElement('textarea') : document.createElement('input');
    if (opts.multiline) field.rows = 6; else field.type = 'text';
    field.value = value == null ? '' : String(value);
    field.style.cssText = 'width:100%;box-sizing:border-box;padding:10px;border-radius:10px;border:1px solid rgba(163,230,53,.35);background:#0d0f0e;color:inherit;font:inherit;resize:none';

    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap';
    const cancel = document.createElement('button');
    cancel.className = 'ghost';
    cancel.textContent = t('Cancel');
    const save = document.createElement('button');
    save.className = 'cta';
    save.textContent = t('Save');
    row.append(cancel, save);
    card.append(heading, field, row);
    overlay.append(card);
    document.body.append(overlay);

    const finish = (v) => { document.removeEventListener('keydown', onKey, true); overlay.remove(); resolve(v); };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); finish(null); }
      else if (e.key === 'Enter' && (!opts.multiline || e.ctrlKey || e.metaKey)) { e.preventDefault(); finish(field.value); }
    };
    document.addEventListener('keydown', onKey, true);
    cancel.onclick = () => finish(null);
    save.onclick = () => finish(field.value);
    overlay.onclick = (e) => { if (e.target === overlay) finish(null); };
    // The caret goes to the end rather than selecting the value: a selected field paints the browser's blue
    // in a green and graphite app.
    setTimeout(() => { try { field.focus(); const n = String(field.value ?? '').length; field.setSelectionRange?.(n, n); } catch {} }, 0);
  });
}
