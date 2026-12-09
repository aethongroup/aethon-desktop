import { mark } from '../icons.js';
import { t } from '../i18n.js';
import { store } from '../store.js';
import { registerIdentity, netKey, publishWorld } from '../net.js';
import { toast } from '../iconmenu.js';

const AVATARS = ['spark','arena','lab','library','campus','gallery','workshop','site','web','app'];
const avHtml = (a) => (AVATARS.includes(a) ? mark(a) : (a || mark('spark')));

// Identity: a profile with a cortex://user/<handle> address. When the
// network registration succeeds it also exists in the Network directory
// (omniverse-api Worker); the edit key stays on this device.
export function renderIdentity(body, params, api) {
  const draw = () => {
    const user = store.get('identity', null);
    const nk = netKey();
    const global = nk && user && nk.handle === user.handle;
    if (user) {
      body.innerHTML = `
      <div class="pad">
        <div class="id-card">
          <div class="id-avatar">${user.avatar || (user.name || '?').slice(0, 1).toUpperCase()}</div>
          <h2>${user.name}</h2>
          <p class="mono">cortex://user/${user.handle}</p>
          ${global ? `<p class="badge net">${t('NETWORK IDENTITY - listed in the CORTEX directory')}</p>` : `<p class="badge local">${t('LOCAL IDENTITY - this device')}</p>`}
        </div>
        <p class="muted">${global
          ? t('Your identity and published spaces are listed in the early Network directory. The key that controls them stays on this device; full sign-in across devices comes later.')
          : t('This identity lives only in this browser. A shared account with single sign-on across CORTEX services comes with the Identity server milestone.')}</p>
        ${!global ? `<p class="muted small">${t('Listing adds your handle to the shared CORTEX directory so other people can find your cortex:// address. The key that controls it stays on this device.')}</p>` : ''}
        <p class="muted small">${t('Avatar')}</p>
        <div class="row id-avatars">${AVATARS.map(a => `<button class="id-av ${user.avatar === a ? 'cur' : ''}" data-av="${a}">${avHtml(a)}</button>`).join('')}</div>
        <div class="row">
          <button class="ghost" id="id-copy">${t('Copy address')}</button>
          ${!global ? `<button class="cta" id="id-net">${t('List in the Network directory')}</button>` : ''}
          <button class="danger" id="id-del">${t('Delete local identity')}</button>
        </div>
        ${global ? `<p class="muted small">${t('Deleting removes this identity from this device. If you listed it, the directory entry stays.')}</p>` : ''}
      </div>`;
      body.querySelectorAll('[data-av]').forEach(b => b.onclick = () => {
        const cur = store.get('identity', null);
        if (!cur) return;
        cur.avatar = b.dataset.av;
        store.set('identity', cur);
        draw();
      });
      body.querySelector('#id-copy').onclick = () => {
        navigator.clipboard && navigator.clipboard.writeText(`cortex://user/${user.handle}`);
        body.querySelector('#id-copy').textContent = t('Copied');
      };
      const netBtn = body.querySelector('#id-net');
      if (netBtn) netBtn.onclick = async () => {
        netBtn.disabled = true;
        netBtn.textContent = t('Listing…');
        const d = await registerIdentity(user.name, user.handle);
        draw();
        if (!d.ok) toast(t('The directory did not answer. Your identity stays local and you can try again.'));
      };
      body.querySelector('#id-del').onclick = () => {
        store.remove('identity');
        draw();
      };
    } else {
      body.innerHTML = `
      <div class="pad">
        <h2>${t('Create your CORTEX identity')}</h2>
        <p class="muted">${t('One identity for every world and service. In this build it is saved on this device only.')}</p>
        <label>${t('Display name')}<input id="id-name" maxlength="40" placeholder="DATUM Explorer"></label>
        <label>${t('Handle (your cortex:// address)')}<input id="id-handle" maxlength="24" placeholder="explorer"></label>
        <p class="muted small">${t('Avatar')}</p>
        <div class="row id-avatars">${AVATARS.map((a, i) => `<button class="id-av ${i === 0 ? 'cur' : ''}" data-av="${a}">${avHtml(a)}</button>`).join('')}</div>
        <button class="cta" id="id-save">${t('Create identity')}</button>
        <p class="badge local">${t('LOCAL — no server account yet')}</p>
      </div>`;
      let picked = AVATARS[0];
      body.querySelectorAll('[data-av]').forEach(b => b.onclick = () => {
        picked = b.dataset.av;
        body.querySelectorAll('[data-av]').forEach(x => x.classList.toggle('cur', x === b));
      });
      body.querySelector('#id-save').onclick = () => {
        const name = body.querySelector('#id-name').value.trim();
        let handle = body.querySelector('#id-handle').value.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
        if (!name || !handle) {
          body.querySelector('#id-save').textContent = t('Name and handle are required');
          return;
        }
        if (!/^[a-z0-9][a-z0-9_-]{2,23}$/.test(handle)) {
          body.querySelector('#id-save').textContent = t('Handle needs 3 to 24 letters or numbers');
          return;
        }
        // Creating an identity is a local act. Listing it on the shared directory is a separate,
        // named action on the card, so nothing leaves the device without a tap.
        store.set('identity', { name, handle, avatar: picked, created: Date.now() });
        draw();
      };
    }
  };
  draw();
  return draw;
}
