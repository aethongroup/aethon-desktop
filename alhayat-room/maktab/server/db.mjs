import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const DB_PATH = process.env.MAKTAB_DB || path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'data', 'maktab.db');

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users(
  id TEXT PRIMARY KEY, name TEXT, name_ar TEXT, role TEXT, initials TEXT, color TEXT, online INTEGER DEFAULT 0, email TEXT);
CREATE TABLE IF NOT EXISTS contacts(
  id TEXT PRIMARY KEY, name TEXT, name_ar TEXT, handle TEXT, channel TEXT, tags TEXT, note TEXT, city TEXT, since TEXT);
CREATE TABLE IF NOT EXISTS conversations(
  id TEXT PRIMARY KEY, contact_id TEXT, channel TEXT, status TEXT, assignee TEXT, unread INTEGER DEFAULT 0,
  priority TEXT, subject TEXT, created_at TEXT, last_at TEXT, first_response_sec INTEGER, ai_handled INTEGER DEFAULT 0, snoozed_until TEXT);
CREATE TABLE IF NOT EXISTS messages(
  id TEXT PRIMARY KEY, conversation_id TEXT, dir TEXT, author TEXT, body TEXT, created_at TEXT, kind TEXT DEFAULT 'text');
CREATE TABLE IF NOT EXISTS products(
  id TEXT PRIMARY KEY, sku TEXT, name TEXT, price REAL, qty INTEGER, unit TEXT);
CREATE TABLE IF NOT EXISTS orders(
  id TEXT PRIMARY KEY, contact_id TEXT, number TEXT, total REAL, status TEXT, created_at TEXT, items TEXT);
