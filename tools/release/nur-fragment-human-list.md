# What a person has to settle in NUR's languages

Everything else is machine work under a rule. This is the list that is not, with what is known about each item so nobody starts from nothing. Written 2026-12-23.

## 1. Three German sentences held for a person (glossary entries, no route can produce them)

| key | what the routes gave | what is needed |
|---|---|---|
| `Choose a reciter` | m2m: "Waehlen Sie eine Rezension" (a review); instruct: "Vorleser waehlen" (a reader) | the German for a Quran reciter is Rezitator, per the glossary. A person writes the sentence |
| `Choose another reciter` | m2m: "Waehlen Sie einen anderen Leser"; instruct: "Wechseln Sie einen anderen Vortragenden" (a speaker) | same |
| `Every reciter by name, with the folder it comes from` | m2m: "Jeder Reziter..." (not a German word); instruct: "Jeder Vortragende namentlich..." (speakers) | same |

Each is held English in the pack and named in the glossary with `required: []`, so no run pays to ask again. They are three sentences in one language, and the only German cells waiting on a person.

## 2. Three Indonesian terms nobody has decided (not wrong, not settled)

| term | the choice | why it is open |
|---|---|---|
| recitation | tilawah against bacaan | tilawah is the term of art for Quran recitation; bacaan is the ordinary word for a reading and is what the instruct route returned |
| prayer | salat against the common sholat | KBBI writes salat, everyday Indonesian writes sholat |
| Ramadan | already Ramadan in Indonesian | no decision needed; named here so the silence is deliberate |

They are in the id glossary file under `_undecided`, so a native check has a question to answer rather than a gap to notice.

## 3. Four keys that are not sentences, and should probably leave the pack

| key | what it actually is | where |
|---|---|---|
| `numeric` | an Intl.DateTimeFormat option | prayer-ui.js:96 and :103, ramadan-ui.js:14 |
| `2-digit` | the same, month and day padding | same lines |
| `cairo` | a city id | prayer-ui.js:4 (`id: 'cairo'`) |
| `false` | a boolean written into a pack of strings | same class as `complete` and `untranslated` |

None of the four is printed as chrome. They are in the pack because the key extractor swept quoted literals out of the source. The decision is whether to remove them from the pack and from the chrome key list, or to teach the extractor to skip values that are not sentences. It is a person's call because removing a key from a shipped pack is a visible change in every language.

## 4. Named so nobody re-examines them: fourteen keys that are not fragments

Seven aria-labels, read aloud by a screen reader and complete on their own: `Count`, `count`, `Dhikr`, `Lower the goal`, `Raise the goal`, `Page number`, `Sleep timer`.

Seven self-contained lines that happen to carry a middot or sit next to markup: `All hadith · 36,390`, `bar: prayers marked · dot: a day with tasbih`, `change city in the Prayer section`, `Hisn al-Muslim · text and reference as published`, `Khatma · paused`, `the count is your own goal, not a number in the report`, `today`.

They need no context decision and no glossary entry. They are listed because "not in the glossary" should mean "decided", not "forgotten".
