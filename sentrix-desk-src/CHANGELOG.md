# Changelog

Each line: English // العربي. This file is shown inside the app ("What's new") and used for release notes.

## 2.2.102 - 2026-12-30
- The console page's dark theme no longer carries the glow, the light theme's corner wash is gone, and the buttons take the colour cycle again. // صفحة الكونسول: الوضع الغامق مبقاش فيه الجلو، وغسيل الكورنر في الوضع الفاتح اتشال، والزرارات رجعت تاخد دورة الألوان.
- A page that changes now carries a new id, so a browser that already had the old shell fetches the new one instead of keeping what it had. // الصفحة اللي بتتغيّر بقى ليها معرّف جديد، فالمتصفح اللي كان معاه الشكل القديم بيجيب الجديد بدل ما يفضل شايله.
- The product's number is written in one place and every surface is stamped from it, so the app and the site carry the same number again. // رقم المنتج بقى مكتوب في مكان واحد وكل واجهة بتاخد ختمها منه، فالتطبيق والموقع بقوا شايلين نفس الرقم تاني.
## 2.2.101 - 2026-12-29
- Undo, redo and duplicate in the editor now read the key you pressed rather than the letter your keyboard layout produces, so Ctrl+Z works on an Arabic layout, where it used to arrive as Ctrl+ئ. // التراجع والإعادة والتكرار في المحرر بقوا بيقروا الزرار اللي ضغطته مش الحرف اللي تخطيط الكيبورد بيطلعه، فالـ Ctrl+Z بقى يشتغل على كيبورد عربي، بعد ما كان بيوصل Ctrl+ئ.
- Delete my account in Settings now actually deletes it: the button was there and the policy promised it, and the server answered "method not allowed", so the only way out was an email. // "احذف حسابي" في الإعدادات بقى بيمسح الحساب فعلاً: الزرار كان موجود والسياسة وعدت بيه، والخادم كان بيرد "method not allowed"، فكان مفيش طريقة تخرج غير إيميل.
## 2.2.100 - 2026-12-29
- The build the app carries and the build the site serves are one number again: the page's build id is now derived from the page's own files instead of the version written beside it, so moving the version no longer changes which build the page says it is, and what you install and what you read about the product agree. // البيلد اللي جوه التطبيق والبيلد اللي الموقع بيخدمه بقوا رقم واحد تاني: معرّف بيلد الصفحة بقى مشتق من ملفات الصفحة نفسها بدل الرقم اللي مكتوب جانبها، فتحريك الإصدار مبقاش يغيّر البيلد اللي الصفحة بتقول إنها هي، واللي بتثبته واللي بتقرا عنه بقوا متفقين.
## 2.2.99 - 2026-12-28
- A path that does not exist on the site now answers with an error a program can read, instead of the site's own page pretending it was found, and the number this build carries is derived from the tree it actually ships, so the app and the site agree on one build again. // أي مسار مش موجود على الموقع بقى بيرد بخطأ يقدر البرنامج يقراه، بدل ما صفحة الموقع نفسها ترد كأنها لقيته، والرقم اللي البيلد ده شايله بقى مشتق من الشجرة اللي بيتشحن بيها فعلاً، فالتطبيق والموقع بقوا متفقين على بيلد واحد تاني.
## 2.2.98 - 2026-12-27
- The console page moved, so the number moved with it: this build carries the console page at v2b7a9f3, and the phone page inside the app is regenerated from that same page, so the app and the site are one number and one build again. // صفحة الكونسول اتغيّرت، فالرقم اتحرك معاها: البيلد ده شايل صفحة الكونسول ببيلد v2b7a9f3، وصفحة الموبايل جوه التطبيق اتعملت من نفس الصفحة، فالتطبيق والموقع بقوا رقم واحد وبيلد واحد تاني.
## 2.2.97 - 2026-12-26
- The app and the site now say which build they are by the same rule: the number written beside the build is the number that produced it, so the build the app carries and the build the site serves can be compared instead of looking like two different things. // التطبيق والموقع بقوا يقولوا هما أنهي بيلد بنفس القاعدة: الرقم المكتوب جانب البيلد بقى هو الرقم اللي طلّعه، فالبيلد اللي جوه التطبيق والبيلد اللي الموقع بيخدمه بقوا ينفعوا يتقارنوا بدل ما يبانوا حاجتين مختلفين.
- The desktop carries the console page the site serves, at build vb2aa43b, so what you install and what you read about the product are the same page. // الديسكتوب شايل نفس صفحة الكونسول اللي الموقع بيخدمها، ببيلد vb2aa43b، فاللي بتثبته واللي بتقرا عنه بقوا نفس الصفحة.
## 2.2.96 - 2026-12-25
- The console page and the desktop are the same build again: this release carries the page the site serves, regenerated under identity definition 6, so the build id inside the app is the one you can read on the site. // صفحة الكونسول والديسكتوب بقوا نفس البيلد تاني: الإصدار ده شايل الصفحة اللي الموقع بيخدمها، مولّدة تحت تعريف الهوية رقم 6، فمعرّف النسخة اللي جوه التطبيق هو نفسه اللي تقدر تقراه على الموقع.
## 2.2.95 - 2026-12-25
- IDENT's number and its family release agree again: 2.2.94 was spent by the phone build without a family release behind it, so the web tree said 2.2.94 while the newest release was 2.2.93 and the site could not deploy. This release is the family number for the whole product, and the desktop carries the same console page the site serves. // رقم IDENT وإصدار العائلة بقوا متفقين تاني: 2.2.94 اتصرف في بيلد الموبايل من غير إصدار عائلة وراه، فشجرة الويب كانت بتقول 2.2.94 وآخر إصدار كان 2.2.93 والموقع مقدرش ينشر. الإصدار ده هو رقم العائلة للمنتج كله، والديسكتوب شايل نفس صفحة الكونسول اللي الموقع بيخدمها.
## 2.2.93 - 2026-12-25
- The desktop carries the console page the site serves, including the canvas whose nodes are lit from underneath and whose page id is the one its own generator builds - so what you install and what you read about the product are the same page. // الديسكتوب بقى شايل نفس صفحة الكونسول اللي الموقع بيخدمها، بالكانفس اللي نودزها مضيئة من تحت ومعرّف الصفحة اللي مولدها نفسه بيطلعه — فاللي بتثبته واللي بتقرا عنه بقوا نفس الصفحة.
## 2.2.92 - 2026-12-25
- The console's primary action and the light under the bottom are driven by one clock again, so the page no longer shows a colour the rest of the console does not use, and the console talks to the endpoints the site actually serves. This build also carries the page the previous release left behind: the site was serving bytes from before two console commits, and this is the build that makes the page and the tree agree. // زرار الكونسول الأساسي والنور اللي تحت بقوا ماشيين على ساعة واحدة تاني، فالصفحة مبقاش فيها لون الكونسول مش بيستعمله، والكونسول بقى بيكلم نفس العناوين اللي الموقع بيخدمها. البيلد ده كمان شايل الصفحة اللي الإصدار اللي قبله سابها وراه: الموقع كان بيخدم بايتات من قبل كوميتين في الكونسول، وده البيلد اللي بيخلي الصفحة والشجرة يتفقوا.
## 2.2.91 - 2026-12-25
- The nodes on the canvas are glass now: the light sits behind each node instead of on top of it, and the links between them are lit from underneath, so the canvas reads as one lit surface instead of boxes with a shadow. // النودز على الكانفس بقت جلاس: النور بقى ورا كل نود مش فوقها، والخطوط اللي بينهم بقت مضيئة من تحت، فالكانفس بقى سطح واحد منوّر بدل صناديق ورا كل واحدة ظل.
## 2.2.90 - 2026-12-24
- Counts in the console are written in the form each language actually uses: Arabic now has its own words for zero, one, two, a few, many and other instead of one shape forced onto all six, and a count that is missing a form says so rather than falling back to a number. // الأعداد في الكونسول بقت بتتكتب بالشكل اللي كل لغة بتستعمله فعلاً: العربي بقى ليه كلمة لكل حالة — صفر وواحد واتنين وشوية وكتير وتاني — بدل شكل واحد يتفرض على الستة، والعدد اللي ناقصه حالة بيقول كده بدل ما يرجع لرقم.
## 2.2.89 - 2026-12-23
- The update card now appears whenever a newer version exists, even if you open the app a few seconds after it started, and pressing Update now writes down every step it takes so a failed update can be read instead of guessed at. // كارت التحديث بقى يظهر طول ما فيه نسخة أحدث، حتى لو فتحت التطبيق بعد ثواني من تشغيله، والضغط على تحديث الآن بقى بيسجّل كل خطوة بيعملها، فأي تحديث يفشل ينفع يتقري بدل ما يتخمّن.
## 2.2.88 - 2026-12-23
- The update card now asks as a person, so the check that runs when the app starts can no longer hide the offer: opening the app a few seconds after launch used to leave you with no card at all, even though the app knew a newer version was there. // كارت التحديث بقى بيسأل باسم الشخص اللي قدام الشاشة، فالسؤال اللي بيحصل مع بداية التشغيل مبقاش يقدر يخفي العرض: كان بيحصل إنك تفتح التطبيق بعد الثواني الأولى فتلافي مفيش كارت خالص، مع إن التطبيق عارف إن فيه نسخة أحدث.
## 2.2.87 - 2026-12-23
- When you press Update now, the app now writes down what it was asked to do before it does it: the check, the download address, the bytes it received, the checksum, the handover to the installer, and the reason if any of those stops. Until today the record ended at "an update is available", so a press that failed could not be told apart from a press that never arrived. // لما بتدوس تحديث الآن، التطبيق بقى بيكتب عمل إيه قبل ما يعمله: السؤال، وعنوان التحميل، وحجم اللي نزل، والتحقق، وتسليم المثبّت، والسبب لو أي خطوة وقفت. لحد النهارده السجل كان بيقف عند "فيه تحديث متاح"، فمقدرناش نفرّق بين ضغطة فشلت وضغطة ما وصلتش أصلاً.
- Every way the app closes now leaves a line in that same log, so an app that disappears on its own can be read afterwards instead of guessed at. // كل طريقة التطبيق بيقفل بيها بقت تسيب سطر في نفس السجل، فالتطبيق اللي بيختفي لوحده بقى ينفع يتقري بعد كده بدل التخمين.
## 2.2.86 - 2026-12-23
- When the app checks for updates it now remembers the version the feed gave it, so a second check that the feed answers with "nothing has changed" no longer reads as "there is no build" - the app can tell you what is available instead of telling you there is nothing. // لما التطبيق بيسأل عن التحديثات بقى بيفتكر النسخة اللي الخادم قالها، فالسؤال التاني اللي الخادم بيرد عليه بـ"مفيش تغيير" مبقاش يتقري كإن مفيش نسخة خالص — التطبيق بقى يقولك إيه المتاح بدل ما يقولك مفيش حاجة.
## 2.2.85 - 2026-12-22
- The console's API and sign-in paths are answered by the API again instead of by the app page, so a sign-in screen can no longer look alive while every request behind it returns a page. // مسارات الـAPI وتسجيل الدخول في الكونسول رجعت تتجاوب من الـAPI بدل صفحة التطبيق، فمبقاش ينفع شاشة الدخول تبان شغالة وكل طلب وراها بيرجع صفحة.
## 2.2.83 - 2026-12-22
- Every language pack now has a provenance record beside it that says where each translated cell came from, and the phone build ships the same records the web app does. // كل حزمة لغة بقى جانبها سجل مصدر بيقول كل خلية مترجمة جاية منين، ونسخة الموبايل بقت شايل نفس السجلات اللي في الويب.
- The web app and the phone page carry the build id their own files derive, so a page cannot say it is a build it is not. // الويب وصفحة الموبايل بقوا شايلين معرّف النسخة اللي ملفاتهم نفسها بتطلعه، فمستحيل صفحة تقول إنها نسخة مش هي.
## 2.2.82 - 2026-12-22
- IDENT's web app and its desktop read one number again after the web tree had drifted past the number that was served, and the phone page the app carries is rebuilt from the newest language packs. // ويب IDENT والديسكتوب رجعوا بيقروا رقم واحد بعد ما شجرة الويب كانت سبقت الرقم اللي بيتخدم، وصفحة الموبايل اللي جوه التطبيق اتبنت من أحدث حزم اللغات.
## 2.2.81 - 2026-12-21
- The phone app is the console itself in one column: the same eleven tabs in the same order, the account line and Log out, Import and Create with AI, and the same Getting started steps, and an automation still runs with no connection. // التطبيق على الموبايل بقى هو الكونسول نفسه في عمود واحد: نفس الـ١١ تبويب بنفس الترتيب، وسطر الحساب وتسجيل الخروج، وImport وCreate with AI، ونفس خطوات البداية، والأتمتة بتشتغل من غير نت.
- The phone build updates itself: it asks the download router for the newest Android build and installs it after checking its sha256, and it keeps the same package id and release key as the store build so either installs over the other. // نسخة الموبايل بتحدّث نفسها: بتسأل راوتر التحميل عن أحدث نسخة أندرويد وبتثبتها بعد ما تتأكد من sha256 بتاعتها، وبنفس معرّف الحزمة ومفتاح التوقيع بتاع نسخة المتجر، فأي واحدة بتتثبت فوق التانية.
## 2.2.80 - 2026-12-21
- The window controls now sit inside the header on the same row as the name and take their room from the header's own end padding and spacing, so the header keeps its exact height at every width - it no longer wraps to an extra row at 1366 or at 1100. // أزرار النافذة بقت جوه الهيدر على نفس سطر الاسم، وبتاخد مكانها من الحشو والمسافات اللي في آخر الهيدر، فالهيدر حافظ على طوله بالظبط في كل المقاسات، ومبقاش بياخد سطر زيادة عند 1366 ولا عند 1100.
## 2.2.79 - 2026-12-21
- When IDENT runs inside the ORBIT window, it draws its own window controls at the start of the header, so close, minimise and maximise live inside the app instead of on a strip above it; opened on its own the page is exactly as it was. // لما IDENT يشتغل جوه شباك ORBIT بقى بيرسم أزرار الشباك بنفسه في أول الهيدر، فالقفل والتصغير والتكبير بقوا جوه التطبيق مش على شريط فوقه؛ ولما تفتحه لوحده الصفحة زي ما هي.
## 2.2.78 - 2026-12-21
- Updating on Windows now tells the installer this is an update, so the app that comes back knows it was updated instead of starting as a fresh install. // التحديث على ويندوز بقى بيقول للمثبت إن ده تحديث، فالتطبيق اللي بيرجع بعد التحديث بيعرف إنه اتحدّث بدل ما يفتح كإنه تثبيت جديد.
- The settings page now says that the signature header keeps its old product name so that anything already using it keeps working, instead of showing the old name as if it were the current one. // صفحة الإعدادات بقت بتقول إن هيدر التوقيع شايل اسم المنتج القديم عشان أي حاجة بتستخدمه تفضل شغالة، بدل ما تعرض الاسم القديم كإنه الاسم الحالي.
## 2.2.77 - 2026-12-21
- The desktop app is called Sentrix now, not IDENT: the app, the installed exe, the uninstaller and the update log all say Sentrix, so the name on the installer matches the name in the app. Your existing settings and data are carried across automatically the first time the renamed app starts, and the old folder is left where it was. // تطبيق الديسكتوب بقى اسمه Sentrix مش IDENT: التطبيق والملف المثبت وملف الإزالة وسجل التحديث كلهم بيقولوا Sentrix، فالاسم اللي على المثبت بقى هو الاسم اللي جوه التطبيق. إعداداتك وبياناتك بتتنقل لوحدها أول مرة التطبيق يفتح بالاسم الجديد، والفولدر القديم بيفضل زي ما هو.
## 2.2.75 - 2026-12-21
- Opening the console moves the colour one visible step along its ring, and the console keeps the theme the window asked for instead of stepping back to the stored one a moment after opening. // كل مرة تفتح الكونسول اللون بيبقى اتحرك خطوة واضحة على دايرته، والكونسول بيمسك الثيم اللي الشباك طلبه بدل ما يرجع للثيم المحفوظ بعد لحظة من الفتح.
- IDENT tells the ORION window the colour it is on, so the strip along the top of the window follows the console's own colour as it drifts. // IDENT بقى بيقول لشباك ORION اللون اللي هو عليه، فالشريط اللي فوق الشباك بيمشي مع لون الكونسول وهو بيتحرك.
## 2.2.74 - 2026-12-20
- Each time you open the console the colour has moved one visible step along its ring, starting from the colour it was on when you left, so a reopen seconds later is a different colour rather than the same pale one. // كل مرة تفتح الكونسول اللون بيبقى اتحرك خطوة واضحة على دايرته، من اللون اللي كان عليه لما سبت، فأي فتح تاني بعد ثواني بيبقى لون مختلف مش نفس اللون الباهت.
## 2.2.73 - 2026-12-20
- The colour cycle runs on both base themes again, along the bottom edge, on a 300-second round, and it resumes where it stopped when the app is reopened. The appearance toggle is Dark and Light; Aurora and Aurora Light are gone. // دورة اللون بقت شغالة على الوضعين الأساسيين، على الحرف السفلي، وبلفة ٣٠٠ ثانية، وبترجع من حيث وقفت لما تفتح التطبيق تاني. زرار المظهر بقى غامق وفاتح، وأورورا وأورورا لايت اتشالوا.
## 2.2.71 - 2026-12-19
- Every button in the console now has depth: a light layer, a dark layer and a pressed state, so a control reads as something you can press. Disabled actions stay flat. // كل الأزرار في الكونسول بقى ليها عمق: طبقة فاتحة وطبقة غامقة وحالة ضغط، فالأزرار بقت تبان حاجة تتضغط. الأزرار المعطّلة بتفضل مبطّحة.
## 2.2.70 - 2026-12-18
- Log in now carries Lift like the other primary actions, so the front door behaves like the rest of the console. Nothing else changes. // زرار تسجيل الدخول بقى شايل Lift زي باقي الأزرار الأساسية، فباب الدخول بقى بيتصرف زي باقي الكونسول. مفيش أي تغيير تاني.
## 2.2.69 - 2026-12-18
- Aurora casts a soft, fixed light from the bottom edge. Its full colour cycle still runs, including gunmetal, while the rest of the interface stays steady. The appearance choices are unchanged.
- Primary actions use Lift: a raised gradient that drops 3 pixels and loses its shadow when pressed. The fill follows Aurora’s colour cycle in both Aurora themes, including gunmetal. Plain Dark and Light retain a static blue accent; secondary controls keep their own treatment.

