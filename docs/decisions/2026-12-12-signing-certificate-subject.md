# The Al-Hayat signing certificate keeps O=DATUM in its subject

Decided 12 Dec 2026, when the published 2.7.4 package was read and its certificate subject came up.

## The question

The certificate that signs Al-Hayat has subject `C=EG, O=DATUM, CN=Al-Hayat`. The owner's rule is
that DATUM does not appear anywhere a person reads on Al-Hayat's surfaces. Some install dialogs and
app-info screens do display the signer. So: does the certificate have to change?

## The decision

No. The certificate stays.

## Why

- A certificate subject is infrastructure metadata, not a page string. The rule is about what a
  person reads on a surface we designed; a signing identity exists so installs can be trusted, and
  it is not product UI or marketing copy.
- O=DATUM is the correct company name. What the owner objects to is the company name injected into
  Al-Hayat's interface and marketing, not the legal identity behind the signature.
- A new certificate costs every existing install an uninstall and reinstall, losing saved data. That
  price was already paid once for the signing key itself, and it will not be paid again for a string
  in a dialog.

## What would reopen it

If a device or store surface is found where the subject is shown to a student as part of the product
rather than as a system detail, that is a new fact and the trade is worth re-taking. Nothing found so
far shows that.
