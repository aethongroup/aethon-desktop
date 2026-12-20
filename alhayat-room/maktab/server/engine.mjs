// MAKTAB automation engine: business hours, FAQ rules, reply composition.
// Same module is used by the local demo server and by the Cloudflare Worker.

export function readSettings(db) {
  const out = {};
  for (const r of db.prepare('SELECT key, value FROM settings').all()) {
    try { out[r.key] = JSON.parse(r.value); } catch { out[r.key] = r.value; }
  }
  return out;
}

// Local wall clock in the workspace timezone, so hours behave for the shop, not the server.
export function localNow(tz) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz || 'Africa/Cairo', hour12: false,
    weekday: 'short', hour: '2-digit', minute: '2-digit',
  });
  const parts = Object.fromEntries(fmt.formatToParts(new Date()).map(p => [p.type, p.value]));
  const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return { day: dayMap[parts.weekday], hh: Number(parts.hour), mm: Number(parts.minute) };
}

export function isOpen(hours, tz) {
  if (!hours || !hours.days) return true;
  const { day, hh, mm } = localNow(tz || hours.tz);
  if (!hours.days.includes(day)) return false;
  const mins = hh * 60 + mm;
  const [oh, om] = String(hours.open || '00:00').split(':').map(Number);
  const [ch, cm] = String(hours.close || '23:59').split(':').map(Number);
  return mins >= oh * 60 + om && mins <= ch * 60 + cm;
}

const norm = (s) => String(s || '').toLowerCase().replace(/[\u064B-\u0652]/g, '');

export function matchRule(rules, text) {
  const t = norm(text);
  let best = null, bestScore = 0;
  for (const r of rules) {
    if (!r.enabled) continue;
    let score = 0;
    for (const kw of String(r.keywords || '').split(',').map(k => k.trim()).filter(Boolean)) {
      if (t.includes(norm(kw))) score += kw.length > 4 ? 2 : 1;
    }
    if (score > bestScore) { best = r; bestScore = score; }
  }
  return best;
}

function money(n) { return new Intl.NumberFormat('en-EG', { maximumFractionDigits: 0 }).format(n); }

// Reply composer. Locally this is the demo brain; on Cloudflare the same prompt shape
// goes to Workers AI and this result is the fallback when the model is unavailable.
export function composeReply({ text, contact, orders, products, rules, settings, away, tz }) {
  const ai = settings.ai || {};
  if (away) {
    return { kind: 'away', body: (settings.away_reply && settings.away_reply.text) || 'We are closed right now and will reply first thing.', rule: 'out-of-hours' };
  }
  const rule = matchRule(rules, text);
  if (rule) return { kind: 'ai', body: rule.reply, rule: rule.name };

  const t = norm(text);
  const openOrder = orders[0];
  const inStock = products.filter(p => p.qty > 0);
  const outOfStock = products.filter(p => p.qty === 0);

  // Order status question
  if (openOrder && /طلب|اوردر|order|mk-/.test(t)) {
    return {
      kind: 'ai', rule: 'Order status',
      body: `أهلاً ${contact.name.split(' ')[0]} 👋 طلبك ${openOrder.number} حالته «${statusAr(openOrder.status)}». ${openOrder.status === 'delivered' ? 'لو محتاج فاتورة أو ضمان، أبعتهالك في ثانية.' : 'وهنكلمك قبل التوصيل بيوم.'}`,
    };
  }
  // Stock question by product name
  const hit = [...products].find(p => t.includes(norm(p.name.split(' ')[0])) || t.includes(norm(p.sku.split('-')[0])));
  if (hit) {
    if (hit.qty === 0) {
      return { kind: 'ai', rule: 'Stock check', body: `أهلاً ${contact.name.split(' ')[0]} 👋 ${hit.name} خلصت من المخزن حاليًا. أقرب توريد ${nextRestock()}، وأقدر أحجزلك واحدة من غير مقدم.` };
    }
    return { kind: 'ai', rule: 'Stock check', body: `أهلاً ${contact.name.split(' ')[0]} 👋 ${hit.name} متوفرة عندنا (${hit.qty} ${hit.unit}) بسعر ${money(hit.price)} جنيه. تحب أحجزلك؟` };
  }
  if (/سعر|بكام|price|how much/.test(t) && inStock.length) {
    return { kind: 'ai', rule: 'Price list', body: `أهلاً ${contact.name.split(' ')[0]} 👋 ${inStock[0].name} بسعر ${money(inStock[0].price)} جنيه و${inStock[1] ? inStock[1].name + ' بسعر ' + money(inStock[1].price) + ' جنيه' : 'متوفرين حالياً'}. تحب أجهزلك عرض كامل؟` };
  }
  if (/توصيل|شحن|delivery|shipping/.test(t)) {
    return { kind: 'ai', rule: 'Delivery time', body: `أهلاً ${contact.name.split(' ')[0]} 👋 التوصيل داخل القاهرة 2–3 أيام عمل والمحافظات 4–6 أيام، والشحن مجاني فوق 5000 جنيه. لو الطلب أصغر، مصاريف التوصيل 150 جنيه.` };
  }
  // Generic warm fallback that still does something useful
  return {
    kind: 'ai', rule: 'Fallback',
    body: `أهلاً ${contact.name.split(' ')[0]} 👋 وصلت رسالتك، وأنا بجهزلك الرد. عندنا ${inStock.length} قطعة متاحة للتوصيل النهاردة، و${outOfStock.length} قطعة بانتظار توريد. لو تحب أرشحلك على حسب الميزانية قولي الرقم.`,
  };
}

