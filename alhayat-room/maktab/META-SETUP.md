# ربط واتساب وماسنجر وانستجرام

البرنامج بيشتغل دلوقتي على بيانات تجريبية. الربط الرسمي محتاج تطبيق ميتا على حسابك انت، والخطوات دي هي كل اللي عليك. مش محتاج كارت.

## اللي هتعمله انت (مرة واحدة)

1. افتح developers.facebook.com واعمل تطبيق جديد، نوعه Business، وسمّيه MAKTAB.
2. من صفحة التطبيق اختار Add Product واضيف WhatsApp، وبعدها Messenger، وبعدها Instagram.
3. في WhatsApp ← API Setup هتلاقي رقم تجريبي مجاني ومعه Token مؤقت. ابعتلي الاتنين دول من اللينك الآمن اللي هبعتهولك (رقم الرقم: Phone number ID، والتوكن: Token). بيهم البرنامج يقدر يستقبل ويبعت على الرقم التجريبي فورًا.
4. في App settings ← Basic هتلاقي App Secret. ابعته هو كمان من نفس اللينك. وفي Configuration ← Webhooks حط رابط الويب هوك اللي هبعتهولك، وفعّل حقل messages.

## اللي بيحصل بعد كده

- الرسائل اللي بتيجي على الرقم التجريبي بتوصل للصندوق على طول، والرد الآلي بيرد عليها، وكل حاجة بتتسجل في قاعدة البيانات.
- الرقم التجريبي بيبعت بس لناس متسجلين في التطبيق (Test numbers). عشان يشتغل مع أي عميل، الرقم لازم يبقى رقمك الحقيقي، وده محتاج مراجعة ميتا (Business verification).
- انستجرام وماسنجر: محتاجين صفحة فيسبوك وحساب انستجرام بزنس، ومراجعة ميتا لنفس الصلاحيات. نفس التطبيق بيخدم التلاتة.

## للمهندس (English)

The adapter lives in `server/channels/meta.mjs` and is wired in the Worker at `GET/POST /webhook`:

- `GET /webhook` answers Meta's subscription handshake against `META_VERIFY_TOKEN`.
- `POST /webhook` normalizes WhatsApp (`whatsapp_business_account`), Messenger (`page`) and Instagram (`instagram`) payloads into one event, stores the inbound message through the same `inbound()` path as the demo, generates the reply, then tries to send it back.
- `sendMessage()` returns `{ ok:false, reason:'not_connected' }` when a channel has no token: the message is still stored and visible in the inbox, so a failed send never loses a customer message.
- `/api/channels` reports which channels are connected.

Secrets the Worker reads: `META_VERIFY_TOKEN`, `META_WHATSAPP_TOKEN`, `META_PHONE_NUMBER_ID`, `META_PAGE_TOKEN`, `META_PAGE_ID`, `META_IG_TOKEN`, `META_IG_ID`. Set them with `wrangler secret put`, never in the repo.

Tested against real payload shapes for all three channels: a WhatsApp webhook created a conversation, matched the warranty rule and produced an Arabic reply; the send step correctly reported `not_connected` because no token is set yet.
