/* THE REFERENCE ITEMS: at least 500 per subject, each one a thing a student can learn or use.
 *
 * The owner's floor, 24 December 2026: «وضيف كل مادة لا تقل عن 500 معلومة». This file is where those items live,
 * beside content.js rather than inside it: content.js is his own lesson text and is not edited by us, and two
 * sources for the same lesson is how a phone and a page start teaching different things. The build merges this
 * into the app's content, and tools/alhayat-room/check-content-floor.mjs counts it and fails the build when a
 * subject is under the floor.
 *
 * Shape: window.CONTENT_ITEMS = { subject: { topic: [ { ar, en } ] } }
 *   - `ar` is the item in clear Arabic a student can follow; `en` is the same item in English.
 *   - One item is one thing: a shortcut, a rule, a definition, a worked example, or a common mistake and its fix.
 *   - Every shortcut is the real one for that program. A shortcut that does not work gets a student stuck and
 *     gets the app blamed, which is worse than a missing item.
 */
window.CONTENT_ITEMS = {
  word: {
    shortcuts: [
      { ar: "Ctrl+N يفتح مستند جديد فارغ.", en: "Ctrl+N opens a new blank document." },
      { ar: "Ctrl+O يفتح الملفات الموجودة على الجهاز أو على OneDrive.", en: "Ctrl+O opens the files on the device or on OneDrive." },
      { ar: "Ctrl+S يحفظ، ولو الملف جديد يفتح شاشة الحفظ.", en: "Ctrl+S saves; on a new file it opens the save screen." },
      { ar: "F12 يفتح (حفظ باسم) حتى لو الملف محفوظ قبل كده.", en: "F12 opens Save As even when the file has been saved before." },
      { ar: "Ctrl+P يفتح المعاينة قبل الطباعة.", en: "Ctrl+P opens print preview." },
      { ar: "Ctrl+Z يرجّع آخر خطوة، وCtrl+Y يرجّعها تاني.", en: "Ctrl+Z undoes the last step, and Ctrl+Y redoes it." },
      { ar: "Ctrl+C وCtrl+V ينسخوا ويلزقوا، وCtrl+X يقص.", en: "Ctrl+C and Ctrl+V copy and paste, and Ctrl+X cuts." },
      { ar: "Ctrl+Shift+C ينسخ تنسيق النص المحدد من غير النص نفسه.", en: "Ctrl+Shift+C copies the formatting of the selection without the text." },
      { ar: "Ctrl+Shift+V يلزق النص من غير تنسيقه.", en: "Ctrl+Shift+V pastes text without its formatting." },
      { ar: "Ctrl+B يخلي النص عريض، وCtrl+I مائل، وCtrl+U تحته خط.", en: "Ctrl+B makes text bold, Ctrl+I italic, and Ctrl+U underlined." },
      { ar: "Ctrl+E يوسّط الفقرة، وCtrl+R يخليها لليمين، وCtrl+L للشمال.", en: "Ctrl+E centres the paragraph, Ctrl+R aligns it right, and Ctrl+L aligns it left." },
      { ar: "Ctrl+J يضبط الفقرة من الناحيتين.", en: "Ctrl+J justifies the paragraph on both sides." },
      { ar: "Ctrl+F يفتح البحث، وCtrl+H يفتح الاستبدال.", en: "Ctrl+F opens Find, and Ctrl+H opens Replace." },
      { ar: "Ctrl+A يحدد كل المستند.", en: "Ctrl+A selects the whole document." },
      { ar: "Ctrl+Enter يحط فاصل صفحة في مكان المؤشر.", en: "Ctrl+Enter inserts a page break at the cursor." },
      { ar: "Shift+Enter ينزل سطر جديد من غير ما يبدأ فقرة جديدة.", en: "Shift+Enter starts a new line without starting a new paragraph." },
      { ar: "Ctrl+Home يروح لأول المستند، وCtrl+End لآخره.", en: "Ctrl+Home goes to the start of the document and Ctrl+End to the end." },
      { ar: "Ctrl+السهم يمين أو شمال بينقل المؤشر كلمة كلمة.", en: "Ctrl+Right or Ctrl+Left moves the cursor one word at a time." },
      { ar: "Shift مع أي سهم بيحدد نص.", en: "Shift with any arrow key selects text." },
      { ar: "Ctrl+Shift+السهم بيحدد كلمة كلمة.", en: "Ctrl+Shift+Arrow selects a word at a time." },
      { ar: "F7 يشغّل التدقيق الإملائي والنحوي.", en: "F7 runs the spelling and grammar check." },
      { ar: "Shift+F7 يفتح المترادفات للكلمة المحددة.", en: "Shift+F7 opens the thesaurus for the selected word." },
      { ar: "Ctrl+Shift+8 يظهر علامات التنسيق زي المسافات وعلامات الفقرة.", en: "Ctrl+Shift+8 shows formatting marks such as spaces and paragraph marks." },
      { ar: "Ctrl+K يحوّل النص المحدد إلى رابط.", en: "Ctrl+K turns the selected text into a link." },
      { ar: "Ctrl+Alt+M يحط تعليق في الهامش.", en: "Ctrl+Alt+M inserts a comment in the margin." },
      { ar: "Alt+Ctrl+S يقسّم الشاشة لنافذتين على نفس المستند.", en: "Alt+Ctrl+S splits the window into two panes on the same document." },
      { ar: "Ctrl+D يفتح شاشة الخط لتغيير نوعه وحجمه.", en: "Ctrl+D opens the Font dialog to change typeface and size." },
      { ar: "Ctrl+Shift+F يفتح شاشة الخط، وCtrl+Shift+P شاشة حجم الخط.", en: "Ctrl+Shift+F opens the Font dialog and Ctrl+Shift+P the font size." },
      { ar: "Ctrl+M بينزل الفقرة مسافة من الشمال.", en: "Ctrl+M indents the paragraph from the left." },
      { ar: "Ctrl+Shift+M بيرجّع المسافة.", en: "Ctrl+Shift+M removes that indent." },
      { ar: "Ctrl+1 بيخلي المسافة بين السطور واحدة، وCtrl+2 الاتنين، وCtrl+5 الواحد ونص.", en: "Ctrl+1 sets single line spacing, Ctrl+2 double, and Ctrl+5 one and a half." },
      { ar: "Ctrl+Shift+N بيرجّع الفقرة لتنسيق Normal.", en: "Ctrl+Shift+N returns the paragraph to the Normal style." },
      { ar: "Alt+Shift+السهم لفوق أو لتحت بينقل الفقرة كاملة.", en: "Alt+Shift+Up or Down moves the whole paragraph." },
      { ar: "Ctrl+Alt+1 أو 2 أو 3 يخلي الفقرة عنوان بمستوى 1 أو 2 أو 3.", en: "Ctrl+Alt+1, 2 or 3 makes the paragraph a Heading 1, 2 or 3." },
      { ar: "F5 يفتح (الانتقال إلى) للتنقل لصفحة معينة.", en: "F5 opens Go To so you can jump to a page." },
      { ar: "Ctrl+G نفس (الانتقال إلى).", en: "Ctrl+G does the same as Go To." },
      { ar: "Alt+Ctrl+P رقم صفحة، وAlt+Ctrl+D التاريخ الحالي.", en: "Alt+Ctrl+P inserts a page number, and Alt+Ctrl+D the current date." },
      { ar: "Ctrl+W يقفل المستند من غير ما يقفل البرنامج.", en: "Ctrl+W closes the document without closing the program." },
      { ar: "F1 يفتح المساعدة.", en: "F1 opens Help." },
      { ar: "Esc بيقفل أي شاشة مفتوحة زي البحث أو الخط.", en: "Esc closes any open dialog such as Find or Font." },
      { ar: "Ctrl+Alt+V يفتح (لصق خاص) عشان تلزق كنص غير منسق أو كصورة.", en: "Ctrl+Alt+V opens Paste Special to paste as plain text or as a picture." },
      { ar: "Ctrl+Shift+E يفعّل تتبع التغييرات.", en: "Ctrl+Shift+E turns Track Changes on." },
      { ar: "Ctrl+Shift+G يفتح عدد الكلمات.", en: "Ctrl+Shift+G opens the word count." },
      { ar: "Ctrl+F1 يخفي أو يظهر الشريط العلوي.", en: "Ctrl+F1 hides or shows the ribbon." },
      { ar: "Ctrl+Alt+F يضيف حاشية سفلية.", en: "Ctrl+Alt+F inserts a footnote." },
      { ar: "Ctrl+Alt+H يفتح الحاشية الجانبية للشرح.", en: "Ctrl+Alt+H inserts a side comment for explanation." },
      { ar: "Tab في بداية السطر بينزل مسافة، وShift+Tab بيرجّعها.", en: "Tab at the start of a line indents it, and Shift+Tab removes the indent." },
      { ar: "Alt+Shift+D يحط التاريخ، وAlt+Shift+T يحط الوقت.", en: "Alt+Shift+D inserts the date, and Alt+Shift+T the time." },
      { ar: "Ctrl+Shift+> بيكبّر الخط، وCtrl+Shift+< بيصغّره.", en: "Ctrl+Shift+> grows the font, and Ctrl+Shift+< shrinks it." },
    ],
    typing: [
      { ar: "علامة الفقرة ¶ مخفية افتراضياً، وبتظهر من Ctrl+Shift+8 عشان تشوف نهاية كل فقرة.", en: "The paragraph mark is hidden by default; Ctrl+Shift+8 shows it so you can see where each paragraph ends." },
      { ar: "المسافة بعد الفقرة بتتظبط من تنسيق الفقرة، مش بضغط Enter مرتين.", en: "Space after a paragraph is set in paragraph formatting, not by pressing Enter twice." },
      { ar: "لو الكلمة اتقسمت نصين في آخر السطر، Ctrl+Shift+Space بيمنع القسمة.", en: "If a word splits across a line, Ctrl+Shift+Space keeps it together." },
      { ar: "الشرطة الطويلة — بتتكتب من Alt+Ctrl+شرطة ناقص على لوحة الأرقام.", en: "The em dash — is typed with Alt+Ctrl+minus on the number pad." },
    ],
    more: [
          {
                "ar": "Ctrl+Shift+K بيحوّل الحروف لصغيرة (small caps) من شاشة الخط.",
                "en": "Ctrl+Shift+K switches to small caps from the Font dialog."
          },
          {
                "ar": "Ctrl+= بيعمل خط سفلي (subscript)، وCtrl+Shift+= خط علوي (superscript).",
                "en": "Ctrl+= makes subscript, and Ctrl+Shift+= superscript."
          },
          {
                "ar": "Ctrl+Shift+W بيحوّل النص المحدد لخط تحتيه خط من غير ما يشيل النص.",
                "en": "Ctrl+Shift+W underlines words only, not the spaces between them."
          },
          {
                "ar": "Ctrl+Shift+D بيعمل خط مزدوج تحت النص.",
                "en": "Ctrl+Shift+D applies double underline."
          },
          {
                "ar": "Ctrl+Shift+A بيحوّل النص لحروف كابيتال من غير ما تغير الكتابة نفسها.",
                "en": "Ctrl+Shift+A switches the selection to capitals without retyping it."
          },
          {
                "ar": "Ctrl+Alt+F في Word بيحط حاشية سفلية مرقّمة.",
                "en": "Ctrl+Alt+F inserts a numbered footnote."
          },
          {
                "ar": "Ctrl+Alt+D في Word بيحط حاشية نهائية في آخر المستند.",
                "en": "Ctrl+Alt+D inserts an endnote at the end of the document."
          },
          {
                "ar": "Alt+Ctrl+M بيفتح تعليق في الهامش على النص المحدد.",
                "en": "Alt+Ctrl+M opens a margin comment on the selection."
          },
          {
                "ar": "Ctrl+Shift+C بينسخ التنسيق، وCtrl+Shift+V بيلزقه على نص تاني.",
                "en": "Ctrl+Shift+C copies formatting, and Ctrl+Shift+V applies it to other text."
          },
          {
                "ar": "Alt+Shift+السهم لتحت بينقل الفقرة تحت اللي بعدها.",
                "en": "Alt+Shift+Down moves the paragraph below the next one."
          },
          {
                "ar": "Alt+Shift+السهم لفوق بينقل الفقرة فوق اللي قبلها.",
                "en": "Alt+Shift+Up moves the paragraph above the one before it."
          },
          {
                "ar": "Ctrl+Shift+S يفتح (حفظ باسم) في بعض النسخ، وF12 في كل النسخ.",
                "en": "Ctrl+Shift+S opens Save As in some versions; F12 works in all of them."
          },
          {
                "ar": "Ctrl+Alt+S بيقسّم النافذة لنصين فوق بعض.",
                "en": "Ctrl+Alt+S splits the window into two panes."
          },
          {
                "ar": "Alt+Ctrl+P بيحط رقم الصفحة في مكان المؤشر.",
                "en": "Alt+Ctrl+P inserts the page number at the cursor."
          },
          {
                "ar": "Ctrl+F9 بيحط قوسين حقل فارغ، وF9 بيحدّث الحقول المحددة.",
                "en": "Ctrl+F9 inserts an empty field brace, and F9 updates the selected fields."
          },
          {
                "ar": "Alt+F9 بيوري كود الحقول بدل نتايجها.",
                "en": "Alt+F9 shows field codes instead of their results."
          },
          {
                "ar": "Shift+F5 بيرجّعك لمكان آخر تعديل في المستند.",
                "en": "Shift+F5 takes you back to where you last edited."
          },
          {
                "ar": "Ctrl+Alt+Z بيروح لآخر مكان اتنقلت منه أربع مرات.",
                "en": "Ctrl+Alt+Z cycles back through the last four places you edited."
          },
          {
                "ar": "Ctrl+Shift+F5 بيحط إشارة مرجعية في المستند.",
                "en": "Ctrl+Shift+F5 inserts a bookmark."
          },
          {
                "ar": "F5 ثم (الانتقال إلى) بيخليك تنط لصفحة أو قسم أو إشارة.",
                "en": "F5 then Go To jumps to a page, a section or a bookmark."
          },
          {
                "ar": "Ctrl+Shift+N بيرجّع التنسيق العادي وبيشيل العناوين.",
                "en": "Ctrl+Shift+N returns the text to Normal style and removes heading levels."
          },
          {
                "ar": "Ctrl+Alt+Shift+S بيفتح جزء الأنماط.",
                "en": "Ctrl+Alt+Shift+S opens the Styles pane."
          },
          {
                "ar": "Alt+Ctrl+1 أو 2 أو 3 بيدّي عنوان بمستوى 1 أو 2 أو 3 وبيظهر في فهرس المحتويات.",
                "en": "Alt+Ctrl+1, 2 or 3 applies Heading 1, 2 or 3, which feeds the table of contents."
          },
          {
                "ar": "لو ضفت عنوان جديد، فهرس المحتويات بيتحدث بـ F9 عليه.",
                "en": "After adding a heading, update the table of contents with F9 on it."
          },
          {
                "ar": "Ctrl+Enter بيبدأ صفحة جديدة فوراً من غير مسافات.",
                "en": "Ctrl+Enter starts a new page at once, without stray empty lines."
          },
          {
                "ar": "Ctrl+Shift+Enter بيقسّم المستند لقسم جديد، وده اللي بيسمح بأرقام صفحات مختلفة.",
                "en": "Ctrl+Shift+Enter starts a new section, which is what allows different page numbering."
          },
          {
                "ar": "Ctrl+Shift+8 بيوري علامات الفقرات والمسافات والجدولة.",
                "en": "Ctrl+Shift+8 shows paragraph marks, spaces and tabs."
          },
          {
                "ar": "لو المسافات بين السطور مش مظبوطة، التنسيق بيبان من (فقرة) مش من ضغط Enter.",
                "en": "If line spacing looks wrong, fix it in Paragraph settings, not by pressing Enter."
          },
          {
                "ar": "(لا تفصل) في تنسيق الفقرة بيمنع الصفحة تقطع الفقرة نصين.",
                "en": "Keep Lines Together stops a paragraph being split across pages."
          },
          {
                "ar": "(لا تفصل مع التالي) بيخلي العنوان ملزوق بالفقرة اللي تحته.",
                "en": "Keep With Next keeps a heading on the same page as the paragraph under it."
          },
          {
                "ar": "Ctrl+D بيفتح شاشة الخط، ومنها (افتراضي) بيغير الخط لكل مستند جديد.",
                "en": "Ctrl+D opens the Font dialog, where Set As Default changes the font for new documents."
          },
          {
                "ar": "(قواعد سطر جديدة) بتمنع الكلمات المفردة في آخر الصفحة.",
                "en": "Widow and orphan control stops single words landing alone on a page."
          },
          {
                "ar": "المسافة قبل الفقرة وبعدها أحسن من أسطر فاضية، وبتتحفظ لما تنسخ المستند.",
                "en": "Space before and after a paragraph is better than empty lines and survives copying."
          },
          {
                "ar": "Ctrl+Shift+M بيشيل المسافة الزيادة من أول الفقرة.",
                "en": "Ctrl+Shift+M removes the extra indent at the start of a paragraph."
          },
          {
                "ar": "Alt+Shift+F بيحط رقم الصفحة في الترويسة.",
                "en": "Alt+Shift+F inserts a page number in the header."
          },
          {
                "ar": "لو الجدول واسع على الورق، (اتجاه النص) أو (حجم الورق) في تخطيط الصفحة بيحلها.",
                "en": "If a table is too wide for the page, orientation or paper size in Page Layout solves it."
          },
          {
                "ar": "(تكرار صف العنوان) في الجدول بيخلي العنوان يطلع في كل صفحة.",
                "en": "Repeat Header Rows in a table keeps the header on every page."
          },
          {
                "ar": "(منع تقسيم الصف) بيخلي صف الجدول مايتقطعش بين صفحتين.",
                "en": "Prevent Row From Breaking keeps a table row from splitting across pages."
          },
          {
                "ar": "Ctrl+Tab جوه الجدول بينقل للخلية اللي بعدها من غير ما يطلع منها.",
                "en": "Ctrl+Tab moves to the next cell inside a table without leaving it."
          },
          {
                "ar": "Shift+Tab جوه الجدول بيرجّعك للخلية اللي قبلها.",
                "en": "Shift+Tab moves back to the previous cell inside a table."
          },
          {
                "ar": "(إدراج) ثم (جدول) ثم (تحويل النص إلى جدول) بيحوّل نص مفصول بفواصل لجدول.",
                "en": "Insert then Table then Convert Text to Table turns comma-separated text into a table."
          },
          {
                "ar": "(تخطيط) ثم (بيانات) ثم (فرز) بيرتب الجدول بأكتر من عمود.",
                "en": "Sort on the Table Layout tab orders a table by more than one column."
          },
          {
                "ar": "(إدراج صورة) ثم (التفاف النص) بيمنع الصورة من إنها تدفع النص بعيد.",
                "en": "After inserting a picture, set Text Wrapping so it does not shove the text away."
          },
          {
                "ar": "(ضغط الصور) في (تنسيق الصورة) بيقلل حجم الملف من غير ما تغير الصورة.",
                "en": "Compress Pictures in Picture Format shrinks the file without changing the picture."
          },
          {
                "ar": "Ctrl+Shift+G في Word بيفتح عدد الكلمات والصفحات.",
                "en": "Ctrl+Shift+G opens the word and page count in Word."
          },
          {
                "ar": "لو المستند بطيء، (الخيارات) ثم (متقدم) ثم إلغاء (الخلفية المتحركة) بيسرّعه.",
                "en": "If a document is slow, turn off animations in Options, Advanced."
          },
          {
                "ar": "(إصدارات) في OneDrive بيوريك نسخة قديمة من الملف وتقدر ترجعها.",
                "en": "Version history in OneDrive shows older copies of the file and lets you restore one."
          },
          {
                "ar": "Ctrl+S على OneDrive بيحفظ ويطلع (محفوظ) جنب العنوان.",
                "en": "Ctrl+S on a OneDrive file saves and shows Saved next to the title."
          },
          {
                "ar": "(مشاركة) من أعلى النافذة بتبعت رابط بدل ما تبعت الملف نفسه.",
                "en": "Share at the top of the window sends a link instead of the file itself."
          },
          {
                "ar": "(مراجعة) ثم (مقارنة) بيوريك الفرق بين نسختين من نفس المستند.",
                "en": "Review then Compare shows the difference between two versions of a document."
          },
          {
                "ar": "(قبول كل التغييرات) بيقفل تتبع التغييرات ويخلي النص نهائي.",
                "en": "Accept All Changes ends tracked changes and makes the text final."
          },
          {
                "ar": "(تعليقات) ثم (حذف الكل) بيشيل كل التعليقات قبل الطباعة.",
                "en": "Delete All Comments removes every comment before printing."
          },
          {
                "ar": "(حماية المستند) ثم (تقييد التحرير) بيمنع التعديل ويسيب القراءة.",
                "en": "Restrict Editing under Protect Document blocks edits and leaves the file readable."
          },
          {
                "ar": "(علامة مائية) من (تصميم) بتطلع على كل صفحة وانت مطبوع.",
                "en": "A watermark set from Design appears on every printed page."
          },
          {
                "ar": "(فاصل أسطر) ثم (فاصل عمود) بينقل النص للعمود اللي بعده.",
                "en": "Column Break moves the text to the next column."
          },
          {
                "ar": "(أعمدة) من (تخطيط) بتخلي الصفحة عمودين أو تلاتة.",
                "en": "Columns on the Layout tab splits the page into two or three."
          },
          {
                "ar": "(ترقيم الصفحات) ثم (تنسيق أرقام الصفحات) بيبدأ الترقيم من رقم تختاره.",
                "en": "Page Number then Format Page Numbers starts numbering at the number you choose."
          },
          {
                "ar": "(رأس وتذييل مختلف للصفحة الأولى) بيمنع الغلاف من إنه ياخد ترويسة.",
                "en": "Different First Page keeps the cover free of the header."
          },
          {
                "ar": "(مخطط المستند) في تبويب عرض بيوريك كل العناوين وتنط لأي واحد.",
                "en": "The Navigation Pane on the View tab lists every heading and jumps to it."
          },
          {
                "ar": "(قراءة بصوت عالي) في (مراجعة) بتقرا النص، ومفيدة للمراجعة السريعة.",
                "en": "Read Aloud on the Review tab reads the text, which helps a quick check."
          },
          {
                "ar": "(حفظ كـ PDF) من (تصدير) بيثبت الشكل ويمنع التعديل.",
                "en": "Save as PDF from Export fixes the layout and stops editing."
          },
          {
                "ar": "(أنماط) بدل التنسيق اليدوي: لو غيرت النمط، كل الفقرات بتتغير معاه.",
                "en": "Use styles instead of hand formatting: change the style and every paragraph follows."
          },
          {
                "ar": "(مسافة بين السطور) 1.15 هي الافتراضي في النسخ الجديدة، وبتتغير من (فقرة).",
                "en": "Line spacing of 1.15 is the default in newer versions and is changed in Paragraph."
          },
          {
                "ar": "لو النص العربي اتقلب، (اتجاه النص من اليمين للشمال) في (فقرة) بيرجّعه.",
                "en": "If Arabic text runs the wrong way, Right-to-Left in Paragraph puts it back."
          },
          {
                "ar": "(لغة التحرير) في (مراجعة) بتخلي التدقيق الإملائي يتعامل مع العربي صح.",
                "en": "Set Editing Language on the Review tab so the spell check handles Arabic correctly."
          },
          {
                "ar": "(ترجمة) في (مراجعة) بتفتح مترجم مايكروسوفت على النص المحدد.",
                "en": "Translate on the Review tab opens Microsoft Translator on the selection."
          },
          {
                "ar": "(بحث) بـ Ctrl+F بيلاقي الكلمة في المستند كله، و(البحث المتقدم) بيلاقي التنسيق كمان.",
                "en": "Ctrl+F finds a word anywhere; Advanced Find can look for formatting too."
          },
          {
                "ar": "(استبدال) بـ Ctrl+H بيقدر يشيل سطرين فاضيين ورا بعض.",
                "en": "Replace with Ctrl+H can remove two blank lines in a row."
          },
          {
                "ar": "لو عايز تحافظ على التنسيق وانت بتلزق، (لصق) ثم (الاحتفاظ بتنسيق المصدر).",
                "en": "To keep the source formatting when pasting, choose Keep Source Formatting."
          },
          {
                "ar": "(خيارات اللصق) في (متقدم) بتخلي اللصق الافتراضي (نص فقط) وده أنضف للنص المنسوخ من الويب.",
                "en": "Default paste options in Advanced can be set to Keep Text Only, which is cleaner for text from the web."
          },
          {
                "ar": "(علامة تبويب) بتتظبط من المسطرة أو من (فقرة) ثم (علامات الجدولة).",
                "en": "Tab stops are set on the ruler or in Paragraph, Tabs."
          },
          {
                "ar": "(إزالة كل التنسيق) بـ Ctrl+Space بترجّع النص لأصله من غير ما تمسحه.",
                "en": "Clear All Formatting with Ctrl+Space returns text to plain without deleting it."
          },
          {
                "ar": "Ctrl+Q بيشيل تنسيق الفقرة ويرجّعها للنمط العادي.",
                "en": "Ctrl+Q removes paragraph formatting and returns it to Normal."
          },
          {
                "ar": "(فاصل صفحات) من (إدراج) زي Ctrl+Enter بالظبط.",
                "en": "Page Break on the Insert tab does exactly what Ctrl+Enter does."
          },
          {
                "ar": "(نص مخفي) بيطلع في الطباعة لو (طباعة النص المخفي) اتفعّلت، وغير كده مخفي.",
                "en": "Hidden text prints only when Print Hidden Text is turned on."
          },
          {
                "ar": "(مسودة) في (عرض) بتشيل الصور وتسرّع المستند الكبير.",
                "en": "Draft view on the View tab hides images and speeds up a large document."
          },
          {
                "ar": "(حفظ تلقائي) على OneDrive بيمنع فقد الشغل، لكن (استرداد المستندات) بيلاقي نسخة لو البرنامج قفل.",
                "en": "AutoSave on OneDrive prevents lost work, and Recover Unsaved Documents finds a copy if the program closed."
          },
          {
                "ar": "(إصدار) ثم (مقارنة) بيوريك بالظبط إيه اللي اتغير بين ملفين.",
                "en": "Compare shows exactly what changed between two files."
          },
          {
                "ar": "(تحرير) ثم (تحديد الكل) ثم (الخط) بيغير الخط للمستند كله مرة واحدة.",
                "en": "Select All then Font changes the typeface for the whole document at once."
          },
          {
                "ar": "(جدول محتويات) بيتعمل من (مراجع) ثم (جدول المحتويات) وبيقرا العناوين.",
                "en": "A table of contents comes from References then Table of Contents and reads the headings."
          },
          {
                "ar": "(مراجع) ثم (إدراج استشهاد) بيمسك مصادرك ويرتّبها في آخر المستند.",
                "en": "References then Insert Citation keeps your sources and lists them at the end."
          },
          {
                "ar": "(تدقيق) ثم (إحصاءات) بيوريك عدد الكلمات والحروف والفقرات.",
                "en": "Word Count shows words, characters and paragraphs."
          },
          {
                "ar": "(تحويل لأحرف كبيرة) من (تغيير حالة الأحرف) بيغير شكل النص من غير إعادة كتابة.",
                "en": "Change Case switches capitals without retyping."
          },
          {
                "ar": "(تتبع التغييرات) بـ Ctrl+Shift+E بيوري كل تعديل ومين عمله.",
                "en": "Track Changes with Ctrl+Shift+E shows every edit and who made it."
          },
          {
                "ar": "(وضع التركيز) في (عرض) بيخفي كل حاجة إلا الصفحة.",
                "en": "Focus mode on the View tab hides everything but the page."
          }
    ],
    documents: [
          {
                "ar": "(دمج المراسلات) من (مراجعة) ثم (بدء دمج المراسلات) بياخد الأسماء من Excel.",
                "en": "Mail Merge on the Review tab takes the names from Excel."
          },
          {
                "ar": "(دمج المراسلات) بيحتاج ملف بيانات فيه عمود للاسم على الأقل.",
                "en": "Mail Merge needs a data file with at least a column for the name."
          },
          {
                "ar": "(معاينة النتائج) في دمج المراسلات بتوريك الشكل قبل الطباعة.",
                "en": "Preview Results shows the merged look before printing."
          },
          {
                "ar": "(إنهاء ودمج) ثم (تحرير المستندات الفردية) بيعمل ملف لكل شخص.",
                "en": "Finish and Merge then Edit Individual Documents makes one file per person."
          },
          {
                "ar": "(الحقول) زي MERGEFIELD بتتحدث بـ F9 أو لما تختار (تحديث).",
                "en": "Fields such as MERGEFIELD update with F9 or when you choose Update."
          },
          {
                "ar": "(الترويسة) و(التذييل) بيتظبطوا من (إدراج) وبيظهروا في كل الصفحات.",
                "en": "Header and Footer come from Insert and appear on every page."
          },
          {
                "ar": "(رقم الصفحة) من (إدراج) ثم (رقم الصفحة) وبيتحط في الترويسة أو التذييل.",
                "en": "Page Number on the Insert tab goes into the header or footer."
          },
          {
                "ar": "(الترويسة) بتظهر باهتة وانت شغال، وبتبان عادي في المعاينة والطباعة.",
                "en": "A header looks faded while you work and normal in preview and print."
          },
          {
                "ar": "(إغلاق الترويسة) بـ Esc أو بالضغط على النص.",
                "en": "Esc closes the header and returns to the body."
          },
          {
                "ar": "(فاصل صفحات) مش بيعمل صفحة جديدة لو فيه فاصل قسم قبله.",
                "en": "A page break does not add a page when a section break already ends the page."
          },
          {
                "ar": "(ترقيم تلقائي) للقوائم من (الصفحة الرئيسية) ثم (ترقيم).",
                "en": "Automatic numbering for lists comes from Home then Numbering."
          },
          {
                "ar": "(قائمة متعددة المستويات) بتربط المستويات بالعناوين وبتعمل ترقيم زي 1.1 و1.2.",
                "en": "A multilevel list ties levels to headings and numbers them 1.1, 1.2."
          },
          {
                "ar": "لو الترقيم بدأ من رقم غلط، (تعيين قيمة الترقيم) بترجّعه من 1.",
                "en": "If numbering starts at the wrong number, Set Numbering Value resets it to 1."
          },
          {
                "ar": "(نقطة) بدل الرقم من (قائمة نقطية) وبتختار شكل النقطة.",
                "en": "Bullets replace numbers from Bulleted List, where you pick the bullet."
          },
          {
                "ar": "(المسافة البادئة) للقائمة بتتظبط من المسطرة أو من (فقرة).",
                "en": "List indentation is set on the ruler or in Paragraph."
          },
          {
                "ar": "(جدول) بـ (إدراج) ثم (جدول) وبتختار عدد الصفوف والأعمدة.",
                "en": "A table comes from Insert then Table, where you pick rows and columns."
          },
          {
                "ar": "(إضافة صف) في الجدول من (تخطيط) ثم (إدراج أعلى/أسفل).",
                "en": "Add a table row from Layout then Insert Above or Below."
          },
          {
                "ar": "(دمج الخلايا) من (تخطيط) ثم (دمج الخلايا).",
                "en": "Merge cells from Layout then Merge Cells."
          },
          {
                "ar": "(تقسيم الخلايا) من (تخطيط) ثم (تقسيم الخلايا).",
                "en": "Split cells from Layout then Split Cells."
          },
          {
                "ar": "(توزيع الأعمدة) بالتساوي من (تخطيط) ثم (توزيع الأعمدة).",
                "en": "Distribute Columns Evenly from Layout equalises the widths."
          },
          {
                "ar": "(اتجاه النص) في الجدول من (تخطيط) ثم (اتجاه النص).",
                "en": "Text direction in a table comes from Layout then Text Direction."
          },
          {
                "ar": "(محاذاة رأسية) في الخلية من (تخطيط) ثم (محاذاة).",
                "en": "Vertical alignment in a cell comes from Layout then Align."
          },
          {
                "ar": "(ظل الجدول) و(حدوده) من (تصميم الجدول).",
                "en": "Table shading and borders live on Table Design."
          },
          {
                "ar": "(الجدول) بياخد نمط جاهز من (تصميم الجدول) وده أسرع من التنسيق اليدوي.",
                "en": "Table Design gives a ready style, faster than formatting by hand."
          },
          {
                "ar": "(تحويل الجدول لنص) من (تخطيط) ثم (تحويل إلى نص).",
                "en": "Convert Table to Text is on Layout."
          },
          {
                "ar": "(ترتيب الجدول) من (تخطيط) ثم (فرز) وبيشتغل على عمود واحد أو أكتر.",
                "en": "Sort on the Table Layout tab works on one column or several."
          },
          {
                "ar": "(تكرار صف العنوان) بيشتغل لما الجدول يتقسم على صفحتين.",
                "en": "Repeat Header Rows works when the table runs over two pages."
          },
          {
                "ar": "(إدراج صورة) من (إدراج) ثم (صور) ومن (هذا الجهاز) أو (صور Stock).",
                "en": "Insert a picture from Insert then Pictures, from This Device or Stock Images."
          },
          {
                "ar": "(التفاف النص) حوالين الصورة من (تنسيق الصورة) ثم (التفاف النص).",
                "en": "Text wrapping around a picture is on Picture Format then Wrap Text."
          },
          {
                "ar": "(محاذاة الصورة) بالسحب مع Alt بتخليها تتحرك بحرية أكتر.",
                "en": "Dragging a picture with Alt lets it move more freely."
          },
          {
                "ar": "(قص الصورة) من (تنسيق الصورة) ثم (قص).",
                "en": "Crop a picture from Picture Format then Crop."
          },
          {
                "ar": "(ضغط الصور) بيصغّر الملف من غير ما تشيل الصور.",
                "en": "Compress Pictures shrinks the file without removing the pictures."
          },
          {
                "ar": "(إدراج رمز) من (إدراج) ثم (رمز) للعلامات اللي مش على الكيبورد.",
                "en": "Insert then Symbol adds marks that are not on the keyboard."
          },
          {
                "ar": "(معادلة) من (إدراج) ثم (معادلة) وبتتكتب بالكيبورد أو من القوالب.",
                "en": "An equation comes from Insert then Equation, typed or from a template."
          },
          {
                "ar": "(رسم) من (إدراج) ثم (أشكال) وبعدها (تنسيق الشكل).",
                "en": "Shapes come from Insert then Shapes, styled from Shape Format."
          },
          {
                "ar": "(مربع نص) من (إدراج) ثم (مربع نص) بيتحرك بحرية أكتر من النص العادي.",
                "en": "A text box from Insert moves more freely than ordinary text."
          },
          {
                "ar": "(الارتباط التشعبي) بـ Ctrl+K وبيشاور على موقع أو ملف أو مكان في نفس المستند.",
                "en": "A hyperlink with Ctrl+K can point at a site, a file, or a place in the same document."
          },
          {
                "ar": "(إشارة مرجعية) بـ Ctrl+Shift+F5 وبتنط ليها من Ctrl+K أو F5.",
                "en": "A bookmark with Ctrl+Shift+F5 is reachable from Ctrl+K or F5."
          },
          {
                "ar": "(المستند الرئيسي) و(المستندات الفرعية) بيتعملوا من (عرض) ثم (مخطط تفصيلي).",
                "en": "Master and subdocuments are made from View then Outline."
          },
          {
                "ar": "(مخطط تفصيلي) بيوريك العناوين بس وبتنقلها بالأسهم.",
                "en": "Outline view shows only the headings and moves them with arrows."
          },
          {
                "ar": "(مستند للطباعة على الوشين) من (تخطيط) ثم (هوامش) ثم (هوامش مخصصة).",
                "en": "Two-sided printing is set in Layout then Margins then Custom Margins."
          },
          {
                "ar": "(الهوامش) بتتظبط من (تخطيط) ثم (هوامش) وبتنفع لكل المستند.",
                "en": "Margins are set in Layout and apply to the whole document."
          },
          {
                "ar": "(اتجاه الصفحة) أفقي أو رأسي من (تخطيط) ثم (اتجاه).",
                "en": "Page orientation is on Layout then Orientation."
          },
          {
                "ar": "(مقاس الورق) من (تخطيط) ثم (حجم) وA4 هو المتعارف في مصر.",
                "en": "Paper size is on Layout then Size; A4 is the usual choice in Egypt."
          },
          {
                "ar": "(فاصل أعمدة) من (تخطيط) ثم (فواصل) ثم (عمود).",
                "en": "A column break is on Layout then Breaks then Column."
          },
          {
                "ar": "(أرقام الأسطر) في المستندات القانونية من (تخطيط) ثم (أرقام الأسطر).",
                "en": "Line numbers for legal documents are on Layout then Line Numbers."
          },
          {
                "ar": "(وضع الحماية) بكلمة سر من (ملف) ثم (معلومات) ثم (حماية المستند).",
                "en": "Password protection is on File then Info then Protect Document."
          },
          {
                "ar": "(قراءة فقط) بيخلي الملف يتفتح للقراءة بس، وده مش تشفير.",
                "en": "Read Only opens the file for reading only; it is not encryption."
          },
          {
                "ar": "(تشفير بكلمة سر) بيقفل الملف نفسه ومحدش يفتحه من غيرها.",
                "en": "Encrypt with Password locks the file so nobody opens it without the password."
          },
          {
                "ar": "(إزالة كلمة السر) من نفس المكان، ولو نسيتها مفيش استرجاع.",
                "en": "Remove the password from the same place; if you forget it there is no recovery."
          },
          {
                "ar": "(التحرير المقيّد) بيسمح بتعديل أجزاء معينة بس.",
                "en": "Restrict Editing allows edits in chosen parts only."
          },
          {
                "ar": "(علامة مائية) بتتشال من (تصميم) ثم (علامة مائية) ثم (إزالة).",
                "en": "A watermark is removed from Design then Watermark then Remove."
          },
          {
                "ar": "(لون الصفحة) بيتظبط من (تصميم) ثم (لون الصفحة).",
                "en": "Page colour is on Design then Page Colour."
          },
          {
                "ar": "(حدود الصفحة) من (تصميم) ثم (حدود الصفحة).",
                "en": "Page borders are on Design then Page Borders."
          },
          {
                "ar": "(السمة) بتغير الخطوط والألوان مع بعض من (تصميم) ثم (سمات).",
                "en": "A theme changes fonts and colours together, from Design then Themes."
          },
          {
                "ar": "(مجموعة الأنماط) بتغير شكل العناوين والنص العادي مع بعض.",
                "en": "A style set changes headings and body text together."
          },
          {
                "ar": "(تحديث النمط) بعد تغييره من (أنماط) ثم (تعديل) بيسألك تحدّث كل الفقرات.",
                "en": "After editing a style, Word asks whether to update every paragraph that uses it."
          },
          {
                "ar": "(نمط جديد) من (أنماط) ثم (إنشاء نمط) وده أسرع من التنسيق المتكرر.",
                "en": "Create a new style from the Styles pane instead of formatting the same way repeatedly."
          },
          {
                "ar": "(مسح التنسيق) بـ Ctrl+Space بيرجّع النص للنمط العادي.",
                "en": "Ctrl+Space clears the formatting back to Normal style."
          },
          {
                "ar": "(الغامق) بيبان على الشاشة أوضح من الطباعة، فاختبر قبل التسليم.",
                "en": "Bold looks stronger on screen than on paper; check before handing over."
          },
          {
                "ar": "(الخطوط العربية) زي Traditional Arabic وSimplified Arabic مناسبة للنص الطويل.",
                "en": "Arabic faces such as Traditional Arabic and Simplified Arabic suit long text."
          },
          {
                "ar": "(حجم الخط) 12 للنص العادي و14 للقراءة من بعيد.",
                "en": "Twelve point suits body text, fourteen for reading at a distance."
          },
          {
                "ar": "(المسافة بين السطور) 1.5 بتخلي النص أسهل في القراءة.",
                "en": "Line spacing of 1.5 makes text easier to read."
          },
          {
                "ar": "(المحاذاة من الناحيتين) بتخلي النص العربي أحياناً فيه فراغات غريبة، واليسار أنضف.",
                "en": "Justified Arabic can leave odd gaps; left alignment is often cleaner."
          },
          {
                "ar": "(الكشيدة) بتتمدد تلقائي في بعض الخطوط، ومش كل الخطوط بتدعمها.",
                "en": "Kashida stretches automatically in some fonts and is unsupported in others."
          },
          {
                "ar": "(الاتجاه) من اليمين للشمال لازم يتظبط لكل قسم لو المستند مختلط.",
                "en": "Right-to-left must be set per section in a mixed document."
          },
          {
                "ar": "(الأرقام) العربية والهندية بتتغير من (إدراج) ثم (رقم) أو من إعدادات الخط.",
                "en": "Arabic and Hindi digits are chosen in Insert then Number, or in the font settings."
          },
          {
                "ar": "(التدقيق) العربي بيحتاج (لغة التحرير) عربي في (مراجعة).",
                "en": "Arabic proofing needs Editing Language set to Arabic on the Review tab."
          },
          {
                "ar": "(المترادفات) العربي مش مدعوم زي الإنجليزي في كل النسخ.",
                "en": "The thesaurus is not supported for Arabic in every version."
          },
          {
                "ar": "(الترجمة) في (مراجعة) بتفتح مترجم على الإنترنت.",
                "en": "Translate on the Review tab opens an online translator."
          },
          {
                "ar": "(العدّاد) في (مراجعة) ثم (عدد الكلمات) بيعرض الكلمات بالعربي والإنجليزي.",
                "en": "Word Count shows counts that include Arabic and English text."
          },
          {
                "ar": "(التشكيل) بيتكتب من لوحة المفاتيح العربية بـ Shift مع أزرار معينة.",
                "en": "Arabic diacritics are typed from the Arabic keyboard with Shift plus certain keys."
          },
          {
                "ar": "(علامة الاستفهام) العربية بتتقلب لو الاتجاه غلط، وظبط الفقرة بيحلها.",
                "en": "An Arabic question mark flips when the direction is wrong; setting the paragraph fixes it."
          },
          {
                "ar": "(القوسين) بيتقلبوا في النص المختلط، والحل إدخالهم بالاتجاه الصح.",
                "en": "Brackets flip in mixed text; typing them in the right direction fixes it."
          },
          {
                "ar": "(الجدول) العربي بيبدأ من اليمين لو المستند من اليمين للشمال.",
                "en": "A table starts from the right when the document runs right to left."
          },
          {
                "ar": "(الطباعة على الوشين) بتوفر الورق، وبتتظبط من إعدادات الطابعة.",
                "en": "Two-sided printing saves paper and is set in the printer settings."
          },
          {
                "ar": "(طباعة النطاق) من (طباعة) ثم (الصفحات) بتكتب من 3 لـ 7.",
                "en": "Print a range by typing 3-7 in the Pages box."
          },
          {
                "ar": "(طباعة التعليقات) من (طباعة) ثم (طباعة العلامات) بتحطها في الهامش.",
                "en": "Printing markup puts comments in the margin."
          },
          {
                "ar": "(طباعة المسودة) أسرع وأوفر حبر، ومش للنسخة النهائية.",
                "en": "Draft quality prints faster and uses less ink; it is not for the final copy."
          },
          {
                "ar": "(معاينة قبل الطباعة) بـ Ctrl+F2 أو Ctrl+P.",
                "en": "Print preview is Ctrl+F2 or Ctrl+P."
          },
          {
                "ar": "(حفظ كـ PDF) من (ملف) ثم (تصدير) وبيحافظ على التنسيق.",
                "en": "Save as PDF from File then Export keeps the formatting."
          },
          {
                "ar": "(PDF قابل للتعديل) بيتفتح في Word ويترجم لنص، والتنسيق ممكن يتغير.",
                "en": "An editable PDF opens in Word as text, and the layout may shift."
          },
          {
                "ar": "(حفظ كصفحة ويب) مش مستحسن، وبيطلع ملفات كتير.",
                "en": "Saving as a web page is not advisable; it produces several files."
          },
          {
                "ar": "(الاسترداد التلقائي) بيلاقي نسخة لو البرنامج قفل فجأة.",
                "en": "AutoRecover finds a copy when the program closes suddenly."
          },
          {
                "ar": "(إصدارات الملف) في OneDrive بترجّع نسخة قديمة.",
                "en": "Version history in OneDrive restores an older copy."
          },
          {
                "ar": "(نسخة احتياطية) قبل أي تعديل كبير: Save As باسم جديد.",
                "en": "Before a big edit, Save As under a new name."
          },
          {
                "ar": "(التعليقات) بتتحول لملاحظات في النسخ الجديدة، والاتنين بيتشالوا من (مراجعة).",
                "en": "Comments became notes in newer builds; both are removed from Review."
          },
          {
                "ar": "(تتبع التغييرات) بيوري الإضافة بلون والحذف بخط على النص.",
                "en": "Track Changes shows additions in colour and deletions struck through."
          },
          {
                "ar": "(قبول تغيير واحد) من (مراجعة) ثم (قبول) وبيتنقل للي بعده.",
                "en": "Accept one change from Review and it moves to the next."
          },
          {
                "ar": "(رفض كل التغييرات) بيرجّع المستند لحالته قبل التعديلات.",
                "en": "Reject All returns the document to its state before the edits."
          },
          {
                "ar": "(مقارنة النسخ) بتعمل مستند تالت بيوري الفرق بين الاتنين.",
                "en": "Compare makes a third document showing the differences between two."
          },
          {
                "ar": "(دمج نسختين) من (مراجعة) ثم (دمج) لما يكون فيه تعديلين على نفس الملف.",
                "en": "Combine on the Review tab merges two sets of edits to the same file."
          },
          {
                "ar": "(حماية القسم) بتمنع التعديل في جزء وتسيب الباقي.",
                "en": "Protecting a section blocks edits there and leaves the rest open."
          },
          {
                "ar": "(الفهرس) بيتحدث بـ F9، ولو ضفت عنوان جديد لازم تحدّثه.",
                "en": "The table of contents updates with F9, and a new heading needs an update."
          },
          {
                "ar": "(فهرس الصور) من (مراجع) ثم (إدراج جدول أشكال).",
                "en": "A table of figures comes from References then Insert Table of Figures."
          },
          {
                "ar": "(المراجع) ثم (نمط) بيثبت شكل الاستشهاد في المستند كله.",
                "en": "A citation style on the References tab fixes the format across the document."
          },
          {
                "ar": "(قائمة المراجع) بتتعمل في الآخر من (مراجع) ثم (قائمة المراجع).",
                "en": "The bibliography is made at the end from References then Bibliography."
          },
          {
                "ar": "(حاشية سفلية) بترقّم في كل صفحة أو في المستند كله حسب الاختيار.",
                "en": "Footnotes number per page or across the document, by your choice."
          },
          {
                "ar": "(حاشية نهائية) بتتجمع في آخر المستند أو آخر القسم.",
                "en": "Endnotes gather at the end of the document or the section."
          },
          {
                "ar": "(العلامات المرجعية) مفيدة في المستندات الطويلة للتنقل السريع.",
                "en": "Bookmarks are useful in long documents for quick navigation."
          },
          {
                "ar": "(النص المخفي) بيطلع في الطباعة لو الخيار اتفعّل.",
                "en": "Hidden text prints only when the option is on."
          },
          {
                "ar": "(الرموز) غير المدعومة في الخط بتظهر كمربعات، وغيّر الخط لو ده حصل.",
                "en": "Unsupported characters show as boxes; change the font when that happens."
          },
          {
                "ar": "(الخطوط) المضمنة في الملف بتخلي الشكل ثابت على أي جهاز.",
                "en": "Embedded fonts keep the look the same on any machine."
          },
          {
                "ar": "(حجم الملف) بيكبر بالصور غير المضغوطة، و(ضغط الصور) بيحلها.",
                "en": "Uncompressed pictures make the file big; Compress Pictures fixes it."
          },
          {
                "ar": "(مسح البيانات الشخصية) من (ملف) ثم (معلومات) قبل المشاركة.",
                "en": "Remove personal information from File then Info before sharing."
          },
          {
                "ar": "(مدقق التوافق) بيوري الميزات اللي النسخ القديمة مش هتعرضها.",
                "en": "The Compatibility Checker shows features older versions will not show."
          },
          {
                "ar": "(حفظ بصيغة doc) بيتطلب لما الجهاز التاني قديم، وبيضيع بعض الميزات.",
                "en": "Saving as .doc is needed for old machines and loses some features."
          },
          {
                "ar": "(وضع التوافق) بيقلل الميزات الحديثة عشان الملف يتفتح في كل مكان.",
                "en": "Compatibility Mode limits modern features so the file opens anywhere."
          },
          {
                "ar": "(الوصف البديل) للصور من (تنسيق الصورة) ثم (نص بديل).",
                "en": "Alt text for pictures is on Picture Format then Alt Text."
          },
          {
                "ar": "(مدقق التسهيل) في (مراجعة) بيلاقي الصور من غير وصف.",
                "en": "The Accessibility Checker on the Review tab finds pictures without alt text."
          },
          {
                "ar": "(العناوين) الحقيقية أهم من التنسيق اليدوي لقارئ الشاشة وللفهرس.",
                "en": "Real heading styles matter for screen readers and the table of contents."
          },
          {
                "ar": "(اللغة) لكل جزء من النص بتخلي التدقيق صح في المستند المختلط.",
                "en": "Setting the language per run keeps proofing right in a mixed document."
          }
    ],
    practice: [
          {
                "ar": "Ctrl+Shift+F12 بيفتح الطباعة في بعض النسخ، وCtrl+P في كلها.",
                "en": "Ctrl+Shift+F12 opens printing in some builds; Ctrl+P works in all."
          },
          {
                "ar": "Alt+Ctrl+Shift+S بيوريك جزء الأنماط لو مش ظاهر.",
                "en": "Alt+Ctrl+Shift+S shows the Styles pane when it is hidden."
          },
          {
                "ar": "Ctrl+F3 بيقص النص ويحفظه في (البناء التلقائي).",
                "en": "Ctrl+F3 cuts the text into AutoText."
          },
          {
                "ar": "F3 بيلزق آخر نص محفوظ في البناء التلقائي بعد كتابة أول كلمة.",
                "en": "F3 pastes the last AutoText entry after you type its first letters."
          },
          {
                "ar": "Alt+F3 بيعمل بناء تلقائي من النص المحدد.",
                "en": "Alt+F3 creates an AutoText entry from the selection."
          },
          {
                "ar": "Ctrl+Shift+F3 بيلزق محتوى البناء التلقائي كامل.",
                "en": "Ctrl+Shift+F3 pastes the whole AutoText entry."
          },
          {
                "ar": "Ctrl+Alt+V بيفتح (لصق خاص) في Word.",
                "en": "Ctrl+Alt+V opens Paste Special in Word."
          },
          {
                "ar": "(لصق خاص) ثم (صورة) بيحول الجدول لصورة مش قابلة للتعديل.",
                "en": "Paste Special then Picture turns a table into an image you cannot edit."
          },
          {
                "ar": "(لصق خاص) ثم (نص غير منسق) بيمنع تنسيق المصدر.",
                "en": "Paste Special then Unformatted Text drops the source formatting."
          },
          {
                "ar": "(خيارات اللصق) بتظهر تحت النص بعد اللصق مباشرة.",
                "en": "Paste Options appear under the text right after pasting."
          },
          {
                "ar": "Ctrl+Shift+V بيلزق كنص عادي في النسخ الحديثة.",
                "en": "Ctrl+Shift+V pastes as plain text in recent builds."
          },
          {
                "ar": "(تنسيق تلقائي) للجداول من (خيارات الجدول) بعد اللصق.",
                "en": "Table AutoFormat is under Table Options after pasting."
          },
          {
                "ar": "(إدراج تعليق صوتي) مش موجود في Word، والنص هو الوسيلة.",
                "en": "There is no voice comment in Word; text is the way."
          },
          {
                "ar": "(مراجعة) ثم (قراءة بصوت عالي) بتقرا النص بالعربي والإنجليزي.",
                "en": "Read Aloud on the Review tab reads Arabic and English."
          },
          {
                "ar": "(الترجمة) بتفتح مترجم على الإنترنت وبتشتغل مع العربي.",
                "en": "Translate opens an online translator and works with Arabic."
          },
          {
                "ar": "(البحث الذكي) بيبحث على الويب من داخل المستند.",
                "en": "Smart Lookup searches the web from inside the document."
          },
          {
                "ar": "(باحث) في (مراجع) بيساعد في المصادر الأكاديمية.",
                "en": "Researcher on the References tab helps with academic sources."
          },
          {
                "ar": "(الحواشي) بترقّم تلقائي، والترقيم بيتغير لما تضيف واحدة في النص.",
                "en": "Footnotes renumber themselves when you add one in the middle."
          },
          {
                "ar": "(الحاشية) بتفضل في نفس الصفحة اللي فيها الإشارة.",
                "en": "A footnote stays on the page as its reference."
          },
          {
                "ar": "(فاصل الحواشي) بيتظبط من (مراجع) ثم (خيارات الحاشية).",
                "en": "Footnote separators are set from References then Footnote Options."
          },
          {
                "ar": "(حاشية سفلية) في جدول بتحتاج مساحة، فكبر الصف أو افصل الجدول.",
                "en": "A footnote inside a table needs room, so widen the row or split the table."
          },
          {
                "ar": "(مستند من قالب) من (ملف) ثم (جديد) وبتختار قالب.",
                "en": "A document from a template comes from File then New."
          },
          {
                "ar": "(حفظ كقالب) من (حفظ باسم) ثم (قالب Word).",
                "en": "Save as Template is in Save As."
          },
          {
                "ar": "(القالب) بيتحفظ في مجلد القوالب وبيظهر في (جديد).",
                "en": "A template is saved in the templates folder and appears under New."
          },
          {
                "ar": "(الأنماط) في القالب بتتنقل للمستندات الجديدة.",
                "en": "Styles in a template carry into new documents."
          },
          {
                "ar": "(الصفحة الرئيسية) للقالب من (إدراج) ثم (ترويسة) ثم (تحرير الترويسة).",
                "en": "The template's header is edited from Insert then Header then Edit Header."
          },
          {
                "ar": "(حقول) زي {DATE} و{PAGE} بتتحدث مع الطباعة.",
                "en": "Fields such as DATE and PAGE update when printed."
          },
          {
                "ar": "Ctrl+F11 بيقفل الحقل، وCtrl+Shift+F11 بيفتحه.",
                "en": "Ctrl+F11 locks a field and Ctrl+Shift+F11 unlocks it."
          },
          {
                "ar": "(تحديث الحقول) قبل الطباعة بـ Ctrl+A ثم F9.",
                "en": "Update fields before printing with Ctrl+A then F9."
          },
          {
                "ar": "(العناوين) بترقيم تلقائي بـ (ترقيم متعدد المستويات) مربوط بالأنماط.",
                "en": "Headings number themselves with a multilevel list tied to the styles."
          },
          {
                "ar": "(العنوان 1) في Word بيظهر في مخطط المستند.",
                "en": "Heading 1 appears in the Navigation Pane."
          },
          {
                "ar": "(مستويات العناوين) بتتحكم في الفهرس وفي شريط التنقل.",
                "en": "Heading levels drive the table of contents and the navigation bar."
          },
          {
                "ar": "(فهرس المحتويات) بيتحط بعد الغلاف، وبيتحدث بـ F9.",
                "en": "The table of contents sits after the cover and updates with F9."
          },
          {
                "ar": "(فهرس مخصص) بيختار المستويات اللي تظهر.",
                "en": "A custom contents picks which levels appear."
          },
          {
                "ar": "(الغلاف) بيتعمل من (إدراج) ثم (غلاف).",
                "en": "A cover comes from Insert then Cover Page."
          },
          {
                "ar": "(رقم الصفحة) في الغلاف مش مطلوب، و(صفحة أولى مختلفة) بيمنعه.",
                "en": "The cover usually has no page number; Different First Page handles it."
          },
          {
                "ar": "(فاصل قسم) قبل الغلاف بيخلي الترقيم يبدأ من الصفحة اللي بعده.",
                "en": "A section break before the cover starts numbering after it."
          },
          {
                "ar": "(ترقيم يبدأ من 1) بعد الغلاف من (تنسيق أرقام الصفحات).",
                "en": "Numbering restarts at 1 after the cover from Format Page Numbers."
          },
          {
                "ar": "(الاتجاه الأفقي) لصفحة واحدة محتاج فاصل قسم قبلها وبعدها.",
                "en": "A landscape page needs a section break before and after it."
          },
          {
                "ar": "(الهوامش) بتتظبط لكل قسم لو المستند أقسام.",
                "en": "Margins are set per section in a multi-section document."
          },
          {
                "ar": "(الطباعة على الوشين) بتخلي الهامش الداخلي أوسع.",
                "en": "Two-sided printing needs a wider inside margin."
          },
          {
                "ar": "(الهامش المتسع) لليد اللي بتقرا، وبيتحط في (هوامش مخصصة).",
                "en": "A wider margin suits the reading hand and is set in Custom Margins."
          },
          {
                "ar": "(ترويسة) فيها اسم المركز في كل صفحة من (إدراج).",
                "en": "A header with the centre's name on every page comes from Insert."
          },
          {
                "ar": "(حقول الترويسة) بتتحدث لوحدها زي رقم الصفحة.",
                "en": "Header fields such as the page number update on their own."
          },
          {
                "ar": "(الملفات) اللي فيها صور كتير بتحتاج ضغط قبل الإرسال.",
                "en": "Files with many pictures need compressing before sending."
          },
          {
                "ar": "(حجم الملف) بيتأثر بالخطوط المضمنة كمان.",
                "en": "Embedded fonts add to the file size too."
          },
          {
                "ar": "(PDF) بيتحفظ من (تصدير) وبيكون أصغر من الملف الأصلي غالباً.",
                "en": "A PDF exported from the file is usually smaller than the original."
          },
          {
                "ar": "(PDF) بيحافظ على الخطوط لو اتضمنت.",
                "en": "A PDF keeps the fonts when they are embedded."
          },
          {
                "ar": "(توقيع إلكتروني) من (إدراج) ثم (خط توقيع).",
                "en": "A signature line comes from Insert then Signature Line."
          },
          {
                "ar": "(التوقيع) المكتوب بيتصور وبيتحط كصورة، وده مش توقيع إلكتروني معتمد.",
                "en": "A handwritten signature is a picture, not a certified digital signature."
          },
          {
                "ar": "(كلمة سر) على المستند بتمنع الفتح، وحماية التحرير بتمنع التعديل.",
                "en": "A document password stops opening; Restrict Editing stops editing."
          },
          {
                "ar": "(تشفير) بيستخدم تشفير قوي، ولو نسيت كلمة السر مفيش استرجاع.",
                "en": "Encryption is strong, and a forgotten password cannot be recovered."
          },
          {
                "ar": "(مسح المعلومات الشخصية) قبل المشاركة من (ملف) ثم (معلومات).",
                "en": "Remove personal information before sharing, from File then Info."
          },
          {
                "ar": "(مدقق التوافق) بيوري الميزات غير المدعومة في النسخ القديمة.",
                "en": "The Compatibility Checker lists features old versions do not support."
          },
          {
                "ar": "(وضع القراءة) في (عرض) بيخفي أدوات التحرير.",
                "en": "Reading View hides the editing tools."
          },
          {
                "ar": "(التركيز) بيخفي كل حاجة إلا الصفحة.",
                "en": "Focus hides everything but the page."
          },
          {
                "ar": "(الطباعة السريعة) بتطبع بالإعدادات المحفوظة.",
                "en": "Quick Print uses the saved settings."
          },
          {
                "ar": "(إعدادات الطابعة) بتتحفظ مع المستند.",
                "en": "Printer settings are saved with the document."
          },
          {
                "ar": "(صفحات محددة) في الطباعة بتكتب 2,5,7-9.",
                "en": "Print specific pages by typing 2,5,7-9."
          },
          {
                "ar": "(طباعة الوجهين يدوياً) بطلب منك تقلب الورق.",
                "en": "Manual duplex asks you to turn the paper over."
          },
          {
                "ar": "(معاينة) قبل الطباعة بتوفر الورق والحبر.",
                "en": "Previewing before printing saves paper and ink."
          },
          {
                "ar": "(التدقيق) قبل الطباعة بيمسك الأخطاء الواضحة.",
                "en": "Proofing before printing catches the obvious mistakes."
          },
          {
                "ar": "(المراجعة) من شخص تاني بتكشف اللي إنت مش شايفه.",
                "en": "A second reader sees what you no longer can."
          },
          {
                "ar": "(الحفظ التلقائي) بيمنع الفقد لو الكهرباء قطعت.",
                "en": "AutoSave prevents loss when the power goes."
          },
          {
                "ar": "(الاسترداد) بيلاقي نسخة لو البرنامج قفل فجأة.",
                "en": "Recovery finds a copy when the program closes suddenly."
          },
          {
                "ar": "(النسخ الاحتياطي) على OneDrive بيحمي من تلف الجهاز.",
                "en": "A copy on OneDrive protects against a broken machine."
          },
          {
                "ar": "(الإصدارات) بتوريك كل حفظ، وبتقدر ترجّع أي واحد.",
                "en": "Version history lists every save and restores any of them."
          },
          {
                "ar": "(التعاون) في الوقت الحقيقي محتاج حفظ على OneDrive.",
                "en": "Real-time co-authoring needs the file saved on OneDrive."
          },
          {
                "ar": "(التعليقات) في الوقت الحقيقي بتظهر للكل.",
                "en": "Comments appear for everyone in real time."
          },
          {
                "ar": "(تتبع التغييرات) بيتحفظ مع الملف وبيبان لأي حد يفتحه.",
                "en": "Track Changes is saved in the file and shows for anyone who opens it."
          },
          {
                "ar": "(قبول الكل) قبل الإرسال للعميل، وإلا هيشوف التعديلات.",
                "en": "Accept all changes before sending, or the reader sees the edits."
          },
          {
                "ar": "(مقارنة) بتحفظ نسخة تالتة، فخد بالك من اسم الملف.",
                "en": "Compare saves a third file, so watch the file name."
          },
          {
                "ar": "(دمج) بينسخ التعديلات في نسخة واحدة.",
                "en": "Combine merges the edits into one copy."
          },
          {
                "ar": "(المراجعة النهائية) بتمسح التعليقات والتغييرات المتتبعة.",
                "en": "A final review clears comments and tracked changes."
          },
          {
                "ar": "(الأخطاء الشائعة) في المستندات العربية: الاتجاه، والتشكيل، والأرقام.",
                "en": "Common Arabic document faults: direction, diacritics and digits."
          },
          {
                "ar": "(الكشيدة) مش مدعومة في كل الخطوط، فاختبر الشكل قبل الطباعة.",
                "en": "Kashida is unsupported in some fonts, so check the look before printing."
          },
          {
                "ar": "(المسافات) الزيادة بين الكلمات بتبان في المحاذاة من الناحيتين.",
                "en": "Extra word spacing shows in justified text."
          },
          {
                "ar": "(الترقيم) في القوائم العربية بيبدأ من اليمين لو الاتجاه صح.",
                "en": "Numbering in Arabic lists starts from the right when the direction is right."
          },
          {
                "ar": "(الجدول) العربي بيعكس ترتيب الأعمدة لو المستند من اليمين للشمال.",
                "en": "An Arabic table reverses the column order when the document runs right to left."
          },
          {
                "ar": "(الترويسة) العربية بتتظبط من (إدراج) زي أي لغة.",
                "en": "An Arabic header is set from Insert like any other."
          },
          {
                "ar": "(الخط) العربي بيحتاج مسافة أكبر بين السطور للقراءة.",
                "en": "Arabic text needs more line spacing to read well."
          },
          {
                "ar": "(الحجم) 14 للعربي أنسب من 12 في الطباعة.",
                "en": "Fourteen point suits Arabic better than twelve in print."
          },
          {
                "ar": "(الطباعة) العربية على ورق A4 بتوفر مساحة أكبر للهوامش.",
                "en": "Arabic on A4 leaves more room at the margins."
          },
          {
                "ar": "(الملفات) المختلطة عربي وإنجليزي بتحتاج ضبط الاتجاه لكل فقرة.",
                "en": "Mixed Arabic and English needs the direction set per paragraph."
          },
          {
                "ar": "(الأقواس) والأرقام في النص المختلط بتتقلب، وضبط الاتجاه بيحلها.",
                "en": "Brackets and digits flip in mixed text, and setting the direction fixes it."
          },
          {
                "ar": "(الفاصلة) العربية «،» بتتكتب من الكيبورد العربي.",
                "en": "The Arabic comma is typed from the Arabic keyboard."
          },
          {
                "ar": "(الفاصلة المنقوطة) «؛» كذلك من الكيبورد العربي.",
                "en": "The Arabic semicolon comes from the Arabic keyboard too."
          },
          {
                "ar": "(علامة الاستفهام) «؟» بتتقلب لو الاتجاه غلط.",
                "en": "The Arabic question mark flips when the direction is wrong."
          },
          {
                "ar": "(التاريخ) في المستند العربي بيتكتب بالشكل المتعارف عليه في المركز.",
                "en": "Dates in an Arabic document follow the centre's usual form."
          },
          {
                "ar": "(الترقيم) الهندي والعربي بيختار من إعدادات الخط.",
                "en": "Hindi and Arabic digits are chosen in the font settings."
          },
          {
                "ar": "(الأرقام) في الجداول لازم تكون بنفس الشكل في العمود كله.",
                "en": "Digits in a table should be the same form down the whole column."
          },
          {
                "ar": "(الخط) Arial وTahoma بيشتغلوا عربي وإنجليزي في نفس السطر.",
                "en": "Arial and Tahoma handle Arabic and English on the same line."
          },
          {
                "ar": "(الخطوط) المزخرفة العربية بتبان حلوة في العنوان وصعبة في النص.",
                "en": "Decorative Arabic faces suit a heading and fight the body text."
          },
          {
                "ar": "(الطباعة) بالأبيض والأسود بتحتاج تباين أعلى في الخط.",
                "en": "Black and white printing needs stronger contrast in the type."
          },
          {
                "ar": "(الفهرس) العربي بيتظبط من (مراجع) زي الإنجليزي.",
                "en": "An Arabic contents page is set from References like an English one."
          },
          {
                "ar": "(الحواشي) العربية بتظهر من اليمين لو الاتجاه مضبوط.",
                "en": "Arabic footnotes sit on the right when the direction is right."
          },
          {
                "ar": "(التدقيق) العربي بيحتاج اللغة مضبوطة لكل جزء.",
                "en": "Arabic proofing needs the language set for each run."
          },
          {
                "ar": "(الملف) النهائي بيتحفظ بصيغة PDF قبل التسليم عشان الشكل.",
                "en": "The final file is saved as PDF before handover so the look holds."
          },
          {
                "ar": "(النسخة) الورقية بتتطبع وتتراجع بالإيد قبل التسليم.",
                "en": "The paper copy is printed and checked by hand before handover."
          },
          {
                "ar": "(النسخة) الرقمية بتتبعت بالبريد مع اسم واضح.",
                "en": "The digital copy is sent with a clear file name."
          },
          {
                "ar": "(اسم الملف) فيه التاريخ والموضوع، وده بيوفر وقت البحث.",
                "en": "The file name carries the date and the subject, which saves search time."
          },
          {
                "ar": "(المجلد) المنظم بيسهل الرجوع للملفات القديمة.",
                "en": "An organised folder makes old files easy to find."
          },
          {
                "ar": "(النسخ) المتعددة بتحتاج تسمية واضحة وإلا هتتلخبط.",
                "en": "Several copies need clear naming or they get confused."
          },
          {
                "ar": "(المراجعة) النهائية على الورق بتكشف أخطاء الشاشة.",
                "en": "A final paper read catches what the screen hides."
          },
          {
                "ar": "(التسليم) بيشمل الملف الأصلي والـ PDF مع بعض.",
                "en": "Handover includes the source file and the PDF together."
          }
    ],
    centre: [
          {
                "ar": "(السيرة الذاتية) بتبدأ بقالب بسيط وبعنوان واضح للاسم.",
                "en": "A CV starts from a simple template with the name as the clear title."
          },
          {
                "ar": "(السيرة) بتبقى صفحة أو اتنين للخريج الجديد.",
                "en": "A new graduate's CV runs to one or two pages."
          },
          {
                "ar": "(السيرة) بتستخدم عنوان لكل قسم: التعليم، الخبرة، المهارات.",
                "en": "A CV gives each section a heading: education, experience, skills."
          },
          {
                "ar": "(الخط) في السيرة واضح زي Calibri أو Arial بحجم 11 أو 12.",
                "en": "CV type is clear, such as Calibri or Arial at 11 or 12 point."
          },
          {
                "ar": "(التنسيق) الموحد أهم من الزخرفة في السيرة.",
                "en": "Consistent formatting matters more than decoration on a CV."
          },
          {
                "ar": "(التاريخ) في السيرة بيتكتب بالشكل المتعارف عليه في البلد.",
                "en": "Dates on a CV follow the local convention."
          },
          {
                "ar": "(الصورة) مش مطلوبة في كل بلد، فاسأل قبل ما تحطها.",
                "en": "A photo is not wanted everywhere, so ask before adding one."
          },
          {
                "ar": "(البيانات) في السيرة بتتراجع قبل الإرسال، وخصوصاً رقم التليفون.",
                "en": "CV details get checked before sending, especially the phone number."
          },
          {
                "ar": "(الحفظ) بصيغة PDF بيحمي التنسيق عند الإرسال.",
                "en": "Saving as PDF protects the layout when you send it."
          },
          {
                "ar": "(الخطاب) بيبدأ بالتاريخ ثم اسم الجهة ثم التحية.",
                "en": "A letter opens with the date, then the recipient, then the greeting."
          },
          {
                "ar": "(الخطاب) بينتهي بالتوقيع والاسم وبيانات التواصل.",
                "en": "A letter closes with the signature, the name and the contact details."
          },
          {
                "ar": "(الخطاب) الرسمي بيستخدم لغة واضحة من غير عامية.",
                "en": "A formal letter uses clear language without slang."
          },
          {
                "ar": "(هوامش) الخطاب 2.5 سم تقريباً من كل ناحية.",
                "en": "Letter margins run about 2.5 cm on every side."
          },
          {
                "ar": "(الخطاب) في صفحة واحدة بيفضل أوضح، ولو طال قسمه لعناوين.",
                "en": "A one-page letter reads best; a longer one needs headings."
          },
          {
                "ar": "(التقرير) بيبدأ بملخص ثم التفاصيل ثم التوصيات.",
                "en": "A report opens with a summary, then the detail, then the recommendations."
          },
          {
                "ar": "(التقرير) بيستخدم عناوين مرقمة عشان الفهرس يشتغل.",
                "en": "A report numbers its headings so the contents page works."
          },
          {
                "ar": "(التقرير) بيحتاج جدول محتويات لو أكتر من خمس صفحات.",
                "en": "A report needs a contents page past five pages."
          },
          {
                "ar": "(التقرير) بيوثق مصادره في الآخر.",
                "en": "A report lists its sources at the end."
          },
          {
                "ar": "(التقرير) بيستخدم جداول للأرقام مش فقرات.",
                "en": "A report puts figures in tables, not paragraphs."
          },
          {
                "ar": "(الشهادة) بتتعمل بقالب فيه مكان للاسم والتاريخ والتوقيع.",
                "en": "A certificate uses a template with room for the name, the date and the signature."
          },
          {
                "ar": "(الشهادة) بتحتاج دمج مراسلات لو الأسماء كتير.",
                "en": "Many certificates need mail merge."
          },
          {
                "ar": "(الشهادة) بتتحفظ نسخة لكل اسم لو هتتبعت لوحدها.",
                "en": "Save one copy per name when each is sent separately."
          },
          {
                "ar": "(الاستمارة) بتتعمل بجدول بحدود واضحة وخانات واسعة.",
                "en": "A form is built on a table with clear borders and wide boxes."
          },
          {
                "ar": "(الاستمارة) بتتحمي عشان محدش يعدل الأسئلة.",
                "en": "A form is protected so nobody edits the questions."
          },
          {
                "ar": "(الاستمارة) على الورق بتحتاج مسافات كافية للكتابة بالإيد.",
                "en": "A paper form needs enough space to write by hand."
          },
          {
                "ar": "(الملف) اللي بيقفل لوحده بيسأل عن الاسترداد في المرة الجاية.",
                "en": "A file that closes itself offers recovery next time."
          },
          {
                "ar": "(الملف) البطيء بيبقى فيه صور كبيرة أو مراجعات كتير.",
                "en": "A slow file usually holds big pictures or too many tracked changes."
          },
          {
                "ar": "(الملف) اللي مش بيفتح ممكن يتصلح بـ (فتح وإصلاح).",
                "en": "A file that will not open can often be repaired with Open and Repair."
          },
          {
                "ar": "(الخطوط) الناقصة بتظهر بخط تاني، وده بيغير الشكل.",
                "en": "Missing fonts fall back to another face, which changes the look."
          },
          {
                "ar": "(الطباعة) بتطلع صفحات زيادة لو فيه فواصل أقسام كتير.",
                "en": "Extra blank pages come from too many section breaks."
          },
          {
                "ar": "(الطباعة) الغلط في مقاس الورق بيقطع الهوامش.",
                "en": "The wrong paper size cuts the margins."
          },
          {
                "ar": "(الطباعة) على A4 من ملف Letter بتغير تقسيم الصفحات.",
                "en": "Printing a Letter file on A4 changes the page breaks."
          },
          {
                "ar": "(التعاون) بيحتاج حفظ على OneDrive أو SharePoint.",
                "en": "Collaboration needs the file saved on OneDrive or SharePoint."
          },
          {
                "ar": "(التعليقات) في الوقت الحقيقي بتظهر للكل فوراً.",
                "en": "Comments appear for everyone at once in real-time editing."
          },
          {
                "ar": "(التعديل) المتزامن بيحصل من غير تعارض لو الملف على السحابة.",
                "en": "Simultaneous editing works without conflict on a cloud file."
          },
          {
                "ar": "(النسخة) المحلية بتعمل تعارض لو اتعدلت في نفس الوقت.",
                "en": "A local copy creates a conflict when edited at the same time."
          },
          {
                "ar": "(التعارض) بيتحل باختيار نسخة، والأفضل تتفقوا على توزيع الأجزاء.",
                "en": "A conflict is resolved by picking a copy; agreeing who edits what is better."
          },
          {
                "ar": "(المراجعة) بتتم على نسخة واحدة معتمدة.",
                "en": "Review happens on one agreed copy."
          },
          {
                "ar": "(التعليمات) للقارئ بتتكتب في تعليق على الفقرة نفسها.",
                "en": "Instructions for the reader go in a comment on that paragraph."
          },
          {
                "ar": "(الأنماط) بتوفر وقت في المستندات الطويلة.",
                "en": "Styles save time in long documents."
          },
          {
                "ar": "(العنوان) بمستوى واحد بيتكرر في الفهرس وفي شريط التنقل.",
                "en": "One heading level feeds both the contents page and the navigation pane."
          },
          {
                "ar": "(الفقرة) الجديدة بتاخد نمط اللي قبلها افتراضياً.",
                "en": "A new paragraph takes the previous paragraph's style by default."
          },
          {
                "ar": "(الفهرس) بيعتمد على الأنماط، فالتنسيق اليدوي مش هيتقرا.",
                "en": "The contents page reads styles, so hand formatting is invisible to it."
          },
          {
                "ar": "(العنوان) اليدوي مش بيظهر في الفهرس، وده سبب شائع لفهرس ناقص.",
                "en": "A hand-formatted title does not appear in the contents, a common reason it comes out short."
          },
          {
                "ar": "(الأقسام) بتسمح بترقيم وهوامش مختلفة لكل جزء.",
                "en": "Sections allow different numbering and margins per part."
          },
          {
                "ar": "(رأس الصفحة) لكل قسم بيتظبط لوحده.",
                "en": "Each section's header is set separately."
          },
          {
                "ar": "(ربط بالحقل السابق) في الترويسة بيمنع الاتصال بالقسم اللي قبله.",
                "en": "Link to Previous in a header detaches it from the section before."
          },
          {
                "ar": "(الترقيم) في الأقسام بيتابع أو يبدأ من جديد حسب الاختيار.",
                "en": "Numbering across sections continues or restarts by your choice."
          },
          {
                "ar": "(الغلاف) من غير ترقيم بيحتاج قسم منفصل.",
                "en": "A cover without a page number needs its own section."
          },
          {
                "ar": "(المستند) الطويل بيتوثق بشيت غلاف وفهرس ومقدمة.",
                "en": "A long document gets a cover, a contents page and an introduction."
          },
          {
                "ar": "(المستند) الطويل بيتراجع على مراحل مش مرة واحدة.",
                "en": "A long document is reviewed in stages, not all at once."
          },
          {
                "ar": "(النسخ) بين المراجعين بتتسمى بوضوح.",
                "en": "Copies between reviewers are named clearly."
          },
          {
                "ar": "(التغييرات) المتتبعة بتتقبل أو تترفض قبل النشر.",
                "en": "Tracked changes are accepted or rejected before publishing."
          },
          {
                "ar": "(الحقول) زي اسم الملف والتاريخ بتتحدث تلقائي.",
                "en": "Fields such as the file name and the date update themselves."
          },
          {
                "ar": "(الحقل) بيتحدث عند الطباعة لو الخيار مفعّل.",
                "en": "A field updates when printing if the option is on."
          },
          {
                "ar": "(الفهرس) بيتحدث قبل الطباعة دايماً.",
                "en": "The contents page is updated before printing, always."
          },
          {
                "ar": "(الطباعة) النهائية بتتراجع صفحة صفحة في المعاينة.",
                "en": "The final print is checked page by page in preview."
          },
          {
                "ar": "(النسخة) المطبوعة بتتراجع بالإيد قبل التوقيع.",
                "en": "The printed copy is checked by hand before signing."
          },
          {
                "ar": "(التوقيع) في المستندات الرسمية بيتحط في المكان المخصص.",
                "en": "A signature on an official document goes in its place."
          },
          {
                "ar": "(الختم) بيتحط من غير ما يغطي النص.",
                "en": "A stamp goes on without covering the text."
          },
          {
                "ar": "(المستند) بيتحفظ بصيغة PDF بعد التوقيع عشان ميتعدلش.",
                "en": "After signing, the document is saved as PDF so it cannot change."
          },
          {
                "ar": "(الاسم) على الملف بيوصف المحتوى والتاريخ.",
                "en": "The file name describes the content and the date."
          },
          {
                "ar": "(المجلد) بيتقسم بالمشروع أو السنة.",
                "en": "Folders split by project or year."
          },
          {
                "ar": "(النسخة) الاحتياطية على السحابة بتنجي من تلف الجهاز.",
                "en": "A cloud copy survives a broken machine."
          },
          {
                "ar": "(الطباعة) المزدوجة بتوفر الورق في المستندات الطويلة.",
                "en": "Duplex printing saves paper on long documents."
          },
          {
                "ar": "(الطابعة) المشتركة بتحتاج طابور، فاطبع في وقت هادي.",
                "en": "A shared printer needs a queue, so print when it is quiet."
          },
          {
                "ar": "(الحبر) بيجف لو الطابعة مشتغلتش فترة، فاطبع صفحة اختبار.",
                "en": "Ink dries when a printer sits idle, so print a test page."
          },
          {
                "ar": "(المستند) المسحوب بالسكانر بيتحول لـ PDF قابل للبحث.",
                "en": "A scanned document becomes a searchable PDF."
          },
          {
                "ar": "(الصور) في المستند بتتقص قبل الحجم عشان متتشوهش.",
                "en": "Pictures are cropped before resizing so they do not distort."
          },
          {
                "ar": "(الجدول) الواسع بيتقسم أو بيتحول لأفقي.",
                "en": "A wide table is split or the page goes landscape."
          },
          {
                "ar": "(الجدول) الطويل بيتكرر عنوانه في كل صفحة.",
                "en": "A long table repeats its header on every page."
          },
          {
                "ar": "(الجدول) بيتظبط عرض الأعمدة بالتساوي قبل الطباعة.",
                "en": "Column widths are evened out before printing a table."
          },
          {
                "ar": "(الرسم) في المستند بيحتاج تسمية ومصدر.",
                "en": "A figure in a document needs a caption and a source."
          },
          {
                "ar": "(التسمية) بتتحط تحت الصورة أو الجدول.",
                "en": "The caption goes under the picture or the table."
          },
          {
                "ar": "(المراجع) بتترتب أبجدياً أو بالظهور حسب المطلوب.",
                "en": "References are ordered alphabetically or by appearance, as required."
          },
          {
                "ar": "(الاقتباس) المباشر بيتحط بين علامتي تنصيص وبيوثق.",
                "en": "A direct quotation takes quotation marks and a citation."
          },
          {
                "ar": "(السرقة الأدبية) بتتجنب بالتوثيق الكامل.",
                "en": "Plagiarism is avoided by citing fully."
          },
          {
                "ar": "(الملخص) بيتكتب في الآخر وبيتحط في الأول.",
                "en": "A summary is written last and placed first."
          },
          {
                "ar": "(المقدمة) بتشرح الغرض من المستند.",
                "en": "An introduction explains what the document is for."
          },
          {
                "ar": "(الخاتمة) بتلخص النتائج والتوصيات.",
                "en": "A conclusion sums up the findings and the recommendations."
          },
          {
                "ar": "(العنوان) بيوصف المحتوى في سطر واحد.",
                "en": "The title describes the content in one line."
          },
          {
                "ar": "(الصياغة) البسيطة بتتوصل أسرع من الطويلة.",
                "en": "Plain wording lands faster than long sentences."
          },
          {
                "ar": "(الجملة) القصيرة أسهل في القراءة من الطويلة.",
                "en": "Short sentences read easier than long ones."
          },
          {
                "ar": "(الفعل) المبني للمعلوم أوضح من المبني للمجهول.",
                "en": "An active verb reads clearer than a passive one."
          },
          {
                "ar": "(المصطلح) الواحد بيتكرر بنفس الشكل في المستند كله.",
                "en": "One term keeps one form through the document."
          },
          {
                "ar": "(التاريخ) بيتكتب بشكل واحد في المستند كله.",
                "en": "The date takes one form across the document."
          },
          {
                "ar": "(الاختصارات) بتتعرف أول مرة تظهر.",
                "en": "An abbreviation is defined the first time it appears."
          },
          {
                "ar": "(الفقرة) بتبدأ بجملة موضوعية توضح فكرتها.",
                "en": "A paragraph opens with a topic sentence."
          },
          {
                "ar": "(الفقرة) الواحدة لفكرة واحدة.",
                "en": "One paragraph, one idea."
          },
          {
                "ar": "(المسافات) بين الفقرات أوضح من المسافة البادئة.",
                "en": "Space between paragraphs reads cleaner than an indent."
          },
          {
                "ar": "(العنوان) مش بيتنقط في آخره.",
                "en": "A heading does not end with a full stop."
          },
          {
                "ar": "(الفاصلة) العربية «،» بتفصل الجمل القصيرة.",
                "en": "The Arabic comma separates short clauses."
          },
          {
                "ar": "(الفاصلة المنقوطة) «؛» بتفصل جملتين مرتبطتين.",
                "en": "The Arabic semicolon joins two related clauses."
          },
          {
                "ar": "(التشكيل) بيستخدم للتوضيح في الكلمات الملتبسة بس.",
                "en": "Diacritics are used to clarify ambiguous words only."
          },
          {
                "ar": "(المراجعة) اللغوية قبل التسليم بتكشف الأخطاء الصغيرة.",
                "en": "A language check before handover catches the small slips."
          },
          {
                "ar": "(القراءة) بصوت عالي بتكشف الجمل المتكسرة.",
                "en": "Reading aloud exposes broken sentences."
          },
          {
                "ar": "(القارئ) التاني بيكشف اللي إنت متعوده.",
                "en": "A second reader catches what you have stopped seeing."
          },
          {
                "ar": "(التسليم) بيشمل الملف الأصلي والـ PDF.",
                "en": "Handover includes the source file and the PDF."
          },
          {
                "ar": "(الاسم) على الملف بيسهل الرجوع له.",
                "en": "A clear file name makes it findable later."
          },
          {
                "ar": "(المستند) النهائي بيتأرشف في مجلد السنة.",
                "en": "The final document is archived in the year's folder."
          },
          {
                "ar": "(التعليقات) بتتشال قبل التسليم النهائي.",
                "en": "Comments come out before the final handover."
          },
          {
                "ar": "(التغييرات) المتتبعة بتتقبل قبل الطباعة.",
                "en": "Tracked changes are accepted before printing."
          },
          {
                "ar": "(الحفظ) المتكرر بيحمي من الفقد.",
                "en": "Saving often protects against loss."
          },
          {
                "ar": "(النسخة) الاحتياطية ضرورية قبل أي تعديل كبير.",
                "en": "A backup is essential before a big edit."
          },
          {
                "ar": "(المجلد) المنظم بيسهل الشغل الجماعي.",
                "en": "An organised folder makes shared work easier."
          },
          {
                "ar": "(الصلاحيات) بتتظبط حسب الدور مش حسب الشخص.",
                "en": "Permissions follow the role, not the person."
          },
          {
                "ar": "(المشاركة) برابط بتحدد صلاحية القراءة أو التعديل.",
                "en": "Sharing by link sets read or edit permission."
          },
          {
                "ar": "(الرابط) اللي بيسمح بالتعديل بيتشال بعد انتهاء المراجعة.",
                "en": "An edit link is withdrawn once the review ends."
          },
          {
                "ar": "(النسخة) المشتركة بتتقفل بعد الاعتماد.",
                "en": "The shared copy is locked once it is approved."
          },
          {
                "ar": "(الاعتماد) بيتوثق في سجل أو بريد.",
                "en": "Approval is recorded in a log or an email."
          },
          {
                "ar": "(التغيير) بعد الاعتماد بيحتاج اعتماد جديد.",
                "en": "A change after approval needs approval again."
          },
          {
                "ar": "(السجل) بيسهل تتبع مين وافق وامتى.",
                "en": "The log shows who approved and when."
          },
          {
                "ar": "(الأرشفة) بتحفظ الملفات القديمة من الضياع.",
                "en": "Archiving keeps old files from being lost."
          },
          {
                "ar": "(الاحتفاظ) بالبيانات له مدة حسب سياسة المركز.",
                "en": "Data retention follows the centre's policy."
          },
          {
                "ar": "(الخصوصية) في بيانات الطلاب مهمة وبتتحمي.",
                "en": "Student data is private and is protected."
          },
          {
                "ar": "(المشاركة) الخارجية بتحتاج موافقة.",
                "en": "Sharing outside needs approval."
          },
          {
                "ar": "(الوقت) المخصص للمراجعة جزء من الخطة.",
                "en": "Review time is part of the plan."
          },
          {
                "ar": "(التسليم) قبل الميعاد بيدي مساحة للمراجعة.",
                "en": "Delivering early leaves room for review."
          },
          {
                "ar": "(الملف) اللي اتسلم بيتوثق في سجل التسليم.",
                "en": "A delivered file is recorded in the handover log."
          },
          {
                "ar": "(الملاحظات) من العميل بتتوثق وبتتنفذ.",
                "en": "The client's notes are recorded and acted on."
          },
          {
                "ar": "(النسخة) اللي بتتسلم هي اللي اتراجعت.",
                "en": "The copy delivered is the one that was checked."
          },
          {
                "ar": "(الختم) والتوقيع بيتحطوا في الآخر.",
                "en": "Stamp and signature go on last."
          },
          {
                "ar": "(المسح) الضوئي بعد التوقيع بيحفظ نسخة رقمية موقعة.",
                "en": "Scanning after signing keeps a signed digital copy."
          },
          {
                "ar": "(النسخ) الاحتياطية بتتراجع كل شهر.",
                "en": "Backups are checked monthly."
          },
          {
                "ar": "(التوثيق) بيسهل الشغل لو الشخص مش موجود.",
                "en": "Documentation keeps work moving when a person is away."
          },
          {
                "ar": "(الإجراءات) المكتوبة بتوفر وقت التدريب.",
                "en": "Written steps save training time."
          },
          {
                "ar": "(القوالب) الجاهزة بتسرّع الشغل المتكرر.",
                "en": "Ready templates speed up repeated work."
          },
          {
                "ar": "(القالب) بيتحدث لما الإجراء يتغير.",
                "en": "The template is updated when the process changes."
          },
          {
                "ar": "(المراجعة) المزدوجة بتقلل الأخطاء في المستندات الرسمية.",
                "en": "A double review cuts errors in official documents."
          },
          {
                "ar": "(الملف) بيتفتح على جهاز تاني للتأكد من الخطوط.",
                "en": "The file is opened on another machine to check the fonts."
          },
          {
                "ar": "(الطباعة) التجريبية بتكشف مشاكل التنسيق قبل الطباعة الكبيرة.",
                "en": "A trial print exposes layout problems before a big run."
          },
          {
                "ar": "(الورق) المستعمل بيتحط في السلة المخصصة.",
                "en": "Used paper goes in the right bin."
          },
          {
                "ar": "(الملفات) القديمة بتتنقل لأرشيف بعد السنة.",
                "en": "Old files move to the archive after the year."
          }
    ],
    handover: [
          {
                "ar": "(المستند) بيتحفظ باسم واضح قبل أول تعديل كبير.",
                "en": "Save under a clear name before the first big edit."
          },
          {
                "ar": "(النسخة) التجريبية بتتميز بكلمة مسودة في الاسم.",
                "en": "A trial copy carries the word draft in its name."
          },
          {
                "ar": "(المراجعة) بتتم على نسخة واحدة مش على كذا نسخة متفرقة.",
                "en": "Review happens on one copy, not several scattered ones."
          },
          {
                "ar": "(الملاحظات) المكتوبة في التعليقات بتتقفل لما تتنفذ.",
                "en": "A note in a comment is resolved once it is done."
          },
          {
                "ar": "(التغيير) الكبير بيتوثق في سجل مع السبب.",
                "en": "A big change is logged with its reason."
          },
          {
                "ar": "(الملف) اللي فيه صور كتير بيتحفظ مضغوط قبل الإرسال.",
                "en": "A file with many pictures is compressed before sending."
          },
          {
                "ar": "(الخط) الافتراضي للمركز بيتظبط في القالب مش في كل مستند.",
                "en": "The centre's default type is set in the template, not per document."
          },
          {
                "ar": "(الترويسة) فيها اسم المركز ورقم الهاتف.",
                "en": "The header carries the centre's name and phone number."
          },
          {
                "ar": "(التذييل) فيه رقم الصفحة والتاريخ.",
                "en": "The footer carries the page number and the date."
          },
          {
                "ar": "(الغلاف) فيه عنوان المستند واسم صاحبه والتاريخ.",
                "en": "The cover carries the title, its owner and the date."
          },
          {
                "ar": "(الفهرس) بيتولد من العناوين ومش بيتكتب بالإيد.",
                "en": "The contents page is generated from the headings, not typed."
          },
          {
                "ar": "(الأرقام) في المستند بتتظبط بتنسيق واحد.",
                "en": "Figures in a document use one format."
          },
          {
                "ar": "(الوحدات) بتتكتب في العنوان أو جنب الرقم.",
                "en": "Units go in the header or beside the number."
          },
          {
                "ar": "(المصدر) تحت الجدول أو الرسم.",
                "en": "The source goes under the table or figure."
          },
          {
                "ar": "(الملاحظات) السفلية بترقّم تلقائي وبتتحدث لوحدها.",
                "en": "Footnotes number and update themselves."
          },
          {
                "ar": "(الاختصار) بيتعرف أول مرة وبيتستخدم بعده.",
                "en": "An abbreviation is defined once and used after that."
          },
          {
                "ar": "(الملف) النهائي بيتصدّر PDF وبيتبعت مع الأصلي.",
                "en": "The final file is exported to PDF and sent with the source."
          },
          {
                "ar": "(الاسم) على الملف بيتطابق مع السجل.",
                "en": "The file name matches the log."
          },
          {
                "ar": "(الأرشفة) بتحفظ نسخة في مجلد السنة.",
                "en": "Archiving keeps a copy in the year's folder."
          },
          {
                "ar": "(المراجعة) الأخيرة بتتم بعد الطباعة التجريبية.",
                "en": "The last review comes after the trial print."
          }
    ]
  },
  excel: {
      "shortcuts": [
          {
              "ar": "Ctrl+N يفتح مصنف جديد.",
              "en": "Ctrl+N opens a new workbook."
          },
          {
              "ar": "Ctrl+O يفتح ملف موجود.",
              "en": "Ctrl+O opens an existing file."
          },
          {
              "ar": "Ctrl+S يحفظ، وF12 يفتح (حفظ باسم).",
              "en": "Ctrl+S saves, and F12 opens Save As."
          },
          {
              "ar": "Ctrl+P يفتح الطباعة مع المعاينة.",
              "en": "Ctrl+P opens print with preview."
          },
          {
              "ar": "Ctrl+Z يرجّع آخر خطوة، وCtrl+Y يرجّعها تاني.",
              "en": "Ctrl+Z undoes the last step, and Ctrl+Y redoes it."
          },
          {
              "ar": "Ctrl+C وCtrl+V ينسخوا ويلزقوا، وCtrl+X يقص.",
              "en": "Ctrl+C and Ctrl+V copy and paste, and Ctrl+X cuts."
          },
          {
              "ar": "Ctrl+Alt+V يفتح (لصق خاص) واختيار (قيم) بيلزق الأرقام من غير المعادلات.",
              "en": "Ctrl+Alt+V opens Paste Special, and Values pastes the numbers without the formulas."
          },
          {
              "ar": "Ctrl+F يفتح البحث، وCtrl+H الاستبدال.",
              "en": "Ctrl+F opens Find, and Ctrl+H Replace."
          },
          {
              "ar": "Ctrl+G أو F5 يفتح (الانتقال إلى) للوصول لخلية أو نطاق.",
              "en": "Ctrl+G or F5 opens Go To for a cell or a range."
          },
          {
              "ar": "Ctrl+A يحدد المنطقة الحالية، ومرة تانية يحدد الشيت كله.",
              "en": "Ctrl+A selects the current region, and a second press selects the whole sheet."
          },
          {
              "ar": "Ctrl+Space يحدد العمود كله، وShift+Space الصف كله.",
              "en": "Ctrl+Space selects the whole column, and Shift+Space the whole row."
          },
          {
              "ar": "Ctrl+Shift+* يحدد المنطقة المتصلة حوالين الخلية.",
              "en": "Ctrl+Shift+* selects the region around the active cell."
          },
          {
              "ar": "Ctrl+Home بيروح للخلية A1، وCtrl+End لآخر خلية مستخدمة.",
              "en": "Ctrl+Home goes to A1, and Ctrl+End to the last used cell."
          },
          {
              "ar": "Ctrl+السهم بينط لآخر خلية فيها بيانات في الاتجاه ده.",
              "en": "Ctrl+Arrow jumps to the last cell with data in that direction."
          },
          {
              "ar": "Ctrl+Shift+السهم بيحدد لحد آخر البيانات في الاتجاه.",
              "en": "Ctrl+Shift+Arrow selects to the end of the data in that direction."
          },
          {
              "ar": "Alt+= بيحط معادلة جمع تلقائي تحت أو جنب الأرقام المحددة.",
              "en": "Alt+= inserts AutoSum below or beside the selected numbers."
          },
          {
              "ar": "F2 يفتح الخلية للتعديل من غير ما تمسحها.",
              "en": "F2 opens the cell for editing without clearing it."
          },
          {
              "ar": "F4 بعد تحديد مرجع بيلف بين $A$1 وA$1 و$A1 وA1.",
              "en": "F4 after selecting a reference cycles between $A$1, A$1, $A1 and A1."
          },
          {
              "ar": "F4 لو مش في معادلة بيكرر آخر أمر عملته.",
              "en": "F4 outside a formula repeats the last action."
          },
          {
              "ar": "Ctrl+1 يفتح (تنسيق الخلايا).",
              "en": "Ctrl+1 opens Format Cells."
          },
          {
              "ar": "Ctrl+B عريض، وCtrl+I مائل، وCtrl+U تحته خط.",
              "en": "Ctrl+B bold, Ctrl+I italic, and Ctrl+U underline."
          },
          {
              "ar": "Ctrl+Shift+1 بيحول لأرقام بفاصلتين عشريتين.",
              "en": "Ctrl+Shift+1 formats as a number with two decimals."
          },
          {
              "ar": "Ctrl+Shift+4 بيحول لعملة، وCtrl+Shift+5 لنسبة مئوية.",
              "en": "Ctrl+Shift+4 formats as currency, and Ctrl+Shift+5 as a percentage."
          },
          {
              "ar": "Ctrl+Shift+3 بيحول لتاريخ، وCtrl+Shift+2 للوقت.",
              "en": "Ctrl+Shift+3 formats as a date, and Ctrl+Shift+2 as time."
          },
          {
              "ar": "Ctrl+; بيحط تاريخ النهاردة كقيمة ثابتة، وCtrl+Shift+; الوقت.",
              "en": "Ctrl+; inserts today's date as a fixed value, and Ctrl+Shift+; the time."
          },
          {
              "ar": "Ctrl+D بيملا لتحت من الخلية اللي فوق.",
              "en": "Ctrl+D fills down from the cell above."
          },
          {
              "ar": "Ctrl+R بيملا لليمين من الخلية اللي على الشمال.",
              "en": "Ctrl+R fills right from the cell to the left."
          },
          {
              "ar": "Ctrl+E بيشغّل (التعبئة السريعة) اللي بتتعلم النمط من الأمثلة.",
              "en": "Ctrl+E runs Flash Fill, which learns the pattern from your examples."
          },
          {
              "ar": "Ctrl+T بيحول النطاق لجدول.",
              "en": "Ctrl+T turns the range into a table."
          },
          {
              "ar": "Ctrl+Shift+L بيشغّل أو يقفل الفلتر.",
              "en": "Ctrl+Shift+L turns the filter on or off."
          },
          {
              "ar": "Alt+السهم لتحت بيفتح قائمة الفلتر في عنوان العمود.",
              "en": "Alt+Down opens the filter list on a column header."
          },
          {
              "ar": "Alt+Enter بينزل سطر جديد جوه نفس الخلية.",
              "en": "Alt+Enter starts a new line inside the same cell."
          },
          {
              "ar": "Ctrl+Enter بيكتب نفس القيمة في كل الخلايا المحددة مرة واحدة.",
              "en": "Ctrl+Enter enters the same value in every selected cell at once."
          },
          {
              "ar": "Shift+F11 بيضيف شيت جديد.",
              "en": "Shift+F11 adds a new sheet."
          },
          {
              "ar": "Ctrl+PageDown وCtrl+PageUp بينقلوا بين الشيتات.",
              "en": "Ctrl+PageDown and Ctrl+PageUp move between sheets."
          },
          {
              "ar": "Ctrl+Shift+PageDown بيحدد أكتر من شيت مع بعض.",
              "en": "Ctrl+Shift+PageDown selects more than one sheet together."
          },
          {
              "ar": "F9 بيحسب كل المعادلات في الملف، وShift+F9 الشيت الحالي بس.",
              "en": "F9 recalculates the whole workbook, and Shift+F9 only the current sheet."
          },
          {
              "ar": "Ctrl+` بيظهر المعادلات بدل نتايجها، ونفس المفتاح بيرجّع النتايج.",
              "en": "Ctrl+` shows formulas instead of results, and the same key brings the results back."
          },
          {
              "ar": "Ctrl+' بينسخ المعادلة من الخلية اللي فوق زي ما هي.",
              "en": "Ctrl+' copies the formula from the cell above as it is."
          },
          {
              "ar": "Ctrl+Shift+\" بينسخ القيمة من الخلية اللي فوق.",
              "en": "Ctrl+Shift+\" copies the value from the cell above."
          },
          {
              "ar": "Ctrl+K بيحط رابط في الخلية.",
              "en": "Ctrl+K inserts a link in the cell."
          },
          {
              "ar": "Ctrl+9 بيخفي الصفوف المحددة، وCtrl+Shift+9 بيرجّعها.",
              "en": "Ctrl+9 hides the selected rows, and Ctrl+Shift+9 unhides them."
          },
          {
              "ar": "Ctrl+0 بيخفي الأعمدة المحددة، وCtrl+Shift+0 بيرجّعها لو الويندوز سامح.",
              "en": "Ctrl+0 hides the selected columns, and Ctrl+Shift+0 unhides them where Windows allows it."
          },
          {
              "ar": "Alt+; بيحدد الخلايا الظاهرة بس من غير المخفية.",
              "en": "Alt+; selects only the visible cells, not the hidden ones."
          },
          {
              "ar": "Ctrl+[ بينط للخلية اللي بتغذي المعادلة، وCtrl+] للخلايا اللي بتعتمد عليها.",
              "en": "Ctrl+[ jumps to the cells a formula uses, and Ctrl+] to the cells that depend on it."
          },
          {
              "ar": "Alt+F1 بيحط رسم بياني في نفس الشيت، وF11 في شيت لوحده.",
              "en": "Alt+F1 inserts a chart in the same sheet, and F11 on its own sheet."
          },
          {
              "ar": "Ctrl+Shift+$ بيحول لعملة بفاصلتين، وCtrl+Shift+% لنسبة مئوية من غير علامة الضرب.",
              "en": "Ctrl+Shift+$ formats as currency with two decimals, and Ctrl+Shift+% as a percentage without typing the sign."
          },
          {
              "ar": "Ctrl+Shift+~ بيرجّع التنسيق العام (General).",
              "en": "Ctrl+Shift+~ returns the cell to General format."
          },
          {
              "ar": "Alt+H+O+I بيظبط عرض العمود على قد المحتوى.",
              "en": "Alt+H+O+I autofits the column width to its content."
          },
          {
              "ar": "Alt+H+B+A بيحط حدود على الخلايا المحددة.",
              "en": "Alt+H+B+A applies borders to the selected cells."
          },
          {
              "ar": "Ctrl+Shift+F يفتح تنسيق الخط زي Ctrl+D في الوورد مش هنا؛ هنا Ctrl+1.",
              "en": "There is no separate font dialog in Excel: Ctrl+1 opens Format Cells and the font tab lives there."
          },
          {
              "ar": "Shift+Enter بينقل المؤشر لفوق، وTab لليمين، وEnter لتحت.",
              "en": "Shift+Enter moves the cursor up, Tab to the right, and Enter down."
          },
          {
              "ar": "Ctrl+Shift+Enter كان بيعمل معادلة صفيف، ودلوقتي Excel 365 بيعملها لوحده.",
              "en": "Ctrl+Shift+Enter used to make an array formula; Excel 365 does it on its own."
          },
          {
              "ar": "Esc بيلغي التعديل جوه الخلية ويرجّع القيمة القديمة.",
              "en": "Esc cancels the edit inside a cell and restores the old value."
          },
          {
              "ar": "Ctrl+Shift+U بيفتح أو يقفل شريط المعادلة الكبير.",
              "en": "Ctrl+Shift+U expands or collapses the formula bar."
          },
          {
              "ar": "Ctrl+F1 بيخفي أو يظهر الشريط العلوي.",
              "en": "Ctrl+F1 hides or shows the ribbon."
          },
          {
              "ar": "Alt+Space بيفتح قائمة النافذة، وCtrl+F4 بيقفل الملف.",
              "en": "Alt+Space opens the window menu, and Ctrl+F4 closes the file."
          },
          {
              "ar": "Ctrl+Shift+P بيغير حجم الخط من شاشة تنسيق الخلايا.",
              "en": "Ctrl+Shift+P opens the font size box in Format Cells."
          },
          {
              "ar": "F7 بيشغّل التدقيق الإملائي في الشيت.",
              "en": "F7 runs the spelling check on the sheet."
          },
          {
              "ar": "Ctrl+Shift+E بيفتح (تعبئة سريعة) من الشريط في النسخ الأقدم.",
              "en": "Ctrl+Shift+E opens Flash Fill from the ribbon in older builds."
          }
      ],
      "rules": [
          {
              "ar": "المرجع النسبي زي A1 بيتحرك لما تنسخ المعادلة، والمرجع المطلق زي $A$1 بيثبت.",
              "en": "A relative reference such as A1 moves when the formula is copied; an absolute one such as $A$1 stays put."
          },
          {
              "ar": "لو نسخت معادلة ونزلت نتايج غلط، أول حاجة تشوفها هي علامات $ في المرجع.",
              "en": "If a copied formula gives wrong answers, the first thing to check is the $ signs in the reference."
          },
          {
              "ar": "#REF! معناها إن المعادلة بتشاور على خلية أو شيت اتشال.",
              "en": "#REF! means the formula points at a cell or sheet that was deleted."
          },
          {
              "ar": "#DIV/0! معناها قسمة على صفر أو على خلية فاضية.",
              "en": "#DIV/0! means division by zero or by an empty cell."
          },
          {
              "ar": "#VALUE! معناها إن المعادلة مستنية رقم ووصلها نص.",
              "en": "#VALUE! means the formula expected a number and got text."
          },
          {
              "ar": "#N/A في VLOOKUP معناها إن القيمة مش موجودة في العمود الأول من الجدول.",
              "en": "#N/A from VLOOKUP means the value is not in the first column of the table."
          },
          {
              "ar": "VLOOKUP لازم آخر وسيط فيه FALSE أو 0 لو عايز مطابقة بالظبط.",
              "en": "VLOOKUP needs FALSE or 0 as its last argument for an exact match."
          },
          {
              "ar": "XLOOKUP بياخد نطاق البحث ونطاق النتيجة، ومش محتاج ترتيب، وبيشتغل شمال زي اليمين.",
              "en": "XLOOKUP takes the search range and the result range, needs no sorting, and looks left as well as right."
          },
          {
              "ar": "SUM بيجمع كل حاجة حتى المخفية، وSUBTOTAL بيجمع الظاهر بس.",
              "en": "SUM adds everything including hidden rows, and SUBTOTAL adds only what is visible."
          },
          {
              "ar": "COUNT بيعد الأرقام بس، وCOUNTA بيعد أي خلية فيها حاجة.",
              "en": "COUNT counts numbers only, and COUNTA counts any cell that has something in it."
          },
          {
              "ar": "IFERROR بيمسك أي خطأ ويعرض بدله قيمة تختارها.",
              "en": "IFERROR catches any error and shows the value you choose instead."
          },
          {
              "ar": "النص بيلزق على الشمال افتراضياً، والرقم على اليمين: لو رقمك على الشمال يبقى هو نص.",
              "en": "Text aligns left by default and numbers right: a number sitting on the left is text."
          },
          {
              "ar": "الفاصلة العليا قبل الرقم (') بتخلي الخلية نص حتى لو شبه الرقم.",
              "en": "A leading apostrophe (') makes the cell text even when it looks like a number."
          },
          {
              "ar": "التاريخ في Excel رقم، و Ctrl+; بيحط تاريخ ثابت مش معادلة.",
              "en": "A date in Excel is a number, and Ctrl+; inserts a fixed date, not a formula."
          },
          {
              "ar": "لو الخلية ظاهرة ##### يبقى العمود ضيق، مش إن القيمة غلط.",
              "en": "If a cell shows ##### the column is too narrow; the value is not wrong."
          },
          {
              "ar": "الخلايا المدمجة بتكسر الترتيب والفلتر والنسخ، والأفضل (توسيط عبر التحديد) بدالها.",
              "en": "Merged cells break sorting, filtering and copying; Centre Across Selection is the safer choice."
          },
          {
              "ar": "لو رتّبت جدول فيه معادلات، حوّله لجدول بـ Ctrl+T الأول عشان المعادلات تتحرك مع الصفوف.",
              "en": "Before sorting a range that holds formulas, turn it into a table with Ctrl+T so the formulas move with their rows."
          },
          {
              "ar": "تجميد الصفوف من (عرض) ثم (تجميد الأجزاء) بيثبت العناوين وانت بتنزل.",
              "en": "Freeze Panes on the View tab keeps the headers in place while you scroll."
          },
          {
              "ar": "(منطقة الطباعة) بتحدد اللي هيطلع في الورق، وبيفضل محفوظ مع الملف.",
              "en": "Print Area sets what goes on paper and is saved with the file."
          },
          {
              "ar": "معاينة فواصل الصفحات بتوريك الورق هيتقسم فين قبل الطباعة.",
              "en": "Page Break Preview shows where the paper will split before you print."
          },
          {
              "ar": "التنسيق الشرطي بيتنفذ بالترتيب، و(إيقاف إذا صح) بيوقف اللي بعده.",
              "en": "Conditional formats apply in order, and Stop If True stops the rules below it."
          },
          {
              "ar": "التحقق من البيانات (Data Validation) بيمنع إدخال غلط، والقائمة بتخلي الاختيار من قائمة.",
              "en": "Data Validation blocks wrong entries, and the list type turns a cell into a drop-down."
          },
          {
              "ar": "الجدول المحوري محتاج تحديث بعد أي تغيير في البيانات: (تحديث) أو Alt+F5.",
              "en": "A pivot table needs a refresh after the data changes: Refresh, or Alt+F5."
          },
          {
              "ar": "دمج الشيتات بمعادلة على الشيت التاني زي =Sheet2!A1.",
              "en": "Reference another sheet with =Sheet2!A1."
          },
          {
              "ar": "لو اسم الشيت فيه مسافة، حطه بين علامتي تنصيص: ='Sales 2026'!A1.",
              "en": "If a sheet name has a space, wrap it in single quotes: ='Sales 2026'!A1."
          },
          {
              "ar": "(لصق خاص) ثم (قيم) بيلزق النتيجة بدل المعادلة، وده اللي بيثبت الأرقام.",
              "en": "Paste Special then Values pastes the result instead of the formula, which is how numbers get fixed."
          },
          {
              "ar": "(لصق خاص) ثم (تخطي الفراغات) بيلزق من غير ما يمسح الخلايا اللي فيها حاجة.",
              "en": "Paste Special then Skip Blanks pastes without overwriting cells that already have content."
          },
          {
              "ar": "(لصق خاص) ثم (طرح) بيخصم الرقم اللي نسخته من الخلايا المحددة.",
              "en": "Paste Special then Subtract takes the copied number away from the selected cells."
          },
          {
              "ar": "Ctrl+Shift+L بيشغّل الفلتر، والفلتر مش بيمسح الصفوف المخفية، بيخفيها بس.",
              "en": "Ctrl+Shift+L turns the filter on; filtering hides rows rather than deleting them."
          },
          {
              "ar": "لو نسخت صفوف مفلترة ولزقتها، هتلزق المخفي كمان: استخدم Alt+; الأول.",
              "en": "Copying filtered rows pastes the hidden ones too: select visible cells with Alt+; first."
          },
          {
              "ar": "(إزالة التكرارات) في تبويب البيانات بتشيل الصفوف المكررة وتسيب أول واحد.",
              "en": "Remove Duplicates on the Data tab drops repeated rows and keeps the first."
          },
          {
              "ar": "(نسخ) و(لصق) بينقلوا التنسيق كمان؛ لو عايز القيمة بس استخدم لصق خاص.",
              "en": "Copy and paste bring the formatting with them; use Paste Special for the value alone."
          },
          {
              "ar": "المعادلة اللي فيها $ مش بتتغير لما تسحبها، وده الفرق بين جدول بيتحسب صح وجدول بيتحسب غلط.",
              "en": "A formula with $ does not shift when dragged, which is the difference between a table that calculates and one that lies."
          },
          {
              "ar": "الخلايا اللي فيها معادلة بتتحدث لوحدها، والقيم اللي كتبتها بإيدك لأ.",
              "en": "Cells with formulas update by themselves; values you typed do not."
          },
          {
              "ar": "لو الشيت بطيء، Ctrl+End بيوريك آخر خلية مستخدمة، وغالباً فيه صفوف فاضية بعيدة بتكبر الملف.",
              "en": "If a sheet is slow, Ctrl+End shows the last used cell; distant empty rows are usually making the file big."
          },
          {
              "ar": "(إزالة) ثم (مسح الكل) بيمسح الصف كله، لكن Delete بيمسح المحتوى ويسيب التنسيق.",
              "en": "Delete removes the row entirely; pressing Delete clears the content and keeps the formatting."
          },
          {
              "ar": "الصفوف المخفية بالفلتر مش بتتحسب في SUBTOTAL، وده اللي بيخلي الإجمالي صح.",
              "en": "Rows hidden by a filter are left out of SUBTOTAL, which is what makes the total honest."
          },
          {
              "ar": "(تجميد) الصف الأول بس أسهل من تجميد الأعمدة كمان لو بتشتغل على جدول طويل.",
              "en": "Freezing only the top row is simpler than freezing columns too when you work down a long table."
          },
          {
              "ar": "لو حابب تحسب نسبة من إجمالي، اقسم على خلية ثابتة بـ $ قبلها.",
              "en": "To work out a share of a total, divide by a fixed cell with $ in front of it."
          },
          {
              "ar": "الدالة TODAY() بتتحدث كل يوم، و Ctrl+; بتثبت تاريخ النهاردة للأبد.",
              "en": "TODAY() updates every day, and Ctrl+; fixes today's date for good."
          },
          {
              "ar": "دالة TEXT بتخلي الرقم يظهر بالشكل اللي عايزه، زي TEXT(A1,\"0.00\").",
              "en": "The TEXT function formats a number the way you want, as in TEXT(A1,\"0.00\")."
          },
          {
              "ar": "دمج النصوص بـ & أو CONCAT، والمسافة بينهم بتتكتب \" \".",
              "en": "Join text with & or CONCAT, and put the space in quotes: \" \"."
          },
          {
              "ar": "LEFT وRIGHT وMID بياخدوا جزء من النص، وLEN بيعد حروفه.",
              "en": "LEFT, RIGHT and MID take part of a text, and LEN counts its characters."
          },
          {
              "ar": "TRIM بيشيل المسافات الزيادة، وده أول حل لما VLOOKUP مابيلاقيش حاجة موجودة.",
              "en": "TRIM removes extra spaces, and it is the first fix when VLOOKUP cannot find a value that is there."
          },
          {
              "ar": "لو المعادلة طويلة، (تقييم المعادلة) من تبويب المعادلات بيوريك كل خطوة.",
              "en": "For a long formula, Evaluate Formula on the Formulas tab walks through it step by step."
          },
          {
              "ar": "الأخطاء الخضراء في الزاوية معناها إن Excel شايف حاجة غريبة، مش بالضرورة خطأ.",
              "en": "The little green triangles mean Excel noticed something odd, not necessarily a mistake."
          },
          {
              "ar": "(تنسيق كجدول) بيخلي المدى يتمدد لوحده لما تضيف صف جديد.",
              "en": "Format as Table makes the range grow by itself when you add a row."
          },
          {
              "ar": "اسم النطاق من (مدير الأسماء) بيخلي المعادلة تقرا أسهل: =SUM(Sales).",
              "en": "A named range from Name Manager makes formulas readable: =SUM(Sales)."
          },
          {
              "ar": "الحماية بكلمة سر من (مراجعة) ثم (حماية الورقة) بتمنع التعديل مش الفتح.",
              "en": "Protect Sheet on the Review tab stops edits, not opening the file."
          },
          {
              "ar": "(حماية المصنف) بكلمة سر هي اللي بتمنع الفتح، ولو نسيتها مش هتفتح.",
              "en": "Encrypt with Password is what stops the file opening, and if you forget it the file does not open."
          },
          {
              "ar": "لو الأرقام ظهرت كنص بعد الاستيراد، استخدم (بيانات) ثم (نص إلى أعمدة) واختار العام.",
              "en": "If imported numbers arrive as text, use Data then Text to Columns and choose General."
          },
          {
              "ar": "(إزالة التكرارات) مش بتحافظ على ترتيبك الأصلي لو فيه أعمدة كتير، فخد نسخة قبلها.",
              "en": "Remove Duplicates can leave a surprising order with many columns, so keep a copy first."
          },
          {
              "ar": "(تجميع) في تبويب البيانات بيجمع الصفوف المتشابهة ويحسب مجموع أو متوسط لكل مجموعة.",
              "en": "Subtotal on the Data tab groups similar rows and totals or averages each group."
          },
          {
              "ar": "(إزالة الصفوف الفاضية) أسرع بـ (بحث) عن فراغ ثم تحديد الكل ثم حذف الصفوف.",
              "en": "Deleting blank rows is quicker with Find for a blank, then delete the found rows."
          }
      ],
    functions: [
          {
                "ar": "SUM بيجمع نطاق، وSUMIF بيجمع بشرط واحد، وSUMIFS بأكتر من شرط.",
                "en": "SUM adds a range, SUMIF adds with one condition, and SUMIFS with several."
          },
          {
                "ar": "COUNTIF بيعد بشرط، وCOUNTIFS بأكتر من شرط.",
                "en": "COUNTIF counts with a condition, and COUNTIFS with several."
          },
          {
                "ar": "AVERAGE بيحسب المتوسط، وAVERAGEIF للمتوسط بشرط.",
                "en": "AVERAGE gives the mean, and AVERAGEIF the mean under a condition."
          },
          {
                "ar": "MAX وMIN بيجيبوا أكبر وأصغر قيمة في نطاق.",
                "en": "MAX and MIN give the largest and smallest value in a range."
          },
          {
                "ar": "LARGE وSMALL بيجيبوا التاني أو التالت أكبر، زي LARGE(A1:A9,2).",
                "en": "LARGE and SMALL give the second or third largest, as in LARGE(A1:A9,2)."
          },
          {
                "ar": "ROUND بيقرّب لعدد خانات، وROUNDUP لفوق، وROUNDDOWN لتحت.",
                "en": "ROUND rounds to a number of digits, ROUNDUP always up, ROUNDDOWN always down."
          },
          {
                "ar": "INT بياخد الجزء الصحيح، وMOD بيجيب الباقي بعد القسمة.",
                "en": "INT takes the whole part, and MOD gives the remainder after division."
          },
          {
                "ar": "ABS بيشيل الإشارة السالبة، وده مفيد في فروق الميزانية.",
                "en": "ABS drops the minus sign, which is useful for budget differences."
          },
          {
                "ar": "IF بيرجّع قيمة لو الشرط صح وقيمة تانية لو غلط.",
                "en": "IF returns one value when the condition is true and another when it is false."
          },
          {
                "ar": "IFS بيختبر شروط كتير بالترتيب من غير ما تحط IF جوه IF.",
                "en": "IFS tests several conditions in order without nesting IF inside IF."
          },
          {
                "ar": "AND بيرجّع صح بس لو كل الشروط صح، وOR لو واحد منها صح.",
                "en": "AND is true only when every condition is true, and OR when any one is."
          },
          {
                "ar": "NOT بيقلب الشرط: NOT(A1>5) صح لو A1 أصغر من أو يساوي 5.",
                "en": "NOT flips a condition: NOT(A1>5) is true when A1 is 5 or less."
          },
          {
                "ar": "SWITCH بيقارن قيمة واحدة بمجموعة اختيارات ويرجّع المقابل.",
                "en": "SWITCH compares one value against a set of choices and returns the match."
          },
          {
                "ar": "VLOOKUP بيدور في أول عمود ويرجّع من عمود على اليمين برقمه.",
                "en": "VLOOKUP searches the first column and returns from a column to the right by number."
          },
          {
                "ar": "HLOOKUP نفس الفكرة لكن في صف بدل عمود.",
                "en": "HLOOKUP does the same across a row instead of down a column."
          },
          {
                "ar": "INDEX وMATCH مع بعض بيدوروا في أي اتجاه، وده أقوى من VLOOKUP.",
                "en": "INDEX and MATCH together look in any direction, which is stronger than VLOOKUP."
          },
          {
                "ar": "XLOOKUP بياخد (نطاق البحث، نطاق النتيجة، القيمة لو مش موجودة).",
                "en": "XLOOKUP takes the search range, the result range, and the value when nothing is found."
          },
          {
                "ar": "CONCAT وTEXTJOIN بيجمعوا نصوص، وTEXTJOIN بيحط فاصل بينهم ويتجاهل الفراغ.",
                "en": "CONCAT and TEXTJOIN join text, and TEXTJOIN adds a separator and skips blanks."
          },
          {
                "ar": "LEFT وRIGHT وMID وFIND وSEARCH بيقسّموا النص ويستخرجوا منه.",
                "en": "LEFT, RIGHT, MID, FIND and SEARCH split and extract text."
          },
          {
                "ar": "SUBSTITUTE بيبدل نص بنص، وREPLACE بيبدل بالموقع.",
                "en": "SUBSTITUTE swaps one text for another, and REPLACE swaps by position."
          },
          {
                "ar": "UPPER وLOWER وPROPER بيغيروا حالة الحروف.",
                "en": "UPPER, LOWER and PROPER change letter case."
          },
          {
                "ar": "VALUE بيحوّل النص اللي شكله رقم إلى رقم حقيقي.",
                "en": "VALUE turns text that looks like a number into a real number."
          },
          {
                "ar": "TEXT بيحوّل الرقم لنص بتنسيق تختاره.",
                "en": "TEXT turns a number into text in the format you choose."
          },
          {
                "ar": "DATE وYEAR وMONTH وDAY بيبنوا ويتعاملوا مع التواريخ.",
                "en": "DATE, YEAR, MONTH and DAY build and read dates."
          },
          {
                "ar": "TODAY وNOW بيتحدثوا لوحدهم، و Ctrl+; بيثبت التاريخ.",
                "en": "TODAY and NOW update by themselves; Ctrl+; fixes the date."
          },
          {
                "ar": "EOMONTH بيجيب آخر يوم في الشهر، ومفيد في حساب المدد.",
                "en": "EOMONTH gives the last day of a month, which is useful for periods."
          },
          {
                "ar": "NETWORKDAYS بيعد أيام العمل بين تاريخين حسب إعداد نهاية الأسبوع.",
                "en": "NETWORKDAYS counts working days between two dates using the weekend your settings define."
          },
          {
                "ar": "WORKDAY بيحسب تاريخ بعد عدد أيام عمل.",
                "en": "WORKDAY works out a date a number of working days ahead."
          },
          {
                "ar": "DATEDIF بيحسب الفرق بين تاريخين بالسنين أو الشهور أو الأيام.",
                "en": "DATEDIF gives the difference between two dates in years, months or days."
          },
          {
                "ar": "ISBLANK وISNUMBER وISTEXT بيختبروا نوع الخلية قبل ما تعمل عليها حساب.",
                "en": "ISBLANK, ISNUMBER and ISTEXT test a cell's type before you calculate on it."
          },
          {
                "ar": "ISERROR وISNA بيختبروا الخطأ، وIFERROR بيمسكه ويعرض بديل.",
                "en": "ISERROR and ISNA test for an error, and IFERROR catches it and shows a fallback."
          },
          {
                "ar": "NA() بيحط #N/A بنفسك، وده بيفيد في الرسوم اللي بتتجاهل الأخطاء.",
                "en": "NA() inserts #N/A deliberately, which charts can be told to ignore."
          },
          {
                "ar": "ROW وCOLUMN بيرجّعوا رقم الصف والعمود، ومفيدين في الترقيم التلقائي.",
                "en": "ROW and COLUMN return the row and column number, useful for automatic numbering."
          },
          {
                "ar": "ROWS وCOLUMNS بيعدوا عدد الصفوف والأعمدة في نطاق.",
                "en": "ROWS and COLUMNS count the rows and columns in a range."
          },
          {
                "ar": "OFFSET بيبني نطاق متحرك من نقطة بداية.",
                "en": "OFFSET builds a moving range from a starting point."
          },
          {
                "ar": "INDIRECT بيبني مرجع من نص، زي INDIRECT(\"A\"&B1).",
                "en": "INDIRECT builds a reference from text, as in INDIRECT(\"A\"&B1)."
          },
          {
                "ar": "SUMPRODUCT بيضرب صف في صف ويجمع، وبيشتغل كشرط من غير صفيف.",
                "en": "SUMPRODUCT multiplies row by row and adds, and works as a condition without arrays."
          },
          {
                "ar": "AGGREGATE بيحسب ويتجاهل الأخطاء أو الصفوف المخفية حسب الاختيار.",
                "en": "AGGREGATE calculates while ignoring errors or hidden rows, by the option you pick."
          },
          {
                "ar": "SEQUENCE بيولّد سلسلة أرقام في نطاق، زي SEQUENCE(10).",
                "en": "SEQUENCE generates a run of numbers in a range, as in SEQUENCE(10)."
          },
          {
                "ar": "UNIQUE بيشيل التكرار ويرجّع القيم الفريدة.",
                "en": "UNIQUE drops duplicates and returns the distinct values."
          },
          {
                "ar": "SORT وSORTBY بيرتبوا نطاق أو نتيجة معادلة.",
                "en": "SORT and SORTBY order a range or a formula's result."
          },
          {
                "ar": "FILTER بيرجّع الصفوف اللي تحقق شرط، زي FILTER(A2:B9,B2:B9>100).",
                "en": "FILTER returns the rows that meet a condition, as in FILTER(A2:B9,B2:B9>100)."
          },
          {
                "ar": "LET بيدي اسم لقيمة جوه المعادلة عشان متكررهاش.",
                "en": "LET names a value inside a formula so you do not repeat it."
          },
          {
                "ar": "LAMBDA بيخليك تعمل دالة خاصة بيك من غير ماكرو.",
                "en": "LAMBDA lets you make your own function without a macro."
          },
          {
                "ar": "(تقييم المعادلة) بيوريك كل خطوة في المعادلة الطويلة.",
                "en": "Evaluate Formula shows every step of a long formula."
          },
          {
                "ar": "F4 جوه المعادلة بيلف بين أنواع المرجع، وده أسرع من كتابة $ بإيدك.",
                "en": "F4 inside a formula cycles the reference type, faster than typing $ by hand."
          },
          {
                "ar": "المعادلة بتقدر تشاور على خلية في شيت تاني بـ ='اسم الشيت'!A1.",
                "en": "A formula can reach another sheet with ='Sheet name'!A1."
          },
          {
                "ar": "(تسمية النطاق) بتحول A1:A100 لاسم زي Sales وتخلي المعادلة مفهومة.",
                "en": "Naming a range turns A1:A100 into something like Sales and makes formulas readable."
          },
          {
                "ar": "(مدير الأسماء) بيوريك كل الأسماء، ولو اسم اتكرر Excel بيعترض.",
                "en": "Name Manager lists every name, and Excel refuses a duplicate."
          },
          {
                "ar": "(تدقيق المعادلات) بيرسم أسهم من الخلية للخلايا اللي بتغذيها.",
                "en": "Trace Precedents draws arrows from a cell to the cells that feed it."
          },
          {
                "ar": "(إظهار المعادلات) بـ Ctrl+` مفيد للمراجعة قبل التسليم.",
                "en": "Show Formulas with Ctrl+` is useful for a review before handover."
          },
          {
                "ar": "(نافذة مراقبة) بتتابع قيمة خلية وانت شغال في مكان تاني.",
                "en": "The Watch Window follows a cell's value while you work elsewhere."
          },
          {
                "ar": "(تجميد الأجزاء) بيثبت الصفوف والأعمدة اللي فوق وشمال المؤشر.",
                "en": "Freeze Panes keeps the rows above and columns left of the cursor in view."
          },
          {
                "ar": "(تنسيق شرطي) ثم (أشرطة البيانات) بيوري الأرقام كأشرطة جوه الخلية.",
                "en": "Conditional Formatting then Data Bars draws the number as a bar inside the cell."
          },
          {
                "ar": "(قواعد تمييز الخلايا) بتميز الأرقام الكبيرة أو الصغيرة بلون.",
                "en": "Highlight Cell Rules colour the large or small numbers."
          },
          {
                "ar": "(مقياس الألوان) بيتدرج من لون للون حسب القيمة.",
                "en": "Color Scales grade from one colour to another by value."
          },
          {
                "ar": "(مسح القواعد) بيمسح التنسيق الشرطي من النطاق المحدد بس.",
                "en": "Clear Rules removes conditional formatting from the selection only."
          },
          {
                "ar": "(الجدول المحوري) ثم (حقل القيم) بيسمح بالجمع أو المتوسط أو العد.",
                "en": "In a pivot table, Value Field Settings switch between sum, average and count."
          },
          {
                "ar": "(تجميع التواريخ) في المحوري بيجمع بالشهر أو الربع بدل اليوم.",
                "en": "Grouping dates in a pivot table groups by month or quarter instead of day."
          },
          {
                "ar": "(شريحة) في المحوري بتخلي الفلتر أزرار جاهزة.",
                "en": "A slicer in a pivot table turns filtering into buttons."
          },
          {
                "ar": "(تحديث) بـ Alt+F5 بعد أي تغيير في البيانات، وإلا الأرقام قديمة.",
                "en": "Refresh with Alt+F5 after the data changes, or the numbers are stale."
          },
          {
                "ar": "(رسم بياني) ثم (تغيير نوع الرسم) بيختار الأفضل: خط للزمن وأعمدة للمقارنة.",
                "en": "Change Chart Type picks what fits: a line for time, columns for comparison."
          },
          {
                "ar": "(محور ثانوي) بيفيد لما القيم مختلفة في الحجم جداً.",
                "en": "A secondary axis helps when the values differ hugely in size."
          },
          {
                "ar": "(خط الاتجاه) بيوري الاتجاه العام، و(معادلة) بتطلع المعادلة على الرسم.",
                "en": "A trendline shows the direction, and Display Equation puts the formula on the chart."
          },
          {
                "ar": "(رسم مصغر) في خلية واحدة بيوري اتجاه الأرقام في سطر.",
                "en": "A sparkline in a single cell shows the trend across a row."
          },
          {
                "ar": "(طباعة) ثم (تكرار العناوين) بيخلي العنوان يطلع في كل صفحة.",
                "en": "Print Titles repeats the header row on every printed page."
          },
          {
                "ar": "(تحجيم) ثم (ملاءمة كل الأعمدة في صفحة) بيمنع تقسيم الجدول.",
                "en": "Fit All Columns on One Page stops a table being split across pages."
          },
          {
                "ar": "(تصدير) ثم (PDF) بيثبت الشكل زي ما هو.",
                "en": "Export to PDF fixes the layout as it stands."
          },
          {
                "ar": "(حماية الورقة) بتمنع التعديل مع السماح بالفرز والفلتر لو اخترت.",
                "en": "Protect Sheet blocks edits and can still allow sorting and filtering if you tick them."
          },
          {
                "ar": "(قفل الخلايا) ثم (حماية الورقة) هو اللي بيمنع التعديل فعلاً.",
                "en": "Locked cells plus Protect Sheet is what stops edits; the lock alone does nothing."
          },
          {
                "ar": "(إخفاء المعادلات) في (حماية) بيمنع حد يشوف المعادلة.",
                "en": "Hide Formulas under Protection stops anyone reading the formula."
          },
          {
                "ar": "(التحقق من البيانات) ثم (قائمة) بيمنع كتابة اسم غلط في عمود.",
                "en": "Data Validation then List stops a wrong name being typed into a column."
          },
          {
                "ar": "(تجميع) ثم (إجمالي فرعي) بيعمل مجموع لكل مجموعة ويسيب التفاصيل.",
                "en": "Subtotal totals each group and leaves the detail rows."
          },
          {
                "ar": "(إزالة التكرارات) بتسيب أول ظهور وتحذف الباقي، فخد نسخة الأول.",
                "en": "Remove Duplicates keeps the first appearance and deletes the rest, so keep a copy first."
          },
          {
                "ar": "(نص إلى أعمدة) بيفصل الاسم الكامل لاسمين لو فيه مسافة.",
                "en": "Text to Columns splits a full name into two at the space."
          },
          {
                "ar": "(الخلايا الفارغة) في المحوري بتظهر كـ (فارغ)، و(الخيارات) بتسميها.",
                "en": "Blank cells show as (blank) in a pivot table, and Options lets you name them."
          },
          {
                "ar": "(الفلاتر) بتتخزن مع الجدول، فلو مشارك الملف حد تاني بيشوفها.",
                "en": "Filters are saved with the file, so anyone opening it sees them."
          },
          {
                "ar": "(الماكرو) بيتخزن في ملف xlsm، والملف xlsx بيمسحه.",
                "en": "A macro lives in an xlsm file; saving as xlsx removes it."
          },
          {
                "ar": "(تسجيل ماكرو) من (عرض) ثم (وحدات الماكرو) بيسجل خطواتك مرة واحدة.",
                "en": "Record Macro on the View tab records your steps once."
          },
          {
                "ar": "(Power Query) في (بيانات) بيسحب من ملف أو موقع ويحدّث بضغطة.",
                "en": "Power Query on the Data tab pulls from a file or a site and refreshes in one click."
          },
          {
                "ar": "(استيراد CSV) عن طريق (بيانات) ثم (من نص/CSV) بيخليك تحدد الفاصل.",
                "en": "Import a CSV through Data then From Text/CSV, which lets you set the separator."
          },
          {
                "ar": "(الفاصلة) في CSV ممكن تكون فاصلة منقوطة حسب إعداد الجهاز.",
                "en": "A CSV separator may be a semicolon depending on the machine's settings."
          },
          {
                "ar": "(الأرقام العربية) ممكن تتقرا كنص لو الجهاز بإعداد مختلف، و VALUE بيحلها.",
                "en": "Arabic-Indic digits can arrive as text on a differently configured machine; VALUE fixes it."
          },
          {
                "ar": "(حماية الملف) بكلمة سر من (ملف) ثم (معلومات) بتمنع الفتح.",
                "en": "Password protection from File then Info stops the file opening."
          },
          {
                "ar": "(المشاركة) في OneDrive بتخلي كذا واحد يشتغل في نفس الوقت.",
                "en": "Co-authoring in OneDrive lets several people work at once."
          },
          {
                "ar": "(نسخة احتياطية) قبل أي ترتيب كبير: نسخة الملف أسرع من التراجع.",
                "en": "Before a big sort, copy the file: a copy is faster than undo."
          },
          {
                "ar": "(تراجع) مش بينفع بعد إغلاق الملف، فالحفظ المتكرر هو الحماية الحقيقية.",
                "en": "Undo does not survive closing the file, so saving often is the real protection."
          }
    ],
    work: [
          {
                "ar": "(الجدول) بيتحول لجدول محوري بضغطة من (إدراج) ثم (الجدول المحوري).",
                "en": "A range becomes a pivot table from Insert then PivotTable."
          },
          {
                "ar": "(الجدول المحوري) بيحتاج عناوين أعمدة واضحة عشان الحقول تظهر بأسمائها.",
                "en": "A pivot table needs clear column headers so the fields show with their names."
          },
          {
                "ar": "(مناطق) في المحوري بتخلي التخطيط يتغير بالسحب بين المناطق.",
                "en": "Areas in a pivot table let the layout change by dragging between them."
          },
          {
                "ar": "(تخطيط التقرير) في المحوري بيخلي الحقول تبان فوق بعض زي التقرير.",
                "en": "Report Layout stacks the fields like a report."
          },
          {
                "ar": "(إظهار العناصر بدون بيانات) بيفيد في مراجعة الفئات الفاضية.",
                "en": "Show Items With No Data helps when reviewing empty categories."
          },
          {
                "ar": "(تجميع) في المحوري بيجمع الأرقام لفئات، زي الشهور لفصول.",
                "en": "Grouping in a pivot table rolls numbers up into categories, such as months into quarters."
          },
          {
                "ar": "(حقل محسوب) في المحوري بيعمل حساب من الحقول الموجودة.",
                "en": "A calculated field makes a new measure from existing fields."
          },
          {
                "ar": "(عنصر محسوب) بيحسب على مستوى العناصر جوه حقل واحد.",
                "en": "A calculated item works within the items of one field."
          },
          {
                "ar": "(تحديث عند الفتح) في خيارات المحوري بيمنع الأرقام القديمة.",
                "en": "Refresh on open in pivot options stops stale numbers."
          },
          {
                "ar": "(الجدول المحوري) مش بياخد تنسيق الخلايا الأصلي، وبيتنسق من (تصميم).",
                "en": "A pivot table does not inherit the source formatting; style it from Design."
          },
          {
                "ar": "(مخطط محوري) بيتحدث مع المحوري لما تحدّثه.",
                "en": "A pivot chart updates when the pivot table refreshes."
          },
          {
                "ar": "(نسخ المحوري كقيم) بيمنع حد من تحديثه بالغلط.",
                "en": "Copying a pivot table as values stops anyone refreshing it by accident."
          },
          {
                "ar": "(تصفية المحوري) بأكتر من حقل بتضيّق النتيجة.",
                "en": "Filtering a pivot table on several fields narrows the result."
          },
          {
                "ar": "(الشرائح) و(الجدول الزمني) بيتحطوا من (تحليل المحوري).",
                "en": "Slicers and Timelines are added from PivotTable Analyze."
          },
          {
                "ar": "(الفرز) في المحوري من سهم الحقل، وممكن بالمجموع مش بالاسم.",
                "en": "Sorting in a pivot table is from the field arrow, by total as well as by name."
          },
          {
                "ar": "(الفلاتر) في المحوري بتتشال من (تحليل) ثم (مسح الفلاتر).",
                "en": "Clear Filters in PivotTable Analyze removes every filter."
          },
          {
                "ar": "(الجدول المحوري) بيشتغل أسرع لو المصدر جدول مش نطاق عادي.",
                "en": "A pivot table works better on a table than on a plain range."
          },
          {
                "ar": "(إضافة عمود) في المصدر بيحتاج تحديث المصدر في المحوري.",
                "en": "A new column in the source needs the pivot's data source refreshed."
          },
          {
                "ar": "(الخلايا الفارغة) في المحوري بتتعامل معاها بـ (خيارات) ثم (تخطيط وشكل).",
                "en": "Blank cells in a pivot table are handled in Options then Layout and Format."
          },
          {
                "ar": "(التنسيق الشرطي) بيشتغل على المحوري زي أي نطاق.",
                "en": "Conditional formatting works on a pivot table like any range."
          },
          {
                "ar": "(الرسم البياني) بيتظبط من (تصميم الرسم) و(تنسيق الرسم).",
                "en": "A chart is styled from Chart Design and Format Chart."
          },
          {
                "ar": "(إضافة عنوان) للرسم من (إضافة عنصر رسم) ثم (عنوان).",
                "en": "Add a chart title from Chart Elements then Title."
          },
          {
                "ar": "(تسميات البيانات) بتبان فوق الأعمدة، وممكن تتظبط بالخط والحجم.",
                "en": "Data labels sit above the columns and can be set in font and size."
          },
          {
                "ar": "(محور) بيتظبط من (تنسيق المحور) وبيتغير الحد الأدنى والأقصى.",
                "en": "An axis is set in Format Axis, where the minimum and maximum change."
          },
          {
                "ar": "(شبكة) الرسم بتتشال من (إضافة عنصر رسم) ثم (خطوط الشبكة).",
                "en": "Gridlines are removed from Chart Elements."
          },
          {
                "ar": "(نوع الرسم) الدائري للمقارنة بنسبة، والأعمدة للمقارنة بالقيمة.",
                "en": "A pie suits shares, columns suit comparison by value."
          },
          {
                "ar": "(رسم دائري) بأكتر من ست شرائح بيبقى مش مقروء، استخدم أعمدة.",
                "en": "A pie with more than six slices stops being readable; use columns."
          },
          {
                "ar": "(الرسم) بيتحفظ كصورة من (حفظ كصورة) بعد ما تحدد الرسم.",
                "en": "A chart is saved as a picture with Save as Picture."
          },
          {
                "ar": "(رسم مصغر) في خلية واحدة من (إدراج) ثم (رسم مصغر).",
                "en": "A sparkline goes in one cell from Insert then Sparklines."
          },
          {
                "ar": "(خريطة) من (إدراج) ثم (خرائط) لو البيانات فيها دول أو مدن.",
                "en": "A map comes from Insert then Maps when the data holds countries or cities."
          },
          {
                "ar": "(الأشكال) في Excel بتتظبط من (تنسيق الشكل) زي أي برنامج.",
                "en": "Shapes in Excel are styled from Shape Format like anywhere else."
          },
          {
                "ar": "(مربع نص) بيغطي على الأرقام، فخليه بعيد عن الجدول.",
                "en": "A text box covers the numbers, so keep it away from the table."
          },
          {
                "ar": "(التجميد) بيتطبق على الشيت الحالي بس، وكل شيت بيتظبط لوحده.",
                "en": "Freezing applies to the current sheet only; each sheet is set separately."
          },
          {
                "ar": "(إخفاء الشيت) من (الشيت) ثم (إخفاء)، وإظهاره من (إظهار).",
                "en": "Hide a sheet from the Sheet menu, and unhide it from Unhide."
          },
          {
                "ar": "(حماية الشيت) بكلمة سر بتمنع التعديل، و(حماية المصنف) بتمنع إضافة شيتات.",
                "en": "Protect Sheet with a password blocks edits; Protect Workbook blocks adding sheets."
          },
          {
                "ar": "(حماية المصنف) من (مراجعة) ثم (حماية المصنف).",
                "en": "Protect Workbook is on the Review tab."
          },
          {
                "ar": "(الخلية المقفولة) بتتقفل افتراضياً، وفك القفل من (تنسيق الخلايا) ثم (حماية).",
                "en": "Cells are locked by default; unlock from Format Cells then Protection."
          },
          {
                "ar": "(إخفاء الصيغ) مع حماية الورقة بيمنع حد يشوف المعادلة.",
                "en": "Hiding formulas with sheet protection stops anyone reading them."
          },
          {
                "ar": "(التحقق من البيانات) بيمنع الأرقام اللي برة النطاق، زي الرواتب السالبة.",
                "en": "Data Validation blocks numbers outside a range, such as negative salaries."
          },
          {
                "ar": "(رسالة الإدخال) في التحقق بتشرح المطلوب قبل الكتابة.",
                "en": "An input message in validation explains what is wanted before typing."
          },
          {
                "ar": "(تنبيه الخطأ) في التحقق بيحدد لو المنع صارم أو تحذير بس.",
                "en": "The error alert in validation decides whether the block is strict or only a warning."
          },
          {
                "ar": "(التنسيق الشرطي) بـ (معادلة) بيميز صف كامل بشرط في خلية واحدة.",
                "en": "A formula rule can highlight a whole row from a condition in one cell."
          },
          {
                "ar": "(المراجع النسبية) في التنسيق الشرطي بتتظبط لو التنسيق على صفوف كتير.",
                "en": "Relative references in conditional formatting need care when applied to many rows."
          },
          {
                "ar": "(قواعد التنسيق) بتتظبط من (إدارة القواعد) بالترتيب.",
                "en": "Rules are ordered in Manage Rules."
          },
          {
                "ar": "(أيقونات التنسيق) بتوري الحالة بأيقونة بدل لون.",
                "en": "Icon sets show status with an icon instead of a colour."
          },
          {
                "ar": "(طباعة منطقة) بتتظبط من (تخطيط الصفحة) ثم (منطقة الطباعة).",
                "en": "Print Area is set on Page Layout."
          },
          {
                "ar": "(فواصل الصفحات) بتتظبط من (تخطيط الصفحة) ثم (فواصل).",
                "en": "Page breaks are set on Page Layout then Breaks."
          },
          {
                "ar": "(العناوين) في الطباعة بتتكرر من (تخطيط الصفحة) ثم (طباعة العناوين).",
                "en": "Print Titles repeats the headers, from Page Layout."
          },
          {
                "ar": "(الترويسة) في الطباعة من (تخطيط الصفحة) ثم (طباعة العناوين) ثم (ترويسة/تذييل).",
                "en": "The printed header comes from Page Layout then Print Titles."
          },
          {
                "ar": "(المقياس) بيصغّر الطباعة عشان الجدول يدخل في صفحة.",
                "en": "Scale shrinks the print so the table fits a page."
          },
          {
                "ar": "(توسيط أفقي) في إعداد الصفحة بيمنع الجدول من إنه يبقى في جنب.",
                "en": "Centre horizontally in Page Setup stops the table sitting to one side."
          },
          {
                "ar": "(الحماية) من الطباعة بتتفعل من (إعداد الصفحة) ثم (ورقة).",
                "en": "Print options are on Page Setup then Sheet."
          },
          {
                "ar": "(الارتباط) بين الملفات بيتكسر لو الملف التاني اتنقل، وده سبب شائع للأرقام الغلط.",
                "en": "Links between files break when the other file moves, a common cause of wrong numbers."
          },
          {
                "ar": "(تحديث الارتباطات) بيتسأل عند الفتح، ولو قلت لا الأرقام تفضل قديمة.",
                "en": "Excel asks about updating links on open; saying no leaves the numbers stale."
          },
          {
                "ar": "(المصنف المشترك) بيسمح بكذا واحد، بس بيقلل الميزات.",
                "en": "A shared workbook allows several editors but removes features."
          },
          {
                "ar": "(التعاون) في OneDrive أفضل من المشاركة القديمة.",
                "en": "Co-authoring in OneDrive is better than the old shared workbook."
          },
          {
                "ar": "(مراجعة التغييرات) في OneDrive بتبان بالاسم والوقت.",
                "en": "Changes in OneDrive show with the name and the time."
          },
          {
                "ar": "(التعليقات) في Excel بتتحول لملاحظات، و(المحادثات) بتبقى في الخيط.",
                "en": "Comments became notes in Excel, and threads hold the discussion."
          },
          {
                "ar": "(التعليق) على خلية معينة بيفيد في المراجعة قبل التسليم.",
                "en": "A comment on a cell is useful when reviewing before handover."
          },
          {
                "ar": "(التحقق من الصيغ) بـ (تقييم المعادلة) بيمشي خطوة خطوة.",
                "en": "Evaluate Formula walks a formula step by step."
          },
          {
                "ar": "(الأخطاء) بتبان بمثلث أخضر، و(خيارات الأخطاء) بتشرحها.",
                "en": "Errors show as a green triangle, and the options explain them."
          },
          {
                "ar": "(تجاهل الخطأ) ممكن، بس الأفضل تفهمه الأول.",
                "en": "Ignoring an error is possible, but understanding it comes first."
          },
          {
                "ar": "(تحويل الأرقام) من نص لرقم بـ VALUE أو بـ (نص إلى أعمدة).",
                "en": "Text numbers become real numbers with VALUE or Text to Columns."
          },
          {
                "ar": "(الفواصل العشرية) بتتظبط من إعدادات النظام مش من Excel.",
                "en": "Decimal separators come from the system settings, not from Excel."
          },
          {
                "ar": "(التاريخ) بيتحول لرقم لو الخلية نص، والفرق بيبان غلط في الحساب.",
                "en": "A date stored as text behaves like text, and date arithmetic goes wrong."
          },
          {
                "ar": "(المدة) بين تاريخين بتتحسب بطرح بسيط لو الاتنين تاريخ حقيقي.",
                "en": "The gap between two dates is a plain subtraction when both are real dates."
          },
          {
                "ar": "(ساعات العمل) بيتحسب بـ (NETWORKDAYS) و(ساعات) في عمود تاني.",
                "en": "Working hours use NETWORKDAYS plus an hours column."
          },
          {
                "ar": "(الراتب) والخصومات بيتحسبوا بمعادلات مش بإدخال يدوي.",
                "en": "Salary and deductions belong in formulas, not typed by hand."
          },
          {
                "ar": "(الفواتير) بترقيم تلقائي بـ ROW أو بـ SEQUENCE.",
                "en": "Invoices number themselves with ROW or SEQUENCE."
          },
          {
                "ar": "(كشف الحساب) بيتعمل من جدول محوري على الحركات.",
                "en": "A statement comes from a pivot table over the transactions."
          },
          {
                "ar": "(المخزون) بيحتاج عمود للوارد وعمود للمنصرف وعمود للرصيد بمعادلة.",
                "en": "Stock needs an in column, an out column, and a balance column with a formula."
          },
          {
                "ar": "(الرصيد) بيتحسب بجمع تراكمي: =SUM($D$2:D2).",
                "en": "A running balance is a growing sum: =SUM($D$2:D2)."
          },
          {
                "ar": "(البحث عن تكرار) بـ COUNTIF أكبر من 1.",
                "en": "Finding duplicates uses COUNTIF greater than 1."
          },
          {
                "ar": "(دمج بيانات من ملفين) بـ VLOOKUP أو XLOOKUP على عمود مشترك.",
                "en": "Merging two files uses VLOOKUP or XLOOKUP on a shared column."
          },
          {
                "ar": "(تنظيف المسافات) بـ TRIM قبل أي بحث، وده أهم خطوة في الدمج.",
                "en": "TRIM before any lookup, and it is the most important step in merging."
          },
          {
                "ar": "(الأسماء) بتتكتب بصيغة واحدة قبل البحث، وإلا مش هتلاقي حاجة.",
                "en": "Names must be written one way before a lookup, or nothing matches."
          },
          {
                "ar": "(الأرقام) اللي فيها مسافات أو شرطات بتحتاج تنظيف بـ SUBSTITUTE.",
                "en": "Numbers with spaces or dashes need SUBSTITUTE to clean them."
          },
          {
                "ar": "(التقسيم) لاسمين بـ (نص إلى أعمدة) أو بـ LEFT وFIND.",
                "en": "Splitting a name uses Text to Columns or LEFT with FIND."
          },
          {
                "ar": "(الدمج) للاسم الأول والأخير بـ & مع مسافة.",
                "en": "Joining first and last names uses & with a space."
          },
          {
                "ar": "(الحروف الكبيرة) بتوحّد الأسماء بـ UPPER قبل المقارنة.",
                "en": "UPPER normalises names before a comparison."
          },
          {
                "ar": "(الفرز) بيفصل الأرقام عن النصوص، والنصوص بتترتب أبجدياً.",
                "en": "Sorting separates numbers from text, and text sorts alphabetically."
          },
          {
                "ar": "(الفرز المخصص) بترتيب أيام الأسبوع من (فرز) ثم (مخصص).",
                "en": "Custom sort orders the weekdays, from Sort then Custom List."
          },
          {
                "ar": "(الفرز) بيلغي الدمج لو الخلايا مدمجة، وده سبب شائع للفشل.",
                "en": "Sorting fails on merged cells, a common reason it goes wrong."
          },
          {
                "ar": "(الفلتر) بيشتغل على عمود واحد أو أكتر بـ (تصفية متقدمة).",
                "en": "Filtering works on one column, or several with Advanced Filter."
          },
          {
                "ar": "(تصفية متقدمة) بتحتاج نطاق معايير فوق البيانات.",
                "en": "Advanced Filter needs a criteria range above the data."
          },
          {
                "ar": "(نسخ النتيجة) من التصفية المتقدمة بيتحط في مكان تاني.",
                "en": "Advanced Filter can copy the result somewhere else."
          },
          {
                "ar": "(البيانات) اللي فيها صفوف فاضية بتقطع الفرز والفلتر، فنضّفها الأول.",
                "en": "Blank rows inside data break sorting and filtering; clear them first."
          },
          {
                "ar": "(الصف الإجمالي) في الجدول بيتحسب لوحده من (تصميم الجدول).",
                "en": "A table's Total Row calculates on its own from Table Design."
          },
          {
                "ar": "(مراجع الجدول) بتتكتب بالاسم: =SUM(Sales[Amount]).",
                "en": "Table references are written by name: =SUM(Sales[Amount])."
          },
          {
                "ar": "(الأعمدة المحسوبة) في الجدول بتتكرر تلقائي في كل صف.",
                "en": "A calculated column in a table fills every row automatically."
          },
          {
                "ar": "(توسيع الجدول) بيحصل لوحده لما تكتب في الصف اللي بعده.",
                "en": "A table grows by itself when you type in the row below it."
          },
          {
                "ar": "(الجدول) بياخد اسم من (تصميم الجدول) وده بيخلي المعادلات أوضح.",
                "en": "A table takes a name from Table Design, which makes formulas clearer."
          },
          {
                "ar": "(الفرز داخل الجدول) بيفضل جوه حدود الجدول.",
                "en": "Sorting inside a table stays within the table."
          },
          {
                "ar": "(تجميد) الجدول مع الفلتر بيخلي الشغل أسرع على البيانات الطويلة.",
                "en": "A table with a filter and a frozen header is faster work on long data."
          },
          {
                "ar": "(النسخ من الويب) بيلزق تنسيق غريب، و(لصق كنص) أنضف.",
                "en": "Copying from the web brings odd formatting; paste as text is cleaner."
          },
          {
                "ar": "(الصور) في الشيت بتكبر الملف، والضغط بيحل جزء منها.",
                "en": "Pictures grow the file, and compressing helps a little."
          },
          {
                "ar": "(الرسوم) الكتير بتقلل سرعة الملف، والرسم الواحد أوضح من عشرة.",
                "en": "Many charts slow a workbook; one chart is clearer than ten."
          },
          {
                "ar": "(المعادلات الطويلة) بتتقسم لخطوات في أعمدة مساعدة، وده أسهل في المراجعة.",
                "en": "Long formulas split into steps in helper columns, which are easier to review."
          },
          {
                "ar": "(الأعمدة المساعدة) بتتشال بعد التأكد إن النتيجة صح.",
                "en": "Helper columns are removed once the result is verified."
          },
          {
                "ar": "(التوثيق) بصف في الأول يشرح كل عمود، وده أهم من التنسيق.",
                "en": "A header row explaining each column matters more than the formatting."
          },
          {
                "ar": "(النسخة) النهائية بتتحفظ باسم فيه التاريخ، وده بيحمي من التعديل الغلط.",
                "en": "The final copy is saved with the date in its name, which protects against wrong edits."
          }
    ],
    practice: [
          {
                "ar": "(الرصيد التراكمي) بمعادلة =SUM($E$2:E2) وبيزيد مع كل صف.",
                "en": "A running balance uses =SUM($E$2:E2) and grows row by row."
          },
          {
                "ar": "(الميزانية) بتتقسم لبنود وأرقام فعلية وفرق بمعادلة.",
                "en": "A budget splits into lines, actuals and a difference formula."
          },
          {
                "ar": "(الفرق) بمعادلة =B2-C2 وبيتلون بالأحمر لو سالب.",
                "en": "The difference is =B2-C2, coloured red when negative."
          },
          {
                "ar": "(النسبة) بمعادلة =B2/$B$10 وبتتنسق كنسبة مئوية.",
                "en": "A share is =B2/$B$10, formatted as a percentage."
          },
          {
                "ar": "(الحصة) من الإجمالي محتاجة مرجع مطلق عشان السحب.",
                "en": "A share of the total needs an absolute reference to drag correctly."
          },
          {
                "ar": "(المتوسط) بيتحسب بـ AVERAGE وبيتجاهل الخلايا الفاضية.",
                "en": "The mean comes from AVERAGE and ignores empty cells."
          },
          {
                "ar": "(الوسيط) بـ MEDIAN وبيقلل تأثير الأرقام الشاذة.",
                "en": "MEDIAN reduces the pull of outliers."
          },
          {
                "ar": "(الانحراف) بـ STDEV.P للبيانات الكاملة وSTDEV.S للعينة.",
                "en": "STDEV.P suits a full set and STDEV.S a sample."
          },
          {
                "ar": "(الترتيب) بـ RANK أو RANK.EQ لترتيب رقم بين مجموعة.",
                "en": "RANK or RANK.EQ orders a number within a set."
          },
          {
                "ar": "(النسبة المئوية للترتيب) بـ PERCENTRANK بتوري موقع الرقم.",
                "en": "PERCENTRANK shows where a number sits in the set."
          },
          {
                "ar": "(الربع) بـ QUARTILE لتقسيم البيانات لأربعة.",
                "en": "QUARTILE splits the data into four parts."
          },
          {
                "ar": "(التوقع) بـ FORECAST.LINEAR بيحسب قيمة متوقعة من اتجاه.",
                "en": "FORECAST.LINEAR estimates a value from a trend."
          },
          {
                "ar": "(البحث عن أقرب قيمة) بـ INDEX وMATCH مع 1 أو -1.",
                "en": "The nearest value uses INDEX and MATCH with 1 or -1."
          },
          {
                "ar": "(البحث الجزئي) بـ MATCH مع * بيلاقي أول تطابق جزئي.",
                "en": "A partial match uses MATCH with a wildcard."
          },
          {
                "ar": "(VLOOKUP) بيرجع أول تطابق بس، ولو فيه تكرار هياخد الأول.",
                "en": "VLOOKUP returns the first match only."
          },
          {
                "ar": "(XLOOKUP) بيرجع آخر تطابق لو ظبطت (من الآخر).",
                "en": "XLOOKUP can return the last match when set to search from the end."
          },
          {
                "ar": "(IF) المتداخلة بتبقى صعبة القراءة، وIFS بيحلها.",
                "en": "Nested IFs get hard to read, and IFS fixes that."
          },
          {
                "ar": "(SWITCH) أنضف من IF المتداخلة لما تقارن قيمة واحدة.",
                "en": "SWITCH reads cleaner than nested IFs when comparing one value."
          },
          {
                "ar": "(LET) بيخلي المعادلة أقصر وأسرع.",
                "en": "LET makes a formula shorter and faster."
          },
          {
                "ar": "(LAMBDA) بيعمل دالة باسم، وبتتحفظ في مدير الأسماء.",
                "en": "LAMBDA makes a named function you save in Name Manager."
          },
          {
                "ar": "(المصفوفة الديناميكية) بترجع نطاق وبيتمدد لوحده.",
                "en": "A dynamic array returns a range that spills on its own."
          },
          {
                "ar": "(#) بعد مرجع المصفوفة بيشاور على النتيجة كلها.",
                "en": "The # after a spill reference points at the whole result."
          },
          {
                "ar": "(الخلية الممتدة) لو فيه حاجة في طريقها بتطلع #SPILL!.",
                "en": "#SPILL! appears when something blocks the spilled range."
          },
          {
                "ar": "(التحقق) من الأخطاء بـ ISERROR قبل ما تعمل حسابات.",
                "en": "Check for errors with ISERROR before calculating."
          },
          {
                "ar": "(IFERROR) بيغطي كل الأخطاء، وIFNA بيغطي #N/A بس.",
                "en": "IFERROR covers every error; IFNA covers only #N/A."
          },
          {
                "ar": "(الصيغة النصية) بتتحول برقم بـ VALUE أو بضربها في 1.",
                "en": "Text numbers convert with VALUE or by multiplying by 1."
          },
          {
                "ar": "(المسافات) الزيادة بتتشال بـ TRIM، والمشاهد غير المرئية بـ CLEAN.",
                "en": "TRIM removes extra spaces, and CLEAN removes non-printing characters."
          },
          {
                "ar": "(الرموز) غير المرئية زي ALT+160 بتظهر كمسافة عادية، وCLEAN بيشيلها.",
                "en": "Invisible characters like ALT+160 look like spaces and CLEAN removes them."
          },
          {
                "ar": "(التاريخ) ممكن يكون نص، وISNUMBER بتكشفه.",
                "en": "A date may be text, and ISNUMBER reveals it."
          },
          {
                "ar": "(الوقت) بيتحسب ككسر من اليوم، و24 ساعة = 1.",
                "en": "Time is a fraction of a day, and 24 hours equals 1."
          },
          {
                "ar": "(الوقت اللي بيعدي) أكتر من 24 ساعة بيتنسق بـ [h]:mm.",
                "en": "Elapsed time over 24 hours needs the [h]:mm format."
          },
          {
                "ar": "(أيام العمل) بتتحسب بـ NETWORKDAYS مع قائمة العطلات.",
                "en": "Working days use NETWORKDAYS with a list of holidays."
          },
          {
                "ar": "(العطلات) بتتحط في نطاق وبتتضاف للمعادلة.",
                "en": "Holidays go in a range and are added to the formula."
          },
          {
                "ar": "(الأعمار) بتتحسب بـ DATEDIF بالسنين أو الشهور.",
                "en": "Ages come from DATEDIF in years or months."
          },
          {
                "ar": "(الاستحقاق) بيتحسب بـ EDATE لإضافة شهور.",
                "en": "A due date uses EDATE to add months."
          },
          {
                "ar": "(آخر يوم في الشهر) بـ EOMONTH ومفيد في الفواتير.",
                "en": "EOMONTH gives the month end, useful on invoices."
          },
          {
                "ar": "(التقريب لأقرب 5) بـ MROUND.",
                "en": "MROUND rounds to the nearest five."
          },
          {
                "ar": "(التقريب لأسفل) بـ FLOOR، ولأعلى بـ CEILING.",
                "en": "FLOOR rounds down and CEILING rounds up."
          },
          {
                "ar": "(الأرقام العشوائية) بـ RANDBETWEEN للاختيار العشوائي.",
                "en": "RANDBETWEEN gives random numbers."
          },
          {
                "ar": "(الترقيم العشوائي) بيثبت بـ (لصق قيم) بعد التوليد.",
                "en": "Random numbers freeze when pasted as values."
          },
          {
                "ar": "(الفرز العشوائي) بـ RAND في عمود مساعد ثم فرز.",
                "en": "A random order uses RAND in a helper column, then sort."
          },
          {
                "ar": "(الاختيار العشوائي) من قائمة بـ INDEX وRANDBETWEEN.",
                "en": "A random pick from a list uses INDEX and RANDBETWEEN."
          },
          {
                "ar": "(المطابقة التقريبية) في VLOOKUP بتحتاج ترتيب تصاعدي.",
                "en": "Approximate match in VLOOKUP needs ascending order."
          },
          {
                "ar": "(نطاق البحث) لازم يكون في أقصى الشمال لـ VLOOKUP.",
                "en": "VLOOKUP's search range must be the leftmost column."
          },
          {
                "ar": "(المرجع) لو غلط بيطلع #REF! وده معناه خلية اتشالت.",
                "en": "A broken reference gives #REF!, which means a cell was deleted."
          },
          {
                "ar": "(النسخ مع الإشارات) بيحافظ على المراجع، والقص بيغيرها.",
                "en": "Copy keeps the references and cut changes them."
          },
          {
                "ar": "(التراجع) بـ Ctrl+Z بيشتغل بعد الحفظ كمان قبل الإغلاق.",
                "en": "Ctrl+Z still works after saving, until the file closes."
          },
          {
                "ar": "(الحفظ) بـ Ctrl+S بيحفظ التغييرات بس، وSave As بيعمل نسخة.",
                "en": "Ctrl+S saves the changes; Save As makes a copy."
          },
          {
                "ar": "(الاستعادة) من (ملف) ثم (معلومات) لو الملف اتلف.",
                "en": "Recover a damaged file from File then Info."
          },
          {
                "ar": "(فتح وإصلاح) بيحاول يصلح الملف التالف.",
                "en": "Open and Repair tries to fix a damaged file."
          },
          {
                "ar": "(النسخ الاحتياطي التلقائي) من OneDrive بيحمي من الفقد.",
                "en": "OneDrive's automatic copy protects against loss."
          },
          {
                "ar": "(المشاركة) مع زميل بتحتاج صلاحية تعديل مش قراءة.",
                "en": "Sharing with a colleague needs edit permission, not view."
          },
          {
                "ar": "(القفل) بيظهر لما حد تاني شغال على نفس الملف.",
                "en": "A lock shows when someone else has the file open."
          },
          {
                "ar": "(الدمج) بين نسختين بيتعمل بـ (مقارنة ودمج المصنفات).",
                "en": "Two versions merge through Compare and Merge Workbooks."
          },
          {
                "ar": "(التعليقات) بتتحول لملاحظات، والملاحظات مش بتظهر في الطباعة افتراضياً.",
                "en": "Comments became notes, and notes do not print by default."
          },
          {
                "ar": "(الطباعة) بتحتاج تحديد منطقة عشان متطلعش صفحات فاضية.",
                "en": "Printing needs a print area or it produces blank pages."
          },
          {
                "ar": "(الصفحات الفاضية) بتيجي من خلايا فيها مسافات بعيدة، وامسحها.",
                "en": "Blank pages come from distant cells holding spaces; clear them."
          },
          {
                "ar": "(الخلايا الفاضية) بتمدد الطباعة، و(مسح الكل) بيمنعها.",
                "en": "Empty-looking cells stretch the print; Clear All stops it."
          },
          {
                "ar": "(الأعمدة المخفية) بتطبع مخفية في بعض الإعدادات، فاتأكد.",
                "en": "Hidden columns can still print in some settings, so check."
          },
          {
                "ar": "(الورق) A4 هو المتعارف في مصر، وLetter في أمريكا.",
                "en": "A4 is usual in Egypt and Letter in the US."
          },
          {
                "ar": "(الاتجاه) أفقي للجداول الواسعة.",
                "en": "Landscape suits wide tables."
          },
          {
                "ar": "(التكرار) للعناوين في الطباعة ضروري للجداول الطويلة.",
                "en": "Repeating headers is essential for long tables on paper."
          },
          {
                "ar": "(الملف) النهائي بيتحفظ باسم فيه التاريخ والموضوع.",
                "en": "The final file is saved with the date and subject in its name."
          },
          {
                "ar": "(المراجعة) على الورق بتكشف أخطاء الأرقام أسرع.",
                "en": "A paper review catches number errors faster."
          },
          {
                "ar": "(المعادلات) بتتوثق بتعليق يشرح الغرض منها.",
                "en": "Formulas are documented with a comment explaining their purpose."
          },
          {
                "ar": "(الأعمدة المساعدة) بتتشال بعد التأكد من النتيجة.",
                "en": "Helper columns are removed once the result is verified."
          },
          {
                "ar": "(النسخة) النهائية بتتقفل بكلمة سر عشان محدش يعدل.",
                "en": "The final copy is locked with a password so nobody edits it."
          },
          {
                "ar": "(التسليم) بيشمل ملف البيانات وملف التقارير.",
                "en": "Handover includes the data file and the report file."
          },
          {
                "ar": "(المصنف) اللي فيه شيتات كتير بيتوثق بشيت فهرس.",
                "en": "A workbook with many sheets gets an index sheet."
          },
          {
                "ar": "(أسماء الشيتات) بتتوضح بالغرض مش برقم.",
                "en": "Sheet names state the purpose, not a number."
          },
          {
                "ar": "(الألوان) في التبويبات بتساعد في التنقل.",
                "en": "Colour on the sheet tabs helps navigation."
          },
          {
                "ar": "(التجميع) في التبويبات بيعمل مجموعة قابلة للطي.",
                "en": "Grouping sheet tabs makes a collapsible set."
          },
          {
                "ar": "(النوافذ) المتعددة بتسمح بمقارنة شيتين.",
                "en": "Several windows let you compare two sheets."
          },
          {
                "ar": "(عرض الصفحات) بيفيد في مراجعة الشكل قبل الطباعة.",
                "en": "Page Layout view helps check the look before printing."
          },
          {
                "ar": "(الرسم) الواحد أوضح من عشرة في التقرير.",
                "en": "One chart reads clearer than ten in a report."
          },
          {
                "ar": "(الألوان) في التقرير بتعني معنى واحد ثابت.",
                "en": "Colours in a report keep one fixed meaning."
          },
          {
                "ar": "(الوحدات) لازم تكون مكتوبة في العنوان أو الترويسة.",
                "en": "Units belong in the title or the header."
          },
          {
                "ar": "(الأرقام) بتتقرب لخانتين عشريتين في التقرير.",
                "en": "Report figures round to two decimals."
          },
          {
                "ar": "(المصدر) بيتكتب تحت الجدول.",
                "en": "The source goes under the table."
          },
          {
                "ar": "(التاريخ) على التقرير ضروري لمعرفة الحداثة.",
                "en": "The date on a report is essential to know how current it is."
          },
          {
                "ar": "(المراجعة) من شخص تاني قبل التسليم بتكشف الأخطاء.",
                "en": "A second reader before handover catches the mistakes."
          },
          {
                "ar": "(النسخة) الاحتياطية على سحابة أو فلاشة.",
                "en": "A backup copy goes to cloud storage or a stick."
          }
    ],
    discipline: [
          {
                "ar": "(العمود) بيعرض قيمته بعنوان واضح، والوحدة في العنوان.",
                "en": "A column shows one value with a clear header, and the unit in the header."
          },
          {
                "ar": "(الصف) للعنصر الواحد، والعمود للحقل الواحد، وده أساس الجدول الصح.",
                "en": "A row is one record and a column one field; that is the basis of a sound table."
          },
          {
                "ar": "(الجدول) لازم يبقى مستطيل كامل من غير صفوف أو أعمدة فاضية.",
                "en": "A table is a complete rectangle with no blank rows or columns."
          },
          {
                "ar": "(العنوان) في صف واحد بس، والدمج مش مستحسن فوق البيانات.",
                "en": "One header row only, and merged cells above data are a bad idea."
          },
          {
                "ar": "(البيانات) بتبدأ من صف واحد تحت العنوان على طول.",
                "en": "Data starts on the row directly under the header."
          },
          {
                "ar": "(الخلايا المدمجة) في البيانات بتمنع الفرز والفلتر.",
                "en": "Merged cells in data block sorting and filtering."
          },
          {
                "ar": "(التنسيق) بيتطبق على العمود كله مش على خلية واحدة.",
                "en": "Formatting applies to the whole column, not one cell."
          },
          {
                "ar": "(الأرقام) بتتنسق بفاصل الآلاف عشان تتقري.",
                "en": "Numbers take a thousands separator so they can be read."
          },
          {
                "ar": "(التاريخ) بتنسيق واحد في العمود كله.",
                "en": "Dates use one format down the column."
          },
          {
                "ar": "(النصوص) بتتظبط على اليمين لو عربي، والرقم على الشمال أو اليمين حسب الإعداد.",
                "en": "Text aligns right in Arabic, and numbers follow the sheet's direction setting."
          },
          {
                "ar": "(العناوين) بتتنسق بغامق وخلفية مختلفة عن البيانات.",
                "en": "Headers are bold with a different fill from the data."
          },
          {
                "ar": "(الصفوف) بتتبادل الألوان لو الجدول طويل، وده بيسهل القراءة.",
                "en": "Alternating row colour helps on a long table."
          },
          {
                "ar": "(الحدود) بتفصل الجدول عن باقي الشيت.",
                "en": "Borders separate the table from the rest of the sheet."
          },
          {
                "ar": "(التجميد) للعنوان بيمنع اللخبطة وانت بتنزل.",
                "en": "Freezing the header stops confusion as you scroll."
          },
          {
                "ar": "(الفلتر) في العنوان بيسهل الوصول لصف معين.",
                "en": "A filter on the header makes one row easy to reach."
          },
          {
                "ar": "(الفرز) بيتأكد قبل تطبيقه لأنه بيغير ترتيب الصفوف.",
                "en": "Sorting deserves a check first because it reorders the rows."
          },
          {
                "ar": "(الفرز) على عمود واحد بس لو مش متأكد من العلاقات.",
                "en": "Sort on one column only unless you are sure of the relationships."
          },
          {
                "ar": "(النسخ) قبل الفرز بيحمي من الترتيب الغلط.",
                "en": "A copy before sorting protects against the wrong order."
          },
          {
                "ar": "(التكرار) بيتشال بـ (إزالة التكرارات) أو بيتكشف بـ COUNTIF.",
                "en": "Duplicates are removed with Remove Duplicates or found with COUNTIF."
          },
          {
                "ar": "(القيم الشاذة) بتتكشف بالرسم أو بالانحراف المعياري.",
                "en": "Outliers show up in a chart or by the standard deviation."
          },
          {
                "ar": "(الفجوات) في البيانات بتتكشف بالفلتر على (فارغ).",
                "en": "Gaps in data are found by filtering for blanks."
          },
          {
                "ar": "(التحقق) من المدخلات بيوفر وقت التصحيح.",
                "en": "Validating the input saves correction time later."
          },
          {
                "ar": "(القوائم) المنسدلة بتمنع الأخطاء في الأسماء.",
                "en": "Drop-down lists stop names being typed wrongly."
          },
          {
                "ar": "(الأسماء) بتتوحد في جدول مرجعي وبتتنادى بـ VLOOKUP.",
                "en": "Names are kept in one reference table and looked up."
          },
          {
                "ar": "(المراجع) بين الشيتات بتتوثق في شيت فهرس.",
                "en": "References between sheets are documented on an index sheet."
          },
          {
                "ar": "(الألوان) في التنسيق الشرطي بتوضح الحالة: أحمر متأخر، أخضر مكتمل.",
                "en": "Conditional colours show status: red late, green done."
          },
          {
                "ar": "(التنسيق الشرطي) على صف كامل بمعادلة على عمود واحد.",
                "en": "A whole row can be coloured from a formula on one column."
          },
          {
                "ar": "(الطباعة) بتحتاج منطقة محددة وعناوين متكررة.",
                "en": "Printing needs a set area and repeated headers."
          },
          {
                "ar": "(المراجعة) بالعين على الورق بتكشف الأخطاء أسرع.",
                "en": "A paper review catches mistakes faster."
          },
          {
                "ar": "(التوثيق) في شيت منفصل بيشرح كل عمود ومصدره.",
                "en": "A separate sheet documents each column and where it came from."
          },
          {
                "ar": "(النسخة) النهائية بتتقفل ومتتعدلش.",
                "en": "The final copy is locked and not edited."
          },
          {
                "ar": "(الأرشفة) باسم وتاريخ في مجلد منظم.",
                "en": "Archiving uses a name and a date in an organised folder."
          },
          {
                "ar": "(الملف) بيتحفظ على السحابة كنسخة احتياطية.",
                "en": "The file is saved to the cloud as a backup."
          },
          {
                "ar": "(المشاركة) بصلاحية قراءة للتقارير وكتابة للبيانات.",
                "en": "Sharing gives read access to reports and write access to data."
          },
          {
                "ar": "(التحديث) من المصدر بيتم قبل أي تقرير.",
                "en": "Refresh from the source before any report."
          },
          {
                "ar": "(الأرقام) في التقرير بتتراجع مع المصدر.",
                "en": "Report figures are checked against the source."
          },
          {
                "ar": "(الفرق) بين الخطتين بيتحسب بمعادلة واضحة.",
                "en": "The difference between two plans is a clear formula."
          },
          {
                "ar": "(السيناريوهات) بتتحسب في أعمدة منفصلة عشان المقارنة.",
                "en": "Scenarios sit in separate columns for comparison."
          },
          {
                "ar": "(الحساسية) بتتحسب بتغيير قيمة واحدة ومشاهدة الأثر.",
                "en": "Sensitivity is tested by changing one value and watching the effect."
          },
          {
                "ar": "(التحقق) من الإجمالي بمجموع الأجزاء.",
                "en": "Check the total against the sum of the parts."
          },
          {
                "ar": "(الفروق) الصغيرة في التقريب بتتجمع، فاستخدم ROUND قبل الجمع.",
                "en": "Small rounding differences accumulate, so ROUND before summing."
          },
          {
                "ar": "(المعادلة) الواحدة أسهل في المراجعة من عشرة أعمدة.",
                "en": "One clear formula is easier to review than ten columns."
          },
          {
                "ar": "(الأعمدة المساعدة) بتتحط على جنب وبتتشال بعد المراجعة.",
                "en": "Helper columns sit to one side and come out after review."
          },
          {
                "ar": "(الأخطاء) بتتكشف بـ (تقييم المعادلة) و(تدقيق المعادلات).",
                "en": "Errors are found with Evaluate Formula and Trace Precedents."
          },
          {
                "ar": "(المراجع) المكسورة بتطلع #REF!، وبتصلح بالبحث عن المصدر.",
                "en": "#REF! means a broken reference, fixed by finding the source."
          },
          {
                "ar": "(الصيغ) بتبان بـ Ctrl+` قبل التسليم.",
                "en": "Formulas are shown with Ctrl+` before handover."
          },
          {
                "ar": "(الحماية) بتمنع التعديل الغلط في التقارير النهائية.",
                "en": "Protection prevents wrong edits on final reports."
          },
          {
                "ar": "(التوقيع) أو الختم على التقرير المطبوع حسب سياسة المركز.",
                "en": "The printed report carries a signature or stamp per the centre's policy."
          },
          {
                "ar": "(التسليم) بيشمل الملف والنسخة المطبوعة لو مطلوب.",
                "en": "Handover includes the file and a printed copy when asked."
          },
          {
                "ar": "(الاسم) الواضح للملف بيسهل الرجوع له بعد شهور.",
                "en": "A clear file name makes it findable months later."
          },
          {
                "ar": "(النسخة) الورقية بتتراجع قبل التوقيع.",
                "en": "The paper copy is checked before signing."
          },
          {
                "ar": "(التاريخ) على الملف والطبعة لازم يتطابقوا.",
                "en": "The date on the file and the print must match."
          },
          {
                "ar": "(المسودة) بتتميز بوضوح عن النهائية.",
                "en": "A draft is clearly marked apart from the final."
          },
          {
                "ar": "(المراجعة) مع الزميل بتكشف العمى الوظيفي.",
                "en": "A colleague's read catches what you cannot see."
          },
          {
                "ar": "(التعديل) بعد التسليم بيتوثق في سجل تغييرات.",
                "en": "Changes after handover go in a change log."
          },
          {
                "ar": "(السجل) بيسهل معرفة مين غير إيه وامتى.",
                "en": "The log shows who changed what and when."
          },
          {
                "ar": "(النسخ) القديمة بتتحفظ في مجلد أرشيف.",
                "en": "Old copies stay in an archive folder."
          },
          {
                "ar": "(الخصوصية) في الملفات اللي فيها بيانات طلاب لازم تتحمي.",
                "en": "Files holding student data need protecting."
          },
          {
                "ar": "(كلمة السر) بتتبعت في قناة تانية غير الملف.",
                "en": "A password goes through a different channel than the file."
          },
          {
                "ar": "(البيانات) الحساسة بتتشال قبل مشاركة الملف خارج المركز.",
                "en": "Sensitive data comes out before the file leaves the centre."
          },
          {
                "ar": "(الملف) بيتفتح على جهاز تاني للتأكد من التنسيق.",
                "en": "The file is opened on another machine to check the layout."
          },
          {
                "ar": "(الطباعة) بتتراجع أول صفحة قبل طباعة الباقي.",
                "en": "The first page is checked before printing the rest."
          },
          {
                "ar": "(الحبر) والورق بيتحسبوا في خطة العمل.",
                "en": "Ink and paper count in the work plan."
          },
          {
                "ar": "(النسخ) الاحتياطية بتتراجع كل فترة عشان تتأكد إنها تفتح.",
                "en": "Backups are checked periodically to make sure they open."
          },
          {
                "ar": "(الملف) التالف بيتصلح بـ (فتح وإصلاح).",
                "en": "A damaged file is repaired with Open and Repair."
          },
          {
                "ar": "(النسخة) الاحتياطية بتنجي في حالة التلف.",
                "en": "The backup is what saves you when a file is damaged."
          },
          {
                "ar": "(الأرشفة) السنوية بتنقل الملفات القديمة لمجلد منفصل.",
                "en": "An annual archive moves old files to their own folder."
          },
          {
                "ar": "(الأسماء) في الملفات بتتبع قاعدة واحدة زي السنة_الشهر_الموضوع.",
                "en": "File names follow one rule, such as year_month_subject."
          },
          {
                "ar": "(المجلدات) بتنظم بالمشروع أو السنة مش بالشخص.",
                "en": "Folders organise by project or year, not by person."
          },
          {
                "ar": "(البحث) بيلاقي الملف أسرع لو الاسم واضح.",
                "en": "Search finds a file faster when the name is clear."
          },
          {
                "ar": "(النسخ) المتعددة بتتشال بعد الدمج عشان مفيش لبس.",
                "en": "Duplicate copies are removed after merging so nothing is ambiguous."
          },
          {
                "ar": "(المراجعة) الأخيرة على الورق هي اللي بتكشف الأخطاء المطبعية.",
                "en": "The final paper read is what catches the typos."
          },
          {
                "ar": "(التسليم) في الميعاد أهم من الكمال في التفاصيل.",
                "en": "Delivering on time matters more than perfecting the details."
          },
          {
                "ar": "(النسخة) اللي بتتسلم لازم تكون اللي اتراجعت.",
                "en": "The copy handed over must be the one that was checked."
          },
          {
                "ar": "(الأرشفة) بتوفر وقت كبير لما تحتاج ترجع لشغل قديم.",
                "en": "Archiving saves hours when you need old work again."
          },
          {
                "ar": "(الملف) المفتوح على جهازين بيسبب تعارض، فاتأكد مين شغال.",
                "en": "A file open on two machines conflicts, so check who is working."
          },
          {
                "ar": "(التعاون) بيحتاج اتفاق على الأعمدة قبل الشغل.",
                "en": "Co-authoring needs the columns agreed before work starts."
          },
          {
                "ar": "(المراجعة) المشتركة بتحتاج نسخة واحدة معتمدة.",
                "en": "A shared review needs one agreed copy."
          },
          {
                "ar": "(التغييرات) بتتوثق باسم الشخص والتاريخ.",
                "en": "Changes carry the person's name and the date."
          },
          {
                "ar": "(المسؤولية) واضحة لما كل عمود له مالك.",
                "en": "Ownership is clear when each column has an owner."
          },
          {
                "ar": "(الجودة) بتتحقق بالمراجعة المزدوجة.",
                "en": "Quality comes from a double review."
          },
          {
                "ar": "(السرعة) مش بديل عن الدقة في الأرقام.",
                "en": "Speed is no substitute for accuracy in numbers."
          },
          {
                "ar": "(الملف) الصح بيوفر ساعات، والملف الغلط بيكلف أيام.",
                "en": "The right file saves hours; the wrong one costs days."
          }
    ],
    basics: [
          {
                "ar": "(الخلية النشطة) هي اللي المؤشر عليها، والكتابة بتروحلها.",
                "en": "The active cell is the one the cursor is on, and typing goes there."
          },
          {
                "ar": "(شريط الصيغة) بيعرض محتوى الخلية، والمعادلة بتظهر كاملة فيه.",
                "en": "The formula bar shows the cell's content, and a formula shows in full there."
          },
          {
                "ar": "(مربع الاسم) بيعرض عنوان الخلية، وبتكتب فيه للانتقال السريع.",
                "en": "The Name Box shows the address and accepts a typed jump."
          },
          {
                "ar": "(ورقة العمل) = الشيت، والمصنف = الملف اللي فيه شيتات.",
                "en": "A worksheet is one sheet; a workbook is the file that holds them."
          },
          {
                "ar": "(الصف) بيتحدد بالضغط على رقمه، والعمود بحرفه.",
                "en": "A row is selected by its number and a column by its letter."
          },
          {
                "ar": "(نطاق) بيتحدد بالسحب أو بكتابة A1:C10 في مربع الاسم.",
                "en": "A range is selected by dragging or by typing A1:C10 in the Name Box."
          },
          {
                "ar": "(الخلية) ممكن تحتوي رقم أو نص أو تاريخ أو معادلة، ومش أكتر من نوع.",
                "en": "A cell holds a number, text, a date or a formula, one of them."
          },
          {
                "ar": "(المحتوى) بيظهر في شريط الصيغة، والقيمة المعروضة ممكن تكون مختلفة.",
                "en": "The content shows in the formula bar, and the displayed value can differ."
          },
          {
                "ar": "(تنسيق الخلية) بيغير العرض مش القيمة.",
                "en": "Cell formatting changes the display, not the value."
          },
          {
                "ar": "(التاريخ) بيتحول لرقم لو غيرت التنسيق لرقم.",
                "en": "A date becomes a number when you switch the format to number."
          },
          {
                "ar": "(النص) الطويل بيمتد على الخلية اللي جنبها لو فاضية.",
                "en": "Long text spills into the next cell when that cell is empty."
          },
          {
                "ar": "(التفاف النص) من (تنسيق الخلايا) ثم (محاذاة).",
                "en": "Wrap text is in Format Cells then Alignment."
          },
          {
                "ar": "(دمج وتوسيط) بيوسع الخلية على كذا عمود، وبيصعّب الفرز.",
                "en": "Merge and Centre spans several columns and makes sorting harder."
          },
          {
                "ar": "(الحدود) بتظهر في الطباعة، والخلفية كذلك.",
                "en": "Borders and fills both print."
          },
          {
                "ar": "(التعبئة) بالسحب بتنسخ القيمة أو تكمل السلسلة.",
                "en": "Fill by dragging copies the value or continues a series."
          },
          {
                "ar": "(السلسلة) بتتكمل لو الرقمين متتاليين، زي 1 و2.",
                "en": "A series continues when the first two numbers step by one."
          },
          {
                "ar": "(التعبئة) بتكمل الشهور والأيام لو كتبت واحد وشديت.",
                "en": "Fill continues months and weekdays from one entry."
          },
          {
                "ar": "(مقبض التعبئة) هو المربع الصغير في زاوية الخلية.",
                "en": "The fill handle is the small square at the cell's corner."
          },
          {
                "ar": "(النسخ) بالسحب بيسأل لو عايز تنسخ أو تكمل السلسلة.",
                "en": "Dragging asks whether to copy or continue the series."
          },
          {
                "ar": "(Alt) مع السحب بيفتح خيارات التعبئة.",
                "en": "Alt while dragging opens the fill options."
          },
          {
                "ar": "(الحذف) بـ Delete بيمسح المحتوى ويسيب التنسيق.",
                "en": "Delete clears the content and keeps the formatting."
          },
          {
                "ar": "(مسح الكل) بيمسح المحتوى والتنسيق والتعليقات.",
                "en": "Clear All removes content, formatting and comments."
          },
          {
                "ar": "(إدراج صف) بيدفع اللي تحته لتحت.",
                "en": "Inserting a row pushes what is below it down."
          },
          {
                "ar": "(حذف صف) بيقرب اللي تحته لفوق.",
                "en": "Deleting a row pulls what is below it up."
          },
          {
                "ar": "(إدراج عمود) بيدفع اللي على اليمين.",
                "en": "Inserting a column pushes what is to the right."
          },
          {
                "ar": "(اختصار الإدراج) بـ Ctrl+Shift+= لإدراج خلايا.",
                "en": "Ctrl+Shift+= inserts cells."
          },
          {
                "ar": "(اختصار الحذف) بـ Ctrl+- لحذف خلايا.",
                "en": "Ctrl+- deletes cells."
          },
          {
                "ar": "(نسخ الشيت) بالسحب مع Ctrl.",
                "en": "Copying a sheet is a drag with Ctrl."
          },
          {
                "ar": "(نقل الشيت) بالسحب في التبويبات.",
                "en": "Sheets move by dragging their tabs."
          },
          {
                "ar": "(تبويب الشيت) بيتلون من (لون التبويب).",
                "en": "A sheet tab takes a colour from Tab Color."
          },
          {
                "ar": "(إخفاء الشيت) من (الشيت) ثم (إخفاء).",
                "en": "Hide a sheet from the Sheet menu."
          },
          {
                "ar": "(حماية الشيت) بتمنع التعديل وبتسمح بالقراءة.",
                "en": "Protecting a sheet blocks edits and allows reading."
          },
          {
                "ar": "(النافذة) ممكن تتقسم لعرض جزء ثابت.",
                "en": "The window can split to keep part of the sheet in view."
          },
          {
                "ar": "(التكبير) بيتم من شريط الحالة أو بـ Ctrl+عجلة الماوس.",
                "en": "Zoom is on the status bar or with Ctrl+wheel."
          },
          {
                "ar": "(شريط الحالة) بيوري المجموع والمتوسط للخلايا المحددة.",
                "en": "The status bar shows the sum and average of the selection."
          },
          {
                "ar": "(التحديد) بالسهم مع Shift بيمدد النطاق.",
                "en": "Shift with the arrow keys extends the selection."
          },
          {
                "ar": "(الانتقال) لآخر خلية مستخدمة بـ Ctrl+End.",
                "en": "Ctrl+End jumps to the last used cell."
          },
          {
                "ar": "(الصفوف المخفية) بتظهر مع (تحديد الكل) ثم (إظهار).",
                "en": "Hidden rows return with Select All then Unhide."
          },
          {
                "ar": "(العمود المخفي) بيتظهر من (تنسيق) ثم (إظهار).",
                "en": "A hidden column returns from Format then Unhide."
          },
          {
                "ar": "(العرض التلقائي) للعمود بالدبل كليك على حدوده.",
                "en": "Double-clicking the column edge autofits the width."
          },
          {
                "ar": "(الارتفاع التلقائي) للصف من (تنسيق) ثم (ارتفاع تلقائي).",
                "en": "Row height autofits from Format then AutoFit."
          },
          {
                "ar": "(الخلايا) اللي فيها خطأ بتظهر بمثلث أخضر في الزاوية.",
                "en": "Cells with a problem show a green triangle in the corner."
          }
    ]
  },
  powerpoint: {
      "shortcuts": [
          {
              "ar": "Ctrl+N بيبدأ عرض جديد.",
              "en": "Ctrl+N starts a new presentation."
          },
          {
              "ar": "Ctrl+M بيضيف شريحة جديدة بعد الشريحة الحالية.",
              "en": "Ctrl+M adds a new slide after the current one."
          },
          {
              "ar": "Ctrl+D بينسخ الشريحة المحددة.",
              "en": "Ctrl+D duplicates the selected slide."
          },
          {
              "ar": "Ctrl+S بيحفظ، وF12 (حفظ باسم).",
              "en": "Ctrl+S saves, and F12 opens Save As."
          },
          {
              "ar": "Ctrl+P بيطبع، وCtrl+F2 معاينة الطباعة.",
              "en": "Ctrl+P prints, and Ctrl+F2 opens print preview."
          },
          {
              "ar": "Ctrl+Z يرجّع، وCtrl+Y يرجّع الخطوة.",
              "en": "Ctrl+Z undoes, and Ctrl+Y redoes."
          },
          {
              "ar": "Ctrl+C وCtrl+V ينسخوا ويلزقوا، وCtrl+X يقص.",
              "en": "Ctrl+C and Ctrl+V copy and paste, and Ctrl+X cuts."
          },
          {
              "ar": "Ctrl+F يفتح البحث في النص.",
              "en": "Ctrl+F opens the search in the text."
          },
          {
              "ar": "Ctrl+H بيستبدل نص بنص.",
              "en": "Ctrl+H replaces text with text."
          },
          {
              "ar": "Ctrl+A بيحدد كل العناصر في الشريحة، ومرة تانية كل الشرائح في الجزء الجانبي.",
              "en": "Ctrl+A selects every object on the slide, and in the pane every slide."
          },
          {
              "ar": "F5 بيبدأ العرض من الأول.",
              "en": "F5 starts the show from the beginning."
          },
          {
              "ar": "Shift+F5 بيبدأ العرض من الشريحة الحالية.",
              "en": "Shift+F5 starts the show from the current slide."
          },
          {
              "ar": "Alt+F5 بيبدأ عرض الحاضر (Presenter View).",
              "en": "Alt+F5 starts Presenter View."
          },
          {
              "ar": "Esc بيوقف العرض.",
              "en": "Esc stops the show."
          },
          {
              "ar": "B بيخلي الشاشة سوداء أثناء العرض، ونفس المفتاح بيرجّعها.",
              "en": "B blacks the screen during a show, and the same key brings it back."
          },
          {
              "ar": "W بيخلي الشاشة بيضاء أثناء العرض.",
              "en": "W whites the screen during a show."
          },
          {
              "ar": "رقم ثم Enter بينط لشريحة برقمها أثناء العرض.",
              "en": "Type a number then Enter to jump to that slide during a show."
          },
          {
              "ar": "Ctrl+L بيبدأ العرض من الشريحة الحالية في وضع الليزر.",
              "en": "Ctrl+L turns the pointer into a laser during a show."
          },
          {
              "ar": "Ctrl+P بيحوّل المؤشر لقلم أثناء العرض، وCtrl+A لسهم.",
              "en": "Ctrl+P turns the pointer into a pen during a show, and Ctrl+A back to an arrow."
          },
          {
              "ar": "Ctrl+E بيمسح الرسم بالقلم أثناء العرض.",
              "en": "Ctrl+E erases the pen marks during a show."
          },
          {
              "ar": "Ctrl+T بيفتح شاشة الخط أثناء العرض.",
              "en": "Ctrl+T opens the font dialog during a show."
          },
          {
              "ar": "Ctrl+Shift+F5 بيفتح (عرض شرائح مخصص).",
              "en": "Ctrl+Shift+F5 opens a custom slide show."
          },
          {
              "ar": "Ctrl+K بيحط رابط على النص أو الشكل المحدد.",
              "en": "Ctrl+K puts a link on the selected text or shape."
          },
          {
              "ar": "Ctrl+Shift+C بينسخ التنسيق، وCtrl+Shift+V بيلزقه.",
              "en": "Ctrl+Shift+C copies formatting, and Ctrl+Shift+V applies it."
          },
          {
              "ar": "Ctrl+Shift+G بيجمّع العناصر المحددة، وCtrl+Shift+H بيفكها.",
              "en": "Ctrl+Shift+G groups the selection, and Ctrl+Shift+H ungroups it."
          },
          {
              "ar": "Ctrl+G بيفتح (ترتيب) لترتيب العناصر للأمام والخلف.",
              "en": "Ctrl+G opens Arrange to move objects forward and back."
          },
          {
              "ar": "Alt+Shift+السهم لفوق أو لتحت بينقل الشريحة في الترتيب.",
              "en": "Alt+Shift+Up or Down moves the slide in the order."
          },
          {
              "ar": "Ctrl+Shift+D بيضيف شريحة بنفس تنسيق الشريحة الحالية.",
              "en": "Ctrl+Shift+D adds a slide with the current slide's layout."
          },
          {
              "ar": "Tab بينقل بين العناصر في الشريحة، وShift+Tab بيرجّع.",
              "en": "Tab moves between objects on a slide, and Shift+Tab goes back."
          },
          {
              "ar": "Enter بيدخل جوه العنصر المحدد لتعديل النص.",
              "en": "Enter goes inside the selected object to edit its text."
          },
          {
              "ar": "F2 بيدخل جوه العنصر المحدد زي Enter.",
              "en": "F2 goes inside the selected object, like Enter."
          },
          {
              "ar": "Ctrl+Enter بينقل للعنصر اللي بعده في نفس الشريحة.",
              "en": "Ctrl+Enter moves to the next placeholder on the slide."
          },
          {
              "ar": "Ctrl+Shift+Enter بينقل لآخر عنصر في الشريحة.",
              "en": "Ctrl+Shift+Enter moves to the last placeholder on the slide."
          },
          {
              "ar": "Ctrl+Space بيمسح التنسيق اليدوي من النص المحدد.",
              "en": "Ctrl+Space clears manual formatting from the selection."
          },
          {
              "ar": "Ctrl+Shift+> بيكبّر الخط، وCtrl+Shift+< بيصغّره.",
              "en": "Ctrl+Shift+> grows the font, and Ctrl+Shift+< shrinks it."
          },
          {
              "ar": "Ctrl+B وCtrl+I وCtrl+U للتنسيق الغامق والمائل والتحته خط.",
              "en": "Ctrl+B, Ctrl+I and Ctrl+U apply bold, italic and underline."
          },
          {
              "ar": "Ctrl+E بيوسّط النص، وCtrl+L وCtrl+R للشمال واليمين.",
              "en": "Ctrl+E centres text, Ctrl+L aligns left, Ctrl+R aligns right."
          },
          {
              "ar": "Ctrl+J بيضبط النص من الناحيتين.",
              "en": "Ctrl+J justifies the text."
          },
          {
              "ar": "Ctrl+Shift+8 بيوري علامات التنسيق.",
              "en": "Ctrl+Shift+8 shows formatting marks."
          },
          {
              "ar": "Ctrl+F1 بيخفي أو يظهر الشريط العلوي.",
              "en": "Ctrl+F1 hides or shows the ribbon."
          },
          {
              "ar": "Alt+Q بيفتح (قول لي) للوصول لأي أمر بالاسم.",
              "en": "Alt+Q opens Tell Me to reach any command by name."
          },
          {
              "ar": "F7 بيدقق الإملاء والنحو.",
              "en": "F7 runs the spelling and grammar check."
          },
          {
              "ar": "Ctrl+Shift+; بيفتح (محرر المعادلات) في بعض النسخ، والأسهل Alt+=.",
              "en": "Alt+= opens the equation editor."
          },
          {
              "ar": "Ctrl+Shift+Alt+M بيضيف تعليق.",
              "en": "Ctrl+Shift+Alt+M adds a comment."
          },
          {
              "ar": "Ctrl+Shift+E بيفتح (تنسيق الخلفية) للشريحة.",
              "en": "Ctrl+Shift+E opens the slide background formatting."
          },
          {
              "ar": "Ctrl+Shift+V بيلزق النص من غير تنسيقه.",
              "en": "Ctrl+Shift+V pastes text without its formatting."
          },
          {
              "ar": "Ctrl+Alt+M بيدخل تعليق جوه النص في بعض النسخ.",
              "en": "Ctrl+Alt+M inserts a comment inside the text in some versions."
          },
          {
              "ar": "Ctrl+Alt+Shift+O بيفتح (مخطط تفصيلي) في بعض النسخ.",
              "en": "Ctrl+Alt+Shift+O opens the outline in some versions."
          },
          {
              "ar": "Ctrl+Shift+Tab بينقل بين علامات تبويب الشريط.",
              "en": "Ctrl+Shift+Tab moves between ribbon tabs."
          },
          {
              "ar": "F6 بينقل التركيز بين أجزاء النافذة.",
              "en": "F6 moves focus between parts of the window."
          },
          {
              "ar": "Shift+F3 بيغير حالة الأحرف في النص المحدد.",
              "en": "Shift+F3 changes the case of the selection."
          },
          {
              "ar": "Ctrl+Shift+W بيعمل تحته خط للنص بس من غير المسافات.",
              "en": "Ctrl+Shift+W underlines words only, not the spaces."
          },
          {
              "ar": "Ctrl+= وCtrl+Shift+= للخط السفلي والعلوي.",
              "en": "Ctrl+= and Ctrl+Shift+= give subscript and superscript."
          },
          {
              "ar": "Ctrl+D في وضع العرض بيقفل القلم مش بينسخ شريحة.",
              "en": "Ctrl+D during a show does not duplicate; the slide pane shortcut is for editing."
          },
          {
              "ar": "Ctrl+Shift+F بيفتح شاشة الخط في الشريحة.",
              "en": "Ctrl+Shift+F opens the Font dialog on the slide."
          },
          {
              "ar": "Alt+F10 بيفتح جزء التحديد لاختيار العناصر.",
              "en": "Alt+F10 opens the Selection pane to pick objects."
          },
          {
              "ar": "Ctrl+Shift+Alt+P بيثبت موضع شريط الأدوات السريع.",
              "en": "Ctrl+Shift+Alt+P pins the Quick Access Toolbar."
          },
          {
              "ar": "Ctrl+Shift+Alt+E بيفتح محرر المعادلات في بعض النسخ.",
              "en": "Ctrl+Shift+Alt+E opens the equation editor in some versions."
          },
          {
              "ar": "F10 بيروح لقائمة الشريط، والأسهم بينقلوا.",
              "en": "F10 goes to the ribbon and the arrows move inside it."
          },
          {
              "ar": "Alt+F4 بيقفل البرنامج، وCtrl+F4 بيقفل العرض.",
              "en": "Alt+F4 closes the program, and Ctrl+F4 closes the presentation."
          }
      ],
      "rules": [
          {
              "ar": "(تخطيط الشريحة) هو اللي بيحدد أماكن العناصر، و(إعادة تعيين) بترجّع الشريحة للتخطيط.",
              "en": "Slide Layout places the placeholders, and Reset puts the slide back to that layout."
          },
          {
              "ar": "(النسخة الرئيسية) بتمسك الخط والألوان لكل الشرائح: عدّل فيها مرة بدل كل شريحة.",
              "en": "The Slide Master holds the font and colours for every slide: change it once instead of slide by slide."
          },
          {
              "ar": "(نمط التنسيق) في الجزء الجانبي بيعيد استخدام شكل عنصر جاهز.",
              "en": "The format painter in the pane reuses a ready-made look."
          },
          {
              "ar": "(محاذاة) العناصر من (تنسيق) ثم (محاذاة) بتمنع الأشكال اللي مش مظبوطة.",
              "en": "Align on the Format tab stops shapes sitting crooked."
          },
          {
              "ar": "(توزيع أفقي) بيساوي المسافات بين العناصر، وده أسرع من السحب بالإيد.",
              "en": "Distribute Horizontally equalises the gaps, faster than dragging by hand."
          },
          {
              "ar": "(شبكة) و(دليل) بيظهروا من (عرض) وبيساعدوا في الترتيب.",
              "en": "Gridlines and Guides on the View tab help with alignment."
          },
          {
              "ar": "(تكبير) بـ Ctrl+عجلة الماوس بيغيّر حجم العرض مش حجم النص.",
              "en": "Ctrl+wheel zooms the view, not the text."
          },
          {
              "ar": "(ملاحظات المتحدث) بتتحفظ مع الشريحة وبتطلع في عرض الحاضر.",
              "en": "Speaker notes are saved with the slide and show in Presenter View."
          },
          {
              "ar": "(تسجيل العرض) بيحفظ الصوت والتوقيت لكل شريحة.",
              "en": "Record Slide Show saves narration and timing per slide."
          },
          {
              "ar": "(الانتقالات) للشريحة، و(الحركات) للعناصر جواها؛ الاتنين مش نفس الحاجة.",
              "en": "Transitions are for slides, animations for the objects on them; they are not the same thing."
          },
          {
              "ar": "(انتقال) على كل الشرائح بيبان احترافي، و(عشوائي) بيبان غير منظم.",
              "en": "One transition across all slides reads as care; random ones read as noise."
          },
          {
              "ar": "(مدة) الانتقال الطويلة بتضايق، والنصف ثانية عادة كافية.",
              "en": "A long transition annoys; half a second is usually enough."
          },
          {
              "ar": "(بدء الحركة عند النقر) هو الافتراضي، و(مع السابق) بيمشي مع العنصر اللي قبله.",
              "en": "Animations start on click by default; With Previous runs alongside the one before."
          },
          {
              "ar": "(جزء النص) مش بيتحرك زي الشكل؛ لازم تحدد السطر أو الكلمة الأول.",
              "en": "A text paragraph does not animate like a shape: select the line or word first."
          },
          {
              "ar": "(خيارات التأثير) بتحدد اتجاه دخول الحركة.",
              "en": "Effect Options set the direction an animation enters from."
          },
          {
              "ar": "(جزء الحركة) في الجزء الجانبي بيوريك ترتيب الحركات وبتشيل وتنقل.",
              "en": "The Animation Pane shows the order, and lets you delete and reorder."
          },
          {
              "ar": "(إعادة ترتيب) الحركة من الجزء الجانبي بالسحب مش من الشريحة.",
              "en": "Reorder animations by dragging in the pane, not on the slide."
          },
          {
              "ar": "(نص بديل) لكل صورة ضروري لقارئ الشاشة، ومن (تنسيق الصورة) ثم (نص بديل).",
              "en": "Alt text on every picture matters for screen readers; it lives in Picture Format, Alt Text."
          },
          {
              "ar": "(ترتيب القراءة) في (تسهيل الوصول) بيحدد الترتيب اللي قارئ الشاشة بيمشي بيه.",
              "en": "Reading Order in Accessibility sets the order a screen reader follows."
          },
          {
              "ar": "(فحص التسهيل) بيلاقي الصور اللي من غير نص بديل والعناوين الناقصة.",
              "en": "The Accessibility Checker finds pictures without alt text and missing titles."
          },
          {
              "ar": "(الشرائح المخفية) بـ (إخفاء الشريحة) مش بتتشال من الملف، مش هتتعرض في العرض بس.",
              "en": "Hide Slide does not delete the slide; it just skips it in the show."
          },
          {
              "ar": "(عرض مخصص) بيختار مجموعة شرائح لعرض معين من نفس الملف.",
              "en": "A custom show picks a set of slides for a particular audience from the same file."
          },
          {
              "ar": "(الوقت التلقائي) من (انتقالات) ثم (بعد) بينقل الشريحة لوحده.",
              "en": "Timing under Transitions advances the slide on its own."
          },
          {
              "ar": "(تكرار العرض) بـ (إعداد عرض الشرائح) بيفضل يدور لحد ما توقف.",
              "en": "Loop continuously under Slide Show Setup keeps running until you stop."
          },
          {
              "ar": "(عرض الحاضر) بيوريك الملاحظات والشريحة اللي جاية.",
              "en": "Presenter View shows your notes and the next slide."
          },
          {
              "ar": "(الشاشة الممتدة) ضرورية لعرض الحاضر على جهازين.",
              "en": "Extended display is needed for Presenter View across two screens."
          },
          {
              "ar": "(تصدير) ثم (فيديو) بيعمل ملف فيديو بالمواقيت والتعليق.",
              "en": "Export to Video makes a video with the timings and narration."
          },
          {
              "ar": "(حفظ كـ PDF) بيحافظ على الشكل، و(طباعة) ثم (شرائح) بيطلع كل شريحة في صفحة.",
              "en": "Save as PDF keeps the layout, and printing slides puts one per page."
          },
          {
              "ar": "(طباعة) ثم (مذكرات) بتطبع الشرائح مع الملاحظات.",
              "en": "Print Notes Pages puts each slide with its notes."
          },
          {
              "ar": "(دمج المراسلات) في PowerPoint مش موجود؛ الأسماء بتتحط يدوي أو بـ Excel.",
              "en": "There is no mail merge in PowerPoint; names come from Excel or by hand."
          },
          {
              "ar": "(قص الصورة) بيمسح الأجزاء برة الإطار، و(ضغط) بيصغّر الحجم بس.",
              "en": "Crop removes what is outside the frame; Compress only shrinks the file."
          },
          {
              "ar": "(إزالة الخلفية) في (تنسيق الصورة) بتشيل الخلفية من غير برنامج خارجي.",
              "en": "Remove Background in Picture Format drops the background without another program."
          },
          {
              "ar": "(تنسيق الخلفية) بيخلي الصورة خلفية للشريحة، و(تنسيق الصورة) بيحطها كشكل.",
              "en": "Format Background puts an image behind the slide; inserting a picture makes it an object."
          },
          {
              "ar": "(شعار) على كل الشرائح يتحط في (النسخة الرئيسية) مش شريحة شريحة.",
              "en": "A logo on every slide goes in the Slide Master, not slide by slide."
          },
          {
              "ar": "(التنسيق السريع) بيعمل الشكل جاهز، و(تنسيق الشكل) بيظبط التفاصيل.",
              "en": "Quick Styles give a ready look, and Format Shape tunes the details."
          },
          {
              "ar": "(الشكل) و(مربع النص) مختلفين: الشكل بيتقفل ويتلوّن، ومربع النص للكتابة.",
              "en": "A shape and a text box differ: the shape can be filled and outlined, the text box is for text."
          },
          {
              "ar": "(تحويل النص لعناصر SmartArt) بيدي هيكل بدل قائمة.",
              "en": "Convert text to SmartArt gives a structure instead of a list."
          },
          {
              "ar": "(SmartArt) بيتظبط من (تصميم) و(تنسيق) و(جزء النص).",
              "en": "SmartArt is tuned from Design, Format and the Text Pane."
          },
          {
              "ar": "(الجدول) في PowerPoint بيتظبط من (تصميم الجدول)، و(دمج الخلايا) من (تخطيط).",
              "en": "A table is styled from Table Design, and cells merge from Layout."
          },
          {
              "ar": "(الرسم البياني) بيتفتح من (إدراج) وبياخد بياناته من نافذة صغيرة أو من Excel.",
              "en": "A chart comes from Insert and takes its data from a small window or from Excel."
          },
          {
              "ar": "(تحديث الرسم) من ملف Excel بيتعمل بـ (تحرير البيانات).",
              "en": "Refreshing a chart from an Excel file is done through Edit Data."
          },
          {
              "ar": "(الخط) العربي بيحتاج حجم أكبر من اللاتيني عشان يتقري من آخر القاعة.",
              "en": "Arabic text needs a larger size than Latin to read from the back of a room."
          },
          {
              "ar": "(الأرقام) في الشرائح العربية بتتكتب هندية أو عربية حسب إعداد الخط، واختار واحد وثبت عليه.",
              "en": "Digits in Arabic slides can be Hindi or Arabic numerals; pick one and stay with it."
          },
          {
              "ar": "(التخطيط من اليمين للشمال) بيتظبط من (فقرة) لكل مربع نص، ومش بيتوارث تلقائي.",
              "en": "Right-to-left paragraph direction is set per text box and is not inherited automatically."
          },
          {
              "ar": "(الشرائح) من 10 لـ 12 في العرض القصير، وأكتر من كده بيتوه.",
              "en": "Ten to twelve slides suit a short talk; more than that loses the room."
          },
          {
              "ar": "(قاعدة 6x6) تقريباً: ست نقط في الشريحة وست كلمات في النقطة.",
              "en": "The 6x6 rule: about six bullets a slide and six words a bullet."
          },
          {
              "ar": "(الخط أقل من 24) صغير على آخر القاعة، فكبره أو قسّم الشريحة.",
              "en": "Text under 24 point is small at the back of a room: enlarge it or split the slide."
          },
          {
              "ar": "(صور بدل نص) بتوصل أسرع، بس الصورة لازم تخدم الفكرة.",
              "en": "Pictures land faster than text, but the picture has to serve the point."
          },
          {
              "ar": "(ملاحظات) للتفاصيل مش للشريحة: الشريحة للجمهور والملاحظات ليك.",
              "en": "Put detail in the notes, not the slide: the slide is for the room, the notes for you."
          },
          {
              "ar": "(ألوان) عالية التباين بتتقري على البروجكتور، والفاتح على الفاتح بيضيع.",
              "en": "High-contrast colours read on a projector; light on light disappears."
          },
          {
              "ar": "(اختبار) العرض على شاشة العرض نفسها قبل اليوم، لأن الألوان بتختلف.",
              "en": "Test the deck on the actual projector beforehand, because colours differ."
          },
          {
              "ar": "(حفظ) نسخة PDF احتياطية في حالة إن الجهاز التاني مش فيه الخطوط.",
              "en": "Keep a PDF copy in case the other machine lacks the fonts."
          },
          {
              "ar": "(الخطوط) المخصصة مش بتتضمن في الملف، فلو الجهاز التاني مش عنده الخط الشكل بيتغير.",
              "en": "Custom fonts are not embedded, so a machine without them changes the look."
          },
          {
              "ar": "(تضمين الخطوط) من (خيارات) ثم (حفظ) بيمنع تغير الشكل على جهاز تاني.",
              "en": "Embed fonts in Options, Save, so the deck looks the same elsewhere."
          },
          {
              "ar": "(ضغط الوسائط) من (ملف) ثم (معلومات) بيصغّر الفيديو جوه الملف.",
              "en": "Compress Media under File then Info shrinks video inside the file."
          },
          {
              "ar": "(روابط الفيديو) على الإنترنت بتفشل في قاعة من غير نت؛ نزّل الفيديو جوه الملف.",
              "en": "Online video links fail in a room without internet; embed the video in the file."
          },
          {
              "ar": "(التعليقات) بتتشال قبل العرض من (مراجعة) ثم (حذف الكل).",
              "en": "Delete all comments before presenting, from Review."
          },
          {
              "ar": "(مراجعة) ثم (مقارنة) بتوريك الفرق بين نسختين من العرض.",
              "en": "Review then Compare shows what changed between two versions."
          },
          {
              "ar": "(التعاون) في OneDrive بيسمح بتعديل نفس العرض من أكتر من شخص.",
              "en": "Co-authoring in OneDrive lets several people edit the same deck."
          },
          {
              "ar": "(سجل الإصدارات) بيرجّع نسخة قديمة لو حصل خطأ كبير.",
              "en": "Version history restores an older copy after a big mistake."
          },
          {
              "ar": "(الشرائح الرئيسية) المتعددة بتسمح بأقسام بشكل مختلف في نفس الملف.",
              "en": "Several masters allow differently styled sections in one file."
          },
          {
              "ar": "(الانتقال من قسم لقسم) من (أقسام) بيخلي الترتيب واضح.",
              "en": "Sections keep a long deck organised."
          },
          {
              "ar": "(تكرار الشريحة) بـ Ctrl+D أسرع من نسخ ولزق.",
              "en": "Ctrl+D duplicates a slide faster than copy and paste."
          },
          {
              "ar": "(حذف الشريحة) بـ Delete بعد اختيارها من الجزء الجانبي.",
              "en": "Delete removes a slide once it is selected in the pane."
          },
          {
              "ar": "(ترتيب الشرائح) بالسحب في الجزء الجانبي، أو Alt+Shift+السهم.",
              "en": "Reorder slides by dragging in the pane, or with Alt+Shift+arrow."
          },
          {
              "ar": "(نص بديل) للرسوم البيانية كذلك، مش للصور بس.",
              "en": "Alt text applies to charts too, not only pictures."
          },
          {
              "ar": "(قارئ الشاشة) بيقرا الشريحة بالترتيب اللي في (ترتيب القراءة).",
              "en": "A screen reader reads the slide in the order set by Reading Order."
          },
          {
              "ar": "(التباين) بيتقاس بأدوات، والنسبة 4.5:1 حد أدنى للنص العادي.",
              "en": "Contrast is measurable, and 4.5:1 is the minimum for ordinary text."
          },
          {
              "ar": "(حركة كتير) بتشتت، وحركة واحدة لكل شريحة عادة كفاية.",
              "en": "Too much animation distracts; one animation a slide is usually enough."
          },
          {
              "ar": "(بدون حركة) مقبول تماماً، والمحتوى هو اللي بيقنع.",
              "en": "No animation at all is fine; the content is what convinces."
          },
          {
              "ar": "(الشريحة الأولى) عنوان واسمك وتاريخ، ومن غير زخرفة.",
              "en": "The first slide carries the title, your name and the date, without decoration."
          },
          {
              "ar": "(الشريحة الأخيرة) خلاصة أو شكر أو سؤال، مش صورة عشوائية.",
              "en": "The last slide is a summary, a thank you or a question, not a random picture."
          },
          {
              "ar": "(الطباعة) ثم (مخطط تفصيلي) بتطلع النص كله في صفحات قليلة للمراجعة.",
              "en": "Print Outline view puts all the text on a few pages for review."
          },
          {
              "ar": "(نسخة احتياطية) على فلاشة، لأن النت في القاعة مش مضمون.",
              "en": "Carry a copy on a stick: the room's internet is not guaranteed."
          }
      ],
    slides: [
          {
                "ar": "(تخطيط الشريحة) من (الصفحة الرئيسية) ثم (تخطيط) وبتختار شكل العناصر.",
                "en": "Slide Layout on Home lets you pick how the placeholders sit."
          },
          {
                "ar": "(إعادة تعيين) بترجّع الشريحة للتخطيط الأصلي وبتشيل السحب اليدوي.",
                "en": "Reset puts the slide back to its layout and removes manual dragging."
          },
          {
                "ar": "(تنسيق الخلفية) من (تصميم) ثم (تنسيق الخلفية).",
                "en": "Format Background is on Design."
          },
          {
                "ar": "(تطبيق على الكل) بعد تنسيق الخلفية بيوحّد شكل كل الشرائح.",
                "en": "Apply to All after formatting the background makes every slide match."
          },
          {
                "ar": "(صورة كخلفية) بتتحط من (تنسيق الخلفية) ثم (صورة أو نسيج).",
                "en": "An image background goes in Format Background then Picture or Texture."
          },
          {
                "ar": "(إدراج صورة) من (إدراج) ثم (صور) وبتتظبط من (تنسيق الصورة).",
                "en": "Insert a picture from Insert then Pictures, and style it in Picture Format."
          },
          {
                "ar": "(قص) الصورة بيتم من (تنسيق الصورة) ثم (قص) وبتسحب الحواف.",
                "en": "Crop is in Picture Format, and you drag the edges."
          },
          {
                "ar": "(إزالة الخلفية) بتشتغل على الصور البسيطة، والمعقدة بتحتاج برنامج.",
                "en": "Remove Background works on simple pictures; complex ones need another tool."
          },
          {
                "ar": "(ضغط الصور) من (ملف) ثم (معلومات) أو من (تنسيق الصورة).",
                "en": "Compress Pictures is under File then Info, or in Picture Format."
          },
          {
                "ar": "(أشكال) من (إدراج) ثم (أشكال)، وبتتظبط من (تنسيق الشكل).",
                "en": "Shapes come from Insert then Shapes and are styled in Shape Format."
          },
          {
                "ar": "(تعبئة الشكل) ممكن لون واحد أو تدرج أو صورة.",
                "en": "Shape Fill can be a solid colour, a gradient or a picture."
          },
          {
                "ar": "(حدود الشكل) من (مخطط الشكل) وبتتظبط بالسُمك واللون.",
                "en": "Shape Outline is where the weight and colour are set."
          },
          {
                "ar": "(تأثيرات الشكل) زي الظل والانعكاس من (تأثيرات الشكل).",
                "en": "Shape Effects such as shadow and reflection come from Shape Effects."
          },
          {
                "ar": "(محاذاة) العناصر من (تنسيق) ثم (محاذاة) وبتختار الشريحة كمرجع.",
                "en": "Align from Format can use the slide as its reference."
          },
          {
                "ar": "(توزيع أفقي) بيساوي المسافات، و(توزيع رأسي) كذلك.",
                "en": "Distribute Horizontally equalises gaps, and Distribute Vertically does the same down the slide."
          },
          {
                "ar": "(ترتيب) العناصر من (تنسيق) ثم (ترتيب) أو (إرسال للخلف).",
                "en": "Arrange from Format moves objects forward and back."
          },
          {
                "ar": "(تجميع) العناصر بـ Ctrl+G بيمنع تحركهم منفصلين.",
                "en": "Grouping with Ctrl+G stops the objects moving apart."
          },
          {
                "ar": "(جزء التحديد) من (تنسيق) ثم (جزء التحديد) بيوريك كل العناصر.",
                "en": "The Selection Pane lists every object on the slide."
          },
          {
                "ar": "(شبكة) و(أدلة) من (عرض) بتساعد في الترتيب.",
                "en": "Gridlines and Guides on the View tab help alignment."
          },
          {
                "ar": "(دليل أفقي) بيتسحب من المسطرة، وبيتكرر في كل الشرائح.",
                "en": "A guide is dragged from the ruler and shows on every slide."
          },
          {
                "ar": "(تكبير) بـ Ctrl+عجلة الماوس بيغير العرض مش النص.",
                "en": "Ctrl+wheel zooms the view, not the text."
          },
          {
                "ar": "(الجزء الجانبي) بيتقفل بـ (إغلاق) وبيتفتح من (عرض).",
                "en": "The pane closes with Close and reopens from View."
          },
          {
                "ar": "(عرض المصغرات) بيساعد في ترتيب الشرائح بالسحب.",
                "en": "Thumbnail view helps reorder slides by dragging."
          },
          {
                "ar": "(أقسام) من (إدراج) ثم (قسم) بتنظم عرض طويل.",
                "en": "Sections from Insert keep a long deck organised."
          },
          {
                "ar": "(شريحة مخفية) مش بتتشال من الملف، وبتتخطى في العرض.",
                "en": "A hidden slide stays in the file and is skipped in the show."
          },
          {
                "ar": "(تكرار الشريحة) بياخد التنسيق كله معاه.",
                "en": "Duplicating a slide brings the whole format with it."
          },
          {
                "ar": "(نسخ التنسيق) من شريحة لشريحة بـ (نسخ التنسيق).",
                "en": "Format Painter copies the look from one slide to another."
          },
          {
                "ar": "(النص) بيتحط في مربع نص أو عنصر نائب، والفرق في السلوك.",
                "en": "Text lives in a text box or a placeholder, and they behave differently."
          },
          {
                "ar": "(حجم النص) التلقائي بيصغّر النص لو زاد عن الإطار.",
                "en": "AutoFit shrinks the text when it outgrows the box."
          },
          {
                "ar": "(خيارات الضبط التلقائي) من (تنسيق الشكل) ثم (حجم النص).",
                "en": "AutoFit options are in Shape Format then Text Size."
          },
          {
                "ar": "(النقاط) بتتظبط من (الصفحة الرئيسية) ثم (قائمة نقطية).",
                "en": "Bullets are set from Home then Bulleted List."
          },
          {
                "ar": "(مستوى النص) بيتغير بـ Tab وShift+Tab جوه العنصر.",
                "en": "Text level changes with Tab and Shift+Tab inside the placeholder."
          },
          {
                "ar": "(المسافة بين الأسطر) من (فقرة) وبتأثر على قراءة الشريحة.",
                "en": "Line spacing is in Paragraph and affects how the slide reads."
          },
          {
                "ar": "(المحاذاة) من (الصفحة الرئيسية) أو من (فقرة).",
                "en": "Alignment is on Home or in Paragraph."
          },
          {
                "ar": "(الاتجاه من اليمين للشمال) بيتظبط لكل مربع نص عربي.",
                "en": "Right-to-left is set per Arabic text box."
          },
          {
                "ar": "(الخط العربي) حجمه أكبر من اللاتيني عشان يتقري من آخر القاعة.",
                "en": "Arabic type needs a larger size than Latin to read from the back."
          },
          {
                "ar": "(الشرائح) لازم تبان بسيطة، والعنوان هو أهم عنصر.",
                "en": "Slides should read simply, and the title is the most important element."
          },
          {
                "ar": "(التباين) بين النص والخلفية ضروري للقراءة على البروجكتور.",
                "en": "Contrast between text and background is essential on a projector."
          },
          {
                "ar": "(الخلفية الغامقة) مع نص فاتح بتشتغل في قاعة مظلمة.",
                "en": "A dark background with light text works in a dark room."
          },
          {
                "ar": "(الخلفية الفاتحة) مع نص غامق بتشتغل في قاعة منورة.",
                "en": "A light background with dark text works in a bright room."
          },
          {
                "ar": "(الخطوط) الغريبة مش موجودة على كل الأجهزة، فاختار خط شائع.",
                "en": "Unusual fonts are not on every machine; pick a common one."
          },
          {
                "ar": "(تضمين الخطوط) من (خيارات) ثم (حفظ) بيثبت الشكل.",
                "en": "Embedding fonts in Options, Save, fixes the look."
          },
          {
                "ar": "(الشرائح) من 10 لـ 15 للعرض النص ساعة، وأقل لو العرض قصير.",
                "en": "Ten to fifteen slides suit a half-hour talk, fewer for a short one."
          },
          {
                "ar": "(الشريحة الأولى) عنوان واسم المتحدث والتاريخ.",
                "en": "The first slide carries the title, the speaker and the date."
          },
          {
                "ar": "(الشريحة الأخيرة) خلاصة أو دعوة لسؤال.",
                "en": "The last slide is a summary or an invitation to questions."
          },
          {
                "ar": "(الانتقالات) من (انتقالات) وبتختار انتقال واحد لكل الشرائح.",
                "en": "Transitions are on the Transitions tab, one for all slides."
          },
          {
                "ar": "(مدة الانتقال) بتتظبط بالثواني في نفس التاب.",
                "en": "Transition duration is set in seconds on the same tab."
          },
          {
                "ar": "(الحركات) من (حركات) وبتتظبط لكل عنصر لوحده.",
                "en": "Animations are on the Animations tab, per object."
          },
          {
                "ar": "(جزء الحركة) بيوريك الترتيب وبيسمح بالسحب.",
                "en": "The Animation Pane shows the order and allows dragging."
          },
          {
                "ar": "(بدء عند النقر) أو (مع السابق) أو (بعد السابق) خيارات البداية.",
                "en": "Start On Click, With Previous and After Previous are the start options."
          },
          {
                "ar": "(مدة الحركة) الطويلة بتبطأ العرض، والقصيرة أنضف.",
                "en": "Long animations slow a talk; short ones read cleaner."
          },
          {
                "ar": "(الحركة) مش ضرورية، والمحتوى هو اللي بيقنع.",
                "en": "Animation is optional; the content is what convinces."
          },
          {
                "ar": "(عرض الشرائح) بـ F5 من الأول، وShift+F5 من الحالية.",
                "en": "F5 starts from the beginning and Shift+F5 from the current slide."
          },
          {
                "ar": "(عرض الحاضر) من (عرض الشرائح) ثم (عرض الحاضر).",
                "en": "Presenter View is on the Slide Show tab."
          },
          {
                "ar": "(الملاحظات) بتظهر في عرض الحاضر بس، مش للجمهور.",
                "en": "Notes appear in Presenter View only, not to the audience."
          },
          {
                "ar": "(القلم) أثناء العرض بـ Ctrl+P، و(الممحاة) بـ Ctrl+E.",
                "en": "The pen during a show is Ctrl+P, and the eraser Ctrl+E."
          },
          {
                "ar": "(الشاشة السوداء) بـ B بتخلي الجمهور يركز عليك.",
                "en": "B blanks the screen so the room looks at you."
          },
          {
                "ar": "(النط لشريحة) بالرقم ثم Enter أثناء العرض.",
                "en": "Jump to a slide by typing its number then Enter during a show."
          },
          {
                "ar": "(إنهاء العرض) بـ Esc أو Ctrl+Break.",
                "en": "Esc or Ctrl+Break ends the show."
          },
          {
                "ar": "(عرض مخصص) بيختار شرائح معينة لجمهور معين.",
                "en": "A custom show picks slides for a particular audience."
          },
          {
                "ar": "(تكرار) من (إعداد عرض الشرائح) بيفضل يدور.",
                "en": "Loop from Slide Show Setup keeps it running."
          },
          {
                "ar": "(الوقت التلقائي) من (انتقالات) ثم (بعد) بيمشي لوحده.",
                "en": "Timing under Transitions advances on its own."
          },
          {
                "ar": "(تسجيل) العرض بيحفظ الصوت والتوقيت.",
                "en": "Recording the show saves narration and timing."
          },
          {
                "ar": "(تصدير فيديو) من (ملف) ثم (تصدير) ثم (إنشاء فيديو).",
                "en": "Export a video from File then Export then Create a Video."
          },
          {
                "ar": "(حفظ كـ PDF) بيثبت الشكل ومش بيتعدل.",
                "en": "Save as PDF fixes the layout and stops editing."
          },
          {
                "ar": "(طباعة) ثم (شرائح) بتطبع شريحة في صفحة.",
                "en": "Printing slides puts one per page."
          },
          {
                "ar": "(طباعة) ثم (مذكرات) بتطبع الشريحة مع الملاحظات.",
                "en": "Printing notes puts each slide with its notes."
          },
          {
                "ar": "(طباعة) ثم (مخطط تفصيلي) بتطبع النص بس.",
                "en": "Printing the outline puts the text only."
          },
          {
                "ar": "(حجم الورق) و(الاتجاه) من (تصميم) ثم (حجم الشريحة).",
                "en": "Paper size and orientation come from Design then Slide Size."
          },
          {
                "ar": "(16:9) هو الافتراضي الحديث، و(4:3) للشاشات القديمة.",
                "en": "16:9 is the modern default and 4:3 suits old screens."
          },
          {
                "ar": "(حجم الشريحة) بيتغير من (تصميم) وبيسألك تكبّر المحتوى.",
                "en": "Slide Size is on Design and asks whether to scale the content."
          },
          {
                "ar": "(النسخة الرئيسية) من (عرض) ثم (النسخة الرئيسية للشرائح).",
                "en": "The Slide Master is on the View tab."
          },
          {
                "ar": "(النسخة الرئيسية) بتمسك الخطوط والألوان لكل الشرائح.",
                "en": "The master holds the fonts and colours for every slide."
          },
          {
                "ar": "(تخطيطات متعددة) في النسخة الرئيسية بتسمح بأشكال مختلفة.",
                "en": "Several layouts in the master allow different shapes."
          },
          {
                "ar": "(الشعار) بيتحط في النسخة الرئيسية عشان يظهر في كل شريحة.",
                "en": "The logo goes in the master so it shows on every slide."
          },
          {
                "ar": "(إخفاء عناصر النسخة الرئيسية) في شريحة معينة من (خلفية) ثم (إخفاء رسومات الخلفية).",
                "en": "Hide Background Graphics hides the master's items on one slide."
          },
          {
                "ar": "(السمات) من (تصميم) بتغير الخطوط والألوان مع بعض.",
                "en": "Themes on Design change fonts and colours together."
          },
          {
                "ar": "(تعديل السمة) بيسمح بتغيير الخطوط والألوان لوحدهم.",
                "en": "Editing the theme lets you change the fonts and colours separately."
          },
          {
                "ar": "(الألوان) في السمة بتتغير من (تنويعات).",
                "en": "Theme colours change from the Variants list."
          },
          {
                "ar": "(الخطوط) في السمة من (خطوط) ثم (تخصيص الخطوط).",
                "en": "Theme fonts are set from Fonts then Customize Fonts."
          },
          {
                "ar": "(النمط السريع) للشكل من (تنسيق الشكل).",
                "en": "Quick Styles for a shape are in Shape Format."
          },
          {
                "ar": "(SmartArt) من (إدراج) وبيتحول من قائمة لهيكل.",
                "en": "SmartArt comes from Insert and turns a list into a structure."
          },
          {
                "ar": "(جزء نص SmartArt) بيتيح الكتابة بالترتيب.",
                "en": "The SmartArt Text Pane lets you type in order."
          },
          {
                "ar": "(تحويل قائمة لـ SmartArt) من (تحويل إلى SmartArt).",
                "en": "Convert to SmartArt turns a bullet list into a diagram."
          },
          {
                "ar": "(الجدول) من (إدراج) ثم (جدول) وبيتنسق من (تصميم الجدول).",
                "en": "A table comes from Insert and is styled from Table Design."
          },
          {
                "ar": "(دمج خلايا) في جدول العرض من (تخطيط) ثم (دمج).",
                "en": "Merging cells in a slide table is on Layout."
          },
          {
                "ar": "(الرسم البياني) من (إدراج) ثم (رسم بياني) وبياخد البيانات من نافذة صغيرة.",
                "en": "A chart comes from Insert and takes data from a small window."
          },
          {
                "ar": "(تحرير البيانات) في الرسم بيفتح النافذة أو Excel.",
                "en": "Edit Data in a chart opens the window or Excel."
          },
          {
                "ar": "(تحديث الرسم) من Excel بيتعمل من (تحرير البيانات) كمان.",
                "en": "A chart linked to Excel refreshes through Edit Data as well."
          },
          {
                "ar": "(نوع الرسم) الأعمدة للمقارنة والخط للزمن والدائري للنسب.",
                "en": "Columns compare, lines show time, pies show shares."
          },
          {
                "ar": "(تسميات البيانات) من (إضافة عنصر رسم).",
                "en": "Data labels are in Chart Elements."
          },
          {
                "ar": "(شبكة) الرسم بتتشال من (إضافة عنصر رسم).",
                "en": "Chart gridlines are removed from Chart Elements."
          },
          {
                "ar": "(الوسائط) من (إدراج) ثم (فيديو) ومن (هذا الجهاز) أو (على الإنترنت).",
                "en": "Media comes from Insert then Video, from This Device or Online."
          },
          {
                "ar": "(فيديو على الإنترنت) بيفشل من غير نت، فالأفضل تضمينه.",
                "en": "Online video fails without internet, so embedding is safer."
          },
          {
                "ar": "(ضغط الوسائط) من (ملف) ثم (معلومات) بيصغّر الفيديو.",
                "en": "Compress Media under File then Info shrinks the video."
          },
          {
                "ar": "(التشغيل التلقائي) للفيديو من (تشغيل) ثم (تلقائي).",
                "en": "Video starts automatically from Playback then Automatically."
          },
          {
                "ar": "(الصوت) بيتسجل من (إدراج) ثم (صوت) ثم (تسجيل الصوت).",
                "en": "Audio is recorded from Insert then Audio then Record Sound."
          },
          {
                "ar": "(التعليقات) من (مراجعة) ثم (تعليق جديد).",
                "en": "Comments come from Review then New Comment."
          },
          {
                "ar": "(حذف كل التعليقات) قبل العرض من (مراجعة).",
                "en": "Delete all comments before presenting, from Review."
          },
          {
                "ar": "(مقارنة) بين نسختين من (مراجعة) ثم (مقارنة).",
                "en": "Compare two versions from Review."
          },
          {
                "ar": "(التعاون) في OneDrive بيسمح بتعديل نفس الملف.",
                "en": "Co-authoring in OneDrive lets several people edit the same file."
          },
          {
                "ar": "(سجل الإصدارات) بيرجّع نسخة قديمة.",
                "en": "Version history restores an older copy."
          },
          {
                "ar": "(حماية بكلمة سر) من (ملف) ثم (معلومات).",
                "en": "Password protection is under File then Info."
          },
          {
                "ar": "(علامة المسودة) قبل التسليم من (عرض) ثم (رأس وتذييل).",
                "en": "A draft mark goes in View then Header and Footer."
          },
          {
                "ar": "(ترقيم الشرائح) من (إدراج) ثم (رقم الشريحة).",
                "en": "Slide numbers come from Insert then Slide Number."
          },
          {
                "ar": "(التاريخ) في التذييل من (إدراج) ثم (رأس وتذييل).",
                "en": "The date in the footer is set from Insert then Header and Footer."
          },
          {
                "ar": "(الملاحظات) بتتطبع من (طباعة) ثم (مذكرات).",
                "en": "Notes print from Print then Notes Pages."
          },
          {
                "ar": "(الترويسة) في المذكرات بتتحط من (عرض) ثم (النسخة الرئيسية للمذكرات).",
                "en": "The notes header is set from View then Notes Master."
          },
          {
                "ar": "(المستند) بيتصدّر كـ (PDF) وبيتبعت قبل اليوم عشان المراجعة.",
                "en": "Export to PDF and send it ahead of the day for review."
          },
          {
                "ar": "(النسخة الاحتياطية) على فلاشة بتنجي العرض لو النت أو الجهاز فشل.",
                "en": "A copy on a stick saves the talk when the network or the machine fails."
          },
          {
                "ar": "(اختبار) العرض على شاشة القاعة قبل الوقت بيوري الألوان الحقيقية.",
                "en": "Testing on the room's own screen beforehand shows the real colours."
          },
          {
                "ar": "(الوقت) لكل شريحة بيساعد في التدريب، وأقل من دقيقة للشريحة عادة.",
                "en": "Per-slide timing helps rehearsal, and under a minute a slide is usual."
          },
          {
                "ar": "(التدريب) بصوت عالي بيكشف الجمل الطويلة في الشرائح.",
                "en": "Rehearsing out loud exposes long sentences on the slides."
          },
          {
                "ar": "(الأسئلة) آخر العرض محتاجة شريحة فاضية أو كلمة شكر.",
                "en": "Questions at the end need a blank slide or a word of thanks."
          },
          {
                "ar": "(الطباعة الورقية) للملاحظات أفضل من الشاشة أثناء التقديم في قاعة صغيرة.",
                "en": "Printed notes beat a screen during a small-room talk."
          },
          {
                "ar": "(الشرائح) اللي فيها جدول كبير لازم تتقسم على شريحتين.",
                "en": "A slide with a big table belongs on two slides."
          },
          {
                "ar": "(الصور) الكبيرة بتكبر الملف، والضغط بيقلل الحجم.",
                "en": "Large pictures grow the file, and compressing reduces it."
          },
          {
                "ar": "(الرسم) بيوضح الأرقام أسرع من الجدول.",
                "en": "A chart explains numbers faster than a table."
          },
          {
                "ar": "(الجدول) للتفاصيل الدقيقة، والرسم للاتجاه.",
                "en": "Tables suit exact detail and charts suit the trend."
          },
          {
                "ar": "(الخط) أقل من 18 صغير جداً في القاعة، فكبره.",
                "en": "Type under 18 point is too small in a room; enlarge it."
          },
          {
                "ar": "(الألوان) الدالة على معنى واحد بتتكرر بنفس اللون في كل الشرائح.",
                "en": "A colour that means one thing stays that colour on every slide."
          },
          {
                "ar": "(الأيقونات) بتساعد الفهم لو بسيطة ومتسقة.",
                "en": "Icons help understanding when they are simple and consistent."
          },
          {
                "ar": "(الرسوم) المتحركة الكتير بتشتت، والحركة الواحدة كفاية.",
                "en": "Too much motion distracts; one animation is enough."
          },
          {
                "ar": "(العرض) من غير قراءة من الشريحة بيبقى أقوى.",
                "en": "Presenting without reading the slide is stronger."
          },
          {
                "ar": "(الملاحظات) بتتحمل الكلام اللي هتقوله، والشريحة بتحمل الفكرة.",
                "en": "The notes hold what you will say; the slide holds the idea."
          }
    ],
    presenting: [
          {
                "ar": "(الشريحة) الواحدة فكرة واحدة، ولو فيها فكرتين اتقسمت.",
                "en": "One slide, one idea; two ideas belong on two slides."
          },
          {
                "ar": "(العنوان) بيقول الفكرة مش الموضوع العام.",
                "en": "The title states the idea, not the general topic."
          },
          {
                "ar": "(الخط) في العنوان أكبر من النص بمرتين تقريباً.",
                "en": "Title type runs about twice the body size."
          },
          {
                "ar": "(النص) أقل من 6 أسطر في الشريحة.",
                "en": "Body text stays under six lines a slide."
          },
          {
                "ar": "(السطر) أقل من 8 كلمات في المتوسط.",
                "en": "A line averages under eight words."
          },
          {
                "ar": "(القراءة) من آخر القاعة هي الاختبار الحقيقي للحجم.",
                "en": "Reading from the back of the room is the real size test."
          },
          {
                "ar": "(الصور) بتوضح الفكرة أسرع من النص.",
                "en": "Pictures carry an idea faster than text."
          },
          {
                "ar": "(الصورة) الضعيفة أسوأ من عدمها.",
                "en": "A weak picture is worse than none."
          },
          {
                "ar": "(الرسم) للأرقام والاتجاه، والجدول للتفاصيل الدقيقة.",
                "en": "A chart suits numbers and trends, a table suits exact detail."
          },
          {
                "ar": "(الألوان) بتقل عن أربعة في الشريحة.",
                "en": "Keep to fewer than four colours a slide."
          },
          {
                "ar": "(التباين) بين النص والخلفية لازم يكون واضح على البروجكتور.",
                "en": "Contrast between text and background must hold on a projector."
          },
          {
                "ar": "(الخلفية) الفاتحة مع نص غامق تنفع في قاعة منورة.",
                "en": "A light background with dark text suits a bright room."
          },
          {
                "ar": "(الخلفية) الغامقة مع نص فاتح تنفع في قاعة معتمة.",
                "en": "A dark background with light text suits a dim room."
          },
          {
                "ar": "(الصور) الخلفية الكاملة بتشتت لو النص فوقها.",
                "en": "A full-bleed background image distracts when text sits on it."
          },
          {
                "ar": "(الشعار) صغير في زاوية ثابتة في كل الشرائح.",
                "en": "The logo is small, in a fixed corner, on every slide."
          },
          {
                "ar": "(الترقيم) بيساعد اللي بيرجع لشريحة معينة.",
                "en": "Slide numbers help anyone referring back to a slide."
          },
          {
                "ar": "(التاريخ) على الغلاف بيوري حداثة العرض.",
                "en": "The date on the cover shows how current the deck is."
          },
          {
                "ar": "(الغلاف) فيه عنوان واضح واسم المتحدث.",
                "en": "The cover carries a clear title and the speaker's name."
          },
          {
                "ar": "(شريحة الأجندة) بتوري هيكل العرض.",
                "en": "An agenda slide shows the shape of the talk."
          },
          {
                "ar": "(شريحة الخلاصة) بتلخص النقاط في الآخر.",
                "en": "A summary slide collects the points at the end."
          },
          {
                "ar": "(شريحة الأسئلة) بتفتح المجال للنقاش.",
                "en": "A questions slide opens the discussion."
          },
          {
                "ar": "(الانتقالات) واحدة لكل الشرائح، وخفيفة.",
                "en": "One light transition across the deck."
          },
          {
                "ar": "(الحركة) على عنصر واحد بس في الشريحة عادة.",
                "en": "One animation an object is usually enough."
          },
          {
                "ar": "(الحركة) بتخدم الشرح مش العكس.",
                "en": "Animation serves the explanation, not the reverse."
          },
          {
                "ar": "(الحركة) الزايدة بتخلي العرض بطيء.",
                "en": "Too much motion makes the talk slow."
          },
          {
                "ar": "(العرض) بيمشي بسرعة مناسبة، والشريحة مش سكريبت.",
                "en": "The talk keeps a steady pace; the slide is not a script."
          },
          {
                "ar": "(المتحدث) بيبص للجمهور مش للشاشة.",
                "en": "The speaker looks at the room, not the screen."
          },
          {
                "ar": "(الصوت) بيوصل لآخر القاعة، والميكروفون لو القاعة كبيرة.",
                "en": "The voice reaches the back, with a microphone in a big room."
          },
          {
                "ar": "(الوقت) لكل شريحة دقيقة تقريباً في عرض عادي.",
                "en": "About a minute a slide suits an ordinary talk."
          },
          {
                "ar": "(التدريب) مرة على الأقل قبل اليوم.",
                "en": "Rehearse at least once before the day."
          },
          {
                "ar": "(التدريب) بصوت عالي بيكشف الجمل الطويلة.",
                "en": "Rehearsing aloud exposes long sentences."
          },
          {
                "ar": "(الأسئلة) بتتجاوب باختصار وبدون جدال.",
                "en": "Questions get short answers, without argument."
          },
          {
                "ar": "(الوقت) بيخلص قبله بخمس دقايق كاحتياط.",
                "en": "Finish five minutes early as a buffer."
          },
          {
                "ar": "(الملف) بيتحفظ على فلاشة وعلى السحابة.",
                "en": "The file is saved on a stick and in the cloud."
          },
          {
                "ar": "(الملف) بيتصدّر PDF كنسخة احتياطية.",
                "en": "The deck is exported to PDF as a backup."
          },
          {
                "ar": "(الملف) بيتفتح على جهاز القاعة قبل الوقت.",
                "en": "The file is opened on the room's machine beforehand."
          },
          {
                "ar": "(الخطوط) الغريبة بتتغير على الأجهزة التانية.",
                "en": "Unusual fonts change on other machines."
          },
          {
                "ar": "(الفيديو) بيتضمن جوه الملف لو النت مش مضمون.",
                "en": "Video is embedded when the network is not guaranteed."
          },
          {
                "ar": "(الصوت) بيتظبط على مكبر القاعة قبل العرض.",
                "en": "The sound is checked on the room's speaker beforehand."
          },
          {
                "ar": "(الريموت) بيتجرب قبل البدء.",
                "en": "The clicker is tested before starting."
          },
          {
                "ar": "(الشاشة) الممتدة بتخلي عرض الحاضر يشتغل.",
                "en": "Extended display is what makes Presenter View work."
          },
          {
                "ar": "(عرض الحاضر) بيوري الملاحظات والوقت.",
                "en": "Presenter View shows the notes and the clock."
          },
          {
                "ar": "(القلم) أثناء العرض للتوضيح على الشريحة.",
                "en": "The pen during a show marks up the slide."
          },
          {
                "ar": "(الشاشة السوداء) بتستخدم لما تسأل الجمهور.",
                "en": "The black screen is for when you ask the room a question."
          },
          {
                "ar": "(النط) لشريحة معينة بالرقم أثناء العرض.",
                "en": "Jump to a slide by its number during the show."
          },
          {
                "ar": "(الشرائح المخفية) بتحتفظ بالتفاصيل اللي مش هتتعرض.",
                "en": "Hidden slides keep detail you will not show."
          },
          {
                "ar": "(عرض مخصص) بيختار شرائح لجمهور مختلف.",
                "en": "A custom show picks slides for a different audience."
          },
          {
                "ar": "(الطباعة) كمذكرات بتدي الجمهور نسخة.",
                "en": "Printing notes pages gives the room a copy."
          },
          {
                "ar": "(الطباعة) 3 شرائح في الصفحة مع مساحة للكتابة.",
                "en": "Three slides a page leaves room for notes."
          },
          {
                "ar": "(المذكرات) للمتحدث مش للجمهور.",
                "en": "Notes pages are for the speaker, not the room."
          },
          {
                "ar": "(الملف) بيتشارك كرابط للمراجعة.",
                "en": "The deck is shared as a link for review."
          },
          {
                "ar": "(التعليقات) بتتجمع قبل الاعتماد.",
                "en": "Comments gather before sign-off."
          },
          {
                "ar": "(التعاون) بيحتاج اتفاق على الأقسام.",
                "en": "Co-authoring needs the sections agreed."
          },
          {
                "ar": "(سجل الإصدارات) بيرجّع نسخة قبل أي تعديل كبير.",
                "en": "Version history restores a copy before a big edit."
          },
          {
                "ar": "(الأرشفة) باسم وتاريخ في مجلد المشروع.",
                "en": "Archiving uses a name and date in the project folder."
          },
          {
                "ar": "(الشريحة) الفاضية بتدي وقفة للتنفس.",
                "en": "A blank slide gives the room a pause."
          },
          {
                "ar": "(النص) الغامق بيتحط على الكلمات المفتاحية بس.",
                "en": "Bold marks the key words only."
          },
          {
                "ar": "(الخط) المائل بيتقلل، لأنه بيتقري أصعب على البروجكتور.",
                "en": "Italic is used sparingly; it reads worse on a projector."
          },
          {
                "ar": "(الخط) التحته خط بيتقلل، لأنه بيتلخبط مع الروابط.",
                "en": "Underline is used sparingly; it reads like a link."
          },
          {
                "ar": "(الحروف) الكابيتال الكتير بتصعب القراءة.",
                "en": "Long runs of capitals are hard to read."
          },
          {
                "ar": "(المحاذاة) لليسار للعربي ولليمين للإنجليزي حسب اللغة.",
                "en": "Alignment follows the language: right for Arabic, left for English."
          },
          {
                "ar": "(النص) المختلط عربي وإنجليزي بيتظبط اتجاهه لكل مربع.",
                "en": "Mixed Arabic and English needs the direction set per text box."
          },
          {
                "ar": "(الأرقام) العربية والهندية بتتوحد في العرض كله.",
                "en": "Arabic and Hindi digits stay consistent across the deck."
          },
          {
                "ar": "(الخط) العربي الكبير بيحتاج مساحة أكبر بين السطور.",
                "en": "Large Arabic type needs more line spacing."
          },
          {
                "ar": "(الخط) المزخرف بيتحط في العنوان بس.",
                "en": "A decorative face belongs in the title only."
          },
          {
                "ar": "(الترجمة) للعرض بتتم قبل اليوم مش فيه.",
                "en": "Translating a deck happens before the day, not during it."
          },
          {
                "ar": "(الشرائح) العربية بتتقرا من اليمين للشمال في التخطيط.",
                "en": "Arabic slides read right to left in the layout."
          },
          {
                "ar": "(الجدول) العربي بيعكس ترتيب الأعمدة.",
                "en": "An Arabic table reverses the column order."
          },
          {
                "ar": "(الرسم) العربي بيحتاج تسميات واضحة.",
                "en": "An Arabic chart needs clear labels."
          },
          {
                "ar": "(المصدر) تحت الرسم أو الجدول في كل شريحة.",
                "en": "The source sits under the chart or table on every slide."
          },
          {
                "ar": "(الأرقام) بتتقرب لخانتين في العرض.",
                "en": "Figures round to two decimals on a slide."
          },
          {
                "ar": "(الوحدة) بتتكتب جنب الرقم في العرض.",
                "en": "The unit goes beside the number on a slide."
          },
          {
                "ar": "(اللون) الأحمر للتحذير والأخضر للإيجابي في العرض كله.",
                "en": "Red warns and green confirms, across the whole deck."
          },
          {
                "ar": "(الأيقونات) بسيطة ومتسقة في الحجم.",
                "en": "Icons stay simple and the same size."
          },
          {
                "ar": "(الصور) بنفس النسبة عشان متتشوهش.",
                "en": "Pictures keep their aspect ratio so they do not distort."
          },
          {
                "ar": "(الصور) بجودة كافية للطباعة لو هتتطبع.",
                "en": "Images carry enough resolution if the deck will be printed."
          },
          {
                "ar": "(الخلفية) البسيطة بتخلي النص أوضح.",
                "en": "A plain background makes the text clearer."
          },
          {
                "ar": "(التصميم) المتسق أهم من الزخرفة.",
                "en": "A consistent design matters more than decoration."
          },
          {
                "ar": "(الشريحة) الأولى بتحدد التوقع، فخليها واضحة.",
                "en": "The first slide sets the expectation, so keep it clear."
          },
          {
                "ar": "(الشريحة) الأخيرة بتسيب انطباع، فخليها خلاصة.",
                "en": "The last slide leaves the impression, so make it a summary."
          },
          {
                "ar": "(العرض) القصير بيفضل على الطويل في التدريب.",
                "en": "In training, a short deck beats a long one."
          },
          {
                "ar": "(الشرح) بيتم في الكلام مش في الشريحة.",
                "en": "The explanation happens in speech, not on the slide."
          },
          {
                "ar": "(الشريحة) اللي فيها كلام كتير بتتحول لمذكرة.",
                "en": "A slide with too much text becomes a handout instead."
          },
          {
                "ar": "(المذكرة) بتتطبع وتتوزع بعد العرض.",
                "en": "The handout prints and goes out after the talk."
          },
          {
                "ar": "(الأسئلة) الشائعة بتتحضر في المذكرة.",
                "en": "Common questions are prepared in the notes."
          },
          {
                "ar": "(التغذية) الراجعة بتتجمع بعد العرض للتحسين.",
                "en": "Feedback is gathered after the talk to improve it."
          },
          {
                "ar": "(العرض) بيتحدث كل ترم بالبيانات الجديدة.",
                "en": "The deck is updated each term with the new numbers."
          },
          {
                "ar": "(القالب) الموحد للمركز بيوفر وقت كل عرض.",
                "en": "The centre's own template saves time on every deck."
          },
          {
                "ar": "(القالب) فيه الغلاف والخطوط والألوان.",
                "en": "The template carries the cover, the fonts and the colours."
          },
          {
                "ar": "(القالب) بيتحدث مرة ويتطبق على الكل.",
                "en": "The template is updated once and applies everywhere."
          },
          {
                "ar": "(الطباعة) بالأبيض والأسود بتغير الألوان، فاختبر قبلها.",
                "en": "Black and white printing changes the colours, so test it first."
          },
          {
                "ar": "(الطباعة) على ورق عادي بتوفر في المسودات.",
                "en": "Plain paper saves money on drafts."
          },
          {
                "ar": "(الملف) الكبير بيتقسم لو المحتوى كتير.",
                "en": "A big deck splits when there is too much content."
          },
          {
                "ar": "(الوقت) بيتوزع على الأقسام قبل الكتابة.",
                "en": "Time is allocated to sections before writing."
          },
          {
                "ar": "(الأقسام) بتخلي التنقل أسهل في العرض الطويل.",
                "en": "Sections make a long deck easier to navigate."
          },
          {
                "ar": "(الملاحظات) بتتكتب لكل شريحة قبل اليوم.",
                "en": "Notes are written for every slide before the day."
          },
          {
                "ar": "(التدريب) قدام شخص بيوري المشاكل الحقيقية.",
                "en": "Rehearsing to a person exposes the real problems."
          },
          {
                "ar": "(الأسئلة) الصعبة بتتحضر بإجابة مختصرة.",
                "en": "Hard questions get a short prepared answer."
          },
          {
                "ar": "(الخطأ) في الشريحة بيتصلح قبل العرض مش فيه.",
                "en": "A mistake on a slide is fixed before the talk, not during it."
          },
          {
                "ar": "(الملف) بيتفتح من المسار الصحيح مش من الإيميل.",
                "en": "The file opens from its own folder, not from an email."
          },
          {
                "ar": "(النسخة) الاحتياطية بتتحط على الفلاشة قبل الخروج.",
                "en": "The backup copy goes on the stick before leaving."
          },
          {
                "ar": "(الشاشة) بتتجرب قبل بداية العرض بعشر دقايق.",
                "en": "The display is tested ten minutes before the talk."
          },
          {
                "ar": "(الصوت) بيبان على الشاشة إن كان شغال.",
                "en": "The screen shows whether the sound is working."
          },
          {
                "ar": "(التسجيل) للعرض بيفيد اللي غاب.",
                "en": "Recording the talk helps whoever missed it."
          },
          {
                "ar": "(الفيديو) المسجل بيتشارك بعد العرض.",
                "en": "The recorded video is shared after the talk."
          },
          {
                "ar": "(الملف) بيتصدّر كـ PDF للمشاركة الواسعة.",
                "en": "The deck exports to PDF for wide sharing."
          },
          {
                "ar": "(الرابط) للمشاركة بيحدد صلاحية القراءة.",
                "en": "A sharing link sets read permission."
          },
          {
                "ar": "(الملف) بيتحفظ باسم فيه الموضوع والتاريخ.",
                "en": "The file is saved with the subject and the date in its name."
          },
          {
                "ar": "(المجلد) بيتقسم بالفصل أو المشروع.",
                "en": "Folders split by term or project."
          },
          {
                "ar": "(المراجعة) بتتم مع مدرس تاني قبل العرض.",
                "en": "A second teacher reviews the deck before the talk."
          },
          {
                "ar": "(التحديث) للبيانات بيتعمل قبل كل عرض.",
                "en": "The data is refreshed before every talk."
          },
          {
                "ar": "(الأرقام) في الشرائح بتتراجع مع المصدر.",
                "en": "Figures on the slides are checked against the source."
          },
          {
                "ar": "(الملف) النهائي بيتأرشف بعد العرض.",
                "en": "The final file is archived after the talk."
          },
          {
                "ar": "(الملاحظات) من الجمهور بتتوثق للتحسين.",
                "en": "Audience notes are recorded for improvement."
          },
          {
                "ar": "(النسخة) الجاية من العرض بتبدأ من الملاحظات دي.",
                "en": "The next version starts from those notes."
          },
          {
                "ar": "(الشرائح) اللي فيها صور بس بتوصل أسرع من النص.",
                "en": "Slides of pictures alone land faster than text."
          },
          {
                "ar": "(العرض) التفاعلي بيسأل الجمهور في النص.",
                "en": "An interactive talk asks the room questions along the way."
          },
          {
                "ar": "(السؤال) في الشريحة بيفتح نقاش.",
                "en": "A question on the slide opens the discussion."
          },
          {
                "ar": "(الشريحة) اللي فيها سؤال واحد أوضح من اللي فيها عشرة.",
                "en": "One question a slide reads clearer than ten."
          }
    ],
    delivery: [
          {
                "ar": "(مربع النص) بيتكبر بالسحب من زاويته مع Shift للحفاظ على النسبة.",
                "en": "A text box resizes by its corner, with Shift to keep the proportion."
          },
          {
                "ar": "(الخط) في مربع النص بيتظبط من (الصفحة الرئيسية) زي أي نص.",
                "en": "Text in a box is formatted from Home like any other text."
          },
          {
                "ar": "(المسافة) بين السطور من (فقرة) وبتأثر على القراءة.",
                "en": "Line spacing is in Paragraph and affects readability."
          },
          {
                "ar": "(المسافة) قبل وبعد الفقرة أنضف من سطر فاضي.",
                "en": "Space before and after a paragraph reads cleaner than an empty line."
          },
          {
                "ar": "(النص) في العنصر النائب بياخد تنسيق التخطيط.",
                "en": "Text in a placeholder takes the layout's formatting."
          },
          {
                "ar": "(إعادة تعيين) بترجّع التنسيق للتخطيط لو اتلخبط.",
                "en": "Reset returns the formatting to the layout when it drifts."
          },
          {
                "ar": "(التخطيط) بيتغير من (الصفحة الرئيسية) والنص بيفضل.",
                "en": "Changing the layout from Home keeps the text."
          },
          {
                "ar": "(الشرائح) بترث الخط من النسخة الرئيسية.",
                "en": "Slides inherit the type from the master."
          },
          {
                "ar": "(الخط) اليدوي بيتغلب على خط النسخة الرئيسية.",
                "en": "Manual type overrides the master's type."
          },
          {
                "ar": "(إعادة تعيين) بتشيل التنسيق اليدوي.",
                "en": "Reset removes the manual formatting."
          },
          {
                "ar": "(المخطط التفصيلي) في (عرض) بيسهل كتابة المحتوى بسرعة.",
                "en": "Outline view makes writing the content fast."
          },
          {
                "ar": "(النسخ) من المخطط التفصيلي بياخد النص بس.",
                "en": "Copying from the outline takes the text only."
          },
          {
                "ar": "(الاستيراد) من مستند Word بياخد العناوين كشرائح.",
                "en": "Importing from Word takes the headings as slides."
          },
          {
                "ar": "(التصدير) لمستند Word بيطلع النص والصور.",
                "en": "Exporting to Word gives the text and the pictures."
          },
          {
                "ar": "(المذكرات) بتتصدر لمستند Word للتوزيع.",
                "en": "Notes export to Word for handouts."
          },
          {
                "ar": "(الشرائح) في (عرض) بتتقفل وتتفتح بسهولة.",
                "en": "The slide pane collapses and reopens easily."
          },
          {
                "ar": "(الجزء) الجانبي بيتقفل لمساحة أكبر.",
                "en": "The side pane closes for more room."
          },
          {
                "ar": "(التكبير) لـ 100% بيرجّع الحجم الطبيعي.",
                "en": "Zoom to 100% returns the normal size."
          },
          {
                "ar": "(المسطرة) بتظهر من (عرض) وبتساعد في المحاذاة.",
                "en": "The ruler shows from View and helps alignment."
          },
          {
                "ar": "(الشبكة) بتظهر من (عرض) وبتساعد في التوزيع.",
                "en": "The grid shows from View and helps spacing."
          },
          {
                "ar": "(الأدلة) الذكية بتظهر لوحدها أثناء السحب.",
                "en": "Smart guides appear while dragging."
          },
          {
                "ar": "(Alt) مع السحب بيمنع الالتصاق بالشبكة.",
                "en": "Alt while dragging stops snapping to the grid."
          },
          {
                "ar": "(السهم) بيمشي بكسل واحد مع Ctrl.",
                "en": "An arrow key moves one step, finer with Ctrl."
          },
          {
                "ar": "(التحديد) المتعدد بـ Shift أو Ctrl.",
                "en": "Shift and Ctrl select several objects."
          },
          {
                "ar": "(تحديد الكل) بـ Ctrl+A جوه الشريحة.",
                "en": "Ctrl+A selects everything on the slide."
          },
          {
                "ar": "(ترتيب) العناصر بيتظبط من (ترتيب) في (تنسيق).",
                "en": "Object order is set from Arrange in Format."
          },
          {
                "ar": "(المحاذاة) للشريحة كلها بتختار (محاذاة للشريحة).",
                "en": "Align to the slide is an option in the Align menu."
          },
          {
                "ar": "(المركز) الأفقي والرأسي بيتم من (محاذاة) ثم (توسيط).",
                "en": "Centring both ways comes from Align then Middle."
          },
          {
                "ar": "(النسبة) بين العناصر بتتحافظ بـ Shift أثناء التغيير.",
                "en": "Shift keeps proportions while resizing."
          },
          {
                "ar": "(القص) للصورة بيتعمل من (قص) وبيتشال من (إعادة تعيين الصورة).",
                "en": "Crop is undone by Reset Picture."
          },
          {
                "ar": "(الضغط) بيصغّر الملف من غير ما يبان في الشاشة.",
                "en": "Compression shrinks the file without showing on screen."
          },
          {
                "ar": "(الخلفية) الشفافة للصورة بتتشال من (إزالة الخلفية).",
                "en": "A picture's background is removed with Remove Background."
          },
          {
                "ar": "(تأثيرات) الصورة من (تنسيق الصورة).",
                "en": "Picture effects are in Picture Format."
          },
          {
                "ar": "(الحدود) للصورة من (حدود الصورة).",
                "en": "Picture borders are in Picture Border."
          },
          {
                "ar": "(الظل) للصورة من (تأثيرات الصورة).",
                "en": "Picture shadows are in Picture Effects."
          },
          {
                "ar": "(الترتيب) بين الصور والنص مهم للقراءة.",
                "en": "The order of pictures and text matters for reading."
          },
          {
                "ar": "(الوصف) البديل للصورة ضروري للوصول.",
                "en": "Alt text on a picture is essential for accessibility."
          },
          {
                "ar": "(العنوان) على كل شريحة بيساعد قارئ الشاشة.",
                "en": "A title on every slide helps a screen reader."
          },
          {
                "ar": "(الترتيب) للقراءة بيتظبط من (تسهيل الوصول).",
                "en": "Reading order is set under Accessibility."
          },
          {
                "ar": "(الفحص) بيلاقي المشاكل قبل العرض.",
                "en": "The checker finds the problems before the talk."
          },
          {
                "ar": "(التباين) بيتقاس بأدوات والنسبة 4.5:1 حد أدنى.",
                "en": "Contrast is measured, and 4.5:1 is the minimum."
          },
          {
                "ar": "(الخط) الصغير صعب على ضعاف البصر، والـ 24 حد أدنى معقول.",
                "en": "Small type is hard for low vision; 24 point is a sensible floor."
          },
          {
                "ar": "(الألوان) الأحمر والأخضر لوحدهم مش كفاية لعمى الألوان.",
                "en": "Red and green alone fail for colour blindness."
          },
          {
                "ar": "(النص) على الصورة بيحتاج طبقة تعتيم.",
                "en": "Text on a picture needs a dimming layer."
          },
          {
                "ar": "(الصوت) والتعليق بيتسجلوا من (تسجيل العرض).",
                "en": "Narration records with Record Slide Show."
          },
          {
                "ar": "(التوقيت) بيتسجل مع التعليق.",
                "en": "Timings record alongside the narration."
          },
          {
                "ar": "(الفيديو) المصدر بيتحط من (إدراج) ثم (فيديو).",
                "en": "A video is added from Insert then Video."
          },
          {
                "ar": "(الفيديو) بيتقص من (تشغيل) ثم (قص الفيديو).",
                "en": "A video is trimmed from Playback then Trim Video."
          },
          {
                "ar": "(الفيديو) بيبدأ من (تشغيل) ثم (بدء).",
                "en": "A video starts from Playback then Start."
          },
          {
                "ar": "(الفيديو) بيشتغل تلقائي أو بالنقر حسب الاختيار.",
                "en": "A video plays automatically or on click."
          },
          {
                "ar": "(الصوت) بيشتغل في الخلفية لو اتظبط كده.",
                "en": "Audio can play in the background when set that way."
          },
          {
                "ar": "(الوسائط) الكبيرة بتكبر الملف، والضغط بيقلله.",
                "en": "Big media grows the file, and compression reduces it."
          },
          {
                "ar": "(الرابط) لفيديو خارجي بيتطلب نت.",
                "en": "A link to an outside video needs the network."
          },
          {
                "ar": "(التضمين) بيضمن التشغيل من غير نت.",
                "en": "Embedding guarantees playback without the network."
          },
          {
                "ar": "(الرسم) التفاعلي بيتعمل بـ (حركات) على العناصر.",
                "en": "Interactive diagrams are built with animations on objects."
          },
          {
                "ar": "(الارتباط) لشريحة تانية من (إدراج) ثم (رابط).",
                "en": "A link to another slide comes from Insert then Link."
          },
          {
                "ar": "(الارتباط) لملف خارجي بيفتح لو الملف موجود.",
                "en": "A link to a file opens when the file is there."
          },
          {
                "ar": "(الأزرار) التفاعلية بتتعمل من (أشكال) مع ارتباط.",
                "en": "Interactive buttons are shapes with links."
          },
          {
                "ar": "(العرض) التفاعلي بيتطلب تدريب أكتر.",
                "en": "An interactive talk needs more rehearsal."
          },
          {
                "ar": "(الشريحة) الأولى بتحدد النبرة.",
                "en": "The first slide sets the tone."
          },
          {
                "ar": "(الشريحة) الأخيرة بتفضل في الذاكرة.",
                "en": "The last slide stays in memory."
          },
          {
                "ar": "(الوقت) في العرض التدريبي بيتم قياسه.",
                "en": "Timing is measured in the rehearsal."
          },
          {
                "ar": "(التعديل) بعد التدريب بيركز على الأجزاء الطويلة.",
                "en": "After rehearsal, edits target the long parts."
          },
          {
                "ar": "(الشرائح) الطويلة بتتقسم على أكتر من شريحة.",
                "en": "Long slides split over several."
          },
          {
                "ar": "(النص) الطويل بيتحول لمذكرة.",
                "en": "Long text becomes a handout."
          },
          {
                "ar": "(المذكرة) بتتطبع للجمهور لو محتاج تفاصيل.",
                "en": "A handout prints for the room when detail is needed."
          },
          {
                "ar": "(المذكرة) فيها الأرقام والمصادر.",
                "en": "The handout carries the figures and the sources."
          },
          {
                "ar": "(العرض) بيتسجل لو ناس هتتأخر.",
                "en": "The talk is recorded when people will miss it."
          },
          {
                "ar": "(التسجيل) بيتشارك برابط بعد العرض.",
                "en": "The recording is shared by link afterwards."
          },
          {
                "ar": "(الملف) بيتصدّر PDF للمشاركة الواسعة.",
                "en": "The deck exports to PDF for wide sharing."
          },
          {
                "ar": "(الملف) بيتحفظ في مجلد الفصل.",
                "en": "The file is saved in the term's folder."
          },
          {
                "ar": "(الاسم) على الملف فيه الموضوع والتاريخ.",
                "en": "The file name holds the subject and the date."
          },
          {
                "ar": "(النسخة) الاحتياطية على السحابة والفلاشة.",
                "en": "A backup goes to the cloud and a stick."
          },
          {
                "ar": "(المراجعة) مع مدرس تاني بتكشف الافتراضات.",
                "en": "A second teacher's review exposes the assumptions."
          },
          {
                "ar": "(التحديث) للبيانات قبل كل عرض.",
                "en": "The data refreshes before every talk."
          },
          {
                "ar": "(الأرقام) بتتراجع مع المصدر.",
                "en": "Figures are checked against the source."
          },
          {
                "ar": "(المصادر) بتتكتب في آخر شريحة.",
                "en": "Sources go on the last slide."
          },
          {
                "ar": "(الأسئلة) المتوقعة بتتحضر في المذكرة.",
                "en": "Expected questions are prepared in the notes."
          },
          {
                "ar": "(الإجابة) المختصرة أقوى من الطويلة.",
                "en": "A short answer is stronger than a long one."
          },
          {
                "ar": "(التغذية) الراجعة بتتجمع بعد العرض.",
                "en": "Feedback is gathered after the talk."
          },
          {
                "ar": "(العرض) الجاي بيبدأ من الملاحظات دي.",
                "en": "The next talk starts from those notes."
          },
          {
                "ar": "(القالب) الموحد بيوفر الوقت ويحافظ على الشكل.",
                "en": "The shared template saves time and keeps the look."
          },
          {
                "ar": "(القالب) بيتحدث من مكان واحد.",
                "en": "The template is updated in one place."
          },
          {
                "ar": "(الألوان) في القالب بتتوافق مع هوية المركز.",
                "en": "The template's colours follow the centre's identity."
          },
          {
                "ar": "(الخطوط) في القالب بتكون متاحة على أجهزة المركز.",
                "en": "The template's fonts are available on the centre's machines."
          },
          {
                "ar": "(الشعار) في القالب في مكان ثابت.",
                "en": "The logo sits in a fixed place in the template."
          },
          {
                "ar": "(الغلاف) في القالب جاهز للتعبئة.",
                "en": "The cover in the template is ready to fill in."
          },
          {
                "ar": "(الطباعة) بالأبيض والأسود بتغير التباين.",
                "en": "Black and white printing changes the contrast."
          },
          {
                "ar": "(الطباعة) التجريبية بتكشف المشاكل.",
                "en": "A trial print exposes the problems."
          },
          {
                "ar": "(الورق) اللامع بيصعب القراءة في القاعة.",
                "en": "Glossy paper is harder to read in a room."
          },
          {
                "ar": "(النسخ) الورقية بتتوزع قبل العرض لو مطلوبة.",
                "en": "Paper copies go out before the talk when asked for."
          },
          {
                "ar": "(الشاشة) بتتجرب على البروجكتور الحقيقي.",
                "en": "The display is tested on the real projector."
          },
          {
                "ar": "(الإضاءة) في القاعة بتأثر على الألوان.",
                "en": "The room's lighting affects the colours."
          },
          {
                "ar": "(الستائر) بتتظبط لو البروجكتور ضعيف.",
                "en": "Blinds are set when the projector is weak."
          },
          {
                "ar": "(الصوت) بيتجرب على مكبر القاعة.",
                "en": "The sound is tested on the room's speaker."
          },
          {
                "ar": "(الميكروفون) بيتجرب قبل البدء.",
                "en": "The microphone is tested before starting."
          },
          {
                "ar": "(الريموت) بيتجرب مع الشاشة.",
                "en": "The clicker is tested with the display."
          },
          {
                "ar": "(الوقت) بيتظبط على الحائط أو الموبايل.",
                "en": "The clock is set on the wall or the phone."
          },
          {
                "ar": "(البداية) بتحدد التوقع في أول دقيقة.",
                "en": "The first minute sets the expectation."
          },
          {
                "ar": "(النهاية) بتلخص وتشكر.",
                "en": "The end sums up and thanks."
          },
          {
                "ar": "(الأسئلة) بتاخد وقتها في الخطة.",
                "en": "Questions get their time in the plan."
          },
          {
                "ar": "(الخروج) بعد الوقت المحدد بيعمل مشكلة، فالوقت بيتظبط.",
                "en": "Running over creates problems, so the time is held."
          },
          {
                "ar": "(الملف) بيتقفل بعد العرض وقبل الخروج.",
                "en": "The file closes after the talk, before leaving."
          },
          {
                "ar": "(الفلاشة) بتتشال بعد النسخ.",
                "en": "The stick comes out after copying."
          },
          {
                "ar": "(الجهاز) بيتقفل بأمان.",
                "en": "The machine shuts down properly."
          },
          {
                "ar": "(النسخة) على السحابة بتتزامن قبل الخروج.",
                "en": "The cloud copy syncs before leaving."
          },
          {
                "ar": "(الأرشيف) بيحفظ نسخة نهائية.",
                "en": "The archive keeps a final copy."
          },
          {
                "ar": "(الملاحظات) من العرض بتتكتب في نفس اليوم.",
                "en": "Notes from the talk are written the same day."
          },
          {
                "ar": "(التحسين) في العرض الجاي بيبدأ من الملاحظات.",
                "en": "The next version improves from those notes."
          },
          {
                "ar": "(التدريب) المستمر بيخلي العرض أقوى.",
                "en": "Repeated rehearsal makes the talk stronger."
          },
          {
                "ar": "(الجمهور) بيتظبط على مستواه مش على مستواك.",
                "en": "The talk is pitched at the room, not at you."
          },
          {
                "ar": "(المثال) العملي بيوصل أسرع من الشرح النظري.",
                "en": "A worked example lands faster than theory."
          },
          {
                "ar": "(السؤال) للجمهور بيفتح انتباههم.",
                "en": "A question to the room wakes them up."
          },
          {
                "ar": "(القصة) القصيرة بتثبت الفكرة.",
                "en": "A short story fixes the idea."
          },
          {
                "ar": "(التكرار) للنقطة المهمة بيساعد الحفظ.",
                "en": "Repeating the key point helps memory."
          },
          {
                "ar": "(الخلاصة) بتتكرر في النهاية.",
                "en": "The summary repeats at the end."
          },
          {
                "ar": "(العرض) الناجح بيبني على اللي قبله.",
                "en": "A good talk builds on the one before."
          },
          {
                "ar": "(الملاحظات) من الجمهور بتوجه العرض الجاي.",
                "en": "The room's notes steer the next talk."
          },
          {
                "ar": "(الملف) النهائي بيتأرشف للرجوع.",
                "en": "The final file is archived for later."
          },
          {
                "ar": "(الأرشفة) بتحفظ الجهد لمشاريع مشابهة.",
                "en": "The archive saves effort on similar work."
          }
    ],
    close: [
          {
                "ar": "(العرض) بيتقفل بعد ما تتأكد إن الملف اتحفظ على السحابة.",
                "en": "Close the deck once the file is confirmed saved to the cloud."
          },
          {
                "ar": "(الملاحظات) المكتوبة بعد العرض بتتحول لتعديلات في النسخة الجاية.",
                "en": "Notes written after the talk become edits in the next version."
          }
    ]
  },
};
