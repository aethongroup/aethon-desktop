# Sentrix — النسخة الحقيقية (Server)

> لنشره على سيرفر بـ HTTPS تلقائي: اقرا **DEPLOY.md** (Docker + Caddy + نسخ احتياطي يومي، سكريبت تثبيت جاهز).

نفس المحرك اللي في الديمو، بس شغّال على سيرفر Node: الـ webhooks والـ cron والـ SMTP وSlack والـ secrets بتشتغل بجد. البيانات في قاعدة SQLite (ملف واحد)، وكل عميل ليه workspace منفصل بالـ workflows والتشغيلات والـ secrets بتاعته.

## التشغيل
    node server.js                 # محتاج Node 22.13 أو أحدث (فيه SQLite جاهز)، من غير أي مكتبات
    # افتح http://localhost:3000

قبل ما تفتحه على النت: حط مفتاح (من غيره أي حد يوصل للبورت بيتحكم في المحرك)
    SENTRIX_API_KEY=مفتاح-طويل-عشوائي node server.js
وفي الواجهة اكتب المفتاح في خانة API key واضغط Connect.

## Docker
    docker build -t sentrix . && docker run -p 3000:3000 -e SENTRIX_API_KEY=... -v sentrix-data:/app/data sentrix

## الإعدادات (متغيرات بيئة، شوف .env.example)
- `SENTRIX_SECRET_NAME` ← بتتقري في الـ workflow كـ `{{secrets.NAME}}` (مثلاً SENTRIX_SECRET_ANTHROPIC_KEY للـ node بتاع Claude)
- `SENTRIX_SMTP_HOST / PORT / USER / PASS / FROM` ← للإيميل
- `SENTRIX_WEBHOOK_TOKEN` ← اختياري، المتصل لازم يبعته في هيدر `x-sentrix-token`
- `SENTRIX_DB` ← مكان ملف SQLite (لو لقى `data/sentrix.json` قديم بيستورده مرة واحدة في الـ workspace الرئيسي)
- `SENTRIX_ENC_KEY` ← مفتاح تشفير الـ secrets (لو مش موجود بيتعمل ملف `.sentrix.key` جنب القاعدة، خدّ منه نسخة احتياطي)
- `SENTRIX_RETENTION_DAYS` ← لمسح التشغيلات القديمة

## الـ Workspaces والـ Secrets
كل طلب API بيروح لـ workspace حسب هيدر `x-workspace` (الافتراضي `main`). `GET/POST /api/workspaces` للقايمة والإنشاء. كل workspace ليه `PUT/DELETE /api/secrets/NAME` بالقيم مشفّرة ومش بترجع تاني. الـ workspaces التانية مش بتشوف secrets السيرفر (`SENTRIX_SECRET_*`) ومحجوب عنها الاتصال بالعناوين الداخلية.

## الـ Webhooks
بعد ما تفعّل الـ workflow: `POST /hooks/<workflowId><path>` (ضيف `?wait=1` عشان يستنى النتيجة). والـ wait.webhook بيكمّل على `POST /hooks/resume/<token>`.

## الحسابات والأدوار وتسجيل الدخول
أول مرة: افتح الواجهة، اكتب `SENTRIX_API_KEY` في خانة المفتاح، واضغط **Create admin**. ده بيعمل أول مالك (Owner) ويقفل الـ setup بعدها.
الأدوار لكل workspace: **owner / admin** (كل حاجة + الأعضاء والـ secrets)، **editor** (يعدّل ويشغّل ويوافق)، **viewer** (قراءة بس).
من تبويب **Users**: ضيف عضو بإيميل وباسورد، أو سيب الباسورد فاضي عشان يتبعتله دعوة (بينضم أول ما يسجّل دخول بنفس الإيميل).
- `SENTRIX_ALLOW_SIGNUP=1` ← أي حد يسجّل بنفسه ويتعمله workspace خاص بيه ويبقى Owner فيه (للـ SaaS)
- `SENTRIX_SELF_SERVE=1` ← المستخدمين الحاليين يقدروا يعملوا workspaces جديدة
- `SENTRIX_PUBLIC_URL=https://app.example.com` ← لازم مع Google وGitHub وSSO (بيتحط في عنوان الـ callback)