## 2.2.68 - 2026-12-18
- 2.2.68 removes the Programs tab. The console no longer lists or launches the other DATUM products; the eight remaining tabs keep their order, and an old ?tab=Programs address opens Templates. // ٢.٢.٦٨ بيشيل تبويب البرامج. الكونسول مابقاش بيعرض أو بيفتح منتجات DATUM التانية؛ التمانية تبويبات الباقيين بيفضلوا بنفس الترتيب، وأي عنوان قديم ?tab=Programs بيفتح القوالب.
## 2.2.66 - 2026-12-18
- No change on the desktop itself: this release brings the desk number in line with the console and the phone, which are both 2.2.66, and nothing on the desk screen behaves differently. // مفيش تغيير في تطبيق الكمبيوتر نفسه: الإصدار ده بيوحّد رقم الديسك مع الكونسول والموبايل، والاتنين على ٢.٢.٦٦، ومفيش حاجة على شاشة الديسك بتشتغل بشكل مختلف.
## 2.2.55 - 2026-12-15
- The desktop app carries the same number as the phone again: 2.2.55, so the version a person reads in the app is the version the release lists. // تطبيق الكمبيوتر بقى شايل نفس رقم الموبايل تاني: ٢.٢.٥٥، فالرقم اللي أي حد يقراه في التطبيق هو نفسه اللي الإصدار بيقول عليه.
## 2.2.54 - 2026-12-15
- After an update, the app tells you which version you are on the next time it opens, instead of starting into a new number silently. // بعد التحديث، التطبيق بيقولك إنت على أنهي إصدار أول ما تفتحه، بدل ما يبدأ من غير ما تقرا الرقم الجديد.
- The app no longer asks the system to start it after its package is replaced: that request is refused on Android 13 and later, so it read as working while nothing started. What replaces it is the line above - the app says which version it is when you next open it. // التطبيق مابقاش يطلب من النظام إنه يفتح نفسه بعد ما الحزمة تتغيّر: الطلب ده مرفوض من أندرويد ١٣ وطالع، فكان بيبان شغال وهو مش بيفتح حاجة. اللي حل مكانه هو السطر اللي فوق - التطبيق بيقول إنت على أنهي إصدار لما تفتحه في المرة الجاية.
## 2.2.53 - 2026-12-15
- Sign-up can no longer exhaust the server: there is a limit on how many workspaces one server holds, and sign-up is rate-limited per address, so a loop cannot fill the memory with empty workspaces. // التسجيل مابقاش يقدر يستهلك السيرفر: فيه حد أقصى لعدد مساحات العمل على السيرفر، والتسجيل محدود لكل عنوان، فمفيش لوب يقدر يملا الذاكرة بمساحات فاضية.
- Signing in with a provider is rate-limited too, and a refused sign-up now leaves nothing behind: no half-made account, no workspace. // تسجيل الدخول بمزوّد برضه محدود، والتسجيل المرفوض مابيسيبش حاجة وراه: لا حساب ناقص ولا مساحة عمل.
- A request whose body is not a JSON object is refused with a clear 400 instead of a server error. // أي طلب جسمه مش JSON object بيترفض بـ400 واضح بدل خطأ سيرفر.
- Account and workflow names can no longer collide with built-in object keys: a name like __proto__ or constructor is just an unknown name now. // أسماء الحسابات والشغل مابقتش تتصادم مع مفاتيح الكائنات المدمجة: اسم زي __proto__ أو constructor بقى اسم غير معروف عادي.
- A request that is abandoned or malformed now gets a clear 400 or 408 instead of a dropped connection. // أي طلب متروك أو مشوّه بقى بياخد 400 أو 408 واضح بدل ما الاتصال يتقطع.
## 2.2.52 - 2026-12-15
- In Settings, you can now change your own display name using Your name and Save. This does not change your email, role or account access. // دلوقتي تقدر تغيّر اسم العرض بتاعك من «اسمك» في الإعدادات وتضغط «حفظ»، من غير ما تغيّر بريدك الإلكتروني أو دورك أو صلاحيات حسابك.
- The Windows and Linux packages include this release note in the app. The Mac and Android builds from the original cut do not include this new changelog entry. // نسخ ويندوز ولينكس فيها ملاحظات الإصدار دي جوه التطبيق. نسخ ماك وأندرويد من البناء الأصلي مش فيها الإضافة دي لسجل التغييرات.

