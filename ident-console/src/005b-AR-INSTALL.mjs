// Arabic for the install-help text added to the get page. Kept in its own module so the
// existing 005-LANG.mjs, which is one long line, is not rewritten for five strings.
// The three steps quote the words Android itself shows: "Install unknown apps", the browser
// name, and "Allow from this source".
Object.assign(AR, {
  'If Android asks about unknown apps': 'لو أندرويد سأل عن التطبيقات غير المعروفة',
  'Android shows: your phone is not allowed to install unknown apps from this source. Tap Settings.': 'أندرويد بيقول: مش مسموح لهاتفك يثبّت تطبيقات غير معروفة من المصدر ده. دوس الإعدادات.',
  'On the Install unknown apps screen, tap the browser you are using.': 'في شاشة "تثبيت تطبيقات غير معروفة" دوس على المتصفح اللي بتستخدمه.',
  'Turn on Allow from this source, then go back and tap Install.': 'شغّل "السماح من هذا المصدر"، وبعدين ارجع ودوس تثبيت.',
  'Closed for now: the file the server serves is not the file the version feed describes, so the download is withheld until they match.': 'مقفول مؤقتاً: الملف اللي السيرفر بيقدّمه مش نفس الملف اللي نشرة الإصدارات بتوصفه، فالتحميل متوقف لحد ما يتطابقوا.'
});