### Google / GitHub / SSO الشركات
سجّل تطبيق عند المزوّد، واستخدم الـ callback `SENTRIX_PUBLIC_URL/auth/<google|github|sso>/callback`:
- Google: `SENTRIX_GOOGLE_CLIENT_ID`, `SENTRIX_GOOGLE_CLIENT_SECRET`
- GitHub: `SENTRIX_GITHUB_CLIENT_ID`, `SENTRIX_GITHUB_CLIENT_SECRET`
- SSO (أي OpenID Connect: Okta, Entra ID, Auth0, Keycloak): `SENTRIX_OIDC_ISSUER`, `SENTRIX_OIDC_CLIENT_ID`, `SENTRIX_OIDC_CLIENT_SECRET`، واختياري `SENTRIX_OIDC_NAME` (اسم الزر) و`SENTRIX_OIDC_DOMAINS=acme.com` (اللي إيميلهم من الدومين ده بيتعملهم حساب تلقائي) و`SENTRIX_OIDC_WORKSPACE` و`SENTRIX_OIDC_ROLE`.
الحساب بيتربط بالإيميل بس لو المزوّد قال إنه متأكَّد منه. وفوق ده كل عميل يقدر يربط مزوّد الـ SSO بتاعه (الجزء اللي تحت).

## ملاحظات أمان
- حط `SENTRIX_API_KEY` وشغّل السيرفر ورا HTTPS (nginx / Caddy) وضيف `SENTRIX_TRUST_PROXY=1`. من غير مفتاح ومن غير حسابات السيرفر بيشتغل في "open mode".
- الباسوردات scrypt، والـ sessions بتتخزن مشفّرة (hash)، وفيه حد أقصى لمحاولات الدخول الغلط.

## الـ AI Agent (node اسمه `ai.agent`)
موديل بيستخدم أدوات في حلقة لحد ما يخلّص المهمة. بيشتغل على Claude أو OpenAI أو Ollama أو أي API متوافق مع OpenAI (Groq, OpenRouter, vLLM...). مثال لإعدادات الـ node:

    { "provider": "anthropic", "apiKey": "{{secrets.ANTHROPIC_KEY}}", "model": "claude-sonnet-5-5",
      "system": "You are a support agent.", "prompt": "{{trigger.body.question}}",
      "tools": ["search", "db", "workflow", "http"],
      "searchProvider": "brave", "searchKey": "{{secrets.BRAVE_KEY}}",
      "workflows": ["Send invoice"], "safeWorkflows": [],
      "httpAllow": ["https://api.example.com/v1/"],
      "approval": "sensitive", "maxSteps": 8 }

- **provider:** `anthropic` | `openai` | `ollama` | `openai-compatible` (الأخيرين محتاجين `baseUrl`). الموديلات المحلية (Ollama) على نفس السيرفر محتاجة `SENTRIX_ALLOW_PRIVATE=1`، وبتشتغل في الـ workspace الرئيسي بس، لأن workspaces العملاء ممنوعة من العناوين الداخلية.
- **الأدوات (`tools`):** `search` بحث ويب (Brave أو Tavily أو SerpAPI حسب `searchProvider`)، `db` (قراءة وكتابة سجلات في collections، `dbMode: "read"` للقراءة بس، و`dbCollections` قايمة مسموح بيها)، `workflow` (يشغّل workflows من `workflows` بس)، `http` (يكلّم روابط تحت `httpAllow` بس، وتقدر تحط هيدرز ثابتة فيها مفتاح في `httpHeaders` والموديل نفسه ما بيشوفهاش).
- **الموافقة (`approval`):** الافتراضي `sensitive`: أي طلب http غير GET، وحذف سجل، وتشغيل أي workflow مش مكتوب في `safeWorkflows` بيوقّف التشغيل ويظهر في تبويب **Approvals**. لما توافق الـ Agent بيكمّل من نفس النقطة، ولو رفضت الموديل بياخد رسالة الرفض ومبيعيدش المحاولة. `always` يطلب موافقة على كل أداة، و`never` من غير موافقة.
- **الحماية:** قايمة المسموح إلزامية، فمن غيرها الحفظ بيترفض. نتايج الأدوات بترجع للموديل كنص خام، فأي صفحة أو رد من API ممكن يحاول يوجّهه (prompt injection)، وده سبب إن الموافقة مرتبطة بالأداة مش بنص الموديل. حط الحاجات اللي بتبعت أو بتدفع في workflows وماتكتبهاش في `safeWorkflows`.
- **القاعدة:** السجلات بتتخزن لكل workspace لوحده. شوفها من `GET /api/db` و`GET /api/db/<collection>`.
- **الحدود:** 8 خطوات افتراضياً (حد أقصى 20)، 8 أدوات في الدور الواحد، ومهلة 3 دقايق. لو السيرفر وقف أثناء تشغيل، الـ Agent بيبدأ من الأول (الحاجات الخطرة ماكانتش اتنفذت من غير موافقة).
- الـ Dry run ما بيكلّمش الموديل ولا أي أداة.