## 2.2.50 - 2026-12-14
- The app comes back after its own update. Android closes an app when its package is replaced, and nothing reopened it, so an update moved the bytes and left the person on the home screen. It now starts itself again once the package is replaced, and if the start is refused it stays closed instead of crashing. // التطبيق بيرجع بعد تحديث نفسه. أندرويد بيقفل التطبيق لما الحزمة بتتغيّر، ومكانش فيه حاجة بتفتحه تاني، فالتحديث كان بينقل الملفات ويسيب المستخدم على الشاشة الرئيسية. بقى التطبيق بيفتح نفسه تاني بعد ما الحزمة تتغيّر، ولو الفتح اترفض بيفضل مقفول بدل ما يقع.
- 2.2.48 and the 2.2.49 channel build predate this. Updating to either of them moves the bytes and leaves the app closed; this is the first build that comes back by itself. // ٢.٢.٤٨ وبناء ٢.٢.٤٩ من القناة أقدم من ده. التحديث لأي منهم بينقل الملفات ويسيب التطبيق مقفول؛ البناء ده أول واحد بيرجع لوحده.
- 2.2.50 is the first store build that carries this: 2.2.48 and the 2.2.49 channel build were published without it, so the copy a person installs from the store is the first one that comes back by itself. // ٢.٢.٥٠ أول بناء من المتجر شايل الحاجة دي: ٢.٢.٤٨ وبناء ٢.٢.٤٩ من القناة اتنشروا من غيرها، فالنسخة اللي أي حد بينزّلها من المتجر هي أول واحدة بترجع لوحدها.

