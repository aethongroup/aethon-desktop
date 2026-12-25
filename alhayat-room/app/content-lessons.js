/* THE LESSONS THAT ARE OURS, IN THEIR OWN FILE.
 *
 * content.js is the owner's own lesson text and is not edited by us. content-items.js holds the reference items. This
 * file holds the lessons we write, one subject at a time, and the build merges it into the app's content the same way
 * the items are merged: deterministically, in the order written here, with a duplicate lesson id refused by name rather
 * than one silently winning.
 *
 * The first lesson here is the one he asked for on 2026-12-25: «يكون فيه درس اختصارات vs code». It is written to what
 * this editor really does - because a lesson that overstates the editor is worse than no lesson, since the student finds
 * out by pressing the key.
 */
window.CONTENT_LESSONS = {
  code: {
    name: { ar: "الكود", en: "Code" },
    desc: { ar: "الكتابة في شاشة الكود: الملفات والاختصارات والتشغيل.", en: "Working in the code screen: files, shortcuts and running." },
    units: [
      {
        id: "code-start",
        title: { ar: "الأساسيات والاختصارات", en: "Basics and shortcuts" },
        lessons: [
          {
            id: "code-shortcuts",
            title: { ar: "اختصارات VS Code اللي بتستخدمها كل دقيقة", en: "The VS Code shortcuts you use every minute" },
            mins: 18,
            goal: {
              ar: "تعمل الأشغال المتكررة في المحرر من غير ما تسيب الكيبورد، وتفهم الفرق بين اللي شغال على الكمبيوتر واللي بيشتغل على الموبايل.",
              en: "Do the repetitive editor work without leaving the keyboard, and know which of it works on a computer and which on a phone."
            },
            blocks: [
              { t: "p",
                ar: "الاختصارات مش حيلة تحفظها، هي الطريقة اللي بتفضل فيها إيدك على الكيبورد وعينك على الكود. الدرس ده فيه الاختصارات اللي بتتكرر كل دقيقة، بالاسم اللي بيستخدمه VS Code نفسه، ومكتوب جنب كل واحد اللي بيعمله في المحرر هنا. اللي المحرر مايعملوش مكتوب إنه مايعملهوش، عشان متجربش مفتاح وتلاقيه مابيعملش حاجة.",
                en: "Shortcuts are not tricks to memorise; they are how your hands stay on the keyboard and your eyes stay on the code. This lesson has the ones that repeat every minute, under the names VS Code itself uses, with what each one does in this editor beside it. What this editor does not do is written down as not done, so you do not press a key and find nothing happens." },
              { t: "tbl",
                head: ["Windows / Linux", "Mac", "What it does here"],
                rows: [
                  ["Ctrl + /", "Cmd + /", "Comments the line, or takes the comment off it. The marker is the language's own: // for JavaScript, # for Python."],
                  ["Shift + Alt + ↓", "Shift + Option + ↓", "Copies the line down; the caret stays on the copy."],
                  ["Alt + ↑ / ↓", "Option + ↑ / ↓", "Moves the line past its neighbour, indentation and all."],
                  ["Tab / Shift + Tab", "Tab / Shift + Tab", "Indents the selected lines, or takes one level off."],
                  ["Ctrl + Z", "Cmd + Z", "Undo."],
                  ["Ctrl + Shift + Z", "Cmd + Shift + Z", "Redo, back to exactly what the undo took away."],
                  ["Ctrl + D", "Cmd + D", "Selects the next occurrence of what you selected. This editor has one caret, so it moves the selection rather than giving you a real multi-cursor."],
                  ["Ctrl + G", "Cmd + G", "Asks for a line number and puts the caret on it."],
                  ["Ctrl + F", "Cmd + F", "Find in this file."],
                  ["Ctrl + H", "Cmd + H", "Find and replace."],
                  ["Ctrl + Enter", "Cmd + Enter", "Runs the file."],
                  ["Ctrl + S", "Cmd + S", "Says the file is saved. Everything you type here is already saved, so the key is quiet and does not change anything."]
                ] },
              { t: "p",
                ar: "أربعة اختصارات دي مش بتاعتنا، بتاعة النظام: Ctrl + A بيحدد الكل، وCtrl + C وX وV بيقصوا وينسخوا ويلزقوا. المحرر مابيتدخلش فيها، فلو مش شغالة عندك المشكلة في الجهاز مش في البرنامج.",
                en: "Four of the ones you may expect are the system's, not ours: Ctrl + A selects everything, and Ctrl + C, X and V copy, cut and paste. The editor does not intercept them, so if they do not work the cause is the device, not the program." },
              { t: "p",
                ar: "وعلى الموبايل مفيش Ctrl. عشان كده في المحرر علامة كيبورد صغيرة جنب أسماء الصفحات: تدوس عليها تلاقي نفس الأوامر مكتوبة بمفاتيحها، وتدوس على السطر ينفذ. الاختصار واحد، اللي بيتغير هو إزاي توصله.",
                en: "On a phone there is no Ctrl. So the editor carries a small keyboard mark beside the page tabs: press it and the same commands are listed with their keys, and pressing a row runs it. The shortcut is the same; only how you reach it changes." },
              { t: "p",
                ar: "وواحد مش موجود خالص: التحديد المتعدد الحقيقي (أكتر من مؤشر في نفس الوقت). Ctrl + D بينقلك للظهور اللي بعده، وده اللي المحرر بيعمله. لو شفت درس بيقول غير كده، الدرس غلط.",
                en: "And one thing is not here at all: a real multi-cursor - more than one caret at once. Ctrl + D moves you to the next occurrence, and that is what this editor does. A lesson that says otherwise is wrong." }
            ],
            ex: [
              { type: "choice",
                q: { ar: "عايز تعلّق سطر في JavaScript من غير ما تسيب الكيبورد. بتدوس إيه؟", en: "You want to comment a line of JavaScript without leaving the keyboard. What do you press?" },
                opts: ["Ctrl + /", "Ctrl + K", "Ctrl + T", "Ctrl + C"],
                a: 0,
                why: { ar: "Ctrl + / بيحط // في أول السطر، ونفس المفتاح بيشيله.", en: "Ctrl + / puts // at the start of the line, and the same key takes it off." } },
              { type: "choice",
                q: { ar: "إيه اللي بيحصل لما تدوس Ctrl + S هنا؟", en: "What happens when you press Ctrl + S here?" },
                opts: ["بيحفظ الملف لأول مرة", "بيقول إن الملف محفوظ، لأن كل حرف بيتحفظ أول ما تكتبه", "بيفتح نافذة الحفظ", "مابيعملش حاجة"],
                a: 1,
                why: { ar: "الحفظ هنا تلقائي مع كل حرف، فالزرار بيطمنك وخلاص.", en: "Saving here happens with every keystroke, so the key reassures you and nothing more." } },
              { type: "choice",
                q: { ar: "على الموبايل، إزاي تنفذ أمر Ctrl + / من غير كيبورد؟", en: "On a phone, how do you run Ctrl + / without a keyboard?" },
                opts: ["مفيش طريقة", "من علامة الكيبورد جنب أسماء الصفحات، وتختار السطر المكتوب فيه Ctrl + /", "من قايمة الإعدادات", "بتكتب الأمر في الملف"],
                a: 1,
                why: { ar: "العلامة بتفتح نفس الأوامر بمفاتيحها، والسطر بينفذ الأمر.", en: "The mark opens the same commands with their keys, and the row runs the command." } }
            ]
          }
        ]
      }
    ]
  }
};