## القوالب (تبويب Templates)
22 قالب جاهز، ضغطة وحدة وبيتعمل منه workflow غير مفعّل عشان تعدّل عليه. الجديد: **AI** (وكيل دعم، موجز بحث صباحي، وكيل بيطلب موافقة، تقييم عملاء محتملين، تنبيه عميل زعلان، رد إيميل بموافقة، مهام من محاضر الاجتماعات)، و**Sales** و**Data** و**Finance** (تذكير فواتير متأخرة) و**Messaging** و**Monitoring**.
كل قالب بيقول في `needs` الـ secrets اللي محتاجها (زي `ANTHROPIC_KEY`)، ضيفها من تبويب **Secrets** قبل ما تفعّل الـ workflow.
في node اسمه `data.json` فيه خيار `lenient: true` بيفهم رد الموديل حتى لو جه جوه ```json أو حواليه كلام، والقوالب بتستخدمه.

## SSO لكل عميل (تبويب Company login، للـ Owner بس)
كل workspace يربط مزوّد OpenID Connect بتاعه (Okta, Entra ID, Auth0, Keycloak...):
1. سجّل تطبيق عند المزوّد واستخدم الـ redirect URL اللي بيظهر في الصفحة: `SENTRIX_PUBLIC_URL/auth/org/callback`.
2. اكتب الـ Issuer والـ Client ID والـ Secret والدومينات (مثلاً `acme.com`) والدور اللي ياخده الموظفين (editor / viewer / admin، مش owner).
3. **إثبات ملكية الدومين:** ضيف في الـ DNS سجل TXT اسمه `_sentrix-verify.acme.com` وقيمته `sentrix-verify=...` (بيظهر في الصفحة) واضغط Verify. من غير الإثبات الدومين مش شغّال، والدومين المُثبَّت عند workspace ما ينفعش workspace تاني يثبته. ده اللي بيمنع أي عميل يدخل بإيميلات شركة غيره.
4. الموظف يضغط **Company login** في صفحة الدخول ويكتب إيميل الشغل، فيتحوّل لمزوّد شركته. الحساب بيتعمل تلقائي لأول مرة. الدعوة الصريحة (لو فيه) دورها بيغلب الدور الافتراضي.
- السيرفر بيرفض أي Issuer يشاور على عناوين داخلية (إلا لو `SENTRIX_ALLOW_PRIVATE=1`)، والـ HTTPS إلزامي (الاستثناء localhost للتجربة).
- مفيش حالياً "إجبار SSO" يمنع الدخول بالباسورد، ولا SCIM لسحب الموظفين اللي مشيوا تلقائياً.

## الدعوات
من تبويب **Users**: ضيف إيميل من غير باسورد فيتبعتله دعوة (لو `SENTRIX_SMTP_HOST` متظبط بيوصله إيميل بالرابط، وإلا بيتقاله يدخل بنفس الإيميل). الدعوات المعلّقة بتظهر تحت الجدول وتقدر **Revoke**.

## الفواتير والاشتراكات (Stripe)
من غير `SENTRIX_STRIPE_KEY` مفيش أي حدود (النسخة الخاصة بيك). ولما تفعّله، كل workspace غير الرئيسي بيشتغل بحدود خطته.
1. في Stripe اعمل Products/Prices شهرية، وفعّل **Customer portal**.
2. المتغيرات: `SENTRIX_STRIPE_KEY` (sk_...)، `SENTRIX_STRIPE_WEBHOOK_SECRET` (whsec_...)، `SENTRIX_STRIPE_PRICE_PRO` و`SENTRIX_STRIPE_PRICE_BUSINESS`، و`SENTRIX_PUBLIC_URL`.
3. في Stripe Webhooks ضيف العنوان `SENTRIX_PUBLIC_URL/billing/stripe-webhook` بالأحداث: `checkout.session.completed` و`customer.subscription.created` و`customer.subscription.updated` و`customer.subscription.deleted` و`invoice.payment_failed`.
4. الخطط الافتراضية (free / pro / business) وحدودها (workflows, runs/شهر, أعضاء, agent calls/شهر) تتغيّر كلها بـ `SENTRIX_PLANS` كـ JSON: `[{"id":"free","name":"Free","limits":{"workflows":3,"runsPerMonth":100,"members":2,"agentCalls":20}},{"id":"pro","name":"Pro","label":"$29 / month","priceId":"price_...","limits":{...}}]` (لازم خطة `free`).
- Owner بس هو اللي يشتري ويدير الاشتراك (تبويب **Billing**)، والـ admin يشوف الاستخدام.
- التشغيلات اللي بتتحسب: اليدوي والـ webhook والـ cron. الـ dry run والموافقات والـ workflows الفرعية لا. لما الحد يخلص: الـ API بيرد 402، والـ webhook بيرد 402 للمتصل، والـ cron بيتخطّى ويسجّل.
- `past_due` بيحافظ على الخطة مؤقتاً (مهلة)، و`canceled` بيرجّع للخطة المجانية. الـ webhook بيتأكد من التوقيع ومن التوقيت (ضد التكرار)، وبيتجاهل الأحداث الأقدم.
- مدراء المنصة (اللي بيشغّلوا الخدمة) مش بيتحسبوا كمقاعد، و`SENTRIX_MAX_WORKSPACES_PER_USER` (الافتراضي 3) بيحدّد كام workspace يقدر المستخدم يملك.

## استرجاع كلمة المرور وتأكيد الإيميل
- محتاج `SENTRIX_SMTP_*` و`SENTRIX_PUBLIC_URL`. من غيرهم السيرفر ما بيبعتش إيميلات ولا بيعرض "نسيت كلمة المرور".
- اللي بيسجّل بنفسه بيوصله رابط تأكيد. **الدعوات المعلّقة على إيميله ما بتتفعّلش غير بعد التأكيد**، عشان محدش يسجّل بإيميل حد تاني ويسحب دعواته. الدخول بـ Google أو GitHub أو SSO بيعتبر الإيميل مؤكَّد من المزوّد.
- روابط الإيميل بتتبني من `SENTRIX_PUBLIC_URL` بس، مش من هيدر Host، فمحدش يقدر يخلّي السيرفر يبعت رابط يشاور على موقعه. الرابط يشتغل مرة واحدة (ساعة للاسترجاع، 3 أيام للتأكيد)، والاسترجاع بيخرّج كل الجلسات القديمة.
- لو مفيش SMTP: مدير المنصة يقدر يضبط باسورد أي عضو من تبويب Users.

## بياناتك وخصوصيتك (تبويب Settings)
- **تغيير كلمة المرور**، و**تصدير بيانات الـ workspace** (الأتمتة والسجلات والأعضاء كملف JSON، من غير الأسرار وسجل التشغيلات)، و**حذف الـ workspace** بكل بياناته (للـ Owner، بيطلب كتابة الاسم، ومش بيسمح لو فيه اشتراك شغّال في Stripe عشان ما يكمّلش يخصم)، و**حذف حسابي** (مش بيسمح لو انت المالك الوحيد لـ workspace).
- مدير المنصة ما يقدرش يحذف حسابه من هنا، عشان الخدمة ما تفضلش من غير أدمن.

## سجل التدقيق والمراقبة
- تبويب **Audit** بيسجّل كمان إضافة وحذف الأعضاء وتغيير أدوارهم وتعطيلهم، والدعوات، وتغيير الأسرار (الاسم بس، مش القيمة)، وإعداد الـ SSO، وبدء الدفع. حذف الـ workspace بيتسجّل في الـ workspace الرئيسي.
- السيرفر بيطبع سطر JSON لكل طلب (الطريقة والمسار والحالة والزمن وعنوان الزائر). التوكنز في الروابط بتتخفي، والـ headers والـ bodies عمرها ما بتتسجّل. `SENTRIX_LOG=0` يقفله.
- بعد النشر: `node scripts/check-deploy.js https://دومينك مفتاح-الـAPI` بيفحص من بره: الشهادة، وتحويل http إلى https، وHSTS، وإن الـ API مقفول لمجهول، وإن Stripe webhook بيرفض غير الموقّع، وحد حجم الطلب. بيرجع كود خطأ لو فيه مشكلة.
- لو حصل خطأ غير متوقع السيرفر بيحفظ بياناته ويقفل، وDocker أو systemd بيشغّله من جديد.

