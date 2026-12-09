# omniverse-api — نسخة محصّنة (Cloudflare Worker)

## الشغل
```bash
npx wrangler kv namespace create OMNI_KV     # حط الـ id في wrangler.toml
npx wrangler deploy
```

## الاختبار (شغّال على workerd الحقيقي عن طريق Miniflare)
```bash
npm i -D miniflare && node test.mjs          # المفروض: RESULT: 77 passed, 0 failed
```

## بيعمل إيه
- **تحقق صارم من المدخلات**: `handle` (3–24 من `a-z 0-9 _ -`)، `slug` (نفس أبجدية التطبيق بما فيها العربي، لحد 40)، `kind` من قايمة مسموحة، `name`/`desc` نص عادي من غير `<>` ولا رموز تحكم أو bidi.
- **تنضيف عند الخروج كمان**: كل world و identity بيتفحص تاني قبل ما يترد، فأي صف قديم متسمّم بيتنضّف أو بيتشال ومايوصلش لعميل.
- **المفتاح** بيتخزّن SHA-256 بس، ومقارنته constant-time.
- **صلاحيات**: مفيش حد يمسح/ينشر إلا بتاعه. حد أقصى 20 world للهوية.
- **حدود**: body ≤ 4KB، rate limit لكل IP، زيارة واحدة محسوبة لكل IP/world/ساعة.
- headers: `nosniff` + `CSP: default-src 'none'`، ومفيش stack traces في الأخطاء.

## لازم تعرف
1. **ده تنفيذ مرجعي بنفس الـ API اللي التطبيق بيكلّمه**، لأن كود الـ Worker الحالي مش متاح هنا. لو عندك Worker شغّال وعايز تحتفظ بيه، انقل منه دوال `cleanText` و`publicWorld` و`publicIdentity` و`readJson` وطبّقها على المدخلات والمخرجات بدل ما تستبدله كله.
2. **الهويات القديمة**: لو كانت مخزّنة بمفتاح clear في حقل `key`، النسخة دي بتقبله مرة واحدة وتحوّله لـ SHA-256 (`keyHash`) وتمسح `key` تلقائيًا عند أول استخدام ناجح. ده بيفترض نفس شكل التخزين (KV: `id:<handle>` و`w:<owner>/<slug>`)؛ لو داتاك الحالية على D1 أو Durable Object محتاج adapter صغير.
3. KV مش atomic: في سباق نادر لو اتنين سجّلوا نفس الـ handle في نفس اللحظة. لو عايز ضمان كامل استخدم D1 أو Durable Object.
4. التغييرات اللي ممكن تلاحظها: handles جديدة 3 حروف على الأقل، وأسماء محجوزة (`aethon`، `admin`، ...)، و`kind` غير معروف بيبقى `community`.