## 2.2.48 - 2026-12-14
- The colour drift has a gunmetal moment: as the accent passes between blue and violet it lets go of its hue for about sixteen seconds and reads as cold metal instead of another colour, then picks its colour back up. The five colours are untouched. // الانجراف اللوني بقى فيه لحظة رصاصي: وهو بيعدّي بين الأزرق والبنفسجي، اللون بيسيب درجته حوالي ستاشر ثانية ويتقري معدن بارد مش لون تاني، وبعدين يرجع لونه. الخمس ألوان زي ما هي.
- The template library reads in Arabic: all twenty-six built-in automations carry an Arabic description, shown when the interface is in Arabic. // مكتبة القوالب بقت بالعربي: الـ٢٦ أتمتة المدمجة كلها بقى ليها وصف بالعربي، وبيتعرض لما الواجهة تكون عربي.

## 2.2.47 - 2026-12-14
- A confirmation now asks on the button itself: the first press changes the button's own words and the second press does the thing, because the system dialog those buttons used to call never appeared inside the app's own window. Seven of them - restore a version, delete a workflow, delete finished runs, cancel a run, delete a secret, delete a user, remove the company login. // التأكيد بقى على الزرار نفسه: أول ضغطة بتغيّر كلام الزرار والتانية بتنفّذ، لأن نافذة النظام اللي الأزرار دي كانت بتناديها ماكانتش بتظهر جوه نافذة التطبيق. سبعة أزرار - استرجاع نسخة، مسح شغل، مسح التشغيلات اللي خلصت، إلغاء تشغيل، مسح سر، مسح مستخدم، وفصل تسجيل الدخول الشركة.
- The desktop now carries the phone's number: 2.2.47 in both places, so the version a person reads in the app is the version the store lists. // الديسكتوب بقى شايل رقم الموبايل: ٢.٢.٤٧ في الاتنين، فالإصدار اللي أي حد يقراه في التطبيق هو نفسه اللي المتجر بيقول عليه.