## الاختبارات
    npm test            # أو: python3 tests/run.py [accounts|agent|sso_billing|mail_reset|privacy|generate|tokens|two_factor|ops|deploy|qr|scim]
374 فحص بيشغّلوا سيرفرات مؤقتة بقواعد بيانات مؤقتة (من غير نت ولا خدمات حقيقية): الحسابات والأدوار وعزل الـ workspaces وتسجيل الدخول بـ Google وGitHub وSSO، والـ AI Agent وأدواته والموافقات، وSSO العملاء وإثبات الدومين والفواتير وتوقيع Stripe، والإيميلات والاسترجاع وحماية الدعوات، والتصدير والحذف، والتوليد بالذكاء الاصطناعي ولوحة المشغّل وحماية الـ webhooks والـ CSP، وتوكنات الـ API، والتحقق بخطوتين، وإجبار SSO، وترحيل قاعدة البيانات والتنبيهات والتحديث التلقائي. بياخد حوالي 15 ثانية، ومحتاج Node 22.13+ وPython 3 بس. شغّله قبل أي نشر وبعد أي تعديل. الاختبارات والـ mocks في مجلد `tests/`.

## أنشئ بالذكاء الاصطناعي (زر في تبويب Workflows)
العميل يوصف اللي عايزه بكلامه، مثلاً: "لما عميل يملا الفورم احفظه في Airtable وبلّغ الفريق على Slack"، فيتولّد workflow جاهز.
- **مضمون إنه صالح:** رد الموديل بيتفحص بنفس الـ validator بتاع المحرر، ولو فيه أخطاء بتترجع للموديل يصلّحها (لحد 3 محاولات). لو فشل ما بيتعملش حاجة وبيتعرض سبب الخطأ.
- **بيتعمل مطفي:** العميل يراجعه الأول ويفعّله. بيتقاله أنهي secrets لازم يضيفها (زي `SLACK_URL`).
- **الأمان:** أي قيمة شكلها مفتاح حقيقي (`sk-...` و`xox...` و`ghp_...`) بتتبدّل بـ `{{secrets.API_KEY}}`. بيحتاج secret اسمه `ANTHROPIC_KEY` في الـ workspace (أو `OPENAI_KEY` مع `provider: "openai"` والـ `model`). بيتحسب من حصة الـ Agent calls في الخطة، وفيه حد أقصى 10 مرات كل 10 دقايق لكل workspace.
- لو عايز توجّهه عبر بوابة أو proxy بتاعك: `SENTRIX_LLM_BASE_URL`.
- الـ API: `POST /api/workflows/generate` بـ `{ "prompt": "..." }`.

