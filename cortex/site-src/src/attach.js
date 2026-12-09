import { t } from './i18n.js';

// Compact attach control + file chips, shared by every picker in CORTEX
// (Files import, TV playlist, Settings photos and bookmarks).
export const CLIP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5l-8.6 8.6a5.5 5.5 0 01-7.8-7.8l8.6-8.6a3.7 3.7 0 015.2 5.2l-8.6 8.6a1.85 1.85 0 01-2.6-2.6l7.9-7.9"/></svg>';
export const PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

export function attachBtn({ id, label, accept = '', multiple = false, icon = 'clip', cls = '', title = '' }) {
  const ic = icon === 'plus' ? PLUS : CLIP;
  return `<label class="at-btn ${cls}"${title ? ` title="${title}"` : ''}>${ic}<span>${label}</span><input type="file" id="${id}"${accept ? ` accept="${accept}"` : ''}${multiple ? ' multiple' : ''}></label>`;
}

const EXT = {
  jpg: 'IMG', jpeg: 'IMG', png: 'IMG', webp: 'IMG', gif: 'IMG', heic: 'IMG', svg: 'IMG', bmp: 'IMG',
  pdf: 'PDF', txt: 'TXT', md: 'TXT', json: 'JSON', csv: 'CSV', html: 'HTML', htm: 'HTML',
  m3u: 'M3U', m3u8: 'M3U', mp3: 'AUD', wav: 'AUD', m4a: 'AUD', ogg: 'AUD',
  mp4: 'VID', mkv: 'VID', webm: 'VID', mov: 'VID', zip: 'ZIP', apk: 'APK',
  doc: 'DOC', docx: 'DOC', xls: 'XLS', xlsx: 'XLS', ppt: 'PPT', pptx: 'PPT',
};
export function badgeOf(name = '', type = '') {
  const ext = (String(name).split('.').pop() || '').toLowerCase();
  if (EXT[ext]) return EXT[ext];
  if (/^image\//.test(type)) return 'IMG';
  if (/^audio\//.test(type)) return 'AUD';
  if (/^video\//.test(type)) return 'VID';
  return (ext || 'FILE').toUpperCase().slice(0, 4);
}
export function sizeOf(n) {
  if (n == null || !isFinite(n)) return '';
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
  return (n / 1048576).toFixed(1) + ' MB';
}
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// A row of small file chips that fades away on its own.
export function showChips(host, files, opts = {}) {
  if (!host) return;
  const list = [...(files || [])].filter(Boolean);
  if (!list.length) return;
  dropUrls(host);
  const urls = [];
  host.innerHTML = list.slice(0, 6).map(f => {
    let src = f.__url || '';
    if (!src && /^image\//.test(f.type || '')) {
      try { src = URL.createObjectURL(f); urls.push(src); } catch {}
    }
    const thumb = src ? `<img class="at-th" src="${src}" alt="">` : `<span class="at-th">${badgeOf(f.name, f.type)}</span>`;
    return `<span class="at-chip">${thumb}<b>${esc(f.name || '')}</b>${f.size ? `<i>${sizeOf(f.size)}</i>` : ''}</span>`;
  }).join('') + (list.length > 6 ? `<span class="at-chip"><b>+${list.length - 6}</b></span>` : '');
  host.__urls = urls;
  host.classList.remove('at-out');
  clearTimeout(host.__t);
  host.__t = setTimeout(() => { host.classList.add('at-out'); dropUrls(host, opts.ms || 6000); }, opts.ms || 6000);
}
function dropUrls(host, delay = 0) {
  const u = host && host.__urls;
  if (!u || !u.length) return;
  host.__urls = [];
  const kill = () => u.forEach(x => { try { URL.revokeObjectURL(x); } catch {} });
  delay ? setTimeout(kill, delay) : kill();
}
export function clearChips(host) {
  if (!host) return;
  clearTimeout(host.__t); host.classList.remove('at-out'); host.innerHTML = ''; dropUrls(host);
}
