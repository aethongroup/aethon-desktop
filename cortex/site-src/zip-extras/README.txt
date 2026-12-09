OMNIVERSE fixes
===============
android-app/assets/app.js, index.html     -> انسخهم فوق assets/ (مجرَّبين في Firefox 161 حقيقي)
android-app/OMNIVERSE-android-patches.md  -> شرح كل الباتشات + manifest + الاختياري
android-app/native-fixes.diff             -> باتشات الـ Java (compile-verified على android.jar API 34، مااتجرّبتش على جهاز)
android-app/java/*.java                   -> الملفات بعد الباتش (مبنية على كود مفكوك بـ jadx، مرجع)
omniverse-api/                            -> الـ Worker المحصّن (77 فحص على workerd عن طريق Miniflare)
e2e/                                      -> اختبارات المتصفح الحقيقي (Firefox + Selenium + mock API خبيث)
