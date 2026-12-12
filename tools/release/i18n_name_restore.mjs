/* i18n_name_restore.mjs - Restore the hand-written/translated sentence for the three Code Canvas keys and put the name back in
 * Latin script where it belongs.
 *
 * Why: commit de94ce707 replaced 205 translated cells with the English source when the name inside them
 * had been translated or transliterated. That removed the sentence instead of fixing the name, and it
 * turned the invariant sweep green for the wrong reason - an English value carries the name, so the sweep
 * has nothing to report. The rule is the name stays Latin inside the translated sentence.
 *
 * Each locale names the renderings it used, exactly as the pre-repair value carried them; a rendering
 * that is not found is a failure for that cell and nothing is written for it. Nothing here is machine
 * translated: the sentence is the one that was there before, with the name replaced.
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 });
const KEYS = [
  'No project open. Start one in Code Canvas.',
  'Sandbox. It reads and edits the Code Canvas project on this device, nothing else.',
  'The project is empty. Open Code Canvas and write something first.',
];

const R = {
  ar: ['كود كانفس'],
  'ar-EG': ['كود كانفس'],
  'ar-SA': ['لوحة الشيفرة'],
  'bn-BD': ['কোড ক্যানভাসে', 'কোড ক্যানভাস'],
  'ca-ES': ['Llenç de codi'],
  'cs-CZ': ['Kódovém plátně', 'Kódového plátna', 'Kódové plátno'],
  'cy-GB': ['Gynfas cod', 'Cynfas cod'],
  'da-DK': ['Kodelærredets', 'Kodelærredet'],
  'el-GR': ['Καμβά κώδικα'],
  eo: ['Kodtolon', 'Kodtolo'],
  'et-EE': ['koodilõuendil', 'koodilõuendi', 'koodilõuend'],
  'eu-ES': ['Kode-oihanean', 'Kode-oihaneko', 'Kode-oihana'],
  'fa-IR': ['بوم کد'],
  'fi-FI': ['Koodikankaalla', 'Koodikankaas', 'Koodikangas'],
  'ga-IE': ['Chanbhás cóid', 'Canbhás cóid'],
  'gl-ES': ['Lenzo de código'],
  'ha-NG': ['Zanen code'],
  'he-IL': ['קנבס הקוד', 'קנבס קוד'],
  'hi-IN': ['कोड कैनवास'],
  'hr-HR': ['Platnu za kod', 'Platna za kod', 'Platno za kod'],
  'ht-HT': ['Kanva kòd'],
  'hu-HU': ['Kódvásznon', 'Kódvásznat', 'Kódvászon'],
  'id-ID': ['Kanvas Kode'],
  'ig-NG': ['Kanvas koodu'],
  'is-IS': ['Kóðasvæðinu', 'Kóðasvæðið'],
  'jv-ID': ['Kanvas kode'],
  'ka-GE': ['კოდის ტილოში', 'კოდის ტილო'],
  'kk-KZ': ['Код кенебінде', 'Код кенебінің', 'Код кенебін'],
  'km-KH': ['ផ្ទាំងកូដ'],
  'ko-KR': ['코드 캔버스'],
  'ku-TR': ['Tabloya kodê'],
  'ky-KG': ['Код кенебинде', 'Код кенебинин', 'Код кенебин'],
  la: ['Tabula codicis', 'Tabulae codicis', 'Tabulam codicis'],
  'lb-LU': ['Code-Fläch'],
  'lo-LA': ['ແຜ່ນແຕ້ມໂຄດ'],
  'lt-LT': ['Kodo drobėje', 'Kodo drobės', 'Kodo drobę'],
  'lv-LV': ['Koda audeklā', 'Koda audekla', 'Koda audeklu'],
  'mg-MG': ['Lamba kaody'],
  'mk-MK': ['Платното за код'],
  'ml-IN': ['കോഡ് ക്യാൻവാസിൽ', 'കോഡ് ക്യാൻവാസ്'],
  'mn-MN': ['Код канвас'],
  'mr-IN': ['कोड कॅनव्हास'],
  'ms-MY': ['Kanvas kod'],
  'mt-MT': ['Kanvas tal-kodiċi', 'Kanvas'],
  'ne-NP': ['कोड क्यानभास'],
  'nl-NL': ['Codecanvas'],
  'nb-NO': ['Kodelerret'],
  'pl-PL': ['Płótnie kodu', 'Płótna kodu', 'Płótno kodu'],
  'ps-AF': ['کوډ کینوس'],
  'pt-PT': ['Tela de código'],
  'ro-RO': ['Pânza de cod', 'Pânzei de cod'],
  'sd-PK': ['ڪوڊ ڪنوس', 'ڪوڊ ڪئنوس'],
  'si-LK': ['කේත කැන්වස්'],
  'sk-SK': ['Kódovom plátne', 'Kódového plátna', 'Kódové plátno'],
  'so-SO': ['Koodhka Canvas'],
  'sq-AL': ['Kanavacën e kodit', 'Kanavacës së kodit'],
  'sr-RS': ['Платну за код', 'Платна за код', 'Платно за код'],
  'sv-SE': ['Koddukens', 'Kodduken'],
  'sw-KE': ['Turubai ya Msimbo', 'turubai ya Msimbo'],
  'ta-IN': ['கோட் கேன்வாஸில்', 'கோட் கேன்வாஸைத்', 'கோட் கேன்வாஸ்'],
  'te-IN': ['కోడ్ కాన్వాస్'],
  'tg-TJ': ['Canva Code'],
  'tk-TM': ['Kod kanwasyny', '“Canvas”'],
  'tr-TR': ["Kod Tuvali'nde", "Kod Tuvali'ni", 'Kod Tuvali'],
  'ug-CN': ['كود Canvas'],
  'uk-UA': ['Полотні коду', 'Полотна коду', 'Полотно коду'],
  'vi-VN': ['Bảng mã'],
  'xh-ZA': ['iKhowudi yeCanvas', 'yeKhowudi yeCanvas'],
  'yo-NG': ['koodu Canvas', 'Kanfasi koodu', 'akanfa koodu'],
  'zh-TW': ['程式碼畫布'],
  'zu-ZA': ['Kukhanvasi Yekhodi', 'Ikhanvasi Yekhodi'],
};

const WRITE = process.argv.includes('--write');
let ok = 0, skipped = 0, failed = 0;
const failures = [];

function parsePack(src) {
  const anchor = /window\.[A-Za-z_$][\w$]*\s*\[\s*["'][^"']+["']\s*\]\s*=/.exec(src);
  const start = anchor ? src.indexOf('{', anchor.index + anchor[0].length) : -1;
  if (start < 0) return null;
  let end = -1, depth = 0, inStr = false, esc = false;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true; else if (ch === '{') depth++; else if (ch === '}') { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end < 0) return null;
  const map = new Map();
  const re = /"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  let m;
  while ((m = re.exec(src.slice(start + 1, end)))) map.set(JSON.parse('"' + m[1] + '"'), JSON.parse('"' + m[2] + '"'));
  return map;
}

for (const [code, renderings] of Object.entries(R)) {
  const file = 'lucid-web/i18n/' + code + '.js';
  if (!fs.existsSync(file)) { failures.push(code + ': no pack'); failed++; continue; }
  let before;
  try { before = parsePack(git('show', 'de94ce707^:' + file)); } catch (e) { failures.push(code + ': no pre-repair file'); failed++; continue; }
  const now = parsePack(fs.readFileSync(file, 'utf8'));
  let src = fs.readFileSync(file, 'utf8');
  let wrote = 0;
  for (const k of KEYS) {
    const old = before && before.get(k);
    const cur = now.get(k);
    if (!old) continue;
    if (cur && cur !== k) { skipped++; continue; }         /* already translated: not mine to touch */
    const hit = renderings.find((r) => old.includes(r));
    if (!hit) { failures.push(code + ' ' + JSON.stringify(k).slice(0, 28) + ' :: no rendering matched in ' + JSON.stringify(old).slice(0, 60)); failed++; continue; }
    /* The name goes in Latin, and a space goes in front of it when the script before it does not use
       spaces between its own words - Khmer wrote ក្នុងផ្ទាំងកូដ with none. Nothing is added after the name:
       the original's own spacing there is what the sentence needs, and a particle that follows it belongs
       to the sentence, not to the name. */
    let val = old.split(hit).join('Code Canvas');
    val = val.replace(/(?<=[^\p{Script=Latin}\s])(?=Code Canvas)/gu, ' ');
    if (/[^\p{L}\p{N}\s\p{P}\p{Sc}]/u.test(val) === false && val === old) { failures.push(code + ': unchanged'); failed++; continue; }
    const q = JSON.stringify(k).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp('(' + q + '\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*"');
    if (!re.test(src)) { failures.push(code + ' ' + JSON.stringify(k).slice(0, 28) + ' :: key not in pack'); failed++; continue; }
    src = src.replace(re, (_m, pre) => pre + JSON.stringify(val));
    wrote++; ok++;
  }
  if (WRITE && wrote) fs.writeFileSync(file, src);
  if (wrote) console.log((WRITE ? 'wrote ' : 'would ') + code.padEnd(7) + wrote + ' cell(s)');
}
console.log('\n' + (WRITE ? 'restored ' : 'would restore ') + ok + ' cell(s); skipped ' + skipped + ' (already translated); failed ' + failed);
for (const f of failures) console.log('  FAIL ' + f);
