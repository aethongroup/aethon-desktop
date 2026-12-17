# باتشات OMNIVERSE Android

**حالة الاختبار**
- `assets/app.js` (فيه الـ guard) و`assets/index.html` (فيه CSP): اتجرّبوا في **Firefox 161 حقيقي** قدّام mock API خبيث. الأصلي نفّذ الكود المحقون، والمعدّل لأ. التفاصيل في القسم 0 والسكريبتات في `e2e/` وتتعاد.
- ما اتجرّبش في Android WebView نفسه. واتجرّب إن World وTV بيفتحوا بدون أخطاء، لكن عرض الـ WebGL والفيديو نفسه ماتحقّقش منه (متصفح headless).
- النصوص الجديدة في واجهة المتصفح الداخلي مترجمة للعربي فقط (`i18n/ar.json`)، وباقي اللغات بتظهرها بالإنجليزي.
- باتشات الـ Java: **اتعمل لها compile فعلًا** مقابل `android.jar` بتاع API 34 (من 0 أخطاء)، لكن **مااتشغلتش على جهاز أو محاكي**. جرّب قبل ما تنشر.
- الـ Manifest: الـ XML سليم بس ماتبناش APK منه. APK جديد محتاج الـ keystore بتاعك (SENTRIX).

> الـ Java هنا مبنية على كود **مفكوك من الـ APK** (jadx)، فأسماء المتغيرات مش الأصلية. استخدم `native-fixes.diff` كمرجع للتغييرات وطبّقها على الكود الأصلي بتاعك.

---

## 0) الواجهة: `assets/app.js` و`assets/index.html`
انسخهم فوق ملفاتك (ومعاهم `android-app/assets/i18n/ar.json` للترجمة العربية). `app.js` النهائي = **الـ guard + الباتشات**.

**طبقات الحماية (كل طبقة اتجرّبت لوحدها في Firefox حقيقي):**
1. **تنضيف مدخلات الشبكة** (`gi()`): كل رد من الـ API بيتنضّف من `& < > " ' \`` قبل أي عرض، ومفتاح `key` مستثنى.
2. **`gp()`** (المتصفح المدمج) بتبني بـ DOM وتتحقق بـ `new URL()` وبترفض `javascript:`، وجوه تطبيق الأندرويد مفيش iframe (علشان الـ bridge): الصفحة الخارجية بتتفتح في **`BrowserActivity`** (متصفح منفصل من غير bridge) لو الـ APK فيه `openBrowser`، وإلا في المتصفح الخارجي.
3. **`omni-html-guard.js`** (حوالي 4.4KB، متضمّن في أول `app.js`، وموجود كمان لوحده): بيغطي **كل** `innerHTML` (89 مكان) و`insertAdjacentHTML` (2) يعني حوالي 316 نقطة إدخال، من غير ما تتعدّل واحدة واحدة. بيعمل parse للـ HTML مرة واحدة جوه `<template>` (خامل: مفيش handlers ولا تحميل)، ينضّف الـ DOM (يشيل `on*` و`<script>` و`<iframe>` و`javascript:` و`srcdoc`...)، وبعدين ينقل العقد للصفحة. **مفيش إعادة serialize** فمفيش mutation-XSS. لو حصل خطأ بيرجع للسلوك العادي مع تنضيف، فمايكسرش التطبيق.
4. **CSP** في `index.html`: `script-src 'self'` (التطبيق مفيهوش inline scripts ولا handlers، اتأكدت). `style-src 'unsafe-inline'` لازم لأن التطبيق بيستخدم `style=`.

**نتايج الاختبار (Firefox 161 حقيقي):**
- 35 payload: **20 بتنفّذ JS من غير الـ guard، و0 معاه** (img/svg/a/iframe/form/details/attr-breakout/mXSS وأشكال مموّهة زي `jav&#x09;ascript:`).
- الـ guard لوحده على `app.js` **الأصلي** (من غير أي باتش تاني): الدليل وصفحة الـ world والعنوان المكتوب كلهم 0.
- `markup` عادي: **14 من 14** متطابق مع/بدون الـ guard. 17 شاشة (كل الـ 15 تطبيق بما فيهم World ثلاثي الأبعاد وTV، وصفحتين عناوين): **17 من 17** متطابقة، وبدون أي خطأ JS. الـ CSP كمان فتح كل الـ 15 تطبيق من غير violation من التطبيق نفسه.

**حدود لازم تعرفها:**
- الـ guard بيمنع **تنفيذ** الكود، لكن مابيمنعش حقن HTML شكلي (زرار أو لينك مزيّف، أو صورة تتبّع). ده محتاج escape في المكان نفسه لو فارق معاك.
- الاختبار على Firefox، مش Android WebView. جرّب على الجهاز، خصوصًا على WebView قديم (الكود مابيعتمدش على `replaceChildren`).
- الكود اللي بينفّذه Java بـ `evaluateJavascript` المفروض مايتأثرش بالـ CSP، لكن برضه جرّبه.

---

## 0.5) نشر نسخة الويب (PWA) والكاش: مهم
الملفات في `pwa/`: `index.html` (فيه CSP و`app.js?v=30`)، و`sw.js` (cache stamp جديد)، و`_headers` (`no-cache` على `app.js` و`app.css`).
اتجرّب في Firefox بـ service worker حقيقي وhost بيكاشي `app.js` سنة:
- **نشر صح** (الملفات التلاتة): النسخة الجديدة وصلت من **أول reload**.
- **نشر ناقص** (`app.js` بس وبنفس `?v=29`): المستخدمين فضلوا على النسخة **القديمة المصابة** حتى بعد 3 reloads.
فمع كل نشر: غيّر `?v=` في `index.html` وغيّر `CACHE` في `sw.js`. جوه الـ APK مفيش المشكلة دي لأن الملفات جوه التطبيق.

