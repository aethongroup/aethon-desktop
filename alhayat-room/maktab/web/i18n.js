import { LANGS as LANG_TABLE } from './langs.mjs';

export const LANGS = LANG_TABLE.map(([code, name, dir]) => ({ code, name, dir }));
let EXTRA = {};
export async function ensureLocale(code) {
  if (code === 'en' || code === 'ar' || EXTRA[code]) return;
  try { const mod = await import('./locales.mjs'); EXTRA = mod.LOCALES; } catch { EXTRA = {}; }
}

const en = {
  office: 'Office', back_to_chat: 'Back to the chat', no_ar_name: 'No Arabic name on file',
  inbox: 'Inbox', analytics: 'Numbers', automations: 'Automations', orders: 'Orders', team: 'Team', settings: 'Settings',
  all: 'All', unassigned: 'Unassigned', mine: 'Mine', open: 'Open', pending: 'Pending', solved: 'Solved', ai: 'AI handled',
  search: 'Search people, numbers, messages', live: 'Live', demo: 'Demo workspace',
  conversation: 'Conversation', customer: 'Customer', since: 'Customer since', city: 'City', tags: 'Tags',
  orders_title: 'Orders', stock_title: 'Stock on hand', note: 'Note', linked: 'Linked',
  reply: 'Reply', send: 'Send', suggest: 'Draft with AI', assign: 'Assign', assigned: 'Assigned to',
  solve: 'Mark solved', reopen: 'Reopen', ai_badge: 'AI', away_badge: 'Out of hours',
  empty_thread: 'Pick a conversation to start', no_results: 'Nothing matches this filter',
  conversations: 'Conversations', replies_sent: 'Replies sent', avg_first: 'Avg first reply', resolved: 'Resolved',
  last7: 'Last 7 days', inbound: 'Inbound', outbound: 'Outbound', by_channel: 'By channel',
  agent_load: 'Team load', name: 'Name', convs: 'Conversations', replies: 'Replies', avg: 'Avg reply',
  ai_replies: 'AI replies', of_messages: 'of messages',
  auto_title: 'Replies that run themselves', auto_sub: 'Rules fire before a person ever sees the message.',
  ai_switch: 'AI replies for common questions', tone: 'Tone', signoff: 'Sign-off',
  hours_title: 'Business hours', hours_sub: 'Messages outside these hours get the away reply.',
  away_switch: 'Out-of-hours reply', away_text: 'Away message',
  rules_title: 'FAQ rules', rules_sub: 'Match on any keyword, answer in the customer language.',
  save: 'Save', saved: 'Saved', on: 'On', off: 'Off',
  orders_head: 'Orders and stock', orders_sub: 'Every conversation can see the customer orders and what is on the shelf.',
  order_no: 'Order', customer_c: 'Customer', total: 'Total', status: 'Status', date: 'Date',
  stock_head: 'Stock', item: 'Item', sku: 'SKU', price: 'Price', qty: 'Qty',
  team_head: 'Team', team_sub: 'Who answers what, and how fast.', online: 'online', offline: 'offline',
  settings_head: 'Workspace', language: 'Language', theme: 'Appearance', dark: 'Dark', light: 'Light',
  channels: 'Channels', connect: 'Connect', connected: 'Connected', demo_mode: 'Demo data',
  meta_note: 'WhatsApp, Messenger and Instagram connect through the official Meta app review. Until then this workspace runs on demo conversations.',
  workspace_name: 'Workspace name', members: 'Members', save_settings: 'Save changes',
  minutes: 'min', seconds_short: 's', today: 'Today', yesterday: 'Yesterday',
  new_message: 'New message from', simulate: 'Simulate an incoming message', sending: 'Sending…',
  unread: 'unread', filter: 'Filter', from: 'from', no_channel: 'Channel',
  languages_note: 'Interface language. Customer messages keep their own language and direction.',
  urgent: 'Urgent', high: 'High', you: 'You', role: 'Role', status_c: 'Status', open_t: 'Open', close_t: 'Close',
  min_short: 'm', hour_short: 'h', day_short: 'd', now: 'now',
  u_min: 'min', u_hour: 'hour', u_day: 'day',
  q_offer: 'Send the offer', q_order: 'Order update', q_resched: 'Reschedule',
  tone_warm: 'Warm', tone_formal: 'Formal', tone_short: 'Short',
  st_confirmed: 'Confirmed', st_processing: 'Processing', st_shipped: 'Shipped', st_delivered: 'Delivered',
  brand_ai: 'MAKTAB AI', you_prefix: 'You', search_lang: 'Search languages', language_count: '98 languages',
};

