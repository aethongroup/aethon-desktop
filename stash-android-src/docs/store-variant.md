# The Play build cannot ship all-files access

**Status:** decided 9 Dec 2026, recorded before any submission so the choice is not made at review time.

**Decision:** the sideloaded and AppGallery builds keep `MANAGE_EXTERNAL_STORAGE`. A Play build, if one is
ever made, drops the permission and hides the Statuses tab rather than showing it broken.

**Why:** `MANAGE_EXTERNAL_STORAGE` is a restricted permission on Google Play and is not accepted for this
class of app. It cannot be justified there. It stays in the builds we actually ship because the status
saver cannot work without it: WhatsApp keeps statuses in
`Android/media/com.whatsapp/WhatsApp/Media/.Statuses`, and another app's `Android/media` tree is closed to
every API except all-files access. MediaStore does not index that tree and the system folder picker refuses
to show it, so there is no tree to grant.

**What a Play variant would have to change:**

1. No `MANAGE_EXTERNAL_STORAGE` in its manifest.
2. Downloads cannot be written to `Download/STASH` by path, because the engine is handed a path and writes
   as a child process. The variant needs the MediaStore pipeline: download into the app's own directory,
   then insert into MediaStore `Downloads` and copy the bytes. That costs a second pass and double space
   for the length of the copy.
3. The Statuses tab is hidden, not empty. Without the permission it could never list anything, and an empty
   screen that looks broken is worse than an absent one.
4. The library and the player read content URIs in that variant instead of `File` paths.

**Not blocked today:** AppGallery is the first target and permits the permission, and the user installs by
sideload. Nothing in this repository builds the Play variant yet; this record exists so that the decision is
already made when it is needed.