CREATE TABLE IF NOT EXISTS rules(
  id TEXT PRIMARY KEY, kind TEXT, name TEXT, keywords TEXT, reply TEXT, enabled INTEGER DEFAULT 1, channel TEXT);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE INDEX IF NOT EXISTS idx_msg_conv ON messages(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_conv_last ON conversations(last_at);
`;

export function open() {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  return db;
}

export function isEmpty(db) {
  return db.prepare('SELECT count(*) AS n FROM users').get().n === 0;
}

const now = Date.now();
const iso = (minsAgo) => new Date(now - minsAgo * 60000).toISOString();

const users = [
  ['u1','Abdelrhman Kotb','عبدالرحمن قطب','admin','AK','#F2A33C',1,'abdelrhman@maktab.app'],
  ['u2','Mariam Adel','مريم عادل','agent','MA','#7C6CF0',1,'mariam@maktab.app'],
  ['u3','Youssef Hany','يوسف هاني','agent','YH','#3FB6A8',1,'youssef@maktab.app'],
  ['u4','Salma Nabil','سلمى نبيل','agent','SN','#E06A8B',0,'salma@maktab.app'],
  ['u5','Omar Fathy','عمر فتحي','agent','OF','#5A9BE8',1,'omar@maktab.app'],
];

const contacts = [
  ['c1','Nour Hassan','نور حسن','+20 100 224 7781','whatsapp','VIP, repeat','Prefers delivery after 6pm. Ordered the walnut desk twice.','Cairo','2025-03-11'],
  ['c2','Ahmed Samir','أحمد سمير','+20 111 903 4412','whatsapp','delivery','','Giza','2025-08-02'],
  ['c3','Dina Fouad','دينا فؤاد','dina.fouad','instagram','wholesale','Interior designer, buys in sets of 4.','New Cairo','2025-01-19'],
  ['c4','Karim Mostafa','كريم مصطفى','karim.mostafa.9','messenger','','','Alexandria','2026-02-04'],
  ['c5','Hala Ibrahim','هالة إبراهيم','+20 122 771 3390','whatsapp','warranty','Chair bought 11 months ago.','Cairo','2025-11-20'],
  ['c6','Mostafa Zaki','مصطفى زكي','mostafa.zaki','instagram','','','Mansoura','2026-06-15'],
  ['c7','Sara Adel','سارة عادل','+20 106 552 8814','whatsapp','VIP','','Cairo','2024-12-01'],
  ['c8','Tarek Nabil','طارق نبيل','tarek.nabil','messenger','','','6th of October','2026-09-08'],
  ['c9','Yara Khaled','يارا خالد','yara.khaled','instagram','','','Cairo','2026-10-02'],
  ['c10','Hassan Ali','حسن علي','+20 128 330 9917','whatsapp','wholesale','Office furniture, buys 10+ units.','Cairo','2025-05-30'],
  ['c11','Mona Sherif','منى شريف','+20 100 118 6642','whatsapp','','','Giza','2026-11-11'],
  ['c12','Ali Gamal','علي جمال','ali.gamal','messenger','','','Tanta','2026-12-01'],
];

const products = [
  ['p1','DSK-WL-120','Walnut desk 120cm',4850,7,'piece'],
  ['p2','CHR-ERG-02','Ergonomic chair',3200,12,'piece'],
  ['p3','SHF-OAK-180','Oak shelf 180cm',2950,0,'piece'],
  ['p4','LMP-ARC-01','Arc floor lamp',1750,23,'piece'],
  ['p5','TBL-CT-90','Coffee table 90cm',2100,4,'piece'],
  ['p6','SOF-3S-LIN','3-seat sofa linen',11500,2,'piece'],
  ['p7','RUG-WL-200','Wool rug 200x300',3600,9,'piece'],
  ['p8','DRW-BED-04','Bedside drawer',1450,15,'piece'],
];

const orders = [
  ['o1','c1','MK-1042',9700,'delivered','2026-12-06', JSON.stringify([{sku:'DSK-WL-120',qty:1},{sku:'CHR-ERG-02',qty:1}])],
  ['o2','c3','MK-1051',14400,'shipped','2026-12-12', JSON.stringify([{sku:'RUG-WL-200',qty:4}])],
  ['o3','c5','MK-0987',3200,'delivered','2026-11-18', JSON.stringify([{sku:'CHR-ERG-02',qty:1}])],
  ['o4','c10','MK-1055',29000,'processing','2026-12-18', JSON.stringify([{sku:'DSK-WL-120',qty:4},{sku:'CHR-ERG-02',qty:3}])],
  ['o5','c7','MK-1059',11500,'confirmed','2026-12-19', JSON.stringify([{sku:'SOF-3S-LIN',qty:1}])],
  ['o6','c2','MK-1061',2100,'confirmed','2026-12-20', JSON.stringify([{sku:'TBL-CT-90',qty:1}])],
];

const rules = [
  ['r1','faq','Delivery time','توصيل, شحن, امتى يوصل, delivery, shipping','التوصيل داخل القاهرة 2–3 أيام عمل، والمحافظات 4–6 أيام. الشحن مجاني فوق 5000 جنيه.',1,'all'],
  ['r2','faq','Price list','سعر, بكام, السعر, price, how much','الأسعار عندنا ثابتة على الموقع. تحب أبعتلك صورة السعر للقطعة اللي تهمك؟',1,'all'],
  ['r3','faq','Return policy','استرجاع, ارجاع, return, refund','الاسترجاع خلال 14 يوم بشرط إن القطعة بحالتها. بنستلم من عندك ونرجّع المبلغ على نفس الطريقة.',1,'all'],
  ['r4','faq','Warranty','ضمان, warranty','كل الأثاث عليه ضمان سنة على التصنيع. لو فيه أي عيب بنستبدله من غير مصاريف.',1,'all'],
  ['r5','faq','Store location','عنوان, فين, مكان, address, location','المعرض في 27 شارع التسعين الشمالي، التجمع الخامس. مفتوح من 10 لـ 10 ما عدا الجمعة.',1,'all'],
  ['r6','faq','Assembly','تركيب, فك, assembly','التركيب مجاني للطلبات فوق 5000 جنيه، وبنتفق على ميعاد يناسبك.',1,'all'],
];

const conversations = [
  ['v1','c1','whatsapp','open','u2',2,'high','Walnut desk delivery',iso(2880),iso(4),180,1],
  ['v2','c2','whatsapp','open','u3',1,'normal','Coffee table order',iso(600),iso(17),240,0],
  ['v3','c3','instagram','open','u4',0,'high','Rug set for a client',iso(4300),iso(38),420,1],
  ['v4','c4','messenger','pending','u5',0,'normal','Shelf availability',iso(200),iso(52),900,1],
  ['v5','c5','whatsapp','open','u2',1,'urgent','Chair warranty claim',iso(300),iso(9),95,0],
  ['v6','c6','instagram','open',null,3,'normal','Sofa price',iso(120),iso(24),null,0],
  ['v7','c7','whatsapp','pending','u3',0,'normal','Sofa delivery window',iso(1500),iso(130),300,1],
  ['v8','c8','messenger','open',null,2,'normal','Do you ship to 6th of October?',iso(90),iso(31),null,0],
  ['v9','c9','instagram','solved','u4',0,'low','Lamp question',iso(2600),iso(1900),210,1],
  ['v10','c10','whatsapp','open','u1',1,'high','Office order of 10 desks',iso(700),iso(64),150,0],
  ['v11','c11','whatsapp','solved','u5',0,'low','Order MK-1060 status',iso(3400),iso(3200),130,1],
  ['v12','c12','messenger','open',null,1,'normal','Bedside drawer stock',iso(45),iso(45),null,0],
];

const messages = [
  ['v1','in','c1','مساء الخير، الطلب MK-1042 وصل النهاردة بس المكتب جه من غير التركيب.',2880],
  ['v1','out','u2','مساء النور يا فندم 🙏 التركيب بيتم في زيارة تانية. تحب أحجزلك بكرة الساعة 6؟',2870],
  ['v1','in','c1','بكرة 6 مناسب جدا، شكرا.',2860],
  ['v1','out','u2','تم الحجز. الفني هيكلمك قبلها بنص ساعة.',2855],
  ['v1','in','c1','استلمت التركيب، كل حاجة تمام. بس فاتورة الضمان ماجاتش مع الطلب.',120],
  ['v1','out','ai','أهلا بيك يا نور 👋 ضمان المكتب سنة كاملة على التصنيع، وبعتلك نسخة الفاتورة على الواتساب دلوقتي. لو محتاج أي حاجة تانية أنا هنا.',119],
  ['v1','in','c1','وصلت، شكرا ليكم.',4],

  ['v2','in','c2','الترابيزة MK-1061 هتوصل امتى؟',600],
  ['v2','out','u3','أهلا أحمد، الطلب اتأكد النهاردة والتوصيل داخل الجيزة 2–3 أيام عمل. متوقع الجمعة أو السبت.',590],
  ['v2','in','c2','ممكن السبت الصبح؟',580],
  ['v2','out','u3','مظبوط، هحددلك السبت من 10 لـ 12 وهبعتلك رسالة قبلها.',575],
  ['v2','in','c2','تمام. وبكام التركيب؟',17],

  ['v3','in','c3','محتاجة 4 سجادات 200x300 للعميل، متوفرين؟',4300],
  ['v3','out','ai','أهلا دينا 👋 عندنا 9 قطع من السجاد الصوف 200x300 بسعر 3600 للقطعة. للطلب الكمي بنعمل خصم 8٪ من 4 قطع. أحجزلك الأربعة؟',4290],
  ['v3','in','c3','احجزيلي، والفاتورة على اسم الشركة.',4280],
  ['v3','out','u4','تم الحجز يا دينا، MK-1051 اتحوّل لـ «تم الشحن» امبارح. الفاتورة الضريبية هتوصلك بالإيميل.',38],

  ['v4','in','c4','الشلفة 180 موجودة؟',200],
  ['v4','out','ai','أهلا كريم 👋 شلفة البلوط 180 سم خلصت من المخزن حاليا. أقرب ميعاد توريد 28 ديسمبر، وأقدر أحجزلك واحدة باسمك من غير مقدم.',190],
  ['v4','in','c4','احجز واحدة لو سمحت.',60],
  ['v4','out','u5','اتحجزت باسمك، وهنبعتلك أول ما توصل. تحب أضيفلك حاجة تانية؟',52],

  ['v5','in','c5','الكرسي اللي اشتريته من 11 شهر بدأ يصفر في الظهر، الضمان بيغطي؟',300],
  ['v5','out','ai','أهلا هالة 👋 الضمان سنة على التصنيع، والكرسي بتاعك لسه داخل المدة. هبعتلك فني يبص عليه بكرة، ولو العيب تصنيع بنستبدله من غير مصاريف.',295],
  ['v5','in','c5','بس أنا مسافرة بكرة، ممكن بعد بكرة؟',12],
  ['v5','in','c5','ولو الاستبدال هيتأخر أنا محتاجة كرسي بديل.',9],

  ['v6','in','c6','بكام الكنبة 3 مقاعد؟',120],
  ['v6','in','c6','ولو جبت معاها الترابيزة فيه خصم؟',118],
  ['v6','in','c6','مستني رد',24],

  ['v7','in','c7','الكنبة MK-1059 هتوصل امتى؟',1500],
  ['v7','out','ai','أهلا سارة 👋 الطلب MK-1059 اتأكد امبارح، والتوصيل 4–6 أيام عمل. متوقع من 23 لـ 25 ديسمبر، وهنكلمك قبلها بيوم.',1490],
  ['v7','in','c7','ممكن تخلوها بعد العيد؟',140],
  ['v7','out','u3','أكيد، خليتها 28 ديسمبر بعد العيد. لو عايزة ترجعيها 23 قوليلي.',130],

  ['v8','in','c8','بتوصلوا 6 أكتوبر؟',90],
  ['v8','in','c8','وكام مصاريف التوصيل لو الطلب 2100؟',88],
  ['v8','in','c8','؟',31],

  ['v9','in','c9','اللمبة ARC بتنفع لغرفة 3×4؟',2600],
  ['v9','out','ai','أهلا يارا 👋 لمبة ARC ارتفاعها 180 سم وإضاءتها 2700 كلفن، مناسبة جدا لغرفة 3×4. عندنا 23 قطعة متاحة.',2590],
  ['v9','out','u4','ولو حبيتي نشوفها في المعرض قبل الشراء، أنا هنا لحد 8 بالليل.',1900],

  ['v10','in','c10','عايز 10 مكاتب و10 كراسي للمكتب الجديد. الأسعار للكميات؟',700],
  ['v10','out','u1','أهلا حسن، للمكاتب الكمية من 8 قطع بخصم 12٪، والكراسي 9٪. الإجمالي قبل الخصم 80500، وبعده 71640. تحب أجهزلك عرض رسمي؟',690],
  ['v10','in','c10','جهز العرض على إيميل الشركة.',300],
  ['v10','out','u1','تم، MK-1055 في مرحلة التجهيز. العرض الرسمي اتبعت على الإيميل.',64],

  ['v11','in','c11','طلبي MK-1060 وصل ولا لسه؟',3400],
  ['v11','out','ai','أهلا منى 👋 طلبك خرج من المخزن امبارح، وهيوصلك بكرة من 12 لـ 4. رقم الشحنة معاك في رسالة منفصلة.',3390],
  ['v11','in','c11','وصل، شكرا.',3200],

  ['v12','in','c12','عندكم درج سرير لسه؟',45],
];

export function seed(db) {
  const ins = {
    u: db.prepare('INSERT INTO users VALUES (?,?,?,?,?,?,?,?)'),
    c: db.prepare('INSERT INTO contacts VALUES (?,?,?,?,?,?,?,?,?)'),
    p: db.prepare('INSERT INTO products VALUES (?,?,?,?,?,?)'),
    o: db.prepare('INSERT INTO orders VALUES (?,?,?,?,?,?,?)'),
    r: db.prepare('INSERT INTO rules VALUES (?,?,?,?,?,?,?)'),
    cv: db.prepare('INSERT INTO conversations (id,contact_id,channel,status,assignee,unread,priority,subject,created_at,last_at,first_response_sec,ai_handled) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)'),
    m: db.prepare('INSERT INTO messages VALUES (?,?,?,?,?,?,?)'),
  };
  for (const u of users) ins.u.run(...u);
  for (const c of contacts) ins.c.run(...c);
  for (const p of products) ins.p.run(...p);
  for (const o of orders) ins.o.run(...o);
  for (const r of rules) ins.r.run(...r);
  let mid = 0;
  for (const cv of conversations) ins.cv.run(...cv);
  const OFFSETS = { v3: 3 * 1440, v4: 5 * 1440, v7: 2 * 1440, v9: 4 * 1440, v10: 1440, v11: 6 * 1440 };
  for (const [conv, dir, author, body, mins, kind] of messages) {
    ins.m.run(`m${++mid}`, conv, dir, author, body, iso(mins + (OFFSETS[conv] || 0)), kind || 'text');
  }
  db.exec(`UPDATE conversations SET
    last_at = COALESCE((SELECT max(created_at) FROM messages WHERE conversation_id = conversations.id), last_at),
    created_at = COALESCE((SELECT min(created_at) FROM messages WHERE conversation_id = conversations.id), created_at)`);
  const set = db.prepare('INSERT OR REPLACE INTO settings VALUES (?,?)');
  set.run('business_hours', JSON.stringify({ days: [0,1,2,3,4,6], open: '10:00', close: '22:00', tz: 'Africa/Cairo' }));
  set.run('away_reply', JSON.stringify({ enabled: 1, text: 'شكرا لرسالتك 🌙 إحنا مقفولين دلوقتي. بنفتح الساعة 10 الصبح ونرد عليك أول ما نفتح.' }));
  set.run('ai', JSON.stringify({ enabled: 1, tone: 'warm', signoff: 'فريق نور ستور', language: 'auto' }));
  set.run('workspace', JSON.stringify({ name: 'Nour Store', brand: 'NOUR', plan: 'demo', locale: 'en' }));
  return db;
}

export function initDb() {
  const db = open();
  if (isEmpty(db)) seed(db);
  return db;
}