## لوحة المشغّل (تبويب Platform، لمدير المنصة بس)
كل الـ workspaces في جدول: الخطة والحالة والمقاعد وعدد الأتمتة والتشغيلات هذا الشهر، وفوقها إجماليات (عدد العملاء، الدافعين، المتأخرين في الدفع، المستخدمين). اضغط على اسم أي workspace تدخل عليه. الـ API: `GET /api/platform`.

## حماية إضافية
- **الـ webhooks:** حد 300 نداء في الدقيقة لكل IP (و4 أضعافه للـ workflow الواحد)، وبعده 429 مع `Retry-After`. غيّره بـ `SENTRIX_HOOK_RATE`.
- **CSP:** كل طلب للواجهة بياخد `Content-Security-Policy` بـ nonce جديد، فلو اتحقن كود في الصفحة (XSS) مش هيشتغل، وده طبقة تانية فوق الحماية الموجودة أصلاً في الواجهة. جرّبت كل الشاشات بالمتصفح والـ CSP شغّال من غير ما يتحجب أي حاجة.

## أمان الحسابات (إضافات)
- **التحقق بخطوتين (2FA):** من Settings، كل مستخدم يقدر يشغّله بأي تطبيق مصادقة (Google Authenticator, Authy, 1Password, Microsoft Authenticator). بتضيف المفتاح اللي بيظهر (أو الرابط)، وبتاخد 8 أكواد استرجاع، كل كود بيشتغل مرة واحدة. بعد كده تسجيل الدخول بكلمة المرور بيطلب كود التطبيق. الكود الواحد ما بيتقبلش مرتين، و5 محاولات غلط بتقفل الجلسة، وتعطيله محتاج كلمة المرور وكود. **رابط استرجاع كلمة المرور بالإيميل ما بيدّيش جلسة لو الـ 2FA شغّال**، لازم تسجّل دخول بالخطوتين. الدخول بـ Google وGitHub وSSO بيعتمد على مزوّد الهوية (أي 2FA هناك).
- **تسجيل الخروج من كل الأجهزة** (Settings): بيقفل كل الجلسات التانية. وبيتعمل تلقائياً عند استرجاع كلمة المرور وتغييرها.
- **توكنات API لكل workspace** (Settings، للـ Owner والـ Admin): للسكريبتات والربط (CI وأنظمة العميل). التوكن بيتخزن مشفّر وبيظهر مرة واحدة، وليه دور (viewer / editor / admin) ومربوط بـ workspace واحد، ومش بيقدر يدير الناس أو الأسرار أو الفواتير أو التصدير أو توكنات تانية، ولا ينشئ أو يحذف workspaces. آخر 20 توكن لكل workspace، وبيتسجّل في الـ Audit باسم `token:الاسم`. استخدمه كـ `Authorization: Bearer sxk_...`.
- **إجبار الدخول بحساب الشركة** (Company login): خيار "إجباري" (مع استثناء المالكين كطريق رجوع لو مزوّد الهوية وقع، أو على الكل). لو اتفعّل، موظفو الدومين المُثبَّت ما يقدروش يدخلوا بباسورد أو استرجاع، وكل جلساتهم بتتقفل فوراً فيدخلوا من الشركة. مدير المنصة دايماً بيقدر يدخل بالباسورد.