const ar = {
  office: 'المكتب', back_to_chat: 'رجوع للشات', no_ar_name: 'مفيش اسم عربي',
  inbox: 'الصندوق', analytics: 'الأرقام', automations: 'الرد الآلي', orders: 'الطلبات', team: 'الفريق', settings: 'الإعدادات',
  all: 'الكل', unassigned: 'غير موزّع', mine: 'بتاعي', open: 'مفتوح', pending: 'منتظر', solved: 'اتحلت',
  ai: 'رد آلي', search: 'ابحث بالاسم أو الرقم أو الرسالة', live: 'مباشر', demo: 'مساحة تجريبية',
  conversation: 'محادثة', customer: 'العميل', since: 'عميل من', city: 'المدينة', tags: 'وسوم',
  orders_title: 'الطلبات', stock_title: 'المخزون', note: 'ملاحظة', linked: 'بيانات المحادثة',
  reply: 'رد', send: 'إرسال', suggest: 'اكتب بالذكاء الاصطناعي', assign: 'توزيع', assigned: 'موزّع على',
  solve: 'تم الحل', reopen: 'إرجاع', ai_badge: 'آلي', away_badge: 'خارج المواعيد',
  empty_thread: 'اختار محادثة تبدأ', no_results: 'مفيش حاجة في الفلتر دا',
  conversations: 'محادثة', replies_sent: 'رد مرسل', avg_first: 'متوسط أول رد', resolved: 'نسبة الحل',
  last7: 'آخر ٧ أيام', inbound: 'وارد', outbound: 'صادر', by_channel: 'حسب القناة',
  agent_load: 'شغل الفريق', name: 'الاسم', convs: 'محادثات', replies: 'ردود', avg: 'متوسط الرد',
  ai_replies: 'ردود آلية', of_messages: 'من الرسائل',
  auto_title: 'ردود بتشتغل لوحدها', auto_sub: 'القواعد بترد قبل ما حد من الفريق يشوف الرسالة.',
  ai_switch: 'رد آلي على الأسئلة المتكررة', tone: 'النبرة', signoff: 'التوقيع',
  hours_title: 'مواعيد العمل', hours_sub: 'أي رسالة خارج المواعيد بتاخد رد الإغلاق.',
  away_switch: 'رد خارج المواعيد', away_text: 'رسالة الإغلاق',
  rules_title: 'قواعد الأسئلة', rules_sub: 'أي كلمة مفتاحية تطابق، والرد بلغة العميل.',
  save: 'حفظ', saved: 'اتحفظ', on: 'شغال', off: 'مقفول',
  orders_head: 'الطلبات والمخزون', orders_sub: 'كل محادثة شايفة طلبات العميل واللي موجود على الرف.',
  order_no: 'الطلب', customer_c: 'العميل', total: 'الإجمالي', status: 'الحالة', date: 'التاريخ',
  stock_head: 'المخزون', item: 'القطعة', sku: 'الكود', price: 'السعر', qty: 'الكمية',
  team_head: 'الفريق', team_sub: 'مين بيرد على إيه وبسرعة قد إيه.', online: 'موجود', offline: 'غايب',
  settings_head: 'المساحة', language: 'اللغة', theme: 'الشكل', dark: 'ليلي', light: 'نهاري',
  channels: 'القنوات', connect: 'اربط', connected: 'مربوط', demo_mode: 'بيانات تجريبية',
  meta_note: 'واتساب وماسنجر وانستجرام بيربطوا من خلال تطبيق ميتا الرسمي ومراجعتها. لحد ما نوصل لدا، المساحة شغالة على محادثات تجريبية.',
  workspace_name: 'اسم المساحة', members: 'الأعضاء', save_settings: 'حفظ التغييرات',
  minutes: 'دقيقة', seconds_short: 'ث', today: 'النهاردة', yesterday: 'امبارح',
  new_message: 'رسالة جديدة من', simulate: 'جرّب رسالة جاية', sending: 'بيبعت…',
  unread: 'غير مقروء', filter: 'فلتر', from: 'من', no_channel: 'القناة',
  languages_note: 'لغة الواجهة. رسائل العملاء بتفضل بلغتها واتجاهها.',
  urgent: 'مستعجل', high: 'مهم', you: 'أنت', role: 'الدور', status_c: 'الحالة', open_t: 'فتح', close_t: 'قفل',
  min_short: 'د', hour_short: 'س', day_short: 'ي', now: 'الآن',
  u_min: 'دقيقة', u_hour: 'ساعة', u_day: 'يوم',
  q_offer: 'ابعت العرض', q_order: 'تحديث الطلب', q_resched: 'أجّل التوصيل',
  tone_warm: 'ودود', tone_formal: 'رسمي', tone_short: 'قصير',
  st_confirmed: 'متأكد', st_processing: 'قيد التجهيز', st_shipped: 'تم الشحن', st_delivered: 'تم التوصيل',
  brand_ai: 'مكتب AI', you_prefix: 'أنت', search_lang: 'ابحث في اللغات', language_count: '98 لغة',
};

export const DICT = { en, ar };
export function makeT(lang) {
  const d = DICT[lang] || EXTRA[lang] || DICT.en;
  return (k) => d[k] ?? DICT.en[k] ?? k;
}
