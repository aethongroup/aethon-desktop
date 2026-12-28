# A look change is proved by the computed style of the served page, never by the rule being present in the file

Measured 2026-12-28, alhayat-room 1.5.328 -> 1.5.329.

The instruction was his own: «والازرار كلها lift زي بعض ما عدا زر التشغيل يكون زجاجي» (23 Dec), repeated 24 Dec,
«كل الازرار البرنامج لفت زي بعض». The served page had eleven buttons reading `box-shadow:none`: the bottom bar's
seven items and the code screen's four marks.

1.5.328 appended the lift rule at the end of `alhayat-room/app/styles.css`. The rule was in the file, the commit was
clean, the deploy was green - and the code marks lifted while the bottom bar did not. The bar's flatness is written a
second time, at line 2393, with `!important`:

    .nav button,.seg button{border:0 !important;box-shadow:none !important}

An `!important` beats a rule appended after it. The change looked applied and was not.

What caught it was one read: `getComputedStyle(el).boxShadow` on the **served** page, for every button family, before
and after. Not the stylesheet, not the diff, not the frame at a glance - the computed style the browser actually
resolved, on the bytes the host is serving right now.

So:

- A look change is proved by the computed style of the served page. A rule present in the file proves nothing.
- Name the element families you expect to change, and read each one's computed value before and after. A family you
  did not name is a family you did not change.
- When a rule does not win, find the second place it is written - usually an `!important` from an older round - and fix
  it there. Appending a stronger copy is how a file ends up with two truths.
- The frame is evidence for what a person sees; the computed style is evidence for what the browser applied. A claim
  about a change needs the second, and a claim about how it looks needs the first.
