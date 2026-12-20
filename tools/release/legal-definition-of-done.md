# When a product's legal pages are done

"11 of 11 have a page" reads like done and is not. This is the definition, and it is
about a person, not a file.

A surface is done when all four are true, measured on the **served** page:

1. **A privacy policy and a terms page answer 200** at a stable URL, and each one is
   reachable by that URL alone (no login, no redirect chain to somewhere else).
2. **Both languages are served from the same document**: the page declares `lang` and
   `dir` for the language the reader is in, and the Arabic reads as Arabic rather than
   as English in Arabic words.
3. **A person on the product can reach the policy and the terms in two taps, in the
   language they are using.** The row may be in a footer, in Settings, in a menu - the
   test is the taps, counted on a 390 px viewport, not the markup.
4. **The link works when tapped**: it opens the document for that product, in that
   language, and there is a way back.

Two corollaries, both learned the hard way:

- **Presence in the DOM is not reachability.** A link inside `display:none`, or at a
  negative x, or behind a menu that does not open on a phone, is not a link. Measure
  geometry and take the tap.
- **A static check cannot answer question 3.** It can only prove the affordance exists
  in the bytes. `legal-link-check.py` does that, and reports UNPROVEN rather than PASS
  when it could not read a bundle. The tap count comes from a browser.

What this replaced: the earlier bar was "the page exists", which passed NUR while a
probe said the link was gone (it was not - the probe ran before the app rendered) and
passed FORGE while its terms link sat off the left edge of the screen.
