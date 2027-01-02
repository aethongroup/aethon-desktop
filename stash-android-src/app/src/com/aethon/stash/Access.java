package com.aethon.stash;

/**
 * Whether this build may read the folder the library lives in, and what a screen says when it may not.
 *
 * WHY THIS CLASS EXISTS. The manifest declares READ_MEDIA_VIDEO, READ_MEDIA_AUDIO, READ_MEDIA_IMAGES and
 * MANAGE_EXTERNAL_STORAGE, and the only thing the app ever requested was POST_NOTIFICATIONS. So on Android
 * 13 a library outside the app's own folder listed nothing, and nothing on the screen said why. An empty
 * library because the app was not allowed to look is the worst of the two empty states to leave unexplained:
 * the files are there and the app is telling the person they are not.
 *
 * Android moved this permission three times, so the state machine is here, in a class with no Android type in
 * it, where a JVM test can reach every branch:
 *   - before 23 the permission is install-time, so there is nothing to ask.
 *   - 23 to 29 READ_EXTERNAL_STORAGE is a runtime dialog, and a "no" can be asked again until it cannot.
 *   - 30 and later a folder in Downloads is reachable only through all-files access, granted on a Settings
 *     page rather than in a dialog, so "ask" means send them there and coming back without it means no.
 *   - 33 and later the READ_MEDIA_* set replaces READ_EXTERNAL_STORAGE for MediaStore reads but not for a
 *     folder. The library reads folders, so all-files is what is asked for, and a media grant on its own is
 *     not folder access - which is exactly the mistake that made the screen empty.
 *
 * A build without MANAGE_EXTERNAL_STORAGE declared (the Play variant described in docs/store-variant.md) can
 * never read a shared folder, and says so instead of opening a Settings page that cannot grant anything.
 */
public final class Access {
    private Access() { }

    /** The folder is readable. */
    public static final int GRANTED = 0;
    /** Nothing has been asked yet, or it can be asked again: show the reason and one control. */
    public static final int ASK = 1;
    /** Refused once, and the system will still show the question. */
    public static final int REFUSED = 2;
    /** Refused in a way the system will not ask about again: only Settings can change it. */
    public static final int SETTINGS = 3;
    /** This build does not declare the permission at all, so no ask can succeed. */
    public static final int UNAVAILABLE = 4;

    /** The runtime permissions this Android version uses for a shared folder. */
    public static String[] runtimePermissions(int sdk) {
        if (sdk >= 33) {
            return new String[]{
                "android.permission.READ_MEDIA_VIDEO",
                "android.permission.READ_MEDIA_AUDIO",
                "android.permission.READ_MEDIA_IMAGES"
            };
        }
        if (sdk >= 23) return new String[]{"android.permission.READ_EXTERNAL_STORAGE"};
        return new String[0];
    }

    /** 30 and later: a folder in Downloads is reachable only through all-files access. */
    public static boolean needsAllFiles(int sdk) { return sdk >= 30; }

    /** Whether the ask is a runtime dialog (23 to 29) rather than a Settings page (30 and later). */
    public static boolean dialogIsTheAsk(int sdk) { return sdk >= 23 && sdk < 30; }

    /**
     * The state a screen should render.
     *
     * @param allFiles     Environment.isExternalStorageManager() on 30 and later.
     * @param mediaGranted READ_EXTERNAL_STORAGE held. Unused on 30 and later, where it does not reach a folder.
     * @param askedBefore  the person has already been sent to the ask once.
     * @param canAskAgain  the system would show the dialog again. Only consulted below 30; above it the ask is
     *                     a Settings page and a return without the grant is the answer.
     */
    public static int state(int sdk, boolean allFiles, boolean mediaGranted, boolean askedBefore, boolean canAskAgain) {
        if (sdk < 23) return GRANTED;
        if (needsAllFiles(sdk)) {
            if (allFiles) return GRANTED;
            return askedBefore ? SETTINGS : ASK;
        }
        if (mediaGranted) return GRANTED;
        if (!askedBefore) return ASK;
        return canAskAgain ? REFUSED : SETTINGS;
    }

    /** The line the screen leads with. Empty when there is nothing to say, so no card can appear when allowed. */
    public static String titleKey(int state) {
        if (state == GRANTED) return "";
        return "lib.access_title";
    }

    /** The sentence that says what is wrong, and what it costs. */
    public static String bodyKey(int state) {
        switch (state) {
            case ASK: return "lib.access_body";
            case REFUSED: return "lib.access_refused_body";
            case SETTINGS: return "lib.access_settings_body";
            case UNAVAILABLE: return "lib.access_unavailable_body";
            default: return "";
        }
    }

    /** The one control, which is the ask itself. */
    public static String buttonKey(int state) {
        switch (state) {
            case ASK:
            case REFUSED: return "lib.access_allow";
            case SETTINGS: return "lib.access_open_settings";
            case UNAVAILABLE: return "";
            default: return "";
        }
    }

    /** Whether the screen should say which folder it is showing instead of the one the person expects. */
    public static boolean showsOwnFolderNote(int state) { return state != GRANTED; }
}
