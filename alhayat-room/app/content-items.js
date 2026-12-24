/* THE REFERENCE ITEMS: at least 500 per subject, each one a thing a student can learn or use.
 *
 * The owner's floor, 24 December 2026: «وضيف كل مادة لا تقل عن 500 معلومة». This file is where those items live,
 * beside content.js rather than inside it: content.js is his own lesson text and is not edited by us, and two
 * sources for the same lesson is how a phone and a page start teaching different things. The build merges this
 * into the app's content, and tools/alhayat-room/check-content-floor.mjs counts it and fails the build when a
 * subject is under the floor.
 *
 * Shape: window.CONTENT_ITEMS = {
 *
 * Shape: { subjectId: { topicId: [ { ar, en } ] } } - ar and en are required strings; any other
 * field on an item travels through untouched and is ignored by the screens.
 */
window.CONTENT_ITEMS = {
 "word": {
  "shortcuts": [
   {
    "ar": "Ctrl+N يفتح مستند جديد فارغ.",
    "en": "Ctrl+N opens a new blank document.",
    "plain": "لو دوست Ctrl+N هيفتح لك مستند جديد فاضي على طول، من غير ما تدور في قايمة File.",
   },
   {
    "ar": "Ctrl+O يفتح الملفات الموجودة على الجهاز أو على OneDrive.",
    "en": "Ctrl+O opens the files on the device or on OneDrive.",
    "plain": "لو دوست Ctrl+O هتفتح لك شاشة فيها «الملفات الموجودة على الجهاز أو على OneDrive»، تختار منها اللي عايزه بدل ما تدور في الفولدرات.",
   },
   {
    "ar": "Ctrl+S يحفظ، ولو الملف جديد يفتح شاشة الحفظ.",
    "en": "Ctrl+S saves; on a new file it opens the save screen.",
    "plain": "Ctrl+S بيحفظ اللي كتبته. لو المستند جديد لسه مش متسجل، هيفتح لك شاشة تحدد فيها الاسم والمكان.",
   },
   {
    "ar": "F12 يفتح (حفظ باسم) حتى لو الملف محفوظ قبل كده.",
    "en": "F12 opens Save As even when the file has been saved before.",
    "plain": "F12 بيفتح شاشة حفظ باسم، وده اللي تستخدمه لو عايز تحفظ نسخة تانية من نفس المستند باسم مختلف.",
   },
   {
    "ar": "Ctrl+P يفتح المعاينة قبل الطباعة.",
    "en": "Ctrl+P opens print preview.",
    "plain": "Ctrl+P بيعمل «المعاينة قبل الطباعة»: بتشوف الورق هيطلع شكله إيه قبل ما تطبع، وتعرف لو فيه صفحة زيادة أو سطر اتقطع.",
   },
   {
    "ar": "Ctrl+Z يرجّع آخر خطوة، وCtrl+Y يرجّعها تاني.",
    "en": "Ctrl+Z undoes the last step, and Ctrl+Y redoes it.",
    "plain": "Ctrl+Z بيرجّع آخر حاجة عملتها لو غلطت، ولو رجعت زيادة عن اللزوم Ctrl+Y بيرجّعها تاني.",
   },
   {
    "ar": "Ctrl+C وCtrl+V ينسخوا ويلزقوا، وCtrl+X يقص.",
    "en": "Ctrl+C and Ctrl+V copy and paste, and Ctrl+X cuts.",
    "plain": "Ctrl+C بينسخ اللي محددته، وCtrl+V بيلزقه في مكان تاني، وCtrl+X بيشيله من مكانه وينسخه في نفس الوقت.",
   },
   {
    "ar": "Ctrl+Shift+C ينسخ تنسيق النص المحدد من غير النص نفسه.",
    "en": "Ctrl+Shift+C copies the formatting of the selection without the text.",
    "plain": "Ctrl+Shift+C بينسخ شكل النص بس - الخط واللون والحجم - من غير الكلام نفسه، عشان تطبقه على نص تاني.",
   },
   {
    "ar": "Ctrl+Shift+V يلزق النص من غير تنسيقه.",
    "en": "Ctrl+Shift+V pastes text without its formatting.",
    "plain": "Ctrl+Shift+V بيلزق الكلام بس من غير ألوانه وخطوطه، وده اللي ينفع لما تنسخ من موقع وتيجي تلزق في مستندك.",
   },
   {
    "ar": "Ctrl+B يخلي النص عريض، وCtrl+I مائل، وCtrl+U تحته خط.",
    "en": "Ctrl+B makes text bold, Ctrl+I italic, and Ctrl+U underlined.",
    "plain": "Ctrl+B بيخلي النص عريض، وCtrl+I مايل، وCtrl+U تحته خط. دوستهم تاني؟ التنسيق بيتشال.",
   },
   {
    "ar": "Ctrl+E يوسّط الفقرة، وCtrl+R يخليها لليمين، وCtrl+L للشمال.",
    "en": "Ctrl+E centres the paragraph, Ctrl+R aligns it right, and Ctrl+L aligns it left.",
    "plain": "Ctrl+E بيوسّط الفقرة في نص الصفحة، وCtrl+R بيخليها لليمين، وCtrl+L للشمال.",
   },
   {
    "ar": "Ctrl+J يضبط الفقرة من الناحيتين.",
    "en": "Ctrl+J justifies the paragraph on both sides.",
    "plain": "Ctrl+J بيمد الفقرة من اليمين للشمال بحيث تبقى الأطراف مستقيمة زي الجرايد.",
   },
   {
    "ar": "Ctrl+F يفتح البحث، وCtrl+H يفتح الاستبدال.",
    "en": "Ctrl+F opens Find, and Ctrl+H opens Replace.",
    "plain": "Ctrl+F بيفتح خانة تدور بيها على كلمة في المستند، وCtrl+H بيدور ويستبدلها بكلمة تانية في نفس الوقت.",
   },
   {
    "ar": "Ctrl+A يحدد كل المستند.",
    "en": "Ctrl+A selects the whole document.",
    "plain": "Ctrl+A بيحدد المستند كله مرة واحدة، عشان تغير الخط أو تنسخ كل حاجة من غير ما تسحب بالماوس.",
   },
   {
    "ar": "Ctrl+Enter يحط فاصل صفحة في مكان المؤشر.",
    "en": "Ctrl+Enter inserts a page break at the cursor.",
    "plain": "Ctrl+Enter بينزّلك صفحة جديدة من غير ما تضغط Enter كتير، والمؤشر بيروح أول الصفحة الجديدة.",
   },
   {
    "ar": "Shift+Enter ينزل سطر جديد من غير ما يبدأ فقرة جديدة.",
    "en": "Shift+Enter starts a new line without starting a new paragraph.",
    "plain": "Shift+Enter بينزل سطر جديد جوه نفس الفقرة، فالمسافة بين السطور اللي ظبطتها بتفضل زي ما هي.",
   },
   {
    "ar": "Ctrl+Home يروح لأول المستند، وCtrl+End لآخره.",
    "en": "Ctrl+Home goes to the start of the document and Ctrl+End to the end.",
    "plain": "Ctrl+Home بيروح بيك لأول المستند على طول، وCtrl+End لآخره، مهما كان طويل.",
   },
   {
    "ar": "Ctrl+السهم يمين أو شمال بينقل المؤشر كلمة كلمة.",
    "en": "Ctrl+Right or Ctrl+Left moves the cursor one word at a time.",
    "plain": "Ctrl مع السهم بيمشي بالمؤشر كلمة كلمة بدل حرف حرف، وده أسرع لما تعدل في نص طويل.",
   },
   {
    "ar": "Shift مع أي سهم بيحدد نص.",
    "en": "Shift with any arrow key selects text.",
    "plain": "لو ضغطت Shift مع أي سهم، بتحدد الكلام اللي عديت عليه بالسهم، من غير ما تمسك الماوس.",
   },
   {
    "ar": "Ctrl+Shift+السهم بيحدد كلمة كلمة.",
    "en": "Ctrl+Shift+Arrow selects a word at a time.",
    "plain": "Ctrl+Shift مع السهم بيحدد كلمة كلمة، عشان تنسخ أو تمسح جملة بسرعة.",
   },
   {
    "ar": "F7 يشغّل التدقيق الإملائي والنحوي.",
    "en": "F7 runs the spelling and grammar check.",
    "plain": "F7 بيبدأ التدقيق الإملائي والنحوي على المستند، وبيوريك الكلمات اللي شايف إن فيها مشكلة.",
   },
   {
    "ar": "Shift+F7 يفتح المترادفات للكلمة المحددة.",
    "en": "Shift+F7 opens the thesaurus for the selected word.",
    "plain": "Shift+F7 بيفتح المترادفات للكلمة اللي محدداها، يعني بدايل ليها بنفس المعنى لو مش عايز تكررها.",
   },
   {
    "ar": "Ctrl+Shift+8 يظهر علامات التنسيق زي المسافات وعلامات الفقرة.",
    "en": "Ctrl+Shift+8 shows formatting marks such as spaces and paragraph marks.",
    "plain": "Ctrl+Shift+8 بيوريك علامات التنسيق المخفية: المسافات وعلامة نهاية كل فقرة، عشان تفهم ليه الشكل مظبوط كده.",
   },
   {
    "ar": "Ctrl+K يحوّل النص المحدد إلى رابط.",
    "en": "Ctrl+K turns the selected text into a link.",
    "plain": "Ctrl+K بيحوّل «النص المحدد» لرابط، وبيفتح لك خانة تحط فيها العنوان اللي الرابط يروح له.",
   },
   {
    "ar": "Ctrl+Alt+M يحط تعليق في الهامش.",
    "en": "Ctrl+Alt+M inserts a comment in the margin.",
    "plain": "Ctrl+Alt+M بيحط تعليق في الهامش جنب الكلام، عشان حد يقرا ويرد من غير ما يعدل في النص.",
   },
   {
    "ar": "Alt+Ctrl+S يقسّم الشاشة لنافذتين على نفس المستند.",
    "en": "Alt+Ctrl+S splits the window into two panes on the same document.",
    "plain": "Alt+Ctrl+S بيقسّم الشاشة نافذتين لنفس المستند، تشتغل في حتة وتقرا حتة تانية في نفس الوقت.",
   },
   {
    "ar": "Ctrl+D يفتح شاشة الخط لتغيير نوعه وحجمه.",
    "en": "Ctrl+D opens the Font dialog to change typeface and size.",
    "plain": "Ctrl+D بيفتح شاشة الخط، تغير منها نوع الخط وحجمه وشكله للكلام المحدد.",
   },
   {
    "ar": "Ctrl+Shift+F يفتح شاشة الخط، وCtrl+Shift+P شاشة حجم الخط.",
    "en": "Ctrl+Shift+F opens the Font dialog and Ctrl+Shift+P the font size.",
    "plain": "Ctrl+Shift+F بيفتح شاشة الخط، وCtrl+Shift+P شاشة حجم الخط لوحده، لو عايز تغير المقاس بس.",
   },
   {
    "ar": "Ctrl+M بينزل الفقرة مسافة من الشمال.",
    "en": "Ctrl+M indents the paragraph from the left.",
    "plain": "Ctrl+M بينزّل الفقرة مسافة من ناحية الشمال، عشان تبان جوه الفقرة اللي قبلها.",
   },
   {
    "ar": "Ctrl+Shift+M بيرجّع المسافة.",
    "en": "Ctrl+Shift+M removes that indent.",
    "plain": "Ctrl+Shift+M بيشيل المسافة اللي Ctrl+M حطها، ويرجّع الفقرة لمكانها الأصلي.",
   },
   {
    "ar": "Ctrl+1 بيخلي المسافة بين السطور واحدة، وCtrl+2 الاتنين، وCtrl+5 الواحد ونص.",
    "en": "Ctrl+1 sets single line spacing, Ctrl+2 double, and Ctrl+5 one and a half.",
    "plain": "Ctrl+1 بيخلي المسافة بين السطور واحدة، وCtrl+2 الاتنين، وCtrl+5 واحدة ونص.",
   },
   {
    "ar": "Ctrl+Shift+N بيرجّع الفقرة لتنسيق Normal.",
    "en": "Ctrl+Shift+N returns the paragraph to the Normal style.",
    "plain": "Ctrl+Shift+N بيرجّع الفقرة لتنسيق Normal العادي، لو التنسيق اتلخبط وعايز تبدأ من جديد.",
   },
   {
    "ar": "Alt+Shift+السهم لفوق أو لتحت بينقل الفقرة كاملة.",
    "en": "Alt+Shift+Up or Down moves the whole paragraph.",
    "plain": "Alt+Shift مع السهم لفوق أو لتحت بينقل الفقرة كلها مكانها، من غير ما تقص وتلزق.",
   },
   {
    "ar": "Ctrl+Alt+1 أو 2 أو 3 يخلي الفقرة عنوان بمستوى 1 أو 2 أو 3.",
    "en": "Ctrl+Alt+1, 2 or 3 makes the paragraph a Heading 1, 2 or 3.",
    "plain": "Ctrl+Alt مع 1 أو 2 أو 3 بيخلي الفقرة عنوان بمستوى أول أو تاني أو تالت، وده اللي يبني فهرس المستند.",
   },
   {
    "ar": "F5 يفتح (الانتقال إلى) للتنقل لصفحة معينة.",
    "en": "F5 opens Go To so you can jump to a page.",
    "plain": "F5 بيفتح شاشة الانتقال إلى، تكتب فيها رقم صفحة أو عنوان ويروح لك على طول.",
   },
   {
    "ar": "Ctrl+G نفس (الانتقال إلى).",
    "en": "Ctrl+G does the same as Go To.",
    "plain": "Ctrl+G بيعمل نفس شغل F5: يفتح الانتقال إلى، تروح منه لصفحة معينة في المستند.",
   },
   {
    "ar": "Alt+Ctrl+P رقم صفحة، وAlt+Ctrl+D التاريخ الحالي.",
    "en": "Alt+Ctrl+P inserts a page number, and Alt+Ctrl+D the current date.",
    "plain": "Alt+Ctrl+P بيحط رقم الصفحة في مكان المؤشر، وAlt+Ctrl+D بيحط تاريخ النهاردة.",
   },
   {
    "ar": "Ctrl+W يقفل المستند من غير ما يقفل البرنامج.",
    "en": "Ctrl+W closes the document without closing the program.",
    "plain": "Ctrl+W بيقفل المستند اللي شغال عليه بس، والبرنامج نفسه بيفضل مفتوح عشان تفتح غيره.",
   },
   {
    "ar": "F1 يفتح المساعدة.",
    "en": "F1 opens Help.",
    "plain": "F1 بيفتح المساعدة بتاعة البرنامج، تدور فيها على أي حاجة مش عارفها.",
   },
   {
    "ar": "Esc بيقفل أي شاشة مفتوحة زي البحث أو الخط.",
    "en": "Esc closes any open dialog such as Find or Font.",
    "plain": "Esc بيقفل أي شاشة صغيرة فتحتها زي البحث أو شاشة الخط، ويرجّعك للمستند.",
   },
   {
    "ar": "Ctrl+Alt+V يفتح (لصق خاص) عشان تلزق كنص غير منسق أو كصورة.",
    "en": "Ctrl+Alt+V opens Paste Special to paste as plain text or as a picture.",
    "plain": "Ctrl+Alt+V بيفتح لصق خاص، تختار منه تلزق كنص عادي أو صورة أو جدول، حسب اللي محتاجه.",
   },
   {
    "ar": "Ctrl+Shift+E يفعّل تتبع التغييرات.",
    "en": "Ctrl+Shift+E turns Track Changes on.",
    "plain": "Ctrl+Shift+E بيفعّل تتبع التغييرات، فكل تعديل بيتسجل باسم صاحبه ويبان بلون.",
   },
   {
    "ar": "Ctrl+Shift+G يفتح عدد الكلمات.",
    "en": "Ctrl+Shift+G opens the word count.",
    "plain": "Ctrl+Shift+G بيفتح شاشة عدد الكلمات، تعرف منها عدد الكلمات والصفحات والفقرة اللي كتبتها.",
   },
   {
    "ar": "Ctrl+F1 يخفي أو يظهر الشريط العلوي.",
    "en": "Ctrl+F1 hides or shows the ribbon.",
    "plain": "Ctrl+F1 بيخفي الشريط العلوي عشان تكسب مساحة أكبر للكتابة، ودوسه تاني يرجّعه.",
   },
   {
    "ar": "Ctrl+Alt+F يضيف حاشية سفلية.",
    "en": "Ctrl+Alt+F inserts a footnote.",
    "plain": "Ctrl+Alt+F بيحط حاشية سفلية تحت الصفحة، بتشرح حاجة في النص وبتترقّم لوحدها.",
   },
   {
    "ar": "Ctrl+Alt+H يفتح الحاشية الجانبية للشرح.",
    "en": "Ctrl+Alt+H inserts a side comment for explanation.",
    "plain": "Ctrl+Alt+H بيفتح الحاشية الجانبية اللي بتشرح نقطة في النص وتفضل جنبها.",
   },
   {
    "ar": "Tab في بداية السطر بينزل مسافة، وShift+Tab بيرجّعها.",
    "en": "Tab at the start of a line indents it, and Shift+Tab removes the indent.",
    "plain": "Tab في أول السطر بينزّل مسافة، وShift+Tab بيرجّع المسافة دي لو زودتها بالغلط.",
   },
   {
    "ar": "Alt+Shift+D يحط التاريخ، وAlt+Shift+T يحط الوقت.",
    "en": "Alt+Shift+D inserts the date, and Alt+Shift+T the time.",
    "plain": "Alt+Shift+D بيحط تاريخ النهاردة، وAlt+Shift+T بيحط الوقت الحالي في مكان المؤشر.",
   },
   {
    "ar": "Ctrl+Shift+> بيكبّر الخط، وCtrl+Shift+< بيصغّره.",
    "en": "Ctrl+Shift+> grows the font, and Ctrl+Shift+< shrinks it.",
    "plain": "Ctrl+Shift+> بيكبّر الخط درجة، وCtrl+Shift+< بيصغّره، من غير ما تفتح شاشة الخط.",
   }
  ],
  "typing": [
   {
    "ar": "علامة الفقرة ¶ مخفية افتراضياً، وبتظهر من Ctrl+Shift+8 عشان تشوف نهاية كل فقرة.",
    "en": "The paragraph mark is hidden by default; Ctrl+Shift+8 shows it so you can see where each paragraph ends.",
    "plain": "علامة الفقرة مخفية في العادي، وCtrl+Shift+8 بيوريها عشان تعرف كل فقرة بتنتهي فين.",
   },
   {
    "ar": "المسافة بعد الفقرة بتتظبط من تنسيق الفقرة، مش بضغط Enter مرتين.",
    "en": "Space after a paragraph is set in paragraph formatting, not by pressing Enter twice.",
    "plain": "المسافة بعد الفقرة بتتظبط من تنسيق الفقرة نفسها، ومش صح إنك تدوس Enter مرتين عشان تعمل مسافة.",
   },
   {
    "ar": "لو الكلمة اتقسمت نصين في آخر السطر، Ctrl+Shift+Space بيمنع القسمة.",
    "en": "If a word splits across a line, Ctrl+Shift+Space keeps it together.",
    "plain": "لو كلمة اتقسمت نصين آخر السطر، Ctrl+Shift+Space بيخليها تفضل كلمة واحدة وتنزل كلها للسطر اللي بعده.",
   },
   {
    "ar": "الشرطة الطويلة — بتتكتب من Alt+Ctrl+شرطة ناقص على لوحة الأرقام.",
    "en": "The em dash — is typed with Alt+Ctrl+minus on the number pad.",
    "plain": "الشرطة الطويلة اللي بتستخدم في الكتابة بتتكتب بـ Alt+Ctrl وشرطة ناقص على لوحة الأرقام، مش بالشرطة العادية.",
   }
  ],
  "more": [
   {
    "ar": "Ctrl+Shift+K بيحوّل الحروف لصغيرة (small caps) من شاشة الخط.",
    "en": "Ctrl+Shift+K switches to small caps from the Font dialog.",
    "plain": "Ctrl+Shift+K بيحوّل الحروف لشكل صغير الكابيتال، وبيتظبط من شاشة الخط نفسها.",
   },
   {
    "ar": "Ctrl+= بيعمل خط سفلي (subscript)، وCtrl+Shift+= خط علوي (superscript).",
    "en": "Ctrl+= makes subscript, and Ctrl+Shift+= superscript.",
    "plain": "Ctrl+= بينزّل النص تحت السطر (subscript)، وCtrl+Shift+= بيرفعه فوق السطر (superscript).",
   },
   {
    "ar": "Ctrl+Shift+W بيحوّل النص المحدد لخط تحتيه خط من غير ما يشيل النص.",
    "en": "Ctrl+Shift+W underlines words only, not the spaces between them.",
    "plain": "Ctrl+Shift+W بيحوّل النص المحدد لخط تحته خط، من غير ما يغيّر الكلام نفسه.",
   },
   {
    "ar": "Ctrl+Shift+D بيعمل خط مزدوج تحت النص.",
    "en": "Ctrl+Shift+D applies double underline.",
    "plain": "Ctrl+Shift+D بيعمل خط مزدوج تحت النص المحدد، وده شكل تاني غير الخط العادي.",
   },
   {
    "ar": "Ctrl+Shift+A بيحوّل النص لحروف كابيتال من غير ما تغير الكتابة نفسها.",
    "en": "Ctrl+Shift+A switches the selection to capitals without retyping it.",
    "plain": "Ctrl+Shift+A بيخلي النص كله حروف كابيتال في الشكل، لكن اللي مكتوب في الملف بيفضل زي ما هو.",
   },
   {
    "ar": "Ctrl+Alt+F في Word بيحط حاشية سفلية مرقّمة.",
    "en": "Ctrl+Alt+F inserts a numbered footnote.",
    "plain": "Ctrl+Alt+F في Word بيحط حاشية سفلية مرقّمة آخر الصفحة، وبتترقّم لوحدها مع كل صفحة.",
   },
   {
    "ar": "Ctrl+Alt+D في Word بيحط حاشية نهائية في آخر المستند.",
    "en": "Ctrl+Alt+D inserts an endnote at the end of the document.",
    "plain": "Ctrl+Alt+D في Word بيحط حاشية نهائية في آخر المستند كله، مش آخر الصفحة.",
   },
   {
    "ar": "Alt+Ctrl+M بيفتح تعليق في الهامش على النص المحدد.",
    "en": "Alt+Ctrl+M opens a margin comment on the selection.",
    "plain": "Alt+Ctrl+M بيفتح تعليق في الهامش على الكلام اللي محدده، عشان تعلّق من غير ما تعدل النص.",
   },
   {
    "ar": "Ctrl+Shift+C بينسخ التنسيق، وCtrl+Shift+V بيلزقه على نص تاني.",
    "en": "Ctrl+Shift+C copies formatting, and Ctrl+Shift+V applies it to other text.",
    "plain": "Ctrl+Shift+C بينسخ تنسيق نص، وCtrl+Shift+V بيلزق نفس التنسيق على نص تاني بضغطة.",
   },
   {
    "ar": "Alt+Shift+السهم لتحت بينقل الفقرة تحت اللي بعدها.",
    "en": "Alt+Shift+Down moves the paragraph below the next one.",
    "plain": "Alt+Shift مع السهم لتحت بينقل الفقرة تحت الفقرة اللي بعدها، خطوة خطوة.",
   },
   {
    "ar": "Alt+Shift+السهم لفوق بينقل الفقرة فوق اللي قبلها.",
    "en": "Alt+Shift+Up moves the paragraph above the one before it.",
    "plain": "Alt+Shift مع السهم لفوق بينقل الفقرة فوق اللي قبلها، من غير قص ولزق.",
   },
   {
    "ar": "Ctrl+Shift+S يفتح (حفظ باسم) في بعض النسخ، وF12 في كل النسخ.",
    "en": "Ctrl+Shift+S opens Save As in some versions; F12 works in all of them.",
    "plain": "Ctrl+Shift+S بيفتح حفظ باسم في بعض نسخ Word، لكن F12 هو اللي بيفتحها في كل النسخ.",
   },
   {
    "ar": "Ctrl+Alt+S بيقسّم النافذة لنصين فوق بعض.",
    "en": "Ctrl+Alt+S splits the window into two panes.",
    "plain": "Ctrl+Alt+S بيقسّم النافذة نصين فوق بعض، تشتغل في نص وتشوف نص تاني في نفس المستند.",
   },
   {
    "ar": "Alt+Ctrl+P بيحط رقم الصفحة في مكان المؤشر.",
    "en": "Alt+Ctrl+P inserts the page number at the cursor.",
    "plain": "Alt+Ctrl+P بيحط رقم الصفحة في المكان اللي المؤشر واقف فيه، مش لازم آخر الصفحة.",
   },
   {
    "ar": "Ctrl+F9 بيحط قوسين حقل فارغ، وF9 بيحدّث الحقول المحددة.",
    "en": "Ctrl+F9 inserts an empty field brace, and F9 updates the selected fields.",
    "plain": "Ctrl+F9 بيحط قوسين فاضيين بتوع حقل، وF9 بيحدّث الحقول اللي محدداها وتطلع النتيجة.",
   },
   {
    "ar": "Alt+F9 بيوري كود الحقول بدل نتايجها.",
    "en": "Alt+F9 shows field codes instead of their results.",
    "plain": "Alt+F9 بيوريك كود الحقل نفسه بدل نتيجته، عشان تعرف الحقل ده محسوب إزاي.",
   },
   {
    "ar": "Shift+F5 بيرجّعك لمكان آخر تعديل في المستند.",
    "en": "Shift+F5 takes you back to where you last edited.",
    "plain": "Shift+F5 بيرجّعك لمكان آخر تعديل عملته في المستند، حتى لو قافل الملف وفتحته تاني.",
   },
   {
    "ar": "Ctrl+Alt+Z بيروح لآخر مكان اتنقلت منه أربع مرات.",
    "en": "Ctrl+Alt+Z cycles back through the last four places you edited.",
    "plain": "Ctrl+Alt+Z بيرجعك للمكان اللي كنت بتعدل فيه قبل كده، وأربع مرات ورا بعض عشان تختار أبعد نقطة.",
   },
   {
    "ar": "Ctrl+Shift+F5 بيحط إشارة مرجعية في المستند.",
    "en": "Ctrl+Shift+F5 inserts a bookmark.",
    "plain": "Ctrl+Shift+F5 بيحط إشارة مرجعية في المستند، تقدر ترجع لها بعدين بالانتقال إلى.",
   },
   {
    "ar": "F5 ثم (الانتقال إلى) بيخليك تنط لصفحة أو قسم أو إشارة.",
    "en": "F5 then Go To jumps to a page, a section or a bookmark.",
    "plain": "F5 بيفتح الانتقال إلى، تختار منه صفحة أو قسم أو إشارة مرجعية ويروح لك عليها.",
   },
   {
    "ar": "Ctrl+Shift+N بيرجّع التنسيق العادي وبيشيل العناوين.",
    "en": "Ctrl+Shift+N returns the text to Normal style and removes heading levels.",
    "plain": "Ctrl+Shift+N بيرجّع الفقرة للتنسيق العادي، وبيشيل منها العناوين اللي كانت متطبقة عليها.",
   },
   {
    "ar": "Ctrl+Alt+Shift+S بيفتح جزء الأنماط.",
    "en": "Ctrl+Alt+Shift+S opens the Styles pane.",
    "plain": "Ctrl+Alt+Shift+S بيفتح جزء الأنماط على الجنب، تختار منه النمط اللي تطبقه على الفقرة.",
   },
   {
    "ar": "Alt+Ctrl+1 أو 2 أو 3 بيدّي عنوان بمستوى 1 أو 2 أو 3 وبيظهر في فهرس المحتويات.",
    "en": "Alt+Ctrl+1, 2 or 3 applies Heading 1, 2 or 3, which feeds the table of contents.",
    "plain": "Alt+Ctrl مع 1 أو 2 أو 3 بيدّي عنوان بمستوى أول أو تاني أو تالت، والعنوان ده هو اللي بيظهر في فهرس المحتويات.",
   },
   {
    "ar": "لو ضفت عنوان جديد، فهرس المحتويات بيتحدث بـ F9 عليه.",
    "en": "After adding a heading, update the table of contents with F9 on it.",
    "plain": "لو ضفت عنوان جديد وفهرس المحتويات مش متحدث، دوس عليه F9 والفهرس بيتجدد بالعناوين الجديدة.",
   },
   {
    "ar": "Ctrl+Enter بيبدأ صفحة جديدة فوراً من غير مسافات.",
    "en": "Ctrl+Enter starts a new page at once, without stray empty lines.",
    "plain": "Ctrl+Enter بيبدأ صفحة جديدة فوراً، من غير ما تسيب مسافات فاضية آخر الصفحة القديمة.",
   },
   {
    "ar": "Ctrl+Shift+Enter بيقسّم المستند لقسم جديد، وده اللي بيسمح بأرقام صفحات مختلفة.",
    "en": "Ctrl+Shift+Enter starts a new section, which is what allows different page numbering.",
    "plain": "Ctrl+Shift+Enter بيقسّم المستند لقسم جديد، والقسم هو اللي بيسمح بأرقام صفحات مختلفة أو ترويسة مختلفة.",
   },
   {
    "ar": "Ctrl+Shift+8 بيوري علامات الفقرات والمسافات والجدولة.",
    "en": "Ctrl+Shift+8 shows paragraph marks, spaces and tabs.",
    "plain": "Ctrl+Shift+8 بيوري علامات الفقرات والمسافات والجدولة، عشان تشوف الشكل مبني إزاي.",
   },
   {
    "ar": "لو المسافات بين السطور مش مظبوطة، التنسيق بيبان من (فقرة) مش من ضغط Enter.",
    "en": "If line spacing looks wrong, fix it in Paragraph settings, not by pressing Enter.",
    "plain": "لو المسافات بين السطور مش مظبوطة، صلّحها من تنسيق الفقرة نفسها، مش بدوس Enter زيادة.",
   },
   {
    "ar": "(لا تفصل) في تنسيق الفقرة بيمنع الصفحة تقطع الفقرة نصين.",
    "en": "Keep Lines Together stops a paragraph being split across pages.",
    "plain": "خيار «لا تفصل» في تنسيق الفقرة بيمنع الصفحة إنها تقطع الفقرة نصين بين صفحتين.",
   },
   {
    "ar": "(لا تفصل مع التالي) بيخلي العنوان ملزوق بالفقرة اللي تحته.",
    "en": "Keep With Next keeps a heading on the same page as the paragraph under it.",
    "plain": "«لا تفصل مع التالي» بيخلي العنوان ملزوق بالفقرة اللي تحته، فمش بيفضل لوحده آخر الصفحة.",
   },
   {
    "ar": "Ctrl+D بيفتح شاشة الخط، ومنها (افتراضي) بيغير الخط لكل مستند جديد.",
    "en": "Ctrl+D opens the Font dialog, where Set As Default changes the font for new documents.",
    "plain": "Ctrl+D بيفتح شاشة الخط، ومنها تقدر تخلي الخط ده هو الافتراضي لكل مستند جديد تفتحه.",
   },
   {
    "ar": "(قواعد سطر جديدة) بتمنع الكلمات المفردة في آخر الصفحة.",
    "en": "Widow and orphan control stops single words landing alone on a page.",
    "plain": "«قواعد سطر جديدة» بتمنع كلمة واحدة تفضل لوحدها آخر الصفحة أو أول السطر اللي بعده.",
   },
   {
    "ar": "المسافة قبل الفقرة وبعدها أحسن من أسطر فاضية، وبتتحفظ لما تنسخ المستند.",
    "en": "Space before and after a paragraph is better than empty lines and survives copying.",
    "plain": "المسافة قبل الفقرة وبعدها أحسن من أسطر فاضية، وبتتحفظ مع المستند لما تنسخه أو تنقله.",
   },
   {
    "ar": "Ctrl+Shift+M بيشيل المسافة الزيادة من أول الفقرة.",
    "en": "Ctrl+Shift+M removes the extra indent at the start of a paragraph.",
    "plain": "Ctrl+Shift+M بيشيل المسافة الزيادة اللي في أول الفقرة، ويرجّعها على الهامش على طول.",
   },
   {
    "ar": "Alt+Shift+F بيحط رقم الصفحة في الترويسة.",
    "en": "Alt+Shift+F inserts a page number in the header.",
    "plain": "Alt+Shift+F بيحط رقم الصفحة في الترويسة، يعني فوق في كل صفحة من المستند.",
   },
   {
    "ar": "لو الجدول واسع على الورق، (اتجاه النص) أو (حجم الورق) في تخطيط الصفحة بيحلها.",
    "en": "If a table is too wide for the page, orientation or paper size in Page Layout solves it.",
    "plain": "لو الجدول واسع على الورق، غيّر اتجاه النص أو حجم الورق من تخطيط الصفحة، والجدول هيدخل في العرض.",
   },
   {
    "ar": "(تكرار صف العنوان) في الجدول بيخلي العنوان يطلع في كل صفحة.",
    "en": "Repeat Header Rows in a table keeps the header on every page.",
    "plain": "«تكرار صف العنوان» في الجدول بيخلي سطر العناوين يطلع فوق في كل صفحة، فالجدول يفضل مفهوم.",
   },
   {
    "ar": "(منع تقسيم الصف) بيخلي صف الجدول مايتقطعش بين صفحتين.",
    "en": "Prevent Row From Breaking keeps a table row from splitting across pages.",
    "plain": "«منع تقسيم الصف» بيخلي صف الجدول ما يتقطعش بين صفحتين، ويفضل كامل في صفحة واحدة.",
   },
   {
    "ar": "Ctrl+Tab جوه الجدول بينقل للخلية اللي بعدها من غير ما يطلع منها.",
    "en": "Ctrl+Tab moves to the next cell inside a table without leaving it.",
    "plain": "Ctrl+Tab جوه الجدول بينقلك للخلية اللي بعدها، من غير ما المؤشر يطلع بره الجدول.",
   },
   {
    "ar": "Shift+Tab جوه الجدول بيرجّعك للخلية اللي قبلها.",
    "en": "Shift+Tab moves back to the previous cell inside a table.",
    "plain": "Shift+Tab جوه الجدول بيرجّعك للخلية اللي قبلها، عكس Ctrl+Tab بالظبط.",
   },
   {
    "ar": "(إدراج) ثم (جدول) ثم (تحويل النص إلى جدول) بيحوّل نص مفصول بفواصل لجدول.",
    "en": "Insert then Table then Convert Text to Table turns comma-separated text into a table.",
    "plain": "«تحويل النص إلى جدول» بياخد نص مفصول بفواصل ويحوله لجدول بعواميد، من غير ما ترسمه بإيدك.",
   },
   {
    "ar": "(تخطيط) ثم (بيانات) ثم (فرز) بيرتب الجدول بأكتر من عمود.",
    "en": "Sort on the Table Layout tab orders a table by more than one column.",
    "plain": "الفرز من تخطيط ثم بيانات بيرتب الجدول بأكتر من عمود، وتعرف تحدد لكل عمود ترتيب تصاعدي أو تنازلي.",
   },
   {
    "ar": "(إدراج صورة) ثم (التفاف النص) بيمنع الصورة من إنها تدفع النص بعيد.",
    "en": "After inserting a picture, set Text Wrapping so it does not shove the text away.",
    "plain": "«التفاف النص» حوالين الصورة بيمنعها من إنها تدفع النص بعيد وتسيبه فراغ كبير.",
   },
   {
    "ar": "(ضغط الصور) في (تنسيق الصورة) بيقلل حجم الملف من غير ما تغير الصورة.",
    "en": "Compress Pictures in Picture Format shrinks the file without changing the picture.",
    "plain": "«ضغط الصور» بيقلل حجم ملف المستند من غير ما تغيّر الصورة نفسها، وده اللي يخلي الملف يتبعت بسهولة.",
   },
   {
    "ar": "Ctrl+Shift+G في Word بيفتح عدد الكلمات والصفحات.",
    "en": "Ctrl+Shift+G opens the word and page count in Word.",
    "plain": "Ctrl+Shift+G في Word بيفتح عدد الكلمات والصفحات والفقرات، تعرف منه حجم الشغل اللي كتبته.",
   },
   {
    "ar": "لو المستند بطيء، (الخيارات) ثم (متقدم) ثم إلغاء (الخلفية المتحركة) بيسرّعه.",
    "en": "If a document is slow, turn off animations in Options, Advanced.",
    "plain": "لو المستند بطيء، اقفل «الخلفية المتحركة» من الخيارات ثم متقدم، والبرنامج هيسرّع معاك.",
   },
   {
    "ar": "(إصدارات) في OneDrive بيوريك نسخة قديمة من الملف وتقدر ترجعها.",
    "en": "Version history in OneDrive shows older copies of the file and lets you restore one.",
    "plain": "«إصدارات» في OneDrive بيوريك نسخة قديمة من الملف، وتقدر ترجعها لو التعديل الجديد وحش.",
   },
   {
    "ar": "Ctrl+S على OneDrive بيحفظ ويطلع (محفوظ) جنب العنوان.",
    "en": "Ctrl+S on a OneDrive file saves and shows Saved next to the title.",
    "plain": "لما تحفظ على OneDrive، Ctrl+S بيكتب «محفوظ» جنب عنوان المستند، تعرف منه إن الشغل اتحفظ فعلاً.",
   },
   {
    "ar": "(مشاركة) من أعلى النافذة بتبعت رابط بدل ما تبعت الملف نفسه.",
    "en": "Share at the top of the window sends a link instead of the file itself.",
    "plain": "«مشاركة» من أعلى النافذة بتبعت رابط للملف بدل ما تبعته هو نفسه، والتعديل بيوصل للكل.",
   },
   {
    "ar": "(مراجعة) ثم (مقارنة) بيوريك الفرق بين نسختين من نفس المستند.",
    "en": "Review then Compare shows the difference between two versions of a document.",
    "plain": "«مقارنة» في مراجعة بيوريك الفرق بين نسختين من نفس المستند، تعديل ورا تعديل.",
   },
   {
    "ar": "(قبول كل التغييرات) بيقفل تتبع التغييرات ويخلي النص نهائي.",
    "en": "Accept All Changes ends tracked changes and makes the text final.",
    "plain": "«قبول كل التغييرات» بيقفل تتبع التغييرات ويحوّل النص لنهائي، مفيش تعديلات معلقة تاني.",
   },
   {
    "ar": "(تعليقات) ثم (حذف الكل) بيشيل كل التعليقات قبل الطباعة.",
    "en": "Delete All Comments removes every comment before printing.",
    "plain": "«حذف الكل» في التعليقات بيشيل كل التعليقات قبل الطباعة، فالمستند يطلع نضيف.",
   },
   {
    "ar": "(حماية المستند) ثم (تقييد التحرير) بيمنع التعديل ويسيب القراءة.",
    "en": "Restrict Editing under Protect Document blocks edits and leaves the file readable.",
    "plain": "«تقييد التحرير» في حماية المستند بيمنع حد يعدل، ويسيبه يقرا بس.",
   },
   {
    "ar": "(علامة مائية) من (تصميم) بتطلع على كل صفحة وانت مطبوع.",
    "en": "A watermark set from Design appears on every printed page.",
    "plain": "«علامة مائية» من تصميم بتطلع على كل صفحة وانت مطبوع، زي كلمة مسودة أو اسم المركز.",
   },
   {
    "ar": "(فاصل أسطر) ثم (فاصل عمود) بينقل النص للعمود اللي بعده.",
    "en": "Column Break moves the text to the next column.",
    "plain": "«فاصل عمود» بينقل النص للعمود اللي بعده، وده اللي تستخدمه لو الصفحة مقسومة أعمدة.",
   },
   {
    "ar": "(أعمدة) من (تخطيط) بتخلي الصفحة عمودين أو تلاتة.",
    "en": "Columns on the Layout tab splits the page into two or three.",
    "plain": "«أعمدة» من تخطيط بتخلي الصفحة عمودين أو تلاتة، زي الجرايد والمجلات.",
   },
   {
    "ar": "(ترقيم الصفحات) ثم (تنسيق أرقام الصفحات) بيبدأ الترقيم من رقم تختاره.",
    "en": "Page Number then Format Page Numbers starts numbering at the number you choose.",
    "plain": "«تنسيق أرقام الصفحات» بيخليك تبدأ الترقيم من رقم تختاره، مش لازم من واحد.",
   },
   {
    "ar": "(رأس وتذييل مختلف للصفحة الأولى) بيمنع الغلاف من إنه ياخد ترويسة.",
    "en": "Different First Page keeps the cover free of the header.",
    "plain": "«رأس وتذييل مختلف للصفحة الأولى» بيمنع صفحة الغلاف من إنها تاخد الترويسة ورقم الصفحة.",
   },
   {
    "ar": "(مخطط المستند) في تبويب عرض بيوريك كل العناوين وتنط لأي واحد.",
    "en": "The Navigation Pane on the View tab lists every heading and jumps to it.",
    "plain": "«مخطط المستند» في تبويب عرض بيوريك كل العناوين في قايمة، وتنط لأي عنوان بضغطة.",
   },
   {
    "ar": "(قراءة بصوت عالي) في (مراجعة) بتقرا النص، ومفيدة للمراجعة السريعة.",
    "en": "Read Aloud on the Review tab reads the text, which helps a quick check.",
    "plain": "«قراءة بصوت عالي» في مراجعة بتقرا النص لك، مفيدة لما تراجع شغلك بأذنك بدل عينك.",
   },
   {
    "ar": "(حفظ كـ PDF) من (تصدير) بيثبت الشكل ويمنع التعديل.",
    "en": "Save as PDF from Export fixes the layout and stops editing.",
    "plain": "«حفظ كـ PDF» من تصدير بيثبت شكل المستند، ومحدش يقدر يعدل فيه بعد كده.",
   },
   {
    "ar": "(أنماط) بدل التنسيق اليدوي: لو غيرت النمط، كل الفقرات بتتغير معاه.",
    "en": "Use styles instead of hand formatting: change the style and every paragraph follows.",
    "plain": "الأنماط بدل التنسيق اليدوي: لو غيّرت النمط، كل الفقرات اللي عليه بتتغير معاه مرة واحدة.",
   },
   {
    "ar": "(مسافة بين السطور) 1.15 هي الافتراضي في النسخ الجديدة، وبتتغير من (فقرة).",
    "en": "Line spacing of 1.15 is the default in newer versions and is changed in Paragraph.",
    "plain": "مسافة السطور 1.15 هي الافتراضي في النسخ الجديدة، ولو عايز تغيرها تظبطها من فقرة.",
   },
   {
    "ar": "لو النص العربي اتقلب، (اتجاه النص من اليمين للشمال) في (فقرة) بيرجّعه.",
    "en": "If Arabic text runs the wrong way, Right-to-Left in Paragraph puts it back.",
    "plain": "لو النص العربي اتقلب وطلع بالعكس، ظبط «اتجاه النص من اليمين للشمال» من فقرة ويرجع طبيعي.",
   },
   {
    "ar": "(لغة التحرير) في (مراجعة) بتخلي التدقيق الإملائي يتعامل مع العربي صح.",
    "en": "Set Editing Language on the Review tab so the spell check handles Arabic correctly.",
    "plain": "«لغة التحرير» في مراجعة بتخلي التدقيق الإملائي يعرف إن النص عربي، فميش خطّط كلمات صح.",
   },
   {
    "ar": "(ترجمة) في (مراجعة) بتفتح مترجم مايكروسوفت على النص المحدد.",
    "en": "Translate on the Review tab opens Microsoft Translator on the selection.",
    "plain": "«ترجمة» في مراجعة بتفتح مترجم مايكروسوفت على الكلام اللي محدده، من غير ما تسيب المستند.",
   },
   {
    "ar": "(بحث) بـ Ctrl+F بيلاقي الكلمة في المستند كله، و(البحث المتقدم) بيلاقي التنسيق كمان.",
    "en": "Ctrl+F finds a word anywhere; Advanced Find can look for formatting too.",
    "plain": "Ctrl+F بيلاقي الكلمة في المستند كله، والبحث المتقدم بيلاقي كمان تنسيق معين أو شكل خط.",
   },
   {
    "ar": "(استبدال) بـ Ctrl+H بيقدر يشيل سطرين فاضيين ورا بعض.",
    "en": "Replace with Ctrl+H can remove two blank lines in a row.",
    "plain": "Ctrl+H للاستبدال بيقدر يشيل السطور الفاضية اللي ورا بعضها، تحددها وتستبدلها بحاجة فاضية.",
   },
   {
    "ar": "لو عايز تحافظ على التنسيق وانت بتلزق، (لصق) ثم (الاحتفاظ بتنسيق المصدر).",
    "en": "To keep the source formatting when pasting, choose Keep Source Formatting.",
    "plain": "لو عايز تحافظ على التنسيق وانت بتلزق، اختار «الاحتفاظ بتنسيق المصدر» من خيارات اللصق.",
   },
   {
    "ar": "(خيارات اللصق) في (متقدم) بتخلي اللصق الافتراضي (نص فقط) وده أنضف للنص المنسوخ من الويب.",
    "en": "Default paste options in Advanced can be set to Keep Text Only, which is cleaner for text from the web.",
    "plain": "«خيارات اللصق» في متقدم بتخلي اللصق الافتراضي نص فقط، وده أنضف للنص اللي بتنسخه من الويب.",
   },
   {
    "ar": "(علامة تبويب) بتتظبط من المسطرة أو من (فقرة) ثم (علامات الجدولة).",
    "en": "Tab stops are set on the ruler or in Paragraph, Tabs.",
    "plain": "علامة التبويب بتتظبط من المسطرة أو من فقرة ثم علامات الجدولة، وتحدد عند أنهي مسافة يقف النص.",
   },
   {
    "ar": "(إزالة كل التنسيق) بـ Ctrl+Space بترجّع النص لأصله من غير ما تمسحه.",
    "en": "Clear All Formatting with Ctrl+Space returns text to plain without deleting it.",
    "plain": "Ctrl+Space بيمسح كل التنسيق ويرجّع النص لأصله، من غير ما يمسح الكلام نفسه.",
   },
   {
    "ar": "Ctrl+Q بيشيل تنسيق الفقرة ويرجّعها للنمط العادي.",
    "en": "Ctrl+Q removes paragraph formatting and returns it to Normal.",
    "plain": "Ctrl+Q بيشيل تنسيق الفقرة كلها ويرجّعها للنمط العادي، أسرع من إنك تصلح كل حاجة بإيدك.",
   },
   {
    "ar": "(فاصل صفحات) من (إدراج) زي Ctrl+Enter بالظبط.",
    "en": "Page Break on the Insert tab does exactly what Ctrl+Enter does.",
    "plain": "فاصل الصفحات من إدراج بيعمل نفس شغل Ctrl+Enter: صفحة جديدة من غير مسافات.",
   },
   {
    "ar": "(نص مخفي) بيطلع في الطباعة لو (طباعة النص المخفي) اتفعّلت، وغير كده مخفي.",
    "en": "Hidden text prints only when Print Hidden Text is turned on.",
    "plain": "النص المخفي بيبان في الطباعة بس لو فعّلت «طباعة النص المخفي»، وغير كده محدش بيشوفه.",
   },
   {
    "ar": "(مسودة) في (عرض) بتشيل الصور وتسرّع المستند الكبير.",
    "en": "Draft view on the View tab hides images and speeds up a large document.",
    "plain": "«مسودة» في عرض بتشيل الصور وتخفف المستند الكبير، فالصفحات تتحرك أسرع وانت بتكتب.",
   },
   {
    "ar": "(حفظ تلقائي) على OneDrive بيمنع فقد الشغل، لكن (استرداد المستندات) بيلاقي نسخة لو البرنامج قفل.",
    "en": "AutoSave on OneDrive prevents lost work, and Recover Unsaved Documents finds a copy if the program closed.",
    "plain": "الحفظ التلقائي على OneDrive بيمنع فقد الشغل، ولو البرنامج قفل فجأة «استرداد المستندات» بيلاقي نسخة.",
   },
   {
    "ar": "(إصدار) ثم (مقارنة) بيوريك بالظبط إيه اللي اتغير بين ملفين.",
    "en": "Compare shows exactly what changed between two files.",
    "plain": "«مقارنة» بين إصدارين بتوريك بالظبط إيه اللي اتغير، كلمة كلمة، بين ملف وملف.",
   },
   {
    "ar": "(تحرير) ثم (تحديد الكل) ثم (الخط) بيغير الخط للمستند كله مرة واحدة.",
    "en": "Select All then Font changes the typeface for the whole document at once.",
    "plain": "لو عايز تغيّر الخط للمستند كله مرة واحدة، حدد الكل من تحرير وبعدين اختار الخط.",
   },
   {
    "ar": "(جدول محتويات) بيتعمل من (مراجع) ثم (جدول المحتويات) وبيقرا العناوين.",
    "en": "A table of contents comes from References then Table of Contents and reads the headings.",
    "plain": "جدول المحتويات بيتعمل من مراجع ثم جدول المحتويات، وبيقرا العناوين اللي في المستند ويبني الفهرس منها.",
   },
   {
    "ar": "(مراجع) ثم (إدراج استشهاد) بيمسك مصادرك ويرتّبها في آخر المستند.",
    "en": "References then Insert Citation keeps your sources and lists them at the end.",
    "plain": "«إدراج استشهاد» بيمسك مصادرك ويرتّبها في آخر المستند، فمش بتكتب المراجع بإيدك.",
   },
   {
    "ar": "(تدقيق) ثم (إحصاءات) بيوريك عدد الكلمات والحروف والفقرات.",
    "en": "Word Count shows words, characters and paragraphs.",
    "plain": "«إحصاءات» في تدقيق بيوريك عدد الكلمات والحروف والفقرات، تعرف منه حجم الشغل بدقة.",
   },
   {
    "ar": "(تحويل لأحرف كبيرة) من (تغيير حالة الأحرف) بيغير شكل النص من غير إعادة كتابة.",
    "en": "Change Case switches capitals without retyping.",
    "plain": "«تغيير حالة الأحرف» بيغيّر شكل النص لكابيتال أو صغير، من غير ما تعيد كتابته.",
   },
   {
    "ar": "(تتبع التغييرات) بـ Ctrl+Shift+E بيوري كل تعديل ومين عمله.",
    "en": "Track Changes with Ctrl+Shift+E shows every edit and who made it.",
    "plain": "Ctrl+Shift+E بيفعّل تتبع التغييرات، وكل تعديل بيتسجل باسم صاحبه وبيبان بلون.",
   },
   {
    "ar": "(وضع التركيز) في (عرض) بيخفي كل حاجة إلا الصفحة.",
    "en": "Focus mode on the View tab hides everything but the page.",
    "plain": "«وضع التركيز» في عرض بيخفي كل حاجة إلا الصفحة اللي بتكتب فيها، فمفيش حاجة تشتتك.",
   }
  ],
  "documents": [
   {
    "ar": "(دمج المراسلات) من (مراجعة) ثم (بدء دمج المراسلات) بياخد الأسماء من Excel.",
    "en": "Mail Merge on the Review tab takes the names from Excel.",
    "plain": "«بدء دمج المراسلات» بياخد الأسماء من ملف Excel ويعمل لكل اسم خطاب، بدل ما تكتبهم واحد واحد.",
   },
   {
    "ar": "(دمج المراسلات) بيحتاج ملف بيانات فيه عمود للاسم على الأقل.",
    "en": "Mail Merge needs a data file with at least a column for the name.",
    "plain": "دمج المراسلات محتاج ملف بيانات فيه عمود للاسم على الأقل، وباقي الأعمدة تختارها انت.",
   },
   {
    "ar": "(معاينة النتائج) في دمج المراسلات بتوريك الشكل قبل الطباعة.",
    "en": "Preview Results shows the merged look before printing.",
    "plain": "لما تدوس معاينة النتائج بتشوف المستند بشكل الرسالة النهائية قبل ما تطبع، وبترجع لوضع التحرير بتدوس عليها تاني.",
   },
   {
    "ar": "(إنهاء ودمج) ثم (تحرير المستندات الفردية) بيعمل ملف لكل شخص.",
    "en": "Finish and Merge then Edit Individual Documents makes one file per person.",
    "plain": "إنهاء ودمج وبعدها تحرير المستندات الفردية بيطلع ملف منفصل لكل شخص في القايمة، مش ملف واحد فيه الكل.",
   },
   {
    "ar": "(الحقول) زي MERGEFIELD بتتحدث بـ F9 أو لما تختار (تحديث).",
    "en": "Fields such as MERGEFIELD update with F9 or when you choose Update.",
    "plain": "الحقول زي MERGEFIELD بتتحدث بـ F9، أو من زرار تحديث في تبويب المراسلات، عشان تاخد القيم الجديدة.",
   },
   {
    "ar": "(الترويسة) و(التذييل) بيتظبطوا من (إدراج) وبيظهروا في كل الصفحات.",
    "en": "Header and Footer come from Insert and appear on every page.",
    "plain": "الترويسة والتذييل بيتحطوا من تبويب إدراج، وأي حاجة تكتبها فيهم بتتكرر في كل صفحة من المستند.",
   },
   {
    "ar": "(رقم الصفحة) من (إدراج) ثم (رقم الصفحة) وبيتحط في الترويسة أو التذييل.",
    "en": "Page Number on the Insert tab goes into the header or footer.",
    "plain": "رقم الصفحة من إدراج ثم رقم الصفحة، وتقدر تختار مكانه في الترويسة أو في التذييل.",
   },
   {
    "ar": "(الترويسة) بتظهر باهتة وانت شغال، وبتبان عادي في المعاينة والطباعة.",
    "en": "A header looks faded while you work and normal in preview and print.",
    "plain": "الترويسة بتفضل باهتة وانت بتكتب عشان تفرقها عن نص المستند، وبترجع طبيعية في معاينة الطباعة.",
   },
   {
    "ar": "(إغلاق الترويسة) بـ Esc أو بالضغط على النص.",
    "en": "Esc closes the header and returns to the body.",
    "plain": "دوس Esc أو اضغط على نص المستند عشان تقفل الترويسة وترجع تكتب في الجسم تاني.",
   },
   {
    "ar": "(فاصل صفحات) مش بيعمل صفحة جديدة لو فيه فاصل قسم قبله.",
    "en": "A page break does not add a page when a section break already ends the page.",
    "plain": "فاصل الصفحات مش هيضيف صفحة لو اللي قبله مقفول بفاصل قسم، لأن القسم بيبدأ صفحة جديدة أصلاً.",
   },
   {
    "ar": "(ترقيم تلقائي) للقوائم من (الصفحة الرئيسية) ثم (ترقيم).",
    "en": "Automatic numbering for lists comes from Home then Numbering.",
    "plain": "ترقيم القوايم التلقائي في تبويب الصفحة الرئيسية، ومنه تختار ترقيم وتبدأ قايمة مرقمة.",
   },
   {
    "ar": "(قائمة متعددة المستويات) بتربط المستويات بالعناوين وبتعمل ترقيم زي 1.1 و1.2.",
    "en": "A multilevel list ties levels to headings and numbers them 1.1, 1.2.",
    "plain": "القايمة متعددة المستويات بتربط كل مستوى بعنوان، فالترقيم يطلع 1.1 و1.2 مرتب مع العناوين.",
   },
   {
    "ar": "لو الترقيم بدأ من رقم غلط، (تعيين قيمة الترقيم) بترجّعه من 1.",
    "en": "If numbering starts at the wrong number, Set Numbering Value resets it to 1.",
    "plain": "لو الترقيم بدأ من رقم غلط، تعيين قيمة الترقيم بيرجّعه يبدأ من 1 من جديد.",
   },
   {
    "ar": "(نقطة) بدل الرقم من (قائمة نقطية) وبتختار شكل النقطة.",
    "en": "Bullets replace numbers from Bulleted List, where you pick the bullet.",
    "plain": "لو مش عايز أرقام، قائمة نقطية بتحط نقط بدالها وتقدر تختار شكل النقطة نفسها.",
   },
   {
    "ar": "(المسافة البادئة) للقائمة بتتظبط من المسطرة أو من (فقرة).",
    "en": "List indentation is set on the ruler or in Paragraph.",
    "plain": "المسافة البادئة للقايمة بتتظبط بسحب العلامة على المسطرة أو من إعدادات فقرة.",
   },
   {
    "ar": "(جدول) بـ (إدراج) ثم (جدول) وبتختار عدد الصفوف والأعمدة.",
    "en": "A table comes from Insert then Table, where you pick rows and columns.",
    "plain": "الجدول بيتحط من إدراج ثم جدول، وتحدد عدد الصفوف والأعمدة قبل ما يتعمل.",
   },
   {
    "ar": "(إضافة صف) في الجدول من (تخطيط) ثم (إدراج أعلى/أسفل).",
    "en": "Add a table row from Layout then Insert Above or Below.",
    "plain": "صف جديد في الجدول من تبويب تخطيط، إدراج أعلى أو إدراج أسفل حسب مكانه.",
   },
   {
    "ar": "(دمج الخلايا) من (تخطيط) ثم (دمج الخلايا).",
    "en": "Merge cells from Layout then Merge Cells.",
    "plain": "دمج الخلايا من تبويب تخطيط بيخلي خليتين أو أكتر خلية واحدة واسعة.",
   },
   {
    "ar": "(تقسيم الخلايا) من (تخطيط) ثم (تقسيم الخلايا).",
    "en": "Split cells from Layout then Split Cells.",
    "plain": "تقسيم الخلايا من تخطيط بيقسم الخلية الواسعة لأعمدة أو صفوف تانية.",
   },
   {
    "ar": "(توزيع الأعمدة) بالتساوي من (تخطيط) ثم (توزيع الأعمدة).",
    "en": "Distribute Columns Evenly from Layout equalises the widths.",
    "plain": "توزيع الأعمدة بالتساوي بيخلي عرض كل عمود في الجدول زي التاني بالظبط.",
   },
   {
    "ar": "(اتجاه النص) في الجدول من (تخطيط) ثم (اتجاه النص).",
    "en": "Text direction in a table comes from Layout then Text Direction.",
    "plain": "اتجاه النص في الجدول من تخطيط بيقلب الكتابة في الخلية من يمين لشمال أو العكس.",
   },
   {
    "ar": "(محاذاة رأسية) في الخلية من (تخطيط) ثم (محاذاة).",
    "en": "Vertical alignment in a cell comes from Layout then Align.",
    "plain": "المحاذاة الرأسية في تخطيط بتحط نص الخلية في أعلى الخلية أو وسطها أو آخرها.",
   },
   {
    "ar": "(ظل الجدول) و(حدوده) من (تصميم الجدول).",
    "en": "Table shading and borders live on Table Design.",
    "plain": "ظل الجدول وحدوده بيتظبطوا من تصميم الجدول، مش من تخطيط.",
   },
   {
    "ar": "(الجدول) بياخد نمط جاهز من (تصميم الجدول) وده أسرع من التنسيق اليدوي.",
    "en": "Table Design gives a ready style, faster than formatting by hand.",
    "plain": "تصميم الجدول فيه أنماط جاهزة بتلوّن الجدول كله بضغطة، أسرع من تنسيق كل خلية لوحدها.",
   },
   {
    "ar": "(تحويل الجدول لنص) من (تخطيط) ثم (تحويل إلى نص).",
    "en": "Convert Table to Text is on Layout.",
    "plain": "تحويل الجدول لنص من تخطيط بيفك الجدول ويسيب المحتوى نص عادي بفواصل.",
   },
   {
    "ar": "(ترتيب الجدول) من (تخطيط) ثم (فرز) وبيشتغل على عمود واحد أو أكتر.",
    "en": "Sort on the Table Layout tab works on one column or several.",
    "plain": "فرز في تخطيط بيرتب صفوف الجدول على عمود واحد أو أكتر، بالحروف أو بالأرقام.",
   },
   {
    "ar": "(تكرار صف العنوان) بيشتغل لما الجدول يتقسم على صفحتين.",
    "en": "Repeat Header Rows works when the table runs over two pages.",
    "plain": "تكرار صف العنوان بيخلي رأس الجدول يظهر تاني في أعلى الصفحة اللي بعدها.",
   },
   {
    "ar": "(إدراج صورة) من (إدراج) ثم (صور) ومن (هذا الجهاز) أو (صور Stock).",
    "en": "Insert a picture from Insert then Pictures, from This Device or Stock Images.",
    "plain": "الصورة بتتحط من إدراج ثم صور، وتختار من هذا الجهاز أو من صور Stock الجاهزة.",
   },
   {
    "ar": "(التفاف النص) حوالين الصورة من (تنسيق الصورة) ثم (التفاف النص).",
    "en": "Text wrapping around a picture is on Picture Format then Wrap Text.",
    "plain": "التفاف النص من تنسيق الصورة بيحدد إذا النص يلف حوالين الصورة ولا يعديها.",
   },
   {
    "ar": "(محاذاة الصورة) بالسحب مع Alt بتخليها تتحرك بحرية أكتر.",
    "en": "Dragging a picture with Alt lets it move more freely.",
    "plain": "لما تسحب الصورة وانت دايس Alt بتتحرك حر أكتر وبتفصل عن شبكة المحاذاة.",
   },
   {
    "ar": "(قص الصورة) من (تنسيق الصورة) ثم (قص).",
    "en": "Crop a picture from Picture Format then Crop.",
    "plain": "قص الصورة من تنسيق الصورة بيشيل الأجزاء الزيادة من غير ما تحذف الصورة نفسها.",
   },
   {
    "ar": "(ضغط الصور) بيصغّر الملف من غير ما تشيل الصور.",
    "en": "Compress Pictures shrinks the file without removing the pictures.",
    "plain": "ضغط الصور بيصغّر حجم الملف وبيسيب الصور مكانها، بس بجودة أقل شوية.",
   },
   {
    "ar": "(إدراج رمز) من (إدراج) ثم (رمز) للعلامات اللي مش على الكيبورد.",
    "en": "Insert then Symbol adds marks that are not on the keyboard.",
    "plain": "الرموز اللي مش على الكيبورد زي علامة الحماية والأسهم بتتحط من إدراج ثم رمز.",
   },
   {
    "ar": "(معادلة) من (إدراج) ثم (معادلة) وبتتكتب بالكيبورد أو من القوالب.",
    "en": "An equation comes from Insert then Equation, typed or from a template.",
    "plain": "المعادلة من إدراج ثم معادلة، وتكتبها بالكيبورد أو تختار قالب جاهز.",
   },
   {
    "ar": "(رسم) من (إدراج) ثم (أشكال) وبعدها (تنسيق الشكل).",
    "en": "Shapes come from Insert then Shapes, styled from Shape Format.",
    "plain": "الأشكال من إدراج ثم أشكال، وبعدها تنسيق الشكل بيظبط لونها وحدودها.",
   },
   {
    "ar": "(مربع نص) من (إدراج) ثم (مربع نص) بيتحرك بحرية أكتر من النص العادي.",
    "en": "A text box from Insert moves more freely than ordinary text.",
    "plain": "مربع النص من إدراج بيتحرك في الصفحة حر، مش زي النص العادي اللي بيمشي في السطور.",
   },
   {
    "ar": "(الارتباط التشعبي) بـ Ctrl+K وبيشاور على موقع أو ملف أو مكان في نفس المستند.",
    "en": "A hyperlink with Ctrl+K can point at a site, a file, or a place in the same document.",
    "plain": "الارتباط التشعبي بـ Ctrl+K بيوصّل لموقع أو ملف أو مكان جوه نفس المستند.",
   },
   {
    "ar": "(إشارة مرجعية) بـ Ctrl+Shift+F5 وبتنط ليها من Ctrl+K أو F5.",
    "en": "A bookmark with Ctrl+Shift+F5 is reachable from Ctrl+K or F5.",
    "plain": "إشارة مرجعية بـ Ctrl+Shift+F5 بتحط علامة في المستند، وبترجع لها من Ctrl+K أو F5 بدل ما تدور عليها.",
   },
   {
    "ar": "(المستند الرئيسي) و(المستندات الفرعية) بيتعملوا من (عرض) ثم (مخطط تفصيلي).",
    "en": "Master and subdocuments are made from View then Outline.",
    "plain": "المستند الرئيسي والمستندات الفرعية بيتعملوا من عرض ثم مخطط تفصيلي، وكل مستند فرعي بيبقى ملف لوحده.",
   },
   {
    "ar": "(مخطط تفصيلي) بيوريك العناوين بس وبتنقلها بالأسهم.",
    "en": "Outline view shows only the headings and moves them with arrows.",
    "plain": "مخطط تفصيلي بيخفي النص ويسيب العناوين بس، وتنقل العنوان فوق أو تحت بالأسهم.",
   },
   {
    "ar": "(مستند للطباعة على الوشين) من (تخطيط) ثم (هوامش) ثم (هوامش مخصصة).",
    "en": "Two-sided printing is set in Layout then Margins then Custom Margins.",
    "plain": "الطباعة على الوشين بتتظبط من تخطيط ثم هوامش ثم هوامش مخصصة، وفيه اختيار صفحتين في كل ورقة.",
   },
   {
    "ar": "(الهوامش) بتتظبط من (تخطيط) ثم (هوامش) وبتنفع لكل المستند.",
    "en": "Margins are set in Layout and apply to the whole document.",
    "plain": "الهوامش من تخطيط بتنطبق على المستند كله مرة واحدة، مش على صفحة واحدة.",
   },
   {
    "ar": "(اتجاه الصفحة) أفقي أو رأسي من (تخطيط) ثم (اتجاه).",
    "en": "Page orientation is on Layout then Orientation.",
    "plain": "اتجاه الصفحة من تخطيط بيخلي الورقة أفقية أو رأسية، وده بيغيّر مكان الهوامش كمان.",
   },
   {
    "ar": "(مقاس الورق) من (تخطيط) ثم (حجم) وA4 هو المتعارف في مصر.",
    "en": "Paper size is on Layout then Size; A4 is the usual choice in Egypt.",
    "plain": "مقاس الورق من تخطيط ثم حجم، وA4 هو اللي بيتستخدم في مصر في الطباعة العادية.",
   },
   {
    "ar": "(فاصل أعمدة) من (تخطيط) ثم (فواصل) ثم (عمود).",
    "en": "A column break is on Layout then Breaks then Column.",
    "plain": "فاصل الأعمدة من تخطيط ثم فواصل بيودّي النص للعمود اللي بعده من غير صفحة جديدة.",
   },
   {
    "ar": "(أرقام الأسطر) في المستندات القانونية من (تخطيط) ثم (أرقام الأسطر).",
    "en": "Line numbers for legal documents are on Layout then Line Numbers.",
    "plain": "أرقام الأسطر من تخطيط بتحط رقم جنب كل سطر، وده مطلوب في المستندات القانونية.",
   },
   {
    "ar": "(وضع الحماية) بكلمة سر من (ملف) ثم (معلومات) ثم (حماية المستند).",
    "en": "Password protection is on File then Info then Protect Document.",
    "plain": "وضع الحماية بكلمة سر بيتظبط من ملف ثم معلومات ثم حماية المستند.",
   },
   {
    "ar": "(قراءة فقط) بيخلي الملف يتفتح للقراءة بس، وده مش تشفير.",
    "en": "Read Only opens the file for reading only; it is not encryption.",
    "plain": "قراءة فقط بتخلي الملف يتفتح للقراءة بس، ومش تشفير، فممكن حد يفتحه ويحفظ نسخة.",
   },
   {
    "ar": "(تشفير بكلمة سر) بيقفل الملف نفسه ومحدش يفتحه من غيرها.",
    "en": "Encrypt with Password locks the file so nobody opens it without the password.",
    "plain": "التشفير بكلمة سر بيقفل الملف نفسه، ومحدش يفتحه من غير الكلمة.",
   },
   {
    "ar": "(إزالة كلمة السر) من نفس المكان، ولو نسيتها مفيش استرجاع.",
    "en": "Remove the password from the same place; if you forget it there is no recovery.",
    "plain": "إزالة كلمة السر من نفس المكان اللي حطيتها فيه، ولو نسيتها مفيش طريقة تسترجعها.",
   },
   {
    "ar": "(التحرير المقيّد) بيسمح بتعديل أجزاء معينة بس.",
    "en": "Restrict Editing allows edits in chosen parts only.",
    "plain": "التحرير المقيّد بيسمح بتعديل أجزاء معينة بس، والباقي يفضل مقفول.",
   },
   {
    "ar": "(علامة مائية) بتتشال من (تصميم) ثم (علامة مائية) ثم (إزالة).",
    "en": "A watermark is removed from Design then Watermark then Remove.",
    "plain": "العلامة المائية بتتشال من تصميم ثم علامة مائية ثم إزالة، مش بتتمسح بالمساحة.",
   },
   {
    "ar": "(لون الصفحة) بيتظبط من (تصميم) ثم (لون الصفحة).",
    "en": "Page colour is on Design then Page Colour.",
    "plain": "لون الصفحة من تصميم بيصبغ الورقة كلها، وبيبان في الطباعة لو الطابعة بتطبع الخلفية.",
   },
   {
    "ar": "(حدود الصفحة) من (تصميم) ثم (حدود الصفحة).",
    "en": "Page borders are on Design then Page Borders.",
    "plain": "حدود الصفحة من تصميم بترسم إطار حوالين كل صفحة، غير حدود الجدول.",
   },
   {
    "ar": "(السمة) بتغير الخطوط والألوان مع بعض من (تصميم) ثم (سمات).",
    "en": "A theme changes fonts and colours together, from Design then Themes.",
    "plain": "السمة بتغيّر الخطوط والألوان مع بعض من تصميم ثم سمات، فالمستند كله ياخد شكل واحد.",
   },
   {
    "ar": "(مجموعة الأنماط) بتغير شكل العناوين والنص العادي مع بعض.",
    "en": "A style set changes headings and body text together.",
    "plain": "مجموعة الأنماط بتغيّر شكل العناوين والنص العادي مع بعض، أسرع من تغيير كل فقرة.",
   },
   {
    "ar": "(تحديث النمط) بعد تغييره من (أنماط) ثم (تعديل) بيسألك تحدّث كل الفقرات.",
    "en": "After editing a style, Word asks whether to update every paragraph that uses it.",
    "plain": "لما تعدّل نمط من أنماط ثم تعديل، بيسألك تحدّث كل الفقرات اللي بتستخدمه ولا لأ.",
   },
   {
    "ar": "(نمط جديد) من (أنماط) ثم (إنشاء نمط) وده أسرع من التنسيق المتكرر.",
    "en": "Create a new style from the Styles pane instead of formatting the same way repeatedly.",
    "plain": "نمط جديد من أنماط ثم إنشاء نمط بيوفر عليك إنك تعيد نفس التنسيق كل مرة.",
   },
   {
    "ar": "(مسح التنسيق) بـ Ctrl+Space بيرجّع النص للنمط العادي.",
    "en": "Ctrl+Space clears the formatting back to Normal style.",
    "plain": "Ctrl+Space بيمسح التنسيق اليدوي ويرجّع النص للنمط العادي.",
   },
   {
    "ar": "(الغامق) بيبان على الشاشة أوضح من الطباعة، فاختبر قبل التسليم.",
    "en": "Bold looks stronger on screen than on paper; check before handing over.",
    "plain": "الغامق على الشاشة بيبان أقوى من الطباعة، فاطبع صفحة تجربة قبل التسليم.",
   },
   {
    "ar": "(الخطوط العربية) زي Traditional Arabic وSimplified Arabic مناسبة للنص الطويل.",
    "en": "Arabic faces such as Traditional Arabic and Simplified Arabic suit long text.",
    "plain": "الخطوط العربية زي Traditional Arabic وSimplified Arabic مريحة للنص الطويل.",
   },
   {
    "ar": "(حجم الخط) 12 للنص العادي و14 للقراءة من بعيد.",
    "en": "Twelve point suits body text, fourteen for reading at a distance.",
    "plain": "حجم 12 مناسب للنص العادي، و14 لو حد بيقرأ من بعيد.",
   },
   {
    "ar": "(المسافة بين السطور) 1.5 بتخلي النص أسهل في القراءة.",
    "en": "Line spacing of 1.5 makes text easier to read.",
    "plain": "المسافة 1.5 بين السطور بتخلي النص أسهل في القراءة من المسافة المفردة.",
   },
   {
    "ar": "(المحاذاة من الناحيتين) بتخلي النص العربي أحياناً فيه فراغات غريبة، واليسار أنضف.",
    "en": "Justified Arabic can leave odd gaps; left alignment is often cleaner.",
    "plain": "المحاذاة من الناحيتين في العربي بتعمل فراغات غريبة بين الكلمات، والمحاذاة لليسار أنضف.",
   },
   {
    "ar": "(الكشيدة) بتتمدد تلقائي في بعض الخطوط، ومش كل الخطوط بتدعمها.",
    "en": "Kashida stretches automatically in some fonts and is unsupported in others.",
    "plain": "الكشيدة بتتمدد لوحدها في بعض الخطوط، وفيه خطوط مش بتدعمها فمش هتلاقيها.",
   },
   {
    "ar": "(الاتجاه) من اليمين للشمال لازم يتظبط لكل قسم لو المستند مختلط.",
    "en": "Right-to-left must be set per section in a mixed document.",
    "plain": "لو المستند فيه عربي وإنجليزي، الاتجاه من اليمين للشمال بيتظبط لكل قسم لوحده.",
   },
   {
    "ar": "(الأرقام) العربية والهندية بتتغير من (إدراج) ثم (رقم) أو من إعدادات الخط.",
    "en": "Arabic and Hindi digits are chosen in Insert then Number, or in the font settings.",
    "plain": "الأرقام العربية والهندية بتتغير من إدراج ثم رقم أو من إعدادات الخط.",
   },
   {
    "ar": "(التدقيق) العربي بيحتاج (لغة التحرير) عربي في (مراجعة).",
    "en": "Arabic proofing needs Editing Language set to Arabic on the Review tab.",
    "plain": "التدقيق العربي مش بيشتغل غير لما لغة التحرير تبقى عربي في تبويب مراجعة.",
   },
   {
    "ar": "(المترادفات) العربي مش مدعوم زي الإنجليزي في كل النسخ.",
    "en": "The thesaurus is not supported for Arabic in every version.",
    "plain": "المترادفات العربي مش مدعوم في كل نسخ وورد، فممكن تلاقيها فاضية.",
   },
   {
    "ar": "(الترجمة) في (مراجعة) بتفتح مترجم على الإنترنت.",
    "en": "Translate on the Review tab opens an online translator.",
    "plain": "الترجمة في تبويب مراجعة بتفتح مترجم على الإنترنت، فمحتاجة اتصال.",
   },
   {
    "ar": "(العدّاد) في (مراجعة) ثم (عدد الكلمات) بيعرض الكلمات بالعربي والإنجليزي.",
    "en": "Word Count shows counts that include Arabic and English text.",
    "plain": "عدّاد الكلمات في مراجعة بيعد العربي والإنجليزي مع بعض في نفس الرقم.",
   },
   {
    "ar": "(التشكيل) بيتكتب من لوحة المفاتيح العربية بـ Shift مع أزرار معينة.",
    "en": "Arabic diacritics are typed from the Arabic keyboard with Shift plus certain keys.",
    "plain": "التشكيل بيتكتب من لوحة المفاتيح العربية بـ Shift مع أزرار معينة، زي الفتحة والضمة والكسرة.",
   },
   {
    "ar": "(علامة الاستفهام) العربية بتتقلب لو الاتجاه غلط، وظبط الفقرة بيحلها.",
    "en": "An Arabic question mark flips when the direction is wrong; setting the paragraph fixes it.",
    "plain": "علامة الاستفهام العربية بتتقلب لو اتجاه الفقرة غلط، وبترجع صح لما تظبط الفقرة من اليمين للشمال.",
   },
   {
    "ar": "(القوسين) بيتقلبوا في النص المختلط، والحل إدخالهم بالاتجاه الصح.",
    "en": "Brackets flip in mixed text; typing them in the right direction fixes it.",
    "plain": "القوسين بيتقلبوا في النص المختلط، والحل إنك تدخلهم وانت في الاتجاه الصح.",
   },
   {
    "ar": "(الجدول) العربي بيبدأ من اليمين لو المستند من اليمين للشمال.",
    "en": "A table starts from the right when the document runs right to left.",
    "plain": "الجدول العربي بيبدأ من اليمين لو المستند اتجاهه من اليمين للشمال، فالأول يبقى على اليمين.",
   },
   {
    "ar": "(الطباعة على الوشين) بتوفر الورق، وبتتظبط من إعدادات الطابعة.",
    "en": "Two-sided printing saves paper and is set in the printer settings.",
    "plain": "الطباعة على الوشين بتوفر ورق، وبتتظبط من إعدادات الطابعة نفسها مش من وورد.",
   },
   {
    "ar": "(طباعة النطاق) من (طباعة) ثم (الصفحات) بتكتب من 3 لـ 7.",
    "en": "Print a range by typing 3-7 in the Pages box.",
    "plain": "لو عايز تطبع جزء بس، في خانة الصفحات اكتب من 3 لـ 7 وهيطلع النطاق ده.",
   },
   {
    "ar": "(طباعة التعليقات) من (طباعة) ثم (طباعة العلامات) بتحطها في الهامش.",
    "en": "Printing markup puts comments in the margin.",
    "plain": "طباعة العلامات بتحط التعليقات في الهامش، فتقدر تقراها على الورق.",
   },
   {
    "ar": "(طباعة المسودة) أسرع وأوفر حبر، ومش للنسخة النهائية.",
    "en": "Draft quality prints faster and uses less ink; it is not for the final copy.",
    "plain": "طباعة المسودة أسرع وبتاكل حبر أقل، وبتطلع أخف، فمش تنفع للنسخة النهائية.",
   },
   {
    "ar": "(معاينة قبل الطباعة) بـ Ctrl+F2 أو Ctrl+P.",
    "en": "Print preview is Ctrl+F2 or Ctrl+P.",
    "plain": "معاينة قبل الطباعة بـ Ctrl+F2 أو Ctrl+P، وتشوف الشكل النهائي قبل ما تطبع.",
   },
   {
    "ar": "(حفظ كـ PDF) من (ملف) ثم (تصدير) وبيحافظ على التنسيق.",
    "en": "Save as PDF from File then Export keeps the formatting.",
    "plain": "حفظ كـ PDF من ملف ثم تصدير، والتنسيق بيفضل زي ما هو على أي جهاز.",
   },
   {
    "ar": "(PDF قابل للتعديل) بيتفتح في Word ويترجم لنص، والتنسيق ممكن يتغير.",
    "en": "An editable PDF opens in Word as text, and the layout may shift.",
    "plain": "الـ PDF القابل للتعديل بيتفتح في Word وينزل نص، بس التنسيق ممكن يتغير.",
   },
   {
    "ar": "(حفظ كصفحة ويب) مش مستحسن، وبيطلع ملفات كتير.",
    "en": "Saving as a web page is not advisable; it produces several files.",
    "plain": "حفظ كصفحة ويب مش مستحسن، لأنه بيطلع ملف ومجلد مليان ملفات تانية.",
   },
   {
    "ar": "(الاسترداد التلقائي) بيلاقي نسخة لو البرنامج قفل فجأة.",
    "en": "AutoRecover finds a copy when the program closes suddenly.",
    "plain": "الاسترداد التلقائي بيلاقي نسخة من الملف لو البرنامج قفل فجأة قبل ما تحفظ.",
   },
   {
    "ar": "(إصدارات الملف) في OneDrive بترجّع نسخة قديمة.",
    "en": "Version history in OneDrive restores an older copy.",
    "plain": "إصدارات الملف في OneDrive بترجّع نسخة قديمة من المستند لو عدلت غلط.",
   },
   {
    "ar": "(نسخة احتياطية) قبل أي تعديل كبير: Save As باسم جديد.",
    "en": "Before a big edit, Save As under a new name.",
    "plain": "قبل أي تعديل كبير اعمل نسخة احتياطية بـ Save As باسم جديد، عشان ترجع لها.",
   },
   {
    "ar": "(التعليقات) بتتحول لملاحظات في النسخ الجديدة، والاتنين بيتشالوا من (مراجعة).",
    "en": "Comments became notes in newer builds; both are removed from Review.",
    "plain": "التعليقات بقت اسمها ملاحظات في النسخ الجديدة، والاتنين بيتشالوا من تبويب مراجعة.",
   },
   {
    "ar": "(تتبع التغييرات) بيوري الإضافة بلون والحذف بخط على النص.",
    "en": "Track Changes shows additions in colour and deletions struck through.",
    "plain": "تتبع التغييرات بيوري الإضافة بلون والحذف بخط على النص، فتشوف كل تعديل.",
   },
   {
    "ar": "(قبول تغيير واحد) من (مراجعة) ثم (قبول) وبيتنقل للي بعده.",
    "en": "Accept one change from Review and it moves to the next.",
    "plain": "قبول تغيير واحد من مراجعة بيقبله وينقلك على التغيير اللي بعده.",
   },
   {
    "ar": "(رفض كل التغييرات) بيرجّع المستند لحالته قبل التعديلات.",
    "en": "Reject All returns the document to its state before the edits.",
    "plain": "رفض كل التغييرات بيرجّع المستند لحالته قبل أي تعديل اتعمل.",
   },
   {
    "ar": "(مقارنة النسخ) بتعمل مستند تالت بيوري الفرق بين الاتنين.",
    "en": "Compare makes a third document showing the differences between two.",
    "plain": "مقارنة النسخ بتعمل مستند تالت بيوري الفرق بين النسختين جنب بعض.",
   },
   {
    "ar": "(دمج نسختين) من (مراجعة) ثم (دمج) لما يكون فيه تعديلين على نفس الملف.",
    "en": "Combine on the Review tab merges two sets of edits to the same file.",
    "plain": "دمج نسختين من مراجعة بيجمع تعديلين اتعملوا على نفس الملف في مستند واحد.",
   },
   {
    "ar": "(حماية القسم) بتمنع التعديل في جزء وتسيب الباقي.",
    "en": "Protecting a section blocks edits there and leaves the rest open.",
    "plain": "حماية القسم بتمنع التعديل في جزء معين وتسيب باقي المستند مفتوح.",
   },
   {
    "ar": "(الفهرس) بيتحدث بـ F9، ولو ضفت عنوان جديد لازم تحدّثه.",
    "en": "The table of contents updates with F9, and a new heading needs an update.",
    "plain": "الفهرس بيتحدث بـ F9، ولو ضفت عنوان جديد لازم تحدّثه عشان يظهر.",
   },
   {
    "ar": "(فهرس الصور) من (مراجع) ثم (إدراج جدول أشكال).",
    "en": "A table of figures comes from References then Insert Table of Figures.",
    "plain": "فهرس الصور من مراجع ثم إدراج جدول أشكال، وبيجمع الصور بأرقامها.",
   },
   {
    "ar": "(المراجع) ثم (نمط) بيثبت شكل الاستشهاد في المستند كله.",
    "en": "A citation style on the References tab fixes the format across the document.",
    "plain": "نمط الاستشهاد من تبويب مراجع بيثبت شكل الاستشهاد في المستند كله مرة واحدة.",
   },
   {
    "ar": "(قائمة المراجع) بتتعمل في الآخر من (مراجع) ثم (قائمة المراجع).",
    "en": "The bibliography is made at the end from References then Bibliography.",
    "plain": "قائمة المراجع بتتعمل في آخر المستند من مراجع ثم قائمة المراجع.",
   },
   {
    "ar": "(حاشية سفلية) بترقّم في كل صفحة أو في المستند كله حسب الاختيار.",
    "en": "Footnotes number per page or across the document, by your choice.",
    "plain": "الحاشية السفلية بترقّم في كل صفحة أو في المستند كله، على حسب اللي تختاره.",
   },
   {
    "ar": "(حاشية نهائية) بتتجمع في آخر المستند أو آخر القسم.",
    "en": "Endnotes gather at the end of the document or the section.",
    "plain": "الحاشية النهائية بتتجمع في آخر المستند أو آخر القسم، مش تحت الصفحة.",
   },
   {
    "ar": "(العلامات المرجعية) مفيدة في المستندات الطويلة للتنقل السريع.",
    "en": "Bookmarks are useful in long documents for quick navigation.",
    "plain": "العلامات المرجعية مفيدة في المستندات الطويلة عشان تنقل بسرعة بين الأجزاء.",
   },
   {
    "ar": "(النص المخفي) بيطلع في الطباعة لو الخيار اتفعّل.",
    "en": "Hidden text prints only when the option is on.",
    "plain": "النص المخفي مش بيطلع في الطباعة إلا لو الخيار بتاعه اتفعّل.",
   },
   {
    "ar": "(الرموز) غير المدعومة في الخط بتظهر كمربعات، وغيّر الخط لو ده حصل.",
    "en": "Unsupported characters show as boxes; change the font when that happens.",
    "plain": "الرموز اللي الخط مش بيدعمها بتظهر كمربعات، ولو ده حصل غيّر الخط.",
   },
   {
    "ar": "(الخطوط) المضمنة في الملف بتخلي الشكل ثابت على أي جهاز.",
    "en": "Embedded fonts keep the look the same on any machine.",
    "plain": "الخطوط المضمنة في الملف بتخلي الشكل زي ما هو على أي جهاز يفتحه.",
   },
   {
    "ar": "(حجم الملف) بيكبر بالصور غير المضغوطة، و(ضغط الصور) بيحلها.",
    "en": "Uncompressed pictures make the file big; Compress Pictures fixes it.",
    "plain": "حجم الملف بيكبر من الصور غير المضغوطة، وضغط الصور بيصغّره من غير ما تشيلها.",
   },
   {
    "ar": "(مسح البيانات الشخصية) من (ملف) ثم (معلومات) قبل المشاركة.",
    "en": "Remove personal information from File then Info before sharing.",
    "plain": "قبل ما تشارك الملف، امسح البيانات الشخصية من ملف ثم معلومات.",
   },
   {
    "ar": "(مدقق التوافق) بيوري الميزات اللي النسخ القديمة مش هتعرضها.",
    "en": "The Compatibility Checker shows features older versions will not show.",
    "plain": "مدقق التوافق بيوري الميزات اللي النسخ القديمة من وورد مش هتعرضها صح.",
   },
   {
    "ar": "(حفظ بصيغة doc) بيتطلب لما الجهاز التاني قديم، وبيضيع بعض الميزات.",
    "en": "Saving as .doc is needed for old machines and loses some features.",
    "plain": "حفظ بصيغة doc بيتطلب لما الجهاز التاني قديم، بس بعض الميزات الحديثة بتضيع في الملف.",
   },
   {
    "ar": "(وضع التوافق) بيقلل الميزات الحديثة عشان الملف يتفتح في كل مكان.",
    "en": "Compatibility Mode limits modern features so the file opens anywhere.",
    "plain": "وضع التوافق بيقلل الميزات الحديثة عشان الملف يتفتح في أي نسخة قديمة.",
   },
   {
    "ar": "(الوصف البديل) للصور من (تنسيق الصورة) ثم (نص بديل).",
    "en": "Alt text for pictures is on Picture Format then Alt Text.",
    "plain": "الوصف البديل للصور من تنسيق الصورة ثم نص بديل، وده اللي قارئ الشاشة بينطقه.",
   },
   {
    "ar": "(مدقق التسهيل) في (مراجعة) بيلاقي الصور من غير وصف.",
    "en": "The Accessibility Checker on the Review tab finds pictures without alt text.",
    "plain": "مدقق التسهيل في مراجعة بيلاقي الصور اللي من غير وصف بديل ويقولك عليها.",
   },
   {
    "ar": "(العناوين) الحقيقية أهم من التنسيق اليدوي لقارئ الشاشة وللفهرس.",
    "en": "Real heading styles matter for screen readers and the table of contents.",
    "plain": "العناوين الحقيقية أهم من التنسيق اليدوي، لأن قارئ الشاشة والفهرس بيعتمدوا عليها.",
   },
   {
    "ar": "(اللغة) لكل جزء من النص بتخلي التدقيق صح في المستند المختلط.",
    "en": "Setting the language per run keeps proofing right in a mixed document.",
    "plain": "لما تحدد اللغة لكل جزء من النص، التدقيق يبقى صح في المستند المختلط عربي وإنجليزي.",
   }
  ],
  "practice": [
   {
    "ar": "Ctrl+Shift+F12 بيفتح الطباعة في بعض النسخ، وCtrl+P في كلها.",
    "en": "Ctrl+Shift+F12 opens printing in some builds; Ctrl+P works in all.",
    "plain": "Ctrl+Shift+F12 بيفتح الطباعة في بعض النسخ بس، وCtrl+P شغال في كلها.",
   },
   {
    "ar": "Alt+Ctrl+Shift+S بيوريك جزء الأنماط لو مش ظاهر.",
    "en": "Alt+Ctrl+Shift+S shows the Styles pane when it is hidden.",
    "plain": "لو جزء الأنماط مش ظاهر، Alt+Ctrl+Shift+S بيوريه لك على الجنب.",
   },
   {
    "ar": "Ctrl+F3 بيقص النص ويحفظه في (البناء التلقائي).",
    "en": "Ctrl+F3 cuts the text into AutoText.",
    "plain": "Ctrl+F3 بيقص النص ويحفظه في البناء التلقائي عشان تلزقه بعدين.",
   },
   {
    "ar": "F3 بيلزق آخر نص محفوظ في البناء التلقائي بعد كتابة أول كلمة.",
    "en": "F3 pastes the last AutoText entry after you type its first letters.",
    "plain": "اكتب أول كلمة من النص المحفوظ ودوس F3، ويرجع لك آخر نص في البناء التلقائي.",
   },
   {
    "ar": "Alt+F3 بيعمل بناء تلقائي من النص المحدد.",
    "en": "Alt+F3 creates an AutoText entry from the selection.",
    "plain": "Alt+F3 بيعمل بناء تلقائي من النص اللي محددّه، فتحفظه لأي مستند تاني.",
   },
   {
    "ar": "Ctrl+Shift+F3 بيلزق محتوى البناء التلقائي كامل.",
    "en": "Ctrl+Shift+F3 pastes the whole AutoText entry.",
    "plain": "Ctrl+Shift+F3 بيلزق محتوى البناء التلقائي كامل، مش أول كلمة بس.",
   },
   {
    "ar": "Ctrl+Alt+V بيفتح (لصق خاص) في Word.",
    "en": "Ctrl+Alt+V opens Paste Special in Word.",
    "plain": "Ctrl+Alt+V بيفتح لصق خاص في Word، ومنه تختار شكل المحتوى اللي جاي.",
   },
   {
    "ar": "(لصق خاص) ثم (صورة) بيحول الجدول لصورة مش قابلة للتعديل.",
    "en": "Paste Special then Picture turns a table into an image you cannot edit.",
    "plain": "لصق خاص ثم صورة بيحول الجدول لصورة، فتبقى مش قادر تعدل خلاياها.",
   },
   {
    "ar": "(لصق خاص) ثم (نص غير منسق) بيمنع تنسيق المصدر.",
    "en": "Paste Special then Unformatted Text drops the source formatting.",
    "plain": "لصق خاص ثم نص غير منسق بيمنع تنسيق المصدر وياخد شكل مستندك.",
   },
   {
    "ar": "(خيارات اللصق) بتظهر تحت النص بعد اللصق مباشرة.",
    "en": "Paste Options appear under the text right after pasting.",
    "plain": "خيارات اللصق بتظهر تحت النص بعد اللصق على طول، تختار منها الشكل.",
   },
   {
    "ar": "Ctrl+Shift+V بيلزق كنص عادي في النسخ الحديثة.",
    "en": "Ctrl+Shift+V pastes as plain text in recent builds.",
    "plain": "Ctrl+Shift+V بيلزق كنص عادي في النسخ الحديثة، من غير تنسيق.",
   },
   {
    "ar": "(تنسيق تلقائي) للجداول من (خيارات الجدول) بعد اللصق.",
    "en": "Table AutoFormat is under Table Options after pasting.",
    "plain": "تنسيق تلقائي للجداول في خيارات الجدول اللي بتظهر بعد لصق الجدول.",
   },
   {
    "ar": "(إدراج تعليق صوتي) مش موجود في Word، والنص هو الوسيلة.",
    "en": "There is no voice comment in Word; text is the way.",
    "plain": "مفيش تعليق صوتي في Word، فالوسيلة إنك تكتب التعليق نص.",
   },
   {
    "ar": "(مراجعة) ثم (قراءة بصوت عالي) بتقرا النص بالعربي والإنجليزي.",
    "en": "Read Aloud on the Review tab reads Arabic and English.",
    "plain": "قراءة بصوت عالي في مراجعة بتقرا النص بالعربي والإنجليزي، وتقدر تسمعه قبل التسليم.",
   },
   {
    "ar": "(الترجمة) بتفتح مترجم على الإنترنت وبتشتغل مع العربي.",
    "en": "Translate opens an online translator and works with Arabic.",
    "plain": "الترجمة بتفتح مترجم على الإنترنت وبتشتغل مع العربي، فمحتاجة اتصال.",
   },
   {
    "ar": "(البحث الذكي) بيبحث على الويب من داخل المستند.",
    "en": "Smart Lookup searches the web from inside the document.",
    "plain": "البحث الذكي بيبحث على الويب من جوه المستند من غير ما تسيبه.",
   },
   {
    "ar": "(باحث) في (مراجع) بيساعد في المصادر الأكاديمية.",
    "en": "Researcher on the References tab helps with academic sources.",
    "plain": "باحث في مراجع بيساعدك تلاقي مصادر أكاديمية وتستشهد بيها.",
   },
   {
    "ar": "(الحواشي) بترقّم تلقائي، والترقيم بيتغير لما تضيف واحدة في النص.",
    "en": "Footnotes renumber themselves when you add one in the middle.",
    "plain": "الحواشي بترقّم لوحدها، ولما تضيف واحدة في النص الترقيم كله بيتظبط.",
   },
   {
    "ar": "(الحاشية) بتفضل في نفس الصفحة اللي فيها الإشارة.",
    "en": "A footnote stays on the page as its reference.",
    "plain": "الحاشية بتفضل في نفس الصفحة اللي فيها إشارتها، مش تروح لصفحة تانية.",
   },
   {
    "ar": "(فاصل الحواشي) بيتظبط من (مراجع) ثم (خيارات الحاشية).",
    "en": "Footnote separators are set from References then Footnote Options.",
    "plain": "فاصل الحواشي بيتظبط من مراجع ثم خيارات الحاشية، لو عايز تغيّر شكله.",
   },
   {
    "ar": "(حاشية سفلية) في جدول بتحتاج مساحة، فكبر الصف أو افصل الجدول.",
    "en": "A footnote inside a table needs room, so widen the row or split the table.",
    "plain": "لو الحاشية جوه جدول ومفيش مكان، كبّر الصف أو افصل الجدول لجدولين.",
   },
   {
    "ar": "(مستند من قالب) من (ملف) ثم (جديد) وبتختار قالب.",
    "en": "A document from a template comes from File then New.",
    "plain": "مستند من قالب من ملف ثم جديد، وتختار القالب اللي يناسب الشغل.",
   },
   {
    "ar": "(حفظ كقالب) من (حفظ باسم) ثم (قالب Word).",
    "en": "Save as Template is in Save As.",
    "plain": "حفظ كقالب موجود في حفظ باسم، وبتختار قالب Word من أنواع الملفات.",
   },
   {
    "ar": "(القالب) بيتحفظ في مجلد القوالب وبيظهر في (جديد).",
    "en": "A template is saved in the templates folder and appears under New.",
    "plain": "القالب بيتحفظ في مجلد القوالب وبيظهر تحت جديد لما تعمل مستند.",
   },
   {
    "ar": "(الأنماط) في القالب بتتنقل للمستندات الجديدة.",
    "en": "Styles in a template carry into new documents.",
    "plain": "الأنماط اللي في القالب بتتنقل للمستندات الجديدة، فالتنسيق يبقى جاهز.",
   },
   {
    "ar": "(الصفحة الرئيسية) للقالب من (إدراج) ثم (ترويسة) ثم (تحرير الترويسة).",
    "en": "The template's header is edited from Insert then Header then Edit Header.",
    "plain": "ترويسة القالب بتتعدل من إدراج ثم ترويسة ثم تحرير الترويسة.",
   },
   {
    "ar": "(حقول) زي {DATE} و{PAGE} بتتحدث مع الطباعة.",
    "en": "Fields such as DATE and PAGE update when printed.",
    "plain": "الحقول زي DATE وPAGE بتتحدث لوحدها مع الطباعة، فالتاريخ بيطلع صح.",
   },
   {
    "ar": "Ctrl+F11 بيقفل الحقل، وCtrl+Shift+F11 بيفتحه.",
    "en": "Ctrl+F11 locks a field and Ctrl+Shift+F11 unlocks it.",
    "plain": "Ctrl+F11 بيقفل الحقل عشان ما يتغيرش، وCtrl+Shift+F11 بيفتحه تاني.",
   },
   {
    "ar": "(تحديث الحقول) قبل الطباعة بـ Ctrl+A ثم F9.",
    "en": "Update fields before printing with Ctrl+A then F9.",
    "plain": "قبل الطباعة اعمل Ctrl+A بعدين F9 عشان كل الحقول تاخد قيمها الجديدة.",
   },
   {
    "ar": "(العناوين) بترقيم تلقائي بـ (ترقيم متعدد المستويات) مربوط بالأنماط.",
    "en": "Headings number themselves with a multilevel list tied to the styles.",
    "plain": "ترقيم متعدد المستويات مربوط بالأنماط بيولّد أرقام العناوين لوحده زي 1 و1.1.",
   },
   {
    "ar": "(العنوان 1) في Word بيظهر في مخطط المستند.",
    "en": "Heading 1 appears in the Navigation Pane.",
    "plain": "أي فقرة نمطها العنوان 1 بتظهر في مخطط المستند على الجنب.",
   },
   {
    "ar": "(مستويات العناوين) بتتحكم في الفهرس وفي شريط التنقل.",
    "en": "Heading levels drive the table of contents and the navigation bar.",
    "plain": "مستويات العناوين هي اللي بتحدد إيه يظهر في الفهرس وإيه يبان في شريط التنقل.",
   },
   {
    "ar": "(فهرس المحتويات) بيتحط بعد الغلاف، وبيتحدث بـ F9.",
    "en": "The table of contents sits after the cover and updates with F9.",
    "plain": "الفهرس بيتحط بعد الغلاف، وبعد أي تعديل بيتحدث بـ F9.",
   },
   {
    "ar": "(فهرس مخصص) بيختار المستويات اللي تظهر.",
    "en": "A custom contents picks which levels appear.",
    "plain": "الفهرس المخصص بيخليك تختار المستويات اللي تظهر فيه، فتقدر تخفي المستوى التالت.",
   },
   {
    "ar": "(الغلاف) بيتعمل من (إدراج) ثم (غلاف).",
    "en": "A cover comes from Insert then Cover Page.",
    "plain": "الغلاف بيتعمل من إدراج ثم غلاف، وبيتضاف قبل أول صفحة في المستند.",
   },
   {
    "ar": "(رقم الصفحة) في الغلاف مش مطلوب، و(صفحة أولى مختلفة) بيمنعه.",
    "en": "The cover usually has no page number; Different First Page handles it.",
    "plain": "مش مطلوب رقم على الغلاف، وخيار صفحة أولى مختلفة بيشيله من الصفحة الأولى.",
   },
   {
    "ar": "(فاصل قسم) قبل الغلاف بيخلي الترقيم يبدأ من الصفحة اللي بعده.",
    "en": "A section break before the cover starts numbering after it.",
    "plain": "لو حطيت فاصل قسم قبل الغلاف، الترقيم يبدأ من الصفحة اللي بعده.",
   },
   {
    "ar": "(ترقيم يبدأ من 1) بعد الغلاف من (تنسيق أرقام الصفحات).",
    "en": "Numbering restarts at 1 after the cover from Format Page Numbers.",
    "plain": "بعد الغلاف تختار تنسيق أرقام الصفحات وتخلي الترقيم يبدأ من 1.",
   },
   {
    "ar": "(الاتجاه الأفقي) لصفحة واحدة محتاج فاصل قسم قبلها وبعدها.",
    "en": "A landscape page needs a section break before and after it.",
    "plain": "الصفحة الأفقية لوحدها محتاجة فاصل قسم قبلها وفاصل بعدها.",
   },
   {
    "ar": "(الهوامش) بتتظبط لكل قسم لو المستند أقسام.",
    "en": "Margins are set per section in a multi-section document.",
    "plain": "لو المستند أقسام، كل قسم ليه هوامشه، فتظبطها على القسم نفسه.",
   },
   {
    "ar": "(الطباعة على الوشين) بتخلي الهامش الداخلي أوسع.",
    "en": "Two-sided printing needs a wider inside margin.",
    "plain": "في الطباعة على الوشين الهامش الداخلي بيبقى أوسع عشان مكان التدبيس.",
   },
   {
    "ar": "(الهامش المتسع) لليد اللي بتقرا، وبيتحط في (هوامش مخصصة).",
    "en": "A wider margin suits the reading hand and is set in Custom Margins.",
    "plain": "الهامش المتسع بيدي مكان لليد اللي بتقرا، وبيتحط من هوامش مخصصة.",
   },
   {
    "ar": "(ترويسة) فيها اسم المركز في كل صفحة من (إدراج).",
    "en": "A header with the centre's name on every page comes from Insert.",
    "plain": "اسم المركز في كل صفحة بيتحط في الترويسة من إدراج، فبيتكرر لوحده.",
   },
   {
    "ar": "(حقول الترويسة) بتتحدث لوحدها زي رقم الصفحة.",
    "en": "Header fields such as the page number update on their own.",
    "plain": "حقول الترويسة زي رقم الصفحة بتتحدث لوحدها مع كل صفحة.",
   },
   {
    "ar": "(الملفات) اللي فيها صور كتير بتحتاج ضغط قبل الإرسال.",
    "en": "Files with many pictures need compressing before sending.",
    "plain": "الملف اللي فيه صور كتير بيبقى تقيل، فاضغط الصور قبل ما تبعته.",
   },
   {
    "ar": "(حجم الملف) بيتأثر بالخطوط المضمنة كمان.",
    "en": "Embedded fonts add to the file size too.",
    "plain": "الخطوط المضمنة كمان بتزوّد حجم الملف، فشيلها لو مش محتاجها.",
   },
   {
    "ar": "(PDF) بيتحفظ من (تصدير) وبيكون أصغر من الملف الأصلي غالباً.",
    "en": "A PDF exported from the file is usually smaller than the original.",
    "plain": "الـ PDF بيتحفظ من تصدير وبيطلع أصغر من ملف وورد في الغالب.",
   },
   {
    "ar": "(PDF) بيحافظ على الخطوط لو اتضمنت.",
    "en": "A PDF keeps the fonts when they are embedded.",
    "plain": "الـ PDF بيحافظ على الخطوط لو اتضمنت، فالشكل يبقى زي ما هو.",
   },
   {
    "ar": "(توقيع إلكتروني) من (إدراج) ثم (خط توقيع).",
    "en": "A signature line comes from Insert then Signature Line.",
    "plain": "خط التوقيع من إدراج بيحط سطر توقع فيه اسمك وتوقيعك.",
   },
   {
    "ar": "(التوقيع) المكتوب بيتصور وبيتحط كصورة، وده مش توقيع إلكتروني معتمد.",
    "en": "A handwritten signature is a picture, not a certified digital signature.",
    "plain": "التوقيع المكتوب بيتصور وبيتحط كصورة، وده مش توقيع إلكتروني معتمد.",
   },
   {
    "ar": "(كلمة سر) على المستند بتمنع الفتح، وحماية التحرير بتمنع التعديل.",
    "en": "A document password stops opening; Restrict Editing stops editing.",
    "plain": "كلمة السر بتمنع فتح المستند، وحماية التحرير بتمنع تعديله بس.",
   },
   {
    "ar": "(تشفير) بيستخدم تشفير قوي، ولو نسيت كلمة السر مفيش استرجاع.",
    "en": "Encryption is strong, and a forgotten password cannot be recovered.",
    "plain": "التشفير بيستخدم تشفير قوي، ولو نسيت كلمة السر مفيش استرجاع.",
   },
   {
    "ar": "(مسح المعلومات الشخصية) قبل المشاركة من (ملف) ثم (معلومات).",
    "en": "Remove personal information before sharing, from File then Info.",
    "plain": "قبل المشاركة امسح المعلومات الشخصية من ملف ثم معلومات.",
   },
   {
    "ar": "(مدقق التوافق) بيوري الميزات غير المدعومة في النسخ القديمة.",
    "en": "The Compatibility Checker lists features old versions do not support.",
    "plain": "مدقق التوافق بيقولك الميزات اللي النسخ القديمة مش هتعرضها.",
   },
   {
    "ar": "(وضع القراءة) في (عرض) بيخفي أدوات التحرير.",
    "en": "Reading View hides the editing tools.",
    "plain": "وضع القراءة في عرض بيخفي أدوات التحرير عشان تقرا بس.",
   },
   {
    "ar": "(التركيز) بيخفي كل حاجة إلا الصفحة.",
    "en": "Focus hides everything but the page.",
    "plain": "التركيز بيخفي كل حاجة إلا الصفحة، فمفيش حاجة تشتتك وانت بتكتب.",
   },
   {
    "ar": "(الطباعة السريعة) بتطبع بالإعدادات المحفوظة.",
    "en": "Quick Print uses the saved settings.",
    "plain": "الطباعة السريعة بتطبع بالإعدادات المحفوظة من غير ما تسألك تاني.",
   },
   {
    "ar": "(إعدادات الطابعة) بتتحفظ مع المستند.",
    "en": "Printer settings are saved with the document.",
    "plain": "إعدادات الطابعة بتتحفظ مع المستند، فترجع زي ما هي لما تفتحه.",
   },
   {
    "ar": "(صفحات محددة) في الطباعة بتكتب 2,5,7-9.",
    "en": "Print specific pages by typing 2,5,7-9.",
    "plain": "لو عايز صفحات معينة اكتب 2,5,7-9 في خانة الصفحات.",
   },
   {
    "ar": "(طباعة الوجهين يدوياً) بطلب منك تقلب الورق.",
    "en": "Manual duplex asks you to turn the paper over.",
    "plain": "في الطباعة اليدوية على الوشين الطابعة بتطلب منك تقلب الورق بنفسك.",
   },
   {
    "ar": "(معاينة) قبل الطباعة بتوفر الورق والحبر.",
    "en": "Previewing before printing saves paper and ink.",
    "plain": "المعاينة قبل الطباعة بتوفر ورق وحبر، لأنك تشوف الغلط قبل ما يطبع.",
   },
   {
    "ar": "(التدقيق) قبل الطباعة بيمسك الأخطاء الواضحة.",
    "en": "Proofing before printing catches the obvious mistakes.",
    "plain": "التدقيق بيمسك الأخطاء الواضحة قبل ما الورق يطلع.",
   },
   {
    "ar": "(المراجعة) من شخص تاني بتكشف اللي إنت مش شايفه.",
    "en": "A second reader sees what you no longer can.",
    "plain": "مراجعة حد تاني بتكشف الأخطاء اللي عينك عدت عليها.",
   },
   {
    "ar": "(الحفظ التلقائي) بيمنع الفقد لو الكهرباء قطعت.",
    "en": "AutoSave prevents loss when the power goes.",
    "plain": "الحفظ التلقائي بيمنع فقد الشغل لو الكهرباء قطعت.",
   },
   {
    "ar": "(الاسترداد) بيلاقي نسخة لو البرنامج قفل فجأة.",
    "en": "Recovery finds a copy when the program closes suddenly.",
    "plain": "لو البرنامج قفل فجأة، الاسترداد بيلاقي آخر نسخة محفوظة.",
   },
   {
    "ar": "(النسخ الاحتياطي) على OneDrive بيحمي من تلف الجهاز.",
    "en": "A copy on OneDrive protects against a broken machine.",
    "plain": "نسخة على OneDrive بتحمي الشغل لو الجهاز اتلف.",
   },
   {
    "ar": "(الإصدارات) بتوريك كل حفظ، وبتقدر ترجّع أي واحد.",
    "en": "Version history lists every save and restores any of them.",
    "plain": "الإصدارات بتوريك كل حفظ اتعمل، وتقدر ترجّع أي واحد فيهم.",
   },
   {
    "ar": "(التعاون) في الوقت الحقيقي محتاج حفظ على OneDrive.",
    "en": "Real-time co-authoring needs the file saved on OneDrive.",
    "plain": "التعاون في الوقت الحقيقي محتاج الملف محفوظ على OneDrive.",
   },
   {
    "ar": "(التعليقات) في الوقت الحقيقي بتظهر للكل.",
    "en": "Comments appear for everyone in real time.",
    "plain": "التعليقات في الوقت الحقيقي بتظهر لكل اللي فاتحين الملف على طول.",
   },
   {
    "ar": "(تتبع التغييرات) بيتحفظ مع الملف وبيبان لأي حد يفتحه.",
    "en": "Track Changes is saved in the file and shows for anyone who opens it.",
    "plain": "تتبع التغييرات بيتحفظ مع الملف، فأي حد يفتحه بيشوف التعديلات.",
   },
   {
    "ar": "(قبول الكل) قبل الإرسال للعميل، وإلا هيشوف التعديلات.",
    "en": "Accept all changes before sending, or the reader sees the edits.",
    "plain": "قبل ما تبعت للعميل اعمل قبول الكل، وإلا هيشوف التعديلات متعلمة.",
   },
   {
    "ar": "(مقارنة) بتحفظ نسخة تالتة، فخد بالك من اسم الملف.",
    "en": "Compare saves a third file, so watch the file name.",
    "plain": "المقارنة بتحفظ نسخة تالتة، فخد بالك من اسم الملف عشان متتلخبطش.",
   },
   {
    "ar": "(دمج) بينسخ التعديلات في نسخة واحدة.",
    "en": "Combine merges the edits into one copy.",
    "plain": "الدمج بينسخ التعديلات في نسخة واحدة، مش بيسيب نسختين.",
   },
   {
    "ar": "(المراجعة النهائية) بتمسح التعليقات والتغييرات المتتبعة.",
    "en": "A final review clears comments and tracked changes.",
    "plain": "المراجعة النهائية بتمسح التعليقات والتغييرات المتتبعة قبل التسليم.",
   },
   {
    "ar": "(الأخطاء الشائعة) في المستندات العربية: الاتجاه، والتشكيل، والأرقام.",
    "en": "Common Arabic document faults: direction, diacritics and digits.",
    "plain": "أكتر أخطاء المستندات العربية: الاتجاه والتشكيل والأرقام، راجعهم قبل الطباعة.",
   },
   {
    "ar": "(الكشيدة) مش مدعومة في كل الخطوط، فاختبر الشكل قبل الطباعة.",
    "en": "Kashida is unsupported in some fonts, so check the look before printing.",
    "plain": "الكشيدة مش مدعومة في كل الخطوط، فاختبر الشكل قبل ما تطبع.",
   },
   {
    "ar": "(المسافات) الزيادة بين الكلمات بتبان في المحاذاة من الناحيتين.",
    "en": "Extra word spacing shows in justified text.",
    "plain": "المسافات الزيادة بين الكلمات بتبان أوضح في المحاذاة من الناحيتين.",
   },
   {
    "ar": "(الترقيم) في القوائم العربية بيبدأ من اليمين لو الاتجاه صح.",
    "en": "Numbering in Arabic lists starts from the right when the direction is right.",
    "plain": "ترقيم القوايم العربية بيبدأ من اليمين لو اتجاه الفقرة مضبوط.",
   },
   {
    "ar": "(الجدول) العربي بيعكس ترتيب الأعمدة لو المستند من اليمين للشمال.",
    "en": "An Arabic table reverses the column order when the document runs right to left.",
    "plain": "الجدول في مستند من اليمين للشمال بيعكس ترتيب الأعمدة، فالأول يبقى على اليمين.",
   },
   {
    "ar": "(الترويسة) العربية بتتظبط من (إدراج) زي أي لغة.",
    "en": "An Arabic header is set from Insert like any other.",
    "plain": "الترويسة العربية بتتظبط من إدراج زي أي لغة، مفيش فرق.",
   },
   {
    "ar": "(الخط) العربي بيحتاج مسافة أكبر بين السطور للقراءة.",
    "en": "Arabic text needs more line spacing to read well.",
    "plain": "الخط العربي محتاج مسافة أكبر بين السطور عشان الحروف تتنفس.",
   },
   {
    "ar": "(الحجم) 14 للعربي أنسب من 12 في الطباعة.",
    "en": "Fourteen point suits Arabic better than twelve in print.",
    "plain": "حجم 14 للعربي أنسب من 12 في الطباعة، لأن الحروف أدق.",
   },
   {
    "ar": "(الطباعة) العربية على ورق A4 بتوفر مساحة أكبر للهوامش.",
    "en": "Arabic on A4 leaves more room at the margins.",
    "plain": "ورق A4 بيدي مساحة أكبر للهوامش في النص العربي.",
   },
   {
    "ar": "(الملفات) المختلطة عربي وإنجليزي بتحتاج ضبط الاتجاه لكل فقرة.",
    "en": "Mixed Arabic and English needs the direction set per paragraph.",
    "plain": "الملف المختلط عربي وإنجليزي محتاج ضبط الاتجاه لكل فقرة لوحدها.",
   },
   {
    "ar": "(الأقواس) والأرقام في النص المختلط بتتقلب، وضبط الاتجاه بيحلها.",
    "en": "Brackets and digits flip in mixed text, and setting the direction fixes it.",
    "plain": "الأقواس والأرقام بتتقلب في النص المختلط، وضبط الاتجاه بيحلها.",
   },
   {
    "ar": "(الفاصلة) العربية «،» بتتكتب من الكيبورد العربي.",
    "en": "The Arabic comma is typed from the Arabic keyboard.",
    "plain": "الفاصلة العربية بتتكتب من الكيبورد العربي، ومش هي الفاصلة الإنجليزية.",
   },
   {
    "ar": "(الفاصلة المنقوطة) «؛» كذلك من الكيبورد العربي.",
    "en": "The Arabic semicolon comes from the Arabic keyboard too.",
    "plain": "الفاصلة المنقوطة كمان من الكيبورد العربي، وبتستخدم بين الجمل المتصلة.",
   },
   {
    "ar": "(علامة الاستفهام) «؟» بتتقلب لو الاتجاه غلط.",
    "en": "The Arabic question mark flips when the direction is wrong.",
    "plain": "علامة الاستفهام بتتقلب لو اتجاه الفقرة غلط، وظبطه بيرجعها صح.",
   },
   {
    "ar": "(التاريخ) في المستند العربي بيتكتب بالشكل المتعارف عليه في المركز.",
    "en": "Dates in an Arabic document follow the centre's usual form.",
    "plain": "التاريخ في المستند العربي بيتكتب بالشكل المتعارف عليه في المركز، مش بشكل تاني.",
   },
   {
    "ar": "(الترقيم) الهندي والعربي بيختار من إعدادات الخط.",
    "en": "Hindi and Arabic digits are chosen in the font settings.",
    "plain": "شكل الترقيم هندي أو عربي بيتختار من إعدادات الخط نفسه.",
   },
   {
    "ar": "(الأرقام) في الجداول لازم تكون بنفس الشكل في العمود كله.",
    "en": "Digits in a table should be the same form down the whole column.",
    "plain": "في الجدول خلي شكل الأرقام واحد في العمود كله، مش مخلوط.",
   },
   {
    "ar": "(الخط) Arial وTahoma بيشتغلوا عربي وإنجليزي في نفس السطر.",
    "en": "Arial and Tahoma handle Arabic and English on the same line.",
    "plain": "خطوط Arial وTahoma بتشتغل عربي وإنجليزي في نفس السطر من غير مشاكل.",
   },
   {
    "ar": "(الخطوط) المزخرفة العربية بتبان حلوة في العنوان وصعبة في النص.",
    "en": "Decorative Arabic faces suit a heading and fight the body text.",
    "plain": "الخطوط المزخرفة حلوة في العنوان وصعبة في النص، فخليها للعناوين.",
   },
   {
    "ar": "(الطباعة) بالأبيض والأسود بتحتاج تباين أعلى في الخط.",
    "en": "Black and white printing needs stronger contrast in the type.",
    "plain": "لو هتطبع أبيض وأسود، محتاج تباين أعلى في الخط عشان يبان.",
   },
   {
    "ar": "(الفهرس) العربي بيتظبط من (مراجع) زي الإنجليزي.",
    "en": "An Arabic contents page is set from References like an English one.",
    "plain": "الفهرس العربي بيتظبط من مراجع زي الإنجليزي بالظبط.",
   },
   {
    "ar": "(الحواشي) العربية بتظهر من اليمين لو الاتجاه مضبوط.",
    "en": "Arabic footnotes sit on the right when the direction is right.",
    "plain": "الحواشي العربية بتظهر من اليمين لو الاتجاه مضبوط في المستند.",
   },
   {
    "ar": "(التدقيق) العربي بيحتاج اللغة مضبوطة لكل جزء.",
    "en": "Arabic proofing needs the language set for each run.",
    "plain": "التدقيق العربي محتاج اللغة مضبوطة لكل جزء، وإلا مش هيدقق.",
   },
   {
    "ar": "(الملف) النهائي بيتحفظ بصيغة PDF قبل التسليم عشان الشكل.",
    "en": "The final file is saved as PDF before handover so the look holds.",
    "plain": "قبل التسليم احفظ الملف بصيغة PDF عشان الشكل يثبت.",
   },
   {
    "ar": "(النسخة) الورقية بتتطبع وتتراجع بالإيد قبل التسليم.",
    "en": "The paper copy is printed and checked by hand before handover.",
    "plain": "النسخة الورقية بتتطبع وتتراجع بالإيد قبل التسليم، لأن الشاشة بتخبي حاجات.",
   },
   {
    "ar": "(النسخة) الرقمية بتتبعت بالبريد مع اسم واضح.",
    "en": "The digital copy is sent with a clear file name.",
    "plain": "النسخة الرقمية بتتبعت بالبريد مع اسم ملف واضح.",
   },
   {
    "ar": "(اسم الملف) فيه التاريخ والموضوع، وده بيوفر وقت البحث.",
    "en": "The file name carries the date and the subject, which saves search time.",
    "plain": "خلي اسم الملف فيه التاريخ والموضوع، وهتوفر وقت كبير في البحث بعدين.",
   },
   {
    "ar": "(المجلد) المنظم بيسهل الرجوع للملفات القديمة.",
    "en": "An organised folder makes old files easy to find.",
    "plain": "المجلد المنظم بيرجّعك للملفات القديمة بسرعة بدل ما تدور.",
   },
   {
    "ar": "(النسخ) المتعددة بتحتاج تسمية واضحة وإلا هتتلخبط.",
    "en": "Several copies need clear naming or they get confused.",
    "plain": "لو عندك نسخ كتير، سمّيها بوضوح وإلا هتتلخبط في النسخة الصح.",
   },
   {
    "ar": "(المراجعة) النهائية على الورق بتكشف أخطاء الشاشة.",
    "en": "A final paper read catches what the screen hides.",
    "plain": "المراجعة النهائية على الورق بتكشف أخطاء مش بتبان على الشاشة.",
   },
   {
    "ar": "(التسليم) بيشمل الملف الأصلي والـ PDF مع بعض.",
    "en": "Handover includes the source file and the PDF together.",
    "plain": "التسليم الصح بيشمل الملف الأصلي والـ PDF مع بعض.",
   }
  ],
  "centre": [
   {
    "ar": "(السيرة الذاتية) بتبدأ بقالب بسيط وبعنوان واضح للاسم.",
    "en": "A CV starts from a simple template with the name as the clear title.",
    "plain": "السيرة بتبدأ بقالب بسيط وعنوان واضح فيه اسمك.",
   },
   {
    "ar": "(السيرة) بتبقى صفحة أو اتنين للخريج الجديد.",
    "en": "A new graduate's CV runs to one or two pages.",
    "plain": "للخريج الجديد السيرة صفحة أو اتنين، مش أكتر.",
   },
   {
    "ar": "(السيرة) بتستخدم عنوان لكل قسم: التعليم، الخبرة، المهارات.",
    "en": "A CV gives each section a heading: education, experience, skills.",
    "plain": "السيرة بتقسم بعنوان لكل جزء: التعليم والخبرة والمهارات.",
   },
   {
    "ar": "(الخط) في السيرة واضح زي Calibri أو Arial بحجم 11 أو 12.",
    "en": "CV type is clear, such as Calibri or Arial at 11 or 12 point.",
    "plain": "خط واضح زي Calibri أو Arial بحجم 11 أو 12، من غير زخرفة.",
   },
   {
    "ar": "(التنسيق) الموحد أهم من الزخرفة في السيرة.",
    "en": "Consistent formatting matters more than decoration on a CV.",
    "plain": "التنسيق الموحد في السيرة أهم من أي زخرفة.",
   },
   {
    "ar": "(التاريخ) في السيرة بيتكتب بالشكل المتعارف عليه في البلد.",
    "en": "Dates on a CV follow the local convention.",
    "plain": "التاريخ في السيرة بيتكتب بالشكل المتعارف عليه في البلد اللي بتبعت لها.",
   },
   {
    "ar": "(الصورة) مش مطلوبة في كل بلد، فاسأل قبل ما تحطها.",
    "en": "A photo is not wanted everywhere, so ask before adding one.",
    "plain": "الصورة مش مطلوبة في كل بلد، فاسأل قبل ما تحطها.",
   },
   {
    "ar": "(البيانات) في السيرة بتتراجع قبل الإرسال، وخصوصاً رقم التليفون.",
    "en": "CV details get checked before sending, especially the phone number.",
    "plain": "راجع البيانات قبل الإرسال، وخصوصاً رقم التليفون.",
   },
   {
    "ar": "(الحفظ) بصيغة PDF بيحمي التنسيق عند الإرسال.",
    "en": "Saving as PDF protects the layout when you send it.",
    "plain": "حفظ السيرة بصيغة PDF بيحمي التنسيق لما تبعتها.",
   },
   {
    "ar": "(الخطاب) بيبدأ بالتاريخ ثم اسم الجهة ثم التحية.",
    "en": "A letter opens with the date, then the recipient, then the greeting.",
    "plain": "الخطاب بيبدأ بالتاريخ ثم اسم الجهة ثم التحية.",
   },
   {
    "ar": "(الخطاب) بينتهي بالتوقيع والاسم وبيانات التواصل.",
    "en": "A letter closes with the signature, the name and the contact details.",
    "plain": "الخطاب بينتهي بالتوقيع والاسم وبيانات التواصل.",
   },
   {
    "ar": "(الخطاب) الرسمي بيستخدم لغة واضحة من غير عامية.",
    "en": "A formal letter uses clear language without slang.",
    "plain": "الخطاب الرسمي بلغة واضحة من غير عامية، لأن القارئ مش من الشغل.",
   },
   {
    "ar": "(هوامش) الخطاب 2.5 سم تقريباً من كل ناحية.",
    "en": "Letter margins run about 2.5 cm on every side.",
    "plain": "هوامش الخطاب حوالي 2.5 سم من كل ناحية.",
   },
   {
    "ar": "(الخطاب) في صفحة واحدة بيفضل أوضح، ولو طال قسمه لعناوين.",
    "en": "A one-page letter reads best; a longer one needs headings.",
    "plain": "الخطاب في صفحة واحدة أوضح، ولو طال قسّمه بعناوين.",
   },
   {
    "ar": "(التقرير) بيبدأ بملخص ثم التفاصيل ثم التوصيات.",
    "en": "A report opens with a summary, then the detail, then the recommendations.",
    "plain": "التقرير بيبدأ بملخص، بعدين التفاصيل، وبعده التوصيات.",
   },
   {
    "ar": "(التقرير) بيستخدم عناوين مرقمة عشان الفهرس يشتغل.",
    "en": "A report numbers its headings so the contents page works.",
    "plain": "عناوين التقرير مرقمة عشان الفهرس يشتغل عليها.",
   },
   {
    "ar": "(التقرير) بيحتاج جدول محتويات لو أكتر من خمس صفحات.",
    "en": "A report needs a contents page past five pages.",
    "plain": "التقرير محتاج جدول محتويات لو زاد عن خمس صفحات.",
   },
   {
    "ar": "(التقرير) بيوثق مصادره في الآخر.",
    "en": "A report lists its sources at the end.",
    "plain": "التقرير بيوثق مصادره في الآخر عشان الكلام يبقى موثوق.",
   },
   {
    "ar": "(التقرير) بيستخدم جداول للأرقام مش فقرات.",
    "en": "A report puts figures in tables, not paragraphs.",
    "plain": "الأرقام في التقرير بتتحط في جداول مش في فقرات.",
   },
   {
    "ar": "(الشهادة) بتتعمل بقالب فيه مكان للاسم والتاريخ والتوقيع.",
    "en": "A certificate uses a template with room for the name, the date and the signature.",
    "plain": "الشهادة بتتعمل بقالب فيه مكان للاسم والتاريخ والتوقيع.",
   },
   {
    "ar": "(الشهادة) بتحتاج دمج مراسلات لو الأسماء كتير.",
    "en": "Many certificates need mail merge.",
    "plain": "لو الأسماء كتير، الشهادة بتتعمل بدمج مراسلات.",
   },
   {
    "ar": "(الشهادة) بتتحفظ نسخة لكل اسم لو هتتبعت لوحدها.",
    "en": "Save one copy per name when each is sent separately.",
    "plain": "لو كل شهادة هتتبعت لوحدها، احفظ نسخة لكل اسم.",
   },
   {
    "ar": "(الاستمارة) بتتعمل بجدول بحدود واضحة وخانات واسعة.",
    "en": "A form is built on a table with clear borders and wide boxes.",
    "plain": "الاستمارة بتتعمل بجدول بحدود واضحة وخانات واسعة.",
   },
   {
    "ar": "(الاستمارة) بتتحمي عشان محدش يعدل الأسئلة.",
    "en": "A form is protected so nobody edits the questions.",
    "plain": "الاستمارة بتتحمي عشان محدش يعدل الأسئلة.",
   },
   {
    "ar": "(الاستمارة) على الورق بتحتاج مسافات كافية للكتابة بالإيد.",
    "en": "A paper form needs enough space to write by hand.",
    "plain": "الاستمارة الورقية محتاجة مسافات كافية للكتابة بالإيد.",
   },
   {
    "ar": "(الملف) اللي بيقفل لوحده بيسأل عن الاسترداد في المرة الجاية.",
    "en": "A file that closes itself offers recovery next time.",
    "plain": "لو الملف قفل لوحده، هيسألك عن الاسترداد في المرة الجاية.",
   },
   {
    "ar": "(الملف) البطيء بيبقى فيه صور كبيرة أو مراجعات كتير.",
    "en": "A slow file usually holds big pictures or too many tracked changes.",
    "plain": "الملف البطيء فيه صور كبيرة أو مراجعات كتير، وده اللي بيبطّأه.",
   },
   {
    "ar": "(الملف) اللي مش بيفتح ممكن يتصلح بـ (فتح وإصلاح).",
    "en": "A file that will not open can often be repaired with Open and Repair.",
    "plain": "الملف اللي مش بيفتح ممكن يتصلح من فتح وإصلاح.",
   },
   {
    "ar": "(الخطوط) الناقصة بتظهر بخط تاني، وده بيغير الشكل.",
    "en": "Missing fonts fall back to another face, which changes the look.",
    "plain": "لو الخط مش موجود، النص بيظهر بخط تاني والشكل بيتغير.",
   },
   {
    "ar": "(الطباعة) بتطلع صفحات زيادة لو فيه فواصل أقسام كتير.",
    "en": "Extra blank pages come from too many section breaks.",
    "plain": "فواصل الأقسام الكتير بتطلع صفحات زيادة في الطباعة.",
   },
   {
    "ar": "(الطباعة) الغلط في مقاس الورق بيقطع الهوامش.",
    "en": "The wrong paper size cuts the margins.",
    "plain": "لو مقاس الورق غلط، الطباعة بتقطع الهوامش.",
   },
   {
    "ar": "(الطباعة) على A4 من ملف Letter بتغير تقسيم الصفحات.",
    "en": "Printing a Letter file on A4 changes the page breaks.",
    "plain": "لو طبعت ملف Letter على A4، تقسيم الصفحات بيتغير.",
   },
   {
    "ar": "(التعاون) بيحتاج حفظ على OneDrive أو SharePoint.",
    "en": "Collaboration needs the file saved on OneDrive or SharePoint.",
    "plain": "التعاون محتاج الملف محفوظ على OneDrive أو SharePoint.",
   },
   {
    "ar": "(التعليقات) في الوقت الحقيقي بتظهر للكل فوراً.",
    "en": "Comments appear for everyone at once in real-time editing.",
    "plain": "التعليقات في الوقت الحقيقي بتظهر للكل فوراً.",
   },
   {
    "ar": "(التعديل) المتزامن بيحصل من غير تعارض لو الملف على السحابة.",
    "en": "Simultaneous editing works without conflict on a cloud file.",
    "plain": "التعديل المتزامن بيمشي من غير تعارض لو الملف على السحابة.",
   },
   {
    "ar": "(النسخة) المحلية بتعمل تعارض لو اتعدلت في نفس الوقت.",
    "en": "A local copy creates a conflict when edited at the same time.",
    "plain": "النسخة المحلية بتعمل تعارض لو اتعدلت في نفس الوقت مع حد تاني.",
   },
   {
    "ar": "(التعارض) بيتحل باختيار نسخة، والأفضل تتفقوا على توزيع الأجزاء.",
    "en": "A conflict is resolved by picking a copy; agreeing who edits what is better.",
    "plain": "التعارض بيتحل باختيار نسخة، والأفضل تتفقوا على توزيع الأجزاء من الأول.",
   },
   {
    "ar": "(المراجعة) بتتم على نسخة واحدة معتمدة.",
    "en": "Review happens on one agreed copy.",
    "plain": "المراجعة بتتم على نسخة واحدة معتمدة، مش على كذا نسخة.",
   },
   {
    "ar": "(التعليمات) للقارئ بتتكتب في تعليق على الفقرة نفسها.",
    "en": "Instructions for the reader go in a comment on that paragraph.",
    "plain": "التعليمات بتتكتب في تعليق على الفقرة نفسها، فالقارئ يشوفها في مكانها.",
   },
   {
    "ar": "(الأنماط) بتوفر وقت في المستندات الطويلة.",
    "en": "Styles save time in long documents.",
    "plain": "الأنماط بتوفر وقت كبير في المستندات الطويلة.",
   },
   {
    "ar": "(العنوان) بمستوى واحد بيتكرر في الفهرس وفي شريط التنقل.",
    "en": "One heading level feeds both the contents page and the navigation pane.",
    "plain": "العنوان بمستوى واحد بيتكرر في الفهرس وفي شريط التنقل زي ما هو.",
   },
   {
    "ar": "(الفقرة) الجديدة بتاخد نمط اللي قبلها افتراضياً.",
    "en": "A new paragraph takes the previous paragraph's style by default.",
    "plain": "الفقرة الجديدة بتاخد نمط اللي قبلها افتراضياً، فلو مش عايز غيّره.",
   },
   {
    "ar": "(الفهرس) بيعتمد على الأنماط، فالتنسيق اليدوي مش هيتقرا.",
    "en": "The contents page reads styles, so hand formatting is invisible to it.",
    "plain": "الفهرس بيقرا الأنماط، فالتنسيق اليدوي مش هيتقرا.",
   },
   {
    "ar": "(العنوان) اليدوي مش بيظهر في الفهرس، وده سبب شائع لفهرس ناقص.",
    "en": "A hand-formatted title does not appear in the contents, a common reason it comes out short.",
    "plain": "العنوان اللي منسق بإيدك مش بيظهر في الفهرس، وده سبب شائع لفهرس ناقص.",
   },
   {
    "ar": "(الأقسام) بتسمح بترقيم وهوامش مختلفة لكل جزء.",
    "en": "Sections allow different numbering and margins per part.",
    "plain": "الأقسام بتسمح بترقيم وهوامش مختلفة لكل جزء من المستند.",
   },
   {
    "ar": "(رأس الصفحة) لكل قسم بيتظبط لوحده.",
    "en": "Each section's header is set separately.",
    "plain": "رأس الصفحة بيتظبط لكل قسم لوحده.",
   },
   {
    "ar": "(ربط بالحقل السابق) في الترويسة بيمنع الاتصال بالقسم اللي قبله.",
    "en": "Link to Previous in a header detaches it from the section before.",
    "plain": "لما تلغي ربط بالحقل السابق، الترويسة تبقى مستقلة عن القسم اللي قبله.",
   },
   {
    "ar": "(الترقيم) في الأقسام بيتابع أو يبدأ من جديد حسب الاختيار.",
    "en": "Numbering across sections continues or restarts by your choice.",
    "plain": "ترقيم الأقسام بيكمل من اللي قبله أو يبدأ من جديد، على حسب اختيارك.",
   },
   {
    "ar": "(الغلاف) من غير ترقيم بيحتاج قسم منفصل.",
    "en": "A cover without a page number needs its own section.",
    "plain": "الغلاف من غير ترقيم محتاج قسم منفصل.",
   },
   {
    "ar": "(المستند) الطويل بيتوثق بشيت غلاف وفهرس ومقدمة.",
    "en": "A long document gets a cover, a contents page and an introduction.",
    "plain": "المستند الطويل بيتوثق بشيت غلاف وفهرس ومقدمة.",
   },
   {
    "ar": "(المستند) الطويل بيتراجع على مراحل مش مرة واحدة.",
    "en": "A long document is reviewed in stages, not all at once.",
    "plain": "المستند الطويل بيتراجع على مراحل، مش مرة واحدة في الآخر.",
   },
   {
    "ar": "(النسخ) بين المراجعين بتتسمى بوضوح.",
    "en": "Copies between reviewers are named clearly.",
    "plain": "النسخ بين المراجعين بتتسمى بوضوح عشان تعرف مين عدل إيه.",
   },
   {
    "ar": "(التغييرات) المتتبعة بتتقبل أو تترفض قبل النشر.",
    "en": "Tracked changes are accepted or rejected before publishing.",
    "plain": "التغييرات المتتبعة بتتقبل أو تترفض قبل النشر.",
   },
   {
    "ar": "(الحقول) زي اسم الملف والتاريخ بتتحدث تلقائي.",
    "en": "Fields such as the file name and the date update themselves.",
    "plain": "الحقول زي اسم الملف والتاريخ بتتحدث تلقائي لما تفتح المستند.",
   },
   {
    "ar": "(الحقل) بيتحدث عند الطباعة لو الخيار مفعّل.",
    "en": "A field updates when printing if the option is on.",
    "plain": "الحقل بيتحدث عند الطباعة لو الخيار بتاعه مفعّل.",
   },
   {
    "ar": "(الفهرس) بيتحدث قبل الطباعة دايماً.",
    "en": "The contents page is updated before printing, always.",
    "plain": "الفهرس بيتحدث قبل الطباعة دايماً عشان الأرقام تبقى صح.",
   },
   {
    "ar": "(الطباعة) النهائية بتتراجع صفحة صفحة في المعاينة.",
    "en": "The final print is checked page by page in preview.",
    "plain": "الطباعة النهائية بتتراجع صفحة صفحة في المعاينة.",
   },
   {
    "ar": "(النسخة) المطبوعة بتتراجع بالإيد قبل التوقيع.",
    "en": "The printed copy is checked by hand before signing.",
    "plain": "النسخة المطبوعة بتتراجع بالإيد قبل التوقيع عليها.",
   },
   {
    "ar": "(التوقيع) في المستندات الرسمية بيتحط في المكان المخصص.",
    "en": "A signature on an official document goes in its place.",
    "plain": "التوقيع في المستندات الرسمية بيتحط في المكان المخصص له.",
   },
   {
    "ar": "(الختم) بيتحط من غير ما يغطي النص.",
    "en": "A stamp goes on without covering the text.",
    "plain": "الختم بيتحط من غير ما يغطي نص، عشان الكلام يفضل مقروء.",
   },
   {
    "ar": "(المستند) بيتحفظ بصيغة PDF بعد التوقيع عشان ميتعدلش.",
    "en": "After signing, the document is saved as PDF so it cannot change.",
    "plain": "بعد التوقيع المستند بيتحفظ PDF عشان ميتعدلش.",
   },
   {
    "ar": "(الاسم) على الملف بيوصف المحتوى والتاريخ.",
    "en": "The file name describes the content and the date.",
    "plain": "اسم الملف بيوصف المحتوى والتاريخ، وده بيخلي الترتيب أسهل.",
   },
   {
    "ar": "(المجلد) بيتقسم بالمشروع أو السنة.",
    "en": "Folders split by project or year.",
    "plain": "المجلد بيتقسم بالمشروع أو بالسنة، عشان تلاقي الملف بسرعة.",
   },
   {
    "ar": "(النسخة) الاحتياطية على السحابة بتنجي من تلف الجهاز.",
    "en": "A cloud copy survives a broken machine.",
    "plain": "النسخة الاحتياطية على السحابة بتنجي الشغل لو الجهاز اتلف.",
   },
   {
    "ar": "(الطباعة) المزدوجة بتوفر الورق في المستندات الطويلة.",
    "en": "Duplex printing saves paper on long documents.",
    "plain": "الطباعة المزدوجة بتوفر ورق في المستندات الطويلة.",
   },
   {
    "ar": "(الطابعة) المشتركة بتحتاج طابور، فاطبع في وقت هادي.",
    "en": "A shared printer needs a queue, so print when it is quiet.",
    "plain": "الطابعة المشتركة بتبقى عليها طابور، فلو مستعجل اطبع في وقت هادي.",
   },
   {
    "ar": "(الحبر) بيجف لو الطابعة مشتغلتش فترة، فاطبع صفحة اختبار.",
    "en": "Ink dries when a printer sits idle, so print a test page.",
    "plain": "الحبر بيجف لو الطابعة قعدت فترة من غير شغل، فاطبع صفحة اختبار كل شوية.",
   },
   {
    "ar": "(المستند) المسحوب بالسكانر بيتحول لـ PDF قابل للبحث.",
    "en": "A scanned document becomes a searchable PDF.",
    "plain": "الورقة اللي جاية من السكانر بتتحول لـ PDF قابل للبحث عشان تقدر تدور في كلامها.",
   },
   {
    "ar": "(الصور) في المستند بتتقص قبل الحجم عشان متتشوهش.",
    "en": "Pictures are cropped before resizing so they do not distort.",
    "plain": "الصور بتتقص قبل ما تحدد الحجم، عشان متتشوهش وانت بتصغّرها.",
   },
   {
    "ar": "(الجدول) الواسع بيتقسم أو بيتحول لأفقي.",
    "en": "A wide table is split or the page goes landscape.",
    "plain": "الجدول الواسع بيتقسم لجدولين أو بيتحول لأفقي عشان يدخل في الصفحة.",
   },
   {
    "ar": "(الجدول) الطويل بيتكرر عنوانه في كل صفحة.",
    "en": "A long table repeats its header on every page.",
    "plain": "الجدول الطويل بيتكرر عنوانه في كل صفحة عشان تعرف الأعمدة وانت في الصفحة التانية.",
   },
   {
    "ar": "(الجدول) بيتظبط عرض الأعمدة بالتساوي قبل الطباعة.",
    "en": "Column widths are evened out before printing a table.",
    "plain": "قبل الطباعة ظبط عرض الأعمدة بالتساوي عشان الجدول يطلع مرتب.",
   },
   {
    "ar": "(الرسم) في المستند بيحتاج تسمية ومصدر.",
    "en": "A figure in a document needs a caption and a source.",
    "plain": "الرسم في المستند محتاج تسمية ومصدر، وإلا ملهوش معنى للقارئ.",
   },
   {
    "ar": "(التسمية) بتتحط تحت الصورة أو الجدول.",
    "en": "The caption goes under the picture or the table.",
    "plain": "التسمية بتتحط تحت الصورة أو الجدول، مش فوقهم.",
   },
   {
    "ar": "(المراجع) بتترتب أبجدياً أو بالظهور حسب المطلوب.",
    "en": "References are ordered alphabetically or by appearance, as required.",
    "plain": "المراجع بتترتب أبجدياً أو بترتيب الظهور، حسب اللي مطلوب منك.",
   },
   {
    "ar": "(الاقتباس) المباشر بيتحط بين علامتي تنصيص وبيوثق.",
    "en": "A direct quotation takes quotation marks and a citation.",
    "plain": "الاقتباس المباشر بيتحط بين علامتي تنصيص وبيوثق، عشان يبان إنه مش كلامك.",
   },
   {
    "ar": "(السرقة الأدبية) بتتجنب بالتوثيق الكامل.",
    "en": "Plagiarism is avoided by citing fully.",
    "plain": "السرقة الأدبية بتتجنب بالتوثيق الكامل لكل مصدر استخدمته.",
   },
   {
    "ar": "(الملخص) بيتكتب في الآخر وبيتحط في الأول.",
    "en": "A summary is written last and placed first.",
    "plain": "الملخص بيتكتب في الآخر بعد ما تخلص، وبيتحط في أول المستند.",
   },
   {
    "ar": "(المقدمة) بتشرح الغرض من المستند.",
    "en": "An introduction explains what the document is for.",
    "plain": "المقدمة بتشرح الغرض من المستند وإيه اللي القارئ هيلاقيه.",
   },
   {
    "ar": "(الخاتمة) بتلخص النتائج والتوصيات.",
    "en": "A conclusion sums up the findings and the recommendations.",
    "plain": "الخاتمة بتلخص النتائج والتوصيات في آخر المستند.",
   },
   {
    "ar": "(العنوان) بيوصف المحتوى في سطر واحد.",
    "en": "The title describes the content in one line.",
    "plain": "العنوان بيوصف المحتوى في سطر واحد، من غير تفاصيل.",
   },
   {
    "ar": "(الصياغة) البسيطة بتتوصل أسرع من الطويلة.",
    "en": "Plain wording lands faster than long sentences.",
    "plain": "الصياغة البسيطة بتوصل للقارئ أسرع من الصياغة الطويلة.",
   },
   {
    "ar": "(الجملة) القصيرة أسهل في القراءة من الطويلة.",
    "en": "Short sentences read easier than long ones.",
    "plain": "الجملة القصيرة أسهل في القراءة من الجملة الطويلة المليانة تفاصيل.",
   },
   {
    "ar": "(الفعل) المبني للمعلوم أوضح من المبني للمجهول.",
    "en": "An active verb reads clearer than a passive one.",
    "plain": "الفعل المبني للمعلوم أوضح من المبني للمجهول، لأنك تعرف مين عمل إيه.",
   },
   {
    "ar": "(المصطلح) الواحد بيتكرر بنفس الشكل في المستند كله.",
    "en": "One term keeps one form through the document.",
    "plain": "المصطلح الواحد بيتكرر بنفس الشكل في المستند كله، مش مرة كده ومرة كده.",
   },
   {
    "ar": "(التاريخ) بيتكتب بشكل واحد في المستند كله.",
    "en": "The date takes one form across the document.",
    "plain": "التاريخ بيتكتب بشكل واحد في المستند كله، عشان مفيش لبس.",
   },
   {
    "ar": "(الاختصارات) بتتعرف أول مرة تظهر.",
    "en": "An abbreviation is defined the first time it appears.",
    "plain": "الاختصارات بتتعرف أول مرة تظهر، وبعدها تستخدمها على طول.",
   },
   {
    "ar": "(الفقرة) بتبدأ بجملة موضوعية توضح فكرتها.",
    "en": "A paragraph opens with a topic sentence.",
    "plain": "الفقرة بتبدأ بجملة موضوعية بتقول فكرتها، والباقي بيشرحها.",
   },
   {
    "ar": "(الفقرة) الواحدة لفكرة واحدة.",
    "en": "One paragraph, one idea.",
    "plain": "الفقرة الواحدة لفكرة واحدة، لو فيها فكرتين اقسمها.",
   },
   {
    "ar": "(المسافات) بين الفقرات أوضح من المسافة البادئة.",
    "en": "Space between paragraphs reads cleaner than an indent.",
    "plain": "المسافات بين الفقرات أوضح من المسافة البادئة في أول سطر.",
   },
   {
    "ar": "(العنوان) مش بيتنقط في آخره.",
    "en": "A heading does not end with a full stop.",
    "plain": "العنوان مش بيتنقط في آخره، النقطة للجمل مش للعناوين.",
   },
   {
    "ar": "(الفاصلة) العربية «،» بتفصل الجمل القصيرة.",
    "en": "The Arabic comma separates short clauses.",
    "plain": "الفاصلة العربية بتفصل الجمل القصيرة المرتبطة ببعض.",
   },
   {
    "ar": "(الفاصلة المنقوطة) «؛» بتفصل جملتين مرتبطتين.",
    "en": "The Arabic semicolon joins two related clauses.",
    "plain": "الفاصلة المنقوطة بتفصل جملتين مرتبطتين في المعنى.",
   },
   {
    "ar": "(التشكيل) بيستخدم للتوضيح في الكلمات الملتبسة بس.",
    "en": "Diacritics are used to clarify ambiguous words only.",
    "plain": "التشكيل بيستخدم للتوضيح في الكلمات الملتبسة بس، مش على كل النص.",
   },
   {
    "ar": "(المراجعة) اللغوية قبل التسليم بتكشف الأخطاء الصغيرة.",
    "en": "A language check before handover catches the small slips.",
    "plain": "المراجعة اللغوية قبل التسليم بتكشف الأخطاء الصغيرة اللي عينك عدتها.",
   },
   {
    "ar": "(القراءة) بصوت عالي بتكشف الجمل المتكسرة.",
    "en": "Reading aloud exposes broken sentences.",
    "plain": "القراءة بصوت عالي بتكشف الجمل المتكسرة اللي مش بتبان وانت بتقرا في سرك.",
   },
   {
    "ar": "(القارئ) التاني بيكشف اللي إنت متعوده.",
    "en": "A second reader catches what you have stopped seeing.",
    "plain": "القارئ التاني بيكشف الغلط اللي إنت متعوده ومش شايفه.",
   },
   {
    "ar": "(التسليم) بيشمل الملف الأصلي والـ PDF.",
    "en": "Handover includes the source file and the PDF.",
    "plain": "التسليم بيشمل الملف الأصلي والـ PDF، عشان الكل يقدر يفتح.",
   },
   {
    "ar": "(الاسم) على الملف بيسهل الرجوع له.",
    "en": "A clear file name makes it findable later.",
    "plain": "الاسم على الملف بيسهل الرجوع له بعد شهور بدل ما تفتح كل ملف.",
   },
   {
    "ar": "(المستند) النهائي بيتأرشف في مجلد السنة.",
    "en": "The final document is archived in the year's folder.",
    "plain": "المستند النهائي بيتأرشف في مجلد السنة عشان يبقى موجود بعدين.",
   },
   {
    "ar": "(التعليقات) بتتشال قبل التسليم النهائي.",
    "en": "Comments come out before the final handover.",
    "plain": "التعليقات بتتشال قبل التسليم النهائي، عشان تفضل ملاحظات شغل مش جزء من المستند.",
   },
   {
    "ar": "(التغييرات) المتتبعة بتتقبل قبل الطباعة.",
    "en": "Tracked changes are accepted before printing.",
    "plain": "التغييرات المتتبعة بتتقبل قبل الطباعة عشان النسخة تبقى نهائية.",
   },
   {
    "ar": "(الحفظ) المتكرر بيحمي من الفقد.",
    "en": "Saving often protects against loss.",
    "plain": "الحفظ المتكرر بيحمي من فقد الشغل لو حصل حاجة للجهاز.",
   },
   {
    "ar": "(النسخة) الاحتياطية ضرورية قبل أي تعديل كبير.",
    "en": "A backup is essential before a big edit.",
    "plain": "خد نسخة احتياطية قبل أي تعديل كبير، عشان ترجع لو حصل غلط.",
   },
   {
    "ar": "(المجلد) المنظم بيسهل الشغل الجماعي.",
    "en": "An organised folder makes shared work easier.",
    "plain": "المجلد المنظم بيسهل الشغل الجماعي، لأن كل واحد يعرف مكان حاجته.",
   },
   {
    "ar": "(الصلاحيات) بتتظبط حسب الدور مش حسب الشخص.",
    "en": "Permissions follow the role, not the person.",
    "plain": "الصلاحيات بتتظبط حسب الدور في الشغل، مش حسب الشخص، عشان تفضل واضحة.",
   },
   {
    "ar": "(المشاركة) برابط بتحدد صلاحية القراءة أو التعديل.",
    "en": "Sharing by link sets read or edit permission.",
    "plain": "المشاركة برابط بتخليك تحدد إذا كان للقراءة بس ولا للتعديل.",
   },
   {
    "ar": "(الرابط) اللي بيسمح بالتعديل بيتشال بعد انتهاء المراجعة.",
    "en": "An edit link is withdrawn once the review ends.",
    "plain": "الرابط اللي بيسمح بالتعديل بيتشال بعد ما المراجعة تخلص.",
   },
   {
    "ar": "(النسخة) المشتركة بتتقفل بعد الاعتماد.",
    "en": "The shared copy is locked once it is approved.",
    "plain": "النسخة المشتركة بتتقفل بعد الاعتماد عشان محدش يعدل فيها.",
   },
   {
    "ar": "(الاعتماد) بيتوثق في سجل أو بريد.",
    "en": "Approval is recorded in a log or an email.",
    "plain": "الاعتماد بيتوثق في سجل أو في بريد، عشان يبقى فيه أثر.",
   },
   {
    "ar": "(التغيير) بعد الاعتماد بيحتاج اعتماد جديد.",
    "en": "A change after approval needs approval again.",
    "plain": "أي تغيير بعد الاعتماد بيحتاج اعتماد جديد عليه.",
   },
   {
    "ar": "(السجل) بيسهل تتبع مين وافق وامتى.",
    "en": "The log shows who approved and when.",
    "plain": "السجل بيسهل تعرف مين وافق وامتى، وده مهم في المستندات الرسمية.",
   },
   {
    "ar": "(الأرشفة) بتحفظ الملفات القديمة من الضياع.",
    "en": "Archiving keeps old files from being lost.",
    "plain": "الأرشفة بتحفظ الملفات القديمة من الضياع وبتفضي المجلدات للجديد.",
   },
   {
    "ar": "(الاحتفاظ) بالبيانات له مدة حسب سياسة المركز.",
    "en": "Data retention follows the centre's policy.",
    "plain": "مدة الاحتفاظ بالبيانات بتحددها سياسة المركز، مش رأيك.",
   },
   {
    "ar": "(الخصوصية) في بيانات الطلاب مهمة وبتتحمي.",
    "en": "Student data is private and is protected.",
    "plain": "الخصوصية في بيانات الطلاب مهمة، وبتتحمي ومتتنقلش لأي حد.",
   },
   {
    "ar": "(المشاركة) الخارجية بتحتاج موافقة.",
    "en": "Sharing outside needs approval.",
    "plain": "المشاركة الخارجية للملف بتحتاج موافقة قبل ما تبعته.",
   },
   {
    "ar": "(الوقت) المخصص للمراجعة جزء من الخطة.",
    "en": "Review time is part of the plan.",
    "plain": "الوقت المخصص للمراجعة جزء من الخطة، مش حاجة بتتعمل في آخر لحظة.",
   },
   {
    "ar": "(التسليم) قبل الميعاد بيدي مساحة للمراجعة.",
    "en": "Delivering early leaves room for review.",
    "plain": "التسليم قبل الميعاد بيدي مساحة للمراجعة والتصحيح.",
   },
   {
    "ar": "(الملف) اللي اتسلم بيتوثق في سجل التسليم.",
    "en": "A delivered file is recorded in the handover log.",
    "plain": "الملف اللي اتسلم بيتوثق في سجل التسليم بالتاريخ والاسم.",
   },
   {
    "ar": "(الملاحظات) من العميل بتتوثق وبتتنفذ.",
    "en": "The client's notes are recorded and acted on.",
    "plain": "ملاحظات العميل بتتوثق وبتتنفذ، عشان متضيعش في الكلام.",
   },
   {
    "ar": "(النسخة) اللي بتتسلم هي اللي اتراجعت.",
    "en": "The copy delivered is the one that was checked.",
    "plain": "النسخة اللي بتتسلم هي اللي اتراجعت، مش نسخة تانية اتعدلت بعدها.",
   },
   {
    "ar": "(الختم) والتوقيع بيتحطوا في الآخر.",
    "en": "Stamp and signature go on last.",
    "plain": "الختم والتوقيع بيتحطوا في الآخر، بعد ما كل حاجة تخلص.",
   },
   {
    "ar": "(المسح) الضوئي بعد التوقيع بيحفظ نسخة رقمية موقعة.",
    "en": "Scanning after signing keeps a signed digital copy.",
    "plain": "المسح الضوئي بعد التوقيع بيحفظ نسخة رقمية موقعة تتبعت بالبريد.",
   },
   {
    "ar": "(النسخ) الاحتياطية بتتراجع كل شهر.",
    "en": "Backups are checked monthly.",
    "plain": "النسخ الاحتياطية بتتراجع كل شهر، عشان تتأكد إنها شغالة مش موجودة بس.",
   },
   {
    "ar": "(التوثيق) بيسهل الشغل لو الشخص مش موجود.",
    "en": "Documentation keeps work moving when a person is away.",
    "plain": "التوثيق بيسهل الشغل لو الشخص اللي بيعمل الحاجة مش موجود.",
   },
   {
    "ar": "(الإجراءات) المكتوبة بتوفر وقت التدريب.",
    "en": "Written steps save training time.",
    "plain": "الإجراءات المكتوبة بتوفر وقت التدريب، لأن الجديد يقرا ويعمل.",
   },
   {
    "ar": "(القوالب) الجاهزة بتسرّع الشغل المتكرر.",
    "en": "Ready templates speed up repeated work.",
    "plain": "القوالب الجاهزة بتسرّع الشغل المتكرر وتوحد الشكل.",
   },
   {
    "ar": "(القالب) بيتحدث لما الإجراء يتغير.",
    "en": "The template is updated when the process changes.",
    "plain": "القالب بيتحدث لما الإجراء يتغير، وإلا يبقى بيدي معلومة قديمة.",
   },
   {
    "ar": "(المراجعة) المزدوجة بتقلل الأخطاء في المستندات الرسمية.",
    "en": "A double review cuts errors in official documents.",
    "plain": "المراجعة المزدوجة بتقلل الأخطاء في المستندات الرسمية، لأن اتنين بصوا.",
   },
   {
    "ar": "(الملف) بيتفتح على جهاز تاني للتأكد من الخطوط.",
    "en": "The file is opened on another machine to check the fonts.",
    "plain": "افتح الملف على جهاز تاني للتأكد من الخطوط قبل التسليم.",
   },
   {
    "ar": "(الطباعة) التجريبية بتكشف مشاكل التنسيق قبل الطباعة الكبيرة.",
    "en": "A trial print exposes layout problems before a big run.",
    "plain": "الطباعة التجريبية بتكشف مشاكل التنسيق قبل الطباعة الكبيرة.",
   },
   {
    "ar": "(الورق) المستعمل بيتحط في السلة المخصصة.",
    "en": "Used paper goes in the right bin.",
    "plain": "الورق المستعمل بيتحط في السلة المخصصة، مش في سلة عادية.",
   },
   {
    "ar": "(الملفات) القديمة بتتنقل لأرشيف بعد السنة.",
    "en": "Old files move to the archive after the year.",
    "plain": "الملفات القديمة بتتنقل لأرشيف بعد السنة عشان المجلد يفضل مرتب.",
   }
  ],
  "handover": [
   {
    "ar": "(المستند) بيتحفظ باسم واضح قبل أول تعديل كبير.",
    "en": "Save under a clear name before the first big edit.",
    "plain": "احفظ المستند باسم واضح قبل أول تعديل كبير، عشان النسخة الأصلية تفضل.",
   },
   {
    "ar": "(النسخة) التجريبية بتتميز بكلمة مسودة في الاسم.",
    "en": "A trial copy carries the word draft in its name.",
    "plain": "النسخة التجريبية بيتحط في اسمها كلمة مسودة عشان تفرقها عن النهائية.",
   },
   {
    "ar": "(المراجعة) بتتم على نسخة واحدة مش على كذا نسخة متفرقة.",
    "en": "Review happens on one copy, not several scattered ones.",
    "plain": "المراجعة بتتم على نسخة واحدة، مش على كذا نسخة متفرقة.",
   },
   {
    "ar": "(الملاحظات) المكتوبة في التعليقات بتتقفل لما تتنفذ.",
    "en": "A note in a comment is resolved once it is done.",
    "plain": "الملاحظات في التعليقات بتتقفل لما تتنفذ، عشان تعرف اللي فضل.",
   },
   {
    "ar": "(التغيير) الكبير بيتوثق في سجل مع السبب.",
    "en": "A big change is logged with its reason.",
    "plain": "التغيير الكبير بيتوثق في سجل مع السبب، عشان أي حد يفهم ليه.",
   },
   {
    "ar": "(الملف) اللي فيه صور كتير بيتحفظ مضغوط قبل الإرسال.",
    "en": "A file with many pictures is compressed before sending.",
    "plain": "الملف اللي فيه صور كتير بيتحفظ مضغوط قبل الإرسال عشان البريد يقبله.",
   },
   {
    "ar": "(الخط) الافتراضي للمركز بيتظبط في القالب مش في كل مستند.",
    "en": "The centre's default type is set in the template, not per document.",
    "plain": "الخط الافتراضي للمركز بيتظبط في القالب، مش في كل مستند لوحده.",
   },
   {
    "ar": "(الترويسة) فيها اسم المركز ورقم الهاتف.",
    "en": "The header carries the centre's name and phone number.",
    "plain": "الترويسة فيها اسم المركز ورقم الهاتف عشان تبان في كل صفحة.",
   },
   {
    "ar": "(التذييل) فيه رقم الصفحة والتاريخ.",
    "en": "The footer carries the page number and the date.",
    "plain": "التذييل فيه رقم الصفحة والتاريخ.",
   },
   {
    "ar": "(الغلاف) فيه عنوان المستند واسم صاحبه والتاريخ.",
    "en": "The cover carries the title, its owner and the date.",
    "plain": "الغلاف فيه عنوان المستند واسم صاحبه والتاريخ.",
   },
   {
    "ar": "(الفهرس) بيتولد من العناوين ومش بيتكتب بالإيد.",
    "en": "The contents page is generated from the headings, not typed.",
    "plain": "الفهرس بيتولد من العناوين لوحده، مش بيتكتب بالإيد.",
   },
   {
    "ar": "(الأرقام) في المستند بتتظبط بتنسيق واحد.",
    "en": "Figures in a document use one format.",
    "plain": "الأرقام في المستند بتتظبط بتنسيق واحد، عشان متتلخبطش.",
   },
   {
    "ar": "(الوحدات) بتتكتب في العنوان أو جنب الرقم.",
    "en": "Units go in the header or beside the number.",
    "plain": "الوحدات بتتكتب في العنوان أو جنب الرقم، عشان تعرف الرقم ده إيه.",
   },
   {
    "ar": "(المصدر) تحت الجدول أو الرسم.",
    "en": "The source goes under the table or figure.",
    "plain": "المصدر بيتحط تحت الجدول أو الرسم، مش في الهوامش.",
   },
   {
    "ar": "(الملاحظات) السفلية بترقّم تلقائي وبتتحدث لوحدها.",
    "en": "Footnotes number and update themselves.",
    "plain": "الملاحظات السفلية بترقّم تلقائي وبتتحدث لوحدها لما تضيف واحدة.",
   },
   {
    "ar": "(الاختصار) بيتعرف أول مرة وبيتستخدم بعده.",
    "en": "An abbreviation is defined once and used after that.",
    "plain": "الاختصار بيتعرف أول مرة، وبيتستخدم بعده على طول.",
   },
   {
    "ar": "(الملف) النهائي بيتصدّر PDF وبيتبعت مع الأصلي.",
    "en": "The final file is exported to PDF and sent with the source.",
    "plain": "الملف النهائي بيتصدّر PDF وبيتبعت مع الأصلي.",
   },
   {
    "ar": "(الاسم) على الملف بيتطابق مع السجل.",
    "en": "The file name matches the log.",
    "plain": "الاسم على الملف بيتطابق مع السجل، عشان الأرشفة تبقى مضبوطة.",
   },
   {
    "ar": "(الأرشفة) بتحفظ نسخة في مجلد السنة.",
    "en": "Archiving keeps a copy in the year's folder.",
    "plain": "الأرشفة بتحفظ نسخة في مجلد السنة، فالملف يبقى موجود بعد كام سنة.",
   },
   {
    "ar": "(المراجعة) الأخيرة بتتم بعد الطباعة التجريبية.",
    "en": "The last review comes after the trial print.",
    "plain": "المراجعة الأخيرة بتتم بعد الطباعة التجريبية، عشان تمسك اللي ظهر على الورق مش على الشاشة.",
   }
  ]
 },
 "excel": {
  "shortcuts": [
   {
    "ar": "Ctrl+N يفتح مصنف جديد.",
    "en": "Ctrl+N opens a new workbook.",
    "plain": "لو دوست Ctrl+N هيفتح لك مصنف جديد فاضي بشيت واحد، تبدأ فيه من الأول.",
   },
   {
    "ar": "Ctrl+O يفتح ملف موجود.",
    "en": "Ctrl+O opens an existing file.",
    "plain": "Ctrl+O بيفتح لك شاشة تختار منها ملف موجود على جهازك أو على OneDrive، بدل ما تدور عليه.",
   },
   {
    "ar": "Ctrl+S يحفظ، وF12 يفتح (حفظ باسم).",
    "en": "Ctrl+S saves, and F12 opens Save As.",
    "plain": "Ctrl+S بيحفظ المصنف، ولو عايز تحفظ نسخة تانية باسم مختلف استخدم F12 اللي بيفتح حفظ باسم.",
   },
   {
    "ar": "Ctrl+P يفتح الطباعة مع المعاينة.",
    "en": "Ctrl+P opens print with preview.",
    "plain": "Ctrl+P بيفتح الطباعة ومعاها معاينة، تشوف الصفحات هتطلع شكلها إيه قبل ما الورق يتصرف.",
   },
   {
    "ar": "Ctrl+Z يرجّع آخر خطوة، وCtrl+Y يرجّعها تاني.",
    "en": "Ctrl+Z undoes the last step, and Ctrl+Y redoes it.",
    "plain": "Ctrl+Z بيرجّع آخر خطوة عملتها، ولو رجعت زيادة Ctrl+Y بيرجّع الخطوة تاني.",
   },
   {
    "ar": "Ctrl+C وCtrl+V ينسخوا ويلزقوا، وCtrl+X يقص.",
    "en": "Ctrl+C and Ctrl+V copy and paste, and Ctrl+X cuts.",
    "plain": "Ctrl+C بينسخ الخلية اللي محدداها، وCtrl+V بيلزقها في مكان تاني، وCtrl+X بيشيلها من مكانها وينسخها.",
   },
   {
    "ar": "Ctrl+Alt+V يفتح (لصق خاص) واختيار (قيم) بيلزق الأرقام من غير المعادلات.",
    "en": "Ctrl+Alt+V opens Paste Special, and Values pastes the numbers without the formulas.",
    "plain": "Ctrl+Alt+V بيفتح لصق خاص، ولو اخترت «قيم» هيلزق الأرقام الناتجة بس من غير المعادلات اللي جابتها.",
   },
   {
    "ar": "Ctrl+F يفتح البحث، وCtrl+H الاستبدال.",
    "en": "Ctrl+F opens Find, and Ctrl+H Replace.",
    "plain": "Ctrl+F بيفتح خانة تدور بيها على نص أو رقم في الشيت، وCtrl+H بيدور ويستبدل بكلمة تانية.",
   },
   {
    "ar": "Ctrl+G أو F5 يفتح (الانتقال إلى) للوصول لخلية أو نطاق.",
    "en": "Ctrl+G or F5 opens Go To for a cell or a range.",
    "plain": "Ctrl+G أو F5 بيفتح «الانتقال إلى»، تكتب فيه اسم خلية أو نطاق ويروح لك عليه على طول.",
   },
   {
    "ar": "Ctrl+A يحدد المنطقة الحالية، ومرة تانية يحدد الشيت كله.",
    "en": "Ctrl+A selects the current region, and a second press selects the whole sheet.",
    "plain": "Ctrl+A بيحدد المنطقة المتصلة بالخلية اللي واقف فيها، ولو دوسته تاني بيحدد الشيت كله.",
   },
   {
    "ar": "Ctrl+Space يحدد العمود كله، وShift+Space الصف كله.",
    "en": "Ctrl+Space selects the whole column, and Shift+Space the whole row.",
    "plain": "Ctrl+Space بيحدد العمود كله اللي فيه الخلية، وShift+Space بيحدد الصف كله.",
   },
   {
    "ar": "Ctrl+Shift+* يحدد المنطقة المتصلة حوالين الخلية.",
    "en": "Ctrl+Shift+* selects the region around the active cell.",
    "plain": "Ctrl+Shift+* بيحدد المنطقة المتصلة حوالين الخلية، يعني الجدول اللي هي جزء منه.",
   },
   {
    "ar": "Ctrl+Home بيروح للخلية A1، وCtrl+End لآخر خلية مستخدمة.",
    "en": "Ctrl+Home goes to A1, and Ctrl+End to the last used cell.",
    "plain": "Ctrl+Home بيرجعك للخلية A1 أول الشيت، وCtrl+End بيروح لآخر خلية فيها بيانات.",
   },
   {
    "ar": "Ctrl+السهم بينط لآخر خلية فيها بيانات في الاتجاه ده.",
    "en": "Ctrl+Arrow jumps to the last cell with data in that direction.",
    "plain": "Ctrl مع السهم بينط على طول لآخر خلية فيها بيانات في الاتجاه ده، بدل ما تنزل سطر سطر.",
   },
   {
    "ar": "Ctrl+Shift+السهم بيحدد لحد آخر البيانات في الاتجاه.",
    "en": "Ctrl+Shift+Arrow selects to the end of the data in that direction.",
    "plain": "Ctrl+Shift مع السهم بيحدد كل البيانات من الخلية لحد آخر حاجة في الاتجاه ده.",
   },
   {
    "ar": "Alt+= بيحط معادلة جمع تلقائي تحت أو جنب الأرقام المحددة.",
    "en": "Alt+= inserts AutoSum below or beside the selected numbers.",
    "plain": "Alt+= بيحط معادلة جمع تلقائي تحت أو جنب الأرقام اللي محدداها، وتقدر تعدلها بعدين.",
   },
   {
    "ar": "F2 يفتح الخلية للتعديل من غير ما تمسحها.",
    "en": "F2 opens the cell for editing without clearing it.",
    "plain": "F2 بيخليك تعدل في الخلية من جوه من غير ما تمسح اللي فيها وتكتبه من الأول.",
   },
   {
    "ar": "F4 بعد تحديد مرجع بيلف بين $A$1 وA$1 و$A1 وA1.",
    "en": "F4 after selecting a reference cycles between $A$1, A$1, $A1 and A1.",
    "plain": "F4 بعد ما تحدد مرجع خلية بيلف بين $A$1 وA$1 و$A1 وA1، عشان تثبت الصف أو العمود اللي عايزه.",
   },
   {
    "ar": "F4 لو مش في معادلة بيكرر آخر أمر عملته.",
    "en": "F4 outside a formula repeats the last action.",
    "plain": "F4 لو مش واقف جوه معادلة بيكرر آخر أمر عملته، مفيد لما تعمل نفس الحركة كذا مرة.",
   },
   {
    "ar": "Ctrl+1 يفتح (تنسيق الخلايا).",
    "en": "Ctrl+1 opens Format Cells.",
    "plain": "Ctrl+1 بيفتح شاشة تنسيق الخلايا، تغير منها الأرقام واللون والحدود والمحاذاة.",
   },
   {
    "ar": "Ctrl+B عريض، وCtrl+I مائل، وCtrl+U تحته خط.",
    "en": "Ctrl+B bold, Ctrl+I italic, and Ctrl+U underline.",
    "plain": "Ctrl+B بيخلي الخط عريض، وCtrl+I مايل، وCtrl+U تحته خط، على الخلية أو النص المحدد.",
   },
   {
    "ar": "Ctrl+Shift+1 بيحول لأرقام بفاصلتين عشريتين.",
    "en": "Ctrl+Shift+1 formats as a number with two decimals.",
    "plain": "Ctrl+Shift+1 بيحوّل الأرقام لشكل فيه فاصلتين عشريتين وفاصل للألوف، زي 1,234.00.",
   },
   {
    "ar": "Ctrl+Shift+4 بيحول لعملة، وCtrl+Shift+5 لنسبة مئوية.",
    "en": "Ctrl+Shift+4 formats as currency, and Ctrl+Shift+5 as a percentage.",
    "plain": "Ctrl+Shift+4 بيحوّل الرقم لعملة، وCtrl+Shift+5 بيحوّله لنسبة مئوية بعلامة %.",
   },
   {
    "ar": "Ctrl+Shift+3 بيحول لتاريخ، وCtrl+Shift+2 للوقت.",
    "en": "Ctrl+Shift+3 formats as a date, and Ctrl+Shift+2 as time.",
    "plain": "Ctrl+Shift+3 بيحوّل الرقم لتاريخ، وCtrl+Shift+2 بيحوّله لوقت بالساعة والدقيقة.",
   },
   {
    "ar": "Ctrl+; بيحط تاريخ النهاردة كقيمة ثابتة، وCtrl+Shift+; الوقت.",
    "en": "Ctrl+; inserts today's date as a fixed value, and Ctrl+Shift+; the time.",
    "plain": "Ctrl+; بيحط تاريخ النهاردة كقيمة ثابتة مش بتتغير، وCtrl+Shift+; بيحط الوقت بنفس الطريقة.",
   },
   {
    "ar": "Ctrl+D بيملا لتحت من الخلية اللي فوق.",
    "en": "Ctrl+D fills down from the cell above.",
    "plain": "Ctrl+D بينسخ محتوى الخلية اللي فوق وينزّله في الخلية اللي تحتها، مفيد في التعبئة.",
   },
   {
    "ar": "Ctrl+R بيملا لليمين من الخلية اللي على الشمال.",
    "en": "Ctrl+R fills right from the cell to the left.",
    "plain": "Ctrl+R بينسخ الخلية اللي على الشمال ويملاها ناحية اليمين، عكس Ctrl+D.",
   },
   {
    "ar": "Ctrl+E بيشغّل (التعبئة السريعة) اللي بتتعلم النمط من الأمثلة.",
    "en": "Ctrl+E runs Flash Fill, which learns the pattern from your examples.",
    "plain": "Ctrl+E بيشغّل التعبئة السريعة: بتكتب مثال أو اتنين والإكسل يكمل الباقي على نفس النمط.",
   },
   {
    "ar": "Ctrl+T بيحول النطاق لجدول.",
    "en": "Ctrl+T turns the range into a table.",
    "plain": "Ctrl+T بيحوّل النطاق اللي محدده لجدول، وده اللي بيخلي الفلتر والعناوين جزء من الجدول.",
   },
   {
    "ar": "Ctrl+Shift+L بيشغّل أو يقفل الفلتر.",
    "en": "Ctrl+Shift+L turns the filter on or off.",
    "plain": "Ctrl+Shift+L بيشغّل الفلتر على العناوين أو بيقفله، وبيظهر سهم صغير جنب كل عنوان.",
   },
   {
    "ar": "Alt+السهم لتحت بيفتح قائمة الفلتر في عنوان العمود.",
    "en": "Alt+Down opens the filter list on a column header.",
    "plain": "Alt مع السهم لتحت بيفتح قايمة الفلتر في عنوان العمود اللي واقف فيه، تختار منها اللي تشوفه.",
   },
   {
    "ar": "Alt+Enter بينزل سطر جديد جوه نفس الخلية.",
    "en": "Alt+Enter starts a new line inside the same cell.",
    "plain": "Alt+Enter بينزل سطر جديد جوه نفس الخلية، عشان تكتب أكتر من سطر في خلية واحدة.",
   },
   {
    "ar": "Ctrl+Enter بيكتب نفس القيمة في كل الخلايا المحددة مرة واحدة.",
    "en": "Ctrl+Enter enters the same value in every selected cell at once.",
    "plain": "Ctrl+Enter بيكتب نفس القيمة في كل الخلايا اللي محدداها مرة واحدة، من غير نسخ ولزق.",
   },
   {
    "ar": "Shift+F11 بيضيف شيت جديد.",
    "en": "Shift+F11 adds a new sheet.",
    "plain": "Shift+F11 بيضيف شيت جديد للمصنف على طول، وتلاقيه في شريط الشيتات تحت.",
   },
   {
    "ar": "Ctrl+PageDown وCtrl+PageUp بينقلوا بين الشيتات.",
    "en": "Ctrl+PageDown and Ctrl+PageUp move between sheets.",
    "plain": "Ctrl+PageDown بيروح للشيت اللي بعده، وCtrl+PageUp بيرجعك للشيت اللي قبله.",
   },
   {
    "ar": "Ctrl+Shift+PageDown بيحدد أكتر من شيت مع بعض.",
    "en": "Ctrl+Shift+PageDown selects more than one sheet together.",
    "plain": "Ctrl+Shift+PageDown بيحدد أكتر من شيت مع بعض، عشان تطبعهم أو تنسخهم في مرة.",
   },
   {
    "ar": "F9 بيحسب كل المعادلات في الملف، وShift+F9 الشيت الحالي بس.",
    "en": "F9 recalculates the whole workbook, and Shift+F9 only the current sheet.",
    "plain": "F9 بيحسب كل المعادلات في المصنف، وShift+F9 بيحسب الشيت اللي انت واقف فيه بس.",
   },
   {
    "ar": "Ctrl+` بيظهر المعادلات بدل نتايجها، ونفس المفتاح بيرجّع النتايج.",
    "en": "Ctrl+` shows formulas instead of results, and the same key brings the results back.",
    "plain": "Ctrl+` بيوريك المعادلات نفسها بدل نتايجها، ودوسه تاني ترجع النتايج زي ما كانت.",
   },
   {
    "ar": "Ctrl+' بينسخ المعادلة من الخلية اللي فوق زي ما هي.",
    "en": "Ctrl+' copies the formula from the cell above as it is.",
    "plain": "Ctrl+' بينسخ المعادلة من الخلية اللي فوق زي ما هي بالظبط، من غير ما تعدلها.",
   },
   {
    "ar": "Ctrl+Shift+\" بينسخ القيمة من الخلية اللي فوق.",
    "en": "Ctrl+Shift+\" copies the value from the cell above.",
    "plain": "Ctrl+Shift+' بينسخ القيمة اللي طلعت من الخلية اللي فوق، مش المعادلة اللي وراها.",
   },
   {
    "ar": "Ctrl+K بيحط رابط في الخلية.",
    "en": "Ctrl+K inserts a link in the cell.",
    "plain": "Ctrl+K بيحط رابط في الخلية، يوديك لصفحة أو ملف تاني لما تدوس عليه.",
   },
   {
    "ar": "Ctrl+9 بيخفي الصفوف المحددة، وCtrl+Shift+9 بيرجّعها.",
    "en": "Ctrl+9 hides the selected rows, and Ctrl+Shift+9 unhides them.",
    "plain": "Ctrl+9 بيخفي الصفوف اللي محدداها، وCtrl+Shift+9 بيرجّعها تظهر تاني.",
   },
   {
    "ar": "Ctrl+0 بيخفي الأعمدة المحددة، وCtrl+Shift+0 بيرجّعها لو الويندوز سامح.",
    "en": "Ctrl+0 hides the selected columns, and Ctrl+Shift+0 unhides them where Windows allows it.",
    "plain": "Ctrl+0 بيخفي الأعمدة المحددة، وCtrl+Shift+0 بيرجّعها لو إعدادات الويندوز سامحة.",
   },
   {
    "ar": "Alt+; بيحدد الخلايا الظاهرة بس من غير المخفية.",
    "en": "Alt+; selects only the visible cells, not the hidden ones.",
    "plain": "Alt+; بيحدد الخلايا الظاهرة بس، ويسيب المخفية بره التحديد، مفيد لما تنسخ من جدول مفلتر.",
   },
   {
    "ar": "Ctrl+[ بينط للخلية اللي بتغذي المعادلة، وCtrl+] للخلايا اللي بتعتمد عليها.",
    "en": "Ctrl+[ jumps to the cells a formula uses, and Ctrl+] to the cells that depend on it.",
    "plain": "Ctrl+[ بينط للخلية اللي بتغذي المعادلة، وCtrl+] بيروح للخلايا اللي بتعتمد على الخلية دي.",
   },
   {
    "ar": "Alt+F1 بيحط رسم بياني في نفس الشيت، وF11 في شيت لوحده.",
    "en": "Alt+F1 inserts a chart in the same sheet, and F11 on its own sheet.",
    "plain": "Alt+F1 بيحط رسم بياني جوه نفس الشيت، وF11 بيحطه في شيت لوحده.",
   },
   {
    "ar": "Ctrl+Shift+$ بيحول لعملة بفاصلتين، وCtrl+Shift+% لنسبة مئوية من غير علامة الضرب.",
    "en": "Ctrl+Shift+$ formats as currency with two decimals, and Ctrl+Shift+% as a percentage without typing the sign.",
    "plain": "Ctrl+Shift+$ بيحوّل لعملة بفاصلتين، وCtrl+Shift+% لنسبة مئوية من غير ما تكتب علامة الضرب.",
   },
   {
    "ar": "Ctrl+Shift+~ بيرجّع التنسيق العام (General).",
    "en": "Ctrl+Shift+~ returns the cell to General format.",
    "plain": "Ctrl+Shift+~ بيرجّع تنسيق الخلية للعام (General)، يعني الأرقام ترجع زي ما كتبتها.",
   },
   {
    "ar": "Alt+H+O+I بيظبط عرض العمود على قد المحتوى.",
    "en": "Alt+H+O+I autofits the column width to its content.",
    "plain": "Alt+H+O+I بيظبط عرض العمود على قد أوسع محتوى فيه، من غير ما تسحب بالماوس.",
   },
   {
    "ar": "Alt+H+B+A بيحط حدود على الخلايا المحددة.",
    "en": "Alt+H+B+A applies borders to the selected cells.",
    "plain": "Alt+H+B+A بيحط حدود على الخلايا اللي محدداها، وده اختصار من شريط الصفحة الرئيسية.",
   },
   {
    "ar": "Ctrl+Shift+F يفتح تنسيق الخط زي Ctrl+D في الوورد مش هنا؛ هنا Ctrl+1.",
    "en": "There is no separate font dialog in Excel: Ctrl+1 opens Format Cells and the font tab lives there.",
    "plain": "في الإكسل Ctrl+1 هو اللي بيفتح تنسيق الخلايا، مش Ctrl+D اللي بيعمل حاجة تانية خالص هنا.",
   },
   {
    "ar": "Shift+Enter بينقل المؤشر لفوق، وTab لليمين، وEnter لتحت.",
    "en": "Shift+Enter moves the cursor up, Tab to the right, and Enter down.",
    "plain": "Shift+Enter بينقل المؤشر لفوق، وTab بيروح لليمين، وEnter بينزل لتحت، جوه الخلايا المحددة.",
   },
   {
    "ar": "Ctrl+Shift+Enter كان بيعمل معادلة صفيف، ودلوقتي Excel 365 بيعملها لوحده.",
    "en": "Ctrl+Shift+Enter used to make an array formula; Excel 365 does it on its own.",
    "plain": "Ctrl+Shift+Enter كان بيعمل معادلة صفيف في النسخ القديمة، وExcel 365 بيعملها لوحده من غير الاختصار.",
   },
   {
    "ar": "Esc بيلغي التعديل جوه الخلية ويرجّع القيمة القديمة.",
    "en": "Esc cancels the edit inside a cell and restores the old value.",
    "plain": "Esc بيلغي التعديل اللي جوه الخلية ويرجّع القيمة القديمة زي ما كانت قبل ما تبدأ تكتب.",
   },
   {
    "ar": "Ctrl+Shift+U بيفتح أو يقفل شريط المعادلة الكبير.",
    "en": "Ctrl+Shift+U expands or collapses the formula bar.",
    "plain": "Ctrl+Shift+U بيفتح شريط المعادلة الكبير أو بيقفله، عشان تشوف معادلة طويلة كاملة.",
   },
   {
    "ar": "Ctrl+F1 بيخفي أو يظهر الشريط العلوي.",
    "en": "Ctrl+F1 hides or shows the ribbon.",
    "plain": "Ctrl+F1 بيخفي الشريط العلوي عشان تكسب مساحة، ودوسه تاني يرجّعه.",
   },
   {
    "ar": "Alt+Space بيفتح قائمة النافذة، وCtrl+F4 بيقفل الملف.",
    "en": "Alt+Space opens the window menu, and Ctrl+F4 closes the file.",
    "plain": "Alt+Space بيفتح قايمة النافذة (تصغير وتكبير وقفل)، وCtrl+F4 بيقفل الملف اللي شغال عليه.",
   },
   {
    "ar": "Ctrl+Shift+P بيغير حجم الخط من شاشة تنسيق الخلايا.",
    "en": "Ctrl+Shift+P opens the font size box in Format Cells.",
    "plain": "Ctrl+Shift+P بيغيّر حجم الخط من شاشة تنسيق الخلايا، مش من شريط الأدوات.",
   },
   {
    "ar": "F7 بيشغّل التدقيق الإملائي في الشيت.",
    "en": "F7 runs the spelling check on the sheet.",
    "plain": "F7 بيشغّل التدقيق الإملائي في الشيت، ويوريك الكلمات اللي شايف إن فيها غلطة.",
   },
   {
    "ar": "Ctrl+Shift+E بيفتح (تعبئة سريعة) من الشريط في النسخ الأقدم.",
    "en": "Ctrl+Shift+E opens Flash Fill from the ribbon in older builds.",
    "plain": "Ctrl+Shift+E بيفتح التعبئة السريعة من الشريط في النسخ الأقدم من الإكسل، زي Ctrl+E في الجديد.",
   }
  ],
  "rules": [
   {
    "ar": "المرجع النسبي زي A1 بيتحرك لما تنسخ المعادلة، والمرجع المطلق زي $A$1 بيثبت.",
    "en": "A relative reference such as A1 moves when the formula is copied; an absolute one such as $A$1 stays put.",
    "plain": "المرجع النسبي بيتحرك لما تنسخ المعادلة، والمرجع المطلق بعلامات $ بيثبت على الخلية نفسها.",
   },
   {
    "ar": "لو نسخت معادلة ونزلت نتايج غلط، أول حاجة تشوفها هي علامات $ في المرجع.",
    "en": "If a copied formula gives wrong answers, the first thing to check is the $ signs in the reference.",
    "plain": "لو نسخت معادلة وطلعت نتايج غلط، بص على علامات $ في المرجع، لأنها اللي بتثبت الخلية أو تسيبها تتحرك.",
   },
   {
    "ar": "#REF! معناها إن المعادلة بتشاور على خلية أو شيت اتشال.",
    "en": "#REF! means the formula points at a cell or sheet that was deleted.",
    "plain": "#REF! بتطلع لما المعادلة بتشاور على خلية أو شيت اتشال من الملف.",
   },
   {
    "ar": "#DIV/0! معناها قسمة على صفر أو على خلية فاضية.",
    "en": "#DIV/0! means division by zero or by an empty cell.",
    "plain": "#DIV/0! معناها إنك بتقسم على صفر أو على خلية فاضية.",
   },
   {
    "ar": "#VALUE! معناها إن المعادلة مستنية رقم ووصلها نص.",
    "en": "#VALUE! means the formula expected a number and got text.",
    "plain": "لما تشوف #VALUE! يبقى فيه نص دخل في مكان رقم، زي خلية فيها مسافة أو شرطة بدل صفر.",
   },
   {
    "ar": "#N/A في VLOOKUP معناها إن القيمة مش موجودة في العمود الأول من الجدول.",
    "en": "#N/A from VLOOKUP means the value is not in the first column of the table.",
    "plain": "#N/A في VLOOKUP معناها إن القيمة اللي بتدور عليها مش في العمود الأول من الجدول.",
   },
   {
    "ar": "VLOOKUP لازم آخر وسيط فيه FALSE أو 0 لو عايز مطابقة بالظبط.",
    "en": "VLOOKUP needs FALSE or 0 as its last argument for an exact match.",
    "plain": "لو عايز مطابقة بالظبط في VLOOKUP، خلي آخر وسيط FALSE أو 0.",
   },
   {
    "ar": "XLOOKUP بياخد نطاق البحث ونطاق النتيجة، ومش محتاج ترتيب، وبيشتغل شمال زي اليمين.",
    "en": "XLOOKUP takes the search range and the result range, needs no sorting, and looks left as well as right.",
    "plain": "XLOOKUP أحسن من VLOOKUP لما تحتاج تدور على الشمال، أو لما العمود اللي هترجعه قبل عمود البحث.",
   },
   {
    "ar": "SUM بيجمع كل حاجة حتى المخفية، وSUBTOTAL بيجمع الظاهر بس.",
    "en": "SUM adds everything including hidden rows, and SUBTOTAL adds only what is visible.",
    "plain": "لو عايز مجموع اللي شايفه بس بعد الفلتر، استخدم SUBTOTAL بدل SUM لأنه بيستثني المخفي.",
   },
   {
    "ar": "COUNT بيعد الأرقام بس، وCOUNTA بيعد أي خلية فيها حاجة.",
    "en": "COUNT counts numbers only, and COUNTA counts any cell that has something in it.",
    "plain": "COUNT بيعد الأرقام بس، وCOUNTA بيعد أي خلية فيها حاجة حتى لو نص.",
   },
   {
    "ar": "IFERROR بيمسك أي خطأ ويعرض بدله قيمة تختارها.",
    "en": "IFERROR catches any error and shows the value you choose instead.",
    "plain": "IFERROR بيمسك أي خطأ في المعادلة ويعرض بدله القيمة اللي تختارها.",
   },
   {
    "ar": "النص بيلزق على الشمال افتراضياً، والرقم على اليمين: لو رقمك على الشمال يبقى هو نص.",
    "en": "Text aligns left by default and numbers right: a number sitting on the left is text.",
    "plain": "النص بيلزق على الشمال والرقم على اليمين، فلو رقمك على الشمال يبقى Excel شايفه نص.",
   },
   {
    "ar": "الفاصلة العليا قبل الرقم (') بتخلي الخلية نص حتى لو شبه الرقم.",
    "en": "A leading apostrophe (') makes the cell text even when it looks like a number.",
    "plain": "الفاصلة العليا قبل الرقم بتخلي الخلية نص، حتى لو الشكل بتاعها زي الرقم.",
   },
   {
    "ar": "التاريخ في Excel رقم، و Ctrl+; بيحط تاريخ ثابت مش معادلة.",
    "en": "A date in Excel is a number, and Ctrl+; inserts a fixed date, not a formula.",
    "plain": "التاريخ في Excel رقم في الحقيقة، و Ctrl+; بيحط تاريخ ثابت مش معادلة بتتحدث.",
   },
   {
    "ar": "لو الخلية ظاهرة ##### يبقى العمود ضيق، مش إن القيمة غلط.",
    "en": "If a cell shows ##### the column is too narrow; the value is not wrong.",
    "plain": "الـ ##### مش خطأ في الحساب، وسّع العمود أو صغّر الخط والقيمة تبان.",
   },
   {
    "ar": "الخلايا المدمجة بتكسر الترتيب والفلتر والنسخ، والأفضل (توسيط عبر التحديد) بدالها.",
    "en": "Merged cells break sorting, filtering and copying; Centre Across Selection is the safer choice.",
    "plain": "الخلايا المدمجة بتكسر الترتيب والفلتر والنسخ، والأفضل توسيط عبر التحديد بدالها.",
   },
   {
    "ar": "لو رتّبت جدول فيه معادلات، حوّله لجدول بـ Ctrl+T الأول عشان المعادلات تتحرك مع الصفوف.",
    "en": "Before sorting a range that holds formulas, turn it into a table with Ctrl+T so the formulas move with their rows.",
    "plain": "الجدول بـ Ctrl+T بيربط المعادلات بالصفوف، فلو رتّبت الصفوف المعادلة تفضل على صاحبها.",
   },
   {
    "ar": "تجميد الصفوف من (عرض) ثم (تجميد الأجزاء) بيثبت العناوين وانت بتنزل.",
    "en": "Freeze Panes on the View tab keeps the headers in place while you scroll.",
    "plain": "تجميد الصفوف من عرض ثم تجميد الأجزاء بيثبت العناوين وانت بتنزل في الجدول.",
   },
   {
    "ar": "(منطقة الطباعة) بتحدد اللي هيطلع في الورق، وبيفضل محفوظ مع الملف.",
    "en": "Print Area sets what goes on paper and is saved with the file.",
    "plain": "منطقة الطباعة بتحدد اللي هيطلع في الورق، وبيفضل محفوظ مع الملف.",
   },
   {
    "ar": "معاينة فواصل الصفحات بتوريك الورق هيتقسم فين قبل الطباعة.",
    "en": "Page Break Preview shows where the paper will split before you print.",
    "plain": "معاينة فواصل الصفحات بتوريك الورق هيتقسم فين قبل ما تطبع.",
   },
   {
    "ar": "التنسيق الشرطي بيتنفذ بالترتيب، و(إيقاف إذا صح) بيوقف اللي بعده.",
    "en": "Conditional formats apply in order, and Stop If True stops the rules below it.",
    "plain": "التنسيق الشرطي بيتنفذ بالترتيب، و إيقاف إذا صح بيوقف القواعد اللي بعده.",
   },
   {
    "ar": "التحقق من البيانات (Data Validation) بيمنع إدخال غلط، والقائمة بتخلي الاختيار من قائمة.",
    "en": "Data Validation blocks wrong entries, and the list type turns a cell into a drop-down.",
    "plain": "التحقق من البيانات بيمنع إدخال غلط، والقائمة بتخلي الاختيار من قايمة جاهزة.",
   },
   {
    "ar": "الجدول المحوري محتاج تحديث بعد أي تغيير في البيانات: (تحديث) أو Alt+F5.",
    "en": "A pivot table needs a refresh after the data changes: Refresh, or Alt+F5.",
    "plain": "الجدول المحوري محتاج تحديث بعد أي تغيير في البيانات، بـ Alt+F5 أو زرار تحديث.",
   },
   {
    "ar": "دمج الشيتات بمعادلة على الشيت التاني زي =Sheet2!A1.",
    "en": "Reference another sheet with =Sheet2!A1.",
    "plain": "دمج الشيتات بمعادلة على الشيت التاني، بكتابة =Sheet2!A1.",
   },
   {
    "ar": "لو اسم الشيت فيه مسافة، حطه بين علامتي تنصيص: ='Sales 2026'!A1.",
    "en": "If a sheet name has a space, wrap it in single quotes: ='Sales 2026'!A1.",
    "plain": "لو اسم الشيت فيه مسافة، حطه بين علامتي تنصيص زي ='Sales 2026'!A1.",
   },
   {
    "ar": "(لصق خاص) ثم (قيم) بيلزق النتيجة بدل المعادلة، وده اللي بيثبت الأرقام.",
    "en": "Paste Special then Values pastes the result instead of the formula, which is how numbers get fixed.",
    "plain": "لصق خاص ثم قيم بيلزق النتيجة بدل المعادلة، وده اللي بيثبت الأرقام.",
   },
   {
    "ar": "(لصق خاص) ثم (تخطي الفراغات) بيلزق من غير ما يمسح الخلايا اللي فيها حاجة.",
    "en": "Paste Special then Skip Blanks pastes without overwriting cells that already have content.",
    "plain": "لصق خاص ثم تخطي الفراغات بيلزق من غير ما يمسح الخلايا اللي فيها حاجة.",
   },
   {
    "ar": "(لصق خاص) ثم (طرح) بيخصم الرقم اللي نسخته من الخلايا المحددة.",
    "en": "Paste Special then Subtract takes the copied number away from the selected cells.",
    "plain": "لصق خاص ثم طرح بيخصم الرقم اللي نسخته من الخلايا المحددة.",
   },
   {
    "ar": "Ctrl+Shift+L بيشغّل الفلتر، والفلتر مش بيمسح الصفوف المخفية، بيخفيها بس.",
    "en": "Ctrl+Shift+L turns the filter on; filtering hides rows rather than deleting them.",
    "plain": "الفلتر بيخفي الصفوف مش بيحذفها، فالإجماليات بتتغير بس البيانات لسه موجودة.",
   },
   {
    "ar": "لو نسخت صفوف مفلترة ولزقتها، هتلزق المخفي كمان: استخدم Alt+; الأول.",
    "en": "Copying filtered rows pastes the hidden ones too: select visible cells with Alt+; first.",
    "plain": "لو نسخت صفوف مفلترة ولزقتها هتلزق المخفي كمان، فاستخدم Alt+; الأول.",
   },
   {
    "ar": "(إزالة التكرارات) في تبويب البيانات بتشيل الصفوف المكررة وتسيب أول واحد.",
    "en": "Remove Duplicates on the Data tab drops repeated rows and keeps the first.",
    "plain": "إزالة التكرارات في تبويب البيانات بتشيل الصفوف المكررة وتسيب أول واحد.",
   },
   {
    "ar": "(نسخ) و(لصق) بينقلوا التنسيق كمان؛ لو عايز القيمة بس استخدم لصق خاص.",
    "en": "Copy and paste bring the formatting with them; use Paste Special for the value alone.",
    "plain": "النسخ واللصق بينقلوا التنسيق كمان، فلو عايز القيمة بس استخدم لصق خاص.",
   },
   {
    "ar": "المعادلة اللي فيها $ مش بتتغير لما تسحبها، وده الفرق بين جدول بيتحسب صح وجدول بيتحسب غلط.",
    "en": "A formula with $ does not shift when dragged, which is the difference between a table that calculates and one that lies.",
    "plain": "المعادلة اللي فيها $ مش بتتغير لما تسحبها، وده الفرق بين جدول بيتحسب صح وجدول غلط.",
   },
   {
    "ar": "الخلايا اللي فيها معادلة بتتحدث لوحدها، والقيم اللي كتبتها بإيدك لأ.",
    "en": "Cells with formulas update by themselves; values you typed do not.",
    "plain": "الخلايا اللي فيها معادلة بتتحدث لوحدها، والقيم اللي كتبتها بإيدك مش بتتحدث.",
   },
   {
    "ar": "لو الشيت بطيء، Ctrl+End بيوريك آخر خلية مستخدمة، وغالباً فيه صفوف فاضية بعيدة بتكبر الملف.",
    "en": "If a sheet is slow, Ctrl+End shows the last used cell; distant empty rows are usually making the file big.",
    "plain": "لو Ctrl+End وداك لصف بعيد جداً، فيه صفوف فاضية شكلها مستخدمة، امسحها والملف يصغر.",
   },
   {
    "ar": "(إزالة) ثم (مسح الكل) بيمسح الصف كله، لكن Delete بيمسح المحتوى ويسيب التنسيق.",
    "en": "Delete removes the row entirely; pressing Delete clears the content and keeps the formatting.",
    "plain": "مسح الكل بيمسح الصف كله، لكن Delete بيمسح المحتوى ويسيب التنسيق.",
   },
   {
    "ar": "الصفوف المخفية بالفلتر مش بتتحسب في SUBTOTAL، وده اللي بيخلي الإجمالي صح.",
    "en": "Rows hidden by a filter are left out of SUBTOTAL, which is what makes the total honest.",
    "plain": "عشان كده الإجمالي في جدول مفلتر بيتحسب بـ SUBTOTAL، لأنه بيعد الظاهر بس.",
   },
   {
    "ar": "(تجميد) الصف الأول بس أسهل من تجميد الأعمدة كمان لو بتشتغل على جدول طويل.",
    "en": "Freezing only the top row is simpler than freezing columns too when you work down a long table.",
    "plain": "تجميد الصف الأول بس أسهل من تجميد الأعمدة كمان لو بتشتغل على جدول طويل.",
   },
   {
    "ar": "لو حابب تحسب نسبة من إجمالي، اقسم على خلية ثابتة بـ $ قبلها.",
    "en": "To work out a share of a total, divide by a fixed cell with $ in front of it.",
    "plain": "لو عايز نسبة من الإجمالي، اقسم على خلية ثابتة بعلامة $ قبلها.",
   },
   {
    "ar": "الدالة TODAY() بتتحدث كل يوم، و Ctrl+; بتثبت تاريخ النهاردة للأبد.",
    "en": "TODAY() updates every day, and Ctrl+; fixes today's date for good.",
    "plain": "TODAY() بتتحدث كل يوم لوحدها، و Ctrl+; بتثبت تاريخ النهاردة للأبد.",
   },
   {
    "ar": "دالة TEXT بتخلي الرقم يظهر بالشكل اللي عايزه، زي TEXT(A1,\"0.00\").",
    "en": "The TEXT function formats a number the way you want, as in TEXT(A1,\"0.00\").",
    "plain": "TEXT بتحوّل الرقم لنص بشكل جاهز، زي تاريخ أو نسبة، فتقدر تحطه جوه جملة.",
   },
   {
    "ar": "دمج النصوص بـ & أو CONCAT، والمسافة بينهم بتتكتب \" \".",
    "en": "Join text with & or CONCAT, and put the space in quotes: \" \".",
    "plain": "دمج النصوص بـ & أو CONCAT، والمسافة بينهم بتتكتب بين علامتي تنصيص.",
   },
   {
    "ar": "LEFT وRIGHT وMID بياخدوا جزء من النص، وLEN بيعد حروفه.",
    "en": "LEFT, RIGHT and MID take part of a text, and LEN counts its characters.",
    "plain": "لو عندك كود فيه أول 3 حروف اسم الفرع، LEFT بتاخدهم وLEN بتقولك طول النص.",
   },
   {
    "ar": "TRIM بيشيل المسافات الزيادة، وده أول حل لما VLOOKUP مابيلاقيش حاجة موجودة.",
    "en": "TRIM removes extra spaces, and it is the first fix when VLOOKUP cannot find a value that is there.",
    "plain": "المسافة الزيادة في آخر الاسم بتخلي VLOOKUP يفشل، وTRIM بتشيلها في ثانية.",
   },
   {
    "ar": "لو المعادلة طويلة، (تقييم المعادلة) من تبويب المعادلات بيوريك كل خطوة.",
    "en": "For a long formula, Evaluate Formula on the Formulas tab walks through it step by step.",
    "plain": "لو المعادلة طويلة، تقييم المعادلة من تبويب المعادلات بيوريك كل خطوة.",
   },
   {
    "ar": "الأخطاء الخضراء في الزاوية معناها إن Excel شايف حاجة غريبة، مش بالضرورة خطأ.",
    "en": "The little green triangles mean Excel noticed something odd, not necessarily a mistake.",
    "plain": "المثلث الأخضر تنبيه على احتمال مشكلة، زي رقم متخزن كنص، وبينفع تتجاهله لو متأكد.",
   },
   {
    "ar": "(تنسيق كجدول) بيخلي المدى يتمدد لوحده لما تضيف صف جديد.",
    "en": "Format as Table makes the range grow by itself when you add a row.",
    "plain": "تنسيق كجدول بيخلي المدى يتمدد لوحده لما تضيف صف جديد.",
   },
   {
    "ar": "اسم النطاق من (مدير الأسماء) بيخلي المعادلة تقرا أسهل: =SUM(Sales).",
    "en": "A named range from Name Manager makes formulas readable: =SUM(Sales).",
    "plain": "اسم النطاق من مدير الأسماء بيخلي المعادلة تقرا أسهل، زي =SUM(Sales).",
   },
   {
    "ar": "الحماية بكلمة سر من (مراجعة) ثم (حماية الورقة) بتمنع التعديل مش الفتح.",
    "en": "Protect Sheet on the Review tab stops edits, not opening the file.",
    "plain": "الحماية بكلمة سر من مراجعة ثم حماية الورقة بتمنع التعديل مش الفتح.",
   },
   {
    "ar": "(حماية المصنف) بكلمة سر هي اللي بتمنع الفتح، ولو نسيتها مش هتفتح.",
    "en": "Encrypt with Password is what stops the file opening, and if you forget it the file does not open.",
    "plain": "حماية المصنف بكلمة سر هي اللي بتمنع الفتح، ولو نسيتها مش هتفتح.",
   },
   {
    "ar": "لو الأرقام ظهرت كنص بعد الاستيراد، استخدم (بيانات) ثم (نص إلى أعمدة) واختار العام.",
    "en": "If imported numbers arrive as text, use Data then Text to Columns and choose General.",
    "plain": "لو الأرقام ظهرت كنص بعد الاستيراد، استخدم بيانات ثم نص إلى أعمدة واختار العام.",
   },
   {
    "ar": "(إزالة التكرارات) مش بتحافظ على ترتيبك الأصلي لو فيه أعمدة كتير، فخد نسخة قبلها.",
    "en": "Remove Duplicates can leave a surprising order with many columns, so keep a copy first.",
    "plain": "إزالة التكرارات مش بتحافظ على ترتيبك الأصلي لو فيه أعمدة كتير، فخد نسخة قبلها.",
   },
   {
    "ar": "(تجميع) في تبويب البيانات بيجمع الصفوف المتشابهة ويحسب مجموع أو متوسط لكل مجموعة.",
    "en": "Subtotal on the Data tab groups similar rows and totals or averages each group.",
    "plain": "تجميع في تبويب البيانات بيجمع الصفوف المتشابهة ويحسب مجموع أو متوسط لكل مجموعة.",
   },
   {
    "ar": "(إزالة الصفوف الفاضية) أسرع بـ (بحث) عن فراغ ثم تحديد الكل ثم حذف الصفوف.",
    "en": "Deleting blank rows is quicker with Find for a blank, then delete the found rows.",
    "plain": "أسرع طريقة تشيل الصفوف الفاضية: ابحث عن فراغ، حدد الكل، بعدين احذف الصفوف.",
   }
  ],
  "functions": [
   {
    "ar": "SUM بيجمع نطاق، وSUMIF بيجمع بشرط واحد، وSUMIFS بأكتر من شرط.",
    "en": "SUM adds a range, SUMIF adds with one condition, and SUMIFS with several.",
    "plain": "SUMIF بتحسب مجموع اللي يحقق شرط واحد، وSUMIFS لو عندك شرطين زي الفرع والشهر.",
   },
   {
    "ar": "COUNTIF بيعد بشرط، وCOUNTIFS بأكتر من شرط.",
    "en": "COUNTIF counts with a condition, and COUNTIFS with several.",
    "plain": "COUNTIF بيعد بشرط، وCOUNTIFS بيعد بأكتر من شرط.",
   },
   {
    "ar": "AVERAGE بيحسب المتوسط، وAVERAGEIF للمتوسط بشرط.",
    "en": "AVERAGE gives the mean, and AVERAGEIF the mean under a condition.",
    "plain": "AVERAGE بيحسب المتوسط، وAVERAGEIF بيحسب المتوسط بشرط.",
   },
   {
    "ar": "MAX وMIN بيجيبوا أكبر وأصغر قيمة في نطاق.",
    "en": "MAX and MIN give the largest and smallest value in a range.",
    "plain": "MAX وMIN بيفيدوك تعرف أعلى وأقل رقم في العمود من غير ما تدور بعينك.",
   },
   {
    "ar": "LARGE وSMALL بيجيبوا التاني أو التالت أكبر، زي LARGE(A1:A9,2).",
    "en": "LARGE and SMALL give the second or third largest, as in LARGE(A1:A9,2).",
    "plain": "LARGE برقم 2 بتجيب تاني أعلى قيمة، وده مفيد في ترتيب النتايج.",
   },
   {
    "ar": "ROUND بيقرّب لعدد خانات، وROUNDUP لفوق، وROUNDDOWN لتحت.",
    "en": "ROUND rounds to a number of digits, ROUNDUP always up, ROUNDDOWN always down.",
    "plain": "ROUND بتقرّب للخانات اللي تحددها، وROUNDUP بترفع دايماً حتى لو الرقم قريب.",
   },
   {
    "ar": "INT بياخد الجزء الصحيح، وMOD بيجيب الباقي بعد القسمة.",
    "en": "INT takes the whole part, and MOD gives the remainder after division.",
    "plain": "MOD بتعرف بيه إذا الرقم زوجي أو فردي، لأن الباقي من القسمة على 2 بيقولك.",
   },
   {
    "ar": "ABS بيشيل الإشارة السالبة، وده مفيد في فروق الميزانية.",
    "en": "ABS drops the minus sign, which is useful for budget differences.",
    "plain": "ABS بتشيل السالب، فتقدر تجمع الفروق في الميزانية من غير ما يلغي بعضها.",
   },
   {
    "ar": "IF بيرجّع قيمة لو الشرط صح وقيمة تانية لو غلط.",
    "en": "IF returns one value when the condition is true and another when it is false.",
    "plain": "IF بتستخدمها لما عايز الخلية تقول حاجة حسب شرط، زي ناجح أو راسب.",
   },
   {
    "ar": "IFS بيختبر شروط كتير بالترتيب من غير ما تحط IF جوه IF.",
    "en": "IFS tests several conditions in order without nesting IF inside IF.",
    "plain": "IFS بتحل محل سلسلة IF المتداخلة، فالمعادلة تبقى أقصر وأسهل في القراءة.",
   },
   {
    "ar": "AND بيرجّع صح بس لو كل الشروط صح، وOR لو واحد منها صح.",
    "en": "AND is true only when every condition is true, and OR when any one is.",
    "plain": "AND بتستخدمها لما لازم كل الشروط تتحقق، وOR لما يكفي شرط واحد.",
   },
   {
    "ar": "NOT بيقلب الشرط: NOT(A1>5) صح لو A1 أصغر من أو يساوي 5.",
    "en": "NOT flips a condition: NOT(A1>5) is true when A1 is 5 or less.",
    "plain": "NOT بيقلب الشرط، فـ NOT(A1>5) صح لو A1 أصغر من أو يساوي 5.",
   },
   {
    "ar": "SWITCH بيقارن قيمة واحدة بمجموعة اختيارات ويرجّع المقابل.",
    "en": "SWITCH compares one value against a set of choices and returns the match.",
    "plain": "SWITCH أسرع من سلسلة IF لما بتقارن نفس الخلية بقيم محددة زي أكواد المحافظات.",
   },
   {
    "ar": "VLOOKUP بيدور في أول عمود ويرجّع من عمود على اليمين برقمه.",
    "en": "VLOOKUP searches the first column and returns from a column to the right by number.",
    "plain": "VLOOKUP بترجّع عمود واحد بس، ورقم العمود بيتحسب من أول عمود البحث.",
   },
   {
    "ar": "HLOOKUP نفس الفكرة لكن في صف بدل عمود.",
    "en": "HLOOKUP does the same across a row instead of down a column.",
    "plain": "HLOOKUP نفس فكرة VLOOKUP لكن في صف بدل عمود.",
   },
   {
    "ar": "INDEX وMATCH مع بعض بيدوروا في أي اتجاه، وده أقوى من VLOOKUP.",
    "en": "INDEX and MATCH together look in any direction, which is stronger than VLOOKUP.",
    "plain": "INDEX وMATCH بتدور في أي اتجاه، فمش مضطر تخلي عمود البحث أول عمود.",
   },
   {
    "ar": "XLOOKUP بياخد (نطاق البحث، نطاق النتيجة، القيمة لو مش موجودة).",
    "en": "XLOOKUP takes the search range, the result range, and the value when nothing is found.",
    "plain": "XLOOKUP بياخد نطاق البحث ونطاق النتيجة والقيمة اللي تظهر لو مش موجودة.",
   },
   {
    "ar": "CONCAT وTEXTJOIN بيجمعوا نصوص، وTEXTJOIN بيحط فاصل بينهم ويتجاهل الفراغ.",
    "en": "CONCAT and TEXTJOIN join text, and TEXTJOIN adds a separator and skips blanks.",
    "plain": "TEXTJOIN أحسن لما تجمع أسماء بفاصلة، لأنه بيتجاهل الخلايا الفاضية.",
   },
   {
    "ar": "LEFT وRIGHT وMID وFIND وSEARCH بيقسّموا النص ويستخرجوا منه.",
    "en": "LEFT, RIGHT, MID, FIND and SEARCH split and extract text.",
    "plain": "لو محتاج تفصل اسم العميل عن الكود، FIND بتلاقي مكان الفاصل وMID بتاخد اللي بعده.",
   },
   {
    "ar": "SUBSTITUTE بيبدل نص بنص، وREPLACE بيبدل بالموقع.",
    "en": "SUBSTITUTE swaps one text for another, and REPLACE swaps by position.",
    "plain": "SUBSTITUTE بتبدل كل مرة يظهر فيها النص، وREPLACE بتبدل مكان محدد بالحرف.",
   },
   {
    "ar": "UPPER وLOWER وPROPER بيغيروا حالة الحروف.",
    "en": "UPPER, LOWER and PROPER change letter case.",
    "plain": "لو البيانات جاية بحروف مختلفة، PROPER بتخلي أول حرف كبير عشان الشكل يبقى واحد.",
   },
   {
    "ar": "VALUE بيحوّل النص اللي شكله رقم إلى رقم حقيقي.",
    "en": "VALUE turns text that looks like a number into a real number.",
    "plain": "VALUE بتنفع لما الأرقام جاية كنص من تصدير نظام تاني، وبعدها تحسب عليها.",
   },
   {
    "ar": "TEXT بيحوّل الرقم لنص بتنسيق تختاره.",
    "en": "TEXT turns a number into text in the format you choose.",
    "plain": "TEXT بتستخدمها جوه معادلة عشان تجمع رقم مع كلام، زي 5 قطع في سطر واحد.",
   },
   {
    "ar": "DATE وYEAR وMONTH وDAY بيبنوا ويتعاملوا مع التواريخ.",
    "en": "DATE, YEAR, MONTH and DAY build and read dates.",
    "plain": "DATE وYEAR وMONTH وDAY بيبنوا التواريخ ويتعاملوا معاها.",
   },
   {
    "ar": "TODAY وNOW بيتحدثوا لوحدهم، و Ctrl+; بيثبت التاريخ.",
    "en": "TODAY and NOW update by themselves; Ctrl+; fixes the date.",
    "plain": "TODAY بتتغير كل يوم، فلو عايز تاريخ ثابت في فاتورة استخدم Ctrl+;.",
   },
   {
    "ar": "EOMONTH بيجيب آخر يوم في الشهر، ومفيد في حساب المدد.",
    "en": "EOMONTH gives the last day of a month, which is useful for periods.",
    "plain": "EOMONTH بترجّع آخر يوم في الشهر، فتقدر تحسب مدة عقد بين تاريخين بسهولة.",
   },
   {
    "ar": "NETWORKDAYS بيعد أيام العمل بين تاريخين حسب إعداد نهاية الأسبوع.",
    "en": "NETWORKDAYS counts working days between two dates using the weekend your settings define.",
    "plain": "NETWORKDAYS بتحسب أيام العمل وتستثني الجمعة والسبت حسب إعداد الجهاز.",
   },
   {
    "ar": "WORKDAY بيحسب تاريخ بعد عدد أيام عمل.",
    "en": "WORKDAY works out a date a number of working days ahead.",
    "plain": "WORKDAY بتحسب ميعاد التسليم بعد 10 أيام عمل، وتستثني نهاية الأسبوع.",
   },
   {
    "ar": "DATEDIF بيحسب الفرق بين تاريخين بالسنين أو الشهور أو الأيام.",
    "en": "DATEDIF gives the difference between two dates in years, months or days.",
    "plain": "DATEDIF بتستخدمها لمعرفة العمر بالسنين، أو مدة الخدمة بالشهور.",
   },
   {
    "ar": "ISBLANK وISNUMBER وISTEXT بيختبروا نوع الخلية قبل ما تعمل عليها حساب.",
    "en": "ISBLANK, ISNUMBER and ISTEXT test a cell's type before you calculate on it.",
    "plain": "ISNUMBER بتفرق بين رقم حقيقي ونص شكله رقم قبل ما تحسب عليه.",
   },
   {
    "ar": "ISERROR وISNA بيختبروا الخطأ، وIFERROR بيمسكه ويعرض بديل.",
    "en": "ISERROR and ISNA test for an error, and IFERROR catches it and shows a fallback.",
    "plain": "IFERROR بتخلي الخلية تبان نضيفة بدل ما تعرض خطأ قدام العميل.",
   },
   {
    "ar": "NA() بيحط #N/A بنفسك، وده بيفيد في الرسوم اللي بتتجاهل الأخطاء.",
    "en": "NA() inserts #N/A deliberately, which charts can be told to ignore.",
    "plain": "NA() بتستخدمها في الرسوم عشان النقطة دي تتجاهلها بدل ما ترسم صفر غلط.",
   },
   {
    "ar": "ROW وCOLUMN بيرجّعوا رقم الصف والعمود، ومفيدين في الترقيم التلقائي.",
    "en": "ROW and COLUMN return the row and column number, useful for automatic numbering.",
    "plain": "ROW بتستخدمها في الترقيم التلقائي، لأنها بتجيب رقم الصف اللي انت فيه.",
   },
   {
    "ar": "ROWS وCOLUMNS بيعدوا عدد الصفوف والأعمدة في نطاق.",
    "en": "ROWS and COLUMNS count the rows and columns in a range.",
    "plain": "ROWS بتقولك عدد الصفوف في النطاق، وده مفيد في المعادلات اللي بتتحرك.",
   },
   {
    "ar": "OFFSET بيبني نطاق متحرك من نقطة بداية.",
    "en": "OFFSET builds a moving range from a starting point.",
    "plain": "OFFSET بتعمل نطاق بيتحرك مع البيانات الجديدة، بس بتتقل لو الملف كبير.",
   },
   {
    "ar": "INDIRECT بيبني مرجع من نص، زي INDIRECT(\"A\"&B1).",
    "en": "INDIRECT builds a reference from text, as in INDIRECT(\"A\"&B1).",
    "plain": "INDIRECT بتستخدمها لما اسم الشيت نفسه متغير في خلية.",
   },
   {
    "ar": "SUMPRODUCT بيضرب صف في صف ويجمع، وبيشتغل كشرط من غير صفيف.",
    "en": "SUMPRODUCT multiplies row by row and adds, and works as a condition without arrays.",
    "plain": "SUMPRODUCT بتحسب مجموع مضروب عمودين، زي الكمية في السعر، في خطوة واحدة.",
   },
   {
    "ar": "AGGREGATE بيحسب ويتجاهل الأخطاء أو الصفوف المخفية حسب الاختيار.",
    "en": "AGGREGATE calculates while ignoring errors or hidden rows, by the option you pick.",
    "plain": "AGGREGATE بتستخدمها لو عايز مجموع من غير ما الأخطاء توقف المعادلة.",
   },
   {
    "ar": "SEQUENCE بيولّد سلسلة أرقام في نطاق، زي SEQUENCE(10).",
    "en": "SEQUENCE generates a run of numbers in a range, as in SEQUENCE(10).",
    "plain": "SEQUENCE بتولّد أرقام من 1 لعدد تختاره، فمش محتاج تسحب بإيدك.",
   },
   {
    "ar": "UNIQUE بيشيل التكرار ويرجّع القيم الفريدة.",
    "en": "UNIQUE drops duplicates and returns the distinct values.",
    "plain": "UNIQUE بيشيل التكرار ويرجّع القيم الفريدة بس.",
   },
   {
    "ar": "SORT وSORTBY بيرتبوا نطاق أو نتيجة معادلة.",
    "en": "SORT and SORTBY order a range or a formula's result.",
    "plain": "SORT بترتب نتيجة معادلة، وSORTBY بترتب بعمود تاني غير اللي بتعرضه.",
   },
   {
    "ar": "FILTER بيرجّع الصفوف اللي تحقق شرط، زي FILTER(A2:B9,B2:B9>100).",
    "en": "FILTER returns the rows that meet a condition, as in FILTER(A2:B9,B2:B9>100).",
    "plain": "FILTER بتطلع لك الصفوف اللي تحقق شرط، والباقي يختفي من النتيجة.",
   },
   {
    "ar": "LET بيدي اسم لقيمة جوه المعادلة عشان متكررهاش.",
    "en": "LET names a value inside a formula so you do not repeat it.",
    "plain": "LET بتحط اسم لقيمة طويلة وتستخدمه كذا مرة، فالمعادلة تبقى أقصر.",
   },
   {
    "ar": "LAMBDA بيخليك تعمل دالة خاصة بيك من غير ماكرو.",
    "en": "LAMBDA lets you make your own function without a macro.",
    "plain": "LAMBDA بتعمل دالة باسم من عندك، فتستخدمها زي أي دالة جاهزة.",
   },
   {
    "ar": "(تقييم المعادلة) بيوريك كل خطوة في المعادلة الطويلة.",
    "en": "Evaluate Formula shows every step of a long formula.",
    "plain": "تقييم المعادلة بيوريك كل خطوة في المعادلة الطويلة.",
   },
   {
    "ar": "F4 جوه المعادلة بيلف بين أنواع المرجع، وده أسرع من كتابة $ بإيدك.",
    "en": "F4 inside a formula cycles the reference type, faster than typing $ by hand.",
    "plain": "F4 بتلف بين المرجع النسبي والمطلق، فمش محتاج تكتب $ بإيدك.",
   },
   {
    "ar": "المعادلة بتقدر تشاور على خلية في شيت تاني بـ ='اسم الشيت'!A1.",
    "en": "A formula can reach another sheet with ='Sheet name'!A1.",
    "plain": "علامة التعجب هي اللي بتفصل اسم الشيت عن الخلية، والاسم اللي فيه مسافة بيتحط بين علامتي تنصيص.",
   },
   {
    "ar": "(تسمية النطاق) بتحول A1:A100 لاسم زي Sales وتخلي المعادلة مفهومة.",
    "en": "Naming a range turns A1:A100 into something like Sales and makes formulas readable.",
    "plain": "تسمية النطاق بتحول A1:A100 لاسم زي Sales وتخلي المعادلة مفهومة.",
   },
   {
    "ar": "(مدير الأسماء) بيوريك كل الأسماء، ولو اسم اتكرر Excel بيعترض.",
    "en": "Name Manager lists every name, and Excel refuses a duplicate.",
    "plain": "مدير الأسماء بيوريك كل الأسماء، ولو اسم اتكرر Excel بيعترض.",
   },
   {
    "ar": "(تدقيق المعادلات) بيرسم أسهم من الخلية للخلايا اللي بتغذيها.",
    "en": "Trace Precedents draws arrows from a cell to the cells that feed it.",
    "plain": "تدقيق المعادلات بيرسم أسهم من الخلية للخلايا اللي بتغذيها.",
   },
   {
    "ar": "(إظهار المعادلات) بـ Ctrl+` مفيد للمراجعة قبل التسليم.",
    "en": "Show Formulas with Ctrl+` is useful for a review before handover.",
    "plain": "إظهار المعادلات بـ Ctrl+` مفيد للمراجعة قبل التسليم.",
   },
   {
    "ar": "(نافذة مراقبة) بتتابع قيمة خلية وانت شغال في مكان تاني.",
    "en": "The Watch Window follows a cell's value while you work elsewhere.",
    "plain": "نافذة مراقبة بتتابع قيمة خلية وانت شغال في مكان تاني.",
   },
   {
    "ar": "(تجميد الأجزاء) بيثبت الصفوف والأعمدة اللي فوق وشمال المؤشر.",
    "en": "Freeze Panes keeps the rows above and columns left of the cursor in view.",
    "plain": "تجميد الأجزاء بيثبت الصفوف والأعمدة اللي فوق وشمال المؤشر.",
   },
   {
    "ar": "(تنسيق شرطي) ثم (أشرطة البيانات) بيوري الأرقام كأشرطة جوه الخلية.",
    "en": "Conditional Formatting then Data Bars draws the number as a bar inside the cell.",
    "plain": "أشرطة البيانات في التنسيق الشرطي بتوري الأرقام كأشرطة جوه الخلية.",
   },
   {
    "ar": "(قواعد تمييز الخلايا) بتميز الأرقام الكبيرة أو الصغيرة بلون.",
    "en": "Highlight Cell Rules colour the large or small numbers.",
    "plain": "قواعد تمييز الخلايا بتميز الأرقام الكبيرة أو الصغيرة بلون.",
   },
   {
    "ar": "(مقياس الألوان) بيتدرج من لون للون حسب القيمة.",
    "en": "Color Scales grade from one colour to another by value.",
    "plain": "مقياس الألوان بيتدرج من لون للون حسب القيمة.",
   },
   {
    "ar": "(مسح القواعد) بيمسح التنسيق الشرطي من النطاق المحدد بس.",
    "en": "Clear Rules removes conditional formatting from the selection only.",
    "plain": "مسح القواعد بيمسح التنسيق الشرطي من النطاق المحدد بس.",
   },
   {
    "ar": "(الجدول المحوري) ثم (حقل القيم) بيسمح بالجمع أو المتوسط أو العد.",
    "en": "In a pivot table, Value Field Settings switch between sum, average and count.",
    "plain": "حقل القيم في الجدول المحوري بيسمح بالجمع أو المتوسط أو العد.",
   },
   {
    "ar": "(تجميع التواريخ) في المحوري بيجمع بالشهر أو الربع بدل اليوم.",
    "en": "Grouping dates in a pivot table groups by month or quarter instead of day.",
    "plain": "تجميع التواريخ في المحوري بيجمع بالشهر أو الربع بدل اليوم.",
   },
   {
    "ar": "(شريحة) في المحوري بتخلي الفلتر أزرار جاهزة.",
    "en": "A slicer in a pivot table turns filtering into buttons.",
    "plain": "الشريحة في المحوري بتخلي الفلتر أزرار جاهزة.",
   },
   {
    "ar": "(تحديث) بـ Alt+F5 بعد أي تغيير في البيانات، وإلا الأرقام قديمة.",
    "en": "Refresh with Alt+F5 after the data changes, or the numbers are stale.",
    "plain": "بعد أي تغيير في البيانات دوس تحديث أو Alt+F5، وإلا الأرقام قديمة.",
   },
   {
    "ar": "(رسم بياني) ثم (تغيير نوع الرسم) بيختار الأفضل: خط للزمن وأعمدة للمقارنة.",
    "en": "Change Chart Type picks what fits: a line for time, columns for comparison.",
    "plain": "تغيير نوع الرسم بيختار الأفضل: خط للزمن وأعمدة للمقارنة.",
   },
   {
    "ar": "(محور ثانوي) بيفيد لما القيم مختلفة في الحجم جداً.",
    "en": "A secondary axis helps when the values differ hugely in size.",
    "plain": "المحور الثانوي بيفيد لما القيم مختلفة في الحجم جداً.",
   },
   {
    "ar": "(خط الاتجاه) بيوري الاتجاه العام، و(معادلة) بتطلع المعادلة على الرسم.",
    "en": "A trendline shows the direction, and Display Equation puts the formula on the chart.",
    "plain": "خط الاتجاه بيوري الاتجاه العام، ومعادلة بتطلع المعادلة على الرسم.",
   },
   {
    "ar": "(رسم مصغر) في خلية واحدة بيوري اتجاه الأرقام في سطر.",
    "en": "A sparkline in a single cell shows the trend across a row.",
    "plain": "الرسم المصغر في خلية واحدة بيوري اتجاه الأرقام في سطر.",
   },
   {
    "ar": "(طباعة) ثم (تكرار العناوين) بيخلي العنوان يطلع في كل صفحة.",
    "en": "Print Titles repeats the header row on every printed page.",
    "plain": "تكرار العناوين في الطباعة بيخلي العنوان يطلع في كل صفحة.",
   },
   {
    "ar": "(تحجيم) ثم (ملاءمة كل الأعمدة في صفحة) بيمنع تقسيم الجدول.",
    "en": "Fit All Columns on One Page stops a table being split across pages.",
    "plain": "ملاءمة كل الأعمدة في صفحة بتمنع تقسيم الجدول على صفحتين.",
   },
   {
    "ar": "(تصدير) ثم (PDF) بيثبت الشكل زي ما هو.",
    "en": "Export to PDF fixes the layout as it stands.",
    "plain": "تصدير ثم PDF بيثبت الشكل زي ما هو على أي جهاز.",
   },
   {
    "ar": "(حماية الورقة) بتمنع التعديل مع السماح بالفرز والفلتر لو اخترت.",
    "en": "Protect Sheet blocks edits and can still allow sorting and filtering if you tick them.",
    "plain": "حماية الورقة بتمنع التعديل مع السماح بالفرز والفلتر لو اخترت.",
   },
   {
    "ar": "(قفل الخلايا) ثم (حماية الورقة) هو اللي بيمنع التعديل فعلاً.",
    "en": "Locked cells plus Protect Sheet is what stops edits; the lock alone does nothing.",
    "plain": "قفل الخلايا لوحده مش بيمنع حاجة، لازم حماية الورقة معاه.",
   },
   {
    "ar": "(إخفاء المعادلات) في (حماية) بيمنع حد يشوف المعادلة.",
    "en": "Hide Formulas under Protection stops anyone reading the formula.",
    "plain": "إخفاء المعادلات في حماية بيمنع حد يشوف المعادلة نفسها.",
   },
   {
    "ar": "(التحقق من البيانات) ثم (قائمة) بيمنع كتابة اسم غلط في عمود.",
    "en": "Data Validation then List stops a wrong name being typed into a column.",
    "plain": "التحقق من البيانات ثم قائمة بيمنع كتابة اسم غلط في عمود.",
   },
   {
    "ar": "(تجميع) ثم (إجمالي فرعي) بيعمل مجموع لكل مجموعة ويسيب التفاصيل.",
    "en": "Subtotal totals each group and leaves the detail rows.",
    "plain": "إجمالي فرعي بيعمل مجموع لكل مجموعة ويسيب التفاصيل تحته.",
   },
   {
    "ar": "(إزالة التكرارات) بتسيب أول ظهور وتحذف الباقي، فخد نسخة الأول.",
    "en": "Remove Duplicates keeps the first appearance and deletes the rest, so keep a copy first.",
    "plain": "إزالة التكرارات بتسيب أول ظهور وتحذف الباقي، فخد نسخة الأول.",
   },
   {
    "ar": "(نص إلى أعمدة) بيفصل الاسم الكامل لاسمين لو فيه مسافة.",
    "en": "Text to Columns splits a full name into two at the space.",
    "plain": "نص إلى أعمدة بيفصل الاسم الكامل لاسمين لو فيه مسافة بينهم.",
   },
   {
    "ar": "(الخلايا الفارغة) في المحوري بتظهر كـ (فارغ)، و(الخيارات) بتسميها.",
    "en": "Blank cells show as (blank) in a pivot table, and Options lets you name them.",
    "plain": "الخلايا الفارغة في المحوري بتظهر كـ فارغ، والخيارات بتسميها.",
   },
   {
    "ar": "(الفلاتر) بتتخزن مع الجدول، فلو مشارك الملف حد تاني بيشوفها.",
    "en": "Filters are saved with the file, so anyone opening it sees them.",
    "plain": "الفلاتر بتتخزن مع الجدول، فلو شاركت الملف حد تاني بيشوفها.",
   },
   {
    "ar": "(الماكرو) بيتخزن في ملف xlsm، والملف xlsx بيمسحه.",
    "en": "A macro lives in an xlsm file; saving as xlsx removes it.",
    "plain": "الماكرو بيتخزن في ملف xlsm، والملف xlsx بيمسحه.",
   },
   {
    "ar": "(تسجيل ماكرو) من (عرض) ثم (وحدات الماكرو) بيسجل خطواتك مرة واحدة.",
    "en": "Record Macro on the View tab records your steps once.",
    "plain": "تسجيل ماكرو من عرض ثم وحدات الماكرو بيسجل خطواتك مرة واحدة.",
   },
   {
    "ar": "(Power Query) في (بيانات) بيسحب من ملف أو موقع ويحدّث بضغطة.",
    "en": "Power Query on the Data tab pulls from a file or a site and refreshes in one click.",
    "plain": "Power Query في بيانات بيسحب من ملف أو موقع ويحدّث بضغطة.",
   },
   {
    "ar": "(استيراد CSV) عن طريق (بيانات) ثم (من نص/CSV) بيخليك تحدد الفاصل.",
    "en": "Import a CSV through Data then From Text/CSV, which lets you set the separator.",
    "plain": "استيراد CSV عن طريق بيانات ثم من نص/CSV بيخليك تحدد الفاصل.",
   },
   {
    "ar": "(الفاصلة) في CSV ممكن تكون فاصلة منقوطة حسب إعداد الجهاز.",
    "en": "A CSV separator may be a semicolon depending on the machine's settings.",
    "plain": "الفاصلة في CSV ممكن تكون فاصلة منقوطة حسب إعداد الجهاز.",
   },
   {
    "ar": "(الأرقام العربية) ممكن تتقرا كنص لو الجهاز بإعداد مختلف، و VALUE بيحلها.",
    "en": "Arabic-Indic digits can arrive as text on a differently configured machine; VALUE fixes it.",
    "plain": "الأرقام العربية ممكن تتقرا كنص لو الجهاز بإعداد مختلف، و VALUE بيحلها.",
   },
   {
    "ar": "(حماية الملف) بكلمة سر من (ملف) ثم (معلومات) بتمنع الفتح.",
    "en": "Password protection from File then Info stops the file opening.",
    "plain": "حماية الملف بكلمة سر من ملف ثم معلومات بتمنع الفتح.",
   },
   {
    "ar": "(المشاركة) في OneDrive بتخلي كذا واحد يشتغل في نفس الوقت.",
    "en": "Co-authoring in OneDrive lets several people work at once.",
    "plain": "المشاركة في OneDrive بتخلي كذا واحد يشتغلوا في نفس الوقت.",
   },
   {
    "ar": "(نسخة احتياطية) قبل أي ترتيب كبير: نسخة الملف أسرع من التراجع.",
    "en": "Before a big sort, copy the file: a copy is faster than undo.",
    "plain": "قبل أي ترتيب كبير خد نسخة من الملف، لأن الرجوع لنسخة أسرع من التراجع خطوة خطوة.",
   },
   {
    "ar": "(تراجع) مش بينفع بعد إغلاق الملف، فالحفظ المتكرر هو الحماية الحقيقية.",
    "en": "Undo does not survive closing the file, so saving often is the real protection.",
    "plain": "بعد ما تقفل الملف مفيش تراجع، فالحفظ المتكرر هو الحماية الحقيقية لشغلك.",
   }
  ],
  "work": [
   {
    "ar": "(الجدول) بيتحول لجدول محوري بضغطة من (إدراج) ثم (الجدول المحوري).",
    "en": "A range becomes a pivot table from Insert then PivotTable.",
    "plain": "الجدول العادي بيتحول لجدول محوري من إدراج ثم جدول محوري، وتختار منين تجيب البيانات.",
   },
   {
    "ar": "(الجدول المحوري) بيحتاج عناوين أعمدة واضحة عشان الحقول تظهر بأسمائها.",
    "en": "A pivot table needs clear column headers so the fields show with their names.",
    "plain": "خلي لكل عمود عنوان واضح، وإلا الحقول في المحوري تطلع بأسماء زي حقل1 وحقل2.",
   },
   {
    "ar": "(مناطق) في المحوري بتخلي التخطيط يتغير بالسحب بين المناطق.",
    "en": "Areas in a pivot table let the layout change by dragging between them.",
    "plain": "مناطق المحوري أربع خانات، وبسحب الحقل بينهم بيتغير شكل التقرير على طول.",
   },
   {
    "ar": "(تخطيط التقرير) في المحوري بيخلي الحقول تبان فوق بعض زي التقرير.",
    "en": "Report Layout stacks the fields like a report.",
    "plain": "تخطيط التقرير بيحط الحقول فوق بعض في عمود واحد، وده أنسب للتقارير المطبوعة.",
   },
   {
    "ar": "(إظهار العناصر بدون بيانات) بيفيد في مراجعة الفئات الفاضية.",
    "en": "Show Items With No Data helps when reviewing empty categories.",
    "plain": "لو عندك فئة مش ظاهرة في البيانات، إظهار العناصر بدون بيانات بيوريها بصفر عشان متنساهاش.",
   },
   {
    "ar": "(تجميع) في المحوري بيجمع الأرقام لفئات، زي الشهور لفصول.",
    "en": "Grouping in a pivot table rolls numbers up into categories, such as months into quarters.",
    "plain": "التجميع في المحوري بيحوّل الشهور لفصول بضغطة، فالتقرير يبقى أقصر.",
   },
   {
    "ar": "(حقل محسوب) في المحوري بيعمل حساب من الحقول الموجودة.",
    "en": "A calculated field makes a new measure from existing fields.",
    "plain": "حقل محسوب بيضيف حساب من عندك، زي السعر ناقص الخصم، من غير ما تعدل المصدر.",
   },
   {
    "ar": "(عنصر محسوب) بيحسب على مستوى العناصر جوه حقل واحد.",
    "en": "A calculated item works within the items of one field.",
    "plain": "العنصر المحسوب بيحسب جوه نفس الحقل، زي إجمالي فرعي لسنة معينة.",
   },
   {
    "ar": "(تحديث عند الفتح) في خيارات المحوري بيمنع الأرقام القديمة.",
    "en": "Refresh on open in pivot options stops stale numbers.",
    "plain": "لما تفعّل التحديث عند الفتح، المحوري ياخد الأرقام الجديدة بدل ما يفضل قديم.",
   },
   {
    "ar": "(الجدول المحوري) مش بياخد تنسيق الخلايا الأصلي، وبيتنسق من (تصميم).",
    "en": "A pivot table does not inherit the source formatting; style it from Design.",
    "plain": "المحوري بيطلع بتنسيق بسيط، فتنسقه من تصميم بعد ما التخطيط يبقى صح.",
   },
   {
    "ar": "(مخطط محوري) بيتحدث مع المحوري لما تحدّثه.",
    "en": "A pivot chart updates when the pivot table refreshes.",
    "plain": "المخطط المحوري بيرسم اللي في المحوري، فلو المحوري اتحدث المخطط يمشي وراه.",
   },
   {
    "ar": "(نسخ المحوري كقيم) بيمنع حد من تحديثه بالغلط.",
    "en": "Copying a pivot table as values stops anyone refreshing it by accident.",
    "plain": "لو هتبعت المحوري لحد، انسخه كقيم عشان محدش يحدّثه ويغيّر الأرقام.",
   },
   {
    "ar": "(تصفية المحوري) بأكتر من حقل بتضيّق النتيجة.",
    "en": "Filtering a pivot table on several fields narrows the result.",
    "plain": "كل حقل تصفية بتضيّق النتيجة أكتر، فابدأ بالحقل اللي بيفرق فعلاً.",
   },
   {
    "ar": "(الشرائح) و(الجدول الزمني) بيتحطوا من (تحليل المحوري).",
    "en": "Slicers and Timelines are added from PivotTable Analyze.",
    "plain": "الشرائح والجدول الزمني بيتحطوا من تحليل المحوري، وبيبقوا أزرار فلتر جاهزة.",
   },
   {
    "ar": "(الفرز) في المحوري من سهم الحقل، وممكن بالمجموع مش بالاسم.",
    "en": "Sorting in a pivot table is from the field arrow, by total as well as by name.",
    "plain": "الفرز في المحوري من سهم الحقل، وتقدر ترتب بالمجموع عشان تشوف الأكبر الأول.",
   },
   {
    "ar": "(الفلاتر) في المحوري بتتشال من (تحليل) ثم (مسح الفلاتر).",
    "en": "Clear Filters in PivotTable Analyze removes every filter.",
    "plain": "لو الفلاتر كترت والنتيجة ضاعت، امسح الفلاتر من تحليل وارجع للأصل.",
   },
   {
    "ar": "(الجدول المحوري) بيشتغل أسرع لو المصدر جدول مش نطاق عادي.",
    "en": "A pivot table works better on a table than on a plain range.",
    "plain": "المحوري على جدول بيفضل عارف حدود البيانات، فمش محتاج تظبط النطاق كل مرة.",
   },
   {
    "ar": "(إضافة عمود) في المصدر بيحتاج تحديث المصدر في المحوري.",
    "en": "A new column in the source needs the pivot's data source refreshed.",
    "plain": "لو ضفت عمود في المصدر، لازم تحدّث المصدر في المحوري عشان يظهر.",
   },
   {
    "ar": "(الخلايا الفارغة) في المحوري بتتعامل معاها بـ (خيارات) ثم (تخطيط وشكل).",
    "en": "Blank cells in a pivot table are handled in Options then Layout and Format.",
    "plain": "الخلايا الفاضية في المحوري بتظهر كلمة فارغ، وتقدر تغيّرها من خيارات ثم تخطيط وشكل.",
   },
   {
    "ar": "(التنسيق الشرطي) بيشتغل على المحوري زي أي نطاق.",
    "en": "Conditional formatting works on a pivot table like any range.",
    "plain": "التنسيق الشرطي شغال على المحوري زي أي نطاق، فتلوين الأرقام الكبيرة بيمشي عليه.",
   },
   {
    "ar": "(الرسم البياني) بيتظبط من (تصميم الرسم) و(تنسيق الرسم).",
    "en": "A chart is styled from Chart Design and Format Chart.",
    "plain": "تصميم الرسم بيتحكم في النوع والألوان، وتنسيق الرسم في الحدود والخلفية.",
   },
   {
    "ar": "(إضافة عنوان) للرسم من (إضافة عنصر رسم) ثم (عنوان).",
    "en": "Add a chart title from Chart Elements then Title.",
    "plain": "عنوان الرسم بيتضاف من إضافة عنصر رسم، وبيوضح للناس الرسم ده بيعرض إيه.",
   },
   {
    "ar": "(تسميات البيانات) بتبان فوق الأعمدة، وممكن تتظبط بالخط والحجم.",
    "en": "Data labels sit above the columns and can be set in font and size.",
    "plain": "تسميات البيانات بتحط الرقم فوق العمود، ولو الأعمدة كتير صغّر خطها أو شيلها.",
   },
   {
    "ar": "(محور) بيتظبط من (تنسيق المحور) وبيتغير الحد الأدنى والأقصى.",
    "en": "An axis is set in Format Axis, where the minimum and maximum change.",
    "plain": "تنسيق المحور بيحدد البداية والنهاية، فلو الأرقام قريبة من بعض ابدأ من رقم أعلى.",
   },
   {
    "ar": "(شبكة) الرسم بتتشال من (إضافة عنصر رسم) ثم (خطوط الشبكة).",
    "en": "Gridlines are removed from Chart Elements.",
    "plain": "خطوط الشبكة بتشوش الرسم، فشيلها لو الأرقام مكتوبة على الأعمدة.",
   },
   {
    "ar": "(نوع الرسم) الدائري للمقارنة بنسبة، والأعمدة للمقارنة بالقيمة.",
    "en": "A pie suits shares, columns suit comparison by value.",
    "plain": "لو عايز تقارن نسبة من الكل استخدم الدائري، ولو بتقارن قيم استخدم الأعمدة.",
   },
   {
    "ar": "(رسم دائري) بأكتر من ست شرائح بيبقى مش مقروء، استخدم أعمدة.",
    "en": "A pie with more than six slices stops being readable; use columns.",
    "plain": "الرسم الدائري بأكتر من ست شرائح بيبقى متلخبط، والتفاصيل تبان في الأعمدة.",
   },
   {
    "ar": "(الرسم) بيتحفظ كصورة من (حفظ كصورة) بعد ما تحدد الرسم.",
    "en": "A chart is saved as a picture with Save as Picture.",
    "plain": "لو محتاج الرسم في عرض أو مستند، احفظه صورة بعد ما تحدد الرسم.",
   },
   {
    "ar": "(رسم مصغر) في خلية واحدة من (إدراج) ثم (رسم مصغر).",
    "en": "A sparkline goes in one cell from Insert then Sparklines.",
    "plain": "الرسم المصغر بيتحط في خلية واحدة، وبيوري اتجاه الأرقام في سطر واحد.",
   },
   {
    "ar": "(خريطة) من (إدراج) ثم (خرائط) لو البيانات فيها دول أو مدن.",
    "en": "A map comes from Insert then Maps when the data holds countries or cities.",
    "plain": "لو بياناتك فيها دول أو مدن، خرائط بترسمها على خريطة بدل أعمدة.",
   },
   {
    "ar": "(الأشكال) في Excel بتتظبط من (تنسيق الشكل) زي أي برنامج.",
    "en": "Shapes in Excel are styled from Shape Format like anywhere else.",
    "plain": "الأشكال في Excel بتتنسق من تنسيق الشكل زي أي برنامج رسم.",
   },
   {
    "ar": "(مربع نص) بيغطي على الأرقام، فخليه بعيد عن الجدول.",
    "en": "A text box covers the numbers, so keep it away from the table.",
    "plain": "مربع النص بيغطي الأرقام اللي تحته، فحطه في جنب الشيت مش فوق الجدول.",
   },
   {
    "ar": "(التجميد) بيتطبق على الشيت الحالي بس، وكل شيت بيتظبط لوحده.",
    "en": "Freezing applies to the current sheet only; each sheet is set separately.",
    "plain": "التجميد بيتطبق على الشيت اللي انت فيه، فكل شيت بيتظبط لوحده.",
   },
   {
    "ar": "(إخفاء الشيت) من (الشيت) ثم (إخفاء)، وإظهاره من (إظهار).",
    "en": "Hide a sheet from the Sheet menu, and unhide it from Unhide.",
    "plain": "إخفاء الشيت بيشيله من الشريط بس، والبيانات لسه في الملف.",
   },
   {
    "ar": "(حماية الشيت) بكلمة سر بتمنع التعديل، و(حماية المصنف) بتمنع إضافة شيتات.",
    "en": "Protect Sheet with a password blocks edits; Protect Workbook blocks adding sheets.",
    "plain": "حماية الشيت بتمنع التعديل، وحماية المصنف بتمنع حد يضيف شيت جديد أو يشيل واحد.",
   },
   {
    "ar": "(حماية المصنف) من (مراجعة) ثم (حماية المصنف).",
    "en": "Protect Workbook is on the Review tab.",
    "plain": "حماية المصنف من مراجعة بتمنع التغيير في تركيبة الملف نفسه.",
   },
   {
    "ar": "(الخلية المقفولة) بتتقفل افتراضياً، وفك القفل من (تنسيق الخلايا) ثم (حماية).",
    "en": "Cells are locked by default; unlock from Format Cells then Protection.",
    "plain": "كل الخلايا مقفولة افتراضياً، وبتفك القفل من تنسيق الخلايا ثم حماية لو عايز تسمح بالتعديل.",
   },
   {
    "ar": "(إخفاء الصيغ) مع حماية الورقة بيمنع حد يشوف المعادلة.",
    "en": "Hiding formulas with sheet protection stops anyone reading them.",
    "plain": "إخفاء الصيغ مع حماية الورقة بيمنع حد يشوف المعادلة، وده مفيد لو الشيت بيتبعت لحد.",
   },
   {
    "ar": "(التحقق من البيانات) بيمنع الأرقام اللي برة النطاق، زي الرواتب السالبة.",
    "en": "Data Validation blocks numbers outside a range, such as negative salaries.",
    "plain": "التحقق من البيانات بيمنع رقم برة النطاق، زي راتب بالسالب.",
   },
   {
    "ar": "(رسالة الإدخال) في التحقق بتشرح المطلوب قبل الكتابة.",
    "en": "An input message in validation explains what is wanted before typing.",
    "plain": "رسالة الإدخال بتظهر وانت بتكتب، فبتقولك المطلوب قبل ما تغلط.",
   },
   {
    "ar": "(تنبيه الخطأ) في التحقق بيحدد لو المنع صارم أو تحذير بس.",
    "en": "The error alert in validation decides whether the block is strict or only a warning.",
    "plain": "تنبيه الخطأ بيحدد إذا المنع صارم ولا تحذير بس، وده بيفرق في الشغل اليومي.",
   },
   {
    "ar": "(التنسيق الشرطي) بـ (معادلة) بيميز صف كامل بشرط في خلية واحدة.",
    "en": "A formula rule can highlight a whole row from a condition in one cell.",
    "plain": "بتنسيق شرطي بمعادلة، تقدر تلون الصف كله لما خلية واحدة تحقق شرط.",
   },
   {
    "ar": "(المراجع النسبية) في التنسيق الشرطي بتتظبط لو التنسيق على صفوف كتير.",
    "en": "Relative references in conditional formatting need care when applied to many rows.",
    "plain": "المراجع النسبية في التنسيق الشرطي لازم تتظبط صح، وإلا التلوين يمشي على صف واحد بس.",
   },
   {
    "ar": "(قواعد التنسيق) بتتظبط من (إدارة القواعد) بالترتيب.",
    "en": "Rules are ordered in Manage Rules.",
    "plain": "قواعد التنسيق بتتظبط من إدارة القواعد، والترتيب هو اللي بيحدد مين بيكسب.",
   },
   {
    "ar": "(أيقونات التنسيق) بتوري الحالة بأيقونة بدل لون.",
    "en": "Icon sets show status with an icon instead of a colour.",
    "plain": "أيقونات التنسيق بتوري الحالة بسهم أو علامة بدل لون، وده أوضح لغير المتخصصين.",
   },
   {
    "ar": "(طباعة منطقة) بتتظبط من (تخطيط الصفحة) ثم (منطقة الطباعة).",
    "en": "Print Area is set on Page Layout.",
    "plain": "منطقة الطباعة بتحدد الجزء اللي هيطلع، والباقي بيتجاهل في الطباعة.",
   },
   {
    "ar": "(فواصل الصفحات) بتتظبط من (تخطيط الصفحة) ثم (فواصل).",
    "en": "Page breaks are set on Page Layout then Breaks.",
    "plain": "فواصل الصفحات بتتظبط بإيدك من تخطيط الصفحة لو عايز الصفحات تتقسم في مكان معين.",
   },
   {
    "ar": "(العناوين) في الطباعة بتتكرر من (تخطيط الصفحة) ثم (طباعة العناوين).",
    "en": "Print Titles repeats the headers, from Page Layout.",
    "plain": "طباعة العناوين بتخلي الصف الأول يطلع في كل صفحة، فالجداول الطويلة تبقى مفهومة.",
   },
   {
    "ar": "(الترويسة) في الطباعة من (تخطيط الصفحة) ثم (طباعة العناوين) ثم (ترويسة/تذييل).",
    "en": "The printed header comes from Page Layout then Print Titles.",
    "plain": "الترويسة في الطباعة بتتظبط من طباعة العناوين ثم ترويسة/تذييل، وبتظهر فوق كل صفحة.",
   },
   {
    "ar": "(المقياس) بيصغّر الطباعة عشان الجدول يدخل في صفحة.",
    "en": "Scale shrinks the print so the table fits a page.",
    "plain": "المقياس بيصغّر المحتوى عشان يدخل في صفحة واحدة، بس متصغّرش لدرجة القراءة تبقى صعبة.",
   },
   {
    "ar": "(توسيط أفقي) في إعداد الصفحة بيمنع الجدول من إنه يبقى في جنب.",
    "en": "Centre horizontally in Page Setup stops the table sitting to one side.",
    "plain": "توسيط أفقي بيمنع الجدول من إنه يلزق في جنب الورقة.",
   },
   {
    "ar": "(الحماية) من الطباعة بتتفعل من (إعداد الصفحة) ثم (ورقة).",
    "en": "Print options are on Page Setup then Sheet.",
    "plain": "الحماية من الطباعة بتتفعل من إعداد الصفحة، وده بيمنع تغيير الإعدادات قبل الطباعة.",
   },
   {
    "ar": "(الارتباط) بين الملفات بيتكسر لو الملف التاني اتنقل، وده سبب شائع للأرقام الغلط.",
    "en": "Links between files break when the other file moves, a common cause of wrong numbers.",
    "plain": "لو الملف التاني اتنقل من مكانه، الارتباط بيتكسر والأرقام تطلع غلط، فثبت الملفات في مكان.",
   },
   {
    "ar": "(تحديث الارتباطات) بيتسأل عند الفتح، ولو قلت لا الأرقام تفضل قديمة.",
    "en": "Excel asks about updating links on open; saying no leaves the numbers stale.",
    "plain": "عند الفتح بيسألك تحدّث الارتباطات، ولو قلت لا الأرقام تفضل زي آخر مرة.",
   },
   {
    "ar": "(المصنف المشترك) بيسمح بكذا واحد، بس بيقلل الميزات.",
    "en": "A shared workbook allows several editors but removes features.",
    "plain": "المصنف المشترك بيسمح بكذا واحد يعدل، بس بيشيل ميزات زي بعض أنواع التنسيق.",
   },
   {
    "ar": "(التعاون) في OneDrive أفضل من المشاركة القديمة.",
    "en": "Co-authoring in OneDrive is better than the old shared workbook.",
    "plain": "التعاون على OneDrive أحسن من المشاركة القديمة، لأن التعديل بيحصل في نفس الملف.",
   },
   {
    "ar": "(مراجعة التغييرات) في OneDrive بتبان بالاسم والوقت.",
    "en": "Changes in OneDrive show with the name and the time.",
    "plain": "مراجعة التغييرات في OneDrive بتوريك مين عدل إيه وامتى.",
   },
   {
    "ar": "(التعليقات) في Excel بتتحول لملاحظات، و(المحادثات) بتبقى في الخيط.",
    "en": "Comments became notes in Excel, and threads hold the discussion.",
    "plain": "التعليقات في Excel بقت ملاحظات، والمحادثات بتفضل في خيط جنب الخلية.",
   },
   {
    "ar": "(التعليق) على خلية معينة بيفيد في المراجعة قبل التسليم.",
    "en": "A comment on a cell is useful when reviewing before handover.",
    "plain": "تعليق على خلية معينة بيوري المراجع بالظبط المشكلة فين.",
   },
   {
    "ar": "(التحقق من الصيغ) بـ (تقييم المعادلة) بيمشي خطوة خطوة.",
    "en": "Evaluate Formula walks a formula step by step.",
    "plain": "تقييم المعادلة بيمشي خطوة خطوة، فتعرف أي جزء من المعادلة بيرجع رقم غلط.",
   },
   {
    "ar": "(الأخطاء) بتبان بمثلث أخضر، و(خيارات الأخطاء) بتشرحها.",
    "en": "Errors show as a green triangle, and the options explain them.",
    "plain": "المثلث الأخضر مش خطأ بالضرورة، وخيارات الأخطاء بتشرح إيه اللي لاحظه Excel.",
   },
   {
    "ar": "(تجاهل الخطأ) ممكن، بس الأفضل تفهمه الأول.",
    "en": "Ignoring an error is possible, but understanding it comes first.",
    "plain": "تقدر تتجاهل الخطأ، بس الأفضل تفهمه الأول عشان متخبيش مشكلة حقيقية.",
   },
   {
    "ar": "(تحويل الأرقام) من نص لرقم بـ VALUE أو بـ (نص إلى أعمدة).",
    "en": "Text numbers become real numbers with VALUE or Text to Columns.",
    "plain": "لو الأرقام جاية نص من نظام تاني، حوّلها بـ VALUE أو نص إلى أعمدة.",
   },
   {
    "ar": "(الفواصل العشرية) بتتظبط من إعدادات النظام مش من Excel.",
    "en": "Decimal separators come from the system settings, not from Excel.",
    "plain": "الفواصل العشرية بتتظبط من إعدادات النظام، فلو الأرقام بتطلع غريبة بص هناك.",
   },
   {
    "ar": "(التاريخ) بيتحول لرقم لو الخلية نص، والفرق بيبان غلط في الحساب.",
    "en": "A date stored as text behaves like text, and date arithmetic goes wrong.",
    "plain": "لو التاريخ متخزن نص، الفرق بين تاريخين بيطلع غلط، وISNUMBER بتكشفه.",
   },
   {
    "ar": "(المدة) بين تاريخين بتتحسب بطرح بسيط لو الاتنين تاريخ حقيقي.",
    "en": "The gap between two dates is a plain subtraction when both are real dates.",
    "plain": "طرح تاريخين بيديك عدد الأيام لو الاتنين تاريخ حقيقي، وبعدها تقدر تحوّله شهور.",
   },
   {
    "ar": "(ساعات العمل) بيتحسب بـ (NETWORKDAYS) و(ساعات) في عمود تاني.",
    "en": "Working hours use NETWORKDAYS plus an hours column.",
    "plain": "ساعات العمل بتتحسب بأيام العمل في عمود وساعات في عمود تاني، وبعدها تضرب.",
   },
   {
    "ar": "(الراتب) والخصومات بيتحسبوا بمعادلات مش بإدخال يدوي.",
    "en": "Salary and deductions belong in formulas, not typed by hand.",
    "plain": "الراتب والخصومات بيتحسبوا بمعادلات عشان لو رقم اتغير الكل يتحدث.",
   },
   {
    "ar": "(الفواتير) بترقيم تلقائي بـ ROW أو بـ SEQUENCE.",
    "en": "Invoices number themselves with ROW or SEQUENCE.",
    "plain": "ترقيم الفواتير التلقائي بـ ROW أو SEQUENCE بيمنع التكرار والنسيان.",
   },
   {
    "ar": "(كشف الحساب) بيتعمل من جدول محوري على الحركات.",
    "en": "A statement comes from a pivot table over the transactions.",
    "plain": "كشف الحساب بيتعمل من جدول محوري على الحركات، فتشوف المجاميع لكل عميل.",
   },
   {
    "ar": "(المخزون) بيحتاج عمود للوارد وعمود للمنصرف وعمود للرصيد بمعادلة.",
    "en": "Stock needs an in column, an out column, and a balance column with a formula.",
    "plain": "المخزون محتاج ثلاث أعمدة: وارد ومنصرف ورصيد، والرصيد بمعادلة مش بإدخال.",
   },
   {
    "ar": "(الرصيد) بيتحسب بجمع تراكمي: =SUM($D$2:D2).",
    "en": "A running balance is a growing sum: =SUM($D$2:D2).",
    "plain": "الرصيد التراكمي بمعادلة =SUM($D$2:D2) بتخلي الجزء اللي فوق ثابت واللي تحت يتمدد.",
   },
   {
    "ar": "(البحث عن تكرار) بـ COUNTIF أكبر من 1.",
    "en": "Finding duplicates uses COUNTIF greater than 1.",
    "plain": "لو COUNTIF طلعت أكبر من 1، يبقى القيمة مكررة، وده أسرع من الفرز والمراجعة.",
   },
   {
    "ar": "(دمج بيانات من ملفين) بـ VLOOKUP أو XLOOKUP على عمود مشترك.",
    "en": "Merging two files uses VLOOKUP or XLOOKUP on a shared column.",
    "plain": "دمج بيانات ملفين بيتعمل بـ VLOOKUP أو XLOOKUP على عمود موجود في الاتنين.",
   },
   {
    "ar": "(تنظيف المسافات) بـ TRIM قبل أي بحث، وده أهم خطوة في الدمج.",
    "en": "TRIM before any lookup, and it is the most important step in merging.",
    "plain": "قبل أي بحث نضّف المسافات بـ TRIM، لأن مسافة زيادة بتخلي المطابقة تفشل.",
   },
   {
    "ar": "(الأسماء) بتتكتب بصيغة واحدة قبل البحث، وإلا مش هتلاقي حاجة.",
    "en": "Names must be written one way before a lookup, or nothing matches.",
    "plain": "الأسماء لازم تتكتب بصيغة واحدة، لأن أحمد وأحمد مع مسافة مش نفس الحاجة.",
   },
   {
    "ar": "(الأرقام) اللي فيها مسافات أو شرطات بتحتاج تنظيف بـ SUBSTITUTE.",
    "en": "Numbers with spaces or dashes need SUBSTITUTE to clean them.",
    "plain": "الأرقام اللي فيها شرطات أو مسافات بتحتاج SUBSTITUTE قبل أي حساب.",
   },
   {
    "ar": "(التقسيم) لاسمين بـ (نص إلى أعمدة) أو بـ LEFT وFIND.",
    "en": "Splitting a name uses Text to Columns or LEFT with FIND.",
    "plain": "تقسيم الاسم لاسمين بيتعمل بنص إلى أعمدة أو بـ LEFT وFIND لو عايز معادلة.",
   },
   {
    "ar": "(الدمج) للاسم الأول والأخير بـ & مع مسافة.",
    "en": "Joining first and last names uses & with a space.",
    "plain": "دمج الاسم الأول والأخير بـ & مع مسافة بينهم بيعمل الاسم الكامل في خلية واحدة.",
   },
   {
    "ar": "(الحروف الكبيرة) بتوحّد الأسماء بـ UPPER قبل المقارنة.",
    "en": "UPPER normalises names before a comparison.",
    "plain": "قبل المقارنة وحّد الحروف بـ UPPER، لأن Ali وALI مش متساويين في البحث.",
   },
   {
    "ar": "(الفرز) بيفصل الأرقام عن النصوص، والنصوص بتترتب أبجدياً.",
    "en": "Sorting separates numbers from text, and text sorts alphabetically.",
    "plain": "الفرز بيحط الأرقام الأول والنصوص بعده، فلو الأرقام متخزنة نص هتلاقيها في مكان تاني.",
   },
   {
    "ar": "(الفرز المخصص) بترتيب أيام الأسبوع من (فرز) ثم (مخصص).",
    "en": "Custom sort orders the weekdays, from Sort then Custom List.",
    "plain": "الفرز المخصص بيرتب أيام الأسبوع بترتيبها الحقيقي مش أبجدياً.",
   },
   {
    "ar": "(الفرز) بيلغي الدمج لو الخلايا مدمجة، وده سبب شائع للفشل.",
    "en": "Sorting fails on merged cells, a common reason it goes wrong.",
    "plain": "الخلايا المدمجة بتكسر الفرز، ففك الدمج قبل ما ترتب.",
   },
   {
    "ar": "(الفلتر) بيشتغل على عمود واحد أو أكتر بـ (تصفية متقدمة).",
    "en": "Filtering works on one column, or several with Advanced Filter.",
    "plain": "التصفية المتقدمة بتفلتر بأكتر من عمود بشرط واحد، وده أقوى من الفلتر العادي.",
   },
   {
    "ar": "(تصفية متقدمة) بتحتاج نطاق معايير فوق البيانات.",
    "en": "Advanced Filter needs a criteria range above the data.",
    "plain": "التصفية المتقدمة محتاجة نطاق معايير فوق البيانات، فيه العناوين والقيم اللي بتدور عليها.",
   },
   {
    "ar": "(نسخ النتيجة) من التصفية المتقدمة بيتحط في مكان تاني.",
    "en": "Advanced Filter can copy the result somewhere else.",
    "plain": "لو عايز تحتفظ بالنتيجة، انسخها لمكان تاني بدل ما تفلتر في نفس الجدول.",
   },
   {
    "ar": "(البيانات) اللي فيها صفوف فاضية بتقطع الفرز والفلتر، فنضّفها الأول.",
    "en": "Blank rows inside data break sorting and filtering; clear them first.",
    "plain": "الصفوف الفاضية بتقطع الفرز والفلتر، فنضّفها قبل ما تشتغل.",
   },
   {
    "ar": "(الصف الإجمالي) في الجدول بيتحسب لوحده من (تصميم الجدول).",
    "en": "A table's Total Row calculates on its own from Table Design.",
    "plain": "الصف الإجمالي في الجدول بيتحسب لوحده، وبيتحدث لما تضيف صفوف.",
   },
   {
    "ar": "(مراجع الجدول) بتتكتب بالاسم: =SUM(Sales[Amount]).",
    "en": "Table references are written by name: =SUM(Sales[Amount]).",
    "plain": "مراجع الجدول بتتكتب باسمه، زي =SUM(Sales[Amount])، فالمعادلة تبقى مقروءة.",
   },
   {
    "ar": "(الأعمدة المحسوبة) في الجدول بتتكرر تلقائي في كل صف.",
    "en": "A calculated column in a table fills every row automatically.",
    "plain": "الأعمدة المحسوبة في الجدول بتتكرر لوحدها لكل صف، فمش محتاج تسحب المعادلة.",
   },
   {
    "ar": "(توسيع الجدول) بيحصل لوحده لما تكتب في الصف اللي بعده.",
    "en": "A table grows by itself when you type in the row below it.",
    "plain": "الجدول بيوسّع لوحده لما تكتب في الصف اللي بعده، والتنسيق بيمشي مع الجديد.",
   },
   {
    "ar": "(الجدول) بياخد اسم من (تصميم الجدول) وده بيخلي المعادلات أوضح.",
    "en": "A table takes a name from Table Design, which makes formulas clearer.",
    "plain": "اسم الجدول من تصميم الجدول بيخلي المعادلات أوضح، لأنك بتشاور على اسم مش نطاق.",
   },
   {
    "ar": "(الفرز داخل الجدول) بيفضل جوه حدود الجدول.",
    "en": "Sorting inside a table stays within the table.",
    "plain": "الفرز جوه الجدول بيفضل في حدوده، فمش بيسحب صفوف من بره.",
   },
   {
    "ar": "(تجميد) الجدول مع الفلتر بيخلي الشغل أسرع على البيانات الطويلة.",
    "en": "A table with a filter and a frozen header is faster work on long data.",
    "plain": "تجميد الجدول مع الفلتر بيخلي الشغل على البيانات الطويلة أسرع بكتير.",
   },
   {
    "ar": "(النسخ من الويب) بيلزق تنسيق غريب، و(لصق كنص) أنضف.",
    "en": "Copying from the web brings odd formatting; paste as text is cleaner.",
    "plain": "لصق من الويب بيجيب تنسيق غريب، فلصق كنص أنضف وبتنسق انت.",
   },
   {
    "ar": "(الصور) في الشيت بتكبر الملف، والضغط بيحل جزء منها.",
    "en": "Pictures grow the file, and compressing helps a little.",
    "plain": "الصور الكبيرة بتزوّد حجم الملف، والضغط بيصغّره من غير ما تشيلها.",
   },
   {
    "ar": "(الرسوم) الكتير بتقلل سرعة الملف، والرسم الواحد أوضح من عشرة.",
    "en": "Many charts slow a workbook; one chart is clearer than ten.",
    "plain": "الرسوم الكتير بتقلل سرعة الملف، والرسم الواحد الواضح أنفع من عشرة.",
   },
   {
    "ar": "(المعادلات الطويلة) بتتقسم لخطوات في أعمدة مساعدة، وده أسهل في المراجعة.",
    "en": "Long formulas split into steps in helper columns, which are easier to review.",
    "plain": "المعادلة الطويلة بتتقسم على أعمدة مساعدة، فتراجع كل خطوة لوحدها.",
   },
   {
    "ar": "(الأعمدة المساعدة) بتتشال بعد التأكد إن النتيجة صح.",
    "en": "Helper columns are removed once the result is verified.",
    "plain": "بعد ما تتأكد إن النتيجة صح، شيل الأعمدة المساعدة عشان الشيت يفضل نضيف.",
   },
   {
    "ar": "(التوثيق) بصف في الأول يشرح كل عمود، وده أهم من التنسيق.",
    "en": "A header row explaining each column matters more than the formatting.",
    "plain": "صف في الأول بيشرح كل عمود، وده بيساعد أي حد يفتح الملف بعدك.",
   },
   {
    "ar": "(النسخة) النهائية بتتحفظ باسم فيه التاريخ، وده بيحمي من التعديل الغلط.",
    "en": "The final copy is saved with the date in its name, which protects against wrong edits.",
    "plain": "النسخة النهائية بتتحفظ باسم فيه التاريخ، فتعرف ترجع للنسخة الصح.",
   }
  ],
  "practice": [
   {
    "ar": "(الرصيد التراكمي) بمعادلة =SUM($E$2:E2) وبيزيد مع كل صف.",
    "en": "A running balance uses =SUM($E$2:E2) and grows row by row.",
    "plain": "الرصيد التراكمي بمعادلة =SUM($E$2:E2) بيزيد مع كل صف تنزل عليه.",
   },
   {
    "ar": "(الميزانية) بتتقسم لبنود وأرقام فعلية وفرق بمعادلة.",
    "en": "A budget splits into lines, actuals and a difference formula.",
    "plain": "الميزانية بتتقسم لبنود ومبلغ متوقع ومبلغ فعلي، والفرق بمعادلة.",
   },
   {
    "ar": "(الفرق) بمعادلة =B2-C2 وبيتلون بالأحمر لو سالب.",
    "en": "The difference is =B2-C2, coloured red when negative.",
    "plain": "الفرق بمعادلة =B2-C2، والتنسيق الشرطي بيلونه بالأحمر لو سالب.",
   },
   {
    "ar": "(النسبة) بمعادلة =B2/$B$10 وبتتنسق كنسبة مئوية.",
    "en": "A share is =B2/$B$10, formatted as a percentage.",
    "plain": "النسبة بمعادلة =B2/$B$10 مع مرجع مطلق، وبعدها تنسقها كنسبة مئوية.",
   },
   {
    "ar": "(الحصة) من الإجمالي محتاجة مرجع مطلق عشان السحب.",
    "en": "A share of the total needs an absolute reference to drag correctly.",
    "plain": "الحصة من الإجمالي محتاجة $ قبل الجزء الثابت، وإلا السحب بيغيّر المرجع.",
   },
   {
    "ar": "(المتوسط) بيتحسب بـ AVERAGE وبيتجاهل الخلايا الفاضية.",
    "en": "The mean comes from AVERAGE and ignores empty cells.",
    "plain": "AVERAGE بيتجاهل الخلايا الفاضية، فالمتوسط بيطلع على الأرقام الموجودة بس.",
   },
   {
    "ar": "(الوسيط) بـ MEDIAN وبيقلل تأثير الأرقام الشاذة.",
    "en": "MEDIAN reduces the pull of outliers.",
    "plain": "MEDIAN بيقلل تأثير الأرقام الشاذة، فلو فيه رقم كبير جداً المتوسط بيضللك.",
   },
   {
    "ar": "(الانحراف) بـ STDEV.P للبيانات الكاملة وSTDEV.S للعينة.",
    "en": "STDEV.P suits a full set and STDEV.S a sample.",
    "plain": "STDEV.P للبيانات الكاملة، وSTDEV.S لو بتشتغل على عينة من البيانات.",
   },
   {
    "ar": "(الترتيب) بـ RANK أو RANK.EQ لترتيب رقم بين مجموعة.",
    "en": "RANK or RANK.EQ orders a number within a set.",
    "plain": "RANK بيرتب الرقم بين مجموعة، فتعرف ترتيب كل طالب من غير ما ترتب بإيدك.",
   },
   {
    "ar": "(النسبة المئوية للترتيب) بـ PERCENTRANK بتوري موقع الرقم.",
    "en": "PERCENTRANK shows where a number sits in the set.",
    "plain": "PERCENTRANK بتوري موقع الرقم كنسبة، زي إنه أعلى من 80% من المجموعة.",
   },
   {
    "ar": "(الربع) بـ QUARTILE لتقسيم البيانات لأربعة.",
    "en": "QUARTILE splits the data into four parts.",
    "plain": "QUARTILE بتقسم البيانات لأربعة أجزاء، وده بيفيد في تحليل النتايج.",
   },
   {
    "ar": "(التوقع) بـ FORECAST.LINEAR بيحسب قيمة متوقعة من اتجاه.",
    "en": "FORECAST.LINEAR estimates a value from a trend.",
    "plain": "FORECAST.LINEAR بيحسب قيمة متوقعة من اتجاه الأرقام اللي عندك.",
   },
   {
    "ar": "(البحث عن أقرب قيمة) بـ INDEX وMATCH مع 1 أو -1.",
    "en": "The nearest value uses INDEX and MATCH with 1 or -1.",
    "plain": "لو بتدور على أقرب قيمة مش قيمة بالظبط، استخدم INDEX وMATCH بـ 1 أو -1.",
   },
   {
    "ar": "(البحث الجزئي) بـ MATCH مع * بيلاقي أول تطابق جزئي.",
    "en": "A partial match uses MATCH with a wildcard.",
    "plain": "MATCH مع * بيلاقي أول تطابق جزئي، فتقدر تدور بأول حروف الاسم بس.",
   },
   {
    "ar": "(VLOOKUP) بيرجع أول تطابق بس، ولو فيه تكرار هياخد الأول.",
    "en": "VLOOKUP returns the first match only.",
    "plain": "VLOOKUP بياخد أول تطابق بس، فلو فيه تكرار هتلاقي أول واحد وخلاص.",
   },
   {
    "ar": "(XLOOKUP) بيرجع آخر تطابق لو ظبطت (من الآخر).",
    "en": "XLOOKUP can return the last match when set to search from the end.",
    "plain": "XLOOKUP لو ظبطته من الآخر بيرجع آخر تطابق بدل الأول.",
   },
   {
    "ar": "(IF) المتداخلة بتبقى صعبة القراءة، وIFS بيحلها.",
    "en": "Nested IFs get hard to read, and IFS fixes that.",
    "plain": "IF المتداخلة بتصعّب القراءة بعد شرطين، وIFS بتخليها في سطر واحد واضح.",
   },
   {
    "ar": "(SWITCH) أنضف من IF المتداخلة لما تقارن قيمة واحدة.",
    "en": "SWITCH reads cleaner than nested IFs when comparing one value.",
    "plain": "SWITCH أنضف من IF المتداخلة لما بتقارن نفس القيمة بمجموعة اختيارات.",
   },
   {
    "ar": "(LET) بيخلي المعادلة أقصر وأسرع.",
    "en": "LET makes a formula shorter and faster.",
    "plain": "LET بيخلي المعادلة أقصر وأسرع، لأن الحساب بيتعمل مرة واحدة بدل كل مرة.",
   },
   {
    "ar": "(LAMBDA) بيعمل دالة باسم، وبتتحفظ في مدير الأسماء.",
    "en": "LAMBDA makes a named function you save in Name Manager.",
    "plain": "LAMBDA بتعمل دالة باسم، وبتتحفظ في مدير الأسماء فتستخدمها في أي شيت.",
   },
   {
    "ar": "(المصفوفة الديناميكية) بترجع نطاق وبيتمدد لوحده.",
    "en": "A dynamic array returns a range that spills on its own.",
    "plain": "المصفوفة الديناميكية بترجع نطاق كامل، وبيتمدد لوحده لما البيانات تزيد.",
   },
   {
    "ar": "(#) بعد مرجع المصفوفة بيشاور على النتيجة كلها.",
    "en": "The # after a spill reference points at the whole result.",
    "plain": "علامة # بعد مرجع المصفوفة بتشاور على النتيجة كلها، فمش محتاج تحدد النطاق.",
   },
   {
    "ar": "(الخلية الممتدة) لو فيه حاجة في طريقها بتطلع #SPILL!.",
    "en": "#SPILL! appears when something blocks the spilled range.",
    "plain": "لو الخلية اللي جنبها فيها حاجة، المصفوفة بتطلع #SPILL!، ففضّي المكان.",
   },
   {
    "ar": "(التحقق) من الأخطاء بـ ISERROR قبل ما تعمل حسابات.",
    "en": "Check for errors with ISERROR before calculating.",
    "plain": "قبل ما تحسب على خلية ممكن تكون خطأ، اختبرها بـ ISERROR عشان المعادلة متقعش.",
   },
   {
    "ar": "(IFERROR) بيغطي كل الأخطاء، وIFNA بيغطي #N/A بس.",
    "en": "IFERROR covers every error; IFNA covers only #N/A.",
    "plain": "IFERROR بيغطي كل أنواع الأخطاء، وIFNA بيغطي #N/A بس لو ده اللي يهمك.",
   },
   {
    "ar": "(الصيغة النصية) بتتحول برقم بـ VALUE أو بضربها في 1.",
    "en": "Text numbers convert with VALUE or by multiplying by 1.",
    "plain": "النص اللي شكله رقم بيتحول بـ VALUE أو بضربه في 1، والضرب أسرع في الكتابة.",
   },
   {
    "ar": "(المسافات) الزيادة بتتشال بـ TRIM، والمشاهد غير المرئية بـ CLEAN.",
    "en": "TRIM removes extra spaces, and CLEAN removes non-printing characters.",
    "plain": "TRIM بتشيل المسافات الزيادة، وCLEAN بتشيل الرموز غير المرئية اللي جاية من أنظمة تانية.",
   },
   {
    "ar": "(الرموز) غير المرئية زي ALT+160 بتظهر كمسافة عادية، وCLEAN بيشيلها.",
    "en": "Invisible characters like ALT+160 look like spaces and CLEAN removes them.",
    "plain": "الرموز غير المرئية زي ALT+160 بتبان مسافة عادية، وCLEAN هي اللي بتشيلها.",
   },
   {
    "ar": "(التاريخ) ممكن يكون نص، وISNUMBER بتكشفه.",
    "en": "A date may be text, and ISNUMBER reveals it.",
    "plain": "لو التاريخ مش بيتحسب، ممكن يكون نص، وISNUMBER بتقولك على طول.",
   },
   {
    "ar": "(الوقت) بيتحسب ككسر من اليوم، و24 ساعة = 1.",
    "en": "Time is a fraction of a day, and 24 hours equals 1.",
    "plain": "الوقت في Excel كسر من اليوم، فالساعة 12 بتبقى 0.5، و24 ساعة = 1.",
   },
   {
    "ar": "(الوقت اللي بيعدي) أكتر من 24 ساعة بيتنسق بـ [h]:mm.",
    "en": "Elapsed time over 24 hours needs the [h]:mm format.",
    "plain": "لو مجموع الساعات زاد عن 24، نسّقه بـ [h]:mm عشان يظهر 30 ساعة مش 6.",
   },
   {
    "ar": "(أيام العمل) بتتحسب بـ NETWORKDAYS مع قائمة العطلات.",
    "en": "Working days use NETWORKDAYS with a list of holidays.",
    "plain": "NETWORKDAYS بتحسب أيام العمل، وبتستثني العطلات لو ضفتها في نطاق.",
   },
   {
    "ar": "(العطلات) بتتحط في نطاق وبتتضاف للمعادلة.",
    "en": "Holidays go in a range and are added to the formula.",
    "plain": "العطلات بتتحط في نطاق في الشيت، وبتتضاف كوسيط تالت في NETWORKDAYS.",
   },
   {
    "ar": "(الأعمار) بتتحسب بـ DATEDIF بالسنين أو الشهور.",
    "en": "Ages come from DATEDIF in years or months.",
    "plain": "DATEDIF بتحسب العمر بالسنين، أو مدة الخدمة بالشهور، بين تاريخين.",
   },
   {
    "ar": "(الاستحقاق) بيتحسب بـ EDATE لإضافة شهور.",
    "en": "A due date uses EDATE to add months.",
    "plain": "EDATE بتضيف شهور على تاريخ، فتحسب تاريخ الاستحقاق بعد 6 شهور.",
   },
   {
    "ar": "(آخر يوم في الشهر) بـ EOMONTH ومفيد في الفواتير.",
    "en": "EOMONTH gives the month end, useful on invoices.",
    "plain": "EOMONTH بتجيب آخر يوم في الشهر، وده أساس حساب الفواتير الشهرية.",
   },
   {
    "ar": "(التقريب لأقرب 5) بـ MROUND.",
    "en": "MROUND rounds to the nearest five.",
    "plain": "MROUND بتقرّب لأقرب 5 أو 10، وده مفيد في تسعير أو مواعيد محددة.",
   },
   {
    "ar": "(التقريب لأسفل) بـ FLOOR، ولأعلى بـ CEILING.",
    "en": "FLOOR rounds down and CEILING rounds up.",
    "plain": "FLOOR بتقرّب لأسفل وCEILING لأعلى، فتقدر تحدد اتجاه التقريب.",
   },
   {
    "ar": "(الأرقام العشوائية) بـ RANDBETWEEN للاختيار العشوائي.",
    "en": "RANDBETWEEN gives random numbers.",
    "plain": "RANDBETWEEN بتولّد رقم عشوائي بين حدين، وده بيفيد في الاختيار العشوائي.",
   },
   {
    "ar": "(الترقيم العشوائي) بيثبت بـ (لصق قيم) بعد التوليد.",
    "en": "Random numbers freeze when pasted as values.",
    "plain": "الأرقام العشوائية بتتغير كل ما الملف يتحسب، فثبتها بلصق قيم.",
   },
   {
    "ar": "(الفرز العشوائي) بـ RAND في عمود مساعد ثم فرز.",
    "en": "A random order uses RAND in a helper column, then sort.",
    "plain": "لو عايز ترتيب عشوائي، حط RAND في عمود مساعد وافرز عليه.",
   },
   {
    "ar": "(الاختيار العشوائي) من قائمة بـ INDEX وRANDBETWEEN.",
    "en": "A random pick from a list uses INDEX and RANDBETWEEN.",
    "plain": "الاختيار العشوائي من قايمة بيتعمل بـ INDEX مع RANDBETWEEN على رقم الصف.",
   },
   {
    "ar": "(المطابقة التقريبية) في VLOOKUP بتحتاج ترتيب تصاعدي.",
    "en": "Approximate match in VLOOKUP needs ascending order.",
    "plain": "المطابقة التقريبية في VLOOKUP محتاجة العمود مرتب تصاعدي، وإلا النتيجة غلط.",
   },
   {
    "ar": "(نطاق البحث) لازم يكون في أقصى الشمال لـ VLOOKUP.",
    "en": "VLOOKUP's search range must be the leftmost column.",
    "plain": "VLOOKUP بيدور في أول عمود من الشمال، فلو عمود البحث مش هناك استخدم INDEX وMATCH.",
   },
   {
    "ar": "(المرجع) لو غلط بيطلع #REF! وده معناه خلية اتشالت.",
    "en": "A broken reference gives #REF!, which means a cell was deleted.",
    "plain": "لو المرجع غلط وطلع #REF!، يبقى خلية اتشالت، فشوف المعادلة من الأول.",
   },
   {
    "ar": "(النسخ مع الإشارات) بيحافظ على المراجع، والقص بيغيرها.",
    "en": "Copy keeps the references and cut changes them.",
    "plain": "النسخ بيحافظ على المراجع، والقص بيغيّرها، فخد بالك لو هتنقل معادلة.",
   },
   {
    "ar": "(التراجع) بـ Ctrl+Z بيشتغل بعد الحفظ كمان قبل الإغلاق.",
    "en": "Ctrl+Z still works after saving, until the file closes.",
    "plain": "Ctrl+Z شغال بعد الحفظ كمان، طول ما الملف مفتوح.",
   },
   {
    "ar": "(الحفظ) بـ Ctrl+S بيحفظ التغييرات بس، وSave As بيعمل نسخة.",
    "en": "Ctrl+S saves the changes; Save As makes a copy.",
    "plain": "Ctrl+S بيحفظ في نفس الملف، وSave As بيعمل نسخة جديدة باسم تختاره.",
   },
   {
    "ar": "(الاستعادة) من (ملف) ثم (معلومات) لو الملف اتلف.",
    "en": "Recover a damaged file from File then Info.",
    "plain": "لو الملف اتلف، استعادة من ملف ثم معلومات بتجيب نسخة سابقة.",
   },
   {
    "ar": "(فتح وإصلاح) بيحاول يصلح الملف التالف.",
    "en": "Open and Repair tries to fix a damaged file.",
    "plain": "فتح وإصلاح بيحاول يصلح الملف التالف بدل ما تفتحه عادي وتخسره.",
   },
   {
    "ar": "(النسخ الاحتياطي التلقائي) من OneDrive بيحمي من الفقد.",
    "en": "OneDrive's automatic copy protects against loss.",
    "plain": "النسخ الاحتياطي التلقائي من OneDrive بيحمي الشغل لو الجهاز باظ.",
   },
   {
    "ar": "(المشاركة) مع زميل بتحتاج صلاحية تعديل مش قراءة.",
    "en": "Sharing with a colleague needs edit permission, not view.",
    "plain": "المشاركة مع زميل لازم تكون بصلاحية تعديل، وإلا مش هيقدر يشتغل.",
   },
   {
    "ar": "(القفل) بيظهر لما حد تاني شغال على نفس الملف.",
    "en": "A lock shows when someone else has the file open.",
    "plain": "القفل بيظهر لما حد تاني شغال على نفس الملف، فمش هتقدر تحفظ فوق شغله.",
   },
   {
    "ar": "(الدمج) بين نسختين بيتعمل بـ (مقارنة ودمج المصنفات).",
    "en": "Two versions merge through Compare and Merge Workbooks.",
    "plain": "مقارنة ودمج المصنفات بتجمع نسختين في ملف واحد وبتوريك الفروق.",
   },
   {
    "ar": "(التعليقات) بتتحول لملاحظات، والملاحظات مش بتظهر في الطباعة افتراضياً.",
    "en": "Comments became notes, and notes do not print by default.",
    "plain": "الملاحظات مش بتطلع في الطباعة افتراضياً، فلو محتاجها اطبعها من الإعدادات.",
   },
   {
    "ar": "(الطباعة) بتحتاج تحديد منطقة عشان متطلعش صفحات فاضية.",
    "en": "Printing needs a print area or it produces blank pages.",
    "plain": "لو مش حددت منطقة طباعة، Excel بيطبع صفحات فاضية كتير، فحددها الأول.",
   },
   {
    "ar": "(الصفحات الفاضية) بتيجي من خلايا فيها مسافات بعيدة، وامسحها.",
    "en": "Blank pages come from distant cells holding spaces; clear them.",
    "plain": "الصفحات الفاضية بتيجي من خلايا فيها مسافات بعيدة، فامسحها والطباعة ترجع طبيعية.",
   },
   {
    "ar": "(الخلايا الفاضية) بتمدد الطباعة، و(مسح الكل) بيمنعها.",
    "en": "Empty-looking cells stretch the print; Clear All stops it.",
    "plain": "الخلايا الفاضية بتمدد منطقة الطباعة، ومسح الكل بيمنع الصفحات الزيادة.",
   },
   {
    "ar": "(الأعمدة المخفية) بتطبع مخفية في بعض الإعدادات، فاتأكد.",
    "en": "Hidden columns can still print in some settings, so check.",
    "plain": "الأعمدة المخفية ممكن تتطبع في بعض الإعدادات، فاتأكد قبل ما تسلم الورق.",
   },
   {
    "ar": "(الورق) A4 هو المتعارف في مصر، وLetter في أمريكا.",
    "en": "A4 is usual in Egypt and Letter in the US.",
    "plain": "ورق A4 هو المتعارف عليه في مصر، وLetter في أمريكا، واختيار الغلط بيقطع الهوامش.",
   },
   {
    "ar": "(الاتجاه) أفقي للجداول الواسعة.",
    "en": "Landscape suits wide tables.",
    "plain": "لو الجدول أعرض من الطول، خلي اتجاه الصفحة أفقي عشان الأعمدة تدخل.",
   },
   {
    "ar": "(التكرار) للعناوين في الطباعة ضروري للجداول الطويلة.",
    "en": "Repeating headers is essential for long tables on paper.",
    "plain": "تكرار العناوين في الطباعة ضروري للجداول الطويلة، وإلا الصفحة التانية تبقى بلا معنى.",
   },
   {
    "ar": "(الملف) النهائي بيتحفظ باسم فيه التاريخ والموضوع.",
    "en": "The final file is saved with the date and subject in its name.",
    "plain": "اسم الملف النهائي بيتحط فيه التاريخ والموضوع، فتعرف النسخة الصح بعد شهور.",
   },
   {
    "ar": "(المراجعة) على الورق بتكشف أخطاء الأرقام أسرع.",
    "en": "A paper review catches number errors faster.",
    "plain": "المراجعة على الورق بتكشف أخطاء الأرقام أسرع من الشاشة، لأن عينك بتقرا السطر كله.",
   },
   {
    "ar": "(المعادلات) بتتوثق بتعليق يشرح الغرض منها.",
    "en": "Formulas are documented with a comment explaining their purpose.",
    "plain": "كل معادلة معقدة بتتوثق بتعليق بيشرح الغرض منها، فمش محتاج تفكها بعدين.",
   },
   {
    "ar": "(الأعمدة المساعدة) بتتشال بعد التأكد من النتيجة.",
    "en": "Helper columns are removed once the result is verified.",
    "plain": "الأعمدة المساعدة بتتشال بعد التأكد من النتيجة، عشان الشيت يفضل مفهوم.",
   },
   {
    "ar": "(النسخة) النهائية بتتقفل بكلمة سر عشان محدش يعدل.",
    "en": "The final copy is locked with a password so nobody edits it.",
    "plain": "النسخة النهائية بتتقفل بكلمة سر عشان محدش يعدل رقم وانت مش واخد بالك.",
   },
   {
    "ar": "(التسليم) بيشمل ملف البيانات وملف التقارير.",
    "en": "Handover includes the data file and the report file.",
    "plain": "التسليم بيشمل ملف البيانات وملف التقارير، لأن حد ممكن يحتاج الأرقام الخام.",
   },
   {
    "ar": "(المصنف) اللي فيه شيتات كتير بيتوثق بشيت فهرس.",
    "en": "A workbook with many sheets gets an index sheet.",
    "plain": "المصنف اللي فيه شيتات كتير بيتوثق بشيت فهرس بيقول كل شيت فيه إيه.",
   },
   {
    "ar": "(أسماء الشيتات) بتتوضح بالغرض مش برقم.",
    "en": "Sheet names state the purpose, not a number.",
    "plain": "أسماء الشيتات بتتوضح بالغرض مش برقم، لأن شيت 3 مش بيقول حاجة.",
   },
   {
    "ar": "(الألوان) في التبويبات بتساعد في التنقل.",
    "en": "Colour on the sheet tabs helps navigation.",
    "plain": "ألوان التبويبات بتساعد في التنقل، زي أحمر للشيتات المهمة وأزرق للأرشيف.",
   },
   {
    "ar": "(التجميع) في التبويبات بيعمل مجموعة قابلة للطي.",
    "en": "Grouping sheet tabs makes a collapsible set.",
    "plain": "التجميع في التبويبات بيعمل مجموعة قابلة للطي، فتشوف الشيتات اللي بتشتغل عليها بس.",
   },
   {
    "ar": "(النوافذ) المتعددة بتسمح بمقارنة شيتين.",
    "en": "Several windows let you compare two sheets.",
    "plain": "فتح نافذتين بيخليك تقارن شيتين جنب بعض بدل ما تنقل بينهم.",
   },
   {
    "ar": "(عرض الصفحات) بيفيد في مراجعة الشكل قبل الطباعة.",
    "en": "Page Layout view helps check the look before printing.",
    "plain": "عرض الصفحات بيفيد في مراجعة الشكل قبل الطباعة، فتشوف الصفحات كلها مرة واحدة.",
   },
   {
    "ar": "(الرسم) الواحد أوضح من عشرة في التقرير.",
    "en": "One chart reads clearer than ten in a report.",
    "plain": "الرسم الواحد الواضح أنفع من عشرة، والتقرير بيتقري بالأرقام مش بالرسوم.",
   },
   {
    "ar": "(الألوان) في التقرير بتعني معنى واحد ثابت.",
    "en": "Colours in a report keep one fixed meaning.",
    "plain": "لما تحدد لون لمعنى، خليه ثابت في التقرير كله، أحمر يعني متأخر في كل صفحة.",
   },
   {
    "ar": "(الوحدات) لازم تكون مكتوبة في العنوان أو الترويسة.",
    "en": "Units belong in the title or the header.",
    "plain": "الوحدات لازم تتكتب في العنوان، لأن رقم 500 من غير جنيه أو كيلو ملهوش معنى.",
   },
   {
    "ar": "(الأرقام) بتتقرب لخانتين عشريتين في التقرير.",
    "en": "Report figures round to two decimals.",
    "plain": "الأرقام في التقرير بتتقرب لخانتين عشريتين، عشان الجدول يبقى مقروء.",
   },
   {
    "ar": "(المصدر) بيتكتب تحت الجدول.",
    "en": "The source goes under the table.",
    "plain": "المصدر بيتكتب تحت الجدول، فالقارئ يعرف الأرقام جاية منين.",
   },
   {
    "ar": "(التاريخ) على التقرير ضروري لمعرفة الحداثة.",
    "en": "The date on a report is essential to know how current it is.",
    "plain": "تاريخ التقرير ضروري، لأن رقم من الشهر اللي فات مش زي رقم النهاردة.",
   },
   {
    "ar": "(المراجعة) من شخص تاني قبل التسليم بتكشف الأخطاء.",
    "en": "A second reader before handover catches the mistakes.",
    "plain": "مراجعة شخص تاني قبل التسليم بتكشف الأخطاء اللي انت متعوّد عليها.",
   },
   {
    "ar": "(النسخة) الاحتياطية على سحابة أو فلاشة.",
    "en": "A backup copy goes to cloud storage or a stick.",
    "plain": "النسخة الاحتياطية على سحابة أو فلاشة بتحمي الشغل لو الجهاز باظ.",
   }
  ],
  "discipline": [
   {
    "ar": "(العمود) بيعرض قيمته بعنوان واضح، والوحدة في العنوان.",
    "en": "A column shows one value with a clear header, and the unit in the header.",
    "plain": "كل عمود بيعرض قيمة واحدة بعنوان واضح، والوحدة بتتكتب في العنوان نفسه.",
   },
   {
    "ar": "(الصف) للعنصر الواحد، والعمود للحقل الواحد، وده أساس الجدول الصح.",
    "en": "A row is one record and a column one field; that is the basis of a sound table.",
    "plain": "الصف للعنصر الواحد والعمود للحقل الواحد، وده أساس الجدول اللي بيتفلتر ويتفرز.",
   },
   {
    "ar": "(الجدول) لازم يبقى مستطيل كامل من غير صفوف أو أعمدة فاضية.",
    "en": "A table is a complete rectangle with no blank rows or columns.",
    "plain": "الجدول لازم يبقى مستطيل كامل، صفوف وأعمدة فاضية بتكسر الفرز والمحوري.",
   },
   {
    "ar": "(العنوان) في صف واحد بس، والدمج مش مستحسن فوق البيانات.",
    "en": "One header row only, and merged cells above data are a bad idea.",
    "plain": "العنوان في صف واحد بس، والدمج فوق البيانات بيلخبط الفرز والفلتر.",
   },
   {
    "ar": "(البيانات) بتبدأ من صف واحد تحت العنوان على طول.",
    "en": "Data starts on the row directly under the header.",
    "plain": "البيانات بتبدأ من صف واحد تحت العنوان على طول، من غير صفوف فاضية في النص.",
   },
   {
    "ar": "(الخلايا المدمجة) في البيانات بتمنع الفرز والفلتر.",
    "en": "Merged cells in data block sorting and filtering.",
    "plain": "الخلايا المدمجة في البيانات بتمنع الفرز والفلتر، فخليها للعناوين بس.",
   },
   {
    "ar": "(التنسيق) بيتطبق على العمود كله مش على خلية واحدة.",
    "en": "Formatting applies to the whole column, not one cell.",
    "plain": "التنسيق بيتطبق على العمود كله مش على خلية واحدة، وإلا الشكل يبقى متقطع.",
   },
   {
    "ar": "(الأرقام) بتتنسق بفاصل الآلاف عشان تتقري.",
    "en": "Numbers take a thousands separator so they can be read.",
    "plain": "فاصل الآلاف بيخلي الرقم الطويل يتقري بسرعة، زي 1,250,000.",
   },
   {
    "ar": "(التاريخ) بتنسيق واحد في العمود كله.",
    "en": "Dates use one format down the column.",
    "plain": "التاريخ بتنسيق واحد في العمود، لأن خلط الأشكال بيلخبط الفرز.",
   },
   {
    "ar": "(النصوص) بتتظبط على اليمين لو عربي، والرقم على الشمال أو اليمين حسب الإعداد.",
    "en": "Text aligns right in Arabic, and numbers follow the sheet's direction setting.",
    "plain": "النصوص العربية بتتظبط على اليمين، والأرقام حسب الإعداد، فالشكل يبقى متسق.",
   },
   {
    "ar": "(العناوين) بتتنسق بغامق وخلفية مختلفة عن البيانات.",
    "en": "Headers are bold with a different fill from the data.",
    "plain": "العناوين بغامق وخلفية مختلفة، فبتفرق عن البيانات من نظرة.",
   },
   {
    "ar": "(الصفوف) بتتبادل الألوان لو الجدول طويل، وده بيسهل القراءة.",
    "en": "Alternating row colour helps on a long table.",
    "plain": "تبادل ألوان الصفوف بيسهل القراءة في الجداول الطويلة، ومش زخرفة.",
   },
   {
    "ar": "(الحدود) بتفصل الجدول عن باقي الشيت.",
    "en": "Borders separate the table from the rest of the sheet.",
    "plain": "الحدود بتفصل الجدول عن باقي الشيت، فالقارئ يعرف الجدول بيبدأ وينتهي فين.",
   },
   {
    "ar": "(التجميد) للعنوان بيمنع اللخبطة وانت بتنزل.",
    "en": "Freezing the header stops confusion as you scroll.",
    "plain": "تجميد صف العنوان بيمنع اللخبطة وانت بتنزل في البيانات الطويلة.",
   },
   {
    "ar": "(الفلتر) في العنوان بيسهل الوصول لصف معين.",
    "en": "A filter on the header makes one row easy to reach.",
    "plain": "الفلتر على العنوان بيخليك توصل لصف معين بضغطة بدل ما تدور.",
   },
   {
    "ar": "(الفرز) بيتأكد قبل تطبيقه لأنه بيغير ترتيب الصفوف.",
    "en": "Sorting deserves a check first because it reorders the rows.",
    "plain": "الفرز بيغير ترتيب الصفوف، فاتأكد إن الصفوف كلها محددة مع بعض قبل ما تطبقه.",
   },
   {
    "ar": "(الفرز) على عمود واحد بس لو مش متأكد من العلاقات.",
    "en": "Sort on one column only unless you are sure of the relationships.",
    "plain": "لو مش متأكد من العلاقات بين الأعمدة، افرز على عمود واحد بس.",
   },
   {
    "ar": "(النسخ) قبل الفرز بيحمي من الترتيب الغلط.",
    "en": "A copy before sorting protects against the wrong order.",
    "plain": "خد نسخة قبل الفرز، لأنه أسهل من إنك ترجع الترتيب القديم بالإيد.",
   },
   {
    "ar": "(التكرار) بيتشال بـ (إزالة التكرارات) أو بيتكشف بـ COUNTIF.",
    "en": "Duplicates are removed with Remove Duplicates or found with COUNTIF.",
    "plain": "التكرار بيتشال بإزالة التكرارات أو بيتكشف بـ COUNTIF أكبر من 1.",
   },
   {
    "ar": "(القيم الشاذة) بتتكشف بالرسم أو بالانحراف المعياري.",
    "en": "Outliers show up in a chart or by the standard deviation.",
    "plain": "القيم الشاذة بتتكشف بالرسم أو بالانحراف المعياري، لأنها بتضلل المتوسط.",
   },
   {
    "ar": "(الفجوات) في البيانات بتتكشف بالفلتر على (فارغ).",
    "en": "Gaps in data are found by filtering for blanks.",
    "plain": "الفجوات في البيانات بتتكشف بفلتر على فارغ، وبعدها تقرر تكملها ولا تسيبها.",
   },
   {
    "ar": "(التحقق) من المدخلات بيوفر وقت التصحيح.",
    "en": "Validating the input saves correction time later.",
    "plain": "التحقق من المدخلات بيوفر وقت التصحيح، لأن الغلط بيتمنع من الأول.",
   },
   {
    "ar": "(القوائم) المنسدلة بتمنع الأخطاء في الأسماء.",
    "en": "Drop-down lists stop names being typed wrongly.",
    "plain": "القوايم المنسدلة بتمنع الأخطاء في الأسماء، فمفيش أحمد وأحمد تانيين.",
   },
   {
    "ar": "(الأسماء) بتتوحد في جدول مرجعي وبتتنادى بـ VLOOKUP.",
    "en": "Names are kept in one reference table and looked up.",
    "plain": "الأسماء بتتوحد في جدول مرجعي وبتتنادى بـ VLOOKUP، فالتقرير يطلع بأسماء واحدة.",
   },
   {
    "ar": "(المراجع) بين الشيتات بتتوثق في شيت فهرس.",
    "en": "References between sheets are documented on an index sheet.",
    "plain": "المراجع بين الشيتات بتتوثق في شيت فهرس، فتعرف كل رقم جاي منين.",
   },
   {
    "ar": "(الألوان) في التنسيق الشرطي بتوضح الحالة: أحمر متأخر، أخضر مكتمل.",
    "en": "Conditional colours show status: red late, green done.",
    "plain": "التنسيق الشرطي بيوضح الحالة بلون: أحمر متأخر وأخضر مكتمل، والقراءة تبقى أسرع.",
   },
   {
    "ar": "(التنسيق الشرطي) على صف كامل بمعادلة على عمود واحد.",
    "en": "A whole row can be coloured from a formula on one column.",
    "plain": "تلوين صف كامل بمعادلة على عمود واحد بيمشي على الصف كله، وده أوضح من خلية واحدة.",
   },
   {
    "ar": "(الطباعة) بتحتاج منطقة محددة وعناوين متكررة.",
    "en": "Printing needs a set area and repeated headers.",
    "plain": "الطباعة محتاجة منطقة محددة وعناوين متكررة، وإلا الصفحات تطلع ناقصة.",
   },
   {
    "ar": "(المراجعة) بالعين على الورق بتكشف الأخطاء أسرع.",
    "en": "A paper review catches mistakes faster.",
    "plain": "المراجعة بالعين على الورق بتكشف الأخطاء أسرع، لأن الشاشة بتخلي عينك تعدي.",
   },
   {
    "ar": "(التوثيق) في شيت منفصل بيشرح كل عمود ومصدره.",
    "en": "A separate sheet documents each column and where it came from.",
    "plain": "شيت توثيق منفصل بيشرح كل عمود ومصدره، وده بينفع لما حد تاني يفتح الملف.",
   },
   {
    "ar": "(النسخة) النهائية بتتقفل ومتتعدلش.",
    "en": "The final copy is locked and not edited.",
    "plain": "النسخة النهائية بتتقفل ومتتعدلش، فأي تعديل بعدها يبقى نسخة جديدة.",
   },
   {
    "ar": "(الأرشفة) باسم وتاريخ في مجلد منظم.",
    "en": "Archiving uses a name and a date in an organised folder.",
    "plain": "الأرشفة باسم وتاريخ في مجلد منظم بتخلي الرجوع للشغل القديم سهل.",
   },
   {
    "ar": "(الملف) بيتحفظ على السحابة كنسخة احتياطية.",
    "en": "The file is saved to the cloud as a backup.",
    "plain": "الملف بيتحفظ على السحابة كنسخة احتياطية، فلو الجهاز باظ الشغل موجود.",
   },
   {
    "ar": "(المشاركة) بصلاحية قراءة للتقارير وكتابة للبيانات.",
    "en": "Sharing gives read access to reports and write access to data.",
    "plain": "المشاركة بصلاحية قراءة للتقارير وكتابة للبيانات، فمحدش يعدل تقرير بالغلط.",
   },
   {
    "ar": "(التحديث) من المصدر بيتم قبل أي تقرير.",
    "en": "Refresh from the source before any report.",
    "plain": "قبل أي تقرير، التحديث من المصدر بيتم الأول، وإلا الأرقام قديمة.",
   },
   {
    "ar": "(الأرقام) في التقرير بتتراجع مع المصدر.",
    "en": "Report figures are checked against the source.",
    "plain": "الأرقام في التقرير بتتراجع مع المصدر، لأن رقم واحد غلط بيلغي الثقة في التقرير كله.",
   },
   {
    "ar": "(الفرق) بين الخطتين بيتحسب بمعادلة واضحة.",
    "en": "The difference between two plans is a clear formula.",
    "plain": "الفرق بين الخطتين بيتحسب بمعادلة واضحة، فمش محتاج تحسبه بإيدك.",
   },
   {
    "ar": "(السيناريوهات) بتتحسب في أعمدة منفصلة عشان المقارنة.",
    "en": "Scenarios sit in separate columns for comparison.",
    "plain": "السيناريوهات بتتحسب في أعمدة منفصلة عشان تقارنها جنب بعض.",
   },
   {
    "ar": "(الحساسية) بتتحسب بتغيير قيمة واحدة ومشاهدة الأثر.",
    "en": "Sensitivity is tested by changing one value and watching the effect.",
    "plain": "الحساسية بتتحسب بتغيير قيمة واحدة ومشاهدة الأثر على النتيجة.",
   },
   {
    "ar": "(التحقق) من الإجمالي بمجموع الأجزاء.",
    "en": "Check the total against the sum of the parts.",
    "plain": "التحقق من الإجمالي بمجموع الأجزاء بيمسك الغلط قبل ما التقرير يطلع.",
   },
   {
    "ar": "(الفروق) الصغيرة في التقريب بتتجمع، فاستخدم ROUND قبل الجمع.",
    "en": "Small rounding differences accumulate, so ROUND before summing.",
    "plain": "الفروق الصغيرة في التقريب بتتجمع، فاستخدم ROUND قبل الجمع عشان المجموع يطابق.",
   },
   {
    "ar": "(المعادلة) الواحدة أسهل في المراجعة من عشرة أعمدة.",
    "en": "One clear formula is easier to review than ten columns.",
    "plain": "معادلة واحدة واضحة أسهل في المراجعة من عشرة أعمدة متشابكة.",
   },
   {
    "ar": "(الأعمدة المساعدة) بتتحط على جنب وبتتشال بعد المراجعة.",
    "en": "Helper columns sit to one side and come out after review.",
    "plain": "الأعمدة المساعدة بتتحط على جنب وبتتشال بعد المراجعة، فالشيت يفضل نضيف.",
   },
   {
    "ar": "(الأخطاء) بتتكشف بـ (تقييم المعادلة) و(تدقيق المعادلات).",
    "en": "Errors are found with Evaluate Formula and Trace Precedents.",
    "plain": "الأخطاء بتتكشف بتقييم المعادلة وتدقيق المعادلات، لأن التتبع بالعين بيضيع.",
   },
   {
    "ar": "(المراجع) المكسورة بتطلع #REF!، وبتصلح بالبحث عن المصدر.",
    "en": "#REF! means a broken reference, fixed by finding the source.",
    "plain": "المراجع المكسورة بتطلع #REF!، وبتصلح بالبحث عن المصدر الأصلي.",
   },
   {
    "ar": "(الصيغ) بتبان بـ Ctrl+` قبل التسليم.",
    "en": "Formulas are shown with Ctrl+` before handover.",
    "plain": "Ctrl+` بيوري كل الصيغ، وده أسرع مراجعة قبل التسليم.",
   },
   {
    "ar": "(الحماية) بتمنع التعديل الغلط في التقارير النهائية.",
    "en": "Protection prevents wrong edits on final reports.",
    "plain": "الحماية بتمنع التعديل الغلط في التقارير النهائية، وده أرخص من تصحيح رقم بعد التسليم.",
   },
   {
    "ar": "(التوقيع) أو الختم على التقرير المطبوع حسب سياسة المركز.",
    "en": "The printed report carries a signature or stamp per the centre's policy.",
    "plain": "التوقيع أو الختم على التقرير المطبوع بيتحط حسب سياسة المركز.",
   },
   {
    "ar": "(التسليم) بيشمل الملف والنسخة المطبوعة لو مطلوب.",
    "en": "Handover includes the file and a printed copy when asked.",
    "plain": "التسليم بيشمل الملف والنسخة المطبوعة لو مطلوب، فاسأل قبل ما تسلم.",
   },
   {
    "ar": "(الاسم) الواضح للملف بيسهل الرجوع له بعد شهور.",
    "en": "A clear file name makes it findable months later.",
    "plain": "الاسم الواضح للملف بيسهل الرجوع له بعد شهور، والاسم الغامض بيخليك تفتح كل ملف.",
   },
   {
    "ar": "(النسخة) الورقية بتتراجع قبل التوقيع.",
    "en": "The paper copy is checked before signing.",
    "plain": "النسخة الورقية بتتراجع قبل التوقيع، لأن التوقيع معناه إنك وافقت.",
   },
   {
    "ar": "(التاريخ) على الملف والطبعة لازم يتطابقوا.",
    "en": "The date on the file and the print must match.",
    "plain": "التاريخ على الملف والطبعة لازم يتطابقوا، وإلا يبقى فيه نسختين في السوق.",
   },
   {
    "ar": "(المسودة) بتتميز بوضوح عن النهائية.",
    "en": "A draft is clearly marked apart from the final.",
    "plain": "المسودة بتتميز بوضوح في الاسم عشان محدش يبعتها على إنها نهائية.",
   },
   {
    "ar": "(المراجعة) مع الزميل بتكشف العمى الوظيفي.",
    "en": "A colleague's read catches what you cannot see.",
    "plain": "المراجعة مع الزميل بتكشف العمى الوظيفي، لأن كل واحد شايف اللي التاني مش شايفه.",
   },
   {
    "ar": "(التعديل) بعد التسليم بيتوثق في سجل تغييرات.",
    "en": "Changes after handover go in a change log.",
    "plain": "أي تعديل بعد التسليم بيتوثق في سجل تغييرات، فتعرف إيه اللي اتغير وليه.",
   },
   {
    "ar": "(السجل) بيسهل معرفة مين غير إيه وامتى.",
    "en": "The log shows who changed what and when.",
    "plain": "السجل بيسهل معرفة مين غير إيه وامتى، وده مهم لو حصل خلاف.",
   },
   {
    "ar": "(النسخ) القديمة بتتحفظ في مجلد أرشيف.",
    "en": "Old copies stay in an archive folder.",
    "plain": "النسخ القديمة بتتحفظ في مجلد أرشيف بدل ما تتمسح.",
   },
   {
    "ar": "(الخصوصية) في الملفات اللي فيها بيانات طلاب لازم تتحمي.",
    "en": "Files holding student data need protecting.",
    "plain": "الملفات اللي فيها بيانات طلاب لازم تتحمي، لأنها بيانات ناس مش بيانات شغل.",
   },
   {
    "ar": "(كلمة السر) بتتبعت في قناة تانية غير الملف.",
    "en": "A password goes through a different channel than the file.",
    "plain": "كلمة السر بتتبعت في قناة تانية غير الملف، وإلا الحماية بتبقى بلا معنى.",
   },
   {
    "ar": "(البيانات) الحساسة بتتشال قبل مشاركة الملف خارج المركز.",
    "en": "Sensitive data comes out before the file leaves the centre.",
    "plain": "قبل المشاركة خارج المركز، البيانات الحساسة بتتشال من الملف.",
   },
   {
    "ar": "(الملف) بيتفتح على جهاز تاني للتأكد من التنسيق.",
    "en": "The file is opened on another machine to check the layout.",
    "plain": "افتح الملف على جهاز تاني للتأكد من التنسيق، لأن الخطوط ممكن تختلف.",
   },
   {
    "ar": "(الطباعة) بتتراجع أول صفحة قبل طباعة الباقي.",
    "en": "The first page is checked before printing the rest.",
    "plain": "قبل طباعة كل النسخ، راجع أول صفحة، لأن الغلط بيتكرر في كل الورق.",
   },
   {
    "ar": "(الحبر) والورق بيتحسبوا في خطة العمل.",
    "en": "Ink and paper count in the work plan.",
    "plain": "الحبر والورق بيتحسبوا في خطة العمل، فالطباعة الزيادة بتكلف.",
   },
   {
    "ar": "(النسخ) الاحتياطية بتتراجع كل فترة عشان تتأكد إنها تفتح.",
    "en": "Backups are checked periodically to make sure they open.",
    "plain": "النسخ الاحتياطية بتتراجع كل فترة، لأن نسخة مش بتفتح مش نسخة.",
   },
   {
    "ar": "(الملف) التالف بيتصلح بـ (فتح وإصلاح).",
    "en": "A damaged file is repaired with Open and Repair.",
    "plain": "الملف التالف بيتصلح بفتح وإصلاح قبل ما تفكر في استرجاع نسخة قديمة.",
   },
   {
    "ar": "(النسخة) الاحتياطية بتنجي في حالة التلف.",
    "en": "The backup is what saves you when a file is damaged.",
    "plain": "النسخة الاحتياطية بتنجي في حالة التلف، بشرط إنها على مكان تاني.",
   },
   {
    "ar": "(الأرشفة) السنوية بتنقل الملفات القديمة لمجلد منفصل.",
    "en": "An annual archive moves old files to their own folder.",
    "plain": "الأرشفة السنوية بتنقل ملفات السنة اللي فاتت لمجلد منفصل، فالمجلد الحالي يفضل خفيف.",
   },
   {
    "ar": "(الأسماء) في الملفات بتتبع قاعدة واحدة زي السنة_الشهر_الموضوع.",
    "en": "File names follow one rule, such as year_month_subject.",
    "plain": "قاعدة واحدة لأسماء الملفات زي السنة_الشهر_الموضوع بتخلي الترتيب منطقي.",
   },
   {
    "ar": "(المجلدات) بتنظم بالمشروع أو السنة مش بالشخص.",
    "en": "Folders organise by project or year, not by person.",
    "plain": "المجلدات بتنظم بالمشروع أو السنة، مش بالشخص، لأن الشخص بيتغير.",
   },
   {
    "ar": "(البحث) بيلاقي الملف أسرع لو الاسم واضح.",
    "en": "Search finds a file faster when the name is clear.",
    "plain": "البحث بيلاقي الملف أسرع لو الاسم واضح، والاسم الغامض بيخليك تدور على الفاضي.",
   },
   {
    "ar": "(النسخ) المتعددة بتتشال بعد الدمج عشان مفيش لبس.",
    "en": "Duplicate copies are removed after merging so nothing is ambiguous.",
    "plain": "النسخ المتعددة بتتشال بعد الدمج، وإلا تفتح النسخة الغلط في يوم من الأيام.",
   },
   {
    "ar": "(المراجعة) الأخيرة على الورق هي اللي بتكشف الأخطاء المطبعية.",
    "en": "The final paper read is what catches the typos.",
    "plain": "المراجعة الأخيرة على الورق هي اللي بتكشف الأخطاء المطبعية اللي الشاشة بتخبيها.",
   },
   {
    "ar": "(التسليم) في الميعاد أهم من الكمال في التفاصيل.",
    "en": "Delivering on time matters more than perfecting the details.",
    "plain": "التسليم في الميعاد أهم من الكمال في التفاصيل، لأن المتأخر مش بيستفيد منه حد.",
   },
   {
    "ar": "(النسخة) اللي بتتسلم لازم تكون اللي اتراجعت.",
    "en": "The copy handed over must be the one that was checked.",
    "plain": "النسخة اللي بتتسلم لازم تكون اللي اتراجعت، مش نسخة اتعدلت بعد المراجعة.",
   },
   {
    "ar": "(الأرشفة) بتوفر وقت كبير لما تحتاج ترجع لشغل قديم.",
    "en": "Archiving saves hours when you need old work again.",
    "plain": "الأرشفة بتوفر وقت كبير لما تحتاج ترجع لشغل قديم، بدل ما تبدأ من الأول.",
   },
   {
    "ar": "(الملف) المفتوح على جهازين بيسبب تعارض، فاتأكد مين شغال.",
    "en": "A file open on two machines conflicts, so check who is working.",
    "plain": "الملف المفتوح على جهازين بيسبب تعارض، فاتأكد مين شغال قبل ما تعدل.",
   },
   {
    "ar": "(التعاون) بيحتاج اتفاق على الأعمدة قبل الشغل.",
    "en": "Co-authoring needs the columns agreed before work starts.",
    "plain": "قبل الشغل الجماعي، اتفقوا على الأعمدة وأسمائها، وإلا كل واحد يضيف عمود من عنده.",
   },
   {
    "ar": "(المراجعة) المشتركة بتحتاج نسخة واحدة معتمدة.",
    "en": "A shared review needs one agreed copy.",
    "plain": "المراجعة المشتركة محتاجة نسخة واحدة معتمدة، مش نسخة على كل جهاز.",
   },
   {
    "ar": "(التغييرات) بتتوثق باسم الشخص والتاريخ.",
    "en": "Changes carry the person's name and the date.",
    "plain": "التغييرات بتتوثق باسم الشخص والتاريخ، فتعرف مين عمل إيه.",
   },
   {
    "ar": "(المسؤولية) واضحة لما كل عمود له مالك.",
    "en": "Ownership is clear when each column has an owner.",
    "plain": "المسؤولية بتبقى واضحة لما كل عمود له مالك معروف.",
   },
   {
    "ar": "(الجودة) بتتحقق بالمراجعة المزدوجة.",
    "en": "Quality comes from a double review.",
    "plain": "الجودة بتتحقق بالمراجعة المزدوجة، واحد يبني وواحد يراجع.",
   },
   {
    "ar": "(السرعة) مش بديل عن الدقة في الأرقام.",
    "en": "Speed is no substitute for accuracy in numbers.",
    "plain": "السرعة مش بديل عن الدقة، لأن رقم غلط بياخد وقت أطول في التصحيح.",
   },
   {
    "ar": "(الملف) الصح بيوفر ساعات، والملف الغلط بيكلف أيام.",
    "en": "The right file saves hours; the wrong one costs days.",
    "plain": "الملف الصح بيوفر ساعات كل شهر، والملف الغلط بيكلف أيام تصحيح.",
   }
  ],
  "basics": [
   {
    "ar": "(الخلية النشطة) هي اللي المؤشر عليها، والكتابة بتروحلها.",
    "en": "The active cell is the one the cursor is on, and typing goes there.",
    "plain": "الخلية النشطة هي اللي المؤشر عليها، وأي كتابة بتروح لها.",
   },
   {
    "ar": "(شريط الصيغة) بيعرض محتوى الخلية، والمعادلة بتظهر كاملة فيه.",
    "en": "The formula bar shows the cell's content, and a formula shows in full there.",
    "plain": "شريط الصيغة بيعرض محتوى الخلية، والمعادلة بتظهر كاملة فيه بدل نتيجتها.",
   },
   {
    "ar": "(مربع الاسم) بيعرض عنوان الخلية، وبتكتب فيه للانتقال السريع.",
    "en": "The Name Box shows the address and accepts a typed jump.",
    "plain": "مربع الاسم بيعرض عنوان الخلية، وبتكتب فيه A1:C10 للانتقال السريع.",
   },
   {
    "ar": "(ورقة العمل) = الشيت، والمصنف = الملف اللي فيه شيتات.",
    "en": "A worksheet is one sheet; a workbook is the file that holds them.",
    "plain": "ورقة العمل هي الشيت، والمصنف هو الملف اللي فيه كل الشيتات.",
   },
   {
    "ar": "(الصف) بيتحدد بالضغط على رقمه، والعمود بحرفه.",
    "en": "A row is selected by its number and a column by its letter.",
    "plain": "الصف بيتحدد بالضغط على رقمه، والعمود بحرفه، والتقاطع بينهم هو الخلية.",
   },
   {
    "ar": "(نطاق) بيتحدد بالسحب أو بكتابة A1:C10 في مربع الاسم.",
    "en": "A range is selected by dragging or by typing A1:C10 in the Name Box.",
    "plain": "النطاق بيتحدد بالسحب أو بكتابة A1:C10 في مربع الاسم، والكتابة أسرع للنطاقات الكبيرة.",
   },
   {
    "ar": "(الخلية) ممكن تحتوي رقم أو نص أو تاريخ أو معادلة، ومش أكتر من نوع.",
    "en": "A cell holds a number, text, a date or a formula, one of them.",
    "plain": "الخلية بتحتوي رقم أو نص أو تاريخ أو معادلة، ونوعها بيحدد إيه اللي ينفع عليها.",
   },
   {
    "ar": "(المحتوى) بيظهر في شريط الصيغة، والقيمة المعروضة ممكن تكون مختلفة.",
    "en": "The content shows in the formula bar, and the displayed value can differ.",
    "plain": "المحتوى اللي في شريط الصيغة ممكن يختلف عن اللي معروض، لأن التنسيق بيغير العرض.",
   },
   {
    "ar": "(تنسيق الخلية) بيغير العرض مش القيمة.",
    "en": "Cell formatting changes the display, not the value.",
    "plain": "تنسيق الخلية بيغير الشكل بس، والقيمة الحقيقية بتفضل زي ما هي.",
   },
   {
    "ar": "(التاريخ) بيتحول لرقم لو غيرت التنسيق لرقم.",
    "en": "A date becomes a number when you switch the format to number.",
    "plain": "لو غيرت تنسيق التاريخ لرقم، هتلاقي رقم زي 45000، وده معناه إن التاريخ متخزن رقم.",
   },
   {
    "ar": "(النص) الطويل بيمتد على الخلية اللي جنبها لو فاضية.",
    "en": "Long text spills into the next cell when that cell is empty.",
    "plain": "النص الطويل بيمتد على الخلية اللي جنبها لو فاضية، ولو فيها حاجة بيتقطع.",
   },
   {
    "ar": "(التفاف النص) من (تنسيق الخلايا) ثم (محاذاة).",
    "en": "Wrap text is in Format Cells then Alignment.",
    "plain": "التفاف النص من تنسيق الخلايا ثم محاذاة بيخلي النص ينزل سطر جديد جوه الخلية.",
   },
   {
    "ar": "(دمج وتوسيط) بيوسع الخلية على كذا عمود، وبيصعّب الفرز.",
    "en": "Merge and Centre spans several columns and makes sorting harder.",
    "plain": "دمج وتوسيط بيوسع الخلية على كذا عمود، وده اللي بيكسر الفرز بعدين.",
   },
   {
    "ar": "(الحدود) بتظهر في الطباعة، والخلفية كذلك.",
    "en": "Borders and fills both print.",
    "plain": "الحدود والخلفية بتظهر في الطباعة، فلو محتاج الشكل على الورق ظبطهم.",
   },
   {
    "ar": "(التعبئة) بالسحب بتنسخ القيمة أو تكمل السلسلة.",
    "en": "Fill by dragging copies the value or continues a series.",
    "plain": "التعبئة بالسحب بتنسخ القيمة، أو بتكمل سلسلة لو الأرقام متتالية.",
   },
   {
    "ar": "(السلسلة) بتتكمل لو الرقمين متتاليين، زي 1 و2.",
    "en": "A series continues when the first two numbers step by one.",
    "plain": "لو كتبت 1 و2 وشديت، السلسلة بتكمل لوحدها، ولو كتبت 1 بس بتتكرر.",
   },
   {
    "ar": "(التعبئة) بتكمل الشهور والأيام لو كتبت واحد وشديت.",
    "en": "Fill continues months and weekdays from one entry.",
    "plain": "الشهور والأيام بتتكمل لو كتبت واحد وشديت، لأن Excel عارف ترتيبها.",
   },
   {
    "ar": "(مقبض التعبئة) هو المربع الصغير في زاوية الخلية.",
    "en": "The fill handle is the small square at the cell's corner.",
    "plain": "مقبض التعبئة هو المربع الصغير في زاوية الخلية، ومنه بتسحب.",
   },
   {
    "ar": "(النسخ) بالسحب بيسأل لو عايز تنسخ أو تكمل السلسلة.",
    "en": "Dragging asks whether to copy or continue the series.",
    "plain": "لما تسحب، Excel بيسألك تنسخ ولا تكمل سلسلة، وده بيتحدد من الأرقام اللي كتبتها.",
   },
   {
    "ar": "(Alt) مع السحب بيفتح خيارات التعبئة.",
    "en": "Alt while dragging opens the fill options.",
    "plain": "Alt مع السحب بيفتح خيارات التعبئة، فتقدر تختار التعبئة بس من غير تنسيق.",
   },
   {
    "ar": "(الحذف) بـ Delete بيمسح المحتوى ويسيب التنسيق.",
    "en": "Delete clears the content and keeps the formatting.",
    "plain": "Delete بيمسح المحتوى ويسيب التنسيق، فلو عايز تشيل اللون كمان استخدم مسح الكل.",
   },
   {
    "ar": "(مسح الكل) بيمسح المحتوى والتنسيق والتعليقات.",
    "en": "Clear All removes content, formatting and comments.",
    "plain": "مسح الكل بيمسح المحتوى والتنسيق والتعليقات، والخلي ترجع زي ما كانت.",
   },
   {
    "ar": "(إدراج صف) بيدفع اللي تحته لتحت.",
    "en": "Inserting a row pushes what is below it down.",
    "plain": "إدراج صف بيدفع اللي تحته لتحت، والمعادلات بتتظبط على الصفوف الجديدة.",
   },
   {
    "ar": "(حذف صف) بيقرب اللي تحته لفوق.",
    "en": "Deleting a row pulls what is below it up.",
    "plain": "حذف صف بيقرّب اللي تحته لفوق، وخد بالك من المعادلات اللي بتشاور عليه.",
   },
   {
    "ar": "(إدراج عمود) بيدفع اللي على اليمين.",
    "en": "Inserting a column pushes what is to the right.",
    "plain": "إدراج عمود بيدفع اللي على اليمين، والمراجع في المعادلات بتتحدث.",
   },
   {
    "ar": "(اختصار الإدراج) بـ Ctrl+Shift+= لإدراج خلايا.",
    "en": "Ctrl+Shift+= inserts cells.",
    "plain": "Ctrl+Shift+= بيدرج خلايا، وExcel بيسألك تنزل الموجود لتحت ولا لليمين.",
   },
   {
    "ar": "(اختصار الحذف) بـ Ctrl+- لحذف خلايا.",
    "en": "Ctrl+- deletes cells.",
    "plain": "Ctrl+- بيحذف خلايا، وExcel بيسألك اللي جنبها يطلع لفوق ولا لشمال.",
   },
   {
    "ar": "(نسخ الشيت) بالسحب مع Ctrl.",
    "en": "Copying a sheet is a drag with Ctrl.",
    "plain": "نسخ الشيت بالسحب مع Ctrl بيعمل نسخة كاملة، وبتقدر تسميها باسم تاني.",
   },
   {
    "ar": "(نقل الشيت) بالسحب في التبويبات.",
    "en": "Sheets move by dragging their tabs.",
    "plain": "نقل الشيت بالسحب بين التبويبات بيغير ترتيبه، وده بيفرق في المعادلات اللي بتشاور بالاسم.",
   },
   {
    "ar": "(تبويب الشيت) بيتلون من (لون التبويب).",
    "en": "A sheet tab takes a colour from Tab Color.",
    "plain": "لون التبويب من لون التبويب بيساعدك تميز الشيتات، زي أحمر للمهم.",
   },
   {
    "ar": "(إخفاء الشيت) من (الشيت) ثم (إخفاء).",
    "en": "Hide a sheet from the Sheet menu.",
    "plain": "إخفاء الشيت من الشيت ثم إخفاء بيشيله من الشريط، والبيانات لسه في الملف.",
   },
   {
    "ar": "(حماية الشيت) بتمنع التعديل وبتسمح بالقراءة.",
    "en": "Protecting a sheet blocks edits and allows reading.",
    "plain": "حماية الشيت بتمنع التعديل وبتسمح بالقراءة، فالملف يتفتح لكن محدش يغير.",
   },
   {
    "ar": "(النافذة) ممكن تتقسم لعرض جزء ثابت.",
    "en": "The window can split to keep part of the sheet in view.",
    "plain": "تقسيم النافذة بيوريك جزء ثابت وانت بتنزل في جزء تاني، وده بيفيد في الجداول الطويلة.",
   },
   {
    "ar": "(التكبير) بيتم من شريط الحالة أو بـ Ctrl+عجلة الماوس.",
    "en": "Zoom is on the status bar or with Ctrl+wheel.",
    "plain": "التكبير من شريط الحالة أو بـ Ctrl مع عجلة الماوس، فتشوف الشيت قريب أو بعيد.",
   },
   {
    "ar": "(شريط الحالة) بيوري المجموع والمتوسط للخلايا المحددة.",
    "en": "The status bar shows the sum and average of the selection.",
    "plain": "وانت محدد نطاق، شريط الحالة بيحسب المجموع والمتوسط من غير ما تكتب معادلة.",
   },
   {
    "ar": "(التحديد) بالسهم مع Shift بيمدد النطاق.",
    "en": "Shift with the arrow keys extends the selection.",
    "plain": "لو دايس Shift وانت بتنقل بالسهم، التحديد بيتمدد لحد ما تسيب.",
   },
   {
    "ar": "(الانتقال) لآخر خلية مستخدمة بـ Ctrl+End.",
    "en": "Ctrl+End jumps to the last used cell.",
    "plain": "Ctrl+End بينقلك لآخر خلية مستخدمة، وده أسرع من النزول بالإيد.",
   },
   {
    "ar": "(الصفوف المخفية) بتظهر مع (تحديد الكل) ثم (إظهار).",
    "en": "Hidden rows return with Select All then Unhide.",
    "plain": "الصفوف المخفية بترجع لما تحدد الكل وتختار إظهار، وإلا مش هتلاقيها.",
   },
   {
    "ar": "(العمود المخفي) بيتظهر من (تنسيق) ثم (إظهار).",
    "en": "A hidden column returns from Format then Unhide.",
    "plain": "العمود المخفي بيترجع من تنسيق ثم إظهار، وبيرجع كله مش جزء منه.",
   },
   {
    "ar": "(العرض التلقائي) للعمود بالدبل كليك على حدوده.",
    "en": "Double-clicking the column edge autofits the width.",
    "plain": "دبل كليك على حد العمود بيخلي العرض على قد أوسع نص فيه.",
   },
   {
    "ar": "(الارتفاع التلقائي) للصف من (تنسيق) ثم (ارتفاع تلقائي).",
    "en": "Row height autofits from Format then AutoFit.",
    "plain": "ارتفاع تلقائي بيظبط ارتفاع الصف على قد النص اللي فيه.",
   },
   {
    "ar": "(الخلايا) اللي فيها خطأ بتظهر بمثلث أخضر في الزاوية.",
    "en": "Cells with a problem show a green triangle in the corner.",
    "plain": "لو الأرقام مكتوبة نص، العرض التلقائي بيبان صغير أو غريب، فاتأكد من نوع البيانات الأول.",
   }
  ]
 },
 "powerpoint": {
  "shortcuts": [
   {
    "ar": "Ctrl+N بيبدأ عرض جديد.",
    "en": "Ctrl+N starts a new presentation.",
    "plain": "Ctrl+N بيفتح عرض جديد من الصفر، ولو عايز تبدأ من قالب استخدم ملف ثم جديد.",
   },
   {
    "ar": "Ctrl+M بيضيف شريحة جديدة بعد الشريحة الحالية.",
    "en": "Ctrl+M adds a new slide after the current one.",
    "plain": "Ctrl+M بيضيف شريحة بعد الشريحة اللي انت واقف عليها، مش في آخر العرض.",
   },
   {
    "ar": "Ctrl+D بينسخ الشريحة المحددة.",
    "en": "Ctrl+D duplicates the selected slide.",
    "plain": "Ctrl+D بينسخ الشريحة المحددة بكل اللي فيها، وده أسرع من نسخ ولزق.",
   },
   {
    "ar": "Ctrl+S بيحفظ، وF12 (حفظ باسم).",
    "en": "Ctrl+S saves, and F12 opens Save As.",
    "plain": "Ctrl+S بيحفظ في نفس الملف، وF12 بيعمل نسخة جديدة باسم تختاره.",
   },
   {
    "ar": "Ctrl+P بيطبع، وCtrl+F2 معاينة الطباعة.",
    "en": "Ctrl+P prints, and Ctrl+F2 opens print preview.",
    "plain": "Ctrl+P بيطبع العرض، وCtrl+F2 بيعرض المعاينة قبل ما الورق يطلع.",
   },
   {
    "ar": "Ctrl+Z يرجّع، وCtrl+Y يرجّع الخطوة.",
    "en": "Ctrl+Z undoes, and Ctrl+Y redoes.",
    "plain": "Ctrl+Z بيرجع خطوة لورا، وCtrl+Y بيرجع اللي اتشال بالغلط.",
   },
   {
    "ar": "Ctrl+C وCtrl+V ينسخوا ويلزقوا، وCtrl+X يقص.",
    "en": "Ctrl+C and Ctrl+V copy and paste, and Ctrl+X cuts.",
    "plain": "Ctrl+C وCtrl+V بينسخوا ويلزقوا، وCtrl+X بيقص العنصر من مكانه.",
   },
   {
    "ar": "Ctrl+F يفتح البحث في النص.",
    "en": "Ctrl+F opens the search in the text.",
    "plain": "Ctrl+F بيفتح البحث جوه النص، وده أسرع من تدور بعينك في الشرائح.",
   },
   {
    "ar": "Ctrl+H بيستبدل نص بنص.",
    "en": "Ctrl+H replaces text with text.",
    "plain": "Ctrl+H بيستبدل كلمة بكلمة في العرض كله، زي تغيير اسم الشركة.",
   },
   {
    "ar": "Ctrl+A بيحدد كل العناصر في الشريحة، ومرة تانية كل الشرائح في الجزء الجانبي.",
    "en": "Ctrl+A selects every object on the slide, and in the pane every slide.",
    "plain": "Ctrl+A مرة بيحدد عناصر الشريحة، ومرة تانية بيحدد كل الشرائح في الجزء الجانبي.",
   },
   {
    "ar": "F5 بيبدأ العرض من الأول.",
    "en": "F5 starts the show from the beginning.",
    "plain": "F5 بيبدأ العرض من الشريحة الأولى مهما كنت واقف فين.",
   },
   {
    "ar": "Shift+F5 بيبدأ العرض من الشريحة الحالية.",
    "en": "Shift+F5 starts the show from the current slide.",
    "plain": "Shift+F5 بيبدأ من الشريحة اللي انت واقف عليها، وده بيفيد وانت بتجرب.",
   },
   {
    "ar": "Alt+F5 بيبدأ عرض الحاضر (Presenter View).",
    "en": "Alt+F5 starts Presenter View.",
    "plain": "Alt+F5 بيفتح عرض الحاضر، فتشوف الملاحظات وانت بتعرض.",
   },
   {
    "ar": "Esc بيوقف العرض.",
    "en": "Esc stops the show.",
    "plain": "Esc بيوقف العرض ويرجعك لشاشة التحرير.",
   },
   {
    "ar": "B بيخلي الشاشة سوداء أثناء العرض، ونفس المفتاح بيرجّعها.",
    "en": "B blacks the screen during a show, and the same key brings it back.",
    "plain": "لو حد سأل سؤال، B بتخلي الشاشة سودا وتسمع، ونفس المفتاح بيرجع الشريحة.",
   },
   {
    "ar": "W بيخلي الشاشة بيضاء أثناء العرض.",
    "en": "W whites the screen during a show.",
    "plain": "W بتخلي الشاشة بيضا، وده أنسب لو القاعة مضيئة والعرض مش مهم دلوقتي.",
   },
   {
    "ar": "رقم ثم Enter بينط لشريحة برقمها أثناء العرض.",
    "en": "Type a number then Enter to jump to that slide during a show.",
    "plain": "وانت بتعرض، اكتب رقم الشريحة ودوس Enter وتروح لها على طول.",
   },
   {
    "ar": "Ctrl+L بيبدأ العرض من الشريحة الحالية في وضع الليزر.",
    "en": "Ctrl+L turns the pointer into a laser during a show.",
    "plain": "Ctrl+L بيبدأ العرض بمؤشر ليزر جاهز بدل السهم.",
   },
   {
    "ar": "Ctrl+P بيحوّل المؤشر لقلم أثناء العرض، وCtrl+A لسهم.",
    "en": "Ctrl+P turns the pointer into a pen during a show, and Ctrl+A back to an arrow.",
    "plain": "Ctrl+P بيحول المؤشر لقلم ترسم بيه، وCtrl+A بيرجعه سهم.",
   },
   {
    "ar": "Ctrl+E بيمسح الرسم بالقلم أثناء العرض.",
    "en": "Ctrl+E erases the pen marks during a show.",
    "plain": "Ctrl+E بيمسح كل اللي رسمته بالقلم في الشريحة.",
   },
   {
    "ar": "Ctrl+T بيفتح شاشة الخط أثناء العرض.",
    "en": "Ctrl+T opens the font dialog during a show.",
    "plain": "Ctrl+T بيفتح شاشة الخط وانت بتعرض، فتكبر النص لو القاعة كبيرة.",
   },
   {
    "ar": "Ctrl+Shift+F5 بيفتح (عرض شرائح مخصص).",
    "en": "Ctrl+Shift+F5 opens a custom slide show.",
    "plain": "Ctrl+Shift+F5 بيفتح عرض شرائح مخصص، فتعرض مجموعة معينة مش الكل.",
   },
   {
    "ar": "Ctrl+K بيحط رابط على النص أو الشكل المحدد.",
    "en": "Ctrl+K puts a link on the selected text or shape.",
    "plain": "Ctrl+K بيحط رابط على النص أو الشكل، لموقع أو ملف أو شريحة.",
   },
   {
    "ar": "Ctrl+Shift+C بينسخ التنسيق، وCtrl+Shift+V بيلزقه.",
    "en": "Ctrl+Shift+C copies formatting, and Ctrl+Shift+V applies it.",
    "plain": "Ctrl+Shift+C بينسخ التنسيق لوحده، وCtrl+Shift+V بيلزقه على عنصر تاني.",
   },
   {
    "ar": "Ctrl+Shift+G بيجمّع العناصر المحددة، وCtrl+Shift+H بيفكها.",
    "en": "Ctrl+Shift+G groups the selection, and Ctrl+Shift+H ungroups it.",
    "plain": "Ctrl+Shift+G بيجمع العناصر المحددة عشان تتحرك مع بعض، وCtrl+Shift+H بيفكها.",
   },
   {
    "ar": "Ctrl+G بيفتح (ترتيب) لترتيب العناصر للأمام والخلف.",
    "en": "Ctrl+G opens Arrange to move objects forward and back.",
    "plain": "Ctrl+G بيفتح ترتيب العناصر، فتبعت الشكل لقدام أو لورا.",
   },
   {
    "ar": "Alt+Shift+السهم لفوق أو لتحت بينقل الشريحة في الترتيب.",
    "en": "Alt+Shift+Up or Down moves the slide in the order.",
    "plain": "Alt+Shift مع السهم بينقل الشريحة فوق أو تحت في الترتيب.",
   },
   {
    "ar": "Ctrl+Shift+D بيضيف شريحة بنفس تنسيق الشريحة الحالية.",
    "en": "Ctrl+Shift+D adds a slide with the current slide's layout.",
    "plain": "Ctrl+Shift+D بيضيف شريحة جديدة بنفس تنسيق اللي انت فيها.",
   },
   {
    "ar": "Tab بينقل بين العناصر في الشريحة، وShift+Tab بيرجّع.",
    "en": "Tab moves between objects on a slide, and Shift+Tab goes back.",
    "plain": "Tab بينقل بين عناصر الشريحة، وShift+Tab بيرجع للورا.",
   },
   {
    "ar": "Enter بيدخل جوه العنصر المحدد لتعديل النص.",
    "en": "Enter goes inside the selected object to edit its text.",
    "plain": "Enter بيدخلك جوه العنصر المحدد عشان تعدل النص اللي فيه.",
   },
   {
    "ar": "F2 بيدخل جوه العنصر المحدد زي Enter.",
    "en": "F2 goes inside the selected object, like Enter.",
    "plain": "F2 بيعمل نفس شغل Enter، بيدخلك جوه العنصر للتحرير.",
   },
   {
    "ar": "Ctrl+Enter بينقل للعنصر اللي بعده في نفس الشريحة.",
    "en": "Ctrl+Enter moves to the next placeholder on the slide.",
    "plain": "Ctrl+Enter بينقلك للعنصر اللي بعده في نفس الشريحة من غير ما تسيب الكيبورد.",
   },
   {
    "ar": "Ctrl+Shift+Enter بينقل لآخر عنصر في الشريحة.",
    "en": "Ctrl+Shift+Enter moves to the last placeholder on the slide.",
    "plain": "Ctrl+Shift+Enter بينقلك لآخر عنصر في الشريحة على طول.",
   },
   {
    "ar": "Ctrl+Space بيمسح التنسيق اليدوي من النص المحدد.",
    "en": "Ctrl+Space clears manual formatting from the selection.",
    "plain": "Ctrl+Space بيمسح التنسيق اليدوي ويرجّع النص لشكل التخطيط.",
   },
   {
    "ar": "Ctrl+Shift+> بيكبّر الخط، وCtrl+Shift+< بيصغّره.",
    "en": "Ctrl+Shift+> grows the font, and Ctrl+Shift+< shrinks it.",
    "plain": "Ctrl+Shift+> بيكبر الخط درجة، وCtrl+Shift+< بيصغّره درجة.",
   },
   {
    "ar": "Ctrl+B وCtrl+I وCtrl+U للتنسيق الغامق والمائل والتحته خط.",
    "en": "Ctrl+B, Ctrl+I and Ctrl+U apply bold, italic and underline.",
    "plain": "Ctrl+B بيغمّق، وCtrl+I بيميل، وCtrl+U بيحط خط تحت، والتلاتة بينفعوا مع بعض على نفس النص.",
   },
   {
    "ar": "Ctrl+E بيوسّط النص، وCtrl+L وCtrl+R للشمال واليمين.",
    "en": "Ctrl+E centres text, Ctrl+L aligns left, Ctrl+R aligns right.",
    "plain": "Ctrl+E بيوسّط النص، وCtrl+L وCtrl+R بيحطوه على الشمال أو اليمين.",
   },
   {
    "ar": "Ctrl+J بيضبط النص من الناحيتين.",
    "en": "Ctrl+J justifies the text.",
    "plain": "Ctrl+J بيضبط النص من الناحيتين، وده مناسب للنصوص الطويلة.",
   },
   {
    "ar": "Ctrl+Shift+8 بيوري علامات التنسيق.",
    "en": "Ctrl+Shift+8 shows formatting marks.",
    "plain": "Ctrl+Shift+8 بيوري علامات التنسيق، فتعرف فين المسافات والفقرات.",
   },
   {
    "ar": "Ctrl+F1 بيخفي أو يظهر الشريط العلوي.",
    "en": "Ctrl+F1 hides or shows the ribbon.",
    "plain": "Ctrl+F1 بيخفي الشريط العلوي عشان تكسب مساحة للشريحة.",
   },
   {
    "ar": "Alt+Q بيفتح (قول لي) للوصول لأي أمر بالاسم.",
    "en": "Alt+Q opens Tell Me to reach any command by name.",
    "plain": "Alt+Q بيفتح قول لي، وبتكتب اسم الأمر وتوصله من غير ما تدور في التبويبات.",
   },
   {
    "ar": "F7 بيدقق الإملاء والنحو.",
    "en": "F7 runs the spelling and grammar check.",
    "plain": "F7 بيدقق الإملاء والنحو ويوري الأخطاء في الشريحة.",
   },
   {
    "ar": "Ctrl+Shift+; بيفتح (محرر المعادلات) في بعض النسخ، والأسهل Alt+=.",
    "en": "Alt+= opens the equation editor.",
    "plain": "Alt+= بيفتح محرر المعادلات، وده أسرع من الاختصار الطويل.",
   },
   {
    "ar": "Ctrl+Shift+Alt+M بيضيف تعليق.",
    "en": "Ctrl+Shift+Alt+M adds a comment.",
    "plain": "Ctrl+Shift+Alt+M بيضيف تعليق للمراجعة، وده مش بيتطبع مع الشريحة.",
   },
   {
    "ar": "Ctrl+Shift+E بيفتح (تنسيق الخلفية) للشريحة.",
    "en": "Ctrl+Shift+E opens the slide background formatting.",
    "plain": "Ctrl+Shift+E بيفتح تنسيق الخلفية، فتغير لون الشريحة أو تحط صورة.",
   },
   {
    "ar": "Ctrl+Shift+V بيلزق النص من غير تنسيقه.",
    "en": "Ctrl+Shift+V pastes text without its formatting.",
    "plain": "Ctrl+Shift+V بيلزق النص من غير تنسيقه، فالشكل يبقى شكل العرض.",
   },
   {
    "ar": "Ctrl+Alt+M بيدخل تعليق جوه النص في بعض النسخ.",
    "en": "Ctrl+Alt+M inserts a comment inside the text in some versions.",
    "plain": "Ctrl+Alt+M بيدخل تعليق جوه النص في بعض النسخ، والنتيجة زي التعليق العادي.",
   },
   {
    "ar": "Ctrl+Alt+Shift+O بيفتح (مخطط تفصيلي) في بعض النسخ.",
    "en": "Ctrl+Alt+Shift+O opens the outline in some versions.",
    "plain": "Ctrl+Alt+Shift+O بيفتح المخطط التفصيلي، فتكتب النص كله في مكان واحد.",
   },
   {
    "ar": "Ctrl+Shift+Tab بينقل بين علامات تبويب الشريط.",
    "en": "Ctrl+Shift+Tab moves between ribbon tabs.",
    "plain": "Ctrl+Shift+Tab بينقل بين علامات تبويب الشريط العلوي.",
   },
   {
    "ar": "F6 بينقل التركيز بين أجزاء النافذة.",
    "en": "F6 moves focus between parts of the window.",
    "plain": "F6 بينقل التركيز بين أجزاء النافذة، زي الجزء الجانبي والشريحة.",
   },
   {
    "ar": "Shift+F3 بيغير حالة الأحرف في النص المحدد.",
    "en": "Shift+F3 changes the case of the selection.",
    "plain": "Shift+F3 بيغير حالة الحروف، من صغير لكبير أو أول حرف كبير.",
   },
   {
    "ar": "Ctrl+Shift+W بيعمل تحته خط للنص بس من غير المسافات.",
    "en": "Ctrl+Shift+W underlines words only, not the spaces.",
    "plain": "Ctrl+Shift+W بيعمل تحته خط للنص بس، من غير المسافات اللي بين الكلمات.",
   },
   {
    "ar": "Ctrl+= وCtrl+Shift+= للخط السفلي والعلوي.",
    "en": "Ctrl+= and Ctrl+Shift+= give subscript and superscript.",
    "plain": "Ctrl+= بيحط النص سفلي، وCtrl+Shift+= بيحطه علوي، زي في المعادلات.",
   },
   {
    "ar": "Ctrl+D في وضع العرض بيقفل القلم مش بينسخ شريحة.",
    "en": "Ctrl+D during a show does not duplicate; the slide pane shortcut is for editing.",
    "plain": "في وضع العرض Ctrl+D بيقفل القلم، مش بينسخ شريحة زي وضع التحرير.",
   },
   {
    "ar": "Ctrl+Shift+F بيفتح شاشة الخط في الشريحة.",
    "en": "Ctrl+Shift+F opens the Font dialog on the slide.",
    "plain": "Ctrl+Shift+F بيفتح شاشة الخط، فتغير النوع والحجم في مكان واحد.",
   },
   {
    "ar": "Alt+F10 بيفتح جزء التحديد لاختيار العناصر.",
    "en": "Alt+F10 opens the Selection pane to pick objects.",
    "plain": "Alt+F10 بيفتح جزء التحديد، فتختار عنصر مخفي ورا عنصر تاني.",
   },
   {
    "ar": "Ctrl+Shift+Alt+P بيثبت موضع شريط الأدوات السريع.",
    "en": "Ctrl+Shift+Alt+P pins the Quick Access Toolbar.",
    "plain": "Ctrl+Shift+Alt+P بيثبت موضع شريط الأدوات السريع، فمش بيتحرك بالغلط.",
   },
   {
    "ar": "Ctrl+Shift+Alt+E بيفتح محرر المعادلات في بعض النسخ.",
    "en": "Ctrl+Shift+Alt+E opens the equation editor in some versions.",
    "plain": "Ctrl+Shift+Alt+E بيفتح محرر المعادلات في بعض النسخ، والنتيجة زي Alt+=.",
   },
   {
    "ar": "F10 بيروح لقائمة الشريط، والأسهم بينقلوا.",
    "en": "F10 goes to the ribbon and the arrows move inside it.",
    "plain": "F10 بيروح لقائمة الشريط، وبعدها تتنقل بالأسهم.",
   },
   {
    "ar": "Alt+F4 بيقفل البرنامج، وCtrl+F4 بيقفل العرض.",
    "en": "Alt+F4 closes the program, and Ctrl+F4 closes the presentation.",
    "plain": "Alt+F4 بيقفل البرنامج، وCtrl+F4 بيقفل العرض اللي فاتحه بس.",
   }
  ],
  "rules": [
   {
    "ar": "(تخطيط الشريحة) هو اللي بيحدد أماكن العناصر، و(إعادة تعيين) بترجّع الشريحة للتخطيط.",
    "en": "Slide Layout places the placeholders, and Reset puts the slide back to that layout.",
    "plain": "تخطيط الشريحة بيحدد أماكن العناصر، وإعادة تعيين بترجّع الشريحة للتخطيط بعد ما سحبت بإيدك.",
   },
   {
    "ar": "(النسخة الرئيسية) بتمسك الخط والألوان لكل الشرائح: عدّل فيها مرة بدل كل شريحة.",
    "en": "The Slide Master holds the font and colours for every slide: change it once instead of slide by slide.",
    "plain": "النسخة الرئيسية بتمسك الخط والألوان لكل الشرائح، فتعدل مرة واحدة بدل كل شريحة.",
   },
   {
    "ar": "(نمط التنسيق) في الجزء الجانبي بيعيد استخدام شكل عنصر جاهز.",
    "en": "The format painter in the pane reuses a ready-made look.",
    "plain": "نمط التنسيق بيعيد استخدام شكل عنصر جاهز، فالشكل يبقى موحد في العرض.",
   },
   {
    "ar": "(محاذاة) العناصر من (تنسيق) ثم (محاذاة) بتمنع الأشكال اللي مش مظبوطة.",
    "en": "Align on the Format tab stops shapes sitting crooked.",
    "plain": "محاذاة العناصر بتمنع الأشكال اللي مش مظبوطة، وبتختار الشريحة كمرجع.",
   },
   {
    "ar": "(توزيع أفقي) بيساوي المسافات بين العناصر، وده أسرع من السحب بالإيد.",
    "en": "Distribute Horizontally equalises the gaps, faster than dragging by hand.",
    "plain": "توزيع أفقي بيساوي المسافات بين العناصر، وده أدق من السحب بالإيد.",
   },
   {
    "ar": "(شبكة) و(دليل) بيظهروا من (عرض) وبيساعدوا في الترتيب.",
    "en": "Gridlines and Guides on the View tab help with alignment.",
    "plain": "الشبكة والأدلة بتظهر من عرض وبتساعدك تحط العناصر على خط واحد.",
   },
   {
    "ar": "(تكبير) بـ Ctrl+عجلة الماوس بيغيّر حجم العرض مش حجم النص.",
    "en": "Ctrl+wheel zooms the view, not the text.",
    "plain": "Ctrl مع عجلة الماوس بيغير حجم العرض بس، مش حجم النص.",
   },
   {
    "ar": "(ملاحظات المتحدث) بتتحفظ مع الشريحة وبتطلع في عرض الحاضر.",
    "en": "Speaker notes are saved with the slide and show in Presenter View.",
    "plain": "ملاحظات المتحدث بتتحفظ مع الشريحة وبتظهر لك في عرض الحاضر.",
   },
   {
    "ar": "(تسجيل العرض) بيحفظ الصوت والتوقيت لكل شريحة.",
    "en": "Record Slide Show saves narration and timing per slide.",
    "plain": "تسجيل العرض بيحفظ الصوت والتوقيت، فتطلع فيديو من غير مونتاج.",
   },
   {
    "ar": "(الانتقالات) للشريحة، و(الحركات) للعناصر جواها؛ الاتنين مش نفس الحاجة.",
    "en": "Transitions are for slides, animations for the objects on them; they are not the same thing.",
    "plain": "الانتقال بين الشرائح حاجة، والحركة جوه الشريحة حاجة تانية، ومتخلطهمش.",
   },
   {
    "ar": "(انتقال) على كل الشرائح بيبان احترافي، و(عشوائي) بيبان غير منظم.",
    "en": "One transition across all slides reads as care; random ones read as noise.",
    "plain": "انتقال واحد على كل الشرائح بيبان منظم، والعشوائي بيبان مش متخطط.",
   },
   {
    "ar": "(مدة) الانتقال الطويلة بتضايق، والنصف ثانية عادة كافية.",
    "en": "A long transition annoys; half a second is usually enough.",
    "plain": "مدة الانتقال الطويلة بتضايق الجمهور، والنصف ثانية عادة كافية.",
   },
   {
    "ar": "(بدء الحركة عند النقر) هو الافتراضي، و(مع السابق) بيمشي مع العنصر اللي قبله.",
    "en": "Animations start on click by default; With Previous runs alongside the one before.",
    "plain": "بدء الحركة عند النقر بيخليك تتحكم في الإيقاع، ومع السابق بيمشي لوحده.",
   },
   {
    "ar": "(جزء النص) مش بيتحرك زي الشكل؛ لازم تحدد السطر أو الكلمة الأول.",
    "en": "A text paragraph does not animate like a shape: select the line or word first.",
    "plain": "لو عايز تحرك سطر جوه مربع نص، حدد السطر الأول، لأن المربع بيتحرك كله.",
   },
   {
    "ar": "(خيارات التأثير) بتحدد اتجاه دخول الحركة.",
    "en": "Effect Options set the direction an animation enters from.",
    "plain": "خيارات التأثير بتحدد الحركة تيجي من فوق ولا من تحت ولا من الجنب.",
   },
   {
    "ar": "(جزء الحركة) في الجزء الجانبي بيوريك ترتيب الحركات وبتشيل وتنقل.",
    "en": "The Animation Pane shows the order, and lets you delete and reorder.",
    "plain": "جزء الحركة بيوريك ترتيب الحركات، وبتشيل وتنقل من هناك.",
   },
   {
    "ar": "(إعادة ترتيب) الحركة من الجزء الجانبي بالسحب مش من الشريحة.",
    "en": "Reorder animations by dragging in the pane, not on the slide.",
    "plain": "ترتيب الحركة بيتعمل بالسحب في الجزء الجانبي، مش من الشريحة نفسها.",
   },
   {
    "ar": "(نص بديل) لكل صورة ضروري لقارئ الشاشة، ومن (تنسيق الصورة) ثم (نص بديل).",
    "en": "Alt text on every picture matters for screen readers; it lives in Picture Format, Alt Text.",
    "plain": "النص البديل لكل صورة ضروري، وإلا قارئ الشاشة بيقول صورة من غير وصف.",
   },
   {
    "ar": "(ترتيب القراءة) في (تسهيل الوصول) بيحدد الترتيب اللي قارئ الشاشة بيمشي بيه.",
    "en": "Reading Order in Accessibility sets the order a screen reader follows.",
    "plain": "ترتيب القراءة بيحدد الترتيب اللي قارئ الشاشة بيمشي بيه، ومش بالضرورة ترتيب الشكل.",
   },
   {
    "ar": "(فحص التسهيل) بيلاقي الصور اللي من غير نص بديل والعناوين الناقصة.",
    "en": "The Accessibility Checker finds pictures without alt text and missing titles.",
    "plain": "فحص التسهيل بيلاقي الصور اللي من غير وصف والعناوين الناقصة قبل ما تعرض.",
   },
   {
    "ar": "(الشرائح المخفية) بـ (إخفاء الشريحة) مش بتتشال من الملف، مش هتتعرض في العرض بس.",
    "en": "Hide Slide does not delete the slide; it just skips it in the show.",
    "plain": "الشريحة المخفية لسه في الملف، بس مش هتتعرض في العرض العادي.",
   },
   {
    "ar": "(عرض مخصص) بيختار مجموعة شرائح لعرض معين من نفس الملف.",
    "en": "A custom show picks a set of slides for a particular audience from the same file.",
    "plain": "العرض المخصص بيجمع شرائح معينة من نفس الملف لعرض مختلف.",
   },
   {
    "ar": "(الوقت التلقائي) من (انتقالات) ثم (بعد) بينقل الشريحة لوحده.",
    "en": "Timing under Transitions advances the slide on its own.",
    "plain": "الوقت التلقائي بينقل الشريحة لوحده، وده مفيد في عرض بيتعرض في معرض.",
   },
   {
    "ar": "(تكرار العرض) بـ (إعداد عرض الشرائح) بيفضل يدور لحد ما توقف.",
    "en": "Loop continuously under Slide Show Setup keeps running until you stop.",
    "plain": "تكرار العرض بيخلي العرض يدور لوحده لحد ما حد يوقفه.",
   },
   {
    "ar": "(عرض الحاضر) بيوريك الملاحظات والشريحة اللي جاية.",
    "en": "Presenter View shows your notes and the next slide.",
    "plain": "عرض الحاضر بيوريك الملاحظات والشريحة الجاية، فالجمهور بيشوف الشريحة بس.",
   },
   {
    "ar": "(الشاشة الممتدة) ضرورية لعرض الحاضر على جهازين.",
    "en": "Extended display is needed for Presenter View across two screens.",
    "plain": "الشاشة الممتدة ضرورية لعرض الحاضر على جهازين، وإلا الاتنين هيشوفوا نفس الحاجة.",
   },
   {
    "ar": "(تصدير) ثم (فيديو) بيعمل ملف فيديو بالمواقيت والتعليق.",
    "en": "Export to Video makes a video with the timings and narration.",
    "plain": "تصدير فيديو بيعمل ملف بالمواقيت والتعليق، وبيتشغل من غير PowerPoint.",
   },
   {
    "ar": "(حفظ كـ PDF) بيحافظ على الشكل، و(طباعة) ثم (شرائح) بيطلع كل شريحة في صفحة.",
    "en": "Save as PDF keeps the layout, and printing slides puts one per page.",
    "plain": "حفظ كـ PDF بيثبت الشكل، والطباعة كشرائح بتطلع كل شريحة في صفحة.",
   },
   {
    "ar": "(طباعة) ثم (مذكرات) بتطبع الشرائح مع الملاحظات.",
    "en": "Print Notes Pages puts each slide with its notes.",
    "plain": "طباعة المذكرات بتطلع الشرائح مع الملاحظات، وده أنفع للمراجعة.",
   },
   {
    "ar": "(دمج المراسلات) في PowerPoint مش موجود؛ الأسماء بتتحط يدوي أو بـ Excel.",
    "en": "There is no mail merge in PowerPoint; names come from Excel or by hand.",
    "plain": "دمج المراسلات مش في PowerPoint، فالأسماء بتتحط بإيدك أو بجدول من Excel.",
   },
   {
    "ar": "(قص الصورة) بيمسح الأجزاء برة الإطار، و(ضغط) بيصغّر الحجم بس.",
    "en": "Crop removes what is outside the frame; Compress only shrinks the file.",
    "plain": "القص بيمسح الأجزاء اللي برة الإطار، والضغط بيصغّر الحجم ويسيب الصورة كاملة.",
   },
   {
    "ar": "(إزالة الخلفية) في (تنسيق الصورة) بتشيل الخلفية من غير برنامج خارجي.",
    "en": "Remove Background in Picture Format drops the background without another program.",
    "plain": "إزالة الخلفية بتشيل الخلفية من جوه PowerPoint، ومش محتاج برنامج صور.",
   },
   {
    "ar": "(تنسيق الخلفية) بيخلي الصورة خلفية للشريحة، و(تنسيق الصورة) بيحطها كشكل.",
    "en": "Format Background puts an image behind the slide; inserting a picture makes it an object.",
    "plain": "تنسيق الخلفية بيحط الصورة ورا كل حاجة، وتنسيق الصورة بيحطها كشكل تقدر تحركه.",
   },
   {
    "ar": "(شعار) على كل الشرائح يتحط في (النسخة الرئيسية) مش شريحة شريحة.",
    "en": "A logo on every slide goes in the Slide Master, not slide by slide.",
    "plain": "الشعار على كل الشرائح بيتحط في النسخة الرئيسية، فمش محتاج تحطه شريحة شريحة.",
   },
   {
    "ar": "(التنسيق السريع) بيعمل الشكل جاهز، و(تنسيق الشكل) بيظبط التفاصيل.",
    "en": "Quick Styles give a ready look, and Format Shape tunes the details.",
    "plain": "التنسيق السريع بيدي شكل جاهز، وتنسيق الشكل بيخليك تظبط التفاصيل بإيدك.",
   },
   {
    "ar": "(الشكل) و(مربع النص) مختلفين: الشكل بيتقفل ويتلوّن، ومربع النص للكتابة.",
    "en": "A shape and a text box differ: the shape can be filled and outlined, the text box is for text.",
    "plain": "الشكل بيتقفل ويتلون، ومربع النص للكتابة بس، فاختار حسب اللي محتاجه.",
   },
   {
    "ar": "(تحويل النص لعناصر SmartArt) بيدي هيكل بدل قائمة.",
    "en": "Convert text to SmartArt gives a structure instead of a list.",
    "plain": "تحويل النص لعناصر SmartArt بيحوّل القايمة لهيكل مرئي بدل نقط.",
   },
   {
    "ar": "(SmartArt) بيتظبط من (تصميم) و(تنسيق) و(جزء النص).",
    "en": "SmartArt is tuned from Design, Format and the Text Pane.",
    "plain": "SmartArt بيتظبط من تصميم وتنسيق وجزء النص، وممكن تضيف عنصر جديد.",
   },
   {
    "ar": "(الجدول) في PowerPoint بيتظبط من (تصميم الجدول)، و(دمج الخلايا) من (تخطيط).",
    "en": "A table is styled from Table Design, and cells merge from Layout.",
    "plain": "الجدول في PowerPoint بيتظبط من تصميم الجدول، ودمج الخلايا من تخطيط.",
   },
   {
    "ar": "(الرسم البياني) بيتفتح من (إدراج) وبياخد بياناته من نافذة صغيرة أو من Excel.",
    "en": "A chart comes from Insert and takes its data from a small window or from Excel.",
    "plain": "الرسم البياني بيتفتح من إدراج، وبياخد بياناته من نافذة صغيرة أو من ملف Excel.",
   },
   {
    "ar": "(تحديث الرسم) من ملف Excel بيتعمل بـ (تحرير البيانات).",
    "en": "Refreshing a chart from an Excel file is done through Edit Data.",
    "plain": "لو البيانات في Excel، تحرير البيانات بيفتح الملف وتحدّث الرسم بعدها.",
   },
   {
    "ar": "(الخط) العربي بيحتاج حجم أكبر من اللاتيني عشان يتقري من آخر القاعة.",
    "en": "Arabic text needs a larger size than Latin to read from the back of a room.",
    "plain": "الخط العربي محتاج حجم أكبر من اللاتيني عشان يتقري من آخر القاعة.",
   },
   {
    "ar": "(الأرقام) في الشرائح العربية بتتكتب هندية أو عربية حسب إعداد الخط، واختار واحد وثبت عليه.",
    "en": "Digits in Arabic slides can be Hindi or Arabic numerals; pick one and stay with it.",
    "plain": "اختار شكل أرقام واحد، هندي أو عربي، وثبت عليه في العرض كله.",
   },
   {
    "ar": "(التخطيط من اليمين للشمال) بيتظبط من (فقرة) لكل مربع نص، ومش بيتوارث تلقائي.",
    "en": "Right-to-left paragraph direction is set per text box and is not inherited automatically.",
    "plain": "الاتجاه من اليمين للشمال بيتظبط لكل مربع نص لوحده، ومش بيتوارث تلقائي.",
   },
   {
    "ar": "(الشرائح) من 10 لـ 12 في العرض القصير، وأكتر من كده بيتوه.",
    "en": "Ten to twelve slides suit a short talk; more than that loses the room.",
    "plain": "العرض القصير من 10 لـ 12 شريحة، وأكتر من كده الجمهور بيتوه.",
   },
   {
    "ar": "(قاعدة 6x6) تقريباً: ست نقط في الشريحة وست كلمات في النقطة.",
    "en": "The 6x6 rule: about six bullets a slide and six words a bullet.",
    "plain": "قاعدة 6x6 تقريباً: ست نقط في الشريحة وست كلمات في النقطة، والباقي تقوله.",
   },
   {
    "ar": "(الخط أقل من 24) صغير على آخر القاعة، فكبره أو قسّم الشريحة.",
    "en": "Text under 24 point is small at the back of a room: enlarge it or split the slide.",
    "plain": "الخط أقل من 24 صغير على آخر القاعة، فكبره أو قسّم الشريحة لاتنين.",
   },
   {
    "ar": "(صور بدل نص) بتوصل أسرع، بس الصورة لازم تخدم الفكرة.",
    "en": "Pictures land faster than text, but the picture has to serve the point.",
    "plain": "الصور بتوصل أسرع من النص، بس الصورة لازم تخدم الفكرة مش تزين.",
   },
   {
    "ar": "(ملاحظات) للتفاصيل مش للشريحة: الشريحة للجمهور والملاحظات ليك.",
    "en": "Put detail in the notes, not the slide: the slide is for the room, the notes for you.",
    "plain": "الشريحة للجمهور والملاحظات ليك، فمتحطش التفاصيل على الشريحة.",
   },
   {
    "ar": "(ألوان) عالية التباين بتتقري على البروجكتور، والفاتح على الفاتح بيضيع.",
    "en": "High-contrast colours read on a projector; light on light disappears.",
    "plain": "الألوان عالية التباين بتتقري على البروجكتور، والفاتح على الفاتح بيضيع.",
   },
   {
    "ar": "(اختبار) العرض على شاشة العرض نفسها قبل اليوم، لأن الألوان بتختلف.",
    "en": "Test the deck on the actual projector beforehand, because colours differ.",
    "plain": "اختبر العرض على شاشة العرض نفسها، لأن الألوان بتختلف من شاشة لشاشة.",
   },
   {
    "ar": "(حفظ) نسخة PDF احتياطية في حالة إن الجهاز التاني مش فيه الخطوط.",
    "en": "Keep a PDF copy in case the other machine lacks the fonts.",
    "plain": "نسخة PDF احتياطية بتنجيك لو الجهاز التاني مش فيه الخطوط.",
   },
   {
    "ar": "(الخطوط) المخصصة مش بتتضمن في الملف، فلو الجهاز التاني مش عنده الخط الشكل بيتغير.",
    "en": "Custom fonts are not embedded, so a machine without them changes the look.",
    "plain": "الخطوط المخصصة مش بتتضمن في الملف، فالشكل بيتغير على جهاز تاني.",
   },
   {
    "ar": "(تضمين الخطوط) من (خيارات) ثم (حفظ) بيمنع تغير الشكل على جهاز تاني.",
    "en": "Embed fonts in Options, Save, so the deck looks the same elsewhere.",
    "plain": "تضمين الخطوط من خيارات ثم حفظ بيمنع تغير الشكل على أي جهاز.",
   },
   {
    "ar": "(ضغط الوسائط) من (ملف) ثم (معلومات) بيصغّر الفيديو جوه الملف.",
    "en": "Compress Media under File then Info shrinks video inside the file.",
    "plain": "ضغط الوسائط من ملف ثم معلومات بيصغّر الفيديو جوه الملف.",
   },
   {
    "ar": "(روابط الفيديو) على الإنترنت بتفشل في قاعة من غير نت؛ نزّل الفيديو جوه الملف.",
    "en": "Online video links fail in a room without internet; embed the video in the file.",
    "plain": "روابط الفيديو على الإنترنت بتفشل في قاعة من غير نت، فنزّل الفيديو جوه الملف.",
   },
   {
    "ar": "(التعليقات) بتتشال قبل العرض من (مراجعة) ثم (حذف الكل).",
    "en": "Delete all comments before presenting, from Review.",
    "plain": "التعليقات بتتشال قبل العرض من مراجعة ثم حذف الكل، عشان متبانش.",
   },
   {
    "ar": "(مراجعة) ثم (مقارنة) بتوريك الفرق بين نسختين من العرض.",
    "en": "Review then Compare shows what changed between two versions.",
    "plain": "مقارنة نسختين بتوريك الفرق بينهم، وده بيفيد لو أكتر من واحد عدل.",
   },
   {
    "ar": "(التعاون) في OneDrive بيسمح بتعديل نفس العرض من أكتر من شخص.",
    "en": "Co-authoring in OneDrive lets several people edit the same deck.",
    "plain": "التعاون على OneDrive بيسمح بتعديل نفس العرض من أكتر من شخص.",
   },
   {
    "ar": "(سجل الإصدارات) بيرجّع نسخة قديمة لو حصل خطأ كبير.",
    "en": "Version history restores an older copy after a big mistake.",
    "plain": "سجل الإصدارات بيرجّع نسخة قديمة لو حصل خطأ كبير في التعديل.",
   },
   {
    "ar": "(الشرائح الرئيسية) المتعددة بتسمح بأقسام بشكل مختلف في نفس الملف.",
    "en": "Several masters allow differently styled sections in one file.",
    "plain": "الشرائح الرئيسية المتعددة بتسمح بأقسام بشكل مختلف في نفس الملف.",
   },
   {
    "ar": "(الانتقال من قسم لقسم) من (أقسام) بيخلي الترتيب واضح.",
    "en": "Sections keep a long deck organised.",
    "plain": "الأقسام بتخلي ترتيب العرض واضح، وبتنقل بينها في الجزء الجانبي.",
   },
   {
    "ar": "(تكرار الشريحة) بـ Ctrl+D أسرع من نسخ ولزق.",
    "en": "Ctrl+D duplicates a slide faster than copy and paste.",
    "plain": "Ctrl+D بينسخ الشريحة على طول، وده أسرع من نسخ ولزق.",
   },
   {
    "ar": "(حذف الشريحة) بـ Delete بعد اختيارها من الجزء الجانبي.",
    "en": "Delete removes a slide once it is selected in the pane.",
    "plain": "بعد ما تختار الشريحة من الجزء الجانبي، Delete بيشيلها.",
   },
   {
    "ar": "(ترتيب الشرائح) بالسحب في الجزء الجانبي، أو Alt+Shift+السهم.",
    "en": "Reorder slides by dragging in the pane, or with Alt+Shift+arrow.",
    "plain": "ترتيب الشرائح بالسحب في الجزء الجانبي أو بـ Alt+Shift مع السهم.",
   },
   {
    "ar": "(نص بديل) للرسوم البيانية كذلك، مش للصور بس.",
    "en": "Alt text applies to charts too, not only pictures.",
    "plain": "الرسوم البيانية كمان محتاجة نص بديل، مش الصور بس.",
   },
   {
    "ar": "(قارئ الشاشة) بيقرا الشريحة بالترتيب اللي في (ترتيب القراءة).",
    "en": "A screen reader reads the slide in the order set by Reading Order.",
    "plain": "قارئ الشاشة بيقرا الشريحة بالترتيب اللي في ترتيب القراءة، فظبطه.",
   },
   {
    "ar": "(التباين) بيتقاس بأدوات، والنسبة 4.5:1 حد أدنى للنص العادي.",
    "en": "Contrast is measurable, and 4.5:1 is the minimum for ordinary text.",
    "plain": "التباين بيتقاس بأدوات، والحد الأدنى للنص العادي 4.5:1.",
   },
   {
    "ar": "(حركة كتير) بتشتت، وحركة واحدة لكل شريحة عادة كفاية.",
    "en": "Too much animation distracts; one animation a slide is usually enough.",
    "plain": "الحركة الكتير بتشتت، وحركة واحدة لكل شريحة عادة كفاية.",
   },
   {
    "ar": "(بدون حركة) مقبول تماماً، والمحتوى هو اللي بيقنع.",
    "en": "No animation at all is fine; the content is what convinces.",
    "plain": "العرض من غير حركة مقبول تماماً، والمحتوى هو اللي بيقنع.",
   },
   {
    "ar": "(الشريحة الأولى) عنوان واسمك وتاريخ، ومن غير زخرفة.",
    "en": "The first slide carries the title, your name and the date, without decoration.",
    "plain": "الشريحة الأولى فيها العنوان واسمك والتاريخ، من غير زخرفة.",
   },
   {
    "ar": "(الشريحة الأخيرة) خلاصة أو شكر أو سؤال، مش صورة عشوائية.",
    "en": "The last slide is a summary, a thank you or a question, not a random picture.",
    "plain": "الشريحة الأخيرة خلاصة أو شكر أو سؤال، مش صورة عشوائية.",
   },
   {
    "ar": "(الطباعة) ثم (مخطط تفصيلي) بتطلع النص كله في صفحات قليلة للمراجعة.",
    "en": "Print Outline view puts all the text on a few pages for review.",
    "plain": "طباعة المخطط التفصيلي بتطلع النص كله في صفحات قليلة، وده أسرع للمراجعة.",
   },
   {
    "ar": "(نسخة احتياطية) على فلاشة، لأن النت في القاعة مش مضمون.",
    "en": "Carry a copy on a stick: the room's internet is not guaranteed.",
    "plain": "خد نسخة على فلاشة، لأن النت في القاعة مش مضمون.",
   }
  ],
  "slides": [
   {
    "ar": "(تخطيط الشريحة) من (الصفحة الرئيسية) ثم (تخطيط) وبتختار شكل العناصر.",
    "en": "Slide Layout on Home lets you pick how the placeholders sit.",
    "plain": "تخطيط الشريحة من الصفحة الرئيسية ثم تخطيط، وبتختار شكل العناصر.",
   },
   {
    "ar": "(إعادة تعيين) بترجّع الشريحة للتخطيط الأصلي وبتشيل السحب اليدوي.",
    "en": "Reset puts the slide back to its layout and removes manual dragging.",
    "plain": "إعادة تعيين بترجّع الشريحة للتخطيط الأصلي وبتشيل أي سحب يدوي.",
   },
   {
    "ar": "(تنسيق الخلفية) من (تصميم) ثم (تنسيق الخلفية).",
    "en": "Format Background is on Design.",
    "plain": "تنسيق الخلفية من تصميم، وبيغير لون الشريحة أو يحط صورة.",
   },
   {
    "ar": "(تطبيق على الكل) بعد تنسيق الخلفية بيوحّد شكل كل الشرائح.",
    "en": "Apply to All after formatting the background makes every slide match.",
    "plain": "تطبيق على الكل بعد تنسيق الخلفية بيوحّد شكل كل الشرائح.",
   },
   {
    "ar": "(صورة كخلفية) بتتحط من (تنسيق الخلفية) ثم (صورة أو نسيج).",
    "en": "An image background goes in Format Background then Picture or Texture.",
    "plain": "الصورة كخلفية بتتحط من تنسيق الخلفية ثم صورة أو نسيج.",
   },
   {
    "ar": "(إدراج صورة) من (إدراج) ثم (صور) وبتتظبط من (تنسيق الصورة).",
    "en": "Insert a picture from Insert then Pictures, and style it in Picture Format.",
    "plain": "الصورة بتتحط من إدراج ثم صور، وبتتظبط من تنسيق الصورة.",
   },
   {
    "ar": "(قص) الصورة بيتم من (تنسيق الصورة) ثم (قص) وبتسحب الحواف.",
    "en": "Crop is in Picture Format, and you drag the edges.",
    "plain": "القص بيتم من تنسيق الصورة، وبتسحب الحواف وتشوف النتيجة على طول.",
   },
   {
    "ar": "(إزالة الخلفية) بتشتغل على الصور البسيطة، والمعقدة بتحتاج برنامج.",
    "en": "Remove Background works on simple pictures; complex ones need another tool.",
    "plain": "إزالة الخلفية بتشتغل على الصور البسيطة، والمعقدة بتحتاج برنامج صور.",
   },
   {
    "ar": "(ضغط الصور) من (ملف) ثم (معلومات) أو من (تنسيق الصورة).",
    "en": "Compress Pictures is under File then Info, or in Picture Format.",
    "plain": "ضغط الصور من ملف ثم معلومات أو من تنسيق الصورة، وبيصغّر حجم الملف.",
   },
   {
    "ar": "(أشكال) من (إدراج) ثم (أشكال)، وبتتظبط من (تنسيق الشكل).",
    "en": "Shapes come from Insert then Shapes and are styled in Shape Format.",
    "plain": "الأشكال من إدراج ثم أشكال، وبتتظبط من تنسيق الشكل.",
   },
   {
    "ar": "(تعبئة الشكل) ممكن لون واحد أو تدرج أو صورة.",
    "en": "Shape Fill can be a solid colour, a gradient or a picture.",
    "plain": "تعبئة الشكل ممكن لون واحد أو تدرج أو صورة، وده اللي بيغير شكله.",
   },
   {
    "ar": "(حدود الشكل) من (مخطط الشكل) وبتتظبط بالسُمك واللون.",
    "en": "Shape Outline is where the weight and colour are set.",
    "plain": "حدود الشكل من مخطط الشكل، وبتتظبط بالسُمك واللون.",
   },
   {
    "ar": "(تأثيرات الشكل) زي الظل والانعكاس من (تأثيرات الشكل).",
    "en": "Shape Effects such as shadow and reflection come from Shape Effects.",
    "plain": "الظل والانعكاس من تأثيرات الشكل، وبيزيدوا عمق الشكل.",
   },
   {
    "ar": "(محاذاة) العناصر من (تنسيق) ثم (محاذاة) وبتختار الشريحة كمرجع.",
    "en": "Align from Format can use the slide as its reference.",
    "plain": "المحاذاة بتاخد الشريحة كمرجع، فالعناصر تترتب على نفس الخط.",
   },
   {
    "ar": "(توزيع أفقي) بيساوي المسافات، و(توزيع رأسي) كذلك.",
    "en": "Distribute Horizontally equalises gaps, and Distribute Vertically does the same down the slide.",
    "plain": "التوزيع الأفقي بيساوي المسافات بين العناصر، والرأسي كذلك.",
   },
   {
    "ar": "(ترتيب) العناصر من (تنسيق) ثم (ترتيب) أو (إرسال للخلف).",
    "en": "Arrange from Format moves objects forward and back.",
    "plain": "ترتيب العناصر بيحدد مين قدام مين، وده بيفرق لو العناصر متراكبة.",
   },
   {
    "ar": "(تجميع) العناصر بـ Ctrl+G بيمنع تحركهم منفصلين.",
    "en": "Grouping with Ctrl+G stops the objects moving apart.",
    "plain": "التجميع بـ Ctrl+G بيمنع تحرك العناصر منفصلين، وممكن تفكهم بعدين.",
   },
   {
    "ar": "(جزء التحديد) من (تنسيق) ثم (جزء التحديد) بيوريك كل العناصر.",
    "en": "The Selection Pane lists every object on the slide.",
    "plain": "جزء التحديد بيوريك كل العناصر، فتختار حاجة مستخبية ورا حاجة تانية.",
   },
   {
    "ar": "(شبكة) و(أدلة) من (عرض) بتساعد في الترتيب.",
    "en": "Gridlines and Guides on the View tab help alignment.",
    "plain": "الشبكة والأدلة من عرض، وبتساعدك تحط العناصر على خط واحد.",
   },
   {
    "ar": "(دليل أفقي) بيتسحب من المسطرة، وبيتكرر في كل الشرائح.",
    "en": "A guide is dragged from the ruler and shows on every slide.",
    "plain": "الدليل الأفقي بيتسحب من المسطرة، وبيتكرر في كل الشرائح.",
   },
   {
    "ar": "(تكبير) بـ Ctrl+عجلة الماوس بيغير العرض مش النص.",
    "en": "Ctrl+wheel zooms the view, not the text.",
    "plain": "Ctrl مع عجلة الماوس بيغير العرض بس، وحجم النص بيفضل زي ما هو.",
   },
   {
    "ar": "(الجزء الجانبي) بيتقفل بـ (إغلاق) وبيتفتح من (عرض).",
    "en": "The pane closes with Close and reopens from View.",
    "plain": "الجزء الجانبي بيتقفل بـ إغلاق وبيتفتح من عرض.",
   },
   {
    "ar": "(عرض المصغرات) بيساعد في ترتيب الشرائح بالسحب.",
    "en": "Thumbnail view helps reorder slides by dragging.",
    "plain": "عرض المصغرات بيساعدك ترتب الشرائح بالسحب، وتشوف الترتيب كله.",
   },
   {
    "ar": "(أقسام) من (إدراج) ثم (قسم) بتنظم عرض طويل.",
    "en": "Sections from Insert keep a long deck organised.",
    "plain": "الأقسام من إدراج ثم قسم، وبتنظم عرض طويل لمجموعات واضحة.",
   },
   {
    "ar": "(شريحة مخفية) مش بتتشال من الملف، وبتتخطى في العرض.",
    "en": "A hidden slide stays in the file and is skipped in the show.",
    "plain": "الشريحة المخفية بتفضل في الملف، بس العرض بيتخطاها، فبتنفع للتفاصيل اللي مش هتعرضها.",
   },
   {
    "ar": "(تكرار الشريحة) بياخد التنسيق كله معاه.",
    "en": "Duplicating a slide brings the whole format with it.",
    "plain": "لما تكرر شريحة، التنسيق كله بيمشي معاها، فتبدأ من نفس الشكل وتغير المحتوى.",
   },
   {
    "ar": "(نسخ التنسيق) من شريحة لشريحة بـ (نسخ التنسيق).",
    "en": "Format Painter copies the look from one slide to another.",
    "plain": "نسخ التنسيق بينقل الشكل من عنصر لعنصر، وده أسرع من تظبط كل عنصر بإيدك.",
   },
   {
    "ar": "(النص) بيتحط في مربع نص أو عنصر نائب، والفرق في السلوك.",
    "en": "Text lives in a text box or a placeholder, and they behave differently.",
    "plain": "مربع النص بيتحرك بحرية، والعنصر النائب ملزوم بمكانه في التخطيط، فاختار حسب حالتك.",
   },
   {
    "ar": "(حجم النص) التلقائي بيصغّر النص لو زاد عن الإطار.",
    "en": "AutoFit shrinks the text when it outgrows the box.",
    "plain": "لو النص زاد عن الإطار، الضبط التلقائي بيصغّره، وده بيمنع النص يطلع برة الشريحة.",
   },
   {
    "ar": "(خيارات الضبط التلقائي) من (تنسيق الشكل) ثم (حجم النص).",
    "en": "AutoFit options are in Shape Format then Text Size.",
    "plain": "خيارات الضبط التلقائي من تنسيق الشكل ثم حجم النص، وتقدر تختار تصغير النص أو تصغير الإطار.",
   },
   {
    "ar": "(النقاط) بتتظبط من (الصفحة الرئيسية) ثم (قائمة نقطية).",
    "en": "Bullets are set from Home then Bulleted List.",
    "plain": "النقاط من الصفحة الرئيسية ثم قائمة نقطية، وبتختار شكل النقطة ومسافتها.",
   },
   {
    "ar": "(مستوى النص) بيتغير بـ Tab وShift+Tab جوه العنصر.",
    "en": "Text level changes with Tab and Shift+Tab inside the placeholder.",
    "plain": "Tab بينزل مستوى النص جوه العنصر، وShift+Tab بيطلعه مستوى.",
   },
   {
    "ar": "(المسافة بين الأسطر) من (فقرة) وبتأثر على قراءة الشريحة.",
    "en": "Line spacing is in Paragraph and affects how the slide reads.",
    "plain": "المسافة بين الأسطر من فقرة، ولو ضيقة الشريحة تبقى صعبة في القراءة.",
   },
   {
    "ar": "(المحاذاة) من (الصفحة الرئيسية) أو من (فقرة).",
    "en": "Alignment is on Home or in Paragraph.",
    "plain": "المحاذاة من الصفحة الرئيسية أو من فقرة، والمحاذاة من الناحيتين بتبان مرتبة في العربي.",
   },
   {
    "ar": "(الاتجاه من اليمين للشمال) بيتظبط لكل مربع نص عربي.",
    "en": "Right-to-left is set per Arabic text box.",
    "plain": "كل مربع نص عربي محتاج اتجاه من اليمين للشمال لوحده، لأن التخطيط مش بيورثه.",
   },
   {
    "ar": "(الخط العربي) حجمه أكبر من اللاتيني عشان يتقري من آخر القاعة.",
    "en": "Arabic type needs a larger size than Latin to read from the back.",
    "plain": "الخط العربي بيحتاج حجم أكبر من اللاتيني، لأن الحروف أدق من بعيد.",
   },
   {
    "ar": "(الشرائح) لازم تبان بسيطة، والعنوان هو أهم عنصر.",
    "en": "Slides should read simply, and the title is the most important element.",
    "plain": "الشريحة المزدحمة بتضيع الفكرة، والعنوان هو اللي الجمهور بياخد منه الرسالة.",
   },
   {
    "ar": "(التباين) بين النص والخلفية ضروري للقراءة على البروجكتور.",
    "en": "Contrast between text and background is essential on a projector.",
    "plain": "التباين بين النص والخلفية هو اللي بيخلي الكلام يبان على البروجكتور، مش جمال الألوان.",
   },
   {
    "ar": "(الخلفية الغامقة) مع نص فاتح بتشتغل في قاعة مظلمة.",
    "en": "A dark background with light text works in a dark room.",
    "plain": "في قاعة مظلمة، خلفية غامقة ونص فاتح بيشتغلوا أحسن من العكس.",
   },
   {
    "ar": "(الخلفية الفاتحة) مع نص غامق بتشتغل في قاعة منورة.",
    "en": "A light background with dark text works in a bright room.",
    "plain": "في قاعة منورة، خلفية فاتحة ونص غامق بيقلل الإبهار على الشاشة.",
   },
   {
    "ar": "(الخطوط) الغريبة مش موجودة على كل الأجهزة، فاختار خط شائع.",
    "en": "Unusual fonts are not on every machine; pick a common one.",
    "plain": "الخط الغريب مش موجود على كل الأجهزة، فاختار خط شائع عشان الشكل ميتغيرش.",
   },
   {
    "ar": "(تضمين الخطوط) من (خيارات) ثم (حفظ) بيثبت الشكل.",
    "en": "Embedding fonts in Options, Save, fixes the look.",
    "plain": "تضمين الخطوط من خيارات ثم حفظ بيثبت الشكل على أي جهاز يفتح الملف.",
   },
   {
    "ar": "(الشرائح) من 10 لـ 15 للعرض النص ساعة، وأقل لو العرض قصير.",
    "en": "Ten to fifteen slides suit a half-hour talk, fewer for a short one.",
    "plain": "العرض النص ساعة محتاج من 10 لـ 15 شريحة، ولو أقصر من كده الشريحة بتبقى مزدحمة.",
   },
   {
    "ar": "(الشريحة الأولى) عنوان واسم المتحدث والتاريخ.",
    "en": "The first slide carries the title, the speaker and the date.",
    "plain": "الغلاف فيه عنوان العرض واسم المتحدث والتاريخ، ومن غير زخرفة.",
   },
   {
    "ar": "(الشريحة الأخيرة) خلاصة أو دعوة لسؤال.",
    "en": "The last slide is a summary or an invitation to questions.",
    "plain": "الشريحة الأخيرة خلاصة أو دعوة لسؤال، فبتقفل العرض على حاجة مفهومة.",
   },
   {
    "ar": "(الانتقالات) من (انتقالات) وبتختار انتقال واحد لكل الشرائح.",
    "en": "Transitions are on the Transitions tab, one for all slides.",
    "plain": "الانتقال من تبويب انتقالات، والأفضل انتقال واحد على كل الشرائح عشان يبان منظم.",
   },
   {
    "ar": "(مدة الانتقال) بتتظبط بالثواني في نفس التاب.",
    "en": "Transition duration is set in seconds on the same tab.",
    "plain": "مدة الانتقال بتتظبط بالثواني في نفس التاب، والنصف ثانية عادة كافية.",
   },
   {
    "ar": "(الحركات) من (حركات) وبتتظبط لكل عنصر لوحده.",
    "en": "Animations are on the Animations tab, per object.",
    "plain": "الحركات من تبويب حركات، وبتتظبط لكل عنصر لوحده مش للشريحة كلها.",
   },
   {
    "ar": "(جزء الحركة) بيوريك الترتيب وبيسمح بالسحب.",
    "en": "The Animation Pane shows the order and allows dragging.",
    "plain": "جزء الحركة بيوريك ترتيب الحركات، وتقدر تسحب حركة وتقدمها أو تأخرها.",
   },
   {
    "ar": "(بدء عند النقر) أو (مع السابق) أو (بعد السابق) خيارات البداية.",
    "en": "Start On Click, With Previous and After Previous are the start options.",
    "plain": "خيارات البداية تحدد الحركة تبدأ بنقرة ولا مع اللي قبلها ولا بعده.",
   },
   {
    "ar": "(مدة الحركة) الطويلة بتبطأ العرض، والقصيرة أنضف.",
    "en": "Long animations slow a talk; short ones read cleaner.",
    "plain": "المدة الطويلة بتبطأ العرض، والقصيرة بتخلي الإيقاع أنضف.",
   },
   {
    "ar": "(الحركة) مش ضرورية، والمحتوى هو اللي بيقنع.",
    "en": "Animation is optional; the content is what convinces.",
    "plain": "مش لازم حركة أصلاً، والمحتوى هو اللي بيقنع الجمهور.",
   },
   {
    "ar": "(عرض الشرائح) بـ F5 من الأول، وShift+F5 من الحالية.",
    "en": "F5 starts from the beginning and Shift+F5 from the current slide.",
    "plain": "F5 بيعرض من الأول، وShift+F5 من الشريحة اللي انت واقف عليها.",
   },
   {
    "ar": "(عرض الحاضر) من (عرض الشرائح) ثم (عرض الحاضر).",
    "en": "Presenter View is on the Slide Show tab.",
    "plain": "عرض الحاضر من عرض الشرائح، وبيوريك الملاحظات وانت بتعرض.",
   },
   {
    "ar": "(الملاحظات) بتظهر في عرض الحاضر بس، مش للجمهور.",
    "en": "Notes appear in Presenter View only, not to the audience.",
    "plain": "الملاحظات بتظهر لك انت بس في عرض الحاضر، والجمهور مش بيشوفها.",
   },
   {
    "ar": "(القلم) أثناء العرض بـ Ctrl+P، و(الممحاة) بـ Ctrl+E.",
    "en": "The pen during a show is Ctrl+P, and the eraser Ctrl+E.",
    "plain": "القلم بـ Ctrl+P للتوضيح، والممحاة بـ Ctrl+E بتمسح اللي رسمته.",
   },
   {
    "ar": "(الشاشة السوداء) بـ B بتخلي الجمهور يركز عليك.",
    "en": "B blanks the screen so the room looks at you.",
    "plain": "الشاشة السوداء بـ B بتخلي الجمهور يبص عليك بدل الشريحة.",
   },
   {
    "ar": "(النط لشريحة) بالرقم ثم Enter أثناء العرض.",
    "en": "Jump to a slide by typing its number then Enter during a show.",
    "plain": "اكتب رقم الشريحة ودوس Enter أثناء العرض، وتروح لها على طول.",
   },
   {
    "ar": "(إنهاء العرض) بـ Esc أو Ctrl+Break.",
    "en": "Esc or Ctrl+Break ends the show.",
    "plain": "Esc أو Ctrl+Break بينهي العرض ويرجعك للتحرير.",
   },
   {
    "ar": "(عرض مخصص) بيختار شرائح معينة لجمهور معين.",
    "en": "A custom show picks slides for a particular audience.",
    "plain": "العرض المخصص بيختار شرائح معينة، فتعرض لجمهور معين من نفس الملف.",
   },
   {
    "ar": "(تكرار) من (إعداد عرض الشرائح) بيفضل يدور.",
    "en": "Loop from Slide Show Setup keeps it running.",
    "plain": "خيار التكرار في إعداد عرض الشرائح بيخلي العرض يدور لحد ما حد يوقفه.",
   },
   {
    "ar": "(الوقت التلقائي) من (انتقالات) ثم (بعد) بيمشي لوحده.",
    "en": "Timing under Transitions advances on its own.",
    "plain": "الوقت التلقائي من انتقالات ثم بعد، والعرض بيمشي لوحده من غير نقرة.",
   },
   {
    "ar": "(تسجيل) العرض بيحفظ الصوت والتوقيت.",
    "en": "Recording the show saves narration and timing.",
    "plain": "تسجيل العرض بيحفظ الصوت والتوقيت، فتقدر تبعته كفيديو.",
   },
   {
    "ar": "(تصدير فيديو) من (ملف) ثم (تصدير) ثم (إنشاء فيديو).",
    "en": "Export a video from File then Export then Create a Video.",
    "plain": "إنشاء فيديو من ملف ثم تصدير، وبيتشغل على أي جهاز.",
   },
   {
    "ar": "(حفظ كـ PDF) بيثبت الشكل ومش بيتعدل.",
    "en": "Save as PDF fixes the layout and stops editing.",
    "plain": "الـ PDF بيثبت الشكل، وحد ما يقدر يعدل الشرائح.",
   },
   {
    "ar": "(طباعة) ثم (شرائح) بتطبع شريحة في صفحة.",
    "en": "Printing slides puts one per page.",
    "plain": "طباعة الشرائح بتطلع شريحة في صفحة، وده مناسب للتوزيع.",
   },
   {
    "ar": "(طباعة) ثم (مذكرات) بتطبع الشريحة مع الملاحظات.",
    "en": "Printing notes puts each slide with its notes.",
    "plain": "طباعة المذكرات بتطلع الشريحة مع الملاحظات، وده أنفع للمتحدث.",
   },
   {
    "ar": "(طباعة) ثم (مخطط تفصيلي) بتطبع النص بس.",
    "en": "Printing the outline puts the text only.",
    "plain": "المخطط التفصيلي بيطبع النص بس، وده أسرع مراجعة للمحتوى.",
   },
   {
    "ar": "(حجم الورق) و(الاتجاه) من (تصميم) ثم (حجم الشريحة).",
    "en": "Paper size and orientation come from Design then Slide Size.",
    "plain": "حجم الورق والاتجاه من تصميم ثم حجم الشريحة، وده بيغير مساحة العمل كلها.",
   },
   {
    "ar": "(16:9) هو الافتراضي الحديث، و(4:3) للشاشات القديمة.",
    "en": "16:9 is the modern default and 4:3 suits old screens.",
    "plain": "16:9 هو المقاس الحديث، و4:3 للشاشات القديمة، والغلط بيخلي الشرائح مضغوطة.",
   },
   {
    "ar": "(حجم الشريحة) بيتغير من (تصميم) وبيسألك تكبّر المحتوى.",
    "en": "Slide Size is on Design and asks whether to scale the content.",
    "plain": "لما تغير حجم الشريحة، البرنامج بيسألك تكبّر المحتوى، ولو قلت لا العناصر تفضل صغيرة.",
   },
   {
    "ar": "(النسخة الرئيسية) من (عرض) ثم (النسخة الرئيسية للشرائح).",
    "en": "The Slide Master is on the View tab.",
    "plain": "النسخة الرئيسية من عرض ثم النسخة الرئيسية للشرائح، وده مكان تعديل الشكل العام.",
   },
   {
    "ar": "(النسخة الرئيسية) بتمسك الخطوط والألوان لكل الشرائح.",
    "en": "The master holds the fonts and colours for every slide.",
    "plain": "النسخة الرئيسية بتمسك الخطوط والألوان، فتعدل مرة وتتطبق على كل الشرائح.",
   },
   {
    "ar": "(تخطيطات متعددة) في النسخة الرئيسية بتسمح بأشكال مختلفة.",
    "en": "Several layouts in the master allow different shapes.",
    "plain": "التخطيطات المتعددة بتسمح بأشكال مختلفة للشرائح، زي شريحة عنوان وشريحة محتوى.",
   },
   {
    "ar": "(الشعار) بيتحط في النسخة الرئيسية عشان يظهر في كل شريحة.",
    "en": "The logo goes in the master so it shows on every slide.",
    "plain": "الشعار في النسخة الرئيسية بيظهر في كل شريحة، فمش محتاج تحطه شريحة شريحة.",
   },
   {
    "ar": "(إخفاء عناصر النسخة الرئيسية) في شريحة معينة من (خلفية) ثم (إخفاء رسومات الخلفية).",
    "en": "Hide Background Graphics hides the master's items on one slide.",
    "plain": "لو عايز تشيل عناصر النسخة الرئيسية من شريحة واحدة، استخدم إخفاء رسومات الخلفية.",
   },
   {
    "ar": "(السمات) من (تصميم) بتغير الخطوط والألوان مع بعض.",
    "en": "Themes on Design change fonts and colours together.",
    "plain": "السمات من تصميم بتغير الخطوط والألوان مع بعض، فالشكل يتوحد بضغطة.",
   },
   {
    "ar": "(تعديل السمة) بيسمح بتغيير الخطوط والألوان لوحدهم.",
    "en": "Editing the theme lets you change the fonts and colours separately.",
    "plain": "تعديل السمة بيخليك تغير الخطوط والألوان لوحدهم من غير ما تغير كل حاجة.",
   },
   {
    "ar": "(الألوان) في السمة بتتغير من (تنويعات).",
    "en": "Theme colours change from the Variants list.",
    "plain": "ألوان السمة بتتغير من تنويعات، والاختيار بيأثر على كل الشرائح.",
   },
   {
    "ar": "(الخطوط) في السمة من (خطوط) ثم (تخصيص الخطوط).",
    "en": "Theme fonts are set from Fonts then Customize Fonts.",
    "plain": "خطوط السمة من خطوط ثم تخصيص الخطوط، وبتختار خط للعناوين وخط للنص.",
   },
   {
    "ar": "(النمط السريع) للشكل من (تنسيق الشكل).",
    "en": "Quick Styles for a shape are in Shape Format.",
    "plain": "النمط السريع للشكل من تنسيق الشكل، وبيطبق مجموعة تنسيقات مرة واحدة.",
   },
   {
    "ar": "(SmartArt) من (إدراج) وبيتحول من قائمة لهيكل.",
    "en": "SmartArt comes from Insert and turns a list into a structure.",
    "plain": "SmartArt من إدراج، وبيحول القايمة لهيكل مرئي زي دائرة أو هرم.",
   },
   {
    "ar": "(جزء نص SmartArt) بيتيح الكتابة بالترتيب.",
    "en": "The SmartArt Text Pane lets you type in order.",
    "plain": "جزء نص SmartArt بيتيح لك الكتابة بالترتيب من غير ما تدور على المربعات.",
   },
   {
    "ar": "(تحويل قائمة لـ SmartArt) من (تحويل إلى SmartArt).",
    "en": "Convert to SmartArt turns a bullet list into a diagram.",
    "plain": "تحويل قائمة لـ SmartArt من تحويل إلى SmartArt، فالنص الموجود يبقى هيكل.",
   },
   {
    "ar": "(الجدول) من (إدراج) ثم (جدول) وبيتنسق من (تصميم الجدول).",
    "en": "A table comes from Insert and is styled from Table Design.",
    "plain": "الجدول من إدراج ثم جدول، وبيتنسق من تصميم الجدول زي أي جدول.",
   },
   {
    "ar": "(دمج خلايا) في جدول العرض من (تخطيط) ثم (دمج).",
    "en": "Merging cells in a slide table is on Layout.",
    "plain": "دمج الخلايا في جدول العرض من تخطيط ثم دمج، وده بيوسع خانة على كذا عمود.",
   },
   {
    "ar": "(الرسم البياني) من (إدراج) ثم (رسم بياني) وبياخد البيانات من نافذة صغيرة.",
    "en": "A chart comes from Insert and takes data from a small window.",
    "plain": "الرسم البياني من إدراج، وبياخد البيانات من نافذة صغيرة جوه PowerPoint.",
   },
   {
    "ar": "(تحرير البيانات) في الرسم بيفتح النافذة أو Excel.",
    "en": "Edit Data in a chart opens the window or Excel.",
    "plain": "تحرير البيانات بيفتح النافذة الصغيرة أو ملف Excel لو البيانات مرتبطة بيه.",
   },
   {
    "ar": "(تحديث الرسم) من Excel بيتعمل من (تحرير البيانات) كمان.",
    "en": "A chart linked to Excel refreshes through Edit Data as well.",
    "plain": "لو البيانات في Excel، تحرير البيانات بيفتح الملف وبعد التحديث الرسم يمشي وراه.",
   },
   {
    "ar": "(نوع الرسم) الأعمدة للمقارنة والخط للزمن والدائري للنسب.",
    "en": "Columns compare, lines show time, pies show shares.",
    "plain": "الأعمدة بتقارن قيم، والخط بيوري الزمن، والدائري بيوري النسب.",
   },
   {
    "ar": "(تسميات البيانات) من (إضافة عنصر رسم).",
    "en": "Data labels are in Chart Elements.",
    "plain": "تسميات البيانات من إضافة عنصر رسم، وبتخلي الرقم يبان على العمود.",
   },
   {
    "ar": "(شبكة) الرسم بتتشال من (إضافة عنصر رسم).",
    "en": "Chart gridlines are removed from Chart Elements.",
    "plain": "شبكة الرسم بتشوش، فشيلها من إضافة عنصر رسم لو الأرقام مكتوبة.",
   },
   {
    "ar": "(الوسائط) من (إدراج) ثم (فيديو) ومن (هذا الجهاز) أو (على الإنترنت).",
    "en": "Media comes from Insert then Video, from This Device or Online.",
    "plain": "الفيديو من إدراج ثم فيديو، وتختار من هذا الجهاز أو من رابط على الإنترنت.",
   },
   {
    "ar": "(فيديو على الإنترنت) بيفشل من غير نت، فالأفضل تضمينه.",
    "en": "Online video fails without internet, so embedding is safer.",
    "plain": "فيديو على الإنترنت بيفشل من غير نت، فالأفضل تضمينه في الملف.",
   },
   {
    "ar": "(ضغط الوسائط) من (ملف) ثم (معلومات) بيصغّر الفيديو.",
    "en": "Compress Media under File then Info shrinks the video.",
    "plain": "ضغط الوسائط من ملف ثم معلومات بيصغّر الفيديو من غير ما تشيله.",
   },
   {
    "ar": "(التشغيل التلقائي) للفيديو من (تشغيل) ثم (تلقائي).",
    "en": "Video starts automatically from Playback then Automatically.",
    "plain": "التشغيل التلقائي من تشغيل ثم تلقائي، وده بيمنع نقرة زيادة في العرض.",
   },
   {
    "ar": "(الصوت) بيتسجل من (إدراج) ثم (صوت) ثم (تسجيل الصوت).",
    "en": "Audio is recorded from Insert then Audio then Record Sound.",
    "plain": "الصوت بيتسجل من إدراج ثم صوت ثم تسجيل الصوت، وبيتحفظ جوه الشريحة.",
   },
   {
    "ar": "(التعليقات) من (مراجعة) ثم (تعليق جديد).",
    "en": "Comments come from Review then New Comment.",
    "plain": "التعليق الجديد من مراجعة، وده بيبعت ملاحظتك للي بيراجع معاك.",
   },
   {
    "ar": "(حذف كل التعليقات) قبل العرض من (مراجعة).",
    "en": "Delete all comments before presenting, from Review.",
    "plain": "قبل العرض، حذف كل التعليقات من مراجعة عشان متبانش للجمهور.",
   },
   {
    "ar": "(مقارنة) بين نسختين من (مراجعة) ثم (مقارنة).",
    "en": "Compare two versions from Review.",
    "plain": "المقارنة بين نسختين من مراجعة، وبتوريك إيه اللي اتغير.",
   },
   {
    "ar": "(التعاون) في OneDrive بيسمح بتعديل نفس الملف.",
    "en": "Co-authoring in OneDrive lets several people edit the same file.",
    "plain": "التعاون على OneDrive بيسمح بتعديل نفس الملف من أكتر من شخص.",
   },
   {
    "ar": "(سجل الإصدارات) بيرجّع نسخة قديمة.",
    "en": "Version history restores an older copy.",
    "plain": "سجل الإصدارات بيرجّع نسخة قديمة لو التعديل الأخير ضاع الشغل.",
   },
   {
    "ar": "(حماية بكلمة سر) من (ملف) ثم (معلومات).",
    "en": "Password protection is under File then Info.",
    "plain": "حماية بكلمة سر من ملف ثم معلومات بتمنع حد يفتح العرض من غير إذن.",
   },
   {
    "ar": "(علامة المسودة) قبل التسليم من (عرض) ثم (رأس وتذييل).",
    "en": "A draft mark goes in View then Header and Footer.",
    "plain": "علامة المسودة من عرض ثم رأس وتذييل، وبتقول للناس دي نسخة مش نهائية.",
   },
   {
    "ar": "(ترقيم الشرائح) من (إدراج) ثم (رقم الشريحة).",
    "en": "Slide numbers come from Insert then Slide Number.",
    "plain": "ترقيم الشرائح من إدراج ثم رقم الشريحة، وبيتحط في المكان اللي تختاره.",
   },
   {
    "ar": "(التاريخ) في التذييل من (إدراج) ثم (رأس وتذييل).",
    "en": "The date in the footer is set from Insert then Header and Footer.",
    "plain": "التاريخ في التذييل من إدراج ثم رأس وتذييل، وبيتحدث لوحده لو اخترت.",
   },
   {
    "ar": "(الملاحظات) بتتطبع من (طباعة) ثم (مذكرات).",
    "en": "Notes print from Print then Notes Pages.",
    "plain": "الملاحظات بتتطبع من طباعة ثم مذكرات، وبتدي المتحدث نسخة مكتوبة.",
   },
   {
    "ar": "(الترويسة) في المذكرات بتتحط من (عرض) ثم (النسخة الرئيسية للمذكرات).",
    "en": "The notes header is set from View then Notes Master.",
    "plain": "ترويسة المذكرات بتتحط من عرض ثم النسخة الرئيسية للمذكرات.",
   },
   {
    "ar": "(المستند) بيتصدّر كـ (PDF) وبيتبعت قبل اليوم عشان المراجعة.",
    "en": "Export to PDF and send it ahead of the day for review.",
    "plain": "صدّر PDF وابعته قبل اليوم عشان المراجعة، لأن الملف بيتفتح على أي جهاز.",
   },
   {
    "ar": "(النسخة الاحتياطية) على فلاشة بتنجي العرض لو النت أو الجهاز فشل.",
    "en": "A copy on a stick saves the talk when the network or the machine fails.",
    "plain": "نسخة على فلاشة بتنجي العرض لو النت قطع أو الجهاز اتأخر في الفتح.",
   },
   {
    "ar": "(اختبار) العرض على شاشة القاعة قبل الوقت بيوري الألوان الحقيقية.",
    "en": "Testing on the room's own screen beforehand shows the real colours.",
    "plain": "اختبر العرض على شاشة القاعة، لأن الألوان على شاشتك مش زي البروجكتور.",
   },
   {
    "ar": "(الوقت) لكل شريحة بيساعد في التدريب، وأقل من دقيقة للشريحة عادة.",
    "en": "Per-slide timing helps rehearsal, and under a minute a slide is usual.",
    "plain": "خلي لكل شريحة وقت في التدريب، وأقل من دقيقة للشريحة عادة.",
   },
   {
    "ar": "(التدريب) بصوت عالي بيكشف الجمل الطويلة في الشرائح.",
    "en": "Rehearsing out loud exposes long sentences on the slides.",
    "plain": "التدريب بصوت عالي بيكشف الجمل الطويلة اللي بتبقى صعبة في الكلام.",
   },
   {
    "ar": "(الأسئلة) آخر العرض محتاجة شريحة فاضية أو كلمة شكر.",
    "en": "Questions at the end need a blank slide or a word of thanks.",
    "plain": "شريحة فاضية أو كلمة شكر في الآخر بتفتح مجال الأسئلة.",
   },
   {
    "ar": "(الطباعة الورقية) للملاحظات أفضل من الشاشة أثناء التقديم في قاعة صغيرة.",
    "en": "Printed notes beat a screen during a small-room talk.",
    "plain": "في قاعة صغيرة، الطباعة الورقية للملاحظات أسهل من الشاشة.",
   },
   {
    "ar": "(الشرائح) اللي فيها جدول كبير لازم تتقسم على شريحتين.",
    "en": "A slide with a big table belongs on two slides.",
    "plain": "الجدول الكبير بيتقسم على شريحتين، لأن تصغيره بيخلي الأرقام مش مقروءة.",
   },
   {
    "ar": "(الصور) الكبيرة بتكبر الملف، والضغط بيقلل الحجم.",
    "en": "Large pictures grow the file, and compressing reduces it.",
    "plain": "الصور الكبيرة بتكبر الملف، والضغط بيقلل الحجم من غير ما تشيلها.",
   },
   {
    "ar": "(الرسم) بيوضح الأرقام أسرع من الجدول.",
    "en": "A chart explains numbers faster than a table.",
    "plain": "الرسم بيوصل الأرقام أسرع من الجدول، لأن العين بتشوف الاتجاه على طول.",
   },
   {
    "ar": "(الجدول) للتفاصيل الدقيقة، والرسم للاتجاه.",
    "en": "Tables suit exact detail and charts suit the trend.",
    "plain": "الجدول للتفاصيل الدقيقة، والرسم للاتجاه العام، فمتخلطهمش.",
   },
   {
    "ar": "(الخط) أقل من 18 صغير جداً في القاعة، فكبره.",
    "en": "Type under 18 point is too small in a room; enlarge it.",
    "plain": "الخط أقل من 18 صغير في القاعة، والناس في آخر الصف مش هتقراه.",
   },
   {
    "ar": "(الألوان) الدالة على معنى واحد بتتكرر بنفس اللون في كل الشرائح.",
    "en": "A colour that means one thing stays that colour on every slide.",
    "plain": "لو لون معناه حاجة، كرره بنفس اللون في كل الشرائح عشان المعنى ميتلخبطش.",
   },
   {
    "ar": "(الأيقونات) بتساعد الفهم لو بسيطة ومتسقة.",
    "en": "Icons help understanding when they are simple and consistent.",
    "plain": "الأيقونات البسيطة المتسقة بتساعد الفهم، والكتير منها بيشتت.",
   },
   {
    "ar": "(الرسوم) المتحركة الكتير بتشتت، والحركة الواحدة كفاية.",
    "en": "Too much motion distracts; one animation is enough.",
    "plain": "الرسوم المتحركة الكتير بتشتت، وحركة واحدة على العنصر المهم كفاية.",
   },
   {
    "ar": "(العرض) من غير قراءة من الشريحة بيبقى أقوى.",
    "en": "Presenting without reading the slide is stronger.",
    "plain": "لما تتكلم من غير ما تقرا الشريحة، العرض بيبقى أقوى.",
   },
   {
    "ar": "(الملاحظات) بتتحمل الكلام اللي هتقوله، والشريحة بتحمل الفكرة.",
    "en": "The notes hold what you will say; the slide holds the idea.",
    "plain": "الملاحظات بتشيل الكلام اللي هتقوله، والشريحة بتشيل الفكرة بس.",
   }
  ],
  "presenting": [
   {
    "ar": "(الشريحة) الواحدة فكرة واحدة، ولو فيها فكرتين اتقسمت.",
    "en": "One slide, one idea; two ideas belong on two slides.",
    "plain": "الفكرة الواحدة في الشريحة بتخلي الجمهور يفتكرها، والاتنين بيتلخبطوا.",
   },
   {
    "ar": "(العنوان) بيقول الفكرة مش الموضوع العام.",
    "en": "The title states the idea, not the general topic.",
    "plain": "العنوان بيقول الفكرة مش الموضوع، فبدل شغلنا النهاردة اكتب إيه اللي اتغير.",
   },
   {
    "ar": "(الخط) في العنوان أكبر من النص بمرتين تقريباً.",
    "en": "Title type runs about twice the body size.",
    "plain": "خط العنوان أكبر من النص بمرتين تقريباً، فالعين تلاقي العنوان الأول.",
   },
   {
    "ar": "(النص) أقل من 6 أسطر في الشريحة.",
    "en": "Body text stays under six lines a slide.",
    "plain": "أكتر من ست أسطر في الشريحة بيخلي الناس تقرا بدل ما تسمعك.",
   },
   {
    "ar": "(السطر) أقل من 8 كلمات في المتوسط.",
    "en": "A line averages under eight words.",
    "plain": "لو السطر أطول من 8 كلمات، اختصره أو قسمه على سطرين.",
   },
   {
    "ar": "(القراءة) من آخر القاعة هي الاختبار الحقيقي للحجم.",
    "en": "Reading from the back of the room is the real size test.",
    "plain": "اقرا الشريحة من آخر القاعة، وده الاختبار الحقيقي لحجم الخط.",
   },
   {
    "ar": "(الصور) بتوضح الفكرة أسرع من النص.",
    "en": "Pictures carry an idea faster than text.",
    "plain": "الصورة بتوصل الفكرة أسرع من النص، بس لازم تكون واضحة من بعيد.",
   },
   {
    "ar": "(الصورة) الضعيفة أسوأ من عدمها.",
    "en": "A weak picture is worse than none.",
    "plain": "الصورة الضعيفة أسوأ من عدمها، لأنها بتاخد مساحة وتشوش.",
   },
   {
    "ar": "(الرسم) للأرقام والاتجاه، والجدول للتفاصيل الدقيقة.",
    "en": "A chart suits numbers and trends, a table suits exact detail.",
    "plain": "الأرقام الكتير بتبان في رسم، والتفاصيل الدقيقة في جدول صغير.",
   },
   {
    "ar": "(الألوان) بتقل عن أربعة في الشريحة.",
    "en": "Keep to fewer than four colours a slide.",
    "plain": "أكتر من أربع ألوان في الشريحة بيبقى مزعج، وثلاثة كفاية.",
   },
   {
    "ar": "(التباين) بين النص والخلفية لازم يكون واضح على البروجكتور.",
    "en": "Contrast between text and background must hold on a projector.",
    "plain": "اختبر التباين على البروجكتور، لأن الشاشة بتوري أكتر من البروجكتور.",
   },
   {
    "ar": "(الخلفية) الفاتحة مع نص غامق تنفع في قاعة منورة.",
    "en": "A light background with dark text suits a bright room.",
    "plain": "في قاعة منورة، الخلفية الفاتحة والنص الغامق بيقللوا الإبهار.",
   },
   {
    "ar": "(الخلفية) الغامقة مع نص فاتح تنفع في قاعة معتمة.",
    "en": "A dark background with light text suits a dim room.",
    "plain": "في قاعة معتمة، الخلفية الغامقة والنص الفاتح بيشتغلوا أحسن.",
   },
   {
    "ar": "(الصور) الخلفية الكاملة بتشتت لو النص فوقها.",
    "en": "A full-bleed background image distracts when text sits on it.",
    "plain": "صورة كاملة كخلفية بتشتت النص فوقها، فاستخدمها بس لو النص قليل.",
   },
   {
    "ar": "(الشعار) صغير في زاوية ثابتة في كل الشرائح.",
    "en": "The logo is small, in a fixed corner, on every slide.",
    "plain": "الشعار صغير في زاوية ثابتة في كل الشرائح، مش كبير في كل واحدة.",
   },
   {
    "ar": "(الترقيم) بيساعد اللي بيرجع لشريحة معينة.",
    "en": "Slide numbers help anyone referring back to a slide.",
    "plain": "رقم الشريحة بيساعد اللي بيرجع لشريحة معينة بعد العرض.",
   },
   {
    "ar": "(التاريخ) على الغلاف بيوري حداثة العرض.",
    "en": "The date on the cover shows how current the deck is.",
    "plain": "التاريخ على الغلاف بيقول للناس العرض ده حديث ولا قديم.",
   },
   {
    "ar": "(الغلاف) فيه عنوان واضح واسم المتحدث.",
    "en": "The cover carries a clear title and the speaker's name.",
    "plain": "الغلاف بعنوان واضح واسم المتحدث، وبلا زخرفة.",
   },
   {
    "ar": "(شريحة الأجندة) بتوري هيكل العرض.",
    "en": "An agenda slide shows the shape of the talk.",
    "plain": "شريحة الأجندة بتوري هيكل العرض، فالجمهور يعرف هو رايح فين.",
   },
   {
    "ar": "(شريحة الخلاصة) بتلخص النقاط في الآخر.",
    "en": "A summary slide collects the points at the end.",
    "plain": "شريحة الخلاصة بتعيد النقاط الأساسية قبل ما تسيب الجمهور.",
   },
   {
    "ar": "(شريحة الأسئلة) بتفتح المجال للنقاش.",
    "en": "A questions slide opens the discussion.",
    "plain": "شريحة الأسئلة بتفتح النقاش، وبتخلي الناس تعرف إنك خلصت.",
   },
   {
    "ar": "(الانتقالات) واحدة لكل الشرائح، وخفيفة.",
    "en": "One light transition across the deck.",
    "plain": "انتقال واحد خفيف على كل الشرائح، والتنويع بيبان غير منظم.",
   },
   {
    "ar": "(الحركة) على عنصر واحد بس في الشريحة عادة.",
    "en": "One animation an object is usually enough.",
    "plain": "حركة على عنصر واحد في الشريحة عادة كفاية، والباقي بيشتت.",
   },
   {
    "ar": "(الحركة) بتخدم الشرح مش العكس.",
    "en": "Animation serves the explanation, not the reverse.",
    "plain": "الحركة بتخدم الشرح، ولو مش بتضيف معنى شيلها.",
   },
   {
    "ar": "(الحركة) الزايدة بتخلي العرض بطيء.",
    "en": "Too much motion makes the talk slow.",
    "plain": "الحركة الزايدة بتطوّل العرض وبتخلي الجمهور يستنى بدل ما يسمع.",
   },
   {
    "ar": "(العرض) بيمشي بسرعة مناسبة، والشريحة مش سكريبت.",
    "en": "The talk keeps a steady pace; the slide is not a script.",
    "plain": "الشريحة مش سكريبت، فالكلام يجي منك مش من الشاشة.",
   },
   {
    "ar": "(المتحدث) بيبص للجمهور مش للشاشة.",
    "en": "The speaker looks at the room, not the screen.",
    "plain": "بص للجمهور مش للشاشة، لأن الشاشة مش بتسمعك.",
   },
   {
    "ar": "(الصوت) بيوصل لآخر القاعة، والميكروفون لو القاعة كبيرة.",
    "en": "The voice reaches the back, with a microphone in a big room.",
    "plain": "لو القاعة كبيرة، استخدم ميكروفون، لأن الصوت مش بيوصل لوحده.",
   },
   {
    "ar": "(الوقت) لكل شريحة دقيقة تقريباً في عرض عادي.",
    "en": "About a minute a slide suits an ordinary talk.",
    "plain": "دقيقة للشريحة تقريباً في عرض عادي، والزيادة بتطوّل من غير فايدة.",
   },
   {
    "ar": "(التدريب) مرة على الأقل قبل اليوم.",
    "en": "Rehearse at least once before the day.",
    "plain": "اتدرب مرة على الأقل قبل اليوم، عشان تعرف إيقاعك.",
   },
   {
    "ar": "(التدريب) بصوت عالي بيكشف الجمل الطويلة.",
    "en": "Rehearsing aloud exposes long sentences.",
    "plain": "التدريب بصوت عالي بيكشف الجمل اللي بتتلخبط فيها.",
   },
   {
    "ar": "(الأسئلة) بتتجاوب باختصار وبدون جدال.",
    "en": "Questions get short answers, without argument.",
    "plain": "جاوب الأسئلة باختصار، ولو السؤال محتاج تفصيل قول هبعته بعدين.",
   },
   {
    "ar": "(الوقت) بيخلص قبله بخمس دقايق كاحتياط.",
    "en": "Finish five minutes early as a buffer.",
    "plain": "سيب خمس دقايق احتياط في الآخر، لأن الأسئلة بتاخد وقت.",
   },
   {
    "ar": "(الملف) بيتحفظ على فلاشة وعلى السحابة.",
    "en": "The file is saved on a stick and in the cloud.",
    "plain": "خلي الملف على فلاشة وعلى السحابة، لأن الفلاشة بتضيع والسحابة محتاجة نت.",
   },
   {
    "ar": "(الملف) بيتصدّر PDF كنسخة احتياطية.",
    "en": "The deck is exported to PDF as a backup.",
    "plain": "صدّر PDF كنسخة احتياطية، لأن الشكل بيتفتح على أي جهاز.",
   },
   {
    "ar": "(الملف) بيتفتح على جهاز القاعة قبل الوقت.",
    "en": "The file is opened on the room's machine beforehand.",
    "plain": "افتح الملف على جهاز القاعة قبل الوقت، لأن النسخ والخطوط بتختلف.",
   },
   {
    "ar": "(الخطوط) الغريبة بتتغير على الأجهزة التانية.",
    "en": "Unusual fonts change on other machines.",
    "plain": "لو الخط مش موجود على جهاز القاعة، الشكل بيتغير، فتأكد أو ضمّن الخطوط.",
   },
   {
    "ar": "(الفيديو) بيتضمن جوه الملف لو النت مش مضمون.",
    "en": "Video is embedded when the network is not guaranteed.",
    "plain": "ضمّن الفيديو جوه الملف، لأن النت في القاعات مش مضمون.",
   },
   {
    "ar": "(الصوت) بيتظبط على مكبر القاعة قبل العرض.",
    "en": "The sound is checked on the room's speaker beforehand.",
    "plain": "ظبط الصوت على مكبر القاعة قبل العرض، لأن مستوى اللابتوب مش هو.",
   },
   {
    "ar": "(الريموت) بيتجرب قبل البدء.",
    "en": "The clicker is tested before starting.",
    "plain": "جرب الريموت قبل البدء، لأنه بيخلص بطارية في أسوأ وقت.",
   },
   {
    "ar": "(الشاشة) الممتدة بتخلي عرض الحاضر يشتغل.",
    "en": "Extended display is what makes Presenter View work.",
    "plain": "الشاشة الممتدة ضرورية لعرض الحاضر، وإلا الملاحظات هتبان للجمهور.",
   },
   {
    "ar": "(عرض الحاضر) بيوري الملاحظات والوقت.",
    "en": "Presenter View shows the notes and the clock.",
    "plain": "عرض الحاضر بيوريك الملاحظات والوقت وانت بتعرض.",
   },
   {
    "ar": "(القلم) أثناء العرض للتوضيح على الشريحة.",
    "en": "The pen during a show marks up the slide.",
    "plain": "القلم أثناء العرض للتوضيح، وCtrl+E بيمسح اللي رسمته.",
   },
   {
    "ar": "(الشاشة السوداء) بتستخدم لما تسأل الجمهور.",
    "en": "The black screen is for when you ask the room a question.",
    "plain": "الشاشة السوداء بتستخدم لما تسأل الجمهور أو تشرح من غير شريحة.",
   },
   {
    "ar": "(النط) لشريحة معينة بالرقم أثناء العرض.",
    "en": "Jump to a slide by its number during the show.",
    "plain": "اكتب رقم الشريحة ودوس Enter للانتقال، وده أسرع من التالي والتالي.",
   },
   {
    "ar": "(الشرائح المخفية) بتحتفظ بالتفاصيل اللي مش هتتعرض.",
    "en": "Hidden slides keep detail you will not show.",
    "plain": "الشرائح المخفية بتحتفظ بالتفاصيل اللي مش هتعرضها، ومش بتتشال من الملف.",
   },
   {
    "ar": "(عرض مخصص) بيختار شرائح لجمهور مختلف.",
    "en": "A custom show picks slides for a different audience.",
    "plain": "العرض المخصص بيجمع شرائح لجمهور مختلف، فمش محتاج ملف تاني.",
   },
   {
    "ar": "(الطباعة) كمذكرات بتدي الجمهور نسخة.",
    "en": "Printing notes pages gives the room a copy.",
    "plain": "طباعة المذكرات بتدي الجمهور نسخة من الشرائح والملاحظات.",
   },
   {
    "ar": "(الطباعة) 3 شرائح في الصفحة مع مساحة للكتابة.",
    "en": "Three slides a page leaves room for notes.",
    "plain": "ثلاث شرائح في الصفحة مع مساحة للكتابة بتخلي الجمهور يكتب ملاحظاته.",
   },
   {
    "ar": "(المذكرات) للمتحدث مش للجمهور.",
    "en": "Notes pages are for the speaker, not the room.",
    "plain": "المذكرات للمتحدث مش للجمهور، فمتوزعهاش عليهم.",
   },
   {
    "ar": "(الملف) بيتشارك كرابط للمراجعة.",
    "en": "The deck is shared as a link for review.",
    "plain": "شارك الملف كرابط للمراجعة، فالتعليقات بتتجمع في مكان واحد.",
   },
   {
    "ar": "(التعليقات) بتتجمع قبل الاعتماد.",
    "en": "Comments gather before sign-off.",
    "plain": "قبل الاعتماد، اجمع التعليقات كلها ورد عليها، وإلا بتضيع.",
   },
   {
    "ar": "(التعاون) بيحتاج اتفاق على الأقسام.",
    "en": "Co-authoring needs the sections agreed.",
    "plain": "التعاون محتاج اتفاق على الأقسام، عشان كل واحد يشتغل في جزء.",
   },
   {
    "ar": "(سجل الإصدارات) بيرجّع نسخة قبل أي تعديل كبير.",
    "en": "Version history restores a copy before a big edit.",
    "plain": "قبل أي تعديل كبير، خد نسخة من سجل الإصدارات عشان ترجع لها.",
   },
   {
    "ar": "(الأرشفة) باسم وتاريخ في مجلد المشروع.",
    "en": "Archiving uses a name and date in the project folder.",
    "plain": "الأرشفة باسم وتاريخ في مجلد المشروع، فتلاقي النسخة الصح بعدين.",
   },
   {
    "ar": "(الشريحة) الفاضية بتدي وقفة للتنفس.",
    "en": "A blank slide gives the room a pause.",
    "plain": "الشريحة الفاضية بتدي وقفة للتنفس، وبتخلي الجمهور يستوعب اللي قبله.",
   },
   {
    "ar": "(النص) الغامق بيتحط على الكلمات المفتاحية بس.",
    "en": "Bold marks the key words only.",
    "plain": "لو العرض طويل، قسمه أقسام، فالأقسام بتنظم الانتقال بين الأجزاء.",
   },
   {
    "ar": "(الخط) المائل بيتقلل، لأنه بيتقري أصعب على البروجكتور.",
    "en": "Italic is used sparingly; it reads worse on a projector.",
    "plain": "الخط المائل بيتقري أصعب على البروجكتور، فاستخدمه للتأكيد مش للنص كله.",
   },
   {
    "ar": "(الخط) التحته خط بيتقلل، لأنه بيتلخبط مع الروابط.",
    "en": "Underline is used sparingly; it reads like a link.",
    "plain": "التحته خط بيتلخبط مع الروابط، فلو مش رابط استخدم الغامق بداله.",
   },
   {
    "ar": "(الحروف) الكابيتال الكتير بتصعب القراءة.",
    "en": "Long runs of capitals are hard to read.",
    "plain": "الحروف الكابيتال الكتير بتصعب القراءة، لأن كل الحروف بنفس الارتفاع.",
   },
   {
    "ar": "(المحاذاة) لليسار للعربي ولليمين للإنجليزي حسب اللغة.",
    "en": "Alignment follows the language: right for Arabic, left for English.",
    "plain": "خلي المحاذاة حسب اللغة، لليسار في العربي ولليمين في الإنجليزي.",
   },
   {
    "ar": "(النص) المختلط عربي وإنجليزي بيتظبط اتجاهه لكل مربع.",
    "en": "Mixed Arabic and English needs the direction set per text box.",
    "plain": "لو النص مختلط عربي وإنجليزي، ظبط اتجاه كل مربع نص لوحده.",
   },
   {
    "ar": "(الأرقام) العربية والهندية بتتوحد في العرض كله.",
    "en": "Arabic and Hindi digits stay consistent across the deck.",
    "plain": "اختار شكل أرقام واحد، عربي أو هندي، وثبت عليه في العرض كله.",
   },
   {
    "ar": "(الخط) العربي الكبير بيحتاج مساحة أكبر بين السطور.",
    "en": "Large Arabic type needs more line spacing.",
    "plain": "الخط العربي الكبير محتاج مسافة أكبر بين السطور، وإلا الحروف تلمس بعضها.",
   },
   {
    "ar": "(الخط) المزخرف بيتحط في العنوان بس.",
    "en": "A decorative face belongs in the title only.",
    "plain": "الخط المزخرف بيتحط في العنوان بس، وفي النص بيصعّب القراءة.",
   },
   {
    "ar": "(الترجمة) للعرض بتتم قبل اليوم مش فيه.",
    "en": "Translating a deck happens before the day, not during it.",
    "plain": "لو العرض عربي وهيتترجم، اترجمه قبل اليوم مش وانت بتعرض.",
   },
   {
    "ar": "(الشرائح) العربية بتتقرا من اليمين للشمال في التخطيط.",
    "en": "Arabic slides read right to left in the layout.",
    "plain": "في التخطيط العربي الشرائح بتتقرا من اليمين للشمال، فخلي العناصر على نفس الترتيب.",
   },
   {
    "ar": "(الجدول) العربي بيعكس ترتيب الأعمدة.",
    "en": "An Arabic table reverses the column order.",
    "plain": "الجدول العربي بيعكس ترتيب الأعمدة، فالأول يبقى على اليمين.",
   },
   {
    "ar": "(الرسم) العربي بيحتاج تسميات واضحة.",
    "en": "An Arabic chart needs clear labels.",
    "plain": "الرسم العربي محتاج تسميات واضحة، وإلا المحاور تبقى مش مفهومة.",
   },
   {
    "ar": "(المصدر) تحت الرسم أو الجدول في كل شريحة.",
    "en": "The source sits under the chart or table on every slide.",
    "plain": "المصدر بيتحط تحت الرسم أو الجدول في كل شريحة، عشان الأرقام تبقى موثقة.",
   },
   {
    "ar": "(الأرقام) بتتقرب لخانتين في العرض.",
    "en": "Figures round to two decimals on a slide.",
    "plain": "الأرقام في العرض بتتقرب لخانتين، لأن الدقة الزيادة بتشوش.",
   },
   {
    "ar": "(الوحدة) بتتكتب جنب الرقم في العرض.",
    "en": "The unit goes beside the number on a slide.",
    "plain": "الوحدة بتتكتب جنب الرقم، لأن 500 لوحدها ملهاش معنى.",
   },
   {
    "ar": "(اللون) الأحمر للتحذير والأخضر للإيجابي في العرض كله.",
    "en": "Red warns and green confirms, across the whole deck.",
    "plain": "لما تحدد لون لمعنى، خليه ثابت: أحمر تحذير وأخضر إيجابي في العرض كله.",
   },
   {
    "ar": "(الأيقونات) بسيطة ومتسقة في الحجم.",
    "en": "Icons stay simple and the same size.",
    "plain": "الأيقونات بسيطة وبنفس الحجم، وإلا الشكل يبقى مليان اختلافات.",
   },
   {
    "ar": "(الصور) بنفس النسبة عشان متتشوهش.",
    "en": "Pictures keep their aspect ratio so they do not distort.",
    "plain": "الصور بنفس النسبة عشان متتشوهش، والتمدد بيبان فوراً.",
   },
   {
    "ar": "(الصور) بجودة كافية للطباعة لو هتتطبع.",
    "en": "Images carry enough resolution if the deck will be printed.",
    "plain": "لو العرض هيتطبع، استخدم صور بجودة كافية للطباعة.",
   },
   {
    "ar": "(الخلفية) البسيطة بتخلي النص أوضح.",
    "en": "A plain background makes the text clearer.",
    "plain": "الخلفية البسيطة بتخلي النص أوضح، والخلفية المزدحمة بتاكل النص.",
   },
   {
    "ar": "(التصميم) المتسق أهم من الزخرفة.",
    "en": "A consistent design matters more than decoration.",
    "plain": "التصميم المتسق أهم من الزخرفة، لأن التكرار هو اللي بيبان احترافي.",
   },
   {
    "ar": "(الشريحة) الأولى بتحدد التوقع، فخليها واضحة.",
    "en": "The first slide sets the expectation, so keep it clear.",
    "plain": "الشريحة الأولى بتحدد توقع الجمهور، فخليها واضحة من أول نظرة.",
   },
   {
    "ar": "(الشريحة) الأخيرة بتسيب انطباع، فخليها خلاصة.",
    "en": "The last slide leaves the impression, so make it a summary.",
    "plain": "الشريحة الأخيرة بتسيب الانطباع الأخير، فخليها خلاصة مش صورة.",
   },
   {
    "ar": "(العرض) القصير بيفضل على الطويل في التدريب.",
    "en": "In training, a short deck beats a long one.",
    "plain": "العرض القصير بيفضل على الطويل، لأن الوقت بيتحسب على الجمهور مش عليك.",
   },
   {
    "ar": "(الشرح) بيتم في الكلام مش في الشريحة.",
    "en": "The explanation happens in speech, not on the slide.",
    "plain": "الشرح في الكلام، والشريحة بتحمل النقطة بس.",
   },
   {
    "ar": "(الشريحة) اللي فيها كلام كتير بتتحول لمذكرة.",
    "en": "A slide with too much text becomes a handout instead.",
    "plain": "لو الشريحة فيها كلام كتير، حوّلها لمذكرة مكتوبة وخفف الشريحة.",
   },
   {
    "ar": "(المذكرة) بتتطبع وتتوزع بعد العرض.",
    "en": "The handout prints and goes out after the talk.",
    "plain": "المذكرة بتتطبع وتتوزع بعد العرض، فالناس تقرا التفاصيل في وقتها.",
   },
   {
    "ar": "(الأسئلة) الشائعة بتتحضر في المذكرة.",
    "en": "Common questions are prepared in the notes.",
    "plain": "الأسئلة الشائعة بتحضرها في المذكرة، فمش بتتكرر في كل عرض.",
   },
   {
    "ar": "(التغذية) الراجعة بتتجمع بعد العرض للتحسين.",
    "en": "Feedback is gathered after the talk to improve it.",
    "plain": "التغذية الراجعة بتتجمع بعد العرض، وبتحدد إيه اللي يتصلح في المرة الجاية.",
   },
   {
    "ar": "(العرض) بيتحدث كل ترم بالبيانات الجديدة.",
    "en": "The deck is updated each term with the new numbers.",
    "plain": "العرض بيتحدث كل ترم بالبيانات الجديدة، وإلا بيبقى قديم.",
   },
   {
    "ar": "(القالب) الموحد للمركز بيوفر وقت كل عرض.",
    "en": "The centre's own template saves time on every deck.",
    "plain": "قالب المركز الموحد بيوفر وقت كل عرض، وبيخلي الشكل واحد.",
   },
   {
    "ar": "(القالب) فيه الغلاف والخطوط والألوان.",
    "en": "The template carries the cover, the fonts and the colours.",
    "plain": "القالب فيه الغلاف والخطوط والألوان، فأي حد يبدأ منه.",
   },
   {
    "ar": "(القالب) بيتحدث مرة ويتطبق على الكل.",
    "en": "The template is updated once and applies everywhere.",
    "plain": "القالب بيتحدث مرة ويتطبق على العروض الجديدة، مش على القديمة.",
   },
   {
    "ar": "(الطباعة) بالأبيض والأسود بتغير الألوان، فاختبر قبلها.",
    "en": "Black and white printing changes the colours, so test it first.",
    "plain": "الطباعة بالأبيض والأسود بتغير الألوان، فاختبر قبل ما تطبع.",
   },
   {
    "ar": "(الطباعة) على ورق عادي بتوفر في المسودات.",
    "en": "Plain paper saves money on drafts.",
    "plain": "الطباعة على ورق عادي بتوفر في المسودات، والورق الحلو للنسخة النهائية.",
   },
   {
    "ar": "(الملف) الكبير بيتقسم لو المحتوى كتير.",
    "en": "A big deck splits when there is too much content.",
    "plain": "لو الملف كبر أوي، اقسمه لملفين عشان يفتح بسرعة.",
   },
   {
    "ar": "(الوقت) بيتوزع على الأقسام قبل الكتابة.",
    "en": "Time is allocated to sections before writing.",
    "plain": "وزّع الوقت على الأقسام قبل ما تبدأ الكتابة، وإلا جزء ياخد العرض كله.",
   },
   {
    "ar": "(الأقسام) بتخلي التنقل أسهل في العرض الطويل.",
    "en": "Sections make a long deck easier to navigate.",
    "plain": "الأقسام بتخلي التنقل أسهل في العرض الطويل، وتنقل بينها بضغطة.",
   },
   {
    "ar": "(الملاحظات) بتتكتب لكل شريحة قبل اليوم.",
    "en": "Notes are written for every slide before the day.",
    "plain": "الملاحظات بتتكتب لكل شريحة قبل اليوم، مش وانت بتعرض.",
   },
   {
    "ar": "(التدريب) قدام شخص بيوري المشاكل الحقيقية.",
    "en": "Rehearsing to a person exposes the real problems.",
    "plain": "اتدرب قدام شخص، لأنه هيشوف المشاكل اللي انت متعوّد عليها.",
   },
   {
    "ar": "(الأسئلة) الصعبة بتتحضر بإجابة مختصرة.",
    "en": "Hard questions get a short prepared answer.",
    "plain": "جهز إجابة مختصرة للأسئلة الصعبة، بدل ما تتلخبط في القاعة.",
   },
   {
    "ar": "(الخطأ) في الشريحة بيتصلح قبل العرض مش فيه.",
    "en": "A mistake on a slide is fixed before the talk, not during it.",
    "plain": "الخطأ في الشريحة بيتصلح قبل العرض، لأن التصحيح وسط العرض بيبان.",
   },
   {
    "ar": "(الملف) بيتفتح من المسار الصحيح مش من الإيميل.",
    "en": "The file opens from its own folder, not from an email.",
    "plain": "افتح الملف من المسار الصح، مش من الإيميل، عشان النسخة المرفقة ممكن تكون قديمة.",
   },
   {
    "ar": "(النسخة) الاحتياطية بتتحط على الفلاشة قبل الخروج.",
    "en": "The backup copy goes on the stick before leaving.",
    "plain": "قبل ما تخرج، اتأكد إن النسخة الاحتياطية على الفلاشة.",
   },
   {
    "ar": "(الشاشة) بتتجرب قبل بداية العرض بعشر دقايق.",
    "en": "The display is tested ten minutes before the talk.",
    "plain": "جرب الشاشة قبل بداية العرض بعشر دقايق، لأن مشاكل العرض بتحصل في أول دقيقة.",
   },
   {
    "ar": "(الصوت) بيبان على الشاشة إن كان شغال.",
    "en": "The screen shows whether the sound is working.",
    "plain": "اتأكد إن الصوت شغال من علامة الصوت على الشاشة قبل ما تبدأ.",
   },
   {
    "ar": "(التسجيل) للعرض بيفيد اللي غاب.",
    "en": "Recording the talk helps whoever missed it.",
    "plain": "تسجيل العرض بيفيد اللي غاب، وبيبقى مرجع للمرة الجاية.",
   },
   {
    "ar": "(الفيديو) المسجل بيتشارك بعد العرض.",
    "en": "The recorded video is shared after the talk.",
    "plain": "الفيديو المسجل بيتشارك بعد العرض، في اللي فاته يشوفه.",
   },
   {
    "ar": "(الملف) بيتصدّر كـ PDF للمشاركة الواسعة.",
    "en": "The deck exports to PDF for wide sharing.",
    "plain": "صدّر PDF للمشاركة الواسعة، لأنه بيتفتح على أي جهاز.",
   },
   {
    "ar": "(الرابط) للمشاركة بيحدد صلاحية القراءة.",
    "en": "A sharing link sets read permission.",
    "plain": "الرابط للمشاركة بتحدد صلاحية القراءة بس، وإلا حد يعدل العرض.",
   },
   {
    "ar": "(الملف) بيتحفظ باسم فيه الموضوع والتاريخ.",
    "en": "The file is saved with the subject and the date in its name.",
    "plain": "اسم الملف فيه الموضوع والتاريخ، فتعرف النسخة الصح بعدين.",
   },
   {
    "ar": "(المجلد) بيتقسم بالفصل أو المشروع.",
    "en": "Folders split by term or project.",
    "plain": "المجلد بيتقسم بالفصل أو المشروع، عشان تلاقي العرض بسرعة.",
   },
   {
    "ar": "(المراجعة) بتتم مع مدرس تاني قبل العرض.",
    "en": "A second teacher reviews the deck before the talk.",
    "plain": "خلي مدرس تاني يراجع العرض، لأنه هيشوف الافتراضات اللي انت واخدها مسلم.",
   },
   {
    "ar": "(التحديث) للبيانات بيتعمل قبل كل عرض.",
    "en": "The data is refreshed before every talk.",
    "plain": "حدّث البيانات قبل كل عرض، لأن رقم من الترم اللي فات بيبقى غلط.",
   },
   {
    "ar": "(الأرقام) في الشرائح بتتراجع مع المصدر.",
    "en": "Figures on the slides are checked against the source.",
    "plain": "راجع الأرقام مع المصدر، لأن رقم واحد غلط بيسحب ثقة الجمهور كله.",
   },
   {
    "ar": "(الملف) النهائي بيتأرشف بعد العرض.",
    "en": "The final file is archived after the talk.",
    "plain": "بعد العرض، أرشف الملف في مجلد الفصل عشان يبقى مرجع.",
   },
   {
    "ar": "(الملاحظات) من الجمهور بتتوثق للتحسين.",
    "en": "Audience notes are recorded for improvement.",
    "plain": "اكتب ملاحظات الجمهور بعد العرض، لأنها أهم من أي تخطيط.",
   },
   {
    "ar": "(النسخة) الجاية من العرض بتبدأ من الملاحظات دي.",
    "en": "The next version starts from those notes.",
    "plain": "النسخة الجاية بتبدأ من الملاحظات دي، فالعرض بيتحسن كل مرة.",
   },
   {
    "ar": "(الشرائح) اللي فيها صور بس بتوصل أسرع من النص.",
    "en": "Slides of pictures alone land faster than text.",
    "plain": "الشريحة اللي فيها صورة واحدة بتوصل أسرع من شريحة مليانة نص.",
   },
   {
    "ar": "(العرض) التفاعلي بيسأل الجمهور في النص.",
    "en": "An interactive talk asks the room questions along the way.",
    "plain": "العرض التفاعلي بيسأل الجمهور، فبيخليهم يشاركوا بدل ما يسمعوا بس.",
   },
   {
    "ar": "(السؤال) في الشريحة بيفتح نقاش.",
    "en": "A question on the slide opens the discussion.",
    "plain": "سؤال في الشريحة بيفتح نقاش، وبيكسر رتابة العرض.",
   },
   {
    "ar": "(الشريحة) اللي فيها سؤال واحد أوضح من اللي فيها عشرة.",
    "en": "One question a slide reads clearer than ten.",
    "plain": "سؤال واحد في الشريحة أوضح من عشرة، لأن الجمهور بيركز على واحد.",
   }
  ],
  "delivery": [
   {
    "ar": "(مربع النص) بيتكبر بالسحب من زاويته مع Shift للحفاظ على النسبة.",
    "en": "A text box resizes by its corner, with Shift to keep the proportion.",
    "plain": "لما تسحب زاوية مربع النص، Shift بيحافظ على النسبة.",
   },
   {
    "ar": "(الخط) في مربع النص بيتظبط من (الصفحة الرئيسية) زي أي نص.",
    "en": "Text in a box is formatted from Home like any other text.",
    "plain": "الخط في مربع النص بيتظبط من الصفحة الرئيسية زي أي نص تاني.",
   },
   {
    "ar": "(المسافة) بين السطور من (فقرة) وبتأثر على القراءة.",
    "en": "Line spacing is in Paragraph and affects readability.",
    "plain": "المسافة بين السطور من فقرة، والضيقة بتخلي القراءة صعبة.",
   },
   {
    "ar": "(المسافة) قبل وبعد الفقرة أنضف من سطر فاضي.",
    "en": "Space before and after a paragraph reads cleaner than an empty line.",
    "plain": "المسافة قبل وبعد الفقرة أنضف من سطر فاضي، وبتدي نفس النتيجة.",
   },
   {
    "ar": "(النص) في العنصر النائب بياخد تنسيق التخطيط.",
    "en": "Text in a placeholder takes the layout's formatting.",
    "plain": "النص في العنصر النائب بياخد تنسيق التخطيط، فمش محتاج تنسقه كل مرة.",
   },
   {
    "ar": "(إعادة تعيين) بترجّع التنسيق للتخطيط لو اتلخبط.",
    "en": "Reset returns the formatting to the layout when it drifts.",
    "plain": "لو التنسيق اتلخبط، إعادة تعيين بترجّعه للتخطيط الأصلي.",
   },
   {
    "ar": "(التخطيط) بيتغير من (الصفحة الرئيسية) والنص بيفضل.",
    "en": "Changing the layout from Home keeps the text.",
    "plain": "لما تغير التخطيط من الصفحة الرئيسية، النص اللي كتبته بيفضل زي ما هو.",
   },
   {
    "ar": "(الشرائح) بترث الخط من النسخة الرئيسية.",
    "en": "Slides inherit the type from the master.",
    "plain": "الشرائح بتاخد الخط من النسخة الرئيسية، فالتعديل هناك بيمشي على الكل.",
   },
   {
    "ar": "(الخط) اليدوي بيتغلب على خط النسخة الرئيسية.",
    "en": "Manual type overrides the master's type.",
    "plain": "لو نسقت الخط بإيدك، ده بيتغلب على خط النسخة الرئيسية.",
   },
   {
    "ar": "(إعادة تعيين) بتشيل التنسيق اليدوي.",
    "en": "Reset removes the manual formatting.",
    "plain": "إعادة تعيين بتشيل التنسيق اليدوي، فترجع لشكل التخطيط.",
   },
   {
    "ar": "(المخطط التفصيلي) في (عرض) بيسهل كتابة المحتوى بسرعة.",
    "en": "Outline view makes writing the content fast.",
    "plain": "المخطط التفصيلي في عرض بيسهل كتابة المحتوى كله بسرعة من غير تصميم.",
   },
   {
    "ar": "(النسخ) من المخطط التفصيلي بياخد النص بس.",
    "en": "Copying from the outline takes the text only.",
    "plain": "لما تنسخ من المخطط التفصيلي، بياخد النص بس من غير تنسيق.",
   },
   {
    "ar": "(الاستيراد) من مستند Word بياخد العناوين كشرائح.",
    "en": "Importing from Word takes the headings as slides.",
    "plain": "لو عندك مستند Word، استيراده بياخد العناوين كشرائح جاهزة.",
   },
   {
    "ar": "(التصدير) لمستند Word بيطلع النص والصور.",
    "en": "Exporting to Word gives the text and the pictures.",
    "plain": "التصدير لمستند Word بيطلع النص والصور، فتقدر توزعه كمذكرة.",
   },
   {
    "ar": "(المذكرات) بتتصدر لمستند Word للتوزيع.",
    "en": "Notes export to Word for handouts.",
    "plain": "المذكرات بتتصدر لمستند Word، فتقدر تعدلها وتطبعها.",
   },
   {
    "ar": "(الشرائح) في (عرض) بتتقفل وتتفتح بسهولة.",
    "en": "The slide pane collapses and reopens easily.",
    "plain": "الشرائح في عرض بتتقفل وتتفتح، فتكسب مساحة للشريحة.",
   },
   {
    "ar": "(الجزء) الجانبي بيتقفل لمساحة أكبر.",
    "en": "The side pane closes for more room.",
    "plain": "الجزء الجانبي بيتقفل لما تحتاج مساحة أكبر للشريحة.",
   },
   {
    "ar": "(التكبير) لـ 100% بيرجّع الحجم الطبيعي.",
    "en": "Zoom to 100% returns the normal size.",
    "plain": "لو الشريحة بانت صغيرة، التكبير لـ 100% بيرجع الحجم الطبيعي.",
   },
   {
    "ar": "(المسطرة) بتظهر من (عرض) وبتساعد في المحاذاة.",
    "en": "The ruler shows from View and helps alignment.",
    "plain": "المسطرة بتظهر من عرض وبتساعدك تحاذي العناصر على خط واحد.",
   },
   {
    "ar": "(الشبكة) بتظهر من (عرض) وبتساعد في التوزيع.",
    "en": "The grid shows from View and helps spacing.",
    "plain": "الشبكة من عرض بتساعدك توزع العناصر بمسافات متساوية.",
   },
   {
    "ar": "(الأدلة) الذكية بتظهر لوحدها أثناء السحب.",
    "en": "Smart guides appear while dragging.",
    "plain": "الأدلة الذكية بتظهر لوحدها وانت بتسحب، وبتقولك العنصر متحاذي مع إيه.",
   },
   {
    "ar": "(Alt) مع السحب بيمنع الالتصاق بالشبكة.",
    "en": "Alt while dragging stops snapping to the grid.",
    "plain": "Alt مع السحب بيمنع الالتصاق بالشبكة، فتحرك بحرية.",
   },
   {
    "ar": "(السهم) بيمشي بكسل واحد مع Ctrl.",
    "en": "An arrow key moves one step, finer with Ctrl.",
    "plain": "Ctrl مع الأسهم بيحرك العنصر بكسل واحد، وده للمحاذاة الدقيقة.",
   },
   {
    "ar": "(التحديد) المتعدد بـ Shift أو Ctrl.",
    "en": "Shift and Ctrl select several objects.",
    "plain": "Shift أو Ctrl مع الضغط بيحددوا أكتر من عنصر في نفس الوقت.",
   },
   {
    "ar": "(تحديد الكل) بـ Ctrl+A جوه الشريحة.",
    "en": "Ctrl+A selects everything on the slide.",
    "plain": "Ctrl+A جوه الشريحة بيحدد كل العناصر اللي فيها.",
   },
   {
    "ar": "(ترتيب) العناصر بيتظبط من (ترتيب) في (تنسيق).",
    "en": "Object order is set from Arrange in Format.",
    "plain": "ترتيب العناصر من تنسيق بيحدد مين قدام مين، وده بيفرق لو متراكبين.",
   },
   {
    "ar": "(المحاذاة) للشريحة كلها بتختار (محاذاة للشريحة).",
    "en": "Align to the slide is an option in the Align menu.",
    "plain": "محاذاة للشريحة بتخلي العناصر تترتب على الشريحة مش على بعضها.",
   },
   {
    "ar": "(المركز) الأفقي والرأسي بيتم من (محاذاة) ثم (توسيط).",
    "en": "Centring both ways comes from Align then Middle.",
    "plain": "توسيط العنصر أفقي ورأسي من محاذاة، فالشكل يبقى في النص بالظبط.",
   },
   {
    "ar": "(النسبة) بين العناصر بتتحافظ بـ Shift أثناء التغيير.",
    "en": "Shift keeps proportions while resizing.",
    "plain": "Shift أثناء تغيير الحجم بيحافظ على النسبة، وإلا الشكل يتشوه.",
   },
   {
    "ar": "(القص) للصورة بيتعمل من (قص) وبيتشال من (إعادة تعيين الصورة).",
    "en": "Crop is undone by Reset Picture.",
    "plain": "القص بيتشال بـ إعادة تعيين الصورة، فترجع الصورة كاملة من غير ما تدرجها تاني.",
   },
   {
    "ar": "(الضغط) بيصغّر الملف من غير ما يبان في الشاشة.",
    "en": "Compression shrinks the file without showing on screen.",
    "plain": "الضغط بيصغّر الملف من غير ما يبان في الشاشة، فمش بيأثر على العرض.",
   },
   {
    "ar": "(الخلفية) الشفافة للصورة بتتشال من (إزالة الخلفية).",
    "en": "A picture's background is removed with Remove Background.",
    "plain": "الخلفية الشفافة للصورة بتتشال من إزالة الخلفية، ومش محتاج برنامج صور.",
   },
   {
    "ar": "(تأثيرات) الصورة من (تنسيق الصورة).",
    "en": "Picture effects are in Picture Format.",
    "plain": "تأثيرات الصورة زي الظل والانعكاس من تنسيق الصورة.",
   },
   {
    "ar": "(الحدود) للصورة من (حدود الصورة).",
    "en": "Picture borders are in Picture Border.",
    "plain": "الحدود للصورة من حدود الصورة، وبتديها إطار واضح.",
   },
   {
    "ar": "(الظل) للصورة من (تأثيرات الصورة).",
    "en": "Picture shadows are in Picture Effects.",
    "plain": "الظل للصورة من تأثيرات الصورة، وبيخليها تبان مرفوعة عن الخلفية.",
   },
   {
    "ar": "(الترتيب) بين الصور والنص مهم للقراءة.",
    "en": "The order of pictures and text matters for reading.",
    "plain": "ترتيب الصور والنص مهم، لأن النص فوق صورة مشبعة بيضيع.",
   },
   {
    "ar": "(الوصف) البديل للصورة ضروري للوصول.",
    "en": "Alt text on a picture is essential for accessibility.",
    "plain": "الوصف البديل للصورة ضروري، لأنه اللي قارئ الشاشة بينطقه.",
   },
   {
    "ar": "(العنوان) على كل شريحة بيساعد قارئ الشاشة.",
    "en": "A title on every slide helps a screen reader.",
    "plain": "العنوان على كل شريحة بيساعد قارئ الشاشة يعرف الشريحة عن إيه.",
   },
   {
    "ar": "(الترتيب) للقراءة بيتظبط من (تسهيل الوصول).",
    "en": "Reading order is set under Accessibility.",
    "plain": "ترتيب القراءة بيتظبط من تسهيل الوصول، وهو اللي قارئ الشاشة بيمشي بيه.",
   },
   {
    "ar": "(الفحص) بيلاقي المشاكل قبل العرض.",
    "en": "The checker finds the problems before the talk.",
    "plain": "الفحص بيلاقي المشاكل قبل العرض، فمش بتتفاجئ في القاعة.",
   },
   {
    "ar": "(التباين) بيتقاس بأدوات والنسبة 4.5:1 حد أدنى.",
    "en": "Contrast is measured, and 4.5:1 is the minimum.",
    "plain": "التباين بيتقاس بأدوات، والنسبة 4.5:1 حد أدنى للنص العادي.",
   },
   {
    "ar": "(الخط) الصغير صعب على ضعاف البصر، والـ 24 حد أدنى معقول.",
    "en": "Small type is hard for low vision; 24 point is a sensible floor.",
    "plain": "الخط الصغير صعب على ضعاف البصر، و24 حد أدنى معقول في القاعة.",
   },
   {
    "ar": "(الألوان) الأحمر والأخضر لوحدهم مش كفاية لعمى الألوان.",
    "en": "Red and green alone fail for colour blindness.",
    "plain": "الأحمر والأخضر لوحدهم مش كفاية لعمى الألوان، فحط شكل أو رمز كمان.",
   },
   {
    "ar": "(النص) على الصورة بيحتاج طبقة تعتيم.",
    "en": "Text on a picture needs a dimming layer.",
    "plain": "النص على الصورة محتاج طبقة تعتيم، وإلا الكلام يضيع في تفاصيل الصورة.",
   },
   {
    "ar": "(الصوت) والتعليق بيتسجلوا من (تسجيل العرض).",
    "en": "Narration records with Record Slide Show.",
    "plain": "الصوت والتعليق بيتسجلوا من تسجيل العرض، فتقدر تبعته كفيديو.",
   },
   {
    "ar": "(التوقيت) بيتسجل مع التعليق.",
    "en": "Timings record alongside the narration.",
    "plain": "التوقيت بيتسجل مع التعليق، فالشرائح بتتنقل مع الكلام.",
   },
   {
    "ar": "(الفيديو) المصدر بيتحط من (إدراج) ثم (فيديو).",
    "en": "A video is added from Insert then Video.",
    "plain": "الفيديو المصدر بيتحط من إدراج، وبيتقص بعد كده.",
   },
   {
    "ar": "(الفيديو) بيتقص من (تشغيل) ثم (قص الفيديو).",
    "en": "A video is trimmed from Playback then Trim Video.",
    "plain": "قص الفيديو من تشغيل ثم قص الفيديو، فتشيل البداية والنهاية.",
   },
   {
    "ar": "(الفيديو) بيبدأ من (تشغيل) ثم (بدء).",
    "en": "A video starts from Playback then Start.",
    "plain": "بدء الفيديو من تشغيل، وبيشتغل في العرض من المكان اللي حددته.",
   },
   {
    "ar": "(الفيديو) بيشتغل تلقائي أو بالنقر حسب الاختيار.",
    "en": "A video plays automatically or on click.",
    "plain": "الفيديو بيشتغل تلقائي أو بالنقر، وده بيتحدد من خيارات التشغيل.",
   },
   {
    "ar": "(الصوت) بيشتغل في الخلفية لو اتظبط كده.",
    "en": "Audio can play in the background when set that way.",
    "plain": "الصوت بيتشغل في الخلفية لو ظبطته كده، وبيشتغل مع بداية الشريحة.",
   },
   {
    "ar": "(الوسائط) الكبيرة بتكبر الملف، والضغط بيقلله.",
    "en": "Big media grows the file, and compression reduces it.",
    "plain": "الوسائط الكبيرة بتكبر الملف، والضغط بيقلل الحجم من غير ما تشيلها.",
   },
   {
    "ar": "(الرابط) لفيديو خارجي بيتطلب نت.",
    "en": "A link to an outside video needs the network.",
    "plain": "الرابط لفيديو خارجي بيتطلب نت، ولو النت قطع العرض بيقف.",
   },
   {
    "ar": "(التضمين) بيضمن التشغيل من غير نت.",
    "en": "Embedding guarantees playback without the network.",
    "plain": "التضمين بيضمن التشغيل من غير نت، وده الأمان في القاعات.",
   },
   {
    "ar": "(الرسم) التفاعلي بيتعمل بـ (حركات) على العناصر.",
    "en": "Interactive diagrams are built with animations on objects.",
    "plain": "الرسم التفاعلي بيتعمل بحركات على العناصر، فكل ضغطة بتوري جزء.",
   },
   {
    "ar": "(الارتباط) لشريحة تانية من (إدراج) ثم (رابط).",
    "en": "A link to another slide comes from Insert then Link.",
    "plain": "الارتباط لشريحة تانية من إدراج، فتعمل عرض يتفرع حسب اختيار الجمهور.",
   },
   {
    "ar": "(الارتباط) لملف خارجي بيفتح لو الملف موجود.",
    "en": "A link to a file opens when the file is there.",
    "plain": "الارتباط لملف خارجي بيفتح لو الملف موجود في نفس المسار، وإلا بيفشل.",
   },
   {
    "ar": "(الأزرار) التفاعلية بتتعمل من (أشكال) مع ارتباط.",
    "en": "Interactive buttons are shapes with links.",
    "plain": "الأزرار التفاعلية بتتعمل من أشكال مع ارتباط، فتبان زي أزرار حقيقية.",
   },
   {
    "ar": "(العرض) التفاعلي بيتطلب تدريب أكتر.",
    "en": "An interactive talk needs more rehearsal.",
    "plain": "العرض التفاعلي محتاج تدريب أكتر، لأن كل اختيار بيفتح مسار مختلف.",
   },
   {
    "ar": "(الشريحة) الأولى بتحدد النبرة.",
    "en": "The first slide sets the tone.",
    "plain": "الشريحة الأولى بتحدد نبرة العرض، جد ولا ودود ولا رسمي.",
   },
   {
    "ar": "(الشريحة) الأخيرة بتفضل في الذاكرة.",
    "en": "The last slide stays in memory.",
    "plain": "الشريحة الأخيرة هي اللي بتفضل في الذاكرة، فخليها واضحة.",
   },
   {
    "ar": "(الوقت) في العرض التدريبي بيتم قياسه.",
    "en": "Timing is measured in the rehearsal.",
    "plain": "في التدريب، قيس الوقت، لأن الإحساس بالوقت بيختلف عن الحقيقة.",
   },
   {
    "ar": "(التعديل) بعد التدريب بيركز على الأجزاء الطويلة.",
    "en": "After rehearsal, edits target the long parts.",
    "plain": "بعد التدريب، عدّل الأجزاء اللي خدت وقت أكتر من اللازم.",
   },
   {
    "ar": "(الشرائح) الطويلة بتتقسم على أكتر من شريحة.",
    "en": "Long slides split over several.",
    "plain": "الشرائح الطويلة بتتقسم، لأن الشريحة المزدحمة محدش بيقراها.",
   },
   {
    "ar": "(النص) الطويل بيتحول لمذكرة.",
    "en": "Long text becomes a handout.",
    "plain": "النص الطويل بيتحول لمذكرة، والشريحة تفضل للنقاط.",
   },
   {
    "ar": "(المذكرة) بتتطبع للجمهور لو محتاج تفاصيل.",
    "en": "A handout prints for the room when detail is needed.",
    "plain": "المذكرة بتتطبع للجمهور لو محتاجين تفاصيل الأرقام.",
   },
   {
    "ar": "(المذكرة) فيها الأرقام والمصادر.",
    "en": "The handout carries the figures and the sources.",
    "plain": "المذكرة فيها الأرقام والمصادر، لأن الشريحة مش مكانها.",
   },
   {
    "ar": "(العرض) بيتسجل لو ناس هتتأخر.",
    "en": "The talk is recorded when people will miss it.",
    "plain": "سجل العرض لو فيه ناس هتتأخر أو مش هتحضر.",
   },
   {
    "ar": "(التسجيل) بيتشارك برابط بعد العرض.",
    "en": "The recording is shared by link afterwards.",
    "plain": "التسجيل بيتشارك برابط بعد العرض، فالكلام مبيضيعش.",
   },
   {
    "ar": "(الملف) بيتصدّر PDF للمشاركة الواسعة.",
    "en": "The deck exports to PDF for wide sharing.",
    "plain": "صدّر PDF للمشاركة الواسعة، لأنه بيتفتح على أي جهاز.",
   },
   {
    "ar": "(الملف) بيتحفظ في مجلد الفصل.",
    "en": "The file is saved in the term's folder.",
    "plain": "الملف بيتحفظ في مجلد الفصل، فتلاقيه مع باقي مواد الترم.",
   },
   {
    "ar": "(الاسم) على الملف فيه الموضوع والتاريخ.",
    "en": "The file name holds the subject and the date.",
    "plain": "اسم الملف فيه الموضوع والتاريخ، فتعرف النسخة الصح بعد شهور.",
   },
   {
    "ar": "(النسخة) الاحتياطية على السحابة والفلاشة.",
    "en": "A backup goes to the cloud and a stick.",
    "plain": "خلي نسخة على السحابة ونسخة على فلاشة، لأن الاتنين بيفشلوا في أوقات مختلفة.",
   },
   {
    "ar": "(المراجعة) مع مدرس تاني بتكشف الافتراضات.",
    "en": "A second teacher's review exposes the assumptions.",
    "plain": "مراجعة مدرس تاني بتكشف الافتراضات اللي انت مش شايفها.",
   },
   {
    "ar": "(التحديث) للبيانات قبل كل عرض.",
    "en": "The data refreshes before every talk.",
    "plain": "حدّث البيانات قبل كل عرض، لأن العرض بيتكرر والبيانات بتتغير.",
   },
   {
    "ar": "(الأرقام) بتتراجع مع المصدر.",
    "en": "Figures are checked against the source.",
    "plain": "راجع الأرقام مع المصدر، لأن رقم غلط بيكسر ثقة الجمهور.",
   },
   {
    "ar": "(المصادر) بتتكتب في آخر شريحة.",
    "en": "Sources go on the last slide.",
    "plain": "المصادر بتتكتب في آخر شريحة، فالكلام يبقى موثق.",
   },
   {
    "ar": "(الأسئلة) المتوقعة بتتحضر في المذكرة.",
    "en": "Expected questions are prepared in the notes.",
    "plain": "الأسئلة المتوقعة بتحضر إجابتها في المذكرة، فمش بتتلخبط.",
   },
   {
    "ar": "(الإجابة) المختصرة أقوى من الطويلة.",
    "en": "A short answer is stronger than a long one.",
    "plain": "الإجابة المختصرة أقوى من الطويلة، لأن الطويلة بتفتح أسئلة أكتر.",
   },
   {
    "ar": "(التغذية) الراجعة بتتجمع بعد العرض.",
    "en": "Feedback is gathered after the talk.",
    "plain": "التغذية الراجعة بتتجمع بعد العرض من الجمهور والمدرسين.",
   },
   {
    "ar": "(العرض) الجاي بيبدأ من الملاحظات دي.",
    "en": "The next talk starts from those notes.",
    "plain": "العرض الجاي بيبدأ من الملاحظات دي، فكل مرة بيبقى أحسن.",
   },
   {
    "ar": "(القالب) الموحد بيوفر الوقت ويحافظ على الشكل.",
    "en": "The shared template saves time and keeps the look.",
    "plain": "القالب الموحد بيوفر الوقت وبيحافظ على شكل المركز في كل عرض.",
   },
   {
    "ar": "(القالب) بيتحدث من مكان واحد.",
    "en": "The template is updated in one place.",
    "plain": "القالب بيتحدث من مكان واحد، فكل العروض الجديدة بتاخد التعديل لوحدها.",
   },
   {
    "ar": "(الألوان) في القالب بتتوافق مع هوية المركز.",
    "en": "The template's colours follow the centre's identity.",
    "plain": "ألوان القالب بتتوافق مع هوية المركز، فمش كل عرض بيلونه على مزاجه.",
   },
   {
    "ar": "(الخطوط) في القالب بتكون متاحة على أجهزة المركز.",
    "en": "The template's fonts are available on the centre's machines.",
    "plain": "الخطوط في القالب بتكون موجودة على أجهزة المركز، فالشكل مبيتغيرش.",
   },
   {
    "ar": "(الشعار) في القالب في مكان ثابت.",
    "en": "The logo sits in a fixed place in the template.",
    "plain": "الشعار في القالب في مكان ثابت، فبيظهر في نفس المكان في كل عرض.",
   },
   {
    "ar": "(الغلاف) في القالب جاهز للتعبئة.",
    "en": "The cover in the template is ready to fill in.",
    "plain": "الغلاف في القالب جاهز للتعبئة، فمش بتضيع وقت في تصميمه كل مرة.",
   },
   {
    "ar": "(الطباعة) بالأبيض والأسود بتغير التباين.",
    "en": "Black and white printing changes the contrast.",
    "plain": "الطباعة بالأبيض والأسود بتغير التباين، فالألوان القريبة بتلخبط.",
   },
   {
    "ar": "(الطباعة) التجريبية بتكشف المشاكل.",
    "en": "A trial print exposes the problems.",
    "plain": "الطباعة التجريبية بتكشف المشاكل قبل ما تطبع النسخة الكبيرة.",
   },
   {
    "ar": "(الورق) اللامع بيصعب القراءة في القاعة.",
    "en": "Glossy paper is harder to read in a room.",
    "plain": "الورق اللامع بيعكس الضوء في القاعة، والقراءة بتبقى صعبة.",
   },
   {
    "ar": "(النسخ) الورقية بتتوزع قبل العرض لو مطلوبة.",
    "en": "Paper copies go out before the talk when asked for.",
    "plain": "النسخ الورقية بتتوزع قبل العرض لو مطلوبة، مش في آخره.",
   },
   {
    "ar": "(الشاشة) بتتجرب على البروجكتور الحقيقي.",
    "en": "The display is tested on the real projector.",
    "plain": "جرب الشاشة على البروجكتور الحقيقي، لأن الألوان على شاشتك مختلفة.",
   },
   {
    "ar": "(الإضاءة) في القاعة بتأثر على الألوان.",
    "en": "The room's lighting affects the colours.",
    "plain": "إضاءة القاعة بتأثر على الألوان، فالأخضر ممكن يبان أصفر على البروجكتور.",
   },
   {
    "ar": "(الستائر) بتتظبط لو البروجكتور ضعيف.",
    "en": "Blinds are set when the projector is weak.",
    "plain": "لو البروجكتور ضعيف، ظبط الستائر عشان الصورة تبان.",
   },
   {
    "ar": "(الصوت) بيتجرب على مكبر القاعة.",
    "en": "The sound is tested on the room's speaker.",
    "plain": "الصوت بيتجرب على مكبر القاعة، لأن مستوى اللابتوب مش هو.",
   },
   {
    "ar": "(الميكروفون) بيتجرب قبل البدء.",
    "en": "The microphone is tested before starting.",
    "plain": "الميكروفون بيتجرب قبل البدء، لأن أعطاله بتظهر في أول جملة.",
   },
   {
    "ar": "(الريموت) بيتجرب مع الشاشة.",
    "en": "The clicker is tested with the display.",
    "plain": "الريموت بيتجرب مع الشاشة، لأنه أحياناً بيتأخر في النقل.",
   },
   {
    "ar": "(الوقت) بيتظبط على الحائط أو الموبايل.",
    "en": "The clock is set on the wall or the phone.",
    "plain": "حط ساعة قدامك على الحائط أو الموبايل، عشان تعرف انت فين من الوقت.",
   },
   {
    "ar": "(البداية) بتحدد التوقع في أول دقيقة.",
    "en": "The first minute sets the expectation.",
    "plain": "أول دقيقة بتحدد توقع الجمهور، فابدأ بالفكرة مش بالتعريف بنفسك.",
   },
   {
    "ar": "(النهاية) بتلخص وتشكر.",
    "en": "The end sums up and thanks.",
    "plain": "النهاية بتلخص وتشكر، وبتقفل العرض على حاجة مفهومة.",
   },
   {
    "ar": "(الأسئلة) بتاخد وقتها في الخطة.",
    "en": "Questions get their time in the plan.",
    "plain": "الأسئلة بتاخد وقت في الخطة، فمتحسبهاش زيادة على الوقت.",
   },
   {
    "ar": "(الخروج) بعد الوقت المحدد بيعمل مشكلة، فالوقت بيتظبط.",
    "en": "Running over creates problems, so the time is held.",
    "plain": "الخروج بعد الوقت المحدد بيعمل مشكلة للقاعة واللي بعدك، فالوقت بيتظبط.",
   },
   {
    "ar": "(الملف) بيتقفل بعد العرض وقبل الخروج.",
    "en": "The file closes after the talk, before leaving.",
    "plain": "بعد العرض اقفل الملف قبل ما تفصل الفلاشة، عشان مفيش كتابة ناقصة.",
   },
   {
    "ar": "(الفلاشة) بتتشال بعد النسخ.",
    "en": "The stick comes out after copying.",
    "plain": "الفلاشة بتتشال بعد ما تتأكد إن النسخ خلص، وإلا الملف بيتلف.",
   },
   {
    "ar": "(الجهاز) بيتقفل بأمان.",
    "en": "The machine shuts down properly.",
    "plain": "الجهاز بيتقفل بأمان، مش بالسحب من الكهرباء.",
   },
   {
    "ar": "(النسخة) على السحابة بتتزامن قبل الخروج.",
    "en": "The cloud copy syncs before leaving.",
    "plain": "النسخة على السحابة بتتزامن قبل الخروج، فالشغل محفوظ في مكانين.",
   },
   {
    "ar": "(الأرشيف) بيحفظ نسخة نهائية.",
    "en": "The archive keeps a final copy.",
    "plain": "الأرشيف بيحفظ نسخة نهائية من العرض، فترجع لها في أي وقت.",
   },
   {
    "ar": "(الملاحظات) من العرض بتتكتب في نفس اليوم.",
    "en": "Notes from the talk are written the same day.",
    "plain": "ملاحظات العرض بتتكتب في نفس اليوم، لأن بعد يوم بتنسى التفاصيل.",
   },
   {
    "ar": "(التحسين) في العرض الجاي بيبدأ من الملاحظات.",
    "en": "The next version improves from those notes.",
    "plain": "التحسين في العرض الجاي بيبدأ من الملاحظات، مش من الصفر.",
   },
   {
    "ar": "(التدريب) المستمر بيخلي العرض أقوى.",
    "en": "Repeated rehearsal makes the talk stronger.",
    "plain": "التدريب المستمر بيخلي العرض أقوى، لأن كل مرة بتكشف حاجة.",
   },
   {
    "ar": "(الجمهور) بيتظبط على مستواه مش على مستواك.",
    "en": "The talk is pitched at the room, not at you.",
    "plain": "ظبط الشرح على مستوى الجمهور مش على مستواك، وإلا نص الكلام بيضيع.",
   },
   {
    "ar": "(المثال) العملي بيوصل أسرع من الشرح النظري.",
    "en": "A worked example lands faster than theory.",
    "plain": "المثال العملي بيوصل أسرع من الشرح النظري، والناس بتفتكره.",
   },
   {
    "ar": "(السؤال) للجمهور بيفتح انتباههم.",
    "en": "A question to the room wakes them up.",
    "plain": "سؤال للجمهور بيفتح انتباههم، خصوصاً بعد عشر دقايق كلام.",
   },
   {
    "ar": "(القصة) القصيرة بتثبت الفكرة.",
    "en": "A short story fixes the idea.",
    "plain": "قصة قصيرة بتثبت الفكرة، وبتخلي الناس تفتكرها بعد العرض.",
   },
   {
    "ar": "(التكرار) للنقطة المهمة بيساعد الحفظ.",
    "en": "Repeating the key point helps memory.",
    "plain": "تكرار النقطة المهمة بيساعد الحفظ، بشرط تكون مرة أو مرتين مش عشر.",
   },
   {
    "ar": "(الخلاصة) بتتكرر في النهاية.",
    "en": "The summary repeats at the end.",
    "plain": "الخلاصة بتتكرر في النهاية، فالناس تخرج وهي فاكرة النقاط.",
   },
   {
    "ar": "(العرض) الناجح بيبني على اللي قبله.",
    "en": "A good talk builds on the one before.",
    "plain": "كل عرض ناجح بيبني على اللي قبله، فالملاحظات بتتحول لتحسين.",
   },
   {
    "ar": "(الملاحظات) من الجمهور بتوجه العرض الجاي.",
    "en": "The room's notes steer the next talk.",
    "plain": "ملاحظات الجمهور بتوجه العرض الجاي، لأنها بتوري إيه اللي مش واضح.",
   },
   {
    "ar": "(الملف) النهائي بيتأرشف للرجوع.",
    "en": "The final file is archived for later.",
    "plain": "الملف النهائي بيتأرشف للرجوع، فمش محتاج تعيد بناء العرض من الأول.",
   },
   {
    "ar": "(الأرشفة) بتحفظ الجهد لمشاريع مشابهة.",
    "en": "The archive saves effort on similar work.",
    "plain": "الأرشفة بتحفظ الجهد لمشاريع مشابهة، فتعدل بدل ما تبدأ من جديد.",
   }
  ],
  "close": [
   {
    "ar": "(العرض) بيتقفل بعد ما تتأكد إن الملف اتحفظ على السحابة.",
    "en": "Close the deck once the file is confirmed saved to the cloud.",
    "plain": "قبل ما تقفل، اتأكد إن الملف اتحفظ على السحابة، وإلا التعديل الأخير بيضيع.",
   },
   {
    "ar": "(الملاحظات) المكتوبة بعد العرض بتتحول لتعديلات في النسخة الجاية.",
    "en": "Notes written after the talk become edits in the next version.",
    "plain": "لو العرض هيتكرر، خلي نسخة في مجلد الفصل ونسخة في الأرشيف.",
   }
  ]
 },
 "english": {
  "basics": [
   {
    "ar": "فعل be في المضارع ليه تلات صور بس: am مع I، وis مع he/she/it، وare مع you/we/they.",
    "en": "I am · you are · he/she/it is · we are · they are.",
    "plain": "لو بتتكلم عن نفسك استخدم am، ولو عن شخص واحد استخدم is، ولو عن أكتر من واحد أو بتكلم حد استخدم are. مفيش شكل رابع للفعل ده.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "التعريف بالنفس بترتيب ثابت: الاسم، بعدين الشغل، بعدين البلد.",
    "en": "I am Ahmed. I am a technician from Cairo.",
    "plain": "لما تعرّف نفسك قول اسمك الأول، بعدين شغلك، بعدين البلد. الترتيب ده ثابت ومش بيتغير لو غيّرت الكلام.",
    "kind": "example",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "الاختصار في الكلام والكتابة العادية: I'm وhe's وshe's وit's وyou're وwe're وthey're.",
    "en": "I'm a student. She's a teacher. They're from Fayoum.",
    "plain": "الاختصار مش كلمة جديدة، هو نفس الكلام بس أقصر: I am بتبقى I'm. في الكلام الرسمي أو الامتحان الأفضل تكتبها كاملة.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "النفي بنحط not بعد be على طول، والاختصار isn't وaren't.",
    "en": "He is not here. = He isn't here. We are not late. = We aren't late.",
    "plain": "عشان تنفي جملة فيها be، حط not بعده على طول: He is not here. ولو عايز تختصر: isn't وaren't.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "سؤال be بيتقدّم على الفاعل: Are you…? Is he…? والإجابة القصيرة بتعيد الضمير مع be.",
    "en": "Are you a student? — Yes, I am. / No, I'm not.",
    "plain": "في السؤال بنقدّم be على الفاعل: Are you…? Is he…? والإجابة القصيرة بترجّع الضمير مع be.",
    "kind": "example",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "في الإجابة القصيرة بالإيجاب مبنختصرش: Yes, I am (مش Yes, I'm).",
    "en": "Yes, I am. · Yes, she is. · No, they aren't.",
    "plain": "لما ترد بـ yes متختصرش: Yes, I am. كلمة Yes, I'm غلط وهي من أشهر الأخطاء.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "ضمائر الفاعل: I, you, he, she, it, we, they. هي اللي بتبدأ الجملة وبتحل محل الاسم.",
    "en": "I, you, he, she, it, we, they — the subject of the sentence.",
    "plain": "الضمير بيقف مكان الاسم عشان متكررش: Ahmed is here بتبقى He is here.",
    "kind": "def",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "الضمير it بنستخدمه للمكان والحاجة والحيوان، مش بس للجماد: It is a big centre.",
    "en": "it = a thing, a place, an animal, or the weather/time: It is hot today.",
    "plain": "it مش للجماد بس: بنستخدمها للمكان والحاجة والحيوان والجو والوقت. يعني It is hot النهاردة.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "صفات الملكية بتيجي قبل الاسم: my, your, his, her, its, our, their.",
    "en": "my book · your phone · his car · her name · our centre · their class.",
    "plain": "صفة الملكية بتقول الحاجة لمين، وبتيجي قبل الاسم على طول: my book، مش book my.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "her معناها ملكية لبنت، وhis ملكية لولد. الاسم اللي بعدها مش بيتغير.",
    "en": "Ahmed and his sister Mona and her bag.",
    "plain": "his للولد وher للبنت. الاسم اللي بعدها مش بيتغير ومش بياخد s.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "ملكية الأسماء بـ 's: الاسم + 's + الحاجة المملوكة.",
    "en": "Ahmed's phone · the teacher's room · my sister's car.",
    "plain": "عشان تقول إن حاجة لحد: الاسم وبعده 's وبعده الحاجة. يعني Ahmed's phone تليفون أحمد.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "الجمع اللي بياخد ' بره الـ s: the students' books (كتب الطلبة كلهم).",
    "en": "the student's book (book of one student) / the students' books (books of all students).",
    "plain": "لو الأصحاب أكتر من واحد، الشرطة بتيجي بعد الـ s: the students' books كتب الطلبة كلهم.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "a قبل الكلمة اللي بتبدأ بصوت ساكن، وan قبل الصوت المتحرك (a, e, i, o, u).",
    "en": "a table, a car, a job / an apple, an engineer, an hour.",
    "plain": "a قبل الكلمة اللي بتبدأ بصوت ساكن، وan قبل اللي بتبدأ بصوت متحرك. الحكم على الصوت مش على الحرف.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "an بتيجي حسب الصوت مش الحرف: an hour (الـ h ساكنة)، وa university (بتبدأ بصوت /ju/).",
    "en": "an hour, an honest man / a university, a European city.",
    "plain": "السمع هو الحكم: hour بتبدأ بصوت متحرك فبتاخد an، وuniversity بتبدأ بصوت يو فبتاخد a.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "the لما الحاجة معروفة أو اتكلمنا عنها قبل كده أو في الدنيا واحدة.",
    "en": "Close the door. The sun is hot. The teacher is here.",
    "plain": "the لما الحاجة معروفة بينك وبين اللي بتكلمه، أو لما تكون واحدة في الدنيا زي الشمس والباب اللي قدامك.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "بنستخدم a/an أول مرة نتكلم عن حاجة، وthe تاني مرة.",
    "en": "I have a phone. The phone is new.",
    "plain": "أول مرة تتكلم عن حاجة استخدم a، وتاني مرة استخدم the، لأن اللي بيكلمك بقى عارف هي إيه.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "مفيش أداة قبل الجمع العام واللامعدود العام.",
    "en": "I like books. Water is important. Students work hard.",
    "plain": "لما تتكلم عن الجنس كله مش عن حاجات معينة، مفيش أداة أصلاً: I like books يعني أنا بحب الكتب عموماً.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "مفيش أداة قبل أسماء البلدان والمدن والشوارع والوجبات.",
    "en": "in Egypt, in Cairo, on Tahrir Street, after lunch.",
    "plain": "أسماء البلدان والمدن والشوارع والوجبات بتيجي من غير a أو the: in Egypt، after lunch.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "الجمع العادي بـ s، وبعد ch, sh, s, x, o بنحط es.",
    "en": "books, chairs / watches, boxes, buses, tomatoes.",
    "plain": "الجمع العادي بياخد s، لكن بعد ch وsh وs وx وo بنحط es عشان النطق يبقى أسهل.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "الحرف الساكن + y بيتحول ies: city → cities. لكن متحرك + y بيفضل زي ما هو: boy → boys.",
    "en": "city → cities, family → families / boy → boys, day → days.",
    "plain": "لو قبل الـ y حرف ساكن، الـ y بتتحول ies زي city بتبقى cities. لو قبلها حرف متحرك تفضل زي ما هي: boy تبقى boys.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "جمع شاذ لازم يتحفظ: man → men, woman → women, child → children, person → people.",
    "en": "man → men, woman → women, child → children, person → people, foot → feet.",
    "plain": "الجمع الشاذ مابياخدش s، وبيتحفظ بالاستماع والتكرار، زي child وchildren.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "الأسماء اللامعدودة زي water, information, money مفيهاش جمع بـ s.",
    "en": "information (not informations), money, advice, furniture, homework.",
    "plain": "الأسماء دي بتتعامل كأنها مفرد، فمابنقولش informations ولا moneys.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "this وthat للمفرد، وthese وthose للجمع. this/these قريبة، وthat/those بعيدة.",
    "en": "this book / these books · that car / those cars.",
    "plain": "this وthese للمكان القريب أو الحاجة اللي في إيدك، وthat وthose للبعيد.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "مع this وthat الفعل بيفضل مفرد، ومع these وthose بيفضل جمع.",
    "en": "This is my bag. These are my books. That is his desk. Those are our files.",
    "plain": "الفعل بيتطابق مع الاسم مش مع الكلمة اللي قبلها، فـ these books are صح.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "there is للمفرد وthere are للجمع، ومعناها \"فيه\" مش \"هنا\".",
    "en": "There is a computer in the room. There are ten students in the class.",
    "plain": "there is بتقول إن فيه حاجة موجودة، ومش بتتكلم عن المكان اللي انت فيه.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "نفي there: there isn't / there aren't. والسؤال: Is there…? Are there…?",
    "en": "There isn't a printer here. Are there any chairs? — Yes, there are.",
    "plain": "النفي والسؤال بيتبعوا نفس الفعل: is there / there isn't، are there / there aren't.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "have got وhave نفس المعنى في الحاضر: عندي / معايا.",
    "en": "I have a laptop. = I have got a laptop. She has a new phone.",
    "plain": "have got أكتر شيوعاً في الكلام البريطاني، وhave في الأمريكي، والمعنى واحد.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "he/she/it بياخدوا has، وباقي الضمائر have.",
    "en": "He has a car. They have a car. I have a car.",
    "plain": "لو نسيت، فكر إن has بتروح للضمير المفرد الغايب، وباقي الضمائر have.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "الترتيب في الجملة الإنجليزية ثابت: فاعل + فعل + باقي الجملة. مش بنقدّم الفعل.",
    "en": "Ahmed writes the report every day. (not: Writes Ahmed the report.)",
    "plain": "العربي بيقدم الفعل ساعات، والإنجليزي مابيعملش كده، فخلي الفاعل الأول دايماً.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "الصفة بتيجي قبل الاسم ومش بتاخد جمع: a big room / big rooms.",
    "en": "a new computer / two new computers (not: news computers).",
    "plain": "الصفة مابتاخدش s أبداً، والجمع بيبان على الاسم اللي بعدها.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "لما يبقى في أكتر من صفة: الرأي قبل الحقيقة، والمقاس قبل اللون.",
    "en": "a nice big black bag.",
    "plain": "رأيك (حلو، غالي) بييجي قبل الوصف الثابت (كبير، أحمر)، والحجم قبل اللون.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "عشان تسأل عن الاسم: What is your name? وعن الشغل: What do you do?",
    "en": "What is your name? — My name is Mona. What do you do? — I am a nurse.",
    "plain": "سؤال الاسم بيرد عليه بـ My name is، وسؤال الشغل بيرد عليه بـ I am a + الوظيفة.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "عشان تسأل عن البلد: Where are you from? والإجابة: I am from + البلد.",
    "en": "Where are you from? — I'm from Egypt.",
    "plain": "البلد بتتكتب بعد from، ومحتاج حرف جر في السؤال والإجابة.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "How old are you? بيتسأل عن السن، والإجابة: I am twenty years old.",
    "en": "How old are you? — I'm eighteen years old.",
    "plain": "السن بيتقال بـ I am + الرقم + years old، ومش بنقول I have 20 years.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "الاسم اللي بعد be أو بعد a بيبقى مفرد في الوظيفة: a teacher, an engineer.",
    "en": "She is a teacher. He is an engineer. They are teachers.",
    "plain": "الوظيفة بتحتاج a أو an، لأنها اسم معدود مفرد، ومابنقولش I am engineer.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "الوداع والتحية بجمل قصيرة ثابتة، مش ترجمة حرفية.",
    "en": "Good morning. / Good evening. / Nice to meet you. / See you tomorrow.",
    "plain": "التحية والوداع عبارات جاهزة، فاستخدمها زي ما هي بدل ما تترجم من العربي.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "حوار تعارف كامل في أربع جمل: اسم، شغل، بلد، تحية ختام.",
    "en": "Hello, I'm Salma. I'm a student from Giza. Nice to meet you. — Nice to meet you too.",
    "plain": "أربع جمل بس بتكفي للتعارف، وترتيبهم: اسم، شغل، بلد، تحية.",
    "kind": "example",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "الأرقام من 13 لـ 19 بتنتهي بـ teen، والعشرات بتنتهي بـ ty، والنطق مختلف: thirteen / thirty.",
    "en": "thirteen (13) · thirty (30) · fifteen (15) · fifty (50).",
    "plain": "teen في الآخر معناها المراهق (13-19)، وty معناها العشرات، والنطق هو اللي بيفرق.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "التاريخ بالإنجليزي: الشهر الأول بعدين اليوم، وأيام الشهر بترتيب: the fifth of May.",
    "en": "5 May 2026 = the fifth of May, twenty twenty-six.",
    "plain": "الإنجليزي بيقول الشهر الأول، والعربي بيقول اليوم الأول، فخد بالك وانت بترجم.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e4"
   },
   {
    "ar": "السنة بتتقري جوزين جوزين: 1998 = nineteen ninety-eight.",
    "en": "2026 = twenty twenty-six · 1998 = nineteen ninety-eight.",
    "plain": "السنة بتتقري رقمين رقمين، وده اللي بيخلي 1998 تبقى nineteen ninety-eight.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e4"
   },
   {
    "ar": "الساعة: past بعد النص، وto قبل النص. 3:15 = a quarter past three.",
    "en": "3:15 a quarter past three · 3:30 half past three · 3:45 a quarter to four.",
    "plain": "past معناها عدّى من الساعة، وto معناها فاضل للساعة اللي جاية.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e4"
   },
   {
    "ar": "a.m. من بعد نص الليل للضهر، وp.m. من الضهر لنص الليل.",
    "en": "The class starts at 9 a.m. and ends at 2 p.m.",
    "plain": "a.m. الصبح، وp.m. بعد الضهر، والفرق بينهم بيفرق في المواعيد.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e4"
   },
   {
    "ar": "at للساعة بالظبط، وon لليوم والتاريخ، وin للشهر والسنة والفترة.",
    "en": "at 7 o'clock · on Monday · on 5 May · in June · in 2026 · in the morning.",
    "plain": "at للساعة، on لليوم، in للشهر والسنة، وده أشهر غلط في حروف الجر.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e4"
   },
   {
    "ar": "استثناءات لازم تتحفظ: at night, at noon, at the weekend (بريطاني), on the weekend (أمريكي).",
    "en": "at night · at noon · on Friday morning.",
    "plain": "العبارات دي ثابتة ومابتمشيش على القاعدة، فبتتحفظ زي ما هي.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e4"
   },
   {
    "ar": "next وlast وthis قبل اليوم مش بياخدوا on.",
    "en": "next Monday · last week · this morning.",
    "plain": "next Monday وlast Monday بيتستخدموا من غير on، لأنهم بيقولوا أي يوم بالظبط.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e4"
   },
   {
    "ar": "كلمة please بتحوّل الأمر لطلب مؤدب، وبتيجي في الآخر أو الأول.",
    "en": "Open the window, please. / Please sit down.",
    "plain": "كلمة please بتفرق في النبرة، ومكانها في الآخر أكتر شيوعاً في الكلام.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "الطلب المؤدب بـ Could you…? أو Can you…? وبعده الفعل في المصدر.",
    "en": "Could you help me, please? Can you repeat that?",
    "plain": "بعد could you الفعل بيرجع للمصدر، ومابنحطش ing ولا ماضي.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "الرد على الطلب: Sure / Of course / No problem، والرفض المؤدب: Sorry, I can't.",
    "en": "Sure. / Of course. / Sorry, I can't right now.",
    "plain": "الرفض المؤدب بيبدأ بـ Sorry، وبعدها سبب قصير، وده بيحفظ العلاقة.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "الضمير after preposition بيبقى مفعول: with me, for him, to her.",
    "en": "This is for me. Come with us. I spoke to her.",
    "plain": "بعد حرف الجر بنستخدم ضمير المفعول، فـ with me صح وwith I غلط.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "ضمائر المفعول: me, you, him, her, it, us, them.",
    "en": "me, you, him, her, it, us, them.",
    "plain": "ضمائر المفعول بتيجي بعد الفعل أو حرف الجر، ومش بتيجي فاعل.",
    "kind": "def",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "الاسم اللي بعد من/في/على في الإنجليزي بياخد حرف جر، والحرف بيتحدد بالكلمة مش بالعربي.",
    "en": "listen to music · wait for the bus · depend on the price.",
    "plain": "حرف الجر بيتحدد بالكلمة الإنجليزية نفسها، فمش بنترجمه من العربي.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "في السؤال غير المباشر الترتيب بيفضل فاعل + فعل، مش سؤال.",
    "en": "Do you know where the office is? (not: where is the office).",
    "plain": "في السؤال غير المباشر مابنقدّمش الفعل المساعد، والترتيب بيفضل عادي.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "الروتين اليومي بيتكتب بالمضارع البسيط مع كلمات زي every day وusually.",
    "en": "I get up at seven, I have breakfast, and I go to the centre every day.",
    "plain": "الروتين بيتكتب بالمضارع البسيط، لأن الفعل بيتكرر مش بيحصل دلوقتي.",
    "kind": "example",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e3"
   },
   {
    "ar": "الاسم اللي بعده رقم مش بيتجمع: a five-year plan، لكن five years.",
    "en": "a ten-minute break · a twenty-year-old student.",
    "plain": "لو الرقم جزء من وصف قبل الاسم، خليه مفرد وبشرطات: a five-year plan.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "عشان تنادي حد بإسمه في الأول: Ahmed, come here. والفاصلة بتفصل النداء.",
    "en": "Mona, this is my teacher.",
    "plain": "النداء بيفصل بفاصلة، والاسم في الأول، وده بيمنع اللبس في القراءة.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "both / all / every: both للاتنين، all للجمع كله، every للمفرد.",
    "en": "Both students passed. All the students passed. Every student has a book.",
    "plain": "both للاتنين بس، all لأكتر من اتنين، every بياخد فعل مفرد.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   }
  ],
  "tenses": [
   {
    "ar": "المضارع البسيط: الفعل بيبقى في المصدر مع I/you/we/they، وبياخد s مع he/she/it.",
    "en": "I work. You work. He works. She works. It works. We work. They work.",
    "plain": "القاعدة بتبدأ من الفاعل: هو أو هي أو it بياخدوا s، والباقي مصدر.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "الفعل اللي بينتهي بـ o أو ch أو sh أو ss أو x بياخد es مع he/she/it.",
    "en": "go → goes · watch → watches · finish → finishes · miss → misses · fix → fixes.",
    "plain": "الأفعال دي بتاخد es عشان النطق، وإلا الكلمة تبقى صعبة في الكلام.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "ساكن + y بيتحول ies مع he/she/it، ومتحرك + y بيفضل زي ما هو.",
    "en": "study → studies · carry → carries / play → plays · buy → buys.",
    "plain": "القاعدة بتخص الحروف الساكنة بس، والحرف المتحرك + y بيفضل زي ما هو.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "have مع he/she/it بتبقى has، وdo بتبقى does، وgo بتبقى goes.",
    "en": "She has a car. He does his homework. She goes to work at eight.",
    "plain": "التلاتة دول أفعال شاذة في المضارع، فبيتغير شكلهم مع he/she/it بس.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "النفي في المضارع البسيط: don't / doesn't + الفعل في المصدر (من غير s).",
    "en": "I don't work on Friday. He doesn't work on Friday. (not: doesn't works)",
    "plain": "بعد doesn't الفعل بيرجع للمصدر، والـ s بتتشال، وده أشهر غلط.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "السؤال في المضارع البسيط: Do / Does + الفاعل + المصدر.",
    "en": "Do you speak English? Does she live in Cairo?",
    "plain": "الفعل المساعد هو اللي بيشيل الزمن، والفعل الأصلي بيفضل مصدر.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "الإجابة القصيرة: Yes, I do. / No, she doesn't. بنرد بالفعل المساعد مش بالفعل الأصلي.",
    "en": "Do you work here? — Yes, I do. Does he drive? — No, he doesn't.",
    "plain": "الإجابة القصيرة بترد بالفعل المساعد، فمابنقولش Yes, I play.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "المضارع البسيط للعادة والروتين والحقيقة، مش للحاجة اللي بتحصل دلوقتي.",
    "en": "I drink tea every morning. The centre opens at nine. Water boils at 100°C.",
    "plain": "لو الحاجة بتحصل وانت بتتكلم، المضارع المستمر هو الصح مش البسيط.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "كلمات بتدل على المضارع البسيط: every day, usually, always, sometimes, never, on Mondays.",
    "en": "She usually finishes at four. We never work on Saturday.",
    "plain": "الكلمات دي علامات على العادة، فلو موجودة يبقى المضارع البسيط.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "ظرف التكرار بييجي قبل الفعل الأساسي وبعد فعل be.",
    "en": "He always comes early. He is always early.",
    "plain": "الظرف بييجي قبل الفعل الأساسي، لكن بعد فعل be، والترتيب ده ثابت.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "ترتيب التكرار من الأكتر للأقل: always, usually, often, sometimes, rarely, never.",
    "en": "always → usually → often → sometimes → rarely → never.",
    "plain": "الترتيب ده بيساعدك تعرف نسبة التكرار، فمش كلهم نفس الحاجة.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "المضارع المستمر: am/is/are + الفعل + ing، للحاجة اللي بتحصل دلوقتي.",
    "en": "I am working now. She is studying. They are waiting outside.",
    "plain": "المستمر بيتكون من فعل مساعد + ing، والفعل المساعد هو اللي بيتصرف.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "قواعد إضافة ing: run → running (نضاعف الساكن)، make → making (نشيل e)، lie → lying.",
    "en": "stop → stopping · write → writing · sit → sitting · die → dying.",
    "plain": "قواعد الـ ing بتتعلق بالحروف الأخيرة، والغلط فيها بيبان في الكتابة.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "نفي المضارع المستمر: am/is/are + not + ing، والسؤال بيتقدّم be على الفاعل.",
    "en": "He isn't working today. Are you listening? — Yes, I am.",
    "plain": "النفي بيحط not بعد الفعل المساعد، والسؤال بيقدمه على الفاعل.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "أفعال الحالة مش بتاخد ing: know, like, want, need, understand, believe, have (ملكية).",
    "en": "I know the answer. (not: I am knowing) · She wants a coffee. (not: is wanting)",
    "plain": "أفعال الحالة بتوصف شعور أو ملكية، فمابتحصلش في لحظة، فمابتاخدش ing.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "كلمات بتدل على المضارع المستمر: now, right now, at the moment, today, this week.",
    "en": "At the moment I am learning Access. This week we are reviewing.",
    "plain": "الكلمات دي بتقول إن الحاجة بتحصل دلوقتي، وده اللي بيفرق عن العادة.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "الفرق: المضارع البسيط للعادة، والمستمر للحاجة المؤقتة أو اللي بتحصل الآن.",
    "en": "I work in a centre. / I am working in Cairo this month.",
    "plain": "لو الحاجة مؤقتة أو شغالة دلوقتي، استخدم المستمر، ولو عادة استخدم البسيط.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "الفعل be نفسه مش بياخد ing في المضارع المستمر العادي.",
    "en": "She is tired now. (not: She is being tired)",
    "plain": "فعل be نفسه هو الفعل المساعد، فمابيتكررش مع ing.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "الماضي البسيط المنتظم: الفعل + ed، وبيبقى واحد لكل الضمائر.",
    "en": "work → worked · play → played · watch → watched · visit → visited.",
    "plain": "الماضي المنتظم أسهل، لأن الفعل واحد مع كل الضمائر ومش بيتصرف.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "قواعد ed: ساكن قصير بعد متحرك قصير بنضاعف الحرف (stop → stopped)، والحرف الساكن + y بيتحول ied.",
    "en": "stop → stopped · plan → planned / study → studied · carry → carried.",
    "plain": "المضاعفة بتحصل لما الكلمة قصيرة، والحرف الساكن + y بيتحول ied.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "نطق ed تلات صور: /t/ بعد الصوت الساكن، /d/ بعد المتحرك، /ɪd/ بعد t أو d.",
    "en": "worked /t/ · played /d/ · wanted /ɪd/.",
    "plain": "نطق ed بيتحدد بالصوت اللي قبلها، وده اللي بيفرق في الكلام.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "أفعال شاذة لازم تتحفظ بالماضي: go → went, have → had, do → did, make → made, take → took.",
    "en": "go → went · have → had · do → did · make → made · take → took.",
    "plain": "الأفعال دي أكتر الأفعال استخداماً، فبتتحفظ من الأول بالماضي.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "أفعال شاذة تانية: see → saw, come → came, get → got, say → said, buy → bought, think → thought.",
    "en": "see → saw · come → came · get → got · say → said · buy → bought · think → thought.",
    "plain": "المجموعة دي بتتكرر في الكلام اليومي، فحفظها بيحل نص المشكلة.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "وأيضًا: write → wrote, eat → ate, drink → drank, speak → spoke, give → gave, find → found, tell → told, know → knew.",
    "en": "write → wrote · eat → ate · drink → drank · speak → spoke · give → gave · find → found · tell → told · know → knew.",
    "plain": "لما تحفظ فعل شاذ، احفظه بتصريفاته التلاتة مرة واحدة.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "put وread وcut مابيتغيروش في الكتابة، لكن read نطقها بتتغير لـ /red/.",
    "en": "I put it here yesterday. I read the email this morning. (read = /red/)",
    "plain": "التلاتة دول شكلهم زي ما هو، لكن النطق بيتغير، فخد بالك وانت بتقرا.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "نفي الماضي: didn't + الفعل في المصدر، والفعل مابيرجعش ماضي تاني.",
    "en": "I didn't go yesterday. (not: didn't went) She didn't call me.",
    "plain": "بعد didn't الفعل بيرجع مصدر، لأن الزمن اتحمل بالفعل المساعد.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "سؤال الماضي: Did + الفاعل + المصدر، والإجابة القصيرة بـ did / didn't.",
    "en": "Did you finish the report? — Yes, I did. / No, I didn't.",
    "plain": "السؤال بيبدأ بالفعل المساعد، والفعل الأصلي بيفضل مصدر.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "فعل be في الماضي: was مع I/he/she/it، وwere مع you/we/they.",
    "en": "I was at home. They were at the centre. She was tired.",
    "plain": "فعل be في الماضي بيتصرف، وده الفرق بينه وبين الأفعال العادية.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "نفي was/were بـ wasn't وweren't، والسؤال بتقديم was/were.",
    "en": "He wasn't in the office. Were you at the meeting? — Yes, I was.",
    "plain": "wasn't وweren't هما النفي، والسؤال بيتقدم فيه الفعل على الفاعل.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "كلمات بتدل على الماضي البسيط: yesterday, last week, two days ago, in 2020, on Monday.",
    "en": "I finished the course last month. She called two hours ago.",
    "plain": "الكلمات دي بتقول إن الحدث انتهى في وقت ماضي، فالماضي البسيط هو الصح.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "ago بتيجي بعد الفترة، وlast قبلها.",
    "en": "three days ago · last year · two weeks ago · last Monday.",
    "plain": "ago بعد الفترة، وlast قبلها، والترتيب بيفرق في المعنى.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "الماضي المستمر: was/were + ing، لحاجة كانت شغالة في وقت معين في الماضي.",
    "en": "At eight o'clock I was driving to work. They were studying all evening.",
    "plain": "المستمر في الماضي بيرسم حاجة كانت شغالة، ومش بيقول إنها خلصت.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "لما حاجة قطعَت حاجة: المقطع في الماضي البسيط، والخلفية في الماضي المستمر، مع when أو while.",
    "en": "I was cooking when the phone rang. While I was driving, it started to rain.",
    "plain": "المقطع بيبقى ماضي بسيط والخلفية مستمرة، والكلمة when هي اللي بتربط.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "while بتجيي قبل الماضي المستمر عادة، وwhen قبل الماضي البسيط.",
    "en": "While I was waiting, I read the manual. When he arrived, we started.",
    "plain": "while مع الحدث الطويل، وwhen مع القصير، وده بيسهل الحكاية.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "الماضي البسيط بيسرد الأحداث بالترتيب، والمستمر بيرسم الخلفية.",
    "en": "I got home, I opened the door, and I saw the letter. It was raining and the street was empty.",
    "plain": "البسيط بيمشي الأحداث واحد ورا التاني، والمستمر بيوصف الجو.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "الحكاية أو التقرير بيفضل ماضي بسيط من أوله لآخره، مابنخلطش مع المضارع.",
    "en": "Yesterday I went to the centre, I met the manager, and we talked about the new class.",
    "plain": "الحكاية مابتتنقلش للمضارع في النص، وإلا القارئ يتلخبط في الزمن.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "المضارع التام: have/has + التصريف التالت، وبيربط الماضي بالحاضر.",
    "en": "I have finished the report. She has left the office.",
    "plain": "التام بيربط اللي حصل باللي موجود دلوقتي، ومش بيقول امتى بالظبط.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "التصريف التالت المنتظم زي ed، والشاذ بيتحفظ: go → gone, see → seen, do → done, write → written.",
    "en": "go → gone · see → seen · do → done · write → written · eat → eaten · take → taken.",
    "plain": "التصريف التالت هو اللي بيدخل في التام، والشاذ بيتحفظ.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "نفي المضارع التام: haven't / hasn't + التصريف التالت.",
    "en": "I haven't finished yet. He hasn't called me.",
    "plain": "النفي بيحط not بعد have/has، والفعل بيفضل في التصريف التالت.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "السؤال بـ Have/Has + الفاعل + التصريف التالت.",
    "en": "Have you seen the new form? Has she sent the file?",
    "plain": "السؤال بيتقدم فيه have/has، والفعل بيفضل في التصريف التالت.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "للتجربة في العمر: ever في السؤال وnever في النفي، من غير تحديد وقت.",
    "en": "Have you ever used Access? — No, I have never used it.",
    "plain": "ever في السؤال وnever في النفي، والحاجة من غير وقت محدد.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "just وalready في الإيجابي، وyet في النفي والسؤال.",
    "en": "I have just sent it. She has already left. I haven't finished yet. Have you eaten yet?",
    "plain": "just وalready في الإيجابي، وyet في النفي والسؤال في الآخر.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "for للمدة (for three years) وsince لنقطة البداية (since 2020).",
    "en": "I have worked here for two years. I have lived in Cairo since 2020.",
    "plain": "for بتعد المدة، وsince بتقول نقطة البداية، والغلط فيهم بيفرق في المعنى.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "المضارع التام مابنستخدمهوش مع وقت ماضي محدد.",
    "en": "I have seen him yesterday ✗ → I saw him yesterday ✓",
    "plain": "لو ذكرت وقت ماضي محدد، استخدم الماضي البسيط مش التام.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "الفرق: past simple لحدث منتهي بوقته، present perfect لنتيجة لسه مؤثرة أو تجربة.",
    "en": "I sent the email at nine. / I have sent the email (so it is done now).",
    "plain": "لو الوقت انتهى ومش مؤثر، ماضي بسيط، ولو النتيجة لسه، تام.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "will + المصدر لكل الضمائر، للقرار اللحظي والوعد والتوقع.",
    "en": "I will call you tonight. Don't worry, I will help you.",
    "plain": "will بتيجي مع كل الضمائر، والفعل بعدها مصدر من غير to.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "نفي will: won't، والسؤال بتقديم will.",
    "en": "He won't come today. Will you be at the centre tomorrow?",
    "plain": "النفي بـ won't، والسؤال بتقديم will على الفاعل.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "going to + المصدر للخطة اللي اتقررت قبل الكلام، وللدليل الواضح.",
    "en": "I am going to study Access next month. Look at those clouds — it is going to rain.",
    "plain": "going to بتقول إن الخطة موجودة قبل الكلام، أو فيه دليل واضح.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "الفرق: will للقرار في نفس اللحظة، وgoing to لخطة موجودة.",
    "en": "The phone is ringing — I will answer it. / I am going to visit my family on Friday.",
    "plain": "لو القرار في نفس اللحظة، will، ولو الخطة قديمة، going to.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "المضارع المستمر بيستخدم للموعد المتفق عليه في المستقبل.",
    "en": "I am meeting the manager at ten tomorrow.",
    "plain": "المضارع المستمر بيستخدم لموعد متفق عليه، زي I am meeting him tomorrow.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "بعد when وif في المستقبل بنستخدم المضارع، مش will.",
    "en": "When I finish, I will call you. If it rains, we will stay at home.",
    "plain": "بعد when وif بنستخدم المضارع، لأن will مابتجيش في الشرط.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "will وgoing to مابيتستخدموش مع بعض في نفس الجملة.",
    "en": "I will go tomorrow. (not: I will going)",
    "plain": "الجملة الواحدة بتحتاج صيغة مستقبل واحدة، والخلط بيلخبط المعنى.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "كلمات بتدل على المستقبل: tomorrow, next week, in two days, soon, tonight.",
    "en": "I will send it tomorrow. We are going to start next week.",
    "plain": "الكلمات دي بتقول إن الحاجة لسه جاية، فالصيغة لازم تبقى مستقبل.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "الأمر: الفعل في المصدر من غير فاعل، والنفي بـ Don't.",
    "en": "Open the file. Send the email. Don't close the window.",
    "plain": "الأمر بيبدأ بالفعل، والنفي بـ Don't، ومفيش فاعل في الجملة.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "الأمر المؤدب: Please + الأمر، أو Could you + المصدر.",
    "en": "Please wait a moment. Could you send it again?",
    "plain": "please أو could you بيحوّلوا الأمر لطلب، والنبرة بتتغير.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "let's + المصدر للاقتراح الجماعي.",
    "en": "Let's start the meeting. Let's check the numbers together.",
    "plain": "let's بتجمع المتكلم مع اللي بيكلمه، وبعدها الفعل مصدر.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "الطلب من حد تاني: Ask him to come. Tell her to wait. والنفي: tell him not to wait.",
    "en": "Ask Ahmed to call me. Tell her not to send it yet.",
    "plain": "الفعل بعد ask/tell بيبقى to + مصدر، والنفي بـ not to.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "المبني للمجهول البسيط: be + التصريف التالت، لما الفاعل مش مهم.",
    "en": "The report was written yesterday. The email is sent automatically.",
    "plain": "المجهول بيستخدم لما الفاعل مش معروف أو مش مهم، والتركيز على الحاجة.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "لو عايز تقول مين عمل الحاجة في المجهول: by + الفاعل في الآخر.",
    "en": "The form was signed by the manager.",
    "plain": "by + الفاعل في الآخر بيقول مين عمل الحاجة، ولو مش مهم بيتشال.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "الكلام المنقول: بنرجع الفعل خطوة للماضي.",
    "en": "\"I am busy.\" → He said he was busy. \"I will call.\" → She said she would call.",
    "plain": "في الكلام المنقول الفعل بيرجع خطوة، لأن الكلام اتقال قبل كده.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "في الكلام المنقول الضمائر بتتغير حسب اللي بيتكلم.",
    "en": "\"I sent you the file.\" → He said he had sent me the file.",
    "plain": "الضمائر بتتغير حسب المتكلم، فـ I في الكلام الأصلي بتتحول he أو she.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "would like معناها عايز بأدب، وبعدها اسم أو to + مصدر.",
    "en": "I would like a coffee. I would like to book a room.",
    "plain": "would like أأدب من want، وبعدها اسم أو to + مصدر.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "الشرط الأول: If + مضارع، will + مصدر، لاحتمال حقيقي.",
    "en": "If you finish early, we will go together. If he calls, I will tell him.",
    "plain": "الشرط الأول بيقول احتمال حقيقي، والصيغة: مضارع في الشرط وwill في الجواب.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "الشرط الصفري: If + مضارع، مضارع، للحقيقة العامة.",
    "en": "If you press F5, the query runs.",
    "plain": "الشرط الصفري للحقائق العامة، والزمن واحد في الطرفين.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "قبل ما تحكي حكاية، حدد الوقت من أول جملة، وبعدها كمّل بالماضي.",
    "en": "Last Thursday I went to the centre. I met the trainer and we started at nine.",
    "plain": "الوقت في أول الحكاية بيثبت الزمن، وبعدها مفيش داعي تكرره كل جملة.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "still للحاجة اللي لسه مستمرة، وyet للنفي والسؤال.",
    "en": "He is still working. I haven't finished yet.",
    "plain": "still في الإيجابي للحاجة المستمرة، وyet في النفي والسؤال.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "soon قريب، وlater بعدين، وin + فترة للمستقبل.",
    "en": "I will send it soon. I will call you later. I will be there in ten minutes.",
    "plain": "soon قريب من غير رقم، وlater بعد حدث تاني، وin + فترة بتحدد المدة.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "عشان تسأل عن الخطط: What are you going to do…? وعن التوقع: What will happen…?",
    "en": "What are you going to do after the course? What will happen if we are late?",
    "plain": "السؤال عن الخطة بـ going to، وعن التوقع بـ will، والفرق في النية.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "الجملة الواحدة مابتحتويش على زمنين متضاربين: مضارع بسيط ومضارع مستمر مع بعض.",
    "en": "I study Access and I work at the centre. (not: I study and I am working at the centre.)",
    "plain": "الزمنين المتضاربين بيعملوا جملة مش مفهومة، فاختار زمن واحد للجملة.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "عشان تحكي عن خبر جديد: I have got good news، وبعدها التفاصيل في الماضي.",
    "en": "I have got good news — I passed the exam yesterday.",
    "plain": "الخبر الجديد بيبدأ بالتام، والتفاصيل بعدها ماضي بسيط.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "every day وevery week مابياخدوش on.",
    "en": "I work every day. (not: on every day)",
    "plain": "العبارات دي مابتاخدش on، لأنها بتقول التكرار مش اليوم بالظبط.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "الوقت في الجملة بييجي في الآخر عادة، وبين الفاعل والفعل لو عايز تشدد عليه.",
    "en": "I usually start at nine. / At nine I usually start work.",
    "plain": "الوقت في الآخر هو الطبيعي، والتقديم بيدّي تشديد على الزمن.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "التوقع بدون دليل بـ will، والتوقع بدليل واضح بـ going to.",
    "en": "I think he will pass. He has studied hard — he is going to pass.",
    "plain": "الدليل الواضح هو اللي بيفرق بين will وgoing to في التوقع.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   }
  ],
  "sentence": [
   {
    "ar": "أسئلة نعم/لا بتبدأ بفعل مساعد: Do, Does, Did, Is, Are, Was, Were, Have, Can, Will.",
    "en": "Do you work here? Is she a student? Have you finished? Can he drive?",
    "plain": "السؤال بيبدأ بالفعل المساعد، وده اللي بيميزه عن الجملة العادية.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "سؤال WH: كلمة السؤال الأول، وبعدها الفعل المساعد، وبعدها الفاعل.",
    "en": "Where do you live? What did he say? When are you coming?",
    "plain": "الترتيب في سؤال WH: كلمة السؤال، الفعل المساعد، الفاعل، وبعدها الفعل.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "لما who أو what يبقوا فاعل، مابنحتاجش do: Who called you?",
    "en": "Who called you? What happened? (not: Who did call you?)",
    "plain": "لما كلمة السؤال تكون الفاعل، مفيش do، والفعل بياخد زمنه العادي.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "كلمات السؤال: what, where, when, who, why, which, how, whose, how much, how many.",
    "en": "what · where · when · who · why · which · how · whose · how much · how many.",
    "plain": "كل كلمة سؤال ليها إجابة مختلفة، فاختار اللي يسأل عن الحاجة المطلوبة.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "How far للمسافة، وHow long للمدة، وHow often للتكرار.",
    "en": "How far is the centre? How long does the class take? How often do you meet?",
    "plain": "المسافة والمدة والتكرار كل واحدة ليها كلمة، والغلط بيغير السؤال.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "Which للاختيار من مجموعة، وWhat للسؤال العام.",
    "en": "Which file do you mean, the first or the second? What do you need?",
    "plain": "which بتديك اختيارات محددة، وwhat سؤال مفتوح.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "السؤال المؤدب في الشغل بيبدأ بـ Could you / Would you mind، وبعده طلب واضح.",
    "en": "Could you send me the file today? Would you mind checking this?",
    "plain": "الطلب المؤدب في الشغل بيبدأ بمجاملة، وبعدها الطلب واضح ومحدد.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "مابنحطش do في السؤال اللي فيه فعل مساعد أو be.",
    "en": "Are you ready? (not: Do you are ready?) Can you help? (not: Do you can help?)",
    "plain": "فعل مساعد واحد كفاية، فـ Do you can غلط لأن can مساعد أصلاً.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "الترتيب في الجملة: الفاعل، الفعل، المفعول، بعدين المكان، بعدين الزمان.",
    "en": "I sent the report to the manager yesterday. (not: I sent yesterday the report.)",
    "plain": "الترتيب ده هو الأساس، ولو اتغير المعنى بيتلخبط أو الجملة تبقى غلط.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "الظرف اللي بيحدد الزمن بييجي في الآخر، والزمن المحدد بالظبط ممكن ييجي في الأول.",
    "en": "We finished the work at five. / At five we finished the work.",
    "plain": "الزمن المحدد بالظبط ممكن ييجي في الأول للتشديد، وغير كده في الآخر.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "الصفة قبل الاسم، والظرف بعد الفعل أو بعد المفعول.",
    "en": "a quick answer / He answered quickly. She speaks clearly.",
    "plain": "الصفة بتوصف الاسم فبتيجي قبله، والظرف بيوصف الفعل فبييجي بعده.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "and بتضيف، but بتعارض، because بتشرح السبب، so بتقول النتيجة.",
    "en": "I called him and he answered. It is small but useful. I was late because the bus was full. It was late, so we went home.",
    "plain": "كل أداة بتقول علاقة مختلفة بين الجملتين، فاختار حسب المعنى.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "although وthough بتبدأ جملة التنازل، ومابنستخدمش معاها but في نفس الجملة.",
    "en": "Although he was tired, he finished the report. (not: Although he was tired, but he finished.)",
    "plain": "although وbut بيعملوا نفس الشغل، فمابنستخدمهمش مع بعض.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "or للاختيار، وalso وtoo للإضافة، وeither في النفي.",
    "en": "Tea or coffee? He also works on Saturday. I don't like it either.",
    "plain": "or بين قيمتين بتخلي المستخدم يختار، وtoo في الآخر بمعنى كمان، وeither في النفي.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "however بتبدأ جملة جديدة في الكتابة الرسمية، وبعدها فاصلة.",
    "en": "The price is good. However, delivery takes a week.",
    "plain": "however في الكتابة الرسمية بتبدأ جملة جديدة، والفاصلة بعدها.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "who للشخص، which للحاجة، that للاتنين في الجملة الموصولة المحددة.",
    "en": "The man who called is my manager. The file which I sent is open. The form that we need is here.",
    "plain": "who للشخص، which للحاجة، وthat بتشتغل للاتنين في الجملة المحددة.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "في الجملة الموصولة المحددة مابنحطش فاصلة، وفي غير المحددة بنحط commas.",
    "en": "The students who passed got certificates. / My brother, who lives in Cairo, is a doctor.",
    "plain": "الفاصلة بتفرق بين المعلومة الضرورية والمعلومة الإضافية.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "where للمكان، وwhen للزمن في الجملة الموصولة.",
    "en": "The centre where I study is in Fayoum. The day when we met was hot.",
    "plain": "where بتحل محل المكان، وwhen بتحل محل الزمن في الجملة الموصولة.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "بعد like وlove وenjoy وhate بنستخدم ing.",
    "en": "I enjoy learning English. She likes working with numbers.",
    "plain": "الأفعال دي بتوصف استمتاع أو كره، فبعدها الفعل بيبقى في صيغة ing.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e3"
   },
   {
    "ar": "بعد want وneed وdecide وhope وwould like بنستخدم to + مصدر.",
    "en": "I want to learn Access. He decided to apply. We hope to finish today.",
    "plain": "الأفعال دي بتوصف نية أو قرار، فبعدها to + مصدر.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e3"
   },
   {
    "ar": "بعد can, must, should, will, may الفعل بييجي مصدر من غير to.",
    "en": "I can swim. You must wait. He will come. (not: can to swim)",
    "plain": "الأفعال المساعدة مابتاخدش to، والفعل بعدها مصدر على طول.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e10"
   },
   {
    "ar": "can للقدرة والطلب، وcould للماضي أو الطلب المؤدب، وmay للإذن.",
    "en": "I can type fast. Could you repeat? May I come in?",
    "plain": "can للقدرة، وcould للماضي أو الأدب، وmay للإذن الرسمي.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "must للإلزام القوي من المتكلم، وhave to للإلزام من بره.",
    "en": "You must stop at the red light. I have to wear a uniform at work.",
    "plain": "must من جواك، وhave to من بره (قانون أو شغل)، والمعنى قريب.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "should للنصيحة، وshouldn't للنصيحة بالنفي.",
    "en": "You should sleep early. You shouldn't send an email when you are angry.",
    "plain": "should نصيحة مش إلزام، والنفي shouldn't بيقول الأحسن ماتعملش.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "mustn't معناها ممنوع، وdon't have to معناها مش لازم.",
    "en": "You mustn't smoke here. You don't have to come early.",
    "plain": "ممنوع ومش لازم معناهم مختلفين تماماً، والخلط بينهم بيعمل مشكلة.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "نفي can: can't، ونفي could: couldn't.",
    "en": "I can't open the file. He couldn't come yesterday.",
    "plain": "النفي بيتحط على الفعل المساعد نفسه، والفعل بعده مصدر.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "المقارنة: صفة قصيرة + er + than، وصفة طويلة بـ more + صفة + than.",
    "en": "This room is bigger than that one. Access is more difficult than Word.",
    "plain": "الصفة القصيرة بتاخد er، والطويلة بتاخد more، والفرق في عدد الحروف.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e6"
   },
   {
    "ar": "التفضيل: the + صفة + est للقصيرة، وthe most + صفة للطويلة.",
    "en": "This is the biggest class in the centre. It is the most useful lesson.",
    "plain": "التفضيل بيحتاج the قبل الصفة، وده اللي بيفرق عن المقارنة.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e6"
   },
   {
    "ar": "صفات شاذة: good → better → the best، bad → worse → the worst، far → further.",
    "en": "good/better/best · bad/worse/worst · far/further/furthest.",
    "plain": "الصفات دي شاذة، فمابتمشيش على قاعدة er وest، وبتتحفظ.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e6"
   },
   {
    "ar": "مضاعفة الحرف الأخير في المقارنة: big → bigger، hot → hotter، thin → thinner.",
    "en": "big → bigger · hot → hotter · thin → thinner · easy → easier.",
    "plain": "المضاعفة بتحصل في الكلمات القصيرة اللي بتنتهي بحرف ساكن، زي big.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e6"
   },
   {
    "ar": "as + صفة + as للمساواة، وnot as … as للنقص.",
    "en": "He is as fast as me. This test is not as hard as the last one.",
    "plain": "المساواة بـ as … as، والنقص بـ not as … as، والصفة في النص.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e6"
   },
   {
    "ar": "more بتستخدم مع الاسم المعدود واللامعدود للتعبير عن الكمية الأكبر.",
    "en": "We need more chairs. I need more time.",
    "plain": "more بتستخدم مع الأسماء للكمية، ومع الصفات الطويلة للمقارنة.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e6"
   },
   {
    "ar": "much للامعدود، وmany للمعدود، وa lot of للاتنين في الجمل العادية.",
    "en": "How much money? How many students? A lot of water. A lot of books.",
    "plain": "much للامعدود، وmany للمعدود، وa lot of بتشتغل في الحالتين.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e5"
   },
   {
    "ar": "some في الإيجابي، وany في النفي والسؤال.",
    "en": "I have some questions. I don't have any money. Do you have any paper?",
    "plain": "some في الإيجابي، وany في النفي والسؤال، وده الترتيب الطبيعي.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e5"
   },
   {
    "ar": "some بتستخدم في السؤال لو العرض أو الطلب متوقع إنه أيوة.",
    "en": "Would you like some tea? Can I have some water, please?",
    "plain": "لو بتعرض حاجة أو بتطلب، some مقبولة في السؤال.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e5"
   },
   {
    "ar": "a few مع المعدود، وa little مع اللامعدود، وfew/little معناها قليل ومش كفاية.",
    "en": "a few students · a little time · few people came (almost none) · little money (not enough).",
    "plain": "a few وa little معناها شوية، وfew وlittle معناها قليل ومش كافي.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e5"
   },
   {
    "ar": "a lot of وlots of بيتستخدموا في الإيجابي أكتر، وmuch/many في النفي والسؤال.",
    "en": "I have a lot of work. I don't have much time. Do you have many clients?",
    "plain": "much وmany في النفي والسؤال أكتر، وa lot of في الإيجابي.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e5"
   },
   {
    "ar": "how much للسعر وللامعدود، وhow many للعدد.",
    "en": "How much is it? How much sugar? How many copies do you need?",
    "plain": "how much للسعر والكمية غير المعدودة، وhow many للعدد.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e5"
   },
   {
    "ar": "enough بعد الصفة وقبل الاسم.",
    "en": "The room is big enough. We have enough time.",
    "plain": "enough بعد الصفة وقبل الاسم، ومكانها بيفرق في المعنى.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e5"
   },
   {
    "ar": "too معناها أكتر من اللازم، وvery معناها جدًا بدون معنى الزيادة.",
    "en": "It is too expensive (more than I can pay). It is very expensive (a fact).",
    "plain": "too معناها زيادة عن اللازم، وvery معناها جداً من غير معنى الزيادة.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e5"
   },
   {
    "ar": "in للشهر والسنة والفصل والفترة، وon لليوم والتاريخ، وat للساعة والوقت المحدد.",
    "en": "in July · in 2026 · in winter · on Monday · on 5 May · at 9 o'clock · at noon.",
    "plain": "in للفترة الطويلة، on لليوم، at للساعة، وده الترتيب اللي بيتحفظ.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e4"
   },
   {
    "ar": "in للداخل، وon على السطح، وat عند نقطة محددة.",
    "en": "in the office · on the desk · at the door · at the bus stop.",
    "plain": "in للداخل، on للسطح، at للنقطة، والفرق في الصورة الذهنية.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e4"
   },
   {
    "ar": "under تحت، above فوق من غير لمس، over فوق أو عبر، between بين اتنين، among بين مجموعة.",
    "en": "under the table · above the door · over the bridge · between the two rooms · among the students.",
    "plain": "under وabove للعلاقة الرأسية، وover معناها فوق أو عبر، وبين للاتنين.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e4"
   },
   {
    "ar": "next to جنب، near قريب، opposite قصاد، behind ورا، in front of قدام.",
    "en": "next to the printer · near the centre · opposite the bank · behind the building · in front of the class.",
    "plain": "حروف المكان دي بتوصف القرب والبعد، والاختيار بيعتمد على الصورة.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e4"
   },
   {
    "ar": "by بمعنى بواسطة أو جنب، ومع المواصلات: by bus, by car.",
    "en": "written by Ahmed · by the window · by train.",
    "plain": "by مع المواصلات ومعناها بواسطة، وبتيجي كمان بمعنى جنب.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e4"
   },
   {
    "ar": "from … to … من … لـ …، وuntil لحد.",
    "en": "from nine to five · until Friday · I work from Sunday to Thursday.",
    "plain": "from … to … بتحدد البداية والنهاية، وuntil بتقول لحد امتى بس.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e4"
   },
   {
    "ar": "الفعل مع حرف الجر الثابت بيتحفظ كوحدة واحدة.",
    "en": "wait for · listen to · look at · ask for · pay for · arrive at (a place) / arrive in (a city).",
    "plain": "الفعل مع حرف الجر بيتحفظ كوحدة واحدة، لأن المعنى بيتغير لو الحرف اتغير.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e3"
   },
   {
    "ar": "interested in وgood at وafraid of وresponsible for، وبعدها اسم أو ing.",
    "en": "I am interested in computers. She is good at typing. He is responsible for the reports.",
    "plain": "الصفة مع حرف الجر الثابت لازم تتحفظ مع بعض، وبعدها اسم أو فعل في صيغة ing.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e3"
   },
   {
    "ar": "الجملة الإنجليزية مابتطولش أكتر من فكرتين، والربط الزيادة بيصعّب القراءة.",
    "en": "I received your email. I will send the file tomorrow.",
    "plain": "الفكرة الواحدة في الجملة بتخلي القارئ يتابع، والربط الزيادة بيلخبط المعنى.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "في الإيميل الرسمي بنستخدم جمل قصيرة ومباشرة، مابنلفش حول المعنى.",
    "en": "Please send the signed copy by Thursday.",
    "plain": "الإيميل الرسمي بيمشي على المباشرة، واللف بيتعب القارئ ومابيوصلش الطلب.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "الطلب بلطف في الشغل بيقلل الأمر: Could you possibly…? بدل Send me…",
    "en": "Could you possibly check the numbers before I send them?",
    "plain": "كلمة possibly بتخفف الأمر، والطلب بيبقى أسهل في القبول.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "الاعتذار في الإيميل: I am sorry for the delay، وبعده السبب والميعاد الجديد.",
    "en": "I am sorry for the delay. The file is attached now.",
    "plain": "الاعتذار بيبدأ بالأسف، وبعده سبب قصير وميعاد جديد، وده بيمنع الغضب.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "عشان تتأكد إن حد فاهم: Does that make sense? / Is that clear?",
    "en": "Does that make sense? Is that clear so far?",
    "plain": "السؤال ده بيتأكد إن الطرف التاني فهم، وبيوفر مشاكل بعدين.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "عشان تطلب توضيح: Could you say that again, please? / What do you mean by …?",
    "en": "Could you say that again, please? What do you mean by \"urgent\"?",
    "plain": "طلب التوضيح بأدب بيمنع الغلط، والبديل هو إنك تعمل حاجة مش مطلوبة.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "الجملة الواحدة فاعل واحد وفعل واحد أساسي؛ الأفعال التانية بتتحول لـ to + مصدر أو ing.",
    "en": "I want to send the file. (not: I want send the file)",
    "plain": "الجملة ليها فعل أساسي واحد، والأفعال التانية بتتحول لصيغة تانية.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "الفاعل لازم يظهر في الإنجليزي، مابنشيلوش زي العربي.",
    "en": "He is a student. (not: Is a student)",
    "plain": "الإنجليزي مابيقبلش جملة من غير فاعل، فلو مفيش فاعل بنستخدم it أو there.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e2"
   },
   {
    "ar": "الجمع بياخد فعل جمع، والمفرد فعل مفرد، والأسماء اللامعدودة فعل مفرد.",
    "en": "The students are here. The student is here. The information is correct.",
    "plain": "الفعل بيتطابق مع الاسم، فالجمع بياخد فعل جمع، واللامعدود بياخد فعل مفرد.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e2"
   },
   {
    "ar": "الاختصارات في الكتابة الرسمية بتتكتب كاملة: do not، بدل don't.",
    "en": "We do not accept cash. (formal email)",
    "plain": "الكتابة الرسمية بتكتب الاختصارات كاملة، والاختصار مقبول في الكلام والودّي.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "النقطتين (:) بتيجي قبل القائمة، والفاصلة (,) بتفصل العناصر.",
    "en": "We need three things: paper, ink and a stapler.",
    "plain": "النقطتين بتقدم القايمة، والفاصلة بتفصل العناصر، ومكانهم بيفرق في الشكل.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "علامة الاستفهام بتيجي في آخر السؤال بس، وعلامة التعجب بتقلل الرسمية.",
    "en": "Where is the file? / Thanks! (fine with a colleague, not in a formal report)",
    "plain": "علامة الاستفهام في آخر السؤال بس، والتعجب الزيادة بيخلي الكتابة أقل رسمية.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "عشان تقترح: Why don't we…? / Shall we…? / We could…",
    "en": "Why don't we meet at ten? Shall we start?",
    "plain": "الاقتراح بيبدأ بـ why don't we أو shall we، وده بيخلي الطرف التاني يشارك.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "عشان توافق أو ترفض بأدب: That works for me / I am afraid I can't.",
    "en": "That works for me. — I am afraid I can't on Sunday.",
    "plain": "الموافقة والرفض بأدب بتحفظ العلاقة، والرفض المباشر بيزعل في الشغل.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "النية والوعد: I will + فعل، وبعدها تفاصيل الوقت.",
    "en": "I will send it before noon.",
    "plain": "الوعد بيستخدم will، وبعده تفاصيل الوقت، وإلا الوعد يبقى كلام عام.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e10"
   },
   {
    "ar": "الفرق بين job وwork: job اسم معدود للوظيفة، وwork شغل بمعنى عام.",
    "en": "He has a good job. I have a lot of work today.",
    "plain": "job وظيفة محددة معدودة، وwork نشاط عام غير معدود، والخلط بينهم غلط شائع.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e6"
   }
  ],
  "vocab_work": [
   {
    "ar": "employee = موظف، employer = صاحب العمل. الاتنين بيتلخبطوا.",
    "en": "She is an employee at the bank. The employer pays the salary.",
    "plain": "الموظف هو اللي بيشتغل، وصاحب العمل هو اللي بيدفع، والخلط بينهم بيعكس المعنى.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "salary = المرتب الشهري، wage = الأجر اليومي أو بالساعة.",
    "en": "He gets a good salary. The workers are paid a daily wage.",
    "plain": "المرتب بيتدفع شهري، والأجر بيتحسب بالساعة أو اليوم، والفرق مهم في العقود.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "shift = الوردية، overtime = ساعات إضافية، day off = يوم راحة.",
    "en": "I work the night shift. I did three hours of overtime. Sunday is my day off.",
    "plain": "الوردية وقت العمل، والساعات الإضافية برة الوقت، ويوم الراحة حق.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "colleague = زميل شغل، manager = المدير، supervisor = المشرف.",
    "en": "My colleague helped me. The supervisor checks the work.",
    "plain": "الزميل في نفس المستوى، والمدير فوقك، والمشرف بيتابع الشغل اليومي.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "department = قسم، branch = فرع، head office = الإدارة الرئيسية.",
    "en": "He works in the sales department of the Cairo branch.",
    "plain": "القسم جزء من الشركة، والفرع مكان تاني، والإدارة الرئيسية المركز.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "apply for a job = يقدم على وظيفة، interview = مقابلة، CV = السيرة الذاتية.",
    "en": "I applied for a job at the centre. My interview is on Sunday.",
    "plain": "التقديم على وظيفة بيبدأ بالسيرة الذاتية، والمقابلة بعدها، والترتيب مهم.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "experience = خبرة (لامعدود)، training = تدريب.",
    "en": "She has five years of experience. The training lasts three weeks.",
    "plain": "الخبرة بتتحسب بالسنين وبتتكتب من غير s، والتدريب حاجة تانية.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "contract = عقد، full-time = دوام كامل، part-time = دوام جزئي.",
    "en": "I signed a one-year contract. He works part-time.",
    "plain": "العقد بيثبت الشروط، والدوام الكامل والجزئي بيتحددوا في العقد.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "deadline = آخر ميعاد، task = مهمة، report = تقرير.",
    "en": "The deadline is Thursday. Send me the report today.",
    "plain": "آخر ميعاد للتسليم هو اللي بيتحدد فيه الالتزام، والمهمة والتقرير شغل.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "meeting = اجتماع، agenda = جدول الأعمال، minutes = محضر الاجتماع.",
    "en": "The meeting starts at ten. The agenda has four points. I write the minutes.",
    "plain": "الاجتماع ليه جدول أعمال قبل، ومحضر بعد، والاتنين بيمنعوا النسيان.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "promotion = ترقية، resignation = استقالة، notice = إخطار قبل ترك العمل.",
    "en": "He got a promotion. She handed in her resignation. I gave one month's notice.",
    "plain": "الترقية والاستقالة والإخطار مصطلحات إدارية، والإخطار قبل ترك العمل شرط في العقود.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "customer = عميل بيشتري، client = عميل بخدمة، supplier = مورّد.",
    "en": "The customer paid in cash. Our client needs a report. The supplier delivers on Monday.",
    "plain": "العميل بيشتري منتج، والعميل التاني بياخد خدمة، والمورّد بيوفر البضاعة.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "attach = يرفق، attachment = مرفق، forward = يحوّل.",
    "en": "I attached the file. The attachment is a PDF. Please forward it to the manager.",
    "plain": "إرفاق الملف حاجة، والمرفق نفسه حاجة، والتحويل بيبعت الرسالة لشخص تاني.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "cc = نسخة لشخص، bcc = نسخة مخفية، reply all = رد على الكل.",
    "en": "I cc'd the supervisor. Use bcc for a long list. Don't reply all by mistake.",
    "plain": "نسخة لشخص معروف، ونسخة مخفية محدش بيشوفها، والرد على الكل بيروح للجميع.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "draft = مسودة، signature = توقيع، subject = عنوان الرسالة.",
    "en": "I saved it as a draft. My signature is at the end. The subject is clear.",
    "plain": "المسودة مسودة قبل الإرسال، والتوقيع في الآخر، والعنوان بيقول الرسالة عن إيه.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "urgent = عاجل، as soon as possible = في أقرب وقت، by = بحلول.",
    "en": "This is urgent. Please reply as soon as possible, by Tuesday.",
    "plain": "العاجل بيلزم برد سريع، وفي أقرب وقت مرن، وبحلول بحدد ميعاد.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "confirm = يأكد، cancel = يلغي، reschedule = يغير الميعاد.",
    "en": "Please confirm the booking. We had to cancel the class. Can we reschedule?",
    "plain": "التأكيد والإلغاء وتغيير الميعاد أفعال إدارية بتتكرر في الشغل.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "enclose = يرفق مع الخطاب، regarding = بخصوص، accordingly = على هذا الأساس.",
    "en": "I enclose the invoice. Regarding your email of 3 May, the price is fixed.",
    "plain": "المصطلحات دي بتتكتب في الخطابات الرسمية، وبتخلي النبرة مهنية.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "invoice = فاتورة، receipt = إيصال، quotation = عرض سعر.",
    "en": "Please find the invoice attached. Keep the receipt. Send me a quotation.",
    "plain": "الفاتورة بتطلب فلوس، والإيصال بيثبت الدفع، وعرض السعر بيقول التكلفة قبل الشغل.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "price = السعر، cost = التكلفة، fee = رسم مقابل خدمة.",
    "en": "The price is 200 pounds. The cost includes delivery. There is a small fee.",
    "plain": "السعر اللي بيدفعه العميل، والتكلفة اللي بتدفعها انت، والرسم مقابل خدمة.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e5"
   },
   {
    "ar": "discount = خصم، tax = ضريبة، total = الإجمالي.",
    "en": "We give a 10% discount for students. Tax is added at the end. The total is 550 pounds.",
    "plain": "الخصم بينزل من السعر، والضريبة بتتضاف، والإجمالي بعد الاتنين.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e5"
   },
   {
    "ar": "cash = كاش، card = بطاقة، transfer = تحويل بنكي.",
    "en": "I paid in cash. Can I pay by card? A bank transfer takes one day.",
    "plain": "الكاش والبطاقة والتحويل طرق دفع، وكل واحدة ليها إيصال.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e5"
   },
   {
    "ar": "change = الباقي، balance = الرصيد، deposit = عربون أو إيداع.",
    "en": "Keep the change. Check your balance. We paid a deposit of 100 pounds.",
    "plain": "الباقي هو الفرق اللي بيرجع، والرصيد اللي في الحساب، والعربون دفعة مقدمة.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e5"
   },
   {
    "ar": "expensive = غالي، cheap = رخيص، affordable = في المتناول.",
    "en": "That laptop is expensive. The used one is cheap. We need an affordable option.",
    "plain": "الغالي والرخيص بيتقاسوا بالنسبة، وفي المتناول معناها مناسب للميزانية.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e5"
   },
   {
    "ar": "refund = استرداد الفلوس، warranty = ضمان، installment = قسط.",
    "en": "I asked for a refund. The phone has a one-year warranty. I pay in three installments.",
    "plain": "الاسترداد بيرجع الفلوس، والضمان بيغطي العيب، والقسط دفع على مرات.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e5"
   },
   {
    "ar": "document = مستند، file = ملف، folder = مجلد.",
    "en": "Save the document. Open the file. Put it in the new folder.",
    "plain": "المستند ورقة أو ملف واحد، والملف ممكن يكون فيه كذا مستند، والمجلد بيجمعهم.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e1"
   },
   {
    "ar": "keyboard = كيبورد، mouse = ماوس، screen = شاشة، printer = طابعة.",
    "en": "The keyboard is dirty. Click with the mouse. The screen is off. The printer is out of ink.",
    "plain": "أجزاء الكمبيوتر الأساسية، وكل واحدة ليها فعل خاص بيها.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e1"
   },
   {
    "ar": "save = يحفظ، open = يفتح، close = يقفل، delete = يمسح.",
    "en": "Save the file. Open the folder. Close the window. Delete the old copy.",
    "plain": "أوامر الملفات الأساسية، والفرق بين الحفظ والإغلاق مهم.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e1"
   },
   {
    "ar": "download = ينزّل من النت، upload = يرفع على النت، install = يثبت برنامج.",
    "en": "Download the app. Upload the photo. Install the update.",
    "plain": "التنزيل من النت، والرفع عليه، والتثبيت على الجهاز، وكل واحد اتجاه مختلف.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e1"
   },
   {
    "ar": "password = كلمة السر، username = اسم المستخدم، account = حساب.",
    "en": "Choose a strong password. Your username is your email. Create an account.",
    "plain": "بيانات الدخول بتتكون من اسم مستخدم وكلمة سر، والحساب بيجمعهم.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e1"
   },
   {
    "ar": "click = ضغطة واحدة، double-click = ضغطتين، right-click = ضغطة باليمين.",
    "en": "Click the icon. Double-click to open. Right-click to see the menu.",
    "plain": "الضغطة الواحدة للاختيار، والضغطتين للفتح، واليمين للقايمة.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e1"
   },
   {
    "ar": "type = يكتب على الكيبورد، paste = يلصق، copy = ينسخ، cut = يقص.",
    "en": "Type your name. Copy the text. Paste it here. Cut that line.",
    "plain": "الكتابة والنسخ والقص واللصق أفعال بتتكرر، وترتيبهم بيفرق في الشغل.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e1"
   },
   {
    "ar": "appointment = ميعاد محدد، schedule = الجدول، timetable = جدول المواعيد.",
    "en": "I have an appointment at four. My schedule is full. Check the timetable.",
    "plain": "الميعاد حدث محدد، والجدول خطة، وجدول المواعيد بيجمعهم.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e4"
   },
   {
    "ar": "on time = في الميعاد بالظبط، in time = قبل الميعاد، late = متأخر.",
    "en": "He arrived on time. We finished in time. The bus was late.",
    "plain": "في الميعاد بالظبط، وقبل الميعاد، والمتأخر بعد الميعاد، والتلاتة مش زي بعض.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e4"
   },
   {
    "ar": "early = بدري، delay = تأخير.",
    "en": "Come early. There is a delay of twenty minutes.",
    "plain": "البدري قبل الميعاد، والتأخير بعده، والفرق في الالتزام.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e4"
   },
   {
    "ar": "daily = يومي، weekly = أسبوعي، monthly = شهري، annual = سنوي.",
    "en": "a daily report · a weekly meeting · a monthly payment · an annual review.",
    "plain": "التكرار اليومي والأسبوعي والشهري والسنوي، وكل واحد ليه ظرف.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e4"
   },
   {
    "ar": "hold on = استنى لحظة، call back = يعاود الاتصال، hang up = يقفل.",
    "en": "Hold on a moment, please. I will call you back. Don't hang up.",
    "plain": "في المكالمة: استنى، عاود الاتصال، اقفل، والتلاتة أفعال مختلفة.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e7"
   },
   {
    "ar": "line = الخط، extension = تحويلة، voicemail = رسالة صوتية.",
    "en": "The line is busy. Ask for extension 12. Leave a voicemail.",
    "plain": "الخط والمحولة والرسالة الصوتية مصطلحات تليفونية بتتكرر في الشغل.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e7"
   },
   {
    "ar": "speak up = يتكلم أعلى، break up = الصوت بيقطع، echo = صدى.",
    "en": "Could you speak up? You are breaking up. There is an echo on the line.",
    "plain": "لما الصوت مش واضح، بتطلب من اللي بيكلمك يتكلم أعلى، والقطع مشكلة شبكة.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e7"
   },
   {
    "ar": "take a message = يسجل رسالة، pass on = يبلّغ، get back to = يرد على.",
    "en": "Can I take a message? I will pass it on. I will get back to you today.",
    "plain": "أخذ رسالة وتسليمها والرد بعدين، كلهم خطوات متابعة.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e7"
   },
   {
    "ar": "في التليفون: book, confirm, cancel, reschedule.",
    "en": "I would like to book an appointment. Can we reschedule to Monday?",
    "plain": "الأفعال دي بتتكرر في المكالمات، وبتتحفظ كوحدة مع حرف الجر.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e7"
   },
   {
    "ar": "stationery = أدوات مكتبية، supplies = مستلزمات، stock = مخزون.",
    "en": "Order more stationery. The supplies arrived. Check the stock.",
    "plain": "الأدوات المكتبية والمستلزمات والمخزون مصطلحات مخزن، والفرق في الاستخدام.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e2"
   },
   {
    "ar": "form = استمارة، field = خانة، signature = توقيع.",
    "en": "Fill in the form. Write your name in the first field. Sign here.",
    "plain": "الاستمارة فيها خانات، والخانة مكان الكتابة، والتوقيع في الآخر.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e2"
   },
   {
    "ar": "copy = نسخة، original = الأصل، duplicate = صورة مكررة.",
    "en": "Send two copies. Keep the original. This is a duplicate.",
    "plain": "النسخة والأصل والمكرر مصطلحات ورقية، والفرق بينهم في الاعتماد.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e2"
   },
   {
    "ar": "stamp = ختم، seal = ختم رسمي، reference number = رقم مرجعي.",
    "en": "Put the stamp here. The seal is on the certificate. Write the reference number.",
    "plain": "الختم والتوقيع الرسمي والرقم المرجعي، والتلاتة بيثبتوا الورقة.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e2"
   },
   {
    "ar": "certificate = شهادة، attendance = حضور، grade = درجة.",
    "en": "He got a certificate. Attendance is checked every day. Her grade is excellent.",
    "plain": "الشهادة بتتاخد بعد الحضور والدرجة، والترتيب في الشهادات مهم.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e2"
   },
   {
    "ar": "course = دورة، lesson = درس، unit = وحدة، exam = امتحان.",
    "en": "The course lasts three months. Each unit has four lessons. The exam is on Thursday.",
    "plain": "الدورة بتتكون من وحدات ودروس، والامتحان في الآخر.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e2"
   },
   {
    "ar": "trainer = مدرب، trainee = متدرب، student = طالب.",
    "en": "The trainer explains the lesson. The trainee practises on the computer.",
    "plain": "المدرب والمتدرب والطالب، وكل واحد ليه دور مختلف في القاعة.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "skill = مهارة، tool = أداة، software = برنامج.",
    "en": "Typing is a useful skill. This tool saves time. The software is free.",
    "plain": "المهارة حاجة بتتعلم، والأداة وسيلة، والبرنامج أداة على الكمبيوتر.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "profit = ربح، loss = خسارة، revenue = إيراد.",
    "en": "The shop made a profit. Last year was a loss. Revenue grew in May.",
    "plain": "الربح اللي بيفضل، والخسارة اللي بتطلع، والإيراد قبل المصاريف.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e5"
   },
   {
    "ar": "budget = ميزانية، expense = مصروف، income = دخل.",
    "en": "The budget is limited. Write down every expense. Her income is stable.",
    "plain": "الميزانية الخطة، والمصروف اللي بيتدفع، والدخل اللي بييجي.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e5"
   },
   {
    "ar": "negotiate = يتفاوض، agree = يوافق، refuse = يرفض.",
    "en": "We negotiated the price. They agreed to the terms. He refused the offer.",
    "plain": "التفاوض والموافقة والرفض مراحل في أي اتفاق.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e5"
   },
   {
    "ar": "follow up = يتابع، remind = يذكّر، update = يحدّث.",
    "en": "I will follow up next week. Please remind me on Sunday. Update the file.",
    "plain": "المتابعة والتذكير والتحديث أفعال إدارية، وكل واحد ليه وقته.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "request = طلب، enquiry = استفسار، complaint = شكوى.",
    "en": "We received a request for a quotation. He made an enquiry about the course. The complaint was solved.",
    "plain": "الطلب حاجة عايزها، والاستفسار سؤال، والشكوى مشكلة.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "approve = يوافق على، reject = يرفض، review = يراجع.",
    "en": "The manager approved the leave. The bank rejected the form. Please review the report.",
    "plain": "الموافقة والرفض والمراجعة، والمراجعة قبل القرار.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "start = يبدأ، finish = يخلص، continue = يكمل، stop = يوقف.",
    "en": "We start at nine. We finish at five. Continue from lesson three. Stop the machine.",
    "plain": "البداية والنهاية والاستمرار والتوقف، وأربعتهم بيوصفوا حالة الشغل.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e3"
   },
   {
    "ar": "check = يراجع، fix = يصلح، test = يجرب.",
    "en": "Check the numbers. Fix the error. Test the file before you send it.",
    "plain": "المراجعة والتصليح والتجربة، والترتيب بينهم مهم.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e3"
   },
   {
    "ar": "explain = يشرح، وبنقول explain the rule to me، مش explain me.",
    "en": "Can you explain the rule? He explained the problem to us.",
    "plain": "الفعل ده بياخد to قبل الشخص، فمابنقولش explain me.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e3"
   },
   {
    "ar": "team = فريق، teamwork = العمل الجماعي، leader = قائد.",
    "en": "Our team has five people. Teamwork saves time. The team leader assigns the tasks.",
    "plain": "الفريق مجموعة، والعمل الجماعي طريقة، والقائد مسؤول.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "office hours = ساعات العمل، break = استراحة، lunch break = استراحة الغداء.",
    "en": "Office hours are nine to five. Take a ten-minute break. The lunch break is at one.",
    "plain": "ساعات العمل والاستراحة واستراحة الغدا، والتلاتة مصطلحات يوم شغل.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "مجلد رئيسي وجوّاه مجلد فرعي، والمسار بيوصف مكان الملف.",
    "en": "Create a main folder, a subfolder inside it, and copy the path.",
    "plain": "المسار بيوصف مكان الملف، والمجلد الرئيسي بيحتوي الفرعي.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e1"
   }
  ],
  "vocab_life": [
   {
    "ar": "family = أسرة، relatives = أقارب، neighbour = جار.",
    "en": "My family is small. My relatives live in Fayoum. My neighbour works at the hospital.",
    "plain": "الأسرة والأقارب والجار، وكل واحد ليه كلمة مختلفة.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e1"
   },
   {
    "ar": "parents = الأب والأم، children = أولاد، brother/sister = أخ/أخت.",
    "en": "My parents are teachers. They have three children. My sister is a nurse.",
    "plain": "أفراد الأسرة المباشرين، والفرق بين الأخ والأخت حسب النوع.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e1"
   },
   {
    "ar": "married = متجوز، single = أعزب، engaged = خاطب.",
    "en": "He is married with two children. She is single. They are engaged.",
    "plain": "الحالة الاجتماعية بكلمة واحدة، وكل حالة ليها كلمة مختلفة.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e1"
   },
   {
    "ar": "son = ابن، daughter = بنت، uncle = عم أو خال، aunt = عمة أو خالة.",
    "en": "My son is ten. My daughter studies English. My uncle lives in Cairo.",
    "plain": "الأقارب من الدرجة التانية ليهم كلمات خاصة في الإنجليزي.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e1"
   },
   {
    "ar": "the eldest = الأكبر، the youngest = الأصغر.",
    "en": "I am the eldest of three. She is the youngest in the family.",
    "plain": "الأكبر والأصغر في الأسرة، وبيتستخدموا بصفة التفضيل.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e1"
   },
   {
    "ar": "get up = يقوم من النوم، wake up = يصحى، go to bed = ينام.",
    "en": "I get up at six. I wake up before the alarm. I go to bed at eleven.",
    "plain": "القيام من النوم غير الصحيا، والنوم فعل تالت.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e3"
   },
   {
    "ar": "have breakfast/lunch/dinner = يتفطر/يتغدى/يتعشى.",
    "en": "I have breakfast at seven. We have lunch at two. They have dinner late.",
    "plain": "الوجبات التلاتة بأفعال مختلفة، وكل وجبة ليها وقت.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e3"
   },
   {
    "ar": "take a shower = يستحم، get dressed = يلبس، brush your teeth = يغسل سنانه.",
    "en": "I take a shower, get dressed and brush my teeth.",
    "plain": "أفعال الروتين الصباحي، وكل واحد بيوصف خطوة.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e3"
   },
   {
    "ar": "do the housework = يعمل شغل البيت، tidy up = يرتب، wash the dishes = يغسل المواعين.",
    "en": "I do the housework on Friday. Please tidy up your room. He washes the dishes.",
    "plain": "شغل البيت بأفعال مختلفة، والترتيب بيتحفظ مع الفعل.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e3"
   },
   {
    "ar": "go shopping = ينزل يشتري، run errands = يقضي مشاوير.",
    "en": "We go shopping on Saturday. I have to run some errands this morning.",
    "plain": "التسوق وقضاء المشاوير، والفرق في النية.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e3"
   },
   {
    "ar": "market = سوق، supermarket = سوبر ماركت، shop = محل.",
    "en": "I buy vegetables from the market. The supermarket is open late. The shop closes at nine.",
    "plain": "السوق والسوبر ماركت والمحل، والفرق في الحجم والنوع.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e5"
   },
   {
    "ar": "How much is it? = بكام؟ وHow much for two? = الاتنين بكام؟",
    "en": "How much is this bag? How much for two kilos?",
    "plain": "السؤال عن السعر بصيغة ثابتة، والجمع بيتضاف للكمية.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e5"
   },
   {
    "ar": "kilo = كيلو، litre = لتر، piece = حتة أو واحدة.",
    "en": "a kilo of rice · two litres of milk · three pieces of bread.",
    "plain": "وحدات القياس بتتكتب بعد الرقم، والجمع بيتضاف مع الكمية.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e5"
   },
   {
    "ar": "fresh = طازج، frozen = مجمد، tinned = معلب.",
    "en": "fresh vegetables · frozen chicken · tinned beans.",
    "plain": "حالة الأكل: طازج أو مجمد أو معلب، وكل واحدة ليها كلمة.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e5"
   },
   {
    "ar": "size = المقاس، try on = يقيس، fit = يبقى على المقاس.",
    "en": "What size do you wear? Can I try it on? It doesn't fit me.",
    "plain": "المقاس والقيس والتطابق، والتلاتة بيتلخبطوا في المحلات.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e5"
   },
   {
    "ar": "receipt = إيصال، exchange = يستبدل، return = يرجّع.",
    "en": "Keep the receipt. Can I exchange this? I want to return it.",
    "plain": "الإيصال والاستبدال والإرجاع، وكل واحد خطوة مختلفة بعد الشراء.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e5"
   },
   {
    "ar": "open = يفتح، closed = مقفول، sale = تخفيضات.",
    "en": "The shop is open until ten. It is closed on Friday morning. There is a sale this week.",
    "plain": "حالة المحل والافتتاح والتخفيضات، والكلمات دي بتتكتب على الباب.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e5"
   },
   {
    "ar": "in the morning/afternoon/evening، وat night.",
    "en": "I study in the morning. I work in the afternoon. I read at night.",
    "plain": "أوقات اليوم بتاخد حرف جر مختلف، والليل حالة خاصة.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e4"
   },
   {
    "ar": "today = النهاردة، tomorrow = بكرة، yesterday = إمبارح.",
    "en": "Today is Sunday. Tomorrow is Monday. Yesterday was Saturday.",
    "plain": "اليوم والغد والأمس، والتلاتة ظروف زمن.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e4"
   },
   {
    "ar": "أيام الأسبوع: Sunday, Monday, Tuesday, Wednesday, Thursday, Friday, Saturday.",
    "en": "The week starts on Sunday in Egypt and on Monday in Britain.",
    "plain": "أيام الأسبوع بتبدأ بـ Sunday في التقويم الإنجليزي، وده مختلف عن العربي.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e4"
   },
   {
    "ar": "الشهور: January, February, March, April, May, June, July, August, September, October, November, December.",
    "en": "My birthday is in August. The course ends in December.",
    "plain": "أسماء الشهور بتتكتب بحرف كبير، والاختصار في الكتابة الرسمية مقبول.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e4"
   },
   {
    "ar": "weekend = آخر الأسبوع، weekday = يوم شغل، holiday = أجازة أو عيد.",
    "en": "I rest at the weekend. Weekdays are busy. The holiday starts on Thursday.",
    "plain": "آخر الأسبوع ويوم الشغل والأجازة، والفرق بينهم مهم في المواعيد.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e4"
   },
   {
    "ar": "half = نص، quarter = ربع، double = ضعف.",
    "en": "half an hour · a quarter of the price · double the quantity.",
    "plain": "النص والربع والضعف، والتلاتة بتتستخدم في الأسعار والكميات.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e4"
   },
   {
    "ar": "weather = الطقس، hot = حر، cold = برد، humid = رطب.",
    "en": "The weather is hot in summer. It is cold at night. It is humid today.",
    "plain": "وصف الجو بصفات قصيرة، والحرارة والرطوبة حاجات مختلفة.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e9"
   },
   {
    "ar": "rain = مطر، wind = رياح، cloud = سحابة، sun = شمس.",
    "en": "It rained all night. The wind is strong. There are clouds but no rain.",
    "plain": "عناصر الجو الأساسية، وكل واحدة ليها اسم وفعل.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e9"
   },
   {
    "ar": "degrees = درجات، forecast = توقعات الجو.",
    "en": "It is 35 degrees today. The forecast says rain tomorrow.",
    "plain": "الدرجات وحدة قياس الحرارة، والتوقعات بتتقال قبل اليوم.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e9"
   },
   {
    "ar": "ill = مريض، tired = تعبان، fine = كويس، better = أحسن.",
    "en": "I am ill today. He looks tired. I feel fine. She is better now.",
    "plain": "حالات الصحة بصفات قصيرة، والفرق بين مريض وتعبان مهم.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e6"
   },
   {
    "ar": "headache = صداع، stomach ache = مغص، fever = حرارة، cough = كحة.",
    "en": "I have a headache. She has a fever. He has a bad cough.",
    "plain": "أعراض شائعة، وكل واحدة ليها كلمة ثابتة في الإنجليزي.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e6"
   },
   {
    "ar": "medicine = دوا، pharmacy = صيدلية، prescription = روشتة.",
    "en": "Take the medicine after food. The pharmacy is next door. The doctor wrote a prescription.",
    "plain": "الدوا والصيدلية والروشتة، والترتيب في الرحلة دي مهم.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e6"
   },
   {
    "ar": "appointment with a doctor = ميعاد عند الدكتور، clinic = عيادة، hospital = مستشفى.",
    "en": "I have an appointment at the clinic at five. The hospital is far.",
    "plain": "الميعاد عند الدكتور غير العيادة وغير المستشفى، وكل واحد مكان.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e6"
   },
   {
    "ar": "hurt = بيوجع، pain = وجع، injury = إصابة.",
    "en": "My back hurts. I have a pain in my leg. It is a small injury.",
    "plain": "الوجع والإصابة، والفعل بيوصف الإحساس.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e6"
   },
   {
    "ar": "go straight = على طول، turn right/left = يمين/شمال.",
    "en": "Go straight for two streets, then turn right.",
    "plain": "إرشادات الطريق بجمل قصيرة، والاتجاهات أساس أي وصف.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e7"
   },
   {
    "ar": "traffic lights = إشارة المرور، roundabout = ميدان، crossroads = تقاطع.",
    "en": "Turn left at the traffic lights. Take the second exit at the roundabout.",
    "plain": "علامات الطريق الرئيسية، وكل واحدة ليها اسم في الإنجليزي.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e7"
   },
   {
    "ar": "How do I get to …? = أوصل إزاي لـ …؟",
    "en": "How do I get to the centre from here?",
    "plain": "سؤال الطريق بصيغة ثابتة، وبعده اسم المكان.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e7"
   },
   {
    "ar": "nearby = قريب، far = بعيد، five minutes' walk = خمس دقايق مشي.",
    "en": "There is a bank nearby. The station is far. It is a five minutes' walk.",
    "plain": "القرب والبعد والمسافة بالمشي، والتلاتة بتتستخدم في وصف المكان.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e7"
   },
   {
    "ar": "bus stop = موقف، metro station = محطة مترو، taxi = تاكسي.",
    "en": "The bus stop is opposite the school. The metro station is close. Take a taxi at night.",
    "plain": "المواصلات العامة، وكل واحدة ليها كلمة مختلفة.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e7"
   },
   {
    "ar": "ticket = تذكرة، single = اتجاه واحد، return = رايح جاي.",
    "en": "One ticket, please. A single to Cairo. A return ticket is cheaper.",
    "plain": "التذكرة ونوعها، والفرق بين اتجاه واحد ورايح جاي.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e7"
   },
   {
    "ar": "travel = يسافر (فعل)، trip = رحلة، journey = المشوار نفسه.",
    "en": "I travel to Cairo every week. The trip takes two days. The journey was long.",
    "plain": "السفر فعل، والرحلة اسم، والمشوار حاجة تانية، والخلط بينهم غلط شائع.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e10"
   },
   {
    "ar": "book a room = يحجز أوضة، check in = يسجل دخول، check out = يسجل خروج.",
    "en": "I booked a room for two nights. We checked in at three. Check out is at noon.",
    "plain": "حجز الأوضة وتسجيل الدخول والخروج، والترتيب في الفندق.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e10"
   },
   {
    "ar": "passport = جواز سفر، luggage = شنط، boarding pass = بطاقة صعود.",
    "en": "Show your passport. My luggage is heavy. Print the boarding pass.",
    "plain": "جواز السفر والشنط وبطاقة الصعود، والتلاتة مطلوبين في المطار.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e10"
   },
   {
    "ar": "arrive at the airport = يوصل المطار، depart = يقلع، delay = تأخير.",
    "en": "We arrived at the airport early. The flight departs at six. There is a two-hour delay.",
    "plain": "الوصول والإقلاع والتأخير، والتلاتة مصطلحات مطار.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e10"
   },
   {
    "ar": "clothes: shirt, trousers, jacket, shoes, socks.",
    "en": "a white shirt · black trousers · a light jacket · new shoes.",
    "plain": "ملابس أساسية، والجمع بيتضاف للقطع اللي بتتحسب واحدة واحدة.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e2"
   },
   {
    "ar": "wear = يلبس، put on = يلبس (حركة)، take off = يقلع.",
    "en": "I wear a uniform at work. Put on your jacket. Take off your shoes.",
    "plain": "اللبس المستمر، واللبس كحركة، والقلع، والتلاتة أفعال مختلفة.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e2"
   },
   {
    "ar": "clean = نضيف، dirty = وسخ، broken = مكسور.",
    "en": "The room is clean. My hands are dirty. The chair is broken.",
    "plain": "وصف حالة الحاجة: نضيف أو وسخ أو مكسور.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e2"
   },
   {
    "ar": "kitchen = مطبخ، bathroom = حمام، bedroom = أوضة نوم، living room = صالة.",
    "en": "The kitchen is small. The bathroom is upstairs. We sit in the living room.",
    "plain": "أوض البيت الأساسية، وكل واحدة ليها اسم ثابت.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e2"
   },
   {
    "ar": "furniture = أثاث (لامعدود)، table = ترابيزة، chair = كرسي، cupboard = دولاب.",
    "en": "The furniture is new. Put the books on the table. The plates are in the cupboard.",
    "plain": "الأثاث لامعدود، والقطع بيتجمعوا على حدتهم.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e2"
   },
   {
    "ar": "electricity = كهربا، water = مية، gas = غاز، bill = فاتورة.",
    "en": "The electricity was cut. We need water. The gas bill is high.",
    "plain": "المرافق الأساسية في البيت وفاتورتها، والتلاتة بيتدفعوا شهري.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e2"
   },
   {
    "ar": "happy = مبسوط، sad = زعلان، angry = متعصب، worried = قلقان.",
    "en": "I am happy with the result. He was sad about the news. Don't be angry. She is worried about the exam.",
    "plain": "وصف المشاعر بصفات، وكل واحدة ليها درجة مختلفة.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e9"
   },
   {
    "ar": "busy = مشغول، free = فاضي، available = متاح.",
    "en": "I am busy this morning. I am free after five. Is the room available?",
    "plain": "مشغول وفاضي ومتاح، والتلاتة بيتستخدموا في المواعيد.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e9"
   },
   {
    "ar": "borrow = يستلف، lend = يسلّف، owe = عليه فلوس.",
    "en": "Can I borrow your pen? He lent me his car. I owe you ten pounds.",
    "plain": "الاستلاف والإقراض والمديونية، والفرق في اتجاه الفلوس.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e9"
   },
   {
    "ar": "lose = يضيع أو يخسر، find = يلاقي، look for = يدور على.",
    "en": "I lost my keys. I found them in the car. I am looking for my phone.",
    "plain": "الضياع واللقاء والبحث، والترتيب بينهم بيوصف الحكاية.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e9"
   },
   {
    "ar": "remember = يفتكر، forget = ينسى، remind = يذكّر حد.",
    "en": "I remember your name. Don't forget the file. Remind me at five.",
    "plain": "الافتكار والنسيان والتذكير، والتلاتة بيتلخبطوا في الاستخدام.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e9"
   },
   {
    "ar": "cook = يطبخ، eat out = ياكل بره، order = يطلب.",
    "en": "I cook at home. We eat out on Friday. Let's order pizza.",
    "plain": "الطبخ والأكل بره والطلب، والتلاتة أفعال مختلفة.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e3"
   },
   {
    "ar": "breakfast = فطار، lunch = غدا، dinner = عشا، snack = سناك.",
    "en": "Breakfast is at seven. Lunch is at two. Dinner is light.",
    "plain": "وجبات اليوم، وكل واحدة ليها اسم ووقت.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e3"
   },
   {
    "ar": "tea = شاي، coffee = قهوة، juice = عصير، water = مية.",
    "en": "Two teas and one coffee, please. A glass of juice. Bottled water.",
    "plain": "المشروبات الأساسية، والفرق بين الشاي والقهوة في النبرة مش في المعنى.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e3"
   },
   {
    "ar": "sweet = حلو، salty = مالح، spicy = حار، sour = حامض.",
    "en": "The cake is too sweet. The soup is salty. This food is spicy.",
    "plain": "وصف الطعم بأربع صفات، وكل واحدة بتستخدم في سياق.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e3"
   },
   {
    "ar": "phone = تليفون، call = مكالمة، message = رسالة، contact = جهة اتصال.",
    "en": "My phone is charging. I missed a call. Send me a message. Save my contact.",
    "plain": "التليفون والمكالمة والرسالة وجهة الاتصال، وكل واحدة كلمة مختلفة.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e8"
   },
   {
    "ar": "charge = يشحن، battery = بطارية، signal = شبكة، data = إنترنت.",
    "en": "I need to charge my phone. The battery is low. There is no signal. I ran out of data.",
    "plain": "الشحن والبطارية والشبكة والإنترنت، والتلاتة بيتكلموا عن نفس الجهاز.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e8"
   },
   {
    "ar": "photo = صورة، video = فيديو، voice note = رسالة صوتية.",
    "en": "Take a photo of the form. Send a short video. I sent a voice note.",
    "plain": "الصورة والفيديو والرسالة الصوتية، والجمع بيتضاف لكل واحدة.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e8"
   },
   {
    "ar": "social media = سوشيال ميديا، post = بوست، share = يشارك.",
    "en": "He posted the news. Share the link with the group.",
    "plain": "السوشيال ميديا والبوست والمشاركة، والتلاتة أفعال وأسماء متداولة.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e8"
   },
   {
    "ar": "weekend plans: visit, meet, rest, travel.",
    "en": "This weekend I will visit my family and rest.",
    "plain": "خطط آخر الأسبوع بأفعال قصيرة، وكل فعل بيوصف نشاط.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e10"
   }
  ],
  "errors": [
   {
    "ar": "الخطأ: I am agree with you. الصح: I agree with you. agree فعل، مش صفة.",
    "en": "Wrong: I am agree. / Right: I agree.",
    "plain": "الفعل agree مابياخدش am، لأن الصفة هي اللي بتاخد فعل be.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "شيل am: agree فعل زي work، بياخد فاعل مباشرة."
   },
   {
    "ar": "الخطأ: I have 18 years. الصح: I am 18 years old. السن بيتقال بـ be مش have.",
    "en": "Wrong: I have 18 years. / Right: I am 18 years old.",
    "plain": "السن بيتقال بفعل be، وhave بمعنى عندي ملكية مش سن.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "السن بـ be + عدد + years old، أو I am 18."
   },
   {
    "ar": "الخطأ: informations وadvices وfurnitures. الصح: information, advice, furniture من غير s.",
    "en": "Wrong: informations, advices. / Right: information, advice.",
    "plain": "الأسماء اللامعدودة مابتاخدش s، والغلط فيها بيبان في الكتابة.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "دي أسماء لامعدودة، مفيهاش جمع، والكمية بـ much / a lot of / a piece of."
   },
   {
    "ar": "الخطأ: peoples. الصح: people لما نتكلم عن ناس بشكل عام.",
    "en": "Wrong: peoples. / Right: people.",
    "plain": "people جمع في المعنى، ومابيتجمعش تاني بـ s.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "people جمع أصلاً. peoples بس لو بتتكلم عن شعوب مختلفة، وده نادر."
   },
   {
    "ar": "الخطأ: he/she بيتبدلوا، والنص يبقى ملخبط. الصح: he للولد وshe للبنت في كل مرة.",
    "en": "Wrong: My sister, he is a nurse. / Right: My sister, she is a nurse.",
    "plain": "الضمير لازم يطابق الشخص، والتبديل بيلخبط القارئ.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "راجع الضمير في الجملة كلها، مش أول كلمة بس، لأن العربي مش بيفرق في النطق."
   },
   {
    "ar": "الخطأ: I don't know nothing. الصح: I don't know anything. مفيش نفي مزدوج.",
    "en": "Wrong: I don't know nothing. / Right: I don't know anything.",
    "plain": "الإنجليزي مابيقبلش نفيين في جملة واحدة، وواحد كفاية.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "لو الفعل منفي، الضمير يبقى anything / anybody / anywhere."
   },
   {
    "ar": "الخطأ: He don't work. الصح: He doesn't work.",
    "en": "Wrong: He don't work. / Right: He doesn't work.",
    "plain": "الفعل المساعد بيتصرف مع الضمير، وdoesn't مع he/she/it.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "he/she/it بياخدوا doesn't، وباقي الضمائر don't."
   },
   {
    "ar": "الخطأ: She have a car. الصح: She has a car.",
    "en": "Wrong: She have a car. / Right: She has a car.",
    "plain": "have بتتحول has مع المفرد الغايب، وده تصريف مش اختيار.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "has مع he/she/it، وhave مع I/you/we/they."
   },
   {
    "ar": "الخطأ: Does he can drive? الصح: Can he drive?",
    "en": "Wrong: Does he can drive? / Right: Can he drive?",
    "plain": "بعد الفعل المساعد مابنحطش مساعد تاني، والفعل بيرجع للمصدر.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "فعل واحد مساعد في السؤال. can مساعد، فمش محتاج does."
   },
   {
    "ar": "الخطأ: I didn't went. الصح: I didn't go.",
    "en": "Wrong: I didn't went. / Right: I didn't go.",
    "plain": "بعد didn't الفعل مصدر، لأن الزمن اتحمل بالفعل المساعد.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "بعد didn't الفعل بيرجع للمصدر."
   },
   {
    "ar": "الخطأ: I have went. الصح: I have gone.",
    "en": "Wrong: I have went. / Right: I have gone.",
    "plain": "التام بياخد التصريف التالت، والتصريف التاني للماضي البسيط.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "المضارع التام بياخد التصريف التالت: go → went (ماضي) → gone (تالت)."
   },
   {
    "ar": "الخطأ: He is agree. الصح: He agrees. والصفة بتبقى agreed لو بتوصف حد موافق.",
    "en": "Wrong: He is agree. / Right: He agrees.",
    "plain": "agree فعل، فبياخد تصريفه العادي، وagreed صفة بتوصف حد.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "agree فعل، والصفة المشتقة منه agreed مش agree."
   },
   {
    "ar": "الخطأ: I am understand. الصح: I understand.",
    "en": "Wrong: I am understand. / Right: I understand.",
    "plain": "understand فعل، فمابياخدش am، والجملة بتبدأ بالفاعل والفعل.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "مفيش be مع الأفعال العادية في المضارع البسيط."
   },
   {
    "ar": "الخطأ: I am living here since 2019. الصح: I have lived here since 2019.",
    "en": "Wrong: I am living here since 2019. / Right: I have lived here since 2019.",
    "plain": "since بتحتاج مضارع تام، لأن الحاجة بدأت في الماضي ولسه مستمرة.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "since وfor مع المضارع التام، مش المضارع المستمر."
   },
   {
    "ar": "الخطأ: since three years. الصح: for three years.",
    "en": "Wrong: since three years. / Right: for three years.",
    "plain": "for بتعد المدة، وsince بتقول نقطة البداية، والخلط بينهم غلط شائع.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "for + مدة (three years)، since + نقطة بداية (2019 / Monday)."
   },
   {
    "ar": "الخطأ: for two hours ago. الصح: two hours ago، من غير for.",
    "en": "Wrong: for two hours ago. / Right: two hours ago.",
    "plain": "ago معناها خلاص عدّى، فمابنحتاجش for معاها، لأن for بتعد مدة مستمرة.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "ago مابتيجيش مع for."
   },
   {
    "ar": "الخطأ: I will do it after two hours. الصح: in two hours.",
    "en": "Wrong: after two hours (معناها بعد مرور ساعتين في سياق تاني). / Right: in two hours.",
    "plain": "in + فترة معناها بعد كده، وafter بتستخدم مع حدث مش مع مدة.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "للمستقبل البعيد عن الآن بـ in + مدة: in two hours, in a week."
   },
   {
    "ar": "الخطأ: in Monday / at Monday. الصح: on Monday.",
    "en": "Wrong: in Monday. / Right: on Monday.",
    "plain": "الأيام بتاخد on، والقاعدة دي ثابتة مابتتغيرش.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e4",
    "fix": "on لليوم والتاريخ، at للساعة، in للشهر والسنة."
   },
   {
    "ar": "الخطأ: on the morning. الصح: in the morning.",
    "en": "Wrong: on the morning. / Right: in the morning.",
    "plain": "أوقات اليوم بتاخد in، والاستثناء الوحيد at night.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e4",
    "fix": "in the morning / in the afternoon / in the evening، لكن at night."
   },
   {
    "ar": "الخطأ: at 2026 / at May. الصح: in 2026 / in May.",
    "en": "Wrong: at May. / Right: in May.",
    "plain": "الشهر والسنة بيتاخدوا in، وat للساعة بس.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e4",
    "fix": "in للشهر والسنة والفصل."
   },
   {
    "ar": "الخطأ: in the same time. الصح: at the same time.",
    "en": "Wrong: in the same time. / Right: at the same time.",
    "plain": "العبارة الثابتة at the same time، لأن at بتحط النقطة الزمنية.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e4",
    "fix": "تعبير ثابت بـ at."
   },
   {
    "ar": "الخطأ: in this moment. الصح: at the moment.",
    "en": "Wrong: in this moment. / Right: at the moment.",
    "plain": "at the moment معناها دلوقتي، وهي عبارة ثابتة.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e4",
    "fix": "at the moment معناها دلوقتي، وin a moment معناها بعد لحظة."
   },
   {
    "ar": "الخطأ: in the last week. الصح: last week.",
    "en": "Wrong: in the last week. / Right: last week.",
    "plain": "last week من غير حرف جر، لأنها بتقول الأسبوع اللي فات بالظبط.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e4",
    "fix": "last وnext وthis مابياخدوش حرف جر قبلهم."
   },
   {
    "ar": "الخطأ: next Friday في معنى \"يوم الجمعة الجاي\" و\"الجمعة اللي فاتت\"؟ لازم توضح. الصح: this Friday / Friday next week.",
    "en": "Use this Friday for the coming one, next week for clarity.",
    "plain": "next Friday غامضة، فالأوضح تحدد إذا الجمعة الجاية ولا اللي فاتت.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e4",
    "fix": "next Friday ممكن تتفهم غلط؛ الأوضح this Friday أو Friday next week."
   },
   {
    "ar": "الخطأ: I am student. الصح: I am a student.",
    "en": "Wrong: I am student. / Right: I am a student.",
    "plain": "الوظيفة اسم معدود، فلازم a أو an قبلها.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "الوظيفة المفردة بتاخد a/an قبلها."
   },
   {
    "ar": "الخطأ: the Egypt, the Cairo. الصح: Egypt, Cairo من غير the.",
    "en": "Wrong: the Egypt. / Right: Egypt.",
    "plain": "أسماء البلاد والمدن مابتاخدش the، إلا لو الاسم نفسه جمع أو نهر.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "أسماء البلدان والمدن مابياخدوش the (ما عدا the USA, the UK, the Netherlands)."
   },
   {
    "ar": "الخطأ: I am engineer. الصح: I am an engineer.",
    "en": "Wrong: I am engineer. / Right: I am an engineer.",
    "plain": "الوظيفة اللي بتبدأ بحرف متحرك بتاخد an، والقاعدة دي نطق مش كتابة.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "an قبل الصوت المتحرك: an engineer, an accountant."
   },
   {
    "ar": "الخطأ: The life is hard. الصح: Life is hard.",
    "en": "Wrong: The life is hard. / Right: Life is hard.",
    "plain": "الحياة بمعنى عام من غير the، لأنها مش حاجة محددة.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "الكلام العام عن الحياة أو الشغل من غير the."
   },
   {
    "ar": "الخطأ: I like the music. الصح: I like music.",
    "en": "Wrong: I like the music. / Right: I like music.",
    "plain": "الموسيقى بشكل عام من غير the، وthe بتستخدم لو بتتكلم عن حاجة معينة.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "الحاجة العامة من غير the، والمحددة بـ the: the music in that film."
   },
   {
    "ar": "الخطأ: a news / a bread. الصح: some news، a loaf of bread.",
    "en": "Wrong: a news. / Right: some news.",
    "plain": "news وbread أسماء لامعدودة، فمابياخدوش a، وبنستخدم some أو وحدة قياس.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "news وbread لامعدودين؛ العدد بـ a piece of news، a loaf of bread."
   },
   {
    "ar": "الخطأ: two breads. الصح: two loaves of bread.",
    "en": "Wrong: two breads. / Right: two loaves of bread.",
    "plain": "الأكل اللامعدود بيتقاس بوحدة، فبنقول loaves بدل ما نعدّه.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "اللامعدود بيتعد بـ وحدة قياس: a cup of tea، two bottles of water."
   },
   {
    "ar": "الخطأ: every students. الصح: every student.",
    "en": "Wrong: every students. / Right: every student.",
    "plain": "every بياخد اسم مفرد، فمابنحطش s على الاسم.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "every وeach بياخدوا اسم مفرد."
   },
   {
    "ar": "الخطأ: one of my friend. الصح: one of my friends.",
    "en": "Wrong: one of my friend. / Right: one of my friends.",
    "plain": "one of معناها واحد من مجموعة، فالاسم بعدها لازم جمع.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "one of + جمع."
   },
   {
    "ar": "الخطأ: my all friends. الصح: all my friends.",
    "en": "Wrong: my all friends. / Right: all my friends.",
    "plain": "all بتيجي قبل my مش بعدها، والترتيب ده ثابت.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "all بتيجي قبل صفة الملكية."
   },
   {
    "ar": "الخطأ: I and my brother went. الصح: My brother and I went.",
    "en": "Wrong: I and my brother. / Right: My brother and I.",
    "plain": "المتكلم بييجي في الآخر مع غيره، وده أدب في الإنجليزي.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "الترتيب المؤدب: الشخص التاني الأول، وبعدها I."
   },
   {
    "ar": "الخطأ: me and him went out. الصح: He and I went out.",
    "en": "Wrong: Me and him went. / Right: He and I went.",
    "plain": "ضمير الفاعل هو اللي بيبدأ الجملة، مش ضمير المفعول.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "في الفاعل بنستخدم ضمائر الفاعل I/he/she/we/they."
   },
   {
    "ar": "الخطأ: between you and I. الصح: between you and me.",
    "en": "Wrong: between you and I. / Right: between you and me.",
    "plain": "بعد between بنستخدم ضمير المفعول، لأنها حرف جر.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "بعد حرف الجر بنستخدم ضمير المفعول."
   },
   {
    "ar": "الخطأ: the people is happy. الصح: the people are happy.",
    "en": "Wrong: The people is happy. / Right: The people are happy.",
    "plain": "people جمع في المعنى، فبياخد فعل جمع.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "people جمع، فالفعل جمع."
   },
   {
    "ar": "الخطأ: the news are bad. الصح: the news is bad.",
    "en": "Wrong: The news are bad. / Right: The news is bad.",
    "plain": "news شكلها جمع لكنها مفردة في المعنى، ففعلها مفرد.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "news شكلها جمع لكنها مفرد."
   },
   {
    "ar": "الخطأ: my hair are long. الصح: my hair is long.",
    "en": "Wrong: My hair are long. / Right: My hair is long.",
    "plain": "hair لما نتكلم عن شعر الرأس كله بتتعامل مفرد.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "hair ككتلة واحدة مفرد؛ hairs بس لو بتعد الشعرة."
   },
   {
    "ar": "الخطأ: the money are here. الصح: the money is here.",
    "en": "Wrong: The money are here. / Right: The money is here.",
    "plain": "money لامعدودة، فبتاخد فعل مفرد.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "money لامعدودة ومفرد."
   },
   {
    "ar": "الخطأ: I have much friends. الصح: I have many friends.",
    "en": "Wrong: I have much friends. / Right: I have many friends.",
    "plain": "friends اسم معدود، فبياخد many مش much.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e5",
    "fix": "many للمعدود، much للامعدود."
   },
   {
    "ar": "الخطأ: too much people. الصح: too many people.",
    "en": "Wrong: too much people. / Right: too many people.",
    "plain": "people معدود في المعنى، فبنستخدم many.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e5",
    "fix": "people معدود جمع، فبتاخد many."
   },
   {
    "ar": "الخطأ: less students. الصح: fewer students.",
    "en": "Wrong: less students. / Right: fewer students.",
    "plain": "الأسماء المعدودة بتاخد fewer، واللامعدودة less.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e5",
    "fix": "fewer للمعدود، less للامعدود."
   },
   {
    "ar": "الخطأ: the amount of people. الصح: the number of people.",
    "en": "Wrong: the amount of people. / Right: the number of people.",
    "plain": "people بتتحسب بالعدد، فبنستخدم number مش amount.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e5",
    "fix": "number للمعدود، amount للامعدود."
   },
   {
    "ar": "الخطأ: I am very much tired. الصح: I am very tired.",
    "en": "Wrong: I am very much tired. / Right: I am very tired.",
    "plain": "very بتقوي الصفة على طول، ومحتاجش much.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e5",
    "fix": "very مع الصفة، very much مع الفعل: I like it very much."
   },
   {
    "ar": "الخطأ: It is so much good. الصح: It is very good / so good.",
    "en": "Wrong: so much good. / Right: so good.",
    "plain": "so أو very مع الصفة، وso much بتيجي مع الأسماء.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e5",
    "fix": "so وvery قبل الصفة، من غير much."
   },
   {
    "ar": "الخطأ: He is more tall than me. الصح: He is taller than me.",
    "en": "Wrong: more tall. / Right: taller.",
    "plain": "الصفة القصيرة بتاخد er، ومابنحطهاش مع more.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e6",
    "fix": "الصفة القصيرة بتاخد er، مش more."
   },
   {
    "ar": "الخطأ: more better / more easier. الصح: better / easier.",
    "en": "Wrong: more better. / Right: better.",
    "plain": "الصيغة الغلط بتجمع بين more وer، والصح واحدة بس.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e6",
    "fix": "better أصلاً مقارنة، فمش محتاجة more."
   },
   {
    "ar": "الخطأ: the most cheapest. الصح: the cheapest.",
    "en": "Wrong: the most cheapest. / Right: the cheapest.",
    "plain": "cheapest أصلاً تفضيل، فمابنحطش most معاها.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e6",
    "fix": "cheapest أصلاً تفضيل، مابياخدش the most."
   },
   {
    "ar": "الخطأ: different than. الصح: different from.",
    "en": "Wrong: different than (أمريكي شائع لكن مش قياسي في الامتحان). / Right: different from.",
    "plain": "different بتاخد from، وهي عبارة ثابتة في الإنجليزي.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e6",
    "fix": "في الكتابة والامتحان استخدم different from."
   },
   {
    "ar": "الخطأ: the same like. الصح: the same as.",
    "en": "Wrong: the same like. / Right: the same as.",
    "plain": "the same بتاخد as، والقاعدة دي بتتحفظ.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e6",
    "fix": "the same as تعبير ثابت."
   },
   {
    "ar": "الخطأ: good in English. الصح: good at English.",
    "en": "Wrong: good in English. / Right: good at English.",
    "plain": "good at معناها شاطر في حاجة، وin مش بتنفع هنا.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e6",
    "fix": "good at + مهارة: good at maths, good at typing."
   },
   {
    "ar": "الخطأ: afraid from dogs. الصح: afraid of dogs.",
    "en": "Wrong: afraid from. / Right: afraid of.",
    "plain": "afraid of هي التركيبة الثابتة، ومبتاخدش from.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e6",
    "fix": "afraid of، interested in، responsible for، proud of."
   },
   {
    "ar": "الخطأ: interested about computers. الصح: interested in computers.",
    "en": "Wrong: interested about. / Right: interested in.",
    "plain": "interested in هي الصح، وabout غلط مع الكلمة دي.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e6",
    "fix": "interested in + اسم أو ing."
   },
   {
    "ar": "الخطأ: explain me the rule. الصح: explain the rule to me.",
    "en": "Wrong: explain me. / Right: explain it to me.",
    "plain": "explain مابتاخدش مفعولين بالشكل ده، فبنقول to me.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "explain وdescribe مابياخدوش مفعولين بالترتيب ده؛ بنستخدم to me."
   },
   {
    "ar": "الخطأ: discuss about the problem. الصح: discuss the problem.",
    "en": "Wrong: discuss about. / Right: discuss.",
    "plain": "discuss مابتاخدش about، لأنها شايلة معنى الكلام في المشكلة.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "discuss فعل متعدي، مابياخدش about."
   },
   {
    "ar": "الخطأ: depend of the price. الصح: depend on the price.",
    "en": "Wrong: depend of. / Right: depend on.",
    "plain": "depend on هي التركيبة الثابتة، ومبتاخدش of.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "depend on تعبير ثابت."
   },
   {
    "ar": "الخطأ: listen music. الصح: listen to music.",
    "en": "Wrong: listen music. / Right: listen to music.",
    "plain": "listen بتاخد to قبل الحاجة اللي بتسمعها.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "listen to دايماً."
   },
   {
    "ar": "الخطأ: reply me soon. الصح: reply to me soon.",
    "en": "Wrong: reply me. / Right: reply to me.",
    "plain": "reply بتاخد to قبل الشخص، لأنها بترد على حد.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "reply to، وanswer من غير to."
   },
   {
    "ar": "الخطأ: call to me. الصح: call me.",
    "en": "Wrong: call to me. / Right: call me.",
    "plain": "call مابتاخدش to، لأنها فعل متعدي بياخد المفعول على طول.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "call وphone مابياخدوش to."
   },
   {
    "ar": "الخطأ: married with a doctor. الصح: married to a doctor.",
    "en": "Wrong: married with. / Right: married to.",
    "plain": "married to هي الصح، لأنها حالة مش مشاركة.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "married to + الشخص."
   },
   {
    "ar": "الخطأ: arrive to Cairo. الصح: arrive in Cairo، وarrive at the station.",
    "en": "Wrong: arrive to. / Right: arrive in / arrive at.",
    "plain": "arrive in للمدينة والبلد، وarrive at للمكان المحدد.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "arrive in للمدينة والبلد، arrive at للمكان المحدد."
   },
   {
    "ar": "الخطأ: go to home. الصح: go home.",
    "en": "Wrong: go to home. / Right: go home.",
    "plain": "home من غير to، لأنها ظرف مكان مش اسم.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "home من غير to، لكن go to my friend's home."
   },
   {
    "ar": "الخطأ: in the TV / in the internet. الصح: on TV، on the internet.",
    "en": "Wrong: in the TV. / Right: on TV.",
    "plain": "on TV وon the internet عبارات ثابتة، لأنها سطح أو وسيلة.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "on TV، on the internet، on the phone."
   },
   {
    "ar": "الخطأ: I play in the team. الصح: I play on the team.",
    "en": "Wrong: play in the team. / Right: play on the team.",
    "plain": "on the team هي الصح، لأنك عضو في فريق.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "في الفرق الرياضية بـ on: on the team."
   },
   {
    "ar": "الخطأ: I look forward to meet you. الصح: I look forward to meeting you.",
    "en": "Wrong: look forward to meet. / Right: look forward to meeting.",
    "plain": "look forward to بتاخد ing، لأن to هنا حرف جر مش علامة مصدر.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "to هنا حرف جر، فبياخد ing."
   },
   {
    "ar": "الخطأ: I am boring in the class. الصح: I am bored in the class.",
    "en": "Wrong: I am boring. / Right: I am bored.",
    "plain": "bored بمعنى زهقان، وboring بمعنى ممل، والفرق في مين بيحس.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "bored = أنا زهقان، boring = الحاجة زهقانة. نفس الفرق مع interested/interesting."
   },
   {
    "ar": "الخطأ: I am interesting in this job. الصح: I am interested in this job.",
    "en": "Wrong: I am interesting in. / Right: I am interested in.",
    "plain": "interested بمعنى مهتم، وinteresting بمعنى مثير للاهتمام.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "interested للناس، interesting للحاجات."
   },
   {
    "ar": "الخطأ: I need that you help me. الصح: I need you to help me.",
    "en": "Wrong: I need that you help me. / Right: I need you to help me.",
    "plain": "need بتاخد المفعول وبعده to + مصدر، مش جملة بـ that.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "need + مفعول + to + مصدر."
   },
   {
    "ar": "الخطأ: I suggest you to go. الصح: I suggest that you go / I suggest going.",
    "en": "Wrong: I suggest you to go. / Right: I suggest that you go.",
    "plain": "suggest مابتاخدش to + مفعول، والصيغة الصح that + جملة أو ing.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "suggest مابياخدش to + مصدر."
   },
   {
    "ar": "الخطأ: advice me. الصح: advise me (فعل)، والاسم advice.",
    "en": "Wrong: advice me. / Right: advise me.",
    "plain": "advise فعل، وadvice اسم، والفرق حرف واحد بس في المعنى كله.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "advice اسم، advise فعل."
   },
   {
    "ar": "الخطأ: I have a doubt. الصح: I have a question.",
    "en": "Wrong: I have a doubt. / Right: I have a question.",
    "plain": "a doubt معناها شك، والسؤال اللي بتسأله هو question.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "doubt معناها شك، والسؤال question."
   },
   {
    "ar": "الخطأ: Can you repeat again? الصح: Can you repeat that?",
    "en": "Wrong: Can you repeat again? / Right: Can you repeat that?",
    "plain": "repeat كفاية لوحدها، لأن again تكرار للمعنى.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "repeat أصلاً فيها معنى التكرار، فagain زيادة."
   },
   {
    "ar": "الخطأ: according to me. الصح: in my opinion.",
    "en": "Wrong: according to me. / Right: in my opinion.",
    "plain": "according to بتستخدم لمصدر مش لرأيك، ورأيك in my opinion.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "according to لحد تاني، وin my opinion لرأيك."
   },
   {
    "ar": "الخطأ: in my opinion I think. الصح: In my opinion, … أو I think …",
    "en": "Wrong: In my opinion I think. / Right: In my opinion, this is better.",
    "plain": "التعبيرين بيعملوا نفس الشغل، فاستخدم واحد بس.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "واحدة تكفي؛ الاتنين مع بعض تكرار."
   },
   {
    "ar": "الخطأ: I will send you the file tomorrow، وتكتبها I will sent. الصح: will + مصدر.",
    "en": "Wrong: I will sent. / Right: I will send.",
    "plain": "بعد will الفعل مصدر، لأن will هي اللي شايلة المستقبل.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "بعد will الفعل مصدر دايماً."
   },
   {
    "ar": "الخطأ: thank you God. الصح: thank God.",
    "en": "Wrong: thank you God. / Right: thank God.",
    "plain": "التعبير الإنجليزي thank God، ومابيتقالش thank you God.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "تعبير ثابت، من غير you."
   },
   {
    "ar": "الخطأ: thanks you. الصح: thank you.",
    "en": "Wrong: thanks you. / Right: thank you.",
    "plain": "thank you هي الصح، والجمع thanks بيتقال لوحده.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "thank you أو thanks، مش الاتنين مع بعض."
   },
   {
    "ar": "الخطأ: i am ahmed. الصح: I am Ahmed.",
    "en": "Wrong: i am ahmed. / Right: I am Ahmed.",
    "plain": "الضمير I بيتكتب بحرف كبير في أي مكان في الجملة.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "I دايماً capital، وأسماء الناس والأيام والشهور capital."
   },
   {
    "ar": "الخطأ: I'm living in cairo. الصح: I live in Cairo.",
    "en": "Wrong: cairo. / Right: Cairo.",
    "plain": "الحالة المستمرة بتتقال بالمضارع البسيط، والاسم بيتكتب بحرف كبير.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "أسماء المدن والبلاد بتبدأ بحرف كبير."
   },
   {
    "ar": "الخطأ: im fine. الصح: I'm fine.",
    "en": "Wrong: im. / Right: I'm.",
    "plain": "الاختصار محتاج فاصلة عليا، والضمير بحرف كبير.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "الاختصار محتاج apostrophe."
   },
   {
    "ar": "الخطأ: alot. الصح: a lot.",
    "en": "Wrong: alot. / Right: a lot.",
    "plain": "a lot بتتكتب كلمتين، لأنها أداة كمية مش كلمة واحدة.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "كلمتين منفصلتين."
   },
   {
    "ar": "الخطأ: becouse. الصح: because.",
    "en": "Wrong: becouse. / Right: because.",
    "plain": "الترتيب الصح للحروف هو because، والغلط شائع في الكتابة السريعة.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "because = be + cause."
   },
   {
    "ar": "الخطأ: recieve. الصح: receive.",
    "en": "Wrong: recieve. / Right: receive.",
    "plain": "قاعدة i قبل e إلا بعد c، والكلمة دي بتتحفظ.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "قاعدة: i قبل e إلا بعد c."
   },
   {
    "ar": "الخطأ: writting. الصح: writing.",
    "en": "Wrong: writting. / Right: writing.",
    "plain": "write بتنتهي بـ e، فبتتشال قبل ing، والحرف الساكن بيتضاعف في حالة تانية.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "write بتشيل الـ e قبل ing، فمفيش تكرار حرف."
   },
   {
    "ar": "الخطأ: definately. الصح: definitely.",
    "en": "Wrong: definately. / Right: definitely.",
    "plain": "الكلمة بتتكتب definitely، والغلط بيجي من النطق السريع.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "من definite + ly."
   },
   {
    "ar": "الخطأ: tommorow. الصح: tomorrow.",
    "en": "Wrong: tommorow. / Right: tomorrow.",
    "plain": "tomorrow بحرف m واحد وr واحد، والغلط شائع في الكتابة.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "tomorrow: حرف m واحد وr واحد في النص."
   },
   {
    "ar": "الخطأ: beutiful. الصح: beautiful.",
    "en": "Wrong: beutiful. / Right: beautiful.",
    "plain": "beautiful بحرف u بعد ea، والقاعدة بتتحفظ بالممارسة.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "beau + ti + ful."
   },
   {
    "ar": "الخطأ: buisness. الصح: business.",
    "en": "Wrong: buisness. / Right: business.",
    "plain": "business بتبدأ بbusi، والغلط بيجي من نطقها.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "bus + i + ness."
   },
   {
    "ar": "الخطأ: goverment. الصح: government.",
    "en": "Wrong: goverment. / Right: government.",
    "plain": "government فيها n بعد r، والغلط شائع في الكتابة السريعة.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "govern + ment، الـ n موجودة."
   },
   {
    "ar": "الخطأ: i have 3 brother. الصح: I have three brothers.",
    "en": "Wrong: 3 brother. / Right: three brothers.",
    "plain": "الرقم بيتكتب كلمة في الكتابة الرسمية، والاسم بعد أكتر من واحد بياخد جمع.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "العدد لغاية عشرة بيتكتب بالحروف، والاسم بعده جمع."
   },
   {
    "ar": "الخطأ: I am used to work here. الصح: I used to work here (كنت بشتغل)، وI am used to working here (متعود).",
    "en": "used to work = past habit · be used to working = accustomed.",
    "plain": "الصيغتين معناهم مختلف: used to للماضي، وbe used to للتعود.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e9",
    "fix": "فرق مهم: used to + مصدر للماضي، be used to + ing للتعود."
   },
   {
    "ar": "الخطأ: I didn't found the file. الصح: I didn't find the file.",
    "en": "Wrong: didn't found. / Right: didn't find.",
    "plain": "بعد didn't الفعل مصدر، والزمن اتحمل بالفعل المساعد.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e9",
    "fix": "didn't + مصدر دايماً."
   },
   {
    "ar": "الخطأ: Yesterday I go to the centre. الصح: Yesterday I went to the centre.",
    "en": "Wrong: Yesterday I go. / Right: Yesterday I went.",
    "plain": "الحدث اللي خلص في الماضي بيتقال بالماضي البسيط، حتى لو الكلمة بتقول امتى.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e9",
    "fix": "كلمة زمن ماضي معناها الفعل ماضي."
   },
   {
    "ar": "الخطأ: I have seen him yesterday. الصح: I saw him yesterday.",
    "en": "Wrong: I have seen him yesterday. / Right: I saw him yesterday.",
    "plain": "yesterday وقت ماضي محدد، فالماضي البسيط هو الصح مش التام.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e9",
    "fix": "مع وقت ماضي محدد بنستخدم الماضي البسيط."
   },
   {
    "ar": "الخطأ: When I was a child, I have played football. الصح: I played football.",
    "en": "Wrong: I have played. / Right: I played.",
    "plain": "الحكاية في الماضي بتفضل ماضي، والزمن مابيتغيرش في نصها.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e9",
    "fix": "الماضي المنتهي ماضي بسيط، مش مضارع تام."
   },
   {
    "ar": "الخطأ: I will going to Cairo. الصح: I will go to Cairo / I am going to Cairo.",
    "en": "Wrong: I will going. / Right: I will go.",
    "plain": "الصيغة الغلط بتجمع will وgoing to، وواحدة كفاية.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e10",
    "fix": "اختار مساعد واحد: will + مصدر أو be going to + مصدر."
   },
   {
    "ar": "الخطأ: When I will finish, I will call you. الصح: When I finish, I will call you.",
    "en": "Wrong: When I will finish. / Right: When I finish.",
    "plain": "بعد when في المستقبل بنستخدم المضارع، مش will.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e10",
    "fix": "بعد when/if/until في المستقبل بنستخدم المضارع."
   },
   {
    "ar": "الخطأ: If I will see him, I tell him. الصح: If I see him, I will tell him.",
    "en": "Wrong: If I will see him. / Right: If I see him, I will tell him.",
    "plain": "الشرط بياخد مضارع، والجواب بياخد will، والخلط بيلغي الشرط.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e10",
    "fix": "الشرط الأول: if + مضارع، والنتيجة will + مصدر."
   },
   {
    "ar": "الخطأ: I am going to home now. الصح: I am going home now.",
    "en": "Wrong: going to home. / Right: going home.",
    "plain": "home من غير to، لأنها ظرف مش مكان.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e10",
    "fix": "home من غير to."
   },
   {
    "ar": "الخطأ: I have a good news. الصح: I have good news / I have a piece of good news.",
    "en": "Wrong: a good news. / Right: good news.",
    "plain": "news لامعدودة، فمابياخدش a، وبنقول a piece of لو عايز واحدة.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "news لامعدودة، مابتياخدش a."
   },
   {
    "ar": "الخطأ: How much years do you have? الصح: How old are you? / How many years have you worked here?",
    "en": "Wrong: How much years. / Right: How many years.",
    "plain": "السؤال عن السن بصيغة ثابتة، وhow many للعدد.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e5",
    "fix": "years معدود، فبتاخد how many، والسن بـ how old."
   },
   {
    "ar": "الخطأ: He is a teacher in the centre، والصح لو بيشتغل هناك: He works at the centre.",
    "en": "He works at the centre. / He is a teacher at the centre.",
    "plain": "لو بتتكلم عن مكان الشغل، at the centre أو works at أدق من in.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e6",
    "fix": "in the centre ممكن تعني جوّه المكان فيزيائياً؛ at أوضح للشغل."
   },
   {
    "ar": "الخطأ: What means this word? الصح: What does this word mean?",
    "en": "Wrong: What means this word? / Right: What does this word mean?",
    "plain": "السؤال بيحتاج فعل مساعد، والفعل الأصلي بيرجع للمصدر.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "الترتيب: كلمة السؤال + does + الفاعل + المصدر."
   },
   {
    "ar": "الخطأ: Where you are from? الصح: Where are you from?",
    "en": "Wrong: Where you are from? / Right: Where are you from?",
    "plain": "السؤال بيبدأ بكلمة السؤال وبعدها الفعل المساعد، والترتيب ثابت.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "الفعل المساعد بيتقدّم على الفاعل في السؤال."
   },
   {
    "ar": "الخطأ: What you do? الصح: What do you do?",
    "en": "Wrong: What you do? / Right: What do you do?",
    "plain": "السؤال بيحتاج do، والترتيب: كلمة سؤال، مساعد، فاعل، فعل.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "محتاج do للسؤال في المضارع."
   },
   {
    "ar": "الخطأ: Why you are late? الصح: Why are you late?",
    "en": "Wrong: Why you are late? / Right: Why are you late?",
    "plain": "فعل be بيتقدم على الفاعل في السؤال، ومش محتاج do.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "be بيتقدّم: are you."
   },
   {
    "ar": "الخطأ: How much cost this? الصح: How much does this cost?",
    "en": "Wrong: How much cost this? / Right: How much does this cost?",
    "plain": "السؤال عن السعر بياخد does، والفعل cost بيرجع للمصدر.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "كلمة السؤال + does + الفاعل + الفعل."
   },
   {
    "ar": "الخطأ: I am 5 minutes late كل يوم، والصح في الماضي: I was 5 minutes late.",
    "en": "Wrong: I am late yesterday. / Right: I was late yesterday.",
    "plain": "لو بتتكلم عن مرة حصلت، الماضي، ولو عادة، المضارع.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "الحدث اللي خلص ماضي بسيط، حتى لو الجملة قصيرة."
   },
   {
    "ar": "الخطأ: Please I want to ask you a question؟ وعلامة استفهام على طلب. الصح: Can I ask you a question?",
    "en": "Wrong: Please I want to ask you a question? / Right: Can I ask you a question?",
    "plain": "الطلب المؤدب بيبدأ بـ Can I، ومابياخدش علامة استفهام على الطلب.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "الطلب المؤدب سؤال بـ Can/Could، والاستفهام في الآخر."
   }
  ],
  "phrases": [
   {
    "ar": "التحية حسب الوقت: Good morning لحد الضهر، Good afternoon بعد الضهر، Good evening بعد المغرب.",
    "en": "Good morning. / Good afternoon. / Good evening.",
    "plain": "التحية بتتغير حسب وقت اليوم، والاختيار الغلط بيبان قلة خبرة.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "الوداع: Goodbye، وSee you tomorrow، وHave a nice day.",
    "en": "Goodbye. / See you tomorrow. / Have a nice day.",
    "plain": "الوداع بجمل قصيرة، وكل واحدة ليها وقتها.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "السؤال عن الحال: How are you? والرد الطبيعي: Fine, thanks, and you?",
    "en": "How are you? — Fine, thanks. And you?",
    "plain": "الرد على How are you قصير ومهذب، ومش محتاج تفاصيل.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "التعارف: Nice to meet you، والرد: Nice to meet you too.",
    "en": "Nice to meet you. — Nice to meet you too.",
    "plain": "الرد على التعارف بيرجع نفس الجملة بtoo.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "تقديم حد تاني: This is my colleague, Ahmed.",
    "en": "This is my colleague, Ahmed. / Let me introduce you to Mona.",
    "plain": "تقديم حد تاني بـ This is، وبعدها اسمه ووظيفته.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "عشان تسأل عن الاسم بأدب: Could I have your name, please?",
    "en": "Could I have your name, please? / What's your name?",
    "plain": "السؤال المؤدب عن الاسم بيبدأ بـ Could I have.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "لما تنسى الاسم: Sorry, I've forgotten your name.",
    "en": "Sorry, I've forgotten your name. / Remind me of your name, please.",
    "plain": "لما تنسى الاسم، اعتذر بجملة قصيرة بدل ما تسأل من غير مقدمة.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "كلام مجاملة قصير في الشغل: How was your weekend? / How is the family?",
    "en": "How was your weekend? / How is your family?",
    "plain": "المجاملة القصيرة بتبني علاقة، ومش محتاجة تفاصيل.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "قبل ما تسأل عن حاجة: Excuse me, could you help me?",
    "en": "Excuse me, could you help me, please?",
    "plain": "قبل أي طلب، Excuse me بتهيئ المستمع.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "الشكر: Thank you so much، والرد: You're welcome / No problem.",
    "en": "Thank you so much. — You're welcome. / No problem.",
    "plain": "الشكر والرد عليه بجمل قصيرة، والرد مهم عشان العلاقة.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "الاعتذار: I'm sorry, it was my mistake، والرد: That's all right.",
    "en": "I'm sorry, it was my mistake. — That's all right.",
    "plain": "الاعتذار بيعترف بالغلط، والرد بيقفل الموضوع بأدب.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "عشان تطلب إذن: May I come in? / Can I use your phone?",
    "en": "May I come in? / Can I use your phone for a minute?",
    "plain": "طلب الإذن بـ May I أو Can I، وبعده الفعل في المصدر.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "لما مش فاهم: Sorry, I don't understand. Could you explain?",
    "en": "Sorry, I don't understand. Could you explain, please?",
    "plain": "لما مش فاهم، قول كده بصراحة، وأطلب شرح بدل ما تعمل غلط.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "عشان تطلب التكرار: Could you say that again, please?",
    "en": "Could you say that again, please? / Sorry, one more time.",
    "plain": "طلب التكرار بجملة مؤدبة، ومش بترفع الصوت.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "عشان تطلب التحدث ببطء: Could you speak more slowly, please?",
    "en": "Could you speak more slowly, please?",
    "plain": "طلب التحدث ببطء بيساعد لو النطق سريع، وده أسهل من التخمين.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "عشان تتأكد إنك فهمت: So, you mean the class starts at nine?",
    "en": "So, you mean the class starts at nine?",
    "plain": "إعادة الصياغة بتتأكد من الفهم، وده بيمنع الأخطاء الكبيرة.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "توصف نفسك في سطر: I'm a student at the Al-Hayat centre and I'm learning English.",
    "en": "I'm a student at the Al-Hayat centre and I'm learning English.",
    "plain": "التعريف بنفسك في سطر بيغطي الحاجة والهدف، وده أنفع في المقابلات.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "تتكلم عن شغلك: I work as a technician in a small company.",
    "en": "I work as a technician in a small company.",
    "plain": "الشغل بيتقال بـ work as، وبعده الوظيفة.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "تتكلم عن دراستك: I'm studying accounting and I finish next year.",
    "en": "I'm studying accounting and I finish next year.",
    "plain": "الدراسة والانتهاء بيتقالوا بالمضارع المستمر والتاريخ.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "تتكلم عن هدفك: I want to improve my English for work.",
    "en": "I want to improve my English for work.",
    "plain": "الهدف من التعلم بيبدأ بـ I want to، وبعده السبب.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "تسأل حد عن شغله: What do you do? / Where do you work?",
    "en": "What do you do? / Where do you work?",
    "plain": "السؤال عن الشغل بصيغتين، والرد بيقول الوظيفة والمكان.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "تسأل عن السكن: Where do you live? — I live in Fayoum.",
    "en": "Where do you live? — I live in Fayoum.",
    "plain": "السؤال عن السكن بـ where do you live، والرد بالمكان.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "الموافقة: Sure / Of course / That's a good idea.",
    "en": "Sure. / Of course. / That's a good idea.",
    "plain": "الموافقة بجمل قصيرة، وكل واحدة ليها درجة حماس مختلفة.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "الرفض بأدب: I'm afraid I can't. / Maybe another time.",
    "en": "I'm afraid I can't. / Maybe another time.",
    "plain": "الرفض المؤدب بيبدأ بـ I'm afraid، وبعده بديل لو متاح.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "عشان تقترح ميعاد: How about Tuesday at four?",
    "en": "How about Tuesday at four? / Shall we meet at ten?",
    "plain": "الاقتراح بـ How about + وقت، وده بيخلي الطرف التاني يوافق.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "لما تحتاج وقت تفكر: Let me check and get back to you.",
    "en": "Let me check and get back to you.",
    "plain": "طلب وقت للتفكير بجملة مهنية، وبعدها رد واضح.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تسأل عن الوقت: What time is it? / Could you tell me the time, please?",
    "en": "What time is it? / Could you tell me the time, please?",
    "plain": "السؤال عن الوقت بصيغتين، والثانية أكتر أدباً.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e4"
   },
   {
    "ar": "تحدد ميعاد: Let's meet at half past nine.",
    "en": "Let's meet at half past nine. / I'll be there at ten to nine.",
    "plain": "تحديد الميعاد بصيغة let's، وبعدها الوقت بالظبط.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e4"
   },
   {
    "ar": "تعتذر عن التأخير: Sorry I'm late — the traffic was terrible.",
    "en": "Sorry I'm late — the traffic was terrible.",
    "plain": "الاعتذار عن التأخير بذكر السبب، وده بيقلل الانطباع السلبي.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e4"
   },
   {
    "ar": "تقول إنك مشغول: I'm a bit busy right now. Can we talk later?",
    "en": "I'm a bit busy right now. Can we talk later?",
    "plain": "رفض الحديث دلوقتي بأدب بيحفظ العلاقة ويوفر وقت.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e4"
   },
   {
    "ar": "في المحل: How much is this? / Do you have it in a bigger size?",
    "en": "How much is this? / Do you have it in a bigger size?",
    "plain": "في المحل السؤال عن السعر والمقاس، والاتنين بيبدأوا بـ do you have.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "عشان تطلب حاجة: I'd like two kilos of tomatoes, please.",
    "en": "I'd like two kilos of tomatoes, please.",
    "plain": "الطلب في المحل بـ I'd like، وبعده الكمية والمنتج.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "تسأل عن الخصم: Is there a discount for students?",
    "en": "Is there a discount for students?",
    "plain": "السؤال عن الخصم مباشر ومقبول، وبيوفر فلوس.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "عشان تدفع: Can I pay by card? / I'll pay in cash.",
    "en": "Can I pay by card? / I'll pay in cash.",
    "plain": "طريقة الدفع بتتحدد بكلمة can I، وده سؤال مش افتراض.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "لو السعر غالي: That's a bit expensive. Can you do a better price?",
    "en": "That's a bit expensive. Can you do a better price?",
    "plain": "السؤال عن سعر أفضل بأدب، وده عادي في الأسواق.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "عشان ترجّع حاجة: I'd like to return this, please. Here's the receipt.",
    "en": "I'd like to return this, please. Here's the receipt.",
    "plain": "الإرجاع محتاج الإيصال، والجملة بتبدأ بـ I'd like to.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "تسأل عن المتوفر: Do you have this in black? / Is this the last one?",
    "en": "Do you have this in black? / Is this the last one?",
    "plain": "السؤال عن المتوفر بجملة قصيرة، وبيوفر وقت في المحل.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "تطلب الفاتورة: Could I have the receipt, please?",
    "en": "Could I have the receipt, please?",
    "plain": "طلب الفاتورة بجملة مؤدبة، والإيصال مهم للضمان.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "في المطعم: A table for two, please.",
    "en": "A table for two, please.",
    "plain": "في المطعم بتبدأ بطلب ترابيزة، وبعدها الأكل.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تطلب الأكل: I'll have the chicken and a salad, please.",
    "en": "I'll have the chicken and a salad, please.",
    "plain": "الطلب في المطعم بـ I'll have، وده أسرع من I want.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تسأل عن المكونات: Does this contain nuts? / Is it spicy?",
    "en": "Does this contain nuts? / Is it spicy?",
    "plain": "السؤال عن المكونات مهم لو فيه حساسية، والجملة واضحة.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "في الآخر: Could we have the bill, please?",
    "en": "Could we have the bill, please? / Can we pay separately?",
    "plain": "طلب الحساب في الآخر بجملة مؤدبة، ومش بيتقال bill في أمريكا بل check.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تبدأ مكالمة: Hello, this is Ahmed from Al-Hayat centre.",
    "en": "Hello, this is Ahmed from Al-Hayat centre.",
    "plain": "بداية المكالمة بتعريف بالنفس والجهة، وده بيمنع اللبس.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تسأل عن حد: Could I speak to Mr Hassan, please?",
    "en": "Could I speak to Mr Hassan, please?",
    "plain": "طلب التحدث لشخص بـ could I speak to، وده مؤدب.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "لما الشخص مش موجود: Could I leave a message?",
    "en": "Could I leave a message? / When is a good time to call back?",
    "plain": "لو الشخص مش موجود، سيب رسالة بدل ما تقفل.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تستنى لحظة: Hold on a moment, please. I'll check.",
    "en": "Hold on a moment, please. I'll check.",
    "plain": "طلب الانتظار بجملة قصيرة، وبعدها ترجع للمكالمة.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تأكد من الرقم: Sorry, could you repeat the number, please?",
    "en": "Sorry, could you repeat the number, please?",
    "plain": "تأكيد الرقم مهم في الأرقام والعناوين، والغلط فيه بيكلف.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "الصوت مش واضح: I'm sorry, I can't hear you well. Could you speak up?",
    "en": "I'm sorry, I can't hear you well. Could you speak up?",
    "plain": "لو الصوت مش واضح، قول كده بصراحة، لأن التخمين بيزود الغلط.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تقفل المكالمة: Thank you for calling. Goodbye.",
    "en": "Thank you for calling. Goodbye. / Thanks, bye.",
    "plain": "إغلاق المكالمة بشكر ووداع، وده بيقفلها بشكل مهني.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تسجل رسالة على الفويس ميل: Hi, this is Mona. Please call me back on 010…",
    "en": "Hi, this is Mona. Please call me back when you can.",
    "plain": "الرسالة الصوتية بتشمل الاسم والرقم والسبب، وإلا محدش بيرد.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "بداية إيميل رسمي: Dear Mr Hassan, / Dear Sir or Madam,",
    "en": "Dear Mr Hassan, / Dear Sir or Madam,",
    "plain": "الإيميل الرسمي بيبدأ بـ Dear، وبعده اللقب والاسم.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "بداية إيميل غير رسمي: Hi Ahmed, / Hello team,",
    "en": "Hi Ahmed, / Hello team,",
    "plain": "الإيميل غير الرسمي بيبدأ بـ Hi، وده مقبول مع الزملاء.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "سبب الرسالة: I am writing to ask about the course starting in May.",
    "en": "I am writing to ask about the course starting in May.",
    "plain": "سبب الرسالة في جملة واحدة، وده بيوفر وقت القارئ.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "طلب واضح: Could you please send me the timetable?",
    "en": "Could you please send me the timetable?",
    "plain": "الطلب المؤدب بيبدأ بـ could you please، وبعده طلب محدد.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "إرفاق ملف: Please find the report attached.",
    "en": "Please find the report attached. / I've attached the file.",
    "plain": "الإشارة للمرفق بجملة ثابتة، وبعدها اسم الملف لو مهم.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "ختام رسمي: Best regards, / Kind regards, وبعدها اسمك.",
    "en": "Best regards, / Kind regards, + your name.",
    "plain": "الختام الرسمي بيتكتب في سطر، وبعده اسمك.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "ختام غير رسمي: Thanks, / See you, / All the best,",
    "en": "Thanks, / See you, / All the best,",
    "plain": "الختام غير الرسمي أقصر، ومقبول مع الزملاء.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "متابعة: Just following up on my email from Monday.",
    "en": "Just following up on my email from Monday.",
    "plain": "المتابعة بجملة قصيرة ومهنية، ومش بتتهم الطرف التاني بالإهمال.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "رد على طلب: Thank you for your email. I'll send the details today.",
    "en": "Thank you for your email. I'll send the details today.",
    "plain": "الرد على الطلب بيأكد الاستلام ويقول الخطوة الجاية، وده اللي بيطمن الطرف التاني.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تعتذر عن الغلط: I'm sorry for the confusion. The correct date is 12 May.",
    "en": "I'm sorry for the confusion. The correct date is 12 May.",
    "plain": "الاعتذار عن الغلط بيذكر الصح على طول، وإلا الطرف التاني يفضل مش متأكد.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تطلب مهلة: I'll need until Thursday to finish it.",
    "en": "I'll need until Thursday to finish it.",
    "plain": "طلب المهلة بيتقال بمدة محددة، ومش بكلمة محتاج وقت من غير رقم.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تأكد من الاستلام: Please confirm when you receive this.",
    "en": "Please confirm when you receive this.",
    "plain": "تأكيد الاستلام بيقفل الدورة، وده بيمنع المتابعة المتكررة.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "في المقابلة، أول سؤال: Tell me about yourself.",
    "en": "Tell me about yourself.",
    "plain": "سؤال المقابلة الأول بيقيس وضوح كلامك، فجاوب في سطرين عن الشغل والهدف.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "تتكلم عن خبرتك: I have two years of experience in customer service.",
    "en": "I have two years of experience in customer service.",
    "plain": "الخبرة بتتقال بعدد سنين ومجال، وده أوضح من وصف عام.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "نقطة قوتك: I'm good at working under pressure.",
    "en": "I'm good at working under pressure.",
    "plain": "نقطة القوة بتبقى مثال عملي، مش صفة لوحدها.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "نقطة ضعفك بأمانة: I'm still improving my English, and I take a class twice a week.",
    "en": "I'm still improving my English, and I take a class twice a week.",
    "plain": "نقطة الضعف بأمانة مع خطوة تحسين بتدي انطباع نضج، ومش اعتراف بالعجز.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "تسأل عن الوظيفة: What are the working hours? / Is there training?",
    "en": "What are the working hours? / Is there training?",
    "plain": "أسئلة عن ساعات العمل والتدريب بتوري إنك بتفكر في الشغل نفسه.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "ختام المقابلة: Thank you for your time. I look forward to hearing from you.",
    "en": "Thank you for your time. I look forward to hearing from you.",
    "plain": "ختام المقابلة بشكر واهتمام، وده بيقفل اللقاء بشكل محترم.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "تسأل عن النتيجة: When will I hear about the result?",
    "en": "When will I hear about the result?",
    "plain": "السؤال عن النتيجة مقبول في الآخر، وبيدي ميعاد واضح.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "تقدم نفسك في أول يوم شغل: I'm the new assistant. I'll be working with Ahmed.",
    "en": "I'm the new assistant. I'll be working with Ahmed.",
    "plain": "تعريفك في أول يوم بيربطك بالفريق، وبيخلي الناس تعرف مين انت.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "تسأل زميل عن حاجة: Could you show me where the printer is?",
    "en": "Could you show me where the printer is?",
    "plain": "طلب المساعدة من زميل بجملة قصيرة أسهل من أمر مباشر.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "تطلب مساعدة في مهمة: I'm not sure how to do this. Could you check it with me?",
    "en": "I'm not sure how to do this. Could you check it with me?",
    "plain": "طلب المراجعة معاك بيوري إنك مسؤول، ومش ضعف في الشغل.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "عند الدكتور: I have a headache and a sore throat.",
    "en": "I have a headache and a sore throat.",
    "plain": "وصف الأعراض عند الدكتور بيبدأ بالشكوى الأساسية، وده بيساعد التشخيص.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "توصف المدة: It started three days ago.",
    "en": "It started three days ago.",
    "plain": "ذكر المدة مهم، لأن نفس العرض معناها مختلف لو بدأ النهاردة ولا من أسبوع.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "عند الصيدلي: Do I need a prescription for this?",
    "en": "Do I need a prescription for this?",
    "plain": "السؤال عن الروشتة بيمنع شراء دوا غلط، وده أمان.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تسأل عن الجرعة: How many times a day should I take it?",
    "en": "How many times a day should I take it?",
    "plain": "الجرعة وعدد المرات أهم من اسم الدوا، فالغلط فيها خطر.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "في الطوارئ: I need a doctor. It's urgent.",
    "en": "I need a doctor. It's urgent.",
    "plain": "في الطوارئ الجملة قصيرة ومباشرة، لأن الوقت مهم.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تسأل عن الطريق: Excuse me, how do I get to the metro station?",
    "en": "Excuse me, how do I get to the metro station?",
    "plain": "سؤال الطريق بيبدأ بـ Excuse me، وده بيمهد للكلام مع غريب.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تشرح الطريق: Go straight, then take the second right.",
    "en": "Go straight, then take the second right. It's on your left.",
    "plain": "وصف الطريق بيتقال بخطوات قصيرة، والترتيب هو اللي بيمشي الناس.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تسأل عن المسافة: Is it far? — No, it's about ten minutes on foot.",
    "en": "Is it far? — No, about ten minutes on foot.",
    "plain": "السؤال عن المسافة بيحولها لوقت، وده أنفع من الأمتار في المدينة.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "في التاكسي: To the centre, please. How much will it cost?",
    "en": "To the centre, please. How much will it cost?",
    "plain": "في التاكسي بتقول المكان الأول، وبعدها تسأل عن السعر قبل التحرك.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تسأل عن المحطة: Which line goes to the university?",
    "en": "Which line goes to the university?",
    "plain": "سؤال المحطة بيدور على رقم الخط، والرد بيقول اتجاه السير.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "في المطار: Where is the check-in desk for flight MS 300?",
    "en": "Where is the check-in desk for flight MS 300?",
    "plain": "في المطار السؤال بيركز على رقم الرحلة، لأنه اللي بيحدد المكتب.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e10"
   },
   {
    "ar": "في الفندق: I have a reservation under the name Kotb.",
    "en": "I have a reservation under the name Kotb.",
    "plain": "الحجز بيتقال بالاسم، وده اللي بيخليهم يلاقوه.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e10"
   },
   {
    "ar": "تسأل عن الخدمات: Is breakfast included? / What time is check-out?",
    "en": "Is breakfast included? / What time is check-out?",
    "plain": "سؤال الفطار وتسجيل الخروج بيوفر مفاجآت في الفاتورة.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e10"
   },
   {
    "ar": "لو في مشكلة في الأوضة: The air conditioner isn't working. Could you send someone?",
    "en": "The air conditioner isn't working. Could you send someone?",
    "plain": "مشكلة في الأوضة بتتقال بوصف العطل وطلب واضح، والوصف بيسرّع الحل.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e10"
   },
   {
    "ar": "تطلب توصية: Could you recommend a good restaurant near here?",
    "en": "Could you recommend a good restaurant near here?",
    "plain": "طلب التوصية بجملة قصيرة، وده عادي في الفنادق.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e10"
   },
   {
    "ar": "في الاجتماع تبدأ: Shall we start? We have three points today.",
    "en": "Shall we start? We have three points today.",
    "plain": "بداية الاجتماع بتحدد جدول الأعمال، فالناس تعرف عدد النقط.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تشارك برأي: In my opinion, we should wait one more week.",
    "en": "In my opinion, we should wait one more week.",
    "plain": "الرأي بيبدأ بـ In my opinion، وبعده سبب، وده بيخلي الكلام مقبول.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "توافق مع تعديل: I agree with you, but I think the price is the problem.",
    "en": "I agree with you, but I think the price is the problem.",
    "plain": "الموافقة الجزئية بتحفظ العلاقة وبتضيف التحفظ، وده أدق من الرفض التام.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تختلف بأدب: I see your point, however the deadline is fixed.",
    "en": "I see your point. However, the deadline is fixed.",
    "plain": "الاختلاف بأدب بيعترف بوجهة النظر، وبعدها يقول الحقائق.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تطلب توضيح في الاجتماع: Could you go over that again, please?",
    "en": "Could you go over that again, please?",
    "plain": "طلب التوضيح في الاجتماع بيمنع قرار على فهم غلط.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تلخص: So we agreed on the date and the budget.",
    "en": "So we agreed on the date and the budget.",
    "plain": "التلخيص في آخر الاجتماع بيثبت اللي اتفق عليه، وده بيمنع الخلاف بعدين.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تحدد المهام: I'll send the report and you'll check the numbers.",
    "en": "I'll send the report and you'll check the numbers.",
    "plain": "توزيع المهام بضمير واسم بيخلي كل واحد يعرف مسؤوليته.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تنهي الاجتماع: Let's finish here. Thank you, everyone.",
    "en": "Let's finish here. Thank you, everyone.",
    "plain": "إنهاء الاجتماع بشكر بيدّي إحساس بالإنجاز، وبيمنع الكلام المتفرق.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "في البنك: I'd like to open an account.",
    "en": "I'd like to open an account.",
    "plain": "في البنك الجملة بتبدأ بـ I'd like، وبعدها الخدمة المطلوبة.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "تسأل عن الرسوم: Are there any fees on this account?",
    "en": "Are there any fees on this account?",
    "plain": "السؤال عن الرسوم بيمنع مفاجأة في الرصيد، وده حقك.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "تحويل فلوس: I want to transfer 500 pounds to this account.",
    "en": "I want to transfer 500 pounds to this account.",
    "plain": "التحويل بيحدد المبلغ والوجهة، والتأكيد بعدها مهم.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "لو الكارت مش شغال: My card isn't working. Can you check it?",
    "en": "My card isn't working. Can you check it?",
    "plain": "لو الكارت مش شغال، وصف المشكلة بيساعد الموظف يشخصها أسرع.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "تسأل عن الرصيد: Could you tell me my balance, please?",
    "en": "Could you tell me my balance, please?",
    "plain": "السؤال عن الرصيد مؤدب وبسيط، وبيوفر وقت في الطابور.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "تحكي عن يومك: I got up early, I went to the centre, and I studied until two.",
    "en": "I got up early, I went to the centre, and I studied until two.",
    "plain": "حكاية اليوم بالماضي البسيط وبالترتيب، وكل فعل في ماضيه.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e9"
   },
   {
    "ar": "تحكي عن أجازة: We travelled to Alexandria and stayed for three days.",
    "en": "We travelled to Alexandria and stayed for three days.",
    "plain": "حكاية الأجازة بتذكر المكان والمدة، وده اللي بيسأل عنه الناس.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e9"
   },
   {
    "ar": "تسأل عن حكاية: How was your trip? / What did you do at the weekend?",
    "en": "How was your trip? / What did you do at the weekend?",
    "plain": "سؤال عن الحكاية بيدّي الطرف التاني فرصة يتكلم، وده أدب في الحوار.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e9"
   },
   {
    "ar": "تخطط مع حد: Are you free on Thursday? We could study together.",
    "en": "Are you free on Thursday? We could study together.",
    "plain": "التخطيط المشترك بيبدأ بسؤال عن الوقت، وبعده اقتراح.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e10"
   },
   {
    "ar": "تأكد ميعاد: So, Thursday at five at the centre. See you then.",
    "en": "So, Thursday at five at the centre. See you then.",
    "plain": "تأكيد الميعاد في الآخر بيمنع اللبس، وبيثبت اللي اتفق عليه.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e10"
   },
   {
    "ar": "تلغي ميعاد: I'm sorry, I can't come today. Can we move it to tomorrow?",
    "en": "I'm sorry, I can't come today. Can we move it to tomorrow?",
    "plain": "الإلغاء بيعتذر ويقترح بديل، وده بيحفظ الميعاد والعلاقة.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e10"
   },
   {
    "ar": "في الفصل تطلب مساعدة المدرس: Could you explain this part again?",
    "en": "Could you explain this part again?",
    "plain": "طلب الشرح تاني مش ضعف، لأنه أسرع من الفهم الغلط.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تسأل عن معنى كلمة: What does \"invoice\" mean?",
    "en": "What does \"invoice\" mean?",
    "plain": "السؤال عن معنى كلمة بيكتبها بين علامتي تنصيص، فالرد يبقى واضح.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تسأل عن التهجئة: How do you spell your surname?",
    "en": "How do you spell your surname?",
    "plain": "طلب التهجئة مهم في الأسماء، والغلط فيها بيكسر الملفات الرسمية.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تطلب من زميل يقرضك حاجة: Could I borrow your pen for a moment?",
    "en": "Could I borrow your pen for a moment?",
    "plain": "الاستلاف بجملة قصيرة ومؤدبة، وبرد الحاجة بعدها.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تعتذر عن الغياب: I couldn't come yesterday because I was ill.",
    "en": "I couldn't come yesterday because I was ill.",
    "plain": "الاعتذار عن الغياب بيذكر السبب بإيجاز، وده مقبول في الشغل والدراسة.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تطلب تأجيل تسليم: Could I have two more days for the assignment?",
    "en": "Could I have two more days for the assignment?",
    "plain": "طلب التأجيل بيتقال بمدة محددة، والموافقة بتتوقف على السبب.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تقدم حد لمديرك: This is Mona, our new accountant.",
    "en": "This is Mona, our new accountant.",
    "plain": "تقديم حد جديد لمديرك بيعرّفه بالاسم والدور، وده بيسهل التعامل.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "تسأل عن رقم تليفون: Could I have your phone number?",
    "en": "Could I have your phone number?",
    "plain": "طلب رقم التليفون بجملة مؤدبة، والرد بيتقال رقم رقم.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "تقرأ رقم تليفون بالإنجليزي: 0106 058 2201 = oh one oh six, oh five eight, two two oh one.",
    "en": "oh one oh six, oh five eight, two two oh one (0 is often said \"oh\").",
    "plain": "الرقم بيتقري رقم رقم، والصفر بيتقال oh، وده المتعارف عليه في التليفون.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "تقرأ إيميل بالإنجليزي: ahmed dot kotb at gmail dot com.",
    "en": "ahmed dot kotb at gmail dot com.",
    "plain": "الإيميل بيتقري بالكلمات: dot وat، والرمز @ اسمه at.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "تتمنى التوفيق: Good luck with your exam!",
    "en": "Good luck with your exam! / Well done!",
    "plain": "التمني بالتوفيق بجملة قصيرة، وده بيشجع قبل الامتحان.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "تعزي حد: I'm so sorry to hear that.",
    "en": "I'm so sorry to hear that.",
    "plain": "التعزية بجملة قصيرة وصادقة، والكلام الكتير بيقلل الأثر.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "تهنئ: Congratulations on your new job!",
    "en": "Congratulations on your new job!",
    "plain": "التهنئة بتبدأ بـ Congratulations، وبعدها المناسبة.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "تشجع حد: Don't worry, you can do it.",
    "en": "Don't worry, you can do it.",
    "plain": "التشجيع بجملة قصيرة بيفرق، وخصوصاً قبل حاجة مخيفة.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "تطلب من حد يهدى: Take your time. There's no rush.",
    "en": "Take your time. There's no rush.",
    "plain": "طلب الهدوء بجملة مطمنة، وده أنفع من الاستعجال.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "تسأل عن السبب بأدب: Could you tell me why the price changed?",
    "en": "Could you tell me why the price changed?",
    "plain": "السؤال عن السبب بأدب بيبدأ بـ could you tell me، وبعده الطلب.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تعطي خبر وحش في الشغل: I'm afraid we have a problem with the delivery.",
    "en": "I'm afraid we have a problem with the delivery.",
    "plain": "الخبر الوحش في الشغل بيبدأ بـ I'm afraid، وبعده المشكلة.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تقترح حل: We could send half the order today and the rest on Monday.",
    "en": "We could send half the order today and the rest on Monday.",
    "plain": "الحل المقترح بيفتح باب النقاش، وده أفضل من الشكوى.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تتفاوض على السعر: If we take twenty, can you reduce the price?",
    "en": "If we take twenty, can you reduce the price?",
    "plain": "التفاوض على السعر بشرط كمية، وده بيخلي العرض منطقي.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   }
  ],
  "shortcuts": [
   {
    "ar": "Ctrl+C ينسخ النص المحدد، وبيفضل في الحافظة لحد ما تلصقه.",
    "en": "Copy the selected text.",
    "plain": "النسخ بيسيب النص في مكانه، والحافظة بتحتفظ بيه لحد اللصق.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+C",
    "where": "ويندوز — أي برنامج فيه كتابة (Word, المتصفح, الإيميل)"
   },
   {
    "ar": "Ctrl+X يقص النص المحدد: بيشيله من مكانه ويحطه في الحافظة.",
    "en": "Cut the selected text.",
    "plain": "القص بيشيل النص من مكانه، وده الفرق بينه وبين النسخ.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+X",
    "where": "ويندوز — أي برنامج فيه كتابة"
   },
   {
    "ar": "Ctrl+V يلصق اللي في الحافظة في مكان المؤشر.",
    "en": "Paste.",
    "plain": "اللصق بيحط اللي في الحافظة عند المؤشر، وممكن يتكرر كذا مرة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+V",
    "where": "ويندوز — أي برنامج فيه كتابة"
   },
   {
    "ar": "Ctrl+Z يرجّع آخر خطوة (Undo)، وتقدر تضغطه أكتر من مرة.",
    "en": "Undo the last action.",
    "plain": "التراجع بيرجع خطوة، ولو ضغطته كذا مرة بيرجع خطوات ورا.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+Z",
    "where": "ويندوز — Word, Access, Outlook, المتصفح"
   },
   {
    "ar": "Ctrl+Y يعيد الخطوة اللي عملتلها Undo (Redo).",
    "en": "Redo.",
    "plain": "الإعادة بترجع اللي اتشال بالتراجع، والاتنين بيشتغلوا مع بعض.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+Y",
    "where": "ويندوز — Word, Access, Outlook"
   },
   {
    "ar": "Ctrl+A يحدد كل النص أو كل الصفوف في الجدول.",
    "en": "Select all.",
    "plain": "تحديد الكل بيسرع التنسيق أو النسخ، وخد بالك مع الحذف.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+A",
    "where": "ويندوز — أي برنامج"
   },
   {
    "ar": "Ctrl+B يخلي النص غامق، وCtrl+I مائل، وCtrl+U تحته خط.",
    "en": "Bold / italic / underline.",
    "plain": "التنسيقات التلاتة بتتطبق وتتشال بنفس الاختصار، وده بيسرع الكتابة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+B · Ctrl+I · Ctrl+U",
    "where": "Word, Outlook, PowerPoint, Excel (في الخلية)"
   },
   {
    "ar": "Shift مع الحرف بيكتب الحرف الكبير (Capital).",
    "en": "Hold Shift for a capital letter.",
    "plain": "الشفت بيحوّل الحرف لكبير مؤقتاً، وبيرجع لحاله بعد ما تسيبه.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift + حرف",
    "where": "ويندوز — أي كتابة"
   },
   {
    "ar": "Caps Lock بيخلي كل الحروف كبيرة لحد ما تقفله تاني، ولمبة على الكيبورد بتوريك إنه شغال.",
    "en": "Caps Lock = all capitals on.",
    "plain": "الكابس لوك بيفضل شغال، فلو الحروف كلها كبيرة اطفيه باللمبة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Caps Lock",
    "where": "ويندوز — أي كتابة"
   },
   {
    "ar": "Shift+F3 بيغيّر حالة الحروف في Word بين كل حروف كبيرة وصغيرة وأول حرف كبير.",
    "en": "Change case in Word.",
    "plain": "تغيير حالة الحروف بيوفر إعادة كتابة، وبيشتغل على النص المحدد.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+F3",
    "where": "Word — بعد تحديد النص"
   },
   {
    "ar": "Home بيروح لأول السطر، وEnd لآخر السطر.",
    "en": "Start / end of line.",
    "plain": "أول السطر وآخره، وده أسرع من تحريك المؤشر حرف حرف.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Home · End",
    "where": "ويندوز — أي كتابة"
   },
   {
    "ar": "Ctrl+Home بيروح لأول المستند، وCtrl+End لآخره.",
    "en": "Start / end of document.",
    "plain": "أول المستند وآخره، وده مفيد في الملفات الطويلة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+Home · Ctrl+End",
    "where": "Word, Access (في الحقل), Outlook"
   },
   {
    "ar": "Ctrl+السهم الشمال أو اليمين بينقلك كلمة كلمة بدل حرف حرف.",
    "en": "Move one word at a time.",
    "plain": "التنقل كلمة كلمة أسرع بكتير من حرف حرف في التصحيح.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+← / Ctrl+→",
    "where": "ويندوز — أي كتابة"
   },
   {
    "ar": "Ctrl+Backspace بيمسح الكلمة اللي قبل المؤشر كلها مرة واحدة.",
    "en": "Delete the previous word.",
    "plain": "مسح الكلمة كلها مرة واحدة بيوفر وقت في إعادة الكتابة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+Backspace",
    "where": "ويندوز — أي كتابة"
   },
   {
    "ar": "Ctrl+Delete بيمسح الكلمة اللي بعد المؤشر.",
    "en": "Delete the next word.",
    "plain": "مسح الكلمة اللي بعد المؤشر، وده أنفع لو انت في أول الكلمة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+Delete",
    "where": "ويندوز — Word, Outlook"
   },
   {
    "ar": "Shift+السهم بيحدد النص حرف حرف، وCtrl+Shift+السهم بيحدده كلمة كلمة.",
    "en": "Select by character / by word.",
    "plain": "التحديد بالشفت هو اللي بيسمح بالنسخ والتنسيق، وبدونه الاختصارات مش بتشتغل.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+←/→ · Ctrl+Shift+←/→",
    "where": "ويندوز — أي كتابة"
   },
   {
    "ar": "Shift+Home بيحدد من المؤشر لأول السطر، وShift+End لآخر السطر.",
    "en": "Select to start / end of line.",
    "plain": "التحديد لأول السطر أو آخره بيسرع التعديل في سطر واحد.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+Home · Shift+End",
    "where": "ويندوز — أي كتابة"
   },
   {
    "ar": "Ctrl+F بيفتح البحث، وCtrl+H البحث والاستبدال في Word.",
    "en": "Find / Replace.",
    "plain": "البحث والاستبدال بيوفر وقت كبير في الملفات الطويلة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+F · Ctrl+H",
    "where": "Word, Outlook, المتصفح"
   },
   {
    "ar": "Ctrl+S بيحفظ الملف، واعمله عادة بعد كل شوية شغل.",
    "en": "Save.",
    "plain": "الحفظ العادي بيكتب في نفس الملف، وده اللي بيمنع فقد الشغل.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+S",
    "where": "Word, Excel, Access, PowerPoint"
   },
   {
    "ar": "F7 بيفتح التدقيق الإملائي والنحوي في Word.",
    "en": "Spelling and grammar check.",
    "plain": "التدقيق بيمسك الأخطاء الواضحة، بس مش بيفهم المعنى.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "F7",
    "where": "Word — تبويب Review"
   },
   {
    "ar": "Shift+F7 بيفتح القاموس/thesaurus للكلمة المحددة.",
    "en": "Thesaurus.",
    "plain": "القاموس بيدي كلمات قريبة في المعنى، وده بيفيد في الكتابة الرسمية.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+F7",
    "where": "Word — Review > Thesaurus"
   },
   {
    "ar": "الفاصلة (,) على الكيبورد الإنجليزي جنب حرف M، والفاصلة النقطية (.) جنبها.",
    "en": "Comma and full stop on the English layout.",
    "plain": "مكان الفاصلة والنقطة ثابت على الكيبورد الإنجليزي، وده بيسرع الكتابة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": ", · .",
    "where": "الكيبورد الإنجليزي (US)"
   },
   {
    "ar": "علامة الاستفهام (?) بـ Shift + / ، وعلامة التعجب (!) بـ Shift + 1.",
    "en": "Question mark and exclamation mark.",
    "plain": "علامات الترقيم دي بتتكتب بالشفت، ومكانها على الأرقام.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+/ · Shift+1",
    "where": "الكيبورد الإنجليزي (US)"
   },
   {
    "ar": "النقطتين (:) بـ Shift + ; والفاصلة المنقوطة (;) من غير Shift.",
    "en": "Colon and semicolon.",
    "plain": "النقطتين والمنقوطة على نفس الزر، والفرق في الشفت.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+; · ;",
    "where": "الكيبورد الإنجليزي (US)"
   },
   {
    "ar": "علامة التنصيص (\" \") بـ Shift + ' ، والـ apostrophe (') من غير Shift.",
    "en": "Double quote and apostrophe.",
    "plain": "التنصيص والـ apostrophe على نفس الزر، والفرق في الشفت.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+' · '",
    "where": "الكيبورد الإنجليزي (US)"
   },
   {
    "ar": "الأقواس ( ) بـ Shift + 9 وShift + 0.",
    "en": "Parentheses.",
    "plain": "الأقواس على الرقمين 9 و0 بالشفت، وده بيتحفظ بسرعة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+9 · Shift+0",
    "where": "الكيبورد الإنجليزي (US)"
   },
   {
    "ar": "الشرطة (-) من غير Shift، والشرطة السفلية (_) بـ Shift + -.",
    "en": "Hyphen and underscore.",
    "plain": "الشرطة والشرطة السفلية على نفس الزر، والفرق في الشفت.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "- · Shift+-",
    "where": "الكيبورد الإنجليزي (US)"
   },
   {
    "ar": "علامة @ على الكيبورد الأمريكي بـ Shift + 2.",
    "en": "At sign on the US layout.",
    "plain": "علامة @ على الرقم 2 بالشفت في الكيبورد الأمريكي.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+2",
    "where": "الكيبورد الأمريكي (US) — في الكيبورد العربي مكانها مختلف"
   },
   {
    "ar": "علامة & بـ Shift + 7، وعلامة % بـ Shift + 5، وعلامة # بـ Shift + 3.",
    "en": "Ampersand, percent, hash.",
    "plain": "علامات الحساب والمال على الأرقام بالشفت، وكل واحدة مكانها ثابت.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+7 · Shift+5 · Shift+3",
    "where": "الكيبورد الإنجليزي (US)"
   },
   {
    "ar": "علامة $ بـ Shift + 4، وعلامة * بـ Shift + 8.",
    "en": "Dollar and asterisk.",
    "plain": "علامة الدولار والنجمة على نفس الصف، وكل واحدة بالشفت.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+4 · Shift+8",
    "where": "الكيبورد الإنجليزي (US)"
   },
   {
    "ar": "الشرطة المائلة / جنب Shift الشمال، والشرطة العكسية \\ فوق Enter في بعض الكيبوردات.",
    "en": "Forward slash and backslash.",
    "plain": "الشرطة المائلة جنب الشفت الشمال، والعكسية في مكان تاني.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "/ · \\",
    "where": "الكيبورد الإنجليزي (US)"
   },
   {
    "ar": "Win+Space بيغيّر لغة الكيبورد بين العربي والإنجليزي، وAlt+Shift نفس الوظيفة لو مفعّلة.",
    "en": "Switch keyboard language.",
    "plain": "تبديل اللغة بيتعمل بالاختصار، وده أسرع من الكليك على شريط اللغة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Win+Space (أو Alt+Shift)",
    "where": "ويندوز — أي برنامج"
   },
   {
    "ar": "علامة @ لو الكيبورد عربي: أسهل طريقة تكتبها من لوحة الرموز Win+. أو تحوّل للإنجليزي.",
    "en": "Win+. opens the symbol panel.",
    "plain": "لو الكيبورد عربي، لوحة الرموز أسهل من تغيير اللغة كل مرة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Win+.",
    "where": "ويندوز 10 و11 — لوحة الرموز والإيموجي"
   },
   {
    "ar": "Win+V بيفتح تاريخ الحافظة: آخر حاجات نسختها، تختار منها بدل ما تنسخ تاني.",
    "en": "Clipboard history.",
    "plain": "تاريخ الحافظة بيوفر إعادة النسخ، وبيخليك تختار من آخر عشر حاجات.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Win+V",
    "where": "ويندوز 10 و11 (لازم تفعّله أول مرة)"
   },
   {
    "ar": "Win+Shift+S بيقص جزء من الشاشة كصورة، مفيد تشرح بيه خطأ في برنامج.",
    "en": "Snipping tool screenshot.",
    "plain": "قص الشاشة بيوثق المشكلة بصورة، وده أنفع من وصفها بالكلام.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Win+Shift+S",
    "where": "ويندوز 10 و11"
   },
   {
    "ar": "Ctrl+Enter في Word بيدخل صفحة جديدة، وفي Outlook بيبعت الرسالة.",
    "en": "Page break in Word / send in Outlook.",
    "plain": "الاختصار ده بيعمل حاجة مختلفة حسب البرنامج، فخد بالك وانت فين.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+Enter",
    "where": "Word (فاصل صفحة) · Outlook (إرسال)"
   },
   {
    "ar": "Shift+Enter بيعمل سطر جديد جوّا نفس الفقرة من غير ما يبدأ فقرة جديدة.",
    "en": "Line break inside the same paragraph.",
    "plain": "السطر الجديد جوّا الفقرة بيمنع المسافات الزيادة بين الفقرات.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+Enter",
    "where": "Word, Outlook"
   },
   {
    "ar": "Enter بيعمل فقرة جديدة كاملة، وده الفرق بينه وبين Shift+Enter.",
    "en": "New paragraph.",
    "plain": "الفرق بين الفقرة والسطر بيفرق في التنسيق والتعداد.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Enter",
    "where": "Word, Outlook"
   },
   {
    "ar": "Tab بينقل بين الخانات والحقول، وفي Word بيزحزح أول السطر.",
    "en": "Next field / indent.",
    "plain": "التاب بينقل بين الخانات، وبيزحزح السطر في الكتابة، والاستخدام حسب البرنامج.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Tab",
    "where": "Word, Access, Outlook"
   },
   {
    "ar": "Ctrl+Alt+M في Word بيضيف تعليق على الجزء المحدد.",
    "en": "Insert a comment.",
    "plain": "التعليق بيوضح ملاحظة لمراجع، ومابيتطبعش مع النص في الغالب.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+Alt+M",
    "where": "Word — Review > New Comment"
   },
   {
    "ar": "F4 في Word بيكرر آخر أمر عملته، زي التنسيق على كلمة تانية.",
    "en": "Repeat the last action.",
    "plain": "تكرار آخر أمر بيوفر إعادة التنسيق، وده أسرع طريقة في Word.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "F4",
    "where": "Word (وفي Access بيفتح ورقة الخصائص)"
   },
   {
    "ar": "Alt+F4 بيقفل البرنامج، ولو مش محفوظ بيسألك تحفظ.",
    "en": "Close the program.",
    "plain": "إغلاق البرنامج بيسأل عن الحفظ، فمش بتخسر الشغل لو ردت صح.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Alt+F4",
    "where": "ويندوز — أي برنامج"
   },
   {
    "ar": "F1 بيفتح المساعدة في أي برنامج أوفيس، وممكن تدور فيها على اسم الأمر.",
    "en": "Help.",
    "plain": "المساعدة بتوريك مكان الأمر، وده أسرع من تدور في التبويبات.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "F1",
    "where": "Word, Excel, Access, Outlook"
   },
   {
    "ar": "Esc بيقفل القائمة أو يلغي العملية من غير تنفيذ.",
    "en": "Cancel / close the menu.",
    "plain": "الخروج من القائمة بيلغي العملية، ومش بيحفظ أي تغيير.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Esc",
    "where": "ويندوز — أي برنامج"
   },
   {
    "ar": "الكتابة باللمس: صوابعك على صف الوسط asdf (الشمال) وjkl; (اليمين)، والفهرسين على f وj.",
    "en": "Home row: a s d f — j k l ; with the index fingers on f and j.",
    "plain": "الكتابة باللمس بتبدأ من صف الوسط، والفهرسين هما نقطة الرجوع.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "لو مش لاقي العلامتين على f وj، حسّس عليهم بصوابعك"
   },
   {
    "ar": "الشفت بيبقى على Shift الشمال للحركات اليمين، وعلى Shift اليمين للحروف الشمال، عشان ماتتعبش.",
    "en": "Use the opposite-hand Shift key.",
    "plain": "استخدام الشفت المعاكس بيمنع تعب الإيد، وده اللي بيفرق في السرعة.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "اتمرن على a, s, q, z بـ Shift اليمين"
   },
   {
    "ar": "السرعة المفيدة للشغل من 30 لـ 40 كلمة في الدقيقة، وبتيجي بالتمرين اليومي مش بالحفظ.",
    "en": "30–40 words per minute is a useful office speed.",
    "plain": "السرعة بتيجي بالتمرين اليومي، والحفظ مش بيكفي.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "10 دقايق تمرين كل يوم"
   },
   {
    "ar": "ماتكتبش وانت بتبص على الكيبورد: بص على الشاشة، والغلط بيتصلح بعدين.",
    "en": "Do not look at the keyboard while typing.",
    "plain": "البص على الشاشة بيبني الذاكرة العضلية، وده اللي بيخلي السرعة تزيد.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "غطي صوابعك بورقة لو لازم"
   },
   {
    "ar": "المسافة بعد الفاصلة والنقطة: مسافة واحدة بعد الفاصلة، ومسافتين بعد النقطة في الكتابة القديمة وواحدة في الحديثة.",
    "en": "One space after a comma; one space after a full stop in modern writing.",
    "plain": "المسافة بعد علامة الترقيم قاعدة ثابتة، والغلط فيها بيلخبط القراءة.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "في Word: ملف > خيارات > تدقيق لضبط المسافات"
   },
   {
    "ar": "الحروف الكبيرة: أول الجملة، وأسماء الناس، والبلاد، والأيام، والشهور، واللغات، وI دايماً.",
    "en": "Capital letters: sentence start, names, countries, days, months, languages, and always I.",
    "plain": "الحروف الكبيرة قاعدة واضحة، وأي استثناء بيتحفظ.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "راجع النص بـ F7 قبل الإرسال"
   },
   {
    "ar": "الاختصارات في الكتابة الرسمية بتتكتب كاملة، والاختصار المسموح بس في الكلام العادي.",
    "en": "Formal writing: write do not, not don't.",
    "plain": "الاختصارات في الكتابة الرسمية بتتكتب كاملة، لأن الاختصار بيبان غير مهني.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "في الإيميل الرسمي: do not, cannot, I am"
   },
   {
    "ar": "المراجعة الأخيرة: اقرا النص بصوت عالي، وبعدين بالعكس كلمة كلمة، هتلاقي الأخطاء اللي عينك عدّتها.",
    "en": "Read it aloud, then read it backwards.",
    "plain": "القراءة بصوت عالي بتكشف الجمل المتكسرة، والمراجعة بالعكس بتكشف الأخطاء الصغيرة.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "Ctrl+F للكلمات المتكررة"
   },
   {
    "ar": "التمرين العملي: اكتب فقرة عشر أسطر عن يومك باستخدام 5 اختصارات من اللي فوق على الأقل.",
    "en": "Write ten lines about your day using at least five of these shortcuts.",
    "plain": "التمرين على اللي اتعلمته هو اللي بيثبته، والفقرة القصيرة كفاية للبداية.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "Word > مستند جديد"
   },
   {
    "ar": "قبل ما تبعت أي إيميل إنجليزي: تدقيق إملائي، وبعدين قراءة سريعة للاسم والمرفق.",
    "en": "Spell check, then check the name and the attachment.",
    "plain": "لما تلاقي حاجة مش فاهمة، اكتبها في قايمة وارجع لها بعدين، وده أسرع من الوقوف عندها.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "F7 ثم Ctrl+Enter"
   }
  ]
 },
 "access": {
  "basics": [
   {
    "ar": "قاعدة البيانات مجموعة بيانات منظمة في جداول مترابطة، بتتخزن في ملف واحد بامتداد .accdb.",
    "en": "A database is related data stored in one file: .accdb.",
    "plain": "قاعدة بيانات أكسس ملف واحد بامتداد accdb فيه الجداول والاستعلامات والنماذج والتقارير.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "File > New > Blank database"
   },
   {
    "ar": "الجدول (Table) هو المكان الوحيد اللي البيانات بتتخزن فيه فعلياً. كل حاجة تانية بتقرأ منه.",
    "en": "A table is where the data actually lives.",
    "plain": "كل البيانات بتتخزن في الجدول بس، والاستعلام والنموذج والتقرير بيقروا منه ومابيخزنوش.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "الاستعلام (Query) سؤال للبيانات بيرجع نتيجة، ومابيخزنش بيانات بنفسه.",
    "en": "A query asks a question of the data and returns a result set.",
    "plain": "الاستعلام سؤال بيتكتب مرة وبيشتغل كل مرة على البيانات الحالية، فمابيتخزنش نتيجة.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "النموذج (Form) شاشة لإدخال البيانات ومراجعتها، بيعرض صف واحد أو أكتر بشكل مريح.",
    "en": "A form is a screen for entering and reviewing records.",
    "plain": "النموذج بيخلي الإدخال أسهل، لأنك بتشوف حقول السجل الواحد في شاشة مرتبة مش في صف طويل.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "التقرير (Report) ورقة منسقة للطباعة أو التصدير، مش للكتابة فيها.",
    "en": "A report is a formatted page for printing or export.",
    "plain": "التقرير للطباعة والتوزيع، ولو حاولت تكتب فيه مش هيتحفظ.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "الماكرو (Macro) خطوات بتتنفذ بأمر واحد، والوحدة (Module) كود VBA للمهام المعقدة.",
    "en": "A macro runs a series of actions; a module holds VBA code.",
    "plain": "الماكرو للمهام البسيطة، والوحدة لما تحتاج كود VBA بتحكم كامل.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "السجل (Record) صف كامل في الجدول، والحقل (Field) عمود فيه.",
    "en": "A record is one row; a field is one column.",
    "plain": "السجل صف كامل عن حاجة واحدة، والحقل عمود فيه نوع واحد من البيانات.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "شاشة أكسس: شريط العنوان، الشريط السريع، التبويبات (File, Home, Create, External Data, Database Tools)، ولوحة التنقل.",
    "en": "Ribbon tabs: File, Home, Create, External Data, Database Tools.",
    "plain": "الشاشة فيها تبويبات ثابتة: إنشاء وإضافة بيانات خارجية وأدوات، ولوحة التنقل على الشمال.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "أي قاعدة بيانات مفتوحة > الشريط العلوي"
   },
   {
    "ar": "لوحة التنقل (Navigation Pane) على الشمال فيها كل الكائنات، ومجمعة حسب النوع.",
    "en": "The Navigation Pane lists every object, grouped by type.",
    "plain": "لوحة التنقل بتجمع الكائنات حسب النوع، فتلاقي الجداول مع بعض والاستعلامات مع بعض.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "F11 لإظهارها أو إخفائها"
   },
   {
    "ar": "تغيير شكل لوحة التنقل: من السهم الصغير في عنوانها تختار Object Type أو Tables and Related Views.",
    "en": "Change the pane grouping from the drop-down at its top.",
    "plain": "تغيير تجميع لوحة التنقل بيساعدك تلاقي الجداول المرتبطة ببعض في نفس المكان.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "لوحة التنقل > السهم بجانب All Access Objects"
   },
   {
    "ar": "عشان تفتح كائن: دبل كليك عليه في لوحة التنقل، أو كليك يمين > Open.",
    "en": "Double-click an object to open it.",
    "plain": "الدبل كليك بيفتح الكائن في وضعه العادي: الجدول بيفتح بيانات، والاستعلام بنتيجة.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Navigation Pane > double-click"
   },
   {
    "ar": "عشان تعدل تصميم كائن: كليك يمين > Design View، مش Open.",
    "en": "Right-click > Design View to change the design.",
    "plain": "عرض التصميم هو اللي بيغير الهيكل، والعرض العادي للبيانات بس.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Navigation Pane > right-click > Design View"
   },
   {
    "ar": "عشان تعمل قاعدة بيانات جديدة: File > New > Blank database، وتختار الاسم والمكان قبل Create.",
    "en": "File > New > Blank database.",
    "plain": "اسم القاعدة ومكانها بيتحددوا قبل الإنشاء، وتغييرهم بعد كده بيحتاج نسخة جديدة.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "File > New > Blank database > name > Create"
   },
   {
    "ar": "شريط الحالة تحت بيقولك إنت في أي عرض (Datasheet أو Design)، وعدد السجلات.",
    "en": "The status bar shows the current view and record count.",
    "plain": "شريط الحالة بيقولك انت في تصميم ولا بيانات، وده بيمنع التعديل بالغلط.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "أسفل نافذة أكسس"
   },
   {
    "ar": "Access مابيحفظش تلقائياً زي Word: لازم Ctrl+S بعد كل تعديل في التصميم.",
    "en": "Save the design with Ctrl+S; Access does not autosave design changes.",
    "plain": "أكسس مابيحفظش لوحده زي وورد، فأي تعديل في التصميم محتاج Ctrl+S.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Ctrl+S"
   },
   {
    "ar": "لو حاولت تقفل وفيه تغيير مش محفوظ، بيسألك Save؛ اختار Yes لو عايز تحتفظ بالتعديل.",
    "en": "Access asks to save unsaved design changes on close.",
    "plain": "لو قفلت من غير حفظ، التعديل بيروح، فاختار Save قبل الإغلاق.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "إغلاق النافذة > Save"
   },
   {
    "ar": "اسم الكائن بيتغير من لوحة التنقل: كليك يمين > Rename، أو F2.",
    "en": "Rename an object from the Navigation Pane.",
    "plain": "إعادة التسمية من لوحة التنقل أو F2، والكائنات اللي بتشاور عليه ممكن تتأثر.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Navigation Pane > right-click > Rename (F2)"
   },
   {
    "ar": "قبل ما تمسح كائن، شوف مين بيستخدمه: Tools > Object Dependencies في تبويب Database Tools.",
    "en": "Database Tools > Object Dependencies shows what uses an object.",
    "plain": "قبل مسح كائن، شوف الكائنات التانية اللي بتستخدمه، وإلا الاستعلامات هتتكسر.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Database Tools > Object Dependencies"
   },
   {
    "ar": "مسح كائن: كليك يمين > Delete، وبيسألك تأكيد، وممكن يتلغي لو الكائن مربوط بعلاقة.",
    "en": "Delete with right-click > Delete; a related object can block it.",
    "plain": "المسح بيحتاج تأكيد، والكائن المربوط بعلاقة ممكن يرفض المسح.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Navigation Pane > right-click > Delete"
   },
   {
    "ar": "عشان تنسخ كائن: Ctrl+C وCtrl+V في لوحة التنقل، وبيسألك عن الاسم الجديد.",
    "en": "Copy and paste an object in the Navigation Pane.",
    "plain": "النسخ بيسألك عن اسم جديد، وممكن تنسخ الهيكل بس من غير البيانات.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Ctrl+C ثم Ctrl+V"
   },
   {
    "ar": "البحث عن كائن بالاسم: صندوق البحث فوق لوحة التنقل.",
    "en": "Type in the search box above the Navigation Pane.",
    "plain": "صندوق البحث بيلاقي الكائن بالاسم، وده أسرع من تنزل في القايمة.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Navigation Pane > Search box"
   },
   {
    "ar": "التبويب Create فيه كل أوامر الإنشاء: Table, Table Design, Query Design, Form, Report, Macro, Module.",
    "en": "The Create tab holds every New Object command.",
    "plain": "تبويب الإنشاء فيه كل أنواع الكائنات، ومنه تبدأ أي حاجة جديدة.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Create tab"
   },
   {
    "ar": "التبويب External Data للاستيراد والربط والتصدير، ومكانه ثابت في كل الإصدارات الحديثة.",
    "en": "External Data tab: import, link, export.",
    "plain": "الاستيراد والربط والتصدير كلهم في تبويب البيانات الخارجية.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "External Data tab"
   },
   {
    "ar": "التبويب Database Tools فيه Relationships وCompact and Repair وObject Dependencies.",
    "en": "Database Tools tab: Relationships, Compact and Repair.",
    "plain": "أدوات القاعدة فيها العلاقات والضغط والإصلاح وتبعية الكائنات.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Database Tools tab"
   },
   {
    "ar": "زر Tell me (أو Alt+Q) بيدور على أي أمر في البرنامج من غير ما تدور في التبويبات.",
    "en": "Tell me finds any command by name.",
    "plain": "Tell me بيدور على الأمر بالاسم، وده أسرع من تدور في التبويبات.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Alt+Q"
   },
   {
    "ar": "لو ضغطت Alt مرة واحدة، بيظهر مفاتيح التبويبات (KeyTips) على الشريط، وبعدها حرف التبويب.",
    "en": "Press Alt to show KeyTips on the ribbon.",
    "plain": "مفاتيح التبويبات بتظهر بالضغط على Alt، وبعدها حرف التبويب.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Alt ثم حرف التبويب"
   },
   {
    "ar": "الملف .accde نسخة مقفولة من التطبيق: بيشتغل ومابيتعدلش تصميمه.",
    "en": ".accde is a locked-down copy for users.",
    "plain": "ملف accde بيحمي التصميم، بس مابيتعدلش، فخليه للنسخة اللي بتتوزع.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "الملف .accdb بيجمع كل الكائنات، والجداول المترابطة (Linked) بتفضل في ملف تاني.",
    "en": ".accdb holds the objects; linked tables stay in another file.",
    "plain": "الجداول المترابطة بتفضل في ملف تاني، والقاعدة بتشاور عليها.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "عشان تعمل نسخة احتياطية: File > Save As > Save Database As > Back Up Database، وبتحط التاريخ في الاسم.",
    "en": "File > Save As > Back Up Database.",
    "plain": "النسخة الاحتياطية باسم فيه التاريخ بتخليك ترجع لو حصل تلف.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "File > Save As > Back Up Database"
   },
   {
    "ar": "Compact and Repair بيصغّر الملف ويصلح التلف البسيط؛ اعملها بعد مسح كتير من السجلات.",
    "en": "Compact and Repair shrinks and repairs the file.",
    "plain": "الضغط والإصلاح بيصغّر الملف وبيصلح التلف البسيط، والأفضل بعد مسح سجلات كتير.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "File > Info > Compact & Repair Database"
   },
   {
    "ar": "عشان تشتغل على ملف حد تاني: File > Open > Browse، واختار الملف؛ ولو مقفول بيفتح للقراءة بس.",
    "en": "File > Open to work on another database file.",
    "plain": "لو الملف مقفول بحد تاني، بيفتح للقراءة بس، وده بيحمي من التعارض.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "File > Open > Browse"
   },
   {
    "ar": "خيارات القاعدة: File > Options، وفيها سلوك لوحة التنقل ووضع التحرير والتحقق.",
    "en": "File > Options changes how the database behaves.",
    "plain": "خيارات القاعدة بتتحكم في سلوك البرنامج مع الملف ده، مش في كل الملفات.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "File > Options"
   },
   {
    "ar": "Trust Center بيمنع الماكرو في ملف جاي من نت؛ لو الملف بتاعك، ضيف مكانه في Trusted Locations.",
    "en": "Trust Center controls macros in downloaded files.",
    "plain": "مركز الثقة بيمنع الماكرو من ملف جاي من نت، والمكان الموثوق بيسمح بالتشغيل.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "File > Options > Trust Center > Trust Center Settings"
   },
   {
    "ar": "مفتاح قاعدة البيانات (Database Key) بيشفر الملف، وبيتظبط من File > Info > Encrypt with Password.",
    "en": "Encrypt with Password protects the whole file.",
    "plain": "التشفير بكلمة سر بيحمي الملف، ولو نسيتها مفيش استرجاع.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "File > Info > Encrypt with Password"
   },
   {
    "ar": "عشان تقسّم القاعدة: Database Tools > Move Data > Access Database، فيبقى فيه ملف بيانات وملف واجهة.",
    "en": "Split a database into data and front end.",
    "plain": "تقسيم القاعدة بيحط البيانات في ملف والواجهة في ملف تاني، فالتحديث يبقى أسهل.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Database Tools > Move Data > Access Database"
   },
   {
    "ar": "الكائن اللي بيبدأ بحرف A أو رقم في لوحة التنقل بيترتب قبله في القائمة، فسمّي بالعربي أو الإنجليزي بترتيب مفهوم.",
    "en": "Objects are listed alphabetically; name them so the order makes sense.",
    "plain": "أسماء الكائنات بترتب أبجدياً، فسمّيها بترتيب يسهل تلاقيه.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "عشان تطبع مخطط العلاقات: Relationships > Database Tools > Relationship Report.",
    "en": "Database Tools > Relationship Report.",
    "plain": "تقرير العلاقات بيطبع مخطط العلاقات، وده أنفع للمراجعة على ورق.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Database Tools > Relationships > Relationship Report"
   },
   {
    "ar": "كل الكائنات بتتفتح في نوافذ تاب (Tabbed Documents)، وممكن تخليها نوافذ عائمة من File > Options > Current Database.",
    "en": "Objects open in tabs by default.",
    "plain": "النوافذ التاب بتخلي كل كائن في تبويب، والنوافذ العائمة بتخليك تشوف أكتر من كائن.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "File > Options > Current Database > Document Window Options"
   },
   {
    "ar": "فيه نوعين من الجداول: محلي (في نفس الملف) ومربوط (Linked) بيشاور على جدول في ملف تاني أو سيرفر.",
    "en": "Local tables live in the file; linked tables point elsewhere.",
    "plain": "الجدول المربوط بيشاور على مصدر خارجي، والتعديل فيه بيأثر على المصدر.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "عشان تحدد نوع الحقل في وضع التصميم: من عمود Data Type، وبتظهر قائمة أنواع جاهزة.",
    "en": "Pick the field type from the Data Type column.",
    "plain": "نوع الحقل هو اللي بيحدد إيه اللي ينفع يتخزن، فاختاره قبل الإدخال.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Table Design > Data Type"
   },
   {
    "ar": "Access مابيسمحش بمسافات زيادة في أسماء الحقول لو عايز تستخدمها في تعبيرات؛ استخدم _ بدل المسافة.",
    "en": "Avoid spaces in field names used in expressions.",
    "plain": "المسافات في أسماء الحقول بتصعّب التعبيرات، فاستخدم شرطة سفلية.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "البيانات في أكسس بتتحفظ أول ما تسيب السجل (Record)، مش لما تضغط Save.",
    "en": "Record data is saved when you leave the record, not with Save.",
    "plain": "السجل بيتحفظ أول ما تسيبه، فمش محتاج زر حفظ للبيانات.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "لو غلطت في سجل وانت بتكتب، Esc مرة واحدة بترجع الحقل، ومرتين بترجع السجل كله.",
    "en": "Esc reverts the field; Esc twice reverts the whole record.",
    "plain": "Esc مرة بترجع الحقل، ومرتين بترجع السجل كله قبل الحفظ.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "في ورقة البيانات أو النموذج"
   },
   {
    "ar": "مؤشر السجل في ورقة البيانات على الشمال: مثلث صغير معناه السجل الحالي، ونجمة معناها سجل جديد.",
    "en": "The record selector shows the current record or a new one.",
    "plain": "المثلث بيقولك السجل الحالي، والنجمة معناها سجل جديد لسه مكتوبش.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "عشان تشوف عدد السجلات: آخر ورقة البيانات فيه مربع Record، أو شريط الحالة.",
    "en": "The record navigation box shows the count.",
    "plain": "مربع السجل في آخر الشريط بيقولك عدد السجلات وانت في أنهي سجل.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "أسفل ورقة البيانات > 1 of 120"
   },
   {
    "ar": "عشان تنسخ سجل كامل: حدد السجل من مربع الاختيار على الشمال، Ctrl+C، وبعدها Paste.",
    "en": "Select the row, copy, paste to duplicate a record.",
    "plain": "نسخ السجل من مربع الاختيار بياخد الصف كله، وبعدها تلزقه كسجل جديد.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Record selector > Ctrl+C > Ctrl+V"
   },
   {
    "ar": "الفرز في ورقة البيانات: كليك يمين على العمود > Sort A to Z أو Sort Z to A.",
    "en": "Right-click a column to sort it.",
    "plain": "الفرز من كليك يمين بيمشي على العمود اللي انت واقف عليه.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Datasheet > right-click column > Sort A to Z"
   },
   {
    "ar": "التصفية في ورقة البيانات: كليك يمين على القيمة > Filter by Selection، أو Filter by Form للشروط المركبة.",
    "en": "Filter by Selection, or Filter by Form for combined conditions.",
    "plain": "التصفية بالاختيار بتاخد القيمة من البيانات نفسها، وبدون كتابة شرط.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Home > Sort & Filter > Filter by Selection"
   },
   {
    "ar": "عشان تلغي التصفية: Home > Sort & Filter > Toggle Filter، أو Remove Filter/Sort.",
    "en": "Home > Sort & Filter > Toggle Filter.",
    "plain": "إلغاء التصفية بيرجع كل السجلات، والفلتر مش بيمسح حاجة.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Home > Sort & Filter"
   },
   {
    "ar": "عشان تغير عرض العمود: اسحب حد العمود، أو كليك يمين > Field Width.",
    "en": "Drag the column edge or use Field Width.",
    "plain": "عرض العمود بيتغير بالسحب، وده بيأثر على الشكل مش على البيانات.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Datasheet > right-click column > Field Width"
   },
   {
    "ar": "عشان تخفي عمود: كليك يمين > Hide Fields، ولإرجاعه كليك يمين > Unhide Fields.",
    "en": "Hide and unhide columns from the right-click menu.",
    "plain": "إخفاء الأعمدة بيسهل القراءة، والبيانات لسه موجودة وبتظهر بـ Unhide.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Datasheet > right-click column > Hide Fields"
   },
   {
    "ar": "تجميد عمود عشان يفضل ظاهر وانت بتسكرول: كليك يمين > Freeze Fields.",
    "en": "Freeze a column so it stays visible.",
    "plain": "تجميد العمود بيخليه ظاهر وانت بتسكرول، وده مفيد في الجداول العريضة.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Datasheet > right-click column > Freeze Fields"
   },
   {
    "ar": "الورقة البياناتية (Datasheet) بتعرض البيانات في صفوف وأعمدة، وده أسرع عرض للإدخال الجماعي.",
    "en": "Datasheet view shows rows and columns for fast entry.",
    "plain": "ورقة البيانات أسرع عرض للإدخال الجماعي، لكن النموذج أنفع لسجل واحد.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "عشان تضيف حقل جديد من ورقة البيانات: كليك يمين على رأس العمود > Insert Field، وبعدين سميه.",
    "en": "Right-click a column header > Insert Field.",
    "plain": "الحقل الجديد بيتضاف من ورقة البيانات، وبعدها تسميه وتختار نوعه.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Datasheet > right-click header > Insert Field"
   },
   {
    "ar": "إجمالي سريع في ورقة البيانات: Home > Records > Totals، وبعدها تختار Sum أو Count من صف Total تحت.",
    "en": "Home > Records > Totals adds a totals row.",
    "plain": "صف الإجمالي بيحسب من غير استعلام، وده سريع للمجاميع البسيطة.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Home > Records > Totals"
   },
   {
    "ar": "عشان تصدّر الجدول لإكسل: External Data > Export > Excel، وتختار اسم الملف وتحدد Save export steps لو بتكررها.",
    "en": "External Data > Export > Excel.",
    "plain": "التصدير لإكسل بيعمل ملف خارجي، وحفظ خطوات التصدير بيسهل التكرار.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "External Data > Export > Excel"
   },
   {
    "ar": "لو ظهر جدول اسمه Paste Errors أو Import Errors، ده معناه إن فيه صفوف فشلت في الاستيراد ومحتاجة مراجعة.",
    "en": "A Paste Errors or Import Errors table holds rows that failed.",
    "plain": "جدول الأخطاء بيجمع الصفوف اللي فشلت، فراجعه قبل ما تمسحه.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   }
  ],
  "tables": [
   {
    "ar": "عشان تعمل جدول جديد: Create > Table، بيفتح ورقة بيانات فاضية باسم Table1، وبعدين Ctrl+S وتسميه.",
    "en": "Create > Table opens an empty datasheet named Table1.",
    "plain": "الجدول الجديد بيتعمل من تبويب الإنشاء، وبعد التسمية بيبقى كائن دائم.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Create > Table > Ctrl+S > اسم الجدول"
   },
   {
    "ar": "عشان تحدد أنواع الحقول من الأول: Create > Table Design، بتكتب اسم الحقل وتختار نوعه قبل أي بيانات.",
    "en": "Create > Table Design sets the fields before any data.",
    "plain": "تصميم الجدول من الأول بيوفر تعديل الأنواع بعد ما البيانات تتخزن.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Create > Table Design"
   },
   {
    "ar": "في وضع التصميم: عمود Field Name للاسم، وعمود Data Type للنوع، وعمود Description لشرح يظهر في شريط الحالة.",
    "en": "Design view columns: Field Name, Data Type, Description.",
    "plain": "عمود الوصف بيظهر في شريط الحالة، فبيفكرك الحقل معناه إيه.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Table Design > الأعمدة الثلاثة"
   },
   {
    "ar": "خصائص الحقل بتتظبط في اللوحة اللي تحت (Field Properties)، وبتختلف حسب النوع المختار.",
    "en": "Field properties appear in the lower pane.",
    "plain": "خصائص الحقل بتختلف حسب النوع، فمش كل خاصية متاحة لكل حقل.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Table Design > Field Properties (تحت)"
   },
   {
    "ar": "عشان تضيف حقل في النص: علم على الصف > Design tab > Insert Rows.",
    "en": "Insert Rows adds a field above the selected row.",
    "plain": "إدراج صف بيضيف حقل جديد، والترتيب بيتحدد بالسحب.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Table Design > Design > Insert Rows"
   },
   {
    "ar": "عشان تمسح حقل: علم على الصف > Design > Delete Rows، وبيسألك تأكيد لأن البيانات بتتمسح معاه.",
    "en": "Delete Rows removes the field and its data.",
    "plain": "مسح الحقل بيمسح بياناته، فخد نسخة قبل المسح.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Table Design > Design > Delete Rows"
   },
   {
    "ar": "عشان ترتب الحقول: حدد الصف واسحبه من مربع الاختيار على الشمال لفوق أو تحت.",
    "en": "Drag a row by its selector to reorder fields.",
    "plain": "ترتيب الحقول بالسحب بيأثر على شكل الإدخال، مش على البيانات.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Table Design > سحب صف الحقل"
   },
   {
    "ar": "Short Text للنص لحد 255 حرف: أسماء، أرقام تليفون، أكواد.",
    "en": "Short Text: up to 255 characters.",
    "plain": "النص القصير لحد 255 حرف، وأرقام التليفون والأكواد بتتحط فيه.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Short Text"
   },
   {
    "ar": "Long Text للنص الطويل: ملاحظات، وصف، عنوان طويل — أكتر من 255 حرف.",
    "en": "Long Text: longer than 255 characters.",
    "plain": "النص الطويل للملاحظات والوصف، وبيفتح نافذة كتابة أوسع.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Long Text"
   },
   {
    "ar": "Number للأرقام اللي هتتحسب: كميات، أعمار، درجات. مش لأرقام التليفون.",
    "en": "Number: numeric values you calculate with.",
    "plain": "الأرقام اللي هتتحسب بتتخزن Number، وأرقام التليفون لأ.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Number"
   },
   {
    "ar": "Currency للفلوس: بياخد 4 أرقام عشرية وبيمنع أخطاء التقريب في الحسابات المالية.",
    "en": "Currency: money with 4 decimals and no rounding drift.",
    "plain": "العملة بتمنع أخطاء التقريب في الحسابات المالية، وبتظهر بعلامة العملة.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Currency"
   },
   {
    "ar": "Date/Time للتواريخ والأوقات، وبيدعم الحساب بين تاريخين.",
    "en": "Date/Time: dates and times.",
    "plain": "التاريخ والوقت بيدعموا الحساب بين تاريخين، زي المدة أو العمر.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Date/Time"
   },
   {
    "ar": "Yes/No للحاجة اللي ليها قيمتين بس: حاضر/غايب، مدفوع/مش مدفوع.",
    "en": "Yes/No: two states only.",
    "plain": "نعم/لا للحاجات اللي ليها قيمتين، وبيفيد في الفلترة السريعة.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Yes/No"
   },
   {
    "ar": "AutoNumber رقم بيتولد تلقائياً ومابيتكررش، وبيستخدم غالباً كمفتاح أساسي.",
    "en": "AutoNumber: a unique number generated automatically.",
    "plain": "الترقيم التلقائي بيتولد لوحده ومابيتكررش، فبيبقى مفتاح أساسي مريح.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > AutoNumber"
   },
   {
    "ar": "Attachment لتخزين ملفات جوّا السجل نفسه: صور، PDF، مستندات، وأكتر من ملف في نفس الحقل.",
    "en": "Attachment: store files inside the record.",
    "plain": "المرفقات بتتخزن جوه السجل، والملف بيبقى في القاعدة مش في مكان تاني.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Attachment"
   },
   {
    "ar": "Hyperlink لتخزين عنوان موقع أو إيميل كرابط بيفتح بالضغط عليه.",
    "en": "Hyperlink: a clickable address.",
    "plain": "الرابط بيخزن عنوان ويفتحه بالضغط، زي موقع أو إيميل.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Hyperlink"
   },
   {
    "ar": "Calculated حقل بيحسب نفسه من حقول تانية بنفس الجدول، زي الإجمالي = السعر × الكمية.",
    "en": "Calculated: a field computed from other fields.",
    "plain": "الحقل المحسوب بيحسب من حقول نفس الجدول، ومابيتخزنش القيمة.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Calculated"
   },
   {
    "ar": "Lookup Wizard بيخلي الحقل يختار من قائمة، وبيعمل علاقة بجدول تاني في نفس الوقت.",
    "en": "Lookup Wizard makes the field pick from a list.",
    "plain": "معالج البحث بيعمل قائمة اختيار، وبيعمل علاقة بالجدول اللي فيه القيم.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Lookup Wizard"
   },
   {
    "ar": "OLE Object قديم لتخزين صور ومستندات، والأنسب دلوقتي Attachment.",
    "en": "OLE Object is the older way; use Attachment.",
    "plain": "كائن OLE قديم، والمرفقات أنسب لتخزين الملفات.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > OLE Object"
   },
   {
    "ar": "حجم حقل الرقم بيتحدد من Field Size: Byte، Integer، Long Integer، Single، Double، Decimal.",
    "en": "Field Size decides the range of a Number field.",
    "plain": "حجم الرقم بيحدد أكبر قيمة ممكنة، واختيار صغير بيوفر مساحة.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Field Size"
   },
   {
    "ar": "Byte من 0 لـ 255، وInteger من -32,768 لـ 32,767، وLong Integer لحد حوالي 2.1 مليار.",
    "en": "Byte 0-255 · Integer ±32,767 · Long Integer ±2.1 billion.",
    "plain": "لو اخترت Byte ومحتاج رقم أكبر، Access هيرفض الإدخال، فكبر الحجم.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "لو الرقم أكبر من الحد، Access بيرفض الإدخال وبيقولك القيمة خارج النطاق؛ كبّر Field Size لـ Long Integer أو Double.",
    "en": "A value outside the field size is rejected.",
    "plain": "رسالة خارج النطاق معناها إن الحجم صغير على القيمة، كبّره.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Field Size > Long Integer"
   },
   {
    "ar": "حقل النص: Field Size بيحدد أقصى عدد حروف؛ خليه مناسب مش 255 على طول.",
    "en": "Short Text Field Size caps the characters stored.",
    "plain": "حجم النص بيحدد أقصى عدد حروف، و255 على طول بيهدر مساحة.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Field Size (Short Text)"
   },
   {
    "ar": "تنسيق التاريخ: Format = Short Date يعرض 5/12/2026، أو تختار Long Date.",
    "en": "Format controls how a date displays.",
    "plain": "تنسيق التاريخ بيغير العرض بس، والقيمة متخزنة كتاريخ حقيقي.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Format > Short Date"
   },
   {
    "ar": "تنسيق مخصص للتاريخ: yyyy-mm-dd بيرتب صح وبيوافق المعايير الدولية.",
    "en": "Custom date format: yyyy-mm-dd.",
    "plain": "التنسيق yyyy-mm-dd بيرتب صح وبيوافق المعايير، وده أنفع في التقارير.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Format > yyyy-mm-dd"
   },
   {
    "ar": "تنسيق الفلوس: Format = Currency، وDecimal Places = 2.",
    "en": "Currency format with two decimals.",
    "plain": "تنسيق العملة مع منزلتين بيظهر المبلغ زي الفواتير.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Format > Currency"
   },
   {
    "ar": "تنسيق النسبة: Format = Percent، وبتحط الرقم 0.15 فيظهر 15%.",
    "en": "Percent format shows 0.15 as 15%.",
    "plain": "النسبة بتتخزن كسر، فـ 0.15 بيظهر 15%، وده اللي بيلخبط الناس.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Format > Percent"
   },
   {
    "ar": "تنسيق رقم بمنزلتين: Format = Fixed وDecimal Places = 2.",
    "en": "Fixed format with two decimals.",
    "plain": "الرقم بمنزلتين بيتحكم في عدد الخانات العشرية المعروضة.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Format > Fixed"
   },
   {
    "ar": "Input Mask بتفرض شكل الإدخال، زي 00000 لخمس أرقام بس.",
    "en": "An input mask forces a pattern.",
    "plain": "قناع الإدخال بيفرض الشكل، فمحدش يقدر يكتب حروف في خانة أرقام.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Input Mask"
   },
   {
    "ar": "عشان تعمل قناع إدخال جاهز: اضغط النقط الثلاثة جنب Input Mask واختار من المعالج.",
    "en": "The Input Mask Wizard offers ready patterns.",
    "plain": "المعالج بيبني القناع بدل ما تحفظ الرموز، وده أسهل للأرقام والتواريخ.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Input Mask > ..."
   },
   {
    "ar": "رموز قناع الإدخال: 0 رقم لازم، 9 رقم اختياري، L حرف لازم، ? حرف اختياري، > يحول لحروف كبيرة.",
    "en": "Mask symbols: 0 required digit, 9 optional digit, L required letter, > uppercase.",
    "plain": "الرموز بتحدد الحرف لازم ولا اختياري، وشكل الإدخال كله.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "Caption بيغير الاسم اللي بيظهر في النماذج والتقارير من غير ما تغير اسم الحقل نفسه.",
    "en": "Caption changes the label shown, not the field name.",
    "plain": "التسمية التوضيحية بتغير الاسم الظاهر، واسم الحقل نفسه بيفضل زي ما هو.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Caption"
   },
   {
    "ar": "Default Value بيحط قيمة جاهزة في السجل الجديد، زي =\"Cairo\" أو =Date().",
    "en": "Default Value fills a new record.",
    "plain": "القيمة الافتراضية بتوفر كتابة متكررة، زي المدينة أو تاريخ النهاردة.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Default Value"
   },
   {
    "ar": "Validation Rule بيحدد الشروط المقبولة، زي >0 أو <=100.",
    "en": "Validation Rule restricts accepted values.",
    "plain": "قاعدة التحقق بتمنع القيم الغلط من الأول، وده أنضف من التصحيح بعدين.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Field Properties > Validation Rule"
   },
   {
    "ar": "Validation Text هي الرسالة اللي بتظهر للمستخدم لما يخالف القاعدة، فاكتبها بالعربي المفهوم.",
    "en": "Validation Text is the message the user sees.",
    "plain": "رسالة الخطأ بتتكتب بلغة المستخدم، وإلا مش هيفهم إيه المطلوب.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Field Properties > Validation Text"
   },
   {
    "ar": "قاعدة نطاق: >=0 And <=100 بتقبل من صفر لمية بس.",
    "en": "Range rule: >=0 And <=100.",
    "plain": "القاعدة بتحط حد أدنى وأعلى، والقيم برة النطاق بتترفض.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Validation Rule"
   },
   {
    "ar": "قاعدة نص: Like \"A*\" بتقبل اللي بيبدأ بحرف A.",
    "en": "Text rule: Like \"A*\".",
    "plain": "القاعدة بتمنع أي نص مش بيبدأ بالحرف المطلوب.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3"
   },
   {
    "ar": "قاعدة اختيار: In(\"مدفوع\";\"غير مدفوع\") بتقبل القيمتين دول بس.",
    "en": "In(\"Paid\";\"Unpaid\") limits the choices.",
    "plain": "القاعدة بتحصر الاختيار في قيم محددة، وده بيمنع الأخطاء الإملائية.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3"
   },
   {
    "ar": "قاعدة تاريخ: <=Date() بتمنع أي تاريخ في المستقبل.",
    "en": "<=Date() blocks future dates.",
    "plain": "القاعدة بتمنع التواريخ المستقبلية، زي تاريخ الميلاد أو التسليم.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Validation Rule"
   },
   {
    "ar": "لو الحقل مسموح يكون فاضي: Is Null Or >0.",
    "en": "Allow empty: Is Null Or >0.",
    "plain": "السماح بالفراغ مع شرط بيمنع الحقل الفاضي من إنه يبقى إدخال غلط.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3"
   },
   {
    "ar": "Required = Yes بيمنع حفظ السجل من غير قيمة في الحقل.",
    "en": "Required = Yes forbids an empty field.",
    "plain": "الحقل المطلوب لازم يتكتب، وإلا السجل مش بيتحفظ.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Field Properties > Required"
   },
   {
    "ar": "Allow Zero Length بيسمح بسلسلة فاضية \"\" في حقل النص، وده مختلف عن Null.",
    "en": "Allow Zero Length allows an empty string, which is not Null.",
    "plain": "السلسلة الفاضية مش زي Null، والفرق بيفرق في الاستعلامات.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Field Properties > Allow Zero Length"
   },
   {
    "ar": "Indexed = Yes (Duplicates OK) بيسرّع البحث والفرز، وYes (No Duplicates) بيمنع التكرار.",
    "en": "Indexed speeds search; No Duplicates blocks repeats.",
    "plain": "الفهرس بيسرّع البحث، ومنع التكرار بيمنع تسجيل نفس الحاجة مرتين.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Field Properties > Indexed"
   },
   {
    "ar": "المفتاح الأساسي: علم على الحقل > Design tab > Primary Key، وبتظهر علامة مفتاح جنبه.",
    "en": "Design > Primary Key marks the key field.",
    "plain": "المفتاح الأساسي بيعرّف السجل بشكل وحيد، وبيمنع التكرار.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Table Design > Design > Primary Key"
   },
   {
    "ar": "المفتاح الأساسي بيمنع التكرار وبيعرف كل سجل بشكل وحيد، ومابيقبلش Null.",
    "en": "The primary key is unique and never Null.",
    "plain": "المفتاح الأساسي مابيقبلش فراغ، وده اللي بيخلي كل سجل معروف.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3"
   },
   {
    "ar": "مفتاح مركب من أكتر من حقل: علم على الصفين بـ Ctrl وبعدها Primary Key.",
    "en": "Ctrl+click rows, then Primary Key, for a composite key.",
    "plain": "المفتاح المركب من أكتر من حقل، زي رقم الطالب مع رقم المادة.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Table Design > Design > Primary Key"
   },
   {
    "ar": "لو الجدول فيه بيانات مكررة، Access بيرفض تحويل الحقل لمفتاح أساسي ويقولك يعمل Compact and Repair الأول.",
    "en": "Duplicates block setting a primary key; compact first.",
    "plain": "لو فيه تكرار، Access بيرفض المفتاح، والضغط والإصلاح بيساعد في الحالة دي.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "File > Info > Compact & Repair Database"
   },
   {
    "ar": "AutoNumber أسهل مفتاح أساسي: بياخد رقم جديد لكل سجل لوحده.",
    "en": "AutoNumber is the simplest primary key.",
    "plain": "الترقيم التلقائي أسهل مفتاح، لأنك مش محتاج تدخل قيمة.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Data Type > AutoNumber"
   },
   {
    "ar": "الفهرس (Index) جدول مساعد بيرتب القيم، فالبحث بيبقى أسرع في الجداول الكبيرة.",
    "en": "An index speeds up searching large tables.",
    "plain": "الفهرس بيسرّع البحث في الجداول الكبيرة، وبيبطّأ الإدخال شوية.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3"
   },
   {
    "ar": "عشان تشوف الفهارس: Design tab > Indexes، وبتظهر كل الفهارس وأسماؤها.",
    "en": "Design > Indexes lists the indexes.",
    "plain": "شاشة الفهارس بتوريك الفهارس الموجودة، فتتأكد إن حقل البحث مفهرس.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Table Design > Design > Indexes"
   },
   {
    "ar": "العلاقة بين جدولين بتحتاج عمود مشترك، والمفتاح الأجنبي (Foreign Key) هو العمود اللي بيشاور على المفتاح الأساسي في الجدول التاني.",
    "en": "A foreign key points at the other table's primary key.",
    "plain": "المفتاح الأجنبي بيربط الجدولين، وده أساس العلاقات في أكسس.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3"
   },
   {
    "ar": "لو الجدول كبير جداً في الحقول، قسّمه: بيانات الطالب في جدول، وبيانات الاتصال في جدول تاني مرتبط بيه.",
    "en": "Split very wide tables into related ones.",
    "plain": "تقسيم الجدول بيقلل التكرار، وكل جزء بيتكرر فيه بس اللي محتاج.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3"
   },
   {
    "ar": "عشان تحول جدول موجود لتصميم: كليك يمين على الجدول > Design View.",
    "en": "Right-click the table > Design View.",
    "plain": "عرض التصميم هو اللي بيغير الهيكل، والبيانات بتفضل موجودة.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Navigation Pane > right-click table > Design View"
   },
   {
    "ar": "لو غيرت نوع الحقل، Access بيحذرك إن البيانات ممكن تتفقد؛ خد نسخة احتياطية قبل التغيير في جدول فيه بيانات حقيقية.",
    "en": "Changing a field type can lose data; back up first.",
    "plain": "تغيير النوع ممكن يضيع بيانات، فالنسخة الاحتياطية قبل التغيير ضرورية.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "File > Save As > Back Up Database"
   },
   {
    "ar": "عشان تنسخ هيكل جدول من غير بيانات: Ctrl+C على الجدول، Ctrl+V، واختار Structure Only.",
    "en": "Paste Table As > Structure Only.",
    "plain": "نسخ الهيكل بس بيفيد لما عايز جدول جديد بنفس الحقول من غير بيانات.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Ctrl+C > Ctrl+V > Structure Only"
   },
   {
    "ar": "Paste Table As فيه تلات اختيارات: الهيكل بس، الهيكل والبيانات، أو الإضافة لجدول موجود.",
    "en": "Paste Table As: structure, structure and data, or append.",
    "plain": "الاختيارات التلاتة بتحدد إذا كنت بتنسخ الهيكل أو البيانات أو تضيف لجدول موجود.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "خصائص الجدول نفسه (مش الحقل): Design tab > Property Sheet، وفيها Validation Rule على مستوى الجدول وOrder By.",
    "en": "Table properties hold a table-level validation rule.",
    "plain": "خصائص الجدول بتتحكم في التحقق على مستوى السجل، وترتيب الفتح.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Table Design > Property Sheet (F4)"
   },
   {
    "ar": "حقل Attachment: في ورقة البيانات بتبان خانة فيها عدد الملفات، ودبل كليك بتفتح نافذة الإضافة.",
    "en": "Double-click an Attachment field to add files.",
    "plain": "المرفقات بتتضاف من نافذة مستقلة، وبتشوف عدد الملفات في الخانة.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Datasheet > Attachment field > double-click"
   },
   {
    "ar": "حقل Yes/No بيظهر مربع اختيار، وتقدر تغير شكله من Display Control لـ Text Box أو Combo Box.",
    "en": "Display Control changes how Yes/No looks.",
    "plain": "حقل نعم/لا ممكن يظهر كمربع أو كقائمة، حسب اللي أنسب للشاشة.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Lookup > Display Control"
   },
   {
    "ar": "حقل Calculated: اختار Calculated، وبعدها اكتب التعبير في Expression، زي [Price]*[Qty].",
    "en": "Calculated field: set the Expression property.",
    "plain": "التعبير في الحقل المحسوب بيستخدم أسماء الحقول بين أقواس مربعة.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Calculated > Expression"
   },
   {
    "ar": "Expression Builder بيساعدك تختار الحقول والدوال بدل ما تكتبها، وبيتفتح من زر ... جنب Expression.",
    "en": "Expression Builder helps you write expressions.",
    "plain": "باني التعبير بيساعدك تختار الحقل أو الدالة، وبيقلل الأخطاء.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Expression > ... (Expression Builder)"
   },
   {
    "ar": "لو هتحسب في الاستعلام بدل الجدول، الحساب بيبقى وقت التشغيل ومابيتخزنش — وده أفضل لو الأرقام بتتغير.",
    "en": "Calculating in a query avoids stored results.",
    "plain": "الحساب في الاستعلام بيتم وقت التشغيل، فبيتحدث لو الأرقام اتغيرت.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "أسماء الحقول: بلاش مسافات وبلاش كلمات محجوزة زي Date أو Name أو Value.",
    "en": "Avoid spaces and reserved words in field names.",
    "plain": "أسماء الحقول المحجوزة بتعمل أخطاء في التعبيرات، فتجنبها.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "لو لازم مسافة، استخدم [الاسم بين أقواس مربعة] في التعبيرات.",
    "en": "Wrap names with spaces in square brackets in expressions.",
    "plain": "الأقواس المربعة بتخلي الاسم بمسافة يشتغل في التعبير.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "عشان تدوّر وتستبدل في البيانات: Ctrl+H، وبتقدر تستبدل في الحقل الحالي أو في الجدول كله.",
    "en": "Ctrl+H opens Find and Replace.",
    "plain": "البحث والاستبدال بيشتغل في الحقل أو الجدول كله، فخد بالك من النطاق.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Home > Find > Replace"
   },
   {
    "ar": "عشان تعمل جدول من قالب جاهز: Create > Table Templates، وفيه Comments وContacts وIssues وTasks.",
    "en": "Create > Table Templates offers ready tables.",
    "plain": "القوالب بتوفر بداية جاهزة، وبتعدل عليها بدل ما تبدأ من الصفر.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Create > Table Templates"
   },
   {
    "ar": "عشان تستورد جدول من إكسل: External Data > New Data Source > From File > Excel، وتحدد الورقة والصف الأول كعناوين.",
    "en": "External Data > From File > Excel imports a sheet.",
    "plain": "الاستيراد من إكسل بيسألك عن الورقة والصف الأول، وده اللي بيحدد العناوين.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "External Data > New Data Source > From File > Excel"
   },
   {
    "ar": "في معالج الاستيراد: First Row Contains Column Headings بيخلي الصف الأول أسماء حقول.",
    "en": "Tick First Row Contains Column Headings when the sheet has headers.",
    "plain": "لو الصف الأول مش عناوين، مافيش علامة، وأكسس هيسمي الحقول حقل1 وحقل2.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "الاستيراد بيعمل نسخة من البيانات؛ لو عايز البيانات تفضل مربوطة بالملف الأصلي اختار Link بدل Import.",
    "en": "Import copies the data; Link keeps it live.",
    "plain": "الاستيراد بيعمل نسخة، والربط بيخلي البيانات تفضل في الملف الأصلي.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "External Data > Link to the data source"
   },
   {
    "ar": "عشان تعمل جدول من نص CSV: External Data > From File > Text File، واختار Delimited وحدد الفاصل (Comma).",
    "en": "Import a text file with Delimited and Comma.",
    "plain": "ملف النص المحدد بيتقسم بفاصل، والفاصل لازم يكون مضبوط زي الفاصلة.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "External Data > From File > Text File"
   },
   {
    "ar": "بعد الاستيراد راجع الأنواع: أكسس بيخمن، وممكن يحول رقم التليفون لرقم فيضيع الصفر الأول.",
    "en": "Check field types after import; leading zeros are easily lost.",
    "plain": "أكسس بيخمن الأنواع، وأرقام التليفون بتتحول رقم وبيضيع الصفر الأول.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "خلي أرقام التليفون Short Text دايماً، عشان الصفر الأول والمقدمة الدولية ميتحولوش لرقم.",
    "en": "Store phone numbers as Short Text.",
    "plain": "أرقام التليفون نص دايماً، عشان الصفر والمقدمة الدولية ميتحولوش.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "عشان ترتب بيانات في الجدول نفسه بشكل ثابت: Property Sheet > Order By، وده بيحدد ترتيب الفتح.",
    "en": "Table Order By sets the default sort.",
    "plain": "الترتيب في خصائص الجدول بيخلي البيانات تفتح مرتبة، مش عشوائية.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Table Design > Property Sheet > Order By"
   },
   {
    "ar": "عشان تعرض عمود بمقاس ثابت: ورقة البيانات > كليك يمين على العمود > Field Width، واكتب الرقم.",
    "en": "Field Width sets a fixed column width.",
    "plain": "عرض العمود الرقمي بيخلي الأعمدة تبان بنفس العرض في كل مرة.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Datasheet > right-click > Field Width"
   },
   {
    "ar": "لون وحجم الخط في ورقة البيانات: Home > Text Formatting.",
    "en": "Home > Text Formatting changes the datasheet font.",
    "plain": "تنسيق الخط بيأثر على القراءة على الشاشة، مش على البيانات.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Home > Text Formatting"
   },
   {
    "ar": "عشان تنسخ البيانات لبرنامج تاني: حدد الصفوف > Ctrl+C، وبعدها الصق في إكسل.",
    "en": "Select rows, copy, paste into Excel.",
    "plain": "النسخ لإكسل بيمشي على الصفوف المحددة، فحدد اللي محتاجه بس.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Datasheet > Ctrl+C"
   },
   {
    "ar": "قبل ما تسلم قاعدة بيانات: Compact and Repair، وبعدها نسخة احتياطية باسم فيه التاريخ.",
    "en": "Compact, then back up with the date in the name.",
    "plain": "الضغط والنسخة الاحتياطية قبل التسليم بيحمي من التلف وبيصغّر الملف.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "File > Info > Compact & Repair Database"
   },
   {
    "ar": "عشان تمسح سجلات كلها مرة واحدة: حدد السجلات > Delete، أو استخدم استعلام حذف لو الشرط معقد.",
    "en": "Select and Delete, or use a delete query for a condition.",
    "plain": "المسح المباشر للكتير من السجلات مابيرجعش، فاستخدم استعلام حذف بشرط واضح.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Datasheet > تحديد السجلات > Delete"
   },
   {
    "ar": "الجدول اللي فيه مفتاح أساسي AutoNumber أسهل في الربط، لأن الرقم مابيتغيرش لو الاسم اتغير.",
    "en": "An AutoNumber key is stable when names change.",
    "plain": "الترقيم التلقائي مابيتغيرش لو الاسم اتعدل، فبيربط البيانات صح.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "عشان تعمل حقل بيحسب العمر من تاريخ الميلاد: DateDiff(\"yyyy\";[BirthDate];Date()).",
    "en": "Age: DateDiff(\"yyyy\";[BirthDate];Date()).",
    "plain": "حساب العمر من تاريخ الميلاد بيتعمل بدالة فرق التاريخ بالسنين.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Calculated > Expression"
   },
   {
    "ar": "لو حقل Calculated بيعتمد على حقل تاني، الحقل التاني لازم يكون موجود في نفس الجدول.",
    "en": "A calculated field can only use fields in the same table.",
    "plain": "الحقل المحسوب بيعتمد على حقول نفس الجدول بس، مش على جدول تاني.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "حقل Attachment بيزود حجم الملف بسرعة؛ لو الملفات كبيرة، خزّن مسارها (Hyperlink أو Short Text) بدل الملف نفسه.",
    "en": "Attachments grow the file fast; store a path instead for big files.",
    "plain": "المرفقات بتكبر الملف بسرعة، والمسار النصي أخف لو الملفات كبيرة.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "قبل ما توزع القاعدة، شيل السجلات التجريبية بس ماتشيلش الجداول اللي عليها علاقات.",
    "en": "Remove test records, not related tables, before delivery.",
    "plain": "شيل السجلات التجريبية بس، والجداول اللي عليها علاقات بتفضل.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "لو ظهرت رسالة إن الحقل مطلوب، معناها Required = Yes ومفيش قيمة؛ املأ الحقل أو غيّر الخاصية.",
    "en": "A required-field message means Required = Yes and the value is empty.",
    "plain": "رسالة الحقل المطلوب بتيجي من خاصية Required، فاملأ الحقل أو غيّرها.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Required"
   },
   {
    "ar": "لو ظهرت رسالة إن القيمة مش مسموحة، معناها Validation Rule؛ اقرا Validation Text وعدّل الإدخال.",
    "en": "An invalid-value message comes from the Validation Rule.",
    "plain": "رسالة القيمة غير المسموحة بتيجي من قاعدة التحقق، ورسالة الخطأ بتشرح المطلوب.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Validation Rule"
   },
   {
    "ar": "حقل التاريخ بيقبل اليوم بس لو الإدخال مطابق لإعدادات التاريخ في ويندوز؛ Ctrl+; بيحط تاريخ النهاردة بالشكل الصح.",
    "en": "Ctrl+; inserts today's date in the right format.",
    "plain": "إدخال التاريخ بيتأثر بإعدادات ويندوز، وCtrl+; بيحط تاريخ النهاردة صح.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Datasheet > Ctrl+;"
   },
   {
    "ar": "عشان تضيف حقل بسرعة في ورقة البيانات: اضغط على رأس العمود الأخير باسم Add New Field واكتب الاسم.",
    "en": "Click Add New Field at the end of the datasheet.",
    "plain": "الحقل الجديد بيتضاف من رأس العمود الأخير، وبعدها تكتب اسمه.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Datasheet > Add New Field"
   },
   {
    "ar": "لو الجدول مش بيسمح بالإضافة، ممكن يكون فاضي من غير مفتاح أساسي؛ ضيف AutoNumber وبعدها الإدخال هيمشي.",
    "en": "A table without a primary key can refuse new rows; add AutoNumber.",
    "plain": "الجدول من غير مفتاح أساسي بيصعّب الإدخال، فضيف ترقيم تلقائي.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Table Design > Primary Key"
   },
   {
    "ar": "جدول الحضور محتاج: رقم الطالب، التاريخ، الحالة (حاضر/غايب)، والملاحظات؛ وكلهم أنواعهم مختلفة.",
    "en": "An attendance table needs student id, date, status, notes.",
    "plain": "جدول الحضور بيجمع رقم الطالب والتاريخ والحالة، وكل واحد نوعه مختلف.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "الحقل اللي بيتكرر فيه نفس القيمة كتير (زي اسم المادة) أحسن يتحول جدول لوحده ويرتبط برقم.",
    "en": "A repeated text value belongs in its own table with an id.",
    "plain": "القيمة اللي بتتكرر كتير بتتحول جدول لوحدها، والربط بيبقى برقم.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "قبل ما تصمم جدول، اكتب الحقول على ورق وقسّمها: بيانات ثابتة عن الطالب، وبيانات متغيرة عن الحضور.",
    "en": "Plan fields on paper: fixed student data vs changing attendance data.",
    "plain": "التخطيط على ورق قبل التصميم بيمنع إعادة بناء الجدول بعد الإدخال.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "عشان تغير اسم الجدول: كليك يمين في لوحة التنقل > Rename، وبيسألك يحدّث الأسماء في الكائنات المرتبطة.",
    "en": "Renaming a table offers to update related objects.",
    "plain": "إعادة التسمية بتسألك تحدّث الأسماء في الكائنات، وده بيحمي العلاقات.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Navigation Pane > right-click > Rename"
   },
   {
    "ar": "لو رفضت تحديث الأسماء وقت التغيير، العلاقات والاستعلامات هتتكسر؛ اختار Yes.",
    "en": "Choose Yes when Access offers to update related names.",
    "plain": "لو رفضت التحديث، الاستعلامات والعلاقات هتتكسر، فاختار Yes.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "جدول بلا مفتاح أساسي بيسمح بصفوف متكررة تماماً، وده بيصعّب الحذف والتعديل.",
    "en": "Without a key, identical duplicate rows are allowed.",
    "plain": "الجدول من غير مفتاح أساسي بيسمح بصفوف مكررة تماماً، وده بيصعّب التعديل.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "عشان تشوف حجم البيانات: Home > Records > Totals بيعرض عدد السجلات، أو استعلام Count.",
    "en": "The totals row shows the record count.",
    "plain": "عدد السجلات بيتعرف من صف الإجمالي أو من استعلام عد، وده أسرع من العد بالإيد.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Home > Records > Totals"
   },
   {
    "ar": "حقل النص الطويل (Long Text) بيقبل أكتر من 255 حرف، وبيفتح نافذة Zoom بـ Shift+F2 للكتابة المريحة.",
    "en": "Shift+F2 zooms a Long Text field.",
    "plain": "النص الطويل بيفتح نافذة كتابة أوسع بـ Shift+F2، وده أنفع للملاحظات.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Long Text field > Shift+F2"
   },
   {
    "ar": "عشان تعمل حقل بيجمع اسمين: [FirstName] & \" \" & [LastName].",
    "en": "Concatenate: [FirstName] & \" \" & [LastName].",
    "plain": "جمع الاسم الأول والأخير بيتعمل بـ & مع مسافة بينهم.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Calculated > Expression"
   },
   {
    "ar": "علامة & بتوصل النصوص وبتتعامل مع Null كأنها فاضي، و+ ممكن ترجع Null لو فيه Null.",
    "en": "& treats Null as empty; + can return Null.",
    "plain": "علامة & بتوصل النصوص وبتتعامل مع الفراغ كأنه فاضي، و+ ممكن ترجع فراغ.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "عشان تخلي الحقل بياخد أول حرف كبير بس: Format = > (علامة أكبر من).",
    "en": "Format > capitalises the entry.",
    "plain": "علامة > في التنسيق بتحول أول حرف لكبير، وده بيفيد في الأسماء من غير ما تعدلها بإيدك.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Format"
   },
   {
    "ar": "لو عايز الحقل يظهر بالعربي والإنجليزي حسب اللغة، الأنسب تخزين القيمة مرة واحدة وعرضها بـ Caption واضح.",
    "en": "Store one value; use Caption for the label.",
    "plain": "خزّن القيمة مرة واحدة، واستخدم التسمية التوضيحية للعرض، لأن تخزين نصين لنفس الحاجة بيعمل تعارض.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   }
  ],
  "relationships": [
   {
    "ar": "عشان تفتح نافذة العلاقات: Database Tools > Relationships، وبتظهر كل العلاقات المحفوظة.",
    "en": "Database Tools > Relationships.",
    "plain": "نافذة العلاقات من أدوات القاعدة، وفيها بتشوف كل العلاقات المحفوظة في مخطط واحد.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Database Tools > Relationships"
   },
   {
    "ar": "لو النافذة فاضية أو ناقصها جداول: Design tab > Add Tables واختار الجداول اللي هتترابط.",
    "en": "Design > Add Tables puts the tables in the window.",
    "plain": "لو الجداول مش ظاهرة في النافذة، ضيفها من Add Tables، وإلا مش هتقدر تربطها.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > Design > Add Tables"
   },
   {
    "ar": "عشان تعمل علاقة: اسحب حقل المفتاح الأساسي من الجدول الأول وحطه على حقل المفتاح الأجنبي في الجدول التاني.",
    "en": "Drag the primary key onto the foreign key.",
    "plain": "السحب من المفتاح الأساسي للمفتاح الأجنبي هو اللي بيعمل العلاقة، وأكسس بيقترح الحقول لوحده.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > سحب الحقل"
   },
   {
    "ar": "نافذة Edit Relationships بتظهر بعد السحب، وفيها بتأكد الجدولين والحقلين قبل ما تضغط Create.",
    "en": "Edit Relationships confirms both fields.",
    "plain": "نافذة تعديل العلاقة بتوريك الجدولين والحقلين، فراجعهم قبل Create لأن الغلط هنا بيكسر البيانات.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Edit Relationships > Create"
   },
   {
    "ar": "علاقة واحد لمتعدد (One-to-Many) هي الأشهر: طالب واحد ليه كذا سجل حضور.",
    "en": "One-to-many: one student, many attendance rows.",
    "plain": "واحد لمتعدد هو الشكل الغالب: طالب واحد وله كذا سجل، والابن بيشاور على الأب برقمه.",
    "kind": "def",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > علامة 1 وعلامة ∞"
   },
   {
    "ar": "علاقة واحد لواحد نادرة، وبتحتاج المفتاحين فريدين، زي بيانات الطالب وبياناته الطبية.",
    "en": "One-to-one needs both keys unique.",
    "plain": "واحد لواحد نادر، وبيحتاج المفتاحين فريدين في الجدولين، زي بيانات الطالب وبياناته الطبية.",
    "kind": "def",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "علاقة متعدد لمتعدد بتحتاج جدول وسيط فيه مفتاحين أجنبيين، زي تسجيل طالب في دورة.",
    "en": "Many-to-many uses a junction table with two foreign keys.",
    "plain": "متعدد لمتعدد محتاج جدول وسيط، لأن كل طالب بيسجل في كذا دورة وكل دورة فيها كذا طالب.",
    "kind": "def",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "مفتاح جدول الوسيط مركب من العمودين مع بعض، وده بيمنع تسجيل نفس الطالب في نفس الدورة مرتين.",
    "en": "A composite key stops duplicate links.",
    "plain": "المفتاح المركب في جدول الوسيط بيمنع تسجيل نفس الطالب في نفس الدورة مرتين.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Table Design > تحديد الصفين > Primary Key"
   },
   {
    "ar": "عشان تفعّل التكامل المرجعي: علّم على Enforce Referential Integrity في نافذة Edit Relationships.",
    "en": "Tick Enforce Referential Integrity.",
    "plain": "التكامل المرجعي هو اللي بيحمي البيانات من الأبناء اليتيمة، ففعّله على كل علاقة.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Edit Relationships > Enforce Referential Integrity"
   },
   {
    "ar": "التكامل المرجعي معناه إن الابن مايتضافش إلا لو الأب موجود، والأب مايتمسحش وله أبناء.",
    "en": "Referential integrity blocks orphan records.",
    "plain": "مع التكامل، الابن مش بيتضاف من غير أب، والأب مش بيتمسح وله أبناء.",
    "kind": "def",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "Cascade Update Related Fields بيحدّث المفتاح الأجنبي لو المفتاح الأساسي اتغير، ومهم لو المفتاح نص.",
    "en": "Cascade Update follows a key change.",
    "plain": "التحديث المتسلسل بيمشي على المفتاح الأجنبي لما المفتاح الأساسي يتغير، ومهم لو المفتاح نص.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Edit Relationships > Cascade Update Related Fields"
   },
   {
    "ar": "Cascade Delete Related Records بيمسح الأبناء مع الأب — خطير، استخدمه بس لو ده المطلوب فعلاً.",
    "en": "Cascade Delete removes children with the parent.",
    "plain": "الحذف المتسلسل بيمسح الأبناء مع الأب، وده خطر لو مش مقصود، فشغله بس لو متأكد.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Edit Relationships > Cascade Delete Related Records"
   },
   {
    "ar": "لو التكامل مفعّل وحاولت تمسح أب عنده أبناء، Access بيرفض الحذف ويوضح إن فيه سجلات مرتبطة.",
    "en": "Access refuses to delete a parent with children.",
    "plain": "رفض الحذف معناه إن التكامل شغال صح، وفيه أبناء مرتبطين بالأب ده.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "عشان تعرف الأبناء اللي بيمنعوا الحذف: اعمل فلتر على المفتاح الأجنبي في الجدول الابن.",
    "en": "Filter the child table on the foreign key.",
    "plain": "قبل الحذف، اعمل فلتر على المفتاح الأجنبي، وشوف الأبناء اللي بيمنعوا الحذف.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "الجدول الابن > Filter by Selection"
   },
   {
    "ar": "عشان تعدل علاقة موجودة: دبل كليك على خط العلاقة وبيفتح Edit Relationships.",
    "en": "Double-click the line to edit the relationship.",
    "plain": "تعديل العلاقة بيتعمل بالدبل كليك على الخط، ومنه تفعّل التكامل أو تغير نوع الربط.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > double-click الخط"
   },
   {
    "ar": "عشان تمسح علاقة: علم على الخط > Delete، والبيانات مابتتمسحش، العلاقة بس بتتشال.",
    "en": "Delete removes the relationship only.",
    "plain": "مسح خط العلاقة بيشيل العلاقة بس، والبيانات بتفضل في الجدولين زي ما هي.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > Delete"
   },
   {
    "ar": "زر Join Type في Edit Relationships بيحدد نوع الربط الافتراضي للاستعلامات الجديدة.",
    "en": "Join Type sets the default join.",
    "plain": "نوع الربط في العلاقة بيحدد افتراضي الاستعلامات الجديدة، فمش بتحتاج تظبطه كل مرة.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Edit Relationships > Join Type"
   },
   {
    "ar": "عشان ترتب الشكل: Design > Clear Layout، والترتيب مابيأثرش على البيانات.",
    "en": "Clear Layout only tidies the picture.",
    "plain": "ترتيب الشكل في النافذة للعرض بس، ومابيأثرش على البيانات ولا على العلاقات.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > Design > Clear Layout"
   },
   {
    "ar": "عشان تطبع المخطط: Design > Relationship Report، وبيتحفظ كتقرير في لوحة التنقل.",
    "en": "Relationship Report saves a printable report.",
    "plain": "تقرير العلاقات بيتحفظ كتقرير في لوحة التنقل، فتقدر تطبعه أو تراجعه بعدين.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > Design > Relationship Report"
   },
   {
    "ar": "قبل أي تعديل في العلاقات على قاعدة فيها بيانات، خد نسخة احتياطية.",
    "en": "Back up before changing relationships.",
    "plain": "أي تعديل في العلاقات على قاعدة فيها بيانات محتاج نسخة احتياطية الأول، لأن الغلط مش سهل التراجع.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "File > Save As > Back Up Database"
   },
   {
    "ar": "لو المفتاح الأجنبي نص، لازم نفس النوع ونفس الحجم بالظبط في الجدولين، وإلا العلاقة مش بتتعمل.",
    "en": "Both key fields must share type and size.",
    "plain": "المفتاح الأجنبي لازم نفس نوع وحجم المفتاح الأساسي، وإلا العلاقة مش بتتعمل.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "العلاقة بتظهر بعلامة 1 جنب المفتاح الأساسي وعلامة ∞ جنب المفتاح الأجنبي.",
    "en": "The 1 and ∞ marks show the sides.",
    "plain": "العلامة 1 جنب الأساسي و∞ جنب الأجنبي بتوريك اتجاه العلاقة من نظرة.",
    "kind": "def",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "حقل المفتاح الأجنبي يفضل Indexed = Yes (Duplicates OK) عشان البحث يبقى أسرع.",
    "en": "Index the foreign key.",
    "plain": "المفتاح الأجنبي بيفضل مفهرس بالتكرار المسموح، لأن البحث فيه بيتكرر كتير.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Table Design > Indexed"
   },
   {
    "ar": "لو ضفت جدول مش ظاهر في العلاقات: Add Tables، وبعدها اسحب الحقل من جديد.",
    "en": "Add Tables brings a missing table in.",
    "plain": "لو جدول مش ظاهر، ضيفه من Add Tables واسحب الحقل من جديد.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > Design > Add Tables"
   },
   {
    "ar": "Subdatasheet بيوريك سجلات الابن جوّا الجدول الأب: اضغط + جنب السجل.",
    "en": "The + sign expands child rows.",
    "plain": "الجدول الفرعي بيوريك أبناء السجل تحتيه، وتقدر تشوفهم من غير ما تفتح جدول تاني.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Datasheet > + جنب السجل"
   },
   {
    "ar": "لو + مش موجود، بيتظبط من Table Design > Property Sheet > Subdatasheet Name.",
    "en": "Subdatasheet Name sets the expansion.",
    "plain": "لو علامة + مش موجودة، الخاصية Subdatasheet Name هي اللي بتظبط الجدول الفرعي.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Table Design > Property Sheet"
   },
   {
    "ar": "حقل Lookup بيخزن الرقم ويعرض الاسم، وده بيقلل أخطاء الإدخال في المفتاح الأجنبي.",
    "en": "A lookup field stores the id and shows the name.",
    "plain": "حقل البحث بيخزن الرقم ويعرض الاسم، فالمستخدم يختار اسم والمخزون يفضل رقم.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Data Type > Lookup Wizard"
   },
   {
    "ar": "لو شلت جدول مرتبط، علاقاته بتتشال معاه، والجداول التانية بتفضل زي ما هي.",
    "en": "Deleting a table drops its relationships.",
    "plain": "مسح جدول مرتبط بيشيل علاقاته، والجداول التانية بتفضل، فخد بالك من الاستعلامات.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "استيراد جدول من قاعدة تانية: External Data > New Data Source > From Database > Access، واختار Import أو Link.",
    "en": "Import or link from another Access file.",
    "plain": "الاستيراد من قاعدة تانية بياخد نسخة، والربط بيخلي البيانات في الملف الأصلي.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "External Data > New Data Source > From Database"
   },
   {
    "ar": "لو ربطت جداول، البيانات بتفضل في الملف الأصلي وأكسس بيقرأ منها.",
    "en": "Linked tables keep data in the source.",
    "plain": "الربط بيخلي أكسس يقرا من الملف الأصلي، فأي تعديل هناك بيبان عندك.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "عشان تغير مكان الملف المربوط: External Data > Linked Table Manager.",
    "en": "Linked Table Manager re-points the links.",
    "plain": "لو الملف المربوط اتنقل، مدير الجداول المترابطة هو اللي بيصلح المسار.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "External Data > Linked Table Manager"
   },
   {
    "ar": "تقسيم القاعدة: Database Tools > Move Data > Access Database، فيبقى فيه ملف بيانات وملف واجهة.",
    "en": "Split into data file and front end.",
    "plain": "التقسيم بيحط البيانات في ملف والواجهة في ملف تاني، فالتحديث بيتم في مكان واحد.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Database Tools > Move Data > Access Database"
   },
   {
    "ar": "في القاعدة المقسمة، كل مستخدم عنده نسخة واجهة، والبيانات واحدة على السيرفر.",
    "en": "Front end per user, one shared data file.",
    "plain": "في القاعدة المقسمة كل مستخدم عنده واجهة، والبيانات مشتركة في مكان واحد.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "قبل الاستيراد من إكسل: صف عناوين واحد، من غير خلايا مدمجة، ومن غير صفوف فاضية.",
    "en": "Clean the sheet before importing.",
    "plain": "الاستيراد بيفشل لو فيه خلايا مدمجة أو صفوف فاضية، فنضّف الملف قبل الاستيراد.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "معالج الاستيراد يقدر يضيف AutoNumber كمفتاح أساسي لو الجدول المستورد مالوش مفتاح.",
    "en": "The wizard can add an AutoNumber key.",
    "plain": "المعالج بيضيف ترقيم تلقائي لو الجدول المستورد مالوش مفتاح، وده بيخليه قابل للربط.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "لو صفوف فشلت في الاستيراد، Access بيعمل جدول Import Errors؛ افتحه واعرف سبب كل صف.",
    "en": "Failed rows land in Import Errors.",
    "plain": "جدول أخطاء الاستيراد بيقولك سبب فشل كل صف، فراجعه قبل ما تمسحه.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Navigation Pane > Import Errors"
   },
   {
    "ar": "بعد الاستيراد، راجع العلاقات: الجداول المستوردة مابتجيبش علاقاتها معاها.",
    "en": "Imported tables arrive without relationships.",
    "plain": "العلاقات مش بتيجي مع الاستيراد، فلازم تعيد ربط الجداول بعد الاستيراد.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "لتحديث شهري من إكسل: استخدم Append Query بدل المسح والاستيراد من الأول.",
    "en": "Append for monthly refreshes.",
    "plain": "الاستعلام الإضافي بيضيف الجديد من غير ما يمسح القديم، وده أنسب للتحديث الشهري.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "External Data > Excel > Append a copy of the records"
   },
   {
    "ar": "عشان تلاقي سجلات يتيمة: Create > Query Wizard > Find Unmatched Query Wizard.",
    "en": "Find Unmatched Query Wizard finds orphans.",
    "plain": "معالج غير المتطابق بيلاقي السجلات اللي ملهاش أب، وده أول حاجة تتصلح في البيانات.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Create > Query Wizard"
   },
   {
    "ar": "عشان تلاقي المكرر: Create > Query Wizard > Find Duplicates Query Wizard.",
    "en": "Find Duplicates Query Wizard lists repeats.",
    "plain": "معالج المكرر بيلاقي القيم المتكررة، وبيفيد قبل ما تحط فهرس يمنع التكرار.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Create > Query Wizard"
   },
   {
    "ar": "قبل حذف سجلات مرتبطة، اعمل استعلام Count على المفتاح الأجنبي وشوف عدد الأبناء لكل أب.",
    "en": "Count children per parent before deleting.",
    "plain": "عدّ الأبناء لكل أب قبل الحذف بيمنعك من مسح بيانات ليها تبعيات.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Create > Query Design > Totals > Count"
   },
   {
    "ar": "خلي أسماء المفاتيح واحدة في الجدولين: StudentID في الاتنين، مش ID وStudentNo.",
    "en": "Use one key name in both tables.",
    "plain": "نفس اسم المفتاح في الجدولين بيسهل القراءة، ومش شرط تقني لكن بيمنع اللخبطة.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "لو المفتاح الأساسي نص، لازم يكون قصير وثابت، لأن تغييره بيمس كل الأبناء.",
    "en": "Text keys must be short and stable.",
    "plain": "المفتاح النصي لازم يكون قصير وثابت، لأن تغييره بيتنقل لكل الأبناء.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "العلاقة لوحدها مابتمنعش تكرار السجل الابن؛ المنع بمفتاح مركب أو فهرس No Duplicates.",
    "en": "A relationship does not stop duplicate child rows.",
    "plain": "العلاقة مابتمنعش تكرار الابن، والمنع بمفتاح مركب أو فهرس بلا تكرار.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "عشان تشوف كل العلاقات المحفوظة: Design > All Relationships.",
    "en": "All Relationships shows every saved link.",
    "plain": "عرض كل العلاقات بيرجع الجداول اللي شيلتها من الشكل، فتقدر تراجعها كلها.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > Design > All Relationships"
   },
   {
    "ar": "عشان تخفي جدول من الشكل من غير مسح العلاقة: كليك يمين > Hide Table.",
    "en": "Hide Table only hides the box.",
    "plain": "إخفاء الجدول من الشكل بيسهل القراءة، والعلاقة بتفضل شغالة.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > right-click > Hide Table"
   },
   {
    "ar": "الاستعلام ممكن يربط جدولين من غير علاقة محفوظة، لكن العلاقة هي اللي بتحمي البيانات من الغلط.",
    "en": "Queries can join without a saved relationship; the relationship protects the data.",
    "plain": "الاستعلام بيشتغل بخط ربط مؤقت، لكن العلاقة المحفوظة هي اللي بتحمي البيانات.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "قبل التسليم افتح Relationships وتأكد إن كل خط واصل حقلين صح ومفيش خطوط مقطوعة.",
    "en": "Check every line before delivery.",
    "plain": "قبل التسليم، راجع كل خط واصل حقلين صح، لأن خط مقطوع معناه علاقة ناقصة.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Database Tools > Relationships"
   },
   {
    "ar": "رسالة \"a related record is required\" معناها إنك بتحاول تضيف ابن من غير أب موجود.",
    "en": "That error means the parent record is missing.",
    "plain": "رسالة السجل المرتبط المطلوب معناها إنك بتضيف ابن من غير أب، فاكتب المفتاح الأجنبي صح.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "رسالة \"cannot be deleted because related records exist\" معناها إن التكامل المرجعي شغال صح.",
    "en": "That message means referential integrity is doing its job.",
    "plain": "رسالة عدم القدرة على الحذف معناها إن فيه أبناء مرتبطين، وده التكامل شغال صح.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "جرّب العلاقة بنفسك: ضيف طالب، ضيفله حضور، وحاول تمسح الطالب وشوف الرسالة.",
    "en": "Test: student, attendance, then delete the student.",
    "plain": "جرب العلاقة بنفسك بإدخال بيانات تجريبية، لأن التجربة بتكشف الغلط أسرع من المراجعة.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "العلاقات مابينفعش بين ملفين مختلفين؛ لو محتاجها، وحّد الجداول في قاعدة واحدة.",
    "en": "Relationships only work inside one file.",
    "plain": "العلاقات بين ملفين مش ممكنة، فلو محتاجها وحّد الجداول في قاعدة واحدة.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "عشان تنقل القاعدة: اقفل الملف الأول وبعدها انسخه، لأن النسخ وقت الفتح ممكن يتلفه.",
    "en": "Close the file before copying it.",
    "plain": "انسخ القاعدة والملف مقفول، لأن النسخ وقت الفتح ممكن يطلع ملف تالف.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "في مشروع المركز: Students وAttendance بعلاقة واحد لمتعدد على StudentID، وبعدها استعلام بيجمعهم للتأكد.",
    "en": "Students 1-to-many Attendance on StudentID.",
    "plain": "في مشروع المركز: الطلاب والحضور بعلاقة واحد لمتعدد، والاستعلام بيجمعهم للتأكد.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Database Tools > Relationships"
   },
   {
    "ar": "لو السجل الابن لازم يكون له أب دايماً، خلي المفتاح الأجنبي Required = Yes.",
    "en": "Required = Yes forces a parent.",
    "plain": "لو الابن لازم يكون له أب، خلي المفتاح الأجنبي مطلوب، وإلا هيتضاف من غير ربط.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Field Properties > Required"
   },
   {
    "ar": "لو حقل المفتاح الأجنبي بيسمح Null، السجل ممكن يتضاف من غير ربط، وده مصدر بيانات يتيمة.",
    "en": "A nullable foreign key allows orphans.",
    "plain": "السماح بالفراغ في المفتاح الأجنبي بيعمل سجلات يتيمة، فقفله لو الشغل مش محتاجها.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   }
  ],
  "queries": [
   {
    "ar": "عشان تبدأ استعلام: Create > Query Design، وبيفتح Show Table لاختيار الجداول.",
    "en": "Create > Query Design.",
    "plain": "استعلام التصميم بيفتح نافذة اختيار الجداول، ومنها تبدأ الربط.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Create > Query Design"
   },
   {
    "ar": "اختار الجدول واضغط Add وبعدها Close؛ الجدول بيظهر فوق وشبكة المعايير تحت.",
    "en": "Add the table, then Close.",
    "plain": "بعد الإضافة اضغط Close، والجدول بيظهر فوق وشبكة الشروط تحت.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Query Design > Add > Close"
   },
   {
    "ar": "عشان تضيف جدول بعد ما بدأت: Design tab > Add Tables.",
    "en": "Design > Add Tables.",
    "plain": "لو نسيت جدول، Add Tables بيضيفه في أي وقت من غير ما تبدأ من الأول.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Query Design > Design > Add Tables"
   },
   {
    "ar": "شبكة التصميم فيها: Field وTable وSort وShow وCriteria وor.",
    "en": "Grid columns: Field, Table, Sort, Show, Criteria, or.",
    "plain": "شبكة التصميم فيها الحقل والترتيب والإظهار والشرط، وكل عمود بيعمل حاجة.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "عشان تضيف حقل: دبل كليك عليه في الجدول اللي فوق، أو اختاره من قائمة Field.",
    "en": "Double-click a field to add it.",
    "plain": "الدبل كليك على الحقل بيضيفه للشبكة، وده أسرع من الاختيار من القايمة.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "علامة * بتجيب كل الحقول من غير ما تحدد كل واحد.",
    "en": "The * brings every field.",
    "plain": "النجمة بتجيب كل الحقول، وبتستخدم لما مش محتاج تحدد حقول معينة.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "عشان تشغّل الاستعلام: Design tab > Run (علامة !)، أو View > Datasheet View.",
    "en": "Design > Run (!).",
    "plain": "علامة التعجب بتشغل الاستعلام، وDatasheet View بتوريك النتيجة زي الجدول.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Design > Run"
   },
   {
    "ar": "احفظ بـ Ctrl+S وسمّي الاستعلام باسم واضح زي qryAttendanceToday.",
    "en": "Ctrl+S and a clear name.",
    "plain": "الاسم الواضح للاستعلام بيساعدك تلاقيه بعدين، وخصوصاً لو عندك عشرات الاستعلامات.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Ctrl+S"
   },
   {
    "ar": "شرط النص بين علامتي تنصيص، زي \"Cairo\".",
    "en": "Text criteria in double quotes.",
    "plain": "شرط النص محتاج علامتي تنصيص، وإلا أكسس بيفهمه كاسم حقل.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "شرط التاريخ بين علامتي #، زي #12/5/2026#.",
    "en": "Dates between # signs.",
    "plain": "شرط التاريخ محتاج علامتي #، والغلط في الشكل بيخلي النتيجة فاضية.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "الأرقام من غير علامات، زي 100 أو >=50.",
    "en": "Numbers need no delimiters.",
    "plain": "الأرقام من غير علامات، والمقارنة بعلامات زي >= و<.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "شرطين في نفس الصف معناها AND: لازم الاتنين.",
    "en": "Same row = AND.",
    "plain": "الشرطين في صف واحد لازم يتحققوا مع بعض، وده معنى AND.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "شرطين في صفوف مختلفة معناها OR: يكفي واحد.",
    "en": "Different rows = OR.",
    "plain": "الشرط في صف تاني معناه بديل، فتكفي واحدة من الحالتين.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "Like \"Ah*\" بتجيب كل نص بيبدأ بـ Ah.",
    "en": "Like \"Ah*\" matches the start.",
    "plain": "النجمة في النص بتعوض أي عدد حروف، فبتدور على البداية بس.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "علامة ? بتعوض حرف واحد بالظبط، زي Like \"A?med\".",
    "en": "? matches exactly one character.",
    "plain": "علامة الاستفهام بتعوض حرف واحد بالظبط، وده للشكل الثابت.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "علامة # في Like بتعوض رقم واحد، زي Like \"2026##\".",
    "en": "# matches one digit inside Like.",
    "plain": "علامة # في النص بتعوض رقم واحد، وده بيفيد في الأكواد المرقمة.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "Like \"[A-M]*\" بتحدد أول حرف بين A وM.",
    "en": "Like \"[A-M]*\" sets a letter range.",
    "plain": "المدى بين الأقواس المربعة بيحدد أول حرف، فبتجيب الحروف من A لـ M.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "Like \"[!A]*\" معناها كل اللي مش بيبدأ بـ A.",
    "en": "Like \"[!A]*\" excludes A.",
    "plain": "علامة التعجب جوه الأقواس معناها استبعاد، فبتجيب كل اللي مش بيبدأ بالحرف.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "Between 10 And 20 بيحدد مدى، وبيشتغل مع التواريخ كمان.",
    "en": "Between 10 And 20 sets a range.",
    "plain": "المدى بين قيمتين بيشتغل مع الأرقام والتواريخ، وبيوفر كتابة شرطين.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "In(\"A\";\"B\";\"C\") بتقبل قيم محددة وبتوفر كتابة OR كتير.",
    "en": "In(\"A\";\"B\") lists allowed values.",
    "plain": "القايمة بتختصر شروط OR الكتيرة في شرط واحد.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "Is Null بيدور على الخانات الفاضية، وIs Not Null على اللي فيها قيمة.",
    "en": "Is Null / Is Not Null.",
    "plain": "الفراغ في أكسس نوع بيانات لوحده، فاختبار الفراغ بيعمل بحقل مش بعلامتي تنصيص.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "المعاملات: <> مش يساوي، >= و<= و= .",
    "en": "Operators: <>, >=, <=, =.",
    "plain": "علامات المقارنة بتتكتب قبل القيمة، والفرق بين <> و= واضح في النتيجة.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "الفرز من عمود Sort: Ascending أو Descending، والأولوية من الشمال لليمين.",
    "en": "Sort priority runs left to right.",
    "plain": "أولوية الترتيب من الشمال لليمين في الشبكة، فالعمود الأول هو الترتيب الأساسي.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "Show = unchecked بيستخدم الحقل في الشرط من غير ما يظهر في النتيجة.",
    "en": "Unchecked Show hides a criteria field.",
    "plain": "إخفاء الحقل بيخليه يشتغل في الشرط من غير ما يزحم النتيجة.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "استعلام بمعامل: اكتب [Enter the city] في Criteria، وAccess بيسأل وقت التشغيل.",
    "en": "[Enter the city] asks at run time.",
    "plain": "المعامل بيسأل وقت التشغيل، وده بيفيد لو نفس الاستعلام بيتكرر بقيم مختلفة.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "عشان تحدد نوع المعامل: Design tab > Parameter، واكتب الاسم والنوع Date/Time.",
    "en": "Design > Parameter declares the type.",
    "plain": "تحديد نوع المعامل ضروري للتواريخ، وإلا أكسس بيقارن كنص.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Query Design > Design > Parameter"
   },
   {
    "ar": "معامل من غير نوع بيتعامل كنص، وده بيبوّظ مقارنة التواريخ.",
    "en": "An undeclared parameter is treated as text.",
    "plain": "المعامل من غير نوع بيبوّظ مقارنة التواريخ، فدايماً عرّف النوع.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "حقل محسوب في الاستعلام: Total: [Price]*[Qty]، والاسم قبل النقطتين.",
    "en": "Total: [Price]*[Qty].",
    "plain": "الحقل المحسوب في الاستعلام بيتكتب باسم وبعدين نقطتين وبعدها المعادلة.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "الاسم قبل النقطتين لازم يكون جديد، وإلا Access يفهمه كحقل موجود.",
    "en": "The alias must be new.",
    "plain": "الاسم قبل النقطتين لازم يكون جديد، وإلا أكسس بيعتبره حقل موجود ومش هيحسب.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "عشان تجمع: Design tab > Totals وبيظهر صف Total.",
    "en": "Design > Totals.",
    "plain": "صف الإجمالي هو اللي بيفتح التجميع والحساب، ومن غيره الاستعلام بيرجع صفوف بس.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Query Design > Design > Totals"
   },
   {
    "ar": "في صف Total: Group By للتجميع، وSum للجمع، وCount للعدد، وAvg للمتوسط.",
    "en": "Group By, Sum, Count, Avg, Min, Max.",
    "plain": "كل عمود له وظيفة في صف الإجمالي: تجميع أو جمع أو عد أو متوسط.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "Where في صف Total بيحط شرط على حقل من غير ما تجمعه.",
    "en": "Where applies a condition without grouping.",
    "plain": "الشرط على حقل غير مجمّع بيتحط Where، وإلا بيطلع خطأ في الاستعلام.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "عدد السجلات: Count على حقل، أو Count(*) لعدد الصفوف.",
    "en": "Count counts records.",
    "plain": "العد على النجمة بيعد الصفوف، والعد على حقل بيتجاهل الفراغ.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "تجميع بالشهر: Group By على Format([Date];\"yyyy-mm\").",
    "en": "Group by Format([Date];\"yyyy-mm\").",
    "plain": "التجميع بالشهر بيعمل تقرير شهري، وده أساس أي كشف حساب.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "أعلى 10 قيم: Property Sheet > Top Values = 10، أو 10% لو نسبة.",
    "en": "Top Values in the property sheet.",
    "plain": "أعلى القيم بيوريك الأكبر بس، وده أسرع من الفرز والمراجعة.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Query Design > Property Sheet > Top Values"
   },
   {
    "ar": "منع التكرار: Property Sheet > Unique Values = Yes.",
    "en": "Unique Values = Yes.",
    "plain": "القيم الفريدة بتشيل التكرار من النتيجة، من غير ما تغير البيانات.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Query Design > Property Sheet > Unique Values"
   },
   {
    "ar": "ربط جدولين: اسحب حقل على الحقل المكافئ وبيظهر خط ربط.",
    "en": "Drag a field onto its match.",
    "plain": "السحب بين الحقلين بيعمل ربط، وأكسس بيقترح النوع لوحده.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "لو فيه علاقة محفوظة، خط الربط بيظهر لوحده أول ما تضيف الجدولين.",
    "en": "Saved relationships add the join automatically.",
    "plain": "العلاقة المحفوظة بتظهر كخط أول ما تضيف الجدولين، فمش محتاج تربط كل مرة.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "عشان تغير نوع الربط: دبل كليك على خط الربط > Join Properties.",
    "en": "Double-click the join line.",
    "plain": "نوع الربط بيتحدد من خصائص الربط، وده اللي بيفرق بين الداخلي والخارجي.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "الربط الداخلي بيرجع الصفوف اللي ليها تطابق في الجدولين بس.",
    "en": "Inner join returns matching rows only.",
    "plain": "الربط الداخلي بيرجع المتطابق بس، وده اللي بيخلي الأرقام مطابقة.",
    "kind": "def",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "الربط الخارجي بيجيب كل صفوف جدول حتى اللي ملهاش تطابق.",
    "en": "Outer join keeps unmatched rows.",
    "plain": "الربط الخارجي بيجيب الصفوف اللي ملهاش تطابق، وده بيكشف النواقص.",
    "kind": "def",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "في Join Properties: اختيار 2 بيجيب كل سجلات الجدول الأول، و3 كل سجلات التاني.",
    "en": "Options 2 and 3 are the outer joins.",
    "plain": "الاختيار 2 أو 3 بيحدد أنهي جدول بياخد كل صفوفه، فاختار حسب السؤال.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "استعلام على استعلام: ضيف استعلام محفوظ بدل جدول، وأكسس بيتعامل معاه كجدول.",
    "en": "Add a saved query instead of a table.",
    "plain": "الاستعلام على استعلام بيبني طبقات، وده بيفيد في التقسيم بدل معادلة طويلة.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "عشان تشوف الكود: Home > View > SQL View.",
    "en": "Home > View > SQL View.",
    "plain": "عرض SQL بيوريك الكود اللي أكسس بيبنيه، وده أسرع طريقة تفهم الاستعلام.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Home > View > SQL View"
   },
   {
    "ar": "بعد تعديل SQL ارجع Design View واختار Yes لتحديث الشبكة.",
    "en": "Switch back to refresh the grid.",
    "plain": "بعد تعديل الكود، ارجع للتصميم واختار Yes، وإلا الشبكة تفضل على القديم.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "شرط على حقل مش ظاهر: ضيفه، شيل Show، وحط الشرط.",
    "en": "Add the field, uncheck Show.",
    "plain": "الحقل المخفي بيشتغل في الشرط، وده أنضف من تعرض عمود مش محتاجه.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "مقارنة بين حقلين: في Criteria اكتب >[ReorderLevel] بدل رقم ثابت.",
    "en": "Compare fields: >[ReorderLevel].",
    "plain": "المقارنة بين حقلين بتعمل شرط متغير، زي الكمية أقل من حد إعادة الطلب.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "Year([Date])=2026 بيجيب سجلات سنة 2026 بس.",
    "en": "Year([Date])=2026 filters a year.",
    "plain": "الدالة على التاريخ بتجيب سنة معينة، وده بيفيد في التقارير السنوية.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "سجلات النهاردة: =Date().",
    "en": "=Date() returns today.",
    "plain": "تاريخ النهاردة بيتكتب بدالة، فبيتغير لوحده كل يوم.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "آخر 30 يوم: >=Date()-30.",
    "en": ">=Date()-30 is the last thirty days.",
    "plain": "آخر 30 يوم بيتحسب بطرح أيام من تاريخ النهاردة، وده للمتابعة الحديثة.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "تدوير على نص جوّا نص: Like \"*ahmed*\".",
    "en": "Like \"*ahmed*\" finds it anywhere.",
    "plain": "النجمة قبل وبعد النص بتدور على النص في أي مكان جوه الحقل.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "البحث في النص مش حساس لحالة الحروف: A وa زي بعض.",
    "en": "Text comparison ignores case.",
    "plain": "البحث في النص مش حساس للحروف، فمش محتاج تضبط الحالة.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "عشان ترجع كل الأعمدة مع شرط: ضيف * وضيف الحقل اللي عليه الشرط في عمود تاني.",
    "en": "Add * plus the filtered field.",
    "plain": "النجمة مع حقل الشرط بتجيب كل الأعمدة، وده أسرع من تحديد كل حقل.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "لو شرط التاريخ مش لاقي حاجة، اتأكد من شكل التاريخ في ويندوز واستخدم #شهر/يوم/سنة#.",
    "en": "Date criteria follow the Windows format.",
    "plain": "شرط التاريخ بيتأثر بإعدادات ويندوز، فلو النتيجة فاضية راجع شكل التاريخ.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "رسالة \"Data type mismatch in criteria expression\" معناها شرط نص على حقل رقم أو العكس.",
    "en": "Data type mismatch = criteria type is wrong.",
    "plain": "عدم تطابق النوع معناه شرط على نوع غلط، زي نص على حقل رقم.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "رسالة \"Too few parameters\" معناها اسم معامل مكتوب غلط أو مش معرّف.",
    "en": "Too few parameters = a bad parameter name.",
    "plain": "قلة المعاملات معناها اسم معامل مكتوب غلط أو مش معرّف في الاستعلام.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "قيمة من نموذج: [Forms]![frmStudents]![txtStudentID].",
    "en": "Criteria from a form control.",
    "plain": "قيمة من نموذج بتتكتب بمسار النموذج والحقل، وده بيربط الشاشة بالاستعلام.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "النموذج لازم يكون مفتوح وقت تشغيل الاستعلام، وإلا القيمة بتبقى فاضية.",
    "en": "The form must be open when the query runs.",
    "plain": "النموذج لازم يكون مفتوح، وإلا القيمة بتبقى فاضية والنتيجة مش منطقية.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "للاختبار السريع: Property Sheet > Top Values = 5 بدل ما تفتح آلاف السجلات.",
    "en": "Top Values = 5 speeds up testing.",
    "plain": "أعلى القيم بيسرّع الاختبار، لأن فتح آلاف السجلات بياخد وقت.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "قبل تحويل استعلام لاستعلام عمل، اختبر نسخة Select منه الأول.",
    "en": "Test the select version before an action query.",
    "plain": "اختبر نسخة القراءة الأول، لأن استعلام العمل بيغير البيانات ومش بيرجع.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "نسخ استعلام: Ctrl+C وCtrl+V، وبعدها غيّر الاسم وعدّل.",
    "en": "Copy and rename the query.",
    "plain": "نسخ الاستعلام بيوفر إعادة كتابة نفس الشروط، وبعدها تعدل النسخة.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Ctrl+C > Ctrl+V"
   },
   {
    "ar": "الاستعلام بيحفظ السؤال مش النتيجة؛ النتيجة بتتغير مع البيانات.",
    "en": "A query stores the question, not the answer.",
    "plain": "الاستعلام محفوظ كسؤال، فالنتيجة بتتغير مع البيانات من غير ما تحفظ.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "لو عايز تحفظ النتيجة نفسها: Make Table Query أو تصدير.",
    "en": "Make Table or export to keep the result.",
    "plain": "لو محتاج النتيجة نفسها محفوظة، اعمل جدول أو صدّر، لأن الاستعلام بيعيد الحساب.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "عشان تلاقي السجلات اللي ملهاش مقابل: ربط خارجي + Is Null على مفتاح الجدول التاني.",
    "en": "Outer join plus Is Null finds unmatched rows.",
    "plain": "الربط الخارجي مع فراغ بيلاقي السجلات اللي ملهاش مقابل، وده أساس تنظيف البيانات.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "في المعالج: Create > Query Wizard وفيه Simple وCrosstab وFind Duplicates وFind Unmatched.",
    "en": "Query Wizard has four ready types.",
    "plain": "المعالج فيه أنواع جاهزة، فمش محتاج تبني كل استعلام من الصفر.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Create > Query Wizard"
   },
   {
    "ar": "من غير Sort ترتيب الصفوف مش مضمون، حتى لو الجدول عنده مفتاح أساسي.",
    "en": "Without Sort the order is not guaranteed.",
    "plain": "من غير ترتيب صريح، ترتيب الصفوف مش مضمون، فمتعتمدش على الشكل الافتراضي.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "أسماء الأعمدة المحسوبة خليها واضحة ومن غير مسافات، عشان تظهر صح في النماذج والتقارير.",
    "en": "Keep calculated column names clean.",
    "plain": "أسماء الأعمدة المحسوبة بتظهر في التقارير، فخليها واضحة ومن غير مسافات.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "الفهرسة على حقول الشروط هي أسرع تحسين متاح في أكسس، لأن مفيش خطة تنفيذ تشوفها.",
    "en": "Index the fields you filter on.",
    "plain": "الفهرسة على حقول الشروط أسرع تحسين، لأن أكسس مابيوريك خطة تنفيذ.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "شرط على حقل Yes/No: اكتب True أو False.",
    "en": "Yes/No criteria: True / False.",
    "plain": "حقل نعم/لا بيتقارن بـ True أو False، مش بـ 1 و0 في الشرط.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "جمع النصوص بـ & مش Sum؛ Sum للأرقام بس.",
    "en": "Use & for text, Sum for numbers.",
    "plain": "الجمع للنصوص بيستخدم &، وSum بترجع خطأ لو الحقل نص.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "قبل ما تعتمد الاستعلام في تقرير، جرّبه ببيانات حقيقية وشوف أول 20 صف.",
    "en": "Test with real data first.",
    "plain": "تجربة الاستعلام ببيانات حقيقية بتكشف الأخطاء قبل ما يتبني عليه تقرير.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "لو النتيجة فاضية وانت متأكد إن فيه بيانات، شيل الشروط واحد واحد لحد ما تلاقي المانع.",
    "en": "Remove criteria one at a time.",
    "plain": "لو النتيجة فاضية، شيل الشروط واحد واحد لحد ما تلاقي الشرط اللي بيمنع.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "مقارنة تواريخ من غير وقت: DateValue([DateTime]) بيرجع التاريخ بس.",
    "en": "DateValue strips the time.",
    "plain": "التاريخ مع الوقت بيتقارن غلط، فاستخدم دالة التاريخ بس لو بتقارن أيام.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "سجلات الشهر الحالي: Month([Date])=Month(Date()) And Year([Date])=Year(Date()).",
    "en": "Current month filter.",
    "plain": "سجلات الشهر الحالي محتاجة شرطين: الشهر والسنة، وإلا بتجيب نفس الشهر من سنين تانية.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "الاستعلام ممكن يكون مصدر بيانات لنموذج أو تقرير، وأي تعديل فيه بيظهر فيهم.",
    "en": "A query can be a record source.",
    "plain": "الاستعلام مصدر بيانات للنماذج والتقارير، فأي تعديل فيه بيظهر فيهم.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   }
  ],
  "expressions": [
   {
    "ar": "التعبير (Expression) معادلة بتبدأ بـ = أو باسم حقل، وبترجع قيمة واحدة.",
    "en": "An expression returns a single value.",
    "plain": "التعبير بيرجع قيمة واحدة، وبيبدأ بعلامة = أو باسم حقل.",
    "kind": "def",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "عشان تبني تعبير من غير حفظ: Expression Builder من زر ... في أي خانة، وبيوريك الحقول والدوال.",
    "en": "Expression Builder helps you write one.",
    "plain": "باني التعبير بيوريك الحقول والدوال، فبتختار بدل ما تحفظ الأسماء.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5",
    "path": "أي خانة تعبير > ... (Expression Builder)"
   },
   {
    "ar": "علامة & بتوصل نصين: [FirstName] & \" \" & [LastName].",
    "en": "& joins text with a space.",
    "plain": "علامة & بتوصل النصوص، والمسافة بينهم لازم تتكتب بين علامتي تنصيص.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "& بتتعامل مع Null كأنه نص فاضي، لكن + بترجع Null لو فيه Null؛ فاستخدم & للنصوص دايماً.",
    "en": "& treats Null as empty; + can return Null.",
    "plain": "علامة + بترجع فراغ لو فيه فراغ، فاستخدم & للنصوص عشان النتيجة تبقى مضمونة.",
    "kind": "def",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "العمليات الحسابية: + و- و* و/ ، والقوسين بيحددوا الأولوية: ([Price]-[Cost])*[Qty].",
    "en": "Arithmetic with parentheses for order.",
    "plain": "الأقواس في المعادلة بتحدد الأولوية، وإلا الضرب بيسبق الجمع.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "القسمة الصحيحة بـ \\ والباقي بـ Mod: 7 Mod 2 = 1.",
    "en": "\\ is integer division, Mod is the remainder.",
    "plain": "القسمة الصحيحة بترمي الكسر، والباقي بيفيد في معرفة الزوجي والفردي.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "IIf(شرط; قيمة لو صح; قيمة لو غلط) هو الشرط في تعبير واحد.",
    "en": "IIf(condition; true value; false value).",
    "plain": "دالة الشرط بترجع قيمة أو قيمة تانية، وده بيوفر كتابة معادلتين.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "تقدير الدرجة: IIf([Grade]>=50;\"ناجح\";\"راسب\").",
    "en": "IIf([Grade]>=50;\"Pass\";\"Fail\").",
    "plain": "الشرط على الدرجة بيطلع ناجح أو راسب، وده أبسط استخدام للدالة.",
    "kind": "example",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "IIf ممكن يتداخل: IIf([Grade]>=85;\"ممتاز\";IIf([Grade]>=50;\"ناجح\";\"راسب\")).",
    "en": "Nested IIf for three bands.",
    "plain": "التداخل بيديك تدرج في التقييم، بس بيصعب القراءة بعد مستويين.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Nz([Field];0) بتحول Null لصفر، ومهمة في الجمع لأن Null بيفسد النتيجة.",
    "en": "Nz([Field];0) turns Null into 0.",
    "plain": "تحويل الفراغ لصفر ضروري في الجمع، لأن أي فراغ بيفسد المجموع كله.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Nz على نص: Nz([Notes];\"لا يوجد\") عشان الخانة الفاضية تظهر بكلام مفهوم.",
    "en": "Nz on text gives a readable default.",
    "plain": "تحويل الفراغ لنص مفهوم بيخلي التقرير يتقري، بدل خانة فاضية.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "IsNull([Field]) بترجع True لو الحقل فاضي، وبتستخدم في IIf.",
    "en": "IsNull() tests for an empty field.",
    "plain": "اختبار الفراغ بيرجع صح أو خطأ، وبيتستخدم جوه دالة الشرط.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Date() تاريخ النهاردة من غير وقت، وNow() التاريخ مع الوقت.",
    "en": "Date() is today; Now() includes the time.",
    "plain": "دالة التاريخ بترجع اليوم بس، ودالة الوقت بترجع اليوم مع الساعة.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Year([Date]) وMonth([Date]) وDay([Date]) بيرجعوا أجزاء التاريخ كأرقام.",
    "en": "Year, Month, Day return the parts.",
    "plain": "أجزاء التاريخ بترجع أرقام، فتقدر تجمع عليها أو تقارن.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "MonthName(Month([Date])) بيرجع اسم الشهر بالعربي أو الإنجليزي حسب إعدادات النظام.",
    "en": "MonthName(Month([Date])) gives the month name.",
    "plain": "اسم الشهر بيتحول من رقم لنص، وده أنفع في التقارير المطبوعة.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "WeekdayName(Weekday([Date])) بيرجع اسم اليوم.",
    "en": "WeekdayName(Weekday([Date])).",
    "plain": "اسم اليوم بيتحول من رقم لنص، زي الجمعة والسبت.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "DateAdd(\"d\";30;[Date]) بيضيف 30 يوم، و\"m\" بيضيف شهور، و\"yyyy\" سنين.",
    "en": "DateAdd(\"d\";30;[Date]) adds days.",
    "plain": "إضافة المدد بتتظبط بوحدة الزمن، فالفرق بين يوم وشهر في الحرف الأول.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "DateDiff(\"d\";[Start];[End]) بيرجع الفرق بالأيام، و\"yyyy\" بيرجع السنوات.",
    "en": "DateDiff(\"d\";[Start];[End]).",
    "plain": "الفرق بين تاريخين بيتحسب بالوحدة اللي تختارها، فالوحدة هي اللي بتحدد النتيجة.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "العمر: DateDiff(\"yyyy\";[BirthDate];Date()).",
    "en": "Age: DateDiff(\"yyyy\";[BirthDate];Date()).",
    "plain": "العمر بالسنين بيتحسب من تاريخ الميلاد لتاريخ النهاردة، وده اللي بيتكتب في الاستمارات.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "DateSerial(2026;5;12) بتبني تاريخ من أرقام، مفيدة لو السنة والشهر في حقول منفصلة.",
    "en": "DateSerial builds a date from parts.",
    "plain": "بناء تاريخ من سنة وشهر ويوم بيفيد لو البيانات متخزنة في حقول منفصلة.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Format([Date];\"yyyy-mm-dd\") بيرتب صح، وFormat([Date];\"dd/mm/yyyy\") للعرض.",
    "en": "Format sets how a value displays.",
    "plain": "التنسيق yyyy-mm-dd بيرتب صح، والتنسيق dd/mm/yyyy للعرض اليومي.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "في Format، الدقايق بـ nn مش mm، لأن mm معناها الشهر: \"hh:nn\".",
    "en": "In Format, minutes are nn; mm is the month.",
    "plain": "حرف n للدقايق في التنسيق، لأن m بيتفهم كشهر، وده غلط شائع في الأوقات.",
    "kind": "def",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "تنسيق الفلوس: Format([Amount];\"Currency\") أو \"#,##0.00\".",
    "en": "Format([Amount];\"Currency\").",
    "plain": "تنسيق العملة بيدي شكل الفواتير، والتنسيق الرقمي بيدي منزلتين بدون رمز.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "تنسيق النسبة: Format([Rate];\"Percent\") وبيظهر 0.15 كـ 15%.",
    "en": "Format([Rate];\"Percent\").",
    "plain": "النسبة بتتخزن كسر، فالتنسيق بيحولها لعرض مئوي من غير ما تغير القيمة.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Left([Name];3) أول تلات حروف، وRight([Name];2) آخر حرفين.",
    "en": "Left and Right take characters from each end.",
    "plain": "أول حروف الكود بتتاخد بالدالة اليسرى، وآخر الحروف بالدالة اليمنى.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Mid([Code];3;2) بياخد حرفين بداية من الحرف التالت.",
    "en": "Mid([Code];3;2) starts at the third character.",
    "plain": "استخراج جزء من النص بيبدأ من رقم الحرف، وده بيفيد في الأكواد الثابتة الشكل.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Len([Name]) عدد الحروف، وبيتستخدم للتحقق من طول الكود.",
    "en": "Len([Name]) counts characters.",
    "plain": "عدد الحروف بيكشف الأكواد الناقصة، زي رقم تليفون أقل من 11 رقم.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "InStr([Name];\" \") مكان أول مسافة، ومفيدة لو عايز تفصل الاسم الأول.",
    "en": "InStr finds the position of a character.",
    "plain": "مكان أول مسافة هو اللي بيحدد نهاية الاسم الأول، وده أساس فصل الاسم.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "الاسم الأول: Left([FullName];InStr([FullName];\" \")-1).",
    "en": "First name: Left([FullName];InStr([FullName];\" \")-1).",
    "plain": "الاسم الأول بيتاخد لحد المسافة، وده بيمنع دخول باقي الاسم في الحساب.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Trim([Name]) بيشيل المسافات الزيادة من الأول والآخر.",
    "en": "Trim removes outer spaces.",
    "plain": "المسافات الزيادة بتكسر المطابقة في البحث، وإزالتها أول خطوة في التنظيف.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "UCase([Code]) بيحول لحروف كبيرة، وLCase لحروف صغيرة.",
    "en": "UCase and LCase change case.",
    "plain": "تحويل الحروف لشكل واحد بيمنع التكرار الوهمي، زي Ali وali.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Replace([Phone];\" \";\"\") بيشيل المسافات من رقم التليفون.",
    "en": "Replace removes spaces from a number.",
    "plain": "المسافات في رقم التليفون بتخلي الأرقام مختلفة، وإزالتها بتوحّد الشكل.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Val(\"12abc\") بترجع 12، لأنها بتقرا الرقم من أول النص.",
    "en": "Val reads the number at the start of text.",
    "plain": "قراءة الرقم من أول النص بتتعامل مع النصوص اللي فيها حروف بعد الرقم.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "CStr بيحول لرقم لنص، وCDate لنص لتاريخ، وCLng لرقم صحيح طويل.",
    "en": "CStr, CDate, CLng convert types.",
    "plain": "التحويل بين الأنواع ضروري لما البيانات جاية كنص من استيراد.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Round([Price];2) بيدور لعدد المنازل المطلوب، وInt() بيقص الكسر لتحت.",
    "en": "Round and Int for rounding.",
    "plain": "التدوير بيحدد عدد المنازل، والقص بيرمي الكسر وياخد الجزء الصحيح.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Abs() القيمة المطلقة، وSgn() بتقول الإشارة (سالب أو موجب).",
    "en": "Abs and Sgn.",
    "plain": "القيمة المطلقة بتشيل الإشارة، والإشارة لوحدها بتقول موجب ولا سالب.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "DLookup(\"FieldName\";\"TableName\";\"ID=5\") بيجيب قيمة واحدة من جدول تاني.",
    "en": "DLookup returns one value from another table.",
    "plain": "البحث المباشر بيجيب قيمة واحدة من جدول تاني، وده أسرع من فتح النموذج.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "DCount(\"*\";\"Attendance\";\"StudentID=5\") بيعد السجلات المطابقة.",
    "en": "DCount counts matching records.",
    "plain": "عد السجلات من جدول تاني بيفيد في المؤشرات، زي عدد أيام الحضور.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "DSum(\"Amount\";\"Payments\";\"StudentID=5\") بيجمع من جدول تاني.",
    "en": "DSum sums from another table.",
    "plain": "الجمع من جدول تاني بيجيب الإجمالي، زي مجموع المدفوعات لطالب.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "دوال D بطيئة في الجداول الكبيرة؛ لو بتكررها كتير، استخدم استعلام مجمّع بدلها.",
    "en": "D functions are slow on big tables; use a grouped query.",
    "plain": "الدوال دي بتشتغل صف صف، فبتبطأ في الجداول الكبيرة، والاستعلام المجمّع أسرع.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "الشرط المنطقي: And وOr وNot، وبينهم أقواس عشان الأولوية تبقى واضحة.",
    "en": "And, Or, Not with parentheses.",
    "plain": "المنطق بيتركب بـ And وOr، والأقواس هي اللي تحدد الأولوية.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "المقارنة بترجع True أو False، وبتستخدم جوّا IIf أو في الفلترة.",
    "en": "Comparisons return True or False.",
    "plain": "المقارنة بترجع صح أو خطأ، وده اللي بيتستخدم في الشروط والفلترة.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "عشان تكتب علامة تنصيص جوّا نص: كررها \"\" أو استخدم Chr(34).",
    "en": "Use \"\" or Chr(34) for a quote inside text.",
    "plain": "علامة التنصيص جوه نص بتتكرر مرتين، وده أسهل من استخدام كود الحرف.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "اسم حقل فيه مسافة بيتكتب بين أقواس مربعة: [First Name].",
    "en": "Names with spaces go in square brackets.",
    "plain": "اسم الحقل بمسافة لازم يتكتب بين أقواس مربعة، وإلا التعبير يفشل.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "حقل من جدول تاني في تعبير: [TableName]![FieldName].",
    "en": "Reference another table's field.",
    "plain": "الحقل من جدول تاني بيتكتب بمسار الجدول والحقل، وده في الاستعلامات والماكرو.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "في نموذج، قيمة مربوطة بحقل تاني: =[Price]*[Qty] في Control Source.",
    "en": "A calculated control: =[Price]*[Qty].",
    "plain": "مربع النص في النموذج ممكن يحسب من حقول تانية في نفس السجل.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5",
    "path": "Form Design > Control Source"
   },
   {
    "ar": "في تذييل تقرير، الإجمالي: =Sum([Amount])، والعدد: =Count(*).",
    "en": "In a report footer: =Sum([Amount]).",
    "plain": "تذييل التقرير بيجمع أو بيعد السجلات، وده اللي بيطلع في آخر الصفحة.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5",
    "path": "Report Design > Control Source"
   },
   {
    "ar": "الإجمالي مع Null: =Sum(Nz([Amount];0)) عشان الصفوف الفاضية ماتفسدش الناتج.",
    "en": "=Sum(Nz([Amount];0)) ignores empty rows.",
    "plain": "الفراغ في الجمع بيفسد النتيجة، فتحويله لصفر قبل الجمع ضروري.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "النسبة من الإجمالي: =[Amount]/Sum([Amount])، وبعدها Format = Percent.",
    "en": "Share of total: =[Amount]/Sum([Amount]).",
    "plain": "النسبة من الإجمالي محتاجة القسمة على المجموع، والتنسيق بيظهرها مئوية.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5",
    "path": "Report Design > Format > Percent"
   },
   {
    "ar": "RunningSum في تقرير بيجمع تراكمي من أول الصفحة لحد السطر الحالي.",
    "en": "RunningSum adds a running total.",
    "plain": "الجمع التراكمي في التقرير بيتراكم سطر سطر، وده أساس كشف الرصيد.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5",
    "path": "Text box > Property Sheet > Running Sum"
   },
   {
    "ar": "لو التعبير بيرجع #Error، فيه اسم حقل غلط أو قسمة على صفر؛ قسم على IIf([Qty]=0;0;[Qty]).",
    "en": "#Error means a bad name or a divide by zero.",
    "plain": "الخطأ في التعبير بيطلع من اسم حقل غلط أو قسمة على صفر، والحل حماية القسمة.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "لو التعبير بيرجع #Name?، غالباً حقل أو دالة مكتوبة غلط في Control Source.",
    "en": "#Name? means a misspelt field or function.",
    "plain": "علامة الاستفهام معناها الاسم مش معروف للبرنامج، فراجع اسم الحقل أو الدالة.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "لو التعبير بيرجع #### فالمساحة صغيرة مش التعبير غلط؛ كبّر عرض المربع.",
    "en": "#### means the control is too narrow.",
    "plain": "المربعات الزيادة معناها العرض ضيق، مش إن التعبير غلط.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "قبل ما تستخدم تعبير في تقرير، جرّبه في استعلام وشوف أول النتايج.",
    "en": "Test an expression in a query first.",
    "plain": "تجربة التعبير في استعلام الأول بتوفر وقت، لأن التقرير بيبطأ الاختبار.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "التعبير في الاستعلام بيتحسب وقت التشغيل، فمابيتخزنش ومابيتحدثش لوحده في الجدول.",
    "en": "A query expression is computed at run time.",
    "plain": "التعبير في الاستعلام بيتحسب كل مرة، فمابيتخزنش ومابيتحدثش في الجدول.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "لو عايز القيمة تتخزن، حقل Calculated في الجدول، ولو عايزها تتحسب دلوقتي، استعلام.",
    "en": "Stored: calculated field. Live: query expression.",
    "plain": "لو محتاج القيمة تتخزن، حقل محسوب في الجدول، ولو محتاجها دلوقتي، استعلام.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "تعبير بيجمع نص وتاريخ: \"تم التسجيل في \" & Format([Date];\"dd/mm/yyyy\").",
    "en": "Text with a formatted date.",
    "plain": "دمج النص مع التاريخ بيتعمل بتنسيق التاريخ الأول، وإلا الشكل يطلع غريب.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "عشان تحول رقم لكلام: IIf([Paid]=True;\"مدفوع\";\"غير مدفوع\").",
    "en": "Turn a Yes/No into words.",
    "plain": "تحويل القيمة المنطقية لكلام مفهوم بيخلي التقرير يتقري.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "حساب الخصم: [Price]*(1-[Discount])، وخلي Discount نسبة 0.1 مش 10.",
    "en": "Discount: [Price]*(1-[Discount]).",
    "plain": "الخصم كنسبة كسر بيمنع الغلط، لأن 10% بتتكتب 0.1 مش 10.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "حساب الضريبة: [Price]*1.14 لو الضريبة 14%.",
    "en": "Tax: [Price]*1.14.",
    "plain": "الضريبة بتتحسب بالضرب في واحد زائد النسبة، وده بيجيب السعر النهائي.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "خلي أسماء التعبيرات واضحة ومن غير مسافات: TotalAmount مش Total Amount.",
    "en": "Name expressions without spaces.",
    "plain": "أسماء التعبيرات من غير مسافات بتشتغل في التقارير والاستعلامات من غير أقواس.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   }
  ],
  "action_queries": [
   {
    "ar": "استعلام العمل بيغيّر البيانات: Make Table وAppend وUpdate وDelete، وكلهم بيعدّلوا مش بس بيعرضوا.",
    "en": "Action queries change data: Make Table, Append, Update, Delete.",
    "plain": "استعلامات العمل بتعدل البيانات، فمفيش رجوع بعد التشغيل.",
    "kind": "def",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "قبل أي استعلام عمل: خد نسخة احتياطية من القاعدة، لأن مفيش Undo بعد التشغيل.",
    "en": "Back up first; there is no Undo after running.",
    "plain": "النسخة الاحتياطية قبل استعلام العمل هي الحماية الوحيدة، لأن مفيش تراجع.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "File > Save As > Back Up Database"
   },
   {
    "ar": "عشان تعمل استعلام حذف: Create > Query Design، ضيف الجدول، Design > Delete.",
    "en": "Design > Delete makes a delete query.",
    "plain": "استعلام الحذف بيتعمل من تصميم الاستعلام، وبيفتح صف الحذف في الشبكة.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Query Design > Design > Delete"
   },
   {
    "ar": "في استعلام الحذف، صف Criteria بيحدد اللي هيتمسح، وصف Delete بيقول من أنهي جدول.",
    "en": "Criteria picks the rows; the Delete row picks the table.",
    "plain": "الشرط بيحدد الصفوف، وصف الحذف بيحدد الجدول، ولو الجدول غلط البيانات تروح.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "قبل تنفيذ الحذف، بدّل لـ Datasheet View وشوف الصفوف اللي هتتمسح بالظبط.",
    "en": "Switch to Datasheet View to preview the rows.",
    "plain": "معاينة الصفوف قبل التنفيذ بتكشف الشرط الغلط قبل ما البيانات تتمسح.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Home > View > Datasheet View"
   },
   {
    "ar": "لو استعلام الحذف بيربط جدولين، حدد * من الجدول اللي عايز تحذف منه بس، وإلا النتيجة تبقى غلط.",
    "en": "With a join, delete from one table's * only.",
    "plain": "لو الجدولين مربوطين، حدد النجوم من الجدول الهدف بس، وإلا الحذف يبقى غير متوقع.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "عشان تعمل استعلام تحديث: Design > Update، وبيظهر صف Update To.",
    "en": "Design > Update adds the Update To row.",
    "plain": "استعلام التحديث بيغير قيم موجودة، وبيحتاج شرط يحدد الصفوف.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Query Design > Design > Update"
   },
   {
    "ar": "زيادة الأسعار 10%: في Update To اكتب [Price]*1.1، وفي Criteria حدد الصفوف اللي تتغير.",
    "en": "Update To [Price]*1.1 with a criteria row.",
    "plain": "معادلة الزيادة بتتكتب في عمود التحديث، والشرط بيحدد الصفوف اللي تتغير.",
    "kind": "example",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "لو نسيت تحط Criteria في استعلام تحديث، كل السجلات بتتغير — وده أشهر غلط في أكسس.",
    "en": "A missing criteria row updates every record.",
    "plain": "نسيان الشرط بيغير كل السجلات، وده أشهر غلط في أكسس ومابيرجعش.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "عشان تعمل استعلام إضافة: Design > Append، وبيظهر صف Append To لربط الحقول.",
    "en": "Design > Append maps the fields.",
    "plain": "استعلام الإضافة بيضيف صفوف لجدول موجود، وبيحتاج ربط الحقول.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Query Design > Design > Append"
   },
   {
    "ar": "في Append، كل حقل لازم يتقابل مع حقل من نفس النوع في الجدول الهدف، وإلا الصف بيفشل.",
    "en": "Append needs matching field types.",
    "plain": "في الإضافة كل حقل لازم يتقابل مع حقل من نفس النوع في الجدول الهدف، وإلا الصف بيفشل.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "عشان تعمل جدول جديد من نتيجة: Design > Make Table، وتكتب اسم الجدول الجديد.",
    "en": "Design > Make Table names the new table.",
    "plain": "الجدول الجديد بيتعمل من نتيجة الاستعلام، وبيبقى كائن مستقل بعد كده.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Query Design > Design > Make Table"
   },
   {
    "ar": "لو الجدول الهدف موجود، Make Table بيسألك تأكيد المسح قبل الإنشاء.",
    "en": "Make Table asks before overwriting.",
    "plain": "لو الجدول موجود، البرنامج بيسألك تأكيد المسح، فخد بالك من الاسم.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "لما تشغّل استعلام عمل، Access بيقولك عدد الصفوف اللي هتتأثر؛ اقرا الرقم قبل ما تضغط Yes.",
    "en": "Read the affected row count before confirming.",
    "plain": "عدد الصفوف اللي هتتأثر هو آخر فرصة تتأكد قبل التنفيذ.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "استعلام CrossTab بيعرض البيانات في جدول: صفوف وأعمدة وقيمة متجمعة.",
    "en": "A crosstab shows rows, columns and a value.",
    "plain": "الكروس تاب بيعرض البيانات في شكل جدول ملخص، وده اللي بيتقرا في التقارير.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Query Design > Design > Crosstab"
   },
   {
    "ar": "في CrossTab: Row Heading للصفوف، وColumn Heading للأعمدة، وValue للرقم المتجمع.",
    "en": "Row Heading, Column Heading, Value.",
    "plain": "الصفوف والأعمدة والقيمة هي التلاتة اللي بيحددوا شكل الكروس تاب.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "مثال كروس تاب: الطلاب في الصفوف، والشهور في الأعمدة، وعدد أيام الحضور في القيمة.",
    "en": "Students by month with attendance counts.",
    "plain": "الكروس تاب بيدي عدد الحضور لكل طالب في كل شهر، وده أنفع من قايمة طويلة.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "القيمة في CrossTab بتتحدد من صف Total: Count أو Sum أو Avg.",
    "en": "The Total row sets Count, Sum or Avg.",
    "plain": "وظيفة التجميع هي اللي بتحدد القيمة: عد أو جمع أو متوسط.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "لو الأعمدة كتير، CrossTab بيبقى عريض؛ حدد Top Values أو فلتر الفترة قبل التشغيل.",
    "en": "Limit the columns with a filter or Top Values.",
    "plain": "الأعمدة الكتيرة بتخلي الكروس تاب عريض، فحدد الفترة قبل التشغيل.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "عشان تجمع نص واحد من كذا صف، استخدم CrossTab أو تقرير مجمّع، مش Sum.",
    "en": "Use a crosstab or grouped report, not Sum.",
    "plain": "النصوص مش بتتجمع، فلو محتاج نص واحد من كذا صف استخدم طريقة تانية.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "استعلام Union بيدمج نتايج استعلامين، وبيتكتب في SQL View بس.",
    "en": "Union queries are written in SQL View.",
    "plain": "الاتحاد بين استعلامين بيتكتب في عرض الكود، ومابيتعملش من الشبكة.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Home > View > SQL View"
   },
   {
    "ar": "شرط Union: نفس عدد الأعمدة ونفس الأنواع وبنفس الترتيب في الاستعلامين.",
    "en": "Union needs the same columns in the same order.",
    "plain": "عدد الأعمدة وأنواعها لازم تتطابق، وإلا الاتحاد بيفشل.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "Union بيشيل الصفوف المكررة، وUnion All بيحتفظ بيها.",
    "en": "Union removes duplicates; Union All keeps them.",
    "plain": "الاتحاد بيشيل المكرر، والاتحاد الكامل بيحتفظ بيه، فاختار حسب الحاجة.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "في SQL، اسم الجدول أو الحقل اللي فيه مسافة بيتكتب بين أقواس مربعة [First Name].",
    "en": "Bracket names with spaces in SQL.",
    "plain": "الأقواس المربعة بتخلي الأسماء بمسافات تشتغل في الكود.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "جملة SELECT بتختار الأعمدة، وFROM الجدول، وWHERE الشرط، وORDER BY الترتيب.",
    "en": "SELECT, FROM, WHERE, ORDER BY.",
    "plain": "جملة الاستعلام بتتكون من اختيار وجدول وشرط وترتيب، وكل جزء له وظيفة.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "GROUP BY بيجمع، وHAVING بيحط شرط على المجموع، وWHERE على الصفوف قبل التجميع.",
    "en": "WHERE filters rows; HAVING filters groups.",
    "plain": "التجميع بيجمع، والشرط على المجموع بعد التجميع، والشرط على الصفوف قبله.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "استعلام Totals في التصميم بيترجم لـ GROUP BY في SQL، فتقدر تشوف الاتنين وتتعلم منهم.",
    "en": "The Totals row is a GROUP BY underneath.",
    "plain": "شبكة الإجمالي بتترجم لجملة تجميع، فمش محتاج تكتب الكود بإيدك.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "استعلام Pass-through بيبعت الكود لسيرفر SQL Server مباشرة، وبيحتاج اتصال ODBC.",
    "en": "Pass-through queries run on the server via ODBC.",
    "plain": "الاستعلام المباشر بيشتغل على السيرفر، وبيحتاج اتصال معرّف مسبقاً.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "Data Definition Query بيعمل جدول أو يعدل حقول بكود SQL، وبيتستخدم نادراً في الشغل اليومي.",
    "en": "Data definition queries create or alter tables.",
    "plain": "استعلام تعريف البيانات بيغير الهيكل بالكود، وده للحالات المتقدمة بس.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "قبل تشغيل استعلام عمل في قاعدة فيها بيانات حقيقية، جرّبه على نسخة من القاعدة.",
    "en": "Test action queries on a copy first.",
    "plain": "التجربة على نسخة من القاعدة بتحميك من غلط مابيرجعش.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "لو استعلام الحذف مامسحش حاجة، شوف الشرط: ممكن يكون تاريخ أو نص مش مطابق للشكل.",
    "en": "If a delete removes nothing, check the criteria format.",
    "plain": "لو الحذف مامسحش حاجة، الشرط مش مطابق، وغالباً التاريخ أو النص شكله مختلف.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "بعد استعلام تحديث كبير، اعمل Compact and Repair لأن الملف بيكبر بالحذف والتعديل.",
    "en": "Compact after big updates and deletes.",
    "plain": "الضغط والإصلاح بعد التعديل الكبير بيرجع حجم الملف لطبيعته.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "File > Info > Compact & Repair Database"
   },
   {
    "ar": "عشان تعمل زر بيشغل استعلام عمل، استخدم Command Button Wizard > Miscellaneous > Run Query.",
    "en": "A button can run an action query.",
    "plain": "زر يشغل استعلام عمل بيمنع المستخدم من فتح الاستعلام بالغلط.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Form Design > Command Button > Run Query"
   },
   {
    "ar": "لو عايز المستخدم مايشغّلش الاستعلام بالغلط، خلي الواجهة هي اللي تشغله، وشيله من لوحة التنقل بالاسم (ابدأ بـ usys أو خفيه).",
    "en": "Run action queries from a form, not the Navigation Pane.",
    "plain": "إخفاء الاستعلام من لوحة التنقل بيمنع التشغيل بالغلط، والواجهة هي اللي تشغله.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "قبل التحديث الجماعي، اعمل استعلام Select بنفس الشروط وعدّ الصفوف، وبعدها حوّله لـ Update.",
    "en": "Count the rows with a select query first.",
    "plain": "عد الصفوف بنفس الشرط قبل التحديث بيوريك حجم التغيير قبل ما يحصل.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "لو محتاج ترجع البيانات بعد تحديث غلط، مفيش Undo؛ النسخة الاحتياطية هي الحل الوحيد.",
    "en": "Only the backup can undo an action query.",
    "plain": "مفيش تراجع بعد التحديث الجماعي، فالنسخة الاحتياطية هي الحل الوحيد.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "استعلام إضافة بيضيف لجدول موجود، ومابيغيّرش السجلات القديمة.",
    "en": "Append adds rows and leaves existing ones.",
    "plain": "الإضافة بتزيد سجلات جديدة، والقديم بيفضل زي ما هو.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "لو الجدول الهدف فيه مفتاح أساسي، الصفوف المكررة بترفض، وده بيحميك من التكرار.",
    "en": "A primary key rejects duplicate appends.",
    "plain": "المفتاح الأساسي بيرفض المكرر، فالإضافة بتفشل لو السجل موجود.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "استعلام Make Table بياخد وقت في الجداول الكبيرة، وبيحجز مساحة جديدة في الملف.",
    "en": "Make Table takes time and space on big data.",
    "plain": "إنشاء جدول بياخد مساحة جديدة في الملف، فاعمل ضغط بعد كده.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "عشان تشوف عدد الصفوف قبل وبعد: Home > Records > Totals في ورقة البيانات.",
    "en": "Totals row shows the count.",
    "plain": "عدد الصفوف في ورقة البيانات بيتحسب بالصف الإجمالي، وده أسرع من العد.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Datasheet > Home > Records > Totals"
   },
   {
    "ar": "لو الاستعلام بطيء، شوف الشروط: الدوال على الحقل (زي Year([Date])) بتمنع استخدام الفهرس.",
    "en": "Functions on a field can stop the index being used.",
    "plain": "الدوال على الحقل بتمنع استخدام الفهرس، فالاستعلام بيبطأ.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "بدل Year([Date])=2026، استخدم Between #1/1/2026# And #31/12/2026# عشان الفهرس يشتغل.",
    "en": "A range lets the index work.",
    "plain": "المدى بين تاريخين بيستخدم الفهرس، فبيبقى أسرع من دالة السنة على الحقل.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "عشان تعمل تقرير شهري من بيانات متراكمة: استعلام بفلتر الشهر، والتقرير بيقرأ منه.",
    "en": "Filter the month in a query, then report on it.",
    "plain": "فلتر الشهر في الاستعلام هو اللي بيخلي التقرير الشهري صح.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "لو استعلام Union بيرفض التشغيل، اتأكد إن عدد الأعمدة متساوي وإن مفيش ORDER BY جوّا أحد الطرفين.",
    "en": "Union errors usually mean a column mismatch.",
    "plain": "الاتحاد بيرفض الترتيب جوه أحد الطرفين، فحط الترتيب في الآخر.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "بعد ما تخلص، احفظ استعلامات العمل بأسماء واضحة زي qryDeleteOldAttendance.",
    "en": "Name action queries clearly.",
    "plain": "أسماء استعلامات العمل الواضحة بتمنع تشغيل استعلام حذف بالغلط.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Ctrl+S"
   }
  ],
  "forms": [
   {
    "ar": "أسرع نموذج: اختار الجدول في لوحة التنقل > Create > Form، وبيفتح نموذج جاهز بحقوله كلها.",
    "en": "Select the table, then Create > Form.",
    "plain": "النموذج التلقائي أسرع بداية، وبعدها تعدل عليه من التصميم.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Create > Form"
   },
   {
    "ar": "Form Wizard بيسألك عن الحقول والتخطيط والاسم: Create > Form Wizard.",
    "en": "Create > Form Wizard asks for fields and layout.",
    "plain": "المعالج بيسأل عن الحقول والتخطيط، وبيطلع نموذج جاهز للتعديل.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Create > Form Wizard"
   },
   {
    "ar": "Blank Form بيفتح نموذج فاضي وانت تسحب الحقول من Field List.",
    "en": "Create > Blank Form starts empty.",
    "plain": "النموذج الفاضي بيديك تحكم كامل، لكن محتاج تسحب الحقول بنفسك.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Create > Blank Form"
   },
   {
    "ar": "Form Design بيديك شاشة تصميم كاملة من غير معالج، للمحترفين.",
    "en": "Create > Form Design is the empty designer.",
    "plain": "تصميم النموذج من الصفر بيحتاج خبرة، وبيوفر وقت بعدين في التعديل.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Create > Form Design"
   },
   {
    "ar": "Multiple Items بيعرض كل السجلات في نفس الشاشة، زي ورقة بيانات بس بتصميم.",
    "en": "Create > Multiple Items shows every record.",
    "plain": "عرض كل السجلات في شاشة واحدة زي ورقة بيانات بس بتصميم أنضف.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Create > Multiple Items"
   },
   {
    "ar": "Split Form بيعرض نموذج فوق وورقة بيانات تحت، وبتتنقل من أي واحد فيهم.",
    "en": "Create > Split Form shows both views.",
    "plain": "النموذج المقسم بيوريك سجل واحد فوق وكل السجلات تحت، فتقدر تتنقل من أي مكان.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Create > Split Form"
   },
   {
    "ar": "Navigation Form بيعمل تبويبات للتنقل بين نماذج تانية، زي قائمة رئيسية.",
    "en": "Create > Navigation Form builds a menu.",
    "plain": "نموذج التنقل بيعمل تبويبات، وده أنفع للقوايم الرئيسية في التطبيق.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Create > Navigation Form"
   },
   {
    "ar": "النموذج بيقرأ بياناته من Record Source، وده ممكن يكون جدول أو استعلام.",
    "en": "Record Source is a table or a query.",
    "plain": "مصدر البيانات هو اللي بيحدد السجلات، ولو فاضي النموذج يبقى بلا بيانات.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form Design > Property Sheet > Data > Record Source"
   },
   {
    "ar": "لو النموذج مش بيوريك سجلات، أول حاجة تتأكد منها Record Source فاضي ولا لأ.",
    "en": "An empty form is usually an empty Record Source.",
    "plain": "لو النموذج فاضي، أول حاجة تتأكد منها مصدر البيانات، مش الحقول.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تضيف حقل موجود في المصدر: Design > Add Existing Fields، وبعدها اسحبه على النموذج.",
    "en": "Design > Add Existing Fields.",
    "plain": "الحقول بتتضاف من قائمة الحقول الموجودة، وبتتسحب على الشاشة.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form Design > Design > Add Existing Fields"
   },
   {
    "ar": "Add Existing Fields بيشتغل لو Record Source متحدد، وإلا القائمة بتبقى فاضية.",
    "en": "The field list needs a Record Source.",
    "plain": "قائمة الحقول بتبقى فاضية لو مفيش مصدر بيانات، فحدده الأول.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تضيف كنترول جديد: Design tab > أدوات زي Text Box وCombo Box وCheck Box وButton.",
    "en": "Design tab adds controls.",
    "plain": "أدوات التصميم بتضيف مربعات نص وقوايم وأزرار، وكلها كنترولات.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form Design > Design > Controls"
   },
   {
    "ar": "زر Use Control Wizards بيخلي المعالج يظهر لما تضيف كنترول، ولو مقفول بتحطه يدوي.",
    "en": "Use Control Wizards toggles the wizard.",
    "plain": "المعالج بيسأل خطوة خطوة، ولو قفلته بتحط الكنترول يدوي.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form Design > Design > Use Control Wizards"
   },
   {
    "ar": "الكنترول المربوط (Bound) ليه Control Source بحقل، وغير المربوط (Unbound) بيستخدم للحساب أو البحث.",
    "en": "Bound controls read a field; unbound ones compute or search.",
    "plain": "الكنترول المربوط بياخد قيمته من حقل، وغير المربوط بيتحسب أو بيتكتب فيه.",
    "kind": "def",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تربط كنترول بحقل: Property Sheet > Data > Control Source، وبعدها اختار الحقل.",
    "en": "Control Source binds a control.",
    "plain": "مصدر الكنترول هو اللي بيربطه بالحقل، ولو مش متحدد يبقى كنترول حر.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Control > Property Sheet > Control Source"
   },
   {
    "ar": "الليبل (Label) نص ثابت، ومابيرتبطش بحقل، وبيتستخدم لعناوين الحقول.",
    "en": "A label is static text.",
    "plain": "الليبل نص ثابت، ومابيتأثرش بالتنقل بين السجلات.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تغير الليبل المربوط بحقل: اكتب فيه مباشرة، لكن ده بيغير العنوان بس مش اسم الحقل.",
    "en": "Editing the label changes only the caption.",
    "plain": "تغيير الليبل بيغير العنوان بس، واسم الحقل في الجدول بيفضل زي ما هو.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تحسب في النموذج: كنترول غير مربوط وControl Source زي =[Price]*[Qty].",
    "en": "A calculated control: =[Price]*[Qty].",
    "plain": "الكنترول غير المربوط بيحسب من حقول نفس السجل، زي الإجمالي.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Control > Control Source"
   },
   {
    "ar": "عشان تجمع في التذييل: Form Footer > كنترول بـ =Sum([Amount])، وبتحتاج تظهر التذييل من Design > Form Header/Footer.",
    "en": "=Sum([Amount]) in the form footer.",
    "plain": "التذييل لازم يظهر من التصميم الأول، وإلا المجموع مش هيبان.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Form Header/Footer"
   },
   {
    "ar": "التبويبات: Form Design > Design > Tab Control، وكل صفحة فيها كنترولاتها.",
    "en": "A Tab Control groups controls in pages.",
    "plain": "التبويبات بتنظم الشاشة لما الحقول كتير، وكل صفحة فيها حقولها.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Tab Control"
   },
   {
    "ar": "عشان تشيل صفحة تبويب: كليك يمين على التبويب > Delete Page، وبيمسح كنترولاتها معاها.",
    "en": "Delete Page removes its controls too.",
    "plain": "مسح الصفحة بيمسح كنترولاتها معاها، فخد بالك قبل الحذف.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Tab Control > right-click > Delete Page"
   },
   {
    "ar": "Combo Box بتخلي المستخدم يختار من قائمة، وRow Source بيحدد مصدر القائمة.",
    "en": "A combo box picks from a list.",
    "plain": "القائمة المنسدلة بتخلي الاختيار من قايمة، وده بيمنع الأخطاء الإملائية.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Combo Box > Property Sheet > Row Source"
   },
   {
    "ar": "Row Source Type بيحدد نوع المصدر: Table/Query أو Value List أو Field List.",
    "en": "Row Source Type: Table/Query, Value List, Field List.",
    "plain": "نوع المصدر بيحدد إذا كانت القايمة من جدول أو قيم مكتوبة أو حقول.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "Value List بتكتب فيها القيم بفاصلة منقوطة: \"حاضر\";\"غايب\";\"متأخر\".",
    "en": "A value list uses semicolons between items.",
    "plain": "قايمة القيم بتتكتب بفاصلة منقوطة، وكل قيمة بين علامتي تنصيص.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "Bound Column بيحدد أنهي عمود بيتخزن، وColumn Count عدد الأعمدة اللي بتظهر.",
    "en": "Bound Column and Column Count.",
    "plain": "العمود المخزن هو اللي بيتحفظ، والأعمدة المعروضة ممكن تكون أكتر.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "Column Widths بتخفي عمود بكتابة 0 لعرضه: 0cm;3cm بتخفي الأول وتظهر التاني.",
    "en": "Column Widths 0 hides a column.",
    "plain": "عرض العمود بصفر بيخفيه، وده اللي بيخلي القايمة تظهر باسم واحد.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "Limit To List = Yes بيمنع المستخدم يكتب قيمة مش في القائمة.",
    "en": "Limit To List = Yes blocks other entries.",
    "plain": "منع القيم برة القايمة بيمنع الإدخال الحر، وده أنضف للبيانات.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "List Box زي Combo Box بس بتعرض كل الاختيارات على طول من غير قائمة منسدلة.",
    "en": "A list box shows every option at once.",
    "plain": "القايمة العادية بتعرض الاختيارات كلها، والقائمة المنسدلة بتفتح عند الضغط.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > List Box"
   },
   {
    "ar": "Check Box مناسب لـ Yes/No، وToggle Button شكل تاني لنفس القيمة.",
    "en": "Check Box and Toggle Button are Yes/No controls.",
    "plain": "مربع الاختيار بيستخدم لقيمة نعم/لا، وبيبان كعلامة صح.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Check Box"
   },
   {
    "ar": "Option Group بتحط اختيار واحد من كذا اختيار، زي الحالة: حاضر/غايب/متأخر.",
    "en": "An option group allows one choice.",
    "plain": "مجموعة الخيارات بتخلي المستخدم يختار واحد بس، وده مناسب للحالات.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Option Group"
   },
   {
    "ar": "Command Button Wizard بيعمل أزرار جاهزة: حفظ، إضافة، حذف، فتح نموذج، تشغيل استعلام.",
    "en": "The Command Button Wizard writes the action.",
    "plain": "معالج الأزرار بيعمل الإجراء الجاهز، وممكن تعدل الكود بعدين.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Button"
   },
   {
    "ar": "زر إضافة سجل جديد: Command Button > Record Operations > Add New Record.",
    "en": "Add New Record button.",
    "plain": "زر الإضافة بيفتح سجل جديد فاضي، وده أنفع من التمرير لآخر سجل.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Button > Record Operations"
   },
   {
    "ar": "زر فتح نموذج تاني: Command Button > Form Operations > Open Form، وبتحدد النموذج.",
    "en": "Open Form button.",
    "plain": "زر فتح نموذج بيفتح نموذج تاني، وده أساس التنقل بين الشاشات.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Button > Form Operations"
   },
   {
    "ar": "زر إغلاق: Command Button > Form Operations > Close Form.",
    "en": "Close Form button.",
    "plain": "زر الإغلاق بيقفل النموذج، وممكن يسأل عن الحفظ.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Button > Form Operations"
   },
   {
    "ar": "لو الكنترولات مش مرتبة، استخدم Arrange tab: Align وSize/Space وTab Order.",
    "en": "Arrange tab aligns and spaces controls.",
    "plain": "المحاذاة والحجم والمسافات من تبويب الترتيب، وبتخلي الشاشة نضيفة.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form Design > Arrange"
   },
   {
    "ar": "Tab Order بيحدد ترتيب التنقل بـ Tab بين الحقول، وخليه مطابق لترتيب الإدخال الطبيعي.",
    "en": "Tab Order sets the Tab sequence.",
    "plain": "ترتيب التنقل هو ترتيب الـ Tab، ولو مش منطقي المستخدم بيتوه.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Arrange > Tab Order"
   },
   {
    "ar": "عشان تحاذي كنترولات: علم عليها كلها > Arrange > Align > Left.",
    "en": "Align Left lines them up.",
    "plain": "محاذاة الكنترولات من تبويب الترتيب، وبتشتغل على المحدد بس.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Arrange > Align"
   },
   {
    "ar": "Conditional Formatting بيلوّن الحقل حسب قيمته، زي الدرجة الحمرا لو أقل من 50.",
    "en": "Conditional Formatting colours by value.",
    "plain": "التنسيق الشرطي بيلوّن الحقل حسب قيمته، وده بيوصل المعلومة أسرع.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Format > Conditional Formatting"
   },
   {
    "ar": "عشان تغير شكل النموذج كله: Design > Themes، وبعدها اختار لون وخط.",
    "en": "Themes restyle the whole form.",
    "plain": "السمات بتغير شكل النموذج كله، فمش محتاج تنسق كل كنترول.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form Design > Design > Themes"
   },
   {
    "ar": "Default View بيحدد شكل الفتح: Single Form أو Continuous Forms أو Datasheet أو Split Form.",
    "en": "Default View sets how it opens.",
    "plain": "العرض الافتراضي هو اللي بيحدد شكل الفتح: سجل واحد أو كل السجلات.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form > Property Sheet > Format > Default View"
   },
   {
    "ar": "Caption بيحدد العنوان اللي بيظهر في شريط النموذج.",
    "en": "Caption is the form title.",
    "plain": "العنوان بيظهر في شريط النموذج، فخليه واضح.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form > Property Sheet > Format > Caption"
   },
   {
    "ar": "Data Entry = Yes بيخلي النموذج يفتح على سجل فاضي كل مرة، مفيد لنموذج تسجيل جديد.",
    "en": "Data Entry = Yes opens on a blank record.",
    "plain": "إدخال البيانات فقط بيفتح سجل جديد كل مرة، وده أنفع لشاشة تسجيل.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form > Property Sheet > Data > Data Entry"
   },
   {
    "ar": "Allow Edits وAllow Additions وAllow Deletions بيتحكموا في اللي المستخدم يقدر يعمله.",
    "en": "Allow Edits, Additions, Deletions.",
    "plain": "السماح بالتعديل والإضافة والحذف بيتحكم في صلاحيات المستخدم على النموذج.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "لو عايز نموذج للعرض بس، خلي Allow Edits = No وAllow Deletions = No.",
    "en": "Set the Allow properties to No for a read-only form.",
    "plain": "النموذج للعرض بس بيقفل التعديل والحذف، وده بيمنع الغلط في بيانات المراجعة.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "Subform بيعرض سجلات الجدول الابن جوّا نموذج الأب، زي حضور الطالب في نموذج الطالب.",
    "en": "A subform shows child records inside the parent form.",
    "plain": "النموذج الفرعي بيعرض أبناء السجل الحالي، زي حضور طالب واحد.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Subform/Subreport"
   },
   {
    "ar": "عشان تربط Subform: Link Master Fields وLink Child Fields بنفس حقل الربط.",
    "en": "Link Master and Child Fields join them.",
    "plain": "ربط النموذج الفرعي بيتم بحقل مشترك، وإلا بيعرض كل السجلات.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Subform Control > Property Sheet > Data"
   },
   {
    "ar": "لو الـ Subform مش بيعرض غير سجلات الأب، اتأكد من Link Master/Child.",
    "en": "Wrong links show the wrong child rows.",
    "plain": "لو النموذج الفرعي بيعرض كل حاجة، ربط الأب والابن هو المشكلة.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "Source Object في الـ Subform بيحدد أنهي نموذج بيتعرض جوّاه.",
    "en": "Source Object names the subform.",
    "plain": "مصدر النموذج الفرعي هو النموذج اللي بيتعرض جوّاه، فاختاره صح.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Subform Control > Property Sheet > Data > Source Object"
   },
   {
    "ar": "نموذج بحث: كنترول غير مربوط + زر، والاستعلام بيقرأ منه بـ [Forms]![frmSearch]![txtName].",
    "en": "A search form feeds the query from its control.",
    "plain": "نموذج البحث بيقرأ من خانة غير مربوطة، والاستعلام بيستخدم قيمتها.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تحدّث النتائج بعد الكتابة في خانة البحث: زر أو After Update ماكرو فيه Requery.",
    "en": "A Requery refreshes the results.",
    "plain": "تحديث النتائج بعد الكتابة بيتعمل بأمر إعادة الاستعلام، وإلا لازم تدوس بحث.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Control > Event > After Update > Requery"
   },
   {
    "ar": "Modal = Yes بيخلي النموذج لازم يتقفل قبل الرجوع للشاشة اللي وراه، مفيد لرسالة تأكيد.",
    "en": "Modal = Yes blocks the window behind.",
    "plain": "النموذج المشروط لازم يتقفل قبل الرجوع، وده مناسب لرسالة التأكيد.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form > Property Sheet > Other > Modal"
   },
   {
    "ar": "Pop Up = Yes بيخلي النموذج يظهر فوق كل النوافذ.",
    "en": "Pop Up = Yes keeps the form on top.",
    "plain": "النموذج المنبثق بيظهر فوق النوافذ التانية، وده بيلفت النظر.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تطبع النموذج: Ctrl+P، بس الأفضل تطبع تقرير مش نموذج.",
    "en": "Ctrl+P prints a form; prefer a report.",
    "plain": "طباعة النموذج مش أنفع من التقرير، لأن التقرير بيتحكم في الشكل.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Ctrl+P"
   },
   {
    "ar": "في Form View، شريط التنقل تحت فيه أسهم وعدد السجلات وخانة للانتقال لسجل معين.",
    "en": "The record navigator moves between records.",
    "plain": "شريط التنقل تحت بيوريك انت في سجل كام من كام، وبتتنقل منه.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form View > أسفل النموذج"
   },
   {
    "ar": "عشان تنقل لسجل معين بسرعة: Alt+F5، اكتب رقم السجل، Enter.",
    "en": "Alt+F5 jumps to a record number.",
    "plain": "الانتقال لسجل برقمه أسرع من التمرير، وده بيفيد في الجداول الكبيرة.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form View > Alt+F5"
   },
   {
    "ar": "عشان تفلتر في النموذج: Home > Sort & Filter > Filter، وبعدها تحط القيم.",
    "en": "Home > Sort & Filter > Filter.",
    "plain": "الفلترة في النموذج بتخليك تشوف سجلات معينة بس، والبيانات مش بتتمسح.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Home > Sort & Filter"
   },
   {
    "ar": "لو الفلتر ثابت، حطه في Filter property وActivate = Yes، فيتطبق أول ما النموذج يفتح.",
    "en": "The Filter property with Activate = Yes.",
    "plain": "الفلتر الثابت في خصائص النموذج بيتطبق أول ما يفتح، فمش محتاج المستخدم يفلتر كل مرة.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تحفظ النموذج: Ctrl+S، وسمّيه frm + الاسم، زي frmStudents.",
    "en": "Save as frmName.",
    "plain": "اسم النموذج بمقدمة واضحة بيساعدك تلاقيه في لوحة التنقل، زي frmStudents.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Ctrl+S"
   },
   {
    "ar": "Layout View بيسحب ويرتب بسهولة، وDesign View بيحدد الأماكن بالظبط.",
    "en": "Layout View drags; Design View positions precisely.",
    "plain": "عرض التخطيط للسحب والترتيب، وعرض التصميم للمقاسات الدقيقة.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Home > View"
   },
   {
    "ar": "لو الكنترول بيتحرك لوحده، شيل Layout من Arrange > Remove Layout، وبعدها رتّب يدوي.",
    "en": "Remove Layout frees the controls.",
    "plain": "الكنترول بيتحرك لوحده لما يكون في تخطيط، وشيل التخطيط بيديك حرية كاملة.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Arrange > Remove Layout"
   },
   {
    "ar": "عشان تعمل نموذج حضور سريع: نموذج على جدول Attendance مع Combo Box للطالب وCheck Box للحضور.",
    "en": "An attendance form with a student combo and a check box.",
    "plain": "نموذج الحضور السريع بيقلل الكتابة: اختيار طالب، علامة حضور، وتاريخ جاهز.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "في نموذج الحضور، Combo Box للطالب بيخزن StudentID ويعرض الاسم — ده أوضح من كتابة الرقم.",
    "en": "A student combo stores the id and shows the name.",
    "plain": "القائمة بتخزن رقم الطالب وتعرض اسمه، فالإدخال يبقى بالاسم والتخزين بالرقم.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تمنع حفظ سجل ناقص من النموذج: Validation Rule على الحقل، أو Before Update macro برسالة.",
    "en": "Validate at the field or in Before Update.",
    "plain": "قاعدة التحقق أو ماكرو قبل الحفظ بيمنعوا السجل الناقص من إنه يتخزن أصلاً.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Control > Event > Before Update"
   },
   {
    "ar": "قبل ما تسلم نموذج، جرّبه بـ Tab من أول حقل لآخره، وتأكد إن الترتيب منطقي.",
    "en": "Tab through the form before delivery.",
    "plain": "تجربة النموذج بالـ Tab من أول حقل لآخره بتكشف ترتيب مش منطقي قبل التسليم.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "لو النموذج بطيء في الشبكة، قلّل عدد السجلات في Record Source باستعلام مش بجدول كامل.",
    "en": "A filtered query is faster than a whole table.",
    "plain": "الاستعلام بدل الجدول بيرجع سجلات أقل، فالنموذج بيفتح أسرع على الشبكة.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تعرض صورة في النموذج: كنترول Image لصورة ثابتة، أو Attachment control لصورة لكل سجل.",
    "en": "Image for a fixed picture; Attachment per record.",
    "plain": "صورة ثابتة للشعار، وكنترول مرفقات لصورة لكل سجل، والفرق في النوع.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Image"
   },
   {
    "ar": "عشان تخفي كنترول من غير مسحه: Visible = No في Property Sheet.",
    "en": "Visible = No hides a control.",
    "plain": "إخفاء الكنترول بيخليه موجود وشغال، بس مش ظاهر للمستخدم.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تقفل نموذج بعد الحفظ: Command Button > Form Operations > Save Record ثم Close Form.",
    "en": "Save Record then Close Form buttons.",
    "plain": "زر الحفظ ثم الإغلاق بيمنع فقد التعديل، وده أنفع من إغلاق مباشر.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "اسم النموذج يظهر في العنوان، فخليه اسم مفهوم للمستخدم مش اسم تقني.",
    "en": "Make the caption user-facing.",
    "plain": "اسم النموذج بيظهر للمستخدم في العنوان، فخليه مفهوم مش اسم تقني.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   }
  ],
  "reports": [
   {
    "ar": "أسرع تقرير: اختار الجدول أو الاستعلام > Create > Report، وبيفتح تقرير جاهز بكل الحقول.",
    "en": "Select the source, then Create > Report.",
    "plain": "التقرير التلقائي أسرع بداية، وبعدها تظبط التجميع والترتيب.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Create > Report"
   },
   {
    "ar": "Report Wizard بيسألك عن الحقول والتجميع والترتيب والتخطيط: Create > Report Wizard.",
    "en": "Create > Report Wizard asks for fields, grouping, layout.",
    "plain": "المعالج بيسأل عن الحقول والتجميع والتخطيط، وبيطلع تقرير جاهز للتعديل.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Create > Report Wizard"
   },
   {
    "ar": "Blank Report بيبدأ تقرير فاضي وانت تسحب الحقول.",
    "en": "Create > Blank Report starts empty.",
    "plain": "التقرير الفاضي بيديك تحكم كامل، لكن محتاج تسحب الحقول.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Create > Blank Report"
   },
   {
    "ar": "Report Design هو المحرر الكامل للتقرير، وفيه كل الأقسام.",
    "en": "Create > Report Design is the full editor.",
    "plain": "تصميم التقرير فيه كل الأقسام، وهو المكان اللي بيتظبط فيه الشكل النهائي.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Create > Report Design"
   },
   {
    "ar": "Labels بيعمل تقرير ملصقات على مقاسات جاهزة (Avery) للطباعة.",
    "en": "Create > Labels builds a label sheet.",
    "plain": "تقرير الملصقات بيعتمد على مقاس الملصق الجاهز، فالاختيار الصح بيمنع الطباعة المزحلقة.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Create > Labels"
   },
   {
    "ar": "Record Source بيحدد مصدر بيانات التقرير، والأفضل استعلام منظّم بدل جدول خام.",
    "en": "Record Source is a table or query.",
    "plain": "الاستعلام المنظم أسرع وأوضح من الجدول الخام، لأنه بيرجع اللي محتاجه بس.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Report > Property Sheet > Data > Record Source"
   },
   {
    "ar": "أقسام التقرير: Report Header وPage Header وGroup Header وDetail وGroup Footer وPage Footer وReport Footer.",
    "en": "Report sections: report/page headers and footers, group headers and footers, detail.",
    "plain": "كل قسم في التقرير بيظهر في مكان مختلف، والفرق بينهم هو اللي بيحدد الشكل.",
    "kind": "def",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تظهر الترويسة والتذييل: Design > Group & Sort أو Arrange > Report Header/Footer.",
    "en": "Design > Report Header/Footer.",
    "plain": "الترويسة والتذييل مش ظاهرين افتراضياً، ولازم تظهرهم من التصميم.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Report Design > Arrange"
   },
   {
    "ar": "Report Header بيظهر مرة واحدة في أول التقرير، وPage Header في أول كل صفحة.",
    "en": "Report header once; page header on every page.",
    "plain": "ترويسة التقرير مرة واحدة، وترويسة الصفحة في كل صفحة، والفرق مهم في التقارير الطويلة.",
    "kind": "def",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "Detail هو الجزء اللي بيتكرر لكل سجل، وهو قلب التقرير.",
    "en": "The detail section repeats for each record.",
    "plain": "التفاصيل هي اللي بتتكرر لكل سجل، وأي حساب فيها بيتعمل سجل سجل.",
    "kind": "def",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تجمّع: Design > Group & Sort > Add a group، واختار الحقل اللي تجمّع عليه.",
    "en": "Group & Sort > Add a group.",
    "plain": "التجميع بيخلي التقرير يطلع في مجموعات، زي طالب وطالب، وده أساس التقارير المفيدة.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Report Design > Design > Group & Sort"
   },
   {
    "ar": "بعد التجميع، Group Header بيظهر مرة لكل مجموعة، وده مكان اسم الطالب أو الشهر.",
    "en": "The group header prints once per group.",
    "plain": "ترويسة المجموعة بتظهر مرة لكل مجموعة، فاسم الطالب بيتكتب مرة واحدة.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تجمع أرقام لكل مجموعة: كنترول في Group Footer بـ =Sum([Amount]).",
    "en": "=Sum([Amount]) in the group footer.",
    "plain": "المجموع في تذييل المجموعة بيجمع سجلات المجموعة بس، مش التقرير كله.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "الإجمالي العام في Report Footer، والعدد في أي قسم بـ =Count(*).",
    "en": "Grand total in the report footer.",
    "plain": "الإجمالي العام في تذييل التقرير، والعدد بيتحسب بأمر العد.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "الترتيب في التقرير بيتظبط من Group & Sort، ومش لازم يكون نفس ترتيب الاستعلام.",
    "en": "Report sorting lives in Group & Sort.",
    "plain": "ترتيب التقرير مستقل عن ترتيب الاستعلام، فتظبطه من أدوات التجميع والترتيب.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تبدأ كل مجموعة في صفحة جديدة: Group Header > Property Sheet > Force New Page = Before Section.",
    "en": "Force New Page starts each group on a new page.",
    "plain": "بداية صفحة جديدة لكل مجموعة بتخلي كل طالب في صفحة، وده للتقارير الرسمية.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Group Header > Property Sheet > Force New Page"
   },
   {
    "ar": "Repeat Section = Yes على Group Header بيخلي العنوان يتكرر في أول كل صفحة.",
    "en": "Repeat Section repeats the group header per page.",
    "plain": "تكرار ترويسة المجموعة بيخلي العنوان يظهر في أول كل صفحة، فالقارئ مايتوهش.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "Hide Duplicates = Yes على كنترول بيمنع تكرار نفس القيمة في صفوف متتالية.",
    "en": "Hide Duplicates removes repeated values.",
    "plain": "إخفاء المكرر بيمنع تكرار نفس القيمة في صفوف متتالية، والتقرير يبقى أنضف.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Control > Property Sheet > Format > Hide Duplicates"
   },
   {
    "ar": "أرقام الصفحات: كنترول في Page Footer بـ =\"صفحة \" & [Page] & \" من \" & [Pages].",
    "en": "Page numbers: =\"Page \" & [Page] & \" of \" & [Pages].",
    "plain": "أرقام الصفحات بتتكتب بتعبير بيستخدم رقم الصفحة والعدد الكلي.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Page Footer > Control Source"
   },
   {
    "ar": "تاريخ الطباعة: كنترول بـ =Date() في Page Header أو Report Header.",
    "en": "=Date() prints the date.",
    "plain": "تاريخ الطباعة بيتحط بتعبير التاريخ في ترويسة الصفحة، فالتقرير يبان حديث.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Page Header > Control Source"
   },
   {
    "ar": "عشان تعرض العنوان: Report > Property Sheet > Format > Caption، وبيظهر في Report View.",
    "en": "The report Caption is its title.",
    "plain": "العنوان في خصائص التقرير بيظهر في العرض والطباعة، ومش بيتكتب في التصميم.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تعاين قبل الطباعة: Home > View > Print Preview، أو File > Print > Print Preview.",
    "en": "Home > View > Print Preview.",
    "plain": "المعاينة قبل الطباعة بتوريك الصفحات زي ما هتطلع، وده بيمنع طباعة ناقصة.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Home > View > Print Preview"
   },
   {
    "ar": "إعداد الصفحة: Design > Page Setup، وفيها Size وMargins وPrint Columns.",
    "en": "Design > Page Setup sets size, margins, columns.",
    "plain": "إعداد الصفحة فيه المقاس والهوامش والأعمدة، وكلهم بيأثروا على الشكل.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Report Design > Design > Page Setup"
   },
   {
    "ar": "لو التقرير بيطلع على صفحتين وهو المفروض صفحة واحدة، صغّر الهوامش أو غيّر الاتجاه لـ Landscape.",
    "en": "Narrow margins or switch to Landscape.",
    "plain": "التقرير اللي بيطلع صفحتين غالباً محتاج هوامش أصغر أو اتجاه أفقي.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Page Setup > Page > Landscape"
   },
   {
    "ar": "Keep Together = Yes على مجموعة بيخليها ماتتقطعش بين صفحتين.",
    "en": "Keep Together keeps a group on one page.",
    "plain": "الإبقاء مع بعض بيمنع المجموعة من إنها تتقطع بين صفحتين.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Group > Property Sheet > Keep Together"
   },
   {
    "ar": "Can Grow وCan Shrink بيخلوا الكنترول يكبر أو يصغر حسب النص، ومهم في الملاحظات الطويلة.",
    "en": "Can Grow and Can Shrink fit long text.",
    "plain": "الكبر والصغر التلقائي بيخلي الكنترول يمشي مع طول النص، ومهم في الملاحظات.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Control > Property Sheet > Format"
   },
   {
    "ar": "لو النص بيتقطع، شوف Can Grow = Yes وعرض الكنترول، مش بس حجم الخط.",
    "en": "Clipped text: check Can Grow and the control width.",
    "plain": "النص المقطوع سببه غالباً عدم السماح بالكبر، مش حجم الخط.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "Alternate Back Color في Detail بيعمل صفوف بلونين، وبيقرا أسهل بكتير.",
    "en": "Alternate Back Color stripes the rows.",
    "plain": "تبادل ألوان الصفوف بيسهل القراءة في التقارير الطويلة، وده مش زخرفة.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Detail > Property Sheet > Format"
   },
   {
    "ar": "Conditional Formatting في التقرير بيلوّن القيمة حسب شرط، زي الغياب بالأحمر.",
    "en": "Conditional Formatting colours values.",
    "plain": "التنسيق الشرطي بيلوّن القيمة حسب شرط، فالحضور والغياب يبانوا من نظرة.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Format > Conditional Formatting"
   },
   {
    "ar": "تخطيط Tabular بيحط كل حقل في عمود، وColumnar بيحط كل سجل في بلوك لوحده.",
    "en": "Tabular vs Columnar layout.",
    "plain": "التخطيط الجدولي بيحط الحقول في أعمدة، والعمودي بيحط كل سجل في بلوك.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "في معالج التقرير، Summary Options بتضيف Sum وAvg وMin وMax وعدد السجلات.",
    "en": "Summary Options adds totals in the wizard.",
    "plain": "خيارات الملخص بتضيف حسابات جاهزة، فمش محتاج تعمل كنترول لكل حساب.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "Summary Options فيها Show percent of total لعرض النسبة من الإجمالي.",
    "en": "Show percent of total adds a percentage.",
    "plain": "النسبة من الإجمالي بتظهر في الملخص، وده بيفيد في تقارير الأداء.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تعمل تقرير ملصقات: Create > Labels، اختار الشركة والمقاس، وبعدها الحقول اللي تتطبع.",
    "en": "Labels wizard: vendor, size, fields.",
    "plain": "الملصقات بتتعمل من المعالج بمقاس الشركة، وبعدها تضيف الحقول.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Create > Labels"
   },
   {
    "ar": "ملصقات العنوان محتاجة الاسم والعنوان والتليفون في نفس السطر أو أسطر متتالية، وده بيتظبط في التصميم.",
    "en": "Address labels need name, address, phone lines.",
    "plain": "العنوان على الملصق بيتظبط بترتيب الأسطر، وإلا الملصق يطلع ناقص.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "لو الملصقات طبعت مزحلقة، راجع Margins وColumn Spacing في Page Setup.",
    "en": "Skewed labels come from margins and column spacing.",
    "plain": "الملصقات المزحلقة سببها الهوامش ومسافات الأعمدة في إعداد الصفحة.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تصدّر PDF: External Data > Export > PDF or XPS، واختار مكان الملف.",
    "en": "External Data > Export > PDF or XPS.",
    "plain": "التصدير لملف PDF بيثبت الشكل، وده أنفع للإرسال والطباعة.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "External Data > Export > PDF or XPS"
   },
   {
    "ar": "عشان تصدّر لإكسل: External Data > Export > Excel، وخلي التنسيق مع البيانات لو محتاج.",
    "en": "External Data > Export > Excel.",
    "plain": "التصدير لإكسل بيساعد حد تاني يحلل الأرقام، وبتختار إذا التنسيق يمشي مع البيانات.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "External Data > Export > Excel"
   },
   {
    "ar": "الطباعة: Ctrl+P، وبعدها اختار الطابعة وعدد النسخ والمدى.",
    "en": "Ctrl+P prints.",
    "plain": "الطباعة من أي كائن، وبتختار الطابعة والنسخ والمدى.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Ctrl+P"
   },
   {
    "ar": "لو عايز تطبع صفحة واحدة للاختبار: في Print Preview اختار صفحة محددة من شريط التنقل.",
    "en": "Print a single page from Print Preview.",
    "plain": "طباعة صفحة واحدة للاختبار بتوفر ورق وحبر، وبتكشف الشكل بسرعة.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "Subreport بيحط تقرير جوّا تقرير، زي تفاصيل حضور كل طالب تحت اسمه.",
    "en": "A subreport nests a report inside another.",
    "plain": "التقرير الفرعي بيوري تفاصيل تحت كل أب، زي حضور طالب في تقرير الطلاب.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Design > Subreport"
   },
   {
    "ar": "عشان تربط Subreport: Link Master Fields وLink Child Fields بنفس المفتاح.",
    "en": "Link Master and Child Fields join it.",
    "plain": "ربط التقرير الفرعي بالمفتاح المشترك بيمنع ظهور تفاصيل مش بتاعت السجل.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "لو التقرير بيسأل عن معامل، ده لأن الاستعلام المصدر فيه معامل، وده طبيعي وقت الفتح.",
    "en": "A parameter prompt comes from the source query.",
    "plain": "سؤال المعامل طبيعي وقت الفتح، لأنه بيجي من الاستعلام المصدر.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تقرير لفترة محددة: استعلام بمعاملين [من تاريخ] و[إلى تاريخ]، والتقرير بيقرأ منه.",
    "en": "A query with two date parameters drives a period report.",
    "plain": "تقرير الفترة بيتعمل بمعاملين، والمستخدم بيكتب البداية والنهاية.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "لو التقرير فاضي، اتأكد إن الاستعلام المصدر بيرجع صفوف وقت التشغيل، مش بس في التصميم.",
    "en": "An empty report usually means the source returns nothing.",
    "plain": "التقرير الفاضي سببه غالباً إن الاستعلام المصدر مش بيرجع صفوف بالشروط الحالية.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "قبل التسليم، اعمل معاينة للصفحات كلها، وشوف آخر صفحة كمان مش الأولى بس.",
    "en": "Preview every page, not just the first.",
    "plain": "راجع كل الصفحات مش الأولى، لأن الغلط بيظهر في الآخر في الغالب.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "اسم التقرير خليه rpt + الاسم، زي rptMonthlyAttendance.",
    "en": "Name reports rptName.",
    "plain": "اسم التقرير بمقدمة واضحة بيساعدك تلاقيه في القايمة زي rptMonthlyAttendance.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "لو التقرير بيطبع أعمدة زيادة، شيل الحقول اللي مش مهمة من التصميم مش من الاستعلام.",
    "en": "Remove unneeded controls from the design.",
    "plain": "شيل الحقول من التصميم مش من الاستعلام، عشان البيانات تفضل متاحة لو احتجتها.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تحاذي الحقول في التقرير: علم عليها > Arrange > Align، وبعدها Size/Space للتوزيع.",
    "en": "Arrange > Align and Size/Space.",
    "plain": "المحاذاة والتوزيع في التقرير بتخلي الأعمدة على خط واحد، وده أهم من الزخرفة.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Arrange tab"
   },
   {
    "ar": "عشان تغير الخط في التقرير كله: علم على الكنترولات > Format > Font، أو عدّل الـ Theme.",
    "en": "Format > Font or the theme.",
    "plain": "الخط في التقرير بيتظبط للكنترولات المحددة أو من السمة، والاتنين بيعملوا نفس الشكل.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تضيف شعار المركز: Design > Logo، وبيدخل صورة في Report Header.",
    "en": "Design > Logo adds a picture.",
    "plain": "الشعار من زر الشعار بيتحط في ترويسة التقرير، فبيظهر في كل نسخة.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Report Design > Design > Logo"
   },
   {
    "ar": "Page Break control بيبدأ صفحة جديدة في المكان اللي تحطه فيه.",
    "en": "A Page Break control starts a new page.",
    "plain": "فاصل الصفحة بيبدأ صفحة جديدة في المكان اللي تحطه، وده بيفيد في التقسيم المنطقي.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Design > Insert Page Break"
   },
   {
    "ar": "في التقرير الطويل، Group Header المتكرر بيساعد القارئ يعرف هو في أنهي قسم.",
    "en": "Repeating group headers help long reports.",
    "plain": "الترويسة المتكررة في التقارير الطويلة بتخلي القارئ يعرف هو في أنهي قسم.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "لو الإجمالي بيطلع غلط، اتأكد إن كنترول الجمع في القسم الصح: Group Footer للمجموعة وReport Footer للإجمالي.",
    "en": "Totals must sit in the right section.",
    "plain": "الإجمالي الغلط سببه غالباً مكان كنترول الجمع: مجموعة ولا تقرير كله.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "Report View بيعرض التقرير تفاعلي من غير صفحات، وPrint Preview بيوريك الصفحات زي الطباعة.",
    "en": "Report View is interactive; Print Preview shows pages.",
    "plain": "عرض التقرير للتصفح، والمعاينة للطباعة، والفرق في الشكل والسرعة.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "قبل ما تبعت التقرير للمدير، صدّره PDF عشان التنسيق مايتغيرش على جهازه.",
    "en": "Send a PDF so the layout survives.",
    "plain": "الـ PDF بيثبت الشكل على أي جهاز، فالمدير بيشوف نفس اللي انت شوفته.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   }
  ],
  "shortcuts": [
   {
    "ar": "F11 بيخفي أو يظهر لوحة التنقل، وده أسرع من أي كليك.",
    "en": "Show or hide the Navigation Pane.",
    "plain": "إخفاء لوحة التنقل بيكسب مساحة للجدول، وده أسرع من تدوير في القوايم.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "F11",
    "where": "Access — أي نافذة قاعدة بيانات"
   },
   {
    "ar": "F4 بيفتح أو يقفل ورقة الخصائص (Property Sheet) للحقل أو الكنترول أو النموذج.",
    "en": "Show or hide the property sheet.",
    "plain": "ورقة الخصائص هي مكان كل الإعدادات، وفتحها وقفلها بالاختصار بيوفر وقت.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a2",
    "keys": "F4",
    "where": "Access — وضع التصميم أو ورقة البيانات"
   },
   {
    "ar": "F2 بينقل بين وضع التحرير (مؤشر الكتابة) ووضع التنقل (تحديد الخلية) في ورقة البيانات.",
    "en": "Switch between Edit and Navigation mode.",
    "plain": "التبديل بين الكتابة والتنقل بيمنع الغلط، لأن الكتابة فوق خلية مش مقصودة بتغيّر البيانات.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "F2",
    "where": "Access — Datasheet View وDesign View"
   },
   {
    "ar": "F5 بينقلك من وضع تصميم النموذج لـ Form View عشان تجربه.",
    "en": "Switch to Form View from the form's design.",
    "plain": "التنقل من التصميم للعرض بيخليك تجرب الشكل على طول بعد أي تعديل.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a6",
    "keys": "F5",
    "where": "Access — نموذج في Design View"
   },
   {
    "ar": "Alt+F5 بيفتح خانة رقم السجل، تكتب الرقم وتضغط Enter فتنتقل له.",
    "en": "Go to a specific record number.",
    "plain": "الانتقال لسجل برقمه أسرع من التمرير، خصوصاً في الجداول الكبيرة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Alt+F5",
    "where": "Access — Datasheet View وForm View"
   },
   {
    "ar": "Ctrl+F بيفتح Find، وبتقدر تدور على قيمة في الجدول أو النموذج.",
    "en": "Open Find.",
    "plain": "البحث بيلاقي قيمة في الجدول أو النموذج، وبيوفر تنزل سجل سجل.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+F",
    "where": "Access — Datasheet View وForm View"
   },
   {
    "ar": "Ctrl+S بيحفظ تصميم الكائن أو تعديلات البيانات.",
    "en": "Save the object.",
    "plain": "الحفظ بيشمل التصميم والبيانات، وأكسس مابيحفظش لوحده في التصميم.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Ctrl+S",
    "where": "Access — أي كائن"
   },
   {
    "ar": "Ctrl+O بيفتح قاعدة بيانات موجودة.",
    "en": "Open an existing database.",
    "plain": "فتح قاعدة موجودة من غير ما تقفل البرنامج، وده بيفيد وانت بتقارن قاعدتين.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Ctrl+O",
    "where": "Access — أي وقت"
   },
   {
    "ar": "Ctrl+N بيعمل قاعدة بيانات جديدة.",
    "en": "Create a new database.",
    "plain": "قاعدة جديدة بتفتح من الصفر، ومنها تبدأ التصميم.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Ctrl+N",
    "where": "Access — أي وقت"
   },
   {
    "ar": "F12 بيفتح Save As، وده مختلف عن Ctrl+S اللي بيحفظ في نفس المكان.",
    "en": "Open Save As.",
    "plain": "الحفظ باسم بيعمل نسخة، والحفظ العادي بيكتب في نفس الملف.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "F12",
    "where": "Access — أي كائن"
   },
   {
    "ar": "Ctrl+; بيحط تاريخ النهاردة في الحقل بالشكل الصح من غير كتابة.",
    "en": "Insert the current date.",
    "plain": "تاريخ النهاردة بيتحط بالشكل الصح من إعدادات النظام، فمش محتاج تكتبه.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+;",
    "where": "Access — Datasheet View وForm View"
   },
   {
    "ar": "Ctrl+Shift+: بيحط الوقت الحالي في الحقل.",
    "en": "Insert the current time.",
    "plain": "الوقت الحالي بيتحط بالشكل الصح، وده بيفيد في سجلات الحضور.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+Shift+:",
    "where": "Access — Datasheet View وForm View"
   },
   {
    "ar": "Ctrl+' بينسخ قيمة نفس الحقل من السجل السابق، مفيد في إدخال حضور متشابه.",
    "en": "Insert the value from the same field in the previous record.",
    "plain": "نسخ القيمة من السجل السابق بيوفر كتابة نفس القيمة في سجلات متتالية.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+'",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "Ctrl++ بيضيف سجل جديد، وبينقلك ليه على طول.",
    "en": "Add a new record.",
    "plain": "إضافة سجل جديد بتنقلك ليه على طول، فمش محتاج تنزل لآخر الجدول.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl++",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "Ctrl+- بيمسح السجل الحالي، وبيسألك تأكيد قبل الحذف.",
    "en": "Delete the current record.",
    "plain": "مسح السجل بيسأل تأكيد، وبيمسح السجل اللي انت واقف عليه بس.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+-",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "Shift+Enter بيحفظ التغييرات في السجل الحالي من غير ما تسيبه.",
    "en": "Save changes to the current record.",
    "plain": "حفظ السجل من غير ما تسيبه بيمنع فقد البيانات لو التطبيق قفل.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Shift+Enter",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "Ctrl+Alt+Space بيحط القيمة الافتراضية للحقل بدل ما تكتبها.",
    "en": "Insert the field's default value.",
    "plain": "القيمة الافتراضية بتتحط بضغطة، وده أسرع من كتابتها كل مرة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+Alt+Space",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "Esc مرة بترجع الحقل زي ما كان، ومرتين بترجع السجل كله.",
    "en": "Undo the field, then the record.",
    "plain": "الرجوع خطوة في الحقل، وخطوتين في السجل كله، وده أنفع من الحفظ بالغلط.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Esc",
    "where": "Access — Datasheet View وForm View"
   },
   {
    "ar": "Ctrl+Z بيرجع آخر كتابة، وده Undo في أكسس.",
    "en": "Undo typing.",
    "plain": "التراجع بيرجع آخر كتابة، بس مابيرجعش سجل متمسح بعد الحفظ.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+Z",
    "where": "Access — الحقول وأوراق البيانات"
   },
   {
    "ar": "Ctrl+Home بينقلك لأول حقل في أول سجل، وCtrl+End لآخر حقل في آخر سجل.",
    "en": "First field of the first record / last field of the last record.",
    "plain": "أول حقل في أول سجل وآخر حقل في آخر سجل، وده أسرع تنقل في جدول كبير.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+Home · Ctrl+End",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "Ctrl+Up بينقلك لنفس الحقل في أول سجل، وCtrl+Down لآخر سجل.",
    "en": "Same field in the first or last record.",
    "plain": "الانتقال بين أول وآخر سجل في نفس الحقل، وده بيفيد في المقارنة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+↑ · Ctrl+↓",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "Page Up وPage Down بيتنقلوا شاشة كاملة فوق أو تحت في ورقة البيانات.",
    "en": "Move one screen up or down.",
    "plain": "التنقل شاشة كاملة بيسرّع المراجعة، ومش بيتنقل سجل سجل.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Page Up · Page Down",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "Ctrl+Space بيعلم على العمود كله، وبعدها تقدر تنسخه أو تمسحه.",
    "en": "Select the whole column.",
    "plain": "تحديد العمود كله بيساعد في النسخ أو التنسيق، وخد بالك من المسح.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+Space",
    "where": "Access — Datasheet View (وضع التنقل)"
   },
   {
    "ar": "Ctrl+A بيعلم كل السجلات، مفيد للنسخ لبرنامج تاني.",
    "en": "Select all records.",
    "plain": "تحديد كل السجلات مفيد للنسخ، لكنه خطر مع الحذف.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+A",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "F8 بيشغل Extend Mode لتحديد نطاق بالكيبورد، وShift+F8 بيرجع خطوة.",
    "en": "Turn on Extend mode.",
    "plain": "وضع التمديد بيحدد نطاق بالكيبورد، وده أسرع من السحب بالماوس.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "F8 · Shift+F8",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "F6 بينقل التركيز بين أجزاء النافذة: لوحة التنقل، الجدول، والشبكة.",
    "en": "Move focus to another pane.",
    "plain": "التنقل بين أجزاء النافذة بيساعدك تشتغل بالكيبورد في الشاشة كلها.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "F6",
    "where": "Access — أي نافذة"
   },
   {
    "ar": "Shift+F10 بيفتح قائمة الكليك اليمين للعنصر المحدد.",
    "en": "Open the shortcut menu.",
    "plain": "قائمة الكليك اليمين بتفتح بالكيبورد، فمش محتاج ماوس.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Shift+F10",
    "where": "Access — أي مكان"
   },
   {
    "ar": "Alt+H بيوديك لتبويب Home، وAlt+C لتبويب Create.",
    "en": "Go to the Home or Create tab.",
    "plain": "الاختصارات دي بتفتح تبويبات الشريط، ومنها توصل لكل الأوامر.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Alt+H · Alt+C",
    "where": "Access — الشريط العلوي"
   },
   {
    "ar": "Alt+X بيوديك لتبويب External Data، وAlt+Y,1 لتبويب Database Tools.",
    "en": "Go to External Data or Database Tools.",
    "plain": "الاختصارين بيفتحوا البيانات الخارجية وأدوات القاعدة، وده أسرع من الماوس.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Alt+X · Alt+Y,1",
    "where": "Access — الشريط العلوي"
   },
   {
    "ar": "Alt+Q بيفتح Tell me للبحث عن أي أمر بالاسم.",
    "en": "Open the Tell me box.",
    "plain": "Tell me بيدور على الأمر بالاسم، وده أسرع طريقة توصل لحاجة مش عارف مكانها.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Alt+Q",
    "where": "Access — الشريط العلوي"
   },
   {
    "ar": "Alt لوحده بيظهر KeyTips على الشريط، وبعدها تضغط حرف التبويب.",
    "en": "Show the ribbon KeyTips.",
    "plain": "مفاتيح التبويبات بتظهر بالضغط على Alt، وبعدها حرف التبويب.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Alt",
    "where": "Access — الشريط العلوي"
   },
   {
    "ar": "F1 بيفتح نافذة المساعدة، ولو دورت فيها على اسم الأمر بتلاقي مكانه.",
    "en": "Open Help.",
    "plain": "المساعدة بتبين مكان الأمر، وده أسرع من تدور في التبويبات.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "F1",
    "where": "Access — أي وقت"
   },
   {
    "ar": "Alt+F4 بيقفل أكسس، وبيسألك تحفظ التعديلات غير المحفوظة.",
    "en": "Exit Access.",
    "plain": "إغلاق البرنامج بيسأل عن الحفظ، فمش بتخسر التعديل لو ردت صح.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Alt+F4",
    "where": "Access — أي وقت"
   },
   {
    "ar": "F2 في لوحة التنقل بيغيّر اسم الكائن المحدد، بشرط يكون مقفول.",
    "en": "Rename the selected object.",
    "plain": "إعادة التسمية بتشتغل على الكائن المقفول بس، لأن الكائن المفتوح ممكن يتعارض.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "F2",
    "where": "Access — لوحة التنقل"
   },
   {
    "ar": "Enter في لوحة التنقل بيفتح الجدول أو الاستعلام في Datasheet View، والنموذج أو التقرير عادي.",
    "en": "Open the selected object.",
    "plain": "الفتح العادي بيوري البيانات أو الشكل، وده اللي المستخدم بيعمله.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Enter",
    "where": "Access — لوحة التنقل"
   },
   {
    "ar": "Ctrl+Enter في لوحة التنقل بيفتح الكائن في Design View على طول.",
    "en": "Open the selected object in Design View.",
    "plain": "الفتح في التصميم بيديك الهيكل، وده اللي بيتعدل.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Ctrl+Enter",
    "where": "Access — لوحة التنقل"
   },
   {
    "ar": "Shift+F2 بيفتح Zoom، وده أسهل طريقة تكتب تعبير طويل في خانة صغيرة.",
    "en": "Open the Zoom box.",
    "plain": "نافذة التكبير بتديك مساحة أكبر لكتابة تعبير طويل، وده بيقلل الأخطاء.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a2",
    "keys": "Shift+F2",
    "where": "Access — أي خانة نص أو تعبير"
   },
   {
    "ar": "Ctrl+Enter في حقل نص طويل بيدخل سطر جديد جوّا نفس الحقل.",
    "en": "Insert a new line in a Long Text field.",
    "plain": "السطر الجديد في النص الطويل بيمشي بـ Ctrl+Enter، مش Enter.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a2",
    "keys": "Ctrl+Enter",
    "where": "Access — Datasheet View وForm View"
   },
   {
    "ar": "F4 أو Alt+Down بيفتح قائمة الـ Combo Box عشان تختار منها بالكيبورد.",
    "en": "Open a combo box list.",
    "plain": "فتح القايمة بالكيبورد بيخليك تختار من غير ما تسيب الكيبورد.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a6",
    "keys": "F4 · Alt+↓",
    "where": "Access — نموذج فيه Combo Box"
   },
   {
    "ar": "F9 بيحدّث محتوى قائمة الـ Lookup أو الـ Combo Box لو البيانات اتغيرت.",
    "en": "Refresh a lookup list.",
    "plain": "التحديث بيسحب القيم الجديدة من المصدر، ومهم لو القايمة بتتغير.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a6",
    "keys": "F9",
    "where": "Access — Combo Box أو Lookup field"
   },
   {
    "ar": "Shift+F9 أو F5 بيعيد تشغيل الاستعلام اللي تحت النموذج ويجيب البيانات الحديثة.",
    "en": "Requery the underlying data.",
    "plain": "إعادة تشغيل الاستعلام بتجيب البيانات الحديثة، وإلا الشكل بيفضل قديم.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a6",
    "keys": "Shift+F9 · F5",
    "where": "Access — Form View"
   },
   {
    "ar": "في تصميم الاستعلام، المسافة بتضيف العمود المحدد للنتيجة، والمسافة تاني بتشيله.",
    "en": "Space adds or removes the selected column from the output.",
    "plain": "المسافة بتضيف العمود وتشيله، وده أسرع من الكليك اليمين.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a5",
    "keys": "Space",
    "where": "Access — Query Design (شبكة التصميم)"
   },
   {
    "ar": "Delete في تصميم الاستعلام بيشيل الجدول أو خط الربط المحدد.",
    "en": "Delete removes the selected table or join.",
    "plain": "مسح الجدول من الشبكة بيشيله من الاستعلام، والبيانات مش بتتمسح.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a5",
    "keys": "Delete",
    "where": "Access — Query Design"
   },
   {
    "ar": "F2 في شبكة الاستعلام بينقل بين تحرير النص وتحديد الخلية، وبيسهل تعديل الشرط.",
    "en": "Toggle Edit and cell-selection mode in the query grid.",
    "plain": "التبديل بين الكتابة والتحديد في الشبكة بيمنع تعديل خلية غلط.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a5",
    "keys": "F2",
    "where": "Access — Query Design"
   },
   {
    "ar": "Ctrl+Space في شبكة الاستعلام بيعلم العمود كله، وDelete بيمسح قيمه.",
    "en": "Select a whole grid column.",
    "plain": "تحديد العمود كله وبعدها مسح بيفضي الشروط بسرعة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a5",
    "keys": "Ctrl+Space",
    "where": "Access — Query Design"
   },
   {
    "ar": "Ctrl+Down وCtrl+Up بيتنقلوا لآخر أو أول صف في نفس العمود في الشبكة.",
    "en": "Jump to the last or first row of a column.",
    "plain": "التنقل لآخر أو أول صف في العمود بيساعد في الشروط المتعددة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a5",
    "keys": "Ctrl+↓ · Ctrl+↑",
    "where": "Access — Query Design"
   },
   {
    "ar": "Tab وShift+Tab بيتنقلوا بين خانات الشبكة، وبيوفروا وقت كبير في كتابة الشروط.",
    "en": "Move between grid cells.",
    "plain": "التنقل بالتاب بين خانات الشبكة بيوفر وقت كبير في كتابة الشروط.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a5",
    "keys": "Tab · Shift+Tab",
    "where": "Access — Query Design"
   },
   {
    "ar": "Ctrl+P بيفتح الطباعة من أي ورقة بيانات أو نموذج أو تقرير.",
    "en": "Open Print.",
    "plain": "الطباعة من أي كائن بتشتغل بنفس الاختصار، والفرق في اللي بيتطبع.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a7",
    "keys": "Ctrl+P",
    "where": "Access — Datasheet, Form, Report"
   },
   {
    "ar": "S بيفتح Page Setup في النموذج أو التقرير في وضع المعاينة.",
    "en": "Open Page Setup in preview.",
    "plain": "إعداد الصفحة في المعاينة بيسهل التعديل قبل الطباعة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a7",
    "keys": "S",
    "where": "Access — Print Preview وLayout Preview"
   },
   {
    "ar": "Esc بيلغي Print Preview أو Layout Preview ويرجعك للتصميم.",
    "en": "Cancel preview.",
    "plain": "الخروج من المعاينة بيرجعك للتصميم، والتعديل بيبقى محفوظ لو حفظت.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a7",
    "keys": "Esc",
    "where": "Access — Print Preview"
   },
   {
    "ar": "Alt+F5 في المعاينة بيفتح خانة رقم الصفحة، تكتب الرقم وتضغط Enter.",
    "en": "Jump to a page number in preview.",
    "plain": "الانتقال لصفحة برقمها في المعاينة بيساعدك تراجع صفحة معينة بس.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a7",
    "keys": "Alt+F5",
    "where": "Access — Print Preview"
   },
   {
    "ar": "Tab وShift+Tab بينقلوا للحقل التالي أو السابق في ورقة البيانات والنموذج.",
    "en": "Next or previous field.",
    "plain": "التنقل بين الحقول بالتاب هو اللي المستخدم بيعمله، فخليه منطقي.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Tab · Shift+Tab",
    "where": "Access — Datasheet View وForm View"
   },
   {
    "ar": "في Form View، Ctrl+Page Down بينقل للسجل التالي وCtrl+Page Up للسابق.",
    "en": "Next or previous record in a form.",
    "plain": "التنقل بين السجلات بالكيبورد أسرع من الماوس في الإدخال المتتابع.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a6",
    "keys": "Ctrl+Page Down · Ctrl+Page Up",
    "where": "Access — Form View"
   },
   {
    "ar": "Home وEnd بينقلوا لأول أو آخر كنترول في النموذج من غير ما تغير السجل.",
    "en": "First or last control on the form.",
    "plain": "الانتقال لأول أو آخر كنترول بيخليك تلف في الشاشة بسرعة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a6",
    "keys": "Home · End",
    "where": "Access — Form View"
   },
   {
    "ar": "Ctrl+Tab بينقل من الـ Subform للنموذج الأب، وCtrl+Shift+Tab بيرجع.",
    "en": "Move between a subform and its parent form.",
    "plain": "الخروج من النموذج الفرعي للأب بالاختصار، وده بيمنع اللخبطة في التنقل.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a6",
    "keys": "Ctrl+Tab · Ctrl+Shift+Tab",
    "where": "Access — Form View"
   },
   {
    "ar": "Ctrl+G بيفتح Immediate Window في محرر VBA، ومفيد لو بتشتغل بكود.",
    "en": "Open the Immediate window in the VBA editor.",
    "plain": "نافذة الكود الفورية بتستخدمها في تجربة التعبيرات، وده للمتقدمين.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a2",
    "keys": "Ctrl+G",
    "where": "Access — Visual Basic Editor"
   },
   {
    "ar": "Alt+F11 بيفتح محرر VBA، وده مكان الأكواد والوحدات.",
    "en": "Open the VBA editor.",
    "plain": "محرر الكود هو مكان الوحدات، ومنه تكتب VBA.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a2",
    "keys": "Alt+F11",
    "where": "Access — أي وقت"
   },
   {
    "ar": "Print Screen بينسخ صورة الشاشة، وAlt+Print Screen صورة النافذة الحالية بس.",
    "en": "Copy a screenshot to the clipboard.",
    "plain": "تصوير الشاشة أو النافذة بيفيد في توثيق المشاكل للدعم.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Print Screen · Alt+Print Screen",
    "where": "Access — أي وقت"
   },
   {
    "ar": "Ctrl+C وCtrl+V بينسخوا ويلزقوا محتوى الخلية، لكن في وضع التحرير (بعد F2).",
    "en": "Copy and paste inside a cell in Edit mode.",
    "plain": "النسخ في وضع التحرير بيمشي على النص، مش على الخلية كلها.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a2",
    "keys": "Ctrl+C · Ctrl+V",
    "where": "Access — Datasheet وQuery grid"
   },
   {
    "ar": "Insert بينقل بين وضع الإدخال ووضع الكتابة فوق النص (Overtype) جوّا الخلية.",
    "en": "Toggle Insert and Overtype in a cell.",
    "plain": "وضع الكتابة فوق النص بيستبدل الحروف بدل ما يضيفها، فخد بالك.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a2",
    "keys": "Insert",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "F2 ثم Shift+End وShift+Home بيحددوا نص الخلية بالكامل عشان تستبدله بسرعة.",
    "en": "Select the cell text in Edit mode.",
    "plain": "تحديد نص الخلية كله بيخلي الاستبدال بضغطة واحدة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "F2 · Shift+End",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "أهم اختصارين للإدخال السريع في أكسس: Ctrl+' لنسخ القيمة من السجل السابق، وCtrl++ لإضافة سجل جديد.",
    "en": "Ctrl+' copies the previous value; Ctrl++ adds a record.",
    "plain": "الاختصارين دول أسرع حاجة في الإدخال المتكرر، وبيوفرا وقت كبير.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4"
   },
   {
    "ar": "في تصميم الاستعلام، المسافة والـ Delete أسرع من الكليك اليمين لما بتظبط الأعمدة.",
    "en": "Space and Delete beat the right-click menu in the query grid.",
    "plain": "المسافة والـ Delete أسرع من الكليك اليمين في شبكة التصميم.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a5"
   },
   {
    "ar": "لو نسيت اختصار، اضغط Alt واقرا الـ KeyTips على الشريط، وده بيديك مسار كامل بالكيبورد.",
    "en": "Press Alt and read the KeyTips.",
    "plain": "مفاتيح التبويبات بتديك مسار كامل بالكيبورد لأي أمر.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1"
   }
  ],
  "project": [
   {
    "ar": "قبل ما تفتح أكسس، اكتب على ورق الكائنات المطلوبة: طلاب، دورات، حضور، وشاشة إدخال، وتقرير شهري.",
    "en": "Plan the objects on paper first: students, courses, attendance, a form, a monthly report.",
    "plain": "التخطيط على ورق قبل البناء بيمنع إعادة التصميم بعد الإدخال.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "حدد الحقول لكل جدول: Students (StudentID, Name, Phone, CourseID) وAttendance (StudentID, Date, Status).",
    "en": "Students(StudentID, Name, Phone, CourseID); Attendance(StudentID, Date, Status).",
    "plain": "الحقول بتتحدد مع أنواعها من الأول، وكل جدول بياخد مفاتيحه.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "افتح قاعدة جديدة: File > New > Blank database، وسمّيها AlHayatAttendance.accdb.",
    "en": "File > New > Blank database.",
    "plain": "قاعدة جديدة باسم واضح بتمنع اللخبطة بين النسخ بعدين.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "File > New > Blank database"
   },
   {
    "ar": "اعمل جدول Students: Create > Table Design، StudentID AutoNumber كمفتاح أساسي، والاسم Short Text.",
    "en": "Create > Table Design for Students.",
    "plain": "المفتاح التلقائي بيديك تعريف وحيد لكل طالب، والاسم نص.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Create > Table Design"
   },
   {
    "ar": "خلي Phone من نوع Short Text، عشان الصفر الأول مايضيعش.",
    "en": "Phone as Short Text keeps the leading zero.",
    "plain": "التليفون نص عشان الصفر الأول مايتحولش رقم.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "اعمل جدول Courses: CourseID AutoNumber وCourseName Short Text وHours Number.",
    "en": "Courses: CourseID, CourseName, Hours.",
    "plain": "جدول الدورات بيخلي اسم الدورة في مكان واحد، ومش بيتكرر في كل سجل.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "اعمل جدول Attendance: StudentID Number وDate Date/Time وStatus Short Text، ومفتاح أساسي مركب من الطالب والتاريخ.",
    "en": "Attendance: composite key on StudentID + Date.",
    "plain": "جدول الحضور بيربط الطالب بالتاريخ، والمفتاح المركب بيمنع التكرار.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "المفتاح المركب بيمنع تسجيل نفس الطالب مرتين في نفس اليوم.",
    "en": "The composite key blocks duplicate daily rows.",
    "plain": "المفتاح المركب بيمنع تسجيل نفس الطالب مرتين في نفس اليوم، وده أهم شرط في الحضور.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "اربط الجداول: Database Tools > Relationships، واسحب StudentID من Students لـ StudentID في Attendance.",
    "en": "Database Tools > Relationships.",
    "plain": "الربط بيتعمل بالسحب بين الحقلين، وأكسس بيقترح النوع.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Database Tools > Relationships"
   },
   {
    "ar": "فعّل Enforce Referential Integrity، وسيب Cascade Delete مقفول، عشان ماتفقدش سجلات بالغلط.",
    "en": "Enforce integrity; leave cascade delete off.",
    "plain": "التكامل المرجعي بيحمي البيانات، وسيبه بدون حذف متسلسل عشان ماتفقدش سجلات.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Edit Relationships"
   },
   {
    "ar": "لو عندك ملف إكسل بأسماء الطلبة: External Data > From File > Excel، واستوردهم في Students.",
    "en": "Import the student list from Excel.",
    "plain": "الاستيراد من إكسل بيوفر إدخال الأسماء يدوي، والأفضل تراجع بعدها.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "External Data > From File > Excel"
   },
   {
    "ar": "بعد الاستيراد، راجع الحقول: الاسم نص، والتليفون نص، وكود الدورة رقم.",
    "en": "Check types after import.",
    "plain": "مراجعة الأنواع بعد الاستيراد بتمنع أرقام التليفون من إنها تتحول رقم.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "اعمل نموذج الإدخال: اختار Attendance > Create > Form، وشيل الحقول الزيادة.",
    "en": "Create > Form on Attendance.",
    "plain": "النموذج التلقائي بيجيب كل الحقول، وبعدها تشيل اللي مش محتاجه.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Create > Form"
   },
   {
    "ar": "في النموذج، حوّل حقل StudentID لـ Combo Box بيعرض اسم الطالب ويخزن رقمه.",
    "en": "Turn StudentID into a combo box showing names.",
    "plain": "القائمة المنسدلة بتخلي الإدخال بالاسم والتخزين بالرقم، وده أنفع للمستخدم.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Combo Box > Row Source"
   },
   {
    "ar": "حقل Status يبقى Combo Box بقيم: حاضر;غايب;متأخر، مع Limit To List = Yes.",
    "en": "Status combo with a fixed list.",
    "plain": "حصر الحالة في قايمة بيمنع الأخطاء الإملائية في كلمة حاضر.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Combo Box > Row Source > Value List"
   },
   {
    "ar": "حقل Date ياخد Default Value =Date() عشان يفتح على النهاردة على طول.",
    "en": "Default Value =Date().",
    "plain": "التاريخ الافتراضي بيخلي السجل يفتح على النهاردة، وده أسرع في التسجيل اليومي.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Field Properties > Default Value"
   },
   {
    "ar": "اعمل استعلام حضور النهاردة: Create > Query Design، وحط Criteria =Date() على حقل Date.",
    "en": "Query with =Date() on Date.",
    "plain": "شرط تاريخ النهاردة بيخلي الاستعلام يوريك حضور اليوم بس.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Create > Query Design"
   },
   {
    "ar": "اعمل استعلام غياب: كل الطلاب اللي مش ليهم سجل حضور النهاردة، بربط خارجي وIs Null.",
    "en": "Absent students: outer join plus Is Null.",
    "plain": "استعلام الغياب بيربط خارجياً وبيدور على الفراغ، وده اللي بيطلع اللي ماسجلش.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "اعمل تقرير شهري: Create > Report Wizard على استعلام بيجمع بالطالب، مع Count لأيام الحضور.",
    "en": "Report Wizard on a grouped query.",
    "plain": "التقرير الشهري بيتعمل من استعلام مجمّع، وده أسرع من بناء الحساب في التقرير.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Create > Report Wizard"
   },
   {
    "ar": "في التقرير، جمّع بالطالب (Group & Sort) وحط العدد في Group Footer.",
    "en": "Group by student; count in the group footer.",
    "plain": "التجميع بالطالب والمجموع في تذييل المجموعة بيدي عدد أيام حضور كل طالب.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Design > Group & Sort"
   },
   {
    "ar": "ضيف ترويسة فيها اسم المركز والتاريخ، وتذييل فيه رقم الصفحة.",
    "en": "Header with the centre name and date; footer with page numbers.",
    "plain": "الترويسة والتذييل بيدوا التقرير شكله الرسمي، ورقم الصفحة ضروري لو أكثر من صفحة.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "اعمل نموذج قائمة رئيسية فيه أزرار: تسجيل حضور، تقرير شهري، خروج.",
    "en": "A menu form with three buttons.",
    "plain": "القائمة الرئيسية بأزرار بتخلي التطبيق يتستخدم من غير ما حد يفتح لوحة التنقل.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Create > Form Design > Button"
   },
   {
    "ar": "جرّب السيناريو كامل: ضيف طالب، سجّل حضوره، افتح تقرير، وشوف الأرقام صح.",
    "en": "Test the whole flow with real data.",
    "plain": "تجربة السيناريو كامل بتكشف المشاكل قبل التسليم، وخصوصاً الأرقام في التقرير.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "اعمل Compact and Repair، وبعدها نسخة احتياطية باسم فيه التاريخ.",
    "en": "Compact, then back up with the date.",
    "plain": "الضغط والإصلاح ثم النسخة الاحتياطية، وده آخر خطوة قبل التسليم.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "File > Info > Compact & Repair Database"
   },
   {
    "ar": "لو المركز هيستخدمه على أكتر من جهاز، قسّم القاعدة وحط ملف البيانات في فولدر مشترك.",
    "en": "Split the database for shared use.",
    "plain": "لو المركز هيستخدم القاعدة على أكتر من جهاز، قسّمها وحط ملف البيانات في فولدر مشترك، وكل جهاز ياخد نسخة واجهة.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Database Tools > Move Data > Access Database"
   }
  ]
 },
 "outlook": {
  "basics": [
   {
    "ar": "أوتلوك الكلاسيكي على ويندوز فيه أربع وحدات أساسية: Mail وCalendar وPeople وTasks، وبتنقل بينهم من الشريط السفلي.",
    "en": "Classic Outlook on Windows: Mail, Calendar, People, Tasks.",
    "plain": "أوتلوك الكلاسيكي على ويندوز بيجمع البريد والتقويم والأشخاص والمهام في برنامج واحد.",
    "kind": "def",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "شريط التنقل أسفل النافذة"
   },
   {
    "ar": "الشاشة مقسومة تلات أجزاء: مجلدات على الشمال، قائمة الرسايل في النص، ومعاينة القراءة على اليمين.",
    "en": "Folder pane, message list, reading pane.",
    "plain": "التقسيم التلاتة ده بيخليك تشوف المجلدات والرسايل والمعاينة في نفس الوقت من غير ما تنقل.",
    "kind": "def",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > Reading Pane"
   },
   {
    "ar": "عشان تغيّر مكان معاينة القراءة: View > Reading Pane > Right أو Bottom أو Off.",
    "en": "View > Reading Pane > Right/Bottom/Off.",
    "plain": "مكان المعاينة بيغير مساحة القائمة، فلو الرسايل كتير خليها Off أو Bottom.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > Reading Pane"
   },
   {
    "ar": "عشان تقرا الرسالة في نافذة لوحدها: دبل كليك عليها.",
    "en": "Double-click a message to open it in its own window.",
    "plain": "النافذة لوحدها بتفيد لو الرسالة طويلة أو فيها مرفقات كتير.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تقفل المعاينة وتكبر القائمة: Reading Pane > Off، وده مفيد على الشاشات الصغيرة.",
    "en": "Turn the reading pane off on small screens.",
    "plain": "قفل المعاينة على شاشة صغيرة بيكسب مساحة للقائمة، والرسالة تفتح لما تحتاجها.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > Reading Pane > Off"
   },
   {
    "ar": "عشان تخفي لوحة المجلدات: View > Folder Pane > Off، أو اسحب الفاصل بينها وبين القائمة.",
    "en": "View > Folder Pane.",
    "plain": "لوحة المجلدات بتاخد جزء من العرض، ولو مش محتاجها كل وقت سيبها مقفولة.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > Folder Pane"
   },
   {
    "ar": "عشان تطوي الشريط العلوي وتكسب مساحة: دبل كليك على اسم أي تبويب، أو Ctrl+F1.",
    "en": "Collapse the ribbon with Ctrl+F1.",
    "plain": "الشريط العلوي بياخد مساحة، وطيه بيسيب مساحة أكبر للرسايل.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Ctrl+F1"
   },
   {
    "ar": "عشان تغيّر كثافة القائمة (عدد الرسايل اللي تظهر): View > Message Preview، واختار 0 لـ 3 أسطر.",
    "en": "View > Message Preview sets how many lines show.",
    "plain": "عدد أسطر المعاينة بيحدد كم رسالة تشوف، فقلله لو بتستقبل بريد كتير.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > Message Preview"
   },
   {
    "ar": "عشان ترتب الرسايل: View > View Settings > Sort، أو اضغط على رأس العمود.",
    "en": "View > View Settings > Sort.",
    "plain": "الترتيب بيفرق في القراءة، والأحدث الأول أنسب لو بتتابع شغل يومي.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > View Settings"
   },
   {
    "ar": "عشان تعرض الرسايل في محادثات: View > Show as Conversations، وبيفيدك تتابع الموضوع كامل.",
    "en": "View > Show as Conversations.",
    "plain": "عرض المحادثات بيجمع الردود مع الأصل، فالموضوع يبقى في مكان واحد.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > Show as Conversations"
   },
   {
    "ar": "عشان تخلي الرسالة غير مقروءة بعد ما تفتحها: Ctrl+U، أو Ctrl+Q لتخليها مقروءة.",
    "en": "Ctrl+U marks unread; Ctrl+Q marks read.",
    "plain": "Ctrl+U بيرجعها غير مقروءة عشان تفتكر ترجع لها، وCtrl+Q بيعلمها مقروءة.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Home > Unread/Read"
   },
   {
    "ar": "عشان تعرف عدد الرسايل غير المقروءة في مجلد: الرقم جنب اسم المجلد، وبيتحدث لوحده.",
    "en": "The number beside a folder is the unread count.",
    "plain": "الرقم جنب المجلد بيوريك الجديد من غير ما تفتحه، وده أسرع متابعة.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تفتح مجلد بسرعة: Ctrl+Y وبتظهر قائمة كل المجلدات.",
    "en": "Ctrl+Y opens the folder list.",
    "plain": "Ctrl+Y بيعرض كل المجلدات مرة واحدة، أسرع من تنزل في الشجرة.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Ctrl+Y"
   },
   {
    "ar": "الوحدات بالكيبورد: Ctrl+1 للبريد، Ctrl+2 للتقويم، Ctrl+4 للأشخاص، Ctrl+5 لـ To Do، Ctrl+8 للمهام.",
    "en": "Ctrl+1 Mail, Ctrl+2 Calendar, Ctrl+4 People, Ctrl+5 To Do, Ctrl+8 Tasks.",
    "plain": "اختصارات الوحدات بتخليك تتنقل من غير الماوس، وده أسرع في الشغل المتكرر.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Ctrl+1"
   },
   {
    "ar": "Focused Inbox بيقسم البريد لـ Focused (المهم) وOther، وبيتعلم من نقلاتك.",
    "en": "Focused Inbox splits important mail from the rest.",
    "plain": "Focused Inbox بيفصل المهم عن الباقي، وبيتعلم من اللي بتنقله بنفسك.",
    "kind": "def",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تقفل Focused Inbox: View > Show Focused Inbox، وبيخلي كل الرسايل في قائمة واحدة.",
    "en": "View > Show Focused Inbox toggles it.",
    "plain": "لو الإقسام ضايقك، قفله وكل البريد يرجع في قائمة واحدة.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > Show Focused Inbox"
   },
   {
    "ar": "عشان تعمل عمود Category: كليك يمين على رأس الأعمدة > Field Chooser، أو View > Add Columns.",
    "en": "View > Add Columns shows more fields.",
    "plain": "عمود التصنيف بيوريك الفئة على طول، فتعرف الرسالة من مين وإيه نوعها.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > Add Columns"
   },
   {
    "ar": "عشان تحدد أكتر من رسالة: Ctrl+كليك، أو Shift+كليك لتحديد مدى.",
    "en": "Ctrl+click or Shift+click to select several messages.",
    "plain": "Ctrl مع الكليك بيحدد رسايل متفرقة، وShift بيحدد مدى متصل.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تحدد كل الرسايل في المجلد: Ctrl+A، وبعدها تقدر تحركهم أو تحذفهم مرة واحدة.",
    "en": "Ctrl+A selects the whole folder.",
    "plain": "تحديد الكل وبعدها حركة واحدة بيوفر وقت كبير في تنظيم الصندوق.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تعمل تنبيه لرسالة مهمة: Home > Follow Up > Add Reminder، وبتحدد التاريخ والوقت.",
    "en": "Home > Follow Up > Add Reminder.",
    "plain": "التنبيه بيرجع لك الرسالة في وقت تختاره، فمش بتنسی الرد.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Home > Follow Up"
   },
   {
    "ar": "عشان تعرف حجم صندوق البريد: File > Info، وبيظهر المساحة المستخدمة.",
    "en": "File > Info shows mailbox usage.",
    "plain": "معرفة المساحة المستخدمة بتخليك تعرف لو الصندوق قرب يتملى.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "File > Info"
   },
   {
    "ar": "عشان تفتح إعدادات الحساب: File > Account Settings > Account Settings.",
    "en": "File > Account Settings.",
    "plain": "إعدادات الحساب هي المكان اللي بيتظبط فيه السيرفر وكلمة السر.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "File > Account Settings"
   },
   {
    "ar": "عشان تضيف حساب: File > Add Account، وتختار نوع الحساب (Microsoft 365 أو IMAP).",
    "en": "File > Add Account.",
    "plain": "لما تضيف حساب، اختار النوع الصح، لأن Microsoft 365 غير IMAP في الإعداد.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "File > Add Account"
   },
   {
    "ar": "عشان تشوف إصدار أوتلوك وتحدّثه: File > Office Account > Update Options.",
    "en": "File > Office Account > Update Options.",
    "plain": "تحديث أوتلوك بيحل مشاكل كتير، فاتأكد من الإصدار قبل ما تدور على حل.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "File > Office Account"
   },
   {
    "ar": "عشان تعمل بحث سريع من أي مكان: Ctrl+E بيروح لخانة البحث في الوحدة الحالية.",
    "en": "Ctrl+E jumps to the search box.",
    "plain": "Ctrl+E بينقلك لخانة البحث في الوحدة اللي انت فيها، مش في البريد بس.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Ctrl+E"
   },
   {
    "ar": "عشان تعمل مسودة جديدة بسرعة: Ctrl+N في البريد، وCtrl+Shift+M لو انت في وحدة تانية.",
    "en": "Ctrl+N new mail; Ctrl+Shift+M from any module.",
    "plain": "Ctrl+Shift+M بينفع لو انت في التقويم وحابب تبعت رسالة من غير ما تنقل للبريد.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Ctrl+N"
   },
   {
    "ar": "عشان تطبع رسالة: Ctrl+P، والأفضل تطبع PDF بدل ورق لو هتحفظها.",
    "en": "Ctrl+P prints.",
    "plain": "طباعة PDF أنفع من الورق لو محتاج تحفظ الرسالة كإثبات.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Ctrl+P"
   },
   {
    "ar": "عشان تحفظ رسالة على الجهاز: File > Save As، واختار .msg أو .txt أو .html.",
    "en": "File > Save As keeps a message on disk.",
    "plain": "الـ msg بيحفظ الرسالة بكل بياناتها، والـ txt بيحفظ النص بس.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "File > Save As"
   },
   {
    "ar": "عشان تفتح رسالة محفوظة .msg: دبل كليك عليها، وبتفتح في نافذة أوتلوك.",
    "en": "A saved .msg opens in Outlook.",
    "plain": "ملف msg بيتفتح في أوتلوك وبيفضل زي الرسالة الأصلية بمرفقاتها.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "شريط الحالة تحت بيقولك فيه كام رسالة في المجلد وفيه كام غير مقروء.",
    "en": "The status bar shows item and unread counts.",
    "plain": "شريط الحالة بيديك عدد الرسايل وغير المقروء من غير ما تفتح خصائص المجلد.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تغيّر شكل القائمة (خط وكثافة): View > View Settings > Other Settings.",
    "en": "View > View Settings > Other Settings.",
    "plain": "الخط والكثافة بيأثروا على القراءة، خصوصاً لو بتقعد ساعات على البريد.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > View Settings"
   },
   {
    "ar": "عشان تعمل عرض مخصص لمجلد معين: View > View Settings > Reset View لو باظ، أو Save View.",
    "en": "View Settings can be reset or saved.",
    "plain": "لو العرض اتلخبط، Reset View بيرجعه، وSave View بيحفظ الترتيب اللي عاجبك.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > View Settings > Reset View"
   },
   {
    "ar": "عشان تثبت عمود في القائمة: اسحب رأس العمود لموضعه، وأوتلوك بيحفظ الترتيب للمجلد.",
    "en": "Drag a column header to reorder.",
    "plain": "أوتلوك بيحفظ ترتيب الأعمدة لكل مجلد، فمش محتاج تعيده كل مرة.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تشوف كل الرسايل بمعاينة مرفقات: View > Message Preview، وبيظهر سطر زيادة لكل رسالة.",
    "en": "Message Preview shows an extra line per message.",
    "plain": "سطر المعاينة الزيادة بيوريك أول كلام الرسالة، فتعرف تقراها ولا لأ من غير ما تفتحها.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تعمل تصنيف سريع بلون: Home > Categorize، واختار لون واسم للتصنيف.",
    "en": "Home > Categorize colours a message.",
    "plain": "التصنيف بالألوان بيسهل الفلترة، زي أحمر للمهم وأخضر للخلاص.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Home > Categorize"
   },
   {
    "ar": "عشان تشوف الرسايل بلون التصنيف: View > View Settings > Conditional Formatting، وتضيف شرط على الـ Category.",
    "en": "Conditional Formatting colours rows by category.",
    "plain": "التنسيق الشرطي بيلون الرسالة على حسب التصنيف، فالعين تلاقي المهم.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > View Settings > Conditional Formatting"
   },
   {
    "ar": "عشان تشتغل أوفلاين: Send/Receive > Work Offline، والرسايل بتتحفظ وتبعت لما ترجع.",
    "en": "Send/Receive > Work Offline.",
    "plain": "الشغل أوفلاين بيخليك تكتب وترد، وكل حاجة بتتبعت لما الاتصال يرجع.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Send/Receive > Work Offline"
   },
   {
    "ar": "عشان تحدّث الصندوق فوراً: F9 (Send/Receive All Folders).",
    "en": "F9 sends and receives everything.",
    "plain": "F9 بيجبر الإرسال والاستقبال، وده أسرع من تستنى الدورة الجاية.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "F9"
   },
   {
    "ar": "عشان تشوف كل الحسابات في نفس الوقت: قائمة المجلدات فيها حساب لكل إيميل، وكل واحد ليه Inbox.",
    "en": "Each account has its own Inbox under the folder pane.",
    "plain": "كل حساب ليه صندوق مستقل، فخد بالك وانت بتدور على رسالة.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تعرف انت في أنهي حساب وانت بتكتب: خانة From في الرسالة الجديدة.",
    "en": "The From box shows the sending account.",
    "plain": "خانة From بتوريك الحساب اللي هتبعت منه، وده مهم لو عندك أكتر من إيميل.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "رسالة جديدة > From"
   },
   {
    "ar": "عشان تختار حساب مختلف للإرسال: From > Other E-mail Address، أو من قائمة الحسابات.",
    "en": "From lets you send from another account.",
    "plain": "اختيار حساب مختلف من From بيغير عنوان المرسل، وممكن يغيّر التوقيع كمان.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "رسالة جديدة > From"
   },
   {
    "ar": "عشان تفتح خانة Bcc: Options > Bcc في نافذة الرسالة.",
    "en": "Options > Bcc shows the Bcc box.",
    "plain": "Bcc بتحمي عناوين الناس لما تبعت لمجموعة كبيرة.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "رسالة جديدة > Options > Bcc"
   },
   {
    "ar": "شريط العنوان بيعرض اسم المجلد وعدد العناصر، وده أسرع من فتح خصائص.",
    "en": "The title bar shows folder and count.",
    "plain": "شريط العنوان بيقولك انت في أنهي مجلد وكام رسالة، من غير ما تفتح حاجة.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تعمل مجلد تحت مجلد تاني: كليك يمين على الأب > New Folder، فيبقى جوّاه.",
    "en": "Right-click a folder > New Folder nests it.",
    "plain": "المجلد اللي جوه مجلد بيمشي مع الأب في النقل والمسح، فخد بالك.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Folder pane > right-click > New Folder"
   },
   {
    "ar": "عشان تطوي مجلد وتفتحه: السهم الصغير جنبه، أو السهم الشمال في الكيبورد.",
    "en": "The arrow beside a folder expands or collapses it.",
    "plain": "طوي المجلدات بيسهل التنقل لما الشجرة تكبر.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تضيف مجلد مفضل: كليك يمين > Add to Favorites، وبيظهر في الأعلى.",
    "en": "Add to Favorites pins a folder on top.",
    "plain": "المفضلة بتحط المجلدات اللي بتستخدمها فوق، فمش بتنزل في الشجرة كل مرة.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Folder pane > right-click > Add to Favorites"
   },
   {
    "ar": "عشان ترجع للحساب الافتراضي بعد التجربة: Ctrl+1، وبعدها اختار المجلد من القائمة.",
    "en": "Ctrl+1 returns to Mail.",
    "plain": "Ctrl+1 بيرجعك للبريد، وبعدها تختار المجلد من القائمة.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Ctrl+1"
   },
   {
    "ar": "لو أوتلوك بيسأل عن كلمة السر كل مرة، الحساب محتاج تسجيل دخول جديد من File > Account Settings.",
    "en": "A password prompt every time means the account needs re-signing.",
    "plain": "لو كلمة السر بتتطلب كل مرة، الحساب محتاج إعادة تسجيل دخول مش بس كتابة الباسورد.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "File > Account Settings"
   },
   {
    "ar": "لو الرسايل واقفة في Outbox، ده معناه إن الإرسال مش قادر يكمل: تحقق من الاتصال، وبعدها F9.",
    "en": "Stuck in Outbox means sending cannot complete; check the connection, then F9.",
    "plain": "الرسالة اللي واقفة في Outbox مش اتبعتت، فشوف الاتصال قبل ما تفتكر إنها راحت.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Outbox"
   },
   {
    "ar": "عشان تمسح رسالة نهائياً: Shift+Delete، وبتروح لـ Deleted Items وبعدها لـ Recoverable Items.",
    "en": "Shift+Delete removes permanently after confirmation.",
    "plain": "Shift+Delete بيروح للمحذوفات القابلة للاسترجاع، ومش بيمسح على طول.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Shift+Delete"
   },
   {
    "ar": "عشان ترجع رسالة اتمسحت: Deleted Items > Recover Deleted Items، وبتلاقي المحذوف نهائياً لمدة أيام.",
    "en": "Deleted Items > Recover Deleted Items.",
    "plain": "الرسايل المحذوفة نهائياً بتفضل متاحة أيام، فمش بتضيع على طول.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Deleted Items > Recover Deleted Items"
   },
   {
    "ar": "عشان تفرّغ المحذوفات: كليك يمين على Deleted Items > Empty Folder.",
    "en": "Right-click Deleted Items > Empty Folder.",
    "plain": "تفريغ المحذوفات بيمسح المساحة، فمتعملهوش غير لما تتأكد.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Folder pane > Deleted Items"
   },
   {
    "ar": "عشان تعمل Quick Step لخطوة بتكررها: Home > Quick Steps > Create New.",
    "en": "Quick Steps automate a repeated action.",
    "plain": "Quick Step بيعمل خطوة كاملة بضغطة، زي نقل لمجلد مع تعليم كمقروء.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Home > Quick Steps"
   },
   {
    "ar": "عشان تنقل بين الرسايل بالكيبورد: السهم لفوق وتحت، وEnter بيفتح الرسالة المحددة.",
    "en": "Arrow keys move; Enter opens.",
    "plain": "الأسهم وEnter بيمشوا في القائمة من غير الماوس، وده أسرع في المراجعة.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان ترجع من الرسالة للقائمة: Esc.",
    "en": "Esc closes the open message.",
    "plain": "Esc بيرجعك للقائمة، فمش محتاج تقفل النافذة.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "أوتلوك بيحفظ المسودات تلقائياً في Drafts كل شوية، فلو البرنامج قفل مش هتخسر كل حاجة.",
    "en": "Outlook autosaves drafts in the Drafts folder.",
    "plain": "الحفظ التلقائي للمسودات بيحمي الشغل لو البرنامج قفل، بس متعتمدش عليه.",
    "kind": "def",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   }
  ],
  "mail": [
   {
    "ar": "عشان تكتب رسالة جديدة: Home > New Email، أو Ctrl+N من البريد.",
    "en": "Home > New Email (Ctrl+N).",
    "plain": "رسالة جديدة من البريد بـ Ctrl+N، وده أسرع طريق للكتابة.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Home > New Email"
   },
   {
    "ar": "من أي وحدة تانية: Ctrl+Shift+M بيفتح رسالة جديدة.",
    "en": "Ctrl+Shift+M opens a new message from anywhere.",
    "plain": "Ctrl+Shift+M بينفع من أي وحدة، زي لو انت في التقويم.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Ctrl+Shift+M"
   },
   {
    "ar": "خانة To للمستلم الأساسي، وCc للنسخة، وBcc للنسخة المخفية.",
    "en": "To, Cc, Bcc.",
    "plain": "To للمستلم الأساسي، وCc للنسخة، وBcc للنسخة المخفية اللي محدش بيشوفها.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تظهر Bcc: Options > Bcc في نافذة الرسالة.",
    "en": "Options > Bcc.",
    "plain": "Bcc مخفية افتراضياً، وبتظهر من خيارات الرسالة.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Options > Bcc"
   },
   {
    "ar": "لو كتبت اسم ناقص، Ctrl+K بيتحقق من الأسماء ويحوّلها لعناوين صحيحة.",
    "en": "Ctrl+K checks names.",
    "plain": "Ctrl+K بيتحقق من الاسم ويحوله لعنوان، فبيمنع الأخطاء في العناوين.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Ctrl+K"
   },
   {
    "ar": "لو الاسم غلط، هيظهر تحته خط أحمر؛ علم عليه وDelete عشان تشيله من الاقتراحات.",
    "en": "Remove a wrong suggestion with Delete.",
    "plain": "الخط الأحمر معناه إن العنوان مش معروف، فلو غلط امسحه من الاقتراحات.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "اكتب الموضوع دايماً؛ رسالة بدون موضوع بتبان غير مهنية وسهل تتوه.",
    "en": "Always write a subject.",
    "plain": "الموضوع الفاضي بيخلي الرسالة تتوه، والمستلم مش عارف هي عن إيه.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان ترفق ملف: Insert > Attach File، أو اسحب الملف على نافذة الرسالة.",
    "en": "Insert > Attach File or drag a file in.",
    "plain": "السحب على النافذة أسرع من القوايم، والمرفق بيتحط في نفس المكان.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Insert > Attach File"
   },
   {
    "ar": "قبل الإرسال، اتأكد إن المرفق موجود فعلاً؛ أوتلوك بيسألك لو كتبت كلمة attach ومفيش مرفق.",
    "en": "Outlook warns when you mention an attachment and there is none.",
    "plain": "أوتلوك بيسألك لو نسيت المرفق، بس متعتمدش على السؤال، راجع بنفسك.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "لو الملف كبير، ارفعه على OneDrive وابعت الرابط: Attach File > Upload to OneDrive.",
    "en": "Attach File > Upload to OneDrive for large files.",
    "plain": "الملف الكبير على OneDrive بيبعت رابط بدل مرفق، والمستلم يفتحه من مكانه.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Insert > Attach File > Upload to OneDrive"
   },
   {
    "ar": "حد حجم المرفقات بيتحدد من السيرفر، وغالباً 20 لـ 25 ميجا في الحسابات العادية.",
    "en": "The attachment limit comes from the mail server, commonly 20–25 MB.",
    "plain": "حد المرفقات من السيرفر مش من أوتلوك، فحجم أكبر بيترفض.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تبعت رسالة بأهمية عالية: Home > High Importance (علامة !)، ولو عادية سيبها.",
    "en": "Home > High Importance (!).",
    "plain": "علامة الأهمية بتلفت النظر، ولو كل رسالة مهمة يبقى مفيش حاجة مهمة.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Home > High Importance"
   },
   {
    "ar": "عشان تبعت في وقت لاحق: Options > Delay Delivery، وحدد Do not deliver before.",
    "en": "Options > Delay Delivery.",
    "plain": "التأجيل بيبعت في الوقت اللي تحدده، بشرط أوتلوك مفتوح ساعتها.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Options > Delay Delivery"
   },
   {
    "ar": "الرسالة المؤجلة بتفضل في Outbox لحد الميعاد، ولازم أوتلوك يبقى مفتوح وقتها.",
    "en": "A delayed message waits in Outbox; Outlook must be running.",
    "plain": "لو أوتلوك مقفول وقت التأجيل، الرسالة بتفضل في Outbox لحد ما تفتحه.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تطلب إشعار قراءة: Options > Request a Read Receipt، والمستلم ممكن يرفض.",
    "en": "Options > Request a Read Receipt.",
    "plain": "إشعار القراءة طلب مش أمر، والمستلم بيقدر يرفضه.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Options > Request a Read Receipt"
   },
   {
    "ar": "إشعار القراءة مش دليل قاطع، لأن المستلم بيقدر يختار مايبعتش.",
    "en": "A read receipt is a request, not a guarantee.",
    "plain": "مفيش إشعار قراءة معناه إن المستلم رفض أو بريده مش بيبعت، فمتعتمدش عليه.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تحفظ الرسالة كمسودة: Ctrl+S، وبتروح لمجلد Drafts.",
    "en": "Ctrl+S saves to Drafts.",
    "plain": "Ctrl+S بيحفظ المسودة في Drafts، وتقدر ترجع لها بعدين.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Ctrl+S"
   },
   {
    "ar": "عشان ترجع لمسودة: افتح مجلد Drafts ودبل كليك على الرسالة.",
    "en": "Open the Drafts folder.",
    "plain": "المسودة بتفضل زي ما سيبتها، فتقدر تكملها في وقت تاني.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Drafts"
   },
   {
    "ar": "عشان ترسل: زر Send، أو Ctrl+Enter لو الخيار مفعّل، أو Alt+S.",
    "en": "Send, Ctrl+Enter, or Alt+S.",
    "plain": "Ctrl+Enter بيبعت على طول لو الخيار مفعّل، فخد بالك من الضغط بالغلط.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Send"
   },
   {
    "ar": "الرد: Ctrl+R، والرد على الكل: Ctrl+Shift+R، والتحويل: Ctrl+F.",
    "en": "Reply Ctrl+R, Reply All Ctrl+Shift+R, Forward Ctrl+F.",
    "plain": "الرد بيروح للمرسل بس، والرد على الكل بيروح للكل، فاختار بوعي.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "الرد على الكل بيبعت لكل اللي في الرسالة الأصلية، فاستخدمه بس لو الكل محتاج يعرف.",
    "en": "Reply All goes to every recipient; use it deliberately.",
    "plain": "الرد على الكل بيكتر الرسايل، فاستخدمه بس لما الكل محتاج يعرف.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "التحويل بيفضل فيه نص الرسالة الأصلية، وتقدر تشيله أو تعدّل عليه.",
    "en": "Forward keeps the original text; you can edit it.",
    "plain": "التحويل بينقل الرسالة زي ما هي، وتقدر تضيف فوقها تعليقك.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تحوّل رسالة كمرفق: More > Forward as Attachment.",
    "en": "More > Forward as Attachment.",
    "plain": "التحويل كمرفق بيحفظ الرسالة الأصلية كاملة، وده أنفع للأرشفة.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "More > Forward as Attachment"
   },
   {
    "ar": "عشان تختار صيغة الرسالة: Format Text > HTML أو Plain Text أو Rich Text.",
    "en": "Format Text > HTML/Plain Text/Rich Text.",
    "plain": "الصيغة بتحدد شكل الرسالة عند المستلم، فHTML هي الأنسب للشغل.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Format Text"
   },
   {
    "ar": "HTML هي المناسبة للشغل لأنها بتحافظ على التنسيق والصور والجداول.",
    "en": "HTML keeps formatting, pictures and tables.",
    "plain": "HTML بتحافظ على التنسيق والجداول، وده اللي بيخلي الرسالة تبان مرتبة.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "Plain Text بيشيل التنسيق كله، وبيستخدم لو في مشاكل في العرض أو مع قوايم بريد قديمة.",
    "en": "Plain Text strips formatting.",
    "plain": "Plain Text بيشتغل مع أي بريد، بس بيفقد التنسيق والصور.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تنسخ تنسيق نص: Format Painter، ولو عايز تطبقه على أكتر من مكان دبل كليك عليه.",
    "en": "Format Painter copies formatting.",
    "plain": "Format Painter بينقل التنسيق، والدبل كليك بيخليه شغال على أكتر من مكان.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Format Text > Format Painter"
   },
   {
    "ar": "التدقيق الإملائي قبل الإرسال: F7، وبيفحص الموضوع والجسم.",
    "en": "F7 checks spelling.",
    "plain": "التدقيق قبل الإرسال بيمسك الأخطاء، وبيشمل الموضوع كمان.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "F7"
   },
   {
    "ar": "عشان تضيف رابط: Ctrl+K، واكتب النص والعنوان.",
    "en": "Ctrl+K inserts a hyperlink.",
    "plain": "الرابط بـ Ctrl+K بيديك نص تختاره، فمش لازم يبان العنوان الطويل.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Ctrl+K"
   },
   {
    "ar": "عشان تضيف جدول: Insert > Table، واختار عدد الصفوف والأعمدة.",
    "en": "Insert > Table.",
    "plain": "الجدول من إدراج، وبتحدد الصفوف والأعمدة قبل ما يتعمل.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Insert > Table"
   },
   {
    "ar": "عشان تضيف صورة: Insert > Pictures، واختار من الجهاز.",
    "en": "Insert > Pictures.",
    "plain": "الصورة من إدراج، وبتتظبط بعد كده من أدوات الصورة.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Insert > Pictures"
   },
   {
    "ar": "التوقيع: Insert > Signature، وبتختار توقيع محفوظ أو تعمل جديد.",
    "en": "Insert > Signature.",
    "plain": "التوقيع من إدراج، وبتختار توقيع محفوظ أو تعمل واحد جديد.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Insert > Signature"
   },
   {
    "ar": "عشان تحدد توقيع افتراضي لكل رسالة جديدة: File > Options > Mail > Signatures.",
    "en": "File > Options > Mail > Signatures.",
    "plain": "التوقيع الافتراضي بيتحدد من خيارات البريد، وبيتطبق على كل رسالة جديدة.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "File > Options > Mail > Signatures"
   },
   {
    "ar": "عشان يبقى فيه توقيع للردود كمان: في نفس النافذة تختار New messages وReplies/forwards.",
    "en": "Set signatures for new messages and replies separately.",
    "plain": "لو عايز التوقيع في الردود كمان، اختاره للردود والتحويل في نفس النافذة.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تبعت لشخص في نسخة مخفية: حطه في Bcc، وباقي المستلمين مايشوفوهوش.",
    "en": "Bcc hides a recipient from the others.",
    "plain": "Bcc بيمنع المستلمين إنهم يشوفوا عناوين بعض، وده الأدب في المراسلات الجماعية.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تحط تصنيف على الرسالة وقت الإرسال: Options > Categorize.",
    "en": "Options > Categorize.",
    "plain": "التصنيف وقت الإرسال بيحفظ الرسالة في الفئة، فتلاقيها بعدين بسهولة.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Options > Categorize"
   },
   {
    "ar": "عشان تحفظ الرسالة المرسلة في مجلد معين: Options > Save Sent Item To.",
    "en": "Options > Save Sent Item To.",
    "plain": "لو عايز النسخة المرسلة في مجلد معين، حدده قبل الإرسال.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Options > Save Sent Item To"
   },
   {
    "ar": "عشان تطلب تصويت: Options > Use Voting Buttons، وبتحدد الاختيارات.",
    "en": "Options > Use Voting Buttons.",
    "plain": "أزرار التصويت بتخلي المستلمين يختاروا من اختيارات جاهزة، والنتيجة تترجع لك.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Options > Use Voting Buttons"
   },
   {
    "ar": "عشان تضيف علامة متابعة للرسالة اللي بتبعتها: Ctrl+Shift+G.",
    "en": "Ctrl+Shift+G flags the message.",
    "plain": "علامة المتابعة بتخلي الرسالة في قائمة المهام، فمش بتتنسي.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Home > Follow Up"
   },
   {
    "ar": "الرد التلقائي (Out of Office): File > Info > Automatic Replies، وبيشتغل مع حسابات Exchange.",
    "en": "File > Info > Automatic Replies.",
    "plain": "الرد التلقائي بيتظبط بمدة ورسالة، وبيشتغل مع حسابات Exchange.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "File > Info > Automatic Replies"
   },
   {
    "ar": "في الرد التلقائي، حدد المدة والرسالة، وممكن تحدد مرسلين مختلفين (داخلي وخارجي).",
    "en": "Set the dates, the message, and inside/outside senders.",
    "plain": "تقدر تكتب رسالة مختلفة للداخل والخارج، والفرق مهم في الشغل.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تعمل رد تلقائي في حساب IMAP مش Exchange، الأنسب قاعدة (Rule) بدل الرد التلقائي.",
    "en": "For IMAP accounts use a rule instead.",
    "plain": "في IMAP مش Exchange، القاعدة هي الحل لأن الرد التلقائي مش مدعوم.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "قبل الإرسال، راجع: المستلمين، الموضوع، المرفق، والتوقيع. ده بيوفر اعتذار بعد كده.",
    "en": "Check recipients, subject, attachment, signature.",
    "plain": "مراجعة المستلمين والموضوع والمرفق قبل الإرسال بتوفر اعتذار بعد كده.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "لو بعتت لمستلم غلط، فيه Recall في Exchange بس، وبيشتغل جوه نفس المؤسسة غالباً.",
    "en": "Recall only works inside Exchange, mostly within the organisation.",
    "plain": "الـ Recall في Exchange بس، وبيشتغل جوه المؤسسة، ومش مضمون.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Sent Items > open > Actions > Recall This Message"
   },
   {
    "ar": "لو الـ Recall فشل، ابعت رسالة تصحيح قصيرة وواضحة، وده أسرع من المحاولة.",
    "en": "If recall fails, send a short correction.",
    "plain": "لو الـ Recall فشل، رسالة تصحيح قصيرة أوضح من محاولات متكررة.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تعيد إرسال رسالة بنفس المحتوى: افتحها من Sent Items > Actions > Resend This Message.",
    "en": "Actions > Resend This Message.",
    "plain": "إعادة الإرسال بتستخدم نفس المحتوى، فتقدر تبعت نسخة معدلة بسرعة.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Sent Items > Actions"
   },
   {
    "ar": "عشان تضيف جهة اتصال كمرفق: Insert > Outlook Item، واختار Contact.",
    "en": "Insert > Outlook Item attaches a contact.",
    "plain": "إرفاق جهة اتصال بيسهل على المستلم إنه يضيفها، خصوصاً في الشغل.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Insert > Outlook Item"
   },
   {
    "ar": "عشان ترسل رسالة لمجموعة: اكتب اسم المجموعة في To، وأوتلوك بيفردها.",
    "en": "Type a contact group name in To.",
    "plain": "المجموعة بتتفرد لأسماء لما ترسل، والمستلمين بيشوفوا بعض في To.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "لو عايز تعرف المجموعة فيها مين قبل الإرسال: اضغط السهم جنب الاسم واختار Expand.",
    "en": "Expand a group to check its members.",
    "plain": "لو مش متأكد مين في المجموعة، Expand بيوريك الأسماء قبل الإرسال.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "لو الرسالة مش بتتبعت، شوف Outbox: لو فيها رسالة، معناها الإرسال واقف.",
    "en": "Check Outbox if a message will not send.",
    "plain": "الرسالة اللي في Outbox لسه ما اتبعتتش، فشوف الاتصال والإعدادات.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Outbox"
   },
   {
    "ar": "لو ظهرت رسالة \"Undeliverable\"، اقرا السبب: عنوان غلط، أو صندوق المستلم ممتلئ، أو مرفق كبير.",
    "en": "Read the undeliverable reason: address, full mailbox, or size.",
    "plain": "سبب عدم التسليم بيقولك المشكلة: عنوان غلط أو صندوق ممتلئ أو مرفق كبير.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تمسح رسالة من غير ما تروح للمحذوفات: Shift+Delete، وبيسألك تأكيد.",
    "en": "Shift+Delete deletes permanently.",
    "plain": "Shift+Delete بيمسح مباشرة، وبيسألك تأكيد عشان متغلطش.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Shift+Delete"
   },
   {
    "ar": "في أوتلوك الكلاسيكي مفيش Undo Send، فالأفضل تراجع قبل ما تضغط Send.",
    "en": "Classic Outlook has no Undo Send; review before sending.",
    "plain": "مفيش Undo Send في الكلاسيكي، فالمراجعة قبل الإرسال هي الحماية.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تكتب رسالة بالإنجليزي والعربي مع بعض، اتأكد من اتجاه الفقرة من Format Text > Right-to-Left.",
    "en": "Format Text > Right-to-Left fixes mixed text.",
    "plain": "اتجاه الفقرة بيحدد ترتيب الكلام، ولو مش مظبوط العربي بيتقلب.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Format Text > Paragraph"
   },
   {
    "ar": "عشان تحط خط عربي واضح في الرسالة: Format Text > Font، واختار خط زي Cairo أو Arial.",
    "en": "Pick a clear Arabic font.",
    "plain": "الخط العربي الواضح بيمنع الحروف الملزوقة، وCairo أو Arial بيشتغلوا كويس.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تحفظ قالب رسالة بتكررها: اكتبها وبعدها File > Save As > Outlook Template (.oft).",
    "en": "Save a template as .oft.",
    "plain": "القالب .oft بيحفظ الرسالة بشكلها، فتبعت نفس الشكل كل مرة.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "File > Save As > Outlook Template"
   },
   {
    "ar": "عشان تستخدم قالب محفوظ: New Items > More Items > Choose Form > User Templates.",
    "en": "New Items > Choose Form > User Templates.",
    "plain": "القوالب بتتفتح من Choose Form، وبتلاقيها في User Templates.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "New Items > Choose Form"
   },
   {
    "ar": "عشان تكتب رد مختصر: اقتطع من نص الرسالة الأصلية الجزء اللي بترد عليه بس.",
    "en": "Quote only the part you answer.",
    "plain": "اقتطاع الجزء اللي بترد عليه بيخلي الرد واضح، والباقي مش محتاج.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تحدد إن الرد يروح لشخص تاني: Forward بدل Reply، وبعدها تكتب المستلم الجديد.",
    "en": "Use Forward when the reply belongs to someone else.",
    "plain": "التحويل بيغير المستلم، والرد بيرجع للمرسل الأصلي، فاختار حسب اللي عايزه.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "قبل ما تبعت لمجموعة كبيرة، حط العناوين في Bcc، عشان ماتكشفش إيميلات الناس لبعض.",
    "en": "Use Bcc for large groups.",
    "plain": "Bcc للمجموعات الكبيرة بيحمي خصوصية الناس، وده متعارف عليه في الشغل.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "لو الرسالة فيها بيانات حساسة، شيل الأسماء الزيادة من الـ To، وفكّر قبل ما تبعت.",
    "en": "Remove extra recipients before sending sensitive data.",
    "plain": "البيانات الحساسة محتاجة تفكير قبل الإرسال، لأن البريد مش بيتشال بعد ما يتبعت.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تشوف الرسالة زي ما المستلم هيشوفها، افتحها في نافذة لوحدها ودبل كليك على الرسالة في Sent Items.",
    "en": "Open the sent copy to see it as delivered.",
    "plain": "افتح الرسالة من Sent Items وشوفها زي ما المستلم شافها، وده بيكشف مشاكل التنسيق.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Sent Items > double-click"
   },
   {
    "ar": "عشان تضيف ملاحظة داخلية على رسالة وانت بتحوّلها، اكتب فوق النص الأصلي مش جوّاه.",
    "en": "Write your note above the quoted text.",
    "plain": "الملاحظة الداخلية بتتكتب فوق النص الأصلي، وإلا المستلم بيقراها على إنها جزء من الرسالة.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تمنع الرد على الكل على رسالة بعتها، مش متاح دايمًا؛ الحل الأفضل توضيح في نص الرسالة.",
    "en": "You cannot always block Reply All; say it in the message.",
    "plain": "منع الرد على الكل مش متاح دايماً، فوضح في النص إن الردود تروح لك بس.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تحفظ مرفقات رسالة مرة واحدة: File > Save All Attachments من نافذة الرسالة.",
    "en": "File > Save All Attachments.",
    "plain": "حفظ كل المرفقات مرة واحدة بيوفر وقت كبير لو الرسالة فيها كذا ملف.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Message > File > Save All Attachments"
   },
   {
    "ar": "عشان تفتح مرفق من غير ما تحفظه: دبل كليك عليه، وبيفتح في البرنامج المناسب.",
    "en": "Double-click an attachment to open it.",
    "plain": "فتح المرفق من غير حفظ بيخليه في مجلد مؤقت، فلو مهم احفظه.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "لو أوتلوك منع فتح مرفق، ده حماية من ملفات خطرة، وممكن تحفظه وتفتحه من برنامج الفحص.",
    "en": "Blocked attachments are a safety feature.",
    "plain": "المنع حماية من ملفات خطرة، فافحص الملف قبل ما تفتحه.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تعمل رسالة لمجموعة بأسماء مختلفة في كل مرة، استخدم Contact Group أو Distribution List.",
    "en": "Contact groups keep a fixed list of recipients.",
    "plain": "قائمة التوزيع بتخليك تبعت لمجموعة بأسمائها، وبتتحدث لما يتغيروا.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "لو بتكتب نفس الرد كل يوم، استخدم Quick Part: علم على النص > Insert > Quick Parts > Save Selection.",
    "en": "Insert > Quick Parts saves a reusable block.",
    "plain": "الـ Quick Part بيحفظ نص متكرر، فترد بنفس الصياغة بضغطة.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Insert > Quick Parts"
   },
   {
    "ar": "عشان ترسل رسالة لشخص من غير ما تفتح أوتلوك: من الموقع أو الموبايل، بس الأفضل من نفس الحساب.",
    "en": "Send from the same account to keep the thread.",
    "plain": "الرد من الموقع أو الموبايل بيتسجل في نفس الحساب، فمفيش نسخة ناقصة.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "في الشغل، الرد في 24 ساعة عادة مقبولة؛ ولو مش هتقدر، ابعت سطر إنك هترد.",
    "en": "Acknowledge within a day when you cannot answer yet.",
    "plain": "الرد في 24 ساعة عادة مقبولة، وسطر واحد بيمنع اللي بيستنى إنه يفتكرك مهمل.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "خلي الموضوع واضح ومحدد: \"طلب شهادة حضور — أحمد كامل\" أفضل من \"استفسار\".",
    "en": "A specific subject line helps the reader.",
    "plain": "الموضوع المحدد بيخلي الرسالة تلاقي ردها بسرعة، والموضوع العام بيتوه.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "في الرسالة الرسمية: تحية، سبب الرسالة، الطلب، الشكر، والتوقيع. خمسة أجزاء بس.",
    "en": "Greeting, reason, request, thanks, signature.",
    "plain": "الرسالة الرسمية خمسة أجزاء، وأي زيادة بتبعد عن الطلب.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "قبل ما تبعت شكوى، اكتبها، وبعدها اقراها تاني؛ لو النبرة عصبية، هدّيها.",
    "en": "Reread a complaint before sending.",
    "plain": "قراءة الشكوى بعد كتابتها بتكشف النبرة، وتعديلها بيحافظ على العلاقة.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   }
  ],
  "folders": [
   {
    "ar": "عشان تعمل مجلد جديد: Ctrl+Shift+E، أو كليك يمين على Inbox > New Folder.",
    "en": "Ctrl+Shift+E creates a folder.",
    "plain": "Ctrl+Shift+E بيعمل مجلد جديد بسرعة، والمجلد بيبقى جوه اللي انت فيه.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Ctrl+Shift+E"
   },
   {
    "ar": "خلي لكل جهة أو مشروع مجلد: Students، Suppliers، Reports، Archive.",
    "en": "One folder per sender group or project.",
    "plain": "مجلد لكل جهة أو مشروع بيخلي الصندوق منظم، والبحث يبقى أسرع.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تنقل رسالة لمجلد: اسحبها، أو Ctrl+Shift+V واختار المجلد.",
    "en": "Drag it, or Ctrl+Shift+V to pick a folder.",
    "plain": "السحب أو Ctrl+Shift+V بينقل الرسالة، والنسخة الأصلية بتتشال من مكانها.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Ctrl+Shift+V"
   },
   {
    "ar": "عشان تعمل نسخة في مجلد تاني من غير ما تتحرك: كليك يمين > Move > Copy to Folder.",
    "en": "Right-click > Move > Copy to Folder.",
    "plain": "Copy to Folder بيسيب الأصل في مكانه، وده بيفيد لو محتاج نسخة للرجوع.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "right-click > Move > Copy to Folder"
   },
   {
    "ar": "عشان تمسح مجلد: كليك يمين > Delete Folder، وبينقل محتواه للمحذوفات.",
    "en": "Right-click > Delete Folder.",
    "plain": "مسح المجلد بينقل محتواه للمحذوفات، فمش بيتمسح على طول.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Folder pane > right-click > Delete Folder"
   },
   {
    "ar": "عشان تغيّر اسم مجلد: كليك يمين > Rename، والقواعد اللي بتشاور عليه بتتحدث معاه.",
    "en": "Rename updates the rules that use it.",
    "plain": "تغيير اسم المجلد بيحدّث القواعد اللي بتشاور عليه، فمفيش قاعدة بتتكسر.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "right-click > Rename"
   },
   {
    "ar": "عشان تخلي مجلد ظاهر فوق: كليك يمين > Add to Favorites.",
    "en": "Add to Favorites pins it above.",
    "plain": "المفضلة بتخلي المجلد في الأعلى، وده أسرع من تدور في الشجرة.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "right-click > Add to Favorites"
   },
   {
    "ar": "عشان تعمل قاعدة تنقل رسايل مرسل معين: اختار الرسالة > Home > Rules > Create Rule.",
    "en": "Home > Rules > Create Rule.",
    "plain": "القاعدة بتنقل رسايل مرسل معين لمجلد، فالصندوق يفضل نضيف.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Rules > Create Rule"
   },
   {
    "ar": "في نافذة القاعدة تختار الشرط: من مين، أو في الموضوع كلمة، أو للمجموعة.",
    "en": "Pick the condition: sender, subject words, recipients.",
    "plain": "الشرط ممكن يكون على المرسل أو الموضوع، وده اللي بيحدد القاعدة بتشتغل امتى.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "وبعدها تختار الفعل: نقل لمجلد، أو تعليم كمقروء، أو حذف، أو تنبيه.",
    "en": "Pick the action: move, mark read, delete, alert.",
    "plain": "الفعل هو اللي بيحصل: نقل أو تعليم أو حذف أو تنبيه.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعمل قاعدة مركبة: Home > Rules > Manage Rules & Alerts > New Rule.",
    "en": "Manage Rules & Alerts > New Rule.",
    "plain": "القاعدة المركبة بتتظبط من مدير القواعد، وبتسمح بأكتر من شرط.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Rules > Manage Rules & Alerts"
   },
   {
    "ar": "في القاعدة المركبة، تقدر تجمع شرطين: من مديرك، وفي الموضوع كلمة \"تقرير\".",
    "en": "Combine conditions: from your manager and a subject word.",
    "plain": "جمع شرطين بيمنع القاعدة من الشغل على رسايل مش مقصودة.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "Stop processing more rules بيمنع القواعد اللي بعدها من الشغل على نفس الرسالة.",
    "en": "Stop processing more rules prevents later rules.",
    "plain": "وقف معالجة القواعد بعد كده بيمنع تعارض قاعدتين على نفس الرسالة.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تطبق القاعدة على الرسايل الموجودة: Manage Rules & Alerts > Run Rules Now.",
    "en": "Run Rules Now applies it to existing mail.",
    "plain": "تشغيل القواعد الآن بيطبقها على الرسايل الموجودة، مش على الجاي بس.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Manage Rules & Alerts > Run Rules Now"
   },
   {
    "ar": "عشان تعدل قاعدة: Manage Rules & Alerts > Change Rule > Edit Rule Settings.",
    "en": "Change Rule > Edit Rule Settings.",
    "plain": "تعديل القاعدة من مدير القواعد، وتقدر تغير الشرط أو الفعل.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Manage Rules & Alerts"
   },
   {
    "ar": "عشان توقف قاعدة مؤقتاً: شيل علامة الصح من جنبها في Manage Rules & Alerts.",
    "en": "Untick a rule to pause it.",
    "plain": "إيقاف القاعدة مؤقتاً بيحفظها من غير ما تشتغل، فترجع لها بعدين.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تحظر مرسل: كليك يمين على الرسالة > Junk > Block Sender.",
    "en": "Right-click > Junk > Block Sender.",
    "plain": "حظر المرسل بيمنع رسايله من الوصول للصندوق، وبتلاقيها في Junk.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "right-click > Junk > Block Sender"
   },
   {
    "ar": "عشان تشيل الحظر: Home > Junk > Junk E-mail Options > Blocked Senders، وبعدها تمسح الاسم.",
    "en": "Junk E-mail Options > Blocked Senders.",
    "plain": "لو حظرت حد بالغلط، امسحه من قائمة المحظورين والرسايل ترجع.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Junk > Junk E-mail Options"
   },
   {
    "ar": "عشان تسمح لمرسل دايماً: كليك يمين > Junk > Never Block Sender.",
    "en": "Junk > Never Block Sender.",
    "plain": "السماح الدائم لمرسل بيمنع فلتر السبام من تحريك رسايله.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "right-click > Junk > Never Block Sender"
   },
   {
    "ar": "Junk E-mail Options فيها أربع مستويات: No Automatic Filtering وLow وHigh وSafe Lists Only.",
    "en": "Junk levels: No Automatic Filtering, Low, High, Safe Lists Only.",
    "plain": "مستوى الفلترة بيحدد كم رسالة تتوقف، والعالي بيوقف أكتر وممكن يوقف رسايل مهمة.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تراجع الرسايل اللي اتظنت سبام بالغلط: افتح مجلد Junk E-mail قبل ما تفرغه.",
    "en": "Check the Junk E-mail folder before emptying it.",
    "plain": "راجع مجلد السبام قبل ما تفرغه، لأن رسايل مهمة بتقع فيه.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Junk E-mail"
   },
   {
    "ar": "عشان تمسح مجلد كامل: كليك يمين > Empty Folder، وبيتحول للمحذوفات.",
    "en": "Right-click > Empty Folder.",
    "plain": "تفريغ مجلد كامل بيحول محتواه للمحذوفات، وممكن ترجع منه.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "right-click > Empty Folder"
   },
   {
    "ar": "عشان تحفظ رسالة في الأرشيف: Home > Archive، وبتتنقل لمجلد Archive.",
    "en": "Home > Archive moves it to the Archive folder.",
    "plain": "الأرشيف بيشيل الرسالة من الصندوق وبيحطها في مكان للرجوع، مش بيحذفها.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Archive"
   },
   {
    "ar": "AutoArchive بيشتغل تلقائياً على جدول زمني، وبيتظبط من File > Options > Advanced > AutoArchive Settings.",
    "en": "File > Options > Advanced > AutoArchive Settings.",
    "plain": "الأرشفة التلقائية بتشتغل على جدول، وبتنقل القديم لوحدها.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "File > Options > Advanced"
   },
   {
    "ar": "عشان تعمل تنبيه لرسالة: Ctrl+Shift+G، وبعدها تحدد التاريخ والوقت.",
    "en": "Ctrl+Shift+G sets a follow-up.",
    "plain": "التنبيه بيفتح نافذة تذكير في الوقت اللي تحدده، فمش بتنسی الرد.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Follow Up"
   },
   {
    "ar": "الرسايل اللي عليها علامة متابعة بتظهر في To-Do List، وده بيمنع نسيان الرد.",
    "en": "Flagged mail appears in the To-Do List.",
    "plain": "الرسايل اللي عليها متابعة بتظهر في قائمة المهام، وده اللي بيمنع النسيان.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعمل تصنيف بلون: Home > Categorize > All Categories > New، وسمّيه بلون واضح.",
    "en": "Categorize > All Categories > New.",
    "plain": "التصنيف الجديد بياخد لون، واللون بيساعدك تلاقي الفئة بسرعة.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Categorize"
   },
   {
    "ar": "عشان تشوف الرسايل حسب التصنيف: View > View Settings > Group by > Categories.",
    "en": "Group by Categories.",
    "plain": "التجميع بالتصنيف بيجمع الرسايل المتشابهة، فتشوف كل حاجة عن جهة واحدة مع بعض.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "View > View Settings > Group by"
   },
   {
    "ar": "عشان تلاقي كل الرسايل اللي عليها علامة: افتح To-Do List أو Search Folder للـ Flagged.",
    "en": "The To-Do List collects flagged items.",
    "plain": "To-Do List بيعرض كل اللي عليه علامة في مكان واحد، فمش محتاج تفتح مجلد مجلد.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعمل Quick Step بيحوّل رسالة لمجلد ويعلمها مقروءة بضغطة: Home > Quick Steps > Create New.",
    "en": "Quick Steps automate two or three steps.",
    "plain": "Quick Step بيجمع خطوتين أو تلاتة في ضغطة، زي نقل لمجلد وتعليم مقروء مع بعض.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Quick Steps"
   },
   {
    "ar": "عشان تعمل Search Folder (مجلد بحث): Folder > New Search Folder، واختار النوع زي Unread Mail أو From a person.",
    "en": "Folder > New Search Folder.",
    "plain": "مجلد البحث بيتعمل من Folder، وتختار النوع اللي يهمك زي غير المقروء أو رسايل شخص.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Folder > New Search Folder"
   },
   {
    "ar": "Search Folder مابيحفظش رسايل، هو عرض حي لنتيجة شرط، فلو الرسالة اتمسحت بتختفي منه.",
    "en": "A search folder is a live view, not storage.",
    "plain": "مجلد البحث مش بيحفظ نسخة، فهو عرض حي للنتيجة، ولو الرسالة اتمسحت بتختفي منه.",
    "kind": "def",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تتجاهل محادثة: Home > Ignore، وكل الرسايل الجديدة فيها بتروح للمحذوفات.",
    "en": "Home > Ignore mutes the whole conversation.",
    "plain": "تجاهل المحادثة بيبعت كل ردودها للمحذوفات، وده ينفع في موضوع انتهى.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Ignore"
   },
   {
    "ar": "عشان توقف التجاهل: افتح Conversation History أو المجلد، واختار Stop Ignoring.",
    "en": "Stop Ignoring reverses it.",
    "plain": "لو تجاهلت محادثة وطلعت مهمة، Stop Ignoring بيرجعها للصندوق.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تنظّف محادثة من الردود المكررة: Home > Clean Up > Clean Up Conversation.",
    "en": "Clean Up Conversation removes redundant copies.",
    "plain": "تنظيف المحادثة بيشيل الردود المكررة ويسيب النسخة الأخيرة، فالقائمة تبقى أقصر.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Clean Up"
   },
   {
    "ar": "عشان تشوف المحادثة كلها في مكان واحد: View > Show as Conversations، وبعدها تتوسّع بالأسهم.",
    "en": "Show as Conversations groups the thread.",
    "plain": "عرض المحادثات بيجمع الردود تحت الأصل، وتتوسع بالأسهم عشان تشوف الردود كلها.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "View > Show as Conversations"
   },
   {
    "ar": "عشان تحدد الرسايل المقروءة والغير مقروءة: Ctrl+Q مقروء، Ctrl+U غير مقروء.",
    "en": "Ctrl+Q read, Ctrl+U unread.",
    "plain": "Ctrl+Q وCtrl+U بيغيروا حالة القراءة، وده بيفيد لو بتتابع رسايل بالترتيب.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعلم مجموعة كلها مقروءة: علم عليهم > Home > Mark as Read.",
    "en": "Select several and Mark as Read.",
    "plain": "تعليم مجموعة مقروءة بيمنع الرقم الأحمر من إنه يفضل جنب المجلد.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Mark as Read"
   },
   {
    "ar": "عشان ترجع رسالة اتمسحت: Deleted Items > Recover Deleted Items، وبترجع لو لسه في المدة.",
    "en": "Deleted Items > Recover Deleted Items.",
    "plain": "الرسايل المحذوفة نهائياً بترجع من Recover Deleted Items لو لسه في المدة.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Deleted Items > Recover Deleted Items"
   },
   {
    "ar": "قبل ما تفرّغ المحذوفات، دوّر فيها على أي رسالة مهمة اتمسحت بالغلط.",
    "en": "Search Deleted Items before emptying.",
    "plain": "قبل تفريغ المحذوفات، دوّر فيها، لأن رسايل مهمة بتتمسح بالغلط وقت التنضيف.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان ترتب المجلدات في مجموعات: كليك يمين على Inbox > New Folder، وحط المجلدات الفرعية تحته.",
    "en": "Nest folders under Inbox.",
    "plain": "المجلدات الفرعية بتنظم المشروع تحت أب واحد، فالنقل والمسح بيمشوا مع الأب.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعرف الرسالة رايحة فين بقاعدة: جرّب القاعدة على رسالة واحدة قبل ما تشغلها على الكل.",
    "en": "Test a rule on one message before running it widely.",
    "plain": "جرب القاعدة على رسالة واحدة الأول، لأن القاعدة الغلط بتخفي رسايل من غير ما تلاحظ.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تمنع قاعدة غلط، ابدأ بـ Move to folder بدل Delete، وانت بتشوف النتيجة.",
    "en": "Start a new rule with Move, not Delete.",
    "plain": "ابدأ القاعدة بـ Move to folder بدل Delete، فتشوف النتيجة قبل ما تخسر رسالة.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعمل قاعدة على موضوع معين: اختار كلمة في الموضوع > Home > Rules > Create Rule > Subject contains.",
    "en": "Rules can key on subject words.",
    "plain": "القاعدة على كلمة في الموضوع بتشتغل على الرسايل الجاية، مش القديمة.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تخلي رسايل المدير تنبّهك: Create Rule > Display in the New Item Alert window.",
    "en": "A rule can show a new-item alert.",
    "plain": "تنبيه المدير على الشاشة بيمنع تفويت رسالة مهمة وسط البريد اليومي.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعرف القواعد اللي شغالة على حسابك: File > Manage Rules & Alerts، وفيها قائمة كاملة.",
    "en": "File > Manage Rules & Alerts lists them.",
    "plain": "مدير القواعد بيوريك القواعد الشغالة كلها، فتعرف إيه اللي بيمشي على بريدك.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "File > Manage Rules & Alerts"
   },
   {
    "ar": "عشان تنسخ قاعدة لحساب تاني: في Manage Rules & Alerts > Copy، وبعدها Change Folder.",
    "en": "Copy a rule and change its folder.",
    "plain": "نسخ القاعدة لحساب تاني بيوفر إعادة بناء نفس الشروط من الأول.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Manage Rules & Alerts > Copy"
   },
   {
    "ar": "لو القاعدة مش شغالة، اتأكد إنها مفعّلة ومفيش قاعدة قبلها بـ Stop Processing.",
    "en": "Check the rule is enabled and nothing stops before it.",
    "plain": "لو القاعدة مش شغالة، دور على قاعدة قبلها فيها Stop Processing، لأنها بتوقف اللي بعدها.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "الرسايل المهمة في الشغل يفضل تفضل في Inbox أو مجلد متابعة، مش تختفي في مجلد بعيد.",
    "en": "Keep work-critical mail visible.",
    "plain": "رسايل الشغل المهمة خليها في الصندوق أو مجلد متابعة، لأن المجلد البعيد بيخليها تنسى.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعمل مجلد أرشيف شهري: Archive2026-01 وArchive2026-02، وبيسهل البحث بعدين.",
    "en": "Monthly archive folders make searching easy.",
    "plain": "مجلد أرشيف لكل شهر بيسهل البحث، لأنك بتدور في شهر واحد مش في سنة كاملة.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تنقل رسايل كتير مرة واحدة: علم على المدى > Ctrl+Shift+V، واختار المجلد.",
    "en": "Select a range and Ctrl+Shift+V.",
    "plain": "نقل مجموعة رسايل مرة واحدة بيوفر وقت كبير، وCtrl+Shift+V بيفتح قايمة المجلدات.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تخلي عمود الحجم ظاهر: View > Add Columns > Size، وبتشوف المرفقات الكبيرة.",
    "en": "View > Add Columns > Size.",
    "plain": "عمود الحجم بيوريك المرفقات الكبيرة، وده أول حاجة تتشال لما الصندوق يملى.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "View > Add Columns"
   },
   {
    "ar": "لو صندوقك قرب يمتلئ، رتب حسب Size ونزّل المرفقات الكبيرة أو امسحها.",
    "en": "Sort by Size to find the big items.",
    "plain": "الترتيب حسب الحجم بيوريك أكتر الرسايل تقل، فامسح المرفقات القديمة.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعمل Clean Up Folder: Home > Clean Up > Clean Up Folder، وبيشيل النسخ المكررة.",
    "en": "Clean Up Folder removes duplicate copies.",
    "plain": "تنظيف المجلد بيشيل النسخ المكررة من نفس المحادثة، والصندوق يبقى أخف.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Clean Up"
   },
   {
    "ar": "قبل Clean Up Folder، خد بالك إنه بيمسح الرسايل اللي فيها نفس النص، فراجعه على مجلد تجريبي الأول.",
    "en": "Try Clean Up on a test folder first.",
    "plain": "التنظيف بيعتمد على تشابه النص، فجربه على مجلد تجريبي الأول عشان متخسرش حاجة.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تصنّف رسالة كمهمة: اسحبها لـ Tasks، أو Home > Follow Up > Add Reminder.",
    "en": "Drag to Tasks or add a reminder.",
    "plain": "تحويل الرسالة لمهمة بيحطها في قائمة المهام، فمش بتضيع في البريد.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تحوّل رسالة لموعد: اسحبها لـ Calendar، وبتفتح كموعد فيه نص الرسالة.",
    "en": "Drag a message to Calendar to make an appointment.",
    "plain": "سحب الرسالة للتقويم بيعمل موعد فيه نص الرسالة، وده سريع لاجتماع من إيميل.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعمل مجلد للحاجات اللي مستنية رد: Waiting، وبتحط فيه كل رسالة مستنية إجابة.",
    "en": "A Waiting folder tracks replies you owe or expect.",
    "plain": "مجلد Waiting بيميز اللي مستني رد، فمش بتسأل نفسك كل يوم مين ماردش.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تنضّف Inbox كل يوم خمس دقايق: امسح، انقل، علّم كمتابعة، واقفل.",
    "en": "Five minutes a day keeps the Inbox usable.",
    "plain": "خمس دقايق تنضيف كل يوم بيمنع الصندوق من إنه يتراكم لآلاف الرسايل.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "لو المجلدات كترت وبقيت مش لاقي حاجة، رجّع التنظيم لخمس مجلدات أساسية بس.",
    "en": "Five core folders beat thirty unused ones.",
    "plain": "لو التنظيم كبر أوي، رجّع لخمس مجلدات أساسية، لأن التنظيم الزيادة بيمنعك تلاقي حاجة.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   }
  ],
  "calendar": [
   {
    "ar": "عشان تفتح التقويم: Ctrl+2، أو كليك على أيقونة التقويم تحت.",
    "en": "Ctrl+2 opens Calendar.",
    "plain": "Ctrl+2 بينقلك للتقويم من أي مكان، وده أسرع من الماوس.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Ctrl+2"
   },
   {
    "ar": "عشان تعمل موعد: Ctrl+Shift+A، وبيتفتح على التاريخ والوقت المحدد.",
    "en": "Ctrl+Shift+A makes an appointment.",
    "plain": "Ctrl+Shift+A بيفتح موعد جديد على التاريخ اللي انت واقف عليه.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Ctrl+Shift+A"
   },
   {
    "ar": "عشان تعمل اجتماع وتدعو ناس: Ctrl+Shift+Q، وبيفتح نافذة فيها Attendees.",
    "en": "Ctrl+Shift+Q makes a meeting with attendees.",
    "plain": "Ctrl+Shift+Q بيفتح اجتماع، وبيعتمد على خانة Attendees عشان يبعت الدعوات.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Ctrl+Shift+Q"
   },
   {
    "ar": "الموعد (Appointment) على تقويمك بس، والاجتماع (Meeting) بيتبعت دعوة لناس تانية.",
    "en": "An appointment is yours; a meeting invites others.",
    "plain": "الموعد على تقويمك بس، والاجتماع بيبعت دعوة، فاختار حسب لو حد تاني محتاج يعرف.",
    "kind": "def",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تدعو حد لاجتماع: في خانة To اكتب الإيميل أو اختار من جهات الاتصال.",
    "en": "Add attendees in the To box.",
    "plain": "خانة To في الاجتماع بتقبل إيميل أو اسم من جهات الاتصال، وبتظهر الأوقات الفاضية.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تشوف أوقات الناس فاضية إمتى: Meeting > Scheduling Assistant.",
    "en": "Scheduling Assistant shows everyone's availability.",
    "plain": "Scheduling Assistant بيوريك أوقات الناس، فمش بتختار وقت على العمياني.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Meeting > Scheduling Assistant"
   },
   {
    "ar": "في Scheduling Assistant، الخطوط الخضرا فاضي، والزرقا مشغول، والرمادية بره ساعات العمل.",
    "en": "Green is free, blue busy, grey outside work hours.",
    "plain": "الألوان في الجدول بتقول حالة كل شخص: فاضي أو مشغول أو بره ساعات العمل.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تختار قاعة اجتماعات: Rooms، وبتضيفها كأنها مشارك.",
    "en": "Add a room like an attendee.",
    "plain": "القاعات بتتضاف كمشارك، ولو محجوزة هتبان مشغولة في الجدول.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Meeting > Rooms"
   },
   {
    "ar": "عشان تخلي الموعد متكرر: Meeting > Recurrence، وتحدد يومي أو أسبوعي أو شهري وعدد المرات.",
    "en": "Recurrence sets a repeating event.",
    "plain": "التكرار بيتظبط بالمدة أو بعدد المرات، والاختيار بيأثر على كل النسخ بعدين.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Meeting > Recurrence"
   },
   {
    "ar": "لما تعدّل موعد متكرر، أوتلوك بيسألك: السلسلة كلها ولا النسخة دي بس.",
    "en": "Editing a series asks: this occurrence or the whole series.",
    "plain": "لما تعدل موعد متكرر، اختار النسخة دي بس لو التغيير استثناء، والسلسلة لو التغيير دايم.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تعمل موعد ليوم كامل: علم على All day event، وبيظهر في الشريط العلوي.",
    "en": "All day event sits in the top band.",
    "plain": "الموعد ليوم كامل بيظهر في الشريط العلوي، ومش بياخد ساعات في الجدول.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تعرض يومين أو أسبوع: View > Day أو Work Week أو Week أو Month.",
    "en": "View > Day / Work Week / Week / Month.",
    "plain": "عرض اليوم أو الأسبوع بيغير كمية التفاصيل اللي تشوفها، فاختار حسب شغلك.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "View > Day/Week/Month"
   },
   {
    "ar": "Schedule View بيعرض تقويمك وتقويم اللي معاك جنب بعض بالعرض الأفقي.",
    "en": "Schedule View lines up several calendars horizontally.",
    "plain": "Schedule View بيعرض تقاويم أكتر من شخص جنب بعض، فتلاقي وقت مشترك بسرعة.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "View > Schedule View"
   },
   {
    "ar": "عشان تقارن تقويمين فوق بعض: علم على Overlay في تبويب التقويم.",
    "en": "Overlay stacks two calendars.",
    "plain": "التراكب (Overlay) بيحط تقويمين فوق بعض، فتشوف التعارض من نظرة.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Calendar > Overlay"
   },
   {
    "ar": "عشان تغيّر حالة الموعد: Show As > Free أو Tentative أو Busy أو Out of Office.",
    "en": "Show As: Free, Tentative, Busy, Out of Office.",
    "plain": "حالة الموعد هي اللي الناس بتشوفها، فاختار Free لو مش مشغول فعلاً.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "لو عايز الناس تعرف إنك في أجازة، اختار Out of Office مش Busy.",
    "en": "Use Out of Office for leave, not Busy.",
    "plain": "Out of Office بيقول للناس إنك مش موجود، وده أوضح من Busy.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تخلي الموعد خاص: Private، وباقي الناس تشوف إنك مشغول بس.",
    "en": "Private hides the details from others.",
    "plain": "الموعد الخاص بيخلي الناس تشوف إنك مشغول بس، من غير تفاصيل.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تضيف تنبيه: Reminder، وبتحدد قبل الموعد بكام دقيقة.",
    "en": "A reminder alerts you before the event.",
    "plain": "التنبيه بيظهر قبل الموعد، والوقت اللي تختاره بيفرق حسب أهمية الموعد.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تغيّر التنبيه الافتراضي: File > Options > Calendar > Calendar options > Default reminders.",
    "en": "File > Options > Calendar sets the default reminder.",
    "plain": "التنبيه الافتراضي بيتطبق على كل موعد جديد، فظبطه مرة وارتاح.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "File > Options > Calendar"
   },
   {
    "ar": "عشان تحدّد ساعات العمل: File > Options > Calendar > Work time، وبتحدد الأيام والساعات.",
    "en": "Work time sets the working hours.",
    "plain": "ساعات العمل بتحدد الأوقات اللي الناس تشوفك فيها متاح، فظبطها صح.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "File > Options > Calendar > Work time"
   },
   {
    "ar": "عشان تضيف بلد تانية: File > Options > Calendar > Time zones > Show a second time zone.",
    "en": "A second time zone helps with remote teams.",
    "plain": "الساعة التانية بتوريك توقيت الطرف التاني، فمش بتحسب الفرق في دماغك.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "File > Options > Calendar"
   },
   {
    "ar": "في الاجتماع، ضيف المرفقات والملاحظات في نفس النافذة قبل ما تبعت الدعوة.",
    "en": "Add attachments and an agenda before sending.",
    "plain": "المرفقات والملاحظات في الدعوة بتوصل للمشاركين مع الدعوة نفسها.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تشوف مين رد: افتح الاجتماع من التقويم > Tracking، وفيها حالة كل مشارك.",
    "en": "The Tracking tab shows every response.",
    "plain": "تبويب Tracking بيوريك مين قبل ومين لسه، وده أسرع من تسأل واحد واحد.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Meeting > Tracking"
   },
   {
    "ar": "الردود: Accept أو Tentative أو Decline، وبتقدر تضيف تعليق قبل الإرسال.",
    "en": "Accept, Tentative, Decline.",
    "plain": "الرد بيعرّف المنظّم بموقفك، والتعليق بيوضح السبب لو مش هتحضر.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تقترح وقت تاني: Propose New Time، وبيروح للمنظّم كاقتراح.",
    "en": "Propose New Time sends an alternative.",
    "plain": "اقتراح وقت جديد بيروح للمنظّم، وهو اللي بيوافق أو يرفض.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Meeting > Propose New Time"
   },
   {
    "ar": "الموافقة على دعوة بتحط الموعد في تقويمك، والرفض بيشيله.",
    "en": "Accept adds it; Decline removes it.",
    "plain": "القبول بيحط الموعد في تقويمك، والرفض بيخلي المنظّم يعرف إنك مش جاي.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "لو قبلت دعوة واتغير ميعادها، أوتلوك بيحدّث الموعد تلقائياً.",
    "en": "Accepted meetings update when the organiser changes them.",
    "plain": "لو الميعاد اتغير بعد ما قبلت، الموعد بيتحدث لوحده، فمش محتاج تعمل حاجة.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تلغي اجتماع انت منظّمه: افتحه > Cancel Meeting، وبيتبعت إلغاء للكل.",
    "en": "Cancel Meeting notifies everyone.",
    "plain": "إلغاء الاجتماع بيتبعت للكل، والموعد بيتشال من تقاويمهم.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "لو انت مش المنظّم، تقدر ترفض أو تسيب المنصب بس، مش تلغي الاجتماع.",
    "en": "Only the organiser can cancel the meeting.",
    "plain": "لو انت مش المنظّم، سيب المنصب بدل ما تلغي اجتماع حد تاني.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تحوّل الدعوة لشخص تاني: Forward، مع ملاحظة إنه مش هيبقى مشارك رسمي.",
    "en": "Forwarding an invitation does not make them a participant.",
    "plain": "التحويل مش بيخلي الشخص مشارك رسمي، فهو بيشوف الدعوة بس.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تحجز وقت تركيز: اعمل موعد Show As = Busy اسمه Focus Time.",
    "en": "Block focus time as Busy.",
    "plain": "وقت التركيز بيتحجز كموعد مشغول، فمحدش يحجز عليك اجتماع في النص.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تنقل موعد: اسحبه لمكان جديد، أو افتحه وعدّل الوقت.",
    "en": "Drag to move an event.",
    "plain": "سحب الموعد بيغير وقته، ولو فيه مشاركين بيتسألك تبعت تحديث ولا لأ.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تعمل نسخة من موعد: Ctrl+اسحب، وبتطلع نسخة بنفس التفاصيل.",
    "en": "Ctrl+drag copies an event.",
    "plain": "Ctrl مع السحب بيعمل نسخة من الموعد، وده أسرع من تعيد كتابته.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تطبع التقويم: File > Print، واختار Weekly Style أو Monthly Style.",
    "en": "File > Print offers weekly and monthly styles.",
    "plain": "طباعة التقويم بتطلع شكل أسبوعي أو شهري، وده أنفع للتعليق على الورق.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "File > Print"
   },
   {
    "ar": "عشان تشوف التقويم في الإيميل: Calendar Peek بيظهر لما تحط الماوس على أيقونة التقويم.",
    "en": "Calendar Peek shows it without switching module.",
    "plain": "Calendar Peek بيوريك مواعيدك من غير ما تسيب البريد.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تبحث في التقويم: خانة البحث في تبويب التقويم، وتقدر تدور بكلمة في الموضوع.",
    "en": "The search box works in Calendar too.",
    "plain": "البحث في التقويم بيدور في الموضوع والمكان، فتلاقي اجتماع قديم بسرعة.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تضيف عطلات رسمية: File > Options > Calendar > Add Holidays.",
    "en": "File > Options > Calendar > Add Holidays.",
    "plain": "إضافة العطلات الرسمية بتمنع حجز اجتماعات في أيام مش شغل.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "File > Options > Calendar > Add Holidays"
   },
   {
    "ar": "عشان تصنّف المواعيد: Categorize، زي محاضرات واجتماعات وإجازات بألوان مختلفة.",
    "en": "Categorize appointments by colour.",
    "plain": "التصنيف بالألوان بيخلي نوع الموعد يبان من نظرة على الأسبوع.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تعمل مجموعة تقويمات: Calendar Groups > Create New Calendar Group، وتجمع فيها تقويمات الفريق.",
    "en": "Calendar Groups collect team calendars.",
    "plain": "مجموعة التقويمات بتجمع تقاويم الفريق تحت اسم واحد، فتشوفهم مع بعض.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Calendar Groups"
   },
   {
    "ar": "عشان تفتح تقويم حد تاني: Open Calendar > From Address Book، وبيظهر جنب تقويمك.",
    "en": "Open Calendar > From Address Book.",
    "plain": "تقويم الزميل بيتفتح جنب تقويمك، وده بيسهل تلاقي وقت مشترك.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Open Calendar"
   },
   {
    "ar": "لو مش شايف تفاصيل تقويم زميلك، ده صلاحيات مشاركة، وبيتحدد من عنده.",
    "en": "Missing details are a sharing permission.",
    "plain": "لو مش شايف تفاصيل تقويم حد، دي صلاحية مشاركة من عنده، مش مشكلة عندك.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تشارك تقويمك: Home > Share Calendar، وبتحدد الشخص وصلاحية العرض.",
    "en": "Share Calendar sets what others can see.",
    "plain": "مشاركة التقويم بتحدد صلاحية العرض، فممكن تدي تفاصيل أو أوقات بس.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Home > Share Calendar"
   },
   {
    "ar": "عشان تبعت مواعيدك كصورة أو جدول: Home > E-mail Calendar، وبتختار المدى والتفاصيل.",
    "en": "E-mail Calendar sends a snapshot.",
    "plain": "إرسال التقويم بالإيميل بيدي الناس جدولك كنص أو صورة، من غير صلاحية.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Home > E-mail Calendar"
   },
   {
    "ar": "عشان تصدّر التقويم: File > Save Calendar، وبيتحفظ كملف .ics.",
    "en": "File > Save Calendar exports .ics.",
    "plain": "التصدير لملف ics بيخليك تنقل المواعيد لبرنامج تاني.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "File > Save Calendar"
   },
   {
    "ar": "عشان تستورد تقويم من ملف .ics: File > Open & Export > Import an iCalendar (.ics).",
    "en": "File > Open & Export > Import an iCalendar.",
    "plain": "الاستيراد من ics بيضيف المواعيد لتقويمك، وتقدر تختار التقويم الوجهة.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "File > Open & Export"
   },
   {
    "ar": "عشان تخلي الموعد متاح للكل من غير دعوة: Publish Online أو Share، حسب نوع الحساب.",
    "en": "Publishing depends on the account type.",
    "plain": "النشر على الإنترنت بيدي رابط للمواعيد، وده مش مناسب لكل حساب.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "قبل ما تعمل اجتماع، اسأل نفسك: ينفع إيميل؟ الاجتماع بياكل وقت كل الحاضرين.",
    "en": "Ask whether an email would do instead.",
    "plain": "قبل ما تعمل اجتماع، فكر لو ينفع إيميل، لأن الاجتماع بياكل وقت كل الحاضرين.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "خلي مدة الاجتماع 25 أو 50 دقيقة بدل 30 و60، وده بيدي مساحة تنفس بين الاجتماعات.",
    "en": "25 and 50 minute meetings leave breathing room.",
    "plain": "مدة 25 أو 50 دقيقة بتدي مساحة تنفس، والناس بتيجي مرتاحة للاجتماع اللي بعده.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "في الدعوة، اكتب هدف الاجتماع وجدول الأعمال، عشان الناس تيجي مستعدة.",
    "en": "Put the goal and agenda in the invitation.",
    "plain": "هدف الاجتماع في الدعوة بيخلي الناس تجهز، والاجتماع بيخلص أسرع.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "لو الاجتماع هيبقى أونلاين، حط رابط الاجتماع في المكان المخصص أو في نص الدعوة.",
    "en": "Put the online meeting link in the invitation.",
    "plain": "رابط الاجتماع الأونلاين لازم يبقى واضح في الدعوة، وإلا كل واحد يدور عليه.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تعرف الناس هتوصل إمتى: في الرد بتقدر تكتب تعليق، وبيظهر للمنظّم في Tracking.",
    "en": "Responses with comments show on the Tracking tab.",
    "plain": "التعليق في الرد بيوصل للمنظّم، فتقدر تقول إنك هتتأخر عشر دقايق.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "لو الموعد اتأجل، حدّثه من التقويم عشان الدعوات تتحدث تلقائياً، مش تبعت إيميل جديد.",
    "en": "Update the event so invitations refresh.",
    "plain": "تحديث الموعد من التقويم بيبعت تحديث للكل، وده أنضف من إيميل جديد.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تعمل موعد أسبوعي ثابت: Recurrence > Weekly > كل يوم أحد، وعدد المرات أو بدون نهاية.",
    "en": "Weekly recurrence with an end date.",
    "plain": "التكرار الأسبوعي بيعمل سلسلة، والتعديل عليها بيسألك عن النطاق.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "لو نسيت تحدد نهاية للتكرار، السلسلة بتفضل للأبد؛ راجع Recurrence وحدد النهاية.",
    "en": "A series without an end repeats forever.",
    "plain": "سلسلة من غير نهاية بتفضل تتكرر، فراجعها كل فترة وحدد نهاية لو مش محتاجها.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تحذف موعد متكرر: Delete > Delete Occurrence أو Delete Series.",
    "en": "Delete one occurrence or the whole series.",
    "plain": "حذف نسخة واحدة بيخلي باقي السلسلة، وحذف السلسلة بيشيل الكل.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "لو المواعيد كتير ومش لاحق، ابدأ بتقصير المدد وتقليل عدد الحاضرين.",
    "en": "Shorter meetings with fewer people.",
    "plain": "لو المواعيد كتير، قصّر المدد وقلل الحاضرين، وده أسرع من تحاول تلحق.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "في التقويم، اللون بيساعد: اجتماعات بلون، تدريب بلون، إجازة بلون تالت.",
    "en": "Colour-code meeting types.",
    "plain": "لون لكل نوع موعد بيخلي الأسبوع مفهوم من نظرة واحدة.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تضيف مهمة للتقويم: اسحبها من Tasks للتقويم، وبتظهر كموعد.",
    "en": "Drag a task onto the calendar.",
    "plain": "المهمة اللي في التقويم بتاخد وقت، فمش بتفضل في قائمة بس.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "قبل ما تقبل دعوة، شوف هل فيه تعارض: أوتلوك بيعرض التعارض في نفس النافذة.",
    "en": "Outlook shows conflicts before you accept.",
    "plain": "أوتلوك بيوريك التعارض قبل القبول، فمتقبلش على العمياني.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "لو قبلت دعوة بالغلط، افتحها واختار Decline، وده بيبلّغ المنظّم.",
    "en": "Decline notifies the organiser.",
    "plain": "لو قبلت بالغلط، الرفض بيبلّغ المنظّم وبيشيل الموعد من تقويمك.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تعمل موعد من رسالة: اسحب الرسالة لتبويب التقويم، وبيتحول لموعد فيه نصها.",
    "en": "Drag an email to Calendar.",
    "plain": "سحب رسالة للتقويم بيعمل موعد فيه نصها، وده بيفيد لو الرسالة فيها تفاصيل اجتماع.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "لو بتشتغل مع فريق في بلد تاني، فعّل الساعة التانية واكتب المواعيد بالتوقيت المحلي للطرفين.",
    "en": "Show a second time zone and state both times.",
    "plain": "الساعة التانية بتوريك توقيت الطرف التاني، فمش بتحسب الفرق في دماغك.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   }
  ],
  "people": [
   {
    "ar": "وحدة People (Ctrl+4) فيها جهات الاتصال ومجموعاتها.",
    "en": "Ctrl+4 opens People.",
    "plain": "Ctrl+4 بينقلك للأشخاص، وده أسرع من تدور في القوايم.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Ctrl+4"
   },
   {
    "ar": "عشان تضيف جهة اتصال: Ctrl+Shift+C، واكتب الاسم والإيميل والتليفون.",
    "en": "Ctrl+Shift+C adds a contact.",
    "plain": "جهة الاتصال بتتضاف ببياناتها، وبعدها بتظهر في الإكمال التلقائي للعناوين.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Ctrl+Shift+C"
   },
   {
    "ar": "عشان تضيف مرسل رسالة لجهات الاتصال: كليك يمين على اسمه > Add to Outlook Contacts.",
    "en": "Right-click the sender > Add to Outlook Contacts.",
    "plain": "إضافة المرسل لجهات الاتصال بتخلي اسمه يظهر في الرسايل الجاية، فمش بتنساه.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "right-click > Add to Outlook Contacts"
   },
   {
    "ar": "جهة الاتصال فيها حقول كتير: الاسم الأول والأخير، الشركة، الوظيفة، التليفون، والعنوان.",
    "en": "A contact holds name, company, phones, address, notes.",
    "plain": "الحقول الكاملة بتخلي جهة الاتصال مفيدة بعدين، مش اسم وإيميل بس.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "خانة Notes مفيدة تسجل فيها أي معلومة عن الشخص، زي إنه بيفضل الاتصال بعد الضهر.",
    "en": "Notes hold the small facts you would otherwise forget.",
    "plain": "الملاحظات في جهة الاتصال بتفكرك بأي حاجة مهمة عن الشخص قبل ما تكلمه.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تضيف صورة لجهة اتصال: دبل كليك على الصورة > Add Picture.",
    "en": "Add Picture on the contact card.",
    "plain": "الصورة بتخليك تفتكر الشخص، وده بيفيد لو بتتعامل مع ناس كتير.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "Contact Card بتظهر لما تحط الماوس على الاسم في رسالة، وفيها الإيميل والتليفون بسرعة.",
    "en": "The contact card appears on hover.",
    "plain": "بطاقة الاتصال بتظهر بسرعة من غير ما تفتح جهة الاتصال كاملة.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تعمل مجموعة: Ctrl+Shift+L، وسمّيها زي team_alhayat، وبعدها Add Members.",
    "en": "Ctrl+Shift+L makes a contact group.",
    "plain": "المجموعة بتتجمع باسم واضح، وبتتحدث لما الأعضاء يتغيروا.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Ctrl+Shift+L"
   },
   {
    "ar": "المجموعة بتوفر وقت، لكن لو حد فيها اتغير لازم تعدّلها، مش تعتمد على الذاكرة.",
    "en": "Update the group when a member changes.",
    "plain": "المجموعة القديمة ممكن يبقى فيها ناس مش المفروض، فراجعها قبل أي إرسال جماعي.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "في الرسالة، اضغط السهم جنب اسم المجموعة واختار Expand عشان تشوف الأعضاء وتتأكد.",
    "en": "Expand shows the members before you send.",
    "plain": "Expand بيوريك الأعضاء الحقيقيين، فمش بتبعت لمجموعة مش متأكد منها.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تصنّف جهات الاتصال: Categorize، زي موردين وطلبة وزملاء.",
    "en": "Categorize contacts by relationship.",
    "plain": "تصنيف جهات الاتصال بيسهل تلاقي الموردين أو الطلبة لما تحتاجهم.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Home > Categorize"
   },
   {
    "ar": "عشان تلاقي حد بسرعة: اكتب حرفين في خانة البحث في People.",
    "en": "The People search box finds by name.",
    "plain": "البحث بحرفين بيلاقي الاسم بسرعة، وده أسرع من تنزل في القايمة.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تشوف جهات الاتصال في قائمة: View > List View، وبتفرز بالأعمدة.",
    "en": "View > List View sorts by column.",
    "plain": "عرض القائمة بيفرز بالأعمدة، فتقدر ترتب بالشركة أو الاسم.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "View > List View"
   },
   {
    "ar": "Address Book (Ctrl+Shift+B) بيوريك جهات الاتصال والجالوبال ليست بتاعة الشركة.",
    "en": "Ctrl+Shift+B opens the address book.",
    "plain": "دفتر العناوين بيشمل جهات الاتصال والجالوبال ليست بتاعة الشركة.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Ctrl+Shift+B"
   },
   {
    "ar": "عشان تحفظ جهة اتصال كملف: افتحها > File > Save As > vCard Files (.vcf).",
    "en": "Save a contact as .vcf.",
    "plain": "حفظ جهة الاتصال كملف vcf بيخليك تنقلها لجهاز أو برنامج تاني.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "File > Save As > vCard"
   },
   {
    "ar": "عشان تبعت جهة اتصال لحد: Forward Contact، أو Insert > Outlook Item في رسالة.",
    "en": "Forward Contact sends the card.",
    "plain": "إرسال جهة الاتصال بيوصل كملف، والمستلم يضيفها بضغطة.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تستورد جهات اتصال من ملف CSV: File > Open & Export > Import/Export > Import from another program.",
    "en": "File > Open & Export > Import/Export.",
    "plain": "الاستيراد من CSV بيوفر إدخال مئات الأسماء يدوي.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "File > Open & Export"
   },
   {
    "ar": "قبل الاستيراد، اربط الأعمدة صح: الاسم في Name، والإيميل في E-mail Address.",
    "en": "Map the columns before importing.",
    "plain": "لو الأعمدة مش مربوطة صح، الأسماء بتستورد في خانة غلط، فراجع الربط.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "لو عندك جهات اتصال مكررة، رتب List View بالاسم وامسح المكرر يدوي — أوتلوك مابيدمجهمش لوحده.",
    "en": "Outlook does not merge duplicates automatically.",
    "plain": "أوتلوك مابيدمجش المكرر لوحده، فالتنظيف اليدوي ضروري بعد الاستيراد.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تعمل دمج بريدي من جهات الاتصال: Word > Mailings > Select Recipients > Choose from Outlook Contacts.",
    "en": "Word Mailings uses Outlook contacts.",
    "plain": "الدمج البريدي من Word بيسحب من جهات الاتصال، فتقدر تبعت لكل واحد باسمه.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Word > Mailings > Select Recipients"
   },
   {
    "ar": "المهام: Ctrl+Shift+K بيعمل مهمة جديدة.",
    "en": "Ctrl+Shift+K makes a task.",
    "plain": "Ctrl+Shift+K بيفتح مهمة جديدة من أي مكان.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Ctrl+Shift+K"
   },
   {
    "ar": "المهمة فيها: الموضوع، البداية، الاستحقاق، الحالة، النسبة المنجزة، والتنبيه.",
    "en": "A task holds subject, start, due, status, percent, reminder.",
    "plain": "المهمة بتبقى مفيدة لما فيها تاريخ استحقاق وحالة، مش موضوع بس.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "To-Do List بتجمع المهام والرسايل اللي عليها علامة متابعة في مكان واحد.",
    "en": "The To-Do List collects tasks and flagged mail.",
    "plain": "قائمة المهام بتجمع المهام والرسايل المعلّمة، فمفيش حاجة بتنسى.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Ctrl+4 > To-Do List"
   },
   {
    "ar": "عشان تحوّل رسالة لمهمة: اسحبها لـ Tasks، وبتتحول لمهمة فيها نص الرسالة.",
    "en": "Drag a message to Tasks.",
    "plain": "تحويل الرسالة لمهمة بيحفظ نصها، فمش محتاج تفتحها تاني.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تعلّم مهمة كاملة: علم عليها واضغط Mark Complete، وبتختفي من القائمة النشطة.",
    "en": "Mark Complete closes the task.",
    "plain": "تعليم المهمة كاملة بيشيلها من القائمة النشطة، فالقائمة تفضل واقعية.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Home > Mark Complete"
   },
   {
    "ar": "عشان مهمة تتكرر: Task > Recurrence، زي تقرير أسبوعي كل خميس.",
    "en": "Recurrence repeats a task.",
    "plain": "المهمة المتكررة بتفضل تطلع في موعدها، زي تقرير كل خميس.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Task > Recurrence"
   },
   {
    "ar": "عشان تسند مهمة لزميل (في Exchange): Task > Assign Task، وبتبعتله طلب.",
    "en": "Assign Task sends a task request.",
    "plain": "إسناد المهمة بيبعتها لزميل، والمتابعة بتبقى من عنده.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Task > Assign Task"
   },
   {
    "ar": "لما تسند مهمة، مابتقدرش تعدّلها عندك بعد كده؛ بتبقى عند الشخص التاني.",
    "en": "An assigned task belongs to the assignee.",
    "plain": "بعد الإسناد المهمة بتبقى عند الشخص التاني، فمش هتقدر تعدلها عندك.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تتابع شغل حد: ابعتله Task Request واطلب تحديث، بدل ما تسأله كل يوم.",
    "en": "Task requests reduce status chasing.",
    "plain": "طلب تحديث بيسأل عن الحالة، وده أسرع من مكالمة كل يوم.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تعمل تنبيه لمهمة: Reminder، وحدد التاريخ والوقت.",
    "en": "A reminder on the task.",
    "plain": "تنبيه المهمة بيرجعها في وقت تختاره، فمش بتعتمد على ذاكرتك.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تصنّف المهام: Categorize، زي إداري وتدريب ومتابعة.",
    "en": "Categorize tasks.",
    "plain": "تصنيف المهام بيساعدك ترتب الأولويات، زي إداري وتدريب.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تشوف المهام المتأخرة: View > Overdue Tasks، أو رتب بعمود Due Date.",
    "en": "Sort by Due Date to see overdue work.",
    "plain": "عرض المتأخرات بيوريك اللي فات ميعاده، وده أول حاجة تخلص.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تخلي المهام ظاهرة وانت في البريد: View > To-Do Bar > Tasks.",
    "en": "View > To-Do Bar > Tasks.",
    "plain": "شريط المهام في البريد بيخليك تشوف مهامك وانت بتقرا الرسايل.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "View > To-Do Bar"
   },
   {
    "ar": "To-Do Bar بيعرض كمان التقويم والرسايل المعلّمة في عمود على اليمين.",
    "en": "The To-Do Bar shows calendar and flagged mail.",
    "plain": "شريط المهام فيه كمان التقويم والرسايل المعلّمة، فكل حاجة في عمود واحد.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تحدد مهمة كمهمة شخصية: Private، عشان ماتظهرش لحد بيشوف تقويمك.",
    "en": "Private hides the task details.",
    "plain": "المهمة الخاصة مش بتظهر لحد بيشوف تقويمك أو مهامك.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "لو مهمة كبيرة، قسمها لمهام صغيرة بتاريخ استحقاق لكل واحدة.",
    "en": "Split big tasks into smaller dated ones.",
    "plain": "المهمة الكبيرة بتتقسم لمهام صغيرة، لأن كل واحدة ليها تاريخ ونتيجة.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تشوف المهام حسب الشخص: Group by > Contacts، وبتعرف كل شخص مستني إيه منك.",
    "en": "Group tasks by contact.",
    "plain": "التجميع حسب الشخص بيوريك كل شخص مستني إيه منك.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "خلي أسماء المهام أفعال واضحة: \"ابعت تقرير الحضور\" أفضل من \"تقرير\".",
    "en": "Start task names with a verb.",
    "plain": "اسم المهمة بفعل واضح بيخليك تعرف تبدأ منين، ومش محتاج تفتكر.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تمسح مهمة: علم عليها > Delete، وبتروح للمحذوفات زي الرسايل.",
    "en": "Delete moves it to Deleted Items.",
    "plain": "مسح المهمة بيروح للمحذوفات زي الرسايل، فممكن ترجع.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان ترجع مهمة اتمسحت: Deleted Items > Recover Deleted Items.",
    "en": "Recover Deleted Items brings it back.",
    "plain": "استرجاع مهمة اتمسحت من المحذوفات، لو لسه في المدة.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Deleted Items"
   },
   {
    "ar": "لو بتستخدم أوتلوك على أكتر من جهاز، المهام بتتزامن مع السيرفر في حسابات Exchange.",
    "en": "Tasks sync through Exchange accounts.",
    "plain": "المهام بتتزامن مع السيرفر في Exchange، فبتظهر على كل أجهزتك.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "في جهات الاتصال، خانة Company مفيدة لو بتتعامل مع شركات، وتقدر تجمّع حسبها.",
    "en": "Company groups contacts by organisation.",
    "plain": "خانة الشركة بتخليك تجمّع جهات الاتصال حسب الجهة اللي بتتعامل معاها.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تشوف كل رسايل شخص معين: افتح جهة الاتصال > Activities، أو ابحث بإيميله.",
    "en": "Contact Activities lists the related items.",
    "plain": "Activities في جهة الاتصال بتوريك كل الرسايل والمواعيد مع الشخص.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تضيف رقم تليفون تاني: Phone numbers فيها Business وHome وMobile وOther.",
    "en": "Several phone fields are available.",
    "plain": "أكتر من رقم تليفون بيفيد لو الشخص ليه رقم شغل ورقم شخصي.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "لو بتستخدم جهة الاتصال على الموبايل، تأكد إنها متزامنة مع الحساب مش محفوظة على الجهاز بس.",
    "en": "Keep contacts on the account, not the device only.",
    "plain": "لو جهة الاتصال محفوظة على الجهاز بس، مش هتلاقيها على جهاز تاني.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "في مقابلة أو اجتماع، سجّل اسم الشخص وشركته في جهة اتصال بعد اللقاء مباشرة.",
    "en": "Record the contact right after meeting someone.",
    "plain": "تسجيل بيانات الشخص بعد اللقاء مباشرة بيمنع نسيان التفاصيل المهمة.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "قبل ما تبعت لمجموعة كبيرة، راجع الأعضاء: مجموعة قديمة ممكن يبقى فيها ناس مش المفروض تشوف الرسالة.",
    "en": "Review old group membership before sending.",
    "plain": "المجموعة القديمة ممكن يبقى فيها ناس مش المفروض، فراجعها قبل أي إرسال جماعي.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تعمل مجموعة موردين: Contact Group منفصلة، وبتحطها في Bcc لما تبعت للكل.",
    "en": "Suppliers in their own group, sent via Bcc.",
    "plain": "مجموعة الموردين في Bcc بتحمي عناوينهم، وكلهم بيوصلهم نفس الرسالة.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تحتفظ بسجل: خلي Notes في جهة الاتصال فيها ملخص آخر تواصل مع الشخص.",
    "en": "Keep a short contact history in Notes.",
    "plain": "ملخص آخر تواصل في الملاحظات بيفكرك انت اتكلمت معاه امتى وعن إيه.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   }
  ],
  "search": [
   {
    "ar": "البحث السريع: Ctrl+E بيروح لخانة البحث، واكتب أي كلمة، وEnter.",
    "en": "Ctrl+E focuses the search box.",
    "plain": "Ctrl+E بينقلك لخانة البحث في الوحدة اللي انت فيها، والنتيجة تظهر وانت بتكتب.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5",
    "path": "Ctrl+E"
   },
   {
    "ar": "البحث بيدور في المجلد الحالي افتراضياً، فلو مش لاقي حاجة غيّر النطاق.",
    "en": "Search starts in the current folder.",
    "plain": "البحث بيدور في المجلد الحالي، فلو مش لاقي حاجة وسّع النطاق.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "النطاق: Search tab > Scope، واختار Current Folder أو All Folders أو All Outlook Items.",
    "en": "Scope: Current Folder, All Folders, All Outlook Items.",
    "plain": "تغيير النطاق بيدور في كل المجلدات أو في كل عناصر أوتلوك.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5",
    "path": "Search > Scope"
   },
   {
    "ar": "عشان تلاقي مرفق: اكتب hasattachment:yes في خانة البحث.",
    "en": "hasattachment:yes finds attachments.",
    "plain": "hasattachment:yes بيلاقي الرسايل اللي فيها مرفقات، وده أسرع من تدور بعينك.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور على مرسل: from:ahmed@example.com أو from:Ahmed.",
    "en": "from: filters by sender.",
    "plain": "from: بيدور على المرسل، وتقدر تكتب جزء من الاسم أو الإيميل كامل.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور على مستلم: to:ahmed@example.com.",
    "en": "to: filters by recipient.",
    "plain": "to: بيدور على المستلم، وده بيفيد لو بتدور على رسايل بعتها لشخص.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور في الموضوع بس: subject:فاتورة.",
    "en": "subject: searches the subject only.",
    "plain": "subject: بيدور في الموضوع بس، فبيلاقي الرسالة أسرع من البحث في النص كله.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور في نص الرسالة: body:\"كلمة محددة\".",
    "en": "body: searches the message text.",
    "plain": "body: بيدور في نص الرسالة، وحط الكلمة بين علامتي تنصيص لو فيها أكتر من كلمة.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور في فترة: received:>=01/05/2026، أو received:this week.",
    "en": "received:>=01/05/2026 filters by date.",
    "plain": "received: بيدور في تاريخ الوصول، وتقدر تكتب تاريخ أو this week.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور في المرسل: sent:last month.",
    "en": "sent: filters by send date.",
    "plain": "sent: بيدور في تاريخ الإرسال، وlast month أو last week بيديك فترة جاهزة.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تجمع شرطين: from:ahmed AND subject:تقرير، والـ AND مش لازم تتكتب، لأنها ضمنية.",
    "en": "Conditions are ANDed by default.",
    "plain": "الشرطين بيتكتبوا مع بعض والـ AND ضمنية، فالنتيجة لازم تحقق الاتنين.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور على واحد من اتنين: from:ahmed OR from:mona، والـ OR لازم تكون حروف كبيرة.",
    "en": "OR must be in capitals.",
    "plain": "OR لازم تكون حروف كبيرة، لأن أوتلوك بيفهمها كشرط مش كلمة عادية.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تستبعد حاجة: NOT كلمة، أو -كلمة.",
    "en": "NOT or a minus sign excludes a term.",
    "plain": "NOT أو شرطة قبل الكلمة بتستبعد النتايج اللي فيها الكلمة دي.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور على جملة بالظبط: حطها بين علامتي تنصيص \"تقرير الحضور الشهري\".",
    "en": "Quotes search an exact phrase.",
    "plain": "الجملة بين علامتي تنصيص بتدور على النص بالظبط بالترتيب، مش على الكلمات متفرقة.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور على رسالة عليها تصنيف: category:Red، أو اسم التصنيف اللي انت عملته.",
    "en": "category: filters by colour category.",
    "plain": "category: مع اسم التصنيف بتلاقي رسايل الفئة، بشرط تكون مستخدمة على الرسايل فعلاً.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تلاقي الرسايل المهمة: importance:high.",
    "en": "importance:high filters by priority.",
    "plain": "importance:high بيطلع الرسايل اللي اتبعتت بأهمية عالية بس.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تلاقي اللي عليه علامة: followupflag:followup.",
    "en": "followupflag:followup finds flagged mail.",
    "plain": "followupflag:followup بيلاقي كل اللي عليه علامة متابعة، وده أسرع من تدور في القايمة.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "Search tab فيه أزرار Refine: From وSubject وHas Attachments وCc وCategory.",
    "en": "The Refine group builds the query for you.",
    "plain": "أزرار Refine بتضيف شروط بضغطة بدل ما تكتب صيغة البحث.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5",
    "path": "Search > Refine"
   },
   {
    "ar": "زر This Week أو This Month في Refine بيضيف شرط تاريخ بسرعة.",
    "en": "Refine adds date conditions.",
    "plain": "زر الفترة الزمنية بضيف شرط تاريخ، وده بيقلل النتايج بسرعة.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تمسح البحث وترجع للقائمة: Esc، أو علامة X في خانة البحث.",
    "en": "Esc clears the search.",
    "plain": "Esc أو علامة X بترجعك للقائمة، ومش بتقفل البحث بس بتلغي الشرط.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5",
    "path": "Esc"
   },
   {
    "ar": "نتايج البحث بتظهر في نفس القائمة، وبتقدر تفرزها وتجمعها زي أي مجلد.",
    "en": "Results sort and group like any list.",
    "plain": "نتايج البحث في نفس القائمة، فتقدر تفرزها زي أي مجلد من غير ما تحفظها.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تحفظ بحث بتكرره: بعد البحث > Search tab > Search Folder.",
    "en": "Search > Search Folder saves the query.",
    "plain": "حفظ البحث كمجلد بيخليه موجود في لوحة المجلدات، فمش بتعيد كتابة الشرط.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5",
    "path": "Search > Search Folder"
   },
   {
    "ar": "عشان تشوف آخر عمليات بحث: اضغط في خانة البحث الفاضية، وبتظهر قائمة Recent Searches.",
    "en": "Recent Searches appears in the empty search box.",
    "plain": "الضغط في خانة البحث الفاضية بيوري آخر عمليات البحث، فترجع لواحد منها بضغطة.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تبحث بحث متقدم: Ctrl+Shift+F، وبتفتح نافذة Advanced Find بتبويبات.",
    "en": "Ctrl+Shift+F opens Advanced Find.",
    "plain": "البحث المتقدم من Advanced Find بيفتح نافذة فيها تبويبات للشروط.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5",
    "path": "Ctrl+Shift+F"
   },
   {
    "ar": "في Advanced Find، تبويب Messages فيه From وSent To وSubject وBody.",
    "en": "Advanced Find has Messages, More Choices and Advanced tabs.",
    "plain": "تبويب الرسايل فيه المرسل والمستلم والموضوع والنص، وده أشمل من البحث السريع.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "تبويب More Choices فيه Size وOnly items with attachments وCategory.",
    "en": "More Choices filters size and attachments.",
    "plain": "خيارات أكتر فيها الحجم ووجود مرفق والتصنيف، فتقدر تدور بمرفق أو بحجم.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "تبويب Advanced بيسمح بشرط زي contains \"تقرير\" على حقل معين.",
    "en": "The Advanced tab builds field conditions.",
    "plain": "تبويب المتقدم بيسمح بشرط زي contains على حقل معين، وده للحالات الدقيقة.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "لو محتاج wildcard، استخدم Advanced Find مش البحث السريع.",
    "en": "Use Advanced Find when you need wildcards.",
    "plain": "الـ wildcard في البحث المتقدم بس، والبحث السريع مش بيفهمه.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور في التقويم: روح لتبويب التقويم واكتب في خانة البحث، وبيبحث في المواعيد.",
    "en": "Calendar has its own search box.",
    "plain": "البحث في التقويم بيدور في المواعيد، فلازم تكون في تبويب التقويم الأول.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور في جهات الاتصال: تبويب People > خانة البحث.",
    "en": "People has its own search box.",
    "plain": "البحث في الأشخاص بيدور في الأسماء والإيميلات والتليفونات.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "لو بتدور في أكتر من حساب، اتأكد إن النطاق All Mailboxes أو All Outlook Items.",
    "en": "Choose All Mailboxes to search every account.",
    "plain": "لو بتدور في أكتر من حساب، وسّع النطاق لكل الصناديق، وإلا النتيجة ناقصة.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "البحث بيعتمد على فهرس ويندوز، فلو النتيجة ناقصة ممكن الفهرس محتاج إعادة بناء.",
    "en": "Search uses the Windows index.",
    "plain": "البحث بيعتمد على فهرس ويندوز، فلو النتيجة ناقصة الفهرس ممكن يكون ناقص.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تراجع إعدادات الفهرس: File > Options > Search > Indexing Options.",
    "en": "File > Options > Search > Indexing Options.",
    "plain": "إعدادات البحث بتوريك الفهرس بيعمل على إيه، ومنها تعرف لو البريد مش متضمن.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5",
    "path": "File > Options > Search"
   },
   {
    "ar": "في Indexing Options > Advanced، فيه Rebuild لإعادة بناء الفهرس، وبياخد وقت.",
    "en": "Rebuild restarts indexing and takes time.",
    "plain": "إعادة بناء الفهرس بتاخد وقت، بس بتحل مشاكل البحث الناقص.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان البحث يشمل محتوى المرفقات: في Indexing Options، تأكد إن Outlook ومكان البريد متحددين.",
    "en": "Include Outlook in the indexed locations.",
    "plain": "لو محتوى المرفقات مش داخل في البحث، تأكد إن Outlook ومكان البريد متحددين في الفهرس.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "لو رسالة جديدة مش بتظهر في البحث، استنى دقايق لحد ما الفهرس يتحدث.",
    "en": "New mail appears in search after indexing catches up.",
    "plain": "الرسالة الجديدة بتظهر في البحث بعد ما الفهرس يتحدث، فاستنى دقايق.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور على رسالة بعتها: افتح Sent Items أو استخدم sent: في البحث.",
    "en": "Search Sent Items with sent:.",
    "plain": "Sent Items أو sent: في البحث، وده أسرع من تنزل في المجلد.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تلاقي رسالة في المحذوفات: لازم تفتح مجلد Deleted Items وتبحث جوّاه.",
    "en": "Search inside Deleted Items explicitly.",
    "plain": "البحث بيدور في المجلد المفتوح، فالمحذوفات محتاجة تفتحها الأول.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تلاقي رسالة في الأرشيف: افتح مجلد Archive وابحث، أو استخدم All Outlook Items.",
    "en": "Search the Archive folder or All Outlook Items.",
    "plain": "الأرشيف مجلد زي أي مجلد، فابحث جوّاه أو وسّع النطاق لكل العناصر.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تلاقي رسايل بمرفق PDF: hasattachment:yes pdf.",
    "en": "hasattachment:yes pdf.",
    "plain": "hasattachment:yes مع pdf بيلاقي الرسايل اللي فيها PDF بس.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تلاقي رسايل أكبر من حجم معين: استخدم Advanced Find > Size > greater than.",
    "en": "Advanced Find filters by size.",
    "plain": "حجم الرسالة بيتحدد من البحث المتقدم، لأن البحث السريع مش بيفهم الحجم.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تلاقي كل رسايل موضوع معين، اكتب كلمة من الموضوع، وبعدها فعّل Show as Conversations.",
    "en": "Combine search with conversation view.",
    "plain": "لما تلاقي الموضوع، فعّل عرض المحادثات عشان تشوف الردود كلها مع بعض.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "لو البحث بيرجع نتايج كتير، ضيف شرط تاريخ أو مرسل بدل ما تدور بكلمة عامة.",
    "en": "Add a sender or date condition to narrow results.",
    "plain": "النتايج الكتير بتقل بشرط تاريخ أو مرسل، لأن الكلمة العامة بتجيب كل حاجة.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "لو البحث مش بيرجع حاجة خالص، جرّب كلمة واحدة بس، لأن الجملة الطويلة بتضيّق النتيجة.",
    "en": "Start with one word, then narrow.",
    "plain": "لو مفيش نتايج، جرب كلمة واحدة، لأن الشرط الطويل بيضيّق النتيجة على الفاضي.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "البحث مش حساس لحالة الحروف، فـ Ahmed وahmed زي بعض.",
    "en": "Search ignores case.",
    "plain": "البحث مش بيفرق بين الحروف الكبيرة والصغيرة، فمش محتاج تضبط الحالة.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور على رقم فاتورة: اكتب الرقم كامل بين علامتي تنصيص، لأن الأرقام ممكن تتقسم.",
    "en": "Quote an invoice number.",
    "plain": "رقم الفاتورة بين علامتي تنصيص بيتلاقي كوحدة واحدة، لأن الأرقام ممكن تتقسم.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "في التقويم، البحث بيشتغل على الموضوع والمكان والأشخاص.",
    "en": "Calendar search covers subject, location and people.",
    "plain": "في التقويم البحث بيدور في الموضوع والمكان والأشخاص، مش في الملاحظات بس.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تلاقي ميعاد فات: غيّر عرض التقويم لفترة أوسع قبل البحث، أو استخدم All Outlook Items.",
    "en": "Widen the calendar range before searching.",
    "plain": "لو الموعد قديم، وسّع فترة العرض أو ابحث في كل العناصر.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تنقل نتيجة بحث لمجلد: علم على النتايج > Ctrl+Shift+V، واختار المجلد.",
    "en": "Select results and move them.",
    "plain": "نقل نتايج البحث لمجلد بيتعمل بتحديد النتايج وCtrl+Shift+V.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "Search Folder أسرع من البحث المتكرر، لأنه بيفضل موجود في لوحة المجلدات.",
    "en": "A search folder saves repeated searching.",
    "plain": "مجلد البحث بيفضل موجود، فمش بتعيد البحث كل مرة تحتاج نفس الحاجة.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "خلي أسماء المرفقات واضحة من الأول (فاتورة_مايو.pdf)، عشان البحث بعدين يبقى سهل.",
    "en": "Clear attachment names make search easier later.",
    "plain": "أسماء المرفقات الواضحة بتخلي البحث بعدين سهل، والاسم الغامض بيضيّع الملف.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "لو بتدور على رسالة مهمة وضاعت، اسأل نفسك: مين المرسل؟ إمتى تقريباً؟ فيه مرفق؟ وابحث بالثلاثة.",
    "en": "Search by sender, rough date and attachment.",
    "plain": "لو الرسالة ضاعت، ابحث بالمرسل والتاريخ والمرفق مع بعض، لأن الشرط الواحد بيجيب كتير.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   }
  ],
  "settings": [
   {
    "ar": "كل الإعدادات في مكان واحد: File > Options، وكل قسم فيه تبويب.",
    "en": "File > Options holds every setting.",
    "plain": "كل الإعدادات في نافذة واحدة من File > Options، وكل قسم فيه تبويب.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options"
   },
   {
    "ar": "عشان تغيّر خط الرسايل الجديدة: File > Options > Mail > Stationery and Fonts.",
    "en": "File > Options > Mail > Stationery and Fonts.",
    "plain": "خط الرسايل الجديدة بيتظبط من Stationery and Fonts، وبيطبق على اللي تكتبه منك.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Mail"
   },
   {
    "ar": "عشان تمسح قائمة الاقتراحات اللي بتظهر وانت بتكتب إيميل: Options > Mail > Empty Auto-Complete List.",
    "en": "Empty Auto-Complete List clears the suggestions.",
    "plain": "قائمة الاقتراحات القديمة بتعمل أخطاء إرسال، ومسحها من خيارات البريد.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Mail"
   },
   {
    "ar": "لو بعتت لحد غلط بسبب اقتراح قديم، امسح الاقتراح من نفس القائمة.",
    "en": "An old suggestion is a common cause of wrong recipients.",
    "plain": "الاقتراح القديم هو اللي بيخليك تبعت لحد غلط، فامسحه من القائمة عشان ميتكررش.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "عشان تحدد إن الرسالة تتبعت فوراً لما تضغط Send: Options > Mail > Send messages immediately when connected.",
    "en": "Send immediately when connected.",
    "plain": "لو الخيار مفعّل، الرسالة بتتبعت أول ما تضغط Send من غير ما تفضل في Outbox.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Mail"
   },
   {
    "ar": "عشان تفرّغ المحذوفات عند الخروج: Options > Advanced > Empty Deleted Items folders when exiting Outlook.",
    "en": "Empty Deleted Items on exit.",
    "plain": "تفريغ المحذوفات عند الخروج بيمنع تراكمها، بس معناه إن الاسترجاع بيبقى أصعب.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Advanced"
   },
   {
    "ar": "عشان توقف تنبيهات سطح المكتب: Options > Mail > Message arrival، وشيل علامة Desktop Alert.",
    "en": "Turn desktop alerts off in Message arrival.",
    "plain": "تنبيهات سطح المكتب بتلفت النظر لكل رسالة، فقفلها لو بقت مزعجة.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Mail"
   },
   {
    "ar": "عشان الرسالة تتحول مقروءة بعد ثواني من العرض: Options > Mail > Reading Pane > Mark items as read.",
    "en": "Reading Pane marks items read after a delay.",
    "plain": "الرسالة بتتحول مقروءة بعد ثواني من عرضها، والوقت بيتحدد من الخيارات.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Mail"
   },
   {
    "ar": "لو مش عايز الرسالة تتحول مقروءة بمجرد ما تحددها، خلي الخيار على \"بعد العرض\" مش \"عند التحديد\".",
    "en": "Choose after display, not on selection.",
    "plain": "لو الخيار على عند التحديد، مجرد ما تحدد الرسالة بتتحول مقروءة وانت مش قريتها.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "عشان تختار إن الردود تفتح في نافذة منفصلة: Options > Mail > Replies and forwards > Open replies in a new window.",
    "en": "Open replies in a new window.",
    "plain": "الردود في نافذة منفصلة بتسهل الكتابة الطويلة، ومش بتقفل قائمة الرسايل.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Mail"
   },
   {
    "ar": "عشان تحفظ نسخة من كل رسالة في Sent Items: Options > Mail > Save messages > Save copies of messages in the Sent Items folder.",
    "en": "Save copies in Sent Items.",
    "plain": "حفظ نسخة في Sent Items بيحفظ سجل اللي بعتّه، ولو قفلته مش هتلاقي نسخة.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Mail"
   },
   {
    "ar": "عشان تحدد الأهمية الافتراضية: Normal أفضل من High دايماً، لأن High المتكرر بيفقد معناه.",
    "en": "Keep Normal as the default importance.",
    "plain": "الأهمية العالية المتكررة بتفقد معناها، فخليها للحاجات اللي فعلاً مستعجلة.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "عشان تطلب إشعار قراءة لكل الرسايل: Options > Mail > Tracking، بس الأفضل تطلبه لما تحتاجه بس.",
    "en": "Request read receipts only when needed.",
    "plain": "إشعار القراءة لكل الرسايل بيضايق الناس، فاطلبه لما تحتاجه بس.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Mail > Tracking"
   },
   {
    "ar": "عشان تختار إن أوتلوك يسألك تأكيد قبل الحذف النهائي: Options > Advanced > Confirm before deleting.",
    "en": "Confirm before deleting.",
    "plain": "تأكيد الحذف بيمنع المسح بالغلط، خصوصاً لو بتشتغل بسرعة.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Advanced"
   },
   {
    "ar": "عشان تغيّر ساعات العمل والتنبيهات: File > Options > Calendar.",
    "en": "File > Options > Calendar.",
    "plain": "ساعات العمل والتنبيهات بتتظبط من خيارات التقويم، وبتأثر على كل مواعيدك.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Calendar"
   },
   {
    "ar": "عشان تشوف أرقام الأسابيع: Options > Calendar > Show week numbers in the month view.",
    "en": "Show week numbers.",
    "plain": "أرقام الأسابيع مفيدة لو شغلك بيتحسب بالأسابيع، زي خطط التدريب.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Calendar"
   },
   {
    "ar": "عشان تغيّر لغة الواجهة للعربي: File > Options > Language > Office display language.",
    "en": "File > Options > Language sets the UI language.",
    "plain": "لغة الواجهة العربية بتغير القوايم بس، مش محتوى الرسايل.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Language"
   },
   {
    "ar": "عشان تضيف لغة تحرير عربية: نفس النافذة > Office authoring languages > Add a Language.",
    "en": "Add Arabic as an authoring language.",
    "plain": "لغة التحرير العربية ضرورية للتدقيق العربي، وإلا الأخطاء مش هتتلم.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "عشان تغيّر شكل أوفيس كله (فاتح أو غامق): File > Options > General > Office Theme.",
    "en": "Office Theme sets light or dark.",
    "plain": "شكل أوفيس الفاتح أو الغامق بيأثر على كل البرامج، ومريح للعين في الإضاءة المختلفة.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > General"
   },
   {
    "ar": "عشان تشوف مساحة الصندوق: File > Info، ولو قربت تمتلئ امسح المرفقات الكبيرة.",
    "en": "File > Info shows mailbox usage.",
    "plain": "مساحة الصندوق من File > Info، ولو قربت تمتلئ امسح المرفقات الكبيرة الأول.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Info"
   },
   {
    "ar": "عشان تشتغل على نسخة محلية أسرع: Account Settings > Change > Use Cached Exchange Mode.",
    "en": "Cached Exchange Mode keeps a local copy.",
    "plain": "الوضع المخزن بيخلي الشغل أسرع محلياً، بس التزامن ممكن يتأخر شوية.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Account Settings"
   },
   {
    "ar": "عشان توقف التحميل للعمل أوفلاين: Send/Receive > Work Offline، وترجع بنفس الزر.",
    "en": "Work Offline toggles offline mode.",
    "plain": "الشغل أوفلاين بيوقف التزامن، وترجع بنفس الزر لما النت يرجع.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "Send/Receive > Work Offline"
   },
   {
    "ar": "عشان تتحكم في الإضافات: File > Options > Add-ins، وشيل أي إضافة مش محتاجها لأنها بت slows أوتلوك.",
    "en": "File > Options > Add-ins manages add-ins.",
    "plain": "الإضافات بتقلل سرعة أوتلوك، فشيل اللي مش محتاجه منها.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Add-ins"
   },
   {
    "ar": "عشان تمنع الماكرو من ملفات خارجية: File > Options > Trust Center > Trust Center Settings.",
    "en": "Trust Center controls macros and links.",
    "plain": "مركز الثقة بيمنع الماكرو من ملفات خارجية، وده حماية من الملفات الخطرة.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Trust Center"
   },
   {
    "ar": "عشان تعمل بروفايل جديد لو الحساب باظ: Control Panel > Mail > Show Profiles.",
    "en": "Control Panel > Mail manages profiles.",
    "plain": "بروفايل جديد بيفيد لما الحساب باظ، لأنك بتبدأ بإعدادات نضيفة.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "قبل ما تغير إعدادات كتير، اعرف إن أوتلوك بيحفظها للحساب، فالتغيير بيأثر على كل الرسايل.",
    "en": "Settings apply to the whole account.",
    "plain": "إعدادات أوتلوك بتتحفظ للحساب، فالتغيير بيمشي على كل الرسايل والمواعيد.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "أدب البريد الأول: الرد في خلال 24 ساعة، ولو مش هتقدر، ابعت سطر واحد يقول إنك هترد.",
    "en": "Reply within a day, or acknowledge.",
    "plain": "الرد في 24 ساعة عادة مقبولة، وسطر واحد بيمنع الطرف التاني إنه يفتكرك مهمل.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "ماتكتبش بالحروف الكبيرة كلها، لأنها بتتقري كصراخ.",
    "en": "Avoid writing in all capitals.",
    "plain": "الحروف الكبيرة كلها بتتقري كصراخ، فاستخدمها للعناوين بس.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "الموضوع المحدد بيوفر وقت الطرف التاني: \"موعد تدريب الخميس 5/12\" أوضح من \"سؤال\".",
    "en": "A specific subject saves the reader time.",
    "plain": "الموضوع المحدد بيوفر وقت الطرف التاني، والموضوع العام بيخلي الرسالة تتوه.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "في المجموعات الكبيرة حط العناوين في Bcc، عشان ماتكشفش إيميلات الناس.",
    "en": "Use Bcc for large groups.",
    "plain": "Bcc في المجموعات الكبيرة بيحمي عناوين الناس، وده متعارف عليه.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "قبل Reply All، اسأل: كل الناس دي محتاجة الرد فعلاً؟",
    "en": "Ask whether everyone needs your reply.",
    "plain": "قبل الرد على الكل، اسأل لو كل الناس دي محتاجة الرد، لأن الزيادة بتزحم البريد.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "سمّي المرفق باسم واضح، واذكره في نص الرسالة، عشان المستلم يلاقيه بسرعة.",
    "en": "Name attachments clearly and mention them in the text.",
    "plain": "اسم المرفق الواضح وذكره في النص بيخلي المستلم يلاقيه بسرعة.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "الرسالة الرسمية: تحية، سبب، طلب، شكر، توقيع. وماتكتبش فقرة طويلة واحدة.",
    "en": "Greeting, reason, request, thanks, signature.",
    "plain": "الرسالة الرسمية خمسة أجزاء، والفقرة الطويلة بتخلي الطلب يضيع.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "في الشكوى، اكتب الحقائق والتواريخ، وسيب المشاعر بره الرسالة.",
    "en": "Complaints carry facts and dates, not feelings.",
    "plain": "في الشكوى، الحقائق والتواريخ أهم من المشاعر، وده بيوصل النتيجة أسرع.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "ماتفتحش مرفقات مش متوقعها من مرسل غريب، حتى لو الرسالة بتبان رسمية.",
    "en": "Do not open unexpected attachments from strangers.",
    "plain": "مرفقات من مرسل غريب خطر، حتى لو الرسالة بتبان رسمية.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "لو الرسالة بتطلب كلمة سر أو بيانات بنكية، ده غالباً تصيّد؛ تحقق بالتليفون مش بالرد.",
    "en": "Never send passwords or bank details by email.",
    "plain": "طلب كلمة سر أو بيانات بنكية في إيميل غالباً تصيّد، فتحقق بالتليفون.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "خلي التوقيع قصير: الاسم والوظيفة والتليفون، من غير صور كبيرة.",
    "en": "Keep signatures short.",
    "plain": "التوقيع القصير أوضح، والصور الكبيرة بتكبر الرسالة وبتلخبط العرض.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "لو الرسالة طويلة، ابدأ بملخص سطرين في الأول، وبعدها التفاصيل.",
    "en": "Put a two-line summary at the top of a long email.",
    "plain": "الملخص في الأول بيساعد القارئ يعرف الرسالة عن إيه من غير ما يقرا كل حاجة.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "قبل الإرسال، اقرا الرسالة مرة واحدة كأنك المستلم: هل الطلب واضح؟",
    "en": "Read it once as the recipient would.",
    "plain": "اقرا الرسالة كأنك المستلم، وهتلاقي الطلب مش واضح في معظم المرات.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   }
  ],
  "sharing": [
   {
    "ar": "مشاركة التقويم: Home > Share Calendar، وتختار الشخص وصلاحية العرض.",
    "en": "Home > Share Calendar.",
    "plain": "مشاركة التقويم بتتظبط من Home > Share Calendar، وبتحدد الشخص والصلاحية.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "Home > Share Calendar"
   },
   {
    "ar": "صلاحيات التقويم: Free/Busy للوقت بس، Reviewer للقراءة، Author للإضافة، Editor للتعديل الكامل.",
    "en": "Calendar permissions: Free/Busy, Reviewer, Author, Editor.",
    "plain": "الصلاحيات بتفرق: Free/Busy للوقت بس، وEditor بيعدل كل حاجة.",
    "kind": "def",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "عشان تغير صلاحية حد على تقويمك: كليك يمين على التقويم > Properties > Permissions.",
    "en": "Right-click the calendar > Properties > Permissions.",
    "plain": "الصلاحية بتتغير من خصائص التقويم، ولو مش موجودة يبقى انت مش المالك.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "Calendar > right-click > Properties"
   },
   {
    "ar": "عشان تفتح تقويم زميل: Open Calendar > From Address Book، وبتشوفه جنب تقويمك.",
    "en": "Open Calendar > From Address Book.",
    "plain": "تقويم الزميل بيتفتح جنب تقويمك، فتقارن الأوقات من غير ما تسأل.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "Open Calendar"
   },
   {
    "ar": "لو مش شايف تفاصيل المواعيد، ده لأن الصلاحية Free/Busy مش Reviewer.",
    "en": "Free/Busy hides the details.",
    "plain": "لو التفاصيل مش باينة، الصلاحية على Free/Busy، وبتتغير من عنده.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "عشان تشارك جهات اتصال: People > كليك يمين على المجلد > Share > Share Contacts.",
    "en": "Share a contacts folder from People.",
    "plain": "مشاركة جهات الاتصال بتخلي الفريق يشتغل من نفس القائمة.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "People > right-click > Share"
   },
   {
    "ar": "صندوق بريد مشترك: File > Add Account > اكتب إيميل الصندوق، وبيفتح في لوحة المجلدات.",
    "en": "File > Add Account with the shared mailbox address.",
    "plain": "الصندوق المشترك بيتضاف كحساب، وبيظهر في لوحة المجلدات زي أي صندوق.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "File > Add Account"
   },
   {
    "ar": "لو ماعندكش صلاحية على الصندوق المشترك، هيظهر خطأ؛ الصلاحية بتتحدد من مسؤول النظام.",
    "en": "A missing permission is set by the administrator.",
    "plain": "الصلاحية على الصندوق المشترك بتتحدد من مسؤول النظام، مش منك.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "عشان تبعت من الصندوق المشترك: في الرسالة الجديدة > From > Other E-mail Address > اسم الصندوق.",
    "en": "From > Other E-mail Address sends as the shared mailbox.",
    "plain": "الإرسال من الصندوق المشترك بيتظبط من خانة From، وإلا الرسالة تطلع منك انت.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "رسالة جديدة > From"
   },
   {
    "ar": "التفويض (Delegate Access): File > Account Settings > Delegate Access، وبتدي حد حق إدارة بريدك أو تقويمك.",
    "en": "File > Account Settings > Delegate Access.",
    "plain": "التفويض بيدي شخص تاني يشتغل على بريدك، وده مختلف عن المشاركة.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "File > Account Settings > Delegate Access"
   },
   {
    "ar": "الفرق: التفويض بيدي شخص تاني يشتغل على صندوقك، والمشاركة بتدي قراءة أو تعديل على مجلد معين.",
    "en": "Delegation works on your mailbox; sharing works on a folder.",
    "plain": "التفويض على الصندوق كله، والمشاركة على مجلد معين، فاختار حسب الحاجة.",
    "kind": "def",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "في التفويض، تقدر تحدد لكل مجلد صلاحية: None وReviewer وAuthor وEditor.",
    "en": "Each folder gets its own delegate permission.",
    "plain": "صلاحية كل مجلد بتتحدد لوحده، فممكن حد يقرا بس وميعدلش.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "Send on behalf معناها الرسالة بتتبعت باسمك وبتوضح إن حد بعتها بدلاً منك.",
    "en": "Send on behalf shows both names.",
    "plain": "Send on behalf بتبين إن الرسالة منك بالنيابة عن حد، والرد بيرجع للاتنين.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "Send as معناها الرسالة بتبان منك انت، ودي صلاحية أقوى بتتحدد من المسؤول.",
    "en": "Send as hides the sender's own name.",
    "plain": "Send as بتخلي الرسالة تبان من الشخص التاني، ودي صلاحية قوية.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "عشان تفتح مجلد حد تاني عندك: File > Open & Export > Other User's Folder.",
    "en": "File > Open & Export > Other User's Folder.",
    "plain": "فتح مجلد حد تاني بيشتغل لو عندك صلاحية، وإلا بيطلع خطأ.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "File > Open & Export > Other User's Folder"
   },
   {
    "ar": "لو محتاج تشتغل على بريد زميل في أجازة، التفويض أسهل من مشاركة كل مجلد لوحده.",
    "en": "Delegation suits holiday cover.",
    "plain": "التفويض في الأجازة أسهل من مشاركة كل مجلد، لأن بيغطي الصندوق والتقويم.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "قبل ما تفوّض حد، حدد بالظبط إيه اللي يقدر يعمله، وخصوصاً الحذف والإرسال.",
    "en": "Decide what a delegate may delete and send.",
    "plain": "قبل التفويض، حدد إيه اللي مسموح، وخصوصاً الحذف والإرسال.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "في الاجتماعات، Rooms بتخليك تحجز قاعة، وبتشوف متاحة إمتى.",
    "en": "Rooms books a meeting room.",
    "plain": "القاعات بتتحجز من Attendees، وبتشوف متاحة امتى من الجدول.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "Meeting > Rooms"
   },
   {
    "ar": "لو القاعة بترفض الحجز، ده معناه إنها محجوزة في نفس الوقت أو مش مسموح لك تحجزها.",
    "en": "A refused room is booked or restricted.",
    "plain": "رفض الحجز معناه إن القاعة محجوزة أو مش مسموح لك تحجزها.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "عشان تشوف كل اللي بيشتغل معاك في وقت واحد: Schedule View في التقويم.",
    "en": "Schedule View lines up the team.",
    "plain": "عرض الجدول بيحط تقاويم الفريق جنب بعض، فتلاقي وقت مشترك.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "View > Schedule View"
   },
   {
    "ar": "عشان تعمل مجموعة تقويمات للفريق: Calendar Groups > Create New Calendar Group.",
    "en": "Calendar Groups collect the team.",
    "plain": "مجموعة تقويمات للفريق بتخليك تفتحهم كلهم بضغطة.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "Calendar Groups"
   },
   {
    "ar": "في الصندوق المشترك، كل واحد بيرد من نفس العنوان، وده بيخلي المتابعة أسهل للعميل.",
    "en": "A shared mailbox keeps one address for replies.",
    "plain": "الرد من الصندوق المشترك بيمشي من نفس العنوان، فالمتابعة تبقى أوضح للعميل.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "لو الرسالة جاية لصندوق مشترك وانت مش متأكد مين المسؤول، حطها في مجلد Follow-up وسيب ملاحظة.",
    "en": "Flag it for the team instead of guessing.",
    "plain": "لو مش متأكد مين المسؤول عن رسالة، حطها في مجلد متابعة بدل ما تسيبها.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "عشان تعمل مجلد في الصندوق المشترك: كليك يمين على الصندوق > New Folder، وكل الفريق بيشوفه.",
    "en": "Folders inside a shared mailbox are shared.",
    "plain": "المجلد الجديد في الصندوق المشترك بيظهر لكل الفريق، فسمّيه باسم واضح.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "right-click > New Folder"
   },
   {
    "ar": "القواعد في الصندوق المشترك بتتظبط لكل مستخدم على حدة، مش لكل الفريق.",
    "en": "Rules in a shared mailbox are per user.",
    "plain": "القواعد بتتظبط لكل مستخدم لوحده، فقاعدة حد مش بتشتغل عند حد تاني.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "عشان تبعت دعوة تقويم لفريق كامل: اكتب اسم مجموعة جهات الاتصال في Attendees.",
    "en": "A contact group in Attendees invites the team.",
    "plain": "دعوة لفريق كامل بتتعمل بمجموعة جهات الاتصال في Attendees.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "قبل ما تشارك تقويمك مع حد بره الشركة، اتأكد من سياسة الشركة، لأن ده بيكشف مواعيدك.",
    "en": "Sharing outside the company exposes your schedule.",
    "plain": "مشاركة التقويم خارج الشركة بتكشف مواعيدك، فراجع السياسة الأول.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "عشان توقف مشاركة: Properties > Permissions > Remove، أو من نافذة Share Calendar.",
    "en": "Remove the permission to stop sharing.",
    "plain": "إيقاف المشاركة بيتعمل من الصلاحيات، والتقويم بيتشال من عند الطرف التاني.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "Calendar > Properties > Permissions"
   },
   {
    "ar": "لو شاركت تقويم وحد مش شايفه، اسأله يفتح Open Calendar > From Address Book.",
    "en": "They may need to open it manually.",
    "plain": "لو حد مش شايف التقويم، يفتحه من From Address Book، مش من الإكمال التلقائي.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "Open Calendar"
   },
   {
    "ar": "خلي رسايل الفريق في صندوق مشترك بدل إيميل شخصي، عشان الشغل مايضيعش لو حد ساب الشركة.",
    "en": "Team mail belongs in a shared mailbox, not a personal one.",
    "plain": "الصندوق المشترك بيحمي شغل الفريق، لأن الإيميل مش مربوط بشخص واحد.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "لو بتشتغل على نفس صندوق مشترك مع كذا شخص، اتفقوا على قاعدة: مين بيرد على إيه.",
    "en": "Agree who answers what in a shared mailbox.",
    "plain": "لو أكتر من واحد بيرد، اتفقوا مين مسؤول عن إيه، وإلا فيه ردود مكررة.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   }
  ],
  "shortcuts": [
   {
    "ar": "Ctrl+1 بيرجعك للبريد من أي وحدة.",
    "en": "Switch to Mail.",
    "plain": "Ctrl+1 بيرجعك للبريد من أي وحدة تانية بضغطة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Ctrl+1",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+2 بيفتح التقويم.",
    "en": "Switch to Calendar.",
    "plain": "Ctrl+2 بينقلك للتقويم على طول، وده أسرع من الماوس.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Ctrl+2",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+4 بيفتح الأشخاص (People).",
    "en": "Switch to People.",
    "plain": "Ctrl+4 بيفتح الأشخاص، ومنه تدور على جهة اتصال.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o7",
    "keys": "Ctrl+4",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+5 بيفتح To Do، وCtrl+8 بيفتح Tasks.",
    "en": "Ctrl+5 To Do, Ctrl+8 Tasks.",
    "plain": "Ctrl+5 وCtrl+8 بيفتحوا قائمة المهام، والفرق في الشكل بس.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o7",
    "keys": "Ctrl+5 · Ctrl+8",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+N بيعمل عنصر جديد من نوع الوحدة اللي انت فيها: رسالة في البريد، موعد في التقويم.",
    "en": "Ctrl+N creates an item of the current type.",
    "plain": "Ctrl+N بيعمل عنصر من نوع الوحدة اللي انت فيها، فخد بالك انت فين.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Ctrl+N",
    "where": "Outlook — Mail وCalendar"
   },
   {
    "ar": "Ctrl+Shift+M بيفتح رسالة جديدة من أي وحدة.",
    "en": "New message from anywhere.",
    "plain": "Ctrl+Shift+M بيفتح رسالة جديدة من أي وحدة، وده اللي بتستخدمه في التقويم.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Ctrl+Shift+M",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+Shift+A بيعمل موعد جديد.",
    "en": "New appointment.",
    "plain": "Ctrl+Shift+A بيعمل موعد على التاريخ اللي انت واقف عليه.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Ctrl+Shift+A",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+Shift+Q بيعمل اجتماع جديد بدعوات.",
    "en": "New meeting request.",
    "plain": "Ctrl+Shift+Q بيعمل اجتماع، وخانة Attendees هي اللي بتبعت الدعوات.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Ctrl+Shift+Q",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+Shift+C بيعمل جهة اتصال جديدة.",
    "en": "New contact.",
    "plain": "Ctrl+Shift+C بيعمل جهة اتصال جديدة، وبعدها تكتب الاسم والإيميل.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o7",
    "keys": "Ctrl+Shift+C",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+Shift+L بيعمل مجموعة جهات اتصال.",
    "en": "New contact group.",
    "plain": "Ctrl+Shift+L بيعمل مجموعة، وبعدها تضيف الأعضاء.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o7",
    "keys": "Ctrl+Shift+L",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+Shift+K بيعمل مهمة جديدة.",
    "en": "New task.",
    "plain": "Ctrl+Shift+K بيعمل مهمة، وبتحدد لها تاريخ استحقاق.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o7",
    "keys": "Ctrl+Shift+K",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+Shift+E بيعمل مجلد جديد.",
    "en": "New folder.",
    "plain": "Ctrl+Shift+E بيعمل مجلد جوه اللي انت فيه، فخد بالك من المكان.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "Ctrl+Shift+E",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+Shift+P بيعمل Search Folder من بحث محفوظ.",
    "en": "New search folder.",
    "plain": "Search Folder من بحث محفوظ بيفضل موجود في لوحة المجلدات.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o5",
    "keys": "Ctrl+Shift+P",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+R بيرد على الرسالة، وCtrl+Shift+R بيرد على الكل.",
    "en": "Reply and Reply All.",
    "plain": "Ctrl+R بيرد على المرسل، وCtrl+Shift+R بيرد على كل اللي في الرسالة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Ctrl+R · Ctrl+Shift+R",
    "where": "Outlook — رسالة مفتوحة أو محددة"
   },
   {
    "ar": "Ctrl+F بيحوّل الرسالة، وده الاختصار الصح مش Ctrl+Shift+F.",
    "en": "Forward a message.",
    "plain": "التحويل بـ Ctrl+F، والبحث المتقدم بـ Ctrl+Shift+F، فمتخلطهمش.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Ctrl+F",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+Alt+F بيحوّل الرسالة كمرفق بدل نص.",
    "en": "Forward as attachment.",
    "plain": "التحويل كمرفق بيبعت الرسالة الأصلية كاملة، وده أنفع للأرشفة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Ctrl+Alt+F",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+Alt+R بيرد على دعوة اجتماع بموعد جديد.",
    "en": "Reply with a meeting request.",
    "plain": "رد بدعوة بموعد جديد بيروح للمنظّم كاقتراح، مش بيغير الموعد لوحده.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Ctrl+Alt+R",
    "where": "Outlook — البريد والتقويم"
   },
   {
    "ar": "Alt+S بيبعت الرسالة، وCtrl+Enter بيبعت كمان لو الخيار مفعّل.",
    "en": "Send the message.",
    "plain": "Alt+S أو Ctrl+Enter بيبعتوا، ولو الخيار مش مفعّل Ctrl+Enter ممكن ميعملش حاجة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Alt+S · Ctrl+Enter",
    "where": "Outlook — نافذة رسالة"
   },
   {
    "ar": "Ctrl+K بيتحقق من الأسماء ويحوّل الاسم لعنوان بريد صحيح.",
    "en": "Check names.",
    "plain": "Ctrl+K بيتحقق من الاسم ويحوله لعنوان، وبيمنع الأخطاء في العناوين.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Ctrl+K",
    "where": "Outlook — نافذة رسالة"
   },
   {
    "ar": "Ctrl+Q بيعلّم الرسالة مقروءة، وCtrl+U غير مقروءة.",
    "en": "Mark read / unread.",
    "plain": "Ctrl+Q وCtrl+U بيغيروا حالة القراءة، وده بيفيد في المتابعة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "Ctrl+Q · Ctrl+U",
    "where": "Outlook — قائمة الرسايل"
   },
   {
    "ar": "Ctrl+Shift+G بيفتح Flag for Follow Up، وبتحدد التاريخ والتنبيه.",
    "en": "Open the flag dialog.",
    "plain": "علامة المتابعة بتخلي الرسالة في قائمة المهام، وبتفتكرها بعدين.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "Ctrl+Shift+G",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Insert بيحط علامة متابعة سريعة على رسالة مش مفتوحة.",
    "en": "Quick flag on a closed message.",
    "plain": "Insert بيحط علامة متابعة على رسالة من غير ما تفتحها، وده أسرع.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "Insert",
    "where": "Outlook — قائمة الرسايل"
   },
   {
    "ar": "Ctrl+Shift+V بينقل الرسالة لمجلد، وبتختار المجلد من قائمة.",
    "en": "Move to folder.",
    "plain": "Ctrl+Shift+V بينقل الرسالة، وبيفتح قايمة المجلدات للاختيار.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "Ctrl+Shift+V",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+Shift+I بيروح لـ Inbox، وCtrl+Shift+O لـ Outbox.",
    "en": "Jump to Inbox or Outbox.",
    "plain": "Ctrl+Shift+I بيروح للصندوق، وCtrl+Shift+O للصندوق الصادر.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Ctrl+Shift+I · Ctrl+Shift+O",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+Y بيفتح قائمة المجلدات عشان تنتقل لمجلد معين.",
    "en": "Go to folder.",
    "plain": "Ctrl+Y بيفتح قايمة المجلدات، ومنها تتنقل لأي مجلد.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "Ctrl+Y",
    "where": "Outlook — البريد"
   },
   {
    "ar": "F2 بيغيّر اسم المجلد المحدد في لوحة المجلدات.",
    "en": "Rename the selected folder.",
    "plain": "F2 بيغير اسم المجلد المحدد، والقواعد اللي بتشاور عليه بتتحدث.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "F2",
    "where": "Outlook — لوحة المجلدات"
   },
   {
    "ar": "Ctrl+M أو F9 بيبعت ويستقبل، وده أسرع من تدوير على Send/Receive.",
    "en": "Check for new messages.",
    "plain": "F9 بيبعت ويستقبل على طول، وده أسرع من تستنى الدورة الجاية.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Ctrl+M · F9",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+E أو F3 بيروح لخانة البحث.",
    "en": "Go to the search box.",
    "plain": "Ctrl+E أو F3 بينقلك لخانة البحث في الوحدة الحالية.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o5",
    "keys": "Ctrl+E · F3",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Esc بيمسح نتيجة البحث ويرجعك للقائمة العادية.",
    "en": "Clear the search.",
    "plain": "Esc بيلغي البحث ويرجعك للقائمة، ومش بيقفل الوحدة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o5",
    "keys": "Esc",
    "where": "Outlook — نتايج البحث"
   },
   {
    "ar": "Ctrl+Shift+F بيفتح Advanced Find، وده غير التحويل.",
    "en": "Advanced Find.",
    "plain": "Advanced Find غير التحويل، وده بيفتح نافذة شروط متقدمة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o5",
    "keys": "Ctrl+Shift+F",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+Alt+K بيوسّع البحث للمجلد الحالي، وCtrl+Alt+Z للمجلدات الفرعية.",
    "en": "Widen the search scope.",
    "plain": "الاختصارين بيوسّعوا البحث للمجلد الحالي أو للمجلدات الفرعية.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o5",
    "keys": "Ctrl+Alt+K · Ctrl+Alt+Z",
    "where": "Outlook — نتايج البحث"
   },
   {
    "ar": "F4 بيدور على نص جوّا رسالة مفتوحة، وShift+F4 بيدور على النتيجة اللي بعدها.",
    "en": "Find inside an open item.",
    "plain": "F4 بيدور جوه الرسالة المفتوحة، وShift+F4 بينقل للنتيجة اللي بعدها.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o5",
    "keys": "F4 · Shift+F4",
    "where": "Outlook — رسالة أو عنصر مفتوح"
   },
   {
    "ar": "Ctrl+P بيطبع، وF12 بيفتح Save As، وCtrl+S بيحفظ العنصر.",
    "en": "Print, Save As, Save.",
    "plain": "Ctrl+P للطباعة، وF12 لحفظ باسم، وCtrl+S بيحفظ العنصر في مكانه.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Ctrl+P · F12 · Ctrl+S",
    "where": "Outlook — أي عنصر"
   },
   {
    "ar": "Alt+Enter بيفتح خصائص العنصر المحدد، وفيها وقت الإرسال والاستلام.",
    "en": "Show item properties.",
    "plain": "خصائص العنصر بتوريك وقت الإرسال والاستلام بالظبط، وده بيفيد في التحقق.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Alt+Enter",
    "where": "Outlook — قائمة العناصر"
   },
   {
    "ar": "Ctrl+Shift+D بيمسح المحادثة ويتجاهلها، فكل ردودها الجديدة بتروح للمحذوفات.",
    "en": "Delete and ignore the conversation.",
    "plain": "تجاهل المحادثة بيبعت الردود الجديدة للمحذوفات، فخد بالك لو الموضوع مهم.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "Ctrl+Shift+D",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+Shift+B بيفتح دفتر العناوين.",
    "en": "Open the address book.",
    "plain": "دفتر العناوين بيشمل جهات الاتصال والجالوبال ليست، فمش محتاج تفتح People.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o7",
    "keys": "Ctrl+Shift+B",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Alt+السهم الشمال بيرجع للعرض السابق، واليمين للعرض التالي.",
    "en": "Back and forward between views.",
    "plain": "التنقل بين العروض بالأسهم بيرجعك للشاشة اللي كنت فيها، مش بيغير المجلد.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Alt+← · Alt+→",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+النقطة (.) بينقل للرسالة المفتوحة التالية، وCtrl+الفاصلة (,) للسابقة.",
    "en": "Next or previous open message.",
    "plain": "Ctrl مع النقطة بينقل للرسالة اللي بعدها وانت بتقرا، والفاصلة بيرجعك للي قبلها.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Ctrl+. · Ctrl+,",
    "where": "Outlook — رسايل مفتوحة"
   },
   {
    "ar": "Space أو Enter بينقلك من لوحة المجلدات لقائمة الرسايل.",
    "en": "Move from folders to the message list.",
    "plain": "Space من لوحة المجلدات بينقلك لقائمة الرسايل، فمش محتاج ماوس.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Space · Enter",
    "where": "Outlook — لوحة المجلدات"
   },
   {
    "ar": "Ctrl+Space بيعلّم على العنصر النشط أو يلغي التحديد.",
    "en": "Select or cancel the active item.",
    "plain": "Ctrl+Space بيعلم العنصر النشط، ولو متعلم بيرجع يلغي التحديد.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Ctrl+Space",
    "where": "Outlook — قوائم العناصر"
   },
   {
    "ar": "Shift+السهم بيوسّع التحديد لعنصر واحد، وCtrl+Shift+السهم بيمد التحديد من غير ما تلغي اللي قبله.",
    "en": "Extend the selection.",
    "plain": "Shift مع السهم بيوسع التحديد، وCtrl+Shift بيمد التحديد من غير ما يلغي اللي قبله.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Shift+↑/↓",
    "where": "Outlook — قائمة الرسايل"
   },
   {
    "ar": "F6 بينقل التركيز بين لوحة المجلدات والقائمة والمعاينة.",
    "en": "Move focus between panes.",
    "plain": "F6 بينقل التركيز بين الأجزاء، فتقدر تتنقل بالكيبورد في النافذة كلها.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "F6",
    "where": "Outlook — البريد والتقويم"
   },
   {
    "ar": "Alt بيظهر مفاتيح التبويبات (KeyTips) على الشريط.",
    "en": "Show ribbon KeyTips.",
    "plain": "Alt بيوري مفاتيح التبويبات، وبعدها تضغط الحرف اللي تحت الأمر.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Alt",
    "where": "Outlook — الشريط العلوي"
   },
   {
    "ar": "Alt+H للتبويب Home، وAlt+F للقائمة File، وAlt+V للـ View.",
    "en": "Go to the Home, File or View tab.",
    "plain": "الاختصارات دي بتفتح التبويبات الرئيسية من غير ما تلمس الشريط.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Alt+H · Alt+F · Alt+V",
    "where": "Outlook — الشريط العلوي"
   },
   {
    "ar": "Alt+Q بيفتح Tell me للبحث عن أمر بالاسم.",
    "en": "Open Tell me.",
    "plain": "Alt+Q بيفتح Tell me، وبتكتب اسم الأمر وتوصله من غير ما تدور.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Alt+Q",
    "where": "Outlook — الشريط العلوي"
   },
   {
    "ar": "Alt+1 لـ Alt+0 بيعرضوا من يوم لعشرة أيام في التقويم.",
    "en": "Show one to ten days.",
    "plain": "Alt مع رقم من 1 لـ 0 بيعرض التقويم بعدد أيام، فتشوف أكتر أو أقل.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Alt+1 … Alt+0",
    "where": "Outlook — التقويم"
   },
   {
    "ar": "Ctrl+Alt+1 لعرض اليوم، وCtrl+Alt+2 لأسبوع العمل، وCtrl+Alt+3 للأسبوع الكامل، وCtrl+Alt+4 للشهر.",
    "en": "Day, Work Week, Full Week, Month views.",
    "plain": "الاختصارات دي بتغير عرض التقويم بين اليوم والأسبوع والشهر.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Ctrl+Alt+1 · 2 · 3 · 4",
    "where": "Outlook — التقويم"
   },
   {
    "ar": "Ctrl+G في التقويم بيروح لتاريخ معين، وفي موعد مفتوح بيفتح التكرار.",
    "en": "Go to a date, or set recurrence on an open appointment.",
    "plain": "Ctrl+G في التقويم بيروح لتاريخ تكتبه، وفي موعد بيفتح التكرار.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Ctrl+G",
    "where": "Outlook — التقويم"
   },
   {
    "ar": "Alt+Home بيروح لأول الأسبوع، وAlt+End لآخر الأسبوع.",
    "en": "Start or end of the week.",
    "plain": "Alt+Home وAlt+End بينقلوك لأول الأسبوع وآخره بسرعة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Alt+Home · Alt+End",
    "where": "Outlook — التقويم"
   },
   {
    "ar": "Alt+Down للأسبوع اللي بعده، وAlt+Up للأسبوع اللي قبله.",
    "en": "Next or previous week.",
    "plain": "Alt مع السهم لفوق وتحت بيتنقلوا أسبوع ورا أسبوع.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Alt+↓ · Alt+↑",
    "where": "Outlook — التقويم"
   },
   {
    "ar": "Alt+Page Down للشهر اللي بعده، وAlt+Page Up للشهر اللي قبله.",
    "en": "Next or previous month.",
    "plain": "Alt+Page Down وPage Up بيتنقلوا شهر ورا شهر في عرض الشهر.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Alt+Page Down · Alt+Page Up",
    "where": "Outlook — التقويم"
   },
   {
    "ar": "Ctrl+السهم اليمين لليوم اللي بعده، والشمال لليوم اللي قبله.",
    "en": "Next or previous day.",
    "plain": "Ctrl مع السهم بيتنقل يوم ورا يوم وانت في التقويم.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Ctrl+→ · Ctrl+←",
    "where": "Outlook — التقويم"
   },
   {
    "ar": "Ctrl+Period وCtrl+Comma بيتنقلوا بين المواعيد جوه التقويم.",
    "en": "Next or previous appointment.",
    "plain": "Ctrl مع النقطة والفاصلة بيتنقلوا بين المواعيد في نفس اليوم.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Ctrl+. · Ctrl+,",
    "where": "Outlook — التقويم"
   },
   {
    "ar": "Alt+S بيسنوز التنبيه، وAlt+D بيقفله، وAlt+O بيفتح الموعد من التنبيه.",
    "en": "Snooze, dismiss or open from a reminder.",
    "plain": "من التنبيه، Alt+S بينيم التنبيه، وAlt+D بيقفله، وAlt+O بيفتح الموعد.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Alt+S · Alt+D · Alt+O",
    "where": "Outlook — نافذة التذكير"
   },
   {
    "ar": "Alt+H, E بيبعت التقويم في إيميل، وAlt+H, S, C بيشارك التقويم.",
    "en": "Email or share the calendar.",
    "plain": "الاختصارات دي بتبعت التقويم في إيميل أو بتشاركه، من غير ما تدور في القوايم.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Alt+H, E · Alt+H, S, C",
    "where": "Outlook — التقويم"
   },
   {
    "ar": "Ctrl+Shift+Alt+U بيعمل طلب مهمة تبعتها لزميل.",
    "en": "Create a task request.",
    "plain": "طلب مهمة لزميل بيتعمل بالاختصار ده، وبيتبعتله في بريده.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o7",
    "keys": "Ctrl+Shift+Alt+U",
    "where": "Outlook — Tasks"
   },
   {
    "ar": "Insert في قائمة المهام بيعلّم المهمة كاملة أو بيحط علامة متابعة.",
    "en": "Mark a task complete.",
    "plain": "Insert في قائمة المهام بيعلّم المهمة كاملة، ولو رسالة بيحط عليها علامة.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o7",
    "keys": "Insert",
    "where": "Outlook — قائمة المهام"
   },
   {
    "ar": "Ctrl+D في Tasks بيمسح العنصر، وفي طلب مهمة بيرفض الطلب.",
    "en": "Delete an item, or decline a task request.",
    "plain": "Ctrl+D في المهام بيمسح، وفي طلب مهمة بيرفض الطلب وبيبلّغ المرسل.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o7",
    "keys": "Ctrl+D",
    "where": "Outlook — Tasks"
   },
   {
    "ar": "Alt+H, X بيتجاهل المحادثة من غير ما يمسحها.",
    "en": "Ignore a conversation.",
    "plain": "Alt+H ثم X بيتجاهل المحادثة، وكل ردودها الجديدة بتروح للمحذوفات.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "Alt+H, X",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+Alt+J بيعلّم الرسالة إنها مش سبام وينقلها للصندوق.",
    "en": "Mark as not junk.",
    "plain": "Ctrl+Alt+J بيعلم الرسالة إنها مش سبام ويرجعها للصندوق، وده أسرع من تنقلها.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "Ctrl+Alt+J",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+Shift+I في رسالة مفتوحة بيسمح بعرض الصور والمحتوى الخارجي المحجوب.",
    "en": "Show blocked external content.",
    "plain": "Ctrl+Shift+I في رسالة مفتوحة بيسمح بتحميل الصور المحجوبة، فخد بالك من المرسل.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Ctrl+Shift+I",
    "where": "Outlook — رسالة مفتوحة"
   },
   {
    "ar": "Ctrl+Alt+P بيفتح MailTip في الرسالة اللي بتكتبها، وبيقولك لو فيه مشكلة في المستلمين.",
    "en": "Open the MailTip.",
    "plain": "MailTip بيحذرك لو المستلم خارج الشركة أو الصندوق ممتلئ، قبل ما تبعت.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Ctrl+Alt+P",
    "where": "Outlook — نافذة رسالة"
   },
   {
    "ar": "Ctrl+Tab بيتنقل بين أجزاء رأس الرسالة أو بين الأجزاء في النافذة.",
    "en": "Move around message headers.",
    "plain": "Ctrl+Tab بينقل بين أجزاء النافذة، زي خانة الموضوع والجسم.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Ctrl+Tab",
    "where": "Outlook — رسالة مفتوحة"
   },
   {
    "ar": "Space في معاينة القراءة بينزل صفحة، وShift+Space بيطلع صفحة.",
    "en": "Page through the reading pane.",
    "plain": "Space في المعاينة بينزل صفحة، وShift+Space بيطلع صفحة، وده أسرع من السكرول.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Space · Shift+Space",
    "where": "Outlook — معاينة القراءة"
   },
   {
    "ar": "أهم تلات اختصارات في البريد: Ctrl+R للرد، Ctrl+F للتحويل، Ctrl+Shift+V للنقل لمجلد.",
    "en": "Reply, forward, move: the three you use every hour.",
    "plain": "التلاتة دول أهم اختصارات البريد، وبيغطوا أغلب اللي بتعمله كل يوم.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2"
   },
   {
    "ar": "لو نسيت اختصار، اضغط Alt واقرا التبويبات، وبعدها امشي بالحروف لحد الأمر.",
    "en": "Press Alt and follow the KeyTips.",
    "plain": "لو نسيت اختصار، اضغط Alt وامشي بالحروف لحد الأمر اللي عايزه.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3"
   }
  ],
  "workflow": [
   {
    "ar": "ابدأ يومك بعشر دقايق على البريد: امسح السبام، رد على السريع، وحوّل الباقي لمهام.",
    "en": "Ten minutes triage: delete junk, answer quick ones, turn the rest into tasks.",
    "plain": "عشر دقايق تنضيف في أول اليوم بيمنع الصندوق من إنه يتحول لمهمة كبيرة.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o1"
   },
   {
    "ar": "اقفل البريد وانت بتشتغل على مهمة محتاجة تركيز، وارجعله في وقت محدد.",
    "en": "Close mail while doing focused work.",
    "plain": "اقفل البريد وانت بتشتغل على حاجة محتاجة تركيز، وارجعله في وقت محدد.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o1"
   },
   {
    "ar": "الرد السريع بثلاث جمل: شكر، جواب السؤال، الخطوة الجاية.",
    "en": "Three-line reply: thanks, answer, next step.",
    "plain": "الرد بثلاث جمل: شكر، جواب، خطوة جاية، وده بيوصل الطلب من غير لف.",
    "kind": "step",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o2"
   },
   {
    "ar": "لو الطلب كبير ومش هتقدر ترد دلوقتي، ابعت سطر: استلمت، وهرد بالتفاصيل بكرة.",
    "en": "Acknowledge large requests instead of going silent.",
    "plain": "لو الطلب كبير، ابعت سطر استلام وحدد امتى هترد، فمحدش يستنى على الفاضي.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o2"
   },
   {
    "ar": "ماتستخدمش البريد كتخزين: نزّل الملفات المهمة في مكانها، وسيب الرسالة كمرجع بس.",
    "en": "Email is not storage; move files to their home.",
    "plain": "البريد مش مخزن ملفات، فنزّل المهم في مكانه وسيب الرسالة مرجع بس.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o3"
   },
   {
    "ar": "أرشفة شهرية: انقل رسايل الشهر اللي فات لمجلد باسم الشهر، وخلي Inbox للشغل الحالي.",
    "en": "Monthly archive keeps the Inbox current.",
    "plain": "أرشفة شهرية بتنقل القديم لمجلد باسم الشهر، فالصندوق يفضل للشغل الحالي.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o3"
   },
   {
    "ar": "قبل الاجتماع، ابعت جدول الأعمال، وبعد الاجتماع ابعت ملخص بثلاث نقط والقرارات.",
    "en": "Agenda before, three-point summary after.",
    "plain": "قبل الاجتماع ابعت الأجندة، وبعده ابعت ملخص بثلاث نقط والقرارات.",
    "kind": "step",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o6"
   },
   {
    "ar": "لو الاجتماع ينفع يبقى رسالة، ابعته رسالة، ووفر وقت الناس.",
    "en": "If a message can replace a meeting, send the message.",
    "plain": "لو الاجتماع مش ضروري، رسالة بتوفر وقت كل اللي كانوا هيحضروا.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o6"
   },
   {
    "ar": "كل مهمة ليها تاريخ استحقاق، ولو مالهاش، متبقاش مهمة، تبقى فكرة.",
    "en": "A task without a due date is a wish.",
    "plain": "المهمة من غير تاريخ استحقاق بتبقى فكرة، ومش هتتعمل في الغالب.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o7"
   },
   {
    "ar": "قبل ما تسأل حد عن رسالة، ابحث عنها؛ أغلب الإجابات موجودة في بريدك.",
    "en": "Search before asking.",
    "plain": "قبل ما تسأل حد عن رسالة، دوّر عليها، لأن الإجابة غالباً في بريدك.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o5"
   },
   {
    "ar": "متوسط الرد في الشغل يوم عمل واحد، وأي حاجة أطول من كده تحتاج رسالة توضيح.",
    "en": "One working day is a fair reply time.",
    "plain": "يوم عمل واحد رد مقبول، وأي حاجة أطول محتاجة رسالة تقول إنك شفتها.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o8"
   },
   {
    "ar": "لو الرسالة وصلت بعد ساعات العمل، مفيش التزام بالرد قبل الصبح.",
    "en": "Mail outside work hours can wait for the morning.",
    "plain": "لو الرسالة جات بعد ساعات العمل، الرد بيبقى في الصبح، وده متعارف عليه.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o8"
   },
   {
    "ar": "لما تبعت ملف مهم، سمّيه بتاريخ واسم واضح: تقرير_حضور_2026-05.pdf.",
    "en": "Name files with date and content.",
    "plain": "اسم الملف بتاريخ وموضوع واضح بيخلي الملف يتلاقى بعد شهور.",
    "kind": "step",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o2"
   },
   {
    "ar": "خلي مجلد Waiting للرسايل اللي مستني رد، وراجعه كل يومين.",
    "en": "A Waiting folder tracks replies you expect.",
    "plain": "مجلد Waiting للمستني رد، وراجعه كل يومين عشان متسيبش حد معلق.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o3"
   },
   {
    "ar": "في آخر اليوم، راجع المهام المتأخرة، وحدد أول تلاتة لبكرة.",
    "en": "End the day with tomorrow's first three tasks.",
    "plain": "آخر اليوم راجع المتأخرات وحدد أول تلاتة لبكرة، فتبدأ يومك واضح.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o7"
   },
   {
    "ar": "لو Inbox فيه أكتر من 50 رسالة، ابدأ بمجلد أرشيف جديد وابعتله القديم كله، وابدأ نضيف.",
    "en": "When the Inbox passes fifty, archive the old and start clean.",
    "plain": "لو الصندوق مليان، ابدأ بأرشفة القديم، لأن تنضيف رسالة رسالة بياخد أيام.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o1"
   },
   {
    "ar": "قبل ما تبعت مرفق كبير، اسأل: فيه طريقة أسهل؟ رابط سحابي أو ضغط الملف.",
    "en": "Ask whether a link or a zip is better than a big attachment.",
    "plain": "قبل مرفق كبير، فكر في رابط سحابي أو ضغط، لأن الحد الأقصى من السيرفر.",
    "kind": "step",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o4"
   },
   {
    "ar": "لو المرفق مهم، اكتب اسمه في نص الرسالة، عشان المستلم مايدورش عليه.",
    "en": "Mention the attachment by name in the text.",
    "plain": "اسم المرفق في النص بيخلي المستلم يلاقيه، خصوصاً لو الرسالة فيها كذا ملف.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o4"
   },
   {
    "ar": "في الشغل الجماعي، اتفقوا مين بيرد على العميل، عشان مايبقاش فيه ردين مختلفين.",
    "en": "One owner answers the client.",
    "plain": "لو أكتر من واحد بيرد على العميل، اتفقوا مين المسؤول، وإلا العميل يتلخبط.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o9"
   },
   {
    "ar": "لو حد في إجازة، فعّل الرد التلقائي وحوّل الرسايل المهمة لزميل قبل ما تسافر.",
    "en": "Before leave: automatic reply and hand over.",
    "plain": "قبل الأجازة فعّل الرد التلقائي وحوّل المهم لزميل، وإلا الرسايل تتكدس.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o9"
   },
   {
    "ar": "في آخر الأسبوع، راجع القواعد: قاعدة قديمة بتحوّل رسايل مهمة لمجلد مش بتفتحه؟ شيلها.",
    "en": "Review rules weekly; old ones hide important mail.",
    "plain": "راجع القواعد كل فترة، لأن قاعدة قديمة بتخفي رسايل مهمة في مجلد مش بتفتحه.",
    "kind": "step",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o3"
   },
   {
    "ar": "لو الرسالة هتزعل حد، اكتبها، سيبها عشر دقايق، واقراها تاني قبل الإرسال.",
    "en": "Write it, wait ten minutes, reread it.",
    "plain": "لو الرسالة هتزعل حد، سيبها عشر دقايق واقراها تاني، ونبرتك بتتعدل.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o8"
   },
   {
    "ar": "في الشغل الرسمي، الإيميل سجل مكتوب، فاكتب كأنه هيتقرا بعد سنة.",
    "en": "Work email is a record; write for a future reader.",
    "plain": "الإيميل سجل مكتوب، فاكتبه كأنه هيتقرا بعد سنة، وده بيحميك.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o8"
   },
   {
    "ar": "خلي يوم في الأسبوع من غير اجتماعات، وحطه في التقويم كوقت شغل.",
    "en": "Keep one meeting-free day for real work.",
    "plain": "يوم من غير اجتماعات في الأسبوع بيخلي الشغل اللي محتاج تركيز يتعمل.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o6"
   },
   {
    "ar": "في أول يوم شغل جديد، ظبط التوقيع والصورة وساعات العمل والتنبيهات قبل ما تبعت أول رسالة.",
    "en": "Set signature, hours and reminders on day one.",
    "plain": "في أول يوم شغل، ظبط التوقيع والصورة وساعات العمل والتنبيهات، فكل حاجة بعدها بتبقى جاهزة.",
    "kind": "step",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o1"
   }
  ]
 }
};