## 2.2.46 - 2026-12-14
- The first screen of the installed app is the template library: 26 built-in automations a person can read before signing in, instead of a login form and the words "Log in first". The catalogue now ships beside the page in the desktop app the same way it does on the phone. // أول شاشة في التطبيق المثبّت بقت مكتبة القوالب: ٢٦ أتمتة مدمجة تقدر تقراها قبل ما تسجّل الدخول، بدل شاشة تسجيل دخول وكلمة "سجّل الدخول الأول". الكتالوج بقى بيتبعت مع الصفحة في تطبيق الديسكتوب زي الموبايل.
- Every generated copy in the tree is checked against the tool that produces it, and the release refuses to build when one is stale; the app also checks that the files its own page asks for are actually served, after 2.2.45 asked for the catalogue and answered 404 for it. // كل نسخة متولّدة في الشجرة بقت بتتقارن بالأداة اللي بتنتجها، والإصدار بيرفض يتبني لو واحدة قديمة؛ والتطبيق بقى بيتأكد إن الملفات اللي صفحته بتطلبها بتتخدم فعلاً، بعد ما ٢.٢.٤٥ طلب الكتالوج وردّ ٤٠٤.

## 2.2.45 - 2026-12-14
- The first screen of the installed app is the template library: 26 built-in automations a person can read before signing in, instead of a login form and the words "Log in first". The catalogue now ships beside the page in the desktop app the same way it does on the phone. // أول شاشة في التطبيق المثبّت بقت مكتبة القوالب: ٢٦ أتمتة مدمجة تقدر تقراها قبل ما تسجّل الدخول، بدل شاشة تسجيل دخول وكلمة "سجّل الدخول الأول". الكتالوج بقى بيتبعت مع الصفحة في تطبيق الديسكتوب زي الموبايل.
- Every generated copy in the tree is now checked against the tool that produces it, and the release refuses to build when one is stale - this build exists because the desk's copy of the console page was a version behind the console. // كل نسخة متولّدة في الشجرة بقت بتتقارن بالأداة اللي بتنتجها، والإصدار بيرفض يتبني لو واحدة قديمة - البناء ده موجود لأن نسخة صفحة الكونسول في الديسكتوب كانت ورا الكونسول بإصدار.

