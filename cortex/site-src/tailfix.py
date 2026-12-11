# Hand fixes for the small non-Latin locales: English phrases and Latin words left inside them.
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
FIX = {
 'el': {
  'Desktop mode has movable windows, a Start menu and keyboard shortcuts. Phone mode has full-screen apps and an app switcher. CORTEX is a web OS in your browser, not a native operating system.':
   'Η λειτουργία επιφάνειας εργασίας έχει κινητά παράθυρα, μενού Έναρξη και συντομεύσεις πληκτρολογίου. Η λειτουργία τηλεφώνου έχει εφαρμογές πλήρους οθόνης και εναλλαγή εφαρμογών. Το CORTEX είναι ένα λειτουργικό σύστημα ιστού μέσα στο πρόγραμμα περιήγησής σας, όχι ένα εγγενές λειτουργικό σύστημα.',
 },
 'he': {
  'A shop front for products. Trading is not enabled in this build.':
   'חזית חנות למוצרים. המסחר אינו מופעל בגרסה זו.',
  'To browse your phone storage, CORTEX needs the Android All files access permission. You grant it in Android settings, and you can remove it there at any time.':
   'כדי לעיין באחסון הטלפון שלך, CORTEX זקוק להרשאת הגישה לכל הקבצים ב-Android. אתה מעניק אותה בהגדרות אנדרואיד, ותוכל להסיר אותה שם בכל עת.',
  'Arctic Blue': 'כחול ארקטי',
  'Quick Builder: pick a template and get a shareable cortex:// address. Saved on this device in this build.':
   'בונה מהיר: בחר תבנית וקבל כתובת cortex:// הניתנת לשיתוף. נשמר במכשיר זה בגרסה זו.',
  'Shared cortex:// directory live; external integration and developer interfaces planned.':
   'ספריית cortex:// משותפת פעילה; אינטגרציה חיצונית וממשקי מפתחים מתוכננים.',
  'CORTEX App Marketplace': 'חנות האפליקציות של CORTEX',
  'Create and manage CORTEX app manifests and starter projects. Project source is not executed by this build.':
   'צור ונהל מניפסטים של אפליקציית CORTEX ופרויקטים למתחילים. קוד הפרויקט אינו מבוצע בגרסה זו.',
  'This screen is yours. Everything you open stays on this device.':
   'המסך הזה הוא שלך. כל מה שתפתח נשאר במכשיר הזה.',
 },
 'uk': {
  'Education world demo: lecture halls and labs will live here.':
   'Демонстрація світу Education: тут будуть аудиторії та лабораторії.',
  'Cyber Yellow': 'Кібер-жовтий',
  'Ember mesh': 'Сітка жарин',
  'Hex gold': 'Золоті шестикутники',
  'Squircle': 'Заокруглений квадрат',
  'Synthwave': 'Сінтвейв',
  'Install built-in apps onto your Home. Free; everything runs on this device.':
   'Встановіть вбудовані програми на головний екран. Безкоштовно; усе працює на цьому пристрої.',
  'Quick Builder: pick a template and get a shareable cortex:// address. Saved on this device in this build.':
   'Швидкий конструктор: виберіть шаблон і отримайте спільну адресу cortex://. Збережено на цьому пристрої в цій збірці.',
  'Shared cortex:// directory live; external integration and developer interfaces planned.':
   'Спільний каталог cortex:// працює; планується зовнішня інтеграція та інтерфейси для розробників.',
 },
 'th': {
  'Desktop mode has movable windows, a Start menu and keyboard shortcuts. Phone mode has full-screen apps and an app switcher. CORTEX is a web OS in your browser, not a native operating system.':
   'โหมดเดสก์ท็อปมีหน้าต่างที่เคลื่อนย้ายได้ เมนูเริ่ม และแป้นพิมพ์ลัด โหมดโทรศัพท์มีแอปแบบเต็มหน้าจอและตัวสลับแอป CORTEX เป็นระบบปฏิบัติการบนเว็บในเบราว์เซอร์ของคุณ ไม่ใช่ระบบปฏิบัติการดั้งเดิม',
  'Quick Builder: pick a template and get a shareable cortex:// address. Saved on this device in this build.':
   'ตัวสร้างด่วน: เลือกเทมเพลตและรับที่อยู่ cortex:// ที่แชร์ได้ บันทึกไว้ในอุปกรณ์นี้ในบิลด์นี้',
  'Worlds render on this device. The shared directory is live in Browser; multiplayer presence comes later.':
   'โลกเรนเดอร์บนอุปกรณ์นี้ ไดเรกทอรีที่แชร์ทำงานอยู่ในเบราว์เซอร์ การปรากฏตัวของผู้เล่นหลายคนจะมาในภายหลัง',
 },
 'fa': {
  'Stream failed. Press next.': 'پخش ناموفق بود. دکمه بعدی را بزنید.',
  'Browse phone storage in Files.': 'فضای ذخیره‌سازی تلفن را در فایل‌ها مرور کنید.',
  'Quick Builder: pick a template and get a shareable cortex:// address. Saved on this device in this build.':
   'سازنده سریع: یک الگو انتخاب کنید و یک آدرس cortex:// قابل اشتراک‌گذاری دریافت کنید. در این دستگاه در این نسخه ذخیره می‌شود.',
  'Shared cortex:// directory live; external integration and developer interfaces planned.':
   'دایرکتوری اشتراکی cortex:// فعال است؛ یکپارچه‌سازی خارجی و رابط‌های توسعه‌دهنده برنامه‌ریزی شده است.',
  'Protect sign-in with a time-based code from an authenticator app. Configure the Worker secret MFA_ENCRYPTION_KEY before enabling this feature.':
   'ورود را با یک کد زمان‌محور از یک برنامه احراز هویت محافظت کنید. پیش از فعال کردن این ویژگی، راز Worker با نام MFA_ENCRYPTION_KEY را تنظیم کنید.',
  'Refresh security center': 'تازه‌سازی مرکز امنیتی',
  'Set up authenticator': 'راه‌اندازی برنامه احراز هویت',
  'Welcome to CORTEX. This is a sample note: tap Edit to change it, Pin to keep it on top, or Delete to remove it.':
   'به CORTEX خوش آمدید. این یک یادداشت نمونه است: برای تغییر آن روی ویرایش ضربه بزنید، برای نگه‌داشتن در بالا روی سنجاق، یا برای حذف روی حذف.',
 },
 'sd': {
  'Drag the background to pan. Ctrl + wheel zooms. Hold the orb and flick toward an app.':
   'پس منظر کي ڇڪيو ته پين ڪريو. Ctrl + ويل سان زوم. گولي کي جهليو ۽ ڪنهن ايپ ڏانهن ڇڪيو.',
  'Synthwave': 'سنٿ ويو',
  'Quick Builder: pick a template and get a shareable cortex:// address. Saved on this device in this build.':
   'تڪڙو بلڊر: هڪ ٽيمپليٽ چونڊيو ۽ شيئر ڪرڻ جي قابل cortex:// ايڊريس حاصل ڪريو. هن ڊوائيس تي هن بلڊ ۾ محفوظ ٿئي ٿو.',
  'Shared cortex:// directory live; external integration and developer interfaces planned.':
   'شيئر ڪيل cortex:// ڊائريڪٽري فعال آهي؛ خارجي انضمام ۽ ڊولپر انٽرفيس جي منصوبابندي ڪئي وئي آهي.',
  'Worlds render on this device. The shared directory is live in Browser; multiplayer presence comes later.':
   'دنيا هن ڊوائيس تي رينڊر ٿين ٿيون. شيئر ڪيل ڊائريڪٽري برائوزر ۾ فعال آهي؛ ملٽي پليئر موجودگي بعد ۾ ايندي.',
  'Cloud endpoint, sign-in, devices and sync.':
   'ڪلائوڊ اينڊپوائنٽ، سائن ان، ڊوائيسز ۽ هم وقت سازي.',
 },
 'ps': {
  'Lavender': 'لیونڈر',
  'Squircle': 'ګرد څلورګوشه',
  'Synthwave': 'سینتویف',
  'The same CORTEX on your phone as an installed app. Signed release build, checked on an emulator; it installs over older CORTEX Android builds because the package id and signing key stay the same.':
   'ستاسو په تلیفون کې ورته CORTEX د نصب شوي ایپ په توګه. لاسلیک شوی ریلیز جوړ شوی، په ایمولیټر کې چک شوی؛ دا د زړو CORTEX Android جوړونو باندې نصب کوي ځکه چې د بستې پېژندنه او د لاسلیک کولو کیلي ورته پاتې کیږي.',
 },
 'yi': {
  'Prev': 'פֿריִערדיקע',
  'Recent network events': 'לעצטיקע נעצווערק געשעענישן',
  'Top': 'אויבן',
 },
 'ur': {
  'Carousel': 'کیروسل',
 },
}
import sys
import json
total = 0
for l, m in FIX.items():
    p = 'public/i18n/%s.json' % l
    d = json.load(open(p))
    missing = [k for k in m if k not in d]
    for k, v in m.items():
        d[k] = v
    open(p, 'w').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
    total += len(m)
    print(l, len(m), 'missing:', missing)
print('total strings fixed:', total)
