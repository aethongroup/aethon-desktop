// First-run starter content so no app opens empty. Everything is a plain local
// record the user can edit or delete; a marker keeps it from ever running twice.
import { store } from './store.js';
import { t } from './i18n.js';

const MARK = 'seeded.v1';

export function seedStarterContent() {
  if (store.get(MARK, false)) return;
  if (!store.get('notes', []).length) {
    store.set('notes', [{
      text: t('Welcome to CORTEX. This is a sample note: tap Edit to change it, Pin to keep it on top, or Delete to remove it.'),
      time: Date.now(),
      pin: true,
    }]);
  }
  if (!store.get('todos', []).length) {
    store.set('todos', [
      { text: t('Open Settings and pick your language'), done: false, time: Date.now() },
      { text: t('Add a site to the home screen from the Browser'), done: false, time: Date.now() },
      { text: t('Tap the box to finish this sample task'), done: false, time: Date.now() },
    ]);
  }
  const files = store.get('files', null);
  if (!files || files.length <= 1) {
    store.set('files', [
      {
        id: 'seed-readme',
        name: t('Read me') + '.txt',
        folder: false,
        parent: '/',
        content: t('This file was created by CORTEX as a sample. You can edit it, rename it, or delete it.'),
      },
      { id: 'seed-samples', name: t('Samples'), folder: true, parent: '/' },
    ]);
  }
  store.set(MARK, true);
}
