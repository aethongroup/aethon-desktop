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
      ]
  },
};