function statusAr(s) {
  return ({ confirmed: 'متأكد', processing: 'قيد التجهيز', shipped: 'تم الشحن', delivered: 'تم التوصيل' })[s] || s;
}
function nextRestock() {
  const d = new Date(Date.now() + 8 * 86400000);
  return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long' }).format(d);
}

// One inbound message, end to end: contact, conversation, message, auto reply, counters.
export function handleInbound(db, { channel = 'whatsapp', handle, name, body }) {
  const settings = readSettings(db);
  const rules = db.prepare('SELECT * FROM rules WHERE enabled = 1').all();
  const tz = (settings.business_hours || {}).tz;
  const nowIso = new Date().toISOString();

  let contact = db.prepare('SELECT * FROM contacts WHERE handle = ?').get(handle);
  if (!contact) {
    const id = 'c' + Math.random().toString(36).slice(2, 8);
    db.prepare('INSERT INTO contacts VALUES (?,?,?,?,?,?,?,?)').run(id, name || handle, handle, channel, '', '', '', nowIso.slice(0, 10));
    contact = db.prepare('SELECT * FROM contacts WHERE id = ?').get(id);
  }

  let conv = db.prepare("SELECT * FROM conversations WHERE contact_id = ? AND status != 'solved' ORDER BY last_at DESC").get(contact.id);
  if (!conv) {
    const id = 'v' + Math.random().toString(36).slice(2, 8);
    db.prepare('INSERT INTO conversations (id,contact_id,channel,status,assignee,unread,priority,subject,created_at,last_at,first_response_sec,ai_handled) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(id, contact.id, channel, 'open', null, 0, 'normal', body.slice(0, 48), nowIso, nowIso, null, 0);
    conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
  }

  const mid = 'm' + Math.random().toString(36).slice(2, 10);
  db.prepare('INSERT INTO messages VALUES (?,?,?,?,?,?,?)').run(mid, conv.id, 'in', contact.id, body, nowIso, 'text');
  db.prepare("UPDATE conversations SET last_at = ?, unread = unread + 1, status = CASE WHEN status = 'solved' THEN 'open' ELSE status END WHERE id = ?").run(nowIso, conv.id);

  const orders = db.prepare('SELECT * FROM orders WHERE contact_id = ? ORDER BY created_at DESC').all(contact.id)
    .map(o => ({ ...o, items: JSON.parse(o.items || '[]') }));
  const products = db.prepare('SELECT * FROM products').all();
  const away = !isOpen(settings.business_hours, tz) && settings.away_reply && settings.away_reply.enabled;
  const aiOn = settings.ai && settings.ai.enabled;

  let reply = null;
  if (aiOn) {
    reply = composeReply({ text: body, contact, orders, products, rules, settings, away, tz });
    const rid = 'm' + Math.random().toString(36).slice(2, 10);
    db.prepare('INSERT INTO messages VALUES (?,?,?,?,?,?,?)').run(rid, conv.id, 'out', reply.kind === 'away' ? 'away' : 'ai', reply.body, new Date(Date.now() + 900).toISOString(), 'text');
    db.prepare('UPDATE conversations SET last_at = ?, ai_handled = 1 WHERE id = ?').run(new Date(Date.now() + 900).toISOString(), conv.id);
    if (!conv.first_response_sec) {
      db.prepare('UPDATE conversations SET first_response_sec = COALESCE(first_response_sec, 60) WHERE id = ?').run(conv.id);
    }
  }
  return { contact, conversation: conv.id, inbound: { id: mid, body, channel }, reply };
}

// Demo traffic: a real inbound every so often while the demo workspace is open.
const DEMO_PEOPLE = [
  ['+20 101 447 2205', 'Reem Saleh', 'whatsapp', 'الترابيزة 90 متوفرة؟'],
  ['+20 109 882 1130', 'Hossam Adel', 'whatsapp', 'التوصيل بيوصل الإسكندرية بكام؟'],
  ['nada.hassan', 'Nada Hassan', 'instagram', 'I saw the walnut desk on your page, is it still available?'],
  ['+20 115 220 9984', 'Sherif Kamal', 'whatsapp', 'عايز أعرف الضمان كام سنة'],
  ['amr.zaki', 'Amr Zaki', 'messenger', 'Do you have the arc lamp in black?'],
  ['+20 102 774 3311', 'Ghada Sami', 'whatsapp', 'الطلب MK-1059 هيتأخر؟'],
];
let demoTimer = null;
export function startDemoTraffic(db, everyMs = 75000) {
  if (demoTimer) return demoTimer;
  demoTimer = setInterval(() => {
    const [handle, name, channel, body] = DEMO_PEOPLE[Math.floor(Math.random() * DEMO_PEOPLE.length)];
    try { handleInbound(db, { channel, handle, name, body }); } catch (e) { console.error('demo traffic', e); }
  }, everyMs);
  demoTimer.unref?.();
  return demoTimer;
}
