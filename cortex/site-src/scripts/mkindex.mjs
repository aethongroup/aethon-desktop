// write public/i18n/index.json from the language list
import { writeFileSync } from 'fs';
import { LANGS } from './langs.mjs';
// Hand-written languages. A language joins this list only when every string passes langcheck and its screens were read in it.
const REVIEWED = ['en', 'ar', 'es', 'pt', 'fr', 'de', 'it', 'ru', 'ja', 'ko'];
writeFileSync('public/i18n/index.json', JSON.stringify({ languages: LANGS, reviewed: REVIEWED }, null, 1));
console.log('index written:', LANGS.length, 'languages');