## التحديثات المستمرة (شوف `RELEASING.md` و`DEPLOY.md`)
- **إصدارات وملاحظات:** `CHANGELOG.md` بالعربي والإنجليزي بيظهر للمستخدمين في "الجديد" (تحت الصفحة) وبيفتح لوحده أول مرة بعد كل تحديث. الإصدار الحالي: `GET /api/version`.
- **تحديثات آمنة:** قاعدة البيانات بتترقّى على خطوات مرقّمة بعد نسخة احتياطية تلقائية، والبرنامج بيرفض قاعدة أحدث منه. جرّبت ده بقاعدة قديمة حقيقية، وبفشل خطوة في النص (بتتلغي بالكامل).
- **تحديث تلقائي بتراجع تلقائي:** `deploy/auto-update.sh` بياخد نسخة احتياطية، يشغّل الـ image الجديدة، ولو ما بقتش سليمة يرجّع القاعدة والـ image القديمة وينبّهك. جرّبته بـ 9 سيناريوهات (نجاح، فشل مع تراجع، فشل التراجع نفسه، فشل النسخة الاحتياطية، الـ registry مش متاح، صورة فاشلة معروفة...).
- **CI/CD:** GitHub Actions: اختبارات مع كل تعديل، وبناء ونشر image وGitHub Release مع كل تاج `v*`، وDependabot يحدّث الـ base image والـ actions أسبوعياً.
- **إشعار للمشغّل بإصدار جديد:** `SENTRIX_REPO=owner/name` (أو `SENTRIX_UPDATE_URL` لأي feed JSON) فيظهر في تبويب Platform "فيه تحديث".
- **تنبيهات:** `SENTRIX_ALERT_WEBHOOK` (Slack/Discord/Teams) لتشغيل السيرفر والانهيار وفشل الترقية والنسخ الاحتياطي والدفع وملاحظات العملاء.
- **ملاحظات العملاء:** من Settings، وبتظهر لمدير المنصة في تبويب Platform (فكرة / مشكلة / سؤال / إعجاب) مع تنبيه فوري، وعليها حالة (جديد، تمت القراءة، تم التنفيذ).
- **مفاتيح إيقاف:** `SENTRIX_FEATURES_OFF=agent,generate`.

