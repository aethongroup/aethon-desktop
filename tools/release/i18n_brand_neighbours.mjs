import fs from 'node:fs';
const RANGES = {
  latin: /[\u0041-\u024F\u1E00-\u1EFF]/g,
  cyrillic: /[\u0400-\u04FF]/g,
  greek: /[\u0370-\u03FF]/g,
  arabic: /[\u0600-\u06FF\u0750-\u077F]/g,
  devanagari: /[\u0900-\u097F]/g,
  bengali: /[\u0980-\u09FF]/g,
  gurmukhi: /[\u0A00-\u0A7F]/g,
  gujarati: /[\u0A80-\u0AFF]/g,
  oriya: /[\u0B00-\u0B7F]/g,
  tamil: /[\u0B80-\u0BFF]/g,
  telugu: /[\u0C00-\u0C7F]/g,
  kannada: /[\u0C80-\u0CFF]/g,
  malayalam: /[\u0D00-\u0D7F]/g,
  sinhala: /[\u0D80-\u0DFF]/g,
  thai: /[\u0E00-\u0E7F]/g,
  lao: /[\u0E80-\u0EFF]/g,
  tibetan: /[\u0F00-\u0FFF]/g,
  myanmar: /[\u1000-\u109F]/g,
  georgian: /[\u10A0-\u10FF]/g,
  hangul: /[\uAC00-\uD7AF]/g,
  ethiopic: /[\u1200-\u137F]/g,
  cherokee: /[\u13A0-\u13FF]/g,
  khmer: /[\u1780-\u17FF]/g,
  armenian: /[\u0530-\u058F]/g,
  hebrew: /[\u0590-\u05FF]/g,
  cjk: /[\u4E00-\u9FFF\u3040-\u30FF]/g,
};
const EXPECT = { be: 'cyrillic', gu: 'gujarati', kk: 'cyrillic', kn: 'kannada', ne: 'devanagari', uz: 'latin', sr: 'cyrillic' };
const dominant = (s) => {
  let best = null, n = 0;
  for (const [name, re] of Object.entries(RANGES)) { const c = (String(s).match(re) || []).length; if (c > n) { n = c; best = name; } }
  return n ? best : null;
};
for (const code of Object.keys(EXPECT)) {
  const file = 'prism/desk-src/app/i18n/' + code + '.json';
  const map = JSON.parse(fs.readFileSync(file, 'utf8'));
  const bad = [];
  for (const [k, v] of Object.entries(map)) {
    if (typeof v !== 'string' || !v.trim()) continue;
    const d = dominant(v);
    const ratio = v.length / Math.max(k.length, 1);
    if (d && d !== EXPECT[code] && d !== 'latin') bad.push({ k: k.slice(0, 50), v: v.slice(0, 60), why: 'script:' + d });
    else if (ratio < 0.25 || ratio > 3) bad.push({ k: k.slice(0, 50), v: v.slice(0, 60), why: 'length-ratio:' + ratio.toFixed(2) });
  }
  console.log(`${code}: ${Object.keys(map).length} cells, ${bad.length} suspicious`);
  bad.slice(0, 6).forEach((b) => console.log(`   ${b.why}  ${JSON.stringify(b.k)} -> ${JSON.stringify(b.v)}`));
}