## 2.2.44 - 2026-12-14
- Signed out, the console opens on the library of 26 templates that ships inside the app instead of a screen that says to log in first, so a person can see what the app does before they sign in. // من غير تسجيل دخول، الكونسول بيفتح على مكتبة الـ٢٦ قالب اللي جوه التطبيق بدل شاشة بتقول سجّل الدخول الأول، فالشخص بيشوف التطبيق بيعمل إيه قبل ما يسجّل.
- Every language in the picker loads on the first press: the app now ships all 96 language packs instead of only the ones it happened to find. // كل لغة في القائمة بقت بتحمّل من أول ضغطة: التطبيق بقى شايل الـ٩٦ حزمة لغة بدل اللي كان بيلاقيهم بس.

## 2.2.43 - 2026-12-14
- The Templates screen now offers only the templates that run on this device, and names the node type that is missing when one needs the server; the data steps - filter, sort, aggregate - run here instead of only on the server. // شاشة القوالب بقت بتعرض القوالب اللي بتشتغل على الجهاز ده بس، وبتقول أي نوع خطوة ناقص لما القالب محتاج السيرفر؛ وخطوات البيانات (الفلترة والترتيب والتجميع) بقت بتشتغل هنا مش على السيرفر بس.
- The opening screen hides when the app has actually painted rather than on a timer, and the window keeps the product's name afterwards instead of the opening screen's internal marker. // شاشة البداية بقت تختفي لما التطبيق يرسم فعلاً مش بمؤقت، والنافذة بتحتفظ باسم المنتج بعدها بدل العلامة الداخلية لشاشة البداية.
- 70 interface strings in 48 languages carried a translated placeholder, so a variable name reached the screen as a translated word; they now carry the English placeholder. // ٧٠ نص في الواجهة في ٤٨ لغة كانوا شايلين اسم متغير مترجم، فاسم المتغير كان بيظهر على الشاشة ككلمة مترجمة؛ دلوقتي بقوا شايلين الاسم الإنجليزي.

## 2.2.33 - 2026-12-12
- The app now keeps a short record of its own launches and updates, carrying its version, the build it was made from and the platform it runs on; the record is rotated so it cannot grow. // التطبيق الآن يحتفظ بسجل قصير لمرات تشغيله وتحديثاته، يحمل رقم إصداره والبِلد الذي بُني منه والمنصة التي يعمل عليها، ويُستبدل دورياً فلا يكبر حجمه.

## 2.2.32 - 2026-12-12
- A run that a crash interrupted now waits for you to press Resume when it had already sent, posted or called something, and a run that only did logic, data or trigger steps still starts again by itself. // التشغيل اللي اتقطع بسبب كراش بقى يستنى لما تدوس استكمال لو كان بعت أو نشر أو نادى حاجة برة التطبيق، والتشغيل اللي عمل خطوات منطق أو بيانات أو تشغيل بس لسه بيكمل لوحده.
- The installer refuses and says so when it cannot install into the folder it was given, instead of reporting success and leaving the machine without the app. // المثبّت بقى يرفض ويقول لو مش قدر يثبّت في المجلد اللي اتحدد له، بدل ما يقول إنه نجح ويسيب الجهاز من غير التطبيق.

## 2.2.24 - 2026-12-09
- No visible change in the app itself; the installer in this build is the one that moves an existing Sentrix install to IDENT, keeps your data and leaves one entry in Add or remove programs. // لا تغيير ظاهر في التطبيق نفسه؛ المثبّت في البناء ده هو اللي بينقل نسخة Sentrix المثبتة لـIDENT، وبيحفظ بياناتك، ويسيب مدخل واحد في إضافة أو إزالة البرامج.

## 2.2.13 - 2026-12-07
- The app carries the new IDENT mark: the window, the taskbar, the shortcut and the installer show the ribbon instead of the older three-petal mark // التطبيق بقى شايل علامة IDENT الجديدة: الشباك والتاسك بار والشورتكت والمثبّت بقوا بيوروا الشريط بدل العلامة القديمة اللي كانت تلات فصوص

## 2.2.12 - 2026-12-07
- The language picker on the empty screen offers only the five languages the console ships - English, Arabic, German, Persian, Uyghur - instead of twelve, nine of which could not load // قائمة اللغة في الشاشة الفاضية بقت بتوري الخمس لغات اللي الكونسول بيشيلها - الإنجليزي والعربي والألماني والفارسي والأويغوري - بدل اتناشر لغة، تسعة منهم مكانوش بيحملوا
- Arabic now covers the console: about forty sentences that stayed English are Arabic, and the phrases that glue a name or a number onto a word read in Arabic too // العربي بقى مغطي الكونسول: حوالي أربعين جملة كانت بالإنجليزي بقت بالعربي، والعبارات اللي بتلزق اسم أو رقم في كلمة بقت عربي كمان

## 2.2.11 - 2026-12-07
- The Workflows panel's three buttons sit on one line again instead of stacking on top of each other // زراير لوحة الـWorkflows رجعت على سطر واحد بدل ما تتراكم فوق بعضها
- The tabs are visible before you log in, greyed out with a note saying to log in first, instead of a nearly empty page // التابات بقت ظاهرة قبل ما تسجل دخول، باهتة ومعاها ملاحظة إنك تسجل دخول الأول، بدل صفحة شبه فاضية
- iPhone is off the platform list, because there is no iOS build // الآيفون اتشال من ليستة المنصات، لأن مفيش نسخة iOS
- Inside the desktop app the Platform, SCIM and announcement panel loads again instead of failing silently // جوه تطبيق الديسكتوب لوحة Platform وSCIM والإعلانات بقت تحمّل تاني بدل ما كانت بتفشل في صمت
- German names Approvals, Runs, Dashboard and the sign-in header in German // الألماني بقى بيسمّي الموافقات والتشغيلات واللوحة وترويسة تسجيل الدخول بالألماني
- The console speaks five languages of its own - English, Arabic, German, Persian and Uyghur - instead of a hundred through an outside translator, and it says when a translation is machine-made // الكونسول بقى بيتكلم خمس لغات من عنده - الإنجليزي والعربي والألماني والفارسي والأويغوري - بدل مية لغة من خلال مترجم خارجي، وبيقول لما الترجمة تكون من الآلة
- Every page carries the build it was made from, so the app can say which build is running // كل صفحة بقت شايلة البيلد اللي اتعملت منه، فالتطبيق يقدر يقول هو شغال على أنهي بيلد

