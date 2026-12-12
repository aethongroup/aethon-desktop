# The PDF fixtures

Real files, not fixtures written to pass, and the reason each one is here.

| file | where it came from | why it is here |
| --- | --- | --- |
| `lecture-ar.pdf` | `https://ar.wikipedia.org/api/rest_v1/page/pdf/التمثيل_الضوئي`, fetched 2026-12-12 | A print-to-PDF of an Arabic page. It draws its text right to left in **visual order**, so every word in the stream is written backwards, and every glyph goes through a subsetted composite font. This is the hard case and the language the feature has to work in first. |
| `lecture-en.pdf` | the article text in `photosynthesis-en.txt`, exported to PDF by LibreOffice | The ordinary case: a document from a word processor, simple fonts, reading order. |
| `lecture-ar.truth.txt`, `lecture-en.truth.txt` | `pdftotext` (poppler) on the two files above | Ground truth, committed so the test needs no external tool. The test measures how much of it the reader recovers. |
| `ar-no-text-map.pdf` | the same Arabic article exported to PDF by **LibreOffice** | The same document through a word processor instead of a browser. LibreOffice embedded the Arabic font with no ToUnicode map and no glyph names, so the stream carries glyph ids that cannot be mapped back. The reader must refuse it: poppler's own `pdftotext` on this file returns the title and then fragments and detached marks, not the words. |
| `tj-arrays.pdf` | written by hand | The shape a typesetter's page takes: every word is a TJ array of pieces and the word spaces are kerning numbers. Its exact text is known, so the test compares it character for character. This is the case a LaTeX paper exposed: the arrays were dropped entirely, and once they were read the words came out glued together. |
| `short-note.pdf` | written by hand | Two lines of text. A short note is a document too, and "no text" has to mean no text rather than less than a paragraph. |
| `scan-only.pdf` | a Ghostscript page that draws a filled rectangle and nothing else | A page with no text must be reported as having no text, not as an empty corpus. |
| `glyphs-no-map.pdf` | written by hand (see the note in the test) | The planted fault: text drawn as glyph codes through a composite font with no ToUnicode map. A reader that indexed those bytes would cite glyph ids as words. |

The two Wikipedia files are text from Wikipedia, licensed CC BY-SA 4.0, attributed here and in the test.