## إضافات 2.2.0
- **SCIM** (Company login ← Automatic user provisioning): الـ Owner بيعمل توكن (بيظهر مرة واحدة) ويديه مع الـ Base URL لـ Okta أو Entra ID أو أي مزوّد. بعدها المزوّد بيضيف الناس ويعدّل أسماءهم ويعطّلهم ويشيلهم لوحده. التعطيل بيقفل جلساتهم فوراً ويمنعهم من الدخول بحساب الشركة. الـ Owners محميين (SCIM ما يقدرش يغيّرهم)، والمسموح بس إيميلات الدومينات المُثبَّتة. **وهو شغّال، تسجيل الدخول بحساب الشركة ما بيعملش حسابات جديدة بنفسه** (اللي اتشال مايرجعش من الباب الخلفي). بيدعم: Users (إنشاء/قراءة/فلتر `userName eq`/ترقيم صفحات/PUT/PATCH بصيغة Entra ID وOkta/DELETE)، ومش بيدعم Groups.
- **فرض التحقق بخطوتين:** Settings ← "Require two-factor for everyone" (Owner). اللي ليهم باسورد وماشغّلوش الـ 2FA بيتوقفوا برسالة واضحة وكود `2fa_required` لحد ما يشغّلوه من الإعدادات (فيه شريط تنبيه في الواجهة). مش بيأثر على توكنات الـ API ولا مدير المنصة ولا اللي بيدخلوا بحساب الشركة. الـ Owner لازم يكون شغّل الـ 2FA لنفسه الأول (عشان ما يقفلش على نفسه).
- **QR code** لإعداد الـ 2FA (مولّد QR مكتوب بدون مكتبات، واتجرّب بفك الكود بـ OpenCV على كل الأحجام من 1 لـ 11 ولكل الـ 8 masks).
- **شريط إعلان** (Platform ← Announcement banner): رسالة (info أو warning، ممكن لها تاريخ انتهاء) بتظهر فوق الواجهة للكل حتى قبل تسجيل الدخول، مثلاً "صيانة الليلة 4:30". و`GET /status` عام (`{ok, announcement}`) تقدر تحطه في أي أداة مراقبة.
- **مقاييس Prometheus:** `GET /metrics` بـ `Authorization: Bearer $SENTRIX_METRICS_TOKEN` (مقفول 404 لو التوكن مش متظبط): الإصدار، وuptime، وعدد الـ workspaces والمستخدمين والأتمتة والتشغيلات حسب الحالة، والموافقات المنتظرة، وتشغيلات الشهر، وطلبات HTTP حسب الفئة، والذاكرة.
- **التشغيلات المجدولة المتخطّاة** (حد الخطة وغيره) بتتسجّل في Audit بدل ما تفضل في اللوج بس (مرة في اليوم لكل سبب).
- **ملفات المستودع** (`.gitignore` و`SECURITY.md` و`CONTRIBUTING.md` وقوالب GitHub): غيّر عنوان الإبلاغ الأمني في `SECURITY.md` قبل ما تنشر المستودع.
