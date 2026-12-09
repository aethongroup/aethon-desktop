// The legal row, wherever a surface shows it.
//
// The privacy policy and the terms are the two links that have to be reachable from the surface a
// person lands on. The slot was only ever filled by the home app's own render, so any surface that
// does not mount the home app - the TV landing, a desktop style - carried an empty row, and the
// links existed but nobody could reach them (parent, 2026-12-08 12:10). This fills every slot,
// whenever it appears.
import { t } from './i18n.js';

export function fillLegalSlots() {
  document.querySelectorAll('[data-datum-legal]').forEach((slot) => {
    if (slot.childElementCount || (slot.textContent || '').trim()) return;
    slot.innerHTML = `<a href="https://datum-legal.pages.dev/cortex/privacy" target="_blank" rel="noopener noreferrer">${t('Privacy')}</a>` +
      `<span class="os-legal-sep" aria-hidden="true">·</span>` +
      `<a href="https://datum-legal.pages.dev/cortex/terms" target="_blank" rel="noopener noreferrer">${t('Terms')}</a>`;
  });
  // The shared DATUM script is the preferred source when it is loaded; ask it too, so a slot it owns
  // keeps its own markup and language handling.
  try { if (window.DatumAccount && typeof window.DatumAccount.legalRow === 'function') window.DatumAccount.legalRow(); } catch (e) {}
}