## 2.2.10 - 2026-12-07
- Closing the window quits the app on Windows and Linux, so it no longer keeps running with no window you can reach, and on macOS the window hides and the dock brings it back // قفل الشباك بقى بيقفل التطبيق على ويندوز ولينكس، فمابقاش يفضل شغال من غير شباك تقدر توصله، وعلى ماك الشباك بيتخبى والأيقونة في الدوك بترجّعه
- The opening screen stays fully opaque until it lifts away, instead of fading over the console // شاشة البداية بقت معتمة بالكامل لحد ما تتحرك وتشيل نفسها بدل ما تبهت فوق الكونسول
- The console carries its own language packs and no longer loads an outside translator // الكونسول بقى شايل لغاته جواه ومابقاش بيحمّل مترجم خارجي

## 2.2.9 - 2026-12-07
- A request that fails now says what happened in words instead of showing the server's status code where the list should be, and the light theme's glass shows the colour behind it instead of reading as a white box // الطلب اللي بيفشل بقى بيقول إيه اللي حصل بالكلام بدل ما يعرض كود الحالة من السيرفر مكان اللستة، وزجاج الثيم الفاتح بقى بيوري اللون اللي وراه بدل ما يبان كصندوق أبيض

## 2.2.8 - 2026-12-07
- One opening screen, not two: inside the desktop app the page no longer draws a second mark after the window's own, and the mark leaves on a timer instead of on an animation frame, so a busy moment at startup cannot leave it sitting there // شاشة بداية واحدة مش اتنين: جوه تطبيق الديسكتوب الصفحة مابقتش ترسم علامة تانية بعد علامة الشباك، والعلامة بتمشي بمؤقت مش بفريم أنيميشن، فمش هتفضل واقفة لو الجهاز كان مشغول

## 2.2.7 - 2026-12-07
- The opening screen gets out of the way of your first click: moving the mouse, scrolling or pressing a key takes it away before the click lands, so the app gets the click you were aiming at // شاشة البداية بتوسّع لضربتك الأولى: حركة الماوس أو التمرير أو أي زرار بيشيلها قبل ما الضغطة توصل، فالتطبيق بياخد الضغطة اللي كنت قاصدها

## 2.2.6 - 2026-12-07
- The opening screen now keeps its mark until the app has drawn, however long that takes, and freezes it instead of leaving it moving; a slow start shows a settled mark rather than a blank window // شاشة البداية بقت تفضل بالعلامة لحد ما التطبيق يرسم، مهما خد وقت، وبتثبّت الحركة؛ البداية البطيئة بتوري علامة ثابتة مش شاشة فاضية

## 2.2.5 - 2026-12-07
- The opening screen now stays until the app has actually drawn, so you never look at a black window: the mark on #06070d, then the app // شاشة البداية بقت تفضل لحد ما التطبيق يرسم فعلاً، فمش هتشوف شاشة سودة: العلامة على #06070d وبعدين التطبيق

## 2.2.4 - 2026-12-07
- The opening screen runs the same rhythm as every other AETHON program: the mark on #06070d, settled by half a second, gone in 1.15 seconds // شاشة البداية بقت بنفس إيقاع كل برامج AETHON: العلامة على #06070d، بتستقر في نص ثانية، وبتختفي في 1.15 ثانية

## 2.2.3 - 2026-12-07
- Nothing is drawn under the phone status bar and nothing is clipped by the navigation or gesture bar: the console pads itself by the real safe-area insets // مفيش حاجة بتترسم تحت شريط الحالة ولا بيتقطع منها حاجة بسبب شريط التنقل أو الإيماءة: الكونسول بيحترم مساحات الأمان الحقيقية

## 2.2.2 - 2026-12-06
- The console footer links to the published privacy policy and terms of use, in English and Arabic // فوتر الكونسول بقى فيه لينكات سياسة الخصوصية وشروط الاستخدام، بالإنجليزي والعربي

## 2.2.1 - 2026-12-06
- The Windows and Mac app icon is now the same outlined mark as the web and Android app // أيقونة تطبيق ويندوز والماك بقت نفس العلامة بالإطار زي تطبيق الويب والأندرويد

## 2.2.0 - 2026-12-05
- SCIM: your identity provider (Okta, Entra ID...) adds, updates, disables and removes people by itself, and signed-in people are logged out the moment they are deactivated // SCIM: مزوّد الهوية (Okta وEntra ID...) بيضيف ويعدّل ويعطّل ويشيل الناس لوحده، والمعطَّل بيتخرّج فوراً
- Require two-factor for everyone in a workspace // فرض التحقق بخطوتين على كل أعضاء مساحة العمل
- QR code for the two-factor setup // QR code لإعداد التحقق بخطوتين
- Announcement banner (planned maintenance) shown to everyone, and a public /status endpoint // شريط إعلان (صيانة مجدولة) بيظهر للكل، وendpoint عام /status
- Prometheus /metrics for the operator (SENTRIX_METRICS_TOKEN) // مقاييس Prometheus للمشغّل
- Scheduled runs that cannot start (plan limit, feature off) now show in the Audit tab // التشغيلات المجدولة اللي ماقدرتش تبدأ (حد الخطة، ميزة متوقفة) بتظهر في تبويب Audit
- Repository files: .gitignore, SECURITY.md, CONTRIBUTING.md, issue and pull request templates // ملفات المستودع: .gitignore وSECURITY.md وCONTRIBUTING.md وقوالب الـ issues والـ pull requests

