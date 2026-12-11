# Dead code behind a config file

Written 12 Dec 2026, after finding `Push.java` in the Al-Hayat Android module.

## The shape

A source set that is compiled only when a config file exists:

```gradle
def hasFirebase = file('google-services.json').exists()
sourceSets { main { if (hasFirebase) java.srcDirs += 'src/firebase/java' } }
```

The code inside is invisible in review, absent from every build anyone runs, and alive the moment
somebody drops the file in. It is not dead in the way an unused function is dead: nothing has to be
edited to switch it on, and the person who switches it on will not be reading the source set - they
will be adding a config file for some other reason.

## What it cost here

`Push.java` posted a notification for a message that arrived while the app was closed, and it called
the notification channels of a foreground service whose entire purpose was to keep the process up in
the background. Both are things the owner of this product said must never happen, and neither was
visible in the tree: the build was green, the manifest had the service for other reasons, and the
class that used it was not in any build.

## What to do instead

- If a capability is not shipping, do not leave it behind a config gate. Delete it, and let git hold
  it. A branch or a tag is a place to keep a design; a conditional source set is a place to hide one.
- If a config gate is genuinely needed (a build that must work with and without a service), the code
  it gates is still shipped in one of those builds, so it must pass the same review as everything
  else - and its manifest entries, permissions and dependencies must be gated the same way. Here the
  permission was not gated: `POST_NOTIFICATIONS` was in every build.
- When a rule is about what the product must never do, grep the tree for the mechanism, not for the
  feature: `Notification`, `startForeground`, `WAKE_LOCK`, `sourceSets`, `google-services.json`.