---

## 1) AndroidManifest.xml

```xml
<!-- ظهور تطبيقات التلفزيون (LEANBACK-only) في درج التطبيقات على أندرويد 11+ -->
<queries>
    <intent>
        <action android:name="android.intent.action.MAIN"/>
        <category android:name="android.intent.category.LAUNCHER"/>
    </intent>
    <intent>
        <action android:name="android.intent.action.MAIN"/>
        <category android:name="android.intent.category.LEANBACK_LAUNCHER"/>
    </intent>
</queries>

<!-- المتصفح المنفصل للمواقع الخارجية (من غير bridge). جوه <application> -->
<activity
    android:name=".BrowserActivity"
    android:exported="false"
    android:theme="@android:style/Theme.DeviceDefault.NoActionBar"
    android:configChanges="orientation|screenSize|screenLayout|keyboardHidden|keyboard|navigation|smallestScreenSize|uiMode"/>

<!-- علشان زر Uninstall يشتغل (target 28+) -->
<uses-permission android:name="android.permission.REQUEST_DELETE_PACKAGES"/>

<!-- علشان طلب الميكروفون يتقبل (الكود بيطلبه بس مش معلن) -->
<uses-permission android:name="android.permission.RECORD_AUDIO"/>
```

---

## 2) الـ Java (compile-verified): الملف `native-fixes.diff`

### MainActivity.java
| # | التغيير |
|---|---|
| A | `onPermissionRequest`: بيوافق على **الميكروفون بس**، ولأصل التطبيق (`appassets.androidplatform.net`) بس. أي حاجة تانية (كاميرا، أو frame من دومين تاني) بتترفض. |
| B | `Bridge.begin/chunk/end`: بقوا `synchronized`، وأي فشل في الحفظ بيقفل الـ stream ويظهر Toast `Save failed`. `chunk`/`end` بيتجاهلوا لو مفيش تحميل شغّال. |
| C | `onDestroy()` جديد: بيمسح `OmniNotifications.ui` ويعمل `web.destroy()` (تسريب الذاكرة). |
| D | `version()` بترجّع `versionName` الحقيقي بدل `"2.0.0"`. |
| E | اتشال طلب "كل الملفات" التلقائي بعد 2.5 ثانية من أول تشغيل. الواجهة لسه بتطلبه لما المستخدم يفتح تطبيق الملفات. |
| G | `Native.openBrowser(url)` جديدة: بتقبل **http/https بس** (طول ≤ 4096 وفيها host) وتفتح `BrowserActivity`. |

### BrowserActivity.java (ملف جديد، compile-verified)
متصفح منفصل للمواقع الخارجية، **من غير `addJavascriptInterface`** (مفيش طريقة يوصل بيها أي موقع لـ `OmniNative` أو `OmniApp`).
- بيقبل http/https بس من الـ Intent، وأي scheme تاني (`intent:` و`market:` و`file:` و`content:` و`javascript:`...) بيتحجب.
- `setAllowFileAccess(false)` و`setAllowContentAccess(false)` وSafe Browsing شغّال. الصلاحيات (ميكروفون/كاميرا/موقع) بتتحجب افتراضيًا.
- شريط علوي بسيط: ✕ إغلاق، العنوان، ↗ فتح خارجي. الـ Back بيرجع صفحة ثم يقفل. التحميلات بتتفتح خارجيًا.
- مااتجرّبش على جهاز. مفيش دعم ملء الشاشة للفيديو ولا file chooser (ممكن يتضافوا لو احتجتهم).

### OmniNotifications.java
| # | التغيير |
|---|---|
| F | السطر `…getPackageName().equals(str);` كان بلا أثر، بقى `if (…) continue;`، يعني إشعارات التطبيق نفسه مابقتش بتظهر في القايمة. (الـ caller بيمرّر `getPackageName()` فالقصد واضح.) لو القصد غير كده امسح الـ if. |

> ملاحظة: الـ `OmniNotifications.java` اتعاد كتابته نضيف (jadx كان فاقد try/catch)، والسلوك زي الأصل ما عدا بند F.

---

## 3) امسح الملفات اللي مش مستخدمة
- `Splash.java` (مفيش حد بينادي عليه، وفيه `setAllowFileAccess(true)`) و`assets/splash_icon.png`
- `assets/concepts/` و`assets/_headers` و`assets/robots.txt` و`assets/sw.js` (ملهمش لازمة جوه الـ APK)

---

## 4) ثغرة الـ bridge
اتقفلت بطبقتين: (1) `app.js` ما بيحمّلش iframe جوه التطبيق، (2) الصفحات الخارجية بتتفتح في `BrowserActivity` اللي مالهاش bridge أصلًا (بتتجرّب في Firefox بـ mock للـ bridge: الزرار بيبعت الرابط **بعد تنضيفه** لـ `openBrowser`، ومفيش iframe، ومع APK قديم من غير `openBrowser` بيرجع لفتح المتصفح الخارجي).
اختياري لو عايز تشدّد أكتر: `androidx.webkit` ← `WebViewCompat.addWebMessageListener(web, "OmniNative", Set.of("https://appassets.androidplatform.net"), listener)` بدل `addJavascriptInterface`، لكنها محتاجة تعيد كتابة نداءات الـ bridge في JS على `postMessage`.

## 5) السيرفر
شوف `omniverse-api/` (الـ Worker المحصّن، 77 فحص على workerd الحقيقي). تنضيف العميل لوحده مايكفيش، لأن الـ PWA وأي عميل تاني لسه مكشوفين لحد ما السيرفر يتحدّث.
