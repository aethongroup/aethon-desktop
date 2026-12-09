import { t } from './i18n.js';
import { store } from './store.js';

// Live website suggestions: a built-in list of popular sites (matched by name or domain as you type),
// the sites you opened in Browser, and a "search the web" row. No network request is made while typing.
const RAW = `Google|google.com;YouTube|youtube.com;Facebook|facebook.com;Instagram|instagram.com;WhatsApp Web|web.whatsapp.com;X Twitter|x.com;TikTok|tiktok.com;Wikipedia|wikipedia.org;Reddit|reddit.com;Amazon|amazon.com;Netflix|netflix.com;LinkedIn|linkedin.com;GitHub|github.com;Gmail|mail.google.com;Google Maps|maps.google.com;Google Drive|drive.google.com;Google Translate|translate.google.com;Bing|bing.com;DuckDuckGo|duckduckgo.com;Yahoo|yahoo.com;Twitch|twitch.tv;Discord|discord.com;Telegram|web.telegram.org;Snapchat|snapchat.com;Pinterest|pinterest.com;Spotify|spotify.com;SoundCloud|soundcloud.com;Apple|apple.com;Microsoft|microsoft.com;Outlook|outlook.com;Office|office.com;Zoom|zoom.us;Dropbox|dropbox.com;Notion|notion.so;Stack Overflow|stackoverflow.com;MDN Web Docs|developer.mozilla.org;npm|npmjs.com;Cloudflare|cloudflare.com;ChatGPT|chatgpt.com;Claude|claude.ai;Gemini|gemini.google.com;Perplexity|perplexity.ai;Hugging Face|huggingface.co;Medium|medium.com;Quora|quora.com;Wikipedia Arabic|ar.wikipedia.org;Aljazeera|aljazeera.com;Al Jazeera Arabic|aljazeera.net;BBC|bbc.com;CNN|cnn.com;Reuters|reuters.com;The Guardian|theguardian.com;New York Times|nytimes.com;Youm7|youm7.com;Masrawy|masrawy.com;Al Ahram|ahram.org.eg;Filgoal|filgoal.com;Kooora|kooora.com;Yallakora|yallakora.com;Shahid|shahid.mbc.net;Watch It|watchit.com;Anghami|anghami.com;Noon|noon.com;Jumia|jumia.com.eg;OLX Egypt|olx.com.eg;Souq|souq.com;AliExpress|aliexpress.com;eBay|ebay.com;Etsy|etsy.com;Shopify|shopify.com;PayPal|paypal.com;Booking|booking.com;Airbnb|airbnb.com;Uber|uber.com;Google Scholar|scholar.google.com;Khan Academy|khanacademy.org;Coursera|coursera.org;Udemy|udemy.com;edX|edx.org;Duolingo|duolingo.com;Canva|canva.com;Figma|figma.com;Pexels|pexels.com;Unsplash|unsplash.com;Archive|archive.org;Weather|weather.com;Open Meteo|open-meteo.com;Google News|news.google.com;Steam|store.steampowered.com;Epic Games|epicgames.com;Roblox|roblox.com;Minecraft|minecraft.net;IMDb|imdb.com;Goodreads|goodreads.com;Aladhan|aladhan.com;Islamweb|islamweb.net;Quran|quran.com;Sunnah|sunnah.com;Wolfram Alpha|wolframalpha.com;Desmos|desmos.com;GeoGebra|geogebra.org;Replit|replit.com;CodePen|codepen.io;Vercel|vercel.com;Pages Cloudflare|pages.dev;Python|python.org;Node.js|nodejs.org;Android|android.com;Chrome Web Store|chromewebstore.google.com;Mozilla|mozilla.org`;
export const SITES = RAW.split(';').map(s => { const [name, host] = s.split('|'); return { name, host, url: 'https://' + host }; });

export function addHistory(url) {
  if (!/^https?:\/\//.test(url)) return;
  const h = (store.get('webHist', []) || []).filter(x => x.url !== url);
  h.unshift({ url, t: Date.now() }); store.set('webHist', h.slice(0, 40));
}
const hostOf = (u) => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return u; } };

// returns result rows shaped like searchAll results: {type, title, icon, address}
export function siteSuggest(q, limit = 7) {
  q = (q || '').trim().toLowerCase();
  if (!q || q.startsWith('omni:')) return [];
  const out = []; const seen = new Set();
  const push = (r) => { if (!seen.has(r.address)) { seen.add(r.address); out.push(r); } };
  const looksUrl = /^(https?:\/\/)?[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(q);
  if (looksUrl) push({ type: 'site', title: q.replace(/^https?:\/\//, ''), icon: '🌐', address: /^https?:/.test(q) ? q : 'https://' + q, sub: q });
  const sc = (name, host) => { const n = name.toLowerCase(), h = host.toLowerCase(); if (n.startsWith(q) || h.startsWith(q) || h.replace(/^www\./, '').startsWith(q)) return 0; if (n.split(' ').some(w => w.startsWith(q))) return 1; if (q.length >= 2 && (n.includes(q) || h.includes(q))) return 2; return 9; };
  const hist = (store.get('webHist', []) || []).map(x => ({ name: hostOf(x.url), host: hostOf(x.url), url: x.url, hist: true }));
  [...hist, ...SITES].map(s => ({ s, k: sc(s.name, s.host) })).filter(x => x.k < 9).sort((a, b) => a.k - b.k).forEach(({ s }) => push({ type: 'site', title: s.name === s.host ? s.host : s.name + '  ·  ' + s.host, icon: s.hist ? '🕘' : '🌐', address: s.url }));
  return out.slice(0, limit);
}
export function webSearchRow(q) {
  q = (q || '').trim(); if (!q || q.startsWith('omni:')) return null;
  return { type: 'web', title: t('Search the web for') + ' ' + q, icon: '🔎', address: 'https://duckduckgo.com/?q=' + encodeURIComponent(q) };
}
