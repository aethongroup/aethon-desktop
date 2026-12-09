import { notify } from './notifs.js';
import { toast } from './iconmenu.js';
import { t, setLang, loadLangIndex, langNames, RTL_LANGS, drainLangFails } from './i18n.js';

export function initLangModal() {
  const modal = document.getElementById('lang-modal');
  modal.addEventListener('click', async (e) => {
    if (e.target === modal || e.target.closest('.lm-close')) { modal.hidden = true; return; }
    const b = e.target.closest('[data-lang]');
    if (b) {
      modal.hidden = true;
      // setLang leaves the current language untouched when the pack cannot be loaded, and the
      // omni:langfail listener above tells the user which one failed.
      await setLang(b.dataset.lang);
    }
  });
  document.addEventListener('omni:lang', () => { if (!modal.hidden) fill(modal); });
  // A language that could not be loaded is said out loud, whether it was chosen from this picker or
  // restored from an earlier session. Nothing here changes the language: the app keeps the one it is
  // already showing, and the stored choice is left alone.
  const say = (code) => {
    // Visible where the user is looking, and kept in the notification centre: the picker used to
    // swallow this, and a language that fails to load has to be said out loud, not logged.
    try { toast(t('Language unavailable') + ' · ' + langNames(code)); } catch {}
    notify({ icon: '\u{1F310}', titleKey: 'Language unavailable', bodyKey: 'This language file could not be loaded. Staying on English.' });
    console.warn('[i18n] language pack failed to load:', code);
  };
  window.addEventListener('omni:langfail', (e) => say(e.detail && e.detail.code));
  for (const code of drainLangFails()) say(code);
}

async function fill(modal) {
  const idx = await loadLangIndex();
  const rv = (idx.reviewed && idx.reviewed.length ? idx.reviewed : ['en', 'ar']);
  const all = [...rv, ...(idx.languages || []).filter(c => !rv.includes(c))];
  // The company set comes from the served index, which the build generates from the packs on disk
  // (tools/guard-lang-index.mjs), so this picker cannot offer a language that has nothing behind it
  // and cannot hide a language that has a pack. It used to be a hard-coded Set in the source, and
  // the two drifted: a language was offered with no pack and picking it silently read English.
  const company = new Set(idx.primary && idx.primary.length ? idx.primary : all);
  const codes = all.filter(c => company.has(c));
  const extra = all.filter(c => !company.has(c));
  const cur = document.documentElement.lang || 'en';
  const rev = (idx.reviewed && idx.reviewed.length ? idx.reviewed : ['en', 'ar']);
  // The notice is its own hand-written block (public/i18n/notice.json), never machine translated.
  // A language without its own block shows the English one.
  let nb = null;
  try { nb = await (await fetch('/i18n/notice.json')).json(); } catch { nb = null; }
  // The note is meta-text about how good the translation is, so reading it in the wrong language is
  // worse than not reading it. A language with no block of its own gets no note at all.
  const own = nb && (nb[cur] || (cur === 'en' ? nb.en : null));
  const noteHtml = own ? `<div class="lm-note">${rev.includes(cur) ? own[0] : own[1]}<br>${own[2] + ' ' + rev.map(c => langNames(c)).join(', ') + '. ' + own[3]}</div>` : '';
  modal.innerHTML = `<div class="lm-card">
    <div class="lm-head"><span>${t('Language')}</span><button class="lm-close">✕</button></div>
    ${noteHtml}
    <div class="lm-grid">${codes.map(c => `
      <button data-lang="${c}" class="lm-item ${c === cur ? 'cur' : ''}">
        <span class="lm-native">${langNames(c)}</span>
        <span class="lm-code">${c}${RTL_LANGS.includes(c) ? ' · RTL' : ''}</span>
      </button>`).join('')}${extra.length ? `<div class="lm-sub">${t('Additional languages')}</div>` + extra.map(c => `
      <button data-lang="${c}" class="lm-item lm-extra ${c === cur ? 'cur' : ''}">
        <span class="lm-native">${langNames(c)}</span>
        <span class="lm-code">${c}${RTL_LANGS.includes(c) ? ' · RTL' : ''}</span>
      </button>`).join('') : ''}</div>
  </div>`;
}

export function openLangModal() {
  const modal = document.getElementById('lang-modal');
  modal.hidden = false;
  fill(modal);
}

// wire the topbar button to fill lazily
const mo = new MutationObserver(() => {
  const m = document.getElementById('lang-modal');
  if (m && !m.hidden && !m.querySelector('.lm-card')) fill(m);
});
document.addEventListener('DOMContentLoaded', () => {
  const m = document.getElementById('lang-modal');
  if (m) mo.observe(m, { attributes: true, attributeFilter: ['hidden'] });
});
if (document.readyState !== 'loading') { const m = document.getElementById('lang-modal'); if (m) mo.observe(m, { attributes: true, attributeFilter: ['hidden'] }); }
