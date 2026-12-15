package com.aethon.stash;

/**
 * How tall the share sheet is allowed to be.
 *
 * The sheet is a card over the app, not a page: it must never take the screen, and it must look the
 * same whether the phone is short or tall. The numbers live here, free of Android, so the tests can
 * state the height instead of a screenshot arguing about it. Nothing in here takes a language: the
 * height is a function of the screen and the number of rows, so Arabic and English cannot differ.
 */
public final class SheetMetrics {

    /** The most of the screen the card may take. Above this it stops being a sheet. */
    public static final int MAX_PCT = 72;

    /** The room left at the top so the app behind is still there to see. */
    public static final int BEHIND_DP = 96;

    /** Handle, the two lines that say what was found, the size line, the button and the padding. */
    public static final int CHROME_DP = 196;

    /** One link's row inside the list. */
    public static final int ROW_DP = 56;

    /** The floor: below this the card is a strip, and the button has nowhere to sit. */
    public static final int MIN_DP = 280;

    private SheetMetrics() { }

    /** The tallest the card may be on a screen this tall. */
    public static int maxCardDp(int screenHeightDp) {
        int h = Math.max(MIN_DP + BEHIND_DP, screenHeightDp);
        int byPct = Math.round(h * MAX_PCT / 100f);
        int byRoom = h - BEHIND_DP;
        int cap = Math.min(byPct, byRoom);
        return Math.max(MIN_DP, cap);
    }

    /** The height of the scrolling part: it grows with the rows and stops at the card's ceiling. */
    public static int listHeightDp(int screenHeightDp, int rows) {
        int want = Math.max(1, rows) * ROW_DP;
        int room = maxCardDp(screenHeightDp) - CHROME_DP;
        return Math.max(ROW_DP, Math.min(want, room));
    }

    /** The whole card: chrome plus whatever the list gets. */
    public static int cardHeightDp(int screenHeightDp, int rows) {
        return CHROME_DP + listHeightDp(screenHeightDp, rows);
    }

    /** True when the card leaves the app behind visible above it. */
    public static boolean leavesRoomBehind(int screenHeightDp, int rows) {
        return cardHeightDp(screenHeightDp, rows) <= screenHeightDp - BEHIND_DP;
    }
}
