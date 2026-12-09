# اختبارات المتصفح الحقيقي (Firefox headless + Selenium)

بتشغّل الأبلكيشن الأصلي والمعدّل في Firefox حقيقي قدّام **mock API خبيث**، وتقارن.

```bash
pip install selenium            # + Firefox و geckodriver (أنا استخدمت Firefox 161 من conda-forge)
export FIREFOX_BIN=/path/to/firefox GECKODRIVER_BIN=/path/to/geckodriver E2E_OUT=./shots
mkdir -p shots
python3 prepare.py <assets-الأصلية> <app.js-النهائي> <index.html-بالـ-CSP> <omni-html-guard.js>
bash run.sh xss.py          # الدليل + العنوان المكتوب: الأصلي بينفّذ الكود، المعدّل لأ
bash run.sh directory.py    # صفحة دليل الشبكة (#net-dir) في النسختين + screenshots
bash run.sh csp.py          # الـ CSP لوحده بيوقف التنفيذ؟ وهل بيكسر أي تطبيق؟
```
نتايج آخر تشغيل عندي: الأصلي `__pwned=1` (الكود المحقون اشتغل)، المعدّل `0`، والـ CSP على الأصلي بيحجب الـ handlers (`script-src-attr`) فيفضل `0`، والمعدّل + CSP فتح كل التطبيقات من غير أي violation من التطبيق.

## اختبارات الـ guard
```bash
bash run.sh guardtest.py     # الأصلي + guard لوحده، والمعدّل + guard: الدليل وصفحة الـ world والعنوان المكتوب
bash run.sh regtest.py       # 17 شاشة (كل الـ 15 تطبيق + صفحتين عناوين): الـ DOM متطابق مع/بدون الـ guard
cd guard && python3 unit.py U && python3 unit.py G && python3 compare.py    # 35 payload + markup عادي (14) + سياقات (ul/select/tbody/textarea/svg)
```
آخر نتيجة: بدون guard 20 payload بتنفّذ JS، معاه 0؛ الـ markup العادي 14/14 متطابق؛ الشاشات 17/17 متطابقة.

## اختبار النشر (service worker + الكاش)
```bash
python3 swtest.py <نسخة-الموقع-القديمة> <نسخة-الموقع-الجديدة>
```
بيشغّل الموقع القديم بالـ service worker، يبدّله بالجديد، ويعمل 3 reloads، في سيناريوهين: **(A)** نشر صح (`app.js` + `index.html` بـ `?v=30` + `sw.js` بـ cache stamp جديد) و**(B)** نشر ناقص (`app.js` بس) على host بيكاشي الملف سنة.
نتيجتي: (A) النسخة الجديدة اشتغلت من أول reload، (B) فضل شغّال على القديمة بعد 3 reloads. يعني **لازم تغيّر `?v=` و`CACHE` في `sw.js`** مع كل نشر.

## المتصفح الداخلي في التطبيق
```bash
bash run.sh gptest.py   # gp(): وضع الويب (iframe)، وضع التطبيق مع/بدون openBrowser، ورابط خبيث (بيتبعت منضّف)
```
