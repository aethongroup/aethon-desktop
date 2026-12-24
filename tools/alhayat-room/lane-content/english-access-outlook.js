/* Course items for the Al-Hayat classroom app: english, access and outlook.
   Shape is the app's own: subject key > topic key > array of items, each with ar + en.
   Extra fields travel through untouched and the screens ignore them: kind (rule, step,
   def, example, mistake, phrase, word, shortcut), lesson (the lesson id it is taught in),
   topic (its Arabic title), keys + where on a shortcut, path on a click sequence, fix on
   a common mistake. Generated from build/topics/*.py by build/build-items.py - edit the
   topic file, not this one. */
window.CONTENT_ITEMS = {
 "english": {
  "basics": [
   {
    "ar": "فعل be في المضارع ليه تلات صور بس: am مع I، وis مع he/she/it، وare مع you/we/they.",
    "en": "I am · you are · he/she/it is · we are · they are.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "التعريف بالنفس بترتيب ثابت: الاسم، بعدين الشغل، بعدين البلد.",
    "en": "I am Ahmed. I am a technician from Cairo.",
    "kind": "example",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "الاختصار في الكلام والكتابة العادية: I'm وhe's وshe's وit's وyou're وwe're وthey're.",
    "en": "I'm a student. She's a teacher. They're from Fayoum.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "النفي بنحط not بعد be على طول، والاختصار isn't وaren't.",
    "en": "He is not here. = He isn't here. We are not late. = We aren't late.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "سؤال be بيتقدّم على الفاعل: Are you…? Is he…? والإجابة القصيرة بتعيد الضمير مع be.",
    "en": "Are you a student? — Yes, I am. / No, I'm not.",
    "kind": "example",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "في الإجابة القصيرة بالإيجاب مبنختصرش: Yes, I am (مش Yes, I'm).",
    "en": "Yes, I am. · Yes, she is. · No, they aren't.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "ضمائر الفاعل: I, you, he, she, it, we, they. هي اللي بتبدأ الجملة وبتحل محل الاسم.",
    "en": "I, you, he, she, it, we, they — the subject of the sentence.",
    "kind": "def",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "الضمير it بنستخدمه للمكان والحاجة والحيوان، مش بس للجماد: It is a big centre.",
    "en": "it = a thing, a place, an animal, or the weather/time: It is hot today.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "صفات الملكية بتيجي قبل الاسم: my, your, his, her, its, our, their.",
    "en": "my book · your phone · his car · her name · our centre · their class.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "her معناها ملكية لبنت، وhis ملكية لولد. الاسم اللي بعدها مش بيتغير.",
    "en": "Ahmed and his sister Mona and her bag.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "ملكية الأسماء بـ 's: الاسم + 's + الحاجة المملوكة.",
    "en": "Ahmed's phone · the teacher's room · my sister's car.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "الجمع اللي بياخد ' بره الـ s: the students' books (كتب الطلبة كلهم).",
    "en": "the student's book (book of one student) / the students' books (books of all students).",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "a قبل الكلمة اللي بتبدأ بصوت ساكن، وan قبل الصوت المتحرك (a, e, i, o, u).",
    "en": "a table, a car, a job / an apple, an engineer, an hour.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "an بتيجي حسب الصوت مش الحرف: an hour (الـ h ساكنة)، وa university (بتبدأ بصوت /ju/).",
    "en": "an hour, an honest man / a university, a European city.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "the لما الحاجة معروفة أو اتكلمنا عنها قبل كده أو في الدنيا واحدة.",
    "en": "Close the door. The sun is hot. The teacher is here.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "بنستخدم a/an أول مرة نتكلم عن حاجة، وthe تاني مرة.",
    "en": "I have a phone. The phone is new.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "مفيش أداة قبل الجمع العام واللامعدود العام.",
    "en": "I like books. Water is important. Students work hard.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "مفيش أداة قبل أسماء البلدان والمدن والشوارع والوجبات.",
    "en": "in Egypt, in Cairo, on Tahrir Street, after lunch.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "الجمع العادي بـ s، وبعد ch, sh, s, x, o بنحط es.",
    "en": "books, chairs / watches, boxes, buses, tomatoes.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "الحرف الساكن + y بيتحول ies: city → cities. لكن متحرك + y بيفضل زي ما هو: boy → boys.",
    "en": "city → cities, family → families / boy → boys, day → days.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "جمع شاذ لازم يتحفظ: man → men, woman → women, child → children, person → people.",
    "en": "man → men, woman → women, child → children, person → people, foot → feet.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "الأسماء اللامعدودة زي water, information, money مفيهاش جمع بـ s.",
    "en": "information (not informations), money, advice, furniture, homework.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "this وthat للمفرد، وthese وthose للجمع. this/these قريبة، وthat/those بعيدة.",
    "en": "this book / these books · that car / those cars.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "مع this وthat الفعل بيفضل مفرد، ومع these وthose بيفضل جمع.",
    "en": "This is my bag. These are my books. That is his desk. Those are our files.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "there is للمفرد وthere are للجمع، ومعناها \"فيه\" مش \"هنا\".",
    "en": "There is a computer in the room. There are ten students in the class.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "نفي there: there isn't / there aren't. والسؤال: Is there…? Are there…?",
    "en": "There isn't a printer here. Are there any chairs? — Yes, there are.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "have got وhave نفس المعنى في الحاضر: عندي / معايا.",
    "en": "I have a laptop. = I have got a laptop. She has a new phone.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "he/she/it بياخدوا has، وباقي الضمائر have.",
    "en": "He has a car. They have a car. I have a car.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "الترتيب في الجملة الإنجليزية ثابت: فاعل + فعل + باقي الجملة. مش بنقدّم الفعل.",
    "en": "Ahmed writes the report every day. (not: Writes Ahmed the report.)",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "الصفة بتيجي قبل الاسم ومش بتاخد جمع: a big room / big rooms.",
    "en": "a new computer / two new computers (not: news computers).",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "لما يبقى في أكتر من صفة: الرأي قبل الحقيقة، والمقاس قبل اللون.",
    "en": "a nice big black bag.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "عشان تسأل عن الاسم: What is your name? وعن الشغل: What do you do?",
    "en": "What is your name? — My name is Mona. What do you do? — I am a nurse.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "عشان تسأل عن البلد: Where are you from? والإجابة: I am from + البلد.",
    "en": "Where are you from? — I'm from Egypt.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "How old are you? بيتسأل عن السن، والإجابة: I am twenty years old.",
    "en": "How old are you? — I'm eighteen years old.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "الاسم اللي بعد be أو بعد a بيبقى مفرد في الوظيفة: a teacher, an engineer.",
    "en": "She is a teacher. He is an engineer. They are teachers.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "الوداع والتحية بجمل قصيرة ثابتة، مش ترجمة حرفية.",
    "en": "Good morning. / Good evening. / Nice to meet you. / See you tomorrow.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "حوار تعارف كامل في أربع جمل: اسم، شغل، بلد، تحية ختام.",
    "en": "Hello, I'm Salma. I'm a student from Giza. Nice to meet you. — Nice to meet you too.",
    "kind": "example",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "الأرقام من 13 لـ 19 بتنتهي بـ teen، والعشرات بتنتهي بـ ty، والنطق مختلف: thirteen / thirty.",
    "en": "thirteen (13) · thirty (30) · fifteen (15) · fifty (50).",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "التاريخ بالإنجليزي: الشهر الأول بعدين اليوم، وأيام الشهر بترتيب: the fifth of May.",
    "en": "5 May 2026 = the fifth of May, twenty twenty-six.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e4"
   },
   {
    "ar": "السنة بتتقري جوزين جوزين: 1998 = nineteen ninety-eight.",
    "en": "2026 = twenty twenty-six · 1998 = nineteen ninety-eight.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e4"
   },
   {
    "ar": "الساعة: past بعد النص، وto قبل النص. 3:15 = a quarter past three.",
    "en": "3:15 a quarter past three · 3:30 half past three · 3:45 a quarter to four.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e4"
   },
   {
    "ar": "a.m. من بعد نص الليل للضهر، وp.m. من الضهر لنص الليل.",
    "en": "The class starts at 9 a.m. and ends at 2 p.m.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e4"
   },
   {
    "ar": "at للساعة بالظبط، وon لليوم والتاريخ، وin للشهر والسنة والفترة.",
    "en": "at 7 o'clock · on Monday · on 5 May · in June · in 2026 · in the morning.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e4"
   },
   {
    "ar": "استثناءات لازم تتحفظ: at night, at noon, at the weekend (بريطاني), on the weekend (أمريكي).",
    "en": "at night · at noon · on Friday morning.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e4"
   },
   {
    "ar": "next وlast وthis قبل اليوم مش بياخدوا on.",
    "en": "next Monday · last week · this morning.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e4"
   },
   {
    "ar": "كلمة please بتحوّل الأمر لطلب مؤدب، وبتيجي في الآخر أو الأول.",
    "en": "Open the window, please. / Please sit down.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "الطلب المؤدب بـ Could you…? أو Can you…? وبعده الفعل في المصدر.",
    "en": "Could you help me, please? Can you repeat that?",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "الرد على الطلب: Sure / Of course / No problem، والرفض المؤدب: Sorry, I can't.",
    "en": "Sure. / Of course. / Sorry, I can't right now.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "الضمير after preposition بيبقى مفعول: with me, for him, to her.",
    "en": "This is for me. Come with us. I spoke to her.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "ضمائر المفعول: me, you, him, her, it, us, them.",
    "en": "me, you, him, her, it, us, them.",
    "kind": "def",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "الاسم اللي بعد من/في/على في الإنجليزي بياخد حرف جر، والحرف بيتحدد بالكلمة مش بالعربي.",
    "en": "listen to music · wait for the bus · depend on the price.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "في السؤال غير المباشر الترتيب بيفضل فاعل + فعل، مش سؤال.",
    "en": "Do you know where the office is? (not: where is the office).",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   },
   {
    "ar": "الروتين اليومي بيتكتب بالمضارع البسيط مع كلمات زي every day وusually.",
    "en": "I get up at seven, I have breakfast, and I go to the centre every day.",
    "kind": "example",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e3"
   },
   {
    "ar": "الاسم اللي بعده رقم مش بيتجمع: a five-year plan، لكن five years.",
    "en": "a ten-minute break · a twenty-year-old student.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "عشان تنادي حد بإسمه في الأول: Ahmed, come here. والفاصلة بتفصل النداء.",
    "en": "Mona, this is my teacher.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e1"
   },
   {
    "ar": "both / all / every: both للاتنين، all للجمع كله، every للمفرد.",
    "en": "Both students passed. All the students passed. Every student has a book.",
    "kind": "rule",
    "topic": "الأساس: be والضمائر والأدوات",
    "lesson": "e2"
   }
  ],
  "tenses": [
   {
    "ar": "المضارع البسيط: الفعل بيبقى في المصدر مع I/you/we/they، وبياخد s مع he/she/it.",
    "en": "I work. You work. He works. She works. It works. We work. They work.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "الفعل اللي بينتهي بـ o أو ch أو sh أو ss أو x بياخد es مع he/she/it.",
    "en": "go → goes · watch → watches · finish → finishes · miss → misses · fix → fixes.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "ساكن + y بيتحول ies مع he/she/it، ومتحرك + y بيفضل زي ما هو.",
    "en": "study → studies · carry → carries / play → plays · buy → buys.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "have مع he/she/it بتبقى has، وdo بتبقى does، وgo بتبقى goes.",
    "en": "She has a car. He does his homework. She goes to work at eight.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "النفي في المضارع البسيط: don't / doesn't + الفعل في المصدر (من غير s).",
    "en": "I don't work on Friday. He doesn't work on Friday. (not: doesn't works)",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "السؤال في المضارع البسيط: Do / Does + الفاعل + المصدر.",
    "en": "Do you speak English? Does she live in Cairo?",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "الإجابة القصيرة: Yes, I do. / No, she doesn't. بنرد بالفعل المساعد مش بالفعل الأصلي.",
    "en": "Do you work here? — Yes, I do. Does he drive? — No, he doesn't.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "المضارع البسيط للعادة والروتين والحقيقة، مش للحاجة اللي بتحصل دلوقتي.",
    "en": "I drink tea every morning. The centre opens at nine. Water boils at 100°C.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "كلمات بتدل على المضارع البسيط: every day, usually, always, sometimes, never, on Mondays.",
    "en": "She usually finishes at four. We never work on Saturday.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "ظرف التكرار بييجي قبل الفعل الأساسي وبعد فعل be.",
    "en": "He always comes early. He is always early.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "ترتيب التكرار من الأكتر للأقل: always, usually, often, sometimes, rarely, never.",
    "en": "always → usually → often → sometimes → rarely → never.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "المضارع المستمر: am/is/are + الفعل + ing، للحاجة اللي بتحصل دلوقتي.",
    "en": "I am working now. She is studying. They are waiting outside.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "قواعد إضافة ing: run → running (نضاعف الساكن)، make → making (نشيل e)، lie → lying.",
    "en": "stop → stopping · write → writing · sit → sitting · die → dying.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "نفي المضارع المستمر: am/is/are + not + ing، والسؤال بيتقدّم be على الفاعل.",
    "en": "He isn't working today. Are you listening? — Yes, I am.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "أفعال الحالة مش بتاخد ing: know, like, want, need, understand, believe, have (ملكية).",
    "en": "I know the answer. (not: I am knowing) · She wants a coffee. (not: is wanting)",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "كلمات بتدل على المضارع المستمر: now, right now, at the moment, today, this week.",
    "en": "At the moment I am learning Access. This week we are reviewing.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "الفرق: المضارع البسيط للعادة، والمستمر للحاجة المؤقتة أو اللي بتحصل الآن.",
    "en": "I work in a centre. / I am working in Cairo this month.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "الفعل be نفسه مش بياخد ing في المضارع المستمر العادي.",
    "en": "She is tired now. (not: She is being tired)",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "الماضي البسيط المنتظم: الفعل + ed، وبيبقى واحد لكل الضمائر.",
    "en": "work → worked · play → played · watch → watched · visit → visited.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "قواعد ed: ساكن قصير بعد متحرك قصير بنضاعف الحرف (stop → stopped)، والحرف الساكن + y بيتحول ied.",
    "en": "stop → stopped · plan → planned / study → studied · carry → carried.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "نطق ed تلات صور: /t/ بعد الصوت الساكن، /d/ بعد المتحرك، /ɪd/ بعد t أو d.",
    "en": "worked /t/ · played /d/ · wanted /ɪd/.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "أفعال شاذة لازم تتحفظ بالماضي: go → went, have → had, do → did, make → made, take → took.",
    "en": "go → went · have → had · do → did · make → made · take → took.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "أفعال شاذة تانية: see → saw, come → came, get → got, say → said, buy → bought, think → thought.",
    "en": "see → saw · come → came · get → got · say → said · buy → bought · think → thought.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "وأيضًا: write → wrote, eat → ate, drink → drank, speak → spoke, give → gave, find → found, tell → told, know → knew.",
    "en": "write → wrote · eat → ate · drink → drank · speak → spoke · give → gave · find → found · tell → told · know → knew.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "put وread وcut مابيتغيروش في الكتابة، لكن read نطقها بتتغير لـ /red/.",
    "en": "I put it here yesterday. I read the email this morning. (read = /red/)",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "نفي الماضي: didn't + الفعل في المصدر، والفعل مابيرجعش ماضي تاني.",
    "en": "I didn't go yesterday. (not: didn't went) She didn't call me.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "سؤال الماضي: Did + الفاعل + المصدر، والإجابة القصيرة بـ did / didn't.",
    "en": "Did you finish the report? — Yes, I did. / No, I didn't.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "فعل be في الماضي: was مع I/he/she/it، وwere مع you/we/they.",
    "en": "I was at home. They were at the centre. She was tired.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "نفي was/were بـ wasn't وweren't، والسؤال بتقديم was/were.",
    "en": "He wasn't in the office. Were you at the meeting? — Yes, I was.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "كلمات بتدل على الماضي البسيط: yesterday, last week, two days ago, in 2020, on Monday.",
    "en": "I finished the course last month. She called two hours ago.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "ago بتيجي بعد الفترة، وlast قبلها.",
    "en": "three days ago · last year · two weeks ago · last Monday.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "الماضي المستمر: was/were + ing، لحاجة كانت شغالة في وقت معين في الماضي.",
    "en": "At eight o'clock I was driving to work. They were studying all evening.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "لما حاجة قطعَت حاجة: المقطع في الماضي البسيط، والخلفية في الماضي المستمر، مع when أو while.",
    "en": "I was cooking when the phone rang. While I was driving, it started to rain.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "while بتجيي قبل الماضي المستمر عادة، وwhen قبل الماضي البسيط.",
    "en": "While I was waiting, I read the manual. When he arrived, we started.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "الماضي البسيط بيسرد الأحداث بالترتيب، والمستمر بيرسم الخلفية.",
    "en": "I got home, I opened the door, and I saw the letter. It was raining and the street was empty.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "الحكاية أو التقرير بيفضل ماضي بسيط من أوله لآخره، مابنخلطش مع المضارع.",
    "en": "Yesterday I went to the centre, I met the manager, and we talked about the new class.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "المضارع التام: have/has + التصريف التالت، وبيربط الماضي بالحاضر.",
    "en": "I have finished the report. She has left the office.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "التصريف التالت المنتظم زي ed، والشاذ بيتحفظ: go → gone, see → seen, do → done, write → written.",
    "en": "go → gone · see → seen · do → done · write → written · eat → eaten · take → taken.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "نفي المضارع التام: haven't / hasn't + التصريف التالت.",
    "en": "I haven't finished yet. He hasn't called me.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "السؤال بـ Have/Has + الفاعل + التصريف التالت.",
    "en": "Have you seen the new form? Has she sent the file?",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "للتجربة في العمر: ever في السؤال وnever في النفي، من غير تحديد وقت.",
    "en": "Have you ever used Access? — No, I have never used it.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "just وalready في الإيجابي، وyet في النفي والسؤال.",
    "en": "I have just sent it. She has already left. I haven't finished yet. Have you eaten yet?",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "for للمدة (for three years) وsince لنقطة البداية (since 2020).",
    "en": "I have worked here for two years. I have lived in Cairo since 2020.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "المضارع التام مابنستخدمهوش مع وقت ماضي محدد.",
    "en": "I have seen him yesterday ✗ → I saw him yesterday ✓",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "الفرق: past simple لحدث منتهي بوقته، present perfect لنتيجة لسه مؤثرة أو تجربة.",
    "en": "I sent the email at nine. / I have sent the email (so it is done now).",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "will + المصدر لكل الضمائر، للقرار اللحظي والوعد والتوقع.",
    "en": "I will call you tonight. Don't worry, I will help you.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "نفي will: won't، والسؤال بتقديم will.",
    "en": "He won't come today. Will you be at the centre tomorrow?",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "going to + المصدر للخطة اللي اتقررت قبل الكلام، وللدليل الواضح.",
    "en": "I am going to study Access next month. Look at those clouds — it is going to rain.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "الفرق: will للقرار في نفس اللحظة، وgoing to لخطة موجودة.",
    "en": "The phone is ringing — I will answer it. / I am going to visit my family on Friday.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "المضارع المستمر بيستخدم للموعد المتفق عليه في المستقبل.",
    "en": "I am meeting the manager at ten tomorrow.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "بعد when وif في المستقبل بنستخدم المضارع، مش will.",
    "en": "When I finish, I will call you. If it rains, we will stay at home.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "will وgoing to مابيتستخدموش مع بعض في نفس الجملة.",
    "en": "I will go tomorrow. (not: I will going)",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "كلمات بتدل على المستقبل: tomorrow, next week, in two days, soon, tonight.",
    "en": "I will send it tomorrow. We are going to start next week.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "الأمر: الفعل في المصدر من غير فاعل، والنفي بـ Don't.",
    "en": "Open the file. Send the email. Don't close the window.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "الأمر المؤدب: Please + الأمر، أو Could you + المصدر.",
    "en": "Please wait a moment. Could you send it again?",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "let's + المصدر للاقتراح الجماعي.",
    "en": "Let's start the meeting. Let's check the numbers together.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "الطلب من حد تاني: Ask him to come. Tell her to wait. والنفي: tell him not to wait.",
    "en": "Ask Ahmed to call me. Tell her not to send it yet.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "المبني للمجهول البسيط: be + التصريف التالت، لما الفاعل مش مهم.",
    "en": "The report was written yesterday. The email is sent automatically.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "لو عايز تقول مين عمل الحاجة في المجهول: by + الفاعل في الآخر.",
    "en": "The form was signed by the manager.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "الكلام المنقول: بنرجع الفعل خطوة للماضي.",
    "en": "\"I am busy.\" → He said he was busy. \"I will call.\" → She said she would call.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "في الكلام المنقول الضمائر بتتغير حسب اللي بيتكلم.",
    "en": "\"I sent you the file.\" → He said he had sent me the file.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "would like معناها عايز بأدب، وبعدها اسم أو to + مصدر.",
    "en": "I would like a coffee. I would like to book a room.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "الشرط الأول: If + مضارع، will + مصدر، لاحتمال حقيقي.",
    "en": "If you finish early, we will go together. If he calls, I will tell him.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "الشرط الصفري: If + مضارع، مضارع، للحقيقة العامة.",
    "en": "If you press F5, the query runs.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "قبل ما تحكي حكاية، حدد الوقت من أول جملة، وبعدها كمّل بالماضي.",
    "en": "Last Thursday I went to the centre. I met the trainer and we started at nine.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "still للحاجة اللي لسه مستمرة، وyet للنفي والسؤال.",
    "en": "He is still working. I haven't finished yet.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "soon قريب، وlater بعدين، وin + فترة للمستقبل.",
    "en": "I will send it soon. I will call you later. I will be there in ten minutes.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "عشان تسأل عن الخطط: What are you going to do…? وعن التوقع: What will happen…?",
    "en": "What are you going to do after the course? What will happen if we are late?",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   },
   {
    "ar": "الجملة الواحدة مابتحتويش على زمنين متضاربين: مضارع بسيط ومضارع مستمر مع بعض.",
    "en": "I study Access and I work at the centre. (not: I study and I am working at the centre.)",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "عشان تحكي عن خبر جديد: I have got good news، وبعدها التفاصيل في الماضي.",
    "en": "I have got good news — I passed the exam yesterday.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e9"
   },
   {
    "ar": "every day وevery week مابياخدوش on.",
    "en": "I work every day. (not: on every day)",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "الوقت في الجملة بييجي في الآخر عادة، وبين الفاعل والفعل لو عايز تشدد عليه.",
    "en": "I usually start at nine. / At nine I usually start work.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e3"
   },
   {
    "ar": "التوقع بدون دليل بـ will، والتوقع بدليل واضح بـ going to.",
    "en": "I think he will pass. He has studied hard — he is going to pass.",
    "kind": "rule",
    "topic": "الأزمنة: من المضارع للمستقبل",
    "lesson": "e10"
   }
  ],
  "sentence": [
   {
    "ar": "أسئلة نعم/لا بتبدأ بفعل مساعد: Do, Does, Did, Is, Are, Was, Were, Have, Can, Will.",
    "en": "Do you work here? Is she a student? Have you finished? Can he drive?",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "سؤال WH: كلمة السؤال الأول، وبعدها الفعل المساعد، وبعدها الفاعل.",
    "en": "Where do you live? What did he say? When are you coming?",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "لما who أو what يبقوا فاعل، مابنحتاجش do: Who called you?",
    "en": "Who called you? What happened? (not: Who did call you?)",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "كلمات السؤال: what, where, when, who, why, which, how, whose, how much, how many.",
    "en": "what · where · when · who · why · which · how · whose · how much · how many.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "How far للمسافة، وHow long للمدة، وHow often للتكرار.",
    "en": "How far is the centre? How long does the class take? How often do you meet?",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "Which للاختيار من مجموعة، وWhat للسؤال العام.",
    "en": "Which file do you mean, the first or the second? What do you need?",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "السؤال المؤدب في الشغل بيبدأ بـ Could you / Would you mind، وبعده طلب واضح.",
    "en": "Could you send me the file today? Would you mind checking this?",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "مابنحطش do في السؤال اللي فيه فعل مساعد أو be.",
    "en": "Are you ready? (not: Do you are ready?) Can you help? (not: Do you can help?)",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "الترتيب في الجملة: الفاعل، الفعل، المفعول، بعدين المكان، بعدين الزمان.",
    "en": "I sent the report to the manager yesterday. (not: I sent yesterday the report.)",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "الظرف اللي بيحدد الزمن بييجي في الآخر، والزمن المحدد بالظبط ممكن ييجي في الأول.",
    "en": "We finished the work at five. / At five we finished the work.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "الصفة قبل الاسم، والظرف بعد الفعل أو بعد المفعول.",
    "en": "a quick answer / He answered quickly. She speaks clearly.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "and بتضيف، but بتعارض، because بتشرح السبب، so بتقول النتيجة.",
    "en": "I called him and he answered. It is small but useful. I was late because the bus was full. It was late, so we went home.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "although وthough بتبدأ جملة التنازل، ومابنستخدمش معاها but في نفس الجملة.",
    "en": "Although he was tired, he finished the report. (not: Although he was tired, but he finished.)",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "or للاختيار، وalso وtoo للإضافة، وeither في النفي.",
    "en": "Tea or coffee? He also works on Saturday. I don't like it either.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "however بتبدأ جملة جديدة في الكتابة الرسمية، وبعدها فاصلة.",
    "en": "The price is good. However, delivery takes a week.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "who للشخص، which للحاجة، that للاتنين في الجملة الموصولة المحددة.",
    "en": "The man who called is my manager. The file which I sent is open. The form that we need is here.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "في الجملة الموصولة المحددة مابنحطش فاصلة، وفي غير المحددة بنحط commas.",
    "en": "The students who passed got certificates. / My brother, who lives in Cairo, is a doctor.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "where للمكان، وwhen للزمن في الجملة الموصولة.",
    "en": "The centre where I study is in Fayoum. The day when we met was hot.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "بعد like وlove وenjoy وhate بنستخدم ing.",
    "en": "I enjoy learning English. She likes working with numbers.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e3"
   },
   {
    "ar": "بعد want وneed وdecide وhope وwould like بنستخدم to + مصدر.",
    "en": "I want to learn Access. He decided to apply. We hope to finish today.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e3"
   },
   {
    "ar": "بعد can, must, should, will, may الفعل بييجي مصدر من غير to.",
    "en": "I can swim. You must wait. He will come. (not: can to swim)",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e10"
   },
   {
    "ar": "can للقدرة والطلب، وcould للماضي أو الطلب المؤدب، وmay للإذن.",
    "en": "I can type fast. Could you repeat? May I come in?",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "must للإلزام القوي من المتكلم، وhave to للإلزام من بره.",
    "en": "You must stop at the red light. I have to wear a uniform at work.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "should للنصيحة، وshouldn't للنصيحة بالنفي.",
    "en": "You should sleep early. You shouldn't send an email when you are angry.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "mustn't معناها ممنوع، وdon't have to معناها مش لازم.",
    "en": "You mustn't smoke here. You don't have to come early.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "نفي can: can't، ونفي could: couldn't.",
    "en": "I can't open the file. He couldn't come yesterday.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "المقارنة: صفة قصيرة + er + than، وصفة طويلة بـ more + صفة + than.",
    "en": "This room is bigger than that one. Access is more difficult than Word.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e6"
   },
   {
    "ar": "التفضيل: the + صفة + est للقصيرة، وthe most + صفة للطويلة.",
    "en": "This is the biggest class in the centre. It is the most useful lesson.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e6"
   },
   {
    "ar": "صفات شاذة: good → better → the best، bad → worse → the worst، far → further.",
    "en": "good/better/best · bad/worse/worst · far/further/furthest.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e6"
   },
   {
    "ar": "مضاعفة الحرف الأخير في المقارنة: big → bigger، hot → hotter، thin → thinner.",
    "en": "big → bigger · hot → hotter · thin → thinner · easy → easier.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e6"
   },
   {
    "ar": "as + صفة + as للمساواة، وnot as … as للنقص.",
    "en": "He is as fast as me. This test is not as hard as the last one.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e6"
   },
   {
    "ar": "more بتستخدم مع الاسم المعدود واللامعدود للتعبير عن الكمية الأكبر.",
    "en": "We need more chairs. I need more time.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e6"
   },
   {
    "ar": "much للامعدود، وmany للمعدود، وa lot of للاتنين في الجمل العادية.",
    "en": "How much money? How many students? A lot of water. A lot of books.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e5"
   },
   {
    "ar": "some في الإيجابي، وany في النفي والسؤال.",
    "en": "I have some questions. I don't have any money. Do you have any paper?",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e5"
   },
   {
    "ar": "some بتستخدم في السؤال لو العرض أو الطلب متوقع إنه أيوة.",
    "en": "Would you like some tea? Can I have some water, please?",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e5"
   },
   {
    "ar": "a few مع المعدود، وa little مع اللامعدود، وfew/little معناها قليل ومش كفاية.",
    "en": "a few students · a little time · few people came (almost none) · little money (not enough).",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e5"
   },
   {
    "ar": "a lot of وlots of بيتستخدموا في الإيجابي أكتر، وmuch/many في النفي والسؤال.",
    "en": "I have a lot of work. I don't have much time. Do you have many clients?",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e5"
   },
   {
    "ar": "how much للسعر وللامعدود، وhow many للعدد.",
    "en": "How much is it? How much sugar? How many copies do you need?",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e5"
   },
   {
    "ar": "enough بعد الصفة وقبل الاسم.",
    "en": "The room is big enough. We have enough time.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e5"
   },
   {
    "ar": "too معناها أكتر من اللازم، وvery معناها جدًا بدون معنى الزيادة.",
    "en": "It is too expensive (more than I can pay). It is very expensive (a fact).",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e5"
   },
   {
    "ar": "in للشهر والسنة والفصل والفترة، وon لليوم والتاريخ، وat للساعة والوقت المحدد.",
    "en": "in July · in 2026 · in winter · on Monday · on 5 May · at 9 o'clock · at noon.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e4"
   },
   {
    "ar": "in للداخل، وon على السطح، وat عند نقطة محددة.",
    "en": "in the office · on the desk · at the door · at the bus stop.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e4"
   },
   {
    "ar": "under تحت، above فوق من غير لمس، over فوق أو عبر، between بين اتنين، among بين مجموعة.",
    "en": "under the table · above the door · over the bridge · between the two rooms · among the students.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e4"
   },
   {
    "ar": "next to جنب، near قريب، opposite قصاد، behind ورا، in front of قدام.",
    "en": "next to the printer · near the centre · opposite the bank · behind the building · in front of the class.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e4"
   },
   {
    "ar": "by بمعنى بواسطة أو جنب، ومع المواصلات: by bus, by car.",
    "en": "written by Ahmed · by the window · by train.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e4"
   },
   {
    "ar": "from … to … من … لـ …، وuntil لحد.",
    "en": "from nine to five · until Friday · I work from Sunday to Thursday.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e4"
   },
   {
    "ar": "الفعل مع حرف الجر الثابت بيتحفظ كوحدة واحدة.",
    "en": "wait for · listen to · look at · ask for · pay for · arrive at (a place) / arrive in (a city).",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e3"
   },
   {
    "ar": "interested in وgood at وafraid of وresponsible for، وبعدها اسم أو ing.",
    "en": "I am interested in computers. She is good at typing. He is responsible for the reports.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e3"
   },
   {
    "ar": "الجملة الإنجليزية مابتطولش أكتر من فكرتين، والربط الزيادة بيصعّب القراءة.",
    "en": "I received your email. I will send the file tomorrow.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "في الإيميل الرسمي بنستخدم جمل قصيرة ومباشرة، مابنلفش حول المعنى.",
    "en": "Please send the signed copy by Thursday.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "الطلب بلطف في الشغل بيقلل الأمر: Could you possibly…? بدل Send me…",
    "en": "Could you possibly check the numbers before I send them?",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "الاعتذار في الإيميل: I am sorry for the delay، وبعده السبب والميعاد الجديد.",
    "en": "I am sorry for the delay. The file is attached now.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "عشان تتأكد إن حد فاهم: Does that make sense? / Is that clear?",
    "en": "Does that make sense? Is that clear so far?",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "عشان تطلب توضيح: Could you say that again, please? / What do you mean by …?",
    "en": "Could you say that again, please? What do you mean by \"urgent\"?",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "الجملة الواحدة فاعل واحد وفعل واحد أساسي؛ الأفعال التانية بتتحول لـ to + مصدر أو ing.",
    "en": "I want to send the file. (not: I want send the file)",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "الفاعل لازم يظهر في الإنجليزي، مابنشيلوش زي العربي.",
    "en": "He is a student. (not: Is a student)",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e2"
   },
   {
    "ar": "الجمع بياخد فعل جمع، والمفرد فعل مفرد، والأسماء اللامعدودة فعل مفرد.",
    "en": "The students are here. The student is here. The information is correct.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e2"
   },
   {
    "ar": "الاختصارات في الكتابة الرسمية بتتكتب كاملة: do not، بدل don't.",
    "en": "We do not accept cash. (formal email)",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "النقطتين (:) بتيجي قبل القائمة، والفاصلة (,) بتفصل العناصر.",
    "en": "We need three things: paper, ink and a stapler.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "علامة الاستفهام بتيجي في آخر السؤال بس، وعلامة التعجب بتقلل الرسمية.",
    "en": "Where is the file? / Thanks! (fine with a colleague, not in a formal report)",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e8"
   },
   {
    "ar": "عشان تقترح: Why don't we…? / Shall we…? / We could…",
    "en": "Why don't we meet at ten? Shall we start?",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "عشان توافق أو ترفض بأدب: That works for me / I am afraid I can't.",
    "en": "That works for me. — I am afraid I can't on Sunday.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e7"
   },
   {
    "ar": "النية والوعد: I will + فعل، وبعدها تفاصيل الوقت.",
    "en": "I will send it before noon.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e10"
   },
   {
    "ar": "الفرق بين job وwork: job اسم معدود للوظيفة، وwork شغل بمعنى عام.",
    "en": "He has a good job. I have a lot of work today.",
    "kind": "rule",
    "topic": "الجملة: أسئلة وروابط ومقارنة",
    "lesson": "e6"
   }
  ],
  "vocab_work": [
   {
    "ar": "employee = موظف، employer = صاحب العمل. الاتنين بيتلخبطوا.",
    "en": "She is an employee at the bank. The employer pays the salary.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "salary = المرتب الشهري، wage = الأجر اليومي أو بالساعة.",
    "en": "He gets a good salary. The workers are paid a daily wage.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "shift = الوردية، overtime = ساعات إضافية، day off = يوم راحة.",
    "en": "I work the night shift. I did three hours of overtime. Sunday is my day off.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "colleague = زميل شغل، manager = المدير، supervisor = المشرف.",
    "en": "My colleague helped me. The supervisor checks the work.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "department = قسم، branch = فرع، head office = الإدارة الرئيسية.",
    "en": "He works in the sales department of the Cairo branch.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "apply for a job = يقدم على وظيفة، interview = مقابلة، CV = السيرة الذاتية.",
    "en": "I applied for a job at the centre. My interview is on Sunday.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "experience = خبرة (لامعدود)، training = تدريب.",
    "en": "She has five years of experience. The training lasts three weeks.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "contract = عقد، full-time = دوام كامل، part-time = دوام جزئي.",
    "en": "I signed a one-year contract. He works part-time.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "deadline = آخر ميعاد، task = مهمة، report = تقرير.",
    "en": "The deadline is Thursday. Send me the report today.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "meeting = اجتماع، agenda = جدول الأعمال، minutes = محضر الاجتماع.",
    "en": "The meeting starts at ten. The agenda has four points. I write the minutes.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "promotion = ترقية، resignation = استقالة، notice = إخطار قبل ترك العمل.",
    "en": "He got a promotion. She handed in her resignation. I gave one month's notice.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "customer = عميل بيشتري، client = عميل بخدمة، supplier = مورّد.",
    "en": "The customer paid in cash. Our client needs a report. The supplier delivers on Monday.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "attach = يرفق، attachment = مرفق، forward = يحوّل.",
    "en": "I attached the file. The attachment is a PDF. Please forward it to the manager.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "cc = نسخة لشخص، bcc = نسخة مخفية، reply all = رد على الكل.",
    "en": "I cc'd the supervisor. Use bcc for a long list. Don't reply all by mistake.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "draft = مسودة، signature = توقيع، subject = عنوان الرسالة.",
    "en": "I saved it as a draft. My signature is at the end. The subject is clear.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "urgent = عاجل، as soon as possible = في أقرب وقت، by = بحلول.",
    "en": "This is urgent. Please reply as soon as possible, by Tuesday.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "confirm = يأكد، cancel = يلغي، reschedule = يغير الميعاد.",
    "en": "Please confirm the booking. We had to cancel the class. Can we reschedule?",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "enclose = يرفق مع الخطاب، regarding = بخصوص، accordingly = على هذا الأساس.",
    "en": "I enclose the invoice. Regarding your email of 3 May, the price is fixed.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "invoice = فاتورة، receipt = إيصال، quotation = عرض سعر.",
    "en": "Please find the invoice attached. Keep the receipt. Send me a quotation.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "price = السعر، cost = التكلفة، fee = رسم مقابل خدمة.",
    "en": "The price is 200 pounds. The cost includes delivery. There is a small fee.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e5"
   },
   {
    "ar": "discount = خصم، tax = ضريبة، total = الإجمالي.",
    "en": "We give a 10% discount for students. Tax is added at the end. The total is 550 pounds.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e5"
   },
   {
    "ar": "cash = كاش، card = بطاقة، transfer = تحويل بنكي.",
    "en": "I paid in cash. Can I pay by card? A bank transfer takes one day.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e5"
   },
   {
    "ar": "change = الباقي، balance = الرصيد، deposit = عربون أو إيداع.",
    "en": "Keep the change. Check your balance. We paid a deposit of 100 pounds.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e5"
   },
   {
    "ar": "expensive = غالي، cheap = رخيص، affordable = في المتناول.",
    "en": "That laptop is expensive. The used one is cheap. We need an affordable option.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e5"
   },
   {
    "ar": "refund = استرداد الفلوس، warranty = ضمان، installment = قسط.",
    "en": "I asked for a refund. The phone has a one-year warranty. I pay in three installments.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e5"
   },
   {
    "ar": "document = مستند، file = ملف، folder = مجلد.",
    "en": "Save the document. Open the file. Put it in the new folder.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e1"
   },
   {
    "ar": "keyboard = كيبورد، mouse = ماوس، screen = شاشة، printer = طابعة.",
    "en": "The keyboard is dirty. Click with the mouse. The screen is off. The printer is out of ink.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e1"
   },
   {
    "ar": "save = يحفظ، open = يفتح، close = يقفل، delete = يمسح.",
    "en": "Save the file. Open the folder. Close the window. Delete the old copy.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e1"
   },
   {
    "ar": "download = ينزّل من النت، upload = يرفع على النت، install = يثبت برنامج.",
    "en": "Download the app. Upload the photo. Install the update.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e1"
   },
   {
    "ar": "password = كلمة السر، username = اسم المستخدم، account = حساب.",
    "en": "Choose a strong password. Your username is your email. Create an account.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e1"
   },
   {
    "ar": "click = ضغطة واحدة، double-click = ضغطتين، right-click = ضغطة باليمين.",
    "en": "Click the icon. Double-click to open. Right-click to see the menu.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e1"
   },
   {
    "ar": "type = يكتب على الكيبورد، paste = يلصق، copy = ينسخ، cut = يقص.",
    "en": "Type your name. Copy the text. Paste it here. Cut that line.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e1"
   },
   {
    "ar": "appointment = ميعاد محدد، schedule = الجدول، timetable = جدول المواعيد.",
    "en": "I have an appointment at four. My schedule is full. Check the timetable.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e4"
   },
   {
    "ar": "on time = في الميعاد بالظبط، in time = قبل الميعاد، late = متأخر.",
    "en": "He arrived on time. We finished in time. The bus was late.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e4"
   },
   {
    "ar": "early = بدري، delay = تأخير.",
    "en": "Come early. There is a delay of twenty minutes.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e4"
   },
   {
    "ar": "daily = يومي، weekly = أسبوعي، monthly = شهري، annual = سنوي.",
    "en": "a daily report · a weekly meeting · a monthly payment · an annual review.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e4"
   },
   {
    "ar": "hold on = استنى لحظة، call back = يعاود الاتصال، hang up = يقفل.",
    "en": "Hold on a moment, please. I will call you back. Don't hang up.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e7"
   },
   {
    "ar": "line = الخط، extension = تحويلة، voicemail = رسالة صوتية.",
    "en": "The line is busy. Ask for extension 12. Leave a voicemail.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e7"
   },
   {
    "ar": "speak up = يتكلم أعلى، break up = الصوت بيقطع، echo = صدى.",
    "en": "Could you speak up? You are breaking up. There is an echo on the line.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e7"
   },
   {
    "ar": "take a message = يسجل رسالة، pass on = يبلّغ، get back to = يرد على.",
    "en": "Can I take a message? I will pass it on. I will get back to you today.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e7"
   },
   {
    "ar": "في التليفون: book, confirm, cancel, reschedule.",
    "en": "I would like to book an appointment. Can we reschedule to Monday?",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e7"
   },
   {
    "ar": "stationery = أدوات مكتبية، supplies = مستلزمات، stock = مخزون.",
    "en": "Order more stationery. The supplies arrived. Check the stock.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e2"
   },
   {
    "ar": "form = استمارة، field = خانة، signature = توقيع.",
    "en": "Fill in the form. Write your name in the first field. Sign here.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e2"
   },
   {
    "ar": "copy = نسخة، original = الأصل، duplicate = صورة مكررة.",
    "en": "Send two copies. Keep the original. This is a duplicate.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e2"
   },
   {
    "ar": "stamp = ختم، seal = ختم رسمي، reference number = رقم مرجعي.",
    "en": "Put the stamp here. The seal is on the certificate. Write the reference number.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e2"
   },
   {
    "ar": "certificate = شهادة، attendance = حضور، grade = درجة.",
    "en": "He got a certificate. Attendance is checked every day. Her grade is excellent.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e2"
   },
   {
    "ar": "course = دورة، lesson = درس، unit = وحدة، exam = امتحان.",
    "en": "The course lasts three months. Each unit has four lessons. The exam is on Thursday.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e2"
   },
   {
    "ar": "trainer = مدرب، trainee = متدرب، student = طالب.",
    "en": "The trainer explains the lesson. The trainee practises on the computer.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "skill = مهارة، tool = أداة، software = برنامج.",
    "en": "Typing is a useful skill. This tool saves time. The software is free.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "profit = ربح، loss = خسارة، revenue = إيراد.",
    "en": "The shop made a profit. Last year was a loss. Revenue grew in May.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e5"
   },
   {
    "ar": "budget = ميزانية، expense = مصروف، income = دخل.",
    "en": "The budget is limited. Write down every expense. Her income is stable.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e5"
   },
   {
    "ar": "negotiate = يتفاوض، agree = يوافق، refuse = يرفض.",
    "en": "We negotiated the price. They agreed to the terms. He refused the offer.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e5"
   },
   {
    "ar": "follow up = يتابع، remind = يذكّر، update = يحدّث.",
    "en": "I will follow up next week. Please remind me on Sunday. Update the file.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "request = طلب، enquiry = استفسار، complaint = شكوى.",
    "en": "We received a request for a quotation. He made an enquiry about the course. The complaint was solved.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "approve = يوافق على، reject = يرفض، review = يراجع.",
    "en": "The manager approved the leave. The bank rejected the form. Please review the report.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e8"
   },
   {
    "ar": "start = يبدأ، finish = يخلص، continue = يكمل، stop = يوقف.",
    "en": "We start at nine. We finish at five. Continue from lesson three. Stop the machine.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e3"
   },
   {
    "ar": "check = يراجع، fix = يصلح، test = يجرب.",
    "en": "Check the numbers. Fix the error. Test the file before you send it.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e3"
   },
   {
    "ar": "explain = يشرح، وبنقول explain the rule to me، مش explain me.",
    "en": "Can you explain the rule? He explained the problem to us.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e3"
   },
   {
    "ar": "team = فريق، teamwork = العمل الجماعي، leader = قائد.",
    "en": "Our team has five people. Teamwork saves time. The team leader assigns the tasks.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "office hours = ساعات العمل، break = استراحة، lunch break = استراحة الغداء.",
    "en": "Office hours are nine to five. Take a ten-minute break. The lunch break is at one.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e6"
   },
   {
    "ar": "مجلد رئيسي وجوّاه مجلد فرعي، والمسار بيوصف مكان الملف.",
    "en": "Create a main folder, a subfolder inside it, and copy the path.",
    "kind": "word",
    "topic": "كلمات الشغل والمكتب",
    "lesson": "e1"
   }
  ],
  "vocab_life": [
   {
    "ar": "family = أسرة، relatives = أقارب، neighbour = جار.",
    "en": "My family is small. My relatives live in Fayoum. My neighbour works at the hospital.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e1"
   },
   {
    "ar": "parents = الأب والأم، children = أولاد، brother/sister = أخ/أخت.",
    "en": "My parents are teachers. They have three children. My sister is a nurse.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e1"
   },
   {
    "ar": "married = متجوز، single = أعزب، engaged = خاطب.",
    "en": "He is married with two children. She is single. They are engaged.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e1"
   },
   {
    "ar": "son = ابن، daughter = بنت، uncle = عم أو خال، aunt = عمة أو خالة.",
    "en": "My son is ten. My daughter studies English. My uncle lives in Cairo.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e1"
   },
   {
    "ar": "the eldest = الأكبر، the youngest = الأصغر.",
    "en": "I am the eldest of three. She is the youngest in the family.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e1"
   },
   {
    "ar": "get up = يقوم من النوم، wake up = يصحى، go to bed = ينام.",
    "en": "I get up at six. I wake up before the alarm. I go to bed at eleven.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e3"
   },
   {
    "ar": "have breakfast/lunch/dinner = يتفطر/يتغدى/يتعشى.",
    "en": "I have breakfast at seven. We have lunch at two. They have dinner late.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e3"
   },
   {
    "ar": "take a shower = يستحم، get dressed = يلبس، brush your teeth = يغسل سنانه.",
    "en": "I take a shower, get dressed and brush my teeth.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e3"
   },
   {
    "ar": "do the housework = يعمل شغل البيت، tidy up = يرتب، wash the dishes = يغسل المواعين.",
    "en": "I do the housework on Friday. Please tidy up your room. He washes the dishes.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e3"
   },
   {
    "ar": "go shopping = ينزل يشتري، run errands = يقضي مشاوير.",
    "en": "We go shopping on Saturday. I have to run some errands this morning.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e3"
   },
   {
    "ar": "market = سوق، supermarket = سوبر ماركت، shop = محل.",
    "en": "I buy vegetables from the market. The supermarket is open late. The shop closes at nine.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e5"
   },
   {
    "ar": "How much is it? = بكام؟ وHow much for two? = الاتنين بكام؟",
    "en": "How much is this bag? How much for two kilos?",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e5"
   },
   {
    "ar": "kilo = كيلو، litre = لتر، piece = حتة أو واحدة.",
    "en": "a kilo of rice · two litres of milk · three pieces of bread.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e5"
   },
   {
    "ar": "fresh = طازج، frozen = مجمد، tinned = معلب.",
    "en": "fresh vegetables · frozen chicken · tinned beans.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e5"
   },
   {
    "ar": "size = المقاس، try on = يقيس، fit = يبقى على المقاس.",
    "en": "What size do you wear? Can I try it on? It doesn't fit me.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e5"
   },
   {
    "ar": "receipt = إيصال، exchange = يستبدل، return = يرجّع.",
    "en": "Keep the receipt. Can I exchange this? I want to return it.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e5"
   },
   {
    "ar": "open = يفتح، closed = مقفول، sale = تخفيضات.",
    "en": "The shop is open until ten. It is closed on Friday morning. There is a sale this week.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e5"
   },
   {
    "ar": "in the morning/afternoon/evening، وat night.",
    "en": "I study in the morning. I work in the afternoon. I read at night.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e4"
   },
   {
    "ar": "today = النهاردة، tomorrow = بكرة، yesterday = إمبارح.",
    "en": "Today is Sunday. Tomorrow is Monday. Yesterday was Saturday.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e4"
   },
   {
    "ar": "أيام الأسبوع: Sunday, Monday, Tuesday, Wednesday, Thursday, Friday, Saturday.",
    "en": "The week starts on Sunday in Egypt and on Monday in Britain.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e4"
   },
   {
    "ar": "الشهور: January, February, March, April, May, June, July, August, September, October, November, December.",
    "en": "My birthday is in August. The course ends in December.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e4"
   },
   {
    "ar": "weekend = آخر الأسبوع، weekday = يوم شغل، holiday = أجازة أو عيد.",
    "en": "I rest at the weekend. Weekdays are busy. The holiday starts on Thursday.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e4"
   },
   {
    "ar": "half = نص، quarter = ربع، double = ضعف.",
    "en": "half an hour · a quarter of the price · double the quantity.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e4"
   },
   {
    "ar": "weather = الطقس، hot = حر، cold = برد، humid = رطب.",
    "en": "The weather is hot in summer. It is cold at night. It is humid today.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e9"
   },
   {
    "ar": "rain = مطر، wind = رياح، cloud = سحابة، sun = شمس.",
    "en": "It rained all night. The wind is strong. There are clouds but no rain.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e9"
   },
   {
    "ar": "degrees = درجات، forecast = توقعات الجو.",
    "en": "It is 35 degrees today. The forecast says rain tomorrow.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e9"
   },
   {
    "ar": "ill = مريض، tired = تعبان، fine = كويس، better = أحسن.",
    "en": "I am ill today. He looks tired. I feel fine. She is better now.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e6"
   },
   {
    "ar": "headache = صداع، stomach ache = مغص، fever = حرارة، cough = كحة.",
    "en": "I have a headache. She has a fever. He has a bad cough.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e6"
   },
   {
    "ar": "medicine = دوا، pharmacy = صيدلية، prescription = روشتة.",
    "en": "Take the medicine after food. The pharmacy is next door. The doctor wrote a prescription.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e6"
   },
   {
    "ar": "appointment with a doctor = ميعاد عند الدكتور، clinic = عيادة، hospital = مستشفى.",
    "en": "I have an appointment at the clinic at five. The hospital is far.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e6"
   },
   {
    "ar": "hurt = بيوجع، pain = وجع، injury = إصابة.",
    "en": "My back hurts. I have a pain in my leg. It is a small injury.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e6"
   },
   {
    "ar": "go straight = على طول، turn right/left = يمين/شمال.",
    "en": "Go straight for two streets, then turn right.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e7"
   },
   {
    "ar": "traffic lights = إشارة المرور، roundabout = ميدان، crossroads = تقاطع.",
    "en": "Turn left at the traffic lights. Take the second exit at the roundabout.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e7"
   },
   {
    "ar": "How do I get to …? = أوصل إزاي لـ …؟",
    "en": "How do I get to the centre from here?",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e7"
   },
   {
    "ar": "nearby = قريب، far = بعيد، five minutes' walk = خمس دقايق مشي.",
    "en": "There is a bank nearby. The station is far. It is a five minutes' walk.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e7"
   },
   {
    "ar": "bus stop = موقف، metro station = محطة مترو، taxi = تاكسي.",
    "en": "The bus stop is opposite the school. The metro station is close. Take a taxi at night.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e7"
   },
   {
    "ar": "ticket = تذكرة، single = اتجاه واحد، return = رايح جاي.",
    "en": "One ticket, please. A single to Cairo. A return ticket is cheaper.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e7"
   },
   {
    "ar": "travel = يسافر (فعل)، trip = رحلة، journey = المشوار نفسه.",
    "en": "I travel to Cairo every week. The trip takes two days. The journey was long.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e10"
   },
   {
    "ar": "book a room = يحجز أوضة، check in = يسجل دخول، check out = يسجل خروج.",
    "en": "I booked a room for two nights. We checked in at three. Check out is at noon.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e10"
   },
   {
    "ar": "passport = جواز سفر، luggage = شنط، boarding pass = بطاقة صعود.",
    "en": "Show your passport. My luggage is heavy. Print the boarding pass.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e10"
   },
   {
    "ar": "arrive at the airport = يوصل المطار، depart = يقلع، delay = تأخير.",
    "en": "We arrived at the airport early. The flight departs at six. There is a two-hour delay.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e10"
   },
   {
    "ar": "clothes: shirt, trousers, jacket, shoes, socks.",
    "en": "a white shirt · black trousers · a light jacket · new shoes.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e2"
   },
   {
    "ar": "wear = يلبس، put on = يلبس (حركة)، take off = يقلع.",
    "en": "I wear a uniform at work. Put on your jacket. Take off your shoes.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e2"
   },
   {
    "ar": "clean = نضيف، dirty = وسخ، broken = مكسور.",
    "en": "The room is clean. My hands are dirty. The chair is broken.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e2"
   },
   {
    "ar": "kitchen = مطبخ، bathroom = حمام، bedroom = أوضة نوم، living room = صالة.",
    "en": "The kitchen is small. The bathroom is upstairs. We sit in the living room.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e2"
   },
   {
    "ar": "furniture = أثاث (لامعدود)، table = ترابيزة، chair = كرسي، cupboard = دولاب.",
    "en": "The furniture is new. Put the books on the table. The plates are in the cupboard.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e2"
   },
   {
    "ar": "electricity = كهربا، water = مية، gas = غاز، bill = فاتورة.",
    "en": "The electricity was cut. We need water. The gas bill is high.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e2"
   },
   {
    "ar": "happy = مبسوط، sad = زعلان، angry = متعصب، worried = قلقان.",
    "en": "I am happy with the result. He was sad about the news. Don't be angry. She is worried about the exam.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e9"
   },
   {
    "ar": "busy = مشغول، free = فاضي، available = متاح.",
    "en": "I am busy this morning. I am free after five. Is the room available?",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e9"
   },
   {
    "ar": "borrow = يستلف، lend = يسلّف، owe = عليه فلوس.",
    "en": "Can I borrow your pen? He lent me his car. I owe you ten pounds.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e9"
   },
   {
    "ar": "lose = يضيع أو يخسر، find = يلاقي، look for = يدور على.",
    "en": "I lost my keys. I found them in the car. I am looking for my phone.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e9"
   },
   {
    "ar": "remember = يفتكر، forget = ينسى، remind = يذكّر حد.",
    "en": "I remember your name. Don't forget the file. Remind me at five.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e9"
   },
   {
    "ar": "cook = يطبخ، eat out = ياكل بره، order = يطلب.",
    "en": "I cook at home. We eat out on Friday. Let's order pizza.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e3"
   },
   {
    "ar": "breakfast = فطار، lunch = غدا، dinner = عشا، snack = سناك.",
    "en": "Breakfast is at seven. Lunch is at two. Dinner is light.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e3"
   },
   {
    "ar": "tea = شاي، coffee = قهوة، juice = عصير، water = مية.",
    "en": "Two teas and one coffee, please. A glass of juice. Bottled water.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e3"
   },
   {
    "ar": "sweet = حلو، salty = مالح، spicy = حار، sour = حامض.",
    "en": "The cake is too sweet. The soup is salty. This food is spicy.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e3"
   },
   {
    "ar": "phone = تليفون، call = مكالمة، message = رسالة، contact = جهة اتصال.",
    "en": "My phone is charging. I missed a call. Send me a message. Save my contact.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e8"
   },
   {
    "ar": "charge = يشحن، battery = بطارية، signal = شبكة، data = إنترنت.",
    "en": "I need to charge my phone. The battery is low. There is no signal. I ran out of data.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e8"
   },
   {
    "ar": "photo = صورة، video = فيديو، voice note = رسالة صوتية.",
    "en": "Take a photo of the form. Send a short video. I sent a voice note.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e8"
   },
   {
    "ar": "social media = سوشيال ميديا، post = بوست، share = يشارك.",
    "en": "He posted the news. Share the link with the group.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e8"
   },
   {
    "ar": "weekend plans: visit, meet, rest, travel.",
    "en": "This weekend I will visit my family and rest.",
    "kind": "word",
    "topic": "كلمات الحياة اليومية",
    "lesson": "e10"
   }
  ],
  "errors": [
   {
    "ar": "الخطأ: I am agree with you. الصح: I agree with you. agree فعل، مش صفة.",
    "en": "Wrong: I am agree. / Right: I agree.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "شيل am: agree فعل زي work، بياخد فاعل مباشرة."
   },
   {
    "ar": "الخطأ: I have 18 years. الصح: I am 18 years old. السن بيتقال بـ be مش have.",
    "en": "Wrong: I have 18 years. / Right: I am 18 years old.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "السن بـ be + عدد + years old، أو I am 18."
   },
   {
    "ar": "الخطأ: informations وadvices وfurnitures. الصح: information, advice, furniture من غير s.",
    "en": "Wrong: informations, advices. / Right: information, advice.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "دي أسماء لامعدودة، مفيهاش جمع، والكمية بـ much / a lot of / a piece of."
   },
   {
    "ar": "الخطأ: peoples. الصح: people لما نتكلم عن ناس بشكل عام.",
    "en": "Wrong: peoples. / Right: people.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "people جمع أصلاً. peoples بس لو بتتكلم عن شعوب مختلفة، وده نادر."
   },
   {
    "ar": "الخطأ: he/she بيتبدلوا، والنص يبقى ملخبط. الصح: he للولد وshe للبنت في كل مرة.",
    "en": "Wrong: My sister, he is a nurse. / Right: My sister, she is a nurse.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "راجع الضمير في الجملة كلها، مش أول كلمة بس، لأن العربي مش بيفرق في النطق."
   },
   {
    "ar": "الخطأ: I don't know nothing. الصح: I don't know anything. مفيش نفي مزدوج.",
    "en": "Wrong: I don't know nothing. / Right: I don't know anything.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "لو الفعل منفي، الضمير يبقى anything / anybody / anywhere."
   },
   {
    "ar": "الخطأ: He don't work. الصح: He doesn't work.",
    "en": "Wrong: He don't work. / Right: He doesn't work.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "he/she/it بياخدوا doesn't، وباقي الضمائر don't."
   },
   {
    "ar": "الخطأ: She have a car. الصح: She has a car.",
    "en": "Wrong: She have a car. / Right: She has a car.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "has مع he/she/it، وhave مع I/you/we/they."
   },
   {
    "ar": "الخطأ: Does he can drive? الصح: Can he drive?",
    "en": "Wrong: Does he can drive? / Right: Can he drive?",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "فعل واحد مساعد في السؤال. can مساعد، فمش محتاج does."
   },
   {
    "ar": "الخطأ: I didn't went. الصح: I didn't go.",
    "en": "Wrong: I didn't went. / Right: I didn't go.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "بعد didn't الفعل بيرجع للمصدر."
   },
   {
    "ar": "الخطأ: I have went. الصح: I have gone.",
    "en": "Wrong: I have went. / Right: I have gone.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "المضارع التام بياخد التصريف التالت: go → went (ماضي) → gone (تالت)."
   },
   {
    "ar": "الخطأ: He is agree. الصح: He agrees. والصفة بتبقى agreed لو بتوصف حد موافق.",
    "en": "Wrong: He is agree. / Right: He agrees.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "agree فعل، والصفة المشتقة منه agreed مش agree."
   },
   {
    "ar": "الخطأ: I am understand. الصح: I understand.",
    "en": "Wrong: I am understand. / Right: I understand.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "مفيش be مع الأفعال العادية في المضارع البسيط."
   },
   {
    "ar": "الخطأ: I am living here since 2019. الصح: I have lived here since 2019.",
    "en": "Wrong: I am living here since 2019. / Right: I have lived here since 2019.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "since وfor مع المضارع التام، مش المضارع المستمر."
   },
   {
    "ar": "الخطأ: since three years. الصح: for three years.",
    "en": "Wrong: since three years. / Right: for three years.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "for + مدة (three years)، since + نقطة بداية (2019 / Monday)."
   },
   {
    "ar": "الخطأ: for two hours ago. الصح: two hours ago، من غير for.",
    "en": "Wrong: for two hours ago. / Right: two hours ago.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "ago مابتيجيش مع for."
   },
   {
    "ar": "الخطأ: I will do it after two hours. الصح: in two hours.",
    "en": "Wrong: after two hours (معناها بعد مرور ساعتين في سياق تاني). / Right: in two hours.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "للمستقبل البعيد عن الآن بـ in + مدة: in two hours, in a week."
   },
   {
    "ar": "الخطأ: in Monday / at Monday. الصح: on Monday.",
    "en": "Wrong: in Monday. / Right: on Monday.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e4",
    "fix": "on لليوم والتاريخ، at للساعة، in للشهر والسنة."
   },
   {
    "ar": "الخطأ: on the morning. الصح: in the morning.",
    "en": "Wrong: on the morning. / Right: in the morning.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e4",
    "fix": "in the morning / in the afternoon / in the evening، لكن at night."
   },
   {
    "ar": "الخطأ: at 2026 / at May. الصح: in 2026 / in May.",
    "en": "Wrong: at May. / Right: in May.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e4",
    "fix": "in للشهر والسنة والفصل."
   },
   {
    "ar": "الخطأ: in the same time. الصح: at the same time.",
    "en": "Wrong: in the same time. / Right: at the same time.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e4",
    "fix": "تعبير ثابت بـ at."
   },
   {
    "ar": "الخطأ: in this moment. الصح: at the moment.",
    "en": "Wrong: in this moment. / Right: at the moment.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e4",
    "fix": "at the moment معناها دلوقتي، وin a moment معناها بعد لحظة."
   },
   {
    "ar": "الخطأ: in the last week. الصح: last week.",
    "en": "Wrong: in the last week. / Right: last week.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e4",
    "fix": "last وnext وthis مابياخدوش حرف جر قبلهم."
   },
   {
    "ar": "الخطأ: next Friday في معنى \"يوم الجمعة الجاي\" و\"الجمعة اللي فاتت\"؟ لازم توضح. الصح: this Friday / Friday next week.",
    "en": "Use this Friday for the coming one, next week for clarity.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e4",
    "fix": "next Friday ممكن تتفهم غلط؛ الأوضح this Friday أو Friday next week."
   },
   {
    "ar": "الخطأ: I am student. الصح: I am a student.",
    "en": "Wrong: I am student. / Right: I am a student.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "الوظيفة المفردة بتاخد a/an قبلها."
   },
   {
    "ar": "الخطأ: the Egypt, the Cairo. الصح: Egypt, Cairo من غير the.",
    "en": "Wrong: the Egypt. / Right: Egypt.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "أسماء البلدان والمدن مابياخدوش the (ما عدا the USA, the UK, the Netherlands)."
   },
   {
    "ar": "الخطأ: I am engineer. الصح: I am an engineer.",
    "en": "Wrong: I am engineer. / Right: I am an engineer.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "an قبل الصوت المتحرك: an engineer, an accountant."
   },
   {
    "ar": "الخطأ: The life is hard. الصح: Life is hard.",
    "en": "Wrong: The life is hard. / Right: Life is hard.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "الكلام العام عن الحياة أو الشغل من غير the."
   },
   {
    "ar": "الخطأ: I like the music. الصح: I like music.",
    "en": "Wrong: I like the music. / Right: I like music.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "الحاجة العامة من غير the، والمحددة بـ the: the music in that film."
   },
   {
    "ar": "الخطأ: a news / a bread. الصح: some news، a loaf of bread.",
    "en": "Wrong: a news. / Right: some news.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "news وbread لامعدودين؛ العدد بـ a piece of news، a loaf of bread."
   },
   {
    "ar": "الخطأ: two breads. الصح: two loaves of bread.",
    "en": "Wrong: two breads. / Right: two loaves of bread.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "اللامعدود بيتعد بـ وحدة قياس: a cup of tea، two bottles of water."
   },
   {
    "ar": "الخطأ: every students. الصح: every student.",
    "en": "Wrong: every students. / Right: every student.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "every وeach بياخدوا اسم مفرد."
   },
   {
    "ar": "الخطأ: one of my friend. الصح: one of my friends.",
    "en": "Wrong: one of my friend. / Right: one of my friends.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "one of + جمع."
   },
   {
    "ar": "الخطأ: my all friends. الصح: all my friends.",
    "en": "Wrong: my all friends. / Right: all my friends.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "all بتيجي قبل صفة الملكية."
   },
   {
    "ar": "الخطأ: I and my brother went. الصح: My brother and I went.",
    "en": "Wrong: I and my brother. / Right: My brother and I.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "الترتيب المؤدب: الشخص التاني الأول، وبعدها I."
   },
   {
    "ar": "الخطأ: me and him went out. الصح: He and I went out.",
    "en": "Wrong: Me and him went. / Right: He and I went.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "في الفاعل بنستخدم ضمائر الفاعل I/he/she/we/they."
   },
   {
    "ar": "الخطأ: between you and I. الصح: between you and me.",
    "en": "Wrong: between you and I. / Right: between you and me.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "بعد حرف الجر بنستخدم ضمير المفعول."
   },
   {
    "ar": "الخطأ: the people is happy. الصح: the people are happy.",
    "en": "Wrong: The people is happy. / Right: The people are happy.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "people جمع، فالفعل جمع."
   },
   {
    "ar": "الخطأ: the news are bad. الصح: the news is bad.",
    "en": "Wrong: The news are bad. / Right: The news is bad.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "news شكلها جمع لكنها مفرد."
   },
   {
    "ar": "الخطأ: my hair are long. الصح: my hair is long.",
    "en": "Wrong: My hair are long. / Right: My hair is long.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "hair ككتلة واحدة مفرد؛ hairs بس لو بتعد الشعرة."
   },
   {
    "ar": "الخطأ: the money are here. الصح: the money is here.",
    "en": "Wrong: The money are here. / Right: The money is here.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e2",
    "fix": "money لامعدودة ومفرد."
   },
   {
    "ar": "الخطأ: I have much friends. الصح: I have many friends.",
    "en": "Wrong: I have much friends. / Right: I have many friends.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e5",
    "fix": "many للمعدود، much للامعدود."
   },
   {
    "ar": "الخطأ: too much people. الصح: too many people.",
    "en": "Wrong: too much people. / Right: too many people.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e5",
    "fix": "people معدود جمع، فبتاخد many."
   },
   {
    "ar": "الخطأ: less students. الصح: fewer students.",
    "en": "Wrong: less students. / Right: fewer students.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e5",
    "fix": "fewer للمعدود، less للامعدود."
   },
   {
    "ar": "الخطأ: the amount of people. الصح: the number of people.",
    "en": "Wrong: the amount of people. / Right: the number of people.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e5",
    "fix": "number للمعدود، amount للامعدود."
   },
   {
    "ar": "الخطأ: I am very much tired. الصح: I am very tired.",
    "en": "Wrong: I am very much tired. / Right: I am very tired.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e5",
    "fix": "very مع الصفة، very much مع الفعل: I like it very much."
   },
   {
    "ar": "الخطأ: It is so much good. الصح: It is very good / so good.",
    "en": "Wrong: so much good. / Right: so good.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e5",
    "fix": "so وvery قبل الصفة، من غير much."
   },
   {
    "ar": "الخطأ: He is more tall than me. الصح: He is taller than me.",
    "en": "Wrong: more tall. / Right: taller.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e6",
    "fix": "الصفة القصيرة بتاخد er، مش more."
   },
   {
    "ar": "الخطأ: more better / more easier. الصح: better / easier.",
    "en": "Wrong: more better. / Right: better.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e6",
    "fix": "better أصلاً مقارنة، فمش محتاجة more."
   },
   {
    "ar": "الخطأ: the most cheapest. الصح: the cheapest.",
    "en": "Wrong: the most cheapest. / Right: the cheapest.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e6",
    "fix": "cheapest أصلاً تفضيل، مابياخدش the most."
   },
   {
    "ar": "الخطأ: different than. الصح: different from.",
    "en": "Wrong: different than (أمريكي شائع لكن مش قياسي في الامتحان). / Right: different from.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e6",
    "fix": "في الكتابة والامتحان استخدم different from."
   },
   {
    "ar": "الخطأ: the same like. الصح: the same as.",
    "en": "Wrong: the same like. / Right: the same as.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e6",
    "fix": "the same as تعبير ثابت."
   },
   {
    "ar": "الخطأ: good in English. الصح: good at English.",
    "en": "Wrong: good in English. / Right: good at English.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e6",
    "fix": "good at + مهارة: good at maths, good at typing."
   },
   {
    "ar": "الخطأ: afraid from dogs. الصح: afraid of dogs.",
    "en": "Wrong: afraid from. / Right: afraid of.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e6",
    "fix": "afraid of، interested in، responsible for، proud of."
   },
   {
    "ar": "الخطأ: interested about computers. الصح: interested in computers.",
    "en": "Wrong: interested about. / Right: interested in.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e6",
    "fix": "interested in + اسم أو ing."
   },
   {
    "ar": "الخطأ: explain me the rule. الصح: explain the rule to me.",
    "en": "Wrong: explain me. / Right: explain it to me.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "explain وdescribe مابياخدوش مفعولين بالترتيب ده؛ بنستخدم to me."
   },
   {
    "ar": "الخطأ: discuss about the problem. الصح: discuss the problem.",
    "en": "Wrong: discuss about. / Right: discuss.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "discuss فعل متعدي، مابياخدش about."
   },
   {
    "ar": "الخطأ: depend of the price. الصح: depend on the price.",
    "en": "Wrong: depend of. / Right: depend on.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "depend on تعبير ثابت."
   },
   {
    "ar": "الخطأ: listen music. الصح: listen to music.",
    "en": "Wrong: listen music. / Right: listen to music.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "listen to دايماً."
   },
   {
    "ar": "الخطأ: reply me soon. الصح: reply to me soon.",
    "en": "Wrong: reply me. / Right: reply to me.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "reply to، وanswer من غير to."
   },
   {
    "ar": "الخطأ: call to me. الصح: call me.",
    "en": "Wrong: call to me. / Right: call me.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "call وphone مابياخدوش to."
   },
   {
    "ar": "الخطأ: married with a doctor. الصح: married to a doctor.",
    "en": "Wrong: married with. / Right: married to.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "married to + الشخص."
   },
   {
    "ar": "الخطأ: arrive to Cairo. الصح: arrive in Cairo، وarrive at the station.",
    "en": "Wrong: arrive to. / Right: arrive in / arrive at.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "arrive in للمدينة والبلد، arrive at للمكان المحدد."
   },
   {
    "ar": "الخطأ: go to home. الصح: go home.",
    "en": "Wrong: go to home. / Right: go home.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "home من غير to، لكن go to my friend's home."
   },
   {
    "ar": "الخطأ: in the TV / in the internet. الصح: on TV، on the internet.",
    "en": "Wrong: in the TV. / Right: on TV.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "on TV، on the internet، on the phone."
   },
   {
    "ar": "الخطأ: I play in the team. الصح: I play on the team.",
    "en": "Wrong: play in the team. / Right: play on the team.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "في الفرق الرياضية بـ on: on the team."
   },
   {
    "ar": "الخطأ: I look forward to meet you. الصح: I look forward to meeting you.",
    "en": "Wrong: look forward to meet. / Right: look forward to meeting.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "to هنا حرف جر، فبياخد ing."
   },
   {
    "ar": "الخطأ: I am boring in the class. الصح: I am bored in the class.",
    "en": "Wrong: I am boring. / Right: I am bored.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "bored = أنا زهقان، boring = الحاجة زهقانة. نفس الفرق مع interested/interesting."
   },
   {
    "ar": "الخطأ: I am interesting in this job. الصح: I am interested in this job.",
    "en": "Wrong: I am interesting in. / Right: I am interested in.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "interested للناس، interesting للحاجات."
   },
   {
    "ar": "الخطأ: I need that you help me. الصح: I need you to help me.",
    "en": "Wrong: I need that you help me. / Right: I need you to help me.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "need + مفعول + to + مصدر."
   },
   {
    "ar": "الخطأ: I suggest you to go. الصح: I suggest that you go / I suggest going.",
    "en": "Wrong: I suggest you to go. / Right: I suggest that you go.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "suggest مابياخدش to + مصدر."
   },
   {
    "ar": "الخطأ: advice me. الصح: advise me (فعل)، والاسم advice.",
    "en": "Wrong: advice me. / Right: advise me.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "advice اسم، advise فعل."
   },
   {
    "ar": "الخطأ: I have a doubt. الصح: I have a question.",
    "en": "Wrong: I have a doubt. / Right: I have a question.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "doubt معناها شك، والسؤال question."
   },
   {
    "ar": "الخطأ: Can you repeat again? الصح: Can you repeat that?",
    "en": "Wrong: Can you repeat again? / Right: Can you repeat that?",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "repeat أصلاً فيها معنى التكرار، فagain زيادة."
   },
   {
    "ar": "الخطأ: according to me. الصح: in my opinion.",
    "en": "Wrong: according to me. / Right: in my opinion.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "according to لحد تاني، وin my opinion لرأيك."
   },
   {
    "ar": "الخطأ: in my opinion I think. الصح: In my opinion, … أو I think …",
    "en": "Wrong: In my opinion I think. / Right: In my opinion, this is better.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "واحدة تكفي؛ الاتنين مع بعض تكرار."
   },
   {
    "ar": "الخطأ: I will send you the file tomorrow، وتكتبها I will sent. الصح: will + مصدر.",
    "en": "Wrong: I will sent. / Right: I will send.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "بعد will الفعل مصدر دايماً."
   },
   {
    "ar": "الخطأ: thank you God. الصح: thank God.",
    "en": "Wrong: thank you God. / Right: thank God.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "تعبير ثابت، من غير you."
   },
   {
    "ar": "الخطأ: thanks you. الصح: thank you.",
    "en": "Wrong: thanks you. / Right: thank you.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e8",
    "fix": "thank you أو thanks، مش الاتنين مع بعض."
   },
   {
    "ar": "الخطأ: i am ahmed. الصح: I am Ahmed.",
    "en": "Wrong: i am ahmed. / Right: I am Ahmed.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "I دايماً capital، وأسماء الناس والأيام والشهور capital."
   },
   {
    "ar": "الخطأ: I'm living in cairo. الصح: I live in Cairo.",
    "en": "Wrong: cairo. / Right: Cairo.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "أسماء المدن والبلاد بتبدأ بحرف كبير."
   },
   {
    "ar": "الخطأ: im fine. الصح: I'm fine.",
    "en": "Wrong: im. / Right: I'm.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "الاختصار محتاج apostrophe."
   },
   {
    "ar": "الخطأ: alot. الصح: a lot.",
    "en": "Wrong: alot. / Right: a lot.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "كلمتين منفصلتين."
   },
   {
    "ar": "الخطأ: becouse. الصح: because.",
    "en": "Wrong: becouse. / Right: because.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "because = be + cause."
   },
   {
    "ar": "الخطأ: recieve. الصح: receive.",
    "en": "Wrong: recieve. / Right: receive.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "قاعدة: i قبل e إلا بعد c."
   },
   {
    "ar": "الخطأ: writting. الصح: writing.",
    "en": "Wrong: writting. / Right: writing.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "write بتشيل الـ e قبل ing، فمفيش تكرار حرف."
   },
   {
    "ar": "الخطأ: definately. الصح: definitely.",
    "en": "Wrong: definately. / Right: definitely.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "من definite + ly."
   },
   {
    "ar": "الخطأ: tommorow. الصح: tomorrow.",
    "en": "Wrong: tommorow. / Right: tomorrow.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "tomorrow: حرف m واحد وr واحد في النص."
   },
   {
    "ar": "الخطأ: beutiful. الصح: beautiful.",
    "en": "Wrong: beutiful. / Right: beautiful.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "beau + ti + ful."
   },
   {
    "ar": "الخطأ: buisness. الصح: business.",
    "en": "Wrong: buisness. / Right: business.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "bus + i + ness."
   },
   {
    "ar": "الخطأ: goverment. الصح: government.",
    "en": "Wrong: goverment. / Right: government.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "govern + ment، الـ n موجودة."
   },
   {
    "ar": "الخطأ: i have 3 brother. الصح: I have three brothers.",
    "en": "Wrong: 3 brother. / Right: three brothers.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e1",
    "fix": "العدد لغاية عشرة بيتكتب بالحروف، والاسم بعده جمع."
   },
   {
    "ar": "الخطأ: I am used to work here. الصح: I used to work here (كنت بشتغل)، وI am used to working here (متعود).",
    "en": "used to work = past habit · be used to working = accustomed.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e9",
    "fix": "فرق مهم: used to + مصدر للماضي، be used to + ing للتعود."
   },
   {
    "ar": "الخطأ: I didn't found the file. الصح: I didn't find the file.",
    "en": "Wrong: didn't found. / Right: didn't find.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e9",
    "fix": "didn't + مصدر دايماً."
   },
   {
    "ar": "الخطأ: Yesterday I go to the centre. الصح: Yesterday I went to the centre.",
    "en": "Wrong: Yesterday I go. / Right: Yesterday I went.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e9",
    "fix": "كلمة زمن ماضي معناها الفعل ماضي."
   },
   {
    "ar": "الخطأ: I have seen him yesterday. الصح: I saw him yesterday.",
    "en": "Wrong: I have seen him yesterday. / Right: I saw him yesterday.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e9",
    "fix": "مع وقت ماضي محدد بنستخدم الماضي البسيط."
   },
   {
    "ar": "الخطأ: When I was a child, I have played football. الصح: I played football.",
    "en": "Wrong: I have played. / Right: I played.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e9",
    "fix": "الماضي المنتهي ماضي بسيط، مش مضارع تام."
   },
   {
    "ar": "الخطأ: I will going to Cairo. الصح: I will go to Cairo / I am going to Cairo.",
    "en": "Wrong: I will going. / Right: I will go.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e10",
    "fix": "اختار مساعد واحد: will + مصدر أو be going to + مصدر."
   },
   {
    "ar": "الخطأ: When I will finish, I will call you. الصح: When I finish, I will call you.",
    "en": "Wrong: When I will finish. / Right: When I finish.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e10",
    "fix": "بعد when/if/until في المستقبل بنستخدم المضارع."
   },
   {
    "ar": "الخطأ: If I will see him, I tell him. الصح: If I see him, I will tell him.",
    "en": "Wrong: If I will see him. / Right: If I see him, I will tell him.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e10",
    "fix": "الشرط الأول: if + مضارع، والنتيجة will + مصدر."
   },
   {
    "ar": "الخطأ: I am going to home now. الصح: I am going home now.",
    "en": "Wrong: going to home. / Right: going home.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e10",
    "fix": "home من غير to."
   },
   {
    "ar": "الخطأ: I have a good news. الصح: I have good news / I have a piece of good news.",
    "en": "Wrong: a good news. / Right: good news.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e3",
    "fix": "news لامعدودة، مابتياخدش a."
   },
   {
    "ar": "الخطأ: How much years do you have? الصح: How old are you? / How many years have you worked here?",
    "en": "Wrong: How much years. / Right: How many years.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e5",
    "fix": "years معدود، فبتاخد how many، والسن بـ how old."
   },
   {
    "ar": "الخطأ: He is a teacher in the centre، والصح لو بيشتغل هناك: He works at the centre.",
    "en": "He works at the centre. / He is a teacher at the centre.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e6",
    "fix": "in the centre ممكن تعني جوّه المكان فيزيائياً؛ at أوضح للشغل."
   },
   {
    "ar": "الخطأ: What means this word? الصح: What does this word mean?",
    "en": "Wrong: What means this word? / Right: What does this word mean?",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "الترتيب: كلمة السؤال + does + الفاعل + المصدر."
   },
   {
    "ar": "الخطأ: Where you are from? الصح: Where are you from?",
    "en": "Wrong: Where you are from? / Right: Where are you from?",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "الفعل المساعد بيتقدّم على الفاعل في السؤال."
   },
   {
    "ar": "الخطأ: What you do? الصح: What do you do?",
    "en": "Wrong: What you do? / Right: What do you do?",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "محتاج do للسؤال في المضارع."
   },
   {
    "ar": "الخطأ: Why you are late? الصح: Why are you late?",
    "en": "Wrong: Why you are late? / Right: Why are you late?",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "be بيتقدّم: are you."
   },
   {
    "ar": "الخطأ: How much cost this? الصح: How much does this cost?",
    "en": "Wrong: How much cost this? / Right: How much does this cost?",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "كلمة السؤال + does + الفاعل + الفعل."
   },
   {
    "ar": "الخطأ: I am 5 minutes late كل يوم، والصح في الماضي: I was 5 minutes late.",
    "en": "Wrong: I am late yesterday. / Right: I was late yesterday.",
    "kind": "mistake",
    "topic": "أخطاء شائعة عند العربي",
    "lesson": "e7",
    "fix": "الحدث اللي خلص ماضي بسيط، حتى لو الجملة قصيرة."
   },
   {
    "ar": "الخطأ: Please I want to ask you a question؟ وعلامة استفهام على طلب. الصح: Can I ask you a question?",
    "en": "Wrong: Please I want to ask you a question? / Right: Can I ask you a question?",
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
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "الوداع: Goodbye، وSee you tomorrow، وHave a nice day.",
    "en": "Goodbye. / See you tomorrow. / Have a nice day.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "السؤال عن الحال: How are you? والرد الطبيعي: Fine, thanks, and you?",
    "en": "How are you? — Fine, thanks. And you?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "التعارف: Nice to meet you، والرد: Nice to meet you too.",
    "en": "Nice to meet you. — Nice to meet you too.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "تقديم حد تاني: This is my colleague, Ahmed.",
    "en": "This is my colleague, Ahmed. / Let me introduce you to Mona.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "عشان تسأل عن الاسم بأدب: Could I have your name, please?",
    "en": "Could I have your name, please? / What's your name?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "لما تنسى الاسم: Sorry, I've forgotten your name.",
    "en": "Sorry, I've forgotten your name. / Remind me of your name, please.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "كلام مجاملة قصير في الشغل: How was your weekend? / How is the family?",
    "en": "How was your weekend? / How is your family?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "قبل ما تسأل عن حاجة: Excuse me, could you help me?",
    "en": "Excuse me, could you help me, please?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "الشكر: Thank you so much، والرد: You're welcome / No problem.",
    "en": "Thank you so much. — You're welcome. / No problem.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "الاعتذار: I'm sorry, it was my mistake، والرد: That's all right.",
    "en": "I'm sorry, it was my mistake. — That's all right.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "عشان تطلب إذن: May I come in? / Can I use your phone?",
    "en": "May I come in? / Can I use your phone for a minute?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "لما مش فاهم: Sorry, I don't understand. Could you explain?",
    "en": "Sorry, I don't understand. Could you explain, please?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "عشان تطلب التكرار: Could you say that again, please?",
    "en": "Could you say that again, please? / Sorry, one more time.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "عشان تطلب التحدث ببطء: Could you speak more slowly, please?",
    "en": "Could you speak more slowly, please?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "عشان تتأكد إنك فهمت: So, you mean the class starts at nine?",
    "en": "So, you mean the class starts at nine?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "توصف نفسك في سطر: I'm a student at the Al-Hayat centre and I'm learning English.",
    "en": "I'm a student at the Al-Hayat centre and I'm learning English.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "تتكلم عن شغلك: I work as a technician in a small company.",
    "en": "I work as a technician in a small company.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "تتكلم عن دراستك: I'm studying accounting and I finish next year.",
    "en": "I'm studying accounting and I finish next year.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "تتكلم عن هدفك: I want to improve my English for work.",
    "en": "I want to improve my English for work.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "تسأل حد عن شغله: What do you do? / Where do you work?",
    "en": "What do you do? / Where do you work?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "تسأل عن السكن: Where do you live? — I live in Fayoum.",
    "en": "Where do you live? — I live in Fayoum.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "الموافقة: Sure / Of course / That's a good idea.",
    "en": "Sure. / Of course. / That's a good idea.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "الرفض بأدب: I'm afraid I can't. / Maybe another time.",
    "en": "I'm afraid I can't. / Maybe another time.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "عشان تقترح ميعاد: How about Tuesday at four?",
    "en": "How about Tuesday at four? / Shall we meet at ten?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "لما تحتاج وقت تفكر: Let me check and get back to you.",
    "en": "Let me check and get back to you.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تسأل عن الوقت: What time is it? / Could you tell me the time, please?",
    "en": "What time is it? / Could you tell me the time, please?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e4"
   },
   {
    "ar": "تحدد ميعاد: Let's meet at half past nine.",
    "en": "Let's meet at half past nine. / I'll be there at ten to nine.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e4"
   },
   {
    "ar": "تعتذر عن التأخير: Sorry I'm late — the traffic was terrible.",
    "en": "Sorry I'm late — the traffic was terrible.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e4"
   },
   {
    "ar": "تقول إنك مشغول: I'm a bit busy right now. Can we talk later?",
    "en": "I'm a bit busy right now. Can we talk later?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e4"
   },
   {
    "ar": "في المحل: How much is this? / Do you have it in a bigger size?",
    "en": "How much is this? / Do you have it in a bigger size?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "عشان تطلب حاجة: I'd like two kilos of tomatoes, please.",
    "en": "I'd like two kilos of tomatoes, please.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "تسأل عن الخصم: Is there a discount for students?",
    "en": "Is there a discount for students?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "عشان تدفع: Can I pay by card? / I'll pay in cash.",
    "en": "Can I pay by card? / I'll pay in cash.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "لو السعر غالي: That's a bit expensive. Can you do a better price?",
    "en": "That's a bit expensive. Can you do a better price?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "عشان ترجّع حاجة: I'd like to return this, please. Here's the receipt.",
    "en": "I'd like to return this, please. Here's the receipt.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "تسأل عن المتوفر: Do you have this in black? / Is this the last one?",
    "en": "Do you have this in black? / Is this the last one?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "تطلب الفاتورة: Could I have the receipt, please?",
    "en": "Could I have the receipt, please?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "في المطعم: A table for two, please.",
    "en": "A table for two, please.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تطلب الأكل: I'll have the chicken and a salad, please.",
    "en": "I'll have the chicken and a salad, please.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تسأل عن المكونات: Does this contain nuts? / Is it spicy?",
    "en": "Does this contain nuts? / Is it spicy?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "في الآخر: Could we have the bill, please?",
    "en": "Could we have the bill, please? / Can we pay separately?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تبدأ مكالمة: Hello, this is Ahmed from Al-Hayat centre.",
    "en": "Hello, this is Ahmed from Al-Hayat centre.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تسأل عن حد: Could I speak to Mr Hassan, please?",
    "en": "Could I speak to Mr Hassan, please?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "لما الشخص مش موجود: Could I leave a message?",
    "en": "Could I leave a message? / When is a good time to call back?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تستنى لحظة: Hold on a moment, please. I'll check.",
    "en": "Hold on a moment, please. I'll check.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تأكد من الرقم: Sorry, could you repeat the number, please?",
    "en": "Sorry, could you repeat the number, please?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "الصوت مش واضح: I'm sorry, I can't hear you well. Could you speak up?",
    "en": "I'm sorry, I can't hear you well. Could you speak up?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تقفل المكالمة: Thank you for calling. Goodbye.",
    "en": "Thank you for calling. Goodbye. / Thanks, bye.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تسجل رسالة على الفويس ميل: Hi, this is Mona. Please call me back on 010…",
    "en": "Hi, this is Mona. Please call me back when you can.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "بداية إيميل رسمي: Dear Mr Hassan, / Dear Sir or Madam,",
    "en": "Dear Mr Hassan, / Dear Sir or Madam,",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "بداية إيميل غير رسمي: Hi Ahmed, / Hello team,",
    "en": "Hi Ahmed, / Hello team,",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "سبب الرسالة: I am writing to ask about the course starting in May.",
    "en": "I am writing to ask about the course starting in May.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "طلب واضح: Could you please send me the timetable?",
    "en": "Could you please send me the timetable?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "إرفاق ملف: Please find the report attached.",
    "en": "Please find the report attached. / I've attached the file.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "ختام رسمي: Best regards, / Kind regards, وبعدها اسمك.",
    "en": "Best regards, / Kind regards, + your name.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "ختام غير رسمي: Thanks, / See you, / All the best,",
    "en": "Thanks, / See you, / All the best,",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "متابعة: Just following up on my email from Monday.",
    "en": "Just following up on my email from Monday.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "رد على طلب: Thank you for your email. I'll send the details today.",
    "en": "Thank you for your email. I'll send the details today.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تعتذر عن الغلط: I'm sorry for the confusion. The correct date is 12 May.",
    "en": "I'm sorry for the confusion. The correct date is 12 May.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تطلب مهلة: I'll need until Thursday to finish it.",
    "en": "I'll need until Thursday to finish it.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تأكد من الاستلام: Please confirm when you receive this.",
    "en": "Please confirm when you receive this.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "في المقابلة، أول سؤال: Tell me about yourself.",
    "en": "Tell me about yourself.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "تتكلم عن خبرتك: I have two years of experience in customer service.",
    "en": "I have two years of experience in customer service.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "نقطة قوتك: I'm good at working under pressure.",
    "en": "I'm good at working under pressure.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "نقطة ضعفك بأمانة: I'm still improving my English, and I take a class twice a week.",
    "en": "I'm still improving my English, and I take a class twice a week.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "تسأل عن الوظيفة: What are the working hours? / Is there training?",
    "en": "What are the working hours? / Is there training?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "ختام المقابلة: Thank you for your time. I look forward to hearing from you.",
    "en": "Thank you for your time. I look forward to hearing from you.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "تسأل عن النتيجة: When will I hear about the result?",
    "en": "When will I hear about the result?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "تقدم نفسك في أول يوم شغل: I'm the new assistant. I'll be working with Ahmed.",
    "en": "I'm the new assistant. I'll be working with Ahmed.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "تسأل زميل عن حاجة: Could you show me where the printer is?",
    "en": "Could you show me where the printer is?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "تطلب مساعدة في مهمة: I'm not sure how to do this. Could you check it with me?",
    "en": "I'm not sure how to do this. Could you check it with me?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e6"
   },
   {
    "ar": "عند الدكتور: I have a headache and a sore throat.",
    "en": "I have a headache and a sore throat.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "توصف المدة: It started three days ago.",
    "en": "It started three days ago.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "عند الصيدلي: Do I need a prescription for this?",
    "en": "Do I need a prescription for this?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تسأل عن الجرعة: How many times a day should I take it?",
    "en": "How many times a day should I take it?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "في الطوارئ: I need a doctor. It's urgent.",
    "en": "I need a doctor. It's urgent.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تسأل عن الطريق: Excuse me, how do I get to the metro station?",
    "en": "Excuse me, how do I get to the metro station?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تشرح الطريق: Go straight, then take the second right.",
    "en": "Go straight, then take the second right. It's on your left.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تسأل عن المسافة: Is it far? — No, it's about ten minutes on foot.",
    "en": "Is it far? — No, about ten minutes on foot.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "في التاكسي: To the centre, please. How much will it cost?",
    "en": "To the centre, please. How much will it cost?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "تسأل عن المحطة: Which line goes to the university?",
    "en": "Which line goes to the university?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e7"
   },
   {
    "ar": "في المطار: Where is the check-in desk for flight MS 300?",
    "en": "Where is the check-in desk for flight MS 300?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e10"
   },
   {
    "ar": "في الفندق: I have a reservation under the name Kotb.",
    "en": "I have a reservation under the name Kotb.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e10"
   },
   {
    "ar": "تسأل عن الخدمات: Is breakfast included? / What time is check-out?",
    "en": "Is breakfast included? / What time is check-out?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e10"
   },
   {
    "ar": "لو في مشكلة في الأوضة: The air conditioner isn't working. Could you send someone?",
    "en": "The air conditioner isn't working. Could you send someone?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e10"
   },
   {
    "ar": "تطلب توصية: Could you recommend a good restaurant near here?",
    "en": "Could you recommend a good restaurant near here?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e10"
   },
   {
    "ar": "في الاجتماع تبدأ: Shall we start? We have three points today.",
    "en": "Shall we start? We have three points today.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تشارك برأي: In my opinion, we should wait one more week.",
    "en": "In my opinion, we should wait one more week.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "توافق مع تعديل: I agree with you, but I think the price is the problem.",
    "en": "I agree with you, but I think the price is the problem.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تختلف بأدب: I see your point, however the deadline is fixed.",
    "en": "I see your point. However, the deadline is fixed.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تطلب توضيح في الاجتماع: Could you go over that again, please?",
    "en": "Could you go over that again, please?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تلخص: So we agreed on the date and the budget.",
    "en": "So we agreed on the date and the budget.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تحدد المهام: I'll send the report and you'll check the numbers.",
    "en": "I'll send the report and you'll check the numbers.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تنهي الاجتماع: Let's finish here. Thank you, everyone.",
    "en": "Let's finish here. Thank you, everyone.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "في البنك: I'd like to open an account.",
    "en": "I'd like to open an account.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "تسأل عن الرسوم: Are there any fees on this account?",
    "en": "Are there any fees on this account?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "تحويل فلوس: I want to transfer 500 pounds to this account.",
    "en": "I want to transfer 500 pounds to this account.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "لو الكارت مش شغال: My card isn't working. Can you check it?",
    "en": "My card isn't working. Can you check it?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "تسأل عن الرصيد: Could you tell me my balance, please?",
    "en": "Could you tell me my balance, please?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   },
   {
    "ar": "تحكي عن يومك: I got up early, I went to the centre, and I studied until two.",
    "en": "I got up early, I went to the centre, and I studied until two.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e9"
   },
   {
    "ar": "تحكي عن أجازة: We travelled to Alexandria and stayed for three days.",
    "en": "We travelled to Alexandria and stayed for three days.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e9"
   },
   {
    "ar": "تسأل عن حكاية: How was your trip? / What did you do at the weekend?",
    "en": "How was your trip? / What did you do at the weekend?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e9"
   },
   {
    "ar": "تخطط مع حد: Are you free on Thursday? We could study together.",
    "en": "Are you free on Thursday? We could study together.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e10"
   },
   {
    "ar": "تأكد ميعاد: So, Thursday at five at the centre. See you then.",
    "en": "So, Thursday at five at the centre. See you then.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e10"
   },
   {
    "ar": "تلغي ميعاد: I'm sorry, I can't come today. Can we move it to tomorrow?",
    "en": "I'm sorry, I can't come today. Can we move it to tomorrow?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e10"
   },
   {
    "ar": "في الفصل تطلب مساعدة المدرس: Could you explain this part again?",
    "en": "Could you explain this part again?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تسأل عن معنى كلمة: What does \"invoice\" mean?",
    "en": "What does \"invoice\" mean?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تسأل عن التهجئة: How do you spell your surname?",
    "en": "How do you spell your surname?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تطلب من زميل يقرضك حاجة: Could I borrow your pen for a moment?",
    "en": "Could I borrow your pen for a moment?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تعتذر عن الغياب: I couldn't come yesterday because I was ill.",
    "en": "I couldn't come yesterday because I was ill.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تطلب تأجيل تسليم: Could I have two more days for the assignment?",
    "en": "Could I have two more days for the assignment?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e3"
   },
   {
    "ar": "تقدم حد لمديرك: This is Mona, our new accountant.",
    "en": "This is Mona, our new accountant.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "تسأل عن رقم تليفون: Could I have your phone number?",
    "en": "Could I have your phone number?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "تقرأ رقم تليفون بالإنجليزي: 0106 058 2201 = oh one oh six, oh five eight, two two oh one.",
    "en": "oh one oh six, oh five eight, two two oh one (0 is often said \"oh\").",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "تقرأ إيميل بالإنجليزي: ahmed dot kotb at gmail dot com.",
    "en": "ahmed dot kotb at gmail dot com.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e2"
   },
   {
    "ar": "تتمنى التوفيق: Good luck with your exam!",
    "en": "Good luck with your exam! / Well done!",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "تعزي حد: I'm so sorry to hear that.",
    "en": "I'm so sorry to hear that.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "تهنئ: Congratulations on your new job!",
    "en": "Congratulations on your new job!",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "تشجع حد: Don't worry, you can do it.",
    "en": "Don't worry, you can do it.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "تطلب من حد يهدى: Take your time. There's no rush.",
    "en": "Take your time. There's no rush.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e1"
   },
   {
    "ar": "تسأل عن السبب بأدب: Could you tell me why the price changed?",
    "en": "Could you tell me why the price changed?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تعطي خبر وحش في الشغل: I'm afraid we have a problem with the delivery.",
    "en": "I'm afraid we have a problem with the delivery.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تقترح حل: We could send half the order today and the rest on Monday.",
    "en": "We could send half the order today and the rest on Monday.",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e8"
   },
   {
    "ar": "تتفاوض على السعر: If we take twenty, can you reduce the price?",
    "en": "If we take twenty, can you reduce the price?",
    "kind": "phrase",
    "topic": "جُمل لكل موقف",
    "lesson": "e5"
   }
  ],
  "shortcuts": [
   {
    "ar": "Ctrl+C ينسخ النص المحدد، وبيفضل في الحافظة لحد ما تلصقه.",
    "en": "Copy the selected text.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+C",
    "where": "ويندوز — أي برنامج فيه كتابة (Word, المتصفح, الإيميل)"
   },
   {
    "ar": "Ctrl+X يقص النص المحدد: بيشيله من مكانه ويحطه في الحافظة.",
    "en": "Cut the selected text.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+X",
    "where": "ويندوز — أي برنامج فيه كتابة"
   },
   {
    "ar": "Ctrl+V يلصق اللي في الحافظة في مكان المؤشر.",
    "en": "Paste.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+V",
    "where": "ويندوز — أي برنامج فيه كتابة"
   },
   {
    "ar": "Ctrl+Z يرجّع آخر خطوة (Undo)، وتقدر تضغطه أكتر من مرة.",
    "en": "Undo the last action.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+Z",
    "where": "ويندوز — Word, Access, Outlook, المتصفح"
   },
   {
    "ar": "Ctrl+Y يعيد الخطوة اللي عملتلها Undo (Redo).",
    "en": "Redo.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+Y",
    "where": "ويندوز — Word, Access, Outlook"
   },
   {
    "ar": "Ctrl+A يحدد كل النص أو كل الصفوف في الجدول.",
    "en": "Select all.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+A",
    "where": "ويندوز — أي برنامج"
   },
   {
    "ar": "Ctrl+B يخلي النص غامق، وCtrl+I مائل، وCtrl+U تحته خط.",
    "en": "Bold / italic / underline.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+B · Ctrl+I · Ctrl+U",
    "where": "Word, Outlook, PowerPoint, Excel (في الخلية)"
   },
   {
    "ar": "Shift مع الحرف بيكتب الحرف الكبير (Capital).",
    "en": "Hold Shift for a capital letter.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift + حرف",
    "where": "ويندوز — أي كتابة"
   },
   {
    "ar": "Caps Lock بيخلي كل الحروف كبيرة لحد ما تقفله تاني، ولمبة على الكيبورد بتوريك إنه شغال.",
    "en": "Caps Lock = all capitals on.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Caps Lock",
    "where": "ويندوز — أي كتابة"
   },
   {
    "ar": "Shift+F3 بيغيّر حالة الحروف في Word بين كل حروف كبيرة وصغيرة وأول حرف كبير.",
    "en": "Change case in Word.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+F3",
    "where": "Word — بعد تحديد النص"
   },
   {
    "ar": "Home بيروح لأول السطر، وEnd لآخر السطر.",
    "en": "Start / end of line.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Home · End",
    "where": "ويندوز — أي كتابة"
   },
   {
    "ar": "Ctrl+Home بيروح لأول المستند، وCtrl+End لآخره.",
    "en": "Start / end of document.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+Home · Ctrl+End",
    "where": "Word, Access (في الحقل), Outlook"
   },
   {
    "ar": "Ctrl+السهم الشمال أو اليمين بينقلك كلمة كلمة بدل حرف حرف.",
    "en": "Move one word at a time.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+← / Ctrl+→",
    "where": "ويندوز — أي كتابة"
   },
   {
    "ar": "Ctrl+Backspace بيمسح الكلمة اللي قبل المؤشر كلها مرة واحدة.",
    "en": "Delete the previous word.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+Backspace",
    "where": "ويندوز — أي كتابة"
   },
   {
    "ar": "Ctrl+Delete بيمسح الكلمة اللي بعد المؤشر.",
    "en": "Delete the next word.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+Delete",
    "where": "ويندوز — Word, Outlook"
   },
   {
    "ar": "Shift+السهم بيحدد النص حرف حرف، وCtrl+Shift+السهم بيحدده كلمة كلمة.",
    "en": "Select by character / by word.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+←/→ · Ctrl+Shift+←/→",
    "where": "ويندوز — أي كتابة"
   },
   {
    "ar": "Shift+Home بيحدد من المؤشر لأول السطر، وShift+End لآخر السطر.",
    "en": "Select to start / end of line.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+Home · Shift+End",
    "where": "ويندوز — أي كتابة"
   },
   {
    "ar": "Ctrl+F بيفتح البحث، وCtrl+H البحث والاستبدال في Word.",
    "en": "Find / Replace.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+F · Ctrl+H",
    "where": "Word, Outlook, المتصفح"
   },
   {
    "ar": "Ctrl+S بيحفظ الملف، واعمله عادة بعد كل شوية شغل.",
    "en": "Save.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+S",
    "where": "Word, Excel, Access, PowerPoint"
   },
   {
    "ar": "F7 بيفتح التدقيق الإملائي والنحوي في Word.",
    "en": "Spelling and grammar check.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "F7",
    "where": "Word — تبويب Review"
   },
   {
    "ar": "Shift+F7 بيفتح القاموس/thesaurus للكلمة المحددة.",
    "en": "Thesaurus.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+F7",
    "where": "Word — Review > Thesaurus"
   },
   {
    "ar": "الفاصلة (,) على الكيبورد الإنجليزي جنب حرف M، والفاصلة النقطية (.) جنبها.",
    "en": "Comma and full stop on the English layout.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": ", · .",
    "where": "الكيبورد الإنجليزي (US)"
   },
   {
    "ar": "علامة الاستفهام (?) بـ Shift + / ، وعلامة التعجب (!) بـ Shift + 1.",
    "en": "Question mark and exclamation mark.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+/ · Shift+1",
    "where": "الكيبورد الإنجليزي (US)"
   },
   {
    "ar": "النقطتين (:) بـ Shift + ; والفاصلة المنقوطة (;) من غير Shift.",
    "en": "Colon and semicolon.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+; · ;",
    "where": "الكيبورد الإنجليزي (US)"
   },
   {
    "ar": "علامة التنصيص (\" \") بـ Shift + ' ، والـ apostrophe (') من غير Shift.",
    "en": "Double quote and apostrophe.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+' · '",
    "where": "الكيبورد الإنجليزي (US)"
   },
   {
    "ar": "الأقواس ( ) بـ Shift + 9 وShift + 0.",
    "en": "Parentheses.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+9 · Shift+0",
    "where": "الكيبورد الإنجليزي (US)"
   },
   {
    "ar": "الشرطة (-) من غير Shift، والشرطة السفلية (_) بـ Shift + -.",
    "en": "Hyphen and underscore.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "- · Shift+-",
    "where": "الكيبورد الإنجليزي (US)"
   },
   {
    "ar": "علامة @ على الكيبورد الأمريكي بـ Shift + 2.",
    "en": "At sign on the US layout.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+2",
    "where": "الكيبورد الأمريكي (US) — في الكيبورد العربي مكانها مختلف"
   },
   {
    "ar": "علامة & بـ Shift + 7، وعلامة % بـ Shift + 5، وعلامة # بـ Shift + 3.",
    "en": "Ampersand, percent, hash.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+7 · Shift+5 · Shift+3",
    "where": "الكيبورد الإنجليزي (US)"
   },
   {
    "ar": "علامة $ بـ Shift + 4، وعلامة * بـ Shift + 8.",
    "en": "Dollar and asterisk.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+4 · Shift+8",
    "where": "الكيبورد الإنجليزي (US)"
   },
   {
    "ar": "الشرطة المائلة / جنب Shift الشمال، والشرطة العكسية \\ فوق Enter في بعض الكيبوردات.",
    "en": "Forward slash and backslash.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "/ · \\",
    "where": "الكيبورد الإنجليزي (US)"
   },
   {
    "ar": "Win+Space بيغيّر لغة الكيبورد بين العربي والإنجليزي، وAlt+Shift نفس الوظيفة لو مفعّلة.",
    "en": "Switch keyboard language.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Win+Space (أو Alt+Shift)",
    "where": "ويندوز — أي برنامج"
   },
   {
    "ar": "علامة @ لو الكيبورد عربي: أسهل طريقة تكتبها من لوحة الرموز Win+. أو تحوّل للإنجليزي.",
    "en": "Win+. opens the symbol panel.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Win+.",
    "where": "ويندوز 10 و11 — لوحة الرموز والإيموجي"
   },
   {
    "ar": "Win+V بيفتح تاريخ الحافظة: آخر حاجات نسختها، تختار منها بدل ما تنسخ تاني.",
    "en": "Clipboard history.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Win+V",
    "where": "ويندوز 10 و11 (لازم تفعّله أول مرة)"
   },
   {
    "ar": "Win+Shift+S بيقص جزء من الشاشة كصورة، مفيد تشرح بيه خطأ في برنامج.",
    "en": "Snipping tool screenshot.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Win+Shift+S",
    "where": "ويندوز 10 و11"
   },
   {
    "ar": "Ctrl+Enter في Word بيدخل صفحة جديدة، وفي Outlook بيبعت الرسالة.",
    "en": "Page break in Word / send in Outlook.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+Enter",
    "where": "Word (فاصل صفحة) · Outlook (إرسال)"
   },
   {
    "ar": "Shift+Enter بيعمل سطر جديد جوّا نفس الفقرة من غير ما يبدأ فقرة جديدة.",
    "en": "Line break inside the same paragraph.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Shift+Enter",
    "where": "Word, Outlook"
   },
   {
    "ar": "Enter بيعمل فقرة جديدة كاملة، وده الفرق بينه وبين Shift+Enter.",
    "en": "New paragraph.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Enter",
    "where": "Word, Outlook"
   },
   {
    "ar": "Tab بينقل بين الخانات والحقول، وفي Word بيزحزح أول السطر.",
    "en": "Next field / indent.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Tab",
    "where": "Word, Access, Outlook"
   },
   {
    "ar": "Ctrl+Alt+M في Word بيضيف تعليق على الجزء المحدد.",
    "en": "Insert a comment.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Ctrl+Alt+M",
    "where": "Word — Review > New Comment"
   },
   {
    "ar": "F4 في Word بيكرر آخر أمر عملته، زي التنسيق على كلمة تانية.",
    "en": "Repeat the last action.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "F4",
    "where": "Word (وفي Access بيفتح ورقة الخصائص)"
   },
   {
    "ar": "Alt+F4 بيقفل البرنامج، ولو مش محفوظ بيسألك تحفظ.",
    "en": "Close the program.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Alt+F4",
    "where": "ويندوز — أي برنامج"
   },
   {
    "ar": "F1 بيفتح المساعدة في أي برنامج أوفيس، وممكن تدور فيها على اسم الأمر.",
    "en": "Help.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "F1",
    "where": "Word, Excel, Access, Outlook"
   },
   {
    "ar": "Esc بيقفل القائمة أو يلغي العملية من غير تنفيذ.",
    "en": "Cancel / close the menu.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "keys": "Esc",
    "where": "ويندوز — أي برنامج"
   },
   {
    "ar": "الكتابة باللمس: صوابعك على صف الوسط asdf (الشمال) وjkl; (اليمين)، والفهرسين على f وj.",
    "en": "Home row: a s d f — j k l ; with the index fingers on f and j.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "لو مش لاقي العلامتين على f وj، حسّس عليهم بصوابعك"
   },
   {
    "ar": "الشفت بيبقى على Shift الشمال للحركات اليمين، وعلى Shift اليمين للحروف الشمال، عشان ماتتعبش.",
    "en": "Use the opposite-hand Shift key.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "اتمرن على a, s, q, z بـ Shift اليمين"
   },
   {
    "ar": "السرعة المفيدة للشغل من 30 لـ 40 كلمة في الدقيقة، وبتيجي بالتمرين اليومي مش بالحفظ.",
    "en": "30–40 words per minute is a useful office speed.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "10 دقايق تمرين كل يوم"
   },
   {
    "ar": "ماتكتبش وانت بتبص على الكيبورد: بص على الشاشة، والغلط بيتصلح بعدين.",
    "en": "Do not look at the keyboard while typing.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "غطي صوابعك بورقة لو لازم"
   },
   {
    "ar": "المسافة بعد الفاصلة والنقطة: مسافة واحدة بعد الفاصلة، ومسافتين بعد النقطة في الكتابة القديمة وواحدة في الحديثة.",
    "en": "One space after a comma; one space after a full stop in modern writing.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "في Word: ملف > خيارات > تدقيق لضبط المسافات"
   },
   {
    "ar": "الحروف الكبيرة: أول الجملة، وأسماء الناس، والبلاد، والأيام، والشهور، واللغات، وI دايماً.",
    "en": "Capital letters: sentence start, names, countries, days, months, languages, and always I.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "راجع النص بـ F7 قبل الإرسال"
   },
   {
    "ar": "الاختصارات في الكتابة الرسمية بتتكتب كاملة، والاختصار المسموح بس في الكلام العادي.",
    "en": "Formal writing: write do not, not don't.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "في الإيميل الرسمي: do not, cannot, I am"
   },
   {
    "ar": "المراجعة الأخيرة: اقرا النص بصوت عالي، وبعدين بالعكس كلمة كلمة، هتلاقي الأخطاء اللي عينك عدّتها.",
    "en": "Read it aloud, then read it backwards.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "Ctrl+F للكلمات المتكررة"
   },
   {
    "ar": "التمرين العملي: اكتب فقرة عشر أسطر عن يومك باستخدام 5 اختصارات من اللي فوق على الأقل.",
    "en": "Write ten lines about your day using at least five of these shortcuts.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد للكتابة بالإنجليزي",
    "lesson": "e1",
    "path": "Word > مستند جديد"
   },
   {
    "ar": "قبل ما تبعت أي إيميل إنجليزي: تدقيق إملائي، وبعدين قراءة سريعة للاسم والمرفق.",
    "en": "Spell check, then check the name and the attachment.",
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
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "File > New > Blank database"
   },
   {
    "ar": "الجدول (Table) هو المكان الوحيد اللي البيانات بتتخزن فيه فعلياً. كل حاجة تانية بتقرأ منه.",
    "en": "A table is where the data actually lives.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "الاستعلام (Query) سؤال للبيانات بيرجع نتيجة، ومابيخزنش بيانات بنفسه.",
    "en": "A query asks a question of the data and returns a result set.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "النموذج (Form) شاشة لإدخال البيانات ومراجعتها، بيعرض صف واحد أو أكتر بشكل مريح.",
    "en": "A form is a screen for entering and reviewing records.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "التقرير (Report) ورقة منسقة للطباعة أو التصدير، مش للكتابة فيها.",
    "en": "A report is a formatted page for printing or export.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "الماكرو (Macro) خطوات بتتنفذ بأمر واحد، والوحدة (Module) كود VBA للمهام المعقدة.",
    "en": "A macro runs a series of actions; a module holds VBA code.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "السجل (Record) صف كامل في الجدول، والحقل (Field) عمود فيه.",
    "en": "A record is one row; a field is one column.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "شاشة أكسس: شريط العنوان، الشريط السريع، التبويبات (File, Home, Create, External Data, Database Tools)، ولوحة التنقل.",
    "en": "Ribbon tabs: File, Home, Create, External Data, Database Tools.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "أي قاعدة بيانات مفتوحة > الشريط العلوي"
   },
   {
    "ar": "لوحة التنقل (Navigation Pane) على الشمال فيها كل الكائنات، ومجمعة حسب النوع.",
    "en": "The Navigation Pane lists every object, grouped by type.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "F11 لإظهارها أو إخفائها"
   },
   {
    "ar": "تغيير شكل لوحة التنقل: من السهم الصغير في عنوانها تختار Object Type أو Tables and Related Views.",
    "en": "Change the pane grouping from the drop-down at its top.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "لوحة التنقل > السهم بجانب All Access Objects"
   },
   {
    "ar": "عشان تفتح كائن: دبل كليك عليه في لوحة التنقل، أو كليك يمين > Open.",
    "en": "Double-click an object to open it.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Navigation Pane > double-click"
   },
   {
    "ar": "عشان تعدل تصميم كائن: كليك يمين > Design View، مش Open.",
    "en": "Right-click > Design View to change the design.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Navigation Pane > right-click > Design View"
   },
   {
    "ar": "عشان تعمل قاعدة بيانات جديدة: File > New > Blank database، وتختار الاسم والمكان قبل Create.",
    "en": "File > New > Blank database.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "File > New > Blank database > name > Create"
   },
   {
    "ar": "شريط الحالة تحت بيقولك إنت في أي عرض (Datasheet أو Design)، وعدد السجلات.",
    "en": "The status bar shows the current view and record count.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "أسفل نافذة أكسس"
   },
   {
    "ar": "Access مابيحفظش تلقائياً زي Word: لازم Ctrl+S بعد كل تعديل في التصميم.",
    "en": "Save the design with Ctrl+S; Access does not autosave design changes.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Ctrl+S"
   },
   {
    "ar": "لو حاولت تقفل وفيه تغيير مش محفوظ، بيسألك Save؛ اختار Yes لو عايز تحتفظ بالتعديل.",
    "en": "Access asks to save unsaved design changes on close.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "إغلاق النافذة > Save"
   },
   {
    "ar": "اسم الكائن بيتغير من لوحة التنقل: كليك يمين > Rename، أو F2.",
    "en": "Rename an object from the Navigation Pane.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Navigation Pane > right-click > Rename (F2)"
   },
   {
    "ar": "قبل ما تمسح كائن، شوف مين بيستخدمه: Tools > Object Dependencies في تبويب Database Tools.",
    "en": "Database Tools > Object Dependencies shows what uses an object.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Database Tools > Object Dependencies"
   },
   {
    "ar": "مسح كائن: كليك يمين > Delete، وبيسألك تأكيد، وممكن يتلغي لو الكائن مربوط بعلاقة.",
    "en": "Delete with right-click > Delete; a related object can block it.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Navigation Pane > right-click > Delete"
   },
   {
    "ar": "عشان تنسخ كائن: Ctrl+C وCtrl+V في لوحة التنقل، وبيسألك عن الاسم الجديد.",
    "en": "Copy and paste an object in the Navigation Pane.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Ctrl+C ثم Ctrl+V"
   },
   {
    "ar": "البحث عن كائن بالاسم: صندوق البحث فوق لوحة التنقل.",
    "en": "Type in the search box above the Navigation Pane.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Navigation Pane > Search box"
   },
   {
    "ar": "التبويب Create فيه كل أوامر الإنشاء: Table, Table Design, Query Design, Form, Report, Macro, Module.",
    "en": "The Create tab holds every New Object command.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Create tab"
   },
   {
    "ar": "التبويب External Data للاستيراد والربط والتصدير، ومكانه ثابت في كل الإصدارات الحديثة.",
    "en": "External Data tab: import, link, export.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "External Data tab"
   },
   {
    "ar": "التبويب Database Tools فيه Relationships وCompact and Repair وObject Dependencies.",
    "en": "Database Tools tab: Relationships, Compact and Repair.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Database Tools tab"
   },
   {
    "ar": "زر Tell me (أو Alt+Q) بيدور على أي أمر في البرنامج من غير ما تدور في التبويبات.",
    "en": "Tell me finds any command by name.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Alt+Q"
   },
   {
    "ar": "لو ضغطت Alt مرة واحدة، بيظهر مفاتيح التبويبات (KeyTips) على الشريط، وبعدها حرف التبويب.",
    "en": "Press Alt to show KeyTips on the ribbon.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Alt ثم حرف التبويب"
   },
   {
    "ar": "الملف .accde نسخة مقفولة من التطبيق: بيشتغل ومابيتعدلش تصميمه.",
    "en": ".accde is a locked-down copy for users.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "الملف .accdb بيجمع كل الكائنات، والجداول المترابطة (Linked) بتفضل في ملف تاني.",
    "en": ".accdb holds the objects; linked tables stay in another file.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "عشان تعمل نسخة احتياطية: File > Save As > Save Database As > Back Up Database، وبتحط التاريخ في الاسم.",
    "en": "File > Save As > Back Up Database.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "File > Save As > Back Up Database"
   },
   {
    "ar": "Compact and Repair بيصغّر الملف ويصلح التلف البسيط؛ اعملها بعد مسح كتير من السجلات.",
    "en": "Compact and Repair shrinks and repairs the file.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "File > Info > Compact & Repair Database"
   },
   {
    "ar": "عشان تشتغل على ملف حد تاني: File > Open > Browse، واختار الملف؛ ولو مقفول بيفتح للقراءة بس.",
    "en": "File > Open to work on another database file.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "File > Open > Browse"
   },
   {
    "ar": "خيارات القاعدة: File > Options، وفيها سلوك لوحة التنقل ووضع التحرير والتحقق.",
    "en": "File > Options changes how the database behaves.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "File > Options"
   },
   {
    "ar": "Trust Center بيمنع الماكرو في ملف جاي من نت؛ لو الملف بتاعك، ضيف مكانه في Trusted Locations.",
    "en": "Trust Center controls macros in downloaded files.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "File > Options > Trust Center > Trust Center Settings"
   },
   {
    "ar": "مفتاح قاعدة البيانات (Database Key) بيشفر الملف، وبيتظبط من File > Info > Encrypt with Password.",
    "en": "Encrypt with Password protects the whole file.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "File > Info > Encrypt with Password"
   },
   {
    "ar": "عشان تقسّم القاعدة: Database Tools > Move Data > Access Database، فيبقى فيه ملف بيانات وملف واجهة.",
    "en": "Split a database into data and front end.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Database Tools > Move Data > Access Database"
   },
   {
    "ar": "الكائن اللي بيبدأ بحرف A أو رقم في لوحة التنقل بيترتب قبله في القائمة، فسمّي بالعربي أو الإنجليزي بترتيب مفهوم.",
    "en": "Objects are listed alphabetically; name them so the order makes sense.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "عشان تطبع مخطط العلاقات: Relationships > Database Tools > Relationship Report.",
    "en": "Database Tools > Relationship Report.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Database Tools > Relationships > Relationship Report"
   },
   {
    "ar": "كل الكائنات بتتفتح في نوافذ تاب (Tabbed Documents)، وممكن تخليها نوافذ عائمة من File > Options > Current Database.",
    "en": "Objects open in tabs by default.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "File > Options > Current Database > Document Window Options"
   },
   {
    "ar": "فيه نوعين من الجداول: محلي (في نفس الملف) ومربوط (Linked) بيشاور على جدول في ملف تاني أو سيرفر.",
    "en": "Local tables live in the file; linked tables point elsewhere.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "عشان تحدد نوع الحقل في وضع التصميم: من عمود Data Type، وبتظهر قائمة أنواع جاهزة.",
    "en": "Pick the field type from the Data Type column.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Table Design > Data Type"
   },
   {
    "ar": "Access مابيسمحش بمسافات زيادة في أسماء الحقول لو عايز تستخدمها في تعبيرات؛ استخدم _ بدل المسافة.",
    "en": "Avoid spaces in field names used in expressions.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "البيانات في أكسس بتتحفظ أول ما تسيب السجل (Record)، مش لما تضغط Save.",
    "en": "Record data is saved when you leave the record, not with Save.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "لو غلطت في سجل وانت بتكتب، Esc مرة واحدة بترجع الحقل، ومرتين بترجع السجل كله.",
    "en": "Esc reverts the field; Esc twice reverts the whole record.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "في ورقة البيانات أو النموذج"
   },
   {
    "ar": "مؤشر السجل في ورقة البيانات على الشمال: مثلث صغير معناه السجل الحالي، ونجمة معناها سجل جديد.",
    "en": "The record selector shows the current record or a new one.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "عشان تشوف عدد السجلات: آخر ورقة البيانات فيه مربع Record، أو شريط الحالة.",
    "en": "The record navigation box shows the count.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "أسفل ورقة البيانات > 1 of 120"
   },
   {
    "ar": "عشان تنسخ سجل كامل: حدد السجل من مربع الاختيار على الشمال، Ctrl+C، وبعدها Paste.",
    "en": "Select the row, copy, paste to duplicate a record.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Record selector > Ctrl+C > Ctrl+V"
   },
   {
    "ar": "الفرز في ورقة البيانات: كليك يمين على العمود > Sort A to Z أو Sort Z to A.",
    "en": "Right-click a column to sort it.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Datasheet > right-click column > Sort A to Z"
   },
   {
    "ar": "التصفية في ورقة البيانات: كليك يمين على القيمة > Filter by Selection، أو Filter by Form للشروط المركبة.",
    "en": "Filter by Selection, or Filter by Form for combined conditions.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Home > Sort & Filter > Filter by Selection"
   },
   {
    "ar": "عشان تلغي التصفية: Home > Sort & Filter > Toggle Filter، أو Remove Filter/Sort.",
    "en": "Home > Sort & Filter > Toggle Filter.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Home > Sort & Filter"
   },
   {
    "ar": "عشان تغير عرض العمود: اسحب حد العمود، أو كليك يمين > Field Width.",
    "en": "Drag the column edge or use Field Width.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Datasheet > right-click column > Field Width"
   },
   {
    "ar": "عشان تخفي عمود: كليك يمين > Hide Fields، ولإرجاعه كليك يمين > Unhide Fields.",
    "en": "Hide and unhide columns from the right-click menu.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Datasheet > right-click column > Hide Fields"
   },
   {
    "ar": "تجميد عمود عشان يفضل ظاهر وانت بتسكرول: كليك يمين > Freeze Fields.",
    "en": "Freeze a column so it stays visible.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Datasheet > right-click column > Freeze Fields"
   },
   {
    "ar": "الورقة البياناتية (Datasheet) بتعرض البيانات في صفوف وأعمدة، وده أسرع عرض للإدخال الجماعي.",
    "en": "Datasheet view shows rows and columns for fast entry.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   },
   {
    "ar": "عشان تضيف حقل جديد من ورقة البيانات: كليك يمين على رأس العمود > Insert Field، وبعدين سميه.",
    "en": "Right-click a column header > Insert Field.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Datasheet > right-click header > Insert Field"
   },
   {
    "ar": "إجمالي سريع في ورقة البيانات: Home > Records > Totals، وبعدها تختار Sum أو Count من صف Total تحت.",
    "en": "Home > Records > Totals adds a totals row.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "Home > Records > Totals"
   },
   {
    "ar": "عشان تصدّر الجدول لإكسل: External Data > Export > Excel، وتختار اسم الملف وتحدد Save export steps لو بتكررها.",
    "en": "External Data > Export > Excel.",
    "kind": "step",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1",
    "path": "External Data > Export > Excel"
   },
   {
    "ar": "لو ظهر جدول اسمه Paste Errors أو Import Errors، ده معناه إن فيه صفوف فشلت في الاستيراد ومحتاجة مراجعة.",
    "en": "A Paste Errors or Import Errors table holds rows that failed.",
    "kind": "def",
    "topic": "قاعدة البيانات وكائناتها",
    "lesson": "a1"
   }
  ],
  "tables": [
   {
    "ar": "عشان تعمل جدول جديد: Create > Table، بيفتح ورقة بيانات فاضية باسم Table1، وبعدين Ctrl+S وتسميه.",
    "en": "Create > Table opens an empty datasheet named Table1.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Create > Table > Ctrl+S > اسم الجدول"
   },
   {
    "ar": "عشان تحدد أنواع الحقول من الأول: Create > Table Design، بتكتب اسم الحقل وتختار نوعه قبل أي بيانات.",
    "en": "Create > Table Design sets the fields before any data.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Create > Table Design"
   },
   {
    "ar": "في وضع التصميم: عمود Field Name للاسم، وعمود Data Type للنوع، وعمود Description لشرح يظهر في شريط الحالة.",
    "en": "Design view columns: Field Name, Data Type, Description.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Table Design > الأعمدة الثلاثة"
   },
   {
    "ar": "خصائص الحقل بتتظبط في اللوحة اللي تحت (Field Properties)، وبتختلف حسب النوع المختار.",
    "en": "Field properties appear in the lower pane.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Table Design > Field Properties (تحت)"
   },
   {
    "ar": "عشان تضيف حقل في النص: علم على الصف > Design tab > Insert Rows.",
    "en": "Insert Rows adds a field above the selected row.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Table Design > Design > Insert Rows"
   },
   {
    "ar": "عشان تمسح حقل: علم على الصف > Design > Delete Rows، وبيسألك تأكيد لأن البيانات بتتمسح معاه.",
    "en": "Delete Rows removes the field and its data.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Table Design > Design > Delete Rows"
   },
   {
    "ar": "عشان ترتب الحقول: حدد الصف واسحبه من مربع الاختيار على الشمال لفوق أو تحت.",
    "en": "Drag a row by its selector to reorder fields.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Table Design > سحب صف الحقل"
   },
   {
    "ar": "Short Text للنص لحد 255 حرف: أسماء، أرقام تليفون، أكواد.",
    "en": "Short Text: up to 255 characters.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Short Text"
   },
   {
    "ar": "Long Text للنص الطويل: ملاحظات، وصف، عنوان طويل — أكتر من 255 حرف.",
    "en": "Long Text: longer than 255 characters.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Long Text"
   },
   {
    "ar": "Number للأرقام اللي هتتحسب: كميات، أعمار، درجات. مش لأرقام التليفون.",
    "en": "Number: numeric values you calculate with.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Number"
   },
   {
    "ar": "Currency للفلوس: بياخد 4 أرقام عشرية وبيمنع أخطاء التقريب في الحسابات المالية.",
    "en": "Currency: money with 4 decimals and no rounding drift.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Currency"
   },
   {
    "ar": "Date/Time للتواريخ والأوقات، وبيدعم الحساب بين تاريخين.",
    "en": "Date/Time: dates and times.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Date/Time"
   },
   {
    "ar": "Yes/No للحاجة اللي ليها قيمتين بس: حاضر/غايب، مدفوع/مش مدفوع.",
    "en": "Yes/No: two states only.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Yes/No"
   },
   {
    "ar": "AutoNumber رقم بيتولد تلقائياً ومابيتكررش، وبيستخدم غالباً كمفتاح أساسي.",
    "en": "AutoNumber: a unique number generated automatically.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > AutoNumber"
   },
   {
    "ar": "Attachment لتخزين ملفات جوّا السجل نفسه: صور، PDF، مستندات، وأكتر من ملف في نفس الحقل.",
    "en": "Attachment: store files inside the record.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Attachment"
   },
   {
    "ar": "Hyperlink لتخزين عنوان موقع أو إيميل كرابط بيفتح بالضغط عليه.",
    "en": "Hyperlink: a clickable address.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Hyperlink"
   },
   {
    "ar": "Calculated حقل بيحسب نفسه من حقول تانية بنفس الجدول، زي الإجمالي = السعر × الكمية.",
    "en": "Calculated: a field computed from other fields.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Calculated"
   },
   {
    "ar": "Lookup Wizard بيخلي الحقل يختار من قائمة، وبيعمل علاقة بجدول تاني في نفس الوقت.",
    "en": "Lookup Wizard makes the field pick from a list.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Lookup Wizard"
   },
   {
    "ar": "OLE Object قديم لتخزين صور ومستندات، والأنسب دلوقتي Attachment.",
    "en": "OLE Object is the older way; use Attachment.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > OLE Object"
   },
   {
    "ar": "حجم حقل الرقم بيتحدد من Field Size: Byte، Integer، Long Integer، Single، Double، Decimal.",
    "en": "Field Size decides the range of a Number field.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Field Size"
   },
   {
    "ar": "Byte من 0 لـ 255، وInteger من -32,768 لـ 32,767، وLong Integer لحد حوالي 2.1 مليار.",
    "en": "Byte 0-255 · Integer ±32,767 · Long Integer ±2.1 billion.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "لو الرقم أكبر من الحد، Access بيرفض الإدخال وبيقولك القيمة خارج النطاق؛ كبّر Field Size لـ Long Integer أو Double.",
    "en": "A value outside the field size is rejected.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Field Size > Long Integer"
   },
   {
    "ar": "حقل النص: Field Size بيحدد أقصى عدد حروف؛ خليه مناسب مش 255 على طول.",
    "en": "Short Text Field Size caps the characters stored.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Field Size (Short Text)"
   },
   {
    "ar": "تنسيق التاريخ: Format = Short Date يعرض 5/12/2026، أو تختار Long Date.",
    "en": "Format controls how a date displays.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Format > Short Date"
   },
   {
    "ar": "تنسيق مخصص للتاريخ: yyyy-mm-dd بيرتب صح وبيوافق المعايير الدولية.",
    "en": "Custom date format: yyyy-mm-dd.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Format > yyyy-mm-dd"
   },
   {
    "ar": "تنسيق الفلوس: Format = Currency، وDecimal Places = 2.",
    "en": "Currency format with two decimals.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Format > Currency"
   },
   {
    "ar": "تنسيق النسبة: Format = Percent، وبتحط الرقم 0.15 فيظهر 15%.",
    "en": "Percent format shows 0.15 as 15%.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Format > Percent"
   },
   {
    "ar": "تنسيق رقم بمنزلتين: Format = Fixed وDecimal Places = 2.",
    "en": "Fixed format with two decimals.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Format > Fixed"
   },
   {
    "ar": "Input Mask بتفرض شكل الإدخال، زي 00000 لخمس أرقام بس.",
    "en": "An input mask forces a pattern.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Input Mask"
   },
   {
    "ar": "عشان تعمل قناع إدخال جاهز: اضغط النقط الثلاثة جنب Input Mask واختار من المعالج.",
    "en": "The Input Mask Wizard offers ready patterns.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Input Mask > ..."
   },
   {
    "ar": "رموز قناع الإدخال: 0 رقم لازم، 9 رقم اختياري، L حرف لازم، ? حرف اختياري، > يحول لحروف كبيرة.",
    "en": "Mask symbols: 0 required digit, 9 optional digit, L required letter, > uppercase.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "Caption بيغير الاسم اللي بيظهر في النماذج والتقارير من غير ما تغير اسم الحقل نفسه.",
    "en": "Caption changes the label shown, not the field name.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Caption"
   },
   {
    "ar": "Default Value بيحط قيمة جاهزة في السجل الجديد، زي =\"Cairo\" أو =Date().",
    "en": "Default Value fills a new record.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Default Value"
   },
   {
    "ar": "Validation Rule بيحدد الشروط المقبولة، زي >0 أو <=100.",
    "en": "Validation Rule restricts accepted values.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Field Properties > Validation Rule"
   },
   {
    "ar": "Validation Text هي الرسالة اللي بتظهر للمستخدم لما يخالف القاعدة، فاكتبها بالعربي المفهوم.",
    "en": "Validation Text is the message the user sees.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Field Properties > Validation Text"
   },
   {
    "ar": "قاعدة نطاق: >=0 And <=100 بتقبل من صفر لمية بس.",
    "en": "Range rule: >=0 And <=100.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Validation Rule"
   },
   {
    "ar": "قاعدة نص: Like \"A*\" بتقبل اللي بيبدأ بحرف A.",
    "en": "Text rule: Like \"A*\".",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3"
   },
   {
    "ar": "قاعدة اختيار: In(\"مدفوع\";\"غير مدفوع\") بتقبل القيمتين دول بس.",
    "en": "In(\"Paid\";\"Unpaid\") limits the choices.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3"
   },
   {
    "ar": "قاعدة تاريخ: <=Date() بتمنع أي تاريخ في المستقبل.",
    "en": "<=Date() blocks future dates.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Validation Rule"
   },
   {
    "ar": "لو الحقل مسموح يكون فاضي: Is Null Or >0.",
    "en": "Allow empty: Is Null Or >0.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3"
   },
   {
    "ar": "Required = Yes بيمنع حفظ السجل من غير قيمة في الحقل.",
    "en": "Required = Yes forbids an empty field.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Field Properties > Required"
   },
   {
    "ar": "Allow Zero Length بيسمح بسلسلة فاضية \"\" في حقل النص، وده مختلف عن Null.",
    "en": "Allow Zero Length allows an empty string, which is not Null.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Field Properties > Allow Zero Length"
   },
   {
    "ar": "Indexed = Yes (Duplicates OK) بيسرّع البحث والفرز، وYes (No Duplicates) بيمنع التكرار.",
    "en": "Indexed speeds search; No Duplicates blocks repeats.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Field Properties > Indexed"
   },
   {
    "ar": "المفتاح الأساسي: علم على الحقل > Design tab > Primary Key، وبتظهر علامة مفتاح جنبه.",
    "en": "Design > Primary Key marks the key field.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Table Design > Design > Primary Key"
   },
   {
    "ar": "المفتاح الأساسي بيمنع التكرار وبيعرف كل سجل بشكل وحيد، ومابيقبلش Null.",
    "en": "The primary key is unique and never Null.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3"
   },
   {
    "ar": "مفتاح مركب من أكتر من حقل: علم على الصفين بـ Ctrl وبعدها Primary Key.",
    "en": "Ctrl+click rows, then Primary Key, for a composite key.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Table Design > Design > Primary Key"
   },
   {
    "ar": "لو الجدول فيه بيانات مكررة، Access بيرفض تحويل الحقل لمفتاح أساسي ويقولك يعمل Compact and Repair الأول.",
    "en": "Duplicates block setting a primary key; compact first.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "File > Info > Compact & Repair Database"
   },
   {
    "ar": "AutoNumber أسهل مفتاح أساسي: بياخد رقم جديد لكل سجل لوحده.",
    "en": "AutoNumber is the simplest primary key.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Data Type > AutoNumber"
   },
   {
    "ar": "الفهرس (Index) جدول مساعد بيرتب القيم، فالبحث بيبقى أسرع في الجداول الكبيرة.",
    "en": "An index speeds up searching large tables.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3"
   },
   {
    "ar": "عشان تشوف الفهارس: Design tab > Indexes، وبتظهر كل الفهارس وأسماؤها.",
    "en": "Design > Indexes lists the indexes.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3",
    "path": "Table Design > Design > Indexes"
   },
   {
    "ar": "العلاقة بين جدولين بتحتاج عمود مشترك، والمفتاح الأجنبي (Foreign Key) هو العمود اللي بيشاور على المفتاح الأساسي في الجدول التاني.",
    "en": "A foreign key points at the other table's primary key.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3"
   },
   {
    "ar": "لو الجدول كبير جداً في الحقول، قسّمه: بيانات الطالب في جدول، وبيانات الاتصال في جدول تاني مرتبط بيه.",
    "en": "Split very wide tables into related ones.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a3"
   },
   {
    "ar": "عشان تحول جدول موجود لتصميم: كليك يمين على الجدول > Design View.",
    "en": "Right-click the table > Design View.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Navigation Pane > right-click table > Design View"
   },
   {
    "ar": "لو غيرت نوع الحقل، Access بيحذرك إن البيانات ممكن تتفقد؛ خد نسخة احتياطية قبل التغيير في جدول فيه بيانات حقيقية.",
    "en": "Changing a field type can lose data; back up first.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "File > Save As > Back Up Database"
   },
   {
    "ar": "عشان تنسخ هيكل جدول من غير بيانات: Ctrl+C على الجدول، Ctrl+V، واختار Structure Only.",
    "en": "Paste Table As > Structure Only.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Ctrl+C > Ctrl+V > Structure Only"
   },
   {
    "ar": "Paste Table As فيه تلات اختيارات: الهيكل بس، الهيكل والبيانات، أو الإضافة لجدول موجود.",
    "en": "Paste Table As: structure, structure and data, or append.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "خصائص الجدول نفسه (مش الحقل): Design tab > Property Sheet، وفيها Validation Rule على مستوى الجدول وOrder By.",
    "en": "Table properties hold a table-level validation rule.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Table Design > Property Sheet (F4)"
   },
   {
    "ar": "حقل Attachment: في ورقة البيانات بتبان خانة فيها عدد الملفات، ودبل كليك بتفتح نافذة الإضافة.",
    "en": "Double-click an Attachment field to add files.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Datasheet > Attachment field > double-click"
   },
   {
    "ar": "حقل Yes/No بيظهر مربع اختيار، وتقدر تغير شكله من Display Control لـ Text Box أو Combo Box.",
    "en": "Display Control changes how Yes/No looks.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Lookup > Display Control"
   },
   {
    "ar": "حقل Calculated: اختار Calculated، وبعدها اكتب التعبير في Expression، زي [Price]*[Qty].",
    "en": "Calculated field: set the Expression property.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Data Type > Calculated > Expression"
   },
   {
    "ar": "Expression Builder بيساعدك تختار الحقول والدوال بدل ما تكتبها، وبيتفتح من زر ... جنب Expression.",
    "en": "Expression Builder helps you write expressions.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Expression > ... (Expression Builder)"
   },
   {
    "ar": "لو هتحسب في الاستعلام بدل الجدول، الحساب بيبقى وقت التشغيل ومابيتخزنش — وده أفضل لو الأرقام بتتغير.",
    "en": "Calculating in a query avoids stored results.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "أسماء الحقول: بلاش مسافات وبلاش كلمات محجوزة زي Date أو Name أو Value.",
    "en": "Avoid spaces and reserved words in field names.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "لو لازم مسافة، استخدم [الاسم بين أقواس مربعة] في التعبيرات.",
    "en": "Wrap names with spaces in square brackets in expressions.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "عشان تدوّر وتستبدل في البيانات: Ctrl+H، وبتقدر تستبدل في الحقل الحالي أو في الجدول كله.",
    "en": "Ctrl+H opens Find and Replace.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Home > Find > Replace"
   },
   {
    "ar": "عشان تعمل جدول من قالب جاهز: Create > Table Templates، وفيه Comments وContacts وIssues وTasks.",
    "en": "Create > Table Templates offers ready tables.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Create > Table Templates"
   },
   {
    "ar": "عشان تستورد جدول من إكسل: External Data > New Data Source > From File > Excel، وتحدد الورقة والصف الأول كعناوين.",
    "en": "External Data > From File > Excel imports a sheet.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "External Data > New Data Source > From File > Excel"
   },
   {
    "ar": "في معالج الاستيراد: First Row Contains Column Headings بيخلي الصف الأول أسماء حقول.",
    "en": "Tick First Row Contains Column Headings when the sheet has headers.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "الاستيراد بيعمل نسخة من البيانات؛ لو عايز البيانات تفضل مربوطة بالملف الأصلي اختار Link بدل Import.",
    "en": "Import copies the data; Link keeps it live.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "External Data > Link to the data source"
   },
   {
    "ar": "عشان تعمل جدول من نص CSV: External Data > From File > Text File، واختار Delimited وحدد الفاصل (Comma).",
    "en": "Import a text file with Delimited and Comma.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "External Data > From File > Text File"
   },
   {
    "ar": "بعد الاستيراد راجع الأنواع: أكسس بيخمن، وممكن يحول رقم التليفون لرقم فيضيع الصفر الأول.",
    "en": "Check field types after import; leading zeros are easily lost.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "خلي أرقام التليفون Short Text دايماً، عشان الصفر الأول والمقدمة الدولية ميتحولوش لرقم.",
    "en": "Store phone numbers as Short Text.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "عشان ترتب بيانات في الجدول نفسه بشكل ثابت: Property Sheet > Order By، وده بيحدد ترتيب الفتح.",
    "en": "Table Order By sets the default sort.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Table Design > Property Sheet > Order By"
   },
   {
    "ar": "عشان تعرض عمود بمقاس ثابت: ورقة البيانات > كليك يمين على العمود > Field Width، واكتب الرقم.",
    "en": "Field Width sets a fixed column width.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Datasheet > right-click > Field Width"
   },
   {
    "ar": "لون وحجم الخط في ورقة البيانات: Home > Text Formatting.",
    "en": "Home > Text Formatting changes the datasheet font.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Home > Text Formatting"
   },
   {
    "ar": "عشان تنسخ البيانات لبرنامج تاني: حدد الصفوف > Ctrl+C، وبعدها الصق في إكسل.",
    "en": "Select rows, copy, paste into Excel.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Datasheet > Ctrl+C"
   },
   {
    "ar": "قبل ما تسلم قاعدة بيانات: Compact and Repair، وبعدها نسخة احتياطية باسم فيه التاريخ.",
    "en": "Compact, then back up with the date in the name.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "File > Info > Compact & Repair Database"
   },
   {
    "ar": "عشان تمسح سجلات كلها مرة واحدة: حدد السجلات > Delete، أو استخدم استعلام حذف لو الشرط معقد.",
    "en": "Select and Delete, or use a delete query for a condition.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Datasheet > تحديد السجلات > Delete"
   },
   {
    "ar": "الجدول اللي فيه مفتاح أساسي AutoNumber أسهل في الربط، لأن الرقم مابيتغيرش لو الاسم اتغير.",
    "en": "An AutoNumber key is stable when names change.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "عشان تعمل حقل بيحسب العمر من تاريخ الميلاد: DateDiff(\"yyyy\";[BirthDate];Date()).",
    "en": "Age: DateDiff(\"yyyy\";[BirthDate];Date()).",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Calculated > Expression"
   },
   {
    "ar": "لو حقل Calculated بيعتمد على حقل تاني، الحقل التاني لازم يكون موجود في نفس الجدول.",
    "en": "A calculated field can only use fields in the same table.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "حقل Attachment بيزود حجم الملف بسرعة؛ لو الملفات كبيرة، خزّن مسارها (Hyperlink أو Short Text) بدل الملف نفسه.",
    "en": "Attachments grow the file fast; store a path instead for big files.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "قبل ما توزع القاعدة، شيل السجلات التجريبية بس ماتشيلش الجداول اللي عليها علاقات.",
    "en": "Remove test records, not related tables, before delivery.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "لو ظهرت رسالة إن الحقل مطلوب، معناها Required = Yes ومفيش قيمة؛ املأ الحقل أو غيّر الخاصية.",
    "en": "A required-field message means Required = Yes and the value is empty.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Required"
   },
   {
    "ar": "لو ظهرت رسالة إن القيمة مش مسموحة، معناها Validation Rule؛ اقرا Validation Text وعدّل الإدخال.",
    "en": "An invalid-value message comes from the Validation Rule.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Validation Rule"
   },
   {
    "ar": "حقل التاريخ بيقبل اليوم بس لو الإدخال مطابق لإعدادات التاريخ في ويندوز؛ Ctrl+; بيحط تاريخ النهاردة بالشكل الصح.",
    "en": "Ctrl+; inserts today's date in the right format.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Datasheet > Ctrl+;"
   },
   {
    "ar": "عشان تضيف حقل بسرعة في ورقة البيانات: اضغط على رأس العمود الأخير باسم Add New Field واكتب الاسم.",
    "en": "Click Add New Field at the end of the datasheet.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Datasheet > Add New Field"
   },
   {
    "ar": "لو الجدول مش بيسمح بالإضافة، ممكن يكون فاضي من غير مفتاح أساسي؛ ضيف AutoNumber وبعدها الإدخال هيمشي.",
    "en": "A table without a primary key can refuse new rows; add AutoNumber.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Table Design > Primary Key"
   },
   {
    "ar": "جدول الحضور محتاج: رقم الطالب، التاريخ، الحالة (حاضر/غايب)، والملاحظات؛ وكلهم أنواعهم مختلفة.",
    "en": "An attendance table needs student id, date, status, notes.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "الحقل اللي بيتكرر فيه نفس القيمة كتير (زي اسم المادة) أحسن يتحول جدول لوحده ويرتبط برقم.",
    "en": "A repeated text value belongs in its own table with an id.",
    "kind": "def",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "قبل ما تصمم جدول، اكتب الحقول على ورق وقسّمها: بيانات ثابتة عن الطالب، وبيانات متغيرة عن الحضور.",
    "en": "Plan fields on paper: fixed student data vs changing attendance data.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "عشان تغير اسم الجدول: كليك يمين في لوحة التنقل > Rename، وبيسألك يحدّث الأسماء في الكائنات المرتبطة.",
    "en": "Renaming a table offers to update related objects.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Navigation Pane > right-click > Rename"
   },
   {
    "ar": "لو رفضت تحديث الأسماء وقت التغيير، العلاقات والاستعلامات هتتكسر؛ اختار Yes.",
    "en": "Choose Yes when Access offers to update related names.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "جدول بلا مفتاح أساسي بيسمح بصفوف متكررة تماماً، وده بيصعّب الحذف والتعديل.",
    "en": "Without a key, identical duplicate rows are allowed.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "عشان تشوف حجم البيانات: Home > Records > Totals بيعرض عدد السجلات، أو استعلام Count.",
    "en": "The totals row shows the record count.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Home > Records > Totals"
   },
   {
    "ar": "حقل النص الطويل (Long Text) بيقبل أكتر من 255 حرف، وبيفتح نافذة Zoom بـ Shift+F2 للكتابة المريحة.",
    "en": "Shift+F2 zooms a Long Text field.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Long Text field > Shift+F2"
   },
   {
    "ar": "عشان تعمل حقل بيجمع اسمين: [FirstName] & \" \" & [LastName].",
    "en": "Concatenate: [FirstName] & \" \" & [LastName].",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Calculated > Expression"
   },
   {
    "ar": "علامة & بتوصل النصوص وبتتعامل مع Null كأنها فاضي، و+ ممكن ترجع Null لو فيه Null.",
    "en": "& treats Null as empty; + can return Null.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   },
   {
    "ar": "عشان تخلي الحقل بياخد أول حرف كبير بس: Format = > (علامة أكبر من).",
    "en": "Format > capitalises the entry.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2",
    "path": "Field Properties > Format"
   },
   {
    "ar": "لو عايز الحقل يظهر بالعربي والإنجليزي حسب اللغة، الأنسب تخزين القيمة مرة واحدة وعرضها بـ Caption واضح.",
    "en": "Store one value; use Caption for the label.",
    "kind": "step",
    "topic": "الجداول وأنواع الحقول وخصائصها",
    "lesson": "a2"
   }
  ],
  "relationships": [
   {
    "ar": "عشان تفتح نافذة العلاقات: Database Tools > Relationships، وبتظهر كل العلاقات المحفوظة.",
    "en": "Database Tools > Relationships.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Database Tools > Relationships"
   },
   {
    "ar": "لو النافذة فاضية أو ناقصها جداول: Design tab > Add Tables واختار الجداول اللي هتترابط.",
    "en": "Design > Add Tables puts the tables in the window.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > Design > Add Tables"
   },
   {
    "ar": "عشان تعمل علاقة: اسحب حقل المفتاح الأساسي من الجدول الأول وحطه على حقل المفتاح الأجنبي في الجدول التاني.",
    "en": "Drag the primary key onto the foreign key.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > سحب الحقل"
   },
   {
    "ar": "نافذة Edit Relationships بتظهر بعد السحب، وفيها بتأكد الجدولين والحقلين قبل ما تضغط Create.",
    "en": "Edit Relationships confirms both fields.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Edit Relationships > Create"
   },
   {
    "ar": "علاقة واحد لمتعدد (One-to-Many) هي الأشهر: طالب واحد ليه كذا سجل حضور.",
    "en": "One-to-many: one student, many attendance rows.",
    "kind": "def",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > علامة 1 وعلامة ∞"
   },
   {
    "ar": "علاقة واحد لواحد نادرة، وبتحتاج المفتاحين فريدين، زي بيانات الطالب وبياناته الطبية.",
    "en": "One-to-one needs both keys unique.",
    "kind": "def",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "علاقة متعدد لمتعدد بتحتاج جدول وسيط فيه مفتاحين أجنبيين، زي تسجيل طالب في دورة.",
    "en": "Many-to-many uses a junction table with two foreign keys.",
    "kind": "def",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "مفتاح جدول الوسيط مركب من العمودين مع بعض، وده بيمنع تسجيل نفس الطالب في نفس الدورة مرتين.",
    "en": "A composite key stops duplicate links.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Table Design > تحديد الصفين > Primary Key"
   },
   {
    "ar": "عشان تفعّل التكامل المرجعي: علّم على Enforce Referential Integrity في نافذة Edit Relationships.",
    "en": "Tick Enforce Referential Integrity.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Edit Relationships > Enforce Referential Integrity"
   },
   {
    "ar": "التكامل المرجعي معناه إن الابن مايتضافش إلا لو الأب موجود، والأب مايتمسحش وله أبناء.",
    "en": "Referential integrity blocks orphan records.",
    "kind": "def",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "Cascade Update Related Fields بيحدّث المفتاح الأجنبي لو المفتاح الأساسي اتغير، ومهم لو المفتاح نص.",
    "en": "Cascade Update follows a key change.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Edit Relationships > Cascade Update Related Fields"
   },
   {
    "ar": "Cascade Delete Related Records بيمسح الأبناء مع الأب — خطير، استخدمه بس لو ده المطلوب فعلاً.",
    "en": "Cascade Delete removes children with the parent.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Edit Relationships > Cascade Delete Related Records"
   },
   {
    "ar": "لو التكامل مفعّل وحاولت تمسح أب عنده أبناء، Access بيرفض الحذف ويوضح إن فيه سجلات مرتبطة.",
    "en": "Access refuses to delete a parent with children.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "عشان تعرف الأبناء اللي بيمنعوا الحذف: اعمل فلتر على المفتاح الأجنبي في الجدول الابن.",
    "en": "Filter the child table on the foreign key.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "الجدول الابن > Filter by Selection"
   },
   {
    "ar": "عشان تعدل علاقة موجودة: دبل كليك على خط العلاقة وبيفتح Edit Relationships.",
    "en": "Double-click the line to edit the relationship.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > double-click الخط"
   },
   {
    "ar": "عشان تمسح علاقة: علم على الخط > Delete، والبيانات مابتتمسحش، العلاقة بس بتتشال.",
    "en": "Delete removes the relationship only.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > Delete"
   },
   {
    "ar": "زر Join Type في Edit Relationships بيحدد نوع الربط الافتراضي للاستعلامات الجديدة.",
    "en": "Join Type sets the default join.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Edit Relationships > Join Type"
   },
   {
    "ar": "عشان ترتب الشكل: Design > Clear Layout، والترتيب مابيأثرش على البيانات.",
    "en": "Clear Layout only tidies the picture.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > Design > Clear Layout"
   },
   {
    "ar": "عشان تطبع المخطط: Design > Relationship Report، وبيتحفظ كتقرير في لوحة التنقل.",
    "en": "Relationship Report saves a printable report.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > Design > Relationship Report"
   },
   {
    "ar": "قبل أي تعديل في العلاقات على قاعدة فيها بيانات، خد نسخة احتياطية.",
    "en": "Back up before changing relationships.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "File > Save As > Back Up Database"
   },
   {
    "ar": "لو المفتاح الأجنبي نص، لازم نفس النوع ونفس الحجم بالظبط في الجدولين، وإلا العلاقة مش بتتعمل.",
    "en": "Both key fields must share type and size.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "العلاقة بتظهر بعلامة 1 جنب المفتاح الأساسي وعلامة ∞ جنب المفتاح الأجنبي.",
    "en": "The 1 and ∞ marks show the sides.",
    "kind": "def",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "حقل المفتاح الأجنبي يفضل Indexed = Yes (Duplicates OK) عشان البحث يبقى أسرع.",
    "en": "Index the foreign key.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Table Design > Indexed"
   },
   {
    "ar": "لو ضفت جدول مش ظاهر في العلاقات: Add Tables، وبعدها اسحب الحقل من جديد.",
    "en": "Add Tables brings a missing table in.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > Design > Add Tables"
   },
   {
    "ar": "Subdatasheet بيوريك سجلات الابن جوّا الجدول الأب: اضغط + جنب السجل.",
    "en": "The + sign expands child rows.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Datasheet > + جنب السجل"
   },
   {
    "ar": "لو + مش موجود، بيتظبط من Table Design > Property Sheet > Subdatasheet Name.",
    "en": "Subdatasheet Name sets the expansion.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Table Design > Property Sheet"
   },
   {
    "ar": "حقل Lookup بيخزن الرقم ويعرض الاسم، وده بيقلل أخطاء الإدخال في المفتاح الأجنبي.",
    "en": "A lookup field stores the id and shows the name.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Data Type > Lookup Wizard"
   },
   {
    "ar": "لو شلت جدول مرتبط، علاقاته بتتشال معاه، والجداول التانية بتفضل زي ما هي.",
    "en": "Deleting a table drops its relationships.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "استيراد جدول من قاعدة تانية: External Data > New Data Source > From Database > Access، واختار Import أو Link.",
    "en": "Import or link from another Access file.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "External Data > New Data Source > From Database"
   },
   {
    "ar": "لو ربطت جداول، البيانات بتفضل في الملف الأصلي وأكسس بيقرأ منها.",
    "en": "Linked tables keep data in the source.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "عشان تغير مكان الملف المربوط: External Data > Linked Table Manager.",
    "en": "Linked Table Manager re-points the links.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "External Data > Linked Table Manager"
   },
   {
    "ar": "تقسيم القاعدة: Database Tools > Move Data > Access Database، فيبقى فيه ملف بيانات وملف واجهة.",
    "en": "Split into data file and front end.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Database Tools > Move Data > Access Database"
   },
   {
    "ar": "في القاعدة المقسمة، كل مستخدم عنده نسخة واجهة، والبيانات واحدة على السيرفر.",
    "en": "Front end per user, one shared data file.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "قبل الاستيراد من إكسل: صف عناوين واحد، من غير خلايا مدمجة، ومن غير صفوف فاضية.",
    "en": "Clean the sheet before importing.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "معالج الاستيراد يقدر يضيف AutoNumber كمفتاح أساسي لو الجدول المستورد مالوش مفتاح.",
    "en": "The wizard can add an AutoNumber key.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "لو صفوف فشلت في الاستيراد، Access بيعمل جدول Import Errors؛ افتحه واعرف سبب كل صف.",
    "en": "Failed rows land in Import Errors.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Navigation Pane > Import Errors"
   },
   {
    "ar": "بعد الاستيراد، راجع العلاقات: الجداول المستوردة مابتجيبش علاقاتها معاها.",
    "en": "Imported tables arrive without relationships.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "لتحديث شهري من إكسل: استخدم Append Query بدل المسح والاستيراد من الأول.",
    "en": "Append for monthly refreshes.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "External Data > Excel > Append a copy of the records"
   },
   {
    "ar": "عشان تلاقي سجلات يتيمة: Create > Query Wizard > Find Unmatched Query Wizard.",
    "en": "Find Unmatched Query Wizard finds orphans.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Create > Query Wizard"
   },
   {
    "ar": "عشان تلاقي المكرر: Create > Query Wizard > Find Duplicates Query Wizard.",
    "en": "Find Duplicates Query Wizard lists repeats.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Create > Query Wizard"
   },
   {
    "ar": "قبل حذف سجلات مرتبطة، اعمل استعلام Count على المفتاح الأجنبي وشوف عدد الأبناء لكل أب.",
    "en": "Count children per parent before deleting.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Create > Query Design > Totals > Count"
   },
   {
    "ar": "خلي أسماء المفاتيح واحدة في الجدولين: StudentID في الاتنين، مش ID وStudentNo.",
    "en": "Use one key name in both tables.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "لو المفتاح الأساسي نص، لازم يكون قصير وثابت، لأن تغييره بيمس كل الأبناء.",
    "en": "Text keys must be short and stable.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "العلاقة لوحدها مابتمنعش تكرار السجل الابن؛ المنع بمفتاح مركب أو فهرس No Duplicates.",
    "en": "A relationship does not stop duplicate child rows.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "عشان تشوف كل العلاقات المحفوظة: Design > All Relationships.",
    "en": "All Relationships shows every saved link.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > Design > All Relationships"
   },
   {
    "ar": "عشان تخفي جدول من الشكل من غير مسح العلاقة: كليك يمين > Hide Table.",
    "en": "Hide Table only hides the box.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Relationships > right-click > Hide Table"
   },
   {
    "ar": "الاستعلام ممكن يربط جدولين من غير علاقة محفوظة، لكن العلاقة هي اللي بتحمي البيانات من الغلط.",
    "en": "Queries can join without a saved relationship; the relationship protects the data.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "قبل التسليم افتح Relationships وتأكد إن كل خط واصل حقلين صح ومفيش خطوط مقطوعة.",
    "en": "Check every line before delivery.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Database Tools > Relationships"
   },
   {
    "ar": "رسالة \"a related record is required\" معناها إنك بتحاول تضيف ابن من غير أب موجود.",
    "en": "That error means the parent record is missing.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "رسالة \"cannot be deleted because related records exist\" معناها إن التكامل المرجعي شغال صح.",
    "en": "That message means referential integrity is doing its job.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "جرّب العلاقة بنفسك: ضيف طالب، ضيفله حضور، وحاول تمسح الطالب وشوف الرسالة.",
    "en": "Test: student, attendance, then delete the student.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "العلاقات مابينفعش بين ملفين مختلفين؛ لو محتاجها، وحّد الجداول في قاعدة واحدة.",
    "en": "Relationships only work inside one file.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "عشان تنقل القاعدة: اقفل الملف الأول وبعدها انسخه، لأن النسخ وقت الفتح ممكن يتلفه.",
    "en": "Close the file before copying it.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   },
   {
    "ar": "في مشروع المركز: Students وAttendance بعلاقة واحد لمتعدد على StudentID، وبعدها استعلام بيجمعهم للتأكد.",
    "en": "Students 1-to-many Attendance on StudentID.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Database Tools > Relationships"
   },
   {
    "ar": "لو السجل الابن لازم يكون له أب دايماً، خلي المفتاح الأجنبي Required = Yes.",
    "en": "Required = Yes forces a parent.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8",
    "path": "Field Properties > Required"
   },
   {
    "ar": "لو حقل المفتاح الأجنبي بيسمح Null، السجل ممكن يتضاف من غير ربط، وده مصدر بيانات يتيمة.",
    "en": "A nullable foreign key allows orphans.",
    "kind": "step",
    "topic": "العلاقات والتكامل المرجعي",
    "lesson": "a8"
   }
  ],
  "queries": [
   {
    "ar": "عشان تبدأ استعلام: Create > Query Design، وبيفتح Show Table لاختيار الجداول.",
    "en": "Create > Query Design.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Create > Query Design"
   },
   {
    "ar": "اختار الجدول واضغط Add وبعدها Close؛ الجدول بيظهر فوق وشبكة المعايير تحت.",
    "en": "Add the table, then Close.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Query Design > Add > Close"
   },
   {
    "ar": "عشان تضيف جدول بعد ما بدأت: Design tab > Add Tables.",
    "en": "Design > Add Tables.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Query Design > Design > Add Tables"
   },
   {
    "ar": "شبكة التصميم فيها: Field وTable وSort وShow وCriteria وor.",
    "en": "Grid columns: Field, Table, Sort, Show, Criteria, or.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "عشان تضيف حقل: دبل كليك عليه في الجدول اللي فوق، أو اختاره من قائمة Field.",
    "en": "Double-click a field to add it.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "علامة * بتجيب كل الحقول من غير ما تحدد كل واحد.",
    "en": "The * brings every field.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "عشان تشغّل الاستعلام: Design tab > Run (علامة !)، أو View > Datasheet View.",
    "en": "Design > Run (!).",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Design > Run"
   },
   {
    "ar": "احفظ بـ Ctrl+S وسمّي الاستعلام باسم واضح زي qryAttendanceToday.",
    "en": "Ctrl+S and a clear name.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Ctrl+S"
   },
   {
    "ar": "شرط النص بين علامتي تنصيص، زي \"Cairo\".",
    "en": "Text criteria in double quotes.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "شرط التاريخ بين علامتي #، زي #12/5/2026#.",
    "en": "Dates between # signs.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "الأرقام من غير علامات، زي 100 أو >=50.",
    "en": "Numbers need no delimiters.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "شرطين في نفس الصف معناها AND: لازم الاتنين.",
    "en": "Same row = AND.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "شرطين في صفوف مختلفة معناها OR: يكفي واحد.",
    "en": "Different rows = OR.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "Like \"Ah*\" بتجيب كل نص بيبدأ بـ Ah.",
    "en": "Like \"Ah*\" matches the start.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "علامة ? بتعوض حرف واحد بالظبط، زي Like \"A?med\".",
    "en": "? matches exactly one character.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "علامة # في Like بتعوض رقم واحد، زي Like \"2026##\".",
    "en": "# matches one digit inside Like.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "Like \"[A-M]*\" بتحدد أول حرف بين A وM.",
    "en": "Like \"[A-M]*\" sets a letter range.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "Like \"[!A]*\" معناها كل اللي مش بيبدأ بـ A.",
    "en": "Like \"[!A]*\" excludes A.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "Between 10 And 20 بيحدد مدى، وبيشتغل مع التواريخ كمان.",
    "en": "Between 10 And 20 sets a range.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "In(\"A\";\"B\";\"C\") بتقبل قيم محددة وبتوفر كتابة OR كتير.",
    "en": "In(\"A\";\"B\") lists allowed values.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "Is Null بيدور على الخانات الفاضية، وIs Not Null على اللي فيها قيمة.",
    "en": "Is Null / Is Not Null.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "المعاملات: <> مش يساوي، >= و<= و= .",
    "en": "Operators: <>, >=, <=, =.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "الفرز من عمود Sort: Ascending أو Descending، والأولوية من الشمال لليمين.",
    "en": "Sort priority runs left to right.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "Show = unchecked بيستخدم الحقل في الشرط من غير ما يظهر في النتيجة.",
    "en": "Unchecked Show hides a criteria field.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "استعلام بمعامل: اكتب [Enter the city] في Criteria، وAccess بيسأل وقت التشغيل.",
    "en": "[Enter the city] asks at run time.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "عشان تحدد نوع المعامل: Design tab > Parameter، واكتب الاسم والنوع Date/Time.",
    "en": "Design > Parameter declares the type.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Query Design > Design > Parameter"
   },
   {
    "ar": "معامل من غير نوع بيتعامل كنص، وده بيبوّظ مقارنة التواريخ.",
    "en": "An undeclared parameter is treated as text.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "حقل محسوب في الاستعلام: Total: [Price]*[Qty]، والاسم قبل النقطتين.",
    "en": "Total: [Price]*[Qty].",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "الاسم قبل النقطتين لازم يكون جديد، وإلا Access يفهمه كحقل موجود.",
    "en": "The alias must be new.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "عشان تجمع: Design tab > Totals وبيظهر صف Total.",
    "en": "Design > Totals.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Query Design > Design > Totals"
   },
   {
    "ar": "في صف Total: Group By للتجميع، وSum للجمع، وCount للعدد، وAvg للمتوسط.",
    "en": "Group By, Sum, Count, Avg, Min, Max.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "Where في صف Total بيحط شرط على حقل من غير ما تجمعه.",
    "en": "Where applies a condition without grouping.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "عدد السجلات: Count على حقل، أو Count(*) لعدد الصفوف.",
    "en": "Count counts records.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "تجميع بالشهر: Group By على Format([Date];\"yyyy-mm\").",
    "en": "Group by Format([Date];\"yyyy-mm\").",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "أعلى 10 قيم: Property Sheet > Top Values = 10، أو 10% لو نسبة.",
    "en": "Top Values in the property sheet.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Query Design > Property Sheet > Top Values"
   },
   {
    "ar": "منع التكرار: Property Sheet > Unique Values = Yes.",
    "en": "Unique Values = Yes.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Query Design > Property Sheet > Unique Values"
   },
   {
    "ar": "ربط جدولين: اسحب حقل على الحقل المكافئ وبيظهر خط ربط.",
    "en": "Drag a field onto its match.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "لو فيه علاقة محفوظة، خط الربط بيظهر لوحده أول ما تضيف الجدولين.",
    "en": "Saved relationships add the join automatically.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "عشان تغير نوع الربط: دبل كليك على خط الربط > Join Properties.",
    "en": "Double-click the join line.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "الربط الداخلي بيرجع الصفوف اللي ليها تطابق في الجدولين بس.",
    "en": "Inner join returns matching rows only.",
    "kind": "def",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "الربط الخارجي بيجيب كل صفوف جدول حتى اللي ملهاش تطابق.",
    "en": "Outer join keeps unmatched rows.",
    "kind": "def",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "في Join Properties: اختيار 2 بيجيب كل سجلات الجدول الأول، و3 كل سجلات التاني.",
    "en": "Options 2 and 3 are the outer joins.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "استعلام على استعلام: ضيف استعلام محفوظ بدل جدول، وأكسس بيتعامل معاه كجدول.",
    "en": "Add a saved query instead of a table.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "عشان تشوف الكود: Home > View > SQL View.",
    "en": "Home > View > SQL View.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Home > View > SQL View"
   },
   {
    "ar": "بعد تعديل SQL ارجع Design View واختار Yes لتحديث الشبكة.",
    "en": "Switch back to refresh the grid.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "شرط على حقل مش ظاهر: ضيفه، شيل Show، وحط الشرط.",
    "en": "Add the field, uncheck Show.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "مقارنة بين حقلين: في Criteria اكتب >[ReorderLevel] بدل رقم ثابت.",
    "en": "Compare fields: >[ReorderLevel].",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "Year([Date])=2026 بيجيب سجلات سنة 2026 بس.",
    "en": "Year([Date])=2026 filters a year.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "سجلات النهاردة: =Date().",
    "en": "=Date() returns today.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "آخر 30 يوم: >=Date()-30.",
    "en": ">=Date()-30 is the last thirty days.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "تدوير على نص جوّا نص: Like \"*ahmed*\".",
    "en": "Like \"*ahmed*\" finds it anywhere.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "البحث في النص مش حساس لحالة الحروف: A وa زي بعض.",
    "en": "Text comparison ignores case.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "عشان ترجع كل الأعمدة مع شرط: ضيف * وضيف الحقل اللي عليه الشرط في عمود تاني.",
    "en": "Add * plus the filtered field.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "لو شرط التاريخ مش لاقي حاجة، اتأكد من شكل التاريخ في ويندوز واستخدم #شهر/يوم/سنة#.",
    "en": "Date criteria follow the Windows format.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "رسالة \"Data type mismatch in criteria expression\" معناها شرط نص على حقل رقم أو العكس.",
    "en": "Data type mismatch = criteria type is wrong.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "رسالة \"Too few parameters\" معناها اسم معامل مكتوب غلط أو مش معرّف.",
    "en": "Too few parameters = a bad parameter name.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "قيمة من نموذج: [Forms]![frmStudents]![txtStudentID].",
    "en": "Criteria from a form control.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "النموذج لازم يكون مفتوح وقت تشغيل الاستعلام، وإلا القيمة بتبقى فاضية.",
    "en": "The form must be open when the query runs.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "للاختبار السريع: Property Sheet > Top Values = 5 بدل ما تفتح آلاف السجلات.",
    "en": "Top Values = 5 speeds up testing.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "قبل تحويل استعلام لاستعلام عمل، اختبر نسخة Select منه الأول.",
    "en": "Test the select version before an action query.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "نسخ استعلام: Ctrl+C وCtrl+V، وبعدها غيّر الاسم وعدّل.",
    "en": "Copy and rename the query.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Ctrl+C > Ctrl+V"
   },
   {
    "ar": "الاستعلام بيحفظ السؤال مش النتيجة؛ النتيجة بتتغير مع البيانات.",
    "en": "A query stores the question, not the answer.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "لو عايز تحفظ النتيجة نفسها: Make Table Query أو تصدير.",
    "en": "Make Table or export to keep the result.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "عشان تلاقي السجلات اللي ملهاش مقابل: ربط خارجي + Is Null على مفتاح الجدول التاني.",
    "en": "Outer join plus Is Null finds unmatched rows.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "في المعالج: Create > Query Wizard وفيه Simple وCrosstab وFind Duplicates وFind Unmatched.",
    "en": "Query Wizard has four ready types.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5",
    "path": "Create > Query Wizard"
   },
   {
    "ar": "من غير Sort ترتيب الصفوف مش مضمون، حتى لو الجدول عنده مفتاح أساسي.",
    "en": "Without Sort the order is not guaranteed.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "أسماء الأعمدة المحسوبة خليها واضحة ومن غير مسافات، عشان تظهر صح في النماذج والتقارير.",
    "en": "Keep calculated column names clean.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "الفهرسة على حقول الشروط هي أسرع تحسين متاح في أكسس، لأن مفيش خطة تنفيذ تشوفها.",
    "en": "Index the fields you filter on.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "شرط على حقل Yes/No: اكتب True أو False.",
    "en": "Yes/No criteria: True / False.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "جمع النصوص بـ & مش Sum؛ Sum للأرقام بس.",
    "en": "Use & for text, Sum for numbers.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "قبل ما تعتمد الاستعلام في تقرير، جرّبه ببيانات حقيقية وشوف أول 20 صف.",
    "en": "Test with real data first.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "لو النتيجة فاضية وانت متأكد إن فيه بيانات، شيل الشروط واحد واحد لحد ما تلاقي المانع.",
    "en": "Remove criteria one at a time.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "مقارنة تواريخ من غير وقت: DateValue([DateTime]) بيرجع التاريخ بس.",
    "en": "DateValue strips the time.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "سجلات الشهر الحالي: Month([Date])=Month(Date()) And Year([Date])=Year(Date()).",
    "en": "Current month filter.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   },
   {
    "ar": "الاستعلام ممكن يكون مصدر بيانات لنموذج أو تقرير، وأي تعديل فيه بيظهر فيهم.",
    "en": "A query can be a record source.",
    "kind": "step",
    "topic": "تصميم الاستعلامات والمعايير",
    "lesson": "a5"
   }
  ],
  "expressions": [
   {
    "ar": "التعبير (Expression) معادلة بتبدأ بـ = أو باسم حقل، وبترجع قيمة واحدة.",
    "en": "An expression returns a single value.",
    "kind": "def",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "عشان تبني تعبير من غير حفظ: Expression Builder من زر ... في أي خانة، وبيوريك الحقول والدوال.",
    "en": "Expression Builder helps you write one.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5",
    "path": "أي خانة تعبير > ... (Expression Builder)"
   },
   {
    "ar": "علامة & بتوصل نصين: [FirstName] & \" \" & [LastName].",
    "en": "& joins text with a space.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "& بتتعامل مع Null كأنه نص فاضي، لكن + بترجع Null لو فيه Null؛ فاستخدم & للنصوص دايماً.",
    "en": "& treats Null as empty; + can return Null.",
    "kind": "def",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "العمليات الحسابية: + و- و* و/ ، والقوسين بيحددوا الأولوية: ([Price]-[Cost])*[Qty].",
    "en": "Arithmetic with parentheses for order.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "القسمة الصحيحة بـ \\ والباقي بـ Mod: 7 Mod 2 = 1.",
    "en": "\\ is integer division, Mod is the remainder.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "IIf(شرط; قيمة لو صح; قيمة لو غلط) هو الشرط في تعبير واحد.",
    "en": "IIf(condition; true value; false value).",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "تقدير الدرجة: IIf([Grade]>=50;\"ناجح\";\"راسب\").",
    "en": "IIf([Grade]>=50;\"Pass\";\"Fail\").",
    "kind": "example",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "IIf ممكن يتداخل: IIf([Grade]>=85;\"ممتاز\";IIf([Grade]>=50;\"ناجح\";\"راسب\")).",
    "en": "Nested IIf for three bands.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Nz([Field];0) بتحول Null لصفر، ومهمة في الجمع لأن Null بيفسد النتيجة.",
    "en": "Nz([Field];0) turns Null into 0.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Nz على نص: Nz([Notes];\"لا يوجد\") عشان الخانة الفاضية تظهر بكلام مفهوم.",
    "en": "Nz on text gives a readable default.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "IsNull([Field]) بترجع True لو الحقل فاضي، وبتستخدم في IIf.",
    "en": "IsNull() tests for an empty field.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Date() تاريخ النهاردة من غير وقت، وNow() التاريخ مع الوقت.",
    "en": "Date() is today; Now() includes the time.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Year([Date]) وMonth([Date]) وDay([Date]) بيرجعوا أجزاء التاريخ كأرقام.",
    "en": "Year, Month, Day return the parts.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "MonthName(Month([Date])) بيرجع اسم الشهر بالعربي أو الإنجليزي حسب إعدادات النظام.",
    "en": "MonthName(Month([Date])) gives the month name.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "WeekdayName(Weekday([Date])) بيرجع اسم اليوم.",
    "en": "WeekdayName(Weekday([Date])).",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "DateAdd(\"d\";30;[Date]) بيضيف 30 يوم، و\"m\" بيضيف شهور، و\"yyyy\" سنين.",
    "en": "DateAdd(\"d\";30;[Date]) adds days.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "DateDiff(\"d\";[Start];[End]) بيرجع الفرق بالأيام، و\"yyyy\" بيرجع السنوات.",
    "en": "DateDiff(\"d\";[Start];[End]).",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "العمر: DateDiff(\"yyyy\";[BirthDate];Date()).",
    "en": "Age: DateDiff(\"yyyy\";[BirthDate];Date()).",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "DateSerial(2026;5;12) بتبني تاريخ من أرقام، مفيدة لو السنة والشهر في حقول منفصلة.",
    "en": "DateSerial builds a date from parts.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Format([Date];\"yyyy-mm-dd\") بيرتب صح، وFormat([Date];\"dd/mm/yyyy\") للعرض.",
    "en": "Format sets how a value displays.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "في Format، الدقايق بـ nn مش mm، لأن mm معناها الشهر: \"hh:nn\".",
    "en": "In Format, minutes are nn; mm is the month.",
    "kind": "def",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "تنسيق الفلوس: Format([Amount];\"Currency\") أو \"#,##0.00\".",
    "en": "Format([Amount];\"Currency\").",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "تنسيق النسبة: Format([Rate];\"Percent\") وبيظهر 0.15 كـ 15%.",
    "en": "Format([Rate];\"Percent\").",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Left([Name];3) أول تلات حروف، وRight([Name];2) آخر حرفين.",
    "en": "Left and Right take characters from each end.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Mid([Code];3;2) بياخد حرفين بداية من الحرف التالت.",
    "en": "Mid([Code];3;2) starts at the third character.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Len([Name]) عدد الحروف، وبيتستخدم للتحقق من طول الكود.",
    "en": "Len([Name]) counts characters.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "InStr([Name];\" \") مكان أول مسافة، ومفيدة لو عايز تفصل الاسم الأول.",
    "en": "InStr finds the position of a character.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "الاسم الأول: Left([FullName];InStr([FullName];\" \")-1).",
    "en": "First name: Left([FullName];InStr([FullName];\" \")-1).",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Trim([Name]) بيشيل المسافات الزيادة من الأول والآخر.",
    "en": "Trim removes outer spaces.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "UCase([Code]) بيحول لحروف كبيرة، وLCase لحروف صغيرة.",
    "en": "UCase and LCase change case.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Replace([Phone];\" \";\"\") بيشيل المسافات من رقم التليفون.",
    "en": "Replace removes spaces from a number.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Val(\"12abc\") بترجع 12، لأنها بتقرا الرقم من أول النص.",
    "en": "Val reads the number at the start of text.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "CStr بيحول لرقم لنص، وCDate لنص لتاريخ، وCLng لرقم صحيح طويل.",
    "en": "CStr, CDate, CLng convert types.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Round([Price];2) بيدور لعدد المنازل المطلوب، وInt() بيقص الكسر لتحت.",
    "en": "Round and Int for rounding.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "Abs() القيمة المطلقة، وSgn() بتقول الإشارة (سالب أو موجب).",
    "en": "Abs and Sgn.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "DLookup(\"FieldName\";\"TableName\";\"ID=5\") بيجيب قيمة واحدة من جدول تاني.",
    "en": "DLookup returns one value from another table.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "DCount(\"*\";\"Attendance\";\"StudentID=5\") بيعد السجلات المطابقة.",
    "en": "DCount counts matching records.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "DSum(\"Amount\";\"Payments\";\"StudentID=5\") بيجمع من جدول تاني.",
    "en": "DSum sums from another table.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "دوال D بطيئة في الجداول الكبيرة؛ لو بتكررها كتير، استخدم استعلام مجمّع بدلها.",
    "en": "D functions are slow on big tables; use a grouped query.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "الشرط المنطقي: And وOr وNot، وبينهم أقواس عشان الأولوية تبقى واضحة.",
    "en": "And, Or, Not with parentheses.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "المقارنة بترجع True أو False، وبتستخدم جوّا IIf أو في الفلترة.",
    "en": "Comparisons return True or False.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "عشان تكتب علامة تنصيص جوّا نص: كررها \"\" أو استخدم Chr(34).",
    "en": "Use \"\" or Chr(34) for a quote inside text.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "اسم حقل فيه مسافة بيتكتب بين أقواس مربعة: [First Name].",
    "en": "Names with spaces go in square brackets.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "حقل من جدول تاني في تعبير: [TableName]![FieldName].",
    "en": "Reference another table's field.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "في نموذج، قيمة مربوطة بحقل تاني: =[Price]*[Qty] في Control Source.",
    "en": "A calculated control: =[Price]*[Qty].",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5",
    "path": "Form Design > Control Source"
   },
   {
    "ar": "في تذييل تقرير، الإجمالي: =Sum([Amount])، والعدد: =Count(*).",
    "en": "In a report footer: =Sum([Amount]).",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5",
    "path": "Report Design > Control Source"
   },
   {
    "ar": "الإجمالي مع Null: =Sum(Nz([Amount];0)) عشان الصفوف الفاضية ماتفسدش الناتج.",
    "en": "=Sum(Nz([Amount];0)) ignores empty rows.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "النسبة من الإجمالي: =[Amount]/Sum([Amount])، وبعدها Format = Percent.",
    "en": "Share of total: =[Amount]/Sum([Amount]).",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5",
    "path": "Report Design > Format > Percent"
   },
   {
    "ar": "RunningSum في تقرير بيجمع تراكمي من أول الصفحة لحد السطر الحالي.",
    "en": "RunningSum adds a running total.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5",
    "path": "Text box > Property Sheet > Running Sum"
   },
   {
    "ar": "لو التعبير بيرجع #Error، فيه اسم حقل غلط أو قسمة على صفر؛ قسم على IIf([Qty]=0;0;[Qty]).",
    "en": "#Error means a bad name or a divide by zero.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "لو التعبير بيرجع #Name?، غالباً حقل أو دالة مكتوبة غلط في Control Source.",
    "en": "#Name? means a misspelt field or function.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "لو التعبير بيرجع #### فالمساحة صغيرة مش التعبير غلط؛ كبّر عرض المربع.",
    "en": "#### means the control is too narrow.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "قبل ما تستخدم تعبير في تقرير، جرّبه في استعلام وشوف أول النتايج.",
    "en": "Test an expression in a query first.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "التعبير في الاستعلام بيتحسب وقت التشغيل، فمابيتخزنش ومابيتحدثش لوحده في الجدول.",
    "en": "A query expression is computed at run time.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "لو عايز القيمة تتخزن، حقل Calculated في الجدول، ولو عايزها تتحسب دلوقتي، استعلام.",
    "en": "Stored: calculated field. Live: query expression.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "تعبير بيجمع نص وتاريخ: \"تم التسجيل في \" & Format([Date];\"dd/mm/yyyy\").",
    "en": "Text with a formatted date.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "عشان تحول رقم لكلام: IIf([Paid]=True;\"مدفوع\";\"غير مدفوع\").",
    "en": "Turn a Yes/No into words.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "حساب الخصم: [Price]*(1-[Discount])، وخلي Discount نسبة 0.1 مش 10.",
    "en": "Discount: [Price]*(1-[Discount]).",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "حساب الضريبة: [Price]*1.14 لو الضريبة 14%.",
    "en": "Tax: [Price]*1.14.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   },
   {
    "ar": "خلي أسماء التعبيرات واضحة ومن غير مسافات: TotalAmount مش Total Amount.",
    "en": "Name expressions without spaces.",
    "kind": "step",
    "topic": "التعبيرات والدوال",
    "lesson": "a5"
   }
  ],
  "action_queries": [
   {
    "ar": "استعلام العمل بيغيّر البيانات: Make Table وAppend وUpdate وDelete، وكلهم بيعدّلوا مش بس بيعرضوا.",
    "en": "Action queries change data: Make Table, Append, Update, Delete.",
    "kind": "def",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "قبل أي استعلام عمل: خد نسخة احتياطية من القاعدة، لأن مفيش Undo بعد التشغيل.",
    "en": "Back up first; there is no Undo after running.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "File > Save As > Back Up Database"
   },
   {
    "ar": "عشان تعمل استعلام حذف: Create > Query Design، ضيف الجدول، Design > Delete.",
    "en": "Design > Delete makes a delete query.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Query Design > Design > Delete"
   },
   {
    "ar": "في استعلام الحذف، صف Criteria بيحدد اللي هيتمسح، وصف Delete بيقول من أنهي جدول.",
    "en": "Criteria picks the rows; the Delete row picks the table.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "قبل تنفيذ الحذف، بدّل لـ Datasheet View وشوف الصفوف اللي هتتمسح بالظبط.",
    "en": "Switch to Datasheet View to preview the rows.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Home > View > Datasheet View"
   },
   {
    "ar": "لو استعلام الحذف بيربط جدولين، حدد * من الجدول اللي عايز تحذف منه بس، وإلا النتيجة تبقى غلط.",
    "en": "With a join, delete from one table's * only.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "عشان تعمل استعلام تحديث: Design > Update، وبيظهر صف Update To.",
    "en": "Design > Update adds the Update To row.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Query Design > Design > Update"
   },
   {
    "ar": "زيادة الأسعار 10%: في Update To اكتب [Price]*1.1، وفي Criteria حدد الصفوف اللي تتغير.",
    "en": "Update To [Price]*1.1 with a criteria row.",
    "kind": "example",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "لو نسيت تحط Criteria في استعلام تحديث، كل السجلات بتتغير — وده أشهر غلط في أكسس.",
    "en": "A missing criteria row updates every record.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "عشان تعمل استعلام إضافة: Design > Append، وبيظهر صف Append To لربط الحقول.",
    "en": "Design > Append maps the fields.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Query Design > Design > Append"
   },
   {
    "ar": "في Append، كل حقل لازم يتقابل مع حقل من نفس النوع في الجدول الهدف، وإلا الصف بيفشل.",
    "en": "Append needs matching field types.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "عشان تعمل جدول جديد من نتيجة: Design > Make Table، وتكتب اسم الجدول الجديد.",
    "en": "Design > Make Table names the new table.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Query Design > Design > Make Table"
   },
   {
    "ar": "لو الجدول الهدف موجود، Make Table بيسألك تأكيد المسح قبل الإنشاء.",
    "en": "Make Table asks before overwriting.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "لما تشغّل استعلام عمل، Access بيقولك عدد الصفوف اللي هتتأثر؛ اقرا الرقم قبل ما تضغط Yes.",
    "en": "Read the affected row count before confirming.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "استعلام CrossTab بيعرض البيانات في جدول: صفوف وأعمدة وقيمة متجمعة.",
    "en": "A crosstab shows rows, columns and a value.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Query Design > Design > Crosstab"
   },
   {
    "ar": "في CrossTab: Row Heading للصفوف، وColumn Heading للأعمدة، وValue للرقم المتجمع.",
    "en": "Row Heading, Column Heading, Value.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "مثال كروس تاب: الطلاب في الصفوف، والشهور في الأعمدة، وعدد أيام الحضور في القيمة.",
    "en": "Students by month with attendance counts.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "القيمة في CrossTab بتتحدد من صف Total: Count أو Sum أو Avg.",
    "en": "The Total row sets Count, Sum or Avg.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "لو الأعمدة كتير، CrossTab بيبقى عريض؛ حدد Top Values أو فلتر الفترة قبل التشغيل.",
    "en": "Limit the columns with a filter or Top Values.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "عشان تجمع نص واحد من كذا صف، استخدم CrossTab أو تقرير مجمّع، مش Sum.",
    "en": "Use a crosstab or grouped report, not Sum.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "استعلام Union بيدمج نتايج استعلامين، وبيتكتب في SQL View بس.",
    "en": "Union queries are written in SQL View.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Home > View > SQL View"
   },
   {
    "ar": "شرط Union: نفس عدد الأعمدة ونفس الأنواع وبنفس الترتيب في الاستعلامين.",
    "en": "Union needs the same columns in the same order.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "Union بيشيل الصفوف المكررة، وUnion All بيحتفظ بيها.",
    "en": "Union removes duplicates; Union All keeps them.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "في SQL، اسم الجدول أو الحقل اللي فيه مسافة بيتكتب بين أقواس مربعة [First Name].",
    "en": "Bracket names with spaces in SQL.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "جملة SELECT بتختار الأعمدة، وFROM الجدول، وWHERE الشرط، وORDER BY الترتيب.",
    "en": "SELECT, FROM, WHERE, ORDER BY.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "GROUP BY بيجمع، وHAVING بيحط شرط على المجموع، وWHERE على الصفوف قبل التجميع.",
    "en": "WHERE filters rows; HAVING filters groups.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "استعلام Totals في التصميم بيترجم لـ GROUP BY في SQL، فتقدر تشوف الاتنين وتتعلم منهم.",
    "en": "The Totals row is a GROUP BY underneath.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "استعلام Pass-through بيبعت الكود لسيرفر SQL Server مباشرة، وبيحتاج اتصال ODBC.",
    "en": "Pass-through queries run on the server via ODBC.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "Data Definition Query بيعمل جدول أو يعدل حقول بكود SQL، وبيتستخدم نادراً في الشغل اليومي.",
    "en": "Data definition queries create or alter tables.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "قبل تشغيل استعلام عمل في قاعدة فيها بيانات حقيقية، جرّبه على نسخة من القاعدة.",
    "en": "Test action queries on a copy first.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "لو استعلام الحذف مامسحش حاجة، شوف الشرط: ممكن يكون تاريخ أو نص مش مطابق للشكل.",
    "en": "If a delete removes nothing, check the criteria format.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "بعد استعلام تحديث كبير، اعمل Compact and Repair لأن الملف بيكبر بالحذف والتعديل.",
    "en": "Compact after big updates and deletes.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "File > Info > Compact & Repair Database"
   },
   {
    "ar": "عشان تعمل زر بيشغل استعلام عمل، استخدم Command Button Wizard > Miscellaneous > Run Query.",
    "en": "A button can run an action query.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Form Design > Command Button > Run Query"
   },
   {
    "ar": "لو عايز المستخدم مايشغّلش الاستعلام بالغلط، خلي الواجهة هي اللي تشغله، وشيله من لوحة التنقل بالاسم (ابدأ بـ usys أو خفيه).",
    "en": "Run action queries from a form, not the Navigation Pane.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "قبل التحديث الجماعي، اعمل استعلام Select بنفس الشروط وعدّ الصفوف، وبعدها حوّله لـ Update.",
    "en": "Count the rows with a select query first.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "لو محتاج ترجع البيانات بعد تحديث غلط، مفيش Undo؛ النسخة الاحتياطية هي الحل الوحيد.",
    "en": "Only the backup can undo an action query.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "استعلام إضافة بيضيف لجدول موجود، ومابيغيّرش السجلات القديمة.",
    "en": "Append adds rows and leaves existing ones.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "لو الجدول الهدف فيه مفتاح أساسي، الصفوف المكررة بترفض، وده بيحميك من التكرار.",
    "en": "A primary key rejects duplicate appends.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "استعلام Make Table بياخد وقت في الجداول الكبيرة، وبيحجز مساحة جديدة في الملف.",
    "en": "Make Table takes time and space on big data.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "عشان تشوف عدد الصفوف قبل وبعد: Home > Records > Totals في ورقة البيانات.",
    "en": "Totals row shows the count.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5",
    "path": "Datasheet > Home > Records > Totals"
   },
   {
    "ar": "لو الاستعلام بطيء، شوف الشروط: الدوال على الحقل (زي Year([Date])) بتمنع استخدام الفهرس.",
    "en": "Functions on a field can stop the index being used.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "بدل Year([Date])=2026، استخدم Between #1/1/2026# And #31/12/2026# عشان الفهرس يشتغل.",
    "en": "A range lets the index work.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "عشان تعمل تقرير شهري من بيانات متراكمة: استعلام بفلتر الشهر، والتقرير بيقرأ منه.",
    "en": "Filter the month in a query, then report on it.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "لو استعلام Union بيرفض التشغيل، اتأكد إن عدد الأعمدة متساوي وإن مفيش ORDER BY جوّا أحد الطرفين.",
    "en": "Union errors usually mean a column mismatch.",
    "kind": "step",
    "topic": "استعلامات العمل والتجميع",
    "lesson": "a5"
   },
   {
    "ar": "بعد ما تخلص، احفظ استعلامات العمل بأسماء واضحة زي qryDeleteOldAttendance.",
    "en": "Name action queries clearly.",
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
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Create > Form"
   },
   {
    "ar": "Form Wizard بيسألك عن الحقول والتخطيط والاسم: Create > Form Wizard.",
    "en": "Create > Form Wizard asks for fields and layout.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Create > Form Wizard"
   },
   {
    "ar": "Blank Form بيفتح نموذج فاضي وانت تسحب الحقول من Field List.",
    "en": "Create > Blank Form starts empty.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Create > Blank Form"
   },
   {
    "ar": "Form Design بيديك شاشة تصميم كاملة من غير معالج، للمحترفين.",
    "en": "Create > Form Design is the empty designer.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Create > Form Design"
   },
   {
    "ar": "Multiple Items بيعرض كل السجلات في نفس الشاشة، زي ورقة بيانات بس بتصميم.",
    "en": "Create > Multiple Items shows every record.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Create > Multiple Items"
   },
   {
    "ar": "Split Form بيعرض نموذج فوق وورقة بيانات تحت، وبتتنقل من أي واحد فيهم.",
    "en": "Create > Split Form shows both views.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Create > Split Form"
   },
   {
    "ar": "Navigation Form بيعمل تبويبات للتنقل بين نماذج تانية، زي قائمة رئيسية.",
    "en": "Create > Navigation Form builds a menu.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Create > Navigation Form"
   },
   {
    "ar": "النموذج بيقرأ بياناته من Record Source، وده ممكن يكون جدول أو استعلام.",
    "en": "Record Source is a table or a query.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form Design > Property Sheet > Data > Record Source"
   },
   {
    "ar": "لو النموذج مش بيوريك سجلات، أول حاجة تتأكد منها Record Source فاضي ولا لأ.",
    "en": "An empty form is usually an empty Record Source.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تضيف حقل موجود في المصدر: Design > Add Existing Fields، وبعدها اسحبه على النموذج.",
    "en": "Design > Add Existing Fields.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form Design > Design > Add Existing Fields"
   },
   {
    "ar": "Add Existing Fields بيشتغل لو Record Source متحدد، وإلا القائمة بتبقى فاضية.",
    "en": "The field list needs a Record Source.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تضيف كنترول جديد: Design tab > أدوات زي Text Box وCombo Box وCheck Box وButton.",
    "en": "Design tab adds controls.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form Design > Design > Controls"
   },
   {
    "ar": "زر Use Control Wizards بيخلي المعالج يظهر لما تضيف كنترول، ولو مقفول بتحطه يدوي.",
    "en": "Use Control Wizards toggles the wizard.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form Design > Design > Use Control Wizards"
   },
   {
    "ar": "الكنترول المربوط (Bound) ليه Control Source بحقل، وغير المربوط (Unbound) بيستخدم للحساب أو البحث.",
    "en": "Bound controls read a field; unbound ones compute or search.",
    "kind": "def",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تربط كنترول بحقل: Property Sheet > Data > Control Source، وبعدها اختار الحقل.",
    "en": "Control Source binds a control.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Control > Property Sheet > Control Source"
   },
   {
    "ar": "الليبل (Label) نص ثابت، ومابيرتبطش بحقل، وبيتستخدم لعناوين الحقول.",
    "en": "A label is static text.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تغير الليبل المربوط بحقل: اكتب فيه مباشرة، لكن ده بيغير العنوان بس مش اسم الحقل.",
    "en": "Editing the label changes only the caption.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تحسب في النموذج: كنترول غير مربوط وControl Source زي =[Price]*[Qty].",
    "en": "A calculated control: =[Price]*[Qty].",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Control > Control Source"
   },
   {
    "ar": "عشان تجمع في التذييل: Form Footer > كنترول بـ =Sum([Amount])، وبتحتاج تظهر التذييل من Design > Form Header/Footer.",
    "en": "=Sum([Amount]) in the form footer.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Form Header/Footer"
   },
   {
    "ar": "التبويبات: Form Design > Design > Tab Control، وكل صفحة فيها كنترولاتها.",
    "en": "A Tab Control groups controls in pages.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Tab Control"
   },
   {
    "ar": "عشان تشيل صفحة تبويب: كليك يمين على التبويب > Delete Page، وبيمسح كنترولاتها معاها.",
    "en": "Delete Page removes its controls too.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Tab Control > right-click > Delete Page"
   },
   {
    "ar": "Combo Box بتخلي المستخدم يختار من قائمة، وRow Source بيحدد مصدر القائمة.",
    "en": "A combo box picks from a list.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Combo Box > Property Sheet > Row Source"
   },
   {
    "ar": "Row Source Type بيحدد نوع المصدر: Table/Query أو Value List أو Field List.",
    "en": "Row Source Type: Table/Query, Value List, Field List.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "Value List بتكتب فيها القيم بفاصلة منقوطة: \"حاضر\";\"غايب\";\"متأخر\".",
    "en": "A value list uses semicolons between items.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "Bound Column بيحدد أنهي عمود بيتخزن، وColumn Count عدد الأعمدة اللي بتظهر.",
    "en": "Bound Column and Column Count.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "Column Widths بتخفي عمود بكتابة 0 لعرضه: 0cm;3cm بتخفي الأول وتظهر التاني.",
    "en": "Column Widths 0 hides a column.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "Limit To List = Yes بيمنع المستخدم يكتب قيمة مش في القائمة.",
    "en": "Limit To List = Yes blocks other entries.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "List Box زي Combo Box بس بتعرض كل الاختيارات على طول من غير قائمة منسدلة.",
    "en": "A list box shows every option at once.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > List Box"
   },
   {
    "ar": "Check Box مناسب لـ Yes/No، وToggle Button شكل تاني لنفس القيمة.",
    "en": "Check Box and Toggle Button are Yes/No controls.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Check Box"
   },
   {
    "ar": "Option Group بتحط اختيار واحد من كذا اختيار، زي الحالة: حاضر/غايب/متأخر.",
    "en": "An option group allows one choice.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Option Group"
   },
   {
    "ar": "Command Button Wizard بيعمل أزرار جاهزة: حفظ، إضافة، حذف، فتح نموذج، تشغيل استعلام.",
    "en": "The Command Button Wizard writes the action.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Button"
   },
   {
    "ar": "زر إضافة سجل جديد: Command Button > Record Operations > Add New Record.",
    "en": "Add New Record button.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Button > Record Operations"
   },
   {
    "ar": "زر فتح نموذج تاني: Command Button > Form Operations > Open Form، وبتحدد النموذج.",
    "en": "Open Form button.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Button > Form Operations"
   },
   {
    "ar": "زر إغلاق: Command Button > Form Operations > Close Form.",
    "en": "Close Form button.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Button > Form Operations"
   },
   {
    "ar": "لو الكنترولات مش مرتبة، استخدم Arrange tab: Align وSize/Space وTab Order.",
    "en": "Arrange tab aligns and spaces controls.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form Design > Arrange"
   },
   {
    "ar": "Tab Order بيحدد ترتيب التنقل بـ Tab بين الحقول، وخليه مطابق لترتيب الإدخال الطبيعي.",
    "en": "Tab Order sets the Tab sequence.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Arrange > Tab Order"
   },
   {
    "ar": "عشان تحاذي كنترولات: علم عليها كلها > Arrange > Align > Left.",
    "en": "Align Left lines them up.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Arrange > Align"
   },
   {
    "ar": "Conditional Formatting بيلوّن الحقل حسب قيمته، زي الدرجة الحمرا لو أقل من 50.",
    "en": "Conditional Formatting colours by value.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Format > Conditional Formatting"
   },
   {
    "ar": "عشان تغير شكل النموذج كله: Design > Themes، وبعدها اختار لون وخط.",
    "en": "Themes restyle the whole form.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form Design > Design > Themes"
   },
   {
    "ar": "Default View بيحدد شكل الفتح: Single Form أو Continuous Forms أو Datasheet أو Split Form.",
    "en": "Default View sets how it opens.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form > Property Sheet > Format > Default View"
   },
   {
    "ar": "Caption بيحدد العنوان اللي بيظهر في شريط النموذج.",
    "en": "Caption is the form title.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form > Property Sheet > Format > Caption"
   },
   {
    "ar": "Data Entry = Yes بيخلي النموذج يفتح على سجل فاضي كل مرة، مفيد لنموذج تسجيل جديد.",
    "en": "Data Entry = Yes opens on a blank record.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form > Property Sheet > Data > Data Entry"
   },
   {
    "ar": "Allow Edits وAllow Additions وAllow Deletions بيتحكموا في اللي المستخدم يقدر يعمله.",
    "en": "Allow Edits, Additions, Deletions.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "لو عايز نموذج للعرض بس، خلي Allow Edits = No وAllow Deletions = No.",
    "en": "Set the Allow properties to No for a read-only form.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "Subform بيعرض سجلات الجدول الابن جوّا نموذج الأب، زي حضور الطالب في نموذج الطالب.",
    "en": "A subform shows child records inside the parent form.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Subform/Subreport"
   },
   {
    "ar": "عشان تربط Subform: Link Master Fields وLink Child Fields بنفس حقل الربط.",
    "en": "Link Master and Child Fields join them.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Subform Control > Property Sheet > Data"
   },
   {
    "ar": "لو الـ Subform مش بيعرض غير سجلات الأب، اتأكد من Link Master/Child.",
    "en": "Wrong links show the wrong child rows.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "Source Object في الـ Subform بيحدد أنهي نموذج بيتعرض جوّاه.",
    "en": "Source Object names the subform.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Subform Control > Property Sheet > Data > Source Object"
   },
   {
    "ar": "نموذج بحث: كنترول غير مربوط + زر، والاستعلام بيقرأ منه بـ [Forms]![frmSearch]![txtName].",
    "en": "A search form feeds the query from its control.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تحدّث النتائج بعد الكتابة في خانة البحث: زر أو After Update ماكرو فيه Requery.",
    "en": "A Requery refreshes the results.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Control > Event > After Update > Requery"
   },
   {
    "ar": "Modal = Yes بيخلي النموذج لازم يتقفل قبل الرجوع للشاشة اللي وراه، مفيد لرسالة تأكيد.",
    "en": "Modal = Yes blocks the window behind.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form > Property Sheet > Other > Modal"
   },
   {
    "ar": "Pop Up = Yes بيخلي النموذج يظهر فوق كل النوافذ.",
    "en": "Pop Up = Yes keeps the form on top.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تطبع النموذج: Ctrl+P، بس الأفضل تطبع تقرير مش نموذج.",
    "en": "Ctrl+P prints a form; prefer a report.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Ctrl+P"
   },
   {
    "ar": "في Form View، شريط التنقل تحت فيه أسهم وعدد السجلات وخانة للانتقال لسجل معين.",
    "en": "The record navigator moves between records.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form View > أسفل النموذج"
   },
   {
    "ar": "عشان تنقل لسجل معين بسرعة: Alt+F5، اكتب رقم السجل، Enter.",
    "en": "Alt+F5 jumps to a record number.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Form View > Alt+F5"
   },
   {
    "ar": "عشان تفلتر في النموذج: Home > Sort & Filter > Filter، وبعدها تحط القيم.",
    "en": "Home > Sort & Filter > Filter.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Home > Sort & Filter"
   },
   {
    "ar": "لو الفلتر ثابت، حطه في Filter property وActivate = Yes، فيتطبق أول ما النموذج يفتح.",
    "en": "The Filter property with Activate = Yes.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تحفظ النموذج: Ctrl+S، وسمّيه frm + الاسم، زي frmStudents.",
    "en": "Save as frmName.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Ctrl+S"
   },
   {
    "ar": "Layout View بيسحب ويرتب بسهولة، وDesign View بيحدد الأماكن بالظبط.",
    "en": "Layout View drags; Design View positions precisely.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Home > View"
   },
   {
    "ar": "لو الكنترول بيتحرك لوحده، شيل Layout من Arrange > Remove Layout، وبعدها رتّب يدوي.",
    "en": "Remove Layout frees the controls.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Arrange > Remove Layout"
   },
   {
    "ar": "عشان تعمل نموذج حضور سريع: نموذج على جدول Attendance مع Combo Box للطالب وCheck Box للحضور.",
    "en": "An attendance form with a student combo and a check box.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "في نموذج الحضور، Combo Box للطالب بيخزن StudentID ويعرض الاسم — ده أوضح من كتابة الرقم.",
    "en": "A student combo stores the id and shows the name.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تمنع حفظ سجل ناقص من النموذج: Validation Rule على الحقل، أو Before Update macro برسالة.",
    "en": "Validate at the field or in Before Update.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Control > Event > Before Update"
   },
   {
    "ar": "قبل ما تسلم نموذج، جرّبه بـ Tab من أول حقل لآخره، وتأكد إن الترتيب منطقي.",
    "en": "Tab through the form before delivery.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "لو النموذج بطيء في الشبكة، قلّل عدد السجلات في Record Source باستعلام مش بجدول كامل.",
    "en": "A filtered query is faster than a whole table.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تعرض صورة في النموذج: كنترول Image لصورة ثابتة، أو Attachment control لصورة لكل سجل.",
    "en": "Image for a fixed picture; Attachment per record.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6",
    "path": "Design > Image"
   },
   {
    "ar": "عشان تخفي كنترول من غير مسحه: Visible = No في Property Sheet.",
    "en": "Visible = No hides a control.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "عشان تقفل نموذج بعد الحفظ: Command Button > Form Operations > Save Record ثم Close Form.",
    "en": "Save Record then Close Form buttons.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   },
   {
    "ar": "اسم النموذج يظهر في العنوان، فخليه اسم مفهوم للمستخدم مش اسم تقني.",
    "en": "Make the caption user-facing.",
    "kind": "step",
    "topic": "النماذج",
    "lesson": "a6"
   }
  ],
  "reports": [
   {
    "ar": "أسرع تقرير: اختار الجدول أو الاستعلام > Create > Report، وبيفتح تقرير جاهز بكل الحقول.",
    "en": "Select the source, then Create > Report.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Create > Report"
   },
   {
    "ar": "Report Wizard بيسألك عن الحقول والتجميع والترتيب والتخطيط: Create > Report Wizard.",
    "en": "Create > Report Wizard asks for fields, grouping, layout.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Create > Report Wizard"
   },
   {
    "ar": "Blank Report بيبدأ تقرير فاضي وانت تسحب الحقول.",
    "en": "Create > Blank Report starts empty.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Create > Blank Report"
   },
   {
    "ar": "Report Design هو المحرر الكامل للتقرير، وفيه كل الأقسام.",
    "en": "Create > Report Design is the full editor.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Create > Report Design"
   },
   {
    "ar": "Labels بيعمل تقرير ملصقات على مقاسات جاهزة (Avery) للطباعة.",
    "en": "Create > Labels builds a label sheet.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Create > Labels"
   },
   {
    "ar": "Record Source بيحدد مصدر بيانات التقرير، والأفضل استعلام منظّم بدل جدول خام.",
    "en": "Record Source is a table or query.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Report > Property Sheet > Data > Record Source"
   },
   {
    "ar": "أقسام التقرير: Report Header وPage Header وGroup Header وDetail وGroup Footer وPage Footer وReport Footer.",
    "en": "Report sections: report/page headers and footers, group headers and footers, detail.",
    "kind": "def",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تظهر الترويسة والتذييل: Design > Group & Sort أو Arrange > Report Header/Footer.",
    "en": "Design > Report Header/Footer.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Report Design > Arrange"
   },
   {
    "ar": "Report Header بيظهر مرة واحدة في أول التقرير، وPage Header في أول كل صفحة.",
    "en": "Report header once; page header on every page.",
    "kind": "def",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "Detail هو الجزء اللي بيتكرر لكل سجل، وهو قلب التقرير.",
    "en": "The detail section repeats for each record.",
    "kind": "def",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تجمّع: Design > Group & Sort > Add a group، واختار الحقل اللي تجمّع عليه.",
    "en": "Group & Sort > Add a group.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Report Design > Design > Group & Sort"
   },
   {
    "ar": "بعد التجميع، Group Header بيظهر مرة لكل مجموعة، وده مكان اسم الطالب أو الشهر.",
    "en": "The group header prints once per group.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تجمع أرقام لكل مجموعة: كنترول في Group Footer بـ =Sum([Amount]).",
    "en": "=Sum([Amount]) in the group footer.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "الإجمالي العام في Report Footer، والعدد في أي قسم بـ =Count(*).",
    "en": "Grand total in the report footer.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "الترتيب في التقرير بيتظبط من Group & Sort، ومش لازم يكون نفس ترتيب الاستعلام.",
    "en": "Report sorting lives in Group & Sort.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تبدأ كل مجموعة في صفحة جديدة: Group Header > Property Sheet > Force New Page = Before Section.",
    "en": "Force New Page starts each group on a new page.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Group Header > Property Sheet > Force New Page"
   },
   {
    "ar": "Repeat Section = Yes على Group Header بيخلي العنوان يتكرر في أول كل صفحة.",
    "en": "Repeat Section repeats the group header per page.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "Hide Duplicates = Yes على كنترول بيمنع تكرار نفس القيمة في صفوف متتالية.",
    "en": "Hide Duplicates removes repeated values.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Control > Property Sheet > Format > Hide Duplicates"
   },
   {
    "ar": "أرقام الصفحات: كنترول في Page Footer بـ =\"صفحة \" & [Page] & \" من \" & [Pages].",
    "en": "Page numbers: =\"Page \" & [Page] & \" of \" & [Pages].",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Page Footer > Control Source"
   },
   {
    "ar": "تاريخ الطباعة: كنترول بـ =Date() في Page Header أو Report Header.",
    "en": "=Date() prints the date.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Page Header > Control Source"
   },
   {
    "ar": "عشان تعرض العنوان: Report > Property Sheet > Format > Caption، وبيظهر في Report View.",
    "en": "The report Caption is its title.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تعاين قبل الطباعة: Home > View > Print Preview، أو File > Print > Print Preview.",
    "en": "Home > View > Print Preview.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Home > View > Print Preview"
   },
   {
    "ar": "إعداد الصفحة: Design > Page Setup، وفيها Size وMargins وPrint Columns.",
    "en": "Design > Page Setup sets size, margins, columns.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Report Design > Design > Page Setup"
   },
   {
    "ar": "لو التقرير بيطلع على صفحتين وهو المفروض صفحة واحدة، صغّر الهوامش أو غيّر الاتجاه لـ Landscape.",
    "en": "Narrow margins or switch to Landscape.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Page Setup > Page > Landscape"
   },
   {
    "ar": "Keep Together = Yes على مجموعة بيخليها ماتتقطعش بين صفحتين.",
    "en": "Keep Together keeps a group on one page.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Group > Property Sheet > Keep Together"
   },
   {
    "ar": "Can Grow وCan Shrink بيخلوا الكنترول يكبر أو يصغر حسب النص، ومهم في الملاحظات الطويلة.",
    "en": "Can Grow and Can Shrink fit long text.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Control > Property Sheet > Format"
   },
   {
    "ar": "لو النص بيتقطع، شوف Can Grow = Yes وعرض الكنترول، مش بس حجم الخط.",
    "en": "Clipped text: check Can Grow and the control width.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "Alternate Back Color في Detail بيعمل صفوف بلونين، وبيقرا أسهل بكتير.",
    "en": "Alternate Back Color stripes the rows.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Detail > Property Sheet > Format"
   },
   {
    "ar": "Conditional Formatting في التقرير بيلوّن القيمة حسب شرط، زي الغياب بالأحمر.",
    "en": "Conditional Formatting colours values.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Format > Conditional Formatting"
   },
   {
    "ar": "تخطيط Tabular بيحط كل حقل في عمود، وColumnar بيحط كل سجل في بلوك لوحده.",
    "en": "Tabular vs Columnar layout.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "في معالج التقرير، Summary Options بتضيف Sum وAvg وMin وMax وعدد السجلات.",
    "en": "Summary Options adds totals in the wizard.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "Summary Options فيها Show percent of total لعرض النسبة من الإجمالي.",
    "en": "Show percent of total adds a percentage.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تعمل تقرير ملصقات: Create > Labels، اختار الشركة والمقاس، وبعدها الحقول اللي تتطبع.",
    "en": "Labels wizard: vendor, size, fields.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Create > Labels"
   },
   {
    "ar": "ملصقات العنوان محتاجة الاسم والعنوان والتليفون في نفس السطر أو أسطر متتالية، وده بيتظبط في التصميم.",
    "en": "Address labels need name, address, phone lines.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "لو الملصقات طبعت مزحلقة، راجع Margins وColumn Spacing في Page Setup.",
    "en": "Skewed labels come from margins and column spacing.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تصدّر PDF: External Data > Export > PDF or XPS، واختار مكان الملف.",
    "en": "External Data > Export > PDF or XPS.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "External Data > Export > PDF or XPS"
   },
   {
    "ar": "عشان تصدّر لإكسل: External Data > Export > Excel، وخلي التنسيق مع البيانات لو محتاج.",
    "en": "External Data > Export > Excel.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "External Data > Export > Excel"
   },
   {
    "ar": "الطباعة: Ctrl+P، وبعدها اختار الطابعة وعدد النسخ والمدى.",
    "en": "Ctrl+P prints.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Ctrl+P"
   },
   {
    "ar": "لو عايز تطبع صفحة واحدة للاختبار: في Print Preview اختار صفحة محددة من شريط التنقل.",
    "en": "Print a single page from Print Preview.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "Subreport بيحط تقرير جوّا تقرير، زي تفاصيل حضور كل طالب تحت اسمه.",
    "en": "A subreport nests a report inside another.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Design > Subreport"
   },
   {
    "ar": "عشان تربط Subreport: Link Master Fields وLink Child Fields بنفس المفتاح.",
    "en": "Link Master and Child Fields join it.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "لو التقرير بيسأل عن معامل، ده لأن الاستعلام المصدر فيه معامل، وده طبيعي وقت الفتح.",
    "en": "A parameter prompt comes from the source query.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تقرير لفترة محددة: استعلام بمعاملين [من تاريخ] و[إلى تاريخ]، والتقرير بيقرأ منه.",
    "en": "A query with two date parameters drives a period report.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "لو التقرير فاضي، اتأكد إن الاستعلام المصدر بيرجع صفوف وقت التشغيل، مش بس في التصميم.",
    "en": "An empty report usually means the source returns nothing.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "قبل التسليم، اعمل معاينة للصفحات كلها، وشوف آخر صفحة كمان مش الأولى بس.",
    "en": "Preview every page, not just the first.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "اسم التقرير خليه rpt + الاسم، زي rptMonthlyAttendance.",
    "en": "Name reports rptName.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "لو التقرير بيطبع أعمدة زيادة، شيل الحقول اللي مش مهمة من التصميم مش من الاستعلام.",
    "en": "Remove unneeded controls from the design.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تحاذي الحقول في التقرير: علم عليها > Arrange > Align، وبعدها Size/Space للتوزيع.",
    "en": "Arrange > Align and Size/Space.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Arrange tab"
   },
   {
    "ar": "عشان تغير الخط في التقرير كله: علم على الكنترولات > Format > Font، أو عدّل الـ Theme.",
    "en": "Format > Font or the theme.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "عشان تضيف شعار المركز: Design > Logo، وبيدخل صورة في Report Header.",
    "en": "Design > Logo adds a picture.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Report Design > Design > Logo"
   },
   {
    "ar": "Page Break control بيبدأ صفحة جديدة في المكان اللي تحطه فيه.",
    "en": "A Page Break control starts a new page.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7",
    "path": "Design > Insert Page Break"
   },
   {
    "ar": "في التقرير الطويل، Group Header المتكرر بيساعد القارئ يعرف هو في أنهي قسم.",
    "en": "Repeating group headers help long reports.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "لو الإجمالي بيطلع غلط، اتأكد إن كنترول الجمع في القسم الصح: Group Footer للمجموعة وReport Footer للإجمالي.",
    "en": "Totals must sit in the right section.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "Report View بيعرض التقرير تفاعلي من غير صفحات، وPrint Preview بيوريك الصفحات زي الطباعة.",
    "en": "Report View is interactive; Print Preview shows pages.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   },
   {
    "ar": "قبل ما تبعت التقرير للمدير، صدّره PDF عشان التنسيق مايتغيرش على جهازه.",
    "en": "Send a PDF so the layout survives.",
    "kind": "step",
    "topic": "التقارير والطباعة",
    "lesson": "a7"
   }
  ],
  "shortcuts": [
   {
    "ar": "F11 بيخفي أو يظهر لوحة التنقل، وده أسرع من أي كليك.",
    "en": "Show or hide the Navigation Pane.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "F11",
    "where": "Access — أي نافذة قاعدة بيانات"
   },
   {
    "ar": "F4 بيفتح أو يقفل ورقة الخصائص (Property Sheet) للحقل أو الكنترول أو النموذج.",
    "en": "Show or hide the property sheet.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a2",
    "keys": "F4",
    "where": "Access — وضع التصميم أو ورقة البيانات"
   },
   {
    "ar": "F2 بينقل بين وضع التحرير (مؤشر الكتابة) ووضع التنقل (تحديد الخلية) في ورقة البيانات.",
    "en": "Switch between Edit and Navigation mode.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "F2",
    "where": "Access — Datasheet View وDesign View"
   },
   {
    "ar": "F5 بينقلك من وضع تصميم النموذج لـ Form View عشان تجربه.",
    "en": "Switch to Form View from the form's design.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a6",
    "keys": "F5",
    "where": "Access — نموذج في Design View"
   },
   {
    "ar": "Alt+F5 بيفتح خانة رقم السجل، تكتب الرقم وتضغط Enter فتنتقل له.",
    "en": "Go to a specific record number.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Alt+F5",
    "where": "Access — Datasheet View وForm View"
   },
   {
    "ar": "Ctrl+F بيفتح Find، وبتقدر تدور على قيمة في الجدول أو النموذج.",
    "en": "Open Find.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+F",
    "where": "Access — Datasheet View وForm View"
   },
   {
    "ar": "Ctrl+S بيحفظ تصميم الكائن أو تعديلات البيانات.",
    "en": "Save the object.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Ctrl+S",
    "where": "Access — أي كائن"
   },
   {
    "ar": "Ctrl+O بيفتح قاعدة بيانات موجودة.",
    "en": "Open an existing database.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Ctrl+O",
    "where": "Access — أي وقت"
   },
   {
    "ar": "Ctrl+N بيعمل قاعدة بيانات جديدة.",
    "en": "Create a new database.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Ctrl+N",
    "where": "Access — أي وقت"
   },
   {
    "ar": "F12 بيفتح Save As، وده مختلف عن Ctrl+S اللي بيحفظ في نفس المكان.",
    "en": "Open Save As.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "F12",
    "where": "Access — أي كائن"
   },
   {
    "ar": "Ctrl+; بيحط تاريخ النهاردة في الحقل بالشكل الصح من غير كتابة.",
    "en": "Insert the current date.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+;",
    "where": "Access — Datasheet View وForm View"
   },
   {
    "ar": "Ctrl+Shift+: بيحط الوقت الحالي في الحقل.",
    "en": "Insert the current time.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+Shift+:",
    "where": "Access — Datasheet View وForm View"
   },
   {
    "ar": "Ctrl+' بينسخ قيمة نفس الحقل من السجل السابق، مفيد في إدخال حضور متشابه.",
    "en": "Insert the value from the same field in the previous record.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+'",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "Ctrl++ بيضيف سجل جديد، وبينقلك ليه على طول.",
    "en": "Add a new record.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl++",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "Ctrl+- بيمسح السجل الحالي، وبيسألك تأكيد قبل الحذف.",
    "en": "Delete the current record.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+-",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "Shift+Enter بيحفظ التغييرات في السجل الحالي من غير ما تسيبه.",
    "en": "Save changes to the current record.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Shift+Enter",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "Ctrl+Alt+Space بيحط القيمة الافتراضية للحقل بدل ما تكتبها.",
    "en": "Insert the field's default value.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+Alt+Space",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "Esc مرة بترجع الحقل زي ما كان، ومرتين بترجع السجل كله.",
    "en": "Undo the field, then the record.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Esc",
    "where": "Access — Datasheet View وForm View"
   },
   {
    "ar": "Ctrl+Z بيرجع آخر كتابة، وده Undo في أكسس.",
    "en": "Undo typing.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+Z",
    "where": "Access — الحقول وأوراق البيانات"
   },
   {
    "ar": "Ctrl+Home بينقلك لأول حقل في أول سجل، وCtrl+End لآخر حقل في آخر سجل.",
    "en": "First field of the first record / last field of the last record.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+Home · Ctrl+End",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "Ctrl+Up بينقلك لنفس الحقل في أول سجل، وCtrl+Down لآخر سجل.",
    "en": "Same field in the first or last record.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+↑ · Ctrl+↓",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "Page Up وPage Down بيتنقلوا شاشة كاملة فوق أو تحت في ورقة البيانات.",
    "en": "Move one screen up or down.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Page Up · Page Down",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "Ctrl+Space بيعلم على العمود كله، وبعدها تقدر تنسخه أو تمسحه.",
    "en": "Select the whole column.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+Space",
    "where": "Access — Datasheet View (وضع التنقل)"
   },
   {
    "ar": "Ctrl+A بيعلم كل السجلات، مفيد للنسخ لبرنامج تاني.",
    "en": "Select all records.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Ctrl+A",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "F8 بيشغل Extend Mode لتحديد نطاق بالكيبورد، وShift+F8 بيرجع خطوة.",
    "en": "Turn on Extend mode.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "F8 · Shift+F8",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "F6 بينقل التركيز بين أجزاء النافذة: لوحة التنقل، الجدول، والشبكة.",
    "en": "Move focus to another pane.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "F6",
    "where": "Access — أي نافذة"
   },
   {
    "ar": "Shift+F10 بيفتح قائمة الكليك اليمين للعنصر المحدد.",
    "en": "Open the shortcut menu.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Shift+F10",
    "where": "Access — أي مكان"
   },
   {
    "ar": "Alt+H بيوديك لتبويب Home، وAlt+C لتبويب Create.",
    "en": "Go to the Home or Create tab.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Alt+H · Alt+C",
    "where": "Access — الشريط العلوي"
   },
   {
    "ar": "Alt+X بيوديك لتبويب External Data، وAlt+Y,1 لتبويب Database Tools.",
    "en": "Go to External Data or Database Tools.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Alt+X · Alt+Y,1",
    "where": "Access — الشريط العلوي"
   },
   {
    "ar": "Alt+Q بيفتح Tell me للبحث عن أي أمر بالاسم.",
    "en": "Open the Tell me box.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Alt+Q",
    "where": "Access — الشريط العلوي"
   },
   {
    "ar": "Alt لوحده بيظهر KeyTips على الشريط، وبعدها تضغط حرف التبويب.",
    "en": "Show the ribbon KeyTips.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Alt",
    "where": "Access — الشريط العلوي"
   },
   {
    "ar": "F1 بيفتح نافذة المساعدة، ولو دورت فيها على اسم الأمر بتلاقي مكانه.",
    "en": "Open Help.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "F1",
    "where": "Access — أي وقت"
   },
   {
    "ar": "Alt+F4 بيقفل أكسس، وبيسألك تحفظ التعديلات غير المحفوظة.",
    "en": "Exit Access.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Alt+F4",
    "where": "Access — أي وقت"
   },
   {
    "ar": "F2 في لوحة التنقل بيغيّر اسم الكائن المحدد، بشرط يكون مقفول.",
    "en": "Rename the selected object.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "F2",
    "where": "Access — لوحة التنقل"
   },
   {
    "ar": "Enter في لوحة التنقل بيفتح الجدول أو الاستعلام في Datasheet View، والنموذج أو التقرير عادي.",
    "en": "Open the selected object.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Enter",
    "where": "Access — لوحة التنقل"
   },
   {
    "ar": "Ctrl+Enter في لوحة التنقل بيفتح الكائن في Design View على طول.",
    "en": "Open the selected object in Design View.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Ctrl+Enter",
    "where": "Access — لوحة التنقل"
   },
   {
    "ar": "Shift+F2 بيفتح Zoom، وده أسهل طريقة تكتب تعبير طويل في خانة صغيرة.",
    "en": "Open the Zoom box.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a2",
    "keys": "Shift+F2",
    "where": "Access — أي خانة نص أو تعبير"
   },
   {
    "ar": "Ctrl+Enter في حقل نص طويل بيدخل سطر جديد جوّا نفس الحقل.",
    "en": "Insert a new line in a Long Text field.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a2",
    "keys": "Ctrl+Enter",
    "where": "Access — Datasheet View وForm View"
   },
   {
    "ar": "F4 أو Alt+Down بيفتح قائمة الـ Combo Box عشان تختار منها بالكيبورد.",
    "en": "Open a combo box list.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a6",
    "keys": "F4 · Alt+↓",
    "where": "Access — نموذج فيه Combo Box"
   },
   {
    "ar": "F9 بيحدّث محتوى قائمة الـ Lookup أو الـ Combo Box لو البيانات اتغيرت.",
    "en": "Refresh a lookup list.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a6",
    "keys": "F9",
    "where": "Access — Combo Box أو Lookup field"
   },
   {
    "ar": "Shift+F9 أو F5 بيعيد تشغيل الاستعلام اللي تحت النموذج ويجيب البيانات الحديثة.",
    "en": "Requery the underlying data.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a6",
    "keys": "Shift+F9 · F5",
    "where": "Access — Form View"
   },
   {
    "ar": "في تصميم الاستعلام، المسافة بتضيف العمود المحدد للنتيجة، والمسافة تاني بتشيله.",
    "en": "Space adds or removes the selected column from the output.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a5",
    "keys": "Space",
    "where": "Access — Query Design (شبكة التصميم)"
   },
   {
    "ar": "Delete في تصميم الاستعلام بيشيل الجدول أو خط الربط المحدد.",
    "en": "Delete removes the selected table or join.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a5",
    "keys": "Delete",
    "where": "Access — Query Design"
   },
   {
    "ar": "F2 في شبكة الاستعلام بينقل بين تحرير النص وتحديد الخلية، وبيسهل تعديل الشرط.",
    "en": "Toggle Edit and cell-selection mode in the query grid.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a5",
    "keys": "F2",
    "where": "Access — Query Design"
   },
   {
    "ar": "Ctrl+Space في شبكة الاستعلام بيعلم العمود كله، وDelete بيمسح قيمه.",
    "en": "Select a whole grid column.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a5",
    "keys": "Ctrl+Space",
    "where": "Access — Query Design"
   },
   {
    "ar": "Ctrl+Down وCtrl+Up بيتنقلوا لآخر أو أول صف في نفس العمود في الشبكة.",
    "en": "Jump to the last or first row of a column.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a5",
    "keys": "Ctrl+↓ · Ctrl+↑",
    "where": "Access — Query Design"
   },
   {
    "ar": "Tab وShift+Tab بيتنقلوا بين خانات الشبكة، وبيوفروا وقت كبير في كتابة الشروط.",
    "en": "Move between grid cells.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a5",
    "keys": "Tab · Shift+Tab",
    "where": "Access — Query Design"
   },
   {
    "ar": "Ctrl+P بيفتح الطباعة من أي ورقة بيانات أو نموذج أو تقرير.",
    "en": "Open Print.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a7",
    "keys": "Ctrl+P",
    "where": "Access — Datasheet, Form, Report"
   },
   {
    "ar": "S بيفتح Page Setup في النموذج أو التقرير في وضع المعاينة.",
    "en": "Open Page Setup in preview.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a7",
    "keys": "S",
    "where": "Access — Print Preview وLayout Preview"
   },
   {
    "ar": "Esc بيلغي Print Preview أو Layout Preview ويرجعك للتصميم.",
    "en": "Cancel preview.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a7",
    "keys": "Esc",
    "where": "Access — Print Preview"
   },
   {
    "ar": "Alt+F5 في المعاينة بيفتح خانة رقم الصفحة، تكتب الرقم وتضغط Enter.",
    "en": "Jump to a page number in preview.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a7",
    "keys": "Alt+F5",
    "where": "Access — Print Preview"
   },
   {
    "ar": "Tab وShift+Tab بينقلوا للحقل التالي أو السابق في ورقة البيانات والنموذج.",
    "en": "Next or previous field.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "Tab · Shift+Tab",
    "where": "Access — Datasheet View وForm View"
   },
   {
    "ar": "في Form View، Ctrl+Page Down بينقل للسجل التالي وCtrl+Page Up للسابق.",
    "en": "Next or previous record in a form.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a6",
    "keys": "Ctrl+Page Down · Ctrl+Page Up",
    "where": "Access — Form View"
   },
   {
    "ar": "Home وEnd بينقلوا لأول أو آخر كنترول في النموذج من غير ما تغير السجل.",
    "en": "First or last control on the form.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a6",
    "keys": "Home · End",
    "where": "Access — Form View"
   },
   {
    "ar": "Ctrl+Tab بينقل من الـ Subform للنموذج الأب، وCtrl+Shift+Tab بيرجع.",
    "en": "Move between a subform and its parent form.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a6",
    "keys": "Ctrl+Tab · Ctrl+Shift+Tab",
    "where": "Access — Form View"
   },
   {
    "ar": "Ctrl+G بيفتح Immediate Window في محرر VBA، ومفيد لو بتشتغل بكود.",
    "en": "Open the Immediate window in the VBA editor.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a2",
    "keys": "Ctrl+G",
    "where": "Access — Visual Basic Editor"
   },
   {
    "ar": "Alt+F11 بيفتح محرر VBA، وده مكان الأكواد والوحدات.",
    "en": "Open the VBA editor.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a2",
    "keys": "Alt+F11",
    "where": "Access — أي وقت"
   },
   {
    "ar": "Print Screen بينسخ صورة الشاشة، وAlt+Print Screen صورة النافذة الحالية بس.",
    "en": "Copy a screenshot to the clipboard.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1",
    "keys": "Print Screen · Alt+Print Screen",
    "where": "Access — أي وقت"
   },
   {
    "ar": "Ctrl+C وCtrl+V بينسخوا ويلزقوا محتوى الخلية، لكن في وضع التحرير (بعد F2).",
    "en": "Copy and paste inside a cell in Edit mode.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a2",
    "keys": "Ctrl+C · Ctrl+V",
    "where": "Access — Datasheet وQuery grid"
   },
   {
    "ar": "Insert بينقل بين وضع الإدخال ووضع الكتابة فوق النص (Overtype) جوّا الخلية.",
    "en": "Toggle Insert and Overtype in a cell.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a2",
    "keys": "Insert",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "F2 ثم Shift+End وShift+Home بيحددوا نص الخلية بالكامل عشان تستبدله بسرعة.",
    "en": "Select the cell text in Edit mode.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4",
    "keys": "F2 · Shift+End",
    "where": "Access — Datasheet View"
   },
   {
    "ar": "أهم اختصارين للإدخال السريع في أكسس: Ctrl+' لنسخ القيمة من السجل السابق، وCtrl++ لإضافة سجل جديد.",
    "en": "Ctrl+' copies the previous value; Ctrl++ adds a record.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a4"
   },
   {
    "ar": "في تصميم الاستعلام، المسافة والـ Delete أسرع من الكليك اليمين لما بتظبط الأعمدة.",
    "en": "Space and Delete beat the right-click menu in the query grid.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a5"
   },
   {
    "ar": "لو نسيت اختصار، اضغط Alt واقرا الـ KeyTips على الشريط، وده بيديك مسار كامل بالكيبورد.",
    "en": "Press Alt and read the KeyTips.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد في أكسس",
    "lesson": "a1"
   }
  ],
  "project": [
   {
    "ar": "قبل ما تفتح أكسس، اكتب على ورق الكائنات المطلوبة: طلاب، دورات، حضور، وشاشة إدخال، وتقرير شهري.",
    "en": "Plan the objects on paper first: students, courses, attendance, a form, a monthly report.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "حدد الحقول لكل جدول: Students (StudentID, Name, Phone, CourseID) وAttendance (StudentID, Date, Status).",
    "en": "Students(StudentID, Name, Phone, CourseID); Attendance(StudentID, Date, Status).",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "افتح قاعدة جديدة: File > New > Blank database، وسمّيها AlHayatAttendance.accdb.",
    "en": "File > New > Blank database.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "File > New > Blank database"
   },
   {
    "ar": "اعمل جدول Students: Create > Table Design، StudentID AutoNumber كمفتاح أساسي، والاسم Short Text.",
    "en": "Create > Table Design for Students.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Create > Table Design"
   },
   {
    "ar": "خلي Phone من نوع Short Text، عشان الصفر الأول مايضيعش.",
    "en": "Phone as Short Text keeps the leading zero.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "اعمل جدول Courses: CourseID AutoNumber وCourseName Short Text وHours Number.",
    "en": "Courses: CourseID, CourseName, Hours.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "اعمل جدول Attendance: StudentID Number وDate Date/Time وStatus Short Text، ومفتاح أساسي مركب من الطالب والتاريخ.",
    "en": "Attendance: composite key on StudentID + Date.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "المفتاح المركب بيمنع تسجيل نفس الطالب مرتين في نفس اليوم.",
    "en": "The composite key blocks duplicate daily rows.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "اربط الجداول: Database Tools > Relationships، واسحب StudentID من Students لـ StudentID في Attendance.",
    "en": "Database Tools > Relationships.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Database Tools > Relationships"
   },
   {
    "ar": "فعّل Enforce Referential Integrity، وسيب Cascade Delete مقفول، عشان ماتفقدش سجلات بالغلط.",
    "en": "Enforce integrity; leave cascade delete off.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Edit Relationships"
   },
   {
    "ar": "لو عندك ملف إكسل بأسماء الطلبة: External Data > From File > Excel، واستوردهم في Students.",
    "en": "Import the student list from Excel.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "External Data > From File > Excel"
   },
   {
    "ar": "بعد الاستيراد، راجع الحقول: الاسم نص، والتليفون نص، وكود الدورة رقم.",
    "en": "Check types after import.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "اعمل نموذج الإدخال: اختار Attendance > Create > Form، وشيل الحقول الزيادة.",
    "en": "Create > Form on Attendance.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Create > Form"
   },
   {
    "ar": "في النموذج، حوّل حقل StudentID لـ Combo Box بيعرض اسم الطالب ويخزن رقمه.",
    "en": "Turn StudentID into a combo box showing names.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Combo Box > Row Source"
   },
   {
    "ar": "حقل Status يبقى Combo Box بقيم: حاضر;غايب;متأخر، مع Limit To List = Yes.",
    "en": "Status combo with a fixed list.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Combo Box > Row Source > Value List"
   },
   {
    "ar": "حقل Date ياخد Default Value =Date() عشان يفتح على النهاردة على طول.",
    "en": "Default Value =Date().",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Field Properties > Default Value"
   },
   {
    "ar": "اعمل استعلام حضور النهاردة: Create > Query Design، وحط Criteria =Date() على حقل Date.",
    "en": "Query with =Date() on Date.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Create > Query Design"
   },
   {
    "ar": "اعمل استعلام غياب: كل الطلاب اللي مش ليهم سجل حضور النهاردة، بربط خارجي وIs Null.",
    "en": "Absent students: outer join plus Is Null.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "اعمل تقرير شهري: Create > Report Wizard على استعلام بيجمع بالطالب، مع Count لأيام الحضور.",
    "en": "Report Wizard on a grouped query.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Create > Report Wizard"
   },
   {
    "ar": "في التقرير، جمّع بالطالب (Group & Sort) وحط العدد في Group Footer.",
    "en": "Group by student; count in the group footer.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Design > Group & Sort"
   },
   {
    "ar": "ضيف ترويسة فيها اسم المركز والتاريخ، وتذييل فيه رقم الصفحة.",
    "en": "Header with the centre name and date; footer with page numbers.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "اعمل نموذج قائمة رئيسية فيه أزرار: تسجيل حضور، تقرير شهري، خروج.",
    "en": "A menu form with three buttons.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "Create > Form Design > Button"
   },
   {
    "ar": "جرّب السيناريو كامل: ضيف طالب، سجّل حضوره، افتح تقرير، وشوف الأرقام صح.",
    "en": "Test the whole flow with real data.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9"
   },
   {
    "ar": "اعمل Compact and Repair، وبعدها نسخة احتياطية باسم فيه التاريخ.",
    "en": "Compact, then back up with the date.",
    "kind": "step",
    "topic": "مشروع: قاعدة بيانات حضور المركز",
    "lesson": "a9",
    "path": "File > Info > Compact & Repair Database"
   },
   {
    "ar": "لو المركز هيستخدمه على أكتر من جهاز، قسّم القاعدة وحط ملف البيانات في فولدر مشترك.",
    "en": "Split the database for shared use.",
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
    "kind": "def",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "شريط التنقل أسفل النافذة"
   },
   {
    "ar": "الشاشة مقسومة تلات أجزاء: مجلدات على الشمال، قائمة الرسايل في النص، ومعاينة القراءة على اليمين.",
    "en": "Folder pane, message list, reading pane.",
    "kind": "def",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > Reading Pane"
   },
   {
    "ar": "عشان تغيّر مكان معاينة القراءة: View > Reading Pane > Right أو Bottom أو Off.",
    "en": "View > Reading Pane > Right/Bottom/Off.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > Reading Pane"
   },
   {
    "ar": "عشان تقرا الرسالة في نافذة لوحدها: دبل كليك عليها.",
    "en": "Double-click a message to open it in its own window.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تقفل المعاينة وتكبر القائمة: Reading Pane > Off، وده مفيد على الشاشات الصغيرة.",
    "en": "Turn the reading pane off on small screens.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > Reading Pane > Off"
   },
   {
    "ar": "عشان تخفي لوحة المجلدات: View > Folder Pane > Off، أو اسحب الفاصل بينها وبين القائمة.",
    "en": "View > Folder Pane.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > Folder Pane"
   },
   {
    "ar": "عشان تطوي الشريط العلوي وتكسب مساحة: دبل كليك على اسم أي تبويب، أو Ctrl+F1.",
    "en": "Collapse the ribbon with Ctrl+F1.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Ctrl+F1"
   },
   {
    "ar": "عشان تغيّر كثافة القائمة (عدد الرسايل اللي تظهر): View > Message Preview، واختار 0 لـ 3 أسطر.",
    "en": "View > Message Preview sets how many lines show.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > Message Preview"
   },
   {
    "ar": "عشان ترتب الرسايل: View > View Settings > Sort، أو اضغط على رأس العمود.",
    "en": "View > View Settings > Sort.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > View Settings"
   },
   {
    "ar": "عشان تعرض الرسايل في محادثات: View > Show as Conversations، وبيفيدك تتابع الموضوع كامل.",
    "en": "View > Show as Conversations.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > Show as Conversations"
   },
   {
    "ar": "عشان تخلي الرسالة غير مقروءة بعد ما تفتحها: Ctrl+U، أو Ctrl+Q لتخليها مقروءة.",
    "en": "Ctrl+U marks unread; Ctrl+Q marks read.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Home > Unread/Read"
   },
   {
    "ar": "عشان تعرف عدد الرسايل غير المقروءة في مجلد: الرقم جنب اسم المجلد، وبيتحدث لوحده.",
    "en": "The number beside a folder is the unread count.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تفتح مجلد بسرعة: Ctrl+Y وبتظهر قائمة كل المجلدات.",
    "en": "Ctrl+Y opens the folder list.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Ctrl+Y"
   },
   {
    "ar": "الوحدات بالكيبورد: Ctrl+1 للبريد، Ctrl+2 للتقويم، Ctrl+4 للأشخاص، Ctrl+5 لـ To Do، Ctrl+8 للمهام.",
    "en": "Ctrl+1 Mail, Ctrl+2 Calendar, Ctrl+4 People, Ctrl+5 To Do, Ctrl+8 Tasks.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Ctrl+1"
   },
   {
    "ar": "Focused Inbox بيقسم البريد لـ Focused (المهم) وOther، وبيتعلم من نقلاتك.",
    "en": "Focused Inbox splits important mail from the rest.",
    "kind": "def",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تقفل Focused Inbox: View > Show Focused Inbox، وبيخلي كل الرسايل في قائمة واحدة.",
    "en": "View > Show Focused Inbox toggles it.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > Show Focused Inbox"
   },
   {
    "ar": "عشان تعمل عمود Category: كليك يمين على رأس الأعمدة > Field Chooser، أو View > Add Columns.",
    "en": "View > Add Columns shows more fields.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > Add Columns"
   },
   {
    "ar": "عشان تحدد أكتر من رسالة: Ctrl+كليك، أو Shift+كليك لتحديد مدى.",
    "en": "Ctrl+click or Shift+click to select several messages.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تحدد كل الرسايل في المجلد: Ctrl+A، وبعدها تقدر تحركهم أو تحذفهم مرة واحدة.",
    "en": "Ctrl+A selects the whole folder.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تعمل تنبيه لرسالة مهمة: Home > Follow Up > Add Reminder، وبتحدد التاريخ والوقت.",
    "en": "Home > Follow Up > Add Reminder.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Home > Follow Up"
   },
   {
    "ar": "عشان تعرف حجم صندوق البريد: File > Info، وبيظهر المساحة المستخدمة.",
    "en": "File > Info shows mailbox usage.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "File > Info"
   },
   {
    "ar": "عشان تفتح إعدادات الحساب: File > Account Settings > Account Settings.",
    "en": "File > Account Settings.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "File > Account Settings"
   },
   {
    "ar": "عشان تضيف حساب: File > Add Account، وتختار نوع الحساب (Microsoft 365 أو IMAP).",
    "en": "File > Add Account.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "File > Add Account"
   },
   {
    "ar": "عشان تشوف إصدار أوتلوك وتحدّثه: File > Office Account > Update Options.",
    "en": "File > Office Account > Update Options.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "File > Office Account"
   },
   {
    "ar": "عشان تعمل بحث سريع من أي مكان: Ctrl+E بيروح لخانة البحث في الوحدة الحالية.",
    "en": "Ctrl+E jumps to the search box.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Ctrl+E"
   },
   {
    "ar": "عشان تعمل مسودة جديدة بسرعة: Ctrl+N في البريد، وCtrl+Shift+M لو انت في وحدة تانية.",
    "en": "Ctrl+N new mail; Ctrl+Shift+M from any module.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Ctrl+N"
   },
   {
    "ar": "عشان تطبع رسالة: Ctrl+P، والأفضل تطبع PDF بدل ورق لو هتحفظها.",
    "en": "Ctrl+P prints.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Ctrl+P"
   },
   {
    "ar": "عشان تحفظ رسالة على الجهاز: File > Save As، واختار .msg أو .txt أو .html.",
    "en": "File > Save As keeps a message on disk.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "File > Save As"
   },
   {
    "ar": "عشان تفتح رسالة محفوظة .msg: دبل كليك عليها، وبتفتح في نافذة أوتلوك.",
    "en": "A saved .msg opens in Outlook.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "شريط الحالة تحت بيقولك فيه كام رسالة في المجلد وفيه كام غير مقروء.",
    "en": "The status bar shows item and unread counts.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تغيّر شكل القائمة (خط وكثافة): View > View Settings > Other Settings.",
    "en": "View > View Settings > Other Settings.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > View Settings"
   },
   {
    "ar": "عشان تعمل عرض مخصص لمجلد معين: View > View Settings > Reset View لو باظ، أو Save View.",
    "en": "View Settings can be reset or saved.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > View Settings > Reset View"
   },
   {
    "ar": "عشان تثبت عمود في القائمة: اسحب رأس العمود لموضعه، وأوتلوك بيحفظ الترتيب للمجلد.",
    "en": "Drag a column header to reorder.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تشوف كل الرسايل بمعاينة مرفقات: View > Message Preview، وبيظهر سطر زيادة لكل رسالة.",
    "en": "Message Preview shows an extra line per message.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تعمل تصنيف سريع بلون: Home > Categorize، واختار لون واسم للتصنيف.",
    "en": "Home > Categorize colours a message.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Home > Categorize"
   },
   {
    "ar": "عشان تشوف الرسايل بلون التصنيف: View > View Settings > Conditional Formatting، وتضيف شرط على الـ Category.",
    "en": "Conditional Formatting colours rows by category.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "View > View Settings > Conditional Formatting"
   },
   {
    "ar": "عشان تشتغل أوفلاين: Send/Receive > Work Offline، والرسايل بتتحفظ وتبعت لما ترجع.",
    "en": "Send/Receive > Work Offline.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Send/Receive > Work Offline"
   },
   {
    "ar": "عشان تحدّث الصندوق فوراً: F9 (Send/Receive All Folders).",
    "en": "F9 sends and receives everything.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "F9"
   },
   {
    "ar": "عشان تشوف كل الحسابات في نفس الوقت: قائمة المجلدات فيها حساب لكل إيميل، وكل واحد ليه Inbox.",
    "en": "Each account has its own Inbox under the folder pane.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تعرف انت في أنهي حساب وانت بتكتب: خانة From في الرسالة الجديدة.",
    "en": "The From box shows the sending account.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "رسالة جديدة > From"
   },
   {
    "ar": "عشان تختار حساب مختلف للإرسال: From > Other E-mail Address، أو من قائمة الحسابات.",
    "en": "From lets you send from another account.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "رسالة جديدة > From"
   },
   {
    "ar": "عشان تفتح خانة Bcc: Options > Bcc في نافذة الرسالة.",
    "en": "Options > Bcc shows the Bcc box.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "رسالة جديدة > Options > Bcc"
   },
   {
    "ar": "شريط العنوان بيعرض اسم المجلد وعدد العناصر، وده أسرع من فتح خصائص.",
    "en": "The title bar shows folder and count.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تعمل مجلد تحت مجلد تاني: كليك يمين على الأب > New Folder، فيبقى جوّاه.",
    "en": "Right-click a folder > New Folder nests it.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Folder pane > right-click > New Folder"
   },
   {
    "ar": "عشان تطوي مجلد وتفتحه: السهم الصغير جنبه، أو السهم الشمال في الكيبورد.",
    "en": "The arrow beside a folder expands or collapses it.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان تضيف مجلد مفضل: كليك يمين > Add to Favorites، وبيظهر في الأعلى.",
    "en": "Add to Favorites pins a folder on top.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Folder pane > right-click > Add to Favorites"
   },
   {
    "ar": "عشان ترجع للحساب الافتراضي بعد التجربة: Ctrl+1، وبعدها اختار المجلد من القائمة.",
    "en": "Ctrl+1 returns to Mail.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Ctrl+1"
   },
   {
    "ar": "لو أوتلوك بيسأل عن كلمة السر كل مرة، الحساب محتاج تسجيل دخول جديد من File > Account Settings.",
    "en": "A password prompt every time means the account needs re-signing.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "File > Account Settings"
   },
   {
    "ar": "لو الرسايل واقفة في Outbox، ده معناه إن الإرسال مش قادر يكمل: تحقق من الاتصال، وبعدها F9.",
    "en": "Stuck in Outbox means sending cannot complete; check the connection, then F9.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Outbox"
   },
   {
    "ar": "عشان تمسح رسالة نهائياً: Shift+Delete، وبتروح لـ Deleted Items وبعدها لـ Recoverable Items.",
    "en": "Shift+Delete removes permanently after confirmation.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Shift+Delete"
   },
   {
    "ar": "عشان ترجع رسالة اتمسحت: Deleted Items > Recover Deleted Items، وبتلاقي المحذوف نهائياً لمدة أيام.",
    "en": "Deleted Items > Recover Deleted Items.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Deleted Items > Recover Deleted Items"
   },
   {
    "ar": "عشان تفرّغ المحذوفات: كليك يمين على Deleted Items > Empty Folder.",
    "en": "Right-click Deleted Items > Empty Folder.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Folder pane > Deleted Items"
   },
   {
    "ar": "عشان تعمل Quick Step لخطوة بتكررها: Home > Quick Steps > Create New.",
    "en": "Quick Steps automate a repeated action.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1",
    "path": "Home > Quick Steps"
   },
   {
    "ar": "عشان تنقل بين الرسايل بالكيبورد: السهم لفوق وتحت، وEnter بيفتح الرسالة المحددة.",
    "en": "Arrow keys move; Enter opens.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "عشان ترجع من الرسالة للقائمة: Esc.",
    "en": "Esc closes the open message.",
    "kind": "step",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   },
   {
    "ar": "أوتلوك بيحفظ المسودات تلقائياً في Drafts كل شوية، فلو البرنامج قفل مش هتخسر كل حاجة.",
    "en": "Outlook autosaves drafts in the Drafts folder.",
    "kind": "def",
    "topic": "شاشة أوتلوك والتنقل",
    "lesson": "o1"
   }
  ],
  "mail": [
   {
    "ar": "عشان تكتب رسالة جديدة: Home > New Email، أو Ctrl+N من البريد.",
    "en": "Home > New Email (Ctrl+N).",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Home > New Email"
   },
   {
    "ar": "من أي وحدة تانية: Ctrl+Shift+M بيفتح رسالة جديدة.",
    "en": "Ctrl+Shift+M opens a new message from anywhere.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Ctrl+Shift+M"
   },
   {
    "ar": "خانة To للمستلم الأساسي، وCc للنسخة، وBcc للنسخة المخفية.",
    "en": "To, Cc, Bcc.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تظهر Bcc: Options > Bcc في نافذة الرسالة.",
    "en": "Options > Bcc.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Options > Bcc"
   },
   {
    "ar": "لو كتبت اسم ناقص، Ctrl+K بيتحقق من الأسماء ويحوّلها لعناوين صحيحة.",
    "en": "Ctrl+K checks names.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Ctrl+K"
   },
   {
    "ar": "لو الاسم غلط، هيظهر تحته خط أحمر؛ علم عليه وDelete عشان تشيله من الاقتراحات.",
    "en": "Remove a wrong suggestion with Delete.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "اكتب الموضوع دايماً؛ رسالة بدون موضوع بتبان غير مهنية وسهل تتوه.",
    "en": "Always write a subject.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان ترفق ملف: Insert > Attach File، أو اسحب الملف على نافذة الرسالة.",
    "en": "Insert > Attach File or drag a file in.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Insert > Attach File"
   },
   {
    "ar": "قبل الإرسال، اتأكد إن المرفق موجود فعلاً؛ أوتلوك بيسألك لو كتبت كلمة attach ومفيش مرفق.",
    "en": "Outlook warns when you mention an attachment and there is none.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "لو الملف كبير، ارفعه على OneDrive وابعت الرابط: Attach File > Upload to OneDrive.",
    "en": "Attach File > Upload to OneDrive for large files.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Insert > Attach File > Upload to OneDrive"
   },
   {
    "ar": "حد حجم المرفقات بيتحدد من السيرفر، وغالباً 20 لـ 25 ميجا في الحسابات العادية.",
    "en": "The attachment limit comes from the mail server, commonly 20–25 MB.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تبعت رسالة بأهمية عالية: Home > High Importance (علامة !)، ولو عادية سيبها.",
    "en": "Home > High Importance (!).",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Home > High Importance"
   },
   {
    "ar": "عشان تبعت في وقت لاحق: Options > Delay Delivery، وحدد Do not deliver before.",
    "en": "Options > Delay Delivery.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Options > Delay Delivery"
   },
   {
    "ar": "الرسالة المؤجلة بتفضل في Outbox لحد الميعاد، ولازم أوتلوك يبقى مفتوح وقتها.",
    "en": "A delayed message waits in Outbox; Outlook must be running.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تطلب إشعار قراءة: Options > Request a Read Receipt، والمستلم ممكن يرفض.",
    "en": "Options > Request a Read Receipt.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Options > Request a Read Receipt"
   },
   {
    "ar": "إشعار القراءة مش دليل قاطع، لأن المستلم بيقدر يختار مايبعتش.",
    "en": "A read receipt is a request, not a guarantee.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تحفظ الرسالة كمسودة: Ctrl+S، وبتروح لمجلد Drafts.",
    "en": "Ctrl+S saves to Drafts.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Ctrl+S"
   },
   {
    "ar": "عشان ترجع لمسودة: افتح مجلد Drafts ودبل كليك على الرسالة.",
    "en": "Open the Drafts folder.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Drafts"
   },
   {
    "ar": "عشان ترسل: زر Send، أو Ctrl+Enter لو الخيار مفعّل، أو Alt+S.",
    "en": "Send, Ctrl+Enter, or Alt+S.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Send"
   },
   {
    "ar": "الرد: Ctrl+R، والرد على الكل: Ctrl+Shift+R، والتحويل: Ctrl+F.",
    "en": "Reply Ctrl+R, Reply All Ctrl+Shift+R, Forward Ctrl+F.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "الرد على الكل بيبعت لكل اللي في الرسالة الأصلية، فاستخدمه بس لو الكل محتاج يعرف.",
    "en": "Reply All goes to every recipient; use it deliberately.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "التحويل بيفضل فيه نص الرسالة الأصلية، وتقدر تشيله أو تعدّل عليه.",
    "en": "Forward keeps the original text; you can edit it.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تحوّل رسالة كمرفق: More > Forward as Attachment.",
    "en": "More > Forward as Attachment.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "More > Forward as Attachment"
   },
   {
    "ar": "عشان تختار صيغة الرسالة: Format Text > HTML أو Plain Text أو Rich Text.",
    "en": "Format Text > HTML/Plain Text/Rich Text.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Format Text"
   },
   {
    "ar": "HTML هي المناسبة للشغل لأنها بتحافظ على التنسيق والصور والجداول.",
    "en": "HTML keeps formatting, pictures and tables.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "Plain Text بيشيل التنسيق كله، وبيستخدم لو في مشاكل في العرض أو مع قوايم بريد قديمة.",
    "en": "Plain Text strips formatting.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تنسخ تنسيق نص: Format Painter، ولو عايز تطبقه على أكتر من مكان دبل كليك عليه.",
    "en": "Format Painter copies formatting.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Format Text > Format Painter"
   },
   {
    "ar": "التدقيق الإملائي قبل الإرسال: F7، وبيفحص الموضوع والجسم.",
    "en": "F7 checks spelling.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "F7"
   },
   {
    "ar": "عشان تضيف رابط: Ctrl+K، واكتب النص والعنوان.",
    "en": "Ctrl+K inserts a hyperlink.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Ctrl+K"
   },
   {
    "ar": "عشان تضيف جدول: Insert > Table، واختار عدد الصفوف والأعمدة.",
    "en": "Insert > Table.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Insert > Table"
   },
   {
    "ar": "عشان تضيف صورة: Insert > Pictures، واختار من الجهاز.",
    "en": "Insert > Pictures.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Insert > Pictures"
   },
   {
    "ar": "التوقيع: Insert > Signature، وبتختار توقيع محفوظ أو تعمل جديد.",
    "en": "Insert > Signature.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Insert > Signature"
   },
   {
    "ar": "عشان تحدد توقيع افتراضي لكل رسالة جديدة: File > Options > Mail > Signatures.",
    "en": "File > Options > Mail > Signatures.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "File > Options > Mail > Signatures"
   },
   {
    "ar": "عشان يبقى فيه توقيع للردود كمان: في نفس النافذة تختار New messages وReplies/forwards.",
    "en": "Set signatures for new messages and replies separately.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تبعت لشخص في نسخة مخفية: حطه في Bcc، وباقي المستلمين مايشوفوهوش.",
    "en": "Bcc hides a recipient from the others.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تحط تصنيف على الرسالة وقت الإرسال: Options > Categorize.",
    "en": "Options > Categorize.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Options > Categorize"
   },
   {
    "ar": "عشان تحفظ الرسالة المرسلة في مجلد معين: Options > Save Sent Item To.",
    "en": "Options > Save Sent Item To.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Options > Save Sent Item To"
   },
   {
    "ar": "عشان تطلب تصويت: Options > Use Voting Buttons، وبتحدد الاختيارات.",
    "en": "Options > Use Voting Buttons.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Options > Use Voting Buttons"
   },
   {
    "ar": "عشان تضيف علامة متابعة للرسالة اللي بتبعتها: Ctrl+Shift+G.",
    "en": "Ctrl+Shift+G flags the message.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Home > Follow Up"
   },
   {
    "ar": "الرد التلقائي (Out of Office): File > Info > Automatic Replies، وبيشتغل مع حسابات Exchange.",
    "en": "File > Info > Automatic Replies.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "File > Info > Automatic Replies"
   },
   {
    "ar": "في الرد التلقائي، حدد المدة والرسالة، وممكن تحدد مرسلين مختلفين (داخلي وخارجي).",
    "en": "Set the dates, the message, and inside/outside senders.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تعمل رد تلقائي في حساب IMAP مش Exchange، الأنسب قاعدة (Rule) بدل الرد التلقائي.",
    "en": "For IMAP accounts use a rule instead.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "قبل الإرسال، راجع: المستلمين، الموضوع، المرفق، والتوقيع. ده بيوفر اعتذار بعد كده.",
    "en": "Check recipients, subject, attachment, signature.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "لو بعتت لمستلم غلط، فيه Recall في Exchange بس، وبيشتغل جوه نفس المؤسسة غالباً.",
    "en": "Recall only works inside Exchange, mostly within the organisation.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Sent Items > open > Actions > Recall This Message"
   },
   {
    "ar": "لو الـ Recall فشل، ابعت رسالة تصحيح قصيرة وواضحة، وده أسرع من المحاولة.",
    "en": "If recall fails, send a short correction.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تعيد إرسال رسالة بنفس المحتوى: افتحها من Sent Items > Actions > Resend This Message.",
    "en": "Actions > Resend This Message.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Sent Items > Actions"
   },
   {
    "ar": "عشان تضيف جهة اتصال كمرفق: Insert > Outlook Item، واختار Contact.",
    "en": "Insert > Outlook Item attaches a contact.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Insert > Outlook Item"
   },
   {
    "ar": "عشان ترسل رسالة لمجموعة: اكتب اسم المجموعة في To، وأوتلوك بيفردها.",
    "en": "Type a contact group name in To.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "لو عايز تعرف المجموعة فيها مين قبل الإرسال: اضغط السهم جنب الاسم واختار Expand.",
    "en": "Expand a group to check its members.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "لو الرسالة مش بتتبعت، شوف Outbox: لو فيها رسالة، معناها الإرسال واقف.",
    "en": "Check Outbox if a message will not send.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Outbox"
   },
   {
    "ar": "لو ظهرت رسالة \"Undeliverable\"، اقرا السبب: عنوان غلط، أو صندوق المستلم ممتلئ، أو مرفق كبير.",
    "en": "Read the undeliverable reason: address, full mailbox, or size.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تمسح رسالة من غير ما تروح للمحذوفات: Shift+Delete، وبيسألك تأكيد.",
    "en": "Shift+Delete deletes permanently.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Shift+Delete"
   },
   {
    "ar": "في أوتلوك الكلاسيكي مفيش Undo Send، فالأفضل تراجع قبل ما تضغط Send.",
    "en": "Classic Outlook has no Undo Send; review before sending.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تكتب رسالة بالإنجليزي والعربي مع بعض، اتأكد من اتجاه الفقرة من Format Text > Right-to-Left.",
    "en": "Format Text > Right-to-Left fixes mixed text.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Format Text > Paragraph"
   },
   {
    "ar": "عشان تحط خط عربي واضح في الرسالة: Format Text > Font، واختار خط زي Cairo أو Arial.",
    "en": "Pick a clear Arabic font.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تحفظ قالب رسالة بتكررها: اكتبها وبعدها File > Save As > Outlook Template (.oft).",
    "en": "Save a template as .oft.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "File > Save As > Outlook Template"
   },
   {
    "ar": "عشان تستخدم قالب محفوظ: New Items > More Items > Choose Form > User Templates.",
    "en": "New Items > Choose Form > User Templates.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "New Items > Choose Form"
   },
   {
    "ar": "عشان تكتب رد مختصر: اقتطع من نص الرسالة الأصلية الجزء اللي بترد عليه بس.",
    "en": "Quote only the part you answer.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تحدد إن الرد يروح لشخص تاني: Forward بدل Reply، وبعدها تكتب المستلم الجديد.",
    "en": "Use Forward when the reply belongs to someone else.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "قبل ما تبعت لمجموعة كبيرة، حط العناوين في Bcc، عشان ماتكشفش إيميلات الناس لبعض.",
    "en": "Use Bcc for large groups.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "لو الرسالة فيها بيانات حساسة، شيل الأسماء الزيادة من الـ To، وفكّر قبل ما تبعت.",
    "en": "Remove extra recipients before sending sensitive data.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تشوف الرسالة زي ما المستلم هيشوفها، افتحها في نافذة لوحدها ودبل كليك على الرسالة في Sent Items.",
    "en": "Open the sent copy to see it as delivered.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Sent Items > double-click"
   },
   {
    "ar": "عشان تضيف ملاحظة داخلية على رسالة وانت بتحوّلها، اكتب فوق النص الأصلي مش جوّاه.",
    "en": "Write your note above the quoted text.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تمنع الرد على الكل على رسالة بعتها، مش متاح دايمًا؛ الحل الأفضل توضيح في نص الرسالة.",
    "en": "You cannot always block Reply All; say it in the message.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تحفظ مرفقات رسالة مرة واحدة: File > Save All Attachments من نافذة الرسالة.",
    "en": "File > Save All Attachments.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Message > File > Save All Attachments"
   },
   {
    "ar": "عشان تفتح مرفق من غير ما تحفظه: دبل كليك عليه، وبيفتح في البرنامج المناسب.",
    "en": "Double-click an attachment to open it.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "لو أوتلوك منع فتح مرفق، ده حماية من ملفات خطرة، وممكن تحفظه وتفتحه من برنامج الفحص.",
    "en": "Blocked attachments are a safety feature.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "عشان تعمل رسالة لمجموعة بأسماء مختلفة في كل مرة، استخدم Contact Group أو Distribution List.",
    "en": "Contact groups keep a fixed list of recipients.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "لو بتكتب نفس الرد كل يوم، استخدم Quick Part: علم على النص > Insert > Quick Parts > Save Selection.",
    "en": "Insert > Quick Parts saves a reusable block.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2",
    "path": "Insert > Quick Parts"
   },
   {
    "ar": "عشان ترسل رسالة لشخص من غير ما تفتح أوتلوك: من الموقع أو الموبايل، بس الأفضل من نفس الحساب.",
    "en": "Send from the same account to keep the thread.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "في الشغل، الرد في 24 ساعة عادة مقبولة؛ ولو مش هتقدر، ابعت سطر إنك هترد.",
    "en": "Acknowledge within a day when you cannot answer yet.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "خلي الموضوع واضح ومحدد: \"طلب شهادة حضور — أحمد كامل\" أفضل من \"استفسار\".",
    "en": "A specific subject line helps the reader.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "في الرسالة الرسمية: تحية، سبب الرسالة، الطلب، الشكر، والتوقيع. خمسة أجزاء بس.",
    "en": "Greeting, reason, request, thanks, signature.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   },
   {
    "ar": "قبل ما تبعت شكوى، اكتبها، وبعدها اقراها تاني؛ لو النبرة عصبية، هدّيها.",
    "en": "Reread a complaint before sending.",
    "kind": "step",
    "topic": "كتابة الرسايل وإرسالها",
    "lesson": "o2"
   }
  ],
  "folders": [
   {
    "ar": "عشان تعمل مجلد جديد: Ctrl+Shift+E، أو كليك يمين على Inbox > New Folder.",
    "en": "Ctrl+Shift+E creates a folder.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Ctrl+Shift+E"
   },
   {
    "ar": "خلي لكل جهة أو مشروع مجلد: Students، Suppliers، Reports، Archive.",
    "en": "One folder per sender group or project.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تنقل رسالة لمجلد: اسحبها، أو Ctrl+Shift+V واختار المجلد.",
    "en": "Drag it, or Ctrl+Shift+V to pick a folder.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Ctrl+Shift+V"
   },
   {
    "ar": "عشان تعمل نسخة في مجلد تاني من غير ما تتحرك: كليك يمين > Move > Copy to Folder.",
    "en": "Right-click > Move > Copy to Folder.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "right-click > Move > Copy to Folder"
   },
   {
    "ar": "عشان تمسح مجلد: كليك يمين > Delete Folder، وبينقل محتواه للمحذوفات.",
    "en": "Right-click > Delete Folder.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Folder pane > right-click > Delete Folder"
   },
   {
    "ar": "عشان تغيّر اسم مجلد: كليك يمين > Rename، والقواعد اللي بتشاور عليه بتتحدث معاه.",
    "en": "Rename updates the rules that use it.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "right-click > Rename"
   },
   {
    "ar": "عشان تخلي مجلد ظاهر فوق: كليك يمين > Add to Favorites.",
    "en": "Add to Favorites pins it above.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "right-click > Add to Favorites"
   },
   {
    "ar": "عشان تعمل قاعدة تنقل رسايل مرسل معين: اختار الرسالة > Home > Rules > Create Rule.",
    "en": "Home > Rules > Create Rule.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Rules > Create Rule"
   },
   {
    "ar": "في نافذة القاعدة تختار الشرط: من مين، أو في الموضوع كلمة، أو للمجموعة.",
    "en": "Pick the condition: sender, subject words, recipients.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "وبعدها تختار الفعل: نقل لمجلد، أو تعليم كمقروء، أو حذف، أو تنبيه.",
    "en": "Pick the action: move, mark read, delete, alert.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعمل قاعدة مركبة: Home > Rules > Manage Rules & Alerts > New Rule.",
    "en": "Manage Rules & Alerts > New Rule.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Rules > Manage Rules & Alerts"
   },
   {
    "ar": "في القاعدة المركبة، تقدر تجمع شرطين: من مديرك، وفي الموضوع كلمة \"تقرير\".",
    "en": "Combine conditions: from your manager and a subject word.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "Stop processing more rules بيمنع القواعد اللي بعدها من الشغل على نفس الرسالة.",
    "en": "Stop processing more rules prevents later rules.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تطبق القاعدة على الرسايل الموجودة: Manage Rules & Alerts > Run Rules Now.",
    "en": "Run Rules Now applies it to existing mail.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Manage Rules & Alerts > Run Rules Now"
   },
   {
    "ar": "عشان تعدل قاعدة: Manage Rules & Alerts > Change Rule > Edit Rule Settings.",
    "en": "Change Rule > Edit Rule Settings.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Manage Rules & Alerts"
   },
   {
    "ar": "عشان توقف قاعدة مؤقتاً: شيل علامة الصح من جنبها في Manage Rules & Alerts.",
    "en": "Untick a rule to pause it.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تحظر مرسل: كليك يمين على الرسالة > Junk > Block Sender.",
    "en": "Right-click > Junk > Block Sender.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "right-click > Junk > Block Sender"
   },
   {
    "ar": "عشان تشيل الحظر: Home > Junk > Junk E-mail Options > Blocked Senders، وبعدها تمسح الاسم.",
    "en": "Junk E-mail Options > Blocked Senders.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Junk > Junk E-mail Options"
   },
   {
    "ar": "عشان تسمح لمرسل دايماً: كليك يمين > Junk > Never Block Sender.",
    "en": "Junk > Never Block Sender.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "right-click > Junk > Never Block Sender"
   },
   {
    "ar": "Junk E-mail Options فيها أربع مستويات: No Automatic Filtering وLow وHigh وSafe Lists Only.",
    "en": "Junk levels: No Automatic Filtering, Low, High, Safe Lists Only.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تراجع الرسايل اللي اتظنت سبام بالغلط: افتح مجلد Junk E-mail قبل ما تفرغه.",
    "en": "Check the Junk E-mail folder before emptying it.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Junk E-mail"
   },
   {
    "ar": "عشان تمسح مجلد كامل: كليك يمين > Empty Folder، وبيتحول للمحذوفات.",
    "en": "Right-click > Empty Folder.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "right-click > Empty Folder"
   },
   {
    "ar": "عشان تحفظ رسالة في الأرشيف: Home > Archive، وبتتنقل لمجلد Archive.",
    "en": "Home > Archive moves it to the Archive folder.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Archive"
   },
   {
    "ar": "AutoArchive بيشتغل تلقائياً على جدول زمني، وبيتظبط من File > Options > Advanced > AutoArchive Settings.",
    "en": "File > Options > Advanced > AutoArchive Settings.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "File > Options > Advanced"
   },
   {
    "ar": "عشان تعمل تنبيه لرسالة: Ctrl+Shift+G، وبعدها تحدد التاريخ والوقت.",
    "en": "Ctrl+Shift+G sets a follow-up.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Follow Up"
   },
   {
    "ar": "الرسايل اللي عليها علامة متابعة بتظهر في To-Do List، وده بيمنع نسيان الرد.",
    "en": "Flagged mail appears in the To-Do List.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعمل تصنيف بلون: Home > Categorize > All Categories > New، وسمّيه بلون واضح.",
    "en": "Categorize > All Categories > New.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Categorize"
   },
   {
    "ar": "عشان تشوف الرسايل حسب التصنيف: View > View Settings > Group by > Categories.",
    "en": "Group by Categories.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "View > View Settings > Group by"
   },
   {
    "ar": "عشان تلاقي كل الرسايل اللي عليها علامة: افتح To-Do List أو Search Folder للـ Flagged.",
    "en": "The To-Do List collects flagged items.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعمل Quick Step بيحوّل رسالة لمجلد ويعلمها مقروءة بضغطة: Home > Quick Steps > Create New.",
    "en": "Quick Steps automate two or three steps.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Quick Steps"
   },
   {
    "ar": "عشان تعمل Search Folder (مجلد بحث): Folder > New Search Folder، واختار النوع زي Unread Mail أو From a person.",
    "en": "Folder > New Search Folder.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Folder > New Search Folder"
   },
   {
    "ar": "Search Folder مابيحفظش رسايل، هو عرض حي لنتيجة شرط، فلو الرسالة اتمسحت بتختفي منه.",
    "en": "A search folder is a live view, not storage.",
    "kind": "def",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تتجاهل محادثة: Home > Ignore، وكل الرسايل الجديدة فيها بتروح للمحذوفات.",
    "en": "Home > Ignore mutes the whole conversation.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Ignore"
   },
   {
    "ar": "عشان توقف التجاهل: افتح Conversation History أو المجلد، واختار Stop Ignoring.",
    "en": "Stop Ignoring reverses it.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تنظّف محادثة من الردود المكررة: Home > Clean Up > Clean Up Conversation.",
    "en": "Clean Up Conversation removes redundant copies.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Clean Up"
   },
   {
    "ar": "عشان تشوف المحادثة كلها في مكان واحد: View > Show as Conversations، وبعدها تتوسّع بالأسهم.",
    "en": "Show as Conversations groups the thread.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "View > Show as Conversations"
   },
   {
    "ar": "عشان تحدد الرسايل المقروءة والغير مقروءة: Ctrl+Q مقروء، Ctrl+U غير مقروء.",
    "en": "Ctrl+Q read, Ctrl+U unread.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعلم مجموعة كلها مقروءة: علم عليهم > Home > Mark as Read.",
    "en": "Select several and Mark as Read.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Mark as Read"
   },
   {
    "ar": "عشان ترجع رسالة اتمسحت: Deleted Items > Recover Deleted Items، وبترجع لو لسه في المدة.",
    "en": "Deleted Items > Recover Deleted Items.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Deleted Items > Recover Deleted Items"
   },
   {
    "ar": "قبل ما تفرّغ المحذوفات، دوّر فيها على أي رسالة مهمة اتمسحت بالغلط.",
    "en": "Search Deleted Items before emptying.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان ترتب المجلدات في مجموعات: كليك يمين على Inbox > New Folder، وحط المجلدات الفرعية تحته.",
    "en": "Nest folders under Inbox.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعرف الرسالة رايحة فين بقاعدة: جرّب القاعدة على رسالة واحدة قبل ما تشغلها على الكل.",
    "en": "Test a rule on one message before running it widely.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تمنع قاعدة غلط، ابدأ بـ Move to folder بدل Delete، وانت بتشوف النتيجة.",
    "en": "Start a new rule with Move, not Delete.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعمل قاعدة على موضوع معين: اختار كلمة في الموضوع > Home > Rules > Create Rule > Subject contains.",
    "en": "Rules can key on subject words.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تخلي رسايل المدير تنبّهك: Create Rule > Display in the New Item Alert window.",
    "en": "A rule can show a new-item alert.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعرف القواعد اللي شغالة على حسابك: File > Manage Rules & Alerts، وفيها قائمة كاملة.",
    "en": "File > Manage Rules & Alerts lists them.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "File > Manage Rules & Alerts"
   },
   {
    "ar": "عشان تنسخ قاعدة لحساب تاني: في Manage Rules & Alerts > Copy، وبعدها Change Folder.",
    "en": "Copy a rule and change its folder.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Manage Rules & Alerts > Copy"
   },
   {
    "ar": "لو القاعدة مش شغالة، اتأكد إنها مفعّلة ومفيش قاعدة قبلها بـ Stop Processing.",
    "en": "Check the rule is enabled and nothing stops before it.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "الرسايل المهمة في الشغل يفضل تفضل في Inbox أو مجلد متابعة، مش تختفي في مجلد بعيد.",
    "en": "Keep work-critical mail visible.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعمل مجلد أرشيف شهري: Archive2026-01 وArchive2026-02، وبيسهل البحث بعدين.",
    "en": "Monthly archive folders make searching easy.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تنقل رسايل كتير مرة واحدة: علم على المدى > Ctrl+Shift+V، واختار المجلد.",
    "en": "Select a range and Ctrl+Shift+V.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تخلي عمود الحجم ظاهر: View > Add Columns > Size، وبتشوف المرفقات الكبيرة.",
    "en": "View > Add Columns > Size.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "View > Add Columns"
   },
   {
    "ar": "لو صندوقك قرب يمتلئ، رتب حسب Size ونزّل المرفقات الكبيرة أو امسحها.",
    "en": "Sort by Size to find the big items.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعمل Clean Up Folder: Home > Clean Up > Clean Up Folder، وبيشيل النسخ المكررة.",
    "en": "Clean Up Folder removes duplicate copies.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3",
    "path": "Home > Clean Up"
   },
   {
    "ar": "قبل Clean Up Folder، خد بالك إنه بيمسح الرسايل اللي فيها نفس النص، فراجعه على مجلد تجريبي الأول.",
    "en": "Try Clean Up on a test folder first.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تصنّف رسالة كمهمة: اسحبها لـ Tasks، أو Home > Follow Up > Add Reminder.",
    "en": "Drag to Tasks or add a reminder.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تحوّل رسالة لموعد: اسحبها لـ Calendar، وبتفتح كموعد فيه نص الرسالة.",
    "en": "Drag a message to Calendar to make an appointment.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تعمل مجلد للحاجات اللي مستنية رد: Waiting، وبتحط فيه كل رسالة مستنية إجابة.",
    "en": "A Waiting folder tracks replies you owe or expect.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "عشان تنضّف Inbox كل يوم خمس دقايق: امسح، انقل، علّم كمتابعة، واقفل.",
    "en": "Five minutes a day keeps the Inbox usable.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   },
   {
    "ar": "لو المجلدات كترت وبقيت مش لاقي حاجة، رجّع التنظيم لخمس مجلدات أساسية بس.",
    "en": "Five core folders beat thirty unused ones.",
    "kind": "step",
    "topic": "المجلدات والقواعد والتنظيم",
    "lesson": "o3"
   }
  ],
  "calendar": [
   {
    "ar": "عشان تفتح التقويم: Ctrl+2، أو كليك على أيقونة التقويم تحت.",
    "en": "Ctrl+2 opens Calendar.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Ctrl+2"
   },
   {
    "ar": "عشان تعمل موعد: Ctrl+Shift+A، وبيتفتح على التاريخ والوقت المحدد.",
    "en": "Ctrl+Shift+A makes an appointment.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Ctrl+Shift+A"
   },
   {
    "ar": "عشان تعمل اجتماع وتدعو ناس: Ctrl+Shift+Q، وبيفتح نافذة فيها Attendees.",
    "en": "Ctrl+Shift+Q makes a meeting with attendees.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Ctrl+Shift+Q"
   },
   {
    "ar": "الموعد (Appointment) على تقويمك بس، والاجتماع (Meeting) بيتبعت دعوة لناس تانية.",
    "en": "An appointment is yours; a meeting invites others.",
    "kind": "def",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تدعو حد لاجتماع: في خانة To اكتب الإيميل أو اختار من جهات الاتصال.",
    "en": "Add attendees in the To box.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تشوف أوقات الناس فاضية إمتى: Meeting > Scheduling Assistant.",
    "en": "Scheduling Assistant shows everyone's availability.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Meeting > Scheduling Assistant"
   },
   {
    "ar": "في Scheduling Assistant، الخطوط الخضرا فاضي، والزرقا مشغول، والرمادية بره ساعات العمل.",
    "en": "Green is free, blue busy, grey outside work hours.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تختار قاعة اجتماعات: Rooms، وبتضيفها كأنها مشارك.",
    "en": "Add a room like an attendee.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Meeting > Rooms"
   },
   {
    "ar": "عشان تخلي الموعد متكرر: Meeting > Recurrence، وتحدد يومي أو أسبوعي أو شهري وعدد المرات.",
    "en": "Recurrence sets a repeating event.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Meeting > Recurrence"
   },
   {
    "ar": "لما تعدّل موعد متكرر، أوتلوك بيسألك: السلسلة كلها ولا النسخة دي بس.",
    "en": "Editing a series asks: this occurrence or the whole series.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تعمل موعد ليوم كامل: علم على All day event، وبيظهر في الشريط العلوي.",
    "en": "All day event sits in the top band.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تعرض يومين أو أسبوع: View > Day أو Work Week أو Week أو Month.",
    "en": "View > Day / Work Week / Week / Month.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "View > Day/Week/Month"
   },
   {
    "ar": "Schedule View بيعرض تقويمك وتقويم اللي معاك جنب بعض بالعرض الأفقي.",
    "en": "Schedule View lines up several calendars horizontally.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "View > Schedule View"
   },
   {
    "ar": "عشان تقارن تقويمين فوق بعض: علم على Overlay في تبويب التقويم.",
    "en": "Overlay stacks two calendars.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Calendar > Overlay"
   },
   {
    "ar": "عشان تغيّر حالة الموعد: Show As > Free أو Tentative أو Busy أو Out of Office.",
    "en": "Show As: Free, Tentative, Busy, Out of Office.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "لو عايز الناس تعرف إنك في أجازة، اختار Out of Office مش Busy.",
    "en": "Use Out of Office for leave, not Busy.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تخلي الموعد خاص: Private، وباقي الناس تشوف إنك مشغول بس.",
    "en": "Private hides the details from others.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تضيف تنبيه: Reminder، وبتحدد قبل الموعد بكام دقيقة.",
    "en": "A reminder alerts you before the event.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تغيّر التنبيه الافتراضي: File > Options > Calendar > Calendar options > Default reminders.",
    "en": "File > Options > Calendar sets the default reminder.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "File > Options > Calendar"
   },
   {
    "ar": "عشان تحدّد ساعات العمل: File > Options > Calendar > Work time، وبتحدد الأيام والساعات.",
    "en": "Work time sets the working hours.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "File > Options > Calendar > Work time"
   },
   {
    "ar": "عشان تضيف بلد تانية: File > Options > Calendar > Time zones > Show a second time zone.",
    "en": "A second time zone helps with remote teams.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "File > Options > Calendar"
   },
   {
    "ar": "في الاجتماع، ضيف المرفقات والملاحظات في نفس النافذة قبل ما تبعت الدعوة.",
    "en": "Add attachments and an agenda before sending.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تشوف مين رد: افتح الاجتماع من التقويم > Tracking، وفيها حالة كل مشارك.",
    "en": "The Tracking tab shows every response.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Meeting > Tracking"
   },
   {
    "ar": "الردود: Accept أو Tentative أو Decline، وبتقدر تضيف تعليق قبل الإرسال.",
    "en": "Accept, Tentative, Decline.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تقترح وقت تاني: Propose New Time، وبيروح للمنظّم كاقتراح.",
    "en": "Propose New Time sends an alternative.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Meeting > Propose New Time"
   },
   {
    "ar": "الموافقة على دعوة بتحط الموعد في تقويمك، والرفض بيشيله.",
    "en": "Accept adds it; Decline removes it.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "لو قبلت دعوة واتغير ميعادها، أوتلوك بيحدّث الموعد تلقائياً.",
    "en": "Accepted meetings update when the organiser changes them.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تلغي اجتماع انت منظّمه: افتحه > Cancel Meeting، وبيتبعت إلغاء للكل.",
    "en": "Cancel Meeting notifies everyone.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "لو انت مش المنظّم، تقدر ترفض أو تسيب المنصب بس، مش تلغي الاجتماع.",
    "en": "Only the organiser can cancel the meeting.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تحوّل الدعوة لشخص تاني: Forward، مع ملاحظة إنه مش هيبقى مشارك رسمي.",
    "en": "Forwarding an invitation does not make them a participant.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تحجز وقت تركيز: اعمل موعد Show As = Busy اسمه Focus Time.",
    "en": "Block focus time as Busy.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تنقل موعد: اسحبه لمكان جديد، أو افتحه وعدّل الوقت.",
    "en": "Drag to move an event.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تعمل نسخة من موعد: Ctrl+اسحب، وبتطلع نسخة بنفس التفاصيل.",
    "en": "Ctrl+drag copies an event.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تطبع التقويم: File > Print، واختار Weekly Style أو Monthly Style.",
    "en": "File > Print offers weekly and monthly styles.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "File > Print"
   },
   {
    "ar": "عشان تشوف التقويم في الإيميل: Calendar Peek بيظهر لما تحط الماوس على أيقونة التقويم.",
    "en": "Calendar Peek shows it without switching module.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تبحث في التقويم: خانة البحث في تبويب التقويم، وتقدر تدور بكلمة في الموضوع.",
    "en": "The search box works in Calendar too.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تضيف عطلات رسمية: File > Options > Calendar > Add Holidays.",
    "en": "File > Options > Calendar > Add Holidays.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "File > Options > Calendar > Add Holidays"
   },
   {
    "ar": "عشان تصنّف المواعيد: Categorize، زي محاضرات واجتماعات وإجازات بألوان مختلفة.",
    "en": "Categorize appointments by colour.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تعمل مجموعة تقويمات: Calendar Groups > Create New Calendar Group، وتجمع فيها تقويمات الفريق.",
    "en": "Calendar Groups collect team calendars.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Calendar Groups"
   },
   {
    "ar": "عشان تفتح تقويم حد تاني: Open Calendar > From Address Book، وبيظهر جنب تقويمك.",
    "en": "Open Calendar > From Address Book.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Open Calendar"
   },
   {
    "ar": "لو مش شايف تفاصيل تقويم زميلك، ده صلاحيات مشاركة، وبيتحدد من عنده.",
    "en": "Missing details are a sharing permission.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تشارك تقويمك: Home > Share Calendar، وبتحدد الشخص وصلاحية العرض.",
    "en": "Share Calendar sets what others can see.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Home > Share Calendar"
   },
   {
    "ar": "عشان تبعت مواعيدك كصورة أو جدول: Home > E-mail Calendar، وبتختار المدى والتفاصيل.",
    "en": "E-mail Calendar sends a snapshot.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "Home > E-mail Calendar"
   },
   {
    "ar": "عشان تصدّر التقويم: File > Save Calendar، وبيتحفظ كملف .ics.",
    "en": "File > Save Calendar exports .ics.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "File > Save Calendar"
   },
   {
    "ar": "عشان تستورد تقويم من ملف .ics: File > Open & Export > Import an iCalendar (.ics).",
    "en": "File > Open & Export > Import an iCalendar.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6",
    "path": "File > Open & Export"
   },
   {
    "ar": "عشان تخلي الموعد متاح للكل من غير دعوة: Publish Online أو Share، حسب نوع الحساب.",
    "en": "Publishing depends on the account type.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "قبل ما تعمل اجتماع، اسأل نفسك: ينفع إيميل؟ الاجتماع بياكل وقت كل الحاضرين.",
    "en": "Ask whether an email would do instead.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "خلي مدة الاجتماع 25 أو 50 دقيقة بدل 30 و60، وده بيدي مساحة تنفس بين الاجتماعات.",
    "en": "25 and 50 minute meetings leave breathing room.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "في الدعوة، اكتب هدف الاجتماع وجدول الأعمال، عشان الناس تيجي مستعدة.",
    "en": "Put the goal and agenda in the invitation.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "لو الاجتماع هيبقى أونلاين، حط رابط الاجتماع في المكان المخصص أو في نص الدعوة.",
    "en": "Put the online meeting link in the invitation.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تعرف الناس هتوصل إمتى: في الرد بتقدر تكتب تعليق، وبيظهر للمنظّم في Tracking.",
    "en": "Responses with comments show on the Tracking tab.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "لو الموعد اتأجل، حدّثه من التقويم عشان الدعوات تتحدث تلقائياً، مش تبعت إيميل جديد.",
    "en": "Update the event so invitations refresh.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تعمل موعد أسبوعي ثابت: Recurrence > Weekly > كل يوم أحد، وعدد المرات أو بدون نهاية.",
    "en": "Weekly recurrence with an end date.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "لو نسيت تحدد نهاية للتكرار، السلسلة بتفضل للأبد؛ راجع Recurrence وحدد النهاية.",
    "en": "A series without an end repeats forever.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تحذف موعد متكرر: Delete > Delete Occurrence أو Delete Series.",
    "en": "Delete one occurrence or the whole series.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "لو المواعيد كتير ومش لاحق، ابدأ بتقصير المدد وتقليل عدد الحاضرين.",
    "en": "Shorter meetings with fewer people.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "في التقويم، اللون بيساعد: اجتماعات بلون، تدريب بلون، إجازة بلون تالت.",
    "en": "Colour-code meeting types.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تضيف مهمة للتقويم: اسحبها من Tasks للتقويم، وبتظهر كموعد.",
    "en": "Drag a task onto the calendar.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "قبل ما تقبل دعوة، شوف هل فيه تعارض: أوتلوك بيعرض التعارض في نفس النافذة.",
    "en": "Outlook shows conflicts before you accept.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "لو قبلت دعوة بالغلط، افتحها واختار Decline، وده بيبلّغ المنظّم.",
    "en": "Decline notifies the organiser.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "عشان تعمل موعد من رسالة: اسحب الرسالة لتبويب التقويم، وبيتحول لموعد فيه نصها.",
    "en": "Drag an email to Calendar.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   },
   {
    "ar": "لو بتشتغل مع فريق في بلد تاني، فعّل الساعة التانية واكتب المواعيد بالتوقيت المحلي للطرفين.",
    "en": "Show a second time zone and state both times.",
    "kind": "step",
    "topic": "التقويم والمواعيد والاجتماعات",
    "lesson": "o6"
   }
  ],
  "people": [
   {
    "ar": "وحدة People (Ctrl+4) فيها جهات الاتصال ومجموعاتها.",
    "en": "Ctrl+4 opens People.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Ctrl+4"
   },
   {
    "ar": "عشان تضيف جهة اتصال: Ctrl+Shift+C، واكتب الاسم والإيميل والتليفون.",
    "en": "Ctrl+Shift+C adds a contact.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Ctrl+Shift+C"
   },
   {
    "ar": "عشان تضيف مرسل رسالة لجهات الاتصال: كليك يمين على اسمه > Add to Outlook Contacts.",
    "en": "Right-click the sender > Add to Outlook Contacts.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "right-click > Add to Outlook Contacts"
   },
   {
    "ar": "جهة الاتصال فيها حقول كتير: الاسم الأول والأخير، الشركة، الوظيفة، التليفون، والعنوان.",
    "en": "A contact holds name, company, phones, address, notes.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "خانة Notes مفيدة تسجل فيها أي معلومة عن الشخص، زي إنه بيفضل الاتصال بعد الضهر.",
    "en": "Notes hold the small facts you would otherwise forget.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تضيف صورة لجهة اتصال: دبل كليك على الصورة > Add Picture.",
    "en": "Add Picture on the contact card.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "Contact Card بتظهر لما تحط الماوس على الاسم في رسالة، وفيها الإيميل والتليفون بسرعة.",
    "en": "The contact card appears on hover.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تعمل مجموعة: Ctrl+Shift+L، وسمّيها زي team_alhayat، وبعدها Add Members.",
    "en": "Ctrl+Shift+L makes a contact group.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Ctrl+Shift+L"
   },
   {
    "ar": "المجموعة بتوفر وقت، لكن لو حد فيها اتغير لازم تعدّلها، مش تعتمد على الذاكرة.",
    "en": "Update the group when a member changes.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "في الرسالة، اضغط السهم جنب اسم المجموعة واختار Expand عشان تشوف الأعضاء وتتأكد.",
    "en": "Expand shows the members before you send.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تصنّف جهات الاتصال: Categorize، زي موردين وطلبة وزملاء.",
    "en": "Categorize contacts by relationship.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Home > Categorize"
   },
   {
    "ar": "عشان تلاقي حد بسرعة: اكتب حرفين في خانة البحث في People.",
    "en": "The People search box finds by name.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تشوف جهات الاتصال في قائمة: View > List View، وبتفرز بالأعمدة.",
    "en": "View > List View sorts by column.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "View > List View"
   },
   {
    "ar": "Address Book (Ctrl+Shift+B) بيوريك جهات الاتصال والجالوبال ليست بتاعة الشركة.",
    "en": "Ctrl+Shift+B opens the address book.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Ctrl+Shift+B"
   },
   {
    "ar": "عشان تحفظ جهة اتصال كملف: افتحها > File > Save As > vCard Files (.vcf).",
    "en": "Save a contact as .vcf.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "File > Save As > vCard"
   },
   {
    "ar": "عشان تبعت جهة اتصال لحد: Forward Contact، أو Insert > Outlook Item في رسالة.",
    "en": "Forward Contact sends the card.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تستورد جهات اتصال من ملف CSV: File > Open & Export > Import/Export > Import from another program.",
    "en": "File > Open & Export > Import/Export.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "File > Open & Export"
   },
   {
    "ar": "قبل الاستيراد، اربط الأعمدة صح: الاسم في Name، والإيميل في E-mail Address.",
    "en": "Map the columns before importing.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "لو عندك جهات اتصال مكررة، رتب List View بالاسم وامسح المكرر يدوي — أوتلوك مابيدمجهمش لوحده.",
    "en": "Outlook does not merge duplicates automatically.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تعمل دمج بريدي من جهات الاتصال: Word > Mailings > Select Recipients > Choose from Outlook Contacts.",
    "en": "Word Mailings uses Outlook contacts.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Word > Mailings > Select Recipients"
   },
   {
    "ar": "المهام: Ctrl+Shift+K بيعمل مهمة جديدة.",
    "en": "Ctrl+Shift+K makes a task.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Ctrl+Shift+K"
   },
   {
    "ar": "المهمة فيها: الموضوع، البداية، الاستحقاق، الحالة، النسبة المنجزة، والتنبيه.",
    "en": "A task holds subject, start, due, status, percent, reminder.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "To-Do List بتجمع المهام والرسايل اللي عليها علامة متابعة في مكان واحد.",
    "en": "The To-Do List collects tasks and flagged mail.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Ctrl+4 > To-Do List"
   },
   {
    "ar": "عشان تحوّل رسالة لمهمة: اسحبها لـ Tasks، وبتتحول لمهمة فيها نص الرسالة.",
    "en": "Drag a message to Tasks.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تعلّم مهمة كاملة: علم عليها واضغط Mark Complete، وبتختفي من القائمة النشطة.",
    "en": "Mark Complete closes the task.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Home > Mark Complete"
   },
   {
    "ar": "عشان مهمة تتكرر: Task > Recurrence، زي تقرير أسبوعي كل خميس.",
    "en": "Recurrence repeats a task.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Task > Recurrence"
   },
   {
    "ar": "عشان تسند مهمة لزميل (في Exchange): Task > Assign Task، وبتبعتله طلب.",
    "en": "Assign Task sends a task request.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Task > Assign Task"
   },
   {
    "ar": "لما تسند مهمة، مابتقدرش تعدّلها عندك بعد كده؛ بتبقى عند الشخص التاني.",
    "en": "An assigned task belongs to the assignee.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تتابع شغل حد: ابعتله Task Request واطلب تحديث، بدل ما تسأله كل يوم.",
    "en": "Task requests reduce status chasing.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تعمل تنبيه لمهمة: Reminder، وحدد التاريخ والوقت.",
    "en": "A reminder on the task.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تصنّف المهام: Categorize، زي إداري وتدريب ومتابعة.",
    "en": "Categorize tasks.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تشوف المهام المتأخرة: View > Overdue Tasks، أو رتب بعمود Due Date.",
    "en": "Sort by Due Date to see overdue work.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تخلي المهام ظاهرة وانت في البريد: View > To-Do Bar > Tasks.",
    "en": "View > To-Do Bar > Tasks.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "View > To-Do Bar"
   },
   {
    "ar": "To-Do Bar بيعرض كمان التقويم والرسايل المعلّمة في عمود على اليمين.",
    "en": "The To-Do Bar shows calendar and flagged mail.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تحدد مهمة كمهمة شخصية: Private، عشان ماتظهرش لحد بيشوف تقويمك.",
    "en": "Private hides the task details.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "لو مهمة كبيرة، قسمها لمهام صغيرة بتاريخ استحقاق لكل واحدة.",
    "en": "Split big tasks into smaller dated ones.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تشوف المهام حسب الشخص: Group by > Contacts، وبتعرف كل شخص مستني إيه منك.",
    "en": "Group tasks by contact.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "خلي أسماء المهام أفعال واضحة: \"ابعت تقرير الحضور\" أفضل من \"تقرير\".",
    "en": "Start task names with a verb.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تمسح مهمة: علم عليها > Delete، وبتروح للمحذوفات زي الرسايل.",
    "en": "Delete moves it to Deleted Items.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان ترجع مهمة اتمسحت: Deleted Items > Recover Deleted Items.",
    "en": "Recover Deleted Items brings it back.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7",
    "path": "Deleted Items"
   },
   {
    "ar": "لو بتستخدم أوتلوك على أكتر من جهاز، المهام بتتزامن مع السيرفر في حسابات Exchange.",
    "en": "Tasks sync through Exchange accounts.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "في جهات الاتصال، خانة Company مفيدة لو بتتعامل مع شركات، وتقدر تجمّع حسبها.",
    "en": "Company groups contacts by organisation.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تشوف كل رسايل شخص معين: افتح جهة الاتصال > Activities، أو ابحث بإيميله.",
    "en": "Contact Activities lists the related items.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تضيف رقم تليفون تاني: Phone numbers فيها Business وHome وMobile وOther.",
    "en": "Several phone fields are available.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "لو بتستخدم جهة الاتصال على الموبايل، تأكد إنها متزامنة مع الحساب مش محفوظة على الجهاز بس.",
    "en": "Keep contacts on the account, not the device only.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "في مقابلة أو اجتماع، سجّل اسم الشخص وشركته في جهة اتصال بعد اللقاء مباشرة.",
    "en": "Record the contact right after meeting someone.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "قبل ما تبعت لمجموعة كبيرة، راجع الأعضاء: مجموعة قديمة ممكن يبقى فيها ناس مش المفروض تشوف الرسالة.",
    "en": "Review old group membership before sending.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تعمل مجموعة موردين: Contact Group منفصلة، وبتحطها في Bcc لما تبعت للكل.",
    "en": "Suppliers in their own group, sent via Bcc.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   },
   {
    "ar": "عشان تحتفظ بسجل: خلي Notes في جهة الاتصال فيها ملخص آخر تواصل مع الشخص.",
    "en": "Keep a short contact history in Notes.",
    "kind": "step",
    "topic": "الأشخاص والمهام",
    "lesson": "o7"
   }
  ],
  "search": [
   {
    "ar": "البحث السريع: Ctrl+E بيروح لخانة البحث، واكتب أي كلمة، وEnter.",
    "en": "Ctrl+E focuses the search box.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5",
    "path": "Ctrl+E"
   },
   {
    "ar": "البحث بيدور في المجلد الحالي افتراضياً، فلو مش لاقي حاجة غيّر النطاق.",
    "en": "Search starts in the current folder.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "النطاق: Search tab > Scope، واختار Current Folder أو All Folders أو All Outlook Items.",
    "en": "Scope: Current Folder, All Folders, All Outlook Items.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5",
    "path": "Search > Scope"
   },
   {
    "ar": "عشان تلاقي مرفق: اكتب hasattachment:yes في خانة البحث.",
    "en": "hasattachment:yes finds attachments.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور على مرسل: from:ahmed@example.com أو from:Ahmed.",
    "en": "from: filters by sender.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور على مستلم: to:ahmed@example.com.",
    "en": "to: filters by recipient.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور في الموضوع بس: subject:فاتورة.",
    "en": "subject: searches the subject only.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور في نص الرسالة: body:\"كلمة محددة\".",
    "en": "body: searches the message text.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور في فترة: received:>=01/05/2026، أو received:this week.",
    "en": "received:>=01/05/2026 filters by date.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور في المرسل: sent:last month.",
    "en": "sent: filters by send date.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تجمع شرطين: from:ahmed AND subject:تقرير، والـ AND مش لازم تتكتب، لأنها ضمنية.",
    "en": "Conditions are ANDed by default.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور على واحد من اتنين: from:ahmed OR from:mona، والـ OR لازم تكون حروف كبيرة.",
    "en": "OR must be in capitals.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تستبعد حاجة: NOT كلمة، أو -كلمة.",
    "en": "NOT or a minus sign excludes a term.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور على جملة بالظبط: حطها بين علامتي تنصيص \"تقرير الحضور الشهري\".",
    "en": "Quotes search an exact phrase.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور على رسالة عليها تصنيف: category:Red، أو اسم التصنيف اللي انت عملته.",
    "en": "category: filters by colour category.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تلاقي الرسايل المهمة: importance:high.",
    "en": "importance:high filters by priority.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تلاقي اللي عليه علامة: followupflag:followup.",
    "en": "followupflag:followup finds flagged mail.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "Search tab فيه أزرار Refine: From وSubject وHas Attachments وCc وCategory.",
    "en": "The Refine group builds the query for you.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5",
    "path": "Search > Refine"
   },
   {
    "ar": "زر This Week أو This Month في Refine بيضيف شرط تاريخ بسرعة.",
    "en": "Refine adds date conditions.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تمسح البحث وترجع للقائمة: Esc، أو علامة X في خانة البحث.",
    "en": "Esc clears the search.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5",
    "path": "Esc"
   },
   {
    "ar": "نتايج البحث بتظهر في نفس القائمة، وبتقدر تفرزها وتجمعها زي أي مجلد.",
    "en": "Results sort and group like any list.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تحفظ بحث بتكرره: بعد البحث > Search tab > Search Folder.",
    "en": "Search > Search Folder saves the query.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5",
    "path": "Search > Search Folder"
   },
   {
    "ar": "عشان تشوف آخر عمليات بحث: اضغط في خانة البحث الفاضية، وبتظهر قائمة Recent Searches.",
    "en": "Recent Searches appears in the empty search box.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تبحث بحث متقدم: Ctrl+Shift+F، وبتفتح نافذة Advanced Find بتبويبات.",
    "en": "Ctrl+Shift+F opens Advanced Find.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5",
    "path": "Ctrl+Shift+F"
   },
   {
    "ar": "في Advanced Find، تبويب Messages فيه From وSent To وSubject وBody.",
    "en": "Advanced Find has Messages, More Choices and Advanced tabs.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "تبويب More Choices فيه Size وOnly items with attachments وCategory.",
    "en": "More Choices filters size and attachments.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "تبويب Advanced بيسمح بشرط زي contains \"تقرير\" على حقل معين.",
    "en": "The Advanced tab builds field conditions.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "لو محتاج wildcard، استخدم Advanced Find مش البحث السريع.",
    "en": "Use Advanced Find when you need wildcards.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور في التقويم: روح لتبويب التقويم واكتب في خانة البحث، وبيبحث في المواعيد.",
    "en": "Calendar has its own search box.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور في جهات الاتصال: تبويب People > خانة البحث.",
    "en": "People has its own search box.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "لو بتدور في أكتر من حساب، اتأكد إن النطاق All Mailboxes أو All Outlook Items.",
    "en": "Choose All Mailboxes to search every account.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "البحث بيعتمد على فهرس ويندوز، فلو النتيجة ناقصة ممكن الفهرس محتاج إعادة بناء.",
    "en": "Search uses the Windows index.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تراجع إعدادات الفهرس: File > Options > Search > Indexing Options.",
    "en": "File > Options > Search > Indexing Options.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5",
    "path": "File > Options > Search"
   },
   {
    "ar": "في Indexing Options > Advanced، فيه Rebuild لإعادة بناء الفهرس، وبياخد وقت.",
    "en": "Rebuild restarts indexing and takes time.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان البحث يشمل محتوى المرفقات: في Indexing Options، تأكد إن Outlook ومكان البريد متحددين.",
    "en": "Include Outlook in the indexed locations.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "لو رسالة جديدة مش بتظهر في البحث، استنى دقايق لحد ما الفهرس يتحدث.",
    "en": "New mail appears in search after indexing catches up.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور على رسالة بعتها: افتح Sent Items أو استخدم sent: في البحث.",
    "en": "Search Sent Items with sent:.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تلاقي رسالة في المحذوفات: لازم تفتح مجلد Deleted Items وتبحث جوّاه.",
    "en": "Search inside Deleted Items explicitly.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تلاقي رسالة في الأرشيف: افتح مجلد Archive وابحث، أو استخدم All Outlook Items.",
    "en": "Search the Archive folder or All Outlook Items.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تلاقي رسايل بمرفق PDF: hasattachment:yes pdf.",
    "en": "hasattachment:yes pdf.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تلاقي رسايل أكبر من حجم معين: استخدم Advanced Find > Size > greater than.",
    "en": "Advanced Find filters by size.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تلاقي كل رسايل موضوع معين، اكتب كلمة من الموضوع، وبعدها فعّل Show as Conversations.",
    "en": "Combine search with conversation view.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "لو البحث بيرجع نتايج كتير، ضيف شرط تاريخ أو مرسل بدل ما تدور بكلمة عامة.",
    "en": "Add a sender or date condition to narrow results.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "لو البحث مش بيرجع حاجة خالص، جرّب كلمة واحدة بس، لأن الجملة الطويلة بتضيّق النتيجة.",
    "en": "Start with one word, then narrow.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "البحث مش حساس لحالة الحروف، فـ Ahmed وahmed زي بعض.",
    "en": "Search ignores case.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تدور على رقم فاتورة: اكتب الرقم كامل بين علامتي تنصيص، لأن الأرقام ممكن تتقسم.",
    "en": "Quote an invoice number.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "في التقويم، البحث بيشتغل على الموضوع والمكان والأشخاص.",
    "en": "Calendar search covers subject, location and people.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تلاقي ميعاد فات: غيّر عرض التقويم لفترة أوسع قبل البحث، أو استخدم All Outlook Items.",
    "en": "Widen the calendar range before searching.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "عشان تنقل نتيجة بحث لمجلد: علم على النتايج > Ctrl+Shift+V، واختار المجلد.",
    "en": "Select results and move them.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "Search Folder أسرع من البحث المتكرر، لأنه بيفضل موجود في لوحة المجلدات.",
    "en": "A search folder saves repeated searching.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "خلي أسماء المرفقات واضحة من الأول (فاتورة_مايو.pdf)، عشان البحث بعدين يبقى سهل.",
    "en": "Clear attachment names make search easier later.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   },
   {
    "ar": "لو بتدور على رسالة مهمة وضاعت، اسأل نفسك: مين المرسل؟ إمتى تقريباً؟ فيه مرفق؟ وابحث بالثلاثة.",
    "en": "Search by sender, rough date and attachment.",
    "kind": "step",
    "topic": "البحث في أوتلوك",
    "lesson": "o5"
   }
  ],
  "settings": [
   {
    "ar": "كل الإعدادات في مكان واحد: File > Options، وكل قسم فيه تبويب.",
    "en": "File > Options holds every setting.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options"
   },
   {
    "ar": "عشان تغيّر خط الرسايل الجديدة: File > Options > Mail > Stationery and Fonts.",
    "en": "File > Options > Mail > Stationery and Fonts.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Mail"
   },
   {
    "ar": "عشان تمسح قائمة الاقتراحات اللي بتظهر وانت بتكتب إيميل: Options > Mail > Empty Auto-Complete List.",
    "en": "Empty Auto-Complete List clears the suggestions.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Mail"
   },
   {
    "ar": "لو بعتت لحد غلط بسبب اقتراح قديم، امسح الاقتراح من نفس القائمة.",
    "en": "An old suggestion is a common cause of wrong recipients.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "عشان تحدد إن الرسالة تتبعت فوراً لما تضغط Send: Options > Mail > Send messages immediately when connected.",
    "en": "Send immediately when connected.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Mail"
   },
   {
    "ar": "عشان تفرّغ المحذوفات عند الخروج: Options > Advanced > Empty Deleted Items folders when exiting Outlook.",
    "en": "Empty Deleted Items on exit.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Advanced"
   },
   {
    "ar": "عشان توقف تنبيهات سطح المكتب: Options > Mail > Message arrival، وشيل علامة Desktop Alert.",
    "en": "Turn desktop alerts off in Message arrival.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Mail"
   },
   {
    "ar": "عشان الرسالة تتحول مقروءة بعد ثواني من العرض: Options > Mail > Reading Pane > Mark items as read.",
    "en": "Reading Pane marks items read after a delay.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Mail"
   },
   {
    "ar": "لو مش عايز الرسالة تتحول مقروءة بمجرد ما تحددها، خلي الخيار على \"بعد العرض\" مش \"عند التحديد\".",
    "en": "Choose after display, not on selection.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "عشان تختار إن الردود تفتح في نافذة منفصلة: Options > Mail > Replies and forwards > Open replies in a new window.",
    "en": "Open replies in a new window.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Mail"
   },
   {
    "ar": "عشان تحفظ نسخة من كل رسالة في Sent Items: Options > Mail > Save messages > Save copies of messages in the Sent Items folder.",
    "en": "Save copies in Sent Items.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Mail"
   },
   {
    "ar": "عشان تحدد الأهمية الافتراضية: Normal أفضل من High دايماً، لأن High المتكرر بيفقد معناه.",
    "en": "Keep Normal as the default importance.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "عشان تطلب إشعار قراءة لكل الرسايل: Options > Mail > Tracking، بس الأفضل تطلبه لما تحتاجه بس.",
    "en": "Request read receipts only when needed.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Mail > Tracking"
   },
   {
    "ar": "عشان تختار إن أوتلوك يسألك تأكيد قبل الحذف النهائي: Options > Advanced > Confirm before deleting.",
    "en": "Confirm before deleting.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Advanced"
   },
   {
    "ar": "عشان تغيّر ساعات العمل والتنبيهات: File > Options > Calendar.",
    "en": "File > Options > Calendar.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Calendar"
   },
   {
    "ar": "عشان تشوف أرقام الأسابيع: Options > Calendar > Show week numbers in the month view.",
    "en": "Show week numbers.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Calendar"
   },
   {
    "ar": "عشان تغيّر لغة الواجهة للعربي: File > Options > Language > Office display language.",
    "en": "File > Options > Language sets the UI language.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Language"
   },
   {
    "ar": "عشان تضيف لغة تحرير عربية: نفس النافذة > Office authoring languages > Add a Language.",
    "en": "Add Arabic as an authoring language.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "عشان تغيّر شكل أوفيس كله (فاتح أو غامق): File > Options > General > Office Theme.",
    "en": "Office Theme sets light or dark.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > General"
   },
   {
    "ar": "عشان تشوف مساحة الصندوق: File > Info، ولو قربت تمتلئ امسح المرفقات الكبيرة.",
    "en": "File > Info shows mailbox usage.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Info"
   },
   {
    "ar": "عشان تشتغل على نسخة محلية أسرع: Account Settings > Change > Use Cached Exchange Mode.",
    "en": "Cached Exchange Mode keeps a local copy.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Account Settings"
   },
   {
    "ar": "عشان توقف التحميل للعمل أوفلاين: Send/Receive > Work Offline، وترجع بنفس الزر.",
    "en": "Work Offline toggles offline mode.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "Send/Receive > Work Offline"
   },
   {
    "ar": "عشان تتحكم في الإضافات: File > Options > Add-ins، وشيل أي إضافة مش محتاجها لأنها بت slows أوتلوك.",
    "en": "File > Options > Add-ins manages add-ins.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Add-ins"
   },
   {
    "ar": "عشان تمنع الماكرو من ملفات خارجية: File > Options > Trust Center > Trust Center Settings.",
    "en": "Trust Center controls macros and links.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8",
    "path": "File > Options > Trust Center"
   },
   {
    "ar": "عشان تعمل بروفايل جديد لو الحساب باظ: Control Panel > Mail > Show Profiles.",
    "en": "Control Panel > Mail manages profiles.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "قبل ما تغير إعدادات كتير، اعرف إن أوتلوك بيحفظها للحساب، فالتغيير بيأثر على كل الرسايل.",
    "en": "Settings apply to the whole account.",
    "kind": "step",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "أدب البريد الأول: الرد في خلال 24 ساعة، ولو مش هتقدر، ابعت سطر واحد يقول إنك هترد.",
    "en": "Reply within a day, or acknowledge.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "ماتكتبش بالحروف الكبيرة كلها، لأنها بتتقري كصراخ.",
    "en": "Avoid writing in all capitals.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "الموضوع المحدد بيوفر وقت الطرف التاني: \"موعد تدريب الخميس 5/12\" أوضح من \"سؤال\".",
    "en": "A specific subject saves the reader time.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "في المجموعات الكبيرة حط العناوين في Bcc، عشان ماتكشفش إيميلات الناس.",
    "en": "Use Bcc for large groups.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "قبل Reply All، اسأل: كل الناس دي محتاجة الرد فعلاً؟",
    "en": "Ask whether everyone needs your reply.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "سمّي المرفق باسم واضح، واذكره في نص الرسالة، عشان المستلم يلاقيه بسرعة.",
    "en": "Name attachments clearly and mention them in the text.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "الرسالة الرسمية: تحية، سبب، طلب، شكر، توقيع. وماتكتبش فقرة طويلة واحدة.",
    "en": "Greeting, reason, request, thanks, signature.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "في الشكوى، اكتب الحقائق والتواريخ، وسيب المشاعر بره الرسالة.",
    "en": "Complaints carry facts and dates, not feelings.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "ماتفتحش مرفقات مش متوقعها من مرسل غريب، حتى لو الرسالة بتبان رسمية.",
    "en": "Do not open unexpected attachments from strangers.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "لو الرسالة بتطلب كلمة سر أو بيانات بنكية، ده غالباً تصيّد؛ تحقق بالتليفون مش بالرد.",
    "en": "Never send passwords or bank details by email.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "خلي التوقيع قصير: الاسم والوظيفة والتليفون، من غير صور كبيرة.",
    "en": "Keep signatures short.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "لو الرسالة طويلة، ابدأ بملخص سطرين في الأول، وبعدها التفاصيل.",
    "en": "Put a two-line summary at the top of a long email.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   },
   {
    "ar": "قبل الإرسال، اقرا الرسالة مرة واحدة كأنك المستلم: هل الطلب واضح؟",
    "en": "Read it once as the recipient would.",
    "kind": "rule",
    "topic": "إعدادات أوتلوك وأدب البريد",
    "lesson": "o8"
   }
  ],
  "sharing": [
   {
    "ar": "مشاركة التقويم: Home > Share Calendar، وتختار الشخص وصلاحية العرض.",
    "en": "Home > Share Calendar.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "Home > Share Calendar"
   },
   {
    "ar": "صلاحيات التقويم: Free/Busy للوقت بس، Reviewer للقراءة، Author للإضافة، Editor للتعديل الكامل.",
    "en": "Calendar permissions: Free/Busy, Reviewer, Author, Editor.",
    "kind": "def",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "عشان تغير صلاحية حد على تقويمك: كليك يمين على التقويم > Properties > Permissions.",
    "en": "Right-click the calendar > Properties > Permissions.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "Calendar > right-click > Properties"
   },
   {
    "ar": "عشان تفتح تقويم زميل: Open Calendar > From Address Book، وبتشوفه جنب تقويمك.",
    "en": "Open Calendar > From Address Book.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "Open Calendar"
   },
   {
    "ar": "لو مش شايف تفاصيل المواعيد، ده لأن الصلاحية Free/Busy مش Reviewer.",
    "en": "Free/Busy hides the details.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "عشان تشارك جهات اتصال: People > كليك يمين على المجلد > Share > Share Contacts.",
    "en": "Share a contacts folder from People.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "People > right-click > Share"
   },
   {
    "ar": "صندوق بريد مشترك: File > Add Account > اكتب إيميل الصندوق، وبيفتح في لوحة المجلدات.",
    "en": "File > Add Account with the shared mailbox address.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "File > Add Account"
   },
   {
    "ar": "لو ماعندكش صلاحية على الصندوق المشترك، هيظهر خطأ؛ الصلاحية بتتحدد من مسؤول النظام.",
    "en": "A missing permission is set by the administrator.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "عشان تبعت من الصندوق المشترك: في الرسالة الجديدة > From > Other E-mail Address > اسم الصندوق.",
    "en": "From > Other E-mail Address sends as the shared mailbox.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "رسالة جديدة > From"
   },
   {
    "ar": "التفويض (Delegate Access): File > Account Settings > Delegate Access، وبتدي حد حق إدارة بريدك أو تقويمك.",
    "en": "File > Account Settings > Delegate Access.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "File > Account Settings > Delegate Access"
   },
   {
    "ar": "الفرق: التفويض بيدي شخص تاني يشتغل على صندوقك، والمشاركة بتدي قراءة أو تعديل على مجلد معين.",
    "en": "Delegation works on your mailbox; sharing works on a folder.",
    "kind": "def",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "في التفويض، تقدر تحدد لكل مجلد صلاحية: None وReviewer وAuthor وEditor.",
    "en": "Each folder gets its own delegate permission.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "Send on behalf معناها الرسالة بتتبعت باسمك وبتوضح إن حد بعتها بدلاً منك.",
    "en": "Send on behalf shows both names.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "Send as معناها الرسالة بتبان منك انت، ودي صلاحية أقوى بتتحدد من المسؤول.",
    "en": "Send as hides the sender's own name.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "عشان تفتح مجلد حد تاني عندك: File > Open & Export > Other User's Folder.",
    "en": "File > Open & Export > Other User's Folder.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "File > Open & Export > Other User's Folder"
   },
   {
    "ar": "لو محتاج تشتغل على بريد زميل في أجازة، التفويض أسهل من مشاركة كل مجلد لوحده.",
    "en": "Delegation suits holiday cover.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "قبل ما تفوّض حد، حدد بالظبط إيه اللي يقدر يعمله، وخصوصاً الحذف والإرسال.",
    "en": "Decide what a delegate may delete and send.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "في الاجتماعات، Rooms بتخليك تحجز قاعة، وبتشوف متاحة إمتى.",
    "en": "Rooms books a meeting room.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "Meeting > Rooms"
   },
   {
    "ar": "لو القاعة بترفض الحجز، ده معناه إنها محجوزة في نفس الوقت أو مش مسموح لك تحجزها.",
    "en": "A refused room is booked or restricted.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "عشان تشوف كل اللي بيشتغل معاك في وقت واحد: Schedule View في التقويم.",
    "en": "Schedule View lines up the team.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "View > Schedule View"
   },
   {
    "ar": "عشان تعمل مجموعة تقويمات للفريق: Calendar Groups > Create New Calendar Group.",
    "en": "Calendar Groups collect the team.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "Calendar Groups"
   },
   {
    "ar": "في الصندوق المشترك، كل واحد بيرد من نفس العنوان، وده بيخلي المتابعة أسهل للعميل.",
    "en": "A shared mailbox keeps one address for replies.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "لو الرسالة جاية لصندوق مشترك وانت مش متأكد مين المسؤول، حطها في مجلد Follow-up وسيب ملاحظة.",
    "en": "Flag it for the team instead of guessing.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "عشان تعمل مجلد في الصندوق المشترك: كليك يمين على الصندوق > New Folder، وكل الفريق بيشوفه.",
    "en": "Folders inside a shared mailbox are shared.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "right-click > New Folder"
   },
   {
    "ar": "القواعد في الصندوق المشترك بتتظبط لكل مستخدم على حدة، مش لكل الفريق.",
    "en": "Rules in a shared mailbox are per user.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "عشان تبعت دعوة تقويم لفريق كامل: اكتب اسم مجموعة جهات الاتصال في Attendees.",
    "en": "A contact group in Attendees invites the team.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "قبل ما تشارك تقويمك مع حد بره الشركة، اتأكد من سياسة الشركة، لأن ده بيكشف مواعيدك.",
    "en": "Sharing outside the company exposes your schedule.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "عشان توقف مشاركة: Properties > Permissions > Remove، أو من نافذة Share Calendar.",
    "en": "Remove the permission to stop sharing.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "Calendar > Properties > Permissions"
   },
   {
    "ar": "لو شاركت تقويم وحد مش شايفه، اسأله يفتح Open Calendar > From Address Book.",
    "en": "They may need to open it manually.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9",
    "path": "Open Calendar"
   },
   {
    "ar": "خلي رسايل الفريق في صندوق مشترك بدل إيميل شخصي، عشان الشغل مايضيعش لو حد ساب الشركة.",
    "en": "Team mail belongs in a shared mailbox, not a personal one.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   },
   {
    "ar": "لو بتشتغل على نفس صندوق مشترك مع كذا شخص، اتفقوا على قاعدة: مين بيرد على إيه.",
    "en": "Agree who answers what in a shared mailbox.",
    "kind": "step",
    "topic": "المشاركة والعمل مع فريق",
    "lesson": "o9"
   }
  ],
  "shortcuts": [
   {
    "ar": "Ctrl+1 بيرجعك للبريد من أي وحدة.",
    "en": "Switch to Mail.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Ctrl+1",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+2 بيفتح التقويم.",
    "en": "Switch to Calendar.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Ctrl+2",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+4 بيفتح الأشخاص (People).",
    "en": "Switch to People.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o7",
    "keys": "Ctrl+4",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+5 بيفتح To Do، وCtrl+8 بيفتح Tasks.",
    "en": "Ctrl+5 To Do, Ctrl+8 Tasks.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o7",
    "keys": "Ctrl+5 · Ctrl+8",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+N بيعمل عنصر جديد من نوع الوحدة اللي انت فيها: رسالة في البريد، موعد في التقويم.",
    "en": "Ctrl+N creates an item of the current type.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Ctrl+N",
    "where": "Outlook — Mail وCalendar"
   },
   {
    "ar": "Ctrl+Shift+M بيفتح رسالة جديدة من أي وحدة.",
    "en": "New message from anywhere.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Ctrl+Shift+M",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+Shift+A بيعمل موعد جديد.",
    "en": "New appointment.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Ctrl+Shift+A",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+Shift+Q بيعمل اجتماع جديد بدعوات.",
    "en": "New meeting request.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Ctrl+Shift+Q",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+Shift+C بيعمل جهة اتصال جديدة.",
    "en": "New contact.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o7",
    "keys": "Ctrl+Shift+C",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+Shift+L بيعمل مجموعة جهات اتصال.",
    "en": "New contact group.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o7",
    "keys": "Ctrl+Shift+L",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+Shift+K بيعمل مهمة جديدة.",
    "en": "New task.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o7",
    "keys": "Ctrl+Shift+K",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+Shift+E بيعمل مجلد جديد.",
    "en": "New folder.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "Ctrl+Shift+E",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+Shift+P بيعمل Search Folder من بحث محفوظ.",
    "en": "New search folder.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o5",
    "keys": "Ctrl+Shift+P",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+R بيرد على الرسالة، وCtrl+Shift+R بيرد على الكل.",
    "en": "Reply and Reply All.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Ctrl+R · Ctrl+Shift+R",
    "where": "Outlook — رسالة مفتوحة أو محددة"
   },
   {
    "ar": "Ctrl+F بيحوّل الرسالة، وده الاختصار الصح مش Ctrl+Shift+F.",
    "en": "Forward a message.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Ctrl+F",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+Alt+F بيحوّل الرسالة كمرفق بدل نص.",
    "en": "Forward as attachment.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Ctrl+Alt+F",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+Alt+R بيرد على دعوة اجتماع بموعد جديد.",
    "en": "Reply with a meeting request.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Ctrl+Alt+R",
    "where": "Outlook — البريد والتقويم"
   },
   {
    "ar": "Alt+S بيبعت الرسالة، وCtrl+Enter بيبعت كمان لو الخيار مفعّل.",
    "en": "Send the message.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Alt+S · Ctrl+Enter",
    "where": "Outlook — نافذة رسالة"
   },
   {
    "ar": "Ctrl+K بيتحقق من الأسماء ويحوّل الاسم لعنوان بريد صحيح.",
    "en": "Check names.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Ctrl+K",
    "where": "Outlook — نافذة رسالة"
   },
   {
    "ar": "Ctrl+Q بيعلّم الرسالة مقروءة، وCtrl+U غير مقروءة.",
    "en": "Mark read / unread.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "Ctrl+Q · Ctrl+U",
    "where": "Outlook — قائمة الرسايل"
   },
   {
    "ar": "Ctrl+Shift+G بيفتح Flag for Follow Up، وبتحدد التاريخ والتنبيه.",
    "en": "Open the flag dialog.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "Ctrl+Shift+G",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Insert بيحط علامة متابعة سريعة على رسالة مش مفتوحة.",
    "en": "Quick flag on a closed message.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "Insert",
    "where": "Outlook — قائمة الرسايل"
   },
   {
    "ar": "Ctrl+Shift+V بينقل الرسالة لمجلد، وبتختار المجلد من قائمة.",
    "en": "Move to folder.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "Ctrl+Shift+V",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+Shift+I بيروح لـ Inbox، وCtrl+Shift+O لـ Outbox.",
    "en": "Jump to Inbox or Outbox.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Ctrl+Shift+I · Ctrl+Shift+O",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+Y بيفتح قائمة المجلدات عشان تنتقل لمجلد معين.",
    "en": "Go to folder.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "Ctrl+Y",
    "where": "Outlook — البريد"
   },
   {
    "ar": "F2 بيغيّر اسم المجلد المحدد في لوحة المجلدات.",
    "en": "Rename the selected folder.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "F2",
    "where": "Outlook — لوحة المجلدات"
   },
   {
    "ar": "Ctrl+M أو F9 بيبعت ويستقبل، وده أسرع من تدوير على Send/Receive.",
    "en": "Check for new messages.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Ctrl+M · F9",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+E أو F3 بيروح لخانة البحث.",
    "en": "Go to the search box.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o5",
    "keys": "Ctrl+E · F3",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Esc بيمسح نتيجة البحث ويرجعك للقائمة العادية.",
    "en": "Clear the search.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o5",
    "keys": "Esc",
    "where": "Outlook — نتايج البحث"
   },
   {
    "ar": "Ctrl+Shift+F بيفتح Advanced Find، وده غير التحويل.",
    "en": "Advanced Find.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o5",
    "keys": "Ctrl+Shift+F",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+Alt+K بيوسّع البحث للمجلد الحالي، وCtrl+Alt+Z للمجلدات الفرعية.",
    "en": "Widen the search scope.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o5",
    "keys": "Ctrl+Alt+K · Ctrl+Alt+Z",
    "where": "Outlook — نتايج البحث"
   },
   {
    "ar": "F4 بيدور على نص جوّا رسالة مفتوحة، وShift+F4 بيدور على النتيجة اللي بعدها.",
    "en": "Find inside an open item.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o5",
    "keys": "F4 · Shift+F4",
    "where": "Outlook — رسالة أو عنصر مفتوح"
   },
   {
    "ar": "Ctrl+P بيطبع، وF12 بيفتح Save As، وCtrl+S بيحفظ العنصر.",
    "en": "Print, Save As, Save.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Ctrl+P · F12 · Ctrl+S",
    "where": "Outlook — أي عنصر"
   },
   {
    "ar": "Alt+Enter بيفتح خصائص العنصر المحدد، وفيها وقت الإرسال والاستلام.",
    "en": "Show item properties.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Alt+Enter",
    "where": "Outlook — قائمة العناصر"
   },
   {
    "ar": "Ctrl+Shift+D بيمسح المحادثة ويتجاهلها، فكل ردودها الجديدة بتروح للمحذوفات.",
    "en": "Delete and ignore the conversation.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "Ctrl+Shift+D",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+Shift+B بيفتح دفتر العناوين.",
    "en": "Open the address book.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o7",
    "keys": "Ctrl+Shift+B",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Alt+السهم الشمال بيرجع للعرض السابق، واليمين للعرض التالي.",
    "en": "Back and forward between views.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Alt+← · Alt+→",
    "where": "Outlook — أي وحدة"
   },
   {
    "ar": "Ctrl+النقطة (.) بينقل للرسالة المفتوحة التالية، وCtrl+الفاصلة (,) للسابقة.",
    "en": "Next or previous open message.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Ctrl+. · Ctrl+,",
    "where": "Outlook — رسايل مفتوحة"
   },
   {
    "ar": "Space أو Enter بينقلك من لوحة المجلدات لقائمة الرسايل.",
    "en": "Move from folders to the message list.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Space · Enter",
    "where": "Outlook — لوحة المجلدات"
   },
   {
    "ar": "Ctrl+Space بيعلّم على العنصر النشط أو يلغي التحديد.",
    "en": "Select or cancel the active item.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Ctrl+Space",
    "where": "Outlook — قوائم العناصر"
   },
   {
    "ar": "Shift+السهم بيوسّع التحديد لعنصر واحد، وCtrl+Shift+السهم بيمد التحديد من غير ما تلغي اللي قبله.",
    "en": "Extend the selection.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Shift+↑/↓",
    "where": "Outlook — قائمة الرسايل"
   },
   {
    "ar": "F6 بينقل التركيز بين لوحة المجلدات والقائمة والمعاينة.",
    "en": "Move focus between panes.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "F6",
    "where": "Outlook — البريد والتقويم"
   },
   {
    "ar": "Alt بيظهر مفاتيح التبويبات (KeyTips) على الشريط.",
    "en": "Show ribbon KeyTips.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Alt",
    "where": "Outlook — الشريط العلوي"
   },
   {
    "ar": "Alt+H للتبويب Home، وAlt+F للقائمة File، وAlt+V للـ View.",
    "en": "Go to the Home, File or View tab.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Alt+H · Alt+F · Alt+V",
    "where": "Outlook — الشريط العلوي"
   },
   {
    "ar": "Alt+Q بيفتح Tell me للبحث عن أمر بالاسم.",
    "en": "Open Tell me.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Alt+Q",
    "where": "Outlook — الشريط العلوي"
   },
   {
    "ar": "Alt+1 لـ Alt+0 بيعرضوا من يوم لعشرة أيام في التقويم.",
    "en": "Show one to ten days.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Alt+1 … Alt+0",
    "where": "Outlook — التقويم"
   },
   {
    "ar": "Ctrl+Alt+1 لعرض اليوم، وCtrl+Alt+2 لأسبوع العمل، وCtrl+Alt+3 للأسبوع الكامل، وCtrl+Alt+4 للشهر.",
    "en": "Day, Work Week, Full Week, Month views.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Ctrl+Alt+1 · 2 · 3 · 4",
    "where": "Outlook — التقويم"
   },
   {
    "ar": "Ctrl+G في التقويم بيروح لتاريخ معين، وفي موعد مفتوح بيفتح التكرار.",
    "en": "Go to a date, or set recurrence on an open appointment.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Ctrl+G",
    "where": "Outlook — التقويم"
   },
   {
    "ar": "Alt+Home بيروح لأول الأسبوع، وAlt+End لآخر الأسبوع.",
    "en": "Start or end of the week.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Alt+Home · Alt+End",
    "where": "Outlook — التقويم"
   },
   {
    "ar": "Alt+Down للأسبوع اللي بعده، وAlt+Up للأسبوع اللي قبله.",
    "en": "Next or previous week.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Alt+↓ · Alt+↑",
    "where": "Outlook — التقويم"
   },
   {
    "ar": "Alt+Page Down للشهر اللي بعده، وAlt+Page Up للشهر اللي قبله.",
    "en": "Next or previous month.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Alt+Page Down · Alt+Page Up",
    "where": "Outlook — التقويم"
   },
   {
    "ar": "Ctrl+السهم اليمين لليوم اللي بعده، والشمال لليوم اللي قبله.",
    "en": "Next or previous day.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Ctrl+→ · Ctrl+←",
    "where": "Outlook — التقويم"
   },
   {
    "ar": "Ctrl+Period وCtrl+Comma بيتنقلوا بين المواعيد جوه التقويم.",
    "en": "Next or previous appointment.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Ctrl+. · Ctrl+,",
    "where": "Outlook — التقويم"
   },
   {
    "ar": "Alt+S بيسنوز التنبيه، وAlt+D بيقفله، وAlt+O بيفتح الموعد من التنبيه.",
    "en": "Snooze, dismiss or open from a reminder.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Alt+S · Alt+D · Alt+O",
    "where": "Outlook — نافذة التذكير"
   },
   {
    "ar": "Alt+H, E بيبعت التقويم في إيميل، وAlt+H, S, C بيشارك التقويم.",
    "en": "Email or share the calendar.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o6",
    "keys": "Alt+H, E · Alt+H, S, C",
    "where": "Outlook — التقويم"
   },
   {
    "ar": "Ctrl+Shift+Alt+U بيعمل طلب مهمة تبعتها لزميل.",
    "en": "Create a task request.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o7",
    "keys": "Ctrl+Shift+Alt+U",
    "where": "Outlook — Tasks"
   },
   {
    "ar": "Insert في قائمة المهام بيعلّم المهمة كاملة أو بيحط علامة متابعة.",
    "en": "Mark a task complete.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o7",
    "keys": "Insert",
    "where": "Outlook — قائمة المهام"
   },
   {
    "ar": "Ctrl+D في Tasks بيمسح العنصر، وفي طلب مهمة بيرفض الطلب.",
    "en": "Delete an item, or decline a task request.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o7",
    "keys": "Ctrl+D",
    "where": "Outlook — Tasks"
   },
   {
    "ar": "Alt+H, X بيتجاهل المحادثة من غير ما يمسحها.",
    "en": "Ignore a conversation.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "Alt+H, X",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+Alt+J بيعلّم الرسالة إنها مش سبام وينقلها للصندوق.",
    "en": "Mark as not junk.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3",
    "keys": "Ctrl+Alt+J",
    "where": "Outlook — البريد"
   },
   {
    "ar": "Ctrl+Shift+I في رسالة مفتوحة بيسمح بعرض الصور والمحتوى الخارجي المحجوب.",
    "en": "Show blocked external content.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Ctrl+Shift+I",
    "where": "Outlook — رسالة مفتوحة"
   },
   {
    "ar": "Ctrl+Alt+P بيفتح MailTip في الرسالة اللي بتكتبها، وبيقولك لو فيه مشكلة في المستلمين.",
    "en": "Open the MailTip.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2",
    "keys": "Ctrl+Alt+P",
    "where": "Outlook — نافذة رسالة"
   },
   {
    "ar": "Ctrl+Tab بيتنقل بين أجزاء رأس الرسالة أو بين الأجزاء في النافذة.",
    "en": "Move around message headers.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Ctrl+Tab",
    "where": "Outlook — رسالة مفتوحة"
   },
   {
    "ar": "Space في معاينة القراءة بينزل صفحة، وShift+Space بيطلع صفحة.",
    "en": "Page through the reading pane.",
    "kind": "shortcut",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o1",
    "keys": "Space · Shift+Space",
    "where": "Outlook — معاينة القراءة"
   },
   {
    "ar": "أهم تلات اختصارات في البريد: Ctrl+R للرد، Ctrl+F للتحويل، Ctrl+Shift+V للنقل لمجلد.",
    "en": "Reply, forward, move: the three you use every hour.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o2"
   },
   {
    "ar": "لو نسيت اختصار، اضغط Alt واقرا التبويبات، وبعدها امشي بالحروف لحد الأمر.",
    "en": "Press Alt and follow the KeyTips.",
    "kind": "rule",
    "topic": "اختصارات الكيبورد في أوتلوك",
    "lesson": "o3"
   }
  ],
  "workflow": [
   {
    "ar": "ابدأ يومك بعشر دقايق على البريد: امسح السبام، رد على السريع، وحوّل الباقي لمهام.",
    "en": "Ten minutes triage: delete junk, answer quick ones, turn the rest into tasks.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o1"
   },
   {
    "ar": "اقفل البريد وانت بتشتغل على مهمة محتاجة تركيز، وارجعله في وقت محدد.",
    "en": "Close mail while doing focused work.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o1"
   },
   {
    "ar": "الرد السريع بثلاث جمل: شكر، جواب السؤال، الخطوة الجاية.",
    "en": "Three-line reply: thanks, answer, next step.",
    "kind": "step",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o2"
   },
   {
    "ar": "لو الطلب كبير ومش هتقدر ترد دلوقتي، ابعت سطر: استلمت، وهرد بالتفاصيل بكرة.",
    "en": "Acknowledge large requests instead of going silent.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o2"
   },
   {
    "ar": "ماتستخدمش البريد كتخزين: نزّل الملفات المهمة في مكانها، وسيب الرسالة كمرجع بس.",
    "en": "Email is not storage; move files to their home.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o3"
   },
   {
    "ar": "أرشفة شهرية: انقل رسايل الشهر اللي فات لمجلد باسم الشهر، وخلي Inbox للشغل الحالي.",
    "en": "Monthly archive keeps the Inbox current.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o3"
   },
   {
    "ar": "قبل الاجتماع، ابعت جدول الأعمال، وبعد الاجتماع ابعت ملخص بثلاث نقط والقرارات.",
    "en": "Agenda before, three-point summary after.",
    "kind": "step",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o6"
   },
   {
    "ar": "لو الاجتماع ينفع يبقى رسالة، ابعته رسالة، ووفر وقت الناس.",
    "en": "If a message can replace a meeting, send the message.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o6"
   },
   {
    "ar": "كل مهمة ليها تاريخ استحقاق، ولو مالهاش، متبقاش مهمة، تبقى فكرة.",
    "en": "A task without a due date is a wish.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o7"
   },
   {
    "ar": "قبل ما تسأل حد عن رسالة، ابحث عنها؛ أغلب الإجابات موجودة في بريدك.",
    "en": "Search before asking.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o5"
   },
   {
    "ar": "متوسط الرد في الشغل يوم عمل واحد، وأي حاجة أطول من كده تحتاج رسالة توضيح.",
    "en": "One working day is a fair reply time.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o8"
   },
   {
    "ar": "لو الرسالة وصلت بعد ساعات العمل، مفيش التزام بالرد قبل الصبح.",
    "en": "Mail outside work hours can wait for the morning.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o8"
   },
   {
    "ar": "لما تبعت ملف مهم، سمّيه بتاريخ واسم واضح: تقرير_حضور_2026-05.pdf.",
    "en": "Name files with date and content.",
    "kind": "step",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o2"
   },
   {
    "ar": "خلي مجلد Waiting للرسايل اللي مستني رد، وراجعه كل يومين.",
    "en": "A Waiting folder tracks replies you expect.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o3"
   },
   {
    "ar": "في آخر اليوم، راجع المهام المتأخرة، وحدد أول تلاتة لبكرة.",
    "en": "End the day with tomorrow's first three tasks.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o7"
   },
   {
    "ar": "لو Inbox فيه أكتر من 50 رسالة، ابدأ بمجلد أرشيف جديد وابعتله القديم كله، وابدأ نضيف.",
    "en": "When the Inbox passes fifty, archive the old and start clean.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o1"
   },
   {
    "ar": "قبل ما تبعت مرفق كبير، اسأل: فيه طريقة أسهل؟ رابط سحابي أو ضغط الملف.",
    "en": "Ask whether a link or a zip is better than a big attachment.",
    "kind": "step",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o4"
   },
   {
    "ar": "لو المرفق مهم، اكتب اسمه في نص الرسالة، عشان المستلم مايدورش عليه.",
    "en": "Mention the attachment by name in the text.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o4"
   },
   {
    "ar": "في الشغل الجماعي، اتفقوا مين بيرد على العميل، عشان مايبقاش فيه ردين مختلفين.",
    "en": "One owner answers the client.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o9"
   },
   {
    "ar": "لو حد في إجازة، فعّل الرد التلقائي وحوّل الرسايل المهمة لزميل قبل ما تسافر.",
    "en": "Before leave: automatic reply and hand over.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o9"
   },
   {
    "ar": "في آخر الأسبوع، راجع القواعد: قاعدة قديمة بتحوّل رسايل مهمة لمجلد مش بتفتحه؟ شيلها.",
    "en": "Review rules weekly; old ones hide important mail.",
    "kind": "step",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o3"
   },
   {
    "ar": "لو الرسالة هتزعل حد، اكتبها، سيبها عشر دقايق، واقراها تاني قبل الإرسال.",
    "en": "Write it, wait ten minutes, reread it.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o8"
   },
   {
    "ar": "في الشغل الرسمي، الإيميل سجل مكتوب، فاكتب كأنه هيتقرا بعد سنة.",
    "en": "Work email is a record; write for a future reader.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o8"
   },
   {
    "ar": "خلي يوم في الأسبوع من غير اجتماعات، وحطه في التقويم كوقت شغل.",
    "en": "Keep one meeting-free day for real work.",
    "kind": "rule",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o6"
   },
   {
    "ar": "في أول يوم شغل جديد، ظبط التوقيع والصورة وساعات العمل والتنبيهات قبل ما تبعت أول رسالة.",
    "en": "Set signature, hours and reminders on day one.",
    "kind": "step",
    "topic": "روتين البريد اليومي في الشغل",
    "lesson": "o1"
   }
  ]
 }
};
