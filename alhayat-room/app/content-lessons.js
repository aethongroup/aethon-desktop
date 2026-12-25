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
  },
  english: {
   "name": {
    "ar": "الانجليزي",
    "en": "English"
   },
   "desc": {
    "ar": "انجليزي الشغل والمركز: كلمات، جُمل، مكالمات، وايميل — من أول تحية لحد مقابلة الشغل",
    "en": "Workplace English: words, sentences, phone calls and email, from a greeting to a job interview"
   },
   "units": [
    {
     "id": "e-u5",
     "title": {
      "ar": "الوحدة 5 — التعرّف: اسمك وشغلك وبلدك",
      "en": "Unit 5 — Introducing yourself: name, job, country"
     },
     "lessons": [
      {
       "id": "e11",
       "mins": 12,
       "title": {
        "ar": "Hello, I am…",
        "en": "Hello, I am…"
       },
       "goal": {
        "ar": "تعرّف نفسك في تلات جُمل صح: اسمك، شغلك، وبلدك، وتسأل حد عن نفس الحاجات وتفهم رده.",
        "en": "Introduce yourself in three correct sentences - name, job, country - and ask someone the same questions."
       },
       "blocks": [
        {
         "t": "p",
         "en": "The verb to be has three forms in the present: I am, you/we/they are, he/she/it is. In speech we shorten them - I'm, you're, he's, she's, we're, they're. The short form belongs in conversation; the long form belongs on a form or in a formal letter.",
         "ar": "فعل to be ليه تلات صور في المضارع: am مع I، وare مع you وwe وthey، وis مع he وshe وit. في الكلام بنقصرها: I'm وyou're وhe's وshe's وwe're وthey're. القصير للكلام، والطويل للاستمارات والخطابات الرسمية."
        },
        {
         "t": "words",
         "items": [
          [
           "name",
           "اسم"
          ],
          [
           "student",
           "طالب"
          ],
          [
           "teacher",
           "مدرّس"
          ],
          [
           "centre",
           "مركز"
          ],
          [
           "job",
           "شغل / وظيفة"
          ],
          [
           "from",
           "من"
          ],
          [
           "friend",
           "صاحب"
          ],
          [
           "class",
           "فصل"
          ],
          [
           "morning",
           "صبح"
          ],
          [
           "evening",
           "مسا"
          ],
          [
           "welcome",
           "أهلًا وسهلًا"
          ],
          [
           "meet",
           "يتقابل مع"
          ],
          [
           "spell",
           "يتهجّى"
          ],
          [
           "address",
           "عنوان"
          ]
         ]
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I am Ali. I am a student at Al-Hayat centre.",
           "ar": "أنا علي. أنا طالب في مركز الحياة."
          },
          {
           "en": "She is Mona. She is a teacher.",
           "ar": "هي منة. هي مدرّسة."
          },
          {
           "en": "We are from Egypt.",
           "ar": "احنا من مصر."
          },
          {
           "en": "My name is Sara and I am from Cairo.",
           "ar": "اسمي سارة وأنا من القاهرة."
          },
          {
           "en": "He is a student and his friend is a teacher.",
           "ar": "هو طالب وصاحبه مدرّس."
          }
         ]
        },
        {
         "t": "tbl",
         "head": [
          "Country",
          "Nationality"
         ],
         "rows": [
          [
           "Egypt",
           "Egyptian"
          ],
          [
           "Sudan",
           "Sudanese"
          ],
          [
           "Saudi Arabia",
           "Saudi"
          ],
          [
           "England",
           "English"
          ],
          [
           "France",
           "French"
          ],
          [
           "Germany",
           "German"
          ],
          [
           "Turkey",
           "Turkish"
          ],
          [
           "Italy",
           "Italian"
          ]
         ]
        },
        {
         "t": "note",
         "en": "Use from + country, but nationality without from: I am from Egypt / I am Egyptian. Never say I am from Egyptian.",
         "ar": "from بتيجي قبل البلد، لكن الجنسية بتيجي من غير from: I am from Egypt / I am Egyptian. متقولش I am from Egyptian."
        },
        {
         "t": "p",
         "en": "To ask, put the verb first: Are you a student? Is he a teacher? Where are you from? The short answer repeats the verb, not the whole sentence: Yes, I am. No, I'm not.",
         "ar": "عشان تسأل، قدّم الفعل: Are you a student? Is he a teacher? Where are you from? والإجابة القصيرة بتعيد الفعل مش الجملة كلها: Yes, I am. No, I'm not."
        },
        {
         "t": "ex",
         "title": {
          "ar": "حوار كامل",
          "en": "A full exchange"
         },
         "lines": [
          {
           "en": "Hello, I'm Hana. What's your name?",
           "ar": "أهلًا، أنا هنا. اسمك إيه؟"
          },
          {
           "en": "My name is Omar. Nice to meet you.",
           "ar": "اسمي عمر. تشرفنا."
          },
          {
           "en": "Nice to meet you too. Where are you from?",
           "ar": "الشرف ليا. انت منين؟"
          },
          {
           "en": "I'm from Fayoum. And you?",
           "ar": "أنا من الفيوم. وانت؟"
          },
          {
           "en": "I'm from Cairo. Are you a student here?",
           "ar": "أنا من القاهرة. انت طالب هنا؟"
          },
          {
           "en": "Yes, I am. I study English at the centre.",
           "ar": "أيوه. بدرس إنجليزي في المركز."
          }
         ]
        },
        {
         "t": "note",
         "en": "A job needs a or an before it: I am a student, she is a teacher, he is an engineer. Without a, the sentence sounds unfinished.",
         "ar": "الوظيفة محتاجة a أو an قبلها: I am a student، she is a teacher، he is an engineer. من غيرها الجملة بتبان ناقصة."
        },
        {
         "t": "p",
         "en": "The mistake to avoid is adding am to a verb: I am work, she is study. be only joins a noun or an adjective to the person. For a job you need a or an: I'm a technician, not I'm technician.",
         "ar": "الغلطة اللي تستاهل تركيز: متحطش am قبل الفعل. I am work وshe is study غلط. be بتربط الشخص باسم أو صفة بس. وللشغل لازم a أو an: I'm a technician، مش I'm technician."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "I ___ a student at Al-Hayat centre.",
          "en": "I ___ a student at Al-Hayat centre."
         },
         "opts": [
          "am",
          "is",
          "are",
          "be"
         ],
         "a": 0,
         "why": {
          "ar": "مع I بنستخدم am دايماً.",
          "en": "I always takes am."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "She ___ from Egypt.",
          "en": "She ___ from Egypt."
         },
         "opts": [
          "am",
          "is",
          "are",
          "be"
         ],
         "a": 1,
         "why": {
          "ar": "she مفرد غايب، فبتاخد is.",
          "en": "she is third person singular, so it takes is."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ you a teacher?",
          "en": "___ you a teacher?"
         },
         "opts": [
          "Am",
          "Is",
          "Are",
          "Be"
         ],
         "a": 2,
         "why": {
          "ar": "you بتاخد are، وفي السؤال بتتقدّم: Are you…?",
          "en": "you takes are, and the question puts it first: Are you…?"
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "He is ___ engineer.",
          "en": "He is ___ engineer."
         },
         "opts": [
          "a",
          "an",
          "the",
          "-"
         ],
         "a": 1,
         "why": {
          "ar": "engineer بتبدأ بصوت متحرك، فبتاخد an.",
          "en": "engineer starts with a vowel sound, so it takes an."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I'm from Egypt. I'm ___. (اكتب الجنسية)",
          "en": "Complete: I'm from Egypt. I'm ___. (write the nationality)"
         },
         "a": [
          "Egyptian",
          "egyptian"
         ],
         "why": {
          "ar": "الجنسية بتيجي من غير from، وبتتكتب بحرف كبير.",
          "en": "The nationality comes without from, and it is capitalised."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل السؤال: ___ is your name?",
          "en": "Complete the question: ___ is your name?"
         },
         "a": [
          "What",
          "what"
         ],
         "why": {
          "ar": "السؤال عن الاسم بـ What is your name?",
          "en": "Asking about a name uses What is your name?"
         }
        }
       ]
      },
      {
       "id": "e12",
       "mins": 13,
       "title": {
        "ar": "My, your, his: الضمائر والملكية",
        "en": "My, your, his: pronouns and possession"
       },
       "goal": {
        "ar": "تقول إن حاجة تخصك أو تخص حد تاني بالضمير الصح، وتفرّق بين he وhis وhim.",
        "en": "Say that something belongs to you or to someone else with the right word, and keep he, his and him apart."
       },
       "blocks": [
        {
         "t": "p",
         "en": "English has one word for a subject (he), one for possession (his), and one for an object (him). Arabic uses the same small word for several of these jobs, so the mistake is natural - and it is the one teachers hear most.",
         "ar": "الإنجليزي بيفرّق بين ضمير الفاعل (he)، وضمير الملكية (his)، وضمير المفعول (him). العربي بيستخدم كلمة صغيرة واحدة لأكتر من وظيفة، فالغلط طبيعي، وهو أشهر غلط بيسمعه المدرّس."
        },
        {
         "t": "tbl",
         "head": [
          "Subject",
          "Possessive",
          "Object"
         ],
         "rows": [
          [
           "I",
           "my",
           "me"
          ],
          [
           "you",
           "your",
           "you"
          ],
          [
           "he",
           "his",
           "him"
          ],
          [
           "she",
           "her",
           "her"
          ],
          [
           "it",
           "its",
           "it"
          ],
          [
           "we",
           "our",
           "us"
          ],
          [
           "they",
           "their",
           "them"
          ]
         ]
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "This is my book and that is your book.",
           "ar": "ده كتابي وده كتابك."
          },
          {
           "en": "He is my friend. His name is Omar.",
           "ar": "هو صاحبي. اسمه عمر."
          },
          {
           "en": "She is a teacher. Her class is big.",
           "ar": "هي مدرّسة. فصلها كبير."
          },
          {
           "en": "We study here. Our centre is in Fayoum.",
           "ar": "احنا بندرس هنا. مركزنا في الفيوم."
          },
          {
           "en": "They are students. Their books are new.",
           "ar": "هما طلبة. كتبهم جديدة."
          }
         ]
        },
        {
         "t": "note",
         "en": "his + something = his book. him = after a verb or preposition: I know him, with him. Never say his book for the object, and never say I know his.",
         "ar": "his + حاجة = his book. وhim بعد الفعل أو حرف الجر: I know him، with him. متقولش I know his ولا his book في محل المفعول."
        },
        {
         "t": "p",
         "en": "The owner can also be a name, and then we add 's: Ahmed's phone, the teacher's room. For plural owners the apostrophe goes after the s: the students' books.",
         "ar": "الملكية ممكن تبقى باسم، ووقتها بنضيف 's: Ahmed's phone، the teacher's room. وللجمع الـ ' بتيجي بعد الـ s: the students' books."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال على 's",
          "en": "'s in use"
         },
         "lines": [
          {
           "en": "This is Ahmed's phone.",
           "ar": "ده تليفون أحمد."
          },
          {
           "en": "Where is the teacher's room?",
           "ar": "فين أوضة المدرّس؟"
          },
          {
           "en": "The students' books are on the table.",
           "ar": "كتب الطلبة على الترابيزة."
          }
         ]
        },
        {
         "t": "words",
         "items": [
          [
           "book",
           "كتاب"
          ],
          [
           "phone",
           "تليفون"
          ],
          [
           "room",
           "أوضة"
          ],
          [
           "table",
           "ترابيزة"
          ],
          [
           "bag",
           "شنطة"
          ],
          [
           "key",
           "مفتاح"
          ],
          [
           "car",
           "عربية"
          ],
          [
           "brother",
           "أخ"
          ],
          [
           "sister",
           "أخت"
          ],
          [
           "father",
           "أب"
          ],
          [
           "mother",
           "أم"
          ],
          [
           "house",
           "بيت"
          ]
         ]
        },
        {
         "t": "note",
         "en": "its = belonging to it (the phone and its cover). it's = it is. They look almost the same and mean completely different things.",
         "ar": "its = ملكية للحاجة (the phone and its cover). وit's = it is. شكلهم قريب جدًا ومعناهم مختلف تمامًا."
        },
        {
         "t": "p",
         "en": "Arabic says the book of Ahmed; English turns it round and adds 's: Ahmed's book. For things, use of: the door of the office. People take 's, objects take of, and mixing them is the mistake to watch.",
         "ar": "العربي بيقول كتاب أحمد؛ والإنجليزي بيقلبها وبيحط 's: Ahmed's book. وللأشياء بيستخدم of: the door of the office. الناس بتاخد 's والأشياء بتاخد of، والخلط بينهم هو الغلطة اللي تخلي بالك منها."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "This is Sara. ___ bag is red.",
          "en": "This is Sara. ___ bag is red."
         },
         "opts": [
          "His",
          "Her",
          "Him",
          "She"
         ],
         "a": 1,
         "why": {
          "ar": "sara بنت، فالملكية her.",
          "en": "Sara is female, so the possessive is her."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I know Ahmed. I work with ___.",
          "en": "I know Ahmed. I work with ___."
         },
         "opts": [
          "he",
          "his",
          "him",
          "her"
         ],
         "a": 2,
         "why": {
          "ar": "بعد حرف الجر بنستخدم ضمير المفعول him.",
          "en": "After a preposition we use the object pronoun him."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "The students put ___ books on the desk.",
          "en": "The students put ___ books on the desk."
         },
         "opts": [
          "their",
          "they",
          "them",
          "his"
         ],
         "a": 0,
         "why": {
          "ar": "books بتاعة الطلبة، فالملكية their.",
          "en": "The books belong to the students, so their."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Where is ___ room? (الاوضة بتاعة المدرّس)",
          "en": "Where is ___ room? (the teacher's room)"
         },
         "opts": [
          "teacher",
          "teachers",
          "teacher's",
          "of teacher"
         ],
         "a": 2,
         "why": {
          "ar": "الملكية بـ 's: the teacher's room.",
          "en": "Possession takes 's: the teacher's room."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: This is my brother. ___ name is Ali.",
          "en": "Complete: This is my brother. ___ name is Ali."
         },
         "a": [
          "His",
          "his"
         ],
         "why": {
          "ar": "brother مفرد مذكر، فالملكية his.",
          "en": "brother is masculine singular, so his."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: We love ___ centre. (مركزنا)",
          "en": "Complete: We love ___ centre. (our centre)"
         },
         "a": [
          "our"
         ],
         "why": {
          "ar": "we ← our.",
          "en": "we becomes our."
         }
        }
       ]
      },
      {
       "id": "e13",
       "mins": 12,
       "title": {
        "ar": "a, an, the: الأداة الصح",
        "en": "a, an, the: the right article"
       },
       "goal": {
        "ar": "تختار بين a وan وthe، وتعرف إمتى مفيش أداة خالص، من غير ما تفكر كتير.",
        "en": "Choose between a, an and the, and know when no article is needed at all."
       },
       "blocks": [
        {
         "t": "p",
         "en": "a or an goes with one thing you have not named before: I have a phone. the goes with a thing both of you already know: the phone is on the table. That is the whole rule in two lines; everything else is practice.",
         "ar": "a أو an مع حاجة مفردة بتتكلم عنها أول مرة: I have a phone. وthe مع حاجة الطرفين عارفينها: the phone is on the table. دي القاعدة كلها في سطرين، والباقي تمرين."
        },
        {
         "t": "p",
         "en": "a or an follows the sound, not the letter. an hour (the h is silent), an engineer, an office. But a university, a European city (the sound is /ju/).",
         "ar": "a وan بتمشي على الصوت مش الحرف: an hour (الـ h ساكنة)، an engineer، an office. لكن a university وa European city (الصوت /ju/)."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I am a student. I have a book and an exercise book.",
           "ar": "أنا طالب. معايا كتاب وكشكول."
          },
          {
           "en": "The book is new.",
           "ar": "الكتاب جديد."
          },
          {
           "en": "There is an office on the first floor.",
           "ar": "فيه مكتب في الدور الأول."
          },
          {
           "en": "The office is closed today.",
           "ar": "المكتب مقفول النهاردة."
          }
         ]
        },
        {
         "t": "note",
         "en": "No article for general plurals and uncountable things: I like books. Water is important. Students work hard. Arabic uses no article here too, so trust your instinct.",
         "ar": "مفيش أداة مع الجمع العام واللامعدود: I like books، Water is important، Students work hard. العربي كمان مابيحطش أداة هنا، فاتّكل على حسّك."
        },
        {
         "t": "p",
         "en": "No article before countries, cities, streets and meals: in Egypt, in Cairo, on Tahrir Street, after lunch. But we do say the USA, the UK, the Netherlands.",
         "ar": "مفيش أداة قبل البلاد والمدن والشوارع والوجبات: in Egypt، in Cairo، on Tahrir Street، after lunch. لكن بنقول the USA وthe UK وthe Netherlands."
        },
        {
         "t": "words",
         "items": [
          [
           "office",
           "مكتب"
          ],
          [
           "floor",
           "دور"
          ],
          [
           "door",
           "باب"
          ],
          [
           "window",
           "شباك"
          ],
          [
           "chair",
           "كرسي"
          ],
          [
           "pen",
           "قلم"
          ],
          [
           "paper",
           "ورق"
          ],
          [
           "desk",
           "مكتب (ترابيزة)"
          ],
          [
           "engineer",
           "مهندس"
          ],
          [
           "hour",
           "ساعة (مدة)"
          ],
          [
           "university",
           "جامعة"
          ],
          [
           "office hours",
           "ساعات العمل"
          ]
         ]
        },
        {
         "t": "note",
         "en": "A job always takes a or an: I am a nurse, she is an accountant. Saying I am nurse is one of the clearest signs of a beginner.",
         "ar": "الوظيفة دايماً بتاخد a أو an: I am a nurse، she is an accountant. إنك تقول I am nurse من أوضح علامات المبتدئ."
        },
        {
         "t": "p",
         "en": "Watch the article in the phrases you say every day: go to work (no article), go to the office (the), work in a workshop (a). go to work means your job; go to the office means a specific building both of you know.",
         "ar": "خد بالك من الأداة في التعبيرات اللي بتقولها كل يوم: go to work (من غير أداة)، go to the office (بـ the)، work in a workshop (بـ a). وgo to work معناها شغلك؛ وgo to the office معناها مبنى محدد الطرفين عارفينه."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "She is ___ engineer at a big company.",
          "en": "She is ___ engineer at a big company."
         },
         "opts": [
          "a",
          "an",
          "the",
          "-"
         ],
         "a": 1,
         "why": {
          "ar": "engineer بتبدأ بصوت متحرك.",
          "en": "engineer starts with a vowel sound."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I have ___ hour before the class.",
          "en": "I have ___ hour before the class."
         },
         "opts": [
          "a",
          "an",
          "the",
          "-"
         ],
         "a": 1,
         "why": {
          "ar": "hour بتبدأ بصوت متحرك لأن الـ h ساكنة.",
          "en": "hour starts with a vowel sound because the h is silent."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "He studies at ___ university in Cairo.",
          "en": "He studies at ___ university in Cairo."
         },
         "opts": [
          "a",
          "an",
          "the",
          "-"
         ],
         "a": 0,
         "why": {
          "ar": "university بتبدأ بصوت /ju/، فبتاخد a.",
          "en": "university starts with the /ju/ sound, so a."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ books are on the table. (الكتب اللي عارفينها)",
          "en": "___ books are on the table. (the books we know)"
         },
         "opts": [
          "A",
          "An",
          "The",
          "-"
         ],
         "a": 2,
         "why": {
          "ar": "الحاجة المعروفة بتاخد the.",
          "en": "A known thing takes the."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I work in ___ office in Fayoum. (أول مرة نتكلم عنه)",
          "en": "Complete: I work in ___ office in Fayoum. (first mention)"
         },
         "a": [
          "an"
         ],
         "why": {
          "ar": "أول ذكر + صوت متحرك = an office.",
          "en": "First mention plus a vowel sound gives an office."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I am from ___. (بلدك)",
          "en": "Complete: I am from ___. (your country)"
         },
         "a": [
          "Egypt",
          "egypt"
         ],
         "why": {
          "ar": "أسماء البلاد من غير أداة.",
          "en": "Country names take no article."
         }
        }
       ]
      },
      {
       "id": "e14",
       "mins": 14,
       "title": {
        "ar": "الروتين اليومي: المضارع البسيط",
        "en": "My day: the present simple"
       },
       "goal": {
        "ar": "تحكي عن يومك بالظبط، وتستخدم s الصح مع he وshe، وتقول الساعة اللي بتعمل فيها كل حاجة.",
        "en": "Describe your day accurately, put the -s on the right person, and say the time you do each thing."
       },
       "blocks": [
        {
         "t": "p",
         "en": "The present simple describes what happens again and again: habits, routines, facts. The verb stays as it is for I, you, we, they - and takes -s for he, she, it. I work / he works.",
         "ar": "المضارع البسيط بيوصف اللي بيحصل بشكل متكرر: العادات والروتين والحقايق. الفعل بيفضل زي ما هو مع I وyou وwe وthey، وبياخد s مع he وshe وit: I work / he works."
        },
        {
         "t": "ex",
         "title": {
          "ar": "يوم كامل",
          "en": "A full day"
         },
         "lines": [
          {
           "en": "I get up at six and I have breakfast at half past six.",
           "ar": "بصحى ستة وبفطر ستة ونص."
          },
          {
           "en": "I go to the centre at eight. The class starts at nine.",
           "ar": "بروح المركز تمانية. الحصة بتبدأ تسعة."
          },
          {
           "en": "She works in an office. She finishes at four.",
           "ar": "هي بتشتغل في مكتب. بتخلص أربعة."
          },
          {
           "en": "We have lunch at two and we go home at five.",
           "ar": "بنتغدى اتنين ونروح البيت خمسة."
          },
          {
           "en": "He studies English every evening.",
           "ar": "هو بيدرس إنجليزي كل ليلة."
          }
         ]
        },
        {
         "t": "p",
         "en": "To make a negative, use do not (don't) or does not (doesn't) and keep the verb plain: I don't work on Friday. He doesn't work on Friday. The -s moves to doesn't, so the verb loses it.",
         "ar": "النفي بـ do not (don't) أو does not (doesn't) والفعل بيفضل مصدر: I don't work on Friday، He doesn't work on Friday. الـ s بتنتقل لـ doesn't، فالفعل بيخليها."
        },
        {
         "t": "p",
         "en": "To ask, put do or does first: Do you work here? Does she study English? The answer repeats the helper: Yes, I do. No, she doesn't.",
         "ar": "السؤال بـ do أو does في الأول: Do you work here? Does she study English? والإجابة بتعيد الفعل المساعد: Yes, I do. No, she doesn't."
        },
        {
         "t": "tbl",
         "head": [
          "Time",
          "What I do"
         ],
         "rows": [
          [
           "6:00",
           "get up"
          ],
          [
           "6:30",
           "have breakfast"
          ],
          [
           "8:00",
           "go to the centre"
          ],
          [
           "9:00",
           "the class starts"
          ],
          [
           "2:00",
           "have lunch"
          ],
          [
           "5:00",
           "go home"
          ]
         ]
        },
        {
         "t": "note",
         "en": "Use on with days, at with times, in with months: on Monday, at nine o'clock, in July. Say on Monday, never in Monday.",
         "ar": "on مع الأيام، at مع الساعات، in مع الشهور: on Monday، at nine o'clock، in July. قول on Monday، مش in Monday."
        },
        {
         "t": "words",
         "items": [
          [
           "get up",
           "يصحى من النوم"
          ],
          [
           "have breakfast",
           "يتفطر"
          ],
          [
           "start",
           "يبدأ"
          ],
          [
           "finish",
           "يخلص"
          ],
          [
           "go home",
           "يروح البيت"
          ],
          [
           "study",
           "يدرس"
          ],
          [
           "work",
           "يشتغل"
          ],
          [
           "every day",
           "كل يوم"
          ],
          [
           "usually",
           "عادةً"
          ],
          [
           "always",
           "دايماً"
          ],
          [
           "sometimes",
           "ساعات"
          ],
          [
           "never",
           "أبدًا"
          ]
         ]
        },
        {
         "t": "p",
         "en": "The s on the verb is the mistake that never stops: he works, she starts, it finishes. With I, you, we, they there is no s. And for transport, by takes no article: by bus, by car, on foot.",
         "ar": "الـ s على الفعل هي الغلطة اللي مش بتخلص: he works، she starts، it finishes. ومع I وyou وwe وthey مفيش s. وللمواصلات، by من غير أداة: by bus، by car، on foot."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "She ___ at nine every morning.",
          "en": "She ___ at nine every morning."
         },
         "opts": [
          "start",
          "starts",
          "starting",
          "is start"
         ],
         "a": 1,
         "why": {
          "ar": "she بتاخد s في المضارع البسيط.",
          "en": "she takes -s in the present simple."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "He ___ work on Friday.",
          "en": "He ___ work on Friday."
         },
         "opts": [
          "don't",
          "doesn't",
          "not",
          "isn't"
         ],
         "a": 1,
         "why": {
          "ar": "he في النفي بتاخد doesn't.",
          "en": "he takes doesn't in the negative."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ you study English every day?",
          "en": "___ you study English every day?"
         },
         "opts": [
          "Do",
          "Does",
          "Are",
          "Is"
         ],
         "a": 0,
         "why": {
          "ar": "you بتاخد do في السؤال.",
          "en": "you takes do in questions."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I go to the centre ___ Monday.",
          "en": "I go to the centre ___ Monday."
         },
         "opts": [
          "in",
          "on",
          "at",
          "to"
         ],
         "a": 1,
         "why": {
          "ar": "الأيام بتاخد on.",
          "en": "Days take on."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: My father ___ (work) in a factory.",
          "en": "Complete: My father ___ (work) in a factory."
         },
         "a": [
          "works"
         ],
         "why": {
          "ar": "father = he، فالفعل بياخد s.",
          "en": "father is he, so the verb takes -s."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I ___ (not / work) on Saturday.",
          "en": "Complete: I ___ (not / work) on Saturday."
         },
         "a": [
          "don't work",
          "do not work"
         ],
         "why": {
          "ar": "I في النفي بتاخد don't + مصدر.",
          "en": "I takes don't plus the plain verb."
         }
        }
       ]
      },
      {
       "id": "e15",
       "mins": 13,
       "title": {
        "ar": "الأرقام والتواريخ والساعة",
        "en": "Numbers, dates and time"
       },
       "goal": {
        "ar": "تقرا وتقول أرقام وتواريخ وساعات صح، وتفهم رقم تليفون وسعر لما حد يقوله بسرعة.",
        "en": "Read and say numbers, dates and times correctly, and catch a phone number or a price said quickly."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Numbers from thirteen to nineteen end in -teen; the tens end in -ty. The stress is different too: thirTEEN, THIRty. If the other person hears the wrong one, repeat it with the stress: I said thirteen, one-three.",
         "ar": "الأرقام من 13 لـ 19 بتنتهي بـ teen، والعشرات بـ ty. النبرة مختلفة كمان: thirTEEN وTHIRty. لو الطرف التاني سمع الرقم الغلط، أعده بالنبرة: I said thirteen, one-three."
        },
        {
         "t": "tbl",
         "head": [
          "Number",
          "Say it"
         ],
         "rows": [
          [
           "13 / 30",
           "thirteen / thirty"
          ],
          [
           "14 / 40",
           "fourteen / forty"
          ],
          [
           "15 / 50",
           "fifteen / fifty"
          ],
          [
           "16 / 60",
           "sixteen / sixty"
          ],
          [
           "17 / 70",
           "seventeen / seventy"
          ],
          [
           "18 / 80",
           "eighteen / eighty"
          ],
          [
           "19 / 90",
           "nineteen / ninety"
          ]
         ]
        },
        {
         "t": "p",
         "en": "For the time we use past after the hour and to before it: 9:15 is a quarter past nine, 9:45 is a quarter to ten, 9:30 is half past nine. In a timetable or on a form, read the digits: nine fifteen, nine forty-five.",
         "ar": "في الساعة بنستخدم past بعد الساعة وto قبلها: 9:15 = a quarter past nine، 9:45 = a quarter to ten، 9:30 = half past nine. وفي الجدول أو الاستمارة بتتقرا أرقام: nine fifteen، nine forty-five."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "The class starts at nine and finishes at a quarter to eleven.",
           "ar": "الحصة بتبدأ تسعة وتخلص عشرة وتلات تربع."
          },
          {
           "en": "My appointment is on the fifth of May at half past four.",
           "ar": "معادي يوم ٥ مايو الساعة أربعة ونص."
          },
          {
           "en": "My phone number is oh one oh six, oh five eight, two two oh one.",
           "ar": "رقم تليفوني 0106 058 2201."
          },
          {
           "en": "The book costs ninety-five pounds.",
           "ar": "الكتاب بـ ٩٥ جنيه."
          }
         ]
        },
        {
         "t": "note",
         "en": "Say 0 as oh in phone numbers and in times, and as zero in maths. In a phone number we say each digit separately, in small groups.",
         "ar": "الصفر بتتقال oh في أرقام التليفون والوقت، وzero في الرياضيات. وفي رقم التليفون بنقول كل رقم لوحده، في مجموعات صغيرة."
        },
        {
         "t": "p",
         "en": "Dates: the day first, then the month - the fifth of May, or May the fifth in American English. Years are read in pairs: 2026 is twenty twenty-six, 1998 is nineteen ninety-eight.",
         "ar": "التواريخ: اليوم الأول بعدها الشهر - the fifth of May، أو May the fifth في الإنجليزي الأمريكي. والسنين بتتقري جوزين: 2026 = twenty twenty-six، 1998 = nineteen ninety-eight."
        },
        {
         "t": "words",
         "items": [
          [
           "hundred",
           "مية"
          ],
          [
           "thousand",
           "ألف"
          ],
          [
           "half",
           "نص"
          ],
          [
           "quarter",
           "ربع"
          ],
          [
           "past",
           "بعد"
          ],
          [
           "to",
           "قبل (في الساعة)"
          ],
          [
           "price",
           "سعر"
          ],
          [
           "pound",
           "جنيه"
          ],
          [
           "date",
           "تاريخ"
          ],
          [
           "month",
           "شهر"
          ],
          [
           "year",
           "سنة"
          ],
          [
           "o'clock",
           "بالظبط (الساعة)"
          ]
         ]
        },
        {
         "t": "note",
         "en": "Prices: two hundred and fifty pounds. The word and is normal in British English between hundreds and tens, and it helps the listener follow the number.",
         "ar": "الأسعار: two hundred and fifty pounds. كلمة and عادية في الإنجليزي البريطاني بين الميات والعشرات، وبتساعد اللي بيسمع يتابع الرقم."
        },
        {
         "t": "p",
         "en": "Three prepositions carry all the time talk: at for a clock time (at seven), on for a day (on Sunday), in for a month, a year or a part of the day (in July, in the morning). In Monday and at the morning are the two you will hear most.",
         "ar": "تلات حروف جر بيحملوا الكلام عن الوقت: at للساعة (at seven)، on لليوم (on Sunday)، in للشهر أو السنة أو جزء اليوم (in July، in the morning). وin Monday وat the morning أكتر غلطتين هتسمعهم."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "9:45 = ___",
          "en": "9:45 = ___"
         },
         "opts": [
          "a quarter past nine",
          "a quarter to ten",
          "half past nine",
          "nine to a quarter"
         ],
         "a": 1,
         "why": {
          "ar": "الربع اللي قبل الساعة العشرة = a quarter to ten.",
          "en": "A quarter before ten is a quarter to ten."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "1998 = ___",
          "en": "1998 = ___"
         },
         "opts": [
          "one thousand nine hundred ninety-eight",
          "nineteen ninety-eight",
          "one nine nine eight",
          "nineteen eight"
         ],
         "a": 1,
         "why": {
          "ar": "السنين بتتقري جوزين: nineteen ninety-eight.",
          "en": "Years are read in pairs: nineteen ninety-eight."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "The class starts ___ nine o'clock.",
          "en": "The class starts ___ nine o'clock."
         },
         "opts": [
          "in",
          "on",
          "at",
          "by"
         ],
         "a": 2,
         "why": {
          "ar": "الساعة بتاخد at.",
          "en": "Clock times take at."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "My birthday is ___ the fifth of May.",
          "en": "My birthday is ___ the fifth of May."
         },
         "opts": [
          "in",
          "on",
          "at",
          "of"
         ],
         "a": 1,
         "why": {
          "ar": "التاريخ المحدد بياخد on.",
          "en": "A specific date takes on."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "اكتب الرقم بالحروف: 30 = ___",
          "en": "Write the number in words: 30 = ___"
         },
         "a": [
          "thirty"
         ],
         "why": {
          "ar": "30 = thirty، و13 = thirteen، والنبرة مختلفة.",
          "en": "30 is thirty, 13 is thirteen, and the stress differs."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "اقرا الساعة: 6:30 = half past ___",
          "en": "Read the time: 6:30 = half past ___"
         },
         "a": [
          "six"
         ],
         "why": {
          "ar": "half past + الساعة اللي فاتت.",
          "en": "half past plus the hour that has passed."
         }
        }
       ]
      },
      {
       "id": "e16",
       "mins": 13,
       "title": {
        "ar": "الفلوس والأسعار: بكام؟",
        "en": "Money and prices: how much?"
       },
       "goal": {
        "ar": "تسأل عن السعر، تفهم الرد، تتفق على سعر، وتتكلم عن الفلوس في موقف حقيقي.",
        "en": "Ask a price, understand the answer, agree a price, and talk about money in a real situation."
       },
       "blocks": [
        {
         "t": "p",
         "en": "How much is it? asks about one thing. How much are they? asks about more than one. The answer usually uses be, not cost: It's ninety pounds. They're two hundred.",
         "ar": "How much is it? للسؤال عن حاجة واحدة، وHow much are they? لأكتر من واحدة. والرد عادةً بـ be مش cost: It's ninety pounds، They're two hundred."
        },
        {
         "t": "ex",
         "title": {
          "ar": "في المحل",
          "en": "At the shop"
         },
         "lines": [
          {
           "en": "How much is this bag?",
           "ar": "الشنطة دي بكام؟"
          },
          {
           "en": "It's two hundred and fifty pounds.",
           "ar": "بـ ٢٥٠ جنيه."
          },
          {
           "en": "That's a bit expensive. Can you do two hundred?",
           "ar": "ده غالي شوية. تقدر تعملها ٢٠٠؟"
          },
          {
           "en": "I can do two hundred and twenty.",
           "ar": "أقدر أعملها ٢٢٠."
          },
          {
           "en": "OK, I'll take it. Do you have a receipt?",
           "ar": "تمام، هاخدها. عندك إيصال؟"
          },
          {
           "en": "Yes, here you are. Cash or card?",
           "ar": "أيوه، اتفضل. كاش ولا كارت؟"
          }
         ]
        },
        {
         "t": "p",
         "en": "Numbers in money are read in full: 250 is two hundred and fifty, 1,500 is one thousand five hundred. If you are not sure you heard it, repeat it back: Sorry, two fifty or two fifteen?",
         "ar": "الأرقام في الفلوس بتتقري كاملة: 250 = two hundred and fifty، 1,500 = one thousand five hundred. ولو مش متأكد إنك سمعت صح، أعِدها: Sorry, two fifty or two fifteen?"
        },
        {
         "t": "words",
         "items": [
          [
           "price",
           "سعر"
          ],
          [
           "cheap",
           "رخيص"
          ],
          [
           "expensive",
           "غالي"
          ],
          [
           "discount",
           "خصم"
          ],
          [
           "cash",
           "كاش"
          ],
          [
           "card",
           "كارت"
          ],
          [
           "change",
           "الباقي"
          ],
          [
           "receipt",
           "إيصال"
          ],
          [
           "total",
           "الإجمالي"
          ],
          [
           "cost",
           "يكلف"
          ],
          [
           "pay",
           "يدفع"
          ],
          [
           "free",
           "ببلاش"
          ]
         ]
        },
        {
         "t": "note",
         "en": "Keep the change = سيب الباقي. Here you are = اتفضل. Both are fixed phrases; translating them word by word from Arabic produces sentences nobody says.",
         "ar": "Keep the change = سيب الباقي، وHere you are = اتفضل. الاتنين تعبيرات ثابتة، وترجمتهم كلمة بكلمة من العربي بتطلع جُمل محدش بيقولها."
        },
        {
         "t": "p",
         "en": "When you pay, say what you are paying with: Can I pay by card? I'll pay in cash. By for the method, in for the material - never pay with card.",
         "ar": "وانت بتدفع، قول بتدفع بإيه: Can I pay by card? I'll pay in cash. by للطريقة، وin للمادة - ومتقلش pay with card."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال على الخصم",
          "en": "A discount in use"
         },
         "lines": [
          {
           "en": "Is there a discount for students?",
           "ar": "فيه خصم للطلبة؟"
          },
          {
           "en": "Yes, ten percent off with a student card.",
           "ar": "أيوه، ١٠٪ خصم بكارت الطالب."
          },
          {
           "en": "So the total is one hundred and eighty instead of two hundred.",
           "ar": "يبقى الإجمالي ١٨٠ بدل ٢٠٠."
          }
         ]
        },
        {
         "t": "p",
         "en": "Prices need a plural unit: five hundred pounds, twenty dollars, three euros. And the question is How much does it cost? or How much is it? Never How much cost it - English needs does to ask.",
         "ar": "السعر محتاج وحدة جمع: five hundred pounds، twenty dollars، three euros. والسؤال How much does it cost? أو How much is it? ومتقولش How much cost it - الإنجليزي محتاج does للسؤال."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "___ is this book?",
          "en": "___ is this book?"
         },
         "opts": [
          "How many",
          "How much",
          "How long",
          "What price"
         ],
         "a": 1,
         "why": {
          "ar": "السعر بـ How much.",
          "en": "Price uses How much."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I'll pay ___ card.",
          "en": "I'll pay ___ card."
         },
         "opts": [
          "with",
          "by",
          "in",
          "on"
         ],
         "a": 1,
         "why": {
          "ar": "طريقة الدفع بـ by: by card.",
          "en": "The payment method takes by: by card."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "It's 250 pounds = ___",
          "en": "It's 250 pounds = ___"
         },
         "opts": [
          "two fifty hundred",
          "two hundred and fifty",
          "twenty-five zero",
          "two five oh"
         ],
         "a": 1,
         "why": {
          "ar": "الفلوس بتتقري كاملة.",
          "en": "Money is read in full."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "This bag is very ___. I can't buy it.",
          "en": "This bag is very ___. I can't buy it."
         },
         "opts": [
          "cheap",
          "expensive",
          "free",
          "small"
         ],
         "a": 1,
         "why": {
          "ar": "المعنى محتاج كلمة الغالي.",
          "en": "The meaning needs the word for costly."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Could I have the ___, please? (الإيصال)",
          "en": "Complete: Could I have the ___, please? (the receipt)"
         },
         "a": [
          "receipt"
         ],
         "why": {
          "ar": "receipt = إيصال، وحرف الـ p فيه ساكت.",
          "en": "receipt means إيصال, and the p is silent."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Here's 100 pounds. Keep the ___.",
          "en": "Complete: Here's 100 pounds. Keep the ___."
         },
         "a": [
          "change"
         ],
         "why": {
          "ar": "change = الباقي.",
          "en": "change means the money left over."
         }
        }
       ]
      }
     ]
    },
    {
     "id": "e-u6",
     "title": {
      "ar": "الوحدة 6 — المكان والأشياء: فين الحاجة؟",
      "en": "Unit 6 — Place and things: where is it?"
     },
     "lessons": [
      {
       "id": "e17",
       "mins": 12,
       "title": {
        "ar": "There is / There are: فيه إيه هنا؟",
        "en": "There is / There are: what is here?"
       },
       "goal": {
        "ar": "توصف اللي موجود في مكان: أوضة، مكتب، فصل، وتنفي وت سأل بنفس التركيب.",
        "en": "Describe what is in a place - a room, an office, a classroom - and use the same pattern to deny and to ask."
       },
       "blocks": [
        {
         "t": "p",
         "en": "There is + one thing. There are + more than one. The word there carries no meaning of place here; it is the frame we use to say that something exists. There is a computer on the desk. There are ten students in the class.",
         "ar": "There is + حاجة واحدة. There are + أكتر من واحدة. كلمة there هنا مالهاش معنى المكان، دي الصيغة اللي بنقول بيها إن فيه حاجة موجودة: There is a computer on the desk، There are ten students in the class."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "There is a computer and a printer in the office.",
           "ar": "فيه كمبيوتر وطابعة في المكتب."
          },
          {
           "en": "There are four chairs around the table.",
           "ar": "فيه أربع كراسي حوالين الترابيزة."
          },
          {
           "en": "There isn't a lift in this building.",
           "ar": "مفيش أسانسير في العمارة دي."
          },
          {
           "en": "There aren't any windows in that room.",
           "ar": "مفيش شبابيك في الأوضة دي."
          }
         ]
        },
        {
         "t": "p",
         "en": "Negative: there isn't / there aren't. Question: Is there…? Are there…? The short answer repeats there: Yes, there is. No, there aren't.",
         "ar": "النفي: there isn't / there aren't. والسؤال: Is there…? Are there…? والإجابة القصيرة بتعيد there: Yes, there is. No, there aren't."
        },
        {
         "t": "note",
         "en": "With there is and there are we use any in negatives and questions, and some in positives: There are some chairs / There aren't any chairs / Are there any chairs?",
         "ar": "مع there is وthere are بنستخدم any في النفي والسؤال، وsome في الإيجابي: There are some chairs / There aren't any chairs / Are there any chairs?"
        },
        {
         "t": "words",
         "items": [
          [
           "computer",
           "كمبيوتر"
          ],
          [
           "printer",
           "طابعة"
          ],
          [
           "lift",
           "أسانسير"
          ],
          [
           "building",
           "عمارة / مبنى"
          ],
          [
           "chair",
           "كرسي"
          ],
          [
           "wall",
           "حيطة"
          ],
          [
           "light",
           "نور"
          ],
          [
           "socket",
           "فيشة / بريزة"
          ],
          [
           "floor",
           "أرضية / دور"
          ],
          [
           "any",
           "أي"
          ],
          [
           "some",
           "بعض"
          ],
          [
           "around",
           "حوالين"
          ]
         ]
        },
        {
         "t": "p",
         "en": "A very common mix-up: there is for existence, it is for identifying. There is a bank near here (a bank exists). It is a bank (I am telling you what that building is). Both are correct; they answer different questions.",
         "ar": "خلط شائع: there is للوجود، وit is للتعريف. There is a bank near here (فيه بنك موجود). It is a bank (بأقولك المبنى ده إيه). الاتنين صح، بس بيجاوبوا على سؤالين مختلفين."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مقارنة",
          "en": "Compare"
         },
         "lines": [
          {
           "en": "Is there a pharmacy near here? - Yes, there is one next to the bank.",
           "ar": "فيه صيدلية قريبة؟ - أيوه، واحدة جنب البنك."
          },
          {
           "en": "What is that building? - It is the post office.",
           "ar": "المبنى ده إيه؟ - ده مكتب البريد."
          }
         ]
        },
        {
         "t": "p",
         "en": "there is and there are describe what exists, and they never mix with it has. There are three boxes, not It has three boxes. The number after the verb decides the form: there is one, there are two.",
         "ar": "there is وthere are بيوصفوا الموجود، ومبيتخلطوش مع it has. There are three boxes، مش It has three boxes. والعدد اللي بعد الفعل هو اللي بيحدد الصيغة: there is one، there are two."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "___ a printer in the office.",
          "en": "___ a printer in the office."
         },
         "opts": [
          "There is",
          "There are",
          "It is",
          "They are"
         ],
         "a": 0,
         "why": {
          "ar": "printer مفرد، فـ there is.",
          "en": "printer is singular, so there is."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ ten students in the class today.",
          "en": "___ ten students in the class today."
         },
         "opts": [
          "There is",
          "There are",
          "It is",
          "There has"
         ],
         "a": 1,
         "why": {
          "ar": "ten students جمع، فـ there are.",
          "en": "ten students is plural, so there are."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Are there ___ chairs in the room?",
          "en": "Are there ___ chairs in the room?"
         },
         "opts": [
          "some",
          "any",
          "a",
          "much"
         ],
         "a": 1,
         "why": {
          "ar": "في السؤال بنستخدم any.",
          "en": "Questions take any."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ isn't a lift in this building.",
          "en": "___ isn't a lift in this building."
         },
         "opts": [
          "There",
          "It",
          "That",
          "Here"
         ],
         "a": 0,
         "why": {
          "ar": "النفي في صيغة الوجود بـ There isn't.",
          "en": "The existential negative is There isn't."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: ___ (be) a bank near the centre? - Yes, there is.",
          "en": "Complete: ___ (be) a bank near the centre? - Yes, there is."
         },
         "a": [
          "Is there"
         ],
         "why": {
          "ar": "السؤال عن مفرد: Is there a bank…?",
          "en": "A singular question: Is there a bank…?"
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: There ___ (not / be) any sockets in that room.",
          "en": "Complete: There ___ (not / be) any sockets in that room."
         },
         "a": [
          "aren't",
          "are not"
         ],
         "why": {
          "ar": "sockets جمع، فالنفي aren't.",
          "en": "sockets is plural, so the negative is aren't."
         }
        }
       ]
      },
      {
       "id": "e18",
       "mins": 13,
       "title": {
        "ar": "in, on, under: فين الحاجة بالظبط",
        "en": "in, on, under: exactly where"
       },
       "goal": {
        "ar": "تقول مكان أي حاجة بدقة، وتفهم وصف مكان وتوصّل له.",
        "en": "Say exactly where something is, and follow a description of a place to find it."
       },
       "blocks": [
        {
         "t": "p",
         "en": "in = inside a space; on = touching a surface; at = at a point, usually a place you go to. in the office (inside it), on the desk (on top), at the door (at that point).",
         "ar": "in = جوّا حيز؛ on = على سطح؛ at = عند نقطة، وغالبًا مكان بتروح له. in the office (جوّاه)، on the desk (فوقه)، at the door (عند الباب)."
        },
        {
         "t": "tbl",
         "head": [
          "Word",
          "Meaning",
          "Example"
         ],
         "rows": [
          [
           "in",
           "جوّا",
           "in the bag"
          ],
          [
           "on",
           "على",
           "on the table"
          ],
          [
           "under",
           "تحت",
           "under the chair"
          ],
          [
           "next to",
           "جنب",
           "next to the window"
          ],
          [
           "between",
           "بين اتنين",
           "between the door and the window"
          ],
          [
           "opposite",
           "قصاد",
           "opposite the bank"
          ],
          [
           "behind",
           "ورا",
           "behind the building"
          ],
          [
           "in front of",
           "قدام",
           "in front of the class"
          ],
          [
           "above",
           "فوق (من غير لمس)",
           "above the desk"
          ],
          [
           "near",
           "قريب",
           "near the centre"
          ]
         ]
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "The keys are in my bag.",
           "ar": "المفاتيح في شنطتي."
          },
          {
           "en": "The book is on the desk, next to the computer.",
           "ar": "الكتاب على المكتب، جنب الكمبيوتر."
          },
          {
           "en": "The printer is under the table.",
           "ar": "الطابعة تحت الترابيزة."
          },
          {
           "en": "The centre is opposite the post office.",
           "ar": "المركز قصاد مكتب البريد."
          }
         ]
        },
        {
         "t": "note",
         "en": "at the door, at the bus stop, at the station - a point. in the room, in the building - inside. The same place can take both: at the bank (as a destination) / in the bank (inside it).",
         "ar": "at the door، at the bus stop، at the station - نقطة. in the room، in the building - جوّا. نفس المكان ممكن ياخد الاتنين: at the bank (كمكان بتروحه) / in the bank (جوّاه)."
        },
        {
         "t": "words",
         "items": [
          [
           "keys",
           "مفاتيح"
          ],
          [
           "bag",
           "شنطة"
          ],
          [
           "desk",
           "مكتب"
          ],
          [
           "wall",
           "حيطة"
          ],
          [
           "corner",
           "ركنة"
          ],
          [
           "middle",
           "وسط"
          ],
          [
           "left",
           "شمال"
          ],
          [
           "right",
           "يمين"
          ],
          [
           "inside",
           "جوّا"
          ],
          [
           "outside",
           "برّه"
          ],
          [
           "between",
           "بين"
          ],
          [
           "opposite",
           "قصاد"
          ]
         ]
        },
        {
         "t": "p",
         "en": "For a place on a street or in a city, English uses in for the street and on for the side: I live in Tahrir Street (address) but the shop is on Tahrir Street (position). For floors: on the second floor.",
         "ar": "المكان في شارع أو مدينة: in للشارع كعنوان، وon للجهة. I live in Tahrir Street (عنوان) لكن the shop is on Tahrir Street (موقع). وللأدوار: on the second floor."
        },
        {
         "t": "ex",
         "title": {
          "ar": "توصيل مكان",
          "en": "Finding a place"
         },
         "lines": [
          {
           "en": "Where is the manager's office?",
           "ar": "فين مكتب المدير؟"
          },
          {
           "en": "Go up to the second floor. It's the door on your left, opposite the stairs.",
           "ar": "اطلع للدور التاني. الباب على شمالك، قصاد السلّم."
          },
          {
           "en": "Is it next to the meeting room?",
           "ar": "جنب أوضة الاجتماعات؟"
          },
          {
           "en": "Yes, between the meeting room and the kitchen.",
           "ar": "أيوه، بين أوضة الاجتماعات والمطبخ."
          }
         ]
        },
        {
         "t": "p",
         "en": "in is inside a space, on is on a surface, at is at a point: in the drawer, on the table, at the door. A paper on a desk is on, a tool inside a box is in, and a person waiting by the entrance is at.",
         "ar": "in جوّا حاجة، on على سطح، at عند نقطة: in the drawer، on the table، at the door. الورقة على المكتب on، والعدة جوّا الصندوق in، والشخص المستني عند الباب at."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "The pen is ___ the desk.",
          "en": "The pen is ___ the desk."
         },
         "opts": [
          "in",
          "on",
          "at",
          "under"
         ],
         "a": 1,
         "why": {
          "ar": "على السطح = on.",
          "en": "On a surface is on."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "The files are ___ the drawer.",
          "en": "The files are ___ the drawer."
         },
         "opts": [
          "on",
          "in",
          "at",
          "above"
         ],
         "a": 1,
         "why": {
          "ar": "جوّا درج = in.",
          "en": "Inside a drawer is in."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "The bank is ___ the post office. (قصاد)",
          "en": "The bank is ___ the post office."
         },
         "opts": [
          "opposite",
          "under",
          "in",
          "between"
         ],
         "a": 0,
         "why": {
          "ar": "قصاد = opposite.",
          "en": "Facing is opposite."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "The office is ___ the second floor.",
          "en": "The office is ___ the second floor."
         },
         "opts": [
          "in",
          "on",
          "at",
          "to"
         ],
         "a": 1,
         "why": {
          "ar": "الأدوار بتاخد on.",
          "en": "Floors take on."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: The cat is ___ the table. (تحت)",
          "en": "Complete: The cat is ___ the table. (under it)"
         },
         "a": [
          "under"
         ],
         "why": {
          "ar": "تحت = under.",
          "en": "Underneath is under."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: The centre is ___ the bank and the school. (بين)",
          "en": "Complete: The centre is ___ the bank and the school."
         },
         "a": [
          "between"
         ],
         "why": {
          "ar": "بين اتنين = between.",
          "en": "Between two things is between."
         }
        }
       ]
      },
      {
       "id": "e19",
       "mins": 12,
       "title": {
        "ar": "this, that, these, those: ده وده",
        "en": "this, that, these, those"
       },
       "goal": {
        "ar": "تشاور على الحاجات وتفرّق بين القريب والبعيد، والمفرد والجمع.",
        "en": "Point at things and get close and far, singular and plural, right every time."
       },
       "blocks": [
        {
         "t": "p",
         "en": "this = one thing near you. that = one thing away from you. these = several things near. those = several things away. The verb follows the number: this is / these are.",
         "ar": "this = حاجة واحدة قريبة. that = حاجة واحدة بعيدة. these = كذا حاجة قريبة. those = كذا حاجة بعيدة. والفعل بيمشي على العدد: this is / these are."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "This is my book. (in my hand)",
           "ar": "ده كتابي. (في إيدي)"
          },
          {
           "en": "That is your bag. (over there)",
           "ar": "دي شنطتك. (هناك)"
          },
          {
           "en": "These are my keys.",
           "ar": "دي مفاتيحي."
          },
          {
           "en": "Those are the students' books.",
           "ar": "دي كتب الطلبة (بعيدة)."
          }
         ]
        },
        {
         "t": "note",
         "en": "On the phone we say This is Ahmed, not I am Ahmed, when we introduce ourselves. And Who's that? asks who the other person is.",
         "ar": "في التليفون بنقول This is Ahmed، مش I am Ahmed، وانت بتعرّف نفسك. وWho's that? سؤال عن الشخص اللي معاه."
        },
        {
         "t": "words",
         "items": [
          [
           "this",
           "ده / دي (قريب)"
          ],
          [
           "that",
           "ده / دي (بعيد)"
          ],
          [
           "these",
           "دول (قريب)"
          ],
          [
           "those",
           "دول (بعيد)"
          ],
          [
           "here",
           "هنا"
          ],
          [
           "there",
           "هناك"
          ],
          [
           "over there",
           "هناك بعيد"
          ],
          [
           "phone",
           "تليفون"
          ],
          [
           "card",
           "كارت"
          ],
          [
           "form",
           "استمارة"
          ],
          [
           "copy",
           "نسخة"
          ],
          [
           "document",
           "مستند"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Questions: What is this? What are these? The answer starts with It is / They are, not with this: What's this? - It's a receipt.",
         "ar": "السؤال: What is this? What are these? والرد بيبدأ بـ It is / They are، مش بـ this: What's this? - It's a receipt."
        },
        {
         "t": "ex",
         "title": {
          "ar": "في المكتب",
          "en": "In the office"
         },
         "lines": [
          {
           "en": "What's this on the desk? - It's the new form.",
           "ar": "ده إيه على المكتب؟ - دي الاستمارة الجديدة."
          },
          {
           "en": "What are those papers? - They're the reports from last week.",
           "ar": "الأوراق دي إيه؟ - دي تقارير الأسبوع اللي فات."
          },
          {
           "en": "Is this your pen? - Yes, it is. Thanks.",
           "ar": "ده قلمك؟ - أيوه. شكرًا."
          }
         ]
        },
        {
         "t": "note",
         "en": "Do not use this with a plural: these books, not this books. The number in the pointing word must match the number of the thing.",
         "ar": "ماتستخدمش this مع الجمع: these books، مش this books. عدد كلمة الإشارة لازم يطابق عدد الحاجة."
        },
        {
         "t": "p",
         "en": "this and that go with one thing, these and those with more than one. The noun must agree: this box, these boxes, that man, those men. this boxs is the mistake that shows immediately.",
         "ar": "this وthat لحاجة واحدة، وthese وthose لأكتر من واحدة. والاسم لازم يتوافق: this box، these boxes، that man، those men. وthis boxs غلطة بتظهر على طول."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "___ are my keys. (في إيدي)",
          "en": "___ are my keys. (in my hand)"
         },
         "opts": [
          "This",
          "That",
          "These",
          "It"
         ],
         "a": 2,
         "why": {
          "ar": "جمع قريب = these.",
          "en": "Near plural is these."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ is the manager over there.",
          "en": "___ is the manager over there."
         },
         "opts": [
          "This",
          "That",
          "These",
          "Those"
         ],
         "a": 1,
         "why": {
          "ar": "مفرد بعيد = that.",
          "en": "Far singular is that."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ books on the shelf are old.",
          "en": "___ books on the shelf are old."
         },
         "opts": [
          "This",
          "That",
          "These",
          "Those"
         ],
         "a": 3,
         "why": {
          "ar": "جمع بعيد = those.",
          "en": "Far plural is those."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "What's ___? - It's my ID card.",
          "en": "What's ___? - It's my ID card."
         },
         "opts": [
          "these",
          "those",
          "this",
          "they"
         ],
         "a": 2,
         "why": {
          "ar": "حاجة واحدة قريبة = this.",
          "en": "One thing nearby is this."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: ___ are the reports from last week. (جمع بعيد)",
          "en": "Complete: ___ are the reports from last week."
         },
         "a": [
          "Those",
          "those"
         ],
         "why": {
          "ar": "جمع بعيد = those، والفعل are.",
          "en": "Far plural is those, with are."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: ___ is my colleague, Mona. (في التليفون)",
          "en": "Complete: ___ is my colleague, Mona. (on the phone)"
         },
         "a": [
          "This",
          "this"
         ],
         "why": {
          "ar": "في التليفون بنعرّف بـ This is.",
          "en": "On the phone we introduce with This is."
         }
        }
       ]
      },
      {
       "id": "e20",
       "mins": 13,
       "title": {
        "ar": "can وcan't: أعرف أعمل إيه",
        "en": "can and can't: what I am able to do"
       },
       "goal": {
        "ar": "تتكلم عن مهاراتك، تطلب حاجة بأدب، وتفهم الفرق بين القدرة والطلب.",
        "en": "Talk about your skills, ask for something politely, and keep ability and request apart."
       },
       "blocks": [
        {
         "t": "p",
         "en": "can + the plain verb, for every person: I can type, she can drive, they can speak English. No s, no to. The negative is cannot or can't.",
         "ar": "can + الفعل في المصدر، لكل الضمائر: I can type، she can drive، they can speak English. مفيش s ومفيش to. والنفي cannot أو can't."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مهارات",
          "en": "Skills"
         },
         "lines": [
          {
           "en": "I can use Word and Excel, but I can't use Access yet.",
           "ar": "أعرف أستخدم وورد وإكسل، لكن أكسس لسه ما أعرفوش."
          },
          {
           "en": "She can speak English and a little German.",
           "ar": "هي بتتكلم إنجليزي وألماني شوية."
          },
          {
           "en": "Can you drive? - Yes, I can.",
           "ar": "تعرف تسوق؟ - أيوه."
          },
          {
           "en": "He can't come today.",
           "ar": "هو مايقدرش يجي النهاردة."
          }
         ]
        },
        {
         "t": "p",
         "en": "can is also the polite way to ask: Can you help me? Could you help me? is the same request, one step softer. Could is never about the past in these requests.",
         "ar": "can كمان هي الطريقة المؤدبة للطلب: Can you help me? وCould you help me? نفس الطلب بخطوة ألطف. Could هنا مش عن الماضي خالص."
        },
        {
         "t": "note",
         "en": "The question puts can first: Can you…? The short answer repeats it: Yes, I can / No, I can't. Do not answer Yes, I do.",
         "ar": "السؤال بيقدّم can: Can you…? والإجابة القصيرة بتعيدها: Yes, I can / No, I can't. وماتردش بـ Yes, I do."
        },
        {
         "t": "words",
         "items": [
          [
           "type",
           "يكتب على الكيبورد"
          ],
          [
           "drive",
           "يسوق"
          ],
          [
           "speak",
           "يتكلم"
          ],
          [
           "use",
           "يستخدم"
          ],
          [
           "swim",
           "يعوم"
          ],
          [
           "cook",
           "يطبخ"
          ],
          [
           "fix",
           "يصلح"
          ],
          [
           "help",
           "يساعد"
          ],
          [
           "yet",
           "لسه (في النفي)"
          ],
          [
           "a little",
           "شوية"
          ],
          [
           "well",
           "كويس"
          ],
          [
           "at all",
           "خالص"
          ]
         ]
        },
        {
         "t": "p",
         "en": "To say how well: I can type well. I can't speak French at all. Very well / a little / not at all are the three levels people actually use in an interview.",
         "ar": "عشان تقول بتعمل الحاجة قد إيه: I can type well، I can't speak French at all. وvery well / a little / not at all هي التلات مستويات اللي الناس بتستخدمها فعلاً في المقابلة."
        },
        {
         "t": "ex",
         "title": {
          "ar": "في المقابلة",
          "en": "In an interview"
         },
         "lines": [
          {
           "en": "Can you use Excel?",
           "ar": "تعرف تستخدم إكسل؟"
          },
          {
           "en": "Yes, I can. I use it every day at work.",
           "ar": "أيوه، بستخدمه كل يوم في الشغل."
          },
          {
           "en": "Can you work on Saturdays?",
           "ar": "تقدر تشتغل السبت؟"
          },
          {
           "en": "I'm sorry, I can't. I study on Saturdays.",
           "ar": "آسف، ما أقدرش. بدرس السبت."
          }
         ]
        },
        {
         "t": "p",
         "en": "can is followed by the plain verb, never to: I can swim, not I can to swim. And there is no double ability: I can't able to come is wrong; say I can't come or I'm not able to come.",
         "ar": "can بعدها الفعل مصدر من غير to: I can swim، مش I can to swim. ومفيش قدرتين في جملة: I can't able to come غلط؛ قول I can't come أو I'm not able to come."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "She ___ speak three languages.",
          "en": "She ___ speak three languages."
         },
         "opts": [
          "can",
          "cans",
          "can to",
          "is can"
         ],
         "a": 0,
         "why": {
          "ar": "can مابتاخدش s ولا to.",
          "en": "can takes no -s and no to."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ you help me with this form, please?",
          "en": "___ you help me with this form, please?"
         },
         "opts": [
          "Can",
          "Do",
          "Are",
          "Have"
         ],
         "a": 0,
         "why": {
          "ar": "الطلب المؤدب بـ Can you…?",
          "en": "A polite request uses Can you…?"
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I ___ swim at all.",
          "en": "I ___ swim at all."
         },
         "opts": [
          "can",
          "can't",
          "don't can",
          "not can"
         ],
         "a": 1,
         "why": {
          "ar": "النفي can't، وat all بتأكد النفي.",
          "en": "The negative is can't, and at all strengthens it."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Can you drive? - Yes, ___",
          "en": "Can you drive? - Yes, ___"
         },
         "opts": [
          "I do",
          "I can",
          "I am",
          "I drive"
         ],
         "a": 1,
         "why": {
          "ar": "الإجابة القصيرة بتعيد can.",
          "en": "The short answer repeats can."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: He ___ (not / can) come today.",
          "en": "Complete: He ___ (not / can) come today."
         },
         "a": [
          "can't",
          "cannot"
         ],
         "why": {
          "ar": "النفي can't أو cannot.",
          "en": "The negative is can't or cannot."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I can ___ (use) Excel well.",
          "en": "Complete: I can ___ (use) Excel well."
         },
         "a": [
          "use"
         ],
         "why": {
          "ar": "بعد can الفعل في المصدر.",
          "en": "After can the verb stays plain."
         }
        }
       ]
      },
      {
       "id": "e21",
       "mins": 13,
       "title": {
        "ar": "like, love, hate: بحب وبكره",
        "en": "like, love, hate: what I enjoy"
       },
       "goal": {
        "ar": "تتكلم عن اللي بتحبه وبتحبهش، وتستخدم ing بعد الأفعال دي صح.",
        "en": "Talk about what you enjoy and do not, and put -ing in the right place after these verbs."
       },
       "blocks": [
        {
         "t": "p",
         "en": "like, love, enjoy, hate and don't mind take -ing: I like reading. She enjoys working with numbers. I hate waiting. The -ing form here is a noun - the activity itself.",
         "ar": "like وlove وenjoy وhate وdon't mind بياخدوا ing: I like reading، She enjoys working with numbers، I hate waiting. والـ ing هنا اسم - النشاط نفسه."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I like learning English, but I don't like writing long emails.",
           "ar": "بحب أتعلم إنجليزي، بس مابحبش أكتب إيميلات طويلة."
          },
          {
           "en": "She loves working with people.",
           "ar": "هي بتحب الشغل مع الناس."
          },
          {
           "en": "He doesn't mind starting early.",
           "ar": "هو مش متضايق إنه يبدأ بدري."
          },
          {
           "en": "I hate being late.",
           "ar": "بكره إني أتأخر."
          }
         ]
        },
        {
         "t": "note",
         "en": "would like is different: I would like to start, with to, not ing. would like = عايز بأدب, and it never takes ing.",
         "ar": "would like مختلفة: I would like to start، بـ to مش ing. وwould like = عايز بأدب، ومابتاخدش ing أبدًا."
        },
        {
         "t": "words",
         "items": [
          [
           "like",
           "يحب"
          ],
          [
           "love",
           "يعشق"
          ],
          [
           "enjoy",
           "يستمتع بـ"
          ],
          [
           "hate",
           "يكره"
          ],
          [
           "don't mind",
           "مش متضايق من"
          ],
          [
           "prefer",
           "يفضّل"
          ],
          [
           "reading",
           "القراءة"
          ],
          [
           "writing",
           "الكتابة"
          ],
          [
           "working",
           "الشغل"
          ],
          [
           "learning",
           "التعلّم"
          ],
          [
           "waiting",
           "الانتظار"
          ],
          [
           "travelling",
           "السفر"
          ]
         ]
        },
        {
         "t": "p",
         "en": "To say how much, put very much at the end, or really before the verb: I like it very much. I really like it. In a job interview, say what you enjoy about the work, not only that you like it.",
         "ar": "عشان تقول بتحبه قد إيه، حط very much في الآخر، أو really قبل الفعل: I like it very much، I really like it. وفي المقابلة، قول بتحب إيه في الشغل نفسه، مش بس إنك بتحبه."
        },
        {
         "t": "ex",
         "title": {
          "ar": "في الشغل",
          "en": "At work"
         },
         "lines": [
          {
           "en": "What do you enjoy about your job?",
           "ar": "بتحب إيه في شغلك؟"
          },
          {
           "en": "I enjoy talking to customers and solving their problems.",
           "ar": "بستمتع بالكلام مع العملاء وحل مشاكلهم."
          },
          {
           "en": "Is there anything you don't like?",
           "ar": "فيه حاجة مش بتحبها؟"
          },
          {
           "en": "I don't like working late, but I do it when it's necessary.",
           "ar": "مابحبش الشغل بالليل، بس بعمله لما يبقى لازم."
          }
         ]
        },
        {
         "t": "note",
         "en": "After want, need, decide and hope, use to + verb: I want to learn, not I want learning. The -ing group and the to group are two different families; mixing them is the usual mistake.",
         "ar": "بعد want وneed وdecide وhope بنستخدم to + فعل: I want to learn، مش I want learning. مجموعة الـ ing ومجموعة الـ to عائلتين مختلفتين، والخلط بينهم هو الغلط المعتاد."
        },
        {
         "t": "p",
         "en": "like, love, hate and enjoy take -ing: I like working here. want, need, hope and plan take to: I want to work here. So I want working here and I like to work here both sound wrong to an English ear, for opposite reasons.",
         "ar": "like وlove وhate وenjoy بعدهم ing: I like working here. وwant وneed وhope وplan بعدهم to: I want to work here. فـ I want working here وI like to work here الاتنين بيسمعوا غلط، لسببين متعاكسين."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "I enjoy ___ with numbers.",
          "en": "I enjoy ___ with numbers."
         },
         "opts": [
          "work",
          "to work",
          "working",
          "works"
         ],
         "a": 2,
         "why": {
          "ar": "enjoy بتاخد ing.",
          "en": "enjoy takes -ing."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "She wants ___ English.",
          "en": "She wants ___ English."
         },
         "opts": [
          "learning",
          "to learn",
          "learn",
          "learns"
         ],
         "a": 1,
         "why": {
          "ar": "want بتاخد to + مصدر.",
          "en": "want takes to + verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I don't mind ___ early.",
          "en": "I don't mind ___ early."
         },
         "opts": [
          "start",
          "to start",
          "starting",
          "starts"
         ],
         "a": 2,
         "why": {
          "ar": "don't mind بتاخد ing.",
          "en": "don't mind takes -ing."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I ___ like getting up at five.",
          "en": "I ___ like getting up at five."
         },
         "opts": [
          "don't",
          "doesn't",
          "not",
          "am not"
         ],
         "a": 0,
         "why": {
          "ar": "I في النفي بتاخد don't.",
          "en": "I takes don't."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: He hates ___ (wait) in queues.",
          "en": "Complete: He hates ___ (wait) in queues."
         },
         "a": [
          "waiting"
         ],
         "why": {
          "ar": "hate بتاخد ing.",
          "en": "hate takes -ing."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I would like ___ (start) next week.",
          "en": "Complete: I would like ___ (start) next week."
         },
         "a": [
          "to start"
         ],
         "why": {
          "ar": "would like بتاخد to + مصدر.",
          "en": "would like takes to + verb."
         }
        }
       ]
      },
      {
       "id": "e22",
       "mins": 14,
       "title": {
        "ar": "المضارع المستمر: بعمل إيه دلوقتي",
        "en": "The present continuous: what is happening now"
       },
       "goal": {
        "ar": "تفرّق بين اللي بتعمله كل يوم واللي بتعمله دلوقتي، وتستخدم am/is/are + ing صح.",
        "en": "Separate what you do every day from what you are doing now, and build am/is/are + -ing correctly."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Present continuous = am/is/are + verb-ing. It describes this moment, or a temporary period: I am working now. She is studying English this month. The present simple describes the habit: I work here.",
         "ar": "المضارع المستمر = am/is/are + الفعل + ing. بيوصف اللحظة دي، أو فترة مؤقتة: I am working now، She is studying English this month. والمضارع البسيط بيوصف العادة: I work here."
        },
        {
         "t": "ex",
         "title": {
          "ar": "الفرق",
          "en": "The difference"
         },
         "lines": [
          {
           "en": "I work in a factory. (every day)",
           "ar": "بشتغل في مصنع. (كل يوم)"
          },
          {
           "en": "I am working in Cairo this month. (temporary)",
           "ar": "بشتغل في القاهرة الشهر ده. (مؤقت)"
          },
          {
           "en": "She usually drives to work, but today she is taking the bus.",
           "ar": "هي عادةً بتسوق للشغل، لكن النهاردة بتروح بالمواصلات."
          }
         ]
        },
        {
         "t": "p",
         "en": "Spelling: add -ing to most verbs (working). Verbs ending in e drop it (write → writing). One-syllable verbs ending consonant-vowel-consonant double the last letter (run → running, sit → sitting).",
         "ar": "الإضافة: معظم الأفعال بتاخد ing (working). الفعل اللي بينتهي بـ e بيشيلها (write → writing). والفعل اللي آخره ساكن-متحرك-ساكن وبيتلفظ مقطع واحد بيضاعف الحرف الأخير (run → running، sit → sitting)."
        },
        {
         "t": "note",
         "en": "Verbs of feeling and thinking rarely take -ing: know, want, need, like, understand, believe. Say I know the answer, not I am knowing the answer.",
         "ar": "أفعال الإحساس والتفكير نادرًا ما بتاخد ing: know، want، need، like، understand، believe. قول I know the answer، مش I am knowing the answer."
        },
        {
         "t": "words",
         "items": [
          [
           "now",
           "دلوقتي"
          ],
          [
           "at the moment",
           "في اللحظة دي"
          ],
          [
           "today",
           "النهاردة"
          ],
          [
           "this week",
           "الأسبوع ده"
          ],
          [
           "usually",
           "عادةً"
          ],
          [
           "temporary",
           "مؤقت"
          ],
          [
           "wait",
           "ينتظر"
          ],
          [
           "write",
           "يكتب"
          ],
          [
           "run",
           "يجري"
          ],
          [
           "sit",
           "يقعد"
          ],
          [
           "take",
           "ياخد"
          ],
          [
           "busy",
           "مشغول"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Questions move the be: Are you working now? What are you doing? Negative: I am not working, she isn't working. The short answer repeats be: Yes, I am.",
         "ar": "السؤال بيقدّم be: Are you working now? What are you doing? والنفي: I am not working، she isn't working. والإجابة القصيرة بتعيد be: Yes, I am."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مكالمة",
          "en": "A phone call"
         },
         "lines": [
          {
           "en": "Hello, are you busy?",
           "ar": "أهلًا، انت مشغول؟"
          },
          {
           "en": "Yes, I'm working at the moment. Can I call you back?",
           "ar": "أيوه، بشتغل دلوقتي. أرجعلك بعدين؟"
          },
          {
           "en": "Sure. What are you working on?",
           "ar": "تمام. بتشتغل على إيه؟"
          },
          {
           "en": "I'm checking the reports for the manager.",
           "ar": "براجع التقارير للمدير."
          }
         ]
        },
        {
         "t": "note",
         "en": "Signal words decide the tense: now, at the moment, today → continuous. every day, usually, always, never → simple. When both appear, the time word wins.",
         "ar": "كلمات الإشارة بتحدد الزمن: now، at the moment، today ← مستمر. every day، usually، always، never ← بسيط. ولما الاتنين يظهروا، كلمة الزمن هي اللي بتحكم."
        },
        {
         "t": "p",
         "en": "Verbs of thinking and wanting do not take -ing: I know, I want, I understand, never I am knowing or I am wanting. If the sentence describes a state rather than an action in progress, the continuous is the wrong tense.",
         "ar": "أفعال التفكير والإرادة مبتاخدش ing: I know، I want، I understand، ومتقولش I am knowing أو I am wanting. ولو الجملة بتوصف حالة مش فعل شغال، فالمستمر هو الزمن الغلط."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "She ___ English at the moment.",
          "en": "She ___ English at the moment."
         },
         "opts": [
          "studies",
          "is studying",
          "study",
          "studying"
         ],
         "a": 1,
         "why": {
          "ar": "at the moment ← مضارع مستمر.",
          "en": "at the moment takes the continuous."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I ___ to work by bus every day.",
          "en": "I ___ to work by bus every day."
         },
         "opts": [
          "am going",
          "go",
          "going",
          "goes"
         ],
         "a": 1,
         "why": {
          "ar": "every day ← مضارع بسيط.",
          "en": "every day takes the simple."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "He ___ the report now.",
          "en": "He ___ the report now."
         },
         "opts": [
          "writes",
          "is writing",
          "write",
          "wrote"
         ],
         "a": 1,
         "why": {
          "ar": "now ← مستمر، وhe بياخد is.",
          "en": "now takes the continuous, and he takes is."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I ___ the answer, thank you.",
          "en": "I ___ the answer, thank you."
         },
         "opts": [
          "am knowing",
          "know",
          "knowing",
          "knows"
         ],
         "a": 1,
         "why": {
          "ar": "know من أفعال الحالة، مابتاخدش ing.",
          "en": "know is a state verb and takes no -ing."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: ___ you working now? (سؤال)",
          "en": "Complete: ___ you working now?"
         },
         "a": [
          "Are"
         ],
         "why": {
          "ar": "السؤال بـ Are you…?",
          "en": "The question is Are you…?"
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: He is ___ (run) to catch the bus.",
          "en": "Complete: He is ___ (run) to catch the bus."
         },
         "a": [
          "running"
         ],
         "why": {
          "ar": "run بيتضاعف الحرف: running.",
          "en": "run doubles the consonant: running."
         }
        }
       ]
      }
     ]
    },
    {
     "id": "e-u7",
     "title": {
      "ar": "الوحدة 7 — الشغل والواجبات",
      "en": "Unit 7 — Work and duties"
     },
     "lessons": [
      {
       "id": "e23",
       "mins": 13,
       "title": {
        "ar": "What do you do? الشغل والوظايف",
        "en": "What do you do? Jobs and workplaces"
       },
       "goal": {
        "ar": "تتكلم عن شغلك ومكانه ومواعيده، وتسأل حد عن شغله وتفهم رده.",
        "en": "Talk about your job, your workplace and your hours, and ask someone about theirs."
       },
       "blocks": [
        {
         "t": "p",
         "en": "What do you do? asks about a job, and the answer uses be + a/an: I'm a technician. Where do you work? asks about the place: I work at a training centre. The two questions are different, and a good answer covers both.",
         "ar": "What do you do? سؤال عن الوظيفة، والرد بـ be + a/an: I'm a technician. وWhere do you work? سؤال عن المكان: I work at a training centre. السؤالين مختلفين، والرد الكويس بيغطي الاتنين."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "What do you do? - I'm a cashier at a supermarket.",
           "ar": "بتشتغل إيه؟ - كاشير في سوبر ماركت."
          },
          {
           "en": "Where do you work? - I work in a small company near the station.",
           "ar": "بتشتغل فين؟ - في شركة صغيرة جنب المحطة."
          },
          {
           "en": "How many hours do you work? - Eight hours a day, five days a week.",
           "ar": "بتشتغل كام ساعة؟ - تمانية في اليوم، خمس أيام في الأسبوع."
          },
          {
           "en": "Do you work at the weekend? - Sometimes, when we're busy.",
           "ar": "بتشتغل في آخر الأسبوع؟ - ساعات، لما نبقى مشغولين."
          }
         ]
        },
        {
         "t": "tbl",
         "head": [
          "Job",
          "Workplace",
          "What they do"
         ],
         "rows": [
          [
           "cashier",
           "supermarket",
           "takes money from customers"
          ],
          [
           "technician",
           "workshop",
           "repairs machines"
          ],
          [
           "accountant",
           "office",
           "keeps the accounts"
          ],
          [
           "nurse",
           "hospital",
           "looks after patients"
          ],
          [
           "receptionist",
           "hotel",
           "welcomes guests"
          ],
          [
           "driver",
           "company",
           "delivers goods"
          ]
         ]
        },
        {
         "t": "note",
         "en": "Work at a place, work for a company, work in a department: I work at the centre, I work for Vodafone, I work in sales. All three are correct, and the preposition carries the meaning.",
         "ar": "work at مكان، work for شركة، work in قسم: I work at the centre، I work for Vodafone، I work in sales. التلاتة صح، وحرف الجر هو اللي بيحمل المعنى."
        },
        {
         "t": "words",
         "items": [
          [
           "cashier",
           "كاشير"
          ],
          [
           "technician",
           "فني"
          ],
          [
           "accountant",
           "محاسب"
          ],
          [
           "nurse",
           "ممرض/ة"
          ],
          [
           "receptionist",
           "موظف استقبال"
          ],
          [
           "driver",
           "سواق"
          ],
          [
           "workshop",
           "ورشة"
          ],
          [
           "shift",
           "وردية"
          ],
          [
           "full-time",
           "دوام كامل"
          ],
          [
           "part-time",
           "دوام جزئي"
          ],
          [
           "salary",
           "مرتب"
          ],
          [
           "colleague",
           "زميل"
          ]
         ]
        },
        {
         "t": "p",
         "en": "To describe duties, use the present simple with I: I answer the phone, I check the orders, I write the reports. Three short sentences give a clearer picture than one long one.",
         "ar": "عشان توصف شغلك، استخدم المضارع البسيط مع I: I answer the phone، I check the orders، I write the reports. تلات جُمل قصيرة بتدي صورة أوضح من جملة طويلة واحدة."
        },
        {
         "t": "ex",
         "title": {
          "ar": "توصف شغلك",
          "en": "Describing your job"
         },
         "lines": [
          {
           "en": "I'm a receptionist at a clinic.",
           "ar": "أنا موظف استقبال في عيادة."
          },
          {
           "en": "I start at eight and finish at four.",
           "ar": "ببدأ تمانية وأخلص أربعة."
          },
          {
           "en": "I answer the phone, book appointments and help the patients.",
           "ar": "برد على التليفون، بحجز مواعيد، وبساعد المرضى."
          },
          {
           "en": "I work with two other receptionists.",
           "ar": "بشتغل مع اتنين موظفين استقبال تانيين."
          }
         ]
        },
        {
         "t": "p",
         "en": "work as names the job, work for names the employer, work at names the place: I work as a cashier for a supermarket at a branch in Giza. All three can appear in one sentence, and each answers a different question.",
         "ar": "work as للوظيفة، وwork for لصاحب العمل، وwork at للمكان: I work as a cashier for a supermarket at a branch in Giza. التلاتة ممكن ييجوا في جملة واحدة، وكل واحد بيجاوب سؤال مختلف."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "What ___ you do?",
          "en": "What ___ you do?"
         },
         "opts": [
          "do",
          "does",
          "are",
          "is"
         ],
         "a": 0,
         "why": {
          "ar": "you في السؤال بتاخد do.",
          "en": "you takes do in questions."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I work ___ a training centre.",
          "en": "I work ___ a training centre."
         },
         "opts": [
          "at",
          "for",
          "in",
          "of"
         ],
         "a": 0,
         "why": {
          "ar": "work at + مكان.",
          "en": "work at + a place."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "She is ___ accountant.",
          "en": "She is ___ accountant."
         },
         "opts": [
          "a",
          "an",
          "the",
          "-"
         ],
         "a": 1,
         "why": {
          "ar": "accountant بتبدأ بصوت متحرك.",
          "en": "accountant starts with a vowel sound."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "How many hours ___ you work?",
          "en": "How many hours ___ you work?"
         },
         "opts": [
          "do",
          "does",
          "are",
          "have"
         ],
         "a": 0,
         "why": {
          "ar": "you ← do.",
          "en": "you takes do."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: He ___ (work) for a small company.",
          "en": "Complete: He ___ (work) for a small company."
         },
         "a": [
          "works"
         ],
         "why": {
          "ar": "he بياخد s.",
          "en": "he takes -s."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I work ___ a factory in Fayoum. (جوّا المكان)",
          "en": "Complete: I work ___ a factory in Fayoum."
         },
         "a": [
          "in"
         ],
         "why": {
          "ar": "جوّا المكان = in.",
          "en": "Inside a place is in."
         }
        }
       ]
      },
      {
       "id": "e24",
       "mins": 13,
       "title": {
        "ar": "have to وmust: لازم",
        "en": "have to and must: what is required"
       },
       "goal": {
        "ar": "تقول اللي لازم تعمله في الشغل واللي ممنوع، وتفرّق بين الإلزام والاختيار.",
        "en": "Say what you must do at work and what is forbidden, and tell obligation apart from choice."
       },
       "blocks": [
        {
         "t": "p",
         "en": "have to + verb = it is necessary, usually because of a rule from outside: I have to wear a uniform. must is stronger and comes from the speaker or a serious rule: You must not smoke here.",
         "ar": "have to + فعل = لازم، وغالبًا بسبب قاعدة من برّه: I have to wear a uniform. وmust أقوى وبتيجي من المتكلم أو من قاعدة جدية: You must not smoke here."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I have to start at eight every day.",
           "ar": "لازم أبدأ تمانية كل يوم."
          },
          {
           "en": "She has to finish the reports before Thursday.",
           "ar": "لازم تخلص التقارير قبل الخميس."
          },
          {
           "en": "We don't have to work on Friday.",
           "ar": "مش لازم نشتغل الجمعة."
          },
          {
           "en": "You mustn't use your phone in the meeting.",
           "ar": "ممنوع تستخدم تليفونك في الاجتماع."
          }
         ]
        },
        {
         "t": "note",
         "en": "don't have to = it is not necessary (you can if you want). mustn't = it is forbidden. They look similar and mean the opposite of each other.",
         "ar": "don't have to = مش لازم (تقدر لو عايز). mustn't = ممنوع. شكلهم قريب ومعناهم عكس بعض."
        },
        {
         "t": "p",
         "en": "have to changes with the person: I have to, he has to. After have to, the verb stays plain: she has to go, not has to goes.",
         "ar": "have to بتتغير مع الضمير: I have to، he has to. وبعد have to الفعل بيفضل مصدر: she has to go، مش has to goes."
        },
        {
         "t": "words",
         "items": [
          [
           "have to",
           "لازم"
          ],
          [
           "must",
           "يجب"
          ],
          [
           "mustn't",
           "ممنوع"
          ],
          [
           "don't have to",
           "مش لازم"
          ],
          [
           "uniform",
           "زي رسمي"
          ],
          [
           "rule",
           "قاعدة"
          ],
          [
           "allowed",
           "مسموح"
          ],
          [
           "forbidden",
           "ممنوع"
          ],
          [
           "necessary",
           "ضروري"
          ],
          [
           "early",
           "بدري"
          ],
          [
           "deadline",
           "آخر ميعاد"
          ],
          [
           "permission",
           "إذن"
          ]
         ]
        },
        {
         "t": "p",
         "en": "For rules at a workplace, the sign usually uses must or no + ing: Staff must wear an ID badge. No smoking. No parking. Reading signs is a skill worth practising.",
         "ar": "قواعد مكان الشغل غالبًا في اللافتات بـ must أو no + ing: Staff must wear an ID badge، No smoking، No parking. وقراءة اللافتات مهارة تستاهل التمرين."
        },
        {
         "t": "ex",
         "title": {
          "ar": "في العمل",
          "en": "At work"
         },
         "lines": [
          {
           "en": "Do I have to bring my ID?",
           "ar": "لازم أجيب الكارنيه؟"
          },
          {
           "en": "Yes, you have to show it at the gate.",
           "ar": "أيوه، لازم توريه عند البوابة."
          },
          {
           "en": "Can I leave early today?",
           "ar": "أقدر أمشي بدري النهاردة؟"
          },
          {
           "en": "You can, but you must tell the supervisor first.",
           "ar": "تقدر، بس لازم تقول للمشرف الأول."
          }
         ]
        },
        {
         "t": "note",
         "en": "For advice, not obligation, use should: You should check the numbers again. should is softer than must and leaves the decision with the person.",
         "ar": "للنصيحة مش الإلزام، استخدم should: You should check the numbers again. وshould ألطف من must وبتسيب القرار للشخص."
        },
        {
         "t": "p",
         "en": "must never takes to and never takes don't: You must go, You mustn't go. have to carries the to and takes don't: You have to go, You don't have to go. Mixing them gives must to go and don't must go, both wrong.",
         "ar": "must مبتاخدش to ومبتاخدش don't: You must go، You mustn't go. وhave to شايلة to وبتاخد don't: You have to go، You don't have to go. والخلط بينهم بيطلع must to go وdon't must go، والاتنين غلط."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "She ___ wear a uniform at work.",
          "en": "She ___ wear a uniform at work."
         },
         "opts": [
          "have to",
          "has to",
          "haves to",
          "is have to"
         ],
         "a": 1,
         "why": {
          "ar": "she ← has to.",
          "en": "she takes has to."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "You ___ smoke here. It's forbidden.",
          "en": "You ___ smoke here. It's forbidden."
         },
         "opts": [
          "don't have to",
          "mustn't",
          "shouldn't have",
          "haven't to"
         ],
         "a": 1,
         "why": {
          "ar": "الممنوع = mustn't.",
          "en": "Forbidden is mustn't."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "It's Saturday, so I ___ work today.",
          "en": "It's Saturday, so I ___ work today."
         },
         "opts": [
          "mustn't",
          "don't have to",
          "have to",
          "must"
         ],
         "a": 1,
         "why": {
          "ar": "مش لازم = don't have to.",
          "en": "Not necessary is don't have to."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I ___ start at eight every morning.",
          "en": "I ___ start at eight every morning."
         },
         "opts": [
          "have to",
          "has to",
          "must to",
          "am have to"
         ],
         "a": 0,
         "why": {
          "ar": "I ← have to، ومن غير to بعد must.",
          "en": "I takes have to, and must never takes to."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: He has ___ finish the report today.",
          "en": "Complete: He has ___ finish the report today."
         },
         "a": [
          "to"
         ],
         "why": {
          "ar": "has to + مصدر.",
          "en": "has to + plain verb."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: You ___ (not / must) use your phone in the exam.",
          "en": "Complete: You ___ (not / must) use your phone in the exam."
         },
         "a": [
          "mustn't",
          "must not"
         ],
         "why": {
          "ar": "mustn't = ممنوع.",
          "en": "mustn't means forbidden."
         }
        }
       ]
      },
      {
       "id": "e25",
       "mins": 12,
       "title": {
        "ar": "always وsometimes: كام مرة؟",
        "en": "always, sometimes: how often?"
       },
       "goal": {
        "ar": "تقول بتعمل الحاجة كام مرة، وتحط ظرف التكرار في مكانه الصح.",
        "en": "Say how often you do something, and put the frequency word in the right place."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Frequency words go before the main verb and after be: I always arrive early. She is usually at her desk at nine. The order is the whole lesson: always, usually, often, sometimes, rarely, never.",
         "ar": "ظرف التكرار بييجي قبل الفعل الأساسي وبعد be: I always arrive early، She is usually at her desk at nine. والترتيب هو الدرس كله: always، usually، often، sometimes، rarely، never."
        },
        {
         "t": "tbl",
         "head": [
          "Word",
          "How often",
          "Arabic"
         ],
         "rows": [
          [
           "always",
           "100%",
           "دايماً"
          ],
          [
           "usually",
           "about 80%",
           "عادةً"
          ],
          [
           "often",
           "about 60%",
           "كتير"
          ],
          [
           "sometimes",
           "about 40%",
           "ساعات"
          ],
          [
           "rarely",
           "about 10%",
           "نادرًا"
          ],
          [
           "never",
           "0%",
           "أبدًا"
          ]
         ]
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I always check my email at nine.",
           "ar": "أنا دايماً براجع إيميلي تسعة."
          },
          {
           "en": "She usually has lunch at the centre.",
           "ar": "هي عادةً بتتغدى في المركز."
          },
          {
           "en": "We sometimes work on Saturday.",
           "ar": "احنا ساعات بنشتغل السبت."
          },
          {
           "en": "He never arrives late.",
           "ar": "هو أبدًا ما بيوصلش متأخر."
          }
         ]
        },
        {
         "t": "note",
         "en": "never is already negative: say He never arrives late, not He doesn't never arrive. One negative per sentence.",
         "ar": "never فيها نفي: قول He never arrives late، مش He doesn't never arrive. نفي واحد في الجملة."
        },
        {
         "t": "p",
         "en": "For a precise answer use once, twice, three times: I go to the gym twice a week. How often do you…? is the question, and the answer can be a frequency word or a count.",
         "ar": "للإجابة الدقيقة استخدم once وtwice وthree times: I go to the gym twice a week. والسؤال How often do you…? والرد ممكن يكون ظرف تكرار أو عدد مرات."
        },
        {
         "t": "words",
         "items": [
          [
           "always",
           "دايماً"
          ],
          [
           "usually",
           "عادةً"
          ],
          [
           "often",
           "كتير"
          ],
          [
           "sometimes",
           "ساعات"
          ],
          [
           "rarely",
           "نادرًا"
          ],
          [
           "never",
           "أبدًا"
          ],
          [
           "once",
           "مرة"
          ],
          [
           "twice",
           "مرتين"
          ],
          [
           "a week",
           "في الأسبوع"
          ],
          [
           "every day",
           "كل يوم"
          ],
          [
           "late",
           "متأخر"
          ],
          [
           "on time",
           "في الميعاد"
          ]
         ]
        },
        {
         "t": "ex",
         "title": {
          "ar": "في المقابلة",
          "en": "In an interview"
         },
         "lines": [
          {
           "en": "How often do you travel for work?",
           "ar": "بتسافر للشغل كام مرة؟"
          },
          {
           "en": "Twice a month, usually.",
           "ar": "مرتين في الشهر، عادةً."
          },
          {
           "en": "Do you ever work at the weekend?",
           "ar": "بتشتغل في آخر الأسبوع أحيانًا؟"
          },
          {
           "en": "Sometimes, but not often.",
           "ar": "ساعات، بس مش كتير."
          }
         ]
        },
        {
         "t": "note",
         "en": "In a negative sentence, the frequency word still goes before the verb: I don't usually work on Friday. Not: I usually don't work - that is possible but it changes the emphasis to the negative.",
         "ar": "في الجملة المنفية، ظرف التكرار بيفضل قبل الفعل: I don't usually work on Friday. مش I usually don't work - دي ممكنة لكنها بتنقل التركيز على النفي."
        },
        {
         "t": "p",
         "en": "The frequency word sits between the subject and the verb, but after be: I always arrive early, she is always early. Saying I arrive always early is understandable and still wrong, and it is the sentence a student hears corrected most often.",
         "ar": "ظرف التكرار بيقعد بين الفاعل والفعل، وبعد be: I always arrive early، she is always early. وI arrive always early مفهومة وبرضه غلط، وهي الجملة اللي الطالب بيتصحح فيها أكتر من غيرها."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "She ___ arrives late. She is always on time.",
          "en": "She ___ arrives late. She is always on time."
         },
         "opts": [
          "always",
          "never",
          "sometimes",
          "often"
         ],
         "a": 1,
         "why": {
          "ar": "المعنى محتاج never.",
          "en": "The meaning needs never."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I ___ check my email in the morning.",
          "en": "I ___ check my email in the morning."
         },
         "opts": [
          "always",
          "am always",
          "always am",
          "always to"
         ],
         "a": 0,
         "why": {
          "ar": "الظرف قبل الفعل الأساسي.",
          "en": "The adverb goes before the main verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "He is ___ busy on Sunday.",
          "en": "He is ___ busy on Sunday."
         },
         "opts": [
          "usually",
          "usually is",
          "uses",
          "use"
         ],
         "a": 0,
         "why": {
          "ar": "مع be الظرف بييجي بعده: is usually.",
          "en": "With be the adverb follows: is usually."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ do you go to Cairo?",
          "en": "___ do you go to Cairo?"
         },
         "opts": [
          "How much",
          "How often",
          "How many",
          "How long"
         ],
         "a": 1,
         "why": {
          "ar": "التكرار بـ How often.",
          "en": "Frequency uses How often."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I go to the gym ___ a week. (مرتين)",
          "en": "Complete: I go to the gym ___ a week."
         },
         "a": [
          "twice"
         ],
         "why": {
          "ar": "مرتين = twice.",
          "en": "Two times is twice."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: She ___ (not / usually) work on Friday.",
          "en": "Complete: She ___ (not / usually) work on Friday."
         },
         "a": [
          "doesn't usually"
         ],
         "why": {
          "ar": "doesn't + usually + مصدر.",
          "en": "doesn't + usually + plain verb."
         }
        }
       ]
      },
      {
       "id": "e26",
       "mins": 13,
       "title": {
        "ar": "أسئلة الشغل: who, what, where, when",
        "en": "Work questions: who, what, where, when"
       },
       "goal": {
        "ar": "تسأل أسئلة واضحة في الشغل وترد عليها، بالترتيب الصح للكلمات.",
        "en": "Ask clear questions at work and answer them, with the words in the right order."
       },
       "blocks": [
        {
         "t": "p",
         "en": "A wh- question is: question word + helper + subject + verb. Where do you work? What does he do? When did she call? The helper is do/does/did, or be, or can.",
         "ar": "سؤال wh- بيمشي كده: كلمة السؤال + الفعل المساعد + الفاعل + الفعل. Where do you work? What does he do? When did she call? والمساعد do/does/did، أو be، أو can."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "Where do you work?",
           "ar": "بتشتغل فين؟"
          },
          {
           "en": "What does she do?",
           "ar": "هي بتشتغل إيه؟"
          },
          {
           "en": "Who is your manager?",
           "ar": "مين مديرك؟"
          },
          {
           "en": "When does the meeting start?",
           "ar": "الاجتماع بيبدأ إمتى؟"
          },
          {
           "en": "Why did you leave your last job?",
           "ar": "ليه سبت شغلك اللي فات؟"
          }
         ]
        },
        {
         "t": "note",
         "en": "When who or what is the subject, there is no do: Who called you? What happened? Adding do here is a common mistake - Who did call you sounds wrong in normal speech.",
         "ar": "لما who أو what يكونوا الفاعل، مفيش do: Who called you? What happened? وإضافة do هنا غلط شائع - Who did call you بتسمع غلط في الكلام العادي."
        },
        {
         "t": "words",
         "items": [
          [
           "who",
           "مين"
          ],
          [
           "what",
           "إيه"
          ],
          [
           "where",
           "فين"
          ],
          [
           "when",
           "إمتى"
          ],
          [
           "why",
           "ليه"
          ],
          [
           "which",
           "أنهي"
          ],
          [
           "how",
           "إزاي"
          ],
          [
           "manager",
           "مدير"
          ],
          [
           "meeting",
           "اجتماع"
          ],
          [
           "start",
           "يبدأ"
          ],
          [
           "leave",
           "يسيب / يمشي"
          ],
          [
           "last",
           "اللي فات"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Answers can be short, but they should answer the exact question: Where do you work? - At the centre. Not: I am a technician. The second answers a different question.",
         "ar": "الإجابة ممكن تكون قصيرة، بس لازم تجاوب السؤال نفسه: Where do you work? - At the centre. مش: I am a technician. التانية بتجاوب سؤال تاني."
        },
        {
         "t": "ex",
         "title": {
          "ar": "سؤال وجواب",
          "en": "Question and answer"
         },
         "lines": [
          {
           "en": "Who do you report to?",
           "ar": "بترفع تقاريرك لمين؟"
          },
          {
           "en": "I report to the branch manager.",
           "ar": "برفع تقاريري لمدير الفرع."
          },
          {
           "en": "How many people are in your team?",
           "ar": "كام واحد في فريقك؟"
          },
          {
           "en": "There are five of us.",
           "ar": "احنا خمسة."
          }
         ]
        },
        {
         "t": "note",
         "en": "Report to + person, work with + people, responsible for + thing. These three cover most of what you will say about your job.",
         "ar": "report to + شخص، work with + ناس، responsible for + حاجة. التلاتة دول بيغطوا معظم اللي هتقوله عن شغلك."
        },
        {
         "t": "p",
         "en": "A wh- question needs its helper: Where do you work? What does she do? Dropping it gives Where you work, which is the single most common question mistake in Egyptian English. The helper moves to the front, the verb stays plain.",
         "ar": "سؤال wh- محتاج الفعل المساعد: Where do you work? What does she do? ولو شلته تبقى Where you work، وهي أشهر غلطة سؤال في الإنجليزي المصري. المساعد بييجي في الأول والفعل بيفضل مصدر."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "___ does the meeting start?",
          "en": "___ does the meeting start?"
         },
         "opts": [
          "Who",
          "When",
          "Why",
          "Which"
         ],
         "a": 1,
         "why": {
          "ar": "السؤال عن الوقت بـ When.",
          "en": "Asking about time uses When."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ called you this morning?",
          "en": "___ called you this morning?"
         },
         "opts": [
          "Who did",
          "Who",
          "Who does",
          "Whom did"
         ],
         "a": 1,
         "why": {
          "ar": "who فاعل، فمفيش do.",
          "en": "who is the subject, so no do."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Where ___ she work?",
          "en": "Where ___ she work?"
         },
         "opts": [
          "do",
          "does",
          "is",
          "are"
         ],
         "a": 1,
         "why": {
          "ar": "she ← does.",
          "en": "she takes does."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I report ___ the branch manager.",
          "en": "I report ___ the branch manager."
         },
         "opts": [
          "to",
          "for",
          "at",
          "with"
         ],
         "a": 0,
         "why": {
          "ar": "report to + شخص.",
          "en": "report to + a person."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: ___ do you work in Fayoum? - Because my family lives there.",
          "en": "Complete: ___ do you work in Fayoum? - Because my family lives there."
         },
         "a": [
          "Why"
         ],
         "why": {
          "ar": "السبب بـ Why.",
          "en": "Reason uses Why."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: How many people ___ in your team? (be)",
          "en": "Complete: How many people ___ in your team? (be)"
         },
         "a": [
          "are"
         ],
         "why": {
          "ar": "people جمع ← are.",
          "en": "people is plural, so are."
         }
        }
       ]
      },
      {
       "id": "e27",
       "mins": 13,
       "title": {
        "ar": "شغلي إيه بالظبط: responsible for",
        "en": "What exactly I do: responsible for"
       },
       "goal": {
        "ar": "توصف مسؤولياتك في تلات جُمل، وتفهم توصيف وظيفي مكتوب.",
        "en": "Describe your responsibilities in three sentences, and understand a written job description."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Three phrases cover almost every job: I'm responsible for + noun (I'm responsible for the reports). I deal with + people or problems (I deal with customers). I'm in charge of + noun (I'm in charge of the store room).",
         "ar": "تلات تعبيرات بيغطوا أي شغل تقريبًا: I'm responsible for + اسم (I'm responsible for the reports)، I deal with + ناس أو مشاكل (I deal with customers)، I'm in charge of + اسم (I'm in charge of the store room)."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I'm responsible for the daily reports.",
           "ar": "أنا مسؤول عن التقارير اليومية."
          },
          {
           "en": "I deal with customer complaints.",
           "ar": "بتعامل مع شكاوى العملاء."
          },
          {
           "en": "I'm in charge of the store room.",
           "ar": "أنا المسؤول عن المخزن."
          },
          {
           "en": "I work with the sales team on new orders.",
           "ar": "بشتغل مع فريق البيع على الطلبات الجديدة."
          }
         ]
        },
        {
         "t": "note",
         "en": "After responsible for and in charge of, use a noun or -ing: responsible for checking the orders. Never responsible to check - that changes the meaning to who you answer to.",
         "ar": "بعد responsible for وin charge of استخدم اسم أو ing: responsible for checking the orders. ومتقولش responsible to check - دي بتغيّر المعنى لـ مين المسؤول اللي بترفع له."
        },
        {
         "t": "words",
         "items": [
          [
           "responsible",
           "مسؤول"
          ],
          [
           "in charge of",
           "مسؤول عن"
          ],
          [
           "deal with",
           "يتعامل مع"
          ],
          [
           "customer",
           "عميل"
          ],
          [
           "complaint",
           "شكوى"
          ],
          [
           "order",
           "طلب"
          ],
          [
           "report",
           "تقرير"
          ],
          [
           "team",
           "فريق"
          ],
          [
           "store room",
           "مخزن"
          ],
          [
           "daily",
           "يومي"
          ],
          [
           "weekly",
           "أسبوعي"
          ],
          [
           "task",
           "مهمة"
          ]
         ]
        },
        {
         "t": "p",
         "en": "A written job description uses the same phrases in the third person: The assistant is responsible for answering the phone. Reading it, look for the verbs - they tell you what the day actually looks like.",
         "ar": "التوصيف الوظيفي المكتوب بيستخدم نفس التعبيرات بضمير الغايب: The assistant is responsible for answering the phone. وانت بتقراه، دوّر على الأفعال - هي اللي بتقولك اليوم بيمشي إزاي."
        },
        {
         "t": "ex",
         "title": {
          "ar": "توصيف وظيفي",
          "en": "A job description"
         },
         "lines": [
          {
           "en": "The receptionist is responsible for welcoming visitors and answering the phone.",
           "ar": "موظف الاستقبال مسؤول عن استقبال الزوار والرد على التليفون."
          },
          {
           "en": "He or she deals with bookings and cancellations.",
           "ar": "وبيتعامل مع الحجوزات والإلغاءات."
          },
          {
           "en": "The receptionist reports to the office manager.",
           "ar": "وبيرفع تقاريره لمدير المكتب."
          },
          {
           "en": "Working hours: eight to four, Sunday to Thursday.",
           "ar": "ساعات العمل: من تمانية لأربعة، من الأحد للخميس."
          }
         ]
        },
        {
         "t": "note",
         "en": "For a colleague who covers for you, the phrase is cover for: Can you cover for me on Sunday? It is common in shift work and it is not the same as replace, which is permanent.",
         "ar": "للزميل اللي بيقف مكانك، التعبير cover for: Can you cover for me on Sunday? شائع في الشغل بالورديات، ومش زي replace اللي معناها بديل دائم."
        },
        {
         "t": "p",
         "en": "responsible for, in charge of, deal with: three phrases, three prepositions, and none of them are about. I'm responsible about the reports is the mistake to kill early. Learn each phrase with its preposition attached, as one word.",
         "ar": "responsible for، in charge of، deal with: تلات تعبيرات وتلات حروف جر، ومفيش واحد فيهم بـ about. وI'm responsible about the reports غلطة تستاهل تموت بدري. اتعلم كل تعبير بحرف جره ملزوق فيه كأنه كلمة واحدة."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "I'm responsible ___ the daily reports.",
          "en": "I'm responsible ___ the daily reports."
         },
         "opts": [
          "of",
          "for",
          "to",
          "with"
         ],
         "a": 1,
         "why": {
          "ar": "responsible for.",
          "en": "responsible for."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "She deals ___ customer complaints.",
          "en": "She deals ___ customer complaints."
         },
         "opts": [
          "with",
          "for",
          "in",
          "on"
         ],
         "a": 0,
         "why": {
          "ar": "deal with.",
          "en": "deal with."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "He is ___ charge of the store room.",
          "en": "He is ___ charge of the store room."
         },
         "opts": [
          "on",
          "at",
          "in",
          "for"
         ],
         "a": 2,
         "why": {
          "ar": "in charge of.",
          "en": "in charge of."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I'm responsible ___ checking the orders.",
          "en": "I'm responsible ___ checking the orders."
         },
         "opts": [
          "for",
          "to",
          "of",
          "about"
         ],
         "a": 0,
         "why": {
          "ar": "responsible for + ing.",
          "en": "responsible for + -ing."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I ___ (deal) with customers every day.",
          "en": "Complete: I ___ (deal) with customers every day."
         },
         "a": [
          "deal"
         ],
         "why": {
          "ar": "I + deal، من غير s.",
          "en": "I takes deal, with no -s."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Can you ___ for me on Sunday? (تقف مكاني)",
          "en": "Complete: Can you ___ for me on Sunday?"
         },
         "a": [
          "cover"
         ],
         "why": {
          "ar": "cover for = يقف مكان حد.",
          "en": "cover for means to stand in for someone."
         }
        }
       ]
      },
      {
       "id": "e28",
       "mins": 13,
       "title": {
        "ar": "المواعيد والورديات: امتى بتشتغل",
        "en": "Schedules and shifts: when you work"
       },
       "goal": {
        "ar": "تتفق على مواعيد، تفهم جدول شغل، وتطلب تغيير وردية أو يوم راحة.",
        "en": "Agree times, read a work schedule, and ask for a shift change or a day off."
       },
       "blocks": [
        {
         "t": "p",
         "en": "A shift is a block of working hours: the morning shift, the evening shift, the night shift. A day off is a day you do not work. A rota or schedule is the list of who works when.",
         "ar": "الوردية = فترة ساعات عمل: the morning shift، the evening shift، the night shift. وday off = يوم راحة. وrota أو schedule = قائمة مين بيشتغل إمتى."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I'm on the morning shift this week.",
           "ar": "أنا في الوردية الصبح الأسبوع ده."
          },
          {
           "en": "My day off is Tuesday.",
           "ar": "يوم راحتي التلات."
          },
          {
           "en": "Can we swap shifts on Thursday?",
           "ar": "نقدر نبدّل الورديات الخميس؟"
          },
          {
           "en": "I need to leave at three on Sunday.",
           "ar": "محتاج أمشي تلاتة يوم الأحد."
          }
         ]
        },
        {
         "t": "tbl",
         "head": [
          "Day",
          "Shift",
          "Hours"
         ],
         "rows": [
          [
           "Sunday",
           "morning",
           "8:00 – 16:00"
          ],
          [
           "Monday",
           "morning",
           "8:00 – 16:00"
          ],
          [
           "Tuesday",
           "day off",
           "-"
          ],
          [
           "Wednesday",
           "evening",
           "14:00 – 22:00"
          ],
          [
           "Thursday",
           "evening",
           "14:00 – 22:00"
          ]
         ]
        },
        {
         "t": "note",
         "en": "Times with at, days with on, and the 24-hour clock is common on rotas: 14:00 is two in the afternoon. Learn to read both - the rota says 14:00 and people say two o'clock.",
         "ar": "الساعات بـ at، والأيام بـ on، والساعة ٢٤ ساعة شائعة في الجداول: 14:00 = الساعة ٢ بعد الضهر. اتعلم تقرا الاتنين - الجدول بيقول 14:00 والناس بتقول two o'clock."
        },
        {
         "t": "words",
         "items": [
          [
           "shift",
           "وردية"
          ],
          [
           "day off",
           "يوم راحة"
          ],
          [
           "rota",
           "جدول الورديات"
          ],
          [
           "swap",
           "يبدّل"
          ],
          [
           "cover",
           "يغطي / يقف مكان"
          ],
          [
           "overtime",
           "ساعات إضافية"
          ],
          [
           "start",
           "يبدأ"
          ],
          [
           "finish",
           "يخلص"
          ],
          [
           "break",
           "استراحة"
          ],
          [
           "annual leave",
           "أجازة سنوية"
          ],
          [
           "sick leave",
           "أجازة مرضية"
          ],
          [
           "holiday",
           "عطلة"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Asking politely: Could I take Tuesday off? I need to leave early on Thursday - is that possible? A request with could or I need to is softer than I want, and it gives the other person room to say no.",
         "ar": "الطلب بأدب: Could I take Tuesday off? I need to leave early on Thursday - is that possible? والطلب بـ could أو I need to ألطف من I want، وبيسب مساحة للطرف التاني يقول لأ."
        },
        {
         "t": "ex",
         "title": {
          "ar": "طلب تغيير",
          "en": "Asking for a change"
         },
         "lines": [
          {
           "en": "Could I swap my Thursday shift?",
           "ar": "أقدر أبدّل وردية الخميس؟"
          },
          {
           "en": "What do you need to change?",
           "ar": "محتاج تغيّر إيه؟"
          },
          {
           "en": "I have a doctor's appointment at four.",
           "ar": "عندي ميعاد عند الدكتور أربعة."
          },
          {
           "en": "That's fine. I'll put you on the morning shift instead.",
           "ar": "تمام. هحطك في الوردية الصبح بدالها."
          }
         ]
        },
        {
         "t": "note",
         "en": "In English a doctor's appointment is a fixed time with a doctor; a doctor's office is the place (American) or surgery (British). At a clinic, say I have an appointment at four.",
         "ar": "في الإنجليزي doctor's appointment = ميعاد محدد عند الدكتور؛ وdoctor's office = العيادة (أمريكي)، surgery (بريطاني). في العيادة قول I have an appointment at four."
        },
        {
         "t": "p",
         "en": "Rota times are written in 24 hours and spoken in 12: 14:00 is two in the afternoon, 22:00 is ten at night. If you read 14:00 as four o'clock you will arrive ten hours early, so read both forms aloud until the pair is automatic.",
         "ar": "مواعيد الورديات بتتكتب ٢٤ ساعة وبتتقال ١٢: 14:00 هي اتنين بعد الضهر، و22:00 عشرة بالليل. ولو قريت 14:00 على إنها أربعة هتوصل بدري عشر ساعات، فاقرا الصيغتين بصوت عالي لحد ما يبقوا تلقائيين."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "I'm ___ the morning shift this week.",
          "en": "I'm ___ the morning shift this week."
         },
         "opts": [
          "in",
          "on",
          "at",
          "for"
         ],
         "a": 1,
         "why": {
          "ar": "on the morning shift.",
          "en": "on the morning shift."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Tuesday is my day ___.",
          "en": "Tuesday is my day ___."
         },
         "opts": [
          "out",
          "off",
          "free",
          "leave"
         ],
         "a": 1,
         "why": {
          "ar": "day off = يوم راحة.",
          "en": "day off is the fixed phrase."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Could I ___ Tuesday off?",
          "en": "Could I ___ Tuesday off?"
         },
         "opts": [
          "take",
          "make",
          "have",
          "do"
         ],
         "a": 0,
         "why": {
          "ar": "take a day off.",
          "en": "take a day off."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I work ___ Sunday ___ eight.",
          "en": "I work ___ Sunday ___ eight."
         },
         "opts": [
          "in / at",
          "on / at",
          "at / on",
          "on / in"
         ],
         "a": 1,
         "why": {
          "ar": "on لليوم وat للساعة.",
          "en": "on for the day, at for the time."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Can we ___ shifts on Thursday? (نبدّل)",
          "en": "Complete: Can we ___ shifts on Thursday?"
         },
         "a": [
          "swap"
         ],
         "why": {
          "ar": "swap = يبدّل.",
          "en": "swap means exchange."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I have an ___ at four. (ميعاد)",
          "en": "Complete: I have an ___ at four."
         },
         "a": [
          "appointment"
         ],
         "why": {
          "ar": "appointment = ميعاد محدد.",
          "en": "appointment is a fixed time."
         }
        }
       ]
      }
     ]
    },
    {
     "id": "e-u8",
     "title": {
      "ar": "الوحدة 8 — التليفون والإيميل",
      "en": "Unit 8 — Phone and email"
     },
     "lessons": [
      {
       "id": "e29",
       "mins": 13,
       "title": {
        "ar": "May I speak to…? التليفون في الشغل",
        "en": "May I speak to…? Answering the phone at work"
       },
       "goal": {
        "ar": "ترد على تليفون الشغل وتوصل المتصل بالشخص الصح، وتطلب حد بأدب.",
        "en": "Answer a work phone and connect the caller to the right person, asking politely."
       },
       "blocks": [
        {
         "t": "p",
         "en": "A work phone is answered in three moves: the company or your name, a greeting, and an offer to help. Good morning, Al-Hayat Centre, Ahmed speaking. How can I help you?",
         "ar": "تليفون الشغل بيترد عليه في تلات خطوات: اسم الشركة أو اسمك، تحية، وعرض مساعدة. Good morning, Al-Hayat Centre, Ahmed speaking. How can I help you?"
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "Good morning, Al-Hayat Centre. How can I help you?",
           "ar": "صباح الخير، مركز الحياة. أقدر أساعدك إزاي؟"
          },
          {
           "en": "Could I speak to Mr Hassan, please?",
           "ar": "أقدر أتكلم مع أستاذ حسن، لو سمحت؟"
          },
          {
           "en": "Who's calling, please?",
           "ar": "مين المتكلم، لو سمحت؟"
          },
          {
           "en": "Hold on a moment, please. I'll put you through.",
           "ar": "استنى لحظة، لو سمحت. هحوّلك."
          }
         ]
        },
        {
         "t": "note",
         "en": "May I speak to… is more formal than Can I speak to… and Could I speak to… sits between them. On the phone, all three are polite; choose by how formal the workplace is.",
         "ar": "May I speak to… أرقى من Can I speak to…، وCould I speak to… في النص. على التليفون التلاتة مؤدبين؛ اختار على حسب رسمية المكان."
        },
        {
         "t": "words",
         "items": [
          [
           "speak to",
           "يتكلم مع"
          ],
          [
           "hold on",
           "استنى"
          ],
          [
           "put through",
           "يحوّل الخط"
          ],
          [
           "calling",
           "المتكلم"
          ],
          [
           "moment",
           "لحظة"
          ],
          [
           "line",
           "الخط"
          ],
          [
           "extension",
           "تحويلة"
          ],
          [
           "reception",
           "الاستقبال"
          ],
          [
           "available",
           "متاح"
          ],
          [
           "call back",
           "يرجع يتصل"
          ],
          [
           "wrong number",
           "رقم غلط"
          ],
          [
           "hang up",
           "يقفل"
          ]
         ]
        },
        {
         "t": "p",
         "en": "When the person is not there, say it plainly and offer the next step: I'm afraid he's in a meeting. Can I take a message, or would you like to call back at two?",
         "ar": "لما الشخص مش موجود، قولها بصراحة واعرض الخطوة اللي بعدها: I'm afraid he's in a meeting. Can I take a message, or would you like to call back at two?"
        },
        {
         "t": "ex",
         "title": {
          "ar": "مكالمة كاملة",
          "en": "A full call"
         },
         "lines": [
          {
           "en": "Good afternoon, Delta Company. Sara speaking.",
           "ar": "مساء الخير، شركة دلتا. سارة بتتكلم."
          },
          {
           "en": "Hello, this is Karim from the ministry. Could I speak to Ms Nadia, please?",
           "ar": "أهلاً، أنا كريم من الوزارة. أقدر أتكلم مع أستاذة نادية؟"
          },
          {
           "en": "One moment. I'm sorry, she's not at her desk. Would you like to leave a message?",
           "ar": "لحظة. آسفة، هي مش على مكتبها. تحب تسيب رسالة؟"
          },
          {
           "en": "Yes, please. Could you ask her to call me back before five?",
           "ar": "أيوه، لو سمحت. ممكن تطلبي منها ترجعلي قبل خمسة؟"
          }
         ]
        },
        {
         "t": "note",
         "en": "This is + your name is how you identify yourself on the phone. I am is used for your job or company: This is Karim, I'm from the ministry.",
         "ar": "This is + اسمك هي طريقة تعريف نفسك على التليفون. وI am بتستخدم لوظيفتك أو شركتك: This is Karim, I'm from the ministry."
        },
        {
         "t": "p",
         "en": "On the phone, English does not use I am for identity: it uses This is. Hello, this is Karim. And instead of Who are you? which sounds like an accusation, use Who's calling, please?",
         "ar": "على التليفون، الإنجليزي مش بيستخدم I am للتعريف: بيستخدم This is. Hello, this is Karim. وبدل Who are you? اللي بتسمع كأنها اتهام، استخدم Who's calling, please?"
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "___ I speak to Mr Hassan, please?",
          "en": "___ I speak to Mr Hassan, please?"
         },
         "opts": [
          "Could",
          "Do",
          "Am",
          "Will"
         ],
         "a": 0,
         "why": {
          "ar": "الطلب المؤدب بـ Could.",
          "en": "Polite requests use Could."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Hold ___, please. I'll check.",
          "en": "Hold ___, please. I'll check."
         },
         "opts": [
          "on",
          "in",
          "up",
          "at"
         ],
         "a": 0,
         "why": {
          "ar": "hold on = استنى.",
          "en": "hold on means wait."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I'll put you ___ to the manager.",
          "en": "I'll put you ___ to the manager."
         },
         "opts": [
          "through",
          "on",
          "in",
          "over"
         ],
         "a": 0,
         "why": {
          "ar": "put through = يحوّل الخط.",
          "en": "put through means transfer the call."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Hello, ___ is Karim from the ministry.",
          "en": "Hello, ___ is Karim from the ministry."
         },
         "opts": [
          "this",
          "that",
          "he",
          "it"
         ],
         "a": 0,
         "why": {
          "ar": "على التليفون: This is + الاسم.",
          "en": "On the phone: This is + name."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: ___ calling, please? (مين المتكلم؟)",
          "en": "Complete: ___ calling, please?"
         },
         "a": [
          "Who's",
          "Who is"
         ],
         "why": {
          "ar": "Who's calling = مين المتكلم.",
          "en": "Who's calling asks the caller's name."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Can I take a ___? (رسالة)",
          "en": "Complete: Can I take a ___?"
         },
         "a": [
          "message"
         ],
         "why": {
          "ar": "take a message.",
          "en": "take a message."
         }
        }
       ]
      },
      {
       "id": "e30",
       "mins": 13,
       "title": {
        "ar": "خد رسالة: ناقل المعلومات بدقة",
        "en": "Taking a message: passing information accurately"
       },
       "goal": {
        "ar": "تاخد رسالة على التليفون وتتأكد من الأرقام والأسماء قبل ما تقفل.",
        "en": "Take a phone message and confirm numbers and names before you hang up."
       },
       "blocks": [
        {
         "t": "p",
         "en": "A message needs four things: who called, what they want, when they called, and how to reach them. Repeat each one back: So that's Mr Adel, asking about the invoice, on 0100 123 4567. Let me read that back.",
         "ar": "الرسالة محتاجة أربع حاجات: مين اتصل، عايز إيه، اتصل إمتى، وإزاي نوصله. وكرر كل واحدة: So that's Mr Adel, asking about the invoice, on 0100 123 4567. Let me read that back."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "Can I take a message?",
           "ar": "أقدر أاخد رسالة؟"
          },
          {
           "en": "Could you tell him that Adel called?",
           "ar": "ممكن تقوله إن عادل اتصل؟"
          },
          {
           "en": "Could you ask her to call me back?",
           "ar": "ممكن تطلبي منها ترجعلي؟"
          },
          {
           "en": "Let me read that back to you.",
           "ar": "خليني أقرا عليك اللي كتبته."
          }
         ]
        },
        {
         "t": "note",
         "en": "Numbers are the risky part. Say them in pairs: 0100 123 4567 - oh-one-double-oh, one-two-three, four-five-six-seven. Double is used for two of the same digit in a row.",
         "ar": "الأرقام هي الجزء الخطير. قولها في مجموعات: 0100 123 4567 - oh-one-double-oh، one-two-three، four-five-six-seven. وdouble بتستخدم لما يكون رقمين زي بعض ورا بعض."
        },
        {
         "t": "words",
         "items": [
          [
           "message",
           "رسالة"
          ],
          [
           "call back",
           "يرجع يتصل"
          ],
          [
           "read back",
           "يقرا للتأكيد"
          ],
          [
           "spell",
           "يتهجى"
          ],
          [
           "surname",
           "اسم العائلة"
          ],
          [
           "mobile",
           "موبايل"
          ],
          [
           "landline",
           "أرضي"
          ],
          [
           "urgent",
           "مستعجل"
          ],
          [
           "confirm",
           "يأكد"
          ],
          [
           "note",
           "ملاحظة"
          ],
          [
           "reply",
           "يرد"
          ],
          [
           "instead",
           "بدال"
          ]
         ]
        },
        {
         "t": "p",
         "en": "To spell a name on the phone: A for Ahmed, D for Delta. Using a word for each letter is normal and stops mistakes between similar letters like B and D, or M and N.",
         "ar": "عشان تتهجى اسم على التليفون: A for Ahmed، D for Delta. استخدام كلمة لكل حرف عادي وبيمنع الغلط بين الحروف المتشابهة زي B وD، أو M وN."
        },
        {
         "t": "ex",
         "title": {
          "ar": "تأكيد البيانات",
          "en": "Confirming details"
         },
         "lines": [
          {
           "en": "Could you spell your surname, please?",
           "ar": "ممكن تتهجى اسم العائلة، لو سمحت؟"
          },
          {
           "en": "K-O-T-B. Kotb.",
           "ar": "K-O-T-B. كتب."
          },
          {
           "en": "And your number is 0106 058 2201?",
           "ar": "ورقمك 0106 058 2201؟"
          },
          {
           "en": "That's right. Thank you.",
           "ar": "صح. شكرًا."
          }
         ]
        },
        {
         "t": "note",
         "en": "I'll pass on your message / I'll tell him as soon as he's back. Both promise the message will travel; the second is more specific about when.",
         "ar": "I'll pass on your message / I'll tell him as soon as he's back. الاتنين وعد إن الرسالة هتوصل؛ والتانية أدق في التوقيت."
        },
        {
         "t": "p",
         "en": "Numbers are where messages die. Read every number back in groups, and never guess a digit you did not hear: Sorry, was that seven or eleven? A ten-second check saves a wrong delivery the next morning.",
         "ar": "الأرقام هي اللي الرسايل بتموت عندها. اقرا كل رقم تاني في مجموعات، ومتخمنش رقم مسمعتهوش: Sorry, was that seven or eleven? تأكيد عشر ثواني بيوفر تسليم غلط الصبح."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "Could you ___ your surname, please?",
          "en": "Could you ___ your surname, please?"
         },
         "opts": [
          "spell",
          "say",
          "write",
          "read"
         ],
         "a": 0,
         "why": {
          "ar": "spell = يتهجى.",
          "en": "spell means say letter by letter."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Let me read that ___ to you.",
          "en": "Let me read that ___ to you."
         },
         "opts": [
          "back",
          "again",
          "on",
          "over"
         ],
         "a": 0,
         "why": {
          "ar": "read back = يقرا للتأكيد.",
          "en": "read back means repeat to confirm."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I'll ask her to ___ you back.",
          "en": "I'll ask her to ___ you back."
         },
         "opts": [
          "call",
          "ring",
          "phone",
          "speak"
         ],
         "a": 0,
         "why": {
          "ar": "call back هي التعبير الثابت.",
          "en": "call back is the fixed phrase."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Could you tell him that Adel ___?",
          "en": "Could you tell him that Adel ___?"
         },
         "opts": [
          "called",
          "calls",
          "calling",
          "call"
         ],
         "a": 0,
         "why": {
          "ar": "المكالمة حصلت ← past.",
          "en": "The call already happened, so past."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Can I take a ___ for him?",
          "en": "Complete: Can I take a ___ for him?"
         },
         "a": [
          "message"
         ],
         "why": {
          "ar": "take a message.",
          "en": "take a message."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: ___ for Delta - D for Delta.",
          "en": "Complete: ___ for Delta - D for Delta."
         },
         "a": [
          "D"
         ],
         "why": {
          "ar": "الحرف نفسه + كلمة تبدأ بيه.",
          "en": "The letter itself plus a word starting with it."
         }
        }
       ]
      },
      {
       "id": "e31",
       "mins": 13,
       "title": {
        "ar": "أنا اللي بتصل: بداية المكالمة",
        "en": "Making the call: opening and closing"
       },
       "goal": {
        "ar": "تبدأ مكالمة شغل، تقول سبب اتصالك في جملة، وتقفلها بأدب.",
        "en": "Open a work call, say why you are calling in one sentence, and close it politely."
       },
       "blocks": [
        {
         "t": "p",
         "en": "When you call, give your name, your company and your reason in the first fifteen seconds: Hello, this is Karim from Delta. I'm calling about the order we placed last week.",
         "ar": "لما تتصل، قول اسمك وشركتك وسبب الاتصال في أول ربع دقيقة: Hello, this is Karim from Delta. I'm calling about the order we placed last week."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I'm calling about the invoice.",
           "ar": "بتصل بخصوص الفاتورة."
          },
          {
           "en": "I'm calling to confirm the meeting on Sunday.",
           "ar": "بتصل عشان أأكد اجتماع الأحد."
          },
          {
           "en": "I'd like to speak to someone in sales.",
           "ar": "عايز أتكلم مع حد في المبيعات."
          },
          {
           "en": "Thanks for your help. Goodbye.",
           "ar": "شكرًا على مساعدتك. مع السلامة."
          }
         ]
        },
        {
         "t": "note",
         "en": "I'm calling about + noun, I'm calling to + verb. about takes the topic, to takes the action: about the invoice, to confirm the meeting.",
         "ar": "I'm calling about + اسم، I'm calling to + فعل. about بتاخد الموضوع، وto بتاخد الفعل: about the invoice، to confirm the meeting."
        },
        {
         "t": "words",
         "items": [
          [
           "calling",
           "بتصل"
          ],
          [
           "about",
           "بخصوص"
          ],
          [
           "confirm",
           "يأكد"
          ],
          [
           "arrange",
           "يرتب"
          ],
          [
           "order",
           "طلب"
          ],
          [
           "invoice",
           "فاتورة"
          ],
          [
           "sales",
           "مبيعات"
          ],
          [
           "department",
           "قسم"
          ],
          [
           "available",
           "متاح"
          ],
          [
           "appointment",
           "ميعاد"
          ],
          [
           "sorry",
           "آسف"
          ],
          [
           "goodbye",
           "مع السلامة"
          ]
         ]
        },
        {
         "t": "p",
         "en": "If you reach the wrong person: I'm sorry, I think I have the wrong number. Could you tell me who deals with orders? A short apology and a clear question keeps the call useful.",
         "ar": "لو وصلت لشخص غلط: I'm sorry, I think I have the wrong number. Could you tell me who deals with orders? اعتذار قصير وسؤال واضح بيخلي المكالمة مفيدة."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مكالمة عمل",
          "en": "A work call"
         },
         "lines": [
          {
           "en": "Good morning. This is Nadia from the training centre.",
           "ar": "صباح الخير. أنا نادية من مركز التدريب."
          },
          {
           "en": "Good morning. How can I help?",
           "ar": "صباح الخير. أساعدك إزاي؟"
          },
          {
           "en": "I'm calling to arrange a visit for next Tuesday.",
           "ar": "بتصل عشان أرتب زيارة التلات الجاي."
          },
          {
           "en": "Of course. What time would suit you?",
           "ar": "طبعًا. إيه الوقت اللي يناسبك؟"
          }
         ]
        },
        {
         "t": "note",
         "en": "Ending a call: Is there anything else I can help with? then Thank you for calling, goodbye. You can also say I'll send you an email to confirm, which closes the loop.",
         "ar": "قفل المكالمة: Is there anything else I can help with? وبعدها Thank you for calling, goodbye. وتقدر تقول I'll send you an email to confirm، ودي بتقفل الدايرة."
        },
        {
         "t": "p",
         "en": "I'm calling about + a thing, I'm calling to + an action. Saying I call you for ask about the order puts three mistakes in five words. One clean opening sentence sets the tone for the whole call.",
         "ar": "I'm calling about + حاجة، وI'm calling to + فعل. وI call you for ask about the order فيها تلات غلطات في خمس كلمات. جملة افتتاح واحدة نظيفة بتحدد نبرة المكالمة كلها."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "I'm calling ___ the invoice.",
          "en": "I'm calling ___ the invoice."
         },
         "opts": [
          "about",
          "to",
          "for",
          "of"
         ],
         "a": 0,
         "why": {
          "ar": "about + موضوع.",
          "en": "about takes the topic."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I'm calling ___ confirm the meeting.",
          "en": "I'm calling ___ confirm the meeting."
         },
         "opts": [
          "about",
          "to",
          "for",
          "at"
         ],
         "a": 1,
         "why": {
          "ar": "to + فعل.",
          "en": "to takes the verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I'd like to ___ to someone in sales.",
          "en": "I'd like to ___ to someone in sales."
         },
         "opts": [
          "speak",
          "talk",
          "say",
          "tell"
         ],
         "a": 0,
         "why": {
          "ar": "speak to someone.",
          "en": "speak to someone."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I think I have the wrong ___.",
          "en": "I think I have the wrong ___."
         },
         "opts": [
          "number",
          "call",
          "line",
          "phone"
         ],
         "a": 0,
         "why": {
          "ar": "wrong number.",
          "en": "wrong number."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I'm calling to ___ a visit. (أرتب)",
          "en": "Complete: I'm calling to ___ a visit."
         },
         "a": [
          "arrange"
         ],
         "why": {
          "ar": "arrange = يرتب.",
          "en": "arrange means organise."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Thank you for ___. Goodbye. (اتصالك)",
          "en": "Complete: Thank you for ___. Goodbye."
         },
         "a": [
          "calling"
         ],
         "why": {
          "ar": "Thank you for calling.",
          "en": "Thank you for calling."
         }
        }
       ]
      },
      {
       "id": "e32",
       "mins": 14,
       "title": {
        "ar": "إيميل شغل: العنوان والافتتاح",
        "en": "A work email: subject and opening"
       },
       "goal": {
        "ar": "تكتب إيميل شغل بعنوان واضح وافتتاح مناسب وخاتمة صح.",
        "en": "Write a work email with a clear subject line, a fitting opening and a correct closing."
       },
       "blocks": [
        {
         "t": "p",
         "en": "A work email has four parts: subject, greeting, body, closing. The subject says what the email is about in five or six words: Order 4471 - delivery date. A vague subject like Hello or Important makes the reader open it twice.",
         "ar": "إيميل الشغل أربع أجزاء: العنوان، التحية، المتن، الخاتمة. والعنوان بيقول الإيميل عن إيه في خمس ست كلمات: Order 4471 - delivery date. وعنوان مبهم زي Hello أو Important بيخلي القارئ يفتحه مرتين."
        },
        {
         "t": "tbl",
         "head": [
          "Greeting",
          "Use it when"
         ],
         "rows": [
          [
           "Dear Mr Hassan,",
           "formal, you know the name"
          ],
          [
           "Dear Sir or Madam,",
           "formal, you do not know the name"
          ],
          [
           "Hello Sara,",
           "colleague you know well"
          ],
          [
           "Hi team,",
           "a group you work with"
          ]
         ]
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "Subject: Order 4471 - delivery date",
           "ar": "الموضوع: طلب 4471 - تاريخ التسليم"
          },
          {
           "en": "Dear Mr Hassan,",
           "ar": "أستاذ حسن المحترم،"
          },
          {
           "en": "I'm writing about order 4471, which we placed on 12 December.",
           "ar": "بكتب بخصوص الطلب 4471 اللي عملناه 12 ديسمبر."
          },
          {
           "en": "Best regards, Karim Adel",
           "ar": "مع أطيب التحيات، كريم عادل"
          }
         ]
        },
        {
         "t": "note",
         "en": "Openings: I'm writing about… / I'm writing to… / Thank you for your email of 12 December. Closings: Best regards (formal), Kind regards (formal), Thanks (informal). Never close a work email with Love or Cheers unless you know the person very well.",
         "ar": "الافتتاح: I'm writing about… / I'm writing to… / Thank you for your email of 12 December. والخاتمة: Best regards (رسمي)، Kind regards (رسمي)، Thanks (غير رسمي). ومتقفلش إيميل شغل بـ Love أو Cheers إلا لو تعرف الشخص جدًا."
        },
        {
         "t": "words",
         "items": [
          [
           "subject",
           "الموضوع"
          ],
          [
           "greeting",
           "تحية"
          ],
          [
           "regards",
           "تحيات"
          ],
          [
           "attach",
           "يرفق"
          ],
          [
           "attachment",
           "مرفق"
          ],
          [
           "reply",
           "يرد"
          ],
          [
           "forward",
           "يحوّل"
          ],
          [
           "confirm",
           "يأكد"
          ],
          [
           "regarding",
           "بخصوص"
          ],
          [
           "dear",
           "عزيزي"
          ],
          [
           "sincerely",
           "بإخلاص"
          ],
          [
           "signature",
           "توقيع"
          ]
         ]
        },
        {
         "t": "p",
         "en": "One email, one purpose. If you need to ask about a delivery and also request a meeting, send two emails or use two numbered points. A single clear request gets a faster answer.",
         "ar": "إيميل واحد، غرض واحد. لو محتاج تسأل عن التسليم وتطلب اجتماع كمان، ابعت إيميلين أو استخدم نقطتين مرقمين. الطلب الواضح الواحد بياخد رد أسرع."
        },
        {
         "t": "ex",
         "title": {
          "ar": "إيميل كامل",
          "en": "A full email"
         },
         "lines": [
          {
           "en": "Subject: Meeting on Sunday 27 December",
           "ar": "الموضوع: اجتماع الأحد 27 ديسمبر"
          },
          {
           "en": "Dear Ms Nadia,",
           "ar": "أستاذة نادية المحترمة،"
          },
          {
           "en": "I'm writing to confirm our meeting on Sunday at ten o'clock in the training room.",
           "ar": "بكتب عشان أأكد اجتماعنا الأحد الساعة عشرة في قاعة التدريب."
          },
          {
           "en": "I have attached the agenda. Please tell me if you need anything else.",
           "ar": "أرفقت جدول الأعمال. قوليلي لو محتاجة أي حاجة تانية."
          },
          {
           "en": "Best regards, Karim Adel",
           "ar": "مع أطيب التحيات، كريم عادل"
          }
         ]
        },
        {
         "t": "note",
         "en": "British and American spelling both appear in Egypt: organisation/organization, centre/center. Pick one and keep it through the whole email - mixing them looks careless.",
         "ar": "الإملاء البريطاني والأمريكي الاتنين موجودين في مصر: organisation/organization، centre/center. اختار واحد والتزم بيه في الإيميل كله - الخلط بينهم بيبان مهمل."
        },
        {
         "t": "p",
         "en": "A subject line with no topic is the most common email mistake: Hello, Important, Inquiry. Write what the reader will find inside, with the number if there is one: Order 4471 - late delivery. The reader decides from that line alone.",
         "ar": "عنوان من غير موضوع هو أشهر غلطة إيميل: Hello، Important، Inquiry. اكتب اللي القارئ هيلاقيه جوّا، والرقم لو موجود: Order 4471 - late delivery. القارئ بيقرر من السطر ده لوحده."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "___ Mr Hassan,",
          "en": "___ Mr Hassan,"
         },
         "opts": [
          "Dear",
          "Hello",
          "Hi",
          "To"
         ],
         "a": 0,
         "why": {
          "ar": "الافتتاح الرسمي بـ Dear.",
          "en": "Formal letters open with Dear."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I'm writing ___ order 4471.",
          "en": "I'm writing ___ order 4471."
         },
         "opts": [
          "about",
          "to",
          "for",
          "of"
         ],
         "a": 0,
         "why": {
          "ar": "writing about + موضوع.",
          "en": "writing about + topic."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I have ___ the agenda.",
          "en": "I have ___ the agenda."
         },
         "opts": [
          "attached",
          "attach",
          "attaching",
          "attachment"
         ],
         "a": 0,
         "why": {
          "ar": "have + past participle.",
          "en": "have + past participle."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Which subject line is best for an email about a late delivery?",
          "en": "Which subject line is best for an email about a late delivery?"
         },
         "opts": [
          "Hello",
          "Important",
          "Order 4471 - late delivery",
          "Message"
         ],
         "a": 2,
         "why": {
          "ar": "العنوان لازم يقول الموضوع بالظبط.",
          "en": "The subject should state the exact topic."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Best ___, Karim Adel",
          "en": "Complete: Best ___, Karim Adel"
         },
         "a": [
          "regards"
         ],
         "why": {
          "ar": "Best regards خاتمة رسمية.",
          "en": "Best regards is a formal closing."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I'm writing ___ confirm the meeting. (الغرض)",
          "en": "Complete: I'm writing ___ confirm the meeting."
         },
         "a": [
          "to"
         ],
         "why": {
          "ar": "to + فعل للغرض.",
          "en": "to + verb for purpose."
         }
        }
       ]
      },
      {
       "id": "e33",
       "mins": 13,
       "title": {
        "ar": "إيميل مؤدب: الطلب والرفض",
        "en": "A polite email: asking and refusing"
       },
       "goal": {
        "ar": "تطلب حاجة في إيميل من غير ما تبان آمر، وترفض طلب بأدب.",
        "en": "Ask for something in an email without sounding like an order, and refuse a request politely."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Could you… is the workhorse of email requests: Could you send me the invoice? Could you check the dates? Would you mind + -ing is softer still: Would you mind sending it today?",
         "ar": "Could you… هي العمود الفقري لطلبات الإيميل: Could you send me the invoice? Could you check the dates? وWould you mind + ing ألطف أكتر: Would you mind sending it today?"
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "Could you send me the invoice, please?",
           "ar": "ممكن تبعتلي الفاتورة، لو سمحت؟"
          },
          {
           "en": "Would you mind checking the dates?",
           "ar": "تزعجك تراجع التواريخ؟"
          },
          {
           "en": "I'd be grateful if you could confirm by Thursday.",
           "ar": "هكون ممتن لو قدرت تأكد قبل الخميس."
          },
          {
           "en": "Please let me know if you need more information.",
           "ar": "قوليلي لو محتاج معلومات أكتر."
          }
         ]
        },
        {
         "t": "note",
         "en": "Would you mind is followed by -ing, not to: Would you mind sending it. And the polite answer to Would you mind? is No, not at all - meaning yes, I'll do it. The answer is the opposite of what Arabic speakers expect.",
         "ar": "بعد Would you mind بييجي ing مش to: Would you mind sending it. والرد المؤدب على Would you mind? هو No, not at all - يعني أيوه هعملها. الرد عكس اللي المتكلم بالعربي متوقعه."
        },
        {
         "t": "words",
         "items": [
          [
           "could",
           "ممكن"
          ],
          [
           "would you mind",
           "تزعجك"
          ],
          [
           "grateful",
           "ممتن"
          ],
          [
           "confirm",
           "يأكد"
          ],
          [
           "let me know",
           "قوليلي"
          ],
          [
           "unfortunately",
           "للأسف"
          ],
          [
           "afraid",
           "آسف / للأسف"
          ],
          [
           "able to",
           "قادر على"
          ],
          [
           "instead",
           "بدال"
          ],
          [
           "suggest",
           "يقترح"
          ],
          [
           "available",
           "متاح"
          ],
          [
           "deadline",
           "آخر ميعاد"
          ]
         ]
        },
        {
         "t": "p",
         "en": "A refusal in English work email is soft and gives a reason or an alternative: I'm afraid I can't make Thursday, but Friday morning is free. Unfortunately we don't have that in stock - we can order it for Monday.",
         "ar": "الرفض في إيميل الشغل بيكون لطيف وبيقول سبب أو بديل: I'm afraid I can't make Thursday, but Friday morning is free. Unfortunately we don't have that in stock - we can order it for Monday."
        },
        {
         "t": "ex",
         "title": {
          "ar": "رفض مؤدب",
          "en": "A polite refusal"
         },
         "lines": [
          {
           "en": "Thank you for your email.",
           "ar": "شكرًا على إيميلك."
          },
          {
           "en": "I'm afraid I won't be able to attend on Sunday.",
           "ar": "للأسف مش هقدر أحضر الأحد."
          },
          {
           "en": "Would Monday morning work for you instead?",
           "ar": "الصبح يوم الاتنين يناسبك بدالها؟"
          },
          {
           "en": "Sorry for the inconvenience.",
           "ar": "آسف على الإزعاج."
          }
         ]
        },
        {
         "t": "note",
         "en": "Never write I can't come without a next step. The reader needs to know what happens now: a new date, another person, or a clear no with a reason.",
         "ar": "متكتبش I can't come من غير خطوة بعدها. القارئ محتاج يعرف هيحصل إيه دلوقتي: ميعاد جديد، أو شخص تاني، أو لا واضحة مع سبب."
        },
        {
         "t": "p",
         "en": "After please comes the plain verb, not to: Please send me the file. And a request needs a question form if you want an answer: Could you send it today? Please send it today reads as an order from a manager.",
         "ar": "بعد please بييجي الفعل مصدر من غير to: Please send me the file. والطلب محتاج صيغة سؤال لو عايز رد: Could you send it today? وPlease send it today بتتقرا كأنها أمر من مدير."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "Would you mind ___ the dates?",
          "en": "Would you mind ___ the dates?"
         },
         "opts": [
          "check",
          "to check",
          "checking",
          "checked"
         ],
         "a": 2,
         "why": {
          "ar": "Would you mind + ing.",
          "en": "Would you mind takes -ing."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ you send me the invoice, please?",
          "en": "___ you send me the invoice, please?"
         },
         "opts": [
          "Could",
          "Should",
          "Must",
          "Are"
         ],
         "a": 0,
         "why": {
          "ar": "الطلب المؤدب بـ Could.",
          "en": "Polite requests use Could."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I'm ___ I can't make Thursday.",
          "en": "I'm ___ I can't make Thursday."
         },
         "opts": [
          "afraid",
          "sorry for",
          "scared",
          "fear"
         ],
         "a": 0,
         "why": {
          "ar": "I'm afraid = للأسف.",
          "en": "I'm afraid softens bad news."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Please let me ___ if you need more.",
          "en": "Please let me ___ if you need more."
         },
         "opts": [
          "know",
          "knowing",
          "to know",
          "knew"
         ],
         "a": 0,
         "why": {
          "ar": "let me know.",
          "en": "let me know."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I'd be ___ if you could confirm. (ممتن)",
          "en": "Complete: I'd be ___ if you could confirm."
         },
         "a": [
          "grateful"
         ],
         "why": {
          "ar": "I'd be grateful = هكون ممتن.",
          "en": "I'd be grateful is the set phrase."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: ___ Monday morning work for you instead?",
          "en": "Complete: ___ Monday morning work for you instead?"
         },
         "a": [
          "Would"
         ],
         "why": {
          "ar": "Would … work for you هي الصيغة.",
          "en": "Would … work for you is the pattern."
         }
        }
       ]
      },
      {
       "id": "e34",
       "mins": 13,
       "title": {
        "ar": "مشكلة في التواصل: أعيد وأتأكد",
        "en": "When communication breaks: repeating and checking"
       },
       "goal": {
        "ar": "تطلب التكرار، تتأكد من الفهم، وتتعامل مع مكالمة أو إيميل مش واضح.",
        "en": "Ask for repetition, check understanding, and handle a call or email that is not clear."
       },
       "blocks": [
        {
         "t": "p",
         "en": "When you do not catch something, say so early: Sorry, could you repeat that? Could you speak a little more slowly, please? The line is very bad. This is normal in work calls and nobody thinks less of you.",
         "ar": "لما ممسكش حاجة، قولها بدري: Sorry, could you repeat that? Could you speak a little more slowly, please? The line is very bad. ده عادي في مكالمات الشغل ومحدش بيقلل منك."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "Sorry, could you repeat that?",
           "ar": "آسف، ممكن تعيد؟"
          },
          {
           "en": "Could you say the number again, please?",
           "ar": "ممكن تقول الرقم تاني، لو سمحت؟"
          },
          {
           "en": "So the meeting is at ten, not eleven. Is that right?",
           "ar": "يعني الاجتماع عشرة مش حداشر. صح؟"
          },
          {
           "en": "I'll send you an email to confirm the details.",
           "ar": "هبعتلك إيميل أأكد فيه التفاصيل."
          }
         ]
        },
        {
         "t": "note",
         "en": "To check understanding, repeat back what you heard as a question: So you need it by Thursday? Then the other person can correct you. This one habit prevents most work mistakes.",
         "ar": "عشان تتأكد من الفهم، كرر اللي سمعته في صيغة سؤال: So you need it by Thursday? وبكده الطرف التاني يقدر يصححك. العادة الواحدة دي بتمنع معظم غلطات الشغل."
        },
        {
         "t": "words",
         "items": [
          [
           "repeat",
           "يعيد"
          ],
          [
           "slowly",
           "ببطء"
          ],
          [
           "bad line",
           "خط سيئ"
          ],
          [
           "right",
           "صح"
          ],
          [
           "exactly",
           "بالظبط"
          ],
          [
           "clear",
           "واضح"
          ],
          [
           "misunderstand",
           "يفهم غلط"
          ],
          [
           "check",
           "يتأكد"
          ],
          [
           "details",
           "تفاصيل"
          ],
          [
           "by Thursday",
           "قبل الخميس"
          ],
          [
           "I'll confirm",
           "هأكد"
          ],
          [
           "understood",
           "فهمت"
          ]
         ]
        },
        {
         "t": "p",
         "en": "For an unclear email, reply with a short list: Just to confirm: (1) delivery on Sunday, (2) two boxes, (3) payment on delivery. A numbered list removes almost all doubt.",
         "ar": "لإيميل مش واضح، رد بقائمة قصيرة: Just to confirm: (1) delivery on Sunday، (2) two boxes، (3) payment on delivery. القائمة المرقمة بتشيل معظم الشك."
        },
        {
         "t": "ex",
         "title": {
          "ar": "إيميل تأكيد",
          "en": "A confirmation email"
         },
         "lines": [
          {
           "en": "Just to confirm what we agreed on the phone:",
           "ar": "عشان أأكد اللي اتفقنا عليه على التليفون:"
          },
          {
           "en": "1. The visit is on Tuesday at eleven.",
           "ar": "١. الزيارة التلات الساعة حداشر."
          },
          {
           "en": "2. Two people will come from the centre.",
           "ar": "٢. اتنين هيجوا من المركز."
          },
          {
           "en": "Please reply to confirm.",
           "ar": "ردّد للتأكيد، لو سمحت."
          }
         ]
        },
        {
         "t": "note",
         "en": "If a message is angry or confusing, do not answer it in the same tone. Thank them for the message, say what you understood, and ask one question. That is how a complaint turns into a task.",
         "ar": "لو الرسالة غاضبة أو مش واضحة، متردش بنفس النبرة. اشكرهم على الرسالة، قول اللي فهمته، واسأل سؤال واحد. كده الشكوى بتتحول لمهمة."
        },
        {
         "t": "p",
         "en": "repeat again says the same thing twice; repeat already means again. And I don't understand you sounds like a judgement of the person. I don't understand or Sorry, could you say that again puts the problem on the line, where it belongs.",
         "ar": "repeat again بتقول نفس الحاجة مرتين؛ وrepeat أصلًا معناها تاني. وI don't understand you بتسمع كأنها حكم على الشخص. أما I don't understand أو Sorry, could you say that again فبيحطوا المشكلة على الخط، وده مكانها."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "Sorry, could you ___ that?",
          "en": "Sorry, could you ___ that?"
         },
         "opts": [
          "repeat",
          "repeating",
          "to repeat",
          "repeats"
         ],
         "a": 0,
         "why": {
          "ar": "could you + مصدر.",
          "en": "could you + plain verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Could you speak more ___, please?",
          "en": "Could you speak more ___, please?"
         },
         "opts": [
          "slow",
          "slowly",
          "slowness",
          "slower"
         ],
         "a": 1,
         "why": {
          "ar": "الظرف بيوصف الفعل: slowly.",
          "en": "The adverb describes the verb: slowly."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "So the meeting is at ten, ___ eleven?",
          "en": "So the meeting is at ten, ___ eleven?"
         },
         "opts": [
          "no",
          "not",
          "isn't",
          "don't"
         ],
         "a": 1,
         "why": {
          "ar": "not eleven = مش حداشر.",
          "en": "not eleven corrects the number."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Please ___ to confirm.",
          "en": "Please ___ to confirm."
         },
         "opts": [
          "reply",
          "replies",
          "replying",
          "replied"
         ],
         "a": 0,
         "why": {
          "ar": "Please + مصدر.",
          "en": "Please + plain verb."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Just to ___, the visit is on Tuesday. (أأكد)",
          "en": "Complete: Just to ___, the visit is on Tuesday."
         },
         "a": [
          "confirm"
         ],
         "why": {
          "ar": "just to confirm.",
          "en": "just to confirm."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I don't ___ what you mean. (أفهم)",
          "en": "Complete: I don't ___ what you mean."
         },
         "a": [
          "understand"
         ],
         "why": {
          "ar": "don't + مصدر.",
          "en": "don't + plain verb."
         }
        }
       ]
      }
     ]
    },
    {
     "id": "e-u9",
     "title": {
      "ar": "الوحدة 9 — الماضي والحكاية",
      "en": "Unit 9 — The past and telling a story"
     },
     "lessons": [
      {
       "id": "e35",
       "mins": 13,
       "title": {
        "ar": "أمس عملت: الماضي المنتظم",
        "en": "Yesterday I worked: the regular past"
       },
       "goal": {
        "ar": "تحكي عن حاجة حصلت أمس بالأفعال المنتظمة، وتنطق -ed صح.",
        "en": "Talk about what happened yesterday with regular verbs, and pronounce -ed correctly."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Regular past verbs add -ed: work - worked, call - called, finish - finished. The form is the same for every person: I worked, she worked, they worked. Nothing changes with he or she.",
         "ar": "الأفعال المنتظمة بتاخد ed: work - worked، call - called، finish - finished. والصيغة واحدة مع كل الضمائر: I worked، she worked، they worked. مفيش تغيير مع he أو she."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I worked until six yesterday.",
           "ar": "اشتغلت لحد ستة امبارح."
          },
          {
           "en": "She called the customer in the morning.",
           "ar": "اتصلت بالعميل الصبح."
          },
          {
           "en": "We finished the report at five.",
           "ar": "خلصنا التقرير خمسة."
          },
          {
           "en": "They arrived late.",
           "ar": "وصلوا متأخرين."
          }
         ]
        },
        {
         "t": "tbl",
         "head": [
          "Ending",
          "Rule",
          "Example"
         ],
         "rows": [
          [
           "most verbs",
           "add -ed",
           "work - worked"
          ],
          [
           "ends in e",
           "add -d",
           "arrive - arrived"
          ],
          [
           "consonant + y",
           "y becomes ied",
           "study - studied"
          ],
          [
           "short verb, one vowel",
           "double the consonant",
           "stop - stopped"
          ]
         ]
        },
        {
         "t": "note",
         "en": "Pronunciation has three sounds: worked ends with /t/, called ends with /d/, wanted ends with /ɪd/. Only verbs ending in t or d say the extra syllable: wanted, needed, started.",
         "ar": "النطق فيه تلات أصوات: worked بتخلص بـ /t/، called بـ /d/، wanted بـ /ɪd/. الأفعال اللي بتخلص بـ t أو d بس هي اللي بتاخد مقطع زيادة: wanted، needed، started."
        },
        {
         "t": "words",
         "items": [
          [
           "worked",
           "اشتغل"
          ],
          [
           "called",
           "اتصل"
          ],
          [
           "finished",
           "خلّص"
          ],
          [
           "arrived",
           "وصل"
          ],
          [
           "started",
           "بدأ"
          ],
          [
           "stopped",
           "وقف"
          ],
          [
           "studied",
           "درس"
          ],
          [
           "helped",
           "ساعد"
          ],
          [
           "yesterday",
           "امبارح"
          ],
          [
           "last week",
           "الأسبوع اللي فات"
          ],
          [
           "until",
           "لحد"
          ],
          [
           "morning",
           "الصبح"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Time markers put the sentence in the past: yesterday, last week, two days ago, in December. Use them and the listener knows immediately. ago comes after the time: two days ago, not ago two days.",
         "ar": "علامات الزمن بتحط الجملة في الماضي: yesterday، last week، two days ago، in December. استخدمها والمستمع يفهم على طول. وago بتيجي بعد الوقت: two days ago، مش ago two days."
        },
        {
         "t": "ex",
         "title": {
          "ar": "أسبوعي",
          "en": "My week"
         },
         "lines": [
          {
           "en": "On Sunday I started a new job.",
           "ar": "يوم الأحد بدأت شغل جديد."
          },
          {
           "en": "On Monday I met the team and asked a lot of questions.",
           "ar": "يوم الاتنين قابلت الفريق وسألت أسئلة كتير."
          },
          {
           "en": "On Tuesday I finished my first task.",
           "ar": "يوم التلات خلصت أول مهمة."
          },
          {
           "en": "Yesterday I stayed at home because I was tired.",
           "ar": "امبارح قعدت في البيت عشان كنت تعبان."
          }
         ]
        },
        {
         "t": "note",
         "en": "Questions and negatives use did + plain verb: Did you work yesterday? I didn't work. The -ed moves onto did, so the main verb loses it. Saying did you worked is the most common mistake in this tense.",
         "ar": "السؤال والنفي بـ did + مصدر: Did you work yesterday? I didn't work. الـ ed بتتنقل على did، والفعل الأساسي بيرجع مصدر. قول did you worked هو أشهر غلط في الزمن ده."
        },
        {
         "t": "p",
         "en": "Once did appears, the main verb goes back to its plain form: Did you work? I didn't work. Did you worked and I didn't worked are the two mistakes that follow every student into the exam.",
         "ar": "أول ما did تظهر، الفعل الأساسي بيرجع مصدر: Did you work? I didn't work. وDid you worked وI didn't worked هما الغلطتين اللي بيتبعوا كل طالب لحد الامتحان."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "I ___ until six yesterday.",
          "en": "I ___ until six yesterday."
         },
         "opts": [
          "work",
          "worked",
          "working",
          "works"
         ],
         "a": 1,
         "why": {
          "ar": "امبارح ← ماضي.",
          "en": "Yesterday needs the past."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "She ___ the report at five.",
          "en": "She ___ the report at five."
         },
         "opts": [
          "finish",
          "finishes",
          "finished",
          "finishing"
         ],
         "a": 2,
         "why": {
          "ar": "حدث وانتهى ← ماضي.",
          "en": "It happened and ended, so past."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ you work yesterday?",
          "en": "___ you work yesterday?"
         },
         "opts": [
          "Did",
          "Do",
          "Were",
          "Are"
         ],
         "a": 0,
         "why": {
          "ar": "سؤال ماضي بـ Did + مصدر.",
          "en": "Past questions use Did + plain verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "He ___ arrive on time.",
          "en": "He ___ arrive on time."
         },
         "opts": [
          "didn't",
          "doesn't",
          "don't",
          "wasn't"
         ],
         "a": 0,
         "why": {
          "ar": "نفي ماضي بـ didn't + مصدر.",
          "en": "Past negative is didn't + plain verb."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I ___ (study) English last year.",
          "en": "Complete: I ___ (study) English last year."
         },
         "a": [
          "studied"
         ],
         "why": {
          "ar": "y بتتحول لـ ied.",
          "en": "y becomes ied."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: We ___ (stop) at nine.",
          "en": "Complete: We ___ (stop) at nine."
         },
         "a": [
          "stopped"
         ],
         "why": {
          "ar": "الحرف الساكن بيتضاعف.",
          "en": "The consonant doubles."
         }
        }
       ]
      },
      {
       "id": "e36",
       "mins": 13,
       "title": {
        "ar": "الأفعال الشاذة: went, saw, had",
        "en": "Irregular verbs: went, saw, had"
       },
       "goal": {
        "ar": "تستخدم أشهر ٢٠ فعل شاذ في الماضي من غير تفكير.",
        "en": "Use the twenty most common irregular past forms without stopping to think."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Some verbs do not take -ed. Their past form is a different word: go - went, see - saw, have - had, make - made, take - took, give - gave, get - got, come - came, say - said, find - found.",
         "ar": "في أفعال مش بتاخد ed. صيغة الماضي كلمة تانية: go - went، see - saw، have - had، make - made، take - took، give - gave، get - got، come - came، say - said، find - found."
        },
        {
         "t": "tbl",
         "head": [
          "Base",
          "Past",
          "Example"
         ],
         "rows": [
          [
           "go",
           "went",
           "I went to Cairo."
          ],
          [
           "see",
           "saw",
           "I saw the manager."
          ],
          [
           "have",
           "had",
           "We had a meeting."
          ],
          [
           "make",
           "made",
           "She made a mistake."
          ],
          [
           "take",
           "took",
           "He took the file."
          ],
          [
           "give",
           "gave",
           "They gave me a form."
          ],
          [
           "get",
           "got",
           "I got your email."
          ],
          [
           "come",
           "came",
           "She came late."
          ],
          [
           "say",
           "said",
           "He said no."
          ],
          [
           "find",
           "found",
           "We found the error."
          ]
         ]
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I went to the workshop at eight.",
           "ar": "رحت الورشة تمانية."
          },
          {
           "en": "We had a short meeting.",
           "ar": "كان عندنا اجتماع قصير."
          },
          {
           "en": "She made the coffee and I took the notes.",
           "ar": "هي عملت القهوة وأنا كتبت الملاحظات."
          },
          {
           "en": "I found the problem in the report.",
           "ar": "لقيت المشكلة في التقرير."
          }
         ]
        },
        {
         "t": "note",
         "en": "The negative and the question still use did + base form: I didn't go, Did you see him? Not I didn't went. The past form only appears in a positive sentence.",
         "ar": "النفي والسؤال برضه بـ did + المصدر: I didn't go، Did you see him? مش I didn't went. صيغة الماضي بتظهر في الجملة المثبتة بس."
        },
        {
         "t": "words",
         "items": [
          [
           "went",
           "راح"
          ],
          [
           "saw",
           "شاف"
          ],
          [
           "had",
           "كان عنده"
          ],
          [
           "made",
           "عمل"
          ],
          [
           "took",
           "خد"
          ],
          [
           "gave",
           "أدى"
          ],
          [
           "got",
           "خد / وصل"
          ],
          [
           "came",
           "جه"
          ],
          [
           "said",
           "قال"
          ],
          [
           "found",
           "لقى"
          ],
          [
           "bought",
           "اشترى"
          ],
          [
           "wrote",
           "كتب"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Learn irregular verbs in pairs, not lists: I go to work / I went to work. A verb inside a sentence you will actually say stays longer than a verb in a column.",
         "ar": "اتعلم الأفعال الشاذة في جُمل مش قوايم: I go to work / I went to work. الفعل جوّا جملة هتقولها فعلًا بيثبت أكتر من فعل في عمود."
        },
        {
         "t": "ex",
         "title": {
          "ar": "حكاية يوم",
          "en": "One day"
         },
         "lines": [
          {
           "en": "I got up at six and went to the centre.",
           "ar": "قمت ستة ورحت المركز."
          },
          {
           "en": "I met the supervisor and he gave me the schedule.",
           "ar": "قابلت المشرف وأداني الجدول."
          },
          {
           "en": "At lunch I bought a sandwich and read the news.",
           "ar": "وقت الغدا اشتريت ساندوتش وقريت الأخبار."
          },
          {
           "en": "I came home at seven and wrote my report.",
           "ar": "رجعت البيت سبعة وكتبت تقريري."
          }
         ]
        },
        {
         "t": "note",
         "en": "bought, brought, caught, taught all end in -aught or -ought and all rhyme with thought. Grouping them by sound is faster than memorising them one by one.",
         "ar": "bought وbrought وcaught وtaught كلهم بيخلصوا بـ aught أو ought وبيتنطقوا زي thought. تجميعهم بالصوت أسرع من حفظهم واحد واحد."
        },
        {
         "t": "p",
         "en": "The past form belongs in positive sentences only. With did, the verb is plain even when the sentence is about yesterday: I didn't go, Did she see him? I didn't went is wrong no matter how natural it feels.",
         "ar": "صيغة الماضي مكانها الجملة المثبتة بس. مع did الفعل مصدر حتى لو الجملة عن امبارح: I didn't go، Did she see him? وI didn't went غلط مهما حسيت إنها طبيعية."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "I ___ to the workshop at eight.",
          "en": "I ___ to the workshop at eight."
         },
         "opts": [
          "go",
          "went",
          "gone",
          "going"
         ],
         "a": 1,
         "why": {
          "ar": "go ← went.",
          "en": "go becomes went."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "We ___ a meeting yesterday.",
          "en": "We ___ a meeting yesterday."
         },
         "opts": [
          "have",
          "has",
          "had",
          "having"
         ],
         "a": 2,
         "why": {
          "ar": "have ← had.",
          "en": "have becomes had."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I ___ go to the meeting.",
          "en": "I ___ go to the meeting."
         },
         "opts": [
          "didn't",
          "don't",
          "wasn't",
          "haven't"
         ],
         "a": 0,
         "why": {
          "ar": "نفي ماضي + مصدر.",
          "en": "Past negative plus the base verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "She ___ me the file this morning.",
          "en": "She ___ me the file this morning."
         },
         "opts": [
          "give",
          "gave",
          "given",
          "gives"
         ],
         "a": 1,
         "why": {
          "ar": "give ← gave.",
          "en": "give becomes gave."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I ___ (see) the manager at nine.",
          "en": "Complete: I ___ (see) the manager at nine."
         },
         "a": [
          "saw"
         ],
         "why": {
          "ar": "see ← saw.",
          "en": "see becomes saw."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: He ___ (not / say) anything.",
          "en": "Complete: He ___ (not / say) anything."
         },
         "a": [
          "didn't say"
         ],
         "why": {
          "ar": "didn't + المصدر say.",
          "en": "didn't + the base form say."
         }
        }
       ]
      },
      {
       "id": "e37",
       "mins": 12,
       "title": {
        "ar": "was وwere: كنت فين",
        "en": "was and were: where I was"
       },
       "goal": {
        "ar": "تحكي عن حالة أو مكان في الماضي بـ was/were، وتنفيها وتسأل بيها.",
        "en": "Talk about a past state or place with was/were, and use it in negatives and questions."
       },
       "blocks": [
        {
         "t": "p",
         "en": "be in the past is was for I, he, she, it and were for you, we, they: I was at home. They were late. Use was/were for states and places, not for actions: I was tired, not I was work.",
         "ar": "be في الماضي was مع I وhe وshe وit، وwere مع you وwe وthey: I was at home، They were late. استخدم was/were للحالة والمكان مش للأفعال: I was tired، مش I was work."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I was at the centre until four.",
           "ar": "كنت في المركز لحد أربعة."
          },
          {
           "en": "The meeting was very long.",
           "ar": "الاجتماع كان طويل جدًا."
          },
          {
           "en": "We were in Cairo last week.",
           "ar": "كنا في القاهرة الأسبوع اللي فات."
          },
          {
           "en": "There were twenty students in the room.",
           "ar": "كان في عشرين طالب في القاعة."
          }
         ]
        },
        {
         "t": "note",
         "en": "Negative: wasn't / weren't. Question: Was she there? Were you at work? No did, because be makes its own question.",
         "ar": "النفي: wasn't / weren't. والسؤال: Was she there? Were you at work? مفيش did، لأن be بتعمل سؤالها بنفسها."
        },
        {
         "t": "words",
         "items": [
          [
           "was",
           "كان"
          ],
          [
           "were",
           "كانوا"
          ],
          [
           "wasn't",
           "مكانش"
          ],
          [
           "weren't",
           "مكانوش"
          ],
          [
           "there was",
           "كان في"
          ],
          [
           "there were",
           "كان في (جمع)"
          ],
          [
           "last night",
           "امبارح بالليل"
          ],
          [
           "ago",
           "من كذا"
          ],
          [
           "yesterday",
           "امبارح"
          ],
          [
           "absent",
           "غايب"
          ],
          [
           "tired",
           "تعبان"
          ],
          [
           "busy",
           "مشغول"
          ]
         ]
        },
        {
         "t": "p",
         "en": "was/were + -ing describes something in progress at a past moment: At eight I was driving to work. This is the past continuous, and it is the tense for the background of a story.",
         "ar": "was/were + ing بتوصف حاجة كانت شغالة في لحظة في الماضي: At eight I was driving to work. ده الماضي المستمر، وهو زمن خلفية الحكاية."
        },
        {
         "t": "ex",
         "title": {
          "ar": "خلفية الحدث",
          "en": "Background"
         },
         "lines": [
          {
           "en": "At nine I was checking the orders.",
           "ar": "تسعة كنت براجع الطلبات."
          },
          {
           "en": "She was writing the report when I called.",
           "ar": "كانت بتكتب التقرير لما اتصلت."
          },
          {
           "en": "They were waiting outside.",
           "ar": "كانوا مستنيين برّه."
          },
          {
           "en": "It was raining, so we stayed inside.",
           "ar": "كانت بتمطر، فقعدنا جوّا."
          }
         ]
        },
        {
         "t": "note",
         "en": "Compare: I worked yesterday (finished action) and I was working at nine (in progress). Both are past, but one is a point and the other is a stretch of time.",
         "ar": "قارن: I worked yesterday (فعل خلص) وI was working at nine (شغال في اللحظة). الاتنين ماضي، بس واحد نقطة والتاني فترة."
        },
        {
         "t": "p",
         "en": "was goes with I, he, she, it; were goes with you, we, they. In a question the two swap places with the subject: Were you at work? Was she there? There were twenty people, because the number decides, not the word there.",
         "ar": "was مع I وhe وshe وit؛ وwere مع you وwe وthey. وفي السؤال بيتبدلوا مكانهم مع الفاعل: Were you at work? Was she there? وThere were twenty people، لأن العدد هو اللي بيحدد مش كلمة there."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "I ___ at the centre until four.",
          "en": "I ___ at the centre until four."
         },
         "opts": [
          "was",
          "were",
          "am",
          "did"
         ],
         "a": 0,
         "why": {
          "ar": "I ← was.",
          "en": "I takes was."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "They ___ late yesterday.",
          "en": "They ___ late yesterday."
         },
         "opts": [
          "was",
          "were",
          "are",
          "did"
         ],
         "a": 1,
         "why": {
          "ar": "they ← were.",
          "en": "they takes were."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ you at work on Sunday?",
          "en": "___ you at work on Sunday?"
         },
         "opts": [
          "Was",
          "Were",
          "Did",
          "Are"
         ],
         "a": 1,
         "why": {
          "ar": "you ← Were في السؤال.",
          "en": "you takes Were in questions."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "There ___ twenty students in the room.",
          "en": "There ___ twenty students in the room."
         },
         "opts": [
          "was",
          "were",
          "is",
          "are"
         ],
         "a": 1,
         "why": {
          "ar": "students جمع ← were.",
          "en": "students is plural, so were."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: She ___ (not / be) at her desk.",
          "en": "Complete: She ___ (not / be) at her desk."
         },
         "a": [
          "wasn't",
          "was not"
         ],
         "why": {
          "ar": "she ← wasn't.",
          "en": "she takes wasn't."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: At nine I ___ (check) the orders. (كنت براجع)",
          "en": "Complete: At nine I ___ (check) the orders."
         },
         "a": [
          "was checking"
         ],
         "why": {
          "ar": "كان شغال في اللحظة ← was + ing.",
          "en": "In progress then means was + -ing."
         }
        }
       ]
      },
      {
       "id": "e38",
       "mins": 13,
       "title": {
        "ar": "while وwhen: حاجتين في نفس الوقت",
        "en": "while and when: two things at once"
       },
       "goal": {
        "ar": "تربط حدثين في الماضي: واحد كان شغال وواحد قطعه.",
        "en": "Join two past events: one in progress, one that interrupted it."
       },
       "blocks": [
        {
         "t": "p",
         "en": "The pattern is: I was doing something when something happened. The long action takes was/were + -ing, the short interrupting action takes the past simple: I was checking the orders when the phone rang.",
         "ar": "النمط: I was doing something when something happened. الفعل الطويل بـ was/were + ing، والفعل القصير اللي قطعه بالماضي البسيط: I was checking the orders when the phone rang."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I was checking the orders when the phone rang.",
           "ar": "كنت براجع الطلبات لما التليفون رن."
          },
          {
           "en": "While she was writing the report, the power went off.",
           "ar": "وهي بتكتب التقرير، الكهربا قطعت."
          },
          {
           "en": "We were waiting outside when the manager arrived.",
           "ar": "كنا مستنيين برّه لما المدير وصل."
          },
          {
           "en": "He was driving when I called him.",
           "ar": "كان بيسوق لما اتصلت بيه."
          }
         ]
        },
        {
         "t": "note",
         "en": "while is followed by the long action: while I was working. when is followed by the short one: when the phone rang. If both actions are long, use while for both: While I was cooking, she was cleaning.",
         "ar": "while بييجي بعدها الفعل الطويل: while I was working. وwhen بعدها الفعل القصير: when the phone rang. ولو الفعلين طوال، استخدم while للاتنين: While I was cooking, she was cleaning."
        },
        {
         "t": "words",
         "items": [
          [
           "while",
           "بينما"
          ],
          [
           "when",
           "لما"
          ],
          [
           "ring",
           "يرن"
          ],
          [
           "arrive",
           "يوصل"
          ],
          [
           "interrupt",
           "يقاطع"
          ],
          [
           "power cut",
           "قطعة كهربا"
          ],
          [
           "suddenly",
           "فجأة"
          ],
          [
           "at that moment",
           "في اللحظة دي"
          ],
          [
           "outside",
           "برّه"
          ],
          [
           "drive",
           "يسوق"
          ],
          [
           "wait",
           "يستنى"
          ],
          [
           "happen",
           "يحصل"
          ]
         ]
        },
        {
         "t": "p",
         "en": "A story needs order words: first, then, after that, suddenly, in the end. They tell the listener where each sentence sits in time, and without them a list of past verbs is hard to follow.",
         "ar": "الحكاية محتاجة كلمات ترتيب: first، then، after that، suddenly، in the end. هي اللي بتقول للمستمع كل جملة فين في الزمن، ومن غيرها قائمة أفعال ماضي بتبقى صعب تتابعها."
        },
        {
         "t": "ex",
         "title": {
          "ar": "حكاية",
          "en": "A story"
         },
         "lines": [
          {
           "en": "First I opened the workshop at seven.",
           "ar": "الأول فتحت الورشة سبعة."
          },
          {
           "en": "Then I checked the machines.",
           "ar": "بعدها كشفت على الماكينات."
          },
          {
           "en": "While I was checking the second machine, I found a broken cable.",
           "ar": "وأنا بكشف على الماكينة التانية، لقيت كابل مقطوع."
          },
          {
           "en": "After that I called the supervisor and we fixed it together.",
           "ar": "بعد كده اتصلت بالمشرف وصلحناها مع بعض."
          }
         ]
        },
        {
         "t": "note",
         "en": "When the interrupting verb is also long, both can be past continuous, and the sentence describes two parallel actions. When both are short and finished, both are past simple: I opened the door and he came in.",
         "ar": "لما الفعل اللي بيقطع يكون هو كمان طويل، الاتنين يبقوا ماضي مستمر، والجملة بتوصف حاجتين بالتوازي. ولما الاتنين قصيرين وخلصوا، الاتنين ماضي بسيط: I opened the door and he came in."
        },
        {
         "t": "p",
         "en": "If both actions are short, both take the past simple: I opened the door and he came in. The continuous is only for the action that was already running when the other one happened, so it needs a longer action to justify it.",
         "ar": "لو الفعلين قصيرين، الاتنين ماضي بسيط: I opened the door and he came in. والمستمر للفعل اللي كان شغال أصلًا لما التاني حصل، فمحتاج فعل أطول يبرره."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "I was checking the orders ___ the phone rang.",
          "en": "I was checking the orders ___ the phone rang."
         },
         "opts": [
          "when",
          "while",
          "during",
          "then"
         ],
         "a": 0,
         "why": {
          "ar": "الحدث القصير بعد when.",
          "en": "The short event follows when."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ she was writing, the power went off.",
          "en": "___ she was writing, the power went off."
         },
         "opts": [
          "When",
          "While",
          "Then",
          "After"
         ],
         "a": 1,
         "why": {
          "ar": "الفعل الطويل بعد while.",
          "en": "The long action follows while."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "We were waiting when the manager ___.",
          "en": "We were waiting when the manager ___."
         },
         "opts": [
          "arrive",
          "arrives",
          "arrived",
          "was arriving"
         ],
         "a": 2,
         "why": {
          "ar": "حدث قصير ← ماضي بسيط.",
          "en": "The short event is past simple."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "He ___ driving when I called.",
          "en": "He ___ driving when I called."
         },
         "opts": [
          "was",
          "were",
          "is",
          "did"
         ],
         "a": 0,
         "why": {
          "ar": "he ← was.",
          "en": "he takes was."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: While I ___ (work), she called.",
          "en": "Complete: While I ___ (work), she called."
         },
         "a": [
          "was working"
         ],
         "why": {
          "ar": "while + ماضي مستمر.",
          "en": "while takes the past continuous."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: ___ that, we went home. (بعد كده)",
          "en": "Complete: ___ that, we went home."
         },
         "a": [
          "After"
         ],
         "why": {
          "ar": "After that = بعد كده.",
          "en": "After that orders the events."
         }
        }
       ]
      },
      {
       "id": "e39",
       "mins": 13,
       "title": {
        "ar": "بقالي مدة: for وsince وago",
        "en": "for, since and ago: how long"
       },
       "goal": {
        "ar": "تقول حاجة بدأت إمتى واستمرت قد إيه من غير ما تلخبط بين for وsince وago.",
        "en": "Say when something started and how long it has lasted, without confusing for, since and ago."
       },
       "blocks": [
        {
         "t": "p",
         "en": "for + a length of time: for three years, for two months. since + the point it started: since 2020, since Sunday. ago + how far back from now: three years ago. The first two look forward to now, ago looks back.",
         "ar": "for + مدة: for three years، for two months. وsince + نقطة البداية: since 2020، since Sunday. وago + قد إيه من دلوقتي: three years ago. الاتنين الأولانيين بيوصلوا لحد دلوقتي، وago بترجع لورا."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I have worked here for three years.",
           "ar": "اشتغلت هنا تلات سنين."
          },
          {
           "en": "I have worked here since 2023.",
           "ar": "بشتغل هنا من 2023."
          },
          {
           "en": "I started here three years ago.",
           "ar": "بدأت هنا من تلات سنين."
          },
          {
           "en": "She has been in Cairo for two weeks.",
           "ar": "هي في القاهرة من أسبوعين."
          }
         ]
        },
        {
         "t": "note",
         "en": "The first two sentences use the present perfect (have worked) because the situation continues now. The sentence with ago uses the past simple because it only says when it began.",
         "ar": "الجملتين الأولانيين فيهم present perfect (have worked) لأن الحالة مستمرة دلوقتي. والجملة اللي فيها ago ماضي بسيط لأنها بتقول بس بدأت إمتى."
        },
        {
         "t": "words",
         "items": [
          [
           "for",
           "لمدة"
          ],
          [
           "since",
           "من"
          ],
          [
           "ago",
           "قبل"
          ],
          [
           "years",
           "سنين"
          ],
          [
           "months",
           "شهور"
          ],
          [
           "weeks",
           "أسابيع"
          ],
          [
           "started",
           "بدأت"
          ],
          [
           "began",
           "بدأ"
          ],
          [
           "until now",
           "لحد دلوقتي"
          ],
          [
           "experience",
           "خبرة"
          ],
          [
           "recently",
           "حديثًا"
          ],
          [
           "already",
           "بالفعل"
          ]
         ]
        },
        {
         "t": "p",
         "en": "How long questions: How long have you worked here? How long did you stay in Alexandria? The first asks about a situation that continues, the second about one that is finished.",
         "ar": "أسئلة المدة: How long have you worked here? How long did you stay in Alexandria? الأول بيسأل عن حاجة مستمرة، والتاني عن حاجة خلصت."
        },
        {
         "t": "ex",
         "title": {
          "ar": "في المقابلة",
          "en": "In an interview"
         },
         "lines": [
          {
           "en": "How long have you worked in this field?",
           "ar": "بقالك قد إيه بتشتغل في المجال ده؟"
          },
          {
           "en": "For four years. I started in 2022.",
           "ar": "أربع سنين. بدأت في 2022."
          },
          {
           "en": "And how long did you stay in your last job?",
           "ar": "وقعدت قد إيه في شغلك اللي فات؟"
          },
          {
           "en": "Two years and a half.",
           "ar": "سنتين ونص."
          }
         ]
        },
        {
         "t": "note",
         "en": "Never use since with a length: since three years is wrong. since takes a starting point, for takes a length. This one mistake is very common and very visible.",
         "ar": "متستخدمش since مع مدة: since three years غلط. since بتاخد نقطة بداية، وfor بتاخد مدة. الغلطة دي شائعة وواضحة جدًا."
        },
        {
         "t": "p",
         "en": "since with a length is the mistake that marks a learner instantly: since three years, since two months. since needs a starting point (since 2023), for needs a length (for three years). If you can count the time, it is for.",
         "ar": "since مع مدة هي الغلطة اللي بتفضح المتعلم على طول: since three years، since two months. since محتاجة نقطة بداية (since 2023)، وfor محتاجة مدة (for three years). ولو تقدر تعد الوقت، فدي for."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "I have worked here ___ three years.",
          "en": "I have worked here ___ three years."
         },
         "opts": [
          "since",
          "for",
          "ago",
          "from"
         ],
         "a": 1,
         "why": {
          "ar": "مدة ← for.",
          "en": "A length takes for."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I have worked here ___ 2023.",
          "en": "I have worked here ___ 2023."
         },
         "opts": [
          "for",
          "since",
          "ago",
          "in"
         ],
         "a": 1,
         "why": {
          "ar": "نقطة بداية ← since.",
          "en": "A starting point takes since."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I started here three years ___.",
          "en": "I started here three years ___."
         },
         "opts": [
          "ago",
          "since",
          "for",
          "before"
         ],
         "a": 0,
         "why": {
          "ar": "ago بعد المدة.",
          "en": "ago follows the length."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "How long ___ you worked here?",
          "en": "How long ___ you worked here?"
         },
         "opts": [
          "have",
          "has",
          "did",
          "are"
         ],
         "a": 0,
         "why": {
          "ar": "you ← have.",
          "en": "you takes have."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: She has been in Cairo ___ two weeks.",
          "en": "Complete: She has been in Cairo ___ two weeks."
         },
         "a": [
          "for"
         ],
         "why": {
          "ar": "مدة ← for.",
          "en": "A length takes for."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I left school two years ___.",
          "en": "Complete: I left school two years ___."
         },
         "a": [
          "ago"
         ],
         "why": {
          "ar": "ماضي بسيط + ago.",
          "en": "Past simple with ago."
         }
        }
       ]
      },
      {
       "id": "e40",
       "mins": 13,
       "title": {
        "ar": "احكيلي عن مرة: قصة شغل",
        "en": "Tell me about a time: a work story"
       },
       "goal": {
        "ar": "تحكي قصة شغل من ست جُمل بترتيب واضح، وتربطها بالدرس اللي اتعلمته.",
        "en": "Tell a work story in six sentences in clear order, and link it to what you learned."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Interviewers ask Tell me about a time when… and they want a small story, not an opinion. The shape is: situation, what I did, result, what I learned. Four steps, one or two sentences each.",
         "ar": "في المقابلات بيسألوا Tell me about a time when… وعايزين حكاية صغيرة مش رأي. الشكل: الموقف، اللي عملته، النتيجة، اللي اتعلمته. أربع خطوات، جملة أو اتنين لكل واحدة."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "Last year I worked in a small workshop.",
           "ar": "السنة اللي فاتت اشتغلت في ورشة صغيرة."
          },
          {
           "en": "One morning two machines stopped at the same time.",
           "ar": "صباح يوم، ماكينتين وقفوا في نفس الوقت."
          },
          {
           "en": "I checked the cables first, then I called the technician.",
           "ar": "كشفت على الكابلات الأول، وبعدها اتصلت بالفني."
          },
          {
           "en": "We fixed one machine in an hour and the other by noon.",
           "ar": "صلحنا ماكينة في ساعة والتانية قبل الضهر."
          },
          {
           "en": "I learned to check the simple things before calling for help.",
           "ar": "اتعلمت أكشف على الحاجات البسيطة قبل ما أطلب مساعدة."
          }
         ]
        },
        {
         "t": "note",
         "en": "Keep the verbs in the past simple and move forward. Do not jump back to explain background in the middle; put the background first, in one sentence, then tell the story in order.",
         "ar": "خلي الأفعال في الماضي البسيط وامشي لقدّام. متقفزش لورا تشرح الخلفية في النص؛ حط الخلفية الأول في جملة واحدة، وبعدها احكي بالترتيب."
        },
        {
         "t": "words",
         "items": [
          [
           "last year",
           "السنة اللي فاتت"
          ],
          [
           "one morning",
           "صباح يوم"
          ],
          [
           "at the same time",
           "في نفس الوقت"
          ],
          [
           "first",
           "الأول"
          ],
          [
           "then",
           "بعدها"
          ],
          [
           "finally",
           "في الآخر"
          ],
          [
           "result",
           "النتيجة"
          ],
          [
           "learned",
           "اتعلمت"
          ],
          [
           "problem",
           "مشكلة"
          ],
          [
           "solution",
           "حل"
          ],
          [
           "team",
           "فريق"
          ],
          [
           "customer",
           "عميل"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Useful connectors for a story: at first, so, because of that, in the end. They carry the logic, so the listener does not have to guess why one sentence follows another.",
         "ar": "روابط مفيدة للحكاية: at first، so، because of that، in the end. هي اللي بتحمل المنطق، فالمستمع مش محتاج يخمّن ليه جملة بعد جملة."
        },
        {
         "t": "ex",
         "title": {
          "ar": "قصة تانية",
          "en": "Another story"
         },
         "lines": [
          {
           "en": "At first the customer was angry because the order was late.",
           "ar": "في الأول العميل كان غضبان لأن الطلب اتأخر."
          },
          {
           "en": "I listened, checked the order number and found the mistake.",
           "ar": "سمعته، راجعت رقم الطلب، ولقيت الغلط."
          },
          {
           "en": "The address was wrong, so the driver went to the old building.",
           "ar": "العنوان كان غلط، فالسواق راح العمارة القديمة."
          },
          {
           "en": "In the end we delivered it the same day and he thanked me.",
           "ar": "في الآخر وصّلناها نفس اليوم وشكرني."
          }
         ]
        },
        {
         "t": "note",
         "en": "One story you can tell well is worth more than five you half remember. Prepare two: one about solving a problem and one about working with other people.",
         "ar": "حكاية واحدة تقدر تحكيها كويس أغلى من خمسة نص نص. جهّز اتنين: واحدة عن حل مشكلة وواحدة عن الشغل مع ناس تانيين."
        },
        {
         "t": "p",
         "en": "in the end means finally, after everything; at the end means at the last point of something (at the end of the street, at the end of the meeting). A story closes with in the end, and a place is at the end.",
         "ar": "in the end معناها في الآخر بعد كل حاجة؛ وat the end معناها عند آخر نقطة في حاجة (at the end of the street، at the end of the meeting). والحكاية بتتقفل بـ in the end، والمكان at the end."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "Last year I ___ in a small workshop.",
          "en": "Last year I ___ in a small workshop."
         },
         "opts": [
          "work",
          "worked",
          "working",
          "works"
         ],
         "a": 1,
         "why": {
          "ar": "last year ← ماضي.",
          "en": "Last year needs the past."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Two machines ___ at the same time.",
          "en": "Two machines ___ at the same time."
         },
         "opts": [
          "stop",
          "stopped",
          "stops",
          "stopping"
         ],
         "a": 1,
         "why": {
          "ar": "حدث في الماضي ← stopped.",
          "en": "A finished past event takes stopped."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "The address was wrong, ___ the driver went to the old building.",
          "en": "The address was wrong, ___ the driver went to the old building."
         },
         "opts": [
          "so",
          "but",
          "or",
          "because"
         ],
         "a": 0,
         "why": {
          "ar": "النتيجة بـ so.",
          "en": "so introduces the result."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I ___ to check the simple things first.",
          "en": "I ___ to check the simple things first."
         },
         "opts": [
          "learn",
          "learned",
          "learning",
          "learns"
         ],
         "a": 1,
         "why": {
          "ar": "الدرس اتعلمته في الماضي.",
          "en": "The lesson was learned in the past."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: ___ the end we delivered it the same day.",
          "en": "Complete: ___ the end we delivered it the same day."
         },
         "a": [
          "In"
         ],
         "why": {
          "ar": "In the end = في الآخر.",
          "en": "In the end closes a story."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I listened ___ checked the order number. (وبعدها)",
          "en": "Complete: I listened ___ checked the order number."
         },
         "a": [
          "and",
          "then"
         ],
         "why": {
          "ar": "ترتيب الحدثين بـ and أو then.",
          "en": "and or then links the two steps."
         }
        }
       ]
      }
     ]
    },
    {
     "id": "e-u10",
     "title": {
      "ar": "الوحدة 10 — الخطط والمستقبل",
      "en": "Unit 10 — Plans and the future"
     },
     "lessons": [
      {
       "id": "e41",
       "mins": 13,
       "title": {
        "ar": "هعمل إيه: going to للخطط",
        "en": "I'm going to: plans you have decided"
       },
       "goal": {
        "ar": "تتكلم عن خططك اللي قررتها، وتسأل حد عن خططه.",
        "en": "Talk about plans you have already decided, and ask someone about theirs."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Use be going to + verb for a plan you have already decided: I'm going to study tonight. She's going to visit her family. The decision is made before you speak.",
         "ar": "استخدم be going to + فعل للخطة اللي قررتها خلاص: I'm going to study tonight. She's going to visit her family. القرار اتاخد قبل ما تتكلم."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I'm going to finish the report tonight.",
           "ar": "هخلص التقرير النهاردة بالليل."
          },
          {
           "en": "We're going to open a new branch next year.",
           "ar": "هنفتح فرع جديد السنة الجاية."
          },
          {
           "en": "He's going to look for a new job.",
           "ar": "هيدور على شغل جديد."
          },
          {
           "en": "Are you going to come on Sunday?",
           "ar": "هتيجي الأحد؟"
          }
         ]
        },
        {
         "t": "note",
         "en": "be changes with the person: I'm going to, she's going to, they're going to. The going to part never changes, and the verb after it stays plain: going to study, not going to studying.",
         "ar": "be بتتغير مع الضمير: I'm going to، she's going to، they're going to. وgoing to ثابتة، والفعل بعدها مصدر: going to study، مش going to studying."
        },
        {
         "t": "words",
         "items": [
          [
           "going to",
           "هـ (نية)"
          ],
          [
           "plan",
           "خطة"
          ],
          [
           "tonight",
           "النهاردة بالليل"
          ],
          [
           "tomorrow",
           "بكرة"
          ],
          [
           "next week",
           "الأسبوع الجاي"
          ],
          [
           "next year",
           "السنة الجاية"
          ],
          [
           "soon",
           "قريب"
          ],
          [
           "later",
           "بعدين"
          ],
          [
           "decide",
           "يقرر"
          ],
          [
           "visit",
           "يزور"
          ],
          [
           "travel",
           "يسافر"
          ],
          [
           "study",
           "يدرس"
          ]
         ]
        },
        {
         "t": "p",
         "en": "In speech, going to often sounds like gonna: I'm gonna call him. In writing and in an interview, keep the full form: I'm going to call him. Knowing both helps you understand fast speech.",
         "ar": "في الكلام، going to بتتسمع gonna: I'm gonna call him. وفي الكتابة والمقابلة استخدم الشكل الكامل: I'm going to call him. معرفة الاتنين بتساعدك تفهم الكلام السريع."
        },
        {
         "t": "ex",
         "title": {
          "ar": "خطط",
          "en": "Plans"
         },
         "lines": [
          {
           "en": "What are you going to do after the course?",
           "ar": "هتعمل إيه بعد الكورس؟"
          },
          {
           "en": "I'm going to work in my uncle's workshop for a year.",
           "ar": "هشتغل في ورشة عمي سنة."
          },
          {
           "en": "Then I'm going to apply for a job in a company.",
           "ar": "وبعدها هقدم على شغل في شركة."
          },
          {
           "en": "That's a good plan.",
           "ar": "دي خطة كويسة."
          }
         ]
        },
        {
         "t": "note",
         "en": "going to also works for something you can see coming: Look at those clouds. It's going to rain. You are not deciding the weather, you are reading the evidence.",
         "ar": "going to بتستخدم كمان لحاجة واضحة إنها جاية: Look at those clouds. It's going to rain. انت مش بتقرر الجو، انت بتقرا الدليل."
        },
        {
         "t": "p",
         "en": "The test is when the decision was made. If you decided before the conversation, going to. If you decide while you are speaking, will. I'm going to call him tonight is a plan; The phone is ringing - I'll get it is a decision made on the spot.",
         "ar": "الاختبار هو القرار اتاخد إمتى. لو قررت قبل الكلام، فـ going to. ولو قررت وانت بتتكلم، فـ will. I'm going to call him tonight خطة؛ وThe phone is ringing - I'll get it قرار في اللحظة."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "I'm going to ___ the report tonight.",
          "en": "I'm going to ___ the report tonight."
         },
         "opts": [
          "finish",
          "finishing",
          "finished",
          "finishes"
         ],
         "a": 0,
         "why": {
          "ar": "going to + مصدر.",
          "en": "going to + base verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "She ___ going to visit her family.",
          "en": "She ___ going to visit her family."
         },
         "opts": [
          "is",
          "are",
          "am",
          "be"
         ],
         "a": 0,
         "why": {
          "ar": "she ← is.",
          "en": "she takes is."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ you going to come on Sunday?",
          "en": "___ you going to come on Sunday?"
         },
         "opts": [
          "Are",
          "Do",
          "Will",
          "Is"
         ],
         "a": 0,
         "why": {
          "ar": "you ← Are في السؤال.",
          "en": "you takes Are."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Look at those clouds. It ___ rain.",
          "en": "Look at those clouds. It ___ rain."
         },
         "opts": [
          "is going to",
          "goes to",
          "going to",
          "is go to"
         ],
         "a": 0,
         "why": {
          "ar": "دليل واضح قدامنا ← is going to.",
          "en": "Visible evidence takes is going to."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: We ___ (going to / open) a new branch.",
          "en": "Complete: We ___ (going to / open) a new branch."
         },
         "a": [
          "are going to open"
         ],
         "why": {
          "ar": "we ← are + going to + مصدر.",
          "en": "we takes are + going to + base verb."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I'm going to ___ for a job. (أقدم)",
          "en": "Complete: I'm going to ___ for a job."
         },
         "a": [
          "apply"
         ],
         "why": {
          "ar": "apply for a job.",
          "en": "apply for a job."
         }
        }
       ]
      },
      {
       "id": "e42",
       "mins": 13,
       "title": {
        "ar": "will: قرار في اللحظة ووعد",
        "en": "will: deciding now and promising"
       },
       "goal": {
        "ar": "تفرّق بين will وgoing to، وتستخدم will للوعد والعرض والقرار السريع.",
        "en": "Tell will apart from going to, and use will for promises, offers and decisions made now."
       },
       "blocks": [
        {
         "t": "p",
         "en": "will + verb is for a decision made at the moment of speaking, an offer, a promise, or a fact about the future: I'll check it now. I'll help you. I'll call you tomorrow. The phone is ringing - I'll answer it.",
         "ar": "will + فعل للقرار اللي بيتاخد وقت الكلام، أو العرض، أو الوعد، أو حقيقة عن المستقبل: I'll check it now. I'll help you. I'll call you tomorrow. The phone is ringing - I'll answer it."
        },
        {
         "t": "tbl",
         "head": [
          "",
          "going to",
          "will"
         ],
         "rows": [
          [
           "When decided",
           "before now",
           "right now"
          ],
          [
           "Example",
           "I'm going to study tonight.",
           "The phone is ringing. I'll get it."
          ],
          [
           "Use",
           "plans, intentions",
           "offers, promises, quick decisions"
          ],
          [
           "Prediction",
           "with evidence",
           "with opinion"
          ]
         ]
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I'll send you the file this afternoon.",
           "ar": "هبعتلك الملف بعد الضهر."
          },
          {
           "en": "Don't worry, I'll help you with the report.",
           "ar": "متقلقش، هساعدك في التقرير."
          },
          {
           "en": "The meeting will start at nine.",
           "ar": "الاجتماع هيبدأ تسعة."
          },
          {
           "en": "I think it will be busy tomorrow.",
           "ar": "أعتقد بكرة هيبقى مشغول."
          }
         ]
        },
        {
         "t": "note",
         "en": "In speech will becomes 'll: I'll, she'll, we'll. The negative is won't: I won't be late. Never write will not as two words in a work email unless you want to sound very firm.",
         "ar": "في الكلام will بتبقى 'll: I'll، she'll، we'll. والنفي won't: I won't be late. ومتكتبش will not منفصلة في إيميل شغل إلا لو عايز نبرة حازمة جدًا."
        },
        {
         "t": "words",
         "items": [
          [
           "will",
           "هـ (مستقبل)"
          ],
          [
           "won't",
           "مش هـ"
          ],
          [
           "promise",
           "يوعد"
          ],
          [
           "offer",
           "يعرض"
          ],
          [
           "help",
           "يساعد"
          ],
          [
           "send",
           "يبعت"
          ],
          [
           "I think",
           "أعتقد"
          ],
          [
           "maybe",
           "يمكن"
          ],
          [
           "probably",
           "غالبًا"
          ],
          [
           "sure",
           "متأكد"
          ],
          [
           "tomorrow",
           "بكرة"
          ],
          [
           "later",
           "بعدين"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Shall I…? and Shall we…? are offers and suggestions: Shall I open the window? Shall we start? In Egyptian workplaces they sound formal but correct; I'll do it or Let's start are more common in speech.",
         "ar": "Shall I…? وShall we…? للعرض والاقتراح: Shall I open the window? Shall we start? في بيئة الشغل في مصر بتسمع رسمية بس صح؛ وI'll do it أو Let's start أشيع في الكلام."
        },
        {
         "t": "ex",
         "title": {
          "ar": "عرض ووعد",
          "en": "Offer and promise"
         },
         "lines": [
          {
           "en": "The printer isn't working.",
           "ar": "الطابعة مش شغالة."
          },
          {
           "en": "I'll call the technician.",
           "ar": "هتصل بالفني."
          },
          {
           "en": "Can you finish it by four?",
           "ar": "تقدر تخلصها قبل أربعة؟"
          },
          {
           "en": "Yes, I'll do my best.",
           "ar": "أيوه، هعمل اللي أقدر عليه."
          }
         ]
        },
        {
         "t": "note",
         "en": "I'll do my best is safer than I'll finish it when you are not sure. It promises effort, not a result, and it is honest.",
         "ar": "I'll do my best أأمن من I'll finish it لما مش متأكد. بتوعد بالمجهود مش بالنتيجة، ودي أمانة."
        },
        {
         "t": "p",
         "en": "will never takes to and never takes an s: I will go, she will go, not she wills go. In speech the shortened 'll is what people actually say, and won't is the negative - will not is for writing only.",
         "ar": "will مبتاخدش to ومبتاخدش s: I will go، she will go، مش she wills go. وفي الكلام الناس بتقول 'll المختصرة، وwon't هي النفي - وwill not للكتابة بس."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "The phone is ringing. I ___ answer it.",
          "en": "The phone is ringing. I ___ answer it."
         },
         "opts": [
          "will",
          "am going to",
          "going to",
          "am"
         ],
         "a": 0,
         "why": {
          "ar": "قرار في اللحظة ← will.",
          "en": "A decision made now takes will."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I'm going to study tonight. (already planned)",
          "en": "Which sentence shows a plan decided before now?"
         },
         "opts": [
          "I'll study tonight.",
          "I'm going to study tonight.",
          "I study tonight.",
          "I'm studying tonight."
         ],
         "a": 1,
         "why": {
          "ar": "الخطة المقررة قبل الكلام ← going to.",
          "en": "A plan decided earlier takes going to."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Don't worry. I ___ help you.",
          "en": "Don't worry. I ___ help you."
         },
         "opts": [
          "will",
          "am",
          "do",
          "going"
         ],
         "a": 0,
         "why": {
          "ar": "وعد/عرض ← will.",
          "en": "A promise or offer takes will."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I ___ be late tomorrow.",
          "en": "I ___ be late tomorrow."
         },
         "opts": [
          "won't",
          "willn't",
          "don't will",
          "not will"
         ],
         "a": 0,
         "why": {
          "ar": "نفي will هو won't.",
          "en": "The negative of will is won't."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I ___ (will) send you the file. (مختصر)",
          "en": "Complete: I ___ send you the file."
         },
         "a": [
          "'ll"
         ],
         "why": {
          "ar": "will في الكلام بتبقى 'll.",
          "en": "will shortens to 'll."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: ___ I open the window? (عرض)",
          "en": "Complete: ___ I open the window?"
         },
         "a": [
          "Shall"
         ],
         "why": {
          "ar": "العرض بـ Shall I…?",
          "en": "Offers use Shall I…?"
         }
        }
       ]
      },
      {
       "id": "e43",
       "mins": 13,
       "title": {
        "ar": "عندي ميعاد بكرة: المضارع المستمر للمستقبل",
        "en": "I'm meeting him tomorrow: the present continuous for the future"
       },
       "goal": {
        "ar": "تتكلم عن مواعيد متفق عليها بالفعل بالمضارع المستمر.",
        "en": "Talk about arrangements already agreed using the present continuous."
       },
       "blocks": [
        {
         "t": "p",
         "en": "When a time and place are already fixed, English uses the present continuous: I'm meeting the manager at ten tomorrow. We're having lunch on Thursday. The arrangement exists; you are reporting it.",
         "ar": "لما الوقت والمكان متحددين خلاص، الإنجليزي بيستخدم المضارع المستمر: I'm meeting the manager at ten tomorrow. We're having lunch on Thursday. الترتيب موجود؛ وانت بتقول عليه."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I'm meeting the manager at ten tomorrow.",
           "ar": "قابلت المدير عشرة بكرة."
          },
          {
           "en": "We're having lunch with the team on Thursday.",
           "ar": "هنتغدى مع الفريق الخميس."
          },
          {
           "en": "She's travelling to Alexandria on Sunday.",
           "ar": "هتسافر إسكندرية الأحد."
          },
          {
           "en": "They're coming back on the 28th.",
           "ar": "هيرجعوا يوم 28."
          }
         ]
        },
        {
         "t": "tbl",
         "head": [
          "Form",
          "Use",
          "Example"
         ],
         "rows": [
          [
           "going to",
           "intention, plan not fixed",
           "I'm going to look for a job."
          ],
          [
           "present continuous",
           "fixed arrangement with a time",
           "I'm meeting him at ten."
          ],
          [
           "will",
           "decided now, offer, promise",
           "I'll call him."
          ],
          [
           "present simple",
           "timetable",
           "The train leaves at seven."
          ]
         ]
        },
        {
         "t": "note",
         "en": "The present continuous for the future almost always carries a time: tomorrow, at ten, on Thursday. Without a time it usually means now: I'm meeting the manager could be this minute.",
         "ar": "المضارع المستمر للمستقبل غالبًا معاه وقت: tomorrow، at ten، on Thursday. من غير وقت بيفهم إنه دلوقتي: I'm meeting the manager ممكن تكون في اللحظة دي."
        },
        {
         "t": "words",
         "items": [
          [
           "meeting",
           "مقابلة / بيقابل"
          ],
          [
           "arrangement",
           "ترتيب"
          ],
          [
           "fixed",
           "محدد"
          ],
          [
           "timetable",
           "جدول مواعيد"
          ],
          [
           "appointment",
           "ميعاد"
          ],
          [
           "travelling",
           "مسافر"
          ],
          [
           "coming back",
           "راجع"
          ],
          [
           "on Thursday",
           "الخميس"
          ],
          [
           "at ten",
           "الساعة عشرة"
          ],
          [
           "already",
           "بالفعل"
          ],
          [
           "confirm",
           "يأكد"
          ],
          [
           "cancel",
           "يلغي"
          ]
         ]
        },
        {
         "t": "p",
         "en": "For a timetable that someone else controls, use the present simple: The train leaves at seven. The class starts at nine. The meeting is at ten. You are reading a schedule, not making a plan.",
         "ar": "للجدول اللي حد تاني متحكم فيه، استخدم المضارع البسيط: The train leaves at seven. The class starts at nine. The meeting is at ten. انت بتقرا جدول، مش بتخطط."
        },
        {
         "t": "ex",
         "title": {
          "ar": "أسبوع مزدحم",
          "en": "A busy week"
         },
         "lines": [
          {
           "en": "On Sunday I'm meeting the supplier at nine.",
           "ar": "الأحد هقابل المورد تسعة."
          },
          {
           "en": "On Monday the course starts at eight.",
           "ar": "الاتنين الكورس بيبدأ تمانية."
          },
          {
           "en": "On Tuesday I'm visiting the branch in Giza.",
           "ar": "التلات هزور الفرع في الجيزة."
          },
          {
           "en": "And on Thursday I'm taking the day off.",
           "ar": "والخميس هاخد يوم راحة."
          }
         ]
        },
        {
         "t": "note",
         "en": "To check an arrangement: Are we still meeting at ten? This one sentence prevents most double bookings, and it is the polite way to confirm without sounding unsure.",
         "ar": "عشان تتأكد من ترتيب: Are we still meeting at ten? الجملة دي بتمنع معظم الحجز المزدوج، وهي الطريقة المؤدبة للتأكيد من غير ما تبان مش واثق."
        },
        {
         "t": "p",
         "en": "The present continuous for the future is only safe with a time in the sentence. I'm meeting the manager on Sunday is an arrangement; I'm meeting the manager alone could mean right now, and the listener has to ask.",
         "ar": "المضارع المستمر للمستقبل أمانه في وجود وقت في الجملة. I'm meeting the manager on Sunday ترتيب؛ وI'm meeting the manager لوحدها ممكن تعني دلوقتي، والمستمع لازم يسأل."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "I ___ the manager at ten tomorrow.",
          "en": "I ___ the manager at ten tomorrow."
         },
         "opts": [
          "meet",
          "am meeting",
          "will met",
          "meeting"
         ],
         "a": 1,
         "why": {
          "ar": "ميعاد محدد ← مضارع مستمر.",
          "en": "A fixed arrangement takes the present continuous."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "The train ___ at seven.",
          "en": "The train ___ at seven."
         },
         "opts": [
          "leaves",
          "is leaving",
          "leave",
          "left"
         ],
         "a": 0,
         "why": {
          "ar": "جدول ثابت ← مضارع بسيط.",
          "en": "A timetable takes the present simple."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "We ___ lunch with the team on Thursday.",
          "en": "We ___ lunch with the team on Thursday."
         },
         "opts": [
          "are having",
          "have",
          "has",
          "had"
         ],
         "a": 0,
         "why": {
          "ar": "ترتيب متفق عليه ← مستمر.",
          "en": "An agreed arrangement takes the continuous."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ we still meeting at ten?",
          "en": "___ we still meeting at ten?"
         },
         "opts": [
          "Are",
          "Do",
          "Will",
          "Is"
         ],
         "a": 0,
         "why": {
          "ar": "we ← Are.",
          "en": "we takes Are."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: She ___ (travel) to Alexandria on Sunday.",
          "en": "Complete: She ___ (travel) to Alexandria on Sunday."
         },
         "a": [
          "is travelling",
          "is traveling"
         ],
         "why": {
          "ar": "she ← is + ing.",
          "en": "she takes is + -ing."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: The class ___ (start) at nine. (جدول)",
          "en": "Complete: The class ___ (start) at nine."
         },
         "a": [
          "starts"
         ],
         "why": {
          "ar": "جدول ← مضارع بسيط بـ s.",
          "en": "A timetable takes the present simple with -s."
         }
        }
       ]
      },
      {
       "id": "e44",
       "mins": 14,
       "title": {
        "ar": "نتقابل إمتى؟ ترتيب اجتماع",
        "en": "When shall we meet? Arranging a meeting"
       },
       "goal": {
        "ar": "تتفق على ميعاد مع حد، تقترح وتختار وتأكد، وتعتذر عن ميعاد مش مناسب.",
        "en": "Agree a time with someone: suggest, choose, confirm, and decline a time that does not work."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Arranging a meeting is four moves: suggest, check, agree, confirm. Are you free on Sunday? Would Tuesday at ten suit you? That works for me. Great, I'll send an invitation.",
         "ar": "ترتيب الاجتماع أربع خطوات: تقترح، تسأل، تتفق، تأكد. Are you free on Sunday? Would Tuesday at ten suit you? That works for me. Great, I'll send an invitation."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "Are you free on Sunday morning?",
           "ar": "فاضي الأحد الصبح؟"
          },
          {
           "en": "Would Tuesday at ten suit you?",
           "ar": "التلات الساعة عشرة يناسبك؟"
          },
          {
           "en": "I'm afraid I have another meeting then.",
           "ar": "للأسف عندي اجتماع تاني وقتها."
          },
          {
           "en": "How about Wednesday afternoon?",
           "ar": "إيه رأيك الأربع بعد الضهر؟"
          },
          {
           "en": "That works for me.",
           "ar": "ده يناسبني."
          }
         ]
        },
        {
         "t": "note",
         "en": "suit you asks whether a time is convenient; fit you is about clothes. Would ten suit you? is correct and common in Egypt; Would ten fit you? sounds like a shirt.",
         "ar": "suit you بتسأل إذا الوقت مناسب؛ وfit you عن الهدوم. Would ten suit you? صح وشائع في مصر؛ وWould ten fit you? بتسمع زي قميص."
        },
        {
         "t": "words",
         "items": [
          [
           "free",
           "فاضي"
          ],
          [
           "busy",
           "مشغول"
          ],
          [
           "suit",
           "يناسب"
          ],
          [
           "works for me",
           "يناسبني"
          ],
          [
           "how about",
           "إيه رأيك"
          ],
          [
           "another time",
           "وقت تاني"
          ],
          [
           "reschedule",
           "يعيد الجدولة"
          ],
          [
           "invitation",
           "دعوة"
          ],
          [
           "available",
           "متاح"
          ],
          [
           "confirm",
           "يأكد"
          ],
          [
           "afternoon",
           "بعد الضهر"
          ],
          [
           "at short notice",
           "بإشعار قصير"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Declining a time politely: I'm afraid I can't make Tuesday. Could we do Wednesday instead? The apology is short, the reason is optional, and a new time is always offered.",
         "ar": "رفض الوقت بأدب: I'm afraid I can't make Tuesday. Could we do Wednesday instead? الاعتذار قصير، والسبب اختياري، ودائمًا بتعرض وقت جديد."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مكالمة ترتيب",
          "en": "Arranging a call"
         },
         "lines": [
          {
           "en": "I'd like to arrange a meeting about the new order.",
           "ar": "عايز أرتب اجتماع بخصوص الطلب الجديد."
          },
          {
           "en": "Of course. When would be good for you?",
           "ar": "طبعًا. إمتى يكون مناسب ليك؟"
          },
          {
           "en": "Thursday morning, if possible.",
           "ar": "الخميس الصبح، لو ممكن."
          },
          {
           "en": "Thursday at eleven is free. I'll send you the details.",
           "ar": "الخميس حداشر فاضي. هبعتلك التفاصيل."
          }
         ]
        },
        {
         "t": "note",
         "en": "For a meeting you must move: Could we move our meeting to Friday? I'm sorry for the short notice. Short notice means you told them with little time to prepare, and naming it is polite.",
         "ar": "لاجتماع لازم تأجله: Could we move our meeting to Friday? I'm sorry for the short notice. وshort notice معناها إنك قلت لهم قبلها بوقت قصير، وتسميتها بأدب."
        },
        {
         "t": "p",
         "en": "In a work email, a suggested time needs a date and a clock time, not a daypart: Thursday at eleven, not Thursday morning. A daypart forces a second email, and two emails about one meeting is how calendars fill with wrong entries.",
         "ar": "في إيميل شغل، الوقت المقترح محتاج تاريخ وساعة، مش فترة يوم: Thursday at eleven، مش Thursday morning. وفترة اليوم بتجبرك على إيميل تاني، وإيميلين عن اجتماع واحد بيملوا التقويم بمدخلات غلط."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "Would Tuesday at ten ___ you?",
          "en": "Would Tuesday at ten ___ you?"
         },
         "opts": [
          "suit",
          "fit",
          "suiting",
          "match"
         ],
         "a": 0,
         "why": {
          "ar": "للوقت: suit.",
          "en": "For a time, suit is the verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ you free on Sunday?",
          "en": "___ you free on Sunday?"
         },
         "opts": [
          "Are",
          "Do",
          "Have",
          "Will"
         ],
         "a": 0,
         "why": {
          "ar": "free صفة ← Are.",
          "en": "free is an adjective, so Are."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I'm afraid I can't ___ Tuesday.",
          "en": "I'm afraid I can't ___ Tuesday."
         },
         "opts": [
          "make",
          "do",
          "take",
          "have"
         ],
         "a": 0,
         "why": {
          "ar": "can't make = مش هقدر أجي.",
          "en": "can't make means cannot attend."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Could we do Wednesday ___?",
          "en": "Could we do Wednesday ___?"
         },
         "opts": [
          "instead",
          "again",
          "too",
          "also"
         ],
         "a": 0,
         "why": {
          "ar": "بديل ← instead.",
          "en": "instead marks the alternative."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: That ___ for me. (يناسبني)",
          "en": "Complete: That ___ for me."
         },
         "a": [
          "works"
         ],
         "why": {
          "ar": "That works for me.",
          "en": "That works for me."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: ___ about Wednesday afternoon?",
          "en": "Complete: ___ about Wednesday afternoon?"
         },
         "a": [
          "How"
         ],
         "why": {
          "ar": "How about…? للاقتراح.",
          "en": "How about…? suggests an option."
         }
        }
       ]
      },
      {
       "id": "e45",
       "mins": 13,
       "title": {
        "ar": "تعالى معانا: الدعوات والرد عليها",
        "en": "Come with us: invitations and replies"
       },
       "goal": {
        "ar": "تدعو حد لاجتماع أو مناسبة، ترد على دعوة، وتعتذر من غير ما تكسر خاطر حد.",
        "en": "Invite someone to a meeting or event, accept an invitation, and decline without offending."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Inviting: Would you like to join us for lunch? We're having a small meeting on Thursday - can you come? An invitation names the what, the when and the where, or it will be answered with questions.",
         "ar": "الدعوة: Would you like to join us for lunch? We're having a small meeting on Thursday - can you come? والدعوة لازم تحدد إيه وإمتى وفين، وإلا هتترد عليها بأسئلة."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "Would you like to join us for lunch?",
           "ar": "تحب تيجي معانا الغدا؟"
          },
          {
           "en": "We're having a small meeting on Thursday at four.",
           "ar": "عندنا اجتماع صغير الخميس أربعة."
          },
          {
           "en": "I'd love to, thank you.",
           "ar": "أحب، شكرًا."
          },
          {
           "en": "I'm sorry, I can't. I'm travelling that day.",
           "ar": "آسف، مش هقدر. مسافر اليوم ده."
          }
         ]
        },
        {
         "t": "note",
         "en": "I'd love to is a warm yes. That sounds good is a normal yes. I'm afraid I can't is a polite no. Never answer an invitation with only I'll see - it leaves the host planning for a person who may not come.",
         "ar": "I'd love to = أيوه بحرارة. That sounds good = أيوه عادي. I'm afraid I can't = لا مؤدبة. ومتردش على دعوة بـ I'll see بس - دي بتسيب المنظّم بيخطط لشخص ممكن ميجيش."
        },
        {
         "t": "words",
         "items": [
          [
           "invite",
           "يدعو"
          ],
          [
           "join",
           "ينضم"
          ],
          [
           "would you like",
           "تحب"
          ],
          [
           "I'd love to",
           "أحب"
          ],
          [
           "I'm afraid",
           "للأسف"
          ],
          [
           "accept",
           "يقبل"
          ],
          [
           "decline",
           "يعتذر / يرفض"
          ],
          [
           "guest",
           "ضيف"
          ],
          [
           "host",
           "مضيف"
          ],
          [
           "celebrate",
           "يحتفل"
          ],
          [
           "bring",
           "يجيب"
          ],
          [
           "looking forward",
           "متطلع لـ"
          ]
         ]
        },
        {
         "t": "p",
         "en": "To accept in writing: Thank you for the invitation. I'd be glad to come. To decline: Thank you for thinking of me. Unfortunately I'm not able to come, but please tell me how it went.",
         "ar": "القبول في الكتابة: Thank you for the invitation. I'd be glad to come. والرفض: Thank you for thinking of me. Unfortunately I'm not able to come, but please tell me how it went."
        },
        {
         "t": "ex",
         "title": {
          "ar": "دعوة في إيميل",
          "en": "An invitation by email"
         },
         "lines": [
          {
           "en": "Subject: Invitation - team lunch on Thursday",
           "ar": "الموضوع: دعوة - غدا الفريق الخميس"
          },
          {
           "en": "Dear all,",
           "ar": "الزملاء الأعزاء،"
          },
          {
           "en": "We're having a team lunch on Thursday at two at the Nile Restaurant.",
           "ar": "عندنا غدا للفريق الخميس الساعة اتنين في مطعم النيل."
          },
          {
           "en": "Please let me know by Wednesday if you can come.",
           "ar": "قولولي قبل الأربع لو تقدروا تيجوا."
          },
          {
           "en": "Best regards, Sara",
           "ar": "مع أطيب التحيات، سارة"
          }
         ]
        },
        {
         "t": "note",
         "en": "RSVP means please reply. If an invitation says RSVP by Wednesday, the host needs the number on Wednesday, not on Thursday morning.",
         "ar": "RSVP معناها ردّ لو سمحت. ولو الدعوة فيها RSVP by Wednesday، فالمنظّم محتاج العدد الأربع، مش صباح الخميس."
        },
        {
         "t": "p",
         "en": "An invitation with no date and no place is not an invitation, it is a rumour. Put the day, the time and the place in the first sentence, and the reply-by date in the last: Please let me know by Wednesday.",
         "ar": "الدعوة اللي من غير تاريخ ومكان مش دعوة، دي كلام مرسل. حط اليوم والوقت والمكان في أول جملة، وموعد الرد في آخر جملة: Please let me know by Wednesday."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "Would you like to ___ us for lunch?",
          "en": "Would you like to ___ us for lunch?"
         },
         "opts": [
          "join",
          "come",
          "attend",
          "meet"
         ],
         "a": 0,
         "why": {
          "ar": "join us = تيجي معانا.",
          "en": "join us is the fixed phrase."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I'd ___ to, thank you.",
          "en": "I'd ___ to, thank you."
         },
         "opts": [
          "love",
          "like",
          "want",
          "glad"
         ],
         "a": 0,
         "why": {
          "ar": "I'd love to هي الصيغة.",
          "en": "I'd love to is the set phrase."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I'm sorry, I ___. I'm travelling that day.",
          "en": "I'm sorry, I ___. I'm travelling that day."
         },
         "opts": [
          "can't",
          "don't",
          "won't can",
          "am not"
         ],
         "a": 0,
         "why": {
          "ar": "can't للاعتذار عن الحضور.",
          "en": "can't declines attendance."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Please let me know ___ Wednesday.",
          "en": "Please let me know ___ Wednesday."
         },
         "opts": [
          "by",
          "until",
          "at",
          "in"
         ],
         "a": 0,
         "why": {
          "ar": "by = قبل/لحد.",
          "en": "by means not later than."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Thank you for the ___. (دعوة)",
          "en": "Complete: Thank you for the ___."
         },
         "a": [
          "invitation"
         ],
         "why": {
          "ar": "invitation = دعوة.",
          "en": "invitation is the noun."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: That ___ good. (فكرة كويسة)",
          "en": "Complete: That ___ good."
         },
         "a": [
          "sounds"
         ],
         "why": {
          "ar": "That sounds good.",
          "en": "That sounds good."
         }
        }
       ]
      },
      {
       "id": "e46",
       "mins": 13,
       "title": {
        "ar": "يمكن وغالبًا: التوقع والاحتمال",
        "en": "maybe, probably, definitely: how sure"
       },
       "goal": {
        "ar": "تقول إنت متأكد قد إيه من حاجة، وتفرّق بين التوقع والحقيقة.",
        "en": "Say how sure you are about something, and keep predictions separate from facts."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Work talk is full of guesses, and English marks them: definitely (100%), probably (very likely), maybe / perhaps (50/50), I doubt (unlikely). Putting the word in the sentence tells the listener how much to rely on it.",
         "ar": "كلام الشغل فيه تخمين كتير، والإنجليزي بيوضحه: definitely (١٠٠٪)، probably (مرجّح)، maybe / perhaps (نص نص)، I doubt (مش مرجّح). والكلمة في الجملة بتقول للمستمع يعتمد عليها قد إيه."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "The order will probably arrive on Tuesday.",
           "ar": "الطلب غالبًا هيوصل التلات."
          },
          {
           "en": "Maybe the driver is stuck in traffic.",
           "ar": "يمكن السواق واقف في الزحمة."
          },
          {
           "en": "I'm sure it will be ready by noon.",
           "ar": "متأكد إنه هيبقى جاهز قبل الضهر."
          },
          {
           "en": "I doubt we can finish today.",
           "ar": "أشك إننا نقدر نخلص النهاردة."
          }
         ]
        },
        {
         "t": "tbl",
         "head": [
          "Word",
          "Certainty",
          "Position"
         ],
         "rows": [
          [
           "definitely",
           "very high",
           "before the main verb"
          ],
          [
           "probably",
           "high",
           "before the main verb"
          ],
          [
           "maybe / perhaps",
           "about half",
           "start of the sentence"
          ],
          [
           "I doubt",
           "low",
           "start of the sentence"
          ]
         ]
        },
        {
         "t": "note",
         "en": "Position matters: probably goes before the verb (will probably arrive) or after be (is probably late). Maybe goes at the start (Maybe he is late). Saying He probably is late is understandable but sounds foreign.",
         "ar": "المكان مهم: probably قبل الفعل (will probably arrive) أو بعد be (is probably late). وmaybe في أول الجملة (Maybe he is late). وHe probably is late مفهومة بس بتسمع غريبة."
        },
        {
         "t": "words",
         "items": [
          [
           "definitely",
           "بالتأكيد"
          ],
          [
           "probably",
           "غالبًا"
          ],
          [
           "maybe",
           "يمكن"
          ],
          [
           "perhaps",
           "ربما"
          ],
          [
           "I doubt",
           "أشك"
          ],
          [
           "I'm sure",
           "متأكد"
          ],
          [
           "might",
           "ممكن"
          ],
          [
           "expect",
           "أتوقع"
          ],
          [
           "likely",
           "مرجّح"
          ],
          [
           "unlikely",
           "مش مرجّح"
          ],
          [
           "it depends",
           "على حسب"
          ],
          [
           "traffic",
           "زحمة"
          ]
         ]
        },
        {
         "t": "p",
         "en": "might + verb is another way to say maybe: We might finish today. might is weaker than will and stronger than maybe, and it never takes to: might finish, not might to finish.",
         "ar": "might + فعل طريقة تانية لـ يمكن: We might finish today. وmight أضعف من will وأقوى من maybe، ومبتاخدش to: might finish، مش might to finish."
        },
        {
         "t": "ex",
         "title": {
          "ar": "في اجتماع",
          "en": "In a meeting"
         },
         "lines": [
          {
           "en": "Will the parts arrive this week?",
           "ar": "القطع هتوصل الأسبوع ده؟"
          },
          {
           "en": "They should arrive on Wednesday, but it depends on the supplier.",
           "ar": "المفروض توصل الأربع، بس على حسب المورد."
          },
          {
           "en": "And if they don't?",
           "ar": "ولو مجوّش؟"
          },
          {
           "en": "Then we'll probably move the delivery to next week.",
           "ar": "ساعتها غالبًا هنأجل التسليم للأسبوع الجاي."
          }
         ]
        },
        {
         "t": "note",
         "en": "should is useful for an expectation with a reason behind it: The parts should arrive on Wednesday. It says what you expect, without promising it, and it warns the listener that a delay is possible.",
         "ar": "should مفيدة للتوقع اللي وراه سبب: The parts should arrive on Wednesday. بتقول المتوقع من غير وعد، وبتنبّه المستمع إن التأخير ممكن."
        },
        {
         "t": "p",
         "en": "Mixing a guess into a fact is the dangerous move at work. Say which one you are giving: The delivery is on Tuesday (fact) or It should arrive on Tuesday (my expectation). The second sentence warns the listener to have a plan B.",
         "ar": "خلط التخمين بالحقيقة هو الخطر في الشغل. قول بتدي أنهي واحد: The delivery is on Tuesday (حقيقة) أو It should arrive on Tuesday (توقعي). والجملة التانية بتنبه المستمع إن عنده خطة بديلة."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "The order will ___ arrive on Tuesday.",
          "en": "The order will ___ arrive on Tuesday."
         },
         "opts": [
          "probably",
          "maybe",
          "perhaps",
          "doubt"
         ],
         "a": 0,
         "why": {
          "ar": "probably قبل الفعل.",
          "en": "probably sits before the verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ the driver is stuck in traffic.",
          "en": "___ the driver is stuck in traffic."
         },
         "opts": [
          "Maybe",
          "Probably",
          "Definitely",
          "Sure"
         ],
         "a": 0,
         "why": {
          "ar": "maybe في أول الجملة.",
          "en": "maybe opens the sentence."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "We ___ finish today, but I'm not sure.",
          "en": "We ___ finish today, but I'm not sure."
         },
         "opts": [
          "might",
          "might to",
          "are might",
          "will might"
         ],
         "a": 0,
         "why": {
          "ar": "might + مصدر من غير to.",
          "en": "might takes the base verb, no to."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "He is ___ late.",
          "en": "He is ___ late."
         },
         "opts": [
          "probably",
          "maybe",
          "perhaps",
          "doubt"
         ],
         "a": 0,
         "why": {
          "ar": "بعد be: is probably.",
          "en": "After be: is probably."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: It ___ on the supplier. (على حسب)",
          "en": "Complete: It ___ on the supplier."
         },
         "a": [
          "depends"
         ],
         "why": {
          "ar": "it depends on.",
          "en": "it depends on."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: The parts ___ arrive on Wednesday. (متوقع لسبب)",
          "en": "Complete: The parts ___ arrive on Wednesday."
         },
         "a": [
          "should"
         ],
         "why": {
          "ar": "should للتوقع المبني على سبب.",
          "en": "should marks a reasoned expectation."
         }
        }
       ]
      }
     ]
    },
    {
     "id": "e-u11",
     "title": {
      "ar": "الوحدة 11 — الشرح والتعليمات",
      "en": "Unit 11 — Explaining and instructing"
     },
     "lessons": [
      {
       "id": "e47",
       "mins": 13,
       "title": {
        "ar": "افتح، اقفل، اضغط: صيغة الأمر",
        "en": "Open it, close it, press it: the imperative"
       },
       "goal": {
        "ar": "تدي تعليمات واضحة لزميل أو عميل، وتفهم تعليمات مكتوبة.",
        "en": "Give clear instructions to a colleague or customer, and follow written instructions."
       },
       "blocks": [
        {
         "t": "p",
         "en": "An instruction starts with the plain verb, with no subject: Press the green button. Open the file. Don't touch the cable. The negative is Don't + verb. This is the form on every machine label and in every manual.",
         "ar": "التعليمة بتبدأ بالفعل من غير فاعل: Press the green button. Open the file. Don't touch the cable. والنفي Don't + فعل. ودي الصيغة على كل لافتة ماكينة وفي كل كتالوج."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "Press the green button to start the machine.",
           "ar": "اضغط الزرار الأخضر عشان تشغّل الماكينة."
          },
          {
           "en": "Don't touch the cable while it's connected.",
           "ar": "متلمسش الكابل وهو موصول."
          },
          {
           "en": "Fill in the form and sign at the bottom.",
           "ar": "املا الاستمارة ووقّع تحت."
          },
          {
           "en": "Keep the door closed.",
           "ar": "سيب الباب مقفول."
          }
         ]
        },
        {
         "t": "note",
         "en": "Please makes an instruction polite: Please sign here. For a customer, always add it. For a colleague in a hurry, the plain verb is normal and not rude.",
         "ar": "Please بتخلي التعليمة مؤدبة: Please sign here. مع العميل ضيفها دائمًا. ومع زميل مستعجل، الفعل المجرد عادي ومش قليل أدب."
        },
        {
         "t": "words",
         "items": [
          [
           "press",
           "يضغط"
          ],
          [
           "open",
           "يفتح"
          ],
          [
           "close",
           "يقفل"
          ],
          [
           "fill in",
           "يملا"
          ],
          [
           "sign",
           "يوقّع"
          ],
          [
           "switch on",
           "يشغّل"
          ],
          [
           "switch off",
           "يقفل"
          ],
          [
           "connect",
           "يوصل"
          ],
          [
           "remove",
           "يشيل"
          ],
          [
           "keep",
           "يسيب / يحافظ"
          ],
          [
           "check",
           "يراجع"
          ],
          [
           "careful",
           "حذر"
          ]
         ]
        },
        {
         "t": "p",
         "en": "To make an instruction softer or more polite, add a reason: Press the green button, because the red one stops the line. A reason turns an order into information and people follow it more willingly.",
         "ar": "عشان التعليمة تبقى ألطف أو أوضح، ضيف سبب: Press the green button, because the red one stops the line. السبب بيحوّل الأمر لمعلومة والناس بتتبعه أكتر."
        },
        {
         "t": "ex",
         "title": {
          "ar": "تعليمات على الماكينة",
          "en": "Machine instructions"
         },
         "lines": [
          {
           "en": "1. Switch off the machine.",
           "ar": "١. اقفل الماكينة."
          },
          {
           "en": "2. Remove the cover.",
           "ar": "٢. شيل الغطا."
          },
          {
           "en": "3. Check the belt.",
           "ar": "٣. راجع السير."
          },
          {
           "en": "4. Don't use water near the motor.",
           "ar": "٤. متستخدمش مياه جنب الموتور."
          },
          {
           "en": "5. Close the cover before you switch on.",
           "ar": "٥. اقفل الغطا قبل ما تشغّل."
          }
         ]
        },
        {
         "t": "note",
         "en": "Written instructions use the imperative; spoken instructions to one person often add you or a tag: You press this one here, OK? In speech the tone carries the politeness, and the words stay simple.",
         "ar": "التعليمات المكتوبة بصيغة الأمر؛ والتعليمات الشفهية لشخص واحد بتحط you أو tag: You press this one here, OK? في الكلام النبرة هي اللي بتحمل الأدب، والكلمات بتفضل بسيطة."
        },
        {
         "t": "p",
         "en": "An instruction with a subject is a statement, not an instruction: You press the button tells someone what they do, Press the button tells them what to do. On a label there is only one right form, and it has no you in it.",
         "ar": "التعليمة اللي فيها فاعل بتبقى كلام مش تعليمة: You press the button بتقول حد بيعمل إيه، وPress the button بتقوله يعمل إيه. وعلى اللافتة فيه صيغة صح واحدة، ومن غير you."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "___ the green button to start.",
          "en": "___ the green button to start."
         },
         "opts": [
          "Press",
          "Pressing",
          "To press",
          "Pressed"
         ],
         "a": 0,
         "why": {
          "ar": "التعليمة بالفعل المجرد.",
          "en": "Instructions use the plain verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ touch the cable.",
          "en": "___ touch the cable."
         },
         "opts": [
          "Don't",
          "Not",
          "No",
          "Doesn't"
         ],
         "a": 0,
         "why": {
          "ar": "النفي Don't + فعل.",
          "en": "The negative is Don't + verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Please ___ here.",
          "en": "Please ___ here."
         },
         "opts": [
          "sign",
          "signs",
          "signing",
          "to sign"
         ],
         "a": 0,
         "why": {
          "ar": "Please + فعل مجرد.",
          "en": "Please + plain verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ the door closed, please.",
          "en": "___ the door closed, please."
         },
         "opts": [
          "Keep",
          "Keeps",
          "Keeping",
          "Kept"
         ],
         "a": 0,
         "why": {
          "ar": "Keep + مفعول + صفة.",
          "en": "Keep + object + adjective."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: ___ (switch) off the machine first.",
          "en": "Complete: ___ (switch) off the machine first."
         },
         "a": [
          "Switch"
         ],
         "why": {
          "ar": "أمر ← الفعل المجرد.",
          "en": "An instruction uses the base verb."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: ___ in the form and sign it.",
          "en": "Complete: ___ in the form and sign it."
         },
         "a": [
          "Fill"
         ],
         "why": {
          "ar": "fill in = يملا.",
          "en": "fill in means complete."
         }
        }
       ]
      },
      {
       "id": "e48",
       "mins": 14,
       "title": {
        "ar": "الأول، بعدها، في الآخر: شرح خطوات",
        "en": "First, then, finally: explaining steps"
       },
       "goal": {
        "ar": "تشرح عملية من خمس خطوات بترتيب واضح، شفهيًا وكتابة.",
        "en": "Explain a five-step process in clear order, both aloud and in writing."
       },
       "blocks": [
        {
         "t": "p",
         "en": "A process needs order words, not just verbs. First, you switch on the machine. Then you put the part in. After that you check the measurement. Finally, you switch it off. Each word tells the listener where the step sits.",
         "ar": "العملية محتاجة كلمات ترتيب مش أفعال بس. First, you switch on the machine. Then you put the part in. After that you check the measurement. Finally, you switch it off. كل كلمة بتقول للمستمع الخطوة فين."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "First, you switch on the machine.",
           "ar": "الأول، تشغّل الماكينة."
          },
          {
           "en": "Then you put the part in the holder.",
           "ar": "بعدها تحط القطعة في الماسك."
          },
          {
           "en": "After that, you check the measurement.",
           "ar": "بعد كده تراجع المقاس."
          },
          {
           "en": "Finally, you switch it off and clean the area.",
           "ar": "في الآخر، تقفلها وتنضف المكان."
          }
         ]
        },
        {
         "t": "tbl",
         "head": [
          "Order word",
          "Use"
         ],
         "rows": [
          [
           "First / Firstly",
           "step one"
          ],
          [
           "Then / Next",
           "step two and onward"
          ],
          [
           "After that",
           "a step that depends on the one before"
          ],
          [
           "While",
           "something happening at the same time"
          ],
          [
           "Finally / Lastly",
           "the last step"
          ]
         ]
        },
        {
         "t": "note",
         "en": "Written procedures often use the imperative with numbers instead of you: 1. Switch on the machine. 2. Put the part in. Spoken explanations use you or we: First we switch it on. Same steps, different register.",
         "ar": "الإجراءات المكتوبة غالبًا بصيغة الأمر مع أرقام بدل you: 1. Switch on the machine. 2. Put the part in. والشرح الشفهي بيستخدم you أو we: First we switch it on. نفس الخطوات، مستوى مختلف."
        },
        {
         "t": "words",
         "items": [
          [
           "first",
           "الأول"
          ],
          [
           "then",
           "بعدها"
          ],
          [
           "next",
           "بعد كده"
          ],
          [
           "after that",
           "بعد كده"
          ],
          [
           "finally",
           "في الآخر"
          ],
          [
           "step",
           "خطوة"
          ],
          [
           "process",
           "عملية"
          ],
          [
           "while",
           "بينما"
          ],
          [
           "measurement",
           "مقاس"
          ],
          [
           "put",
           "يحط"
          ],
          [
           "clean",
           "ينضف"
          ],
          [
           "area",
           "منطقة"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Describe the part before the action: you put the part in the holder, not you put in the holder the part. English keeps the verb and object together, then adds the place.",
         "ar": "اوصف القطعة قبل الحركة: you put the part in the holder، مش you put in the holder the part. الإنجليزي بيسيب الفعل والمفعول مع بعض، وبعدها يحط المكان."
        },
        {
         "t": "ex",
         "title": {
          "ar": "عملية كاملة",
          "en": "A full process"
         },
         "lines": [
          {
           "en": "Let me explain how we receive an order.",
           "ar": "خليني أشرح إزاي بنستقبل طلب."
          },
          {
           "en": "First, the customer sends the order by email.",
           "ar": "الأول، العميل بيبعت الطلب بالإيميل."
          },
          {
           "en": "Then we check the quantity and the price.",
           "ar": "بعدها بنراجع الكمية والسعر."
          },
          {
           "en": "After that we confirm the delivery date.",
           "ar": "بعد كده بنأكد تاريخ التسليم."
          },
          {
           "en": "Finally, we send the invoice with the goods.",
           "ar": "في الآخر، بنبعت الفاتورة مع البضاعة."
          }
         ]
        },
        {
         "t": "note",
         "en": "If a step can go wrong, name the check: Then we check the quantity. Explaining what you check at each step is what makes an explanation useful, not the number of steps.",
         "ar": "لو خطوة ممكن تغلط، سمّي المراجعة: Then we check the quantity. توضيح إيه اللي بتراجعه في كل خطوة هو اللي بيخلي الشرح مفيد، مش عدد الخطوات."
        },
        {
         "t": "p",
         "en": "A step list without order words makes the reader guess the sequence, and the guess is often wrong. first, then, after that, finally: four words that turn five sentences into a procedure anyone can follow.",
         "ar": "قائمة خطوات من غير كلمات ترتيب بتخلي القارئ يخمن التسلسل، والتخمين غالبًا غلط. first، then، after that، finally: أربع كلمات بيحولوا خمس جُمل لإجراء أي حد يقدر يمشي عليه."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "___, you switch on the machine.",
          "en": "First, you switch on the machine."
         },
         "opts": [
          "First",
          "Then",
          "Finally",
          "While"
         ],
         "a": 0,
         "why": {
          "ar": "الخطوة الأولى بـ First.",
          "en": "Step one uses First."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ that, you check the measurement.",
          "en": "___ that, you check the measurement."
         },
         "opts": [
          "After",
          "Then",
          "First",
          "Finally"
         ],
         "a": 0,
         "why": {
          "ar": "After that تعبير كامل.",
          "en": "After that is the full phrase."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "You put the part ___ the holder.",
          "en": "You put the part ___ the holder."
         },
         "opts": [
          "in",
          "on",
          "at",
          "to"
         ],
         "a": 0,
         "why": {
          "ar": "جوّا ← in.",
          "en": "Inside takes in."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ you switch it off and clean the area.",
          "en": "Finally, you switch it off and clean the area."
         },
         "opts": [
          "Finally",
          "First",
          "Next",
          "After"
         ],
         "a": 0,
         "why": {
          "ar": "الخطوة الأخيرة بـ Finally.",
          "en": "The last step uses Finally."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: ___ we check the quantity and the price. (بعدها)",
          "en": "Complete: ___ we check the quantity and the price."
         },
         "a": [
          "Then",
          "Next"
         ],
         "why": {
          "ar": "then/next للخطوة التالية.",
          "en": "then or next moves to the following step."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Let me ___ how we receive an order. (أشرح)",
          "en": "Complete: Let me ___ how we receive an order."
         },
         "a": [
          "explain"
         ],
         "why": {
          "ar": "Let me + مصدر.",
          "en": "Let me + base verb."
         }
        }
       ]
      },
      {
       "id": "e49",
       "mins": 13,
       "title": {
        "ar": "خد بالك: التحذير والسلامة",
        "en": "Watch out: warnings and safety"
       },
       "goal": {
        "ar": "تفهم تحذيرات السلامة وتنطق تحذير لزميل قبل ما يحصل ضرر.",
        "en": "Understand safety warnings and give a warning to a colleague before harm happens."
       },
       "blocks": [
        {
         "t": "p",
         "en": "A warning has two parts: the danger and the action. Watch out! The floor is wet. Be careful with that cable. Mind your head. The short warning comes first because there is no time for a long sentence.",
         "ar": "التحذير جزئين: الخطر والفعل. Watch out! The floor is wet. Be careful with that cable. Mind your head. والتحذير القصير بييجي الأول لأن مفيش وقت لجملة طويلة."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "Watch out! The floor is wet.",
           "ar": "خد بالك! الأرض مبلولة."
          },
          {
           "en": "Be careful with that cable - it's live.",
           "ar": "خلي بالك من الكابل ده - فيه كهربا."
          },
          {
           "en": "Mind your head. The ceiling is low here.",
           "ar": "خلي بالك من دماغك. السقف واطي هنا."
          },
          {
           "en": "Don't stand there. That's the emergency exit.",
           "ar": "متقفش هناك. ده مخرج الطوارئ."
          }
         ]
        },
        {
         "t": "note",
         "en": "Mind your head is the fixed phrase for a low ceiling; watch your step is for an uneven floor. Learn them as whole blocks - they are used so fast that there is no time to build them.",
         "ar": "Mind your head هي التعبير الثابت للسقف الواطي؛ وwatch your step للأرض غير المستوية. اتعلمهم بلوكات كاملة - بيتقالوا بسرعة مفيش وقت تبنيها."
        },
        {
         "t": "words",
         "items": [
          [
           "watch out",
           "خد بالك"
          ],
          [
           "be careful",
           "خلي بالك"
          ],
          [
           "mind",
           "خلي بالك من"
          ],
          [
           "danger",
           "خطر"
          ],
          [
           "dangerous",
           "خطير"
          ],
          [
           "wet floor",
           "أرض مبلولة"
          ],
          [
           "emergency exit",
           "مخرج طوارئ"
          ],
          [
           "helmet",
           "خوذة"
          ],
          [
           "gloves",
           "قفازات"
          ],
          [
           "switch off",
           "يقفل"
          ],
          [
           "injury",
           "إصابة"
          ],
          [
           "safe",
           "آمن"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Warning signs are short and often use no + -ing or a noun: No smoking. No entry. Danger: high voltage. Reading them fast is a safety skill, and every workplace has them in English even in Arabic-speaking countries.",
         "ar": "لافتات التحذير قصيرة وغالبًا بـ no + ing أو اسم: No smoking. No entry. Danger: high voltage. قراءتهم بسرعة مهارة سلامة، وكل مكان شغل فيه لافتات إنجليزي حتى في البلاد العربية."
        },
        {
         "t": "ex",
         "title": {
          "ar": "لافتات",
          "en": "Signs"
         },
         "lines": [
          {
           "en": "Danger: high voltage. Do not touch.",
           "ar": "خطر: جهد عالي. ممنوع اللمس."
          },
          {
           "en": "Safety helmets must be worn in this area.",
           "ar": "لازم لبس الخوذة في المنطقة دي."
          },
          {
           "en": "Emergency exit - keep clear.",
           "ar": "مخرج طوارئ - متحطش حاجة قدامه."
          },
          {
           "en": "Wet floor. Please mind your step.",
           "ar": "أرض مبلولة. خلي بالك من خطوتك."
          }
         ]
        },
        {
         "t": "note",
         "en": "If an accident happens, the sentences you need are short: Are you all right? Call an ambulance. Don't move him. I'll get the first-aid box. Learn them before you need them.",
         "ar": "لو حصل حادث، الجُمل اللي هتحتاجها قصيرة: Are you all right? Call an ambulance. Don't move him. I'll get the first-aid box. اتعلمها قبل ما تحتاجها."
        },
        {
         "t": "p",
         "en": "A written sign uses must or no + -ing; a person warning another person uses the imperative. So the wall says Safety helmets must be worn, and the supervisor says Put your helmet on. Both are right, and each belongs to its place.",
         "ar": "اللافتة المكتوبة بتستخدم must أو no + ing؛ والشخص اللي بيحذر شخص بيستخدم صيغة الأمر. فالحطة بتقول Safety helmets must be worn، والمشرف بيقول Put your helmet on. الاتنين صح، وكل واحد مكانه."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "___ out! The floor is wet.",
          "en": "___ out! The floor is wet."
         },
         "opts": [
          "Watch",
          "Look",
          "See",
          "Mind"
         ],
         "a": 0,
         "why": {
          "ar": "Watch out! هي التحذير الثابت.",
          "en": "Watch out! is the fixed warning."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ your head - the ceiling is low.",
          "en": "___ your head - the ceiling is low."
         },
         "opts": [
          "Mind",
          "Watch",
          "Care",
          "Look"
         ],
         "a": 0,
         "why": {
          "ar": "Mind your head للسقف الواطي.",
          "en": "Mind your head is for a low ceiling."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ smoking.",
          "en": "___ smoking."
         },
         "opts": [
          "No",
          "Not",
          "Don't",
          "None"
         ],
         "a": 0,
         "why": {
          "ar": "اللافتات بـ No + ing.",
          "en": "Signs use No + -ing."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Safety helmets must ___ worn here.",
          "en": "Safety helmets must ___ worn here."
         },
         "opts": [
          "be",
          "is",
          "are",
          "being"
         ],
         "a": 0,
         "why": {
          "ar": "must be + past participle.",
          "en": "must be + past participle."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Be ___ with that cable. (حذر)",
          "en": "Complete: Be ___ with that cable."
         },
         "a": [
          "careful"
         ],
         "why": {
          "ar": "Be careful with.",
          "en": "Be careful with."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Keep ___ - this is the emergency exit.",
          "en": "Complete: Keep ___ - this is the emergency exit."
         },
         "a": [
          "clear"
         ],
         "why": {
          "ar": "keep clear = سيبه فاضي.",
          "en": "keep clear means leave it empty."
         }
        }
       ]
      },
      {
       "id": "e50",
       "mins": 13,
       "title": {
        "ar": "امشي على طول ولف يمين: التوجيه",
        "en": "Go straight and turn right: giving directions"
       },
       "goal": {
        "ar": "توصف الطريق لمكان في خمس جُمل، وتفهم وصف حد ليك.",
        "en": "Describe the way to a place in five sentences, and follow someone else's directions."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Directions use the imperative: Go straight. Turn left. Take the second street. It's on your right. Landmarks make it clear: opposite the mosque, next to the bank, behind the school.",
         "ar": "التوجيه بصيغة الأمر: Go straight. Turn left. Take the second street. It's on your right. والمعالم بتوضح: opposite the mosque، next to the bank، behind the school."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "Go straight for about two hundred metres.",
           "ar": "امشي على طول حوالي ميتين متر."
          },
          {
           "en": "Turn right at the traffic lights.",
           "ar": "لف يمين عند الإشارة."
          },
          {
           "en": "Take the second street on the left.",
           "ar": "خد تاني شارع على الشمال."
          },
          {
           "en": "The centre is on your right, opposite the pharmacy.",
           "ar": "المركز على يمينك، قصاد الصيدلية."
          }
         ]
        },
        {
         "t": "tbl",
         "head": [
          "Phrase",
          "Meaning"
         ],
         "rows": [
          [
           "opposite",
           "in front of, across from"
          ],
          [
           "next to / beside",
           "at the side of"
          ],
          [
           "behind",
           "at the back of"
          ],
          [
           "between",
           "in the middle of two things"
          ],
          [
           "at the end of",
           "where the street finishes"
          ],
          [
           "on the corner of",
           "where two streets meet"
          ]
         ]
        },
        {
         "t": "note",
         "en": "Take the second street on the left means skip the first one. On the left describes where it is; to the left can describe a turn. Take the second on the left, turn to the left.",
         "ar": "Take the second street on the left معناها سيب أول شارع. وon the left بتوصف المكان؛ وto the left ممكن توصف اللفة. Take the second on the left، turn to the left."
        },
        {
         "t": "words",
         "items": [
          [
           "go straight",
           "امشي على طول"
          ],
          [
           "turn left",
           "لف شمال"
          ],
          [
           "turn right",
           "لف يمين"
          ],
          [
           "traffic lights",
           "إشارة مرور"
          ],
          [
           "roundabout",
           "دوار"
          ],
          [
           "opposite",
           "قصاد"
          ],
          [
           "next to",
           "جنب"
          ],
          [
           "behind",
           "ورا"
          ],
          [
           "between",
           "بين"
          ],
          [
           "corner",
           "ناصية"
          ],
          [
           "metres",
           "متر"
          ],
          [
           "near",
           "قريب"
          ]
         ]
        },
        {
         "t": "p",
         "en": "When you are lost, ask a question with a full sentence: Excuse me, could you tell me how to get to the station? Then repeat the key steps back: So, straight and then left at the lights?",
         "ar": "لما تتوه، اسأل بجملة كاملة: Excuse me, could you tell me how to get to the station? وبعدها كرر الخطوات المهمة: So, straight and then left at the lights?"
        },
        {
         "t": "ex",
         "title": {
          "ar": "واحد بيسأل",
          "en": "Someone asking"
         },
         "lines": [
          {
           "en": "Excuse me, how do I get to the training centre?",
           "ar": "لو سمحت، أوصل مركز التدريب إزاي؟"
          },
          {
           "en": "Go straight, then take the first right after the bridge.",
           "ar": "امشي على طول، وبعدين خد أول يمين بعد الكوبري."
          },
          {
           "en": "Is it far?",
           "ar": "بعيد؟"
          },
          {
           "en": "No, about five minutes on foot.",
           "ar": "لأ، حوالي خمس دقايق مشي."
          }
         ]
        },
        {
         "t": "note",
         "en": "on foot, by car, by bus, by taxi: no a and no the. And it takes five minutes, not it needs five minutes, when you talk about travel time.",
         "ar": "on foot، by car، by bus، by taxi: من غير a أو the. وبتقول it takes five minutes، مش it needs five minutes، لما تتكلم عن وقت الطريق."
        },
        {
         "t": "p",
         "en": "Directions spoken too fast are useless, so give three steps and stop: straight, then right at the lights, then it's on your left. Three is what a person can hold in their head while walking.",
         "ar": "التوجيه اللي بيتقال بسرعة مش مفيد، فادي تلات خطوات واقف: straight، then right at the lights، then it's on your left. التلاتة هما اللي الشخص يقدر يشيلهم في دماغه وهو ماشي."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "___ straight for two hundred metres.",
          "en": "___ straight for two hundred metres."
         },
         "opts": [
          "Go",
          "Going",
          "To go",
          "Goes"
         ],
         "a": 0,
         "why": {
          "ar": "توجيه ← فعل مجرد.",
          "en": "Directions use the plain verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "The bank is ___ the mosque. (قصاد)",
          "en": "The bank is ___ the mosque."
         },
         "opts": [
          "opposite",
          "next",
          "behind of",
          "between"
         ],
         "a": 0,
         "why": {
          "ar": "opposite = قصاد.",
          "en": "opposite means facing."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Turn right ___ the traffic lights.",
          "en": "Turn right ___ the traffic lights."
         },
         "opts": [
          "at",
          "in",
          "on",
          "to"
         ],
         "a": 0,
         "why": {
          "ar": "at عند النقطة.",
          "en": "at marks the point."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "It's about five minutes ___ foot.",
          "en": "It's about five minutes ___ foot."
         },
         "opts": [
          "on",
          "by",
          "in",
          "at"
         ],
         "a": 0,
         "why": {
          "ar": "on foot.",
          "en": "on foot."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Take the second street ___ the left.",
          "en": "Complete: Take the second street ___ the left."
         },
         "a": [
          "on"
         ],
         "why": {
          "ar": "on the left.",
          "en": "on the left."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: The centre is ___ to the pharmacy. (جنب)",
          "en": "Complete: The centre is ___ to the pharmacy."
         },
         "a": [
          "next"
         ],
         "why": {
          "ar": "next to = جنب.",
          "en": "next to means beside."
         }
        }
       ]
      },
      {
       "id": "e51",
       "mins": 13,
       "title": {
        "ar": "أوضح وأعيد: لو حد مش فاهم",
        "en": "Making it clear: when someone does not understand"
       },
       "goal": {
        "ar": "تعيد الشرح بطريقة تانية لما حد ميفهمش، وتتأكد إن المعلومة وصلت.",
        "en": "Explain again a different way when someone does not understand, and check that the message arrived."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Repeating the same words louder does not help. Say it differently: Let me put it another way. In other words, the machine stops when the door opens. For example, if you open the door now, the machine stops.",
         "ar": "تكرار نفس الكلمات بصوت أعلى مش بيساعد. قولها بطريقة تانية: Let me put it another way. In other words, the machine stops when the door opens. For example, if you open the door now, the machine stops."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "Let me put it another way.",
           "ar": "خليني أقولها بطريقة تانية."
          },
          {
           "en": "In other words, the form is not complete.",
           "ar": "بعبارة تانية، الاستمارة مش كاملة."
          },
          {
           "en": "For example, if the date is missing, we can't accept it.",
           "ar": "مثلاً، لو التاريخ ناقص، مش نقدر نقبلها."
          },
          {
           "en": "Does that make sense?",
           "ar": "الكلام واضح؟"
          }
         ]
        },
        {
         "t": "note",
         "en": "Does that make sense? checks understanding without blaming anyone. Do you understand? can sound like you think the person is slow, especially to a customer or a senior colleague.",
         "ar": "Does that make sense? بتتأكد من الفهم من غير ما تلوم حد. وDo you understand? ممكن تسمع كأنك فاكر الشخص بطيء، خصوصًا مع عميل أو زميل أكبر."
        },
        {
         "t": "words",
         "items": [
          [
           "in other words",
           "بعبارة تانية"
          ],
          [
           "for example",
           "مثلاً"
          ],
          [
           "explain",
           "يشرح"
          ],
          [
           "meaning",
           "معنى"
          ],
          [
           "clear",
           "واضح"
          ],
          [
           "confused",
           "مشوش"
          ],
          [
           "make sense",
           "يبقى مفهوم"
          ],
          [
           "again",
           "تاني"
          ],
          [
           "simply",
           "ببساطة"
          ],
          [
           "detail",
           "تفصيل"
          ],
          [
           "example",
           "مثال"
          ],
          [
           "understand",
           "يفهم"
          ]
         ]
        },
        {
         "t": "p",
         "en": "A good explanation goes from the general to the detail: This machine cuts metal. It has two blades. The top blade moves down. If the guard is open, the blade stops.",
         "ar": "الشرح الكويس بيمشي من العام للتفصيل: This machine cuts metal. It has two blades. The top blade moves down. If the guard is open, the blade stops."
        },
        {
         "t": "ex",
         "title": {
          "ar": "شرح ماكينة",
          "en": "Explaining a machine"
         },
         "lines": [
          {
           "en": "This machine cuts metal sheets.",
           "ar": "الماكينة دي بتقطع صفايح معدن."
          },
          {
           "en": "It has two blades, one on top and one below.",
           "ar": "فيها سكينتين، واحدة فوق وواحدة تحت."
          },
          {
           "en": "The top blade moves down when you press the pedal.",
           "ar": "السكينة العلوية بتنزل لما تدوس على الدواسة."
          },
          {
           "en": "If the guard is open, the blade stops. That's the safety system.",
           "ar": "لو الحاجز مفتوح، السكينة تقف. ده نظام الأمان."
          }
         ]
        },
        {
         "t": "note",
         "en": "When you explain a problem to a technician, give three facts: what happens, when it happens, and what you already tried. That saves a visit.",
         "ar": "لما تشرح مشكلة لفني، ادي تلات معلومات: بيحصل إيه، بيحصل إمتى، وإيه اللي جربته. ده بيوفر زيارة."
        },
        {
         "t": "p",
         "en": "If the second explanation fails too, do not repeat it a third time. Change the channel: Shall I write it down for you? or Let me show you. A drawing or a written note settles in ten seconds what five minutes of talking did not.",
         "ar": "لو الشرح التاني فشل كمان، متعيدهوش تالت مرة. غيّر الوسيلة: Shall I write it down for you? أو Let me show you. رسمة أو ورقة بتحسم في عشر ثواني اللي خمس دقايق كلام محسمتهوش."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "Let me put it ___ way.",
          "en": "Let me put it ___ way."
         },
         "opts": [
          "another",
          "other",
          "the other",
          "others"
         ],
         "a": 0,
         "why": {
          "ar": "another way.",
          "en": "another way."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "___ other words, the form is not complete.",
          "en": "___ other words, the form is not complete."
         },
         "opts": [
          "In",
          "On",
          "At",
          "By"
         ],
         "a": 0,
         "why": {
          "ar": "In other words.",
          "en": "In other words."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Does that make ___?",
          "en": "Does that make ___?"
         },
         "opts": [
          "sense",
          "meaning",
          "clear",
          "understand"
         ],
         "a": 0,
         "why": {
          "ar": "make sense = يبقى مفهوم.",
          "en": "make sense means be understandable."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "If the guard ___ open, the blade stops.",
          "en": "If the guard ___ open, the blade stops."
         },
         "opts": [
          "is",
          "will be",
          "was",
          "be"
         ],
         "a": 0,
         "why": {
          "ar": "شرط حقيقي ← مضارع.",
          "en": "A real condition takes the present."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: The top blade moves ___ when you press the pedal. (لتحت)",
          "en": "Complete: The top blade moves ___ when you press the pedal."
         },
         "a": [
          "down"
         ],
         "why": {
          "ar": "moves down = بتنزل.",
          "en": "moves down."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: ___ example, if the date is missing, we can't accept it.",
          "en": "Complete: ___ example, if the date is missing, we can't accept it."
         },
         "a": [
          "For"
         ],
         "why": {
          "ar": "For example.",
          "en": "For example."
         }
        }
       ]
      },
      {
       "id": "e52",
       "mins": 14,
       "title": {
        "ar": "المقاس والكمية: كام و قد إيه",
        "en": "Size and quantity: how much and how many"
       },
       "goal": {
        "ar": "تتكلم عن المقاسات والأوزان والأعداد بدقة في الشغل.",
        "en": "Talk about sizes, weights and counts precisely at work."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Technical talk needs numbers with units: two metres long, five kilos, ten millimetres wide, three litres. The unit goes after the number, and the adjective goes after the unit: a cable two metres long.",
         "ar": "الكلام الفني محتاج أرقام مع وحدات: two metres long، five kilos، ten millimetres wide، three litres. الوحدة بعد الرقم، والصفة بعد الوحدة: a cable two metres long."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "The table is two metres long and one metre wide.",
           "ar": "الترابيزة مترين طول ومتر عرض."
          },
          {
           "en": "I need five kilos of nails.",
           "ar": "محتاج خمسة كيلو مسامير."
          },
          {
           "en": "The pipe is ten millimetres wide.",
           "ar": "الماسورة عشرة مللي عرض."
          },
          {
           "en": "We ordered three boxes, not three pieces.",
           "ar": "طلبنا تلات كراتين، مش تلات قطع."
          }
         ]
        },
        {
         "t": "tbl",
         "head": [
          "Measure",
          "Unit",
          "Example"
         ],
         "rows": [
          [
           "length",
           "metre, centimetre",
           "two metres long"
          ],
          [
           "width",
           "millimetre, centimetre",
           "ten millimetres wide"
          ],
          [
           "weight",
           "kilo, gram",
           "five kilos"
          ],
          [
           "volume",
           "litre",
           "three litres of oil"
          ],
          [
           "count",
           "piece, box, pack",
           "three boxes"
          ]
         ]
        },
        {
         "t": "note",
         "en": "how much for uncountable things (much oil, much time, much money) and how many for countable things (many boxes, many parts, many people). Getting this wrong is the mistake listeners notice most.",
         "ar": "how much للحاجات اللي مش بتتعد (much oil، much time، much money) وhow many للحاجات اللي بتتعد (many boxes، many parts، many people). الغلطة دي أكتر حاجة المستمعين بياخدوا بالهم منها."
        },
        {
         "t": "words",
         "items": [
          [
           "long",
           "طول"
          ],
          [
           "wide",
           "عرض"
          ],
          [
           "high",
           "ارتفاع"
          ],
          [
           "heavy",
           "تقيل"
          ],
          [
           "kilo",
           "كيلو"
          ],
          [
           "litre",
           "لتر"
          ],
          [
           "metre",
           "متر"
          ],
          [
           "millimetre",
           "مللي"
          ],
          [
           "piece",
           "قطعة"
          ],
          [
           "box",
           "كرتونة"
          ],
          [
           "pack",
           "باكو"
          ],
          [
           "exactly",
           "بالظبط"
          ]
         ]
        },
        {
         "t": "p",
         "en": "In speech, decimals are said point by point: 2.5 is two point five. 0.5 is nought point five or point five. A price like 12.50 is twelve fifty in shops, but twelve point five zero in a technical report.",
         "ar": "في الكلام، الأرقام العشرية بتتقال رقم رقم: 2.5 هي two point five. و0.5 هي nought point five أو point five. والسعر 12.50 بيبقى twelve fifty في المحلات، لكن twelve point five zero في تقرير فني."
        },
        {
         "t": "ex",
         "title": {
          "ar": "في المخزن",
          "en": "In the store room"
         },
         "lines": [
          {
           "en": "How many boxes do we have?",
           "ar": "عندنا كام كرتونة؟"
          },
          {
           "en": "Twelve boxes and about five kilos of screws.",
           "ar": "اتناشر كرتونة وحوالي خمسة كيلو مسامير."
          },
          {
           "en": "How much oil is left?",
           "ar": "فاضل قد إيه زيت؟"
          },
          {
           "en": "About three litres.",
           "ar": "حوالي تلات لتر."
          }
         ]
        },
        {
         "t": "note",
         "en": "a few means a small number (a few boxes), a little means a small amount (a little oil). few and little without a are negative: few boxes means almost none.",
         "ar": "a few = عدد صغير (a few boxes)، وa little = كمية صغيرة (a little oil). وfew وlittle من غير a بيكونوا سلبيين: few boxes معناها تقريبًا مفيش."
        },
        {
         "t": "p",
         "en": "A number without a unit is not a measurement: five of what, ten of what? In a workshop, always say the unit and the dimension: ten millimetres wide, two metres long, five kilos. The wrong unit has cost more than one machine.",
         "ar": "الرقم من غير وحدة مش مقاس: خمسة إيه، عشرة إيه؟ في الورشة قول الوحدة والبُعد دايمًا: ten millimetres wide، two metres long، five kilos. والوحدة الغلط كلفت أكتر من ماكينة."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "How ___ boxes do we have?",
          "en": "How ___ boxes do we have?"
         },
         "opts": [
          "many",
          "much",
          "long",
          "far"
         ],
         "a": 0,
         "why": {
          "ar": "boxes بتتعد ← many.",
          "en": "boxes is countable, so many."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "How ___ oil is left?",
          "en": "How ___ oil is left?"
         },
         "opts": [
          "many",
          "much",
          "long",
          "wide"
         ],
         "a": 1,
         "why": {
          "ar": "oil مش بتتعد ← much.",
          "en": "oil is uncountable, so much."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "The table is two metres ___.",
          "en": "The table is two metres ___."
         },
         "opts": [
          "long",
          "length",
          "wide",
          "heavy"
         ],
         "a": 0,
         "why": {
          "ar": "الطول ← long.",
          "en": "Length takes long."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I need ___ kilos of nails.",
          "en": "I need ___ kilos of nails."
         },
         "opts": [
          "five",
          "fifth",
          "fives",
          "the five"
         ],
         "a": 0,
         "why": {
          "ar": "عدد + جمع.",
          "en": "A number with a plural noun."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: The pipe is ten millimetres ___. (عرض)",
          "en": "Complete: The pipe is ten millimetres ___."
         },
         "a": [
          "wide"
         ],
         "why": {
          "ar": "العرض ← wide.",
          "en": "Width takes wide."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: We have a ___ boxes left. (عدد صغير)",
          "en": "Complete: We have a ___ boxes left."
         },
         "a": [
          "few"
         ],
         "why": {
          "ar": "a few + جمع.",
          "en": "a few takes a plural noun."
         }
        }
       ]
      }
     ]
    },
    {
     "id": "e-u12",
     "title": {
      "ar": "الوحدة 12 — وصف الناس والأماكن",
      "en": "Unit 12 — Describing people and places"
     },
     "lessons": [
      {
       "id": "e53",
       "mins": 13,
       "title": {
        "ar": "شكله إيه؟ وصف الشكل",
        "en": "What does he look like? Appearance"
       },
       "goal": {
        "ar": "توصف شكل شخص بدقة كفاية إن حد تاني يعرفه، وتفهم وصف مكتوب.",
        "en": "Describe someone precisely enough for another person to recognise them, and understand a written description."
       },
       "blocks": [
        {
         "t": "p",
         "en": "What does he look like? asks about appearance. What is he like? asks about personality. The two questions are different, and the answers do not mix: He's tall and thin / He's quiet and helpful.",
         "ar": "What does he look like? سؤال عن الشكل. What is he like? سؤال عن الطبع. السؤالين مختلفين، والإجابات مش بتتخلط: He's tall and thin / He's quiet and helpful."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "He's tall, with short black hair.",
           "ar": "هو طويل، شعره قصير أسود."
          },
          {
           "en": "She's about thirty, with glasses.",
           "ar": "هي حوالي التلاتين، وبتلبس نضارة."
          },
          {
           "en": "He's wearing a blue shirt and a grey jacket.",
           "ar": "لابس قميص أزرق وجاكيت رمادي."
          },
          {
           "en": "He has a small beard.",
           "ar": "عنده دقن صغيرة."
          }
         ]
        },
        {
         "t": "tbl",
         "head": [
          "Trait",
          "Words"
         ],
         "rows": [
          [
           "height",
           "tall, short, medium height"
          ],
          [
           "build",
           "thin, slim, heavy, strong"
          ],
          [
           "hair",
           "short, long, straight, curly, grey, bald"
          ],
          [
           "age",
           "young, middle-aged, about forty"
          ],
          [
           "other",
           "glasses, a beard, a moustache, a scar"
          ]
         ]
        },
        {
         "t": "note",
         "en": "be + adjective for the body (he is tall), have + noun for the features (he has a beard, he has long hair). Wearing is for clothes and glasses: he's wearing glasses.",
         "ar": "be + صفة للجسم (he is tall)، وhave + اسم للملامح (he has a beard، he has long hair). وwearing للهدوم والنضارة: he's wearing glasses."
        },
        {
         "t": "words",
         "items": [
          [
           "tall",
           "طويل"
          ],
          [
           "short",
           "قصير"
          ],
          [
           "thin",
           "رفيع"
          ],
          [
           "slim",
           "نحيف"
          ],
          [
           "heavy",
           "تقيل"
          ],
          [
           "hair",
           "شعر"
          ],
          [
           "beard",
           "دقن"
          ],
          [
           "glasses",
           "نضارة"
          ],
          [
           "bald",
           "أصلع"
          ],
          [
           "wearing",
           "لابس"
          ],
          [
           "about",
           "حوالي"
          ],
          [
           "medium",
           "متوسط"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Order the description from general to specific: age, height, build, hair, then clothes. A listener builds the picture in that order, and a description that jumps around is hard to follow.",
         "ar": "رتب الوصف من العام للخاص: السن، الطول، البنية، الشعر، وبعدها الهدوم. المستمع بيبني الصورة بالترتيب ده، والوصف اللي بيقفز بيبقى صعب تتابعه."
        },
        {
         "t": "ex",
         "title": {
          "ar": "وصف للتعرف",
          "en": "A description to recognise someone"
         },
         "lines": [
          {
           "en": "I'm meeting a new colleague at the station.",
           "ar": "هقابل زميل جديد في المحطة."
          },
          {
           "en": "What does he look like?",
           "ar": "شكله إيه؟"
          },
          {
           "en": "He's about forty, medium height, with grey hair and glasses. He'll be wearing a dark jacket.",
           "ar": "حوالي الأربعين، متوسط الطول، شعره رمادي وبيلبس نضارة. هيكون لابس جاكيت غامق."
          },
          {
           "en": "That's clear. I'll find him.",
           "ar": "واضح. هلاقيه."
          }
         ]
        },
        {
         "t": "note",
         "en": "Avoid describing people by nationality or religion when you can describe something they chose: the blue jacket, the tall man with the bag. It is more accurate and it is more polite.",
         "ar": "اتجنب وصف الناس بالجنسية أو الدين لما تقدر توصف حاجة اختاروها: the blue jacket، the tall man with the bag. ده أدق وأكثر أدبًا."
        },
        {
         "t": "p",
         "en": "A description that starts with clothes is hard to follow, because clothes change by the hour. Start with what does not change: age, height, build, hair. Then the clothes. The listener builds a face first, and the jacket confirms it.",
         "ar": "الوصف اللي بيبدأ بالهدوم صعب تتابعه، لأن الهدوم بتتغير كل ساعة. ابدأ باللي مبيتغيرش: السن، الطول، البنية، الشعر. وبعدها الهدوم. المستمع بيبني الوش الأول، والجاكيت بيأكد."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "What does he ___ like?",
          "en": "What does he ___ like?"
         },
         "opts": [
          "look",
          "looks",
          "looking",
          "looked"
         ],
         "a": 0,
         "why": {
          "ar": "بعد does الفعل مصدر: look.",
          "en": "After does the verb stays plain: look."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "She ___ long black hair.",
          "en": "She ___ long black hair."
         },
         "opts": [
          "has",
          "have",
          "is",
          "wears"
         ],
         "a": 0,
         "why": {
          "ar": "الملامح بـ has.",
          "en": "Features use has."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "He is ___ a blue shirt.",
          "en": "He is ___ a blue shirt."
         },
         "opts": [
          "wearing",
          "wear",
          "wears",
          "wore"
         ],
         "a": 0,
         "why": {
          "ar": "is + wearing.",
          "en": "is + wearing."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "He's ___ height, about one metre seventy.",
          "en": "He's ___ height, about one metre seventy."
         },
         "opts": [
          "medium",
          "middle",
          "average of",
          "normal"
         ],
         "a": 0,
         "why": {
          "ar": "medium height.",
          "en": "medium height."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: She ___ glasses. (بتلبس)",
          "en": "Complete: She ___ glasses."
         },
         "a": [
          "wears"
         ],
         "why": {
          "ar": "she + wears.",
          "en": "she takes wears."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: He's about forty ___ old. (سنة)",
          "en": "Complete: He's about forty ___ old."
         },
         "a": [
          "years"
         ],
         "why": {
          "ar": "years old.",
          "en": "years old."
         }
        }
       ]
      },
      {
       "id": "e54",
       "mins": 13,
       "title": {
        "ar": "شخصيته إيه؟ الطبع في الشغل",
        "en": "What is he like? Character at work"
       },
       "goal": {
        "ar": "توصف طبع حد في الشغل بالكلمات الصح، وتتكلم عن نفسك بصدق.",
        "en": "Describe someone's character at work with the right words, and talk about yourself honestly."
       },
       "blocks": [
        {
         "t": "p",
         "en": "What is he like? asks about character, and the answers are adjectives: He's calm, organised and easy to work with. She's hard-working but a little quiet.",
         "ar": "What is he like? سؤال عن الطبع، والإجابة صفات: He's calm, organised and easy to work with. She's hard-working but a little quiet."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "He's very organised. He plans everything.",
           "ar": "منظّم جدًا. بيخطط كل حاجة."
          },
          {
           "en": "She's patient with customers.",
           "ar": "صبورة مع العملاء."
          },
          {
           "en": "He's hard-working but he doesn't like meetings.",
           "ar": "مجتهد بس مش بيحب الاجتماعات."
          },
          {
           "en": "She's easy to work with.",
           "ar": "سهل تشتغل معاها."
          }
         ]
        },
        {
         "t": "tbl",
         "head": [
          "Positive",
          "Opposite",
          "Arabic"
         ],
         "rows": [
          [
           "organised",
           "disorganised",
           "منظّم"
          ],
          [
           "patient",
           "impatient",
           "صبور"
          ],
          [
           "reliable",
           "unreliable",
           "موثوق"
          ],
          [
           "hard-working",
           "lazy",
           "مجتهد"
          ],
          [
           "calm",
           "nervous",
           "هادي"
          ],
          [
           "honest",
           "dishonest",
           "صادق"
          ]
         ]
        },
        {
         "t": "note",
         "en": "easy to work with, good with people, good at numbers: the preposition changes with the phrase. Learn each one whole, because a wrong preposition is what listeners notice first.",
         "ar": "easy to work with، good with people، good at numbers: حرف الجر بيتغير مع التعبير. اتعلم كل واحد كوحدة، لأن حرف الجر الغلط هو أول حاجة المستمع بياخد باله منها."
        },
        {
         "t": "words",
         "items": [
          [
           "organised",
           "منظّم"
          ],
          [
           "patient",
           "صبور"
          ],
          [
           "reliable",
           "موثوق"
          ],
          [
           "hard-working",
           "مجتهد"
          ],
          [
           "calm",
           "هادي"
          ],
          [
           "honest",
           "صادق"
          ],
          [
           "quiet",
           "هادي الطباع"
          ],
          [
           "helpful",
           "بيحب يساعد"
          ],
          [
           "careful",
           "دقيق"
          ],
          [
           "confident",
           "واثق"
          ],
          [
           "polite",
           "مؤدب"
          ],
          [
           "serious",
           "جدي"
          ]
         ]
        },
        {
         "t": "p",
         "en": "In an interview, describe a trait with an example: I'm organised - I keep a list of every order and I check it twice a day. The adjective alone is a claim; the example is evidence.",
         "ar": "في المقابلة، اوصف صفة مع مثال: I'm organised - I keep a list of every order and I check it twice a day. الصفة لوحدها ادعاء؛ والمثال دليل."
        },
        {
         "t": "ex",
         "title": {
          "ar": "في المقابلة",
          "en": "In an interview"
         },
         "lines": [
          {
           "en": "How would your colleagues describe you?",
           "ar": "زمايلك هيوصفوك إزاي؟"
          },
          {
           "en": "I think they'd say I'm reliable and calm under pressure.",
           "ar": "أعتقد هيقولوا إني موثوق وهادي تحت الضغط."
          },
          {
           "en": "Can you give me an example?",
           "ar": "تقدر تديني مثال؟"
          },
          {
           "en": "Last month we had a delivery problem and I stayed until we solved it.",
           "ar": "الشهر اللي فات كان عندنا مشكلة في التسليم وقعدت لحد ما حلّيناها."
          }
         ]
        },
        {
         "t": "note",
         "en": "For a weakness, choose something real and small, and say what you do about it: I'm a little impatient when things are slow, so I set small deadlines for myself.",
         "ar": "لنقطة الضعف، اختار حاجة حقيقية وصغيرة، وقول بتعمل إيه فيها: I'm a little impatient when things are slow, so I set small deadlines for myself."
        },
        {
         "t": "p",
         "en": "An adjective on its own is an opinion; an adjective with an example is a fact. He's organised is a claim. He keeps a list of every order and checks it twice a day is evidence, and the interviewer remembers the second one.",
         "ar": "الصفة لوحدها رأي؛ والصفة مع مثال حقيقة. He's organised ادعاء. وHe keeps a list of every order and checks it twice a day دليل، واللي بيعمل المقابلة بيفتكر التانية."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "What is she ___?",
          "en": "What is she ___?"
         },
         "opts": [
          "like",
          "look",
          "likes",
          "liking"
         ],
         "a": 0,
         "why": {
          "ar": "What is she like? للطبع.",
          "en": "What is she like? asks character."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "She's good ___ customers.",
          "en": "She's good ___ customers."
         },
         "opts": [
          "with",
          "at",
          "in",
          "for"
         ],
         "a": 0,
         "why": {
          "ar": "good with + ناس.",
          "en": "good with + people."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "He's good ___ numbers.",
          "en": "He's good ___ numbers."
         },
         "opts": [
          "at",
          "with",
          "on",
          "to"
         ],
         "a": 0,
         "why": {
          "ar": "good at + مهارة.",
          "en": "good at + a skill."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "She's easy to work ___.",
          "en": "She's easy to work ___."
         },
         "opts": [
          "with",
          "for",
          "at",
          "in"
         ],
         "a": 0,
         "why": {
          "ar": "work with + شخص.",
          "en": "work with + a person."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: He's hard-___ and never late. (مجتهد)",
          "en": "Complete: He's hard-___ and never late."
         },
         "a": [
          "working"
         ],
         "why": {
          "ar": "hard-working.",
          "en": "hard-working."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I'm ___ under pressure. (هادي)",
          "en": "Complete: I'm ___ under pressure."
         },
         "a": [
          "calm"
         ],
         "why": {
          "ar": "calm under pressure.",
          "en": "calm under pressure."
         }
        }
       ]
      },
      {
       "id": "e55",
       "mins": 14,
       "title": {
        "ar": "أرخص وأسرع: المقارنة",
        "en": "Cheaper and faster: comparing two things"
       },
       "goal": {
        "ar": "تقارن بين حاجتين أو مكانين بالسعر والسرعة والجودة.",
        "en": "Compare two things, places or options by price, speed and quality."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Short adjectives add -er: cheap - cheaper, fast - faster, big - bigger. Longer adjectives take more: expensive - more expensive. The second item follows than: This one is cheaper than that one.",
         "ar": "الصفات القصيرة بتاخد er: cheap - cheaper، fast - faster، big - bigger. والصفات الطويلة بتاخد more: expensive - more expensive. والعنصر التاني بعد than: This one is cheaper than that one."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "The bus is cheaper than the taxi.",
           "ar": "الاتوبيس أرخص من التاكسي."
          },
          {
           "en": "This laptop is more expensive than that one.",
           "ar": "اللابتوب ده أغلى من ده."
          },
          {
           "en": "My new workshop is bigger but darker.",
           "ar": "ورشتي الجديدة أكبر بس أغمق."
          },
          {
           "en": "The morning shift is quieter than the evening shift.",
           "ar": "وردية الصبح أهدى من وردية المسا."
          }
         ]
        },
        {
         "t": "tbl",
         "head": [
          "Adjective",
          "Comparative",
          "Rule"
         ],
         "rows": [
          [
           "cheap",
           "cheaper",
           "add -er"
          ],
          [
           "big",
           "bigger",
           "double the consonant"
          ],
          [
           "easy",
           "easier",
           "y becomes ier"
          ],
          [
           "expensive",
           "more expensive",
           "more + adjective"
          ],
          [
           "good",
           "better",
           "irregular"
          ],
          [
           "bad",
           "worse",
           "irregular"
          ]
         ]
        },
        {
         "t": "note",
         "en": "Never use both: more cheaper and more bigger are wrong. One comparative marker per adjective. This mistake is very common and very noticeable.",
         "ar": "متستخدمش الاتنين مع بعض: more cheaper وmore bigger غلط. علامة مقارنة واحدة لكل صفة. الغلطة دي شائعة وواضحة جدًا."
        },
        {
         "t": "words",
         "items": [
          [
           "cheaper",
           "أرخص"
          ],
          [
           "more expensive",
           "أغلى"
          ],
          [
           "faster",
           "أسرع"
          ],
          [
           "slower",
           "أبطأ"
          ],
          [
           "bigger",
           "أكبر"
          ],
          [
           "smaller",
           "أصغر"
          ],
          [
           "better",
           "أحسن"
          ],
          [
           "worse",
           "أوحش"
          ],
          [
           "quieter",
           "أهدى"
          ],
          [
           "than",
           "من"
          ],
          [
           "much",
           "بكتير"
          ],
          [
           "a little",
           "شويّة"
          ]
         ]
        },
        {
         "t": "p",
         "en": "To show how big the difference is, put much or a little before the comparative: much cheaper, a little more expensive. Without it the comparison sounds flat.",
         "ar": "عشان توضح حجم الفرق، حط much أو a little قبل المقارنة: much cheaper، a little more expensive. من غيرها المقارنة بتسمع مسطحة."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مقارنة عرضين",
          "en": "Comparing two offers"
         },
         "lines": [
          {
           "en": "Supplier A is cheaper, but supplier B delivers faster.",
           "ar": "المورد أ أرخص، بس المورد ب يوصّل أسرع."
          },
          {
           "en": "How much cheaper is A?",
           "ar": "أ أرخص بقد إيه؟"
          },
          {
           "en": "About ten percent, but delivery takes a week longer.",
           "ar": "حوالي عشرة في المية، بس التسليم بياخد أسبوع زيادة."
          },
          {
           "en": "Then B is better for us this month.",
           "ar": "يبقى ب أحسن لينا الشهر ده."
          }
         ]
        },
        {
         "t": "note",
         "en": "as … as compares two things that are equal: The bus is as fast as the train. not as … as means less: The bus isn't as fast as the train.",
         "ar": "as … as بتقارن حاجتين متساويتين: The bus is as fast as the train. وnot as … as معناها أقل: The bus isn't as fast as the train."
        },
        {
         "t": "p",
         "en": "Compare like with like: two prices, two machines, two people. This machine is cheaper than that one, not cheaper than last year's budget. When the two sides are different kinds of thing, the sentence has no meaning.",
         "ar": "قارن حاجة بحاجة من نفس النوع: سعرين، ماكينتين، شخصين. This machine is cheaper than that one، مش cheaper than last year's budget. ولما الطرفين يكونوا حاجات مختلفة، الجملة تبقى بلا معنى."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "The bus is ___ than the taxi.",
          "en": "The bus is ___ than the taxi."
         },
         "opts": [
          "cheap",
          "cheaper",
          "more cheap",
          "cheapest"
         ],
         "a": 1,
         "why": {
          "ar": "صفة قصيرة + er.",
          "en": "A short adjective takes -er."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "This laptop is ___ expensive than that one.",
          "en": "This laptop is ___ expensive than that one."
         },
         "opts": [
          "more",
          "most",
          "much",
          "many"
         ],
         "a": 0,
         "why": {
          "ar": "صفة طويلة ← more.",
          "en": "A long adjective takes more."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "My new workshop is ___ than the old one.",
          "en": "My new workshop is ___ than the old one."
         },
         "opts": [
          "bigger",
          "more big",
          "biggest",
          "big"
         ],
         "a": 0,
         "why": {
          "ar": "الحرف بيتضاعف: bigger.",
          "en": "The consonant doubles: bigger."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "The service here is ___ than before.",
          "en": "The service here is ___ than before."
         },
         "opts": [
          "better",
          "more good",
          "gooder",
          "best"
         ],
         "a": 0,
         "why": {
          "ar": "good ← better.",
          "en": "good becomes better."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: This one is much ___ (cheap) than that one.",
          "en": "Complete: This one is much ___ (cheap) than that one."
         },
         "a": [
          "cheaper"
         ],
         "why": {
          "ar": "much + مقارنة.",
          "en": "much + comparative."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: The bus isn't as fast ___ the train.",
          "en": "Complete: The bus isn't as fast ___ the train."
         },
         "a": [
          "as"
         ],
         "why": {
          "ar": "as … as.",
          "en": "as … as."
         }
        }
       ]
      },
      {
       "id": "e56",
       "mins": 13,
       "title": {
        "ar": "الأحسن في السوق: التفضيل",
        "en": "The best in the market: superlatives"
       },
       "goal": {
        "ar": "تقول إن حاجة هي الأفضل أو الأرخص في مجموعة، وتختار بين بدائل.",
        "en": "Say something is the best or the cheapest in a group, and choose between options."
       },
       "blocks": [
        {
         "t": "p",
         "en": "The superlative compares one thing with the whole group: the cheapest, the most reliable, the best. Use the with it: This is the cheapest option. For a place or time, use in: the biggest company in Egypt.",
         "ar": "التفضيل بيقارن حاجة بالمجموعة كلها: the cheapest، the most reliable، the best. وبياخد the: This is the cheapest option. وللمكان أو الزمن، استخدم in: the biggest company in Egypt."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "This is the cheapest option.",
           "ar": "ده أرخص اختيار."
          },
          {
           "en": "She's the most experienced technician in the workshop.",
           "ar": "هي أكتر فني خبرة في الورشة."
          },
          {
           "en": "It was the busiest day of the month.",
           "ar": "كان أكثر يوم مشغول في الشهر."
          },
          {
           "en": "That's the best solution we have.",
           "ar": "ده أحسن حل عندنا."
          }
         ]
        },
        {
         "t": "tbl",
         "head": [
          "Adjective",
          "Superlative"
         ],
         "rows": [
          [
           "cheap",
           "the cheapest"
          ],
          [
           "big",
           "the biggest"
          ],
          [
           "easy",
           "the easiest"
          ],
          [
           "expensive",
           "the most expensive"
          ],
          [
           "good",
           "the best"
          ],
          [
           "bad",
           "the worst"
          ]
         ]
        },
        {
         "t": "note",
         "en": "in for a place or group, of for a period or a set: the best in the market, the best of the three, the busiest day of the week. Choosing the wrong one is a small mistake that native speakers hear clearly.",
         "ar": "in للمكان أو المجموعة، وof للفترة أو مجموعة محددة: the best in the market، the best of the three، the busiest day of the week. اختيار الغلط غلطة صغيرة بس أهل اللغة بيسمعوها بوضوح."
        },
        {
         "t": "words",
         "items": [
          [
           "the cheapest",
           "الأرخص"
          ],
          [
           "the most expensive",
           "الأغلى"
          ],
          [
           "the best",
           "الأحسن"
          ],
          [
           "the worst",
           "الأوحش"
          ],
          [
           "the biggest",
           "الأكبر"
          ],
          [
           "the most reliable",
           "الأكثر موثوقية"
          ],
          [
           "option",
           "اختيار"
          ],
          [
           "market",
           "سوق"
          ],
          [
           "compare",
           "يقارن"
          ],
          [
           "recommend",
           "ينصح بـ"
          ],
          [
           "decision",
           "قرار"
          ],
          [
           "choose",
           "يختار"
          ]
         ]
        },
        {
         "t": "p",
         "en": "To recommend, give the superlative plus a reason: I'd go with the second option. It's the most reliable, and the price is close. A recommendation without a reason is just an opinion.",
         "ar": "عشان تنصح، ادي التفضيل مع سبب: I'd go with the second option. It's the most reliable, and the price is close. النصيحة من غير سبب رأي بس."
        },
        {
         "t": "ex",
         "title": {
          "ar": "اختيار مورد",
          "en": "Choosing a supplier"
         },
         "lines": [
          {
           "en": "We have three offers.",
           "ar": "عندنا تلات عروض."
          },
          {
           "en": "The first is the cheapest, but it's the slowest.",
           "ar": "الأول أرخص، بس هو الأبطأ."
          },
          {
           "en": "The third is the most reliable and the price is close to the first.",
           "ar": "التالت أكثر موثوقية وسعره قريب من الأول."
          },
          {
           "en": "I'd go with the third.",
           "ar": "أنا هختار التالت."
          }
         ]
        },
        {
         "t": "note",
         "en": "one of the + superlative + plural: one of the best workshops in Cairo. The noun stays plural after one of the, and this is one of the most useful patterns for describing a place.",
         "ar": "one of the + تفضيل + جمع: one of the best workshops in Cairo. الاسم بيفضل جمع بعد one of the، والنمط ده من أنفع الأنماط لوصف مكان."
        },
        {
         "t": "p",
         "en": "A superlative needs a group to be the best of. the cheapest in the market, the best of the three. Without the group the sentence floats: This is the cheapest says nothing until you add in which market or among which offers.",
         "ar": "التفضيل محتاج مجموعة يبقى الأفضل فيها. the cheapest in the market، the best of the three. ومن غير المجموعة الجملة بتطفو: This is the cheapest مبتقولش حاجة لحد ما تضيف في أنهي سوق أو بين أنهي عروض."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "This is ___ cheapest option.",
          "en": "This is ___ cheapest option."
         },
         "opts": [
          "the",
          "a",
          "an",
          "-"
         ],
         "a": 0,
         "why": {
          "ar": "التفضيل بياخد the.",
          "en": "Superlatives take the."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "She's the most ___ technician here.",
          "en": "She's the most ___ technician here."
         },
         "opts": [
          "experienced",
          "experience",
          "experiencing",
          "experiences"
         ],
         "a": 0,
         "why": {
          "ar": "most + صفة.",
          "en": "most + adjective."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "It's the biggest company ___ Egypt.",
          "en": "It's the biggest company ___ Egypt."
         },
         "opts": [
          "in",
          "of",
          "at",
          "on"
         ],
         "a": 0,
         "why": {
          "ar": "in + مكان.",
          "en": "in + a place."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "It was the busiest day ___ the week.",
          "en": "It was the busiest day ___ the week."
         },
         "opts": [
          "of",
          "in",
          "at",
          "for"
         ],
         "a": 0,
         "why": {
          "ar": "of + فترة.",
          "en": "of + a period."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: That's the ___ (good) solution we have.",
          "en": "Complete: That's the ___ (good) solution we have."
         },
         "a": [
          "best"
         ],
         "why": {
          "ar": "good ← best.",
          "en": "good becomes best."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: It's one of the ___ workshops in Cairo. (أحسن)",
          "en": "Complete: It's one of the ___ workshops in Cairo."
         },
         "a": [
          "best"
         ],
         "why": {
          "ar": "one of the best + جمع.",
          "en": "one of the best + plural."
         }
        }
       ]
      },
      {
       "id": "e57",
       "mins": 13,
       "title": {
        "ar": "اوصف مكان: البلد والشركة",
        "en": "Describing a place: a town and a company"
       },
       "goal": {
        "ar": "توصف مكان سكنك أو شركة تشتغل فيها في خمس جُمل مفيدة.",
        "en": "Describe your town or the company you work for in five useful sentences."
       },
       "blocks": [
        {
         "t": "p",
         "en": "A place description has four parts: where it is, what it has, what it is known for, and what you think of it. Fayoum is about a hundred kilometres from Cairo. It has a lake and a lot of farms. It's known for its pottery.",
         "ar": "وصف المكان أربع أجزاء: فين، فيه إيه، مشهور بإيه، ورأيك إيه. Fayoum is about a hundred kilometres from Cairo. It has a lake and a lot of farms. It's known for its pottery."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "My town is about two hours from Cairo.",
           "ar": "بلدتي على بعد حوالي ساعتين من القاهرة."
          },
          {
           "en": "It has a big market and a new industrial zone.",
           "ar": "فيها سوق كبير ومنطقة صناعية جديدة."
          },
          {
           "en": "It's known for its vegetables.",
           "ar": "مشهورة بخضارها."
          },
          {
           "en": "It's quiet, and I like living there.",
           "ar": "هادية، وأنا بحب العيشة فيها."
          }
         ]
        },
        {
         "t": "note",
         "en": "is known for + noun (known for its pottery), is known as + name (known as the city of water wheels). for describes the thing, as describes the label.",
         "ar": "is known for + اسم (known for its pottery)، وis known as + لقب (known as the city of water wheels). for بتوصف الحاجة، وas بتوصف اللقب."
        },
        {
         "t": "words",
         "items": [
          [
           "town",
           "بلدة"
          ],
          [
           "city",
           "مدينة"
          ],
          [
           "area",
           "منطقة"
          ],
          [
           "industrial zone",
           "منطقة صناعية"
          ],
          [
           "known for",
           "مشهور بـ"
          ],
          [
           "quiet",
           "هادي"
          ],
          [
           "crowded",
           "مزدحم"
          ],
          [
           "near",
           "قريب"
          ],
          [
           "far",
           "بعيد"
          ],
          [
           "factory",
           "مصنع"
          ],
          [
           "branch",
           "فرع"
          ],
          [
           "head office",
           "المقر الرئيسي"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Describing a company: It's a small company with about forty employees. We make furniture. We have three branches in Egypt. The head office is in Cairo. Numbers and facts beat adjectives.",
         "ar": "وصف شركة: It's a small company with about forty employees. We make furniture. We have three branches in Egypt. The head office is in Cairo. الأرقام والحقائق أقوى من الصفات."
        },
        {
         "t": "ex",
         "title": {
          "ar": "شركتي",
          "en": "My company"
         },
         "lines": [
          {
           "en": "I work for a company with about forty employees.",
           "ar": "بشتغل في شركة فيها حوالي أربعين موظف."
          },
          {
           "en": "We make furniture for hotels.",
           "ar": "بنصنع أثاث للفنادق."
          },
          {
           "en": "The factory is in an industrial zone outside the city.",
           "ar": "المصنع في منطقة صناعية برّه المدينة."
          },
          {
           "en": "We have three branches and one head office.",
           "ar": "عندنا تلات فروع ومقر رئيسي واحد."
          }
         ]
        },
        {
         "t": "note",
         "en": "there is / there are describes what a place has: There is a market near my house. There are two factories in my town. Singular takes is, plural takes are.",
         "ar": "there is / there are بتوصف اللي في المكان: There is a market near my house. There are two factories in my town. المفرد is والجمع are."
        },
        {
         "t": "p",
         "en": "To say something negative about a place without insulting the people in it, aim at the thing, not the town: The transport is difficult here, so people usually drive. It says the same fact as The town is bad and nobody has to defend where they live.",
         "ar": "عشان تقول حاجة سلبية عن مكان من غير ما تجرح أهله، صوّب على الحاجة مش على البلد: The transport is difficult here, so people usually drive. بتقول نفس الحقيقة زي The town is bad، ومحدش يضطر يدافع عن مكان عيشته."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "It's known ___ its pottery.",
          "en": "It's known ___ its pottery."
         },
         "opts": [
          "for",
          "as",
          "of",
          "by"
         ],
         "a": 0,
         "why": {
          "ar": "known for + الحاجة.",
          "en": "known for + the thing."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "There ___ two factories in my town.",
          "en": "There ___ two factories in my town."
         },
         "opts": [
          "are",
          "is",
          "have",
          "has"
         ],
         "a": 0,
         "why": {
          "ar": "جمع ← are.",
          "en": "Plural takes are."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "My town is about two hours ___ Cairo.",
          "en": "My town is about two hours ___ Cairo."
         },
         "opts": [
          "from",
          "of",
          "to",
          "at"
         ],
         "a": 0,
         "why": {
          "ar": "distance from.",
          "en": "Distance uses from."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "We have three ___ in Egypt.",
          "en": "We have three ___ in Egypt."
         },
         "opts": [
          "branches",
          "branch",
          "branchs",
          "branche"
         ],
         "a": 0,
         "why": {
          "ar": "ch ← ches.",
          "en": "ch takes -es."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: It's a small company ___ about forty employees.",
          "en": "Complete: It's a small company ___ about forty employees."
         },
         "a": [
          "with"
         ],
         "why": {
          "ar": "with = عنده.",
          "en": "with describes what it has."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: The factory is in an ___ zone. (صناعية)",
          "en": "Complete: The factory is in an ___ zone."
         },
         "a": [
          "industrial"
         ],
         "why": {
          "ar": "industrial zone.",
          "en": "industrial zone."
         }
        }
       ]
      },
      {
       "id": "e58",
       "mins": 13,
       "title": {
        "ar": "كلام صغير: قبل الاجتماع وبعده",
        "en": "Small talk: before and after the meeting"
       },
       "goal": {
        "ar": "تبدأ كلام قصير مع زميل أو عميل من غير ما تبقى متكلف، وتقفله بأدب.",
        "en": "Start short, easy conversation with a colleague or customer, and end it politely."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Small talk fills the two minutes before a meeting. Safe topics: the weather, the journey, the weekend, the traffic, the coffee. Unsafe: salary, politics, religion, someone's age or family problems.",
         "ar": "الكلام الصغير بيملا الدقيقتين قبل الاجتماع. مواضيع آمنة: الجو، الطريق، آخر الأسبوع، الزحمة، القهوة. مواضيع مش آمنة: المرتب، السياسة، الدين، سن حد، أو مشاكل بيته."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "How was your weekend?",
           "ar": "كان آخر الأسبوع إزاي؟"
          },
          {
           "en": "Not bad, thanks. And yours?",
           "ar": "مش وحش، شكرًا. وانت؟"
          },
          {
           "en": "Terrible traffic this morning.",
           "ar": "زحمة فظيعة الصبح."
          },
          {
           "en": "I know. It took me an hour to get here.",
           "ar": "أعرف. خدت مني ساعة عشان أوصل."
          }
         ]
        },
        {
         "t": "note",
         "en": "Always give the question back: And you? And yours? How about you? A question without a return is a dead end, and the other person has to start again.",
         "ar": "دائمًا رجّع السؤال: And you? And yours? How about you? السؤال من غير رجوع بيقفل الكلام، والطرف التاني يبدأ من الأول."
        },
        {
         "t": "words",
         "items": [
          [
           "weekend",
           "آخر الأسبوع"
          ],
          [
           "traffic",
           "زحمة"
          ],
          [
           "weather",
           "الجو"
          ],
          [
           "journey",
           "الطريق"
          ],
          [
           "not bad",
           "مش وحش"
          ],
          [
           "how about you",
           "وانت"
          ],
          [
           "busy",
           "مشغول"
          ],
          [
           "coffee",
           "قهوة"
          ],
          [
           "holiday",
           "عطلة"
          ],
          [
           "family",
           "عيلة"
          ],
          [
           "weather",
           "الجو"
          ],
          [
           "nice",
           "لطيف"
          ]
         ]
        },
        {
         "t": "p",
         "en": "To close small talk and start the work: Anyway, shall we start? Right, let's begin. So, about the order. A short signal word moves the conversation on without being abrupt.",
         "ar": "عشان تقفل الكلام الصغير وتبدأ الشغل: Anyway, shall we start? Right, let's begin. So, about the order. كلمة إشارة قصيرة بتنقل الكلام من غير ما تبان فجأة."
        },
        {
         "t": "ex",
         "title": {
          "ar": "قبل الاجتماع",
          "en": "Before a meeting"
         },
         "lines": [
          {
           "en": "Morning, Karim. How are you?",
           "ar": "صباح الخير، كريم. إزيك؟"
          },
          {
           "en": "Fine, thanks. Busy week?",
           "ar": "كويس، شكرًا. أسبوع مشغول؟"
          },
          {
           "en": "Very. We have three deliveries today.",
           "ar": "جدًا. عندنا تلات تسليمات النهاردة."
          },
          {
           "en": "Anyway, shall we start? The others are waiting.",
           "ar": "على العموم، نبدأ؟ الباقي مستنيين."
          }
         ]
        },
        {
         "t": "note",
         "en": "In English work culture, a short answer plus a question keeps the talk going: Not bad, a quiet weekend. How about you? A one-word answer closes it, and the other person may think you do not want to talk.",
         "ar": "في ثقافة الشغل الإنجليزية، إجابة قصيرة + سؤال بتخلي الكلام ماشي: Not bad, a quiet weekend. How about you? والإجابة بكلمة واحدة بتقفله، والطرف التاني ممكن يفتكر إنك مش عايز تتكلم."
        },
        {
         "t": "p",
         "en": "Small talk has one rule that covers the rest: give more than one word, then ask the same question back. Fine alone closes the door; Not bad, busy week - how about you? keeps it open without saying anything personal.",
         "ar": "الكلام الصغير ليه قاعدة واحدة بتغطي الباقي: ادي أكتر من كلمة، وبعدها اسأل نفس السؤال. وFine لوحدها بتقفل الباب؛ وNot bad, busy week - how about you? بتسيبه مفتوح من غير ما تقول حاجة شخصية."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "How ___ your weekend?",
          "en": "How ___ your weekend?"
         },
         "opts": [
          "was",
          "were",
          "did",
          "is"
         ],
         "a": 0,
         "why": {
          "ar": "weekend مفرد ← was.",
          "en": "weekend is singular, so was."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Not bad, thanks. And ___?",
          "en": "Not bad, thanks. And ___?"
         },
         "opts": [
          "yours",
          "your",
          "you",
          "yourself"
         ],
         "a": 0,
         "why": {
          "ar": "yours = بتاعك.",
          "en": "yours stands for your weekend."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "It ___ me an hour to get here.",
          "en": "It ___ me an hour to get here."
         },
         "opts": [
          "took",
          "taked",
          "taken",
          "takes"
         ],
         "a": 0,
         "why": {
          "ar": "الماضي: took.",
          "en": "Past of take is took."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Which is safe small talk?",
          "en": "Which topic is safe for small talk at work?"
         },
         "opts": [
          "the traffic",
          "your salary",
          "politics",
          "someone's age"
         ],
         "a": 0,
         "why": {
          "ar": "الزحمة موضوع آمن.",
          "en": "Traffic is a safe topic."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: ___, shall we start?",
          "en": "Complete: ___, shall we start?"
         },
         "a": [
          "Anyway",
          "Right",
          "So"
         ],
         "why": {
          "ar": "كلمة إشارة للانتقال.",
          "en": "A signal word moves the conversation on."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: How ___ you? (إزيك)",
          "en": "Complete: How ___ you?"
         },
         "a": [
          "are"
         ],
         "why": {
          "ar": "How are you?",
          "en": "How are you?"
         }
        }
       ]
      }
     ]
    },
    {
     "id": "e-u13",
     "title": {
      "ar": "الوحدة 13 — الشراء والفلوس",
      "en": "Unit 13 — Shopping and money"
     },
     "lessons": [
      {
       "id": "e59",
       "mins": 13,
       "title": {
        "ar": "عندك كذا؟ الشراء والسؤال عن المنتج",
        "en": "Do you have…? Asking about a product"
       },
       "goal": {
        "ar": "تسأل عن منتج ومقاسه وسعره في محل، وتفهم الرد.",
        "en": "Ask about a product, its size and its price in a shop, and understand the answer."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Three questions cover most of a shop: Do you have…? How much is it? Can I try it? Add please and the exchange stays polite from the first word.",
         "ar": "تلات أسئلة بيغطوا معظم المحل: Do you have…? How much is it? Can I try it? وضيف please والكلام يفضل مؤدب من أول كلمة."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "Do you have this in a larger size?",
           "ar": "عندكم ده مقاس أكبر؟"
          },
          {
           "en": "How much is it?",
           "ar": "بكام؟"
          },
          {
           "en": "Can I try it on?",
           "ar": "أقدر أقيسه؟"
          },
          {
           "en": "I'm just looking, thank you.",
           "ar": "أنا بتفرج بس، شكرًا."
          }
         ]
        },
        {
         "t": "note",
         "en": "How much is it? for one item; How much are they? for several. try on is for clothes, try is for a machine or a sample: Can I try the drill? Can I try on the jacket?",
         "ar": "How much is it? لحاجة واحدة؛ وHow much are they? لأكتر من واحدة. وtry on للهدوم، وtry للماكينة أو العينة: Can I try the drill? Can I try on the jacket?"
        },
        {
         "t": "words",
         "items": [
          [
           "size",
           "مقاس"
          ],
          [
           "larger",
           "أكبر"
          ],
          [
           "smaller",
           "أصغر"
          ],
          [
           "try on",
           "يقيس"
          ],
          [
           "fit",
           "على المقاس"
          ],
          [
           "price",
           "سعر"
          ],
          [
           "discount",
           "خصم"
          ],
          [
           "receipt",
           "إيصال"
          ],
          [
           "warranty",
           "ضمان"
          ],
          [
           "stock",
           "متوفر"
          ],
          [
           "order",
           "يطلب"
          ],
          [
           "colour",
           "لون"
          ]
         ]
        },
        {
         "t": "p",
         "en": "fit and suit again: This shirt doesn't fit me is about size. This colour doesn't suit me is about how it looks on you. In a clothes shop, both sentences come up and they are not interchangeable.",
         "ar": "fit وsuit تاني: This shirt doesn't fit me عن المقاس. وThis colour doesn't suit me عن شكله عليك. في محل الهدوم الاتنين بيتقالوا ومش بيتبدلوا."
        },
        {
         "t": "ex",
         "title": {
          "ar": "في المحل",
          "en": "In the shop"
         },
         "lines": [
          {
           "en": "Can I help you?",
           "ar": "أقدر أساعدك؟"
          },
          {
           "en": "Yes, I'm looking for a pair of work shoes.",
           "ar": "أيوه، بدور على جزمة شغل."
          },
          {
           "en": "What size do you take?",
           "ar": "بتاخد مقاس كام؟"
          },
          {
           "en": "Forty-two. Do you have them in black?",
           "ar": "اتنين وأربعين. عندكم أسود؟"
          },
          {
           "en": "Yes, here you are. They're 850 pounds.",
           "ar": "أيوه، اتفضل. بـ 850 جنيه."
          }
         ]
        },
        {
         "t": "note",
         "en": "a pair of is used for things that come in twos: a pair of shoes, a pair of trousers, a pair of glasses. The verb is plural with a pair of shoes: They are 850 pounds.",
         "ar": "a pair of بتستخدم للحاجات اللي بتيجي اتنين: a pair of shoes، a pair of trousers، a pair of glasses. والفعل جمع مع a pair of shoes: They are 850 pounds."
        },
        {
         "t": "p",
         "en": "In a shop, say what you want before you ask the price: I'm looking for work shoes, size forty-two. A price on its own gives the shop assistant nothing to work with, and you end up being shown everything.",
         "ar": "في المحل، قول عايز إيه قبل ما تسأل السعر: I'm looking for work shoes, size forty-two. والسعر لوحده مبيوصلش للبائع حاجة يشتغل عليها، وتلاقي نفسك بيتعرض عليك كل حاجة."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "Do you have this ___ a larger size?",
          "en": "Do you have this ___ a larger size?"
         },
         "opts": [
          "in",
          "on",
          "at",
          "for"
         ],
         "a": 0,
         "why": {
          "ar": "in a size = بمقاس.",
          "en": "in a size means of that size."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Can I ___ it on?",
          "en": "Can I ___ it on?"
         },
         "opts": [
          "try",
          "trying",
          "tries",
          "tried"
         ],
         "a": 0,
         "why": {
          "ar": "can + مصدر.",
          "en": "can + base verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "This shirt doesn't ___ me. It's too small.",
          "en": "This shirt doesn't ___ me. It's too small."
         },
         "opts": [
          "fit",
          "suit",
          "match",
          "wear"
         ],
         "a": 0,
         "why": {
          "ar": "المقاس ← fit.",
          "en": "Size takes fit."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I'm looking ___ a pair of work shoes.",
          "en": "I'm looking ___ a pair of work shoes."
         },
         "opts": [
          "for",
          "at",
          "after",
          "to"
         ],
         "a": 0,
         "why": {
          "ar": "look for = يدور على.",
          "en": "look for means search."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: How ___ is it?",
          "en": "Complete: How ___ is it?"
         },
         "a": [
          "much"
         ],
         "why": {
          "ar": "السعر بـ How much.",
          "en": "Price uses How much."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: What ___ do you take? (مقاس)",
          "en": "Complete: What ___ do you take?"
         },
         "a": [
          "size"
         ],
         "why": {
          "ar": "what size.",
          "en": "what size."
         }
        }
       ]
      },
      {
       "id": "e60",
       "mins": 13,
       "title": {
        "ar": "some وany: شوية وكام",
        "en": "some and any: a bit and a few"
       },
       "goal": {
        "ar": "تستخدم some وany صح في الطلب والسؤال والنفي، وتعد الحاجات بالعلب والكيلو.",
        "en": "Use some and any correctly in requests, questions and negatives, and count things by container and weight."
       },
       "blocks": [
        {
         "t": "p",
         "en": "some in positive sentences: I need some screws. any in negatives and most questions: We don't have any oil. Do you have any boxes? But for an offer or a request, some is used in the question: Would you like some coffee?",
         "ar": "some في المثبت: I need some screws. وany في النفي ومعظم الأسئلة: We don't have any oil. Do you have any boxes? لكن في العرض أو الطلب، some بتستخدم في السؤال: Would you like some coffee?"
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I need some paper for the printer.",
           "ar": "محتاج ورق للطابعة."
          },
          {
           "en": "We don't have any paper.",
           "ar": "معندناش ورق."
          },
          {
           "en": "Do you have any boxes?",
           "ar": "عندكم كراتين؟"
          },
          {
           "en": "Would you like some coffee?",
           "ar": "تحب قهوة؟"
          }
         ]
        },
        {
         "t": "note",
         "en": "Uncountable things take a container to become countable: a bottle of oil, a kilo of rice, a piece of paper, a packet of screws, a cup of tea. The container is what you count, not the substance.",
         "ar": "الحاجات اللي مش بتتعد محتاجة وعاء عشان تبقى معدودة: a bottle of oil، a kilo of rice، a piece of paper، a packet of screws، a cup of tea. اللي بتعده هو الوعاء مش المادة."
        },
        {
         "t": "tbl",
         "head": [
          "Expression",
          "Use"
         ],
         "rows": [
          [
           "a bottle of",
           "oil, water"
          ],
          [
           "a kilo of",
           "rice, sugar, nails"
          ],
          [
           "a piece of",
           "paper, advice, information"
          ],
          [
           "a packet of",
           "screws, biscuits"
          ],
          [
           "a box of",
           "parts, files"
          ],
          [
           "a cup of",
           "tea, coffee"
          ]
         ]
        },
        {
         "t": "words",
         "items": [
          [
           "some",
           "شوية"
          ],
          [
           "any",
           "أي"
          ],
          [
           "bottle",
           "زجاجة"
          ],
          [
           "kilo",
           "كيلو"
          ],
          [
           "piece",
           "قطعة"
          ],
          [
           "packet",
           "باكو"
          ],
          [
           "box",
           "كرتونة"
          ],
          [
           "cup",
           "فنجان"
          ],
          [
           "enough",
           "كفاية"
          ],
          [
           "empty",
           "فاضي"
          ],
          [
           "full",
           "مليان"
          ],
          [
           "need",
           "يحتاج"
          ]
         ]
        },
        {
         "t": "p",
         "en": "enough and too much are the two quantity words you need most at work: We have enough boxes for today. There's too much oil in the machine. enough comes after the adjective but before the noun.",
         "ar": "enough وtoo much أهم كلمتين كمية في الشغل: We have enough boxes for today. There's too much oil in the machine. وenough بتيجي بعد الصفة وقبل الاسم."
        },
        {
         "t": "ex",
         "title": {
          "ar": "في المخزن",
          "en": "In the store room"
         },
         "lines": [
          {
           "en": "Do we have any paper left?",
           "ar": "فاضل ورق؟"
          },
          {
           "en": "There are two boxes, but we don't have any envelopes.",
           "ar": "في كرتونتين، بس معندناش ظروف."
          },
          {
           "en": "Can you order some today?",
           "ar": "تقدر تطلب شوية النهاردة؟"
          },
          {
           "en": "Yes, and I'll get a packet of pens too.",
           "ar": "أيوه، وهجيب باكو أقلام كمان."
          }
         ]
        },
        {
         "t": "note",
         "en": "In a question expecting the answer yes, use some: Can I have some water? In a neutral question, use any: Is there any water? The difference is the expectation, not the grammar rule.",
         "ar": "في سؤال متوقع منه أيوه، استخدم some: Can I have some water? وفي سؤال محايد، استخدم any: Is there any water? الفرق في التوقع مش في القاعدة."
        },
        {
         "t": "p",
         "en": "any also means it does not matter which one, and there it is normal in a positive sentence: Any box will do, Take any seat. This is a different any from the one in questions, and it is the one you hear in workshops and offices all day.",
         "ar": "any كمان معناها أي واحد مش مهم أنهي، وهنا عادي في جملة مثبتة: Any box will do، Take any seat. دي any مختلفة عن اللي في الأسئلة، وهي اللي بتسمعها في الورش والمكاتب طول اليوم."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "I need ___ screws for the shelf.",
          "en": "I need ___ screws for the shelf."
         },
         "opts": [
          "some",
          "any",
          "much",
          "a"
         ],
         "a": 0,
         "why": {
          "ar": "مثبت ← some.",
          "en": "Positive sentences take some."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "We don't have ___ oil.",
          "en": "We don't have ___ oil."
         },
         "opts": [
          "some",
          "any",
          "many",
          "a"
         ],
         "a": 1,
         "why": {
          "ar": "نفي ← any.",
          "en": "Negatives take any."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Would you like ___ coffee?",
          "en": "Would you like ___ coffee?"
         },
         "opts": [
          "some",
          "any",
          "many",
          "much"
         ],
         "a": 0,
         "why": {
          "ar": "العرض بـ some.",
          "en": "Offers take some."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Can I have a ___ of paper?",
          "en": "Can I have a ___ of paper?"
         },
         "opts": [
          "piece",
          "bottle",
          "kilo",
          "cup"
         ],
         "a": 0,
         "why": {
          "ar": "a piece of paper.",
          "en": "a piece of paper."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Do we have ___ envelopes? (سؤال محايد)",
          "en": "Complete: Do we have ___ envelopes?"
         },
         "a": [
          "any"
         ],
         "why": {
          "ar": "سؤال محايد ← any.",
          "en": "A neutral question takes any."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: We have ___ boxes for today. (كفاية)",
          "en": "Complete: We have ___ boxes for today."
         },
         "a": [
          "enough"
         ],
         "why": {
          "ar": "enough قبل الاسم.",
          "en": "enough goes before the noun."
         }
        }
       ]
      },
      {
       "id": "e61",
       "mins": 13,
       "title": {
        "ar": "أدفع إزاي: كاش ولا كارت",
        "en": "How would you like to pay?"
       },
       "goal": {
        "ar": "تدفع في محل، تسأل عن الإيصال والضمان، وتفهم طرق الدفع.",
        "en": "Pay in a shop, ask for a receipt and a warranty, and understand the payment options."
       },
       "blocks": [
        {
         "t": "p",
         "en": "At the till: How would you like to pay? Cash or card? I'll pay by card. Can I have a receipt, please? The receipt is the proof of purchase, and without it a refund is difficult.",
         "ar": "عند الكاشير: How would you like to pay? Cash or card? I'll pay by card. Can I have a receipt, please? الإيصال هو إثبات الشراء، ومن غيره الاسترجاع صعب."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "That's 850 pounds, please.",
           "ar": "ده 850 جنيه، لو سمحت."
          },
          {
           "en": "Can I pay by card?",
           "ar": "أقدر أدفع بالكارت؟"
          },
          {
           "en": "Of course. Please enter your PIN.",
           "ar": "طبعًا. ادخل الرقم السري، لو سمحت."
          },
          {
           "en": "Can I have a receipt, please?",
           "ar": "ممكن الإيصال، لو سمحت؟"
          }
         ]
        },
        {
         "t": "note",
         "en": "pay by card, pay in cash, pay with a card: by is the method, in is cash only, with names the object. All three are heard; pay by card is the safest in a shop.",
         "ar": "pay by card، pay in cash، pay with a card: by للطريقة، وin للكاش بس، وwith بتسمّي الأداة. التلاتة بتتسمع؛ وpay by card أأمن في المحل."
        },
        {
         "t": "words",
         "items": [
          [
           "cash",
           "كاش"
          ],
          [
           "card",
           "كارت"
          ],
          [
           "receipt",
           "إيصال"
          ],
          [
           "change",
           "فكة"
          ],
          [
           "total",
           "الإجمالي"
          ],
          [
           "discount",
           "خصم"
          ],
          [
           "warranty",
           "ضمان"
          ],
          [
           "invoice",
           "فاتورة"
          ],
          [
           "refund",
           "استرجاع"
          ],
          [
           "pay",
           "يدفع"
          ],
          [
           "price",
           "سعر"
          ],
          [
           "expensive",
           "غالي"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Asking for a discount politely: Is there any discount on this? or Could you do a better price? Both are normal in Egyptian shops; in a large store the answer is usually no and the price is fixed.",
         "ar": "طلب الخصم بأدب: Is there any discount on this? أو Could you do a better price? الاتنين عاديين في المحلات المصرية؛ وفي محل كبير الإجابة غالبًا لأ والسعر ثابت."
        },
        {
         "t": "ex",
         "title": {
          "ar": "سؤال عن الضمان",
          "en": "Asking about the warranty"
         },
         "lines": [
          {
           "en": "Does it come with a warranty?",
           "ar": "بيجي بضمان؟"
          },
          {
           "en": "Yes, one year on parts and labour.",
           "ar": "أيوه، سنة على القطع والمصنعية."
          },
          {
           "en": "And if it stops working?",
           "ar": "ولو بطل يشتغل؟"
          },
          {
           "en": "Bring it back with the receipt and we'll repair it.",
           "ar": "هاته بالإيصال وهنصلحه."
          }
         ]
        },
        {
         "t": "note",
         "en": "one year on parts and labour means the repair and the spare parts are both covered. If only parts are covered, the labour is charged, so ask which one.",
         "ar": "one year on parts and labour معناها إن الإصلاح والقطع الاتنين مغطيين. ولو القطع بس، المصنعية بتتحاسب، فاسأل عن أنهي واحدة."
        },
        {
         "t": "p",
         "en": "Ask for the receipt before you leave the counter, not the next day. Without it the shop can refuse a refund and be within its rights, and the receipt is also the only record of the warranty start date.",
         "ar": "اطلب الإيصال قبل ما تسيب الكاشير، مش بكرة. من غيره المحل يقدر يرفض الاسترجاع ويكون في حقه، والإيصال كمان هو السجل الوحيد لتاريخ بداية الضمان."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "Can I pay ___ card?",
          "en": "Can I pay ___ card?"
         },
         "opts": [
          "by",
          "with",
          "in",
          "on"
         ],
         "a": 0,
         "why": {
          "ar": "pay by card.",
          "en": "pay by card."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Can I have a ___, please?",
          "en": "Can I have a ___, please?"
         },
         "opts": [
          "receipt",
          "recipe",
          "receive",
          "receipts"
         ],
         "a": 0,
         "why": {
          "ar": "receipt = إيصال.",
          "en": "receipt is the slip of paper."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "That's 850 pounds ___.",
          "en": "That's 850 pounds ___."
         },
         "opts": [
          "in total",
          "on total",
          "at total",
          "for total"
         ],
         "a": 0,
         "why": {
          "ar": "in total.",
          "en": "in total."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Does it come ___ a warranty?",
          "en": "Does it come ___ a warranty?"
         },
         "opts": [
          "with",
          "by",
          "in",
          "of"
         ],
         "a": 0,
         "why": {
          "ar": "come with = بيجي معاه.",
          "en": "come with."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Here's your ___. (الفكة)",
          "en": "Complete: Here's your ___."
         },
         "a": [
          "change"
         ],
         "why": {
          "ar": "change = الفكة.",
          "en": "change is the money returned."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I'll pay in ___. (كاش)",
          "en": "Complete: I'll pay in ___."
         },
         "a": [
          "cash"
         ],
         "why": {
          "ar": "pay in cash.",
          "en": "pay in cash."
         }
        }
       ]
      },
      {
       "id": "e62",
       "mins": 14,
       "title": {
        "ar": "فيه مشكلة: الشكوى والاسترجاع",
        "en": "There's a problem: complaints and refunds"
       },
       "goal": {
        "ar": "تشتكي من منتج أو خدمة بوضوح، وتطلب استرجاع أو إصلاح، وتتعامل مع عميل غضبان.",
        "en": "Complain clearly about a product or service, ask for a refund or repair, and handle an angry customer."
       },
       "blocks": [
        {
         "t": "p",
         "en": "A complaint has three parts: what is wrong, what you want, and the evidence. I bought this drill last week and the switch doesn't work. I'd like a refund. Here's the receipt.",
         "ar": "الشكوى تلات أجزاء: إيه الغلط، عايز إيه، والدليل. I bought this drill last week and the switch doesn't work. I'd like a refund. Here's the receipt."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I'm afraid this isn't working.",
           "ar": "للأسف ده مش شغال."
          },
          {
           "en": "The switch doesn't work.",
           "ar": "الزرار مش شغال."
          },
          {
           "en": "I'd like a refund, please.",
           "ar": "عايز أرجّعه وأخد فلوسي، لو سمحت."
          },
          {
           "en": "Could you replace it?",
           "ar": "ممكن تبدلوه؟"
          }
         ]
        },
        {
         "t": "note",
         "en": "I'd like a refund / I'd like to return it / Could you replace it? are the three requests. exchange means swap for another one of the same kind, refund means get the money back.",
         "ar": "I'd like a refund / I'd like to return it / Could you replace it? هي التلات طلبات. وexchange معناها تبديل بواحد تاني من نفس النوع، وrefund معناها استرجاع الفلوس."
        },
        {
         "t": "words",
         "items": [
          [
           "problem",
           "مشكلة"
          ],
          [
           "broken",
           "مكسور"
          ],
          [
           "damaged",
           "تالف"
          ],
          [
           "doesn't work",
           "مش شغال"
          ],
          [
           "refund",
           "استرجاع"
          ],
          [
           "replace",
           "يبدل"
          ],
          [
           "exchange",
           "يستبدل"
          ],
          [
           "receipt",
           "إيصال"
          ],
          [
           "complain",
           "يشتكي"
          ],
          [
           "apologise",
           "يعتذر"
          ],
          [
           "faulty",
           "فيه عيب"
          ],
          [
           "within",
           "خلال"
          ]
         ]
        },
        {
         "t": "p",
         "en": "As the person receiving the complaint, the order is: listen, apologise, say what you can do, say when. I'm sorry about that. I can replace it today, or refund you now. Which would you prefer?",
         "ar": "وانت اللي بتستقبل الشكوى، الترتيب: اسمع، اعتذر، قول تقدر تعمل إيه، وقول إمتى. I'm sorry about that. I can replace it today, or refund you now. Which would you prefer?"
        },
        {
         "t": "ex",
         "title": {
          "ar": "عميل غضبان",
          "en": "An angry customer"
         },
         "lines": [
          {
           "en": "This is the second time the order is late.",
           "ar": "دي تاني مرة الطلب يتأخر."
          },
          {
           "en": "I'm sorry about that. Let me check what happened.",
           "ar": "آسف على ده. خليني أشوف حصل إيه."
          },
          {
           "en": "I need it today.",
           "ar": "محتاجه النهاردة."
          },
          {
           "en": "I understand. I'll send it by three o'clock myself and call you when it leaves.",
           "ar": "فاهم. هبعته بنفسي قبل تلاتة وهكلمك لما يطلع."
          }
         ]
        },
        {
         "t": "note",
         "en": "Never argue about who is right before you have solved the problem. I understand, let me check is stronger than It's not our fault, and it keeps the customer talking to you instead of to a manager.",
         "ar": "ماتجادلش مين الصح قبل ما تحل المشكلة. I understand, let me check أقوى من It's not our fault، وبتخلي العميل يكمل كلامه معاك مش مع المدير."
        },
        {
         "t": "p",
         "en": "A complaint written in anger gets a reply about the tone, not the problem. Say the three facts, ask for the one thing you want, attach the receipt, and stop. Short complaints get solved first because they are easy to act on.",
         "ar": "الشكوى المكتوبة بغضب بتاخد رد عن النبرة مش عن المشكلة. قول التلات حقائق، واطلب الحاجة الواحدة اللي عايزها، وارفق الإيصال، واقف. والشكاوى القصيرة بتتحل الأول لأنها سهلة التنفيذ."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "The switch ___ work.",
          "en": "The switch ___ work."
         },
         "opts": [
          "doesn't",
          "don't",
          "isn't",
          "not"
         ],
         "a": 0,
         "why": {
          "ar": "switch مفرد ← doesn't.",
          "en": "switch is singular, so doesn't."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I'd like a ___, please.",
          "en": "I'd like a ___, please."
         },
         "opts": [
          "refund",
          "refunding",
          "refunds",
          "refunded"
         ],
         "a": 0,
         "why": {
          "ar": "a refund اسم.",
          "en": "a refund is the noun."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Could you ___ it?",
          "en": "Could you ___ it?"
         },
         "opts": [
          "replace",
          "replacing",
          "replaces",
          "replaced"
         ],
         "a": 0,
         "why": {
          "ar": "could you + مصدر.",
          "en": "could you + base verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I bought it ___ week.",
          "en": "I bought it ___ week."
         },
         "opts": [
          "last",
          "the last",
          "ago",
          "past"
         ],
         "a": 0,
         "why": {
          "ar": "last week من غير the.",
          "en": "last week takes no the."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I'm ___ about that. (آسف)",
          "en": "Complete: I'm ___ about that."
         },
         "a": [
          "sorry"
         ],
         "why": {
          "ar": "I'm sorry about that.",
          "en": "I'm sorry about that."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Let me ___ what happened. (أشوف)",
          "en": "Complete: Let me ___ what happened."
         },
         "a": [
          "check",
          "see"
         ],
         "why": {
          "ar": "Let me + مصدر.",
          "en": "Let me + base verb."
         }
        }
       ]
      },
      {
       "id": "e63",
       "mins": 13,
       "title": {
        "ar": "في البنك: حساب وإيداع وتحويل",
        "en": "At the bank: account, deposit, transfer"
       },
       "goal": {
        "ar": "تفتح حساب، تودع وتسحب وتحوّل، وتفهم أسئلة الموظف.",
        "en": "Open an account, deposit, withdraw and transfer, and understand the clerk's questions."
       },
       "blocks": [
        {
         "t": "p",
         "en": "The four bank verbs: open an account, deposit money (put it in), withdraw money (take it out), transfer money (send it to another account). Each one has a noun too: a deposit, a withdrawal, a transfer.",
         "ar": "أفعال البنك الأربعة: open an account، deposit money (تحط)، withdraw money (تسحب)، transfer money (تحوّل لحساب تاني). وكل واحد له اسم: a deposit، a withdrawal، a transfer."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I'd like to open a savings account.",
           "ar": "عايز أفتح حساب توفير."
          },
          {
           "en": "I'd like to deposit this cheque.",
           "ar": "عايز أودع الشيك ده."
          },
          {
           "en": "I'd like to withdraw two thousand pounds.",
           "ar": "عايز أسحب ألفين جنيه."
          },
          {
           "en": "I'd like to transfer money to this account.",
           "ar": "عايز أحوّل فلوس للحساب ده."
          }
         ]
        },
        {
         "t": "note",
         "en": "I'd like to + verb is the polite form for every bank request. It is softer than I want to and it works at a counter, on the phone and in an email.",
         "ar": "I'd like to + فعل هي الصيغة المؤدبة لأي طلب في البنك. ألطف من I want to وبتشتغل على الشباك وعلى التليفون وفي الإيميل."
        },
        {
         "t": "words",
         "items": [
          [
           "account",
           "حساب"
          ],
          [
           "deposit",
           "إيداع"
          ],
          [
           "withdraw",
           "سحب"
          ],
          [
           "transfer",
           "تحويل"
          ],
          [
           "balance",
           "رصيد"
          ],
          [
           "cheque",
           "شيك"
          ],
          [
           "statement",
           "كشف حساب"
          ],
          [
           "branch",
           "فرع"
          ],
          [
           "card",
           "كارت"
          ],
          [
           "PIN",
           "الرقم السري"
          ],
          [
           "fee",
           "مصاريف"
          ],
          [
           "savings",
           "توفير"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Questions you will hear at the counter: Do you have your ID? Which branch is your account at? Would you like a receipt? How much would you like to withdraw? Answer in a short sentence and the transaction moves fast.",
         "ar": "أسئلة هتسمعها على الشباك: Do you have your ID? Which branch is your account at? Would you like a receipt? How much would you like to withdraw? رد بجملة قصيرة والمعاملة تمشي بسرعة."
        },
        {
         "t": "ex",
         "title": {
          "ar": "على الشباك",
          "en": "At the counter"
         },
         "lines": [
          {
           "en": "Good morning. How can I help you?",
           "ar": "صباح الخير. أساعدك إزاي؟"
          },
          {
           "en": "I'd like to withdraw one thousand pounds.",
           "ar": "عايز أسحب ألف جنيه."
          },
          {
           "en": "Do you have your ID and your card?",
           "ar": "معاك البطاقة والكارت؟"
          },
          {
           "en": "Yes, here they are.",
           "ar": "أيوه، اتفضل."
          },
          {
           "en": "Please enter your PIN and sign here.",
           "ar": "ادخل الرقم السري ووقّع هنا، لو سمحت."
          }
         ]
        },
        {
         "t": "note",
         "en": "For a problem with your account, the phrase is There's a problem with my account, or My card was blocked. Name the problem, then ask: What do I need to do?",
         "ar": "لمشكلة في حسابك، التعبير There's a problem with my account، أو My card was blocked. سمّي المشكلة وبعدها اسأل: What do I need to do?"
        },
        {
         "t": "p",
         "en": "Never say your PIN aloud, and never write it on the card or in your phone's notes. If a bank asks for it on the phone, that call is not your bank. The PIN is the one number that stays between you and the machine.",
         "ar": "متقولش الرقم السري بصوت عالي، ومتكتبهوش على الكارت ولا في نوتة الموبايل. ولو بنك طلبه منك على التليفون، فالمكالمة دي مش بنكك. الرقم السري هو الرقم الوحيد اللي بيفضل بينك وبين الماكينة."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "I'd like to ___ a savings account.",
          "en": "I'd like to ___ a savings account."
         },
         "opts": [
          "open",
          "make",
          "do",
          "start"
         ],
         "a": 0,
         "why": {
          "ar": "open an account.",
          "en": "open an account."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I'd like to ___ two thousand pounds.",
          "en": "I'd like to ___ two thousand pounds."
         },
         "opts": [
          "withdraw",
          "withdrawal",
          "withdrawing",
          "withdrew"
         ],
         "a": 0,
         "why": {
          "ar": "I'd like to + مصدر.",
          "en": "I'd like to + base verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I'd like to ___ money to this account.",
          "en": "I'd like to ___ money to this account."
         },
         "opts": [
          "transfer",
          "transfers",
          "transferring",
          "transferred"
         ],
         "a": 0,
         "why": {
          "ar": "to + مصدر.",
          "en": "to + base verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Could I see my ___ for last month?",
          "en": "Could I see my ___ for last month?"
         },
         "opts": [
          "statement",
          "state",
          "statements",
          "stating"
         ],
         "a": 0,
         "why": {
          "ar": "statement = كشف حساب.",
          "en": "statement is the record of the account."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: My card was ___ yesterday. (اتقفل)",
          "en": "Complete: My card was ___ yesterday."
         },
         "a": [
          "blocked"
         ],
         "why": {
          "ar": "blocked = متوقف.",
          "en": "blocked means stopped."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Please enter your ___ . (الرقم السري)",
          "en": "Complete: Please enter your ___ ."
         },
         "a": [
          "PIN"
         ],
         "why": {
          "ar": "PIN = الرقم السري.",
          "en": "PIN is the secret number."
         }
        }
       ]
      },
      {
       "id": "e64",
       "mins": 13,
       "title": {
        "ar": "الميزانية: بكام وقد إيه",
        "en": "Budget talk: what things cost"
       },
       "goal": {
        "ar": "تتكلم عن التكلفة والميزانية في الشغل، وتشرح قرار شراء بسيط.",
        "en": "Talk about cost and budget at work, and explain a simple buying decision."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Cost words: cost (the price), budget (the money available), afford (have enough money), value (what you get for the price). It costs 850 pounds. It's within our budget. We can't afford it this month.",
         "ar": "كلمات التكلفة: cost (السعر)، budget (المبلغ المتاح)، afford (تقدر ماديًا)، value (اللي بتاخده مقابل السعر). It costs 850 pounds. It's within our budget. We can't afford it this month."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "How much does it cost?",
           "ar": "بيكلف كام؟"
          },
          {
           "en": "It costs about five thousand pounds.",
           "ar": "بيكلف حوالي خمس تلاف جنيه."
          },
          {
           "en": "That's within our budget.",
           "ar": "ده جوّا ميزانيتنا."
          },
          {
           "en": "We can't afford it this month.",
           "ar": "مش نقدر عليه الشهر ده."
          }
         ]
        },
        {
         "t": "note",
         "en": "cost is a verb with the thing as subject: The machine costs five thousand. pay has the person as subject: We paid five thousand. Never say It pays five thousand for a price.",
         "ar": "cost فعل والشيء هو الفاعل: The machine costs five thousand. وpay فاعلها الشخص: We paid five thousand. ومتقولش It pays five thousand عن السعر."
        },
        {
         "t": "words",
         "items": [
          [
           "cost",
           "يكلف"
          ],
          [
           "budget",
           "ميزانية"
          ],
          [
           "afford",
           "يقدر ماديًا"
          ],
          [
           "value",
           "قيمة"
          ],
          [
           "cheap",
           "رخيص"
          ],
          [
           "expensive",
           "غالي"
          ],
          [
           "price",
           "سعر"
          ],
          [
           "offer",
           "عرض"
          ],
          [
           "quote",
           "عرض سعر"
          ],
          [
           "monthly",
           "شهري"
          ],
          [
           "spend",
           "يصرف"
          ],
          [
           "save",
           "يوفر"
          ]
         ]
        },
        {
         "t": "p",
         "en": "A buying decision in three sentences: The old machine costs us two days of work a month. The new one costs five thousand pounds and saves three days. It pays for itself in about four months.",
         "ar": "قرار شراء في تلات جُمل: The old machine costs us two days of work a month. The new one costs five thousand pounds and saves three days. It pays for itself in about four months."
        },
        {
         "t": "ex",
         "title": {
          "ar": "طلب شراء",
          "en": "A purchase request"
         },
         "lines": [
          {
           "en": "We need a new printer for the office.",
           "ar": "محتاجين طابعة جديدة للمكتب."
          },
          {
           "en": "How much is it?",
           "ar": "بكام؟"
          },
          {
           "en": "Four thousand two hundred, including delivery.",
           "ar": "أربعة تلاف وميتين، شامل التوصيل."
          },
          {
           "en": "Is that in this quarter's budget?",
           "ar": "ده جوّا ميزانية الربع ده؟"
          },
          {
           "en": "Yes, we have five thousand for equipment.",
           "ar": "أيوه، عندنا خمس تلاف للمعدات."
          }
         ]
        },
        {
         "t": "note",
         "en": "including and excluding matter in a quote: 4,200 including delivery is the final number. Always ask whether tax is included before you compare two offers.",
         "ar": "including وexcluding مهمين في عرض السعر: 4,200 including delivery هو الرقم النهائي. اسأل دائمًا إذا الضريبة داخلة قبل ما تقارن عرضين."
        },
        {
         "t": "p",
         "en": "A budget conversation needs the total, not the unit price: four thousand two hundred including delivery and tax. The unit price is where offers look cheap and end up expensive, and it is the number people forget to compare.",
         "ar": "كلام الميزانية محتاج الإجمالي مش سعر الوحدة: أربعة تلاف وميتين شامل التوصيل والضريبة. سعر الوحدة هو اللي بيدي إحساس بالرخص وينتهي غالي، وهو الرقم اللي الناس بتنسى تقارنه."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "How much does it ___?",
          "en": "How much does it ___?"
         },
         "opts": [
          "cost",
          "costs",
          "costing",
          "paid"
         ],
         "a": 0,
         "why": {
          "ar": "بعد does الفعل مصدر.",
          "en": "After does the verb stays plain."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "It ___ about five thousand pounds.",
          "en": "It ___ about five thousand pounds."
         },
         "opts": [
          "costs",
          "cost",
          "pays",
          "spends"
         ],
         "a": 0,
         "why": {
          "ar": "it + costs.",
          "en": "it takes costs."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "We can't ___ a new machine this year.",
          "en": "We can't ___ a new machine this year."
         },
         "opts": [
          "afford",
          "affords",
          "affording",
          "afforded"
         ],
         "a": 0,
         "why": {
          "ar": "can't + مصدر.",
          "en": "can't + base verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "That's ___ our budget.",
          "en": "That's ___ our budget."
         },
         "opts": [
          "within",
          "in",
          "inside",
          "under of"
         ],
         "a": 0,
         "why": {
          "ar": "within budget.",
          "en": "within budget."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: The price is 4,200 ___ delivery. (شامل)",
          "en": "Complete: The price is 4,200 ___ delivery."
         },
         "a": [
          "including"
         ],
         "why": {
          "ar": "including = شامل.",
          "en": "including means it is part of the price."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: We ___ five thousand pounds for it last month. (دفعنا)",
          "en": "Complete: We ___ five thousand pounds for it last month."
         },
         "a": [
          "paid"
         ],
         "why": {
          "ar": "pay ← paid، والفاعل شخص.",
          "en": "pay becomes paid, with the person as subject."
         }
        }
       ]
      }
     ]
    },
    {
     "id": "e-u14",
     "title": {
      "ar": "الوحدة 14 — المقابلة وأول يوم شغل",
      "en": "Unit 14 — The interview and the first day"
     },
     "lessons": [
      {
       "id": "e65",
       "mins": 13,
       "title": {
        "ar": "خبرتي إيه: الكلام عن الشغل القديم",
        "en": "My experience: talking about past jobs"
       },
       "goal": {
        "ar": "تتكلم عن خبرتك السابقة بأفعال الماضي وبتفاصيل مفيدة.",
        "en": "Talk about your previous experience in the past tense, with useful detail."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Experience talk is past tense plus a number: I worked for two years in a workshop. I was responsible for the machines. I learned to check them every morning.",
         "ar": "الكلام عن الخبرة ماضي + رقم: I worked for two years in a workshop. I was responsible for the machines. I learned to check them every morning."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "I worked for two years in a furniture workshop.",
           "ar": "اشتغلت سنتين في ورشة أثاث."
          },
          {
           "en": "I was responsible for the machines and the tools.",
           "ar": "كنت مسؤول عن الماكينات والعدد."
          },
          {
           "en": "I learned to check them every morning before work.",
           "ar": "اتعلمت أراجعها كل صباح قبل الشغل."
          },
          {
           "en": "I also helped with deliveries when we were busy.",
           "ar": "كنت بساعد في التسليمات كمان لما نبقى مشغولين."
          }
         ]
        },
        {
         "t": "note",
         "en": "for + length, from … to … for dates: I worked there for two years, from 2023 to 2025. Do not say I worked there two years without for in careful speech.",
         "ar": "for + مدة، وfrom … to … للتواريخ: I worked there for two years, from 2023 to 2025. ومتقولش I worked there two years من غير for في الكلام المرتب."
        },
        {
         "t": "words",
         "items": [
          [
           "experience",
           "خبرة"
          ],
          [
           "worked",
           "اشتغلت"
          ],
          [
           "responsible",
           "مسؤول"
          ],
          [
           "learned",
           "اتعلمت"
          ],
          [
           "training",
           "تدريب"
          ],
          [
           "course",
           "كورس"
          ],
          [
           "certificate",
           "شهادة"
          ],
          [
           "skill",
           "مهارة"
          ],
          [
           "previous",
           "سابق"
          ],
          [
           "full-time",
           "دوام كامل"
          ],
          [
           "colleague",
           "زميل"
          ],
          [
           "promoted",
           "اترقّى"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Describe a skill you gained, not only a task you did: I learned to read technical drawings. That sentence says what you can do now, and it is what an employer is buying.",
         "ar": "اوصف مهارة اكتسبتها، مش مهمة عملتها بس: I learned to read technical drawings. الجملة دي بتقول انت تقدر تعمل إيه دلوقتي، وده اللي صاحب العمل بيشتريه."
        },
        {
         "t": "ex",
         "title": {
          "ar": "في المقابلة",
          "en": "In the interview"
         },
         "lines": [
          {
           "en": "What did you do in your last job?",
           "ar": "عملت إيه في شغلك اللي فات؟"
          },
          {
           "en": "I worked in a workshop and I was responsible for the machines.",
           "ar": "اشتغلت في ورشة وكنت مسؤول عن الماكينات."
          },
          {
           "en": "What did you learn there?",
           "ar": "اتعلمت إيه هناك؟"
          },
          {
           "en": "I learned to fix small problems myself before calling a technician.",
           "ar": "اتعلمت أصلح المشاكل الصغيرة بنفسي قبل ما أتصل بفني."
          }
         ]
        },
        {
         "t": "note",
         "en": "If you have no work experience yet, talk about training and projects: During my course I trained for three months in a real workshop. That is experience too, and it is honest.",
         "ar": "لو لسه مفيش خبرة شغل، اتكلم عن التدريب والمشاريع: During my course I trained for three months in a real workshop. دي خبرة كمان، وهي صادقة."
        },
        {
         "t": "p",
         "en": "Say what you can do now, not only where you worked: I can read technical drawings, I can check a machine before a shift. A job title is a label; a skill is something the employer can use on Monday morning.",
         "ar": "قول بتعرف تعمل إيه دلوقتي، مش بس اشتغلت فين: I can read technical drawings، I can check a machine before a shift. المسمى الوظيفي لافتة؛ والمهارة حاجة صاحب العمل يستخدمها صباح الاتنين."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "I ___ for two years in a workshop.",
          "en": "I ___ for two years in a workshop."
         },
         "opts": [
          "worked",
          "work",
          "working",
          "works"
         ],
         "a": 0,
         "why": {
          "ar": "خبرة سابقة ← ماضي.",
          "en": "Past experience takes the past tense."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I was responsible ___ the machines.",
          "en": "I was responsible ___ the machines."
         },
         "opts": [
          "for",
          "of",
          "to",
          "with"
         ],
         "a": 0,
         "why": {
          "ar": "responsible for.",
          "en": "responsible for."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I worked there ___ 2023 to 2025.",
          "en": "I worked there ___ 2023 to 2025."
         },
         "opts": [
          "from",
          "since",
          "for",
          "in"
         ],
         "a": 0,
         "why": {
          "ar": "from … to ….",
          "en": "from … to …."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I ___ to read technical drawings.",
          "en": "I ___ to read technical drawings."
         },
         "opts": [
          "learned",
          "learn",
          "learning",
          "learns"
         ],
         "a": 0,
         "why": {
          "ar": "الماضي: learned.",
          "en": "Past: learned."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: During my course I ___ (train) for three months.",
          "en": "Complete: During my course I ___ (train) for three months."
         },
         "a": [
          "trained"
         ],
         "why": {
          "ar": "ماضي منتظم.",
          "en": "Regular past."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I worked there ___ two years.",
          "en": "Complete: I worked there ___ two years."
         },
         "a": [
          "for"
         ],
         "why": {
          "ar": "for + مدة.",
          "en": "for + a length."
         }
        }
       ]
      },
      {
       "id": "e66",
       "mins": 14,
       "title": {
        "ar": "احكيلي عن نفسك: أول سؤال في المقابلة",
        "en": "Tell me about yourself: the first interview question"
       },
       "goal": {
        "ar": "تجاوب على احكيلي عن نفسك في أربع جُمل منظمة، وتستعد للمقابلة.",
        "en": "Answer tell me about yourself in four ordered sentences, and prepare for the interview."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Tell me about yourself is not an invitation to tell your life story. It wants four things in order: who you are, what you can do, what you have done, and why you are here. Sixty seconds, four sentences.",
         "ar": "Tell me about yourself مش دعوة تحكي قصة حياتك. عايز أربع حاجات بالترتيب: انت مين، بتعرف تعمل إيه، عملت إيه، وليه انت هنا. ستين ثانية، أربع جُمل."
        },
        {
         "t": "ex",
         "title": {
          "ar": "نموذج إجابة",
          "en": "A model answer"
         },
         "lines": [
          {
           "en": "My name is Karim and I'm from Fayoum.",
           "ar": "اسمي كريم وأنا من الفيوم."
          },
          {
           "en": "I finished a two-year course in electrical maintenance last year.",
           "ar": "خلصت كورس سنتين في الصيانة الكهربائية السنة اللي فاتت."
          },
          {
           "en": "During the course I trained for three months in a workshop, where I learned to check and repair small machines.",
           "ar": "خلال الكورس اتدربت تلات شهور في ورشة، واتعلمت هناك أراجع وأصلح ماكينات صغيرة."
          },
          {
           "en": "I'm looking for a job where I can use these skills and learn more.",
           "ar": "بدور على شغل أستخدم فيه المهارات دي وأتعلم أكتر."
          }
         ]
        },
        {
         "t": "note",
         "en": "Do not start with I am 18 years old and I like football. Start with the training or the work. Age and hobbies can come later if they ask.",
         "ar": "متبدأش بـ I am 18 years old and I like football. ابدأ بالتدريب أو الشغل. السن والهوايات ممكن تيجي بعدين لو سألوا."
        },
        {
         "t": "words",
         "items": [
          [
           "yourself",
           "نفسك"
          ],
          [
           "finished",
           "خلصت"
          ],
          [
           "course",
           "كورس"
          ],
          [
           "trained",
           "اتدربت"
          ],
          [
           "repair",
           "يصلح"
          ],
          [
           "maintenance",
           "صيانة"
          ],
          [
           "looking for",
           "بدور على"
          ],
          [
           "skills",
           "مهارات"
          ],
          [
           "learn more",
           "أتعلم أكتر"
          ],
          [
           "interview",
           "مقابلة"
          ],
          [
           "prepare",
           "يستعد"
          ],
          [
           "confident",
           "واثق"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Prepare three answers before any interview: about yourself, about a problem you solved, and about why you want this job. Write them, say them aloud twice, then put the paper away.",
         "ar": "جهّز تلات إجابات قبل أي مقابلة: عن نفسك، عن مشكلة حلّيتها، وعن ليه عايز الشغل ده. اكتبهم، قولهم بصوت عالي مرتين، وبعدها شيل الورقة."
        },
        {
         "t": "ex",
         "title": {
          "ar": "أسئلة المتابعة",
          "en": "Follow-up questions"
         },
         "lines": [
          {
           "en": "Why do you want to work here?",
           "ar": "ليه عايز تشتغل هنا؟"
          },
          {
           "en": "Because the workshop works with modern machines, and I want to learn on them.",
           "ar": "لأن الورشة شغالة بماكينات حديثة، وأنا عايز أتعلم عليها."
          },
          {
           "en": "What can you offer us?",
           "ar": "تقدر تقدم لنا إيه؟"
          },
          {
           "en": "I'm careful with machines, and I learn fast.",
           "ar": "أنا دقيق مع الماكينات، وبتعلم بسرعة."
          }
         ]
        },
        {
         "t": "note",
         "en": "Answer why this job with something about the work, not about the salary. I want to learn on modern machines is an answer; I need the money is true but it is not what they are asking.",
         "ar": "جاوب على ليه الشغل ده بحاجة عن الشغل مش عن المرتب. I want to learn on modern machines إجابة؛ وI need the money صحيحة بس مش دي اللي بيسألوا عنها."
        },
        {
         "t": "p",
         "en": "If your mind goes blank, do not fill the silence with anything. Say Let me think for a second, take the second, then start with My name is. A short pause sounds calm; a sentence you did not plan sounds like a different person.",
         "ar": "لو دماغك فضيت، متملاش السكوت بأي كلام. قول Let me think for a second، خد الثانية، وابدأ بـ My name is. السكتة القصيرة بتسمع هدوء؛ والجملة اللي مجهزتهاش بتسمع كأنها حد تاني."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "Tell me about ___ .",
          "en": "Tell me about ___ ."
         },
         "opts": [
          "yourself",
          "your self",
          "you",
          "your"
         ],
         "a": 0,
         "why": {
          "ar": "yourself كلمة واحدة.",
          "en": "yourself is one word."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I ___ a two-year course last year.",
          "en": "I ___ a two-year course last year."
         },
         "opts": [
          "finished",
          "finish",
          "finishing",
          "finishes"
         ],
         "a": 0,
         "why": {
          "ar": "last year ← ماضي.",
          "en": "last year takes the past."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I'm looking ___ a job in maintenance.",
          "en": "I'm looking ___ a job in maintenance."
         },
         "opts": [
          "for",
          "at",
          "after",
          "to"
         ],
         "a": 0,
         "why": {
          "ar": "look for a job.",
          "en": "look for a job."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Why ___ you want to work here?",
          "en": "Why ___ you want to work here?"
         },
         "opts": [
          "do",
          "does",
          "are",
          "did"
         ],
         "a": 0,
         "why": {
          "ar": "you ← do.",
          "en": "you takes do."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I ___ (train) for three months during the course.",
          "en": "Complete: I ___ (train) for three months during the course."
         },
         "a": [
          "trained"
         ],
         "why": {
          "ar": "ماضي منتظم.",
          "en": "Regular past."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I want to learn ___ modern machines. (على)",
          "en": "Complete: I want to learn ___ modern machines."
         },
         "a": [
          "on"
         ],
         "why": {
          "ar": "learn on machines.",
          "en": "learn on machines."
         }
        }
       ]
      },
      {
       "id": "e67",
       "mins": 13,
       "title": {
        "ar": "نقاط قوتي وضعفي: أسئلة صعبة",
        "en": "Strengths and weaknesses: the hard questions"
       },
       "goal": {
        "ar": "تجاوب على أسئلة القوة والضعف والمشكلة اللي حصلت، بإجابة صادقة ومحددة.",
        "en": "Answer questions about strengths, weaknesses and a problem you faced, honestly and specifically."
       },
       "blocks": [
        {
         "t": "p",
         "en": "What are your strengths? needs one strength and one example. What is your weakness? needs something real, small, and what you do about it. A perfect answer sounds invented; a specific one sounds true.",
         "ar": "What are your strengths? محتاج نقطة قوة ومثال. What is your weakness? محتاج حاجة حقيقية وصغيرة واللي بتعمله فيها. الإجابة المثالية بتسمع ملفقة؛ والمحددة بتسمع صادقة."
        },
        {
         "t": "ex",
         "title": {
          "ar": "نموذج",
          "en": "Model answers"
         },
         "lines": [
          {
           "en": "My strength is that I'm careful. I check my work twice before I hand it in.",
           "ar": "نقطة قوتي إني دقيق. براجع شغلي مرتين قبل ما أسلمه."
          },
          {
           "en": "My weakness is that I get nervous when I speak in front of people, so I prepare what I want to say first.",
           "ar": "نقطة ضعفي إني بتوتر لما أتكلم قدام ناس، فبحضّر اللي عايز أقوله الأول."
          },
          {
           "en": "Can you tell me about a problem you solved?",
           "ar": "تحكيلي عن مشكلة حلّيتها؟"
          },
          {
           "en": "A machine stopped one morning and I found the cable was loose. I fixed it and told the supervisor.",
           "ar": "ماكينة وقفت صباح يوم ولقيت الكابل مرتخي. صلحتها وقولت للمشرف."
          }
         ]
        },
        {
         "t": "note",
         "en": "Never say I have no weaknesses. It sounds like you have not thought about it, or that you will not admit mistakes. Choose something that does not stop you doing the job.",
         "ar": "متقولش I have no weaknesses. بتسمع كأنك مفتكرتش، أو مش هتعترف بغلط. اختار حاجة مش بتمنعك تعمل الشغل."
        },
        {
         "t": "words",
         "items": [
          [
           "strength",
           "نقطة قوة"
          ],
          [
           "weakness",
           "نقطة ضعف"
          ],
          [
           "nervous",
           "متوتر"
          ],
          [
           "careful",
           "دقيق"
          ],
          [
           "hand in",
           "يسلم"
          ],
          [
           "prepare",
           "يحضّر"
          ],
          [
           "solved",
           "حلّ"
          ],
          [
           "loose",
           "مرتخي"
          ],
          [
           "supervisor",
           "مشرف"
          ],
          [
           "mistake",
           "غلط"
          ],
          [
           "improve",
           "يحسّن"
          ],
          [
           "admit",
           "يعترف"
          ]
         ]
        },
        {
         "t": "p",
         "en": "For a problem story, use the same four steps as any work story: what happened, what you did, what the result was, what you learned. Keep it under a minute.",
         "ar": "لحكاية المشكلة، استخدم نفس الأربع خطوات زي أي قصة شغل: حصل إيه، عملت إيه، النتيجة إيه، اتعلمت إيه. خليها أقل من دقيقة."
        },
        {
         "t": "ex",
         "title": {
          "ar": "سؤال صعب",
          "en": "A hard question"
         },
         "lines": [
          {
           "en": "You have no experience. Why should we hire you?",
           "ar": "معندكش خبرة. ليه نوظفك؟"
          },
          {
           "en": "I finished the course with good marks, and I trained in a real workshop for three months.",
           "ar": "خلصت الكورس بدرجات كويسة، واتدربت في ورشة حقيقية تلات شهور."
          },
          {
           "en": "I learn fast, and I ask when I don't understand something.",
           "ar": "بتعلم بسرعة، وبسأل لما مبحسش إني فاهم حاجة."
          },
          {
           "en": "And I'm ready to start at the bottom and work up.",
           "ar": "ومستعد أبدأ من تحت وأطلع."
          }
         ]
        },
        {
         "t": "note",
         "en": "If you do not understand a question, ask: Sorry, could you explain what you mean? It is better than answering the wrong question, and interviewers expect it.",
         "ar": "لو مفهمتش سؤال، اسأل: Sorry, could you explain what you mean? ده أحسن من إنك تجاوب على سؤال تاني، واللي بيعملوا المقابلة متوقعينها."
        },
        {
         "t": "p",
         "en": "Do not name a weakness that is the job itself. I'm not good with machines is fatal for a technician; I'm not good at early mornings is fatal for a morning shift. Pick something real that the job can live with.",
         "ar": "متسمّيش نقطة ضعف هي الشغل نفسه. I'm not good with machines قاتلة لفني؛ وI'm not good at early mornings قاتلة لوردية الصبح. اختار حاجة حقيقية الشغل يقدر يعيش معاها."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "My strength is ___ I'm careful.",
          "en": "My strength is ___ I'm careful."
         },
         "opts": [
          "that",
          "what",
          "which",
          "who"
         ],
         "a": 0,
         "why": {
          "ar": "is that + جملة.",
          "en": "is that introduces the clause."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I check my work ___ before I hand it in.",
          "en": "I check my work ___ before I hand it in."
         },
         "opts": [
          "twice",
          "two",
          "second",
          "two times of"
         ],
         "a": 0,
         "why": {
          "ar": "مرتين = twice.",
          "en": "Two times is twice."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I get nervous when I ___ in front of people.",
          "en": "I get nervous when I ___ in front of people."
         },
         "opts": [
          "speak",
          "speaks",
          "speaking",
          "spoke"
         ],
         "a": 0,
         "why": {
          "ar": "I + مصدر.",
          "en": "I takes the base verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I found the cable ___ loose.",
          "en": "I found the cable ___ loose."
         },
         "opts": [
          "was",
          "is",
          "be",
          "were"
         ],
         "a": 0,
         "why": {
          "ar": "find + إن الجملة في الماضي.",
          "en": "The reported state is past."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I'm ready to start ___ the bottom.",
          "en": "Complete: I'm ready to start ___ the bottom."
         },
         "a": [
          "at"
         ],
         "why": {
          "ar": "at the bottom.",
          "en": "at the bottom."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Sorry, could you ___ what you mean?",
          "en": "Complete: Sorry, could you ___ what you mean?"
         },
         "a": [
          "explain"
         ],
         "why": {
          "ar": "could you + مصدر.",
          "en": "could you + base verb."
         }
        }
       ]
      },
      {
       "id": "e68",
       "mins": 13,
       "title": {
        "ar": "عندك أسئلة؟ آخر المقابلة",
        "en": "Any questions? Closing the interview"
       },
       "goal": {
        "ar": "تسأل أسئلة كويسة في آخر المقابلة، وتقفل المقابلة بشكل يفضل في الذاكرة.",
        "en": "Ask good questions at the end of an interview, and close it in a way that is remembered."
       },
       "blocks": [
        {
         "t": "p",
         "en": "Do you have any questions for us? is not a formality. Two good questions show you are thinking about the job: What does a normal day look like? Who would I work with?",
         "ar": "Do you have any questions for us? مش شكلية. سؤالين كويسين بيوضحوا إنك بتفكر في الشغل: What does a normal day look like? Who would I work with?"
        },
        {
         "t": "ex",
         "title": {
          "ar": "أسئلة تسألها",
          "en": "Questions to ask"
         },
         "lines": [
          {
           "en": "What does a normal day look like in this job?",
           "ar": "اليوم العادي في الشغل ده شكله إيه؟"
          },
          {
           "en": "Who would I work with?",
           "ar": "هشتغل مع مين؟"
          },
          {
           "en": "Is there training at the start?",
           "ar": "في تدريب في البداية؟"
          },
          {
           "en": "When will you decide?",
           "ar": "هتقرروا إمتى؟"
          }
         ]
        },
        {
         "t": "note",
         "en": "Do not open with salary and holidays. Ask about the work first. Salary is a fair question, but it comes after they have decided they want you, or when they raise it.",
         "ar": "متبدأش بالمرتب والأجازات. اسأل عن الشغل الأول. المرتب سؤال مشروع، بس بييجي بعد ما يقرروا إنهم عايزينك، أو لما هما يفتحوه."
        },
        {
         "t": "words",
         "items": [
          [
           "questions",
           "أسئلة"
          ],
          [
           "normal day",
           "يوم عادي"
          ],
          [
           "training",
           "تدريب"
          ],
          [
           "team",
           "فريق"
          ],
          [
           "decide",
           "يقرر"
          ],
          [
           "salary",
           "مرتب"
          ],
          [
           "holidays",
           "أجازات"
          ],
          [
           "start date",
           "تاريخ البدء"
          ],
          [
           "hear from",
           "يسمع من"
          ],
          [
           "look forward",
           "متطلع"
          ],
          [
           "opportunity",
           "فرصة"
          ],
          [
           "position",
           "وظيفة"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Closing sentences: Thank you for your time. I'm very interested in this position. I look forward to hearing from you. Three short sentences, said clearly, end the interview well.",
         "ar": "جُمل القفل: Thank you for your time. I'm very interested in this position. I look forward to hearing from you. تلات جُمل قصيرة، بتتقال بوضوح، بتقفل المقابلة كويس."
        },
        {
         "t": "ex",
         "title": {
          "ar": "آخر دقيقة",
          "en": "The last minute"
         },
         "lines": [
          {
           "en": "Do you have any questions for us?",
           "ar": "عندك أسئلة لنا؟"
          },
          {
           "en": "Yes, two. What does a normal day look like, and is there training at the start?",
           "ar": "أيوه، اتنين. اليوم العادي شكله إيه، وفي تدريب في البداية؟"
          },
          {
           "en": "Good questions. There's a two-week training period.",
           "ar": "أسئلة كويسة. في فترة تدريب أسبوعين."
          },
          {
           "en": "Thank you for your time. I look forward to hearing from you.",
           "ar": "شكرًا على وقتك. متطلع أسمع منكم."
          }
         ]
        },
        {
         "t": "note",
         "en": "look forward to is followed by -ing or a noun: I look forward to hearing from you. Not I look forward to hear. The to here is a preposition, not part of a verb.",
         "ar": "look forward to بعدها ing أو اسم: I look forward to hearing from you. مش I look forward to hear. الـ to هنا حرف جر مش جزء من فعل."
        },
        {
         "t": "p",
         "en": "One question about the work is better than five about the benefits. It shows you have pictured yourself doing the job, and it gives the interviewer something specific to remember when they compare candidates that evening.",
         "ar": "سؤال واحد عن الشغل أحسن من خمسة عن المزايا. بيوضح إنك تخيلت نفسك بتعمل الشغل، وبيوصل للي بيعمل المقابلة حاجة محددة يفتكرها وهو بيقارن بين المتقدمين بالليل."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "What does a normal day ___ like?",
          "en": "What does a normal day ___ like?"
         },
         "opts": [
          "look",
          "looks",
          "looking",
          "looked"
         ],
         "a": 0,
         "why": {
          "ar": "بعد does المصدر.",
          "en": "After does the verb stays plain."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Who would I work ___?",
          "en": "Who would I work ___?"
         },
         "opts": [
          "with",
          "for",
          "at",
          "to"
         ],
         "a": 0,
         "why": {
          "ar": "work with + ناس.",
          "en": "work with + people."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I look forward to ___ from you.",
          "en": "I look forward to ___ from you."
         },
         "opts": [
          "hearing",
          "hear",
          "heard",
          "hears"
         ],
         "a": 0,
         "why": {
          "ar": "to + ing هنا.",
          "en": "to takes -ing here."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Thank you ___ your time.",
          "en": "Thank you ___ your time."
         },
         "opts": [
          "for",
          "of",
          "to",
          "about"
         ],
         "a": 0,
         "why": {
          "ar": "thank you for.",
          "en": "thank you for."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I'm very ___ in this position. (مهتم)",
          "en": "Complete: I'm very ___ in this position."
         },
         "a": [
          "interested"
         ],
         "why": {
          "ar": "interested in.",
          "en": "interested in."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: When will you ___? (تقرروا)",
          "en": "Complete: When will you ___?"
         },
         "a": [
          "decide"
         ],
         "why": {
          "ar": "will + مصدر.",
          "en": "will + base verb."
         }
        }
       ]
      },
      {
       "id": "e69",
       "mins": 13,
       "title": {
        "ar": "متابعة بعد المقابلة",
        "en": "Following up after the interview"
       },
       "goal": {
        "ar": "تبعت إيميل متابعة قصير بعد المقابلة، وتسأل عن النتيجة بأدب.",
        "en": "Send a short follow-up email after an interview, and ask about the result politely."
       },
       "blocks": [
        {
         "t": "p",
         "en": "A follow-up email goes out the same day or the next morning. Four lines: thank you, one thing you remember from the conversation, your interest, and a closing. No more than that.",
         "ar": "إيميل المتابعة بيتبعت نفس اليوم أو الصبح اللي بعده. أربع سطور: شكر، حاجة واحدة فاكرها من الكلام، اهتمامك، وخاتمة. مش أكتر من كده."
        },
        {
         "t": "ex",
         "title": {
          "ar": "نموذج إيميل",
          "en": "A model email"
         },
         "lines": [
          {
           "en": "Subject: Thank you - interview for the technician position",
           "ar": "الموضوع: شكرًا - مقابلة وظيفة الفني"
          },
          {
           "en": "Dear Mr Hassan,",
           "ar": "أستاذ حسن المحترم،"
          },
          {
           "en": "Thank you for meeting me this morning. I enjoyed hearing about the new machines in the workshop.",
           "ar": "شكرًا على مقابلتك الصبح. استمتعت بالكلام عن الماكينات الجديدة في الورشة."
          },
          {
           "en": "I'm very interested in the position and I'm ready to start when you need me.",
           "ar": "أنا مهتم جدًا بالوظيفة ومستعد أبدأ وقت ما تحتاجوني."
          },
          {
           "en": "Best regards, Karim Adel",
           "ar": "مع أطيب التحيات، كريم عادل"
          }
         ]
        },
        {
         "t": "note",
         "en": "If they said We'll contact you by Thursday, wait until Thursday afternoon. Calling on Wednesday afternoon looks like you were not listening.",
         "ar": "لو قالوا We'll contact you by Thursday، استنى لحد بعد ضهر الخميس. الاتصال بعد ضهر الأربع بيبان كأنك مسمعتش."
        },
        {
         "t": "words",
         "items": [
          [
           "follow up",
           "يتابع"
          ],
          [
           "thank you for",
           "شكرًا على"
          ],
          [
           "enjoyed",
           "استمتعت"
          ],
          [
           "interested",
           "مهتم"
          ],
          [
           "ready",
           "مستعد"
          ],
          [
           "position",
           "وظيفة"
          ],
          [
           "contact",
           "يتواصل"
          ],
          [
           "hear from",
           "يسمع من"
          ],
          [
           "result",
           "نتيجة"
          ],
          [
           "offer",
           "عرض عمل"
          ],
          [
           "available",
           "متاح"
          ],
          [
           "start",
           "يبدأ"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Asking about the result politely: I wanted to ask whether there is any news about the position. The past wanted makes it softer than I want to ask, which can sound like a demand.",
         "ar": "السؤال عن النتيجة بأدب: I wanted to ask whether there is any news about the position. الماضي wanted بيخليها ألطف من I want to ask اللي ممكن تسمع كأنها مطالبة."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مكالمة متابعة",
          "en": "A follow-up call"
         },
         "lines": [
          {
           "en": "Good afternoon. This is Karim Adel. I had an interview on Sunday.",
           "ar": "مساء الخير. أنا كريم عادل. كان عندي مقابلة الأحد."
          },
          {
           "en": "Yes, Karim. How can I help?",
           "ar": "أيوه، كريم. أساعدك إزاي؟"
          },
          {
           "en": "I wanted to ask whether there is any news about the position.",
           "ar": "كنت عايز أسأل لو في أخبار عن الوظيفة."
          },
          {
           "en": "We're still interviewing. We'll call you by Thursday.",
           "ar": "لسه بنعمل مقابلات. هنكلمك قبل الخميس."
          }
         ]
        },
        {
         "t": "note",
         "en": "If you get the job, reply the same day: Thank you - I'm happy to accept. I'll be there on Sunday at nine. If you decline, still reply: Thank you for the offer. I have accepted another position.",
         "ar": "لو خدت الشغل، رد نفس اليوم: Thank you - I'm happy to accept. I'll be there on Sunday at nine. ولو رفضت، رد برضه: Thank you for the offer. I have accepted another position."
        },
        {
         "t": "p",
         "en": "Follow up once. One email, one call, then wait. Two calls in a week turns a good impression into pressure, and the answer does not come faster because you asked twice.",
         "ar": "تابع مرة واحدة. إيميل واحد، مكالمة واحدة، وبعدها استنى. مكالمتين في أسبوع بيحولوا الانطباع الكويس لضغط، والرد مش بييجي أسرع لأنك سألت مرتين."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "Thank you ___ meeting me this morning.",
          "en": "Thank you ___ meeting me this morning."
         },
         "opts": [
          "for",
          "to",
          "of",
          "about"
         ],
         "a": 0,
         "why": {
          "ar": "thank you for + ing.",
          "en": "thank you for + -ing."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I'm very interested ___ the position.",
          "en": "I'm very interested ___ the position."
         },
         "opts": [
          "in",
          "on",
          "at",
          "for"
         ],
         "a": 0,
         "why": {
          "ar": "interested in.",
          "en": "interested in."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I ___ to ask whether there is any news.",
          "en": "I ___ to ask whether there is any news."
         },
         "opts": [
          "wanted",
          "want",
          "wanting",
          "wants"
         ],
         "a": 0,
         "why": {
          "ar": "wanted ألطف في الطلب.",
          "en": "wanted softens the request."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "We'll contact you ___ Thursday.",
          "en": "We'll contact you ___ Thursday."
         },
         "opts": [
          "by",
          "until",
          "at",
          "in"
         ],
         "a": 0,
         "why": {
          "ar": "by = قبل/لحد.",
          "en": "by means not later than."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I'm ready to ___ when you need me.",
          "en": "Complete: I'm ready to ___ when you need me."
         },
         "a": [
          "start"
         ],
         "why": {
          "ar": "ready to + مصدر.",
          "en": "ready to + base verb."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Thank you for ___ (meet) me.",
          "en": "Complete: Thank you for ___ (meet) me."
         },
         "a": [
          "meeting"
         ],
         "why": {
          "ar": "for + ing.",
          "en": "for + -ing."
         }
        }
       ]
      },
      {
       "id": "e70",
       "mins": 14,
       "title": {
        "ar": "أول يوم شغل: التعريف والمساعدة",
        "en": "First day at work: introducing yourself and asking for help"
       },
       "goal": {
        "ar": "تعرّف بنفسك على الفريق، تسأل عن حاجة مش فاهمها، وتفهم تعليمات اليوم الأول.",
        "en": "Introduce yourself to a team, ask when you do not understand something, and follow first-day instructions."
       },
       "blocks": [
        {
         "t": "p",
         "en": "On the first day you will say the same three sentences many times: I'm Karim. I'm new here - I'm starting in maintenance. Nice to meet you. Prepare them so they come out easily.",
         "ar": "في أول يوم هتقول نفس التلات جُمل كتير: I'm Karim. I'm new here - I'm starting in maintenance. Nice to meet you. حضّرهم عشان يطلعوا بسهولة."
        },
        {
         "t": "ex",
         "title": {
          "ar": "مثال",
          "en": "Example"
         },
         "lines": [
          {
           "en": "Hello, I'm Karim. I'm new here.",
           "ar": "أهلاً، أنا كريم. أنا جديد هنا."
          },
          {
           "en": "I'm starting in maintenance today.",
           "ar": "ببدأ في الصيانة النهاردة."
          },
          {
           "en": "Nice to meet you.",
           "ar": "تشرّفت بمعرفتك."
          },
          {
           "en": "Could you show me where the tools are?",
           "ar": "ممكن توريني العدد فين؟"
          }
         ]
        },
        {
         "t": "note",
         "en": "Nice to meet you is for the first time; Nice to see you again is for later. Both take the same answer: Nice to meet you too.",
         "ar": "Nice to meet you لأول مرة؛ وNice to see you again بعد كده. والاتنين نفس الرد: Nice to meet you too."
        },
        {
         "t": "words",
         "items": [
          [
           "new",
           "جديد"
          ],
          [
           "starting",
           "ببدأ"
          ],
          [
           "maintenance",
           "صيانة"
          ],
          [
           "tools",
           "عدد / أدوات"
          ],
          [
           "show me",
           "وريني"
          ],
          [
           "explain",
           "يشرح"
          ],
          [
           "supervisor",
           "مشرف"
          ],
          [
           "shift",
           "وردية"
          ],
          [
           "locker",
           "دولاب"
          ],
          [
           "uniform",
           "زي رسمي"
          ],
          [
           "induction",
           "تأهيل"
          ],
          [
           "paperwork",
           "أوراق"
          ]
         ]
        },
        {
         "t": "p",
         "en": "Asking for help without losing face: Could you show me how this works? I haven't used this machine before. I'd rather ask than make a mistake. The last sentence turns asking into a professional habit.",
         "ar": "طلب المساعدة من غير ما تحس إنك أقل: Could you show me how this works? I haven't used this machine before. I'd rather ask than make a mistake. والجملة الأخيرة بتحول السؤال لعادة مهنية."
        },
        {
         "t": "ex",
         "title": {
          "ar": "أول يوم",
          "en": "The first day"
         },
         "lines": [
          {
           "en": "Good morning. I'm Karim, the new technician.",
           "ar": "صباح الخير. أنا كريم، الفني الجديد."
          },
          {
           "en": "Welcome. Your locker is over there, and the uniform is in it.",
           "ar": "أهلاً بيك. دولابك هناك، والزي جوّاه."
          },
          {
           "en": "Thank you. Could you show me the workshop first?",
           "ar": "شكرًا. ممكن توريني الورشة الأول؟"
          },
          {
           "en": "Of course. Put your bag here and follow me.",
           "ar": "طبعًا. حط شنطتك هنا وامشي ورايا."
          }
         ]
        },
        {
         "t": "note",
         "en": "Write down what you are told on the first day: names, the shift times, where the tools go, who signs the sheet. A small notebook is normal and it saves you asking the same question twice.",
         "ar": "اكتب اللي بيتقالك في أول يوم: الأسماء، مواعيد الوردية، العدد بترجع فين، مين بيوقّع على الورقة. نوتة صغيرة عادية وبتوفر عليك تسأل نفس السؤال مرتين."
        },
        {
         "t": "p",
         "en": "The first day is not a test of what you know; it is a test of how you listen. Write down the names, the times and the places, ask once, and ask early. Nobody minds a new person asking; everybody minds a new person guessing.",
         "ar": "أول يوم مش امتحان للي تعرفه؛ ده امتحان لطريقة سماعك. اكتب الأسماء والمواعيد والأماكن، واسأل مرة واحدة، واسأل بدري. محدش بيضايق من واحد جديد بيسأل؛ الكل بيضايق من واحد جديد بيخمن."
        }
       ],
       "ex": [
        {
         "type": "choice",
         "q": {
          "ar": "I'm new ___.",
          "en": "I'm new ___."
         },
         "opts": [
          "here",
          "in here",
          "at here",
          "to here"
         ],
         "a": 0,
         "why": {
          "ar": "I'm new here.",
          "en": "I'm new here."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Nice to ___ you.",
          "en": "Nice to ___ you."
         },
         "opts": [
          "meet",
          "meeting",
          "met",
          "meets"
         ],
         "a": 0,
         "why": {
          "ar": "Nice to meet you.",
          "en": "Nice to meet you."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "Could you ___ me where the tools are?",
          "en": "Could you ___ me where the tools are?"
         },
         "opts": [
          "show",
          "shows",
          "showing",
          "showed"
         ],
         "a": 0,
         "why": {
          "ar": "could you + مصدر.",
          "en": "could you + base verb."
         }
        },
        {
         "type": "choice",
         "q": {
          "ar": "I haven't ___ this machine before.",
          "en": "I haven't ___ this machine before."
         },
         "opts": [
          "used",
          "use",
          "using",
          "uses"
         ],
         "a": 0,
         "why": {
          "ar": "have + past participle.",
          "en": "have + past participle."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: I'd rather ask ___ make a mistake.",
          "en": "Complete: I'd rather ask ___ make a mistake."
         },
         "a": [
          "than"
         ],
         "why": {
          "ar": "rather … than.",
          "en": "rather … than."
         }
        },
        {
         "type": "fill",
         "q": {
          "ar": "أكمل: Could you show me ___ this works? (إزاي)",
          "en": "Complete: Could you show me ___ this works?"
         },
         "a": [
          "how"
         ],
         "why": {
          "ar": "how it works.",
          "en": "how it works."
         }
        }
       ]
      }
     ]
    }
   ]
  }
,
"word": {
  "units": [
   {
    "id": "w-u4",
    "title": {
     "ar": "الوحدة 4 — الشاشة والكتابة",
     "en": "Unit 4 — The screen and typing"
    },
    "lessons": [
     {
      "id": "w10",
      "mins": 14,
      "title": {
       "ar": "شاشة وورد: فين كل حاجة",
       "en": "The Word window: where everything is"
      },
      "goal": {
       "ar": "تلاقي أي أمر في وورد من غير ما تدوّر: تعرف التبويبات والشريط والمسطرة وشريط الحالة.",
       "en": "Find any command in Word without hunting: know the tabs, the ribbon, the ruler and the status bar."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Word has one strip at the top that holds everything, and it is organised by tabs. File is for the document itself (new, open, save, print). Home is for text. Insert is for things that are not text. Each tab holds groups, and each group holds buttons.",
        "ar": "وورد فيه شريط واحد فوق بيحمل كل حاجة، ومقسّم على تبويبات. File للمستند نفسه (جديد، فتح، حفظ، طباعة). وHome للنص. وInsert للحاجات اللي مش نص. وكل تبويب فيه مجموعات، وكل مجموعة فيها أزرار."
       },
       {
        "t": "tbl",
        "head": [
         "Tab",
         "What lives there"
        ],
        "rows": [
         [
          "File",
          "New, Open, Save, Print, Export"
         ],
         [
          "Home",
          "Font, Paragraph, Styles"
         ],
         [
          "Insert",
          "Table, Picture, Header, Page number"
         ],
         [
          "Layout",
          "Margins, Orientation, Size"
         ],
         [
          "References",
          "Table of contents, Footnotes"
         ],
         [
          "Review",
          "Spelling, Comments, Track changes"
         ],
         [
          "View",
          "Ruler, Zoom, Page views"
         ]
        ]
       },
       {
        "t": "p",
        "en": "Under the ribbon is the page itself, and the white space around it is the page margin. The ruler above the page shows the margin and the indents. At the very bottom, the status bar tells you the page number, the word count and the language of the word your cursor is on.",
        "ar": "تحت الشريط فيه الصفحة نفسها، والمسافة البيضا حواليها هي الهامش. والمسطرة فوق الصفحة بتوريك الهامش والمسافات البادئة. وفي آخر الشاشة تحت، شريط الحالة بيقولك رقم الصفحة وعدد الكلمات ولغة الكلمة اللي المؤشر عليها."
       },
       {
        "t": "ex",
        "title": {
         "ar": "دوّر على أمر",
         "en": "Finding a command"
        },
        "lines": [
         {
          "en": "You want the page margins: Layout, then Margins.",
          "ar": "عايز هوامش الصفحة: تبويب Layout وبعدها Margins."
         },
         {
          "en": "You want to add a table: Insert, then Table.",
          "ar": "عايز تضيف جدول: Insert وبعدها Table."
         },
         {
          "en": "You want to save a copy with a new name: File, then Save As.",
          "ar": "عايز تحفظ نسخة باسم جديد: File وبعدها Save As."
         },
         {
          "en": "You cannot see the ruler: View, then tick Ruler.",
          "ar": "مش شايف المسطرة: View وبعدها علّم على Ruler."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "ribbon",
          "الشريط"
         ],
         [
          "tab",
          "تبويب"
         ],
         [
          "group",
          "مجموعة"
         ],
         [
          "status bar",
          "شريط الحالة"
         ],
         [
          "margin",
          "هامش"
         ],
         [
          "ruler",
          "مسطرة"
         ],
         [
          "cursor",
          "المؤشر"
         ],
         [
          "word count",
          "عدد الكلمات"
         ],
         [
          "view",
          "عرض"
         ],
         [
          "command",
          "أمر"
         ],
         [
          "button",
          "زر"
         ],
         [
          "document",
          "مستند"
         ]
        ]
       },
       {
        "t": "note",
        "en": "If a tab disappears, the window is too narrow or you are in Reading view. Widen the window, or use View then Edit document to get the ribbon back.",
        "ar": "لو تبويب اختفى، فالنافذة ضيقة أو انت في وضع القراءة. وسّع النافذة، أو من View اختار Edit document عشان الشريط يرجع."
       },
       {
        "t": "p",
        "en": "The fastest way to find a command you cannot place is the search box at the top right of the ribbon: type bold, or margin, and Word shows the command with its tab. Learning the tabs matters, but the search box saves you in the middle of work.",
        "ar": "أسرع طريقة تلاقي أمر مش عارف مكانه هي خانة البحث في يمين الشريط: اكتب bold أو margin، ووورد بيوريك الأمر وتبويبه. معرفة التبويبات مهمة، بس خانة البحث بتنقذك وانت في نص الشغل."
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "عايز تحط جدول في المستند، تروح فين؟",
         "en": "You want to put a table in the document. Where do you go?"
        },
        "opts": [
         "Home",
         "Insert",
         "Review",
         "View"
        ],
        "a": 1,
        "why": {
         "ar": "الجدول من تبويب Insert، لأنه مش نص.",
         "en": "A table is on Insert, because it is not text."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "فين تلاقي هوامش الصفحة؟",
         "en": "Where are the page margins?"
        },
        "opts": [
         "Layout",
         "Home",
         "File",
         "References"
        ],
        "a": 0,
        "why": {
         "ar": "Margins في تبويب Layout.",
         "en": "Margins is on the Layout tab."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز تحفظ نسخة باسم تاني، تبدأ من فين؟",
         "en": "You want to save a copy under another name. Where do you start?"
        },
        "opts": [
         "File then Save As",
         "Home then Copy",
         "Insert then File",
         "View then Zoom"
        ],
        "a": 0,
        "why": {
         "ar": "Save As بتحفظ نسخة جديدة باسم جديد.",
         "en": "Save As writes a new file with a new name."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "إيه اللي بيقولك عدد كلمات المستند؟",
         "en": "What tells you the number of words in the document?"
        },
        "opts": [
         "شريط الحالة تحت",
         "المسطرة",
         "تبويب Review",
         "شريط العنوان"
        ],
        "a": 0,
        "why": {
         "ar": "شريط الحالة تحت بيعرض عدد الكلمات.",
         "en": "The status bar at the bottom shows the word count."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: المسطرة بتظهر من تبويب ___.",
         "en": "Complete: The ruler is switched on from the ___ tab."
        },
        "a": [
         "View"
        ],
        "why": {
         "ar": "المسطرة في تبويب View.",
         "en": "The ruler is on the View tab."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الأوامر اللي بتخص المستند نفسه زي الحفظ والطباعة في تبويب ___.",
         "en": "Complete: Commands about the file itself, like save and print, are on the ___ tab."
        },
        "a": [
         "File"
        ],
        "why": {
         "ar": "File للمستند نفسه.",
         "en": "File holds the document-level commands."
        }
       }
      ]
     },
     {
      "id": "w11",
      "mins": 14,
      "title": {
       "ar": "مستند جديد وحفظه: Save وSave As",
       "en": "A new document and saving it: Save and Save As"
      },
      "goal": {
       "ar": "تعمل مستند جديد، تحفظه في المكان الصح بالاسم الصح، وتفرّق بين Save وSave As.",
       "en": "Create a new document, save it in the right place with the right name, and tell Save from Save As."
      },
      "blocks": [
       {
        "t": "p",
        "en": "File then New gives you a blank document, and the first save is the one that matters. Ctrl+S opens the save screen, you choose the folder, you type the name, and you press Save. Until you do that, the document has a name like Document1 and lives nowhere you can find.",
        "ar": "File وبعدها New بتديك مستند فاضي، والحفظة الأولى هي المهمة. Ctrl+S بتفتح شاشة الحفظ، تختار الفولدر، تكتب الاسم، وتدوس Save. وقبل كده المستند اسمه Document1 ومش في مكان تقدر تلاقيه."
       },
       {
        "t": "p",
        "en": "Save writes over the same file with your latest changes. Save As writes a new file and leaves the old one as it was. So Save As is for a copy, a new name, a new folder, or a different format. Ctrl+S afterwards saves into whichever file you chose last.",
        "ar": "Save بتكتب فوق نفس الملف آخر التعديلات. وSave As بتكتب ملف جديد وتسيب القديم زي ما هو. يعني Save As للنسخة، أو الاسم الجديد، أو الفولدر الجديد، أو صيغة مختلفة. وبعدها Ctrl+S بيحفظ في الملف اللي اخترته آخر مرة."
       },
       {
        "t": "tbl",
        "head": [
         "Action",
         "Keys",
         "Result"
        ],
        "rows": [
         [
          "Save",
          "Ctrl+S",
          "writes over the same file"
         ],
         [
          "Save As",
          "F12",
          "new file, old one untouched"
         ],
         [
          "New",
          "Ctrl+N",
          "blank document"
         ],
         [
          "Open",
          "Ctrl+O",
          "the open screen"
         ],
         [
          "Close",
          "Ctrl+W",
          "closes the document"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "اسم الملف",
         "en": "Naming the file"
        },
        "lines": [
         {
          "en": "Bad name: doc1.docx",
          "ar": "اسم وحش: doc1.docx"
         },
         {
          "en": "Good name: 2026-01-حضور-المركز-يناير.docx",
          "ar": "اسم كويس: 2026-01-حضور-المركز-يناير.docx"
         },
         {
          "en": "A good name says the subject and the date.",
          "ar": "الاسم الكويس بيقول الموضوع والتاريخ."
         },
         {
          "en": "Never use / \\ : * ? in a file name.",
          "ar": "ممنوع تستخدم / \\ : * ? في اسم الملف."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "save",
          "يحفظ"
         ],
         [
          "save as",
          "حفظ باسم"
         ],
         [
          "folder",
          "مجلد"
         ],
         [
          "file name",
          "اسم الملف"
         ],
         [
          "extension",
          "امتداد"
         ],
         [
          "docx",
          "صيغة وورد"
         ],
         [
          "overwrite",
          "يكتب فوق"
         ],
         [
          "recent",
          "الأخيرة"
         ],
         [
          "backup",
          "نسخة احتياطية"
         ],
         [
          "desktop",
          "سطح المكتب"
         ],
         [
          "document",
          "مستند"
         ],
         [
          "autosave",
          "حفظ تلقائي"
         ]
        ]
       },
       {
        "t": "note",
        "en": "A file name with a date at the front sorts itself: 2026-01-05 sorts before 2026-02-01. Starting the name with the year is the habit that saves an office from five files called report-final.",
        "ar": "اسم الملف اللي بيبدأ بتاريخ بيرتب نفسه: 2026-01-05 بييجي قبل 2026-02-01. وبدء الاسم بالسنة هو العادة اللي بتحمي المكتب من خمس ملفات اسمها report-final."
       },
       {
        "t": "p",
        "en": "Word keeps a copy every few minutes if AutoSave or AutoRecover is on, and it is what rescues you after a power cut. Check it once: File then Options then Save, and look at the minutes in Save AutoRecover information.",
        "ar": "وورد بيحفظ نسخة كل كام دقيقة لو AutoSave أو AutoRecover شغال، وهي اللي بتنقذك بعد قطعة كهربا. اتأكد منها مرة: File وبعدها Options وبعدها Save، وشوف الدقايق في Save AutoRecover information."
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "عايز تحفظ نسخة باسم جديد وتسيب الأصل زي ما هو:",
         "en": "You want a copy under a new name and the original untouched:"
        },
        "opts": [
         "Ctrl+S",
         "Save As",
         "Print",
         "Ctrl+N"
        ],
        "a": 1,
        "why": {
         "ar": "Save As بتكتب ملف جديد وتسيب القديم.",
         "en": "Save As writes a new file and leaves the old one."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "إيه اللي بيحصل لما تدوس Ctrl+S؟",
         "en": "What happens when you press Ctrl+S?"
        },
        "opts": [
         "بيفتح مستند جديد",
         "بيحفظ التعديلات في نفس الملف",
         "بيطبع",
         "بيقفل المستند"
        ],
        "a": 1,
        "why": {
         "ar": "Ctrl+S = حفظ في نفس الملف.",
         "en": "Ctrl+S saves into the same file."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "أنهي اسم ملف أفضل؟",
         "en": "Which file name is better?"
        },
        "opts": [
         "doc1.docx",
         "new.docx",
         "2026-03-فاتورة-مارس.docx",
         "final final.docx"
        ],
        "a": 2,
        "why": {
         "ar": "الاسم اللي فيه تاريخ وموضوع هو اللي بيلاقي نفسه بعد شهر.",
         "en": "A name with a date and a subject is findable a month later."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "امتداد ملفات وورد الحديثة إيه؟",
         "en": "What is the extension of a modern Word file?"
        },
        "opts": [
         ".docx",
         ".txt",
         ".xlsx",
         ".pdf"
        ],
        "a": 0,
        "why": {
         "ar": "وورد الحديثة .docx.",
         "en": "Modern Word files are .docx."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: عشان أعمل مستند جديد بدوس Ctrl+___.",
         "en": "Complete: To make a new document I press Ctrl+___."
        },
        "a": [
         "N"
        ],
        "why": {
         "ar": "Ctrl+N = مستند جديد.",
         "en": "Ctrl+N is a new document."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: ممنوع في اسم الملف العلامة ___. (الشخطة المايلة)",
         "en": "Complete: You cannot use the ___ sign in a file name."
        },
        "a": [
         "/",
         "slash",
         "\\"
        ],
        "why": {
         "ar": "الشخطة بتقسم مسار الفولدر، فممنوعة في الاسم.",
         "en": "A slash separates folders, so it is not allowed in a name."
        }
       }
      ]
     },
     {
      "id": "w12",
      "mins": 15,
      "title": {
       "ar": "الكتابة بالعربي والإنجليزي في نفس المستند",
       "en": "Arabic and English in the same document"
      },
      "goal": {
       "ar": "تكتب عربي وإنجليزي في نفس السطر من غير ما الترتيب يخرب، وتظبط اتجاه الفقرة.",
       "en": "Type Arabic and English on the same line without the order breaking, and set the paragraph direction."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Word decides the direction of a paragraph from its first strong character, and it decides the direction of each run of words from the letters inside it. That is why a line can look right and a number or a bracket can jump to the wrong end.",
        "ar": "وورد بيحدد اتجاه الفقرة من أول حرف قوي فيها، وبيحدد اتجاه كل مقطع من الحروف اللي جوّاه. عشان كده السطر ممكن يبان صح ورقم أو قوس ينط لوحده في الطرف الغلط."
       },
       {
        "t": "ex",
        "title": {
         "ar": "مثال من الواقع",
         "en": "A real case"
        },
        "lines": [
         {
          "en": "الاجتماع الساعة 10:30 في قاعة (B).",
          "ar": "الاجتماع الساعة 10:30 في قاعة (B)."
         },
         {
          "en": "The bracket jumped because it is neutral: no letters inside it.",
          "ar": "القوس نط لأنه محايد: مفيش حروف جوّاه."
         },
         {
          "en": "Type the bracket with the English keyboard, inside English text.",
          "ar": "اكتب القوس بكيبورد الإنجليزي، جوّا نص إنجليزي."
         },
         {
          "en": "Or write it as قاعة B بين مسافتين.",
          "ar": "أو اكتبها قاعة B بين مسافتين."
         }
        ]
       },
       {
        "t": "p",
        "en": "The two buttons that fix direction are on Home, in the Paragraph group: Right-to-left for an Arabic paragraph and Left-to-right for an English one. Ctrl+Shift is the pair that switches the paragraph direction while you type, and Ctrl+Shift is also how you switch the keyboard language on Windows.",
        "ar": "الزرارين اللي بيظبطوا الاتجاه في Home جوّا مجموعة Paragraph: Right-to-left للفقرة العربي وLeft-to-right للإنجليزي. وCtrl+Shift هي اللي بتبدل اتجاه الفقرة وانت بتكتب، وهي نفسها اللي بتبدل لغة الكيبورد في ويندوز."
       },
       {
        "t": "words",
        "items": [
         [
          "right-to-left",
          "من اليمين للشمال"
         ],
         [
          "left-to-right",
          "من الشمال لليمين"
         ],
         [
          "direction",
          "اتجاه"
         ],
         [
          "paragraph",
          "فقرة"
         ],
         [
          "keyboard",
          "كيبورد"
         ],
         [
          "language",
          "لغة"
         ],
         [
          "neutral",
          "محايد"
         ],
         [
          "bracket",
          "قوس"
         ],
         [
          "number",
          "رقم"
         ],
         [
          "space",
          "مسافة"
         ],
         [
          "alignment",
          "محاذاة"
         ],
         [
          "run",
          "مقطع نص"
         ]
        ]
       },
       {
        "t": "note",
        "en": "A number in an Arabic sentence reads correctly but sits at the visual end of the line. If you need it in a fixed place, put the number inside a short English run, or use a table cell for it.",
        "ar": "الرقم في جملة عربي بيتقرا صح بس بيقعد في طرف السطر البصري. لو محتاجه في مكان ثابت، حط الرقم جوّا مقطع إنجليزي قصير، أو استخدم خانة جدول ليه."
       },
       {
        "t": "p",
        "en": "For a document that is mostly Arabic, set the Normal style to Arabic and right-to-left once, and every new paragraph follows it. Doing it per paragraph is the mistake that leaves a report with three alignments on one page.",
        "ar": "للمستند اللي أغلبه عربي، ظبط نمط Normal على العربي وعلى الاتجاه من اليمين مرة واحدة، وكل فقرة جديدة هتتبعه. وعملها لكل فقرة هو الغلط اللي بيسيب التقرير بتلات محاذاة في صفحة واحدة."
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "فين زرار اتجاه الفقرة؟",
         "en": "Where is the paragraph direction button?"
        },
        "opts": [
         "Home ثم Paragraph",
         "Insert ثم Text",
         "Review ثم Language",
         "File ثم Options"
        ],
        "a": 0,
        "why": {
         "ar": "الاتجاه في مجموعة Paragraph في Home.",
         "en": "Direction sits in the Paragraph group on Home."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "ليه رقم أو قوس بينط للطرف التاني؟",
         "en": "Why does a number or bracket jump to the other end?"
        },
        "opts": [
         "لأنه محايد ومالوش حروف",
         "لأن الخط غلط",
         "لأن الصفحة صغيرة",
         "لأن المستند محمي"
        ],
        "a": 0,
        "why": {
         "ar": "المحايد بياخد اتجاه حسب اللي حواليه.",
         "en": "A neutral character takes the direction of what surrounds it."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "مستند أغلبه عربي، الأفضل تعمل إيه؟",
         "en": "A document that is mostly Arabic. What is best?"
        },
        "opts": [
         "تظبط نمط Normal على العربي مرة واحدة",
         "تظبط كل فقرة لوحدها",
         "تكتب بالإنجليزي",
         "تغيّر الخط كل سطر"
        ],
        "a": 0,
        "why": {
         "ar": "الظبط من النمط بيسري على كل فقرة جديدة.",
         "en": "Setting the style carries to every new paragraph."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "إيه اللي بيبدّل لغة الكيبورد في ويندوز؟",
         "en": "What switches the keyboard language in Windows?"
        },
        "opts": [
         "Ctrl+Shift",
         "Ctrl+S",
         "Alt+F4",
         "Ctrl+P"
        ],
        "a": 0,
        "why": {
         "ar": "Ctrl+Shift بتبدل لغة الإدخال.",
         "en": "Ctrl+Shift switches the input language."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: اتجاه الفقرة العربي اسمه ___-to-left.",
         "en": "Complete: An Arabic paragraph runs right-to-___."
        },
        "a": [
         "left"
        ],
        "why": {
         "ar": "عربي = من اليمين للشمال.",
         "en": "Arabic runs right to left."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: القوس محايد، عشان كده بيلزمه ___ واضح حواليه.",
         "en": "Complete: A bracket is neutral, so it needs clear ___ around it."
        },
        "a": [
         "text",
         "direction"
        ],
        "why": {
         "ar": "المحايد بياخد اتجاه النص اللي حواليه.",
         "en": "Neutral characters follow the text around them."
        }
       }
      ]
     },
     {
      "id": "w13",
      "mins": 14,
      "title": {
       "ar": "التحديد والتحرك: تشتغل بسرعة",
       "en": "Selecting and moving: working fast"
      },
      "goal": {
       "ar": "تحدد كلمة أو سطر أو المستند كله بسرعة، وتتحرك جوّا المستند من غير الماوس.",
       "en": "Select a word, a line or the whole document quickly, and move around it without the mouse."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Everything in Word starts with a selection: you select, then you act. A double click selects a word, a triple click selects a paragraph, and Ctrl+A selects the whole document. Selecting first and pressing second is the habit that prevents half-formatted documents.",
        "ar": "كل حاجة في وورد بتبدأ بتحديد: تحدد وبعدها تنفّذ. الدبل كليك بيحدد كلمة، والتريبل كليك بيحدد فقرة، وCtrl+A بيحدد المستند كله. إنك تحدد الأول وتدوس بعدين هي العادة اللي بتمنع مستندات نصها متنسق."
       },
       {
        "t": "tbl",
        "head": [
         "To select",
         "Do this"
        ],
        "rows": [
         [
          "a word",
          "double click on it"
         ],
         [
          "a sentence",
          "Ctrl + click on it"
         ],
         [
          "a line",
          "click in the left margin"
         ],
         [
          "a paragraph",
          "triple click, or double click in the margin"
         ],
         [
          "the whole document",
          "Ctrl+A"
         ],
         [
          "from cursor to end",
          "Ctrl+Shift+End"
         ]
        ]
       },
       {
        "t": "p",
        "en": "The arrow keys move one character, Ctrl with an arrow moves one word, and Home and End go to the start and end of the line. Ctrl+Home and Ctrl+End take you to the very top and the very bottom of the document, which is the fastest way back to the beginning of a long report.",
        "ar": "الأسهم بتحرك حرف، وCtrl مع السهم بيحرك كلمة، وHome وEnd بيروحوا لأول السطر وآخره. وCtrl+Home وCtrl+End بيوصلوك لأول المستند وآخره، وده أسرع رجوع لأول تقرير طويل."
       },
       {
        "t": "ex",
        "title": {
         "ar": "تحديد بسرعة",
         "en": "Fast selection"
        },
        "lines": [
         {
          "en": "Double click on a word to select it.",
          "ar": "دبل كليك على الكلمة بتحددها."
         },
         {
          "en": "Ctrl+Shift+Right selects the next word.",
          "ar": "Ctrl+Shift+يمين بيحدد الكلمة اللي بعدها."
         },
         {
          "en": "Click in the left margin selects the whole line.",
          "ar": "كليك في الهامش الشمال بيحدد السطر كله."
         },
         {
          "en": "Ctrl+A then Ctrl+C copies the whole document.",
          "ar": "Ctrl+A وبعدها Ctrl+C بينسخ المستند كله."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "select",
          "يحدد"
         ],
         [
          "highlight",
          "يظلل"
         ],
         [
          "cursor",
          "المؤشر"
         ],
         [
          "arrow key",
          "سهم"
         ],
         [
          "margin",
          "هامش"
         ],
         [
          "paragraph",
          "فقرة"
         ],
         [
          "double click",
          "دبل كليك"
         ],
         [
          "shortcut",
          "اختصار"
         ],
         [
          "keyboard",
          "كيبورد"
         ],
         [
          "scroll",
          "يمرر"
         ],
         [
          "page down",
          "صفحة تحت"
         ],
         [
          "jump",
          "ينط"
         ]
        ]
       },
       {
        "t": "note",
        "en": "If a selection will not behave, press the left arrow once to collapse it and start again. Holding Shift while you click somewhere else extends the selection to that point, which is the quick way to select a whole block.",
        "ar": "لو التحديد مش مظبوط، دوس سهم شمال مرة عشان يتلغي وابدأ من جديد. ولو مسكت Shift ودوست في مكان تاني، التحديد بيمتد لحد المكان ده، ودي أسرع طريقة تحدد بلوك كامل."
       },
       {
        "t": "p",
        "en": "Selection is also how you find out what you did: select a paragraph and look at the font size box and the style box. They show the format at the cursor, so a wrong size or a wrong style is visible before you print.",
        "ar": "التحديد كمان بيوريك عملت إيه: حدد فقرة وبص على خانة حجم الخط وخانة النمط. هما بيوروك التنسيق اللي عند المؤشر، فحجم غلط أو نمط غلط بيبان قبل الطباعة."
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "عايز تحدد كلمة واحدة بسرعة:",
         "en": "You want to select one word quickly:"
        },
        "opts": [
         "دبل كليك عليها",
         "كليك مرة",
         "تريبل كليك",
         "Ctrl+A"
        ],
        "a": 0,
        "why": {
         "ar": "الدبل كليك بيحدد الكلمة.",
         "en": "A double click selects the word."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "Ctrl+A بيعمل إيه؟",
         "en": "What does Ctrl+A do?"
        },
        "opts": [
         "يحدد المستند كله",
         "يحفظ",
         "يطبع",
         "يفتح مستند"
        ],
        "a": 0,
        "why": {
         "ar": "A = All، يعني الكل.",
         "en": "A is for All."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز تروح لآخر المستند فورًا:",
         "en": "You want the very end of the document at once:"
        },
        "opts": [
         "Ctrl+End",
         "End",
         "Ctrl+S",
         "Page Down"
        ],
        "a": 0,
        "why": {
         "ar": "Ctrl+End لآخر المستند.",
         "en": "Ctrl+End goes to the end of the document."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "تريبل كليك بيحدد إيه؟",
         "en": "What does a triple click select?"
        },
        "opts": [
         "الفقرة",
         "الكلمة",
         "الحرف",
         "الصفحة"
        ],
        "a": 0,
        "why": {
         "ar": "التريبل كليك بيحدد الفقرة.",
         "en": "A triple click selects the paragraph."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: Ctrl مع سهم بيمشي ___ واحدة.",
         "en": "Complete: Ctrl with an arrow moves one ___ at a time."
        },
        "a": [
         "word"
        ],
        "why": {
         "ar": "Ctrl+سهم = كلمة.",
         "en": "Ctrl plus an arrow moves by word."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: لو مسكت ___ ودوست في مكان تاني، التحديد بيمتد له.",
         "en": "Complete: If you hold ___ and click elsewhere, the selection extends there."
        },
        "a": [
         "Shift"
        ],
        "why": {
         "ar": "Shift بيمد التحديد.",
         "en": "Shift extends the selection."
        }
       }
      ]
     },
     {
      "id": "w14",
      "mins": 14,
      "title": {
       "ar": "التراجع والبحث والاستبدال",
       "en": "Undo, find and replace"
      },
      "goal": {
       "ar": "ترجع عن غلطة، تلاقي كلمة في مستند طويل، وتبدّل كلمة بكلمة في المستند كله مرة واحدة.",
       "en": "Undo a mistake, find a word in a long document, and replace a word everywhere at once."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Ctrl+Z undoes the last action, and pressing it again undoes the one before. Ctrl+Y puts it back. The undo list survives a lot of work, so a wrong Replace is not a disaster: press Ctrl+Z once and every replacement goes back together.",
        "ar": "Ctrl+Z بيرجع عن آخر خطوة، ولو دوست تاني بيرجع عن اللي قبلها. وCtrl+Y بيرجعها. وقائمة التراجع بتستحمل شغل كتير، فاستبدال غلط مش كارثة: دوس Ctrl+Z مرة وكل الاستبدالات ترجع مع بعض."
       },
       {
        "t": "p",
        "en": "Ctrl+F opens the search box and jumps to the first match. Ctrl+H opens Find and Replace: you type what to find, what to put instead, and then Replace or Replace All. Replace All is fast and dangerous, because it changes every match in the document without asking.",
        "ar": "Ctrl+F بتفتح خانة البحث وتنطك لأول نتيجة. وCtrl+H بتفتح Find and Replace: تكتب اللي بتدور عليه، واللي تحطه بداله، وبعدها Replace أو Replace All. وReplace All سريعة وخطيرة، لأنها بتغيّر كل النتايج في المستند من غير ما تسأل."
       },
       {
        "t": "ex",
        "title": {
         "ar": "استبدال آمن",
         "en": "A safe replace"
        },
        "lines": [
         {
          "en": "Find: 2025    Replace: 2026",
          "ar": "دوّر على: 2025    استبدل بـ: 2026"
         },
         {
          "en": "Press Find Next once, look, then Replace.",
          "ar": "دوس Find Next مرة، شوف، وبعدها Replace."
         },
         {
          "en": "When the first three look right, use Replace All.",
          "ar": "لما أول تلاتة يطلعوا صح، استخدم Replace All."
         },
         {
          "en": "Then Ctrl+Z if anything went wrong.",
          "ar": "وبعدها Ctrl+Z لو حاجة غلطت."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "undo",
          "تراجع"
         ],
         [
          "redo",
          "إعادة"
         ],
         [
          "find",
          "بحث"
         ],
         [
          "replace",
          "استبدال"
         ],
         [
          "match",
          "نتيجة مطابقة"
         ],
         [
          "case",
          "حالة الحرف"
         ],
         [
          "whole word",
          "كلمة كاملة"
         ],
         [
          "replace all",
          "استبدال الكل"
         ],
         [
          "wildcard",
          "رمز بديل"
         ],
         [
          "search",
          "يبحث"
         ],
         [
          "next",
          "التالي"
         ],
         [
          "occurrence",
          "مرة ظهور"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Before Replace All, tick Match case when the word is also part of another word. Replacing all with case off turns ورد into ورد in places you did not mean, and undoing it also undoes the good ones.",
        "ar": "قبل Replace All، علّم على Match case لما الكلمة تكون جزء من كلمة تانية. الاستبدال من غير حالة الحروف بيغيّر كلمات في أماكن مش قصدها، وتراجعه بيرجع الكويس كمان."
       },
       {
        "t": "p",
        "en": "The same box has More, and inside it Whole words only and Match case. Whole words only stops a search for cat from finding catch. These two ticks are what turn a blunt replace into a careful one.",
        "ar": "نفس الخانة فيها More، وجوّاها Whole words only وMatch case. خيار Whole words only بيمنع البحث عن cat إنه يلاقي catch. والتكتين دول هما اللي بيحولوا الاستبدال من أعمى لدقيق."
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "Ctrl+Z بيعمل إيه؟",
         "en": "What does Ctrl+Z do?"
        },
        "opts": [
         "يرجع عن آخر خطوة",
         "يحفظ",
         "يطبع",
         "يفتح البحث"
        ],
        "a": 0,
        "why": {
         "ar": "Z = Undo.",
         "en": "Z is Undo."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز تبدّل كلمة بكلمة في المستند كله:",
         "en": "You want to change one word to another through the whole document:"
        },
        "opts": [
         "Ctrl+H ثم Replace All",
         "Ctrl+F ثم Enter",
         "Ctrl+S",
         "Ctrl+P"
        ],
        "a": 0,
        "why": {
         "ar": "Ctrl+H للاستبدال.",
         "en": "Ctrl+H is Find and Replace."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "إيه أخطر حاجة في Replace All؟",
         "en": "What is the risk in Replace All?"
        },
        "opts": [
         "بتغيّر كل النتايج من غير سؤال",
         "بطيئة",
         "بتحفظ الملف",
         "بتطبع"
        ],
        "a": 0,
        "why": {
         "ar": "بتغيّر كل حاجة مرة واحدة.",
         "en": "It changes every match at once."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز البحث يلاقي كلمة كاملة بس:",
         "en": "You want the search to match whole words only:"
        },
        "opts": [
         "علّم على Whole words only",
         "علّم على Match case",
         "تستخدم Replace All",
         "تكبر الخط"
        ],
        "a": 0,
        "why": {
         "ar": "Whole words only بتمنع المطابقة الجزئية.",
         "en": "Whole words only blocks partial matches."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: Ctrl+___ بيفتح البحث.",
         "en": "Complete: Ctrl+___ opens search."
        },
        "a": [
         "F"
        ],
        "why": {
         "ar": "Ctrl+F = Find.",
         "en": "Ctrl+F is Find."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: لو التراجع مش كفاية، Ctrl+___ بيرجع الخطوة.",
         "en": "Complete: If undo went too far, Ctrl+___ brings the step back."
        },
        "a": [
         "Y"
        ],
        "why": {
         "ar": "Ctrl+Y = Redo.",
         "en": "Ctrl+Y is Redo."
        }
       }
      ]
     },
     {
      "id": "w15",
      "mins": 14,
      "title": {
       "ar": "قص ونسخ ولصق من غير ما التنسيق يخرب",
       "en": "Cut, copy and paste without wrecking the format"
      },
      "goal": {
       "ar": "تنقل نص من مستند لمستند وتختار التنسيق الصح وقت اللصق.",
       "en": "Move text between documents and choose the right format when you paste."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Ctrl+C copies, Ctrl+X cuts, Ctrl+V pastes. The trouble is that paste carries the source format with it: text copied from a web page arrives with its font, its colours and its line spacing, and the report stops looking like a report.",
        "ar": "Ctrl+C بينسخ، وCtrl+X بيقص، وCtrl+V بيلزق. المشكلة إن اللصق بيجي معاه تنسيق المصدر: نص من صفحة ويب بيوصل بخطه وألوانه ومسافاته، والتقرير بيبطّل يبان تقرير."
       },
       {
        "t": "tbl",
        "head": [
         "Paste option",
         "Keeps",
         "Use it for"
        ],
        "rows": [
         [
          "Keep Source Formatting",
          "everything from the source",
          "rarely; a designed block"
         ],
         [
          "Merge Formatting",
          "the destination's style",
          "most text from other documents"
         ],
         [
          "Keep Text Only",
          "plain text, nothing else",
          "text from the web or from email"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "اللصق الصح",
         "en": "The right paste"
        },
        "lines": [
         {
          "en": "Copy text from a web page.",
          "ar": "انسخ نص من صفحة ويب."
         },
         {
          "en": "In Word, right click and choose Keep Text Only.",
          "ar": "في وورد، كليك يمين واختار Keep Text Only."
         },
         {
          "en": "The text takes the document's own font and size.",
          "ar": "النص بياخد خط المستند وحجمه."
         },
         {
          "en": "Ctrl+Shift+V does the same in many programs.",
          "ar": "وCtrl+Shift+V بيعمل نفس الحاجة في برامج كتير."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "copy",
          "ينسخ"
         ],
         [
          "cut",
          "يقص"
         ],
         [
          "paste",
          "يلزق"
         ],
         [
          "format",
          "تنسيق"
         ],
         [
          "plain text",
          "نص عادي"
         ],
         [
          "merge",
          "يدمج"
         ],
         [
          "clipboard",
          "الحافظة"
         ],
         [
          "source",
          "المصدر"
         ],
         [
          "destination",
          "الهدف"
         ],
         [
          "style",
          "نمط"
         ],
         [
          "font",
          "خط"
         ],
         [
          "keep",
          "يحتفظ"
         ]
        ]
       },
       {
        "t": "note",
        "en": "After pasting, a small clipboard button appears next to the text. Click it to change your mind about the paste option without pasting again. It disappears as soon as you type, so it is a ten second window.",
        "ar": "بعد اللصق بيظهر زرار صغير للحافظة جنب النص. دوس عليه تغيّر رأيك في نوع اللصق من غير ما تلزق تاني. وبيختفي أول ما تكتب، فهو نافذة عشر ثواني."
       },
       {
        "t": "p",
        "en": "For moving a paragraph inside one document, do not cut and paste: select it and press Ctrl+Alt+Up or Ctrl+Alt+Down, and the paragraph moves whole, taking its format with it. That is the safe way to reorder a report.",
        "ar": "لنقل فقرة جوّا نفس المستند، متقصش وتلزق: حددها ودوس Ctrl+Alt+فوق أو Ctrl+Alt+تحت، والفقرة بتتحرك كاملة ومعاها تنسيقها. دي الطريقة الآمنة لإعادة ترتيب تقرير."
       },
       {
        "t": "p",
        "en": "Two more habits keep a document clean: paste, then check the clipboard button before you type anything, and never paste into a paragraph whose format you have not looked at. The paste takes the destination's format, so a wrong destination gives a wrong result however careful the copy was.",
        "ar": "عادتين كمان بيخلوا المستند نضيف: الزق وبعدها بص على زرار الحافظة قبل ما تكتب أي حاجة، ومتلزقش في فقرة ماشوفتش تنسيقها. واللزق بياخد تنسيق المكان، فالمكان الغلط بيدي نتيجة غلط مهما كان النسخ دقيق."
       },
       {
        "t": "note",
        "en": "Ctrl+Shift+C and Ctrl+Shift+V copy and paste formatting only, which is the same job as the painter but from the keyboard. It is worth learning if you format a lot of headings by hand.",
        "ar": "Ctrl+Shift+C وCtrl+Shift+V بينسخوا ويلزقوا التنسيق بس، وده نفس شغل ناسخ التنسيق لكن من الكيبورد. يستاهل تتعلمه لو بتنسّق عناوين كتير بالإيد."
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "نص من صفحة ويب وقع في التقرير بخط غريب، تعمل إيه؟",
         "en": "Text from a web page lands in the report in a strange font. What do you do?"
        },
        "opts": [
         "تلزق بـ Keep Text Only",
         "تغيّر الخط يدوي لكل سطر",
         "تعيد تشغيل وورد",
         "تحفظ المستند"
        ],
        "a": 0,
        "why": {
         "ar": "Keep Text Only بياخد النص بس ويطبق تنسيق المستند.",
         "en": "Keep Text Only takes the text and uses the document's format."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "Ctrl+X بيعمل إيه؟",
         "en": "What does Ctrl+X do?"
        },
        "opts": [
         "يقص",
         "ينسخ",
         "يلزق",
         "يحفظ"
        ],
        "a": 0,
        "why": {
         "ar": "X = Cut.",
         "en": "X is Cut."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز تحرك فقرة لفوق في نفس المستند بأمان:",
         "en": "You want to move a paragraph up safely inside the same document:"
        },
        "opts": [
         "Ctrl+Alt+Up",
         "Ctrl+Z",
         "Ctrl+P",
         "Ctrl+N"
        ],
        "a": 0,
        "why": {
         "ar": "Ctrl+Alt+فوق بينقل الفقرة كاملة.",
         "en": "Ctrl+Alt+Up moves the paragraph whole."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "أنهي خيار لصق بيحتفظ بتنسيق المصدر؟",
         "en": "Which paste option keeps the source formatting?"
        },
        "opts": [
         "Keep Source Formatting",
         "Keep Text Only",
         "Merge Formatting",
         "Paste Special"
        ],
        "a": 0,
        "why": {
         "ar": "اسمه بيقول معناه.",
         "en": "The name says it."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: Ctrl+___ بينسخ.",
         "en": "Complete: Ctrl+___ copies."
        },
        "a": [
         "C"
        ],
        "why": {
         "ar": "C = Copy.",
         "en": "C is Copy."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: النص العادي من غير تنسيق اسمه ___ text.",
         "en": "Complete: Text with no formatting is called ___ text."
        },
        "a": [
         "plain"
        ],
        "why": {
         "ar": "plain text = نص عادي.",
         "en": "plain text."
        }
       }
      ]
     }
    ]
   },
   {
    "id": "w-u5",
    "title": {
     "ar": "الوحدة 5 — تنسيق النص",
     "en": "Unit 5 — Formatting text"
    },
    "lessons": [
     {
      "id": "w16",
      "mins": 15,
      "title": {
       "ar": "الخط والحجم والغامق والمائل والتسطير",
       "en": "Font, size, bold, italic and underline"
      },
      "goal": {
       "ar": "تنسّق نص في وورد بالزرار الأربعة اللي بيتستخدموا كل يوم، وتعرف امتى تستخدم كل واحد.",
       "en": "Format text in Word with the four buttons used every day, and know when each one belongs."
      },
      "blocks": [
       {
        "t": "p",
        "en": "The Font group on Home holds the font name, the size, and four switches: Bold, Italic, Underline and the colour. Select the text first, then press; if you press without a selection, the format applies to what you type next, and that surprise is why text comes out bold for no reason.",
        "ar": "مجموعة Font في Home فيها اسم الخط والحجم وأربع مفاتيح: غامق، مائل، تسطير، واللون. حدد النص الأول وبعدها دوس؛ ولو دوست من غير تحديد، التنسيق بيتطبق على اللي هتكتبه بعدها، والمفاجأة دي هي سبب إن نص بيطلع غامق من غير سبب."
       },
       {
        "t": "p",
        "en": "Bold is for a word that must be seen: a heading, a total, a warning. Italic is for a foreign word, a book title or a term you are defining. Underline belongs to links in most modern documents, so use it rarely, and never use all three at once.",
        "ar": "الغامق لكلمة لازم تتشاف: عنوان، إجمالي، تحذير. والمائل لكلمة أجنبية أو اسم كتاب أو مصطلح بتعرّفه. والتسطير بقى في معظم المستندات الحديثة للروابط، فاستخدمه قليل، ومتجمعش التلاتة مع بعض أبدًا."
       },
       {
        "t": "tbl",
        "head": [
         "Shortcut",
         "Does"
        ],
        "rows": [
         [
          "Ctrl+B",
          "bold"
         ],
         [
          "Ctrl+I",
          "italic"
         ],
         [
          "Ctrl+U",
          "underline"
         ],
         [
          "Ctrl+Shift+>",
          "bigger by one step"
         ],
         [
          "Ctrl+Shift+<",
          "smaller by one step"
         ],
         [
          "Ctrl+Space",
          "clears character format"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "عنوان التقرير",
         "en": "A report heading"
        },
        "lines": [
         {
          "en": "Select the title line.",
          "ar": "حدد سطر العنوان."
         },
         {
          "en": "Press Ctrl+B and choose size 18.",
          "ar": "دوس Ctrl+B واختار حجم 18."
         },
         {
          "en": "Leave the rest of the page at 12.",
          "ar": "سيب باقي الصفحة على 12."
         },
         {
          "en": "Two sizes on one page is enough; five is a poster.",
          "ar": "حجمين في الصفحة كفاية؛ خمسة يبقوا بوستر."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "font",
          "خط"
         ],
         [
          "font size",
          "حجم الخط"
         ],
         [
          "bold",
          "غامق"
         ],
         [
          "italic",
          "مائل"
         ],
         [
          "underline",
          "تسطير"
         ],
         [
          "heading",
          "عنوان"
         ],
         [
          "body text",
          "نص المتن"
         ],
         [
          "highlight",
          "تظليل"
         ],
         [
          "colour",
          "لون"
         ],
         [
          "clear format",
          "مسح التنسيق"
         ],
         [
          "case",
          "حالة الحرف"
         ],
         [
          "subscript",
          "منخفض"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Arabic and English need different fonts. A font that reads well in English can look broken in Arabic, so set the Arabic font and the English font separately: Font, then the two language boxes at the top of the dialog.",
        "ar": "العربي والإنجليزي محتاجين خطوط مختلفة. الخط اللي بيقرا كويس بالإنجليزي ممكن يبان مكسور بالعربي، فظبط خط العربي وخط الإنجليزي كل واحد لوحده: Font، وبعدها خانتين اللغة في أول نافذة الخط."
       },
       {
        "t": "p",
        "en": "When a pasted paragraph arrives in a font you cannot identify, select it and press Ctrl+Space. That clears the character format back to the document's own font, size and colour, and leaves the paragraph format alone, which is exactly what you want.",
        "ar": "لما فقرة ملزوقة تيجي بخط مش عارفه، حددها ودوس Ctrl+Space. ده بيرجّع تنسيق الحروف لخط المستند وحجمه ولونه، وبيسيب تنسيق الفقرة زي ما هو، وده بالظبط اللي انت عايزه."
       },
       {
        "t": "ex",
        "title": {
         "ar": "تنسيق مشترك",
         "en": "Shared formatting"
        },
        "lines": [
         {
          "en": "A total in a table: bold, nothing else.",
          "ar": "إجمالي في جدول: غامق وبس."
         },
         {
          "en": "A word in another language: italic.",
          "ar": "كلمة بلغة تانية: مائل."
         },
         {
          "en": "A warning for the reader: bold, not underline.",
          "ar": "تحذير للقارئ: غامق مش تسطير."
         },
         {
          "en": "A heading: bold plus a larger size, not a colour.",
          "ar": "عنوان: غامق مع حجم أكبر، مش لون."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "الإجمالي المستحق: 4250 جنيهًا",
         "en": "Total due: 4,250 pounds"
        },
        "q": {
         "ar": "خلي سطر الإجمالي غامق عشان يتشاف.",
         "en": "Make the total line bold so it stands out."
        },
        "need": {
         "bold": true
        },
        "why": {
         "ar": "الغامق من الصفحة الرئيسية في مجموعة الخط، وبيتطبق على المحدد أو على اللي هتكتبه.",
         "en": "Bold is on Home in the Font group and applies to the selection."
        },
        "wrong": {
         "italic": {
          "ar": "ده المائل مش الغامق. الغامق هو B.",
          "en": "That is italic, not bold. Bold is the B."
         }
        }
       },
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "كلمة Agenda في أول سطر",
         "en": "The word Agenda on the first line"
        },
        "q": {
         "ar": "خلي كلمة إنجليزية أجنبية في النص مائلة.",
         "en": "Make the foreign word italic."
        },
        "need": {
         "italic": true
        },
        "why": {
         "ar": "المائل من الصفحة الرئيسية، وبيستخدم للكلمات الأجنبية وأسماء الكتب.",
         "en": "Italic is on Home and is used for foreign words and titles."
        },
        "wrong": {
         "bold": {
          "ar": "الغامق مش المائل. المائل هو I.",
          "en": "That is bold. Italic is the I."
         }
        }
       },
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "عنوان التقرير الشهري",
         "en": "Monthly report"
        },
        "q": {
         "ar": "كبّر خط العنوان خطوة واحدة.",
         "en": "Make the heading one size larger."
        },
        "need": {
         "size": "large"
        },
        "why": {
         "ar": "حجم الخط من مجموعة الخط في الصفحة الرئيسية.",
         "en": "Font size is in the Font group on Home."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "إيه اللي بيحصل لو دوست Ctrl+B من غير ما تحدد حاجة؟",
         "en": "What happens if you press Ctrl+B with nothing selected?"
        },
        "opts": [
         "اللي هتكتبه بعدها يطلع غامق",
         "المستند كله يبقى غامق",
         "مفيش حاجة",
         "الملف يتقفل"
        ],
        "a": 0,
        "why": {
         "ar": "التنسيق بيتطبق على الكتابة الجاية.",
         "en": "The format applies to what you type next."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "امتى تستخدم المائل؟",
         "en": "When do you use italic?"
        },
        "opts": [
         "كلمة أجنبية أو اسم كتاب",
         "كل العناوين",
         "الإجماليات",
         "أرقام الصفحات"
        ],
        "a": 0,
        "why": {
         "ar": "المائل للكلمات الأجنبية وأسماء الكتب.",
         "en": "Italic is for foreign words and titles."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: لمسح تنسيق الحروف من نص محدد بدوس Ctrl+___.",
         "en": "Complete: To clear character formatting from a selection, press Ctrl+___."
        },
        "a": [
         "Space"
        ],
        "why": {
         "ar": "Ctrl+Space بيمسح تنسيق الحروف.",
         "en": "Ctrl+Space clears character format."
        }
       }
      ]
     },
     {
      "id": "w17",
      "mins": 14,
      "title": {
       "ar": "المحاذاة: توسيط وضبط النص",
       "en": "Alignment: centring and justifying"
      },
      "goal": {
       "ar": "تحاذي الفقرات صح: شمال للعربي، توسيط للعناوين، وضبط للنص الطويل.",
       "en": "Align paragraphs correctly: right for Arabic, centred headings, justified body text."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Four alignment buttons sit in the Paragraph group: left, centre, right and justify. Justify stretches every line to both margins, which looks tidy in a report and terrible in a short paragraph or a title, because it opens wide gaps between words.",
        "ar": "أربع أزرار محاذاة في مجموعة Paragraph: شمال، توسيط، يمين، وضبط. والضبط بيمد كل سطر على الهامشين، وده بيبان مرتب في تقرير وبشع في فقرة قصيرة أو عنوان، لأنه بيفتح فراغات واسعة بين الكلمات."
       },
       {
        "t": "p",
        "en": "In an Arabic document the body text is right aligned, or justified, and a heading is centred only if it is a title on its own line. Centring a paragraph of five lines is one of the clearest signs of a document made by someone who has not been shown.",
        "ar": "في المستند العربي نص المتن بيتحاذى يمين، أو بيتضبط، والعنوان بيتوسّط بس لو كان سطر لوحده. وتوسيط فقرة من خمس سطور من أوضح العلامات على مستند عمله حد محدش وراه."
       },
       {
        "t": "tbl",
        "head": [
         "Shortcut",
         "Alignment"
        ],
        "rows": [
         [
          "Ctrl+L",
          "left"
         ],
         [
          "Ctrl+E",
          "centre"
         ],
         [
          "Ctrl+R",
          "right"
         ],
         [
          "Ctrl+J",
          "justify"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "صفحة أولى",
         "en": "A first page"
        },
        "lines": [
         {
          "en": "The centre name: centred and bold.",
          "ar": "اسم المركز: متوسّط وغامق."
         },
         {
          "en": "The address under it: centred, smaller.",
          "ar": "العنوان تحته: متوسّط وأصغر."
         },
         {
          "en": "The body: right aligned or justified.",
          "ar": "المتن: محاذاة يمين أو ضبط."
         },
         {
          "en": "A signature line: left aligned.",
          "ar": "سطر التوقيع: محاذاة شمال."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "align",
          "يحاذي"
         ],
         [
          "left",
          "شمال"
         ],
         [
          "right",
          "يمين"
         ],
         [
          "centre",
          "توسيط"
         ],
         [
          "justify",
          "ضبط"
         ],
         [
          "paragraph",
          "فقرة"
         ],
         [
          "gap",
          "فراغ"
         ],
         [
          "margin",
          "هامش"
         ],
         [
          "heading",
          "عنوان"
         ],
         [
          "body",
          "متن"
         ],
         [
          "signature",
          "توقيع"
         ],
         [
          "spacing",
          "تباعد"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Alignment belongs to the paragraph, not to the words. So you click anywhere inside the line and press the button; you do not need to select the whole paragraph, and selecting half of it changes the whole paragraph anyway.",
        "ar": "المحاذاة بتاعة الفقرة مش بتاعة الكلمات. فبتدوس جوّا السطر والزرار بيشتغل؛ مش محتاج تحدد الفقرة كلها، ولو حددت نصها التغيير بيطبق على الفقرة كلها برضه."
       },
       {
        "t": "p",
        "en": "A justified paragraph sometimes leaves one word alone on the last line with huge spaces around it. If that happens, press Shift+Enter at the end of the line before it, which breaks the line without starting a new paragraph, and the gap closes.",
        "ar": "الفقرة المضبوطة ساعات بتسيب كلمة لوحدها في آخر سطر بفراغات ضخمة حواليها. لو حصل ده، دوس Shift+Enter في آخر السطر اللي قبله، وده بيكسر السطر من غير ما يبدأ فقرة جديدة، والفراغ بيتقفل."
       },
       {
        "t": "ex",
        "title": {
         "ar": "غلط شائع",
         "en": "A common mistake"
        },
        "lines": [
         {
          "en": "Wrong: a five line paragraph centred.",
          "ar": "غلط: فقرة خمس سطور متوسّطة."
         },
         {
          "en": "Right: the heading centred, the paragraph right aligned.",
          "ar": "صح: العنوان متوسّط والفقرة محاذاة يمين."
         },
         {
          "en": "Wrong: spaces typed to push text to the right.",
          "ar": "غلط: مسافات مكتوبة عشان تزق النص لليمين."
         },
         {
          "en": "Right: the alignment button, or a right indent.",
          "ar": "صح: زرار المحاذاة، أو مسافة بادئة يمين."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "مركز الحياة للتدريب",
         "en": "Al-Hayat Training Centre"
        },
        "q": {
         "ar": "وسّط اسم المركز في أول الصفحة.",
         "en": "Centre the centre's name on the first line."
        },
        "need": {
         "align": "center"
        },
        "why": {
         "ar": "التوسيط من مجموعة Paragraph في الصفحة الرئيسية.",
         "en": "Centre is in the Paragraph group on Home."
        }
       },
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "يتشرف المركز بدعوتكم لحضور حفل التخرج السنوي في قاعة المركز الرئيسية.",
         "en": "The centre invites you to the annual graduation in the main hall."
        },
        "q": {
         "ar": "اضبط الفقرة على الهامشين.",
         "en": "Justify the paragraph to both margins."
        },
        "need": {
         "align": "justify"
        },
        "why": {
         "ar": "الضبط بيمد السطر على الهامشين، ومناسب للمتن الطويل.",
         "en": "Justify stretches the line to both margins and suits body text."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "في مستند عربي، نص المتن بيتحاذى فين؟",
         "en": "In an Arabic document, where does body text align?"
        },
        "opts": [
         "يمين أو ضبط",
         "توسيط",
         "شمال",
         "مفيش محاذاة"
        ],
        "a": 0,
        "why": {
         "ar": "العربي بيبدأ من اليمين.",
         "en": "Arabic reads from the right."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "امتى التوسيط يبقى صح؟",
         "en": "When is centring correct?"
        },
        "opts": [
         "عنوان سطر لوحده",
         "فقرة طويلة",
         "جدول",
         "قائمة نقطية"
        ],
        "a": 0,
        "why": {
         "ar": "التوسيط للعناوين القصيرة.",
         "en": "Centring is for short headings."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الضبط اختصاره Ctrl+___.",
         "en": "Complete: Justify is Ctrl+___."
        },
        "a": [
         "J"
        ],
        "why": {
         "ar": "J = Justify.",
         "en": "J is Justify."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: كسر السطر من غير فقرة جديدة بـ ___.",
         "en": "Complete: A line break without a new paragraph is ___."
        },
        "a": [
         "Shift+Enter"
        ],
        "why": {
         "ar": "Shift+Enter بيكسر السطر بس.",
         "en": "Shift+Enter breaks the line only."
        }
       }
      ]
     },
     {
      "id": "w18",
      "mins": 15,
      "title": {
       "ar": "القوائم النقطية والمرقمة",
       "en": "Bulleted and numbered lists"
      },
      "goal": {
       "ar": "تعمل قايمة نقطية ومرقمة وتوقفها، وتفهم ليه القايمة بتكمل الترقيم لوحدها.",
       "en": "Make a bulleted and a numbered list, stop it, and understand why the numbering continues on its own."
      },
      "blocks": [
       {
        "t": "p",
        "en": "The two buttons are next to alignment: Bullets for a list with no order, Numbering for steps where order matters. Press the button first and then type, or select the lines and press it after; both work, and pressing Enter at the end of a line gives you the next bullet automatically.",
        "ar": "الزرارين جنب المحاذاة: النقطي لقايمة من غير ترتيب، والمرقّم لخطوات الترتيب فيها مهم. دوس الزرار واكتب، أو حدد السطور ودوس بعده؛ الاتنين شغالين، والEnter في آخر سطر بيديك النقطة اللي بعدها لوحده."
       },
       {
        "t": "p",
        "en": "To stop the list, press Enter twice, or press Backspace on the empty bullet. That second press is the one people miss, and it is why a document sometimes has an extra bullet nobody wanted at the end of a page.",
        "ar": "عشان توقف القايمة، دوس Enter مرتين، أو دوس Backspace على النقطة الفاضية. الضغطة التانية دي هي اللي الناس بتنساها، وهي سبب إن مستند ساعات بيبقى فيه نقطة زيادة محدش عايزها في آخر الصفحة."
       },
       {
        "t": "tbl",
        "head": [
         "List",
         "Use it for"
        ],
        "rows": [
         [
          "Bullets",
          "items with no order: tools, notes, features"
         ],
         [
          "Numbering",
          "steps: 1, 2, 3 in the order they happen"
         ],
         [
          "Multilevel",
          "sections and subsections: 1, 1.1, 1.1.1"
         ],
         [
          "Checklist",
          "items with a box, for a procedure to tick"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "قايمة خطوات",
         "en": "A list of steps"
        },
        "lines": [
         {
          "en": "1. Switch off the machine.",
          "ar": "١. اقفل الماكينة."
         },
         {
          "en": "2. Remove the cover.",
          "ar": "٢. شيل الغطا."
         },
         {
          "en": "3. Check the belt.",
          "ar": "٣. راجع السير."
         },
         {
          "en": "A step list is numbered; a tool list is bulleted.",
          "ar": "قايمة الخطوات مرقّمة؛ وقايمة العدد نقطية."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "bullets",
          "تعداد نقطي"
         ],
         [
          "numbering",
          "ترقيم"
         ],
         [
          "list",
          "قايمة"
         ],
         [
          "indent",
          "مسافة بادئة"
         ],
         [
          "step",
          "خطوة"
         ],
         [
          "item",
          "عنصر"
         ],
         [
          "multilevel",
          "متعدد المستويات"
         ],
         [
          "checklist",
          "قايمة مهام"
         ],
         [
          "order",
          "ترتيب"
         ],
         [
          "subitem",
          "عنصر فرعي"
         ],
         [
          "tab",
          "مسافة جدولة"
         ],
         [
          "level",
          "مستوى"
         ]
        ]
       },
       {
        "t": "note",
        "en": "When numbering continues from an earlier list in the document, right click the number and choose Restart at 1. Word is treating both lists as one list, which is useful sometimes and wrong most of the time.",
        "ar": "لما الترقيم يكمل من قايمة قبلها في المستند، كليك يمين على الرقم واختار Restart at 1. وورد بيعتبر القايمتين قايمة واحدة، وده مفيد ساعات وغلط في معظم الأوقات."
       },
       {
        "t": "p",
        "en": "A bullet's indentation is set on the ruler, not with the space bar. Drag the small triangle to move the text, and the square under it to move the bullet itself. Typing spaces to line a list up is the habit that breaks the moment the font changes.",
        "ar": "مسافة النقطة بتتظبط من المسطرة مش بالمسافة. اسحب المثلث الصغير لتحريك النص، والمربع اللي تحته لتحريك النقطة نفسها. وكتابة مسافات لترتيب قايمة هي العادة اللي بتتكسر أول ما الخط يتغير."
       },
       {
        "t": "ex",
        "title": {
         "ar": "نقطي ولا مرقّم",
         "en": "Bulleted or numbered"
        },
        "lines": [
         {
          "en": "Tools needed: bulleted.",
          "ar": "العدد المطلوبة: نقطية."
         },
         {
          "en": "How to start the machine: numbered.",
          "ar": "إزاي تشغّل الماكينة: مرقّمة."
         },
         {
          "en": "Safety rules: bulleted, and bold the dangerous one.",
          "ar": "قواعد السلامة: نقطية، وغمّق الخطير منها."
         },
         {
          "en": "Monthly report sections: multilevel.",
          "ar": "أقسام التقرير الشهري: متعدد المستويات."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "مفك صليبة - مفتاح إنجليزي - شاكوش",
         "en": "Screwdriver, spanner, hammer"
        },
        "q": {
         "ar": "حوّل سطر العدد لقايمة نقطية.",
         "en": "Turn the tools line into a bulleted list."
        },
        "need": {
         "bullets": true
        },
        "why": {
         "ar": "التعداد النقطي من مجموعة Paragraph في الصفحة الرئيسية.",
         "en": "Bullets are in the Paragraph group on Home."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "إزاي توقف القايمة النقطية؟",
         "en": "How do you stop a bulleted list?"
        },
        "opts": [
         "Enter مرتين أو Backspace على النقطة",
         "Ctrl+S",
         "Ctrl+B",
         "تقفل الملف"
        ],
        "a": 0,
        "why": {
         "ar": "Enter مرتين أو Backspace بيمسح النقطة.",
         "en": "Two Enters, or Backspace on the empty bullet."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "قايمة خطوات تشغيل الماكينة تبقى:",
         "en": "A list of steps to start the machine is:"
        },
        "opts": [
         "مرقّمة",
         "نقطية",
         "متوسّطة",
         "مائلة"
        ],
        "a": 0,
        "why": {
         "ar": "الترتيب مهم، فالترقيم.",
         "en": "Order matters, so numbering."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الترقيم كمل من قايمة قديمة، تعمل إيه؟",
         "en": "The numbering continues from an earlier list. What do you do?"
        },
        "opts": [
         "كليك يمين ثم Restart at 1",
         "تكتب الأرقام بإيدك",
         "تمسح القايمة",
         "تغيّر الخط"
        ],
        "a": 0,
        "why": {
         "ar": "Restart at 1 بيبدأ الترقيم من الأول.",
         "en": "Restart at 1 starts the count again."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: مسافة القايمة بتتظبط من ___ مش بالمسافات.",
         "en": "Complete: A list's indentation is set on the ___, not with spaces."
        },
        "a": [
         "ruler",
         "المسطرة"
        ],
        "why": {
         "ar": "المسطرة هي اللي بتحدد المسافة البادئة.",
         "en": "The ruler sets the indent."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: القايمة اللي فيها أقسام وأقسام فرعية اسمها ___.",
         "en": "Complete: A list with sections and subsections is a ___ list."
        },
        "a": [
         "multilevel"
        ],
        "why": {
         "ar": "multilevel = متعدد المستويات.",
         "en": "multilevel."
        }
       }
      ]
     },
     {
      "id": "w19",
      "mins": 14,
      "title": {
       "ar": "المسافات بين السطور والمسافة البادئة",
       "en": "Line spacing and indents"
      },
      "goal": {
       "ar": "تظبط تباعد السطور والمسافة قبل وبعد الفقرة، وتعرف الفرق بينهم وبين المسافة البادئة.",
       "en": "Set line spacing and the space before and after a paragraph, and tell them apart from an indent."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Three different spaces live in the Paragraph group and students mix them. Line spacing is the space between lines inside one paragraph. Space before and after is the gap between one paragraph and the next. An indent is how far the paragraph starts from the margin.",
        "ar": "تلات مسافات مختلفة في مجموعة Paragraph والطلبة بيخلطوهم. تباعد السطور هو المسافة بين السطور جوّا الفقرة الواحدة. والمسافة قبل وبعد هي الفراغ بين فقرة واللي بعدها. والمسافة البادئة هي قد إيه الفقرة بتبدأ بعيد عن الهامش."
       },
       {
        "t": "p",
        "en": "The healthy setting for a report is line spacing 1.15 or 1.5, space after of 6 to 12 points, and no space before. Then Enter once at the end of a paragraph and the gap appears by itself, without empty lines typed to make space.",
        "ar": "الظبط السليم لتقرير: تباعد 1.15 أو 1.5، ومسافة بعد الفقرة من 6 لـ 12 نقطة، ومن غير مسافة قبلها. وبعدها تدوس Enter مرة في آخر الفقرة والفراغ يظهر لوحده، من غير سطور فاضية مكتوبة عشان تعمل مسافة."
       },
       {
        "t": "tbl",
        "head": [
         "Setting",
         "Where",
         "Value for a report"
        ],
        "rows": [
         [
          "Line spacing",
          "Paragraph dialog",
          "1.15 or 1.5"
         ],
         [
          "Before",
          "Paragraph dialog",
          "0"
         ],
         [
          "After",
          "Paragraph dialog",
          "6 to 12 pt"
         ],
         [
          "First line indent",
          "Ruler or dialog",
          "1 cm for Arabic body text"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "الفرق في الممارسة",
         "en": "The difference in practice"
        },
        "lines": [
         {
          "en": "Press Enter twice to separate paragraphs: wrong, it grows with the font.",
          "ar": "تدوس Enter مرتين بين الفقرات: غلط، المسافة بتكبر مع الخط."
         },
         {
          "en": "Set Space after 8 pt: right, it stays the same size.",
          "ar": "تظبط Space after 8 نقط: صح، المسافة بتفضل زي ما هي."
         },
         {
          "en": "Type spaces to indent the first line: wrong.",
          "ar": "تكتب مسافات لبداية السطر: غلط."
         },
         {
          "en": "Set First line indent 1 cm: right, and it applies to the paragraph.",
          "ar": "تظبط First line indent 1 سم: صح، وبتتطبق على الفقرة."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "line spacing",
          "تباعد السطور"
         ],
         [
          "space before",
          "مسافة قبل"
         ],
         [
          "space after",
          "مسافة بعد"
         ],
         [
          "indent",
          "مسافة بادئة"
         ],
         [
          "first line",
          "أول سطر"
         ],
         [
          "hanging indent",
          "بادئة معلقة"
         ],
         [
          "point",
          "نقطة قياس"
         ],
         [
          "paragraph",
          "فقرة"
         ],
         [
          "margin",
          "هامش"
         ],
         [
          "double spacing",
          "تباعد مزدوج"
         ],
         [
          "gap",
          "فراغ"
         ],
         [
          "ruler",
          "مسطرة"
         ]
        ]
       },
       {
        "t": "note",
        "en": "A hanging indent is the one a reference list needs: the first line starts at the margin and the rest of the paragraph is pushed in. It is set in the same dialog, under Special, then Hanging.",
        "ar": "البادئة المعلقة هي اللي قايمة المراجع محتاجاها: أول سطر يبدأ من الهامش وباقي الفقرة تكون جوّا. وبتتظبط في نفس النافذة، تحت Special وبعدها Hanging."
       },
       {
        "t": "p",
        "en": "If a paragraph refuses to line up with the one above it, look at the ruler: a dragged indent stays with that paragraph even after you copy the text. Select both paragraphs and set the indent once, and they agree again.",
        "ar": "لو فقرة رافضة تتظبط مع اللي فوقها، بص على المسطرة: المسافة اللي اتسحبت بتفضل مع الفقرة حتى بعد ما تنسخ النص. حدد الفقرتين وظبط المسافة مرة، وهيتفقوا تاني."
       },
       {
        "t": "ex",
        "title": {
         "ar": "ضبط سريع",
         "en": "A quick setting"
        },
        "lines": [
         {
          "en": "Select the whole body of the report.",
          "ar": "حدد متن التقرير كله."
         },
         {
          "en": "Paragraph dialog: 1.15, after 8 pt, before 0.",
          "ar": "نافذة Paragraph: 1.15، وبعد 8 نقط، وقبل 0."
         },
         {
          "en": "Tick Don't add space between paragraphs of the same style if the list is tight.",
          "ar": "علّم على Don't add space between paragraphs of the same style لو القايمة عايزة تتلم."
         },
         {
          "en": "Check one page before you do the whole document.",
          "ar": "شوف صفحة واحدة قبل ما تعمل المستند كله."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "إيه الفرق بين تباعد السطور والمسافة بعد الفقرة؟",
         "en": "What is the difference between line spacing and space after?"
        },
        "opts": [
         "الأول بين السطور جوّا الفقرة، والتاني بين الفقرات",
         "مفيش فرق",
         "الأول للعربي والتاني للإنجليزي",
         "الأول للطباعة والتاني للشاشة"
        ],
        "a": 0,
        "why": {
         "ar": "تباعد السطور جوّا الفقرة، والمسافة بعد بين الفقرات.",
         "en": "Line spacing is inside the paragraph; space after is between paragraphs."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايزة فراغ بين الفقرات بيفضل ثابت مهما كبر الخط:",
         "en": "You want a gap between paragraphs that stays the same whatever the font size:"
        },
        "opts": [
         "Space after في نافذة Paragraph",
         "Enter مرتين",
         "سطر فاضي",
         "مسافات"
        ],
        "a": 0,
        "why": {
         "ar": "Space after بيتقاس بالنقط ومش بيتأثر بحجم الخط.",
         "en": "Space after is measured in points and ignores the font size."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "قايمة المراجع محتاجة أنهي مسافة؟",
         "en": "A reference list needs which indent?"
        },
        "opts": [
         "بادئة معلقة",
         "توسيط",
         "مسافة قبل كبيرة",
         "تباعد مزدوج"
        ],
        "a": 0,
        "why": {
         "ar": "البادئة المعلقة بتزق باقي الفقرة جوّا.",
         "en": "A hanging indent pushes the rest of the paragraph in."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "تباعد مناسب لتقرير؟",
         "en": "A sensible line spacing for a report?"
        },
        "opts": [
         "1.15 أو 1.5",
         "3.0",
         "0.5",
         "من غير تباعد"
        ],
        "a": 0,
        "why": {
         "ar": "1.15 أو 1.5 بيقروا كويس.",
         "en": "1.15 or 1.5 reads well."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: المسافة البادئة بتتظبط من ___ أو من نافذة Paragraph.",
         "en": "Complete: Indents are set on the ___ or in the Paragraph dialog."
        },
        "a": [
         "ruler",
         "المسطرة"
        ],
        "why": {
         "ar": "المسطرة أسرع طريقة.",
         "en": "The ruler is the quick way."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: لو عايزة قايمة ملزوقة، علّم على Don't add space between paragraphs of the same ___.",
         "en": "Complete: To keep a list tight, tick Don't add space between paragraphs of the same ___."
        },
        "a": [
         "style"
        ],
        "why": {
         "ar": "الخيار بيخص النمط الواحد.",
         "en": "The option is about one style."
        }
       }
      ]
     },
     {
      "id": "w20",
      "mins": 15,
      "title": {
       "ar": "الأنماط: تنسّق مرة وتسري على الكل",
       "en": "Styles: format once and it spreads"
      },
      "goal": {
       "ar": "تستخدم الأنماط الجاهزة بدل التنسيق اليدوي، وتعدّل نمط فيتغير المستند كله.",
       "en": "Use the built-in styles instead of manual formatting, and edit one style so the whole document changes."
      },
      "blocks": [
       {
        "t": "p",
        "en": "A style is a named bundle of formatting: font, size, spacing and alignment together. The Styles group on Home holds them, and Title, Heading 1, Heading 2 and Normal are the four a report needs. Press one and the paragraph takes all of its settings at once.",
        "ar": "النمط هو حزمة تنسيق ليها اسم: خط وحجم وتباعد ومحاذاة مع بعض. ومجموعة Styles في Home فيها الأنماط، وTitle وHeading 1 وHeading 2 وNormal هما الأربعة اللي تقرير محتاجهم. تدوس على واحد والفقرة بتاخد كل إعداداته مرة واحدة."
       },
       {
        "t": "p",
        "en": "The reason to use them is not speed, it is change. If every heading is Heading 1 and the manager asks for all headings in blue and larger, you right click Heading 1, choose Modify, change the colour, and every heading in the document follows in one move.",
        "ar": "سبب استخدامها مش السرعة، هو التغيير. لو كل العناوين بـ Heading 1 والمدير طلب كل العناوين زرقا وأكبر، تكليك يمين على Heading 1، تختار Modify، تغيّر اللون، وكل العناوين في المستند تتبعها في خطوة واحدة."
       },
       {
        "t": "tbl",
        "head": [
         "Style",
         "Use it for"
        ],
        "rows": [
         [
          "Title",
          "the document's own name, once"
         ],
         [
          "Heading 1",
          "a main section"
         ],
         [
          "Heading 2",
          "a subsection inside it"
         ],
         [
          "Normal",
          "every paragraph of body text"
         ],
         [
          "Quote",
          "a quoted passage"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "تقرير بأنماط",
         "en": "A report with styles"
        },
        "lines": [
         {
          "en": "Title: تقرير حضور شهر يناير",
          "ar": "Title: تقرير حضور شهر يناير"
         },
         {
          "en": "Heading 1: أولًا: الحضور",
          "ar": "Heading 1: أولًا: الحضور"
         },
         {
          "en": "Normal: the paragraphs under it.",
          "ar": "Normal: الفقرات اللي تحته."
         },
         {
          "en": "Change the colour of Heading 1 once, and both sections change.",
          "ar": "غيّر لون Heading 1 مرة، والقسمين يتغيروا."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "style",
          "نمط"
         ],
         [
          "modify",
          "يعدّل"
         ],
         [
          "heading",
          "عنوان"
         ],
         [
          "body text",
          "نص المتن"
         ],
         [
          "template",
          "قالب"
         ],
         [
          "apply",
          "يطبّق"
         ],
         [
          "bundle",
          "حزمة"
         ],
         [
          "navigation pane",
          "جزء التنقل"
         ],
         [
          "outline",
          "مخطط"
         ],
         [
          "consistent",
          "متسق"
         ],
         [
          "default",
          "افتراضي"
         ],
         [
          "update",
          "يحدّث"
         ]
        ]
       },
       {
        "t": "note",
        "en": "The Navigation pane, on View, lists the document by its headings. If a section is missing from that list, its heading is not really a heading: it is bold text typed by hand. That list is the fastest proof that the styles were used.",
        "ar": "جزء التنقل في تبويب View بيعرض المستند بعناوينه. ولو قسم مش ظاهر في القايمة، فعنوانه مش عنوان فعلي: ده نص غامق مكتوب بالإيد. والقايمة دي أسرع دليل إن الأنماط اتستخدمت."
       },
       {
        "t": "p",
        "en": "Never format a heading with bold and a bigger size only. It looks right and it is invisible to the table of contents, to the navigation pane and to any later change. The five seconds you save are paid back at the end of the report.",
        "ar": "متنسّقش عنوان بالغامق وحجم أكبر بس. شكله بيبان صح وهو مخفي عن فهرس المحتويات وجزء التنقل وأي تعديل بعد كده. الخمس ثواني اللي بتوفرها بتتحاسب في آخر التقرير."
       },
       {
        "t": "ex",
        "title": {
         "ar": "تعديل نمط",
         "en": "Modifying a style"
        },
        "lines": [
         {
          "en": "Right click Heading 1 in the Styles group.",
          "ar": "كليك يمين على Heading 1 في مجموعة الأنماط."
         },
         {
          "en": "Choose Modify.",
          "ar": "اختار Modify."
         },
         {
          "en": "Change the colour and the size, press OK.",
          "ar": "غيّر اللون والحجم، ودوس OK."
         },
         {
          "en": "Every Heading 1 in the document changes at once.",
          "ar": "كل Heading 1 في المستند بيتغير مرة واحدة."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "ليه نستخدم الأنماط؟",
         "en": "Why use styles?"
        },
        "opts": [
         "عشان تعدّل التنسيق مرة ويسري على الكل",
         "عشان المستند يبقى أطول",
         "عشان الطباعة أسرع",
         "عشان الملف يصغر"
        ],
        "a": 0,
        "why": {
         "ar": "قيمة النمط إن التغيير بيسري على كل حاجة بتستخدمه.",
         "en": "A style spreads one change to everything using it."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عنوان قسم رئيسي بياخد أنهي نمط؟",
         "en": "A main section heading takes which style?"
        },
        "opts": [
         "Heading 1",
         "Normal",
         "Quote",
         "Title"
        ],
        "a": 0,
        "why": {
         "ar": "الأقسام الرئيسية Heading 1.",
         "en": "Main sections are Heading 1."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عنوان مش ظاهر في جزء التنقل، معناه إيه؟",
         "en": "A heading is missing from the Navigation pane. What does that mean?"
        },
        "opts": [
         "إنه نص غامق مش عنوان بنمط",
         "إن المستند تلف",
         "إن الخط غلط",
         "إنه محمي"
        ],
        "a": 0,
        "why": {
         "ar": "جزء التنقل بيقرا الأنماط بس.",
         "en": "The pane reads styles only."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز تغيّر لون كل العناوين الرئيسية مرة واحدة:",
         "en": "You want every main heading in a new colour in one move:"
        },
        "opts": [
         "تعدّل نمط Heading 1",
         "تحدد كل عنوان لوحده",
         "تستخدم ناسخ التنسيق",
         "تغيّر خط المستند"
        ],
        "a": 0,
        "why": {
         "ar": "تعديل النمط بيسري على الكل.",
         "en": "Modifying the style reaches every heading."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: النمط اللي بيتغير منه كل نص المتن اسمه ___.",
         "en": "Complete: The style that controls all body text is ___."
        },
        "a": [
         "Normal"
        ],
        "why": {
         "ar": "Normal هو نمط المتن.",
         "en": "Normal is the body style."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: قايمة العناوين بتظهر في جزء ___.",
         "en": "Complete: The list of headings appears in the ___ pane."
        },
        "a": [
         "Navigation",
         "navigation"
        ],
        "why": {
         "ar": "Navigation pane.",
         "en": "The Navigation pane."
        }
       }
      ]
     },
     {
      "id": "w21",
      "mins": 14,
      "title": {
       "ar": "ناسخ التنسيق ومسح التنسيق",
       "en": "Format painter and clearing format"
      },
      "goal": {
       "ar": "تنقل تنسيق جاهز من نص لنص بناسخ التنسيق، وتمسح تنسيق غريب في ثانية.",
       "en": "Carry formatting from one piece of text to another with the painter, and strip odd formatting in a second."
      },
      "blocks": [
       {
        "t": "p",
        "en": "The Format Painter is the brush on Home, in the Clipboard group. Select the text whose look you want, press the brush once, then select the text you want to change, and it takes the same font, size, colour and paragraph format. Press it twice to keep it active for several places.",
        "ar": "ناسخ التنسيق هو الفرشاة في Home جوّا مجموعة Clipboard. حدد النص اللي عاجبك شكله، دوس الفرشاة مرة، وبعدها حدد النص اللي عايز تغيّره، وهياخد نفس الخط والحجم واللون وتنسيق الفقرة. ودوسها مرتين عشان تفضل شغالة لأماكن كتير."
       },
       {
        "t": "p",
        "en": "Clearing is the opposite job. Ctrl+Space removes character formatting and keeps the paragraph settings; Ctrl+Q removes the paragraph formatting and keeps the character settings; the Clear All Formatting button removes both and returns the text to Normal.",
        "ar": "المسح هو العكس. Ctrl+Space بيشيل تنسيق الحروف ويسيب إعدادات الفقرة؛ وCtrl+Q بيشيل تنسيق الفقرة ويسيب تنسيق الحروف؛ وزرار Clear All Formatting بيشيل الاتنين ويرجّع النص لـ Normal."
       },
       {
        "t": "tbl",
        "head": [
         "Tool",
         "Removes",
         "Keeps"
        ],
        "rows": [
         [
          "Ctrl+Space",
          "font, size, colour, bold",
          "paragraph spacing and alignment"
         ],
         [
          "Ctrl+Q",
          "spacing, indents, alignment",
          "font and size"
         ],
         [
          "Clear All Formatting",
          "both",
          "nothing but the text"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "الفرشاة في العمل",
         "en": "The brush at work"
        },
        "lines": [
         {
          "en": "Select the correct heading.",
          "ar": "حدد العنوان المظبوط."
         },
         {
          "en": "Press the brush once.",
          "ar": "دوس الفرشاة مرة."
         },
         {
          "en": "Select the wrong heading.",
          "ar": "حدد العنوان الغلط."
         },
         {
          "en": "It now matches, and the style name is the same.",
          "ar": "بقى مطابق، واسم النمط نفسه."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "format painter",
          "ناسخ التنسيق"
         ],
         [
          "clear formatting",
          "مسح التنسيق"
         ],
         [
          "copy",
          "ينسخ"
         ],
         [
          "paste",
          "يلزق"
         ],
         [
          "brush",
          "فرشاة"
         ],
         [
          "match",
          "يطابق"
         ],
         [
          "consistent",
          "متسق"
         ],
         [
          "manual",
          "يدوي"
         ],
         [
          "strip",
          "يشيل"
         ],
         [
          "inherit",
          "يرث"
         ],
         [
          "look",
          "شكل"
         ],
         [
          "apply",
          "يطبّق"
         ]
        ]
       },
       {
        "t": "note",
        "en": "The painter copies the format, not the text. And it copies the style too, so using it between two headings is the same as applying Heading 1 to both, which is the better habit when the document will grow.",
        "ar": "الناسخ بينقل التنسيق مش النص. وهو بينقل النمط كمان، فاستخدامه بين عنوانين زي تطبيق Heading 1 على الاتنين، وده العادة الأفضل لما المستند هيكبر."
       },
       {
        "t": "p",
        "en": "A page of text that arrived from email with five different fonts is fixed in three steps: select all, press Clear All Formatting, then apply Normal. The text keeps its words and loses every strange decision somebody else made about how it should look.",
        "ar": "صفحة وصلت من الإيميل بخمس خطوط مختلفة بتتصلح في تلات خطوات: حدد الكل، دوس Clear All Formatting، وبعدها طبّق Normal. النص بيحتفظ بكلامه ويخسر كل قرار غريب حد تاني خده عن شكله."
       },
       {
        "t": "ex",
        "title": {
         "ar": "مسح وإعادة",
         "en": "Clear and redo"
        },
        "lines": [
         {
          "en": "Ctrl+A to select everything.",
          "ar": "Ctrl+A لتحديد الكل."
         },
         {
          "en": "Clear All Formatting.",
          "ar": "مسح كل التنسيق."
         },
         {
          "en": "Apply Normal to the body, Heading 1 to the sections.",
          "ar": "طبّق Normal على المتن وHeading 1 على الأقسام."
         },
         {
          "en": "Check one page, then continue.",
          "ar": "راجع صفحة واحدة، وبعدها كمّل."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "ناسخ التنسيق بينقل إيه؟",
         "en": "What does the Format Painter copy?"
        },
        "opts": [
         "التنسيق بس",
         "النص والتنسيق",
         "النص بس",
         "الملف كله"
        ],
        "a": 0,
        "why": {
         "ar": "بينقل الشكل مش الكلام.",
         "en": "It carries the look, not the words."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز تشيل تنسيق الحروف وتسيب تنسيق الفقرة:",
         "en": "You want the character formatting gone and the paragraph formatting kept:"
        },
        "opts": [
         "Ctrl+Space",
         "Ctrl+Q",
         "Ctrl+A",
         "Ctrl+P"
        ],
        "a": 0,
        "why": {
         "ar": "Ctrl+Space لتنسيق الحروف.",
         "en": "Ctrl+Space clears character format."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "نص من إيميل بخمس خطوط، أسرع حل:",
         "en": "Text from email in five fonts. The fastest fix:"
        },
        "opts": [
         "تحدد الكل وتمسح التنسيق وتطبق Normal",
         "تغيّر كل سطر لوحده",
         "تعيد كتابة النص",
         "تحوّل لـ PDF"
        ],
        "a": 0,
        "why": {
         "ar": "المسح ثم النمط بيصلح الصفحة كلها.",
         "en": "Clear, then apply Normal, and the page is fixed."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "لو دوسنا ناسخ التنسيق مرتين إيه اللي بيحصل؟",
         "en": "What happens if you click the painter twice?"
        },
        "opts": [
         "يفضل شغال لأماكن كتير",
         "يلغي نفسه",
         "يمسح النص",
         "يحفظ الملف"
        ],
        "a": 0,
        "why": {
         "ar": "الدبل كليك بيخليه يفضل شغال.",
         "en": "A double click keeps it active."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: زرار مسح التنسيق اسمه Clear All ___.",
         "en": "Complete: The button that strips everything is Clear All ___."
        },
        "a": [
         "Formatting"
        ],
        "why": {
         "ar": "Clear All Formatting.",
         "en": "Clear All Formatting."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: Ctrl+___ بيشيل تنسيق الفقرة ويسيب الحروف.",
         "en": "Complete: Ctrl+___ clears paragraph formatting and keeps the characters."
        },
        "a": [
         "Q"
        ],
        "why": {
         "ar": "Ctrl+Q لتنسيق الفقرة.",
         "en": "Ctrl+Q clears paragraph format."
        }
       }
      ]
     }
    ]
   },
   {
    "id": "w-u6",
    "title": {
     "ar": "الوحدة 6 — الجداول",
     "en": "Unit 6 — Tables"
    },
    "lessons": [
     {
      "id": "w22",
      "mins": 15,
      "title": {
       "ar": "إنشاء جدول من الأول",
       "en": "Creating a table from scratch"
      },
      "goal": {
       "ar": "تعمل جدول بالأعمدة والصفوف اللي محتاجها وتكتب فيه من غير ما التنسيق يخرب.",
       "en": "Build a table with the columns and rows you need and fill it without the layout breaking."
      },
      "blocks": [
       {
        "t": "p",
        "en": "A table is rows and columns of cells, and you make one from Insert, then Table. The grid shows squares: drag across as many as you need, or choose Insert Table and type the number of columns and rows. Both give the same result, and the dialog is better when the table is large.",
        "ar": "الجدول صفوف وأعمدة من الخلايا، وبتعمله من Insert وبعدها Table. الشبكة فيها مربعات: اسحب على العدد اللي محتاجه، أو اختار Insert Table واكتب عدد الأعمدة والصفوف. الاتنين نفس النتيجة، والنافذة أفضل لما الجدول كبير."
       },
       {
        "t": "p",
        "en": "A table that arrives from the grid has equal columns and one row of headings. Word puts the cursor in the first cell, and you move between cells with Tab, not with Enter. Tab at the last cell adds a new row, which is how a table grows while you type.",
        "ar": "الجدول اللي جاي من الشبكة أعمدة متساوية وصف عناوين واحد. ووورد بيحط المؤشر في أول خانة، وبتتنقل بين الخانات بـ Tab مش بـ Enter. وTab في آخر خانة بيضيف صف جديد، وبكده الجدول بيكبر وانت بتكتب."
       },
       {
        "t": "tbl",
        "head": [
         "Key",
         "Inside a table"
        ],
        "rows": [
         [
          "Tab",
          "next cell"
         ],
         [
          "Shift+Tab",
          "previous cell"
         ],
         [
          "Tab at the last cell",
          "a new row"
         ],
         [
          "Enter",
          "a new line inside the same cell"
         ],
         [
          "Ctrl+Tab",
          "a real tab inside the cell"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "جدول حضور",
         "en": "An attendance table"
        },
        "lines": [
         {
          "en": "Insert, Table, 4 columns and 6 rows.",
          "ar": "Insert، Table، ٤ أعمدة و٦ صفوف."
         },
         {
          "en": "Headings: الاسم، الأحد، الاثنين، الثلاثاء.",
          "ar": "العناوين: الاسم، الأحد، الاثنين، الثلاثاء."
         },
         {
          "en": "Tab moves right; Tab at the end adds a row.",
          "ar": "Tab بيمشي يمين؛ وTab في الآخر بيضيف صف."
         },
         {
          "en": "A student's name goes in the first column, a tick in the day.",
          "ar": "اسم الطالب في العمود الأول، وعلامة في اليوم."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "table",
          "جدول"
         ],
         [
          "row",
          "صف"
         ],
         [
          "column",
          "عمود"
         ],
         [
          "cell",
          "خلية"
         ],
         [
          "heading row",
          "صف العناوين"
         ],
         [
          "grid",
          "شبكة"
         ],
         [
          "insert",
          "إدراج"
         ],
         [
          "border",
          "حد"
         ],
         [
          "header",
          "ترويسة"
         ],
         [
          "layout",
          "تخطيط"
         ],
         [
          "merge",
          "دمج"
         ],
         [
          "split",
          "تقسيم"
         ]
        ]
       },
       {
        "t": "note",
        "en": "A table is not a picture of a table. If you draw lines with the underline key and separate columns with spaces, nothing lines up after the first edit, and the table cannot be sorted or converted later.",
        "ar": "الجدول مش رسمة جدول. لو رسمت خطوط بمفتاح التسطير وفصلت الأعمدة بمسافات، مفيش حاجة هتتظبط بعد أول تعديل، والجدول مش هينفع يترتب ولا يتحول لحاجة تانية بعدين."
       },
       {
        "t": "p",
        "en": "Decide the columns before you type anything. The most common repair job in an office is a table whose columns were guessed: a name split into two columns, a date written in three formats, and a phone number with the zero missing because the cell was too narrow.",
        "ar": "حدد الأعمدة قبل ما تكتب أي حاجة. أشهر إصلاح في المكتب جدول أعمدة اتخمنت: اسم اتقسم على عمودين، وتاريخ مكتوب بتلات صيغ، ورقم تليفون ناقص منه الصفر لأن الخانة كانت ضيقة."
       },
       {
        "t": "ex",
        "title": {
         "ar": "أعمدة قبل الكتابة",
         "en": "Columns first"
        },
        "lines": [
         {
          "en": "Bad: one column holding name, phone and date together.",
          "ar": "وحش: عمود واحد فيه الاسم والتليفون والتاريخ."
         },
         {
          "en": "Good: الاسم | التليفون | التاريخ | الحضور.",
          "ar": "كويس: الاسم | التليفون | التاريخ | الحضور."
         },
         {
          "en": "One fact per column, and the table can be sorted.",
          "ar": "حقيقة واحدة في كل عمود، والجدول ينفع يترتب."
         },
         {
          "en": "Leave a narrow column for a number, a wide one for a name.",
          "ar": "سيب عمود ضيق للرقم وواسع للاسم."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "الاسم | الحضور | الملاحظات",
         "en": "Name | Attendance | Notes"
        },
        "q": {
         "ar": "ضيف جدول في المستند عشان تسجّل حضور الطلبة.",
         "en": "Insert a table so you can record the students' attendance."
        },
        "need": {
         "table": true
        },
        "why": {
         "ar": "الجدول من تبويب إدراج، وبعدها تحدد أعمدته وصفوفه.",
         "en": "Table is on Insert, then you set its columns and rows."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "إزاي تتنقل بين خانات الجدول؟",
         "en": "How do you move between table cells?"
        },
        "opts": [
         "بـ Tab",
         "بـ Enter",
         "بالمسافة",
         "بالماوس بس"
        ],
        "a": 0,
        "why": {
         "ar": "Tab بينقل للخانة اللي بعدها.",
         "en": "Tab moves to the next cell."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "Tab في آخر خانة بيعمل إيه؟",
         "en": "What does Tab in the last cell do?"
        },
        "opts": [
         "يضيف صف جديد",
         "يقفل الجدول",
         "يطبع",
         "يحفظ"
        ],
        "a": 0,
        "why": {
         "ar": "الجدول بيكبر بصف جديد.",
         "en": "It adds a new row."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز سطر جديد جوّا نفس الخانة:",
         "en": "You want a new line inside the same cell:"
        },
        "opts": [
         "Enter",
         "Tab",
         "Shift+Tab",
         "Ctrl+Tab"
        ],
        "a": 0,
        "why": {
         "ar": "Enter جوّا الخانة بيكتب سطر جديد.",
         "en": "Enter starts a new line in the cell."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الجدول بيتعمل من تبويب ___.",
         "en": "Complete: A table comes from the ___ tab."
        },
        "a": [
         "Insert"
        ],
        "why": {
         "ar": "Insert ثم Table.",
         "en": "Insert, then Table."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: حقيقة واحدة في كل ___ عشان الجدول ينفع يترتب.",
         "en": "Complete: One fact per ___ so the table can be sorted."
        },
        "a": [
         "column",
         "عمود"
        ],
        "why": {
         "ar": "تقسيم الحقائق على الأعمدة هو اللي بيخلي الترتيب ممكن.",
         "en": "One fact per column is what makes sorting possible."
        }
       }
      ]
     },
     {
      "id": "w23",
      "mins": 14,
      "title": {
       "ar": "إضافة صفوف وأعمدة وحذفها",
       "en": "Adding and deleting rows and columns"
      },
      "goal": {
       "ar": "تضيف صف أو عمود في المكان الصح، وتحذف من غير ما تمسح الجدول كله.",
       "en": "Add a row or column in the right place, and delete without wiping the table."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Click inside the table and two extra tabs appear above the ribbon: Table Design and Layout. Everything about rows and columns lives in Layout: Insert Above, Insert Below, Insert Left, Insert Right, and the Delete menu next to them. Those tabs only exist while the cursor is inside a table.",
        "ar": "دوس جوّا الجدول فبيظهر تبويبين زيادة فوق الشريط: Table Design وLayout. كل حاجة عن الصفوف والأعمدة في Layout: Insert Above، Insert Below، Insert Left، Insert Right، وقايمة Delete جنبهم. والتبويبات دي موجودة بس وانت جوّا جدول."
       },
       {
        "t": "p",
        "en": "A new row goes above or below the cell you are standing in, not at the end of the table. That is why the position of the cursor matters: click the last cell of a row before you press Insert Below, or the row lands in the middle of somebody's data.",
        "ar": "الصف الجديد بييجي فوق أو تحت الخانة اللي واقف فيها، مش في آخر الجدول. عشان كده مكان المؤشر مهم: دوس على آخر خانة في الصف قبل ما تدوس Insert Below، وإلا الصف ينزل في نص بيانات حد."
       },
       {
        "t": "tbl",
        "head": [
         "Want",
         "Do"
        ],
        "rows": [
         [
          "a row under this one",
          "Layout, Insert Below"
         ],
         [
          "a row above this one",
          "Layout, Insert Above"
         ],
         [
          "a column to the right",
          "Layout, Insert Right"
         ],
         [
          "delete a row",
          "Layout, Delete, Delete Row"
         ],
         [
          "delete the whole table",
          "Layout, Delete, Delete Table"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "عمود ناقص",
         "en": "A missing column"
        },
        "lines": [
         {
          "en": "The table has name, phone, date.",
          "ar": "الجدول فيه اسم وتليفون وتاريخ."
         },
         {
          "en": "The manager wants a signature column.",
          "ar": "المدير عايز عمود توقيع."
         },
         {
          "en": "Click the date column, Layout, Insert Right.",
          "ar": "دوس على عمود التاريخ، Layout، Insert Right."
         },
         {
          "en": "Name the new column and leave it for the pen.",
          "ar": "سمّي العمود الجديد وسيبه للقلم."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "insert above",
          "إدراج فوق"
         ],
         [
          "insert below",
          "إدراج تحت"
         ],
         [
          "insert left",
          "إدراج شمال"
         ],
         [
          "insert right",
          "إدراج يمين"
         ],
         [
          "delete row",
          "حذف صف"
         ],
         [
          "delete column",
          "حذف عمود"
         ],
         [
          "select row",
          "تحديد صف"
         ],
         [
          "table layout",
          "تخطيط الجدول"
         ],
         [
          "cell",
          "خلية"
         ],
         [
          "cursor",
          "مؤشر"
         ],
         [
          "distribute",
          "توزيع"
         ],
         [
          "resize",
          "تغيير الحجم"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Selecting a row is not the same as standing in it. To select a whole row, click in its left margin, outside the table's edge; the pointer turns into an arrow. Then Delete removes that row and not the one you happened to be in.",
        "ar": "تحديد الصف مش زي الوقوف فيه. عشان تحدد صف كامل، دوس في هامشه الشمال برّه حدود الجدول؛ المؤشر بيتحول سهم. وبعدها Delete بيشيل الصف ده مش الصف اللي انت واقف فيه بالغلط."
       },
       {
        "t": "p",
        "en": "If a delete goes wrong, Ctrl+Z brings the whole table back, rows and all, because Word treats the delete as one action. Do it immediately: after two more edits the undo goes back one step at a time and the table comes back in pieces.",
        "ar": "لو الحذف غلط، Ctrl+Z بيرجّع الجدول كله بصفوفه، لأن وورد بيعتبر الحذف خطوة واحدة. اعملها على طول: بعد تعديلين كمان، التراجع بيرجع خطوة خطوة والجدول بيرجع متقطع."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل الحذف",
         "en": "Before deleting"
        },
        "lines": [
         {
          "en": "Copy the table to the end of the document first.",
          "ar": "انسخ الجدول لآخر المستند الأول."
         },
         {
          "en": "Then delete, and compare if something looks wrong.",
          "ar": "وبعدها احذف، وقارن لو حاجة بانت غلط."
         },
         {
          "en": "A table holds hours of typing; a copy costs three seconds.",
          "ar": "الجدول فيه ساعات كتابة؛ والنسخة بتاخد تلات ثواني."
         },
         {
          "en": "Save before a big delete, not after.",
          "ar": "احفظ قبل الحذف الكبير، مش بعده."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "عايز تضيف عمود على يمين عمود التاريخ:",
         "en": "You want a column to the right of the date column:"
        },
        "opts": [
         "دوس في عمود التاريخ ثم Insert Right",
         "Insert Left",
         "Ctrl+N",
         "Ctrl+P"
        ],
        "a": 0,
        "why": {
         "ar": "Insert Right بيضيف على يمين الخانة اللي انت فيها.",
         "en": "Insert Right adds to the right of the current cell."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "تبويبات الجدول بتظهر إمتى؟",
         "en": "When do the table tabs appear?"
        },
        "opts": [
         "لما المؤشر يكون جوّا الجدول",
         "دايمًا",
         "وقت الطباعة",
         "لما تحفظ"
        ],
        "a": 0,
        "why": {
         "ar": "Table Design وLayout بيظهروا جوّا الجدول بس.",
         "en": "Table Design and Layout appear inside a table only."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز تحدد صف كامل:",
         "en": "You want to select a whole row:"
        },
        "opts": [
         "كليك في هامشه الشمال برّه الجدول",
         "كليك في أول خانة",
         "Ctrl+A",
         "تريبل كليك"
        ],
        "a": 0,
        "why": {
         "ar": "الهامش الشمال بيحدد الصف.",
         "en": "The left margin selects the row."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "حذفت صف بالغلط، أول حاجة تعملها:",
         "en": "You deleted a row by mistake. First thing:"
        },
        "opts": [
         "Ctrl+Z",
         "Ctrl+S",
         "تقفل الملف",
         "تعيد الكتابة"
        ],
        "a": 0,
        "why": {
         "ar": "التراجع بيرجّع الحذف كخطوة واحدة.",
         "en": "Undo restores the delete as one step."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: عشان أضيف صف تحت اللي أنا فيه، من Layout بدوس Insert ___.",
         "en": "Complete: To add a row under the current one, Layout then Insert ___."
        },
        "a": [
         "Below"
        ],
        "why": {
         "ar": "Insert Below.",
         "en": "Insert Below."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: حذف الجدول كله من Layout ثم ___ ثم Delete Table.",
         "en": "Complete: Delete the whole table from Layout, then ___, then Delete Table."
        },
        "a": [
         "Delete"
        ],
        "why": {
         "ar": "قايمة Delete فيها Delete Table.",
         "en": "The Delete menu holds Delete Table."
        }
       }
      ]
     },
     {
      "id": "w24",
      "mins": 14,
      "title": {
       "ar": "دمج الخلايا وتقسيمها",
       "en": "Merging and splitting cells"
      },
      "goal": {
       "ar": "تدمج خلايا لصف عنوان، وتقسّم خانة، وتعرف امتى الدمج بيفسد الجدول.",
       "en": "Merge cells for a heading row, split one cell, and know when merging ruins a table."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Merge takes two or more selected cells and makes them one; Split takes one cell and makes it many. Both are on Layout. The merge case you need most is a title row that spans the whole table, and a header cell that covers two narrow columns of dates.",
        "ar": "الدمج بياخد خليتين أو أكتر ويخليهم واحدة؛ والتقسيم بياخد خانة ويخليها كتير. والاتنين في Layout. وأكتر دمج هتحتاجه هو صف عنوان بيمتد على الجدول كله، وخانة ترويسة بتغطي عمودين ضيقين للتواريخ."
       },
       {
        "t": "p",
        "en": "Merged cells are why tables break later. Once a row has a merged cell, sorting that table, converting it to text or copying it into Excel can produce a mess, because the shape is no longer a grid. Merge the heading row, and leave the data rows alone.",
        "ar": "الخلايا المدمجة هي سبب إن الجداول بتتكسر بعدين. أول ما صف يبقى فيه خانة مدمجة، ترتيب الجدول أو تحويله لنص أو نسخه لإكسل ممكن يطلع خربطة، لأن الشكل مش شبكة خلاص. ادمج صف العنوان، وسيب صفوف البيانات زي ما هي."
       },
       {
        "t": "tbl",
        "head": [
         "Task",
         "Where"
        ],
        "rows": [
         [
          "merge selected cells",
          "Layout, Merge Cells"
         ],
         [
          "split one cell into two",
          "Layout, Split Cells"
         ],
         [
          "split a table into two tables",
          "Layout, Split Table"
         ],
         [
          "repeat the heading row on every page",
          "Layout, Repeat Header Rows"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "صف عنوان عريض",
         "en": "A wide title row"
        },
        "lines": [
         {
          "en": "Select all the cells in the first row.",
          "ar": "حدد كل خلايا الصف الأول."
         },
         {
          "en": "Layout, Merge Cells.",
          "ar": "Layout، Merge Cells."
         },
         {
          "en": "Type: كشف حضور شهر يناير 2026.",
          "ar": "اكتب: كشف حضور شهر يناير 2026."
         },
         {
          "en": "Centre it, and bold it.",
          "ar": "وسّطه، وغمّقه."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "merge",
          "دمج"
         ],
         [
          "split",
          "تقسيم"
         ],
         [
          "span",
          "يمتد"
         ],
         [
          "grid",
          "شبكة"
         ],
         [
          "header row",
          "صف الترويسة"
         ],
         [
          "repeat header",
          "تكرار الترويسة"
         ],
         [
          "convert to text",
          "تحويل لنص"
         ],
         [
          "sort",
          "ترتيب"
         ],
         [
          "cell",
          "خلية"
         ],
         [
          "across",
          "بالعرض"
         ],
         [
          "column",
          "عمود"
         ],
         [
          "combine",
          "يجمع"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Repeat Header Rows is the one to remember for a table that runs to three pages: select the heading row, tick it once, and the headings appear at the top of every page. Without it the reader reaches page two and cannot tell what the columns mean.",
        "ar": "Repeat Header Rows هي اللي تفتكرها لجدول بيكمل تلات صفحات: حدد صف العناوين، علّم عليها مرة، والعناوين تظهر في أول كل صفحة. من غيرها القارئ بيوصل صفحة اتنين ومش عارف الأعمدة معناها إيه."
       },
       {
        "t": "p",
        "en": "To take a table out of a document and leave the words, use Layout then Convert to Text, with tabs or commas as the separator. It is the clean way to hand a table to somebody who wants the data and not the design.",
        "ar": "عشان تطلع الجدول من المستند وتسيب الكلام، استخدم Layout وبعدها Convert to Text، والفاصل Tab أو فاصلة. دي الطريقة النضيفة تسلّم جدول لحد عايز البيانات مش التصميم."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل الدمج",
         "en": "Before merging"
        },
        "lines": [
         {
          "en": "Ask: does anybody need to sort this table?",
          "ar": "اسأل: حد محتاج يرتب الجدول ده؟"
         },
         {
          "en": "If yes, do not merge data rows.",
          "ar": "لو أيوه، متدمجش صفوف البيانات."
         },
         {
          "en": "Merge the title row only.",
          "ar": "ادمج صف العنوان بس."
         },
         {
          "en": "Keep one heading per column, in its own cell.",
          "ar": "سيب عنوان لكل عمود، في خانته."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "عايز صف عنوان يمتد على الجدول كله:",
         "en": "You want a title row across the whole table:"
        },
        "opts": [
         "تحدد خلايا الصف وتدوس Merge Cells",
         "تكتب مسافات",
         "تكبر الخط",
         "تستخدم Tab"
        ],
        "a": 0,
        "why": {
         "ar": "الدمج بيعمل خانة واحدة من المحدد.",
         "en": "Merge makes one cell of the selection."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "ليه الدمج في صفوف البيانات خطر؟",
         "en": "Why is merging data rows risky?"
        },
        "opts": [
         "بيكسر الترتيب والتحويل لإكسل",
         "بيغير لون الجدول",
         "بيبطئ الطباعة",
         "بيصغّر الملف"
        ],
        "a": 0,
        "why": {
         "ar": "الشكل بيبطّل شبكة، فالترتيب والتحويل بيتلخبطوا.",
         "en": "The shape stops being a grid, so sorting and export break."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "جدول بيكمل تلات صفحات، عايز العناوين تتكرر:",
         "en": "A table runs to three pages and you want the headings repeated:"
        },
        "opts": [
         "Repeat Header Rows",
         "Merge Cells",
         "Split Table",
         "Convert to Text"
        ],
        "a": 0,
        "why": {
         "ar": "Repeat Header Rows بتكرر صف العناوين.",
         "en": "Repeat Header Rows repeats the heading row."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز تحوّل الجدول لنص عادي:",
         "en": "You want the table as plain text:"
        },
        "opts": [
         "Convert to Text",
         "Split Cells",
         "Merge Cells",
         "Delete Table"
        ],
        "a": 0,
        "why": {
         "ar": "Convert to Text بيسيب الكلام ويشيل الشبكة.",
         "en": "Convert to Text keeps the words and drops the grid."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: تقسيم خانة واحدة لكذا خانة اسمه Split ___.",
         "en": "Complete: Turning one cell into several is Split ___."
        },
        "a": [
         "Cells"
        ],
        "why": {
         "ar": "Split Cells.",
         "en": "Split Cells."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الدمج والتقسيم في تبويب ___.",
         "en": "Complete: Merge and split are on the ___ tab."
        },
        "a": [
         "Layout"
        ],
        "why": {
         "ar": "تبويب Layout بتاع الجدول.",
         "en": "The table's Layout tab."
        }
       }
      ]
     },
     {
      "id": "w25",
      "mins": 14,
      "title": {
       "ar": "حدود الجدول وتظليل الصفوف",
       "en": "Table borders and shading"
      },
      "goal": {
       "ar": "تظبط حدود الجدول وتظلل صف العناوين، وتخلي الجدول يتقري في الطباعة.",
       "en": "Set the table borders and shade the heading row so the table reads on paper."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Borders are the lines, shading is the background. Both are on Table Design, and both work on the selection, so select the cells first. A grid of lines on every cell is the default; a table with a line under the heading row and lines between rows reads better in print.",
        "ar": "الحدود هي الخطوط، والتظليل هو الخلفية. والاتنين في Table Design، والاتنين بيشتغلوا على المحدد، فحدد الخلايا الأول. شبكة خطوط على كل خانة هي الافتراضي؛ والجدول اللي فيه خط تحت صف العناوين وخطوط بين الصفوف بيقرا أحسن في الطباعة."
       },
       {
        "t": "p",
        "en": "A light grey shading on the heading row is the fastest way to make a table look made by an office rather than typed by a student. Keep it light: dark shading with black text cannot be read when the document is printed on a cheap printer.",
        "ar": "تظليل رمادي فاتح على صف العناوين أسرع طريقة تخلي الجدول يبان شغل مكتب مش كتابة طالب. وخليه فاتح: التظليل الغامق مع نص أسود مش بيتقرا لما المستند يتطبع على طابعة رخيصة."
       },
       {
        "t": "tbl",
        "head": [
         "Borders setting",
         "Use it for"
        ],
        "rows": [
         [
          "All borders",
          "a small table where every cell matters"
         ],
         [
          "Outside borders only",
          "a list that only needs an edge"
         ],
         [
          "Inside horizontal only",
          "rows of data, no vertical clutter"
         ],
         [
          "No border",
          "a layout table used to line text up"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "جدول للطباعة",
         "en": "A table for print"
        },
        "lines": [
         {
          "en": "Select the heading row, shade it light grey.",
          "ar": "حدد صف العناوين وظلله رمادي فاتح."
         },
         {
          "en": "Bold the headings.",
          "ar": "غمّق العناوين."
         },
         {
          "en": "Borders: inside horizontal only.",
          "ar": "الحدود: أفقي داخلي بس."
         },
         {
          "en": "Print one page and look at it on paper, not on the screen.",
          "ar": "اطبع صفحة وشوفها على الورق مش على الشاشة."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "border",
          "حد"
         ],
         [
          "shading",
          "تظليل"
         ],
         [
          "grid",
          "شبكة"
         ],
         [
          "outside border",
          "حد خارجي"
         ],
         [
          "inside border",
          "حد داخلي"
         ],
         [
          "cell",
          "خلية"
         ],
         [
          "contrast",
          "تباين"
         ],
         [
          "print",
          "طباعة"
         ],
         [
          "heading row",
          "صف العناوين"
         ],
         [
          "table style",
          "نمط الجدول"
         ],
         [
          "outline",
          "إطار"
         ],
         [
          "background",
          "خلفية"
         ]
        ]
       },
       {
        "t": "note",
        "en": "A layout table has no borders on purpose: it is a grid used to put a signature block or two addresses side by side. Hiding its borders keeps the text aligned and keeps the page looking like a page.",
        "ar": "جدول التخطيط من غير حدود بقصد: هو شبكة بتستخدم لحط بلوك توقيع أو عنوانين جنب بعض. وإخفاء حدوده بيحافظ على محاذاة النص ويخلي الصفحة تبان صفحة."
       },
       {
        "t": "p",
        "en": "Table Styles on Table Design give you the whole look in one click, and the best of them are the plain ones: a header row, banded rows in a very light grey, and no vertical lines. Banded rows are what let the eye follow a long row across five columns.",
        "ar": "أنماط الجدول في Table Design بتديك الشكل كله بكليك، وأحسنها هي البسيطة: صف عناوين، وصفوف متبادلة برمادي فاتح جدًا، ومن غير خطوط رأسية. الصفوف المتبادلة هي اللي بتخلي العين تتابع صف طويل على خمس أعمدة."
       },
       {
        "t": "ex",
        "title": {
         "ar": "خطأ شائع",
         "en": "A common mistake"
        },
        "lines": [
         {
          "en": "Wrong: dark blue shading with black text.",
          "ar": "غلط: تظليل أزرق غامق مع نص أسود."
         },
         {
          "en": "Wrong: a border on every cell in a five column table.",
          "ar": "غلط: حد على كل خانة في جدول بخمس أعمدة."
         },
         {
          "en": "Right: light shading, bold headings, one line under the headings.",
          "ar": "صح: تظليل فاتح، عناوين غامقة، وخط واحد تحت العناوين."
         },
         {
          "en": "Right: banded rows for long tables.",
          "ar": "صح: صفوف متبادلة للجداول الطويلة."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "عايز صف العناوين يبان مختلف:",
         "en": "You want the heading row to stand out:"
        },
        "opts": [
         "تظليل فاتح وخط غامق",
         "تظليل غامق ونص أسود",
         "تكبر الصفحة",
         "تغيّر الخط لكل الجدول"
        ],
        "a": 0,
        "why": {
         "ar": "التظليل الفاتح مع الغامق بيقرا في الطباعة.",
         "en": "Light shading with bold text survives printing."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الحدود والتظليل بيتطبقوا على إيه؟",
         "en": "Borders and shading apply to what?"
        },
        "opts": [
         "الخلايا المحددة",
         "المستند كله",
         "الصفحة",
         "الملف"
        ],
        "a": 0,
        "why": {
         "ar": "بيتطبقوا على المحدد.",
         "en": "They apply to the selection."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "جدول تخطيط لتوقيعين جنب بعض، حدوده تبقى:",
         "en": "A layout table for two signatures side by side. Its borders:"
        },
        "opts": [
         "من غير حدود",
         "حدود على كل خانة",
         "حدود سميكة",
         "حدود ملوّنة"
        ],
        "a": 0,
        "why": {
         "ar": "جدول التخطيط حدوده مخفية بقصد.",
         "en": "A layout table hides its borders on purpose."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "ليه الصفوف المتبادلة مفيدة؟",
         "en": "Why are banded rows useful?"
        },
        "opts": [
         "بتخلي العين تتابع الصف الطويل",
         "بتكبر الخط",
         "بتقلل الصفحات",
         "بتسرّع الطباعة"
        ],
        "a": 0,
        "why": {
         "ar": "التظليل المتبادل بيرشد العين على الصف.",
         "en": "Banding guides the eye along the row."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: خلفية الخانة اسمها ___.",
         "en": "Complete: A cell's background is called ___."
        },
        "a": [
         "shading",
         "تظليل"
        ],
        "why": {
         "ar": "shading = تظليل.",
         "en": "shading."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الحدود والتظليل في تبويب Table ___.",
         "en": "Complete: Borders and shading are on the Table ___ tab."
        },
        "a": [
         "Design"
        ],
        "why": {
         "ar": "Table Design.",
         "en": "Table Design."
        }
       }
      ]
     },
     {
      "id": "w26",
      "mins": 14,
      "title": {
       "ar": "عرض الأعمدة وارتفاع الصفوف",
       "en": "Column widths and row heights"
      },
      "goal": {
       "ar": "توزّع عرض الأعمدة على الصفحة، وتظبط ارتفاع الصفوف، وتمنع الكلام من التقسيم الغريب.",
       "en": "Distribute column widths across the page, set row heights, and stop text from breaking awkwardly."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Drag the line between two column headings to change a width, or put the cursor in the table and use Layout then the Width box for an exact number. Cell Margins, next to it, is the space inside each cell, and it is what makes a table feel cramped or comfortable.",
        "ar": "اسحب الخط بين عنوانين أعمدة لتغيير العرض، أو حط المؤشر في الجدول واستخدم Layout وبعدها خانة Width لرقم بالظبط. وCell Margins جنبها هي المسافة جوّا كل خانة، وهي اللي بتخلي الجدول مضغوط أو مريح."
       },
       {
        "t": "p",
        "en": "Distribute Columns makes all selected columns the same width, and AutoFit to Window makes the table fit the page exactly. Those two buttons fix ninety percent of tables that run off the right margin, and they fix it in one click instead of eight drags.",
        "ar": "Distribute Columns بتخلي كل الأعمدة المحددة بنفس العرض، وAutoFit to Window بتخلي الجدول على مقاس الصفحة بالظبط. الزرارين دول بيصلحوا تسعين في المية من الجداول اللي بتطلع برّه الهامش، وبيصلحوها بكليك مش بتمانية سحبات."
       },
       {
        "t": "tbl",
        "head": [
         "Problem",
         "Button"
        ],
        "rows": [
         [
          "the table runs off the page",
          "AutoFit to Window"
         ],
         [
          "columns look uneven",
          "Distribute Columns"
         ],
         [
          "one column is too narrow for names",
          "drag its edge, or set Width"
         ],
         [
          "the text touches the cell edge",
          "Cell Margins"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "جدول على مقاس الصفحة",
         "en": "A table that fits"
        },
        "lines": [
         {
          "en": "Click inside the table.",
          "ar": "دوس جوّا الجدول."
         },
         {
          "en": "Layout, AutoFit, AutoFit to Window.",
          "ar": "Layout، AutoFit، AutoFit to Window."
         },
         {
          "en": "Select the name column and widen it by dragging.",
          "ar": "حدد عمود الاسم ووسّعه بالسحب."
         },
         {
          "en": "Distribute the three narrow columns equally.",
          "ar": "وزّع التلات أعمدة الضيقة بالتساوي."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "width",
          "عرض"
         ],
         [
          "height",
          "ارتفاع"
         ],
         [
          "distribute",
          "يوزّع"
         ],
         [
          "autofit",
          "ملاءمة تلقائية"
         ],
         [
          "cell margin",
          "هامش الخانة"
         ],
         [
          "row height",
          "ارتفاع الصف"
         ],
         [
          "wrap text",
          "التفاف النص"
         ],
         [
          "cramped",
          "مضغوط"
         ],
         [
          "uneven",
          "غير متساوي"
         ],
         [
          "edge",
          "حد"
         ],
         [
          "drag",
          "يسحب"
         ],
         [
          "fit",
          "يلائم"
         ]
        ]
       },
       {
        "t": "note",
        "en": "If a name breaks in the middle, the column is too narrow or the cell has a fixed height. Widen the column, or in Table Properties set the row height to At least instead of Exactly, which lets the row grow with its content.",
        "ar": "لو اسم اتقسم في النص، فالعمود ضيق أو الخانة ارتفاعها ثابت. وسّع العمود، أو من Table Properties خلي ارتفاع الصف At least بدل Exactly، وبكده الصف بيكبر مع محتواه."
       },
       {
        "t": "p",
        "en": "A phone number and a date never need a wide column; a name and a note do. Setting widths by what the column holds is what makes a table look designed, and it is the difference between a table that prints on one page and one that pushes a column onto the next.",
        "ar": "رقم التليفون والتاريخ مش محتاجين عمود واسع؛ الاسم والملاحظة محتاجين. وتحديد العرض على حسب اللي في العمود هو اللي بيخلي الجدول يبان مصمم، وهو الفرق بين جدول بيطبع في صفحة وجدول بيزق عمود للصفحة اللي بعدها."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قياس بالأرقام",
         "en": "Measuring in numbers"
        },
        "lines": [
         {
          "en": "A4 width inside normal margins: about 16 cm.",
          "ar": "عرض A4 جوّا الهوامش العادية: حوالي ١٦ سم."
         },
         {
          "en": "Name column: 6 cm. Date: 3 cm. Signature: 4 cm.",
          "ar": "عمود الاسم: ٦ سم. التاريخ: ٣ سم. التوقيع: ٤ سم."
         },
         {
          "en": "The numbers add up to less than the page.",
          "ar": "مجموع الأرقام أقل من الصفحة."
         },
         {
          "en": "Leave the rest to the last column.",
          "ar": "سيب الباقي للعمود الأخير."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "الجدول طالع برّه الهامش، أسرع حل:",
         "en": "The table runs past the margin. Fastest fix:"
        },
        "opts": [
         "AutoFit to Window",
         "تكبر الخط",
         "تحذف عمود",
         "تحوّل لـ PDF"
        ],
        "a": 0,
        "why": {
         "ar": "AutoFit to Window بيخلي الجدول على مقاس الصفحة.",
         "en": "AutoFit to Window fits the table to the page."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز الأعمدة كلها بنفس العرض:",
         "en": "You want all the columns the same width:"
        },
        "opts": [
         "Distribute Columns",
         "Merge Cells",
         "Split Cells",
         "Repeat Header Rows"
        ],
        "a": 0,
        "why": {
         "ar": "Distribute Columns بيوزع بالتساوي.",
         "en": "Distribute Columns equalises them."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الكلام لازق في حدود الخانة:",
         "en": "The text touches the cell border:"
        },
        "opts": [
         "Cell Margins",
         "Font size",
         "Line spacing",
         "Borders"
        ],
        "a": 0,
        "why": {
         "ar": "هامش الخانة هو المسافة جوّاها.",
         "en": "Cell margins are the space inside the cell."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "اسم بيتقسم في النص، السبب غالبًا:",
         "en": "A name breaks mid-word. The usual reason:"
        },
        "opts": [
         "العمود ضيق أو ارتفاع الصف ثابت",
         "الخط كبير",
         "الملف تلف",
         "الجدول مدمج"
        ],
        "a": 0,
        "why": {
         "ar": "العمود الضيق أو الارتفاع الثابت بيكسر الاسم.",
         "en": "A narrow column or a fixed row height breaks it."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: عرض العمود بيتحدد من خانة ___ في Layout.",
         "en": "Complete: Column width is set in the ___ box on Layout."
        },
        "a": [
         "Width"
        ],
        "why": {
         "ar": "خانة Width.",
         "en": "The Width box."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: ارتفاع الصف يبقى At ___ عشان يكبر مع المحتوى.",
         "en": "Complete: Row height should be At ___ so it grows with the content."
        },
        "a": [
         "least"
        ],
        "why": {
         "ar": "At least بيسيب الصف يكبر.",
         "en": "At least lets the row grow."
        }
       }
      ]
     },
     {
      "id": "w27",
      "mins": 15,
      "title": {
       "ar": "مشروع: كشف حضور شهر كامل",
       "en": "Project: a full month's attendance sheet"
      },
      "goal": {
       "ar": "تبني كشف حضور جاهز للطباعة والتوقيع من الصفر، بأعمدة صح وترويسة وصفحات مرتبة.",
       "en": "Build a printable, signable attendance sheet from nothing: right columns, a header, and pages that behave."
      },
      "blocks": [
       {
        "t": "p",
        "en": "The sheet needs four decisions before a single cell is typed: how many days in the month, whether the names are rows or columns, where the signature goes, and whether it prints on one page. Names as rows and days as columns is the standard, because a month has more days than the class has students.",
        "ar": "الكشف محتاج أربع قرارات قبل ما تكتب خانة واحدة: الشهر كام يوم، والأسماء صفوف ولا أعمدة، والتوقيع فين، وهيطبع في صفحة ولا لأ. الأسماء صفوف والأيام أعمدة هي المعتاد، لأن الشهر أيامه أكتر من الطلبة."
       },
       {
        "t": "p",
        "en": "Build it in this order: a title row merged across the table, a second row with the month and the centre, the heading row with the days, then the names, then a totals column. Merge only the first two rows, and leave the data a clean grid so it can be sorted by name later.",
        "ar": "ابنه بالترتيب ده: صف عنوان مدمج على الجدول، وصف تاني فيه الشهر والمركز، وصف عناوين فيه الأيام، وبعدها الأسماء، وبعدها عمود إجمالي. ادمج أول صفين بس، وسيب البيانات شبكة نضيفة عشان تنفع تترتب بالأسماء بعدين."
       },
       {
        "t": "tbl",
        "head": [
         "Part",
         "Content"
        ],
        "rows": [
         [
          "Row 1",
          "كشف حضور شهر يناير 2026 (merged, centred)"
         ],
         [
          "Row 2",
          "المركز: الحياة للتدريب - القسم: الصيانة"
         ],
         [
          "Row 3",
          "الاسم | 1 | 2 | ... | 31 | الإجمالي"
         ],
         [
          "Body",
          "one student per row"
         ],
         [
          "Last row",
          "التوقيع (merged)"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "الخطوات",
         "en": "The steps"
        },
        "lines": [
         {
          "en": "Insert a table with 34 columns and 20 rows.",
          "ar": "أدرج جدول بـ ٣٤ عمود و٢٠ صف."
         },
         {
          "en": "Merge the first row across, type the title, centre it.",
          "ar": "ادمج الصف الأول، اكتب العنوان، وسّطه."
         },
         {
          "en": "Type 1 to 31 in the heading row, then الإجمالي.",
          "ar": "اكتب ١ لـ ٣١ في صف العناوين، وبعدها الإجمالي."
         },
         {
          "en": "Set the day columns to 1 cm and the name column to 5 cm.",
          "ar": "خلي أعمدة الأيام ١ سم وعمود الاسم ٥ سم."
         },
         {
          "en": "Repeat the heading row, then print one page to check.",
          "ar": "كرر صف العناوين، واطبع صفحة للتأكد."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "attendance",
          "حضور"
         ],
         [
          "sheet",
          "كشف"
         ],
         [
          "column",
          "عمود"
         ],
         [
          "total",
          "إجمالي"
         ],
         [
          "signature",
          "توقيع"
         ],
         [
          "print",
          "طباعة"
         ],
         [
          "landscape",
          "أفقي"
         ],
         [
          "merge",
          "دمج"
         ],
         [
          "distribute",
          "توزيع"
         ],
         [
          "header",
          "ترويسة"
         ],
         [
          "record",
          "سجل"
         ],
         [
          "absence",
          "غياب"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Thirty one day columns will not fit across a portrait page. Set the page to landscape from Layout, and the same table that needed two pages fits on one. Landscape is not decoration: it is what makes a wide sheet usable.",
        "ar": "٣١ عمود أيام مش هيدخلوا في صفحة طولية. خلي الصفحة أفقية من Layout، ونفس الجدول اللي كان محتاج صفحتين هيدخل في واحدة. الأفقي مش زينة: هو اللي بيخلي الكشف العريض قابل للاستخدام."
       },
       {
        "t": "p",
        "en": "A signature row at the bottom, merged and centred, is what makes the sheet official. Add the teacher's name and the manager's name under two lines, and the sheet stops being a table and becomes a document the centre can file.",
        "ar": "صف توقيع في الآخر، مدمج ومتوسّط، هو اللي بيخلي الكشف رسمي. ضيف اسم المدرّس واسم المدير تحت خطين، والكشف يبطّل جدول ويبقى مستند المركز تقدر تحفظه في الملف."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل التسليم",
         "en": "Before handing it in"
        },
        "lines": [
         {
          "en": "Print one page and read it on paper.",
          "ar": "اطبع صفحة واقراها على الورق."
         },
         {
          "en": "Check the day numbers are 1 to 31 with no repeats.",
          "ar": "اتأكد إن أرقام الأيام ١ لـ ٣١ من غير تكرار."
         },
         {
          "en": "Check the headings repeat on page two.",
          "ar": "اتأكد إن العناوين بتتكرر في صفحة اتنين."
         },
         {
          "en": "Save as 2026-01-حضور-يناير.docx.",
          "ar": "احفظ باسم 2026-01-حضور-يناير.docx."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "كشف حضور شهر يناير 2026",
         "en": "Attendance sheet, January 2026"
        },
        "q": {
         "ar": "ابدأ الكشف: أدرج جدول للأسماء والأيام.",
         "en": "Start the sheet: insert a table for the names and days."
        },
        "need": {
         "table": true
        },
        "why": {
         "ar": "الجدول أساس الكشف، وبيتبني من إدراج ثم جدول.",
         "en": "The table is the base of the sheet, from Insert then Table."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "ليه نخلي الصفحة أفقية في كشف الحضور؟",
         "en": "Why set the page to landscape for an attendance sheet?"
        },
        "opts": [
         "عشان ٣١ عمود أيام يدخلوا في صفحة",
         "عشان الطباعة أسرع",
         "عشان الخط يكبر",
         "عشان الملف يصغر"
        ],
        "a": 0,
        "why": {
         "ar": "العرض بيسمح بأعمدة أكتر.",
         "en": "The width takes more columns."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الأسماء تبقى صفوف ولا أعمدة؟",
         "en": "Are the names rows or columns?"
        },
        "opts": [
         "صفوف، لأن الأيام أكتر",
         "أعمدة، لأن الأسماء أهم",
         "مش مهم",
         "في خانة واحدة"
        ],
        "a": 0,
        "why": {
         "ar": "الأيام أكتر من الطلبة، فبتاخد الأعمدة.",
         "en": "There are more days than students, so days take the columns."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز العناوين تتكرر في كل صفحة:",
         "en": "You want the headings on every page:"
        },
        "opts": [
         "Repeat Header Rows",
         "Merge Cells",
         "AutoFit",
         "Shading"
        ],
        "a": 0,
        "why": {
         "ar": "Repeat Header Rows للجداول الطويلة.",
         "en": "Repeat Header Rows is for long tables."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: صف التوقيع بيتعمل بـ ___ الخلايا.",
         "en": "Complete: The signature row is made by ___ cells."
        },
        "a": [
         "merging",
         "دمج"
        ],
        "why": {
         "ar": "الدمج بيعمل خانة واحدة للتوقيع.",
         "en": "Merging makes one wide cell for the signature."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: آخر عمود في الكشف اسمه ___.",
         "en": "Complete: The last column in the sheet is the ___."
        },
        "a": [
         "الإجمالي",
         "total"
        ],
        "why": {
         "ar": "عمود الإجمالي بيجمع الحضور.",
         "en": "The total column adds the attendance."
        }
       }
      ]
     }
    ]
   },
   {
    "id": "w-u7",
    "title": {
     "ar": "الوحدة 7 — الصور والأشكال",
     "en": "Unit 7 — Pictures and shapes"
    },
    "lessons": [
     {
      "id": "w28",
      "mins": 14,
      "title": {
       "ar": "إدراج صورة في المستند",
       "en": "Inserting a picture"
      },
      "goal": {
       "ar": "تحط صورة في مكانها الصح بحجم مناسب، وتفهم ليه الصورة بتحرك النص حواليها.",
       "en": "Put a picture in the right place at a sensible size, and understand why it moves the text around it."
      },
      "blocks": [
       {
        "t": "p",
        "en": "A picture comes in from Insert, then Pictures, then This Device. Choose the file and it lands where the cursor is, as a character in the line, which is why the paragraph jumps when the picture is big. That behaviour is not a bug: it is the default wrap.",
        "ar": "الصورة بتيجي من Insert وبعدها Pictures وبعدها This Device. اختار الملف وبتنزل مكان المؤشر، كأنها حرف في السطر، وعشان كده الفقرة بتتنط لما الصورة تكون كبيرة. السلوك ده مش عيب: ده الالتفاف الافتراضي."
       },
       {
        "t": "p",
        "en": "Before you insert, know the size you want. A photo from a phone is four thousand pixels wide and arrives filling a whole page. The fastest control is to insert it, then drag a corner handle with Shift held, which keeps its proportions and stops the picture from looking stretched.",
        "ar": "قبل الإدراج، اعرف المقاس اللي عايزه. صورة من موبايل عرضها أربع تلاف بكسل وبتنزل مالية صفحة كاملة. وأسرع تحكم إنك تدخلها، وبعدها تسحب مقبض ركن وانت ماسك Shift، وده بيحافظ على النسبة وبيمنع الصورة تبان ممدودة."
       },
       {
        "t": "tbl",
        "head": [
         "Want",
         "Do"
        ],
        "rows": [
         [
          "insert a picture from the computer",
          "Insert, Pictures, This Device"
         ],
         [
          "keep the proportions while resizing",
          "drag a corner with Shift"
         ],
         [
          "an exact size",
          "Picture Format, then type the height or width"
         ],
         [
          "put it behind the text",
          "Wrap Text, Behind Text"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "شعار في الترويسة",
         "en": "A logo in the header"
        },
        "lines": [
         {
          "en": "Double click the header area to open it.",
          "ar": "دبل كليك على منطقة الترويسة عشان تفتحها."
         },
         {
          "en": "Insert the logo, then resize it to 2 cm wide.",
          "ar": "أدرج الشعار، وبعدها خليه ٢ سم عرض."
         },
         {
          "en": "Set Wrap Text to In Line with Text.",
          "ar": "خلي التفاف النص In Line with Text."
         },
         {
          "en": "Close the header; the logo is on every page.",
          "ar": "اقفل الترويسة؛ الشعار بقى في كل صفحة."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "picture",
          "صورة"
         ],
         [
          "insert",
          "إدراج"
         ],
         [
          "resize",
          "تغيير الحجم"
         ],
         [
          "crop",
          "قص"
         ],
         [
          "wrap text",
          "التفاف النص"
         ],
         [
          "handle",
          "مقبض"
         ],
         [
          "proportion",
          "نسبة"
         ],
         [
          "logo",
          "شعار"
         ],
         [
          "resolution",
          "دقة"
         ],
         [
          "pixels",
          "بكسل"
         ],
         [
          "layout",
          "تخطيط"
         ],
         [
          "behind text",
          "خلف النص"
         ]
        ]
       },
       {
        "t": "note",
        "en": "A picture dragged bigger with the mouse and no Shift becomes stretched, and a stretched logo is the first thing a reader notices. If it happens, Ctrl+Z, then hold Shift and drag a corner, or use Picture Format and set one number.",
        "ar": "الصورة اللي بتتسحب بالماوس من غير Shift بتتمد، والشعار الممدود أول حاجة القارئ بياخد باله منها. لو حصل، Ctrl+Z، وبعدها امسك Shift واسحب ركن، أو استخدم Picture Format وحط رقم واحد."
       },
       {
        "t": "p",
        "en": "A picture that will not move where you want it is almost always set to In Line with Text. Right click it, Wrap Text, then Square or Tight, and it becomes a floating object you can drag anywhere, with the text flowing around it.",
        "ar": "الصورة اللي مش راضية تروح المكان اللي عايزه غالبًا التفافها In Line with Text. كليك يمين عليها، Wrap Text، وبعدها Square أو Tight، وتبقى عنصر عايم تسحبه في أي مكان والنص بيلتف حواليها."
       },
       {
        "t": "ex",
        "title": {
         "ar": "حجم مناسب",
         "en": "A sensible size"
        },
        "lines": [
         {
          "en": "Full page photo: too big for a report.",
          "ar": "صورة مالية الصفحة: كبيرة على تقرير."
         },
         {
          "en": "Half a page: right for a diagram.",
          "ar": "نص صفحة: مناسب لرسمة."
         },
         {
          "en": "Five centimetres: right for a logo or a face.",
          "ar": "خمسة سنتيمتر: مناسب لشعار أو وش."
         },
         {
          "en": "Two centimetres: right for a header.",
          "ar": "اتنين سنتيمتر: مناسب للترويسة."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "شعار المركز",
         "en": "The centre's logo"
        },
        "q": {
         "ar": "ضيف صورة الشعار في المستند.",
         "en": "Insert the logo picture into the document."
        },
        "need": {
         "picture": true
        },
        "why": {
         "ar": "الصورة من تبويب إدراج، وبعدها Pictures، وبعدها تختار الملف.",
         "en": "Pictures is on Insert, then you choose the file."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "إزاي تحافظ على نسبة الصورة وانت بتكبّرها؟",
         "en": "How do you keep a picture's proportions while resizing?"
        },
        "opts": [
         "تسحب ركن وانت ماسك Shift",
         "تسحب الضلع الأفقي",
         "تسحب من النص",
         "تغيّر الخط"
        ],
        "a": 0,
        "why": {
         "ar": "Shift مع الركن بيحافظ على النسبة.",
         "en": "Shift with a corner keeps the proportions."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الصورة مش عايزة تتحرك من مكانها، السبب:",
         "en": "A picture will not move where you want it. The reason:"
        },
        "opts": [
         "التفافها In Line with Text",
         "حجمها كبير",
         "الملف محمي",
         "الصفحة صغيرة"
        ],
        "a": 0,
        "why": {
         "ar": "In Line with Text بتخليها حرف في السطر.",
         "en": "In Line with Text makes it a character in the line."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز الشعار يظهر في كل الصفحات:",
         "en": "You want the logo on every page:"
        },
        "opts": [
         "تحطه في الترويسة",
         "تحطه في أول صفحة",
         "تحطه في جدول",
         "تحطه في الحاشية"
        ],
        "a": 0,
        "why": {
         "ar": "الترويسة بتتكرر في كل صفحة.",
         "en": "The header repeats on every page."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الصورة بتتحط من تبويب ___ ثم Pictures.",
         "en": "Complete: A picture goes in from the ___ tab, then Pictures."
        },
        "a": [
         "Insert"
        ],
        "why": {
         "ar": "Insert ثم Pictures.",
         "en": "Insert, then Pictures."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الالتفاف اللي بيخلي النص حوالين الصورة اسمه ___.",
         "en": "Complete: The wrap that lets text flow around a picture is ___."
        },
        "a": [
         "Square",
         "Tight"
        ],
        "why": {
         "ar": "Square أو Tight بيخلي النص يلتف.",
         "en": "Square or Tight lets the text flow."
        }
       }
      ]
     },
     {
      "id": "w29",
      "mins": 14,
      "title": {
       "ar": "قص الصورة وتغيير حجمها",
       "en": "Cropping and resizing a picture"
      },
      "goal": {
       "ar": "تقص جزء من صورة وتظبط مقاسها، وتعرف الفرق بين القص والتصغير.",
       "en": "Crop part of a picture and set its size, and tell cropping apart from shrinking."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Resize makes the whole picture smaller or bigger. Crop keeps the same picture and hides the edges. So to remove the desk from the corner of a photo, you crop; to make the photo fit a two centimetre box, you resize. Mixing the two is how a face ends up squashed.",
        "ar": "تغيير الحجم بيصغّر أو يكبّر الصورة كلها. والقص بيسيب نفس الصورة ويخفي الأطراف. فلو عايز تشيل الترابيزة من ركن الصورة، بتقص؛ ولو عايز الصورة تدخل في مربع اتنين سنتيمتر، بتغيّر الحجم. والخلط بينهم هو اللي بيخلي الوش يطلع مضغوط."
       },
       {
        "t": "p",
        "en": "Both live on Picture Format, which appears only when a picture is selected. Crop puts black handles on the edges; drag them in and the part outside is hidden, not deleted, so dragging back brings it back. Press Crop again or click outside to finish.",
        "ar": "الاتنين في Picture Format، والتبويب بيظهر بس لما تحدد صورة. والقص بيحط مقابض سودة على الأطراف؛ اسحبها لجوّا والجزء اللي برّه بيتخفي مش بيتمسح، فلو سحبت لبرّه تاني بيرجع. دوس Crop تاني أو كليك برّه عشان تخلص."
       },
       {
        "t": "tbl",
        "head": [
         "Job",
         "Tool",
         "Result"
        ],
        "rows": [
         [
          "remove an edge",
          "Crop",
          "same pixels, edges hidden"
         ],
         [
          "fit a space",
          "Height and Width boxes",
          "whole picture, new size"
         ],
         [
          "straighten a scan",
          "Rotate",
          "turns the picture"
         ],
         [
          "make it lighter",
          "Corrections, Brightness",
          "a brighter picture"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "صورة لخطاب",
         "en": "A picture for a letter"
        },
        "lines": [
         {
          "en": "Select the picture, Picture Format opens.",
          "ar": "حدد الصورة، فيفتح Picture Format."
         },
         {
          "en": "Crop the empty space at the top.",
          "ar": "اقص الفراغ الفاضي اللي فوق."
         },
         {
          "en": "Set the width to 4 cm in the size box.",
          "ar": "خلي العرض ٤ سم من خانة الحجم."
         },
         {
          "en": "Check the height changed with it, keeping the shape.",
          "ar": "اتأكد إن الطول اتغير معاه وحافظ على الشكل."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "crop",
          "قص"
         ],
         [
          "resize",
          "تغيير الحجم"
         ],
         [
          "rotate",
          "تدوير"
         ],
         [
          "brightness",
          "سطوع"
         ],
         [
          "contrast",
          "تباين"
         ],
         [
          "handle",
          "مقبض"
         ],
         [
          "aspect ratio",
          "نسبة الأبعاد"
         ],
         [
          "stretch",
          "يمد"
         ],
         [
          "scan",
          "مسح ضوئي"
         ],
         [
          "border",
          "إطار"
         ],
         [
          "effects",
          "مؤثرات"
         ],
         [
          "compress",
          "ضغط"
         ]
        ]
       },
       {
        "t": "note",
        "en": "A cropped picture is not a smaller file. Word keeps the whole image inside the document, so ten photos will make the file heavy however much you crop. Compress Pictures on Picture Format is what actually brings the size down.",
        "ar": "الصورة المقصوصة مش ملف أصغر. وورد بيحتفظ بالصورة كاملة جوّا المستند، ف عشر صور هتعمل ملف تقيل مهما قصيت. Compress Pictures في Picture Format هو اللي بيقلل الحجم فعلًا."
       },
       {
        "t": "p",
        "en": "When a picture must fit a fixed box, change the box and not the picture: set the height and width to the numbers you need, then use Crop to Fill if the picture's shape does not match. That keeps the face round and the logo square.",
        "ar": "لما الصورة لازم تدخل في مربع ثابت، غيّر المربع مش الصورة: حط الطول والعرض بالأرقام اللي محتاجها، وبعدها استخدم Crop to Fill لو شكل الصورة مش زي المربع. وبكده الوش بيفضل مدور والشعار بيفضل مربع."
       },
       {
        "t": "ex",
        "title": {
         "ar": "أخطاء متكررة",
         "en": "Repeated mistakes"
        },
        "lines": [
         {
          "en": "Wrong: dragging the side handle only, so the picture stretches.",
          "ar": "غلط: سحب المقبض الجانبي بس، فالصورة تتمدد."
         },
         {
          "en": "Wrong: cropping to make a picture fit, then it still looks cut.",
          "ar": "غلط: تقص عشان الصورة تدخل، فتبان مقطوعة."
         },
         {
          "en": "Right: set the size in numbers, then crop to the shape.",
          "ar": "صح: حط المقاس بالأرقام، وبعدها اقص للشكل."
         },
         {
          "en": "Right: compress pictures before sending the file.",
          "ar": "صح: اضغط الصور قبل ما تبعت الملف."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "الفرق بين القص وتغيير الحجم:",
         "en": "The difference between crop and resize:"
        },
        "opts": [
         "القص بيخفي الأطراف، والحجم بيصغّر الصورة كلها",
         "مفيش فرق",
         "القص بيمسح الصورة",
         "الحجم بيغيّر الألوان"
        ],
        "a": 0,
        "why": {
         "ar": "القص بيخفي، والحجم بيغيّر المقاس.",
         "en": "Crop hides edges; resize changes the size."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "تبويب Picture Format بيظهر إمتى؟",
         "en": "When does Picture Format appear?"
        },
        "opts": [
         "لما تحدد صورة",
         "دايمًا",
         "وقت الطباعة",
         "لما تحفظ"
        ],
        "a": 0,
        "why": {
         "ar": "التبويب بيظهر مع تحديد صورة.",
         "en": "It appears when a picture is selected."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "ملف فيه عشر صور وبقى تقيل، تعمل إيه؟",
         "en": "A file with ten photos has become heavy. What do you do?"
        },
        "opts": [
         "Compress Pictures",
         "تقص كل صورة",
         "تكبر الصفحة",
         "تحفظ باسم جديد"
        ],
        "a": 0,
        "why": {
         "ar": "الضغط هو اللي بيقلل حجم الملف.",
         "en": "Compression is what reduces the file size."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز صورة تدخل في مربع ثابت من غير ما تتمدد:",
         "en": "You want a picture in a fixed box without stretching:"
        },
        "opts": [
         "حط المقاس بالأرقام ثم Crop to Fill",
         "اسحب الجانب",
         "تكبر الصفحة",
         "تغيّر الخط"
        ],
        "a": 0,
        "why": {
         "ar": "الأرقام والقص بيحافظوا على الشكل.",
         "en": "Numbers plus crop keep the shape."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: القص بيخفي الجزء اللي برّه ولا ___.",
         "en": "Complete: Cropping hides the outer part, it does not ___ it."
        },
        "a": [
         "delete",
         "يمسح"
        ],
        "why": {
         "ar": "الجزء بيتخفي وينفع يرجّع.",
         "en": "It is hidden and can come back."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: تدوير الصورة اسمه ___.",
         "en": "Complete: Turning a picture is ___."
        },
        "a": [
         "Rotate"
        ],
        "why": {
         "ar": "Rotate = تدوير.",
         "en": "Rotate."
        }
       }
      ]
     },
     {
      "id": "w30",
      "mins": 15,
      "title": {
       "ar": "التفاف النص حول الصورة",
       "en": "Wrapping text around a picture"
      },
      "goal": {
       "ar": "تختار نوع الالتفاف الصح لكل صورة، وتفهم ليه صورة بتقفز لصفحة تانية.",
       "en": "Choose the right wrap for each picture, and understand why a picture jumps to another page."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Wrap Text decides how the paragraph behaves around a picture, and there are five answers worth knowing. In Line with Text treats it as a big letter, so it sits in the line and pushes text down. Square and Tight let the text flow beside it. Behind Text puts it under the words, for a watermark. In Front of Text covers them.",
        "ar": "التفاف النص بيحدد الفقرة بتتعامل إزاي مع الصورة، وفيه خمس إجابات تستاهل تعرفها. In Line with Text بتعتبرها حرف كبير، فبتقعد في السطر وتزق النص لتحت. وSquare وTight بيخلوا النص يمشي جنبها. وBehind Text بتحطها تحت الكلام، للعلامة المائية. وIn Front of Text بتغطي الكلام."
       },
       {
        "t": "p",
        "en": "A picture that jumps to the next page by itself is set to In Line with Text and does not fit in the space left. Changing it to Square, then dragging it into place, is the fix. A picture that refuses to sit still is a floating object, and its anchor is the paragraph it belongs to.",
        "ar": "الصورة اللي بتنط لصفحة تانية لوحدها التفافها In Line with Text ومش لاقية مساحة. تحويلها لـ Square وبعدها سحبها لمكانها هو الحل. والصورة اللي مش راضية تقعد ثابتة عنصر عايم، ومرساها هي الفقرة اللي بتتبعها."
       },
       {
        "t": "tbl",
        "head": [
         "Wrap",
         "Use it for"
        ],
        "rows": [
         [
          "In Line with Text",
          "a logo in a header, a picture on its own line"
         ],
         [
          "Square",
          "a photo beside a paragraph of text"
         ],
         [
          "Tight",
          "a picture with a transparent background"
         ],
         [
          "Behind Text",
          "a watermark"
         ],
         [
          "Top and Bottom",
          "a picture that needs the full width"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "صورة جنب نص",
         "en": "A picture beside text"
        },
        "lines": [
         {
          "en": "Insert the photo, right click, Wrap Text, Square.",
          "ar": "أدرج الصورة، كليك يمين، Wrap Text، Square."
         },
         {
          "en": "Drag it to the left margin of the paragraph.",
          "ar": "اسحبها لهامش الفقرة الشمال."
         },
         {
          "en": "The text flows to its right.",
          "ar": "النص بيمشي على يمينها."
         },
         {
          "en": "Add a caption under it, not inside the text.",
          "ar": "ضيف تعليق تحتها، مش جوّا النص."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "wrap",
          "التفاف"
         ],
         [
          "in line",
          "في السطر"
         ],
         [
          "square",
          "مربع"
         ],
         [
          "tight",
          "ملاصق"
         ],
         [
          "behind text",
          "خلف النص"
         ],
         [
          "in front of text",
          "أمام النص"
         ],
         [
          "anchor",
          "مرساة"
         ],
         [
          "watermark",
          "علامة مائية"
         ],
         [
          "float",
          "يعوم"
         ],
         [
          "caption",
          "تعليق"
         ],
         [
          "position",
          "موضع"
         ],
         [
          "flow",
          "يتدفق"
         ]
        ]
       },
       {
        "t": "note",
        "en": "A floating picture has a small anchor symbol beside the paragraph it belongs to. If you delete that paragraph, the picture goes with it, which is the most common way a finished report loses its diagram the night before printing.",
        "ar": "الصورة العايمة ليها علامة مرساة صغيرة جنب الفقرة اللي بتتبعها. ولو مسحت الفقرة دي، الصورة تروح معاها، ودي أشهر طريقة يخسر بيها تقرير جاهز رسمته ليلة الطباعة."
       },
       {
        "t": "p",
        "en": "For a document that will be edited by other people, prefer In Line with Text and keep pictures on their own line. Floating pictures are prettier and they break: they move when someone adds a paragraph, and the layout changes on a machine with a different printer.",
        "ar": "لمستند هيتعدل بإيد ناس تانية، فضّل In Line with Text وسيب الصور في سطر لوحدها. الصور العايمة أجمل وبتتكسر: بتتحرك لما حد يضيف فقرة، والتخطيط بيتغير على جهاز بطابعة مختلفة."
       },
       {
        "t": "ex",
        "title": {
         "ar": "اختيار الالتفاف",
         "en": "Choosing the wrap"
        },
        "lines": [
         {
          "en": "Logo in the header: In Line with Text.",
          "ar": "شعار في الترويسة: In Line with Text."
         },
         {
          "en": "Photo of the workshop beside a paragraph: Square.",
          "ar": "صورة الورشة جنب فقرة: Square."
         },
         {
          "en": "A faint logo behind the certificate text: Behind Text.",
          "ar": "شعار باهت ورا نص الشهادة: Behind Text."
         },
         {
          "en": "A full width diagram: Top and Bottom.",
          "ar": "رسمة بعرض الصفحة: Top and Bottom."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "عايز النص يمشي جنب الصورة:",
         "en": "You want the text to flow beside the picture:"
        },
        "opts": [
         "Square",
         "In Line with Text",
         "Behind Text",
         "In Front of Text"
        ],
        "a": 0,
        "why": {
         "ar": "Square بيخلي النص يلتف حوالين الصورة.",
         "en": "Square lets the text flow around it."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "علامة مائية ورا النص بتتعمل بـ:",
         "en": "A watermark behind the text uses:"
        },
        "opts": [
         "Behind Text",
         "Square",
         "Tight",
         "In Line with Text"
        ],
        "a": 0,
        "why": {
         "ar": "Behind Text بتحط الصورة تحت الكلام.",
         "en": "Behind Text puts it under the words."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الصورة بتنط لوحدها لصفحة تانية، السبب والحل:",
         "en": "A picture jumps to the next page by itself. Cause and fix:"
        },
        "opts": [
         "In Line with Text ومفيش مساحة، حوّلها Square",
         "الملف تلف، احفظه",
         "الخط كبير، صغّره",
         "الصفحة صغيرة، كبّرها"
        ],
        "a": 0,
        "why": {
         "ar": "الالتفاف في السطر مع ضيق المساحة هو السبب.",
         "en": "In Line with Text with no room left is the cause."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "مسحت فقرة واختفت معاها صورة، ليه؟",
         "en": "You deleted a paragraph and a picture vanished with it. Why?"
        },
        "opts": [
         "الصورة عايمة ومرساتها في الفقرة",
         "الصورة اتقصت",
         "الملف تلف",
         "الصورة كبيرة"
        ],
        "a": 0,
        "why": {
         "ar": "المرساة في الفقرة، فمسحها بيشيل الصورة.",
         "en": "Its anchor was in that paragraph."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: نوع الالتفاف اللي بيعتبر الصورة حرف كبير هو In Line with ___.",
         "en": "Complete: The wrap that treats a picture as a large character is In Line with ___."
        },
        "a": [
         "Text"
        ],
        "why": {
         "ar": "In Line with Text.",
         "en": "In Line with Text."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: العلامة الصغيرة اللي جنب الفقرة اسمها ___.",
         "en": "Complete: The small mark beside the paragraph is the ___."
        },
        "a": [
         "anchor",
         "مرساة"
        ],
        "why": {
         "ar": "المرساة بتربط الصورة بالفقرة.",
         "en": "The anchor ties the picture to the paragraph."
        }
       }
      ]
     },
     {
      "id": "w31",
      "mins": 14,
      "title": {
       "ar": "الأشكال والأسهم والخطوط",
       "en": "Shapes, arrows and lines"
      },
      "goal": {
       "ar": "ترسم شكل أو سهم أو خط وتظبط لونه وحجمه، وتستخدمهم في رسم توضيحي بسيط.",
       "en": "Draw a shape, an arrow or a line, set its colour and size, and use them for a simple diagram."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Shapes are on Insert, in the Illustrations group: rectangles, arrows, circles, lines and callouts. Pick one, then drag on the page to draw it. Hold Shift while dragging a rectangle and it becomes a square; hold it with an arrow and the arrow stays straight, which is the difference between a diagram and a scribble.",
        "ar": "الأشكال في Insert جوّا Illustrations: مستطيلات وأسهم ودواير وخطوط وفقعات كلام. اختار واحد، وبعدها اسحب على الصفحة ترسمه. امسك Shift وانت بتسحب مستطيل فيبقى مربع؛ وامسكها مع سهم فيفضل السهم مستقيم، وده الفرق بين رسم توضيحي وشخبطة."
       },
       {
        "t": "p",
        "en": "A shape has a fill, an outline and text inside it. Shape Format gives you all three: Shape Fill for the colour inside, Shape Outline for the border, and typing on the shape puts words in it. Keep two colours at most, one for the process and one for the result.",
        "ar": "الشكل ليه تعبئة وحد ونص جوّاه. Shape Format بيديك التلاتة: Shape Fill للون اللي جوّا، وShape Outline للحد، والكتابة على الشكل بتحط كلام فيه. خلي لونين بالكتير، واحد للعملية وواحد للنتيجة."
       },
       {
        "t": "tbl",
        "head": [
         "Shape",
         "Use it for"
        ],
        "rows": [
         [
          "Rectangle",
          "a step or a box in a diagram"
         ],
         [
          "Arrow",
          "the direction of a process"
         ],
         [
          "Oval",
          "a start or an end point"
         ],
         [
          "Line",
          "a connection between two boxes"
         ],
         [
          "Callout",
          "a note pointing at a part of a picture"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "ثلاث خطوات",
         "en": "Three steps"
        },
        "lines": [
         {
          "en": "Three rectangles, same size, in a row.",
          "ar": "تلات مستطيلات بنفس الحجم في صف."
         },
         {
          "en": "Type استلام، فحص، تسليم inside them.",
          "ar": "اكتب استلام، فحص، تسليم جوّاهم."
         },
         {
          "en": "Two arrows between them, pointing right.",
          "ar": "سهمين بينهم بيشاوروا يمين."
         },
         {
          "en": "Select all five, then align and distribute them.",
          "ar": "حدد الخمسة، وبعدها حاذيهم ووزّعهم."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "shape",
          "شكل"
         ],
         [
          "arrow",
          "سهم"
         ],
         [
          "rectangle",
          "مستطيل"
         ],
         [
          "oval",
          "شكل بيضاوي"
         ],
         [
          "line",
          "خط"
         ],
         [
          "fill",
          "تعبئة"
         ],
         [
          "outline",
          "حد"
         ],
         [
          "callout",
          "فقاعة كلام"
         ],
         [
          "align",
          "يحاذي"
         ],
         [
          "distribute",
          "يوزّع"
         ],
         [
          "group",
          "يجمع"
         ],
         [
          "diagram",
          "رسم توضيحي"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Select several shapes and press Group so they move as one object. An ungrouped diagram falls apart the moment somebody edits the paragraph above it, and putting it back together is slower than drawing it again.",
        "ar": "حدد كذا شكل ودوس Group عشان يتحركوا كعنصر واحد. والرسمة غير المجمعة بتتفكك أول ما حد يعدل الفقرة اللي فوقها، ولمّها تاني أبطأ من إنك ترسمها من الأول."
       },
       {
        "t": "p",
        "en": "For a diagram that will be printed in black and white, do not rely on colour to carry the meaning: use a light fill with a dark outline, and put the words inside the shapes. A colour diagram photocopied in the centre office becomes five grey boxes.",
        "ar": "لرسمة هتتطبع أبيض وأسود، متعتمدش على اللون في المعنى: استخدم تعبئة فاتحة وحد غامق، وحط الكلام جوّا الأشكال. الرسمة الملونة اللي بتتصور في مكتب المركز بتبقى خمس صناديق رمادية."
       },
       {
        "t": "ex",
        "title": {
         "ar": "خطأ شائع",
         "en": "A common mistake"
        },
        "lines": [
         {
          "en": "Wrong: five different fill colours in one diagram.",
          "ar": "غلط: خمس ألوان تعبئة في رسمة واحدة."
         },
         {
          "en": "Wrong: arrows drawn freehand, at different angles.",
          "ar": "غلط: أسهم مرسومة بالإيد بزوايا مختلفة."
         },
         {
          "en": "Right: one light fill, one dark outline, straight arrows.",
          "ar": "صح: تعبئة فاتحة، حد غامق، وأسهم مستقيمة."
         },
         {
          "en": "Right: grouped, so it moves as one.",
          "ar": "صح: مجمعة، فبتتحرك كوحدة."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "إزاي ترسم مربع مش مستطيل؟",
         "en": "How do you draw a square rather than a rectangle?"
        },
        "opts": [
         "تسحب وانت ماسك Shift",
         "تسحب بالماوس",
         "تستخدم Ctrl",
         "تغيّر اللون"
        ],
        "a": 0,
        "why": {
         "ar": "Shift بيخلي الأضلاع متساوية.",
         "en": "Shift equalises the sides."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز الأشكال تتحرك مع بعض:",
         "en": "You want the shapes to move together:"
        },
        "opts": [
         "Group",
         "Align",
         "Crop",
         "Wrap"
        ],
        "a": 0,
        "why": {
         "ar": "Group بيجمعهم في عنصر واحد.",
         "en": "Group makes them one object."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "لون اللي جوّا الشكل اسمه:",
         "en": "The colour inside a shape is its:"
        },
        "opts": [
         "Shape Fill",
         "Shape Outline",
         "Font colour",
         "Shading"
        ],
        "a": 0,
        "why": {
         "ar": "Shape Fill للتعبئة.",
         "en": "Shape Fill is the inside."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "رسمة هتتصور أبيض وأسود، تعمل إيه؟",
         "en": "A diagram will be photocopied in black and white. What do you do?"
        },
        "opts": [
         "تعبئة فاتحة وحد غامق",
         "خمس ألوان",
         "من غير كلام",
         "خط رفيع جدًا"
        ],
        "a": 0,
        "why": {
         "ar": "التباين بالحد مش باللون.",
         "en": "Contrast comes from the outline, not the colour."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الأشكال بتتدرج من تبويب ___ ثم Shapes.",
         "en": "Complete: Shapes are drawn from the ___ tab, then Shapes."
        },
        "a": [
         "Insert"
        ],
        "why": {
         "ar": "Insert ثم Shapes.",
         "en": "Insert, then Shapes."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: السهم بيوضح ___ العملية.",
         "en": "Complete: An arrow shows the ___ of a process."
        },
        "a": [
         "اتجاه",
         "direction"
        ],
        "why": {
         "ar": "السهم بيوضح الاتجاه.",
         "en": "An arrow shows direction."
        }
       }
      ]
     },
     {
      "id": "w32",
      "mins": 14,
      "title": {
       "ar": "مربعات النص والكتابة فوق الصور",
       "en": "Text boxes and writing over a picture"
      },
      "goal": {
       "ar": "تحط كلام في مكان محدد على الصفحة أو على صورة، من غير ما تكسر تخطيط المستند.",
       "en": "Put words at an exact place on the page or over a picture without breaking the document's layout."
      },
      "blocks": [
       {
        "t": "p",
        "en": "A text box is a frame that holds words and can be dragged anywhere: Insert, then Text Box, then Draw Text Box. It is the tool for a label on a photo, a note in the margin, or a title on a certificate where the text must sit at an exact height.",
        "ar": "مربع النص إطار بيحمل كلام وينفع يتسحب في أي مكان: Insert، وبعدها Text Box، وبعدها Draw Text Box. وهو الأداة لتعليق على صورة، أو ملاحظة في الهامش، أو عنوان على شهادة لازم يقف على ارتفاع محدد بالظبط."
       },
       {
        "t": "p",
        "en": "By default a text box has a white fill and a thin border, which looks like a box on the page. For a label over a picture, set Shape Fill to No Fill and Shape Outline to No Outline, and the frame disappears leaving only the words.",
        "ar": "افتراضيًا مربع النص تعبئته بيضا وحدّه رفيع، فبيبان كصندوق على الصفحة. وللتعليق فوق صورة، خلي Shape Fill بلا تعبئة وShape Outline بلا حد، والإطار يختفي ويفضل الكلام بس."
       },
       {
        "t": "tbl",
        "head": [
         "Need",
         "Setting"
        ],
        "rows": [
         [
          "words only, no box",
          "No Fill, No Outline"
         ],
         [
          "white box over a photo",
          "white fill, no outline"
         ],
         [
          "text at an exact spot",
          "Position, then More Layout Options"
         ],
         [
          "text that must follow the paragraph",
          "In Line with Text"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "تعليق على صورة",
         "en": "A label on a picture"
        },
        "lines": [
         {
          "en": "Insert a text box and type ورشة الصيانة.",
          "ar": "أدرج مربع نص واكتب ورشة الصيانة."
         },
         {
          "en": "No Fill, No Outline.",
          "ar": "بلا تعبئة، بلا حد."
         },
         {
          "en": "White text if it sits on a dark part of the photo.",
          "ar": "نص أبيض لو قاعد على جزء غامق من الصورة."
         },
         {
          "en": "Drag it where it belongs and check it is still readable.",
          "ar": "اسحبه لمكانه واتأكد إنه لسه مقروء."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "text box",
          "مربع نص"
         ],
         [
          "fill",
          "تعبئة"
         ],
         [
          "outline",
          "حد"
         ],
         [
          "transparent",
          "شفاف"
         ],
         [
          "label",
          "تعليق / لافتة"
         ],
         [
          "position",
          "موضع"
         ],
         [
          "layer",
          "طبقة"
         ],
         [
          "front",
          "أمام"
         ],
         [
          "back",
          "خلف"
         ],
         [
          "readable",
          "مقروء"
         ],
         [
          "caption",
          "شرح"
         ],
         [
          "frame",
          "إطار"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Text boxes are for a handful of words, not for paragraphs. A page built out of ten text boxes cannot be edited by anybody else, and it reflows badly when the text changes. Body text belongs in the document, not in boxes.",
        "ar": "مربعات النص لكام كلمة، مش لفقرات. والصفحة اللي مبنية من عشر مربعات نص محدش يقدر يعدلها، وبتتلخبط وحش لما النص يتغير. نص المتن مكانه المستند، مش المربعات."
       },
       {
        "t": "p",
        "en": "To keep a box with its picture, select both and group them. To make sure it stays on top of the photo, right click and use Bring to Front. Without that, a box drawn before the picture sits behind it and looks like it has vanished.",
        "ar": "عشان تخلي المربع مع صورته، حدد الاتنين واعملهم Group. وعشان تتأكد إنه فوق الصورة، كليك يمين واستخدم Bring to Front. من غير كده، المربع اللي اترسم قبل الصورة بيقعد وراها وبيبان كأنه اختفى."
       },
       {
        "t": "ex",
        "title": {
         "ar": "شهادة",
         "en": "A certificate"
        },
        "lines": [
         {
          "en": "The certificate background is a picture.",
          "ar": "خلفية الشهادة صورة."
         },
         {
          "en": "The name goes in a text box, centred, at 4 cm from the top.",
          "ar": "الاسم في مربع نص، متوسّط، على ٤ سم من فوق."
         },
         {
          "en": "No fill, no outline, so only the name shows.",
          "ar": "بلا تعبئة وبلا حد، فالاسم بس هو اللي يبان."
         },
         {
          "en": "Group the box with the background before you save.",
          "ar": "اجمع المربع مع الخلفية قبل ما تحفظ."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "عايز كلام على صورة من غير إطار أبيض:",
         "en": "You want words on a picture with no white frame:"
        },
        "opts": [
         "No Fill وNo Outline",
         "تظليل فاتح",
         "حد سميك",
         "تغيير الخط"
        ],
        "a": 0,
        "why": {
         "ar": "بلا تعبئة وبلا حد بيشيلوا الإطار.",
         "en": "No fill and no outline remove the frame."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "مربع النص مش باين فوق الصورة، تعمل إيه؟",
         "en": "A text box is hidden behind the picture. What do you do?"
        },
        "opts": [
         "Bring to Front",
         "Send to Back",
         "Group",
         "Crop"
        ],
        "a": 0,
        "why": {
         "ar": "Bring to Front بيجيبه فوق.",
         "en": "Bring to Front lifts it."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "مربعات النص تنفع لإيه؟",
         "en": "What are text boxes for?"
        },
        "opts": [
         "كام كلمة في مكان محدد",
         "فقرات المتن",
         "الجداول",
         "الفهرس"
        ],
        "a": 0,
        "why": {
         "ar": "لكام كلمة في مكان محدد.",
         "en": "A few words at an exact place."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز المربع يتحرك مع الصورة:",
         "en": "You want the box to move with the picture:"
        },
        "opts": [
         "Group",
         "Wrap Text",
         "Crop",
         "Rotate"
        ],
        "a": 0,
        "why": {
         "ar": "Group بيخليهم عنصر واحد.",
         "en": "Group makes them one object."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: مربع النص بيتعمل من تبويب Insert ثم Text ___.",
         "en": "Complete: A text box comes from Insert, then Text ___."
        },
        "a": [
         "Box"
        ],
        "why": {
         "ar": "Text Box.",
         "en": "Text Box."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: عشان الإطار يختفي، التعبئة تبقى No ___.",
         "en": "Complete: To hide the frame, the fill must be No ___."
        },
        "a": [
         "Fill"
        ],
        "why": {
         "ar": "No Fill.",
         "en": "No Fill."
        }
       }
      ]
     },
     {
      "id": "w33",
      "mins": 15,
      "title": {
       "ar": "مشروع: ترويسة المركز وشعاره",
       "en": "Project: the centre's letterhead"
      },
      "goal": {
       "ar": "تعمل ترويسة رسمية فيها شعار واسم المركز وتليفون، وتتكرر في كل صفحة.",
       "en": "Build an official letterhead with the logo, the centre's name and a phone number, repeated on every page."
      },
      "blocks": [
       {
        "t": "p",
        "en": "A letterhead is a header, not a picture at the top of page one. Double click the top of the page, and the header area opens with its own ruler. Anything placed there repeats on every page of the document, and the body text starts below it without being pushed.",
        "ar": "الترويسة هي الهيدر، مش صورة في أول صفحة. دبل كليك على أعلى الصفحة، ومنطقة الترويسة بتفتح بمسطرتها. وأي حاجة تتحط هناك بتتكرر في كل صفحة من المستند، ونص المتن بيبدأ تحتها من غير ما يتزق."
       },
       {
        "t": "p",
        "en": "The usual arrangement is a table with two cells inside the header: the logo on one side and the name, address and phone on the other. A table keeps them aligned, and it survives being edited by somebody who does not know where the invisible edges are.",
        "ar": "الترتيب المعتاد جدول بخانتين جوّا الترويسة: الشعار في ناحية، والاسم والعنوان والتليفون في الناحية التانية. والجدول بيحافظ على محاذاتهم، وبيستحمل التعديل من حد مش عارف الأطراف المخفية فين."
       },
       {
        "t": "tbl",
        "head": [
         "Part",
         "Where it goes"
        ],
        "rows": [
         [
          "Logo",
          "header, 2 cm high"
         ],
         [
          "Centre name",
          "header, bold, 14 pt"
         ],
         [
          "Address and phone",
          "header, 9 pt, grey"
         ],
         [
          "Page number",
          "footer, centred"
         ],
         [
          "Body text",
          "starts under the header"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "بناء الترويسة",
         "en": "Building the header"
        },
        "lines": [
         {
          "en": "Double click the top of the page.",
          "ar": "دبل كليك على أعلى الصفحة."
         },
         {
          "en": "Insert a 2 column table, remove its borders.",
          "ar": "أدرج جدول بعمودين، وشيل حدوده."
         },
         {
          "en": "Logo on the right, name and phone on the left.",
          "ar": "الشعار يمين، والاسم والتليفون شمال."
         },
         {
          "en": "Add a thin line under the table.",
          "ar": "ضيف خط رفيع تحت الجدول."
         },
         {
          "en": "Close the header and check page two.",
          "ar": "اقفل الترويسة واتأكد من صفحة اتنين."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "letterhead",
          "ترويسة رسمية"
         ],
         [
          "header",
          "رأس الصفحة"
         ],
         [
          "footer",
          "تذييل"
         ],
         [
          "logo",
          "شعار"
         ],
         [
          "margin",
          "هامش"
         ],
         [
          "align",
          "يحاذي"
         ],
         [
          "border",
          "حد"
         ],
         [
          "page number",
          "رقم الصفحة"
         ],
         [
          "address",
          "عنوان"
         ],
         [
          "official",
          "رسمي"
         ],
         [
          "repeat",
          "يتكرر"
         ],
         [
          "close header",
          "إغلاق الترويسة"
         ]
        ]
       },
       {
        "t": "note",
        "en": "A header that appears on page one only, or a different first page, is a setting: tick Different First Page on the Header menu. That is how a letter has a full letterhead on page one and a small one after it.",
        "ar": "ترويسة تظهر في أول صفحة بس، أو أول صفحة مختلفة، دي إعداد: علّم على Different First Page من قايمة Header. وبكده الخطاب بيبقى فيه ترويسة كاملة في أول صفحة وصغيرة بعدها."
       },
       {
        "t": "p",
        "en": "Check the letterhead on paper before the centre uses it. Grey text at 9 points looks fine on a screen and disappears on a cheap printer, and a logo set to 1 cm is unreadable at the bottom of a photocopy.",
        "ar": "راجع الترويسة على ورق قبل ما المركز يستخدمها. النص الرمادي بحجم ٩ بيبان كويس على الشاشة وبيختفي على طابعة رخيصة، والشعار بمقاس ١ سم مش بيتقرا في آخر تصوير."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل الاعتماد",
         "en": "Before it is approved"
        },
        "lines": [
         {
          "en": "Print page one and page two.",
          "ar": "اطبع صفحة واحد وصفحة اتنين."
         },
         {
          "en": "The header is on both, at the same height.",
          "ar": "الترويسة في الاتنين، على نفس الارتفاع."
         },
         {
          "en": "The body text starts at the same place on both.",
          "ar": "نص المتن بيبدأ في نفس المكان في الاتنين."
         },
         {
          "en": "Save it as a template so nobody rebuilds it.",
          "ar": "احفظها كقالب عشان محدش يبنيها تاني."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "مركز الحياة للتدريب - 0100 000 0000",
         "en": "Al-Hayat Training Centre - 0100 000 0000"
        },
        "q": {
         "ar": "حط اسم المركز وتليفونه في رأس الصفحة عشان يتكرروا في كل صفحة.",
         "en": "Put the centre's name and phone in the header so they repeat on every page."
        },
        "need": {
         "header": true
        },
        "why": {
         "ar": "رأس الصفحة من تبويب إدراج، وكل حاجة فيه بتتكرر في كل صفحة.",
         "en": "Header is on Insert, and everything in it repeats on every page."
        }
       },
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "شعار المركز",
         "en": "The centre's logo"
        },
        "q": {
         "ar": "ضيف الشعار في الترويسة.",
         "en": "Add the logo to the header."
        },
        "need": {
         "picture": true
        },
        "why": {
         "ar": "الصورة بتتدرج من إدراج، وبتتحط جوّا الترويسة عشان تتكرر.",
         "en": "A picture comes from Insert and sits inside the header so it repeats."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "إزاي تفتح منطقة الترويسة؟",
         "en": "How do you open the header area?"
        },
        "opts": [
         "دبل كليك أعلى الصفحة",
         "من تبويب View",
         "من File",
         "بالطباعة"
        ],
        "a": 0,
        "why": {
         "ar": "الدبل كليك بيفتح الترويسة.",
         "en": "A double click opens it."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز أول صفحة ترويسة مختلفة:",
         "en": "You want a different header on the first page:"
        },
        "opts": [
         "Different First Page",
         "Repeat Header Rows",
         "AutoFit",
         "Merge Cells"
        ],
        "a": 0,
        "why": {
         "ar": "Different First Page بيفصل أول صفحة.",
         "en": "Different First Page separates page one."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: رقم الصفحة بيتحط في الـ ___ مش الترويسة.",
         "en": "Complete: The page number belongs in the ___, not the header."
        },
        "a": [
         "footer",
         "التذييل"
        ],
        "why": {
         "ar": "التذييل تحت.",
         "en": "The footer is at the bottom."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الترويسة بتتكرر في ___ صفحة.",
         "en": "Complete: The header repeats on ___ page."
        },
        "a": [
         "كل",
         "every"
        ],
        "why": {
         "ar": "بتتكرر في كل صفحة.",
         "en": "It repeats on every page."
        }
       }
      ]
     }
    ]
   },
   {
    "id": "w-u8",
    "title": {
     "ar": "الوحدة 8 — الصفحة والطباعة",
     "en": "Unit 8 — The page and printing"
    },
    "lessons": [
     {
      "id": "w34",
      "mins": 14,
      "title": {
       "ar": "الهوامش: المساحة اللي حوالي النص",
       "en": "Margins: the space around the text"
      },
      "goal": {
       "ar": "تظبط هوامش الصفحة وتفهم ليه الهامش الافتراضي مش دايمًا مناسب.",
       "en": "Set page margins and understand why the default is not always the right one."
      },
      "blocks": [
       {
        "t": "p",
        "en": "The margin is the white space between the edge of the paper and the text. It is on Layout, then Margins, and it offers Normal, Narrow, Moderate and Wide. Normal is 2.54 cm on every side, which is generous on a screen and correct for an official letter.",
        "ar": "الهامش هو المسافة البيضا بين طرف الورقة والنص. وهو في Layout وبعدها Margins، وبيعرض Normal وNarrow وModerate وWide. وNormal ٢.٥٤ سم من كل ناحية، وده واسع على الشاشة وصح لخطاب رسمي."
       },
       {
        "t": "p",
        "en": "Narrow margins fit more words on a page and they also fit the printer's unprintable edge, which is about half a centimetre on most machines. A margin under one centimetre is how a document arrives with its last letters cut off, and the reader thinks the text is wrong.",
        "ar": "الهوامش الضيقة بتدخل كلام أكتر في الصفحة، وبتدخل كمان حافة الطابعة اللي مش بتطبع، وهي حوالي نص سنتيمتر في معظم الماكينات. والهامش أقل من سنتيمتر هو اللي بيخلي المستند يوصل وحروفه الأخيرة مقطوعة، والقارئ يفتكر النص غلط."
       },
       {
        "t": "tbl",
        "head": [
         "Margin",
         "Use it for"
        ],
        "rows": [
         [
          "Normal",
          "letters, reports, anything official"
         ],
         [
          "Narrow",
          "tables and sheets that need width"
         ],
         [
          "Wide",
          "a notice or a cover page"
         ],
         [
          "Custom",
          "a document with a binding edge"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "هامش للتدبيس",
         "en": "A margin for stapling"
        },
        "lines": [
         {
          "en": "Layout, Margins, Custom Margins.",
          "ar": "Layout، Margins، Custom Margins."
         },
         {
          "en": "Left 3 cm, the rest 2 cm.",
          "ar": "الشمال ٣ سم، والباقي ٢ سم."
         },
         {
          "en": "Tick Mirror margins for a two sided document.",
          "ar": "علّم على Mirror margins لمستند على وشين."
         },
         {
          "en": "The extra space is where the staples go.",
          "ar": "المساحة الزيادة هي مكان التدبيس."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "margin",
          "هامش"
         ],
         [
          "top",
          "أعلى"
         ],
         [
          "bottom",
          "أسفل"
         ],
         [
          "left",
          "شمال"
         ],
         [
          "right",
          "يمين"
         ],
         [
          "custom",
          "مخصص"
         ],
         [
          "binding",
          "تدبيس"
         ],
         [
          "mirror",
          "مرايا"
         ],
         [
          "edge",
          "حافة"
         ],
         [
          "printable area",
          "منطقة الطباعة"
         ],
         [
          "page setup",
          "إعداد الصفحة"
         ],
         [
          "narrow",
          "ضيق"
         ]
        ]
       },
       {
        "t": "note",
        "en": "A margin change applies to the whole document unless you put it in a section. If one page needs wide margins for a chart, insert section breaks before and after it, then change the margins inside that section only.",
        "ar": "تغيير الهامش بيسري على المستند كله إلا لو حطيته في قسم. لو صفحة محتاجة هوامش واسعة لرسمة، حط فاصل قسم قبلها وبعدها، وبعدها غيّر الهوامش جوّا القسم ده بس."
       },
       {
        "t": "p",
        "en": "The header and the footer live inside the top and bottom margins. So a header that looks squeezed is not a header problem: the top margin is too small for it, and the fix is one number in Page Setup, not a smaller font.",
        "ar": "الترويسة والتذييل عايشين جوّا الهامش العلوي والسفلي. فالترويسة اللي بتبان مضغوطة مش مشكلة ترويسة: الهامش العلوي صغير عليها، والحل رقم واحد في إعداد الصفحة، مش خط أصغر."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل الطباعة",
         "en": "Before printing"
        },
        "lines": [
         {
          "en": "Check the margins are at least 1.5 cm.",
          "ar": "اتأكد إن الهوامش ١.٥ سم على الأقل."
         },
         {
          "en": "Check the header is not touching the body text.",
          "ar": "اتأكد إن الترويسة مش لازقة في المتن."
         },
         {
          "en": "Print one page and look at the edges.",
          "ar": "اطبع صفحة وبص على الأطراف."
         },
         {
          "en": "If letters are cut, widen the margin, do not shrink the font.",
          "ar": "لو حروف اتقطعت، وسّع الهامش مش تصغّر الخط."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "خطاب رسمي إلى إدارة المركز",
         "en": "An official letter to the centre's management"
        },
        "q": {
         "ar": "ظبط هوامش الصفحة على المقاس العادي قبل الطباعة.",
         "en": "Set the page margins to the normal size before printing."
        },
        "need": {
         "margins": "normal"
        },
        "why": {
         "ar": "الهوامش من تبويب تخطيط، وNormal هو المقاس الرسمي.",
         "en": "Margins are on Layout, and Normal is the standard size."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الهامش بيتظبط من فين؟",
         "en": "Where are margins set?"
        },
        "opts": [
         "Layout ثم Margins",
         "Home ثم Font",
         "Insert ثم Table",
         "Review ثم Spelling"
        ],
        "a": 0,
        "why": {
         "ar": "Margins في تبويب Layout.",
         "en": "Margins is on Layout."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "ليه الهامش الضيق جدًا خطر؟",
         "en": "Why is a very narrow margin risky?"
        },
        "opts": [
         "الطابعة بتقطع الحروف عند الحافة",
         "بيكبر الملف",
         "بيغيّر الخط",
         "بيمنع الحفظ"
        ],
        "a": 0,
        "why": {
         "ar": "حافة الطابعة مش بتطبع.",
         "en": "The printer cannot print to the edge."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "مستند هيتدبس من الشمال، تعمل إيه؟",
         "en": "A document will be stapled on the left. What do you do?"
        },
        "opts": [
         "هامش شمال أوسع",
         "هامش يمين أوسع",
         "خط أصغر",
         "صفحة أفقية"
        ],
        "a": 0,
        "why": {
         "ar": "مساحة التدبيس في الشمال.",
         "en": "The stapling space is on the left."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الترويسة بتقعد جوّا الهامش ___.",
         "en": "Complete: The header sits inside the ___ margin."
        },
        "a": [
         "top",
         "العلوي"
        ],
        "why": {
         "ar": "الترويسة فوق في الهامش العلوي.",
         "en": "The header lives in the top margin."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: مستند على وشين بياخد خيار Mirror ___.",
         "en": "Complete: A two sided document uses Mirror ___."
        },
        "a": [
         "margins"
        ],
        "why": {
         "ar": "Mirror margins.",
         "en": "Mirror margins."
        }
       }
      ]
     },
     {
      "id": "w35",
      "mins": 14,
      "title": {
       "ar": "حجم الصفحة واتجاهها",
       "en": "Page size and orientation"
      },
      "goal": {
       "ar": "تحوّل الصفحة أفقية لجزء من المستند بس، وتفهم A4 وA5 ومتى تستخدم كل واحد.",
       "en": "Turn part of a document landscape, and understand A4, A5 and when each is used."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Orientation is which way the paper lies: portrait is upright, landscape is on its side. It is on Layout, next to Margins, and it changes the whole document unless you have put a section break. Landscape is for wide tables, certificates and anything with many columns.",
        "ar": "الاتجاه هو الورقة نايمة إزاي: طولي واقف، وأفقي على جنبه. وهو في Layout جنب Margins، وبيغيّر المستند كله إلا لو حاطط فاصل قسم. والأفقي للجداول العريضة والشهادات وأي حاجة فيها أعمدة كتير."
       },
       {
        "t": "p",
        "en": "Size is A4, A5, Letter and the rest. Egypt uses A4 for everything official, and A5 for small booklets and certificates. Letter is American and it is two centimetres shorter, so a document made for Letter prints with an extra white strip at the bottom on an A4 printer.",
        "ar": "الحجم هو A4 وA5 وLetter والباقي. ومصر بتستخدم A4 في كل الرسمي، وA5 للكتيبات الصغيرة والشهادات. وLetter أمريكي وأقصر بحوالي اتنين سنتيمتر، فالمستند اللي اتعمل على Letter بيطبع بشرايط بيضا زيادة تحت في طابعة A4."
       },
       {
        "t": "tbl",
        "head": [
         "Setting",
         "Value",
         "Where"
        ],
        "rows": [
         [
          "Orientation",
          "Portrait / Landscape",
          "Layout, Orientation"
         ],
         [
          "Size",
          "A4 21 x 29.7 cm",
          "Layout, Size"
         ],
         [
          "Apply to",
          "Whole document / This section",
          "Page Setup dialog"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "صفحة أفقية في وسط تقرير",
         "en": "A landscape page inside a report"
        },
        "lines": [
         {
          "en": "Put the cursor before the wide table.",
          "ar": "حط المؤشر قبل الجدول العريض."
         },
         {
          "en": "Layout, Breaks, Next Page section break.",
          "ar": "Layout، Breaks، Next Page section break."
         },
         {
          "en": "On the new page set Orientation to Landscape.",
          "ar": "في الصفحة الجديدة خلي الاتجاه Landscape."
         },
         {
          "en": "After the table, another section break, back to Portrait.",
          "ar": "بعد الجدول، فاصل قسم تاني، وارجع Portrait."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "orientation",
          "اتجاه الصفحة"
         ],
         [
          "portrait",
          "طولي"
         ],
         [
          "landscape",
          "أفقي"
         ],
         [
          "page size",
          "حجم الصفحة"
         ],
         [
          "section",
          "قسم"
         ],
         [
          "section break",
          "فاصل قسم"
         ],
         [
          "A4",
          "مقاس A4"
         ],
         [
          "A5",
          "مقاس A5"
         ],
         [
          "booklet",
          "كتيب"
         ],
         [
          "certificate",
          "شهادة"
         ],
         [
          "width",
          "عرض"
         ],
         [
          "apply to",
          "يطبق على"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Changing orientation without a section break turns every page on its side, including the letter that was meant to be upright. The section break is what makes one page different from its neighbours, and it is the same tool that lets one page have different margins.",
        "ar": "تغيير الاتجاه من غير فاصل قسم بيقلب كل الصفحات، حتى الخطاب اللي المفروض يفضل طولي. وفاصل القسم هو اللي بيخلي صفحة مختلفة عن اللي حواليها، وهو نفس الأداة اللي بتسمح لصفحة بهوامش مختلفة."
       },
       {
        "t": "p",
        "en": "A certificate is usually A4 landscape or A5 landscape. Set the size and the orientation before you design anything: designing on portrait and turning it later moves every box and every line you placed, and you will place them again.",
        "ar": "الشهادة غالبًا A4 أفقي أو A5 أفقي. ظبط الحجم والاتجاه قبل ما تصمم أي حاجة: التصميم على طولي وقلبه بعدين بيحرك كل مربع وكل خط حطيته، وهتحطهم تاني."
       },
       {
        "t": "ex",
        "title": {
         "ar": "أي مقاس",
         "en": "Which size"
        },
        "lines": [
         {
          "en": "Official letter: A4 portrait.",
          "ar": "خطاب رسمي: A4 طولي."
         },
         {
          "en": "Attendance sheet with 31 columns: A4 landscape.",
          "ar": "كشف حضور بـ ٣١ عمود: A4 أفقي."
         },
         {
          "en": "Certificate: A4 landscape.",
          "ar": "شهادة: A4 أفقي."
         },
         {
          "en": "Small booklet: A5 portrait.",
          "ar": "كتيب صغير: A5 طولي."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "جدول الحضور الشهري",
         "en": "The monthly attendance table"
        },
        "q": {
         "ar": "حوّل الصفحة لأفقي عشان الجدول العريض يدخل.",
         "en": "Turn the page to landscape so the wide table fits."
        },
        "need": {
         "orientation": "landscape"
        },
        "why": {
         "ar": "اتجاه الصفحة من تبويب تخطيط، والأفقي بياخد أعمدة أكتر.",
         "en": "Orientation is on Layout, and landscape takes more columns."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز صفحة واحدة بس أفقية في وسط التقرير:",
         "en": "You want only one landscape page inside the report:"
        },
        "opts": [
         "فاصل قسم قبلها وبعدها",
         "تغيّر الاتجاه للمستند كله",
         "تكبر الخط",
         "تحفظ باسم جديد"
        ],
        "a": 0,
        "why": {
         "ar": "فاصل القسم بيعزل الصفحة.",
         "en": "A section break isolates the page."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "مقاس الورق الرسمي في مصر:",
         "en": "The official paper size in Egypt:"
        },
        "opts": [
         "A4",
         "Letter",
         "Legal",
         "A3"
        ],
        "a": 0,
        "why": {
         "ar": "A4 هو الرسمي.",
         "en": "A4 is the standard."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "لو المستند اتعمل Letter واتطبع على A4:",
         "en": "A Letter document printed on A4:"
        },
        "opts": [
         "بيطلع بشرايط بيضا زيادة تحت",
         "مش بيتطبع",
         "بيتقطع",
         "بيتصغّر تلقائي"
        ],
        "a": 0,
        "why": {
         "ar": "Letter أقصر، فبيسيب فراغ.",
         "en": "Letter is shorter, so it leaves a gap."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الصفحة الواقفة اسمها Portrait، والنائمة اسمها ___.",
         "en": "Complete: An upright page is portrait, a sideways one is ___."
        },
        "a": [
         "landscape"
        ],
        "why": {
         "ar": "landscape = أفقي.",
         "en": "landscape."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: عشان صفحة تختلف عن اللي حواليها، بنستخدم فاصل ___.",
         "en": "Complete: To make a page differ from its neighbours, use a ___ break."
        },
        "a": [
         "section",
         "قسم"
        ],
        "why": {
         "ar": "فاصل القسم بيعزل الإعدادات.",
         "en": "A section break isolates the settings."
        }
       }
      ]
     },
     {
      "id": "w36",
      "mins": 14,
      "title": {
       "ar": "فواصل الصفحات والأقسام",
       "en": "Page breaks and section breaks"
      },
      "goal": {
       "ar": "تتحكم في بداية الصفحات، وتفرّق بين فاصل الصفحة وفاصل القسم.",
       "en": "Control where pages begin, and tell a page break from a section break."
      },
      "blocks": [
       {
        "t": "p",
        "en": "A page break ends the page here and starts the next one. A section break does that and also cuts the document into parts that can have different margins, orientation, headers or page numbering. Ctrl+Enter is the fast page break, and it is used constantly.",
        "ar": "فاصل الصفحة بيقفل الصفحة هنا ويبدأ اللي بعدها. وفاصل القسم بيعمل كده وكمان بيقطع المستند لأجزاء تقدر يكون ليها هوامش أو اتجاه أو ترويسة أو ترقيم مختلف. وCtrl+Enter هو الفاصل السريع، وبيتستخدم كل شوية."
       },
       {
        "t": "p",
        "en": "Never reach a new page by pressing Enter until the text falls over. The moment somebody adds a sentence, the page fills and the heading moves down on its own, and the whole document shifts. A page break stays where you put it.",
        "ar": "متوصلش لصفحة جديدة بدوس Enter لحد ما النص يقع. أول ما حد يضيف جملة، الصفحة تتملا والعنوان ينزل لوحده، والمستند كله يتزحزح. أما فاصل الصفحة بيفضل مكانه."
       },
       {
        "t": "tbl",
        "head": [
         "Break",
         "Shortcut",
         "Effect"
        ],
        "rows": [
         [
          "Page break",
          "Ctrl+Enter",
          "next page, same settings"
         ],
         [
          "Section break, next page",
          "Layout, Breaks",
          "next page, new settings allowed"
         ],
         [
          "Line break",
          "Shift+Enter",
          "new line, same paragraph"
         ],
         [
          "Column break",
          "Layout, Breaks",
          "next column"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "تقرير بأقسام",
         "en": "A report in sections"
        },
        "lines": [
         {
          "en": "Cover page, then a section break.",
          "ar": "صفحة الغلاف، وبعدها فاصل قسم."
         },
         {
          "en": "Contents page, then a section break.",
          "ar": "صفحة المحتويات، وبعدها فاصل قسم."
         },
         {
          "en": "The body starts at page 1 again.",
          "ar": "المتن يبدأ من صفحة ١ تاني."
         },
         {
          "en": "Each section can number its own pages.",
          "ar": "كل قسم يقدر يرقّم صفحاته لوحده."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "page break",
          "فاصل صفحة"
         ],
         [
          "section break",
          "فاصل قسم"
         ],
         [
          "next page",
          "الصفحة التالية"
         ],
         [
          "continuous",
          "مستمر"
         ],
         [
          "column break",
          "فاصل عمود"
         ],
         [
          "line break",
          "فاصل سطر"
         ],
         [
          "numbering",
          "ترقيم"
         ],
         [
          "restart",
          "يبدأ من جديد"
         ],
         [
          "layout",
          "تخطيط"
         ],
         [
          "insert",
          "إدراج"
         ],
         [
          "shift",
          "إزاحة"
         ],
         [
          "section",
          "قسم"
         ]
        ]
       },
       {
        "t": "note",
        "en": "To see your breaks, press Ctrl+Shift+8, which shows the paragraph marks and the break lines. A document that suddenly has three blank pages usually has three page breaks left behind after somebody deleted the text around them.",
        "ar": "عشان تشوف الفواصل، دوس Ctrl+Shift+8، وده بيوري علامات الفقرات وخطوط الفواصل. والمستند اللي بيبقى فيه تلات صفحات فاضية فجأة غالبًا فيه تلات فواصل سايبين بعد ما حد مسح النص اللي حواليها."
       },
       {
        "t": "p",
        "en": "A section break also carries the headers. So if page five suddenly has no header, its section is linked to a different one, or its header was unlinked and left empty. Look at the header and check the Link to Previous button before rebuilding it.",
        "ar": "فاصل القسم بيحمل الترويسات كمان. فلو صفحة خمسة فجأة بقت من غير ترويسة، فقسمها مربوط بقسم تاني أو ترويستها اتفصلت وفضلت فاضية. بص على الترويسة واتأكد من زرار Link to Previous قبل ما تعيد بناءها."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل التسليم",
         "en": "Before handing over"
        },
        "lines": [
         {
          "en": "Show the breaks with Ctrl+Shift+8.",
          "ar": "شوف الفواصل بـ Ctrl+Shift+8."
         },
         {
          "en": "Delete the breaks nobody needs.",
          "ar": "امسح الفواصل اللي محدش محتاجها."
         },
         {
          "en": "Check no page is blank by accident.",
          "ar": "اتأكد إن مفيش صفحة فاضية بالغلط."
         },
         {
          "en": "Check the headings start at the top of their pages.",
          "ar": "اتأكد إن العناوين بتبدأ في أول صفحاتها."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "أسرع طريقة تبدأ صفحة جديدة:",
         "en": "The fastest way to start a new page:"
        },
        "opts": [
         "Ctrl+Enter",
         "Enter مرات",
         "مسافات",
         "Tab"
        ],
        "a": 0,
        "why": {
         "ar": "Ctrl+Enter فاصل صفحة.",
         "en": "Ctrl+Enter is a page break."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "إيه اللي فاصل القسم بيعمله زيادة عن فاصل الصفحة؟",
         "en": "What does a section break do that a page break does not?"
        },
        "opts": [
         "بيسمح بإعدادات مختلفة للقسم",
         "بيغيّر الخط",
         "بيحفظ الملف",
         "بيطبع"
        ],
        "a": 0,
        "why": {
         "ar": "القسم بيقدر ياخد هوامش واتجاه وترقيم مختلف.",
         "en": "A section can carry its own margins, orientation and numbering."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "مستند فيه تلات صفحات فاضية، السبب غالبًا:",
         "en": "A document has three blank pages. The usual cause:"
        },
        "opts": [
         "فواصل صفحة سايبة",
         "الملف تلف",
         "الخط كبير",
         "الطباعة غلط"
        ],
        "a": 0,
        "why": {
         "ar": "فواصل منسية بتعمل صفحات فاضية.",
         "en": "Forgotten breaks make blank pages."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "إزاي تشوف الفواصل في المستند؟",
         "en": "How do you see the breaks?"
        },
        "opts": [
         "Ctrl+Shift+8",
         "Ctrl+S",
         "Ctrl+P",
         "Ctrl+A"
        ],
        "a": 0,
        "why": {
         "ar": "Ctrl+Shift+8 بيوري علامات التنسيق.",
         "en": "Ctrl+Shift+8 shows the formatting marks."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: كسر السطر من غير فقرة جديدة بـ ___.",
         "en": "Complete: A line break without a new paragraph is ___."
        },
        "a": [
         "Shift+Enter"
        ],
        "why": {
         "ar": "Shift+Enter بيكسر السطر بس.",
         "en": "Shift+Enter breaks the line only."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: زرار ربط الترويسة بالقسم اللي قبلها اسمه Link to ___.",
         "en": "Complete: The button that links a header to the previous section is Link to ___."
        },
        "a": [
         "Previous"
        ],
        "why": {
         "ar": "Link to Previous.",
         "en": "Link to Previous."
        }
       }
      ]
     },
     {
      "id": "w37",
      "mins": 14,
      "title": {
       "ar": "أرقام الصفحات والتذييل",
       "en": "Page numbers and the footer"
      },
      "goal": {
       "ar": "تحط أرقام صفحات في التذييل، وتبدأ الترقيم من صفحة معينة، وتخفي الرقم من الغلاف.",
       "en": "Put page numbers in the footer, start numbering at a chosen page, and keep the number off the cover."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Page numbers are on Insert, then Page Number, and the menu asks two questions: where on the page, and how it looks. The usual answer is Bottom of Page, then Plain Number 2, which centres it. Word puts the number in the footer, so it repeats on every page.",
        "ar": "أرقام الصفحات في Insert وبعدها Page Number، والقايمة بتسأل سؤالين: فين في الصفحة، وشكله إيه. والإجابة المعتادة Bottom of Page وبعدها Plain Number 2، وده بيوسّطه. ووورد بيحط الرقم في التذييل، فبيتكرر في كل صفحة."
       },
       {
        "t": "p",
        "en": "A cover page should not carry a number, and the contents page should not be page one of the body. That needs a section break after the cover, then Format Page Numbers with Start at 1 inside the body section, and Different First Page on the cover.",
        "ar": "الغلاف مش المفروض ياخد رقم، وصفحة المحتويات مش المفروض تبقى صفحة واحد من المتن. وده محتاج فاصل قسم بعد الغلاف، وبعدها Format Page Numbers وStart at 1 جوّا قسم المتن، وDifferent First Page على الغلاف."
       },
       {
        "t": "tbl",
        "head": [
         "Want",
         "Do"
        ],
        "rows": [
         [
          "a number at the bottom centre",
          "Insert, Page Number, Bottom of Page, Plain Number 2"
         ],
         [
          "no number on the cover",
          "Different First Page"
         ],
         [
          "the body to start at 1",
          "Format Page Numbers, Start at 1"
         ],
         [
          "page 1 of 10",
          "Page Number, Format, include Page X of Y"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "تقرير بغلاف",
         "en": "A report with a cover"
        },
        "lines": [
         {
          "en": "Cover page, then a section break.",
          "ar": "صفحة غلاف، وبعدها فاصل قسم."
         },
         {
          "en": "On the cover: Different First Page, no number.",
          "ar": "على الغلاف: Different First Page، ومن غير رقم."
         },
         {
          "en": "In the body: Page Number, bottom centre.",
          "ar": "في المتن: Page Number في وسط تحت."
         },
         {
          "en": "Format Page Numbers, Start at 1.",
          "ar": "Format Page Numbers، Start at 1."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "page number",
          "رقم الصفحة"
         ],
         [
          "footer",
          "تذييل"
         ],
         [
          "header",
          "ترويسة"
         ],
         [
          "cover",
          "غلاف"
         ],
         [
          "format",
          "تنسيق"
         ],
         [
          "start at",
          "يبدأ من"
         ],
         [
          "centre",
          "توسيط"
         ],
         [
          "link to previous",
          "ربط بالسابق"
         ],
         [
          "numbering",
          "ترقيم"
         ],
         [
          "section",
          "قسم"
         ],
         [
          "bottom",
          "أسفل"
         ],
         [
          "total pages",
          "إجمالي الصفحات"
         ]
        ]
       },
       {
        "t": "note",
        "en": "If the number appears twice, or moves when you edit page two, there are two numbers: one in the footer and one typed by hand. Search the footer, delete the typed one, and keep the field, because the field counts itself again when pages are added.",
        "ar": "لو الرقم ظهر مرتين، أو بيتحرك لما تعدل صفحة اتنين، ففيه رقمين: واحد في التذييل وواحد مكتوب بالإيد. دوّر في التذييل، امسح المكتوب، وسيب الحقل، لأن الحقل بيعيد العد لوحده لما صفحات تتضاف."
       },
       {
        "t": "p",
        "en": "The footer also carries the document's identity: the centre's name on one side and the page number on the other, with a thin line above. A report with a footer looks finished, and a report without one loses its loose pages the first time it is photocopied.",
        "ar": "التذييل بيحمل هوية المستند كمان: اسم المركز في ناحية ورقم الصفحة في الناحية التانية، وخط رفيع فوقهم. والتقرير اللي فيه تذييل بيبان جاهز، واللي من غيره بتضيع صفحاته أول ما يتصور."
       },
       {
        "t": "ex",
        "title": {
         "ar": "تذييل مفيد",
         "en": "A useful footer"
        },
        "lines": [
         {
          "en": "Left: مركز الحياة للتدريب.",
          "ar": "شمال: مركز الحياة للتدريب."
         },
         {
          "en": "Centre: page number.",
          "ar": "النص: رقم الصفحة."
         },
         {
          "en": "Right: تاريخ التقرير.",
          "ar": "يمين: تاريخ التقرير."
         },
         {
          "en": "A thin line above the footer separates it from the text.",
          "ar": "خط رفيع فوق التذييل بيفصله عن النص."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "رقم الصفحة بيتحط فين؟",
         "en": "Where does the page number go?"
        },
        "opts": [
         "التذييل",
         "الترويسة",
         "نص المتن",
         "الهامش"
        ],
        "a": 0,
        "why": {
         "ar": "وورد بيحطه في التذييل.",
         "en": "Word puts it in the footer."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز الغلاف من غير رقم:",
         "en": "You want no number on the cover:"
        },
        "opts": [
         "Different First Page",
         "Start at 1",
         "Link to Previous",
         "Repeat Header Rows"
        ],
        "a": 0,
        "why": {
         "ar": "Different First Page بيفصل أول صفحة.",
         "en": "Different First Page separates page one."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز المتن يبدأ من صفحة ١ بعد الغلاف والمحتويات:",
         "en": "You want the body to start at page 1 after the cover and contents:"
        },
        "opts": [
         "Format Page Numbers ثم Start at 1",
         "تكتب 1 بإيدك",
         "تحذف الغلاف",
         "تغيّر الخط"
        ],
        "a": 0,
        "why": {
         "ar": "Start at 1 بيبدأ العد من جديد.",
         "en": "Start at 1 restarts the count."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الرقم بيتكرر مرتين، ليه؟",
         "en": "The number appears twice. Why?"
        },
        "opts": [
         "واحد حقل وواحد مكتوب بالإيد",
         "الطابعة غلط",
         "الملف تلف",
         "الخط مكرر"
        ],
        "a": 0,
        "why": {
         "ar": "الحقل والمكتوب بيتجمعوا.",
         "en": "A field and a typed number together."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: رقم الصفحة بيتحط من تبويب Insert ثم Page ___.",
         "en": "Complete: Page numbers come from Insert, then Page ___."
        },
        "a": [
         "Number"
        ],
        "why": {
         "ar": "Page Number.",
         "en": "Page Number."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: التذييل بيتظبط زي الترويسة من نفس ___.",
         "en": "Complete: The footer is set the same way as the header, from the same ___."
        },
        "a": [
         "area",
         "منطقة"
        ],
        "why": {
         "ar": "نفس منطقة الترويسة والتذييل.",
         "en": "The same header and footer area."
        }
       }
      ]
     },
     {
      "id": "w38",
      "mins": 14,
      "title": {
       "ar": "معاينة الطباعة وإعداداتها",
       "en": "Print preview and print settings"
      },
      "goal": {
       "ar": "تطبع المستند صح: الصفحات اللي محتاجها، على وشين، وبعدد نسخ، من غير ورق ضايع.",
       "en": "Print the right pages, double sided, in the right number of copies, without wasting paper."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Ctrl+P opens the print screen, and it opens with a preview, which is the point: look before you print. On the right you see the page as it will come out. If a table is cut, or the last page has two lines on it, you fix it now and not after twenty copies.",
        "ar": "Ctrl+P بتفتح شاشة الطباعة، وبتفتح بمعاينة، وده المقصود: بص قبل ما تطبع. على اليمين بتشوف الصفحة زي ما هتطلع. ولو جدول اتقطع، أو آخر صفحة فيها سطرين، تصلحها دلوقتي مش بعد عشرين نسخة."
       },
       {
        "t": "p",
        "en": "The settings that matter are Pages, Print One Sided or Print on Both Sides, Collated, and Copies. Pages takes 1-3 for a range, or 1,4,7 for separate pages. Collated keeps each copy in order; uncollated prints all the page ones, then all the page twos.",
        "ar": "الإعدادات المهمة هي Pages، وPrint One Sided أو Print on Both Sides، وCollated، وCopies. وPages بتاخد 1-3 لمجموعة، أو 1,4,7 لصفحات منفصلة. وCollated بيخلي كل نسخة مرتبة؛ ومن غيره بيطبع كل صفحات واحد وبعدها كل صفحات اتنين."
       },
       {
        "t": "tbl",
        "head": [
         "Setting",
         "Use it for"
        ],
        "rows": [
         [
          "Pages 1-3",
          "the first three pages"
         ],
         [
          "Pages 1,4",
          "the cover and one page only"
         ],
         [
          "Print on Both Sides",
          "a report that will be stapled"
         ],
         [
          "Collated",
          "several complete copies"
         ],
         [
          "Print Current Page",
          "one page you are checking"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "نسخ لاجتماع",
         "en": "Copies for a meeting"
        },
        "lines": [
         {
          "en": "Ctrl+P, look at the preview.",
          "ar": "Ctrl+P، وبص على المعاينة."
         },
         {
          "en": "Print on Both Sides, flip on long edge.",
          "ar": "Print on Both Sides، واقلب على الحرف الطويل."
         },
         {
          "en": "Copies: 12, Collated.",
          "ar": "Copies: 12، وCollated."
         },
         {
          "en": "Print one copy first, check it, then the rest.",
          "ar": "اطبع نسخة واحدة الأول، راجعها، وبعدها الباقي."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "print",
          "طباعة"
         ],
         [
          "preview",
          "معاينة"
         ],
         [
          "copies",
          "نسخ"
         ],
         [
          "pages",
          "صفحات"
         ],
         [
          "collate",
          "يرتب النسخ"
         ],
         [
          "double sided",
          "على وشين"
         ],
         [
          "printer",
          "طابعة"
         ],
         [
          "paper size",
          "مقاس الورق"
         ],
         [
          "current page",
          "الصفحة الحالية"
         ],
         [
          "range",
          "نطاق"
         ],
         [
          "landscape",
          "أفقي"
         ],
         [
          "ink",
          "حبر"
         ]
        ]
       },
       {
        "t": "note",
        "en": "A4 and Letter are different lengths, and a printer set to Letter will scale an A4 document down by a few percent without asking. Check Paper Size in the print screen when the margins look wrong on paper but right on the screen.",
        "ar": "A4 وLetter أطوال مختلفة، والطابعة المظبوطة على Letter هتصغّر مستند A4 بنسبة بسيطة من غير ما تسأل. راجع Paper Size في شاشة الطباعة لما الهوامش تبان غلط على الورق وصح على الشاشة."
       },
       {
        "t": "p",
        "en": "Print a test copy of page one before any big job. Ten seconds of looking saves a hundred sheets, and it catches the two things that go wrong most: a font the printer does not have, and a table that crosses the page edge.",
        "ar": "اطبع نسخة تجربة من صفحة واحد قبل أي شغل كبير. عشر ثواني نظر بيوفروا مية ورقة، وبيلمّوا أشهر حاجتين بيغلطوا: خط مش موجود في الطابعة، وجدول بيعدي حافة الصفحة."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل ما تدوس طباعة",
         "en": "Before pressing print"
        },
        "lines": [
         {
          "en": "Is the page count what you expect?",
          "ar": "عدد الصفحات زي ما تتوقع؟"
         },
         {
          "en": "Is the last page almost empty? Fix it first.",
          "ar": "آخر صفحة فاضية تقريبًا؟ صلحها الأول."
         },
         {
          "en": "Is the paper size A4?",
          "ar": "مقاس الورق A4؟"
         },
         {
          "en": "Is it one sided or two?",
          "ar": "وش واحد ولا وشين؟"
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "Ctrl+P بتفتح إيه؟",
         "en": "What does Ctrl+P open?"
        },
        "opts": [
         "شاشة الطباعة بمعاينة",
         "البحث",
         "الحفظ",
         "التنسيق"
        ],
        "a": 0,
        "why": {
         "ar": "Ctrl+P للطباعة ومعاينتها.",
         "en": "Ctrl+P is print with a preview."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز تطبع الصفحات ١ و٤ بس:",
         "en": "You want only pages 1 and 4:"
        },
        "opts": [
         "Pages: 1,4",
         "Pages: 1-4",
         "Pages: 1",
         "Pages: 4"
        ],
        "a": 0,
        "why": {
         "ar": "الفاصلة بتفصل الصفحات.",
         "en": "A comma separates pages."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز ١٢ نسخة مرتبة كل واحدة لوحدها:",
         "en": "You want 12 copies, each in order:"
        },
        "opts": [
         "Collated",
         "Uncollated",
         "Print current page",
         "One sided"
        ],
        "a": 0,
        "why": {
         "ar": "Collated بيرتب كل نسخة.",
         "en": "Collated keeps each copy in order."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الهوامش على الورق غلط وعلى الشاشة صح، راجع إيه؟",
         "en": "Margins are wrong on paper and right on screen. Check what?"
        },
        "opts": [
         "مقاس الورق في الطابعة",
         "الخط",
         "الفهرس",
         "التذييل"
        ],
        "a": 0,
        "why": {
         "ar": "اختلاف A4 وLetter بيغيّر المقاس.",
         "en": "A4 and Letter scale differently."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: معاينة الطباعة بتوريك الصفحة زي ما هتطلع على ___.",
         "en": "Complete: The preview shows the page as it will look on ___."
        },
        "a": [
         "paper",
         "الورق"
        ],
        "why": {
         "ar": "المعاينة بتحاكي الورق.",
         "en": "The preview imitates paper."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الطباعة على وشين اسمها Print on Both ___.",
         "en": "Complete: Two sided printing is Print on Both ___."
        },
        "a": [
         "Sides"
        ],
        "why": {
         "ar": "Both Sides.",
         "en": "Both Sides."
        }
       }
      ]
     },
     {
      "id": "w39",
      "mins": 14,
      "title": {
       "ar": "تصدير PDF وإرسال الملف",
       "en": "Exporting to PDF and sending the file"
      },
      "goal": {
       "ar": "تصدّر المستند PDF عشان شكله ميتغيرش عند حد تاني، وتعرف امتى تبعت docx وامتى PDF.",
       "en": "Export a PDF so the layout cannot move on another machine, and know when to send docx and when PDF."
      },
      "blocks": [
       {
        "t": "p",
        "en": "A PDF keeps the layout exactly as you made it: fonts, margins, tables and page breaks. A docx opens in whatever Word the reader has, and their machine may not have your Arabic font, so the lines move and the table splits. File, then Export, then Create PDF/XPS.",
        "ar": "الـ PDF بيحافظ على الشكل زي ما عملته بالظبط: الخطوط والهوامش والجداول وفواصل الصفحات. والـ docx بيفتح على أي وورد عند القارئ، وجهازه ممكن ميكونش فيه خطك العربي، فالسطور تتحرك والجدول يتقسم. File، وبعدها Export، وبعدها Create PDF/XPS."
       },
       {
        "t": "p",
        "en": "Send a PDF when the document is finished and nobody should edit it: a certificate, a letter, an invoice, a final report. Send a docx when the other person must edit it, and send both when you want them to see it as you made it and still be able to change it.",
        "ar": "ابعت PDF لما المستند يبقى خلص ومحدش المفروض يعدله: شهادة، خطاب، فاتورة، تقرير نهائي. وابعت docx لما الطرف التاني لازم يعدل. وابعت الاتنين لما عايزه يشوفه زي ما عملته ويقدر يغيّره كمان."
       },
       {
        "t": "tbl",
        "head": [
         "Format",
         "Good for",
         "Risk"
        ],
        "rows": [
         [
          "PDF",
          "final documents, printing",
          "hard to edit"
         ],
         [
          "docx",
          "documents others must edit",
          "layout may move"
         ],
         [
          "PDF with password",
          "a document with private data",
          "the reader needs the password"
         ],
         [
          "print to PDF",
          "any program that can print",
          "loses links sometimes"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "تصدير",
         "en": "Exporting"
        },
        "lines": [
         {
          "en": "File, Export, Create PDF/XPS.",
          "ar": "File، Export، Create PDF/XPS."
         },
         {
          "en": "Choose the folder, keep the same name.",
          "ar": "اختار الفولدر، وخلي نفس الاسم."
         },
         {
          "en": "Tick Document, not Document with markup.",
          "ar": "علّم على Document مش Document with markup."
         },
         {
          "en": "Open the PDF and check page one and the last page.",
          "ar": "افتح الـ PDF واتأكد من صفحة واحد وآخر صفحة."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "export",
          "تصدير"
         ],
         [
          "PDF",
          "صيغة PDF"
         ],
         [
          "font",
          "خط"
         ],
         [
          "layout",
          "تخطيط"
         ],
         [
          "embed",
          "تضمين"
         ],
         [
          "password",
          "كلمة سر"
         ],
         [
          "compress",
          "ضغط"
         ],
         [
          "attach",
          "يرفق"
         ],
         [
          "print to PDF",
          "طباعة إلى PDF"
         ],
         [
          "version",
          "إصدار"
         ],
         [
          "compatible",
          "متوافق"
         ],
         [
          "final",
          "نهائي"
         ]
        ]
       },
       {
        "t": "note",
        "en": "A PDF is not a security lock. Text can be copied out of most PDFs, and a picture of a document can be photographed. For a document with private data, a password on the PDF is the minimum, and sending it through a link rather than as an attachment is better.",
        "ar": "الـ PDF مش قفل أمان. النص بيتنسخ من معظم الـ PDF، وصورة المستند ممكن تتصور. ولمستند فيه بيانات خاصة، كلمة سر على الـ PDF هي الحد الأدنى، وإرساله بلينك أحسن من إرفاقه."
       },
       {
        "t": "p",
        "en": "Before sending, rename the file properly and check its size. An email with a 20 MB attachment may not arrive at all, and a PDF with twenty photos can reach that easily. Compress the pictures first, or send a link to the file.",
        "ar": "قبل الإرسال، سمّي الملف صح واتأكد من حجمه. إيميل بمرفق ٢٠ ميجا ممكن ميوصلش أصلًا، وPDF فيه عشرين صورة بيوصل لكده بسهولة. اضغط الصور الأول، أو ابعت لينك للملف."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل ما تبعت",
         "en": "Before you send"
        },
        "lines": [
         {
          "en": "Name: 2026-01-تقرير-يناير.pdf",
          "ar": "الاسم: 2026-01-تقرير-يناير.pdf"
         },
         {
          "en": "Size under 10 MB.",
          "ar": "الحجم أقل من ١٠ ميجا."
         },
         {
          "en": "Open it once on another device if you can.",
          "ar": "افتحه مرة على جهاز تاني لو تقدر."
         },
         {
          "en": "Say in the email what the file is and what you need.",
          "ar": "قول في الإيميل الملف إيه وانت عايز إيه."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "امتى تبعت PDF؟",
         "en": "When do you send a PDF?"
        },
        "opts": [
         "لما المستند يبقى نهائي ومحدش هيعدله",
         "لما حد هيعدل فيه",
         "لما تحب تغيّر الخط",
         "لما الملف صغير"
        ],
        "a": 0,
        "why": {
         "ar": "PDF للنهائي.",
         "en": "PDF is for final documents."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "ليه المستند بيتحرك عند حد تاني في docx؟",
         "en": "Why does a docx move on someone else's machine?"
        },
        "opts": [
         "ممكن يكون الخط مش موجود عنده",
         "الملف بيصغر",
         "الطباعة بتغيّره",
         "الفهرس بيتحذف"
        ],
        "a": 0,
        "why": {
         "ar": "غياب الخط بيغيّر عرض السطور.",
         "en": "A missing font changes line widths."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "التصدير لـ PDF من فين؟",
         "en": "Where is PDF export?"
        },
        "opts": [
         "File ثم Export",
         "Insert ثم Picture",
         "Review ثم Comment",
         "View ثم Zoom"
        ],
        "a": 0,
        "why": {
         "ar": "File ثم Export.",
         "en": "File, then Export."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "ملف ٢٠ ميجا في إيميل، المشكلة:",
         "en": "A 20 MB attachment in an email. The problem:"
        },
        "opts": [
         "ممكن ميوصلش أصلًا",
         "بيبطأ الطباعة",
         "بيغيّر الخط",
         "بيمسح النص"
        ],
        "a": 0,
        "why": {
         "ar": "حدود حجم المرفقات بتمنع الوصول.",
         "en": "Attachment limits stop it arriving."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: المستند اللي محتاج تعديل بيتبعت بصيغة ___.",
         "en": "Complete: A document that must be edited is sent as ___."
        },
        "a": [
         "docx",
         "Word"
        ],
        "why": {
         "ar": "docx للتحرير.",
         "en": "docx is the editable format."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: قبل الإرسال اتأكد من ___ الملف.",
         "en": "Complete: Before sending, check the file's ___."
        },
        "a": [
         "حجم",
         "size"
        ],
        "why": {
         "ar": "الحجم بيمنع وصول المرفق.",
         "en": "Size decides whether it arrives."
        }
       }
      ]
     }
    ]
   },
   {
    "id": "w-u9",
    "title": {
     "ar": "الوحدة 9 — المراجع والفهرس",
     "en": "Unit 9 — References and contents"
    },
    "lessons": [
     {
      "id": "w40",
      "mins": 15,
      "title": {
       "ar": "مستند طويل: العناوين المستوية",
       "en": "A long document: heading levels"
      },
      "goal": {
       "ar": "تبني هيكل مستند طويل بعناوين مستوية، عشان الفهرس والتنقل يشتغلوا.",
       "en": "Build a long document with heading levels so the contents page and navigation work."
      },
      "blocks": [
       {
        "t": "p",
        "en": "A long document has a shape: a title, main sections, and subsections inside them. In Word that shape is built with Heading 1, Heading 2 and Heading 3, not with bold text at three sizes. The styles carry the level, and everything else in this unit reads the level.",
        "ar": "المستند الطويل ليه هيكل: عنوان، وأقسام رئيسية، وأقسام فرعية جوّاها. وفي وورد الهيكل ده بيتبني بـ Heading 1 وHeading 2 وHeading 3، مش بنص غامق بتلات أحجام. والأنماط هي اللي بتحمل المستوى، وكل حاجة تانية في الوحدة دي بتقرا المستوى."
       },
       {
        "t": "p",
        "en": "The rule that keeps a report readable is to skip no level: a Heading 3 must sit inside a Heading 2, and a Heading 2 inside a Heading 1. A document that jumps from 1 to 3 produces a contents page with a section floating in the wrong place, and a reader who cannot tell where they are.",
        "ar": "القاعدة اللي بتخلي التقرير مقروء إنك متسيبش مستوى: Heading 3 لازم يكون جوّا Heading 2، وHeading 2 جوّا Heading 1. والمستند اللي بينط من ١ لـ ٣ بيطلع فهرس قسم فيه معلق في مكان غلط، وقارئ مش عارف هو فين."
       },
       {
        "t": "tbl",
        "head": [
         "Level",
         "Use it for",
         "Appears in the contents?"
        ],
        "rows": [
         [
          "Title",
          "the document's name, once",
          "no"
         ],
         [
          "Heading 1",
          "a main section",
          "yes"
         ],
         [
          "Heading 2",
          "a subsection",
          "yes"
         ],
         [
          "Heading 3",
          "a detail inside a subsection",
          "only if you ask"
         ],
         [
          "Normal",
          "body text",
          "no"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "هيكل تقرير",
         "en": "A report's shape"
        },
        "lines": [
         {
          "en": "Title: تقرير نشاط المركز - يناير 2026",
          "ar": "Title: تقرير نشاط المركز - يناير 2026"
         },
         {
          "en": "Heading 1: أولًا: التدريب",
          "ar": "Heading 1: أولًا: التدريب"
         },
         {
          "en": "Heading 2: أ. دورات الصيانة",
          "ar": "Heading 2: أ. دورات الصيانة"
         },
         {
          "en": "Heading 2: ب. دورات الحاسب",
          "ar": "Heading 2: ب. دورات الحاسب"
         },
         {
          "en": "Heading 1: ثانيًا: الحضور",
          "ar": "Heading 1: ثانيًا: الحضور"
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "heading",
          "عنوان"
         ],
         [
          "level",
          "مستوى"
         ],
         [
          "outline",
          "مخطط"
         ],
         [
          "section",
          "قسم"
         ],
         [
          "subsection",
          "قسم فرعي"
         ],
         [
          "structure",
          "هيكل"
         ],
         [
          "navigation pane",
          "جزء التنقل"
         ],
         [
          "style",
          "نمط"
         ],
         [
          "hierarchy",
          "تدرج"
         ],
         [
          "body text",
          "نص المتن"
         ],
         [
          "consistent",
          "متسق"
         ],
         [
          "demote",
          "ينزل مستوى"
         ]
        ]
       },
       {
        "t": "note",
        "en": "The Navigation pane on View is the fastest way to check the shape: it lists the headings at their levels, and you can drag one to move a whole section. If a section is missing from it, that heading is bold text rather than a heading style.",
        "ar": "جزء التنقل في View أسرع طريقة تتأكد من الهيكل: بيعرض العناوين بمستوياتها، وتقدر تسحب عنوان تنقل قسم كامل. ولو قسم مش ظاهر فيه، فعنوانه نص غامق مش نمط عنوان."
       },
       {
        "t": "p",
        "en": "Keep the numbering in the heading text or in a numbered list style, not typed by hand. If you type أولًا and ثانيًا yourself, adding a section in the middle means retyping every number after it, and one of them will be wrong when the report is printed.",
        "ar": "خلي الترقيم في نص العنوان أو في نمط قايمة مرقّمة، مش مكتوب بالإيد. ولو كتبت أولًا وثانيًا بنفسك، إضافة قسم في النص معناها إعادة كتابة كل رقم بعده، وواحد فيهم هيطلع غلط وقت الطباعة."
       },
       {
        "t": "ex",
        "title": {
         "ar": "فحص الهيكل",
         "en": "Checking the shape"
        },
        "lines": [
         {
          "en": "View, Navigation pane, Headings tab.",
          "ar": "View، Navigation pane، Headings."
         },
         {
          "en": "Every section should be in the list.",
          "ar": "كل قسم لازم يبان في القايمة."
         },
         {
          "en": "Indentation in the list shows the level.",
          "ar": "الإزاحة في القايمة بتوري المستوى."
         },
         {
          "en": "Drag a heading to move its whole section.",
          "ar": "اسحب عنوان تنقل قسمه كله."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "إزاي تبني هيكل المستند؟",
         "en": "How do you build the document's structure?"
        },
        "opts": [
         "بأنماط العناوين Heading 1 و2 و3",
         "بنص غامق بأحجام مختلفة",
         "بمسافات",
         "بألوان"
        ],
        "a": 0,
        "why": {
         "ar": "الأنماط هي اللي بتحمل المستوى.",
         "en": "The styles carry the level."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "قسم فرعي جوّا قسم رئيسي بياخد:",
         "en": "A subsection inside a main section takes:"
        },
        "opts": [
         "Heading 2",
         "Heading 1",
         "Title",
         "Normal"
        ],
        "a": 0,
        "why": {
         "ar": "الرئيسي ١ والفرعي ٢.",
         "en": "Main is 1, subsection is 2."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عنوان مش ظاهر في جزء التنقل، معناه:",
         "en": "A heading is missing from the Navigation pane. It means:"
        },
        "opts": [
         "إنه نص غامق مش عنوان بنمط",
         "إن المستند تلف",
         "إن الصفحة أفقية",
         "إن الفهرس قديم"
        ],
        "a": 0,
        "why": {
         "ar": "الجزء بيقرا الأنماط.",
         "en": "The pane reads styles."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "ليه منكتبش الترقيم بالإيد؟",
         "en": "Why not type the numbering by hand?"
        },
        "opts": [
         "لأن أي إضافة بتخلي الأرقام تغلط",
         "لأنه بيبطأ الطباعة",
         "لأنه بيغيّر الخط",
         "لأنه بيكسر الجداول"
        ],
        "a": 0,
        "why": {
         "ar": "الترقيم اليدوي بيتلخبط مع أي تعديل.",
         "en": "Manual numbering breaks with any edit."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: جزء التنقل بيظهر من تبويب ___.",
         "en": "Complete: The Navigation pane is switched on from the ___ tab."
        },
        "a": [
         "View"
        ],
        "why": {
         "ar": "View ثم Navigation pane.",
         "en": "View, then Navigation pane."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: المستند اللي بينط من Heading 1 لـ Heading 3 بيكسر ___.",
         "en": "Complete: A document that jumps from Heading 1 to Heading 3 breaks the ___."
        },
        "a": [
         "hierarchy",
         "التدرج"
        ],
        "why": {
         "ar": "التدرج لازم يتوالي من غير نط.",
         "en": "The hierarchy must not skip a level."
        }
       }
      ]
     },
     {
      "id": "w41",
      "mins": 15,
      "title": {
       "ar": "فهرس المحتويات",
       "en": "The table of contents"
      },
      "goal": {
       "ar": "تعمل فهرس محتويات بيتحدث لوحده، وتفهم ليه الفهرس مش بيتعمل بالإيد.",
       "en": "Make a contents page that updates itself, and understand why it is never typed by hand."
      },
      "blocks": [
       {
        "t": "p",
        "en": "A contents page is built from the heading styles: References, then Table of Contents, then Automatic Table. Word reads every Heading 1 and Heading 2, takes its text, and adds the page number. The page numbers are fields, so they follow the pages when the document changes.",
        "ar": "الفهرس بيتبني من أنماط العناوين: References، وبعدها Table of Contents، وبعدها Automatic Table. ووورد بيقرا كل Heading 1 وHeading 2، وياخد نصهم، ويضيف رقم الصفحة. وأرقام الصفحات حقول، فبتتبع الصفحات لما المستند يتغير."
       },
       {
        "t": "p",
        "en": "After any edit that moves pages, the contents is out of date until you refresh it: click it and press F9, or right click and choose Update Field, then Update entire table. A contents page with the wrong page numbers is worse than none, because the reader trusts it.",
        "ar": "بعد أي تعديل بيحرك الصفحات، الفهرس بيبقى قديم لحد ما تحدّثه: دوس عليه وF9، أو كليك يمين واختار Update Field، وبعدها Update entire table. والفهرس اللي أرقامه غلط أسوأ من إنه ميكونش موجود، لأن القارئ بيثق فيه."
       },
       {
        "t": "tbl",
        "head": [
         "Action",
         "How"
        ],
        "rows": [
         [
          "insert a contents page",
          "References, Table of Contents, Automatic Table 1"
         ],
         [
          "update the page numbers",
          "click it, then F9"
         ],
         [
          "change how many levels show",
          "Table of Contents, Custom, Show levels"
         ],
         [
          "remove it",
          "Table of Contents, Remove Table of Contents"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "فهرس تقرير",
         "en": "A report's contents"
        },
        "lines": [
         {
          "en": "Put the cursor after the cover page.",
          "ar": "حط المؤشر بعد صفحة الغلاف."
         },
         {
          "en": "References, Table of Contents, Automatic Table 1.",
          "ar": "References، Table of Contents، Automatic Table 1."
         },
         {
          "en": "The headings appear with their page numbers.",
          "ar": "العناوين بتظهر بأرقام صفحاتها."
         },
         {
          "en": "After editing, click it and press F9.",
          "ar": "بعد التعديل، دوس عليه وF9."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "table of contents",
          "فهرس المحتويات"
         ],
         [
          "update",
          "يحدّث"
         ],
         [
          "field",
          "حقل"
         ],
         [
          "page number",
          "رقم الصفحة"
         ],
         [
          "level",
          "مستوى"
         ],
         [
          "automatic",
          "تلقائي"
         ],
         [
          "refresh",
          "يحدّث"
         ],
         [
          "dot leader",
          "نقاط التوصيل"
         ],
         [
          "section",
          "قسم"
         ],
         [
          "draft",
          "مسودة"
         ],
         [
          "final",
          "نهائي"
         ],
         [
          "hyperlink",
          "رابط"
         ]
        ]
       },
       {
        "t": "note",
        "en": "A contents page typed by hand is the most common reason a report is sent back. The numbers are right on the day it is written and wrong the moment one paragraph is added, and nobody notices until the manager opens page four and finds a different section.",
        "ar": "الفهرس المكتوب بالإيد هو أشهر سبب لرجوع تقرير. الأرقام صح يوم كتابته وغلط أول ما فقرة تتضاف، ومحدش بياخد باله لحد ما المدير يفتح صفحة أربعة ويلاقي قسم مختلف."
       },
       {
        "t": "p",
        "en": "The contents sits in its own page with a section break after it, and the body starts at page one. Then the contents shows 1 for the first section rather than 3, which is what a reader expects from a report that begins after a cover.",
        "ar": "الفهرس بيقعد في صفحة لوحده وبعده فاصل قسم، والمتن يبدأ من صفحة واحد. وبكده الفهرس بيعرض ١ لأول قسم مش ٣، وده اللي القارئ متوقعه من تقرير بيبدأ بعد غلاف."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل التسليم",
         "en": "Before handing over"
        },
        "lines": [
         {
          "en": "Update the contents, then read it against the pages.",
          "ar": "حدّث الفهرس، وبعدها اقارنه بالصفحات."
         },
         {
          "en": "Open three entries at random and check they land right.",
          "ar": "افتح تلات مداخل عشوائي واتأكد إنهم بيوصلوا صح."
         },
         {
          "en": "Check the last section's page number is real.",
          "ar": "اتأكد إن رقم صفحة آخر قسم حقيقي."
         },
         {
          "en": "Save, then export to PDF.",
          "ar": "احفظ، وبعدها صدّر PDF."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "الفهرس بيتبني من إيه؟",
         "en": "What is the contents page built from?"
        },
        "opts": [
         "أنماط العناوين",
         "النص الغامق",
         "الجداول",
         "الصور"
        ],
        "a": 0,
        "why": {
         "ar": "وورد بيقرا أنماط العناوين.",
         "en": "Word reads the heading styles."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "إزاي تحدّث أرقام الفهرس؟",
         "en": "How do you update the contents numbers?"
        },
        "opts": [
         "دوس عليه ثم F9",
         "Ctrl+S",
         "Ctrl+P",
         "تعيد كتابته"
        ],
        "a": 0,
        "why": {
         "ar": "F9 بيحدّث الحقول.",
         "en": "F9 updates the fields."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "ليه الفهرس المكتوب بالإيد خطر؟",
         "en": "Why is a hand-typed contents page risky?"
        },
        "opts": [
         "أرقامه بتغلط مع أي تعديل",
         "بيبطأ الطباعة",
         "بيكسر الجداول",
         "بيغيّر الخط"
        ],
        "a": 0,
        "why": {
         "ar": "أي إضافة بتحرك الصفحات وتخلي الأرقام غلط.",
         "en": "Any edit moves the pages and the numbers go wrong."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز الفهرس يعرض مستويين بس:",
         "en": "You want the contents to show two levels only:"
        },
        "opts": [
         "Show levels = 2",
         "تكبر الخط",
         "تحذف العناوين",
         "تستخدم جدول"
        ],
        "a": 0,
        "why": {
         "ar": "Show levels بيتحكم في عدد المستويات.",
         "en": "Show levels sets how many appear."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الفهرس بيتعمل من تبويب ___.",
         "en": "Complete: The contents page comes from the ___ tab."
        },
        "a": [
         "References"
        ],
        "why": {
         "ar": "References ثم Table of Contents.",
         "en": "References, then Table of Contents."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: أرقام الصفحات في الفهرس ___. مش نص مكتوب.",
         "en": "Complete: The numbers in the contents are ___, not typed text."
        },
        "a": [
         "fields",
         "حقول"
        ],
        "why": {
         "ar": "الحقول بتتحدث لوحدها.",
         "en": "Fields update themselves."
        }
       }
      ]
     },
     {
      "id": "w42",
      "mins": 14,
      "title": {
       "ar": "الحواشي السفلية والتعليقات الختامية",
       "en": "Footnotes and endnotes"
      },
      "goal": {
       "ar": "تضيف حاشية سفلية تشرح مصدر أو مصطلح، وتفرّق بينها وبين التعليق الختامي.",
       "en": "Add a footnote that explains a source or a term, and tell it apart from an endnote."
      },
      "blocks": [
       {
        "t": "p",
        "en": "A footnote sits at the bottom of the page where the mark is, and an endnote sits at the end of the document. Both are on References, and both work the same way: put the cursor after the word, press Insert Footnote, and type in the space Word opens at the bottom of the page.",
        "ar": "الحاشية السفلية بتقعد في آخر الصفحة اللي فيها العلامة، والتعليق الختامي في آخر المستند. والاتنين في References، والاتنين بنفس الطريقة: حط المؤشر بعد الكلمة، دوس Insert Footnote، واكتب في المساحة اللي وورد بيفتحها في آخر الصفحة."
       },
       {
        "t": "p",
        "en": "The number is automatic and it renumbers itself when you add one before it, which is the whole reason not to type a small 1 by hand. If you delete the footnote, the mark and the text both go, and the numbers after it close the gap.",
        "ar": "الرقم تلقائي وبيعيد ترقيم نفسه لما تضيف حاشية قبله، وده سبب كافٍ إنك متكتبش ١ صغيرة بإيدك. ولو مسحت الحاشية، العلامة والنص بيروحوا مع بعض، والأرقام اللي بعدها بتقفل الفراغ."
       },
       {
        "t": "tbl",
        "head": [
         "Need",
         "Tool"
        ],
        "rows": [
         [
          "a source at the bottom of the page",
          "Insert Footnote"
         ],
         [
          "a source at the end of the document",
          "Insert Endnote"
         ],
         [
          "a note that is not a source",
          "a comment, not a footnote"
         ],
         [
          "change the number format",
          "Footnote dialog, Number format"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "حاشية مصدر",
         "en": "A source footnote"
        },
        "lines": [
         {
          "en": "Put the cursor after the claim.",
          "ar": "حط المؤشر بعد الجملة."
         },
         {
          "en": "References, Insert Footnote.",
          "ar": "References، Insert Footnote."
         },
         {
          "en": "Type: تقرير المركز السنوي، 2025، ص 12.",
          "ar": "اكتب: تقرير المركز السنوي، 2025، ص 12."
         },
         {
          "en": "The number appears in both places by itself.",
          "ar": "الرقم بيظهر في المكانين لوحده."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "footnote",
          "حاشية سفلية"
         ],
         [
          "endnote",
          "تعليق ختامي"
         ],
         [
          "source",
          "مصدر"
         ],
         [
          "reference",
          "مرجع"
         ],
         [
          "mark",
          "علامة"
         ],
         [
          "numbering",
          "ترقيم"
         ],
         [
          "citation",
          "استشهاد"
         ],
         [
          "page",
          "صفحة"
         ],
         [
          "quote",
          "اقتباس"
         ],
         [
          "separator",
          "فاصل"
         ],
         [
          "note",
          "ملاحظة"
         ],
         [
          "bibliography",
          "قايمة مراجع"
         ]
        ]
       },
       {
        "t": "note",
        "en": "A footnote explains or cites; a comment is a message to a colleague that can be deleted before printing. Putting a note to your manager in a footnote prints it for the reader, and putting a source in a comment loses it when the comments are removed.",
        "ar": "الحاشية بتشرح أو توثّق؛ والتعليق رسالة لزميل تنفع تتمسح قبل الطباعة. وحط ملاحظة لمديرك في حاشية بيطبعها للقارئ، وحط مصدر في تعليق بيضيع لما التعليقات تتمسح."
       },
       {
        "t": "p",
        "en": "Keep footnotes short: a source, a date, a page, or one sentence of explanation. A footnote of five lines pushes the text off the page and leaves a gap in the middle of the paragraph, and the reader stops reading the report to read the note.",
        "ar": "خلي الحواشي قصيرة: مصدر أو تاريخ أو صفحة، أو جملة شرح واحدة. والحاشية اللي خمس سطور بتزق النص برّه الصفحة وبتسيب فراغ في نص الفقرة، والقارئ بيسيب التقرير ويقرا الحاشية."
       },
       {
        "t": "ex",
        "title": {
         "ar": "أخطاء متكررة",
         "en": "Repeated mistakes"
        },
        "lines": [
         {
          "en": "Wrong: typing a small 1 and a line of dashes.",
          "ar": "غلط: كتابة ١ صغيرة وسطر شرطات."
         },
         {
          "en": "Wrong: a five line footnote in a two line paragraph.",
          "ar": "غلط: حاشية خمس سطور في فقرة سطرين."
         },
         {
          "en": "Right: Insert Footnote, one short line.",
          "ar": "صح: Insert Footnote، سطر قصير واحد."
         },
         {
          "en": "Right: sources in footnotes, messages in comments.",
          "ar": "صح: المصادر في الحواشي، والرسايل في التعليقات."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "الحاشية السفلية بتقعد فين؟",
         "en": "Where does a footnote sit?"
        },
        "opts": [
         "آخر الصفحة اللي فيها العلامة",
         "آخر المستند",
         "أول الصفحة",
         "في الهامش الشمال"
        ],
        "a": 0,
        "why": {
         "ar": "الحاشية في آخر صفحتها.",
         "en": "At the bottom of its page."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز توثّق مصدر في آخر الصفحة:",
         "en": "You want to cite a source at the bottom of the page:"
        },
        "opts": [
         "Insert Footnote",
         "Insert Endnote",
         "Insert Comment",
         "Insert Table"
        ],
        "a": 0,
        "why": {
         "ar": "الحاشية السفلية للمصدر.",
         "en": "A footnote cites at the page."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "ليه منكتبش الرقم بالإيد؟",
         "en": "Why not type the number by hand?"
        },
        "opts": [
         "لأن الترقيم بيتحدث لوحده",
         "لأنه بيبطأ الطباعة",
         "لأنه بيغيّر الخط",
         "لأنه بيكسر الفهرس"
        ],
        "a": 0,
        "why": {
         "ar": "الحقل بيعيد الترقيم تلقائيًا.",
         "en": "The field renumbers itself."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "ملاحظة لزميل هتتشال قبل الطباعة، تبقى:",
         "en": "A note to a colleague that will be removed before printing is:"
        },
        "opts": [
         "تعليق",
         "حاشية",
         "تعليق ختامي",
         "فهرس"
        ],
        "a": 0,
        "why": {
         "ar": "التعليق بيتشال بسهولة.",
         "en": "A comment is removed easily."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الحاشية السفلية من تبويب ___.",
         "en": "Complete: Footnotes are on the ___ tab."
        },
        "a": [
         "References"
        ],
        "why": {
         "ar": "References ثم Insert Footnote.",
         "en": "References, then Insert Footnote."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: التعليق الختامي بيقعد في آخر ___.",
         "en": "Complete: An endnote sits at the end of the ___."
        },
        "a": [
         "document",
         "المستند"
        ],
        "why": {
         "ar": "الختامي في آخر المستند.",
         "en": "Endnotes go at the end of the document."
        }
       }
      ]
     },
     {
      "id": "w43",
      "mins": 14,
      "title": {
       "ar": "تسميات الصور والجداول",
       "en": "Captions for pictures and tables"
      },
      "goal": {
       "ar": "تحط تعليق مرقّم تحت كل صورة وجدول، وتشير ليهم من النص.",
       "en": "Put a numbered caption under every picture and table, and refer to them from the text."
      },
      "blocks": [
       {
        "t": "p",
        "en": "A caption is the line under a picture or above a table that says what it is: صورة 1: ورشة الصيانة. Word can number them automatically: select the object, References, Insert Caption, choose Figure or Table, and type the description.",
        "ar": "التعليق هو السطر اللي تحت الصورة أو فوق الجدول اللي بيقول هو إيه: صورة 1: ورشة الصيانة. ووورد يقدر يرقّمهم تلقائيًا: حدد العنصر، References، Insert Caption، اختار Figure أو Table، واكتب الوصف."
       },
       {
        "t": "p",
        "en": "The numbering is worth the two clicks because it renumbers itself when a new picture is inserted in the middle. A report where the pictures were captioned by hand always ends with two صورة 3 and no صورة 4, and the reader notices before the writer does.",
        "ar": "الترقيم بيستاهل الكليكتين لأنه بيعيد ترقيمه لوحده لما صورة تتضاف في النص. والتقرير اللي صوره اتعملها تعليق بالإيد دايمًا بينتهي بصورتين رقم ٣ ومن غير رقم ٤، والقارئ بياخد باله قبل الكاتب."
       },
       {
        "t": "tbl",
        "head": [
         "Element",
         "Caption goes",
         "Numbering"
        ],
        "rows": [
         [
          "picture",
          "under it, centred",
          "صورة 1، صورة 2"
         ],
         [
          "table",
          "above it",
          "جدول 1، جدول 2"
         ],
         [
          "chart",
          "under it",
          "شكل 1"
         ],
         [
          "diagram",
          "under it",
          "شكل 1"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "تعليق صورة",
         "en": "A picture caption"
        },
        "lines": [
         {
          "en": "Select the picture.",
          "ar": "حدد الصورة."
         },
         {
          "en": "References, Insert Caption.",
          "ar": "References، Insert Caption."
         },
         {
          "en": "Label: Figure. Position: Below selected item.",
          "ar": "Label: Figure. Position: Below selected item."
         },
         {
          "en": "Type: ورشة الصيانة، يناير 2026.",
          "ar": "اكتب: ورشة الصيانة، يناير 2026."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "caption",
          "تعليق توضيحي"
         ],
         [
          "figure",
          "شكل / صورة"
         ],
         [
          "label",
          "تسمية"
         ],
         [
          "position",
          "موضع"
         ],
         [
          "numbering",
          "ترقيم"
         ],
         [
          "cross reference",
          "مرجع متقاطع"
         ],
         [
          "insert",
          "إدراج"
         ],
         [
          "below",
          "أسفل"
         ],
         [
          "above",
          "أعلى"
         ],
         [
          "description",
          "وصف"
         ],
         [
          "sequence",
          "تسلسل"
         ],
         [
          "update",
          "يحدّث"
         ]
        ]
       },
       {
        "t": "note",
        "en": "A caption is not the same as a text box with words in it. The caption carries a field, so it updates and it can be referenced from the text: كما في صورة 1. A text box is just words sitting on the page.",
        "ar": "التعليق مش زي مربع نص فيه كلام. التعليق بيحمل حقل، فبيتحدث وينفع تشير ليه من النص: كما في صورة 1. أما مربع النص فمجرد كلام قاعد على الصفحة."
       },
       {
        "t": "p",
        "en": "Refer to every figure from the text, or delete it. A picture that appears without a sentence pointing at it makes the reader stop and wonder what it is doing there, and a report full of unexplained pictures reads like a photo album.",
        "ar": "اشِر لكل شكل من النص، أو امسحه. الصورة اللي بتظهر من غير جملة بتشير ليها بتخلي القارئ يقف ويسأل هي جاية ليه، والتقرير المليان صور من غير شرح بيقرا كأنه ألبوم صور."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل الطباعة",
         "en": "Before printing"
        },
        "lines": [
         {
          "en": "Every picture has a caption.",
          "ar": "كل صورة ليها تعليق."
         },
         {
          "en": "The numbers run 1, 2, 3 with no repeats.",
          "ar": "الأرقام ١، ٢، ٣ من غير تكرار."
         },
         {
          "en": "Each caption is mentioned once in the text.",
          "ar": "كل تعليق مذكور مرة في النص."
         },
         {
          "en": "Update the fields with Ctrl+A then F9.",
          "ar": "حدّث الحقول بـ Ctrl+A ثم F9."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "التعليق تحت الصورة بيتعمل من فين؟",
         "en": "Where do you add a caption under a picture?"
        },
        "opts": [
         "References ثم Insert Caption",
         "Insert ثم Table",
         "Home ثم Bold",
         "Review ثم Comment"
        ],
        "a": 0,
        "why": {
         "ar": "Insert Caption في References.",
         "en": "Insert Caption is on References."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "تعليق الجدول بيتحط فين؟",
         "en": "Where does a table's caption go?"
        },
        "opts": [
         "فوقه",
         "تحته",
         "في الهامش",
         "في التذييل"
        ],
        "a": 0,
        "why": {
         "ar": "تعليق الجدول فوقه.",
         "en": "Above the table."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "ليه الترقيم التلقائي أفضل؟",
         "en": "Why is automatic numbering better?"
        },
        "opts": [
         "بيعيد الترقيم مع أي إضافة",
         "بيبطأ الطباعة",
         "بيغيّر الخط",
         "بيصغّر الملف"
        ],
        "a": 0,
        "why": {
         "ar": "الحقل بيعيد الترتيب لوحده.",
         "en": "The field renumbers itself."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "صورة في التقرير من غير جملة بتشير ليها:",
         "en": "A picture with no sentence pointing at it:"
        },
        "opts": [
         "تشوّش القارئ",
         "بتزود القيمة",
         "بتوفر صفحة",
         "بتسرّع القراءة"
        ],
        "a": 0,
        "why": {
         "ar": "الصورة من غير إشارة بتوقف القارئ.",
         "en": "An unexplained picture stops the reader."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: تحديث كل الحقول بـ Ctrl+A ثم ___.",
         "en": "Complete: Update all fields with Ctrl+A then ___."
        },
        "a": [
         "F9"
        ],
        "why": {
         "ar": "F9 بيحدّث الحقول.",
         "en": "F9 updates fields."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: التعليق بيحمل ___ فبيتحدث لوحده.",
         "en": "Complete: A caption carries a ___, so it updates itself."
        },
        "a": [
         "field",
         "حقل"
        ],
        "why": {
         "ar": "الحقل هو اللي بيتحدث.",
         "en": "The field is what updates."
        }
       }
      ]
     },
     {
      "id": "w44",
      "mins": 14,
      "title": {
       "ar": "قائمة المراجع في آخر التقرير",
       "en": "A reference list at the end"
      },
      "goal": {
       "ar": "تعمل قايمة مراجع مرتبة بنفس الشكل، وتفهم ليه الشكل الموحد مهم.",
       "en": "Build a reference list in one consistent shape, and understand why consistency matters."
      },
      "blocks": [
       {
        "t": "p",
        "en": "A reference list is every source you used, written in one order and one shape. The order is alphabetical by author's family name, and the shape is the same for every entry: author, year, title, publisher. If one entry has the year at the end and another at the front, the list looks careless.",
        "ar": "قايمة المراجع هي كل المصادر اللي استخدمتها، بترتيب واحد وشكل واحد. الترتيب أبجدي باسم عائلة المؤلف، والشكل واحد لكل مدخل: المؤلف، السنة، العنوان، الناشر. ولو مدخل السنة في آخره ومدخل السنة في أوله، القايمة بتبان مهملة."
       },
       {
        "t": "p",
        "en": "The list sits on its own page at the end, under a Heading 1 called المراجع, so it appears in the contents page like any other section. Each entry gets a hanging indent so the second line starts further in, which is what makes a long list readable.",
        "ar": "القايمة بتقعد في صفحة لوحدها في الآخر، تحت Heading 1 اسمه المراجع، فبيظهر في الفهرس زي أي قسم. وكل مدخل بياخد مسافة بادئة معلقة عشان السطر التاني يبدأ جوّا، وده اللي بيخلي القايمة الطويلة مقروءة."
       },
       {
        "t": "tbl",
        "head": [
         "Source type",
         "Shape"
        ],
        "rows": [
         [
          "book",
          "اللقب، الاسم. (السنة). العنوان. الناشر."
         ],
         [
          "report",
          "الجهة. (السنة). عنوان التقرير. المكان."
         ],
         [
          "website",
          "الجهة. (السنة). العنوان. الرابط، تاريخ الاطلاع."
         ],
         [
          "interview",
          "الاسم. (السنة). مقابلة شخصية، التاريخ."
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "ثلاث مراجع",
         "en": "Three references"
        },
        "lines": [
         {
          "en": "عبد الرحمن، أحمد. (2024). أساسيات الصيانة الكهربائية. دار النشر العربي.",
          "ar": "عبد الرحمن، أحمد. (2024). أساسيات الصيانة الكهربائية. دار النشر العربي."
         },
         {
          "en": "وزارة التربية والتعليم. (2025). تقرير التعليم الفني. القاهرة.",
          "ar": "وزارة التربية والتعليم. (2025). تقرير التعليم الفني. القاهرة."
         },
         {
          "en": "مركز الحياة للتدريب. (2026). سجل الحضور السنوي. القاهرة.",
          "ar": "مركز الحياة للتدريب. (2026). سجل الحضور السنوي. القاهرة."
         },
         {
          "en": "Same shape three times, alphabetical by family name.",
          "ar": "نفس الشكل تلات مرات، وترتيب أبجدي باسم العائلة."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "reference",
          "مرجع"
         ],
         [
          "bibliography",
          "قايمة مراجع"
         ],
         [
          "author",
          "مؤلف"
         ],
         [
          "year",
          "سنة"
         ],
         [
          "title",
          "عنوان"
         ],
         [
          "publisher",
          "ناشر"
         ],
         [
          "alphabetical",
          "أبجدي"
         ],
         [
          "entry",
          "مدخل"
         ],
         [
          "cite",
          "يستشهد"
         ],
         [
          "source",
          "مصدر"
         ],
         [
          "hanging indent",
          "بادئة معلقة"
         ],
         [
          "link",
          "رابط"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Every source in the list must appear as a footnote in the text, and every footnote must be in the list. A reference list with entries nobody cited is padding, and a footnote with no entry is a claim the reader cannot check.",
        "ar": "كل مصدر في القايمة لازم يظهر كحاشية في النص، وكل حاشية لازم تكون في القايمة. والقايمة اللي فيها مداخل محدش استشهد بيها حشو، والحاشية اللي من غير مدخل ادعاء القارئ مش يقدر يتأكد منه."
       },
       {
        "t": "p",
        "en": "Keep the list on the same page as its heading, and never let it split across pages without the heading repeated. Word's Keep with Next on the heading paragraph does this, and it is the difference between a list that starts at the top of a page and one that starts with one orphan line.",
        "ar": "خلي القايمة في نفس صفحة عنوانها، ومتسيبها تتقسم على صفحات من غير تكرار العنوان. وKeep with Next على فقرة العنوان في وورد بتعمل كده، وهي الفرق بين قايمة بتبدأ في أول صفحة وقايمة بتبدأ بسطر يتيم."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل التسليم",
         "en": "Before handing over"
        },
        "lines": [
         {
          "en": "Count the footnotes and the entries: the numbers match.",
          "ar": "عد الحواشي والمداخل: الأرقام متساوية."
         },
         {
          "en": "Check every entry has a year in brackets.",
          "ar": "اتأكد إن كل مدخل فيه السنة بين قوسين."
         },
         {
          "en": "Check the order is alphabetical.",
          "ar": "اتأكد إن الترتيب أبجدي."
         },
         {
          "en": "Check the hanging indent is on every entry.",
          "ar": "اتأكد إن البادئة المعلقة على كل مدخل."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "ترتيب قايمة المراجع:",
         "en": "The order of a reference list:"
        },
        "opts": [
         "أبجدي باسم عائلة المؤلف",
         "حسب تاريخ القراءة",
         "حسب عدد الصفحات",
         "عشوائي"
        ],
        "a": 0,
        "why": {
         "ar": "الترتيب أبجدي باسم العائلة.",
         "en": "Alphabetical by family name."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "المدخل بيبدأ بإيه؟",
         "en": "An entry starts with what?"
        },
        "opts": [
         "اسم المؤلف",
         "عنوان الكتاب",
         "السنة",
         "الناشر"
        ],
        "a": 0,
        "why": {
         "ar": "المؤلف الأول، وبعده السنة.",
         "en": "The author, then the year."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "قايمة فيها مصدر محدش استشهد بيه، تبقى:",
         "en": "A list with an uncited source is:"
        },
        "opts": [
         "حشو",
         "ضرورية",
         "فهرس",
         "حاشية"
        ],
        "a": 0,
        "why": {
         "ar": "كل مدخل لازم يقابله استشهاد.",
         "en": "Every entry needs a citation."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "إيه اللي بيخلي القايمة الطويلة مقروءة؟",
         "en": "What makes a long list readable?"
        },
        "opts": [
         "البادئة المعلقة",
         "الخط الكبير",
         "الألوان",
         "التوسيط"
        ],
        "a": 0,
        "why": {
         "ar": "البادئة المعلقة بتفصل المداخل.",
         "en": "A hanging indent separates the entries."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: القايمة بتقعد تحت عنوان من نوع Heading ___.",
         "en": "Complete: The list sits under a ___ heading."
        },
        "a": [
         "1"
        ],
        "why": {
         "ar": "Heading 1 عشان تظهر في الفهرس.",
         "en": "Heading 1 so it appears in the contents."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: عشان القايمة متتقسمش، نستخدم Keep with ___.",
         "en": "Complete: To stop the list splitting, use Keep with ___."
        },
        "a": [
         "Next"
        ],
        "why": {
         "ar": "Keep with Next بيمنع الفصل.",
         "en": "Keep with Next prevents the split."
        }
       }
      ]
     },
     {
      "id": "w45",
      "mins": 16,
      "title": {
       "ar": "مشروع: تقرير المركز كامل",
       "en": "Project: the centre's full report"
      },
      "goal": {
       "ar": "تجمّع كل حاجة من الوحدة: هيكل، فهرس، صور بتعليقات، حواشي، وقايمة مراجع.",
       "en": "Put the whole unit together: structure, contents, captioned pictures, footnotes and references."
      },
      "blocks": [
       {
        "t": "p",
        "en": "This report has six pages and every part of it has been taught: a cover, a contents page, three sections with subsections, one table with a caption, one picture with a caption, three footnotes and a reference list. Build it in that order and check each part before starting the next.",
        "ar": "التقرير ده ست صفحات وكل جزء فيه اتشرح: غلاف، وفهرس، وتلات أقسام بأقسام فرعية، وجدول بتعليق، وصورة بتعليق، وتلات حواشي، وقايمة مراجع. اتبنه بالترتيب ده واتأكد من كل جزء قبل ما تبدأ اللي بعده."
       },
       {
        "t": "tbl",
        "head": [
         "Page",
         "Content",
         "Check"
        ],
        "rows": [
         [
          "1",
          "cover: title, centre, date",
          "no page number"
         ],
         [
          "2",
          "contents page",
          "updated, 2 levels"
         ],
         [
          "3-5",
          "three sections with headings",
          "levels do not skip"
         ],
         [
          "4",
          "a table with caption جدول 1",
          "caption above"
         ],
         [
          "5",
          "a picture with caption صورة 1",
          "caption below"
         ],
         [
          "6",
          "المراجع",
          "hanging indent, alphabetical"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "الترتيب",
         "en": "The order"
        },
        "lines": [
         {
          "en": "1. Type the text with Heading 1 and 2 as you go.",
          "ar": "١. اكتب النص وعيّن Heading 1 و2 وانت ماشي."
         },
         {
          "en": "2. Insert the table and the picture, then their captions.",
          "ar": "٢. أدرج الجدول والصورة، وبعدها تعليقاتهم."
         },
         {
          "en": "3. Add the three footnotes at the claims that need a source.",
          "ar": "٣. ضيف التلات حواشي عند الجمل اللي محتاجة مصدر."
         },
         {
          "en": "4. Add the cover, then the contents page, then update it.",
          "ar": "٤. ضيف الغلاف، وبعدها الفهرس، وبعدها حدّثه."
         },
         {
          "en": "5. Add the reference list last.",
          "ar": "٥. ضيف قايمة المراجع في الآخر."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "cover",
          "غلاف"
         ],
         [
          "contents",
          "فهرس"
         ],
         [
          "section",
          "قسم"
         ],
         [
          "caption",
          "تعليق"
         ],
         [
          "footnote",
          "حاشية"
         ],
         [
          "reference",
          "مرجع"
         ],
         [
          "update",
          "يحدّث"
         ],
         [
          "heading",
          "عنوان"
         ],
         [
          "table",
          "جدول"
         ],
         [
          "picture",
          "صورة"
         ],
         [
          "final",
          "نهائي"
         ],
         [
          "review",
          "مراجعة"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Build the body first and the cover last. A cover designed before the report exists almost always ends up with a title that does not match the sections underneath it, and the date on it is the date you started rather than the date you finished.",
        "ar": "ابني المتن الأول والغلاف في الآخر. الغلاف اللي بيتصمم قبل التقرير غالبًا بينتهي بعنوان مش مطابق للأقسام اللي تحته، والتاريخ اللي عليه تاريخ البداية مش النهاية."
       },
       {
        "t": "p",
        "en": "Before handing it in, do the five checks that catch almost everything: update the contents, update the fields, look at every page in print preview, read the headings alone in the navigation pane, and count the footnotes against the reference list.",
        "ar": "قبل التسليم، اعمل الخمس فحوصات اللي بتمسك كل حاجة تقريبًا: حدّث الفهرس، وحدّث الحقول، وبص على كل صفحة في معاينة الطباعة، واقرا العناوين لوحدها في جزء التنقل، وعد الحواشي مقابل قايمة المراجع."
       },
       {
        "t": "ex",
        "title": {
         "ar": "الفحص الأخير",
         "en": "The last check"
        },
        "lines": [
         {
          "en": "Ctrl+A then F9 for the fields.",
          "ar": "Ctrl+A ثم F9 للحقول."
         },
         {
          "en": "Print preview: no blank page, no cut table.",
          "ar": "معاينة الطباعة: مفيش صفحة فاضية ولا جدول مقطوع."
         },
         {
          "en": "Navigation pane: the headings read as a plan.",
          "ar": "جزء التنقل: العناوين بتتقرا كخطة."
         },
         {
          "en": "Export to PDF and open it once.",
          "ar": "صدّر PDF وافتحه مرة."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "إمتى تضيف الغلاف؟",
         "en": "When do you add the cover?"
        },
        "opts": [
         "في الآخر بعد المتن",
         "في الأول قبل المتن",
         "مش مهم",
         "بعد الطباعة"
        ],
        "a": 0,
        "why": {
         "ar": "الغلاف في الآخر عشان يطابق المتن.",
         "en": "Last, so it matches the body."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "قبل التسليم، أهم خطوة في الفهرس:",
         "en": "Before handing in, the key step with the contents:"
        },
        "opts": [
         "تحديثه",
         "تكبيره",
         "تلوينه",
         "حذفه"
        ],
        "a": 0,
        "why": {
         "ar": "الفهرس لازم يتحدث بعد كل تعديل.",
         "en": "The contents must be updated after every edit."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "تعليق الجدول بيتحط فين؟",
         "en": "Where does the table's caption go?"
        },
        "opts": [
         "فوق الجدول",
         "تحت الجدول",
         "في التذييل",
         "في الفهرس"
        ],
        "a": 0,
        "why": {
         "ar": "تعليق الجدول فوقه.",
         "en": "Above the table."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "إزاي تتأكد إن الهيكل سليم؟",
         "en": "How do you check the structure is right?"
        },
        "opts": [
         "تقرا العناوين في جزء التنقل",
         "تكبر الخط",
         "تغيّر الألوان",
         "تحذف الفهرس"
        ],
        "a": 0,
        "why": {
         "ar": "جزء التنقل بيوري الهيكل.",
         "en": "The Navigation pane shows the structure."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الغلاف من غير رقم صفحة بيحتاج Different ___ Page.",
         "en": "Complete: A cover with no page number needs Different ___ Page."
        },
        "a": [
         "First"
        ],
        "why": {
         "ar": "Different First Page.",
         "en": "Different First Page."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: عدد الحواشي لازم يساوي عدد مداخل ___.",
         "en": "Complete: The number of footnotes must equal the number of ___ entries."
        },
        "a": [
         "المراجع",
         "reference"
        ],
        "why": {
         "ar": "كل حاشية ليها مدخل.",
         "en": "Each footnote has an entry."
        }
       }
      ]
     }
    ]
   },
   {
    "id": "w-u10",
    "title": {
     "ar": "الوحدة 10 — المراجعة والتعاون",
     "en": "Unit 10 — Reviewing and working with others"
    },
    "lessons": [
     {
      "id": "w46",
      "mins": 14,
      "title": {
       "ar": "التدقيق الإملائي والنحوي",
       "en": "Spelling and grammar check"
      },
      "goal": {
       "ar": "تستخدم التدقيق الصح، وتفهم ليه الخط الأحمر مش دايمًا غلط.",
       "en": "Use the spelling check properly, and understand why a red line is not always an error."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Word marks a word it does not know with a red wavy line and a grammar problem with a blue or green one. The check is on Review, then Spelling and Grammar, or F7, and it walks through the document one mark at a time with three choices: change it, ignore it once, or add it to the dictionary.",
        "ar": "وورد بيعلّم الكلمة اللي مش عارفها بخط أحمر متعرج، ومشكلة القواعد بخط أزرق أو أخضر. والتدقيق في Review وبعدها Spelling and Grammar، أو F7، وبيمشي على المستند علامة علامة بتلات اختيارات: غيّرها، تجاهلها مرة، أو ضيفها للقاموس."
       },
       {
        "t": "p",
        "en": "Arabic names, technical terms and English words inside an Arabic sentence are marked constantly, and they are not mistakes. Adding a name once with Add to Dictionary stops it being marked in every future document, which is worth doing for the names of the centre's staff.",
        "ar": "الأسماء العربية والمصطلحات الفنية والكلمات الإنجليزية جوّا جملة عربي بتتعلّم على طول، وهي مش غلط. وإضافة الاسم مرة بـ Add to Dictionary بتمنع تعليمه في كل مستند جاي، وده يستاهل تعمله لأسماء العاملين في المركز."
       },
       {
        "t": "tbl",
        "head": [
         "Choice",
         "Effect"
        ],
        "rows": [
         [
          "Change",
          "replaces with the suggestion"
         ],
         [
          "Ignore Once",
          "skips it here only"
         ],
         [
          "Ignore All",
          "skips every occurrence in this document"
         ],
         [
          "Add to Dictionary",
          "stops marking it in every document"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "تدقيق مستند",
         "en": "Checking a document"
        },
        "lines": [
         {
          "en": "Press F7.",
          "ar": "دوس F7."
         },
         {
          "en": "Read each suggestion before accepting it.",
          "ar": "اقرا كل اقتراح قبل ما تقبله."
         },
         {
          "en": "Add the staff names to the dictionary.",
          "ar": "ضيف أسماء العاملين للقاموس."
         },
         {
          "en": "Set the language of the text to Arabic before checking.",
          "ar": "ظبط لغة النص على العربي قبل التدقيق."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "spelling",
          "تدقيق إملائي"
         ],
         [
          "grammar",
          "قواعد"
         ],
         [
          "suggestion",
          "اقتراح"
         ],
         [
          "ignore",
          "يتجاهل"
         ],
         [
          "dictionary",
          "قاموس"
         ],
         [
          "language",
          "لغة"
         ],
         [
          "error",
          "خطأ"
         ],
         [
          "proofing",
          "تدقيق"
         ],
         [
          "accept",
          "يقبل"
         ],
         [
          "reject",
          "يرفض"
         ],
         [
          "autocorrect",
          "تصحيح تلقائي"
         ],
         [
          "underline",
          "تسطير"
         ]
        ]
       },
       {
        "t": "note",
        "en": "A wrong language is the usual reason a clean document is covered in red. Select the text, then Review, Language, Set Proofing Language, and choose Arabic or English to match. Checking English text marked as Arabic finds nothing at all.",
        "ar": "اللغة الغلط هي السبب المعتاد إن مستند نضيف يبقى مليان أحمر. حدد النص، وبعدها Review، Language، Set Proofing Language، واختار العربي أو الإنجليزي حسب النص. وتدقيق نص إنجليزي معلّم عربي مش بيلاقي حاجة خالص."
       },
       {
        "t": "p",
        "en": "The check does not read meaning. It will accept a sentence that is grammatically correct and says the opposite of what you meant, and it will happily let you write the wrong date. Proofreading is reading, and it is still done with eyes on paper, not with F7.",
        "ar": "التدقيق مش بيقرا المعنى. هيقبل جملة صحيحة نحويًا وبتقول عكس اللي قصدته، وهيسيبك تكتب التاريخ الغلط براحته. والمراجعة قراءة، ولسه بتتعمل بالعين على الورق، مش بـ F7."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل الإرسال",
         "en": "Before sending"
        },
        "lines": [
         {
          "en": "F7 once, and read every suggestion.",
          "ar": "F7 مرة، واقرا كل اقتراح."
         },
         {
          "en": "Check the numbers and dates yourself.",
          "ar": "راجع الأرقام والتواريخ بنفسك."
         },
         {
          "en": "Read it once on paper if it matters.",
          "ar": "اقراه مرة على ورق لو مهم."
         },
         {
          "en": "Ask a colleague to read the first page.",
          "ar": "اطلب من زميل يقرا أول صفحة."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "تقرير الحضور لشهر ينايير",
         "en": "Attendance report for January"
        },
        "q": {
         "ar": "شغّل التدقيق الإملائي على المستند.",
         "en": "Run the spelling check on the document."
        },
        "need": {
         "spelling": true
        },
        "why": {
         "ar": "التدقيق الإملائي من تبويب مراجعة، أو بـ F7.",
         "en": "Spelling is on Review, or F7."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الخط الأحمر المتعرج معناه:",
         "en": "A red wavy line means:"
        },
        "opts": [
         "كلمة مش في القاموس",
         "خطأ في القواعد دايمًا",
         "خط غلط",
         "الملف محمي"
        ],
        "a": 0,
        "why": {
         "ar": "الأحمر للكلمات اللي مش في القاموس.",
         "en": "Red marks unknown words."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "اسم عربي بيتعلّم عليه دايمًا، تعمل إيه؟",
         "en": "An Arabic name is always marked. What do you do?"
        },
        "opts": [
         "Add to Dictionary",
         "Ignore Once كل مرة",
         "تمسح الاسم",
         "تغيّر اللغة"
        ],
        "a": 0,
        "why": {
         "ar": "إضافته للقاموس بتمنع التعليم.",
         "en": "Adding it stops the marking."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "مستند إنجليزي مليان أحمر، السبب غالبًا:",
         "en": "An English document is covered in red. The usual cause:"
        },
        "opts": [
         "لغة النص معلّمة عربي",
         "الخط غلط",
         "الملف تلف",
         "الصفحة صغيرة"
        ],
        "a": 0,
        "why": {
         "ar": "اللغة الغلط بتخلي التدقيق مايلاقيش حاجة.",
         "en": "The wrong language makes the check useless."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: التدقيق الإملائي اختصاره ___.",
         "en": "Complete: The spelling check shortcut is ___."
        },
        "a": [
         "F7"
        ],
        "why": {
         "ar": "F7 للتدقيق.",
         "en": "F7 is the proofing key."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: Ignore ___ بيتجاهل الكلمة في المستند كله.",
         "en": "Complete: Ignore ___ skips the word through the whole document."
        },
        "a": [
         "All"
        ],
        "why": {
         "ar": "Ignore All للمستند كله.",
         "en": "Ignore All is for the whole document."
        }
       }
      ]
     },
     {
      "id": "w47",
      "mins": 14,
      "title": {
       "ar": "التعليقات: تسأل وتقترح من غير ما تعدّل",
       "en": "Comments: asking without editing"
      },
      "goal": {
       "ar": "تكتب تعليق على جزء محدد من النص، وترد على تعليق، وتحذفه قبل الطباعة.",
       "en": "Comment on a specific piece of text, reply to a comment, and remove them all before printing."
      },
      "blocks": [
       {
        "t": "p",
        "en": "A comment is a note attached to a piece of text, and it does not change the text. Select the words, then Review, then New Comment, and type in the pane that opens. The author's name and the date are added automatically, which is what makes a comment useful in a shared document.",
        "ar": "التعليق ملاحظة متعلقة بجزء من النص، ومش بتغيّر النص. حدد الكلمات، وبعدها Review، وبعدها New Comment، واكتب في الجزء اللي بيفتح. واسم الكاتب والتاريخ بيتضافوا تلقائيًا، وده اللي بيخلي التعليق مفيد في مستند مشترك."
       },
       {
        "t": "p",
        "en": "A good comment is specific and short: الرقم ده من تقرير يناير؟ مش أنا مش فاهم الجزء ده. Say what is wrong, or what you need, and point at the exact words, so the writer can act without a meeting.",
        "ar": "التعليق الكويس محدد وقصير: الرقم ده من تقرير يناير؟ مش أنا مش فاهم الجزء ده. قول إيه الغلط أو محتاج إيه، ووجّه على الكلمات بالظبط، عشان الكاتب يتصرف من غير اجتماع."
       },
       {
        "t": "tbl",
        "head": [
         "Action",
         "Where"
        ],
        "rows": [
         [
          "add a comment",
          "Review, New Comment"
         ],
         [
          "reply to one",
          "the Reply box in the comment"
         ],
         [
          "resolve it",
          "Resolve, when it is dealt with"
         ],
         [
          "delete it",
          "Delete, or the arrow beside it"
         ],
         [
          "delete all before printing",
          "Review, Delete, Delete All Comments"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "تعليق على رقم",
         "en": "A comment on a number"
        },
        "lines": [
         {
          "en": "Select the number 4250.",
          "ar": "حدد الرقم 4250."
         },
         {
          "en": "Review, New Comment.",
          "ar": "Review، New Comment."
         },
         {
          "en": "Type: الرقم ده من كشف يناير؟",
          "ar": "اكتب: الرقم ده من كشف يناير؟"
         },
         {
          "en": "The writer replies in the same box.",
          "ar": "الكاتب بيرد في نفس الخانة."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "comment",
          "تعليق"
         ],
         [
          "reply",
          "رد"
         ],
         [
          "resolve",
          "يحل"
         ],
         [
          "delete",
          "يحذف"
         ],
         [
          "author",
          "كاتب"
         ],
         [
          "select",
          "يحدد"
         ],
         [
          "pane",
          "جزء جانبي"
         ],
         [
          "review",
          "مراجعة"
         ],
         [
          "mention",
          "إشارة"
         ],
         [
          "thread",
          "سلسلة"
         ],
         [
          "note",
          "ملاحظة"
         ],
         [
          "print",
          "طباعة"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Comments print by default in some setups, and a report sent to a customer with your notes to your colleague still on it is a bad morning. Before any file leaves the centre, use Review, Delete, Delete All Comments, then check the print preview.",
        "ar": "التعليقات بتتطبع افتراضيًا في بعض الإعدادات، وتقرير بيتبعت لعميل وفيه ملاحظاتك لزميلك لسه عليه صباح وحش. قبل أي ملف يخرج من المركز، استخدم Review، Delete، Delete All Comments، وبعدها بص على معاينة الطباعة."
       },
       {
        "t": "p",
        "en": "When two people comment on the same document, reply inside the same thread instead of starting a new comment on the same words. Two threads on one sentence is how a simple question turns into a conversation nobody can follow.",
        "ar": "لما اتنين يعلّقوا على نفس المستند، رد جوّا نفس السلسلة بدل ما تبدأ تعليق جديد على نفس الكلمات. وسلسلتين على جملة واحدة هي اللي بتحول سؤال بسيط لكلام محدش يقدر يتابعه."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل الإرسال",
         "en": "Before sending"
        },
        "lines": [
         {
          "en": "Resolve the comments you dealt with.",
          "ar": "حل التعليقات اللي اتعملت."
         },
         {
          "en": "Delete all comments before it leaves the centre.",
          "ar": "امسح كل التعليقات قبل ما يخرج من المركز."
         },
         {
          "en": "Check the preview has no notes in the margin.",
          "ar": "اتأكد إن المعاينة مفيهاش ملاحظات في الهامش."
         },
         {
          "en": "Keep a copy with the comments if you need the history.",
          "ar": "احتفظ بنسخة بالتعليقات لو محتاج السجل."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "الإجمالي 4250 جنيهًا",
         "en": "Total 4,250 pounds"
        },
        "q": {
         "ar": "ضيف تعليق تسأل فيه عن الرقم.",
         "en": "Add a comment asking about the number."
        },
        "need": {
         "comment": true
        },
        "why": {
         "ar": "التعليق من تبويب مراجعة، وبيتعلق بالنص المحدد من غير ما يغيّره.",
         "en": "Comment is on Review and attaches to the selection without changing it."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "التعليق بيعمل إيه في النص؟",
         "en": "What does a comment do to the text?"
        },
        "opts": [
         "مش بيغيّره",
         "بيمسحه",
         "بيغيّر خطه",
         "بيحوله جدول"
        ],
        "a": 0,
        "why": {
         "ar": "التعليق ملاحظة، مش تعديل.",
         "en": "A comment is a note, not an edit."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "قبل ما تبعت الملف لعميل:",
         "en": "Before sending the file to a customer:"
        },
        "opts": [
         "Delete All Comments",
         "تكبر الخط",
         "تحذف الفهرس",
         "تغيّر الصفحة"
        ],
        "a": 0,
        "why": {
         "ar": "التعليقات ممكن تتطبع.",
         "en": "Comments can print."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "تعليق كويس يكون:",
         "en": "A good comment is:"
        },
        "opts": [
         "محدد وقصير",
         "طويل وعام",
         "من غير كلام",
         "في التذييل"
        ],
        "a": 0,
        "why": {
         "ar": "التحديد بيسهل التصرف.",
         "en": "Specific comments get acted on."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: التعليق بيتضاف من Review ثم New ___.",
         "en": "Complete: A comment is added from Review, then New ___."
        },
        "a": [
         "Comment"
        ],
        "why": {
         "ar": "New Comment.",
         "en": "New Comment."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: لما التعليق يتحل بنعلّم عليه ___.",
         "en": "Complete: When a comment is dealt with, we mark it ___."
        },
        "a": [
         "Resolve"
        ],
        "why": {
         "ar": "Resolve = اتحل.",
         "en": "Resolve."
        }
       }
      ]
     },
     {
      "id": "w48",
      "mins": 15,
      "title": {
       "ar": "تتبع التغييرات",
       "en": "Track changes"
      },
      "goal": {
       "ar": "تشغّل تتبع التغييرات عشان كل تعديل يبان مين عمله، وتقبل أو ترفض.",
       "en": "Turn on track changes so every edit shows who made it, and accept or reject them."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Track Changes records every insertion, deletion and format change with the name of the person who made it. Turn it on from Review, then Track Changes, or Ctrl+Shift+E. From then on the document is a record of the conversation, not just its result.",
        "ar": "تتبع التغييرات بيسجل كل إضافة وحذف وتغيير تنسيق مع اسم اللي عمله. شغّله من Review وبعدها Track Changes، أو Ctrl+Shift+E. ومن ساعتها المستند يبقى سجل للكلام، مش نتيجته بس."
       },
       {
        "t": "p",
        "en": "Each change can be accepted or rejected one at a time, or all at once: Review, then Accept, then Accept All Changes. Accepting keeps the change; rejecting puts the original back. Until one of the two happens, both versions live in the file.",
        "ar": "كل تغيير ينفع تقبله أو ترفضه واحد واحد، أو كله مرة واحدة: Review، وبعدها Accept، وبعدها Accept All Changes. القبول بيثبت التغيير؛ والرفض بيرجّع الأصل. ولحد ما واحد من الاتنين يحصل، النسختين عايشين في الملف."
       },
       {
        "t": "tbl",
        "head": [
         "Action",
         "Keys or place"
        ],
        "rows": [
         [
          "turn tracking on and off",
          "Ctrl+Shift+E"
         ],
         [
          "accept one change",
          "Review, Accept"
         ],
         [
          "accept everything",
          "Review, Accept, Accept All Changes"
         ],
         [
          "reject everything",
          "Review, Reject, Reject All Changes"
         ],
         [
          "see it as final",
          "Display for Review, No Markup"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "مراجعة من المدير",
         "en": "The manager's review"
        },
        "lines": [
         {
          "en": "Send the file with tracking on.",
          "ar": "ابعت الملف والتتبع شغال."
         },
         {
          "en": "The manager edits; every edit carries a name.",
          "ar": "المدير بيعدل؛ وكل تعديل معاه اسم."
         },
         {
          "en": "You read them and accept or reject each.",
          "ar": "تقراها وتقبل أو ترفض كل واحد."
         },
         {
          "en": "Then accept all, and the file is clean.",
          "ar": "وبعدها اقبل الكل، والملف يبقى نضيف."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "track changes",
          "تتبع التغييرات"
         ],
         [
          "accept",
          "يقبل"
         ],
         [
          "reject",
          "يرفض"
         ],
         [
          "insertion",
          "إضافة"
         ],
         [
          "deletion",
          "حذف"
         ],
         [
          "markup",
          "علامات المراجعة"
         ],
         [
          "reviewer",
          "مراجع"
         ],
         [
          "original",
          "الأصل"
         ],
         [
          "final",
          "نهائي"
         ],
         [
          "record",
          "سجل"
         ],
         [
          "comment",
          "تعليق"
         ],
         [
          "version",
          "نسخة"
         ]
        ]
       },
       {
        "t": "note",
        "en": "A file sent with tracking still on shows the customer every internal argument about the wording. Turn tracking off before the final save, accept or reject everything, then look at the document with Display for Review set to No Markup to see what the reader will see.",
        "ar": "الملف اللي بيتبعت والتتبع لسه شغال بيوري العميل كل خلاف داخلي على الصياغة. اقفل التتبع قبل الحفظ النهائي، واقبل أو ارفض كل حاجة، وبعدها بص على المستند وDisplay for Review على No Markup عشان تشوف اللي القارئ هيشوفه."
       },
       {
        "t": "p",
        "en": "Track changes is the right tool when someone must approve the wording, and the wrong tool when you are only fixing a spelling mistake. For small corrections, fix them and say what you changed in the email; a page of green marks for one missing letter wastes the reader's time.",
        "ar": "تتبع التغييرات هو الأداة الصح لما حد لازم يوافق على الصياغة، والأداة الغلط لما بتصلح غلطة إملائية بس. للتصحيحات الصغيرة، صلحها وقول في الإيميل غيّرت إيه؛ صفحة علامات خضرا عشان حرف ناقص بتضيع وقت القارئ."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل الحفظ النهائي",
         "en": "Before the final save"
        },
        "lines": [
         {
          "en": "Turn tracking off.",
          "ar": "اقفل التتبع."
         },
         {
          "en": "Accept or reject everything that is left.",
          "ar": "اقبل أو ارفض كل اللي فاضل."
         },
         {
          "en": "Display for Review: No Markup.",
          "ar": "Display for Review: No Markup."
         },
         {
          "en": "Save, then export to PDF.",
          "ar": "احفظ، وبعدها صدّر PDF."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "تتبع التغييرات بيسجل إيه؟",
         "en": "What does Track Changes record?"
        },
        "opts": [
         "كل تعديل واسم اللي عمله",
         "عدد الكلمات",
         "الخطوط",
         "الصفحات"
        ],
        "a": 0,
        "why": {
         "ar": "التعديلات وأسماء أصحابها.",
         "en": "The edits and who made them."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "اختصار تشغيل التتبع:",
         "en": "The shortcut for track changes:"
        },
        "opts": [
         "Ctrl+Shift+E",
         "Ctrl+S",
         "Ctrl+P",
         "F7"
        ],
        "a": 0,
        "why": {
         "ar": "Ctrl+Shift+E بيشغله ويقفله.",
         "en": "Ctrl+Shift+E toggles it."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "لو رفضت تغيير، إيه اللي بيحصل؟",
         "en": "If you reject a change, what happens?"
        },
        "opts": [
         "الأصل بيرجع",
         "التغيير بيثبت",
         "الملف يتقفل",
         "التعليقات تتمسح"
        ],
        "a": 0,
        "why": {
         "ar": "الرفض بيرجّع النص الأصلي.",
         "en": "Reject restores the original."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "ملف هيتبعت لعميل والتتبع شغال، الخطر:",
         "en": "A file goes to a customer with tracking on. The risk:"
        },
        "opts": [
         "العميل يشوف كل التعديلات الداخلية",
         "الملف يكبر",
         "الطباعة تبطأ",
         "الفهرس يختفي"
        ],
        "a": 0,
        "why": {
         "ar": "العلامات بتفضح المراجعة الداخلية.",
         "en": "The marks expose the internal review."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: عشان تشوف الشكل النهائي، Display for Review على No ___.",
         "en": "Complete: To see the final look, set Display for Review to No ___."
        },
        "a": [
         "Markup"
        ],
        "why": {
         "ar": "No Markup بيخفي العلامات.",
         "en": "No Markup hides the marks."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: قبول كل التغييرات من Review ثم Accept ثم Accept All ___.",
         "en": "Complete: Accepting everything is Review, Accept, Accept All ___."
        },
        "a": [
         "Changes"
        ],
        "why": {
         "ar": "Accept All Changes.",
         "en": "Accept All Changes."
        }
       }
      ]
     },
     {
      "id": "w49",
      "mins": 14,
      "title": {
       "ar": "مقارنة نسختين من مستند",
       "en": "Comparing two versions"
      },
      "goal": {
       "ar": "تقارن نسختين وتعرف بالظبط إيه اللي اتغير بينهم.",
       "en": "Compare two versions and see exactly what changed between them."
      },
      "blocks": [
       {
        "t": "p",
        "en": "When somebody edits a file without tracking, Compare is how you find out what they did: Review, Compare, Compare Documents, then pick the original and the revised file. Word produces a third document showing the differences as tracked changes.",
        "ar": "لما حد يعدل ملف من غير تتبع، Compare هي اللي بتوريك عمل إيه: Review، Compare، Compare Documents، وبعدها تختار الأصل والملف المعدل. ووورد بيطلع مستند تالت بيوري الفروق كأنها تغييرات متتبعة."
       },
       {
        "t": "p",
        "en": "The comparison shows three panes: the original, the revised and the result, with the differences marked. It catches a changed number in a table, which is the change that matters most and the one the eye misses, because 4250 and 4520 look the same at a glance.",
        "ar": "المقارنة بتعرض تلات أجزاء: الأصل، والمعدل، والنتيجة، والفروق معلّمة. وهي بتمسك رقم اتغير في جدول، وده أهم تغيير وأكتر واحد العين بتفوته، لأن 4250 و4520 بيبانوا زي بعض في نظرة."
       },
       {
        "t": "tbl",
        "head": [
         "Job",
         "Tool"
        ],
        "rows": [
         [
          "what changed between two files",
          "Review, Compare, Compare Documents"
         ],
         [
          "merge two people's edits",
          "Review, Combine"
         ],
         [
          "a clean copy with the changes in",
          "accept all in the comparison result"
         ],
         [
          "see only the changes",
          "Display for Review, All Markup"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "قارن",
         "en": "Comparing"
        },
        "lines": [
         {
          "en": "Review, Compare, Compare Documents.",
          "ar": "Review، Compare، Compare Documents."
         },
         {
          "en": "Original: the file you sent.",
          "ar": "الأصل: الملف اللي بعتّه."
         },
         {
          "en": "Revised: the file that came back.",
          "ar": "المعدل: الملف اللي رجع."
         },
         {
          "en": "Read the changes, then save the result under a new name.",
          "ar": "اقرا التغييرات، وبعدها احفظ النتيجة باسم جديد."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "compare",
          "يقارن"
         ],
         [
          "original",
          "الأصل"
         ],
         [
          "revised",
          "المعدل"
         ],
         [
          "difference",
          "فرق"
         ],
         [
          "merge",
          "يدمج"
         ],
         [
          "version",
          "نسخة"
         ],
         [
          "change",
          "تغيير"
         ],
         [
          "pane",
          "جزء"
         ],
         [
          "result",
          "نتيجة"
         ],
         [
          "accept",
          "يقبل"
         ],
         [
          "reject",
          "يرفض"
         ],
         [
          "review",
          "مراجعة"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Compare needs two files that both exist. If somebody edited the document on your machine and saved over it, there is nothing to compare against, which is why the habit of saving a copy before sending a file matters more than any tool.",
        "ar": "المقارنة محتاجة ملفين موجودين. ولو حد عدل المستند على جهازك وحفظ فوقه، مفيش حاجة تقارن بيها، وعشان كده عادة إنك تحفظ نسخة قبل ما تبعت ملف أهم من أي أداة."
       },
       {
        "t": "p",
        "en": "Save the comparison result under a name that says what it is, like 2026-01-تقرير-مقارنة.docx, and do not send it as the report. It is evidence of what changed, and it carries every deleted word, which is not what a customer should receive.",
        "ar": "احفظ نتيجة المقارنة باسم يقول هي إيه، زي 2026-01-تقرير-مقارنة.docx، ومتبعتهاش كأنها التقرير. هي دليل على اللي اتغير، وفيها كل كلمة اتمسحت، وده مش اللي العميل المفروض يستلمه."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل ما تعتمد نسخة",
         "en": "Before approving a version"
        },
        "lines": [
         {
          "en": "Compare the version you sent with the one that came back.",
          "ar": "قارن النسخة اللي بعتها باللي رجعت."
         },
         {
          "en": "Read the changed numbers, not just the words.",
          "ar": "اقرا الأرقام اللي اتغيرت، مش الكلام بس."
         },
         {
          "en": "Accept what is right, reject what is not.",
          "ar": "اقبل الصح وارفض الغلط."
         },
         {
          "en": "Save the clean copy under the report's own name.",
          "ar": "احفظ النسخة النضيفة باسم التقرير."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "حد عدل ملف من غير تتبع، إزاي تعرف غيّر إيه؟",
         "en": "Someone edited a file without tracking. How do you find out what changed?"
        },
        "opts": [
         "Review ثم Compare Documents",
         "Ctrl+P",
         "F7",
         "Insert ثم Table"
        ],
        "a": 0,
        "why": {
         "ar": "المقارنة بتطلع الفروق.",
         "en": "Compare produces the differences."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "المقارنة بتطلع إيه؟",
         "en": "What does the comparison produce?"
        },
        "opts": [
         "مستند تالت بالفروق معلّمة",
         "ملف PDF",
         "جدول",
         "فهرس"
        ],
        "a": 0,
        "why": {
         "ar": "مستند نتيجة بيوضح التغييرات.",
         "en": "A result document with the changes marked."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "أهم تغيير بيفوت العين في المقارنة:",
         "en": "The change the eye misses most in a comparison:"
        },
        "opts": [
         "رقم في جدول",
         "لون خط",
         "مسافة",
         "حجم صفحة"
        ],
        "a": 0,
        "why": {
         "ar": "4250 و4520 بيبانوا زي بعض.",
         "en": "4,250 and 4,520 look alike."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "نتيجة المقارنة تتبعت للعميل كأنها التقرير؟",
         "en": "Is the comparison result sent to the customer as the report?"
        },
        "opts": [
         "لأ، فيها كل المحذوف",
         "أيوه، أوضح",
         "أيوه، أصغر",
         "مش مهم"
        ],
        "a": 0,
        "why": {
         "ar": "نتيجة المقارنة دليل داخلي.",
         "en": "It is internal evidence."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: المقارنة من Review ثم ___ ثم Compare Documents.",
         "en": "Complete: Comparison is Review, then ___, then Compare Documents."
        },
        "a": [
         "Compare"
        ],
        "why": {
         "ar": "Compare ثم Compare Documents.",
         "en": "Compare, then Compare Documents."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: لازم يكون فيه ملفان: الأصل و___.",
         "en": "Complete: Two files are needed: the original and the ___."
        },
        "a": [
         "المعدل",
         "revised"
        ],
        "why": {
         "ar": "الأصل والمعدل.",
         "en": "The original and the revised."
        }
       }
      ]
     },
     {
      "id": "w50",
      "mins": 13,
      "title": {
       "ar": "عدد الكلمات والإحصاءات",
       "en": "Word count and statistics"
      },
      "goal": {
       "ar": "تعرف عدد كلمات المستند أو جزء منه، وتستخدم الرقم في التقارير والمواعيد.",
       "en": "Get the word count for a document or a selection, and use the number in reports and deadlines."
      },
      "blocks": [
       {
        "t": "p",
        "en": "The status bar shows the word count of the whole document, and clicking it opens the dialog with pages, words, characters and paragraphs. Select a part first and the same dialog counts only the selection, which is how you report the length of one section.",
        "ar": "شريط الحالة بيعرض عدد كلمات المستند كله، والكليك عليه بيفتح نافذة فيها الصفحات والكلمات والحروف والفقرات. ولو حددت جزء الأول، نفس النافذة بتعد الجزء المحدد بس، وبكده تقدر تقول طول قسم واحد."
       },
       {
        "t": "p",
        "en": "Arabic counts differently from English in some tools, so check the number rather than trusting it blindly: a page of Arabic prose is usually 300 to 400 words, and a page of English is about 500. If a report claims 2000 words and has four pages, one of the two numbers is wrong.",
        "ar": "العربي بيتعد بطريقة مختلفة عن الإنجليزي في بعض الأدوات، فراجع الرقم مش تثق فيه على طول: صفحة النص العربي عادة ٣٠٠ لـ ٤٠٠ كلمة، وصفحة الإنجليزي حوالي ٥٠٠. ولو تقرير بيقول ٢٠٠٠ كلمة وفيه أربع صفحات، فحد الرقمين غلط."
       },
       {
        "t": "tbl",
        "head": [
         "Number",
         "Use it for"
        ],
        "rows": [
         [
          "words",
          "a length requirement, a translation price"
         ],
         [
          "characters",
          "a form with a character limit"
         ],
         [
          "pages",
          "a printing estimate"
         ],
         [
          "paragraphs",
          "checking a pasted document"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "عد جزء",
         "en": "Counting a section"
        },
        "lines": [
         {
          "en": "Select the section.",
          "ar": "حدد القسم."
         },
         {
          "en": "Word Count in the status bar.",
          "ar": "Word Count في شريط الحالة."
         },
         {
          "en": "It shows: 612 of 3,480 words.",
          "ar": "بيعرض: ٦١٢ من ٣٤٨٠ كلمة."
         },
         {
          "en": "That is the number for the email.",
          "ar": "ده الرقم اللي تكتبه في الإيميل."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "word count",
          "عدد الكلمات"
         ],
         [
          "characters",
          "حروف"
         ],
         [
          "pages",
          "صفحات"
         ],
         [
          "paragraphs",
          "فقرات"
         ],
         [
          "selection",
          "المحدد"
         ],
         [
          "statistics",
          "إحصاءات"
         ],
         [
          "limit",
          "حد أقصى"
         ],
         [
          "estimate",
          "تقدير"
         ],
         [
          "translation",
          "ترجمة"
         ],
         [
          "length",
          "طول"
         ],
         [
          "status bar",
          "شريط الحالة"
         ],
         [
          "count",
          "يعد"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Word Count includes the text in headers, footers and text boxes only if you tick Include textboxes, footnotes and endnotes. A document that reports fewer words than it visibly has is usually counting a selection rather than the whole file.",
        "ar": "عدّ الكلمات بيشمل نص الترويسة والتذييل ومربعات النص بس لو علّمت على Include textboxes, footnotes and endnotes. والمستند اللي بيقول كلمات أقل من اللي فيه غالبًا بيعد المحدد مش الملف كله."
       },
       {
        "t": "p",
        "en": "For a translation quote, the word count is the price, so count the right thing: the whole document, including the table cells, and agree with the customer whether the numbers in a table count. Getting that wrong at the start of a job is an argument at the end of it.",
        "ar": "في تسعير الترجمة، عدد الكلمات هو السعر، فعد الحاجة الصح: المستند كله، بما فيه خلايا الجداول، واتفق مع العميل إذا الأرقام في الجدول بتتعد. والغلط في أول الشغل بيبقى خلاف في آخره."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل ما تبعت عرض سعر",
         "en": "Before quoting"
        },
        "lines": [
         {
          "en": "Count the whole document, not the first page.",
          "ar": "عد المستند كله مش أول صفحة."
         },
         {
          "en": "Include the tables and the headers.",
          "ar": "اشمل الجداول والترويسات."
         },
         {
          "en": "Write the number in the quote.",
          "ar": "اكتب الرقم في العرض."
         },
         {
          "en": "Say what the number covers.",
          "ar": "قول الرقم بيغطي إيه."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "عدد كلمات جزء محدد:",
         "en": "The word count of a selection:"
        },
        "opts": [
         "تحدد الجزء ثم Word Count",
         "تعد بإيدك",
         "تطبع",
         "تحفظ باسم جديد"
        ],
        "a": 0,
        "why": {
         "ar": "التحديد بيخلي العد للجزء.",
         "en": "A selection makes the count local."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "فين عدد الكلمات بيظهر؟",
         "en": "Where does the word count appear?"
        },
        "opts": [
         "شريط الحالة",
         "الترويسة",
         "الفهرس",
         "الهامش"
        ],
        "a": 0,
        "why": {
         "ar": "شريط الحالة تحت.",
         "en": "The status bar."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "صفحة نص عربي حوالي كام كلمة؟",
         "en": "A page of Arabic prose is about how many words?"
        },
        "opts": [
         "٣٠٠ لـ ٤٠٠",
         "١٠٠",
         "١٠٠٠",
         "٢٠"
        ],
        "a": 0,
        "why": {
         "ar": "صفحة العربي ٣٠٠-٤٠٠ كلمة.",
         "en": "About 300 to 400."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "لتسعير ترجمة، بتعد إيه؟",
         "en": "For a translation quote, what do you count?"
        },
        "opts": [
         "المستند كله بما فيه الجداول",
         "أول صفحة",
         "العناوين بس",
         "الصور"
        ],
        "a": 0,
        "why": {
         "ar": "السعر على المستند كله.",
         "en": "The whole document is the price."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: عشان يشمل مربعات النص، علّم على Include ___.",
         "en": "Complete: To include text boxes, tick Include ___."
        },
        "a": [
         "textboxes"
        ],
        "why": {
         "ar": "Include textboxes.",
         "en": "Include textboxes."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: عدد الحروف مهم لو الاستمارة ليها ___ أقصى.",
         "en": "Complete: Character count matters when a form has a maximum ___."
        },
        "a": [
         "حد",
         "limit"
        ],
        "why": {
         "ar": "الحد الأقصى للحروف.",
         "en": "A character limit."
        }
       }
      ]
     },
     {
      "id": "w51",
      "mins": 15,
      "title": {
       "ar": "مشروع: مراجعة مستند زميل",
       "en": "Project: reviewing a colleague's document"
      },
      "goal": {
       "ar": "تراجع مستند حد تاني بالطريقة الصح: تعليقات محددة، تعديلات متتبعة، وملاحظات مرتبة.",
       "en": "Review someone else's document properly: specific comments, tracked edits, and a clear summary."
      },
      "blocks": [
       {
        "t": "p",
        "en": "A review has three parts: what must change, what could change, and what you liked. Do the first with tracked edits, the second with comments, and the third in the email. A reviewer who only sends a page of marks leaves the writer guessing what was wrong with the rest.",
        "ar": "المراجعة تلات أجزاء: اللي لازم يتغير، واللي ينفع يتغير، واللي عجبك. الأول بتعديلات متتبعة، والتاني بتعليقات، والتالت في الإيميل. والمراجع اللي بيبعت صفحة علامات بس بيسيب الكاتب يخمن إيه الغلط في الباقي."
       },
       {
        "t": "p",
        "en": "Turn on Track Changes before you touch anything, and comment instead of rewriting when the point is the writer's choice. Changing somebody's sentence without a note teaches them nothing, and the next version has the same sentence back.",
        "ar": "شغّل تتبع التغييرات قبل ما تلمس أي حاجة، وعلّق بدل ما تعيد الكتابة لما النقطة اختيار الكاتب. تغيير جملة حد من غير ملاحظة مش بيعلّمه حاجة، والنسخة اللي بعدها بترجع بنفس الجملة."
       },
       {
        "t": "tbl",
        "head": [
         "Finding",
         "How to deliver it"
        ],
        "rows": [
         [
          "a factual error",
          "tracked edit plus a comment saying why"
         ],
         [
          "a wording choice",
          "a comment, no edit"
         ],
         [
          "a missing source",
          "a comment at the claim"
         ],
         [
          "a structural problem",
          "one comment at the top, not ten in the text"
         ],
         [
          "good work",
          "one line in the email"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "مراجعة تقرير",
         "en": "Reviewing a report"
        },
        "lines": [
         {
          "en": "Ctrl+Shift+E to track.",
          "ar": "Ctrl+Shift+E للتتبع."
         },
         {
          "en": "Fix the numbers, comment on the wording.",
          "ar": "صلح الأرقام، وعلّق على الصياغة."
         },
         {
          "en": "One comment at the top about the missing section.",
          "ar": "تعليق واحد في الأول عن القسم الناقص."
         },
         {
          "en": "In the email: three things to fix, one thing that works.",
          "ar": "في الإيميل: تلات حاجات تتصلح، وحاجة شغالة كويس."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "review",
          "مراجعة"
         ],
         [
          "reviewer",
          "مراجع"
         ],
         [
          "tracked edit",
          "تعديل متتبع"
         ],
         [
          "comment",
          "تعليق"
         ],
         [
          "factual",
          "واقعي"
         ],
         [
          "wording",
          "صياغة"
         ],
         [
          "structure",
          "هيكل"
         ],
         [
          "summary",
          "ملخص"
         ],
         [
          "approve",
          "يعتمد"
         ],
         [
          "revise",
          "يراجع"
         ],
         [
          "draft",
          "مسودة"
         ],
         [
          "feedback",
          "ملاحظات"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Say what is right as well as what is wrong. A review that lists nine problems and no strengths reads as an attack, and the writer spends the next version defending instead of fixing. One honest line about what works changes how the other eight are received.",
        "ar": "قول اللي صح كمان مش اللي غلط بس. المراجعة اللي بتعد تسع مشاكل ومن غير أي نقطة قوة بتتقرا كهجوم، والكاتب بيصرف النسخة اللي بعدها يدافع بدل ما يصلح. وسطر واحد صادق عن اللي شغال بيغيّر طريقة استقبال التمانية التانيين."
       },
       {
        "t": "p",
        "en": "Give the review a deadline in the email, and keep to it. A document waiting for a review stops a whole job, and the most useful thing a reviewer can say early is I will send this back by Thursday at noon.",
        "ar": "حدد ميعاد للمراجعة في الإيميل والتزم بيه. والمستند اللي مستني مراجعة بيوقف شغل كامل، وأهم حاجة المراجع يقولها بدري: هبعت الرد قبل الخميس الضهر."
       },
       {
        "t": "ex",
        "title": {
         "ar": "إيميل المراجعة",
         "en": "The review email"
        },
        "lines": [
         {
          "en": "شكرًا على المسودة. راجعتها كلها بتعديلات متتبعة.",
          "ar": "شكرًا على المسودة. راجعتها كلها بتعديلات متتبعة."
         },
         {
          "en": "تلات حاجات محتاجة تتصلح: الأرقام في جدول 1، تاريخ الغلاف، ومصدر الفقرة الثالثة.",
          "ar": "تلات حاجات محتاجة تتصلح: الأرقام في جدول 1، تاريخ الغلاف، ومصدر الفقرة الثالثة."
         },
         {
          "en": "وفيه تعليقين على الصياغة، مش لازم تاخدهم.",
          "ar": "وفيه تعليقين على الصياغة، مش لازم تاخدهم."
         },
         {
          "en": "الترتيب ممتاز والفهرس واضح.",
          "ar": "الترتيب ممتاز والفهرس واضح."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "مسودة تقرير الشهر",
         "en": "This month's draft report"
        },
        "q": {
         "ar": "شغّل تتبع التغييرات قبل ما تعدل.",
         "en": "Turn on Track Changes before editing."
        },
        "need": {
         "comment": true
        },
        "why": {
         "ar": "التعليق بيسيب ملاحظة واضحة لصاحب المستند من غير ما تغيّر كلامه، وده أسلوب المراجعة.",
         "en": "A comment leaves a clear note for the writer without rewriting their words."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "المراجعة بتتسلم إزاي؟",
         "en": "How is a review delivered?"
        },
        "opts": [
         "تعديلات متتبعة وتعليقات وملخص في الإيميل",
         "ملف جديد من غير علامات",
         "مكالمة بس",
         "صورة من الصفحات"
        ],
        "a": 0,
        "why": {
         "ar": "التلاتة مع بعض بيغطوا كل حاجة.",
         "en": "All three together cover it."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "اختيار صياغة مش غلط، بتعمله إزاي؟",
         "en": "A wording choice that is not wrong. How do you raise it?"
        },
        "opts": [
         "تعليق من غير تعديل",
         "تعديل متتبع",
         "تمسح الجملة",
         "متقولش حاجة"
        ],
        "a": 0,
        "why": {
         "ar": "التعليق بيسيب القرار للكاتب.",
         "en": "A comment leaves the decision to the writer."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "مشكلة في الهيكل كله، الأفضل:",
         "en": "A problem with the whole structure. Best:"
        },
        "opts": [
         "تعليق واحد في الأول",
         "عشر تعليقات في النص",
         "تعديل كل صفحة",
         "متقولش حاجة"
        ],
        "a": 0,
        "why": {
         "ar": "تعليق واحد بيشرح المشكلة مرة.",
         "en": "One comment explains it once."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: لازم تقول حاجة عن اللي ___ كمان، مش الغلط بس.",
         "en": "Complete: You must also say what ___ , not only what is wrong."
        },
        "a": [
         "صح",
         "works",
         "right"
        ],
        "why": {
         "ar": "اللي صح بيسهل استقبال الملاحظات.",
         "en": "What works makes the notes land."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: حدد ___ للمراجعة في الإيميل.",
         "en": "Complete: Give the review a ___ in the email."
        },
        "a": [
         "ميعاد",
         "deadline"
        ],
        "why": {
         "ar": "الميعاد بيمنع تعطيل الشغل.",
         "en": "A deadline stops the job stalling."
        }
       }
      ]
     }
    ]
   },
   {
    "id": "w-u11",
    "title": {
     "ar": "الوحدة 11 — القوالب والدمج البريدي",
     "en": "Unit 11 — Templates and mail merge"
    },
    "lessons": [
     {
      "id": "w52",
      "mins": 14,
      "title": {
       "ar": "القوالب: مستند جاهز لكل مرة",
       "en": "Templates: a document ready each time"
      },
      "goal": {
       "ar": "تحفظ مستند كقالب وتستخدمه كل مرة، فمتبدأش من صفحة فاضية.",
       "en": "Save a document as a template and start from it each time instead of a blank page."
      },
      "blocks": [
       {
        "t": "p",
        "en": "A template is a document with everything already in place: the letterhead, the fonts, the margins, the signature block, the table that is always the same. You open it, type the new content, and save as a document. The template itself is never changed by that.",
        "ar": "القالب مستند كل حاجة فيه متظبطة خلاص: الترويسة والخطوط والهوامش وبلوك التوقيع والجدول اللي دايمًا زي بعضه. بتفتحه، تكتب الجديد، وتحفظ كمستند. والقالب نفسه مش بيتغير بكده."
       },
       {
        "t": "p",
        "en": "To make one, open the document you like and use File, Save As, then choose Word Template (*.dotx) in the type list. Word puts it in the Custom Office Templates folder, and from then on it appears under File, New, Personal. The .dotx is not a document: double clicking it opens a copy.",
        "ar": "عشان تعمله، افتح المستند اللي عاجبك واستخدم File، Save As، وبعدها اختار Word Template (*.dotx) من قايمة النوع. ووورد بيحطه في فولدر Custom Office Templates، ومن ساعتها بيظهر تحت File، New، Personal. والـ dotx مش مستند: الدبل كليك عليه بيفتح نسخة."
       },
       {
        "t": "tbl",
        "head": [
         "Type",
         "Extension",
         "Behaviour"
        ],
        "rows": [
         [
          "Document",
          ".docx",
          "opens itself and edits itself"
         ],
         [
          "Template",
          ".dotx",
          "opens a new copy every time"
         ],
         [
          "Macro template",
          ".dotm",
          "a template that can run macros"
         ],
         [
          "PDF",
          ".pdf",
          "a finished copy, not editable"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "قالب خطاب",
         "en": "A letter template"
        },
        "lines": [
         {
          "en": "Build one letter that is right.",
          "ar": "ابني خطاب واحد مظبوط."
         },
         {
          "en": "File, Save As, Word Template.",
          "ar": "File، Save As، Word Template."
         },
         {
          "en": "Name it: خطاب-رسمي-المركز.dotx",
          "ar": "سميه: خطاب-رسمي-المركز.dotx"
         },
         {
          "en": "Next time: File, New, Personal, and it opens a copy.",
          "ar": "المرة الجاية: File، New، Personal، ويفتح نسخة."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "template",
          "قالب"
         ],
         [
          "save as",
          "حفظ باسم"
         ],
         [
          "dotx",
          "صيغة القالب"
         ],
         [
          "personal",
          "شخصي"
         ],
         [
          "reuse",
          "يعيد الاستخدام"
         ],
         [
          "boilerplate",
          "نص ثابت"
         ],
         [
          "letterhead",
          "ترويسة"
         ],
         [
          "consistent",
          "متسق"
         ],
         [
          "copy",
          "نسخة"
         ],
         [
          "folder",
          "مجلد"
         ],
         [
          "standard",
          "قياسي"
         ],
         [
          "editable",
          "قابل للتعديل"
         ]
        ]
       },
       {
        "t": "note",
        "en": "If you edit the .dotx by mistake, every future document changes with it. When you open a template and start typing, use Save As immediately and save as .docx; the template stays as it was, and the letter becomes a document.",
        "ar": "لو عدلت الـ dotx بالغلط، كل مستند جاي بيتغير معاه. ولما تفتح قالب وتبدأ تكتب، استخدم Save As على طول واحفظ كـ docx؛ القالب بيفضل زي ما هو، والخطاب يبقى مستند."
       },
       {
        "t": "p",
        "en": "The centre needs three templates and no more: an official letter, a certificate and an attendance sheet. Three templates that everybody uses beat twenty that nobody can find, and each one saves the ten minutes spent fixing margins and headers every time.",
        "ar": "المركز محتاج تلات قوالب مش أكتر: خطاب رسمي، وشهادة، وكشف حضور. وتلات قوالب الكل بيستخدمها أحسن من عشرين محدش بيلاقيهم، وكل واحد بيوفر العشر دقايق اللي بتتصرف في ظبط الهوامش والترويسات كل مرة."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل ما تعتمد القالب",
         "en": "Before approving a template"
        },
        "lines": [
         {
          "en": "Print one page from the template.",
          "ar": "اطبع صفحة من القالب."
         },
         {
          "en": "Check the header, the margins and the fonts.",
          "ar": "راجع الترويسة والهوامش والخطوط."
         },
         {
          "en": "Check it opens a copy, not the original.",
          "ar": "اتأكد إنه بيفتح نسخة مش الأصل."
         },
         {
          "en": "Write one line on how to use it.",
          "ar": "اكتب سطر واحد عن طريقة استخدامه."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "القالب بيحفظ بصيغة:",
         "en": "A template is saved as:"
        },
        "opts": [
         ".dotx",
         ".docx",
         ".pdf",
         ".txt"
        ],
        "a": 0,
        "why": {
         "ar": "القالب .dotx.",
         "en": "Templates are .dotx."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "لو دبل كليك على قالب، بيفتح إيه؟",
         "en": "Double clicking a template opens what?"
        },
        "opts": [
         "نسخة جديدة",
         "القالب نفسه للتعديل",
         "ملف PDF",
         "لا شيء"
        ],
        "a": 0,
        "why": {
         "ar": "القالب بيفتح نسخة.",
         "en": "A template opens a copy."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "ليه القوالب مفيدة؟",
         "en": "Why are templates useful?"
        },
        "opts": [
         "بتوفر تظبيط التنسيق كل مرة",
         "بتكبر الملف",
         "بتغير الخط",
         "بتمنع الطباعة"
        ],
        "a": 0,
        "why": {
         "ar": "التنسيق جاهز فمفيش وقت بيتصرف.",
         "en": "The format is ready, so no time is spent on it."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عدلت القالب بالغلط، النتيجة:",
         "en": "You edited the template by mistake. The result:"
        },
        "opts": [
         "كل مستند جاي بيتغير معاه",
         "مفيش حاجة",
         "الملف يتمسح",
         "الطباعة تتوقف"
        ],
        "a": 0,
        "why": {
         "ar": "القالب أساس كل نسخة جديدة.",
         "en": "The template is the base of every copy."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: القوالب بتظهر تحت File ثم New ثم ___.",
         "en": "Complete: Templates appear under File, New, then ___."
        },
        "a": [
         "Personal"
        ],
        "why": {
         "ar": "Personal هو قسم القوالب الشخصية.",
         "en": "Personal holds your own templates."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: بعد ما تفتح القالب، احفظه كـ ___.",
         "en": "Complete: After opening the template, save it as ___."
        },
        "a": [
         "docx",
         "document"
        ],
        "why": {
         "ar": "تحفظه مستند عشان القالب ميتغيرش.",
         "en": "Save as a document so the template stays."
        }
       }
      ]
     },
     {
      "id": "w53",
      "mins": 15,
      "title": {
       "ar": "الدمج البريدي: الفكرة",
       "en": "Mail merge: the idea"
      },
      "goal": {
       "ar": "تفهم الدمج البريدي وتعمل خطاب واحد يتكرر بأسماء مختلفة من جدول بيانات.",
       "en": "Understand mail merge and produce one letter repeated with different names from a data table."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Mail merge makes one document and produces many copies, each with different data: a certificate for thirty students, an invitation for forty guests, a letter for every supplier. The document holds the fixed words and the fields; the data table holds the names.",
        "ar": "الدمج البريدي بيعمل مستند واحد ويطلع منه نسخ كتير، كل واحدة ببيانات مختلفة: شهادة لتلاتين طالب، ودعوة لأربعين ضيف، وخطاب لكل مورد. المستند فيه الكلام الثابت والحقول؛ وجدول البيانات فيه الأسماء."
       },
       {
        "t": "p",
        "en": "It has three parts and they are always the same three: the main document (what every copy looks like), the data source (a table with a column per field), and the merge itself (which produces the copies). Learn the three names and the rest of the feature makes sense.",
        "ar": "ليه تلات أجزاء وهما دايمًا نفس التلاتة: المستند الرئيسي (شكل كل نسخة)، ومصدر البيانات (جدول فيه عمود لكل حقل)، والدمج نفسه (اللي بيطلع النسخ). اتعلم التلات أسماء والباقي بيبقى مفهوم."
       },
       {
        "t": "tbl",
        "head": [
         "Part",
         "What it is",
         "Example"
        ],
        "rows": [
         [
          "Main document",
          "the letter with fields in it",
          "شهادة تقدير لـ «الاسم»"
         ],
         [
          "Data source",
          "a table, one row per person",
          "الاسم | الدورة | التقدير"
         ],
         [
          "Merge",
          "the step that makes the copies",
          "30 pages, one per student"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "شهادة لتلاتين",
         "en": "Thirty certificates"
        },
        "lines": [
         {
          "en": "Type the certificate once, with the name missing.",
          "ar": "اكتب الشهادة مرة، والاسم ناقص."
         },
         {
          "en": "Put a field where the name goes.",
          "ar": "حط حقل مكان الاسم."
         },
         {
          "en": "Point at a table of thirty names.",
          "ar": "وصّله بجدول فيه تلاتين اسم."
         },
         {
          "en": "Merge, and you have thirty pages.",
          "ar": "ادمج، ويطلعلك تلاتين صفحة."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "mail merge",
          "الدمج البريدي"
         ],
         [
          "main document",
          "المستند الرئيسي"
         ],
         [
          "data source",
          "مصدر البيانات"
         ],
         [
          "field",
          "حقل"
         ],
         [
          "merge",
          "يدمج"
         ],
         [
          "record",
          "سجل"
         ],
         [
          "recipient",
          "مستلم"
         ],
         [
          "column",
          "عمود"
         ],
         [
          "preview",
          "معاينة"
         ],
         [
          "finish",
          "ينهي"
         ],
         [
          "envelope",
          "ظرف"
         ],
         [
          "label",
          "ملصق"
         ]
        ]
       },
       {
        "t": "note",
        "en": "The data source must be a clean table: one row per person, one column per fact, no merged cells and no empty rows in the middle. A merged cell in a mail merge table produces a missing name in the middle of the certificates, and you find it after printing.",
        "ar": "مصدر البيانات لازم يكون جدول نضيف: صف لكل شخص، وعمود لكل حقيقة، ومن غير خلايا مدمجة ولا صفوف فاضية في النص. والخانة المدمجة في جدول الدمج بتطلع اسم ناقص في نص الشهادات، وبتكتشفه بعد الطباعة."
       },
       {
        "t": "p",
        "en": "Do one test merge before the real one: merge only the first three records, print them, and read them. A field that shows «الاسم» instead of the name, or a date in the wrong format, is found in three pages instead of thirty.",
        "ar": "اعمل دمج تجربة قبل الحقيقي: ادمج أول تلات سجلات بس، اطبعهم، واقراهم. والحقل اللي بيظهر «الاسم» بدل الاسم، أو التاريخ بصيغة غلط، بيتلقط في تلات صفحات بدل تلاتين."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل الدمج الكبير",
         "en": "Before the big merge"
        },
        "lines": [
         {
          "en": "Check the table has no empty rows.",
          "ar": "اتأكد إن الجدول مفيهوش صفوف فاضية."
         },
         {
          "en": "Merge the first three only.",
          "ar": "ادمج أول تلاتة بس."
         },
         {
          "en": "Read them on paper.",
          "ar": "اقراهم على ورق."
         },
         {
          "en": "Then merge all and save the result.",
          "ar": "وبعدها ادمج الكل واحفظ النتيجة."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "الدمج البريدي بيعمل إيه؟",
         "en": "What does mail merge do?"
        },
        "opts": [
         "مستند واحد يطلع منه نسخ ببيانات مختلفة",
         "يدمج مستندين",
         "يضغط الصور",
         "يترجم النص"
        ],
        "a": 0,
        "why": {
         "ar": "نسخ كتير من مستند واحد.",
         "en": "Many copies from one document."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "أجزاء الدمج التلاتة:",
         "en": "The three parts of a merge:"
        },
        "opts": [
         "المستند الرئيسي ومصدر البيانات والدمج",
         "الخط والصورة والجدول",
         "الغلاف والفهرس والمراجع",
         "الترويسة والتذييل والهوامش"
        ],
        "a": 0,
        "why": {
         "ar": "المستند والمصدر والدمج.",
         "en": "Main document, data source, merge."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "مصدر البيانات لازم يكون:",
         "en": "The data source must be:"
        },
        "opts": [
         "جدول نضيف بصف لكل شخص",
         "نص عادي",
         "صورة",
         "مستند PDF"
        ],
        "a": 0,
        "why": {
         "ar": "جدول بصفوف وأعمدة واضحة.",
         "en": "A clean table, one row per person."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "قبل الدمج الكبير، تعمل إيه؟",
         "en": "Before the full merge, what do you do?"
        },
        "opts": [
         "دمج تجربة لأول تلاتة",
         "تطبع كل حاجة",
         "تحذف الجدول",
         "تغيّر الخط"
        ],
        "a": 0,
        "why": {
         "ar": "التجربة بتلقط الغلط بدري.",
         "en": "A test catches errors early."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الأسماء بتيجي من ___ البيانات.",
         "en": "Complete: The names come from the data ___."
        },
        "a": [
         "source",
         "مصدر"
        ],
        "why": {
         "ar": "مصدر البيانات.",
         "en": "The data source."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: المكان اللي بيتحط فيه الاسم في المستند اسمه ___.",
         "en": "Complete: The place where the name goes in the document is a ___."
        },
        "a": [
         "field",
         "حقل"
        ],
        "why": {
         "ar": "الحقل بيتبدل بالبيانات.",
         "en": "A field is replaced by the data."
        }
       }
      ]
     },
     {
      "id": "w54",
      "mins": 15,
      "title": {
       "ar": "مصدر البيانات: جدول من إكسل",
       "en": "The data source: a table from Excel"
      },
      "goal": {
       "ar": "تجهّز جدول بيانات صح للدمج، وتعرف ليه عناوين الأعمدة هي أهم سطر فيه.",
       "en": "Prepare a data table properly for a merge, and understand why the column headings are its most important row."
      },
      "blocks": [
       {
        "t": "p",
        "en": "The data source is usually an Excel sheet or a Word table. The first row is the headings: الاسم، الدورة، التاريخ، التقدير. Each heading becomes a field name in the merge, so a heading with a space or a slash in it creates a field that is hard to insert and easy to break.",
        "ar": "مصدر البيانات عادة شيت إكسل أو جدول وورد. والصف الأول هو العناوين: الاسم، الدورة، التاريخ، التقدير. وكل عنوان بيبقى اسم حقل في الدمج، فالعنوان اللي فيه مسافة أو شرطة مائلة بيعمل حقل صعب إدراجه وسهل يبوظ."
       },
       {
        "t": "p",
        "en": "One row per recipient, and every cell filled or deliberately empty. A row that is half filled becomes a certificate with a missing course name, and a row that is entirely empty becomes a blank page in the middle of the pile.",
        "ar": "صف لكل مستلم، وكل خانة مليانة أو فاضية بقصد. والصف النص مليان بيطلع شهادة من غير اسم دورة، والصف الفاضي كله بيطلع صفحة فاضية في نص الرزمة."
       },
       {
        "t": "tbl",
        "head": [
         "Good heading",
         "Bad heading",
         "Why"
        ],
        "rows": [
         [
          "الاسم",
          "اسم الطالب / الاسم",
          "a slash breaks the field name"
         ],
         [
          "التاريخ",
          "تاريخ التسليم ",
          "a trailing space makes a second field"
         ],
         [
          "التقدير",
          "التقدير (من 100)",
          "brackets are read as part of the name"
         ],
         [
          "الجوال",
          "Phone No.",
          "keep one language for the headings"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "جدول جاهز للدمج",
         "en": "A table ready to merge"
        },
        "lines": [
         {
          "en": "Row 1: الاسم | الدورة | التاريخ | التقدير",
          "ar": "صف ١: الاسم | الدورة | التاريخ | التقدير"
         },
         {
          "en": "Row 2: أحمد علي | صيانة | 2026-01-15 | ممتاز",
          "ar": "صف ٢: أحمد علي | صيانة | 2026-01-15 | ممتاز"
         },
         {
          "en": "Row 3: سارة محمد | حاسب | 2026-01-15 | جيد جدًا",
          "ar": "صف ٣: سارة محمد | حاسب | 2026-01-15 | جيد جدًا"
         },
         {
          "en": "No merged cells, no empty rows, no blank columns.",
          "ar": "من غير خلايا مدمجة ولا صفوف فاضية ولا أعمدة فاضية."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "data source",
          "مصدر البيانات"
         ],
         [
          "heading",
          "عنوان العمود"
         ],
         [
          "record",
          "سجل"
         ],
         [
          "row",
          "صف"
         ],
         [
          "column",
          "عمود"
         ],
         [
          "field name",
          "اسم الحقل"
         ],
         [
          "blank",
          "فاضي"
         ],
         [
          "format",
          "تنسيق"
         ],
         [
          "date",
          "تاريخ"
         ],
         [
          "import",
          "يستورد"
         ],
         [
          "sheet",
          "ورقة"
         ],
         [
          "list",
          "قايمة"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Dates in a data source should be real dates, not text. A cell typed as 15/1/2026 may arrive in the certificate as 15 January 2026 or as 46207, depending on the format, so set the column to a date format and check one merge before printing thirty.",
        "ar": "التواريخ في مصدر البيانات لازم تكون تواريخ حقيقية مش نص. والخانة المكتوبة 15/1/2026 ممكن توصل في الشهادة 15 يناير 2026 أو 46207، على حسب التنسيق، فظبط العمود على تنسيق تاريخ واختبر دمج واحد قبل ما تطبع تلاتين."
       },
       {
        "t": "p",
        "en": "Keep the data table in one file that nobody edits while the merge runs, and keep a copy of it with the merged output. Six months later, the question will be who received which certificate, and the table is the only thing that answers it.",
        "ar": "سيب جدول البيانات في ملف واحد محدش بيعدله وانت بتدمج، واحفظ نسخة منه مع الناتج. وبعد ست شهور، السؤال هيبقى مين استلم أنهي شهادة، والجدول هو الحاجة الوحيدة اللي بتجاوب."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل الدمج",
         "en": "Before merging"
        },
        "lines": [
         {
          "en": "Headings in row one, no spaces.",
          "ar": "العناوين في الصف الأول، من غير مسافات."
         },
         {
          "en": "One row per person.",
          "ar": "صف لكل شخص."
         },
         {
          "en": "Dates as real dates.",
          "ar": "التواريخ تواريخ حقيقية."
         },
         {
          "en": "Save the table with the output.",
          "ar": "احفظ الجدول مع الناتج."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "الصف الأول في مصدر البيانات إيه؟",
         "en": "What is the first row of a data source?"
        },
        "opts": [
         "عناوين الأعمدة",
         "أول اسم",
         "سطر فاضي",
         "التاريخ"
        ],
        "a": 0,
        "why": {
         "ar": "العناوين بتبقى أسماء الحقول.",
         "en": "The headings become field names."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عنوان عمود فيه شرطة مائلة، المشكلة:",
         "en": "A column heading with a slash. The problem:"
        },
        "opts": [
         "اسم الحقل بيبقى صعب ويبوظ",
         "الملف يكبّر",
         "الطباعة تبطأ",
         "الفهرس يختفي"
        ],
        "a": 0,
        "why": {
         "ar": "الشرطة بتكسر اسم الحقل.",
         "en": "It breaks the field name."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "صف فاضي في نص الجدول بيعمل إيه؟",
         "en": "An empty row in the middle of the table does what?"
        },
        "opts": [
         "صفحة فاضية في الناتج",
         "خطأ في الطباعة",
         "يحذف الجدول",
         "يغيّر الخط"
        ],
        "a": 0,
        "why": {
         "ar": "الصف الفاضي بيطلع نسخة فاضية.",
         "en": "It produces a blank copy."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "تواريخ الدمج لازم تكون:",
         "en": "Merge dates must be:"
        },
        "opts": [
         "تواريخ حقيقية مش نص",
         "نص عادي",
         "أرقام عشوائية",
         "من غير تاريخ"
        ],
        "a": 0,
        "why": {
         "ar": "النص بيتنسخ زي ما هو أو يتحول رقم.",
         "en": "Text either copies as is or turns into a number."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: صف لكل ___.",
         "en": "Complete: One row per ___."
        },
        "a": [
         "مستلم",
         "recipient",
         "person"
        ],
        "why": {
         "ar": "صف لكل شخص.",
         "en": "One row per person."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: احفظ ___ البيانات مع الناتج.",
         "en": "Complete: Save the data ___ with the output."
        },
        "a": [
         "جدول",
         "table",
         "source"
        ],
        "why": {
         "ar": "الجدول هو السجل.",
         "en": "The table is the record."
        }
       }
      ]
     },
     {
      "id": "w55",
      "mins": 15,
      "title": {
       "ar": "دمج الشهادات: من المستند للناتج",
       "en": "Merging certificates: from document to output"
      },
      "goal": {
       "ar": "تعمل شهادات مدموجة كاملة بالخطوات، وتخرج ملف جاهز للطباعة.",
       "en": "Produce complete merged certificates step by step, and finish with a file ready to print."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Start from the finished certificate, not from the merge: design one certificate with a placeholder name, and only when it looks right, replace the name with a field. Designing while merging is how a certificate ends up with the name in the wrong corner.",
        "ar": "ابدأ من الشهادة الجاهزة مش من الدمج: صمم شهادة واحدة باسم مؤقت، ولما شكلها يظبط، بدّل الاسم بحقل. والتصميم وانت بتدمج هو اللي بيخلي الاسم يطلع في الركن الغلط."
       },
       {
        "t": "p",
        "en": "The steps are on Mailings: Start Mail Merge, then Letters or Envelopes, then Select Recipients, then Insert Merge Field where the name goes, then Preview Results to check, then Finish and Merge. Each step has one button, and the order is the whole trick.",
        "ar": "الخطوات في تبويب Mailings: Start Mail Merge، وبعدها Letters أو Envelopes، وبعدها Select Recipients، وبعدها Insert Merge Field مكان الاسم، وبعدها Preview Results للمراجعة، وبعدها Finish and Merge. كل خطوة ليها زرار واحد، والترتيب هو الحيلة كلها."
       },
       {
        "t": "tbl",
        "head": [
         "Step",
         "Button",
         "Result"
        ],
        "rows": [
         [
          "1",
          "Start Mail Merge, Letters",
          "the document type"
         ],
         [
          "2",
          "Select Recipients, Use an Existing List",
          "the data is attached"
         ],
         [
          "3",
          "Insert Merge Field",
          "«الاسم» appears where the name goes"
         ],
         [
          "4",
          "Preview Results",
          "you see a real name"
         ],
         [
          "5",
          "Finish and Merge, Edit Individual Documents",
          "all copies in one file"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "شهادة مدموجة",
         "en": "A merged certificate"
        },
        "lines": [
         {
          "en": "Design the certificate, leave the name blank.",
          "ar": "صمم الشهادة، وسيب الاسم فاضي."
         },
         {
          "en": "Mailings, Start Mail Merge, Letters.",
          "ar": "Mailings، Start Mail Merge، Letters."
         },
         {
          "en": "Select Recipients, the Excel file.",
          "ar": "Select Recipients، ملف إكسل."
         },
         {
          "en": "Insert the name field, then Preview.",
          "ar": "أدرج حقل الاسم، وبعدها Preview."
         },
         {
          "en": "Finish and Merge, Edit Individual Documents.",
          "ar": "Finish and Merge، Edit Individual Documents."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "mailings",
          "المراسلات"
         ],
         [
          "start mail merge",
          "بدء الدمج"
         ],
         [
          "select recipients",
          "اختيار المستلمين"
         ],
         [
          "merge field",
          "حقل الدمج"
         ],
         [
          "preview",
          "معاينة"
         ],
         [
          "finish",
          "إنهاء"
         ],
         [
          "individual documents",
          "مستندات منفصلة"
         ],
         [
          "certificate",
          "شهادة"
         ],
         [
          "placeholder",
          "نص مؤقت"
         ],
         [
          "output",
          "ناتج"
         ],
         [
          "print",
          "طباعة"
         ],
         [
          "batch",
          "دفعة"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Edit Individual Documents gives you one long document with every certificate, which is what you want for printing and for checking. Sending to the printer directly from the merge is faster and leaves you with no copy to check.",
        "ar": "Edit Individual Documents بيديك مستند واحد طويل فيه كل الشهادات، وده اللي انت عايزه للطباعة وللمراجعة. والإرسال للطابعة على طول من الدمج أسرع وبيسيبك من غير نسخة تراجعها."
       },
       {
        "t": "p",
        "en": "Check the output page by page for the three things that go wrong: a name that is too long for the line, a name that came out empty, and a page that lost its border or its logo because the field pushed the layout. Fix the certificate once and merge again, and every copy is right.",
        "ar": "راجع الناتج صفحة صفحة على التلات حاجات اللي بتغلط: اسم طويل على السطر، واسم طلع فاضي، وصفحة ضاع منها الإطار أو الشعار لأن الحقل زق التخطيط. صلح الشهادة مرة وادمج تاني، وكل النسخ تطلع صح."
       },
       {
        "t": "ex",
        "title": {
         "ar": "فحص الناتج",
         "en": "Checking the output"
        },
        "lines": [
         {
          "en": "Count the pages: it must equal the rows.",
          "ar": "عد الصفحات: لازم تساوي عدد الصفوف."
         },
         {
          "en": "Read the first, the middle and the last.",
          "ar": "اقرا الأولى والوسطى والأخيرة."
         },
         {
          "en": "Check a long name does not break the line.",
          "ar": "اتأكد إن الاسم الطويل مش بيكسر السطر."
         },
         {
          "en": "Save as 2026-01-شهادات-يناير.docx.",
          "ar": "احفظ باسم 2026-01-شهادات-يناير.docx."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "تبدأ الشهادة إزاي؟",
         "en": "How do you start the certificate?"
        },
        "opts": [
         "تصممها كاملة وبعدها تحط الحقل",
         "تبدأ بالدمج",
         "تبدأ بالطباعة",
         "تبدأ بالجدول"
        ],
        "a": 0,
        "why": {
         "ar": "التصميم الأول وبعدها الحقل.",
         "en": "Design first, then the field."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "أدوات الدمج في أنهي تبويب؟",
         "en": "Which tab holds the merge tools?"
        },
        "opts": [
         "Mailings",
         "Home",
         "Review",
         "View"
        ],
        "a": 0,
        "why": {
         "ar": "تبويب Mailings.",
         "en": "The Mailings tab."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز كل الشهادات في ملف واحد تراجعه:",
         "en": "You want all certificates in one file to check:"
        },
        "opts": [
         "Edit Individual Documents",
         "Send to printer",
         "Save as template",
         "Print preview only"
        ],
        "a": 0,
        "why": {
         "ar": "Edit Individual Documents بيجمعهم.",
         "en": "Edit Individual Documents collects them."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "اسم طويل كسر السطر، الحل:",
         "en": "A long name broke the line. The fix:"
        },
        "opts": [
         "تصلح الشهادة مرة وتعيد الدمج",
         "تصلح كل صفحة لوحدها",
         "تطبع كده",
         "تحذف الاسم"
        ],
        "a": 0,
        "why": {
         "ar": "الصلح في الأصل بيسري على الكل.",
         "en": "Fixing the source fixes every copy."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: قبل الدمج الكبير بنستخدم Preview ___.",
         "en": "Complete: Before the full merge we use Preview ___."
        },
        "a": [
         "Results"
        ],
        "why": {
         "ar": "Preview Results.",
         "en": "Preview Results."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: عدد الصفحات لازم يساوي عدد ___ الجدول.",
         "en": "Complete: The page count must equal the number of table ___."
        },
        "a": [
         "صفوف",
         "rows"
        ],
        "why": {
         "ar": "صف لكل مستلم.",
         "en": "One row per recipient."
        }
       }
      ]
     },
     {
      "id": "w56",
      "mins": 14,
      "title": {
       "ar": "دمج الملصقات والظروف",
       "en": "Merging labels and envelopes"
      },
      "goal": {
       "ar": "تطبع ملصقات عناوين وظروف مدموجة من نفس جدول البيانات.",
       "en": "Print address labels and merged envelopes from the same data table."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Labels and envelopes are the same merge with a different page: Start Mail Merge, then Labels, and choose the label sheet you actually bought (A4, 3 by 8, for example). The size on the packet is the size you must pick, or the addresses land between the labels.",
        "ar": "الملصقات والظروف نفس الدمج بصفحة مختلفة: Start Mail Merge، وبعدها Labels، وتختار مقاس ورقة الملصقات اللي اشتريتها فعلًا (A4، ٣×٨ مثلًا). والمقاس اللي على العلبة هو اللي لازم تختاره، وإلا العناوين تنزل بين الملصقات."
       },
       {
        "t": "p",
        "en": "Word shows the label grid as a table. Put the fields inside the first cell, then use Update Labels so every cell gets the same fields. Without that button you merge one label per page, which looks right in preview and wastes a sheet per address.",
        "ar": "وورد بيعرض شبكة الملصقات كجدول. حط الحقول جوّا أول خانة، وبعدها استخدم Update Labels عشان كل خانة تاخد نفس الحقول. ومن غير الزرار ده بتدمج ملصق واحد في كل صفحة، وده بيبان صح في المعاينة وبيضيع ورقة لكل عنوان."
       },
       {
        "t": "tbl",
        "head": [
         "Job",
         "Setting"
        ],
        "rows": [
         [
          "address labels",
          "Start Mail Merge, Labels, then the sheet size"
         ],
         [
          "envelopes",
          "Start Mail Merge, Envelopes, then the envelope size"
         ],
         [
          "one label per cell",
          "Update Labels"
         ],
         [
          "the same address twice on a sheet",
          "copy the fields into the next cell"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "ملصقات دعوة",
         "en": "Invitation labels"
        },
        "lines": [
         {
          "en": "Start Mail Merge, Labels, A4 3x8.",
          "ar": "Start Mail Merge، Labels، A4 3×8."
         },
         {
          "en": "Fields in the first cell: الاسم، العنوان.",
          "ar": "الحقول في أول خانة: الاسم، العنوان."
         },
         {
          "en": "Update Labels so all 24 cells match.",
          "ar": "Update Labels عشان الـ ٢٤ خانة تتطابق."
         },
         {
          "en": "Preview, then merge.",
          "ar": "معاينة، وبعدها دمج."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "label",
          "ملصق"
         ],
         [
          "envelope",
          "ظرف"
         ],
         [
          "sheet",
          "ورقة"
         ],
         [
          "grid",
          "شبكة"
         ],
         [
          "cell",
          "خلية"
         ],
         [
          "address",
          "عنوان"
         ],
         [
          "update labels",
          "تحديث الملصقات"
         ],
         [
          "preview",
          "معاينة"
         ],
         [
          "print",
          "طباعة"
         ],
         [
          "size",
          "مقاس"
         ],
         [
          "merge",
          "يدمج"
         ],
         [
          "sheet size",
          "مقاس الورقة"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Print one sheet of labels on plain paper first and hold it against the label sheet. If the rows sit half a centimetre high, the page margins are wrong, and every sheet after it is wasted. One test sheet saves a packet.",
        "ar": "اطبع ورقة ملصقات على ورق عادي الأول وقارنها بورقة الملصقات. ولو الصفوف طلعت نص سنتيمتر لفوق، فالهوامش غلط، وكل ورقة بعدها بتضيع. ورقة تجربة واحدة بتوفر علبة."
       },
       {
        "t": "p",
        "en": "For a certificate or an envelope that needs the recipient's name in a specific place, the envelope size and the margin are what control it, not the text box you drag. Set the envelope size, then type in the address area, and the position stays for every copy.",
        "ar": "لشهادة أو ظرف محتاج اسم المستلم في مكان محدد، مقاس الظرف والهامش هما اللي بيتحكموا، مش مربع النص اللي بتسحبه. ظبط مقاس الظرف، وبعدها اكتب في منطقة العنوان، والمكان بيفضل ثابت في كل نسخة."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل الطباعة",
         "en": "Before printing"
        },
        "lines": [
         {
          "en": "Test sheet on plain paper.",
          "ar": "ورقة تجربة على ورق عادي."
         },
         {
          "en": "Compare it with a real label sheet.",
          "ar": "قارنها بورقة ملصقات حقيقية."
         },
         {
          "en": "Adjust the margins by a few millimetres if needed.",
          "ar": "عدّل الهوامش بكام مللي لو محتاج."
         },
         {
          "en": "Then print the real sheets.",
          "ar": "وبعدها اطبع الورق الحقيقي."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "مقاس الملصقات بيتحدد إمتى؟",
         "en": "When is the label size chosen?"
        },
        "opts": [
         "في Start Mail Merge ثم Labels",
         "بعد الطباعة",
         "من تبويب Review",
         "من الفهرس"
        ],
        "a": 0,
        "why": {
         "ar": "المقاس في خطوة Labels.",
         "en": "The size is in the Labels step."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "زرار Update Labels بيعمل إيه؟",
         "en": "What does Update Labels do?"
        },
        "opts": [
         "بينسخ الحقول لكل الخلايا",
         "بيحذف الملصقات",
         "بيغيّر المقاس",
         "بيطبع"
        ],
        "a": 0,
        "why": {
         "ar": "بيخلي كل خانة بنفس الحقول.",
         "en": "It copies the fields to every cell."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "من غير Update Labels، الدمج بيطلع:",
         "en": "Without Update Labels, the merge produces:"
        },
        "opts": [
         "ملصق واحد لكل صفحة",
         "ملصقات ناقصة",
         "ملف PDF",
         "جدول"
        ],
        "a": 0,
        "why": {
         "ar": "الحقول في خانة واحدة بس.",
         "en": "The fields are in one cell only."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الصفوف طلعت أعلى نص سنتيمتر، تعمل إيه؟",
         "en": "The rows came out half a centimetre high. What do you do?"
        },
        "opts": [
         "تعدّل الهوامش",
         "تغيّر الخط",
         "تحذف صفوف",
         "تكبّر المقاس"
        ],
        "a": 0,
        "why": {
         "ar": "الهوامش هي اللي بتزحزح الشبكة.",
         "en": "Margins shift the grid."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: قبل الطباعة بنطبع ورقة ___ على ورق عادي.",
         "en": "Complete: Before printing we print a ___ sheet on plain paper."
        },
        "a": [
         "تجربة",
         "test"
        ],
        "why": {
         "ar": "ورقة تجربة بتوفر علبة.",
         "en": "A test sheet saves a packet."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الظروف بتتظبط من Start Mail Merge ثم ___.",
         "en": "Complete: Envelopes are set from Start Mail Merge, then ___."
        },
        "a": [
         "Envelopes"
        ],
        "why": {
         "ar": "خطوة Envelopes.",
         "en": "The Envelopes step."
        }
       }
      ]
     },
     {
      "id": "w57",
      "mins": 14,
      "title": {
       "ar": "استرجاع ملف بعد إغلاق مفاجئ",
       "en": "Recovering a file after a crash"
      },
      "goal": {
       "ar": "تلاقي نسخة مستندك بعد قطعة كهربا أو إغلاق مفاجئ، وتفهم الحفظ التلقائي.",
       "en": "Find your document after a power cut or a crash, and understand AutoSave and AutoRecover."
      },
      "blocks": [
       {
        "t": "p",
        "en": "When Word closes without saving, it usually keeps a recovered copy. Open Word again and look at the left of the start screen, under Recover Unsaved Documents, or use File, Info, Manage Document, Recover Unsaved Documents. The file opens with a yellow bar asking you to save it properly.",
        "ar": "لما وورد يتقفل من غير حفظ، عادة بيسيب نسخة مسترجعة. افتح وورد تاني وبص على شمال شاشة البداية تحت Recover Unsaved Documents، أو استخدم File، Info، Manage Document، Recover Unsaved Documents. والملف بيفتح بشريط أصفر بيطلب منك تحفظه صح."
       },
       {
        "t": "p",
        "en": "The copy is as fresh as the last AutoRecover save, which is every ten minutes by default. So the most you can lose is ten minutes of work, and the number is adjustable: File, Options, Save, and change the minutes in Save AutoRecover information every.",
        "ar": "النسخة بتبقى جديدة بقدر آخر حفظ تلقائي، وهو كل عشر دقايق افتراضيًا. يعني أقصى حاجة تخسرها عشر دقايق شغل، والرقم قابل للتغيير: File، Options، Save، وغيّر الدقايق في Save AutoRecover information every."
       },
       {
        "t": "tbl",
        "head": [
         "Setting",
         "Where",
         "What it does"
        ],
        "rows": [
         [
          "AutoRecover every 10 minutes",
          "File, Options, Save",
          "a recovery copy in the background"
         ],
         [
          "AutoSave",
          "top left of the window",
          "saves to OneDrive continuously"
         ],
         [
          "Recover Unsaved Documents",
          "File, Info, Manage Document",
          "opens the last recovery copy"
         ],
         [
          "Always create backup copy",
          "File, Options, Advanced",
          "keeps the previous version beside the file"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "بعد قطعة الكهربا",
         "en": "After a power cut"
        },
        "lines": [
         {
          "en": "Open Word, not the file.",
          "ar": "افتح وورد، مش الملف."
         },
         {
          "en": "Recover Unsaved Documents on the start screen.",
          "ar": "Recover Unsaved Documents في شاشة البداية."
         },
         {
          "en": "Pick the newest copy with the right time.",
          "ar": "اختار أحدث نسخة بالتوقيت الصح."
         },
         {
          "en": "Save As immediately, with a proper name.",
          "ar": "Save As على طول، باسم واضح."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "recover",
          "يسترجع"
         ],
         [
          "autosave",
          "حفظ تلقائي"
         ],
         [
          "autorecover",
          "استرجاع تلقائي"
         ],
         [
          "backup",
          "نسخة احتياطية"
         ],
         [
          "crash",
          "توقف مفاجئ"
         ],
         [
          "unsaved",
          "غير محفوظ"
         ],
         [
          "version",
          "نسخة"
         ],
         [
          "restore",
          "يستعيد"
         ],
         [
          "temp file",
          "ملف مؤقت"
         ],
         [
          "minutes",
          "دقايق"
         ],
         [
          "options",
          "إعدادات"
         ],
         [
          "interval",
          "فترة"
         ]
        ]
       },
       {
        "t": "note",
        "en": "AutoSave needs the file to be on OneDrive or SharePoint; a file on the desktop is protected by AutoRecover only. That is why the same document behaves differently on two machines, and why a copy on the desktop can lose ten minutes while a copy in OneDrive loses none.",
        "ar": "الحفظ التلقائي محتاج الملف يكون على OneDrive أو SharePoint؛ والملف على سطح المكتب محمي بالاسترجاع التلقائي بس. وعشان كده نفس المستند بيتصرف مختلف على جهازين، وعشان كده نسخة على سطح المكتب تخسر عشر دقايق ونسخة على OneDrive متخسرش حاجة."
       },
       {
        "t": "p",
        "en": "The habit that beats every recovery tool is Ctrl+S after each paragraph, and a copy of the file with the date in its name at the end of the day. Ten seconds of saving is cheaper than an hour of retyping, and the dated copy is what saves you when the file itself is damaged.",
        "ar": "العادة اللي بتغلب كل أدوات الاسترجاع هي Ctrl+S بعد كل فقرة، ونسخة من الملف بتاريخ في اسمه في آخر اليوم. عشر ثواني حفظ أرخص من ساعة إعادة كتابة، والنسخة المؤرخة هي اللي بتنقذك لما الملف نفسه يتلف."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل ما تقفل",
         "en": "Before you close"
        },
        "lines": [
         {
          "en": "Ctrl+S.",
          "ar": "Ctrl+S."
         },
         {
          "en": "Look at the title bar: no star, no unsaved mark.",
          "ar": "بص على شريط العنوان: مفيش نجمة ولا علامة غير محفوظ."
         },
         {
          "en": "Save a dated copy if the day's work matters.",
          "ar": "احفظ نسخة بتاريخ لو شغل اليوم مهم."
         },
         {
          "en": "Close, and check the file is in the folder.",
          "ar": "اقفل، واتأكد إن الملف في الفولدر."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "فين تلاقي نسخة مسترجعة؟",
         "en": "Where do you find a recovered copy?"
        },
        "opts": [
         "Recover Unsaved Documents في شاشة البداية",
         "في سلة المهملات",
         "في الطباعة",
         "في الفهرس"
        ],
        "a": 0,
        "why": {
         "ar": "الاسترجاع من شاشة البداية أو File ثم Info.",
         "en": "From the start screen or File, Info."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الحفظ التلقائي الافتراضي كل قد إيه؟",
         "en": "The default AutoRecover interval is:"
        },
        "opts": [
         "١٠ دقايق",
         "دقيقة",
         "ساعة",
         "يوم"
        ],
        "a": 0,
        "why": {
         "ar": "كل عشر دقايق.",
         "en": "Every ten minutes."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "AutoSave محتاج إيه؟",
         "en": "AutoSave needs what?"
        },
        "opts": [
         "الملف على OneDrive",
         "طابعة",
         "إنترنت سريع",
         "خط عربي"
        ],
        "a": 0,
        "why": {
         "ar": "AutoSave بيشتغل على OneDrive.",
         "en": "AutoSave works on OneDrive."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "أهم عادة تمنع ضياع الشغل:",
         "en": "The habit that prevents lost work:"
        },
        "opts": [
         "Ctrl+S بعد كل فقرة",
         "تكبير الخط",
         "تغيير الألوان",
         "حذف الفهرس"
        ],
        "a": 0,
        "why": {
         "ar": "الحفظ المتكرر أأمن من أي أداة.",
         "en": "Frequent saving beats any tool."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: إعدادات الحفظ التلقائي في File ثم ___.",
         "en": "Complete: AutoRecover settings are in File, then ___."
        },
        "a": [
         "Options"
        ],
        "why": {
         "ar": "File ثم Options ثم Save.",
         "en": "File, Options, Save."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: بعد الاسترجاع، احفظ الملف فورًا بـ Save ___.",
         "en": "Complete: After recovery, save the file at once with Save ___."
        },
        "a": [
         "As"
        ],
        "why": {
         "ar": "Save As باسم واضح.",
         "en": "Save As with a clear name."
        }
       }
      ]
     }
    ]
   },
   {
    "id": "w-u12",
    "title": {
     "ar": "الوحدة 12 — مستندات الشغل",
     "en": "Unit 12 — Work documents"
    },
    "lessons": [
     {
      "id": "w58",
      "mins": 15,
      "title": {
       "ar": "الخطاب الرسمي",
       "en": "The official letter"
      },
      "goal": {
       "ar": "تكتب خطاب رسمي كامل بالترتيب الصح، جاهز للطباعة والتوقيع.",
       "en": "Write a complete official letter in the right order, ready to print and sign."
      },
      "blocks": [
       {
        "t": "p",
        "en": "An official letter has a fixed order, and the order is the message: the centre's name and address at the top, the date, the reference number, the recipient's name and title, the subject line, the body, the closing, the signature block and the attachments. Missing one of them makes the letter informal.",
        "ar": "الخطاب الرسمي ليه ترتيب ثابت، والترتيب نفسه هو الرسالة: اسم المركز وعنوانه فوق، والتاريخ، والرقم المرجعي، واسم المستلم ولقبه، وسطر الموضوع، والمتن، والخاتمة، وبلوك التوقيع، والمرفقات. نقص واحد فيهم بيخلي الخطاب غير رسمي."
       },
       {
        "t": "p",
        "en": "The body is short: one paragraph saying why you are writing, one with the facts or the request, one closing line. A letter that needs three pages is a report, and it should be sent with a covering letter of five lines instead.",
        "ar": "المتن قصير: فقرة بتقول بتكتب ليه، وفقرة بالحقائق أو الطلب، وسطر خاتمة. والخطاب اللي محتاج تلات صفحات بيبقى تقرير، ولازم يتبعت مع خطاب تغطية خمس سطور بداله."
       },
       {
        "t": "tbl",
        "head": [
         "Part",
         "Example"
        ],
        "rows": [
         [
          "Centre and address",
          "مركز الحياة للتدريب - الفيوم"
         ],
         [
          "Date",
          "٢٥ يناير ٢٠٢٦"
         ],
         [
          "Reference",
          "المرجع: ح ت / ٢٠٢٦ / ١٤"
         ],
         [
          "Recipient",
          "السيد الأستاذ / مدير إدارة التعليم الفني"
         ],
         [
          "Subject",
          "الموضوع: طلب اعتماد دورة صيانة"
         ],
         [
          "Closing",
          "وتفضلوا بقبول فائق الاحترام"
         ],
         [
          "Signature",
          "الاسم - الوظيفة - التوقيع"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "خطاب طلب",
         "en": "A request letter"
        },
        "lines": [
         {
          "en": "الموضوع: طلب اعتماد دورة صيانة",
          "ar": "الموضوع: طلب اعتماد دورة صيانة"
         },
         {
          "en": "نتشرف بأن نطلب اعتماد دورة الصيانة الكهربائية لعدد ٢٠ متدربًا.",
          "ar": "نتشرف بأن نطلب اعتماد دورة الصيانة الكهربائية لعدد ٢٠ متدربًا."
         },
         {
          "en": "تبدأ الدورة في ١ فبراير ٢٠٢٦ وتستمر أسبوعين.",
          "ar": "تبدأ الدورة في ١ فبراير ٢٠٢٦ وتستمر أسبوعين."
         },
         {
          "en": "وتفضلوا بقبول فائق الاحترام.",
          "ar": "وتفضلوا بقبول فائق الاحترام."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "official letter",
          "خطاب رسمي"
         ],
         [
          "recipient",
          "مستلم"
         ],
         [
          "subject",
          "موضوع"
         ],
         [
          "reference",
          "مرجع"
         ],
         [
          "closing",
          "خاتمة"
         ],
         [
          "signature",
          "توقيع"
         ],
         [
          "attachment",
          "مرفق"
         ],
         [
          "enclosure",
          "مرفقات"
         ],
         [
          "date",
          "تاريخ"
         ],
         [
          "title",
          "لقب"
         ],
         [
          "formal",
          "رسمي"
         ],
         [
          "request",
          "طلب"
         ]
        ]
       },
       {
        "t": "note",
        "en": "The reference number is what makes a letter findable. Two letters about the same course, sent in the same month, are told apart by the reference and by nothing else, so number them in one series and keep the register in a file.",
        "ar": "الرقم المرجعي هو اللي بيخلي الخطاب ينلاقى. وخطابين عن نفس الدورة، في نفس الشهر، بيتفرقوا بالمرجع ومش بحاجة تانية، فرقّمهم في سلسلة واحدة واحفظ السجل في ملف."
       },
       {
        "t": "p",
        "en": "Sign above your printed name, not over it, and leave the signature block in the same place on every letter. A letter whose signature falls off the bottom of the page looks like it was typed by somebody in a hurry, and the reader notices before reading a word.",
        "ar": "وقّع فوق اسمك المطبوع مش عليه، وسيب بلوك التوقيع في نفس المكان في كل خطاب. والخطاب اللي توقيعه بيقع برّه آخر الصفحة بيبان مكتوب على عجل، والقارئ بياخد باله قبل ما يقرا كلمة."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل الطباعة",
         "en": "Before printing"
        },
        "lines": [
         {
          "en": "The date is today's, not the template's.",
          "ar": "التاريخ تاريخ النهاردة، مش تاريخ القالب."
         },
         {
          "en": "The recipient's name and title are right.",
          "ar": "اسم المستلم ولقبه صح."
         },
         {
          "en": "The reference number is new.",
          "ar": "الرقم المرجعي جديد."
         },
         {
          "en": "The signature block is on the page, not after it.",
          "ar": "بلوك التوقيع في الصفحة مش بعدها."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "الموضوع: طلب اعتماد دورة صيانة",
         "en": "Subject: request to approve a maintenance course"
        },
        "q": {
         "ar": "وسّط سطر الموضوع في الخطاب الرسمي.",
         "en": "Centre the subject line of the official letter."
        },
        "need": {
         "align": "center"
        },
        "why": {
         "ar": "سطر الموضوع بيتوسّط في الخطاب الرسمي.",
         "en": "The subject line is centred in an official letter."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "أول حاجة في الخطاب الرسمي:",
         "en": "The first thing in an official letter:"
        },
        "opts": [
         "اسم المركز وعنوانه",
         "المتن",
         "التوقيع",
         "المرفقات"
        ],
        "a": 0,
        "why": {
         "ar": "الترويسة بتفتح الخطاب.",
         "en": "The letterhead opens the letter."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الرقم المرجعي بيفيد في إيه؟",
         "en": "What is the reference number for?"
        },
        "opts": [
         "إن الخطاب ينلاقى ويتميز عن غيره",
         "إن الخط أكبر",
         "إن الطباعة أسرع",
         "إن الملف أصغر"
        ],
        "a": 0,
        "why": {
         "ar": "المرجع هو مفتاح البحث في السجل.",
         "en": "It is the key to finding the letter."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "المتن الطويل يبقى:",
         "en": "A long body becomes:"
        },
        "opts": [
         "تقرير مع خطاب تغطية",
         "خطاب من تلات صفحات",
         "جدول",
         "فهرس"
        ],
        "a": 0,
        "why": {
         "ar": "الخطاب قصير والتقرير منفصل.",
         "en": "The letter stays short; the report is separate."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الخاتمة الرسمية: وتفضلوا بقبول فائق ___.",
         "en": "Complete: The formal closing is: وتفضلوا بقبول فائق ___."
        },
        "a": [
         "الاحترام"
        ],
        "why": {
         "ar": "فائق الاحترام.",
         "en": "فائق الاحترام."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: التوقيع بيتحط فوق الاسم ___ مش عليه.",
         "en": "Complete: The signature goes above the printed name, not over it."
        },
        "a": [
         "المطبوع"
        ],
        "why": {
         "ar": "فوق الاسم المطبوع.",
         "en": "Above the printed name."
        }
       }
      ]
     },
     {
      "id": "w59",
      "mins": 15,
      "title": {
       "ar": "السيرة الذاتية في وورد",
       "en": "A CV in Word"
      },
      "goal": {
       "ar": "تعمل سيرة ذاتية من صفحة واحدة بترتيب واضح، تقراها عين المدير في دقيقة.",
       "en": "Build a one page CV in a clear order that a manager can read in a minute."
      },
      "blocks": [
       {
        "t": "p",
        "en": "A CV for a first job is one page, and its order is: name and contact, a line about what you are, education and training, skills, then experience if there is any. The reader spends less than a minute on it, and the top third decides whether the rest is read.",
        "ar": "السيرة الذاتية لأول شغل صفحة واحدة، وترتيبها: الاسم ووسيلة الاتصال، وسطر عن انت إيه، والتعليم والتدريب، والمهارات، وبعدها الخبرة لو فيه. والقارئ بيصرف أقل من دقيقة عليها، والتلت الأول هو اللي بيحدد هل الباقي هيتقرا."
       },
       {
        "t": "p",
        "en": "Use one font, two sizes and no colours. A CV with three fonts and a photo in the corner tells the manager that the person likes decoration; a CV with clear headings tells them the person can organise a page, which is the skill the job needs.",
        "ar": "استخدم خط واحد وحجمين ومن غير ألوان. والسيرة اللي فيها تلات خطوط وصورة في الركن بتقول للمدير إن صاحبها بيحب الزينة؛ والسيرة اللي عناوينها واضحة بتقول إنه بيعرف ينظم صفحة، ودي المهارة اللي الشغل محتاجها."
       },
       {
        "t": "tbl",
        "head": [
         "Section",
         "What goes in it"
        ],
        "rows": [
         [
          "Name and contact",
          "name, phone, email, city"
         ],
         [
          "Profile",
          "two lines: training and what you can do"
         ],
         [
          "Education",
          "school, diploma, year"
         ],
         [
          "Training",
          "courses with dates and hours"
         ],
         [
          "Skills",
          "six lines at most, each a real skill"
         ],
         [
          "Experience",
          "any work, even a summer job"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "قسم مهارات",
         "en": "A skills section"
        },
        "lines": [
         {
          "en": "صيانة كهربائية أساسية",
          "ar": "صيانة كهربائية أساسية"
         },
         {
          "en": "قراءة الرسومات الفنية",
          "ar": "قراءة الرسومات الفنية"
         },
         {
          "en": "Word وExcel مستوى متوسط",
          "ar": "Word وExcel مستوى متوسط"
         },
         {
          "en": "قيادة fork lift - رخصة سارية",
          "ar": "قيادة fork lift - رخصة سارية"
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "CV",
          "سيرة ذاتية"
         ],
         [
          "profile",
          "نبذة"
         ],
         [
          "education",
          "تعليم"
         ],
         [
          "training",
          "تدريب"
         ],
         [
          "skills",
          "مهارات"
         ],
         [
          "experience",
          "خبرة"
         ],
         [
          "reference",
          "مرجع"
         ],
         [
          "contact",
          "بيانات الاتصال"
         ],
         [
          "graduated",
          "تخرج"
         ],
         [
          "certificate",
          "شهادة"
         ],
         [
          "course",
          "دورة"
         ],
         [
          "available",
          "متاح"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Never put a skill you cannot show. If the CV says Excel and the interview asks for a VLOOKUP, the whole page becomes doubtful. Six skills you can demonstrate beat twelve you have heard of.",
        "ar": "متكتبش مهارة مش تقدر توريها. ولو السيرة قالت Excel والمقابلة سألت عن VLOOKUP، الصفحة كلها بتبقى موضع شك. ست مهارات تقدر تعملها أحسن من اتناشر سمعت عنهم."
       },
       {
        "t": "p",
        "en": "Keep the file name professional, because it is the first thing the manager sees in the inbox: CV-أحمد-علي-صيانة.docx. A file called mycv-final-final2.docx is the first impression, and it is not the one you want.",
        "ar": "خلي اسم الملف محترم، لأنه أول حاجة المدير بيشوفها في الإيميل: CV-أحمد-علي-صيانة.docx. وملف اسمه mycv-final-final2.docx بيبقى الانطباع الأول، ومش الانطباع اللي انت عايزه."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل الإرسال",
         "en": "Before sending"
        },
        "lines": [
         {
          "en": "One page, printed, held at arm's length.",
          "ar": "صفحة واحدة، مطبوعة، وبعيد عن عينك شبر."
         },
         {
          "en": "No spelling marks left, no red lines.",
          "ar": "مفيش علامات تدقيق ولا خطوط حمرا."
         },
         {
          "en": "The phone number is correct.",
          "ar": "رقم التليفون صح."
         },
         {
          "en": "Send as PDF, named properly.",
          "ar": "ابعت PDF، بالاسم الصح."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "طول السيرة لأول شغل:",
         "en": "The length of a first-job CV:"
        },
        "opts": [
         "صفحة واحدة",
         "تلات صفحات",
         "خمس صفحات",
         "من غير حد"
        ],
        "a": 0,
        "why": {
         "ar": "صفحة واحدة كفاية.",
         "en": "One page is enough."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "أول قسم في السيرة:",
         "en": "The first section of a CV:"
        },
        "opts": [
         "الاسم وبيانات الاتصال",
         "الخبرة",
         "المهارات",
         "المراجع"
        ],
        "a": 0,
        "why": {
         "ar": "الاسم والاتصال في الأول.",
         "en": "Name and contact come first."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عدد الخطوط في السيرة:",
         "en": "How many fonts in a CV?"
        },
        "opts": [
         "واحد",
         "تلاتة",
         "خمسة",
         "مش مهم"
        ],
        "a": 0,
        "why": {
         "ar": "خط واحد وحجمين.",
         "en": "One font, two sizes."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "مهارة مش تقدر توريها:",
         "en": "A skill you cannot demonstrate:"
        },
        "opts": [
         "متكتبهاش",
         "اكتبها برضه",
         "اكتبها بخط أكبر",
         "اكتبها في الآخر"
        ],
        "a": 0,
        "why": {
         "ar": "المهارة اللي مش تقدر توريها بتضعف السيرة.",
         "en": "A skill you cannot show weakens the CV."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: السيرة بتتبعت بصيغة ___ عشان شكلها ميتغيرش.",
         "en": "Complete: A CV is sent as ___ so its look cannot change."
        },
        "a": [
         "PDF"
        ],
        "why": {
         "ar": "PDF بيحافظ على الشكل.",
         "en": "PDF keeps the layout."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: اسم ملف السيرة لازم يكون ___.",
         "en": "Complete: The CV's file name must be ___."
        },
        "a": [
         "واضح",
         "professional"
        ],
        "why": {
         "ar": "الاسم أول انطباع.",
         "en": "The name is the first impression."
        }
       }
      ]
     },
     {
      "id": "w60",
      "mins": 15,
      "title": {
       "ar": "محضر اجتماع",
       "en": "Meeting minutes"
      },
      "goal": {
       "ar": "تكتب محضر اجتماع بالشكل اللي بيخلي القرارات والمسؤوليات واضحة.",
       "en": "Write minutes that make the decisions and the responsibilities unmistakable."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Minutes are not a transcript. They record four things: who was there, what was decided, who will do what by when, and what was postponed. Anything else is optional, and a page of everything said is a page nobody reads.",
        "ar": "المحضر مش تفريغ. بيسجل أربع حاجات: مين كان موجود، وإيه اللي اتقرر، ومين هيعمل إيه وإمتى، وإيه اللي اتأجل. وأي حاجة تانية اختيارية، وصفحة فيها كل اللي اتقال صفحة محدش بيقراها."
       },
       {
        "t": "p",
        "en": "The structure is fixed: heading with the meeting name and date, attendees, apologies, the agenda items, then a decisions table, then the next meeting date. The decisions table is the part that gets read a month later, so it goes near the top, not at the end.",
        "ar": "الهيكل ثابت: عنوان فيه اسم الاجتماع والتاريخ، والحضور، والغياب، وبنود جدول الأعمال، وبعدها جدول قرارات، وبعدها ميعاد الاجتماع الجاي. وجدول القرارات هو الجزء اللي بيتقرا بعد شهر، فبيتحط في الأول مش في الآخر."
       },
       {
        "t": "tbl",
        "head": [
         "Item",
         "Responsible",
         "Deadline",
         "Status"
        ],
        "rows": [
         [
          "اعتماد جدول الدورات",
          "أ. سارة",
          "٣٠ يناير",
          "تم"
         ],
         [
          "تجهيز قاعة التدريب",
          "أ. كريم",
          "٥ فبراير",
          "جاري"
         ],
         [
          "مراجعة الميزانية",
          "أ. نادية",
          "١٠ فبراير",
          "لم يبدأ"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "بنود المحضر",
         "en": "The minutes' items"
        },
        "lines": [
         {
          "en": "١. الحضور والغياب.",
          "ar": "١. الحضور والغياب."
         },
         {
          "en": "٢. مراجعة قرارات الاجتماع السابق.",
          "ar": "٢. مراجعة قرارات الاجتماع السابق."
         },
         {
          "en": "٣. جدول الدورات الجديد.",
          "ar": "٣. جدول الدورات الجديد."
         },
         {
          "en": "٤. القرارات والمسؤوليات.",
          "ar": "٤. القرارات والمسؤوليات."
         },
         {
          "en": "٥. الاجتماع القادم: ٨ فبراير، الساعة ١٠.",
          "ar": "٥. الاجتماع القادم: ٨ فبراير، الساعة ١٠."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "minutes",
          "محضر"
         ],
         [
          "attendees",
          "حضور"
         ],
         [
          "apologies",
          "غياب"
         ],
         [
          "agenda",
          "جدول أعمال"
         ],
         [
          "decision",
          "قرار"
         ],
         [
          "responsible",
          "مسؤول"
         ],
         [
          "deadline",
          "ميعاد"
         ],
         [
          "status",
          "حالة"
         ],
         [
          "postponed",
          "مؤجل"
         ],
         [
          "action item",
          "مهمة"
         ],
         [
          "next meeting",
          "الاجتماع القادم"
         ],
         [
          "approve",
          "يعتمد"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Write the minutes the same day. A decision recorded two days later is a decision someone will dispute, and the exact wording of what was agreed is gone by then. Twenty minutes the same afternoon saves an hour of argument next month.",
        "ar": "اكتب المحضر نفس اليوم. والقرار اللي بيتسجل بعد يومين بيبقى قرار حد هيتجادل فيه، والصياغة الدقيقة للي اتفق عليه بتكون ضاعت. عشرين دقيقة بعد الضهر بتوفر ساعة خلاف الشهر الجاي."
       },
       {
        "t": "p",
        "en": "Send the minutes to the attendees within a day, with a line asking them to correct anything wrong. That email is what turns a document into an agreement, and it is the answer to anybody who says next month that they never agreed to it.",
        "ar": "ابعت المحضر للحضور في خلال يوم، مع سطر بيطلب تصحيح أي غلط. والإيميل ده هو اللي بيحول المستند لاتفاق، وهو الرد على أي حد يقول الشهر الجاي إنه معملش اتفاق على كده."
       },
       {
        "t": "ex",
        "title": {
         "ar": "إيميل المحضر",
         "en": "The minutes email"
        },
        "lines": [
         {
          "en": "مرفق محضر اجتماع ٢٥ يناير.",
          "ar": "مرفق محضر اجتماع ٢٥ يناير."
         },
         {
          "en": "فيه تلات قرارات وميعاد الاجتماع القادم.",
          "ar": "فيه تلات قرارات وميعاد الاجتماع القادم."
         },
         {
          "en": "لو فيه تصحيح، قولولي قبل الخميس.",
          "ar": "لو فيه تصحيح، قولولي قبل الخميس."
         },
         {
          "en": "شكرًا.",
          "ar": "شكرًا."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "المحضر بيسجل إيه؟",
         "en": "What do minutes record?"
        },
        "opts": [
         "القرارات والمسؤوليات والمواعيد",
         "كل كلمة اتقالت",
         "أسماء الحضور بس",
         "الصور"
        ],
        "a": 0,
        "why": {
         "ar": "القرارات والمسؤوليات هي الجوهر.",
         "en": "Decisions and responsibilities are the point."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الجزء اللي بيتقرا بعد شهر:",
         "en": "The part read a month later:"
        },
        "opts": [
         "جدول القرارات",
         "سطر التحية",
         "قايمة الحضور",
         "الغلاف"
        ],
        "a": 0,
        "why": {
         "ar": "القرارات والمسؤوليات.",
         "en": "The decisions table."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "إمتى يتكتب المحضر؟",
         "en": "When are the minutes written?"
        },
        "opts": [
         "نفس اليوم",
         "بعد أسبوع",
         "بعد الاجتماع الجاي",
         "وقت الطباعة"
        ],
        "a": 0,
        "why": {
         "ar": "نفس اليوم عشان الصياغة متضيعش.",
         "en": "Same day, before the wording is lost."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "ليه نبعته للحضور؟",
         "en": "Why send them to the attendees?"
        },
        "opts": [
         "عشان يصححوا أي غلط ويبقى اتفاق",
         "عشان يطبعوه",
         "عشان يتعلموا",
         "مش لازم"
        ],
        "a": 0,
        "why": {
         "ar": "الإيميل بيحوله لاتفاق.",
         "en": "The email turns it into an agreement."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: المحضر فيه عمود المسؤول و___.",
         "en": "Complete: The minutes have a responsible column and a ___ column."
        },
        "a": [
         "ميعاد",
         "deadline",
         "الموعد"
        ],
        "why": {
         "ar": "الميعاد بيمنع التأجيل.",
         "en": "The deadline prevents drift."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: البند اللي اتأجل بنكتب حالته ___.",
         "en": "Complete: A postponed item gets the status ___."
        },
        "a": [
         "مؤجل",
         "postponed"
        ],
        "why": {
         "ar": "الحالة بتوضح إيه اللي اتأجل.",
         "en": "The status shows what slipped."
        }
       }
      ]
     },
     {
      "id": "w61",
      "mins": 15,
      "title": {
       "ar": "عرض سعر وفاتورة",
       "en": "A quotation and an invoice"
      },
      "goal": {
       "ar": "تعمل عرض سعر وفاتورة بالبنود والإجمالي والضريبة بشكل مقروء.",
       "en": "Build a quotation and an invoice with items, totals and tax that read clearly."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Both documents are a table with a fixed shape: description, quantity, unit price, total. The difference is timing: a quotation says what it will cost before the work, an invoice says what it did cost after it. The quotation needs a validity date, the invoice needs an invoice number and a payment date.",
        "ar": "المستندين جدول بشكل ثابت: الوصف، والكمية، وسعر الوحدة، والإجمالي. والفرق في التوقيت: عرض السعر بيقول التكلفة قبل الشغل، والفاتورة بتقول التكلفة بعده. وعرض السعر محتاج تاريخ صلاحية، والفاتورة محتاجة رقم فاتورة وتاريخ سداد."
       },
       {
        "t": "p",
        "en": "The numbers that must be right are the subtotal, the tax and the grand total. In Egypt VAT is 14% on most services, and it is added once, on the subtotal, not on each line. A wrong total is the one mistake a customer always finds.",
        "ar": "الأرقام اللي لازم تظبط هي المجموع الفرعي، والضريبة، والإجمالي. وفي مصر ضريبة القيمة المضافة ١٤٪ على معظم الخدمات، وبتتضاف مرة واحدة على المجموع الفرعي، مش على كل بند. والإجمالي الغلط هو الغلطة اللي العميل بيلاقيها دايمًا."
       },
       {
        "t": "tbl",
        "head": [
         "Column",
         "Content",
         "Notes"
        ],
        "rows": [
         [
          "الوصف",
          "the item or the service",
          "specific enough to be checked"
         ],
         [
          "الكمية",
          "a number and a unit",
          "5 ساعات، 3 قطع"
         ],
         [
          "سعر الوحدة",
          "price for one",
          "in the same currency"
         ],
         [
          "الإجمالي",
          "quantity x unit price",
          "a formula, not typed"
         ],
         [
          "المجموع الفرعي",
          "sum of the lines",
          "one row"
         ],
         [
          "الضريبة ١٤٪",
          "14% of the subtotal",
          "one row"
         ],
         [
          "الإجمالي النهائي",
          "subtotal + tax",
          "bold, and the biggest number"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "فاتورة دورة",
         "en": "A course invoice"
        },
        "lines": [
         {
          "en": "دورة صيانة - ٢٠ متدرب × ٥٠٠ = ١٠٠٠٠",
          "ar": "دورة صيانة - ٢٠ متدرب × ٥٠٠ = ١٠٠٠٠"
         },
         {
          "en": "قاعة تدريب - ٣ أيام × ٨٠٠ = ٢٤٠٠",
          "ar": "قاعة تدريب - ٣ أيام × ٨٠٠ = ٢٤٠٠"
         },
         {
          "en": "المجموع الفرعي: ١٢٤٠٠",
          "ar": "المجموع الفرعي: ١٢٤٠٠"
         },
         {
          "en": "ضريبة ١٤٪: ١٧٣٦",
          "ar": "ضريبة ١٤٪: ١٧٣٦"
         },
         {
          "en": "الإجمالي: ١٤١٣٦ جنيهًا",
          "ar": "الإجمالي: ١٤١٣٦ جنيهًا"
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "quotation",
          "عرض سعر"
         ],
         [
          "invoice",
          "فاتورة"
         ],
         [
          "subtotal",
          "المجموع الفرعي"
         ],
         [
          "tax",
          "ضريبة"
         ],
         [
          "total",
          "الإجمالي"
         ],
         [
          "quantity",
          "كمية"
         ],
         [
          "unit price",
          "سعر الوحدة"
         ],
         [
          "validity",
          "صلاحية"
         ],
         [
          "payment",
          "سداد"
         ],
         [
          "due date",
          "تاريخ الاستحقاق"
         ],
         [
          "VAT",
          "ضريبة القيمة المضافة"
         ],
         [
          "terms",
          "شروط"
         ]
        ]
       },
       {
        "t": "note",
        "en": "An invoice without a number, a date and the seller's registered name is not an invoice a company can pay. Ask for the centre's details once, save them in the template, and every invoice after it is correct without retyping.",
        "ar": "الفاتورة اللي من غير رقم وتاريخ واسم البائع المسجل مش فاتورة شركة تقدر تدفعها. اطلب بيانات المركز مرة، احفظها في القالب، وكل فاتورة بعدها تطلع صح من غير إعادة كتابة."
       },
       {
        "t": "p",
        "en": "Put the terms in one short block at the bottom: payment within 15 days, the account number, and what happens if the work changes. A long terms paragraph is not read; three lines are, and they are what you rely on when a payment is late.",
        "ar": "حط الشروط في بلوك قصير تحت: السداد في خلال ١٥ يوم، ورقم الحساب، واللي يحصل لو الشغل اتغير. فقرة الشروط الطويلة مبتتقراش؛ والتلات سطور بتتقرا، وهي اللي بتستند عليها لما السداد يتأخر."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل الإرسال",
         "en": "Before sending"
        },
        "lines": [
         {
          "en": "Recalculate the totals by hand once.",
          "ar": "احسب الإجماليات بإيدك مرة."
         },
         {
          "en": "Check the tax is on the subtotal only.",
          "ar": "اتأكد إن الضريبة على المجموع الفرعي بس."
         },
         {
          "en": "The invoice number follows the last one.",
          "ar": "رقم الفاتورة يتبع اللي قبله."
         },
         {
          "en": "Export to PDF and check the table is not cut.",
          "ar": "صدّر PDF واتأكد إن الجدول مش مقطوع."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "الفرق بين عرض السعر والفاتورة:",
         "en": "The difference between a quotation and an invoice:"
        },
        "opts": [
         "الأول قبل الشغل والتاني بعده",
         "الأول للأفراد والتاني للشركات",
         "مفيش فرق",
         "الأول إنجليزي والتاني عربي"
        ],
        "a": 0,
        "why": {
         "ar": "التوقيت هو الفرق.",
         "en": "Timing is the difference."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الضريبة بتتحسب على إيه؟",
         "en": "What is the tax calculated on?"
        },
        "opts": [
         "المجموع الفرعي مرة واحدة",
         "كل بند لوحده",
         "الإجمالي النهائي",
         "سعر الوحدة"
        ],
        "a": 0,
        "why": {
         "ar": "الضريبة على المجموع الفرعي.",
         "en": "On the subtotal, once."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الفاتورة لازم يكون فيها:",
         "en": "An invoice must have:"
        },
        "opts": [
         "رقم وتاريخ واسم البائع",
         "صورة",
         "فهرس",
         "تعليقات"
        ],
        "a": 0,
        "why": {
         "ar": "بدونهم مش قابلة للسداد.",
         "en": "Without them it cannot be paid."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "العميل بيلاقي أنهي غلطة دايمًا؟",
         "en": "Which mistake does the customer always find?"
        },
        "opts": [
         "الإجمالي الغلط",
         "الخط الغلط",
         "الترويسة",
         "الهامش"
        ],
        "a": 0,
        "why": {
         "ar": "الإجمالي هو اللي بيتحاسب.",
         "en": "The total is what gets paid."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: عرض السعر محتاج تاريخ ___.",
         "en": "Complete: A quotation needs a ___ date."
        },
        "a": [
         "صلاحية",
         "validity"
        ],
        "why": {
         "ar": "الصلاحية بتحدد لحد إمتى العرض ساري.",
         "en": "Validity says how long the price holds."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الإجمالي = المجموع الفرعي + ___.",
         "en": "Complete: Total = subtotal + ___."
        },
        "a": [
         "الضريبة",
         "tax"
        ],
        "why": {
         "ar": "الضريبة بتتضاف على الفرعي.",
         "en": "The tax is added to the subtotal."
        }
       }
      ]
     },
     {
      "id": "w62",
      "mins": 14,
      "title": {
       "ar": "إعلان أو لافتة بصفحة واحدة",
       "en": "A one page notice or poster"
      },
      "goal": {
       "ar": "تعمل إعلان مقروء من مسافة: عنوان كبير، معلومة قصيرة، وتفاصيل تحت.",
       "en": "Make a notice that reads from a distance: one big title, one short message, details underneath."
      },
      "blocks": [
       {
        "t": "p",
        "en": "A notice on a wall is read in three seconds, from two metres. That means one title at 36 points or more, one line of message at 20, and the details at 12. Everything on it must be legible at arm's length, and the page should have more white than text.",
        "ar": "الإعلان على الحيطة بيتقرا في تلات ثواني، من مسافة مترين. وده يعني عنوان واحد بحجم ٣٦ نقطة أو أكتر، وسطر رسالة بـ ٢٠، والتفاصيل بـ ١٢. وكل حاجة فيه لازم تتقرا من بعيد، والصفحة يكون فيها بياض أكتر من الكلام."
       },
       {
        "t": "p",
        "en": "The layout is decided before the words: a title at the top third, the message in the middle, and a block at the bottom with the date, the place and a phone number. Centring everything is the default and it reads as a school notice; two aligned blocks read as an announcement.",
        "ar": "التخطيط بيتقرر قبل الكلام: عنوان في التلت الأول، والرسالة في النص، وبلوك تحت فيه التاريخ والمكان ورقم التليفون. وتوسيط كل حاجة هو الافتراضي وبيتقرا كإعلان مدرسة؛ وبلوكين محاذيين بيتقرأوا كإعلان رسمي."
       },
       {
        "t": "tbl",
        "head": [
         "Element",
         "Size",
         "Note"
        ],
        "rows": [
         [
          "Title",
          "36-48 pt, bold",
          "three to five words"
         ],
         [
          "Message",
          "20 pt",
          "one sentence, no more"
         ],
         [
          "Details",
          "12 pt",
          "date, place, phone"
         ],
         [
          "Logo",
          "2-3 cm",
          "top corner, not in the middle"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "إعلان دورة",
         "en": "A course notice"
        },
        "lines": [
         {
          "en": "دورة صيانة كهربائية",
          "ar": "دورة صيانة كهربائية"
         },
         {
          "en": "تبدأ ١ فبراير - أسبوعان - شهادة معتمدة",
          "ar": "تبدأ ١ فبراير - أسبوعان - شهادة معتمدة"
         },
         {
          "en": "التسجيل في مكتب المركز - 0100 000 0000",
          "ar": "التسجيل في مكتب المركز - 0100 000 0000"
         },
         {
          "en": "شعار المركز في الركن، والمساحة البيضا حوالي النص",
          "ar": "شعار المركز في الركن، والمساحة البيضا حوالي النص"
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "notice",
          "إعلان"
         ],
         [
          "poster",
          "لافتة"
         ],
         [
          "title",
          "عنوان"
         ],
         [
          "headline",
          "عنوان رئيسي"
         ],
         [
          "legible",
          "مقروء"
         ],
         [
          "contrast",
          "تباين"
         ],
         [
          "margin",
          "هامش"
         ],
         [
          "white space",
          "مساحة بيضا"
         ],
         [
          "bold",
          "غامق"
         ],
         [
          "align",
          "يحاذي"
         ],
         [
          "logo",
          "شعار"
         ],
         [
          "details",
          "تفاصيل"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Black text on a white page reads further than white on black, and it prints without using half a cartridge. If the notice must be coloured, colour the title band and leave the text black; the message stays readable when it is photocopied.",
        "ar": "النص الأسود على صفحة بيضا بيتقرا من مسافة أطول من الأبيض على أسود، وبيتطبع من غير ما ياخد نص الخرطوشة. ولو الإعلان لازم يكون ملون، لوّن شريط العنوان وسيب النص أسود؛ والرسالة تفضل مقروءة لما تتصور."
       },
       {
        "t": "p",
        "en": "Print one copy and stick it on the wall where it will hang, then step back two metres and read it. If you cannot read the title from there, the notice is decoration, and the students who needed the course will not know it exists.",
        "ar": "اطبع نسخة وعلّقها على الحيطة اللي هتتعلق عليها، وارجع خطوتين واقراها. ولو مش قادر تقرا العنوان من هناك، فالإعلان ديكور، والطلبة اللي كانوا محتاجين الدورة مش هيعرفوا إنها موجودة."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل التعليق",
         "en": "Before hanging it"
        },
        "lines": [
         {
          "en": "Title readable from two metres.",
          "ar": "العنوان يتقرا من مترين."
         },
         {
          "en": "One message, one sentence.",
          "ar": "رسالة واحدة، جملة واحدة."
         },
         {
          "en": "Phone number and date are correct.",
          "ar": "التليفون والتاريخ صح."
         },
         {
          "en": "Printed, not just seen on screen.",
          "ar": "مطبوع، مش على الشاشة بس."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "دورة صيانة كهربائية",
         "en": "Electrical maintenance course"
        },
        "q": {
         "ar": "خلي عنوان الإعلان غامق عشان يتقرا من بعيد.",
         "en": "Make the notice's title bold so it reads from a distance."
        },
        "need": {
         "bold": true
        },
        "why": {
         "ar": "الغامق بيرفع الوضوح من مسافة.",
         "en": "Bold raises the clarity at a distance."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "حجم عنوان الإعلان على الحيطة:",
         "en": "The title size for a wall notice:"
        },
        "opts": [
         "٣٦ نقطة أو أكتر",
         "١٢ نقطة",
         "١٤ نقطة",
         "١٨ نقطة"
        ],
        "a": 0,
        "why": {
         "ar": "العنوان لازم يتقرا من مترين.",
         "en": "It must read from two metres."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "أفضل ألوان للطباعة والتصوير:",
         "en": "Best colours for printing and photocopying:"
        },
        "opts": [
         "نص أسود على خلفية بيضا",
         "أبيض على أسود",
         "أصفر على أبيض",
         "أزرق على رمادي"
        ],
        "a": 0,
        "why": {
         "ar": "الأسود على أبيض بيقرا ويصور أحسن.",
         "en": "Black on white reads and copies best."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "توسيط كل حاجة بيدّي انطباع إيه؟",
         "en": "Centring everything gives the impression of:"
        },
        "opts": [
         "إعلان مدرسة",
         "إعلان رسمي",
         "تقرير",
         "فاتورة"
        ],
        "a": 0,
        "why": {
         "ar": "التوسيط الكامل بيتقرا كإعلان مدرسة.",
         "en": "All-centred reads like a school notice."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الإعلان بيتقرا من مسافة ___ أمتار.",
         "en": "Complete: The notice is read from a distance of ___ metres."
        },
        "a": [
         "٢",
         "2",
         "اتنين"
        ],
        "why": {
         "ar": "مترين هي مسافة القراءة.",
         "en": "Two metres is the reading distance."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: التفاصيل تحت بحجم ___.",
         "en": "Complete: The details at the bottom are set at ___ pt."
        },
        "a": [
         "12",
         "١٢"
        ],
        "why": {
         "ar": "التفاصيل ١٢ نقطة.",
         "en": "Details at 12 points."
        }
       }
      ]
     },
     {
      "id": "w63",
      "mins": 14,
      "title": {
       "ar": "استمارة تسجيل بجدول",
       "en": "A registration form built from a table"
      },
      "goal": {
       "ar": "تعمل استمارة تسجيل منظمة بجدول، فيها خانات للكتابة بالإيد وتوقيع.",
       "en": "Build a tidy registration form from a table, with space to write by hand and a signature line."
      },
      "blocks": [
       {
        "t": "p",
        "en": "A form is a table where some cells hold labels and some are left empty for the pen. Build it with Insert, Table, then two or four columns, set the borders to All, and set the row height to at least 1 cm so there is room to write inside.",
        "ar": "الاستمارة جدول فيه خانات فيها عناوين وخانات سايبة للقلم. اتبنيها بـ Insert، Table، وبعدها عمودين أو أربعة، وخلي الحدود All، وارتفاع الصف ١ سم على الأقل عشان يبقى فيه مكان للكتابة جوّا."
       },
       {
        "t": "p",
        "en": "The labels are short and the empty cells are wide: الاسم in one cell and a wide empty cell beside it. A form with long questions inside narrow cells cannot be filled by hand, and the person writing has to squeeze the answer into a space the size of a word.",
        "ar": "العناوين قصيرة والخانات الفاضية واسعة: الاسم في خانة وخانة فاضية واسعة جنبها. والاستمارة اللي فيها أسئلة طويلة في خانات ضيقة مش تنفع تتكتب بالإيد، واللي بيكتب يضغط الإجابة في مساحة قد كلمة."
       },
       {
        "t": "tbl",
        "head": [
         "Row",
         "Label cell",
         "Empty cell"
        ],
        "rows": [
         [
          "1",
          "الاسم",
          "wide, 1 cm high"
         ],
         [
          "2",
          "الرقم القومي",
          "wide"
         ],
         [
          "3",
          "التليفون",
          "wide"
         ],
         [
          "4",
          "الدورة المطلوبة",
          "wide"
         ],
         [
          "5",
          "التوقيع",
          "wide, 2 cm high"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "بناء الاستمارة",
         "en": "Building the form"
        },
        "lines": [
         {
          "en": "Insert a 2 column table, 5 rows.",
          "ar": "أدرج جدول بعمودين و٥ صفوف."
         },
         {
          "en": "Borders: All. Row height: At least 1 cm.",
          "ar": "الحدود: All. ارتفاع الصف: At least ١ سم."
         },
         {
          "en": "Labels on the right column, empty cells on the left.",
          "ar": "العناوين في العمود اليمين، والخانات الفاضية في الشمال."
         },
         {
          "en": "Shade the label column light grey.",
          "ar": "ظلل عمود العناوين رمادي فاتح."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "form",
          "استمارة"
         ],
         [
          "field",
          "خانة"
         ],
         [
          "label",
          "عنوان الخانة"
         ],
         [
          "row height",
          "ارتفاع الصف"
         ],
         [
          "border",
          "حد"
         ],
         [
          "signature",
          "توقيع"
         ],
         [
          "registration",
          "تسجيل"
         ],
         [
          "fill",
          "يملا"
         ],
         [
          "handwriting",
          "كتابة بالإيد"
         ],
         [
          "shade",
          "يظلل"
         ],
         [
          "column",
          "عمود"
         ],
         [
          "blank",
          "فاضي"
         ]
        ]
       },
       {
        "t": "note",
        "en": "An empty cell in a form is not the same as a cell with spaces typed in it. If the cell has a fixed height and a border, the pen has a box to write in; if it is just spaces, the form falls apart the moment somebody types an answer on the computer.",
        "ar": "الخانة الفاضية في الاستمارة مش زي خانة فيها مسافات. ولو الخانة ارتفاعها ثابت وليها حد، فالقلم بيلاقي صندوق يكتب فيه؛ ولو مسافات بس، الاستمارة بتتلخبط أول ما حد يكتب إجابة على الكمبيوتر."
       },
       {
        "t": "p",
        "en": "Add a line at the bottom saying what the form is for and where it goes, and keep a copy of the blank form in the template folder. The centre will use it a hundred times, and the version in the folder is the one that stays correct.",
        "ar": "ضيف سطر تحت بيقول الاستمارة لإيه وبتروح فين، واحفظ نسخة فاضية في فولدر القوالب. والمركز هيستخدمها مية مرة، والنسخة اللي في الفولدر هي اللي بتفضل صح."
       },
       {
        "t": "ex",
        "title": {
         "ar": "اختبار الاستمارة",
         "en": "Testing the form"
        },
        "lines": [
         {
          "en": "Print it and fill it with a pen.",
          "ar": "اطبعها واملاها بقلم."
         },
         {
          "en": "Is there room for a long name?",
          "ar": "فيه مكان لاسم طويل؟"
         },
         {
          "en": "Is the signature row tall enough?",
          "ar": "صف التوقيع عالي كفاية؟"
         },
         {
          "en": "Does it still fit on one page?",
          "ar": "لسه على صفحة واحدة؟"
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "الاستمارة بتتبني إزاي؟",
         "en": "How is a form built?"
        },
        "opts": [
         "بجدول فيه خانات فاضية",
         "بمسافات",
         "بصور",
         "بمربعات نص"
        ],
        "a": 0,
        "why": {
         "ar": "الجدول هو أساس الاستمارة.",
         "en": "A table is the base of a form."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "ارتفاع الصف في الاستمارة يبقى:",
         "en": "The row height in a form should be:"
        },
        "opts": [
         "١ سم على الأقل",
         "نص سم",
         "٥ سم",
         "من غير ارتفاع"
        ],
        "a": 0,
        "why": {
         "ar": "المساحة للكتابة بالإيد.",
         "en": "There must be room to write."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "العناوين تكون إزاي؟",
         "en": "The labels should be:"
        },
        "opts": [
         "قصيرة والخانات واسعة",
         "طويلة والخانات ضيقة",
         "في نفس الخانة",
         "من غير عناوين"
        ],
        "a": 0,
        "why": {
         "ar": "عنوان قصير وخانة واسعة.",
         "en": "Short labels, wide cells."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "ليه نحفظ نسخة فاضية في القوالب؟",
         "en": "Why keep a blank copy in the templates?"
        },
        "opts": [
         "عشان تتستخدم صح كل مرة",
         "عشان الطباعة أسرع",
         "عشان الملف يصغر",
         "عشان الفهرس"
        ],
        "a": 0,
        "why": {
         "ar": "النسخة الأصلية بتفضل صح.",
         "en": "The original stays correct."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الاستمارة بتنتهي بصف ___.",
         "en": "Complete: The form ends with a ___ row."
        },
        "a": [
         "توقيع",
         "signature"
        ],
        "why": {
         "ar": "التوقيع بيعتمد الاستمارة.",
         "en": "The signature approves it."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الخانات الفاضية بتبقى بحدود عشان القلم يلاقي ___.",
         "en": "Complete: The empty cells have borders so the pen finds a ___."
        },
        "a": [
         "صندوق",
         "box"
        ],
        "why": {
         "ar": "الحد بيرسم الصندوق.",
         "en": "The border draws the box."
        }
       }
      ]
     }
    ]
   },
   {
    "id": "w-u13",
    "title": {
     "ar": "الوحدة 13 — العرض والسرعة والمشروع",
     "en": "Unit 13 — Views, speed and the final project"
    },
    "lessons": [
     {
      "id": "w64",
      "mins": 13,
      "title": {
       "ar": "المسطرة والعلامات",
       "en": "The ruler and the marks"
      },
      "goal": {
       "ar": "تستخدم المسطرة تظبط المسافات بسرعة، وتشوف علامات التنسيق المخفية.",
       "en": "Use the ruler to set spacing fast, and see the hidden formatting marks."
      },
      "blocks": [
       {
        "t": "p",
        "en": "The ruler above the page is a control, not a decoration. The grey ends are the margins, the small triangles set the first line and the left edge, and the square under them moves both. Dragging a triangle changes the paragraph; typing spaces only changes that one line.",
        "ar": "المسطرة فوق الصفحة أداة تحكم مش زينة. الأطراف الرمادية هي الهوامش، والمثلثات الصغيرة بتحدد أول سطر والحافة الشمال، والمربع اللي تحتها بيحرك الاتنين. سحب المثلث بيغير الفقرة؛ وكتابة مسافات بتغير السطر ده بس."
       },
       {
        "t": "p",
        "en": "If the ruler is not visible, switch it on from View, then Ruler. The same tab holds the marks: the pilcrow button shows spaces, paragraph ends and breaks, which is the fastest way to find out why two paragraphs will not line up.",
        "ar": "لو المسطرة مش ظاهرة، شغّلها من View وبعدها Ruler. ونفس التبويب فيه العلامات: زرار علامة الفقرة بيوري المسافات ونهايات الفقرات والفواصل، وهي أسرع طريقة تعرف ليه فقرتين مش راضيين يتظبطوا."
       },
       {
        "t": "tbl",
        "head": [
         "Mark",
         "Means"
        ],
        "rows": [
         [
          "¶",
          "end of a paragraph"
         ],
         [
          "·",
          "a space"
         ],
         [
          "→",
          "a tab"
         ],
         [
          "↵",
          "a line break, same paragraph"
         ],
         [
          "page break line",
          "the page ends here"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "تظبيط بالمسطرة",
         "en": "Setting with the ruler"
        },
        "lines": [
         {
          "en": "View, Ruler, if it is hidden.",
          "ar": "View، Ruler، لو مخفية."
         },
         {
          "en": "Select the paragraph.",
          "ar": "حدد الفقرة."
         },
         {
          "en": "Drag the top triangle to 1 cm for a first line indent.",
          "ar": "اسحب المثلث العلوي لـ ١ سم لمسافة أول سطر."
         },
         {
          "en": "Drag the bottom triangle to move the whole paragraph.",
          "ar": "اسحب المثلث السفلي لتحريك الفقرة كلها."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "ruler",
          "مسطرة"
         ],
         [
          "indent",
          "مسافة بادئة"
         ],
         [
          "margin",
          "هامش"
         ],
         [
          "tab stop",
          "علامة جدولة"
         ],
         [
          "paragraph mark",
          "علامة الفقرة"
         ],
         [
          "hidden",
          "مخفي"
         ],
         [
          "drag",
          "يسحب"
         ],
         [
          "triangle",
          "مثلث"
         ],
         [
          "alignment",
          "محاذاة"
         ],
         [
          "space",
          "مسافة"
         ],
         [
          "break",
          "فاصل"
         ],
         [
          "guide",
          "دليل"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Two documents that look identical and behave differently are usually different in their hidden marks: one has spaces where the other has indents. Turning the marks on for ten seconds answers the question that otherwise takes twenty minutes of guessing.",
        "ar": "المستندين اللي شكلهم زي بعض وبيتصرفوا مختلف غالبًا مختلفين في علاماتهم المخفية: واحد فيه مسافات والتاني فيه مسافات بادئة. وتشغيل العلامات عشر ثواني بيجاوب على سؤال بياخد عشرين دقيقة تخمين."
       },
       {
        "t": "p",
        "en": "A tab stop is better than five spaces for lining up a column of numbers or a signature. Set it on the ruler by clicking where you want it, and the text jumps there exactly, in every line and with every font size.",
        "ar": "علامة الجدولة أحسن من خمس مسافات لترتيب عمود أرقام أو توقيع. ظبطها على المسطرة بالكليك في المكان اللي عايزه، والنص ينط هناك بالظبط، في كل سطر ومع أي حجم خط."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل ما تسلم",
         "en": "Before handing over"
        },
        "lines": [
         {
          "en": "Marks on: no double spaces left.",
          "ar": "العلامات شغالة: مفيش مسافات مزدوجة سايبة."
         },
         {
          "en": "No empty paragraphs used as spacing.",
          "ar": "مفيش فقرات فاضية مستخدمة كمسافة."
         },
         {
          "en": "The indents are on the ruler, not typed.",
          "ar": "المسافات على المسطرة مش مكتوبة."
         },
         {
          "en": "Marks off before printing.",
          "ar": "العلامات مقفولة قبل الطباعة."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "بند أول في محضر الاجتماع",
         "en": "First item in the meeting minutes"
        },
        "q": {
         "ar": "شغّل المسطرة عشان تظبط المسافات.",
         "en": "Turn on the ruler so you can set the spacing."
        },
        "need": {
         "ruler": true
        },
        "why": {
         "ar": "المسطرة من تبويب عرض، وبيتظبط بيها المسافات والهوامش.",
         "en": "The ruler is on View and sets indents and margins."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "المسطرة بتظهر من فين؟",
         "en": "Where is the ruler switched on?"
        },
        "opts": [
         "View ثم Ruler",
         "Home ثم Bold",
         "Insert ثم Table",
         "Review ثم Comment"
        ],
        "a": 0,
        "why": {
         "ar": "المسطرة في تبويب View.",
         "en": "The ruler is on View."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "علامة ¶ معناها:",
         "en": "The ¶ mark means:"
        },
        "opts": [
         "نهاية فقرة",
         "مسافة",
         "جدولة",
         "فاصل صفحة"
        ],
        "a": 0,
        "why": {
         "ar": "¶ نهاية الفقرة.",
         "en": "It marks a paragraph end."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "لترتيب عمود أرقام، الأفضل:",
         "en": "To line up a column of numbers, better to use:"
        },
        "opts": [
         "علامة جدولة",
         "مسافات",
         "Enter",
         "خط أكبر"
        ],
        "a": 0,
        "why": {
         "ar": "الجدولة بتظبط بالظبط.",
         "en": "A tab stop lines up exactly."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الأطراف الرمادية في المسطرة هي ___.",
         "en": "Complete: The grey ends of the ruler are the ___."
        },
        "a": [
         "الهوامش",
         "margins"
        ],
        "why": {
         "ar": "الهوامش بتظهر كأطراف رمادية.",
         "en": "Margins show as grey ends."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: علامات التنسيق لازم تتقفل قبل ___.",
         "en": "Complete: The formatting marks must be off before ___."
        },
        "a": [
         "الطباعة",
         "printing"
        ],
        "why": {
         "ar": "العلامات مش بتتطبع لكن بتشوش الشاشة.",
         "en": "They do not print but they clutter the screen."
        }
       }
      ]
     },
     {
      "id": "w65",
      "mins": 13,
      "title": {
       "ar": "التكبير وطرق العرض",
       "en": "Zoom and the page views"
      },
      "goal": {
       "ar": "تختار طريقة العرض المناسبة للشغل اللي بتعمله، وتظبط التكبير.",
       "en": "Choose the right view for the job in front of you, and set the zoom."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Zoom changes how big the page looks, not how big it prints. Ctrl with the mouse wheel zooms in and out, and the slider at the bottom right does the same. 100% shows the text at its real size, and Page Width shows the whole line without scrolling sideways.",
        "ar": "التكبير بيغير حجم الصفحة على الشاشة مش في الطباعة. وCtrl مع عجلة الماوس بيكبّر ويصغّر، والمنزلق في الركن اليمين تحت بيعمل نفس الحاجة. و100% بيوري النص بحجمه الحقيقي، وPage Width بيوري السطر كله من غير تمرير أفقي."
       },
       {
        "t": "p",
        "en": "The views are on View: Print Layout for the page as it will print, Read Mode for reading without the ribbon, Web Layout for a document that will be read on screen, and Outline for moving sections around. Most work is done in Print Layout, and the others are for checking.",
        "ar": "طرق العرض في تبويب View: Print Layout للصفحة زي ما هتتطبع، وRead Mode للقراءة من غير الشريط، وWeb Layout لمستند هيتقرا على الشاشة، وOutline لتحريك الأقسام. ومعظم الشغل في Print Layout، والباقي للمراجعة."
       },
       {
        "t": "tbl",
        "head": [
         "View",
         "Use it for"
        ],
        "rows": [
         [
          "Print Layout",
          "normal work, checking the page"
         ],
         [
          "Read Mode",
          "reading a long document, two pages side by side"
         ],
         [
          "Web Layout",
          "a document read on a screen"
         ],
         [
          "Outline",
          "moving whole sections"
         ],
         [
          "Draft",
          "fast typing, no pictures"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "تكبير سريع",
         "en": "Quick zoom"
        },
        "lines": [
         {
          "en": "Ctrl + mouse wheel to zoom.",
          "ar": "Ctrl + عجلة الماوس للتكبير."
         },
         {
          "en": "Ctrl+Alt+P for Print Layout.",
          "ar": "Ctrl+Alt+P لـ Print Layout."
         },
         {
          "en": "Page Width when the line runs off the screen.",
          "ar": "Page Width لما السطر يطلع برّه الشاشة."
         },
         {
          "en": "100% before you judge the size of the text.",
          "ar": "100% قبل ما تحكم على حجم النص."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "zoom",
          "تكبير"
         ],
         [
          "view",
          "عرض"
         ],
         [
          "print layout",
          "تخطيط الطباعة"
         ],
         [
          "read mode",
          "وضع القراءة"
         ],
         [
          "web layout",
          "تخطيط الويب"
         ],
         [
          "outline",
          "مخطط"
         ],
         [
          "draft",
          "مسودة"
         ],
         [
          "page width",
          "عرض الصفحة"
         ],
         [
          "slider",
          "منزلق"
         ],
         [
          "scroll",
          "يمرر"
         ],
         [
          "fit",
          "يلائم"
         ],
         [
          "scale",
          "مقياس"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Never judge a document's font size while zoomed out. Text at 60% looks small and the temptation is to make it bigger, and then the printed page has 14 point body text that reads like a children's book. Look at 100% before changing any size.",
        "ar": "متحكمش على حجم الخط وانت مصغّر. النص على ٦٠٪ بيبان صغير والرغبة بتبقى تكبّره، وبعدها الصفحة المطبوعة يبقى فيها متن ١٤ نقطة بيقرا كأنه كتاب أطفال. بص على ١٠٠٪ قبل ما تغيّر أي حجم."
       },
       {
        "t": "p",
        "en": "Read Mode is worth knowing for one reason: it shows two pages side by side, which is how a report is actually read. A layout problem that is invisible page by page, like a heading at the bottom of one page and its text on the next, shows up immediately in two pages.",
        "ar": "وضع القراءة يستاهل تعرفه لسبب واحد: بيعرض صفحتين جنب بعض، وده الشكل اللي التقرير بيتقرا بيه فعلًا. ومشكلة التخطيط اللي مش بتبان صفحة صفحة، زي عنوان في آخر صفحة ونصه في اللي بعدها، بتظهر على طول في صفحتين."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل المراجعة النهائية",
         "en": "Before the final check"
        },
        "lines": [
         {
          "en": "100% for the text size.",
          "ar": "١٠٠٪ لحجم النص."
         },
         {
          "en": "Two pages side by side for the layout.",
          "ar": "صفحتين جنب بعض للتخطيط."
         },
         {
          "en": "Print Layout for the page breaks.",
          "ar": "Print Layout لفواصل الصفحات."
         },
         {
          "en": "Outline to check the headings.",
          "ar": "Outline لمراجعة العناوين."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "تقرير المركز - يناير 2026",
         "en": "The centre's report - January 2026"
        },
        "q": {
         "ar": "كبّر العرض عشان تقرا النص بحجمه الحقيقي.",
         "en": "Zoom in so you read the text at its real size."
        },
        "need": {
         "zoom": true
        },
        "why": {
         "ar": "التكبير من تبويب عرض، وبيغير حجم العرض مش الطباعة.",
         "en": "Zoom is on View and changes the screen, not the print."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "التكبير بيغير إيه؟",
         "en": "What does zoom change?"
        },
        "opts": [
         "حجم العرض على الشاشة",
         "حجم الطباعة",
         "حجم الخط",
         "عدد الصفحات"
        ],
        "a": 0,
        "why": {
         "ar": "التكبير للشاشة بس.",
         "en": "Zoom is screen only."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز تشوف صفحتين جنب بعض:",
         "en": "You want two pages side by side:"
        },
        "opts": [
         "Read Mode",
         "Draft",
         "Outline",
         "Web Layout"
        ],
        "a": 0,
        "why": {
         "ar": "وضع القراءة بيعرض صفحتين.",
         "en": "Read Mode shows two pages."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "إزاي تكبّر بعجلة الماوس؟",
         "en": "How do you zoom with the mouse wheel?"
        },
        "opts": [
         "Ctrl + العجلة",
         "Shift + العجلة",
         "Alt + العجلة",
         "العجلة لوحدها"
        ],
        "a": 0,
        "why": {
         "ar": "Ctrl مع العجلة.",
         "en": "Ctrl with the wheel."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: قبل ما تحكم على حجم الخط، خلي التكبير ___.",
         "en": "Complete: Before judging the font size, set the zoom to ___."
        },
        "a": [
         "100%"
        ],
        "why": {
         "ar": "١٠٠٪ هو الحجم الحقيقي.",
         "en": "100% is the real size."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: عرض المخطط بيستخدم لتحريك ___.",
         "en": "Complete: Outline view is used to move ___."
        },
        "a": [
         "الأقسام",
         "sections"
        ],
        "why": {
         "ar": "Outline لتحريك الأقسام.",
         "en": "Outline moves sections."
        }
       }
      ]
     },
     {
      "id": "w66",
      "mins": 14,
      "title": {
       "ar": "اختصارات وورد اللي بتوفر وقت",
       "en": "The Word shortcuts that save time"
      },
      "goal": {
       "ar": "تحفظ عشر اختصارات بتستخدمها كل يوم وتشتغل بيهم بدل الماوس.",
       "en": "Learn ten shortcuts you use daily and work with them instead of the mouse."
      },
      "blocks": [
       {
        "t": "p",
        "en": "Ten shortcuts cover most of a working day in Word: Ctrl+S, Ctrl+Z, Ctrl+Y, Ctrl+C, Ctrl+X, Ctrl+V, Ctrl+B, Ctrl+F, Ctrl+P, Ctrl+Enter. Each one replaces a trip to the ribbon, and ten trips a page is most of an afternoon.",
        "ar": "عشر اختصارات بيغطوا معظم يوم شغل في وورد: Ctrl+S، Ctrl+Z، Ctrl+Y، Ctrl+C، Ctrl+X، Ctrl+V، Ctrl+B، Ctrl+F، Ctrl+P، Ctrl+Enter. وكل واحد بيوفر رحلة للشريط، وعشر رحلات في الصفحة معظم بعد الضهر."
       },
       {
        "t": "tbl",
        "head": [
         "Keys",
         "Does",
         "Keys",
         "Does"
        ],
        "rows": [
         [
          "Ctrl+S",
          "save",
          "Ctrl+F",
          "find"
         ],
         [
          "Ctrl+Z",
          "undo",
          "Ctrl+H",
          "replace"
         ],
         [
          "Ctrl+Y",
          "redo",
          "Ctrl+P",
          "print"
         ],
         [
          "Ctrl+C",
          "copy",
          "Ctrl+Enter",
          "page break"
         ],
         [
          "Ctrl+V",
          "paste",
          "Ctrl+A",
          "select all"
         ]
        ]
       },
       {
        "t": "p",
        "en": "Selection shortcuts are the ones nobody teaches: Ctrl+Shift+Right selects a word, Ctrl+Shift+Down selects a paragraph, Shift+Click extends to where you click, and Ctrl+A takes everything. Selecting first and pressing second is the habit that saves the most time.",
        "ar": "اختصارات التحديد هي اللي محدش بيعلمها: Ctrl+Shift+يمين بيحدد كلمة، وCtrl+Shift+تحت بيحدد فقرة، وShift+كليك بيمد التحديد للمكان اللي دوست فيه، وCtrl+A بياخد الكل. وتحدد الأول وتدوس بعدين هي العادة اللي بتوفر أكتر وقت."
       },
       {
        "t": "ex",
        "title": {
         "ar": "شغل بلا ماوس",
         "en": "Working without the mouse"
        },
        "lines": [
         {
          "en": "Ctrl+S after every paragraph.",
          "ar": "Ctrl+S بعد كل فقرة."
         },
         {
          "en": "Ctrl+F to jump to a word.",
          "ar": "Ctrl+F للنط لكلمة."
         },
         {
          "en": "Ctrl+Enter to start a page.",
          "ar": "Ctrl+Enter لبدء صفحة."
         },
         {
          "en": "Ctrl+Shift+Down to select a paragraph and format it.",
          "ar": "Ctrl+Shift+تحت لتحديد فقرة وتنسيقها."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "shortcut",
          "اختصار"
         ],
         [
          "keyboard",
          "كيبورد"
         ],
         [
          "save",
          "يحفظ"
         ],
         [
          "undo",
          "تراجع"
         ],
         [
          "redo",
          "إعادة"
         ],
         [
          "paste",
          "يلزق"
         ],
         [
          "select all",
          "تحديد الكل"
         ],
         [
          "page break",
          "فاصل صفحة"
         ],
         [
          "find",
          "بحث"
         ],
         [
          "print",
          "طباعة"
         ],
         [
          "copy",
          "نسخ"
         ],
         [
          "cut",
          "قص"
         ]
        ]
       },
       {
        "t": "note",
        "en": "If a shortcut does nothing, the cursor is probably in the wrong place: Ctrl+B does nothing visible with no text selected and nothing typed after it, and Ctrl+Enter does nothing useful inside a table cell. Shortcuts act where the cursor is.",
        "ar": "لو اختصار مش بيعمل حاجة، فالمؤشر غالبًا في المكان الغلط: Ctrl+B مش بيعمل حاجة ظاهرة من غير تحديد ولا كتابة بعده، وCtrl+Enter مش بيفيد جوّا خانة جدول. الاختصارات بتشتغل في مكان المؤشر."
       },
       {
        "t": "p",
        "en": "Learn three a week, not ten a day. A shortcut becomes a habit only when the hand reaches for it without thinking, and a list of twenty memorised for an exam is a list of twenty forgotten by the next month.",
        "ar": "اتعلم تلاتة في الأسبوع، مش عشرة في اليوم. والاختصار بيبقى عادة لما الإيد تروحله من غير تفكير، وقايمة عشرين محفوظة للامتحان هي قايمة عشرين منسية الشهر الجاي."
       },
       {
        "t": "ex",
        "title": {
         "ar": "اختبر نفسك",
         "en": "Test yourself"
        },
        "lines": [
         {
          "en": "Save without the mouse: Ctrl+S.",
          "ar": "احفظ من غير الماوس: Ctrl+S."
         },
         {
          "en": "Undo without the mouse: Ctrl+Z.",
          "ar": "ارجع من غير الماوس: Ctrl+Z."
         },
         {
          "en": "Select a paragraph: Ctrl+Shift+Down.",
          "ar": "حدد فقرة: Ctrl+Shift+تحت."
         },
         {
          "en": "Find a word: Ctrl+F.",
          "ar": "دوّر على كلمة: Ctrl+F."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "Ctrl+Enter بيعمل إيه؟",
         "en": "What does Ctrl+Enter do?"
        },
        "opts": [
         "فاصل صفحة",
         "يحفظ",
         "يطبع",
         "يبحث"
        ],
        "a": 0,
        "why": {
         "ar": "Ctrl+Enter فاصل صفحة.",
         "en": "It inserts a page break."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "عايز تحدد فقرة كاملة بالكيبورد:",
         "en": "You want to select a whole paragraph with the keyboard:"
        },
        "opts": [
         "Ctrl+Shift+Down",
         "Ctrl+A",
         "Shift+Enter",
         "Ctrl+P"
        ],
        "a": 0,
        "why": {
         "ar": "Ctrl+Shift+تحت بيحدد الفقرة.",
         "en": "Ctrl+Shift+Down selects the paragraph."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "Ctrl+H بيعمل إيه؟",
         "en": "What does Ctrl+H do?"
        },
        "opts": [
         "استبدال",
         "حفظ",
         "طباعة",
         "تكبير"
        ],
        "a": 0,
        "why": {
         "ar": "Ctrl+H للاستبدال.",
         "en": "Ctrl+H is replace."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "أحسن طريقة تحفظ اختصارات؟",
         "en": "The best way to learn shortcuts?"
        },
        "opts": [
         "تلاتة كل أسبوع وتستخدمهم",
         "عشرين مرة واحدة",
         "تكتبهم في ورقة",
         "متتعلمهمش"
        ],
        "a": 0,
        "why": {
         "ar": "القليل المستخدم بيبقى عادة.",
         "en": "A few, used, become habits."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: Ctrl+___ بيحدد المستند كله.",
         "en": "Complete: Ctrl+___ selects the whole document."
        },
        "a": [
         "A"
        ],
        "why": {
         "ar": "A = All.",
         "en": "A is All."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: Ctrl+___ بيحفظ.",
         "en": "Complete: Ctrl+___ saves."
        },
        "a": [
         "S"
        ],
        "why": {
         "ar": "S = Save.",
         "en": "S is Save."
        }
       }
      ]
     },
     {
      "id": "w67",
      "mins": 13,
      "title": {
       "ar": "إعدادات وورد المفيدة",
       "en": "The Word settings worth changing"
      },
      "goal": {
       "ar": "تظبط خمس إعدادات بتوفر وقت كل يوم: الحفظ التلقائي والخط الافتراضي والتصحيح.",
       "en": "Set five settings that save time daily: autosave, the default font, and the corrections."
      },
      "blocks": [
       {
        "t": "p",
        "en": "File, then Options, holds every setting. Four are worth changing on the first day: AutoRecover every 5 minutes instead of 10, the default font and size for new documents, the proofing language, and Show formatting marks on by default while you learn.",
        "ar": "File وبعدها Options فيه كل الإعدادات. وأربعة يستاهلوا يتغيروا في أول يوم: الحفظ التلقائي كل ٥ دقايق بدل ١٠، والخط والحجم الافتراضيين للمستندات الجديدة، ولغة التدقيق، وإظهار علامات التنسيق افتراضيًا وانت بتتعلم."
       },
       {
        "t": "p",
        "en": "The default font is set from the Font dialog with Set as Default, and it applies to every new document. A centre that writes in Arabic needs a font that renders Arabic well and a size that prints at 12 or 14, and setting it once removes the fix from every future file.",
        "ar": "الخط الافتراضي بيتظبط من نافذة Font بـ Set as Default، وبيتطبق على كل مستند جديد. والمركز اللي بيكتب عربي محتاج خط بيعرض العربي كويس وحجم بيطبع على ١٢ أو ١٤، وظبطه مرة بيشيل التصليح من كل ملف جاي."
       },
       {
        "t": "tbl",
        "head": [
         "Setting",
         "Where",
         "Value"
        ],
        "rows": [
         [
          "AutoRecover minutes",
          "Options, Save",
          "5"
         ],
         [
          "Default font and size",
          "Font dialog, Set as Default",
          "Arabic font, 12 or 14"
         ],
         [
          "Proofing language",
          "Options, Language",
          "Arabic (Egypt)"
         ],
         [
          "Show formatting marks",
          "Options, Display",
          "on while learning"
         ],
         [
          "Recent documents",
          "Options, Advanced",
          "10, for privacy"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "ظبط أول يوم",
         "en": "First day setup"
        },
        "lines": [
         {
          "en": "File, Options, Save: AutoRecover 5 minutes.",
          "ar": "File، Options، Save: الحفظ التلقائي ٥ دقايق."
         },
         {
          "en": "Font: the Arabic font, size 12, Set as Default.",
          "ar": "Font: الخط العربي، حجم ١٢، Set as Default."
         },
         {
          "en": "Language: Arabic Egypt for proofing.",
          "ar": "Language: عربي مصر للتدقيق."
         },
         {
          "en": "Display: show formatting marks while learning.",
          "ar": "Display: إظهار علامات التنسيق وانت بتتعلم."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "options",
          "إعدادات"
         ],
         [
          "default",
          "افتراضي"
         ],
         [
          "autorecover",
          "استرجاع تلقائي"
         ],
         [
          "proofing",
          "تدقيق"
         ],
         [
          "display",
          "عرض"
         ],
         [
          "advanced",
          "متقدم"
         ],
         [
          "recent",
          "الأخيرة"
         ],
         [
          "privacy",
          "خصوصية"
         ],
         [
          "apply",
          "يطبّق"
         ],
         [
          "reset",
          "يعيد الضبط"
         ],
         [
          "preference",
          "تفضيل"
         ],
         [
          "template",
          "قالب"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Options on a shared computer belong to the machine, not to the document. If you set the default font on the centre's computer, the next student inherits it, which is usually what you want; on a borrowed laptop, change nothing and fix the document instead.",
        "ar": "الإعدادات على جهاز مشترك بتاعة الجهاز مش المستند. ولو ظبطت الخط الافتراضي على جهاز المركز، الطالب اللي بعدك بيورثه، وده غالبًا اللي انت عايزه؛ وعلى لابتوب مستعار، متغيّرش حاجة وصلح المستند بداله."
       },
       {
        "t": "p",
        "en": "One setting is worth knowing for privacy: the list of recent documents on the File screen shows every file you opened, including one you would rather not show. Clear it from Options, Advanced, Display, Show this number of Recent Documents, set to 0.",
        "ar": "إعداد واحد يستاهل تعرفه للخصوصية: قايمة المستندات الأخيرة في شاشة File بتوري كل ملف فتحته، حتى اللي مش عايزه يبان. امسحها من Options، Advanced، Display، Show this number of Recent Documents، وخليها ٠."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل ما تسيب الجهاز",
         "en": "Before leaving the machine"
        },
        "lines": [
         {
          "en": "Sign out of your accounts.",
          "ar": "اخرج من حساباتك."
         },
         {
          "en": "Clear the recent documents list if it is shared.",
          "ar": "امسح قايمة الأخيرة لو الجهاز مشترك."
         },
         {
          "en": "Close the documents you opened.",
          "ar": "اقفل المستندات اللي فتحتها."
         },
         {
          "en": "Leave the default font as the centre wants it.",
          "ar": "سيب الخط الافتراضي زي ما المركز عايزه."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "إعدادات وورد فين؟",
         "en": "Where are Word's settings?"
        },
        "opts": [
         "File ثم Options",
         "Home ثم Font",
         "View ثم Zoom",
         "Review ثم Comment"
        ],
        "a": 0,
        "why": {
         "ar": "Options تحت File.",
         "en": "Options is under File."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الخط الافتراضي بيتظبط إزاي؟",
         "en": "How is the default font set?"
        },
        "opts": [
         "من نافذة Font ثم Set as Default",
         "من الطباعة",
         "من الفهرس",
         "من الترويسة"
        ],
        "a": 0,
        "why": {
         "ar": "Set as Default في نافذة الخط.",
         "en": "Set as Default in the Font dialog."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الحفظ التلقائي كل ٥ دقايق أحسن من ١٠ ليه؟",
         "en": "Why is a 5 minute autosave better than 10?"
        },
        "opts": [
         "بتخسر شغل أقل لو الكهربا قطعت",
         "بيطبع أسرع",
         "بيصغّر الملف",
         "بيغيّر الخط"
        ],
        "a": 0,
        "why": {
         "ar": "فترة أقل = شغل أقل بيضيع.",
         "en": "Shorter interval, less lost work."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "قايمة المستندات الأخيرة بتأثر على إيه؟",
         "en": "The recent documents list affects what?"
        },
        "opts": [
         "خصوصية الملفات اللي فتحتها",
         "حجم الملف",
         "سرعة الطباعة",
         "لون الصفحة"
        ],
        "a": 0,
        "why": {
         "ar": "بتوري كل ملف فتحته.",
         "en": "It shows every file you opened."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: إظهار علامات التنسيق من Options ثم ___.",
         "en": "Complete: Formatting marks are switched on from Options, then ___."
        },
        "a": [
         "Display"
        ],
        "why": {
         "ar": "Display فيه خيار العلامات.",
         "en": "Display holds the marks option."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الإعدادات بتتطبق على ___ مش على المستند.",
         "en": "Complete: Options apply to the ___ , not the document."
        },
        "a": [
         "الجهاز",
         "machine",
         "computer"
        ],
        "why": {
         "ar": "الإعدادات بتاعة الجهاز.",
         "en": "Settings belong to the machine."
        }
       }
      ]
     },
     {
      "id": "w68",
      "mins": 16,
      "title": {
       "ar": "مشروع نهائي: كتيّب المركز",
       "en": "Final project: the centre's booklet"
      },
      "goal": {
       "ar": "تعمل كتيّب من أربع صفحات فيه غلاف وفهرس وصور وجدول، جاهز للطباعة على وشين.",
       "en": "Produce a four page booklet with a cover, contents, pictures and a table, ready for two sided printing."
      },
      "blocks": [
       {
        "t": "p",
        "en": "The booklet is the exam for this subject: four pages, A5 or A4, with a cover, a contents page, two pages of content, one table, two pictures with captions, a footer with page numbers, and a two sided print. Every lesson in the course appears in it once.",
        "ar": "الكتيّب هو امتحان المادة: أربع صفحات، A5 أو A4، بغلاف وفهرس وصفحتين محتوى وجدول وصورتين بتعليقات وتذييل بأرقام صفحات، وطباعة على وشين. وكل درس في الكورس بيظهر فيه مرة."
       },
       {
        "t": "tbl",
        "head": [
         "Page",
         "Content",
         "From which lesson"
        ],
        "rows": [
         [
          "1",
          "cover with logo and title",
          "header and letterhead"
         ],
         [
          "2",
          "contents and a short introduction",
          "contents page"
         ],
         [
          "3",
          "the courses table with a caption",
          "tables and captions"
         ],
         [
          "4",
          "two pictures with captions and a closing line",
          "pictures and wrapping"
         ]
        ]
       },
       {
        "t": "ex",
        "title": {
         "ar": "البناء",
         "en": "Building it"
        },
        "lines": [
         {
          "en": "1. Set A5, margins 1.5 cm, one Arabic font.",
          "ar": "١. ظبط A5، وهوامش ١.٥ سم، وخط عربي واحد."
         },
         {
          "en": "2. Build the four pages with headings, not bold text.",
          "ar": "٢. ابني الأربع صفحات بعناوين بأنماط، مش نص غامق."
         },
         {
          "en": "3. Add the table, then its caption above it.",
          "ar": "٣. ضيف الجدول، وبعدها تعليقه فوقه."
         },
         {
          "en": "4. Add the two pictures, wrap Square, captions below.",
          "ar": "٤. ضيف الصورتين، التفاف Square، والتعليقات تحت."
         },
         {
          "en": "5. Contents page, then update it, then print both sides.",
          "ar": "٥. صفحة الفهرس، وبعدها حدّثها، وبعدها اطبع على وشين."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "booklet",
          "كتيب"
         ],
         [
          "cover",
          "غلاف"
         ],
         [
          "contents",
          "فهرس"
         ],
         [
          "caption",
          "تعليق"
         ],
         [
          "footer",
          "تذييل"
         ],
         [
          "two sided",
          "على وشين"
         ],
         [
          "layout",
          "تخطيط"
         ],
         [
          "margin",
          "هامش"
         ],
         [
          "font",
          "خط"
         ],
         [
          "print",
          "طباعة"
         ],
         [
          "update",
          "يحدّث"
         ],
         [
          "final",
          "نهائي"
         ]
        ]
       },
       {
        "t": "note",
        "en": "Two sided printing on a home printer is done in two passes: print the odd pages, take the stack out, put it back the other way up, and print the even pages. Do one sheet first and mark it with a pencil before you trust the order of the whole stack.",
        "ar": "الطباعة على وشين في طابعة البيت بتتعمل على مرحلتين: اطبع الصفحات الفردية، شيل الرزمة، ارجعها مقلوبة، واطبع الزوجية. واعمل ورقة واحدة الأول وعلّم عليها بقلم قبل ما تثق في ترتيب الرزمة كلها."
       },
       {
        "t": "p",
        "en": "The last check is on paper: fold the four pages into a booklet and read it in your hand. A cover that looks right on a screen can be upside down when folded, and the only way to know is to fold it and look.",
        "ar": "الفحص الأخير على ورق: اطوي الأربع صفحات كتيّب واقراه في إيدك. والغلاف اللي بيبان صح على الشاشة ممكن يطلع مقلوب لما يتطوى، والطريقة الوحيدة تعرف إنك تطويه وتبص."
       },
       {
        "t": "ex",
        "title": {
         "ar": "قبل التسليم",
         "en": "Before handing in"
        },
        "lines": [
         {
          "en": "Four pages, no blank page at the end.",
          "ar": "أربع صفحات، مفيش صفحة فاضية في الآخر."
         },
         {
          "en": "Contents updated and correct.",
          "ar": "الفهرس محدّث وصح."
         },
         {
          "en": "Every picture and table has a caption.",
          "ar": "كل صورة وجدول ليهم تعليق."
         },
         {
          "en": "Folded and read in the hand.",
          "ar": "متطوي ومقروء في الإيد."
         }
        ]
       },
       {
        "t": "p",
        "en": "Choose A5 for a booklet that fits in a hand, and A4 for one that will be filed. The size decides how much text fits on a page, so choose it before writing a word: the same text that fills two A4 pages fills four A5 pages, and the contents page changes with it.",
        "ar": "اختار A5 لكتيب يدخل في الإيد، وA4 لكتيب هيتحفظ في ملف. والمقاس بيحدد النص اللي يدخل في الصفحة، فاختاره قبل ما تكتب كلمة: نفس النص اللي بياخد صفحتين A4 بياخد أربع A5، والفهرس بيتغير معاه."
       }
      ],
      "ex": [
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "كتيب المركز - دليل الدورات",
         "en": "The centre's booklet - course guide"
        },
        "q": {
         "ar": "حط عنوان الكتيّب في رأس الصفحة.",
         "en": "Put the booklet's title in the header."
        },
        "need": {
         "header": true
        },
        "why": {
         "ar": "رأس الصفحة من إدراج، وبيتكرر في كل صفحة.",
         "en": "Header is on Insert and repeats on every page."
        }
       },
       {
        "type": "task",
        "app": "word",
        "text": {
         "ar": "دورة صيانة كهربائية",
         "en": "Electrical maintenance course"
        },
        "q": {
         "ar": "حوّل جدول الدورات لقايمة نقطية في صفحة المحتوى.",
         "en": "Turn the courses list into a bulleted list on the contents page."
        },
        "need": {
         "bullets": true
        },
        "why": {
         "ar": "التعداد النقطي من الصفحة الرئيسية.",
         "en": "Bullets are on Home."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "الكتيب بيتطبع إزاي؟",
         "en": "How is the booklet printed?"
        },
        "opts": [
         "على وشين على مرحلتين",
         "وش واحد بس",
         "ملون دايمًا",
         "من غير هوامش"
        ],
        "a": 0,
        "why": {
         "ar": "الفردية ثم الزوجية.",
         "en": "Odd pages, then even."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "تعليق الجدول في الكتيّب فين؟",
         "en": "Where is the table's caption in the booklet?"
        },
        "opts": [
         "فوق الجدول",
         "تحته",
         "في الفهرس",
         "في التذييل"
        ],
        "a": 0,
        "why": {
         "ar": "تعليق الجدول فوقه.",
         "en": "Above the table."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الفحص الأخير للكتيب بيتم على ___.",
         "en": "Complete: The booklet's final check is done on ___."
        },
        "a": [
         "ورق",
         "paper"
        ],
        "why": {
         "ar": "الورق هو الحكم.",
         "en": "Paper is the test."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: الكتيّب أربع صفحات، فمفيش صفحة ___ في الآخر.",
         "en": "Complete: The booklet is four pages, so there is no blank page at the ___."
        },
        "a": [
         "فاضية",
         "end"
        ],
        "why": {
         "ar": "أربع صفحات بالظبط.",
         "en": "Exactly four pages."
        }
       }
      ]
     },
     {
      "id": "w69",
      "mins": 15,
      "title": {
       "ar": "مراجعة شاملة: قايمة مهارات وورد",
       "en": "Final review: the Word skills list"
      },
      "goal": {
       "ar": "تتأكد إنك بتعرف كل مهارة في الكورس، وتعمل خطة للأسبوع اللي بعده.",
       "en": "Check that you can do every skill in the course, and make a plan for the week after."
      },
      "blocks": [
       {
        "t": "p",
        "en": "This lesson is a list to test yourself against, not to read. Go down it, and for each line ask: can I do this now, without notes, on a computer? Anything you cannot do is the thing to practise this week, and the ones you can are the ones you can put on a CV.",
        "ar": "الدرس ده قايمة تختبر نفسك بيها مش تقراها. امشي عليها، وكل سطر اسأل: أقدر أعمل ده دلوقتي من غير ورق وعلى جهاز؟ واللي مش قادر عليه هو اللي تتمرن عليه الأسبوع ده، واللي قادر عليه هو اللي تكتبه في سيرتك."
       },
       {
        "t": "tbl",
        "head": [
         "Skill",
         "Lesson"
        ],
        "rows": [
         [
          "create, save and name a file",
          "w11"
         ],
         [
          "set Arabic and English direction",
          "w12"
         ],
         [
          "format text, alignment, lists",
          "w16-w18"
         ],
         [
          "spacing and indents",
          "w19"
         ],
         [
          "styles and headings",
          "w20, w40"
         ],
         [
          "tables: build, merge, borders, widths",
          "w22-w26"
         ],
         [
          "pictures: insert, crop, wrap",
          "w28-w30"
         ],
         [
          "header, footer, page numbers",
          "w33, w37"
         ],
         [
          "margins, orientation, sections",
          "w34-w36"
         ],
         [
          "contents page and footnotes",
          "w41, w42"
         ],
         [
          "captions and reference list",
          "w43, w44"
         ],
         [
          "spelling, comments, track changes",
          "w46-w48"
         ],
         [
          "compare two versions",
          "w49"
         ],
         [
          "templates and mail merge",
          "w52-w56"
         ],
         [
          "print, export PDF, recover a file",
          "w38, w39, w57"
         ]
        ]
       },
       {
        "t": "p",
        "en": "The three skills that get used every single day are saving with a proper name, formatting with styles instead of bold, and printing the right pages. If the week after the course only gives you time for three things, it should be those three, because they are the ones an employer notices in the first hour.",
        "ar": "التلات مهارات اللي بتتستخدم كل يوم هي الحفظ باسم واضح، والتنسيق بالأنماط مش بالغامق، والطباعة الصح. ولو الأسبوع اللي بعد الكورس مدّك وقت لتلاتة بس، فخليهم هما التلاتة، لأنهم اللي صاحب العمل بياخد باله منهم في أول ساعة."
       },
       {
        "t": "ex",
        "title": {
         "ar": "اختبر نفسك",
         "en": "Test yourself"
        },
        "lines": [
         {
          "en": "Make a two page report with a contents page in 20 minutes.",
          "ar": "اعمل تقرير صفحتين بفهرس في ٢٠ دقيقة."
         },
         {
          "en": "Make a table of 20 students with borders and a heading row.",
          "ar": "اعمل جدول ٢٠ طالب بحدود وصف عناوين."
         },
         {
          "en": "Merge 5 certificates from a small table.",
          "ar": "ادمج ٥ شهادات من جدول صغير."
         },
         {
          "en": "Print pages 1 and 3 only, two sided.",
          "ar": "اطبع صفحة ١ و٣ بس، على وشين."
         }
        ]
       },
       {
        "t": "words",
        "items": [
         [
          "skill",
          "مهارة"
         ],
         [
          "review",
          "مراجعة"
         ],
         [
          "practice",
          "تمرين"
         ],
         [
          "confident",
          "واثق"
         ],
         [
          "report",
          "تقرير"
         ],
         [
          "template",
          "قالب"
         ],
         [
          "merge",
          "دمج"
         ],
         [
          "print",
          "طباعة"
         ],
         [
          "export",
          "تصدير"
         ],
         [
          "employer",
          "صاحب عمل"
         ],
         [
          "habit",
          "عادة"
         ],
         [
          "improve",
          "يحسّن"
         ]
        ]
       },
       {
        "t": "note",
        "en": "A skill you practised once is a skill you have seen, not one you have. Do the same task three times on three different documents, and by the third time your hands know where the buttons are and your eyes are on the work instead of the ribbon.",
        "ar": "المهارة اللي اتمرنت عليها مرة واحدة مهارة شفتها، مش مهارة عندك. اعمل نفس المهمة تلات مرات على تلات مستندات، والمرة التالتة إيدك تبقى عارفة الأزرار فين وعينك على الشغل مش على الشريط."
       },
       {
        "t": "p",
        "en": "Keep one folder of your own work: the report, the CV, the certificate merge, the booklet. When an employer asks what you can do, that folder is the answer, and it is more convincing than any sentence in an interview.",
        "ar": "خلي فولدر فيه شغلك: التقرير والسيرة والشهادات المدموجة والكتيب. ولما صاحب عمل يسأل بتعرف تعمل إيه، الفولدر ده هو الإجابة، وهو أقنع من أي جملة في مقابلة."
       },
       {
        "t": "ex",
        "title": {
         "ar": "الأسبوع اللي بعد الكورس",
         "en": "The week after the course"
        },
        "lines": [
         {
          "en": "Day 1: a two page report with a contents page.",
          "ar": "يوم ١: تقرير صفحتين بفهرس."
         },
         {
          "en": "Day 2: a table and a picture with captions.",
          "ar": "يوم ٢: جدول وصورة بتعليقات."
         },
         {
          "en": "Day 3: merge five certificates.",
          "ar": "يوم ٣: دمج ٥ شهادات."
         },
         {
          "en": "Day 4: a CV in the centre's template.",
          "ar": "يوم ٤: سيرة على قالب المركز."
         },
         {
          "en": "Day 5: print the booklet on both sides.",
          "ar": "يوم ٥: اطبع الكتيّب على وشين."
         }
        ]
       }
      ],
      "ex": [
       {
        "type": "choice",
        "q": {
         "ar": "إزاي تعرف إنك بتعرف مهارة؟",
         "en": "How do you know you can do a skill?"
        },
        "opts": [
         "تعملها من غير ورق على جهاز",
         "تقرا عنها",
         "تحفظ الدرس",
         "تشوف فيديو"
        ],
        "a": 0,
        "why": {
         "ar": "التطبيق من غير مساعدة هو الاختبار.",
         "en": "Doing it unaided is the test."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "أهم تلات مهارات كل يوم:",
         "en": "The three daily skills:"
        },
        "opts": [
         "الحفظ باسم واضح والأنماط والطباعة الصح",
         "الصور والألوان والفهرس",
         "الدمج والقوالب والتصدير",
         "التعليقات والمراجعة والبحث"
        ],
        "a": 0,
        "why": {
         "ar": "الحفظ والتنسيق والطباعة.",
         "en": "Save, styles, print."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "إيه اللي يقنع صاحب العمل أكتر؟",
         "en": "What convinces an employer more?"
        },
        "opts": [
         "فولدر فيه شغلك",
         "كلام في المقابلة",
         "شهادة بس",
         "صورة"
        ],
        "a": 0,
        "why": {
         "ar": "الشغل نفسه هو الدليل.",
         "en": "The work itself is the evidence."
        }
       },
       {
        "type": "choice",
        "q": {
         "ar": "المهارة اللي اتمرنت عليها مرة واحدة:",
         "en": "A skill practised once is:"
        },
        "opts": [
         "شفتها مش عندك",
         "بقت عادة",
         "كافية",
         "أحسن من التلاتة"
        ],
        "a": 0,
        "why": {
         "ar": "التكرار هو اللي بيثبت المهارة.",
         "en": "Repetition is what fixes it."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: اعمل نفس المهمة ___ مرات على مستندات مختلفة.",
         "en": "Complete: Do the same task ___ times on different documents."
        },
        "a": [
         "٣",
         "3",
         "تلات"
        ],
        "why": {
         "ar": "التلاتة بيثبتوا الحركة.",
         "en": "Three times fixes the movement."
        }
       },
       {
        "type": "fill",
        "q": {
         "ar": "أكمل: التنسيق بالأنماط أهم من التنسيق بـ ___.",
         "en": "Complete: Formatting with styles beats formatting with ___."
        },
        "a": [
         "الغامق",
         "bold"
        ],
        "why": {
         "ar": "الأنماط بتتغير مرة وتسري على الكل.",
         "en": "Styles change once and reach everything."
        }
       }
      ]
     }
    ]
   }
  ]
 }
};