## 2.1.6 - 2026-12-06
- The window dots carry nothing inside them: no x, no minus, no box, at rest or with the pointer on them. Hovering lightens the dot itself and pressing dims it // أزرار النافذة مفيش جواها حاجة: لا × ولا شرطة ولا مربع، لا وهي سايبة ولا والماوس عليها. الوقوف عليها بيفتّح لونها والدوس بيغمّقه

## 2.1.5 - 2026-12-05
- The company behind IDENT is now DATUM: the installer, the Windows publisher name and the in-app update address say DATUM // الشركة اللي ورا IDENT بقت DATUM: المثبّت واسم الناشر في ويندوز وعنوان التحديث جوه التطبيق بقوا DATUM
- Downloads come from the new datum-dl address; every old aethon-dl link still works // التحميل بقى من عنوان datum-dl الجديد، وكل لينكات aethon-dl القديمة لسه شغالة

## 2.1.4 - 2026-12-05
- New app icon, the same mark as the web app and the phone app: the installer, the desktop shortcut, the dock and the window all carry it // أيقونة جديدة للتطبيق، نفس العلامة اللي في الويب والموبايل: المثبّت واختصار سطح المكتب والأيقونة في الشريط كلهم بقوا عليها

## 2.1.3 - 2026-12-05
- IDENT updates itself inside the app: it checks for a new version, shows an update card and installs over the old copy, so no new download from the site // IDENT بيحدّث نفسه جوه التطبيق: بيتأكد من إصدار جديد، ويطلّع كارت تحديث، ويثبّت فوق النسخة القديمة من غير تحميل جديد من الموقع

## 2.1.2 - 2026-12-03
- The Windows installer gets the new setup styles with Mac-style window controls // مثبّت الويندوز بقى بستايلات جديدة فيها أزرار النافذة بستايل ماك

## 2.1.1 - 2026-12-03
- Mac-style window controls (red, yellow, green) in the AETHON title bar, on the left like the Mac // أزرار النافذة بستايل ماك (أحمر وأصفر وأخضر) في شريط AETHON، على الشمال زي الماك

## 2.1.0 - 2026-11-30
- Safe updates: the database is upgraded in numbered steps with an automatic backup first, and an older program refuses a newer database // تحديثات آمنة: قاعدة البيانات بتترقّى على خطوات مرقّمة مع نسخة احتياطية تلقائية قبلها، والنسخة القديمة بترفض قاعدة أحدث منها
- "What's new" inside the app, and the platform admin is told when a newer release exists // "الجديد" جوه التطبيق، ومدير المنصة بيتبلّغ لما يظهر إصدار أحدث
- Send feedback from Settings; the platform admin reads it in the Platform tab // إرسال ملاحظات من الإعدادات، ومدير المنصة بيقراها في تبويب المنصة
- Alerts to the operator (Slack, Discord...) on start, crash, failed migration and failed payments // تنبيهات للمشغّل (Slack وDiscord...) عند التشغيل والانهيار وفشل الترقية وفشل الدفع
- Switch AI features off server-wide with SENTRIX_FEATURES_OFF // إيقاف ميزات الذكاء الاصطناعي على السيرفر كله بـ SENTRIX_FEATURES_OFF
- Automatic updates with automatic rollback, tests on every change, and release builds (GitHub Actions) // تحديث تلقائي مع تراجع تلقائي، واختبارات مع كل تعديل، وبناء الإصدارات (GitHub Actions)

## 2.0.0 - 2026-11-30
- Two-factor sign-in with an authenticator app and recovery codes // تسجيل الدخول بخطوتين بتطبيق مصادقة وأكواد استرجاع
- API tokens per workspace for scripts and integrations // توكنات API لكل مساحة عمل للسكريبتات والربط
- "Require company login" for company SSO domains // إجبار الدخول بحساب الشركة لدومينات الـ SSO
- Sign out everywhere // تسجيل الخروج من كل الأجهزة

## 1.9.0 - 2026-11
- Create workflows with AI from a plain description, checked by the same validator as the editor // إنشاء أتمتة بالذكاء الاصطناعي من وصف بسيط، ومتفحّصة بنفس الـ validator
- Platform overview for the operator, webhook flood protection, strict Content-Security-Policy // لوحة المنصة للمشغّل، وحماية الـ webhooks من الإغراق، وCSP صارم

## 1.7.0 - 2026-11
- Password reset and email confirmation, with invites claimed only after the address is confirmed // استرجاع كلمة المرور وتأكيد الإيميل، والدعوات بتتفعّل بعد التأكيد بس
- Export and delete a workspace, delete your account, audit log of admin actions // تصدير وحذف مساحة العمل، حذف الحساب، وسجل تدقيق للإجراءات الإدارية

## 1.5.0 - 2026-11
- Company login per customer with domain proof, invites list, plans and limits with Stripe // دخول الشركة لكل عميل بإثبات الدومين، وقايمة الدعوات، والخطط والحدود مع Stripe

## 1.3.0 - 2026-11
- AI agent with tools (search, database, workflows, HTTP) and human approval for risky actions; 22 ready-made templates // وكيل ذكاء اصطناعي بأدوات وموافقة بشرية للحاجات الخطرة، و22 قالب جاهز

## 1.2.0 - 2026-11
- Accounts, roles, Google, GitHub and OpenID sign-in // حسابات وأدوار وتسجيل دخول بـ Google وGitHub وOpenID

## 1.1.0 - 2026-11
- SQLite database and separate workspaces per customer // قاعدة SQLite ومساحات عمل منفصلة لكل عميل

## 1.0.0 - 2026-11
- First server edition: real webhooks, cron, SMTP, secrets // أول نسخة سيرفر: webhooks وcron وSMTP وأسرار حقيقية
