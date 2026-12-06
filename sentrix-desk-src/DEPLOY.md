# نشر Sentrix على سيرفر بـ HTTPS

الطريقة دي بتشتغل على أي VPS (Hetzner, DigitalOcean, Contabo, AWS Lightsail...). السيرفر بيشتغل جوه Docker، وCaddy قدامه بيجيب شهادة HTTPS من Let's Encrypt ويجدّدها لوحده.

## قبل ما تبدأ
- سيرفر Ubuntu 22.04 أو 24.04 (1 vCPU و1-2 GB رام تكفي للبداية) بـ IP ثابت.
- دومين (أو subdomain زي `app.yourdomain.com`) وتعمل له **سجل A** على IP السيرفر. لو الدومين على Cloudflare خليه **DNS only** (السحابة الرمادية) على الأقل وقت إصدار الشهادة.
- بورتات 80 و443 مفتوحة (السكريبت بيفتحهم في ufw. لو المزوّد عنده firewall من لوحة التحكم افتحهم هناك كمان).

## التثبيت (٥ دقايق)
    scp sentrix-server.zip root@IP_السيرفر:/opt/
    ssh root@IP_السيرفر
    cd /opt && apt-get update && apt-get install -y unzip && unzip sentrix-server.zip
    cd sentrix && bash deploy/install.sh

السكريبت بيسألك عن الدومين وإيميل الشهادة، وبيركّب Docker لو مش موجود، ويظبط الـ firewall، ويولّد `SENTRIX_API_KEY` و`SENTRIX_ENC_KEY` عشوائيين في `deploy/.env`، ويشغّل كل حاجة، ويحط نسخة احتياطية يومية الساعة 3:15 صباحاً.
في الآخر بيطبع الرابط ومفتاح الـ API. افتح الرابط، اكتب المفتاح، واعمل أول حساب Admin.

**مهم جداً:** انسخ `SENTRIX_ENC_KEY` من `deploy/.env` في مكان آمن (مدير باسوردات). من غيره النسخ الاحتياطية بتفتح بس كل الـ secrets المحفوظة (مفاتيح Anthropic وStripe وغيرها) ما تتفكش.

## بعد التثبيت
تأكد من الإعداد من بره بأمر واحد (بيفحص الشهادة والتحويل لـ https والأمان):

    docker compose exec -T sentrix node scripts/check-deploy.js https://دومينك مفتاح-الـAPI

أي إعدادات إضافية بتتحط في `deploy/.env` وبعدين:

    cd /opt/sentrix/deploy && docker compose up -d

- **الإيميل (SMTP):** `SENTRIX_SMTP_HOST` و`SENTRIX_SMTP_PORT` و`SENTRIX_SMTP_USER` و`SENTRIX_SMTP_PASS` و`SENTRIX_SMTP_FROM`.
- **تسجيل ذاتي للعملاء:** `SENTRIX_ALLOW_SIGNUP=1`.
- **Google وGitHub:** الـ redirect URL عند المزوّد = `https://دومينك/auth/google/callback` و`.../auth/github/callback`. الـ SSO لكل عميل: `https://دومينك/auth/org/callback`.
- **Stripe:** عنوان الـ webhook = `https://دومينك/billing/stripe-webhook`. باقي المتغيرات في `.env.example`.
- شغّل بمفتاح الاختبار (`sk_test_`) الأول وجرّب عملية شراء قبل المفتاح الحقيقي.

## النسخ الاحتياطي والاسترجاع
- النسخ اليومية بتتحفظ جوه الـ volume (`/app/data/backups`) وبتحتفظ بآخر 14 نسخة، وكل نسخة بتتفحص قبل ما تتقبل. ممكن تاخد نسخة دلوقتي: `docker compose exec -T sentrix node --disable-warning=ExperimentalWarning scripts/backup.js`
- **انسخها بره السيرفر كمان** (لو القرص اتعطل النسخ اللي عليه بتروح معاه). مثال نسخة لجهازك:

      docker run --rm -v deploy_sentrix-data:/d -v "$PWD":/out alpine tar czf /out/sentrix-backups.tgz -C /d backups

  أو اعمل cron بـ `rclone` أو `scp` لتخزين خارجي.
- الاسترجاع: `bash deploy/restore.sh` (يعرض النسخ) ثم `bash deploy/restore.sh اسم-النسخة.db`. بيحتفظ بالبيانات الحالية في `before-restore.db`.

## التحديثات
**يدوي:** استبدل ملفات المشروع بالنسخة الجديدة (من غير ما تمس `deploy/.env`) ثم `bash deploy/update.sh`. بياخد نسخة احتياطية الأول.

