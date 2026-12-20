# Sense traps - the words that are right in the dictionary and wrong on the screen

A translation can be grammatical, correctly spelled, and still wrong, because the word exists in the language
and means something else in the product's sense. Those are the cells no gate catches: a gate compares strings,
and this is a mistake of meaning.

This list is written down so a future pack meets the rule instead of the mistake. Each entry says what the trap
is, the rule, and how it was found - because a rule with its evidence survives being argued with.

## 1. A word that exists in the language but names a different thing

**The trap.** Icelandic has *forrit* (a program, an application) and *niðurhal* (a download). A pack that
renders "Download" as *forrit* has a correct Icelandic word on the button and the wrong one: the reader is
offered a program where the app means a file. The same shape appears wherever two English words have one
translation each and the pack picks the neighbour.

**The rule.** Check the word against the concept, not against the English string: what does this word name in
this language, in software, on a button? If the answer is a different thing, it is a trap even when the
dictionary agrees.

**How it was found.** Named by main, 2026-12-20, from the REDLINE packs.

## 2. Theme and style names, and the gender they drag behind them

**The trap.** In German the style names are neuter nouns - *das Neon*, *das Retro*, *das Minimal* - so a
sentence built around them needs neuter agreement, and a label that adds an article gets the gender wrong. In
several other packs the same names are ordinary words of the language (*Aurora*, *Iris*, *Sepia*, *Jazz*,
*Robot*, *Panel*, *Audio*, *Volume*), which is why they are allowed to stay identical to English, and the trap
is then the opposite one: translating a name that is already the language's own word.

**The rule.** A name is not translated. A word that is the language's own word for the thing stays. Agreement
around either one follows the language's grammar, not the English source's.

**How it was found.** The declared list in tools/release/i18n-identical-allowlist.json carries the individual
rulings ("Minimal is the German word for the style", "Panel is the Spanish word", and so on); this entry is the
rule behind them.

## 3. A term of art with no phrase in the target language

**The trap.** "On pace" is a measurement (within 10% of the median frame time), not a mood. Languages without
the phrase produce something that reads as "on time" or "at speed", which says the wrong thing.

**The rule.** Render the measurement, not the idiom: within 10% of the usual. Then use the same word for the
label and the sentence on the same screen.

**How it was found.** The REDLINE frame-limiter work, 2026-12-20, in the 1%-low and stutter explanations.

## 4. Two keys for one thing

**The trap.** "Foreground app" and "Front app" are two keys naming one concept. Translated independently they
give two renderings, and the screen reads as two features.

**The rule.** Where two keys name one thing, give them one rendering, and say so in the row's reason so the next
person does not "fix" the repetition.

**How it was found.** The REDLINE android and web label fills, 2026-12-20.

## 5. A loanword that is right in one language and wrong in the next

**The trap.** *Monitor* is the word in Slovak, Maltese, Estonian, Albanian, Uzbek, Frisian and Cebuano, and the
wrong word in Finnish (*näyttö*). A fleet-wide declaration for the key would be true for one and false for the
other.

**The rule.** Loanword rulings are per locale, with the reason and the date, and never widened to the fleet.

**How it was found.** The declared list, 2026-12-20, and the gate's fleet-pattern report which names a key ruled
in five or more locales.

## 6. Uppercase, symbols and format tokens

**The trap.** "CHARGE" is uppercase because the source is; "n/a" is a value the interface shows, not prose;
`{n}`, `%s` and `.srt` must survive exactly once. A pack that lowercases CHARGE, translates n/a, or drops a
token has a cell that looks translated and is broken.

**The rule.** Uppercase stays uppercase, units and tokens stay as they are, and a token is never translated.

**How it was found.** The android and web label fills (CHARGE), and the lang-fill repair where a format token
made a correct answer look untranslated.

## Not yet written down here

The eleven packs that turned out to hold a word of the right language meaning the wrong thing (2026-12-20,
morning) are not listed above: their specific pairs are not in this agent's record for that run, and inventing
eleven entries would be worse than a gap. When they are to hand they belong under entry 1, one line each, with
the word, what it names, and the cell it appeared in.
