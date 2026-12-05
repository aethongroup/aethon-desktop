# PRISM Android: required for working permissions (v51)
Manifest: CAMERA, RECORD_AUDIO, MODIFY_AUDIO_SETTINGS, READ_MEDIA_IMAGES, READ_MEDIA_VIDEO, READ_MEDIA_AUDIO, READ_EXTERNAL_STORAGE (maxSdk 32), WRITE_EXTERNAL_STORAGE (maxSdk 28), INTERNET. uses-feature camera/microphone required=false.
Runtime: in the WebChromeClient.onPermissionRequest, map RESOURCE_VIDEO_CAPTURE -> CAMERA and RESOURCE_AUDIO_CAPTURE -> RECORD_AUDIO, call requestPermissions for any not yet granted, then request.grant(...) only after the user answers (or request.deny()). Keep onShowFileChooser for imports/storage.
When the user denies, the web layer already shows its own message with a Retry button; Retry calls getUserMedia again, so onPermissionRequest must re-ask (or open app settings if "never ask again").
Screen capture: Android WebView has no getDisplayMedia; the app hides the screen-record buttons there. A real MediaProjection service would be needed (not done).
Also ship app/i18n/*.js (language packs for file://). Windows main.js now allows media + display-capture and uses the system screen picker.