**تلقائي مع تراجع تلقائي** (الأفضل للإنتاج):
1. انشر الإصدارات على GitHub بالطريقة المشروحة في `RELEASING.md`، فيتبني Docker image لكل إصدار بالتاجات `2.1.0` و`2.1` و`2`.
2. في `deploy/.env`: `SENTRIX_IMAGE=ghcr.io/اسمك/sentrix:2` (التاج `:2` بيتحرّك داخل الإصدار الرئيسي 2 بس، فالتحديثات الكبيرة اللي ممكن تكسر حاجة بتفضل يدوي)، و`SENTRIX_ALERT_WEBHOOK` (رابط Slack أو Discord)، و`SENTRIX_REPO=اسمك/sentrix` عشان مدير المنصة يشوف "فيه تحديث" في تبويب Platform.
3. `docker compose pull && docker compose up -d --no-build`
4. `sudo bash deploy/enable-auto-update.sh 04:30` (يقفل بـ `--off`). كل يوم: بيسحب أحدث image، **بيأخذ نسخة احتياطية الأول** (ولو فشل ما بيحدّثش)، يحتفظ بالـ image القديمة، يشغّل الجديدة ويستنى لحد 2 دقيقة إنها صحيحة (`/health`). لو ما اشتغلتش: **بيوقف، بيرجّع قاعدة البيانات من النسخة اللي أخدها قبل التحديث، وبيشغّل الـ image القديمة**، ويبعتلك تنبيه. الـ image الفاشلة بتتسجّل وما بتتجرّبش تاني لحد ما تنزل أحدث منها. اللوج في `/var/log/sentrix-update.log`.

**ترحيل قاعدة البيانات:** كل تحديث بيرقّي القاعدة على خطوات مرقّمة (`src/migrate.js`) بعد نسخة احتياطية تلقائية باسم `backups/pre-migrate-...db`. والنسخة القديمة من البرنامج **بترفض** تفتح قاعدة اشتغلت عليها نسخة أحدث، بدل ما تبوّظها. لو احتجت ترجع يدوياً: ارجع للـ image القديمة واستعمل `restore.sh` مع نسخة `pre-migrate` أو النسخة اليومية.

**التنبيهات:** مع `SENTRIX_ALERT_WEBHOOK` بتوصلك رسالة عند: تشغيل السيرفر (ومعاه الإصدار)، وترقية قاعدة البيانات، وانهيار السيرفر، وفشل الترقية أو النسخ الاحتياطي، وفشل دفعة عميل، وملاحظات العملاء الجديدة، ونتيجة كل تحديث تلقائي. `SENTRIX_INSTANCE_NAME` بيحط اسم في أولها لو عندك أكتر من سيرفر.

**المراقبة:** `GET /status` عام (للـ uptime monitors زي UptimeRobot)، و`GET /metrics` لـ Prometheus مع `SENTRIX_METRICS_TOKEN`. وتقدر تنشر إعلان صيانة للعملاء من تبويب Platform قبل أي تحديث مجدول.

**مفتاح إيقاف طارئ:** `SENTRIX_FEATURES_OFF=agent,generate` يوقف الـ AI Agent و"أنشئ بالذكاء الاصطناعي" على السيرفر كله فوراً (مفيد لو التكلفة اتخرّبت أو ظهرت مشكلة)، من غير ما تقفل باقي النظام.

## من غير Docker
ركّب Node 22.13+ وCaddy، انسخ المشروع على `/opt/sentrix`، وحط المتغيرات في `/etc/sentrix.env`، وشغّل `deploy/sentrix.service` بـ systemd. استخدم `deploy/Caddyfile` مع `DOMAIN` و`ACME_EMAIL` و`UPSTREAM=127.0.0.1:3000`.

## على منصات مُدارة (Render, Railway, Fly...)
استخدم الـ `Dockerfile`، وركّب volume دايم على `/app/data`، وحط نفس المتغيرات، مع `SENTRIX_PUBLIC_URL=https://دومين-المنصة` و`SENTRIX_TRUST_PROXY=1`. الـ HTTPS بتتكفل بيه المنصة. **شغّل نسخة واحدة بس (instance واحد):** القاعدة SQLite والـ cron بيشتغلوا من عملية واحدة، فمش بيتوسّعوا أفقياً.

## لو فيه مشكلة
- الشهادة ما اتصدرتش: `docker compose logs caddy`. الغالب إن الـ DNS لسه ما وصلش أو البورت 80 مقفول (Let's Encrypt بيتحقق منه). بعد 5 محاولات فاشلة في الساعة بيستنى، فصلّح السبب الأول.
- السيرفر نفسه: `docker compose logs sentrix` و`docker compose ps`. فيه healthcheck على `/health`.
- محاولات الدخول الغلط بتتحدد حسب IP الزائر (الـ proxy بيبعته)، وده معمول تلقائياً في الإعداد ده.

## حدود لازم تعرفها
- ده سيرفر واحد: لو وقع، الخدمة تقف لحد ما ترجع. للتوفّر العالي محتاج قاعدة بيانات مشتركة (Postgres) وأكتر من نسخة، وده مش موجود حالياً.
- مفتاح `SENTRIX_API_KEY` بيدي صلاحية كاملة على كل الـ workspaces. استخدمه للإعداد الأول والأتمتة بس، وللناس حسابات عادية.
- فعّل التحديثات الأمنية التلقائية على السيرفر (`apt install unattended-upgrades`) وادخل بمفتاح SSH بدل الباسورد.
